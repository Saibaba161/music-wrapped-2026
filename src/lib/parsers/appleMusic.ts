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

/**
 * Parses Apple Privacy Export: `Apple Music Play Activity.csv`
 */
export function parseApplePlayActivityCsv(
  csvText: string,
  targetYear = 2026,
  fileName = "Apple Music Play Activity.csv"
): SourceBundle {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
  });

  const allEvents: PlayEvent[] = [];
  const yearEvents: PlayEvent[] = [];
  const warnings: string[] = [];

  for (const row of parsed.data) {
    const track = normalizeText(
      getCol(row, ["Song Name", "Content Name", "Original Title", "Track Name"])
    );
    const artist = normalizeText(getCol(row, ["Artist Name", "Artist"]));
    if (!track || !artist) continue;

    const mediaType = getCol(row, ["Media Type", "Item Type"]).toUpperCase();
    if (mediaType.includes("VIDEO") && !mediaType.includes("AUDIO")) continue;

    const eventType = getCol(row, ["Event Type"]).toUpperCase();
    if (eventType === "PLAY_START" || eventType === "LYRIC_DISPLAY") continue;

    const msPlayed = Number(
      getCol(row, ["Play Duration Milliseconds", "Media Duration In Milliseconds"]) || 0
    );
    const trackDurationMs =
      Number(getCol(row, ["Media Duration In Milliseconds"]) || 0) || undefined;

    const endReason = getCol(row, ["End Reason Type"]).toUpperCase();
    const skipped =
      endReason.includes("SKIP") ||
      endReason.includes("MANUALLY_SELECTED") ||
      (msPlayed > 0 && msPlayed < 20_000);

    // Filter out accidental 0-3s scrub blips unless explicitly a skip
    if (msPlayed < 3_000 && !skipped) continue;

    const rawDate = getCol(row, [
      "Event End Timestamp",
      "Event Start Timestamp",
      "Event Received Timestamp",
    ]);
    const date = parseDateSafe(rawDate);
    const playedAt = date?.toISOString();

    const event: PlayEvent = {
      platform: "apple_music",
      track,
      artist,
      album: normalizeText(getCol(row, ["Album Name", "Container Name"])) || undefined,
      genre: normalizeText(getCol(row, ["Genre"])) || undefined,
      playedAt,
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

  return {
    id: `apple-activity-${Date.now()}`,
    platform: "apple_music",
    label: `Apple Music (${fileName})`,
    ingestionMethod: "apple_privacy_csv",
    events: finalEvents,
    rawCount: parsed.data.length,
    dateRange: computeDateRange(finalEvents),
    warnings,
  };
}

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
  });

  const allEvents: PlayEvent[] = [];
  const yearEvents: PlayEvent[] = [];
  const warnings: string[] = [];

  for (const row of parsed.data) {
    const desc = normalizeText(getCol(row, ["Track Description", "Content Name"]));
    if (!desc) continue;

    let artist = normalizeText(getCol(row, ["Artist Name"]));
    let track = desc;

    if (!artist && desc.includes(" - ")) {
      const idx = desc.indexOf(" - ");
      artist = normalizeText(desc.slice(0, idx));
      track = normalizeText(desc.slice(idx + 3));
    }
    if (!artist) artist = "Unknown Artist";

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
