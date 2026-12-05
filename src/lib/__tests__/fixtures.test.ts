/**
 * Every integration, fed files shaped like the real exports (see fixtures/), checked against the same rules:
 * every play has a song, an artist and a 2026 time; nothing turns into NaN; the Wrapped builds.
 * Fixture layouts follow real exports: Apple's January 2026 privacy download (Play Activity has no
 * artist column), Spotify's extended history, Google Takeout JSON and HTML, both Last.fm exporters,
 * and the Last.fm and ListenBrainz APIs.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, afterEach } from "vitest";
import JSZip from "jszip";
import { parseUploadedFiles, APPLE_NEEDS_ZIP, type RawUploadFile } from "../parsers";
import { addToAppleArtistIndex, emptyAppleArtistIndex, lookupAppleArtist } from "../parsers/appleMusic";
import { parseTakeoutDate } from "../parsers/youtubeMusic";
import { fetchLastFmBundle } from "../connectors/lastfm";
import { fetchListenBrainzBundle } from "../connectors/listenbrainz";
import { buildWrappedReport } from "../analytics/engine";
import { getCardIds } from "../../components/cards/StoryCards";
import type { SourceBundle } from "../types";

const DIR = path.join(__dirname, "fixtures");
const read = (rel: string) => fs.readFileSync(path.join(DIR, rel), "utf8");
const file = (rel: string, name = path.basename(rel)): RawUploadFile => ({ name, content: read(rel) });

async function zipOf(entries: Record<string, string | Uint8Array>): Promise<ArrayBuffer> {
  const zip = new JSZip();
  for (const [name, content] of Object.entries(entries)) zip.file(name, content);
  return zip.generateAsync({ type: "arraybuffer" });
}

const HUKUM = 'Hukum - Thalaivar Alappara (From "Jailer")';
const plays = (b: SourceBundle, match: (e: SourceBundle["events"][number]) => boolean) =>
  b.events.filter(match).reduce((s, e) => s + (e.playCount ?? 1), 0);
const byArtist = (b: SourceBundle, artist: string) => plays(b, (e) => e.artist === artist);

/** The rules every source has to meet, whatever app it came from */
function expectHealthy(bundles: SourceBundle[], year = 2026) {
  expect(bundles.length).toBeGreaterThan(0);
  for (const b of bundles) {
    expect(b.events.length, `${b.label} has plays`).toBeGreaterThan(0);
    for (const e of b.events) {
      const where = `${b.label}: ${e.artist} – ${e.track}`;
      expect(e.track.trim(), where).not.toBe("");
      expect(e.artist.trim(), where).not.toBe("");
      expect(e.artist, where).not.toMatch(/^(unknown( artist)?|here|null|undefined)$/i);
      expect(e.track, where).not.toMatch(/^(https?:|watched\s)/i);
      expect(e.playedAt, where).toBeTruthy();
      expect(new Date(e.playedAt!).getUTCFullYear(), where).toBe(year);
      expect(Number.isFinite(e.msPlayed) && e.msPlayed > 0, where).toBe(true);
      const pc = e.playCount ?? 1;
      expect(Number.isInteger(pc) && pc >= 0, where).toBe(true);
    }
  }
  const report = buildWrappedReport(bundles, { displayName: "Test", year });
  const broken: string[] = [];
  const walk = (v: unknown, at: string) => {
    if (typeof v === "number" && !Number.isFinite(v)) broken.push(at);
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${at}[${i}]`));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, `${at}.${k}`);
  };
  walk(report, "report");
  expect(broken, "numbers in the Wrapped that aren't numbers").toEqual([]);
  expect(report.headline.totalMinutes).toBeGreaterThan(0);
  const cards = getCardIds(report);
  expect(cards[0]).toBe("cover");
  expect(cards).toContain("summary");
  return report;
}

/* ------------------------------ Apple ------------------------------ */

describe("Apple privacy download (2026 layout)", () => {
  const APPLE_DIR = "Apple_Media_Services/Apple Music Activity/";
  const appleZip = async () => {
    // Apple wraps the real archive in another zip
    const inner = new Uint8Array(
      await zipOf({
        [`${APPLE_DIR}Apple Music Play Activity.csv`]: read("apple-2026/Apple Music Play Activity.csv"),
        [`${APPLE_DIR}Apple Music - Play History Daily Tracks.csv`]: read("apple-2026/Apple Music - Play History Daily Tracks.csv"),
        [`${APPLE_DIR}Apple Music Library Tracks.json`]: read("apple-2026/Apple Music Library Tracks.json"),
        "Apple_Media_Services/Stores Activity/Store Transaction History.csv": "Item Description,Purchase Date\nSomething,2026-01-01\n",
      })
    );
    return zipOf({ "Apple_Media_Services.zip": inner });
  };

  it("names artists from the export's other files, because Play Activity no longer has them", async () => {
    const bundles = await parseUploadedFiles([{ name: "Apple Media Services information.zip", content: await appleZip() }]);
    const report = expectHealthy(bundles);
    expect(bundles).toHaveLength(1);
    const [b] = bundles;
    expect(b.ingestionMethod).toBe("apple_privacy_csv");
    expect(b.events).toHaveLength(13); // starts, lyric views, a 1.2 s scrub and a video aren't plays
    expect(byArtist(b, "Anirudh Ravichander")).toBe(4); // from Daily Tracks, title keeps its own " - "
    expect(byArtist(b, "Sid Sriram")).toBe(3);
    expect(byArtist(b, "Sushin Shyam")).toBe(2);
    expect(b.events.filter((e) => e.artist === "Sushin Shyam" && e.skipped)).toHaveLength(1);
    expect(byArtist(b, "Arijit Singh")).toBe(1); // only in Library Tracks.json
    expect(byArtist(b, "Rahul Sipligunj")).toBe(1); // played from the artist's own page
    expect(b.events.some((e) => e.track === "Untitled Demo 7")).toBe(false); // nowhere to learn its artist
    expect(b.events.some((e) => /Official Video/.test(e.track))).toBe(false);
    // Real times from Play Activity, not Daily Tracks' whole days
    expect(b.events.map((e) => e.playedAt)).toContain("2026-03-14T20:30:00.000Z");
    expect(b.warnings.join(" ")).toMatch(/1 of 15 plays had no artist/);
    expect(report.topArtists[0].artist).toBe("Anirudh Ravichander");
    expect(report.topTracks[0].track).toBe(HUKUM);
  });

  it("does the same when the two files are added loose", async () => {
    const bundles = await parseUploadedFiles([
      file("apple-2026/Apple Music Play Activity.csv"),
      file("apple-2026/Apple Music - Play History Daily Tracks.csv"),
    ]);
    expectHealthy(bundles);
    expect(bundles).toHaveLength(1);
    expect(byArtist(bundles[0], "Anirudh Ravichander")).toBe(4);
  });

  it("asks for the whole zip when Play Activity comes alone", async () => {
    await expect(parseUploadedFiles([file("apple-2026/Apple Music Play Activity.csv")])).rejects.toThrow(APPLE_NEEDS_ZIP);
  });

  it("reads Daily Tracks on its own: Artist - Title, YYYYMMDD days, play and skip counts", async () => {
    const bundles = await parseUploadedFiles([file("apple-2026/Apple Music - Play History Daily Tracks.csv")]);
    expectHealthy(bundles);
    const [b] = bundles;
    expect(b.ingestionMethod).toBe("apple_daily_csv");
    expect(b.events).toHaveLength(6); // radio station, video and last year's row left out
    expect(byArtist(b, "Anirudh Ravichander")).toBe(4);
    expect(b.events.find((e) => e.artist === "Anirudh Ravichander")?.track).toBe(HUKUM);
    expect(b.events.find((e) => e.artist === "Sushin Shyam")?.skipCount).toBe(1);
  });

  it("picks the right artist for a title two artists share, by day", () => {
    const idx = emptyAppleArtistIndex();
    addToAppleArtistIndex(
      idx,
      "Apple Music - Play History Daily Tracks.csv",
      `"Date Played","Play Count","Track Description"\n"20260101","5","Artist One - Intro"\n"20260301","1","Artist Two - Intro"\n`
    );
    expect(lookupAppleArtist(idx, "Intro", new Date("2026-03-01T22:00:00Z"))).toBe("Artist Two");
    expect(lookupAppleArtist(idx, "Intro", new Date("2026-03-02T01:00:00Z"))).toBe("Artist Two"); // a day either side
    expect(lookupAppleArtist(idx, "Intro", new Date("2026-06-01T00:00:00Z"))).toBe("Artist One"); // most played overall
    expect(lookupAppleArtist(idx, "Outro", null)).toBe("");
  });
});

describe("Apple privacy download (older layout with Artist Name)", () => {
  it("keeps plays whose duration Apple lost if they ran to the end, and drops videos", async () => {
    const bundles = await parseUploadedFiles([file("apple-legacy/Apple Music Play Activity.csv")]);
    expectHealthy(bundles);
    const [b] = bundles;
    expect(b.events).toHaveLength(3);
    expect(b.events.filter((e) => e.track === "Vaathi Coming").map((e) => e.msPlayed)).toEqual([228000, 228000]);
    expect(b.events.some((e) => e.track === "Ilaya Nila")).toBe(false);
    expect(b.events[0].genre).toBe("Tamil");
  });
});

/* ------------------------------ Spotify ------------------------------ */

describe("Spotify", () => {
  it("reads Extended Streaming History from Spotify's zip, merges the shards, skips podcasts, audiobooks and videos", async () => {
    const zip = await zipOf({
      "Spotify Extended Streaming History/Streaming_History_Audio_2025-2026_0.json": read("spotify/Streaming_History_Audio_2025-2026_0.json"),
      "Spotify Extended Streaming History/Streaming_History_Audio_2025-2026_1.json": read("spotify/Streaming_History_Audio_2025-2026_1.json"),
      "Spotify Extended Streaming History/Streaming_History_Video_2026.json": read("spotify/Streaming_History_Video_2026.json"),
      "Spotify Extended Streaming History/ReadMeFirst_ExtendedStreamingHistory.pdf": "%PDF-1.4",
    });
    const bundles = await parseUploadedFiles([{ name: "my_spotify_data.zip", content: zip }]);
    const report = expectHealthy(bundles);
    expect(bundles).toHaveLength(1);
    const [b] = bundles;
    expect(b.platform).toBe("spotify");
    expect(b.events).toHaveLength(7);
    expect(byArtist(b, "Arijit Singh")).toBe(4); // last year's play left out
    expect(b.events.filter((e) => e.track === "Blinding Lights" && e.skipped)).toHaveLength(1);
    expect(b.events.some((e) => /Podcast|Audiobook|Episode/.test(`${e.artist} ${e.track}`))).toBe(false);
    expect(report.topArtists[0].artist).toBe("Arijit Singh");
  });

  it("reads Account Data and ignores its podcast file", async () => {
    const bundles = await parseUploadedFiles([
      file("spotify-account/StreamingHistory_music_0.json"),
      file("spotify-account/StreamingHistory_podcast_0.json"),
    ]);
    expectHealthy(bundles);
    expect(bundles).toHaveLength(1);
    expect(byArtist(bundles[0], "Arijit Singh")).toBe(2);
    expect(bundles[0].events.some((e) => e.track === "Sooseki")).toBe(false); // a 1.5 s blip, and last year's play
    expect(bundles[0].events.find((e) => e.track === "Tum Hi Ho")?.playedAt).toBe("2026-02-01T18:20:00.000Z");
  });
});

/* ------------------------------ YouTube Music ------------------------------ */

describe("YouTube Music (Google Takeout)", () => {
  it("keeps only music from watch-history.json: no cooking videos, ads or removed videos", async () => {
    const zip = await zipOf({
      "Takeout/YouTube and YouTube Music/history/watch-history.json": read("youtube/watch-history.json"),
      "Takeout/archive_browser.html": "<html></html>",
    });
    const bundles = await parseUploadedFiles([{ name: "takeout-20261201T000000Z-001.zip", content: zip }]);
    expectHealthy(bundles);
    const [b] = bundles;
    expect(b.platform).toBe("youtube_music");
    expect(b.events).toHaveLength(4);
    expect(byArtist(b, "Anirudh Ravichander")).toBe(2);
    expect(b.events.find((e) => e.artist === "Anirudh Ravichander")?.track).toBe(HUKUM);
    // A VEVO channel name runs the words together; the video title has the real name
    expect(b.events.find((e) => e.track === "Blinding Lights")?.artist).toBe("The Weeknd");
    expect(b.events.some((e) => /biryani|Sale/i.test(e.track))).toBe(false);
  });

  it("reads the HTML version, with Indian time zones and Google's own links", async () => {
    const bundles = await parseUploadedFiles([file("youtube/watch-history.html")]);
    expectHealthy(bundles);
    const [b] = bundles;
    expect(b.events).toHaveLength(2);
    expect(b.events[0]).toMatchObject({ artist: "Anirudh Ravichander", track: HUKUM, playedAt: "2026-03-14T18:15:03.000Z" });
    expect(b.events[1]).toMatchObject({ artist: "Sid Sriram", playedAt: "2026-04-02T04:00:00.000Z" });
  });

  it("reads Takeout times in both date orders and zones", () => {
    expect(parseTakeoutDate("Mar 14, 2026, 11:45:03 PM IST")?.toISOString()).toBe("2026-03-14T18:15:03.000Z");
    expect(parseTakeoutDate("14 Mar 2026, 23:45:03 IST")?.toISOString()).toBe("2026-03-14T18:15:03.000Z");
    expect(parseTakeoutDate("Mar 14, 2026, 12:05:00 AM PST")?.toISOString()).toBe("2026-03-14T08:05:00.000Z");
    expect(parseTakeoutDate("14 Sept 2026, 10:00:00 BST")?.toISOString()).toBe("2026-09-14T09:00:00.000Z");
  });
});

/* ------------------------------ Last.fm & ListenBrainz ------------------------------ */

describe("Last.fm", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.LASTFM_API_KEY;
  });

  it("reads the lastfm.ghan.nl export, named after the user", async () => {
    const bundles = await parseUploadedFiles([file("lastfm/someone.csv")]);
    const report = expectHealthy(bundles);
    const [b] = bundles;
    expect(b.platform).toBe("lastfm");
    expect(b.events).toHaveLength(6);
    expect(b.events.some((e) => e.track === "Kurchi Madathapetti, Mass Version")).toBe(true);
    expect(report.topArtists[0].artist).toBe("Anirudh Ravichander");
  });

  it("reads the headerless lastfm-to-csv export with the same times, in UTC", async () => {
    const [ghan] = await parseUploadedFiles([file("lastfm/someone.csv")]);
    const bundles = await parseUploadedFiles([file("lastfm/someone-lastfm-to-csv.csv")]);
    expectHealthy(bundles);
    expect(bundles[0].platform).toBe("lastfm");
    expect(bundles[0].events.map((e) => e.playedAt)).toEqual(ghan.events.map((e) => e.playedAt));
  });

  it("reads the API, skipping the song playing right now", async () => {
    process.env.LASTFM_API_KEY = "test";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(read("lastfm/api-recenttracks-page1.json"))));
    const b = await fetchLastFmBundle("someone");
    expectHealthy([b]);
    expect(b.events).toHaveLength(6);
  });

  it("reads an API page holding a single scrobble", async () => {
    process.env.LASTFM_API_KEY = "test";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(read("lastfm/api-recenttracks-single.json"))));
    const b = await fetchLastFmBundle("someone");
    expectHealthy([b]);
    expect(b.events).toHaveLength(1);
  });
});

describe("ListenBrainz", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads listens and uses real durations when the scrobbler sent them", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(read("listenbrainz/listens.json"))));
    const b = await fetchListenBrainzBundle("someone");
    expectHealthy([b]);
    expect(b.events).toHaveLength(4);
    expect(b.events.find((e) => e.track === "Badass")?.msPlayed).toBe(211000);
  });
});

/* ------------------------------ Everything at once ------------------------------ */

describe("one drop with every app", () => {
  it("builds one Wrapped from Apple, Spotify, YouTube Music and Last.fm together", async () => {
    const bundles = await parseUploadedFiles([
      file("apple-2026/Apple Music Play Activity.csv"),
      file("apple-2026/Apple Music - Play History Daily Tracks.csv"),
      file("spotify/Streaming_History_Audio_2025-2026_0.json"),
      file("youtube/watch-history.json"),
      file("lastfm/someone.csv"),
    ]);
    const report = expectHealthy(bundles);
    expect(bundles.map((b) => b.platform).sort()).toEqual(["apple_music", "lastfm", "spotify", "youtube_music"]);
    expect(report.platforms).toHaveLength(4);
  });
});
