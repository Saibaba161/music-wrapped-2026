import fs from "node:fs";
import { SignJWT, importPKCS8 } from "jose";
import type { PlayEvent, RankedItem, SourceBundle, SummaryRankings } from "../types";
import { DEFAULT_TRACK_MS } from "../parsers/normalize";
import { probeReplay } from "./appleReplayProbe";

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

async function appleApiFetch<T>(path: string, devToken: string, userToken: string): Promise<T | null> {
  try {
    const res = await fetch(`https://api.music.apple.com${path}`, {
      headers: { Authorization: `Bearer ${devToken}`, "Music-User-Token": userToken },
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) {
      console.warn("[apple] request failed", path.split("?")[0], res.status);
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  }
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
 * artists and albums — plus the most recent plays and heavy rotation. Apple does not expose
 * minutes or play times, so those come only from the full history export.
 */
export async function fetchAppleMusicKitBundle(musicUserToken: string, targetYear = 2026): Promise<SourceBundle> {
  const dev = await generateAppleDeveloperToken();
  const warnings: string[] = [];

  // TEMPORARY probe (see appleReplayProbe.ts); runs alongside the real requests
  const probe = process.env.VITEST ? Promise.resolve() : probeReplay(dev, musicUserToken).catch(() => {});

  const [summariesRes, recentA, recentB, heavyRes] = await Promise.all([
    appleApiFetch<{ data?: AppleResource[] }>(
      `/v1/me/music-summaries?filter[year]=latest&views=top-songs,top-artists,top-albums`,
      dev,
      musicUserToken
    ),
    appleApiFetch<{ data?: AppleResource[] }>(`/v1/me/recent/played/tracks?limit=30`, dev, musicUserToken),
    appleApiFetch<{ data?: AppleResource[] }>(`/v1/me/recent/played/tracks?limit=30&offset=30`, dev, musicUserToken),
    appleApiFetch<{ data?: AppleResource[] }>(`/v1/me/history/heavy-rotation?limit=20`, dev, musicUserToken),
  ]);

  const summaryRes = summariesRes?.data?.[0];
  const views = summaryRes?.views ?? {};
  const [songItems, artistItems, albumItems] = await Promise.all([
    drainView(views["top-songs"], 100, dev, musicUserToken),
    drainView(views["top-artists"], 50, dev, musicUserToken),
    drainView(views["top-albums"], 50, dev, musicUserToken),
  ]);

  await probe;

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
    const r = unwrap(item, "song");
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

  if (topAlbums.length === 0 && heavyRes?.data) {
    heavyRes.data
      .filter((r) => r.type === "albums" && r.attributes?.name)
      .slice(0, 10)
      .forEach((item, idx) => {
        topAlbums.push({
          rank: idx + 1,
          name: item.attributes!.name!,
          artist: item.attributes?.artistName,
          artworkUrl: formatAppleArtwork(item.attributes?.artwork?.url),
          genre: item.attributes?.genreNames?.[0],
          platform: "apple_music",
        });
      });
  }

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
