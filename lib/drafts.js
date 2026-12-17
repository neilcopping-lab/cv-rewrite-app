// Draft answers (Neil, 16 Dec 2026): "it's great generating the questions but if
// you can produce draft answers to the bits missing, the user then only needs to
// edit or add in new content if required".
//
// Every question at step 2 gets a first go at an answer, from what the person has
// already told us: this CV, and everything in their career file. Where a detail is
// missing, the draft says so in square brackets, so they can see what to add.
//
// A draft is OUR writing, not theirs, so it can never vouch for itself. Until the
// person changes it, the honesty check traces it back to what they really said
// (see sourceAnswers), and anything left in brackets is taken out before writing.
const { askJSON, hasKey } = require("./anthropic");
const { CORE_RULES } = require("./prompts");
const { within } = require("./story");

const tidy = (s, n = 900) => String(s == null ? "" : s).replace(/\s*[\u2014\u2013]\s*/g, ", ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, n);
const HOLE = /\[[^\]\n]{2,400}\]/;

async function write({ questions, cvText, library, advertText, values }) {
  const qs = (questions || []).filter((q) => q && q.id && q.question).slice(0, 24);
  if (!hasKey() || !(qs.length || (values || []).length)) return {};
  const source = `${cvText || ""}\n\n${library || ""}`;
  const out = await askJSON({
    system: CORE_RULES + "\n\nYou are the draft-answers pass. The candidate has questions to answer before we write their CV. You give them a head start: a first draft of each answer, using only what they've already told us, for them to change.",
    prompt: `For each question, write the answer the candidate would give if they'd remembered everything below.

- First person, the way they'd say it out loud. Their own words and phrases wherever you can. 1 to 4 short sentences.
- Use ONLY facts in THEIR CV or WHAT THEY'VE TOLD US BEFORE. Never invent, never stretch, never guess a feeling, a reason or a plan they haven't given. Copy figures exactly.
- Look everywhere: an old job, an earlier answer, a skill, an interest. The best evidence for a new question is often in an answer to a different one.
- If a detail would make it stronger and they haven't given it, leave a short gap in square brackets for them to fill: "I trained the new starters [how many?]". At most two in a draft. Keep it to a few words that ask, like [how?], [when?] or [how many?]. Never put a guess, an idea or an answer in the brackets, and never outside them.
- If it asks whether they've done something and nothing here shows it, draft the honest version from the closest real thing they've done, and leave the plan for them: "I haven't used Cvent, but I've used Eventbrite every week for four years. I'd get up to speed by [how?]".
- HOW they did something is a fact too. If they only said what they did, don't describe how ("working alongside them", "dealing with it directly"): leave a gap, [how did you do it?].
- Never say how often ("every week", "daily") or for how long ("for years") unless they did, and never work it out. Say the dates they gave, or leave it out.
- A value needs a real example of THAT value. Look for one in every job: if the value is "Waste nothing" and they cut food waste, that's your draft. Only return "" if nothing they've told us shows it.
- If it asks for a plain fact they haven't given (a driving licence, a car, a start date, a certificate), return "". Never write about what they have or haven't told us ("I haven't said", "it isn't on my CV").
- If there's truly nothing to go on, return "" for that question. An empty box is better than a made-up one.
- "from": where it came from, up to 8 words, plain ("your time at Northgate Events", "an answer you gave before", "your CV").
- No em dashes or en dashes. UK spelling.

Return JSON: {"drafts":[{"id":"exactly as given","draft":"","from":""}]}

QUESTIONS:
${qs.map((q) => `[${q.id}] ${q.question}`).join("\n") || "(none this time)"}
${(values || []).length ? `\nALSO, for each of these values, a time they lived it (same rules, ONE or TWO sentences, "" if there isn't one). Use the id given:\n${values.map((v, i) => `[v${i}] ${v}`).join("\n")}\n` : ""}
TODAY: ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}

THE JOB ADVERT (only to choose what's most useful, never as a source of facts):
"""${String(advertText || "").slice(0, 8000)}"""

THEIR CV:
"""${String(cvText || "").slice(0, 30000)}"""

WHAT THEY'VE TOLD US BEFORE:
"""${String(library || "").slice(0, 40000) || "(nothing yet)"}"""`,
    maxTokens: 6000,
  }).catch(() => ({}));
  return clean(out, [...qs.map((q) => q.id), ...(values || []).map((_, i) => "v" + i)], source);
}
// A bracket is for them to fill in. If ours holds an idea instead of a short
// question, it's swapped for one, so our guess can't slip onto their CV.
const askOnly = (s) => s.replace(/\[([^\]\n]*)\]/g, (m, x) => (x.trim().split(/\s+/).length > 7 || !/\?\s*$/.test(x) ? (/\bby\s*$/i.test(s.slice(0, s.indexOf(m))) ? "[how?]" : "[add this if you can?]") : m));
// "I've spent four years running it", when they never said four years.
const LASTED = /\b(?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|\d+)(?:[- ](?:plus|odd))? (?:years?|months?|decades?)\b/gi;
// "every week for years": the AI's filling, unless they said it. Just those words come out.
const OFTEN = /,? ?\b(?:(?:every|each) (?:single )?(?:day|week|month|shift|night)|daily|weekly|for (?:many )?years|over the years)\b/gi;
const plain = (text, source) => { const has = String(source).toLowerCase(); return text.replace(OFTEN, (x) => (has.includes(x.replace(/^,? ?/, "").toLowerCase()) ? x : "")); };
const ABOUT_US = /\b(?:haven't|have not|not|didn't|isn't) (?:yet )?(?:said|mentioned|stated|told you|listed|on my cv|in my cv|covered)\b/i;
const lasted = (text, source) => { const has = String(source).toLowerCase().replace(/\s+/g, " "); return (String(text).match(LASTED) || []).every((x) => has.includes(x.toLowerCase())); };
// Only questions we asked, no figure that isn't in what they told us.
function clean(out, ids, source) {
  const known = new Set(ids), res = {};
  for (const d of (out && out.drafts) || []) {
    const id = String((d && d.id) || "").replace(/^\[|\]$/g, ""), draft = plain(askOnly(tidy(d && d.draft)), source).split(/(?<=[.!?])\s+(?=[A-Z"\u201c])/).filter((x) => !ABOUT_US.test(x) && lasted(x.replace(/\[[^\]]*\]/g, " "), source)).join(" "), bare = draft.replace(/\[[^\]]*\]/g, " ");
    if (!known.has(id) || res[id] || bare.replace(/\s+/g, " ").trim().length < 12 || !within(bare, source)) continue;
    res[id] = { draft, from: tidy(d.from, 70).replace(/[.]$/, "") };
  }
  return res;
}

// A gap nobody filled comes out: the bracket, and its sentence if it can't
// stand without it. So a question of ours can never be printed on a CV.
function fillOrDrop(text) {
  if (!HOLE.test(String(text || ""))) return String(text || "");
  // Holes are marked first, so a "?" inside one doesn't end the sentence.
  const parts = String(text).replace(new RegExp(HOLE.source, "g"), "\u0001").match(/[^.!?\n]+[.!?]*\s*|\n+/g) || [];
  return parts.map((s) => {
    if (!s.includes("\u0001")) return s;
    const cut = s.replace(/\u0001/g, " ").replace(/\s+([.,!?])/g, "$1").replace(/\s+/g, " ").trim();
    // "I trained the new starters [how many?]." stands. "I'd get up to speed by [how?]." doesn't.
    return /\b(?:by|with|to|of|the|a|an|and|about|around|for|at|in|on|from|was|were|is|are)[.,!?]*$/i.test(cut) || cut.split(" ").length < 4 ? "" : cut + (/[.!?]$/.test(cut) ? " " : ". ");
  }).join("").replace(/[ \t]{2,}/g, " ").trim();
}
// Is it still word for word what we drafted?
const same = (a, b) => tidy(a, 5000).replace(/\s+/g, " ") === tidy(b, 5000).replace(/\s+/g, " ");
// Marks each answer, so later steps know whose words they are.
// The page sends the draft it was given back with each answer.
function mark(answers) {
  return (answers || []).map((a) => { if (!a || typeof a !== "object") return a; const { draft, ...x } = a, drafted = typeof draft === "string" && draft.length > 11; return { ...x, answer: fillOrDrop(a.answer), ...(drafted ? { drafted, changed: !same(a.answer, draft) } : {}) }; }).filter((a) => a && (typeof a === "string" || a.answer));
}
// What the honesty check may treat as true: never a draft nobody touched.
const sourceAnswers = (answers) => (answers || []).filter((a) => !a || !a.drafted || a.changed);

module.exports = { write, clean, fillOrDrop, mark, sourceAnswers, same };
