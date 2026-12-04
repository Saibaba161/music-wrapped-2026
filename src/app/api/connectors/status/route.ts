import { NextResponse } from "next/server";
import { getAppleConfigStatus } from "@/lib/connectors/appleMusicKit";
import { isSpotifyOAuthConfigured } from "@/lib/connectors/spotifyOAuth";
import type { ConnectorStatus } from "@/lib/types";

export async function GET() {
  const status: ConnectorStatus = {
    appleMusicKit: getAppleConfigStatus(),
    lastfm: {
      configured: Boolean(process.env.LASTFM_API_KEY),
    },
    listenbrainz: {
      configured: true, // Zero API key required
    },
    spotifyOAuth: {
      configured: isSpotifyOAuthConfigured(),
    },
  };

  return NextResponse.json(status);
}
