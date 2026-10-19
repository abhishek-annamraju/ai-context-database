import type { ButtonHTMLAttributes, ReactNode } from "react";
import { StepWhyButton } from "./StepWhy";
import { STEPS } from "@/lib/steps";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Card({ children, className, title, action }: { children: ReactNode; className?: string; title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={cx("rounded-2xl border border-paper-line bg-paper-card p-5 shadow-card", className)}>
      {(title || action) && (
        <header className="mb-3 flex items-start justify-between gap-3">
          {title && <h2 className="font-serif text-lg font-semibold text-ink">{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

type Variant = "primary" | "secondary" | "ghost" | "danger" | "ok";
export function Button({ variant = "secondary", className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const v: Record<Variant, string> = {
    primary: "bg-brand text-white hover:bg-brand-deep border-brand shadow-sm",
    secondary: "bg-white text-ink border-brand/25 hover:border-brand/50 hover:bg-brand-soft",
    ghost: "bg-transparent text-ink-soft border-transparent hover:bg-brand-soft hover:text-ink",
    danger: "bg-white text-bad border-bad/30 hover:bg-bad-soft",
    ok: "bg-white text-ok border-ok/30 hover:bg-ok-soft",
  };
  return (
    <button
      className={cx(
        "inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50",
        v[variant],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "ok" | "bad" | "warn" | "brand" | "glow"; className?: string }) {
  const t = {
    neutral: "bg-paper-peri text-ink-soft",
    ok: "bg-ok-soft text-ok",
    bad: "bg-bad-soft text-bad",
    warn: "bg-warn-soft text-warn",
    brand: "bg-brand-soft text-brand",
    glow: "bg-glow-soft text-glow",
  }[tone];
  return <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", t, className)}>{children}</span>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-paper-line bg-paper-card px-4 py-3 shadow-card">
      <div className="text-xs uppercase tracking-wide text-ink-faint">{label}</div>
      <div className="mt-1 font-serif text-2xl font-semibold text-ink">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-ink-soft">{hint}</div>}
    </div>
  );
}

export function PageHeader({ step, title, intro, todo, children, why }: { step?: number; title: string; intro?: ReactNode; todo?: string; children?: ReactNode; why?: "overview" }) {
  const slug = why ?? STEPS.find((s) => s.n === step)?.slug;
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        {(step || slug) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {step && <span className="text-xs font-semibold uppercase tracking-widest text-glow">Step {step}</span>}
            {slug && <StepWhyButton slug={slug} variant="text" />}
          </div>
        )}
        <h1 className="font-serif text-[1.75rem] font-semibold leading-tight text-ink">{title}</h1>
        {intro && <p className="mt-2 text-ink-soft">{intro}</p>}
        {todo && (
          <p className="mt-3 inline-flex items-start gap-2 rounded-lg bg-brand-soft px-3 py-1.5 text-sm text-brand-deep">
            <span aria-hidden>→</span>
            <span><span className="sr-only">What to do here: </span>{todo}</span>
          </p>
        )}
      </div>
      {children && <div className="flex gap-2">{children}</div>}
    </header>
  );
}

/** The heading of one tab inside a step: same content as a page header, one level down. */
export function SubHeader({ title, intro, todo, children }: { title: string; intro?: ReactNode; todo?: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        <h2 className="font-serif text-2xl font-semibold text-ink">{title}</h2>
        {intro && <p className="mt-1.5 text-ink-soft">{intro}</p>}
        {todo && (
          <p className="mt-3 inline-flex items-start gap-2 rounded-lg bg-brand-soft px-3 py-1.5 text-sm text-brand-deep">
            <span aria-hidden>→</span>
            <span><span className="sr-only">What to do here: </span>{todo}</span>
          </p>
        )}
      </div>
      {children && <div className="flex gap-2">{children}</div>}
    </div>
  );
}

/** Tabs that live in the URL (?tab=), so each tab can be linked to and the browser's back works. */
export function Tabs({ tabs, active, onChange, label }: { tabs: { id: string; label: string; done?: boolean }[]; active: string; onChange: (id: string) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="mb-6 flex flex-wrap gap-1 rounded-2xl border border-paper-line bg-white p-1 shadow-card">
      {tabs.map((t) => (
        <button key={t.id} role="tab" id={`tab-${t.id}`} aria-selected={t.id === active} aria-controls={`panel-${t.id}`} onClick={() => onChange(t.id)}
          onKeyDown={(e) => {
            const i = tabs.findIndex((x) => x.id === t.id);
            const n = e.key === "ArrowRight" ? tabs[(i + 1) % tabs.length] : e.key === "ArrowLeft" ? tabs[(i - 1 + tabs.length) % tabs.length] : null;
            if (n) (e.preventDefault(), onChange(n.id), document.getElementById(`tab-${n.id}`)?.focus());
          }}
          tabIndex={t.id === active ? 0 : -1}
          className={cx("inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium sm:flex-none", t.id === active ? "bg-brand text-white shadow-sm" : "text-ink hover:bg-brand-soft")}>
          {t.label}
          {t.done && <span aria-label="(done)" className={cx("grid h-4 w-4 place-items-center rounded-full text-[10px]", t.id === active ? "bg-white/25" : "bg-ok text-white")}>✓</span>}
        </button>
      ))}
    </div>
  );
}

export function Progress({ value, label, tone = "brand" }: { value: number; label?: string; tone?: "brand" | "glow" | "ok" }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  const bar = { brand: "bg-brand", glow: "bg-glow", ok: "bg-ok" }[tone];
  return (
    <div>
      {label && (
        <div className="mb-1 flex justify-between text-xs text-ink-soft">
          <span>{label}</span>
          <span>{pct}%</span>
        </div>
      )}
      <div className="h-2 overflow-hidden rounded-full bg-paper-peri" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className={cx("h-full rounded-full transition-[width] duration-500", bar)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-paper-line bg-paper p-8 text-center">
      <div className="font-serif text-lg text-ink">{title}</div>
      {children && <div className="mt-2 text-sm text-ink-soft">{children}</div>}
    </div>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-ink-soft" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-paper-line border-t-brand" aria-hidden />
      {label}…
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return <div className="rounded-lg border border-bad/30 bg-bad-soft px-3 py-2 text-sm text-bad">{String((error as Error).message ?? error)}</div>;
}

export const TRUST_TONE: Record<string, "ok" | "brand" | "warn" | "bad" | "neutral"> = { A: "ok", B: "brand", C: "warn", D: "bad", E: "bad", F: "bad" };

export function Code({ children }: { children: string }) {
  return <pre className="overflow-x-auto rounded-lg bg-ink p-3 text-xs leading-relaxed text-paper-peri"><code>{children}</code></pre>;
}

export function DataTable({ columns, rows, max = 50 }: { columns: string[]; rows: unknown[][]; max?: number }) {
  const fmt = (v: unknown) => (v === null || v === undefined ? <span className="text-ink-faint">NULL</span> : typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : String(v));
  return (
    <div className="overflow-x-auto rounded-lg border border-paper-line">
      <table className="w-full text-left text-sm">
        <thead className="bg-paper text-xs uppercase tracking-wide text-ink-faint">
          <tr>{columns.map((c, i) => <th key={i} className="px-3 py-2 font-medium">{c}</th>)}</tr>
        </thead>
        <tbody>
          {rows.slice(0, max).map((r, i) => (
            <tr key={i} className="border-t border-paper-line">
              {r.map((v, j) => <td key={j} className="whitespace-nowrap px-3 py-1.5 tabular-nums">{fmt(v)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > max && <div className="border-t border-paper-line px-3 py-1.5 text-xs text-ink-faint">{rows.length - max} more rows</div>}
    </div>
  );
}
