// The content policy's watch mode (security check, 6 Dec 2026).
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), os = require("os"), path = require("path");
const csp = require("../lib/csp");

test("watch mode by default, enforced with CSP_ENFORCE=on", () => {
  const set = {}; const res = { setHeader: (k, v) => (set[k] = v) };
  delete process.env.CSP_ENFORCE; csp.headers(res);
  assert.ok(set["Content-Security-Policy-Report-Only"] && !set["Content-Security-Policy"]);
  process.env.CSP_ENFORCE = "on"; const set2 = {}; csp.headers({ setHeader: (k, v) => (set2[k] = v) });
  assert.ok(set2["Content-Security-Policy"] && !set2["Content-Security-Policy-Report-Only"]);
  delete process.env.CSP_ENFORCE;
  assert.match(csp.POLICY, /script-src 'self' https:\/\/savri\.io/);
  assert.doesNotMatch(csp.POLICY, /script-src[^;]*'unsafe-inline'/, "no inline scripts allowed");
});

test("reports are tallied in both formats, without query strings", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "csp-")); csp.setDir(dir);
  csp.record({ "csp-report": { "document-uri": "https://cv.example/app.html?token=SECRET", "violated-directive": "script-src", "blocked-uri": "https://bad.example/x.js?q=1" } });
  csp.record({ "csp-report": { "document-uri": "https://cv.example/app.html?token=OTHER", "violated-directive": "script-src", "blocked-uri": "https://bad.example/x.js" } });
  csp.record([{ type: "csp-violation", body: { documentURL: "https://cv.example/", effectiveDirective: "img-src", blockedURL: "https://img.example/a.png" } }, { type: "deprecation", body: {} }]);
  const s = csp.summary();
  assert.strictEqual(s.items.length, 2);
  const a = s.items.find((x) => x.directive === "script-src");
  assert.strictEqual(a.count, 2); assert.strictEqual(a.page, "https://cv.example/app.html");
  assert.ok(!JSON.stringify(s).includes("SECRET") && !JSON.stringify(s).includes("q=1"));
  fs.rmSync(dir, { recursive: true, force: true });
});
