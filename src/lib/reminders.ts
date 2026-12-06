import type { Reminder } from "./db";

/**
 * When each app's file usually lands, in days after asking. The first email goes out when it most
 * likely has; the later ones catch the slow cases. Nothing more after that.
 */
const PLAN: Record<string, number[]> = {
  "apple:full": [3, 7],
  "spotify:account": [4, 10],
  "spotify:extended": [10, 30],
  "youtube:takeout": [1],
};
const DEFAULT_PLAN = [3, 7];
const DAY = 86_400_000;

/** Send times: the planned days after asking, each at 10am where the person lives. */
export function reminderPlan(app: string, method: string, from = Date.now(), tzOffsetMinutes = 0): number[] {
  // getTimezoneOffset() is UTC minus local, so 10:00 local is 10:00 + offset in UTC
  const offset = Math.max(-840, Math.min(720, Math.round(tzOffsetMinutes) || 0));
  return (PLAN[`${app}:${method}`] ?? DEFAULT_PLAN).map((days) => {
    const d = new Date(from + days * DAY);
    d.setUTCHours(0, 10 * 60 + offset, 0, 0);
    return d.getTime();
  });
}

export const SITE_URL = (process.env.SITE_URL || "https://music-wrapped-2026-puce.vercel.app").replace(/\/$/, "");
const FROM = process.env.REMINDER_FROM || "Wrapped ’26 <hello@wrapped.gdr7.me>";

export const isEmail = (v: unknown): v is string =>
  typeof v === "string" && v.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

export function finishLink(r: Reminder): string {
  const q = new URLSearchParams({ app: r.app, r: r.id, k: r.token });
  if (r.slug && r.ownerToken) {
    q.set("finish", r.slug);
    q.set("o", r.ownerToken);
  }
  return `${SITE_URL}/start?${q}`;
}

export const stopLink = (r: Reminder) => `${SITE_URL}/api/reminders/stop?${new URLSearchParams({ r: r.id, k: r.token })}`;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** A plain, phone-first email: one line of news, one button, one way out. */
function layout({ heading, body, button, href, footer }: { heading: string; body: string; button?: string; href?: string; footer: string }) {
  return `<!doctype html><html><body style="margin:0;background:#f3f1ea;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0d0d0f">
<div style="max-width:480px;margin:0 auto;padding:32px 20px">
<p style="margin:0 0 28px;font-weight:700;font-size:15px">wrapped ’26</p>
<h1 style="margin:0 0 12px;font-size:30px;line-height:1.1;letter-spacing:-0.02em">${heading}</h1>
<p style="margin:0 0 24px;font-size:16px;line-height:1.5;color:#3d3d42">${body}</p>
${button && href ? `<a href="${href}" style="display:inline-block;background:#0d0d0f;color:#d4ff3a;text-decoration:none;font-weight:600;font-size:16px;padding:14px 24px;border-radius:999px">${button}</a>` : ""}
<p style="margin:36px 0 0;font-size:13px;line-height:1.5;color:#8a8a90">${footer}</p>
</div></body></html>`;
}

export function reminderEmail(r: Reminder, nth: number) {
  const app = esc(r.appName);
  const last = nth >= r.sendAt.length - 1;
  const subject =
    nth === 0 ? `Your ${r.appName} file should be in your inbox` : `Still waiting on ${r.appName}?`;
  const heading = nth === 0 ? `Your ${app} file should be here.` : `${app} can be slow.`;
  const body =
    nth === 0
      ? `Look for an email from ${app} with a download link. Download the zip, then tap below and add it. Your Wrapped fills in with the whole year.`
      : `If the email from ${app} has arrived, download the zip and add it below. If not, it’s still on its way${last ? ". This is our last reminder" : ""}.`;
  const html = layout({
    heading,
    body,
    button: r.slug ? "Finish my Wrapped" : "Make my Wrapped",
    href: finishLink(r),
    footer: `You asked us to remind you. <a href="${stopLink(r)}" style="color:#8a8a90">Stop these emails</a>.`,
  });
  const text = `${heading}\n\n${body}\n\n${finishLink(r)}\n\nStop these emails: ${stopLink(r)}`;
  return { subject, html, text };
}

export function confirmEmail(r: Reminder, tzOffsetMinutes = 0) {
  // Their local date: shift by their offset, then read it as UTC
  const when = new Date(r.sendAt[0] - tzOffsetMinutes * 60_000).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const heading = `We’ll remind you on ${when}.`;
  const body = `That’s when your ${esc(r.appName)} file usually arrives. Keep an eye out for their email too.`;
  return {
    subject: `Got it. We’ll remind you on ${when}`,
    html: layout({ heading, body, footer: `Didn’t ask for this? <a href="${stopLink(r)}" style="color:#8a8a90">Stop these emails</a>.` }),
    text: `${heading}\n\n${body}\n\nStop these emails: ${stopLink(r)}`,
  };
}

/** For next year's list: a short "you're on it", with the way off it. */
export function listEmail(r: Reminder) {
  const heading = "You’re on the list for Wrapped ’27.";
  const body =
    r.app === "jiosaavn"
      ? "Keep scrobbling your JioSaavn plays to Last.fm, and your first full year will be waiting. We’ll email you once, when it opens."
      : "We’ll email you once, when it opens.";
  return {
    subject: "You’re on the list for Wrapped ’27",
    html: layout({ heading, body, footer: `Changed your mind? <a href="${stopLink(r)}" style="color:#8a8a90">Take me off the list</a>.` }),
    text: `${heading}\n\n${body}\n\nTake me off the list: ${stopLink(r)}`,
  };
}

export async function sendEmail(to: string, mail: { subject: string; html: string; text: string }, unsubscribe?: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.error("[reminders] RESEND_API_KEY is not set");
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: FROM,
      to: [to],
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      // Gmail and others show their own "Unsubscribe" button with this
      ...(unsubscribe
        ? { headers: { "List-Unsubscribe": `<${unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }
        : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) console.error("[reminders] send failed", res.status, (await res.text()).slice(0, 200));
  return res.ok;
}

/**
 * Sends every reminder that's due. Safe to run twice: each email is claimed before it's sent,
 * and a run that comes long after a missed one sends only the latest email, not a backlog.
 */
export async function sendDueReminders(now = Date.now()): Promise<{ sent: number; skipped: number }> {
  const { dueReminderIds, getReminder, saveReminder, claimReminder } = await import("./db");
  let sent = 0;
  let skipped = 0;
  for (const id of await dueReminderIds(now)) {
    const r = await getReminder(id);
    if (!r || r.doneAt || r.stoppedAt || !r.email || r.sent >= r.sendAt.length) {
      if (r) await saveReminder({ ...r, sent: r.sendAt.length });
      skipped++;
      continue;
    }
    // After an outage, jump to the newest email that's due instead of sending each one
    let nth = r.sent;
    while (nth + 1 < r.sendAt.length && r.sendAt[nth + 1] <= now) nth++;
    // Claimed per hour: a repeat delivery of this run is skipped, but a failed send can try again next hour
    if (!(await claimReminder(r.id, `${nth}:${Math.floor(now / 3_600_000)}`))) {
      skipped++;
      continue;
    }
    const ok = await sendEmail(r.email, reminderEmail(r, nth), stopLink(r));
    // A failed send is retried next hour; a sent one moves the reminder on
    if (ok) {
      await saveReminder({ ...r, sent: nth + 1 });
      sent++;
    }
  }
  return { sent, skipped };
}
