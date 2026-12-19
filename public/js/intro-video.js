// The guided intro video (Neil, 19 Dec 2026): "a version of the pitch video
// that guides people how to record it", feeding the highlights reel on My
// profile.
//
// Four short clips instead of one 90-second performance, one at a time, with
// the tips for each from Field Guide N°02 (lib/journeys.js VIDEO_PARTS):
//   Set up  ->  1 The intro  ->  2 Story one  ->  3 Story two  ->  4 The close  ->  Done
// No AI, so it works with the AI setting on Off too. Clips are kept in this
// browser (public/js/reel-store.js) and only go to the account when the person
// presses Save to my account (accounts/clips.js).
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function mmss(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
  function say(t, ok) { var m = $("iv-msg"); m.textContent = t || ""; m.className = "msg" + (t ? (ok ? " ok" : " err") : ""); }
  var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Used only if the parts can't be fetched from the account.
  var PARTS = [
    { id: "intro", title: "The intro, as a person", time: "15 to 25 seconds", putIn: "Your name, the role and the company, once. One line on how you got here. When you're at your best. One real, specific thing from outside work.", leaveOut: "\"I'm passionate about\". Saying sorry for sending a video. Every job you've ever had.", placeholder: "Hi, I'm (name), applying for (role)\nGot into it through...\nAt my best when...\nOutside work..." },
    { id: "story1", title: "Story one", time: "20 to 30 seconds", putIn: "Four lines: what was going on, what fell to you, what you did, what changed. A number if you have one. Say where it was.", leaveOut: "\"I'm a strong communicator\": show it, don't claim it. Jargon. Vague words like helped or worked on.", placeholder: "Where: \nWhat was going on: \nWhat I did: \nWhat changed: " },
    { id: "story2", title: "Story two", time: "20 to 30 seconds", putIn: "The same four lines, with a different skill on show. One line on why it matters for this job.", leaveOut: "A near copy of story one. A story with no result. A third story: two is the limit.", placeholder: "Where: \nWhat was going on: \nWhat I did: \nWhat changed: " },
    { id: "close", title: "The close, your values", time: "15 to 20 seconds", putIn: "Two or three things you'd bring, said as actions: \"tells the truth when it's awkward\", not \"honesty\". Then: CV attached, happy to chat. Wish them luck with the shortlist.", leaveOut: "\"I'm a team player\". \"I look forward to hearing from you\". A list of five value words.", placeholder: "You'd get someone who...\nWho...\nCV attached, happy to chat any time" },
  ];
  var SAFE = [
    "Nothing in shot that shows where I live or study: no uniform or badge, no street signs, no house number",
    "No address, date of birth or anything personal the job doesn't need",
    "Uploaded as Unlisted, not Public, so only people with the link can see it",
    "Under 18? A parent, carer, teacher or tutor has watched it with me before I send it",
  ];
  // Getting set up, from Field Guide N°02's light, sound and setting stops.
  var SETUP = [
    ["Light", "Face the window or a lamp. No bright light behind you, or you'll be a silhouette."],
    ["Sound", "The quietest room you've got. Door shut, phone on silent in another room."],
    ["Setting", "A plain wall or a tidy shelf. Dress the way you would for the interview."],
    ["Camera", "Steady and at eye level, phone turned sideways. Look at the lens, not at yourself."],
  ];

  var me = { reelKey: "" }, notes = {}, saved = {}, step = "setup", stream = null, rec = null, chunks = [], take = null, takes = {}, t0 = 0, tick = 0, counting = 0;
  var range = function (p) { var n = String(p.time || "").match(/\d+/g) || [15, 30]; return [Number(n[0]), Number(n[1] || n[0])]; };
  var partOf = function (id) { return PARTS.filter(function (p) { return p.id === id; })[0]; };
  var recording = function () { return rec && rec.state === "recording"; };

  // ---- the step bar ----------------------------------------------------------
  function steps() {
    var nav = $("iv-steps"); nav.textContent = "";
    var all = [["setup", "Set up"]].concat(PARTS.map(function (p, i) { return [p.id, (i + 1) + ". " + p.title]; })).concat([["done", "Your reel"]]);
    all.forEach(function (s) {
      var b = el("button", "iv-step" + (s[0] === step ? " on" : "") + (saved[s[0]] ? " done" : ""), s[1]);
      b.type = "button";
      if (s[0] === step) b.setAttribute("aria-current", "step");
      if (saved[s[0]]) b.setAttribute("aria-label", s[1] + ", saved");
      b.addEventListener("click", function () { if (!recording() && !counting) go(s[0]); });
      nav.appendChild(b);
    });
  }

  // ---- what the coach panel says ------------------------------------------------
  function coachSetup(c) {
    c.appendChild(el("h2", null, "Get set up first"));
    c.appendChild(el("p", null, "You'll record four short clips, one at a time: who you are, two quick stories from your work, and what you'd bring. Each one is 15 to 30 seconds. Nobody gets it right first time, so record each one as often as you like and keep the best."));
    var ul = el("ul", "iv-tips");
    SETUP.forEach(function (t) { var li = el("li"); li.appendChild(el("b", null, t[0])); li.appendChild(el("span", null, t[1])); ul.appendChild(li); });
    c.appendChild(ul);
    c.appendChild(el("p", "small", "Turn your camera on to check how you look. The lines show where your eyes should sit: about a third of the way down, with your shoulders in shot."));
    var go1 = el("button", "btn btn-primary", "I'm set up. On to clip 1"); go1.type = "button";
    go1.addEventListener("click", function () { go(PARTS[0].id); });
    var p = el("p", "iv-next"); p.appendChild(go1); c.appendChild(p);
    var g = el("p", "small"); g.appendChild(document.createTextNode("Want the whole story first? "));
    var a = el("a", null, "Read Field Guide N°02, The 90 Seconds That Get You In The Room"); a.href = "https://the-common-people.com/guide-video-intro.html"; a.target = "_blank"; a.rel = "noopener";
    g.appendChild(a); c.appendChild(g);
  }
  function coachPart(c, p) {
    var i = PARTS.indexOf(p), r = range(p);
    c.appendChild(el("p", "iv-kick", "Clip " + (i + 1) + " of " + PARTS.length + ". " + p.time));
    c.appendChild(el("h2", null, p.title));
    var tips = el("div", "iv-pl");
    var a = el("p"); a.appendChild(el("b", null, "Put in: ")); a.appendChild(document.createTextNode(p.putIn || "")); tips.appendChild(a);
    var b = el("p"); b.appendChild(el("b", null, "Leave out: ")); b.appendChild(document.createTextNode(p.leaveOut || "")); tips.appendChild(b);
    c.appendChild(tips);
    var mine = String(notes[p.id] || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
    c.appendChild(el("h3", null, mine.length ? "Your notes" : "Prompts to talk from"));
    var ul = el("ul", "iv-notes" + (mine.length ? "" : " eg"));
    (mine.length ? mine : String(p.placeholder || "").split("\n").filter(Boolean)).forEach(function (l) { ul.appendChild(el("li", null, l)); });
    c.appendChild(ul);
    if (!mine.length) {
      var w = el("p", "small"); w.appendChild(document.createTextNode("Want to jot your notes down first? "));
      var lk = el("a", null, "Write them in the Pitch video planner"); lk.href = "/video"; w.appendChild(lk);
      w.appendChild(document.createTextNode(" and they'll show here."));
      c.appendChild(w);
    }
    c.appendChild(el("p", "iv-how", "Say it out loud once with your notes. Then put them away and tell it to the lens, like you're telling a friend. Aim for " + r[0] + " to " + r[1] + " seconds."));
    if (saved[p.id]) c.appendChild(el("p", "iv-have", "This clip is already in your reel. Record it again and keep the new one to replace it."));
    var nx = el("p", "iv-next");
    var skip = el("button", "linkbtn", i < PARTS.length - 1 ? "Skip to clip " + (i + 2) : "Skip to your reel"); skip.type = "button";
    skip.addEventListener("click", function () { go(i < PARTS.length - 1 ? PARTS[i + 1].id : "done"); });
    nx.appendChild(skip); c.appendChild(nx);
  }
  function coachDone(c) {
    var n = PARTS.filter(function (p) { return saved[p.id]; }).length;
    c.appendChild(el("h2", null, n === PARTS.length ? "That's your reel. Nicely done." : n ? "Your reel so far" : "Your reel is empty so far"));
    var ul = el("ul", "iv-reel");
    PARTS.forEach(function (p, i) {
      var li = el("li", saved[p.id] ? "done" : "");
      li.appendChild(el("b", null, (i + 1) + ". " + p.title));
      var b = el("button", "linkbtn", saved[p.id] ? "Record again" : "Record it now"); b.type = "button";
      b.addEventListener("click", function () { go(p.id); });
      li.appendChild(el("span", null, saved[p.id] ? "In your reel" : "Not recorded yet"));
      li.appendChild(b); ul.appendChild(li);
    });
    c.appendChild(ul);
    c.appendChild(el("h3", null, "Before you share a clip with anyone"));
    var s = el("ul", "iv-safe");
    SAFE.forEach(function (t) { s.appendChild(el("li", null, t)); });
    c.appendChild(s);
    var acts = el("p", "iv-next");
    var prof = el("a", "btn btn-primary", "See my reel on My profile"); prof.href = "/account/me.html#reel";
    var one = el("a", "btn btn-ghost", "Make one styled 90-second video"); one.href = "/video";
    acts.appendChild(prof); acts.appendChild(one); c.appendChild(acts);
    c.appendChild(el("p", "small", "The styled video maker records your whole pitch in one go and adds Comquat colours, captions and a 30-second cut for socials."));
  }

  function go(id) {
    if (recording() || counting) return;
    step = id; take = null; clearTake();
    var c = $("iv-coach"); c.textContent = "";
    var p = partOf(id);
    if (id === "setup") coachSetup(c); else if (id === "done") coachDone(c); else coachPart(c, p);
    document.querySelector(".iv-grid").classList.toggle("is-done", id === "done");
    steps(); camState();
    var on = document.querySelector(".iv-step.on"); if (on && on.scrollIntoView && window.innerWidth <= 640) on.scrollIntoView({ block: "nearest", inline: "center" });
    if (history.replaceState) history.replaceState(null, "", location.pathname + (id === "setup" ? "" : "?part=" + encodeURIComponent(id)));
    c.focus({ preventScroll: true });
    if (window.innerWidth < 900) document.querySelector(".iv-steps").scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
  }

  // ---- the camera ----------------------------------------------------------------
  var TYPES = ["video/mp4;codecs=avc1,mp4a", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];
  var pick = function () { return TYPES.filter(function (t) { return window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t); })[0]; };
  function camState() {
    var on = !!stream, part = partOf(step), done = step === "done";
    $("iv-cam").classList.toggle("hidden", done);
    $("iv-live").classList.toggle("hidden", !on || !!take);
    $("iv-off").classList.toggle("hidden", on || !!take);
    $("iv-frame").classList.toggle("hidden", !on || step !== "setup");
    $("iv-cam-on").classList.toggle("hidden", on);
    $("iv-cam-off").classList.toggle("hidden", !on);
    $("iv-rec").classList.toggle("hidden", !on || !part || !!take);
    $("iv-peek").classList.toggle("hidden", !on || !part || !!take);
    $("iv-timer").classList.toggle("hidden", !part || !on);
    if (part && !take) {
      var i = PARTS.indexOf(part);
      $("iv-rec").textContent = recording() ? "\u25A0 Stop" : "\u25CF Record clip " + (i + 1);
      var r = range(part), cap = r[1] + 10;
      $("iv-min").style.left = (r[0] / cap * 100) + "%"; $("iv-max").style.left = (r[1] / cap * 100) + "%";
      if (!recording()) { $("iv-fill").style.width = "0"; $("iv-clock").textContent = "0:00"; $("iv-now").textContent = "Aim for " + r[0] + " to " + r[1] + " seconds."; }
    }
    if (done) stopCam();
  }
  function startCam() {
    var m = $("iv-cam-msg");
    if (!navigator.mediaDevices || !window.MediaRecorder) { m.textContent = "This browser can't record video. Try Chrome, Edge or Safari, or record on your phone's camera instead and follow the tips."; return; }
    navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" }, audio: true }).then(function (s) {
      stream = s; var v = $("iv-live"); v.srcObject = s;
      var pl = v.play && v.play(); if (pl && pl.catch) pl.catch(function () {});
      m.textContent = step === "setup" ? "Looking good? Check the light is on your face and you can't hear anything in the background." : "";
      camState();
    }).catch(function () { m.textContent = "We couldn't use your camera. Check your browser lets this page use the camera and microphone, then try again."; });
  }
  function stopCam() {
    if (recording()) rec.stop();
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null;
  }
  $("iv-cam-on").addEventListener("click", startCam);
  $("iv-cam-off").addEventListener("click", function () { stopCam(); camState(); $("iv-cam-msg").textContent = "Camera off."; });
  window.addEventListener("pagehide", stopCam);

  // Notes on screen while recording, if they want them. Never in the video.
  function peek() {
    var box = $("iv-prompter"), p = partOf(step);
    var on = $("iv-peek-on").checked && !!stream && !!p && !take;
    box.classList.toggle("hidden", !on);
    if (!on) return;
    box.textContent = "";
    String(notes[p.id] || p.placeholder || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (l) { box.appendChild(el("p", null, l)); });
  }
  $("iv-peek-on").addEventListener("change", peek);

  // 3, 2, 1, then record.
  function countdown(done) {
    var box = $("iv-count"), n = 3;
    counting = 1; box.classList.remove("hidden");
    $("iv-rec").disabled = true;
    (function next() {
      if (n === 0) { box.classList.add("hidden"); counting = 0; $("iv-rec").disabled = false; done(); return; }
      box.textContent = String(n); n--; setTimeout(next, 900);
    })();
  }
  function record() {
    var p = partOf(step); if (!p || !stream) return;
    var type = pick(); chunks = [];
    // About 1.2 megabits a second: sharp enough for a face on a phone, and a 30 second clip stays near 5 MB.
    var opts = { videoBitsPerSecond: 1200000, audioBitsPerSecond: 96000 }; if (type) opts.mimeType = type;
    try { rec = new MediaRecorder(stream, opts); }
    catch (e) { $("iv-cam-msg").textContent = "This browser couldn't start recording. Try Chrome, Edge or Safari."; return; }
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = function () {
      clearInterval(tick);
      var mime = (rec.mimeType || type || "video/webm").split(";")[0], dur = (Date.now() - t0) / 1000;
      takes[p.id] = (takes[p.id] || 0) + 1;
      take = { part: p.id, blob: new Blob(chunks, { type: mime }), dur: dur };
      take.url = URL.createObjectURL(take.blob);
      var v = $("iv-play"); v.src = take.url; v.classList.remove("hidden");
      var dl = $("iv-dl"); dl.href = take.url; dl.setAttribute("download", "my-intro-clip-" + (PARTS.indexOf(p) + 1) + "-" + p.id + (/mp4/.test(mime) ? ".mp4" : ".webm")); dl.classList.remove("hidden");
      $("iv-keep").classList.remove("hidden"); $("iv-again").classList.remove("hidden");
      var r = range(p), k = takes[p.id];
      $("iv-cam-msg").textContent = "Take " + k + ", " + mmss(dur) + ". Watch it back. " +
        (dur < r[0] - 3 ? "A touch short: there's room for one more line. " : dur > r[1] + 5 ? "A bit long: cut a line from your notes rather than talking faster. " : "") +
        (k === 1 ? "Take two is usually the best one." : k >= 3 ? "Three takes is the sweet spot. If it's still not right, it's usually the notes that need cutting, not you." : "Happy with it? Keep it.");
      camState(); peek();
      $("iv-keep").focus();
    };
    rec.start(); t0 = Date.now();
    $("iv-cam-msg").textContent = "Recording. Look at the lens and smile before you start talking.";
    camState(); peek();
    var r = range(p), cap = r[1] + 10;
    tick = setInterval(function () {
      var s = (Date.now() - t0) / 1000;
      $("iv-clock").textContent = mmss(s);
      $("iv-fill").style.width = Math.min(100, s / cap * 100) + "%";
      $("iv-fill").className = "iv-fill" + (s > r[1] ? " over" : s >= r[0] ? " ok" : "");
      $("iv-now").textContent = s < r[0] ? "Keep going." : s <= r[1] ? "Good place to wrap up." : "Time to finish.";
      if (s >= cap) { rec.stop(); $("iv-now").textContent = "We stopped at " + cap + " seconds. Shorter is better."; }
    }, 250);
  }
  $("iv-rec").addEventListener("click", function () {
    if (counting) return;
    if (recording()) { rec.stop(); return; }
    countdown(record);
  });
  function clearTake() {
    var v = $("iv-play"); try { v.pause(); } catch (_) {}
    v.removeAttribute("src"); v.classList.add("hidden");
    $("iv-keep").classList.add("hidden"); $("iv-again").classList.add("hidden"); $("iv-dl").classList.add("hidden");
    if (take && take.url) URL.revokeObjectURL(take.url);
    take = null;
  }
  $("iv-again").addEventListener("click", function () { clearTake(); $("iv-cam-msg").textContent = "Fresh start. Take a breath, smile, then press record."; camState(); peek(); });
  $("iv-keep").addEventListener("click", function () {
    if (!take) return;
    var p = partOf(take.part), i = PARTS.indexOf(p), b = $("iv-keep");
    var onDevice = !!(window.CqReel && window.CqReel.available && me.reelKey);
    b.disabled = true;
    // This browser can't keep clips (private mode, say): the button says Save to my account, and that's what it does.
    var keep = onDevice ? window.CqReel.put(me.reelKey, p.id, take.blob, { dur: take.dur }) : toAccount(p.id, take.blob);
    keep.then(function () {
      saved[p.id] = true;
      say("Clip " + (i + 1) + ", " + p.title + ", is in your reel" + (onDevice ? " on this device. To watch it on any device, press Save to my account on My profile." : " and saved to your account."), true);
      b.disabled = false;
      go(i < PARTS.length - 1 ? PARTS[i + 1].id : "done");
      if (i < PARTS.length - 1) $("iv-cam-msg").textContent = "On to clip " + (i + 2) + ". Read the tips, then press record when you're ready.";
    }).catch(function () {
      b.disabled = false;
      $("iv-cam-msg").textContent = onDevice ? "We couldn't save that clip in this browser (it may be full). Press Save a copy to my device instead." : "We couldn't save that clip to your account just now. Press Save a copy to my device, or try again.";
    });
  });

  function toAccount(part, blob) {
    return fetch("/api/account/clips/" + encodeURIComponent(part), { method: "POST", credentials: "same-origin", headers: { "Content-Type": (blob.type || "video/webm").split(";")[0] }, body: blob })
      .then(function (r) { if (!r.ok) throw new Error("upload"); });
  }

  // ---- start -------------------------------------------------------------------
  var getJson = function (u) { return fetch(u, { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
  getJson("/api/account/me").then(function (j) {
    if (!j || !j.signedIn) { location.replace("/account/?" + (j && j.mfaNeeded ? "mfa=1&" : "") + "next=" + encodeURIComponent(location.pathname + location.search)); return; }
    me.reelKey = j.reelKey || "";
    return Promise.all([
      getJson("/api/master"),
      window.CqReel && me.reelKey ? window.CqReel.list(me.reelKey).catch(function () { return []; }) : Promise.resolve([]),
      getJson("/api/account/clips"),
    ]).then(function (r) {
      var m = r[0];
      if (m && m.journeys && m.journeys.video && m.journeys.video.parts && m.journeys.video.parts.length) PARTS = m.journeys.video.parts;
      if (m && m.journeys && m.journeys.video && m.journeys.video.checks) {
        var safe = m.journeys.video.checks.filter(function (c) { return c.group === "safe"; }).map(function (c) { return c.text; });
        if (safe.length) SAFE = safe;
      }
      notes = (m && m.cv && m.cv.videoPlan) || {};
      (r[1] || []).forEach(function (c) { saved[c.part] = true; });
      ((r[2] && r[2].clips) || []).forEach(function (c) { saved[c.part] = true; });
      if (!window.CqReel || !window.CqReel.available) { say("This browser can't keep clips on this device, so Keep this clip will save each one to your account instead. Only you can watch them.", false); $("iv-keep").textContent = "Save to my account"; }
      var want = new URLSearchParams(location.search).get("part");
      go(want && (partOf(want) || want === "done") ? want : "setup");
    });
  });
})();
