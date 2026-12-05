import { IngestionHub } from "@/components/IngestionHub";
import { getWrappedReport, saveWrappedReport } from "@/lib/db";
import { buildWrappedReport } from "@/lib/analytics/engine";
import { enrichWrappedReport } from "@/lib/enrichment/artwork";
import { generateDemoSourceBundles } from "@/lib/demo/sampleData";

export const dynamic = "force-dynamic";

async function getShowcaseData() {
  try {
    let found = getWrappedReport("demo-2026");
    if (!found) {
      const raw = buildWrappedReport(generateDemoSourceBundles(2026), {
        displayName: "Alex Mercer",
        year: 2026,
      });
      const enriched = await enrichWrappedReport(raw);
      enriched.slug = "demo-2026";
      saveWrappedReport("demo-2026", enriched);
      found = { report: enriched, views: 1 };
    }

    const r = found.report;
    return {
      heroCover: r.topTracks[0]?.artworkUrl || r.topAlbums[0]?.artworkUrl,
      sideCoverLeft: r.topAlbums[1]?.artworkUrl || r.topTracks[1]?.artworkUrl,
      sideCoverRight: r.topAlbums[2]?.artworkUrl || r.topTracks[2]?.artworkUrl,
      totalMinutes: r.headline.totalMinutes,
      accent: r.accentPalette.primary,
      topTracks: r.topTracks.slice(0, 3).map((t) => ({
        title: t.track,
        artist: t.artist,
        artworkUrl: t.artworkUrl,
        platform: t.dominantPlatform,
      })),
    };
  } catch {
    return undefined;
  }
}

export default async function HomePage() {
  const showcase = await getShowcaseData();
  return <IngestionHub showcase={showcase} />;
}
