import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getReminder, isWrappedOwner, saveReminder, setWrappedOwner, type Reminder } from "../db";
import { finishLink, isEmail, reminderEmail, reminderPlan, sendDueReminders } from "../reminders";
import { POST as createReminder } from "../../app/api/reminders/route";
import { GET as stopReminder } from "../../app/api/reminders/stop/route";
import { POST as publish } from "../../app/api/wrapped/publish/route";
import { POST as generate } from "../../app/api/wrapped/generate/route";
import { getWrappedReport } from "../db";
import type { SourceBundle } from "../types";

const DAY = 86_400_000;
let sends: { to: string[]; subject: string }[] = [];

beforeEach(() => {
  sends = [];
  process.env.RESEND_API_KEY = "test";
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("api.resend.com")) {
        sends.push(JSON.parse(String(init?.body)));
        return new Response(JSON.stringify({ id: "x" }), { status: 200 });
      }
      // Cover-art lookups: nothing found, fine for these tests
      return new Response(JSON.stringify({ results: [], data: [] }), { status: 200 });
    })
  );
});
afterEach(() => vi.unstubAllGlobals());

const json = (body: unknown) =>
  new Request("http://localhost/api/reminders", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": `ip-${Math.random()}` } });

function reminder(over: Partial<Reminder> = {}): Reminder {
  return {
    id: `r${Math.random().toString(36).slice(2)}`,
    token: "tok",
    email: "a@b.co",
    app: "apple",
    appName: "Apple Music",
    method: "full",
    createdAt: 0,
    sendAt: [1000, 2000],
    sent: 0,
    nextYear: false,
    ...over,
  };
}

describe("reminder timing", () => {
  it("Apple gets day 3 and day 7, each at 10am where the person lives", () => {
    const from = Date.UTC(2026, 11, 6, 15, 0); // 8:30pm in India
    const [first, second] = reminderPlan("apple", "full", from, -330);
    expect(new Date(first).toISOString()).toBe("2026-12-09T04:30:00.000Z"); // 10:00 IST
    expect(second - first).toBe(4 * DAY);
  });

  it("each app has its own pace", () => {
    expect(reminderPlan("youtube", "takeout", 0)).toHaveLength(1);
    expect(reminderPlan("spotify", "extended", 0)).toHaveLength(2);
    expect(reminderPlan("other", "csv", 0)).toHaveLength(2);
  });

  it("checks emails loosely but refuses junk", () => {
    expect(isEmail("someone@gmail.com")).toBe(true);
    expect(isEmail("nope")).toBe(false);
    expect(isEmail("a@b")).toBe(false);
  });
});

describe("sending", () => {
  it("sends what's due once, even if the job runs twice", async () => {
    const r = reminder({ sendAt: [Date.now() - 1000, Date.now() + 5 * DAY] });
    await saveReminder(r);
    await sendDueReminders();
    await sendDueReminders();
    expect(sends.filter((m) => m.to[0] === "a@b.co")).toHaveLength(1);
    expect((await getReminder(r.id))?.sent).toBe(1);
  });

  it("after a long gap sends only the newest email, not a backlog", async () => {
    const r = reminder({ email: "late@b.co", sendAt: [Date.now() - 5 * DAY, Date.now() - DAY] });
    await saveReminder(r);
    await sendDueReminders();
    expect(sends.filter((m) => m.to[0] === "late@b.co")).toHaveLength(1);
    expect((await getReminder(r.id))?.sent).toBe(2);
  });

  it("stays quiet once they've added their file or said stop", async () => {
    await saveReminder(reminder({ email: "done@b.co", sendAt: [Date.now() - 1000], doneAt: Date.now() }));
    await saveReminder(reminder({ email: "stop@b.co", sendAt: [Date.now() - 1000], stoppedAt: Date.now() }));
    await sendDueReminders();
    expect(sends.filter((m) => /done@|stop@/.test(m.to[0]))).toHaveLength(0);
  });

  it("the email's button finishes the same Wrapped", () => {
    const r = reminder({ slug: "abc12345", ownerToken: "owner-secret" });
    expect(finishLink(r)).toContain("finish=abc12345");
    expect(reminderEmail(r, 0).html).toContain("Finish my Wrapped");
    expect(reminderEmail(r, 1).subject).toMatch(/Still waiting/);
  });
});

describe("the form and the stop link", () => {
  it("saves a reminder and confirms by email", async () => {
    const res = await createReminder(json({ email: "new@b.co", app: "apple", method: "full", tzOffsetMinutes: -330 }));
    expect(res.status).toBe(200);
    expect(sends.at(-1)?.subject).toMatch(/We’ll remind you on/);
  });

  it("won't fill a stranger's inbox", async () => {
    let last = 200;
    for (let i = 0; i < 5; i++) last = (await createReminder(json({ email: "victim@b.co", app: "apple", method: "full" }))).status;
    expect(last).toBe(429);
  });

  it("only links to a Wrapped for the person who made it", async () => {
    await setWrappedOwner("mine1234", "right");
    await createReminder(json({ email: "x1@b.co", app: "apple", method: "full", slug: "mine1234", ownerToken: "wrong" }));
    expect(sends.at(-1)?.to[0]).toBe("x1@b.co");
    expect(await isWrappedOwner("mine1234", "wrong")).toBe(false);
    expect(await isWrappedOwner("mine1234", "right")).toBe(true);
  });

  it("stop forgets the address", async () => {
    const r = reminder({ email: "bye@b.co", sendAt: [Date.now() + DAY] });
    await saveReminder(r);
    const res = await stopReminder(new Request(`http://localhost/api/reminders/stop?r=${r.id}&k=tok`));
    expect(res.status).toBe(303);
    const after = await getReminder(r.id);
    expect(after?.stoppedAt).toBeTruthy();
    expect(after?.email).toBe("");
  });
});

describe("links stay with their maker", () => {
  it("a taken link can't be overwritten without its owner token", async () => {
    const report = { headline: { totalMinutes: 1 }, displayName: "A" };
    const first = await publish(new Request("http://x", { method: "POST", body: JSON.stringify({ report, customSlug: "taken-one" }) }));
    const { ownerToken } = (await first.json()) as { ownerToken: string };
    const thief = await publish(new Request("http://x", { method: "POST", body: JSON.stringify({ report, customSlug: "taken-one" }) }));
    expect(thief.status).toBe(409);
    const again = await publish(
      new Request("http://x", { method: "POST", body: JSON.stringify({ report, customSlug: "taken-one", ownerToken }) })
    );
    expect(again.status).toBe(200);
  });
});

describe("finishing a Wrapped later", () => {
  const signIn: SourceBundle = {
    id: "mk",
    platform: "apple_music",
    label: "Apple Music sign-in",
    ingestionMethod: "musickit",
    events: [],
    rawCount: 0,
    warnings: [],
    summary: {
      platform: "apple_music",
      year: 2026,
      topSongs: [{ rank: 1, name: "Hukum", artist: "Anirudh Ravichander", platform: "apple_music" }],
      topArtists: [{ rank: 1, name: "Anirudh Ravichander", platform: "apple_music" }],
      topAlbums: [],
    },
  };
  const file: SourceBundle = {
    id: "zip",
    platform: "apple_music",
    label: "Apple Music",
    ingestionMethod: "apple_privacy_csv",
    rawCount: 40,
    warnings: [],
    events: Array.from({ length: 40 }, (_, i) => ({
      platform: "apple_music" as const,
      track: i % 2 ? "Kesariya" : "Hukum",
      artist: i % 2 ? "Arijit Singh" : "Anirudh Ravichander",
      playedAt: new Date(Date.UTC(2026, i % 12, 1 + (i % 27), 12)).toISOString(),
      msPlayed: 200_000,
    })),
  };
  const post = (body: unknown) => generate(new Request("http://x", { method: "POST", body: JSON.stringify(body) }));

  it("keeps the link, the name, and swaps sign-in rankings for the full history", async () => {
    const made = (await (await post({ bundles: [signIn], displayName: "Athirath" })).json()) as { slug: string; ownerToken: string };
    expect(made.ownerToken).toBeTruthy();
    const r = reminder({ email: "fin@b.co", slug: made.slug, ownerToken: made.ownerToken, sendAt: [Date.now() + DAY] });
    await saveReminder(r);

    const res = await post({ bundles: [file], finish: { slug: made.slug, ownerToken: made.ownerToken }, reminder: { id: r.id, token: r.token } });
    const done = (await res.json()) as { slug: string };
    expect(done.slug).toBe(made.slug);
    const saved = await getWrappedReport(made.slug);
    expect(saved?.report.displayName).toBe("Athirath");
    expect(saved?.report.dataGranularity).toBe("granular");
    expect(saved?.report.headline.totalMinutes).toBeGreaterThan(100);
    // No more "is it here yet?" emails
    expect((await getReminder(r.id))?.doneAt).toBeTruthy();
  });

  it("someone else can't finish it", async () => {
    const made = (await (await post({ bundles: [signIn] })).json()) as { slug: string };
    const res = await post({ bundles: [file], finish: { slug: made.slug, ownerToken: "guess" } });
    expect(res.status).toBe(403);
  });
});

describe("next year's list", () => {
  it("JioSaavn people join the list with one email and a way off it", async () => {
    const res = await createReminder(json({ email: "saavn@b.co", app: "jiosaavn", method: "scrobble", onlyNextYear: true }));
    expect(res.status).toBe(200);
    const mail = sends.at(-1)!;
    expect(mail.subject).toMatch(/on the list for Wrapped ’27/);
    expect(JSON.stringify(mail)).toMatch(/Take me off the list/);
    // Nothing scheduled: the job never emails them about a file
    sends = [];
    await sendDueReminders(Date.now() + 400 * DAY);
    expect(sends.filter((m) => m.to[0] === "saavn@b.co")).toHaveLength(0);
  });
});
