"use client";
import { useEffect, useRef, useState } from "react";
import type { Verdict } from "@/lib/engine/intent";

/**
 * A question card you can swipe (right = yes, left = not us, up = sort of) or answer
 * with the buttons / arrow keys. Pointer capture keeps the drag alive off the card.
 */
export function SwipeCard({ text, meta, onVerdict, autoFocus }: { text: string; meta?: string; onVerdict: (v: Verdict) => void; autoFocus?: boolean }) {
  const self = useRef<HTMLDivElement>(null);
  // Keep keyboard users on the deck: the next card takes focus after a swipe.
  useEffect(() => {
    if (autoFocus) self.current?.focus({ preventScroll: true });
  }, [autoFocus]);
  const [d, setD] = useState({ x: 0, y: 0 });
  const start = useRef<{ x: number; y: number } | null>(null);
  const last = useRef({ x: 0, y: 0 });
  const decide = (dx: number, dy: number): Verdict | null => (dx > 110 ? "yes" : dx < -110 ? "no" : dy < -90 ? "sort_of" : null);
  const v = decide(d.x, d.y);
  return (
    <div
      ref={self}
      tabIndex={0}
      aria-label={`Question card: ${text}. Right arrow yes, left arrow not us, up arrow sort of.`}
      onKeyDown={(e) => {
        const map: Record<string, Verdict> = { ArrowRight: "yes", ArrowLeft: "no", ArrowUp: "sort_of" };
        if (map[e.key]) (e.preventDefault(), onVerdict(map[e.key]));
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        start.current = { x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!start.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
        last.current = { x: e.clientX - start.current.x, y: e.clientY - start.current.y };
        setD(last.current);
      }}
      onLostPointerCapture={() => {
        const verdict = decide(last.current.x, last.current.y);
        last.current = { x: 0, y: 0 };
        start.current = null;
        setD({ x: 0, y: 0 });
        if (verdict) onVerdict(verdict);
      }}
      style={{ transform: `translate(${d.x}px, ${d.y}px) rotate(${d.x / 18}deg)`, touchAction: "none" }}
      className="relative cursor-grab select-none rounded-2xl border border-paper-line bg-white p-6 shadow-md outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-brand active:cursor-grabbing"
    >
      {v && (
        <span className={`absolute right-4 top-4 rounded-md px-2 py-0.5 text-xs font-bold uppercase ${v === "yes" ? "bg-green-100 text-ok" : v === "no" ? "bg-red-100 text-bad" : "bg-amber-100 text-amber-800"}`}>
          {v === "yes" ? "Yes" : v === "no" ? "Not us" : "Sort of"}
        </span>
      )}
      <p className="font-serif text-xl leading-snug text-ink">{text}</p>
      {meta && <p className="mt-3 text-xs text-ink-faint">{meta}</p>}
    </div>
  );
}
