import { NextResponse } from "next/server";
import { fetchAppleMusicKitBundle } from "@/lib/connectors/appleMusicKit";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      musicUserToken?: string;
      year?: number;
    };

    if (!body.musicUserToken) {
      return NextResponse.json(
        { error: "musicUserToken is required." },
        { status: 400 }
      );
    }

    const bundle = await fetchAppleMusicKitBundle(
      body.musicUserToken,
      body.year ?? 2026
    );
    return NextResponse.json({ bundle });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to sync Apple Music data.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
