"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";

/** Framer Motion settings for the whole site: honour the visitor's "reduce motion" setting. */
export function MotionRoot({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
