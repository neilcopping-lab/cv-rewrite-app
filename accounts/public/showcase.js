// The Comquat Talent Showcase box on My profile (lib/showcaseLink.js; Neil, 19 Dec 2026).
// Hidden until the showcase is switched on. Everything goes on the page as text.
(function () {
  "use strict";
  var box = document.getElementById("lv-showcase"), body = document.getElementById("sc-body");
  if (!box || !body) return;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function link(href, text) { var a = el("a", null, text); a.href = href; return a; }
  function post(url, data) {
    return fetch(url, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || "Something went wrong. Please try again."); return j; }); });
  }
  function msg(text, bad) { var p = el("p", "small sc-msg" + (bad ? " sc-bad" : ""), text); p.setAttribute("role", "status"); return p; }

  function leaveButton(label) {
    var b = el("button", "lv-del", label || "Leave the showcase"); b.type = "button";
    b.addEventListener("click", function () {
      if (b.getAttribute("data-sure") !== "1") { b.setAttribute("data-sure", "1"); b.textContent = "Yes, take me out"; return; }
      b.disabled = true;
      post("/api/showcase/leave").then(function (j) {
        load(j.agencyKeeps ? "You've left the showcase and your card has been taken down, so no new employer can ask for you. We can't take back what an employer has already seen. The agency that took you on still has its own record of you: ask them if you'd like it deleted." : "You've left the showcase.");
      }).catch(function (e) { b.disabled = false; body.appendChild(msg(e.message, true)); });
    });
    return b;
  }

  function joined(d) {
    var r = d.remote;
    if (!r) { body.appendChild(msg("You're in the showcase. We can't check how it's going just now: try again later.")); }
    else if (r.state === "waiting") {
      body.appendChild(el("p", "prof-headline", "You're in. We're finding a partner agency near you."));
      body.appendChild(el("p", "small", "There isn't one covering where you want to work yet. As soon as there is, they'll be in touch."));
    } else {
      body.appendChild(el("p", "prof-headline", r.agency ? "You're with " + r.agency + "." : "You're in the showcase."));
      var ul = el("ul", "sc-steps");
      (r.steps || []).forEach(function (s) { var li = el("li", s.done ? "done" : "", s.label); li.setAttribute("aria-label", s.label + (s.done ? ": done" : ": still to come")); ul.appendChild(li); });
      body.appendChild(ul);
    }
    body.appendChild(el("p", "small", "Want to change something about you? Change your registration profile, then tell your recruiter."));
    var row = el("p", "lv-acts lv-acts-ink"); row.appendChild(leaveButton()); body.appendChild(row);
  }

  function form() {
    var f = el("form", "sc-form"); f.noValidate = true;
    var fs = el("fieldset"); fs.appendChild(el("legend", null, "How old are you?"));
    [["over", "I'm 18 or over"], ["under", "I'm 16 or 17"]].forEach(function (x) {
      var l = el("label", "check"), i = el("input"); i.type = "radio"; i.name = "age"; i.value = x[0];
      l.appendChild(i); l.appendChild(document.createTextNode(" " + x[1])); fs.appendChild(l);
    });
    f.appendChild(fs);
    var adult = el("div", "sc-adult hidden");
    adult.appendChild(el("p", "small", "You'll need a trusted adult, like a parent, carer or teacher, to say yes first. We'll email them what the showcase is and ask them. Until they say yes, they can read your profile and watch any clips you've saved to your account, to check nothing shows where you live or study. They can sit in on your interview too."));
    [["adultName", "Their name", "text", "name"], ["adultEmail", "Their email address", "email", "email"]].forEach(function (x) {
      var l = el("label", null, x[1]), i = el("input"); i.name = x[0]; i.type = x[2]; i.autocomplete = "off"; l.appendChild(i); adult.appendChild(l);
    });
    var sl = el("label", "check"), si = el("input"); si.type = "checkbox"; si.name = "sitIn"; sl.appendChild(si); sl.appendChild(document.createTextNode(" I'd like them to sit in on my interview")); adult.appendChild(sl);
    f.appendChild(adult);
    var al = el("label", "check"), ai = el("input"); ai.type = "checkbox"; ai.name = "agree";
    al.appendChild(ai); al.appendChild(document.createTextNode(" I've read how the showcase works and what's shared, in the "));
    al.appendChild(link("/privacy.html#showcase", "privacy notice")); al.appendChild(document.createTextNode("."));
    f.appendChild(al);
    f.appendChild(el("p", "small", "What goes to the agency: your name and email, where you want to work, the job you want, your hours and when you can start, and the profile you checked. Not your pay, your CV file or your video clips."));
    var btn = el("button", "lv-go lv-ink", "Join the showcase"); btn.type = "submit";
    var row = el("p", "lv-acts lv-acts-ink"); row.appendChild(btn); f.appendChild(row);
    var out = el("div"); f.appendChild(out);
    f.addEventListener("change", function () { var a = f.querySelector("input[name=age]:checked"); adult.classList.toggle("hidden", !(a && a.value === "under")); });
    f.addEventListener("submit", function (e) {
      e.preventDefault(); out.textContent = "";
      var a = f.querySelector("input[name=age]:checked");
      if (!a) { out.appendChild(msg("Tell us how old you are.", true)); return; }
      if (!f.agree.checked) { out.appendChild(msg("Tick to say you've read how the showcase works.", true)); return; }
      btn.disabled = true; out.appendChild(msg("Joining…"));
      post("/api/showcase/join", { over18: a.value === "over", agree: true, adultName: f.adultName.value, adultEmail: f.adultEmail.value, sitIn: f.sitIn.checked })
        .then(function () { load(); })
        .catch(function (err) { btn.disabled = false; out.textContent = ""; out.appendChild(msg(err.message, true)); });
    });
    return f;
  }

  function render(d, note) {
    body.textContent = "";
    if (note) body.appendChild(msg(note));
    if (d.joined) return joined(d);
    if (d.adultPending) {
      body.appendChild(el("p", "prof-headline", "Waiting for " + (d.adultName || "your trusted adult") + " to say yes."));
      body.appendChild(el("p", "small", "We've emailed them. The link works for 7 days. If they haven't answered by then, we delete their details. Ask them to check their junk folder if it hasn't arrived."));
      var row = el("p", "lv-acts lv-acts-ink"); row.appendChild(leaveButton("Cancel and start again")); body.appendChild(row);
      return;
    }
    if (!d.ready) {
      body.appendChild(el("p", "small", "First, finish your registration profile and check it. It's what your recruiter reads before they meet you."));
      var r1 = el("p", "lv-acts lv-acts-ink"), a1 = link("/registration.html?edit=1", "Check my registration profile"); a1.className = "lv-go lv-ink"; r1.appendChild(a1); body.appendChild(r1);
      return;
    }
    if (!d.hasWhere) {
      body.appendChild(el("p", "small", "Add where you'd like to work to your registration profile, so we can match you with an agency near you."));
      var r2 = el("p", "lv-acts lv-acts-ink"), a2 = link("/registration.html?edit=1", "Change my profile"); a2.className = "lv-go lv-ink"; r2.appendChild(a2); body.appendChild(r2);
      return;
    }
    if (d.adultLapsed) body.appendChild(msg("Your trusted adult didn't answer within 7 days, so we've deleted their name and email. You can ask them again, or ask someone else."));
    body.appendChild(form());
  }

  function load(note) {
    fetch("/api/showcase", { credentials: "same-origin", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (!d || !d.open) { box.classList.add("hidden"); return; } box.classList.remove("hidden"); render(d, note); })
      .catch(function () { box.classList.add("hidden"); });
  }
  load();
})();
