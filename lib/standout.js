// The "Stand out" designs, third go (Neil, 16 Dec 2026). The first two sets
// were one CV in different clothes: same order, same columns, everything the
// same size. These are each built around a single idea, with room:
//
//   The Course     What the words mean: the course of a life. One line, running
//                  forwards, through the turning points and on to this job.
//   The Opening    Page one is your opening line, as large as it will go.
//   The Portrait   You, then your story. Reads like a magazine profile.
//   The Timeline   Your career drawn to scale, from the real dates.
//   The Intent     Who you are and what you'd do for them, top and bottom.
//   The Front Page and The Menu   The two Neil liked from the second set,
//                  redrawn with the same space and scale.
//
// Rules they share: one big thing a page, plain headings, no rules or boxes
// doing nothing, no bold for the sake of it. Honest gaps keep their own place,
// results and requirements link to the job behind them, and the CV ends with
// three one-press replies.
//
// The same HTML makes the PDF (WeasyPrint 57, so no CSS grid) and the page
// people edit on screen. Every piece of text says what it is (data-k) so it
// can be edited where it stands, and every section can be moved or hidden.
const path = require("path");
const matchRow = require("./matchRow");
const { sentences } = require("./readability");

// `field` is the big colour, `ink` the text on it and everywhere else.
const PALETTES = [
  { id: "sky", name: "Sky", field: "#CADDF0", ink: "#10294A", soft: "#55677F" },
  { id: "sage", name: "Sage", field: "#CFE0D2", ink: "#17382B", soft: "#546B60" },
  { id: "rose", name: "Rose", field: "#F0D2D2", ink: "#4E1A28", soft: "#7C5A62" },
  { id: "honey", name: "Honey", field: "#F3DC96", ink: "#33280A", soft: "#6E6447" },
  { id: "stone", name: "Stone", field: "#DEDFE0", ink: "#202327", soft: "#5F6469" },
  { id: "sea", name: "Sea", field: "#BCDFDB", ink: "#0D3A3E", soft: "#4C6B6E" },
  { id: "midnight", name: "Midnight", field: "#14284A", ink: "#14284A", soft: "#5A6679", on: "#FFFFFF" },
].map((p) => ({ on: p.ink, ...p }));
const STANDOUT_TEMPLATES = [
  { id: "s-course", name: "The Course", palette: "sea", description: "Curriculum vitae means the course of a life, so this one draws it: one line from where you started, through the turning points, to the job you want next." },
  { id: "s-opening", name: "The Opening", palette: "honey", description: "Page one is your opening line and nothing else to compete with it. For when your story is the hook." },
  { id: "s-portrait", name: "The Portrait", palette: "sage", description: "You first, then your story, like a magazine profile. Lovely with a photo. Without one, a line from someone you've worked with takes its place." },
  { id: "s-front-page", name: "The Front Page", palette: "stone", description: "Set like a good weekend paper: your opening line as the headline, your picture beside the story." },
  { id: "s-menu", name: "The Menu", palette: "rose", description: "A cover, then everything centred and unhurried, like the menu somewhere you'd book. Suits hospitality, events and client work." },
  { id: "s-intent", name: "The Intent", palette: "midnight", description: "Who you are at the top, what you'd do for them at the bottom, and nothing in the way. Built for your statement of intent." },
  { id: "s-timeline", name: "The Timeline", palette: "sky", description: "Your whole career drawn to scale from your real dates, so they see it in one look. For experience that adds up." },
].map((t) => ({ ...t, kind: "designer", tier: "standout", category: "Stand out" }));
const isStandout = (id) => STANDOUT_TEMPLATES.some((t) => t.id === id);
const palette = (cv, id) => PALETTES.find((p) => p.id === (cv && cv.palette)) || PALETTES.find((p) => p.id === (STANDOUT_TEMPLATES.find((t) => t.id === id) || {}).palette) || PALETTES[0];

// ---------- helpers ----------
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const FONT_DIR = path.join(__dirname, "..", "fonts");
const FONTS = [["Schibsted", "schibsted-grotesk", 400], ["Schibsted", "schibsted-grotesk", 500], ["Schibsted", "schibsted-grotesk", 700], ["Newsreader", "newsreader", 300], ["Newsreader", "newsreader", 400], ["Newsreader", "newsreader", 600], ["Instrument", "instrument-sans", 400], ["Instrument", "instrument-sans", 500], ["Instrument", "instrument-sans", 600]];
// The PDF reads the files from disk; on screen they come from /fonts.
const fontCss = (edit) => FONTS.map(([f, n, w]) => `@font-face{font-family:'${f}';font-weight:${w};src:url('${edit ? "" : "file://" + FONT_DIR.replace(/\/fonts$/, "")}/fonts/${n}-latin-${w}-normal.woff2') format('woff2')}`).join("");

const firstName = (cv) => String((cv.header && cv.header.name) || "").trim().split(/\s+/)[0] || "me";
const lastName = (cv) => String((cv.header && cv.header.name) || "").trim().split(/\s+/).slice(-1)[0] || "";
const contacts = (cv) => (cv.header && cv.header.contacts) || {};
const mailto = (cv, subject, body) => { const e = contacts(cv).email; return e ? `mailto:${encodeURIComponent(e).replace("%40", "@")}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ""}` : ""; };
const bareUrl = (u) => String(u || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
const href = (u) => (/^https?:\/\//i.test(u) ? u : "https://" + String(u).replace(/^\/+/, ""));
// Contact details as links, as a list of small HTML pieces.
function contactLinks(cv) {
  const c = contacts(cv), h = cv.header || {}, out = [];
  if (c.email) out.push(`<a href="${esc(mailto(cv, "Your CV"))}">${esc(c.email)}</a>`);
  if (c.phone) out.push(`<a href="tel:${esc(String(c.phone).replace(/[^\d+]/g, ""))}">${esc(c.phone)}</a>`);
  if (c.location) out.push(`<span>${esc(c.location)}</span>`);
  for (const k of ["linkedin", "portfolio", "website", "github"]) if (h[k]) out.push(`<a href="${esc(href(h[k]))}">${esc(bareUrl(h[k]))}</a>`);
  if (h.introVideo) out.push(`<a href="${esc(href(h.introVideo))}">Watch my introduction</a>`);
  return out;
}
// The statement of intent: the line to remember, then who they are, then what
// they'd set out to do in this job (its own line, if it's there).
const INTENT = /^(?:give me|if (?:i|you)\b|six months|in (?:my|the) first|within (?:my|the)|what i(?:'d| would| want)|my (?:plan|aim)|i(?:'d| would) (?:like|love|want|start|set|begin|spend)|i(?:'ll| will| want| intend| plan| aim)\b|\(your statement of intent)/i;
const opening = (cv) => {
  const s = sentences(cv.personalStatement).map((x) => x.trim()).filter(Boolean), lead = s.shift() || "";
  let n = s.length; while (n > 0 && s.length - n < 2 && INTENT.test(s[n - 1].replace(/\u2019/g, "'"))) n--;
  return { lead, rest: s.slice(0, n).join(" "), intent: s.slice(n).join(" ") };
};
const lines = (r) => [...(r.responsibilities || []).map((t) => [t, false]), ...(r.achievements || []).map((t) => [t, true])].filter(([t]) => t);
const edu = (cv) => (cv.education || []).map((e) => [e.qualification, e.institution, e.dates, e.grade].filter(Boolean).join(", "));
const rowsOf = (cv, ...st) => (cv.skillsMatch || []).filter((m) => st.includes(matchRow.status(m)));

// Which job proves this? The one sharing most of the proof's distinctive
// words, and only if it shares at least two of them (or names the employer).
const STOP = new Set("that with from this have were their them into over across within about after before also than then which while where when what who your year years team teams work worked working role level client clients".split(" "));
const keys = (t) => [...new Set(String(t || "").toLowerCase().replace(/[^a-z0-9£%]+/g, " ").split(" ").filter((w) => w.length > 3 && !STOP.has(w)))];
function jobFor(cv, text) {
  const want = keys(text); if (!want.length) return -1;
  let best = -1, score = 1;
  (cv.experience || []).forEach((r, i) => {
    const has = new Set(keys([r.company, r.title, ...lines(r).map(([t]) => t)].join(" ")));
    const company = keys(r.company);
    const n = want.filter((w) => has.has(w)).length + (company.length && company.every((w) => want.includes(w)) ? 3 : 0);
    if (n > score) { score = n; best = i; }
  });
  return best;
}
const proofLink = (cv, text, inner, cls = "") => { const i = jobFor(cv, text); return i < 0 ? inner : `<a class="jump ${cls}" href="#job-${i}">${inner}</a>`; };

// The real figures in their results: "£500k", "77%", "72". Years don't count.
function figures(cv, max = 6) {
  const out = [], seen = new Set();
  (cv.experience || []).forEach((r, i) => [...(r.achievements || []), ...(r.responsibilities || [])].forEach((t) => {
    // "from 81% to 94%": the one they got to is the one worth shouting about.
    const said = String(t).replace(/\bfrom\s+£?[\d.,]+\s?(?:%|k|m|bn)?\s+to\s+(?=£?\d)/gi, "to ");
    const m = /(?:£\s?\d[\d,.]*\s?(?:k|m|bn|million|billion|thousand)?\b|\b\d[\d,.]*\s?%|\b\d{2,3}\b(?!\s*(?:to|-)\s*\d))/i.exec(said.replace(/\b(?:19|20)\d\d\b/g, "    "));
    if (!m) return;
    const n = m[0].replace(/\s+/g, "").replace(/million$/i, "m").replace(/billion$/i, "bn").replace(/thousand$/i, "k").replace(/[.,]$/, "");
    if (seen.has(n.toLowerCase())) return;
    seen.add(n.toLowerCase());
    out.push({ n, text: t, job: i, money: /[£%]/.test(n) });
  }));
  return [...out.filter((x) => x.money), ...out.filter((x) => !x.money)].slice(0, max);
}

// Two across, each starting level with its neighbour. Not CSS columns: those
// leave holes when a section runs over the page.
const two = (sel, gap = 6) => `${sel}{display:inline-block;vertical-align:top;width:${(99.4 - gap) / 2}%;margin-right:${gap}%}${sel}:nth-child(2n){margin-right:0}`;
const pairs = (a) => a.reduce((o, x, i) => { if (i % 2 === 0) o.push([]); o[o.length - 1].push(x); return o; }, []);

const said = (cv) => (cv.testimonials || []).filter((t) => t && t.quote);

// ---------- the career, to scale ----------
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
// "October 2017 to July 2026" -> [2017.75, 2026.58]. null if we can't be sure.
function span(dates, now = new Date()) {
  const t = String(dates || "").toLowerCase(), today = now.getFullYear() + now.getMonth() / 12;
  const pts = [...t.matchAll(/(?:\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+)?\b((?:19|20)\d\d)\b/g)].map((m) => ({ y: +m[2], m: m[1] ? MONTHS.indexOf(m[1]) : null }));
  if (!pts.length) return null;
  const a = pts[0].y + (pts[0].m || 0) / 12;
  let b;
  if (/present|now|current|to date|today/.test(t)) b = today;
  else if (pts.length > 1) b = pts[pts.length - 1].y + (pts[pts.length - 1].m == null ? 0.25 : (pts[pts.length - 1].m + 1) / 12);
  else return null;
  b = Math.min(b, today);
  return b > a ? [a, Math.max(b, a + 0.25)] : null;
}
// Every job with clear dates, newest first. `jobs` is the full list, so jobs
// folded into "Earlier roles" to save space are still drawn.
const chart = (cv, now) => {
  const jobs = (cv.allJobs || cv.experience || []).map((r, i) => ({ ...r, i, s: span(r.dates, now) })).filter((r) => r.s && (r.title || r.company));
  if (jobs.length < 3) return null;
  jobs.sort((x, y) => y.s[0] - x.s[0]);
  const from = Math.floor(Math.min(...jobs.map((j) => j.s[0]))), to = Math.max(...jobs.map((j) => j.s[1]));
  const at = (v) => ((v - from) / (to - from)) * 100, step = to - from > 24 ? 10 : to - from > 9 ? 5 : 2, ticks = [];
  for (let y = Math.ceil(from / step) * step; y < to - step * 0.25; y += step) if (y - from > step * 0.35 || y === from) ticks.push({ y, x: at(y) });
  if (!ticks.length || ticks[0].y !== from) ticks.unshift({ y: from, x: 0 });
  return { jobs: jobs.map((j) => ({ ...j, x: at(j.s[0]), w: at(j.s[1]) - at(j.s[0]) })), ticks };
};

// ---------- building blocks ----------
// `t` wraps a piece of the person's text. k says what it is, so the on-screen
// editor can find it again (by its words, never by a position that may move).
const keepEnd = (x) => String(x || "").replace(/ (\S{1,12})$/, "\u00a0$1"); // no lonely last word
const t = (k, text) => (text ? `<span data-k="${k}">${esc(text)}</span>` : "");
const ORDER = ["results", "experience", "skills", "match", "gaps", "like", "said", "outside", "education", "reply"];
const TITLES = { results: "Results", experience: "Experience", skills: "Skills", match: "How I match this job", gaps: "What I haven't done yet", like: "What I'm like", said: "What people say", outside: "Outside work", education: "Education", reply: "Let me know either way" };
// Say things once. With a good set of matches to the advert, Skills repeats
// the same facts in other words, and Results always repeats lines from the jobs,
// so they start hidden. One press on the page brings either back.
const autoHidden = (cv) => ((cv.strongCount == null ? rowsOf(cv, "strong").length : cv.strongCount) >= 3 ? ["results", "skills"] : ["results"]);
// The person's own order and what they've hidden, over the design's order.
function order(cv, first) {
  const own = ((cv.layout || {}).order || []).filter((x) => ORDER.includes(x)), base = first || ORDER;
  const full = [...own, ...base.filter((x) => !own.includes(x))], hidden = new Set((cv.layout || {}).hidden || autoHidden(cv));
  return full.filter((x) => !hidden.has(x));
}
const jobLines = (r) => lines(r).map(([x, win]) => `<p class="ln">${t(win ? "achievement" : "responsibility", x)}</p>`).join("");
const BODY = {
  results: (cv, n = 4) => { const f = figures(cv, n); return f.length > 1 ? `<table class="figs"><tr>${f.map((x) => `<td><a href="#job-${x.job}"><b>${esc(x.n)}</b>${t("figure", x.text)}</a></td>`).join("")}</tr></table>` : ""; },
  experience: (cv) => (cv.experience || []).map((r, i) => `<div class="job" id="job-${i}" ${r.folded ? "" : `data-role="${r.at == null ? i : r.at}"`}><h3>${t("title", r.title)}</h3><p class="where">${[t("company", r.company), t("dates", r.dates)].filter(Boolean).join('<span class="gap"></span>')}</p>${jobLines(r)}</div>`).join(""),
  skills: (cv) => (cv.skills || []).map((s) => `<div class="it"><h3>${t("skill", s.skill)}</h3><p>${t("proof", s.proof)}</p></div>`).join(""),
  match: (cv) => rowsOf(cv, "strong").map((m) => `<div class="it"><h3>${proofLink(cv, m.proof, esc(m.requirement))}</h3><p>${t("match", m.proof)}</p></div>`).join(""),
  gaps: (cv) => rowsOf(cv, "partial", "gap").map((m) => `<div class="it"><h3>${esc(m.requirement)}</h3><p>${m.status === "partial" ? "Partly. " : "Not yet. "}${t("match", m.proof)}</p>${m.plan ? `<p class="plan">${t("plan", m.plan)}</p>` : ""}</div>`).join(""),
  like: (cv) => (cv.words || []).map((w) => `<div class="it"><h3>${esc(w.word)}</h3><p>${t("why", w.why)}</p></div>`).join(""),
  said: (cv, skip = 0) => said(cv).slice(skip).map((q) => `<div class="qt"><p class="qq" data-k="quote" data-lock="1">“${esc(q.quote)}”</p><p class="qn">${esc([q.name, q.role].filter(Boolean).join(", "))}</p></div>`).join(""),
  outside: (cv) => (cv.interests || []).map((x) => `<p class="ln">${t("interest", x)}</p>`).join(""),
  education: (cv) => (cv.education || []).map((e) => `<p class="ln">${t("qualification", e.qualification)}${[e.institution, e.dates, e.grade].filter(Boolean).length ? `<span class="soft">${e.qualification ? ", " : ""}${esc([e.institution, e.dates, e.grade].filter(Boolean).join(", "))}</span>` : ""}</p>`).join(""),
  reply: (cv) => replies(cv),
};
function replies(cv) {
  if (!contacts(cv).email) return "";
  const n = firstName(cv);
  return `<div class="replies">${[
    ["Yes, let's talk", "Let's talk", `Hi ${n},\n\nI've read your CV and I'd like to talk. Are you free on `],
    ["I need more time", "Got your CV, still deciding", `Hi ${n},\n\nThanks for your CV. We haven't decided yet. You'll hear from me by `],
    ["Not this time", "Your application", `Hi ${n},\n\nThank you for applying. It's a no this time, and I wanted to tell you rather than leave you wondering. The main reason was `],
  ].map(([x, subj, b]) => `<a class="rb" href="${esc(mailto(cv, subj, b))}">${x}</a>`).join("")}</div>`;
}
const sec = (id, inner, cls = "") => (inner ? `<section class="sec ${id} ${cls}" data-sec="${id}"><h2>${TITLES[id]}</h2><div class="in">${inner}</div></section>` : "");
const photoOf = (cv) => (cv.photo && cv.photo.data && /^image\/(jpe?g|png|webp|gif)$/i.test(cv.photo.type || "") ? `data:${cv.photo.type};base64,${cv.photo.data}` : "");
const name = (cv) => esc((cv.header && cv.header.name) || "");
// Type that fits its space: the longer the line, the smaller it's set.
const fitSize = (text, steps) => { const n = String(text || "").length; return (steps.find(([max]) => n <= max) || steps[steps.length - 1])[1]; };

const shell = (cv, css, body, { edit, pad }) => `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>${name(cv)} CV</title><style>${fontCss(edit)}
*{box-sizing:border-box}html,body{margin:0}a{color:inherit;text-decoration:none}h1,h2,h3,p{margin:0;font-weight:inherit;font-size:inherit}table{border-collapse:collapse;width:100%}td{vertical-align:top;padding:0}h2,h3{break-after:avoid}
.job,.it,.qt,.ln,.replies,.figs{break-inside:avoid}.gap{display:inline-block;width:4mm}.rb{display:inline-block;margin:0 3mm 2mm 0;padding:2.6mm 5.4mm;border-radius:30mm;border:.35mm solid currentColor}.where{margin-bottom:1.8mm}.in{orphans:1;widows:1}.nx{display:block;margin-top:.7em;font-weight:600}
${edit ? `body{background:#E9EAEC;padding:8mm 0 60mm}.page1,.flow{width:210mm;margin:0 auto;background:#fff;position:relative}.page1{overflow:hidden}.flow{margin-top:8mm;padding:${pad};min-height:200mm}` : ""}
${css}</style></head><body${edit ? ` data-hidden="${((cv.layout || {}).hidden || autoHidden(cv)).filter((x) => BODY[x] && BODY[x](cv)).join(" ")}"` : ""}>${body}${edit ? '<script src="/js/cv-edit.js?v=20261216-page"></script>' : ""}</body></html>`;

// ---------- 1. The Opening ----------
function tOpening(cv, p, o) {
  const op = opening(cv), pic = photoOf(cv), big = fitSize(op.lead, [[55, 64], [85, 55], [120, 47], [165, 39], [230, 32], [999, 26]]);
  const css = `@page{size:A4;margin:22mm 20mm 20mm;background:#fff;@bottom-left{content:"${name(cv).replace(/"/g, "")}";font:8pt 'Schibsted';color:${p.soft}}@bottom-right{content:counter(page);font:8pt 'Schibsted';color:${p.soft}}}@page:first{margin:0;@bottom-left{content:none}@bottom-right{content:none}}
  body{font-family:'Schibsted','DejaVu Sans',sans-serif;font-size:10pt;line-height:1.52;color:${p.ink}}
  .page1{height:296.8mm;background:${p.field};color:${p.on};position:relative}.top{position:absolute;left:20mm;right:20mm;top:18mm;font-size:11pt;font-weight:500}.top .r{position:absolute;right:0;top:0;text-align:right;font-weight:400}.top .r a,.top .r span{display:block}
  .big{position:absolute;left:20mm;right:18mm;top:60mm;font-size:${big}pt;line-height:1.07;letter-spacing:-.034em;font-weight:500}
  .foot{position:absolute;left:20mm;right:20mm;bottom:20mm}.foot .rest{font-size:12pt;line-height:1.54;max-width:${pic ? 104 : 122}mm}.pic{position:absolute;right:0;bottom:0;width:48mm;height:60mm;object-fit:cover;object-position:50% 20%}
  .sec{padding-left:48mm;margin-bottom:11mm;position:relative}.sec>h2{position:absolute;left:0;top:0;width:42mm;font-size:12.5pt;font-weight:700;line-height:1.3;letter-spacing:-.01em}
  h3{font-size:12.5pt;font-weight:700;line-height:1.3;letter-spacing:-.01em}.where,.soft{color:${p.soft}}.job{margin-bottom:6.6mm}.job:last-child{margin-bottom:0}.ln{margin-bottom:1.1mm}.it{margin-bottom:4.4mm}.it h3{margin-bottom:.4mm;font-size:10.6pt}${two(".match .it")}${two(".skills .it")}${two(".like .it")}
  .results{padding:0;margin-bottom:13mm}.results>h2{display:none}.figs td{width:25%;padding-right:6mm;font-size:9.2pt;line-height:1.45}.figs b{display:block;font-weight:500;font-size:33pt;line-height:1.1;letter-spacing:-.04em;margin-bottom:2mm}
  .qq{font-size:13.6pt;line-height:1.36;letter-spacing:-.012em;font-weight:500}.qn{color:${p.soft};margin:1.5mm 0 5mm}.plan{margin-top:1mm;padding-left:4mm;border-left:.8mm solid ${p.field}}.rb{font-weight:500}`;
  const c = contactLinks(cv), list = order(cv);
  return shell(cv, css, `<section class="page1" data-sec="about"><div class="top"><div>${name(cv)}</div><div>${t("role", cv.header && cv.header.targetRole)}</div><div class="r">${c.join("")}</div></div><h1 class="big">${t("lead", o.edit ? op.lead : keepEnd(op.lead))}</h1><div class="foot"><p class="rest">${t("rest", op.rest)}${op.intent ? `<span class="nx">${t("intent", op.intent)}</span>` : ""}</p>${pic ? `<img class="pic" src="${pic}" alt="">` : ""}</div></section>
  <main class="flow">${list.map((id) => sec(id, BODY[id](cv))).join("")}</main>`, { ...o, pad: "22mm 20mm" });
}

// ---------- 2. The Portrait ----------
function tPortrait(cv, p, o) {
  const op = opening(cv), pic = photoOf(cv), q = said(cv)[0], words = String((cv.header && cv.header.name) || "").split(/\s+/), panel = pic || q;
  const longest = Math.max(4, ...words.map((w) => w.length)), nm = Math.min(panel ? 47 : 100, Math.round((panel ? 320 : 900) / longest));
  const css = `@page{size:A4;margin:19mm 20mm 17mm 42mm;background:#fff;@bottom-right{content:counter(page);font:9pt 'Newsreader';color:${p.soft}}}@page:first{margin:0;@bottom-right{content:none}}
  body{font-family:'Newsreader','DejaVu Serif',serif;font-size:10.5pt;line-height:1.42;color:${p.ink}}
  .page1{height:296.8mm;position:relative}.side{position:absolute;right:0;top:0;width:124mm;height:174mm;background:${p.field};color:${p.on}}.side img{width:124mm;height:174mm;object-fit:cover;object-position:36% 30%;display:block}
  .sq{position:absolute;left:14mm;right:14mm;top:22mm;font-size:${q ? fitSize(q.quote, [[90, 35], [150, 29], [230, 23], [999, 17]]) : 20}pt;line-height:1.2;letter-spacing:-.02em;font-weight:300}.sn{position:absolute;left:14mm;right:14mm;bottom:14mm;font-family:'Instrument';font-size:9.6pt;line-height:1.5}
  .nm{position:absolute;left:18mm;top:${panel ? 20 : 40}mm;font-weight:300;font-size:${nm}pt;line-height:.98;letter-spacing:-.04em}.meta{position:absolute;left:18mm;${panel ? "top:" + (174 - 33) + "mm" : "bottom:120mm"};font-family:'Instrument';font-size:9.4pt;line-height:1.62;color:${p.soft}}.meta a,.meta span{display:block}.role{color:${p.ink};font-weight:500;margin-bottom:1.5mm;max-width:48mm}
  .lead{position:absolute;left:18mm;top:190mm;width:174mm;font-size:${fitSize(op.lead, [[80, 31], [130, 27], [190, 22], [999, 18]])}pt;line-height:1.16;letter-spacing:-.024em;font-weight:300}.rest{position:absolute;left:68mm;bottom:20mm;width:118mm;font-size:12pt;line-height:1.5}
  .sec{margin-bottom:8mm}.sec>h2{font-size:21pt;font-weight:300;letter-spacing:-.025em;line-height:1.1;margin-bottom:3.6mm;margin-left:-22mm}
  .job{position:relative;margin-bottom:5.6mm}.job:last-child{margin-bottom:0}.job h3{font-size:13pt;line-height:1.28;font-weight:600;letter-spacing:-.005em}.where,.soft{color:${p.soft}}.where{font-family:'Instrument';font-size:9.2pt}.ln{margin-bottom:1mm}
  .it{margin-bottom:4mm}.it h3{font-weight:600}${["match .it", "skills .it", "gaps .it", "like .it", "outside .ln", "education .ln"].map((x) => two("." + x)).join("")}.figs td{padding-right:6mm;font-size:10.2pt;line-height:1.4;width:25%}.results .in{margin-left:-22mm}.figs b{display:block;font-weight:300;font-size:33pt;line-height:1.05;letter-spacing:-.03em;margin-bottom:1.5mm}
  .qq{font-size:15.5pt;line-height:1.3;font-weight:300;letter-spacing:-.01em}.qn{font-family:'Instrument';font-size:9.2pt;color:${p.soft};margin:1.5mm 0 5mm}.plan{margin-top:1mm;padding-left:4mm;border-left:.8mm solid ${p.field}}.rb{font-family:'Instrument';font-size:9.6pt;font-weight:500}`;
  const side = pic ? `<div class="side"><img src="${pic}" alt=""></div>` : q ? `<div class="side"><p class="sq">“${esc(q.quote)}”</p><p class="sn">${esc(q.name)}<br>${esc(q.role)}</p></div>` : "";
  const list = order(cv, ["experience", "said", "match", "skills", "gaps", "like", "results", "outside", "education", "reply"]);
  return shell(cv, css, `<section class="page1" data-sec="about">${side}<h1 class="nm">${words.map(esc).join("<br>")}</h1><div class="meta"><p class="role">${t("role", cv.header && cv.header.targetRole)}</p>${contactLinks(cv).join("")}</div><p class="lead">${t("lead", o.edit ? op.lead : keepEnd(op.lead))}</p><p class="rest">${t("rest", op.rest)}${op.intent ? `<span class="nx">${t("intent", op.intent)}</span>` : ""}</p></section>
  <main class="flow">${list.map((id) => sec(id, BODY[id](cv, id === "said" ? (pic ? 0 : 1) : undefined))).join("")}</main>`, { ...o, pad: "19mm 20mm 17mm 42mm" });
}

// ---------- 3. The Timeline ----------
function tTimeline(cv, p, o) {
  const op = opening(cv), pic = photoOf(cv), ch = chart(cv, o.now), row = ch ? Math.min(15, 118 / ch.jobs.length) : 0;
  const label = (j) => { const right = j.x + j.w, inBar = false, room = 100 - right; return room > 46 ? `left:${right + 1.8}%` : `right:${100 - j.x + 1.8}%;text-align:right`; };
  const idx = (j) => { const i = (cv.experience || []).findIndex((r) => r.title === j.title && r.company === j.company && r.dates === j.dates); return i < 0 ? (cv.experience || []).length - 1 : i; };
  const css = `@page{size:A4;margin:22mm 20mm 20mm;background:#fff;@bottom-right{content:counter(page);font:8pt 'Instrument';color:${p.soft}}}@page:first{margin:0;@bottom-right{content:none}}
  body{font-family:'Instrument','DejaVu Sans',sans-serif;font-size:10pt;line-height:1.52;color:${p.ink}}
  .page1{height:296.8mm;position:relative;padding:20mm 20mm 0}.nm{font-size:40pt;line-height:1.02;letter-spacing:-.04em;font-weight:600}.role{font-size:12pt;margin-top:2.5mm;font-weight:500}.ct{font-size:9.2pt;color:${p.soft};margin-top:2mm}.ct a,.ct span{margin-right:5mm}
  .ph{position:absolute;right:20mm;top:20mm;width:34mm;height:34mm;border-radius:50%;object-fit:cover;object-position:50% 25%}
  .lead{font-size:${fitSize(op.lead, [[90, 21], [140, 18.5], [999, 15.5]]) * (ch ? 1 : 1.7)}pt;line-height:1.28;letter-spacing:-.018em;font-weight:500;margin-top:15mm;max-width:${pic ? 150 : 162}mm}.rest{font-size:10.8pt;line-height:1.54;margin-top:4mm;max-width:140mm}
  .tl{position:absolute;left:0;right:0;bottom:0;background:${p.field};color:${p.on};padding:13mm 20mm 11mm}.plot{position:relative;height:${ch ? (row * ch.jobs.length).toFixed(1) : 0}mm}.tick{position:absolute;top:0;bottom:-7mm;border-left:.2mm solid ${p.on};opacity:.22}.yr{position:absolute;bottom:-8mm;font-size:8.6pt;padding-left:1.4mm}.row{position:absolute;left:0;right:0;height:${row.toFixed(1)}mm}.barr{position:absolute;top:${(row * 0.2).toFixed(1)}mm;height:${(row * 0.6).toFixed(1)}mm;background:${p.on};border-radius:.6mm}.lb{position:absolute;top:${(row / 2 - 4.1).toFixed(1)}mm;font-size:8.8pt;line-height:1.33;white-space:nowrap}.lb b{font-weight:600;display:block}.sp{height:8mm}
  .sec{margin-bottom:10mm}.sec>h2{font-size:18pt;line-height:1.15;font-weight:600;letter-spacing:-.025em;margin-bottom:4.5mm}h3{font-size:11.6pt;font-weight:600;line-height:1.32;letter-spacing:-.006em}.where,.soft{color:${p.soft}}
  .job{margin-bottom:6.4mm;padding-left:52mm;position:relative}.job .where{position:absolute;left:0;top:.5mm;width:48mm;font-size:9.2pt}.job .where span{display:block}.job .gap{display:none}.job h3{margin-bottom:.8mm}.ln{margin-bottom:1.1mm}${["skills .it", "match .it", "gaps .it", "like .it", "outside .ln", "education .ln"].map((x) => two("." + x, 7)).join("")}.it{margin-bottom:4.4mm}
  .figs td{width:25%;padding-right:6mm;font-size:9.2pt;line-height:1.45}.figs b{display:block;font-weight:600;font-size:29pt;line-height:1.1;letter-spacing:-.04em;margin-bottom:1.5mm}.qq{font-size:15pt;line-height:1.36;letter-spacing:-.014em;font-weight:500}.qn{color:${p.soft};margin:1.5mm 0 5mm}.plan{margin-top:1mm;padding-left:4mm;border-left:.8mm solid ${p.field}}.rb{font-weight:500}`;
  const plot = ch ? `<div class="tl"><div class="plot">${ch.ticks.map((k) => `<div class="tick" style="left:${k.x.toFixed(2)}%"></div><div class="yr" style="left:${k.x.toFixed(2)}%">${k.y}</div>`).join("")}${ch.jobs.map((j, i) => `<a class="row" href="#job-${idx(j)}" style="top:${(row * i).toFixed(2)}mm"><span class="barr" style="left:${j.x.toFixed(2)}%;width:${j.w.toFixed(2)}%"></span><span class="lb" style="${label(j)}"><b>${esc(short(j.title))}</b>${esc(short(j.company))}</span></a>`).join("")}</div><div class="sp"></div></div>` : "";
  return shell(cv, css, `<section class="page1" data-sec="about"${ch ? "" : ' style="background:' + p.field + ";color:" + p.on + '"'}>${pic ? `<img class="ph" src="${pic}" alt="">` : ""}<h1 class="nm">${name(cv)}</h1><p class="role">${t("role", cv.header && cv.header.targetRole)}</p><p class="ct">${contactLinks(cv).join("")}</p><p class="lead">${t("lead", o.edit ? op.lead : keepEnd(op.lead))}</p><p class="rest">${t("rest", op.rest)}${op.intent ? `<span class="nx">${t("intent", op.intent)}</span>` : ""}</p>${plot}</section>
  <main class="flow">${order(cv).map((id) => sec(id, BODY[id](cv))).join("")}</main>`, { ...o, pad: "22mm 20mm" });
}
// ---------- 4. The Front Page ----------
function tFront(cv, p, o) {
  const op = opening(cv), pic = photoOf(cv), q = said(cv)[0], L = op.lead.length;
  const css = `@page{size:A4;margin:20mm 18mm 18mm;background:#fff;@bottom-center{content:"${name(cv).replace(/"/g, "")}, page " counter(page);font:9pt 'Newsreader';color:${p.soft}}}@page:first{margin:0;@bottom-center{content:none}}
  body{font-family:'Newsreader','DejaVu Serif',serif;font-size:10.8pt;line-height:1.47;color:${p.ink}}
  .page1{height:296.8mm;position:relative;padding:15mm 18mm 0}.mast{text-align:center;font-weight:600;font-size:35pt;line-height:1.1;letter-spacing:-.03em}.date{text-align:center;font-family:'Instrument';font-size:9.2pt;margin-top:2.5mm;padding-bottom:4.5mm;border-bottom:.5mm solid ${p.ink}}.date a,.date span{margin:0 2.6mm}
  .head{font-weight:600;font-size:${fitSize(op.lead, [[60, 56], [90, 47], [130, 39], [180, 32], [999, 26]])}pt;line-height:1.03;letter-spacing:-.036em;margin:11mm 0 9mm}
  .cols{position:relative}.ph{width:${pic ? 108 : 0}mm;height:146mm;object-fit:cover;object-position:40% 25%;display:block}.story{position:${pic ? "absolute;left:116mm;top:0;width:58mm" : "relative;width:150mm"};font-size:${pic ? 12.4 : 16}pt;line-height:${pic ? 1.5 : 1.42}}.pull{${pic ? "" : "margin-top:13mm;padding:10mm 12mm;background:" + p.field + ";color:" + p.on + ";"}font-weight:300;font-size:${q ? fitSize(q.quote, [[110, 27], [170, 23], [999, 18]]) : 20}pt;line-height:1.2;letter-spacing:-.02em}.pull small{display:block;font-family:'Instrument';font-size:9.2pt;letter-spacing:0;margin-top:4mm;line-height:1.4}
  .sec{margin-bottom:9mm}.sec>h2{font-weight:600;font-size:21pt;line-height:1.1;letter-spacing:-.025em;margin-bottom:4.5mm}${["job", "it", "outside .ln", "education .ln"].map((x) => two("." + x)).join("")}h3{font-weight:600;font-size:13pt;line-height:1.24;letter-spacing:-.008em}.where,.soft{color:${p.soft}}.where{font-family:'Instrument';font-size:9.2pt}
  .job{margin-bottom:6mm}.ln{margin-bottom:1mm}.it{margin-bottom:4mm}.it h3{font-size:11pt}.figs td{width:25%;padding-right:6mm;font-size:10pt;line-height:1.4}.figs b{display:block;font-weight:600;font-size:30pt;line-height:1.1;letter-spacing:-.035em;margin-bottom:1mm}.qq{font-weight:300;font-size:15pt;line-height:1.3;letter-spacing:-.012em}.qn{font-family:'Instrument';font-size:9.2pt;color:${p.soft};margin:1.5mm 0 4mm}.plan{margin-top:1mm;padding-left:4mm;border-left:.8mm solid ${p.field}}.rb{font-family:'Instrument';font-weight:500;font-size:9.6pt}`;
  const c = [cv.header && cv.header.targetRole ? t("role", cv.header.targetRole) : "", ...contactLinks(cv)].filter(Boolean);
  return shell(cv, css, `<section class="page1" data-sec="about"><div class="mast">${name(cv)}</div><div class="date">${c.join("")}</div><h1 class="head">${t("lead", o.edit ? op.lead : keepEnd(op.lead))}</h1><div class="cols">${pic ? `<img class="ph" src="${pic}" alt="">` : ""}<p class="story">${t("rest", op.rest)}${op.intent ? `<span class="nx">${t("intent", op.intent)}</span>` : ""}</p>${!pic && q ? `<p class="pull">\u201c${esc(q.quote)}\u201d<small>${esc([q.name, q.role].filter(Boolean).join(", "))}</small></p>` : ""}</div></section>
  <main class="flow">${order(cv, ["experience", "match", "skills", "gaps", "said", "like", "results", "outside", "education", "reply"]).map((id) => sec(id, BODY[id](cv, id === "said" ? (pic ? 0 : 1) : undefined))).join("")}</main>`, { ...o, pad: "20mm 18mm" });
}

// ---------- 5. The Menu ----------
function tMenu(cv, p, o) {
  const op = opening(cv), pic = photoOf(cv);
  const css = `@page{size:A4;margin:20mm 32mm 18mm;background:#fff;@bottom-center{content:counter(page);font:9.4pt 'Newsreader';color:${p.soft}}}@page:first{margin:0;@bottom-center{content:none}}
  body{font-family:'Newsreader','DejaVu Serif',serif;font-size:10.6pt;line-height:1.42;color:${p.ink};text-align:center}
  .page1{height:296.8mm;position:relative;background:${p.field};color:${p.on}}.fr{position:absolute;left:11mm;right:11mm;top:11mm;bottom:11mm;border:.3mm solid ${p.on}}.ph{position:absolute;left:50%;margin-left:-19mm;top:34mm;width:38mm;height:48mm;object-fit:cover;object-position:40% 22%;border-radius:19mm}
  .nm{position:absolute;left:20mm;right:20mm;top:${pic ? 94 : 62}mm;font-weight:300;font-size:${fitSize((cv.header || {}).name, [[14, 54], [20, 44], [999, 34]])}pt;line-height:1.04;letter-spacing:-.035em}.role{position:absolute;left:20mm;right:20mm;top:${pic ? 118 : 86}mm;font-family:'Instrument';font-size:10.4pt}
  .mid{position:absolute;left:36mm;right:36mm;top:${pic ? 143 : 122}mm}.lead{font-size:${fitSize(op.lead, [[90, 23], [140, 20], [999, 16.5]])}pt;line-height:1.24;letter-spacing:-.015em}.rest{margin-top:6mm;font-size:11.8pt;line-height:1.5}.ct{position:absolute;left:20mm;right:20mm;bottom:23mm;font-family:'Instrument';font-size:9.2pt}.ct a,.ct span{margin:0 2.6mm}
  ${two(".like .it")}.sec{margin-bottom:7.6mm}.sec>h2{font-weight:300;font-size:21pt;line-height:1.1;letter-spacing:-.025em;margin-bottom:3.4mm}h3{font-weight:600;font-size:12.4pt;line-height:1.28}.where,.soft{color:${p.soft}}.where{font-family:'Instrument';font-size:9.2pt}.job{margin-bottom:5.6mm}.ln{margin-bottom:.8mm}.it{margin-bottom:3.6mm}.it h3{font-size:11.4pt}
  .figs td{width:25%;padding:0 2.5mm;font-size:9.8pt;line-height:1.36}.figs b{display:block;font-weight:300;font-size:29pt;line-height:1.1;letter-spacing:-.03em;margin-bottom:1mm}.qq{font-weight:300;font-size:15.5pt;line-height:1.3;letter-spacing:-.012em}.qn{font-family:'Instrument';font-size:9.2pt;color:${p.soft};margin:1.5mm 0 5mm}.plan{margin-top:.6mm;font-weight:600}.rb{font-family:'Instrument';font-weight:500;font-size:9.6pt;margin:0 1.2mm 2mm}`;
  return shell(cv, css, `<section class="page1" data-sec="about"><div class="fr"></div>${pic ? `<img class="ph" src="${pic}" alt="">` : ""}<h1 class="nm">${name(cv)}</h1><p class="role">${t("role", cv.header && cv.header.targetRole)}</p><div class="mid"><p class="lead">${t("lead", o.edit ? op.lead : keepEnd(op.lead))}</p><p class="rest">${t("rest", op.rest)}${op.intent ? `<span class="nx">${t("intent", op.intent)}</span>` : ""}</p></div><div class="ct">${contactLinks(cv).join("")}</div></section>
  <main class="flow">${order(cv, ["experience", "match", "skills", "said", "gaps", "like", "results", "outside", "education", "reply"]).map((id) => sec(id, BODY[id](cv))).join("")}</main>`, { ...o, pad: "20mm 32mm" });
}
// ---------- 6. The Intent ----------
function tIntent(cv, p, o) {
  const op = opening(cv), pic = photoOf(cv), q = said(cv)[0], dark = p.on === "#FFFFFF", glow = dark ? "#BFD4F2" : p.on;
  const big = (x) => fitSize(x, [[70, 40], [110, 34], [160, 28], [230, 23], [999, 19]]);
  const css = `@page{size:A4;margin:21mm 20mm 19mm;background:#fff;@bottom-left{content:"${name(cv).replace(/"/g, "")}";font:8pt 'Instrument';color:${p.soft}}@bottom-right{content:counter(page);font:8pt 'Instrument';color:${p.soft}}}@page:first{margin:0;@bottom-left{content:none}@bottom-right{content:none}}
  body{font-family:'Instrument','DejaVu Sans',sans-serif;font-size:10pt;line-height:1.5;color:${p.ink}}
  .page1{height:296.8mm;position:relative;background:${p.field};color:${p.on}}.top{position:absolute;left:20mm;right:20mm;top:18mm;font-size:10.6pt}.top b{font-weight:600}.top .r{position:absolute;right:0;top:0;text-align:right}.top .r a,.top .r span{display:block}
  .who{position:absolute;left:20mm;right:22mm;top:56mm;font-size:${big(op.lead)}pt;line-height:1.1;letter-spacing:-.034em;font-weight:500}
  .mid{position:absolute;left:${pic ? 78 : 64}mm;right:22mm;top:${148}mm;font-size:11.4pt;line-height:1.55}.mid .nx{display:none}.ph{position:absolute;left:20mm;top:149mm;width:42mm;height:52mm;object-fit:cover;object-position:45% 24%}
  .will{position:absolute;left:20mm;right:22mm;bottom:22mm;font-size:${big(op.intent || (q && q.quote)) * 0.86}pt;line-height:1.14;letter-spacing:-.03em;font-weight:500;color:${glow}}.will small{display:block;font-size:9.6pt;letter-spacing:0;line-height:1.4;margin-top:4mm;font-weight:400}
  .sec{margin-bottom:8.4mm}.sec>h2{font-size:21pt;line-height:1.1;font-weight:500;letter-spacing:-.034em;margin-bottom:4.2mm}h3{font-size:11.4pt;font-weight:600;line-height:1.32;letter-spacing:-.006em}.where,.soft{color:${p.soft}}.where{font-size:9.2pt}
  ${["job", "it", "outside .ln", "education .ln"].map((x) => two("." + x, 8)).join("")}.job{margin-bottom:6mm}.ln{margin-bottom:1mm}.it{margin-bottom:4.2mm}
  .figs td{width:25%;padding-right:6mm;font-size:9.2pt;line-height:1.45}.figs b{display:block;font-weight:500;font-size:29pt;line-height:1.1;letter-spacing:-.04em;margin-bottom:1.5mm}.qq{font-size:15pt;line-height:1.34;letter-spacing:-.016em;font-weight:500}.qn{color:${p.soft};margin:1.5mm 0 5mm}.plan{margin-top:1mm;padding-left:4mm;border-left:.8mm solid ${dark ? "#BFD4F2" : p.field}}.rb{font-weight:500}`;
  return shell(cv, css, `<section class="page1" data-sec="about"><div class="top"><div><b>${name(cv)}</b></div><div>${t("role", cv.header && cv.header.targetRole)}</div><div class="r">${contactLinks(cv).join("")}</div></div><h1 class="who">${t("lead", o.edit ? op.lead : keepEnd(op.lead))}</h1>${pic ? `<img class="ph" src="${pic}" alt="">` : ""}<p class="mid">${t("rest", op.rest)}</p>${op.intent ? `<p class="will">${t("intent", o.edit ? op.intent : keepEnd(op.intent))}</p>` : q ? `<p class="will">\u201c${esc(q.quote)}\u201d<small>${esc([q.name, q.role].filter(Boolean).join(", "))}</small></p>` : ""}</section>
  <main class="flow">${order(cv, ["experience", "match", "skills", "gaps", "said", "like", "results", "outside", "education", "reply"]).map((id) => sec(id, BODY[id](cv, id === "said" ? (op.intent ? 0 : 1) : undefined))).join("")}</main>`, { ...o, pad: "21mm 20mm" });
}
const short = (s) => { const x = String(s || ""); return x.length > 44 ? x.slice(0, 42).replace(/(\s+(and|of|the|for|&))*\s+\S*$/i, "").replace(/\s+(and|of|the|for|&)$/i, "") + "..." : x; };

// ---------- 7. The Course ----------
// Every stop on the line, oldest first: their jobs with clear dates, and the
// turning points they gave us. Anything with no year goes before the first job,
// in the order they wrote it. Twelve at most, and their own moments go on first.
function stops(cv, now, max = 12) {
  const own = (cv.moments || []).map((m, i) => { const y = /\b((?:19|20)\d\d)\b/.exec(m.when || ""); return { at: y ? +y[1] : -100 + i, when: m.when, what: m.what, own: true }; });
  const jobs = (cv.allJobs || cv.experience || []).map((r, i) => ({ r, i, s: span(r.dates, now) })).filter((x) => x.s && (x.r.title || x.r.company))
    .sort((a, b) => b.s[0] - a.s[0]).slice(0, Math.max(3, max - own.length)).map(({ r, i, s }) => ({ at: s[0], when: String(Math.floor(s[0])), what: r.title || r.company, where: r.title ? r.company : "", job: i }));
  return [...own, ...jobs].sort((a, b) => a.at - b.at).slice(-max);
}
function tCourse(cv, p, o) {
  const op = opening(cv), pic = photoOf(cv), st = stops(cv, o.now), n = st.length, per = n > 8 ? 3 : n > 2 ? 2 : 1, rows = Math.max(1, Math.ceil(n / per));
  const q = said(cv)[0], next = op.intent, dark = p.on === "#FFFFFF", line = dark ? "#BFD4F2" : p.on;
  // The line runs along, round the bend and back, to the latest stop. From there
  // it's dotted: round once more and off the page, towards what's next.
  const L = 22, R = 188, top = 84, gap = Math.min(54, (228 - top) / Math.max(1, rows - 1)), r = 13, y = (i) => top + i * gap;
  const w = (R - L) / per, spot = (i) => { const row = Math.floor(i / per), k = i % per, col = row % 2 ? per - 1 - k : k; return { x: L + col * w, y: y(row) }; };
  const bend = (i, to) => (i % 2 ? `a ${r} ${r} 0 0 0 ${-r} ${r} V ${to - r}` : `a ${r} ${r} 0 0 1 ${r} ${r} V ${to - r}`) + (i % 2 ? ` a ${r} ${r} 0 0 0 ${r} ${r}` : ` a ${r} ${r} 0 0 1 ${-r} ${r}`);
  const last = n ? spot(n - 1) : { x: L, y: y(0) }, back = (rows - 1) % 2 === 1;
  let d = `M -4 ${y(0)} H ${rows > 1 ? R : last.x + 2}`;
  for (let i = 1; i < rows; i++) d += ` ${bend(i - 1, y(i))} H ${i === rows - 1 ? last.x + 2 : i % 2 ? L : R}`;
  const tail = back ? `M ${last.x + 2} ${last.y} H ${L} a ${r} ${r} 0 0 0 ${-r} ${r} V 300` : `M ${last.x + 2} ${last.y} H ${R} a ${r} ${r} 0 0 1 ${r} ${r} V 300`;
  const css = `@page{size:A4;margin:18mm 20mm 16mm;background:#fff;@bottom-left{content:"${name(cv).replace(/"/g, "")}";font:8pt 'Schibsted';color:${p.soft}}@bottom-right{content:counter(page);font:8pt 'Schibsted';color:${p.soft}}}@page:first{margin:0;@bottom-left{content:none}@bottom-right{content:none}}
  body{font-family:'Schibsted','DejaVu Sans',sans-serif;font-size:10pt;line-height:1.48;color:${p.ink}}
  .page1{height:296.8mm;position:relative;overflow:hidden;background:${p.field};color:${p.on}}.run{position:absolute;left:0;top:0;width:210mm;height:297mm}
  .ttl{position:absolute;left:22mm;top:17mm;right:${pic ? 62 : 22}mm;font-size:${fitSize((cv.header || {}).name, [[14, 46], [20, 38], [999, 30]])}pt;line-height:1;letter-spacing:-.04em;font-weight:500}.sub{position:absolute;left:22mm;top:36mm;width:120mm;font-size:11.6pt;line-height:1.45}.sub .role{font-weight:700}.ct{position:absolute;left:22mm;top:44mm;font-size:9.2pt}.ct a,.ct span{margin-right:5mm}.ph{position:absolute;right:22mm;top:17mm;width:34mm;height:43mm;object-fit:cover;object-position:45% 24%}
  .st{position:absolute;width:${(w - 7).toFixed(1)}mm}.st .y{display:block;font-size:9.4pt;line-height:1.3;margin-bottom:.6mm}.st b{display:block;font-size:${per === 3 ? 10.6 : 12}pt;line-height:1.24;letter-spacing:-.012em;font-weight:700}.st .w{display:block;font-size:9.2pt;line-height:1.35;margin-top:.4mm}
  .nxt{position:absolute;left:22mm;right:30mm;bottom:14mm;font-size:${fitSize(next || (cv.header || {}).targetRole, [[60, 21], [110, 17.5], [170, 14.5], [999, 12]])}pt;line-height:1.2;letter-spacing:-.022em;font-weight:500}.nxt small{display:block;font-size:9.4pt;letter-spacing:0;font-weight:400;margin-bottom:1mm}
  .sec{margin-bottom:7.4mm}.sec>h2{font-size:18pt;line-height:1.12;font-weight:500;letter-spacing:-.034em;margin-bottom:3.6mm}h3{font-size:11.2pt;font-weight:700;line-height:1.32;letter-spacing:-.01em}.where,.soft{color:${p.soft}}.where{font-size:9.2pt}
  .open{margin-bottom:9mm}.open .ld{font-size:${fitSize(op.lead, [[90, 23], [140, 19.5], [999, 16]])}pt;line-height:1.18;letter-spacing:-.03em;font-weight:500;margin-bottom:4mm}.open .rest{font-size:11pt;line-height:1.5;max-width:150mm}.open .nx{display:none}
  .job{position:relative;margin-bottom:4.8mm;padding-left:52mm}.job .where{position:absolute;left:0;top:.5mm;width:48mm}.job .where span{display:block}.job .gap{display:none}.job h3{margin-bottom:.6mm}.ln{margin-bottom:.9mm}.it{margin-bottom:4mm}${["match .it", "skills .it", "gaps .it", "like .it", "outside .ln", "education .ln"].map((x) => two("." + x, 7)).join("")}
  .figs td{width:25%;padding-right:6mm;font-size:9.2pt;line-height:1.45}.figs b{display:block;font-weight:500;font-size:28pt;line-height:1.1;letter-spacing:-.04em;margin-bottom:1.5mm}.qq{font-size:14pt;line-height:1.34;letter-spacing:-.014em;font-weight:500}.qn{color:${p.soft};margin:1.5mm 0 4mm}.plan{margin-top:1mm;padding-left:4mm;border-left:.8mm solid ${p.field}}.rb{font-weight:500}`;
  const idx = (s) => { const j = (cv.allJobs || cv.experience || [])[s.job] || {}, i = (cv.experience || []).findIndex((x) => x.title === j.title && x.company === j.company && x.dates === j.dates); return i < 0 ? (cv.experience || []).length - 1 : i; };
  const dots = st.map((s, i) => { const c = spot(i); return `<circle cx="${(c.x + 2).toFixed(1)}" cy="${c.y.toFixed(1)}" r="${s.own ? 3.1 : 2.4}" fill="${s.own ? line : p.field}" stroke="${line}" stroke-width="1.5"/>${s.own ? `<circle cx="${(c.x + 2).toFixed(1)}" cy="${c.y.toFixed(1)}" r="1.1" fill="${p.field}"/>` : ""}`; }).join("");
  const label = st.map((s, i) => { const c = spot(i), inner = `<span class="y">${esc(s.when)}</span><b>${s.own ? t("moment", s.what) : esc(s.what)}</b>${s.where ? `<span class="w">${esc(s.where)}</span>` : ""}`; return s.own ? `<div class="st" style="left:${c.x.toFixed(1)}mm;top:${(c.y + 5.4).toFixed(1)}mm">${inner}</div>` : `<a class="st" href="#job-${idx(s)}" style="left:${c.x.toFixed(1)}mm;top:${(c.y + 5.4).toFixed(1)}mm">${inner}</a>`; }).join("");
  return shell(cv, css, `<section class="page1" data-sec="course"><svg class="run" viewBox="0 0 210 297" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="${d}" fill="none" stroke="${line}" stroke-width="1.5"/><path d="${tail}" fill="none" stroke="${line}" stroke-width="1.5" stroke-dasharray="0.1 4" stroke-linecap="round"/>${dots}</svg>
  <h1 class="ttl">${name(cv)}</h1><div class="sub"><p>Curriculum vitae means the course of a life. This is mine so far.</p></div><p class="ct">${contactLinks(cv).join("")}</p>${pic ? `<img class="ph" src="${pic}" alt="">` : ""}${label}
  <p class="nxt"><small>${next ? "Where I'm heading" : "Next"}</small>${next ? t("intent", o.edit ? next : keepEnd(next)) : t("role", cv.header && cv.header.targetRole)}</p></section>
  <main class="flow"><section class="open" data-sec="about"><h2 class="ld">${t("lead", o.edit ? op.lead : keepEnd(op.lead))}</h2><p class="rest">${t("rest", op.rest)}</p></section>${order(cv, ["match", "experience", "gaps", "skills", "said", "like", "results", "outside", "education", "reply"]).map((id) => sec(id, BODY[id](cv))).join("")}</main>`, { ...o, pad: "18mm 20mm" });
}

const RENDERERS = { "s-course": tCourse, "s-opening": tOpening, "s-portrait": tPortrait, "s-timeline": tTimeline, "s-front-page": tFront, "s-menu": tMenu, "s-intent": tIntent };
// edit: true draws the on-screen version (lib/editView.js adds the controls).
const renderStandout = (cv, id, o = {}) => (RENDERERS[id] || tOpening)(cv || {}, palette(cv, id), o);

module.exports = { STANDOUT_TEMPLATES, PALETTES, ORDER, TITLES, palette, isStandout, renderStandout, figures, jobFor, opening, lines, edu, rowsOf, esc, mailto, contactLinks, firstName, said, span, chart, stops, autoHidden, photoOf, FONT_DIR };
