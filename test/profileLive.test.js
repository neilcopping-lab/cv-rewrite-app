// My profile in the Live CV look (19 Dec 2026): only what's on the CV, never HTML.
const { test } = require("node:test");
const assert = require("node:assert");
const { view, REEL } = require("../lib/profileLive");
const { sanitizeForOutput } = require("../lib/sanitize");
const sample = require("./fixtures/standout-sample.json");

test("an empty account gets the reel and a nudge, nothing invented", () => {
  const v = view({});
  assert.equal(v.empty, true);
  assert.deepEqual(v.reel.map((p) => p.id), ["intro", "story1", "story2", "close"]);
});

test("a CV becomes the Live CV's proof, jobs and values, all from the CV", () => {
  const v = view(sanitizeForOutput(sample));
  assert.equal(v.empty, false);
  assert.equal(v.first, "Priya");
  assert.ok(v.cards.length >= 2 && v.cards.length <= 8);
  assert.ok(v.cards.some((c) => /35%/.test(c.h)));
  assert.equal(v.jobs[0].company, "Northgate Events");
  const text = JSON.stringify(v);
  assert.doesNotMatch(text, /undefined|NaN|<script/);
  // contact details stay off the profile view
  assert.doesNotMatch(text, /priya\.marlow@example\.com|07700 900456/);
});

test("hidden sections stay hidden", () => {
  const v = view(sanitizeForOutput({ ...sample, layout: { hidden: ["skills", "outside"] } }));
  assert.ok(!v.more.some((g) => g.title === "Skills" || g.title === "Outside work"));
});

test("the reel's clips are the four parts of the pitch from Field Guide N\u00b002", () => {
  assert.equal(REEL.length, 4);
  REEL.forEach((p) => assert.match(p.time, /\d+ to \d+ seconds/));
});
