# Lakeview Regional Health: synthetic data for /arintra-demo

Everything here is made up: the hospital, the payer (Summit Health Plan), the doctors, the patients,
every identifier and every claim. Edit any file and rebuild; the demo works the numbers out from these files.

- `ehr/`: today's signed note for Ravi Kumar, Dr. Meera Rao's past notes, Ravi's problem list, CDI queries
- `coders/`: the coder work log, internal audits, the hospital coding policy
- `billing/`: claims (837/835 style, simplified) and appeal outcomes
- `payer/`: Summit Health Plan's policy and a bulletin with an effective date
- `standards/`: CMS-style code pair edits, one coverage rule, the code set version
- `updates.json`: the simulated updates in Step 4 (not real code changes)
- `queue.json`: the 6 charts in the confidence gate (Step 6)
- `feedback.json`: the feedback items and guardrail cases in Step 7
