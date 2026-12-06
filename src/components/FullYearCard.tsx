"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import type { WrappedReport } from "@/lib/types";
import { ownerTokenFor } from "@/lib/owner";
import { ReminderForm } from "@/components/ReminderForm";

/**
 * A sign-in Wrapped has Replay's rankings but no minutes. For the person who made it: how to get
 * the rest, and an email when Apple's file should be ready. Everyone else sees nothing here.
 */
export function FullYearCard({ report, className = "" }: { report: WrappedReport; className?: string }) {
  const [owner, setOwner] = useState<string | null>(null);
  useEffect(() => setOwner(ownerTokenFor(report.slug)), [report.slug]);
  if (!owner || !report.slug) return null;

  const finishHref = `/start?${new URLSearchParams({ app: "apple", finish: report.slug, o: owner })}`;
  return (
    <div className={`rounded-[24px] bg-ink p-5 text-paper sm:p-7 ${className}`}>
      <p className="display text-[34px] leading-[0.95] sm:text-[44px]">Get the whole year.</p>
      <p className="mt-3 max-w-[560px] text-[15px] leading-relaxed text-paper/70">
        These are Apple Music Replay’s rankings for 2026. Apple’s full history adds your minutes, your months and your
        biggest day. Ask for it now: Apple takes a few days, and this link fills in when you add it.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <a
          href="https://privacy.apple.com/"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full bg-paper px-5 py-3 text-[15px] font-semibold text-ink"
        >
          Ask Apple for it <ArrowUpRight className="h-4 w-4" />
        </a>
        <Link
          href={finishHref}
          className="inline-flex items-center rounded-full border border-paper/25 px-5 py-3 text-[15px] font-semibold"
        >
          I have the zip
        </Link>
      </div>
      <p className="mt-6 mb-3 text-[14px] text-paper/60">We’ll email you when it should be ready:</p>
      <ReminderForm app="apple" appName="Apple Music" method="full" slug={report.slug} ownerToken={owner} tone="dark" />
    </div>
  );
}
