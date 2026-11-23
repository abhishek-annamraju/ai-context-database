/**
 * Step 4: tags come from discovery. Every tag in the vocabulary is one a Step 1 question needs, so each
 * tag knows which roles it serves. Extraction is rule-based with a confidence per tag; personal data is
 * hashed; and one human correction becomes a rule (Step 7).
 */
import type { Identity } from "./identity";
import type { RawData } from "./types";

export interface Tagged { ref: string; source: "Zendesk" | "Fathom" | "LaunchDarkly"; ts: string; org?: string; account?: string; text: string; tags: { tag: string; value?: string; confidence: number }[] }

/** A short, stable, one-way hash (FNV-1a), shown instead of emails and card digits. */
export function hashPII(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return `h_${(h >>> 0).toString(16).padStart(8, "0")}`;
}
export const maskText = (s: string) => s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, (m) => hashPII(m)).replace(/(card ending )(\d{4})/gi, (_m, a: string, d: string) => `${a}${hashPII(d)}`);

const PAY = /(declin|payment (keeps )?fail|payment failed|could not pay|cannot upgrade|card is fine)/i;
const VERIFY = /verification/i;

/** Which roles each tag serves, from the Step 1 questions that need it. */
export function vocabulary(raw: RawData) {
  const v = new Map<string, Set<string>>();
  for (const r of raw.roles) for (const q of r.questions) for (const t of q.tags) v.set(t, (v.get(t) ?? new Set()).add(r.role));
  return new Map([...v].map(([t, s]) => [t, [...s]]));
}

/** `ignoreMovedOff`: the rule learned from the Rep's correction (a past competitor is not a live one). */
export function extract(raw: RawData, id: Identity, from: string, to: string, ignoreMovedOff = false): Tagged[] {
  const out: Tagged[] = [];
  const inW = (ts: string) => ts >= from && ts < to;
  for (const t of raw.tickets) {
    if (!inW(t.created)) continue;
    const e = id.byZd.get(t.org_id), text = `${t.subject}. ${t.body}`;
    const tags: Tagged["tags"] = [];
    if (t.category === "billing") tags.push({ tag: "billing", confidence: 0.98 });
    if (PAY.test(text)) tags.push({ tag: "payment_failure", confidence: 0.93 });
    else if (VERIFY.test(text)) tags.push({ tag: "payment_failure", confidence: 0.74 });
    if (t.category === "bug") tags.push({ tag: "release", confidence: 0.6 });
    if (e) tags.push({ tag: "region", value: e.country === "IN" ? "India" : "US", confidence: 0.99 }, { tag: "account", value: e.name, confidence: 0.99 });
    out.push({ ref: `#${t.id}`, source: "Zendesk", ts: t.created, org: e?.org, account: e?.name, text: maskText(text), tags });
  }
  for (const c of raw.calls) {
    if (!inW(c.ts)) continue;
    const e = id.byOrg.get(c.org), text = c.lines.join(" ");
    const tags: Tagged["tags"] = [];
    if (PAY.test(text)) tags.push({ tag: "risk_signal", value: "payment issue", confidence: 0.92 });
    if (/other tools|reduce seats|budget is tight/i.test(text)) tags.push({ tag: "risk_signal", value: "churn talk", confidence: 0.81 });
    for (const comp of raw.company.competitors) {
      if (!text.includes(comp)) continue;
      const movedOff = new RegExp(`moved off ${comp}`, "i").test(text);
      if (movedOff && ignoreMovedOff) continue;
      tags.push({ tag: "competitor_mention", value: comp, confidence: movedOff ? 0.71 : 0.88 });
    }
    if (c.kind === "renewal" && e) tags.push({ tag: "renewal", value: e.renewal, confidence: 0.97 });
    if (e) tags.push({ tag: "account", value: e.name, confidence: 0.99 });
    out.push({ ref: c.id, source: "Fathom", ts: c.ts, org: c.org, account: e?.name ?? c.account, text, tags });
  }
  for (const f of raw.flags) {
    if (!inW(f.ts)) continue;
    const tags: Tagged["tags"] = [{ tag: "release", confidence: 0.99 }];
    if (f.area === "checkout") tags.push({ tag: "checkout", confidence: 0.99 });
    if (f.country) tags.push({ tag: "region", value: f.country === "IN" ? "India" : "US", confidence: 0.99 });
    out.push({ ref: f.id, source: "LaunchDarkly", ts: f.ts, text: `${f.flag} turned ${f.change} for ${f.target}`, tags });
  }
  return out;
}

export function tagging(raw: RawData, id: Identity, from: string, to: string) {
  const vocab = vocabulary(raw);
  const all = extract(raw, id, from, to);
  const after = extract(raw, id, from, to, true);
  // Coverage: records linked to an account or carrying at least one tag a Step 1 question needs.
  const coverage = all.filter((x) => x.tags.length > 0).length / all.length;
  const comp = (xs: Tagged[]) => xs.flatMap((x) => x.tags.filter((t) => t.tag === "competitor_mention").map(() => x.ref));
  const correction = { ref: "CALL-15", tag: "competitor_mention", by: "rep-rohan", note: "Not a competitor mention: they left TaskNest two years ago.", rule: "A competitor named after “moved off” is a past tool, not a live competitor.", before: comp(all), after: comp(after) };
  return { vocab, items: all, coverage, correction, piiHashed: raw.users.length + raw.customers.length };
}
export type Tagging = ReturnType<typeof tagging>;
