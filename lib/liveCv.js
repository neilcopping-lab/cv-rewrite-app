// The Live CV, "Don't read my CV. Ask it." (Neil, 16 Dec 2026). The same CV as
// a web page in one file, and it does four things paper can't:
//
//   What do you need most?   Pick up to three things from the advert and the
//                            proof moves to fit.
//   Do we believe the same?  Paste the company's values and see where this
//                            person has lived them. If there's no example, it
//                            says so.
//   Interview me now         Type a question. It answers only with what's on the
//                            CV, and says "I won't guess" when it isn't.
//   Shall we talk?           The email writes itself, with what they picked.
//
// No AI in it, no tracking, nothing loaded from anywhere else: it works offline
// as a file, or on a private link (accounts/livelink.js), which is how to send it.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const matchRow = require("./matchRow");
const V = require("./values");
const { opening, lines, edu, esc, contacts, contactLinks, firstName, said, palette, photoOf, wins, values, soft, gapsOf, tint, FONT_DIR } = require("./standout");

const b64 = (f) => fs.readFileSync(path.join(FONT_DIR, f)).toString("base64");
let _fonts;
const fonts = () => (_fonts = _fonts || [400, 700].map((w) => `@font-face{font-family:S;font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${b64(`schibsted-grotesk-latin-${w}-normal.woff2`)}) format('woff2')}`).join(""));

const CSS = `*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;font:400 18px/1.5 S,system-ui,sans-serif;color:var(--ink);background:var(--bg)}h1,h2,h3,p,ul,blockquote{margin:0;padding:0}ul{list-style:none}button,input,textarea{font:inherit;color:inherit}button{cursor:pointer}a{color:inherit}
:focus-visible{outline:3px solid #FF7A00;outline-offset:3px}.w{max-width:1080px;margin:0 auto;padding:0 24px}section{padding:56px 0}h1{font-weight:700;font-size:clamp(46px,8.4vw,104px);line-height:.95;letter-spacing:-.055em}h2{font-weight:700;font-size:clamp(30px,4.4vw,50px);line-height:1.02;letter-spacing:-.045em;margin-bottom:10px;text-wrap:balance}.sub{max-width:38em;margin-bottom:20px}
header{display:grid;grid-template-columns:1fr auto;gap:40px;align-items:end;padding:54px 0 50px}header.np{grid-template-columns:1fr}header p{max-width:34em;margin-top:22px;font-size:20px}header .ct{font-size:17px;display:flex;flex-wrap:wrap;gap:4px 22px}header img{width:260px;height:320px;object-fit:cover;object-position:50% 22%;border-radius:130px 130px 0 0;display:block;margin-bottom:-50px}
.a{background:var(--deep);color:#fff}.a h2{color:#fff}.chips{display:flex;flex-wrap:wrap;gap:10px;margin:20px 0 26px}.chips button{background:none;border:2px solid rgba(255,255,255,.6);border-radius:99px;padding:9px 18px;min-height:44px;color:#fff;text-align:left}.chips button[aria-pressed=true]{background:var(--sun);border-color:var(--sun);color:var(--deep);font-weight:700}
.pr{display:grid;grid-template-columns:repeat(6,1fr);gap:14px}.pr li{grid-column:span 2;background:rgba(255,255,255,.1);padding:18px 20px 20px}.pr li.hit{grid-column:span 3;background:#fff;color:var(--deep);padding:24px 26px 26px}.pr b{display:block;font-size:19px;line-height:1.2;letter-spacing:-.02em;margin-bottom:8px}.pr li.hit b{font-size:29px;letter-spacing:-.04em;line-height:1.06}.pr small{display:block;font-size:14.5px;margin-top:10px}.pr p{font-size:16px;line-height:1.45}.pr li.off{display:none}.more{margin-top:18px;background:none;border:0;color:var(--sun);text-decoration:underline;text-underline-offset:4px;min-height:44px}
.two{display:grid;grid-template-columns:1fr 1.25fr;gap:44px}textarea,input{width:100%;background:#fff;border:2px solid var(--ink);padding:14px 16px;border-radius:0}textarea{min-height:128px;resize:vertical}.go{background:var(--go);color:#fff;border:0;padding:13px 24px;font-weight:700;min-height:48px;margin-top:12px;display:inline-block;text-decoration:none}.lk{background:none;border:0;color:var(--go);text-decoration:underline;text-underline-offset:4px;padding:12px;margin-left:6px}
.vr li{padding:15px 0;border-top:2px solid var(--ink)}.vr b{font-size:21px;letter-spacing:-.02em;display:block;margin-bottom:3px}.vr .no{border-top-style:dashed}.vr .no b{font-weight:400}
.qa{background:#fff}.qs{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:18px}.qs button{background:var(--bg);border:0;padding:10px 16px;min-height:44px;text-align:left}.qs button:hover{text-decoration:underline;text-underline-offset:4px}.ans{font-size:clamp(20px,2.4vw,27px);line-height:1.36;letter-spacing:-.015em;min-height:5.4em;padding:22px 0;max-width:32em}.ans b{display:block;font-size:16px;letter-spacing:0;margin-bottom:8px;color:var(--go)}form{display:flex;gap:10px;max-width:640px}form .go{margin:0;white-space:nowrap}
details{border-top:2px solid var(--ink)}details:last-of-type{border-bottom:2px solid var(--ink)}summary{display:grid;grid-template-columns:150px 1fr 1fr;gap:18px;padding:15px 34px 15px 0;cursor:pointer;list-style:none;position:relative}summary::-webkit-details-marker{display:none}summary:after{content:"+";position:absolute;right:4px;top:8px;font-size:26px}details[open] summary:after{content:"\\2212"}details ul{padding:0 0 18px 168px}.dot li{padding-left:18px;position:relative;margin-bottom:6px}.dot li:before{content:"";position:absolute;left:0;top:.62em;width:7px;height:7px;background:var(--go)}
blockquote{font-size:clamp(24px,3.4vw,38px);line-height:1.18;letter-spacing:-.035em;max-width:24em}cite{font-style:normal;font-weight:700;display:block;margin-top:14px}.sm{margin-top:26px;max-width:44em}.sm+cite{margin-top:8px}.sun{background:var(--sun);color:var(--deep)}footer{padding:48px 0 64px}footer .go{background:var(--sun);color:var(--deep);margin-top:18px}.by{margin-top:44px;font-size:15px}.hide{position:absolute;left:-9999px}.oth{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:26px 44px;margin-top:34px}.oth h3{font-weight:700;font-size:21px;letter-spacing:-.02em;margin-bottom:6px}
.preview{background:var(--ink);color:#fff;text-align:center;font-weight:700;padding:9px 16px;font-size:16px}
@media(max-width:780px){header{grid-template-columns:1fr;gap:26px;padding-top:30px}header img{width:190px;height:234px;order:-1;border-radius:95px 95px 0 0;margin-bottom:0}.two{grid-template-columns:1fr;gap:26px}.pr li,.pr li.hit{grid-column:span 6}summary{grid-template-columns:1fr;gap:1px}details ul{padding-left:0}section{padding:38px 0}}
@media(prefers-reduced-motion:reduce){*{transition:none!important;scroll-behavior:auto!important}}
@media print{body{background:#fff;font-size:11pt}.a,.sun{background:#fff;color:#000}.a h2{color:#000}.pr li,.pr li.hit{background:#fff;color:#000;border:1px solid #999;break-inside:avoid}.pr li.off{display:block}.chips,.more,form,.qs,.ans,textarea,.go,.lk,.preview{display:none}section{padding:12px 0}}`;

// Runs in the reader's browser. Everything it can say is in the page already,
// and it only ever puts it there as text, never as HTML.
const JS = `(function(){
var d=document,$=function(i){return d.getElementById(i)},D=JSON.parse($("data").textContent),pick=[],all=false,calm=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
function make(t,x,c){var e=d.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;return e}
var cards=D.P.map(function(p){var l=make("li");l.append(make("b",p.h));if(p.t)l.append(make("p",p.t));if(p.w)l.append(make("small",p.w));l.t=p.n;$("pr").append(l);return l});
function draw(move){
var was=new Map(cards.map(function(c){return [c,c.getBoundingClientRect()]})),lead=new Map();
pick.forEach(function(k,i){var c=cards.filter(function(c){return c.t.indexOf(k)>=0&&!lead.has(c)}).sort(function(a,b){return a.t.indexOf(k)-b.t.indexOf(k)})[0];if(c)lead.set(c,100-i)});
var o=cards.map(function(c,i){return [c,(lead.get(c)||0)+pick.reduce(function(n,k,j){return n+(c.t.indexOf(k)>=0?10-j*2:0)},0),i]}).sort(function(a,b){return b[1]-a[1]||a[2]-b[2]}),n=0;
o.forEach(function(x,i){var hit=pick.length?x[1]>0&&n<4:i<2;if(hit)n++;x[0].classList.toggle("hit",hit);x[0].classList.toggle("off",!all&&i>=(pick.length?7:8));$("pr").append(x[0])});
if(move&&!calm)cards.forEach(function(c){var a=was.get(c),b=c.getBoundingClientRect();if(a.width&&b.width&&c.animate)c.animate([{transform:"translate("+(a.left-b.left)+"px,"+(a.top-b.top)+"px)"},{transform:"none"}],{duration:420,easing:"cubic-bezier(.2,.8,.2,1)"})});
$("mo").hidden=cards.length<8;$("mo").textContent=all?"Show less":"Show everything";
var m=$("ml");if(m){var names=pick.map(function(k){return "- "+D.N[k]});m.href="mailto:"+m.getAttribute("data-to")+"?subject="+encodeURIComponent("Your CV")+"&body="+encodeURIComponent("Hi "+D.me+",\\n\\nI asked your CV some questions."+(names.length?" What we need most:\\n"+names.join("\\n"):"")+"\\n\\nAre you free to talk on ")}}
D.N.forEach(function(t,k){var b=make("button",t);b.type="button";b.setAttribute("aria-pressed","false");b.onclick=function(){var i=pick.indexOf(k);if(i>=0)pick.splice(i,1);else{if(pick.length===3)pick.shift();pick.push(k)}[].forEach.call($("ch").children,function(x,j){x.setAttribute("aria-pressed",pick.indexOf(j)>=0?"true":"false")});draw(true);$("st").textContent="Reordered. First: "+$("pr").firstChild.firstChild.textContent};$("ch").append(b)});
$("mo").onclick=function(){all=!all;draw(false)};
function words(s){return String(s).toLowerCase().replace(/[^a-z0-9' ]/g," ").split(/\\s+/).filter(Boolean)}
function stem(x){return x.length>4?x.replace(/(ings|ing|ed|es|s)$/,""):x}
function alike(a,b){return a===b||stem(a)===stem(b)||(a.length>5&&b.length>5&&a.slice(0,6)===b.slice(0,6))}
function check(){var box=$("vr"),used=[];box.textContent="";
var L=$("va").value.split(/[\\n,;.\\u2022]+/).map(function(x){return x.trim()}).filter(function(x){return x.length>2}).slice(0,10);
if(!L.length){var e=make("li");e.append(make("b","Nothing to check yet"),make("p","Type one or two of your values and press the button."));box.append(e);return}
L.forEach(function(v){var w=words(v),best=-1,top=0;D.V.forEach(function(r,i){var k=r.k.split(" "),n=w.filter(function(a){return k.some(function(b){return alike(a,b)})}).length;if(n&&used.indexOf(i)>=0)n-=.5;if(n>top){top=n;best=i}});
var l=make("li",null,best<0?"no":""),name=v.charAt(0).toUpperCase()+v.slice(1);l.append(make("b",name.length>90?name.slice(0,90)+"...":name));
if(best>=0){l.append(make("p",(used.indexOf(best)>=0?"Same example as above. ":"")+D.V[best].p));used.push(best)}else l.append(make("p","I haven't got an example of that on my CV. Ask me about it when we meet."));box.append(l)})}
if($("vg")){$("vg").onclick=check;$("ve").onclick=function(){$("va").value=D.eg;check()};$("va").value=D.eg;check()}
function say(q,a){var x=$("an");x.textContent="";x.append(make("b",q),d.createTextNode(a))}
D.Q.forEach(function(q){var b=make("button",q.q);b.type="button";b.onclick=function(){say(q.q,q.a)};$("qs").append(b)});
var stop="a an the is are do does did you your i we our us in on of to for and or with have has had what how why when where who can could would will be been was were it that this at about tell me any ever much many worked work experience good".split(" ");
$("fo").onsubmit=function(e){e.preventDefault();var t=$("qi").value.trim();if(!t)return;var w=words(t).filter(function(x){return stop.indexOf(x)<0}),best=null,top=0;
D.Q.forEach(function(q){var k=words(q.k),n=w.filter(function(a){return k.some(function(b){return alike(a,b)})}).length*1.2;if(n>top){top=n;best=q.a}});
D.S.forEach(function(p){var k=words(p.t+" "+p.w),h=words(p.h),n=w.reduce(function(m,a){return m+(h.some(function(b){return alike(a,b)})?1.5:k.some(function(b){return alike(a,b)})?1:0)},0);if(n>top){top=n;best=p.t+(p.w?" ("+p.w+")":"")}});
say(t,best||D.no)};
if(D.Q[0])say(D.Q[0].q,D.Q[0].a);draw(false);
})();`;
const HASH = "sha256-" + crypto.createHash("sha256").update(JS).digest("base64");
// The page may run its own script and nothing else, and load nothing at all.
const POLICY = `default-src 'none'; script-src '${HASH}'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'`;

const stop = (s) => { const x = String(s || "").trim(); return !x || /[.!?]["')\u201d]?$/.test(x) ? x : x + "."; };
const COMMON = new Set("with that this from have your their them into over across within about after before also than then which while where when what years year team work working experience skills ability able good strong including role every other people using knowledge understanding".split(" "));
const keys = (s) => [...new Set(V.flat(s).split(" ").filter((w) => (w.length > 3 || /\d/.test(w)) && !COMMON.has(w)).map((w) => (w.length > 5 ? w.replace(/(?:ing|ed|es|s)$/, "") : w)))];
const shared = (a, b) => { const y = new Set(keys(b)); return keys(a).filter((w) => y.has(w)).length; };

// Everything the page can say, all of it already on the CV.
function data(cv, off = new Set()) {
  const op = opening(cv), c = contacts(cv), jobs = cv.experience || [];
  const at = (i) => { const r = jobs[i]; return r ? [r.company || r.title, r.dates].filter(Boolean).join(", ") : ""; };
  const P = wins(cv, 14).map((w) => ({ h: w.own ? w.task : w.head || w.task, t: stop(w.own ? w.plain : w.did || w.plain), w: at(w.at), line: w.line, n: [] })).map((p) => (V.flat(p.h) === V.flat(p.t).replace(/^i /, "") || V.flat(p.h) === V.flat(p.t) ? { ...p, t: "" } : p));
  // What they can pick from: the advert's own asks that this person can answer.
  const rows = (cv.skillsMatch || []).filter((m) => matchRow.status(m) !== "gap" && m.proof).slice(0, 8);
  const asks = rows.length > 1 ? rows.map((m) => ({ q: m.requirement, proof: m.proof })) : (cv.skills || []).filter((s) => s.proof).slice(0, 7).map((s) => ({ q: s.skill, proof: s.proof }));
  asks.forEach((a, k) => {
    const near = P.map((p) => ({ p, s: shared(a.proof, `${p.line} ${p.w} ${p.h}`) + 0.5 * shared(a.q, `${p.line} ${p.h}`) })).sort((x, y) => y.s - x.s);
    // Their answer to that ask leads, as its own card unless a result already says it.
    if (near[0] && shared(a.proof, near[0].p.line) >= Math.max(3, keys(a.proof).length * 0.6) && !near[0].p.n.length) near[0].p.n.unshift(k);
    else P.push({ h: a.q.charAt(0).toUpperCase() + a.q.slice(1), t: stop(a.proof), w: "", line: a.proof, n: [k], ask: true });
    near.filter((x) => x.s >= 2 && !x.p.n.includes(k)).slice(0, 3).forEach((x) => x.p.n.push(k));
  });
  // Values first, then what they're like, each with the words that should find it.
  const fam = (id) => { const f = V.FAMILIES.find((x) => x.id === id); return f ? [...f.words].join(" ") : ""; };
  const lived = [...values(cv).map((v) => ({ k: `${V.flat(v.value)} ${fam(v.family || V.family(v.value))}`, p: stop(v.proof) })),
    ...soft(cv, 8).map((s) => ({ k: s.own ? `${V.flat(s.skill)} ${fam(V.family(s.skill))}` : V.flat(`${s.skill} ${s.words}`), p: s.own ? stop(s.why) : `"${s.words}", said ${[s.who, s.role].filter(Boolean).join(", ")}.` }))].map((x) => ({ ...x, k: x.k.trim() })).filter((x) => x.k);
  const named = values(cv).map((v) => v.value), eg = (named.length ? named.slice(0, 4) : ["Honesty", "People first", "Own it"]).join(", ");
  const gaps = gapsOf(cv), best = said(cv)[0], Q = [], q = (a, b, k) => b && Q.push({ q: a, a: b, k });
  q("Why should we meet you?", [op.lead, op.rest].filter(Boolean).map(stop).join(" "), "why meet hire you best who yourself");
  q("What haven't you done?", gaps.map((m) => `${m.requirement.charAt(0).toUpperCase() + m.requirement.slice(1)}: ${[m.proof, m.plan].filter(Boolean).map(stop).join(" ")}`).join(" "), `haven't weakness weaknesses gap gaps can't missing ${gaps.map((m) => V.flat(m.requirement)).join(" ")}`);
  q("What would you do first?", stop(op.intent), "first week start begin 90 days plan six months");
  if (!off.has("like")) q("What are you like to work with?", soft(cv, 3).filter((s) => s.own).map((s) => `${stop(s.skill)} ${stop(s.why)}`).join(" "), "like personality colleague strengths behaviours");
  if (best && !off.has("said")) q("What do people say about you?", `"${best.best || best.quote}" ${[best.name, best.role].filter(Boolean).join(", ")}.`, "people say reference references recommend boss manager colleagues testimonial");
  if (!off.has("outside")) q("What do you do outside work?", (cv.interests || []).map(stop).join(" "), "outside hobbies interests fun weekend home free time");
  if (!off.has("education")) q("What have you studied?", edu(cv).map(stop).join(" "), "qualifications qualified study studied education degree college school university course certificate trained");
  // Every line of every job can answer a question, even if it isn't a card.
  const S = [...P.filter((x) => x.t).map(({ h, t, w }) => ({ h, t, w })), ...jobs.flatMap((r, i) => lines(r).map(([x]) => ({ h: r.title || "", t: stop(x), w: at(i) }))), ...(off.has("skills") ? [] : (cv.skills || []).map((s) => ({ h: s.skill, t: stop(s.proof || s.skill), w: "" })))];
  const no = `That isn't on my CV, so I won't guess. ${c.phone ? `Ring me on ${c.phone}` : c.email ? `Email me at ${c.email}` : "Ask me when we meet"} and I'll give you a straight answer.`;
  return { me: firstName(cv), N: asks.map((a) => a.q.charAt(0).toUpperCase() + a.q.slice(1)), P: P.map(({ h, t, w, n }) => ({ h, t, w, n })), V: lived, eg, Q, S, no };
}

function renderLive(full, { preview = false, hosted = false } = {}) {
  const cv = { ...full, header: { ...((full && full.header) || {}), liveCv: null } }; // no link to itself
  const p = palette({ palette: (cv && cv.palette) || "midnight" }), h = cv.header || {}, name = h.name || "", email = contacts(cv).email || "";
  const off = new Set((cv.layout || {}).hidden || []), D = data(cv, off), jobs = cv.experience || [], pic = photoOf(cv), q = off.has("said") ? [] : said(cv).slice(0, 2), op = opening(cv);
  const more = [["Skills", !off.has("skills") && (cv.skills || []).map((s) => `<b>${esc(s.skill)}.</b> ${esc(s.proof)}`)], ["Qualifications", !off.has("education") && edu(cv).map(esc)], ["Outside work", !off.has("outside") && (cv.interests || []).map(esc)]].filter(([, x]) => x && x.length);
  const hello = `I'm ${esc(name)}${h.targetRole ? `, ${esc(h.targetRole)}` : ""}. ${esc(op.lead)} Tell this page what you need, what your company stands for, or what's bothering you about my application. It only answers with things I've really done.`;
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta http-equiv="Content-Security-Policy" content="${esc(POLICY)}"><title>${esc(name)}: the CV you can ask</title><style>${fonts()}:root{--ink:${p.ink};--deep:${p.ink};--bg:${tint(p, 0.6)};--sun:${p.spot || "#FFC43D"};--go:${p.mid}}${CSS}</style></head><body><!--email_off-->
${preview ? '<div class="preview">Preview of your Live CV</div>' : ""}
<div class="w"><header${pic ? "" : ' class="np"'}><div><h1>Don't read my CV. Ask\u00a0it.</h1><p>${hello}</p><p class="ct">${contactLinks(cv).join("")}</p></div>${pic ? `<img src="${pic}" alt="${esc(name)}">` : ""}</header></div>
<section class="a"><div class="w"><h2>${D.N.length > 1 ? "What do you need most?" : "What I've done"}</h2>${D.N.length > 1 ? "<p>Pick up to three. My proof moves to fit.</p>" : ""}<div class="chips" id="ch" role="group" aria-label="What you need"></div><p class="hide" aria-live="polite" id="st"></p><ul class="pr" id="pr"></ul><button type="button" class="more" id="mo" hidden>Show everything</button></div></section>
${D.V.length ? `<section><div class="w two"><div><h2>Do we believe in the same things?</h2><p class="sub">Paste your company values here, or type them with commas in between. You'll see where I've lived them. If I can't show you one, it says so.</p><label class="hide" for="va">Your company values</label><textarea id="va"></textarea><button type="button" class="go" id="vg">Check the match</button><button type="button" class="lk" id="ve">Put the example back</button></div><ul class="vr" id="vr" aria-live="polite"></ul></div></section>` : ""}
<section class="qa"><div class="w"><h2>Interview me now</h2><p class="sub">Press a question, or type your own.</p><div class="qs" id="qs"></div><div class="ans" id="an" aria-live="polite"></div><form id="fo"><label class="hide" for="qi">Your question</label><input id="qi" placeholder="Type a question" autocomplete="off"><button class="go">Ask</button></form></div></section>
${q.length ? `<section class="sun"><div class="w"><h2 class="hide">What people say</h2><blockquote>\u201c${esc(q[0].best || q[0].quote)}\u201d</blockquote><cite>${esc([q[0].name, q[0].role].filter(Boolean).join(", "))}</cite>${q[1] ? `<p class="sm">\u201c${esc(q[1].quote)}\u201d</p><cite>${esc([q[1].name, q[1].role].filter(Boolean).join(", "))}</cite>` : ""}</div></section>` : ""}
<section><div class="w">${jobs.length ? `<h2>Where I've worked</h2><p class="sub">Press a job to see what I did there.</p>${jobs.map((r, i) => `<details${i ? "" : " open"}><summary><span>${esc(r.dates)}</span><b>${esc(r.title)}</b><span>${esc(r.company)}</span></summary><ul class="dot">${lines(r).map(([x]) => `<li>${esc(x)}</li>`).join("") || `<li>${esc([r.title, r.company].filter(Boolean).join(", "))}</li>`}</ul></details>`).join("")}` : ""}${more.length ? `<div class="oth">${more.map(([t, x]) => `<div><h3>${t}</h3><ul class="dot">${x.map((l) => `<li>${l}</li>`).join("")}</ul></div>`).join("")}</div>` : ""}</div></section>
<footer class="a"><div class="w"><h2>Shall we talk?</h2>${email ? `<p class="sub">This writes the email for you, with whatever you picked at the top already in it.</p><a class="go" id="ml" data-to="${esc(encodeURIComponent(email).replace("%40", "@"))}" href="mailto:${esc(encodeURIComponent(email).replace("%40", "@"))}">Email ${esc(firstName(cv))}</a>` : `<p class="sub">I'd like that. You've got my details at the top.</p>`}${hosted ? `<p class="by">Made with CV Rewrite, free from <a href="https://the-common-people.com/">The Com'mon People</a>. Something wrong with this page? <a href="mailto:customer.service@the-common-people.com?subject=A%20Live%20CV%20page">Tell us</a>.</p>` : ""}</div></footer>
<script type="application/json" id="data">${JSON.stringify(D).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, " ")}</script><script>${JS}</script><!--/email_off--></body></html>`;
}

module.exports = { renderLive, data, POLICY, HASH };
