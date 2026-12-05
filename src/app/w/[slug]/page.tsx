import type { Metadata } from "next";
import { getWrappedReport, saveWrappedReport } from "@/lib/db";
import { buildWrappedReport } from "@/lib/analytics/engine";
import { enrichWrappedReport } from "@/lib/enrichment/artwork";
import {
  generateDemoSourceBundles,
  generateFriendDemoSourceBundles,
} from "@/lib/demo/sampleData";
import { WrappedExperience } from "@/components/WrappedExperience";
import { ClientWrappedFallback } from "@/components/ClientWrappedFallback";

export const dynamic = "force-dynamic";

async function loadReportWithDemoFallback(slug: string) {
  const found = getWrappedReport(slug);
  const isDemo = slug === "demo-2026" || slug === "maya-2026";
  if (found && (!isDemo || (found.report.weeklyRidgeline && found.report.weeklyRidgeline.length > 0))) {
    return found;
  }

  if (isDemo) {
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
    return { report: enriched, views: 1 };
  }

  return null;
}

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ view?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const found = await loadReportWithDemoFallback(slug);
  if (!found) {
    return { title: "Wrapped Not Found — Music Wrapped 2026" };
  }

  const { report } = found;
  const topArtist = report.topArtists[0]?.artist;
  const platforms = report.platforms.map((p) => p.name).join(" + ");
  const title = `${report.displayName}'s Music Wrapped ${report.year}`;
  const description = `${report.headline.totalMinutes.toLocaleString()} minutes across ${platforms}${
    topArtist ? ` · #1 Artist: ${topArtist}` : ""
  } — ${report.persona.archetype}.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function WrappedSlugPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  const found = await loadReportWithDemoFallback(slug);

  if (!found) {
    return (
      <ClientWrappedFallback
        slug={slug}
        startInStoryMode={query.view !== "dashboard"}
      />
    );
  }

  return (
    <WrappedExperience
      initialReport={found.report}
      initialViews={found.views}
      startInStoryMode={query.view !== "dashboard"}
    />
  );
}
