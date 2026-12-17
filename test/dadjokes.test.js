"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { JOKES } = require("../public/js/dad-jokes");
test("there are 50 dad jokes, all different, each with a punchline and no em-dashes", () => {
  assert.equal(JOKES.length, 50);
  assert.equal(new Set(JOKES.map((j) => j[0])).size, 50);
  assert.equal(new Set(JOKES.map((j) => j[1])).size, 50);
  for (const j of JOKES) { assert.equal(j.length, 2); for (const t of j) { assert.ok(t.trim().length > 3); assert.doesNotMatch(t, /[\u2013\u2014]/); } }
});
