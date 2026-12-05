import { NextResponse } from "next/server";
import { getWrappedReport } from "@/lib/db";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const result = await getWrappedReport(slug);

  if (!result) {
    return NextResponse.json({ error: "Wrapped profile not found." }, { status: 404 });
  }

  return NextResponse.json(result);
}
