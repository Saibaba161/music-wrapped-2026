export type Device = "ios" | "android" | "mac" | "windows" | "desktop";

/** Best guess from the User-Agent. iPads ask for desktop sites and look like a Mac here; the client corrects that. */
export function deviceFromUA(ua: string | null | undefined): Device {
  const s = ua ?? "";
  if (/iPhone|iPad|iPod/i.test(s)) return "ios";
  if (/Android/i.test(s)) return "android";
  if (/Macintosh|Mac OS X/i.test(s)) return "mac";
  if (/Windows/i.test(s)) return "windows";
  return "desktop";
}

export const isTouchDevice = (d: Device) => d === "ios" || d === "android";

export type InAppBrowser = { app: string; os: "ios" | "android" | "other" };

// Apps that open links in their own browser. Those browsers often block the pop-up Apple sign-in needs.
const IN_APP: [RegExp, string][] = [
  [/Instagram/i, "Instagram"],
  [/FBAN\/Messenger|MessengerForiOS|FB_IAB\/Orca|Orca-Android/i, "Messenger"],
  [/FBAN|FBAV|FB_IAB|FBIOS|FB4A/i, "Facebook"],
  [/Snapchat/i, "Snapchat"],
  [/LinkedInApp/i, "LinkedIn"],
  [/musical_ly|BytedanceWebview|TikTok/i, "TikTok"],
  [/TwitterAndroid|Twitter for i/i, "X"],
  [/Line\//, "LINE"],
  [/MicroMessenger/i, "WeChat"],
  [/Telegram/i, "Telegram"],
  [/Pinterest/i, "Pinterest"],
  [/WhatsApp/i, "WhatsApp"],
];

/** Which app's built-in browser this is, or null for a real browser. WhatsApp and X on iPhone use real Safari tabs, so they pass. */
export function inAppBrowserFromUA(ua: string | null | undefined, standalone = false): InAppBrowser | null {
  const s = ua ?? "";
  const os = /iPhone|iPad|iPod/i.test(s) ? "ios" : /Android/i.test(s) ? "android" : "other";
  for (const [re, app] of IN_APP) if (re.test(s)) return { app, os };
  // Unnamed apps: Android web views say "wv"; iPhone web views leave out Safari's own token
  if (os === "android" && /;\s?wv\)/.test(s)) return { app: "", os };
  if (os === "ios" && !standalone && /AppleWebKit/i.test(s) && !/Safari\//i.test(s)) return { app: "", os };
  return null;
}

/** A link that asks the phone to reopen this page in Safari or Chrome. */
export function openInBrowserHref(href: string, os: InAppBrowser["os"]): string | null {
  const u = new URL(href);
  if (os === "ios") return `x-safari-${u.protocol.replace(":", "")}://${u.host}${u.pathname}${u.search}${u.hash}`;
  if (os === "android")
    return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(":", "")};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`;
  return null;
}
