import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getWrappedReport, saveWrappedReport } from "@/lib/db";
import { buildWrappedReport } from "@/lib/analytics/engine";
import { enrichWrappedReport } from "@/lib/enrichment/artwork";
import {
  generateDemoSourceBundles,
  generateFriendDemoSourceBundles,
} from "@/lib/demo/sampleData";
import { compareWrappedReports } from "@/lib/analytics/compare";
import { CompareView } from "@/components/CompareView";

export const dynamic = "force-dynamic";

async function loadOrSeedReport(slug: string) {
  const existing = getWrappedReport(slug);
  if (existing) return existing.report;

  if (slug === "demo-2026" || slug === "maya-2026") {
    const isMaya = slug === "maya-2026";
    const bundles = isMaya
      ? generateFriendDemoSourceBundles(2026)
      : generateDemoSourceBundles(2026);
    const raw = buildWrappedReport(bundles, {
      displayName: isMaya ? "Maya Lin" : "Alex Mercer",
      year: 2026,
    });
    const enriched = await enrichWrappedReport(raw);
    enriched.slug = slug;
    saveWrappedReport(slug, enriched);
    return enriched;
  }

  return null;
}

interface PageProps {
  params: Promise<{ slugA: string; slugB: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slugA, slugB } = await params;
  const [reportA, reportB] = await Promise.all([
    loadOrSeedReport(slugA),
    loadOrSeedReport(slugB),
  ]);
  if (!reportA || !reportB) {
    return { title: "Compare Not Found — Music Wrapped 2026" };
  }
  const comp = compareWrappedReports(reportA, reportB);
  return {
    title: `${comp.nameA} × ${comp.nameB} — ${comp.score}% Match | Music Wrapped 2026`,
    description: comp.summary,
  };
}

export default async function ComparePage({ params }: PageProps) {
  const { slugA, slugB } = await params;
  const [reportA, reportB] = await Promise.all([
    loadOrSeedReport(slugA),
    loadOrSeedReport(slugB),
  ]);

  if (!reportA || !reportB) {
    notFound();
  }

  const compatibility = compareWrappedReports(reportA, reportB);

  return (
    <CompareView
      compatibility={compatibility}
      reportA={reportA}
      reportB={reportB}
    />
  );
}
