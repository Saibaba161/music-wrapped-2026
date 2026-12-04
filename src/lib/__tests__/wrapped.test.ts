import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import sharp from "sharp";
import { generateKeyPair, exportPKCS8, jwtVerify } from "jose";
import {
  parseApplePlayActivityCsv,
  parseAppleDailyTracksCsv,
  parseAppleLibraryXml,
} from "../parsers/appleMusic";
import {
  parseYouTubeTakeoutJson,
  parseYouTubeTakeoutHtml,
} from "../parsers/youtubeMusic";
import { parseSpotifyHistoryJson } from "../parsers/spotify";
import { parseGenericCsv } from "../parsers/genericCsv";
import { parseUploadedFiles } from "../parsers";
import { buildWrappedReport } from "../analytics/engine";
import { compareWrappedReports } from "../analytics/compare";
import { extractPaletteFromBuffer } from "../enrichment/colors";
import {
  generateDemoSourceBundles,
  generateFriendDemoSourceBundles,
} from "../demo/sampleData";
import { generateAppleDeveloperToken } from "../connectors/appleMusicKit";
import { saveWrappedReport, getWrappedReport, getDb } from "../db";
import type { SourceBundle } from "../types";

describe("Multi-platform music parsers", () => {
  it("parses Apple Music Play Activity.csv with skips and timestamps", () => {
    const csv = [
      "Artist Name,Song Name,Album Name,Genre,Event Type,End Reason Type,Play Duration Milliseconds,Media Duration In Milliseconds,Event End Timestamp",
      "Frank Ocean,Nights,Blonde,R&B/Soul,PLAY_END,NATURAL_END_OF_TRACK,307000,307000,2026-03-14T23:45:00Z",
      "Frank Ocean,Nights,Blonde,R&B/Soul,PLAY_START,,0,307000,2026-03-14T23:40:00Z",
      "Drake,Hotline Bling,Views,Hip-Hop,PLAY_END,TRACK_SKIPPED_FORWARDS,9000,267000,2026-03-15T10:12:00Z",
    ].join("\n");

    const bundle = parseApplePlayActivityCsv(csv, 2026);
    expect(bundle.platform).toBe("apple_music");
    expect(bundle.events).toHaveLength(2);
    expect(bundle.events[0].track).toBe("Nights");
    expect(bundle.events[0].playCount).toBe(1);
    expect(bundle.events[1].skipped).toBe(true);
    expect(bundle.events[1].skipCount).toBe(1);
  });

  it("parses Apple Music Play History Daily Tracks.csv", () => {
    const csv = [
      "Date Played,Track Description,Play Count,Skip Count,Play Duration Milliseconds",
      "20260418,Tame Impala - Let It Happen,4,0,1868000",
      "20260419,Billie Eilish - CHIHIRO,2,1,606000",
    ].join("\n");

    const bundle = parseAppleDailyTracksCsv(csv, 2026);
    expect(bundle.events).toHaveLength(2);
    expect(bundle.events[0].artist).toBe("Tame Impala");
    expect(bundle.events[0].track).toBe("Let It Happen");
    expect(bundle.events[0].playCount).toBe(4);
    expect(bundle.events[0].playedAt?.startsWith("2026-04-18")).toBe(true);
  });

  it("parses macOS Music.app Library.xml plist", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple Computer//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Tracks</key>
  <dict>
    <key>101</key>
    <dict>
      <key>Track ID</key><integer>101</integer>
      <key>Name</key><string>Pink + White</string>
      <key>Artist</key><string>Frank Ocean</string>
      <key>Album</key><string>Blonde</string>
      <key>Genre</key><string>R&amp;B/Soul</string>
      <key>Total Time</key><integer>184000</integer>
      <key>Play Count</key><integer>27</integer>
      <key>Skip Count</key><integer>1</integer>
      <key>Play Date UTC</key><date>2026-08-12T19:00:00Z</date>
    </dict>
    <key>102</key>
    <dict>
      <key>Track ID</key><integer>102</integer>
      <key>Name</key><string>Unplayed Song</string>
      <key>Artist</key><string>Someone</string>
    </dict>
  </dict>
</dict>
</plist>`;

    const bundle = parseAppleLibraryXml(xml, 2026);
    expect(bundle.events).toHaveLength(1);
    expect(bundle.events[0].track).toBe("Pink + White");
    expect(bundle.events[0].artist).toBe("Frank Ocean");
    expect(bundle.events[0].playCount).toBe(27);
    expect(bundle.events[0].skipCount).toBe(1);
  });

  it("parses Google Takeout watch-history.json and isolates YouTube Music", () => {
    const takeout = JSON.stringify([
      {
        header: "YouTube Music",
        title: "Watched Delilah (pull me out of this) (Official Audio)",
        titleUrl: "https://music.youtube.com/watch?v=abc",
        subtitles: [{ name: "Fred again.. - Topic" }],
        time: "2026-07-04T01:22:00.000Z",
      },
      {
        header: "YouTube",
        title: "Watched How to Build a Wooden Desk",
        titleUrl: "https://www.youtube.com/watch?v=xyz",
        subtitles: [{ name: "Woodworking Pro" }],
        time: "2026-07-04T12:00:00.000Z",
      },
    ]);

    const bundle = parseYouTubeTakeoutJson(takeout, 2026);
    expect(bundle.platform).toBe("youtube_music");
    expect(bundle.events).toHaveLength(1);
    expect(bundle.events[0].artist).toBe("Fred again..");
    expect(bundle.events[0].track).toBe("Delilah (pull me out of this)");
  });

  it("parses Spotify Extended Streaming History JSON", () => {
    const spotifyJson = JSON.stringify([
      {
        ts: "2026-05-01T14:20:00Z",
        ms_played: 210000,
        master_metadata_track_name: "BIRDS OF A FEATHER",
        master_metadata_album_artist_name: "Billie Eilish",
        master_metadata_album_album_name: "HIT ME HARD AND SOFT",
        skipped: false,
      },
      {
        ts: "2026-05-01T14:24:00Z",
        ms_played: 400000,
        master_metadata_track_name: null,
        master_metadata_album_artist_name: null,
      },
    ]);

    const bundle = parseSpotifyHistoryJson(spotifyJson, 2026);
    expect(bundle.events).toHaveLength(1);
    expect(bundle.events[0].track).toBe("BIRDS OF A FEATHER");
    expect(bundle.events[0].msPlayed).toBe(210000);
  });

  it("parses generic CSV exports", () => {
    const csv = [
      "track,artist,album,played_at,duration_s,platform",
      "Digital Love,Daft Punk,Discovery,2026-09-10T22:15:00Z,301,tidal",
    ].join("\n");

    const bundle = parseGenericCsv(csv, 2026);
    expect(bundle.platform).toBe("tidal");
    expect(bundle.events).toHaveLength(1);
    expect(bundle.events[0].msPlayed).toBe(301_000);
  });

  it("auto-extracts multi-platform ZIP files and merges Spotify shards", async () => {
    const zip = new JSZip();
    zip.file(
      "Takeout/YouTube and YouTube Music/history/watch-history.json",
      JSON.stringify([
        {
          header: "YouTube Music",
          title: "Watched Aruarian Dance",
          subtitles: [{ name: "Nujabes - Topic" }],
          time: "2026-06-01T00:30:00Z",
        },
      ])
    );
    zip.file(
      "Spotify Extended Streaming History/Streaming_History_Audio_2026_0.json",
      JSON.stringify([
        {
          ts: "2026-06-02T09:00:00Z",
          ms_played: 186000,
          master_metadata_track_name: "10%",
          master_metadata_album_artist_name: "KAYTRANADA",
        },
      ])
    );
    zip.file(
      "Spotify Extended Streaming History/Streaming_History_Audio_2026_1.json",
      JSON.stringify([
        {
          ts: "2026-06-03T09:00:00Z",
          ms_played: 133000,
          master_metadata_track_name: "360",
          master_metadata_album_artist_name: "Charli xcx",
        },
      ])
    );

    const zipBuf = await zip.generateAsync({ type: "arraybuffer" });
    const bundles = await parseUploadedFiles([
      { name: "multi-export.zip", content: zipBuf },
    ]);

    expect(bundles).toHaveLength(2);
    const yt = bundles.find((b) => b.platform === "youtube_music");
    const sp = bundles.find((b) => b.platform === "spotify");
    expect(yt?.events).toHaveLength(1);
    expect(sp?.events).toHaveLength(2);
  });
});

describe("Unified analytics engine, Apple JWT & SQLite persistence", () => {
  it("merges demo multi-platform bundles, deduplicates overlaps, and computes rich stats", () => {
    const demoBundles = generateDemoSourceBundles(2026);
    const report = buildWrappedReport(demoBundles, {
      displayName: "Alex Mercer",
      year: 2026,
    });

    expect(report.platforms.length).toBe(3);
    expect(report.headline.totalMinutes).toBeGreaterThan(1000);
    expect(report.headline.deduplicatedCount).toBeGreaterThan(0);
    expect(report.topArtists.length).toBeGreaterThanOrEqual(5);
    expect(report.topTracks.length).toBeGreaterThanOrEqual(5);
    expect(report.streaks.longestStreakDays).toBeGreaterThanOrEqual(30);
    expect(report.quirks.forgottenObsession?.track).toBe("Midnight City");
    expect(report.listeningClock.hasTimestamps).toBe(true);
    expect(report.monthlyEras).toHaveLength(12);
  });

  it("supports summary-only Apple MusicKit Replay mode gracefully", () => {
    const summaryBundle: SourceBundle = {
      id: "apple-summary-test",
      platform: "apple_music",
      label: "Apple Music (Live MusicKit Replay)",
      ingestionMethod: "musickit",
      events: [],
      summary: {
        platform: "apple_music",
        year: 2026,
        topSongs: [
          { rank: 1, name: "Nights", artist: "Frank Ocean", platform: "apple_music" },
          { rank: 2, name: "CHIHIRO", artist: "Billie Eilish", platform: "apple_music" },
        ],
        topArtists: [
          { rank: 1, name: "Frank Ocean", genre: "R&B/Soul", platform: "apple_music" },
          { rank: 2, name: "Billie Eilish", genre: "Pop", platform: "apple_music" },
        ],
        topAlbums: [
          { rank: 1, name: "Blonde", artist: "Frank Ocean", platform: "apple_music" },
        ],
      },
      rawCount: 5,
      warnings: [],
    };

    const report = buildWrappedReport([summaryBundle], {
      displayName: "Giridhar",
      year: 2026,
    });
    expect(report.dataGranularity).toBe("summary");
    expect(report.topArtists[0].artist).toBe("Frank Ocean");
    expect(report.topTracks[0].track).toBe("Nights");
    expect(report.topAlbums[0].album).toBe("Blonde");
  });

  it("signs a valid ES256 Apple MusicKit Developer JWT", async () => {
    const { privateKey, publicKey } = await generateKeyPair("ES256", {
      extractable: true,
    });
    const pem = await exportPKCS8(privateKey);

    process.env.APPLE_TEAM_ID = "TEAM123456";
    process.env.APPLE_KEY_ID = "KEY1234567";
    process.env.APPLE_PRIVATE_KEY = pem;

    const jwt = await generateAppleDeveloperToken();
    const { payload, protectedHeader } = await jwtVerify(jwt, publicKey, {
      issuer: "TEAM123456",
    });

    expect(protectedHeader.alg).toBe("ES256");
    expect(protectedHeader.kid).toBe("KEY1234567");
    expect(payload.iss).toBe("TEAM123456");

    delete process.env.APPLE_TEAM_ID;
    delete process.env.APPLE_KEY_ID;
    delete process.env.APPLE_PRIVATE_KEY;
  });

  it("persists and retrieves shareable Wrapped reports in SQLite", () => {
    const demoBundles = generateDemoSourceBundles(2026);
    const report = buildWrappedReport(demoBundles, {
      displayName: "Test Listener",
      year: 2026,
    });

    const slug = `test-slug-${Date.now()}`;
    saveWrappedReport(slug, report);
    const loaded = getWrappedReport(slug);

    expect(loaded).not.toBeNull();
    expect(loaded?.report.displayName).toBe("Test Listener");
    expect(loaded?.report.slug).toBe(slug);
    expect(loaded?.views).toBe(1);

    // Clean up test row so homepage recent list stays pristine
    getDb().prepare("DELETE FROM wrapped_reports WHERE slug = ?").run(slug);
  });

  it("parses Google Takeout HTML watch-history.html fallback", () => {
    const html = `
      <div class="outer-cell mdl-cell mdl-cell--12-col">
        <p class="mdl-typography--title">YouTube Music</p>
        <div class="content-cell">
          Watched <a href="https://music.youtube.com/watch?v=123">Nights (Official Audio)</a><br>
          <a href="https://music.youtube.com/channel/abc">Frank Ocean - Topic</a><br>
          Oct 14, 2026, 11:30:00 PM UTC
        </div>
      </div>
      <div class="outer-cell mdl-cell mdl-cell--12-col">
        <p class="mdl-typography--title">YouTube</p>
        <div class="content-cell">
          Watched <a href="https://www.youtube.com/watch?v=999">Cooking Pasta</a><br>
          <a href="https://www.youtube.com/channel/xyz">Chef Channel</a><br>
          Oct 14, 2026, 1:00:00 PM UTC
        </div>
      </div>
    `;
    const bundle = parseYouTubeTakeoutHtml(html, 2026);
    expect(bundle.platform).toBe("youtube_music");
    expect(bundle.events).toHaveLength(1);
    expect(bundle.events[0].artist).toBe("Frank Ocean");
    expect(bundle.events[0].track).toBe("Nights");
  });

  it("shifts Listening Clock into the user's local timezone", () => {
    const bundle: SourceBundle = {
      id: "tz-test",
      platform: "apple_music",
      label: "Apple Music",
      ingestionMethod: "apple_privacy_csv",
      rawCount: 15,
      warnings: [],
      events: Array.from({ length: 15 }, (_, idx) => ({
        platform: "apple_music",
        track: "Nights",
        artist: "Frank Ocean",
        // 18:00 UTC = 23:30 IST (timezoneOffsetMinutes = -330)
        playedAt: `2026-05-${String(idx + 1).padStart(2, "0")}T18:00:00Z`,
        msPlayed: 200_000,
        playCount: 1,
      })),
    };

    const istReport = buildWrappedReport([bundle], {
      displayName: "IST Listener",
      year: 2026,
      timezoneOffsetMinutes: -330,
    });
    expect(istReport.listeningClock.peakHour).toBe(23);
    expect(istReport.listeningClock.timeOfDayPersona).toBe("Late-Night Headphones");
  });

  it("extracts real vibrant accent colors directly from album artwork buffers", async () => {
    // Generate a solid vibrant crimson 32x32 PNG with sharp
    const pngBuf = await sharp({
      create: {
        width: 32,
        height: 32,
        channels: 3,
        background: { r: 235, g: 45, b: 85 },
      },
    })
      .png()
      .toBuffer();

    const palette = await extractPaletteFromBuffer(pngBuf);
    expect(palette).not.toBeNull();
    expect(palette?.primary).toMatch(/^#[0-9a-f]{6}$/i);
    expect(palette?.glow).toContain("rgba(");
  });

  it("computes Music Compatibility / Blend 2026 between two profiles", () => {
    const reportA = buildWrappedReport(generateDemoSourceBundles(2026), {
      displayName: "Alex Mercer",
      year: 2026,
    });
    const reportB = buildWrappedReport(generateFriendDemoSourceBundles(2026), {
      displayName: "Maya Lin",
      year: 2026,
    });

    const blend = compareWrappedReports(reportA, reportB);
    expect(blend.score).toBeGreaterThanOrEqual(40);
    expect(blend.score).toBeLessThanOrEqual(99);
    expect(blend.sharedArtists.length).toBeGreaterThanOrEqual(3);
    expect(blend.sharedTracks.length).toBeGreaterThanOrEqual(2);
    expect(blend.recommendAtoB.length).toBeGreaterThan(0);
    expect(blend.recommendBtoA.length).toBeGreaterThan(0);
  });
});
