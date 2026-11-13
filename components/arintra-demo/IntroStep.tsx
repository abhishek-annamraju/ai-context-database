"use client";
/**
 * Before Step 1: the whole idea in one picture. The same AI coder on the same note, once with only a
 * code book and once with the hospital's context layer in front of it, and the seven steps that build
 * that layer. The codes shown are the ones Step 5 works out.
 */
import { cx, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import type { Code } from "@/lib/demos/arintra/coder";
import type { Model } from "@/lib/demos/arintra/model";
import { STEP_SCENES, type ASceneId } from "@/lib/demos/arintra/script";
import { Head, SCREEN } from "./Parts";

const HOW: [number, string, string][] = [
  [1, "🔌", "Connect 5 sources"], [2, "🛡️", "Remove patient identity"], [3, "🧠", "Learn rules, human approves"],
  [4, "🔄", "Keep rules current"], [5, "🩺", "Code with evidence"], [6, "🚦", "Gate by confidence"], [7, "🔁", "Learn from feedback"],
];

const Arrow = () => <span aria-hidden className="grid shrink-0 place-items-center text-sm leading-none text-ink-soft sm:text-2xl"><span className="sm:hidden">↓</span><span className="hidden sm:inline">→</span></span>;

function Box({ icon, title, sub, tone = "plain", children }: { icon: string; title: string; sub?: string; tone?: "plain" | "bad" | "good" | "brand"; children?: React.ReactNode }) {
  const t = { plain: "border-paper-line bg-white", bad: "border-bad/40 bg-bad-soft/50", good: "border-ok/40 bg-ok-soft/50", brand: "border-brand/40 bg-brand-soft" }[tone];
  return (
    <div className={cx("min-w-0 flex-1 rounded-2xl border-2 p-2 text-center", t)}>
      <div aria-hidden className="text-xl">{icon}</div>
      <p className="text-sm font-semibold leading-tight text-ink">{title}</p>
      {sub && <p className={cx("mt-0.5 hidden text-[11px] leading-snug sm:block", tone === "plain" ? "text-ink-soft" : "text-ink")}>{sub}</p>}
      {children}
    </div>
  );
}

const codeChip = (c: Code, good: boolean) => (
  <li key={c.id} className={cx("flex items-center gap-1 rounded-md px-1.5 py-0.5 text-left text-[11px]", good ? "bg-white text-ink" : "bg-white text-ink")}>
    <span aria-hidden className={good ? "text-tint-teal-ink" : "text-bad"}>{good ? "✓" : c.flag?.level === "risk" ? "⚠" : "△"}</span>
    <code className="font-mono font-bold">{c.code}</code><span className="sr-only">{good ? ": supported" : c.flag?.level === "risk" ? ": denial risk" : ": detail missing"}</span>
  </li>
);

export function IntroStep({ scene, m, onStep }: { scene: ASceneId; m: Model; onStep: (n: number) => void }) {
  const at = useSceneTime(STEP_SCENES[0], scene);
  const a = at("i-without"), b = at("i-with"), c = at("i-how");
  const risks = m.generic.filter((x) => x.flag?.level === "risk");
  const lane = "flex flex-col items-stretch gap-1 sm:flex-row sm:gap-2";
  return (
    <div className={SCREEN}>
      <Head n={0} sub="Same AI coder, same signed note for Ravi's visit. The only difference is what it knows about this hospital and this payer." />

      <section data-cue="lane-without" aria-label="AI coder without context" className="shrink-0 rounded-2xl border border-paper-line bg-white p-2 shadow-card" style={reveal(a === -Infinity ? Infinity : a, 0)}>
        <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-bad">❌ Without context</h3>
        <div className={lane}>
          <div className="hidden min-w-0 flex-1 sm:flex"><Box icon="📝" title="Signed note" sub="Ravi's visit" /></div>
          <span className="hidden sm:contents"><Arrow /></span>
          <Box icon="🤖" title="AI coder" sub="Note plus a general code book. No hospital or payer rules." />
          <Arrow />
          <div className="min-w-0 flex-[1.3]" style={reveal(a, ACT)}>
            <Box icon="🧾" title="Codes" tone="bad">
              <ul className="mt-1 flex flex-wrap justify-center gap-1">{m.generic.map((x) => codeChip(x, false))}</ul>
            </Box>
          </div>
          <Arrow />
          <div className="min-w-0 flex-1" style={reveal(a, ACT + 500)}>
            <Box icon="⛔" title={`${risks.length} denial risks`} sub="-25 added unchecked, no LT or RT, unspecified diagnoses, heart failure type guessed" tone="bad" />
          </div>
        </div>
      </section>

      <section data-cue="lane-with" aria-label="AI coder with context" className="shrink-0 rounded-2xl border border-brand/40 bg-white p-2 shadow-card" style={reveal(b === -Infinity ? -Infinity : Infinity, 0)}>
        <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-tint-teal-ink">✅ With context</h3>
        <div className={lane}>
          <div className="hidden min-w-0 flex-1 sm:flex"><Box icon="📝" title="Signed note" sub="Ravi's visit" /></div>
          <span className="hidden sm:contents"><Arrow /></span>
          <div className="min-w-0 flex-[1.6]" style={reveal(b, 200)}>
            <Box icon="🧠" title="Context layer" sub="Built from the hospital's and payer's own records" tone="brand">
              <ul className="mt-1 flex flex-wrap justify-center gap-1 text-[11px] text-ink">
                {["🏥 EHR", "🧑‍💻 Coder log", "🧾 Denials", "📜 Payer", "🏛️ CMS"].map((x) => <li key={x} className="rounded-md bg-white px-1.5 py-0.5">{x}</li>)}
              </ul>
              <p className="mt-1 text-[11px] text-ink">🛡️ identity removed · ✅ approved rules · 📅 versioned · 🔁 keeps learning</p>
            </Box>
          </div>
          <Arrow />
          <Box icon="🤖" title="Same AI coder" sub="Uses the rules in force on the date of service" />
          <Arrow />
          <div className="min-w-0 flex-[1.3]" style={reveal(b, ACT)}>
            <Box icon="🧾" title="Codes with evidence" tone="good">
              <ul className="mt-1 flex flex-wrap justify-center gap-1">{m.context.map((x) => codeChip(x, true))}</ul>
              <p className="mt-1 text-[11px] text-ink">🔍 audit trail per code · 🚦 confidence gate · ❓ asks the doctor instead of guessing</p>
            </Box>
          </div>
        </div>
      </section>

      <section data-cue="how" aria-label="How it's done" className="shrink-0 rounded-2xl border border-paper-line bg-white p-2 shadow-card" style={reveal(c === -Infinity ? -Infinity : Infinity, 0)}>
        <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-ink-soft">How it&apos;s done</h3>
        <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
          {HOW.map(([n, icon, text], k) => (
            <li key={n} style={reveal(c, k * 150)}>
              <button type="button" onClick={() => onStep(n)} className="flex h-full w-full items-center gap-1.5 rounded-xl border border-paper-line bg-paper px-2 py-1.5 text-left text-xs text-ink hover:border-brand/40 hover:bg-brand-soft">
                <span aria-hidden className="text-base">{icon}</span>
                <span className="min-w-0"><span className="block text-[10px] font-bold text-glow">Step {n}</span>{text}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
