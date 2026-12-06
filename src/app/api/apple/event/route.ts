/** One log line per Apple sign-in step, so a stuck sign-in shows where it stopped. Nothing is stored. */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { step?: unknown; ms?: unknown };
    const step = String(body.step ?? "").slice(0, 80).replace(/[^\w:.,’' -]/g, "");
    const ms = Number.isFinite(body.ms) ? Math.round(Number(body.ms)) : undefined;
    const ua = req.headers.get("user-agent") ?? "";
    const browser =
      /Instagram|FBAN|FBAV|WhatsApp|Snapchat|Line\//.exec(ua)?.[0] ??
      /SamsungBrowser|EdgA|Edg|OPR|Firefox|CriOS|FxiOS|Chrome|Safari/.exec(ua)?.[0] ??
      "other";
    const os = /Android|iPhone|iPad|Mac OS X|Windows/.exec(ua)?.[0] ?? "other";
    console.info(`[apple] ${step}${ms === undefined ? "" : ` after ${ms}ms`} · ${browser} on ${os}`);
  } catch {
    // ignore junk
  }
  return new Response(null, { status: 204 });
}
