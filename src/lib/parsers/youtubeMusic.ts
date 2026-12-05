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

    // Many YouTube music videos use "Artist - Song Title" format in title. VEVO channel names run
    // the words together ("TheWeekndVEVO"), so the title's spelling of the artist wins there.
    const vevo = /vevo$/i.test(subtitleRaw);
    if ((!artist || artist.toLowerCase() === "unknown" || vevo) && track.includes(" - ")) {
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

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
// Takeout writes local times with a zone abbreviation, which JavaScript's Date can't read ("IST")
const ZONE_MINUTES: Record<string, number> = {
  UTC: 0, GMT: 0, IST: 330, PKT: 300, NPT: 345, BST: 60, CET: 60, CEST: 120, EET: 120, EEST: 180, MSK: 180,
  GST: 240, WIB: 420, ICT: 420, SGT: 480, HKT: 480, PHT: 480, AWST: 480, JST: 540, KST: 540, AEST: 600,
  AEDT: 660, NZST: 720, NZDT: 780, EST: -300, EDT: -240, CST: -360, CDT: -300, MST: -420, MDT: -360,
  PST: -480, PDT: -420, AKST: -540, AKDT: -480, HST: -600, BRT: -180, ART: -180,
};

/** Reads Takeout's "Mar 1, 2026, 7:52:11 PM IST" or "1 Mar 2026, 19:52:11 IST" as an exact moment. */
export function parseTakeoutDate(text: string): Date | null {
  const s = text.replace(/[\u202f\u00a0]/g, " ");
  const us = s.match(/([A-Z][a-z]{2})\s+(\d{1,2}),\s+(\d{4}),\s+(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)?\s*([A-Z]{2,5})?/);
  const uk = s.match(/(\d{1,2})\s+([A-Z][a-z]{2,3})\s+(\d{4}),\s+(\d{1,2}):(\d{2}):(\d{2})\s*([A-Z]{2,5})?/);
  let y: number, mo: number, d: number, h: number, mi: number, se: number, zone: string | undefined;
  if (us) {
    [y, mo, d] = [Number(us[3]), MONTHS.indexOf(us[1].toLowerCase()), Number(us[2])];
    [h, mi, se] = [Number(us[4]) % 12, Number(us[5]), Number(us[6])];
    if (us[7] === "PM") h += 12;
    if (!us[7]) h = Number(us[4]);
    zone = us[8];
  } else if (uk) {
    [y, mo, d] = [Number(uk[3]), MONTHS.indexOf(uk[2].slice(0, 3).toLowerCase()), Number(uk[1])];
    [h, mi, se] = [Number(uk[4]), Number(uk[5]), Number(uk[6])];
    zone = uk[7];
  } else return null;
  if (mo < 0) return null;
  const offset = zone ? ZONE_MINUTES[zone] ?? 0 : 0;
  const ms = Date.UTC(y, mo, d, h, mi, se) - offset * 60_000;
  return Number.isNaN(ms) ? null : new Date(ms);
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

    // The song links to a video; the artist links to a channel. Google's own "here" links are neither.
    const links = Array.from(block.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([^<]+)<\/a>/gi));
    const songLink = links.find((l) => /watch\?v=/i.test(l[1]));
    if (!songLink) continue;
    const songText = decodeHtmlEntities(songLink[2]);
    // Removed videos show their bare URL instead of a title
    if (/^https?:\/\//i.test(songText.trim())) continue;
    const channelLink = links.find((l) => /\/channel\/|youtube\.com\/(@|c\/|user\/)/i.test(l[1]));

    let track = cleanYouTubeTitle(songText);
    let artist = channelLink ? cleanYouTubeArtist(decodeHtmlEntities(channelLink[2])) : "";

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
    const date = parseTakeoutDate(stripped);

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
