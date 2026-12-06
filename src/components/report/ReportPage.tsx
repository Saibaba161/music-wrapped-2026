"use client";

import { AppIcon } from "@/components/AppIcon";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowRight, Pause, Play, Share } from "lucide-react";
import { motion } from "framer-motion";
import type { WrappedReport } from "@/lib/types";
import type { MusicPlatform } from "@/lib/types";
import { Logo, SiteFooter } from "@/components/site/Site";
import { StoryCard, getCardIds, rankingsOnly, CARD_LABELS, type CardId } from "@/components/cards/StoryCards";
import { YearWaveform } from "@/components/YearWaveform";
import { FullYearCard } from "@/components/FullYearCard";
import { useAudioPreview } from "@/components/AudioPreviewContext";
import { DAY_NAMES, MONTHS, firstName, fmt, hourLabel, shortDate, songTitle, albumTitle } from "@/lib/format";

/* ------------------------------ helpers ------------------------------ */

function Img({ src, alt, className = "" }: { src?: string; alt: string; className?: string }) {
  const [err, setErr] = useState(false);
  if (!src || err)
    return (
      <div className={`flex items-center justify-center bg-ink-2 text-paper/70 ${className}`} aria-label={alt}>
        <span className="display text-[18px]">{alt.slice(0, 1).toUpperCase()}</span>
      </div>
    );
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" onError={() => setErr(true)} className={`object-cover ${className}`} />;
}

function Section({
  id,
  kicker,
  title,
  aside,
  children,
  className = "",
}: {
  id?: string;
  kicker: string;
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.section
      id={id}
      initial={{ opacity: 0, y: 36 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className={`mx-auto max-w-[1240px] scroll-mt-20 px-4 py-14 sm:px-6 sm:py-24 ${className}`}
    >
      <div className="mb-8 flex flex-col justify-between gap-4 sm:mb-10 sm:flex-row sm:items-end">
        <div>
          <p className="font-medium text-[13px] text-ink/55">{kicker}</p>
          <h2 className="display mt-3 text-[44px] sm:text-[68px]">{title}</h2>
        </div>
        {aside}
      </div>
      {children}
    </motion.section>
  );
}

function PlayBtn({
  track,
  size = "md",
}: {
  track?: { title: string; artist: string; artworkUrl?: string; previewUrl?: string };
  size?: "sm" | "md";
}) {
  const { currentTrack, isPlaying, toggleTrack } = useAudioPreview();
  if (!track?.previewUrl) return <span className={size === "sm" ? "w-8" : "w-10"} />;
  const active = currentTrack?.previewUrl === track.previewUrl && isPlaying;
  return (
    <button
      type="button"
      onClick={() => toggleTrack({ ...track, previewUrl: track.previewUrl! })}
      aria-label={active ? `Pause ${track.title}` : `Play ${track.title}`}
      className={`flex shrink-0 items-center justify-center rounded-full transition ${
        active ? "bg-lime text-ink" : "bg-ink/[0.06] text-ink hover:bg-ink hover:text-paper"
      } ${size === "sm" ? "h-8 w-8" : "h-10 w-10"}`}
    >
      {active ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />}
    </button>
  );
}

function Dot({ platform }: { platform: MusicPlatform }) {
  return <AppIcon platform={platform} size={16} />;
}

/* ------------------------------ page ------------------------------ */

export function ReportPage({
  report,
  isSample,
  onPlayStory,
  onShare,
}: {
  report: WrappedReport;
  isSample?: boolean;
  onPlayStory: () => void;
  onShare: (card?: CardId) => void;
}) {
  const h = report.headline;
  const covers = useMemo(() => {
    const seen = new Set<string>();
    return [...report.topAlbums.map((a) => a.artworkUrl), ...report.topTracks.map((t) => t.artworkUrl)]
      .filter((u): u is string => Boolean(u) && !seen.has(u!) && (seen.add(u!), true))
      .slice(0, 9);
  }, [report]);
  const topArtist = report.topArtists[0];
  const maxArtistMin = Math.max(...report.topArtists.map((a) => a.minutes), 1);
  const clock = report.listeningClock;
  const clockMax = Math.max(...clock.matrix.flat(), 1);
  const peakMonth = report.monthlyEras.reduce((a, b) => (b.minutes > a.minutes ? b : a), report.monthlyEras[0]);
  const cards = getCardIds(report);
  const ranked = rankingsOnly(report);
  // One app means every row would carry the same badge
  const multiApp = report.platforms.length > 1;
  const theirSongs = topArtist
    ? report.topTracks.filter((t) => t.artist.toLowerCase().includes(topArtist.artist.toLowerCase()))
    : [];


  return (
    <div className="min-h-screen">
      {/* Nav */}
      <header className="sticky top-0 z-30 bg-paper/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-3 px-4 sm:px-6">
          <Logo />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPlayStory}
              className="hidden items-center gap-2 rounded-full border border-line px-4 py-2 text-[14px] font-medium transition hover:border-ink sm:inline-flex"
            >
              <Play className="h-3.5 w-3.5 fill-current" /> Play story
            </button>
            <button
              type="button"
              onClick={() => onShare()}
              className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-[14px] font-medium text-paper transition hover:bg-ink-2"
            >
              <Share className="h-3.5 w-3.5" /> Share
            </button>
          </div>
        </div>
      </header>

      {isSample && (
        <div className="bg-lime">
          <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-4 py-2.5 text-[14px] sm:px-6">
            <span>
              <b>This is a sample.</b> <span className="hidden sm:inline">Alex listens on three apps.</span>
            </span>
            <Link href="/start" className="inline-flex items-center gap-1 font-semibold underline-offset-4 hover:underline">
              Make yours <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}

      {/* Hero */}
      <section className="mx-auto grid max-w-[1240px] gap-12 px-4 pb-10 pt-12 sm:px-6 sm:pt-16 lg:grid-cols-[1.3fr_1fr] lg:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink/60">
            {report.platforms.map((p) => (
              <span key={p.platform} className="inline-flex items-center gap-1.5">
                <Dot platform={p.platform} /> {p.name}
              </span>
            ))}
          </div>
          <h1 className="display mt-5 text-[80px] sm:text-[150px]">
            {firstName(report.displayName)}
            <br />
            <span className="mark">{report.year}.</span>
          </h1>
          <p className="mt-6 max-w-[520px] text-[19px] leading-relaxed text-ink/75">
            {ranked
              ? `${report.topArtists[0]?.artist ?? "Your #1"} at the top, “${songTitle(report.topTracks[0]?.track)}” on repeat${
                  report.topGenres[0] ? `, and a lot of ${report.topGenres[0].name}` : ""
                }.`
              : report.persona.tagline || report.persona.editorialNotes}
          </p>
          <div className="mt-8 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onPlayStory}
              className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3.5 text-[15px] font-semibold text-paper transition hover:bg-ink-2"
            >
              <Play className="h-4 w-4 fill-current" /> Play your story
            </button>
            <button
              type="button"
              onClick={() => onShare("summary")}
              className="inline-flex items-center gap-2 rounded-full border border-ink px-6 py-3.5 text-[15px] font-semibold transition hover:bg-ink hover:text-paper"
            >
              Save your cards
            </button>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          {covers.map((c, i) => (
            <Img key={c} src={c} alt={`Cover ${i + 1}`} className="aspect-square w-full" />
          ))}
        </div>
      </section>

      {/* Stat strip */}
      {ranked ? (
        <section className="mx-auto max-w-[1240px] px-4 sm:px-6">
          {/* The maker sees how to get the rest; visitors see what these rankings are */}
          <FullYearCard report={report} />
          <p className="mt-3 text-[13px] text-ink/50">Ranked by Apple Music Replay, for the whole of {report.year}.</p>
        </section>
      ) : (
      <section className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["Minutes", fmt(h.totalMinutes)],
            ["Hours", fmt(h.totalHours)],
            ["Plays", fmt(h.totalPlays)],
            ["Artists", fmt(h.uniqueArtists)],
            ["Songs", fmt(h.uniqueTracks)],
            ["Days with music", fmt(h.activeDays)],
          ].map(([k, v], i) => (
            <motion.div
              key={k}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.05, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="rounded-[20px] bg-white/65 px-4 py-4 sm:px-5"
            >
              <dt className="text-[13px] text-ink/55">{k}</dt>
              <dd className="display mt-1 text-[36px] tnum sm:text-[48px]">{v}</dd>
            </motion.div>
          ))}
        </dl>
        {h.estimatedFlag && (
          <p className="mt-3 text-[13px] text-ink/50">
            Some numbers are estimates. Library exports and YouTube history don’t record exactly how long each song
            played.
          </p>
        )}
      </section>
      )}

      {/* Artists */}
      {topArtist && (
        <Section kicker="Top artists" title="Who you kept coming back to.">
          <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
            <div className="relative overflow-hidden rounded-[20px] bg-ink text-paper">
              <div className="relative aspect-square">
                <Img src={topArtist.artworkUrl} alt={topArtist.artist} className="h-full w-full grayscale contrast-125" />
                <div className="absolute inset-0 bg-lime mix-blend-multiply" />
                <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink to-transparent" />
                <span className="absolute left-4 top-4 bg-ink px-2 py-1 font-medium text-[13px] text-lime">
                  No. 1
                </span>
              </div>
              <div className="-mt-20 relative p-6">
                <div className="display text-[56px] sm:text-[72px]">{topArtist.artist}</div>
                <div className="mt-3 flex items-center justify-between gap-4">
                  {ranked ? (
                    <p className="text-[15px] text-paper/70">
                      <span className="tnum font-semibold text-paper">{theirSongs.length}</span> of your top{" "}
                      {report.topTracks.length} songs
                      {theirSongs[0] ? <> · highest “{songTitle(theirSongs[0].track)}”</> : null}
                    </p>
                  ) : (
                    <p className="text-[15px] text-paper/70">
                      <span className="tnum font-semibold text-paper">{fmt(topArtist.minutes)}</span> minutes ·{" "}
                      <span className="tnum">{fmt(topArtist.plays)}</span> plays
                      {topArtist.topTrack ? <> · mostly “{songTitle(topArtist.topTrack)}”</> : null}
                    </p>
                  )}
                </div>
              </div>
            </div>
            <ol>
              {report.topArtists.slice(1, 10).map((a) => (
                <li
                  key={a.artist}
                  className={`-mx-2 grid items-center gap-3 rounded-[16px] px-2 py-2.5 transition-colors hover:bg-white/70 active:bg-white/70 ${ranked ? "grid-cols-[36px_44px_1fr]" : "grid-cols-[36px_44px_1fr_auto]"}`}
                >
                  <span className="display text-[26px] tnum">{a.rank}</span>
                  <Img src={a.artworkUrl} alt={a.artist} className="h-11 w-11 rounded-full" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[17px] font-semibold">{a.artist}</span>
                      {multiApp && <Dot platform={a.dominantPlatform} />}
                    </div>
                    {!ranked && (
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-ink/[0.07]">
                        <div className="h-full rounded-full bg-ink" style={{ width: `${(a.minutes / maxArtistMin) * 100}%` }} />
                      </div>
                    )}
                  </div>
                  {!ranked && <span className="w-[72px] text-right font-mono text-[13px] tnum text-ink/60">{fmt(a.minutes)}m</span>}
                </li>
              ))}
            </ol>
          </div>
        </Section>
      )}

      {/* Songs */}
      <Section kicker="Top songs" title="On repeat.">
        <ol className="grid gap-x-10 lg:grid-cols-2">
          {report.topTracks.slice(0, 10).map((t) => (
            <li
              key={`${t.track}-${t.artist}`}
              className={`-mx-2 grid items-center gap-3 rounded-[16px] px-2 py-2.5 transition-colors hover:bg-white/70 active:bg-white/70 ${ranked ? "grid-cols-[32px_56px_1fr_auto]" : "grid-cols-[32px_56px_1fr_auto_auto]"}`}
            >
              <span className="display text-[26px] tnum">{t.rank}</span>
              <Img src={t.artworkUrl} alt={t.album || t.track} className="h-14 w-14 rounded-[6px]" />
              <div className="min-w-0">
                <div className="line-clamp-2 text-[16px] font-semibold leading-snug sm:truncate">{songTitle(t.track)}</div>
                <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[14px] text-ink/55">
                  {multiApp && <Dot platform={t.dominantPlatform} />}
                  <span className="truncate">{t.artist}</span>
                </div>
              </div>
              {!ranked && <span className="font-mono text-[13px] tnum text-ink/60">{fmt(t.plays)}×</span>}
              <PlayBtn track={{ title: t.track, artist: t.artist, artworkUrl: t.artworkUrl, previewUrl: t.previewUrl }} size="sm" />
            </li>
          ))}
        </ol>
      </Section>

      {/* Albums */}
      {report.topAlbums.length >= 4 && (
        <Section kicker="Top albums" title="Front to back.">
          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 lg:grid-cols-6">
            {report.topAlbums.slice(0, 6).map((a) => (
              <figure key={`${a.album}-${a.artist}`} className="w-[62%] shrink-0 snap-start sm:w-auto">
                <div className="relative">
                  <Img src={a.artworkUrl} alt={a.album} className="aspect-square w-full rounded-[8px]" />
                  <span className="absolute left-2 top-2 flex h-7 min-w-7 items-center justify-center rounded-full bg-ink px-2 font-mono text-[12px] text-paper">
                    {a.rank}
                  </span>
                </div>
                <figcaption className="mt-3">
                  <div className="truncate text-[15px] font-semibold">{albumTitle(a.album)}</div>
                  <div className="truncate text-[13px] text-ink/55">
                    {a.artist}
                    {ranked ? "" : ` · ${fmt(a.minutes)}m`}
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        </Section>
      )}

      {/* Apps */}
      {!(ranked && report.platforms.length < 2) && (
      <Section kicker="Your apps" title="Where it happened.">
        <div className="flex h-16 w-full overflow-hidden rounded-[12px]">
          {report.platforms.map((p) => (
            <div
              key={p.platform}
              className="flex items-end p-3 font-mono text-[12px] text-white"
              style={{ flexGrow: Math.max(p.share, 2), background: p.color }}
              title={`${p.name} ${Math.round(p.share)}%`}
            >
              {p.share > 8 ? `${Math.round(p.share)}%` : ""}
            </div>
          ))}
        </div>
        <div className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {report.platforms.map((p) => (
            <div key={p.platform} className="rounded-[20px] bg-white/65 p-4">
              <div className="flex items-baseline justify-between">
                <span className="flex items-center gap-2 text-[17px] font-semibold">
                  <Dot platform={p.platform} /> {p.name}
                </span>
                <span className="display text-[44px] tnum">{Math.round(p.share)}%</span>
              </div>
              <p className="mt-1 font-mono text-[12px] tnum text-ink/55">
                {fmt(p.minutes)} min · {fmt(p.plays)} plays
              </p>
              <p className="mt-3 text-[15px] leading-relaxed text-ink/70">{p.insight}</p>
            </div>
          ))}
        </div>
      </Section>
      )}

      {/* When */}
      {clock.hasTimestamps && (
        <Section
          kicker="When you listen"
          title={`${clock.timeOfDayPersona}.`}
          aside={
            <p className="max-w-[320px] text-[15px] text-ink/65">
              Your loudest hour was <b className="text-ink">{hourLabel(clock.peakHour)}</b>, and{" "}
              {DAY_NAMES[clock.peakDay]}s were your biggest days.
            </p>
          }
        >
          <div className="overflow-x-auto">
            <div className="min-w-[640px]">
              {clock.matrix.map((row, d) => (
                <div key={d} className="grid grid-cols-[48px_repeat(24,1fr)] items-center gap-[3px] py-[1.5px]">
                  <span className="font-medium text-[13px] text-ink/50">{DAY_NAMES[d].slice(0, 3)}</span>
                  {row.map((v, hr) => (
                    <span
                      key={hr}
                      title={`${DAY_NAMES[d]} ${hourLabel(hr)}`}
                      className="aspect-square rounded-[4px]"
                      style={{
                        background:
                          d === clock.peakDay && hr === clock.peakHour ? "#ff4a1c" : `rgba(13,13,15,${0.04 + (v / clockMax) * 0.96})`,
                      }}
                    />
                  ))}
                </div>
              ))}
              <div className="grid grid-cols-[48px_repeat(24,1fr)] gap-[3px] pt-2 font-mono text-[10px] text-ink/45">
                <span />
                {Array.from({ length: 24 }, (_, hr) => (
                  <span key={hr} className="text-center">
                    {hr % 6 === 0 ? hourLabel(hr).replace(" ", "") : ""}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Section>
      )}

      {/* Year */}
      {report.daily?.length && !ranked ? (
        <Section kicker="Your year" title="Every day, one bar.">
          <div className="rounded-[24px] bg-paper-2 p-5 sm:p-8">
            <YearWaveform report={report} />
          </div>
        </Section>
      ) : null}

      {/* Eras */}
      {report.monthlyEras.some((m) => m.plays > 0) && (
        <Section kicker="Month by month" title="Your eras.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {report.monthlyEras.map((m) => {
              const peak = m.monthIndex === peakMonth.monthIndex;
              return (
                <div
                  key={m.monthIndex}
                  className={`flex min-h-[150px] flex-col justify-between rounded-[16px] p-4 ${
                    peak ? "bg-lime" : m.plays ? "bg-white/70" : "bg-transparent border border-dashed border-line"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <span className="font-medium text-[14px] text-ink/60">{MONTHS[m.monthIndex]}</span>
                    {m.artworkUrl && <Img src={m.artworkUrl} alt="" className="h-10 w-10 rounded-[4px]" />}
                  </div>
                  <div>
                    <div className="display text-[26px] leading-none">{m.plays ? m.topArtist : "—"}</div>
                    <div className="mt-1.5 font-mono text-[12px] tnum text-ink/55">
                      {m.plays ? `${fmt(m.minutes)} min${peak ? " · biggest month" : ""}` : "No plays"}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {/* Moments */}
      {!ranked && (
      <Section kicker="Moments" title="The little things.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {report.streaks.longestStreakDays > 1 && (
            <Moment
              label="Longest streak"
              big={`${report.streaks.longestStreakDays} days`}
              text={`${shortDate(report.streaks.streakStart)} to ${shortDate(report.streaks.streakEnd)}, without missing a day.`}
            />
          )}
          {report.streaks.biggestDay && (
            <Moment
              label="Biggest day"
              big={shortDate(report.streaks.biggestDay.date)}
              text={`${fmt(report.streaks.biggestDay.minutes)} minutes. The one on repeat: ${songTitle(report.streaks.biggestDay.topTrack)}.`}
              tone="pink"
            />
          )}
          {report.streaks.bingeRecord && (
            <Moment
              label="Most in one day"
              big={`${report.streaks.bingeRecord.count}×`}
              text={`${songTitle(report.streaks.bingeRecord.track)} by ${report.streaks.bingeRecord.artist}, on ${shortDate(report.streaks.bingeRecord.date)}.`}
            />
          )}
          {report.quirks.forgottenObsession && (
            <Moment
              label="The one you dropped"
              big={songTitle(report.quirks.forgottenObsession.track)}
              text={`${report.quirks.forgottenObsession.earlyPlays} plays early on, then nothing after ${report.quirks.forgottenObsession.lastPlayedMonth}.`}
              tone="dark"
            />
          )}
          {report.quirks.lateNightAnthem && (
            <Moment
              label="After midnight"
              big={songTitle(report.quirks.lateNightAnthem.track)}
              text={`Your late-night song, by ${report.quirks.lateNightAnthem.artist}. ${report.quirks.lateNightAnthem.plays} plays between 11 PM and 4 AM.`}
            />
          )}
          {!ranked && (
          <Moment
            label="Explorer or loyalist?"
            big={report.quirks.loyaltyScore >= 40 ? "Loyalist" : "Explorer"}
            text={`${Math.round(report.quirks.loyaltyScore)}% of your plays went to your top 5 artists, out of ${fmt(report.headline.uniqueArtists)} you played. You skipped ${Math.round(report.quirks.skipRate)}% of songs.`}
            tone="lime"
          />
          )}
        </div>
      </Section>
      )}

      {/* Cards */}
      <Section kicker="Your cards" title="Save them. Post them." aside={<p className="text-[15px] text-ink/60">Tap a card to save it as an image.</p>}>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {cards.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => onShare(id)}
              className="group text-left"
              aria-label={`Share ${CARD_LABELS[id]}`}
            >
              <div className="overflow-hidden rounded-[12px] transition group-hover:-translate-y-1 group-hover:shadow-[0_20px_40px_-20px_rgba(13,13,15,0.5)]">
                <StoryCard id={id} report={report} />
              </div>
              <span className="mt-2 block font-medium text-[13px] text-ink/55">{CARD_LABELS[id]}</span>
            </button>
          ))}
        </div>
      </Section>

      {isSample && (
        <section className="bg-lime">
          <div className="mx-auto flex max-w-[1240px] flex-col items-start gap-8 px-4 py-20 sm:px-6 lg:flex-row lg:items-end lg:justify-between">
            <h2 className="display text-[72px] sm:text-[130px]">
              Now make
              <br />
              yours.
            </h2>
            <Link
              href="/start"
              className="inline-flex items-center gap-3 rounded-full bg-ink px-8 py-5 text-[18px] font-semibold text-paper"
            >
              Start, it’s free <ArrowRight className="h-5 w-5" />
            </Link>
          </div>
        </section>
      )}
      <SiteFooter />
    </div>
  );
}

function Moment({
  label,
  big,
  text,
  tone = "light",
}: {
  label: string;
  big: string;
  text: string;
  tone?: "light" | "dark" | "pink" | "lime";
}) {
  const styles = {
    light: "bg-white/70 text-ink",
    dark: "bg-ink text-paper",
    pink: "bg-bubble text-ink",
    lime: "bg-lime text-ink",
  }[tone];
  return (
    <div className={`flex min-h-[210px] flex-col justify-between rounded-[20px] p-6 ${styles}`}>
      <p className="font-medium text-[13px] opacity-60">{label}</p>
      <div>
        <div className="display text-[40px] sm:text-[48px]">{big}</div>
        <p className="mt-2 text-[15px] leading-relaxed opacity-75">{text}</p>
      </div>
    </div>
  );
}
