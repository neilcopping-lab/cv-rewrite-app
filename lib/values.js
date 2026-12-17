// Your values next to theirs (Neil, 16 Dec 2026: "the only thing missing is
// something about the candidate's personal values and soft skills versus the
// company's values").
//
// Where theirs come from: the advert, or whatever the person pastes from the
// company's website. We never guess a company's values. If we don't know them,
// the CV says what the person stands for and leaves it there.
//
// A value only goes on the CV with a real time they lived it. A value with no
// example is shown to the person in the app, so they can add one, and is never
// put on the CV as if it were true.
const FAMILIES = [
  ["honesty", "Honest", "honest honesty integrity truth truthful trust trusted transparent transparency open openness straight", "The time you told someone something they didn't want to hear"],
  ["people", "People first", "people care caring kind kindness compassion empathy family human wellbeing supportive", "Someone you looked after at work, and what you did"],
  ["respect", "Respect and inclusion", "respect respectful inclusion inclusive diversity diverse equality equity belong belonging fair fairness welcome welcoming dignity", "The time you made sure somebody was included"],
  ["customer", "Customers first", "customer customers client clients guest guests service hospitality patient patients resident residents visitor listen listening", "Something you changed because of what a customer said"],
  ["ownership", "Own it", "own ownership accountable accountability responsible responsibility initiative entrepreneurial proactive deliver reliable commitment", "Something you took on and saw through to the end"],
  ["courage", "Brave", "brave bravery courage courageous bold daring ambition ambitious challenge fearless", "A time you tried something nobody had tried there before"],
  ["growth", "Always learning", "learn learning grow growth develop development improve improving improvement curious curiosity potential opportunity progress", "Something you taught yourself, or helped someone else learn"],
  ["team", "One team", "team teamwork together collaborate collaboration collaborative partnership united", "A time you dropped what you were doing to help the team"],
  ["creative", "Creative", "creative creativity innovate innovation innovative ideas imagination original invention", "An idea of yours that got used"],
  ["quality", "Do it properly", "quality excellence excellent best standards pride proud craft passion passionate detail simplicity", "A job you did properly when nobody was checking"],
  ["community", "Part of the community", "community local society charity charitable giving volunteer volunteering", "Something you've done for where you live"],
  ["planet", "Look after the planet", "sustainable sustainability planet environment environmental green climate waste", "Something you did to cut waste or look after the environment"],
  ["results", "Get results", "results performance commercial profit winning win success efficient efficiency pace agile", "A result you're proud of, with the number if you know it"],
  ["safety", "Keep people safe", "safe safety safeguarding secure security", "A time you spotted a risk and did something about it"],
  ["fun", "Enjoy it", "fun joy happy happiness enjoy positive positivity energy enthusiasm enthusiastic", "A time you lifted everyone on a bad day"],
].map(([id, label, words, idea]) => ({ id, label, words: new Set(words.split(" ")), idea }));
const BY = new Map(FAMILIES.map((f) => [f.id, f]));
const one = (s, n = 400) => String(s == null ? "" : s).replace(/[\u0000-\u001f]+/g, " ").replace(/\s*[\u2014\u2013]\s*/g, ", ").replace(/\s+/g, " ").trim().slice(0, n);
const flat = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Which family is this value nearest to? "We own our mistakes" -> ownership.
function family(value) {
  let best = null, top = 0;
  const w = flat(value).split(" ").filter((x) => x.length > 2);
  for (const f of FAMILIES) {
    const n = w.reduce((t, x, i) => t + (f.words.has(x) || f.words.has(x.replace(/s$/, "")) ? 1 + (i === 0 ? 0.1 : 0) : 0), 0);
    if (n > top) { top = n; best = f; }
  }
  return best ? best.id : "";
}

// One value, tidied: "Own it: we take responsibility for..." -> "Own it".
function nameOf(line) {
  let x = one(line, 300).replace(/^[\s•●▪*\-\d.)]+/, "").trim();
  const m = /^([^:.]{2,48})[:.]\s+\S/.exec(x);
  if (m) x = m[1];
  x = x.replace(/^(?:and|we are|we're|we value|being)\s+/i, "").replace(/[.,;:!\s]+$/, "");
  return x ? x.charAt(0).toUpperCase() + x.slice(1) : "";
}
// What somebody typed or pasted, one value each. Lists come split by lines,
// bullets, semicolons or commas. A whole sentence with no list in it stays whole.
function split(text) {
  const t = String(text || "").replace(/\r/g, "");
  let parts = t.split(/\n+|\s*[•●▪]\s*|;/).map((x) => x.trim()).filter(Boolean);
  if (parts.length <= 1 || parts.every((x) => x.split(" ").length > 12)) parts = parts.flatMap((x) => (x.split(",").length > 1 && x.split(",").every((y) => y.trim().split(/\s+/).length <= 6) ? x.split(/,|\band\b(?=[^,]*$)/) : [x]));
  else parts = parts.flatMap((x) => (x.length < 90 && x.split(",").length > 2 ? x.split(",") : [x]));
  return clean(parts);
}
function clean(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).map((v) => nameOf(typeof v === "string" ? v : v && v.value)).filter((v) => v.length > 2 && v.length <= 60 && v.split(" ").length <= 9 && !seen.has(flat(v)) && seen.add(flat(v))).slice(0, 8);
}

// Values the advert states. `said` is what the AI spotted: kept only if those
// words really are in the advert. Then a plain look under an "Our values" line.
function fromAdvert(advert, said = []) {
  const a = ` ${flat(advert)} `;
  const out = (Array.isArray(said) ? said : []).map((v) => one(v, 60)).filter((v) => flat(v).length > 2 && a.includes(` ${flat(v)} `));
  const m = /(?:^|\n)[^\n]{0,40}\b(?:our (?:core )?values|values we live by|what we stand for|what we believe in)\b[^\n:]{0,30}:?[ \t]*([^\n]*)\n?((?:[^\n]*\n?){0,9})/i.exec(String(advert || ""));
  if (m) {
    const inline = m[1].trim(), rows = m[2].split("\n");
    if (inline.split(",").length > 1) out.push(...split(inline));
    const had = out.length; if (inline.split(",").length <= 1) for (const r of rows) { const x = r.trim(); if (!x) { if (out.length > had) break; continue; } const n = nameOf(x); if (n.split(" ").length <= 6 && (family(n) || /^[•●▪*-]/.test(x))) out.push(n); else if (out.length > had) break; }
  }
  return clean(out).map((value) => ({ value, theirs: true, family: family(value) }));
}

// What the person gave us at step 2: theirs and their own, each with the time
// they lived it, if they told us one.
function cleanValues(list) {
  const { fillOrDrop, same } = require("./drafts"), seen = new Set();
  return (Array.isArray(list) ? list : []).map((v) => { const value = nameOf(v && v.value); const why = one(fillOrDrop(v && v.why), 400), ours = !!(v && v.draft && why && same(v.why, v.draft)); return { value, theirs: !!(v && v.theirs), why, family: family(value), ...(ours ? { drafted: true } : {}) }; })
    .filter((v) => v.value.length > 2 && (v.theirs || v.why.length >= 12) && !seen.has(flat(v.value)) && seen.add(flat(v.value))).slice(0, 10);
}
// A draft of ours they never touched can't vouch for itself (see lib/drafts.js).
const asAnswers = (values, { proof = false } = {}) => { const w = (values || []).filter((v) => v.why && !(proof && v.drafted)); return w.length ? [{ question: "Times I've lived these values", answer: w.map((v) => `${v.value}: ${v.why}`).join("\n") }] : []; };

const PICKS = ["honesty", "people", "customer", "ownership", "respect", "growth", "quality", "creative", "team", "community"].map((id) => ({ id, value: BY.get(id).label, idea: BY.get(id).idea }));
const idea = (value) => (BY.get(family(value)) || { idea: "A time you did this at work, and what came of it" }).idea;

// For the app only: which of their values still have no example.
function report(cv, values) {
  const theirs = (values || []).filter((v) => v.theirs), have = new Map((cv.values || []).map((v) => [flat(v.value), v]));
  return theirs.map((v, i) => ({ index: i, value: v.value, idea: idea(v.value), ok: have.has(flat(v.value)), proof: (have.get(flat(v.value)) || {}).proof || "" }));
}

module.exports = { FAMILIES, PICKS, family, split, clean, nameOf, fromAdvert, cleanValues, asAnswers, idea, report, flat };
