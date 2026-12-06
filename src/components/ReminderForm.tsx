"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2 } from "lucide-react";
import { rememberEmail, rememberedEmail } from "@/lib/owner";

/**
 * "Email me when it's ready". One field, one button. The app's file takes days to arrive, and this is
 * how people find their way back to finish their Wrapped.
 */
export function ReminderForm({
  app,
  appName,
  method,
  slug,
  ownerToken,
  tone = "light",
  nextYearOnly = false,
}: {
  app: string;
  appName: string;
  method: string;
  slug?: string;
  ownerToken?: string | null;
  tone?: "light" | "dark";
  /** Just "tell me when next year's opens": no reminder, no checkbox */
  nextYearOnly?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [nextYear, setNextYear] = useState(false);
  const [state, setState] = useState<"idle" | "saving" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const [firstAt, setFirstAt] = useState<number | null>(null);
  useEffect(() => setEmail(rememberedEmail()), []);

  const dark = tone === "dark";
  const submit = async () => {
    setError(null);
    setState("saving");
    try {
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          app,
          method,
          slug,
          ownerToken: ownerToken ?? undefined,
          nextYear: nextYearOnly || nextYear,
          onlyNextYear: nextYearOnly,
          tzOffsetMinutes: new Date().getTimezoneOffset(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { firstAt?: number; error?: string };
      if (!res.ok) throw new Error(data.error || "We couldn’t save that.");
      rememberEmail(email.trim());
      setFirstAt(data.firstAt ?? null);
      setState("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn’t save that.");
      setState("idle");
    }
  };

  const when = firstAt
    ? new Date(firstAt).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })
    : "";

  return (
    <AnimatePresence mode="wait" initial={false}>
      {state === "done" ? (
        <motion.div
          key="done"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-start gap-3"
          role="status"
        >
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-lime text-ink">
            <Check className="h-4 w-4" strokeWidth={3} />
          </span>
          <p className={`text-[15px] leading-snug ${dark ? "text-paper/80" : "text-ink/75"}`}>
            {nextYearOnly ? (
              <>
                <b className={dark ? "text-paper" : "text-ink"}>You’re on the list.</b> We’ll email you once, when Wrapped
                ’27 opens.
              </>
            ) : (
              <>
                <b className={dark ? "text-paper" : "text-ink"}>We’ll email you{when ? ` on ${when}` : ""}.</b> That’s
                when {appName}’s file usually arrives. Check your inbox for a note from us now.
              </>
            )}
          </p>
        </motion.div>
      ) : (
        <motion.form
          key="form"
          exit={{ opacity: 0, y: -6 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (email.trim() && state !== "saving") submit();
          }}
        >
          <div className="flex flex-col gap-2 min-[400px]:flex-row">
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@email.com"
              aria-label="Your email"
              className={`min-w-0 flex-1 rounded-full border px-5 py-3 text-[16px] outline-none transition ${
                dark
                  ? "border-paper/20 bg-transparent text-paper placeholder:text-paper/35 focus:border-lime"
                  : "border-line bg-white/70 placeholder:text-ink/35 focus:border-ink"
              }`}
            />
            <button
              type="submit"
              disabled={state === "saving"}
              className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-full px-5 py-3 text-[15px] font-semibold transition disabled:opacity-60 ${
                dark ? "bg-lime text-ink" : "bg-ink text-paper hover:bg-ink-2"
              }`}
            >
              {state === "saving" && <Loader2 className="h-4 w-4 animate-spin" />}
              {nextYearOnly ? "Tell me" : "Remind me"}
            </button>
          </div>
          {!nextYearOnly && (
          <label className={`mt-2 flex min-h-9 cursor-pointer items-center gap-2.5 text-[13px] ${dark ? "text-paper/60" : "text-ink/60"}`}>
            <input
              type="checkbox"
              checked={nextYear}
              onChange={(e) => setNextYear(e.target.checked)}
              className="h-4 w-4 accent-[#0d0d0f]"
            />
            Also tell me when Wrapped ’27 is out
          </label>
          )}
          {error && (
            <p role="alert" className={`mt-2 text-[14px] ${dark ? "text-[#ffb4a2]" : "text-tomato"}`}>
              {error}
            </p>
          )}
          <p className={`mt-2 text-[12px] ${dark ? "text-paper/40" : "text-ink/45"}`}>
            {nextYearOnly
              ? "One email, nothing else. One tap in it takes you off the list."
              : "Only for this. One tap in any email stops them and deletes your address."}
          </p>
        </motion.form>
      )}
    </AnimatePresence>
  );
}
