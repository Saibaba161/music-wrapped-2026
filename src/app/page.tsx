import { Landing } from "@/components/landing/Landing";
import { getDemoReport } from "@/lib/demo/demoReport";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { report } = await getDemoReport("demo-2026");
  return <Landing sampleReport={report} />;
}
