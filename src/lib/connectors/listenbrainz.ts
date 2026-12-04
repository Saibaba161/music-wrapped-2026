import type { PlayEvent, SourceBundle } from "../types";
import { DEFAULT_TRACK_MS, computeDateRange, normalizeText } from "../parsers/normalize";

interface LBListen {
  listened_at?: number;
  track_metadata?: {
    artist_name?: string;
    track_name?: string;
    release_name?: string;
    additional_info?: {
      duration_ms?: number;
      duration?: number;
    };
  };
}

/**
 * Fetches full-year 2026 listens from ListenBrainz (100% free, zero API keys!).
 */
export async function fetchListenBrainzBundle(
  username: string,
  targetYear = 2026
): Promise<SourceBundle> {
  const cleanUser = username.trim();
  if (!cleanUser) throw new Error("ListenBrainz username is required.");

  const yearStart = Math.floor(Date.UTC(targetYear, 0, 1, 0, 0, 0) / 1000);
  const yearEnd = Math.floor(Date.UTC(targetYear + 1, 0, 1, 0, 0, 0) / 1000);

  const events: PlayEvent[] = [];
  let maxTs = yearEnd;
  const maxPages = 15; // Up to 1,500 most recent listens in targetYear quickly

  for (let page = 0; page < maxPages; page++) {
    const url = `https://api.listenbrainz.org/1/user/${encodeURIComponent(
      cleanUser
    )}/listens?count=100&max_ts=${maxTs}&min_ts=${yearStart}`;

    const res = await fetch(url, {
      headers: { "User-Agent": "MusicWrapped2026/1.0" },
      cache: "no-store",
    });

    if (res.status === 404) {
      throw new Error(`ListenBrainz user "${cleanUser}" was not found.`);
    }
    if (!res.ok) {
      throw new Error(`ListenBrainz API error (${res.status}).`);
    }

    const json = (await res.json()) as {
      payload?: { listens?: LBListen[] };
    };
    const listens = json.payload?.listens ?? [];
    if (listens.length === 0) break;

    let oldestInPage = maxTs;
    for (const item of listens) {
      const ts = item.listened_at;
      const meta = item.track_metadata;
      if (!ts || !meta?.track_name || !meta?.artist_name) continue;
      if (ts < oldestInPage) oldestInPage = ts;
      if (ts < yearStart || ts >= yearEnd) continue;

      const durMs =
        meta.additional_info?.duration_ms ??
        (meta.additional_info?.duration
          ? meta.additional_info.duration * 1000
          : DEFAULT_TRACK_MS);

      events.push({
        platform: "listenbrainz",
        track: normalizeText(meta.track_name),
        artist: normalizeText(meta.artist_name),
        album: normalizeText(meta.release_name) || undefined,
        playedAt: new Date(ts * 1000).toISOString(),
        msPlayed: durMs > 0 ? durMs : DEFAULT_TRACK_MS,
        playCount: 1,
      });
    }

    if (listens.length < 100 || oldestInPage <= yearStart) break;
    maxTs = oldestInPage;
  }

  if (events.length === 0) {
    throw new Error(
      `No ${targetYear} listens found for ListenBrainz user "${cleanUser}".`
    );
  }

  return {
    id: `listenbrainz-${cleanUser}-${Date.now()}`,
    platform: "listenbrainz",
    label: `ListenBrainz (@${cleanUser})`,
    ingestionMethod: "listenbrainz",
    events,
    rawCount: events.length,
    dateRange: computeDateRange(events),
    warnings: [],
  };
}
