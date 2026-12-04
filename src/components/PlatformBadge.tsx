"use client";

import { PLATFORM_META, type MusicPlatform } from "@/lib/types";

interface PlatformBadgeProps {
  platform: MusicPlatform;
  compact?: boolean;
  className?: string;
}

export function PlatformBadge({
  platform,
  compact = false,
  className = "",
}: PlatformBadgeProps) {
  const meta = PLATFORM_META[platform] ?? PLATFORM_META.local;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 text-[11px] font-medium tracking-wide text-white/85 ${className}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full shrink-0"
        style={{
          backgroundColor: meta.color,
          boxShadow: `0 0 8px ${meta.color}`,
        }}
      />
      <span>{compact ? meta.shortName : meta.name}</span>
    </span>
  );
}
