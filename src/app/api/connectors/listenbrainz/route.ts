import { NextResponse } from "next/server";
import { fetchListenBrainzBundle } from "@/lib/connectors/listenbrainz";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { username?: string; year?: number };
    if (!body.username?.trim()) {
      return NextResponse.json(
        { error: "Please enter a ListenBrainz username." },
        { status: 400 }
      );
    }
    const bundle = await fetchListenBrainzBundle(body.username, body.year ?? 2026);
    return NextResponse.json({ bundle });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch ListenBrainz listens.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
