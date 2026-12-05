import type { Metadata } from "next";
import { cache } from "react";
import { getWrappedReport } from "@/lib/db";
import { getDemoReport, isDemoSlug } from "@/lib/demo/demoReport";
import { WrappedExperience } from "@/components/WrappedExperience";
import { ClientWrappedFallback } from "@/components/ClientWrappedFallback";

export const dynamic = "force-dynamic";

// The page and its metadata share one load, so each visit counts once
const loadReportWithDemoFallback = cache(async (slug: string) => {
  if (isDemoSlug(slug)) return getDemoReport(slug as "demo-2026");
  return getWrappedReport(slug, { countView: true });
});

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ view?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const found = await loadReportWithDemoFallback(slug);
  if (!found) {
    return { title: "Your Wrapped ’26" };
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
