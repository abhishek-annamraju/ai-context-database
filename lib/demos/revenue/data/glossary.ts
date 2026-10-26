/** Business terms with competing definitions, each with an owner and a status. */
import type { GlossaryEntry, SourceMeta } from "../types";

export const META: SourceMeta = { id: "glossary", title: "Glossary", system: "Wiki", owner: "Finance and RevOps", updated: "2025-09-10", icon: "📖" };

export const GLOSSARY: GlossaryEntry[] = [
  {
    term: "ARR", key: "arr", status: "conflict", updated: "2025-09-10",
    definitions: [
      { id: "arr-finance", text: "Annual recurring subscription revenue. Excludes services and one-time fees. For a ramped contract, the current year's value.", owner: "Lea Moreau", team: "Finance", status: "proposed" },
      { id: "arr-sales", text: "Annual value of signed deals, including services, as shown on the sales QBR slide.", owner: "Val Holm", team: "Sales", status: "in use" },
    ],
  },
  {
    term: "Bookings", key: "bookings", status: "approved", updated: "2025-04-15",
    definitions: [
      { id: "bookings-finance", text: "Total value signed in the period, including services and one-time fees.", owner: "Lea Moreau", team: "Finance", status: "approved" },
      { id: "bookings-first-year", text: "First-year value of deals signed in the period.", owner: "Val Holm", team: "Sales", status: "retired" },
    ],
  },
  {
    term: "TCV", key: "tcv", status: "approved", updated: "2025-04-15",
    definitions: [
      { id: "tcv-finance", text: "Total value over the full term, including every ramp year and one-time fees.", owner: "Lea Moreau", team: "Finance", status: "approved" },
    ],
  },
  {
    term: "Commit", key: "commit", status: "approved", updated: "2025-07-01",
    definitions: [
      { id: "commit-playbook", text: "The rep expects it to close this quarter, the economic buyer has been met and the paper process is known.", owner: "Val Holm", team: "Sales", status: "approved" },
      { id: "commit-gut", text: "The rep's best guess at what closes this quarter.", owner: "Val Holm", team: "Sales", status: "retired" },
    ],
  },
  {
    term: "Churn", key: "churn", status: "conflict", updated: "2025-08-01",
    definitions: [
      { id: "churn-cs", text: "Customers (logos) that did not renew.", owner: "Ines Iqbal", team: "CS Ops", status: "in use" },
      { id: "churn-finance", text: "ARR lost from non-renewals and downsell.", owner: "Lea Moreau", team: "Finance", status: "proposed" },
    ],
  },
];
