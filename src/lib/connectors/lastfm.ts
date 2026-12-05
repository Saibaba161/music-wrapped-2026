import type { PlayEvent, SourceBundle } from "../types";
import { DEFAULT_TRACK_MS, computeDateRange, normalizeText } from "../parsers/normalize";

interface LastFmTrack {
  name?: string;
  artist?: { "#text"?: string };
  album?: { "#text"?: string };
  date?: { uts?: string };
  "@attr"?: { nowplaying?: string };
}

/**
 * Fetches full-year 2026 scrobbles from Last.fm using LASTFM_API_KEY.
 */
export async function fetchLastFmBundle(
  username: string,
  targetYear = 2026
): Promise<SourceBundle> {
  const apiKey = process.env.LASTFM_API_KEY;
  if (!apiKey) {
    throw new Error(
      "LASTFM_API_KEY is not configured in .env.local. Grab a free key at last.fm/api/account/create."
    );
  }

  const cleanUser = username.trim();
  if (!cleanUser) throw new Error("Last.fm username is required.");

  const from = Math.floor(Date.UTC(targetYear, 0, 1, 0, 0, 0) / 1000);
  const to = Math.floor(Date.UTC(targetYear + 1, 0, 1, 0, 0, 0) / 1000);

  const events: PlayEvent[] = [];
  const maxPages = 10; // Up to 2,000 scrobbles per quick sync

  for (let page = 1; page <= maxPages; page++) {
    const url =
      `https://ws.audioscrobbler.com/2.0/?method=user.getrecenttracks` +
      `&user=${encodeURIComponent(cleanUser)}&api_key=${encodeURIComponent(apiKey)}` +
      `&format=json&limit=200&from=${from}&to=${to}&page=${page}`;

    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`Last.fm API error (${res.status}).`);

    const json = (await res.json()) as {
      error?: number;
      message?: string;
      recenttracks?: {
        track?: LastFmTrack[] | LastFmTrack;
        "@attr"?: { totalPages?: string };
      };
    };

    if (json.error) {
      throw new Error(json.message || `Last.fm error ${json.error}`);
    }

    // Last.fm sends a lone scrobble as an object rather than a list
    const raw = json.recenttracks?.track ?? [];
    const tracks: LastFmTrack[] = Array.isArray(raw) ? raw : [raw];
    if (tracks.length === 0) break;

    for (const t of tracks) {
      if (t["@attr"]?.nowplaying === "true") continue;
      const track = normalizeText(t.name);
      const artist = normalizeText(t.artist?.["#text"]);
      if (!track || !artist) continue;

      const uts = t.date?.uts ? Number(t.date.uts) : undefined;
      events.push({
        platform: "lastfm",
        track,
        artist,
        album: normalizeText(t.album?.["#text"]) || undefined,
        playedAt: uts ? new Date(uts * 1000).toISOString() : undefined,
        msPlayed: DEFAULT_TRACK_MS,
        playCount: 1,
      });
    }

    const totalPages = Number(json.recenttracks?.["@attr"]?.totalPages ?? 1);
    if (page >= totalPages) break;
  }

  if (events.length === 0) {
    throw new Error(`No ${targetYear} scrobbles found for Last.fm user "${cleanUser}".`);
  }

  return {
    id: `lastfm-${cleanUser}-${Date.now()}`,
    platform: "lastfm",
    label: `Last.fm (@${cleanUser})`,
    ingestionMethod: "lastfm",
    events,
    rawCount: events.length,
    dateRange: computeDateRange(events),
    warnings: [],
  };
}
