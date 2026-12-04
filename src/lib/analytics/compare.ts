import type { CompatibilityReport, WrappedReport } from "../types";
import { normalizeArtistKey, normalizeLookupKey } from "../parsers/normalize";

export function compareWrappedReports(
  reportA: WrappedReport,
  reportB: WrappedReport
): CompatibilityReport {
  const artistsB = new Map(
    reportB.topArtists.map((a) => [normalizeArtistKey(a.artist), a])
  );
  const sharedArtists: CompatibilityReport["sharedArtists"] = [];

  for (const a of reportA.topArtists) {
    const match = artistsB.get(normalizeArtistKey(a.artist));
    if (match) {
      sharedArtists.push({
        artist: a.artist,
        artworkUrl: a.artworkUrl || match.artworkUrl,
        minutesA: a.minutes,
        minutesB: match.minutes,
        rankA: a.rank,
        rankB: match.rank,
      });
    }
  }

  const tracksB = new Map(
    reportB.topTracks.map((t) => [normalizeLookupKey(t.artist, t.track), t])
  );
  const tracksAKeys = new Set(
    reportA.topTracks.map((t) => normalizeLookupKey(t.artist, t.track))
  );

  const sharedTracks: CompatibilityReport["sharedTracks"] = [];
  for (const t of reportA.topTracks) {
    const match = tracksB.get(normalizeLookupKey(t.artist, t.track));
    if (match) {
      sharedTracks.push({
        track: t.track,
        artist: t.artist,
        artworkUrl: t.artworkUrl || match.artworkUrl,
        previewUrl: t.previewUrl || match.previewUrl,
        playsA: t.plays,
        playsB: match.plays,
      });
    }
  }

  const recommendAtoB = reportA.topTracks
    .filter((t) => !tracksB.has(normalizeLookupKey(t.artist, t.track)))
    .slice(0, 4);

  const recommendBtoA = reportB.topTracks
    .filter((t) => !tracksAKeys.has(normalizeLookupKey(t.artist, t.track)))
    .slice(0, 4);

  const genresB = new Set(reportB.topGenres.map((g) => g.name.toLowerCase()));
  const sharedGenres = reportA.topGenres
    .filter((g) => genresB.has(g.name.toLowerCase()))
    .map((g) => g.name);

  const platformsB = new Set(reportB.platforms.map((p) => p.platform));
  const sharedPlatforms = reportA.platforms
    .filter((p) => platformsB.has(p.platform))
    .map((p) => p.platform);

  // Circadian hour distance (circular 0..12 hours)
  const rawDiff = Math.abs(
    reportA.listeningClock.peakHour - reportB.listeningClock.peakHour
  );
  const hourDiff = Math.min(rawDiff, 24 - rawDiff);
  const circadianScore = Math.max(0, 1 - hourDiff / 12);
  const circadianLabel =
    hourDiff <= 2
      ? "Synchronized Clocks — you peak at almost the exact same hour."
      : hourDiff <= 5
      ? "Overlapping Windows — plenty of shared listening hours."
      : "Opposite Schedules — morning energy meets late-night headphones.";

  // Composite Compatibility Score (0..100)
  const maxArtistPool = Math.max(
    1,
    Math.min(reportA.topArtists.length, reportB.topArtists.length)
  );
  const maxTrackPool = Math.max(
    1,
    Math.min(reportA.topTracks.length, reportB.topTracks.length)
  );
  const artistRatio = sharedArtists.length / maxArtistPool;
  const trackRatio = sharedTracks.length / maxTrackPool;
  const genreRatio =
    sharedGenres.length /
    Math.max(1, Math.min(reportA.topGenres.length, reportB.topGenres.length));
  const discoverySimilarity =
    1 - Math.abs(reportA.quirks.discoveryScore - reportB.quirks.discoveryScore) / 100;

  const rawScore =
    artistRatio * 42 +
    trackRatio * 24 +
    genreRatio * 14 +
    circadianScore * 10 +
    discoverySimilarity * 10;

  const score = Math.max(18, Math.min(99, Math.round(rawScore + 12)));

  let verdict = "Parallel Frequencies";
  if (score >= 85) verdict = "Sonic Soulmates";
  else if (score >= 70) verdict = "Same Wavelength";
  else if (score >= 52) verdict = "Curated Counterparts";
  else if (score >= 38) verdict = "Complementary Contrasts";

  const sharedLead = sharedArtists[0]?.artist;
  const summary = sharedLead
    ? `${reportA.displayName} and ${reportB.displayName} share a ${score}% 2026 match anchored by ${sharedLead}${
        sharedArtists.length > 1
          ? ` and ${sharedArtists.length - 1} more overlapping top artists`
          : ""
      }. ${circadianLabel}`
    : `${reportA.displayName} and ${reportB.displayName} bring distinct catalogs (${score}% match) — ideal for trading fresh discoveries across platforms.`;

  return {
    slugA: reportA.slug || "a",
    slugB: reportB.slug || "b",
    nameA: reportA.displayName,
    nameB: reportB.displayName,
    year: reportA.year,
    score,
    verdict,
    summary,
    sharedArtists,
    sharedTracks,
    sharedGenres,
    sharedPlatforms,
    recommendAtoB,
    recommendBtoA,
    circadianMatch: {
      label: circadianLabel,
      hourDiff,
      personaA: reportA.listeningClock.timeOfDayPersona,
      personaB: reportB.listeningClock.timeOfDayPersona,
    },
    statsComparison: {
      minutesA: reportA.headline.totalMinutes,
      minutesB: reportB.headline.totalMinutes,
      discoveryA: reportA.quirks.discoveryScore,
      discoveryB: reportB.quirks.discoveryScore,
      loyaltyA: reportA.quirks.loyaltyScore,
      loyaltyB: reportB.quirks.loyaltyScore,
      streakA: reportA.streaks.longestStreakDays,
      streakB: reportB.streaks.longestStreakDays,
    },
  };
}
