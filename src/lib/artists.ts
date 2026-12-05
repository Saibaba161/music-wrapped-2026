/**
 * The artist a play counts towards. Collaboration credits ("Sushin Shyam, Arivu & Vaasi",
 * "Kendrick Lamar & SZA", "Drake feat. Rihanna") count for the lead artist, so one artist doesn't
 * get split across many rows. Band names keep their separators: we only split on "," "&" "+" when
 * the lead part is at least two words, which leaves "Simon & Garfunkel", "Earth, Wind & Fire",
 * "Tyler, The Creator" and "Florence + The Machine" alone.
 */
export function leadArtist(credit: string): string {
  const raw = credit.trim();
  if (!raw) return raw;
  const featless = raw.split(/\s+(?:feat\.?|ft\.?|featuring|with)\s+/i)[0].trim();
  const first = featless.split(/\s*(?:,|&|\+|\sand\s|\sx\s)\s*/i)[0]?.trim() ?? featless;
  if (first !== featless && first.split(/\s+/).length >= 2 && !/^the\s/i.test(first)) return first;
  return featless || raw;
}
