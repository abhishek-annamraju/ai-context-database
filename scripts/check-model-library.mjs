// Validate the industry library: node scripts/check-model-library.mjs <domain> [family]
// Checks: parses, required keys per family, unique ids, no clash with model.yaml, id prefixes,
// persona/subdomain ids exist, ID-pattern examples match, and counts per family.
import fs from "node:fs";
import YAML from "yaml";

const [domain, only] = process.argv.slice(2);
const root = `content/domains/${domain}`;
const pack = YAML.parse(fs.readFileSync(`${root}/domain_pack.yaml`, "utf8"));
const core = YAML.parse(fs.readFileSync(`${root}/model.yaml`, "utf8"));
const personas = new Set(pack.personas.map((p) => p.id));
const areas = new Set((pack.subdomains ?? []).map((s) => s.id));
const SPEC = {
  concepts: { prefix: "term.", req: ["id", "name", "definition", "synonyms", "example", "topic"] },
  documents: { prefix: "doc.", req: ["id", "name", "description", "sections", "owner_role", "criticality", "areas", "freshness_days"] },
  entities: { prefix: "entity.", req: ["id", "name", "description", "id_pattern", "example", "topic"] },
  fields: { prefix: "field.", req: ["id", "name", "type", "entity", "description", "example"] },
  rules: { prefix: "rule.", req: ["id", "name", "subtype", "statement", "topic", "owner_role", "rationale"] },
  metrics: { prefix: "metric.", req: ["id", "name", "description", "formula", "grain", "unit", "owner_role", "topic", "direction"] },
};
const coreIds = new Set(Object.values(core).flat().map((r) => r.id));
let bad = 0;
const err = (m) => (bad++, console.log("  ✗", m));
const all = new Set(coreIds);
const files = {};
for (const fam of Object.keys(SPEC)) {
  const p = `${root}/model/${fam}.yaml`;
  if (!fs.existsSync(p)) { console.log(`${fam}: missing`); continue; }
  try { files[fam] = YAML.parse(fs.readFileSync(p, "utf8")) ?? []; } catch (e) { err(`${fam}: YAML error ${e.message}`); files[fam] = []; }
  for (const r of files[fam]) all.add(r.id);
}
for (const [fam, rows] of Object.entries(files)) {
  if (only && fam !== only) continue;
  const { prefix, req } = SPEC[fam];
  const seen = new Set();
  const coreCount = (core[fam] ?? []).length;
  for (const r of rows) {
    const where = `${fam} ${r?.id}`;
    for (const k of req) if (r?.[k] === undefined || r[k] === null || r[k] === "" || (Array.isArray(r[k]) && !r[k].length && k !== "areas")) err(`${where}: missing ${k}`);
    if (!String(r.id).startsWith(prefix)) err(`${where}: id must start with ${prefix}`);
    if (!/^[a-z]+\.[a-z0-9_]+$/.test(String(r.id))) err(`${where}: id must be prefix.snake_case`);
    if (seen.has(r.id)) err(`${where}: duplicate id`);
    if (coreIds.has(r.id)) err(`${where}: already in model.yaml`);
    seen.add(r.id);
    if (r.owner_role && !personas.has(r.owner_role)) err(`${where}: owner_role ${r.owner_role} is not one of ${[...personas]}`);
    if (r.topic && !areas.has(r.topic)) err(`${where}: topic ${r.topic} is not one of ${[...areas]}`);
    for (const a of r.areas ?? []) if (!areas.has(a)) err(`${where}: area ${a} unknown`);
    if (fam === "documents" && !["critical", "high", "medium", "low"].includes(r.criticality)) err(`${where}: bad criticality`);
    if (fam === "entities") {
      try { if (!new RegExp(`^(?:${r.id_pattern})$`).test(String(r.example))) err(`${where}: example ${r.example} doesn't match ${r.id_pattern}`); } catch { err(`${where}: bad regex ${r.id_pattern}`); }
      if (r.table) err(`${where}: don't set table (only core entities map to real tables)`);
      for (const rel of r.relations ?? []) if (!all.has(rel.to)) err(`${where}: relation to unknown ${rel.to}`);
    }
    if (fam === "fields") {
      if (!/^[a-z0-9_]+$/.test(String(r.name))) err(`${where}: name must be snake_case`);
      if (!all.has(r.entity)) err(`${where}: entity ${r.entity} unknown`);
      for (const a of r.alternatives ?? []) if (a.unit || a.conversion) err(`${where}: alternatives must be plain names (no unit/conversion)`);
    }
    if (fam === "metrics") for (const d of r.depends_on ?? []) if (!all.has(d)) err(`${where}: depends_on unknown ${d}`);
    if (fam === "rules") for (const a of r.applies_to ?? []) if (!all.has(a)) err(`${where}: applies_to unknown ${a}`);
  }
  console.log(`${fam}: ${rows.length} library + ${coreCount} core = ${rows.length + coreCount}${rows.length + coreCount < 210 ? "  ✗ need 210+" : ""}`);
  if (rows.length + coreCount < 210) bad++;
}
console.log(bad ? `${bad} problems` : "OK");
process.exit(bad ? 1 : 0);
