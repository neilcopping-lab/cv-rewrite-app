// Everything the Stand out designs share: the person's CV turned into the
// pieces a design needs, links, figures, dates, colours and fonts. The designs
// themselves are in lib/standout.js, and the Live CV (lib/liveCv.js) uses this too.
const path = require("path");
const matchRow = require("./matchRow");
const { sentences } = require("./readability");
const story = require("./story");
const { flat: vflat } = require("./values");

// field: the big soft colour. ink: the dark one, for text and solid blocks.
// spot: the loud one, always with ink or black on it. mid: a strong colour
// that reads as text on white. light: the soft colour where ink goes on top.
const PALETTES = [
  { id: "sky", name: "Sky", field: "#CADDF0", ink: "#10294A", soft: "#55677F", spot: "#FFB21A", mid: "#1F62B5" },
  { id: "sage", name: "Sage", field: "#CFE0D2", ink: "#17382B", soft: "#546B60", spot: "#F59A2E", mid: "#2B7350" },
  { id: "rose", name: "Rose", field: "#F0D2D2", ink: "#4E1A28", soft: "#7C5A62", spot: "#FF5C97", mid: "#B3315A" },
  { id: "honey", name: "Honey", field: "#F3DC96", ink: "#33280A", soft: "#6E6447", spot: "#F5B82E", mid: "#855600" },
  { id: "stone", name: "Stone", field: "#DEDFE0", ink: "#202327", soft: "#5F6469", spot: "#FF6A47", mid: "#C03A20" },
  { id: "sea", name: "Sea", field: "#BCDFDB", ink: "#0D3A3E", soft: "#4C6B6E", spot: "#F5B82E", mid: "#0E7480" },
  { id: "midnight", name: "Midnight", field: "#14284A", ink: "#14284A", soft: "#5A6679", on: "#FFFFFF", light: "#DCE7F6", spot: "#FFC43D", mid: "#0077A8" },
].map((p) => ({ on: p.ink, light: p.field, ...p }));

// ---------- helpers ----------
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const FONT_DIR = path.join(__dirname, "..", "fonts");
const FONTS = { Schibsted: ["schibsted-grotesk", 400, 500, 700], Newsreader: ["newsreader", 300, 400, 600], Instrument: ["instrument-sans", 400, 500, 600], Elite: ["special-elite", 400], Marker: ["permanent-marker", 400], Anton: ["anton", 400], Rokkitt: ["rokkitt", 400, 700], Franklin: ["libre-franklin", 400, 700, 800], Plex: ["ibm-plex-sans", 300, 400, 600], Source: ["source-serif-4", 400, 600] };
// Only the fonts a design uses. The PDF reads them from disk, the screen from /fonts.
const fontCss = (names, edit) => names.flatMap((f) => FONTS[f].slice(1).flatMap((w) => [w, ...(w === 600 && !FONTS[f].includes(700) ? [700] : []), ...(w === 400 && FONTS[f].length === 2 ? [700] : [])].map((as) => `@font-face{font-family:'${f}';font-weight:${as};src:url('${edit ? "" : "file://" + FONT_DIR.replace(/\/fonts$/, "")}/fonts/${FONTS[f][0]}-latin-${w}-normal.woff2') format('woff2')}`))).join("");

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
  if (h.liveCv) out.push(`<a href="${esc(href(h.liveCv))}">Ask my CV: ${esc(bareUrl(h.liveCv))}</a>`);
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

// ---------- The Course ----------
// Every stop on the line, oldest first: their jobs with clear dates, and the
// turning points they gave us. Anything with no year goes before the first job,
// in the order they wrote it. Twelve at most, and their own moments go on first.
function stops(cv, now, max = 12) {
  const own = (cv.moments || []).map((m, i) => { const y = /\b((?:19|20)\d\d)\b/.exec(m.when || ""); return { at: y ? +y[1] : -100 + i, when: m.when, what: m.what, own: true }; });
  const jobs = (cv.allJobs || cv.experience || []).map((r, i) => ({ r, i, s: span(r.dates, now) })).filter((x) => x.s && (x.r.title || x.r.company))
    .sort((a, b) => b.s[0] - a.s[0]).slice(0, Math.max(3, max - own.length)).map(({ r, i, s }) => ({ at: s[0], when: String(Math.floor(s[0])), what: r.title || r.company, where: r.title ? r.company : "", job: i }));
  return [...own, ...jobs].sort((a, b) => a.at - b.at).slice(-max);
}

// ---------- The Verbs ----------
const VERBS = [
  ["I open things.", /\bopen(?:ed|ing|ings)\b/i], ["I launch things.", /\blaunch/i], ["I fix things.", /\b(?:rebuil\w+|redesign\w*|redevelop\w*|fix\w*|turned around|efficien\w+|cut|reduced|saved?|solved|repair\w*)\b/i],
  ["I teach.", /\b(?:taught|teach(?:es|ing)?|coach(?:ed|es|ing)?|mentor\w*|lectur\w*|train(?:ed|s)?|training (?:programme|course|session)s?|trainer)\b/i], ["I win.", /\b(?:won|new business|named|award(?:ed)?\b(?! programme)|newcomer)\b/i], ["I grow things.", /\b(?:grew|grown|increas\w+|doubled|growth)\b/i],
  ["I build things.", /\b(?:built|created|set up|founded|started)\b/i], ["I look after people.", /\b(?:cared? for|caring|carer|patients?|residents?|(?:look|looked|looking) after (?:\w+ ){0,3}(?:people|children|residents|patients|guests|customers|families|mum|dad|parents|son|daughter|team|players|students|pupils))\b/i], ["I sell.", /\b(?:sold|sales|selling)\b/i],
  ["I organise.", /\b(?:organis\w+|planned|schedul\w+|events?|conferences?)\b/i], ["I make things.", /\b(?:made|cook(?:ed|s|ing)?|bak(?:ed|es|ing)|design(?:ed|s)?|write|wrote|written|produced)\b/i], ["I lead.", /\b(?:led|lead|managed a team|team of)\b/i], ["I run things.", /\b(?:ran|run|managed|manage|responsible)\b/i],
];
// The verbs a person has earned: each one proved by up to three of their own
// lines, word for word, and a line is only ever used once.
function verbs(cv, max = 6, per = 3) {
  const all = cv.allLines || (cv.experience || []).flatMap((r, i) => (r.folded ? [] : lines(r).map(([x, win]) => ({ x, win, where: r.company || r.title, i }))));
  const score = (l) => (/[£%]/.test(l.x) ? 3 : /\d/.test(l.x) ? 2 : 0) + (l.win ? 1 : 0), used = new Set(), out = [];
  // First the best line for each verb, then spread what's left.
  for (const [say, rx] of VERBS) {
    const l = all.filter((x) => !used.has(x.x) && rx.test(x.x)).sort((a, b) => score(b) - score(a))[0];
    if (!l) continue; used.add(l.x); out.push({ say, rx, lines: [l], s: score(l) });
  }
  const top = out.map((v, i) => ({ v, i })).sort((a, b) => b.v.s - a.v.s || a.i - b.i).slice(0, max).sort((a, b) => a.i - b.i).map((x) => x.v);
  const keep = new Set(top.flatMap((v) => v.lines.map((l) => l.x)));
  for (let n = 1; n < per; n++) for (const v of top) { const l = all.filter((x) => !keep.has(x.x) && v.rx.test(x.x)).sort((a, b) => score(b) - score(a))[0]; if (l) { keep.add(l.x); v.lines.push(l); } }
  return top;
}

function replies(cv) {
  if (!contacts(cv).email) return "";
  const n = firstName(cv);
  return `<div class="replies">${[
    ["Yes, let's talk", "Let's talk", `Hi ${n},\n\nI've read your CV and I'd like to talk. Are you free on `],
    ["I need more time", "Got your CV, still deciding", `Hi ${n},\n\nThanks for your CV. We haven't decided yet. You'll hear from me by `],
    ["Not this time", "Your application", `Hi ${n},\n\nThank you for applying. It's a no this time, and I wanted to tell you rather than leave you wondering. The main reason was `],
  ].map(([x, subj, b]) => `<a class="rb" href="${esc(mailto(cv, subj, b))}">${x}</a>`).join("")}</div>`;
}

const keepEnd = (x) => String(x || "").replace(/ (\S{1,12})$/, "\u00a0$1"); // no lonely last word
// Money and percentages in bold, so the results jump out on a skim.
const bold = (html) => html.replace(/£\s?\d[\d,.]*\s?(?:k|m|bn|million|billion)?\b|\b\d[\d,.]*\s?%/gi, (m) => { const end = /[.,]$/.test(m) ? m.slice(-1) : ""; return `<b class="n">${end ? m.slice(0, -1) : m}</b>${end}`; });
// `t` wraps a piece of the person's text. k says what it is, so the on-screen
// editor can find it again (by its words, never by a position that may move).
const t = (k, text) => (text ? `<span data-k="${k}">${esc(text)}</span>` : "");
const tb = (k, text) => (text ? `<span data-k="${k}">${bold(esc(text))}</span>` : "");
const photoOf = (cv, look) => { const p = cv.photo; return p && p.data && /^image\/(jpe?g|png|webp|gif)$/i.test(p.type || "") ? (look && p[look] ? `data:image/${look === "dots" ? "png" : "jpeg"};base64,${p[look]}` : `data:${p.type};base64,${p.data}`) : ""; };
const name = (cv) => esc((cv.header && cv.header.name) || "");
const fitSize = (text, steps) => { const n = String(text || "").length; return (steps.find(([max]) => n <= max) || steps[steps.length - 1])[1]; };
const mix = (hex, k) => "#" + [1, 3, 5].map((i) => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * k).toString(16).padStart(2, "0")).join("");
const tint = (p, k = 0.42) => mix(p.light, k);

// ---------- what the person gets across ----------
const ORDER = ["results", "match", "experience", "values", "like", "said", "gaps", "skills", "outside", "education", "reply"];
const wins = story.wins;
// A "partly" row that doesn't say what's missing is evidence, so it goes with the
// answers. Only a real shortfall goes under "what I haven't done yet".
const short = (m) => matchRow.status(m) === "gap" || require("./saidSo").short(m);
const asks = (cv) => (cv.skillsMatch || []).filter((m) => matchRow.status(m) === "strong" || (matchRow.status(m) === "partial" && !short(m)));
const gapsOf = (cv) => rowsOf(cv, "partial", "gap").filter(short);
const values = (cv) => (cv.values || []).filter((v) => v && v.value && v.proof);
const theirs = (cv) => values(cv).some((v) => v.theirs);

// What other people have noticed, in their exact words. Plain matching, no AI:
// nobody else's words are ever sent to it. Each skill once, each phrase once.
const SOFT = [["Listening", /\blisten\w*/i], ["Getting on with people", /\brapport\b|\bpersonable\b|\bpopular\b|easy to work with|people skills|\blikeable\b|\bfriendly\b/i], ["Earning trust", /\btrust\w*|\breliab\w+|\bdependab\w+|\brel(?:y|ied) on/i], ["Bringing ideas", /\bideas?\b|\bcreativ\w+|\binnovat\w+/i], ["Mucking in", /\bextra\b|above and beyond|\bhard.?work\w*|team player|happy to help/i], ["Staying calm", /\bcalm\w*|under pressure|\bunflappable\b/i], ["Being organised", /\borganis(?:ed|es|ing)\b|\bon time\b|\bpunctual\b/i], ["Caring", /\bkind(?:ness)?\b|\bcaring\b|\bcompassion\w*|\bthoughtful\b/i], ["Bringing people on", /\bmentor\w*|\bcoach\w*|\binspir\w+|\bencourag\w+/i], ["Explaining things", /\bcommunicat\w+|\bexplain\w*/i], ["Learning fast", /\blearn(?:s|ed|t|ing)?\b|\bcurious\b/i], ["Honesty", /\bhonest\w*|\bintegrity\b/i], ["Attention to detail", /\bdetail\w*|\bthorough\w*|\baccura\w+/i], ["Getting results", /\bresults\b|\bdeliver(?:s|ed)\b/i]];
const NOT = /\b(?:not|never|no|isn't|wasn't|don't|doesn't|didn't|could|should|less|lack\w*|sometimes)\b/i;
function phrase(sentence, rx) {
  const cuts = [0], cut = /,\s+|;\s+|\s+(?:and|but|who|whilst|while|which|because|through|with|as|to the level that)\s+/g; let m;
  while ((m = cut.exec(sentence))) cuts.push(m.index, m.index + m[0].length);
  cuts.push(sentence.length);
  for (let i = 0; i < cuts.length - 1; i += 2) {
    if (!rx.test(sentence.slice(cuts[i], cuts[i + 1]))) continue;
    let j = i; const at = () => sentence.slice(cuts[i], cuts[j + 1]).trim();
    while (at().split(/\s+/).length < 4 && j + 3 < cuts.length) j += 2;
    while (at().split(/\s+/).length < 3 && i >= 2) i -= 2;
    const x = at().replace(/[.,;:!\s]+$/, "");
    return x.split(/\s+/).length >= 3 && x.length <= 110 && !NOT.test(x) ? x : "";
  }
  return "";
}
function seen(cv, max = 5) {
  const out = [], used = [];
  for (const [skill, rx] of SOFT) for (const q of said(cv)) {
    if (out.some((x) => x.skill === skill)) break;
    for (const s of sentences(q.quote)) { const x = rx.test(s) ? phrase(s, rx) : ""; if (x && !used.some((u) => u.includes(x) || x.includes(u))) { used.push(x); out.push({ skill, words: x, who: q.name, role: q.role }); break; } }
  }
  return out.slice(0, max);
}
// Soft skills, all with something behind them: the person's own first (each has
// a real time they did it), then what others have noticed.
function soft(cv, max = 6) {
  const own = (cv.words || []).filter((w) => w.word && w.why).map((w) => ({ own: true, skill: w.claim || w.word, k: w.claim ? "claim" : "", why: w.why, means: w.means || "" }));
  return [...own, ...seen(cv, Math.max(2, max - own.length))].slice(0, max);
}

// Their jobs with the lines that haven't been used higher up the page, so a
// design never says the same thing twice and never drops anything either.
const jobsOf = (cv, used) => { const u = new Set((used || []).map((w) => vflat(w.line))); return (cv.experience || []).map((r, i) => ({ r, i, note: r.folded ? { short: "", matters: "" } : story.jobNote(cv, r), left: lines(r).filter(([x]) => !u.has(vflat(x))) })); };
const ul = (items) => { const x = items.filter(Boolean); return x.length ? `<ul>${x.map((h) => `<li>${h}</li>`).join("")}</ul>` : ""; };
const eduLine = (e) => `${t("qualification", e.qualification)}${[e.institution, e.dates, e.grade].filter(Boolean).length ? `${e.qualification ? ", " : ""}${esc([e.institution, e.dates, e.grade].filter(Boolean).join(", "))}` : ""}`;
const who = (q) => esc([q.name, q.role].filter(Boolean).join(", "));
const mailLink = (cv, label, subject, body, cls = "") => { const m = mailto(cv, subject, body); return m ? `<a class="${cls}" href="${esc(m)}">${label}</a>` : ""; };


module.exports = { PALETTES, FONT_DIR, FONTS, fontCss, esc, firstName, lastName, contacts, mailto, bareUrl, href, contactLinks, opening, lines, edu, rowsOf, jobFor, figures, said, line1, span, chart, stops, VERBS, verbs, replies, keepEnd, bold, t, tb, photoOf, name, fitSize, mix, tint, ORDER, wins, asks, gapsOf, values, theirs, seen, soft, jobsOf, ul, eduLine, who, mailLink, jobNote: story.jobNote, growth: story.growth };
