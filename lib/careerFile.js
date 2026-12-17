// Your career file (Neil, 16 Dec 2026): "store all the information that is used
// when you rewrite a CV so it can all be used in future CVs ... so that the user
// doesn't have to rewrite again or try and find the stored content".
//
// One place, in the person's own account, for everything they've given us while
// making CVs: the CVs themselves, their answers, lines they changed, skills,
// values, turning points and what people have said about them. The next rewrite
// reads all of it before deciding what's missing, and drafts the answers.
//
// The rules:
//   - Off until the person switches it on. They can read it, take anything out,
//     or empty it, whenever they like, and it goes when their account does.
//   - Only their own words go in. A draft we wrote is kept only once they've
//     changed it or used it on a CV they confirmed.
//   - Their name and contact details are taken out again by the identity shield
//     before anything is sent to the AI, as with everything else.
const { flat } = require("./values");
const one = (s, n) => String(s == null ? "" : s).replace(/\u0000/g, "").replace(/[ \t]+/g, " ").trim().slice(0, n);
const line = (s, n) => one(String(s == null ? "" : s).replace(/\s+/g, " "), n);
const arr = (a) => (Array.isArray(a) ? a : []);
const LIMITS = { cvs: 12, cvText: 24000, answers: 160, jobs: 40, lines: 30, quotes: 12, list: 40 };
const KINDS = ["uploaded", "written"];

const words = (s) => new Set(flat(s).split(" ").filter((w) => w.length > 3));
function alike(a, b) { const x = words(a), y = words(b); if (!x.size || !y.size) return flat(a) === flat(b) ? 1 : 0; let n = 0; x.forEach((w) => { if (y.has(w)) n++; }); return n / Math.min(x.size, y.size); }
// Is this the same line, said slightly differently? Different figures never match.
const figs = (s) => (String(s).match(/\d[\d,.]*/g) || []).map((x) => x.replace(/[.,]$/, "")).sort().join("|");
const same = (a, b) => figs(a) === figs(b) && alike(a, b) >= 0.8;

const EMPTY = () => ({ v: 1, on: false, cvs: [], answers: [], jobs: [], skills: [], words: [], values: [], moments: [], quotes: [], interests: [], education: [], openings: [] });

// Whatever comes out of the database or off a page, in a shape we trust.
function normalise(d) {
  d = d && typeof d === "object" ? d : {};
  const at = (x) => (/^\d{4}-\d\d-\d\d/.test(x || "") ? String(x).slice(0, 10) : "");
  return {
    v: 1, on: d.on === true, since: at(d.since),
    cvs: arr(d.cvs).map((c) => ({ id: line(c && c.id, 24), at: at(c && c.at), kind: KINDS.includes(c && c.kind) ? c.kind : "uploaded", title: line(c && c.title, 120), text: one(c && c.text, LIMITS.cvText) })).filter((c) => c.id && c.text.length > 40).slice(0, LIMITS.cvs),
    answers: arr(d.answers).map((a) => ({ id: line(a && a.id, 24), at: at(a && a.at), topic: line(a && a.topic, 120), q: line(a && a.q, 400), a: one(a && a.a, 2500) })).filter((a) => a.id && a.a).slice(0, LIMITS.answers),
    jobs: arr(d.jobs).map((j) => ({ title: line(j && j.title, 160), company: line(j && j.company, 160), dates: line(j && j.dates, 80), lines: arr(j && j.lines).map((x) => line(x, 400)).filter(Boolean).slice(0, LIMITS.lines) })).filter((j) => j.title || j.company).slice(0, LIMITS.jobs),
    skills: arr(d.skills).map((x) => ({ skill: line(x && x.skill, 80), proof: line(x && x.proof, 400) })).filter((x) => x.skill && x.proof).slice(0, LIMITS.list),
    words: arr(d.words).map((x) => ({ word: line(x && x.word, 40), why: line(x && x.why, 300) })).filter((x) => x.word && x.why).slice(0, LIMITS.list),
    values: arr(d.values).map((x) => ({ value: line(x && x.value, 60), why: line(x && x.why, 400) })).filter((x) => x.value && x.why).slice(0, LIMITS.list),
    moments: arr(d.moments).map((x) => ({ when: line(x && x.when, 18), what: line(x && x.what, 90) })).filter((x) => x.what).slice(0, LIMITS.list),
    quotes: arr(d.quotes).map((x) => ({ quote: line(x && x.quote, 700), name: line(x && x.name, 80), role: line(x && x.role, 140) })).filter((x) => x.quote && x.name).slice(0, LIMITS.quotes),
    interests: arr(d.interests).map((x) => line(x, 200)).filter(Boolean).slice(0, LIMITS.list),
    education: arr(d.education).map((x) => line(x, 300)).filter(Boolean).slice(0, LIMITS.list),
    openings: arr(d.openings).map((x) => line(x, 1200)).filter(Boolean).slice(0, 5),
  };
}
const hasContent = (f) => !!(f && (f.cvs.length || f.answers.length || f.jobs.length));

const id = (s) => { let h = 5381; for (const c of String(s)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
// Two names for the same job: "Whitbread, Premier Inn" and "Premier Inn (Whitbread)".
const sameJob = (a, b) => { const y = (s) => (String(s).match(/\b(?:19|20)\d\d\b/g) || [])[0] || ""; const co = alike(a.company, b.company), ti = alike(a.title, b.title); return (a.company || b.company ? co >= 0.5 : true) && ti >= 0.5 && (!y(a.dates) || !y(b.dates) || y(a.dates) === y(b.dates)); };

// Newest first, and never the same thing twice.
function put(list, item, isSame, max) { const at = list.findIndex((x) => isSame(x, item)); if (at >= 0) list.splice(at, 1); list.unshift(item); if (list.length > max) list.length = max; }

// Keep a CV. The same words never go in twice, whatever it's called.
function addCv(file, { kind, at = "", title = "", text = "", key }) {
  const f = normalise(file), t = one(text, LIMITS.cvText), k = flat(t).slice(0, 6000);
  if (t.length <= 40 || f.cvs.some((c) => flat(c.text).slice(0, 6000) === k)) return f;
  put(f.cvs, { id: id((kind === "written" ? "w" : "u") + (key || k)), at, kind, title: line(title, 120), text: t }, (a, b) => a.id === b.id, LIMITS.cvs);
  return f;
}
// Take in what this session knows. Returns the file, updated.
function learn(file, st, { now = new Date(), cvToText } = {}) {
  let f = normalise(file); const at = now.toISOString().slice(0, 10), cv = st.cv;
  if (st.cvText) f = addCv(f, { kind: "uploaded", at, title: "The CV you gave us", text: st.cvText });
  if (cv && (cv.experience || []).length && cvToText) {
    const title = line((String(st.advertText || "").match(/[^\n]{4,120}/) || [""])[0], 120);
    f = addCv(f, { kind: "written", at, title: title || "A CV we wrote together", text: cvToText(cv), key: flat(st.advertText).slice(0, 2000) }); // one per advert, the latest
  }
  for (const a of st.answers || []) {
    if (!a || !a.answer || a.library || (a.drafted && !a.changed && !cv)) continue;
    const topic = line(a.topic || a.id || a.question, 120), item = { id: id(topic + flat(a.answer).slice(0, 300)), at, topic, q: line(a.question, 400), a: one(a.answer, 2500) };
    // A fuller answer to the same thing replaces the old one. A different one sits beside it.
    put(f.answers, item, (x, y) => x.id === y.id || (x.topic === y.topic && (same(x.a, y.a) || flat(y.a).includes(flat(x.a)))), LIMITS.answers);
  }
  const roles = [...((st.record && st.record.roles) || []).map((r) => ({ title: r.title, company: r.company, dates: r.dates, lines: [] })), ...((cv && cv.experience) || []).map((r) => ({ title: r.title, company: r.company, dates: r.dates, lines: [...(r.achievements || []), ...(r.responsibilities || [])] }))];
  for (const r of roles.reverse()) {
    if (!(r.title || r.company)) continue;
    const was = f.jobs.find((j) => sameJob(j, r)), lines = [...r.lines];
    (was ? was.lines : []).forEach((l) => { if (!lines.some((x) => same(x, l))) lines.push(l); });
    put(f.jobs, { title: line(r.title, 160), company: line(r.company, 160), dates: line(r.dates || (was && was.dates), 80), lines: lines.map((x) => line(x, 400)).slice(0, LIMITS.lines) }, sameJob, LIMITS.jobs);
  }
  const key = (k) => (a, b) => flat(a[k]) === flat(b[k]);
  if (cv) {
    [...(cv.skills || [])].reverse().forEach((s) => s.skill && s.proof && put(f.skills, { skill: line(s.skill, 80), proof: line(s.proof, 400) }, key("skill"), LIMITS.list));
    [...(cv.interests || [])].reverse().forEach((x) => put(f.interests, line(x, 200), (a, b) => alike(a, b) >= 0.8, LIMITS.list));
    [...(cv.education || [])].reverse().forEach((e) => put(f.education, line([e.qualification, e.institution, e.dates, e.grade].filter(Boolean).join(", "), 300), (a, b) => alike(a, b) >= 0.8, LIMITS.list));
    if (cv.personalStatement) put(f.openings, line(cv.personalStatement, 1200), (a, b) => flat(a) === flat(b), 5);
    [...(cv.values || [])].reverse().forEach((v) => v.value && v.proof && put(f.values, { value: line(v.value, 60), why: line(v.proof, 400) }, key("value"), LIMITS.list));
  }
  const o = st.others || {};
  [...(o.words || [])].reverse().forEach((w) => w.word && w.why && put(f.words, { word: line(w.word, 40), why: line(w.why, 300) }, key("word"), LIMITS.list));
  [...(o.values || [])].reverse().forEach((v) => v.value && v.why && put(f.values, { value: line(v.value, 60), why: line(v.why, 400) }, key("value"), LIMITS.list));
  [...(o.moments || [])].reverse().forEach((m) => m.what && put(f.moments, { when: line(m.when, 18), what: line(m.what, 90) }, key("what"), LIMITS.list));
  [...(o.testimonials || [])].reverse().forEach((t) => t.quote && t.name && put(f.quotes, { quote: line(t.quote, 700), name: line(t.name, 80), role: line(t.role, 140) }, key("quote"), LIMITS.quotes));
  return normalise(f);
}

// Everything we know, as plain text, most useful first. Never includes other
// people's words: those are never sent to the AI.
function asText(file, max = 40000) {
  const f = normalise(file), out = [], add = (h, rows) => { const r = rows.filter(Boolean); if (r.length) out.push(`${h}\n${r.join("\n")}`); };
  add("THEIR EARLIER ANSWERS", f.answers.map((a) => `Q: ${a.q || a.topic}\nA: ${a.a}`));
  add("JOBS, WITH EVERY LINE THEY'VE USED BEFORE", f.jobs.map((j) => `${[j.title, j.company, j.dates].filter(Boolean).join(" | ")}\n${j.lines.map((l) => "- " + l).join("\n")}`));
  add("SKILLS THEY'VE PROVED", f.skills.map((s) => `- ${s.skill}: ${s.proof}`));
  add("WHAT THEY'RE LIKE, AND A TIME THEY SHOWED IT", f.words.map((w) => `- ${w.word}: ${w.why}`));
  add("VALUES THEY'VE LIVED", f.values.map((v) => `- ${v.value}: ${v.why}`));
  add("TURNING POINTS", f.moments.map((m) => `- ${[m.when, m.what].filter(Boolean).join(": ")}`));
  add("EDUCATION", f.education.map((x) => "- " + x)); add("INTERESTS", f.interests.map((x) => "- " + x));
  add("HOW THEY'VE INTRODUCED THEMSELVES", f.openings.map((x) => "- " + x));
  f.cvs.filter((c) => c.kind === "uploaded").forEach((c) => out.push(`AN EARLIER CV${c.at ? ` (${c.at})` : ""}\n${c.text}`));
  return out.join("\n\n").slice(0, max);
}
// As something the writer and the honesty check can read alongside the CV.
const asAnswers = (file) => { const t = file && hasContent(normalise(file)) ? asText(file) : ""; return t ? [{ question: "From my career file: my earlier CVs and answers", answer: t, library: true }] : []; };

// For the person: a short, plain list of what's in there.
const counts = (f) => ({ cvs: f.cvs.length, answers: f.answers.length, jobs: f.jobs.length, lines: f.jobs.reduce((n, j) => n + j.lines.length, 0), skills: f.skills.length, values: f.values.length, quotes: f.quotes.length });
// Take one thing out. kind is the list, key is its id or place.
function forget(file, kind, key) {
  const f = normalise(file);
  if (kind === "all") return { ...EMPTY(), on: f.on };
  if (!Array.isArray(f[kind])) return f;
  if (kind === "cvs" || kind === "answers") f[kind] = f[kind].filter((x) => x.id !== key);
  else if (kind === "lines") return f;
  else f[kind].splice(Number(key), 1);
  return f;
}
function forgetLine(file, job, text) { const f = normalise(file), j = f.jobs[Number(job)]; if (j) j.lines = j.lines.filter((x) => x !== text); return f; }

module.exports = { EMPTY, addCv, normalise, hasContent, learn, asText, asAnswers, counts, forget, forgetLine, alike, same, sameJob, LIMITS };
