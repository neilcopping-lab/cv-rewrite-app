// The registration interview (19 Dec 2026): same questions for everyone, practical
// answers never reach the AI, and the AI draft can't add anything they didn't say.
const { test } = require("node:test");
const assert = require("node:assert");
const ai = require("../lib/anthropic");
const reg = require("../lib/registration");

const answers = {
  about: "I've worked in pub kitchens for six years, starting as a pot washer at the Red Lion and now I run the pass on Friday nights.",
  best: "Keeping a kitchen calm when it's busy. Last Christmas we did 180 covers on one night and every plate went out hot.",
  proud: "I trained two new starters who now run the grill on their own.",
  values: "Being straight with each other, a manager who listens.",
  roles: "Sous chef or kitchen team leader", where: "Hitchin or Stevenage, I drive", hours: "Full time", start: "Two weeks' notice", pay: "£30,000",
};

test("everyone gets the same questions, in the same order", () => {
  assert.deepEqual(reg.IDS, ["about", "best", "proud", "people", "values", "bring", "learn", "roles", "where", "hours", "start", "pay"]);
  assert.ok(reg.QUESTIONS.every((q) => q.q && q.hint && !/\u2014/.test(q.q + q.hint)));
});

test("pay, hours, start and where never go to the AI", () => {
  const s = reg.normalise({ answers });
  const text = reg.storyText(s);
  assert.match(text, /180 covers/);
  for (const k of ["£30,000", "Hitchin or Stevenage", "Two weeks", "Sous chef"]) assert.ok(!text.includes(k), k);
});

test("what's kept is tidy and capped, and 'checked' needs a profile", () => {
  const s = reg.normalise({ answers: { about: "x".repeat(9000), nonsense: "no" }, checked: true });
  assert.equal(s.answers.about.length, 2500);
  assert.equal(s.answers.nonsense, undefined);
  assert.equal(s.checked, false);
});

test("with AI off, the profile is their own words", () => {
  const p = reg.manual(reg.normalise({ answers }));
  assert.equal(p.byAi, false);
  assert.equal(p.about, answers.about);
  assert.equal(p.lookingFor.pay, "£30,000");
});

test("the AI draft can't add numbers, clichés or personal details", async () => {
  const real = ai.askJSON;
  ai.askJSON = async () => ({
    headline: "Calm kitchen team leader who trains new starters",
    about: "I've spent six years in pub kitchens and now run the pass on Friday nights.",
    strengths: [{ skill: "Calm under pressure", proof: "I kept 180 covers going out hot last Christmas." }, { skill: "Training", proof: "I trained 12 new starters." }],
    proud: "I trained two new starters who now run the grill.", people: "Everyone says I'm a team player.",
    values: ["Being straight with each other"], learn: ["Menu costing"],
  });
  try {
    const p = await reg.draft(reg.normalise({ answers }));
    assert.equal(p.byAi, true);
    assert.equal(p.strengths.length, 1, "the made-up 12 is dropped");
    assert.equal(p.people, "", "they didn't answer the people question");
    assert.deepEqual(p.learn, [], "they didn't answer the learn question");
    assert.equal(p.lookingFor.pay, "£30,000", "practical answers go in as typed");
  } finally { ai.askJSON = real; }
});

test("on camera, four answers follow the video creator's rules and become the reel's four clips", () => {
  const clips = reg.QUESTIONS.filter((q) => q.video && q.video.clip).map((q) => [q.id, q.video.clip]);
  assert.deepEqual(clips, [["about", "intro"], ["best", "story1"], ["proud", "story2"], ["bring", "close"]]);
  for (const q of reg.QUESTIONS.filter((x) => x.video && x.video.clip)) assert.ok(q.video.putIn && q.video.leaveOut && /seconds/.test(q.video.time));
  assert.ok(reg.QUESTIONS.filter((q) => q.kind === "practical").every((q) => !q.video), "pay, hours and the rest are never asked on camera");
});
