import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import type { WrappedReport } from "@/lib/types";
import { saveWrappedReport } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      report?: WrappedReport;
      customSlug?: string;
    };

    if (!body.report || !body.report.headline) {
      return NextResponse.json({ error: "Valid report payload required." }, { status: 400 });
    }

    const cleanCustom = body.customSlug
      ?.toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32);

    const slug = cleanCustom && cleanCustom.length >= 3 ? cleanCustom : nanoid(8).toLowerCase();
    await saveWrappedReport(slug, { ...body.report, slug });

    return NextResponse.json({
      slug,
      url: `/w/${slug}`,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to publish Wrapped report.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
