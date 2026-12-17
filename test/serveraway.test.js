"use strict";
// The server goes away for up to a minute on every update. People must not see a 502.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const src = fs.readFileSync(path.join(__dirname, "../public/js/app.js"), "utf8");
const code = src.slice(src.indexOf("const AWAY = "), src.indexOf("// Start a long job on the server"));
const make = (replies) => { let n = 0; const fetch = async () => { const x = replies[Math.min(n++, replies.length - 1)]; return { ok: x[0] < 400, status: x[0], json: async () => JSON.parse(x[1]) }; };
  return { api: new Function("fetch", code + "; return api;")(fetch), calls: () => n }; };
test("a 502 while we publish is waited out, not shown", async () => {
  const t = make([[502, "<html>"], [502, "<html>"], [200, '{"jobId":"a"}']]);
  assert.deepEqual(await t.api("/x", {}, [1, 1, 1]), { jobId: "a" }); assert.equal(t.calls(), 3);
});
test("our own errors show straight away, even with a 503", async () => {
  const t = make([[503, '{"error":"Plain words"}']]);
  await assert.rejects(t.api("/x", {}, [1, 1]), /Plain words/); assert.equal(t.calls(), 1);
});
test("if it never comes back, people get plain words and no number", async () => {
  const t = make([[502, "<html>"]]);
  await assert.rejects(t.api("/x", {}, [1, 1]), (e) => /still on this page/.test(e.message) && !/502/.test(e.message)); assert.equal(t.calls(), 3);
});
