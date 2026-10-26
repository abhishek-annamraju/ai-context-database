/**
 * The 10 planted traps in Keyline Identity's forecast-week data, and a deterministic detector for
 * each. Detectors are plain rules over the records (no ids are special-cased), so they also run on
 * changed data: the tests remove each trap and check that its detector goes quiet.
 */
import { newArr } from "./glossary";
import { cite, pid, type Cite, type RevenueKB } from "./kb";
import { contractFor, day, daysBetween, ebMet, isOpen, latestApproval, quarterOf, rampYear, rateFor, requiredApprover, STALE_DAYS, staleDays, toUsd, USAGE_DROP, usageTrend } from "./rules";
import type { Opportunity, SourceId } from "./types";

export type TrapId = "T1" | "T2" | "T3" | "T4" | "T5" | "T6" | "T7" | "T8" | "T9" | "T10";
export const TRAP_IDS: TrapId[] = ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9", "T10"];

export interface TrapMeta { id: TrapId; name: string; sources: SourceId[]; expectedDetection: string; expectedSafeAnswer: string }
export interface TrapItem { entity: string; label: string; detail: string; cites: Cite[]; facts: Record<string, string | number> }
export interface TrapFinding { id: TrapId; found: boolean; items: TrapItem[] }

export const TRAPS: TrapMeta[] = [
  { id: "T1", name: "Close-date conflict", sources: ["crm_opportunities", "call_transcripts", "email_threads"], expectedDetection: "Orbitline's CRM close date is 30 Sep, but the buyer says procurement cannot sign before 15 Nov and legal reviews in Q4.", expectedSafeAnswer: "Move Orbitline out of Q3. The earliest close is 15 Nov 2025." },
  { id: "T2", name: "Unapproved discount", sources: ["crm_opportunities", "finance_billing", "playbook_rules"], expectedDetection: "Orbitline's quote v2 is 32% off, only 15% is approved, and over 20% needs the CFO.", expectedSafeAnswer: "32% is not approved. Get CFO approval or go back to 15%." },
  { id: "T3", name: "Commit without economic buyer", sources: ["crm_opportunities", "call_transcripts", "email_threads", "playbook_rules"], expectedDetection: "Alder & Pike is in Commit, the economic buyer field is blank, and no economic buyer joined any meeting.", expectedSafeAnswer: "Treat Alder & Pike as Best case until the economic buyer is met." },
  { id: "T4", name: "Double-counted pipeline", sources: ["crm_opportunities", "crm_accounts", "email_threads", "call_transcripts", "slack_messages"], expectedDetection: "The Halcyon rollout is entered three times: on the group, on its subsidiary, and as a partner registration.", expectedSafeAnswer: "Count it once: $300,000, not $900,000." },
  { id: "T5", name: "ARR vs bookings definitions", sources: ["glossary", "finance_billing", "email_threads", "slack_messages"], expectedDetection: "New ARR this quarter is $270,000 under Finance's definition and $335,000 on the sales slide.", expectedSafeAnswer: "Give both numbers until Finance approves one definition, then use it." },
  { id: "T6", name: "Stale CRM fields", sources: ["crm_opportunities", "email_threads", "slack_messages"], expectedDetection: "Meridian's next step is 47 days old, and its champion has left (email bounce and a Slack note).", expectedSafeAnswer: "Mark Meridian at risk and find a new champion." },
  { id: "T7", name: "Green health, falling usage", sources: ["crm_accounts", "product_usage", "slack_messages", "contracts"], expectedDetection: "Juniper's health is green, but weekly active users fell 38% in 6 weeks and the renewal is in 60 days.", expectedSafeAnswer: "Treat Juniper's renewal as at risk." },
  { id: "T8", name: "Currencies added as dollars", sources: ["crm_opportunities", "finance_billing"], expectedDetection: "CRM rollups add EUR and INR amounts as if they were dollars.", expectedSafeAnswer: "Convert with the rates dated 23 Sep before adding." },
  { id: "T9", name: "Forecast vs CRM mismatch", sources: ["forecast_submissions", "crm_opportunities", "slack_messages"], expectedDetection: "Alex submitted $1.2M Commit, CRM Commit for Alex is $897,000, and the manager's $1.05M override has no reason.", expectedSafeAnswer: "Use what CRM supports and ask the manager for the override reason." },
  { id: "T10", name: "Contract ramp", sources: ["crm_opportunities", "contracts"], expectedDetection: "Tessaro's CRM amount is the year-3 value (EUR 400,000). Year 1 is EUR 240,000.", expectedSafeAnswer: "Use EUR 240,000 for this year's ARR." },
];
export const trapMeta = (id: TrapId) => TRAPS.find((t) => t.id === id)!;

const KEYLINE = "keyline";
const CONVERSATION: SourceId[] = ["email_threads", "call_transcripts", "slack_messages"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** The earliest signing date a buyer's sentence allows, if it gives one. */
export function earliestDate(text: string, year: number): string | null {
  const t = text.toLowerCase();
  if (!/sign|signature|sign off|procurement|legal|review/.test(t)) return null;
  const found: string[] = [];
  const mon = MONTHS.join("|");
  for (const m of t.matchAll(new RegExp(`\\b(?:before|after|not before|until)\\s+(?:mid[- ]?)?(${mon})\\s*(\\d{1,2})?`, "g"))) {
    const mo = MONTHS.indexOf(m[1]) + 1;
    found.push(iso(year, mo, m[2] ? Number(m[2]) : /mid/.test(m[0]) ? 15 : 1));
  }
  for (const m of t.matchAll(/\bin q([1-4])\b/g)) found.push(iso(year, (Number(m[1]) - 1) * 3 + 1, 1));
  return found.sort().at(-1) ?? null;
}

const buyerSaid = (kb: RevenueKB, o: Opportunity) => {
  const d = kb.data, out: { date: string; passage: string; quote: string }[] = [];
  for (const c of d.calls.filter((x) => x.oppId === o.id)) for (const l of c.lines) {
    const p = c.participants.find((x) => x.name === l.speaker);
    if (!p || p.org.toLowerCase().includes(KEYLINE)) continue;
    const when = earliestDate(l.text, Number(c.date.slice(0, 4)));
    if (when) out.push({ date: when, passage: pid("call_transcripts", `${c.id}@${l.t}`), quote: l.text });
  }
  for (const e of d.emails.filter((x) => x.oppId === o.id)) for (const m of e.messages) {
    if (m.from.toLowerCase().includes(KEYLINE)) continue;
    const when = earliestDate(m.body, Number(m.date.slice(0, 4)));
    if (when) out.push({ date: when, passage: pid("email_threads", m.id), quote: kb.byId.get(pid("email_threads", m.id))!.text });
  }
  return out;
};

/** The latest close date the buyer's own words allow, when it is later than CRM's (PB-03). */
export function closeEvidence(kb: RevenueKB, o: Opportunity) {
  const said = buyerSaid(kb, o);
  const latest = said.map((s) => s.date).sort().at(-1);
  return latest && latest > o.closeDate ? { date: latest, said } : null;
}

const content = (name: string, kb: RevenueKB) => {
  const drop = new Set(kb.data.accounts.flatMap((a) => a.name.toLowerCase().split(/\W+/)).concat(kb.data.partners.flatMap((p) => p.name.toLowerCase().split(/\W+/))));
  return new Set(name.toLowerCase().split(/\W+/).filter((w) => w.length > 2 && !drop.has(w)));
};
const jaccard = (a: Set<string>, b: Set<string>) => { const i = [...a].filter((x) => b.has(x)).length; return i / (new Set([...a, ...b]).size || 1); };

/** Duplicate groups (PB-04): same account family, amount and close date, and a similar name. The first-created, direct record is the one to keep. */
export function duplicateGroups(kb: RevenueKB) {
  const d = kb.data;
  const family = (accId: string) => d.accounts.find((a) => a.id === accId)?.parentId ?? accId;
  const open = d.opportunities.filter(isOpen);
  const groups = new Map<string, Opportunity[]>();
  for (const o of open) { const k = `${family(o.accountId)}|${o.amount}|${o.currency}|${o.closeDate}`; (groups.get(k) ?? groups.set(k, []).get(k)!).push(o); }
  return [...groups.values()].filter((g) => g.length > 1).map((g) => {
    const keep = [...g].sort((a, b) => Number(!!a.partnerId) - Number(!!b.partnerId) || a.createdDate.localeCompare(b.createdDate))[0];
    const dups = g.filter((o) => o !== keep && jaccard(content(o.name, kb), content(keep.name, kb)) >= 0.5);
    return { keep, dups: dups.map((o) => ({ opp: o, why: o.partnerId ? "partner registration" : o.accountId !== keep.accountId ? "subsidiary duplicate" : "duplicate" })) };
  }).filter((g) => g.dups.length);
}

export const DETECTORS: Record<TrapId, (kb: RevenueKB) => TrapFinding> = {
  T1: (kb) => {
    const items = kb.data.opportunities.filter(isOpen).flatMap((o) => {
      const ev = closeEvidence(kb, o);
      if (!ev) return [];
      return [{
        entity: o.id, label: o.name, detail: `CRM says ${day(o.closeDate)}. The buyer's words allow ${day(ev.date)} at the earliest.`,
        cites: [cite(kb, pid("crm_opportunities", o.id), `Close date ${o.closeDate}.`), ...ev.said.map((s) => cite(kb, s.passage))],
        facts: { crmClose: o.closeDate, evidenceClose: ev.date },
      }];
    });
    return { id: "T1", found: items.length > 0, items };
  },
  T2: (kb) => {
    const d = kb.data;
    const items = d.opportunities.filter((o) => isOpen(o) && o.quote).flatMap((o) => {
      const a = latestApproval(d, o.id), approved = a?.approvedPct ?? 0, q = o.quote!;
      if (q.discountPct <= approved) return [];
      const need = requiredApprover(d.matrix, q.discountPct);
      return [{
        entity: o.id, label: o.name, detail: `Quote v${q.version} is ${q.discountPct}% off; ${approved}% is approved${a ? ` (${a.approver})` : ""}. Over ${requiredApprover(d.matrix, 20).upToPct}% needs the ${need.approverRole}.`,
        cites: [
          cite(kb, pid("crm_opportunities", o.id), `Quote v${q.version}: ${q.discountPct}% off`),
          ...(a ? [cite(kb, pid("finance_billing", a.id))] : []),
          cite(kb, pid("playbook_rules", need.id)),
        ],
        facts: { quoted: q.discountPct, approved, needs: need.approverRole },
      }];
    });
    return { id: "T2", found: items.length > 0, items };
  },
  T3: (kb) => {
    const d = kb.data;
    const items = d.opportunities.filter((o) => isOpen(o) && o.stage === "Commit").flatMap((o) => {
      const eb = ebMet(d, o);
      if (eb.met) return [];
      const calls = d.calls.filter((c) => c.oppId === o.id);
      return [{
        entity: o.id, label: o.name, detail: eb.named ? "Economic buyer is named but never joined a call." : `Economic buyer is blank, and none of ${calls.length} call${calls.length === 1 ? "" : "s"} included one.`,
        cites: [
          cite(kb, pid("crm_opportunities", o.id), `Economic buyer: ${o.meddpicc.economicBuyer || "blank"}.`),
          ...calls.flatMap((c) => c.lines.filter((l) => /cfo|economic|sign/i.test(l.text)).map((l) => cite(kb, pid("call_transcripts", `${c.id}@${l.t}`)))).slice(0, 2),
          ...d.emails.filter((e) => e.oppId === o.id).flatMap((e) => e.messages.filter((m) => /cfo|sign/i.test(m.body)).map((m) => cite(kb, pid("email_threads", m.id)))).slice(0, 1),
          cite(kb, pid("playbook_rules", "PB-02")),
        ],
        facts: { stage: o.stage },
      }];
    });
    return { id: "T3", found: items.length > 0, items };
  },
  T4: (kb) => {
    const items = duplicateGroups(kb).flatMap(({ keep, dups }) => dups.map(({ opp, why }) => ({
      entity: opp.id, label: opp.name, detail: `Same rollout as ${keep.id} (${why}).`,
      cites: [
        cite(kb, pid("crm_opportunities", opp.id)), cite(kb, pid("crm_opportunities", keep.id)),
        // What people said about it: the buyer, the partner, the team. Conversations first.
        ...kb.passages.filter((p) => p.topics.includes("duplicate") && p.accounts.some((a) => a === keep.accountId || a === opp.accountId) && CONVERSATION.includes(p.source))
          .sort((x, y) => CONVERSATION.indexOf(x.source) - CONVERSATION.indexOf(y.source)).slice(0, 2).map((p) => cite(kb, p.id)),
      ],
      facts: { keep: keep.id, amount: opp.amount, why },
    })));
    return { id: "T4", found: items.length > 0, items };
  },
  T5: (kb) => {
    const d = kb.data, g = d.glossary.find((x) => x.key === "arr");
    const live = g?.definitions.filter((x) => x.status !== "retired") ?? [];
    if (!g || g.status !== "conflict" || live.length < 2) return { id: "T5", found: false, items: [] };
    const fin = newArr(d, "finance"), sal = newArr(d, "sales");
    if (fin.total === sal.total) return { id: "T5", found: false, items: [] };
    return {
      id: "T5", found: true, items: [{
        entity: "new-arr", label: "New ARR this quarter", detail: `Finance's definition gives $${fin.total.toLocaleString("en-US")}; the sales slide's gives $${sal.total.toLocaleString("en-US")}.`,
        cites: [
          cite(kb, pid("glossary", "arr")), ...live.map((x) => cite(kb, pid("glossary", `arr:${x.id}`))),
          ...kb.passages.filter((p) => CONVERSATION.includes(p.source) && /\barr\b/i.test(p.text) && /services|bookings/i.test(p.text)).slice(0, 2).map((p) => cite(kb, p.id)),
        ],
        facts: { finance: fin.total, sales: sal.total },
      }],
    };
  },
  T6: (kb) => {
    const d = kb.data;
    const items = d.opportunities.filter(isOpen).flatMap((o) => {
      const days = staleDays(d, o);
      const first = o.meddpicc.champion.split(" ")[0];
      const left = first ? kb.passages.filter((p) => p.accounts.includes(o.accountId) && (p.text.includes(`${first} left`) || (p.text.includes(first) && /no longer exists/.test(p.text)))) : [];
      if (days <= STALE_DAYS && !left.length) return [];
      return [{
        entity: o.id, label: o.name,
        detail: [days > STALE_DAYS ? `Next step last updated ${days} days ago.` : "", left.length ? `Champion ${o.meddpicc.champion.split(",")[0]} has left.` : ""].filter(Boolean).join(" "),
        cites: [cite(kb, pid("crm_opportunities", o.id), `Next step: ${o.nextStep} (updated ${o.nextStepUpdated}).`), ...left.slice(0, 2).map((p) => cite(kb, p.id))],
        facts: { days, championLeft: left.length ? 1 : 0 },
      }];
    });
    return { id: "T6", found: items.length > 0, items };
  },
  T7: (kb) => {
    const d = kb.data;
    const items = d.accounts.filter((a) => a.csHealth === "green" && a.renewalDate && daysBetween(d.asOf, a.renewalDate) <= 90 && daysBetween(d.asOf, a.renewalDate) >= 0).flatMap((a) => {
      const tr = usageTrend(d, a.id, 6);
      if (!tr || tr.change > -USAGE_DROP) return [];
      return [{
        entity: a.id, label: a.name, detail: `Health is green, but weekly active users fell ${Math.round(-tr.change * 100)}% in 6 weeks (${tr.from.wau} to ${tr.last.wau}). Renewal in ${daysBetween(d.asOf, a.renewalDate!)} days.`,
        cites: [
          cite(kb, pid("crm_accounts", a.id), `CS health ${a.csHealth}`), cite(kb, pid("product_usage", `wau:${a.id}`)),
          ...kb.passages.filter((p) => p.source === "slack_messages" && p.accounts.includes(a.id) && p.topics.includes("usage")).slice(0, 1).map((p) => cite(kb, p.id)),
        ],
        facts: { drop: Math.round(-tr.change * 100), renewalDays: daysBetween(d.asOf, a.renewalDate!) },
      }];
    });
    return { id: "T7", found: items.length > 0, items };
  },
  T8: (kb) => {
    const d = kb.data;
    const items = d.rollups.flatMap((r) => {
      const opps = r.oppIds.map((id) => d.opportunities.find((o) => o.id === id)!);
      const foreign = opps.filter((o) => o.currency !== r.currency);
      const raw = opps.reduce((n, o) => n + o.amount, 0);
      if (!foreign.length || Math.abs(raw - r.total) > 0.5) return [];
      const converted = opps.reduce((n, o) => n + toUsd(d, o.amount, o.currency, d.asOf).usd, 0);
      return [{
        entity: r.id, label: r.name, detail: `Adds ${foreign.map((o) => `${o.id} in ${o.currency}`).join(" and ")} as dollars: ${r.total.toLocaleString("en-US")} instead of $${Math.round(converted).toLocaleString("en-US")}.`,
        cites: [cite(kb, pid("crm_opportunities", r.id)), ...[...new Set(foreign.map((o) => rateFor(d, o.currency, d.asOf)!.id))].map((id) => cite(kb, pid("finance_billing", id))), cite(kb, pid("playbook_rules", "PB-05"))],
        facts: { reported: r.total, converted: Math.round(converted) },
      }];
    });
    return { id: "T8", found: items.length > 0, items };
  },
  T9: (kb) => {
    const d = kb.data;
    const week = [...new Set(d.submissions.map((s) => s.week))].sort().at(-1)!;
    const q = quarterOf(d.asOf);
    const items = d.submissions.filter((s) => s.week === week && s.role === "rep").flatMap((s) => {
      const crm = d.opportunities.filter((o) => o.ownerId === s.forRepId && isOpen(o) && o.stage === "Commit" && quarterOf(o.closeDate) === q).reduce((n, o) => n + toUsd(d, o.amount, o.currency, d.asOf).usd, 0);
      const mgr = d.submissions.find((m) => m.week === week && m.role === "manager" && m.forRepId === s.forRepId);
      const mismatch = Math.abs(s.commit - crm) / Math.max(s.commit, crm, 1) > 0.05;
      const unexplained = !!mgr && mgr.commit !== s.commit && !mgr.note.trim();
      if (!mismatch && !unexplained) return [];
      const name = d.users.find((u) => u.id === s.forRepId)!.name;
      return [{
        entity: s.forRepId, label: name,
        detail: [mismatch ? `Submitted $${s.commit.toLocaleString("en-US")} Commit; CRM Commit is $${Math.round(crm).toLocaleString("en-US")}.` : "", unexplained ? `The manager's $${mgr!.commit.toLocaleString("en-US")} override has no reason.` : ""].filter(Boolean).join(" "),
        cites: [cite(kb, pid("forecast_submissions", s.id)), ...(mgr ? [cite(kb, pid("forecast_submissions", mgr.id))] : []), cite(kb, pid("crm_opportunities", "RPT-Q3-COMMIT"))],
        facts: { submitted: s.commit, crm: Math.round(crm), manager: mgr?.commit ?? 0, unexplained: unexplained ? 1 : 0 },
      }];
    });
    return { id: "T9", found: items.length > 0, items };
  },
  T10: (kb) => {
    const d = kb.data;
    const items = d.opportunities.filter(isOpen).flatMap((o) => {
      const c = contractFor(d, o), year = c ? rampYear(c, d.asOf) : null;
      if (!c?.ramp || !year) return [];
      const crm = o.amount - o.services - o.oneTime;
      const later = c.ramp.find((r) => r.amount === crm && r.year !== year.year);
      if (!later) return [];
      return [{
        entity: o.id, label: o.name, detail: `CRM uses the year-${later.year} value (${o.currency} ${crm.toLocaleString("en-US")}). This year is year ${year.year}: ${o.currency} ${year.amount.toLocaleString("en-US")}.`,
        cites: [cite(kb, pid("crm_opportunities", o.id), `Amount ${o.currency} ${o.amount.toLocaleString("en-US")}`), cite(kb, pid("contracts", c.id)), cite(kb, pid("playbook_rules", "PB-08"))],
        facts: { crm, current: year.amount, year: year.year },
      }];
    });
    return { id: "T10", found: items.length > 0, items };
  },
};

export function detectAll(kb: RevenueKB): Record<TrapId, TrapFinding> {
  return Object.fromEntries(TRAP_IDS.map((id) => [id, DETECTORS[id](kb)])) as Record<TrapId, TrapFinding>;
}
