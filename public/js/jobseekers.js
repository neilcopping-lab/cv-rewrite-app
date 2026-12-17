// The app's home page: says hello, shows what's coming up, and opens the parts
// that need an account only when there is one.
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); }, opts = { credentials: "same-origin", cache: "no-store" };
  var get = function (u) { return fetch(u, opts).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
  var day = function (v) { return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date(v)); };
  var find = false, main = function (text, href) { $("main-do").textContent = text; $("main-do").href = href; };

  Promise.all([get("/api/account/me"), get("/api/find-a-job"), get("/api/state")]).then(function (a) {
    var me = a[0], f = a[1], st = a[2];
    if (f && f.on) { find = true; $("do-find").hidden = false; main("Find a job", "/find-a-job.html"); }
    if (me && me.signedIn) {
      $("me").textContent = "My account"; $("me").href = "/account/me.html"; $("do-master").hidden = false;
      var first = String(me.name || "").trim().split(/\s+/)[0], h = new Date().getHours();
      $("hello").textContent = (h < 12 ? "Morning" : h < 18 ? "Afternoon" : "Evening") + (first ? ", " + first : "") + ".";
      $("sub").textContent = "What are we doing today?";
      get("/api/account/jobs").then(week);
    }
    if (st && st.hasCv) { $("sub").textContent = "The CV you were working on is still here."; main("Carry on with my CV", "/app.html"); }
  });

  function week(r) {
    var now = Date.now(), list = ((r && r.jobs) || []).filter(function (j) { return (j.interview_at && new Date(j.interview_at).getTime() > now - 864e5) || j.this_week; })
      .sort(function (a, b) { return (a.interview_at ? new Date(a.interview_at) : 9e15) - (b.interview_at ? new Date(b.interview_at) : 9e15); }).slice(0, 3);
    if (!list.length) return;
    list.forEach(function (j) {
      var li = document.createElement("li"), a = document.createElement("a"), soon = j.interview_at && new Date(j.interview_at).getTime() > now - 864e5;
      a.href = "/account/me.html#hunt-card"; a.textContent = (j.title || "A job you're after") + (j.company ? " at " + j.company : "");
      li.appendChild(a); li.appendChild(document.createTextNode(soon ? " Interview on " + day(j.interview_at) + "." : " One of your two for this week."));
      $("week-list").appendChild(li);
    });
    $("week").hidden = false;
  }
})();
