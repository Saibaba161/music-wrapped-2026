"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Disc3, ArrowLeft, Loader2 } from "lucide-react";
import type { WrappedReport } from "@/lib/types";
import { decodeReportFromToken, loadReportLocally } from "@/lib/shareCodec";
import { WrappedExperience } from "./WrappedExperience";

interface ClientWrappedFallbackProps {
  slug: string;
  startInStoryMode?: boolean;
}

export function ClientWrappedFallback({
  slug,
  startInStoryMode = true,
}: ClientWrappedFallbackProps) {
  const [report, setReport] = useState<WrappedReport | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      // 1. Check compact stateless share payload in URL hash (#d=...) or query (?d=...)
      if (typeof window !== "undefined") {
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        const searchParams = new URLSearchParams(window.location.search);
        const token = hashParams.get("d") || searchParams.get("d");
        if (token) {
          const decoded = await decodeReportFromToken(token);
          if (decoded && active) {
            setReport({ ...decoded, slug });
            setChecked(true);
            return;
          }
        }
      }

      // 2. Check local browser cache (protects against Vercel serverless /tmp cold starts)
      const local = loadReportLocally(slug);
      if (local && active) {
        setReport(local);
        setChecked(true);
        return;
      }

      if (active) setChecked(true);
    })();

    return () => {
      active = false;
    };
  }, [slug]);

  if (!checked) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#07070A] text-white/70">
        <Loader2 className="h-6 w-6 animate-spin" />
        <p className="mt-3 font-mono text-xs uppercase tracking-[0.2em]">
          Loading Wrapped 2026...
        </p>
      </div>
    );
  }

  if (report) {
    return (
      <WrappedExperience
        initialReport={report}
        startInStoryMode={startInStoryMode}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#07070A] px-6 text-center">
      <div className="glass-panel max-w-md rounded-[28px] p-8">
        <Disc3 className="mx-auto h-8 w-8 text-[#FA2D48]" />
        <h1 className="mt-4 font-serif text-3xl text-white">
          Wrapped profile not found
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-white/60">
          This link may have expired on a stateless serverless container or hasn&apos;t been published yet. Generate your own 2026 Wrapped or preview the multi-platform demo.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black transition hover:bg-white/90"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Create Your Wrapped
          </Link>
          <Link
            href="/w/demo-2026"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-5 py-2.5 text-xs font-medium text-white transition hover:bg-white/15"
          >
            Open 2026 Demo
          </Link>
        </div>
      </div>
    </div>
  );
}
