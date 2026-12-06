import Link from "next/link";
import { Logo } from "@/components/site/Site";

export const metadata = { title: "Reminders stopped · Wrapped ’26", robots: { index: false } };

export default async function Stopped({ searchParams }: { searchParams: Promise<{ bad?: string }> }) {
  const { bad } = await searchParams;
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex h-16 max-w-[1240px] items-center px-4 sm:px-6">
        <Logo />
      </header>
      <main className="mx-auto max-w-[560px] px-4 pt-16 sm:px-6 sm:pt-24">
        <h1 className="display text-[56px] leading-[0.95] sm:text-[80px]">
          {bad ? "That link has expired." : "Done. No more emails."}
        </h1>
        <p className="mt-5 text-[18px] leading-relaxed text-ink/70">
          {bad
            ? "Your reminders may already be finished or stopped. Either way, we won’t email you about it again."
            : "We’ve stopped your reminders and deleted your email address."}
        </p>
        <Link
          href="/start"
          className="mt-10 inline-flex items-center rounded-full bg-ink px-6 py-3.5 text-[15px] font-semibold text-paper"
        >
          Make a Wrapped
        </Link>
      </main>
    </div>
  );
}
