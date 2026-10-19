/**
 * "Why this step?" for the Overview and each step: the problem it solves, what it does here,
 * and how that compares with plain RAG and with other context tools (semantic layers and
 * metric stores, data catalogs, text-to-SQL copilots, knowledge graphs). Comparisons describe
 * what those kinds of tools typically do, not any one product's limits.
 */
import type { StepSlug } from "./journey";

export interface StepWhy {
  title: string;
  need: string;
  does: string[];
  compare: { rag: string; others: string; here: string };
  example: string;
}

export const STEP_WHY: Record<StepSlug | "overview", StepWhy> = {
  overview: {
    title: "a context database",
    need: "AI analytics rarely fails at SQL. It fails at meaning: which definition of a term, which rows to trust, which exceptions apply. That meaning lives in documents, chat and people's heads, not in the schema.",
    does: [
      "Captures meaning as small typed pieces (definitions, rules, exceptions), each traced to its source.",
      "Organises them in a context database you can review, approve and version.",
      "Finds messy data and conflicting definitions before they reach an answer.",
      "Answers with SQL built from that context, or says \"I don't know\", and learns from corrections.",
    ],
    compare: {
      rag: "Chunks documents, retrieves the most similar text and hopes the model reads it right. No notion of which definition wins, and no check that the answer used it.",
      others: "Semantic layers fix metric formulas but not the rules in documents; catalogs describe tables but don't drive answers; text-to-SQL copilots read the schema and guess the rest.",
      here: "One governed store of meaning that sits between your data and the AI: tested, owned, versioned and used directly to build every answer.",
    },
    example: "\"Downtime\" means unplanned breakdowns only. Plain RAG may find that sentence, or the one that includes planned maintenance; here the rule is filed, scoped and applied every time.",
  },
  intent: {
    title: "Discover what you need",
    need: "Context is only useful for the questions people actually ask. Without knowing them, a system indexes everything and still misses the few terms the answers hinge on.",
    does: [
      "Picks the industry and parts of the business you care about.",
      "Collects the questions you'd ask, typed or spoken.",
      "Surfaces the terms those questions depend on and asks which meaning you mean.",
      "Produces a profile that shapes the context database in Step 2.",
    ],
    compare: {
      rag: "Starts from documents, not questions. Everything is indexed the same way, so the important terms get no special treatment.",
      others: "Catalogs and semantic layers are set up by data teams table by table; the business questions usually live in a separate requirements document.",
      here: "Starts from your questions, so every later step is aimed at what you need answered and you can see which questions are covered.",
    },
    example: "\"Cost per foot\" splits into finance (excluding mobilisation) and operations (including it). Step 1 asks which one you mean before anything is built.",
  },
  model: {
    title: "Context database",
    need: "Answers need a structure for meaning: what terms mean, how IDs look, which fields are standard, which rules and metrics apply. Without it, extracted knowledge is a pile of text.",
    does: [
      "Drafts six areas from industry defaults and Step 1: concepts, document classes, entities, fields, rules and metrics.",
      "Gives every item a definition, owner, scope, evidence and relationships.",
      "Lets Wis propose changes that people accept, with readiness findings before approval.",
      "Keeps approved versions with a diff and restore.",
    ],
    compare: {
      rag: "Has no structure beyond chunks and embeddings. Two chunks that contradict each other look equally relevant.",
      others: "Semantic layers model metrics and dimensions; catalogs model tables and owners; knowledge graphs model entities. Each covers part of it, usually maintained by hand.",
      here: "One model that joins terms, documents, IDs, fields, rules and metrics, drafted for you, evidence-backed and approved by people.",
    },
    example: "Entity \"Wellbore\" has the ID pattern W-001-MB, so the system recognises wellbore IDs in documents and in rows.",
  },
  sources: {
    title: "Connect sources",
    need: "Meaning is spread across warehouses, business apps, drives, chat and files. You need to see what's in each before deciding what to trust.",
    does: [
      "Shows each system with its own connector: tables with rows and columns, live feeds, buckets and uploads.",
      "Lets you browse what's inside before anything is extracted.",
      "Shows how the sources fill the context database.",
    ],
    compare: {
      rag: "Ingests whatever folder it is pointed at; the structured data that answers the question is often left out.",
      others: "Catalogs crawl metadata well but rarely read the documents and chat where the rules live.",
      here: "Puts structured data and documents side by side, so the rules in a manual can be tied to the table they govern.",
    },
    example: "The NPT classification manual (drive) explains how the events table (warehouse) should be counted.",
  },
  context: {
    title: "Tag & extract information",
    need: "A 40-page manual holds a handful of rules that matter. They have to be pulled out as precise, traceable pieces, not left buried in paragraphs.",
    does: [
      "Turns documents into typed fragments: definitions, rules, exceptions, mappings, each with source passage, owner, trust grade and confidence.",
      "Files each fragment under a context database item, and proposes items the database lacks.",
      "Links fragments to each other, to entities and to the columns they mention.",
      "Keeps a shorter same-meaning version to send fewer tokens.",
    ],
    compare: {
      rag: "Splits text into fixed-size chunks. A rule can be cut in half, and nothing says whether a chunk is a definition, an exception or chatter.",
      others: "Catalogs hold descriptions typed by people; semantic layers hold formulas. Neither extracts rules from documents on their own.",
      here: "Typed, sourced and filed pieces of meaning, so retrieval can pick the rule itself, with its passage, owner and trust grade.",
    },
    example: "\"Report day runs 06:00–06:00\" becomes a rule linked to the report_date column, not one sentence among thousands.",
  },
  messiness: {
    title: "Messiness, health & readiness",
    need: "Correct context on messy data still gives wrong answers: duplicated rows, mixed units, blanks, renamed values, two documents that disagree, passages the AI misread.",
    does: [
      "Runs generic checks on the data and on how documents were extracted, grouped into clusters.",
      "Traces which extracted tags each problem makes unreliable (root causes).",
      "Resolves each issue in plain English, by you or by Wis, and records how.",
      "Tests conflicting definitions on your data and scores how ready the context database is to answer.",
    ],
    compare: {
      rag: "Has no view of data quality. Duplicates and conflicting passages flow straight into the answer.",
      others: "Data-quality tools flag bad rows but don't connect them to the definitions and rules answers depend on; semantic layers assume clean inputs.",
      here: "Data problems, extraction problems and conflicting meanings in one place, each tied to the tags and questions it affects, with a single readiness score.",
    },
    example: "Rig R-07's March reports are duplicated: footage would be counted twice. The fix is a rule that counts each report once, recorded with who chose it.",
  },
  ask: {
    title: "Retrieval & answer",
    need: "An answer is only as good as the context it used. You need to see which context was used, the SQL it produced, and a plain \"I don't know\" when context is missing or conflicting.",
    does: [
      "Routes the question and lights up the fragments it needs, spreading to related ones.",
      "Builds SQL from those fragments, runs it read-only and checks it.",
      "Abstains when context is thin or two definitions disagree, and asks which one you mean.",
      "Lists the context database entries every answer used.",
    ],
    compare: {
      rag: "Retrieves the top-k similar chunks and generates an answer, confident even when the chunks disagree or miss the rule.",
      others: "Text-to-SQL copilots generate queries from the schema and a few examples; semantic layers answer only questions their metrics already cover.",
      here: "Answers are built from approved, conflict-free context and shown with their evidence, or refused with the reason.",
    },
    example: "\"Cost per foot of W-001-MB?\" gets a clarifying question (finance or operations?) instead of a confident wrong number.",
  },
  learn: {
    title: "Learning & memory",
    need: "Context changes and corrections pile up. A system has to learn from wrong answers without letting one bad correction spoil the rest, and keep what's used close at hand.",
    does: [
      "Turns a thumbs-down with a hint into a learned rule, after a person approves it.",
      "Sorts context into memory tiers by use: front of mind, on probation, dormant, archived.",
      "Consolidates regularly, like moving short-term memory into long-term memory.",
      "Shows accuracy climbing on an eval set as context is added.",
    ],
    compare: {
      rag: "The index is static; feedback changes nothing unless someone re-writes documents and re-embeds them.",
      others: "Semantic layers and catalogs change through tickets and manual edits; copilots may keep chat history but not governed rules.",
      here: "Corrections become reviewed rules in the context database, and memory tiers keep the most useful context first.",
    },
    example: "\"Should be 8 rows\" on a planned-depth question becomes a learned rule to compare converted depths with a tolerance.",
  },
  launch: {
    title: "Review & launch",
    need: "Before people rely on answers, someone has to confirm the context is approved, conflicts are settled and the known limits are written down.",
    does: [
      "Checks the approved version, open conflicts, answers tried, memory consolidated and accuracy.",
      "Lists known limitations, owners and approvals.",
      "Marks the workspace ready to launch.",
    ],
    compare: {
      rag: "Usually ships when the demo looks good; there's no checklist for the meaning behind answers.",
      others: "Semantic layers and catalogs have their own release processes, separate from the AI that uses them.",
      here: "One sign-off for the meaning the AI uses, with the evidence for each check.",
    },
    example: "Launch waits until the downtime conflict is settled and an approved version of the context database exists.",
  },
};
