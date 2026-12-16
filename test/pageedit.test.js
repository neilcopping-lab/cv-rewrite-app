// Edit on the page, the person's own order, the timeline and the marketing check (16 Dec 2026).
const test = require("node:test");
const assert = require("node:assert");
const { locate, cleanLayout } = require("../lib/pageEdit");
const { run } = require("../lib/marketingCheck");
const { STANDOUT_TEMPLATES, renderStandout, span, chart, stops } = require("../lib/standout");
const { sanitizeForOutput } = require("../lib/sanitize");
const sizing = require("../lib/sizing");
const { renderLive } = require("../lib/liveCv");
const sample = () => JSON.parse(JSON.stringify(require("./fixtures/standout-sample.json")));
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

test("every piece of text on the page can be found again in the real CV, at every length", () => {
  const cv = sample();
  for (const t of STANDOUT_TEMPLATES) for (const step of [0, 4, 8]) {
    const html = renderStandout(sanitizeForOutput({ ...sizing.trim({ ...cv, layout: { hidden: [] } }, step).cv }), t.id, { edit: true });
    let n = 0;
    for (const part of html.split(/(?=<div class="job")/)) {
      const role = (/^<div class="job"[^>]*data-role="(\d+)"/.exec(part) || [])[1];
      if (/^<div class="job"/.test(part) && role === undefined) continue;
      const own = role === undefined ? part : part.split("</section>")[0];
      for (const bit of role === undefined ? [part] : [own, part.slice(own.length)]) for (const m of bit.matchAll(/<span data-k="(\w+)">([\s\S]*?)<\/span>/g)) {
        const f = locate(cv, { k: m[1], was: unesc(m[2].replace(/<[^>]+>/g, "")), value: "New words here", role: bit === own ? role : "" });
        assert.ok(f.path, `${t.id} step ${step}: ${m[1]} "${m[2]}" ${f.error}`); n++;
      }
    }
    assert.ok(n > (t.id === "s-zine" ? 1 : 15), t.id);
  }
});

test("edits find the right line, quotes can't be changed, and a title can't be blanked", () => {
  const cv = { personalStatement: "I fix radios. I run events.", experience: [{ title: "A", company: "C", dates: "2020", responsibilities: ["Same line"], achievements: [] }, { title: "B", company: "D", dates: "2021", responsibilities: ["Other", "Same line"], achievements: [] }] };
  assert.deepEqual(locate(cv, { k: "responsibility", was: "same line", value: "x", role: "1" }), { path: "experience.1.responsibilities.1", value: "x" });
  assert.deepEqual(locate(cv, { k: "lead", was: "", value: "I mend clocks" }), { path: "personalStatement", value: "I mend clocks. I run events." });
  assert.equal(locate(cv, { k: "dates", was: "2021", value: "2021 to 2022", role: "1" }).path, "experience.1.dates");
  assert.ok(locate(cv, { k: "title", was: "A", value: "", role: "0" }).error);
  const me = { personalStatement: "I fix radios. I run events. I’d like to get your bookings online." };
  assert.equal(locate(me, { k: "intent", was: "x", value: "I want to train two juniors" }).value, "I fix radios. I run events. I want to train two juniors.");
  assert.equal(locate(me, { k: "rest", was: "x", value: "" }).value, "I fix radios. I’d like to get your bookings online.");
  assert.ok(locate(cv, { k: "quote", was: "x", value: "y" }).error);
  assert.ok(locate(cv, { k: "__proto__", was: "x", value: "y" }).error);
  assert.deepEqual(cleanLayout({ order: ["skills", "nope", "skills", "experience"], hidden: "x" }), { order: ["skills", "experience"], hidden: [] });
});

test("their order and what they've hidden are what the design draws", () => {
  const ids = (h) => [...h.matchAll(/data-sec="(\w+)"/g)].map((m) => m[1]).filter((x) => !["about", "course", "verbs", "exhibit"].includes(x));
  for (const t of STANDOUT_TEMPLATES.filter((x) => x.id !== "s-zine")) {
    const got = ids(renderStandout({ ...sample(), layout: { order: ["education", "experience"], hidden: ["match", "reply"] } }, t.id));
    assert.deepEqual(got.slice(0, 2), ["education", "experience"], t.id);
    assert.ok(!got.includes("match") && !got.includes("reply"));
  }
});

test("a photo shows in the Stand out designs, and only a real picture type gets in", () => {
  for (const t of STANDOUT_TEMPLATES) {
    assert.ok(renderStandout({ ...sample(), photo: { type: "image/jpeg", data: "/9j/AAA" } }, t.id).includes("data:image/jpeg;base64,/9j/AAA"), t.id);
    assert.ok(!/<img/.test(renderStandout({ ...sample(), photo: { type: "image/svg+xml", data: "AAA" } }, t.id)));
  }
});

test("the timeline uses real dates only, and leaves out what it can't be sure of", () => {
  const now = new Date("2026-12-16");
  assert.deepEqual(span("October 2017 to July 2026", now).map((x) => +x.toFixed(2)), [2017.75, 2026.58]);
  assert.equal(span("2019", now), null); assert.equal(span("", now), null); assert.equal(span("2022 to 2019", now), null);
  assert.ok(span("2024 to present", now)[1] > 2026.8);
  assert.equal(chart({ experience: [{ title: "A", dates: "2019 to 2020" }] }, now), null);
  const c = chart({ experience: [{ title: "A", dates: "2019 to 2020" }, { title: "B", dates: "2021 to present" }, { title: "C", dates: "2010 to 2015" }, { title: "D", dates: "ages ago" }] }, now);
  assert.deepEqual(c.jobs.map((j) => j.title), ["B", "A", "C"]);
  c.jobs.forEach((j) => assert.ok(j.x >= 0 && j.x + j.w <= 100.01));
  assert.ok(renderLive(sanitizeForOutput({ header: { name: "A B" }, experience: c.jobs })).includes("My career, to scale"));
});

test("The Course runs forwards: their moments, then every job, with nothing guessed", () => {
  const { cleanOthers } = require("../lib/testimonials");
  const o = cleanOthers({ moments: [{ when: "Age 13", what: "Paper round \u2014 loved it." }, { when: "2012", what: "Moved to Leeds" }, { when: "2001", what: "" }] });
  assert.deepEqual(o.moments, [{ when: "Age 13", what: "Paper round, loved it" }, { when: "2012", what: "Moved to Leeds" }]);
  const cv = { moments: o.moments, experience: [{ title: "Now", company: "C", dates: "2021 to present" }, { title: "Then", company: "D", dates: "2010 to 2015" }, { title: "Sometime", dates: "" }] };
  assert.deepEqual(stops(cv, new Date("2026-12-16")).map((s) => s.what), ["Paper round, loved it", "Then", "Moved to Leeds", "Now"]);
  assert.equal(stops({ ...cv, experience: Array.from({ length: 20 }, (_, i) => ({ title: "J" + i, dates: `${2000 + i} to ${2001 + i}` })) }).length, 12);
  for (const n of [0, 1, 2, 3, 5, 9, 12]) { const h = renderStandout({ ...sample(), moments: [], experience: Array.from({ length: n }, (_, i) => ({ title: "J" + i, dates: `${2000 + i} to ${2001 + i}` })) }, "s-course"); assert.doesNotMatch(h, /NaN|undefined|Infinity/); assert.equal((h.match(/class="st"/g) || []).length, n); }
});

test("The Verbs: every verb is earned by one of their own lines, and no line is used twice", () => {
  const { verbs } = require("../lib/standout");
  const cv = { experience: [{ company: "A", responsibilities: ["Taught Year 4", "Answered the phone"], achievements: ["Opened three shops", "Cut waste by 20%"] }, { company: "B", responsibilities: ["Cut costs"], achievements: [] }] };
  const v = verbs(cv);
  assert.deepEqual(v.map((x) => [x.say, x.x, x.where]), [["I open things.", "Opened three shops", "A"], ["I fix things.", "Cut waste by 20%", "A"], ["I teach.", "Taught Year 4", "A"]]);
  assert.equal(verbs({}).length, 0);
  assert.doesNotMatch(renderStandout({ header: { name: "A B" } }, "s-verbs"), /NaN|undefined/);
});

test("The Exhibition hangs their objects in their words, and always saves a space", () => {
  const { cleanOthers, asAnswers } = require("../lib/testimonials");
  const o = cleanOthers({ objects: [{ what: "A key.", when: "2019", why: "Opened up \u2014 every day" }, { what: "", why: "x" }, { what: "My gran's <b>tagine</b>", why: "" }] });
  assert.deepEqual(o.objects.map((x) => x.what), ["A key", "My gran's <b>tagine</b>"]);
  assert.ok(asAnswers(o)[0].answer.includes("Opened up, every day"));
  const h = renderStandout({ ...sample(), objects: o.objects }, "s-exhibit");
  assert.ok(h.includes("in two objects") && h.includes("Space saved") && h.includes("<svg") && !h.includes("<b>tagine"));
  for (const n of [0, 1, 5]) assert.doesNotMatch(renderStandout({ ...sample(), objects: Array.from({ length: n }, (_, i) => ({ what: "Thing " + i, when: "", why: "" })) }, "s-exhibit"), /NaN|undefined/);
});

test("The Zine goes round the sheet: front bottom right, top row upside down", () => {
  const h = renderStandout(sample(), "s-zine"), z = [...h.matchAll(/class="z" style="left:([\d.]+)mm;top:(\d+)mm;([^"]*)"/g)].map((m) => [Math.round(m[1] / 74.25), +m[2] / 105, /rotate/.test(m[3])]);
  assert.deepEqual(z, [[3, 1, false], [3, 0, true], [2, 0, true], [1, 0, true], [0, 0, true], [0, 1, false], [1, 1, false], [2, 1, false]]);
  assert.ok(!/rotate/.test(renderStandout(sample(), "s-zine", { edit: true })));
});

test("what they'd get: a rewrite only stands if it's whole, clear and traceable", () => {
  const { mergeWord, settleWords } = require("../lib/cvWriter"), raw = { word: "Quick", why: "Picked to launch Tate Professional" };
  assert.deepEqual(mergeWord(raw, { claim: "x", why: "y", ask: "What was Tate Professional?" }), { ...raw, ask: "What was Tate Professional?" });
  assert.deepEqual(mergeWord(raw, { claim: "", why: "y" }), raw); assert.deepEqual(mergeWord(raw, undefined), raw);
  const good = mergeWord(raw, { claim: "I take on more.", why: "Ran two jobs \u2014 at once.", means: "For you: Spare hands." });
  assert.deepEqual(good, { word: "Quick", claim: "I take on more", why: "Ran two jobs, at once.", means: "spare hands.", raw: raw.why });
  assert.deepEqual(settleWords([good], [{ text: "two jobs" }]), [raw]); assert.deepEqual(settleWords([good], []), [good]);
});

test("the stranger test points at insider names and letters, and leaves plain lines alone", () => {
  const st = (cv) => run(cv, null).items.find((x) => x.id === "stranger");
  const cv = { experience: [{ company: "RSPB", title: "Warden", responsibilities: ["Looked after RSPB hides", "Sat on the EDI group"], achievements: [] }], words: [{ word: "Quick", why: "Picked to launch Tate Professional", ask: "What was it?" }], read: { unclear: [{ line: "Not on the CV any more", ask: "?" }] } };
  assert.deepEqual(st(cv).lines.map((l) => [l.path, l.ask]), [["words.0.why", "What was it?"], ["experience.0.responsibilities.1", "What does EDI stand for?"]]);
  assert.equal(st({ experience: [{ responsibilities: ["Ran the UK team's HR desk"], achievements: [] }] }).ok, true);
});

test("at three pages the jobs that fit the advert best keep their detail, however old", () => {
  const job = (n, relevance) => ({ title: "T" + n, company: "C" + n, dates: "", relevance, level: "full", responsibilities: ["r" + n], achievements: ["a" + n], sources: { responsibilities: ["cv"], achievements: ["cv"] } });
  const { cv } = sizing.trim({ experience: [job(0, "medium"), job(1, "low"), job(2, "low"), job(3, "medium"), job(4, "low"), job(5, "high"), job(6, "low")] }, 9);
  assert.deepEqual(cv.experience.map((r) => r.title), ["T0", "T3", "T5", "Other roles"]);
  assert.equal(cv.allJobs.length, 7);
});

test("the marketing check is fair: it praises what works and points at what doesn't", () => {
  const dull = run({ personalStatement: "Experienced professional with a proven track record.", experience: [{ responsibilities: ["Managed social media", "Attended meetings"], achievements: [] }], header: {} }, { total: 4, strong: 1, partial: 0, rows: [{ status: "gap" }] });
  const by = (r, id) => r.items.find((x) => x.id === id);
  for (const id of ["promise", "customer", "benefit", "proof", "honest", "headline", "action"]) assert.equal(by(dull, id).ok, false, id);
  assert.deepEqual(by(dull, "benefit").lines[0], { text: "Managed social media", path: "experience.0.responsibilities.0" });
  const good = run({ personalStatement: "I started out at 17 washing up in a kitchen. I ran pubs, then hotels, so I know the job from the sink up and I can talk to anyone in the building. I tell people the truth. I'd like to get your new starters through their first month.", experience: [{ responsibilities: ["Ran the bar"], achievements: ["Grew sales 7%"] }], testimonials: [{ quote: "Great", name: "Emma" }], skillsMatch: [{ requirement: "French", status: "gap", proof: "GCSE French at school", plan: "Evening class" }], header: { contacts: { email: "a@b.c", phone: "1" } } }, { total: 2, strong: 1, partial: 1, rows: [] });
  assert.equal(good.working, 8);
  assert.equal(by(run({ ...{ skillsMatch: [{ requirement: "French", status: "gap", proof: "x", plan: "y" }] } }, null, { order: ["gaps", "experience"] }), "honest").ok, false);
  assert.ok(run({}, null).items.every((x) => x.text && x.from));
  assert.doesNotMatch(JSON.stringify(good) + JSON.stringify(dull), /[—–]/);
});
