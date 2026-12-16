// The Pitch Sandwich opening, ideas under questions, honest gaps, other
// people's words, the Stand out designs and the Live CV (16 Dec 2026).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { ABOUT_YOU, cleanIdeas, cleanAnswers } = require("../lib/aboutYou");
const matchRow = require("../lib/matchRow");
const { sandwich, tidyMatch } = require("../lib/cvWriter");
const { forCheck, removeContaining } = require("../lib/fabricationChecker");
const { sanitizeForOutput } = require("../lib/sanitize");
const others = require("../lib/testimonials");
const { STANDOUT_TEMPLATES, renderStandout, figures, jobFor } = require("../lib/standout");
const { renderDesignerHtml } = require("../lib/htmlDesigner");
const { renderLive, HASH } = require("../lib/liveCv");
const sample = () => sanitizeForOutput(JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "standout-sample.json"), "utf8")));

test("the opening is a sandwich, and an empty layer is simply left out", () => {
  assert.equal(sandwich({ connect: "I fix old radios", fit: "I run events.", values: "" }), "I fix old radios. I run events.");
  assert.equal(sandwich({ personalStatement: "Old shape." }), "Old shape.");
});

test("an idea tapped but never finished can't reach the CV", () => {
  const qs = { gapQuestions: [{ id: "g1", ideas: ["Ran the village fete"] }], aboutYou: ABOUT_YOU };
  const out = cleanAnswers([{ id: "g1", answer: "Ran the village fete: \nRan the village fete: 400 people, in the rain" }, { id: "me_human", answer: "My first ever job: " }], qs);
  assert.deepEqual(out, [{ id: "g1", answer: "Ran the village fete: 400 people, in the rain" }]);
  assert.deepEqual(cleanIdeas(["Ran it — twice.", "ran it, twice", "", null, "x"]), ["Ran it, twice"]);
});

test("an honest gap needs the person's own words, and reads as a not yet", () => {
  const rows = tidyMatch([{ requirement: "Cvent", status: "gap", proof: "", plan: "" }, { requirement: "Budgets", status: "strong", proof: "£600k", plan: "x" }, { requirement: "Cvent", status: "gap", proof: "I use Splash.", plan: "Course booked" }]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].plan, undefined);
  assert.equal(matchRow.text(rows[1]), "Not yet. I use Splash. How I'd close it: Course booked");
});

test("the honesty check never treats an owned-up gap as a claim, but still checks its proof", () => {
  const cv = { skillsMatch: [{ requirement: "Fluent French", status: "gap", proof: "GCSE French.", plan: "Evening class" }, { requirement: "Fluent German", status: "strong", proof: "Lived in Bonn." }] };
  assert.equal(forCheck(cv).skillsMatch[0].notClaimed, "Fluent French");
  removeContaining(cv, "Fluent French"); removeContaining(cv, "Fluent German");
  assert.deepEqual(cv.skillsMatch.map((m) => m.requirement), ["Fluent French"]);
  assert.ok(removeContaining(cv, "GCSE French"));
  assert.equal(cv.skillsMatch.length, 0);
});

test("other people's words are kept exactly, found on a CV, and never sent to the AI", () => {
  const found = others.fromCv('WHAT MY BOSS SAYS\n\n“One of Sam’s core strengths, is turning up early and staying until it is right.”\n\nEmma Tarr, Operations Manager, Northgate\n\nHOBBIES');
  assert.deepEqual(found, [{ quote: "One of Sam’s core strengths, is turning up early and staying until it is right.", name: "Emma Tarr", role: "Operations Manager, Northgate" }]);
  assert.equal(others.clean([{ quote: "Great to work with, always.", name: "" }]).length, 0);
  const o = others.cleanOthers({ testimonials: found, words: [{ word: "reliable", why: "" }, { word: "calm", why: "I ran the dinner when the power failed" }] });
  assert.deepEqual(o.words.map((w) => w.word), ["Calm"]);
  assert.ok(!JSON.stringify(others.asAnswers(o)).includes("Emma"));
});

test("every Stand out design carries the whole CV, no dashes, no invented extras", () => {
  const cv = sample();
  const must = ["Priya Marlow", "Northgate Events", "Harbour Hotel", "Grew repeat bookings by 35%", "Cvent", "free Cvent course", "Sam Okafor", "Nosy", "BA Events Management", "Cold water swimming"];
  for (const t of STANDOUT_TEMPLATES.filter((x) => x.id !== "s-zine")) { // the Zine is a pocket version, so it says less
    const html = renderDesignerHtml(cv, t.id).replace(/&#39;/g, "'");
    for (const m of must) assert.ok(html.toUpperCase().includes(m.toUpperCase()) || m.split(" ").every((w) => html.toUpperCase().includes(w.toUpperCase())), `${t.id} is missing ${m}`);
    assert.doesNotMatch(html.replace(/<style>[\s\S]*?<\/style>/, ""), /[—–]|undefined|\[object/, t.id);
    for (const m of html.matchAll(/href="#(job-\d+)"/g)) assert.ok(html.includes(`id="${m[1]}"`), `${t.id}: link to ${m[1]} goes nowhere`);
  }
});

test("every colour is readable, on the big colour and on white", () => {
  const { PALETTES } = require("../lib/standout");
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const p of PALETTES) { assert.ok(ratio(p.field, p.on) >= 7, p.id); assert.ok(ratio("#ffffff", p.ink) >= 7, p.id); assert.ok(ratio("#ffffff", p.soft) >= 4.5, p.id); }
  assert.notEqual(renderStandout({ ...sample(), palette: "rose" }, "s-opening"), renderStandout({ ...sample(), palette: "sky" }, "s-opening"));
});

test("the designs cope with a bare CV", () => {
  for (const t of STANDOUT_TEMPLATES) assert.doesNotMatch(renderStandout(sanitizeForOutput({ header: { name: "A B" }, experience: [{ title: "Cleaner" }] }), t.id).replace(/<style>[\s\S]*?<\/style>/, ""), /undefined|null|NaN/);
  assert.doesNotMatch(renderLive(sanitizeForOutput({ header: { name: "A B" } })).replace(/<(style|script)[\s\S]*?<\/\1>/g, ""), /undefined|NaN/);
});

test("figures are real ones from the CV, never years, and each points at its job", () => {
  const cv = sample(), f = figures(cv);
  assert.deepEqual(f.slice(0, 2).map((x) => x.n), ["35%", "£48k"]);
  f.forEach((x) => assert.ok(x.text.replace(/\s/g, "").includes(x.n)));
  assert.equal(figures({ experience: [{ achievements: ["Took scores from 81% to 94%."] }] })[0].n, "94%");
  assert.equal(figures({ experience: [{ achievements: ["Joined in 2016"] }] }).length, 0);
  assert.equal(jobFor(cv, "40 conferences a year at Northgate Events"), 0);
  assert.equal(jobFor(cv, "Speaks Welsh"), -1);
});

test("the Live CV runs only its own script and can't be broken by what someone types", () => {
  const cv = sample();
  cv.header.name = 'Priya </script><img src=x onerror="alert(1)">';
  cv.skills[0].proof = "<b onclick=alert(1)>hi</b>";
  const html = renderLive(cv);
  assert.ok(html.includes(HASH));
  assert.ok(!html.includes("<img src=x")); assert.ok(!html.includes("<b onclick"));
  assert.equal((html.match(/<\/script>/g) || []).length, 2);
  assert.doesNotMatch(html.replace(/font\/woff2;base64,[^)]+/g, ""), /src=["']?http|url\(http|[—–]/);
});
