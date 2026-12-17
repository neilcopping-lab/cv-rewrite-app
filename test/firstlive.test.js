// What the first real run on the live site showed up (17 Dec 2026).
const test = require("node:test");
const assert = require("node:assert");
const drafts = require("../lib/drafts");
const marketing = require("../lib/marketingCheck");
const { renderStandout } = require("../lib/standout");

const source = "Restaurant Manager, The Copper Kettle, Leeds. March 2020 to present. Cut food waste from 9% to 4% in a year. Ran the place on my own for three months.";
const one = (draft) => (drafts.clean({ drafts: [{ id: "g1", draft }] }, ["g1"], source).g1 || {}).draft || "";

test("our own idea in a bracket becomes a question, however long it was", () => {
  const d = one("I've only run one site. I'd get up to speed by [spending time at each site early on and setting the same systems across all of them?].");
  assert.equal(d, "I've only run one site. I'd get up to speed by [how?].");
  assert.equal(drafts.fillOrDrop("I've only run one site. I'd get up to speed by [spending time at each site early on and setting the same systems across all of them, every single week?].").trim(), "I've only run one site.");
  assert.equal(one("I trained the new starters [how many?]."), "I trained the new starters [how many?].");
});
test("a draft never works out how long, and never talks about what's missing from the CV", () => {
  assert.equal(one("I live in Leeds. I've spent four years running The Copper Kettle."), "I live in Leeds.");
  assert.match(one("I ran the place on my own for three months."), /three months/);
  assert.equal(one("I haven't said whether I hold a full licence or have a car."), "");
  assert.equal(one("I've done cashing up and rotas every week for years."), "I've done cashing up and rotas.");
  assert.match(one("I haven't run a group of sites before, but I've run one."), /haven't run a group/);
});
test("letters the advert uses itself aren't called insider talk", () => {
  const cv = { personalStatement: "I run busy kitchens and I like them tidy.", experience: [{ company: "A", title: "B", responsibilities: ["Reported on the P&L every month to the two owners"], achievements: [] }] };
  const ok = (ad) => marketing.run(cv, null, null, ad).items.find((x) => x.id === "stranger").ok;
  assert.equal(ok(""), false);
  assert.equal(ok("Good with budgets and P&L"), true);
});
test("The Course: a job with no dates goes last, not first", () => {
  const job = (title, dates) => ({ company: title + " Ltd", title, dates, responsibilities: ["Did a good thing there"], achievements: [] });
  const html = renderStandout({ header: { name: "Maya Testwell", contacts: {} }, personalStatement: "I cook.", experience: [job("Manager", "March 2020 to present"), job("Waitress", "2013 to 2016"), job("Volunteer cook", "")] }, "s-course");
  const at = ["Waitress", "Manager", "Volunteer cook"].map((x) => html.indexOf(`>${x}<`));
  assert.ok(at[0] > 0 && at[0] < at[1] && at[1] < at[2], String(at));
  assert.ok(!html.includes('stroke="currentColor"'));
});
