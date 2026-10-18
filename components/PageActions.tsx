"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export const PAGE_ACTIONS_ID = "page-actions";

/** Puts a page's Back / Continue controls in the sticky bar at the top, so they never need a scroll to reach. */
export function PageActions({ children }: { children: React.ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => setEl(document.getElementById(PAGE_ACTIONS_ID)), []);
  return el ? createPortal(children, el) : null;
}
