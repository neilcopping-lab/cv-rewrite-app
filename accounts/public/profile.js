// My profile, in the Live CV look, with the video highlights reel (Neil, 19 Dec 2026).
//
// Three things fill this tab:
//   1. The CV in their account, shown the way an employer meets it on a Live
//      CV (/api/profile-view, built by lib/profileLive.js). Nothing new is written.
//   2. Their video highlights reel: four short clips made in the guided
//      recorder (/intro-video.html). Clips live in this browser
//      (public/js/reel-store.js) and only come to us if they press Save to my
//      account on one (accounts/clips.js).
//   3. Any profile a recruiter wrote with them and they signed off (as before).
// Everything goes on the page as text, never as HTML.
(function () {
  "use strict";
  var card = document.getElementById("profile-card");
  if (!card) return;
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function niceDate(iso) { return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); }
  function show(id, on) { var x = $(id); if (x) x.classList.toggle("hidden", !on); }
  function mmss(s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }

  // The four clips, as Field Guide N°02 sets them out. The server sends the
  // same list with the profile; this copy is only for if that's slow to arrive.
  var REEL = [
    { id: "intro", title: "The intro, as a person", time: "15 to 25 seconds" },
    { id: "story1", title: "Story one", time: "20 to 30 seconds" },
    { id: "story2", title: "Story two", time: "20 to 30 seconds" },
    { id: "close", title: "The close, your values", time: "15 to 20 seconds" },
  ];
  var me = { name: "", reelKey: "" };
  var getJson = function (u) { return fetch(u, { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };

  // ---- 1. The CV, the Live CV way ---------------------------------------------
  function renderCv(v) {
    if (v && v.reel && v.reel.length) REEL = v.reel;
    var hello = $("lv-hello");
    if (!v || v.empty) {
      hello.textContent = "Build your CV in the CV Builder and this page fills in with your proof, the way an employer sees it on your Live CV. Your video clips can go here straight away.";
      show("lv-start", true);
      return;
    }
    var who = me.name || v.first || "";
    hello.textContent = [who ? "I'm " + who + (v.role ? ", " + v.role : "") + "." : "", v.lead, v.rest].filter(Boolean).join(" ");
    var ul = $("lv-cards"); ul.textContent = "";
    (v.cards || []).forEach(function (c, i) {
      var li = el("li", i < 2 ? "hit" : "");
      li.appendChild(el("b", null, c.h));
      if (c.t) li.appendChild(el("p", null, c.t));
      if (c.w) li.appendChild(el("small", null, c.w));
      ul.appendChild(li);
    });
    show("lv-proof", (v.cards || []).length > 0);
    var vals = $("lv-vals"); vals.textContent = "";
    (v.values || []).forEach(function (t) { vals.appendChild(el("li", null, t)); });
    show("lv-values", (v.values || []).length > 0);
    var jobs = $("lv-jobs"); jobs.textContent = "";
    (v.jobs || []).forEach(function (r, i) {
      var d = el("details", "lv-job"); if (i === 0) d.open = true;
      var s = el("summary"); s.appendChild(el("span", null, r.dates)); s.appendChild(el("b", null, r.title)); s.appendChild(el("span", null, r.company));
      d.appendChild(s);
      var list = el("ul", "lv-dot");
      (r.lines.length ? r.lines : [[r.title, r.company].filter(Boolean).join(", ")]).forEach(function (x) { list.appendChild(el("li", null, x)); });
      d.appendChild(list); jobs.appendChild(d);
    });
    var more = $("lv-more"); more.textContent = "";
    (v.more || []).forEach(function (g) {
      var box = el("div"); box.appendChild(el("h4", null, g.title));
      var list = el("ul", "lv-dot");
      g.items.forEach(function (x) { var li = el("li"); if (x.b) { li.appendChild(el("b", null, x.b + ". ")); } li.appendChild(document.createTextNode(x.t || "")); list.appendChild(li); });
      box.appendChild(list); more.appendChild(box);
    });
    show("lv-work", (v.jobs || []).length > 0 || (v.more || []).length > 0);
    show("lv-end", true);
  }

  // ---- 1b. The registration profile (lib/registration.js) -------------------------
  function renderReg(r) {
    r = r || {}; var body = $("reg-body"); body.textContent = "";
    var go = $("reg-go"), st = $("reg-status");
    if (r.profile || r.started) { show("reg-build-row", true); show("reg-build-note", true); }
    if (!r.profile) {
      go.textContent = r.started ? "Carry on with my registration interview" : "Start my registration interview";
      go.href = "/registration.html"; st.textContent = r.started ? "Started, not finished yet." : "";
      show("reg-intro", true); return;
    }
    show("reg-intro", false);
    var p = r.profile;
    go.textContent = "Change my profile"; go.href = "/registration.html?edit=1";
    st.textContent = r.checked ? "Checked by you" + (r.checkedAt ? " on " + niceDate(r.checkedAt) : "") + "." : "Draft: not checked by you yet. Press Change my profile to check it.";
    if (p.headline) body.appendChild(el("p", "prof-headline", p.headline));
    if (p.about) body.appendChild(el("p", "lv-sub", p.about));
    if ((p.strengths || []).length) {
      var ul = el("ul", "lv-cards lv-cards-reg");
      p.strengths.forEach(function (s) { var li = el("li"); li.appendChild(el("b", null, s.skill)); if (s.proof) li.appendChild(el("p", null, s.proof)); ul.appendChild(li); });
      body.appendChild(ul);
    }
    var lf = p.lookingFor || {}, rows = [["roles", "The job I want"], ["where", "Where"], ["hours", "Hours"], ["start", "When I can start"], ["pay", "Pay (only you see this)"]].filter(function (x) { return lf[x[0]]; });
    var more = [["Something I'm proud of", p.proud], ["What people say about me", p.people], ["What I'd bring to a team", p.bring], ["What matters to me at work", (p.values || []).join(", ")], ["What I'd like to learn", (p.learn || []).join(", ")]].filter(function (x) { return x[1]; });
    if (rows.length || more.length) {
      var grid = el("div", "lv-oth");
      if (rows.length) { var box = el("div"); box.appendChild(el("h4", null, "What I'm looking for")); var dl = el("ul", "lv-dot"); rows.forEach(function (x) { var li = el("li"); li.appendChild(el("b", null, x[1] + ": ")); li.appendChild(document.createTextNode(lf[x[0]])); dl.appendChild(li); }); box.appendChild(dl); grid.appendChild(box); }
      more.forEach(function (x) { var box = el("div"); box.appendChild(el("h4", null, x[0])); box.appendChild(el("p", null, x[1])); grid.appendChild(box); });
      body.appendChild(grid);
    }
    if (p.byAi) body.appendChild(el("p", "small lv-ai", "Written with AI from your own answers. AI can make mistakes, so please check we haven't told a lie on any of your documents."));
  }

  // ---- 1c. My CV: their current CV, with Update and Remove ----------------------
  function cvState(j) {
    var has = j && j.has;
    $("mycv-status").textContent = has ? "Your current CV: " + j.fileName + ", added " + niceDate(j.addedAt) + "." : "No CV added yet.";
    $("mycv-pick-text").textContent = has ? "Update with a newer version" : "Add my current CV";
    show("mycv-dl", !!has); show("mycv-del", !!has);
    if (has) { show("reg-build-row", true); show("reg-build-note", true); }
  }
  getJson("/api/my-cv").then(cvState);
  $("mycv-file").addEventListener("change", function () {
    var f = this.files && this.files[0]; this.value = "";
    if (!f) return;
    if (!/\.(pdf|docx)$/i.test(f.name)) { $("mycv-status").textContent = "Please use a Word (.docx) or PDF file."; return; }
    var fd = new FormData(); fd.append("cv", f, f.name);
    $("mycv-status").textContent = "Reading and saving your CV\u2026";
    fetch("/api/my-cv", { method: "POST", credentials: "same-origin", body: fd })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || "We couldn't save your CV just now."); return j; }); })
      .then(function (j) { cvState(j); $("mycv-status").textContent += " Now press Build my profile from my documents to use it."; })
      .catch(function (e) { $("mycv-status").textContent = e.message; });
  });
  $("mycv-del").addEventListener("click", function () {
    var b = this;
    if (b.getAttribute("data-sure") !== "1") { b.setAttribute("data-sure", "1"); b.textContent = "Yes, remove my CV"; return; }
    b.removeAttribute("data-sure"); b.textContent = "Remove it";
    fetch("/api/my-cv/delete", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" })
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (j) { cvState({ has: false }); $("mycv-status").textContent = j.message || "Your CV is removed."; });
  });

  // ---- 2. The video highlights reel ------------------------------------------
  // A clip can be on this device (CqReel), in the account (only if they pressed
  // Save to my account), or both. The reel shows whichever there is, this
  // device's copy first.
  var clips = {}, acct = {}, urls = [], order = [], playing = -1, busy = {};
  function freeUrls() { urls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (_) {} }); urls = []; }
  function urlFor(blob) { var u = URL.createObjectURL(blob); urls.push(u); return u; }
  function ext(mime) { return /mp4/.test(mime || "") ? "mp4" : "webm"; }
  function blobOf(id) { return clips[id] ? clips[id].blob : acct[id] && acct[id].blob; }
  function newer(a, b) { return new Date(a || 0).getTime() > new Date(b || 0).getTime() + 5000; }

  function renderReel() {
    freeUrls();
    var box = $("reel-slots"); box.textContent = "";
    order = [];
    REEL.forEach(function (p, i) {
      var c = clips[p.id], a = acct[p.id], blob = blobOf(p.id), li = el("li", "lv-slot" + (blob ? " has" : ""));
      li.appendChild(el("span", "lv-n", String(i + 1)));
      li.appendChild(el("b", null, p.title));
      if (blob) {
        order.push(p.id);
        var u = urlFor(blob);
        var vid = el("video"); vid.controls = true; vid.setAttribute("playsinline", ""); vid.preload = "metadata"; vid.src = u + "#t=0.1";
        vid.setAttribute("aria-label", "Clip " + (i + 1) + ": " + p.title);
        li.insertBefore(vid, li.firstChild);
        var where = c && a ? "On this device and in your account" : a ? "In your account" : "On this device only";
        li.appendChild(el("small", null, (c && c.dur ? mmss(c.dur) + ". " : "") + where + "."));
        var acts = el("p", "lv-slot-acts");
        var again = el("a", null, "Record again"); again.href = "/intro-video.html?part=" + encodeURIComponent(p.id);
        var save = el("a", null, "Save a copy"); save.href = u; save.setAttribute("download", "my-intro-clip-" + (i + 1) + "-" + p.id + "." + ext(blob.type));
        acts.appendChild(again); acts.appendChild(save);
        if (c && (!a || newer(c.savedAt, a.savedAt))) {
          var up = el("button", "lv-del lv-up", busy[p.id] ? "Saving\u2026" : a ? "Update my account copy" : "Save to my account"); up.type = "button";
          up.disabled = !!busy[p.id];
          up.addEventListener("click", function () { saveToAccount(p.id); });
          acts.appendChild(up);
        }
        var del = el("button", "lv-del", "Delete"); del.type = "button";
        del.addEventListener("click", function () { askDelete(li, p); });
        acts.appendChild(del);
        li.appendChild(acts);
      } else {
        li.appendChild(el("small", null, p.time));
        var go = el("a", "lv-slot-go", "Record this clip"); go.href = "/intro-video.html?part=" + encodeURIComponent(p.id);
        li.appendChild(go);
      }
      box.appendChild(li);
    });
    show("reel-play", order.length > 0);
    $("reel-record").textContent = order.length === REEL.length ? "Re-record a clip, step by step" : order.length ? "Record the rest, step by step" : "Record my clips, step by step";
    $("reel-record").href = "/intro-video.html" + (order.length && order.length < REEL.length ? "?part=" + encodeURIComponent(REEL.filter(function (p) { return !blobOf(p.id); })[0].id) : "");
    if (playing >= 0 && !order.length) stopReel();
  }

  // Save to my account: only when they press it, one clip at a time.
  function saveToAccount(id) {
    var c = clips[id]; if (!c || busy[id]) return;
    busy[id] = true; renderReel();
    fetch("/api/account/clips/" + encodeURIComponent(id), { method: "POST", credentials: "same-origin", headers: { "Content-Type": (c.blob.type || "video/webm").split(";")[0] }, body: c.blob })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || "We couldn't save that clip just now. Please try again."); return j; }); })
      .then(function (j) { acct[id] = { blob: null, savedAt: new Date().toISOString() }; $("reel-msg").textContent = j.message || "Saved to your account."; })
      .catch(function (e) { $("reel-msg").textContent = e.message; })
      .then(function () { busy[id] = false; renderReel(); });
  }
  // Deleting asks once, on the card itself, and takes the clip off this device and the account.
  function askDelete(li, p) {
    if (li.querySelector(".lv-sure")) return;
    var both = clips[p.id] && acct[p.id];
    var q = el("p", "lv-sure");
    q.appendChild(document.createTextNode(both ? "Delete this clip from this device and your account? " : acct[p.id] ? "Delete this clip from your account? " : "Delete this clip from this device? "));
    var yes = el("button", "lv-del", "Yes, delete it"), no = el("button", "lv-del", "Keep it");
    yes.type = no.type = "button";
    yes.addEventListener("click", function () {
      var jobs = [];
      if (clips[p.id] && window.CqReel) jobs.push(window.CqReel.remove(me.reelKey, p.id));
      if (acct[p.id]) jobs.push(fetch("/api/account/clips/" + encodeURIComponent(p.id) + "/delete", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" })
        .then(function (r) { if (!r.ok) throw new Error("We couldn't remove it from your account just now. Please try again."); }));
      Promise.all(jobs).then(function () { delete clips[p.id]; delete acct[p.id]; $("reel-msg").textContent = "Clip deleted."; renderReel(); })
        .catch(function (e) { $("reel-msg").textContent = e.message; });
    });
    no.addEventListener("click", function () { q.remove(); });
    q.appendChild(yes); q.appendChild(no); li.appendChild(q); yes.focus();
  }
  // Play my reel: every clip, in order, one after the other.
  function playAt(k) {
    var v = $("reel-video"), id = order[k];
    if (!id) { stopReel(true); return; }
    playing = k;
    var p = REEL.filter(function (x) { return x.id === id; })[0];
    v.src = urlFor(blobOf(id));
    $("reel-now").textContent = "Playing " + (k + 1) + " of " + order.length + ": " + p.title;
    var pl = v.play && v.play(); if (pl && pl.catch) pl.catch(function () {});
  }
  function stopReel(done) {
    playing = -1;
    var v = $("reel-video"); try { v.pause(); } catch (_) {}
    $("reel-now").textContent = done ? "That's your reel. " + order.length + " of " + REEL.length + " clips." : "";
    $("reel-play").textContent = "\u25B6 Play my reel";
  }
  $("reel-video").addEventListener("ended", function () { if (playing >= 0) playAt(playing + 1); });
  $("reel-play").addEventListener("click", function () {
    if (!order.length) return;
    show("reel-player", true);
    $("reel-play").textContent = "\u21BB Play from the start";
    playAt(0);
    $("reel-player").scrollIntoView({ block: "nearest", behavior: "smooth" });
  });

  function loadReel() {
    var local = (window.CqReel && window.CqReel.available && me.reelKey)
      ? window.CqReel.list(me.reelKey).catch(function () { $("reel-note").textContent = "We couldn't open the clips saved in this browser. If it's in private mode, use Save to my account instead."; return []; })
      : Promise.resolve([]);
    var saved = getJson("/api/account/clips").then(function (j) { return (j && j.clips) || []; });
    Promise.all([local, saved]).then(function (r) {
      clips = {}; acct = {};
      r[0].forEach(function (c) { if (c && c.blob) clips[c.part] = c; });
      // Clips in the account but not on this device: fetch them to play here.
      return Promise.all(r[1].map(function (a) {
        acct[a.part] = { savedAt: a.savedAt, blob: null };
        if (clips[a.part]) return null;
        return fetch("/api/account/clips/" + encodeURIComponent(a.part), { credentials: "same-origin", cache: "no-store" })
          .then(function (x) { return x.ok ? x.blob() : null; }).then(function (b) { if (b) acct[a.part].blob = b; }).catch(function () {});
      }));
    }).then(renderReel, renderReel);
  }

  // ---- 3. From your recruiter (as before) -------------------------------------
  var body = $("prof-body"), pick = $("prof-pick");
  function renderRecruiter(d) {
    $("prof-from").textContent = [d.job_title ? "For " + d.job_title : "", d.company ? "with " + d.company : "", "saved " + niceDate(d.created_at)].filter(Boolean).join(", ");
    var dl = $("prof-dl");
    dl.href = "/api/account/documents/" + encodeURIComponent(d.id) + "/file";
    dl.setAttribute("download", d.file_name || "Profile.pdf");
    body.textContent = "";
    body.appendChild(el("p", "small", "Loading your profile…"));
    fetch("/api/account/documents/" + encodeURIComponent(d.id) + "/view", { credentials: "same-origin", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        body.textContent = "";
        if (j && j.view) {
          var v = j.view;
          if (v.headline) body.appendChild(el("p", "prof-headline", v.headline));
          v.sections.forEach(function (s, i) {
            var det = el("details", "lv-job prof-sec"); det.id = "prof-s" + i;
            if (i < 2) det.open = true;
            var sum = el("summary"); sum.appendChild(el("b", null, s.heading)); det.appendChild(sum);
            s.paras.forEach(function (p) { det.appendChild(el("p", null, p)); });
            if (s.items.length) { var ul = el("ul", "lv-dot"); s.items.forEach(function (x) { ul.appendChild(el("li", null, x)); }); det.appendChild(ul); }
            body.appendChild(det);
          });
        } else {
          // Saved before profiles came with a readable copy: show the PDF itself.
          var f = el("iframe", "prof-pdf");
          f.title = "Your profile";
          f.src = "/api/account/documents/" + encodeURIComponent(d.id) + "/file?inline=1";
          body.appendChild(f);
          body.appendChild(el("p", "small", "If it doesn't show on your phone, press Download PDF."));
        }
      })
      .catch(function () { body.textContent = ""; body.appendChild(el("p", "small", "We couldn't show it just now. Press Download PDF to read it.")); });
  }
  document.addEventListener("cq:docs", function (e) {
    var profiles = (e.detail || []).filter(function (d) { return d.kind === "profile" && /pdf/.test(d.mime_type || ""); })
      .sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); });
    // The recruiter's profile itself stays in My documents (Neil, 19 Dec 2026):
    // it feeds "Build my profile from my documents" instead of showing here.
    show("lv-recruiter", false);
    show("reg-build-row", true); show("reg-build-note", true);
    pick.textContent = "";
    pick.classList.toggle("hidden", profiles.length < 2);
    if (!profiles.length) return;
    if (profiles.length > 1) profiles.forEach(function (d, i) {
      var b = el("button", "btn btn-ghost small-btn", d.job_title || d.title || ("Profile " + (i + 1)));
      b.type = "button"; b.setAttribute("aria-pressed", i === 0 ? "true" : "false");
      b.addEventListener("click", function () { [].forEach.call(pick.children, function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); renderRecruiter(d); });
      pick.appendChild(b);
    });
    renderRecruiter(profiles[0]);
  });

  // ---- Start --------------------------------------------------------------------
  getJson("/api/account/me").then(function (j) {
    if (!j || !j.signedIn) return; // account.js sends them to sign in
    me.name = j.name || ""; me.reelKey = j.reelKey || "";
    loadReel();
    return getJson("/api/profile-view").then(function (v) {
      v = v || { empty: true };
      // No CV yet but a registration profile: their own words say hello.
      if (v.empty && v.registration && v.registration.profile && v.registration.profile.about) { v = { empty: false, first: "", lead: v.registration.profile.about, registration: v.registration, cards: [], jobs: [], more: [], values: [], reel: v.reel }; }
      renderCv(v); renderReg(v.registration); renderReel();
    });
  });
  window.addEventListener("pagehide", freeUrls);

  // Deleting the account clears the clips on this device too.
  document.addEventListener("cq:deleted", function () {
    if (me.reelKey && window.CqReel) window.CqReel.clear(me.reelKey).catch(function () {});
  });
})();
