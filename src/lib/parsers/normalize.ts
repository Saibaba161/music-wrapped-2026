import type { PlayEvent } from "../types";

export const DEFAULT_TRACK_MS = 205_000; // ~3m 25s average song length

export function normalizeText(value: string | undefined | null): string {
  if (!value) return "";
  return value
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ");
}

export function normalizeLookupKey(artist: string, track: string): string {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s*[\(\[](feat\.?|ft\.?|with|remaster|deluxe|explicit|official|audio|video|lyrics).*?[\)\]]/gi, "")
      .replace(/\s+feat\.?\s+.+$/i, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();

  return `${clean(artist)}::${clean(track)}`;
}

export function normalizeArtistKey(artist: string): string {
  return artist
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s*-\s*topic$/i, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function cleanYouTubeArtist(raw: string): string {
  return normalizeText(
    raw
      .replace(/\s*-\s*Topic$/i, "")
      .replace(/VEVO$/i, "")
      .replace(/\s*Official$/i, "")
  );
}

export function cleanYouTubeTitle(raw: string): string {
  return normalizeText(
    raw
      .replace(/^Watched\s+/i, "")
      .replace(/\s*[\(\[](Official\s*(Music\s*)?Video|Official\s*Audio|Lyric\s*Video|Lyrics|Audio|HD|4K|Visualizer)[\)\]]/gi, "")
  );
}

export function parseDateSafe(input: string | number | undefined | null): Date | null {
  if (input === undefined || input === null || input === "") return null;

  if (typeof input === "number") {
    // Handle Unix seconds vs milliseconds
    const ms = input < 1e12 ? input * 1000 : input;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const trimmed = String(input).trim();
  if (!trimmed) return null;

  // Handle YYYYMMDD (Apple Music Daily Tracks CSV)
  if (/^\d{8}$/.test(trimmed)) {
    const year = trimmed.slice(0, 4);
    const month = trimmed.slice(4, 6);
    const day = trimmed.slice(6, 8);
    const d = new Date(`${year}-${month}-${day}T12:00:00Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // Handle "YYYY-MM-DD HH:MM" (Spotify Account Data)
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    const d = new Date(trimmed.replace(" ", "T") + "Z");
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function isInYear(isoOrDate: string | Date | undefined, targetYear: number): boolean {
  if (!isoOrDate) return false;
  const d = typeof isoOrDate === "string" ? parseDateSafe(isoOrDate) : isoOrDate;
  if (!d) return false;
  return d.getUTCFullYear() === targetYear;
}

export function computeDateRange(events: PlayEvent[]): { start: string; end: string } | undefined {
  let minTs = Infinity;
  let maxTs = -Infinity;
  for (const e of events) {
    if (!e.playedAt) continue;
    const ts = Date.parse(e.playedAt);
    if (Number.isNaN(ts)) continue;
    if (ts < minTs) minTs = ts;
    if (ts > maxTs) maxTs = ts;
  }
  if (!Number.isFinite(minTs) || !Number.isFinite(maxTs)) return undefined;
  return {
    start: new Date(minTs).toISOString(),
    end: new Date(maxTs).toISOString(),
  };
}
