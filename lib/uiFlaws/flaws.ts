/**
 * The design review /show-ui-flaws walks through: every page of the 8-step journey, the quick
 * tests a designer runs on it (squint, five seconds, declutter), and its flaws one at a time. Each
 * flaw points at a box captured by scripts/ui-flaw-shots.ts (lib/uiFlaws/shots.json), says what's
 * wrong, a one-line fix, and the design principle it breaks.
 */
import shotsJson from "./shots.json";

export interface Box { x: number; y: number; w: number; h: number }
export interface Shot { w: number; h: number; src: string; url: string; targets: Record<string, Box> }
export const SHOTS = (shotsJson as { captured: string; shots: Record<string, Shot> }).shots;
export const CAPTURED = (shotsJson as { captured: string }).captured;

export type PrincipleId =
  | "declutter" | "hierarchy" | "hick" | "defaults" | "fitts" | "recognition" | "disclosure"
  | "gestalt" | "affordance" | "feedback" | "consistency" | "load" | "contrast" | "progress";

/** The principles every flaw is judged against, in plain words. */
export const PRINCIPLES: Record<PrincipleId, { name: string; rule: string }> = {
  declutter: { name: "Declutter", rule: "Every element earns its place. Decoration that carries no meaning goes." },
  hierarchy: { name: "Squint test", rule: "Blur the screen: the most important thing should still stand out first." },
  hick: { name: "Hick's law", rule: "More choices make slower decisions. Offer fewer, ranked options." },
  defaults: { name: "Smart defaults", rule: "A good pre-selection beats an empty form." },
  fitts: { name: "Fitts's law", rule: "The main action should be big and close to where the eye and thumb already are." },
  recognition: { name: "Recognition over recall", rule: "Show options and examples. Don't make people remember or invent." },
  disclosure: { name: "Progressive disclosure", rule: "Show what's needed now. Reveal the rest when asked." },
  gestalt: { name: "Gestalt", rule: "Things that belong together look together, and similar looks imply similar meaning." },
  affordance: { name: "Affordance", rule: "Controls look like what they do: a checkbox, a radio, a link, a button." },
  feedback: { name: "Visible status", rule: "Say what's happening, why a button is off, and how much is left." },
  consistency: { name: "Consistency", rule: "Same words and places for the same actions, like other apps people know." },
  load: { name: "Cognitive load", rule: "Short chunks. Don't make people hold many things in mind at once." },
  contrast: { name: "Contrast", rule: "Text must be readable on every background, photos included (WCAG AA)." },
  progress: { name: "Goal gradient", rule: "Visible progress that moves keeps people going." },
};

export type Severity = "high" | "medium" | "low";
export interface Flaw { target: string; title: string; wrong: string; fix: string; severity: Severity; principle: PrincipleId }
export interface Page {
  id: string; step: number; stepName: string; title: string; shot: string;
  /** What stands out first when the screen is blurred, and whether that's right. */
  squint: string;
  /** What a new user would remember after five seconds. */
  fiveSec: string;
  /** A hand count: elements on screen, and how many serve this page's one job. */
  declutter: { shown: number; needed: number; job: string };
  flaws: Flaw[];
}

const f = (target: string, severity: Severity, principle: PrincipleId, title: string, wrong: string, fix: string): Flaw => ({ target, severity, principle, title, wrong, fix });

export const PAGES: Page[] = [
  // ---------------------------------------------------------------- Step 1
  {
    id: "discover-industry", step: 1, stepName: "Discover", title: "What industry do you work in?", shot: "intent-world",
    squint: "The three photos win. The question and the way forward fade. That's acceptable on a first screen, but the 'Something else' card disappears.",
    fiveSec: "\"Pick a picture.\" Right takeaway, but nothing says why it matters or how long setup takes.",
    declutter: { shown: 18, needed: 6, job: "pick an industry" },
    flaws: [
      f("domainCard", "high", "feedback", "The sidebar answers before the user does", "The sidebar already says \"Current domain: Ridgeline Energy\" on the screen that asks for your industry. It looks like a choice was made for you.", "Hide the domain card until an industry is picked, or show \"Not chosen yet\"."),
      f("cards", "medium", "defaults", "No suggested choice", "All three cards look equal and nothing is pre-selected, even though most visitors arrive from one demo link.", "Pre-select the industry the visitor came for, with a short \"Suggested\" label they can change."),
      f("intro", "low", "load", "No sense of how long this takes", "People start a setup flow more readily when they know its size. Nothing here says it's five quick screens.", "Add \"5 quick questions, about 2 minutes\" under the title."),
      f("journey", "medium", "progress", "Two progress bars that disagree", "The sidebar shows \"Your journey 0%\" while the page shows step 1 of 5. Neither moves in step with the other.", "Keep one progress indicator for onboarding, or make the sidebar count Discover's screens."),
    ],
  },
  {
    id: "discover-areas", step: 1, stepName: "Discover", title: "Which parts of the business do you work with?", shot: "intent-areas",
    squint: "Six big coloured blocks and their icons win. The labels, which carry the meaning, are small and last to be seen.",
    fiveSec: "\"Lots of colourful cards.\" The user may not register that they can pick more than one.",
    declutter: { shown: 30, needed: 8, job: "pick the areas you work in" },
    flaws: [
      f("drilling", "high", "defaults", "Nothing pre-selected", "Every area starts unticked. The industry choice already tells us which areas are most common, but the user still decides from zero.", "Pre-select the two most common areas for this industry and say so: \"Picked for you, change anything\"."),
      f("icon", "medium", "hierarchy", "The icon is bigger than the words", "A 64 px icon tile sits on top and the label is small at the bottom. The eye lands on decoration before meaning.", "Make the label the largest thing on the card and shrink the icon to a small leading mark."),
      f("count", "medium", "recognition", "\"15 questions to explore\" doesn't help choosing", "A count tells the user nothing about whether the area is theirs.", "Replace with a one-line example, e.g. \"ROP, footage, rig speed\"."),
      f("other", "medium", "consistency", "\"Other\" asks for a question, not an area", "The screen asks about parts of the business, but this card says \"Type a question\".", "Make it \"Another area\" with a short text field, and collect questions on the next screen."),
      f("continue", "high", "fitts", "Continue is far from the choices, and greyed out with no reason", "The only way forward is at the top right, away from where the user just clicked, and it's disabled without explanation.", "Put the main action at the bottom of the content (sticky on phone) and say \"Pick at least one area\" when it's off."),
    ],
  },
  {
    id: "discover-questions", step: 1, stepName: "Discover", title: "What would you most like to know?", shot: "intent-questions",
    squint: "The large empty pink card wins over the actual questions.",
    fiveSec: "\"Pick some questions, or add my own.\" Right takeaway, but the pink card makes adding your own look like the main task.",
    declutter: { shown: 24, needed: 9, job: "confirm the questions you ask" },
    flaws: [
      f("q1", "high", "defaults", "The best questions aren't pre-ticked", "The areas picked on the last screen already say which questions matter most, but every question starts empty.", "Tick the top three for the chosen areas, labelled \"Suggested\", and let the user untick."),
      f("circle", "high", "affordance", "Round circles suggest you can pick only one", "Circles read as radio buttons, but these are multi-select.", "Use square checkboxes."),
      f("own", "medium", "declutter", "A big empty card for an optional action", "\"Your own questions\" takes the same space as the main list while holding one button.", "Make it a single \"+ Add your own question\" row under the list."),
      f("showMore", "low", "disclosure", "Why these four?", "Four questions show and eleven hide, with no hint of how they were ranked.", "Add \"Most asked first\" above the list, or rank by the areas picked."),
      f("others", "medium", "affordance", "A link that looks like a caption", "\"See 17 questions from other areas\" is plain white text on a photo and easy to miss.", "Style it as a link or a secondary button."),
    ],
  },
  {
    id: "discover-meaning", step: 1, stepName: "Discover", title: "Same word, different meaning", shot: "intent-meaning",
    squint: "The photo wins. The word being defined, the whole point of the screen, is small bold text in the intro.",
    fiveSec: "\"A picture of a rig and some options.\" The user may miss that this is about the word downtime.",
    declutter: { shown: 16, needed: 6, job: "say what one word means here" },
    flaws: [
      f("photo", "high", "declutter", "The photo decorates and explains nothing", "Half the screen repeats the background image. That space could show the word used in real sentences from the user's data.", "Replace the photo with the word, big, and two short real examples of each meaning."),
      f("options", "high", "fitts", "Two actions for one decision", "Pick a radio, then press Continue at the top, then the same layout returns for the next word.", "Advance as soon as an option is tapped, with a quick undo."),
      f("progress", "high", "feedback", "No idea how many words are left", "The dots stay on 4 of 5 while several words are asked in turn.", "Show \"Word 1 of 3\" and let the next word slide in."),
      f("first", "low", "gestalt", "Different colours imply a ranking", "Each option has its own tint, which suggests one is better than another.", "Use one neutral style for all options and colour only the chosen one."),
      f("later", "low", "feedback", "\"You can change this later\" doesn't say where", "Reassurance without a place to go is weak.", "Say \"Change it any time in Context database, Concepts\"."),
    ],
  },
  {
    id: "discover-summary", step: 1, stepName: "Discover", title: "Here's what we've learned", shot: "intent-summary",
    squint: "The purple \"In one line\" block wins, which is right, but it is too dense to read at a glance.",
    fiveSec: "\"It understood my business.\" Good, if the user reads the purple block.",
    declutter: { shown: 22, needed: 10, job: "check the profile and move on" },
    flaws: [
      f("oneLine", "medium", "load", "\"In one line\" is four lines", "A dense sentence with brackets is hard to scan.", "Cut to one short sentence, then three bullets."),
      f("map", "low", "affordance", "\"See it as a map\" looks like a caption", "Nothing says it's clickable.", "Make it a clear secondary button with an icon."),
      f("looks", "low", "consistency", "The main button changes its wording", "Every screen says \"Continue →\". This one says \"Looks good →\".", "Keep \"Continue\" and put \"Looks good?\" in the heading if needed."),
      f("roles", "low", "affordance", "The roles' purpose is unclear", "Ticked role chips sit at the end with \"keep the ones that fit\". It's unclear what changes if you untick one.", "Add a one-line effect: \"Answers will be written for these roles\"."),
    ],
  },
  // ---------------------------------------------------------------- Step 2
  {
    id: "model-overview", step: 2, stepName: "Context database", title: "Overview", shot: "model-overview",
    squint: "The big purple review deck banner wins. The blocker line, which stops approval, is a thin grey strip.",
    fiveSec: "\"Lots of items in six cards.\" The user may miss that one blocker stands between them and the next step.",
    declutter: { shown: 45, needed: 12, job: "see what's here and what needs fixing" },
    flaws: [
      f("readiness", "high", "hierarchy", "The blocker is the least visible thing", "\"1 blocking\" sits in small text inside a thin strip, while decorative cards below are large and colourful.", "Lead the page with the blocker as a clear call to action: \"1 thing to settle before you continue. Fix now\"."),
      f("concepts", "medium", "load", "Big numbers that mean little", "\"226 items, 0 confirmed\" on every card. 226 is too many to act on and 0 confirmed looks like failure.", "Show what needs the user: \"12 need your review\" and hide raw totals behind a details link."),
      f("attention", "low", "contrast", "Small red text competes with the count", "\"need attention\" is tiny and low on the card.", "Make attention a badge at the top of the card."),
      f("deck", "medium", "hick", "Two big entry points compete", "Review deck and Model map are both hero banners. It's unclear which to do first.", "Make the deck the one primary action and the map a secondary link."),
    ],
  },
  {
    id: "model-item", step: 2, stepName: "Context database", title: "One concept", shot: "model-item",
    squint: "The concept card wins, which is right. The meanings in play, the reason this item exists, sit below the fold.",
    fiveSec: "\"Downtime means unplanned breakdowns.\" Right takeaway.",
    declutter: { shown: 26, needed: 10, job: "check one definition" },
    flaws: [
      f("title", "low", "load", "Six chips under the title", "draft, high criticality, needed by your questions, industry default, owner, review cycle: too many labels to scan.", "Keep two: status and owner. Move the rest into a details line."),
      f("meanings", "medium", "disclosure", "The key content is at the bottom", "\"Meanings in play\", the competing definitions, is below \"Also called\" and \"Watch out\".", "Move meanings right under the definition."),
      f("edit", "low", "fitts", "Keep and Edit look equally important", "Edit sits right next to the primary Keep, with a third \"...\" menu.", "Keep as the primary, Edit as a text link."),
    ],
  },
  {
    id: "model-deck", step: 2, stepName: "Context database", title: "Review deck", shot: "model-deck",
    squint: "The card and the purple Keep button win. Good.",
    fiveSec: "\"Keep or skip each card.\" Right takeaway, but 236 cards feel endless.",
    declutter: { shown: 14, needed: 7, job: "decide on one card" },
    flaws: [
      f("counter", "high", "progress", "236 cards left feels impossible", "\"1 of 236\" with no shortcut makes the task feel endless, so people quit.", "Show only the cards your questions need first (\"12 for your questions\"), and offer \"Keep the rest as defaults\"."),
      f("legend", "low", "load", "A legend explains the buttons", "If buttons need a legend, their labels aren't doing the job.", "Rename to \"Keep\", \"Edit\", \"Remove\" and drop the legend."),
      f("notus", "low", "consistency", "\"Not for us\" is vague", "It's unclear whether it deletes the item.", "Use \"Remove (you can restore it)\"."),
    ],
  },
  {
    id: "model-map", step: 2, stepName: "Context database", title: "Model map", shot: "model-map",
    squint: "The tangle of grey lines wins. The clusters' meaning is lost.",
    fiveSec: "\"It's complicated.\" Not the takeaway we want.",
    declutter: { shown: 35, needed: 10, job: "see how areas connect" },
    flaws: [
      f("graph", "medium", "declutter", "Every link drawn at once", "3,804 relationships become a hairball of identical grey lines.", "Show only links between clusters, sized by count, and reveal detail on click."),
      f("metrics", "low", "hierarchy", "Labels are cut and small", "\"Documents & informati...\" is truncated, and labels are smaller than the numbers.", "Put the full label inside or under the node at a readable size."),
      f("connected", "low", "recognition", "\"Most connected\" shows raw names", "cost_usd and equipment_tag are database names, not business words.", "Show the business name, with the raw name as a hint."),
    ],
  },
  {
    id: "model-review", step: 2, stepName: "Context database", title: "Review and approve", shot: "model-review",
    squint: "A long list of beige cards wins. The approve button is off screen.",
    fiveSec: "\"Lots of problems.\" The user may feel they can't finish.",
    declutter: { shown: 40, needed: 8, job: "settle the blocker and approve" },
    flaws: [
      f("uses", "high", "load", "A wall of technical text", "Each question lists twenty items it \"Uses\" in tiny grey text.", "Collapse to \"Uses 23 items\" with a details link."),
      f("blocking", "medium", "hierarchy", "The blocker looks like the warnings", "The one blocking item and eight warnings use similar cards.", "Give the blocker a strong red frame and its own primary button: \"Settle this\"."),
      f("warnings", "medium", "load", "Eight warnings to tick one by one", "Every warning needs its own acknowledge click before approval.", "Offer \"Acknowledge all 8\" with the list collapsed."),
    ],
  },
  // ---------------------------------------------------------------- Step 3
  {
    id: "sources", step: 3, stepName: "Sources", title: "Connect sources", shot: "sources",
    squint: "The coloured system cards win. The gap warning, the most useful line, is a pale strip.",
    fiveSec: "\"We have lots of systems connected.\" The user may miss the gap.",
    declutter: { shown: 40, needed: 14, job: "see what's connected and what's missing" },
    flaws: [
      f("coverage", "high", "load", "A list of 662 missing things", "\"Nothing supplies:\" runs into a long comma list ending in \"and 662 more\".", "Lead with one number and the top three gaps that block your questions."),
      f("gap", "medium", "hierarchy", "The key warning is easy to miss", "The \"currently drilling\" gap is a pale beige strip among bright cards.", "Make it a clear callout with an action: \"Find a source\"."),
      f("warehouse", "low", "gestalt", "Colours don't mean anything", "Each system card has a different tint, implying categories that don't exist.", "Use one card style and colour only status (connected, streaming, error)."),
      f("todo", "low", "consistency", "The to-do pill repeats the intro", "The intro and the to-do say the same thing.", "Keep the to-do and shorten the intro to one line."),
    ],
  },
  {
    id: "sources-doc", step: 3, stepName: "Sources", title: "Inside a system", shot: "sources-doc",
    squint: "The document text wins. The highlight that matters (the downtime rule) is lost in it.",
    fiveSec: "\"I can read the files.\" Good.",
    declutter: { shown: 30, needed: 10, job: "read one source" },
    flaws: [
      f("passage", "medium", "hierarchy", "The rule that matters isn't highlighted", "The sentence the context database uses looks like any other line.", "Highlight passages already used, with a margin note \"Used for: Downtime\"."),
      f("list", "low", "load", "File paths repeat the folder", "Every item shows a long path that starts the same way.", "Show the file name and date; put the path on hover."),
      f("panelHead", "low", "consistency", "The open panel is far from the card you clicked", "The system opens below all the cards, so the page jumps.", "Open it next to the card, or as a side panel."),
    ],
  },
  // ---------------------------------------------------------------- Step 4
  {
    id: "extract-start", step: 4, stepName: "Tag & extract", title: "Extract", shot: "context-start",
    squint: "The heading wins. The Extract button is small and low, in a large empty card.",
    fiveSec: "\"Some checkboxes.\" The user may not see what to do.",
    declutter: { shown: 18, needed: 4, job: "press Extract" },
    flaws: [
      f("extract", "high", "fitts", "The one action is small", "Extract is a small button at the bottom left of a wide card, while the top bar shows a big \"Next step\" that skips it.", "Make Extract the large primary button, and hide Next until it's done."),
      f("sources", "low", "defaults", "Nine checkboxes, all ticked", "Every source is ticked, so the list adds reading without choice.", "Show \"All 9 sources\" with a \"Choose\" link."),
      f("claude", "medium", "load", "Technical setup text", "\"Use Claude for extraction (needs ANTHROPIC_API_KEY ...)\" is developer language with a long dash.", "Say \"AI extraction is off. Using built-in rules\" with a help link."),
    ],
  },
  {
    id: "extract-kpis", step: 4, stepName: "Tag & extract", title: "What extraction produced", shot: "context-kpis",
    squint: "Ten numbers in a row, all equal weight. Nothing says which is good or bad.",
    fiveSec: "\"Numbers.\" No verdict.",
    declutter: { shown: 30, needed: 6, job: "know if extraction worked" },
    flaws: [
      f("kpis", "high", "hierarchy", "No verdict", "Ten KPIs with no headline answer to \"did it work?\".", "Lead with one sentence: \"42 fragments, 2 of 2 questions covered. Ready for Step 5.\""),
      f("cut", "medium", "affordance", "Cards cut off at the edge", "The fifth card is sliced by the screen edge and the arrows are tiny.", "Wrap into a grid, or show 4 with \"See all 10\"."),
      f("first", "low", "recognition", "Numbers without comparison", "\"9 documents\" says nothing without a target.", "Show progress against a target, e.g. \"9 of 9\"."),
    ],
  },
  {
    id: "extract-info", step: 4, stepName: "Tag & extract", title: "Extracted information", shot: "context-info",
    squint: "Dense paragraphs of text win. Chips and links blur together.",
    fiveSec: "\"A lot of text.\"",
    declutter: { shown: 60, needed: 15, job: "check what was found" },
    flaws: [
      f("card", "medium", "load", "Each card is a wall of text", "Full source sentences, SQL, chips, links and scores in every card.", "Show the title and one line; expand on click."),
      f("tabs", "low", "hick", "Seven tabs, a toggle, a search and a filter", "Four ways to narrow the list at once.", "Keep the area tabs and search; move the rest into a Filters menu."),
      f("toggle", "low", "recognition", "\"Document chunks / Database rows\" is jargon", "Users don't know which they want.", "Rename to \"From documents\" and \"From data\"."),
    ],
  },
  {
    id: "extract-graph", step: 4, stepName: "Tag & extract", title: "Knowledge graph", shot: "context-graph",
    squint: "Pastel circles and edge labels compete. The selected item barely stands out.",
    fiveSec: "\"A diagram.\" The conflict, the key insight, is a small dashed line.",
    declutter: { shown: 35, needed: 12, job: "see how one item connects" },
    flaws: [
      f("labels", "medium", "hierarchy", "The conflict looks like any other link", "\"conflicts with\" is a small pill on a thin dashed line.", "Draw conflicts in strong red and mention them at the top: \"1 conflict\"."),
      f("help", "low", "contrast", "Help text is tiny and cut off", "The instructions at the bottom are small grey text clipped at the edge.", "Show one short hint above the graph, once."),
      f("panel", "low", "load", "The side panel repeats the node", "Title, definition, source and a numbered quote say the same thing.", "Show definition and source; quote on demand."),
    ],
  },
  // ---------------------------------------------------------------- Step 5
  {
    id: "health-ready", step: 5, stepName: "Health & readiness", title: "Readiness", shot: "mess-ready",
    squint: "The score ring and the colourful cluster grid compete. The 'Resolve issues' button is small.",
    fiveSec: "\"Score 56, not ready.\" Right takeaway, but the next action is unclear.",
    declutter: { shown: 50, needed: 10, job: "know what to fix first" },
    flaws: [
      f("parts", "medium", "load", "Six weighted bars to read", "Percentages, weights and \"Why\" toggles for each part.", "Show the two parts dragging the score down; the rest on demand."),
      f("tiles", "low", "declutter", "Five more numbers under the score", "Rows, tables, tags affected repeat what the score already says.", "Drop to one line or move into details."),
      f("tabs", "medium", "hick", "Five tabs with counts", "Clusters, Root causes, Resolve, All issues, Knowledge health: overlapping ways to see the same 39 issues.", "Keep Resolve and Knowledge health; fold the rest into filters."),
      f("verdict", "low", "contrast", "The verdict is overlapped text", "\"Not ready yet\" sits close to the score and is dense with the note below it.", "One short verdict line, with spacing."),
    ],
  },
  {
    id: "health-resolve", step: 5, stepName: "Health & readiness", title: "Resolve an issue", shot: "mess-resolve",
    squint: "The options list wins, which is right. The recommended option and its score are faint.",
    fiveSec: "\"Pick a way to fix it.\" Good.",
    declutter: { shown: 28, needed: 10, job: "choose how to fix one issue" },
    flaws: [
      f("scores", "medium", "affordance", "Unlabelled numbers", "40, 35, 15 sit at the right of each option with no label.", "Label them (\"Fit 40\") or drop them."),
      f("options", "low", "load", "Three lines per option", "Name, action, reason and effect for every option.", "Show name and effect; reason on expand."),
      f("ai", "low", "fitts", "Two primary-looking buttons", "\"Resolve with AI\" and \"Save my choice\" sit side by side at the bottom.", "One primary per screen: Save. Make AI a secondary option."),
    ],
  },
  {
    id: "health-conflicts", step: 5, stepName: "Health & readiness", title: "Conflicting definitions", shot: "mess-health",
    squint: "The two numbers and the purple button win. Good.",
    fiveSec: "\"Two numbers disagree, pick one.\" Right takeaway.",
    declutter: { shown: 25, needed: 10, job: "settle one conflict" },
    flaws: [
      f("values", "low", "recognition", "Codes in brackets", "\"[finance_memo, B]\" shows a file id and trust letter that mean nothing to most users.", "Say \"From the Finance memo, trust B\"."),
      f("branch", "low", "consistency", "The recommended option is a different idea", "\"Branch by scope\" is jargon next to plain \"Use X\" options.", "Rename to \"Keep both, one per team\"."),
      f("collapsed", "low", "disclosure", "Collapsed sections without counts up front", "\"Too long to send\" and others hide what they hold.", "Show the count and one example in the header."),
    ],
  },
  // ---------------------------------------------------------------- Step 6
  {
    id: "ask-answer", step: 6, stepName: "Retrieval & answer", title: "Answer & checks", shot: "ask-answer",
    squint: "The beige answer box wins. Good.",
    fiveSec: "\"It said it doesn't know, and why.\" Good.",
    declutter: { shown: 32, needed: 10, job: "ask and read the answer" },
    flaws: [
      f("examples", "medium", "hick", "Twelve example questions at once", "A cloud of grey and red pills under the box, with red meaning \"can't answer\" but not explained.", "Show four examples, and label the red ones \"Try one it can't answer\"."),
      f("tabs", "low", "consistency", "Two headings say the same thing", "The tab \"Answer & checks\" and the heading \"Answer, checks & I don't know\" repeat.", "Drop the second heading."),
      f("checks", "low", "declutter", "An empty Checks card", "\"No query was run\" takes a full card.", "Hide Checks until there is something to show."),
    ],
  },
  {
    id: "ask-retrieval", step: 6, stepName: "Retrieval & answer", title: "Routing & retrieval", shot: "ask-retrieval",
    squint: "A long table of equal rows wins. The rule that changes the answer is just another row.",
    fiveSec: "\"A ranked list.\" The user may not know why it matters.",
    declutter: { shown: 80, needed: 10, job: "see what the question lit up" },
    flaws: [
      f("table", "medium", "load", "Every lit fragment listed", "Twenty rows with glow, hop and why columns.", "Show the top five and \"15 more\"."),
      f("glow", "low", "recognition", "\"Glow\" and \"Hop\" are internal words", "Column names need a key.", "Rename to \"Relevance\" and \"Steps away\"."),
      f("rule", "medium", "hierarchy", "The deciding rule doesn't stand out", "\"Downtime = unplanned breakdowns only\" looks like the other rows.", "Mark rules that changed the answer with a badge at the top."),
    ],
  },
  // ---------------------------------------------------------------- Step 7
  {
    id: "learn-feedback", step: 7, stepName: "Learning & memory", title: "Feedback", shot: "learn-feedback",
    squint: "The black SQL bar wins. The Right / Wrong buttons are small and far apart.",
    fiveSec: "\"Some SQL.\" The user may miss the feedback buttons.",
    declutter: { shown: 30, needed: 6, job: "say right or wrong" },
    flaws: [
      f("sql", "medium", "hierarchy", "SQL is the loudest thing", "A dark code bar dominates a screen meant for feedback.", "Collapse SQL behind \"Show query\"."),
      f("right", "medium", "fitts", "Right and Wrong are at opposite ends", "The two choices sit far apart with the hint box between.", "Put 👍 and 👎 together; show the hint field only after 👎."),
      f("eval", "low", "declutter", "Empty before/after cards", "Two dashes in two boxes until measured.", "Show one \"Measure accuracy\" button until there's data."),
    ],
  },
  {
    id: "learn-memory", step: 7, stepName: "Learning & memory", title: "Memory tiers", shot: "learn-memory",
    squint: "The pastel quadrant chart wins, but its dots are tiny.",
    fiveSec: "\"Some dots in boxes.\" Unclear.",
    declutter: { shown: 22, needed: 6, job: "run consolidation" },
    flaws: [
      f("chart", "medium", "recognition", "A chart that needs a lesson", "Two axes (established, fresh) and four tiers, explained only in small text.", "Lead with one sentence: \"43 facts are new and unproven. Run consolidation to sort them.\""),
      f("tiers", "low", "declutter", "Four tiles with mostly zeros", "Front of mind 0, Dormant 0, Archived 0.", "Show only tiers with items."),
      f("consolidate", "low", "fitts", "The action is tucked in the chart header", "\"Run consolidation\" is small and inside the card.", "Make it the main button under the explanation."),
    ],
  },
  // ---------------------------------------------------------------- Step 8
  {
    id: "launch", step: 8, stepName: "Review & launch", title: "Review & launch", shot: "launch",
    squint: "The checklist wins. Good. The launch button is in the top bar, away from it.",
    fiveSec: "\"Almost ready, two warnings.\" Good.",
    declutter: { shown: 30, needed: 10, job: "check and launch" },
    flaws: [
      f("mark", "medium", "fitts", "Launch is far from the checklist", "\"Mark ready to launch\" sits in the top bar, not under the list it depends on.", "Put the launch button under the checklist."),
      f("warn", "medium", "feedback", "Launch allowed with open warnings", "Two warnings show, but the button looks the same as when everything is green.", "Say \"Launch with 2 warnings\" on the button."),
      f("limits", "low", "load", "Known limitations is a long list", "Ten bullets in small text.", "Group by kind: \"8 meanings left open, 1 change waiting\"."),
    ],
  },
];

/** Every flaw, in walk-through order, with where it sits. */
export const STOPS = PAGES.flatMap((p, pi) => [
  { kind: "tests" as const, page: pi, flaw: -1 },
  ...p.flaws.map((_, fi) => ({ kind: "flaw" as const, page: pi, flaw: fi })),
]);
export type Stop = (typeof STOPS)[number];
export const stopHash = (s: Stop) => `${PAGES[s.page].id}${s.kind === "flaw" ? `-${s.flaw + 1}` : ""}`;
