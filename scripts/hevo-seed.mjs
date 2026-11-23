#!/usr/bin/env node
/**
 * Writes the synthetic Kitebase data for /hevo-demo into content/hevo/kitebase. Deterministic: the same
 * seed always gives the same files, and the output is committed so every file can be edited by hand.
 * The storyline (see content/hevo/kitebase/README.md) is planted on top of seeded background noise.
 *
 *   node scripts/hevo-seed.mjs
 *
 * Every company, person, id and number here is made up. Times are local (IST) "YYYY-MM-DD HH:MM" strings.
 */
import fs from "node:fs";
import path from "node:path";

const OUT = path.join(process.cwd(), "content", "hevo", "kitebase");

// ---------- seeded randomness ----------
let seed = 20261116;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
const pad = (n, w = 2) => String(n).padStart(w, "0");
const hex = (n) => Array.from({ length: n }, () => "0123456789abcdef"[int(0, 15)]).join("");
const alnum = (n) => Array.from({ length: n }, () => "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"[int(0, 55)]).join("");

// ---------- calendar: Mon 2 Nov to Tue 17 Nov 2026 ----------
const DAYS = Array.from({ length: 16 }, (_, k) => `2026-11-${pad(2 + k)}`);
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const dow = (d) => DOW[(Number(d.slice(8, 10)) - 2) % 7];
const at = (d, h, m = 0) => `${d} ${pad(h)}:${pad(m)}`;
const FLAG_ON = "2026-11-12 16:00", FLAG_OFF = "2026-11-16 10:30";
const inIncident = (ts) => ts >= FLAG_ON && ts < FLAG_OFF;
const addDays = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

// ---------- people ----------
const REPS = {
  IN: [{ id: "rep-rohan", name: "Rohan Mehta" }, { id: "rep-aisha", name: "Aisha Khan" }, { id: "rep-dev", name: "Dev Malhotra" }],
  US: [{ id: "rep-jordan", name: "Jordan Ellis" }, { id: "rep-maya", name: "Maya Chen" }, { id: "rep-tyler", name: "Tyler Brooks" }],
};

// ---------- accounts ----------
const A = ["Acme", "Brightline", "Cobalt", "Driftwood", "Evergreen", "Fieldstone", "Granite", "Harbor", "Ironleaf", "Juniper", "Keystone", "Lumen", "Meridian", "Northwind", "Orchard", "Pinecrest", "Quarry", "Redwood", "Summitview", "Tidewater", "Upland", "Vantage", "Willow", "Yellowstone", "Zephyr", "Ashgrove", "Bluepeak", "Cedar", "Dunmore", "Elmstead"];
const B = ["Corp", "Logistics", "Labs", "Health", "Retail", "Foods", "Systems", "Media", "Partners", "Studios", "Analytics", "Freight", "Finance", "Works", "Software", "Interiors", "Clinics", "Motors"];
const used = new Set();
const accounts = [];
function addAccount(o) { used.add(o.name); accounts.push(o); return o; }
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
const tld = (c) => (c === "IN" ? ".in" : ".com");

// Planted: the seven India renewals hit by failed payments since Thursday (Acme and Brightline are enterprise).
const PLANTED = [
  { name: "Acme Corp", seg: "enterprise", arr: 186000, renewal: "2026-12-31", fails: ["2026-11-13 10:00", "2026-11-14 10:00", "2026-11-16 07:00"], rep: "rep-rohan" },
  { name: "Brightline Logistics", seg: "enterprise", arr: 142000, renewal: "2026-12-18", fails: ["2026-11-13 11:00", "2026-11-15 11:00"], rep: "rep-aisha" },
  { name: "Cobalt Retail", seg: "mid", arr: 38400, renewal: "2027-01-09", fails: ["2026-11-13 09:30"], rep: "rep-rohan" },
  { name: "Juniper Clinics", seg: "mid", arr: 27600, renewal: "2026-12-05", fails: ["2026-11-14 12:00", "2026-11-15 12:00"], rep: "rep-dev" },
  { name: "Lumen Studios", seg: "mid", arr: 21000, renewal: "2027-01-28", fails: ["2026-11-13 15:00"], rep: "rep-rohan" },
  { name: "Orchard Foods", seg: "mid", arr: 44400, renewal: "2027-02-02", fails: ["2026-11-14 09:00", "2026-11-16 09:00"], rep: "rep-aisha" },
  { name: "Tidewater Freight", seg: "mid", arr: 31200, renewal: "2026-12-22", fails: ["2026-11-15 14:00"], rep: "rep-dev" },
];
for (const p of PLANTED) addAccount({ name: p.name, country: "IN", seg: p.seg, arr: p.arr, renewal: p.renewal, rep: p.rep, planted: p.fails, billDay: Number(p.fails[0].slice(8, 10)) });

// Five more India renewals due within 90 days, untouched by the incident (their card day falls outside it).
for (const [name, renewal] of [["Granite Analytics", "2026-12-12"], ["Meridian Health", "2027-01-15"], ["Redwood Media", "2026-12-28"], ["Vantage Software", "2027-02-08"], ["Willow Interiors", "2027-01-20"]])
  addAccount({ name, country: "IN", seg: "mid", arr: int(18, 52) * 1200, renewal, rep: pick(REPS.IN).id, billDay: int(3, 9) });

function freshName() { for (;;) { const n = `${pick(A)} ${pick(B)}`; if (!used.has(n)) return n; } }
while (accounts.length < 200) {
  const country = accounts.filter((a) => a.country === "IN").length < 80 ? (rnd() < 0.5 ? "IN" : "US") : "US";
  const ent = rnd() < 0.14;
  // Background renewals sit beyond 90 days for India, so the planted seven are the whole story there.
  const renewal = addDays(country === "IN" ? "2027-02-20" : "2026-11-25", int(0, 300));
  addAccount({ name: freshName(), country, seg: ent ? "enterprise" : "mid", arr: ent ? int(60, 240) * 1000 : int(10, 60) * 1200, renewal, rep: pick(REPS[country]).id, billDay: int(1, 28) });
}
accounts.forEach((a, k) => {
  a.org = `org_${1001 + k}`;
  a.domain = `${slug(a.name)}${tld(a.country)}`;
  a.seats = a.seg === "enterprise" ? int(180, 900) : int(12, 120);
  a.plan = a.seg === "enterprise" ? "Enterprise" : pick(["Business", "Business", "Pro"]);
  a.mrr = Math.round(a.arr / 12);
});
const acme = accounts[0];

// ---------- Postgres (app database, CDC) ----------
const orgs = accounts.map((a) => ({ org_id: a.org, name: a.name, domain: a.domain, country: a.country, plan: a.plan, seats: a.seats, created_at: `${2021 + int(0, 4)}-${pad(int(1, 12))}-${pad(int(1, 28))}` }));
const subscriptions = accounts.map((a) => ({ org_id: a.org, plan: a.plan, status: "active", mrr: a.mrr, billing_day: a.billDay, renews_on: a.renewal, updated_at: at("2026-11-01", 3) }));
const FIRST = ["Asha", "Ben", "Chitra", "Dan", "Esha", "Farah", "Gaurav", "Hana", "Ishaan", "Jade", "Kiran", "Leah", "Manav", "Nina", "Omar", "Pooja", "Quinn", "Ravi", "Sara", "Tara", "Uma", "Vik", "Will", "Yash", "Zoe"];
const LAST = ["Shah", "Patel", "Nair", "Lee", "Garcia", "Iyer", "Kim", "Singh", "Brown", "Das", "Reddy", "Clark", "Bose", "Wong", "Rao", "Miller"];
const users = [];
for (const a of accounts) {
  const n = Math.max(3, Math.round(a.seats / (a.seg === "enterprise" ? 32 : 7)));
  for (let k = 0; k < n && users.length < 2000; k++) {
    const f = pick(FIRST), l = pick(LAST);
    users.push({ user_id: `u_${10001 + users.length}`, org_id: a.org, email: `${f}.${l}${k ? k : ""}@${a.domain}`.toLowerCase(), role: k === 0 ? "admin" : pick(["member", "member", "member", "manager"]) });
  }
}
while (users.length < 2000) { const a = pick(accounts); const f = pick(FIRST), l = pick(LAST); users.push({ user_id: `u_${10001 + users.length}`, org_id: a.org, email: `${f}.${l}${users.length}@${a.domain}`.toLowerCase(), role: "member" }); }

// ---------- Stripe ----------
// A few customers carry a stale org_id in metadata: identity resolution has to fall back to the domain.
const customers = accounts.map((a, k) => ({ id: `cus_${alnum(14)}`, email: `billing@${a.domain}`, metadata: { org_id: k > 0 && k % 53 === 0 ? `org_${9000 + k}` : a.org } }));
const cusOf = Object.fromEntries(accounts.map((a, k) => [a.org, customers[k].id]));
const charges = [];
const ch = (o) => charges.push({ id: `ch_${alnum(16)}`, ...o });
const BASE_CODES = ["insufficient_funds", "expired_card", "card_declined"];
for (const d of DAYS) {
  // Free-to-paid checkouts: India and US, every day.
  for (const country of ["IN", "US"]) {
    const n = country === "IN" ? int(12, 16) : int(19, 25);
    for (let k = 0; k < n; k++) {
      const ts = at(d, int(8, 22), int(0, 59));
      const bad = inIncident(ts) && country === "IN" ? rnd() < 0.315 : rnd() < 0.04;
      ch({ ts, kind: "upgrade", workspace: `ws_${int(20000, 89999)}`, country, amount: pick([12, 12, 24, 24, 48]) * 100, status: bad ? "declined" : "succeeded", decline_code: bad ? (inIncident(ts) && country === "IN" ? "authentication_required" : pick(BASE_CODES)) : null });
    }
  }
  // Monthly card charges for existing accounts, on their billing day.
  for (const a of accounts) {
    if (Number(d.slice(8, 10)) !== a.billDay || a.planted) continue;
    ch({ ts: at(d, 6, int(0, 59)), kind: "subscription", customer: cusOf[a.org], country: a.country, amount: a.mrr * 100, status: rnd() < 0.03 ? "declined" : "succeeded", decline_code: null });
    const last = charges[charges.length - 1]; if (last.status === "declined") last.decline_code = pick(BASE_CODES);
  }
}
for (const a of accounts.filter((x) => x.planted)) {
  for (const ts of a.planted) ch({ ts, kind: "subscription", customer: cusOf[a.org], country: "IN", amount: a.mrr * 100, status: "declined", decline_code: "authentication_required" });
  ch({ ts: "2026-11-16 14:00", kind: "subscription", customer: cusOf[a.org], country: "IN", amount: a.mrr * 100, status: "succeeded", decline_code: null });
}
charges.sort((x, y) => (x.ts < y.ts ? -1 : 1));

// ---------- MySQL billing database ----------
const invoices = accounts.map((a, k) => ({ invoice_id: `INV-2026-11-${pad(k + 1, 4)}`, org_id: a.org, period: "2026-11", amount: a.mrr, status: a.planted ? "past_due" : "paid", due_on: `2026-11-${pad(a.billDay)}` }));

// ---------- Salesforce ----------
const sfId = (k) => `001Kb${pad(k + 1, 5)}${alnum(5)}`;
const sfAccounts = accounts.map((a, k) => ({ Id: sfId(k), Name: a.name, Website: k % 61 === 7 ? `www.${slug(a.name)}-group${tld(a.country)}` : `www.${a.domain}`, BillingCountry: a.country === "IN" ? "India" : "United States", OwnerId: a.rep, Segment__c: a.seg, ARR__c: a.arr, Renewal_Date__c: a.renewal }));
const opps = [];
accounts.forEach((a, k) => {
  if (a.renewal <= "2027-03-15") opps.push({ Id: `006Kb${pad(opps.length + 1, 5)}`, AccountId: sfAccounts[k].Id, Name: `${a.name} renewal`, Type: "Renewal", StageName: a.planted ? "Negotiation" : pick(["Qualification", "Negotiation", "Commit"]), Amount: a.arr, CloseDate: a.renewal, OwnerId: a.rep });
});
while (opps.length < 60) { const k = int(0, 199), a = accounts[k]; opps.push({ Id: `006Kb${pad(opps.length + 1, 5)}`, AccountId: sfAccounts[k].Id, Name: `${a.name} seat expansion`, Type: "Expansion", StageName: pick(["Discovery", "Proposal", "Negotiation"]), Amount: int(6, 40) * 1200, CloseDate: addDays("2026-11-20", int(5, 120)), OwnerId: a.rep }); }

// ---------- HubSpot ----------
const BASE_PROPS = ["email", "firstname", "lastname", "company", "lifecyclestage", "hs_lead_status", "country", "plan_tier", "last_seen_at"];
const hubspot = { object: "contacts", snapshots: [{ at: "2026-11-13 06:00", properties: BASE_PROPS }, { at: "2026-11-16 06:10", properties: [...BASE_PROPS, "renewal_risk"], added: { renewal_risk: { type: "enumeration", options: ["low", "medium", "high"], created_by: "a marketing admin" } } }], contacts: 1840 };

// ---------- Zendesk ----------
const zdOrgs = accounts.map((a, k) => ({ id: 360000 + k * 7 + 3, name: a.name, domain_names: [k % 47 === 11 ? `${slug(a.name)}mail${tld(a.country)}` : a.domain] }));
const zdOf = Object.fromEntries(accounts.map((a, k) => [a.org, zdOrgs[k].id]));
const tickets = [];
const tk = (o) => tickets.push({ id: 48000 + tickets.length + 1, status: "open", ...o });
const OTHER = [["bug", "Board view does not load for some members"], ["bug", "Export to CSV drops the due date column"], ["how-to", "How do I add a guest to one project only?"], ["how-to", "Can we set working days per team?"], ["account", "Please add two seats to our plan"], ["account", "Change the admin on our workspace"], ["bug", "Gantt chart shows the wrong week start"], ["how-to", "Where do I find the audit log?"]];
const BILL_BASE = ["Invoice shows the wrong GST number", "Card expired, how do I update it?", "Please resend last month's invoice", "Charged twice for the same seat"];
const BILL_INCIDENT = ["Card declined at checkout but the card works elsewhere", "Payment page asks for verification, then fails", "Cannot upgrade, payment keeps failing", "Our renewal payment failed, card is fine"];
for (const d of DAYS) {
  const surge = ["2026-11-13", "2026-11-14", "2026-11-15"].includes(d);
  const bill = surge ? (d === "2026-11-13" ? 3 : 2) : int(1, 3);
  for (let k = 0; k < bill; k++) {
    const a = surge && k < 3 ? pick(accounts.filter((x) => x.country === "IN")) : pick(accounts);
    const subj = surge && a.country === "IN" ? pick(BILL_INCIDENT) : pick(BILL_BASE);
    tk({ created: at(d, int(8, 21), int(0, 59)), org_id: zdOf[a.org], requester: `ops@${a.domain}`, subject: subj, category: "billing" });
  }
  for (let k = 0, n = int(6, 7); k < n; k++) { const a = pick(accounts), [cat, subj] = pick(OTHER); tk({ created: at(d, int(8, 21), int(0, 59)), org_id: zdOf[a.org], requester: `ops@${a.domain}`, subject: subj, category: cat }); }
}
tk({ created: "2026-11-14 11:20", org_id: zdOf[acme.org], requester: `finance@${acme.domain}`, subject: "Payment failed twice, card is fine", category: "billing", body: "Our monthly payment failed on Friday and again today. The card works everywhere else. The new payment page asks for verification and then shows an error. Card ending 4417." });
for (const t of tickets) { t.status = t.created < "2026-11-12" ? "solved" : t.status; if (!t.body) t.body = `${t.subject}. Reported by the customer.`; }
tickets.sort((x, y) => (x.created < y.created ? -1 : 1));

// ---------- Google Ads ----------
const spend = DAYS.flatMap((d) => ["IN", "US"].map((c) => ({ day: d, country: c, campaign: c === "IN" ? "IN Search: project tool" : "US Search: project tool", cost: c === "IN" ? int(820, 900) : int(2100, 2300), clicks: c === "IN" ? int(980, 1100) : int(1300, 1450) })));

// ---------- write ----------
const files = {
  "postgres/orgs.json": orgs, "postgres/subscriptions.json": subscriptions, "postgres/users.json": users,
  "mysql/invoices.json": invoices,
  "stripe/customers.json": customers, "stripe/charges.json": charges,
  "salesforce/accounts.json": sfAccounts, "salesforce/opportunities.json": opps,
  "hubspot/contacts-schema.json": hubspot,
  "zendesk/organizations.json": zdOrgs, "zendesk/tickets.json": tickets,
  "googleads/spend.json": spend,
};
for (const [f, v] of Object.entries(files)) {
  const p = path.join(OUT, f);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  // One record per line: easy to read and to edit by hand.
  const body = Array.isArray(v) ? `[\n${v.map((x) => "  " + JSON.stringify(x)).join(",\n")}\n]\n` : JSON.stringify(v, null, 2) + "\n";
  fs.writeFileSync(p, body);
}
const ups = (from, to) => charges.filter((c) => c.kind === "upgrade" && c.status === "succeeded" && c.ts >= from && c.ts < to).length;
const before = ups("2026-11-07", "2026-11-09"), after = ups("2026-11-14", "2026-11-16");
console.log(`accounts ${accounts.length} (IN ${accounts.filter((a) => a.country === "IN").length}), users ${users.length}, charges ${charges.length}, tickets ${tickets.length}, opps ${opps.length}`);
console.log(`weekend upgrades ${before} → ${after} (${(((before - after) / before) * 100).toFixed(1)} drop), acme ${acme.org} ${cusOf[acme.org]}`);
