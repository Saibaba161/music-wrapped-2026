"use client";

import { AppIcon, PLATFORM_NAMES } from "@/components/AppIcon";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarPlus,
  Check,
  Clock,
  FileUp,
  Loader2,
  Plus,
  X,
} from "lucide-react";
import type { ConnectorStatus, MusicPlatform, SourceBundle, WrappedReport } from "@/lib/types";
import { parseUploadedFiles } from "@/lib/parsers";
import { packJson } from "@/lib/packedJson";
import { saveReportLocally } from "@/lib/shareCodec";
import { downloadExportReminder } from "@/lib/calendarReminder";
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

function loadMusicKitScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.MusicKit) return resolve();
    const script = document.createElement("script");
    script.src = "https://js-cdn.music.apple.com/musickit/v3/musickit.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Couldn’t load Apple Music sign-in."));
    document.head.appendChild(script);
  });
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
  kind: "file" | "username" | "signin";
  file?: string;
  slow?: boolean;
  steps: Step[];
  note?: ReactNode;
  disabled?: string;
  /** The one we point people to first */
  best?: boolean;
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
            { title: "Under “Download your data”, tick Account data, then Request data." },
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

export function StartFlow({
  initialApp,
  status,
  device: serverDevice = "desktop",
}: {
  initialApp?: AppId;
  status: ConnectorStatus;
  device?: Device;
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

  const [stage, setStage] = useState<"pick" | "get" | "ready">(initialApp ? "get" : "pick");
  const [apps, setApps] = useState<AppId[]>(initialApp ? [initialApp] : []);
  const [current, setCurrent] = useState<AppId>(initialApp ?? "apple");
  const [methodByApp, setMethodByApp] = useState<Partial<Record<AppId, string>>>({});
  const [bundles, setBundles] = useState<SourceBundle[]>([]);
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<null | "files" | "apple" | "user" | "build">(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [reminded, setReminded] = useState<Partial<Record<AppId, boolean>>>({});

  const methods = useMemo(
    // The recommended way leads and is picked by default
    () => [...methodsFor(current, status, device)].sort((a, b) => Number(Boolean(b.best)) - Number(Boolean(a.best))),
    [current, status, device]
  );
  const method =
    methods.find((m) => m.id === methodByApp[current] && !m.disabled) ?? methods.find((m) => !m.disabled) ?? methods[0];
  const appInfo = appById(current)!;

  const doneApps = useMemo(() => new Set(bundles.map(appForBundle)), [bundles]);
  const totalPlays = useMemo(
    () => bundles.reduce((s, b) => s + b.events.reduce((x, e) => x + Math.max(1, e.playCount ?? 1), 0), 0),
    [bundles]
  );
  const currentBundles = bundles.filter((b) => appForBundle(b) === current);
  // Sign-in alone gives Replay rankings, not plays, so count songs there instead
  const fileBundles = bundles.filter((b) => b.ingestionMethod !== "musickit");
  const replaySongs = Math.max(0, ...bundles.map((b) => (b.ingestionMethod === "musickit" ? b.summary?.topSongs.length ?? 0 : 0)));
  const readyStat = fileBundles.length
    ? `${fmt(fileBundles.reduce((s, b) => s + b.events.reduce((x, e) => x + Math.max(1, e.playCount ?? 1), 0), 0))} plays`
    : `${replaySongs} top songs`;

  useEffect(() => {
    setError(null);
  }, [current, method.id]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [stage]);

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
    setApps((prev) => {
      const add = incoming.map(appForBundle).filter((a) => !prev.includes(a));
      return add.length ? [...prev, ...Array.from(new Set(add))] : prev;
    });
  }, []);

  const handleFiles = async (list: FileList | File[]) => {
    const files = Array.from(list);
    if (!files.length) return;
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
        moveOn(landed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn’t read that file.");
    } finally {
      setBusy(null);
    }
  };

  /** Once an app's history is in, move on by itself: the next app still to do, or the last step. */
  const moveOn = (landed: AppId) => {
    const remaining = apps.filter((a) => a !== landed && !bundles.some((b) => appForBundle(b) === a));
    window.setTimeout(() => {
      if (remaining[0]) setCurrent(remaining[0]);
      else setStage("ready");
    }, 1100);
  };

  const handleAppleSignIn = async (anyway = false) => {
    // Instagram, Facebook and the like block Apple's sign-in window, so point people to a real browser first
    if (inApp && !anyway && !triedAnyway) {
      setInAppAsk(true);
      return;
    }
    setError(null);
    setBusy("apple");
    try {
      const tokenRes = await fetch("/api/apple/token");
      const tokenData = (await tokenRes.json()) as { developerToken?: string };
      if (!tokenRes.ok || !tokenData.developerToken) throw new Error("Apple Music sign-in isn’t available right now.");
      await loadMusicKitScript();
      if (!window.MusicKit) throw new Error("Apple Music sign-in didn’t start.");
      const mk = await window.MusicKit.configure({
        developerToken: tokenData.developerToken,
        app: { name: "Wrapped 26", build: "2026.2.0" },
      });
      const musicUserToken = await mk.authorize();
      if (!musicUserToken) throw new Error("Sign-in was cancelled.");
      const res = await fetch("/api/apple/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ musicUserToken, year: 2026 }),
      });
      const data = (await res.json()) as { bundle?: SourceBundle; error?: string };
      if (!res.ok || !data.bundle) throw new Error(data.error || "We couldn’t load your Apple Music history.");
      addBundles([data.bundle]);
      moveOn("apple");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Apple Music sign-in failed.");
    } finally {
      setBusy(null);
    }
  };

  const handleUsername = async () => {
    const u = username.trim();
    if (!u) return;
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
        displayName: name.trim() || "Your 2026",
        year: 2026,
        publish: true,
        timezoneOffsetMinutes: new Date().getTimezoneOffset(),
      });
      const res = await fetch("/api/wrapped/generate", { method: "POST", ...packed });
      if (res.status === 413) {
        throw new Error("That’s more listening than we can carry in one go. Try adding one app at a time.");
      }
      const data = (await res.json().catch(() => ({}))) as { slug?: string; report?: WrappedReport; error?: string };
      if (!res.ok || !data.slug) throw new Error(data.error || "We couldn’t build your Wrapped.");
      if (data.report) saveReportLocally(data.slug, data.report);
      router.push(`/w/${data.slug}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn’t build your Wrapped.");
      setBusy(null);
    }
  };

  const toggleApp = (id: AppId) =>
    setApps((prev) => (prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]));

  const nextApp = apps[apps.indexOf(current) + 1];
  const stepNum = stage === "pick" ? 1 : stage === "get" ? 2 : 3;

  return (
    <div className="min-h-screen">
      {busy === "build" && <Building bundles={bundles} plays={totalPlays} />}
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

      <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <div className="flex items-center gap-4">
            <ol className="hidden items-center gap-2 font-medium text-[13px] sm:flex">
              {["Pick apps", "Get files", "Reveal"].map((label, i) => (
                <li key={label} className={`flex items-center gap-2 ${i + 1 === stepNum ? "text-ink" : "text-ink/40"}`}>
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] ${
                      i + 1 < stepNum ? "bg-ink text-paper" : i + 1 === stepNum ? "bg-lime text-ink" : "border border-ink/20"
                    }`}
                  >
                    {i + 1 < stepNum ? <Check className="h-3 w-3" /> : i + 1}
                  </span>
                  {label}
                  {i < 2 && <span className="mx-1 h-px w-5 bg-ink/20" />}
                </li>
              ))}
            </ol>
            <span className="font-medium text-[13px] text-ink/50 sm:hidden">
              Step {stepNum} of 3
            </span>
            <Link href="/" aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-paper-2">
              <X className="h-5 w-5" />
            </Link>
          </div>
        </div>
      </header>

      <AnimatePresence mode="wait" initial={false}>
        {/* ------------------------------ PICK ------------------------------ */}
        {stage === "pick" && (
          <motion.main
            key="pick"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="mx-auto max-w-[920px] px-4 pb-24 pt-12 sm:px-6 sm:pt-20"
          >
            <h1 className="display text-[56px] sm:text-[96px]">Where did you listen this year?</h1>
            <p className="mt-5 max-w-[520px] text-[18px] leading-relaxed text-ink/70">
              Pick every app you used. We’ll show you how to get your history from each one.
            </p>
            <div className="mt-10 grid gap-3 sm:grid-cols-2">
              {APPS.map((a) => {
                const on = apps.includes(a.id);
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => toggleApp(a.id)}
                    aria-pressed={on}
                    className={`flex items-center gap-4 rounded-[18px] border p-5 text-left transition ${
                      on ? "border-ink bg-ink text-paper" : "border-line bg-white/60 hover:border-ink/40"
                    } ${a.id === "other" ? "sm:col-span-2" : ""}`}
                  >
                    <AppDot id={a.id} size={14} />
                    <span className="flex-1">
                      <span className="block text-[18px] font-semibold">{a.name}</span>
                      <span className={`block text-[14px] ${on ? "text-paper/60" : "text-ink/55"}`}>{appTagline(a.id, a.fastest, status, device)}</span>
                    </span>
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-full border ${
                        on ? "border-lime bg-lime text-ink" : "border-ink/20"
                      }`}
                    >
                      {on && <Check className="h-4 w-4" />}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <button
                type="button"
                disabled={!apps.length}
                onClick={() => {
                  setCurrent(apps[0]);
                  setStage("get");
                }}
                className="inline-flex items-center gap-2 rounded-full bg-ink px-7 py-4 text-[16px] font-semibold text-paper transition hover:bg-ink-2 disabled:cursor-not-allowed disabled:opacity-30"
              >
                Continue {apps.length > 0 && <span className="text-paper/50">· {apps.length}</span>}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </motion.main>
        )}

        {/* ------------------------------ GET ------------------------------ */}
        {stage === "get" && (
          <motion.main
            key="get"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="mx-auto max-w-[1240px] px-4 pb-48 pt-8 sm:px-6 sm:pt-12 lg:pb-32"
          >
            {/* App tabs */}
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              {apps.map((id) => {
                const a = appById(id)!;
                const done = doneApps.has(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCurrent(id)}
                    className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-[14px] font-medium transition ${
                      current === id ? "border-ink bg-ink text-paper" : "border-line bg-white/60 hover:border-ink/40"
                    }`}
                  >
                    {done ? (
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-lime text-ink">
                        <Check className="h-3 w-3" />
                      </span>
                    ) : (
                      <AppDot id={id} />
                    )}
                    {a.name}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setStage("pick")}
                className="flex shrink-0 items-center gap-1.5 rounded-full border border-dashed border-ink/25 px-4 py-2 text-[14px] text-ink/60 transition hover:border-ink hover:text-ink"
              >
                <Plus className="h-4 w-4" /> Add app
              </button>
            </div>

            <div className="mt-10 grid gap-10 lg:grid-cols-[1.35fr_1fr] lg:gap-14">
              {/* Left: instructions */}
              <section>
                <h1 className="display text-[48px] sm:text-[76px]">
                  {current === "lastfm" ? "Get your scrobbles." : `Get your ${appInfo.name} history.`}
                </h1>

                {methods.length > 1 && (
                  <div className="mt-8 grid gap-4 pt-2 sm:gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(0,1fr))]" role="radiogroup">
                    {methods.map((m) => {
                      const on = m.id === method.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          disabled={Boolean(m.disabled)}
                          onClick={() => setMethodByApp((p) => ({ ...p, [current]: m.id }))}
                          className={`relative flex flex-col rounded-[16px] border p-4 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-45 ${
                            m.best ? "bg-lime" : "bg-white/60"
                          } ${on ? "border-ink shadow-[0_0_0_1px_#0d0d0f]" : m.best ? "border-lime hover:border-ink/50" : "border-line hover:border-ink/40"}`}
                        >
                          {m.best && (
                            <span className="absolute -top-2.5 left-4 rounded-full bg-ink px-2.5 py-0.5 font-medium text-[12px] text-lime">
                              Best
                            </span>
                          )}
                          <span className="text-[16px] font-semibold leading-tight">{m.label}</span>
                          <span className={`mt-1.5 block text-[13px] leading-snug ${m.best ? "text-ink/70" : "text-ink/60"}`}>
                            {m.gives}
                          </span>
                          <span className="mt-auto block pt-3">
                            <span
                              className={`flex items-center gap-1.5 border-t pt-2.5 font-medium text-[13px] ${
                                m.best ? "border-ink/15 text-ink" : "border-line text-ink/55"
                              }`}
                            >
                              <Clock className="h-3.5 w-3.5" />
                              {m.disabled ?? m.wait}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {method.steps.length > 0 && (
                  <ol className="mt-10 border-t-2 border-ink">
                    {method.steps.map((s, i) => (
                      <li key={i} className="grid grid-cols-[44px_1fr] gap-4 border-b border-line py-6">
                        <span className="display text-[36px] leading-none tnum">{i + 1}</span>
                        <div>
                          <p className="text-[18px] font-medium leading-snug">{s.title}</p>
                          {s.body && <p className="mt-1.5 text-[15px] leading-relaxed text-ink/60">{s.body}</p>}
                          {s.action && (
                            <a
                              href={s.action.href}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-4 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper transition hover:bg-ink-2"
                            >
                              {s.action.label} <ArrowUpRight className="h-4 w-4" />
                            </a>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}

                {method.kind === "username" && (
                  <p className="mt-6 max-w-[520px] text-[17px] leading-relaxed text-ink/70">
                    If you scrobble, your whole year is already counted. It works for every app you scrobble from:
                    Apple Music, Spotify, Tidal, YouTube Music and more.
                  </p>
                )}

                {method.note && (
                  <p className="mt-6 rounded-[14px] bg-paper-2 p-4 text-[14px] leading-relaxed text-ink/70">{method.note}</p>
                )}

                {method.slow && (
                  <div className="mt-6 flex flex-col gap-3 rounded-[16px] border border-line p-5 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-[15px] leading-snug">
                      <b>Waiting on {appInfo.name}?</b>{" "}
                      <span className="text-ink/60">
                        {nextApp ? `Carry on with ${appById(nextApp)?.name} and come back later.` : "We’ll remind you when it should be ready."}
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        downloadExportReminder(appInfo.name, current === "youtube" ? 1 : 5, `/start?app=${current}`);
                        setReminded((r) => ({ ...r, [current]: true }));
                      }}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-ink px-4 py-2.5 text-[14px] font-medium transition hover:bg-ink hover:text-paper"
                    >
                      {reminded[current] ? <Check className="h-4 w-4" /> : <CalendarPlus className="h-4 w-4" />}
                      {reminded[current] ? "Added to calendar" : "Remind me"}
                    </button>
                  </div>
                )}
              </section>

              {/* Right: drop / connect panel */}
              <aside className="lg:sticky lg:top-24 lg:self-start">
                <div className="rounded-[24px] bg-ink p-5 text-paper sm:p-6">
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
                      className={`flex min-h-[260px] flex-col items-center justify-center rounded-[18px] border-2 border-dashed px-6 py-10 text-center transition ${
                        dragging ? "border-lime bg-lime/10" : "border-paper/20"
                      }`}
                    >
                      {busy === "files" ? (
                        <>
                          <Loader2 className="h-8 w-8 animate-spin text-lime" />
                          <p className="mt-4 text-[16px]">Reading your file…</p>
                          <p className="mt-1 text-[13px] text-paper/50">Big exports can take a few seconds.</p>
                        </>
                      ) : (
                        <>
                          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-lime text-ink">
                            <FileUp className="h-6 w-6" />
                          </span>
                          <p className="display-normal mt-5 text-[24px]">{touch ? `Add ${method.file}` : `Drop ${method.file} here`}</p>
                          <p className="mt-1 text-[14px] text-paper/55">It’s read in your browser. It never gets uploaded.</p>
                          <button
                            type="button"
                            onClick={() => fileRef.current?.click()}
                            className="mt-6 rounded-full bg-paper px-5 py-2.5 text-[14px] font-semibold text-ink transition hover:bg-lime"
                          >
                            Choose file
                          </button>
                        </>
                      )}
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
                      className="py-2"
                    >
                      <label htmlFor="uname" className="text-[14px] text-paper/60">
                        Your {method.label} username
                      </label>
                      <div className="mt-2 flex gap-2">
                        <input
                          id="uname"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="e.g. alexm"
                          autoComplete="off"
                          autoCapitalize="none"
                          className="min-w-0 flex-1 rounded-full border border-paper/20 bg-transparent px-5 py-3.5 text-[16px] outline-none placeholder:text-paper/30 focus:border-lime"
                        />
                        <button
                          type="submit"
                          disabled={!username.trim() || busy === "user"}
                          className="inline-flex items-center gap-2 rounded-full bg-lime px-5 py-3.5 text-[15px] font-semibold text-ink disabled:opacity-40"
                        >
                          {busy === "user" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add"}
                        </button>
                      </div>
                      <p className="mt-3 text-[13px] text-paper/50">
                        {method.id === "lastfm"
                          ? "Your profile needs to be public. Big libraries take a moment."
                          : "Public listens only. No password needed."}
                      </p>
                    </form>
                  )}

                  {method.kind === "signin" && bundles.some((b) => b.ingestionMethod === "musickit") && (
                    <div className="py-6 text-center">
                      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-lime text-ink">
                        <Check className="h-7 w-7" />
                      </span>
                      <p className="mt-4 text-[20px] font-semibold">You’re signed in to Apple Music.</p>
                      <p className="mt-1 text-[14px] text-paper/60">Your Replay top songs, artists and albums are in.</p>
                      <button
                        type="button"
                        onClick={() => handleAppleSignIn()}
                        disabled={busy === "apple"}
                        className="mt-4 inline-flex items-center gap-2 text-[13px] text-paper/50 underline-offset-4 hover:text-paper hover:underline"
                      >
                        {busy === "apple" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Sign in again
                      </button>
                    </div>
                  )}

                  {method.kind === "signin" && !bundles.some((b) => b.ingestionMethod === "musickit") && (
                    <div className="py-6 text-center">
                      <button
                        type="button"
                        onClick={() => handleAppleSignIn()}
                        disabled={busy === "apple"}
                        className="inline-flex items-center gap-2 rounded-full bg-paper px-6 py-3.5 text-[16px] font-semibold text-ink transition hover:bg-lime disabled:opacity-50"
                      >
                        {busy === "apple" && <Loader2 className="h-4 w-4 animate-spin" />}
                        Sign in with Apple Music
                      </button>
                      <p className="mt-3 text-[13px] text-paper/50">Apple asks you to approve access.</p>
                    </div>
                  )}

                  {error && (
                    <p role="alert" className="mt-4 rounded-[12px] bg-tomato/15 p-3 text-[14px] leading-snug text-[#ffb4a2]">
                      {error}
                    </p>
                  )}

                  {currentBundles.length > 0 && (
                    <div className="mt-4 rounded-[16px] bg-lime p-4 text-ink">
                      {currentBundles.map((b) => (
                        <div key={b.id} className="flex items-start gap-3">
                          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-lime">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[15px] font-semibold">
                              <SourceTitle bundle={b} />
                            </p>
                            <BundleSummary bundle={b} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Sources so far */}
                {bundles.length > 0 && (
                  <div className="mt-4 rounded-[20px] border border-line bg-white/60 p-5">
                    <div className="flex items-baseline justify-between">
                      <p className="text-[14px] font-semibold">In your Wrapped</p>
                      <p className="font-mono text-[12px] tnum text-ink/55">{fmt(totalPlays)} plays</p>
                    </div>
                    <ul className="mt-3 space-y-2">
                      {bundles.map((b) => (
                        <li key={b.id} className="flex items-center gap-2 text-[14px]">
                          <AppDot id={appForBundle(b)} size={8} />
                          <SourceTitle bundle={b} className="flex-1 truncate" />
                          <button
                            type="button"
                            onClick={() => setBundles((prev) => prev.filter((x) => x.id !== b.id))}
                            className="text-ink/40 hover:text-ink"
                            aria-label={`Remove ${appById(appForBundle(b))?.name}`}
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </aside>
            </div>

            {/* Bottom bar, phones: the next thing to do is always under your thumb */}
            <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
              <div className="px-4 py-3">
                {error && (
                  <p role="alert" className="mb-2 text-[13px] leading-snug text-tomato">
                    {error}
                  </p>
                )}
                {currentBundles.length > 0 ? (
                  <>
                    <motion.div
                      key={currentBundles.map((b) => b.id).join()}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mb-3 flex items-center gap-3"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-lime text-ink">
                        <Check className="h-4 w-4" strokeWidth={3} />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-semibold">{appInfo.name} is ready</p>
                        <BundleSummary bundle={currentBundles[currentBundles.length - 1]} />
                      </div>
                    </motion.div>
                    <div className="flex gap-2">
                      {nextApp && (
                        <button
                          type="button"
                          onClick={() => setCurrent(nextApp)}
                          className="flex-1 rounded-full border border-ink px-4 py-3.5 text-[15px] font-semibold"
                        >
                          Next: {appById(nextApp)?.name}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setStage("ready")}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-ink px-6 py-3.5 text-[15px] font-semibold text-paper"
                      >
                        Continue <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </>
                ) : method.kind === "signin" ? (
                  <button
                    type="button"
                    onClick={() => handleAppleSignIn()}
                    disabled={busy === "apple"}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-6 py-4 text-[16px] font-semibold text-paper disabled:opacity-60"
                  >
                    {busy === "apple" ? <Loader2 className="h-4 w-4 animate-spin" /> : <AppIcon app="apple" size={22} />}
                    {busy === "apple" ? "Getting your Replay…" : "Sign in with Apple Music"}
                  </button>
                ) : method.kind === "file" ? (
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={busy === "files"}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-6 py-4 text-[16px] font-semibold text-paper disabled:opacity-60"
                  >
                    {busy === "files" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-5 w-5" />}
                    {busy === "files" ? "Reading your file…" : `Add ${method.file}`}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById("uname");
                      el?.scrollIntoView({ behavior: "smooth", block: "center" });
                      el?.focus();
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-6 py-4 text-[16px] font-semibold text-paper"
                  >
                    Enter your {method.label} username
                  </button>
                )}
                {currentBundles.length === 0 && bundles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setStage("ready")}
                    className="mt-2 w-full text-center text-[14px] font-medium text-ink/60 underline-offset-4 hover:underline"
                  >
                    Skip {appInfo.name} and continue with {bundles.length === 1 ? "your other app" : `${bundles.length} sources`}
                  </button>
                )}
              </div>
            </div>

            {/* Bottom bar, desktop */}
            <div className="fixed inset-x-0 bottom-0 z-30 hidden border-t border-line bg-paper/90 backdrop-blur-md lg:block">
              <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
                <p className="hidden text-[14px] text-ink/60 sm:block">
                  {bundles.length === 0
                    ? "Add at least one app to continue."
                    : `${bundles.length} ${bundles.length === 1 ? "source" : "sources"} ready. You can add more any time before you reveal.`}
                </p>
                <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
                  {nextApp && (
                    <button
                      type="button"
                      onClick={() => setCurrent(nextApp)}
                      className="rounded-full border border-line px-5 py-3 text-[15px] font-medium transition hover:border-ink"
                    >
                      Next: {appById(nextApp)?.name}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!bundles.length}
                    onClick={() => setStage("ready")}
                    className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3 text-[15px] font-semibold text-paper transition hover:bg-ink-2 disabled:opacity-30"
                  >
                    Continue <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </motion.main>
        )}

        {/* ------------------------------ READY ------------------------------ */}
        {stage === "ready" && (
          <motion.main
            key="ready"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="mx-auto max-w-[760px] px-4 pb-24 pt-12 sm:px-6 sm:pt-20"
          >
            <button
              type="button"
              onClick={() => setStage("get")}
              className="inline-flex items-center gap-1.5 text-[14px] text-ink/60 hover:text-ink"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            <p className="mt-8 font-medium text-[14px] text-ink/55">
              Ready · <span className="tnum">{readyStat}</span> · Last thing: sign it
            </p>
            {/* The name is typed straight into the headline the cards will carry */}
            <h1 className="display mt-4 text-[64px] leading-[0.95] sm:text-[110px]">
              <label className="relative inline-grid cursor-text align-baseline">
                <span aria-hidden className="invisible col-start-1 row-start-1 whitespace-pre pr-1">
                  {name || "Your"}
                </span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value.slice(0, 24))}
                  placeholder="Your"
                  size={1}
                  aria-label="Your name, as it should appear on your cards"
                  autoComplete="given-name"
                  spellCheck={false}
                  className="col-start-1 row-start-1 w-full min-w-0 bg-transparent p-0 text-inherit outline-none placeholder:text-ink/30"
                  style={{ font: "inherit", letterSpacing: "inherit" }}
                />
                <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-[0.06em] h-[0.06em] rounded-full bg-lime" />
              </label>
              {name.trim() ? "’s" : ""} 2026.
            </h1>
            <p className="mt-3 text-[15px] text-ink/55">
              {name.trim() ? "Looks good on a poster." : "Tap “Your” to put your name on it, or leave it."}
            </p>

            <ul className="mt-10 border-t-2 border-ink">
              {bundles.map((b) => (
                <li key={b.id} className="flex items-center gap-3 border-b border-line py-4">
                  <AppDot id={appForBundle(b)} size={12} />
                  <div className="min-w-0 flex-1">
                    <SourceTitle bundle={b} className="block truncate text-[17px] font-medium" />
                    <div className="mt-0.5">
                      <BundleSummary bundle={b} />
                    </div>
                  </div>
                </li>
              ))}
              {apps
                .filter((a) => !doneApps.has(a))
                .map((a) => (
                  <li key={a} className="flex items-center gap-3 border-b border-line py-4 text-ink/45">
                    <AppDot id={a} size={12} />
                    <span className="flex-1 text-[17px]">{appById(a)?.name}</span>
                    <span className="text-[13px]">Not added</span>
                  </li>
                ))}
            </ul>

            {error && (
              <p role="alert" className="mt-6 rounded-[12px] bg-tomato/10 p-3 text-[14px] text-tomato">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleBuild}
              disabled={busy === "build"}
              className="mt-10 inline-flex w-full items-center justify-center gap-3 rounded-full bg-ink px-8 py-5 text-[18px] font-semibold text-paper transition hover:bg-ink-2 sm:w-auto"
            >
              Reveal my 2026 <ArrowRight className="h-5 w-5" />
            </button>
          </motion.main>
        )}
      </AnimatePresence>
    </div>
  );
}
