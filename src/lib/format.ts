export const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

export function hourLabel(h: number): string {
  const hh = ((h % 24) + 24) % 24;
  if (hh === 0) return "12 AM";
  if (hh === 12) return "12 PM";
  return hh < 12 ? `${hh} AM` : `${hh - 12} PM`;
}

export const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function shortDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export function dayOfYear(iso: string, year: number): number {
  const d = Date.parse(iso.length <= 10 ? `${iso}T00:00:00Z` : iso);
  return Math.floor((d - Date.UTC(year, 0, 1)) / 86_400_000);
}

export function firstName(displayName: string): string {
  const cleaned = displayName.trim();
  if (!cleaned || /^your\b/i.test(cleaned)) return "Your";
  const first = cleaned.split(/\s+/)[0];
  return `${first}’s`;
}

export function hourTotals(matrix: number[][]): number[] {
  const out = new Array(24).fill(0);
  for (const row of matrix) row.forEach((v, h) => (out[h] += v));
  return out;
}

export function proxied(url?: string, proxy = false): string | undefined {
  if (!url) return undefined;
  return proxy ? `/api/image-proxy?url=${encodeURIComponent(url)}` : url;
}

/**
 * "Yeshanagula (From \"The Paradise\")" → "Yeshanagula". Film songs carry the film in the title,
 * which pushes the song's own name off a phone screen; the cover already shows the film.
 */
export function songTitle(title?: string): string {
  if (!title) return "";
  const short = title.replace(/\s*[([]\s*from\s+["“][^"”]*["”]\s*[)\]]/gi, "").trim();
  return short || title;
}

/** "Jailer 2 (Original Motion Picture Soundtrack)" → "Jailer 2"; "Moon River - Single" → "Moon River". */
export function albumTitle(title?: string): string {
  if (!title) return "";
  const short = title
    .replace(/\s*[([][^)\]]*(soundtrack|score)[^)\]]*[)\]]/gi, "")
    .replace(/\s+-\s+(single|ep)$/i, "")
    .trim();
  return short || title;
}
