/** Reads Lakeview Regional Health's synthetic files from content/arintra/lakeview. Server-only (build time and tests). */
import fs from "node:fs";
import path from "node:path";
import type { RawData } from "./types";

export const LAKEVIEW_DIR = path.join(process.cwd(), "content", "arintra", "lakeview");
const text = (f: string) => fs.readFileSync(path.join(LAKEVIEW_DIR, f), "utf8");
const json = <T>(f: string): T => JSON.parse(text(f)) as T;

export function loadLakeview(): RawData {
  return {
    note: text("ehr/visit-note-ravi.md"), pastNotes: text("ehr/past-notes.md"), problemList: json("ehr/problem-list.json"), cdi: json("ehr/cdi-queries.json"),
    workLog: json("coders/work-log.json"), audits: json("coders/audits.json"), policy: text("coders/coding-policy.md"),
    claims: json("billing/claims.json"), appeals: json("billing/appeals.json"),
    summitPolicy: text("payer/summit-policy.md"), bulletins: json("payer/bulletins.json"),
    cms: json("standards/cms.json"),
    updates: json("updates.json"), queue: json("queue.json"), feedback: json("feedback.json"),
  };
}
