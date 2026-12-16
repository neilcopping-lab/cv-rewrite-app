// The "Stand out" designs (Neil, 16 Dec 2026): a CV is a piece of marketing,
// so these are built to be noticed. The idea is in the layout. The headings are
// plain ones anybody would recognise (Neil, same day: "a bit tacky"), so no
// puns, no jokes the candidate didn't choose to make.
//
//   - honest gaps get their own spot, with the person's plan to close them
//   - requirements and results are links to the job that proves them
//   - the last thing on the page is three one-press replies
//   - the person picks the colour (PALETTES)
//
// PDF only, through WeasyPrint (lib/htmlToPdf.js). WeasyPrint 57 has no CSS
// grid or box shadows, so these use tables, floats, columns and drawn SVG.
// Same CV data as every other design. Nothing is invented.
const path = require("path");
const matchRow = require("./matchRow");
const { sentences } = require("./readability");

// Deep colour for big areas, a working accent for headings, a pale tint.
// Every accent and deep reads clearly on white, and white reads on both.
const PALETTES = [
  { id: "ink", name: "Ink", deep: "#1B1D22", accent: "#3D424C", tint: "#EEEFF1" },
  { id: "navy", name: "Navy", deep: "#14284B", accent: "#24508F", tint: "#E9EFF8" },
  { id: "forest", name: "Forest", deep: "#16382D", accent: "#27674F", tint: "#E8F1ED" },
  { id: "plum", name: "Plum", deep: "#3E1F3A", accent: "#7A3B70", tint: "#F4ECF3" },
  { id: "brick", name: "Brick", deep: "#8A3220", accent: "#A3432B", tint: "#F8EDE9" },
];
const STANDOUT_TEMPLATES = [
  { id: "s-front-page", name: "Front Page", palette: "ink", description: "Set like a good newspaper: your opening line as the headline, your career in columns." },
  { id: "s-menu", name: "The Menu", palette: "forest", description: "Centred and elegant, like the menu somewhere you'd book. Suits hospitality, events and client-facing work." },
  { id: "s-cover", name: "The Cover", palette: "brick", description: "A full-page cover with your name, your opening and your best results. The detail follows inside." },
  { id: "s-route", name: "The Route", palette: "navy", description: "Your career drawn as one line, stop by stop. Good for a path with changes of direction." },
  { id: "s-numbers", name: "Big Numbers", palette: "navy", description: "Your results first, and large. Suits sales, marketing, operations and anyone measured on what they deliver." },
  { id: "s-guide", name: "The Guide", palette: "plum", description: "A clear guide to working with you: what you do, what you're like and how you match, in numbered sections." },
].map((t) => ({ ...t, kind: "designer", tier: "standout", category: "Stand out" }));
const palette = (cv, id) => PALETTES.find((p) => p.id === (cv && cv.palette)) || PALETTES.find((p) => p.id === (STANDOUT_TEMPLATES.find((t) => t.id === id) || {}).palette) || PALETTES[1];
const isStandout = (id) => STANDOUT_TEMPLATES.some((t) => t.id === id);

// ---------- helpers ----------
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const FONT_DIR = path.join(__dirname, "..", "fonts");
const FONTS = [["Anton", "anton", 400], ["Playfair", "playfair-display", 400], ["Playfair", "playfair-display", 900], ["Hanken", "hanken-grotesk", 400], ["Hanken", "hanken-grotesk", 700], ["Hanken", "hanken-grotesk", 900], ["Mono", "ibm-plex-mono", 400], ["Mono", "ibm-plex-mono", 700]];
const fontCss = () => FONTS.map(([f, n, w]) => `@font-face{font-family:'${f}';font-weight:${w};src:url('file://${FONT_DIR}/${n}-latin-${w}-normal.woff2') format('woff2')}`).join("");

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
const opening = (cv) => { const s = sentences(cv.personalStatement).map((x) => x.trim()).filter(Boolean); return { lead: s[0] || "", rest: s.slice(1).join(" ") }; };
const lines = (r) => [...(r.responsibilities || []).map((t) => [t, false]), ...(r.achievements || []).map((t) => [t, true])].filter(([t]) => t);
const bullets = (r, cls = "") => { const l = lines(r); return l.length ? `<ul class="${cls}">${l.map(([t, a]) => `<li>${a ? `<b>${esc(t)}</b>` : esc(t)}</li>`).join("")}</ul>` : ""; };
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

const pairs = (a) => a.reduce((o, x, i) => { if (i % 2 === 0) o.push([]); o[o.length - 1].push(x); return o; }, []);

// What people said about them, word for word. `wrap` draws the section.
const said = (cv) => (cv.testimonials || []).filter((t) => t && t.quote);
const quotes = (cv) => said(cv).map((t) => `<div class="qt"><p class="qq">\u201c${esc(t.quote)}\u201d</p><p class="qn"><b>${esc(t.name)}</b>${t.role ? `, ${esc(t.role)}` : ""}</p></div>`).join("");

// What they're like, with the reason. Three across, longer names set smaller.
const likes = (cv) => `<table class="w3t">${(cv.words || []).reduce((o, w, i) => { if (i % 3 === 0) o.push([]); o[o.length - 1].push(w); return o; }, []).map((r) => `<tr>${[0, 1, 2].map((i) => (r[i] ? `<td><span class="w3${r[i].word.length > 13 ? " lg" : ""}">${esc(r[i].word)}</span>${esc(r[i].why)}</td>` : "<td></td>")).join("")}</tr>`).join("")}</table>`;

// Three one-press replies. Ghosting should be harder than answering.
function replies(cv, label = "Let me know either way") {
  if (!contacts(cv).email) return "";
  const n = firstName(cv);
  const b = [
    ["Yes, let's talk", mailto(cv, "Let's talk", `Hi ${n},\n\nI've read your CV and I'd like to talk. Are you free on `)],
    ["I need more time", mailto(cv, "Got your CV, still deciding", `Hi ${n},\n\nThanks for your CV. We haven't decided yet. You'll hear from me by `)],
    ["Not this time", mailto(cv, "Your application", `Hi ${n},\n\nThank you for applying. It's a no this time, and I wanted to tell you rather than leave you wondering. The main reason was `)],
  ];
  return `<div class="replies"><div class="rl">${esc(label)}</div>${b.map(([t, h]) => `<a class="rb" href="${esc(h)}">${esc(t)}</a>`).join("")}</div>`;
}

const doc = (cv, css, body) => `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>${esc((cv.header && cv.header.name) || "CV")} CV</title><style>${fontCss()}
*{box-sizing:border-box}body{margin:0;font-family:'Hanken','DejaVu Sans',sans-serif;font-size:9.6pt;line-height:1.42;color:#111}a{color:inherit;text-decoration:none}h1,h2,h3,p,ul{margin:0}ul{padding-left:13px}li{margin-bottom:3px}table{border-collapse:collapse;width:100%}td{vertical-align:top}h2,h3{break-after:avoid}
.rb{display:inline-block;margin:0 6px 4px 0;padding:6px 13px;font-weight:700;font-size:9pt;border:1.6px solid currentColor}.rl{font-size:9pt;margin-bottom:6px}.replies{break-inside:avoid}.qt{break-inside:avoid;margin-bottom:11px}.w3t{break-inside:avoid}.w3t td{width:33.3%;padding:0 15px 7px 0;font-size:9.3pt;line-height:1.4}.w3{display:block;font-size:17pt;line-height:1.2;font-weight:900;margin-bottom:3px}.w3t .lg{font-size:12.5pt;line-height:1.25}
.qn{font-size:9pt;margin-top:3px}
${css}</style></head><body>${body}</body></html>`;

// The shared pieces, with plain headings. `h(title)` draws a heading.
const H = { match: "How I match this job", gaps: "What I haven't done yet, and how I'd get there", skills: "Skills", exp: "Experience", results: "Results", like: "What I'm like", said: "What people say", out: "Outside work", edu: "Education" };
const gapRows = (cv) => rowsOf(cv, "partial", "gap").map((m) => `<p><b>${esc(m.requirement)}.</b> ${esc(matchRow.text(m))}</p>`).join("");
const yesRows = (cv) => rowsOf(cv, "strong").map((m) => `<p class="s">${proofLink(cv, m.proof, `<b>${esc(m.requirement)}.</b>`)} ${esc(m.proof)}</p>`).join("");
const skillRows = (cv) => (cv.skills || []).map((s) => `<p class="s"><b>${esc(s.skill)}.</b> ${esc(s.proof)}</p>`).join("");
const ints = (cv) => (cv.interests || []).map((t) => `<p class="s">${esc(t)}</p>`).join("");
const edus = (cv) => edu(cv).map((t) => `<p class="s">${esc(t)}</p>`).join("");
const sec = (title, inner, cls = "") => (inner ? `<h2>${title}</h2><div class="${cls}">${inner}</div>` : "");
const two = (n) => (n > 1 ? "two" : "");
// Everything after the jobs, in the order a reader wants it.
const rest = (cv, { gapCls = "gapbox" } = {}) => `${sec(H.like, (cv.words || []).length ? likes(cv) : "")}${sec(H.said, quotes(cv))}${gapRows(cv) ? `<div class="${gapCls}"><h2>${H.gaps}</h2>${gapRows(cv)}</div>` : ""}${sec(H.out, ints(cv), two((cv.interests || []).length))}${sec(H.edu, edus(cv))}${replies(cv)}`;
const COMMON = `.s{break-inside:avoid;margin-bottom:6px}.two{columns:2;column-gap:24px}.gapbox{break-inside:avoid;margin-top:15px}.gapbox p{margin-bottom:6px}`;
const name = (cv) => esc((cv.header && cv.header.name) || "");
const roleLine = (cv) => esc((cv.header && cv.header.targetRole) || "");

// ---------- 1. Front Page ----------
function tFrontPage(cv, p) {
  const o = opening(cv), size = o.lead.length > 190 ? 19 : o.lead.length > 110 ? 23 : 28, figs = figures(cv, 4);
  const css = `${COMMON}@page{size:A4;margin:13mm 14mm;background:#fff;@bottom-right{content:counter(page);font:8pt 'Hanken';color:#666}}
  .mast{font-family:'Playfair';font-weight:900;font-size:43pt;line-height:1.05;text-align:center;letter-spacing:-.6px;color:${p.deep};padding-bottom:8px}
  .date{border-top:2.4px solid ${p.deep};border-bottom:1px solid ${p.deep};font-size:8.8pt;padding:5px 0;text-align:center}.date a,.date span{margin:0 9px}
  .head{font-family:'Playfair';font-weight:900;font-size:${size}pt;line-height:1.14;margin:15px 0 11px;color:${p.deep}}
  .lead td.l{width:58%;padding-right:17px}.lead td.r{border-left:1px solid #BBB;padding-left:17px}.stand{font-family:'Playfair';font-size:11.8pt;line-height:1.5}
  h2{font-family:'Playfair';font-weight:900;font-size:14.5pt;color:${p.deep};border-top:1.4px solid ${p.deep};padding-top:6px;margin:15px 0 7px}.lead h2{margin-top:0;border:0;padding:0}
  .s{font-size:9.2pt}.cols{columns:2;column-gap:20px;column-rule:1px solid #BBB}.st{break-inside:avoid;margin-bottom:11px}h3{font-family:'Playfair';font-weight:900;font-size:12.2pt;line-height:1.2}.when{font-size:8.8pt;color:#555;margin:1px 0 4px}
  .fig{background:${p.tint};padding:12px 14px 5px;margin-top:14px;break-inside:avoid}.fig td{width:50%;padding:0 12px 8px 0;font-size:8.8pt;line-height:1.35}.fig .n{font-family:'Playfair';font-weight:900;font-size:20pt;line-height:1.15;color:${p.accent};display:block}
  .gapbox{background:${p.tint};padding:11px 14px 6px}.gapbox h2{border:0;margin:0 0 5px;padding:0}.w3{font-family:'Playfair';color:${p.accent};font-size:15pt}.qq{font-family:'Playfair';font-size:11.4pt;line-height:1.45}.replies{border-top:1.4px solid ${p.deep};margin-top:14px;padding-top:9px;color:${p.deep}}.rl{font-family:'Playfair';font-weight:900;font-size:12.5pt}`;
  return doc(cv, css, `<div class="mast">${name(cv)}</div><div class="date">${[roleLine(cv) ? `<span>${roleLine(cv)}</span>` : "", ...contactLinks(cv)].join("")}</div><div class="head">${esc(o.lead)}</div>
  <table class="lead"><tr><td class="l"><p class="stand">${esc(o.rest)}</p>${figs.length > 1 ? `<div class="fig"><table>${pairs(figs).map((pr) => `<tr>${pr.map((f) => `<td><a href="#job-${f.job}"><span class="n">${esc(f.n)}</span>${esc(f.text)}</a></td>`).join("")}</tr>`).join("")}</table></div>` : ""}</td><td class="r"><h2>${H.skills}</h2>${skillRows(cv)}</td></tr></table>
  <h2>${H.exp}</h2><div class="cols">${(cv.experience || []).map((r, i) => `<div class="st" id="job-${i}"><h3>${esc(r.title)}</h3><p class="when">${esc([r.company, r.dates].filter(Boolean).join(", "))}</p>${bullets(r)}</div>`).join("")}</div>
  ${sec(H.match, yesRows(cv), "cols")}${rest(cv)}`);
}

// ---------- 2. The Menu ----------
function tMenu(cv, p) {
  const o = opening(cv);
  const css = `${COMMON}@page{size:A4;margin:14mm 21mm;background:#fff}@page:first{background:#fff}body{color:#22262B}
  .fr{text-align:center;border-top:3px double ${p.accent};border-bottom:3px double ${p.accent};padding:15px 0 13px}.name{font-family:'Playfair';font-weight:900;font-size:35pt;line-height:1.08;color:${p.deep}}.role{font-size:11.4pt;margin:5px 0 5px}.ct{font-size:9pt}.ct a,.ct span{margin:0 8px}
  .am{font-family:'Playfair';font-size:12.6pt;line-height:1.5;text-align:center;margin:17px 12px 2px}.am b{display:block;font-weight:900;font-size:15.5pt;line-height:1.3;color:${p.deep};margin-bottom:6px}
  h2{font-family:'Playfair';font-weight:900;font-size:17pt;line-height:1.2;text-align:center;color:${p.accent};margin:17px 0 8px}
  .dish{break-inside:avoid;margin-bottom:9px}.t{font-weight:700;font-size:11pt}.dots td{padding:0}.dots .pr{text-align:right;white-space:nowrap;font-size:9.2pt;color:#555;padding-left:10px}
  .gapbox{background:${p.tint};padding:12px 17px 7px}.gapbox h2{margin:0 0 7px;font-size:14.5pt}.w3t td{text-align:center}.w3{font-family:'Playfair';font-size:14.5pt;color:${p.deep}}.qt{text-align:center;margin:0 22px 11px}.qq{font-family:'Playfair';font-size:11.6pt;line-height:1.45}.replies{text-align:center;margin-top:18px;color:${p.accent}}.rl{font-family:'Playfair';font-weight:900;font-size:14pt}`;
  return doc(cv, css, `<div class="fr"><div class="name">${name(cv)}</div><div class="role">${roleLine(cv)}</div><div class="ct">${contactLinks(cv).join("")}</div></div><p class="am"><b>${esc(o.lead)}</b>${esc(o.rest)}</p>
  ${sec(H.skills, skillRows(cv), "two")}
  <h2>${H.exp}</h2>${(cv.experience || []).map((r, i) => `<div class="dish" id="job-${i}"><table class="dots"><tr><td><span class="t">${esc(r.title)}</span>${r.company ? `, ${esc(r.company)}` : ""}</td><td class="pr">${esc(r.dates)}</td></tr></table>${bullets(r)}</div>`).join("")}
  ${sec(H.match, yesRows(cv), "two")}${rest(cv)}`);
}

// ---------- 3. The Cover ----------
function tCover(cv, p) {
  const o = opening(cv), figs = figures(cv, 3), words = String((cv.header && cv.header.name) || "").split(/\s+/);
  const size = Math.min(98, Math.round(640 / Math.max(5, ...words.map((w) => w.length))));
  const css = `${COMMON}@page{size:A4;margin:13mm 16mm;background:#fff}@page:first{margin:0;background:${p.deep}}
  .cov{color:#fff;padding:15mm 16mm 0;height:296mm;position:relative}.cov .r{font-size:12pt;font-weight:700}.nm{font-family:'Anton';font-size:${size}pt;line-height:1.1;margin:5mm 0 12mm}.nm div{white-space:nowrap}
  .cov .q{font-family:'Playfair';font-weight:900;font-size:${o.lead.length > 130 ? 20 : 25}pt;line-height:1.22;margin-bottom:11px}.cov .o{font-size:12.4pt;line-height:1.52;max-width:148mm}.cl{position:absolute;left:16mm;right:16mm;bottom:15mm}.cl td{width:33.3%;padding:11px 15px 0 0;border-top:1.4px solid #fff;font-size:9.6pt;line-height:1.4}.cl .n{display:block;font-family:'Anton';font-size:31pt;line-height:1.2}.cl .ct{padding-top:17px;font-size:9.6pt}.cl .ct a,.cl .ct span{margin-right:15px}
  h2{font-weight:900;font-size:15pt;color:${p.accent};margin:17px 0 7px}h2.first{margin-top:0}
  .tr{break-inside:avoid;border-top:1px solid #C9C9C9;padding:8px 0 5px}.tr .t{font-weight:700;font-size:11pt}.tr td.d{width:118px;font-size:8.8pt;color:#555;padding-top:2px}.tr ul{margin-top:4px}
  .gapbox{background:${p.tint};padding:12px 16px 7px}.gapbox h2{margin:0 0 6px}.w3{font-size:13.4pt;color:${p.deep}}.qq{font-family:'Playfair';font-size:12.4pt;line-height:1.42;color:${p.deep}}.replies{margin-top:18px;color:${p.accent}}.rl{font-weight:900;font-size:12pt}`;
  return doc(cv, css, `<div class="cov"><div class="r">${roleLine(cv)}</div><div class="nm">${words.map((w) => `<div>${esc(w)}</div>`).join("")}</div><p class="q">${esc(o.lead)}</p><p class="o">${esc(o.rest)}</p>
  <div class="cl">${figs.length > 1 ? `<table><tr>${figs.map((f) => `<td><a href="#job-${f.job}"><span class="n">${esc(f.n)}</span>${esc(f.text)}</a></td>`).join("")}</tr></table>` : ""}<div class="ct">${contactLinks(cv).join("")}</div></div></div>
  <h2 class="first">${H.exp}</h2>${(cv.experience || []).map((r, i) => `<div class="tr" id="job-${i}"><table><tr><td class="d">${esc(r.dates)}</td><td><span class="t">${esc(r.title)}</span>${r.company ? `, ${esc(r.company)}` : ""}${bullets(r)}</td></tr></table></div>`).join("")}
  ${sec(H.skills, skillRows(cv), "two")}${sec(H.match, yesRows(cv), "two")}${rest(cv)}`);
}

// ---------- 4. The Route ----------
function tRoute(cv, p) {
  const o = opening(cv);
  const css = `${COMMON}@page{size:A4;margin:14mm 16mm;background:#fff}
  .hd .n{font-weight:900;font-size:33pt;line-height:1.05;letter-spacing:-.8px;color:${p.deep}}.hd .r{font-weight:700;font-size:11.6pt;color:${p.accent};margin:3px 0 5px}.hd a,.hd span{margin-right:14px;font-size:9.2pt}
  .op{font-size:11.2pt;line-height:1.5;margin-top:13px}.op b{font-weight:900;font-size:14pt;line-height:1.3;display:block;margin-bottom:5px;color:${p.deep}}h2{font-weight:900;font-size:14.5pt;color:${p.accent};margin:17px 0 7px}
  .stop{break-inside:avoid}.stop td.w{width:106px;text-align:right;padding:3px 13px 0 0;font-size:8.8pt;color:#555}.stop td.l{width:28px;position:relative;padding:0;background:linear-gradient(to right,#fff 10px,${p.accent} 10px,${p.accent} 14px,#fff 14px)}.line .stop:last-child td.l{background:none}.stop td.b{padding:0 0 12px 10px}
  .dot{position:absolute;left:3px;top:2px;width:18px;height:18px;border-radius:50%;background:${p.deep};border:4px solid #fff}.sm .dot{background:#fff;border:3.4px solid ${p.accent};left:5px;top:4px;width:14px;height:14px}.stop .t{font-weight:700;font-size:11pt}.stop ul{margin-top:3px}
  .gapbox{border-left:4px solid ${p.accent};background:${p.tint};padding:12px 16px 7px}.gapbox h2{margin:0 0 6px}.w3{font-size:13.4pt;color:${p.deep}}.qq{font-size:11.2pt;line-height:1.45;color:${p.deep}}.replies{margin-top:17px;color:${p.accent}}.rl{font-weight:900;font-size:12pt}.rb{border-radius:30px}`;
  return doc(cv, css, `<div class="hd"><div class="n">${name(cv)}</div><div class="r">${roleLine(cv)}</div>${contactLinks(cv).join("")}</div><p class="op"><b>${esc(o.lead)}</b>${esc(o.rest)}</p>
  <h2>${H.exp}</h2><div class="line">${(cv.experience || []).map((r, i) => `<div class="stop ${lines(r).length > 1 ? "" : "sm"}" id="job-${i}"><table><tr><td class="w">${esc(r.dates)}</td><td class="l"><div class="dot"></div></td><td class="b"><span class="t">${esc(r.title)}</span>${r.company ? `, ${esc(r.company)}` : ""}${bullets(r)}</td></tr></table></div>`).join("")}</div>
  ${sec(H.skills, skillRows(cv), "two")}${sec(H.match, yesRows(cv), "two")}${rest(cv)}`);
}

// ---------- 5. Big Numbers ----------
function tNumbers(cv, p) {
  const o = opening(cv), figs = figures(cv, 5), big = figs[0], more = figs.slice(1);
  const order = [...rowsOf(cv, "strong"), ...rowsOf(cv, "partial"), ...rowsOf(cv, "gap")];
  const css = `${COMMON}@page{size:A4;margin:14mm 16mm;background:#fff}
  .nm{font-weight:900;font-size:27pt;line-height:1.08;letter-spacing:-.6px;color:${p.deep}}.r{font-weight:700;font-size:11.4pt;color:${p.accent};margin-top:3px}.ct{font-size:9.2pt;margin-top:4px}.ct a,.ct span{margin-right:14px}
  .op{font-size:11pt;line-height:1.5;margin:13px 0 0}.op b{font-weight:900}
  .pan{background:${p.deep};color:#fff;padding:17px 22px 15px;margin:15px 0 0;break-inside:avoid}.huge{display:block;font-family:'Anton';font-size:${big && big.n.length > 5 ? 82 : 108}pt;line-height:1.1}.cap{font-weight:700;font-size:13pt;line-height:1.35;max-width:120mm}.ns{margin-top:13px}.ns td{width:25%;padding:10px 13px 0 0;border-top:1.2px solid rgba(255,255,255,.55);font-size:8.8pt;line-height:1.4}.ns .n{font-family:'Anton';font-size:25pt;line-height:1.25;display:block}
  h2{font-weight:900;font-size:15pt;color:${p.accent};margin:17px 0 7px}.j{break-inside:avoid;margin-bottom:10px}.j .t{font-weight:700;font-size:11pt}.j .d{font-size:8.8pt;color:#555;margin-left:7px}.j ul{margin-top:3px}
  .m td{padding:6px 10px 6px 0;border-top:1px solid #C9C9C9;font-size:9.4pt}.m tr{break-inside:avoid}.m td.a{width:56px;font-weight:900;color:${p.accent}}.m td.q{width:160px;font-weight:700}
  .w3{font-size:13.4pt;color:${p.deep}}.qq{font-size:11.6pt;line-height:1.42;font-weight:700;color:${p.deep}}.replies{margin-top:17px;color:${p.accent}}.rl{font-weight:900;font-size:12pt}`;
  return doc(cv, css, `<div class="nm">${name(cv)}</div><div class="r">${roleLine(cv)}</div><div class="ct">${contactLinks(cv).join("")}</div><p class="op"><b>${esc(o.lead)}</b> ${esc(o.rest)}</p>
  ${big ? `<div class="pan"><a href="#job-${big.job}"><span class="huge">${esc(big.n)}</span><div class="cap">${esc(big.text)}</div></a>${more.length ? `<table class="ns"><tr>${more.map((f) => `<td><a href="#job-${f.job}"><span class="n">${esc(f.n)}</span>${esc(f.text)}</a></td>`).join("")}</tr></table>` : ""}</div>` : ""}
  ${sec(H.skills, skillRows(cv), "two")}
  <h2>${H.exp}</h2>${(cv.experience || []).map((r, i) => `<div class="j" id="job-${i}"><span class="t">${esc(r.title)}</span>${r.company ? `, ${esc(r.company)}` : ""}${r.dates ? `<span class="d">${esc(r.dates)}</span>` : ""}${bullets(r)}</div>`).join("")}
  ${order.length ? `<h2>${H.match}</h2><table class="m">${order.map((m) => `<tr><td class="a">${matchRow.label(m)}</td><td class="q">${proofLink(cv, m.proof, esc(m.requirement))}</td><td>${esc(m.proof)}${m.plan ? ` <b>How I'd close it:</b> ${esc(m.plan)}` : ""}</td></tr>`).join("")}</table>` : ""}
  ${sec(H.like, (cv.words || []).length ? likes(cv) : "")}${sec(H.said, quotes(cv))}${sec(H.out, ints(cv), two((cv.interests || []).length))}${sec(H.edu, edus(cv))}${replies(cv)}`);
}

// ---------- 6. The Guide ----------
function tGuide(cv, p) {
  const o = opening(cv); let n = 0;
  const h = (t) => `<tr><td class="no">${++n}</td><td class="bd"><h2>${t}</h2>`, end = "</td></tr>", part = (t, inner, cls = "") => (inner ? `${h(t).replace("<tr>", '<tr style="break-inside:avoid">')}<div class="${cls}">${inner}</div>${end}` : "");
  const css = `${COMMON}@page{size:A4;margin:14mm 16mm;background:#fff;@bottom-right{content:counter(page);font:8pt 'Hanken';color:#666}}
  .cv{background:${p.deep};color:#fff;padding:19px 22px 17px;margin-bottom:17px}.cv .k{font-size:10.6pt}.cv .n{font-weight:900;font-size:31pt;line-height:1.1;letter-spacing:-.7px}.cv .r{font-weight:700;font-size:11.4pt;margin:3px 0 7px}.cv .ct{font-size:9.2pt}.cv .ct a,.cv .ct span{margin-right:14px}
  .main>tbody>tr>td,.main>tr>td{padding-bottom:13px}.no{width:40px;font-family:'Mono';font-size:15pt;line-height:1.25;color:${p.accent}}h2{font-weight:900;font-size:14.5pt;line-height:1.3;color:${p.accent};margin:0 0 6px}
  .q{font-weight:900;font-size:13.6pt;line-height:1.32;margin-bottom:5px;color:${p.deep}}.o{font-size:10.8pt;line-height:1.5}.sp td{padding:6px 10px 6px 0;border-bottom:1px solid #D5D5D5}.sp tr{break-inside:avoid}.sp td.h{width:158px;font-weight:700}
  .j{break-inside:avoid;margin-bottom:10px}.j .t{font-weight:700;font-size:11pt}.j .d{font-size:8.8pt;color:#555;margin-bottom:3px}.gp{background:${p.tint};padding:11px 15px 6px;break-inside:avoid}.gp p{margin-bottom:6px}.w3{font-size:13pt;color:${p.deep}}.qq{font-size:11.2pt;line-height:1.45}.replies{color:${p.accent}}.rl{display:none}`;
  const table = (rows) => `<table class="sp">${rows.map(([a, b]) => `<tr><td class="h">${a}</td><td>${b}</td></tr>`).join("")}</table>`;
  const yes = rowsOf(cv, "strong"), sk = cv.skills || [];
  return doc(cv, css, `<div class="cv"><div class="k">A guide to working with</div><div class="n">${name(cv)}</div><div class="r">${roleLine(cv)}</div><div class="ct">${contactLinks(cv).join("")}</div></div><table class="main">
  ${part("About me", `<p class="q">${esc(o.lead)}</p><p class="o">${esc(o.rest)}</p>`)}${part(H.skills, sk.length ? table(sk.map((s) => [esc(s.skill), esc(s.proof)])) : "")}${part(H.match, yes.length ? table(yes.map((m) => [proofLink(cv, m.proof, esc(m.requirement)), esc(m.proof)])) : "")}${part(H.gaps, gapRows(cv), "gp")}
  ${h(H.exp)}${(cv.experience || []).map((r, i) => `<div class="j" id="job-${i}"><div class="t">${esc([r.title, r.company].filter(Boolean).join(", "))}</div><div class="d">${esc(r.dates)}</div>${bullets(r)}</div>`).join("")}${end}
  ${part(H.like, (cv.words || []).length ? likes(cv) : "")}${part(H.said, quotes(cv))}${part(H.out, ints(cv))}${part(H.edu, edus(cv))}${part("Let me know either way", replies(cv))}</table>`);
}

const RENDERERS = { "s-front-page": tFrontPage, "s-menu": tMenu, "s-cover": tCover, "s-route": tRoute, "s-numbers": tNumbers, "s-guide": tGuide };
const renderStandout = (cv, id) => (RENDERERS[id] || tFrontPage)(cv || {}, palette(cv, id));

module.exports = { STANDOUT_TEMPLATES, PALETTES, palette, isStandout, renderStandout, figures, jobFor, opening, lines, edu, rowsOf, esc, mailto, contactLinks, firstName, said, FONT_DIR };
