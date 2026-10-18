"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { NeedsContext, StepFooter } from "@/components/StepFooter";
import { ModelBanner } from "@/components/ModelBanner";
import { PageHeader, Tabs } from "@/components/ui";
import type { StepSlug } from "@/lib/journey";

/** A step made of tabs (the old steps it merged), with the tab in the URL. */
export function TabbedStep({ slug, step, title, intro, tabs, hint }: { slug: StepSlug; step: number; title: string; intro: string; tabs: { id: string; label: string; done?: boolean; panel: ReactNode }[]; hint: string }) {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const active = tabs.find((t) => t.id === sp.get("tab"))?.id ?? tabs[0].id;
  return (
    <>
      <PageHeader step={step} title={title} intro={intro} />
      <ModelBanner />
      <NeedsContext />
      <Tabs label={title} tabs={tabs} active={active} onChange={(id) => router.replace(`${path}?tab=${id}`, { scroll: false })} />
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={t.id !== active}>
          {t.id === active && t.panel}
        </div>
      ))}
      <StepFooter slug={slug} hint={hint} />
    </>
  );
}
