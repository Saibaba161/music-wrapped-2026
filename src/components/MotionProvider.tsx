"use client";

import { MotionConfig } from "framer-motion";
import type { ReactNode } from "react";

/** Everything moves, unless the phone asks for less motion: then it just appears. */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
