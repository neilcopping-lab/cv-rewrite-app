// Beyond the Obvious: what work has this person actually done? (17 Dec 2026)
//
// The old way counted everyday words ("client", "service", "team") as proof, and
// finance and care standards are full of them, so people from other fields were
// sent there. Now the work on the CV comes first, and a word only counts for as
// much as it tells you.
//
// No AI. Health words are taken out before any of this runs.
const lc = (s) => String(s || "").toLowerCase();
const STOP = new Set("the and for with that this from into your you our are was were will can use using have has had not but they their them its been being also who what when where which while within across over under than then each both more most other such via per all any some own out about including include ensure ensuring relevant appropriate level apprentice apprenticeship work working works worked role roles job jobs".split(" "));
const stem = (w) => w.replace(/(isations?|izations?|ations?|ments?|ions?|ings?|ers?|ors?|ed|es|s|y)$/, "") || w;
const toks = (s) => lc(s).replace(/&/g, " and ").replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map(stem).filter((w) => w.length > 2);

// The official areas of work, and the words on a CV that say "I've worked in this".
// Only words that belong to one area: "customer" and "team" belong to everyone.
const AREAS = {
  "Catering and hospitality": "hospitality hotel hotels restaurant restaurants pub pubs bar bars chef chefs kitchen kitchens catering caterer waiter waitress waiting barista cafe cafes menu menus covers brewery banqueting housekeeping food|beverage food|and|beverage front|of|house licensee licensed|premises cellar concierge dining guests",
  "Sales, marketing and procurement": "sales selling business|development account|manager account|management marketing campaign campaigns brand branding telesales retail shop shops supermarket store stores tills cashing|up merchandising seo copywriting social|media advertising crm leads prospecting pipeline commercial|manager estate|agent customer|success",
  "Business and administration": "administrator administration receptionist secretary office|manager personal|assistant human|resources hr recruitment recruiter recruiting candidates vacancies talent|acquisition staffing operations|manager general|manager project|manager project|management area|manager regional|manager team|leader change|management consultant payroll|administrator learning|and|development",
  "Education and early years": "teacher teaching taught lecturer lecturing tutor tutoring school schools college colleges classroom pupils students learners trainer training|manager assessor curriculum senco teaching|assistant apprenticeships education",
  "Care services": "care|worker care|assistant care|home domiciliary support|worker residential|care social|care youth|worker foster safeguarding|lead social|worker carer caring|for personal|care residential|home older|people health|and|social|care",
  "Health and science": "nurse nursing nhs hospital ward clinical patients paramedic pharmacy pharmacist physiotherapist physiotherapy occupational|therapist therapist dental dentist midwife radiographer laboratory scientist scientific biology chemistry healthcare|assistant psychologist optometrist",
  "Legal, finance and accounting": "accountant accountancy accounting bookkeeper bookkeeping audit auditor bank banking mortgage mortgages insurance underwriter solicitor paralegal legal|secretary law|firm conveyancing tax|adviser actuary payroll financial|adviser financial|services investment investments credit|control compliance|officer ledger acca aat",
  "Digital": "software developer programmer coding javascript python java sql database databases devops cyber it|support helpdesk web|developer web|design data|analyst data|engineer cloud infrastructure|engineer network|engineer ux systems|administrator",
  "Construction and the built environment": "builder building|site construction bricklayer bricklaying plasterer plastering carpenter carpentry joiner joinery plumber plumbing electrician electrical|installation rewires rewiring 18th|edition building|sites roofer roofing scaffolder scaffolding surveyor surveying groundworks decorator architect quantity|surveyor site|manager cscs",
  "Engineering and manufacturing": "engineer engineering mechanic mechanical welding welder fabrication manufacturing factory production|line machinist cnc toolmaker maintenance|technician vehicle|technician assembly|line quality|control|inspector aerospace automotive",
  "Transport and logistics": "driver driving hgv lgv courier van|driver warehouse warehousing logistics forklift delivery|driver fleet freight haulage supply|chain transport|manager stock|controller airport cabin|crew train|driver",
  "Protective services": "police officer|in|the|army army navy raf military firefighter fire|service security|guard security|officer prison|officer probation soldier veteran door|supervisor",
  "Creative and design": "graphic|designer video|editing logo logos photoshop designer illustrator photographer photography videographer film television journalist journalism editor theatre musician animator animation interior|design fashion|designer museum gallery events|producer broadcast",
  "Agriculture, environmental and animal care": "farm farming farmer gardener gardening horticulture landscaping groundskeeper greenkeeper tree|surgeon forestry kennels veterinary vet|nurse dog|groomer animal|care stables countryside|ranger",
  // Two trades that sit inside a bigger official area but are work of their own: knowing
  // marketing isn't knowing buying, and working in a shop isn't being a butcher.
  "Buying": "procurement buyer buyers buying purchasing merchandiser category|manager supply|chain sourcing",
  "Early years": "nursery nurseries early|years childminder childminding childcare preschool eyfs",
  "Food trades": "butcher butchery fishmonger fishmongers abattoir",
  "Hair and beauty": "hairdresser hairdressing barber barbering beautician beauty|therapist nail|technician salon stylist makeup|artist",
};
const areaKey = (r) => lc(r).replace(/&/g, "and").replace(/[^a-z]+/g, " ").trim();
const AREA_WORDS = Object.entries(AREAS).map(([name, w]) => ({ name, key: areaKey(name), words: w.split(/\s+/).map((x) => x.replace(/\|/g, " ")) }));
// Skills England's own spelling of an area can differ a little, so go by its main words.
function areaFor(route) {
  const a = new Set(areaKey(route).split(" ").filter((w) => w !== "and"));
  let best = null, n = 0;
  for (const x of AREA_WORDS) { const k = x.key.split(" ").filter((w) => w !== "and"), c = k.filter((w) => a.has(w)).length / k.length; if (c > n) { n = c; best = x.name; } }
  return n >= 0.5 ? best : null;
}
const OWN = [["Early years", /\bearly years\b/i], ["Buying", /\b(buyer|buying|merchandis\w+|procurement|purchasing|supply chain)\b/i], ["Food trades", /\b(butcher|butchery|fishmonger|abattoir)/i]];
const areaOf = (o) => { const a = areaFor(o.route), t = OWN.find(([, re]) => re.test(o.title || "")); return t && (a === "Sales, marketing and procurement" || t[0] !== "Buying") ? t[0] : a; };
const phrase = (p) => new RegExp(`(^|[^a-z])${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[\\s/&-]+")}(?![a-z])`, "g");
AREA_WORDS.forEach((a) => { a.res = a.words.map((w) => [w, phrase(w)]); });

// How much of their working life is in each area, 0 to 1, with the words that say so.
function areas(text) {
  const t = lc(text).replace(/\b(taught|teaching|training) (myself|themselves|himself|herself)\b|\bself[- ]taught\b/g, " learned "), out = {};
  for (const a of AREA_WORDS) {
    let s = 0; const said = [];
    for (const [w, re] of a.res) { const n = (t.match(re) || []).length; if (n) { s += 1 + Math.min(1.5, Math.log2(n) * 0.5); said.push([w, n]); } }
    out[a.name] = { raw: s, said: said.sort((x, y) => y[1] - x[1]).map((x) => x[0]) };
  }
  const top = Math.max(0, ...Object.values(out).map((x) => x.raw));
  for (const x of Object.values(out)) x.share = top ? x.raw / top : 0;
  return { by: out, top };
}

// The jobs on the CV, found by their dates: the heading, how long, and how long ago.
// Nine years in one trade should count for more than a word used nine times.
const MON = "(?:(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\\.?,?\\s+)?(?:early |mid |late )?";
const RANGE = new RegExp(`${MON}((?:19|20)\\d\\d)\\s*(?:to|-|\u2013|\u2014|until|till|through)\\s*${MON}((?:19|20)\\d\\d|present|now|current|date|today)`, "i");
const BULLET = /^\s*[\u2022\u00b7*\-\u2013>]/, STUDY = /\b(gcses?|a levels?|o'? ?levels?|b\.?a\.?|b\.?sc|hnd|hnc|btec|diploma|degree|certificate|university|qualification)\b/i;
function jobs(text) {
  const lines = String(text || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean), year = new Date().getFullYear(), at = [];
  lines.forEach((l, i) => { const m = l.length < 200 && !BULLET.test(l) && l.match(RANGE); if (m) at.push({ i, from: +m[1], to: /\d/.test(m[2]) ? +m[2] : year, line: l.replace(m[0], " ") }); });
  return at.map((a, n) => {
    // The heading is the date line plus the short lines just above it, or just below if there's nothing above.
    const stop = n ? at[n - 1].i : -1, head = [a.line];
    for (let k = a.i - 1; k > stop && k >= a.i - 2; k--) { const l = lines[k]; if (BULLET.test(l) || l.length > 110 || (/[.!?]$/.test(l) && l.length > 90) || /[!?]$/.test(l)) break; head.unshift(l); }
    if (head.join(" ").replace(/[^a-z]/gi, "").length < 5 && lines[a.i + 1] && lines[a.i + 1].length < 110) head.push(lines[a.i + 1]);
    const end = n + 1 < at.length ? at[n + 1].i - 1 : Math.min(lines.length, a.i + 14);
    return { heading: head.join(" \n ").replace(/[ \t]+/g, " "), body: lines.slice(a.i + 1, end).join("\n").slice(0, 3000), from: a.from, to: a.to, years: Math.max(0.5, Math.min(12, a.to - a.from || 0.5)), ago: Math.max(0, year - a.to) };
  }).filter((j) => j.to >= j.from && j.from > 1950 && !STUDY.test(j.heading) && /[a-z]{3}/i.test(j.heading));
}
// The shape of a working life: each job's area, by how long they did it and how recently.
function career(text) {
  const list = jobs(text), whole = areas(text);
  if (list.length < 2) return { ...recentFirst(text, whole), jobs: list, years: list.length ? new Date().getFullYear() - Math.min(...list.map((j) => j.from)) : 0 };
  const sum = Object.fromEntries(AREA_WORDS.map((a) => [a.name, 0]));
  for (const j of list) {
    const h = areas(j.heading).by, b = areas(j.body).by, mix = {}; let all = 0;
    for (const k of Object.keys(sum)) { mix[k] = h[k].raw * 4 + b[k].raw; all += mix[k]; }
    if (!all) continue;
    const weight = Math.sqrt(j.years) * Math.pow(0.975, j.ago) * (/\b(career break|time out|maternity|travelling|redundan)/i.test(j.heading) ? 0.25 : 1);
    for (const k of Object.keys(sum)) sum[k] += (mix[k] / all) * weight;
  }
  // A qualification in a trade counts a little too, even without dates.
  const studied = areas(String(text).split(/\r?\n/).filter((l) => l.length < 160 && STUDY.test(l) && !RANGE.test(l)).join("\n")).by;
  for (const k of Object.keys(sum)) if (sum[k] && studied[k].raw) sum[k] += 0.4;
  const total = Object.values(sum).reduce((a, b) => a + b, 0);
  if (!total) return { ...recentFirst(text, whole), jobs: list, years: 0 };
  const top = Math.max(...Object.values(sum));
  for (const k of Object.keys(sum)) whole.by[k].share = sum[k] / top;
  return { by: whole.by, top: whole.top, jobs: list, years: new Date().getFullYear() - Math.min(...list.map((j) => j.from)) };
}
// No dates to go on: the first third counts again, as CVs start with the latest job.
function recentFirst(text, whole) {
  const words = String(text || "").split(/\s+/);
  if (words.length < 120) return whole;
  const now = areas(words.slice(0, Math.ceil(words.length / 3)).join(" "));
  for (const [k, x] of Object.entries(whole.by)) x.raw += now.by[k].raw * 1.2;
  whole.top = Math.max(0, ...Object.values(whole.by).map((x) => x.raw));
  for (const x of Object.values(whole.by)) x.share = whole.top ? x.raw / whole.top : 0;
  return whole;
}

// What they call themselves: the top of a CV, down to the first dated job. What they'd
// like to be ("looking for a role as a bank manager") isn't what they are.
const WISH = /\b(look(ing)?|seek(ing)?|want|wish|hop(e|ing)|aspir\w*|aim(ing)?|becom(e|ing)|would like|keen|interested|apply(ing)?|next (role|step|move))\b/i;
const headline = (text) => { const l = String(text || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean), d = l.findIndex((x) => x.length < 200 && RANGE.test(x)); return l.slice(0, d < 0 ? 5 : Math.max(0, Math.min(5, d - 1))).flatMap((x) => x.slice(0, 900).split(/(?<=[.!?])\s+/)).filter((x) => !WISH.test(x)); };

// What the whole set of jobs looks like: how common each word is, so common ones count for little.
const built = new WeakMap();
const TOO_PLAIN = new Set(["manager", "assistant", "officer", "supervisor", "technician", "operative", "adviser", "advisor", "consultant", "coordinator", "team leader", "trainee", "director", "specialist", "executive", "engineer", "designer", "practitioner", "worker", "administrator", "analyst", "owner", "senior manager", "team member", "instructor", "support worker", "senior consultant", "lead consultant"]);
const cleanTitle = (s) => lc(s).replace(/\(.*?\)/g, " ").replace(/\blevel \d\b/g, " ").replace(/[^a-z0-9&/ -]+/g, " ").replace(/\s+/g, " ").trim();
function index(occupations) {
  if (built.has(occupations)) return built.get(occupations);
  const df = new Map(), docs = occupations.map((o) => {
    const w = new Map(), add = (s, n) => toks(s).forEach((x) => w.set(x, (w.get(x) || 0) + n));
    add(o.title, 5); (o.jobTitles || []).forEach((x) => add(x, 2)); (o.keywords || []).forEach((x) => add(x, 2)); add(o.route, 2); add(o.pathway, 2); add(o.overview, 2); add(o.summary, 1);
    (o.duties || []).forEach((x) => add(x, 1)); (o.skills || []).forEach((x) => add(x, 0.6)); (o.knowledge || []).forEach((x) => add(x, 0.4));
    for (const x of w.keys()) df.set(x, (df.get(x) || 0) + 1);
    const names = [...new Set([o.title, ...(o.jobTitles || [])].map(cleanTitle))].filter((x) => x.length > 3 && !TOO_PLAIN.has(x));
    return { w, names: names.map((x) => [x, phrase(x)]), area: areaOf(o) };
  });
  const N = occupations.length || 1, idf = (x) => Math.log((N + 1) / ((df.get(x) || 0) + 1)) + 0.1;
  for (const d of docs) { let len = 0; const v = new Map(); for (const [x, n] of d.w) { const y = (1 + Math.log(Math.max(1, n))) * idf(x); v.set(x, y); len += y * y; } d.v = v; d.len = Math.sqrt(len) || 1; delete d.w; }
  const out = { docs, idf, df, N }; built.set(occupations, out); return out;
}

// Some people keep the advert they're going for in the same document as their CV.
// That's the job they want, not work they've done, so it's left out: from its
// heading down to their next dated job.
const ADVERT = /^\W*((full |the )?job (description|advert|spec(ification)?)|person specification|about the role|vacancy)\b.{0,40}$/i;
function ownWords(text) {
  const lines = String(text || "").split(/\r?\n/), out = [];
  for (let i = 0; i < lines.length; i++) {
    if (!ADVERT.test(lines[i].trim())) { out.push(lines[i]); continue; }
    let k = i + 1; while (k < lines.length && !(lines[k].length < 200 && !BULLET.test(lines[k]) && RANGE.test(lines[k]))) k++;
    if (k >= lines.length) { out.push(lines[i]); continue; } // no job after it: can't tell where it ends, so leave it alone
    let back = k - 1, n = 0; while (back > i && n < 1) { if (lines[back].trim()) n++; back--; }
    i = back;
  }
  return out.join("\n");
}

// "Senior Consultant, Acme" says nothing about the trade, but the line underneath often
// does: "coached four recruitment consultants". If the heading is that plain, the same
// word with its trade in front, from that job's own lines, fills it in.
const PLAIN_JOB = /^(?:\W|senior|lead|principal|junior|trainee|managing|the|a)*(consultant|adviser|advisor|officer|engineer|technician|practitioner|designer|instructor|administrator|co-?ordinator|analyst)\b/i;
function filledIn(j) {
  const m = j.heading.split("\n").map((x) => x.trim().match(PLAIN_JOB)).find(Boolean); if (!m) return [];
  return [...lc(j.body).matchAll(new RegExp(`\\b((?:[a-z]+ ){1,2})${lc(m[1])}s?\\b`, "g"))].map((x) => `${x[1]}${lc(m[1])}`);
}

// For each job: how close it is to work they've really done, 0 to 1, and why.
function closeness(occupations, rawText) {
  const workText = ownWords(rawText);
  const ix = index(occupations), a = career(workText);
  // A job title counts when it heads a job. Anywhere else it might be someone they hired.
  const t = lc(a.jobs.length >= 2 ? [...headline(workText), ...a.jobs.flatMap((j) => j.heading.split("\n")).filter((x) => !WISH.test(x)), ...a.jobs.flatMap(filledIn)].join(" \n ") : workText);
  const n = new Map(); toks(workText).forEach((x) => n.set(x, (n.get(x) || 0) + 1));
  let len = 0; const me = new Map(); for (const [x, c] of n) { if (!ix.df.has(x)) continue; const y = (1 + Math.log(c)) * ix.idf(x); me.set(x, y); len += y * y; } len = Math.sqrt(len) || 1;
  const rows = ix.docs.map((d) => {
    let dot = 0; for (const [x, y] of me) { const z = d.v.get(x); if (z) dot += y * z; }
    const titles = d.names.filter(([, re]) => { re.lastIndex = 0; return re.test(t); }).map(([x]) => x);
    return { cos: dot / (len * d.len), titles, area: d.area };
  });
  const sorted = rows.map((r) => r.cos).sort((x, y) => y - x), best = sorted[Math.min(4, sorted.length - 1)] || 0;
  // Real years in a field are real, even when another field is bigger.
  const know = (s) => (s >= 0.25 ? Math.pow(s, 0.6) : s);
  // With only a line or two to go on, don't pretend to know their field.
  const known = Math.min(1, a.top / 2.5), sure = Math.max(known * Math.min(1, n.size / 25), 0.5 * Math.min(1, me.size / 8));
  return { sure, areas: a.by, years: a.years, jobs: a.jobs, idf: ix.idf, rows: rows.map((r) => {
    const ar = r.area ? a.by[r.area] : null, like = best ? Math.min(1, r.cos / best) : 0, name = r.titles.length ? (r.titles.some((x) => x.includes(" ")) ? 1 : 0.7) : 0;
    return { score: a.top ? 0.45 * (ar ? know(ar.share) : 0) + 0.35 * like + 0.2 * name : 0.75 * like + 0.25 * name, titles: r.titles, area: r.area, share: ar ? ar.share : 0, said: ar ? ar.said : [], like };
  }) };
}
module.exports = { ownWords, areaOf, closeness, areas, jobs, career, stem, index, areaFor, toks, AREAS };
