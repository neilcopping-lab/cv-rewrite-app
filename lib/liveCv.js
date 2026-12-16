// The Live CV (Neil, 16 Dec 2026): the same CV as a web page in one file.
// Five things a CV can't normally do, each there because it helps someone:
//
//   Seven seconds   Plays itself in 7.4 seconds, the length of a recruiter's
//                   average first look (Ladders eye-tracking study, 2018).
//   Read me blind   One press hides the name, dates, place and schools, so the
//                   reader judges what the person can do.
//   Against your job  Every requirement, answered straight, gaps included, with
//                   a jump to the job that proves it.
//   Build my interview  Press "Add to interview" on anything and it writes the
//                   agenda, ready to email.
//   No ghosting     Yes, not yet and no, each one press.
//
// No tracking, nothing loaded from anywhere else, nothing sent or stored: it
// works offline, straight from an email attachment or a memory stick.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const matchRow = require("./matchRow");
const { figures, jobFor, opening, lines, edu, esc, mailto, contactLinks, firstName, said, palette, FONT_DIR } = require("./standout");

const b64 = (f) => fs.readFileSync(path.join(FONT_DIR, f)).toString("base64");
let _fonts;
const fonts = () => (_fonts = _fonts || [["Hanken", "hanken-grotesk", 400], ["Hanken", "hanken-grotesk", 700], ["Hanken", "hanken-grotesk", 900]]
  .map(([f, n, w]) => `@font-face{font-family:'${f}';font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${b64(`${n}-latin-${w}-normal.woff2`)}) format('woff2')}`).join(""));

const CSS = `
:root{--ink:#1A1D23;--paper:#fff;--rule:#CDD2DA}
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:20px}body{margin:0;font-family:Hanken,system-ui,sans-serif;font-size:18px;line-height:1.5;color:var(--ink);background:var(--paper);padding-bottom:110px}
a{color:inherit}h1,h2,h3,p,ul{margin:0}ul{padding:0;list-style:none}button,.btn{font:inherit;font-weight:700;cursor:pointer;border-radius:999px;border:2px solid currentColor;background:none;color:inherit;padding:11px 20px;text-decoration:none;display:inline-block;line-height:1.2}
:focus-visible{outline:4px solid #FF7A00;outline-offset:3px}.in{max-width:1060px;margin:0 auto;padding:0 28px}
header{background:var(--deep);color:#fff;padding:54px 0 48px}h1{font-weight:900;letter-spacing:-.02em;font-size:clamp(44px,8.4vw,104px);line-height:1.02;overflow-wrap:anywhere}
.role{font-weight:700;font-size:20px;margin-top:10px}.lead{font-weight:700;font-size:clamp(23px,2.9vw,33px);line-height:1.2;margin:30px 0 14px;max-width:24em;text-wrap:balance}.rest{font-size:20px;max-width:38em}
.ct{display:flex;flex-wrap:wrap;gap:6px 22px;margin-top:22px;font-weight:700}.go{display:flex;flex-wrap:wrap;gap:12px;margin-top:30px}.lime{background:#fff;color:var(--deep);border-color:#fff}
h2{font-weight:900;letter-spacing:-.02em;color:var(--vio);font-size:clamp(27px,3.3vw,38px);line-height:1.15;margin:64px 0 8px;text-wrap:balance}.sub{max-width:38em;margin-bottom:24px}
.match{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:26px;align-items:start}.rq{display:flex;width:100%;gap:14px;align-items:center;text-align:left;border-radius:0;border:0;border-top:1px solid var(--rule);padding:14px 8px 14px 0}.rq:last-child{border-bottom:1px solid var(--rule)}.rq[aria-pressed=true]{background:var(--mist);padding-left:12px}
.pill{flex:none;width:78px;text-align:center;font-size:14px;font-weight:900;padding:4px 0;border-radius:999px;background:var(--vio);color:#fff}.pill.partial{background:#fff;color:var(--ink);box-shadow:inset 0 0 0 2px var(--ink)}.pill.gap{background:var(--ink);color:#fff}
.ans{background:var(--mist);padding:26px 28px;position:sticky;top:20px;min-height:230px}.ans h3{font-weight:900;font-size:25px;line-height:1.2;margin-bottom:10px}.ans .plan{margin-top:14px;padding-top:14px;border-top:2px solid var(--rule)}.ans .row{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}
.nums{display:grid;grid-template-columns:repeat(auto-fit,minmax(215px,1fr));gap:30px 26px}.num{text-decoration:none;display:block}.num b{display:block;font-weight:900;letter-spacing:-.02em;font-size:52px;line-height:1.15;color:var(--vio)}.num:hover span{text-decoration:underline}
.job{border-top:1px solid var(--rule);padding:22px 0 24px;display:grid;grid-template-columns:190px minmax(0,1fr);gap:6px 28px;transition:background .5s}.job h3{font-weight:900;font-size:23px;line-height:1.25}.job .co{font-weight:700}.job .dt{font-weight:700;font-size:16px;padding-top:4px}.job.hit{background:var(--mist);box-shadow:-14px 0 0 var(--mist),14px 0 0 var(--mist)}
.ln{display:flex;gap:14px;justify-content:space-between;align-items:flex-start;margin-top:10px}.ln.win{font-weight:700}.ask{flex:none;font-size:14px;padding:6px 13px;border-color:var(--rule);color:var(--vio)}.ask:hover{border-color:var(--vio)}.ask[aria-pressed=true]{background:var(--vio);border-color:var(--vio);color:#fff}
.sk{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:26px 30px}.sk h3{font-weight:900;font-size:20px;margin-bottom:3px}.sk .ask{margin-top:10px}.pl li{margin-bottom:8px;max-width:44em}
.wd h3{font-weight:900;letter-spacing:-.02em;font-size:24px;line-height:1.25;color:var(--deep)}
.say figure{margin:0 0 34px;max-width:46em}.say blockquote{margin:0 0 10px;font-weight:700;font-size:clamp(19px,2.1vw,25px);line-height:1.3;color:var(--vio)}
.end{background:var(--deep);color:#fff;margin-top:80px;padding:54px 0 60px}.end h2{margin-top:0}.end .go{margin-top:22px}
.tray{position:fixed;left:0;right:0;bottom:0;background:var(--mist);color:var(--ink);transform:translateY(110%);transition:transform .25s;z-index:5;box-shadow:0 -1px 0 var(--rule)}.tray.on{transform:none}.tray .in{display:flex;gap:14px;align-items:center;justify-content:space-between;padding-top:13px;padding-bottom:13px;flex-wrap:wrap}.tray .btn{background:var(--deep);color:#fff;border-color:var(--deep)}
.blindbar{display:none;background:var(--mist);font-weight:700;padding:12px 0}.blind .blindbar{display:block}.blind .id{visibility:hidden;position:relative}.blind .id:after{content:"Hidden";visibility:visible;position:absolute;left:0;top:0;background:var(--ink);color:#fff;font-size:15px;font-family:Hanken,sans-serif;text-transform:none;letter-spacing:0;font-weight:700;line-height:1.3;padding:4px 12px}.blind h1.id:after{font-size:clamp(30px,6vw,70px);padding:6px 24px;top:12%}
.seven{position:fixed;inset:0;z-index:10;background:var(--deep);color:#fff;display:none;flex-direction:column;justify-content:center;padding:8vw}.seven.on{display:flex}.card{display:none}.card.on{display:block}.card .big{font-weight:900;letter-spacing:-.03em;font-size:clamp(54px,11vw,150px);line-height:1.06;overflow-wrap:anywhere}.card p{font-weight:700;font-size:clamp(22px,3vw,38px);line-height:1.22;max-width:24em;margin-top:14px}.card small{display:block;font-size:17px;margin-top:22px}
.bar{position:absolute;left:0;top:0;height:13px;width:0;background:#fff}.sv{position:absolute;right:26px;top:34px;display:flex;gap:10px}
.preview{background:var(--ink);color:#fff;text-align:center;font-weight:700;padding:9px 16px;font-size:16px}
@media(max-width:760px){body{font-size:17px}.match,.job{grid-template-columns:minmax(0,1fr)}.ans{position:static;min-height:0}.ln{flex-direction:column;gap:8px}.in{padding:0 20px}h2{margin-top:56px}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}.tray,.job{transition:none}}
@media print{body{font-size:11pt;padding:0}header,.end{background:#fff;color:#000;padding:0}.role{color:#000}h1{font-size:44pt}h2{font-size:20pt;margin:18pt 0 4pt}.go,.ask,.tray,.seven,.blindbar,.ans,.preview{display:none!important}.match{display:block}.rq{display:none}.printm{display:block!important}}
.printm{display:none}`;

// Runs in the reader's browser. Reads everything from the page itself.
const JS = `(function(){
var d=document,$=function(s,r){return (r||d).querySelector(s)},$$=function(s,r){return [].slice.call((r||d).querySelectorAll(s))};
var calm=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
var say=function(t){$("#say").textContent=t};
function jump(id){var j=d.getElementById(id);if(!j)return;j.scrollIntoView({behavior:calm?"auto":"smooth",block:"center"});$$(".job.hit").forEach(function(x){x.classList.remove("hit")});j.classList.add("hit");j.setAttribute("tabindex","-1");j.focus({preventScroll:true});setTimeout(function(){j.classList.remove("hit")},2600)}
d.addEventListener("click",function(e){var a=e.target.closest("[data-jump]");if(a){e.preventDefault();jump(a.getAttribute("data-jump"))}});
var rq=$$(".rq"),ans=$("#ans");
function show(b){rq.forEach(function(x){x.setAttribute("aria-pressed",x===b?"true":"false")});ans.innerHTML=$("#t"+b.getAttribute("data-i")).innerHTML;if(blind)scrub(ans,true)}
rq.forEach(function(b){b.addEventListener("click",function(){show(b);if(innerWidth<=760)ans.scrollIntoView({behavior:calm?"auto":"smooth",block:"start"})})});
var picked=[];
function tray(){var n=picked.length;$(".tray").classList.toggle("on",n>0);$("#tn").textContent=n===1?"1 thing to talk about":n+" things to talk about";var m=$("#tm");if(m){var f=m.getAttribute("data-first");m.href="mailto:"+m.getAttribute("data-to")+"?subject="+encodeURIComponent("Let's meet. Here's what I'd like to hear about")+"&body="+encodeURIComponent("Hi "+f+",\\n\\nI've read your CV and I'd like to meet. I'd love to hear more about:\\n\\n"+picked.map(function(t,i){return (i+1)+". "+t}).join("\\n")+"\\n\\nAre you free on ")}}
d.addEventListener("click",function(e){var b=e.target.closest(".ask");if(!b)return;var t=b.getAttribute("data-ask"),i=picked.indexOf(t);if(i<0)picked.push(t);else picked.splice(i,1);$$(".ask").forEach(function(x){var on=picked.indexOf(x.getAttribute("data-ask"))>=0;x.setAttribute("aria-pressed",on?"true":"false");x.textContent=on?"Added":"Add to interview"});tray();say(i<0?"Added to your interview":"Taken off your interview")});
var blind=false,kept=[],names=JSON.parse($("#nm").textContent);
function scrub(root,on){if(on){var w=d.createTreeWalker(root,NodeFilter.SHOW_TEXT),n,l=[];while(n=w.nextNode())if(!n.parentNode.closest("script,template,.id,.blindbar"))l.push(n);l.forEach(function(x){var t=x.nodeValue;names.forEach(function(a){t=t.split(a).join("[name]")});t=t.replace(/\\b(19|20)\\d\\d\\b/g,"[year]");if(t!==x.nodeValue){kept.push([x,x.nodeValue]);x.nodeValue=t}})}else{kept.forEach(function(k){k[0].nodeValue=k[1]});kept=[]}}
$("#blind").addEventListener("click",function(){blind=!blind;d.body.classList.toggle("blind",blind);scrub($("main"),blind);scrub($("header"),blind);this.textContent=blind?"Show everything":"Hide my name";this.setAttribute("aria-pressed",blind?"true":"false");d.title=blind?"CV, name hidden":this.getAttribute("data-title");say(blind?"Name, dates, place and schools are hidden":"Everything is showing again")});
$("#unblind").addEventListener("click",function(){$("#blind").click();$("#blind").focus()});
var sv=$(".seven"),cards=$$(".card",sv),bar=$(".bar",sv),T=7400,at=0,last=0,on=false,paused=false,ends=[0.31,0.66,1];
function draw(){var p=Math.min(1,at/T),k=0;while(k<ends.length-1&&p>=ends[k])k++;var i=p>=1?3:k;cards.forEach(function(c,j){c.classList.toggle("on",j===i)});bar.style.width=(p*100)+"%";if(p>=1){$("#pause").style.display="none";$("#more").focus();return false}return true}
function tick(t){if(!on)return;if(last&&!paused)at+=t-last;last=t;if(draw())requestAnimationFrame(tick)}
$("#play").addEventListener("click",function(){if(blind)$("#blind").click();at=0;last=0;on=true;paused=false;$("#pause").style.display="";$("#pause").textContent="Pause";sv.classList.add("on");$("#pause").focus();requestAnimationFrame(tick)});
function shut(){on=false;sv.classList.remove("on");$("#play").focus()}
$("#pause").addEventListener("click",function(){paused=!paused;this.textContent=paused?"Carry on":"Pause"});$("#close").addEventListener("click",shut);$("#more").addEventListener("click",function(){shut();var m=$("main");m.scrollIntoView({behavior:calm?"auto":"smooth"})});
d.addEventListener("keydown",function(e){if(!on)return;if(e.key==="Escape")shut();if(e.key==="Tab"){var f=$$("button,a",sv).filter(function(x){return x.offsetParent});if(!f.length)return;var i=f.indexOf(d.activeElement);e.preventDefault();f[(i+(e.shiftKey?-1:1)+f.length)%f.length].focus()}});
if(rq[0])show(rq[0]);
})();`;
const HASH = "sha256-" + crypto.createHash("sha256").update(JS).digest("base64");
// The page may run its own script and nothing else, and load nothing at all.
const POLICY = `default-src 'none'; script-src '${HASH}'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'`;

const ask = (text) => `<button type="button" class="ask" aria-pressed="false" data-ask="${esc(text)}">Add to interview</button>`;

function renderLive(cv, { preview = false } = {}) {
  const pal = palette(cv, "s-route"), h = cv.header || {}, name = h.name || "", o = opening(cv), first = firstName(cv);
  const rows = cv.skillsMatch || [], figs = figures(cv, 4), best = figs[0];
  const email = (h.contacts || {}).email || "";
  const where = (h.contacts || {}).location;
  const links = contactLinks(cv).filter((x) => x !== `<span>${esc(where)}</span>`);
  const jobs = cv.experience || [];
  const reply = (t, subj, body, cls = "") => (email ? `<a class="btn ${cls}" href="${esc(mailto(cv, subj, body))}">${t}</a>` : "");
  const names = [...new Set([name, ...name.split(/\s+/).filter((w) => w.length > 2)])].filter(Boolean).sort((a, b) => b.length - a.length);
  const answer = (m, i) => {
    const j = jobFor(cv, m.proof), s = matchRow.status(m);
    return `<template id="t${i}"><h3>${s === "strong" ? "Yes." : matchRow.label(m) + "."} ${esc(m.requirement)}</h3>${m.proof ? `<p>${esc(m.proof)}</p>` : ""}${m.plan ? `<p class="plan"><strong>How I'd close it.</strong> ${esc(m.plan)}</p>` : ""}<div class="row">${j >= 0 ? `<button type="button" data-jump="job-${j}">See the job</button>` : ""}${ask(m.requirement)}</div></template>`;
  };
  const quote = said(cv).find((t) => t.quote.length <= 190), yes = rows.find((m) => matchRow.status(m) === "strong");
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta http-equiv="Content-Security-Policy" content="${esc(POLICY)}"><title>${esc(name)} CV</title><style>${fonts()}${CSS}:root{--vio:${pal.accent};--deep:${pal.deep};--mist:${pal.tint}}</style></head><body>
${preview ? '<div class="preview">Preview of your Live CV</div>' : ""}
<div class="blindbar" role="status"><div class="in">Name, dates, place and schools are hidden, so you can judge the work on its own. <button type="button" id="unblind" style="margin-left:8px;padding:6px 14px">Show everything</button></div></div>
<header><div class="in"><h1 class="id">${esc(name)}</h1><p class="role">${esc(h.targetRole)}</p><p class="lead">${esc(o.lead)}</p><p class="rest">${esc(o.rest)}</p>
<div class="ct">${[...links, where ? `<span>${esc(where)}</span>` : ""].filter(Boolean).map((x) => `<div class="id">${x}</div>`).join("")}</div>
<div class="go"><button type="button" class="lime" id="play">Play the 7-second version</button><button type="button" id="blind" aria-pressed="false" data-title="${esc(name)} CV">Hide my name</button></div></div></header>
<main class="in">
${rows.length ? `<section><h2>How I match this job</h2><p class="sub">Choose a requirement to see my answer, including anything I haven't done yet.</p><div class="match"><div>${rows.map((m, i) => `<button type="button" class="rq" data-i="${i}" aria-pressed="false"><span class="pill ${matchRow.status(m)}">${matchRow.label(m)}</span><span>${esc(m.requirement)}</span></button>`).join("")}</div><div class="ans" id="ans" aria-live="polite"></div></div>${rows.map(answer).join("")}<div class="printm">${rows.map((m) => `<p><b>${esc(m.requirement)}.</b> ${esc(matchRow.text(m))}</p>`).join("")}</div></section>` : ""}
${figs.length > 1 ? `<section><h2>Results</h2><p class="sub">Choose a result to see the job behind it.</p><div class="nums">${figs.map((f) => `<a class="num" href="#job-${f.job}" data-jump="job-${f.job}"><b>${esc(f.n)}</b><span>${esc(f.text)}</span></a>`).join("")}</div></section>` : ""}
<section><h2>Experience</h2><p class="sub">Want to hear more about something? Add it to the interview, and the email writes itself.</p>${jobs.map((r, i) => `<div class="job" id="job-${i}"><div class="dt"><span class="id">${esc(r.dates) || "&nbsp;"}</span></div><div><h3>${esc(r.title)}</h3>${r.company ? `<p class="co">${esc(r.company)}</p>` : ""}${lines(r).map(([t, win]) => `<div class="ln ${win ? "win" : ""}"><span>${esc(t)}</span>${ask(t.replace(/[.]$/, ""))}</div>`).join("")}</div></div>`).join("")}</section>
${(cv.words || []).length ? `<section><h2>What I'm like</h2><p class="sub"></p><div class="sk wd">${cv.words.map((w) => `<div><h3>${esc(w.word)}</h3><p>${esc(w.why)}</p>${ask(`${w.word}: ${w.why}`.replace(/[.]$/, ""))}</div>`).join("")}</div></section>` : ""}
${said(cv).length ? `<section class="say"><h2>What people say</h2><p class="sub"></p>${said(cv).map((t) => `<figure><blockquote>\u201c${esc(t.quote)}\u201d</blockquote><figcaption><strong>${esc(t.name)}</strong>${t.role ? `, ${esc(t.role)}` : ""}</figcaption></figure>`).join("")}</section>` : ""}
${(cv.skills || []).length ? `<section><h2>Skills</h2><p class="sub"></p><div class="sk">${cv.skills.map((s) => `<div><h3>${esc(s.skill)}</h3><p>${esc(s.proof)}</p>${ask(s.skill)}</div>`).join("")}</div></section>` : ""}
${(cv.interests || []).length ? `<section><h2>Outside work</h2><ul class="pl">${cv.interests.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></section>` : ""}
${edu(cv).length ? `<section><h2>Education</h2><ul class="pl">${edu(cv).map((t) => `<li><span class="id">${esc(t)}</span></li>`).join("")}</ul></section>` : ""}
</main>
${email ? `<div class="end"><div class="in"><h2>Let me know either way</h2><p class="sub">A yes, a no or a not yet are all welcome. Each one starts the email for you.</p><div class="go">${reply("Yes, let's talk", "Let's talk", `Hi ${first},\n\nI've read your CV and I'd like to talk. Are you free on `, "lime")}${reply("I need more time", "Got your CV, still deciding", `Hi ${first},\n\nThanks for your CV. We haven't decided yet. You'll hear from me by `)}${reply("Not this time", "Your application", `Hi ${first},\n\nThank you for applying. It's a no this time, and I wanted to tell you rather than leave you wondering. The main reason was `)}</div></div></div>` : ""}
<div class="tray" role="region" aria-label="Your interview"><div class="in"><strong id="tn"></strong>${email ? `<a class="btn" id="tm" data-to="${esc(email)}" data-first="${esc(first)}" href="#">Set up the interview</a>` : ""}</div></div>
<div class="seven" role="dialog" aria-modal="true" aria-label="My CV in seven seconds"><div class="bar"></div><div class="sv"><button type="button" id="pause">Pause</button><button type="button" id="close">Close</button></div>
<div class="card"><div class="big">${esc(name)}</div><p>${esc(h.targetRole)}</p></div>
<div class="card">${best ? `<div class="big">${esc(best.n)}</div><p>${esc(best.text)}</p>` : `<p>${esc(o.lead)}</p>`}</div>
<div class="card">${quote ? `<p>\u201c${esc(quote.quote)}\u201d</p><small>${esc([quote.name, quote.role].filter(Boolean).join(", "))}</small>` : yes ? `<p>You asked for this: ${esc(yes.requirement)}.</p><p>${esc(yes.proof)}</p>` : `<p>${esc(o.lead)}</p>`}</div>
<div class="card"><p>That's the seven-second version.</p><small>The average first look at a CV lasts 7.4 seconds (Ladders eye-tracking study, 2018).</small><div class="go"><button type="button" class="lime" id="more">Read the full CV</button>${reply("Yes, let's talk", "Let's talk", `Hi ${first},\n\nI've read your CV and I'd like to talk. Are you free on `)}</div></div></div>
<div id="say" role="status" aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)"></div>
<script type="application/json" id="nm">${JSON.stringify(names).replace(/</g, "\\u003c")}</script><script>${JS}</script></body></html>`;
}

module.exports = { renderLive, POLICY, HASH };
