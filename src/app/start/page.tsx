import type { Metadata } from "next";
import { headers } from "next/headers";
import { deviceFromUA } from "@/lib/device";
import { StartFlow } from "@/components/start/StartFlow";
import { getAppleConfigStatus } from "@/lib/connectors/appleMusicKit";
import { isSpotifyOAuthConfigured } from "@/lib/connectors/spotifyOAuth";
import { appById } from "@/lib/apps";
import type { ConnectorStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Make your Wrapped ’26",
};

export default async function StartPage({
  searchParams,
}: {
  searchParams: Promise<{ app?: string; finish?: string; o?: string; r?: string; k?: string }>;
}) {
  const { app, finish, o, r, k } = await searchParams;
  const status: ConnectorStatus = {
    appleMusicKit: getAppleConfigStatus(),
    lastfm: { configured: Boolean(process.env.LASTFM_API_KEY) },
    listenbrainz: { configured: true },
    spotifyOAuth: { configured: isSpotifyOAuthConfigured() },
  };
  const device = deviceFromUA((await headers()).get("user-agent"));
  // From a reminder email or a "finish" link: the Wrapped to complete, and the reminder to stop
  const back = finish || r ? { slug: finish, ownerToken: o, reminderId: r, reminderToken: k } : undefined;
  return <StartFlow initialApp={appById(app)?.id} status={status} device={device} finish={back} />;
}
