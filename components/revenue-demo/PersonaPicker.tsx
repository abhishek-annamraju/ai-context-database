"use client";
/** Who is asking: five Keyline Identity people. The choice sets the question set and what the answers may show. */
import { ROLES, VIEWERS, type Role } from "@/lib/demos/revenue/roles";
import { cx } from "./parts";

export function PersonaPicker({ value, onChange, label = "Pick a persona", compact = false }: { value: Role; onChange: (r: Role) => void; label?: string; compact?: boolean }) {
  return (
    <fieldset className="min-w-0">
      <legend className={cx("font-semibold text-ink", compact ? "mb-1.5 text-sm" : "mb-2 text-base")}>{label}</legend>
      <div className={cx("grid gap-2", compact ? "grid-cols-2 sm:grid-cols-5" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-5")}>
        {ROLES.map((r) => {
          const v = VIEWERS[r], on = r === value;
          return (
            <label key={r} className={cx("relative flex min-h-[44px] cursor-pointer gap-2 rounded-xl border py-2 pl-3 pr-7 transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand", on ? "border-brand bg-brand-soft" : "border-paper-line bg-white hover:border-brand/40")}>
              <input type="radio" name={`persona-${label}`} value={r} checked={on} onChange={() => onChange(r)} className="sr-only" />
              <span aria-hidden className="text-xl leading-6">{v.emoji}</span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink">{v.label}<span className={cx("font-normal", on ? "text-ink" : "text-ink-soft")}> · {v.name}</span></span>
                {!compact && <span className={cx("mt-0.5 block text-xs", on ? "text-ink" : "text-ink-soft")}>{v.blurb}</span>}
              </span>
              {on && <span aria-hidden className="absolute right-2 top-2 grid h-4 w-4 place-items-center rounded-full bg-brand text-[10px] text-white">✓</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
