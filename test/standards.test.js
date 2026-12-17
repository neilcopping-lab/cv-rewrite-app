// What good looks like: the content standards, the top-up and the right quote (16 Dec 2026).
const test = require("node:test");
const assert = require("node:assert");
const { check, figures, around } = require("../lib/standards");
const { addIn } = require("../lib/cvWriter");
const { rank } = require("../lib/testimonials");
const sizing = require("../lib/sizing");
const by = (r, id) => r.items.find((x) => x.id === id);

test("figures match however they're written, and the lost ones show the line they came from", () => {
  assert.deepEqual([...figures("£500,000, £500k, £1.4m, 77 per cent and 77%.").keys()], ["£500000", "£1400000", "77%"]);
  const cv = { experience: [{ title: "A", responsibilities: ["Found £500k in savings"], achievements: [] }] };
  const r = by(check(cv, { cvText: "• Found £500,000 in savings\n• Grew breakfast by 7% in its first year\n" }), "lost");
  assert.equal(r.ok, false); assert.deepEqual(r.fix, [{ kind: "lost", label: "7%", text: "Grew breakfast by 7% in its first year" }]);
  assert.equal(by(check(cv, { cvText: "Found £500,000" }), "lost").ok, true);
  assert.equal(around("One. Two 5% here. Three", 9), "Two 5% here");
});

test("a thin CV is told exactly where it's thin, and a full one isn't nagged", () => {
  const thin = { experience: [{ title: "Manager", company: "Inn", relevance: "high", responsibilities: ["Ran it"], achievements: [] }, { title: "Temp", relevance: "low", responsibilities: [], achievements: [] }], skills: [{ skill: "x", proof: "y" }], skillsMatch: [], personalStatement: "I want to (your plan goes here)." };
  const r = check(thin, { report: { rows: [{ requirement: "Manage outside agencies" }] }, fill: [1, 0.3, 0.9] });
  for (const id of ["space", "answers", "jobs", "skills", "enough", "finished"]) assert.equal(by(r, id).ok, false, id);
  assert.match(by(r, "space").text, /Page 2 has white space/);
  assert.deepEqual(by(r, "answers").fix.map((f) => [f.kind, f.index]), [["match", 0]]);
  assert.deepEqual(by(r, "jobs").fix.map((f) => f.label), ["Manager, Inn"]); // the low-relevance job is left alone
  const line = (n) => `Led a team of ${n} people through a hotel opening in Leeds and kept every one of them for the first year`;
  const full = { personalStatement: "I started out washing up at 17. ".repeat(40), experience: [1, 2].map((k) => ({ title: "Job" + k, company: "C", relevance: "high", responsibilities: [line(k * 10), line(k * 10 + 1)], achievements: [`Grew bookings ${k}7% in a year and won the regional prize for it`] })),
    skills: [1, 2, 3, 4, 5].map((k) => ({ skill: "S" + k, proof: line(k * 100) })), skillsMatch: [{ requirement: "Managing outside agencies", proof: "Ran three agencies for a hotel group at Northgate" }] };
  const ok = check(full, { report: { rows: [{ requirement: "Manage outside agencies" }] }, fill: [1, 0.95, 0.7] });
  assert.deepEqual(ok.items.filter((x) => !x.ok).map((x) => x.id), []);
  assert.doesNotMatch(JSON.stringify([r, ok]), /[—–]|undefined/);
});

test("the top-up only adds: nothing twice, nothing to a job that isn't there, never a gap dressed up", () => {
  const cv = { experience: [{ title: "A", company: "B", level: "full", responsibilities: ["Ran the bar"], achievements: [], sources: { responsibilities: ["cv"], achievements: [] } }], skills: [], skillSources: [], skillsMatch: [{ requirement: "French", proof: "Lived in Lyon" }] };
  const n = addIn(cv, { jobs: [{ job: 0, text: "Ran the bar." }, { job: 0, text: "Grew takings 12% — in a year", result: true }, { job: 9, text: "Something from nowhere" }], skills: [{ skill: "Bar work", proof: "Ran a busy bar" }], answers: [{ requirement: "French", proof: "again" }, { requirement: "Cellar", status: "gap", proof: "none" }, { requirement: "Rotas", status: "strong", proof: "Wrote them for 12 people" }] }, { cvText: "Ran the bar. Grew takings 12% in a year" });
  assert.equal(n, 3);
  assert.deepEqual(cv.experience[0].achievements, ["Grew takings 12%, in a year"]); assert.deepEqual(cv.experience[0].sources.achievements, ["cv"]);
  assert.deepEqual(cv.skillsMatch.map((m) => m.requirement), ["French", "Rotas"]);
  assert.equal(addIn(cv, {}), 0);
});

test("the quote about this job goes first, word for word, however the list was ordered", () => {
  const list = [{ quote: "It is a pleasure to work with Sam. She listens, observes and learns.", name: "Ann" }, { quote: "Sam understands clients. One of her strengths is her grasp of marketing, both creative and technical. I would recommend her.", name: "Bo" }];
  const r = rank(list, { title: "Marketing Manager", advert: "Marketing manager for a restaurant group" });
  assert.equal(r[0].name, "Bo"); assert.equal(r[0].best, "One of her strengths is her grasp of marketing, both creative and technical.");
  for (const q of r) assert.ok(list.find((x) => x.name === q.name).quote.includes(q.best));
  assert.equal(rank([], {}).length, 0);
});

test("a best fit takes an extra page rather than throw away what sells them", async () => {
  const draw = (per) => (c) => Object.assign(Buffer.from("/Type /Page ".repeat(Math.ceil(c.experience.reduce((t, r) => t + r.responsibilities.length + r.achievements.length, 0) / per))), { pageFill: [1, 1, 1, 0.8] });
  const cv = { experience: Array.from({ length: 8 }, (_, i) => ({ title: "T" + i, relevance: i < 6 ? "high" : "low", level: "full", responsibilities: Array.from({ length: 5 }, (_, j) => `r${i}.${j}`), achievements: ["a" + i] })) };
  const auto = await sizing.fit(cv, 3, draw(6), { auto: true }), strict = await sizing.fit(cv, 3, draw(6));
  assert.equal(auto.pages, 4); assert.ok(auto.left.length < strict.left.length); assert.equal(strict.pages <= 3 || !strict.fits, true);
});
