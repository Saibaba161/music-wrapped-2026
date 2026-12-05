import type { PlayEvent, SourceBundle } from "../types";
import { computeDateRange, normalizeText, parseDateSafe } from "./normalize";

interface SpotifyExtendedRow {
  ts?: string;
  ms_played?: number;
  master_metadata_track_name?: string | null;
  master_metadata_album_artist_name?: string | null;
  master_metadata_album_album_name?: string | null;
  skipped?: boolean | null;
  reason_end?: string | null;
  spotify_track_uri?: string | null;
}

interface SpotifyAccountRow {
  endTime?: string;
  artistName?: string;
  trackName?: string;
  msPlayed?: number;
}

/**
 * Parses both Spotify Extended Streaming History (`Streaming_History_Audio_*.json`)
 * and Spotify Account Data (`StreamingHistory_music_*.json`).
 */
export function parseSpotifyHistoryJson(
  jsonText: string,
  targetYear = 2026,
  fileName = "Streaming_History_Audio.json"
): SourceBundle {
  const raw = JSON.parse(jsonText) as unknown;
  const rows: (SpotifyExtendedRow & SpotifyAccountRow)[] = Array.isArray(raw) ? raw : [];

  const allEvents: PlayEvent[] = [];
  const yearEvents: PlayEvent[] = [];
  const warnings: string[] = [];

  for (const row of rows) {
    if (!row || typeof row !== "object") continue;

    const track = normalizeText(row.master_metadata_track_name ?? row.trackName ?? "");
    const artist = normalizeText(
      row.master_metadata_album_artist_name ?? row.artistName ?? ""
    );
    if (!track || !artist) continue;

    const msPlayed = Number(row.ms_played ?? row.msPlayed ?? 0);
    const explicitSkip = row.skipped === true || row.reason_end === "fwdbtn";
    const skipped = explicitSkip || (msPlayed > 0 && msPlayed < 20_000);

    // Accidental blips under 3 seconds aren't listens, or skips, unless you pressed skip
    if (msPlayed < 3_000 && !explicitSkip) continue;

    const date = parseDateSafe(row.ts ?? row.endTime);

    const event: PlayEvent = {
      platform: "spotify",
      track,
      artist,
      album: normalizeText(row.master_metadata_album_album_name ?? "") || undefined,
      playedAt: date?.toISOString(),
      msPlayed,
      skipped,
      playCount: skipped && msPlayed < 15_000 ? 0 : 1,
      skipCount: skipped ? 1 : 0,
      externalId: row.spotify_track_uri ?? undefined,
    };

    allEvents.push(event);
    if (date && date.getUTCFullYear() === targetYear) {
      yearEvents.push(event);
    }
  }

  let finalEvents = yearEvents;
  if (yearEvents.length === 0 && allEvents.length > 0) {
    finalEvents = allEvents;
    warnings.push(
      `No ${targetYear} plays found in ${fileName}; showing all ${allEvents.length.toLocaleString()} plays from the file.`
    );
  }

  return {
    id: `spotify-export-${Date.now()}`,
    platform: "spotify",
    label: `Spotify (${fileName})`,
    ingestionMethod: "spotify_export",
    events: finalEvents,
    rawCount: rows.length,
    dateRange: computeDateRange(finalEvents),
    warnings,
  };
}
