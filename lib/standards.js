// What good looks like (Neil, 16 Dec 2026). "If there's white space on a page,
// we should be filling it with words that sell us."
//
// The bar is his own Driver Require CV, the one an employer praised: three full
// pages, every ask in the advert answered, every job that matters backed up,
// and nothing strong left behind. These are counted, not judged, so they're the
// same for everyone. Where a CV falls short we first look in what they've
// already given us (cvWriter.topUp), and only then ask.
const { sentences } = require("./readability");
const values = require("./values");
const count = (s) => String(s || "").trim().split(/\s+/).filter((w) => /[A-Za-z0-9£]/.test(w)).length;
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9£%]+/g, " ").trim();
const RESULT = /£\s?\d|\d\s?%|\b(?:grew|won|cut|saved|raised|doubled|launched|opened|built|award(?:ed)?|top \w+|first|named|reduced|increased|improved|turned)\b/i;
const HOLDER = /\b(?:goes here|tbc|lorem ipsum|x{3,})\b|\[(?:missing|[a-z ]{3,30})\]/i;
const LINES = 3, PROOF = 12, ANSWER = 7;

// £ and % figures, written one way: "£500,000" and "£500k" are the same claim.
function figures(text) {
  const out = new Map();
  for (const m of String(text || "").matchAll(/£\s?(\d[\d,.]*)\s?(k|m|bn|thousand|million|billion)?\b|(\d[\d.]*)\s?(?:%|per ?cent\b)/gi)) {
    const unit = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, bn: 1e9, billion: 1e9 }[(m[2] || "").toLowerCase()] || 1;
    const key = m[3] ? `${parseFloat(m[3])}%` : `£${Math.round(parseFloat(m[1].replace(/,/g, "")) * unit)}`;
    if (!/NaN/.test(key) && !out.has(key)) out.set(key, { said: m[0].replace(/[.,]$/, ""), at: m.index });
  }
  return out;
}
// The line a figure sat in, so the person can see what we mean.
function around(text, at) {
  const t = String(text), from = Math.max(t.lastIndexOf("\n", at), t.lastIndexOf(". ", at) + 1, 0), ends = [t.indexOf("\n", at), t.indexOf(". ", at)].filter((x) => x > 0);
  return t.slice(from, ends.length ? Math.min(...ends) : undefined).replace(/\s+/g, " ").replace(/^[\s•\-*]+/, "").trim().slice(0, 170);
}
const textOf = (cv) => [cv.personalStatement, ...(cv.experience || []).flatMap((r) => [r.title, r.company, ...(r.responsibilities || []), ...(r.achievements || [])]), ...(cv.skills || []).flatMap((s) => [s.skill, s.proof]),
  ...(cv.skillsMatch || []).flatMap((m) => [m.requirement, m.proof, m.plan]), ...(cv.words || []).flatMap((w) => [w.claim || w.word, w.why, w.means]), ...(cv.values || []).map((v) => v.proof), ...(cv.testimonials || []).map((t) => t.quote), ...(cv.interests || []), ...(cv.education || []).map((e) => e.qualification)].filter(Boolean).join("\n");

// fill: how full each page is, 0 to 1, from the finished PDF (optional).
function check(cv, { cvText = "", report = null, fill = null, values: told = null } = {}) {
  cv = cv || {};
  const out = [], add = (id, title, ok, text, fix = []) => out.push({ id, title, ok: !!ok, text, fix: ok ? [] : fix.slice(0, 4) });
  const jobs = cv.experience || [], lines = (r) => [...(r.responsibilities || []), ...(r.achievements || [])], whole = textOf(cv);

  // 1. No white space that could be selling them
  if (fill && fill.length) {
    const gaps = fill.map((f, i) => ({ f, n: i + 1 })).filter((x) => x.f < (x.n === fill.length ? 0.62 : 0.8));
    add("space", "Every page is working for you", !gaps.length, gaps.length ? `Page ${gaps.map((x) => x.n).join(" and page ")} ${gaps.length > 1 ? "have" : "has"} white space. Fill it with words that sell you, starting with the jobs and answers below.` : "The pages are full, and they're full of you.");
  }
  // 2. Every ask in the advert gets an answer
  const asks = (report && report.rows) || [], rows = cv.skillsMatch || [], thin = rows.filter((m) => count(`${m.proof} ${m.plan || ""}`) < ANSWER);
  const has = (q) => rows.some((m) => { const a = new Set(norm(m.requirement).split(" ").filter((w) => w.length > 3)), b = norm(q).split(" ").filter((w) => w.length > 3); return b.length && b.filter((w) => a.has(w)).length / Math.min(b.length, a.size || 1) >= 0.5; });
  if (asks.length) {
    const open = asks.map((r, i) => ({ ...r, i })).filter((r) => !has(r.requirement));
    const n = asks.length - open.length;
    add("answers", "Every ask in the advert gets an answer", n >= asks.length * 0.8 && !thin.length, open.length ? `${n} of ${asks.length} are answered on your CV. If you can do it, prove it. If you can't yet, say so and say how you'd get there.` : thin.length ? `${thin.length === 1 ? "One answer is" : thin.length + " answers are"} too short to prove anything: ${thin.slice(0, 2).map((m) => `"${m.requirement}"`).join(" and ")}. Say where, and what came of it.` : "All of them.",
      open.map((r) => ({ kind: "match", index: r.i, label: r.requirement, ask: "Where have you done this, or the closest thing to it, and what came of it?" })));
  }
  // 3. Every job that matters is backed up
  const matter = jobs.map((r, i) => ({ r, i })).filter(({ r }) => r.level !== "short" && r.relevance !== "low");
  const weak = matter.map((x) => ({ ...x, n: lines(x.r).length, won: lines(x.r).some((t) => RESULT.test(t)) || (x.r.achievements || []).length > 0 })).filter((x) => x.n < LINES || !x.won);
  add("jobs", "Every job that matters is backed up", !weak.length, weak.length ? `${weak.length} of ${matter.length} need more. Aim for at least ${LINES} points a job, and one thing that changed because you were there.` : "Each one has enough behind it, and a result.",
    weak.sort((a, b) => ({ high: 0 }[a.r.relevance] ?? 1) - ({ high: 0 }[b.r.relevance] ?? 1) || a.n - b.n).map(({ r, i, n, won }) => ({ kind: "role", index: i, label: [r.title, r.company].filter(Boolean).join(", "), ask: n < LINES ? `${n === 1 ? "Only one point" : n + " points"} so far. What did you run, build, fix or win there? How many people, places or pounds?` : "What changed because you were there? A number helps." })));
  // 4. Nothing strong left behind
  const now = figures(whole), lost = [...figures(cvText)].filter(([k]) => !now.has(k)).map(([, v]) => ({ kind: "lost", label: v.said, text: around(cvText, v.at) }));
  if (figures(cvText).size) add("lost", "Nothing strong got left behind", !lost.length, lost.length ? `${lost.length === 1 ? "One figure" : lost.length + " figures"} from your old CV ${lost.length === 1 ? "isn't" : "aren't"} on this one. If ${lost.length === 1 ? "it helps" : "they help"}, put ${lost.length === 1 ? "it" : "them"} back.` : "Every figure from your old CV made it across.", lost);
  // 5. Skills come with proof
  const bare = (cv.skills || []).filter((s) => count(s.proof) < PROOF);
  add("skills", "Skills come with proof", (cv.skills || []).length >= 5 && bare.length <= 1, (cv.skills || []).length < 5 ? `You've got ${(cv.skills || []).length}. Five or six is about right, each with where and what came of it.` : bare.length > 1 ? `${bare.length} of them need a fuller example: ${bare.slice(0, 3).map((s) => s.skill).join(", ")}.` : "Each one says where, and what came of it.", [{ kind: "skills", index: 0, label: "Your key skills", ask: "What are you good at that this job needs, and when did you last prove it?" }]);
  // Theirs next to yours. Only when we know what the company stands for.
  const theirs = told ? values.report(cv, told) : [];
  if (theirs.length) {
    const open = theirs.filter((v) => !v.ok), ok = theirs.length - open.length;
    add("values", "Your values meet theirs", ok >= Math.min(3, theirs.length), `You've got a real example for ${ok} of the ${theirs.length} things they say they stand for.${open.length ? " The rest stay off your CV until there's one behind them." : ""}`, open.map((v) => ({ kind: "values", index: v.index, label: v.value, ask: `${v.idea}. What happened?` })));
  }
  // 6. It says enough
  const n = count(whole), want = Math.min(900, 260 + 110 * jobs.length);
  add("enough", "It says enough to sell you", n >= want, n >= want ? `About ${n} words.` : `About ${n} words, and ${jobs.length === 1 ? "one job" : jobs.length + " jobs"} like yours can fill ${want} or more without padding.`, n >= want ? [] : [{ kind: "statement", index: 0, label: "Your statement of intent", ask: "What's the one thing you want them to remember, and what would you want to have done six months in?" }]);
  // 7. Finished, and said once
  const holder = sentences(whole.replace(/\n/g, ". ")).find((x) => HOLDER.test(x)), seen = new Map(), twice = [];
  jobs.forEach((r) => lines(r).forEach((t) => { const k = norm(t); if (k.length > 20 && seen.has(k)) twice.push(t); seen.set(k, 1); }));
  add("finished", "It's finished, and says things once", !holder && !twice.length, holder ? `There's a gap still waiting for words: "${holder.trim().slice(0, 90)}"` : twice.length ? `This line is on there twice: "${twice[0].slice(0, 110)}"` : "No gaps, no repeats.");
  return { items: out, met: out.filter((x) => x.ok).length, total: out.length };
}
module.exports = { check, figures, around, textOf, count, LINES, PROOF };
