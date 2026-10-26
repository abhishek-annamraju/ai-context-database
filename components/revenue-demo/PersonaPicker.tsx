"use client";
/** Who is asking: five Keyline Identity people. The choice sets the question set and what the answers may show. */
import { ROLES, VIEWERS, type Role } from "@/lib/demos/revenue/roles";
import { cx } from "./parts";

/** `value` null shows nothing picked yet (the walkthrough picks on its click); each choice carries a cue for the cursor. */
export function PersonaPicker({ value, onChange, label = "Persona" }: { value: Role | null; onChange: (r: Role) => void; label?: string }) {
  return (
    <div className="space-y-1.5" role="radiogroup" aria-label={label}>
      {ROLES.map((r) => {
        const v = VIEWERS[r], on = r === value;
        return (
          <button key={r} type="button" role="radio" aria-checked={on} data-cue={`persona-${r}`} onClick={() => onChange(r)} title={v.blurb}
            className={cx("flex w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-sm", on ? "border-brand bg-brand-soft text-ink" : "border-paper-line text-ink hover:border-brand/40")}>
            <span aria-hidden>{v.emoji}</span>
            <span className="min-w-0"><b>{v.label}</b> <span className={on ? "text-ink" : "text-ink-soft"}>· {v.name}</span></span>
            {on && <span aria-hidden className="ml-auto text-brand">✓</span>}
          </button>
        );
      })}
    </div>
  );
}
