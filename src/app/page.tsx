import { IngestionHub } from "@/components/IngestionHub";
import { getWrappedReport, saveWrappedReport } from "@/lib/db";
import { buildWrappedReport } from "@/lib/analytics/engine";
import { enrichWrappedReport } from "@/lib/enrichment/artwork";
import { generateDemoSourceBundles } from "@/lib/demo/sampleData";

export const dynamic = "force-dynamic";

async function getSampleReport() {
  const existing = getWrappedReport("demo-2026");
  // Re-seed if missing or older cached version lacked weeklyRidgeline / activeDayIndices
  if (
    existing?.report?.weeklyRidgeline &&
    existing.report.weeklyRidgeline.length > 0 &&
    existing.report.activeDayIndices &&
    existing.report.activeDayIndices.length > 0
  ) {
    return existing.report;
  }

  const raw = buildWrappedReport(generateDemoSourceBundles(2026), {
    displayName: "Alex Mercer",
    year: 2026,
  });
  const enriched = await enrichWrappedReport(raw);
  enriched.slug = "demo-2026";
  saveWrappedReport("demo-2026", enriched);
  return enriched;
}

export default async function HomePage() {
  const sampleReport = await getSampleReport();
  return <IngestionHub sampleReport={sampleReport} />;
}
