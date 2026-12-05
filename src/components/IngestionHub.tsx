"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Disc3,
  Upload,
  Apple,
  Youtube,
  Music2,
  Radio,
  ArrowRight,
  ArrowUpRight,
  X,
  Loader2,
  Check,
  AlertCircle,
  Plus,
  CalendarPlus,
  Laptop,
  Smartphone,
  FolderArchive,
} from "lucide-react";
import type { ConnectorStatus, SourceBundle, WrappedReport } from "@/lib/types";
import { parseUploadedFiles } from "@/lib/parsers";
import { saveReportLocally } from "@/lib/shareCodec";
import { downloadExportReminder } from "@/lib/calendarReminder";
import { PlatformBadge } from "./PlatformBadge";
import { WrappedCardDeck } from "./WrappedCardDeck";
import { JoyplotRidgeline } from "./JoyplotRidgeline";

declare global {
  interface Window {
    MusicKit?: {
      configure: (opts: {
        developerToken: string;
        app: { name: string; build: string };
      }) =>
        | Promise<{ authorize: () => Promise<string> }>
        | { authorize: () => Promise<string> };
      getInstance: () => { authorize: () => Promise<string> };
    };
  }
}

type PlatformChoice = "apple" | "youtube" | "spotify" | "scrobble" | "other";

const PLATFORMS: {
  id: PlatformChoice;
  name: string;
  dot: string;
  icon: typeof Apple;
}[] = [
  { id: "apple", name: "Apple Music", dot: "#FA2D48", icon: Apple },
  { id: "youtube", name: "YouTube Music", dot: "#FF3B30", icon: Youtube },
  { id: "spotify", name: "Spotify", dot: "#1ED760", icon: Music2 },
  { id: "scrobble", name: "Last.fm / LB", dot: "#EB743B", icon: Radio },
  { id: "other", name: "More", dot: "#38BDF8", icon: Upload },
];

const GUESS_QUESTIONS = [
  {
    q: "How many hours do you think you spent in headphones in 2026?",
    options: ["Under 100h", "100 – 250h", "250 – 500h", "500h+"],
  },
  {
    q: "When do you think your listening peaked?",
    options: ["Morning", "Afternoon", "Evening", "After midnight"],
  },
];

function loadMusicKitScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window !== "undefined" && window.MusicKit) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="musickit.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () =>
        reject(new Error("Could not load Apple Music."))
      );
      return;
    }
    const script = document.createElement("script");
    script.src = "https://js-cdn.music.apple.com/musickit/v3/musickit.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load Apple Music."));
    document.head.appendChild(script);
  });
}

export function IngestionHub({ sampleReport }: { sampleReport: WrappedReport }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const howRef = useRef<HTMLElement | null>(null);

  const [status, setStatus] = useState<ConnectorStatus | null>(null);
  const [stuck, setStuck] = useState(false);
  const [selected, setSelected] = useState<PlatformChoice>("apple");
  const [appleMode, setAppleMode] = useState<"mac" | "privacy">("mac");
  const [bundles, setBundles] = useState<SourceBundle[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [scrobbleService, setScrobbleService] = useState<"listenbrainz" | "lastfm">(
    "listenbrainz"
  );
  const [username, setUsername] = useState("");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reminderSaved, setReminderSaved] = useState<string | null>(null);

  // Interactive guess micro-widget
  const [qIdx, setQIdx] = useState(0);
  const [guesses, setGuesses] = useState<Record<number, string>>({});

  useEffect(() => {
    fetch("/api/connectors/status")
      .then((r) => r.json())
      .then((d: ConnectorStatus) => setStatus(d))
      .catch(() => null);

    const onScroll = () => setStuck(window.scrollY > 10);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollToHow = () => {
    howRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const addBundles = useCallback((incoming: SourceBundle[]) => {
    setBundles((prev) => {
      const next = [...prev];
      for (const b of incoming) {
        const idx = next.findIndex(
          (x) => x.platform === b.platform && x.ingestionMethod === b.ingestionMethod
        );
        if (idx >= 0) next[idx] = b;
        else next.push(b);
      }
      return next;
    });
  }, []);

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setErrorMsg(null);
    setBusy("files");
    try {
      const loaded = await Promise.all(
        files.map(async (f) => ({
          name: f.name,
          content: await f.arrayBuffer(),
        }))
      );
      const parsed = await parseUploadedFiles(loaded, 2026);
      if (parsed.length === 0) {
        setErrorMsg(
          "We couldn't find listening history in that file. Follow the steps on the left — you can drop the .zip without unzipping it."
        );
      } else {
        addBundles(parsed);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not read that file.");
    } finally {
      setBusy(null);
    }
  };

  const handleAppleConnect = async () => {
    setErrorMsg(null);
    setBusy("apple");
    try {
      const tokenRes = await fetch("/api/apple/token");
      const tokenData = (await tokenRes.json()) as {
        developerToken?: string;
        error?: string;
      };
      if (!tokenRes.ok || !tokenData.developerToken) {
        throw new Error("Apple Music sign-in isn't enabled yet.");
      }
      await loadMusicKitScript();
      if (!window.MusicKit) throw new Error("Apple Music failed to start.");
      const instance = await window.MusicKit.configure({
        developerToken: tokenData.developerToken,
        app: { name: "Music Wrapped 2026", build: "2026.1.0" },
      });
      const musicUserToken = await instance.authorize();
      if (!musicUserToken) throw new Error("Sign-in cancelled.");
      const syncRes = await fetch("/api/apple/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ musicUserToken, year: 2026 }),
      });
      const syncData = (await syncRes.json()) as {
        bundle?: SourceBundle;
        error?: string;
      };
      if (!syncRes.ok || !syncData.bundle) {
        throw new Error(syncData.error || "Could not load Apple Music history.");
      }
      addBundles([syncData.bundle]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Apple Music connection failed."
      );
    } finally {
      setBusy(null);
    }
  };

  const handleScrobbleConnect = async () => {
    if (!username.trim()) return;
    setErrorMsg(null);
    setBusy("scrobble");
    try {
      const endpoint =
        scrobbleService === "lastfm"
          ? "/api/connectors/lastfm"
          : "/api/connectors/listenbrainz";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), year: 2026 }),
      });
      const data = (await res.json()) as { bundle?: SourceBundle; error?: string };
      if (!res.ok || !data.bundle) {
        throw new Error(data.error || "Username not found.");
      }
      addBundles([data.bundle]);
      if (!displayName) setDisplayName(username.trim());
      setUsername("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Couldn't sync username.");
    } finally {
      setBusy(null);
    }
  };

  const handleGenerate = async () => {
    if (bundles.length === 0) return;
    setErrorMsg(null);
    setBusy("generate");
    try {
      const res = await fetch("/api/wrapped/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bundles,
          displayName: displayName.trim() || "Your 2026",
          year: 2026,
          publish: true,
          timezoneOffsetMinutes:
            typeof Date !== "undefined" ? new Date().getTimezoneOffset() : 0,
        }),
      });
      const data = (await res.json()) as {
        slug?: string;
        report?: WrappedReport;
        error?: string;
      };
      if (!res.ok || !data.slug) {
        throw new Error(data.error || "Could not build your Wrapped.");
      }
      if (data.report) {
        saveReportLocally(data.slug, data.report);
      }
      router.push(`/w/${data.slug}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not build your Wrapped."
      );
      setBusy(null);
    }
  };

  const triggerReminder = (name: string) => {
    downloadExportReminder(name, 5);
    setReminderSaved(name);
    setTimeout(() => setReminderSaved(null), 3000);
  };

  const expectedFileHint =
    selected === "apple"
      ? appleMode === "mac"
        ? "Library.xml"
        : "Apple Media Services.zip"
      : selected === "youtube"
      ? "takeout-*.zip or watch-history.json / .html"
      : selected === "spotify"
      ? "my_spotify_data.zip or Streaming_History_*.json"
      : "Any .csv or .zip history file";

  const currentQ = GUESS_QUESTIONS[qIdx];

  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7]">
      {/* Sticky Minimal Editorial Navigation (68px) */}
      <header
        className={`sticky top-0 z-30 bg-[#060609]/85 backdrop-blur-xl transition-colors ${
          stuck ? "border-b border-white/[0.08]" : "border-b border-transparent"
        }`}
      >
        <div className="mx-auto flex h-[68px] max-w-[1160px] items-center justify-between px-5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/[0.08]">
              <Disc3 className="h-3.5 w-3.5 text-white" />
            </span>
            <span className="font-serif text-[22px] tracking-tight text-white">
              Wrapped <span className="italic text-white/55">&apos;26</span>
            </span>
          </Link>

          <nav className="flex items-center gap-7 text-[15px]">
            <a
              href="#year"
              className="hidden text-white/55 transition hover:text-white md:inline"
            >
              The 2026 chart
            </a>
            <a
              href="#how"
              className="hidden text-white/55 transition hover:text-white md:inline"
            >
              How it works
            </a>
            <a
              href="#privacy"
              className="hidden text-white/55 transition hover:text-white md:inline"
            >
              Privacy
            </a>
            <button
              type="button"
              onClick={scrollToHow}
              className="inline-flex h-10 items-center justify-center rounded-full bg-white px-4 text-[14px] font-medium text-black transition hover:bg-white/90"
            >
              Get yours
            </button>
          </nav>
        </div>
      </header>

      <main>
        {/* SECTION 1: HERO — Left Massive Editorial Headline / Right Live Scrollable 9:16 Card Deck */}
        <section className="mx-auto max-w-[1160px] px-5 pt-[clamp(32px,5.5vw,72px)] sm:px-6">
          <div className="grid items-center gap-[clamp(32px,4.5vw,64px)] lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)]">
            <div>
              <h1
                className="font-sans font-semibold leading-[0.96] tracking-[-0.045em] text-white"
                style={{ fontSize: "clamp(44px, 5.8vw, 80px)" }}
              >
                See how you{" "}
                <span className="font-hand mx-[0.04em] inline-block text-[1.24em] font-normal leading-[0.8] tracking-normal text-[#FA2D48]">
                  really
                </span>{" "}
                listened in 2026.
              </h1>

              <p className="mt-[clamp(20px,2.5vw,28px)] max-w-[35ch] text-[clamp(17px,1.8vw,20px)] leading-[1.48] text-white/55">
                Drop your Apple Music, YouTube Music, or Spotify history. Seconds later you get your real Wrapped: exact minutes, listening rhythm, and how your apps split.
              </p>

              <div className="mt-[clamp(24px,3vw,34px)] flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={scrollToHow}
                  className="inline-flex h-[52px] items-center justify-center gap-2 rounded-full bg-white px-6 text-[16px] font-medium text-black transition hover:bg-white/90 active:scale-[0.98]"
                >
                  Get your 2026
                  <ArrowRight className="h-4 w-4" />
                </button>
                <Link
                  href="/w/demo-2026"
                  className="inline-flex h-[52px] items-center justify-center gap-2 rounded-full border border-white/15 px-6 text-[16px] font-medium text-white transition hover:border-white/40"
                >
                  Open full example
                </Link>
              </div>

              <p className="mt-4 text-[14px] text-white/45">
                Numbers only. Your files stay in your browser and never leave your device.
              </p>
            </div>

            {/* First-Fold Horizontal 9:16 Wrapped Story Deck */}
            <WrappedCardDeck
              report={sampleReport}
              onGetYoursClick={scrollToHow}
            />
          </div>
        </section>

        {/* SECTION 2: THE BIG YEAR RIDGELINE (JOYPLOT) CHART */}
        {sampleReport.weeklyRidgeline && sampleReport.weeklyRidgeline.length > 0 && (
          <section
            id="year"
            className="mx-auto max-w-[1160px] px-5 py-[clamp(72px,11vw,136px)] sm:px-6"
          >
            <h2
              className="font-sans font-semibold leading-[1.02] tracking-[-0.035em] text-white"
              style={{ fontSize: "clamp(34px, 5vw, 54px)" }}
            >
              A year of music, one line per week.
            </h2>
            <p className="mt-4 max-w-[46ch] text-[clamp(16px,1.6vw,19px)] leading-[1.5] text-white/55">
              Taller means more minutes in headphones at that hour of the day. You get this exact chart for your own 2026.
            </p>

            <div className="mt-[clamp(36px,5.5vw,68px)]">
              <JoyplotRidgeline
                weeks={sampleReport.weeklyRidgeline}
                accentColor="#FA2D48"
              />
            </div>
          </section>
        )}

        {/* SECTION 3: GUIDED STEP-BY-STEP HOW IT WORKS + STICKY DROP & GUESS DOCK */}
        <section
          id="how"
          ref={howRef}
          className="mx-auto max-w-[1160px] px-5 pb-[clamp(72px,11vw,136px)] sm:px-6"
        >
          <h2
            className="font-sans font-semibold leading-[1.02] tracking-[-0.035em] text-white"
            style={{ fontSize: "clamp(34px, 5vw, 54px)" }}
          >
            Three steps. Under a minute.
          </h2>
          <p className="mt-4 max-w-[46ch] text-[clamp(16px,1.6vw,19px)] leading-[1.5] text-white/55">
            Pick your app below to see the exact buttons to click — and drop multiple apps to merge your whole year into one.
          </p>

          {/* Platform Tabs */}
          <div className="mt-8 flex flex-wrap gap-2">
            {PLATFORMS.map((p) => {
              const Icon = p.icon;
              const active = selected === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelected(p.id);
                    setErrorMsg(null);
                  }}
                  className={`inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition ${
                    active
                      ? "border-white bg-white text-black"
                      : "border-white/12 bg-white/[0.03] text-white/75 hover:border-white/30 hover:text-white"
                  }`}
                >
                  <Icon
                    className="h-4 w-4"
                    style={{ color: active ? "#000000" : p.dot }}
                  />
                  {p.name}
                </button>
              );
            })}
          </div>

          <div className="mt-[clamp(32px,5vw,56px)] grid items-start gap-[clamp(40px,6.5vw,92px)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)]">
            {/* Left: Authoritative Hairline-Ruled Guided Export Steps */}
            <div>
              {selected === "apple" && (
                <div>
                  <div className="mb-6 inline-flex rounded-full border border-white/12 bg-white/[0.03] p-1">
                    <button
                      type="button"
                      onClick={() => setAppleMode("mac")}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                        appleMode === "mac"
                          ? "bg-white text-black"
                          : "text-white/60 hover:text-white"
                      }`}
                    >
                      <Laptop className="h-3.5 w-3.5" />
                      On Mac (5 seconds)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAppleMode("privacy")}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                        appleMode === "privacy"
                          ? "bg-white text-black"
                          : "text-white/60 hover:text-white"
                      }`}
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      iPhone / Full 2026 History
                    </button>
                  </div>

                  {appleMode === "mac" ? (
                    <ol className="m-0 list-none p-0">
                      <li className="grid grid-cols-[34px_1fr] border-t border-white/10 py-5">
                        <span className="pt-1 font-mono text-[13px] text-white/35">
                          1
                        </span>
                        <div>
                          <b className="block text-[19px] font-semibold tracking-[-0.015em] text-white">
                            Open the Music app on your Mac.
                          </b>
                          <span className="mt-1.5 block max-w-[44ch] text-[15px] text-white/55">
                            Your Apple Music library already tracks your play counts, skips, and listening history locally.
                          </span>
                        </div>
                      </li>
                      <li className="grid grid-cols-[34px_1fr] border-t border-white/10 py-5">
                        <span className="pt-1 font-mono text-[13px] text-white/35">
                          2
                        </span>
                        <div>
                          <b className="block text-[19px] font-semibold tracking-[-0.015em] text-white">
                            Export your library file.
                          </b>
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            {["File", "Library", "Export Library…"].map((item, i) => (
                              <span key={item} className="inline-flex items-center gap-1.5">
                                <kbd className="rounded-lg border border-white/15 bg-white/[0.07] px-2.5 py-1 font-mono text-xs text-white">
                                  {item}
                                </kbd>
                                {i < 2 && <span className="text-white/35">›</span>}
                              </span>
                            ))}
                          </div>
                          <span className="mt-2 block max-w-[44ch] text-[14px] text-white/50">
                            Save <code className="text-white">Library.xml</code> anywhere (like your Desktop). Takes 5 seconds.
                          </span>
                        </div>
                      </li>
                      <li className="grid grid-cols-[34px_1fr] border-y border-white/10 py-5">
                        <span className="pt-1 font-mono text-[13px] text-white/35">
                          3
                        </span>
                        <div>
                          <b className="block text-[19px] font-semibold tracking-[-0.015em] text-white">
                            Drop Library.xml on the right.
                          </b>
                          <span className="mt-1.5 block max-w-[44ch] text-[15px] text-white/55">
                            Parsed instantly in your browser. Want your exact hour-by-hour clock too? Switch to{" "}
                            <button
                              type="button"
                              onClick={() => setAppleMode("privacy")}
                              className="text-white underline decoration-white/35 underline-offset-2"
                            >
                              Full 2026 History
                            </button>
                            .
                          </span>
                        </div>
                      </li>
                    </ol>
                  ) : (
                    <ol className="m-0 list-none p-0">
                      <li className="grid grid-cols-[34px_1fr] border-t border-white/10 py-5">
                        <span className="pt-1 font-mono text-[13px] text-white/35">
                          1
                        </span>
                        <div>
                          <b className="block text-[19px] font-semibold tracking-[-0.015em] text-white">
                            Open Apple Privacy and request your data.
                          </b>
                          <span className="mt-1.5 block max-w-[44ch] text-[15px] text-white/55">
                            Sign in at privacy.apple.com and tap{" "}
                            <strong className="font-medium text-white">
                              Request a copy of your data
                            </strong>
                            .
                          </span>
                          <a
                            href="https://privacy.apple.com"
                            target="_blank"
                            rel="noreferrer"
                            className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 text-xs font-medium text-white transition hover:bg-white/[0.14]"
                          >
                            Open privacy.apple.com
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </li>
                      <li className="grid grid-cols-[34px_1fr] border-t border-white/10 py-5">
                        <span className="pt-1 font-mono text-[13px] text-white/35">
                          2
                        </span>
                        <div>
                          <b className="block text-[19px] font-semibold tracking-[-0.015em] text-white">
                            Check only &ldquo;Apple Media Services Information&rdquo;.
                          </b>
                          <span className="mt-1.5 block max-w-[44ch] text-[15px] text-white/55">
                            Apple takes ~3–7 days to prepare every play, exact timestamp, and skip from 2026.
                          </span>
                          <button
                            type="button"
                            onClick={() => triggerReminder("Apple Music")}
                            className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/12 px-3.5 py-1.5 text-xs text-white/75 transition hover:border-white/30 hover:text-white"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            {reminderSaved === "Apple Music"
                              ? "Reminder saved to calendar!"
                              : "Add a 5-day calendar reminder"}
                          </button>
                        </div>
                      </li>
                      <li className="grid grid-cols-[34px_1fr] border-y border-white/10 py-5">
                        <span className="pt-1 font-mono text-[13px] text-white/35">
                          3
                        </span>
                        <div>
                          <b className="block text-[19px] font-semibold tracking-[-0.015em] text-white">
                            Don&apos;t unzip — drop the whole .zip here.
                          </b>
                          <span className="mt-1.5 block max-w-[44ch] text-[15px] text-white/55">
                            We automatically find your Play Activity file inside the archive and build your 2026 Ridgeline & Story.
                          </span>
                        </div>
                      </li>
                    </ol>
                  )}
                </div>
              )}

              {selected === "youtube" && (
                <ol className="m-0 list-none p-0">
                  <li className="grid grid-cols-[34px_1fr] border-t border-white/10 py-5">
                    <span className="pt-1 font-mono text-[13px] text-white/35">
                      1
                    </span>
                    <div>
                      <b className="block text-[19px] font-semibold tracking-[-0.015em] text-white">
                        Open YouTube Takeout (pre-filtered for you).
                      </b>
                      <span className="mt-1.5 block max-w-[44ch] text-[15px] text-white/55">
                        Our link skips all 40 other Google services and selects only YouTube and YouTube Music.
                      </span>
                      <a
                        href="https://takeout.google.com/settings/takeout/custom/youtube"
                        target="_blank"
                        rel="noreferrer"
                        className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#FF3B30]/40 bg-[#FF3B30]/15 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-[#FF3B30]/25"
                      >
                        Open YouTube Takeout
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </li>
                  <li className="grid grid-cols-[34px_1fr] border-t border-white/10 py-5">
                    <span className="pt-1 font-mono text-[13px] text-white/35">
                      2
                    </span>
                    <div>
                      <b className="block text-[19px] font-semibold tracking-[-0.015em] text-white">
                        Keep only &ldquo;history&rdquo;, then create export.
                      </b>
                      <span className="mt-1.5 block max-w-[44ch] text-[15px] text-white/55">
                        Click <strong className="font-medium text-white">All YouTube data included</strong> → uncheck everything except <strong className="font-medium text-white">history</strong> → Next step → Create export. No need to touch format settings — both HTML and JSON work.
                      </span>
                    </div>
                  </li>
                  <li className="grid grid-cols-[34px_1fr] border-y border-white/10 py-5">
                    <span className="pt-1 font-mono text-[13px] text-white/35">
                      3
                    </span>
                    <div>
                      <b className="block text-[19px] font-semibold tracking-[-0.015em] text-white">
                        Drop the .zip from Google&apos;s email (~5 mins).
                      </b>
                      <span className="mt-1.5 block max-w-[44ch] text-[15px] text-white/55">
                        Don&apos;t unzip it. We automatically isolate YouTube Music tracks and strip out regular YouTube videos.
                      </span>
                    </div>
                  </li>
                </ol>
              )}

              {selected === "spotify" && (
                <ol className="m-0 list-none p-0">
                  <li className="grid grid-cols-[34px_1fr] border-t border-white/10 py-5">
                    <span className="pt-1 font-mono text-[13px] text-white/35">
                      1
                    </span>
                    <div>
                      <b className="block text-[19px] font-semibold tracking-[-0.015em] text-white">
                        Open Spotify Privacy Settings.
                      </b>
                      <span className="mt-1.5 block max-w-[44ch] text-[15px] text-white/55">
                        Scroll to <strong className="font-medium text-white">Download your data</strong> near the bottom of the page.
                      </span>
                      <a
                        href="https://www.spotify.com/account/privacy/"
                        target="_blank"
                        rel="noreferrer"
                        className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#1ED760]/40 bg-[#1ED760]/15 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-[#1ED760]/25"
                      >
                        Open Spotify Privacy
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </li>
                  <li className="grid grid-cols-[34px_1fr] border-t border-white/10 py-5">
                    <span className="pt-1 font-mono text-[13px] text-white/35">
                      2
                    </span>
                    <div>
                      <b className="block text-[19px] font-semibold tracking-[-0.015em] text-white">
                        Request &ldquo;Extended streaming history&rdquo;.
                      </b>
                      <span className="mt-1.5 block max-w-[44ch] text-[15px] text-white/55">
                        Or check <strong className="font-medium text-white">Account data</strong> for faster email delivery. Confirm the verification email Spotify sends you.
                      </span>
                      <button
                        type="button"
                        onClick={() => triggerReminder("Spotify")}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/12 px-3.5 py-1.5 text-xs text-white/75 transition hover:border-white/30 hover:text-white"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        {reminderSaved === "Spotify"
                          ? "Reminder saved to calendar!"
                          : "Add a 5-day calendar reminder"}
                      </button>
                    </div>
                  </li>
                  <li className="grid grid-cols-[34px_1fr] border-y border-white/10 py-5">
                    <span className="pt-1 font-mono text-[13px] text-white/35">
                      3
                    </span>
                    <div>
                      <b className="block text-[19px] font-semibold tracking-[-0.015em] text-white">
                        Drop the .zip right here — no unzipping.
                      </b>
                      <span className="mt-1.5 block max-w-[44ch] text-[15px] text-white/55">
                        All audio history shards are merged automatically and podcasts are filtered out.
                      </span>
                    </div>
                  </li>
                </ol>
              )}

              {selected === "scrobble" && (
                <ol className="m-0 list-none p-0">
                  <li className="grid grid-cols-[34px_1fr] border-t border-white/10 py-5">
                    <span className="pt-1 font-mono text-[13px] text-white/35">
                      1
                    </span>
                    <div>
                      <b className="block text-[19px] font-semibold tracking-[-0.015em] text-white">
                        Choose ListenBrainz or Last.fm.
                      </b>
                      <span className="mt-1.5 block max-w-[44ch] text-[15px] text-white/55">
                        If you scrobble Apple Music, Tidal, Plex, or Spotify, your full 2026 timeline is already waiting.
                      </span>
                    </div>
                  </li>
                  <li className="grid grid-cols-[34px_1fr] border-y border-white/10 py-5">
                    <span className="pt-1 font-mono text-[13px] text-white/35">
                      2
                    </span>
                    <div>
                      <b className="block text-[19px] font-semibold tracking-[-0.015em] text-white">
                        Enter your username on the right.
                      </b>
                      <span className="mt-1.5 block max-w-[44ch] text-[15px] text-white/55">
                        Zero file exports, zero waiting — pulls every 2026 scrobble in seconds.
                      </span>
                    </div>
                  </li>
                </ol>
              )}

              {selected === "other" && (
                <ol className="m-0 list-none p-0">
                  <li className="grid grid-cols-[34px_1fr] border-t border-white/10 py-5">
                    <span className="pt-1 font-mono text-[13px] text-white/35">
                      1
                    </span>
                    <div>
                      <b className="block text-[19px] font-semibold tracking-[-0.015em] text-white">
                        Export your history from Tidal, Deezer, or SoundCloud.
                      </b>
                      <span className="mt-1.5 block max-w-[44ch] text-[15px] text-white/55">
                        Works with Deezer privacy exports, Soundiiz CSVs, Plex/Jellyfin exports, or any CSV with track and artist columns.
                      </span>
                    </div>
                  </li>
                  <li className="grid grid-cols-[34px_1fr] border-y border-white/10 py-5">
                    <span className="pt-1 font-mono text-[13px] text-white/35">
                      2
                    </span>
                    <div>
                      <b className="block text-[19px] font-semibold tracking-[-0.015em] text-white">
                        Drop the CSV or ZIP on the right.
                      </b>
                      <span className="mt-1.5 block max-w-[44ch] text-[15px] text-white/55">
                        Combine it alongside Apple Music, YouTube Music, or Spotify for a single unified 2026 report.
                      </span>
                    </div>
                  </li>
                </ol>
              )}
            </div>

            {/* Right: Sticky Frosted Drop & Connect Dock + Interactive 2026 Guess Card */}
            <div className="space-y-5 lg:sticky lg:top-24">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".zip,.csv,.json,.xml,.html,.htm"
                onChange={(e) => {
                  if (e.target.files) handleFiles(e.target.files);
                  e.target.value = "";
                }}
                className="hidden"
              />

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
                className={`rounded-[22px] border p-6 transition sm:p-7 ${
                  dragging
                    ? "border-[#FA2D48] bg-[#FA2D48]/10"
                    : "border-white/12 bg-white/[0.025]"
                }`}
              >
                {selected === "apple" && status?.appleMusicKit.configured && (
                  <button
                    type="button"
                    onClick={handleAppleConnect}
                    disabled={busy !== null}
                    className="mb-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FA2D48] text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
                  >
                    {busy === "apple" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Apple className="h-4 w-4" />
                    )}
                    Sign in with Apple Music (Instant)
                  </button>
                )}

                {selected === "spotify" && status?.spotifyOAuth.configured && (
                  <a
                    href="/api/spotify/login"
                    className="mb-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1ED760] text-sm font-semibold text-black transition hover:brightness-110"
                  >
                    <Music2 className="h-4 w-4" />
                    Sign in with Spotify
                  </a>
                )}

                {selected === "scrobble" ? (
                  <div className="space-y-4">
                    <div className="inline-flex rounded-full border border-white/12 bg-black/50 p-1">
                      {(["listenbrainz", "lastfm"] as const).map((svc) => (
                        <button
                          key={svc}
                          type="button"
                          onClick={() => setScrobbleService(svc)}
                          className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                            scrobbleService === svc
                              ? "bg-white text-black"
                              : "text-white/55 hover:text-white"
                          }`}
                        >
                          {svc === "listenbrainz" ? "ListenBrainz" : "Last.fm"}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        onKeyDown={(e) =>
                          e.key === "Enter" && handleScrobbleConnect()
                        }
                        placeholder={`Your ${
                          scrobbleService === "listenbrainz"
                            ? "ListenBrainz"
                            : "Last.fm"
                        } username`}
                        className="h-12 w-full rounded-full border border-white/15 bg-black/60 px-4 text-sm text-white placeholder:text-white/35 outline-none focus:border-white/40"
                      />
                      <button
                        type="button"
                        onClick={handleScrobbleConnect}
                        disabled={busy !== null || !username.trim()}
                        className="inline-flex h-12 shrink-0 items-center justify-center rounded-full bg-white px-5 text-sm font-semibold text-black transition hover:bg-white/90 disabled:opacity-40"
                      >
                        {busy === "scrobble" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          "Add"
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-black/30 px-5 py-8 text-center transition hover:border-white/40 hover:bg-white/[0.03]"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.06]">
                      {busy === "files" ? (
                        <Loader2 className="h-5 w-5 animate-spin text-white" />
                      ) : (
                        <FolderArchive className="h-5 w-5 text-white/80" />
                      )}
                    </div>
                    <p className="mt-3.5 text-[15px] font-medium text-white">
                      Drop your file here, or{" "}
                      <span className="underline decoration-white/40 underline-offset-4">
                        browse
                      </span>
                    </p>
                    <p className="mt-1.5 font-mono text-[11px] text-white/45">
                      {expectedFileHint}
                    </p>
                  </div>
                )}

                {errorMsg && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                    <p className="flex-1">{errorMsg}</p>
                    <button
                      type="button"
                      onClick={() => setErrorMsg(null)}
                      className="text-rose-300/70 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {bundles.length > 0 && (
                  <div className="mt-5 space-y-4 border-t border-white/10 pt-5">
                    <div className="flex flex-wrap items-center gap-2">
                      {bundles.map((b) => (
                        <span
                          key={b.id}
                          className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-white"
                        >
                          <Check className="h-3 w-3 text-emerald-400" />
                          <PlatformBadge
                            platform={b.platform}
                            compact
                            className="border-0 bg-transparent px-0 py-0"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setBundles((prev) =>
                                prev.filter((x) => x.id !== b.id)
                              )
                            }
                            className="text-white/45 hover:text-white"
                            aria-label="Remove platform"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                      <span className="inline-flex items-center gap-1 text-[11px] text-white/45">
                        <Plus className="h-3 w-3" /> Add another app to merge
                      </span>
                    </div>

                    <div className="flex flex-col gap-2.5 sm:flex-row">
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Your name (optional)"
                        className="h-12 rounded-full border border-white/15 bg-black/50 px-4 text-sm text-white placeholder:text-white/35 outline-none focus:border-white/40 sm:w-44"
                      />
                      <button
                        type="button"
                        onClick={handleGenerate}
                        disabled={busy !== null}
                        className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-black transition hover:bg-white/90 disabled:opacity-50"
                      >
                        {busy === "generate" ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Building your 2026...
                          </>
                        ) : (
                          <>
                            Reveal My 2026 Wrapped
                            <ArrowRight className="h-4 w-4" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Interactive Waiting-Room Guess Card (wrappedbyadam-inspired!) */}
              <div className="rounded-[22px] border border-white/10 bg-white/[0.02] p-6">
                <div className="flex items-center justify-between text-[12px] text-white/45">
                  <span>Quick guess before you see your numbers</span>
                  <span className="font-mono">
                    {qIdx + 1} of {GUESS_QUESTIONS.length}
                  </span>
                </div>
                <div className="my-3.5 flex gap-1">
                  {GUESS_QUESTIONS.map((_, i) => (
                    <i
                      key={i}
                      className={`h-[3px] flex-1 rounded-full transition-colors ${
                        i <= qIdx ? "bg-white" : "bg-white/15"
                      }`}
                    />
                  ))}
                </div>
                <p className="text-[21px] font-semibold leading-[1.15] tracking-[-0.02em] text-white">
                  {currentQ.q}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {currentQ.options.map((opt) => {
                    const chosen = guesses[qIdx] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setGuesses((prev) => ({ ...prev, [qIdx]: opt }));
                          if (qIdx < GUESS_QUESTIONS.length - 1) {
                            setTimeout(() => setQIdx(qIdx + 1), 350);
                          }
                        }}
                        className={`h-11 rounded-[12px] border px-4 text-sm font-medium transition ${
                          chosen
                            ? "border-white bg-white text-black"
                            : "border-white/12 bg-white/[0.03] text-white/80 hover:border-white/35"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3.5 text-xs text-white/45">
                  {guesses[qIdx]
                    ? `Noted: ${guesses[qIdx]}. Drop your file above to see how close you were.`
                    : "Most people underestimate their late-night listening by 2×."}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: TRUST & PRIVACY ("What gets counted, and what never leaves your device.") */}
        <section
          id="privacy"
          className="mx-auto max-w-[1160px] border-t border-white/[0.08] px-5 py-[clamp(72px,11vw,136px)] sm:px-6"
        >
          <h2
            className="font-sans font-semibold leading-[1.02] tracking-[-0.035em] text-white"
            style={{ fontSize: "clamp(34px, 5vw, 54px)" }}
          >
            What gets counted, and what never leaves your device.
          </h2>

          <div className="mt-[clamp(36px,5.5vw,64px)] grid items-start gap-[clamp(40px,6.5vw,92px)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="space-y-4 text-[clamp(18px,1.9vw,21px)] leading-[1.48] tracking-[-0.012em] text-white/80">
              <p>
                Most of us don&apos;t listen in just one app anymore. Apple Music on your commute, YouTube Music at 1 AM, Spotify with friends.
              </p>
              <p>
                No single streaming service will ever stitch those together — so we built a way to combine all of them into one honest year-in-review.
              </p>
              <p className="text-white/55">
                Every file you drop is unzipped and parsed right inside your browser. Only the finished summary is saved if you choose to share a link.
              </p>
            </div>

            <div className="grid gap-10 sm:grid-cols-2">
              <div>
                <h3 className="mb-3 text-[15px] font-semibold text-white">
                  What gets counted
                </h3>
                <div className="space-y-1 font-mono text-[13px] leading-[2.2] text-white/75">
                  {[
                    "Minutes & play counts",
                    "Top artists, songs & albums",
                    "Hourly & weekly rhythm",
                    "Streaks & monthly eras",
                    "Cross-platform split",
                  ].map((label) => (
                    <div key={label} className="leader-row">
                      <span>{label}</span>
                      <i className="dots-fill" />
                      <span className="text-white">counted</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="mb-3 text-[15px] font-semibold text-white">
                  What never leaves your device
                </h3>
                <div className="space-y-1 font-mono text-[13px] leading-[2.2] text-white/50">
                  {[
                    "Raw export ZIPs & CSVs",
                    "Passwords or logins",
                    "IP addresses & devices",
                    "Non-music YT videos",
                    "Email or Apple ID",
                  ].map((label) => (
                    <div key={label} className="leader-row">
                      <span>{label}</span>
                      <i className="dots-fill" />
                      <span className="text-white/35">never</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: CLEAN TYPOGRAPHIC CLOSER */}
        <section className="mx-auto max-w-[1160px] border-t border-white/[0.08] px-5 py-[clamp(72px,10vw,124px)] text-center sm:px-6">
          <div className="font-serif text-[clamp(56px,10vw,112px)] leading-none tracking-tight text-white">
            Wrapped <span className="italic text-white/60">&apos;26</span>
          </div>
          <p className="mx-auto mt-6 max-w-[30ch] text-[clamp(18px,2vw,21px)] text-white/55">
            Your turn. Drop your files and see your real year in sound.
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <button
              type="button"
              onClick={scrollToHow}
              className="inline-flex h-[52px] items-center justify-center gap-2 rounded-full bg-white px-7 text-[16px] font-medium text-black transition hover:bg-white/90"
            >
              Get your 2026
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </main>

      {/* Minimal Editorial Footer */}
      <footer className="border-t border-white/[0.08] py-7 text-[14px] text-white/45">
        <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-4 px-5 sm:px-6">
          <span>Music Wrapped 2026</span>
          <div className="flex items-center gap-4">
            <Link href="/w/demo-2026" className="transition hover:text-white">
              Example Wrapped
            </Link>
            <span>·</span>
            <Link
              href="/compare/demo-2026/maya-2026"
              className="transition hover:text-white"
            >
              Friend Blend
            </Link>
            <span>·</span>
            <a href="#privacy" className="transition hover:text-white">
              Privacy
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
