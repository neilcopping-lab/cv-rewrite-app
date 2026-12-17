// The words the Stand out designs are built from (Neil, 16 Dec 2026).
//
// A design that works like a newspaper, a permit form or a set of boardroom
// tasks needs more than bullet points: it needs a headline, a task, a plain
// sentence that makes someone want to read on. This pass takes the FINISHED,
// honesty-checked history and says the best of it those ways.
//
// What keeps it honest:
//   - every "win" is tied to one real line on the CV, and dies with that line
//   - no figure can appear that isn't in that line
//   - it goes through the honesty check like the rest
//   - if the AI gives us nothing usable, the person's own line is used as it is
// The jokes (a daft answer, a crossed-out bit of corporate waffle) are labelled
// as jokes by the design around them, never carry a figure, and can be changed
// or removed on the page.
const { askJSON, hasKey } = require("./anthropic");
const { CORE_RULES } = require("./prompts");
const fabrication = require("./fabricationChecker");

const one = (s, n) => String(s == null ? "" : s).replace(/\s*[\u2014\u2013]\s*/g, ", ").replace(/[\u0000-\u001f<>]+/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const bare = (s) => one(s, 400).replace(/[.]+$/, "");
const flat = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9£%]+/g, " ").trim();
// Every figure, written one way, so "£500,000" and "£500k" count as the same.
function nums(text) {
  const out = new Set(), unit = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, bn: 1e9, billion: 1e9 };
  for (const m of String(text || "").toLowerCase().matchAll(/(\d[\d,]*(?:\.\d+)?)\s?(k|m|bn|thousand|million|billion)?\b/g)) out.add(String(parseFloat(m[1].replace(/,/g, "")) * (unit[m[2]] || 1)));
  const words = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
  words.forEach((w, i) => { if (i > 1 && new RegExp(`\\b${w}\\b`, "i").test(text || "")) out.add(String(i)); });
  if (/\b(half)\b/i.test(text || "")) out.add("0.5");
  return out;
}
const within = (text, source) => { const s = nums(source); return [...nums(text)].every((n) => s.has(n) || (n === "0.5" && s.has("500000"))); };
const lines = (r) => [...(r.achievements || []), ...(r.responsibilities || [])].filter(Boolean);

const FIELDS = { task: 70, head: 64, plain: 120, did: 190, num: 12, unit: 60, q: 90, daft: 60, jargon: 90 };
const MAX = 8;

async function write({ cv, advertText }) {
  if (!hasKey()) return null;
  const all = new Map();
  const history = (cv.experience || []).map((r, i) => `JOB ${i}: ${r.title} | ${r.company} | ${r.dates}\n${lines(r).map((t, j) => { all.set(`${i}.${j}`, t); return `[${i}.${j}] ${t}`; }).join("\n")}`).join("\n\n");
  if (!all.size) return null;
  const out = await askJSON({
    system: CORE_RULES + `

You are the design-words pass. The CV is finished and checked. You say the best of it in the plain, bright way a good human copywriter would, for CV designs that read like a newspaper, a fanzine or a set of tasks.

HONESTY (hard): every line you write comes from ONE numbered line of the history and says no more than it does. Never make a result bigger, never turn "helped" into "led", never add a figure, a cause or a place. If a line says a saving, it's a saving, not sales. UK spelling. No em dashes or en dashes. No buzzwords, except in "jargon", where buzzwords are the joke.`,
    prompt: `Pick the 4 to 8 lines that would most make THIS employer want to meet the person, best first. Spread them across jobs if you can, and pick lines with a result where there is one. For each:
- "line": its number, like "1.0"
- "task": what they were trying to do, as a plain instruction, up to 9 words ("Get more people to eat Sunday lunch")
- "head": a newspaper headline, up to 7 words ("Sunday lunch up 63%")
- "plain": what happened, first person, the way they'd tell a friend, up to 14 words ("I got more people to eat Sunday lunch.")
- "did": what they actually did and what came of it, one or two short sentences, first person, up to 28 words
- "num": the figure on its own exactly as the line has it ("63%", "£400k", "72"), or "" if the line has none
- "unit": what that figure is, up to 8 words, so the two read together ("more revenue in a year"), or ""
- "q": the same thing as a curious question, up to 12 words ("What happened to Sunday lunch at Holiday Inn?")
- "daft": a silly wrong answer to that question, up to 7 words, gentle and absurd ("It was eaten by a bear"). Never about a person, a group, a body, health, politics, religion or a real company. No figures.
- "jargon": how a pompous corporate CV would have put it, up to 10 words ("Drove incremental revenue uplift through strategic menu engineering"). No figures.

Then for EVERY job number:
- "short": what stands out, up to 9 words, from that job's lines only ("72 hotels, £36m turnover, three openings")
- "matters": one sentence, first person, up to 22 words, on why that job makes them better at THIS one ("I've been the agency, so I know what a good brief looks like."). Sense, not a promise, and no figures.

And "zine": a name for a home-made fanzine about this person, one or two words, up to 14 letters, taken from something real in their history or first job ("Pot Wash"). Not their name.

Return JSON: {"wins":[{"line":"","task":"","head":"","plain":"","did":"","num":"","unit":"","q":"","daft":"","jargon":""}],"jobs":[{"job":0,"short":"","matters":""}],"zine":""}

THE FINISHED HISTORY:
${history.slice(0, 24000)}

THEIR OPENING:
${cv.personalStatement || ""}

JOB ADVERT:
"""${String(advertText || "").slice(0, 8000)}"""`,
    maxTokens: 6000,
  }).catch(() => null);
  return out ? tidy(out, cv, all) : null;
}

// Keep only what stands up: the right shape, tied to a real line, no new figures.
function tidy(out, cv, all) {
  all = all || new Map((cv.experience || []).flatMap((r, i) => lines(r).map((t, j) => [`${i}.${j}`, t])));
  const used = new Set(), wins = [];
  for (const w of Array.isArray(out && out.wins) ? out.wins : []) {
    const key = String((w && w.line) || "").replace(/[^\d.]/g, ""), src = all.get(key);
    if (!src || used.has(key) || wins.length >= MAX) continue;
    const x = { src, job: Number(key.split(".")[0]) };
    for (const [k, max] of Object.entries(FIELDS)) { const v = k === "plain" || k === "did" ? one(w[k], max) : bare(w[k]).slice(0, max); if (v && ["daft", "jargon"].includes(k) ? !/\d/.test(v) : v && within(v, src)) x[k] = v; }
    if (x.num && !flat(src).replace(/\s/g, "").includes(flat(x.num).replace(/\s/g, ""))) { delete x.num; delete x.unit; }
    if (!x.num) delete x.unit;
    if (!x.plain || !x.task) continue;
    if (!/[.!?]$/.test(x.plain)) x.plain += ".";
    if (x.did && !/[.!?]$/.test(x.did)) x.did += ".";
    used.add(key); wins.push(x);
  }
  const jobs = [];
  for (const j of Array.isArray(out && out.jobs) ? out.jobs : []) {
    const r = (cv.experience || [])[Number(j && j.job)]; if (!r) continue;
    const whole = [r.title, r.company, ...lines(r)].join(" "), short = bare(j.short).slice(0, 80), matters = one(j.matters, 170);
    jobs.push({ job: Number(j.job), key: keyOf(r), ...(short && within(short, whole) ? { short } : {}), ...(matters && within(matters, whole) ? { matters } : {}) });
  }
  const zine = bare(out && out.zine).replace(/[^A-Za-z0-9 '&!]/g, "").slice(0, 16).trim();
  return { wins, jobs, ...(zine.length > 2 ? { zine } : {}) };
}
const keyOf = (r) => flat([r.title, r.company, r.dates].join(" "));

// The honesty check, on the new words only. Anything it can't trace comes off.
async function check(story, sot) {
  if (!story || !(story.wins.length || story.jobs.length)) return story;
  const asCv = { header: {}, skills: [...story.wins.map((w) => ({ skill: w.task, proof: [w.head, w.plain, w.did, [w.num, w.unit].filter(Boolean).join(" ")].filter(Boolean).join(". ") })), ...story.jobs.map((j) => ({ skill: "What stands out", proof: [j.short, j.matters].filter(Boolean).join(". ") }))] };
  const { flags } = await fabrication.checkSemantic(asCv, sot).catch(() => ({ flags: [] }));
  const bad = [...fabrication.checkNumbers(asCv, sot), ...(flags || [])].map((f) => String(f.value || f.text || "").toLowerCase().trim()).filter((x) => x.length > 1);
  const hit = (...t) => bad.some((b) => t.filter(Boolean).join(" . ").toLowerCase().includes(b));
  return { ...story, wins: story.wins.filter((w) => !hit(w.task, w.head, w.plain, w.did, `${w.num || ""} ${w.unit || ""}`)), jobs: story.jobs.map((j) => { const x = { ...j }; if (hit(j.short)) delete x.short; if (hit(j.matters)) delete x.matters; return x; }) };
}

// ---------- reading it back ----------
// The person can edit any line after this was written. A win still counts only
// if its line is still there, near enough word for word, with the same figures.
const share = (a, b) => { const x = new Set(flat(a).split(" ").filter((w) => w.length > 2)), y = flat(b).split(" "); return x.size ? [...x].filter((w) => y.includes(w)).length / x.size : 0; };
function living(win, pool) {
  let best = null, top = 0.59;
  for (const l of pool) { const s = flat(l.x) === flat(win.src) ? 1 : share(win.src, l.x); if (s > top) { top = s; best = l; } }
  return best && (win.mine || win.off) ? best : best && [win.plain, win.did, win.head, win.task, win.num, win.unit].every((t) => within(t, best.x)) ? best : null;
}
const VERB = /^(?:[A-Z][a-z]+ed|Ran|Led|Built|Grew|Cut|Won|Wrote|Made|Took|Sold|Found|Held|Brought|Taught|Set|Kept|Began|Put|Gave|Got|Oversaw|Drove|Spoke|Run|Lead|Own|Manage|Look|Write|Teach|Build|Design|Plan|Support|Help|Organise|Coach|Train|Sell|Serve|Answer|Work|Create|Deliver|Handle|Keep|Prepare|Cook|Clean|Care|Drive)\b/;
const asI = (t) => (VERB.test(t) ? "I " + t.charAt(0).toLowerCase() + t.slice(1) : t);
// The front half of a line, at a natural break. Never half a phrase: "a national
// food" isn't one, and neither is "in 2016, driven". Keeps the figure if it can.
const ACTION = /^(?:[a-z]+(?:ed|ing)|was|were|is|led|ran|built|grew|cut|won|wrote|made|took|sold|brought|taught|set|kept|got|held|then|also)\b/;
function clause(t, max = 70) {
  const x = bare(t); if (x.length <= max) return x;
  const cuts = [];
  for (const m of x.matchAll(/[,;:]\s|\.\s|\s(?=(?:and|so|which|that|while|because|after|with|including|by|for|through|across|within|during|alongside|among|via|using|driven)\s)/g)) {
    const next = x.slice(m.index).replace(/^[,;:.\s]+/, ""), word = next.split(" ")[0], rest = next.slice(word.length + 1);
    if (word === "and" && (!ACTION.test(rest) || /^[a-z]+ing\b/.test(rest) || /[a-z](?:ed|ing)$/.test(x.slice(0, m.index)))) continue; // "food and beverage", "developing and managing"
    if (word === "by" && !/^[a-z]+ing\b/.test(rest)) continue;     // "by 35%" belongs to what's before it
    if (/^[,]/.test(x[m.index]) && !/^(?:and|so|which|while|with|including|by|driven|using|[a-z]+ing)\b/.test(next)) continue; // the middle of a list
    const front = x.slice(0, m.index).trim();
    if (front.length <= max && front.split(" ").length >= 3) cuts.push(front);
  }
  const fig = x.match(FIG), best = (list) => list[list.length - 1];
  return (fig && best(cuts.filter((c) => c.includes(fig[0].trim())))) || best(cuts) || x;
}
const DAFT = ["It went for a lie down", "We asked the cat", "Nothing, but very politely", "Only on Tuesdays", "It's mostly biscuits", "The pigeon won't say", "It was behind the sofa"];
const JARGON = ["Leveraged cross-functional synergies to drive impactful outcomes", "Spearheaded a transformational, results-driven journey", "Championed operational excellence across the value chain", "Empowered key stakeholders to unlock their full potential", "Optimised the end-to-end experience at pace", "Actioned strategic learnings going forward", "Delivered best-in-class solutions in a dynamic environment", "Cultivated a culture of continuous improvement"];
const FIG = /£\s?\d[\d,.]*\s?(?:k|m|bn|million|billion|thousand)?\b|\b\d[\d,.]*\s?%|\b\d{2,3}\b(?!\s*(?:to|-)\s*\d)/i;

// The best of them, as the designs use them. The AI's come first, then the
// person's own strongest lines until there are enough to fill the page.
function wins(cv, max = 6) {
  const pool = cv.allLines || (cv.experience || []).flatMap((r, i) => (r.folded ? [] : lines(r).map((x) => ({ x, win: (r.achievements || []).includes(x), where: r.company || r.title, i }))));
  const taken = new Set(), out = [];
  ((cv.story || {}).wins || []).forEach((w, n) => { const l = living(w, pool); if (!l || taken.has(l.x)) return; taken.add(l.x); if (w.off) return; out.push({ ...w, n, where: l.where, at: l.i, line: l.x, jargon: w.jargon || JARGON[n % JARGON.length], daft: w.daft || DAFT[n % DAFT.length] }); });
  const fitOf = (l) => ({ high: 1, low: -1.5 })[((cv.allJobs || cv.experience || [])[l.i] || {}).relevance] || 0;
  const score = (l) => { const f = String(l.x).replace(/\b(?:19|20)\d\d\b/g, "").match(FIG); return (f ? (/[£%]/.test(f[0]) ? 4 : 2) : 0) + (l.win ? 2 : 0) - (String(l.x).length > 150 ? 1 : 0) + fitOf(l); };
  pool.filter((l) => !taken.has(l.x) && String(l.x).length > 14).map((l, i) => ({ l, i, s: score(l) })).filter((x) => x.s > 1 || out.length < 3).sort((a, b) => b.s - a.s || a.i - b.i)
    .forEach(({ l }) => {
      if (out.length >= max || taken.has(l.x)) return; taken.add(l.x);
      const said = String(l.x).replace(/\bfrom\s+£?[\d.,]+\s?(?:%|k|m|bn)?\s+to\s+(?=£?\d)/gi, "to ").replace(/\b(?:19|20)\d\d\b/g, "    "), f = said.match(FIG), n = out.length;
      out.push({ own: true, n: -1, line: l.x, where: l.where, at: l.i, plain: asI(l.x), task: clause(l.x), head: clause(l.x, 56), did: "", num: f ? f[0].replace(/\s+/g, "").replace(/[.,]$/, "") : "", unit: "", q: "", daft: DAFT[n % DAFT.length], jargon: JARGON[n % JARGON.length] });
    });
  return out.slice(0, max);
}
// What stands out about a job, and why it matters here.
function jobNote(cv, r) {
  const j = (((cv.story || {}).jobs) || []).find((x) => x.key === keyOf(r)) || {}, all = lines(r), whole = [r.title, r.company, ...all].join(" ");
  const own = () => { const x = all.filter((t) => t.length <= 95).sort((a, b) => (FIG.test(b) ? 1 : 0) - (FIG.test(a) ? 1 : 0))[0] || all[0] || ""; return bare(x); };
  return { short: j.short && within(j.short, whole + " " + (((cv.allLines || []).filter((l) => l.i === r.at)).map((l) => l.x).join(" "))) ? j.short : own(), matters: j.matters || "", written: !!j.short };
}
// Growth, in percent, for a chart. Only where the line plainly says it went up.
const UP = /\b(?:grew|grow\w*|increas\w+|up|rose|lifted|raised|boost\w*|improv\w+|exceed\w*|beat|higher|more|added|gain\w*)\b/i, DOWN = /\b(?:cut|reduc\w+|fell|down|lower|fewer|less|halv\w+|drop\w*|churn)\b/i;
function growth(cv, max = 6) {
  return wins(cv, 12).map((w) => { const m = /(\d{1,3}(?:\.\d+)?)\s?%/.exec(w.num || ""); return m && UP.test(w.line) && !DOWN.test(w.line) && !/\bto\s+\d{1,3}(?:\.\d+)?\s?%/.test(w.line) ? { pct: +m[1], label: w.own ? w.task : w.task, w } : null; }).filter((x) => x && x.pct > 0 && x.pct <= 400).sort((a, b) => b.pct - a.pct).slice(0, max);
}

module.exports = { write, tidy, check, wins, jobNote, growth, within, nums, clause, asI, keyOf, FIELDS, DAFT, JARGON };
