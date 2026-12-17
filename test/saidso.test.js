"use strict";
// A CV said "I haven't worked the floor or the pass" about a former head chef,
// because his CV didn't mention it (17 Dec 2026).
const test = require("node:test");
const assert = require("node:assert");
const S = require("../lib/saidSo");
const { titleNow } = require("../lib/careerRecord");
const B = require("../lib/standoutBase");
const row = (proof, status = "partial") => ({ requirement: "x", status, proof });
const run = (proof, answers = [], cvText = "") => { const cv = { skillsMatch: [row(proof)] }; S.tidy(cv, { answers: answers.map((answer) => ({ answer })), cvText }); return (cv.skillsMatch[0] || {}).proof || ""; };

test("an \"I haven't\" they never said comes off, and the true part stays", () => {
  assert.equal(run("I haven't worked the floor or the pass, but I ran food across 72 hotels."), "I ran food across 72 hotels.");
  assert.equal(run("I've worked with agencies, but haven't described cross department work."), "I've worked with agencies.");
  assert.equal(run("I've coached five consultants, though not marketing staff specifically."), "I've coached five consultants.");
  assert.equal(run("No evidence of French."), "");
});
test("an \"I haven't\" they did say stays, word for word", () => {
  const t = "I haven't used Excel, but I cash up and do the stock every day.";
  assert.equal(run(t, ["I've never used Excel. I cash up and do stock every day."]), t);
  assert.equal(run("I don't have a driving licence yet.", [], "No driving licence at present"), "I don't have a driving licence yet.");
});
test("a win with the word no or not in it is left alone", () => {
  for (const t of ["Ran the site for five years with no accidents.", "Cut costs without cutting staff.", "Not one complaint in 2024."]) assert.equal(run(t), t);
});
test("their own edit is never touched", () => {
  const cv = { skillsMatch: [{ ...row("I haven't run a bar."), mine: true }] }; S.tidy(cv, {}); assert.equal(cv.skillsMatch[0].proof, "I haven't run a bar.");
});
test("family names come off, the rest of the line stays", () => {
  assert.equal(S.unnamed("Main carer for my daughter, Poppy, working part-time"), "Main carer for my daughter, working part-time");
  assert.equal(S.unnamed("Looked after my sons Tom and Ben."), "Looked after my sons.");
  assert.equal(S.unnamed("Ran my father's shop in Leeds"), "Ran my father's shop in Leeds");
});
test("a partly row with nothing missing isn't listed under what they haven't done", () => {
  const cv = { skillsMatch: [row("I've used three CRM systems."), row("My hotel work ended in 2017."), row("I can't drive.", "gap"), row("Yes.", "strong")] };
  assert.equal(B.asks(cv).length, 2); assert.equal(B.gapsOf(cv).length, 2);
});
test("the line under their name is the job they're in now", () => {
  const roles = [{ title: "Business Development Manager", dates: "August 2026 - present", kind: "job" }, { title: "Senior Consultant", dates: "2017 - 2026", kind: "job" }];
  assert.equal(titleNow(roles, "Senior Consultant"), "Business Development Manager");
  assert.equal(titleNow([roles[1]], "Senior Consultant"), "Senior Consultant");
});
