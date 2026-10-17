/**
 * Vector store embeddings. The stack has no embedding API, so this is a hashed
 * bag of words + bigrams (feature hashing, 256 dims, L2-normalised). It is cheap,
 * deterministic and good enough to find "nearby" fragments by vocabulary.
 */
export const DIMS = 256;

const STOP = new Set("a an the of in on for by to and or is are was were be been it its this that with from at as what which how many much per each do did does".split(" "));

export function terms(text: string): string[] {
  const words = (text.toLowerCase().match(/[a-z0-9]+(?:[-_][a-z0-9]+)*/g) ?? [])
    .filter((w) => !STOP.has(w))
    .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
  const out = [...words];
  for (let i = 0; i + 1 < words.length; i++) out.push(`${words[i]} ${words[i + 1]}`);
  return out;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function embed(text: string): number[] {
  const v = new Array(DIMS).fill(0);
  for (const t of terms(text)) {
    const h = hash(t);
    v[h % DIMS] += (h & 0x80000000 ? -1 : 1) * (t.includes(" ") ? 1.5 : 1);
  }
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => Math.round((x / n) * 1e4) / 1e4);
}

export function cosine(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}
