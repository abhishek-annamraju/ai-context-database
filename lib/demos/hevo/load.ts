/** Reads Kitebase's synthetic files from content/hevo/kitebase. Server-only (build time and tests). */
import fs from "node:fs";
import path from "node:path";
import type { Call, RawData } from "./types";

export const KITEBASE_DIR = path.join(process.cwd(), "content", "hevo", "kitebase");
const text = (f: string) => fs.readFileSync(path.join(KITEBASE_DIR, f), "utf8");
const json = <T>(f: string): T => JSON.parse(text(f)) as T;

/** `## CALL-NN | time | account (org id) | kind | speaker`, then `- Customer: ...` lines. */
export function parseCalls(md: string): Call[] {
  const out: Call[] = [];
  for (const block of md.split(/^## /m).slice(1)) {
    const [head, ...rest] = block.trim().split("\n");
    const parts = head.split("|").map((s) => s.trim());
    if (parts.length < 5) continue;
    const m = parts[2].match(/^(.*)\((org_\d+)\)$/);
    out.push({ id: parts[0], ts: parts[1], account: m ? m[1].trim() : parts[2], org: m ? m[2] : "", kind: parts[3], speaker: parts[4], lines: rest.map((l) => l.replace(/^- (Customer:\s*)?/, "").trim()).filter(Boolean) });
  }
  return out;
}

export function loadKitebase(): RawData {
  return {
    company: json("company.json"), connectors: json("pipeline/connectors.json"), log: json("pipeline/log.json"), lineage: json("pipeline/lineage.json"),
    orgs: json("postgres/orgs.json"), subscriptions: json("postgres/subscriptions.json"), users: json("postgres/users.json"), invoices: json("mysql/invoices.json"),
    customers: json("stripe/customers.json"), charges: json("stripe/charges.json"), sfAccounts: json("salesforce/accounts.json"), opps: json("salesforce/opportunities.json"),
    hubspot: json("hubspot/contacts-schema.json"), zdOrgs: json("zendesk/organizations.json"), tickets: json("zendesk/tickets.json"), spend: json("googleads/spend.json"),
    flags: json("launchdarkly/flags.json"), calls: parseCalls(text("fathom/calls.md")),
    roles: json("context/roles.json"), owners: json("context/owners.json"), glossary: json("context/glossary.json"), golden: json("context/golden.json"), delivery: json("context/delivery.json"),
  };
}
