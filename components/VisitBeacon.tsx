"use client";
/** Sends one small beacon per page view, so /admin/visitors can list who visited (see lib/visits.ts). */
import { usePathname } from "next/navigation";
import { useEffect } from "react";

export function VisitBeacon() {
  const path = usePathname();
  useEffect(() => {
    if (!path || path.startsWith("/admin")) return;
    const body = JSON.stringify({ path, referrer: document.referrer || null });
    try {
      if (!navigator.sendBeacon?.("/api/visit", new Blob([body], { type: "text/plain" }))) fetch("/api/visit", { method: "POST", body, keepalive: true }).catch(() => {});
    } catch { /* never get in the way of the page */ }
  }, [path]);
  return null;
}
