// Video clips saved to the account (19 Dec 2026): only real video files, one per clip,
// kept in the person's own folder so deleting the account deletes them too.
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), path = require("path");
const { kindOf, pathFor, PARTS } = require("../accounts/clips");

test("knows a clip by its first bytes, not by what the browser says", () => {
  assert.equal(kindOf(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0])), "webm");
  assert.equal(kindOf(Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypisom0000")])), "mp4");
  assert.equal(kindOf(Buffer.from("<html><script>alert(1)</script>")), null);
  assert.equal(kindOf(Buffer.alloc(3)), null);
});

test("clips sit at the top of the person's own folder, so account deletion clears them", () => {
  assert.equal(pathFor("u1", "intro", "webm"), "u1/reel-intro.webm");
  assert.deepEqual(PARTS, ["intro", "story1", "story2", "close"]);
});

test("the privacy notice and safeguarding page say what happens to saved clips", () => {
  const p = fs.readFileSync(path.join(__dirname, "..", "public/privacy.html"), "utf8");
  const s = fs.readFileSync(path.join(__dirname, "..", "public/safeguarding.html"), "utf8");
  assert.match(p, /id="video-clips"/);
  assert.match(p, /the video clips you save/);
  assert.match(s, /Save to my account/);
  assert.doesNotMatch(p + s, /\u2014/);
});
