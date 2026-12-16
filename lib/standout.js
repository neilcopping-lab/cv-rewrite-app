// The "Stand out" designs (Neil, 16 Dec 2026): a CV is a piece of marketing,
// so these are built to stop someone mid-pile. Six ideas you don't see on CVs.
//
// Each idea has a job to do, it isn't decoration:
//   - every section carries its plain name too, so nobody has to guess
//   - honest gaps get their own spot, with the person's plan to close them
//   - requirements and numbers are links: press one and it jumps to the job
//     that proves it
//   - the page ends with three one-press replies, so answering is easier than
//     ghosting
//
// PDF only, through WeasyPrint (lib/htmlToPdf.js). WeasyPrint 57 has no CSS
// grid or box shadows, so these use tables, floats, columns and drawn SVG.
// Same CV data as every other design. Nothing is invented.
const path = require("path");
const matchRow = require("./matchRow");
const { sentences } = require("./readability");

const STANDOUT_TEMPLATES = [
  { id: "s-front-page", name: "Front Page", description: "Your CV as a newspaper. You're the headline, your jobs are the stories, and honest gaps run as Corrections and clarifications." },
  { id: "s-menu", name: "The Menu", description: "Starters, mains and chef's specials. Made for hospitality, events and anyone with good taste. Gaps go under Allergens." },
  { id: "s-record", name: "The Album", description: "You as a record: cover art, liner notes and a track listing of your career. What you can't do yet is Not on this album." },
  { id: "s-route", name: "Route Map", description: "Your career as a journey, stop by stop, with planned works where you're still learning. Great for a career with twists in it." },
  { id: "s-numbers", name: "Big Numbers", description: "Your results, huge. Press a number and it jumps to the job behind it. For sales, marketing and operations." },
  { id: "s-manual", name: "Owner's Manual", description: "How to get the best out of you: what you do, what you've been tested on, a compatibility check and troubleshooting." },
].map((t) => ({ ...t, kind: "designer", tier: "standout", category: "Stand out" }));
const isStandout = (id) => STANDOUT_TEMPLATES.some((t) => t.id === id);

// ---------- helpers ----------
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const FONT_DIR = path.join(__dirname, "..", "fonts");
const FONTS = [["Anton", "anton", 400], ["Playfair", "playfair-display", 400], ["Playfair", "playfair-display", 900], ["Hanken", "hanken-grotesk", 400], ["Hanken", "hanken-grotesk", 700], ["Hanken", "hanken-grotesk", 900], ["Mono", "ibm-plex-mono", 400], ["Mono", "ibm-plex-mono", 700], ["Brush", "caveat-brush", 400]];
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
  if (h.introVideo) out.push(`<a href="${esc(href(h.introVideo))}">Watch me say hello</a>`);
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

// Three one-press replies. Ghosting should be harder than answering.
function replies(cv, label = "Three ways to reply. One press each.") {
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
.rb{display:inline-block;margin:0 6px 4px 0;padding:6px 13px;font-weight:700;font-size:9pt;border:1.6px solid currentColor}.rl{font-size:9pt;margin-bottom:6px}.replies{break-inside:avoid}.qt{break-inside:avoid;margin-bottom:11px}.w3t{break-inside:avoid}.w3t td{width:33.3%;padding-right:15px;font-size:9.3pt;line-height:1.4}.w3{display:block;font-size:17pt;line-height:1.2;font-weight:900;margin-bottom:3px}
.qn{font-size:9pt;margin-top:3px}
${css}</style></head><body>${body}</body></html>`;

// ---------- 1. Front Page ----------
function tFrontPage(cv) {
  const o = opening(cv), red = "#C4161C";
  const size = o.lead.length > 190 ? 20 : o.lead.length > 120 ? 25 : 31;
  const css = `@page{size:A4;margin:12mm 13mm 13mm;background:#F3F1EC;@bottom-center{content:"Page " counter(page) " of " counter(pages);font:8pt 'Hanken';color:#555}}
  .mast{font-family:'Playfair';font-weight:900;font-size:49pt;line-height:1;text-align:center;letter-spacing:-1px;padding-bottom:7px}
  .date{border-top:3px solid #111;border-bottom:1px solid #111;font-size:8.4pt;padding:4px 0}.date td{width:33%}.date td+td{text-align:center}.date td+td+td{text-align:right}
  .head{font-family:'Playfair';font-weight:900;font-size:${size}pt;line-height:1.1;margin:13px 0 10px;letter-spacing:-.3px}
  .lead td.l{width:60%;padding-right:15px}.lead td.r{border-left:1px solid #111;padding-left:15px}
  .stand{font-family:'Playfair';font-size:12.2pt;line-height:1.45}.by{font-size:8.6pt;margin:9px 0 2px}.by b{color:${red}}.by a{border-bottom:1px solid #999}
  h2{font-family:'Playfair';font-weight:900;font-size:15pt;border-top:3px solid #111;padding-top:5px;margin:15px 0 7px}h2 small{font-family:'Hanken';font-weight:400;font-size:8.4pt;color:#555;margin-left:7px}
  .lead h2{margin-top:0;border-top:0;padding-top:0}.br{margin-bottom:7px;font-size:9.2pt}.br b{color:${red}}
  .cols{columns:2;column-gap:18px;column-rule:1px solid #999}.st{break-inside:avoid;margin-bottom:12px}h3{font-family:'Playfair';font-weight:900;font-size:13pt;line-height:1.15}.when{font-size:8.6pt;color:#555;margin:2px 0 4px}
  .wire{background:#111;color:#fff;padding:11px 14px 5px;margin-top:13px;break-inside:avoid}.wire b{color:#FFD64A}.wire td{width:50%;padding:0 12px 7px 0;font-size:8.8pt;line-height:1.35}.wire .n{font-family:'Playfair';font-weight:900;font-size:19pt;line-height:1.1;color:#FFD64A;display:block}
  .corr{border:1.5px solid #111;padding:9px 12px;margin-top:12px}.corr h2{border:0;margin:0 0 5px;padding:0}.corr p{margin-bottom:6px;font-size:9.2pt;break-inside:avoid}
  .w3{font-family:'Playfair'}.fpq .qq{font-family:'Playfair';font-size:11.6pt;line-height:1.4}.replies{border-top:3px solid #111;margin-top:13px;padding-top:8px}.rl{font-family:'Playfair';font-weight:900;font-size:12.5pt}`;
  const figs = figures(cv, 4), honest = rowsOf(cv, "partial", "gap"), yes = rowsOf(cv, "strong");
  const body = `<div class="mast">The ${esc(lastName(cv))} Gazette</div>
  <div class="date"><table><tr><td>${esc(contacts(cv).location || "Special edition")}</td><td>${esc((cv.header && cv.header.targetRole) || "Special edition")}</td><td>Price: one reply</td></tr></table></div>
  <div class="head">${esc(o.lead || (cv.header && cv.header.name))}</div>
  <table class="lead"><tr><td class="l"><p class="stand">${esc(o.rest)}</p><p class="by"><b>${esc(cv.header && cv.header.name)}</b> &nbsp; ${contactLinks(cv).join(" &nbsp;|&nbsp; ")}</p>${figs.length > 1 ? `<div class="wire"><table>${pairs(figs).map((pr) => `<tr>${pr.map((f) => `<td><a href="#job-${f.job}"><span class="n">${esc(f.n)}</span>${esc(f.text)}</a></td>`).join("")}</tr>`).join("")}</table></div>` : ""}</td>
  <td class="r"><h2>In brief<small>Skills</small></h2>${(cv.skills || []).map((s) => `<p class="br"><b>${esc(s.skill)}.</b> ${esc(s.proof)}</p>`).join("")}</td></tr></table>
  <h2>The full story<small>Experience</small></h2><div class="cols">${(cv.experience || []).map((r, i) => `<div class="st" id="job-${i}"><h3>${esc(r.title)}</h3><p class="when">${esc([r.company, r.dates].filter(Boolean).join(", "))}</p>${bullets(r)}</div>`).join("")}</div>
  ${yes.length ? `<h2>You asked, he answered<small>How I match your advert</small></h2><div class="cols">${yes.map((m) => `<p class="br" style="break-inside:avoid">${proofLink(cv, m.proof, `<b>${esc(m.requirement)}.</b>`)} ${esc(m.proof)}</p>`).join("")}</div>`.replace("You asked, he answered", "You asked. Here's the answer") : ""}
  ${honest.length ? `<div class="corr"><h2>Corrections and clarifications<small>Where I'm not there yet, and what I'd do about it</small></h2>${honest.map((m) => `<p><b>${esc(m.requirement)}.</b> ${esc(matchRow.text(m))}</p>`).join("")}</div>` : ""}
  ${(cv.words || []).length ? `<h2>In three words<small>And why</small></h2><table class="w3t"><tr>${cv.words.map((w) => `<td><span class="w3">${esc(w.word)}</span>${esc(w.why)}</td>`).join("")}</tr></table>` : ""}
  ${said(cv).length ? `<h2>Word on the street<small>What people say about me</small></h2><div class="${said(cv).length > 1 ? "cols" : ""} fpq">${quotes(cv)}</div>` : ""}
  ${(cv.interests || []).length || edu(cv).length ? `<table style="margin-top:2px;break-inside:avoid"><tr style="break-inside:avoid"><td style="width:50%;padding-right:15px"><h2>Small ads<small>Outside work</small></h2>${(cv.interests || []).map((t) => `<p class="br">${esc(t)}</p>`).join("")}</td><td><h2>School report<small>Education</small></h2>${edu(cv).map((t) => `<p class="br">${esc(t)}</p>`).join("")}</td></tr></table>` : ""}
  ${replies(cv, "Letters to the editor")}`;
  return doc(cv, css, body);
}

// ---------- 2. The Menu ----------
function tMenu(cv) {
  const o = opening(cv), g = "#0E3B2E", p = "#F7C6CC";
  const css = `@page{size:A4;margin:12mm 18mm;background:${p}}body{color:${g}}
  .top{text-align:center}.name{font-family:'Brush';font-size:54pt;line-height:.95}.role{font-weight:700;font-size:11pt;margin:5px 0 4px}.ct{font-size:9pt}.ct a,.ct span{margin:0 7px}
  .am{font-family:'Playfair';font-size:13.4pt;line-height:1.45;text-align:center;margin:15px 14px 4px}
  h2{font-family:'Brush';font-weight:400;font-size:25pt;line-height:1;text-align:center;margin:15px 0 1px}.plain{text-align:center;font-size:8.8pt;margin-bottom:6px;break-after:avoid}
  .dish{break-inside:avoid;margin-bottom:7px}.dish .t{font-weight:900;font-size:11.4pt;line-height:1.25}.dish .d{font-size:9.6pt}.dots td{padding:0}.dots .pr{text-align:right;white-space:nowrap;font-weight:700;font-size:9.4pt}
  .two{columns:2;column-gap:24px}.sp{background:${g};color:${p};padding:13px 17px 9px;margin-top:17px;break-inside:avoid}.sp h2{margin-top:0}.sp td{padding:0 10px 4px 0;font-size:9.3pt}.sp .n{font-family:'Brush';font-size:27pt;line-height:1;display:block}
  .al{border:2px solid ${g};padding:11px 15px 6px;margin-top:17px;break-inside:avoid}.al h2{margin-top:0}.al p{margin-bottom:7px}.ok{break-inside:avoid;margin-bottom:6px}
  .w3{font-family:'Brush';font-weight:400;font-size:23pt}.qt{text-align:center;margin:0 22px 11px}.qq{font-family:'Playfair';font-size:11.8pt;line-height:1.4}.replies{text-align:center;margin-top:19px}.rl{font-family:'Brush';font-size:22pt;line-height:1}.rb{border-radius:30px}`;
  const figs = figures(cv, 4), honest = rowsOf(cv, "partial", "gap"), yes = rowsOf(cv, "strong");
  const h = (t, plain) => `<h2>${t}</h2><p class="plain">${plain}</p>`;
  const body = `<div class="top"><div class="name">${esc(cv.header && cv.header.name)}</div><div class="role">${esc(cv.header && cv.header.targetRole)}</div><div class="ct">${contactLinks(cv).join("")}</div></div>
  <p class="am">${esc(o.lead)} ${esc(o.rest)}</p>
  ${h("Starters", "What I'm good at")}<div class="two">${(cv.skills || []).map((s) => `<div class="dish"><div class="t">${esc(s.skill)}</div><div class="d">${esc(s.proof)}</div></div>`).join("")}</div>
  ${figs.length > 1 ? `<div class="sp">${h("Chef's specials", "Results. Press one to see where it was made")}<table><tr>${figs.map((f) => `<td><a href="#job-${f.job}"><span class="n">${esc(f.n)}</span>${esc(f.text)}</a></td>`).join("")}</tr></table></div>` : ""}
  ${h("Mains", "Experience, freshest first")}${(cv.experience || []).map((r, i) => `<div class="dish" id="job-${i}"><table class="dots"><tr><td><span class="t">${esc(r.title)}</span>${r.company ? ` <span class="d">at ${esc(r.company)}</span>` : ""}</td><td class="pr">${esc(r.dates)}</td></tr></table>${bullets(r, "d")}</div>`).join("")}
  ${yes.length ? `${h("Made to order", "You asked for it, here it is")}<div class="two">${yes.map((m) => `<p class="ok">${proofLink(cv, m.proof, `<b>${esc(m.requirement)}.</b>`)} ${esc(m.proof)}</p>`).join("")}</div>` : ""}
  ${(cv.words || []).length ? `${h("Tasting notes", "Me in three words, and why")}<table class="w3t"><tr>${cv.words.map((w) => `<td><span class="w3">${esc(w.word)}</span>${esc(w.why)}</td>`).join("")}</tr></table>` : ""}
  ${said(cv).length ? `${h("Reviews", "From people who've eaten here")}${quotes(cv)}` : ""}
  ${honest.length ? `<div class="al">${h("Allergens", "Things you should know before you order, and what I'd do about them")}${honest.map((m) => `<p><b>${esc(m.requirement)}.</b> ${esc(matchRow.text(m))}</p>`).join("")}</div>` : ""}
  ${(cv.interests || []).length ? `${h("Sides", "Outside work")}<div class="two">${cv.interests.map((t) => `<p class="ok">${esc(t)}</p>`).join("")}</div>` : ""}
  ${edu(cv).length ? `${h("Trained in the kitchens of", "Education")}<p style="text-align:center">${edu(cv).map(esc).join("<br>")}</p>` : ""}
  ${replies(cv, "Ready to order?")}`;
  return doc(cv, css, body);
}

// ---------- 3. The Album ----------
function tRecord(cv) {
  const o = opening(cv), k = "#15110F", c = "#FF5A1F", b = "#2B3BFF", w = "#FFF7EC";
  const rings = Array.from({ length: 17 }, (_, i) => `<circle cx="300" cy="300" r="${118 + i * 10}" fill="none" stroke="#fff" stroke-opacity="${i % 4 === 0 ? ".3" : ".12"}" stroke-width="1.1"/>`).join("");
  const disc = `<svg class="disc" viewBox="0 0 600 600" width="430" height="430"><circle cx="300" cy="300" r="296" fill="${k}"/>${rings}<circle cx="300" cy="300" r="104" fill="${b}"/><circle cx="300" cy="300" r="13" fill="${c}"/></svg>`;
  const name = String((cv.header && cv.header.name) || "").toUpperCase().split(/\s+/);
  const longest = Math.max(1, ...name.map((x) => x.length)), size = Math.min(104, Math.round(560 / longest));
  const css = `@page{size:A4;margin:11mm 15mm;background:${w}}@page:first{margin:0}body{color:${k}}
  .cover{background:${c};height:138mm;position:relative;overflow:hidden}.disc{position:absolute;right:-96px;top:46px}.nm{position:absolute;left:15mm;top:13mm;font-family:'Anton';font-size:${size}pt;line-height:1.06;color:${w}}.nm div{white-space:nowrap}
  .sub{position:absolute;left:15mm;bottom:12mm;font-weight:900;font-size:15pt;color:${k};max-width:105mm;line-height:1.2}
  .liner{padding:8mm 16mm 0}.liner p{font-size:11.6pt;line-height:1.48}.liner .q{font-weight:900;font-size:18pt;line-height:1.24;margin-bottom:8px}.ct{margin-top:10px;font-size:9.2pt;font-weight:700}.ct a,.ct span{margin-right:13px}
  h2{font-family:'Anton';font-weight:400;font-size:21pt;line-height:1.1;margin:13px 0 2px;color:${b}}h2:first-child{margin-top:0}h2 small{font-family:'Hanken';font-weight:700;font-size:9pt;color:${k};margin-left:8px}
  .tr{break-inside:avoid;border-top:1.6px solid ${k};padding:6px 0 3px}.tr td.n{width:35px;font-family:'Anton';font-size:17pt;line-height:1;color:${c}}.tr .t{font-weight:900;font-size:11.4pt}.tr td.d{width:112px;text-align:right;font-weight:700;font-size:8.8pt}.tr ul{margin-top:4px}
  .hits{page-break-before:avoid}.hit{break-inside:avoid;display:inline-block;width:48%;margin:0 1.5% 8px 0;vertical-align:top}.hit .n{font-family:'Anton';font-size:21pt;line-height:1.15;color:${c};display:block}.s{break-inside:avoid;margin-bottom:7px}
  .two{columns:2;column-gap:22px}.no{background:${b};color:${w};padding:13px 17px 7px;margin-top:17px;break-inside:avoid}.no h2{color:${w};margin-top:0}.no h2 small{color:${w}}.no p{margin-bottom:7px}
  .w3{font-family:'Anton';font-weight:400;font-size:21pt;color:${c}}.qq{font-weight:900;font-size:12.6pt;line-height:1.35}.replies{margin-top:19px}.rl{font-family:'Anton';font-size:18pt}.rb{background:${k};color:${w};border-color:${k}}`;
  const figs = figures(cv, 4), honest = rowsOf(cv, "partial", "gap"), yes = rowsOf(cv, "strong");
  const body = `<div class="cover">${disc}<div class="nm">${name.map((x) => `<div>${esc(x)}</div>`).join("")}</div><div class="sub">${esc(cv.header && cv.header.targetRole)}</div></div>
  <div class="liner"><p class="q">${esc(o.lead)}</p><p>${esc(o.rest)}</p><div class="ct">${contactLinks(cv).join("")}</div>${figs.length > 1 && (o.lead + o.rest).length < 620 ? `<h2 style="margin-top:17px">Greatest hits<small>Press one to play the track</small></h2><div class="hits">${figs.map((f) => `<a class="hit" href="#job-${f.job}"><span class="n">${esc(f.n)}</span>${esc(f.text)}</a>`).join("")}</div>` : ""}</div>
  <div style="page-break-before:always"></div>
  <h2>Track listing<small>Experience</small></h2>${(cv.experience || []).map((r, i) => `<div class="tr" id="job-${i}"><table><tr><td class="n">${i + 1}</td><td><span class="t">${esc(r.title)}</span>${r.company ? ` ${esc(r.company)}` : ""}${bullets(r)}</td><td class="d">${esc(r.dates)}</td></tr></table></div>`).join("")}
  <h2>What I play<small>Skills</small></h2><div class="two">${(cv.skills || []).map((s) => `<p class="s"><b>${esc(s.skill)}.</b> ${esc(s.proof)}</p>`).join("")}</div>
  ${yes.length ? `<h2>Requests<small>You asked for these</small></h2><div class="two">${yes.map((m) => `<p class="s">${proofLink(cv, m.proof, `<b>${esc(m.requirement)}.</b>`)} ${esc(m.proof)}</p>`).join("")}</div>` : ""}
  ${(cv.words || []).length ? `<h2>Genre<small>Me in three words, and why</small></h2><table class="w3t"><tr>${cv.words.map((w) => `<td><span class="w3">${esc(w.word)}</span>${esc(w.why)}</td>`).join("")}</tr></table>` : ""}
  ${said(cv).length ? `<h2>What the critics said<small>People I've worked with</small></h2>${quotes(cv)}` : ""}
  ${honest.length ? `<div class="no"><h2>Not on this album<small>What I haven't done yet, and what I'd do about it</small></h2>${honest.map((m) => `<p><b>${esc(m.requirement)}.</b> ${esc(matchRow.text(m))}</p>`).join("")}</div>` : ""}
  ${(cv.interests || []).length ? `<h2>B-sides<small>Outside work</small></h2><div class="two">${cv.interests.map((t) => `<p class="s">${esc(t)}</p>`).join("")}</div>` : ""}
  ${edu(cv).length ? `<h2>Studio time<small>Education</small></h2>${edu(cv).map((t) => `<p class="s">${esc(t)}</p>`).join("")}` : ""}
  ${replies(cv, "Book the gig")}`;
  return doc(cv, css, body);
}

// ---------- 4. Route Map ----------
function tRoute(cv) {
  const o = opening(cv), navy = "#101B4B", line = "#E6007E", y = "#FFD400";
  const css = `@page{size:A4;margin:14mm 15mm;background:#fff}body{color:${navy}}
  .hd{background:${navy};color:#fff;padding:17px 20px;margin-bottom:13px}.hd .n{font-weight:900;font-size:34pt;line-height:1.02;letter-spacing:-.8px}.hd .r{font-weight:700;font-size:11.5pt;color:${y};margin:4px 0 8px}.hd a,.hd span{margin-right:13px;font-size:9.2pt}
  .op{font-size:12pt;line-height:1.5}.op b{font-weight:900;font-size:14.5pt;line-height:1.3;display:block;margin-bottom:5px}
  h2{font-weight:900;font-size:16pt;margin:18px 0 7px}h2 small{font-weight:400;font-size:9pt;margin-left:8px}
  .stop{break-inside:avoid}.stop td.w{width:104px;text-align:right;padding:3px 13px 0 0;font-weight:700;font-size:8.8pt}.stop td.l{width:30px;position:relative;padding:0;background:linear-gradient(to right,#fff 9px,${line} 9px,${line} 18px,#fff 18px)}.stop:last-child td.l{background:none}.stop td.b{padding:0 0 13px 11px}
  .bar{display:none}.dot{position:absolute;left:2px;top:1px;width:23px;height:23px;border-radius:50%;background:#fff;border:5px solid ${navy}}.sm .dot{left:5px;top:4px;width:17px;height:17px;border-width:4px}.gapstop td.l{background:repeating-linear-gradient(to bottom,#fff 0,#fff 7px,transparent 7px,transparent 14px),linear-gradient(to right,#fff 9px,${line} 9px,${line} 18px,#fff 18px)}
  .stop .t{font-weight:900;font-size:11.6pt;line-height:1.3}.here{background:${y};font-weight:900;font-size:8.4pt;padding:2px 8px;margin-left:7px}.stop ul{margin-top:3px}
  .two{columns:2;column-gap:22px}.s{break-inside:avoid;margin-bottom:7px}.works{background:${y};padding:13px 17px 7px;margin-top:15px;break-inside:avoid}.works h2{margin-top:0}.works p{margin-bottom:7px}
  .qt{border-left:7px solid ${line};padding-left:13px}.qq{font-size:11.4pt;line-height:1.45}.replies{margin-top:17px}.rl{font-weight:900;font-size:13pt}.rb{background:${navy};color:#fff;border-color:${navy};border-radius:30px}`;
  const honest = rowsOf(cv, "partial", "gap"), yes = rowsOf(cv, "strong");
  const jobs = cv.experience || [];
  const now = (r) => /present|now|current|to date|today/i.test(String(r.dates || ""));
  const stops = jobs.map((r, i) => {
    const brk = !r.company && /break/i.test(r.title || "");
    return `<div class="stop ${lines(r).length > 1 ? "" : "sm"} ${brk ? "gapstop" : ""}" id="job-${i}"><table><tr><td class="w">${esc(r.dates)}</td><td class="l"><div class="dot"></div></td><td class="b"><span class="t">${esc(r.title)}</span>${r.company ? ` ${esc(r.company)}` : ""}${now(r) ? '<span class="here">You are here</span>' : ""}${bullets(r)}</td></tr></table></div>`;
  }).join("");
  const body = `<div class="hd"><div class="n">${esc(cv.header && cv.header.name)}</div><div class="r">${esc(cv.header && cv.header.targetRole)}</div>${contactLinks(cv).join("")}</div>
  <p class="op"><b>${esc(o.lead)}</b>${esc(o.rest)}</p>
  <h2>The route so far<small>Experience, newest first</small></h2>
  <div class="line"><div class="stop first"><table><tr><td class="w">Next stop</td><td class="l"><div class="dot" style="background:${y}"></div></td><td class="b"><span class="t">Yours, I hope</span></td></tr></table></div>
  ${stops}</div>
  ${(cv.skills || []).length ? `<h2>What I carry with me<small>Skills</small></h2><div class="two">${cv.skills.map((s) => `<p class="s"><b>${esc(s.skill)}.</b> ${esc(s.proof)}</p>`).join("")}</div>` : ""}
  ${yes.length ? `<h2>Good service<small>Where I match your advert</small></h2><div class="two">${yes.map((m) => `<p class="s">${proofLink(cv, m.proof, `<b>${esc(m.requirement)}.</b>`)} ${esc(m.proof)}</p>`).join("")}</div>` : ""}
  ${(cv.words || []).length ? `<h2>How I travel<small>Me in three words, and why</small></h2><table class="w3t"><tr>${cv.words.map((w) => `<td><span class="w3">${esc(w.word)}</span>${esc(w.why)}</td>`).join("")}</tr></table>` : ""}
  ${said(cv).length ? `<h2>From fellow passengers<small>What people say about me</small></h2>${quotes(cv)}` : ""}
  ${honest.length ? `<div class="works"><h2>Planned works<small>What I'm still building, and how</small></h2>${honest.map((m) => `<p><b>${esc(m.requirement)}.</b> ${esc(matchRow.text(m))}</p>`).join("")}</div>` : ""}
  ${(cv.interests || []).length ? `<h2>Scenic detours<small>Outside work</small></h2><div class="two">${cv.interests.map((t) => `<p class="s">${esc(t)}</p>`).join("")}</div>` : ""}
  ${edu(cv).length ? `<h2>Where I trained<small>Education</small></h2>${edu(cv).map((t) => `<p class="s">${esc(t)}</p>`).join("")}` : ""}
  ${replies(cv, "Change here")}`;
  return doc(cv, css, body);
}

// ---------- 5. Big Numbers ----------
function tNumbers(cv) {
  const o = opening(cv), y = "#FFDD00", k = "#0B0B0B";
  const figs = figures(cv, 5), big = figs.slice(0, 1)[0], rest = figs.slice(1);
  const css = `@page{size:A4;margin:14mm 15mm;background:#fff}@page:first{background:${y}}body{color:${k}}
  .nm{font-family:'Anton';font-size:30pt;line-height:1.1}.r{font-weight:900;font-size:11.5pt}.ct{font-size:9.2pt;margin-top:4px}.ct a,.ct span{margin-right:13px}
  .op{font-size:11.4pt;line-height:1.48;margin:13px 0 0}.op b{font-weight:900}
  .huge{display:block;font-family:'Anton';font-size:158pt;line-height:1.08;margin:9px 0 0 -4px;letter-spacing:-2px}.cap{font-weight:900;font-size:17pt;line-height:1.25;max-width:130mm}
  .ns td{width:50%;padding:13px 17px 0 0}.ns .n{font-family:'Anton';font-size:57pt;line-height:1.1;display:block}.ns .c{font-size:10.6pt;font-weight:700;border-top:3px solid ${k};padding-top:5px;display:block}
  h2{font-family:'Anton';font-weight:400;font-size:23pt;margin:17px 0 5px}h2 small{font-family:'Hanken';font-weight:700;font-size:9pt;margin-left:8px}
  .j{break-inside:avoid;margin-bottom:11px}.j .t{font-weight:900;font-size:11.4pt}.j .d{font-weight:700;font-size:8.8pt;background:${y};padding:1px 7px;margin-left:6px}.j ul{margin-top:3px}
  .m td{padding:6px 10px 6px 0;border-top:1.5px solid ${k};font-size:9.4pt}.m tr{break-inside:avoid}.m td.a{width:56px;font-family:'Anton';font-size:12pt;line-height:1.2}.m td.q{width:155px;font-weight:900}.gap td.a{background:${y};padding-left:6px}
  .two{columns:2;column-gap:22px}.s{break-inside:avoid;margin-bottom:7px}.w3{font-family:'Anton';font-weight:400;font-size:24pt}.qq{font-weight:900;font-size:12.4pt;line-height:1.35}.replies{margin-top:17px}.rl{font-family:'Anton';font-size:17pt}.rb{background:${k};color:${y};border-color:${k}}`;
  const order = [...rowsOf(cv, "strong"), ...rowsOf(cv, "partial"), ...rowsOf(cv, "gap")];
  const body = `<div class="nm">${esc(cv.header && cv.header.name)}</div><div class="r">${esc(cv.header && cv.header.targetRole)}</div><div class="ct">${contactLinks(cv).join("")}</div>
  <p class="op"><b>${esc(o.lead)}</b> ${esc(o.rest)}</p>
  ${big ? `<a href="#job-${big.job}"><span class="huge" style="font-size:${big.n.length > 5 ? 130 : 196}pt">${esc(big.n)}</span><div class="cap">${esc(big.text)}</div></a>` : ""}
  ${rest.length ? `<table class="ns">${pairs(rest).map((pr) => `<tr>${pr.map((f) => `<td><a href="#job-${f.job}"><span class="n">${esc(f.n)}</span><span class="c">${esc(f.text)}</span></a></td>`).join("")}${pr.length < 2 ? "<td></td>" : ""}</tr>`).join("")}</table>` : ""}
  <div style="page-break-before:always"></div>
  <h2 style="margin-top:0">Where the numbers come from<small>Experience</small></h2>${(cv.experience || []).map((r, i) => `<div class="j" id="job-${i}"><span class="t">${esc(r.title)}</span>${r.company ? ` ${esc(r.company)}` : ""}${r.dates ? `<span class="d">${esc(r.dates)}</span>` : ""}${bullets(r)}</div>`).join("")}
  ${(cv.skills || []).length ? `<h2>How I got them<small>Skills</small></h2><div class="two">${cv.skills.map((s) => `<p class="s"><b>${esc(s.skill)}.</b> ${esc(s.proof)}</p>`).join("")}</div>` : ""}
  ${order.length ? `<h2>Me against your advert<small>Straight answers, gaps included</small></h2><table class="m">${order.map((m) => `<tr class="${matchRow.status(m) === "strong" ? "" : "gap"}"><td class="a">${matchRow.label(m)}</td><td class="q" style="padding-left:9px">${proofLink(cv, m.proof, esc(m.requirement))}</td><td>${esc(m.proof)}${m.plan ? ` <b>How I'd close it:</b> ${esc(m.plan)}` : ""}</td></tr>`).join("")}</table>` : ""}
  ${(cv.words || []).length ? `<h2>Three words<small>And why</small></h2><table class="w3t"><tr>${cv.words.map((w) => `<td><span class="w3">${esc(w.word)}</span>${esc(w.why)}</td>`).join("")}</tr></table>` : ""}
  ${said(cv).length ? `<h2>Don't take my word for it<small>People I've worked with</small></h2>${quotes(cv)}` : ""}
  ${(cv.interests || []).length ? `<h2>Things you can't count<small>Outside work</small></h2><div class="two">${cv.interests.map((t) => `<p class="s">${esc(t)}</p>`).join("")}</div>` : ""}
  ${edu(cv).length ? `<h2>Education</h2>${edu(cv).map((t) => `<p class="s">${esc(t)}</p>`).join("")}` : ""}
  ${replies(cv, "One reply. That's the number I want next.")}`;
  return doc(cv, css, body);
}

// ---------- 6. Owner's Manual ----------
function tManual(cv) {
  const o = opening(cv), b = "#0A35E0", pale = "#E9EEFF";
  const css = `@page{size:A4;margin:12mm 16mm 14mm;background:#fff;@bottom-left{content:"${esc((cv.header && cv.header.name) || "").replace(/"/g, "")}";font:7.6pt 'Mono';color:${b}}@bottom-right{content:counter(page) "/" counter(pages);font:7.6pt 'Mono';color:${b}}}body{color:#10131F}
  .cv{border:2.4px solid ${b};padding:17px 20px 15px;color:${b}}.cv .k{font-family:'Mono';font-size:9.4pt}.cv .n{font-family:'Mono';font-weight:700;font-size:31pt;line-height:1.08;margin:5px 0;letter-spacing:-1.6px}.cv .r{font-weight:700;font-size:11pt}.cv .ct{font-size:9.2pt;margin-top:7px}.cv .ct a,.cv .ct span{margin-right:13px}
  h2{font-family:'Mono';font-weight:700;font-size:13.4pt;color:${b};margin:18px 0 7px;border-bottom:2.4px solid ${b};padding-bottom:4px;letter-spacing:-.4px}h2 small{font-family:'Hanken';font-weight:400;font-size:9pt;margin-left:8px;letter-spacing:0}
  .q{font-weight:900;font-size:14pt;line-height:1.3;margin-bottom:5px}.o{font-size:11pt;line-height:1.5}
  .sp td{padding:6px 10px 6px 0;border-bottom:1px solid #B9C5FF}.sp tr{break-inside:avoid}.sp td.h{width:168px;font-weight:900}.sp td.a{width:74px;font-family:'Mono';font-weight:700;font-size:9pt;color:${b}}
  .j{break-inside:avoid;margin-bottom:11px}.j .t{font-weight:900;font-size:11.2pt}.j .d{font-family:'Mono';font-size:8.4pt;color:${b};margin-bottom:3px}
  .warn{background:${pale};border-left:9px solid ${b};padding:11px 15px 6px;margin-top:15px;break-inside:avoid}.warn .wt{font-family:'Mono';font-weight:700;font-size:11.4pt;color:${b};margin-bottom:5px}.warn p{margin-bottom:7px}
  .two{columns:2;column-gap:22px}.s{break-inside:avoid;margin-bottom:6px}.w3{font-family:'Mono';font-size:13pt;color:${b}}.qq{font-size:11pt;line-height:1.45}.replies{margin-top:5px;color:${b}}.rl{font-size:10pt;color:#10131F}.rb{font-family:'Mono';font-size:8.8pt}`;
  const honest = rowsOf(cv, "partial", "gap"), yes = rowsOf(cv, "strong"); let n = 0;
  const h = (t, s) => `<h2>${++n}. ${t}<small>${s}</small></h2>`;
  const body = `<div class="cv"><div class="k">Owner's manual. Please read before first use.</div><div class="n">${esc(cv.header && cv.header.name)}</div><div class="r">${esc(cv.header && cv.header.targetRole)}</div><div class="ct">${contactLinks(cv).join("")}</div></div>
  ${h("What's in the box", "About me")}<p class="q">${esc(o.lead)}</p><p class="o">${esc(o.rest)}</p>
  ${(cv.skills || []).length ? `${h("What it does", "Skills")}<table class="sp">${cv.skills.map((s) => `<tr><td class="h">${esc(s.skill)}</td><td>${esc(s.proof)}</td></tr>`).join("")}</table>` : ""}
  ${yes.length ? `${h("Compatibility check", "Tested against your advert. Press a line to see the proof")}<table class="sp">${yes.map((m) => `<tr><td class="a">Yes</td><td class="h">${proofLink(cv, m.proof, esc(m.requirement))}</td><td>${esc(m.proof)}</td></tr>`).join("")}</table>` : ""}
  ${honest.length ? `<div class="warn"><div class="wt">Not included, upgrade available</div>${honest.map((m) => `<p><b>${esc(m.requirement)}.</b> ${esc(matchRow.text(m))}</p>`).join("")}</div>` : ""}
  ${h("Tested in real conditions", "Experience")}${(cv.experience || []).map((r, i) => `<div class="j" id="job-${i}"><div class="t">${esc([r.title, r.company].filter(Boolean).join(", "))}</div><div class="d">${esc(r.dates)}</div>${bullets(r)}</div>`).join("")}
  ${(cv.words || []).length ? `${h("Key features", "Me in three words, and why")}<table class="w3t"><tr>${cv.words.map((w) => `<td><span class="w3">${esc(w.word)}</span>${esc(w.why)}</td>`).join("")}</tr></table>` : ""}
  ${said(cv).length ? `${h("Customer reviews", "What people say about me")}${quotes(cv)}` : ""}
  ${(cv.interests || []).length ? `${h("Runs best on", "Outside work")}<div>${cv.interests.map((t) => `<p class="s">${esc(t)}</p>`).join("")}</div>` : ""}
  ${edu(cv).length ? `${h("Certificates", "Education")}${edu(cv).map((t) => `<p class="s">${esc(t)}</p>`).join("")}` : ""}
  ${contacts(cv).email ? `${h("Troubleshooting", "How to reach me")}${replies(cv, "Nothing happening? Press one of these. It restarts the conversation every time.")}` : ""}`;
  return doc(cv, css, body);
}

const RENDERERS = { "s-front-page": tFrontPage, "s-menu": tMenu, "s-record": tRecord, "s-route": tRoute, "s-numbers": tNumbers, "s-manual": tManual };
const renderStandout = (cv, id) => (RENDERERS[id] || tFrontPage)(cv || {});

module.exports = { STANDOUT_TEMPLATES, isStandout, renderStandout, figures, jobFor, opening, lines, edu, rowsOf, esc, mailto, contactLinks, firstName, said, FONT_DIR };
