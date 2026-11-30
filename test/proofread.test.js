// Final spelling and grammar check (30 Nov 2026): fixes only, never rewrites.
const test = require("node:test");
const assert = require("node:assert");
const { safeFix, lines, setAt, getAt } = require("../lib/proofread");

test("a spelling or grammar fix is accepted", () => {
  assert.strictEqual(safeFix("Recieved praise from teh client", "Received praise from the client"), "Received praise from the client");
  assert.strictEqual(safeFix("Organized 12 events a year", "Organised 12 events a year"), "Organised 12 events a year");
});

test("a fix that changes a number is refused", () => {
  assert.strictEqual(safeFix("Led 14 enterprise accounts", "Led 15 enterprise accounts"), false);
  assert.strictEqual(safeFix("Cut churn by 9%", "Cut churn by 90%"), false);
});

test("a rewrite dressed up as a fix is refused", () => {
  assert.strictEqual(safeFix("Ran the till on busy Saturdays", "Managed high-volume cash handling and customer service operations across peak trading periods"), false);
  assert.strictEqual(safeFix("Ran the till", "Ran the till, worked with stakeholders and drove growth"), false);
});

test("dashes as punctuation are refused", () => {
  assert.strictEqual(safeFix("Ran the bar, then the kitchen", "Ran the bar — then the kitchen"), false);
});

test("every editable line is covered, with paths the editor understands", () => {
  const cv = { header: { targetRole: "Chef" }, personalStatement: "I cook.", skills: [{ skill: "Cooking", proof: "Head chef by 20" }], experience: [{ responsibilities: ["Ran the pass"], achievements: ["Won a award"] }], skillsMatch: [{ requirement: "x", proof: "y" }], interests: ["Football"] };
  const paths = lines(cv).map((l) => l.path);
  assert.deepStrictEqual(paths, ["header.targetRole", "personalStatement", "skills.0.skill", "skills.0.proof", "experience.0.responsibilities.0", "experience.0.achievements.0", "skillsMatch.0.proof", "interests.0"]);
  setAt(cv, "experience.0.achievements.0", "Won an award");
  assert.strictEqual(getAt(cv, "experience.0.achievements.0"), "Won an award");
});
