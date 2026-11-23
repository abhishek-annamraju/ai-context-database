/**
 * The /hevo-demo timeline, played on the shared demo player (components/demo-player): 8 steps from
 * discovery to launch, on one synthetic company and one seeded week. Every number in a caption comes
 * from the model (model.ts), worked out from the synthetic files.
 */
import { beatsOf, scene, type Action, type Beat, type PlayerStep, type Scene } from "../player";
import type { Model } from "./model";
import { money } from "./types";

export type HSceneId =
  | "d-roles" | "d-bank" | "d-map" | "d-matrix" | "d-gaps"
  | "s-grid"
  | "st-layers" | "st-identity" | "st-timeline"
  | "t-question" | "t-examples" | "t-correct"
  | "h-badges" | "h-incident" | "h-blast" | "h-fix" | "h-roles"
  | "a-rep" | "a-mgr" | "a-cfo" | "a-de" | "a-mcp"
  | "l-correct" | "l-decision" | "l-more"
  | "r-golden" | "r-guard" | "r-launch";
export type HScene = Scene<HSceneId>;

const st = (n: number, title: string, short: string, emoji: string, badge: string, headline: string, does: string[]): PlayerStep => ({ n, key: `h${n}`, title, short, emoji, badge, headline, does });

export const H_STEPS: PlayerStep[] = [
  st(1, "Discover who needs what", "Discover", "🧭", "The most important step", "Context without discovery is just a bigger pile of data.", ["👥 11 roles", "❓ 40 questions", "🕳️ Gaps found"]),
  st(2, "Sources of data", "Sources", "🔌", "What Hevo already does", "Nine sources into one destination, changes as they happen.", ["🔁 CDC", "🧩 9 connectors", "❄️ Snowflake"]),
  st(3, "Context structure", "Structure", "🗂️", "Every piece has its place", "Five layers, one company, one timeline.", ["🏢 Entities", "⏱️ Change events", "🔗 Identity"]),
  st(4, "Tag and extract", "Tag & extract", "🏷️", "Driven by discovery", "Tags come from the questions people ask.", ["❓ From questions", "🔒 PII hashed", "✍️ Human correction"]),
  st(5, "Health and readiness", "Health", "🩺", "Can I trust it right now?", "An answer is only as good as the data behind it right now.", ["🟢 Trust badges", "🧯 Root cause", "🎯 Smallest fix"]),
  st(6, "Retrieval and answer", "Answers", "💬", "Same graph, different answers", "Three departments, four people, four different answers.", ["🧑‍💼 Sales", "📊 Leadership", "🛠️ Data team"]),
  st(7, "Learning and memory", "Learning", "🧠", "Better every week", "Corrections, decisions and outcomes are remembered.", ["✍️ Corrections", "📌 Decisions", "📘 Playbooks"]),
  st(8, "Review and launch", "Launch", "🚀", "Prove it, then roll it out", "Golden questions per role, guardrails, then a careful rollout.", ["✅ Golden set", "🛡️ Guardrails", "📣 Channels"]),
];
export const KEY_STEP = 6;
export const END_LINE = "Hevo already moves the data. Context decides who needs what, can they trust it, and what should they do.";

const sc = (id: HSceneId, action: Action, caption: string, cue?: string, min = 0): HScene => scene(id, action, caption, cue, min);

export function scenesOf(n: number, m: Model): HScene[] {
  const s = m.story, d = m.discovery, inc = m.health.incident, a = m.answers;
  switch (n) {
    case 1: return [
      sc("d-roles", "spotlight", `Discovery first: ${d.roles.length} roles at Kitebase, from the CEO to an L1 support agent. Each has a question, a decision, a cadence, and a "too late".`, "roles", 10000),
      sc("d-bank", "point", `${d.total} real questions, grouped by role. This is direct customer engagement turned into a product step.`, "bank", 8000),
      sc("d-map", "click", "Each question maps to the decision it drives and the data it needs.", "map", 7000),
      sc("d-matrix", "point", "How often it's asked, weighted by business impact. The top 10 get built first.", "matrix", 7000),
      sc("d-gaps", "spotlight", `The wow moment: discovery finds ${d.gaps.length} problems before any AI is built. No one owns payment failures. ARR means two things.`, "gaps", 9000),
    ];
    case 2: return [
      sc("s-grid", "spotlight", `Nine connectors, about ${Math.round(m.sources.events / 1e6 * 10) / 10}M change events a day. Hevo's years of connector work. I'm building on it, not rebuilding it.`, "connectors", 7000),
    ];
    case 3: return [
      sc("st-layers", "spotlight", "Five layers: business entities, change events, pipeline and trust, knowledge, and people.", "layers", 7000),
      sc("st-identity", "click", `Identity linking: Stripe, Salesforce, Postgres and Zendesk ids resolve to one Acme Corp. ${m.structure.identity.linked} of ${m.structure.identity.total} accounts link on their own.`, "identity", 8000),
      sc("st-timeline", "point", "A catalog knows what a table means. This knows what just happened to Acme.", "timeline", 7000),
    ];
    case 4: return [
      sc("t-question", "point", "Tags come from Step 1, not from guesswork. The Rep's question needs three tags.", "question", 7000),
      sc("t-examples", "spotlight", "A ticket, a call and a flag change, each tagged for the roles that need it. Emails and card digits are hashed.", "examples", 8000),
      sc("t-correct", "click", "Every tag has a confidence. The Rep marks one: not a competitor mention. That feeds Step 7.", "correct", 7000),
    ];
    case 5: return [
      sc("h-badges", "spotlight", "Every metric gets a trust badge: freshness, completeness, failed events, drift, identity match, tag coverage.", "badges", 7000),
      sc("h-incident", "point", `Monday 2am: the Postgres replication slot fell behind. Subscriptions is ${inc.staleHours} hours stale, so revenue is not ready.`, "incident", 8000),
      sc("h-blast", "point", `Blast radius: ${inc.blast.filter((b) => b.kind === "model").length} dbt models, the CFO dashboard and the HubSpot sync.`, "blast", 7000),
      sc("h-fix", "click", `The smallest fix: re-sync only this table, ${(inc.fix.events / 1e6).toFixed(1)}M events, not a full reload.`, "fix", 7000),
      sc("h-roles", "spotlight", "Readiness per role: the Rep is ready, the CFO is not, Growth has a warning about a new HubSpot field.", "roles", 7000),
    ];
    case 6: return [
      sc("a-rep", "click", `Sales Rep, 9am: "Who should I call today?" ${a.rep.answer.split(":")[0]}. Evidence, trust badge, a talk track, and only his own accounts.`, "ask-rep", 20000),
      sc("a-mgr", "click", `Sales Manager: "Why is my India renewal pipeline slipping?" ${a.manager.facts.affected} accounts, all after the Thursday checkout flag. Not a sales performance issue.`, "ask-mgr", 17000),
      sc("a-cfo", "click", `CFO: "What changed this week?" Three changes, ranked by revenue at risk, with a verified revenue number.`, "ask-cfo", 20000),
      sc("a-de", "click", `Data Engineer, 8am: "Why is the CFO's dashboard wrong?" Root cause, blast radius, the smallest fix, and a note for Finance.`, "ask-de", 18000),
      sc("a-mcp", "point", "Same graph, three departments, four levels, four different answers. An AI agent asking through MCP gets the same grounded answer.", "ask-mcp", 9000),
    ];
    case 7: return [
      sc("l-correct", "point", `The Rep's correction becomes a rule: competitor mentions after "moved off" are past tools. Future extractions improve.`, "l-correct", 7000),
      sc("l-decision", "spotlight", `Decision memory: the flag was rolled back Monday 10:30. Outcome tracked: India declines went from ${m.learning.decision.outcome.during} to ${m.learning.decision.outcome.after} per 100.`, "l-decision", 8000),
      sc("l-more", "point", "A playbook learned, ARR defined once, and each role's preferred channel remembered.", "l-more", 8000),
    ];
    default: return [
      sc("r-golden", "spotlight", `The golden set from Step 1: ${m.review.pass + m.review.fail} questions. ${m.review.pass} pass every check; ${m.review.fail} aren't covered yet, and it says so instead of guessing.`, "golden", 8000),
      sc("r-guard", "point", "Guardrails: role-based access, PII hashing, and a human approves any action. No auto-rollback.", "guard", 7000),
      sc("r-launch", "point", `Data team first, then Sales and Support, then leadership digests. Revenue at risk this week: ${money(a.cfo.facts.risk as number)}.`, "launch", 7000),
    ];
  }
}

export const beats = (m: Model): Beat<HScene>[] => beatsOf(H_STEPS, (n) => scenesOf(n, m), END_LINE, 9000);

export const STEP_SCENES: Record<number, HSceneId[]> = {
  1: ["d-roles", "d-bank", "d-map", "d-matrix", "d-gaps"],
  2: ["s-grid"],
  3: ["st-layers", "st-identity", "st-timeline"],
  4: ["t-question", "t-examples", "t-correct"],
  5: ["h-badges", "h-incident", "h-blast", "h-fix", "h-roles"],
  6: ["a-rep", "a-mgr", "a-cfo", "a-de", "a-mcp"],
  7: ["l-correct", "l-decision", "l-more"],
  8: ["r-golden", "r-guard", "r-launch"],
};

/** What Hevo uniquely adds at each step: the line every step ends on. */
export const HEVO_ADDS: Record<number, string> = {
  1: "It already connects the sources each question needs, so discovery turns straight into a data plan.",
  2: "Years of connector work: change events arrive as they happen, before any transformation.",
  3: "It sees every change event and every hop from source field to dashboard.",
  4: "Tags can be added at ingestion, with the field hashing it already supports.",
  5: "The pipeline layer sees freshness, failures and drift first, before any dashboard does.",
  6: "Answers carry live trust from the pipeline, not just content.",
  7: "Patterns across many pipelines, anonymized, that no single customer could learn alone.",
  8: "Guardrails reuse the permissions and hashing the pipelines already have.",
};
