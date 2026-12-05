import Papa from "papaparse";
import type { MusicPlatform, PlayEvent, SourceBundle } from "../types";
import {
  DEFAULT_TRACK_MS,
  computeDateRange,
  normalizeText,
  parseDateSafe,
} from "./normalize";

function pickField(row: Record<string, string>, aliases: string[]): string {
  const lower = new Map(Object.entries(row).map(([k, v]) => [k.toLowerCase().trim(), v]));
  for (const a of aliases) {
    const val = lower.get(a);
    if (val !== undefined && val !== "") return val;
  }
  return "";
}

function detectPlatformName(raw: string, fileName: string): MusicPlatform {
  const s = `${raw} ${fileName}`.toLowerCase();
  if (s.includes("apple")) return "apple_music";
  if (s.includes("youtube") || s.includes("ytm")) return "youtube_music";
  if (s.includes("spotify")) return "spotify";
  if (s.includes("tidal")) return "tidal";
  if (s.includes("deezer")) return "deezer";
  if (s.includes("soundcloud")) return "soundcloud";
  if (s.includes("lastfm") || s.includes("last.fm")) return "lastfm";
  if (s.includes("listenbrainz")) return "listenbrainz";
  return "local";
}

/**
 * Parses generic / Deezer / Tidal / Last.fm / Plex / SoundCloud CSV exports.
 */
export function parseGenericCsv(
  csvText: string,
  targetYear = 2026,
  fileName = "music-history.csv"
): SourceBundle {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
  });

  const allEvents: PlayEvent[] = [];
  const yearEvents: PlayEvent[] = [];
  const warnings: string[] = [];

  // Last.fm scrobble exports (lastfm.ghan.nl/export) are named after the username, so spot them by header.
  const header = (parsed.meta.fields ?? []).map((f) => f.toLowerCase().trim());
  const isLastfmExport = header.includes("uts") && header.includes("artist_mbid") && header.includes("track_mbid");
  let detectedPlatform: MusicPlatform = isLastfmExport ? "lastfm" : detectPlatformName("", fileName);

  for (const row of parsed.data) {
    const track = normalizeText(
      pickField(row, [
        "track",
        "track_name",
        "track name",
        "song",
        "song_name",
        "song name",
        "title",
        "name",
      ])
    );
    const artist = normalizeText(
      pickField(row, [
        "artist",
        "artist_name",
        "artist name",
        "creator",
        "band",
        "performer",
      ])
    );
    if (!track || !artist) continue;

    const rowPlatform = pickField(row, ["platform", "source", "service"]);
    const platform = rowPlatform
      ? detectPlatformName(rowPlatform, fileName)
      : detectedPlatform;
    if (rowPlatform) detectedPlatform = platform;

    const album =
      normalizeText(pickField(row, ["album", "album_name", "album name", "release"])) ||
      undefined;
    const genre = normalizeText(pickField(row, ["genre"])) || undefined;

    const rawDate = pickField(row, [
      "played_at",
      "played at",
      "timestamp",
      "date",
      "date_played",
      "time",
      "uts",
      "listened_at",
    ]);
    const numericTs = /^\d{9,13}$/.test(rawDate) ? Number(rawDate) : rawDate;
    const date = parseDateSafe(numericTs);

    const msRaw = Number(
      pickField(row, ["ms_played", "duration_ms", "play_duration_ms", "milliseconds"]) || 0
    );
    const secRaw = Number(pickField(row, ["duration_s", "duration", "seconds"]) || 0);
    const msPlayed =
      msRaw > 0 ? msRaw : secRaw > 0 ? secRaw * 1000 : DEFAULT_TRACK_MS;

    const playCount = Math.max(
      1,
      Number(pickField(row, ["play_count", "plays", "count"]) || 1)
    );

    const event: PlayEvent = {
      platform,
      track,
      artist,
      album,
      genre,
      playedAt: date?.toISOString(),
      msPlayed: msPlayed * playCount,
      playCount,
      skipCount: 0,
      skipped: false,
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
      `No ${targetYear} rows matched in ${fileName}; using all ${allEvents.length.toLocaleString()} plays from the CSV.`
    );
  }

  return {
    id: `csv-${Date.now()}`,
    platform: detectedPlatform,
    label: isLastfmExport ? "Last.fm scrobbles" : `Imported CSV (${fileName})`,
    ingestionMethod: "generic_csv",
    events: finalEvents,
    rawCount: parsed.data.length,
    dateRange: computeDateRange(finalEvents),
    warnings,
  };
}
