"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Check, Link2, Pause, Play } from "lucide-react";
import type { CompatibilityReport, WrappedReport } from "@/lib/types";
import { useAudioPreview } from "./AudioPreviewContext";
import { Logo, SiteFooter } from "@/components/site/Site";
import { fmt } from "@/lib/format";

interface CompareViewProps {
  compatibility: CompatibilityReport;
  reportA: WrappedReport;
  reportB: WrappedReport;
}

function Img({ src, alt, className = "" }: { src?: string; alt: string; className?: string }) {
  const [err, setErr] = useState(false);
  if (!src || err)
    return (
      <div className={`flex items-center justify-center bg-ink-2 text-paper/70 ${className}`}>
        <span className="display text-[20px]">{alt.slice(0, 1)}</span>
      </div>
    );
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} onError={() => setErr(true)} className={`object-cover ${className}`} />;
}

function Head({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div className="mb-8 border-t-2 border-ink pt-5">
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink/55">{kicker}</p>
      <h2 className="display mt-3 text-[40px] sm:text-[60px]">{title}</h2>
    </div>
  );
}

export function CompareView({ compatibility: c, reportA, reportB }: CompareViewProps) {
  const router = useRouter();
  const { currentTrack, isPlaying, toggleTrack } = useAudioPreview();
  const [other, setOther] = useState("");
  const [copied, setCopied] = useState(false);
  const first = (n: string) => n.split(/\s+/)[0] || n;
  const A = first(c.nameA);
  const B = first(c.nameB);

  const copy = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const swap = () => {
    const slug = other.trim().split("/w/").pop()?.split(/[?#/]/)[0];
    if (slug) router.push(`/compare/${c.slugA}/${slug}`);
  };

  const rows = [
    ["Minutes", c.statsComparison.minutesA, c.statsComparison.minutesB, (v: number) => fmt(v)],
    ["Longest streak", c.statsComparison.streakA, c.statsComparison.streakB, (v: number) => `${v}d`],
    ["Top-5 loyalty", c.statsComparison.loyaltyA, c.statsComparison.loyaltyB, (v: number) => `${v}%`],
  ] as const;

  const PlaySmall = ({ t }: { t: { track: string; artist: string; artworkUrl?: string; previewUrl?: string } }) => {
    if (!t.previewUrl) return null;
    const active = currentTrack?.previewUrl === t.previewUrl && isPlaying;
    return (
      <button
        type="button"
        onClick={() => toggleTrack({ title: t.track, artist: t.artist, artworkUrl: t.artworkUrl, previewUrl: t.previewUrl! })}
        aria-label={active ? "Pause" : `Play ${t.track}`}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${active ? "bg-lime" : "bg-ink/[0.06] hover:bg-ink hover:text-paper"}`}
      >
        {active ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />}
      </button>
    );
  };

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between px-4 sm:px-6">
          <Logo />
          <button
            type="button"
            onClick={copy}
            className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-[14px] font-medium text-paper"
          >
            {copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-[1240px] px-4 pb-16 pt-12 sm:px-6 sm:pt-16">
        <div className="grid items-end gap-10 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink/55">Taste match · {c.year}</p>
            <h1 className="display mt-4 text-[76px] sm:text-[140px]">
              {A} <span className="text-ink/30">×</span> {B}
            </h1>
            <p className="mt-6 max-w-[560px] text-[19px] leading-relaxed text-ink/75">{c.summary}</p>
          </div>
          <div className="rounded-[24px] bg-lime p-6 sm:p-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink/60">Match</p>
            <div className="display mt-2 text-[120px] leading-none tnum sm:text-[160px]">{c.score}%</div>
            <p className="display-normal mt-2 text-[26px]">{c.verdict}</p>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-2 gap-3 sm:gap-6">
          {[
            [reportA, A],
            [reportB, B],
          ].map(([r, name]) => {
            const rep = r as WrappedReport;
            const top = rep.topArtists[0];
            return (
              <Link
                key={name as string}
                href={`/w/${rep.slug ?? ""}?view=dashboard`}
                className="group relative overflow-hidden rounded-[20px] bg-ink text-paper"
              >
                <Img src={top?.artworkUrl} alt={top?.artist ?? (name as string)} className="aspect-[4/5] w-full grayscale contrast-125 sm:aspect-[16/10]" />
                <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/30 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6">
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-paper/60">{name as string}’s #1</p>
                  <p className="display mt-1 text-[30px] sm:text-[52px]">{top?.artist ?? "—"}</p>
                  <p className="mt-1 text-[13px] text-paper/60 tnum">{fmt(rep.headline.totalMinutes)} minutes</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Shared */}
      <section className="mx-auto grid max-w-[1240px] gap-14 px-4 pb-16 sm:px-6 lg:grid-cols-2">
        <div>
          <Head kicker="In common" title={`${c.sharedArtists.length} shared artists`} />
          {c.sharedArtists.length === 0 && <p className="text-ink/60">No overlap yet. Swap some songs below.</p>}
          <ul>
            {c.sharedArtists.slice(0, 8).map((s) => {
              const max = Math.max(s.minutesA, s.minutesB, 1);
              return (
                <li key={s.artist} className="grid grid-cols-[44px_1fr] items-center gap-3 border-b border-line py-3">
                  <Img src={s.artworkUrl} alt={s.artist} className="h-11 w-11 rounded-full" />
                  <div className="min-w-0">
                    <div className="truncate text-[16px] font-semibold">{s.artist}</div>
                    <div className="mt-1.5 grid grid-cols-[28px_1fr] items-center gap-x-2 gap-y-1 font-mono text-[11px] text-ink/50">
                      <span>{A.slice(0, 3)}</span>
                      <div className="h-1.5 rounded-full bg-ink" style={{ width: `${(s.minutesA / max) * 100}%` }} />
                      <span>{B.slice(0, 3)}</span>
                      <div className="h-1.5 rounded-full bg-tomato" style={{ width: `${(s.minutesB / max) * 100}%` }} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <Head kicker="Both on repeat" title={`${c.sharedTracks.length} shared songs`} />
          {c.sharedTracks.length === 0 && <p className="text-ink/60">No songs in common. That’s what the swap is for.</p>}
          <ul>
            {c.sharedTracks.slice(0, 8).map((t) => (
              <li key={`${t.track}-${t.artist}`} className="grid grid-cols-[48px_1fr_auto] items-center gap-3 border-b border-line py-3">
                <Img src={t.artworkUrl} alt={t.track} className="h-12 w-12 rounded-[6px]" />
                <div className="min-w-0">
                  <div className="truncate text-[16px] font-semibold">{t.track}</div>
                  <div className="truncate text-[13px] text-ink/55">
                    {t.artist} · {A} {t.playsA}× · {B} {t.playsB}×
                  </div>
                </div>
                <PlaySmall t={t} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Head to head */}
      <section className="mx-auto grid max-w-[1240px] gap-14 px-4 pb-16 sm:px-6 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <Head kicker="Head to head" title="Who listened harder?" />
          <div className="mb-3 grid grid-cols-[1fr_120px_1fr] text-[13px] font-semibold">
            <span className="text-right">{A}</span>
            <span />
            <span className="text-tomato">{B}</span>
          </div>
          {rows.map(([label, a, b, f]) => {
            const max = Math.max(a, b, 1);
            return (
              <div key={label} className="grid grid-cols-[1fr_120px_1fr] items-center gap-3 border-b border-line py-4">
                <div className="flex items-center justify-end gap-2">
                  <span className="font-mono text-[13px] tnum">{f(a)}</span>
                  <div className="h-3 rounded-l-full bg-ink" style={{ width: `${(a / max) * 70}%` }} />
                </div>
                <span className="text-center text-[13px] text-ink/60">{label}</span>
                <div className="flex items-center gap-2">
                  <div className="h-3 rounded-r-full bg-tomato" style={{ width: `${(b / max) * 70}%` }} />
                  <span className="font-mono text-[13px] tnum">{f(b)}</span>
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex flex-col justify-between rounded-[24px] bg-ink p-6 text-paper sm:p-8">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-paper/50">Body clocks</p>
            <p className="display mt-3 text-[48px]">
              {c.circadianMatch.hourDiff <= 2 ? "Same clock." : `${c.circadianMatch.hourDiff} hours apart.`}
            </p>
            <p className="mt-3 text-[15px] leading-relaxed text-paper/70">{c.circadianMatch.label}</p>
          </div>
          <dl className="mt-8 space-y-2 text-[14px]">
            {[
              [A, c.circadianMatch.personaA],
              [B, c.circadianMatch.personaB],
            ].map(([n, p]) => (
              <div key={n} className="flex justify-between border-t border-paper/15 pt-2">
                <dt className="text-paper/55">{n}</dt>
                <dd>{p}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Swap */}
      <section className="mx-auto grid max-w-[1240px] gap-14 px-4 pb-20 sm:px-6 lg:grid-cols-2">
        {[
          [`${B} should hear`, `From ${A}’s year`, c.recommendAtoB],
          [`${A} should hear`, `From ${B}’s year`, c.recommendBtoA],
        ].map(([title, kicker, tracks]) => (
          <div key={title as string}>
            <Head kicker={kicker as string} title={title as string} />
            <ul>
              {(tracks as CompatibilityReport["recommendAtoB"]).map((t) => (
                <li key={`${t.track}-${t.artist}`} className="grid grid-cols-[48px_1fr_auto] items-center gap-3 border-b border-line py-3">
                  <Img src={t.artworkUrl} alt={t.track} className="h-12 w-12 rounded-[6px]" />
                  <div className="min-w-0">
                    <div className="truncate text-[16px] font-semibold">{t.track}</div>
                    <div className="truncate text-[13px] text-ink/55">{t.artist}</div>
                  </div>
                  <PlaySmall t={t} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      {/* Another */}
      <section className="bg-ink text-paper">
        <div className="mx-auto grid max-w-[1240px] gap-8 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:items-end">
          <h2 className="display text-[48px] sm:text-[72px]">Compare {A} with someone else.</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              swap();
            }}
            className="flex gap-2"
          >
            <input
              value={other}
              onChange={(e) => setOther(e.target.value)}
              placeholder="Paste a Wrapped link"
              className="min-w-0 flex-1 rounded-full border border-paper/20 bg-transparent px-5 py-4 text-[16px] outline-none placeholder:text-paper/30 focus:border-lime"
            />
            <button type="submit" className="inline-flex items-center gap-2 rounded-full bg-lime px-6 py-4 font-semibold text-ink">
              Go <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
