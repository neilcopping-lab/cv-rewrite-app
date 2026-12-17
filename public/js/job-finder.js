// Job Finder: one search, several boards, read against the CV in their account.
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); }, SET = null, NOW = null, KEY = "cq-find-last";
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  function call(u, body) { return fetch(u, { method: body ? "POST" : "GET", credentials: "same-origin", cache: "no-store", headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || "Something went wrong at our end. Please try again."); return j; }); }); }
  function job(id) { return new Promise(function (ok, no) { var t0 = Date.now(), lost = 0; (function ask() { setTimeout(function () { call("/api/job/" + id).then(function (j) { if (j.status === "running") { if (Date.now() - t0 > 5 * 60e3) return no(new Error("The job boards are very slow just now. Give it a few minutes and try again.")); return ask(); } if (j.status === "error") return no(new Error(j.error || "That didn't work. Please try again.")); ok(j); }).catch(function (e) { if (++lost > 20) return no(e); ask(); }); }, 1500); })(); }); }
  var money = function (n) { return "£" + Math.round(n).toLocaleString("en-GB"); };
  function pay(j) { if (j.pay) return "Pay: " + j.pay; if (!j.min && !j.max) return "Pay not shown"; var yr = (j.max || j.min) > 1000 ? " a year" : (j.max || j.min) > 100 ? " a day" : " an hour"; return (j.min && j.max && j.min !== j.max ? money(j.min) + " to " + money(j.max) : money(j.max || j.min)) + yr + (j.guessed ? ", " + esc(j.boardName) + "'s estimate" : ""); }
  function ago(v) { var n = Math.floor((Date.now() - new Date(v)) / 864e5); return n < 1 ? "Posted today" : n === 1 ? "Posted yesterday" : "Posted " + n + " days ago"; }
  var WORD = { strong: "Got it", partial: "Partly", gap: "Check" };

  function card(j) {
    var n = (j.rows || []).filter(function (r) { return r.status === "strong"; }).length;
    var date = new Date(j.closes || 0);
    return '<li class="fj-job" data-id="' + esc(j.id) + '"><h3>' + esc(j.title) + '</h3><p class="who">' + esc([j.company, j.town].filter(Boolean).join(", ")) + '</p><p class="bits">' + esc([pay(j), j.apprenticeship ? "Apprenticeship" : "", j.posted ? ago(j.posted) : "", j.closes ? "Closes " + date.toLocaleDateString("en-GB", { day: "numeric", month: "long" }) : ""].filter(Boolean).join(". ")) + "</p>"
      + (j.rows ? "<details><summary>" + (n ? "Your CV shows " + n + " of the " + j.rows.length + " main things it asks for" : "What it asks for, and what to check") + '</summary><ul class="fj-rows">' + j.rows.map(function (r) { return '<li class="' + r.status + '"><em>' + WORD[r.status] + "</em><p>" + esc(r.need) + (r.why ? "<small>" + esc(r.why) + "</small>" : "") + "</p></li>"; }).join("") + "</ul></details>" : j.about ? "<details><summary>What it says</summary><p>" + esc(j.about) + (j.about.length > 400 ? "..." : "") + "</p></details>" : "")
      + '<div class="fj-acts"><button type="button" class="btn" data-cv>Write my CV for this</button><a href="' + esc(j.url) + '" target="_blank" rel="noopener nofollow">See the advert</a><button type="button" class="link" data-save>Save it</button></div>'
      + '<p class="fj-src">' + (j.board === "adzuna" ? '<a href="https://www.adzuna.co.uk" target="_blank" rel="noopener">Jobs by Adzuna</a>' : "From " + esc(j.boardName)) + (j.also.length ? ", also on " + esc(j.also.join(" and ")) : "") + (j.short && j.rows ? ". We could only read the first part of this advert, so check the rest yourself" : "") + ".</p></li>";
  }
  function draw(r) {
    NOW = r; var got = r.jobs.filter(function (j) { return !!j.rows; }).length;
    $("say").innerHTML = (r.quiet.length ? '<p class="fj-warn">' + esc(r.quiet.join(" and ")) + " didn't answer, so these are from the others. Try again in a while.</p>" : "")
      + (!r.total ? '<p class="fj-say"><b>Nothing matched that.</b> Try a wider distance, or a different name for the same job. "Front of house" and "waiter" can find different jobs.</p>'
        : '<h2 class="js-h">' + r.total + (r.total === 1 ? " job" : " jobs") + ", closest to your CV first</h2>" + (got ? '<p class="fj-say">AI has read each advert next to ' + esc(r.from) + ". It can make mistakes, so read the advert yourself before you decide. You don't need everything on the list. If most of it sounds like you, have a go.</p>" : SET.aiOff ? '<p class="fj-say">Your AI setting is Off, so we haven\'t read these against your CV. <a href="/account/me.html#ai">Change it in My account</a></p>' : !SET.cv ? '<p class="fj-warn">We need a CV to compare these with. <a href="/app.html">Write one for a job</a> or <a href="/cv-builder.html">build your master CV</a>, then search again.</p>' : '<p class="fj-say">We couldn\'t read these against your CV just now. Try again in a few minutes.</p>'));
    $("list").innerHTML = r.jobs.map(card).join("");
    $("after").innerHTML = r.left && got ? '<button type="button" class="btn line" id="more">Read the next ' + Math.min(16, r.left) + "</button>" : "";
    if (r.jobs.some(function (j) { return j.apprenticeship; })) $("after").innerHTML += '<p class="fj-src">Apprenticeship adverts are from Find an apprenticeship, © Crown copyright, used under the <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" target="_blank" rel="noopener">Open Government Licence v3.0</a>.</p>';
    if ($("more")) $("more").onclick = function () { var b = this; b.disabled = true; b.textContent = "Reading the adverts..."; call("/api/job-finder/more", { id: r.id }).then(function (x) { return job(x.jobId); }).then(draw).catch(function (e) { b.disabled = false; b.textContent = "Try that again"; bad(e); }); };
  }
  function bad(e) { $("say").innerHTML = '<p class="fj-warn">' + esc(e.message) + "</p>"; }

  $("list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-cv],[data-save]"); if (!b) return;
    var li = b.closest(".fj-job"), was = b.textContent, cv = b.hasAttribute("data-cv"); b.disabled = true; b.textContent = cv ? "One moment..." : "Saving...";
    call("/api/job-finder/save", { id: NOW.id, job: li.dataset.id }).then(function (r) {
      if (cv) { location.href = "/app.html?job=" + encodeURIComponent(r.id); return; }
      b.outerHTML = '<a href="/account/me.html#hunt-card">Saved in My job hunt</a>';
    }).catch(function (x) { b.disabled = false; b.textContent = was; var p = li.querySelector(".fj-err") || document.createElement("p"); p.className = "fj-warn fj-err"; p.style.marginTop = "12px"; p.setAttribute("role", "alert"); p.textContent = x.message; li.appendChild(p); });
  });
  $("form").addEventListener("submit", function (e) {
    e.preventDefault();
    var q = { titles: $("titles").value, town: $("town").value, miles: $("miles").value, hours: $("hours").value, salary: $("salary").value, apprenticeships: $("appr").checked };
    try { sessionStorage.setItem(KEY, JSON.stringify(q)); } catch (_) {}
    var b = $("go"); b.disabled = true; $("list").innerHTML = ""; $("after").innerHTML = "";
    $("say").innerHTML = '<h2 class="js-h">Having a look round</h2><div class="fj-bar"><i></i></div><p class="fj-say">We\'re searching ' + esc(SET.boards.join(", ").replace(/, ([^,]*)$/, " and $1")) + (SET.cv && !SET.aiOff ? ", then reading the adverts against your CV. It takes about a minute." : ".") + "</p>";
    call("/api/job-finder/search", q).then(function (r) { return job(r.jobId); }).then(function (r) { draw(r); $("say").scrollIntoView({ block: "start" }); }).catch(bad).then(function () { b.disabled = false; });
  });

  function gate(h, p, href, label) { $("gate").hidden = false; $("gate").innerHTML = '<h2 class="js-h">' + h + '</h2><p class="fj-say">' + p + '</p><a class="btn" href="' + href + '">' + label + "</a>"; }
  call("/api/job-finder").then(function (r) {
    SET = r;
    if (!r.on) return gate("This one's nearly ready", "We're setting up the job boards. In the meantime, paste any advert you've found and we'll write your CV for it.", "/app.html", "Write a CV for a job");
    if (!r.signedIn) return gate("Sign in first", "It's free. We compare jobs with the CV in your account, so we need to know which one's yours.", "/account/?next=" + encodeURIComponent("/job-finder.html"), "Sign in or join");
    var last = null; try { localStorage.removeItem(KEY); last = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch (_) {} // gone when they close the tab
    if (last) { ["titles", "town", "miles", "hours", "salary"].forEach(function (k) { if (last[k]) $(k).value = last[k]; }); $("appr").checked = last.apprenticeships !== false; if (last.hours || last.salary) document.querySelector(".fj-more").open = true; }
    if (!$("town").value && r.cv && r.cv.town) $("town").value = r.cv.town;
    $("uses").textContent = r.cv ? "We'll use " + r.cv.from + ". The job boards only get the job title, the place and your filters. Nothing about you." : "You haven't got a CV saved yet, so we can show you jobs but not compare them.";
    if (r.demo) { var p = document.createElement("p"); p.className = "fj-warn"; p.innerHTML = "<b>Example jobs only.</b> These are made up, so you can see how it works."; $("form").before(p); }
    if (r.testing) { var t = document.createElement("p"); t.className = "fj-warn"; t.innerHTML = "<b>You're trying this out.</b> Nobody else can see it yet. The jobs are real."; $("form").before(t); }
    $("form").hidden = false;
    if (!$("titles").value) call("/api/account/me").then(function (m) { var roles = ((m.profileExtras || {}).roles || []).slice(0, 3); if (roles.length && !$("titles").value) $("titles").value = roles.join(", "); }).catch(function () {});
  }).catch(bad);
})();
