// The welcome card (account/welcome.js; Neil, 11 Dec 2026): a greeting and one of
// 100 lines on signing in or reopening an app, shuffled, no repeats until all 100
// have shown, with each person's place kept in their account settings.
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { clean } = require("../accounts/welcomeBag");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

function load() {
  const mem = {};
  const win = { localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } }, sessionStorage: { getItem: () => null, setItem: () => {} } };
  vm.runInNewContext(read("accounts/public/welcome.js"), { window: win, document: { currentScript: null }, Promise, Math, JSON, Array, Number, Date });
  return win.ComquatWelcome;
}

test("100 different lines, no long dashes", () => {
  const W = load();
  assert.strictEqual(W.lines.length, 100);
  assert.strictEqual(new Set(W.lines).size, 100);
  for (const l of W.lines) assert.doesNotMatch(l, /[—–]/, l);
});

test("every line plays once before any comes round again", async () => {
  const W = load();
  let last = null;
  for (let round = 1; round <= 3; round++) {
    const seen = new Set();
    for (let i = 0; i < 100; i++) {
      const it = await W.next({ userId: "me" });
      if (i === 0 && last !== null) assert.notStrictEqual(it.index, last);
      seen.add(it.index);
      if (i === 99) last = it.index;
    }
    assert.strictEqual(seen.size, 100);
  }
});

test("only a tidy list is saved to the account", () => {
  const order = Array.from({ length: 100 }, (_, i) => i);
  assert.deepStrictEqual(clean({ v: 1, order, pos: 5, round: 2 }), { v: 1, order, pos: 5, round: 2 });
  assert.strictEqual(clean(null), null);
  assert.strictEqual(clean({ order: ["a"], pos: 0 }), null);
  assert.strictEqual(clean({ order, pos: 101 }), null);
  assert.strictEqual(clean({ order: [], pos: 0 }), null);
  assert.strictEqual(clean({ order, pos: 0, round: -4 }).round, 1);
});

test("the app pages load the card in their own colours", () => {
  const want = { "public/app.html": "#B44E00", "public/index.html": "#B44E00", "public/cv-builder.html": "#7C3AED", "public/master.html": "#7C3AED", "public/options-app.html": "#17191C", "accounts/public/me.html": "#7C3AED" };
  for (const [f, c] of Object.entries(want)) assert.ok(read(f).includes(`<script src="/account/welcome.js?v=20261211b" data-accent="${c}" defer></script>`), f);
  const idx = read("accounts/index.js");
  assert.match(idx, /api\.get\("\/welcome", needUser/);
  assert.match(idx, /api\.post\("\/welcome", writeLimit, requireJson, needUser/);
});
