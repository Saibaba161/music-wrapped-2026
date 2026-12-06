import { handleSchedule } from "@vercel/schedules";
import { sendDueReminders } from "@/lib/reminders";

/** Private: only Vercel's scheduler can call this (see "schedules" in vercel.json). Runs hourly. */
export const POST = handleSchedule(async (meta) => {
  const result = await sendDueReminders();
  console.info("[reminders] run", meta.executionId, result);
});
