"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Download, Link2, Loader2, Share, X } from "lucide-react";
import { toBlob } from "html-to-image";
import type { WrappedReport } from "@/lib/types";
import { CARD_LABELS, CardExportProvider, StoryCard, getCardIds, type CardId } from "@/components/cards/StoryCards";
import { encodeReportToToken } from "@/lib/shareCodec";
import { isDemoSlugClient } from "@/lib/demoSlugs";

export function ShareSheet({
  open,
  report,
  initialCard,
  onClose,
}: {
  open: boolean;
  report: WrappedReport;
  initialCard?: CardId;
  onClose: () => void;
}) {
  const ids = useMemo(() => getCardIds(report), [report]);
  const [card, setCard] = useState<CardId>(initialCard ?? "summary");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState<null | "save" | "share">(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const exportRef = useRef<HTMLDivElement | null>(null);
  const canNativeShare = typeof navigator !== "undefined" && "share" in navigator;

  useEffect(() => {
    if (open) {
      setCard(initialCard && ids.includes(initialCard) ? initialCard : "summary");
      setError(null);
    }
  }, [open, initialCard, ids]);

  useEffect(() => {
    if (!open || !report.slug || isDemoSlugClient(report.slug)) return;
    encodeReportToToken(report).then((t) => t && setToken(t));
  }, [open, report]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const url =
    typeof window !== "undefined" && report.slug
      ? `${window.location.origin}/w/${report.slug}${token ? `#d=${token}` : ""}`
      : "";

  const renderBlob = async () => {
    const node = exportRef.current;
    if (!node) throw new Error("Nothing to save.");
    // Two passes: the first warms image + font caches, the second is crisp.
    await toBlob(node, { pixelRatio: 1, includeQueryParams: true }).catch(() => null);
    const blob = await toBlob(node, { pixelRatio: 1080 / node.offsetWidth, includeQueryParams: true });
    if (!blob) throw new Error("Couldn’t make the image.");
    return blob;
  };

  const fileName = `wrapped-${report.year}-${card}.png`;

  const save = async () => {
    setBusy("save");
    setError(null);
    try {
      const blob = await renderBlob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t save the image.");
    } finally {
      setBusy(null);
    }
  };

  const nativeShare = async () => {
    setBusy("share");
    setError(null);
    try {
      const blob = await renderBlob();
      const file = new File([blob], fileName, { type: "image/png" });
      const data: ShareData = { title: `My ${report.year} in music`, url: url || undefined };
      if (navigator.canShare?.({ files: [file] })) data.files = [file];
      await navigator.share(data);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setError("Sharing didn’t work here. Try saving the image instead.");
      }
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/70 backdrop-blur-sm sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Share your Wrapped"
            onClick={(e) => e.stopPropagation()}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            className="relative max-h-[94svh] w-full max-w-[920px] overflow-y-auto rounded-t-[28px] bg-paper text-ink sm:rounded-[28px]"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-paper-2 hover:bg-ink hover:text-paper"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="grid gap-6 p-5 sm:grid-cols-[300px_1fr] sm:gap-10 sm:p-8">
              <div className="mx-auto w-[200px] sm:w-full">
                <div className="overflow-hidden rounded-[16px] shadow-[0_24px_60px_-24px_rgba(13,13,15,0.6)]">
                  <StoryCard id={card} report={report} />
                </div>
              </div>

              <div className="flex min-w-0 flex-col">
                <h2 className="display pr-12 text-[44px] sm:text-[56px]">Share your {report.year}.</h2>
                <p className="mt-2 text-[15px] text-ink/60">Pick a card. It saves as a 1080×1920 image, ready for your story.</p>

                <div className="no-scrollbar -mx-5 mt-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
                  {ids.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCard(id)}
                      className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition ${
                        id === card ? "border-ink bg-ink text-paper" : "border-line hover:border-ink/50"
                      }`}
                    >
                      {CARD_LABELS[id]}
                    </button>
                  ))}
                </div>

                <div className="mt-6 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={save}
                    disabled={busy !== null}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-ink px-6 py-4 text-[15px] font-semibold text-paper transition hover:bg-ink-2 disabled:opacity-60"
                  >
                    {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    Save image
                  </button>
                  {canNativeShare ? (
                    <button
                      type="button"
                      onClick={nativeShare}
                      disabled={busy !== null}
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-lime px-6 py-4 text-[15px] font-semibold text-ink transition hover:brightness-95 disabled:opacity-60"
                    >
                      {busy === "share" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share className="h-4 w-4" />}
                      Share…
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={copy}
                      disabled={!url}
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-lime px-6 py-4 text-[15px] font-semibold text-ink transition hover:brightness-95 disabled:opacity-60"
                    >
                      {copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
                      {copied ? "Link copied" : "Copy link"}
                    </button>
                  )}
                </div>

                {url && (
                  <div className="mt-6 border-t border-line pt-5">
                    <p className="text-[13px] font-semibold">Your link</p>
                    <div className="mt-2 flex items-center gap-2 rounded-full border border-line bg-white py-1.5 pl-4 pr-1.5">
                      <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-ink/60">
                        {url.replace(/^https?:\/\//, "").split("#")[0]}
                      </span>
                      <button
                        type="button"
                        onClick={copy}
                        className="shrink-0 rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-paper"
                      >
                        {copied ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <p className="mt-2 text-[12px] text-ink/50">Anyone with this link can see your Wrapped. Friends can compare theirs with yours.</p>
                  </div>
                )}

                {error && (
                  <p role="alert" className="mt-4 text-[14px] text-tomato">
                    {error}
                  </p>
                )}
              </div>
            </div>

            {/* Off-screen export target: same card, proxied images so the canvas isn't tainted */}
            <div aria-hidden className="pointer-events-none fixed left-[-10000px] top-0 w-[360px]">
              <CardExportProvider>
                <div ref={exportRef}>
                  <StoryCard id={card} report={report} />
                </div>
              </CardExportProvider>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
