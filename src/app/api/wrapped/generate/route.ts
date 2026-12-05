import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import type { SourceBundle } from "@/lib/types";
import { buildWrappedReport } from "@/lib/analytics/engine";
import { enrichWrappedReport } from "@/lib/enrichment/artwork";
import {
  generateDemoSourceBundles,
  generateFriendDemoSourceBundles,
} from "@/lib/demo/sampleData";
import { saveWrappedReport } from "@/lib/db";
import { readPackedJson } from "@/lib/packedJson.server";

export async function POST(req: Request) {
  try {
    const body = await readPackedJson<{
      bundles?: SourceBundle[];
      demo?: boolean;
      demoProfile?: "alex" | "maya";
      displayName?: string;
      year?: number;
      publish?: boolean;
      timezoneOffsetMinutes?: number;
    }>(req);

    const year = body.year ?? 2026;
    const isMaya = body.demo && body.demoProfile === "maya";

    const bundles = body.demo
      ? isMaya
        ? generateFriendDemoSourceBundles(year)
        : generateDemoSourceBundles(year)
      : body.bundles ?? [];

    if (bundles.length === 0) {
      return NextResponse.json(
        { error: "Please connect a platform or drop at least one music export file." },
        { status: 400 }
      );
    }

    const displayName =
      body.displayName?.trim() ||
      (body.demo ? (isMaya ? "Maya Lin" : "Alex Mercer") : "Your 2026");

    const rawReport = buildWrappedReport(bundles, {
      displayName,
      year,
      timezoneOffsetMinutes: body.demo ? 0 : body.timezoneOffsetMinutes ?? 0,
    });
    const enrichedReport = await enrichWrappedReport(rawReport);

    let slug: string | undefined;
    if (body.publish !== false) {
      slug = body.demo
        ? isMaya
          ? "maya-2026"
          : "demo-2026"
        : nanoid(8).toLowerCase();
      await saveWrappedReport(slug, enrichedReport);
      enrichedReport.slug = slug;
    }

    return NextResponse.json({
      slug,
      report: enrichedReport,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate Wrapped report.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
