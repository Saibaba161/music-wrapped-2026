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
