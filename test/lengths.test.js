// Pick your length, what sounds like you, and the route to 100% (16 Dec 2026).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const sizing = require("../lib/sizing");
const report = require("../lib/matchReport");
const sly = require("../lib/soundsLikeYou");
const { cleanWords } = require("../lib/testimonials");
const { STANDOUT_TEMPLATES } = require("../lib/standout");
const { renderDesignerHtml, DESIGNER_TEMPLATES } = require("../lib/htmlDesigner");
const { renderLive } = require("../lib/liveCv");
const { sanitizeForOutput } = require("../lib/sanitize");
const role = (n, extra = {}) => ({ title: "T" + n, company: "C" + n, dates: "2020", level: "full", responsibilities: Array.from({ length: 6 }, (_, i) => `r${n}.${i}`), achievements: [`a${n}.0`, `a${n}.1`], sources: { responsibilities: Array(6).fill("cv"), achievements: ["cv", "cv"] }, ...extra });
const cv = () => ({ experience: [role(0), role(1, { sources: { responsibilities: ["cv", "cv", "cv", "cv", "cv", "you"], achievements: ["cv", "cv"] } }), ...[2, 3, 4, 5, 6].map((n) => role(n))], skills: [1, 2, 3, 4, 5, 6].map((n) => ({ skill: "s" + n, proof: "p" })), interests: ["i1", "i2", "i3"], testimonials: [], words: [], education: [],
  skillsMatch: [...Array.from({ length: 9 }, (_, i) => ({ requirement: "q" + i, proof: "p" })), { requirement: "gap", status: "gap", proof: "p", plan: "x" }] });
const textOf = (n) => (c) => Buffer.from("/Type /Page ".repeat(n(c)));
const lineCount = (c) => c.experience.reduce((t, r) => t + r.responsibilities.length + r.achievements.length, 0);

test("trimming never drops a job, a line they wrote, or an honest gap, and lists the rest", () => {
  for (let s = 0; s < sizing.STEPS.length - 1; s++) {
    const { cv: c, left } = sizing.trim(cv(), s);
    const shown = JSON.stringify(c.experience);
    for (let n = 0; n < 7; n++) assert.ok(shown.includes(`T${n}`) && shown.includes(`C${n}`), `job ${n} still shows at step ${s}`);
    c.experience.forEach((r) => assert.ok(r.responsibilities.length + r.achievements.length >= 1));
    assert.ok(shown.includes("r1.5"), "their own line stays at step " + s);
    assert.ok(c.skillsMatch.some((m) => m.status === "gap"), "the gap stays at step " + s);
    assert.equal((shown.match(/"[ra]\d\.\d"/g) || []).length + left.filter((x) => /: [ra]\d/.test(x)).length, 56);
    c.experience.forEach((r) => assert.equal(r.sources.responsibilities.length, r.responsibilities.length));
  }
  assert.ok(sizing.trim(cv(), sizing.STEPS.length - 1).left.includes("Skills match: gap")); // one page: off, but said
});

test("results outlast day-to-day lines, and the first lines outlast the last", () => {
  const r = sizing.trim(cv(), 5).cv.experience[0];
  assert.deepEqual([r.responsibilities, r.achievements], [["r0.0"], ["a0.0", "a0.1"]]);
});

test("fit picks the fullest version that fits, and is honest when it can't", async () => {
  const draw = textOf((c) => Math.ceil(lineCount(c) / 14));
  for (const want of [2, 3, 4]) {
    const r = await sizing.fit(cv(), want, draw);
    assert.ok(r.fits && r.pages <= want, `${want} pages`);
    if (r.step > 0) assert.ok(sizing.pages(draw(sizing.trim(cv(), r.step - 1).cv)) > want, "one step roomier wouldn't have fitted");
  }
  const big = await sizing.fit(cv(), 2, textOf(() => 5));
  assert.equal(big.fits, false); assert.match(sizing.message(big), /shortest we can honestly/);
  const small = await sizing.fit(cv(), 4, textOf(() => 2));
  assert.equal(small.step, 0); assert.match(sizing.message(small), /never pad/);
});

test("what's worth what always adds up to 100%, and moves when a gap is closed", () => {
  const gaps = { requirements: ["a", "b", "c", "d", "e", "f", "g"].map((requirement) => ({ requirement, status: "missing" })) };
  const m = report.build({ matchReport: [["a", "strong"], ["b", "partial"], ["c", "gap"], ["d", "strong"], ["e", "partial"], ["f", "gap"], ["g", "gap"]].map(([requirement, status]) => ({ requirement, status, evidence: "x" })) }, gaps);
  assert.equal(m.percent, 43); assert.equal(m.before, 0);
  assert.equal(m.percent + m.rows.reduce((t, r) => t + r.worth, 0), 100);
  assert.ok(m.rows.filter((r) => r.status !== "strong").every((r) => r.worth > 0 && r.missing));
  m.rows.find((r) => r.status === "gap").status = "strong"; report.score(m);
  assert.equal(m.percent, 57); assert.equal(m.percent + m.rows.reduce((t, r) => t + r.worth, 0), 100);
});

test("the score never reaches a CV, in any design", () => {
  const c = sanitizeForOutput({ ...JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "standout-sample.json"), "utf8")), matchReport: [{ requirement: "ZZTOP", status: "gap", missing: "SECRETMISSING" }], read: { verdict: "SECRETREAD" } });
  const pages = [...DESIGNER_TEMPLATES.map((t) => renderDesignerHtml(c, t.id)), renderLive(c)].map((h) => h.replace(/<(style|script)[\s\S]*?<\/\1>/g, "").replace(/guest score/gi, ""));
  assert.ok(pages.length >= STANDOUT_TEMPLATES.length + 6);
  for (const h of pages) assert.doesNotMatch(h, /SECRET|ZZTOP|% match|\bscore\b(?!s)|things you asked for|of the advert's/i);
});

test("sounds like you: real behaviours, the advert's asks flagged, and no proof means no line", () => {
  const p = sly.pairs("You'll need attention to detail and to stay calm under pressure.");
  assert.equal(p.flat().every((x) => x.title), true);
  assert.deepEqual(p.flat().filter((x) => x.asked).map((x) => x.id).sort(), ["crisis", "detail"]);
  assert.equal(new Set([...p.flat(), ...sly.more()].map((x) => x.id)).size, 51);
  assert.deepEqual(cleanWords([{ word: "Calm under pressure", why: "" }, { word: "Attention to detail", why: "Caught a £9k invoice error" }]).map((w) => w.word), ["Attention to detail"]);
});
