/**
 * Step 7: learning and memory. A correction becomes a rule; a decision is remembered with its measured
 * outcome; the incident becomes a playbook; the ARR gap from Step 1 is closed; each role's delivery
 * preference is kept.
 */
import type { Tagging } from "./tags";
import type { RawData } from "./types";
import { when } from "./types";

/** India decline rate (per 100 charges) in a window. */
export function declineRate(raw: RawData, from: string, to: string, country = "IN") {
  const xs = raw.charges.filter((c) => c.country === country && c.ts >= from && c.ts < to);
  return xs.length ? Math.round((xs.filter((c) => c.status === "declined").length / xs.length) * 100) : 0;
}

export function learning(raw: RawData, tags: Tagging) {
  const on = raw.flags.find((f) => f.flag === "new_checkout_v2" && f.change === "on")!;
  const off = raw.flags.find((f) => f.flag === "new_checkout_v2" && f.change === "off")!;
  const baseline = declineRate(raw, "2026-11-02", on.ts), during = declineRate(raw, on.ts, off.ts), after = declineRate(raw, off.ts, "2026-11-18");
  const people = new Map(raw.company.people.map((p) => [p.id, p.name]));
  const finance = raw.glossary.find((g) => g.term === "ARR" && g.team === "Finance")!;
  return {
    correction: { ...tags.correction, byName: people.get(tags.correction.by) ?? "" },
    decision: { what: `${off.flag} rolled back for India`, when: when(off.ts), by: off.by, why: off.note ?? "", outcome: { baseline, during, after, normal: after <= baseline + 2 }, followUp: "Tuesday: Acme Corp's payment went through and its renewal is going ahead (call on 17 Nov)." },
    playbook: { trigger: "Card declines in one region rise well above normal within a day of a checkout or payment flag change.", first: "Suggest rolling back that flag first, then send payment links to affected renewals.", seen: 1, approvedBy: "Priya Sharma (PM) and Daniel Brooks (CFO)" },
    glossary: { term: "ARR", agreed: finance.definition, source: finance.source, salesField: "Salesforce ARR__c renamed to “Contracted ARR (incl. not started)”", closes: "def-ARR" },
    prefs: [
      { person: "Daniel Brooks", role: "CFO", how: "Email digest", when: "Monday 08:00" },
      { person: "Rohan Mehta", role: "Sales Rep", how: "Slack message", when: "Daily 09:00" },
      { person: "Kavya Iyer", role: "Sales Manager", how: "Slack summary", when: "Daily 09:30" },
      { person: "Arjun Nair", role: "Data Engineer", how: "Slack alert", when: "Real-time" },
    ],
    pattern: "A long schema migration that holds a lock on a replicated table is a common cause of replication slot lag.",
  };
}
export type Learning = ReturnType<typeof learning>;
