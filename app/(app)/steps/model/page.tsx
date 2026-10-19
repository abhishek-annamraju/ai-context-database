"use client";
/**
 * Step 2: the context database. A calm overview (six families, readiness, origins) over the full
 * model: collections, item profiles shaped by family, a model map, a review deck, relationships, versions, governance,
 * provenance, taxonomy, import/export, and review & approval. Wis proposes, people decide.
 */
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useState } from "react";
import { Collection } from "@/components/model/Collection";
import { Governance, ImportExport, Provenance, Review, Taxonomy, Versions } from "@/components/model/Details";
import { ItemProfile } from "@/components/model/ItemProfile";
import { ModelMap } from "@/components/model/ModelMap";
import { ReviewDeck } from "@/components/model/ReviewDeck";
import { Overview, Proposals } from "@/components/model/Overview";
import { Ctx, type ModelCtx } from "@/components/model/shared";
import { PageActions } from "@/components/PageActions";
import { Button, ErrorNote, Spinner } from "@/components/ui";
import { Wis } from "@/components/Wis";
import { api } from "@/lib/client/api";
import { useApp } from "@/lib/client/store";
import { useApi } from "@/lib/client/useApi";
import type { ModelAction } from "@/lib/model/apply";
import type { ModelView } from "@/lib/model/service";
import { STEPS } from "@/lib/steps";

function ModelStep() {
  const { data, error, reload } = useApi<ModelView>("/api/model");
  const { me, refreshProgress } = useApp();
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const view = sp.get("view") ?? "overview";
  const family = sp.get("family");
  const origin = sp.get("origin");
  const item = sp.get("item");

  const go: ModelCtx["go"] = useCallback((to) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(to)) {
      if (v === null || v === undefined) next.delete(k);
      else next.set(k, v);
    }
    if (to.view && !["collection", "relationships", "deck"].includes(to.view) && !("family" in to)) next.delete("family");
    if (to.view && to.view !== "collection") next.delete("origin");
    if (to.view === "overview") next.delete("view");
    const q = next.toString();
    router.push(q ? `${path}?${q}` : path, { scroll: true });
  }, [sp, router, path]);

  const act = useCallback(async (actions: ModelAction[], reason: string) => {
    const r = await api<{ done: string[]; errors: string[] }>("/api/model", { method: "POST", json: { op: "edit", actions, reason } });
    await Promise.all([reload(), refreshProgress()]);
    return r.done;
  }, [reload, refreshProgress]);
  const reloadAll = useCallback(async () => { await Promise.all([reload(), refreshProgress()]); }, [reload, refreshProgress]);

  const saveDraft = async () => {
    setSaving(true), setActionError(null);
    try {
      const r = await api<{ version: number }>("/api/model", { method: "POST", json: { op: "draft", label: "Saved draft" } });
      setNotice(`Draft saved as version ${r.version}.`);
      await reload();
    } catch (e) {
      setActionError(e);
    } finally {
      setSaving(false);
    }
  };

  if (!data) return <>{error ? <ErrorNote error={error} /> : <Spinner label="Drafting your context database" />}</>;
  const pending = data.changedSinceApproved ? data.changedSinceApproved.added.length + data.changedSinceApproved.removed.length + data.changedSinceApproved.changed.length : 0;
  const approvedClean = !!data.approved && !pending;
  const ctx: ModelCtx = { view: data, act, reload: reloadAll, go, me: me?.user?.name ?? "You" };

  return (
    <Ctx.Provider value={ctx}>
      <PageActions>
        {view === "overview" && !item
          ? <Link href="/steps/intent" className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl border border-brand/25 bg-white px-3.5 text-sm font-medium text-ink hover:bg-brand-soft">← Back</Link>
          : <button onClick={() => go({ view: "overview", item: null })} className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl border border-brand/25 bg-white px-3.5 text-sm font-medium text-ink hover:bg-brand-soft">← <span className="hidden sm:inline">&nbsp;Model overview</span><span className="sm:hidden">&nbsp;Overview</span></button>}
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          <Wis model={{ domain: data.domain, suggestions: data.readiness.findings.filter((f) => f.severity === "blocker" && f.itemId).slice(0, 2).map((f) => `Explain ${data.model.items.find((i) => i.id === f.itemId)?.name ?? ""}`), onProposals: reloadAll }} />
          <Button variant="secondary" className="hidden min-h-[44px] sm:inline-flex" disabled={saving} onClick={saveDraft}>{saving ? "Saving…" : "Save draft"}</Button>
          {approvedClean && view !== "review"
            ? <Link href="/steps/sources" className="inline-flex min-h-[44px] items-center rounded-xl bg-brand px-4 text-sm font-medium text-white shadow-sm hover:bg-brand-deep">Next: Step 3 · Sources →</Link>
            : view !== "review" && <Button variant="primary" className="min-h-[44px]" onClick={() => go({ view: "review", item: null })}>Review model</Button>}
        </div>
      </PageActions>

      <header className="mb-6">
        <div className="text-xs font-semibold uppercase tracking-widest text-glow">Context database · Step 2 of {STEPS.length}</div>
        <h1 className="mt-1 font-serif text-3xl font-semibold text-ink">{view === "overview" && !item ? "Here's your context database." : "Context database"}</h1>
        {view === "overview" && !item && <p className="mt-2 max-w-3xl text-ink-soft">Wis has organized the knowledge your AI needs to understand your business. Review, refine, and approve the model before continuing.</p>}
        <p className="mt-2 text-sm text-ink-soft" aria-live="polite">
          {data.company} · {data.approved ? `Approved version ${data.approved}${pending ? `, ${pending} unapproved ${pending === 1 ? "change" : "changes"}` : ""}` : "Draft, not approved yet"}
          {notice && <span className="ml-2 font-medium text-tint-teal-ink">✓ {notice}</span>}
        </p>
        <ErrorNote error={actionError} />
      </header>

      {item ? <ItemProfile key={item} id={item} /> : <>
        {view === "overview" && <Overview />}
        {view === "collection" && <Collection family={family} origin={origin} />}
        {view === "processes" && <Collection family="process" origin={null} />}
        {view === "relationships" && <ModelMap focus={family} />}
        {view === "deck" && <ReviewDeck family={family} />}
        {view === "governance" && <Governance />}
        {view === "provenance" && <Provenance />}
        {view === "versions" && <Versions />}
        {view === "taxonomy" && <Taxonomy />}
        {view === "io" && <ImportExport />}
        {view === "readiness" && <Review approving={false} />}
        {view === "review" && <>{data.proposals.length > 0 && <div className="mb-6"><Proposals /></div>}<Review approving /></>}
        {approvedClean && view === "review" && <p className="mt-6"><Link href="/steps/sources" className="font-medium text-brand-deep hover:underline">Continue to Step 3: Sources →</Link></p>}
      </>}
    </Ctx.Provider>
  );
}

export default function ModelPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <ModelStep />
    </Suspense>
  );
}
