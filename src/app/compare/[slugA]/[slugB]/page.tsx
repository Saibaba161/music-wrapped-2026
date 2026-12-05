import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getWrappedReport } from "@/lib/db";
import { getDemoReport, isDemoSlug } from "@/lib/demo/demoReport";
import { compareWrappedReports } from "@/lib/analytics/compare";
import { CompareView } from "@/components/CompareView";

export const dynamic = "force-dynamic";

async function loadOrSeedReport(slug: string) {
  if (isDemoSlug(slug)) return (await getDemoReport(slug as "demo-2026")).report;
  return getWrappedReport(slug)?.report ?? null;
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
