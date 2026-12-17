"use strict";
// Job Finder and the Job Seekers app (17 Dec 2026).
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const J = require("../lib/findjobs");
const root = path.join(__dirname, ".."), read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const KEYS = ["REED_API_KEY", "ADZUNA_APP_ID", "ADZUNA_APP_KEY", "APPRENTICESHIPS_API_KEY", "FIND_JOBS", "FIND_JOBS_DEMO", "REED_SAID_YES"];
test.beforeEach(() => KEYS.forEach((k) => delete process.env[k]));

test("it's on when there's a board to search, unless it's switched off; Reed only counts once they've said yes", () => {
  assert.equal(J.on(), false); process.env.REED_API_KEY = "x"; assert.equal(J.on(), false); process.env.REED_SAID_YES = "yes"; assert.equal(J.on(), true); process.env.FIND_JOBS = "off"; assert.equal(J.on(), false);
});
test("only a first half of a postcode ever leaves, and three titles at most", () => {
  const q = J.ask({ titles: "Chef, chef, Cook, Baker, Waiter", town: "SG5 1AB", miles: 7, salary: "25000" });
  assert.equal(q.town, "SG5"); assert.equal(q.titles.length, 3); assert.equal(q.miles, 10); assert.equal(q.salary, 25000);
  assert.throws(() => J.ask({ titles: "", town: "Hitchin" }), /job title/); assert.throws(() => J.ask({ titles: "Chef", town: "" }), /town/);
});
test("the closest jobs come first, and no score is ever shown", () => {
  assert.equal(J.order([{ status: "strong" }, { status: "gap" }]), 50); assert.equal(J.order([]), null);
  const out = J.show({ id: "1", title: "Chef", board: "reed", url: "https://x", order: 63, rows: [] }); assert.ok(!("order" in out) && !("percent" in out));
  assert.doesNotMatch(read("public/js/job-finder.js") + read("public/job-finder.html"), /%<|percent|match<|best match/i);
  assert.deepEqual(J.tidyRows([{ need: "Cooking \u2014 daily", status: "strong", why: "ok", percent: 99 }, { need: "x", status: "brilliant" }, null]), [{ need: "Cooking, daily", status: "strong", why: "ok" }]);
});
test("boards are asked for jobs and told nothing about the person; the same job on two boards shows once", async () => {
  process.env.REED_API_KEY = "rk"; process.env.REED_SAID_YES = "yes"; process.env.ADZUNA_APP_ID = "a"; process.env.ADZUNA_APP_KEY = "b";
  const seen = [], was = global.fetch;
  global.fetch = async (u) => { seen.push(String(u)); const reed = /reed/.test(u); return { ok: true, json: async () => ({ results: reed ? [{ jobId: 1, jobTitle: "Head Chef", employerName: "The Plough Ltd", locationName: "Hitchin", jobDescription: "<p>Run it &amp; love it</p>", jobUrl: "https://www.reed.co.uk/jobs/1", date: "16/12/2026" }] : [{ id: 9, title: "Head <strong>Chef</strong>", company: { display_name: "The Plough Ltd" }, location: { display_name: "Hitchin" }, description: "Run", redirect_url: "https://www.adzuna.co.uk/9", created: "2026-12-16T09:00:00Z" }, { id: 10, title: "Bad", redirect_url: "javascript:alert(1)" }] }) }; };
  try {
    const { jobs, quiet } = await J.gather(J.ask({ titles: "Head chef", town: "Hitchin" }));
    assert.equal(jobs.length, 1); assert.deepEqual(quiet, []); assert.equal(jobs[0].title, "Head Chef"); assert.equal(jobs[0].about, "Run it & love it"); assert.deepEqual(J.show(jobs[0]).also, ["Adzuna"]);
    assert.equal(seen.length, 2); for (const u of seen) assert.doesNotMatch(u, /@|[?&]name=|cv=/i);
    global.fetch = async (u) => { if (/reed/.test(u)) throw new Error("down"); return { ok: true, json: async () => ({ results: [] }) }; };
    assert.deepEqual((await J.gather(J.ask({ titles: "Chef", town: "Luton" }))).quiet, ["Reed"]);
  } finally { global.fetch = was; }
});
test("one person can't open another person's search", () => {
  const id = J.keep("u1", { jobs: [], quiet: [] }); assert.ok(J.kepts("u1", id)); assert.equal(J.kepts("u2", id), null); assert.equal(J.kepts("u1", "nope"), null);
});
test("the AI is told a gap on the CV isn't a gap in the person, and to ignore who they are", () => {
  const p = J.prompt([{ title: "Chef", town: "Luton", about: "Cook" }], "CV");
  assert.match(p.system, /Never write that they haven't done something/); assert.match(p.system, /age, sex, race, religion, disability/); assert.match(p.system, /ignore them/);
});
test("the app: its own name, colour and icons, all there; nothing personal kept on the phone", () => {
  const m = JSON.parse(read("public/manifest-jobseekers.webmanifest"));
  assert.equal(m.theme_color, "#FF5C93"); assert.equal(m.name, "Comquat for Job Seekers");
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(root, "public", i.src)), i.src);
  const files = read("public/sw.js").match(/FILES = (\[.*?\])/)[1]; assert.doesNotMatch(files, /api|account|app\.html|jobseekers\.html/);
  for (const f of JSON.parse(files)) assert.ok(fs.existsSync(path.join(root, "public", f)), f);
  for (const f of ["public/app.html", "public/index.html", "accounts/public/me.html", "public/jobseekers.html", "public/job-finder.html"]) { const h = read(f); assert.match(h, /manifest-jobseekers/); assert.match(h, /cq-app\.js/); assert.equal((h.match(/theme-color/g) || []).length, 1, f); }
  assert.doesNotMatch(read("public/example-live-cv.html"), /manifest-jobseekers/, "an employer opening a Live CV isn't asked to install it");
});
test("real apprenticeships: version 2, every page, the right town and pay in words, no contact names", async () => {
  process.env.APPRENTICESHIPS_API_KEY = "ak"; const was = global.fetch, seen = [];
  const v = (n, o = {}) => ({ title: `Chef apprentice ${n}`, description: "Cook with us", closingDate: "2099-01-01T00:00:00Z", postedDate: "2026-12-01T00:00:00Z", wage: { wageType: "ApprenticeshipMinimum" }, hoursPerWeek: 37, expectedDuration: "18 months", addresses: [{ addressLine1: "1 High St", addressLine3: "Hitchin", postcode: "SG5 1AA" }], employerName: "Test Kitchen", employerContactName: "Private Person", employerContactEmail: "private@example.com", course: { title: "Production chef (level 2)", route: "Catering and hospitality" }, vacancyUrl: "https://www.findapprenticeship.service.gov.uk/x" + n, vacancyReference: "VAC100" + n, ...o });
  global.fetch = async (u, o = {}) => { u = String(u); seen.push([u, o.headers]); const j = (d) => ({ ok: true, json: async () => d });
    if (/postcodes/.test(u)) return j({ result: [{ latitude: 51.94, longitude: -0.28 }] });
    if (/PageNumber=1/.test(u)) return j({ totalPages: 2, vacancies: [v(1), v(2, { closingDate: "2020-01-01T00:00:00Z" }), v(3, { title: "Bricklayer", description: "Walls", course: { title: "Bricklayer", route: "Construction" } })] });
    if (/PageNumber=2/.test(u)) return j({ totalPages: 2, vacancies: [v(4, { employerName: "Other Kitchen", wage: { wageType: "Custom", wageAmount: 21000, wageUnit: "Annually" }, isNationalVacancy: true, addresses: [] })] });
    return j(v(1, { fullDescription: "<p>Prep veg</p>", skills: ["Team working"], qualifications: [{ weighting: "Desired", qualificationType: "GCSE", subject: "English", grade: "4" }] })); };
  try {
    const { jobs, quiet } = await J.gather(J.ask({ titles: "Chef, Head chef", town: "Hitchin" }));
    assert.deepEqual(quiet, []); assert.deepEqual(jobs.map((x) => x.town).sort(), ["Anywhere in England", "Hitchin"]); assert.deepEqual(jobs.map((x) => x.pay).sort(), ["National Minimum Wage for apprentices", "£21,000 a year"]);
    assert.equal(seen.filter(([u]) => /PageNumber/.test(u)).length, 2, "two titles, one look"); assert.ok(seen.filter(([u]) => /apprenticeships/.test(u)).every(([, h]) => h["X-Version"] === "2"));
    const t = await J.BOARDS.apprenticeships.full(jobs[0]); assert.match(t, /Prep veg/); assert.match(t, /GCSE English 4 \(Desired\)/); assert.doesNotMatch(JSON.stringify(jobs) + t, /Private|private@/);
  } finally { global.fetch = was; }
});
test("the private link: the link itself isn't in the code, and a wrong one does nothing", () => {
  assert.equal(J.tryKey("x".repeat(24)), false); assert.equal(J.tryKey(undefined), false); assert.equal(J.tryKey(""), false);
});
test("a key pasted with other words, or split by a space, still works", async () => {
  const was = global.fetch, k = "0123456789abcdef0123456789abcdef", sent = new Set();
  global.fetch = async (u, o = {}) => { if (/apprenticeships/.test(u)) sent.add(o.headers["Ocp-Apim-Subscription-Key"]); return { ok: true, json: async () => (/postcodes/.test(u) ? { result: [{ latitude: 51.75, longitude: -0.33 }] } : { vacancies: [] }) }; };
  try { let n = 0; for (const v of [` "${k}" `, `Primary key: ${k}\nSecondary key`, k.slice(0, 16) + " " + k.slice(16)]) { process.env.APPRENTICESHIPS_API_KEY = v; await J.gather(J.ask({ titles: "Chef", town: "St Albans", miles: [5, 10, 20][n++] })); } assert.deepEqual([...sent], [k]); } finally { global.fetch = was; }
});
test("the town is a town: not England, a county, a street or shouting", () => {
  const t = (l2, l3, l4, postcode) => J.townOf({ addressLine1: "1 High Street", addressLine2: l2, addressLine3: l3, addressLine4: l4, postcode });
  assert.equal(t("Hemel Hempstead Road", "Hemel Hempstead", "ENGLAND", "HP2 7AA"), "Hemel Hempstead"); assert.equal(t("", "BARNET", "", "EN5 1AA"), "Barnet"); assert.equal(t("", "STOKE-ON-TRENT", "Staffordshire", ""), "Stoke-on-Trent");
  assert.equal(t("Watford", "Hertfordshire", "", "WD17 1AA"), "Watford"); assert.equal(t("", "", "ENGLAND", "SG12 0TJ"), "SG12"); assert.equal(t("", "Hertfordshire", "", ""), "Hertfordshire"); assert.equal(t("", "", "", ""), ""); assert.equal(t("", "St Albans", "", ""), "St Albans");
});
test("accents and pound signs in adverts come out right", () => { assert.equal(J.strip("Caf&eacute; &pound;12 &ndash; &Eacute;clairs &amp; tea"), "Café £12 - Éclairs & tea"); });
test("care worker apprenticeships means care work, not every advert with the word apprenticeship in it", () => {
  const w = J.asksFor("care worker apprenticeships"), is = (t, c) => J.isIt(w, t, c);
  assert.equal(is("Level 2 Care Worker", "Adult care worker (level 2)"), 2); assert.ok(is("Care Assistant Apprentice", "Adult care worker (level 2)")); assert.ok(is("Support Worker", "Lead practitioner in adult care (level 4)"));
  for (const [t, c] of [["Chef Apprenticeship", "Production chef (level 2)"], ["Business Admin Apprentice", "Business administrator (level 3)"], ["Warehouse Worker", "Supply chain warehouse operative (level 2)"], ["Customer Service Assistant", "Retailer (level 2)"], ["Nursery Apprentice", "Early years practitioner (level 2)"]]) assert.equal(is(t, c), 0, t);
  assert.equal(J.isIt(J.asksFor("apprenticeships"), "Anything", ""), 1);
});
test("the privacy notice covers Job Finder, and the search isn't left on their device", () => {
  const p = read("public/privacy.html"); assert.match(p, /<h2 id="job-finder">Job Finder<\/h2>/); assert.match(p, /postcodes\.io/); assert.doesNotMatch(read("public/js/job-finder.js"), /localStorage\.setItem/);
});
