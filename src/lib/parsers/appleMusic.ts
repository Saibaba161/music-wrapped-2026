import Papa from "papaparse";
import { XMLParser } from "fast-xml-parser";
import type { PlayEvent, SourceBundle } from "../types";
import {
  DEFAULT_TRACK_MS,
  computeDateRange,
  normalizeText,
  parseDateSafe,
} from "./normalize";

function getCol(row: Record<string, string>, candidates: string[]): string {
  for (const key of candidates) {
    if (row[key] !== undefined && row[key] !== "") return row[key];
  }
  const lowerMap = new Map(Object.entries(row).map(([k, v]) => [k.toLowerCase().trim(), v]));
  for (const key of candidates) {
    const hit = lowerMap.get(key.toLowerCase());
    if (hit !== undefined && hit !== "") return hit;
  }
  return "";
}

/* ------------------------------ Who sang what ------------------------------ */

/**
 * Apple's newer Play Activity file has no artist column. The same export names artists elsewhere:
 * Daily Tracks and Recently Played as "Artist - Title", Track Play History likewise, and
 * Library Tracks.json as plain fields. This index answers "who sang this title (on this day)?".
 */
export interface AppleArtistIndex {
  byTitle: Map<string, Map<string, number>>;
  byTitleDay: Map<string, Map<string, number>>;
  size: number;
}

const titleKey = (title: string) => normalizeText(title).toLowerCase();
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

function bump(map: Map<string, Map<string, number>>, key: string, artist: string, weight: number) {
  let m = map.get(key);
  if (!m) map.set(key, (m = new Map()));
  m.set(artist, (m.get(artist) ?? 0) + weight);
}

/** Every way to read "A - B - C" as artist and title; titles often contain " - " themselves. */
export function splitTrackDescription(desc: string): { artist: string; title: string }[] {
  const parts = desc.split(" - ");
  const out: { artist: string; title: string }[] = [];
  for (let i = 1; i < parts.length; i++) {
    const artist = normalizeText(parts.slice(0, i).join(" - "));
    const title = normalizeText(parts.slice(i).join(" - "));
    if (artist && title) out.push({ artist, title });
  }
  return out;
}

export function emptyAppleArtistIndex(): AppleArtistIndex {
  return { byTitle: new Map(), byTitleDay: new Map(), size: 0 };
}

/** Adds one of Apple's side files to the index. Returns false when the file isn't one of them. */
export function addToAppleArtistIndex(index: AppleArtistIndex, fileName: string, text: string): boolean {
  const lower = fileName.toLowerCase();
  if (lower.endsWith("library tracks.json")) {
    let rows: unknown;
    try {
      rows = JSON.parse(text);
    } catch {
      return false;
    }
    if (!Array.isArray(rows)) return false;
    for (const r of rows as Record<string, unknown>[]) {
      const title = normalizeText(String(r?.["Title"] ?? ""));
      const artist = normalizeText(String(r?.["Artist"] ?? r?.["Album Artist"] ?? ""));
      if (title && artist) {
        bump(index.byTitle, titleKey(title), artist, 5);
        index.size++;
      }
    }
    return true;
  }
  const isDaily = lower.includes("play history daily tracks");
  const isRecent = lower.includes("recently played tracks");
  const isHistory = lower.includes("track play history");
  if (!isDaily && !isRecent && !isHistory) return false;

  const rows = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true }).data;
  for (const row of rows) {
    const desc = normalizeText(getCol(row, ["Track Description", "Track Name", "Content Name"]));
    if (!desc) continue;
    const plays = Math.max(1, Number(getCol(row, ["Play Count"]) || 1));
    const date = isDaily ? parseDateSafe(getCol(row, ["Date Played", "Date"])) : null;
    for (const { artist, title } of splitTrackDescription(desc)) {
      bump(index.byTitle, titleKey(title), artist, plays);
      if (date) bump(index.byTitleDay, `${titleKey(title)}|${dayKey(date)}`, artist, plays);
    }
    index.size++;
  }
  return true;
}

const strongest = (m: Map<string, number> | undefined) =>
  m && m.size ? [...m].sort((a, b) => b[1] - a[1])[0][0] : "";

export function lookupAppleArtist(index: AppleArtistIndex | undefined, title: string, when: Date | null): string {
  if (!index || !index.size) return "";
  const t = titleKey(title);
  if (when) {
    // Apple doesn't say which time zone Daily Tracks dates are in, so look a day either side
    for (const shift of [0, -1, 1]) {
      const hit = strongest(index.byTitleDay.get(`${t}|${dayKey(new Date(when.getTime() + shift * 86_400_000))}`));
      if (hit) return hit;
    }
  }
  return strongest(index.byTitle.get(t));
}

/* ------------------------------ Play Activity ------------------------------ */

export interface PlayActivityStats {
  /** Song plays in the file (after skipping lyric views, videos and scrub blips) */
  plays: number;
  /** Plays we couldn't name an artist for */
  noArtist: number;
  /** The file has no artist column at all (Apple's 2026 layout) */
  noArtistColumn: boolean;
}

/**
 * Parses Apple Privacy Export: `Apple Music Play Activity.csv`, naming artists from the
 * export's other files when the file itself doesn't.
 */
export function parseApplePlayActivity(
  csvText: string,
  targetYear = 2026,
  fileName = "Apple Music Play Activity.csv",
  artists?: AppleArtistIndex
): { bundle: SourceBundle; stats: PlayActivityStats } {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.replace(/^﻿/, "").trim(),
  });
  const fields = (parsed.meta.fields ?? []).map((f) => f.toLowerCase());
  const stats: PlayActivityStats = {
    plays: 0,
    noArtist: 0,
    noArtistColumn: !fields.includes("artist name") && !fields.includes("artist"),
  };

  const allEvents: PlayEvent[] = [];
  const yearEvents: PlayEvent[] = [];
  const warnings: string[] = [];

  for (const row of parsed.data) {
    const track = normalizeText(
      getCol(row, ["Song Name", "Content Name", "Original Title", "Track Name"])
    );
    if (!track) continue;

    const mediaType = getCol(row, ["Media Type", "Item Type"]).toUpperCase();
    if (mediaType.includes("VIDEO") && !mediaType.includes("AUDIO")) continue;

    // PLAY_START only marks a start and LYRIC_DISPLAY is lyrics on screen; counting them doubles plays
    const eventType = getCol(row, ["Event Type"]).toUpperCase();
    if (eventType && eventType !== "PLAY_END") continue;

    const mediaMs = Number(getCol(row, ["Media Duration In Milliseconds"]) || 0);
    let msPlayed = Number(getCol(row, ["Play Duration Milliseconds"]) || 0);
    const trackDurationMs = mediaMs > 0 ? mediaMs : undefined;

    const endReason = getCol(row, ["End Reason Type"]).toUpperCase();
    // Older exports log -1 when Apple lost the duration; a play that ran to the end lasted the song
    if (msPlayed <= 0 && endReason === "NATURAL_END_OF_TRACK" && mediaMs > 0) msPlayed = mediaMs;

    const explicitSkip = endReason.includes("SKIP") || endReason.includes("MANUALLY_SELECTED");
    const skipped = explicitSkip || (msPlayed > 0 && msPlayed < 20_000);

    // Filter out accidental 0-3s scrub blips unless explicitly a skip
    if (msPlayed < 3_000 && !explicitSkip) continue;

    const rawDate = getCol(row, [
      "Event End Timestamp",
      "Event Start Timestamp",
      "Event Timestamp",
      "Event Received Timestamp",
    ]);
    const date = parseDateSafe(rawDate);

    stats.plays++;
    const containerType = getCol(row, ["Container Type"]).toUpperCase();
    const artist =
      normalizeText(getCol(row, ["Artist Name", "Artist"])) ||
      lookupAppleArtist(artists, track, date) ||
      // The container's artist is only the song's when you played from that artist's page or album
      (containerType === "ARTIST" || containerType === "ALBUM" ? normalizeText(getCol(row, ["Container Artist Name"])) : "");
    if (!artist) {
      stats.noArtist++;
      continue;
    }

    const event: PlayEvent = {
      platform: "apple_music",
      track,
      artist,
      album: normalizeText(getCol(row, ["Album Name", "Container Album Name"])) || undefined,
      genre: normalizeText(getCol(row, ["Genre"])) || undefined,
      playedAt: date?.toISOString(),
      msPlayed: msPlayed > 0 ? msPlayed : skipped ? 10_000 : DEFAULT_TRACK_MS,
      trackDurationMs,
      skipped,
      playCount: skipped && msPlayed < 15_000 ? 0 : 1,
      skipCount: skipped ? 1 : 0,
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
      `No ${targetYear} rows found in ${fileName}; showing all ${allEvents.length.toLocaleString()} plays from the archive instead.`
    );
  }
  if (stats.noArtist > 0 && allEvents.length > 0) {
    warnings.push(
      `${stats.noArtist.toLocaleString()} of ${stats.plays.toLocaleString()} plays had no artist in Apple’s file and were left out.`
    );
  }

  return {
    bundle: {
      id: `apple-activity-${Date.now()}`,
      platform: "apple_music",
      label: `Apple Music (${fileName})`,
      ingestionMethod: "apple_privacy_csv",
      events: finalEvents,
      rawCount: parsed.data.length,
      dateRange: computeDateRange(finalEvents),
      warnings,
    },
    stats,
  };
}

export function parseApplePlayActivityCsv(
  csvText: string,
  targetYear = 2026,
  fileName = "Apple Music Play Activity.csv",
  artists?: AppleArtistIndex
): SourceBundle {
  return parseApplePlayActivity(csvText, targetYear, fileName, artists).bundle;
}

/* ------------------------------ Daily Tracks ------------------------------ */

/**
 * Parses Apple Privacy Export: `Apple Music - Play History Daily Tracks.csv`
 */
export function parseAppleDailyTracksCsv(
  csvText: string,
  targetYear = 2026,
  fileName = "Apple Music - Play History Daily Tracks.csv"
): SourceBundle {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.replace(/^﻿/, "").trim(),
  });

  const allEvents: PlayEvent[] = [];
  const yearEvents: PlayEvent[] = [];
  const warnings: string[] = [];

  for (const row of parsed.data) {
    const desc = normalizeText(getCol(row, ["Track Description", "Content Name"]));
    if (!desc) continue;
    if (getCol(row, ["Media type", "Media Type"]).toUpperCase().includes("VIDEO")) continue;

    let artist = normalizeText(getCol(row, ["Artist Name"]));
    let track = normalizeText(getCol(row, ["Song Name"])) || desc;

    // "Artist - Title"; the title keeps any " - " of its own ("Hukum - Thalaivar Alappara")
    if (!artist) {
      const first = splitTrackDescription(desc)[0];
      // Radio stations and bookkeeping rows have no artist; leave them out rather than invent one
      if (!first) continue;
      artist = first.artist;
      track = first.title;
    }

    const playCount = Math.max(0, Number(getCol(row, ["Play Count"]) || 1));
    const skipCount = Math.max(0, Number(getCol(row, ["Skip Count"]) || 0));
    const totalMs = Number(getCol(row, ["Play Duration Milliseconds"]) || 0);

    if (playCount === 0 && skipCount === 0) continue;

    const date = parseDateSafe(getCol(row, ["Date Played", "Date"]));
    const playedAt = date?.toISOString();

    const event: PlayEvent = {
      platform: "apple_music",
      track,
      artist,
      playedAt,
      msPlayed: totalMs > 0 ? totalMs : Math.max(1, playCount) * DEFAULT_TRACK_MS,
      playCount,
      skipCount,
      skipped: playCount === 0 && skipCount > 0,
      externalId: getCol(row, ["Track Identifier"]) || undefined,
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
      `No ${targetYear} entries found in ${fileName}; using all ${allEvents.length.toLocaleString()} daily records.`
    );
  } else {
    warnings.push(
      "Daily rollup file provides exact dates and play counts; hourly clock data requires Play Activity.csv."
    );
  }

  return {
    id: `apple-daily-${Date.now()}`,
    platform: "apple_music",
    label: `Apple Music Daily History (${fileName})`,
    ingestionMethod: "apple_daily_csv",
    events: finalEvents,
    rawCount: parsed.data.length,
    dateRange: computeDateRange(finalEvents),
    warnings,
  };
}


/**
 * Helper to convert ordered fast-xml-parser plist <dict> children into a JS object.
 */
type OrderedNode = Record<string, unknown>;

function extractText(node: OrderedNode | undefined): string {
  if (!node) return "";
  const val = Object.values(node)[0];
  if (Array.isArray(val) && val.length > 0) {
    const first = val[0] as Record<string, unknown>;
    if ("#text" in first) return String(first["#text"]);
  }
  return "";
}

function parsePlistValue(node: OrderedNode): unknown {
  if ("string" in node) return extractText(node);
  if ("date" in node) return extractText(node);
  if ("integer" in node) return Number(extractText(node));
  if ("real" in node) return Number(extractText(node));
  if ("true" in node) return true;
  if ("false" in node) return false;
  if ("dict" in node) {
    return parsePlistDict((node.dict as OrderedNode[]) || []);
  }
  if ("array" in node) {
    return ((node.array as OrderedNode[]) || []).map(parsePlistValue);
  }
  return undefined;
}

function parsePlistDict(children: OrderedNode[]): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  let currentKey: string | null = null;

  for (const child of children) {
    if ("#text" in child) continue;
    if ("key" in child) {
      currentKey = extractText(child).trim();
    } else if (currentKey !== null) {
      result[currentKey] = parsePlistValue(child);
      currentKey = null;
    }
  }
  return result;
}

/**
 * Parses macOS Music.app `Library.xml` export (File -> Library -> Export Library...)
 */
export function parseAppleLibraryXml(
  xmlText: string,
  targetYear = 2026,
  fileName = "Library.xml"
): SourceBundle {
  const parser = new XMLParser({
    preserveOrder: true,
    ignoreAttributes: true,
    trimValues: true,
    processEntities: true,
  });

  const ordered = parser.parse(xmlText) as OrderedNode[];
  const plistNode = ordered.find((n) => "plist" in n);
  const plistChildren = (plistNode?.plist as OrderedNode[]) || [];
  const rootDictNode = plistChildren.find((n) => "dict" in n);
  const rootDict = rootDictNode
    ? parsePlistDict((rootDictNode.dict as OrderedNode[]) || [])
    : {};

  const tracksDict = (rootDict["Tracks"] as Record<string, Record<string, unknown>>) || {};

  const allEvents: PlayEvent[] = [];
  const yearEvents: PlayEvent[] = [];
  const warnings: string[] = [];

  for (const trackObj of Object.values(tracksDict)) {
    if (!trackObj || typeof trackObj !== "object") continue;

    // Exclude podcasts/audiobooks/movies if flagged
    if (trackObj["Podcast"] === true || trackObj["Has Video"] === true) continue;

    const track = normalizeText(String(trackObj["Name"] ?? ""));
    const artist = normalizeText(
      String(trackObj["Artist"] ?? trackObj["Album Artist"] ?? "")
    );
    if (!track || !artist) continue;

    const playCount = Number(trackObj["Play Count"] ?? 0);
    const skipCount = Number(trackObj["Skip Count"] ?? 0);
    if (playCount <= 0 && skipCount <= 0) continue;

    const totalTimeMs = Number(trackObj["Total Time"] ?? DEFAULT_TRACK_MS);
    const playDateRaw = trackObj["Play Date UTC"] as string | undefined;
    const playDate = parseDateSafe(playDateRaw);

    const event: PlayEvent = {
      platform: "apple_music",
      track,
      artist,
      album: normalizeText(String(trackObj["Album"] ?? "")) || undefined,
      genre: normalizeText(String(trackObj["Genre"] ?? "")) || undefined,
      playedAt: playDate?.toISOString(),
      msPlayed: Math.max(1, playCount) * (totalTimeMs > 0 ? totalTimeMs : DEFAULT_TRACK_MS),
      trackDurationMs: totalTimeMs > 0 ? totalTimeMs : undefined,
      playCount,
      skipCount,
      skipped: playCount === 0 && skipCount > 0,
    };

    allEvents.push(event);
    if (playDate && playDate.getUTCFullYear() === targetYear) {
      yearEvents.push(event);
    }
  }

  let finalEvents = yearEvents;
  if (yearEvents.length === 0 && allEvents.length > 0) {
    finalEvents = allEvents;
    warnings.push(
      `No tracks had a last-played date in ${targetYear}; showing all ${allEvents.length.toLocaleString()} played tracks from your Library.xml.`
    );
  } else if (yearEvents.length > 0) {
    warnings.push(
      `macOS Library.xml filters to tracks played in ${targetYear}, using cumulative library play counts for those tracks. For exact per-stream timestamps, also import Apple Privacy's Play Activity.csv.`
    );
  }

  return {
    id: `apple-xml-${Date.now()}`,
    platform: "apple_music",
    label: `Apple Music Library (${fileName})`,
    ingestionMethod: "apple_library_xml",
    events: finalEvents,
    rawCount: Object.keys(tracksDict).length,
    dateRange: computeDateRange(finalEvents),
    warnings,
  };
}
