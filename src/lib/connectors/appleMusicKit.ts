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

interface AppleResource {
  id?: string;
  type?: string;
  attributes?: {
    name?: string;
    artistName?: string;
    albumName?: string;
    genreNames?: string[];
    durationInMillis?: number;
    artwork?: { url?: string; bgColor?: string };
    year?: number;
    period?: string;
  };
  views?: {
    "top-songs"?: { data?: AppleResource[] };
    "top-artists"?: { data?: AppleResource[] };
    "top-albums"?: { data?: AppleResource[] };
  };
}

async function appleApiFetch<T>(
  path: string,
  devToken: string,
  userToken: string
): Promise<T | null> {
  const res = await fetch(`https://api.music.apple.com${path}`, {
    headers: {
      Authorization: `Bearer ${devToken}`,
      "Music-User-Token": userToken,
    },
    cache: "no-store",
  });

  if (!res.ok) {
    return null;
  }
  return (await res.json()) as T;
}

/**
 * Pulls official Apple Music Replay (`v1/me/music-summaries`),
 * Recent Played Tracks (`v1/me/recent/played/tracks`),
 * and Heavy Rotation (`v1/me/history/heavy-rotation`) using the user's MusicKit token.
 */
export async function fetchAppleMusicKitBundle(
  musicUserToken: string,
  targetYear = 2026
): Promise<SourceBundle> {
  const devToken = await generateAppleDeveloperToken();
  const warnings: string[] = [];

  const [summariesRes, recentRes, heavyRes] = await Promise.all([
    appleApiFetch<{ data?: AppleResource[] }>(
      `/v1/me/music-summaries?filter[year]=latest&views=top-songs,top-artists,top-albums`,
      devToken,
      musicUserToken
    ),
    appleApiFetch<{ data?: AppleResource[] }>(
      `/v1/me/recent/played/tracks?limit=30`,
      devToken,
      musicUserToken
    ),
    appleApiFetch<{ data?: AppleResource[] }>(
      `/v1/me/history/heavy-rotation?limit=20`,
      devToken,
      musicUserToken
    ),
  ]);

  const topSongs: RankedItem[] = [];
  const topArtists: RankedItem[] = [];
  const topAlbums: RankedItem[] = [];

  const latestSummary = summariesRes?.data?.[0];
  if (latestSummary?.views) {
    (latestSummary.views["top-songs"]?.data ?? []).forEach((item, idx) => {
      if (!item.attributes?.name) return;
      topSongs.push({
        rank: idx + 1,
        name: item.attributes.name,
        artist: item.attributes.artistName || "Unknown Artist",
        album: item.attributes.albumName,
        artworkUrl: formatAppleArtwork(item.attributes.artwork?.url),
        genre: item.attributes.genreNames?.[0],
        platform: "apple_music",
      });
    });

    (latestSummary.views["top-artists"]?.data ?? []).forEach((item, idx) => {
      if (!item.attributes?.name) return;
      topArtists.push({
        rank: idx + 1,
        name: item.attributes.name,
        artworkUrl: formatAppleArtwork(item.attributes.artwork?.url),
        genre: item.attributes.genreNames?.[0],
        platform: "apple_music",
      });
    });

    (latestSummary.views["top-albums"]?.data ?? []).forEach((item, idx) => {
      if (!item.attributes?.name) return;
      topAlbums.push({
        rank: idx + 1,
        name: item.attributes.name,
        artist: item.attributes.artistName,
        artworkUrl: formatAppleArtwork(item.attributes.artwork?.url),
        genre: item.attributes.genreNames?.[0],
        platform: "apple_music",
      });
    });
  } else {
    warnings.push(
      "Apple Music Summaries (Replay) returned empty for this account — using Heavy Rotation + Recently Played instead. Make sure 'Use Listening History' is enabled in Apple Music settings."
    );
  }

  // Fallback top albums from heavy rotation if summary didn't provide them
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
  const now = Date.now();
  (recentRes?.data ?? []).forEach((item, idx) => {
    if (!item.attributes?.name || !item.attributes?.artistName) return;
    const dur = item.attributes.durationInMillis ?? DEFAULT_TRACK_MS;
    events.push({
      platform: "apple_music",
      track: item.attributes.name,
      artist: item.attributes.artistName,
      album: item.attributes.albumName,
      genre: item.attributes.genreNames?.[0],
      // Apple recent tracks are reverse-chronological without exact timestamps
      playedAt: new Date(now - idx * 4 * 60_000).toISOString(),
      msPlayed: dur,
      trackDurationMs: dur,
      playCount: 1,
      artworkUrl: formatAppleArtwork(item.attributes.artwork?.url),
      externalId: item.id,
    });
  });

  if (topSongs.length === 0 && events.length === 0) {
    throw new Error(
      "Could not retrieve Apple Music listening data. Ensure your subscription is active and 'Use Listening History' is turned on."
    );
  }

  const summary: SummaryRankings | undefined =
    topSongs.length > 0 || topArtists.length > 0 || topAlbums.length > 0
      ? {
          platform: "apple_music",
          year: latestSummary?.attributes?.year || targetYear,
          topSongs,
          topArtists,
          topAlbums,
        }
      : undefined;

  warnings.push(
    "Live Apple MusicKit provides your official Replay rankings and recent plays. Drop your Apple Privacy ZIP or macOS Library.xml too for exact full-year minutes, listening clock heatmap, and streaks."
  );

  return {
    id: `apple-musickit-${Date.now()}`,
    platform: "apple_music",
    label: "Apple Music (Live MusicKit Replay)",
    ingestionMethod: "musickit",
    events,
    summary,
    rawCount: events.length + topSongs.length + topArtists.length,
    warnings,
  };
}
