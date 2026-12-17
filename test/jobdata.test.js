// Beyond the Obvious: loading the job data. A pretend Skills England answers
// the way their own documentation says the real one does (swagger v1.0).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), os = require("os"), path = require("path");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jobdata-"));
process.env.DB_PATH = path.join(dir, "app.json");
delete process.env.CAREERS_FILE;
process.env.SKILLS_ENGLAND_API_KEY = ' "good-key"\n';
const MOD = require.resolve("../lib/options/careerData");
const fresh = () => { delete require.cache[MOD]; return require("../lib/options/careerData"); };

const real = global.fetch;
const asked = [];
let world = {};
const reply = (status, body, headers = {}) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers });
const LIST = [
  { object: "Occupation", stdCode: "OCC0135", name: "Test chef", level: 3, statusName: "Approved for delivery" },
  { object: "Occupation", stdCode: "OCC0200a", name: "Test rail worker", level: 2, statusName: "Approved for delivery" },
  { object: "Occupation", stdCode: "OCC0300", name: "Test lamplighter", level: 2, statusName: "Retired" },
  { object: "Occupation", stdCode: "OCC0400", name: "Test job still being written", level: 4, statusName: "In development" },
];
const full = (code) => ({
  ...LIST.find((o) => o.stdCode === code), summary: "<p>What it is</p>", overview: "Runs a section", keywords: ["kitchen"],
  typicalJobTitles: [{ name: "Section chef", isGreen: false }], soc: { soc2010Code: 1, soc2020Code: 5434 },
  mapHierarchy: { routeId: 1, routeName: "Catering and hospitality", pathwayName: "Catering", technicalLevel: 1, technicalLevelName: "Technical" },
  duties: [{ dutyId: "D1", dutyDetail: "Prepare dishes", isThisACoreDuty: true }], skills: [{ skillId: "S1", detail: "Use knives safely" }],
  knowledges: [{ knowledgeId: "K1", detail: "Food safety" }], behaviours: [{ behaviourId: "B1", detail: "Team working" }],
  products: [{ name: "Test chef", typeName: "Apprenticeship", statusName: "Approved for delivery" }, { name: "Old course", typeName: "T Level", statusName: "Retired" }],
});
global.fetch = async (url, o = {}) => {
  const u = String(url); asked.push(u);
  if (u.includes("onetcenter")) return world.onet ? new Response(onetZip(), { status: 200 }) : reply(404, "");
  if (world.down) throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } });
  if ((o.headers || {})["X-API-KEY"] !== "good-key") return reply(403, "Unauthorized client.");
  if (world.busy > 0) { world.busy--; return reply(429, ""); }
  const p = new URL(u);
  if (p.pathname === "/api/v1/Routes" && p.searchParams.get("expand") !== "route.links") return reply(406, {});
  if (p.pathname === "/api/v1/Occupations") return reply(200, LIST);
  if (p.pathname.endsWith("/OCC0400")) return reply(200, LIST[3]);
  const m = p.pathname.match(/^\/api\/v1\/Occupations\/(.+)$/);
  if (m) { if (world.stopAt === m[1]) return reply(404, {}); return reply(200, full(m[1])); }
  return reply(404, {});
};
function onetZip() {
  const Zip = require("adm-zip"); const z = new Zip();
  const add = (name, rows) => z.addFile("db_30_2_text/" + name, Buffer.from(rows.map((x) => x.join("\t")).join("\r\n")));
  add("Occupation Data.txt", [["O*NET-SOC Code", "Title", "Description"], ["35-1011.00", "Chefs and Head Cooks", "x"]]);
  add("Alternate Titles.txt", [["O*NET-SOC Code", "Alternate Title", "Short Title", "Source(s)"], ["35-1011.00", "Section Chef", "n/a", "08"]]);
  add("Work Styles.txt", [["O*NET-SOC Code", "Element ID", "Element Name", "Scale ID", "Data Value"], ["35-1011.00", "1", "Attention to Detail", "WI", "3.00"]]);
  return z.toBuffer();
}
test.after(() => { global.fetch = real; fs.rmSync(dir, { recursive: true, force: true }); });
const quick = { log() {}, gap: 0, pause: 1 };
const FILE = path.join(dir, "careers.json"), PART = path.join(dir, "careers.part.json");

test("a job that only half arrives isn't used, and the next go carries on from there", async () => {
  world = { stopAt: "OCC0200a" };
  const c = fresh();
  await assert.rejects(c.build(quick), (e) => e.why === "short");
  assert.strictEqual(c.status().ready, false);
  assert.ok(fs.existsSync(PART) && !fs.existsSync(FILE));
  world = {}; asked.length = 0;
  const d = await fresh().build(quick);
  assert.strictEqual(d.occupations.length, 2);
  assert.ok(!asked.some((u) => u.includes("/Occupations/OCC0135")), "the one we already had isn't fetched twice");
  assert.ok(!fs.existsSync(PART));
});

test("everything Skills England sends lands in the right place, and retired jobs are left out", () => {
  const d = fresh().load();
  const o = d.occupations.find((x) => x.code === "OCC0135");
  assert.strictEqual(o.title, "Test chef"); assert.strictEqual(o.level, 3); assert.strictEqual(o.route, "Catering and hospitality");
  assert.strictEqual(o.soc, "5434"); assert.strictEqual(o.summary, "What it is");
  assert.deepStrictEqual([o.jobTitles, o.duties, o.skills, o.knowledge, o.behaviours], [["Section chef"], ["Prepare dishes"], ["Use knives safely"], ["Food safety"], ["Team working"]]);
  assert.deepStrictEqual(o.products, ["Apprenticeship: Test chef"]);
  assert.ok(d.occupations.some((x) => x.code === "OCC0200A") && !d.occupations.some((x) => x.code === "OCC0300"));
  assert.ok(!d.occupations.some((x) => x.code === "OCC0400"), "nothing to match on yet");
});

test("the data is kept on the permanent disk, so a new version of the app finds it without asking again", () => {
  assert.ok(fs.existsSync(FILE));
  asked.length = 0;
  const c = fresh(); c.ensure(() => {});
  const s = c.status();
  assert.strictEqual(s.ready, true); assert.strictEqual(s.count, 2); assert.strictEqual(s.filled.duties, 2);
  assert.ok(!asked.some((u) => u.includes("skillsengland")));
});

test("being asked to slow down is waited out", async () => {
  fs.unlinkSync(FILE); world = { busy: 2 };
  assert.strictEqual((await fresh().build(quick)).occupations.length, 2);
});

test("when it fails, the reason is there in plain words, with no key in it", async () => {
  fs.unlinkSync(FILE); world = {};
  process.env.SKILLS_ENGLAND_API_KEY = "wrong-key";
  const c = fresh(), lines = [];
  await c.ensure((l) => lines.push(l));
  const s = c.status();
  assert.strictEqual(s.ready, false); assert.strictEqual(s.building, false);
  assert.match(s.problem, /key/);
  assert.ok(lines.some((l) => /Trying again in 10 minutes/.test(l)));
  assert.ok(!JSON.stringify([s, lines]).includes("wrong-key"));
  process.env.SKILLS_ENGLAND_API_KEY = "good-key";
});

test("old data stays in use while it's being refreshed", async () => {
  fs.writeFileSync(FILE, JSON.stringify({ builtAt: "2026-01-01T00:00:00Z", sources: [], occupations: [{ code: "OCC0001", title: "Old one", jobTitles: [] }] }));
  const c = fresh(); const going = c.ensure(() => {});
  assert.strictEqual(c.status().count, 1);
  world = { down: false }; await going;
  assert.strictEqual(c.status().count, 2);
});

test("matching titles against O*NET's full list is quick and lets the site breathe", async () => {
  const c = fresh(); const w = ["care", "site", "data", "food", "rail", "shop", "farm", "lift", "bank", "film", "crew", "yard", "dock", "pipe", "wood", "iron", "seed", "fish"];
  const pickW = (n) => w[n % w.length];
  const onet = Array.from({ length: 1000 }, (_, i) => ({ code: String(i), title: "t" + i, titles: Array.from({ length: 40 }, (_, j) => `${pickW(i)} ${pickW(i + j)} ${pickW(j * 3)} worker`), styles: {}, values: {} }));
  const occ = Array.from({ length: 700 }, (_, i) => ({ title: `${pickW(i)} technician`, jobTitles: Array.from({ length: 8 }, (_, j) => `${pickW(i + j)} ${pickW(j)} operative`), onet: null }));
  let worst = 0, last = Date.now(); const tick = setInterval(() => { worst = Math.max(worst, Date.now() - last); last = Date.now(); }, 5);
  const t0 = Date.now(); await c.linkOnet(occ, onet); clearInterval(tick);
  console.log(`linked in ${Date.now() - t0}ms, longest pause ${worst}ms`);
  assert.ok(worst < 1500, "longest pause " + worst);
});

test("everything the live app needs is on the live list, not the testing-only list", () => {
  const p = require("../package.json");
  for (const name of Object.keys(p.devDependencies || {})) assert.ok(!p.dependencies[name], name + " is on both lists, so the live app wouldn't get it");
  assert.ok(p.dependencies["adm-zip"]);
});

test("if only O*NET is missing, only O*NET is asked for, and it joins up", async () => {
  fs.rmSync(FILE, { force: true }); world = {};
  await fresh().build(quick);
  assert.ok(!/node_modules|\/app|Require/.test(JSON.stringify(fresh().status())), "nothing about the inside of the app on show");
  asked.length = 0; world = { onet: true };
  const c = fresh(); await c.ensure(() => {});
  assert.deepStrictEqual(asked.filter((u) => !u.includes("onetcenter")), []);
  const s = c.status(); assert.strictEqual(s.filled.onet, 2);
  assert.strictEqual(fresh().load().occupations[0].onet.styles["Attention to Detail"], 1);
});

test("the same job listed twice is shown once, the approved one", () => {
  const job = (code, status, n) => ({ code, title: "Test  Chef", level: 3, status, skills: Array(n).fill("x"), duties: [], knowledge: [], jobTitles: [] });
  const list = fresh().oneOfEach([job("OCC1", "In development", 9), job("OCC2", "Approved for delivery", 2), { ...job("OCC3", "", 1), level: 4 }]);
  assert.deepStrictEqual(list.map((o) => o.code), ["OCC2", "OCC3"]);
});
