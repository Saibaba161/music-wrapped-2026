"use client";

import { useState } from "react";
import { Disc3 } from "lucide-react";

interface AlbumArtworkProps {
  src?: string;
  alt: string;
  size?: "sm" | "md" | "lg" | "xl";
  rounded?: "md" | "xl" | "full";
  accentColor?: string;
  className?: string;
}

const SIZE_CLASSES = {
  sm: "h-11 w-11",
  md: "h-16 w-16",
  lg: "h-36 w-36 sm:h-44 sm:w-44",
  xl: "h-52 w-52 sm:h-64 sm:w-64",
};

const ROUNDED_CLASSES = {
  md: "rounded-lg",
  xl: "rounded-2xl",
  full: "rounded-full",
};

export function AlbumArtwork({
  src,
  alt,
  size = "md",
  rounded = "xl",
  accentColor = "#FA2D48",
  className = "",
}: AlbumArtworkProps) {
  const [errored, setErrored] = useState(false);

  const initials = alt
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");

  return (
    <div
      className={`relative shrink-0 overflow-hidden border border-white/15 bg-white/[0.04] ${SIZE_CLASSES[size]} ${ROUNDED_CLASSES[rounded]} ${className}`}
      style={{
        boxShadow:
          size === "lg" || size === "xl"
            ? `0 24px 60px -12px ${accentColor}55`
            : undefined,
      }}
    >
      {src && !errored ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setErrored(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div
          className="flex h-full w-full flex-col items-center justify-center gap-1 text-white/75"
          style={{
            background: `radial-gradient(circle at 25% 25%, ${accentColor}55, #12121A 80%)`,
          }}
        >
          {size === "sm" ? (
            <Disc3 className="h-4 w-4 opacity-70" />
          ) : (
            <>
              <span className="font-serif text-xl tracking-wide">{initials || "♪"}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
