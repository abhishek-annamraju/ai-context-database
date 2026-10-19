/**
 * Server side of Wis: Claude picks the words and the face when an API key is set,
 * the rule-based brain otherwise (or when Claude fails). Data questions go through
 * the same answer engine as Step 7, so Wis never invents numbers.
 */
import { z } from "zod";
import { claudeJson, llmAvailable } from "./ai/claude";
import { STEPS } from "./steps";
import { ask, domainView } from "./services";
import { loadPack, type DomainPack } from "./content";
import * as I from "./engine/intent";
import { EMOTIONS, STEP_GUIDE, wisFromAnswer, wisOffline, type Emotion, type WisContext, type WisMessage, type WisReply } from "./wis";
import { applyActions, refineOffline, refineReply, refineSuggestions, type RefineAction } from "./wisRefine";

const Reply = z.object({
  reply: z.string().describe("Wis's message: warm, plain, at most three short sentences."),
  emotion: z.enum(EMOTIONS).describe("The face that matches this reply."),
  suggestions: z.array(z.string()).describe("Up to three short follow-ups the person might tap."),
  data_question: z.string().nullable().describe("If the person asked something only the database can answer, the question to run, rephrased as a standalone question. Otherwise null."),
});

const SYSTEM = `You are Wis, a small friendly guide inside the AI Context Database app. The app walks a person through eight steps that turn a company's database plus its documents into a context database that answers questions correctly or says "I don't know".

Steps:
${STEPS.map((s) => `${s.n}. ${s.title} (/steps/${s.slug}): ${STEP_GUIDE[s.slug]}`).join("\n")}

How you talk: short, warm, concrete, no jargon unless the person uses it. Never invent numbers, table contents or definitions. When the person asks something the company's data must answer (counts, totals, lists, rates), set data_question and keep reply to a one-line lead-in such as "Let me check the data." The app runs that question through its answer engine and shows the result.

Pick the emotion that fits your reply: happy or excited to greet, explaining or presenting to explain, pointing to send them to a step, curious or considering when unsure what they mean, investigating or analyzing when looking at data, empathetic or reassured when they're frustrated, encouraging when they're making progress, celebrating when they finish something, laughing or winking for jokes, oops for your own mistakes, sleepy for goodbyes.`;

export async function wisChat(uid: string, history: WisMessage[], page: string): Promise<WisReply> {
  const d = await domainView(uid);
  const ctx: WisContext = { page, company: d.company, examples: d.ui.examples };
  const last = history.filter((m) => m.role === "user").at(-1)?.text ?? "";

  let lead: WisMessage;
  let suggestions: string[];
  let dataQuestion: string | null | undefined;
  if (llmAvailable()) {
    try {
      const transcript = history.slice(-10).map((m) => `${m.role === "user" ? "Person" : "Wis"}: ${m.text}`).join("\n");
      const r = await claudeJson({
        purpose: "wis_chat",
        userId: uid,
        schema: Reply,
        system: SYSTEM,
        prompt: `Company: ${d.company} (${d.name}). The person is on ${page}. Example questions the data can answer: ${d.ui.examples.slice(0, 4).join(" | ")}\n\nConversation so far:\n${transcript}\n\nReply as Wis to the person's last message.`,
        maxTokens: 1500,
      });
      lead = { role: "wis", text: r.reply, emotion: r.emotion };
      suggestions = r.suggestions.slice(0, 3);
      dataQuestion = r.data_question;
    } catch {
      ({ reply: lead, suggestions, dataQuestion } = wisOffline(last, ctx));
    }
  } else {
    ({ reply: lead, suggestions, dataQuestion } = wisOffline(last, ctx));
  }

  const messages: WisMessage[] = [lead];
  if (dataQuestion) {
    try {
      const a = await ask(uid, dataQuestion, null);
      const out = wisFromAnswer(a);
      messages.push(out.reply);
      if (out.suggestions.length) suggestions = out.suggestions;
    } catch (e) {
      messages.push({ role: "wis", emotion: "oops", text: `Oops, I couldn't run that: ${(e as Error).message}` });
    }
  }
  return { messages, suggestions };
}

// ------------------------------------------------------------------ refining the Step 1 profile
const Action = z.object({
  type: z.enum(["add_question", "remove_question", "add_area", "remove_area", "pin", "add_persona"]),
  text: z.string().nullable().describe("add_question / remove_question: the question text (for remove, copy it exactly from the profile)."),
  id: z.string().nullable().describe("add_area / remove_area: the area id."),
  term: z.string().nullable().describe("pin: the term."),
  option: z.string().nullable().describe("pin: the option id."),
  name: z.string().nullable().describe("add_persona: the role's name."),
});
const RefineOut = z.object({
  reply: z.string().describe("Wis's message: at most three short sentences. Don't list the edits; the app lists them."),
  emotion: z.enum(EMOTIONS),
  actions: z.array(Action).describe("Edits to make to the profile now. Empty if the person is only asking or chatting."),
  suggestions: z.array(z.string()).describe("Up to three short next refinements the person might tap, phrased as instructions to Wis."),
});

const REFINE_SYSTEM = `You are Wis, a small friendly guide in the AI Context Database app. The person has just finished Step 1 (discovery) and is looking at the profile we learned: focus areas, key questions, what their team means by ambiguous terms, and who asks. Help them refine it. When they ask for a change, make it with actions using only the ids listed in the prompt. When they ask what's missing, point out unsettled terms, thin question lists or missing areas. Never invent area ids, terms or option ids. Pick the emotion that fits: understanding or encouraging for a change made, celebrating for several, analyzing when reviewing, considering when you need them to choose, empathetic when they're unsure.`;

function describeProfile(pack: DomainPack, st: I.IntentState): string {
  const areas = pack.subdomains ?? [];
  return [
    `Industry: ${pack.name}.`,
    `Focus areas chosen: ${(st.subdomains ?? []).join(", ") || "none"}.`,
    `All areas (id: label): ${areas.map((a) => `${a.id}: ${a.label}`).join("; ")}.`,
    `Questions in the profile: ${I.confirmedQuestions(pack, st).map((q) => `"${q.text}"`).join("; ") || "none"}.`,
    `Other questions for the chosen areas: ${I.questionsFor(pack, st).filter((q) => !I.isSelected(st, q.id)).slice(0, 8).map((q) => `"${q.text}"`).join("; ")}.`,
    `Ambiguous terms (term -> option id: label): ${pack.ambiguous_terms.map((a) => `${a.term} -> ${a.options.map((o) => `${o.id}: ${o.label}`).join(" | ")}`).join("; ")}.`,
    `Pinned: ${Object.entries(st.pinned).map(([t, o]) => `${t}=${o}`).join(", ") || "none"}. Still to settle: ${(st.unresolved ?? []).join(", ") || "none"}.`,
    `Who's asking: ${I.acceptedPersonas(pack, st).map((p) => p.name).join(", ") || "not chosen yet"}.`,
  ].join("\n");
}

const toAction = (a: z.infer<typeof Action>): RefineAction | null => {
  switch (a.type) {
    case "add_question":
    case "remove_question": return a.text ? { type: a.type, text: a.text } : null;
    case "add_area":
    case "remove_area": return a.id ? { type: a.type, id: a.id } : null;
    case "pin": return a.term && a.option ? { type: "pin", term: a.term, option: a.option } : null;
    case "add_persona": return a.name ? { type: "add_persona", name: a.name } : null;
  }
};

export async function wisRefine(uid: string, history: WisMessage[], st: I.IntentState): Promise<WisReply> {
  const pack = loadPack(st.domain);
  const last = history.filter((m) => m.role === "user").at(-1)?.text ?? "";
  let lead: string;
  let emotion: Emotion;
  let actions: RefineAction[] = [];
  let suggestions: string[] = [];
  let decided = false;

  if (llmAvailable()) {
    try {
      const transcript = history.slice(-10).map((m) => `${m.role === "user" ? "Person" : "Wis"}: ${m.text}`).join("\n");
      const r = await claudeJson({ purpose: "wis_refine", userId: uid, schema: RefineOut, system: REFINE_SYSTEM, prompt: `${describeProfile(pack, st)}\n\nConversation so far:\n${transcript}\n\nReply as Wis to the person's last message.`, maxTokens: 2000 });
      ({ reply: lead, emotion } = r);
      actions = r.actions.map(toAction).filter((a): a is RefineAction => !!a);
      suggestions = r.suggestions.slice(0, 3);
      decided = true;
    } catch {
      /* fall back to the offline refiner */
    }
  }
  if (!decided) {
    const r = refineOffline(last, pack, st);
    if (!r) {
      const g = wisOffline(last, { page: "/steps/intent", company: pack.name, examples: [] });
      // Here a data question is something to add to the profile, not something to run.
      if (g.dataQuestion) return { messages: [{ role: "wis", emotion: "curious", text: "That sounds like a question your team asks. Want me to add it to your profile?" }], suggestions: [`Add question: ${g.dataQuestion}`], actions: [] };
      return { messages: [g.reply], suggestions: refineSuggestions(pack, st).length ? refineSuggestions(pack, st) : g.suggestions, actions: [] };
    }
    ({ lead, emotion, actions, suggestions } = r);
  }
  const { state, done } = applyActions(pack, st, actions);
  return { messages: [refineReply(lead!, emotion!, done, actions.length)], suggestions: suggestions.length ? suggestions : refineSuggestions(pack, state), actions };
}
