// The Comquat Talent Showcase clears up after itself (lib/showcaseTidy.js).
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
process.env.COMQUAT_LINK_SECRET = "k".repeat(40);
const link = require("../lib/showcaseLink"), tidy = require("../lib/showcaseTidy");
const UID = "6f1c2a7e-1111-4222-8333-944455556666", DAY = 864e5;

// A stand-in for the private bucket, close to how Supabase behaves.
function bucket() {
  const files = new Map(); const down = new Set();
  const no = (m) => ({ data: null, error: { message: m } });
  const api = {
    upload: async (p, b) => (down.has("upload") ? no("storage down") : (files.set(p, String(b)), { data: {}, error: null })),
    remove: async (ps) => (down.has("remove") ? no("storage down") : (ps.forEach((p) => files.delete(p)), { data: [], error: null })),
    download: async (p) => (files.has(p) ? { data: { text: async () => files.get(p) }, error: null } : no("Object not found")),
    list: async (f, { search = "", limit = 100, offset = 0 } = {}) => (down.has("list") ? no("storage down") : { data: [...files.keys()].filter((p) => p.startsWith(`${f}/`)).map((p) => ({ name: p.slice(f.length + 1) })).filter((o) => !o.name.includes("/") && o.name.includes(search)).slice(offset, offset + limit), error: null }),
  };
  return { admin: { storage: { from: () => api } }, files, down };
}
let up, left;
beforeEach(() => {
  up = true; left = []; delete process.env.SHOWCASE;
  global.fetch = async (url, o) => { if (!up) throw new Error("recruiter app down"); assert.match(String(url), /\/showcase\/leave$/); left.push(JSON.parse(o.body).ref); return { ok: true, json: async () => ({ left: true }) }; };
});
const pending = (days) => JSON.stringify({ under18: true, payload: { name: "Sam Young", email: "sam@seeker.test" }, adult: { name: "Pat Young", email: "pat@parent.test", tokenHash: "x", askedAt: new Date(Date.now() - days * DAY).toISOString(), okAt: null } });

test("an unanswered trusted adult is forgotten after 7 days, and not before", async () => {
  const { admin, files } = bucket();
  files.set(`${UID}/showcase.json`, pending(6.9)); await tidy.asked(admin, UID);
  await tidy.round(admin);
  assert.match(files.get(`${UID}/showcase.json`), /pat@parent/, "still has time");
  await tidy.round(admin, Date.now() + DAY);
  const kept = files.get(`${UID}/showcase.json`);
  assert.ok(!/pat|Pat|sam|Sam|@/.test(kept), "no names or emails left: " + kept);
  assert.ok(JSON.parse(kept).adultLapsedAt); assert.equal(files.size, 1, "the note has gone too");
});
test("someone who said yes, or an account that has closed, is left alone", async () => {
  const { admin, files } = bucket();
  const yes = JSON.stringify({ joinedAt: "2026-01-01T00:00:00Z", under18: true, adult: { name: "Pat", email: "pat@parent.test", okAt: "2026-01-01T00:00:00Z" } });
  files.set(`${UID}/showcase.json`, yes); await tidy.asked(admin, UID); await tidy.asked(admin, UID.replace("6f", "7f"));
  await tidy.round(admin, Date.now() + 30 * DAY);
  assert.equal(files.get(`${UID}/showcase.json`), yes); assert.equal(files.size, 1);
});
test("closing an account clears the agency side, even with the showcase switched off", async () => {
  const { admin, files } = bucket(); files.set(`${UID}/showcase.json`, "{}");
  await tidy.closing(admin, UID);
  assert.deepEqual(left, [link.refFor(UID)]); assert.equal(files.size, 1);
});
test("recruiter app down: the account still closes, and it's tried again until it works", async () => {
  const { admin, files } = bucket(); files.set(`${UID}/showcase.json`, "{}"); up = false;
  await tidy.closing(admin, UID); files.delete(`${UID}/showcase.json`); // the account has gone
  assert.equal(files.size, 1); const note = [...files.keys()][0] + [...files.values()][0];
  assert.ok(!note.includes("6f1c2a7e"), "the note doesn't say who it was");
  await tidy.round(admin); assert.equal(files.size, 1, "still down, still waiting");
  up = true; await tidy.round(admin);
  assert.deepEqual(left, [link.refFor(UID)]); assert.equal(files.size, 0);
});
test("never joined: nothing is sent. Can't tell: we try anyway. Can't leave a note: the account doesn't close yet", async () => {
  const { admin, files, down } = bucket();
  await tidy.closing(admin, UID); assert.deepEqual(left, []); assert.equal(files.size, 0);
  down.add("list"); await tidy.closing(admin, UID); assert.equal(left.length, 1); down.clear();
  files.set(`${UID}/showcase.json`, "{}"); down.add("upload"); await assert.rejects(tidy.closing(admin, UID), /storage down/);
});
test("more than a thousand notes are all worked through", async () => {
  const { admin, files } = bucket(); for (let i = 0; i < 1003; i++) files.set(`_showcase/leave/js_${i}.txt`, "1");
  await tidy.round(admin); assert.equal(left.length, 1003); assert.equal(files.size, 0);
});
