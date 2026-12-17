// Editing the CV on the page itself (Neil, 16 Dec 2026).
//
// The page shows a trimmed copy of the CV, so a line's position there isn't its
// position in the real one. We find it by what it is and what it said before,
// then hand it to the same edit rules as step 3 (see editCv in server.js).
const { ORDER, opening } = require("./standout");
const story = require("./story");
const norm = (s) => String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9£%]+/g, "");
const full = (s) => { const x = String(s || "").trim(); return !x || /[.!?]["')]?$/.test(x) ? x : x + "."; };

// { k, was, value, role } -> { path, value } or { error }
function locate(cv, { k, was, value, role }) {
  const w = norm(was), w0 = w, by = (list, f) => (list || []).findIndex((x) => norm(f(x)) === w), lost = { error: "We couldn't find that line. Refresh the page and try again." };
  const at = (i, path) => (i < 0 ? lost : { path: path(i), value });
  if (k === "role") return { path: "header.targetRole", value };
  if (["lead", "rest", "intent"].includes(k)) {
    const o = opening(cv); o[k] = full(value);
    const next = [o.lead, o.rest, o.intent].filter(Boolean).join(" ");
    return next ? { path: "personalStatement", value: next } : { error: "Your CV needs an opening line. Change it, or write a new one." };
  }
  if (["title", "company", "dates"].includes(k)) {
    const i = Number(role), r = (cv.experience || [])[i];
    if (!r || norm(r[k]) !== w) return lost;
    return k === "title" && !value ? { error: "Every job needs a title." } : { path: `experience.${i}.${k}`, value };
  }
  if (["responsibility", "achievement", "figure"].includes(k)) {
    const jobs = cv.experience || [], mine = jobs[Number(role)] && role !== "" && role != null ? [Number(role)] : jobs.map((_, i) => i);
    for (const i of mine) for (const list of ["achievements", "responsibilities"]) { const j = by(jobs[i][list], (x) => x); if (j >= 0) return { path: `experience.${i}.${list}.${j}`, value }; }
    return lost;
  }
  if (k === "skill" || k === "proof") return at(by(cv.skills, (x) => x[k]), (i) => `skills.${i}.${k}`);
  if (k === "match") return at(by(cv.skillsMatch, (x) => x.proof), (i) => `skillsMatch.${i}.proof`);
  if (k === "plan") return at(by(cv.skillsMatch, (x) => x.plan), (i) => `skillsMatch.${i}.plan`);
  if (k === "claim" || k === "means") return at(by(cv.words, (x) => x[k]), (i) => `words.${i}.${k}`);
  if (k === "vproof") return at(by(cv.values, (x) => x.proof), (i) => `values.${i}.proof`);
  if (k === "j_matters") return at(by((cv.story || {}).jobs, (x) => x.matters), (i) => `story.jobs.${i}.matters`);
  // A headline, a task, a joke: words a design needs that aren't a line on the
  // CV. Ours are in cv.story. For a line we made up nothing for, it starts one.
  if (/^w_(task|head|plain|did|num|unit|q|daft|jargon)$/.test(k)) {
    const f = k.slice(2), i = by((cv.story || {}).wins, (x) => x[f]);
    if (i >= 0) return { path: `story.wins.${i}.${f}`, value };
    const all = story.wins(cv, 14), w = all.find((x) => norm(x[f]) === w0);
    if (!w) return lost;
    return w.own ? { path: `story.wins.new.${f}`, value, seed: { src: w.line, job: w.at, task: w.task, head: w.head, plain: w.plain, ...(w.num ? { num: w.num } : {}) } } : { path: `story.wins.${w.n}.${f}`, value };
  }
  if (k === "why") return at(by(cv.words, (x) => x.why), (i) => `words.${i}.why`);
  if (k === "moment") return at(by(cv.moments, (x) => x.what), (i) => `moments.${i}.what`);
  if (k === "interest") return at(by(cv.interests, (x) => x), (i) => `interests.${i}`);
  if (k === "qualification") return at(by(cv.education, (x) => x.qualification), (i) => `education.${i}.qualification`);
  return { error: "That part can't be edited here." };
}

// The order of the sections, and which are hidden. Only names we know.
const known = (a) => [...new Set((Array.isArray(a) ? a : []).filter((x) => ORDER.includes(x)))];
const cleanLayout = (b) => ({ order: known(b && b.order), hidden: known(b && b.hidden) });

module.exports = { locate, cleanLayout };
