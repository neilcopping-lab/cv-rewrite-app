// Beyond the Obvious: matching a person against the career data.
//
// This is rules-based and runs without AI, so it still works with the AI setting
// on Off. It never sees health details: the private "What helps me" notes and
// anything marked private are left out of the profile before it gets here.
//
// A match is an estimate, never a verdict, and every score comes with the
// reasons behind it so the person can see how it was worked out.

const { TRAITS, VALUES } = require("./cards");
const field = require("./field");

const TRAIT = new Map(TRAITS.map((t) => [t.id, t]));
const VALUE = new Map(VALUES.map((v) => [v.id, v]));
const lc = (s) => String(s || "").toLowerCase();
const STOP = new Set("the a an and or of to in on for with by at as is are be from into this that their your our you will can use using including such other work working ensure maintain within across relevant appropriate".split(" "));
const tokens = (s) => lc(s).replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w));
const stem = (w) => w.replace(/(ing|ed|es|s|ment|ation|ions|ion)$/, "");

function occupationText(o) {
  return lc([o.title, o.overview, o.summary, o.route, o.pathway, ...(o.jobTitles || []), ...(o.keywords || []), ...(o.duties || []), ...(o.skills || []), ...(o.knowledge || []), ...(o.behaviours || [])].join(" \n "));
}
const hits = (text, words) => (words || []).filter((w) => text.includes(lc(w)));
function onetScore(map, names) {
  if (!map || !names || !names.length) return null;
  const vals = [];
  for (const [k, val] of Object.entries(map)) if (names.some((n) => lc(k).includes(n))) vals.push(val);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

// The person's level, from their experience and highest qualification.
const QUAL_LEVEL = { none: 1, gcse: 2, level2: 2, alevel: 3, level3: 3, level4: 4, hnc: 4, level5: 5, hnd: 5, foundation: 5, degree: 6, masters: 7, phd: 8 };
function personLevel(p) {
  let lvl = QUAL_LEVEL[p.qualification] || 2;
  const yrs = Number(p.experienceYears) || 0;
  if (yrs >= 5 && lvl < 4) lvl += 1;
  if (yrs >= 10 && lvl < 5) lvl += 1;
  return Math.max(2, Math.min(7, lvl));
}

// Everyday words people use for work skills, so a carer who "looked after" someone
// or a chef who "ran the rota" gets credit for the same skill in work language.
// It only ever adds words to the person's side; it never removes any.
const EVERYDAY = [
  [/\b(looked after|looking after|caring for|carer|cared for)\b/g, " care support wellbeing "],
  [/\b(trained|training|taught|teaching|mentored|showed)\b/g, " train explain learners teach "],
  [/\b(rota|rotas|shift pattern)\b/g, " schedule plan coordinate resources "],
  [/\b(budget|budgets|costs|cash)\b/g, " budget finance "],
  [/\b(ran|run|running|managed|in charge of)\b/g, " manage lead "],
  [/\b(staff|crew|colleagues)\b/g, " team "],
  [/\b(complaints|complaint|unhappy customers)\b/g, " resolve problems customer "],
  [/\b(appointments|letters|paperwork|forms)\b/g, " organise records documents "],
  [/\b(spreadsheet|spreadsheets|excel)\b/g, " data spreadsheets analyse "],
  [/\b(suppliers|ordering|deliveries)\b/g, " stock coordinate "],
  [/\b(customers|public|guests)\b/g, " customer service "],
  [/\b(videos|logo|logos|designs|posted)\b/g, " content create design "],
];
function widen(text) {
  let t = lc(text); let extra = "";
  for (const [re, add] of EVERYDAY) { re.lastIndex = 0; if (re.test(t)) extra += add; re.lastIndex = 0; }
  return t + " " + extra;
}

// Statements from the occupation that the person's own words back up.
// It used to look for a few matching words anywhere in the whole CV, so a long CV
// "proved" everything, 33 out of 33. Now the words have to come together in one
// thing they've said, and plain words like "manage" and "team" aren't enough.
const PLAIN = new Set("manage manages managing manager management team teams plan plans planning support supporting develop developing development process processes processing service services servicing customer customers client clients provide providing identify identifying apply applying application understand understanding communicate communicating communication principle principles method methods technique techniques impact importance requirement requirements require effective effectively organise organising organisation organisations organisational business people person activity activities information range type types issue issues time needs role wider practice practices practical approach approaches achieve achieving deliver delivering delivery contribute improve improving improvement quality standard standards policy policies procedure procedures legislation regulation regulations regulatory health safety safe environment environmental individual individuals different others knowledge skills skill professional working changes change review reviewing record recording records report reporting resources problem problems solve solving lead leading leadership colleagues stakeholders internal external follow following make making take taking them these those where when own between while".split(" ").map(stem));
const weigh = (w) => (PLAIN.has(w) ? 0.35 : 1);
const sayings = (text) => String(text || "").split(/\r?\n|(?<=[.!?;])\s+/).map((l) => l.trim()).filter((l) => l.length > 12).slice(0, 400).map((l) => new Set(tokens(widen(l)).map(stem)));
function evidence(statements, lines) {
  const strong = [], partial = [], gaps = [];
  const said = Array.isArray(lines) ? lines : [lines];
  for (const s of statements) {
    const st = [...new Set(tokens(s).map(stem))];
    if (!st.length) continue;
    const all = Math.min(7, st.reduce((n, w) => n + weigh(w), 0)); let best = 0;
    for (const l of said) { let n = 0, real = 0; for (const w of st) if (l.has(w)) { n += weigh(w); if (!PLAIN.has(w)) real++; } const score = real ? Math.min(1, n / all) * (real > 1 || st.length < 4 ? 1 : 0.6) : 0; if (score > best) best = score; }
    if (best >= 0.4) strong.push(s); else if (best >= 0.18) partial.push(s); else gaps.push(s);
  }
  return { strong, partial, gaps };
}

// How well a CV and answers line up with one occupation's skills and knowledge:
// the % match used in Your Options Report. Strong counts in full, partial in half.
function specMatch(o, personText) {
  const statements = [...(o.skills || []), ...(o.knowledge || [])];
  const e = evidence(statements, sayings(field.ownWords(personText)));
  const total = e.strong.length + e.partial.length + e.gaps.length;
  const percent = total ? Math.round(((e.strong.length + e.partial.length * 0.5) / total) * 100) : 0;
  return { percent, total, ...e, how: "Each skill and knowledge statement in this role's Skills England standard is checked against your CV and answers. Clearly backed up counts in full, partly backed up counts as half. It's an estimate, not a verdict." };
}

function kindOfWork(text) {
  return {
    outdoor: /outdoor|site|land|garden|horticultur|construct|agricultur/.test(text),
    handsOn: /install|repair|operate|prepare|construct|maintain|physical|assembl/.test(text),
    people: /customer|patient|client|learner|care|service|team/.test(text),
    screen: /data|software|design|document/.test(text), served: /customer|patient|client/.test(text),
  };
}
function styleFit(o, text, ws, look) {
  let s = 0.5; const why = [];
  if (!ws) return { s, why };
  const { outdoor, handsOn, people, screen, served } = look || kindOfWork(text);
  if (ws.where === "Outdoors") { s += outdoor ? 0.25 : -0.15; if (outdoor) why.push("you'd rather be outdoors, and this work is often outside"); }
  if (ws.where === "Indoors" && outdoor) s -= 0.15;
  if (ws.hands === "Hands-on, on my feet") { s += handsOn ? 0.2 : -0.1; if (handsOn) why.push("you like to be hands-on, and this is practical work"); }
  if (ws.hands === "At a desk or screen" && handsOn && !screen) s -= 0.15;
  if (ws.people === "Mostly people") { s += people ? 0.15 : -0.1; if (people) why.push("you like a day spent with people"); }
  if (ws.people === "Mostly tasks, things or screens" && served) s -= 0.1;
  return { s: Math.max(0, Math.min(1, s)), why };
}

// Score every occupation and return the best options, with reasons.
//   profile: { personText, traits:[{id, example}], values:{id: "must"|"nice"|"no"}, topValues:[ids],
//              workStyle:{...}, qualification, experienceYears }
function rank(occupations, profile, { limit = 12, exclude = null, avoidRoutes = null } = {}) {
  const traits = (profile.traits || []).filter((t) => TRAIT.has(t.id) && String(t.example || "").trim().length >= 10);
  const must = Object.entries(profile.values || {}).filter(([, p]) => p === "must").map(([id]) => id).filter((id) => VALUE.has(id));
  const top = (profile.topValues || []).filter((id) => must.includes(id));
  const level = personLevel(profile);
  const personText = String(profile.personText || "");
  const results = [];
  for (const o of occupations) {
    if (exclude && exclude.has(o.code)) continue;
    if (avoidRoutes && avoidRoutes.size && avoidRoutes.has(o.route)) continue;
    const text = occupationText(o);
    // Traits
    let tSum = 0; const traitWhy = [];
    for (const pt of traits) {
      const tr = TRAIT.get(pt.id);
      const h = hits(text, tr.words);
      let s = Math.min(1, h.length / 2);
      const on = o.onet ? onetScore(o.onet.styles, tr.styles) : null;
      if (on !== null) s = s * 0.6 + on * 0.4;
      tSum += s;
      if (h.length) traitWhy.push(tr.card);
    }
    const traitScore = traits.length ? tSum / traits.length : 0.5;
    // Values (Must haves, top five counting double)
    let vSum = 0, vW = 0; const valueWhy = [];
    for (const id of must) {
      const val = VALUE.get(id); const w = top.includes(id) ? 2 : 1;
      const h = hits(text, val.words);
      let s = val.words.length ? (h.length ? 1 : 0.3) : 0.5;
      const on = o.onet ? onetScore(o.onet.values, val.onet) : null;
      if (on !== null) s = s * 0.5 + on * 0.5;
      vSum += s * w; vW += w;
      if (h.length) valueWhy.push(val.label);
    }
    const valueScore = vW ? vSum / vW : 0.5;
    const sf = styleFit(o, text, profile.workStyle);
    const spec = specMatch(o, personText);
    // Level: options at, just below or one step above the person's level.
    const lvl = o.level || null;
    let levelNote = "";
    if (lvl) {
      if (lvl > level + 1) continue;
      levelNote = lvl > level ? `A step up, at Level ${lvl}, with training built in`
        : lvl < level ? `At Level ${lvl}: a way in to something new, building on what you already know`
        : `At Level ${lvl}, in line with your experience`;
      if (lvl < level - 2) continue;
    }
    const fit = 0.35 * traitScore + 0.25 * valueScore + 0.15 * sf.s + 0.25 * (spec.percent / 100);
    const reasons = [];
    if (traitWhy.length) reasons.push(`You said "${traitWhy[0]}"${traitWhy.length > 1 ? ` and ${traitWhy.length - 1} more of your strengths fit this work` : ", and that fits this work"}.`);
    if (valueWhy.length) reasons.push(`It lines up with what matters to you: ${valueWhy.slice(0, 3).join(", ")}.`);
    if (sf.why.length) reasons.push(`It suits how you work: ${sf.why[0]}.`);
    if (spec.strong.length) reasons.push(`Your CV and answers already back up ${spec.strong.length} of the ${spec.total} skills and knowledge areas.`);
    results.push({
      code: o.code, title: o.title, overview: o.overview, level: lvl, levelNote, route: o.route, jobTitles: (o.jobTitles || []).slice(0, 6),
      fit: Math.round(fit * 100), match: spec.percent, reasons, onetLinked: !!o.onet,
    });
  }
  results.sort((a, b) => b.fit - a.fit);
  return { level, options: results.slice(0, limit) };
}

// ── the new way (17 Dec 2026): their own work first ─────────────────────────
// A word in a card only counts for as much as it tells you: "customer" is in most
// jobs, "kitchen" is in a few. Matched at the start of a word, so "art" isn't in "part".
const starts = new Map();
const startsWith = (w) => { if (!starts.has(w)) starts.set(w, new RegExp("(^|[^a-z])" + lc(w).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))); return starts.get(w); };
const texts = new WeakMap();
function cardIndex(occupations) {
  if (texts.has(occupations)) return texts.get(occupations);
  const doc = occupations.map(occupationText), yes = new Map(), n = new Map();
  const has = (w) => { if (!yes.has(w)) { const re = startsWith(w); yes.set(w, doc.map((d) => re.test(d))); } return yes.get(w); };
  const tell = (w) => { if (!n.has(w)) n.set(w, Math.max(0.05, 1 - has(w).filter(Boolean).length / (doc.length || 1))); return n.get(w); };
  const out = { doc, has, tell, look: doc.map(kindOfWork) }; texts.set(occupations, out); return out;
}
function cardScore(ix, i, words) {
  if (!words || !words.length) return { s: 0.5, hit: [] };
  const hit = words.filter((w) => ix.has(w)[i]), w = hit.map(ix.tell).sort((a, b) => b - a);
  return { s: Math.min(1, ((w[0] || 0) + (w[1] || 0) * 0.5 + (w[2] || 0) * 0.25) / 1.4), hit: hit.filter((x) => ix.tell(x) > 0.5) };
}
const DULL = new Set(["manag", "manager", "supervis", "supervisor", "offic", "officer", "execut", "executive", "assist", "assistant", "practition", "practitioner", "technician", "professional", "profess", "operat", "operative", "lead", "leader", "leadership", "senior", "junior", "special", "specialist", "coordinat", "co", "ordinat", "advanc", "service", "servic"]);
const listOut = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);

// The first look at a thousand jobs is slow work, so it's done in small bites when
// the data loads, and kept.
async function warm(occupations) {
  if (!occupations || texts.has(occupations)) return;
  const pause = () => new Promise((r) => setTimeout(r, 15)), ix = cardIndex(occupations); await pause();
  field.index(occupations); await pause();
  for (const w of new Set([...TRAITS, ...VALUES].flatMap((c) => c.words || []))) { ix.tell(w); await pause(); }
}

// only: one job's code, to get exactly the number and reasons it has on the list.
function rankByWork(occupations, profile, { limit = 12, exclude = null, avoidRoutes = null, only = null } = {}) {
  const traits = (profile.traits || []).filter((t) => TRAIT.has(t.id) && String(t.example || "").trim().length >= 10);
  const must = Object.entries(profile.values || {}).filter(([, p]) => p === "must").map(([id]) => id).filter((id) => VALUE.has(id));
  const top = (profile.topValues || []).filter((id) => must.includes(id));
  const personText = field.ownWords(profile.personText), ix = cardIndex(occupations);
  const near = field.closeness(occupations, personText);
  // Years of work come from the dates on the CV if they didn't say.
  const level = personLevel({ ...profile, experienceYears: Math.max(Number(profile.experienceYears) || 0, near.years || 0) });
  // The more we know about their work, the more it counts. Someone with no CV is matched on their answers.
  const W = 0.65 * near.sure, rest = 1 - W;
  const all = [];
  occupations.forEach((o, i) => {
    if (exclude && exclude.has(o.code)) return;
    if (avoidRoutes && avoidRoutes.size && avoidRoutes.has(o.route)) return;
    const lvl = o.level || null;
    if (only ? o.code !== only : lvl && (lvl > level + 1 || (lvl < level - 2 && !near.rows[i].titles.length))) return; // a job they've actually held is never too junior to show
    const traitWhy = []; let tSum = 0;
    for (const pt of traits) { const tr = TRAIT.get(pt.id), c = cardScore(ix, i, tr.words), on = o.onet ? onetScore(o.onet.styles, tr.styles) : null; tSum += on === null ? c.s : c.s * 0.6 + on * 0.4; if (c.hit.length) traitWhy.push(tr.card); }
    const valueWhy = []; let vSum = 0, vW = 0;
    for (const id of must) { const v = VALUE.get(id), w = top.includes(id) ? 2 : 1, c = cardScore(ix, i, v.words), on = o.onet ? onetScore(o.onet.values, v.onet) : null; vSum += (on === null ? c.s : c.s * 0.5 + on * 0.5) * w; vW += w; if (c.hit.length) valueWhy.push(v.label); }
    const sf = styleFit(o, ix.doc[i], profile.workStyle, ix.look[i]), f = near.rows[i];
    const answers = 0.45 * (traits.length ? tSum / traits.length : 0.5) + 0.3 * (vW ? vSum / vW : 0.5) + 0.25 * sf.s;
    all.push({ o, i, f, lvl, traitWhy, valueWhy, sf, score: W * f.score + rest * answers - (near.sure > 0.5 && lvl ? (lvl < level - 1 ? (f.titles.length ? 0.02 : f.share >= 0.25 ? 0.1 : 0.07) : lvl < level ? 0.02 : 0) : 0) });
  });
  all.sort((a, b) => b.score - a.score);
  // A list that looks like their whole working life, not twelve versions of one job.
  // Each area gets places by how much of their work was in it, and no more than two
  // from one family ("Marketing executive" and "Marketing manager" are the same ladder).
  const per = new Map(), fam = new Map(), seen = new Set(), picked = [];
  const share = (r) => { const a = field.areaFor(r); return a && near.areas[a] ? near.areas[a].share : 0; };
  const known = near.sure > 0.4, total = Object.values(near.areas).reduce((n, a) => n + (a.share >= 0.2 ? a.share : 0), 0) || 1;
  const places = (r) => (known ? Math.max(share(r) >= 0.2 ? 2 : 1, Math.min(Math.ceil(limit * 0.45), Math.ceil((share(r) / total) * limit))) : Math.max(2, Math.ceil(limit / 4)));
  const base = (o) => lc(o.title).replace(/\(.*?\)|\blevel \d\b/g, "").split(/\s[-\u2013]\s/)[0].trim();
  // The telling word in a title: the least common one across all the jobs.
  const family = (o) => field.toks(base(o)).filter((w) => !DULL.has(w)).sort((a, b) => near.idf(a) - near.idf(b)).pop() || base(o);
  const take = (x) => {
    const t = base(x.o), r = x.o.route || "", f = family(x.o), mates = fam.get(f) || [];
    if (picked.length >= limit || seen.has(t) || (per.get(r) || 0) >= places(r) || mates.length >= 2) return;
    if (mates.length && known && x.lvl && mates.some((l) => l > x.lvl)) return; // no rung below one they've already been shown
    seen.add(t); per.set(r, (per.get(r) || 0) + 1); fam.set(f, [...mates, x.lvl || 0]); picked.push(x);
  };
  // First the best one from each area they really know, so no part of their career goes missing.
  if (known) for (const [a, v] of Object.entries(near.areas).filter(([, v]) => v.share >= 0.3).sort((p, q) => q[1].share - p[1].share).slice(0, 4)) { const x = all.find((y) => y.f.area === a && y.f.score >= 0.16); if (x && v) take(x); }
  if (only) picked.splice(0, picked.length, ...all);
  else for (const x of all) { if (near.sure > 0.5 && x.f.score < 0.16 && picked.length >= 3) continue; take(x); }
  picked.sort((a, b) => b.score - a.score);
  const options = picked.map((x) => {
    const { o, f, lvl, sf } = x, spec = specMatch(o, personText), reasons = [];
    const levelNote = !lvl ? "" : f.titles.length && near.sure > 0.25 ? `Level ${lvl}, and you've done work like this already` : near.sure > 0.25 && f.share >= 0.25 && f.said.length ? `Level ${lvl}, in a line of work you already know` : lvl > level ? `A step up, at Level ${lvl}, with training built in` : lvl < level ? `At Level ${lvl}: a way in to something new, building on what you already know` : `At Level ${lvl}, in line with your experience`;
    if (near.sure > 0.25 && f.titles.length) reasons.push(`It's close to work you've done. ${near.jobs.length >= 2 ? "Your CV has" : "You mention"} "${f.titles.sort((a, b) => b.length - a.length)[0]}".`);
    else if (near.sure > 0.25 && f.share >= 0.25 && f.said.length) reasons.push(`It's in an area you know. You mention ${listOut(f.said.slice(0, 3))}.`);
    if (x.traitWhy.length) reasons.push(`You said "${x.traitWhy[0]}"${x.traitWhy.length > 1 ? ` and ${x.traitWhy.length - 1} more of your strengths fit this work` : ", and that fits this work"}.`);
    if (x.valueWhy.length) reasons.push(`It lines up with what matters to you: ${x.valueWhy.slice(0, 3).join(", ")}.`);
    if (sf.why.length) reasons.push(`It suits how you work: ${sf.why[0]}.`);
    if (spec.strong.length > 2) reasons.push(`Your CV and answers clearly show ${spec.strong.length} of the ${spec.total} skills and knowledge areas it asks for.`);
    return { code: o.code, title: o.title, overview: o.overview, level: lvl, levelNote, route: o.route, jobTitles: (o.jobTitles || []).slice(0, 6), fit: Math.round(x.score * 100), match: spec.percent, reasons, onetLinked: !!o.onet, near: Math.round(f.score * 100) };
  });
  return { level, sure: near.sure, options };
}

module.exports = { rankByWork, warm, rank, specMatch, personLevel, occupationText, evidence, tokens, widen };
