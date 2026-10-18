/**
 * Server side of Wis: Claude picks the words and the face when an API key is set,
 * the rule-based brain otherwise (or when Claude fails). Data questions go through
 * the same answer engine as Step 7, so Wis never invents numbers.
 */
import { z } from "zod";
import { claudeJson, llmAvailable } from "./ai/claude";
import { STEPS } from "./steps";
import { ask, domainView } from "./services";
import { EMOTIONS, STEP_GUIDE, wisFromAnswer, wisOffline, type WisContext, type WisMessage, type WisReply } from "./wis";

const Reply = z.object({
  reply: z.string().describe("Wis's message: warm, plain, at most three short sentences."),
  emotion: z.enum(EMOTIONS).describe("The face that matches this reply."),
  suggestions: z.array(z.string()).describe("Up to three short follow-ups the person might tap."),
  data_question: z.string().nullable().describe("If the person asked something only the database can answer, the question to run, rephrased as a standalone question. Otherwise null."),
});

const SYSTEM = `You are Wis, a small friendly guide inside the AI Context Database app. The app walks a person through nine steps that turn a company's database plus its documents into a context database that answers questions correctly or says "I don't know".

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
