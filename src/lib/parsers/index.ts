import JSZip from "jszip";
import type { SourceBundle } from "../types";
import {
  parseAppleDailyTracksCsv,
  parseAppleLibraryXml,
  parseApplePlayActivityCsv,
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
  targetYear: number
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
    if (
      firstLine.includes("play duration milliseconds") ||
      firstLine.includes("event end timestamp") ||
      firstLine.includes("media duration in milliseconds") ||
      lower.includes("play activity")
    ) {
      return parseApplePlayActivityCsv(text, targetYear, name);
    }
    if (
      (firstLine.includes("date played") && firstLine.includes("track description")) ||
      lower.includes("play history daily tracks")
    ) {
      return parseAppleDailyTracksCsv(text, targetYear, name);
    }
    return parseGenericCsv(text, targetYear, name);
  }

  return null;
}

/**
 * Accepts any mix of .zip, .csv, .json, .xml files (even multi-platform in one drop!),
 * extracts relevant archives, auto-detects each source, and merges shards per platform.
 */
export async function parseUploadedFiles(
  files: RawUploadFile[],
  targetYear = 2026
): Promise<SourceBundle[]> {
  const bundles: SourceBundle[] = [];

  for (const file of files) {
    const lower = file.name.toLowerCase();

    if (lower.endsWith(".zip")) {
      // Exports often nest zips (Apple's privacy download, Takeout splits), so walk them recursively.
      const textFiles: { name: string; text: string }[] = [];
      const walk = async (content: string | ArrayBuffer | Uint8Array, depth: number) => {
        const zip = await JSZip.loadAsync(content);
        const entries = Object.values(zip.files).filter((entry) => !entry.dir);
        for (const entry of entries) {
          const entryLower = entry.name.toLowerCase();
          if (entryLower.includes("__macosx") || entryLower.split("/").pop()?.startsWith(".")) continue;
          if (entryLower.endsWith(".zip") && depth < 3) {
            await walk(await entry.async("uint8array"), depth + 1);
            continue;
          }
          const isRelevant =
            entryLower.includes("play activity.csv") ||
            entryLower.includes("play history daily tracks.csv") ||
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

      // Prefer Apple's per-play Activity file over the daily rollup when both exist
      const hasAppleActivity = textFiles.some((f) => f.name.toLowerCase().includes("play activity.csv"));
      for (const f of textFiles) {
        if (hasAppleActivity && f.name.toLowerCase().includes("play history daily tracks.csv")) continue;
        const baseName = f.name.split("/").pop() || f.name;
        const parsed = sniffAndParseTextFile(baseName, f.text, targetYear);
        if (parsed && parsed.events.length > 0) bundles.push(parsed);
      }
      continue;
    }

    const text = bufferToString(file.content);
    const parsed = sniffAndParseTextFile(file.name, text, targetYear);
    if (parsed && parsed.events.length > 0) {
      bundles.push(parsed);
    }
  }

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
