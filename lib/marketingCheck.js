// The marketing check (Neil, 16 Dec 2026: "remember it's a marketing document").
//
// Eight. Seven old, well-known marketing ideas, each turned into a plain question we
// can answer from the CV itself. No AI, and nothing here ever goes on the CV.
// It's a second pair of eyes, so every "worth a look" says exactly what we saw
// and where to change it.
const cliches = require("./cliches");
const { sentences } = require("./readability");
const { opening } = require("./standout");
const status = (m) => m.status || "strong";
// Abbreviations most people know. Anything else needs spelling out.
const KNOWN = new Set("UK US EU HR IT PR TV AI CV HND OND BTEC GCSE BA BSC MA MSC MBA PHD NVQ NHS BBC VAT CEO MD PA GP RAF LTD PLC LLP CRM DBS HGV LGV FA FC OK USA VIP CPR DIY FAQ PC DJ ID".split(" "));
function insider(line, names) {
  return [...new Set((String(line).match(/\b[A-Z][A-Z&]{1,5}\b/g) || []).filter((x) => !KNOWN.has(x) && !names.includes(x.toLowerCase())))];
}
const words = (s) => String(s || "").trim().split(/\s+/).filter(Boolean).length;
const YEAR = /\b(?:19|20)\d\d\b/g;
// Does the line say what changed? A figure, or a word that only goes with a result.
const OUTCOME = /\b(grew|grown|cut|saved?|won|raised|increas\w+|reduc\w+|doubled|trebled|tripled|halved|improved|lifted|beat|exceed\w+|award\w*|fewer|faster|first|so that|which meant|meant that|meaning|led to|result\w*|kept|stopped|still used|top \w+)\b/i;
const changed = (t) => OUTCOME.test(t) || /\d/.test(String(t).replace(YEAR, ""));
// Openings anybody could have written.
const GENERIC = /^(?:i(?:'m| am) )?(?:an? )?(?:(?:highly|hugely|very|extremely) )?(?:experienced|motivated|dedicated|passionate|dynamic|enthusiastic|hard.?working|professional|skilled|driven|results|reliable|conscientious|accomplished|versatile)\b/i;

function run(cv, report, layout, advert = "") {
  cv = cv || {};
  const out = [], add = (id, idea, from, ok, title, text, extra = {}) => out.push({ id, idea, from, ok: !!ok, title, text, ...extra });
  const lead = (sentences(cv.personalStatement || "")[0] || "").trim(), n = words(lead);
  const hits = cliches.detect ? cliches.detect(cv.personalStatement || "") : [];
  const jobs = cv.experience || [], rows = cv.skillsMatch || [], gaps = rows.filter((m) => status(m) === "gap" || status(m) === "partial");

  // 1. One promise
  const generic = GENERIC.test(lead), long = n > 28;
  add("promise", "One clear promise", "Rosser Reeves, Reality in Advertising, 1961", lead && !generic && !long && !hits.length, "Could only you have written your opening line?",
    !lead ? "There's no opening line yet. It's the first thing they read." : generic ? "It starts the way thousands of others do. Open with something only you could say." : hits.length ? "There's a stock phrase in your opening. Say it in your own words." : long ? `It's ${n} words. The big designs set it as a headline, so aim for 20 or so.` : `It's yours, and it's short enough to remember.`,
    { go: "statement", quote: lead });

  // 2. Know your customer
  const total = (report && report.total) || 0, met = total ? report.strong + report.partial : 0;
  if (total) add("customer", "Know your customer", "Theodore Levitt, Marketing Myopia, Harvard Business Review, 1960", met >= total / 2, "Is it about what they need?",
    met >= total / 2 ? `You answer ${met} of the ${total} things they've asked for.` : `You answer ${met} of the ${total} things they've asked for. Start with the ones worth the most.`, { go: "match" });

  // 3. Benefits, not features
  const all = [];
  jobs.forEach((r, i) => ["responsibilities", "achievements"].forEach((k) => (r[k] || []).forEach((t, j) => all.push({ t, i, path: `experience.${i}.${k}.${j}`, ok: k === "achievements" || changed(t), short: r.level === "short" }))));
  const main = all.filter((x) => !x.short), good = main.filter((x) => x.ok).length, flat = main.filter((x) => !x.ok).sort((a, b) => a.i - b.i);
  const newest = main.filter((x) => x.i === 0), ok3 = main.length > 0 && good / main.length >= 0.4 && (!newest.length || newest.some((x) => x.ok));
  add("benefit", "Benefits, not features", "Levitt again: people want the hole, not the drill", ok3, "Does each line say what changed?",
    !main.length ? "There are no lines under your jobs yet." : ok3 ? `${good} of your ${main.length} main lines say what changed because you were there.` : newest.length && !newest.some((x) => x.ok) ? "Your latest job says what you do, but not what's different because you do it." : `Only ${good} of your ${main.length} main lines say what changed. Ask "so what?" of the rest.`,
    { go: "line", lines: ok3 ? [] : flat.slice(0, 3).map((x) => ({ text: x.t, path: x.path })) });

  // The stranger test: a name or a set of letters only insiders know.
  // Letters in the advert are fine: they wrote them, so they know them.
  const names = String(advert).toLowerCase() + " " + jobs.map((r) => `${r.company} ${r.title}`).join(" ").toLowerCase() + " " + (cv.education || []).map((e) => `${e.qualification} ${e.institution}`).join(" ").toLowerCase();
  const shown = new Map([...all.map((x) => [x.t, x.path]), ...(cv.words || []).map((w, i) => [w.why, `words.${i}.why`]), ...(cv.skills || []).map((x, i) => [x.proof, `skills.${i}.proof`]), ...rows.map((x, i) => [x.proof, `skillsMatch.${i}.proof`])].filter(([x]) => x));
  const odd = new Map();
  ((cv.read && cv.read.unclear) || []).forEach((u) => { if (shown.has(u.line)) odd.set(u.line, u.ask); });
  (cv.words || []).forEach((w) => { if (w.ask) odd.set(w.why, w.ask); });
  shown.forEach((path, line) => { const x = insider(line, names); if (x.length && !odd.has(line)) odd.set(line, `What does ${x[0]} stand for?`); else if (words(line) < 3 && !odd.has(line)) odd.set(line, "What happened, and what came of it?"); });
  add("stranger", "Write for someone who's never met you", "David Ogilvy's advice on headlines: no tricks, because people read too fast to work out what you mean", !odd.size, "Would a stranger know what you mean?",
    odd.size ? `${odd.size === 1 ? "One line needs" : odd.size + " lines need"} a bit more. Names and letters that meant plenty at your old place mean nothing at the next one.` : "Every line makes sense to someone who's never worked where you did.",
    { go: "line", lines: [...odd].slice(0, 4).map(([text, ask]) => ({ text, ask: ask || "What does this mean?", path: shown.get(text) })) });

  // 4. Proof from other people
  const said = (cv.testimonials || []).length, own = (cv.words || []).length;
  add("proof", "Proof from other people", "Robert Cialdini, Influence: The Psychology of Persuasion", said, "Does anyone else back you up?",
    said ? `Yes. ${said === 1 ? "One person speaks" : said + " people speak"} up for you in their own words.` : own ? "You've said what you're like, with reasons. One line from a boss, client or workmate would say it better." : "Not yet. Find one line from a boss, client or workmate. LinkedIn is a good place to look.", { go: "others" });

  // 5. A small flaw, after the good news
  const bare = gaps.filter((m) => !m.plan), missing = report ? (report.rows || []).filter((r) => r.status === "gap" && !r.owned).length : 0;
  const order = (layout && layout.order) || [], early = gaps.length && order.includes("gaps") && order.includes("experience") && order.indexOf("gaps") < order.indexOf("experience");
  add("honest", "Admit the small flaw, after the good news", "Ein-Gar, Shiv and Tormala, Journal of Consumer Research, 2012", gaps.length ? !bare.length && !early : !missing, "Are you straight about what you haven't done?",
    early ? "Your gaps come before your experience. Move them down: owning up works once they already like what they see." : bare.length ? `You've owned up to ${bare.length === 1 ? `"${bare[0].requirement}"` : bare.length + " gaps"}, but not how you'd close ${bare.length === 1 ? "it" : "them"}. Add your plan.` : gaps.length ? "You say what you haven't done and how you'd get there." : missing ? `The advert asks for ${missing === 1 ? "something" : missing + " things"} you haven't mentioned. Say so, and say how you'd close the gap, before they spot it.` : "Nothing big is missing, so there's nothing to own up to.", { go: "match" });

  // 6. The headline does the work: is page one saying anything?
  const rest = words(cv.personalStatement) - n, intent = opening(cv).intent;
  add("headline", "Win attention first", "AIDA: attention, interest, desire, action, credited to E. St. Elmo Lewis, around 1898", lead && rest >= 20 && rest <= 110 && intent, "Does it say what you'd do for them?",
    rest < 20 ? "Your opening stops too soon. Say why you suit this job, what you stand for and what you'd set out to do." : rest > 110 ? `Your opening runs to ${rest + n} words. Cut it to under 120 and it'll get read.` : !intent ? "It says who you are, but not what you'd set out to do. Most personal statements only look back, which is why they all sound the same. Finish with what you'd want to have done six months in." : "It says who you are, then what you'd set out to do here.", { go: "statement" });

  // 7. Ask for the next step
  const c = (cv.header && cv.header.contacts) || {};
  add("action", "Make the next step easy", "The last A in AIDA: action", c.email && c.phone, "Can they reach you in one press?",
    c.email && c.phone ? "Your email and phone are there, and the Stand out designs end with one-press replies." : `There's no ${!c.email && !c.phone ? "email or phone number" : c.email ? "phone number" : "email address"} on your CV. Add one, so a yes is easy to send.`, { go: c.email && c.phone ? "" : "start" });
  return { items: out, working: out.filter((x) => x.ok).length, total: out.length };
}

module.exports = { run, changed, GENERIC };
