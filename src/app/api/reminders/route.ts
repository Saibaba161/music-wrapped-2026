import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { addToNextYear, isWrappedOwner, saveReminder, underLimit, type Reminder } from "@/lib/db";
import { confirmEmail, isEmail, listEmail, reminderPlan, sendEmail, stopLink } from "@/lib/reminders";
import { appById, type AppId } from "@/lib/apps";

/** "Email me when it's ready": saves the reminder and sends a short confirmation. */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      email?: string;
      app?: string;
      method?: string;
      slug?: string;
      ownerToken?: string;
      nextYear?: boolean;
      /** Just next year's list (JioSaavn: nothing to remind about yet) */
      onlyNextYear?: boolean;
      tzOffsetMinutes?: number;
    };
    if (!isEmail(body.email)) {
      return NextResponse.json({ error: "That email doesn’t look right." }, { status: 400 });
    }
    const email = body.email.trim();
    const app = appById((body.app ?? "") as AppId);
    if (!app) return NextResponse.json({ error: "Pick an app first." }, { status: 400 });

    // Stops the form being used to fill a stranger's inbox
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
    if (!(await underLimit(`email:${email.toLowerCase()}`, 3, 86_400)) || !(await underLimit(`ip:${ip}`, 10, 86_400))) {
      return NextResponse.json({ error: "That’s a lot of reminders. Try again tomorrow." }, { status: 429 });
    }

    // Only the person who made the Wrapped gets a link that can finish it
    const owns = body.slug ? await isWrappedOwner(body.slug, body.ownerToken) : false;
    const method = String(body.method ?? "").slice(0, 40);
    const tz = Number(body.tzOffsetMinutes) || 0;
    const reminder: Reminder = {
      id: nanoid(12),
      token: nanoid(24),
      email,
      app: app.id,
      appName: app.name,
      method,
      slug: owns ? body.slug : undefined,
      ownerToken: owns ? body.ownerToken : undefined,
      createdAt: Date.now(),
      sendAt: body.onlyNextYear ? [] : reminderPlan(app.id, method, Date.now(), tz),
      sent: 0,
      nextYear: Boolean(body.nextYear || body.onlyNextYear),
    };
    await saveReminder(reminder);
    if (reminder.nextYear) await addToNextYear(email);

    await sendEmail(email, body.onlyNextYear ? listEmail(reminder) : confirmEmail(reminder, tz), stopLink(reminder));
    return NextResponse.json({ ok: true, firstAt: reminder.sendAt[0] ?? null });
  } catch (err) {
    console.error("[reminders] create failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "We couldn’t save that. Try again in a moment." }, { status: 500 });
  }
}
