"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { cx } from "@/components/ui";
import type { ModelAction } from "@/lib/model/apply";
import type { ModelView } from "@/lib/model/service";
import { familyOf, type ContextItem } from "@/lib/model/types";
import { tintAt } from "@/lib/tints";

export interface ModelCtx {
  view: ModelView;
  /** Apply checked edits; resolves with what changed (or throws with the reason). */
  act: (actions: ModelAction[], reason: string) => Promise<string[]>;
  reload: () => Promise<void>;
  /** Navigate inside Step 2 (overview, a collection, a details view, an item). */
  go: (to: { view?: string; family?: string | null; origin?: string | null; item?: string | null }) => void;
  me: string;
}
export const Ctx = createContext<ModelCtx | null>(null);
export const useModel = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useModel outside Step 2");
  return c;
};

export const itemById = (v: ModelView, id: string) => v.model.items.find((i) => i.id === id);
export const nameOf = (v: ModelView, id: string) => itemById(v, id)?.name ?? id;
/** Findings that need attention (not info) for an item. */
export const attentionFor = (v: ModelView, id: string) => v.readiness.findings.filter((f) => f.itemId === id && f.severity !== "info");

/** Family colours for SVG (same order as lib/tints TINTS: indigo, cyan, violet, teal, amber, rose). */
const HEX = [
  { solid: "#4F46E5", soft: "#E4E6FF", ink: "#3730A3" }, { solid: "#0E9ACB", soft: "#DDF4FC", ink: "#0B5F7C" }, { solid: "#7C4DFF", soft: "#EEE6FF", ink: "#5B21B6" },
  { solid: "#0F9B78", soft: "#DAF5EC", ink: "#0B6450" }, { solid: "#D97F00", soft: "#FFEFD3", ink: "#7A4300" }, { solid: "#E0457A", soft: "#FFE4EC", ink: "#951A45" },
];
export const FAMILY_HEX = (family: string) => HEX[familyOf(family).tint % HEX.length];
/** The one text that says what an item is. */
export const primaryText = (it: ContextItem) => it.meaning?.definition ?? it.description ?? (it.spec?.statement as string | undefined) ?? (it.spec?.formula as string | undefined) ?? "";
/** Confirmed = a person kept it (the review deck or "Mark verified"); otherwise it's still the industry default. */
export const isConfirmed = (it: ContextItem) => !!it.evidence?.verified;

export const STATUS_TONE: Record<string, string> = {
  draft: "bg-tint-amber-soft text-tint-amber-ink",
  active: "bg-ok-soft text-tint-teal-ink",
  deprecated: "bg-paper-peri text-ink-soft",
  superseded: "bg-paper-peri text-ink-soft",
};
export const SEV_TONE = { blocker: "bg-bad-soft text-bad border-bad/30", warning: "bg-warn-soft text-ink border-warn/40", info: "bg-paper text-ink-soft border-paper-line" } as const;
export const ORIGIN_LABEL: Record<string, string> = {
  template: "Industry template", focus_area: "Focus area", question: "Your question", pinned: "Step 1 meaning", role: "Your role", schema: "Database schema",
  evidence: "Source evidence", inference: "Inferred", human: "Edited by a person", wis: "Wis", import: "Import", extraction: "Extraction", feedback: "Feedback",
};

export function Pill({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold", className)}>{children}</span>;
}

export function FamilyIcon({ family, size = "md" }: { family: string; size?: "sm" | "md" | "lg" }) {
  const f = familyOf(family);
  const t = tintAt(f.tint);
  const box = { sm: "h-7 w-7 rounded-lg", md: "h-10 w-10 rounded-xl", lg: "h-12 w-12 rounded-xl" }[size];
  return <span aria-hidden className={cx("grid shrink-0 place-items-center shadow-sm", box, t.tile)}><Icon name={f.icon} className={size === "sm" ? "h-4 w-4" : "h-6 w-6"} /></span>;
}

/** Text field with a visible label. */
export function Field({ label, value, onChange, multiline, placeholder, type = "text", hint }: { label: string; value: string; onChange: (v: string) => void; multiline?: boolean; placeholder?: string; type?: string; hint?: string }) {
  const id = useRef(`f-${Math.random().toString(36).slice(2, 8)}`).current;
  const cls = "mt-1 w-full rounded-lg border border-paper-edge bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-faint";
  return (
    <div>
      <label htmlFor={id} className="text-xs font-semibold text-ink-soft">{label}</label>
      {multiline ? <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} rows={3} placeholder={placeholder} className={cls} />
        : <input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cx(cls, "min-h-[40px]")} />}
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}

/** A list of short strings, edited one per line. */
export function ListField({ label, value, onChange, hint }: { label: string; value: string[] | undefined; onChange: (v: string[]) => void; hint?: string }) {
  const [text, setText] = useState((value ?? []).join("\n"));
  useEffect(() => setText((value ?? []).join("\n")), [value]);
  return <Field label={label} multiline value={text} onChange={(t) => { setText(t); onChange(t.split("\n").map((x) => x.trim()).filter(Boolean)); }} hint={hint ?? "One per line"} />;
}

export function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  const id = useRef(`s-${Math.random().toString(36).slice(2, 8)}`).current;
  return (
    <div>
      <label htmlFor={id} className="text-xs font-semibold text-ink-soft">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 min-h-[40px] w-full rounded-lg border border-paper-edge bg-white px-2 text-sm text-ink">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-paper-edge bg-paper px-4 py-3 text-sm text-ink-soft">{children}</p>;
}

/** A row in any item list: opens the item. */
export function ItemRow({ it, onOpen, extra }: { it: ContextItem; onOpen: () => void; extra?: ReactNode }) {
  const { view } = useModel();
  const att = attentionFor(view, it.id);
  return (
    <button onClick={onOpen} className="flex w-full items-start gap-3 rounded-xl border border-paper-line bg-white px-3 py-2.5 text-left shadow-card transition-colors hover:border-brand/40 hover:bg-brand-soft/40">
      <FamilyIcon family={it.family} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-ink">{it.name}</span>
          {it.required && <Pill className="bg-tint-indigo-soft text-tint-indigo-ink">needed by a question</Pill>}
          <Pill className={STATUS_TONE[it.status]}>{it.status}</Pill>
          {it.ambiguity && it.ambiguity.resolution === "open" && <Pill className="bg-warn-soft text-ink">open meaning</Pill>}
          {att.length > 0 && <Pill className="bg-bad-soft text-bad">{att.length} to fix</Pill>}
          {isConfirmed(it) && <Pill className="bg-ok-soft text-tint-teal-ink">✓ confirmed</Pill>}
        </span>
        <span className="mt-0.5 block truncate text-sm text-ink-soft">{primaryText(it) || familyOf(it.family).singular}</span>
        <span className="mt-0.5 block font-mono text-[11px] text-ink-faint">{it.id}{it.owner ? ` · owner ${it.owner}` : ""}</span>
      </span>
      {extra}
    </button>
  );
}
