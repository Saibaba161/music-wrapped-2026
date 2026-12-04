"use client";

import { useState } from "react";
import type { WrappedReport } from "@/lib/types";
import { StoryMode } from "./StoryMode";
import { WrappedDashboard } from "./WrappedDashboard";
import { ShareStudioModal } from "./ShareStudioModal";

interface WrappedExperienceProps {
  initialReport: WrappedReport;
  initialViews?: number;
  startInStoryMode?: boolean;
}

export function WrappedExperience({
  initialReport,
  initialViews,
  startInStoryMode = true,
}: WrappedExperienceProps) {
  const [report, setReport] = useState<WrappedReport>(initialReport);
  const [mode, setMode] = useState<"story" | "dashboard">(
    startInStoryMode ? "story" : "dashboard"
  );
  const [shareOpen, setShareOpen] = useState(false);

  return (
    <>
      {mode === "story" ? (
        <StoryMode
          report={report}
          onExitToDashboard={() => setMode("dashboard")}
          onOpenShare={() => setShareOpen(true)}
        />
      ) : (
        <WrappedDashboard
          report={report}
          views={initialViews}
          onLaunchStory={() => setMode("story")}
          onOpenShare={() => setShareOpen(true)}
        />
      )}

      <ShareStudioModal
        open={shareOpen}
        report={report}
        onClose={() => setShareOpen(false)}
        onSlugUpdated={(newSlug) => {
          setReport((prev) => ({ ...prev, slug: newSlug }));
          if (typeof window !== "undefined") {
            window.history.replaceState(null, "", `/w/${newSlug}`);
          }
        }}
      />
    </>
  );
}
