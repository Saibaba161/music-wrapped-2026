import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import type { SourceBundle } from "@/lib/types";
import { buildWrappedReport } from "@/lib/analytics/engine";
import { enrichWrappedReport } from "@/lib/enrichment/artwork";
import {
  generateDemoSourceBundles,
  generateFriendDemoSourceBundles,
} from "@/lib/demo/sampleData";
import { gunzipSync, gzipSync } from "node:zlib";
import {
  getReminder,
  getWrappedReport,
  isWrappedOwner,
  keepSources,
  keptSources,
  reminderIdsFor,
  saveReminder,
  saveWrappedReport,
  setWrappedOwner,
} from "@/lib/db";
import { readPackedJson } from "@/lib/packedJson.server";

export async function POST(req: Request) {
  try {
    const body = await readPackedJson<{
      bundles?: SourceBundle[];
      demo?: boolean;
      demoProfile?: "alex" | "maya";
      displayName?: string;
      year?: number;
      publish?: boolean;
      timezoneOffsetMinutes?: number;
      /** Finish an existing Wrapped in place, keeping its link */
      finish?: { slug: string; ownerToken: string };
      /** The reminder email this came from, so its later emails stop */
      reminder?: { id: string; token: string };
    }>(req);

    const year = body.year ?? 2026;
    const isMaya = body.demo && body.demoProfile === "maya";

    let bundles = body.demo
      ? isMaya
        ? generateFriendDemoSourceBundles(year)
        : generateDemoSourceBundles(year)
      : body.bundles ?? [];

    // Finishing: add back what the first build came from (sign-in, usernames), under the same link
    let finishing: { slug: string; displayName?: string } | undefined;
    if (body.finish?.slug && !body.demo) {
      if (!(await isWrappedOwner(body.finish.slug, body.finish.ownerToken))) {
        return NextResponse.json({ error: "This link can’t change that Wrapped. Make a new one instead." }, { status: 403 });
      }
      const old = await getWrappedReport(body.finish.slug);
      finishing = { slug: body.finish.slug, displayName: old?.report.displayName };
      bundles = mergeKept(await readKept(body.finish.slug), bundles);
    }

    if (bundles.length === 0) {
      return NextResponse.json(
        { error: "Please connect a platform or drop at least one music export file." },
        { status: 400 }
      );
    }

    const displayName =
      body.displayName?.trim() ||
      finishing?.displayName ||
      (body.demo ? (isMaya ? "Maya Lin" : "Alex Mercer") : "Your 2026");

    const rawReport = buildWrappedReport(bundles, {
      displayName,
      year,
      timezoneOffsetMinutes: body.demo ? 0 : body.timezoneOffsetMinutes ?? 0,
    });
    const enrichedReport = await enrichWrappedReport(rawReport);

    let slug: string | undefined;
    let ownerToken: string | undefined;
    if (body.publish !== false) {
      slug = body.demo ? (isMaya ? "maya-2026" : "demo-2026") : finishing?.slug ?? nanoid(8).toLowerCase();
      await saveWrappedReport(slug, enrichedReport);
      enrichedReport.slug = slug;
      if (!body.demo) {
        if (finishing) ownerToken = body.finish!.ownerToken;
        else {
          ownerToken = nanoid(24);
          await setWrappedOwner(slug, ownerToken);
        }
        const kept = bundles.filter((b) => KEEP.has(b.ingestionMethod));
        if (kept.length) await keepSources(slug, gzipSync(JSON.stringify(kept)).toString("base64"));
        await finishReminders(slug, body.reminder);
      }
    } else if (body.reminder) {
      await finishReminders(undefined, body.reminder);
    }

    return NextResponse.json({
      slug,
      ownerToken,
      report: enrichedReport,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate Wrapped report.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** Sources our own server fetched (sign-in, usernames). Files people add are never kept. */
const KEEP = new Set<SourceBundle["ingestionMethod"]>(["musickit", "lastfm", "listenbrainz", "spotify_oauth"]);

async function readKept(slug: string): Promise<SourceBundle[]> {
  const packed = await keptSources(slug);
  if (!packed) return [];
  try {
    return JSON.parse(gunzipSync(Buffer.from(packed, "base64")).toString("utf8")) as SourceBundle[];
  } catch {
    return [];
  }
}

/** New sources win; a full history file replaces Apple's sign-in rankings for the same app. */
function mergeKept(kept: SourceBundle[], incoming: SourceBundle[]): SourceBundle[] {
  const fileFor = new Set(incoming.filter((b) => !KEEP.has(b.ingestionMethod)).map((b) => b.platform));
  const stay = kept.filter(
    (k) =>
      !incoming.some((b) => b.platform === k.platform && b.ingestionMethod === k.ingestionMethod) &&
      !(k.ingestionMethod === "musickit" && fileFor.has(k.platform))
  );
  return [...stay, ...incoming];
}

/** Their file is in: no more "is it here yet?" emails for this Wrapped, or for the email they came from. */
async function finishReminders(slug: string | undefined, from?: { id: string; token: string }) {
  const ids = new Set(slug ? await reminderIdsFor(slug) : []);
  if (from?.id) {
    const r = await getReminder(from.id);
    if (r && r.token === from.token) ids.add(r.id);
  }
  for (const id of ids) {
    const r = await getReminder(id);
    if (r && !r.doneAt) await saveReminder({ ...r, doneAt: Date.now() });
  }
}
