import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Words that must never appear in the repo: UI, code, comments or data. They are stored base64
 * encoded so this file does not contain them either.
 */
const BANNED = ["U2NpRmlu", "UGl4aWU=", "Q29udGV4dCBDb252ZXJnZW5jZQ==", "QWdlbnRpYyBNZXNo", "Q29udGV4dCBDbG91ZA==", "Q29udGV4dCBDb2duaXRpb24="]
  .map((b) => Buffer.from(b, "base64").toString("utf8"));
const pattern = new RegExp(BANNED.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[\\s_-]*")).join("|"), "i");

const TEXT = /\.(ts|tsx|js|mjs|cjs|json|md|mdx|yaml|yml|css|html|txt|sql|sh|csv|svg|env\.example)$/i;

function repoFiles(): string[] {
  // Tracked files plus new ones not yet committed (anything git does not ignore).
  return execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" }).split("\n").filter((f) => f && TEXT.test(f));
}

describe("banned words", () => {
  it("the scan catches a planted word in any spacing or case", () => {
    expect(pattern.test(`a ${BANNED[2].toUpperCase()} b`)).toBe(true);
    expect(pattern.test(BANNED[3].replace(" ", "_"))).toBe(true);
    expect(pattern.test("Context Database, Revenue Context Assistant")).toBe(false);
  });
  it("appear nowhere in the repo", () => {
    const files = repoFiles();
    expect(files.length).toBeGreaterThan(100);
    const hits = files.flatMap((f) => {
      let t: string;
      try { t = readFileSync(f, "utf8"); } catch { return []; }
      const m = t.match(pattern);
      return m ? [`${f}: ${m[0]}`] : [];
    });
    expect(hits).toEqual([]);
  });
  it("the assistant has its required name", () => {
    expect(readFileSync("components/revenue-demo/RevenueDemo.tsx", "utf8")).toContain("Revenue Context Assistant");
  });
});
