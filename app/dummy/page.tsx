import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AI needs context · AI Context Database",
  description: "A one-page poster: why AI needs context, not just content.",
  robots: { index: false },
};

/**
 * /dummy: a one-page poster about AI context, sized 1080 x 1350 (a portrait social post), made to
 * be saved as an image. Public, no data. The numbers come from /revenue-gtm-demo, on fictional data.
 */
const COMPARE: [string, string][] = [
  ["Finds words that match", "Knows what the words mean here"],
  ["Treats every source the same", "Knows each source's owner, date and trust"],
  ["Guesses when it isn't sure", "Says “I don't know” and names who does"],
  ["Forgets every correction", "Turns approved corrections into rules"],
];
const LAYERS: [string, string, string][] = [
  ["📖", "Meaning", "Terms, definitions, and who approved them"],
  ["🔌", "Sources", "Owner, freshness and trust for each one"],
  ["📏", "Rules", "Policies and playbooks, written down"],
  ["📎", "Evidence", "Every answer cites the exact words"],
  ["🧠", "Memory", "Corrections that carry forward"],
];

export default function Poster() {
  return (
    <main className="flex min-h-screen items-start justify-center overflow-auto bg-paper-peri p-6">
      <article aria-label="AI needs context, not just content" className="relative flex h-[1350px] w-[1080px] shrink-0 flex-col overflow-hidden rounded-[32px] bg-white p-16 shadow-lift">
        <div aria-hidden className="absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-gradient-to-br from-brand/25 to-tint-violet-solid/10 blur-3xl" />
        <div aria-hidden className="absolute -bottom-48 -left-40 h-[520px] w-[520px] rounded-full bg-gradient-to-tr from-tint-cyan-solid/20 to-transparent blur-3xl" />

        <p className="relative text-xl font-bold uppercase tracking-[0.25em] text-glow">AI context</p>
        <h1 className="relative mt-4 font-serif text-[80px] font-semibold leading-[1.02] text-ink">AI needs <span className="text-brand">context</span>,<br />not just content.</h1>
        <p className="relative mt-5 max-w-[880px] text-[26px] leading-snug text-ink-soft">Same model, same question. The answer changes with what the AI knows about your business.</p>

        <section className="relative mt-8 grid shrink-0 grid-cols-[0.85fr_1.15fr] overflow-hidden rounded-3xl border border-paper-line text-[21px]">
          <h2 className="bg-paper px-7 py-4 text-lg font-bold uppercase tracking-widest text-ink-soft">Search-only AI</h2>
          <h2 className="bg-brand px-7 py-4 text-lg font-bold uppercase tracking-widest text-white">Context-first AI</h2>
          {COMPARE.map(([a, b]) => (
            <div key={a} className="contents">
              <p className="border-t border-paper-line bg-paper/60 px-6 py-3 text-ink-soft"><span aria-hidden className="mr-2 text-bad">✕</span>{a}</p>
              <p className="border-t border-brand/15 bg-brand-soft px-6 py-3 font-semibold text-ink"><span aria-hidden className="mr-2 text-ok">✓</span>{b}</p>
            </div>
          ))}
        </section>

        <section className="relative mt-8 shrink-0">
          <h2 className="text-lg font-bold uppercase tracking-widest text-ink-soft">Five layers of context</h2>
          <ol className="mt-4 grid grid-cols-5 gap-3">
            {LAYERS.map(([icon, name, what], k) => (
              <li key={name} className="flex flex-col rounded-2xl border border-paper-line bg-white p-4 shadow-card">
                <span aria-hidden className="text-4xl">{icon}</span>
                <span className="mt-2 text-[13px] font-bold text-glow">{k + 1}</span>
                <span className="text-[24px] font-semibold text-ink">{name}</span>
                <span className="mt-1 text-[17px] leading-snug text-ink-soft">{what}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="relative mt-8 flex shrink-0 items-center gap-8 rounded-3xl bg-ink px-10 py-7 text-white">
          <div className="shrink-0">
            <p className="font-serif text-[72px] font-semibold leading-none">2<span className="text-[40px] text-white/60">/10</span> <span aria-hidden className="text-[44px] text-white/50">→</span> 10<span className="text-[40px] text-white/60">/10</span></p>
          </div>
          <p className="text-[22px] leading-snug text-white/85">The same AI, preparing a forecast call: CRM fields only, then the whole revenue context. Ten checks, computed.</p>
        </section>

        <footer className="relative mt-auto flex items-end justify-between pt-8">
          <p className="text-[24px] font-semibold text-ink">Context is the difference between an answer and the right answer.</p>
          <p className="shrink-0 pl-6 text-right text-[18px] text-ink-soft"><span className="font-semibold text-ink">AI Context Database</span><br />Demo on fictional data</p>
        </footer>
      </article>
    </main>
  );
}
