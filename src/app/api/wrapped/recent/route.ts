import { NextResponse } from "next/server";
import { listRecentReports } from "@/lib/db";

export async function GET() {
  try {
    const reports = await listRecentReports(6);
    return NextResponse.json({ reports });
  } catch {
    return NextResponse.json({ reports: [] });
  }
}
