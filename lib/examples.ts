/** Drilling examples, shown until the workspace's industry is known (each domain's own live in lib/domains). */
export const EXAMPLE_QUESTIONS = [
  "What were the total downtime hours by rig in Q2 2024?",
  "What were rig R-02's total NPT hours for each report day from 1 to 7 May 2024?",
  "Which wells are currently drilling?",
  "What was the total footage drilled by each rig in Q2 2024, in feet?",
  "Which wellbores are currently in gas alarm?",
  "What is the cost per foot of wellbore W-001-MB?",
  "How many NPT hours are still under review?",
  "Which wellbores have not yet reached their planned total depth?",
];
export const UNANSWERABLE = ["What is each contractor's TRIR safety rate?", "What was the true vertical depth at TD for wellbore W-012-MB?", "How many barrels of oil has well W-001 produced?"];
export const PERSONAS: [string, string][] = [["ops_manager", "Operations Manager"], ["finance_analyst", "Drilling Cost Analyst"], ["drilling_engineer", "Drilling Engineer"], ["rtoc_analyst", "Real-Time Ops Analyst"]];
