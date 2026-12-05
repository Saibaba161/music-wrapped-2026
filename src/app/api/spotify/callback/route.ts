import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { nanoid } from "nanoid";
import { exchangeSpotifyCodeAndFetchBundle } from "@/lib/connectors/spotifyOAuth";
import { buildWrappedReport } from "@/lib/analytics/engine";
import { enrichWrappedReport } from "@/lib/enrichment/artwork";
import { saveWrappedReport } from "@/lib/db";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  if (error || !code) {
    return NextResponse.redirect(`${appUrl}/?error=${encodeURIComponent(error || "spotify_denied")}`);
  }

  const cookieStore = await cookies();
  const savedState = cookieStore.get("spotify_oauth_state")?.value;
  if (!savedState || savedState !== state) {
    return NextResponse.redirect(`${appUrl}/?error=invalid_oauth_state`);
  }

  try {
    const bundle = await exchangeSpotifyCodeAndFetchBundle(code, 2026);
    const rawReport = buildWrappedReport([bundle], {
      displayName: "Spotify 2026",
      year: 2026,
    });
    const enriched = await enrichWrappedReport(rawReport);
    const slug = nanoid(8).toLowerCase();
    await saveWrappedReport(slug, enriched);
    return NextResponse.redirect(`${appUrl}/w/${slug}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "spotify_sync_failed";
    return NextResponse.redirect(`${appUrl}/?error=${encodeURIComponent(msg)}`);
  }
}
