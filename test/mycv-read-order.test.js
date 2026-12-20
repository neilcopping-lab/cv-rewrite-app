// Reading a file's words (extract.fromFile) deletes the upload from disk at
// once (no-retention rule). The My CV save must copy the file into memory
// BEFORE that, or the save fails with ENOENT and the person sees
// "We couldn't save your CV just now". (Found 20 Dec 2026.)
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
test("My CV upload reads the file before extracting its text", () => {
  const s = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  const start = s.indexOf('app.post("/api/my-cv"');
  assert.ok(start > 0);
  const body = s.slice(start, s.indexOf("app.get(", start));
  const read = body.indexOf("fs.readFileSync(f.path)");
  const ext = body.indexOf("extract.fromFile(f.path");
  assert.ok(read > 0 && ext > 0 && read < ext, "copy the file into memory before extract.fromFile deletes it");
});
test("extract.fromFile still deletes the upload (so the order matters)", async () => {
  const extract = require("../lib/extractText");
  const tmp = path.join(require("os").tmpdir(), `x-${Date.now()}.txt`);
  fs.writeFileSync(tmp, "hello world");
  await extract.fromFile(tmp, "text/plain", "a.txt");
  assert.equal(fs.existsSync(tmp), false);
});
