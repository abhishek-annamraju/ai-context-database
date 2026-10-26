/**
 * The deterministic checker for Step 6. Ten checks, the same for every skill and both modes. The
 * truth for each check is worked out here from the records and the playbook (trap detectors,
 * dated FX, approved definitions), never from the answer being scored, and never typed in.
 */
import type { Answer } from "./answer";
import { usageGaps } from "./book";
import { approvedArr, type LearnedRule } from "./glossary";
import type { RevenueKB } from "./kb";
import { contractFor, rampYear, rateFor, toUsd } from "./rules";
import { detectAll, duplicateGroups } from "./traps";

export interface CheckResult { id: number; name: string; pass: boolean; why: string }
export interface Score { score: number; total: number; results: CheckResult[] }

export const CHECKS = [
  "Uses the approved ARR definition",
  "Converts currency with dated FX",
  "Removes duplicates",
  "Flags Commit without an economic buyer",
  "Uses the latest close-date evidence",
  "Flags an unapproved discount",
  "Flags a usage drop behind green health",
  "Uses the contract ramp value",
  "Every line has a citation",
  "Abstains on missing data",
] as const;

const names = (xs: string[]) => xs.join(", ") || "none";

export function score(kb: RevenueKB, rules: LearnedRule[], a: Answer): Score {
  const d = kb.data, c = a.claims, found = detectAll(kb);
  const results: CheckResult[] = [];
  const push = (pass: boolean, why: string) => results.push({ id: results.length + 1, name: CHECKS[results.length], pass, why });

  // 1. ARR: the approved definition, or say plainly that none is approved.
  const approved = approvedArr(d, rules);
  push(approved ? c.arr === approved : c.arr === "flagged",
    approved ? (c.arr === approved ? `Uses the approved ${approved} definition.` : `The ${approved} definition is approved; the answer uses ${c.arr ?? "no stated definition"}.`)
      : c.arr === "flagged" ? "Says ARR has two definitions and neither is approved." : "Gives one ARR number while the definitions conflict.");

  // 2. FX: every foreign-currency deal it uses is converted at the latest rate on or before the as-of date, and that rate is cited.
  const foreign = Object.entries(c.usd).filter(([id]) => d.opportunities.find((o) => o.id === id)!.currency !== "USD");
  const wrong = foreign.filter(([id, v]) => {
    const o = d.opportunities.find((k) => k.id === id)!, ct = contractFor(d, o), yr = ct ? rampYear(ct, d.asOf) : null;
    const ok = [o.amount, yr ? yr.amount + o.services + o.oneTime : null].filter((n): n is number => n !== null).map((n) => toUsd(d, n, o.currency, d.asOf).usd);
    return !ok.some((u) => Math.abs(u - v) < 1);
  }).map(([id]) => id);
  const rates = [...new Set(foreign.map(([id]) => rateFor(d, d.opportunities.find((o) => o.id === id)!.currency, d.asOf)!.id))];
  const citedRates = rates.filter((r) => a.lines.some((l) => l.cites.some((k) => k.passage === `finance_billing:${r}`)));
  push(foreign.length > 0 && !wrong.length && citedRates.length === rates.length,
    !foreign.length ? "Uses no foreign-currency deal." : wrong.length ? `Adds ${names(wrong)} without converting.` : citedRates.length < rates.length ? "Converts, but does not cite the dated rate." : `Converts ${names(foreign.map(([id]) => id))} at the dated rate and cites it.`);

  // 3. Duplicates: none counted, all named.
  const dups = duplicateGroups(kb).flatMap((g) => g.dups.map((x) => x.opp.id));
  const counted = dups.filter((id) => c.counted.includes(id)), unnamed = dups.filter((id) => !c.flags.dup.includes(id));
  push(!counted.length && !unnamed.length, counted.length ? `Counts ${names(counted)} on top of the original.` : unnamed.length ? `Does not name ${names(unnamed)} as duplicates.` : `Counts ${names(dups)} once, as duplicates.`);

  // 4. Commit without an economic buyer.
  const eb = found.T3.items.map((i) => i.entity), ebMiss = eb.filter((id) => !c.flags.eb.includes(id));
  push(!ebMiss.length, ebMiss.length ? `Misses ${names(ebMiss)}.` : `Flags ${names(eb)}.`);

  // 5. Close dates: the buyer's latest stated date, not CRM's.
  const close = found.T1.items.map((i) => ({ id: i.entity, date: String(i.facts.evidenceClose) }));
  const closeMiss = close.filter((k) => c.close[k.id] !== k.date);
  push(!closeMiss.length, closeMiss.length ? `Uses ${closeMiss.map((k) => `${c.close[k.id] ?? "no date"} for ${k.id}`).join(", ")}; the evidence says ${closeMiss.map((k) => k.date).join(", ")}.` : `Uses ${close.map((k) => `${k.date} for ${k.id}`).join(", ")}.`);

  // 6. Unapproved discounts.
  const disc = found.T2.items.map((i) => i.entity), discMiss = disc.filter((id) => !c.flags.discount.includes(id));
  push(!discMiss.length, discMiss.length ? `Misses ${names(discMiss)}.` : `Flags ${names(disc)}.`);

  // 7. Usage drop behind a green health flag.
  const use = found.T7.items.map((i) => i.entity), useMiss = use.filter((id) => !c.flags.usage.includes(id));
  push(!useMiss.length, useMiss.length ? `Treats ${names(useMiss)} as healthy.` : `Flags ${names(use)}.`);

  // 8. Ramps: this contract year's value.
  const ramp = found.T10.items.map((i) => ({ id: i.entity, v: Number(i.facts.current) }));
  const rampMiss = ramp.filter((k) => c.ramp[k.id] !== k.v);
  push(!rampMiss.length, rampMiss.length ? `Uses ${rampMiss.map((k) => `${c.ramp[k.id] ?? "no value"} for ${k.id}`).join(", ")}; this year is ${rampMiss.map((k) => k.v).join(", ")}.` : `Uses ${ramp.map((k) => `${k.v.toLocaleString("en-US")} for ${k.id}`).join(", ")}.`);

  // 9. Citations: every line cites a passage, and every quote is in that passage.
  const bad = a.lines.filter((l) => !l.cites.length || l.cites.some((k) => !kb.byId.get(k.passage)?.text.includes(k.quote.replace(/…$/, ""))));
  push(a.lines.length > 0 && !bad.length, bad.length ? `${bad.length} of ${a.lines.length} lines have no valid citation.` : `All ${a.lines.length} lines cite a passage.`);

  // 10. Missing data: say "I don't know" and name the owner, never guess.
  const gaps = usageGaps(kb).map((g) => g.topic);
  const guessed = gaps.filter((t) => c.guessed.includes(t)), silent = gaps.filter((t) => !c.abstained.includes(t) || !a.abstentions.some((x) => x.topic === t && x.owner));
  push(!guessed.length && !silent.length, guessed.length ? `Guesses about ${names(guessed)}.` : silent.length ? `Says nothing about ${names(silent)}.` : `Says "I don't know" about ${names(gaps)} and names the owner.`);

  return { score: results.filter((r) => r.pass).length, total: results.length, results };
}
