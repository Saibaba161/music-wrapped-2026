import { NextResponse } from "next/server";
import {
  generateAppleDeveloperToken,
  getAppleConfigStatus,
} from "@/lib/connectors/appleMusicKit";

export async function GET() {
  const status = getAppleConfigStatus();
  if (!status.configured) {
    return NextResponse.json(
      {
        error: "Apple MusicKit credentials are not configured yet.",
        missingVars: status.missingVars,
      },
      { status: 503 }
    );
  }

  try {
    const developerToken = await generateAppleDeveloperToken();
    return NextResponse.json({ developerToken });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to sign Apple Developer Token.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
