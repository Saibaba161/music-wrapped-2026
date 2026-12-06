import { NextResponse } from "next/server";
import { getReminder, removeFromNextYear, saveReminder } from "@/lib/db";

async function stop(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get("r") ?? "";
  const token = url.searchParams.get("k") ?? "";
  const r = id ? await getReminder(id) : null;
  if (r && r.token === token && !r.stoppedAt) {
    r.stoppedAt = Date.now();
    // Forget the address everywhere: nothing else needs it
    if (r.email) await removeFromNextYear(r.email);
    r.email = "";
    await saveReminder(r);
  }
  return r && r.token === token;
}

/** The "Stop these emails" link in every reminder. */
export async function GET(req: Request) {
  const ok = await stop(req);
  return NextResponse.redirect(new URL(`/reminders/stopped${ok ? "" : "?bad=1"}`, req.url), 303);
}

/** Mail apps' own one-click "Unsubscribe" button posts here. */
export async function POST(req: Request) {
  await stop(req);
  return new NextResponse(null, { status: 200 });
}
