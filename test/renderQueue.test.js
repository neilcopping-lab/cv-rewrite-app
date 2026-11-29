// Guards the "one PDF render at a time" queue. Several LibreOffice runs at
// once ran the server out of memory and gave people 502 errors (29 Nov 2026).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { enqueue } = require("../lib/renderQueue");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("renders run one at a time, in order", async () => {
  let running = 0, peak = 0;
  const order = [];
  const job = (n) => async () => {
    running++; peak = Math.max(peak, running);
    await sleep(20);
    order.push(n);
    running--;
    return n;
  };
  const out = await Promise.all([1, 2, 3, 4].map((n) => enqueue(job(n))));
  assert.deepStrictEqual(out, [1, 2, 3, 4]);
  assert.deepStrictEqual(order, [1, 2, 3, 4]);
  assert.strictEqual(peak, 1);
});

test("a failed render doesn't block the next one", async () => {
  const bad = enqueue(async () => { throw new Error("boom"); });
  const good = enqueue(async () => "ok");
  await assert.rejects(bad, /boom/);
  assert.strictEqual(await good, "ok");
});

test("both PDF engines go through the queue and cache their availability check", () => {
  for (const f of ["pdfExport.js", "htmlToPdf.js"]) {
    const src = fs.readFileSync(path.join(__dirname, "..", "lib", f), "utf8");
    assert.match(src, /require\("\.\/renderQueue"\)/, f + " should use the render queue");
    assert.match(src, /_(libre|avail) !== undefined/, f + " should remember its availability check");
  }
});

test("step 3 explains why 'Choose a design' is held, and downloads ride out a 502", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "public", "js", "app.js"), "utf8");
  assert.match(src, /function setDesignHold\(/);
  assert.match(src, /Why can't I choose a design yet\?/);
  assert.doesNotMatch(src, /go3\.disabled = missing\.length/, "a silently greyed-out button left people stuck");
  assert.match(src, /function fetchRetry\(/);
  assert.match(src, /fetchRetry\(`\/api\/download/);
  assert.doesNotMatch(src, /\("Error " \+ r\.status\)/, "raw 'Error 502' messages should be gone");
});
