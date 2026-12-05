import { leadArtist } from "../artists";
import {
  PLATFORM_META,
  type EnrichedAlbumStat,
  type EnrichedArtistStat,
  type EnrichedTrackStat,
  type MonthlyEra,
  type MusicPlatform,
  type PlatformBreakdown,
  type PlayEvent,
  type SourceBundle,
  type WrappedReport,
} from "../types";
import {
  DEFAULT_TRACK_MS,
  normalizeArtistKey,
  normalizeLookupKey,
} from "../parsers/normalize";

const MONTH_LABELS = [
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

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const PALETTES: { primary: string; secondary: string; glow: string }[] = [
  { primary: "#FA2D48", secondary: "#FF8A5B", glow: "rgba(250, 45, 72, 0.32)" },
  { primary: "#A855F7", secondary: "#38BDF8", glow: "rgba(168, 85, 247, 0.30)" },
  { primary: "#F59E0B", secondary: "#EF4444", glow: "rgba(245, 158, 11, 0.28)" },
  { primary: "#10B981", secondary: "#3B82F6", glow: "rgba(16, 185, 129, 0.28)" },
  { primary: "#EC4899", secondary: "#8B5CF6", glow: "rgba(236, 72, 153, 0.30)" },
  { primary: "#38BDF8", secondary: "#818CF8", glow: "rgba(56, 189, 248, 0.30)" },
];

export function pickPalette(seed: string): {
  primary: string;
  secondary: string;
  glow: string;
} {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return PALETTES[Math.abs(hash) % PALETTES.length];
}

function formatHour(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return "12 AM";
  if (h === 12) return "12 PM";
  return h < 12 ? `${h} AM` : `${h - 12} PM`;
}

function deduplicateEvents(events: PlayEvent[]): {
  cleaned: PlayEvent[];
  removedCount: number;
} {
  // Only deduplicate single-play timestamped events from different platforms within 3 minutes
  const timestamped: { event: PlayEvent; ts: number; key: string }[] = [];
  const untimestamped: PlayEvent[] = [];

  for (const e of events) {
    const ts = e.playedAt ? Date.parse(e.playedAt) : NaN;
    if (!Number.isNaN(ts) && (e.playCount ?? 1) === 1) {
      timestamped.push({
        event: e,
        ts,
        key: normalizeLookupKey(e.artist, e.track),
      });
    } else {
      untimestamped.push(e);
    }
  }

  timestamped.sort((a, b) => a.ts - b.ts);

  const lastSeenByKey = new Map<string, { ts: number; platform: MusicPlatform }>();
  const kept: PlayEvent[] = [];
  let removedCount = 0;

  for (const item of timestamped) {
    const prev = lastSeenByKey.get(item.key);
    if (
      prev &&
      prev.platform !== item.event.platform &&
      Math.abs(item.ts - prev.ts) <= 180_000
    ) {
      removedCount++;
      continue;
    }
    lastSeenByKey.set(item.key, { ts: item.ts, platform: item.event.platform });
    kept.push(item.event);
  }

  return { cleaned: [...kept, ...untimestamped], removedCount };
}

function getPlatformInsight(
  platform: MusicPlatform,
  share: number,
  lateNightRatio: number,
  totalPlatforms: number
): string {
  if (totalPlatforms === 1) {
    return `100% of your 2026 listening home base.`;
  }
  if (lateNightRatio >= 0.32) {
    return `Your after-hours sanctuary — ${Math.round(lateNightRatio * 100)}% of plays here happened late at night.`;
  }
  if (share >= 50) {
    return `Your daily anchor, carrying ${Math.round(share)}% of your entire year.`;
  }
  if (platform === "youtube_music") {
    return `Live sessions, deep cuts, and rabbit-hole discoveries.`;
  }
  if (platform === "apple_music") {
    return `High-rotation album listening and curated library staples.`;
  }
  if (platform === "spotify") {
    return `Playlists, social sharing, and algorithmic side quests.`;
  }
  return `Key contributor to your cross-platform listening mix.`;
}

function chooseEraTitle(
  monthIndex: number,
  plays: number,
  topShare: number,
  peakMonthIdx: number
): string {
  if (plays === 0) return "Quiet Interval";
  if (monthIndex === peakMonthIdx) return "Peak Resonance";
  if (topShare >= 0.22) return "Deep Obsession";
  if (monthIndex <= 1) return "Winter Reset";
  if (monthIndex >= 2 && monthIndex <= 4) return "Spring Expansion";
  if (monthIndex >= 5 && monthIndex <= 7) return "High Summer";
  if (monthIndex >= 8 && monthIndex <= 10) return "Autumn Shift";
  return "Year-End Encore";
}

function buildPersona(params: {
  platformCount: number;
  discoveryScore: number;
  loyaltyScore: number;
  peakHour: number;
  totalMinutes: number;
  topArtist: string;
  topPlatformName: string;
}): WrappedReport["persona"] {
  const {
    platformCount,
    discoveryScore,
    loyaltyScore,
    peakHour,
    totalMinutes,
    topArtist,
    topPlatformName,
  } = params;

  const isNocturnal = peakHour >= 22 || peakHour <= 3;
  const isExplorer = discoveryScore >= 60;
  const isLoyal = loyaltyScore >= 32;

  let archetype = "The Modern Audiophile";
  let tagline = "Curated across ecosystems, grounded in replay value.";

  if (platformCount >= 2 && isNocturnal) {
    archetype = "The Midnight Cross-Platformer";
    tagline = "You chase the right track wherever it lives — especially after dark.";
  } else if (platformCount >= 2 && isExplorer) {
    archetype = "The Omnivorous Archivist";
    tagline = "No single algorithm can contain your taste.";
  } else if (isNocturnal) {
    archetype = "The Nocturnal Devotee";
    tagline = "Your best listening begins when the rest of the world signs off.";
  } else if (isLoyal) {
    archetype = "The Deep-Cut Loyalist";
    tagline = `When an artist clicks, you live inside their catalog.`;
  } else if (isExplorer) {
    archetype = "The Sonic Cartographer";
    tagline = "Always hunting the next sound, rarely standing still.";
  }

  const hours = Math.round(totalMinutes / 60);
  const platformPhrase =
    platformCount > 1
      ? `across ${platformCount} platforms led by ${topPlatformName}`
      : `anchored on ${topPlatformName}`;

  const editorialNotes =
    `Across ${hours.toLocaleString()} hours ${platformPhrase}, your 2026 listening reads like a well-paced record. ` +
    `${topArtist} set the gravitational center of your year, while your ${
      isNocturnal ? "late-night sessions" : "daytime momentum"
    } and ${
      isExplorer ? "restless curiosity for new voices" : "unwavering devotion to favorite records"
    } gave every season its own signature.`;

  const traits: string[] = [];
  if (platformCount >= 2) traits.push(`${platformCount}-Platform Listener`);
  traits.push(isNocturnal ? "After-Hours Peak" : peakHour < 12 ? "Morning Ritualist" : "Daytime Flow");
  traits.push(isExplorer ? "High Discovery" : "High Replay Value");
  traits.push(totalMinutes >= 25_000 ? "Heavy Rotation" : "Intentional Listener");

  return { archetype, tagline, editorialNotes, traits };
}

export function buildWrappedReport(
  bundles: SourceBundle[],
  options: {
    displayName?: string;
    year?: number;
    timezoneOffsetMinutes?: number;
  } = {}
): WrappedReport {
  const year = options.year ?? 2026;
  const displayName = options.displayName?.trim() || "Your 2026";
  // Browser getTimezoneOffset() returns UTC - Local in minutes (e.g. -330 for IST +05:30)
  const tzOffsetMs = (options.timezoneOffsetMinutes ?? 0) * 60_000;

  const rawEvents: PlayEvent[] = [];
  const summaries = bundles.filter((b) => b.summary).map((b) => b.summary!);

  for (const b of bundles) {
    // Apple's Replay ranks the whole year; the handful of untimed recent plays that come with it
    // would only skew it, so they're left out when Replay is there.
    if (b.ingestionMethod === "musickit" && b.summary?.topSongs.length) continue;
    for (const e of b.events) {
      rawEvents.push(e);
    }
  }

  const { cleaned: events, removedCount: deduplicatedCount } =
    deduplicateEvents(rawEvents);

  const hasGranularEvents = events.length >= 25;
  const hasSummaries = summaries.length > 0;
  const dataGranularity: WrappedReport["dataGranularity"] =
    hasGranularEvents && hasSummaries
      ? "hybrid"
      : hasGranularEvents
      ? "granular"
      : "summary";

  // Accumulators
  const trackMap = new Map<
    string,
    {
      track: string;
      artist: string;
      album?: string;
      genre?: string;
      artworkUrl?: string;
      plays: number;
      skips: number;
      ms: number;
      platformPlays: Map<MusicPlatform, number>;
      lateNightPlays: number;
      h1Plays: number;
      h2Plays: number;
      lastMonth: number;
    }
  >();

  const artistMap = new Map<
    string,
    {
      artist: string;
      genre?: string;
      artworkUrl?: string;
      plays: number;
      ms: number;
      trackKeys: Set<string>;
      topTrackCounts: Map<string, number>;
      platformPlays: Map<MusicPlatform, number>;
    }
  >();

  const albumMap = new Map<
    string,
    {
      album: string;
      artist: string;
      artworkUrl?: string;
      plays: number;
      ms: number;
      platformPlays: Map<MusicPlatform, number>;
    }
  >();

  const genreMap = new Map<string, number>();
  const platformStats = new Map<
    MusicPlatform,
    { plays: number; ms: number; lateNight: number }
  >();

  // 7 days x 24 hours matrix
  const clockMatrix: number[][] = Array.from({ length: 7 }, () =>
    Array.from({ length: 24 }, () => 0)
  );
  let timestampedCount = 0;

  // Monthly buckets
  const monthBuckets = Array.from({ length: 12 }, () => ({
    plays: 0,
    ms: 0,
    artistCounts: new Map<string, number>(),
    trackCounts: new Map<string, { track: string; artist: string; count: number; artworkUrl?: string }>(),
  }));

  // Daily buckets (for streaks, biggest day, binge)
  const dayBuckets = new Map<
    string,
    {
      plays: number;
      ms: number;
      tracks: Map<string, { track: string; artist: string; count: number }>;
    }
  >();

  // Weekly 24-hour ridgeline buckets (up to 52 weeks across targetYear)
  const yearStartMs = Date.UTC(year, 0, 1);
  const weekBuckets = Array.from({ length: 52 }, () => ({
    hours: Array.from({ length: 24 }, () => 0),
    ms: 0,
    artists: new Map<string, number>(),
  }));
  const activeDayIndexSet = new Set<number>();

  let totalPlays = 0;
  let totalMs = 0;
  let totalSkips = 0;

  for (const e of events) {
    const plays = e.playCount ?? (e.skipped ? 0 : 1);
    const skips = e.skipCount ?? (e.skipped ? 1 : 0);
    const ms = Math.max(0, e.msPlayed || 0);

    totalPlays += plays;
    totalSkips += skips;
    totalMs += ms;

    const pStat = platformStats.get(e.platform) ?? { plays: 0, ms: 0, lateNight: 0 };
    pStat.plays += plays;
    pStat.ms += ms;

    const tKey = normalizeLookupKey(e.artist, e.track);
    const lead = leadArtist(e.artist);
    const aKey = normalizeArtistKey(lead);

    const tEntry = trackMap.get(tKey) ?? {
      track: e.track,
      artist: e.artist,
      album: e.album,
      genre: e.genre,
      artworkUrl: e.artworkUrl,
      plays: 0,
      skips: 0,
      ms: 0,
      platformPlays: new Map(),
      lateNightPlays: 0,
      h1Plays: 0,
      h2Plays: 0,
      lastMonth: -1,
    };
    tEntry.plays += plays;
    tEntry.skips += skips;
    tEntry.ms += ms;
    if (!tEntry.album && e.album) tEntry.album = e.album;
    if (!tEntry.genre && e.genre) tEntry.genre = e.genre;
    if (!tEntry.artworkUrl && e.artworkUrl) tEntry.artworkUrl = e.artworkUrl;
    tEntry.platformPlays.set(
      e.platform,
      (tEntry.platformPlays.get(e.platform) ?? 0) + plays
    );
    trackMap.set(tKey, tEntry);

    const aEntry = artistMap.get(aKey) ?? {
      artist: lead,
      genre: e.genre,
      artworkUrl: e.artworkUrl,
      plays: 0,
      ms: 0,
      trackKeys: new Set(),
      topTrackCounts: new Map(),
      platformPlays: new Map(),
    };
    aEntry.plays += plays;
    aEntry.ms += ms;
    aEntry.trackKeys.add(tKey);
    aEntry.topTrackCounts.set(e.track, (aEntry.topTrackCounts.get(e.track) ?? 0) + plays);
    if (!aEntry.genre && e.genre) aEntry.genre = e.genre;
    if (!aEntry.artworkUrl && e.artworkUrl) aEntry.artworkUrl = e.artworkUrl;
    aEntry.platformPlays.set(
      e.platform,
      (aEntry.platformPlays.get(e.platform) ?? 0) + plays
    );
    artistMap.set(aKey, aEntry);

    if (e.album) {
      const albKey = `${aKey}::${e.album.toLowerCase().trim()}`;
      const albEntry = albumMap.get(albKey) ?? {
        album: e.album,
        artist: e.artist,
        artworkUrl: e.artworkUrl,
        plays: 0,
        ms: 0,
        platformPlays: new Map(),
      };
      albEntry.plays += plays;
      albEntry.ms += ms;
      if (!albEntry.artworkUrl && e.artworkUrl) albEntry.artworkUrl = e.artworkUrl;
      albEntry.platformPlays.set(
        e.platform,
        (albEntry.platformPlays.get(e.platform) ?? 0) + plays
      );
      albumMap.set(albKey, albEntry);
    }

    if (e.genre && plays > 0) {
      genreMap.set(e.genre, (genreMap.get(e.genre) ?? 0) + plays);
    }

    if (e.playedAt && plays > 0) {
      const parsedMs = Date.parse(e.playedAt);
      if (!Number.isNaN(parsedMs)) {
        // Shift into user's local clock so hour/day heatmap matches real listening hours
        const d = new Date(parsedMs - tzOffsetMs);
        timestampedCount++;
        const dayOfWeek = d.getUTCDay();
        const hour = d.getUTCHours();
        const month = d.getUTCMonth();

        clockMatrix[dayOfWeek][hour] += plays;

        if (hour >= 23 || hour <= 3) {
          pStat.lateNight += plays;
          tEntry.lateNightPlays += plays;
        }

        if (month <= 4) tEntry.h1Plays += plays;
        if (month >= 6) tEntry.h2Plays += plays;
        if (month > tEntry.lastMonth) tEntry.lastMonth = month;

        const mBucket = monthBuckets[month];
        mBucket.plays += plays;
        mBucket.ms += ms;
        mBucket.artistCounts.set(
          aEntry.artist,
          (mBucket.artistCounts.get(aEntry.artist) ?? 0) + plays
        );
        const existingMt = mBucket.trackCounts.get(tKey) ?? {
          track: e.track,
          artist: e.artist,
          count: 0,
          artworkUrl: e.artworkUrl,
        };
        existingMt.count += plays;
        mBucket.trackCounts.set(tKey, existingMt);

        const isoDay = e.playedAt.slice(0, 10);
        const dayOfYear = Math.floor((d.getTime() - yearStartMs) / 86_400_000);
        if (dayOfYear >= 0 && dayOfYear < 366) {
          activeDayIndexSet.add(dayOfYear);
          const weekIdx = Math.min(51, Math.floor(dayOfYear / 7));
          const wb = weekBuckets[weekIdx];
          wb.hours[hour] += ms / 60_000;
          wb.ms += ms;
          wb.artists.set(
            aEntry.artist,
            (wb.artists.get(aEntry.artist) ?? 0) + plays
          );
        }
        const dayB = dayBuckets.get(isoDay) ?? {
          plays: 0,
          ms: 0,
          tracks: new Map(),
        };
        dayB.plays += plays;
        dayB.ms += ms;
        const dt = dayB.tracks.get(tKey) ?? {
          track: e.track,
          artist: e.artist,
          count: 0,
        };
        dt.count += plays;
        dayB.tracks.set(tKey, dt);
        dayBuckets.set(isoDay, dayB);
      }
    }

    platformStats.set(e.platform, pStat);
  }

  // Merge SummaryRankings (e.g. Apple MusicKit Replay or Spotify OAuth top items)
  // if granular events are sparse or absent for that platform
  for (const summary of summaries) {
    const pExisting = platformStats.get(summary.platform) ?? {
      plays: 0,
      ms: 0,
      lateNight: 0,
    };

    const weightBase = hasGranularEvents ? 18 : 60;

    summary.topSongs.forEach((song, idx) => {
      const estPlays = song.playCount ?? Math.max(5, Math.round(weightBase - idx * 2.2));
      const estMs = (song.minutes ? song.minutes * 60_000 : estPlays * DEFAULT_TRACK_MS);
      const artist = song.artist || "Unknown Artist";
      const tKey = normalizeLookupKey(artist, song.name);

      if (!trackMap.has(tKey) || dataGranularity === "summary") {
        const existing = trackMap.get(tKey);
        const mergedPlays = (existing?.plays ?? 0) + estPlays;
        const mergedMs = (existing?.ms ?? 0) + estMs;
        const pMap = existing?.platformPlays ?? new Map<MusicPlatform, number>();
        pMap.set(summary.platform, (pMap.get(summary.platform) ?? 0) + estPlays);

        trackMap.set(tKey, {
          track: song.name,
          artist,
          album: song.album ?? existing?.album,
          genre: song.genre ?? existing?.genre,
          artworkUrl: song.artworkUrl ?? existing?.artworkUrl,
          plays: mergedPlays,
          skips: existing?.skips ?? 0,
          ms: mergedMs,
          platformPlays: pMap,
          lateNightPlays: existing?.lateNightPlays ?? 0,
          h1Plays: existing?.h1Plays ?? 0,
          h2Plays: existing?.h2Plays ?? 0,
          lastMonth: existing?.lastMonth ?? -1,
        });

        if (dataGranularity === "summary") {
          totalPlays += estPlays;
          totalMs += estMs;
          pExisting.plays += estPlays;
          pExisting.ms += estMs;
        }
      }
    });

    summary.topArtists.forEach((art, idx) => {
      const estPlays = art.playCount ?? Math.max(12, Math.round((weightBase + 40) - idx * 4.5));
      const estMs = art.minutes ? art.minutes * 60_000 : estPlays * DEFAULT_TRACK_MS;
      const aKey = normalizeArtistKey(art.name);

      if (!artistMap.has(aKey) || dataGranularity === "summary") {
        const existing = artistMap.get(aKey);
        const pMap = existing?.platformPlays ?? new Map<MusicPlatform, number>();
        pMap.set(summary.platform, (pMap.get(summary.platform) ?? 0) + estPlays);

        artistMap.set(aKey, {
          artist: art.name,
          genre: art.genre ?? existing?.genre,
          artworkUrl: art.artworkUrl ?? existing?.artworkUrl,
          plays: (existing?.plays ?? 0) + estPlays,
          ms: (existing?.ms ?? 0) + estMs,
          trackKeys: existing?.trackKeys ?? new Set([aKey]),
          topTrackCounts: existing?.topTrackCounts ?? new Map(),
          platformPlays: pMap,
        });
      }
      if (art.genre) {
        genreMap.set(art.genre, (genreMap.get(art.genre) ?? 0) + estPlays);
      }
    });

    summary.topAlbums.forEach((alb, idx) => {
      const estPlays = alb.playCount ?? Math.max(8, Math.round(weightBase - idx * 2.5));
      const estMs = alb.minutes ? alb.minutes * 60_000 : estPlays * DEFAULT_TRACK_MS;
      const artist = alb.artist || "Various Artists";
      const albKey = `${normalizeArtistKey(artist)}::${alb.name.toLowerCase().trim()}`;

      if (!albumMap.has(albKey) || dataGranularity === "summary") {
        const existing = albumMap.get(albKey);
        const pMap = existing?.platformPlays ?? new Map<MusicPlatform, number>();
        pMap.set(summary.platform, (pMap.get(summary.platform) ?? 0) + estPlays);
        albumMap.set(albKey, {
          album: alb.name,
          artist,
          artworkUrl: alb.artworkUrl ?? existing?.artworkUrl,
          plays: (existing?.plays ?? 0) + estPlays,
          ms: (existing?.ms ?? 0) + estMs,
          platformPlays: pMap,
        });
      }
    });

    platformStats.set(summary.platform, pExisting);
  }

  const pickDominantPlatform = (
    pMap: Map<MusicPlatform, number>
  ): MusicPlatform => {
    let best: MusicPlatform = bundles[0]?.platform ?? "apple_music";
    let bestCount = -1;
    for (const [p, c] of pMap.entries()) {
      if (c > bestCount) {
        bestCount = c;
        best = p;
      }
    }
    return best;
  };

  // Top Artists
  const topArtists: EnrichedArtistStat[] = Array.from(artistMap.values())
    .filter((a) => a.plays > 0)
    .sort((a, b) => b.ms - a.ms || b.plays - a.plays)
    .slice(0, 10)
    .map((a, idx) => {
      let topTrack: string | undefined;
      let maxT = -1;
      for (const [tName, c] of a.topTrackCounts.entries()) {
        if (c > maxT) {
          maxT = c;
          topTrack = tName;
        }
      }
      return {
        rank: idx + 1,
        artist: a.artist,
        plays: a.plays,
        minutes: Math.max(1, Math.round(a.ms / 60_000)),
        uniqueTracks: Math.max(1, a.trackKeys.size),
        topTrack,
        dominantPlatform: pickDominantPlatform(a.platformPlays),
        platforms: Array.from(a.platformPlays.keys()),
        artworkUrl: a.artworkUrl,
        genre: a.genre,
      };
    });

  // Top Tracks
  const topTracks: EnrichedTrackStat[] = Array.from(trackMap.values())
    .filter((t) => t.plays > 0)
    .sort((a, b) => b.plays - a.plays || b.ms - a.ms)
    .slice(0, 10)
    .map((t, idx) => ({
      rank: idx + 1,
      track: t.track,
      artist: t.artist,
      album: t.album,
      plays: t.plays,
      minutes: Math.max(1, Math.round(t.ms / 60_000)),
      dominantPlatform: pickDominantPlatform(t.platformPlays),
      platforms: Array.from(t.platformPlays.keys()),
      artworkUrl: t.artworkUrl,
      genre: t.genre,
    }));

  // Top Albums
  const topAlbums: EnrichedAlbumStat[] = Array.from(albumMap.values())
    .filter((a) => a.plays > 0)
    .sort((a, b) => b.ms - a.ms || b.plays - a.plays)
    .slice(0, 8)
    .map((a, idx) => ({
      rank: idx + 1,
      album: a.album,
      artist: a.artist,
      plays: a.plays,
      minutes: Math.max(1, Math.round(a.ms / 60_000)),
      dominantPlatform: pickDominantPlatform(a.platformPlays),
      artworkUrl: a.artworkUrl,
    }));

  // Top Genres
  const totalGenrePlays = Array.from(genreMap.values()).reduce((s, v) => s + v, 0);
  const topGenres = Array.from(genreMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, plays]) => ({
      name,
      plays,
      share: totalGenrePlays > 0 ? Math.round((plays / totalGenrePlays) * 100) : 0,
    }));

  // Platform Breakdown
  const platformTotalMs = Math.max(
    1,
    Array.from(platformStats.values()).reduce((s, p) => s + p.ms, 0)
  );
  const platforms: PlatformBreakdown[] = Array.from(platformStats.entries())
    .filter(([, stats]) => stats.plays > 0 || stats.ms > 0)
    .sort((a, b) => b[1].ms - a[1].ms)
    .map(([platform, stats], _, arr) => {
      const share = Math.round((stats.ms / platformTotalMs) * 1000) / 10;
      const lateRatio = stats.plays > 0 ? stats.lateNight / stats.plays : 0;
      const meta = PLATFORM_META[platform];
      return {
        platform,
        name: meta.name,
        plays: stats.plays,
        minutes: Math.max(1, Math.round(stats.ms / 60_000)),
        share,
        color: meta.color,
        insight: getPlatformInsight(platform, share, lateRatio, arr.length),
      };
    });

  // Listening Clock Peak
  let peakHour = 21;
  let peakDay = 5;
  let maxCell = -1;
  const hourTotals = Array.from({ length: 24 }, () => 0);

  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      hourTotals[h] += clockMatrix[d][h];
      if (clockMatrix[d][h] > maxCell) {
        maxCell = clockMatrix[d][h];
        peakDay = d;
        peakHour = h;
      }
    }
  }

  let overallPeakHour = peakHour;
  let maxHourTotal = -1;
  hourTotals.forEach((v, h) => {
    if (v > maxHourTotal) {
      maxHourTotal = v;
      overallPeakHour = h;
    }
  });

  const timeOfDayPersona =
    overallPeakHour >= 22 || overallPeakHour <= 3
      ? "Late-Night Headphones"
      : overallPeakHour >= 4 && overallPeakHour <= 10
      ? "Morning Ritualist"
      : overallPeakHour >= 11 && overallPeakHour <= 16
      ? "Afternoon Deep Focus"
      : "Golden Hour Listener";

  // Monthly Eras
  let peakMonthIdx = 0;
  let maxMonthPlays = -1;
  monthBuckets.forEach((m, i) => {
    if (m.plays > maxMonthPlays) {
      maxMonthPlays = m.plays;
      peakMonthIdx = i;
    }
  });

  const monthlyEras: MonthlyEra[] = monthBuckets.map((m, idx) => {
    let topArtist: string | undefined;
    let maxA = -1;
    for (const [name, c] of m.artistCounts.entries()) {
      if (c > maxA) {
        maxA = c;
        topArtist = name;
      }
    }
    let topTrack: string | undefined;
    let artworkUrl: string | undefined;
    let maxT = -1;
    for (const item of m.trackCounts.values()) {
      if (item.count > maxT) {
        maxT = item.count;
        topTrack = `${item.track} — ${item.artist}`;
        artworkUrl = item.artworkUrl;
      }
    }
    const topShare = m.plays > 0 && maxA > 0 ? maxA / m.plays : 0;
    return {
      monthIndex: idx,
      monthLabel: MONTH_LABELS[idx],
      plays: m.plays,
      minutes: Math.round(m.ms / 60_000),
      topArtist,
      topTrack,
      artworkUrl,
      eraTitle: chooseEraTitle(idx, m.plays, topShare, peakMonthIdx),
    };
  });

  // Streaks, Biggest Day, Binge Record
  const sortedDays = Array.from(dayBuckets.keys()).sort();
  let longestStreakDays = sortedDays.length > 0 ? 1 : 0;
  let streakStart = sortedDays[0];
  let streakEnd = sortedDays[0];
  let curLen = 1;
  let curStart = sortedDays[0];

  for (let i = 1; i < sortedDays.length; i++) {
    const prevMs = Date.parse(sortedDays[i - 1] + "T00:00:00Z");
    const currMs = Date.parse(sortedDays[i] + "T00:00:00Z");
    if (currMs - prevMs === 86_400_000) {
      curLen++;
      if (curLen > longestStreakDays) {
        longestStreakDays = curLen;
        streakStart = curStart;
        streakEnd = sortedDays[i];
      }
    } else {
      curLen = 1;
      curStart = sortedDays[i];
    }
  }

  let biggestDay: WrappedReport["streaks"]["biggestDay"];
  let bingeRecord: WrappedReport["streaks"]["bingeRecord"];

  for (const [date, info] of dayBuckets.entries()) {
    let dayTop = "";
    let dayTopCount = -1;
    for (const t of info.tracks.values()) {
      if (t.count > dayTopCount) {
        dayTopCount = t.count;
        dayTop = `${t.track} — ${t.artist}`;
      }
      if (!bingeRecord || t.count > bingeRecord.count) {
        if (t.count >= 3) {
          bingeRecord = {
            track: t.track,
            artist: t.artist,
            count: t.count,
            date,
          };
        }
      }
    }

    const minutes = Math.round(info.ms / 60_000);
    if (!biggestDay || minutes > biggestDay.minutes) {
      biggestDay = {
        date,
        minutes,
        plays: info.plays,
        topTrack: dayTop,
      };
    }
  }

  // Quirks
  const uniqueArtists = artistMap.size;
  const uniqueTracks = trackMap.size;
  const uniqueAlbums = albumMap.size;

  const discoveryRaw =
    totalPlays > 0 ? Math.min(1, (uniqueArtists / Math.max(1, totalPlays)) * 3.8) : 0.5;
  const discoveryScore = Math.round(discoveryRaw * 100);

  const top5ArtistPlays = topArtists.slice(0, 5).reduce((s, a) => s + a.plays, 0);
  const loyaltyScore =
    totalPlays > 0 ? Math.min(100, Math.round((top5ArtistPlays / totalPlays) * 100)) : 50;

  const skipRate =
    totalPlays + totalSkips > 0
      ? Math.round((totalSkips / (totalPlays + totalSkips)) * 100)
      : 0;

  let mostSkipped: WrappedReport["quirks"]["mostSkipped"];
  let neverSkipped: WrappedReport["quirks"]["neverSkipped"];
  let forgottenObsession: WrappedReport["quirks"]["forgottenObsession"];
  let lateNightAnthem: WrappedReport["quirks"]["lateNightAnthem"];

  for (const t of trackMap.values()) {
    if (t.skips >= 2 && (!mostSkipped || t.skips > mostSkipped.skips)) {
      mostSkipped = { track: t.track, artist: t.artist, skips: t.skips };
    }
    if (t.skips === 0 && t.plays >= 5 && (!neverSkipped || t.plays > neverSkipped.plays)) {
      neverSkipped = { track: t.track, artist: t.artist, plays: t.plays };
    }
    if (
      t.h1Plays >= 5 &&
      t.h2Plays === 0 &&
      t.lastMonth >= 0 &&
      t.lastMonth <= 5 &&
      (!forgottenObsession || t.h1Plays > forgottenObsession.earlyPlays)
    ) {
      forgottenObsession = {
        track: t.track,
        artist: t.artist,
        earlyPlays: t.h1Plays,
        lastPlayedMonth: MONTH_LABELS[t.lastMonth],
        artworkUrl: t.artworkUrl,
      };
    }
    if (
      t.lateNightPlays >= 3 &&
      (!lateNightAnthem || t.lateNightPlays > lateNightAnthem.plays)
    ) {
      lateNightAnthem = {
        track: t.track,
        artist: t.artist,
        plays: t.lateNightPlays,
        artworkUrl: t.artworkUrl,
      };
    }
  }

  const totalMinutes = Math.max(1, Math.round(totalMs / 60_000));
  const totalHours = Math.round((totalMinutes / 60) * 10) / 10;

  const topArtistName = topArtists[0]?.artist ?? "Your Favorites";
  const topPlatformName = platforms[0]?.name ?? "Apple Music";

  const accentPalette = pickPalette(topArtistName + (topTracks[0]?.track ?? ""));

  const persona = buildPersona({
    platformCount: platforms.length,
    discoveryScore,
    loyaltyScore,
    peakHour: overallPeakHour,
    totalMinutes,
    topArtist: topArtistName,
    topPlatformName,
  });

  const estimatedFlag =
    dataGranularity === "summary" ||
    bundles.some(
      (b) =>
        b.ingestionMethod === "yt_takeout" ||
        b.ingestionMethod === "apple_library_xml" ||
        b.ingestionMethod === "musickit"
    );

  // Build smoothed weekly ridgeline array (trim trailing empty future weeks)
  let lastActiveWeek = -1;
  for (let w = 0; w < weekBuckets.length; w++) {
    if (weekBuckets[w].ms > 0) lastActiveWeek = w;
  }
  const weeklyRidgeline =
    lastActiveWeek >= 3
      ? weekBuckets.slice(0, lastActiveWeek + 1).map((wb, wIdx) => {
          const weekDate = new Date(yearStartMs + wIdx * 7 * 86_400_000);
          const weekLabel = `${MONTH_LABELS[weekDate.getUTCMonth()]} ${weekDate.getUTCDate()}`;
          // Gentle 3-point kernel smoothing for iconic continuous Joyplot curves
          const smoothed = wb.hours.map((v, h) => {
            const prev = wb.hours[(h + 23) % 24];
            const next = wb.hours[(h + 1) % 24];
            return Math.round((prev * 0.22 + v * 0.56 + next * 0.22) * 10) / 10;
          });
          let pkHour = 21;
          let pkVal = -1;
          wb.hours.forEach((v, h) => {
            if (v > pkVal) {
              pkVal = v;
              pkHour = h;
            }
          });
          let topArtist: string | undefined;
          let topA = -1;
          for (const [name, c] of wb.artists.entries()) {
            if (c > topA) {
              topA = c;
              topArtist = name;
            }
          }
          return {
            weekLabel,
            hours: smoothed,
            totalMinutes: Math.round(wb.ms / 60_000),
            peakHour: pkHour,
            topArtist,
          };
        })
      : undefined;

  const activeDayIndices = Array.from(activeDayIndexSet).sort((a, b) => a - b);

  // Day-by-day minutes + top artist (powers the year waveform)
  const daysInYear = (Date.UTC(year + 1, 0, 1) - yearStartMs) / 86_400_000;
  const daily: { m: number; a?: string }[] = Array.from({ length: daysInYear }, () => ({ m: 0 }));
  for (const [iso, info] of dayBuckets.entries()) {
    const idx = Math.floor((Date.parse(`${iso}T00:00:00Z`) - yearStartMs) / 86_400_000);
    if (idx < 0 || idx >= daysInYear) continue;
    const byArtist = new Map<string, number>();
    for (const t of info.tracks.values()) byArtist.set(t.artist, (byArtist.get(t.artist) ?? 0) + t.count);
    let topA: string | undefined;
    let topC = -1;
    for (const [a, c] of byArtist) if (c > topC) { topC = c; topA = a; }
    daily[idx] = { m: Math.round(info.ms / 60_000), a: topA };
  }

  return {
    displayName,
    year,
    createdAt: new Date().toISOString(),
    sources: bundles.map((b) => ({
      platform: b.platform,
      label: b.label,
      ingestionMethod: b.ingestionMethod,
      playCount:
        b.events.reduce((s, e) => s + (e.playCount ?? 1), 0) ||
        b.summary?.topSongs.length ||
        0,
    })),
    dataGranularity,
    accentPalette,
    headline: {
      totalMinutes,
      totalHours,
      totalPlays,
      uniqueArtists,
      uniqueTracks,
      uniqueAlbums,
      activeDays: sortedDays.length,
      deduplicatedCount,
      estimatedFlag,
    },
    platforms,
    topArtists,
    topTracks,
    topAlbums,
    topGenres,
    listeningClock: {
      matrix: clockMatrix,
      peakHour: overallPeakHour,
      peakDay,
      peakLabel: `${DAY_LABELS[peakDay]} · ${formatHour(overallPeakHour)}`,
      timeOfDayPersona,
      hasTimestamps: timestampedCount >= 10,
    },
    weeklyRidgeline,
    activeDayIndices,
    daily: timestampedCount >= 10 ? daily : undefined,
    monthlyEras,
    streaks: {
      longestStreakDays,
      streakStart,
      streakEnd,
      biggestDay,
      bingeRecord,
    },
    quirks: {
      discoveryScore,
      loyaltyScore,
      skipRate,
      mostSkipped,
      neverSkipped,
      forgottenObsession,
      lateNightAnthem,
    },
    persona,
    timezoneOffsetMinutes: options.timezoneOffsetMinutes ?? 0,
  };
}
