// The career file, draft answers, values and design words (16 Dec 2026).
const test = require("node:test");
const assert = require("node:assert");
const express = require("express");
const cf = require("../lib/careerFile");
const drafts = require("../lib/drafts");
const values = require("../lib/values");
const story = require("../lib/story");
const { mountCareerFile, remember } = require("../accounts/careerfile");
const { toText } = require("../lib/masterCv");
const { settleValues } = require("../lib/cvWriter");
const { cleanOthers, asAnswers } = require("../lib/testimonials");
const { locate } = require("../lib/pageEdit");
const { data, renderLive } = require("../lib/liveCv");
const shield = require("../lib/identityShield");
const sample = () => JSON.parse(JSON.stringify(require("./fixtures/standout-sample.json")));

// A stand-in for the signed-in person's own view of the database.
function fakeSb(tables) {
  return { from: (t) => {
    const rows = () => tables[t]; const q = { eq: () => q, select: () => q,
      maybeSingle: async () => (rows() ? { data: rows()[0] || null } : { error: { code: "42P01", message: "does not exist" } }),
      then: (ok, no) => Promise.resolve(rows() ? { data: rows() } : { error: { code: "42P01" } }).then(ok, no),
      upsert: async (r) => { tables[t] = [r]; return {}; } };
    return q;
  } };
}

test("the file keeps everything once, keeps the old lines, and puts the newest first", () => {
  const cv = sample(), st = { cvText: "Priya Marlow. Events. ".repeat(6), advertText: "Events Manager\nLeeds", cv, answers: [{ id: "g1", question: "Cvent?", answer: "I use Splash every week" }], others: { testimonials: cv.testimonials, moments: cv.moments, values: [{ value: "Say it early", why: "Rang the client that day" }] } };
  let f = cf.learn(cf.EMPTY(), st, { cvToText: toText });
  const again = cf.learn(f, st, { cvToText: toText });
  assert.deepEqual(cf.counts(again), cf.counts(f));
  const job = { title: "Senior Event Producer", company: "Northgate Events Ltd", dates: "2021 to present", responsibilities: [], achievements: ["Won the 2025 regional award"] };
  f = cf.learn(f, { advertText: "Another job", cv: { experience: [job] }, answers: [{ id: "g1", question: "Cvent?", answer: "I use Splash every week, and I've done the Cvent course" }] }, { cvToText: toText });
  assert.equal(f.jobs.length, cv.experience.length); // the same job, named slightly differently
  assert.equal(f.jobs[0].lines[0], "Won the 2025 regional award");
  assert.ok(f.jobs[0].lines.some((l) => /35%/.test(l)));
  assert.deepEqual(f.answers.map((a) => a.a), ["I use Splash every week, and I've done the Cvent course"]);
  assert.equal(f.cvs.filter((c) => c.kind === "written").length, 2);
  // Two lines with different figures are two different lines.
  assert.equal(cf.same("Grew sales by 20% in a year", "Grew sales by 30% in a year"), false);
});

test("what goes to the AI leaves out other people's words, and the shield covers the rest", () => {
  const f = cf.learn(cf.EMPTY(), { cvText: "Priya Marlow\npriya.marlow@example.com\n07700 900456\n12 Elm Street, Leeds LS1 4AB\nEvents ".padEnd(90, "x"), others: { testimonials: sample().testimonials } });
  assert.equal(f.quotes.length, 1);
  const text = cf.asText(f);
  assert.ok(!text.includes("Okafor") && !text.includes(f.quotes[0].quote.slice(0, 20)));
  shield.run(() => ({ texts: ["", text], names: ["Priya Marlow"] }), () => {
    const m = shield.mask(text).text || shield.mask(text).texts[0];
    assert.ok(!/priya\.marlow@|900456|LS1 4AB|Marlow/.test(String(m)), String(m).slice(0, 200));
  });
});

test("anything can be taken out, and emptied means empty", () => {
  let f = cf.learn(cf.EMPTY(), { cvText: "A CV with plenty of words in it. ".repeat(4), cv: sample(), advertText: "x" }, { cvToText: toText }); f.on = true;
  const line = f.jobs[0].lines[0];
  f = cf.forgetLine(f, 0, line); assert.ok(!f.jobs[0].lines.includes(line));
  const id = f.cvs[0].id; f = cf.forget(f, "cvs", id); assert.ok(!f.cvs.some((c) => c.id === id));
  f = cf.forget(f, "skills", "0"); assert.equal(f.skills.length, sample().skills.length - 1);
  assert.deepEqual(cf.forget(f, "__proto__", "0"), cf.normalise(f));
  f = cf.forget(f, "all"); assert.equal(cf.hasContent(f), false); assert.equal(f.on, true);
  assert.deepEqual(cf.normalise("rubbish"), { ...cf.EMPTY(), since: "" });
});

test("nothing is kept until it's switched on, and switching on brings in what they've already saved", async () => {
  const tables = { career_files: [], master_cvs: [], job_hunt: [{ title: "Producer", company: "Acme", cv_text: "My old CV. ".repeat(30), updated_at: "2026-11-01T00:00:00Z" }], stories: [{ title: "The power cut", action: "Moved 300 guests in five hours", updated_at: "2026-11-02T00:00:00Z" }] };
  const req = { user: { id: "u1" }, sb: fakeSb(tables) };
  assert.equal(await remember(req, { cvText: "Words ".repeat(20) }), false);
  assert.deepEqual(tables.career_files, []);
  const app = express(); app.use(express.json());
  const api = express.Router(); app.use("/a", api);
  const pass = (r, _s, n) => n();
  mountCareerFile(api, { needUser: (r, s, n) => { if (r.headers["x-out"]) return s.status(401).json({}); r.user = req.user; r.sb = req.sb; n(); }, writeLimit: pass, requireJson: pass });
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}/a/career-file`;
  const post = (b) => fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
  try {
    assert.equal((await fetch(base, { headers: { "x-out": "1" } })).status, 401);
    assert.equal((await fetch(base).then((r) => r.json())).on, false);
    const on = await post({ on: true });
    assert.equal(on.on, true); assert.equal(on.file.cvs[0].title, "Producer, Acme"); assert.equal(on.file.answers[0].a, "Moved 300 guests in five hours");
    assert.equal(await remember(req, { cvText: "Brand new CV words. ".repeat(10) }), true);
    const got = await fetch(base).then((r) => r.json());
    assert.equal(got.cvs.length, 2); assert.equal(got.file, undefined);
    assert.ok((await fetch(`${base}/cv/${got.cvs[0].id}`).then((r) => r.json())).text.startsWith("Brand new CV"));
    assert.equal((await fetch(`${base}/cv/nope`)).status, 404);
    assert.equal((await post({ forget: { kind: "all" } })).counts.cvs, 0);
    delete tables.career_files; // before the SQL has been run
    assert.equal((await fetch(base)).status, 503);
  } finally { srv.close(); }
});

test("a draft is a head start: no new figures, no unfilled gaps, and it can't vouch for itself", () => {
  const src = "I trained 12 starters at Halton. Churn went from 18% to 9%.";
  const out = drafts.clean({ drafts: [{ id: "[a]", draft: "I trained 12 starters [over how long?].", from: "your CV." }, { id: "b", draft: "I trained 40 starters there." }, { id: "c", draft: "Not a question we asked." }, { id: "d", draft: "[what?]" }] }, ["a", "b", "d"], src);
  assert.deepEqual(out, { a: { draft: "I trained 12 starters [over how long?].", from: "your CV" } });
  assert.equal(drafts.fillOrDrop("I trained 12 starters [over how long?]."), "I trained 12 starters.");
  assert.equal(drafts.fillOrDrop("I use Splash. I'd learn Cvent by [how?]."), "I use Splash.");
  const marked = drafts.mark([{ id: "a", answer: out.a.draft, draft: out.a.draft }, { id: "b", answer: "I trained them in a week", draft: out.a.draft }, { id: "c", answer: "Mine" }]);
  assert.deepEqual(marked.map((a) => [a.id, !!a.drafted, !!a.changed]), [["a", true, false], ["b", true, true], ["c", false, false]]);
  assert.deepEqual(drafts.sourceAnswers(marked).map((a) => a.id), ["b", "c"]);
  assert.ok(marked.every((a) => !/[[\]]/.test(a.answer) && a.draft === undefined));
});

test("their values are found, never made up, and yours need an example", () => {
  const ad = "Events Manager\nOur values: Say it early, Own it, Look after the crew\nApply now";
  assert.deepEqual(values.fromAdvert(ad).map((v) => v.value), ["Say it early", "Own it", "Look after the crew"]);
  assert.deepEqual(values.fromAdvert(ad, ["Own it", "Be brilliant"]).map((v) => v.value), ["Own it", "Say it early", "Look after the crew"]);
  assert.deepEqual(values.fromAdvert("What we stand for\n- Honesty\n- One team\n\nThe role\n- Driving", ["Honesty"]).map((v) => v.value), ["Honesty", "One team"]);
  assert.deepEqual(values.fromAdvert("We need a driver."), []);
  const o = cleanOthers({ values: [{ value: "Own it", theirs: true, why: "" }, { value: "Honest", why: "" }, { value: "People first", theirs: true, why: "I sat with her [when?].", draft: "I sat with her [when?]." }] });
  assert.deepEqual(o.values.map((v) => [v.value, v.why, !!v.drafted]), [["Own it", "", false], ["People first", "I sat with her.", true]]);
  assert.equal(values.asAnswers(o.values, { proof: true }).length, 0);
  const rep = values.report({ values: [{ value: "own it", proof: "x" }] }, o.values);
  assert.deepEqual(rep.map((r) => r.ok), [true, false]); assert.ok(rep[1].idea);
  assert.deepEqual(settleValues([{ value: "A", proof: "Saved £9k", raw: "I found the mistake" }, { value: "B", proof: "Saved £9k" }], [{ text: "£9k" }]), [{ value: "A", proof: "I found the mistake", raw: "I found the mistake" }]);
  assert.ok(!JSON.stringify(asAnswers(o)).includes("Own it"));
});

test("design words die with their line, can't grow a figure, and stay theirs once changed", () => {
  const cv = sample(), src = cv.experience[0].achievements[0];
  const t = story.tidy({ wins: [{ line: "0.0", task: "Keep clients", head: "Bookings up 35%", plain: "I got clients back.", num: "35%", unit: "more bookings" }, { line: "0.1", task: "x", plain: "I saved £900k." }, { line: "9.9", task: "x", plain: "y" }], jobs: [{ job: 0, matters: "I ran 400 events" }] }, cv);
  assert.equal(t.wins.length, 1); assert.equal(t.wins[0].src, src); assert.equal(t.jobs[0].matters, undefined);
  cv.story = t;
  assert.equal(story.wins(cv, 6)[0].plain, "I got clients back.");
  const found = locate(cv, { k: "w_plain", was: "I got clients back.", value: "They came back." });
  assert.equal(found.path, "story.wins.0.plain");
  t.wins[0].off = true; assert.ok(!story.wins(cv, 12).some((w) => w.line === src)); delete t.wins[0].off;
  cv.experience[0].achievements.shift(); assert.ok(!story.wins(cv, 12).some((w) => w.plain === "I got clients back."));
});

test("the Live CV only says what's on the CV, and says so when it isn't", () => {
  const cv = sample(), d = data(cv), whole = JSON.stringify(cv).toLowerCase();
  for (const v of d.V) assert.ok(v.p.length > 3);
  assert.match(d.no, /won't guess/);
  for (const n of JSON.stringify([d.P.map((x) => [x.h, x.t, x.w]), d.Q, d.V]).match(/\d[\d,.]*\d/g) || []) assert.ok(whole.includes(n.replace(/[.,]$/, "")), n);
  assert.ok(!renderLive({ ...cv, layout: { hidden: ["said"] } }).includes("The only producer"));
});
