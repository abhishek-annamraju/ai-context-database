/**
 * Real PDF, Word, Excel and PowerPoint files: small writers (for the demo's sample files)
 * and readers (for previews of those and of what people upload). No third-party parsers.
 */
import { inflateRawSync, inflateSync } from "node:zlib";
import { unzip, zip } from "./zip";

export type Block = { h: number; text: string } | { p: string } | { li: string } | { table: string[][] };

/** Markdown-ish text to blocks: headings, paragraphs, bullets, tables. */
export function mdBlocks(md: string): Block[] {
  const out: Block[] = [];
  const lines = md.split("\n");
  for (let i = 0; i < lines.length; ) {
    const l = lines[i];
    const h = l.match(/^(#{1,4})\s+(.*)/);
    if (!l.trim()) i++;
    else if (h) (out.push({ h: h[1].length, text: plain(h[2]) }), i++);
    else if (l.trim().startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        if (!/^\s*\|?\s*:?-{2,}/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => plain(c.trim())));
        i++;
      }
      out.push({ table: rows });
    } else if (/^\s*([-*]|\d+\.)\s+/.test(l)) (out.push({ li: plain(l.replace(/^\s*([-*]|\d+\.)\s+(\[[ x]\]\s+)?/, "")) }), i++);
    else (out.push({ p: plain(l) }), i++);
  }
  return out;
}
const plain = (s: string) => s.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unesc = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, "&");
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG = "http://schemas.openxmlformats.org/package/2006/relationships";
const rels = (list: [string, string, string][]) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${PKG}">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join("")}</Relationships>`;
const types = (overrides: [string, string][]) =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${overrides.map(([p, t]) => `<Override PartName="${p}" ContentType="application/vnd.openxmlformats-officedocument.${t}"/>`).join("")}</Types>`;

// ------------------------------------------------------------------ Word
export function docx(title: string, blocks: Block[]): Buffer {
  const run = (t: string, rpr = "") => `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
  const para = (b: Block) => {
    if ("h" in b) return `<w:p><w:pPr><w:pStyle w:val="Heading${b.h}"/></w:pPr>${run(b.text, `<w:b/><w:sz w:val="${36 - b.h * 4}"/>`)}</w:p>`;
    if ("li" in b) return `<w:p><w:pPr><w:pStyle w:val="ListBullet"/><w:ind w:left="360"/></w:pPr>${run("• " + b.li)}</w:p>`;
    if ("p" in b) return `<w:p>${run(b.p)}</w:p>`;
    return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((s) => `<w:${s} w:val="single" w:sz="4" w:color="C9D2E3"/>`).join("")}</w:tblBorders></w:tblPr>${b.table.map((r, i) => `<w:tr>${r.map((c) => `<w:tc><w:p>${run(c, i === 0 ? "<w:b/>" : "")}</w:p></w:tc>`).join("")}</w:tr>`).join("")}</w:tbl><w:p/>`;
  };
  const body = [{ h: 1, text: title } as Block, ...blocks.filter((b, i) => !(i === 0 && "h" in b && b.text === title))].map(para).join("");
  return zip({
    "[Content_Types].xml": types([["/word/document.xml", "wordprocessingml.document.main+xml"]]),
    "_rels/.rels": rels([["rId1", "officeDocument", "word/document.xml"]]),
    "word/document.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1200" w:right="1200" w:bottom="1200" w:left="1200"/></w:sectPr></w:body></w:document>`,
  });
}

export function readDocx(buf: Uint8Array): string {
  const xml = unzip(buf).get("word/document.xml")?.toString("utf8");
  if (!xml) throw new Error("not a Word document");
  const text = (frag: string) => unesc([...frag.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>/g)].map((m) => m[1] ?? "\t").join(""));
  const out: string[] = [];
  for (const m of xml.matchAll(/<w:tbl>([\s\S]*?)<\/w:tbl>|<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g)) {
    if (m[1] !== undefined) {
      const rows = [...m[1].matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)].map((r) => [...r[0].matchAll(/<w:tc>([\s\S]*?)<\/w:tc>/g)].map((c) => text(c[1]).replace(/\|/g, "/")));
      if (rows.length) out.push("", `| ${rows[0].join(" | ")} |`, `|${rows[0].map(() => "---").join("|")}|`, ...rows.slice(1).map((r) => `| ${r.join(" | ")} |`), "");
      continue;
    }
    const t = text(m[0]);
    if (!t.trim()) continue;
    const h = m[0].match(/<w:pStyle w:val="(?:Heading(\d)|Title)"/);
    out.push(h ? `${"#".repeat(Math.min(4, +(h[1] ?? 1)))} ${t}` : /ListBullet|<w:numPr>/.test(m[0]) ? `- ${t.replace(/^•\s*/, "")}` : t);
  }
  return out.join("\n");
}

// ------------------------------------------------------------------ Excel
export interface Sheet { name: string; rows: (string | number | null)[][] }
const col = (i: number) => { let s = ""; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };

export function xlsx(sheets: Sheet[]): Buffer {
  const files: Record<string, string> = {
    "[Content_Types].xml": types([["/xl/workbook.xml", "spreadsheetml.sheet.main+xml"], ...sheets.map((_, i) => [`/xl/worksheets/sheet${i + 1}.xml`, "spreadsheetml.worksheet+xml"] as [string, string])]),
    "_rels/.rels": rels([["rId1", "officeDocument", "xl/workbook.xml"]]),
    "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": rels(sheets.map((_, i) => [`rId${i + 1}`, "worksheet", `worksheets/sheet${i + 1}.xml`])),
  };
  sheets.forEach((s, i) => {
    const data = s.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
      const ref = `${col(ci)}${ri + 1}`;
      if (v === null || v === "") return "";
      return typeof v === "number" && Number.isFinite(v) ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t>${esc(String(v))}</t></is></c>`;
    }).join("")}</row>`).join("");
    files[`xl/worksheets/sheet${i + 1}.xml`] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${data}</sheetData></worksheet>`;
  });
  return zip(files);
}

export function readXlsx(buf: Uint8Array): Sheet[] {
  const z = unzip(buf);
  const wb = z.get("xl/workbook.xml")?.toString("utf8");
  if (!wb) throw new Error("not an Excel workbook");
  const shared = [...(z.get("xl/sharedStrings.xml")?.toString("utf8") ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => unesc([...m[1].matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((t) => t[1]).join("")));
  const wbRels = z.get("xl/_rels/workbook.xml.rels")?.toString("utf8") ?? "";
  const target = (rid: string) => wbRels.match(new RegExp(`Id="${rid}"[^>]*Target="([^"]+)"`))?.[1] ?? wbRels.match(new RegExp(`Target="([^"]+)"[^>]*Id="${rid}"`))?.[1];
  return [...wb.matchAll(/<sheet [^>]*name="([^"]*)"[^>]*r:id="([^"]+)"/g)].map(([, name, rid]) => {
    const path = `xl/${(target(rid) ?? "").replace(/^\/?xl\//, "").replace(/^\//, "")}`;
    const xml = z.get(path)?.toString("utf8") ?? "";
    const rows: (string | number | null)[][] = [];
    for (const r of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const row: (string | number | null)[] = [];
      for (const c of r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = c[1].match(/r="([A-Z]+)\d+"/)?.[1] ?? col(row.length);
        const idx = [...ref].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        const t = c[1].match(/t="([^"]+)"/)?.[1];
        const v = c[2]?.match(/<v>([^<]*)<\/v>/)?.[1];
        const val = t === "s" ? shared[Number(v)] ?? "" : t === "inlineStr" ? unesc([...(c[2] ?? "").matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => m[1]).join("")) : t === "str" || t === "b" ? v ?? "" : v !== undefined ? Number(v) : null;
        while (row.length < idx) row.push(null);
        row[idx] = val;
      }
      rows.push(row);
    }
    return { name: unesc(name), rows };
  });
}

// ------------------------------------------------------------------ PowerPoint
export interface Slide { title: string; bullets: string[] }
const NS = `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`;
const emptyTree = `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>`;
const THEME = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Context"><a:themeElements><a:clrScheme name="Context"><a:dk1><a:srgbClr val="171A35"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="4338CA"/></a:dk2><a:lt2><a:srgbClr val="F8FAFF"/></a:lt2><a:accent1><a:srgbClr val="4F46E5"/></a:accent1><a:accent2><a:srgbClr val="6D4AFF"/></a:accent2><a:accent3><a:srgbClr val="22B8E6"/></a:accent3><a:accent4><a:srgbClr val="0F9B78"/></a:accent4><a:accent5><a:srgbClr val="D97F00"/></a:accent5><a:accent6><a:srgbClr val="E0457A"/></a:accent6><a:hlink><a:srgbClr val="4F46E5"/></a:hlink><a:folHlink><a:srgbClr val="6D4AFF"/></a:folHlink></a:clrScheme><a:fontScheme name="Context"><a:majorFont><a:latin typeface="Georgia"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Context"><a:fillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${'<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>'.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${"<a:effectStyle><a:effectLst/></a:effectStyle>".repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;

export function pptx(slides: Slide[]): Buffer {
  const box = (id: number, name: string, x: number, y: number, w: number, h: number, paras: string) =>
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr wrap="square"/><a:lstStyle/>${paras}</p:txBody></p:sp>`;
  const files: Record<string, string> = {
    "[Content_Types].xml": types([
      ["/ppt/presentation.xml", "presentationml.presentation.main+xml"], ["/ppt/slideMasters/slideMaster1.xml", "presentationml.slideMaster+xml"],
      ["/ppt/slideLayouts/slideLayout1.xml", "presentationml.slideLayout+xml"], ["/ppt/theme/theme1.xml", "theme+xml"],
      ...slides.map((_, i) => [`/ppt/slides/slide${i + 1}.xml`, "presentationml.slide+xml"] as [string, string]),
    ]),
    "_rels/.rels": rels([["rId1", "officeDocument", "ppt/presentation.xml"]]),
    "ppt/presentation.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join("")}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
    "ppt/_rels/presentation.xml.rels": rels([["rId1", "slideMaster", "slideMasters/slideMaster1.xml"], ["rId2", "theme", "theme/theme1.xml"], ...slides.map((_, i) => [`rId${i + 3}`, "slide", `slides/slide${i + 1}.xml`] as [string, string, string])]),
    "ppt/slideMasters/slideMaster1.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster ${NS}><p:cSld><p:spTree>${emptyTree}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`,
    "ppt/slideMasters/_rels/slideMaster1.xml.rels": rels([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", "theme", "../theme/theme1.xml"]]),
    "ppt/slideLayouts/slideLayout1.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout ${NS} type="blank"><p:cSld name="Blank"><p:spTree>${emptyTree}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels": rels([["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"]]),
    "ppt/theme/theme1.xml": THEME,
  };
  slides.forEach((s, i) => {
    const title = `<a:p><a:r><a:rPr lang="en-US" sz="3600" b="1"><a:solidFill><a:schemeClr val="tx2"/></a:solidFill></a:rPr><a:t>${esc(s.title)}</a:t></a:r></a:p>`;
    const body = s.bullets.map((b) => `<a:p><a:pPr marL="342900" indent="-342900"><a:buChar char="•"/></a:pPr><a:r><a:rPr lang="en-US" sz="2000"/><a:t>${esc(b)}</a:t></a:r></a:p>`).join("") || "<a:p/>";
    files[`ppt/slides/slide${i + 1}.xml`] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld ${NS}><p:cSld><p:spTree>${emptyTree}${box(2, "Title", 609600, 457200, 10972800, 1143000, title)}${box(3, "Body", 609600, 1828800, 10972800, 4572000, body)}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
    files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = rels([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"]]);
  });
  return zip(files);
}

export function readPptx(buf: Uint8Array): string {
  const z = unzip(buf);
  const names = [...z.keys()].filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  if (!names.length) throw new Error("not a PowerPoint deck");
  return names.map((n, i) => {
    const xml = z.get(n)!.toString("utf8");
    const paras = [...xml.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)].map((p) => unesc([...p[1].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((t) => t[1]).join(""))).filter((t) => t.trim());
    return `## Slide ${i + 1}: ${paras[0] ?? ""}\n${paras.slice(1).map((p) => `- ${p}`).join("\n")}`;
  }).join("\n\n");
}

// ------------------------------------------------------------------ PDF
const pdfStr = (s: string) => `(${s.replace(/[^\x20-\x7e]/g, (c) => ({ "—": "-", "–": "-", "→": "->", "·": "-", "•": "-", "’": "'", "‘": "'", "“": '"', "”": '"', "½": "1/2", "¼": "1/4", "⅜": "3/8", "⅝": "5/8" })[c] ?? "?").replace(/([\\()])/g, "\\$1")})`;
const wrap = (s: string, n: number) => {
  const out: string[] = [];
  let line = "";
  for (const w of s.split(/\s+/)) {
    if ((line + " " + w).trim().length > n) (out.push(line), (line = w));
    else line = (line + " " + w).trim();
  }
  return [...out, line].filter((l, i, a) => l || a.length === 1);
};

/** A text PDF (Letter, Helvetica): headings, paragraphs, bullets, tables in a fixed-width font. */
export function pdf(title: string, blocks: Block[]): Buffer {
  type Line = { font: "F1" | "F2" | "F3"; size: number; text: string; gap: number };
  const lines: Line[] = [{ font: "F2", size: 18, text: title, gap: 26 }];
  for (const b of blocks) {
    if ("h" in b) { if (b.text !== title) lines.push({ font: "F2", size: b.h <= 2 ? 13 : 11, text: b.text, gap: 22 }); }
    else if ("p" in b) wrap(b.p, 95).forEach((t, i) => lines.push({ font: "F1", size: 10, text: t, gap: i ? 13 : 16 }));
    else if ("li" in b) wrap(b.li, 90).forEach((t, i) => lines.push({ font: "F1", size: 10, text: (i ? "   " : " -  ") + t, gap: 13 }));
    else {
      const widths = b.table[0]?.map((_, c) => Math.min(28, Math.max(...b.table.map((r) => (r[c] ?? "").length)))) ?? [];
      b.table.forEach((r, i) => lines.push({ font: "F3", size: 8, text: r.map((c, j) => (c ?? "").slice(0, widths[j]).padEnd(widths[j])).join("  ").slice(0, 118), gap: i ? 11 : 16 }));
    }
  }
  const pages: Line[][] = [[]];
  let y = 742;
  for (const l of lines) {
    if (y - l.gap < 60) (pages.push([]), (y = 742));
    y -= pages.at(-1)!.length ? l.gap : 0;
    pages.at(-1)!.push({ ...l, gap: y });
  }
  const objs: string[] = [];
  const add = (s: string) => objs.push(s);
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(""); // pages, filled below
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>");
  const kids: number[] = [];
  pages.forEach((pg, pi) => {
    const content = `BT\n${pg.map((l) => `/${l.font} ${l.size} Tf 1 0 0 1 50 ${l.gap} Tm ${pdfStr(l.text)} Tj`).join("\n")}\n/F1 8 Tf 1 0 0 1 50 36 Tm ${pdfStr(`${title} - page ${pi + 1} of ${pages.length}`)} Tj\nET`;
    add(`<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`);
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${objs.length} 0 R >>`);
    kids.push(objs.length);
  });
  objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;
  add(`<< /Title ${pdfStr(title)} /Producer (AI Context Database demo) >>`);
  let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(Buffer.byteLength(out, "latin1")); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${objs.length} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

/** Text from a PDF: content streams (plain or Flate), fonts mapped through their ToUnicode
 * tables, compressed object streams. Good for text PDFs from Word, browsers and the like;
 * scans have no text layer. */
export function readPdf(buf: Uint8Array): { text: string; pages: number } {
  const b = Buffer.from(buf);
  if (b.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error("not a PDF");
  const s = b.toString("latin1");
  const inflate = (d: Buffer) => { try { return inflateSync(d); } catch { try { return inflateRawSync(d.subarray(2)); } catch { return null; } } };

  // Every object: its dictionary text and its (decoded) stream.
  const objs = new Map<number, { dict: string; data: Buffer | null }>();
  for (const m of s.matchAll(/(\d+)\s+\d+\s+obj\b([\s\S]*?)endobj/g)) {
    const body = m[2];
    const si = body.search(/stream\r?\n/);
    if (si < 0) { objs.set(+m[1], { dict: body, data: null }); continue; }
    const dict = body.slice(0, si);
    const start = m.index! + m[0].indexOf(body) + si + body.slice(si).match(/stream\r?\n/)![0].length;
    const end = s.indexOf("endstream", start);
    let data: Buffer | null = b.subarray(start, end < 0 ? start : end);
    if (/\/FlateDecode/.test(dict)) data = inflate(data);
    else if (/\/Filter/.test(dict)) data = null;
    objs.set(+m[1], { dict, data });
  }
  // Objects packed inside object streams.
  for (const o of [...objs.values()]) {
    if (!/\/Type\s*\/ObjStm/.test(o.dict) || !o.data) continue;
    const first = Number(o.dict.match(/\/First\s+(\d+)/)?.[1] ?? 0);
    const txt = o.data.toString("latin1");
    const head = txt.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i < head.length; i += 2) {
      const from = first + head[i + 1], to = i + 3 < head.length ? first + head[i + 3] : txt.length;
      if (!objs.has(head[i])) objs.set(head[i], { dict: txt.slice(from, to), data: null });
    }
  }
  const ref = (r: string | undefined) => (r ? objs.get(Number(r)) : undefined);

  // Font name (/F1) -> code -> text, from each font's ToUnicode CMap.
  const cmaps = new Map<string, { map: Map<string, string>; width: number }>();
  const parseCmap = (t: string) => {
    const map = new Map<string, string>();
    const uni = (h: string) => Buffer.from(h, "hex").swap16().toString("utf16le");
    let width = 1;
    for (const blk of t.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const m of blk[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) { map.set(m[1].toLowerCase(), uni(m[2].length % 4 ? m[2].padStart(4, "0") : m[2])); width = Math.max(width, m[1].length / 2); }
    for (const blk of t.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) for (const m of blk[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<([0-9a-fA-F]+)>|\[([^\]]*)\])/g)) {
      const lo = parseInt(m[1], 16), hi = parseInt(m[2], 16), w = m[1].length;
      width = Math.max(width, w / 2);
      const list = m[5] ? [...m[5].matchAll(/<([0-9a-fA-F]+)>/g)].map((x) => x[1]) : null;
      for (let c = lo; c <= Math.min(hi, lo + 5000); c++) {
        const key = c.toString(16).padStart(w, "0");
        if (list) { if (list[c - lo]) map.set(key, uni(list[c - lo])); }
        else { const base = parseInt(m[4], 16) + (c - lo); map.set(key, String.fromCodePoint(base)); }
      }
    }
    return { map, width };
  };
  for (const o of objs.values()) {
    for (const fd of o.dict.matchAll(/\/Font\s*(<<[\s\S]*?>>|(\d+)\s+\d+\s+R)/g)) {
      const fonts = fd[2] ? ref(fd[2])?.dict ?? "" : fd[1];
      for (const f of fonts.matchAll(/\/([\w.+-]+)\s+(\d+)\s+\d+\s+R/g)) {
        const tu = ref(f[2])?.dict.match(/\/ToUnicode\s+(\d+)\s+\d+\s+R/)?.[1];
        const data = ref(tu)?.data;
        if (data && !cmaps.has(f[1])) cmaps.set(f[1], parseCmap(data.toString("latin1")));
      }
    }
  }

  const pages = [...objs.values()].filter((o) => /\/Type\s*\/Page(?![s\w])/.test(o.dict)).length;
  const out: string[] = [];
  for (const o of objs.values()) {
    if (!o.data || /\/Subtype\s*\/(Image|XML)|\/Type\s*\/(XObject|XRef|ObjStm|Metadata)|\/Length1|CMapName/.test(o.dict)) continue;
    const ops = o.data.toString("latin1");
    if (!/(Tj|TJ)/.test(ops)) continue;
    let font: { map: Map<string, string>; width: number } | undefined;
    let line = "";
    const flush = () => { if (line.trim()) out.push(line.replace(/\s+/g, " ").trim()); line = ""; };
    const bytesOf = (t: string) => t.startsWith("<") ? Buffer.from(t.slice(1, -1).replace(/\s/g, ""), "hex")
      : Buffer.from(t.slice(1, -1).replace(/\\(\r?\n|[nrtbf()\\]|\d{1,3})/g, (_, e) => (/^\r?\n$/.test(e) ? "" : ({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", "(": "(", ")": ")", "\\": "\\" } as Record<string, string>)[e] ?? String.fromCharCode(parseInt(e, 8) & 255))), "latin1");
    const decode = (t: string) => {
      const bytes = bytesOf(t);
      if (!font) return bytes.toString("latin1");
      let r = "";
      for (let i = 0; i < bytes.length; i += font.width) r += font.map.get(bytes.subarray(i, i + font.width).toString("hex")) ?? "";
      return r;
    };
    for (const t of ops.matchAll(/\/([\w.+-]+)\s+[\d.]+\s+Tf|\[((?:\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]*>|[^\]])*)\]\s*TJ|(\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]*>)\s*(Tj|'|")|(T\*|ET|Td|TD|Tm)(?![A-Za-z])/g)) {
      if (t[1] !== undefined) font = cmaps.get(t[1]);
      else if (t[2] !== undefined) line += [...t[2].matchAll(/\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]*>|-?\d+(\.\d+)?/g)].map((x) => (/^-?\d/.test(x[0]) ? (Number(x[0]) < -200 ? " " : "") : decode(x[0]))).join("");
      else if (t[3] !== undefined) { if (t[4] !== "Tj") flush(); line += decode(t[3]); }
      else if (t[5] === "Td" || t[5] === "TD") line += " ";
      else flush();
    }
    flush();
  }
  // Lines that only moved along (Td within a line) were joined with a space; tidy doubled spaces.
  return { text: out.join("\n").replace(/[ \t]+\n/g, "\n"), pages };
}
