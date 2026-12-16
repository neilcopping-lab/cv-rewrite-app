// Editing the CV on the page itself. Runs inside the frame at step 4, served by
// /api/edit-view. Click any words to change them. Every section has its own
// bar: Improve, move up, move down, hide. Saves as you go.
(function () {
  var d = document, $$ = function (s, r) { return [].slice.call((r || d).querySelectorAll(s)); };
  var NAMES = { about: "Your opening", results: "Results", experience: "Experience", skills: "Skills", match: "How I match this job", values: "Values", gaps: "What I haven't done yet", like: "What I'm like to work with", said: "What people say", outside: "Outside work", education: "Education", reply: "Let me know either way" };
  var css = d.createElement("style");
  css.textContent = "[data-k]:not([data-lock]){cursor:text;border-radius:2px;outline:1.5px dashed transparent;outline-offset:3px;transition:outline-color .12s}[data-k]:not([data-lock]):hover{outline-color:rgba(20,40,74,.45)}[data-k]:focus{outline:2px solid #1462D9!important;outline-offset:3px;background:#fff;color:#17191C}[data-k]:empty:before{content:'Type here';opacity:.5}.sec,.job,.open{position:relative}"
    + ".ed{position:absolute;right:0;top:-35px;z-index:20;display:flex;gap:2px;background:#17191C;border-radius:9px;padding:3px;font:500 13px/1 Instrument,system-ui,sans-serif;letter-spacing:0;opacity:0;pointer-events:none;transition:opacity .12s;}.page1>.ed{right:6mm;top:5mm}.job>.ed{background:#3A3F46;top:21px}"
    + ".sec:hover>.ed,[data-sec=about]:hover>.ed,.job:hover>.ed,.ed:focus-within{opacity:1;pointer-events:auto}@media(hover:none){.ed{opacity:1;pointer-events:auto}}.ed button{font:inherit;color:#fff;background:none;border:0;border-radius:6px;padding:8px 10px;cursor:pointer;white-space:nowrap}.ed button:hover{background:rgba(255,255,255,.18)}.ed button:disabled{opacity:.35;cursor:default}button:focus-visible{outline:3px solid #FF9A3D;outline-offset:1px}"
    + ".sec:hover{box-shadow:0 0 0 5mm #fff,0 0 0 calc(5mm + 1.5px) rgba(20,40,74,.18)}"
    + ".ed-box{position:absolute;left:50%;transform:translateX(-50%);z-index:60;width:min(600px,calc(100vw - 28px));background:#17191C;color:#fff;border-radius:14px;padding:18px 20px;font:400 15px/1.45 Instrument,system-ui,sans-serif;text-align:left;letter-spacing:0}.ed-box label{display:block;font-weight:600;margin-bottom:8px}.ed-box textarea{width:100%;box-sizing:border-box;font:inherit;padding:10px 12px;border-radius:8px;border:0;color:#17191C;background:#fff;min-height:84px}.ed-box .r{display:flex;gap:10px;margin-top:12px}.ed-box .r button{font:inherit;font-weight:600;border-radius:8px;border:0;padding:10px 16px;cursor:pointer;background:#fff;color:#17191C}.ed-box .r button+button{background:none;color:#fff}.ed-box p{margin:10px 0 0}"
    + ".ed-say{position:absolute;left:50%;transform:translateX(-50%);z-index:70;background:#17191C;color:#fff;border-radius:9px;padding:9px 16px;font:500 14px/1.4 Instrument,system-ui,sans-serif;opacity:0;transition:opacity .2s;pointer-events:none;max-width:88vw}.ed-say.on{opacity:1}.ed-say.bad{background:#A3211B}"
    + ".ed-off{width:210mm;max-width:calc(100% - 28px);margin:8mm auto 0;padding:5mm 7mm;background:#fff;box-sizing:border-box;font:400 15px/1.5 Instrument,system-ui,sans-serif;color:#17191C;text-align:left}.ed-off button{font:inherit;font-weight:600;margin:6px 8px 0 0;padding:8px 14px;border-radius:8px;border:1.5px solid #17191C;background:#fff;color:#17191C;cursor:pointer}@media(prefers-reduced-motion:reduce){*{transition:none!important}}";
  d.head.appendChild(css);

  // The page is A4 wide. Shrink it to fit a narrower frame.
  function scale() { var z = Math.min(1, d.documentElement.clientWidth / 820); $$(".page1,.flow").forEach(function (x) { x.style.zoom = z; }); $$(".ed").forEach(function (x) { x.style.zoom = 1 / z; }); }
  var note = d.createElement("div"); note.className = "ed-say"; note.setAttribute("role", "status"); d.body.appendChild(note);
  // Messages and boxes open next to what was pressed, so they're always in sight.
  var here = null; function near(el, gap) { var b = (el || d.body).getBoundingClientRect(); return Math.max(scrollY + 10, b.top + scrollY + gap) + "px"; }
  d.addEventListener("focusin", function (e) { if (!e.target.closest(".ed-box")) here = e.target; });
  var timer; function say(t, bad) { note.style.top = near(here, -52); note.textContent = t; note.className = "ed-say on" + (bad ? " bad" : ""); clearTimeout(timer); timer = setTimeout(function () { note.className = "ed-say"; }, bad ? 6000 : 1800); }
  function post(url, body) { return fetch(url, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || "That didn't save. Please try again."); return j; }); }); }
  function tell(cv) { try { parent.postMessage({ cvEdit: true, cv: cv || null }, location.origin); } catch (_) {} }
  // Draw the page again, back where they were.
  function redraw() { try { sessionStorage.setItem("cv-edit-y", String(scrollY)); } catch (_) {} location.reload(); }
  function clean(el) { return el.textContent.replace(/\s+/g, " ").trim(); }

  d.addEventListener("click", function (e) { if (e.target.closest("a")) e.preventDefault(); });

  // ---- click the words, change the words ----
  var stale = false;
  $$("[data-k]:not([data-lock])").forEach(function (el) {
    el.setAttribute("contenteditable", "plaintext-only"); if (el.contentEditable !== "plaintext-only") el.contentEditable = "true";
    el.setAttribute("role", "textbox"); el.spellcheck = true;
    el.dataset.was = clean(el);
    el.addEventListener("paste", function (e) { e.preventDefault(); d.execCommand("insertText", false, (e.clipboardData || window.clipboardData).getData("text").replace(/\s+/g, " ")); });
    el.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); el.blur(); } if (e.key === "Escape") { el.textContent = el.dataset.was; el.blur(); } });
    el.addEventListener("blur", function () {
      var v = clean(el), was = el.dataset.was, k = el.dataset.k, job = el.closest("[data-role]");
      if (v === was) { if (stale) redraw(); return; }
      if (/[—–]/.test(v)) { say("Please use a comma or full stop instead of a dash.", true); return; }
      post("/api/draft/page-edit", { k: k, was: was, value: v, role: job ? job.dataset.role : "" }).then(function (j) {
        el.dataset.was = v; tell(j.cv);
        say(j.broken ? "Saved. That line looks unfinished, so give it another read." : v ? "Saved" : "Taken off");
        // Jobs also show on the timeline, and results in two places.
        if (!v || /^(title|company|dates|figure|achievement|lead|rest|intent|moment|claim|means|vproof|j_matters|w_.*)$/.test(k)) stale = true;
        setTimeout(function () { if (stale && !(d.activeElement && d.activeElement.isContentEditable) && !d.querySelector(".ed-box")) redraw(); }, 500);
      }).catch(function (e) { say(e.message, true); el.textContent = was; });
    });
  });

  // ---- the bar on each section ----
  function btn(text, label, fn, off) { var b = d.createElement("button"); b.type = "button"; b.textContent = text; b.setAttribute("aria-label", label); b.disabled = !!off; b.onclick = fn; return b; }
  function bar(host, list) { var x = d.createElement("div"); x.className = "ed"; x.contentEditable = "false"; list.filter(Boolean).forEach(function (b) { x.appendChild(b); }); host.appendChild(x); }
  function box(ask, go, run) {
    $$(".ed-box").forEach(function (x) { x.remove(); });
    var back = d.activeElement, host = back && back.closest && back.closest(".job,.sec,.page1"), x = d.createElement("div"); x.style.top = near(host, 46); x.className = "ed-box"; x.setAttribute("role", "dialog"); x.setAttribute("aria-label", go);
    x.innerHTML = "<label for='edT'></label><textarea id='edT'></textarea><div class='r'><button type='button'></button><button type='button'>Cancel</button></div><p role='status'></p>";
    x.querySelector("label").textContent = ask; var t = x.querySelector("textarea"), b = x.querySelectorAll("button"), p = x.querySelector("p"); b[0].textContent = go;
    function shut() { x.remove(); if (back && back.focus) back.focus(); }
    b[1].onclick = shut; x.addEventListener("keydown", function (e) { if (e.key === "Escape") shut(); });
    b[0].onclick = function () { var v = t.value.replace(/\s+/g, " ").trim(); if (/[—–]/.test(v)) { p.textContent = "Please use a comma or full stop instead of a dash."; return; } run(v, p, b[0]); };
    d.body.appendChild(x); t.focus({ preventScroll: true }); x.scrollIntoView({ block: "nearest" });
  }
  function wait(id, n) { return new Promise(function (ok) { setTimeout(ok, 1500); }).then(function () { return fetch("/api/job/" + id, { cache: "no-store", credentials: "same-origin" }); }).then(function (r) { return r.json(); }).then(function (j) { if (j.status === "running" && n < 200) return wait(id, n + 1); if (j.status === "error" || j.status === "running" || j.status === "unknown") throw new Error(j.error || "That didn't work. Please try again."); return j; }); }
  function improve(kind, index, ask, go, need) {
    return function () { box(ask, go, function (v, p, b) {
      if (need && !v) { p.textContent = "Tell us a little first, then press the button."; return; }
      b.disabled = true; p.textContent = "On it. We write it, then check every word traces back to you. About half a minute.";
      post("/api/enhance", { kind: kind, index: index, note: v }).then(function (j) { return j.jobId ? wait(j.jobId, 0) : j; }).then(function (j) { tell(j.cv); if (j.added) redraw(); else { p.textContent = j.message || "Nothing to add this time."; b.disabled = false; } }).catch(function (e) { p.textContent = e.message; b.disabled = false; });
    }); };
  }
  function addLine(path, ask) { return function () { box(ask, "Add it", function (v, p, b) { if (!v) { p.textContent = "Type your line first."; return; } b.disabled = true; post("/api/draft/edit", { path: path, value: v }).then(function (j) { tell(j.cv); redraw(); }).catch(function (e) { p.textContent = e.message; b.disabled = false; }); }); }; }

  var secs = $$(".sec[data-sec]"), hidden = (d.body.dataset.hidden || "").split(" ").filter(Boolean);
  var ids = secs.map(function (s) { return s.dataset.sec; });
  function layout(order, hide) { post("/api/draft/layout", { design: d.body.dataset.design, order: order, hidden: hide }).then(function () { tell(); redraw(); }).catch(function (e) { say(e.message, true); }); }
  function move(i, by) { return function () { var o = ids.slice(), x = o.splice(i, 1)[0]; o.splice(i + by, 0, x); layout(o, hidden); }; }
  secs.forEach(function (s, i) {
    var id = s.dataset.sec, n = NAMES[id];
    bar(s, [
      id === "skills" && btn("Improve", "Find more skills", improve("skills", 0, "Anything you're good at that we've missed? Tell us, or leave this blank and we'll look again at your CV.", "Find more skills", false)),
      id === "skills" && btn("+ Add", "Add a skill", addLine("skills.new", "Your skill, then a colon, then a line of proof. For example, Leading people: ran a team of six at Halton")),
      id === "outside" && btn("+ Add", "Add an interest", addLine("interests.new", "Something you do outside work. The more specific the better.")),
      btn("↑", "Move " + n + " up", move(i, -1), i === 0), btn("↓", "Move " + n + " down", move(i, 1), i === secs.length - 1),
      btn("Hide", "Hide " + n, function () { layout(ids, hidden.concat(id)); })
    ]);
  });
  var one = d.querySelector("[data-sec=about]");
  if (one) bar(one, [btn("Improve my opening", "Improve my opening", improve("statement", 0, "Forget your job title. What's the one thing you want them to remember, and what would you want to have done six months into this job? Say it the way you'd say it out loud.", "Rewrite my opening", true))]);
  $$(".job[data-role]").forEach(function (j) {
    var r = +j.dataset.role, name = (j.querySelector("h3") || {}).textContent || "this job";
    bar(j, [btn("Improve", "Improve " + name, improve("role", r, "What changed at this job because you were there? What grew, got quicker, got fixed or stopped going wrong?", "Improve this job", true)), btn("+ Add a line", "Add a line to " + name, addLine("experience." + r + ".achievements.new", "Say what you did, then what changed because you did it."))]);
  });
  var off = d.createElement("div"); off.className = "ed-off";
  off.innerHTML = "<strong></strong><div></div>"; off.firstChild.textContent = hidden.length ? "Hidden at the moment. Press one to bring it back." : "Every section is showing.";
  hidden.forEach(function (h) { off.lastChild.appendChild(btn("Show " + (NAMES[h] || h), "Show " + (NAMES[h] || h), function () { var o = ids.slice(), at = o.indexOf("reply"); o.splice(at < 0 ? o.length : at, 0, h); layout(o, hidden.filter(function (x) { return x !== h; })); })); });
  off.lastChild.appendChild(btn("Put everything back in our order", "Put everything back in our order", function () { post("/api/draft/layout", { design: d.body.dataset.design, reset: true }).then(function () { tell(); redraw(); }); }));
  d.body.appendChild(off);

  scale(); addEventListener("resize", scale);
  try { var y = sessionStorage.getItem("cv-edit-y"); if (y) { sessionStorage.removeItem("cv-edit-y"); scrollTo(0, +y); } } catch (_) {}
})();
