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
  { id: "s-verbs", name: "The Verbs", palette: "honey", description: "Your life sorted by what you do, not where you did it. I open things. I fix things. Made for changing direction or coming back to work." },
  { id: "s-exhibit", name: "The Exhibition", palette: "rose", description: "Five objects that tell your story, hung on a gallery wall with a label each. Works at 17 as well as at 57." },
  { id: "s-zine", name: "The Zine", palette: "stone", pages: 2, description: "One sheet of A4 you print at home and fold into a pocket-sized booklet. Hand it over, don't email it. Folding steps included." },
  { id: "s-opening", name: "The Opening", palette: "sky", description: "Page one is your opening line and nothing else to compete with it. For when your story is the hook." },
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
// On a cover there's room for one line, so it's the one that fits this job.
const line1 = (cv) => { const q = said(cv)[0]; return q && q.best ? { ...q, quote: q.best } : q; };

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
// Money and percentages in bold, so the results jump out on a skim.
const bold = (html) => html.replace(/£\s?\d[\d,.]*\s?(?:k|m|bn|million|billion)?\b|\b\d[\d,.]*\s?%/gi, (m) => { const end = /[.,]$/.test(m) ? m.slice(-1) : ""; return `<b class="n">${end ? m.slice(0, -1) : m}</b>${end}`; });
const tb = (k, text) => (text ? `<span data-k="${k}">${bold(esc(text))}</span>` : "");
const t = (k, text) => (text ? `<span data-k="${k}">${esc(text)}</span>` : "");
const ORDER = ["match", "experience", "like", "said", "gaps", "skills", "results", "outside", "education", "reply"];
const TITLES = { results: "Results", experience: "Experience", skills: "Skills", match: "How I match this job", gaps: "What I haven't done yet", like: "What you'd get from me", said: "What people say", outside: "Outside work", education: "Education", reply: "Let me know either way" };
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
const ul = (items) => { const x = items.filter(Boolean); return x.length ? `<ul>${x.map((h) => `<li>${h}</li>`).join("")}</ul>` : ""; };
const jobLines = (r) => ul(lines(r).map(([x, win]) => tb(win ? "achievement" : "responsibility", x)));
// Two columns a reader can run an eye down: what they asked for, then the answer.
const answers = (rows) => (rows.length ? `<table class="rq">${rows.map(([ask, ans]) => `<tr><td class="rq1">${ask}</td><td>${ans}</td></tr>`).join("")}</table>` : "");
const BODY = {
  results: (cv, n = 4) => { const f = figures(cv, n); return f.length > 1 ? `<table class="figs"><tr>${f.map((x) => `<td><a href="#job-${x.job}"><b>${esc(x.n)}</b>${t("figure", x.text)}</a></td>`).join("")}</tr></table>` : ""; },
  experience: (cv) => (cv.experience || []).map((r, i) => `<div class="job" id="job-${i}" ${r.folded ? "" : `data-role="${r.at == null ? i : r.at}"`}><table class="jh"><tr><td class="${String(r.title || "").length > 48 ? "long" : ""}"><h3>${t("title", r.title)}</h3></td><td class="${r.dates ? "dot" : ""}"></td><td class="dt">${t("dates", r.dates)}</td></tr></table>${r.company ? `<p class="co">${t("company", r.company)}</p>` : ""}${jobLines(r)}</div>`).join(""),
  skills: (cv) => ul((cv.skills || []).map((s) => `<b>${t("skill", s.skill)}${s.proof ? "." : ""}</b> ${tb("proof", s.proof)}`)),
  match: (cv) => answers(rowsOf(cv, "strong").map((m) => [proofLink(cv, m.proof, esc(m.requirement)), tb("match", m.proof)])),
  gaps: (cv) => answers(rowsOf(cv, "partial", "gap").map((m) => [esc(m.requirement), `${m.status === "partial" ? "Partly. " : "Not yet. "}${tb("match", m.proof)}${m.plan ? `<p class="plan"><b>My plan:</b> ${t("plan", m.plan)}</p>` : ""}`])),
  like: (cv) => (cv.words || []).map((w) => `<div class="it"><h3>${w.claim ? t("claim", w.claim) : esc(w.word)}</h3><p>${tb("why", w.why)}</p>${w.means ? `<p><b>For you:</b> ${t("means", w.means)}</p>` : ""}</div>`).join(""),
  said: (cv, skip = 0) => said(cv).slice(skip).map((q) => `<div class="qt"><p class="qq" data-k="quote" data-lock="1">“${esc(q.best || q.quote)}”</p>${q.more && q.more.length <= 320 ? `<p>“${esc(q.more)}”</p>` : ""}<p class="qn">${esc([q.name, q.role].filter(Boolean).join(", "))}</p></div>`).join(""),
  outside: (cv) => ul((cv.interests || []).map((x) => t("interest", x))),
  education: (cv) => ul((cv.education || []).map((e) => `${t("qualification", e.qualification)}${[e.institution, e.dates, e.grade].filter(Boolean).length ? `<span class="soft">${e.qualification ? ", " : ""}${esc([e.institution, e.dates, e.grade].filter(Boolean).join(", "))}</span>` : ""}`)),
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
${css}</style></head><body${edit ? ` data-hidden="${((cv.layout || {}).hidden || autoHidden(cv)).filter((x) => BODY[x] && BODY[x](cv)).join(" ")}"` : ""}>${body}${edit ? '<script src="/js/cv-edit.js?v=20261216-story"></script>' : ""}</body></html>`;

// ---------- the working pages ----------
// Page one can be as bold as it likes. The pages after it are for a busy person
// skimming, so every design shares the same rules (Neil, 16 Dec 2026: "easier
// to read and to scan"): dates down the right, one point to a bullet, figures
// in bold, the advert's asks down the left, and the two sections that answer
// the advert on their own block of colour.
const mix = (hex, k) => "#" + [1, 3, 5].map((i) => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * k).toString(16).padStart(2, "0")).join("");
const tint = (p) => (p.on === "#FFFFFF" ? "#EAF0F8" : mix(p.field, 0.42));
function inner(p, { size = 10.2, lead = 1.47, h = 17, hw = 600, ls = -0.02, label = 0, gap = 8, co = "", li = 1 } = {}) {
  return `.sec{margin-bottom:${gap}mm;position:relative${label ? `;padding-left:${label}mm` : ""}}.sec>h2{font-size:${h}pt;font-weight:${hw};line-height:1.15;letter-spacing:${ls}em;${label ? `position:absolute;left:0;top:0;width:${label - 7}mm` : "margin-bottom:3.2mm"}}
  .flow{font-size:${size}pt;line-height:${lead}}.sec h3{font-size:${size + 1}pt;font-weight:600;line-height:1.3;letter-spacing:-.005em}.soft,.co,.dt,.qn{color:${p.soft};${co}}
  .flow ul{margin:0;padding:0;list-style:none}.flow li{position:relative;padding-left:4.6mm;margin-bottom:${li}mm;break-inside:avoid}.flow li:before{content:"";position:absolute;left:0;top:${(size * lead * 0.5 * 0.3528 - 0.75).toFixed(2)}mm;width:1.5mm;height:1.5mm;border-radius:50%;background:${p.ink}}.n{font-weight:600}
  .job{margin-bottom:4.8mm}.job:last-child{margin-bottom:0}.jh td{vertical-align:baseline}.jh .dt{text-align:right;white-space:nowrap;padding-left:6mm;font-size:${size - 0.8}pt}.jh+ul{margin-top:1mm}.co{margin-bottom:1.2mm;font-size:${size - 0.4}pt}
  .match,.gaps{background:${tint(p)};padding-top:5mm;padding-bottom:3.4mm;padding-right:6mm;margin-left:-6mm;margin-right:-6mm;padding-left:${label ? label + 6 : 6}mm;margin-bottom:${gap - 1}mm;box-decoration-break:clone}${label ? ".match>h2,.gaps>h2{left:6mm;top:5mm}" : ""}
  .rq td{padding:0 0 2mm;line-height:${lead - 0.04}}.rq tr{break-inside:avoid}.rq .rq1{width:${label ? 37 : 34}%;padding-right:6mm;font-weight:600}.plan{margin-top:.5mm}.plan b,.it p b{font-weight:600}.it{margin-bottom:2.8mm;break-inside:avoid}
  .figs td{width:25%;padding-right:6mm;font-size:${size - 0.8}pt;line-height:1.42}.figs b{display:block;font-weight:${hw};font-size:26pt;line-height:1.1;letter-spacing:-.035em;margin-bottom:1mm}.qq{font-size:${size + 3}pt;line-height:1.36;letter-spacing:-.01em}.qn{margin:1mm 0 3.4mm;font-size:${size - 0.6}pt}.qt:last-child .qn{margin-bottom:0}.rb{font-weight:500;font-size:${size - 0.4}pt}`;
}

// ---------- 1. The Opening ----------
function tOpening(cv, p, o) {
  const op = opening(cv), pic = photoOf(cv), big = fitSize(op.lead, [[55, 64], [85, 55], [120, 47], [165, 39], [230, 32], [999, 26]]);
  const css = `@page{size:A4;margin:18mm 20mm 17mm;background:#fff;@bottom-left{content:"${name(cv).replace(/"/g, "")}";font:8pt 'Schibsted';color:${p.soft}}@bottom-right{content:counter(page);font:8pt 'Schibsted';color:${p.soft}}}@page:first{margin:0;@bottom-left{content:none}@bottom-right{content:none}}
  body{font-family:'Schibsted','DejaVu Sans',sans-serif;font-size:10pt;line-height:1.52;color:${p.ink}}
  .page1{height:296.8mm;background:${p.field};color:${p.on};position:relative}.top{position:absolute;left:20mm;right:20mm;top:18mm;font-size:11pt;font-weight:500}.top .r{position:absolute;right:0;top:0;text-align:right;font-weight:400}.top .r a,.top .r span{display:block}
  .big{position:absolute;left:20mm;right:18mm;top:60mm;font-size:${big}pt;line-height:1.07;letter-spacing:-.034em;font-weight:500}
  .foot{position:absolute;left:20mm;right:20mm;bottom:20mm}.foot .rest{font-size:12pt;line-height:1.54;max-width:${pic ? 104 : 122}mm}.pic{position:absolute;right:0;bottom:0;width:48mm;height:60mm;object-fit:cover;object-position:50% 20%}
  ${inner(p, { label: 46, h: 12.4, hw: 700, ls: -0.01 })}`;
  const c = contactLinks(cv), list = order(cv);
  return shell(cv, css, `<section class="page1" data-sec="about"><div class="top"><div>${name(cv)}</div><div>${t("role", cv.header && cv.header.targetRole)}</div><div class="r">${c.join("")}</div></div><h1 class="big">${t("lead", o.edit ? op.lead : keepEnd(op.lead))}</h1><div class="foot"><p class="rest">${t("rest", op.rest)}${op.intent ? `<span class="nx">${t("intent", op.intent)}</span>` : ""}</p>${pic ? `<img class="pic" src="${pic}" alt="">` : ""}</div></section>
  <main class="flow">${list.map((id) => sec(id, BODY[id](cv))).join("")}</main>`, { ...o, pad: "18mm 20mm" });
}

// ---------- 2. The Portrait ----------
function tPortrait(cv, p, o) {
  const op = opening(cv), pic = photoOf(cv), q = line1(cv), words = String((cv.header && cv.header.name) || "").split(/\s+/), panel = pic || q;
  const longest = Math.max(4, ...words.map((w) => w.length)), nm = Math.min(panel ? 47 : 100, Math.round((panel ? 320 : 900) / longest));
  const css = `@page{size:A4;margin:18mm 24mm 17mm;background:#fff;@bottom-right{content:counter(page);font:9pt 'Newsreader';color:${p.soft}}}@page:first{margin:0;@bottom-right{content:none}}
  body{font-family:'Newsreader','DejaVu Serif',serif;font-size:10.5pt;line-height:1.42;color:${p.ink}}
  .page1{height:296.8mm;position:relative}.side{position:absolute;right:0;top:0;width:124mm;height:174mm;background:${p.field};color:${p.on}}.side img{width:124mm;height:174mm;object-fit:cover;object-position:36% 30%;display:block}
  .sq{position:absolute;left:14mm;right:14mm;top:22mm;font-size:${q ? fitSize(q.quote, [[90, 35], [150, 29], [230, 23], [999, 17]]) : 20}pt;line-height:1.2;letter-spacing:-.02em;font-weight:300}.sn{position:absolute;left:14mm;right:14mm;bottom:14mm;font-family:'Instrument';font-size:9.6pt;line-height:1.5}
  .nm{position:absolute;left:18mm;top:${panel ? 20 : 40}mm;font-weight:300;font-size:${nm}pt;line-height:.98;letter-spacing:-.04em}.meta{position:absolute;left:18mm;${panel ? "top:" + (174 - 33) + "mm" : "bottom:120mm"};font-family:'Instrument';font-size:9.4pt;line-height:1.62;color:${p.soft}}.meta a,.meta span{display:block}.role{color:${p.ink};font-weight:500;margin-bottom:1.5mm;max-width:48mm}
  .lead{position:absolute;left:18mm;top:190mm;width:174mm;font-size:${fitSize(op.lead, [[80, 31], [130, 27], [190, 22], [999, 18]])}pt;line-height:1.16;letter-spacing:-.024em;font-weight:300}.rest{position:absolute;left:68mm;bottom:20mm;width:118mm;font-size:12pt;line-height:1.5}
  ${inner(p, { size: 10.8, lead: 1.42, h: 19, hw: 400, co: "font-family:'Instrument';" })}`;
  const side = pic ? `<div class="side"><img src="${pic}" alt=""></div>` : q ? `<div class="side"><p class="sq">“${esc(q.quote)}”</p><p class="sn">${esc(q.name)}<br>${esc(q.role)}</p></div>` : "";
  const list = order(cv);
  return shell(cv, css, `<section class="page1" data-sec="about">${side}<h1 class="nm">${words.map(esc).join("<br>")}</h1><div class="meta"><p class="role">${t("role", cv.header && cv.header.targetRole)}</p>${contactLinks(cv).join("")}</div><p class="lead">${t("lead", o.edit ? op.lead : keepEnd(op.lead))}</p><p class="rest">${t("rest", op.rest)}${op.intent ? `<span class="nx">${t("intent", op.intent)}</span>` : ""}</p></section>
  <main class="flow">${list.map((id) => sec(id, BODY[id](cv, id === "said" ? (pic || (said(cv)[0] || {}).more ? 0 : 1) : undefined))).join("")}</main>`, { ...o, pad: "18mm 24mm" });
}

// ---------- 3. The Timeline ----------
function tTimeline(cv, p, o) {
  const op = opening(cv), pic = photoOf(cv), ch = chart(cv, o.now), row = ch ? Math.min(15, 118 / ch.jobs.length) : 0;
  const label = (j) => { const right = j.x + j.w, inBar = false, room = 100 - right; return room > 46 ? `left:${right + 1.8}%` : `right:${100 - j.x + 1.8}%;text-align:right`; };
  const idx = (j) => { const i = (cv.experience || []).findIndex((r) => r.title === j.title && r.company === j.company && r.dates === j.dates); return i < 0 ? (cv.experience || []).length - 1 : i; };
  const css = `@page{size:A4;margin:18mm 20mm 17mm;background:#fff;@bottom-right{content:counter(page);font:8pt 'Instrument';color:${p.soft}}}@page:first{margin:0;@bottom-right{content:none}}
  body{font-family:'Instrument','DejaVu Sans',sans-serif;font-size:10pt;line-height:1.52;color:${p.ink}}
  .page1{height:296.8mm;position:relative;padding:20mm 20mm 0}.nm{font-size:40pt;line-height:1.02;letter-spacing:-.04em;font-weight:600}.role{font-size:12pt;margin-top:2.5mm;font-weight:500}.ct{font-size:9.2pt;color:${p.soft};margin-top:2mm}.ct a,.ct span{margin-right:5mm}
  .ph{position:absolute;right:20mm;top:20mm;width:34mm;height:34mm;border-radius:50%;object-fit:cover;object-position:50% 25%}
  .lead{font-size:${fitSize(op.lead, [[90, 21], [140, 18.5], [999, 15.5]]) * (ch ? 1 : 1.7)}pt;line-height:1.28;letter-spacing:-.018em;font-weight:500;margin-top:15mm;max-width:${pic ? 150 : 162}mm}.rest{font-size:10.8pt;line-height:1.54;margin-top:4mm;max-width:140mm}
  .tl{position:absolute;left:0;right:0;bottom:0;background:${p.field};color:${p.on};padding:13mm 20mm 11mm}.plot{position:relative;height:${ch ? (row * ch.jobs.length).toFixed(1) : 0}mm}.tick{position:absolute;top:0;bottom:-7mm;border-left:.2mm solid ${p.on};opacity:.22}.yr{position:absolute;bottom:-8mm;font-size:8.6pt;padding-left:1.4mm}.row{position:absolute;left:0;right:0;height:${row.toFixed(1)}mm}.barr{position:absolute;top:${(row * 0.2).toFixed(1)}mm;height:${(row * 0.6).toFixed(1)}mm;background:${p.on};border-radius:.6mm}.lb{position:absolute;top:${(row / 2 - 4.1).toFixed(1)}mm;font-size:8.8pt;line-height:1.33;white-space:nowrap}.lb b{font-weight:600;display:block}.sp{height:8mm}
  ${inner(p, { h: 16 })}`;
  const plot = ch ? `<div class="tl"><div class="plot">${ch.ticks.map((k) => `<div class="tick" style="left:${k.x.toFixed(2)}%"></div><div class="yr" style="left:${k.x.toFixed(2)}%">${k.y}</div>`).join("")}${ch.jobs.map((j, i) => `<a class="row" href="#job-${idx(j)}" style="top:${(row * i).toFixed(2)}mm"><span class="barr" style="left:${j.x.toFixed(2)}%;width:${j.w.toFixed(2)}%"></span><span class="lb" style="${label(j)}"><b>${esc(short(j.title))}</b>${esc(short(j.company))}</span></a>`).join("")}</div><div class="sp"></div></div>` : "";
  return shell(cv, css, `<section class="page1" data-sec="about"${ch ? "" : ' style="background:' + p.field + ";color:" + p.on + '"'}>${pic ? `<img class="ph" src="${pic}" alt="">` : ""}<h1 class="nm">${name(cv)}</h1><p class="role">${t("role", cv.header && cv.header.targetRole)}</p><p class="ct">${contactLinks(cv).join("")}</p><p class="lead">${t("lead", o.edit ? op.lead : keepEnd(op.lead))}</p><p class="rest">${t("rest", op.rest)}${op.intent ? `<span class="nx">${t("intent", op.intent)}</span>` : ""}</p>${plot}</section>
  <main class="flow">${order(cv).map((id) => sec(id, BODY[id](cv))).join("")}</main>`, { ...o, pad: "18mm 20mm" });
}
// ---------- 4. The Front Page ----------
function tFront(cv, p, o) {
  const op = opening(cv), pic = photoOf(cv), q = line1(cv), L = op.lead.length;
  const css = `@page{size:A4;margin:18mm 20mm 17mm;background:#fff;@bottom-center{content:"${name(cv).replace(/"/g, "")}, page " counter(page);font:9pt 'Newsreader';color:${p.soft}}}@page:first{margin:0;@bottom-center{content:none}}
  body{font-family:'Newsreader','DejaVu Serif',serif;font-size:10.8pt;line-height:1.47;color:${p.ink}}
  .page1{height:296.8mm;position:relative;padding:15mm 18mm 0}.mast{text-align:center;font-weight:600;font-size:35pt;line-height:1.1;letter-spacing:-.03em}.date{text-align:center;font-family:'Instrument';font-size:9.2pt;margin-top:2.5mm;padding-bottom:4.5mm;border-bottom:.5mm solid ${p.ink}}.date a,.date span{margin:0 2.6mm}
  .head{font-weight:600;font-size:${fitSize(op.lead, [[60, 56], [90, 47], [130, 39], [180, 32], [999, 26]])}pt;line-height:1.03;letter-spacing:-.036em;margin:11mm 0 9mm}
  .cols{position:relative}.ph{width:${pic ? 108 : 0}mm;height:146mm;object-fit:cover;object-position:40% 25%;display:block}.story{position:${pic ? "absolute;left:116mm;top:0;width:58mm" : "relative;width:150mm"};font-size:${pic ? 12.4 : 16}pt;line-height:${pic ? 1.5 : 1.42}}.pull{${pic ? "" : "margin-top:13mm;padding:10mm 12mm;background:" + p.field + ";color:" + p.on + ";"}font-weight:300;font-size:${q ? fitSize(q.quote, [[110, 27], [170, 23], [999, 18]]) : 20}pt;line-height:1.2;letter-spacing:-.02em}.pull small{display:block;font-family:'Instrument';font-size:9.2pt;letter-spacing:0;margin-top:4mm;line-height:1.4}
  ${inner(p, { size: 10.8, lead: 1.42, h: 18, co: "font-family:'Instrument';" })}`;
  const c = [cv.header && cv.header.targetRole ? t("role", cv.header.targetRole) : "", ...contactLinks(cv)].filter(Boolean);
  return shell(cv, css, `<section class="page1" data-sec="about"><div class="mast">${name(cv)}</div><div class="date">${c.join("")}</div><h1 class="head">${t("lead", o.edit ? op.lead : keepEnd(op.lead))}</h1><div class="cols">${pic ? `<img class="ph" src="${pic}" alt="">` : ""}<p class="story">${t("rest", op.rest)}${op.intent ? `<span class="nx">${t("intent", op.intent)}</span>` : ""}</p>${!pic && q ? `<p class="pull">\u201c${esc(q.quote)}\u201d<small>${esc([q.name, q.role].filter(Boolean).join(", "))}</small></p>` : ""}</div></section>
  <main class="flow">${order(cv).map((id) => sec(id, BODY[id](cv, id === "said" ? (pic || (said(cv)[0] || {}).more ? 0 : 1) : undefined))).join("")}</main>`, { ...o, pad: "18mm 20mm" });
}

// ---------- 5. The Menu ----------
function tMenu(cv, p, o) {
  const op = opening(cv), pic = photoOf(cv);
  const css = `@page{size:A4;margin:18mm 28mm 17mm;background:#fff;@bottom-center{content:counter(page);font:9.4pt 'Newsreader';color:${p.soft}}}@page:first{margin:0;@bottom-center{content:none}}
  body{font-family:'Newsreader','DejaVu Serif',serif;font-size:10.6pt;line-height:1.42;color:${p.ink}}
  .page1{text-align:center;height:296.8mm;position:relative;background:${p.field};color:${p.on}}.fr{position:absolute;left:11mm;right:11mm;top:11mm;bottom:11mm;border:.3mm solid ${p.on}}.ph{position:absolute;left:50%;margin-left:-19mm;top:34mm;width:38mm;height:48mm;object-fit:cover;object-position:40% 22%;border-radius:19mm}
  .nm{position:absolute;left:20mm;right:20mm;top:${pic ? 94 : 62}mm;font-weight:300;font-size:${fitSize((cv.header || {}).name, [[14, 54], [20, 44], [999, 34]])}pt;line-height:1.04;letter-spacing:-.035em}.role{position:absolute;left:20mm;right:20mm;top:${pic ? 118 : 86}mm;font-family:'Instrument';font-size:10.4pt}
  .mid{position:absolute;left:36mm;right:36mm;top:${pic ? 143 : 122}mm}.lead{font-size:${fitSize(op.lead, [[90, 23], [140, 20], [999, 16.5]])}pt;line-height:1.24;letter-spacing:-.015em}.rest{margin-top:6mm;font-size:11.8pt;line-height:1.5}.ct{position:absolute;left:20mm;right:20mm;bottom:23mm;font-family:'Instrument';font-size:9.2pt}.ct a,.ct span{margin:0 2.6mm}
  ${inner(p, { size: 10.8, lead: 1.42, h: 21, hw: 300, ls: -0.025, co: "font-family:'Instrument';" })}.sec>h2{text-align:center}.jh td{white-space:nowrap}.jh .long{white-space:normal}.jh .dot{width:99%;border-bottom:.4mm dotted ${p.soft}}.jh h3{padding-right:2mm}.jh .dt{padding-left:2mm}.replies,.said{text-align:center}.flow{text-align:left}`;
  return shell(cv, css, `<section class="page1" data-sec="about"><div class="fr"></div>${pic ? `<img class="ph" src="${pic}" alt="">` : ""}<h1 class="nm">${name(cv)}</h1><p class="role">${t("role", cv.header && cv.header.targetRole)}</p><div class="mid"><p class="lead">${t("lead", o.edit ? op.lead : keepEnd(op.lead))}</p><p class="rest">${t("rest", op.rest)}${op.intent ? `<span class="nx">${t("intent", op.intent)}</span>` : ""}</p></div><div class="ct">${contactLinks(cv).join("")}</div></section>
  <main class="flow">${order(cv).map((id) => sec(id, BODY[id](cv))).join("")}</main>`, { ...o, pad: "18mm 28mm" });
}
// ---------- 6. The Intent ----------
function tIntent(cv, p, o) {
  const op = opening(cv), pic = photoOf(cv), q = line1(cv), dark = p.on === "#FFFFFF", glow = dark ? "#BFD4F2" : p.on;
  const big = (x) => fitSize(x, [[70, 40], [110, 34], [160, 28], [230, 23], [999, 19]]);
  const css = `@page{size:A4;margin:18mm 20mm 17mm;background:#fff;@bottom-left{content:"${name(cv).replace(/"/g, "")}";font:8pt 'Instrument';color:${p.soft}}@bottom-right{content:counter(page);font:8pt 'Instrument';color:${p.soft}}}@page:first{margin:0;@bottom-left{content:none}@bottom-right{content:none}}
  body{font-family:'Instrument','DejaVu Sans',sans-serif;font-size:10pt;line-height:1.5;color:${p.ink}}
  .page1{height:296.8mm;position:relative;background:${p.field};color:${p.on}}.top{position:absolute;left:20mm;right:20mm;top:18mm;font-size:10.6pt}.top b{font-weight:600}.top .r{position:absolute;right:0;top:0;text-align:right}.top .r a,.top .r span{display:block}
  .who{position:absolute;left:20mm;right:22mm;top:56mm;font-size:${big(op.lead)}pt;line-height:1.1;letter-spacing:-.034em;font-weight:500}
  .mid{position:absolute;left:${pic ? 78 : 64}mm;right:22mm;top:${148}mm;font-size:11.4pt;line-height:1.55}.mid .nx{display:none}.ph{position:absolute;left:20mm;top:149mm;width:42mm;height:52mm;object-fit:cover;object-position:45% 24%}
  .will{position:absolute;left:20mm;right:22mm;bottom:22mm;font-size:${big(op.intent || (q && q.quote)) * 0.86}pt;line-height:1.14;letter-spacing:-.03em;font-weight:500;color:${glow}}.will small{display:block;font-size:9.6pt;letter-spacing:0;line-height:1.4;margin-top:4mm;font-weight:400}
  ${inner(p, { h: 19, hw: 500, ls: -0.034 })}`;
  return shell(cv, css, `<section class="page1" data-sec="about"><div class="top"><div><b>${name(cv)}</b></div><div>${t("role", cv.header && cv.header.targetRole)}</div><div class="r">${contactLinks(cv).join("")}</div></div><h1 class="who">${t("lead", o.edit ? op.lead : keepEnd(op.lead))}</h1>${pic ? `<img class="ph" src="${pic}" alt="">` : ""}<p class="mid">${t("rest", op.rest)}</p>${op.intent ? `<p class="will">${t("intent", o.edit ? op.intent : keepEnd(op.intent))}</p>` : q ? `<p class="will">\u201c${esc(q.quote)}\u201d<small>${esc([q.name, q.role].filter(Boolean).join(", "))}</small></p>` : ""}</section>
  <main class="flow">${order(cv).map((id) => sec(id, BODY[id](cv, id === "said" ? (op.intent ? 0 : 1) : undefined))).join("")}</main>`, { ...o, pad: "18mm 20mm" });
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
  const q = line1(cv), next = op.intent, dark = p.on === "#FFFFFF", line = dark ? "#BFD4F2" : p.on;
  // The line runs along, round the bend and back, to the latest stop. From there
  // it's dotted: round once more and off the page, towards what's next.
  const L = 22, R = 188, top = 84, gap = Math.min(54, (228 - top) / Math.max(1, rows - 1)), r = 13, y = (i) => top + i * gap;
  const w = (R - L) / per, spot = (i) => { const row = Math.floor(i / per), k = i % per, col = row % 2 ? per - 1 - k : k; return { x: L + col * w, y: y(row) }; };
  const bend = (i, to) => (i % 2 ? `a ${r} ${r} 0 0 0 ${-r} ${r} V ${to - r}` : `a ${r} ${r} 0 0 1 ${r} ${r} V ${to - r}`) + (i % 2 ? ` a ${r} ${r} 0 0 0 ${r} ${r}` : ` a ${r} ${r} 0 0 1 ${-r} ${r}`);
  const last = n ? spot(n - 1) : { x: L, y: y(0) }, back = (rows - 1) % 2 === 1;
  let d = `M -4 ${y(0)} H ${rows > 1 ? R : last.x + 2}`;
  for (let i = 1; i < rows; i++) d += ` ${bend(i - 1, y(i))} H ${i === rows - 1 ? last.x + 2 : i % 2 ? L : R}`;
  const tail = back ? `M ${last.x + 2} ${last.y} H ${L} a ${r} ${r} 0 0 0 ${-r} ${r} V 300` : `M ${last.x + 2} ${last.y} H ${R} a ${r} ${r} 0 0 1 ${r} ${r} V 300`;
  const css = `@page{size:A4;margin:18mm 20mm 17mm;background:#fff;@bottom-left{content:"${name(cv).replace(/"/g, "")}";font:8pt 'Schibsted';color:${p.soft}}@bottom-right{content:counter(page);font:8pt 'Schibsted';color:${p.soft}}}@page:first{margin:0;@bottom-left{content:none}@bottom-right{content:none}}
  body{font-family:'Schibsted','DejaVu Sans',sans-serif;font-size:10pt;line-height:1.48;color:${p.ink}}
  .page1{height:296.8mm;position:relative;overflow:hidden;background:${p.field};color:${p.on}}.run{position:absolute;left:0;top:0;width:210mm;height:297mm}
  .ttl{position:absolute;left:22mm;top:17mm;right:${pic ? 62 : 22}mm;font-size:${fitSize((cv.header || {}).name, [[14, 46], [20, 38], [999, 30]])}pt;line-height:1;letter-spacing:-.04em;font-weight:500}.sub{position:absolute;left:22mm;top:36mm;width:120mm;font-size:11.6pt;line-height:1.45}.sub .role{font-weight:700}.ct{position:absolute;left:22mm;top:44mm;font-size:9.2pt}.ct a,.ct span{margin-right:5mm}.ph{position:absolute;right:22mm;top:17mm;width:34mm;height:43mm;object-fit:cover;object-position:45% 24%}
  .st{position:absolute;width:${(w - 7).toFixed(1)}mm}.st .y{display:block;font-size:9.4pt;line-height:1.3;margin-bottom:.6mm}.st b{display:block;font-size:${per === 3 ? 10.6 : 12}pt;line-height:1.24;letter-spacing:-.012em;font-weight:700}.st .w{display:block;font-size:9.2pt;line-height:1.35;margin-top:.4mm}
  .nxt{position:absolute;left:22mm;right:30mm;bottom:14mm;font-size:${fitSize(next || (cv.header || {}).targetRole, [[60, 21], [110, 17.5], [170, 14.5], [999, 12]])}pt;line-height:1.2;letter-spacing:-.022em;font-weight:500}.nxt small{display:block;font-size:9.4pt;letter-spacing:0;font-weight:400;margin-bottom:1mm}
  ${inner(p, { h: 16, hw: 700, size: 10 })}.open{margin-bottom:8mm}.open .ld{font-size:${fitSize(op.lead, [[90, 22], [140, 19], [999, 16]])}pt;line-height:1.18;letter-spacing:-.03em;font-weight:500;margin-bottom:3.4mm}.open .rest{font-size:10.8pt;line-height:1.5;max-width:156mm}.open .nx{display:none}`;
  const idx = (s) => { const j = (cv.allJobs || cv.experience || [])[s.job] || {}, i = (cv.experience || []).findIndex((x) => x.title === j.title && x.company === j.company && x.dates === j.dates); return i < 0 ? (cv.experience || []).length - 1 : i; };
  const dots = st.map((s, i) => { const c = spot(i); return `<circle cx="${(c.x + 2).toFixed(1)}" cy="${c.y.toFixed(1)}" r="${s.own ? 3.1 : 2.4}" fill="${s.own ? line : p.field}" stroke="${line}" stroke-width="1.5"/>${s.own ? `<circle cx="${(c.x + 2).toFixed(1)}" cy="${c.y.toFixed(1)}" r="1.1" fill="${p.field}"/>` : ""}`; }).join("");
  const label = st.map((s, i) => { const c = spot(i), inner = `<span class="y">${esc(s.when)}</span><b>${s.own ? t("moment", s.what) : esc(s.what)}</b>${s.where ? `<span class="w">${esc(s.where)}</span>` : ""}`; return s.own ? `<div class="st" style="left:${c.x.toFixed(1)}mm;top:${(c.y + 5.4).toFixed(1)}mm">${inner}</div>` : `<a class="st" href="#job-${idx(s)}" style="left:${c.x.toFixed(1)}mm;top:${(c.y + 5.4).toFixed(1)}mm">${inner}</a>`; }).join("");
  return shell(cv, css, `<section class="page1" data-sec="course"><svg class="run" viewBox="0 0 210 297" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="${d}" fill="none" stroke="${line}" stroke-width="1.5"/><path d="${tail}" fill="none" stroke="${line}" stroke-width="1.5" stroke-dasharray="0.1 4" stroke-linecap="round"/>${dots}</svg>
  <h1 class="ttl">${name(cv)}</h1><div class="sub"><p>Curriculum vitae means the course of a life. This is mine so far.</p></div><p class="ct">${contactLinks(cv).join("")}</p>${pic ? `<img class="ph" src="${pic}" alt="">` : ""}${label}
  <p class="nxt"><small>${next ? "Where I'm heading" : "Next"}</small>${next ? t("intent", o.edit ? next : keepEnd(next)) : t("role", cv.header && cv.header.targetRole)}</p></section>
  <main class="flow"><section class="open" data-sec="about"><h2 class="ld">${t("lead", o.edit ? op.lead : keepEnd(op.lead))}</h2><p class="rest">${t("rest", op.rest)}</p></section>${order(cv).map((id) => sec(id, BODY[id](cv))).join("")}</main>`, { ...o, pad: "18mm 20mm" });
}

const OPEN = (op) => `.open{margin-bottom:8mm}.open .ld{font-size:${fitSize(op.lead, [[90, 22], [140, 19], [999, 16]])}pt;line-height:1.18;letter-spacing:-.03em;font-weight:500;margin-bottom:3.4mm}.open .rest{font-size:10.8pt;line-height:1.5;max-width:156mm}`;
const openSec = (op, o, skipIntent) => `<section class="open" data-sec="about"><h2 class="ld">${t("lead", o.edit ? op.lead : keepEnd(op.lead))}</h2><p class="rest">${t("rest", op.rest)}${op.intent && !skipIntent ? `<span class="nx">${t("intent", op.intent)}</span>` : ""}</p></section>`;
const footer = (cv, p, f) => `@page{size:A4;margin:18mm 20mm 17mm;background:#fff;@bottom-left{content:"${name(cv).replace(/"/g, "")}";font:8pt '${f}';color:${p.soft}}@bottom-right{content:counter(page);font:8pt '${f}';color:${p.soft}}}@page:first{margin:0;@bottom-left{content:none}@bottom-right{content:none}}`;

// ---------- 8. The Verbs ----------
// What they do, not where they did it. Each verb has to be earned by one of
// their own lines, word for word, and a line is only ever used once.
const VERBS = [
  ["I open things.", /\bopen(?:ed|ing|ings)\b/i], ["I launch things.", /\blaunch/i], ["I fix things.", /\b(?:rebuil\w+|redesign\w*|redevelop\w*|fix\w*|turned around|efficien\w+|cut|reduced|saved?|solved|repair\w*)\b/i],
  ["I teach.", /\b(?:taught|teach\w*|train(?:ed|ing)|coach\w*|mentor\w*|lectur\w*)\b/i], ["I win.", /\b(?:won|new business|named|award(?:ed)?\b(?! programme)|newcomer)\b/i], ["I grow things.", /\b(?:grew|grown|increas\w+|doubled|growth)\b/i],
  ["I build things.", /\b(?:built|created|set up|founded|started)\b/i], ["I look after people.", /\b(?:cared?|caring|carer|support(?:ed|ing)?|looked after|patients?|residents?)\b/i], ["I sell.", /\b(?:sold|sales|selling)\b/i],
  ["I organise.", /\b(?:organis\w+|planned|schedul\w+|events?|conferences?)\b/i], ["I make things.", /\b(?:made|cook\w*|bake\w*|design\w*|wrote|written|produced)\b/i], ["I lead.", /\b(?:led|lead|managed a team|team of)\b/i], ["I run things.", /\b(?:ran|run|managed|manage|responsible)\b/i],
];
function verbs(cv, max = 5) {
  const all = [];
  (cv.allLines || (cv.experience || []).flatMap((r, i) => (r.folded ? [] : lines(r).map(([x, win]) => ({ x, win, where: r.company || r.title, i }))))).forEach((l) => all.push(l));
  const score = (l) => (/[£%]/.test(l.x) ? 3 : /\d/.test(l.x) ? 2 : 0) + (l.win ? 1 : 0), used = new Set(), out = [];
  for (const [say, rx] of VERBS) {
    const best = all.filter((l) => !used.has(l.x) && rx.test(l.x)).sort((a, b) => score(b) - score(a))[0];
    if (best && out.length < max) { used.add(best.x); out.push({ say, ...best }); }
  }
  return out;
}
function tVerbs(cv, p, o) {
  const op = opening(cv), pic = photoOf(cv), v = verbs(cv), n = v.length || 1, big = Math.min(43, Math.max(30, 210 / n));
  const css = `${footer(cv, p, "Schibsted")}
  body{font-family:'Schibsted','DejaVu Sans',sans-serif;color:${p.ink}}.page1{height:296.8mm;position:relative;background:${p.field};color:${p.on};font-size:10.6pt;line-height:1.45}.top{position:absolute;left:20mm;right:20mm;top:18mm;font-weight:500}.top .r{position:absolute;right:${pic ? 34 : 0}mm;top:0;text-align:right;font-weight:400}.top .r a,.top .r span{display:block}.ph{position:absolute;right:20mm;top:18mm;width:27mm;height:34mm;object-fit:cover;object-position:45% 24%}
  .vs{position:absolute;left:20mm;right:20mm;top:64mm}.v{display:block;margin-bottom:${Math.min(13, 62 / n).toFixed(1)}mm}.v b{display:block;font-weight:700;font-size:${big.toFixed(0)}pt;line-height:1.04;letter-spacing:-.045em;margin-bottom:1.6mm}.v p{font-size:11.4pt;line-height:1.42;max-width:136mm}.v small{font-size:9.6pt;opacity:.78}
  .go{position:absolute;left:20mm;right:20mm;bottom:17mm;font-size:${fitSize(op.intent, [[90, 14], [160, 12.4], [999, 11]])}pt;line-height:1.35;font-weight:700}
  ${inner(p, { h: 16, hw: 700, size: 10 })}${OPEN(op)}`;
  return shell(cv, css, `<section class="page1" data-sec="verbs"><div class="top"><div>${name(cv)}</div><div>${t("role", cv.header && cv.header.targetRole)}</div><div class="r">${contactLinks(cv).join("")}</div></div>${pic ? `<img class="ph" src="${pic}" alt="">` : ""}<div class="vs">${v.map((x) => `<div class="v"><b>${x.say}</b><p>${t("figure", x.x)} <small>${esc(x.where)}</small></p></div>`).join("")}</div>${op.intent ? `<p class="go">${t("intent", op.intent)}</p>` : ""}</section>
  <main class="flow">${openSec(op, o, true)}${order(cv).map((id) => sec(id, BODY[id](cv))).join("")}</main>`, { ...o, pad: "18mm 20mm" });
}

// ---------- 9. The Exhibition ----------
// Five objects, each drawn from the plainest shapes. If we haven't drawn theirs,
// the name of it is the picture. a = ink, b = the colour, c = white.
const ART = [
  [/\bbag|satchel|rucksack|paper ?round/i, (a, b, c) => `<path d="M30 30 C36 4 64 4 70 30" fill="none" stroke="${a}" stroke-width="4"/><path d="M18 28 H82 L88 78 H12 Z" fill="${a}"/><rect x="34" y="20" width="32" height="26" fill="${c}"/><path d="M39 28 H61 M39 34 H61 M39 40 H53" stroke="${a}" stroke-width="2.4"/><rect x="14" y="46" width="72" height="5" fill="${b}"/>`],
  [/\bsink|pans?\b|washing|dish/i, (a, b, c) => `<path d="M50 30 V12 Q50 5 58 5 H64 Q71 5 71 12 V17" fill="none" stroke="${a}" stroke-width="6"/><rect x="8" y="46" width="84" height="32" rx="4" fill="${a}"/><circle cx="26" cy="42" r="11" fill="${c}"/><circle cx="44" cy="36" r="14" fill="${c}"/><circle cx="63" cy="42" r="11" fill="${c}"/><circle cx="77" cy="44" r="7" fill="${c}"/><circle cx="44" cy="35" r="7" fill="${b}"/><rect x="8" y="46" width="84" height="12" fill="${a}"/>`],
  [/\bplate|breakfast|lunch|dinner|menu|meal|egg/i, (a, b, c) => `<circle cx="50" cy="42" r="35" fill="${a}"/><circle cx="50" cy="42" r="30" fill="${c}"/><path d="M36 40 C34 26 52 22 60 30 C72 34 70 54 56 56 C44 62 34 54 36 40 Z" fill="${b}"/><circle cx="52" cy="42" r="8" fill="${a}"/><rect x="4" y="14" width="4" height="56" rx="2" fill="${a}"/><rect x="92" y="14" width="4" height="56" rx="2" fill="${a}"/>`],
  [/\bkeys?\b|door/i, (a, b, c) => `<circle cx="28" cy="42" r="20" fill="${a}"/><circle cx="28" cy="42" r="9" fill="${c}"/><rect x="44" y="37" width="48" height="10" fill="${a}"/><rect x="72" y="46" width="7" height="13" fill="${a}"/><rect x="84" y="46" width="8" height="18" fill="${a}"/>`],
  [/\btroph|award|medal|cup final|certificate/i, (a, b, c) => `<path d="M30 8 H70 V30 C70 46 60 52 50 52 C40 52 30 46 30 30 Z" fill="${a}"/><path d="M30 14 H17 C17 30 22 36 32 37 M70 14 H83 C83 30 78 36 68 37" fill="none" stroke="${a}" stroke-width="5"/><rect x="46" y="50" width="8" height="16" fill="${a}"/><rect x="32" y="65" width="36" height="11" fill="${a}"/><circle cx="50" cy="28" r="9" fill="${b}"/>`],
  [/\brecord|vinyl|music|song|album/i, (a, b, c) => `<circle cx="50" cy="42" r="36" fill="${a}"/><circle cx="50" cy="42" r="27" fill="none" stroke="${c}" stroke-width=".9" opacity=".5"/><circle cx="50" cy="42" r="21" fill="none" stroke="${c}" stroke-width=".9" opacity=".5"/><circle cx="50" cy="42" r="13" fill="${b}"/><circle cx="50" cy="42" r="2.6" fill="${a}"/>`],
  [/\bbook|notebook|diary|novel|dictionary/i, (a, b, c) => `<path d="M50 16 C38 8 20 8 8 13 V72 C20 67 38 67 50 75 C62 67 80 67 92 72 V13 C80 8 62 8 50 16 Z" fill="${a}"/><path d="M47 21 C37 15 23 14 13 18 V65 C24 62 37 63 47 69 Z M53 21 C63 15 77 14 87 18 V65 C76 62 63 63 53 69 Z" fill="${c}"/><path d="M66 12 V38 L72 33 L78 37 V11 Z" fill="${b}"/>`],
  [/\bmug|tea|coffee|cup\b|kettle/i, (a, b, c) => `<path d="M18 24 H68 V62 Q68 76 54 76 H32 Q18 76 18 62 Z" fill="${a}"/><path d="M68 34 H76 Q86 34 86 46 Q86 58 68 59" fill="none" stroke="${a}" stroke-width="6"/><rect x="18" y="40" width="50" height="8" fill="${b}"/>`],
  [/\blaptop|computer|keyboard|screen/i, (a, b, c) => `<rect x="18" y="12" width="64" height="46" rx="4" fill="${a}"/><rect x="23" y="17" width="54" height="36" fill="${b}"/><path d="M6 62 H94 L89 74 H11 Z" fill="${a}"/>`],
  [/\bfootball|ball\b|boots|whistle/i, (a, b, c) => `<circle cx="50" cy="42" r="35" fill="${a}"/><circle cx="50" cy="42" r="31" fill="${c}"/><path d="M50 27 L64 37 L59 54 H41 L36 37 Z" fill="${a}"/><path d="M50 27 V11 M64 37 L80 31 M59 54 L69 67 M41 54 L31 67 M36 37 L20 31" stroke="${a}" stroke-width="3.4"/>`],
  [/\bhammer|tool|spanner|drill|saw\b/i, (a, b, c) => `<rect x="45" y="26" width="10" height="54" rx="2" fill="${b}" stroke="${a}" stroke-width="3"/><path d="M22 8 H68 Q82 8 84 26 Q74 20 66 26 H22 Z" fill="${a}"/>`],
  [/\bcamera|photo/i, (a, b, c) => `<rect x="10" y="20" width="80" height="54" rx="6" fill="${a}"/><rect x="34" y="10" width="28" height="14" fill="${a}"/><circle cx="50" cy="47" r="19" fill="${c}"/><circle cx="50" cy="47" r="12" fill="${b}"/><circle cx="78" cy="30" r="3.4" fill="${c}"/>`],
  [/\bletter|envelope|postcard|email/i, (a, b, c) => `<rect x="10" y="16" width="80" height="54" fill="${a}"/><path d="M14 20 L50 50 L86 20" fill="none" stroke="${c}" stroke-width="4"/><circle cx="50" cy="52" r="8" fill="${b}"/>`],
  [/\bbike|bicycle|wheel/i, (a, b, c) => `<circle cx="25" cy="54" r="18" fill="none" stroke="${a}" stroke-width="5"/><circle cx="75" cy="54" r="18" fill="none" stroke="${a}" stroke-width="5"/><path d="M25 54 L40 26 H66 L75 54 M40 26 L50 54 L66 26 M50 54 H25 M34 20 H45 M66 26 L63 14 H74" fill="none" stroke="${a}" stroke-width="4.4"/>`],
  [/\bapple|fruit|greengrocer|veg/i, (a, b, c) => `<path d="M50 26 C40 16 16 20 18 46 C20 68 36 80 50 73 C64 80 80 68 82 46 C84 20 60 16 50 26 Z" fill="${a}"/><path d="M51 25 C50 14 56 7 66 5 C67 15 61 22 51 25 Z" fill="${b}" stroke="${a}" stroke-width="2"/>`],
];
const objects = (cv) => (cv.objects || []).filter((x) => x && x.what).slice(0, 5);
function tExhibit(cv, p, o) {
  const op = opening(cv), pic = photoOf(cv), dark = p.on === "#FFFFFF", wall = dark ? p.field : "#FFFFFF", on = dark ? "#FFFFFF" : p.ink;
  // No objects yet? The stops on their course stand in, as words.
  const own = objects(cv), obj = own.length ? own : stops(cv, o.now, 5).map((x) => ({ what: x.what, when: x.when, why: x.where || "" }));
  const W = 53, H = 52, GX = 5.5, GY = 102, n = obj.length;
  const spot = (i) => ({ x: 20 + (i % 3) * (W + GX), y: 70 + Math.floor(i / 3) * GY });
  const art = (w) => { const a = ART.find(([rx]) => rx.test(w)); return a ? `<svg viewBox="0 0 100 84" xmlns="http://www.w3.org/2000/svg">${a[1](p.ink, dark ? "#7FA3D8" : mix(p.field, 1.0), "#FFFFFF")}</svg>` : `<div class="wd">${esc(w.replace(/^(?:a|an|the|my)\s+/i, "").replace(/^./, (x) => x.toUpperCase()))}</div>`; };
  const css = `${footer(cv, p, "Newsreader")}
  body{font-family:'Newsreader','DejaVu Serif',serif;color:${p.ink}}.page1{height:296.8mm;position:relative;background:${wall};color:${on};overflow:hidden}
  .ttl{position:absolute;left:20mm;top:18mm;font-weight:300;font-size:${fitSize((cv.header || {}).name, [[14, 48], [20, 40], [999, 30]])}pt;line-height:1;letter-spacing:-.04em}.sub{position:absolute;left:20mm;top:39mm;font-size:13pt;line-height:1.4}.ct{position:absolute;left:20mm;top:47mm;font-family:'Instrument';font-size:9.2pt}.ct a,.ct span{margin-right:5mm}
  .ph{position:absolute;right:20mm;top:18mm;width:27mm;height:34mm;object-fit:cover;object-position:45% 24%}.ex{position:absolute;width:${W}mm}.fr{height:${H}mm;background:${dark ? "#DCE7F6" : tint(p)};text-align:center;position:relative}.fr svg{position:absolute;left:${(W - 40) / 2}mm;top:${(H - 33.6) / 2}mm;width:40mm;height:33.6mm}.wd{position:absolute;left:4mm;right:4mm;bottom:4mm;text-align:left;font-size:17pt;line-height:1.02;letter-spacing:-.03em;color:${p.ink}}.hole .fr{background:none;border:.4mm dashed ${on}}
  .lb{margin-top:4mm;font-size:10.4pt;line-height:1.38}.lb h3{font-size:12.6pt;line-height:1.2;font-weight:600;letter-spacing:-.01em}.lb .w{font-family:'Instrument';font-size:8.8pt;margin:.6mm 0 1mm}
  ${inner(p, { size: 10.8, lead: 1.42, h: 18, co: "font-family:'Instrument';" })}${OPEN(op)}`;
  const num = ["", "one object", "two objects", "three objects", "four objects", "five objects"][n] || "";
  const hang = obj.map((x, i) => { const c = spot(i); return `<div class="ex" style="left:${c.x}mm;top:${c.y}mm"><div class="fr">${art(x.what)}</div><div class="lb"><h3>${own.length ? t("object", x.what) : esc(x.what)}</h3>${x.when ? `<p class="w">${esc(x.when)}</p>` : ""}<p>${own.length ? t("label", x.why) : esc(x.why)}</p></div></div>`; }).join("");
  const c = spot(n);
  return shell(cv, css, `<section class="page1" data-sec="exhibit"><h1 class="ttl">${name(cv)}</h1><p class="sub">My story so far${num ? `, in ${num}` : ""}</p><p class="ct">${contactLinks(cv).join("")}</p>${pic ? `<img class="ph" src="${pic}" alt="">` : ""}${hang}<div class="ex hole" style="left:${c.x}mm;top:${c.y}mm"><div class="fr"></div><div class="lb"><h3>Space saved</h3><p class="w">Next</p><p>${op.intent ? t("intent", op.intent) : "For whatever we do together."}</p></div></div></section>
  <main class="flow">${openSec(op, o, true)}${order(cv).map((id) => sec(id, BODY[id](cv))).join("")}</main>`, { ...o, pad: "18mm 20mm" });
}

// ---------- 10. The Zine ----------
// One sheet of A4 on its side, eight small pages, one cut. Going round the sheet
// the pages run 1 to 8, so the top row prints upside down.
function tZine(cv, p, o) {
  const op = opening(cv), pic = photoOf(cv), q = line1(cv), v = verbs(cv, 4), st = rowsOf(cv, "strong").slice(0, 4), gap = rowsOf(cv, "gap", "partial")[0], first = firstName(cv);
  const w = (cv.words || [])[0], job = (cv.experience || []).filter((r) => !r.folded).slice(0, 5), c = contactLinks(cv);
  const cut = (x, n) => { const y = String(x || ""); return y.length <= n ? y : (sentences(y).reduce((a, b) => ((a + " " + b).trim().length <= n ? (a + " " + b).trim() : a), "") || y.slice(0, n).replace(/\s+\S*$/, "").replace(/(?:[,\s]+(?:and|or|the|a|of|to|with|for|in|on|at|by))+$/i, "").replace(/[,;:]$/, "") + "..."); };
  const P = [
    `<div class="cv">${pic ? `<img src="${pic}" alt="">` : ""}<h1>${name(cv).replace(/ /, "<br>")}</h1><p>${t("role", cv.header && cv.header.targetRole)}</p></div>`,
    `<p class="xl">${t("lead", op.lead)}</p>`,
    `<h2>Who I am</h2><p>${esc(cut(op.rest, 330))}</p>`,
    `<h2>What I do</h2>${v.map((x) => `<p class="vb"><b>${x.say}</b><br>${esc(cut(x.x, 125))}</p>`).join("")}`,
    `<h2>What you asked for</h2>${st.map((m) => `<p class="vb"><b>${esc(m.requirement)}</b><br>${esc(cut(m.proof, 125))}</p>`).join("")}`,
    q ? `<p class="xl q">\u201c${esc(cut(q.quote, 150))}\u201d</p><p class="sm">${esc([q.name, q.role].filter(Boolean).join(", "))}</p>` : `<h2>What you'd get from me</h2>${w ? `<p><b>${esc(w.claim || w.word)}</b><br>${esc(w.why)}</p>` : ""}`,
    gap ? `<h2>What I haven't done yet</h2><p><b>${esc(gap.requirement)}.</b> ${esc(cut(gap.proof, 150))}</p>${gap.plan ? `<p><b>My plan:</b> ${esc(cut(gap.plan, 110))}</p>` : ""}${op.intent ? `<h2 class="b2">What I'd do here</h2><p>${t("intent", op.intent)}</p>` : ""}` : `<h2>Where I've been</h2>${job.map((r) => `<p class="vb"><b>${esc(r.title)}</b><br>${esc([r.company, r.dates].filter(Boolean).join(", "))}</p>`).join("")}`,
    `<div class="bk"><h2>Let's talk</h2>${c.map((x) => `<p>${x}</p>`).join("")}<p class="sm">This opens out into one sheet. Turn it over and write me a note.</p></div>`,
  ];
  const loud = [0, 5], hue = (i) => (loud.includes(i) ? `background:${p.ink};color:#fff` : [2, 7].includes(i) ? `background:${p.field};color:${p.on}` : `background:#fff;color:${p.ink}`);
  const base = `body{font-family:'Schibsted','DejaVu Sans',sans-serif;color:${p.ink};font-size:9pt;line-height:1.4}.z{position:absolute;width:74.25mm;height:105mm;padding:10mm 8.5mm 8mm;overflow:hidden}.z h1{font-size:25pt;line-height:.98;letter-spacing:-.045em;font-weight:700;margin-bottom:2.4mm}.z h2{font-size:14pt;line-height:1.1;letter-spacing:-.03em;font-weight:700;margin-bottom:3mm}.z .b2{margin-top:5mm}.z p{margin-bottom:2mm}.xl{font-size:${fitSize(op.lead, [[70, 21], [110, 18], [160, 15], [999, 12.4]])}pt;line-height:1.12;letter-spacing:-.035em;font-weight:700}.xl.q{font-size:${q ? fitSize(cut(q.quote, 150), [[90, 18], [130, 15.4], [999, 13.4]]) : 14}pt}.vb{line-height:1.34}.sm{font-size:7.8pt}.cv img{width:57mm;height:48mm;object-fit:cover;object-position:45% 22%;display:block;margin-bottom:5mm}`;
  // On screen: every little page the right way up, in reading order.
  if (o.edit) return shell(cv, `${base}.page1,.flow{background:none!important}.flow{min-height:0!important}.zs{width:156mm;margin:0 auto}.z{position:relative;display:inline-block;vertical-align:top;margin:0 3mm 6mm 0}`, `<section class="page1" data-sec="about"><div class="zs">${P.map((h, i) => `<div class="z" style="${hue(i)}">${h}</div>`).join("")}</div></section>`, { ...o, pad: "0" });
  const at = [[3, 1], [3, 0], [2, 0], [1, 0], [0, 0], [0, 1], [1, 1], [2, 1]]; // page 1 bottom right, then round the sheet
  const step = (n, title, text, svg) => `<div class="s"><svg viewBox="0 0 120 85" xmlns="http://www.w3.org/2000/svg">${svg}</svg><h3>${n}. ${title}</h3><p>${text}</p></div>`;
  const L = `fill="none" stroke="${p.ink}" stroke-width="1.6"`, D = `fill="none" stroke="${p.ink}" stroke-width="1.1" stroke-dasharray="3 3"`;
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>${name(cv)} CV</title><style>${fontCss(false)}*{box-sizing:border-box}html,body{margin:0}a{color:inherit;text-decoration:none}h1,h2,h3,p{margin:0;font-weight:inherit;font-size:inherit}b{font-weight:700}@page{size:297mm 210mm;margin:0;background:#fff}${base}
  .sheet{position:relative;width:297mm;height:209.8mm;overflow:hidden}.fold{position:absolute;border:0 dashed ${p.soft}}.how{page-break-before:always;width:297mm;height:209mm;padding:20mm 22mm}.how>h2{font-size:30pt;letter-spacing:-.04em;line-height:1;font-weight:700;margin-bottom:4mm}.how>p{font-size:12pt;max-width:170mm;margin-bottom:9mm}.s{display:inline-block;vertical-align:top;width:76mm;margin:0 10mm 8mm 0;font-size:10.4pt}.s:nth-of-type(3n){margin-right:0}.s svg{width:58mm;height:41mm;display:block;margin-bottom:2mm}.s h3{font-weight:700;font-size:12pt}</style></head><body>
  <section class="sheet">${P.map((h, i) => { const [x, y] = at[i]; return `<div class="z" style="left:${x * 74.25}mm;top:${y * 105}mm;${hue(i)}${y === 0 ? ";transform:rotate(180deg)" : ""}">${h}</div>`; }).join("")}</section>
  <section class="how"><h2>Fold it, ${esc(first)}</h2><p>Print page one on A4, on its side, on one side only, at 100%. Thicker paper feels nicer. Then it's one cut and a minute of folding.</p>
  ${step(1, "Fold it into eight", "Fold in half three times, open it out, and you'll see eight small pages.", `<rect x="10" y="12" width="100" height="62" ${L}/><path d="M35 12V74M60 12V74M85 12V74M10 43H110" ${D}/>`)}${step(2, "Make one cut", "Fold it in half, short edge to short edge. Cut along the middle crease from the fold, as far as the next crease.", `<rect x="10" y="12" width="100" height="62" ${L}/><path d="M35 12V74M60 12V74M85 12V74M10 43H110" ${D}/><path d="M35 43H85" stroke="${p.ink}" stroke-width="4"/>`)}${step(3, "Open it and fold it long", "Open the sheet, then fold it in half longways with the printing on the outside.", `<rect x="10" y="30" width="100" height="31" ${L}/><path d="M35 30V61M60 30V61M85 30V61" ${D}/><path d="M35 30H85" stroke="${p.ink}" stroke-width="4"/>`)}${step(4, "Push the ends together", "Hold both ends and push them towards each other. The cut opens into a diamond, then closes into a cross.", `<path d="M12 45H38M82 45H108" ${L}/><path d="M38 45L60 26L82 45L60 64Z" ${L}/><path d="M8 24H30M24 18L30 24L24 30M112 24H90M96 18L90 24L96 30" ${L}/>`)}${step(5, "Wrap it round", "Fold the pages round so your name is on the front. Press the creases flat.", `<rect x="42" y="14" width="36" height="56" ${L}/><path d="M46 14V70M50 14V70" ${D}/>`)}${step(6, "Hand it over", "In person, at a careers fair, over the bar. Send your normal CV as well, so they've got the detail.", `<path d="M24 66V30Q24 22 32 22H88Q96 22 96 30V66" ${L}/><rect x="46" y="8" width="28" height="38" ${L}/><path d="M24 40H96" ${L}/>`)}</section></body></html>`;
}

const RENDERERS = { "s-verbs": tVerbs, "s-exhibit": tExhibit, "s-zine": tZine, "s-course": tCourse, "s-opening": tOpening, "s-portrait": tPortrait, "s-timeline": tTimeline, "s-front-page": tFront, "s-menu": tMenu, "s-intent": tIntent };
// edit: true draws the on-screen version (lib/editView.js adds the controls).
const renderStandout = (cv, id, o = {}) => (RENDERERS[id] || tOpening)(cv || {}, palette(cv, id), o);

module.exports = { STANDOUT_TEMPLATES, PALETTES, ORDER, TITLES, palette, isStandout, renderStandout, figures, jobFor, opening, lines, edu, rowsOf, esc, mailto, contactLinks, firstName, said, span, chart, stops, verbs, objects, autoHidden, photoOf, FONT_DIR };
