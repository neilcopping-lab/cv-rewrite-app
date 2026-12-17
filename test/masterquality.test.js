// The CV Builder makes the same quality of CV as CV Rewrite (17 Dec 2026).
const test = require("node:test");
const assert = require("node:assert");
const masterCv = require("../lib/masterCv");
const { sanitizeForOutput } = require("../lib/sanitize");
const { STANDOUT_TEMPLATES, renderStandout } = require("../lib/standout");
const { renderFresh } = require("../lib/freshCv");
const { renderLive } = require("../lib/liveCv");
const behaviours = require("../lib/behaviours");
const house = require("../lib/house");
const fs = require("fs");
const ids = behaviours.ALL.slice(0, 2).map((b) => b.id);
const cv = () => masterCv.normalise({ header: { name: "Maya Okafor", contacts: { email: "maya@example.com" } }, personalStatement: "I stay calm when the queue's out of the door. I train everyone who joins.",
  experience: [{ title: "Career break", kind: "break", dates: "2021 to 2022" }, { title: "Shift supervisor", company: "The Corner Café", dates: "2022 to present", achievements: ["Cut food waste by 20%"], responsibilities: ["Lead a team of four"] }],
  skills: [{ skill: "Cash handling", proof: "Cash up three nights a week" }, { skill: "Nothing behind this", proof: "" }], behaviours: ids, behaviourProof: { [ids[0]]: "Ran the desk alone when two people were off" },
  values: [{ value: "Honest", why: "Rang a customer back to say we'd overcharged her" }, { value: "Own it", why: "" }], quotes: [{ quote: "The calmest person I've put on a Saturday.", name: "Jo Green", role: "Owner" }], quotesOk: true, moments: [{ when: "Age 13", what: "Paper round" }] });

test("every Stand out look and the Live CV work from the builder, and only proof gets on", () => {
  const out = sanitizeForOutput(masterCv.forStandout(cv()));
  assert.deepEqual(out.skills.map((s) => s.skill), ["Cash handling"]);
  assert.equal(out.words.length, 1); assert.match(out.words[0].why, /Ran the desk alone/);
  assert.deepEqual(out.values.map((v) => v.value), ["Honest"]);
  for (const t of STANDOUT_TEMPLATES) {
    const html = renderStandout(out, t.id, { screen: true });
    assert.doesNotMatch(html.replace(/<style>[\s\S]*?<\/style>/, ""), /undefined|NaN|\[object|<script|data-k=|Own it|Nothing behind this/, t.id);
    assert.ok(html.includes("Corner Café"), t.id); assert.ok(html.includes("overcharged"), t.id);
  }
  assert.ok(renderLive(out).includes("overcharged"));
});
test("quotes need the tick, stay word for word, and never go to the AI", () => {
  assert.ok(renderFresh(sanitizeForOutput(masterCv.forFresh(cv())), "f-sky").includes("The calmest person"));
  assert.equal(masterCv.forOutput({ ...cv(), quotesOk: false }).testimonials.length, 0);
  const text = masterCv.toText(cv());
  assert.ok(text.includes("Honest: Rang a customer back") && text.includes("Age 13: Paper round"));
  assert.ok(!text.includes("Jo Green") && !text.includes("calmest"));
});
test("design words that come back from the page are kept in shape, and can't carry code", () => {
  const n = masterCv.normalise({ ...cv(), story: { wins: [{ src: "Cut food waste by 20%", task: "Waste <b>less</b>", plain: "I cut waste.", job: "x", evil: 1 }, { task: "no line" }], jobs: [{ short: "x" }], zine: 5 } });
  assert.deepEqual(n.story.wins, [{ src: "Cut food waste by 20%", task: "Waste bless/b", plain: "I cut waste.", job: 0 }]);
  assert.equal(n.story.jobs.length, 0); assert.equal(masterCv.normalise({}).story, undefined);
});
test("both apps write to the same house rules", () => {
  for (const f of ["cvWriter", "enhance", "masterWriter"]) assert.ok(fs.readFileSync(require.resolve("../lib/" + f), "utf8").includes("${house.STRANGER}"), f);
  assert.match(house.OPENING, /STATEMENT OF INTENT/); assert.doesNotMatch(house.OPENING + house.STRANGER, /[\u2014\u2013]/);
});
