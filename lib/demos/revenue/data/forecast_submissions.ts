/** Forecast calls for the last two weeks: each rep's own call, and their manager's call for them. */
import type { SourceMeta, Submission } from "../types";

export const META: SourceMeta = { id: "forecast_submissions", title: "Forecast submissions", system: "Forecasting tool", owner: "RevOps (Rae Lind)", updated: "2025-09-24", icon: "📊" };

export const LAST_WEEK = "2025-09-17";
export const THIS_WEEK = "2025-09-24";

const row = (id: string, week: string, submitterId: string, role: "rep" | "manager", forRepId: string, commit: number, bestCase: number, pipeline: number, note = ""): Submission =>
  ({ id, week, submitterId, role, forRepId, commit, bestCase, pipeline, note });

export const SUBMISSIONS: Submission[] = [
  // Last week
  row("FC-0917-alex", LAST_WEEK, "u-alex", "rep", "u-alex", 1000000, 476000, 150000, "Orbitline at full value."),
  row("FC-0917-cam", LAST_WEEK, "u-cam", "rep", "u-cam", 0, 260000, 450000),
  row("FC-0917-bri", LAST_WEEK, "u-bri", "rep", "u-bri", 400000, 0, 180000, "Tessaro on track."),
  row("FC-0917-dani", LAST_WEEK, "u-dani", "rep", "u-dani", 0, 440000, 350000),
  row("FC-0917-mo-alex", LAST_WEEK, "u-mo", "manager", "u-alex", 1000000, 476000, 150000, "Agree with Alex: includes Orbitline."),
  row("FC-0917-mo-cam", LAST_WEEK, "u-mo", "manager", "u-cam", 0, 260000, 450000, "Agree with Cam."),
  row("FC-0917-noor-bri", LAST_WEEK, "u-noor", "manager", "u-bri", 400000, 0, 180000, "Agree with Bri."),
  row("FC-0917-noor-dani", LAST_WEEK, "u-noor", "manager", "u-dani", 0, 440000, 350000, "Agree with Dani."),
  // This week
  row("FC-0924-alex", THIS_WEEK, "u-alex", "rep", "u-alex", 1200000, 0, 150000, "Orbitline moved to Commit."),
  row("FC-0924-cam", THIS_WEEK, "u-cam", "rep", "u-cam", 0, 260000, 1050000),
  row("FC-0924-bri", THIS_WEEK, "u-bri", "rep", "u-bri", 400000, 0, 180000, "Tessaro on track."),
  row("FC-0924-dani", THIS_WEEK, "u-dani", "rep", "u-dani", 0, 440000, 350000),
  row("FC-0924-mo-alex", THIS_WEEK, "u-mo", "manager", "u-alex", 1050000, 0, 150000),
  row("FC-0924-mo-cam", THIS_WEEK, "u-mo", "manager", "u-cam", 0, 260000, 1050000, "Agree with Cam."),
  row("FC-0924-noor-bri", THIS_WEEK, "u-noor", "manager", "u-bri", 400000, 0, 180000, "Agree with Bri."),
  row("FC-0924-noor-dani", THIS_WEEK, "u-noor", "manager", "u-dani", 0, 440000, 350000, "Agree with Dani."),
];
