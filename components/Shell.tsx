"use client";
import Link from "next/link";
import { StepWhyButton, StepWhyDialog, isWhyKey, type WhyKey } from "./StepWhy";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { journey } from "@/lib/journey";
import { api } from "@/lib/client/api";
import { useApp, type Me } from "@/lib/client/store";
import { cx, Progress } from "./ui";
import { FeedbackWidget } from "./FeedbackWidget";
import { PAGE_ACTIONS_ID } from "./PageActions";

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { me, setMe, hydrate, progress, refreshProgress, markVisited, visited, intent, set, hydrated, tipsOff } = useApp();
  const router = useRouter();
  // Back to Step 1's world picker; picking another industry starts a fresh workspace there.
  const switchDomain = () => {
    if (intent) set({ intent: { ...intent, stage: "world" } });
    router.push("/steps/intent");
  };
  const [open, setOpen] = useState(false);

  // Every time someone opens the Overview or a step, its "Why this step?" tutorial opens by itself, until they turn tips off.
  const [tip, setTip] = useState<WhyKey | null>(null);
  const here = path === "/" ? "overview" : path.startsWith("/steps/") ? path.split("/")[2] : "";
  useEffect(() => {
    setTip(null);
    let skip = false;
    try { skip = localStorage.getItem("ctx.tips") === "off"; } catch { /* storage blocked: show tips */ }
    if (!hydrated || tipsOff || skip || !isWhyKey(here)) return;
    const t = setTimeout(() => setTip(here), 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here, hydrated]);

  useEffect(() => {
    api<Me>("/api/auth/me").then((m) => {
      if (!m.user) window.location.href = `/api/auth/auto?next=${encodeURIComponent(path)}`;
      else setMe(m);
    });
    hydrate().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Where am I on the journey: refresh on every page change.
  useEffect(() => {
    setOpen(false);
    const slug = path.startsWith("/steps/") ? path.split("/")[2] : null;
    if (slug) markVisited(slug);
    refreshProgress();
  }, [path, markVisited, refreshProgress]);

  const logout = async () => {
    await api("/api/auth/logout", { method: "POST" });
    useApp.getState().reset();
    window.location.href = "/login";
  };

  const j = journey(progress, visited);
  // Steps unlock as you go: show what you've reached plus the next one, not all eight upfront.
  const current = j.steps.findIndex((s) => path === `/steps/${s.slug}`);
  const reached = Math.max(current, ...j.steps.map((s, i) => (s.done || visited.includes(s.slug) ? i : -1)));
  const shown = j.steps.slice(0, Math.min(j.steps.length, Math.max(1, reached + 2)));
  const locked = j.steps.length - shown.length;
  const nav = (
    <nav aria-label="Steps" className="flex flex-col gap-0.5">
      <div className="group relative">
        <Link href="/" aria-current={path === "/" ? "page" : undefined} className={cx("flex min-h-[40px] items-center rounded-lg py-2 pl-3 pr-10 text-sm", path === "/" ? "bg-brand text-white shadow-sm" : "text-ink-soft hover:bg-brand-soft hover:text-ink")}>
          Overview
        </Link>
        <StepWhyButton slug="overview" className={whyCls(path === "/")} />
      </div>
      {shown.map((s) => {
        const href = `/steps/${s.slug}`;
        const active = path === href;
        return (
          <div key={s.slug} className="group relative">
          <Link href={href} aria-current={active ? "page" : undefined} className={cx("flex min-h-[40px] items-center gap-2 rounded-lg py-2 pl-3 pr-10 text-sm", active ? "bg-brand text-white shadow-sm" : "text-ink-soft hover:bg-brand-soft hover:text-ink")}>
            <span aria-hidden className={cx("grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold transition-colors duration-200", s.done ? "bg-ok text-white" : active ? "bg-white/20" : "bg-paper-line text-ink")}>
              {s.done ? "✓" : s.n}
            </span>
            <span className="flex-1">{s.short}</span>
            {s.done && <span className="sr-only">(done)</span>}
            {!s.done && j.next?.slug === s.slug && !active && <span className="text-[10px] font-semibold uppercase tracking-wide text-glow">next</span>}
          </Link>
          <StepWhyButton slug={s.slug} className={whyCls(active)} />
          </div>
        );
      })}
      {locked > 0 && <p className="px-3 pt-1 text-xs text-ink-faint">{locked} more {locked === 1 ? "step unlocks" : "steps unlock"} as you go</p>}
      <Link href="/demo" className="mt-2 flex min-h-[40px] items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-brand-deep hover:bg-brand-soft">
        <span aria-hidden className="grid h-5 w-5 place-items-center rounded-full bg-brand text-[9px] text-white">▶</span> Watch the walkthrough
      </Link>
      {me?.user?.role === "admin" && (
        <Link href="/admin" className={cx("mt-2 min-h-[40px] rounded-lg px-3 py-2 text-sm", path === "/admin" ? "bg-brand text-white shadow-sm" : "text-ink-soft hover:bg-brand-soft hover:text-ink")}>
          Admin
        </Link>
      )}
    </nav>
  );

  const usage = me?.usage;
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="hidden border-r border-paper-line bg-paper-card/85 p-4 backdrop-blur lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <Link href="/" className="mb-5 flex items-center gap-2">
          <img src="/images/logo.svg" alt="" className="h-8 w-8" />
          <div>
            <div className="font-serif text-base font-semibold leading-tight">Context Database</div>
            <div className="text-xs text-ink-faint">{progress?.company ?? "Ridgeline Energy"}</div>
          </div>
        </Link>
        <div className="mb-4"><Progress value={j.done / j.total} label={j.done ? `${j.done} ${j.done === 1 ? "step" : "steps"} done` : "Your journey"} tone="ok" /></div>
        {nav}
        {progress?.domain && (
          <div className="mt-auto mb-3 overflow-hidden rounded-xl border border-paper-line bg-white">
            <div className="relative h-16"><img src={`/images/worlds/${{ drilling: "energy", lending: "lending", sales: "sales" }[progress.domain] ?? "energy"}.webp`} alt="" className="h-full w-full object-cover" /></div>
            <div className="px-3 py-2">
              <div className="text-[11px] font-medium uppercase tracking-wide text-ink-soft">Current domain</div>
              <div className="text-sm font-semibold text-ink">{progress.company}</div>
              <button onClick={switchDomain} className="mt-1 inline-flex min-h-[32px] items-center gap-1 text-sm font-medium text-brand-deep hover:underline">⇄ Switch domain</button>
            </div>
          </div>
        )}
        <div className={cx(progress?.domain ? "" : "mt-auto", "space-y-1.5 border-t border-paper-line pt-3 text-xs text-ink-soft")}>
          {me?.user && (
            <>
              <div className="font-medium text-ink">{me.user.name} <span className="text-ink-faint">· {me.user.role}</span></div>
              {usage && <div>AI spend ${usage.spent.toFixed(2)} of ${usage.limit.toFixed(2)}</div>}
              <div>{me.ai?.llm ? `Claude: ${me.ai.model}` : "Offline mode (no API key)"}</div>
              {me.loginRequired && <button onClick={logout} className="text-brand underline-offset-2 hover:underline">Sign out</button>}
            </>
          )}
        </div>
      </aside>
      <div className="min-w-0">
        {/* One sticky bar for every width: the phone menu, then this page's Back / Continue and Feedback, always in reach. */}
        <header className="sticky top-0 z-20 border-b border-paper-line bg-paper-card/90 backdrop-blur">
          <div className="flex items-center justify-between gap-3 px-4 pt-3 lg:hidden">
            <Link href="/" className="font-serif font-semibold">Context Database</Link>
            <button aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen((o) => !o)} className="min-h-[40px] rounded-lg border border-paper-line bg-white px-3 py-1.5 text-sm">
              {open ? "Close" : `Journey · ${j.done} done`}
            </button>
          </div>
          {open && <div id="mobile-nav" className="max-h-[70vh] overflow-y-auto px-4 pt-3 lg:hidden">{nav}<FeedbackWidget inline /></div>}
          <div className="mx-auto flex min-h-[60px] w-full max-w-[1600px] items-center gap-3 px-4 py-2 sm:px-6 lg:px-8 2xl:px-12">
            <div id={PAGE_ACTIONS_ID} className="flex min-w-0 flex-1 items-center justify-between gap-3" />
            <div className="hidden lg:block"><FeedbackWidget /></div>
          </div>
        </header>
        <main className="mx-auto w-full min-w-0 max-w-[1600px] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pt-8 2xl:px-12">{children}</main>
        {tip && <StepWhyDialog slug={tip} open onClose={() => setTip(null)} onTipsOff={(off) => set({ tipsOff: off })} />}
      </div>
    </div>
  );
}

/** The "why this step?" button on a sidebar row: always there, quiet until the row is hovered. */
const whyCls = (active: boolean) => cx(
  "absolute right-1.5 top-1/2 -translate-y-1/2 transition-colors",
  active ? "text-white hover:bg-white/20" : "text-ink-faint hover:bg-white hover:text-ink group-hover:text-ink-soft",
);
