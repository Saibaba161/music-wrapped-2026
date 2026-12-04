"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { X, Copy, Check, Download, Link2, Sparkles, Loader2 } from "lucide-react";
import type { WrappedReport } from "@/lib/types";
import { encodeReportToToken, saveReportLocally } from "@/lib/shareCodec";

interface ShareStudioModalProps {
  open: boolean;
  report: WrappedReport;
  onClose: () => void;
  onSlugUpdated?: (slug: string) => void;
}

type CardAspect = "story" | "square";
type CardTheme = "adaptive" | "obsidian" | "crimson" | "midnight";

function getThemePalette(theme: CardTheme, report: WrappedReport) {
  if (theme === "adaptive") {
    return {
      name: "Album Aura",
      bg1: "#08080C",
      bg2: "#15131E",
      accent: report.accentPalette.primary,
    };
  }
  const presets = {
    obsidian: {
      name: "Obsidian",
      bg1: "#09090D",
      bg2: "#161622",
      accent: "#FA2D48",
    },
    crimson: {
      name: "Vinyl",
      bg1: "#14070B",
      bg2: "#2C0B16",
      accent: "#FF5C77",
    },
    midnight: {
      name: "Midnight",
      bg1: "#060913",
      bg2: "#121C36",
      accent: "#38BDF8",
    },
  };
  return presets[theme];
}

function loadProxiedImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `/api/image-proxy?url=${encodeURIComponent(url)}`;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function ShareStudioModal({
  open,
  report,
  onClose,
  onSlugUpdated,
}: ShareStudioModalProps) {
  const [aspect, setAspect] = useState<CardAspect>("story");
  const [theme, setTheme] = useState<CardTheme>("adaptive");
  const [slug, setSlug] = useState(report.slug || "");
  const [customSlug, setCustomSlug] = useState("");
  const [statelessHash, setStatelessHash] = useState<string>("");
  const [publishing, setPublishing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [rendering, setRendering] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open) return;
    // Pre-encode compact stateless token so shared links work even across cold serverless containers
    if (slug !== "demo-2026" && slug !== "maya-2026") {
      encodeReportToToken(report).then((tok) => {
        if (tok) setStatelessHash(`#d=${tok}`);
      });
    } else {
      setStatelessHash("");
    }
  }, [open, report, slug]);

  const shareUrl =
    typeof window !== "undefined" && slug
      ? `${window.location.origin}/w/${slug}${statelessHash}`
      : slug
      ? `/w/${slug}`
      : "";

  const renderCard = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setRendering(true);
    const width = 1080;
    const height = aspect === "story" ? 1920 : 1080;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const palette = getThemePalette(theme, report);

    // Base dark editorial gradient
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, palette.bg1);
    bgGrad.addColorStop(1, palette.bg2);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Load up to 4 unique album covers for crisp 2x2 mosaic + ambient glow
    const coverUrls = Array.from(
      new Set(
        [
          ...report.topAlbums.map((a) => a.artworkUrl),
          ...report.topTracks.map((t) => t.artworkUrl),
          ...report.topArtists.map((a) => a.artworkUrl),
        ].filter((u): u is string => Boolean(u))
      )
    ).slice(0, 4);

    const loadedImgs = (await Promise.all(coverUrls.map(loadProxiedImage))).filter(
      (img): img is HTMLImageElement => Boolean(img)
    );
    const heroImg = loadedImgs[0] ?? null;

    if (heroImg) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.filter = "blur(90px) saturate(160%)";
      ctx.drawImage(heroImg, -120, -120, width + 240, height * 0.65);
      ctx.restore();
    }

    // Accent radial orb
    const orb = ctx.createRadialGradient(width * 0.8, height * 0.15, 20, width * 0.8, height * 0.15, 620);
    orb.addColorStop(0, `${palette.accent}55`);
    orb.addColorStop(1, "transparent");
    ctx.fillStyle = orb;
    ctx.fillRect(0, 0, width, height);

    const pad = 76;

    // Header
    ctx.fillStyle = "rgba(255,255,255,0.58)";
    ctx.font = "500 24px ui-monospace, SFMono-Regular, monospace";
    ctx.fillText(`MUSIC WRAPPED ${report.year}`, pad, 110);

    ctx.textAlign = "right";
    ctx.fillStyle = palette.accent;
    ctx.fillText(
      report.platforms.map((p) => p.name.toUpperCase()).join(" · "),
      width - pad,
      110
    );
    ctx.textAlign = "left";

    // Display Name Title
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "400 76px Georgia, serif";
    ctx.fillText(`${report.displayName}`, pad, 206);

    ctx.fillStyle = "rgba(255,255,255,0.68)";
    ctx.font = "italic 400 34px Georgia, serif";
    ctx.fillText(report.persona.archetype, pad, 258);

    // Hero Album Glass Card
    const cardY = aspect === "story" ? 320 : 300;
    const cardH = aspect === "story" ? 410 : 310;
    drawRoundedRect(ctx, pad, cardY, width - pad * 2, cardH, 36);
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 2;
    ctx.stroke();

    const artSize = aspect === "story" ? 310 : 230;
    const artX = pad + 44;
    const artY = cardY + (cardH - artSize) / 2;

    if (loadedImgs.length >= 4) {
      // Crisp 2x2 Top Albums Mosaic
      ctx.save();
      drawRoundedRect(ctx, artX, artY, artSize, artSize, 24);
      ctx.clip();
      const half = artSize / 2;
      ctx.drawImage(loadedImgs[0], artX, artY, half, half);
      ctx.drawImage(loadedImgs[1], artX + half, artY, half, half);
      ctx.drawImage(loadedImgs[2], artX, artY + half, half, half);
      ctx.drawImage(loadedImgs[3], artX + half, artY + half, half, half);
      ctx.restore();
    } else if (heroImg) {
      ctx.save();
      drawRoundedRect(ctx, artX, artY, artSize, artSize, 24);
      ctx.clip();
      ctx.drawImage(heroImg, artX, artY, artSize, artSize);
      ctx.restore();
    } else {
      drawRoundedRect(ctx, artX, artY, artSize, artSize, 24);
      ctx.fillStyle = `${palette.accent}44`;
      ctx.fill();
    }

    const textX = artX + artSize + 44;
    ctx.fillStyle = palette.accent;
    ctx.font = "600 22px ui-monospace, monospace";
    ctx.fillText("TOTAL LISTENING", textX, artY + 46);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "400 84px Georgia, serif";
    ctx.fillText(report.headline.totalMinutes.toLocaleString(), textX, artY + 132);

    ctx.fillStyle = "rgba(255,255,255,0.62)";
    ctx.font = "400 28px -apple-system, sans-serif";
    ctx.fillText(
      `minutes · ${report.headline.totalPlays.toLocaleString()} plays`,
      textX,
      artY + 178
    );

    if (report.topArtists[0]) {
      ctx.fillStyle = "rgba(255,255,255,0.48)";
      ctx.font = "500 20px ui-monospace, monospace";
      ctx.fillText("#1 ARTIST", textX, artY + 236);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "600 32px -apple-system, sans-serif";
      ctx.fillText(report.topArtists[0].artist.slice(0, 22), textX, artY + 276);
    }

    // Two Columns: Top Artists & Top Tracks
    const listY = cardY + cardH + 56;
    const colW = (width - pad * 2 - 36) / 2;
    const listCount = aspect === "story" ? 5 : 4;

    const drawList = (
      title: string,
      items: { primary: string; secondary: string }[],
      x: number
    ) => {
      ctx.fillStyle = "rgba(255,255,255,0.48)";
      ctx.font = "600 22px ui-monospace, monospace";
      ctx.fillText(title, x, listY);

      items.slice(0, listCount).forEach((item, idx) => {
        const rowY = listY + 54 + idx * (aspect === "story" ? 96 : 68);
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.font = "500 24px ui-monospace, monospace";
        ctx.fillText(`0${idx + 1}`, x, rowY);

        ctx.fillStyle = "#FFFFFF";
        ctx.font = "600 30px -apple-system, sans-serif";
        ctx.fillText(item.primary.slice(0, 19), x + 52, rowY);

        if (aspect === "story") {
          ctx.fillStyle = "rgba(255,255,255,0.52)";
          ctx.font = "400 22px -apple-system, sans-serif";
          ctx.fillText(item.secondary.slice(0, 24), x + 52, rowY + 32);
        }
      });
    };

    drawList(
      "TOP ARTISTS",
      report.topArtists.map((a) => ({
        primary: a.artist,
        secondary: `${a.minutes.toLocaleString()} min`,
      })),
      pad
    );

    drawList(
      "TOP TRACKS",
      report.topTracks.map((t) => ({
        primary: t.track,
        secondary: t.artist,
      })),
      pad + colW + 36
    );

    // Platform Split Bar on Story format
    if (aspect === "story") {
      const splitY = 1420;
      ctx.fillStyle = "rgba(255,255,255,0.48)";
      ctx.font = "600 22px ui-monospace, monospace";
      ctx.fillText("PLATFORM SPLIT", pad, splitY);

      const barW = width - pad * 2;
      let cursorX = pad;
      report.platforms.forEach((p) => {
        const segW = Math.max(24, (p.share / 100) * barW);
        ctx.fillStyle = p.color;
        drawRoundedRect(ctx, cursorX, splitY + 28, segW - 6, 20, 10);
        ctx.fill();
        cursorX += segW;
      });

      let labelX = pad;
      report.platforms.slice(0, 3).forEach((p) => {
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "500 24px -apple-system, sans-serif";
        const label = `${p.name} ${Math.round(p.share)}%`;
        ctx.fillText(label, labelX, splitY + 90);
        labelX += 310;
      });

      // Streak & Clock footer pills
      drawRoundedRect(ctx, pad, 1580, width - pad * 2, 160, 28);
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.1)";
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.font = "500 20px ui-monospace, monospace";
      ctx.fillText("PEAK RHYTHM", pad + 40, 1638);
      ctx.fillText("LONGEST STREAK", width / 2 + 20, 1638);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "400 36px Georgia, serif";
      ctx.fillText(report.listeningClock.timeOfDayPersona, pad + 40, 1692);
      ctx.fillText(
        `${report.streaks.longestStreakDays} days straight`,
        width / 2 + 20,
        1692
      );
    }

    // Footer watermark
    ctx.fillStyle = "rgba(255,255,255,0.42)";
    ctx.font = "500 22px ui-monospace, monospace";
    ctx.fillText("musicwrapped2026 · universal year in sound", pad, height - 64);

    setRendering(false);
  }, [aspect, theme, report]);

  useEffect(() => {
    if (open) {
      renderCard();
    }
  }, [open, renderCard]);

  if (!open) return null;

  const handlePublish = async () => {
    setPublishing(true);
    try {
      const res = await fetch("/api/wrapped/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          report,
          customSlug: customSlug.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { slug?: string };
      if (data.slug) {
        setSlug(data.slug);
        saveReportLocally(data.slug, report);
        onSlugUpdated?.(data.slug);
      }
    } finally {
      setPublishing(false);
    }
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `music-wrapped-${report.year}-${aspect}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-lg">
      <div className="glass-panel relative grid max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-[28px] p-6 sm:p-8 lg:grid-cols-[1fr_1.05fr] lg:gap-8">
        <button
          onClick={onClose}
          className="absolute right-5 top-5 rounded-full border border-white/10 bg-white/5 p-2 text-white/70 transition hover:bg-white/15 hover:text-white"
          aria-label="Close share studio"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left Controls */}
        <div className="space-y-6">
          <div>
            <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
              <Sparkles className="h-3.5 w-3.5" /> Share Studio
            </p>
            <h2 className="mt-1 font-serif text-3xl text-white">
              Publish & Export Card
            </h2>
          </div>

          {/* Public Link Section */}
          <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <label className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-white/55">
              <Link2 className="h-3.5 w-3.5" /> Shareable Public Profile Link
            </label>

            {slug ? (
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={shareUrl}
                  className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-xs text-white/85 outline-none"
                />
                <button
                  onClick={handleCopy}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-black transition hover:bg-white/90"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy
                    </>
                  )}
                </button>
              </div>
            ) : null}

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={customSlug}
                onChange={(e) => setCustomSlug(e.target.value)}
                placeholder="Custom slug (e.g. giridhar-2026)"
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/35 outline-none focus:border-white/30"
              />
              <button
                onClick={handlePublish}
                disabled={publishing}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-white/20 disabled:opacity-50"
              >
                {publishing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  "Save Link"
                )}
              </button>
            </div>
          </div>

          {/* Card Format */}
          <div className="space-y-2.5">
            <p className="font-mono text-[11px] uppercase tracking-wider text-white/50">
              Card Format
            </p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: "story", label: "9:16 Story (1080×1920)" },
                { id: "square", label: "1:1 Poster (1080×1080)" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setAspect(opt.id as CardAspect)}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                    aspect === opt.id
                      ? "border-white bg-white text-black"
                      : "border-white/10 bg-white/[0.04] text-white/75 hover:bg-white/[0.09]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Theme Picker */}
          <div className="space-y-2.5">
            <p className="font-mono text-[11px] uppercase tracking-wider text-white/50">
              Editorial Glass Theme
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(["adaptive", "obsidian", "crimson", "midnight"] as CardTheme[]).map(
                (tKey) => {
                  const p = getThemePalette(tKey, report);
                  return (
                    <button
                      key={tKey}
                      onClick={() => setTheme(tKey)}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2.5 text-xs font-medium transition ${
                        theme === tKey
                          ? "border-white bg-white/15 text-white"
                          : "border-white/10 bg-white/[0.03] text-white/65 hover:bg-white/[0.08]"
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: p.accent }}
                      />
                      <span className="truncate">{p.name}</span>
                    </button>
                  );
                }
              )}
            </div>
          </div>

          <button
            onClick={handleDownload}
            disabled={rendering}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-3.5 text-sm font-semibold text-black transition hover:bg-white/90 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Download High-Res PNG
          </button>
        </div>

        {/* Right Live Canvas Preview */}
        <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/50 p-4 lg:mt-0">
          <canvas
            ref={canvasRef}
            className={`rounded-2xl border border-white/15 shadow-2xl ${
              aspect === "story" ? "max-h-[470px] w-auto" : "max-h-[380px] w-auto"
            }`}
          />
          {rendering && (
            <p className="mt-2 font-mono text-[11px] text-white/45">
              Rendering 1080p card with artwork...
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
