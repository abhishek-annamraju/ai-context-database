/** One-line explanations for the terms /hevo-demo uses. Shown as tooltips. */
export const GLOSSARY: Record<string, string> = {
  CDC: "Change data capture: reading every insert, update and delete from a database's log as it happens, instead of copying whole tables.",
  "replication slot": "A Postgres bookmark that holds the changes a reader still needs. If it stops advancing, changes stop arriving.",
  "schema drift": "A source adds, removes or changes a field without warning.",
  dbt: "A tool that turns raw tables into clean models with SQL, such as fct_revenue.",
  MCP: "Model Context Protocol: a standard way for AI agents to call tools and read context.",
  "reverse ETL": "Sending modelled data back into business tools, such as HubSpot.",
  "blast radius": "Everything downstream that a broken table breaks: models, dashboards and syncs.",
  "golden set": "Fixed questions with known right answers, re-run before every release.",
  "identity linking": "Working out that ids in different systems are the same customer.",
  PII: "Personally identifiable information, such as emails and card digits.",
  ARR: "Annual recurring revenue.",
  lineage: "The path data takes from a source field to a table, a model and a dashboard.",
};
