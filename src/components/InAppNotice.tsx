"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Check, Copy, ExternalLink, X } from "lucide-react";
import { inAppBrowserFromUA, openInBrowserHref, type InAppBrowser } from "@/lib/device";

/** The in-app browser we're inside (Instagram, Facebook…), or null in a real browser. */
export function useInAppBrowser(): InAppBrowser | null {
  const [inApp, setInApp] = useState<InAppBrowser | null>(null);
  useEffect(() => {
    const standalone = Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setInApp(inAppBrowserFromUA(navigator.userAgent, standalone));
  }, []);
  return inApp;
}

const browserName = (os: InAppBrowser["os"]) => (os === "ios" ? "Safari" : os === "android" ? "Chrome" : "your browser");

function OpenButtons({ inApp, dark = true }: { inApp: InAppBrowser; dark?: boolean }) {
  const [copied, setCopied] = useState(false);
  const open = () => {
    const href = openInBrowserHref(window.location.href, inApp.os);
    if (href) window.location.href = href;
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      window.prompt("Copy this link", window.location.href);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="flex gap-2">
      {inApp.os !== "other" && (
        <button
          type="button"
          onClick={open}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-lime px-4 py-3 text-[15px] font-semibold text-ink"
        >
          <ExternalLink className="h-4 w-4" /> Open in {browserName(inApp.os)}
        </button>
      )}
      <button
        type="button"
        onClick={copy}
        className={`inline-flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-3 text-[15px] font-semibold ${
          dark ? "bg-paper/10 text-paper" : "bg-ink/5 text-ink"
        }`}
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}

const where = (inApp: InAppBrowser) => (inApp.app ? `${inApp.app}’s browser` : "an app’s browser");
const menuHint = (inApp: InAppBrowser) =>
  `Or tap ··· at the top and choose Open in ${inApp.os === "ios" ? "Safari" : "browser"}.`;

/** A strip at the top of the home and start pages when the page opened inside Instagram, Facebook and the like. */
export function InAppNotice() {
  const inApp = useInAppBrowser();
  const path = usePathname();
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    try {
      setHidden(sessionStorage.getItem("inapp-hidden") === "1");
    } catch {}
  }, []);
  if (!inApp || hidden || !(path === "/" || path.startsWith("/start"))) return null;
  return (
    <div className="relative bg-ink px-4 pb-4 pt-3.5 text-paper">
      <div className="mx-auto max-w-[560px] pr-8">
        <p className="text-[15px] font-semibold leading-snug">
          You’re in {where(inApp)}. Open this page in {browserName(inApp.os)} so Apple Music sign-in works.
        </p>
        <p className="mt-1 text-[13px] text-paper/60">{menuHint(inApp)}</p>
        <div className="mt-3">
          <OpenButtons inApp={inApp} />
        </div>
      </div>
      <button
        type="button"
        aria-label="Hide"
        onClick={() => {
          setHidden(true);
          try {
            sessionStorage.setItem("inapp-hidden", "1");
          } catch {}
        }}
        className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full text-paper/60 hover:text-paper"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/** Shown when someone taps Apple sign-in from inside an in-app browser. */
export function InAppSignInSheet({
  inApp,
  onClose,
  onTryAnyway,
}: {
  inApp: InAppBrowser;
  onClose: () => void;
  onTryAnyway: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/50 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="inapp-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-t-[24px] bg-paper p-6 pb-[calc(24px+env(safe-area-inset-bottom))] text-ink sm:rounded-[24px]"
      >
        <h2 id="inapp-title" className="display-normal text-[26px] leading-tight">
          Apple sign-in needs {browserName(inApp.os)}
        </h2>
        <p className="mt-2 text-[15px] leading-relaxed text-ink/70">
          {inApp.app ? `${inApp.app}’s browser` : "This app’s browser"} blocks the Apple Music window. Open this page in{" "}
          {browserName(inApp.os)} and sign in there.
        </p>
        <p className="mt-1 text-[13px] text-ink/50">{menuHint(inApp)}</p>
        <div className="mt-5">
          <OpenButtons inApp={inApp} dark={false} />
        </div>
        <button
          type="button"
          onClick={onTryAnyway}
          className="mt-4 w-full text-center text-[13px] text-ink/50 underline-offset-4 hover:text-ink hover:underline"
        >
          Try here anyway
        </button>
      </div>
    </div>
  );
}
