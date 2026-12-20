const test = require("node:test");
const assert = require("node:assert");

// A fake website and a fake Resend, so nothing real is fetched or sent.
function fakeWorld({ broadcasts = [] } = {}) {
  const calls = [];
  const page = (n) => `<html><head><title>The Loudspeaker, Edition ${n} &middot; December 2026</title>
    <meta property="og:description" content="Edition ${n} description that is long enough to use.">
    <meta property="og:image" content="https://the-common-people.com/img/x.jpg"></head><body>
    <section><h2>From the editor.</h2><p>This is the editor's note, and it is comfortably longer than forty characters.</p><blockquote>q</blockquote></section>
    <article class="story"><h3>Story one</h3></article></body></html>`;
  global.fetch = async (url, opts = {}) => {
    const m = (opts.method || "GET");
    calls.push({ url, method: m, body: opts.body ? JSON.parse(opts.body) : null });
    const ok = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => (typeof j === "string" ? j : JSON.stringify(j)) });
    if (url.endsWith("/sitemap.xml")) return ok("<loc>https://the-common-people.com/loudspeaker-edition-07</loc><loc>https://the-common-people.com/loudspeaker-edition-08</loc>");
    const e = url.match(/loudspeaker-edition-(\d+)$/); if (e) return ok(page(e[1]));
    if (url.endsWith("/broadcasts") && m === "GET") return ok({ data: broadcasts });
    return ok({ id: "x" });
  };
  return calls;
}
const fresh = () => { delete require.cache[require.resolve("../lib/loudspeaker")]; process.env.RESEND_API_KEY = "test"; delete process.env.LOUDSPEAKER_AUTOSEND; return require("../lib/loudspeaker"); };
const at = (iso) => () => new Date(iso);

test("catch-up: preview goes to Neil on 20 Dec, not to the list", async () => {
  const calls = fakeWorld(); const ls = fresh();
  await ls.tick(at("2026-12-20T14:30:00Z"));
  const sends = calls.filter((c) => c.method === "POST");
  assert.equal(sends.length, 1);
  assert.match(sends[0].url, /\/emails$/);
  assert.match(sends[0].body.subject, /Edition 07 goes to Loudspeaker subscribers on Tuesday 22 December/);
  assert.ok(!calls.some((c) => /\/broadcasts$/.test(c.url) && c.method === "POST"));
});

test("catch-up: on 22 Dec at 9am it sends Edition 07 (not the newest) to the list, once", async () => {
  const calls = fakeWorld(); const ls = fresh();
  await ls.tick(at("2026-12-22T08:30:00Z")); // 8:30 UK, too early
  assert.equal(calls.filter((c) => c.method === "POST").length, 0);
  await ls.tick(at("2026-12-22T09:05:00Z"));
  await ls.tick(at("2026-12-22T09:20:00Z"));
  const b = calls.filter((c) => /\/broadcasts$/.test(c.url) && c.method === "POST");
  assert.equal(b.length, 1);
  assert.equal(b[0].body.name, "The Loudspeaker, Edition 07");
  assert.equal(b[0].body.send, true);
});

test("catch-up: never sends Edition 07 twice", async () => {
  const calls = fakeWorld({ broadcasts: [{ id: "b1", name: "The Loudspeaker, Edition 07", status: "sent" }] }); const ls = fresh();
  await ls.tick(at("2026-12-20T14:30:00Z"));
  await ls.tick(at("2026-12-22T09:05:00Z"));
  assert.equal(calls.filter((c) => c.method === "POST").length, 0);
});

test("catch-up: off switch stops it", async () => {
  const calls = fakeWorld(); const ls = fresh(); process.env.LOUDSPEAKER_AUTOSEND = "off";
  await ls.tick(at("2026-12-22T09:05:00Z"));
  assert.equal(calls.length, 0);
  delete process.env.LOUDSPEAKER_AUTOSEND;
});

test("normal schedule is unchanged: January sends on the last Friday", () => {
  const ls = fresh();
  assert.equal(ls.sendDay(2027, 1), 29);
  assert.equal(ls.sendDay(2026, 12), 18);
});
