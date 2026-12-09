import JSZip from "jszip";
import type { SourceBundle } from "../types";
import {
  addToAppleArtistIndex,
  emptyAppleArtistIndex,
  parseAppleDailyTracksCsv,
  parseAppleLibraryXml,
  parseApplePlayActivity,
  type AppleArtistIndex,
} from "./appleMusic";
import {
  parseYouTubeTakeoutHtml,
  parseYouTubeTakeoutJson,
} from "./youtubeMusic";
import { parseSpotifyHistoryJson } from "./spotify";
import { parseGenericCsv } from "./genericCsv";
import { computeDateRange } from "./normalize";

export interface RawUploadFile {
  name: string;
  content: string | ArrayBuffer;
}

function bufferToString(content: string | ArrayBuffer): string {
  if (typeof content === "string") return content;
  return new TextDecoder("utf-8").decode(content);
}

function sniffAndParseTextFile(
  name: string,
  text: string,
  targetYear: number,
  appleArtists?: AppleArtistIndex
): SourceBundle | null {
  const lower = name.toLowerCase();
  const head = text.slice(0, 1200);

  // 1. macOS Music.app Library.xml
  if (
    lower.endsWith(".xml") ||
    (head.includes("<plist") && head.includes("<key>Tracks</key>"))
  ) {
    return parseAppleLibraryXml(text, targetYear, name);
  }

  // 1b. Google Takeout HTML watch-history.html fallback
  if (
    lower.endsWith(".html") ||
    lower.endsWith(".htm") ||
    (head.includes("outer-cell") && head.toLowerCase().includes("youtube"))
  ) {
    return parseYouTubeTakeoutHtml(text, targetYear, name);
  }

  // 2. JSON files (YouTube Takeout vs Spotify)
  if (lower.endsWith(".json") || head.trimStart().startsWith("[")) {
    if (
      head.includes('"YouTube Music"') ||
      head.includes('"titleUrl"') ||
      lower.includes("watch-history")
    ) {
      return parseYouTubeTakeoutJson(text, targetYear, name);
    }
    if (
      head.includes("master_metadata_track_name") ||
      head.includes("ms_played") ||
      head.includes("msPlayed") ||
      head.includes("endTime") ||
      lower.includes("streaming_history") ||
      lower.includes("streaminghistory")
    ) {
      return parseSpotifyHistoryJson(text, targetYear, name);
    }
    return null;
  }

  // 3. CSV files (Apple Play Activity, Apple Daily Tracks, Generic)
  if (lower.endsWith(".csv") || head.includes(",")) {
    const firstLine = text.split(/\r?\n/, 1)[0]?.toLowerCase() ?? "";
    // Daily Tracks also has a play duration column, so recognise it before Play Activity
    if (
      (firstLine.includes("date played") && firstLine.includes("track description")) ||
      lower.includes("play history daily tracks")
    ) {
      return parseAppleDailyTracksCsv(text, targetYear, name);
    }
    if (
      firstLine.includes("play duration milliseconds") ||
      firstLine.includes("event end timestamp") ||
      firstLine.includes("media duration in milliseconds") ||
      lower.includes("play activity")
    ) {
      return parseApplePlayActivity(text, targetYear, name, appleArtists).bundle;
    }
    return parseGenericCsv(text, targetYear, name);
  }

  return null;
}

const isPlayActivity = (name: string) => name.toLowerCase().includes("play activity") && name.toLowerCase().endsWith(".csv");
const isDailyTracks = (name: string) => name.toLowerCase().includes("play history daily tracks");
const baseName = (name: string) => name.split("/").pop() || name;

/** Apple export files that only tell us who sang what, never plays of their own */
const APPLE_SIDE_FILES = ["recently played tracks.csv", "track play history.csv", "library tracks.json"];

/** The message people see when Apple's Play Activity file can't be read on its own */
export const APPLE_NEEDS_ZIP =
  "Apple’s Play Activity file doesn’t list artists any more. Add the whole zip from Apple instead, and we’ll match them up.";

/** Spotify sends each package separately; the technical log has no song names */
export const SPOTIFY_TECH_LOG =
  "This is Spotify’s Technical log information, which doesn’t list your songs. On Spotify’s privacy page, tick Account data and request it. That’s the one with your plays.";

/**
 * Accepts any mix of .zip, .csv, .json, .xml files (even multi-platform in one drop!),
 * extracts relevant archives, auto-detects each source, and merges shards per platform.
 */
export async function parseUploadedFiles(
  files: RawUploadFile[],
  targetYear = 2026
): Promise<SourceBundle[]> {
  // 1. Gather every text file, from loose files and from (nested) zips alike
  const textFiles: { name: string; text: string }[] = [];
  let sawSpotifyTechLog = false;
  for (const file of files) {
    if (!file.name.toLowerCase().endsWith(".zip")) {
      textFiles.push({ name: file.name, text: bufferToString(file.content) });
      continue;
    }
    // Exports often nest zips (Apple's privacy download, Takeout splits), so walk them recursively.
    const walk = async (content: string | ArrayBuffer | Uint8Array, depth: number) => {
      const zip = await JSZip.loadAsync(content);
      const entries = Object.values(zip.files).filter((entry) => !entry.dir);
      for (const entry of entries) {
        const entryLower = entry.name.toLowerCase();
        if (entryLower.includes("__macosx") || entryLower.split("/").pop()?.startsWith(".")) continue;
        if (entryLower.includes("spotify technical log information")) sawSpotifyTechLog = true;
        if (entryLower.endsWith(".zip") && depth < 4) {
          await walk(await entry.async("uint8array"), depth + 1);
          continue;
        }
        const isRelevant =
          entryLower.includes("play activity.csv") ||
          entryLower.includes("play history daily tracks.csv") ||
          APPLE_SIDE_FILES.some((f) => entryLower.endsWith(f)) ||
          entryLower.endsWith("watch-history.json") ||
          entryLower.endsWith("watch-history.html") ||
          entryLower.includes("streaming_history_audio") ||
          entryLower.includes("streaminghistory_music") ||
          entryLower.includes("streaminghistory") ||
          entryLower.endsWith("library.xml");
        if (!isRelevant) continue;
        textFiles.push({ name: entry.name, text: await entry.async("string") });
      }
    };
    await walk(file.content, 0);
  }

  // 2. Apple's newer Play Activity has no artists; the export's other files name them
  const appleArtists = emptyAppleArtistIndex();
  for (const f of textFiles) addToAppleArtistIndex(appleArtists, baseName(f.name), f.text);

  // 3. Parse. Apple's per-play file beats the daily rollup, unless it couldn't name most artists.
  const bundles: SourceBundle[] = [];
  const activity = textFiles.filter((f) => isPlayActivity(baseName(f.name)));
  const daily = textFiles.filter((f) => isDailyTracks(baseName(f.name)));
  let useDaily = activity.length === 0;
  let activityMissingArtists = false;
  for (const f of activity) {
    const { bundle, stats } = parseApplePlayActivity(f.text, targetYear, baseName(f.name), appleArtists);
    const named = stats.plays ? 1 - stats.noArtist / stats.plays : 0;
    if (daily.length && named < 0.6) {
      useDaily = true;
      continue;
    }
    // Without the rest of the export most plays have no artist; a Wrapped of the few left would mislead
    if (stats.noArtistColumn && named < 0.6) {
      activityMissingArtists = true;
      continue;
    }
    if (bundle.events.length > 0) bundles.push(bundle);
  }
  for (const f of textFiles) {
    const name = baseName(f.name);
    if (isPlayActivity(name) || APPLE_SIDE_FILES.some((s) => name.toLowerCase().endsWith(s))) continue;
    if (isDailyTracks(name) && !useDaily) continue;
    const parsed = sniffAndParseTextFile(name, f.text, targetYear, appleArtists);
    if (parsed && parsed.events.length > 0) bundles.push(parsed);
  }
  if (!bundles.length && activityMissingArtists) throw new Error(APPLE_NEEDS_ZIP);
  if (!bundles.length && sawSpotifyTechLog) throw new Error(SPOTIFY_TECH_LOG);

  // Merge multi-shard bundles of the same ingestionMethod + platform (e.g. Spotify _0.json + _1.json)
  const mergedMap = new Map<string, SourceBundle>();
  for (const bundle of bundles) {
    const key = `${bundle.platform}::${bundle.ingestionMethod}`;
    const existing = mergedMap.get(key);
    if (!existing) {
      mergedMap.set(key, { ...bundle });
    } else {
      existing.events = [...existing.events, ...bundle.events];
      existing.rawCount += bundle.rawCount;
      existing.dateRange = computeDateRange(existing.events);
      existing.warnings = Array.from(new Set([...existing.warnings, ...bundle.warnings]));
      if (!existing.label.includes("merged")) {
        existing.label = `${existing.label.split("(")[0].trim()} (merged files)`;
      }
    }
  }

  return Array.from(mergedMap.values());
}
