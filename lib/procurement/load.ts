/** Reads the sample company's documents from content/procurement/acme-foods. Server-only. */
import fs from "node:fs";
import path from "node:path";
import { DOCS } from "./acme";
import type { Texts } from "./kb";

export const ACME_DIR = path.join(process.cwd(), "content", "procurement", "acme-foods");

export function loadTexts(): Texts {
  return Object.fromEntries(DOCS.map((d) => [d.id, fs.readFileSync(path.join(ACME_DIR, d.file), "utf8")])) as Texts;
}
