import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { buildWrappedReport } from "../analytics/engine";
import { generateDemoSourceBundles } from "../demo/sampleData";
import { parseUploadedFiles } from "../parsers";
import { firstName, hourLabel, hourTotals, shortDate } from "../format";

describe("year waveform data", () => {
  it("gives one entry per day whose minutes add up to the year", () => {
    const r = buildWrappedReport(generateDemoSourceBundles(2026), { displayName: "Alex", year: 2026 });
    expect(r.daily).toHaveLength(365);
    const sum = r.daily!.reduce((s, d) => s + d.m, 0);
    // per-day rounding only
    expect(Math.abs(sum - r.headline.totalMinutes)).toBeLessThan(365);
    const big = r.daily!.reduce((a, b) => (b.m > a.m ? b : a));
    expect(big.a).toBeTruthy();
  });

  it("has a varied sample year (distinct monthly eras, busy evenings)", () => {
    const r = buildWrappedReport(generateDemoSourceBundles(2026), { displayName: "Alex", year: 2026 });
    const eraArtists = new Set(r.monthlyEras.filter((m) => m.plays > 0).map((m) => m.topArtist));
    expect(eraArtists.size).toBeGreaterThanOrEqual(7);
    const hours = hourTotals(r.listeningClock.matrix);
    expect(hours[22]).toBeGreaterThan(hours[4] * 5);
  });
});

describe("nested zip exports", () => {
  it("finds Apple play activity inside a zip inside a zip", async () => {
    const csv = [
      "Song Name,Artist Name,Album Name,Event Start Timestamp,Play Duration Milliseconds,Media Duration In Milliseconds,End Reason Type",
      "Nights,Frank Ocean,Blonde,2026-03-01T22:10:00Z,307000,307000,NATURAL_END_OF_TRACK",
      "Ivy,Frank Ocean,Blonde,2026-03-02T09:00:00Z,249000,249000,NATURAL_END_OF_TRACK",
    ].join("\n");
    const inner = new JSZip();
    inner.file("Apple Music Activity/Apple Music Play Activity.csv", csv);
    const outer = new JSZip();
    outer.file("Apple_Media_Services.zip", await inner.generateAsync({ type: "uint8array" }));
    const buf = await outer.generateAsync({ type: "arraybuffer" });
    const bundles = await parseUploadedFiles([{ name: "Apple Media Services information.zip", content: buf }], 2026);
    expect(bundles).toHaveLength(1);
    expect(bundles[0].platform).toBe("apple_music");
    expect(bundles[0].events).toHaveLength(2);
  });
});

describe("format helpers", () => {
  it("formats names, hours and dates", () => {
    expect(firstName("Alex Mercer")).toBe("Alex’s");
    expect(firstName("Your 2026")).toBe("Your");
    expect(hourLabel(0)).toBe("12 AM");
    expect(hourLabel(23)).toBe("11 PM");
    expect(shortDate("2026-10-14")).toBe("Oct 14");
  });
});

describe("Last.fm scrobble export", () => {
  it("reads the lastfm.ghan.nl CSV as Last.fm plays, even though the file is named after the user", async () => {
    const csv =
      "uts,utc_time,artist,artist_mbid,album,album_mbid,track,track_mbid\r\n" +
      '"1780000000","28 May 2026, 20:26","Frank Ocean","","Blonde","","Nights",""\r\n' +
      '"1780003600","28 May 2026, 21:26","Tame Impala","","Currents","","Let It Happen",""\r\n' +
      '"1740000000","19 Feb 2025, 21:20","Radiohead","","In Rainbows","","Reckoner",""\r\n';
    const [bundle] = await parseUploadedFiles([{ name: "alexm.csv", content: csv }], 2026);
    expect(bundle.platform).toBe("lastfm");
    expect(bundle.label).toBe("Last.fm scrobbles");
    expect(bundle.events).toHaveLength(2);
    expect(bundle.events[0]).toMatchObject({ track: "Nights", artist: "Frank Ocean", album: "Blonde" });
    expect(bundle.events[0].playedAt).toBe(new Date(1780000000 * 1000).toISOString());
  });
});

describe("lead artist credit", () => {
  it("credits collaborations to the lead artist but keeps band names", async () => {
    const { leadArtist } = await import("../artists");
    expect(leadArtist("Sushin Shyam, Arivu & Vaasi")).toBe("Sushin Shyam");
    expect(leadArtist("Sushin Shyam & Rajpriyan")).toBe("Sushin Shyam");
    expect(leadArtist("Kendrick Lamar & SZA")).toBe("Kendrick Lamar");
    expect(leadArtist("Drake feat. Rihanna")).toBe("Drake");
    expect(leadArtist("Simon & Garfunkel")).toBe("Simon & Garfunkel");
    expect(leadArtist("Earth, Wind & Fire")).toBe("Earth, Wind & Fire");
    expect(leadArtist("Tyler, The Creator")).toBe("Tyler, The Creator");
    expect(leadArtist("Florence + The Machine")).toBe("Florence + The Machine");
    expect(leadArtist("Frank Ocean")).toBe("Frank Ocean");
  });
});

describe("story soundtrack", () => {
  it("gives every card a song, fits the artist card to the artist, and never repeats back to back", async () => {
    const { storySoundtrack, getCardIds } = await import("../../components/cards/StoryCards");
    const base = buildWrappedReport(generateDemoSourceBundles(2026), { displayName: "Alex", year: 2026 });
    // Previews normally come from enrichment; give every top song a fake one
    const r = { ...base, topTracks: base.topTracks.map((t, i) => ({ ...t, previewUrl: `https://x/${i}.m4a` })) };
    const ids = getCardIds(r);
    const sounds = storySoundtrack(ids, r);
    expect(sounds.every(Boolean)).toBe(true);
    const ai = ids.indexOf("artist");
    expect(sounds[ai]!.artist).toBe(r.topArtists[0].artist);
    for (let i = 1; i < sounds.length; i++) expect(sounds[i]!.previewUrl).not.toBe(sounds[i - 1]!.previewUrl);
  });
});
