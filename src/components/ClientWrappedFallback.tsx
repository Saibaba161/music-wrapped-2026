"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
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
      <div className="flex min-h-screen flex-col items-center justify-center bg-paper text-ink/60">
        <Loader2 className="h-6 w-6 animate-spin" />
        <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.16em]">Loading your Wrapped</p>
      </div>
    );
  }

  if (report) {
    return <WrappedExperience initialReport={report} startInStoryMode={startInStoryMode} />;
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-6 text-center">
      <h1 className="display text-[64px] sm:text-[96px]">Lost in the mix.</h1>
      <p className="mt-4 max-w-md text-[17px] leading-relaxed text-ink/65">
        We couldn’t find this Wrapped. If someone sent it to you, ask them for the full link from their Share
        button.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        <Link href="/start" className="rounded-full bg-ink px-6 py-3.5 text-[15px] font-semibold text-paper">
          Make your own
        </Link>
        <Link href="/w/demo-2026" className="rounded-full border border-ink px-6 py-3.5 text-[15px] font-semibold">
          See an example
        </Link>
      </div>
    </div>
  );
}
