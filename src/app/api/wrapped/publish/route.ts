import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import type { WrappedReport } from "@/lib/types";
import { isWrappedOwner, saveWrappedReport, setWrappedOwner, wrappedExists } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      report?: WrappedReport;
      customSlug?: string;
      ownerToken?: string;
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
    // A taken link stays with whoever made it
    if ((await wrappedExists(slug)) && !(await isWrappedOwner(slug, body.ownerToken))) {
      return NextResponse.json({ error: "That link is taken." }, { status: 409 });
    }
    const ownerToken = body.ownerToken || nanoid(24);
    await saveWrappedReport(slug, { ...body.report, slug });
    await setWrappedOwner(slug, ownerToken);

    return NextResponse.json({
      slug,
      ownerToken,
      url: `/w/${slug}`,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to publish Wrapped report.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
