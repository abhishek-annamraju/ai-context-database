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
    it("include PDF, Word, Excel, PowerPoint and image files", () => {
      const exts = new Set(systems.flatMap((s) => s.entries).map((e) => e.name.toLowerCase().match(/\.([a-z]+)$/)?.[1]));
      for (const x of ["pdf", "docx", "xlsx", "pptx", "png", "csv", "md"]) expect(exts.has(x), x).toBe(true);
      expect(systems.reduce((n, s) => n + s.entries.length, 0)).toBeGreaterThan(250);
    });
    it("leave no system empty: every one has several things to open, and every sample file reads", async () => {
      for (const s of systems) expect(s.entries.length, s.id).toBeGreaterThanOrEqual(2);
      const uid = await newUser("member");
      if (domain !== "drilling") await S.saveProfile(uid, { ...(await import("@/lib/engine/intent")).initIntent(pack, []), stage: "summary" });
      for (const e of systems.flatMap((s) => s.entries).filter((e) => e.sample)) {
        const p = (await S.sourcePreview(uid, e.uri)) as { text?: string; rows?: unknown[][]; sheets?: { rows: unknown[][] }[]; image?: boolean; note?: string };
        expect(p.note, e.uri).toBeUndefined();
        expect(p.text?.length || p.rows?.length || p.sheets?.[0]?.rows.length || (p.image ? 1 : 0), e.uri).toBeGreaterThan(0);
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
    const bin = await S.uploadFile(uid, "plan.dwg", "application/octet-stream", new Uint8Array([0x41, 0x43, 0x31, 0x30, 0xff, 0xfe]));
    expect([csv.previewable, md.previewable, bin.previewable]).toEqual([true, true, false]);

    const p = (await S.sourcePreview(uid, csv.uri)) as { columns: string[]; rows: string[][]; rowCount: number };
    expect(p.columns).toEqual(["rig", "note"]);
    expect(p.rows).toEqual([["R-01", "stuck, then freed"], ["R-02", 'said "ok"']]);
    expect(((await S.sourcePreview(uid, md.uri)) as { text: string }).text).toContain("Kick at 9,800 ft.");
    expect(((await S.sourcePreview(uid, bin.uri)) as { note: string }).note).toMatch(/can't be previewed/);

    const files = (await S.sourcesView(uid)).systems.find((s) => s.id === "files")!;
    expect(files.entries.filter((e) => !e.sample).map((e) => e.name).sort()).toEqual(["notes.md", "plan.dwg", "rigs.csv"]);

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

describe("Office and PDF files", async () => {
  const O = await import("@/lib/files/office");
  const { previewBytes } = await import("@/lib/files/preview");
  const blocks = O.mdBlocks("# Memo\n\nCost per foot **excludes** mobilisation (Finance).\n\n- one\n\n| rig | npt |\n|---|---|\n| R-07 | 14.5 |");
  it("Word, Excel, PowerPoint and PDF round-trip through the readers", () => {
    expect(O.readDocx(O.docx("Memo", blocks))).toContain("| R-07 | 14.5 |");
    expect(O.readXlsx(O.xlsx([{ name: "NPT", rows: [["rig", "hours"], ["R-07", 14.5]] }]))).toEqual([{ name: "NPT", rows: [["rig", "hours"], ["R-07", 14.5]] }]);
    expect(O.readPptx(O.pptx([{ title: "Q3", bullets: ["Bookings up"] }]))).toBe("## Slide 1: Q3\n- Bookings up");
    const pdf = O.readPdf(O.pdf("Memo", blocks));
    expect(pdf.pages).toBe(1);
    expect(pdf.text).toContain("Cost per foot excludes mobilisation (Finance).");
  });
  it("reads Flate-compressed PDFs and shared-string workbooks like real tools write them", async () => {
    const { deflateSync } = await import("node:zlib");
    const content = "BT /F1 12 Tf 72 700 Td (Hello from a compressed stream) Tj T* [(Kern) -300 (ed)] TJ ET";
    const z = deflateSync(Buffer.from(content, "latin1"));
    const doc = Buffer.concat([Buffer.from("%PDF-1.7\n1 0 obj\n<< /Type /Page >>\nendobj\n2 0 obj\n<< /Length " + z.length + " /Filter /FlateDecode >>\nstream\n", "latin1"), z, Buffer.from("\nendstream\nendobj\n%%EOF", "latin1")]);
    expect(O.readPdf(doc).text.split("\n")).toEqual(["Hello from a compressed stream", "Kern ed"]);
    const { zip } = await import("@/lib/files/zip");
    const wb = zip({
      "xl/workbook.xml": '<workbook xmlns:r="r"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>',
      "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId1" Target="/xl/worksheets/sheet1.xml"/></Relationships>',
      "xl/sharedStrings.xml": "<sst><si><t>rig</t></si><si><r><t>R-</t></r><r><t>07</t></r></si></sst>",
      "xl/worksheets/sheet1.xml": '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1"><v>3</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c></row></sheetData></worksheet>',
    });
    expect(O.readXlsx(wb)[0].rows).toEqual([["rig", null, 3], ["R-07"]]);
  });
  it("previews say what they are, and broken files don't throw", () => {
    expect(previewBytes("deck.pptx", O.pptx([{ title: "A", bullets: [] }, { title: "B", bullets: [] }])).format).toBe("PowerPoint deck · 2 slides");
    expect(previewBytes("broken.docx", new Uint8Array([1, 2, 3])).note).toMatch(/Couldn't read this DOCX/);
    expect(previewBytes("x.png", new Uint8Array([137, 80])).image).toBe(true);
  });
  it("uploaded Office files and PDFs are kept, previewed and downloadable; HTML is never served as HTML", async () => {
    const uid = await newUser("member");
    const up = await S.uploadFile(uid, "budget.xlsx", "application/octet-stream", O.xlsx([{ name: "AFE", rows: [["well", "usd"], ["W-001", 5]] }]));
    expect(up.previewable).toBe(true);
    const p = (await S.sourcePreview(uid, up.uri)) as { sheets: { name: string; rows: unknown[][] }[] };
    expect(p.sheets[0]).toMatchObject({ name: "AFE", rows: [["W-001", 5]] });
    const raw = await S.sourceRaw(uid, up.uri);
    expect(raw.mime).toContain("spreadsheetml");
    expect(O.readXlsx(raw.bytes)[0].name).toBe("AFE");
    const html = await S.uploadFile(uid, "x.html", "text/html", new TextEncoder().encode("<script>alert(1)</script>"));
    expect((await S.sourceRaw(uid, html.uri)).mime).toBe("application/octet-stream");
    const other = await newUser("member");
    await expect(S.sourceRaw(other, up.uri)).rejects.toThrow(/unknown file/);
    await expect(S.sourceRaw(uid, "source://../../domain_pack.yaml")).rejects.toThrow(/unknown file/);
    expect((await S.sourceRaw(uid, "source://files/Charts/NPT hours by rig.png")).mime).toBe("image/png");
  });
});
