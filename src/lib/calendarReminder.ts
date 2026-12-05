/**
 * Generates and downloads a lightweight .ics calendar reminder so users waiting
 * 3-7 days for Apple Privacy or Spotify data exports actually return once ready.
 */
export function downloadExportReminder(
  platformName: string,
  daysFromNow = 5,
  returnPath = "/start"
): void {
  if (typeof window === "undefined") return;

  const target = new Date(Date.now() + daysFromNow * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const formatIcsDate = (d: Date) =>
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(
      d.getUTCHours()
    )}${pad(d.getUTCMinutes())}00Z`;

  const start = new Date(target);
  start.setUTCHours(14, 0, 0, 0);
  const end = new Date(start.getTime() + 30 * 60_000);
  const siteUrl = `${window.location.origin}${returnPath}`;

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Music Wrapped 2026//Reminder//EN",
    "BEGIN:VEVENT",
    `UID:wrapped2026-${Date.now()}@wrapped`,
    `DTSTAMP:${formatIcsDate(new Date())}`,
    `DTSTART:${formatIcsDate(start)}`,
    `DTEND:${formatIcsDate(end)}`,
    `SUMMARY:Your ${platformName} data should be ready (Wrapped ’26)`,
    `DESCRIPTION:Look for the email from ${platformName}\\, download the zip\\, and drop it at ${siteUrl}`,
    `URL:${siteUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `wrapped-2026-${platformName.toLowerCase().replace(/\s+/g, "-")}-reminder.ics`;
  a.click();
  URL.revokeObjectURL(url);
}
