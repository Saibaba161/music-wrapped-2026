import type { PlayEvent, SourceBundle } from "../types";
import {
  DEFAULT_TRACK_MS,
  cleanYouTubeArtist,
  cleanYouTubeTitle,
  computeDateRange,
  normalizeText,
  parseDateSafe,
} from "./normalize";

interface TakeoutEntry {
  header?: string;
  title?: string;
  titleUrl?: string;
  subtitles?: { name?: string; url?: string }[];
  time?: string;
  products?: string[];
}

/**
 * Parses Google Takeout `watch-history.json` and extracts YouTube Music plays.
 */
export function parseYouTubeTakeoutJson(
  jsonText: string,
  targetYear = 2026,
  fileName = "watch-history.json"
): SourceBundle {
  const raw = JSON.parse(jsonText) as unknown;
  const entries: TakeoutEntry[] = Array.isArray(raw) ? raw : [];

  const allMusicEvents: PlayEvent[] = [];
  const yearMusicEvents: PlayEvent[] = [];
  const warnings: string[] = [];

  for (const item of entries) {
    if (!item || typeof item !== "object" || !item.title) continue;

    const header = (item.header || "").toLowerCase();
    const url = (item.titleUrl || "").toLowerCase();
    const subtitleRaw = item.subtitles?.[0]?.name || "";

    const isExplicitYTMusic =
      header.includes("youtube music") ||
      url.includes("music.youtube.com") ||
      /\s*-\s*topic$/i.test(subtitleRaw) ||
      /vevo$/i.test(subtitleRaw);

    if (!isExplicitYTMusic) continue;

    // Ignore deleted videos
    if (item.title.toLowerCase().includes("a video that has been removed")) continue;

    let track = cleanYouTubeTitle(item.title);
    let artist = cleanYouTubeArtist(subtitleRaw);

    // Many YouTube music videos use "Artist - Song Title" format in title
    if ((!artist || artist.toLowerCase() === "unknown") && track.includes(" - ")) {
      const idx = track.indexOf(" - ");
      artist = normalizeText(track.slice(0, idx));
      track = normalizeText(track.slice(idx + 3));
    } else if (
      track.includes(" - ") &&
      artist &&
      track.toLowerCase().startsWith(artist.toLowerCase() + " - ")
    ) {
      track = normalizeText(track.slice(artist.length + 3));
    }

    if (!track || !artist) continue;

    const date = parseDateSafe(item.time);
    const event: PlayEvent = {
      platform: "youtube_music",
      track,
      artist,
      playedAt: date?.toISOString(),
      msPlayed: DEFAULT_TRACK_MS,
      playCount: 1,
      skipCount: 0,
      skipped: false,
    };

    allMusicEvents.push(event);
    if (date && date.getUTCFullYear() === targetYear) {
      yearMusicEvents.push(event);
    }
  }

  let finalEvents = yearMusicEvents;
  if (yearMusicEvents.length === 0 && allMusicEvents.length > 0) {
    finalEvents = allMusicEvents;
    warnings.push(
      `No ${targetYear} YouTube Music plays found in ${fileName}; showing all ${allMusicEvents.length.toLocaleString()} music plays from the archive.`
    );
  }

  warnings.push(
    "Google Takeout records exact play timestamps without listen durations, so YouTube Music minutes are estimated using average song duration."
  );

  return {
    id: `ytmusic-takeout-${Date.now()}`,
    platform: "youtube_music",
    label: `YouTube Music (${fileName})`,
    ingestionMethod: "yt_takeout",
    events: finalEvents,
    rawCount: entries.length,
    dateRange: computeDateRange(finalEvents),
    warnings,
  };
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

/**
 * Fallback parser for Google Takeout default HTML format (`watch-history.html`),
 * so users who forget to switch Takeout to JSON still get full 2026 YouTube Music stats!
 */
export function parseYouTubeTakeoutHtml(
  htmlText: string,
  targetYear = 2026,
  fileName = "watch-history.html"
): SourceBundle {
  const blocks = htmlText.split(/<div class="outer-cell/i).slice(1);
  const allEvents: PlayEvent[] = [];
  const yearEvents: PlayEvent[] = [];
  const warnings: string[] = [];

  for (const block of blocks) {
    const isYTMusic =
      /YouTube Music/i.test(block) ||
      /music\.youtube\.com/i.test(block) ||
      /\s-\sTopic</i.test(block);
    if (!isYTMusic) continue;

    // Extract anchors inside content-cell
    const links = Array.from(
      block.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([^<]+)<\/a>/gi)
    );
    if (links.length === 0) continue;

    let track = cleanYouTubeTitle(decodeHtmlEntities(links[0][2]));
    let artist = links[1]
      ? cleanYouTubeArtist(decodeHtmlEntities(links[1][2]))
      : "";

    if ((!artist || artist.toLowerCase() === "unknown") && track.includes(" - ")) {
      const idx = track.indexOf(" - ");
      artist = normalizeText(track.slice(0, idx));
      track = normalizeText(track.slice(idx + 3));
    }
    if (!track || !artist) continue;

    // Extract timestamp usually after the last <br> before </div>
    const stripped = decodeHtmlEntities(
      block
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
    );
    const dateMatch = stripped.match(
      /([A-Z][a-z]{2}\s+\d{1,2},\s+\d{4},\s+\d{1,2}:\d{2}:\d{2}\s*(?:AM|PM)?(?:\s+[A-Z]{2,5})?|\d{1,2}\s+[A-Z][a-z]{2}\s+\d{4},\s+\d{2}:\d{2}:\d{2})/
    );
    const date = dateMatch ? parseDateSafe(dateMatch[1]) : null;

    const event: PlayEvent = {
      platform: "youtube_music",
      track,
      artist,
      playedAt: date?.toISOString(),
      msPlayed: DEFAULT_TRACK_MS,
      playCount: 1,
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
      `No ${targetYear} YouTube Music entries matched in ${fileName}; using all ${allEvents.length.toLocaleString()} music plays from the HTML export.`
    );
  }
  warnings.push(
    "Parsed Google Takeout HTML format directly — YouTube Music durations are estimated using average song length."
  );

  return {
    id: `ytmusic-takeout-html-${Date.now()}`,
    platform: "youtube_music",
    label: `YouTube Music (${fileName})`,
    ingestionMethod: "yt_takeout",
    events: finalEvents,
    rawCount: blocks.length,
    dateRange: computeDateRange(finalEvents),
    warnings,
  };
}
