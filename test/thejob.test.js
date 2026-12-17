"use strict";
// The cover letter asked Neil about "Senior Consultant at This": his own job
// title, and a word from the advert (17 Dec 2026).
const test = require("node:test");
const assert = require("node:assert");
const theJob = require("../lib/theJob");
const letter = require("../lib/coverLetter");
const ADVERT = "Marketing Manager\n\nFern & Field Pubs are growing. Come and work at This is a chance to lead a team.\nYou'll be looking for a Challenge.";
const ask = (st) => letter.buildQuestions({ job: theJob.of(st) })[0].question;

test("the job comes from the advert, never from the CV", () => {
  const st = { advertText: ADVERT, cv: { header: { targetRole: "Senior Consultant" } }, gaps: { job: { title: "Marketing Manager", company: "Fern & Field Pubs" } } };
  assert.deepEqual(theJob.of(st), { title: "Marketing Manager", company: "Fern & Field Pubs" });
  assert.match(ask(st), /^What is it about the Marketing Manager job at Fern & Field Pubs that genuinely/);
});
test("not sure means general wording, not a guess", () => {
  const st = { advertText: ADVERT, cv: { header: { targetRole: "Senior Consultant" } } };
  assert.deepEqual(theJob.of(st), { title: "", company: "" });
  assert.match(ask(st), /^What is it about this job that genuinely interests you/);
  for (const company of ["This", "a", "Confidential", "our client", "Made Up Ltd", null]) assert.equal(theJob.fromModel(ADVERT, { title: "Senior Consultant", company }).company, "", String(company));
  assert.equal(theJob.fromModel(ADVERT, { title: "Senior Consultant" }).title, "");
  assert.deepEqual(theJob.of({}), { title: "", company: "" });
});
test("a run of sentence is never taken for a job title", () => {
  const ad = "Operations Manager, Larder and Lane. We run six cafes in St. Albans";
  assert.equal(theJob.fromModel(ad, { title: ad }).title, "");
  assert.equal(theJob.fromModel(ad, { title: "Operations Manager" }).title, "Operations Manager");
});
test("a labelled advert works without the AI", () => {
  assert.deepEqual(theJob.spot("Job Title: Head Chef\nCompany: Hartwell Inns\nPay: good"), { title: "Head Chef", company: "Hartwell Inns" });
});
