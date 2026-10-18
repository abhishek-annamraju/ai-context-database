import type { ButtonHTMLAttributes, ReactNode } from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Card({ children, className, title, action }: { children: ReactNode; className?: string; title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={cx("rounded-xl border border-paper-line bg-paper-card p-5 shadow-[0_1px_0_rgba(0,0,0,0.03)]", className)}>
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
    primary: "bg-brand text-white hover:bg-[#162c49] border-brand",
    secondary: "bg-white text-ink border-paper-line hover:bg-paper",
    ghost: "bg-transparent text-ink-soft border-transparent hover:bg-paper",
    danger: "bg-white text-bad border-red-200 hover:bg-red-50",
    ok: "bg-white text-ok border-green-200 hover:bg-green-50",
  };
  return (
    <button
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50",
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
    neutral: "bg-stone-100 text-ink-soft",
    ok: "bg-green-50 text-ok",
    bad: "bg-red-50 text-bad",
    warn: "bg-amber-50 text-amber-800",
    brand: "bg-brand-soft text-brand",
    glow: "bg-glow-soft text-amber-900",
  }[tone];
  return <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", t, className)}>{children}</span>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-xl border border-paper-line bg-paper-card px-4 py-3">
      <div className="text-xs uppercase tracking-wide text-ink-faint">{label}</div>
      <div className="mt-1 font-serif text-2xl font-semibold text-ink">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-ink-soft">{hint}</div>}
    </div>
  );
}

export function PageHeader({ step, title, intro, todo, children }: { step?: number; title: string; intro?: ReactNode; todo?: string; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        {step && <div className="text-xs font-semibold uppercase tracking-widest text-glow">Step {step}</div>}
        <h1 className="font-serif text-3xl font-semibold text-ink">{title}</h1>
        {intro && <p className="mt-2 text-ink-soft">{intro}</p>}
        {todo && (
          <p className="mt-3 inline-flex items-start gap-2 rounded-lg bg-glow-soft px-3 py-1.5 text-sm text-amber-950">
            <span aria-hidden>→</span>
            <span><span className="sr-only">What to do here: </span>{todo}</span>
          </p>
        )}
      </div>
      {children && <div className="flex gap-2">{children}</div>}
    </header>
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
      <div className="h-2 overflow-hidden rounded-full bg-stone-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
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
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-stone-300 border-t-brand" aria-hidden />
      {label}…
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-bad">{String((error as Error).message ?? error)}</div>;
}

export const TRUST_TONE: Record<string, "ok" | "brand" | "warn" | "bad" | "neutral"> = { A: "ok", B: "brand", C: "warn", D: "bad", E: "bad", F: "bad" };

export function Code({ children }: { children: string }) {
  return <pre className="overflow-x-auto rounded-lg bg-[#1c1917] p-3 text-xs leading-relaxed text-stone-100"><code>{children}</code></pre>;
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
