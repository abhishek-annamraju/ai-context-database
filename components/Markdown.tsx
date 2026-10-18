/**
 * A small Markdown reader for source files: headings, paragraphs, lists, tables, bold,
 * inline code and checkboxes. Builds React elements (no HTML injection).
 */
import type { ReactNode } from "react";

function inline(text: string, key = 0): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    const t = m[0];
    out.push(t.startsWith("**") ? <strong key={`${key}-${m.index}`}>{t.slice(2, -2)}</strong> : <code key={`${key}-${m.index}`} className="rounded bg-paper px-1 text-[0.9em]">{t.slice(1, -1)}</code>);
    last = m.index! + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

export function Markdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const blocks: ReactNode[] = [];
  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const h = line.match(/^(#{1,4})\s+(.*)/);
    if (h) {
      const size = ["text-xl", "text-lg", "text-base", "text-sm"][h[1].length - 1];
      blocks.push(<p key={i} role="heading" aria-level={h[1].length + 2} className={`mt-4 font-semibold text-ink first:mt-0 ${size}`}>{inline(h[2], i)}</p>);
      i++;
    } else if (line.trim().startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        if (!/^\s*\|?\s*:?-{2,}/.test(lines[i])) rows.push(cells(lines[i]));
        i++;
      }
      const [head, ...body] = rows;
      const blank = head.every((c) => !c);
      blocks.push(
        <div key={i} className="my-3 overflow-x-auto rounded-lg border border-paper-line">
          <table className="w-full text-left text-sm">
            {!blank && <thead className="bg-paper text-xs uppercase tracking-wide text-ink-soft"><tr>{head.map((c, j) => <th key={j} className="px-3 py-1.5 font-medium">{inline(c, j)}</th>)}</tr></thead>}
            <tbody>{body.map((r, j) => <tr key={j} className="border-t border-paper-line">{r.map((c, k) => <td key={k} className="px-3 py-1.5 align-top">{inline(c, k)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
    } else if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, ""));
      const List = ordered ? "ol" : "ul";
      blocks.push(
        <List key={i} className={`my-2 space-y-1 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}>
          {items.map((it, j) => {
            const box = it.match(/^\[( |x)\]\s+(.*)/);
            return <li key={j}>{box ? <><input type="checkbox" checked={box[1] === "x"} readOnly aria-label={box[2]} className="mr-1.5 align-middle accent-brand" />{inline(box[2], j)}</> : inline(it, j)}</li>;
          })}
        </List>,
      );
    } else {
      const para: string[] = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*\||\s*([-*]|\d+\.)\s)/.test(lines[i])) para.push(lines[i++]);
      blocks.push(<p key={i} className="my-2">{inline(para.join(" "), i)}</p>);
    }
  }
  return <div className="text-sm leading-relaxed text-ink">{blocks}</div>;
}
