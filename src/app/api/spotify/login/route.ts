import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import {
  buildSpotifyAuthUrl,
  isSpotifyOAuthConfigured,
} from "@/lib/connectors/spotifyOAuth";

export async function GET() {
  if (!isSpotifyOAuthConfigured()) {
    return NextResponse.json(
      { error: "Spotify OAuth is not configured in .env.local." },
      { status: 503 }
    );
  }
  const state = nanoid(16);
  const url = buildSpotifyAuthUrl(state);
  const res = NextResponse.redirect(url);
  res.cookies.set("spotify_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 600,
    path: "/",
  });
  return res;
}
