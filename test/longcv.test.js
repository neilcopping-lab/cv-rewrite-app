"use strict";
// Neil's twelve-job CV took longer than the page would wait (17 Dec 2026).
const test = require("node:test");
const assert = require("node:assert");
const { batches, mergeHistory } = require("../lib/cvWriter");
const ids = (n) => Array.from({ length: n }, (_, i) => "r" + (i + 1));
test("a short career is written in one go, a long one in up to four batches with every job in exactly one", () => {
  assert.deepEqual(batches(ids(5)), [null]);
  for (const n of [6, 7, 9, 12, 20, 31]) {
    const b = batches(ids(n));
    assert.ok(b.length > 1 && b.length <= 4, `${n} jobs: ${b.length}`);
    assert.deepEqual(b.flat(), ids(n));
  }
});
test("batches go back together: same order, no line twice, one lot of education, and a lost batch doesn't sink it", () => {
  const line = (text) => ({ text, from: "A1" });
  const m = mergeHistory([
    { roles: [{ id: "r1", responsibilities: [line("Ran the floor.")], achievements: [line("Cut waste by 10%.")] }], education: [{ qualification: "HND" }], interests: [] },
    null,
    { roles: [{ id: "r5", responsibilities: [line("Ran the floor")], achievements: [line("Opened two sites.")] }], education: [{ qualification: "HND" }], interests: [line("Music")] }
  ]);
  assert.deepEqual(m.roles.map((r) => r.id), ["r1", "r5"]);
  assert.equal(m.roles[1].responsibilities.length, 0); assert.equal(m.roles[1].achievements.length, 1);
  assert.equal(m.education.length, 1); assert.equal(m.interests.length, 1);
});
