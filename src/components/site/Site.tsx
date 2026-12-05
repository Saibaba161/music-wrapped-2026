import Link from "next/link";
import type { ReactNode } from "react";

export function Logo({ tone = "ink" }: { tone?: "ink" | "paper" }) {
  const fg = tone === "ink" ? "#0d0d0f" : "#f5f3ee";
  return (
    <Link href="/" className="group flex items-center gap-2" aria-label="Wrapped ’26 home">
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden className="transition-transform duration-500 group-hover:rotate-180">
        <circle cx="13" cy="13" r="12.5" fill={fg} />
        <circle cx="13" cy="13" r="8.5" fill="none" stroke={tone === "ink" ? "#f5f3ee" : "#0d0d0f"} strokeOpacity=".28" />
        <circle cx="13" cy="13" r="5.5" fill="none" stroke={tone === "ink" ? "#f5f3ee" : "#0d0d0f"} strokeOpacity=".28" />
        <circle cx="13" cy="13" r="3" fill="#d4ff3a" />
      </svg>
      <span className="display-normal text-[19px]" style={{ color: fg }}>
        wrapped<span className="opacity-45">’26</span>
      </span>
    </Link>
  );
}

export function SiteNav({ right }: { right?: ReactNode }) {
  return (
    <header className="sticky top-0 z-40 border-b border-transparent bg-paper/85 backdrop-blur-md supports-[backdrop-filter]:bg-paper/70">
      <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between px-4 sm:px-6">
        <Logo />
        {right ?? (
          <nav className="flex items-center gap-1 text-[14px] sm:gap-6">
            <a href="#example" className="hidden text-ink/60 transition hover:text-ink sm:inline">
              Example
            </a>
            <a href="#how" className="hidden text-ink/60 transition hover:text-ink sm:inline">
              How it works
            </a>
            <a href="#privacy" className="hidden text-ink/60 transition hover:text-ink md:inline">
              Privacy
            </a>
            <Link
              href="/start"
              className="rounded-full bg-ink px-4 py-2 font-medium text-paper transition hover:bg-ink-2"
            >
              Make yours
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-[1240px] flex-col gap-6 px-4 py-10 text-[13px] text-ink/60 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Logo />
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/w/demo-2026" className="hover:text-ink">
            Example Wrapped
          </Link>
          <Link href="/compare/demo-2026/maya-2026" className="hover:text-ink">
            Compare with a friend
          </Link>
          <Link href="/start" className="hover:text-ink">
            Make yours
          </Link>
          <a href="/#privacy" className="hover:text-ink">
            Privacy
          </a>
        </div>
        <p className="text-ink/45">Not affiliated with Apple, Google, Spotify or Last.fm.</p>
      </div>
    </footer>
  );
}
