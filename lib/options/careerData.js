// Beyond the Obvious: the career data.
//
// Every career option shown to a job seeker comes from official, licensed data.
// Nothing is made up and nothing is typed in by hand.
//
//   Skills England occupational maps   the backbone: occupations, levels, routes,
//                                       typical job titles, duties and KSBs.
//                                       Open Government Licence v3.0. Needs a free
//                                       API key (SKILLS_ENGLAND_API_KEY), and any
//                                       product using it must show the Skills
//                                       England logo and an attribution statement.
//   O*NET 30.2 Database                 work styles and work values per occupation.
//                                       Creative Commons Attribution 4.0. US data,
//                                       linked to the Skills England occupations by
//                                       job title, and only used where the link is
//                                       a close one.
//   National Careers Service profiles   to be added once DfE confirms the licence.
//
// The data is built by fetch() below and kept in data/careers.json. If the file
// isn't there and the key is set, the server builds it in the background when it
// starts, so the live app fills itself. Until then the app says the career
// options aren't ready yet, rather than showing anything invented.

const fs = require("fs");
const path = require("path");
const os = require("os");

// On Render the app folder is wiped every time an update goes live, so the data
// lives on the permanent disk, next to the accounts database (DB_PATH).
const KEEP_DIR = process.env.DB_PATH ? path.dirname(process.env.DB_PATH) : path.join(__dirname, "..", "..", "data");
const DATA_FILE = process.env.CAREERS_FILE || path.join(KEEP_DIR, "careers.json");
const PART_FILE = DATA_FILE.replace(/\.json$/, "") + ".part.json"; // a half-finished load, so a restart carries on
const CACHE_FILE = path.join(os.tmpdir(), "comquat-careers.json");
const SE_BASE = "https://occupational-maps-api.skillsengland.education.gov.uk/api/v1";
const ONET_VERSION = process.env.ONET_VERSION || "30_2";
const ONET_ZIP = `https://www.onetcenter.org/dl_files/database/db_${ONET_VERSION}_text.zip`;
const SE_EXPAND = [
  "occupation.overview", "occupation.summary", "occupation.soc", "occupation.maphierarchy",
  "occupation.typicaljobtitles", "occupation.dutiesKSB", "occupation.keywords", "occupation.products",
].join(",");

const ATTRIBUTION = {
  skillsEngland: "Contains public sector information from Skills England, licensed under the Open Government Licence v3.0. © Skills England 2025.",
  onet: `This page includes information from the O*NET ${ONET_VERSION.replace("_", ".")} Database by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA). Used under the CC BY 4.0 license. O*NET® is a trademark of USDOL/ETA. Comquat has modified all or some of this information. USDOL/ETA has not approved, endorsed, or tested these modifications.`,
};

let cached = null;
let building = null;
let problem = null;   // why the last load failed, in plain words
let progress = null;  // { done, total } while it's loading

function load() {
  if (cached) return cached;
  for (const f of [DATA_FILE, CACHE_FILE]) {
    try {
      const d = JSON.parse(fs.readFileSync(f, "utf8"));
      if (d && Array.isArray(d.occupations) && d.occupations.length) { cached = d; return d; }
    } catch (_) {}
  }
  return null;
}

function status() {
  const d = load();
  if (d) return { ready: true, count: d.occupations.length, builtAt: d.builtAt, sources: d.sources, filled: filled(d.occupations), states: states(d.occupations), attribution: ATTRIBUTION };
  return { ready: false, building: !!building, keySet: !!theKey(), progress, problem, attribution: ATTRIBUTION };
}
// How many jobs have each part filled in, so a quiet gap in the data shows up.
function filled(list) {
  const n = (f) => list.filter((o) => Array.isArray(o[f]) ? o[f].length : o[f]).length;
  return Object.fromEntries(["overview", "level", "route", "jobTitles", "duties", "skills", "knowledge", "behaviours", "products", "soc", "onet"].map((f) => [f, n(f)]));
}
// How many jobs are at each stage ("Approved for delivery", "In development").
function states(list) { const n = {}; list.forEach((o) => { const k = o.status || "not given"; n[k] = (n[k] || 0) + 1; }); return n; }
// A key pasted with a stray space, line break or quote mark around it still works.
function theKey() { return String(process.env.SKILLS_ENGLAND_API_KEY || "").trim().replace(/^["'\s]+|["'\s]+$/g, ""); }

// ── helpers that read the API's answers without assuming exact field names ──
const lc = (s) => String(s || "").toLowerCase();
function pick(obj, ...names) {
  if (!obj || typeof obj !== "object") return undefined;
  const keys = Object.keys(obj);
  for (const n of names) {
    const k = keys.find((x) => lc(x) === lc(n));
    if (k !== undefined && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
}
function texts(v) {
  if (v === undefined || v === null) return [];
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.flatMap(texts);
  if (typeof v === "object") {
    const t = pick(v, "title", "name", "description", "detail", "dutyDetail", "text", "value", "jobTitle");
    return t !== undefined ? texts(t) : [];
  }
  return [String(v)];
}
const stripHtml = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

// Every occupation code (OCC, four digits and sometimes a letter) anywhere in an answer.
function occupationCodes(node, out = new Set()) {
  if (typeof node === "string") { if (/^OCC\d+[a-z]?$/i.test(node.trim())) out.add(node.trim().toUpperCase()); return out; }
  if (Array.isArray(node)) { node.forEach((n) => occupationCodes(n, out)); return out; }
  if (node && typeof node === "object") Object.values(node).forEach((n) => occupationCodes(n, out));
  return out;
}

function ksbList(occ, kind) {
  const block = pick(occ, "dutiesKSB", "ksbs", "ksb") || occ;
  const list = pick(block, kind, kind + "s", kind.replace(/y$/, "ies")) || [];
  return texts(list).map(stripHtml).filter(Boolean);
}

const RETIRED = /retired|withdrawn|declined|rejected/i;

function normaliseOccupation(raw) {
  const occ = pick(raw, "occupation") || raw;
  const hierarchy = pick(occ, "mapHierarchy", "maphierarchy", "hierarchy") || {};
  // "level" is the job's own level (2 to 7). The map's technicalLevel is only a band.
  const levelRaw = pick(occ, "level") ?? pick(hierarchy, "level", "technicalLevel") ?? pick(occ, "technicalLevel");
  const level = parseInt(String(texts(levelRaw)[0] || levelRaw || "").replace(/\D/g, ""), 10) || null;
  const soc = pick(occ, "soc", "socCode", "standardOccupationalClassification");
  // Each product says what it is ("Apprenticeship", "T Level") in typeName. Retired ones are left out.
  const products = [].concat(pick(occ, "products", "technicalEducationProducts") || [])
    .filter((p) => !RETIRED.test(String(pick(p, "statusName") || "")))
    .map((p) => { const type = pick(p, "typeName"); const name = texts(p)[0] || ""; return stripHtml(type && !lc(name).includes(lc(type)) ? `${type}: ${name}` : name); }).filter(Boolean);
  return {
    code: String(pick(occ, "stdCode", "occupationCode", "code", "id") || "").toUpperCase(),
    title: stripHtml(texts(pick(occ, "occupationTitle", "title", "name"))[0] || ""),
    overview: stripHtml(texts(pick(occ, "overview"))[0] || ""),
    summary: stripHtml(texts(pick(occ, "summary", "occupationalSummary"))[0] || "").slice(0, 1200),
    level,
    route: stripHtml(texts(pick(hierarchy, "route", "routeName"))[0] || ""),
    pathway: stripHtml(texts(pick(hierarchy, "pathway", "pathwayName"))[0] || ""),
    soc: String(texts(pick(soc || {}, "soc2020Code", "code", "socCode"))[0] || texts(soc)[0] || "").trim(),
    jobTitles: [...new Set(texts(pick(occ, "typicalJobTitles", "typicaljobtitles", "jobTitles")).map(stripHtml).filter(Boolean))].slice(0, 30),
    keywords: [...new Set(texts(pick(occ, "keywords")).map(stripHtml).filter(Boolean))].slice(0, 40),
    duties: ksbList(occ, "duty").slice(0, 30),
    knowledge: ksbList(occ, "knowledge").slice(0, 40),
    skills: ksbList(occ, "skill").slice(0, 40),
    behaviours: ksbList(occ, "behaviour").slice(0, 20),
    products: products.slice(0, 10),
    status: stripHtml(pick(occ, "statusName") || ""),
    onet: null,
  };
}

// ── O*NET: tab-separated text files inside the database zip ─────────────────
function readTsv(text) {
  const lines = text.split(/\r?\n/).filter(Boolean);
  const head = lines.shift().split("\t");
  return lines.map((l) => { const c = l.split("\t"); const o = {}; head.forEach((h, i) => (o[h] = c[i])); return o; });
}
const SMALL = new Set(["and", "the", "for", "with", "level", "apprentice", "assistant"]);
const titleTokens = (s) => new Set(lc(s).replace(/[^a-z\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !SMALL.has(w)));
function overlap(A, B) {
  if (!A.size || !B.size) return 0;
  let n = 0; A.forEach((w) => B.has(w) && n++);
  return n / (A.size + B.size - n);
}
const similarity = (a, b) => overlap(titleTokens(a), titleTokens(b));
const breathe = () => new Promise((r) => setImmediate(r));

function onetTables(zipBuffer) {
  const AdmZip = require("adm-zip");
  const zip = new AdmZip(zipBuffer);
  const get = (name) => {
    const e = zip.getEntries().find((x) => x.entryName.toLowerCase().endsWith("/" + name.toLowerCase()) || x.entryName.toLowerCase() === name.toLowerCase());
    return e ? readTsv(e.getData().toString("utf8")) : [];
  };
  const occ = get("Occupation Data.txt");
  const alt = get("Alternate Titles.txt");
  const styles = get("Work Styles.txt");
  const values = get("Work Values.txt");
  const byCode = new Map();
  occ.forEach((r) => byCode.set(r["O*NET-SOC Code"], { code: r["O*NET-SOC Code"], title: r.Title, titles: [r.Title], styles: {}, values: {} }));
  alt.forEach((r) => { const o = byCode.get(r["O*NET-SOC Code"]); if (o && o.titles.length < 40) o.titles.push(r["Alternate Title"]); });
  // Work styles: the newer Impact scale (WI, -3 to +3) or the older Importance scale (IM, 1 to 5).
  styles.forEach((r) => {
    const o = byCode.get(r["O*NET-SOC Code"]); if (!o) return;
    const scale = r["Scale ID"]; const v = parseFloat(r["Data Value"]);
    if (isNaN(v)) return;
    if (scale === "WI") o.styles[r["Element Name"]] = Math.round(((v + 3) / 6) * 100) / 100;
    else if (scale === "IM" && o.styles[r["Element Name"]] === undefined) o.styles[r["Element Name"]] = Math.round(((v - 1) / 4) * 100) / 100;
  });
  // Work values: the Extent scale (EX, 1 to 7).
  values.forEach((r) => {
    const o = byCode.get(r["O*NET-SOC Code"]); if (!o || r["Scale ID"] !== "EX") return;
    const v = parseFloat(r["Data Value"]); if (!isNaN(v)) o.values[r["Element Name"]] = Math.round(((v - 1) / 6) * 100) / 100;
  });
  return [...byCode.values()].filter((o) => Object.keys(o.styles).length || Object.keys(o.values).length);
}

// Link each Skills England occupation to its closest O*NET occupation by job
// title. Only close links are kept (similarity of 0.5 or more), and the link is
// recorded with its score so it can be checked. There are tens of thousands of
// titles, so they're looked up by word, and the site gets a turn between jobs.
async function linkOnet(occupations, onet) {
  const titles = [], byWord = new Map();
  onet.forEach((n) => n.titles.forEach((t) => {
    const words = titleTokens(t); if (!words.size) return;
    const i = titles.push({ words, n }) - 1;
    words.forEach((w) => { if (!byWord.has(w)) byWord.set(w, []); byWord.get(w).push(i); });
  }));
  for (const o of occupations) {
    let best = null;
    for (const t of [o.title, ...o.jobTitles.slice(0, 8)]) {
      const A = titleTokens(t), seen = new Set();
      A.forEach((w) => (byWord.get(w) || []).forEach((i) => seen.add(i)));
      for (const i of seen) {
        const score = overlap(A, titles[i].words);
        if (!best || score > best.score || (score === best.score && i < best.i)) best = { score, i, n: titles[i].n };
      }
    }
    if (best && best.score >= 0.5) o.onet = { code: best.n.code, title: best.n.title, linkScore: Math.round(best.score * 100) / 100, styles: best.n.styles, values: best.n.values };
    await breathe();
  }
}

// ── fetching ────────────────────────────────────────────────────────────────
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// What went wrong, in words that are safe to show and tell Neil what to do.
const WHY = {
  key: "Skills England turned the key away. It needs pasting into Render again.",
  busy: "Skills England said we were asking too often. We'll try again by ourselves.",
  away: "Skills England's service didn't answer. We'll try again by ourselves.",
  asked: "Skills England didn't accept how we asked for the data. That's one for the developer.",
  short: "Only part of the job data arrived. We'll carry on from there by ourselves.",
};
const fail = (why, detail) => Object.assign(new Error(detail || WHY[why]), { why });

async function getJson(url, key, { tries = 4, pause = 2000 } = {}) {
  for (let n = 1; ; n++) {
    let res, err;
    try { res = await fetch(url, { headers: { "X-API-KEY": key, Accept: "application/json" }, signal: AbortSignal.timeout(30000) }); }
    catch (e) { err = fail("away", `no answer from ${url} (${(e.cause && e.cause.code) || e.name})`); }
    if (res && res.ok) {
      try { return await res.json(); } catch (_) { err = fail("away", `an unreadable answer from ${url}`); }
    } else if (res) {
      const at = `${res.status} from ${url}`;
      if (res.status === 401 || res.status === 403) throw fail("key", at);
      if (res.status === 429) err = fail("busy", at);
      else if (res.status >= 500) err = fail("away", at);
      else throw fail("asked", at);
    }
    if (n >= tries) throw err;
    const asked = res && parseInt(res.headers.get("retry-after"), 10);
    await wait(asked > 0 ? Math.min(asked, 120) * 1000 : pause * 2 ** (n - 1));
  }
}

function readPart() {
  try {
    const p = JSON.parse(fs.readFileSync(PART_FILE, "utf8"));
    if (Date.now() - Date.parse(p.startedAt) < 3 * 864e5 && Array.isArray(p.occupations)) return p;
  } catch (_) {}
  return null;
}
function writeFile(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + ".tmp", text);
  fs.renameSync(file + ".tmp", file); // whole file or nothing
}

// Build the whole data file. Takes a few minutes: one call per occupation, gently paced.
async function build({ key = theKey(), log = console.log, out = DATA_FILE, gap = 250, pause } = {}) {
  if (!key) throw new Error("SKILLS_ENGLAND_API_KEY isn't set, so the Skills England data can't be fetched yet.");
  const opts = pause === undefined ? {} : { pause };
  // /Occupations is the list of every occupation. (/Routes only lists the 15 routes.)
  const list = [].concat(await getJson(`${SE_BASE}/Occupations`, key, opts) || []);
  const codes = [...new Set(list.filter((o) => !RETIRED.test(String(pick(o, "statusName") || ""))).map((o) => String(pick(o, "stdCode", "occupationCode", "code") || "").trim()).filter((c) => /^OCC\d+[a-z]?$/i.test(c)))];
  log(`[careers] ${codes.length} of ${list.length} occupations listed by Skills England are current`);
  if (!codes.length) throw fail("asked", "the list of occupations came back empty");
  const part = readPart();
  const have = new Map(((part && part.occupations) || []).map((o) => [o.code, o]));
  const startedAt = (part && part.startedAt) || new Date().toISOString();
  const savePart = () => { try { writeFile(PART_FILE, JSON.stringify({ startedAt, occupations: [...have.values()] })); } catch (_) {} };
  let missed = 0;
  progress = { done: 0, total: codes.length };
  for (const code of codes) {
    if (!have.has(code.toUpperCase())) {
      try {
        const o = normaliseOccupation(await getJson(`${SE_BASE}/Occupations/${encodeURIComponent(code)}?expand=${SE_EXPAND}`, key, opts));
        o.code = code.toUpperCase();
        if (o.title) have.set(o.code, o);
      } catch (e) {
        log(`[careers] skipped ${code}: ${e.message}`);
        if (e.why === "key") { savePart(); throw e; }
        if (++missed > 20 && missed > have.size) { savePart(); throw e; }
      }
      if (have.size % 50 === 0) savePart();
      await wait(gap);
    }
    progress.done++;
  }
  const arrived = codes.map((c) => have.get(c.toUpperCase())).filter(Boolean);
  if (arrived.length < codes.length * 0.9) { savePart(); throw fail("short", `${arrived.length} of ${codes.length} occupations arrived`); }
  // Some are still being written by Skills England, with no skills or duties yet. There's nothing to match on, so they wait.
  const occupations = arrived.filter((o) => o.skills.length || o.duties.length);
  log(`[careers] ${arrived.length - occupations.length} left out because they have no skills or duties yet`);
  if (occupations.length < arrived.length * 0.25) throw fail("asked", `only ${occupations.length} of ${arrived.length} have any skills or duties`);
  const data = { v: SHAPE, builtAt: new Date().toISOString(), sources: [], occupations: oneOfEach(occupations) };
  await addOnet(data, log);
  save(data, out, log);
  try { fs.unlinkSync(PART_FILE); } catch (_) {}
  log(`[careers] ${data.occupations.length} occupations saved`);
  return data;
}

// Goes up when what's kept about each job changes, so older data is loaded afresh.
const SHAPE = 2;

// The same job can be listed twice (an old version and its replacement). Keep one:
// an approved one if there is one, then whichever says the most.
function oneOfEach(list) {
  const best = new Map();
  const worth = (o) => (/approved/i.test(o.status) ? 1000 : 0) + o.skills.length + o.duties.length + o.knowledge.length + o.jobTitles.length;
  for (const o of list) {
    const k = lc(o.title).replace(/[^a-z0-9]+/g, " ").trim() + "|" + o.level;
    if (!best.has(k) || worth(o) > worth(best.get(k))) best.set(k, o);
  }
  return list.filter((o) => best.get(lc(o.title).replace(/[^a-z0-9]+/g, " ").trim() + "|" + o.level) === o);
}

// O*NET's work styles and values. The app works without them, so if this fails
// the Skills England data is still used and it's tried again tomorrow.
async function addOnet(data, log) {
  let note;
  try {
    const res = await fetch(ONET_ZIP, { signal: AbortSignal.timeout(120000) });
    if (!res.ok) throw new Error(`${res.status}`);
    await linkOnet(data.occupations, onetTables(Buffer.from(await res.arrayBuffer())));
    note = `${data.occupations.filter((o) => o.onet).length} of ${data.occupations.length} occupations linked to O*NET`;
    log(`[careers] ${note}`);
  } catch (e) {
    log(`[careers] O*NET didn't load: ${e.message}`);
    note = "O*NET didn't load; matching uses Skills England data only";
  }
  data.sources = [
    { name: "Skills England occupational maps", url: "https://occupational-maps.skillsengland.education.gov.uk/", licence: "Open Government Licence v3.0", attribution: ATTRIBUTION.skillsEngland },
    { name: `O*NET ${ONET_VERSION.replace("_", ".")} Database`, url: "https://www.onetcenter.org/database.html", licence: "CC BY 4.0", attribution: ATTRIBUTION.onet, note },
  ];
}
function save(data, out, log) {
  const json = JSON.stringify(data);
  try { writeFile(out, json); } catch (e) { log(`[careers] couldn't save to ${out} (${e.message})`); writeFile(CACHE_FILE, json); }
  cached = data;
}

// At server start, then whenever it's due: load the data if there's none yet, or
// if it's over 30 days old (the old data stays in use meanwhile). If a load
// fails it tries again by itself: after 10 minutes, half an hour, then every few hours.
const AGAIN = [10, 30, 60, 180, 360];
const MONTH = 30 * 864e5;
let fails = 0, timer = null;
function later(ms, log) { clearTimeout(timer); timer = setTimeout(() => ensure(log), ms); if (timer.unref) timer.unref(); }
function ensure(log = console.log) {
  if (building || !theKey()) return building;
  const d = load();
  const fresh = d && d.v === SHAPE && Date.now() - Date.parse(d.builtAt) < MONTH;
  if (fresh && d.occupations.some((o) => o.onet)) { later(864e5, log); return null; }
  building = (fresh ? addOnet(d, log).then(() => save(d, DATA_FILE, log)) : build({ log }))
    .then(() => { fails = 0; problem = null; later(864e5, log); })
    .catch((e) => {
      problem = WHY[e.why] || "Something went wrong while loading the job data. We'll try again by ourselves.";
      const mins = AGAIN[Math.min(fails++, AGAIN.length - 1)];
      log(`[careers] load failed: ${e.message}. Trying again in ${mins} minutes.`);
      later(mins * 60000, log);
    })
    .finally(() => { building = null; progress = null; });
  return building;
}

function _setForTests(d) { cached = d; }

module.exports = { load, status, build, ensure, normaliseOccupation, occupationCodes, onetTables, linkOnet, oneOfEach, similarity, ATTRIBUTION, _setForTests };
