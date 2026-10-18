/** Step 2 by system: every table and document lives somewhere, every entry opens, and uploads stay in their workspace. */
import { afterAll, describe, expect, it } from "vitest";
import { closePool } from "@/lib/db";
import { loadPack } from "@/lib/content";
import { loadCatalog } from "@/lib/engine/catalog";
import { parseDelimited, resolveTable, systemsFor, tableCounts } from "@/lib/engine/systems";
import * as S from "@/lib/services";
import { newUser } from "./helpers";

afterAll(closePool);

for (const domain of ["drilling", "lending", "sales"]) {
  describe(`${domain} systems`, async () => {
    const pack = loadPack(domain);
    const cat = await loadCatalog(domain);
    const systems = systemsFor(pack, cat, await tableCounts(cat), []);
    it("put every table and document in a system, with no entry dropped", () => {
      const entries = systems.flatMap((s) => s.entries);
      for (const t of cat.tables) expect(entries.some((e) => e.kind === "table" && e.name === t), t).toBe(true);
      for (const d of pack.documents) expect(entries.some((e) => e.kind === "document" && e.name === d.title), d.id).toBe(true);
      for (const s of pack.systems!) expect(systems.find((v) => v.id === s.id)!.entries.filter((e) => !e.sample)).toHaveLength(s.items.length);
    });
    it("use more than one kind of connector, with a live feed and local files", () => {
      expect(new Set(systems.map((s) => s.connector.type)).size).toBeGreaterThanOrEqual(4);
      expect(systems.some((s) => s.status === "streaming")).toBe(true);
      expect(systems.at(-1)).toMatchObject({ id: "files", kind: "upload" });
    });
    it("leave no system empty: every one has several things to open, and every sample file reads", async () => {
      for (const s of systems) expect(s.entries.length, s.id).toBeGreaterThanOrEqual(2);
      const uid = await newUser("member");
      if (domain !== "drilling") await S.saveProfile(uid, { ...(await import("@/lib/engine/intent")).initIntent(pack, []), stage: "summary" });
      for (const e of systems.flatMap((s) => s.entries).filter((e) => e.sample)) {
        const p = (await S.sourcePreview(uid, e.uri)) as { text?: string; rows?: unknown[][] };
        expect(p.text?.length || p.rows?.length, e.uri).toBeGreaterThan(0);
      }
    });
    it("bucket objects open the table they hold", () => {
      const obj = systems.find((s) => s.kind === "object_store")!.entries[0];
      expect(obj.uri.startsWith("s3://")).toBe(true);
      expect(resolveTable(pack, cat, obj.uri)?.table).toBeTruthy();
      expect(resolveTable(pack, cat, "s3://nope/x.csv")).toBeNull();
    });
  });
}

describe("previews", () => {
  it("a live feed shows its newest rows first, with column types", async () => {
    const uid = await newUser("member");
    const p = (await S.sourcePreview(uid, "postgres://ridgeline/sensor_readings")) as { latest: string; columns: string[]; rows: unknown[][]; schema: { name: string; type: string }[] };
    expect(p.latest).toBe("snap_ts");
    const ts = p.rows.map((r) => String(r[p.columns.indexOf("snap_ts")]));
    expect([...ts].sort().reverse()).toEqual(ts);
    expect(p.schema.find((c) => c.name === "value")?.type).toBeTruthy();
    const s3 = (await S.sourcePreview(uid, "s3://ridgeline-landing/finance/jobs_export.csv")) as { source: { table: string }; rowCount: number };
    expect(s3.source.table).toBe("jobs");
    expect(s3.rowCount).toBeGreaterThan(0);
    await expect(S.sourcePreview(uid, "postgres://ridgeline/pg_user")).rejects.toThrow(/unknown source/);
  });
});

describe("Files: local uploads", () => {
  it("CSV shows as a table, text as text, binary as a listing; other workspaces can't see them; remove works", async () => {
    const uid = await newUser("member");
    const enc = new TextEncoder();
    const csv = await S.uploadFile(uid, "rigs.csv", "text/csv", enc.encode('rig,note\nR-01,"stuck, then freed"\nR-02,"said ""ok"""\n'));
    const md = await S.uploadFile(uid, "notes.md", "", enc.encode("# Handover\nKick at 9,800 ft."));
    const bin = await S.uploadFile(uid, "plan.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0xff, 0xfe]));
    expect([csv.previewable, md.previewable, bin.previewable]).toEqual([true, true, false]);

    const p = (await S.sourcePreview(uid, csv.uri)) as { columns: string[]; rows: string[][]; rowCount: number };
    expect(p.columns).toEqual(["rig", "note"]);
    expect(p.rows).toEqual([["R-01", "stuck, then freed"], ["R-02", 'said "ok"']]);
    expect(((await S.sourcePreview(uid, md.uri)) as { text: string }).text).toContain("Kick at 9,800 ft.");
    expect(((await S.sourcePreview(uid, bin.uri)) as { note: string }).note).toMatch(/can't be previewed/);

    const files = (await S.sourcesView(uid)).systems.find((s) => s.id === "files")!;
    expect(files.entries.filter((e) => !e.sample).map((e) => e.name).sort()).toEqual(["notes.md", "plan.xlsx", "rigs.csv"]);

    const other = await newUser("member");
    await expect(S.sourcePreview(other, csv.uri)).rejects.toThrow(/unknown file/);
    await S.deleteUpload(other, csv.id);
    const mine = async () => (await S.sourcesView(uid)).systems.find((s) => s.id === "files")!.entries.filter((e) => !e.sample);
    expect(await mine()).toHaveLength(3);
    await S.deleteUpload(uid, csv.id);
    expect(await mine()).toHaveLength(2);
    await expect(S.sourcePreview(uid, "source://files/../../domain_pack.yaml")).rejects.toThrow(/unknown file/);
    await expect(S.uploadFile(uid, "big.txt", "text/plain", new Uint8Array(3 * 1024 * 1024))).rejects.toThrow(/up to 2/);
  });
  it("parses quoted and tab-separated text", () => {
    expect(parseDelimited('a,b\n"x, y",2\r\n')).toEqual([["a", "b"], ["x, y", "2"]]);
    expect(parseDelimited("a\tb\n1\t2")).toEqual([["a", "b"], ["1", "2"]]);
  });
});

describe("a fresh database", () => {
  it("loads a domain's demo data on first use instead of showing empty systems", async () => {
    const { q } = await import("@/lib/db");
    const { resetCatalog } = await import("@/lib/engine/catalog");
    await q("DROP SCHEMA IF EXISTS keyline CASCADE");
    resetCatalog();
    const cat = await loadCatalog("sales");
    expect(cat.tables.sort()).toEqual(["accounts", "deals", "quotes", "reps", "stage_history"]);
    const systems = systemsFor(loadPack("sales"), cat, await tableCounts(cat), []);
    expect(systems.find((s) => s.id === "crm")!.summary).toMatch(/^2 tables · [\d,]+ rows/);
    const files = systems.reduce((n, s) => n + s.entries.filter((e) => e.sample).length, 0);
    expect(files).toBeGreaterThan(100);
  }, 120_000);
});
