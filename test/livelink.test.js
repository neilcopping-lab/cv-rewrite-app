// The private link to a Live CV (17 Dec 2026).
const test = require("node:test");
const assert = require("node:assert");
const express = require("express");
const L = require("../accounts/livelink");
const { renderStandout, STANDOUT_TEMPLATES } = require("../lib/standout");
const { sanitizeForOutput } = require("../lib/sanitize");
const sample = () => JSON.parse(JSON.stringify(require("./fixtures/standout-sample.json")));

// A small stand-in for the database that really filters rows.
function db(rows) {
  const from = () => {
    let op = "s", row, one = false; const f = [];
    const q = { select: () => q, order: () => q, eq: (k, v) => (f.push((r) => r[k] === v), q), lt: (k, v) => (f.push((r) => r[k] < v), q), maybeSingle: () => ((one = true), q), update: (r) => ((op = "u"), (row = r), q), insert: (r) => ((op = "i"), (row = r), q), delete: () => ((op = "d"), q),
      then: (ok, no) => {
        if (!rows.on) return Promise.resolve({ data: null, error: { code: "42P01", message: "does not exist" } }).then(ok, no);
        const hit = (r) => f.every((x) => x(r)), d = rows.all.filter(hit);
        if (op === "u") d.forEach((r) => Object.assign(r, row)); if (op === "i") rows.all.push({ ...row }); if (op === "d") rows.all = rows.all.filter((r) => !hit(r));
        return Promise.resolve({ data: one ? d[0] || null : d, error: null }).then(ok, no);
      } };
    return q;
  };
  return { from };
}
const setup = () => { const rows = { on: true, all: [] }; return { rows, sb: db(rows), me: { user: { id: "u1" }, sb: db(rows) }, them: { user: { id: "u2" }, sb: db(rows) } }; };
async function open(sb, path) {
  const app = express(); app.set("trust proxy", 1); L.mountPublic(app, { adminClient: () => sb });
  const s = app.listen(0); try { const r = await fetch(`http://127.0.0.1:${s.address().port}${path}`); return { status: r.status, h: r.headers, t: await r.text() }; } finally { s.close(); }
}

test("the page leaves out what they didn't tick, and anything that isn't shown", async () => {
  const cv = sample(); cv.header.contacts.location = "12 Elm Street, Leeds"; cv.experience[0].reasonForLeaving = "Fell out with the boss"; cv.secret = "private note"; cv.photo = { type: "image/jpeg", data: "eA==" };
  const bare = await L.copyOf(cv), s = JSON.stringify(bare);
  assert.ok(!/900456|Elm Street|Fell out|private note/.test(s) && !bare.photo);
  assert.match(JSON.stringify(await L.copyOf(cv, { phone: true })), /900456/);
  // A photo we can't clean is left off, never used as it came.
  assert.equal((await L.copyOf(cv, { photo: true })).photo, undefined);
});

test("make it, open it, put a new version on it, switch it off", async () => {
  const { rows, sb, me } = setup(), cv = sanitizeForOutput(sample());
  const a = await L.put(me, { cv, source: "cv", title: "Events Manager" });
  assert.match(a.id, L.ID);
  let r = await open(sb, "/live/" + a.id);
  assert.equal(r.status, 200); assert.match(r.t, /Ask\u00a0it/); assert.ok(!r.t.includes("900456"));
  assert.equal(r.h.get("set-cookie"), null); assert.match(r.h.get("x-robots-tag"), /noindex/); assert.match(r.h.get("content-security-policy"), /sandbox allow-scripts/); assert.ok(!/allow-same-origin/.test(r.h.get("content-security-policy")));
  const b = await L.put(me, { was: a, cv: { ...cv, personalStatement: "A brand new opening." }, source: "cv", title: "Events Manager", phone: true });
  assert.equal(b.id, a.id); assert.equal(rows.all.length, 1);
  assert.match((await open(sb, "/live/" + a.id)).t, /A brand new opening/);
  await L.off(me, a.id); assert.equal(rows.all.length, 0);
  assert.equal((await open(sb, "/live/" + a.id)).status, 404);
});

test("run-out links don't open, and are deleted", async () => {
  const { rows, sb, me } = setup(), a = await L.put(me, { cv: sample(), source: "cv", title: "x" });
  rows.all[0].expires_at = new Date(Date.now() - 1000).toISOString();
  assert.equal((await open(sb, "/live/" + a.id)).status, 404);
  assert.deepEqual(await L.list(me), []);
  await L.tidy(sb); assert.equal(rows.all.length, 0);
});

test("nobody can touch somebody else's, ten is the most, and it's hidden until the table's there", async () => {
  const { rows, me, them } = setup(), a = await L.put(me, { cv: sample(), source: "cv", title: "x" });
  assert.equal(await L.find(them, { id: a.id }), null);
  await L.off(them, a.id); await L.change(them, a.id, { on_cv: false });
  assert.equal(rows.all.length, 1); assert.equal(rows.all[0].on_cv, true);
  for (let i = 1; i < L.MOST; i++) await L.put(me, { cv: sample(), source: "cv", title: "x" });
  await assert.rejects(L.put(me, { cv: sample(), source: "cv", title: "x" }), /most you can have/);
  rows.on = false; await assert.rejects(L.list(me), (e) => e.setup === true);
});

test("every Stand out design shows the whole address, and the Live CV never links to itself", () => {
  const cv = sample(), url = "https://cv.example.com/live/abcdefghjkmn"; cv.header.liveCv = url;
  for (const t of STANDOUT_TEMPLATES) assert.ok(renderStandout(sanitizeForOutput(cv), t.id).includes("cv.example.com/live/abcdefghjkmn<"), t.id);
  assert.ok(!require("../lib/liveCv").renderLive(sanitizeForOutput(cv)).includes("abcdefghjkmn"));
});

test("a Live CV tells Cloudflare to leave the email address alone", () => {
  const html = require("../lib/liveCv").renderLive(require("./fixtures/standout-sample.json"), { hosted: true });
  assert.match(html, /<body[^>]*><!--email_off-->[\s\S]*priya\.marlow@example\.com[\s\S]*<!--\/email_off--><\/body>/);
});
