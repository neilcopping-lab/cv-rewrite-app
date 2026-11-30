// "Make it better" options at step 3 of CV Rewrite (30 Nov 2026).
const test = require("node:test");
const assert = require("node:assert");
const enhance = require("../lib/enhance");

const baseSt = () => ({
  cv: {
    personalStatement: "I run accounts.",
    skills: [{ skill: "Account management", proof: "14 enterprise accounts." }],
    skillSources: ["cv"],
    skillsMatch: [],
    experience: [{ title: "Account Manager", company: "Halton", dates: "2020 to now", responsibilities: ["Run 14 accounts"], achievements: [], sources: { responsibilities: ["cv"], achievements: [] } }],
  },
  matchReport: { rows: [{ requirement: "Onboarding design", status: "gap", evidence: "" }], total: 1, strong: 0, partial: 0, gap: 1, percent: 0 },
  answers: [],
});

test("the question we file never carries the advert's requirement (it would count as the person's words)", () => {
  const a = enhance.noteAnswer("match", "Fluent French for the Paris office", "I ran calls with Lyon");
  assert.doesNotMatch(a.question, /french/i);
  assert.strictEqual(a.answer, "I ran calls with Lyon");
});

test("more skills are added with their source, and what they told us is kept", () => {
  const st = baseSt();
  const extra = enhance.noteAnswer("skills", "", "I'm good at training people");
  const added = enhance.apply(st, { kind: "skills", note: "I'm good at training people", extra, checked: { skills: [{ skill: "Training", proof: "Trained new starters." }] } });
  assert.strictEqual(added, 1);
  assert.strictEqual(st.cv.skills.length, 2);
  assert.strictEqual(st.cv.skillSources[1], "you");
  assert.strictEqual(st.answers.length, 1);
});

test("'I do have this' adds a skills-match row and moves the report from gap to partial", () => {
  const st = baseSt();
  const added = enhance.apply(st, { kind: "match", target: st.matchReport.rows[0], status: "partial", evidence: "Rebuilt welcome emails", checked: { skillsMatch: [{ requirement: "Onboarding design", proof: "Rebuilt the welcome emails" }] } });
  assert.strictEqual(added, 1);
  assert.strictEqual(st.cv.skillsMatch.length, 1);
  assert.strictEqual(st.matchReport.rows[0].status, "partial");
  assert.strictEqual(st.matchReport.gap, 0);
  assert.strictEqual(st.matchReport.partial, 1);
  assert.strictEqual(st.matchReport.percent, 50);
});

test("nothing traceable means nothing added, and the message says what to try", () => {
  const st = baseSt();
  const added = enhance.apply(st, { kind: "match", target: st.matchReport.rows[0], checked: { skillsMatch: [] } });
  assert.strictEqual(added, 0);
  assert.strictEqual(st.matchReport.rows[0].status, "gap");
  assert.match(enhance.message("match", 0, 1), /real example/);
  assert.match(enhance.message("match", 0, 1), /left out 1 thing/);
});

test("tell us more about a job appends lines marked as theirs, keeping their own edits", () => {
  const st = baseSt();
  const added = enhance.apply(st, { kind: "role", target: { index: 0 }, checked: { experience: [{ responsibilities: ["Mentored two juniors"], achievements: ["Won the Halton renewal"] }] } });
  assert.strictEqual(added, 2);
  const r = st.cv.experience[0];
  assert.deepStrictEqual(r.responsibilities, ["Run 14 accounts", "Mentored two juniors"]);
  assert.deepStrictEqual(r.sources.achievements, ["you"]);
});

test("no message uses a dash as punctuation", () => {
  for (const k of enhance.KINDS) for (const n of [0, 1, 2]) assert.doesNotMatch(enhance.message(k, n, n), /[—–]/);
});

test("main honesty check: an untraceable requirement takes the whole skills-match row off", () => {
  const { removeContaining } = require("../lib/fabricationChecker");
  const cv = { skillsMatch: [{ requirement: "Fluent French for the Paris office", proof: "Weekly calls with Lyon" }, { requirement: "Salesforce", proof: "Certified admin" }] };
  assert.ok(removeContaining(cv, "Fluent French"));
  assert.deepStrictEqual(cv.skillsMatch.map((m) => m.requirement), ["Salesforce"]);
});
