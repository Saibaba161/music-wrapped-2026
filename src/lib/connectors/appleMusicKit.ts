import fs from "node:fs";
import { SignJWT, importPKCS8 } from "jose";
import type { PlayEvent, RankedItem, SourceBundle, SummaryRankings } from "../types";
import { DEFAULT_TRACK_MS } from "../parsers/normalize";

let cachedToken: { token: string; expiresAt: number } | null = null;

export function getAppleConfigStatus(): {
  configured: boolean;
  missingVars: string[];
} {
  const missing: string[] = [];
  if (!process.env.APPLE_TEAM_ID) missing.push("APPLE_TEAM_ID");
  if (!process.env.APPLE_KEY_ID) missing.push("APPLE_KEY_ID");
  const hasKey = Boolean(
    process.env.APPLE_PRIVATE_KEY || process.env.APPLE_PRIVATE_KEY_PATH
  );
  if (!hasKey) missing.push("APPLE_PRIVATE_KEY (or APPLE_PRIVATE_KEY_PATH)");
  return { configured: missing.length === 0, missingVars: missing };
}

function readPrivateKeyPem(): string {
  if (process.env.APPLE_PRIVATE_KEY) {
    return process.env.APPLE_PRIVATE_KEY.replace(/\\n/g, "\n").trim();
  }
  if (process.env.APPLE_PRIVATE_KEY_PATH) {
    return fs.readFileSync(process.env.APPLE_PRIVATE_KEY_PATH, "utf8").trim();
  }
  throw new Error(
    "Missing APPLE_PRIVATE_KEY or APPLE_PRIVATE_KEY_PATH environment variable."
  );
}

/**
 * Generates an official ES256 Apple MusicKit Developer JWT using jose.
 */
export async function generateAppleDeveloperToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.expiresAt - 300 > now) {
    return cachedToken.token;
  }

  const teamId = process.env.APPLE_TEAM_ID;
  const keyId = process.env.APPLE_KEY_ID;
  if (!teamId || !keyId) {
    throw new Error("APPLE_TEAM_ID and APPLE_KEY_ID must be set in .env.local");
  }

  const pem = readPrivateKeyPem();
  const privateKey = await importPKCS8(pem, "ES256");

  // 12-hour token lifetime (Apple allows up to 180 days)
  const exp = now + 60 * 60 * 12;

  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: keyId })
    .setIssuer(teamId)
    .setIssuedAt(now)
    .setExpirationTime(exp)
    .sign(privateKey);

  cachedToken = { token, expiresAt: exp };
  return token;
}

function formatAppleArtwork(urlTemplate?: string, size = 600): string | undefined {
  if (!urlTemplate) return undefined;
  return urlTemplate.replace("{w}", String(size)).replace("{h}", String(size));
}

interface AppleAttributes {
  name?: string;
  artistName?: string;
  albumName?: string;
  genreNames?: string[];
  durationInMillis?: number;
  artwork?: { url?: string; bgColor?: string };
  year?: number;
  period?: string;
  // Not documented on period summaries, but read if Apple ever sends them
  playCount?: number;
  plays?: number;
  minutes?: number;
  listenDurationInMillis?: number;
}

interface AppleResource {
  id?: string;
  type?: string;
  attributes?: AppleAttributes;
  relationships?: Record<string, { data?: AppleResource[] } | undefined>;
  views?: Record<string, AppleView | undefined>;
}

interface AppleView {
  data?: AppleResource[];
  next?: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Apple answers bursts with 429 "API capacity exceeded"; back off and try again. */
async function appleApiFetch<T>(path: string, devToken: string, userToken?: string): Promise<T | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const headers: Record<string, string> = { Authorization: `Bearer ${devToken}` };
      if (userToken) headers["Music-User-Token"] = userToken;
      const res = await fetch(`https://api.music.apple.com${path}`, {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      });
      if (res.status === 429 || res.status >= 500) {
        await sleep(400 * 2 ** attempt + Math.random() * 200);
        continue;
      }
      if (!res.ok) {
        console.warn("[apple] request failed", path.split("?")[0], res.status);
        return null;
      }
      return (await res.json()) as T;
    } catch {
      await sleep(300);
    }
  }
  console.warn("[apple] gave up after retries", path.split("?")[0]);
  return null;
}

/**
 * Replay's song entries are bare references (id + catalog href, no name), so look the songs up in
 * the catalog in batches. The storefront comes from the href, e.g. /v1/catalog/in/songs/123.
 */
async function hydrateSongs(items: AppleResource[], dev: string): Promise<Map<string, AppleResource>> {
  const out = new Map<string, AppleResource>();
  const refs = items
    .map((it) => it.relationships?.song?.data?.[0])
    .filter((r): r is AppleResource & { href?: string } => Boolean(r?.id && !r.attributes?.name));
  if (!refs.length) return out;
  const storefront =
    ((refs[0] as { href?: string }).href ?? "").match(/\/catalog\/([a-z]{2})\//)?.[1] ?? "us";
  const ids = refs.map((r) => r.id!);
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const res = await appleApiFetch<{ data?: AppleResource[] }>(
      `/v1/catalog/${storefront}/songs?ids=${chunk.join(",")}`,
      dev
    );
    for (const song of res?.data ?? []) if (song.id) out.set(song.id, song);
  }
  return out;
}

/** Follows a view's `next` cursor until we have `max` items or Apple runs out. */
async function drainView(view: AppleView | undefined, max: number, dev: string, user: string) {
  const items = [...(view?.data ?? [])];
  let next = view?.next;
  let guard = 0;
  while (next && items.length < max && guard++ < 10) {
    const page = await appleApiFetch<AppleView>(next, dev, user);
    if (!page?.data?.length) break;
    items.push(...page.data);
    next = page.next;
  }
  return items.slice(0, max);
}

/**
 * Replay items are period-summary wrappers ("song-period-summaries" etc.); the actual song, artist
 * or album sits in `relationships.<kind>.data[0]`.
 */
function unwrap(item: AppleResource, rel: "song" | "artist" | "album"): AppleResource | null {
  const inner = item.relationships?.[rel]?.data?.[0] ?? item.relationships?.[`${rel}s`]?.data?.[0];
  if (inner?.attributes?.name) return inner;
  if (item.attributes?.name) return item;
  return null;
}

function countsOf(item: AppleResource): { playCount?: number; minutes?: number } {
  const a = item.attributes ?? {};
  const playCount = a.playCount ?? a.plays;
  const minutes = a.minutes ?? (a.listenDurationInMillis ? a.listenDurationInMillis / 60_000 : undefined);
  return { playCount: playCount || undefined, minutes: minutes || undefined };
}

/**
 * Pulls official Apple Music Replay (`v1/me/music-summaries`) — the year's ranked top songs,
 * artists and albums — plus the most recent plays. Apple does not expose play counts, minutes or
 * play times through this API (checked against a real account, Dec 2026: `extend` adds nothing,
 * there is no milestones endpoint), so those come only from the full history export.
 */
export async function fetchAppleMusicKitBundle(musicUserToken: string, targetYear = 2026): Promise<SourceBundle> {
  const dev = await generateAppleDeveloperToken();
  const warnings: string[] = [];

  // Replay first and on its own: it's the request that matters, and Apple rate-limits bursts
  const summariesRes = await appleApiFetch<{ data?: AppleResource[] }>(
    // Song entries are bare IDs unless the song is asked for inline
    `/v1/me/music-summaries?filter[year]=latest&views=top-songs,top-artists,top-albums&include[song-period-summaries]=song`,
    dev,
    musicUserToken
  );
  const summaryRes = summariesRes?.data?.[0];
  const views = summaryRes?.views ?? {};
  const songItems = await drainView(views["top-songs"], 100, dev, musicUserToken);
  const artistItems = await drainView(views["top-artists"], 50, dev, musicUserToken);
  const albumItems = await drainView(views["top-albums"], 50, dev, musicUserToken);
  const catalogSongs = await hydrateSongs(songItems, dev);

  const [recentA, recentB] = await Promise.all([
    appleApiFetch<{ data?: AppleResource[] }>(`/v1/me/recent/played/tracks?limit=30`, dev, musicUserToken),
    appleApiFetch<{ data?: AppleResource[] }>(`/v1/me/recent/played/tracks?limit=30&offset=30`, dev, musicUserToken),
  ]);

  const sample = songItems[0];
  console.info("[apple] replay", {
    year: summaryRes?.attributes?.year,
    songs: songItems.length,
    artists: artistItems.length,
    albums: albumItems.length,
    wrapperKeys: sample ? Object.keys(sample) : [],
    wrapperAttrKeys: sample?.attributes ? Object.keys(sample.attributes) : [],
    relKeys: sample?.relationships ? Object.keys(sample.relationships) : [],
  });

  const topSongs: RankedItem[] = [];
  const topArtists: RankedItem[] = [];
  const topAlbums: RankedItem[] = [];

  songItems.forEach((item) => {
    const ref = item.relationships?.song?.data?.[0];
    const r = (ref?.id && catalogSongs.get(ref.id)) || unwrap(item, "song");
    if (!r) return;
    topSongs.push({
      rank: topSongs.length + 1,
      name: r.attributes!.name!,
      artist: r.attributes!.artistName || "Unknown Artist",
      album: r.attributes!.albumName,
      artworkUrl: formatAppleArtwork(r.attributes!.artwork?.url),
      genre: r.attributes!.genreNames?.find((g) => g !== "Music"),
      platform: "apple_music",
      ...countsOf(item),
    });
  });
  artistItems.forEach((item) => {
    const r = unwrap(item, "artist");
    if (!r) return;
    topArtists.push({
      rank: topArtists.length + 1,
      name: r.attributes!.name!,
      artworkUrl: formatAppleArtwork(r.attributes!.artwork?.url),
      genre: r.attributes!.genreNames?.find((g) => g !== "Music"),
      platform: "apple_music",
      ...countsOf(item),
    });
  });
  albumItems.forEach((item) => {
    const r = unwrap(item, "album");
    if (!r) return;
    topAlbums.push({
      rank: topAlbums.length + 1,
      name: r.attributes!.name!,
      artist: r.attributes!.artistName,
      artworkUrl: formatAppleArtwork(r.attributes!.artwork?.url),
      genre: r.attributes!.genreNames?.find((g) => g !== "Music"),
      platform: "apple_music",
      ...countsOf(item),
    });
  });

  // Artists missing from Replay's artist list can still be read off the top songs
  if (topArtists.length === 0 && topSongs.length) {
    const seen = new Set<string>();
    for (const s of topSongs) {
      const key = (s.artist ?? "").toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      topArtists.push({ rank: topArtists.length + 1, name: s.artist!, genre: s.genre, platform: "apple_music" });
    }
  }

  // No heavy-rotation fallback: it's albums in rotation in your library, not what you played this
  // year, so it doesn't match your songs. Without Replay, albums come from your recent plays.

  const events: PlayEvent[] = [];
  [...(recentA?.data ?? []), ...(recentB?.data ?? [])].forEach((item) => {
    if (!item.attributes?.name || !item.attributes?.artistName) return;
    const dur = item.attributes.durationInMillis ?? DEFAULT_TRACK_MS;
    events.push({
      platform: "apple_music",
      track: item.attributes.name,
      artist: item.attributes.artistName,
      album: item.attributes.albumName,
      genre: item.attributes.genreNames?.find((g) => g !== "Music"),
      // Apple gives recent tracks in order but without play times
      msPlayed: dur,
      trackDurationMs: dur,
      playCount: 1,
      artworkUrl: formatAppleArtwork(item.attributes.artwork?.url),
      externalId: item.id,
    });
  });

  if (topSongs.length === 0 && events.length === 0) {
    throw new Error(
      "Apple Music didn’t return any listening yet. Check that “Use Listening History” is on in Apple Music settings."
    );
  }
  if (topSongs.length === 0) {
    warnings.push("Apple hasn’t made your Replay for this year yet, so this uses your most recent plays.");
  }

  const summary: SummaryRankings | undefined =
    topSongs.length || topArtists.length || topAlbums.length
      ? {
          platform: "apple_music",
          year: summaryRes?.attributes?.year || targetYear,
          topSongs,
          topArtists,
          topAlbums,
        }
      : undefined;

  return {
    id: `apple-musickit-${Date.now()}`,
    platform: "apple_music",
    label: "Apple Music sign-in",
    ingestionMethod: "musickit",
    events,
    summary,
    rawCount: events.length + topSongs.length + topArtists.length,
    warnings,
  };
}
