"use client";
/**
 * The demo players' clock (/procurement-demo, /revenue-gtm-demo), as in /demo: how far into the current moment we are
 * (t, ms at 1×), and whether motion is reduced. Everything on screen is worked out from t, so
 * pausing freezes it all and seeking lands mid-moment.
 */
import { createContext, useContext, useEffect, useMemo, useState, type CSSProperties } from "react";
import { WORD_MS } from "@/lib/demos/player";

export const Clock = createContext({ t: 0, reduced: false });

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/**
 * How far into a scene we are, for screens that span several scenes: -Infinity before it,
 * Infinity once it's over (or with reduced motion), and t while it plays.
 */
export function useSceneTime<Id extends string>(order: readonly Id[], current: Id) {
  const { t, reduced } = useContext(Clock);
  return (s: Id) => {
    const a = order.indexOf(current), b = order.indexOf(s);
    return b < a ? Infinity : b > a ? -Infinity : reduced ? Infinity : t;
  };
}

/** Text that streams in word by word from `at` ms, measured on `now` (the moment's clock by default). Words hold their place, so lines never reflow. */
export function Stream({ text, at = 0, now }: { text: string; at?: number; now?: number }) {
  const { t, reduced } = useContext(Clock);
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text]);
  const x = now ?? (reduced ? Infinity : t);
  const n = x < at ? 0 : Math.min(words.length, Math.floor((x - at) / WORD_MS) + 1);
  return <>{words.map((w, k) => <span key={k} className="transition-opacity duration-[400ms]" style={{ opacity: k < n ? 1 : 0 }}>{w}{k < words.length - 1 ? " " : ""}</span>)}</>;
}

/** A box that appears from `at` ms (on `now`), and stays put while paused. */
export function reveal(now: number, at: number): CSSProperties {
  const on = now >= at;
  return { opacity: on ? 1 : 0, transform: on ? "none" : "translateY(8px) scale(.97)", transition: "opacity 350ms ease-out, transform 350ms ease-out" };
}

/** 0 → 1 over `ms`, starting at `at`. */
export const progress = (now: number, at: number, ms: number) => (now === Infinity ? 1 : Math.max(0, Math.min(1, (now - at) / ms)));

export function useReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)");
    setR(m.matches);
    const on = () => setR(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return r;
}

export function useNow() {
  const { t, reduced } = useContext(Clock);
  return reduced ? Infinity : t;
}
