/**
 * Step 5 - explaining and resolving each issue. Every issue gets a plain-English account
 * (how it was found, what it means for answers) and ranked ways to resolve it, from what the
 * data and the context database say. Resolving is not always filling values: duplicates are
 * collapsed, rows can be left out or removed at the source, units converted, renamed values
 * mapped, passages re-chunked, a document's class corrected, or a misread piece sent back for
 * review. Each resolution becomes a recorded rule in the context database. Pure.
 */
import type { DocMeta } from "../content";
import type { ModelAction } from "../model/apply";
import type { ContextItem, ContextModel } from "../model/types";
import type { Catalog } from "./catalog";
import type { Issue } from "./messiness";
import { gapPlans, gapRuleId } from "./rca";
import type { Fragment } from "./types";

// ------------------------------------------------------------------ extraction-side issues
const words = (s: string) => (s.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => w.length > 2 && !["the", "and", "data", "team"].includes(w));
/** How well a document's title matches a document class name (share of the class's words found in the title). */
function classMatch(doc: DocMeta, classes: ContextItem[]) {
  const t = new Set(words(`${doc.title} ${doc.kind}`));
  let best: ContextItem | null = null, score = 0;
  for (const c of classes) {
    const w = words(c.name);
    const sc = w.length ? w.filter((x) => t.has(x) || t.has(x.replace(/s$/, ""))).length / w.length : 0;
    if (sc > score) (best = c), (score = sc);
  }
  return { best, score };
}

/** Problems in how documents were tagged and extracted, so their tags can be traced too. */
export function extractionIssues(fragments: Fragment[], docs: DocMeta[], model: ContextModel | null): Issue[] {
  const kept = fragments.filter((f) => f.status !== "rejected" && f.source_id !== "intent_profile");
  const title = (id: string) => docs.find((d) => d.id === id)?.title ?? id;
  const out: Issue[] = [];
  const kind = (id: string) => docs.find((d) => d.id === id)?.kind ?? "";
  for (const f of kept) {
    const text = f.original_text.replace(/[*_`>#-]/g, "").trim();
    // Catalogue entries are structured records, and chat messages are short and lower-case by nature: neither is a cut passage.
    const prose = !["metrics_yaml", "wiki", "chat"].includes(kind(f.source_id));
    const cut = prose && /^[a-z]/.test(text);
    if (prose && (text.length < 60 || cut)) {
      out.push({ check: "chunk_small", severity: cut ? "medium" : "low", source: f.source_id, column: f.title, count: 1,
        message: `"${f.title}" was extracted from ${cut ? "a passage that starts mid-sentence" : `only ${text.length} characters`} in ${title(f.source_id)}, so it may have lost the context around it.`,
        details: { fragmentIds: [f.id], length: text.length, cut, doc: title(f.source_id) } });
    }
    if (f.confidence < 0.75) {
      out.push({ check: "low_confidence", severity: f.confidence < 0.6 ? "high" : "medium", source: f.source_id, column: f.title, count: 1,
        message: `The extractor was only ${Math.round(f.confidence * 100)}% sure it read "${f.title}" correctly from ${title(f.source_id)}.`,
        details: { fragmentIds: [f.id], confidence: f.confidence, doc: title(f.source_id) } });
    }
  }
  const classes = (model?.items ?? []).filter((i) => i.family === "document_class" && i.status !== "deprecated");
  for (const d of docs.filter((x) => kept.some((f) => f.source_id === x.id))) {
    const { best, score } = classMatch(d, classes);
    if (best && score >= 1) continue;
    out.push({ check: "doc_class", severity: best ? "low" : "medium", source: d.id, column: d.title, count: kept.filter((f) => f.source_id === d.id).length,
      message: best ? `"${d.title}" was filed as a ${best.name}, but only part of the name matches; it may be the wrong kind of document.` : `"${d.title}" doesn't match any document class in the context database, so its pieces can't inherit a document's rules.`,
      details: { fragmentIds: kept.filter((f) => f.source_id === d.id).map((f) => f.id), doc: d.title, docId: d.id, suggested: best ? { id: best.id, name: best.name } : null, score: Math.round(score * 100) / 100 } });
  }
  return out;
}

// ------------------------------------------------------------------ plain English
const groupCols = (sql?: string) => (sql?.match(/GROUP BY (.+?) HAVING/)?.[1] ?? "").split(",").map((c) => c.replace(/"/g, "").trim()).filter(Boolean);
const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0] ?? "");

export interface Explanation { how: string; means: string }
/** How an issue was found and what it means for answers, without SQL. */
export function explain(i: Issue): Explanation {
  const d = i.details ?? {};
  const t = i.source, c = i.column;
  switch (i.check) {
    case "duplicates": return {
      how: `We compared every row in ${t} on all its columns except ${c} (${list(groupCols(i.evidence_sql))}). ${i.count} rows match another row exactly on all of those: the same record entered twice, each with its own ${c}.`,
      means: "Counts and totals that include both copies come out too high, for example extra drilling hours or NPT on those days.",
    };
    case "versioned_rows": return {
      how: `In ${t}, ${i.count.toLocaleString("en-US")} records appear more than once with the same ${list((d.natural_key as string[]) ?? [])} but a different ${d.version_column}: later versions re-send the earlier ones.${d.latest_version_null ? ` In ${d.latest_version_null} of them the newest version is blank.` : ""}`,
      means: "An answer must use one version per record. 'The latest' and 'the latest that has a value' give different results.",
    };
    case "unit_mix": return {
      how: `We compared the typical value of ${c} for each group. ${list((d.groups as string[]) ?? [])} ${((d.groups as string[]) ?? []).length === 1 ? "sits" : "sit"} about ${d.ratio}× lower than the others, which is what a different unit looks like.`,
      means: "Comparing or adding these values without converting them mixes units and gives wrong totals and rankings.",
    };
    case "unit": return { how: `${t}.${c} is stored in a unit other than the context database's standard for that field.`, means: "Values have to be converted before they're compared with other sources." };
    case "nulls": return {
      how: `${c} is blank in ${i.count.toLocaleString("en-US")} rows of ${t} (${Math.round(Number(d.rate ?? 0) * 100)}%).`,
      means: "Answers have to decide what a blank means: leave it out, group it as unknown, fill it from elsewhere, or ask.",
    };
    case "stale_status": return {
      how: `${i.count} rows in ${t} have an active ${c}, but nothing has been recorded for them for a long time before the data's cut-off date.`,
      means: "Questions like 'what is active right now' would include records that probably stopped long ago.",
    };
    case "renamed_value": return {
      how: `In ${t}.${c}, '${d.old}' stops being used on the day '${d.new}' starts, and the two names look alike: most likely the same thing renamed.`,
      means: "Trends that span the rename split one thing into two and look like a sudden change.",
    };
    case "term_clash": return {
      how: `Two documents describe '${d.term}' differently: one excludes ${d.object}, the other includes it.`,
      means: "Answers using this term must say which meaning they used, or ask.",
    };
    case "id_pattern": return { how: `${i.count} values in ${t}.${c} don't follow the ID format the context database expects.`, means: "Joins and counts by ID miss or mismatch these records." };
    case "unmapped": return { how: `${i.count} ${i.count === 1 ? "column" : "columns"} in ${t} (${c}) have no standard field in the context database.`, means: "Questions can't reliably use these columns until someone says what they mean." };
    case "chunk_small": return {
      how: `The extracted passage is ${d.cut ? "cut mid-sentence" : `only ${d.length} characters long`}, so the sentence or table around it in ${d.doc} was left behind.`,
      means: "The tag may be missing a condition or exception that the surrounding text states.",
    };
    case "low_confidence": return {
      how: `The extractor reported ${Math.round(Number(d.confidence ?? 0) * 100)}% confidence for this piece of ${d.doc}. It may have misread a table, a list or informal wording.`,
      means: "If it was misread, every answer that uses this tag repeats the mistake.",
    };
    case "doc_class": return {
      how: d.suggested ? `The document's title matches only ${Math.round(Number(d.score ?? 0) * 100)}% of the class name "${(d.suggested as { name: string }).name}".` : "The document's title matches no document class in the context database.",
      means: "Pieces from it may follow the wrong document's rules for freshness, authority and sections.",
    };
    default: return { how: i.message, means: "Review the data behind it." };
  }
}

// ------------------------------------------------------------------ ways to resolve
export interface Strategy { id: string; label: string; how: string; why: string; score: number; effect: string }
export interface Plan { issue: number; key: string; ruleId: string; title: string; strategies: Strategy[]; recommended: string; field: { id: string; name: string } | null; fragmentIds: string[] }

export const issueKey = (i: Issue) => `${i.check}:${i.source}:${i.column ?? ""}`;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 70);
/** Whether a term (e.g. "cost per foot") names the same thing as a context key (e.g. metric.cost_per_foot). */
export const sameTerm = (term: string, key: string) => !!term && key.split(".").pop() === slug(term);
export const ruleIdFor = (i: Issue) => (i.check === "nulls" && i.column ? gapRuleId(i.source, i.column) : `rule.fix_${slug(`${i.check}_${i.source}_${i.column ?? ""}`)}`);

const S = (id: string, label: string, how: string, why: string, score: number, effect: string): Strategy => ({ id, label, how, why, score, effect });

/** Ranked ways to resolve each issue; the first is what Wis recommends. */
export function resolutionPlans(issues: Issue[], cat: Catalog | null, model: ContextModel | null, pack: Parameters<typeof gapPlans>[3]): Plan[] {
  const gaps = new Map(gapPlans(issues, cat, model, pack).map((g) => [g.issue, g]));
  const fieldFor = (col?: string) => (col ? model?.items.find((x) => x.family === "field" && (((x.spec?.columns as string[] | undefined) ?? []).includes(col) || x.name === col)) : undefined);
  return issues.map((i, k) => {
    const d = i.details ?? {};
    const t = i.source, c = i.column ?? "";
    let strategies: Strategy[];
    switch (i.check) {
      case "nulls": {
        const g = gaps.get(k)!;
        strategies = [
          ...g.strategies.map((s) => S(s.id, s.label, s.how, s.why, s.score, s.id === "derive" ? `Blank ${c} is filled from another column.` : s.id === "unknown_bucket" ? `Blank ${c} shows as "Unknown" in answers.` : s.id === "exclude_disclose" ? `Rows with blank ${c} are left out, and answers say how many.` : s.id === "impute" ? `Blank ${c} is estimated and marked as estimated.` : `The ${g.rows} blank rows are sent to the owner to fill in.`)),
          S("drop_rows", "Remove these rows from the data", `Treat rows with blank ${c} as incomplete records and drop them from ${t} for every answer.`, "Only right when a blank means the row is junk (a test or half-entered record).", 0.15, `Rows with blank ${c} no longer exist for answers.`),
        ].sort((a, b) => b.score - a.score);
        break;
      }
      case "duplicates": strategies = [
        S("dedupe", "Count each duplicate once", `Collapse rows of ${t} that match on every column except ${c}, keeping the first ${c}.`, "The copies carry no extra information; counting one of each is always correct.", 0.92, `Totals from ${t} count ${i.count} fewer rows.`),
        S("delete_source", "Delete the copies at the source", `Ask the owner of ${t} to delete the ${i.count} duplicate rows.`, "Fixes it for every tool, not just these answers; takes longer.", 0.55, "The copies are removed from the system itself."),
        S("flag", "Keep them, and warn", "Keep every row but warn whenever an answer touches the affected days.", "Safe but noisy; numbers stay too high.", 0.2, "Answers carry a warning about possible double counting."),
      ]; break;
      case "versioned_rows": strategies = [
        S("latest_non_null", "Use the latest version that has a value", `For each record, use the newest ${d.version_column} whose value isn't blank.`, d.latest_version_null ? `${d.latest_version_null} newest versions are blank; skipping them keeps the last real reading.` : "Ignores re-sends that carry no value.", d.latest_version_null ? 0.9 : 0.7, "One version per record, never a blank re-send."),
        S("latest", "Use the latest version", `For each record, use the newest ${d.version_column}, even if it's blank.`, "Simplest, but a blank re-send hides the real value.", d.latest_version_null ? 0.45 : 0.8, "One version per record, the most recent."),
        S("all_versions", "Keep every version", "Keep all versions and let each answer choose.", "Needed only to audit changes over time.", 0.15, "All versions stay; totals may double count."),
      ]; break;
      case "unit_mix": strategies = [
        S("convert", "Convert the outlying groups", `Multiply ${c} for ${list((d.groups as string[]) ?? [])} by about ${d.ratio} to bring them to the standard unit.`, "The ratio matches a known unit difference, so converting recovers the true values.", 0.88, "All groups are compared in one unit."),
        S("exclude_groups", "Leave those groups out", `Leave ${list((d.groups as string[]) ?? [])} out of comparisons until they're fixed.`, "Safe but incomplete.", 0.4, "Rankings and totals cover the other groups only."),
        S("ask_owner", "Ask the owner to correct the source", `Ask the owner of ${t} to store ${c} in the standard unit.`, "Fixes it at the source; slower.", 0.5, "Corrected values arrive from the source."),
      ]; break;
      case "unit": strategies = [S("convert", "Convert to the standard unit", `Convert ${t}.${c} to the context database's standard unit before use.`, "Keeps every source comparable.", 0.85, "Values are converted when read.")]; break;
      case "stale_status": strategies = [
        S("activity_rule", "Count as active only with recent activity", `Treat ${c} as active only when the record has activity in the last period; otherwise treat it as inactive.`, "Matches how people actually decide whether something is still going on.", 0.88, `${i.count} records stop counting as active.`),
        S("trust_status", "Trust the status as recorded", `Use ${c} exactly as stored.`, "Only right if the status is maintained reliably.", 0.2, "Stale records keep counting as active."),
        S("ask_owner", "Ask the owner to update the statuses", `Send the ${i.count} records to the owner of ${t} to update.`, "Fixes the data; slower.", 0.5, "Statuses are corrected at the source."),
      ]; break;
      case "renamed_value": strategies = [
        S("map", `Treat '${d.old}' as '${d.new}'`, `Map the old value '${d.old}' to '${d.new}' everywhere.`, "The dates line up and the names match; it's the same thing renamed.", 0.9, "History and today line up under one name."),
        S("keep_separate", "Keep them separate", "Keep both values as they are.", "Only right if they really are different things.", 0.2, "Trends show the two names separately."),
      ]; break;
      case "term_clash": strategies = [
        S("scoped", "Keep both, each for its team, with a default", `Keep both meanings of '${d.term}', scoped to the team that uses each, and pick a default.`, "Both documents are authoritative for their own team.", 0.85, "Answers say which meaning they used, and use the default when unsure."),
        S("choose_excludes", `Use the meaning that excludes ${d.object}`, `Adopt the meaning from ${(d.excludes as { doc?: string })?.doc}.`, "Pick this if that document is your company's standard.", 0.45, `'${d.term}' always excludes ${d.object}.`),
        S("choose_includes", `Use the meaning that includes ${d.object}`, `Adopt the meaning from ${(d.includes as { doc?: string })?.doc}.`, "Pick this if that document is your company's standard.", 0.45, `'${d.term}' always includes ${d.object}.`),
      ]; break;
      case "id_pattern": strategies = [
        S("normalise", "Normalise the IDs", `Rewrite the non-standard values in ${t}.${c} to the standard ID format (trim spaces, fix case and padding).`, "Usually the same records written slightly differently.", 0.8, "Joins by ID find these records again."),
        S("exclude", "Leave those rows out", "Leave rows with a non-standard ID out of joins and counts, and say so.", "Safe but drops data.", 0.4, "Those rows are excluded and reported."),
      ]; break;
      case "unmapped": strategies = [
        S("out_of_scope", "Mark these columns out of scope", `Record that ${c} isn't needed for the questions this context database answers.`, "Most unmapped columns are housekeeping (comments, internal codes).", 0.7, "Questions ignore these columns on purpose."),
        S("map_new", "Add them as standard fields", `Add a standard field for each column (${c}) so questions can use them.`, "Do this when people ask about these columns.", 0.5, "New fields appear in the context database for you to define."),
      ]; break;
      case "chunk_small": strategies = [
        S("rechunk", "Re-chunk with the surrounding passage", `Extract this piece again together with the sentences around it in ${d.doc}.`, "The missing context (a condition, an exception, a table header) usually sits right next to it.", 0.85, "The tag carries its full sentence and context."),
        S("review", "Send it for review", "Mark it for a person to check against the source.", "Use when re-chunking can't fix it automatically.", 0.5, "The piece is pending review and is used with a caution."),
        S("accept", "Keep it as it is", "The short passage is complete on its own.", "Right for one-line definitions.", d.cut ? 0.1 : 0.4, "No change."),
      ]; break;
      case "low_confidence": strategies = [
        S("review", "Send it for review", "Mark the piece pending so a person checks it against the source before answers rely on it.", "Low confidence usually means a table, list or chat message was hard to read.", 0.86, "Answers use it with a caution until someone confirms it."),
        S("reextract", "Re-extract it with Claude", `Extract this passage of ${d.doc} again with the AI extractor (needs an API key).`, "A stronger reader often gets tables and informal text right.", 0.6, "A new version replaces it once re-extracted."),
        S("reject", "Reject it", "Drop the piece from the context.", "Use when it's plainly wrong.", 0.2, "The piece is no longer used."),
      ]; break;
      case "doc_class": strategies = [
        ...(d.suggested ? [S("confirm_class", `Confirm it is a ${(d.suggested as { name: string }).name}`, `Record that "${d.doc}" belongs to the ${(d.suggested as { name: string }).name} class.`, "The partial match is right; the title just uses different words.", 0.75, "Its pieces follow that class's rules.")] : []),
        S("new_class", "Create a document class for it", `Add a new document class for documents like "${d.doc}".`, d.suggested ? "Pick this if it really is a different kind of document." : "No existing class fits.", d.suggested ? 0.35 : 0.8, "A new class appears in the context database for you to describe."),
        S("review", "Leave it for a person to decide", "Flag the document for review.", "Use when you're unsure.", 0.3, "Nothing changes until someone decides."),
      ]; break;
      default: strategies = [S("review", "Review it", "Have a person look at it.", "No automatic fix is known for this kind of issue.", 0.5, "Flagged for review.")];
    }
    // Best fit first: that's what Wis recommends.
    strategies = [...strategies].sort((a, b) => b.score - a.score);
    const field = fieldFor(i.check === "nulls" || i.check === "unit" || i.check === "id_pattern" ? c : undefined);
    return { issue: k, key: issueKey(i), ruleId: ruleIdFor(i), title: i.check === "term_clash" ? `'${d.term}'` : `${t}${c ? `.${c}` : ""}`, strategies, recommended: strategies[0].id, field: field ? { id: field.id, name: field.name } : null, fragmentIds: (d.fragmentIds as string[] | undefined) ?? [] };
  });
}

/** The context database changes a chosen resolution makes: always a recorded rule, plus what the choice adds. */
export function resolutionActions(i: Issue, plan: Plan, strategyId: string, byAI: boolean, exists: boolean): ModelAction[] {
  const s = plan.strategies.find((x) => x.id === strategyId) ?? plan.strategies[0];
  const spec = { statement: s.how, rationale: s.why, strategy: s.id, issueKey: plan.key, check: i.check, effect: s.effect, chosenBy: byAI ? "wis" : "person" };
  if (exists) return [{ type: "update_item", id: plan.ruleId, patch: { description: `${s.how} ${s.why}`, spec } }];
  const actions: ModelAction[] = [{
    type: "add_item",
    item: { id: plan.ruleId, family: "rule", subtype: "data_quality", name: `${i.check === "nulls" ? "Blank" : "Resolve"} ${plan.title}`, description: `${s.how} ${s.why}`, spec,
      origins: [{ kind: byAI ? "wis" : "human", note: `Resolution chosen in Step 5${byAI ? " by Wis (its recommendation)" : ""}` }] },
  }];
  if (plan.field) actions.push({ type: "link", src: plan.ruleId, dst: plan.field.id, kind: "applies_to" });
  if (i.check === "doc_class" && s.id === "confirm_class" && i.details?.suggested) actions.push({ type: "link", src: plan.ruleId, dst: (i.details.suggested as { id: string }).id, kind: "applies_to" });
  // Choices that add to the context database itself: new fields for unmapped columns, a new document class.
  if (i.check === "unmapped" && s.id === "map_new") {
    for (const col of (i.column ?? "").split(/,\s*/).filter(Boolean)) actions.push({ type: "add_item", item: { id: `field.${slug(col)}`, family: "field", name: col, description: `Column ${i.source}.${col}, added from Step 5. Describe what it means.`, spec: { type: "text", columns: [col] }, origins: [{ kind: byAI ? "wis" : "human", note: `Mapped from ${i.source} in Step 5` }] } });
  }
  if (i.check === "doc_class" && s.id === "new_class") {
    actions.push({ type: "add_item", item: { id: `doc.${slug(String(i.details?.doc ?? i.column))}`, family: "document_class", name: String(i.details?.doc ?? i.column), description: `Documents like "${i.details?.doc}", added from Step 5. Describe what they are for.`, spec: { sections: [] }, origins: [{ kind: byAI ? "wis" : "human", note: "Created from a document that matched no class (Step 5)" }] } });
  }
  return actions;
}
