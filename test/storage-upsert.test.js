// The "documents" storage bucket lets a signed-in person add, read and delete
// files in their own folder, but not update them (no UPDATE policy). An upload
// with upsert: true counts as an update, so it fails. Files saved with the
// person's own sign-in (req.sb) must delete the old copy first and upload with
// upsert: false. (Found 19 Dec 2026: "We couldn't save your CV just now".)
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
test("no upload with the person's own sign-in uses upsert: true", () => {
  for (const f of ["server.js", "accounts/documents.js", "accounts/index.js", "accounts/careerfile.js", "accounts/livelink.js"]) {
    const p = path.join(__dirname, "..", f);
    if (!fs.existsSync(p)) continue;
    const bad = fs.readFileSync(p, "utf8").split("\n").map((l, i) => [i + 1, l]).filter(([, l]) => /\.upload\(/.test(l) && /upsert:\s*true/.test(l) && !/admin/.test(l));
    assert.deepEqual(bad.map(([n]) => `${f}:${n}`), [], "use upsert: false after removing the old copy");
  }
});
