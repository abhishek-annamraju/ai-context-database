/** One preview for any file, by its name: tables, text, Markdown, Office and PDF contents, images. */
import { readDocx, readPdf, readPptx, readXlsx } from "./office";

export interface FilePreview {
  columns?: string[];
  rows?: unknown[][];
  rowCount?: number;
  text?: string;
  /** Text that reads best formatted (Word, PowerPoint, .md). */
  markdown?: boolean;
  sheets?: { name: string; columns: string[]; rows: unknown[][]; rowCount: number }[];
  image?: boolean;
  /** What the file is, in words: "PDF · 3 pages", "Excel workbook · 2 sheets". */
  format?: string;
  note?: string;
}

export const MIME: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  csv: "text/csv", tsv: "text/tab-separated-values", md: "text/markdown", txt: "text/plain", json: "application/json",
  yml: "application/yaml", yaml: "application/yaml", sql: "application/sql", las: "text/plain", xml: "application/xml",
};
export const extOf = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
export const mimeOf = (name: string) => MIME[extOf(name)] ?? "application/octet-stream";
/** Kept as bytes so they can be previewed and downloaded. */
export const isBinaryPreviewable = (name: string) => ["pdf", "docx", "xlsx", "pptx", "png", "jpg", "jpeg", "gif", "webp"].includes(extOf(name));

export function parseDelimited(text: string, sep = text.split("\n")[0].includes("\t") ? "\t" : ","): string[][] {
  const out: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) row.push(cell), (cell = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell), out.push(row), (row = []), (cell = "");
    } else cell += c;
  }
  if (cell || row.length) row.push(cell), out.push(row);
  return out.filter((r) => r.some((x) => x.trim()));
}

export function previewText(name: string, text: string, mime = ""): FilePreview {
  if (/\.(csv|tsv)$/i.test(name) || /csv|tab-separated/.test(mime)) {
    const [head, ...body] = parseDelimited(text);
    if (head) return { columns: head, rows: body.slice(0, 50), rowCount: body.length, format: "Delimited text" };
  }
  return { text, markdown: /\.(md|markdown)$/i.test(name) };
}

export function previewBytes(name: string, bytes: Uint8Array): FilePreview {
  const ext = extOf(name);
  try {
    if (ext === "pdf") {
      const { text, pages } = readPdf(bytes);
      return text.trim() ? { text, format: `PDF · ${pages} ${pages === 1 ? "page" : "pages"}` } : { format: `PDF · ${pages} pages`, note: "This PDF has no text layer (a scan, probably), so there's nothing to show as text. Download it to view." };
    }
    if (ext === "docx") return { text: readDocx(bytes), markdown: true, format: "Word document" };
    if (ext === "pptx") {
      const text = readPptx(bytes);
      const n = (text.match(/^## Slide/gm) ?? []).length;
      return { text, markdown: true, format: `PowerPoint deck · ${n} ${n === 1 ? "slide" : "slides"}` };
    }
    if (ext === "xlsx") {
      const sheets = readXlsx(bytes).map((s) => {
        const [head = [], ...body] = s.rows;
        return { name: s.name, columns: head.map((h, i) => (h === null || h === "" ? `Column ${i + 1}` : String(h))), rows: body.slice(0, 50), rowCount: body.length };
      });
      return { sheets, format: `Excel workbook · ${sheets.length} ${sheets.length === 1 ? "sheet" : "sheets"}` };
    }
    if (["png", "jpg", "jpeg", "gif", "webp"].includes(ext)) return { image: true, format: `${ext.toUpperCase()} image` };
  } catch (e) {
    return { note: `Couldn't read this ${ext.toUpperCase()} file: ${(e as Error).message}. Download it to open it.` };
  }
  return { note: "This file type can't be previewed here. It's stored with its name and size." };
}
