"use client";

import { AppIcon, PLATFORM_NAMES } from "@/components/AppIcon";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Check, FileUp, Loader2, Plus, X } from "lucide-react";
import type { ConnectorStatus, MusicPlatform, SourceBundle, WrappedReport } from "@/lib/types";
import { parseUploadedFiles } from "@/lib/parsers";
import { packJson } from "@/lib/packedJson";
import { saveReportLocally } from "@/lib/shareCodec";
import { ReminderForm } from "@/components/ReminderForm";
import { saveOwnerToken } from "@/lib/owner";
import { APPS, appById, type AppId } from "@/lib/apps";
import { isTouchDevice, type Device } from "@/lib/device";
import { InAppSignInSheet, useInAppBrowser } from "@/components/InAppNotice";
import { Logo } from "@/components/site/Site";
import { fmt, shortDate } from "@/lib/format";

declare global {
  interface Window {
    MusicKit?: {
      configure: (opts: {
        developerToken: string;
        app: { name: string; build: string };
      }) => Promise<{ authorize: () => Promise<string> }> | { authorize: () => Promise<string> };
      getInstance: () => { authorize: () => Promise<string> };
    };
  }
}

type MusicKitInstance = { authorize: () => Promise<string> };

/** Rejects if `p` hasn't settled in `ms`. */
function within<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(message)), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e))
    );
  });
}

function loadMusicKitScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.MusicKit) return resolve();
    const script = document.createElement("script");
    script.src = "https://js-cdn.music.apple.com/musickit/v3/musickit.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Couldn’t load Apple Music sign-in. Check your connection and try again."));
    document.head.appendChild(script);
  });
}

/**
 * Gets Apple's sign-in ready before the tap. Phones only open a pop-up straight from a tap, so if
 * the token and script load after it, Apple's window is quietly blocked and sign-in waits forever.
 */
let musicKitReady: Promise<MusicKitInstance> | null = null;
let musicKitInstance: MusicKitInstance | null = null;
function prepareMusicKit(): Promise<MusicKitInstance> {
  musicKitReady ??= (async () => {
    const tokenRes = await within(fetch("/api/apple/token"), 15_000, "Apple Music sign-in is slow to start. Try again.");
    const tokenData = (await tokenRes.json()) as { developerToken?: string };
    if (!tokenRes.ok || !tokenData.developerToken) throw new Error("Apple Music sign-in isn’t available right now.");
    await within(loadMusicKitScript(), 20_000, "Couldn’t load Apple Music sign-in. Check your connection and try again.");
    if (!window.MusicKit) throw new Error("Apple Music sign-in didn’t start.");
    const mk = await within(
      Promise.resolve(
        window.MusicKit.configure({ developerToken: tokenData.developerToken, app: { name: "Wrapped 26", build: "2026.2.0" } })
      ),
      15_000,
      "Apple Music sign-in didn’t start. Try again."
    );
    musicKitInstance = mk;
    return mk;
  })().catch((err) => {
    musicKitReady = null; // let the next tap start over
    throw err;
  });
  return musicKitReady;
}

/** A line in the server log for each sign-in step, so a stuck sign-in shows where it stopped. Never the token. */
function logAppleStep(step: string, ms?: number) {
  try {
    const body = JSON.stringify({ step, ms: ms === undefined ? undefined : Math.round(ms) });
    if (!navigator.sendBeacon?.("/api/apple/event", new Blob([body], { type: "application/json" }))) {
      void fetch("/api/apple/event", { method: "POST", body, keepalive: true }).catch(() => {});
    }
  } catch {
    // logging is best effort
  }
}

const PLATFORM_TO_APP: Partial<Record<MusicPlatform, AppId>> = {
  apple_music: "apple",
  youtube_music: "youtube",
  spotify: "spotify",
  lastfm: "lastfm",
  listenbrainz: "lastfm",
};
const appForBundle = (b: SourceBundle): AppId => PLATFORM_TO_APP[b.platform] ?? "other";

/* ---------------------------- Guide content ---------------------------- */

type Step = { title: ReactNode; body?: ReactNode; action?: { label: string; href: string } };

interface Method {
  id: string;
  label: string;
  wait: string;
  gives: string;
  /** "start": nothing to add yet, only a way to start counting */
  kind: "file" | "username" | "signin" | "start";
  file?: string;
  slow?: boolean;
  steps: Step[];
  note?: ReactNode;
  disabled?: string;
  /** The one we point people to first */
  best?: boolean;
  /** Offer "tell me when next year's opens" instead of a reminder */
  nextYear?: boolean;
}

function Keys({ items }: { items: string[] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1 align-middle">
      {items.map((k, i) => (
        <span key={k} className="inline-flex items-center gap-1">
          {i > 0 && <span className="text-ink/35">›</span>}
          <kbd className="rounded-md border border-ink/15 bg-white px-2 py-0.5 font-sans text-[13px] font-medium shadow-[0_1px_0_rgba(13,13,15,0.12)]">
            {k}
          </kbd>
        </span>
      ))}
    </span>
  );
}

/** The line under each app on the picker, for the device you're on. */
function appTagline(app: AppId, fallback: string, status: ConnectorStatus | null, device: Device): string {
  if (app !== "apple") return fallback;
  if (status?.appleMusicKit.configured) return "Instant with sign-in";
  return device === "mac" ? "10 seconds on a Mac" : "Up to 7 days";
}

function methodsFor(app: AppId, status: ConnectorStatus | null, device: Device): Method[] {
  const touch = isTouchDevice(device);
  // Phones pick files instead of dropping them, and downloads land in Files / Downloads
  const putHere = touch ? "add it here" : "drop it here";
  const saved =
    device === "ios" ? "Safari saves it to Files › Downloads." : device === "android" ? "It saves to your Downloads." : undefined;
  switch (app) {
    case "apple": {
      const list: Method[] = [
        {
          id: "mac",
          label: "On a Mac",
          wait: "10 seconds",
          gives: "Top songs and artists, play counts",
          kind: "file",
          file: "Library.xml",
          steps: [
            { title: "Open the Music app on your Mac." },
            {
              title: (
                <>
                  In the menu bar, choose <Keys items={["File", "Library", "Export Library…"]} />
                </>
              ),
            },
            { title: "Save it anywhere, then drop it here.", body: "The file is called Library.xml." },
          ],
          note: "A library export has play counts but not the time of each play, so minutes are an estimate. For exact minutes and your listening hours, also ask Apple for your full history.",
        },
        {
          id: "full",
          label: "Full history",
          wait: "Up to 7 days",
          gives: "Every play, exact minutes, your hours",
          kind: "file",
          file: "the zip from Apple",
          slow: true,
          steps: [
            {
              title: "Go to privacy.apple.com and sign in.",
              body: "Works on iPhone, iPad or any computer.",
              action: { label: "Open privacy.apple.com", href: "https://privacy.apple.com/" },
            },
            { title: "Choose “Request a copy of your data”." },
            {
              title: "Tick “Apple Media Services information”, then Continue and Complete request.",
              body: "Leave the file size at the default.",
            },
            {
              title: `When Apple emails you, download the zip and ${putHere}.`,
              body: `No need to unzip it. Apple says it can take up to 7 days.${saved ? ` ${saved}` : ""}`,
            },
          ],
        },
      ];
      // Library export needs the Music app on a Mac
      if (device !== "mac") list.splice(list.findIndex((m) => m.id === "mac"), 1);
      if (status?.appleMusicKit.configured) {
        list.unshift({
          best: true,
          id: "signin",
          label: "Sign in",
          wait: "Instant",
          gives: "Your Apple Music Replay top songs",
          kind: "signin",
          steps: [
            { title: "Sign in with your Apple Account.", body: "We only ask for your listening history." },
          ],
          note: "Signing in gives your top songs, artists and albums, but not minutes or times. Add a file too for the full picture.",
        });
      }
      if (!list.some((m) => m.best)) list.find((m) => m.id === "full")!.best = true;
      return list;
    }
    case "youtube":
      return [
        {
          id: "takeout",
          label: "Google Takeout",
          wait: "About 10 minutes",
          gives: "Every play with a time stamp",
          kind: "file",
          file: "the Takeout zip",
          slow: true,
          steps: [
            {
              title: "Open Google Takeout. We’ve already picked YouTube for you.",
              action: {
                label: "Open Google Takeout",
                href: "https://takeout.google.com/settings/takeout/custom/youtube",
              },
            },
            {
              title: (
                <>
                  Click <Keys items={["All YouTube data included"]} />, untick everything, then tick only{" "}
                  <b>history</b>.
                </>
              ),
            },
            { title: "Click Next step, then Create export." },
            {
              title: `When Google emails you, download the zip and ${putHere}.`,
              body: `Usually within a few minutes. We only count YouTube Music plays, not videos.${saved ? ` ${saved}` : ""}`,
            },
          ],
        },
      ];
    case "spotify":
      return [
        {
          id: "account",
          best: true,
          label: "Account data",
          wait: "About 5 days",
          gives: "Your last 12 months of plays",
          kind: "file",
          file: "my_spotify_data.zip",
          slow: true,
          steps: [
            {
              title: "Open your Spotify privacy settings and sign in.",
              action: { label: "Open Spotify privacy", href: "https://www.spotify.com/account/privacy/" },
            },
            {
              title: "Under “Download your data”, tick Account data, then Request data.",
              body: "Not Technical log information: that one has no song names.",
            },
            { title: "Confirm the request from the email Spotify sends you." },
            {
              title: `When your data is ready, download the zip and ${putHere}.`,
              body: `Spotify says up to 5 days. No need to unzip it.${saved ? ` ${saved}` : ""}`,
            },
          ],
        },
        {
          id: "extended",
          label: "Extended history",
          wait: "Up to 30 days",
          gives: "Every play since you joined, skips too",
          kind: "file",
          file: "my_spotify_data.zip",
          slow: true,
          steps: [
            {
              title: "Open your Spotify privacy settings and sign in.",
              action: { label: "Open Spotify privacy", href: "https://www.spotify.com/account/privacy/" },
            },
            { title: "Tick Extended streaming history, then Request data." },
            { title: "Confirm the request from the email Spotify sends you." },
            { title: `When your data is ready, download the zip and ${putHere}.` },
          ],
        },
      ];
    case "lastfm": {
      const list: Method[] = [
        {
          id: "lastfm-file",
          best: true,
          label: "Last.fm",
          wait: "About a minute",
          gives: "Every scrobble, from any app",
          kind: "file",
          file: "the .csv file",
          steps: [
            {
              title: "Open the free Last.fm exporter.",
              body: "It reads your public scrobbles straight from Last.fm. No password, no sign-in.",
              action: { label: "Open Last.fm exporter", href: "https://lastfm.ghan.nl/export/" },
            },
            {
              title: (
                <>
                  Type your Last.fm username. Leave it on <Keys items={["Scrobbles"]} /> and <Keys items={["CSV"]} />.
                </>
              ),
            },
            {
              title: touch ? "Tap Export and wait for the download." : "Click Export and wait for the download.",
              body: "About a minute for most people. Big libraries take a little longer. Keep the tab open.",
            },
            { title: touch ? "Add the .csv file here." : "Drop the .csv file here.", body: saved },
          ],
          note: "If the exporter can’t find you, check that “Hide recent listening information” is off in your Last.fm privacy settings.",
        },
        {
          id: "listenbrainz",
          label: "ListenBrainz",
          wait: "Instant",
          gives: "Every listen, from any app",
          kind: "username",
          steps: [],
        },
      ];
      if (status?.lastfm.configured) {
        list.unshift({
          id: "lastfm",
          label: "Last.fm username",
          wait: "Instant",
          gives: "Every scrobble, from any app",
          kind: "username",
          steps: [],
        });
      }
      return list;
    }
    case "jiosaavn": {
      // JioSaavn has no history export; scrobbling to Last.fm counts every play from today
      const how: Step =
        device === "android"
          ? {
              title: "Install Pano Scrobbler and sign in with your Last.fm account.",
              body: "It’s free. Allow it to see what’s playing, and it picks up JioSaavn by itself.",
              action: { label: "Get Pano Scrobbler", href: "https://play.google.com/store/apps/details?id=com.arn.scrobble" },
            }
          : device === "ios"
            ? {
                title: "On iPhone, listen on jiosaavn.com in a browser with Web Scrobbler.",
                body: "iPhones don’t let other apps see what JioSaavn is playing. On an Android phone, Pano Scrobbler does it for the app too.",
                action: { label: "Get Web Scrobbler", href: "https://web-scrobbler.com/" },
              }
            : {
                title: "Add Web Scrobbler to your browser and sign in with Last.fm.",
                body: "It counts what you play on jiosaavn.com. On an Android phone, Pano Scrobbler does the same for the app.",
                action: { label: "Get Web Scrobbler", href: "https://web-scrobbler.com/" },
              };
      return [
        {
          id: "scrobble",
          best: true,
          label: "Count from today",
          wait: "From today",
          gives: "JioSaavn doesn’t share your listening history, so we can’t see your past plays. Start counting now",
          kind: "start",
          nextYear: true,
          steps: [
            {
              title: "Make a free Last.fm account.",
              action: { label: "Open Last.fm", href: "https://www.last.fm/join" },
            },
            how,
            { title: "Keep listening on JioSaavn.", body: "Every play from today counts. Add your Last.fm here any time to see it." },
          ],
          note: "Got a file of your plays from JioSaavn? Add it under Something else.",
        },
      ];
    }
    default:
      return [
        {
          id: "csv",
          label: "Any export",
          wait: "Varies",
          gives: "Tidal, Deezer, SoundCloud, music folders",
          kind: "file",
          file: "a CSV or zip",
          steps: [
            {
              title: "Ask your app for a copy of your data.",
              body: "Tidal, Deezer and SoundCloud all have a privacy or account page for this. Music players like Plex can export a play history.",
            },
            {
              title: touch ? "Add the file here." : "Drop the file here.",
              body: "Any CSV works if it has a column for the song, the artist and when it was played.",
            },
          ],
        },
      ];
  }
}

/* ------------------------------ Pieces ------------------------------ */

function AppDot({ id, size = 10 }: { id: AppId; size?: number }) {
  // Real app icons read better a bit larger than the old dots
  return <AppIcon app={id} size={Math.round(size * 1.9)} />;
}

/** Which way a source came in, so two Apple Music sources don't look the same. */
const SOURCE_NAME: Partial<Record<SourceBundle["ingestionMethod"], string>> = {
  musickit: "Signed in",
  apple_library_xml: "Mac library",
  apple_privacy_csv: "Full history",
  apple_daily_csv: "Full history",
  yt_takeout: "Google Takeout",
  spotify_export: "Account data",
  spotify_oauth: "Signed in",
  listenbrainz: "ListenBrainz",
  lastfm: "Scrobbles",
  generic_csv: "CSV file",
};

function SourceTitle({ bundle, className = "" }: { bundle: SourceBundle; className?: string }) {
  const how = bundle.platform === "lastfm" && bundle.ingestionMethod === "generic_csv" ? "Scrobbles" : SOURCE_NAME[bundle.ingestionMethod];
  return (
    <span className={className}>
      {appById(appForBundle(bundle))?.name}
      {how && <span className="font-normal opacity-55"> · {how}</span>}
    </span>
  );
}

function BundleSummary({ bundle }: { bundle: SourceBundle }) {
  const plays = bundle.events.reduce((s, e) => s + Math.max(1, e.playCount ?? 1), 0);
  if (bundle.ingestionMethod === "musickit") {
    const top = bundle.summary?.topSongs.length ?? 0;
    return (
      <span className="text-[13px] text-ink/60">
        {top > 0 ? `Replay top ${top} songs` : "Your heavy rotation"}
        {plays > 0 ? ` · ${fmt(plays)} recent plays` : ""}
      </span>
    );
  }
  return (
    <span className="text-[13px] text-ink/60">
      {fmt(plays)} plays
      {bundle.dateRange ? ` · ${shortDate(bundle.dateRange.start)} – ${shortDate(bundle.dateRange.end)}` : ""}
    </span>
  );
}

/** The wait while the cards are made: your own songs scrolling past, your play count climbing. */
function Building({ bundles, plays }: { bundles: SourceBundle[]; plays: number }) {
  const reduce = useReducedMotion();

  const { songs, songCount, artistCount, platforms } = useMemo(() => {
    const bySong = new Map<string, { title: string; artist: string; n: number }>();
    const artists = new Set<string>();
    const seen = new Set<MusicPlatform>();
    for (const b of bundles) {
      seen.add(b.platform);
      for (const e of b.events) {
        if (!e.track) continue;
        const key = `${e.track.toLowerCase()}::${e.artist.toLowerCase()}`;
        const hit = bySong.get(key);
        const n = Math.max(1, e.playCount ?? 1);
        if (hit) hit.n += n;
        else bySong.set(key, { title: e.track, artist: e.artist, n });
        if (e.artist) artists.add(e.artist.toLowerCase());
      }
    }
    const top = [...bySong.values()].sort((x, y) => y.n - x.n).slice(0, 36);
    return { songs: top, songCount: bySong.size, artistCount: artists.size, platforms: [...seen] };
  }, [bundles]);

  const appNames = platforms.map((p) => PLATFORM_NAMES[p]);
  const steps = [
    `Reading ${fmt(plays)} plays`,
    appNames.length > 1 ? `Merging ${appNames.slice(0, -1).join(", ")} and ${appNames.at(-1)}` : `Sorting your ${appNames[0] ?? "music"}`,
    `Ranking ${fmt(songCount)} ${songCount === 1 ? "song" : "songs"} and ${fmt(artistCount)} ${
      artistCount === 1 ? "artist" : "artists"
    }`,
    "Finding every cover",
    "Drawing your cards",
  ];

  // Step through; the last one holds until the page moves on
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((x) => Math.min(x + 1, steps.length - 1)), 1100);
    return () => clearInterval(t);
  }, [steps.length]);

  // Play count climbs from zero
  const [shown, setShown] = useState(reduce ? plays : 0);
  useEffect(() => {
    if (reduce) return setShown(plays);
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 1800);
      setShown(plays * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [plays, reduce]);

  // Rows of your songs, drifting in opposite directions behind everything
  const rows = [0, 1, 2, 3, 4].map((r) => {
    const own = songs.filter((_, i) => i % 5 === r);
    const row = own.length ? own : songs;
    const filled = [...row];
    while (filled.length && filled.length < 8) filled.push(...row);
    return r ? filled.slice(r).concat(filled.slice(0, r)) : filled;
  });

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-ink px-6 text-paper"
      role="status"
      aria-live="polite"
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 flex flex-col justify-around py-[4vh] opacity-[0.16]">
        {rows.map((row, r) =>
          row.length ? (
            <div key={r} className="flex whitespace-nowrap">
              <div
                className="marquee flex shrink-0 gap-10 pr-10"
                style={{ animationDuration: `${34 + r * 7}s`, animationDirection: r % 2 ? "reverse" : "normal" }}
              >
                {[...row, ...row].map((s, i) => (
                  <span key={i} className="display text-[clamp(40px,8vw,110px)] leading-none">
                    {s.title}
                    <span className="text-lime"> · </span>
                  </span>
                ))}
              </div>
            </div>
          ) : null
        )}
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(13,13,15,0.85)_15%,transparent_60%)]" />

      <div className="relative flex flex-col items-center">
        {/* Record and tonearm */}
        <div className="relative h-[150px] w-[170px]">
          <svg width="150" height="150" viewBox="0 0 132 132" className="spin-slow absolute left-0 top-0" aria-hidden>
            <circle cx="66" cy="66" r="64" fill="#1b1b1f" />
            {[58, 52, 46, 40, 34].map((r) => (
              <circle key={r} cx="66" cy="66" r={r} fill="none" stroke="#f5f3ee" strokeOpacity=".09" />
            ))}
            <path d="M66 6 A60 60 0 0 1 120 40" stroke="#f5f3ee" strokeOpacity=".3" strokeWidth="2" fill="none" />
            <path d="M12 92 A60 60 0 0 0 40 120" stroke="#f5f3ee" strokeOpacity=".18" strokeWidth="2" fill="none" />
            <circle cx="66" cy="66" r="21" fill="#d4ff3a" />
            <circle cx="66" cy="66" r="3" fill="#0d0d0f" />
          </svg>
          <motion.svg
            width="60"
            height="120"
            viewBox="0 0 60 120"
            className="absolute -top-2 right-0"
            style={{ transformOrigin: "46px 12px" }}
            initial={{ rotate: reduce ? 22 : -18 }}
            animate={{ rotate: 22 }}
            transition={{ delay: 0.3, duration: 0.9, ease: [0.3, 0.7, 0.2, 1] }}
            aria-hidden
          >
            <circle cx="46" cy="12" r="9" fill="#2a2a30" />
            <circle cx="46" cy="12" r="3.5" fill="#f5f3ee" fillOpacity=".5" />
            <path d="M46 12 L46 78 L30 100" stroke="#f5f3ee" strokeOpacity=".75" strokeWidth="3" strokeLinecap="round" fill="none" />
            <rect x="22" y="96" width="14" height="10" rx="2" transform="rotate(35 29 101)" fill="#f5f3ee" />
          </motion.svg>
        </div>

        <p className="display tnum mt-8 text-[64px] leading-none text-lime sm:text-[88px]">{fmt(shown)}</p>
        <p className="mt-2 flex items-center gap-2 text-[14px] text-paper/60">
          <span>plays from</span>
          <span className="flex items-center gap-1.5">
            {platforms.map((p) => (
              <AppIcon key={p} platform={p} size={18} />
            ))}
          </span>
          <span className="text-paper">{appNames.length > 2 ? `${appNames.length} apps` : appNames.join(" + ")}</span>
        </p>

        <ul className="mt-9 w-[min(320px,80vw)] space-y-2.5 text-[15px]">
          {steps.map((label, i) => {
            const done = i < step;
            const active = i === step;
            return (
              <motion.li
                key={i}
                initial={false}
                animate={{ opacity: done ? 0.45 : active ? 1 : 0.18 }}
                className="flex items-center gap-3"
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                    done ? "bg-lime text-ink" : active ? "border-2 border-lime/30 border-t-lime spin-fast" : "border border-paper/30"
                  }`}
                >
                  {done && <Check className="h-3 w-3" strokeWidth={3.5} />}
                </span>
                <span className={active ? "font-medium" : ""}>{label}</span>
              </motion.li>
            );
          })}
        </ul>
      </div>
    </motion.div>
  );
}

/* ------------------------------ Flow ------------------------------ */

const ease = [0.22, 1, 0.36, 1] as const;
const spring = { type: "spring", stiffness: 380, damping: 34, mass: 0.9 } as const;

/** Where a reminder email or a "finish" link brought someone back */
export interface FinishLink {
  slug?: string;
  ownerToken?: string;
  reminderId?: string;
  reminderToken?: string;
}

export function StartFlow({
  initialApp,
  status,
  device: serverDevice = "desktop",
  finish,
}: {
  initialApp?: AppId;
  status: ConnectorStatus;
  device?: Device;
  finish?: FinishLink;
}) {
  // iPads ask for desktop sites, so they look like a Mac to the server; a touch screen gives them away
  const [device, setDevice] = useState<Device>(serverDevice);
  useEffect(() => {
    if (serverDevice === "mac" && navigator.maxTouchPoints > 1) setDevice("ios");
  }, [serverDevice]);
  const touch = isTouchDevice(device);
  const inApp = useInAppBrowser();
  const [inAppAsk, setInAppAsk] = useState(false);
  const [triedAnyway, setTriedAnyway] = useState(false);
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const finishing = Boolean(finish?.slug && finish.ownerToken);

  // The email link carries the owner token; keep it so this browser can finish the Wrapped again
  useEffect(() => {
    if (finish?.slug && finish.ownerToken) saveOwnerToken(finish.slug, finish.ownerToken);
  }, [finish?.slug, finish?.ownerToken]);

  const [current, setCurrent] = useState<AppId | null>(initialApp ?? null);
  // Came from an app's tile: show just that app until they ask for the others
  const [showAll, setShowAll] = useState(!initialApp);
  const [scrollTo, setScrollTo] = useState<AppId | null>(null);
  const [methodByApp, setMethodByApp] = useState<Partial<Record<AppId, string>>>(
    // Back from a reminder: straight to the file, not the sign-in
    finish?.reminderId && initialApp === "apple" ? { apple: "full" } : {}
  );
  const [bundles, setBundles] = useState<SourceBundle[]>([]);
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<null | "files" | "apple" | "user" | "build">(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [appleStep, setAppleStep] = useState<"auth" | "sync">("auth");
  const [appleStuck, setAppleStuck] = useState(false);
  const appleAttempt = useRef(0);

  const methods = useMemo(
    // The recommended way leads and is picked by default
    () =>
      current
        ? [...methodsFor(current, status, device)].sort((a, b) => Number(Boolean(b.best)) - Number(Boolean(a.best)))
        : [],
    [current, status, device]
  );
  const method = current
    ? methods.find((m) => m.id === methodByApp[current] && !m.disabled) ?? methods.find((m) => !m.disabled) ?? methods[0]
    : undefined;
  const appInfo = current ? appById(current)! : undefined;

  const doneApps = useMemo(() => new Set(bundles.map(appForBundle)), [bundles]);
  const totalPlays = useMemo(
    () => bundles.reduce((s, b) => s + b.events.reduce((x, e) => x + Math.max(1, e.playCount ?? 1), 0), 0),
    [bundles]
  );
  const currentBundles = bundles.filter((b) => current && appForBundle(b) === current);
  // Sign-in alone gives Replay rankings, not plays, so count songs there instead
  const fileBundles = bundles.filter((b) => b.ingestionMethod !== "musickit");
  const replaySongs = Math.max(0, ...bundles.map((b) => (b.ingestionMethod === "musickit" ? b.summary?.topSongs.length ?? 0 : 0)));
  const readyStat = fileBundles.length
    ? `${fmt(fileBundles.reduce((s, b) => s + b.events.reduce((x, e) => x + Math.max(1, e.playCount ?? 1), 0), 0))} plays`
    : `${replaySongs} top songs`;

  useEffect(() => {
    setError(null);
  }, [current, method?.id]);

  // Get Apple's sign-in ready as soon as the button is on screen, so the tap opens it straight away
  useEffect(() => {
    if (method?.kind === "signin") prepareMusicKit().catch(() => {});
  }, [method?.kind]);

  const addBundles = useCallback((incoming: SourceBundle[]) => {
    setBundles((prev) => {
      const next = [...prev];
      for (const b of incoming) {
        const i = next.findIndex((x) => x.platform === b.platform && x.ingestionMethod === b.ingestionMethod);
        if (i >= 0) next[i] = b;
        else next.push(b);
      }
      return next;
    });
  }, []);

  const handleFiles = async (list: FileList | File[]) => {
    const files = Array.from(list);
    if (!files.length || !method) return;
    setError(null);
    setBusy("files");
    try {
      const loaded = await Promise.all(files.map(async (f) => ({ name: f.name, content: await f.arrayBuffer() })));
      const parsed = await parseUploadedFiles(loaded, 2026);
      if (!parsed.length) {
        setError(
          `We couldn’t find any 2026 listening in ${files.length > 1 ? "those files" : `“${files[0].name}”`}. Check it’s ${method.file ?? "the right file"} and try again.`
        );
      } else {
        addBundles(parsed);
        const landed = appForBundle(parsed[0]);
        if (landed !== current) setCurrent(landed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn’t read that file.");
    } finally {
      setBusy(null);
    }
  };

  const handleAppleSignIn = async (anyway = false) => {
    // Instagram, Facebook and the like block Apple's sign-in window, so point people to a real browser first
    if (inApp && !anyway && !triedAnyway) {
      setInAppAsk(true);
      return;
    }
    const attempt = ++appleAttempt.current;
    const live = () => appleAttempt.current === attempt;
    setError(null);
    setAppleStuck(false);
    setBusy("apple");
    setAppleStep("auth");
    const started = performance.now();
    // Offer a way out if Apple's window never comes back
    const stuckTimer = setTimeout(() => live() && setAppleStuck(true), 12_000);
    try {
      // Ready already: open Apple's window in this same tap, before any waiting
      const authorizing = musicKitInstance ? musicKitInstance.authorize() : prepareMusicKit().then((mk) => mk.authorize());
      logAppleStep(musicKitInstance ? "authorize" : "authorize-cold");
      const musicUserToken = await authorizing;
      if (!live()) return;
      if (!musicUserToken) throw new Error("Sign-in was cancelled.");
      logAppleStep("authorized", performance.now() - started);
      setAppleStep("sync");
      setAppleStuck(false);
      const res = await within(
        fetch("/api/apple/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ musicUserToken, year: 2026 }),
        }),
        45_000,
        "Apple took too long to send your Replay. Try again."
      );
      const data = (await res.json().catch(() => ({}))) as { bundle?: SourceBundle; error?: string };
      if (!live()) return;
      if (!res.ok || !data.bundle) throw new Error(data.error || "We couldn’t load your Apple Music history.");
      addBundles([data.bundle]);
    } catch (err) {
      if (!live()) return;
      const message = err instanceof Error ? err.message : "";
      logAppleStep(`failed:${message.slice(0, 60)}`, performance.now() - started);
      setError(
        /cancel|denied|closed/i.test(message) && !/Sign-in was cancelled/.test(message)
          ? "Sign-in was cancelled."
          : message || "Apple Music sign-in failed."
      );
    } finally {
      clearTimeout(stuckTimer);
      if (live()) {
        setBusy(null);
        setAppleStuck(false);
      }
    }
  };

  /** Apple's window was blocked or closed without telling us: drop this try and start fresh. */
  const resetAppleSignIn = () => {
    appleAttempt.current++;
    logAppleStep("stuck-reset");
    setBusy(null);
    setAppleStuck(false);
    setError("Apple’s sign-in window didn’t finish. Tap the button again. If nothing opens, allow pop-ups for this site, or open the link in Chrome or Safari.");
  };

  const handleUsername = async () => {
    const u = username.trim();
    if (!u || !method) return;
    setError(null);
    setBusy("user");
    try {
      const res = await fetch(method.id === "lastfm" ? "/api/connectors/lastfm" : "/api/connectors/listenbrainz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: u, year: 2026 }),
      });
      const data = (await res.json()) as { bundle?: SourceBundle; error?: string };
      if (!res.ok || !data.bundle) throw new Error(data.error || `We couldn’t find “${u}” on ${method.label}.`);
      addBundles([data.bundle]);
      if (!name) setName(u);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That username didn’t work.");
    } finally {
      setBusy(null);
    }
  };

  const handleBuild = async () => {
    if (!bundles.length) return;
    setError(null);
    setBusy("build");
    try {
      const packed = await packJson({
        bundles,
        displayName: name.trim() || (finishing ? "" : "Your 2026"),
        year: 2026,
        publish: true,
        timezoneOffsetMinutes: new Date().getTimezoneOffset(),
        finish: finishing ? { slug: finish!.slug, ownerToken: finish!.ownerToken } : undefined,
        reminder: finish?.reminderId ? { id: finish.reminderId, token: finish.reminderToken } : undefined,
      });
      const res = await fetch("/api/wrapped/generate", { method: "POST", ...packed });
      if (res.status === 413) {
        throw new Error("That’s more listening than we can carry in one go. Try adding one app at a time.");
      }
      const data = (await res.json().catch(() => ({}))) as {
        slug?: string;
        ownerToken?: string;
        report?: WrappedReport;
        error?: string;
      };
      if (!res.ok || !data.slug) throw new Error(data.error || "We couldn’t build your Wrapped.");
      if (data.report) saveReportLocally(data.slug, data.report);
      if (data.ownerToken) saveOwnerToken(data.slug, data.ownerToken);
      router.push(`/w/${data.slug}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn’t build your Wrapped.");
      setBusy(null);
    }
  };

  const pick = (id: AppId) => {
    if (id !== current) setScrollTo(id);
    setCurrent((c) => (c === id && !doneApps.has(id) ? c : id));
  };
  const focused = !finishing && !showAll && Boolean(initialApp);
  const shownApps =
    finishing && initialApp
      ? APPS.filter((a) => a.id === initialApp)
      : focused
        ? APPS.filter((a) => a.id === initialApp || a.id === current || doneApps.has(a.id))
        : APPS;
  const hiddenApps = focused ? APPS.filter((a) => !shownApps.includes(a)) : [];

  // Bring the app that just opened to the top, once the one above has folded away
  useEffect(() => {
    if (!scrollTo) return;
    const t = setTimeout(() => {
      document.getElementById(`app-${scrollTo}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      setScrollTo(null);
    }, 380);
    return () => clearTimeout(t);
  }, [scrollTo]);
  const signedIn = bundles.some((b) => b.ingestionMethod === "musickit");

  /* -------- the main action for the open app: sign in, add a file, or a username -------- */
  const action = method && (
    <div>
      {method.kind === "signin" &&
        (signedIn ? (
          <div className="flex items-center gap-3 rounded-[18px] bg-lime px-4 py-3.5 text-ink">
            <Check className="h-5 w-5 shrink-0" strokeWidth={3} />
            <p className="min-w-0 flex-1 text-[15px] font-semibold">Signed in. Your Replay is in.</p>
            <button
              type="button"
              onClick={() => handleAppleSignIn()}
              disabled={busy === "apple"}
              className="text-[13px] text-ink/60 underline-offset-4 hover:underline"
            >
              Again
            </button>
          </div>
        ) : (
          <div>
            <button
              type="button"
              onClick={() => handleAppleSignIn()}
              disabled={busy === "apple"}
              className="inline-flex w-full items-center justify-center gap-2.5 rounded-full bg-ink px-6 py-4 text-[16px] font-semibold text-paper transition hover:bg-ink-2 active:scale-[0.98] disabled:opacity-60 sm:w-auto"
            >
              {busy === "apple" ? <Loader2 className="h-5 w-5 animate-spin" /> : <AppIcon app="apple" size={22} />}
              {busy !== "apple" ? "Sign in with Apple Music" : appleStep === "auth" ? "Waiting for Apple…" : "Getting your Replay…"}
            </button>
            <AnimatePresence>
              {busy === "apple" && appleStuck && (
                <motion.p
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-3 overflow-hidden text-[14px] leading-snug text-ink/70"
                >
                  {appleStep === "auth"
                    ? "Finish in Apple’s window. Didn’t see one? "
                    : "Still waiting on Apple. "}
                  <button type="button" onClick={resetAppleSignIn} className="font-semibold text-ink underline underline-offset-4">
                    Try again
                  </button>
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        ))}

      {method.kind === "file" && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`rounded-[20px] transition ${touch ? "" : `border-2 border-dashed p-5 ${dragging ? "border-ink bg-lime/30" : "border-ink/15"}`}`}
        >
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy === "files"}
              className="inline-flex w-full items-center justify-center gap-2.5 rounded-full bg-ink px-6 py-4 text-[16px] font-semibold text-paper transition hover:bg-ink-2 active:scale-[0.98] disabled:opacity-60 sm:w-auto"
            >
              {busy === "files" ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileUp className="h-5 w-5" />}
              {busy === "files" ? "Reading your file…" : `Add ${method.file}`}
            </button>
            <p className="text-[13px] leading-snug text-ink/55">
              {touch ? "" : "Or drop it here. "}Read on your device, never kept.
            </p>
          </div>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".zip,.json,.csv,.xml,.html"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) handleFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      )}

      {method.kind === "username" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleUsername();
          }}
        >
          <div className="flex gap-2">
            <input
              id="uname"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={`Your ${method.label} username`}
              aria-label={`Your ${method.label} username`}
              autoComplete="off"
              autoCapitalize="none"
              className="min-w-0 flex-1 rounded-full border border-line bg-white/70 px-5 py-3.5 text-[16px] outline-none placeholder:text-ink/35 focus:border-ink"
            />
            <button
              type="submit"
              disabled={!username.trim() || busy === "user"}
              className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3.5 text-[15px] font-semibold text-paper disabled:opacity-40"
            >
              {busy === "user" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add"}
            </button>
          </div>
          <p className="mt-2 text-[13px] text-ink/55">
            {method.id === "lastfm" ? "Your profile needs to be public." : "Public listens only. No password needed."}
          </p>
        </form>
      )}

      <AnimatePresence>
        {error && (
          <motion.p
            role="alert"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-3 overflow-hidden rounded-[14px] bg-tomato/10 px-4 py-3 text-[14px] leading-snug text-tomato"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <div className="min-h-screen pb-40">
      <AnimatePresence>{busy === "build" && <Building bundles={bundles} plays={totalPlays} />}</AnimatePresence>
      {inAppAsk && inApp && (
        <InAppSignInSheet
          inApp={inApp}
          onClose={() => setInAppAsk(false)}
          onTryAnyway={() => {
            setInAppAsk(false);
            setTriedAnyway(true);
            handleAppleSignIn(true);
          }}
        />
      )}

      <header className="sticky top-0 z-40 bg-paper/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[880px] items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <Link href="/" aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-paper-2">
            <X className="h-5 w-5" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[880px] px-4 pt-6 sm:px-6 sm:pt-14">
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease }}
          className="display text-[52px] leading-[0.92] sm:text-[96px]"
        >
          {finishing ? "Finish your Wrapped." : "Make your 2026."}
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.06, ease }}
          className="mt-4 max-w-[520px] text-[17px] leading-relaxed text-ink/65 sm:text-[19px]"
        >
          {finishing
            ? `Add ${appInfo?.name ?? "your app"}’s file and your Wrapped fills in with the whole year. Same link, so friends see it too.`
            : focused && appInfo
              ? `Here’s how to get your ${appInfo.name} listening. Use other apps too? Add them after.`
              : "Tap where you listened. Add more apps any time, in any order."}
        </motion.p>

        {/* Apps: tap one and it opens right here */}
        <div className="mt-8 space-y-3 sm:mt-12">
          {shownApps.map((a, i) => {
            const open = current === a.id;
            const done = doneApps.has(a.id);
            return (
              <motion.section
                key={a.id}
                id={`app-${a.id}`}
                layout
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...spring, delay: 0.08 + i * 0.04 }}
                className={`scroll-mt-20 overflow-hidden rounded-[26px] transition-colors duration-300 ${
                  open ? "bg-white shadow-[0_24px_60px_-30px_rgba(13,13,15,0.35)]" : "bg-white/55 hover:bg-white/80"
                }`}
              >
                <motion.button
                  layout="position"
                  type="button"
                  onClick={() => pick(a.id)}
                  aria-expanded={open}
                  className="flex w-full items-center gap-4 px-5 py-4 text-left sm:px-6 sm:py-5"
                >
                  <AppDot id={a.id} size={14} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[18px] font-semibold leading-tight">{a.name}</span>
                    <span className="block truncate text-[14px] text-ink/55">
                      {done
                        ? bundles
                            .filter((b) => appForBundle(b) === a.id)
                            .map((b) => SOURCE_NAME[b.ingestionMethod] ?? "Added")
                            .join(" + ")
                        : appTagline(a.id, a.fastest, status, device)}
                    </span>
                  </span>
                  <motion.span
                    initial={false}
                    animate={{ scale: done ? 1 : 0.9, backgroundColor: done ? "#d4ff3a" : "rgba(13,13,15,0)" }}
                    transition={spring}
                    className={`flex h-8 w-8 items-center justify-center rounded-full ${done ? "" : "border border-ink/15"}`}
                  >
                    {done ? (
                      <Check className="h-4 w-4" strokeWidth={3} />
                    ) : (
                      <ArrowRight className={`h-4 w-4 text-ink/40 transition-transform duration-300 ${open ? "rotate-90" : ""}`} />
                    )}
                  </motion.span>
                </motion.button>

                <AnimatePresence initial={false}>
                  {open && method && (
                    <motion.div
                      key="panel"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ height: spring, opacity: { duration: 0.25 } }}
                    >
                      <div className="px-5 pb-6 sm:px-6 sm:pb-7">
                        {/* Ways in: a small switch, not a decision */}
                        {methods.length > 1 && (
                          <div className="no-scrollbar -mx-1 mb-5 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup">
                            {methods.map((m) => {
                              const on = m.id === method.id;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  role="radio"
                                  aria-checked={on}
                                  disabled={Boolean(m.disabled)}
                                  onClick={() => setMethodByApp((p) => ({ ...p, [a.id]: m.id }))}
                                  className="relative shrink-0 rounded-full px-4 py-2.5 text-left text-[14px] outline-none focus-visible:ring-2 focus-visible:ring-ink disabled:opacity-40"
                                >
                                  {on && (
                                    <motion.span
                                      layoutId={`way-${a.id}`}
                                      transition={spring}
                                      className="absolute inset-0 rounded-full bg-ink"
                                    />
                                  )}
                                  <span className={`relative font-semibold transition-colors ${on ? "text-paper" : "text-ink"}`}>
                                    {m.label}
                                  </span>
                                  <span className={`relative ml-1.5 transition-colors ${on ? "text-paper/60" : "text-ink/45"}`}>
                                    {m.disabled ?? m.wait}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <AnimatePresence mode="wait" initial={false}>
                          <motion.div
                            key={method.id}
                            initial={{ opacity: 0, x: 12 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -12 }}
                            transition={{ duration: 0.22, ease }}
                          >
                            {(() => {
                              const got = currentBundles.filter((b) => method.kind !== "signin" && b.ingestionMethod !== "musickit");
                              return got.length ? (
                                <motion.div
                                  initial={{ opacity: 0, scale: 0.97 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  transition={spring}
                                  className="mb-4 flex items-start gap-3 rounded-[18px] bg-lime px-4 py-3.5 text-ink"
                                >
                                  <Check className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={3} />
                                  <div className="min-w-0">
                                    {got.map((b) => (
                                      <p key={b.id} className="text-[15px] font-semibold">
                                        {a.name} is in · <BundleSummary bundle={b} />
                                      </p>
                                    ))}
                                  </div>
                                </motion.div>
                              ) : (
                                <p className="mb-4 text-[15px] text-ink/60">{method.gives}.</p>
                              );
                            })()}
                            {action}

                            {method.steps.length > 0 &&
                              method.kind !== "signin" &&
                              !currentBundles.some((b) => b.ingestionMethod !== "musickit") && (
                              <ol className="mt-6 space-y-4">
                                {method.steps.map((st, si) => (
                                  <li key={si} className="flex gap-3.5">
                                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-paper-2 font-mono text-[12px] tnum">
                                      {si + 1}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="text-[16px] leading-snug">{st.title}</p>
                                      {st.body && <p className="mt-1 text-[14px] leading-relaxed text-ink/55">{st.body}</p>}
                                      {st.action && (
                                        <a
                                          href={st.action.href}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-paper-2 px-4 py-2 text-[14px] font-semibold transition hover:bg-ink hover:text-paper"
                                        >
                                          {st.action.label} <ArrowUpRight className="h-4 w-4" />
                                        </a>
                                      )}
                                    </div>
                                  </li>
                                ))}
                              </ol>
                            )}

                            {method.note && <p className="mt-5 text-[14px] leading-relaxed text-ink/55">{method.note}</p>}

                            {method.nextYear && (
                              <div className="mt-6 rounded-[20px] bg-paper-2 p-4 sm:p-5">
                                <p className="mb-3 text-[15px] leading-snug">
                                  <b>Want your first full year?</b>{" "}
                                  <span className="text-ink/60">We’ll email you when Wrapped ’27 opens.</span>
                                </p>
                                <ReminderForm app={a.id} appName={a.name} method={method.id} nextYearOnly />
                              </div>
                            )}

                            {/* The wait is days: we'll come and get them */}
                            {method.slow && !currentBundles.some((b) => b.ingestionMethod !== "musickit") && (
                              <div className="mt-6 rounded-[20px] bg-paper-2 p-4 sm:p-5">
                                <p className="mb-3 text-[15px] leading-snug">
                                  <b>Waiting on {a.name}?</b>{" "}
                                  <span className="text-ink/60">We’ll email you when it should be ready.</span>
                                </p>
                                <ReminderForm
                                  app={a.id}
                                  appName={a.name}
                                  method={method.id}
                                  slug={finishing ? finish!.slug : undefined}
                                  ownerToken={finishing ? finish!.ownerToken : undefined}
                                />
                              </div>
                            )}
                          </motion.div>
                        </AnimatePresence>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.section>
            );
          })}

          {hiddenApps.length > 0 && (
            <motion.button
              layout
              type="button"
              onClick={() => setShowAll(true)}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...spring, delay: 0.2 }}
              className="flex w-full items-center gap-3 rounded-[26px] border border-dashed border-ink/20 px-5 py-4 text-left transition hover:border-ink/50 sm:px-6"
            >
              <span className="flex -space-x-1.5">
                {hiddenApps.map((h) => (
                  <span key={h.id} className="rounded-[7px] ring-2 ring-paper">
                    <AppIcon app={h.id} size={22} />
                  </span>
                ))}
              </span>
              <span className="min-w-0 flex-1 text-[15px] font-semibold">Used another app too?</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-ink/15">
                <Plus className="h-4 w-4 text-ink/60" />
              </span>
            </motion.button>
          )}
        </div>
      </main>

      {/* The tray: slides up once anything is in, and stays under your thumb */}
      <AnimatePresence>
        {bundles.length > 0 && (
          <motion.div
            initial={{ y: "110%" }}
            animate={{ y: 0 }}
            exit={{ y: "110%" }}
            transition={spring}
            className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(12px,env(safe-area-inset-bottom))]"
          >
            <div className="mx-auto max-w-[880px] rounded-[26px] bg-ink p-3 text-paper shadow-[0_30px_80px_-20px_rgba(13,13,15,0.6)] sm:p-4">
              <div className="flex items-center gap-3 px-1 pb-3 sm:pb-0">
                <span className="flex shrink-0 -space-x-1.5">
                  {[...doneApps].map((id) => (
                    <span key={id} className="rounded-full ring-2 ring-ink">
                      <AppDot id={id} size={10} />
                    </span>
                  ))}
                </span>
                <motion.p key={readyStat} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="min-w-0 flex-1 text-[14px] leading-tight">
                  <span className="text-paper/55">In your Wrapped · </span>
                  <span className="font-semibold tnum">{readyStat}</span>
                </motion.p>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value.slice(0, 24))}
                  placeholder={finishing ? "Name (same)" : "Your name"}
                  aria-label="Your name, as it should appear on your cards"
                  autoComplete="given-name"
                  className="hidden w-40 rounded-full border border-paper/15 bg-transparent px-4 py-2.5 text-[15px] outline-none placeholder:text-paper/35 focus:border-lime sm:block"
                />
                <button
                  type="button"
                  onClick={handleBuild}
                  disabled={busy === "build"}
                  className="hidden shrink-0 items-center gap-2 rounded-full bg-lime px-6 py-3 text-[15px] font-semibold text-ink transition active:scale-[0.97] sm:inline-flex"
                >
                  {finishing ? "Finish my Wrapped" : "Reveal my 2026"} <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              {/* Phones: name and button get their own row */}
              <div className="flex gap-2 sm:hidden">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value.slice(0, 24))}
                  placeholder={finishing ? "Name (same)" : "Your name"}
                  aria-label="Your name, as it should appear on your cards"
                  autoComplete="given-name"
                  className="w-[34%] min-w-0 rounded-full border border-paper/15 bg-transparent px-4 py-3.5 text-[16px] outline-none placeholder:text-paper/35 focus:border-lime"
                />
                <button
                  type="button"
                  onClick={handleBuild}
                  disabled={busy === "build"}
                  className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-lime px-4 py-3.5 text-[16px] font-semibold text-ink transition active:scale-[0.97]"
                >
                  {finishing ? "Finish my Wrapped" : "Reveal my 2026"} <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
