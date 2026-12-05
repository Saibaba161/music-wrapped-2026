"use client";

import { useCallback, useState } from "react";
import type { WrappedReport } from "@/lib/types";
import type { CardId } from "@/components/cards/StoryCards";
import { StoryPlayer } from "@/components/story/StoryPlayer";
import { ReportPage } from "@/components/report/ReportPage";
import { ShareSheet } from "@/components/share/ShareSheet";
import { isDemoSlugClient } from "@/lib/demoSlugs";

interface WrappedExperienceProps {
  initialReport: WrappedReport;
  initialViews?: number;
  startInStoryMode?: boolean;
}

export function WrappedExperience({ initialReport, startInStoryMode = true }: WrappedExperienceProps) {
  const [report] = useState<WrappedReport>(initialReport);
  const [story, setStory] = useState(startInStoryMode);
  const [share, setShare] = useState<{ open: boolean; card?: CardId }>({ open: false });
  const isSample = isDemoSlugClient(report.slug);

  const openShare = useCallback((card?: CardId) => setShare({ open: true, card }), []);
  const exitStory = useCallback(() => {
    setStory(false);
    window.scrollTo({ top: 0 });
  }, []);

  return (
    <>
      <ReportPage report={report} isSample={isSample} onPlayStory={() => setStory(true)} onShare={openShare} />
      {story && <StoryPlayer report={report} isSample={isSample} onExit={exitStory} onShare={openShare} />}
      <ShareSheet
        open={share.open}
        report={report}
        initialCard={share.card}
        onClose={() => setShare({ open: false })}
      />
    </>
  );
}
