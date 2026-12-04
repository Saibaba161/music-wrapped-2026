"use client";

import { useState } from "react";
import { X, Apple, Youtube, Music2, Radio, KeyRound, FileCode2, ExternalLink } from "lucide-react";

interface ExportGuideDrawerProps {
  open: boolean;
  initialTab?: "apple_live" | "apple_export" | "youtube" | "spotify" | "scrobble";
  onClose: () => void;
}

export function ExportGuideDrawer({
  open,
  initialTab = "apple_live",
  onClose,
}: ExportGuideDrawerProps) {
  const [tab, setTab] = useState(initialTab);

  if (!open) return null;

  const tabs = [
    { id: "apple_live", label: "Apple MusicKit", icon: KeyRound },
    { id: "apple_export", label: "Apple Exports", icon: Apple },
    { id: "youtube", label: "YouTube Music", icon: Youtube },
    { id: "spotify", label: "Spotify", icon: Music2 },
    { id: "scrobble", label: "Last.fm / LB", icon: Radio },
  ] as const;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-md">
      <div className="relative flex h-full w-full max-w-xl flex-col border-l border-white/10 bg-[#0B0B10] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-5">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-white/50">
              Data Ingestion Playbook
            </p>
            <h2 className="mt-1 font-serif text-2xl text-white">
              How to get your 2026 listening data
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-full border border-white/10 bg-white/5 p-2 text-white/70 transition hover:bg-white/10 hover:text-white"
            aria-label="Close guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto border-b border-white/10 px-6 py-3">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-white text-black"
                    : "bg-white/[0.05] text-white/70 hover:bg-white/[0.1] hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6 text-sm text-white/80">
          {tab === "apple_live" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#FA2D48]/30 bg-[#FA2D48]/10 p-4">
                <p className="font-medium text-white">
                  Official Apple MusicKit JS + Replay API (v1/me/music-summaries)
                </p>
                <p className="mt-1 text-xs leading-relaxed text-white/75">
                  With your Apple Developer account, anyone can sign in with Apple Music directly in the browser and pull their official 2026 Replay top songs, top artists, top albums, and recent plays.
                </p>
              </div>
              <ol className="space-y-3 text-xs leading-relaxed text-white/75">
                <li className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                  <span className="font-mono text-white">01.</span> Open{" "}
                  <span className="text-white underline decoration-white/30">
                    developer.apple.com/account/resources/authkeys/list
                  </span>{" "}
                  and click <strong>+</strong> to create a new Key.
                </li>
                <li className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                  <span className="font-mono text-white">02.</span> Check{" "}
                  <strong>MusicKit</strong>, register the key, and download the{" "}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">
                    AuthKey_XXXXXXXXXX.p8
                  </code>{" "}
                  file. Note your <strong>Key ID</strong> and <strong>Team ID</strong> (top right of Developer portal).
                </li>
                <li className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                  <span className="font-mono text-white">03.</span> Copy{" "}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">
                    .env.example
                  </code>{" "}
                  to{" "}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">
                    .env.local
                  </code>{" "}
                  and set:
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-black/60 p-3 font-mono text-[11px] text-emerald-300">
{`APPLE_TEAM_ID=YOUR_10_CHAR_TEAM_ID
APPLE_KEY_ID=YOUR_10_CHAR_KEY_ID
APPLE_PRIVATE_KEY_PATH=/path/to/AuthKey_XXXX.p8`}
                  </pre>
                </li>
                <li className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                  <span className="font-mono text-white">04.</span> Restart the dev server — the{" "}
                  <strong>Connect Apple Music</strong> button lights up automatically and signs ES256 tokens server-side!
                </li>
              </ol>
            </div>
          )}

          {tab === "apple_export" && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div className="flex items-center gap-2 text-white">
                  <FileCode2 className="h-4 w-4 text-[#FA2D48]" />
                  <h3 className="font-medium">Fastest on Mac (5 seconds): Library.xml</h3>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-white/70">
                  Open the <strong>Music</strong> app on macOS → top menu bar{" "}
                  <strong>File → Library → Export Library…</strong> → save{" "}
                  <code className="rounded bg-white/10 px-1 text-white">Library.xml</code> and drop it directly into the upload zone. Gives instant play counts, skip counts, genres, and albums!
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div className="flex items-center gap-2 text-white">
                  <Apple className="h-4 w-4 text-[#FA2D48]" />
                  <h3 className="font-medium">
                    Full 2026 Play-by-Play: Apple Privacy Export (~5–7 days)
                  </h3>
                </div>
                <ol className="mt-2 space-y-2 text-xs leading-relaxed text-white/70">
                  <li>
                    1. Visit{" "}
                    <a
                      href="https://privacy.apple.com"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-white underline decoration-white/30"
                    >
                      privacy.apple.com <ExternalLink className="h-3 w-3" />
                    </a>{" "}
                    and sign in.
                  </li>
                  <li>
                    2. Choose <strong>Request a copy of your data</strong> → check only{" "}
                    <strong>Apple Media Services Information</strong>.
                  </li>
                  <li>
                    3. When Apple emails your <code className="rounded bg-white/10 px-1">.zip</code>,
                    drop the entire ZIP directly here — we automatically extract{" "}
                    <code className="rounded bg-white/10 px-1">
                      Apple Music Play Activity.csv
                    </code>{" "}
                    in your browser.
                  </li>
                </ol>
              </div>
            </div>
          )}

          {tab === "youtube" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <h3 className="font-medium text-white">
                  Google Takeout (~5–15 minutes, Full 2026 History)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-white/70">
                  Google removed watch history from the official YouTube API, so Google Takeout is the cleanest way to get every single YouTube Music stream with exact timestamps.
                </p>
                <ol className="mt-3 space-y-2 text-xs leading-relaxed text-white/75">
                  <li>
                    1. Open{" "}
                    <a
                      href="https://takeout.google.com"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-white underline decoration-white/30"
                    >
                      takeout.google.com <ExternalLink className="h-3 w-3" />
                    </a>{" "}
                    and click <strong>Deselect all</strong>.
                  </li>
                  <li>
                    2. Scroll to <strong>YouTube and YouTube Music</strong> and check it.
                  </li>
                  <li>
                    3. Click <strong>All YouTube data included</strong> → keep only{" "}
                    <strong>history</strong>.
                  </li>
                  <li>
                    4. Click <strong>Multiple formats</strong> → switch History from HTML to{" "}
                    <strong>JSON</strong>.
                  </li>
                  <li>
                    5. Drop the downloaded <code className="rounded bg-white/10 px-1">.zip</code>{" "}
                    or <code className="rounded bg-white/10 px-1">watch-history.json</code> right here!
                    We automatically isolate YouTube Music plays and strip regular videos.
                  </li>
                </ol>
              </div>
            </div>
          )}

          {tab === "spotify" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4">
                <h3 className="font-medium text-white">
                  Spotify Extended Streaming History (Works for Everyone)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-white/75">
                  Spotify now restricts third-party OAuth apps in Development Mode to 5 users, so dropping your Extended Streaming History export is the universal, uncapped way to get exact 2026 minutes and timestamps.
                </p>
                <ol className="mt-3 space-y-2 text-xs leading-relaxed text-white/75">
                  <li>
                    1. Go to{" "}
                    <a
                      href="https://www.spotify.com/account/privacy/"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-white underline decoration-white/30"
                    >
                      spotify.com/account/privacy <ExternalLink className="h-3 w-3" />
                    </a>
                    .
                  </li>
                  <li>
                    2. Request <strong>Extended streaming history</strong> (or Account data for faster turnaround).
                  </li>
                  <li>
                    3. Drop the <code className="rounded bg-white/10 px-1">.zip</code> or all{" "}
                    <code className="rounded bg-white/10 px-1">
                      Streaming_History_Audio_*.json
                    </code>{" "}
                    files right here — we automatically merge every shard.
                  </li>
                </ol>
              </div>
            </div>
          )}

          {tab === "scrobble" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <h3 className="font-medium text-white">
                  Instant Full-Year Live Sync (Zero File Exports)
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-white/70">
                  If you scrobble Apple Music, Tidal, SoundCloud, Plex, or Spotify to{" "}
                  <strong>ListenBrainz</strong> or <strong>Last.fm</strong>, just enter your username on the home screen. ListenBrainz works out of the box with zero API keys; Last.fm activates as soon as you add a free{" "}
                  <code className="rounded bg-white/10 px-1 text-white">LASTFM_API_KEY</code> to{" "}
                  <code className="rounded bg-white/10 px-1 text-white">.env.local</code>.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <h3 className="font-medium text-white">Tidal / Deezer / SoundCloud / Local CSV</h3>
                <p className="mt-2 text-xs leading-relaxed text-white/70">
                  Drop any CSV containing columns like{" "}
                  <code className="rounded bg-white/10 px-1 text-white">
                    track, artist, album, played_at, duration_ms, platform
                  </code>{" "}
                  and our auto-mapper will normalize and merge it alongside your other platforms.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
