/**
 * Step 3: one company, four ids. Each Postgres org is linked to its Stripe customer (by the org_id in
 * Stripe's metadata, else by the billing email's domain), its Salesforce account (by website domain)
 * and its Zendesk organization (by domain). When the keys disagree but the names match exactly, the link
 * is only suggested, for a person to confirm.
 */
import type { RawData, Region } from "./types";

export type LinkHow = "org_id" | "domain" | "name (suggested)" | null;
export interface Entity {
  org: string; name: string; domain: string; country: Region; owner: string; arr: number; renewal: string; segment: "enterprise" | "mid";
  ids: { pg: string; stripe: string | null; sf: string | null; zd: number | null };
  how: { stripe: LinkHow; sf: LinkHow; zd: LinkHow };
}

const host = (url: string) => url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
const emailDomain = (e: string) => e.split("@")[1] ?? "";

export function resolveIdentities(raw: RawData) {
  const byOrg = new Map(raw.customers.map((c) => [c.metadata.org_id, c]));
  const byEmail = new Map(raw.customers.map((c) => [emailDomain(c.email), c]));
  const sfByHost = new Map(raw.sfAccounts.map((a) => [host(a.Website), a]));
  const sfByName = new Map(raw.sfAccounts.map((a) => [a.Name, a]));
  const zdByDomain = new Map(raw.zdOrgs.flatMap((z) => z.domain_names.map((d) => [d, z] as const)));
  const zdByName = new Map(raw.zdOrgs.map((z) => [z.name, z]));
  const sub = new Map(raw.subscriptions.map((s) => [s.org_id, s]));

  const entities: Entity[] = raw.orgs.map((o) => {
    const sOrg = byOrg.get(o.org_id), sDom = byEmail.get(o.domain);
    const sfD = sfByHost.get(o.domain), sfN = sfByName.get(o.name);
    const zdD = zdByDomain.get(o.domain), zdN = zdByName.get(o.name);
    const sf = sfD ?? sfN ?? null;
    return {
      org: o.org_id, name: o.name, domain: o.domain, country: o.country,
      owner: sf?.OwnerId ?? "", arr: sf?.ARR__c ?? (sub.get(o.org_id)?.mrr ?? 0) * 12, renewal: sf?.Renewal_Date__c ?? sub.get(o.org_id)?.renews_on ?? "", segment: sf?.Segment__c ?? "mid",
      ids: { pg: o.org_id, stripe: (sOrg ?? sDom)?.id ?? null, sf: sf?.Id ?? null, zd: (zdD ?? zdN)?.id ?? null },
      how: { stripe: sOrg ? "org_id" : sDom ? "domain" : null, sf: sfD ? "domain" : sfN ? "name (suggested)" : null, zd: zdD ? "domain" : zdN ? "name (suggested)" : null },
    };
  });
  const sure = (e: Entity) => e.how.stripe !== null && e.how.sf === "domain" && e.how.zd === "domain";
  const linked = entities.filter(sure).length;
  const suggested = entities.filter((e) => !sure(e)).length;
  const viaFallback = entities.filter((e) => e.how.stripe === "domain").length;
  return {
    entities, linked, suggested, viaFallback, total: entities.length,
    byOrg: new Map(entities.map((e) => [e.org, e])),
    byStripe: new Map(entities.filter((e) => e.ids.stripe).map((e) => [e.ids.stripe!, e])),
    byZd: new Map(entities.filter((e) => e.ids.zd !== null).map((e) => [e.ids.zd!, e])),
    bySf: new Map(entities.filter((e) => e.ids.sf).map((e) => [e.ids.sf!, e])),
  };
}
export type Identity = ReturnType<typeof resolveIdentities>;
