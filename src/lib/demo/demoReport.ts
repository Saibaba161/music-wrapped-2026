import type { WrappedReport } from "../types";
import { getWrappedReport, saveWrappedReport } from "../db";
import { buildWrappedReport } from "../analytics/engine";
import { enrichWrappedReport } from "../enrichment/artwork";
import { generateDemoSourceBundles, generateFriendDemoSourceBundles } from "./sampleData";

/** Bump whenever the sample generator changes so cached sample reports are rebuilt. */
export const DEMO_VERSION = 6;

export const DEMO_SLUGS = ["demo-2026", "maya-2026"] as const;

export function isDemoSlug(slug: string): boolean {
  return (DEMO_SLUGS as readonly string[]).includes(slug);
}

export async function getDemoReport(
  slug: (typeof DEMO_SLUGS)[number]
): Promise<{ report: WrappedReport; views: number }> {
  const existing = await getWrappedReport(slug, { countView: true });
  if (existing && existing.report.demoVersion === DEMO_VERSION) return existing;

  const isMaya = slug === "maya-2026";
  const raw = buildWrappedReport(
    isMaya ? generateFriendDemoSourceBundles(2026) : generateDemoSourceBundles(2026),
    { displayName: isMaya ? "Maya Lin" : "Alex Mercer", year: 2026 }
  );
  const enriched = await enrichWrappedReport(raw);
  enriched.slug = slug;
  enriched.demoVersion = DEMO_VERSION;
  await saveWrappedReport(slug, enriched);
  return { report: enriched, views: existing?.views ?? 1 };
}
