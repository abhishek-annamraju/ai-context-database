"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { STEPS } from "@/lib/steps";
import { api } from "@/lib/client/api";
import { useApp, type Me } from "@/lib/client/store";
import { cx } from "./ui";
import { FeedbackWidget } from "./FeedbackWidget";

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { me, setMe, hydrate, hydrated } = useApp();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    api<Me>("/api/auth/me").then((m) => {
      if (!m.user) router.replace(`/login?next=${encodeURIComponent(path)}`);
      else setMe(m);
    });
    hydrate().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => setOpen(false), [path]);

  const logout = async () => {
    await api("/api/auth/logout", { method: "POST" });
    useApp.getState().reset();
    router.replace("/login");
  };

  const nav = (
    <nav aria-label="Steps" className="flex flex-col gap-0.5">
      <Link href="/" className={cx("rounded-lg px-3 py-2 text-sm", path === "/" ? "bg-brand text-white" : "text-ink-soft hover:bg-white")}>
        Overview
      </Link>
      {STEPS.map((s) => {
        const href = `/steps/${s.slug}`;
        const active = path === href;
        return (
          <Link key={s.slug} href={href} aria-current={active ? "page" : undefined} className={cx("flex items-center gap-2 rounded-lg px-3 py-2 text-sm", active ? "bg-brand text-white" : "text-ink-soft hover:bg-white")}>
            <span className={cx("grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold", active ? "bg-white/20" : "bg-stone-200 text-ink")}>{s.n}</span>
            {s.short}
          </Link>
        );
      })}
      {me?.user?.role === "admin" && (
        <Link href="/admin" className={cx("mt-2 rounded-lg px-3 py-2 text-sm", path === "/admin" ? "bg-brand text-white" : "text-ink-soft hover:bg-white")}>
          Admin
        </Link>
      )}
    </nav>
  );

  const usage = me?.usage;
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[232px_1fr]">
      <aside className="hidden border-r border-paper-line bg-[#f3efe7] p-4 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <Link href="/" className="mb-6 flex items-center gap-2">
          <img src="/images/logo.svg" alt="" className="h-8 w-8" />
          <div>
            <div className="font-serif text-base font-semibold leading-tight">Context Database</div>
            <div className="text-xs text-ink-faint">Ridgeline Energy</div>
          </div>
        </Link>
        {nav}
        <div className="mt-auto space-y-2 border-t border-paper-line pt-3 text-xs text-ink-soft">
          {me?.user && (
            <>
              <div className="font-medium text-ink">{me.user.name} <span className="text-ink-faint">· {me.user.role}</span></div>
              {usage && <div>AI spend ${usage.spent.toFixed(2)} of ${usage.limit.toFixed(2)}</div>}
              <div>{me.ai?.llm ? `Claude: ${me.ai.model}` : "Offline mode (no API key)"}</div>
              <button onClick={logout} className="text-brand underline-offset-2 hover:underline">Sign out</button>
            </>
          )}
        </div>
      </aside>
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-paper-line bg-[#f3efe7] px-4 py-3 lg:hidden">
        <Link href="/" className="font-serif font-semibold">Context Database</Link>
        <button aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen((o) => !o)} className="rounded-lg border border-paper-line bg-white px-3 py-1.5 text-sm">
          Menu
        </button>
      </div>
      {open && <div id="mobile-nav" className="border-b border-paper-line bg-[#f3efe7] p-3 lg:hidden">{nav}</div>}
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">{hydrated || !me ? children : children}</main>
      <FeedbackWidget />
    </div>
  );
}
