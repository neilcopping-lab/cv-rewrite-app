// The questions about the PERSON, asked first at step 2 (Neil, 16 Dec 2026).
//
// The opening of the CV is a statement of intent, not a "personal statement".
// Those all sound the same because they look back and describe. This one is a
// Pitch Sandwich, the way the Interview Prep Field Guide teaches it, with
// somewhere to go: Connect (the human you), Fit (why you suit this job), Values
// (what you stand for and how it shows), Intent (what you'd set out to do
// here). A CV almost never holds the first or the last two, so we ask.
//
// Every question also carries "ideas": the sort of thing that might count, to
// jog a memory. Tapping one starts a line ("Ran the village fete: ") for the
// person to finish. An idea nobody finished is thrown away here, so a tap on
// its own can never put something untrue on a CV.
//
// "One thing" comes first (the marketing idea of a single promise). A good one
// becomes the opening line, which is the biggest thing on the Stand out designs.
const ABOUT_YOU = [
  { id: "me_promise", section: "Your one thing", about: true,
    question: "If they only remember one thing about you tomorrow, what should it be?",
    ideas: ["I'm the one who", "I started out", "Nobody else here will have", "People come to me when", "I've spent my life", "What I'm proudest of"] },
  { id: "me_human", section: "About you", about: true,
    question: "Away from your job title, what would you like people to know about you?",
    ideas: ["How I got into this", "What I do at weekends", "My first ever job", "Something I make or fix", "Who I look after", "What friends ask me for help with"] },
  { id: "me_values", section: "About you", about: true,
    question: "What matters to you at work, and how does it show in what you do day to day?",
    ideas: ["I tell people the truth, even when", "I stick up for", "I always make time for", "People always get", "I'd rather lose a sale than", "When things go wrong, I"] },
  { id: "me_others", section: "As others see you", about: true,
    question: "What do clients, customers or workmates say about you? What do they come to you for?",
    ideas: ["Clients come back to me because", "My boss always gave me", "The team come to me when", "If I left, they'd miss", "The nicest thing a customer said", "People thank me for"] },
  { id: "me_intent", section: "Your intent", about: true,
    question: "Say you got this job. What would you want to have sorted, changed or started six months in?",
    ideas: ["The first thing I'd do is", "I'd want the team to", "I'd want customers to", "I'd fix", "I'd like to bring", "I want to learn"] },
  { id: "me_why", section: "About you", about: true,
    question: "Why this job? Add anything practical too: where you live, driving licence, when you can start.",
    ideas: ["The bit of the advert that got me", "I already use or love", "It's close to home, I'm in", "I can start", "It's a chance to get back to"] },
];

const flat = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

// Tidy a list of ideas from the AI: short, no dashes, no repeats, no more than 6.
function cleanIdeas(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : [])
    .map((t) => String(t == null ? "" : t).replace(/\s*[—–]\s*/g, ", ").replace(/["<>]/g, "").replace(/\s+/g, " ").replace(/[\s.:;,]+$/, "").trim())
    .filter((t) => t.length > 3 && t.length <= 90 && !seen.has(flat(t)) && seen.add(flat(t)))
    .slice(0, 6);
}

// Take out any idea line the person tapped but never finished.
function dropUnfinished(answer, ideas) {
  const bare = new Set((ideas || []).map(flat));
  return String(answer || "").split(/\r?\n/).filter((l) => !bare.has(flat(l))).join("\n").trim();
}

function ideasById(questions) {
  const q = questions || {};
  return new Map([...(q.aboutYou || []), ...(q.priorityQuestions || []), ...(q.gapQuestions || []), ...(q.sectionQuestions || [])].map((x) => [x.id, x.ideas || []]));
}
function cleanAnswers(answers, questions) {
  const by = ideasById(questions);
  return (answers || []).map((a) => (a && typeof a === "object" && by.has(a.id) ? { ...a, answer: dropUnfinished(a.answer, by.get(a.id)) } : a))
    .filter((a) => a && (typeof a === "string" || a.answer));
}

module.exports = { ABOUT_YOU, cleanIdeas, dropUnfinished, cleanAnswers };
