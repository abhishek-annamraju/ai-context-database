/** One-line explanations for the terms the demo uses. Shown as tooltips. */
export const GLOSSARY: Record<string, string> = {
  "E/M": "Evaluation and management: the office visit code, such as 99213 or 99214.",
  MDM: "Medical decision making: how complex the visit was. It sets the E/M level.",
  "-25": "A modifier saying the visit was significant and separate from a procedure done the same day.",
  HCC: "Hierarchical condition category: diagnoses that drive risk-adjusted payment, so their detail matters.",
  NCCI: "National Correct Coding Initiative: CMS code pair edits that say which codes can be billed together.",
  "835": "The electronic remittance a payer sends back: what was paid or denied, and why.",
  "837": "The electronic claim a provider sends to a payer.",
  CDI: "Clinical documentation integrity: asking doctors to clarify notes so codes can be precise.",
  PHI: "Protected health information: anything that can identify a patient.",
  CARC: "Claim adjustment reason code, such as CO-4 (modifier issue) or CO-11 (diagnosis doesn't support the procedure).",
  LCD: "Local coverage determination: when a service is covered and what the note must show.",
  CPT: "Procedure codes, such as 11400 for a small lesion excision.",
  "ICD-10": "Diagnosis codes, such as E11.22 for type 2 diabetes with diabetic kidney disease.",
  HCPCS: "Codes for supplies, drugs and some services, plus modifiers such as LT and RT.",
  LT: "Left side modifier. Some payers need LT or RT on limb procedures.",
};
