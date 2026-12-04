import type { PlayEvent, RankedItem, SourceBundle } from "../types";
import { DEFAULT_TRACK_MS, computeDateRange } from "../parsers/normalize";

export function isSpotifyOAuthConfigured(): boolean {
  return Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET);
}

export function buildSpotifyAuthUrl(state: string): string {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const redirectUri = `${appUrl.replace(/\/$/, "")}/api/spotify/callback`;

  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId || "",
    scope: "user-top-read user-read-recently-played",
    redirect_uri: redirectUri,
    state,
  });

  return `https://accounts.spotify.com/authorize?${params.toString()}`;
}

interface SpotifyImage {
  url: string;
}

interface SpotifyTrack {
  id: string;
  name: string;
  duration_ms: number;
  artists: { name: string }[];
  album?: { name?: string; images?: SpotifyImage[] };
}

interface SpotifyArtist {
  id: string;
  name: string;
  genres?: string[];
  images?: SpotifyImage[];
}

export async function exchangeSpotifyCodeAndFetchBundle(
  code: string,
  targetYear = 2026
): Promise<SourceBundle> {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const redirectUri = `${appUrl.replace(/\/$/, "")}/api/spotify/callback`;

  if (!clientId || !clientSecret) {
    throw new Error("Spotify OAuth is not configured in .env.local.");
  }

  const tokenRes = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
    }),
    cache: "no-store",
  });

  if (!tokenRes.ok) {
    throw new Error(`Spotify token exchange failed (${tokenRes.status}).`);
  }

  const { access_token } = (await tokenRes.json()) as { access_token: string };
  const headers = { Authorization: `Bearer ${access_token}` };

  const [topTracksRes, topArtistsRes, recentRes] = await Promise.all([
    fetch("https://api.spotify.com/v1/me/top/tracks?time_range=long_term&limit=25", {
      headers,
      cache: "no-store",
    }),
    fetch("https://api.spotify.com/v1/me/top/artists?time_range=long_term&limit=25", {
      headers,
      cache: "no-store",
    }),
    fetch("https://api.spotify.com/v1/me/player/recently-played?limit=50", {
      headers,
      cache: "no-store",
    }),
  ]);

  const topTracksData = topTracksRes.ok
    ? ((await topTracksRes.json()) as { items?: SpotifyTrack[] })
    : { items: [] };
  const topArtistsData = topArtistsRes.ok
    ? ((await topArtistsRes.json()) as { items?: SpotifyArtist[] })
    : { items: [] };
  const recentData = recentRes.ok
    ? ((await recentRes.json()) as {
        items?: { track: SpotifyTrack; played_at: string }[];
      })
    : { items: [] };

  const topSongs: RankedItem[] = (topTracksData.items ?? []).map((t, idx) => ({
    rank: idx + 1,
    name: t.name,
    artist: t.artists.map((a) => a.name).join(", "),
    album: t.album?.name,
    artworkUrl: t.album?.images?.[0]?.url,
    platform: "spotify",
  }));

  const topArtists: RankedItem[] = (topArtistsData.items ?? []).map((a, idx) => ({
    rank: idx + 1,
    name: a.name,
    genre: a.genres?.[0],
    artworkUrl: a.images?.[0]?.url,
    platform: "spotify",
  }));

  const events: PlayEvent[] = (recentData.items ?? []).map((entry) => ({
    platform: "spotify",
    track: entry.track.name,
    artist: entry.track.artists.map((a) => a.name).join(", "),
    album: entry.track.album?.name,
    playedAt: entry.played_at,
    msPlayed: entry.track.duration_ms || DEFAULT_TRACK_MS,
    trackDurationMs: entry.track.duration_ms,
    playCount: 1,
    artworkUrl: entry.track.album?.images?.[0]?.url,
    externalId: entry.track.id,
  }));

  return {
    id: `spotify-oauth-${Date.now()}`,
    platform: "spotify",
    label: "Spotify (Live OAuth)",
    ingestionMethod: "spotify_oauth",
    events,
    summary: {
      platform: "spotify",
      year: targetYear,
      topSongs,
      topArtists,
      topAlbums: [],
    },
    rawCount: events.length + topSongs.length + topArtists.length,
    dateRange: computeDateRange(events),
    warnings: [
      "Spotify OAuth provides long-term top rankings + last 50 plays. Drop your Spotify Extended Streaming History JSON for exact full-year minutes and heatmap.",
    ],
  };
}
