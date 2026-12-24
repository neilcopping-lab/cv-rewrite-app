// The Com’mon People as an app (17 Dec 2026). On every job seeker page:
//   * lets phones and computers install it
//   * runs any "Put it on my phone" button ([data-install])
//   * when it's been opened from its icon, adds the bar along the bottom
(function () {
  "use strict";
  var d = document, isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var isMacSafari = !isIos && /macintosh/i.test(navigator.userAgent) && /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
  var inApp = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  var evt = null;
  if ("serviceWorker" in navigator) window.addEventListener("load", function () { navigator.serviceWorker.register("/sw.js").catch(function () {}); });

  function css() { if (d.getElementById("cqa-css")) return; var l = d.createElement("link"); l.id = "cqa-css"; l.rel = "stylesheet"; l.href = "/css/cq-app.css?v=20261224x"; d.head.appendChild(l); }
  if (inApp) { d.documentElement.classList.add("cq-inapp"); css(); }
  function each(sel, f) { Array.prototype.forEach.call(d.querySelectorAll(sel), f); }
  // The buttons only show when there's something they can do.
  function buttons() { var can = !inApp && (evt || isIos || isMacSafari); each("[data-install]", function (b) { b.hidden = !can; b.onclick = install; }); each("[data-install-box]", function (b) { b.hidden = !can; if (b.classList.contains("hidden") && can) b.classList.remove("hidden"); }); }
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); evt = e; buttons(); });
  window.addEventListener("appinstalled", function () { evt = null; each("[data-install],[data-install-box]", function (b) { b.hidden = true; }); });

  function install() {
    if (evt) { evt.prompt(); evt = null; return; }
    css();
    var was = d.activeElement, back = d.createElement("div"); back.className = "cqa-back"; back.setAttribute("role", "dialog"); back.setAttribute("aria-modal", "true"); back.setAttribute("aria-labelledby", "cqa-h");
    back.innerHTML = '<div class="cqa-box"><h2 id="cqa-h">' + (isIos ? "Put it on your home screen" : "Put it in your Dock") + "</h2><ol>" + (isIos
      ? "<li>In Safari, tap the <b>three dots</b> by the address bar, then <b>Share</b>. No dots? Tap the <b>Share</b> button, the square with an arrow.</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>. Look for the pink icon.</li>"
      : "<li>In Safari's menu, open <b>File</b>.</li><li>Choose <b>Add to Dock</b>, then press <b>Add</b>.</li>") + '</ol><button type="button">Got it</button></div>';
    function shut() { back.remove(); d.removeEventListener("keydown", key); if (was && was.focus) was.focus(); }
    function key(e) { if (e.key === "Escape") shut(); if (e.key === "Tab") { e.preventDefault(); back.querySelector("button").focus(); } }
    back.addEventListener("click", function (e) { if (e.target === back || e.target.tagName === "BUTTON") shut(); }); d.addEventListener("keydown", key);
    d.body.appendChild(back); back.querySelector("button").focus();
  }

  var I = { home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", find: "M10.5 4a6.5 6.5 0 104 11.6L20 21M10.5 4a6.5 6.5 0 014 11.6", cv: "M6 3h9l4 4v14H6zM9 11h7M9 15h7", hunt: "M5 5h14v15H5zM9 3v4M15 3v4M8 13l3 3 5-6", me: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-5 4-7 8-7s7 2 8 7" };
  function bar(findOn) {
    if (!inApp || d.querySelector(".cqa-tabs")) return;
    css(); d.body.classList.add("cq-standalone");
    var p = location.pathname, h = location.hash, tabs = [["home", "Home", "/jobseekers.html", /^\/jobseekers/.test(p)]];
    if (findOn) tabs.push(["find", "Job Finder", "/job-finder.html", /^\/job-finder/.test(p)]);
    tabs.push(["cv", "My CV", "/app.html", /^\/(app\.html|master|cv-builder)?/.test(p) && /^\/(app\.html|master\.html|cv-builder\.html|)$/.test(p)]);
    tabs.push(["hunt", "Job hunt", "/account/me.html#hunt-card", /^\/account\/me/.test(p) && /hunt/.test(h)]);
    tabs.push(["me", "Me", "/account/me.html", /^\/account/.test(p) && !/hunt/.test(h)]);
    var n = d.createElement("nav"); n.className = "cqa-tabs"; n.setAttribute("aria-label", "App");
    n.innerHTML = tabs.map(function (t) { return '<a href="' + t[2] + '"' + (t[3] ? ' aria-current="page"' : "") + '><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' + I[t[0]] + '"/></svg>' + t[1] + "</a>"; }).join("");
    d.body.appendChild(n);
    if (!bar.on) { bar.on = true; window.addEventListener("hashchange", function () { var o = d.querySelector(".cqa-tabs"); if (o) o.remove(); bar(findOn); }); }
  }
  function go() {
    buttons();
    if (inApp) {
      each(".cqh-brand", function (b) { b.href = "/jobseekers.html"; }); // the logo goes to the app's own home, not out to the website
      var was = null; try { was = sessionStorage.getItem("cq-find"); } catch (_) {}
      if (was !== null) bar(was === "1");
      else fetch("/api/job-finder", { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (j) { try { sessionStorage.setItem("cq-find", j.on ? "1" : "0"); } catch (_) {} bar(!!j.on); }).catch(function () { bar(false); });
      // An iPhone opens emailed links in Safari, not in here, so a link wouldn't sign them in.
      var link = d.getElementById("form-link"); if (isIos && link) { var m = d.createElement("p"); m.className = "small"; m.innerHTML = "<b>In the app on an iPhone, use your password.</b> The link in our email opens in Safari, so it won't sign you in here."; link.parentNode.insertBefore(m, link); }
    }
  }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", go); else go();
})();
