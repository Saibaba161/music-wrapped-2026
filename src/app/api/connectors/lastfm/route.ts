import { NextResponse } from "next/server";
import { fetchLastFmBundle } from "@/lib/connectors/lastfm";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { username?: string; year?: number };
    if (!body.username?.trim()) {
      return NextResponse.json(
        { error: "Please enter a Last.fm username." },
        { status: 400 }
      );
    }
    const bundle = await fetchLastFmBundle(body.username, body.year ?? 2026);
    return NextResponse.json({ bundle });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch Last.fm scrobbles.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
