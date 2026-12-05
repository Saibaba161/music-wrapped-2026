"use client";

import { AppIcon, AppIconStack } from "@/components/AppIcon";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { WrappedReport } from "@/lib/types";
import { CARD_LABELS, StoryCard, getCardIds, type CardId } from "@/components/cards/StoryCards";
import { YearWaveform } from "@/components/YearWaveform";
import { SiteFooter, SiteNav } from "@/components/site/Site";
import { fmt, shortDate } from "@/lib/format";
import { APPS } from "@/lib/apps";

/* ------------------------------ Hero deck ------------------------------ */

function HeroDeck({ report }: { report: WrappedReport }) {
  const deck: CardId[] = (["minutes", "artist", "eras", "songs", "clock", "apps"] as CardId[]).filter((c) =>
    getCardIds(report).includes(c)
  );
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = deck.length;

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setActive((a) => (a + 1) % n), 3400);
    return () => clearInterval(t);
  }, [paused, n]);

  return (
    <div
      className="relative mx-auto w-[min(76vw,330px)] lg:w-[360px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="relative aspect-[9/16]">
        {deck.map((id, i) => {
          const pos = (i - active + n) % n;
          const leaving = pos === n - 1;
          const visible = pos <= 2;
          return (
            <motion.div
              key={id}
              role="button"
              tabIndex={pos === 0 ? 0 : -1}
              aria-label={`Next card (${CARD_LABELS[id]})`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setActive((a) => (a + 1) % n);
              }}
              onClick={() => setActive((a) => (a + 1) % n)}
              className="absolute inset-0 block cursor-pointer overflow-hidden rounded-[18px] text-left shadow-[0_30px_80px_-30px_rgba(13,13,15,0.55)]"
              style={{ zIndex: n - pos, transformOrigin: "50% 100%" }}
              initial={false}
              animate={
                leaving
                  ? { x: "-70%", rotate: -14, opacity: 0, scale: 0.96 }
                  : {
                      x: `${pos * 9}%`,
                      y: `${pos * -1.5}%`,
                      rotate: pos * 5,
                      scale: 1 - pos * 0.05,
                      opacity: visible ? 1 : 0,
                    }
              }
              transition={{ type: "spring", stiffness: 160, damping: 22 }}
            >
              <StoryCard id={id} report={report} />
            </motion.div>
          );
        })}
      </div>
      <div className="mt-6 flex items-center justify-center gap-1.5">
        {deck.map((id, i) => (
          <button
            key={id}
            type="button"
            aria-label={`Show ${CARD_LABELS[id]}`}
            onClick={() => setActive(i)}
            className={`h-1.5 rounded-full transition-all ${i === active ? "w-6 bg-ink" : "w-1.5 bg-ink/25"}`}
          />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------ Card rail ------------------------------ */

function CardRail({ report }: { report: WrappedReport }) {
  const ids = getCardIds(report);
  const railRef = useRef<HTMLDivElement | null>(null);
  const scroll = (dir: 1 | -1) =>
    railRef.current?.scrollBy({ left: dir * (railRef.current.clientWidth * 0.8), behavior: "smooth" });

  return (
    <section id="example" className="scroll-mt-16 bg-ink py-20 text-paper sm:py-28">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-paper/55">What you get</p>
            <h2 className="display mt-4 text-[56px] sm:text-[88px]">
              {ids.length} cards.
              <br />
              <span className="text-lime">Every one is yours.</span>
            </h2>
            <p className="mt-5 max-w-[460px] text-[17px] leading-relaxed text-paper/70">
              Built from your real plays, across every app. Each one saves as a sharp 1080×1920 image for your
              story.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => scroll(-1)}
              aria-label="Scroll back"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-paper/20 transition hover:bg-paper/10"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => scroll(1)}
              aria-label="Scroll forward"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-paper/20 transition hover:bg-paper/10"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
      <div
        ref={railRef}
        className="no-scrollbar mt-12 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:gap-5 sm:px-[max(24px,calc((100vw-1240px)/2+24px))]"
      >
        {ids.map((id, i) => (
          <figure key={id} className="w-[64vw] max-w-[270px] shrink-0 snap-start">
            <div className="overflow-hidden rounded-[14px]">
              <StoryCard id={id} report={report} />
            </div>
            <figcaption className="mt-3 flex gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-paper/55">
              <span className="tnum text-paper/35">{String(i + 1).padStart(2, "0")}</span>
              {CARD_LABELS[id]}
            </figcaption>
          </figure>
        ))}
        <div className="w-px shrink-0" />
      </div>
      <div className="mx-auto mt-10 max-w-[1240px] px-4 sm:px-6">
        <Link
          href="/w/demo-2026"
          className="inline-flex items-center gap-2 rounded-full bg-paper px-5 py-3 text-[15px] font-medium text-ink transition hover:bg-lime"
        >
          Play Alex’s Wrapped <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}

/* ------------------------------ Waveform ------------------------------ */

function WaveSection({ report }: { report: WrappedReport }) {
  if (!report.daily?.length) return null;
  const s = report.streaks;
  return (
    <section className="mx-auto max-w-[1240px] px-4 py-20 sm:px-6 sm:py-28">
      <div className="grid gap-10 lg:grid-cols-[1fr_2fr] lg:gap-16">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink/55">Your year as a waveform</p>
          <h2 className="display mt-4 text-[52px] sm:text-[72px]">Every day of 2026. One bar each.</h2>
          <p className="mt-5 max-w-[380px] text-[17px] leading-relaxed text-ink/70">
            Taller means more minutes. Drag across it to find your loudest week, or press play and watch the year go
            by.
          </p>
          <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-line pt-6 lg:grid-cols-1 lg:gap-6">
            {[
              ["Days with music", fmt(report.headline.activeDays)],
              ["Longest streak", `${s.longestStreakDays} days`],
              ["Biggest day", s.biggestDay ? shortDate(s.biggestDay.date) : "—"],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-[13px] text-ink/55">{k}</dt>
                <dd className="display mt-1 text-[30px] sm:text-[40px] tnum">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="rounded-[24px] bg-paper-2 p-5 sm:p-8">
          <YearWaveform report={report} />
          <p className="mt-6 border-t border-line pt-4 text-[13px] text-ink/55">
            Sample: Alex, who listens on Apple Music, YouTube Music and Spotify. You get this chart for your own year.
          </p>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ How long ------------------------------ */

function HowSection() {
  return (
    <section id="how" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto max-w-[1240px] px-4 py-20 sm:px-6 sm:py-28">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink/55">How it works</p>
        <h2 className="display mt-4 max-w-[900px] text-[52px] sm:text-[80px]">
          Getting your history is the hard part. <span className="mark">We walk you through it.</span>
        </h2>
        <p className="mt-6 max-w-[560px] text-[17px] leading-relaxed text-ink/70">
          No app lets another app read your full listening history. But every app has to give you a copy when you ask.
          Here’s how long each one takes.
        </p>

        <div className="mt-14 border-t-2 border-ink">
          {APPS.map((app) => (
            <Link
              key={app.id}
              href={`/start?app=${app.id}`}
              className="group grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 border-b border-line py-6 transition hover:bg-paper-2 sm:grid-cols-[280px_1fr_160px_40px] sm:px-3"
            >
              <div className="flex items-center gap-3">
                {app.id === "other" ? (
                  <AppIconStack platforms={["tidal", "deezer", "soundcloud"]} size={30} />
                ) : (
                  <AppIcon app={app.id} size={30} />
                )}
                <span className="display-normal text-[24px] sm:text-[28px]">{app.name}</span>
              </div>
              <div className="order-3 col-span-2 text-[15px] leading-relaxed text-ink/70 sm:order-none sm:col-span-1">
                {app.how}
              </div>
              <div className="text-right font-mono text-[13px] uppercase tracking-[0.08em] sm:text-left">
                {app.wait}
              </div>
              <ArrowUpRight className="hidden h-5 w-5 text-ink/40 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ink sm:block" />
            </Link>
          ))}
        </div>

        <div className="mt-10 flex flex-col gap-5 rounded-[20px] bg-ink p-6 text-paper sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <p className="max-w-[640px] text-[17px] leading-relaxed">
            <span className="font-semibold text-lime">Tip:</span> Spotify and Apple’s full history take a few days.
            Ask for them now, start with the fast ones, and we’ll put a reminder in your calendar for when the rest
            arrive.
          </p>
          <Link
            href="/start"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-lime px-6 py-3.5 text-[15px] font-semibold text-ink transition hover:brightness-95"
          >
            Start now <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ Privacy ------------------------------ */

function PrivacySection() {
  const uses = [
    "Song, artist and album names",
    "When each play happened",
    "How long you listened",
    "Which app it came from",
  ];
  const never = [
    "Your passwords or logins",
    "Your files (they’re opened in your browser)",
    "Searches, likes, messages, payments",
    "Your name, unless you type one",
  ];
  return (
    <section id="privacy" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto grid max-w-[1240px] gap-12 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink/55">Privacy</p>
          <h2 className="display mt-4 text-[52px] sm:text-[72px]">We read your plays. Nothing else.</h2>
          <p className="mt-6 max-w-[460px] text-[17px] leading-relaxed text-ink/70">
            Your export is unzipped and read right in your browser. Only the list of plays is used to build your
            Wrapped, and it’s saved only when you make a share link.
          </p>
        </div>
        <div className="grid gap-8 sm:grid-cols-2">
          {[
            ["What we use", uses, "#0d0d0f"],
            ["What we never see", never, "#ff4a1c"],
          ].map(([title, items, color]) => (
            <div key={title as string}>
              <h3 className="border-b-2 border-ink pb-3 text-[15px] font-semibold">{title as string}</h3>
              <ul>
                {(items as string[]).map((it) => (
                  <li key={it} className="flex items-start gap-3 border-b border-line py-3.5 text-[15px]">
                    <span className="mt-[7px] h-2 w-2 shrink-0 rounded-full" style={{ background: color as string }} />
                    {it}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ FAQ ------------------------------ */

const FAQ: [string, string][] = [
  ["Is it free?", "Yes. No account, no sign-up, no catch."],
  [
    "Why can’t I just log in?",
    "Spotify and YouTube don’t let other apps read your full listening history, and Apple only shares your top songs. Your data export is the only way to get every play with a time stamp. It’s your data, and every app has to give it to you.",
  ],
  [
    "Can I combine apps?",
    "That’s the point. Add as many as you like. If the same song shows up twice at the same moment (say, Last.fm scrobbled a Spotify play), we count it once.",
  ],
  [
    "I only use an iPhone.",
    "Ask Apple for your data at privacy.apple.com. It takes a few days, and we’ll remind you. If you use Last.fm, you can start right now: your scrobbles download in about a minute.",
  ],
  ["Which dates count?", "January 1, 2026 to today. Exports include older years too, but we only count 2026."],
];

function FaqSection() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="border-t border-line">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[1fr_1.2fr]">
        <h2 className="display text-[52px] sm:text-[72px]">Questions.</h2>
        <div className="border-t-2 border-ink">
          {FAQ.map(([q, a], i) => (
            <div key={q} className="border-b border-line">
              <button
                type="button"
                onClick={() => setOpen(open === i ? null : i)}
                className="flex w-full items-center justify-between gap-6 py-5 text-left text-[18px] font-medium"
                aria-expanded={open === i}
              >
                {q}
                <Plus className={`h-5 w-5 shrink-0 transition-transform ${open === i ? "rotate-45" : ""}`} />
              </button>
              <div
                className={`grid transition-all duration-300 ${open === i ? "grid-rows-[1fr] pb-5" : "grid-rows-[0fr]"}`}
              >
                <p className="overflow-hidden text-[16px] leading-relaxed text-ink/70">{a}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ Page ------------------------------ */

export function Landing({ sampleReport }: { sampleReport: WrappedReport }) {
  return (
    <div className="min-h-screen">
      <SiteNav />

      {/* Hero */}
      <section className="mx-auto grid max-w-[1240px] items-center gap-14 px-4 pb-20 pt-10 sm:px-6 sm:pt-16 lg:grid-cols-[1.25fr_1fr] lg:gap-10 lg:pb-28">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-ink/60">
            {APPS.slice(0, 4).map((a) => (
              <span key={a.id} className="inline-flex items-center gap-1.5">
                <AppIcon app={a.id} size={18} />
                {a.name}
              </span>
            ))}
          </div>
          <h1 className="display mt-6 text-[76px] sm:text-[120px] lg:text-[136px]">
            Your year
            <br />
            in music.
            <br />
            <span className="mark">All of it.</span>
          </h1>
          <p className="mt-7 max-w-[540px] text-[18px] leading-relaxed text-ink/75 sm:text-[19px]">
            Spotify Wrapped only counts Spotify. Apple Replay only counts Apple. Bring your history from every app you
            use and get one Wrapped: real minutes, real top songs, and the hours you actually listen.
          </p>

          <div className="mt-10">
            <p className="text-[14px] font-semibold">Start with the app you use most</p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {APPS.slice(0, 4).map((a) => (
                <Link
                  key={a.id}
                  href={`/start?app=${a.id}`}
                  className="group relative flex min-h-[104px] flex-col justify-between rounded-[16px] border border-line bg-white/60 p-4 transition hover:-translate-y-0.5 hover:border-ink hover:bg-white"
                >
                  <AppIcon app={a.id} size={36} />
                  <span>
                    <span className="block text-[15px] font-semibold leading-tight">{a.name}</span>
                    <span className="mt-1 block text-[12px] text-ink/55">{a.fastest}</span>
                  </span>
                  <ArrowUpRight className="absolute right-3 top-3 h-4 w-4 text-ink/30 transition group-hover:text-ink" />
                </Link>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[14px]">
              <Link href="/w/demo-2026" className="inline-flex items-center gap-1.5 font-medium underline-offset-4 hover:underline">
                See an example first <ArrowRight className="h-4 w-4" />
              </Link>
              <span className="text-ink/50">Free. No account needed.</span>
            </div>
          </div>
        </div>

        <div className="relative">
          <HeroDeck report={sampleReport} />
          <p className="mt-3 text-center font-mono text-[11px] uppercase tracking-[0.14em] text-ink/45">
            Sample · tap to flip
          </p>
        </div>
      </section>

      <CardRail report={sampleReport} />
      <WaveSection report={sampleReport} />
      <HowSection />
      <PrivacySection />
      <FaqSection />

      {/* Closing */}
      <section className="bg-lime">
        <div className="mx-auto flex max-w-[1240px] flex-col items-start gap-8 px-4 py-20 sm:px-6 sm:py-28 lg:flex-row lg:items-end lg:justify-between">
          <h2 className="display text-[84px] sm:text-[150px]">
            Make your
            <br />
            2026.
          </h2>
          <Link
            href="/start"
            className="inline-flex items-center gap-3 rounded-full bg-ink px-8 py-5 text-[18px] font-semibold text-paper transition hover:bg-ink-2"
          >
            Start, it’s free <ArrowRight className="h-5 w-5" />
          </Link>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
