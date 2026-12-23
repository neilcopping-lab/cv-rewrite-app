// The Comquat Talent Showcase from the job seeker's side (lib/showcaseLink.js).
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

test("off unless SHOWCASE=on and the shared secret are both set", () => {
  delete require.cache[require.resolve("../lib/showcaseLink")];
  const sl = require("../lib/showcaseLink");
  delete process.env.SHOWCASE; process.env.COMQUAT_LINK_SECRET = "k".repeat(40);
  assert.equal(sl.enabled(), false);
  process.env.SHOWCASE = "on"; process.env.COMQUAT_LINK_SECRET = "short";
  assert.equal(sl.enabled(), false);
  process.env.COMQUAT_LINK_SECRET = "k".repeat(40);
  assert.equal(sl.enabled(), true);
  delete process.env.SHOWCASE;
});

test("the agency only gets a reference, never the account id", () => {
  const sl = require("../lib/showcaseLink");
  process.env.COMQUAT_LINK_SECRET = "k".repeat(40);
  const uid = "6f1c2a7e-1111-4222-8333-944455556666";
  const ref = sl.refFor(uid);
  assert.equal(ref, sl.refFor(uid), "same person, same reference");
  assert.notEqual(ref, sl.refFor("6f1c2a7e-1111-4222-8333-944455556667"));
  assert.ok(!ref.includes("6f1c2a7e") && /^[A-Za-z0-9_-]{16,80}$/.test(ref), "matches what Candidate Engine accepts");
});

test("the profile sent to the agency leaves pay out", () => {
  const sl = require("../lib/showcaseLink");
  const text = sl.profileText({ headline: "Friendly bar host", about: "I run a busy bar.", strengths: [{ skill: "Calm", proof: "Saturday nights" }], values: ["Fairness"], lookingFor: { roles: "Bar", where: "Watford", hours: "Evenings", start: "Now", pay: "£13 an hour" } });
  assert.match(text, /Friendly bar host/);
  assert.match(text, /Calm: Saturday nights/);
  assert.match(text, /Hours: Evenings/);
  assert.ok(!/£13|pay/i.test(text), "pay is for the interview, not the referral");
});

test("the showcase box is hidden until the showcase is open", () => {
  const html = fs.readFileSync(path.join(__dirname, "../accounts/public/me.html"), "utf8");
  assert.match(html, /class="lv-block lv-white hidden" id="lv-showcase"/);
  assert.match(html, /\/account\/showcase\.js/);
  const js = fs.readFileSync(path.join(__dirname, "../accounts/public/showcase.js"), "utf8");
  assert.ok(!/innerHTML/.test(js), "everything goes on the page as text");
});

test("deleting an account takes the card down first", () => {
  const src = fs.readFileSync(path.join(__dirname, "../accounts/index.js"), "utf8");
  const i = src.indexOf("async function closeAccount"), j = src.indexOf("removeAllFor", i);
  assert.ok(src.slice(i, j).includes('showcaseTidy").closing(admin, user.id)'));
});
