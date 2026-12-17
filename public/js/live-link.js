// "Send your Live CV as a private link": the same box in CV Rewrite and the CV
// Builder. The page gives it a place to go, <div id="live-link" data-from="cv">,
// and the id of its "it's all true" tick box.
(function () {
  "use strict";
  var box = document.getElementById("live-link");
  if (!box) return;
  var from = box.getAttribute("data-from"), link = null, sure = false;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function day(v) { return new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); }
  function send(url, body) { return fetch(url, body ? { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || "That didn't work. Please try again."); return j; }); }); }
  function tick(id, on, text) { return '<label class="ll-tick" for="' + id + '"><input type="checkbox" id="' + id + '"' + (on ? " checked" : "") + "><span>" + text + "</span></label>"; }
  function say(t) { var m = box.querySelector("[data-msg]"); if (m) m.textContent = t || ""; }
  function ticks() { return tick("ll-phone", link && link.phone, "Show my phone number on the page") + tick("ll-photo", link && link.photo, "Show my photo on the page. You don't need one, and if you're under 18 leave it off."); }
  function draw() {
    sure = false;
    var top = '<h3 class="ll-h">Send your Live CV as a private link</h3>';
    if (!link) box.innerHTML = top + "<p>Don't attach the web page file to an email, because it may get blocked. Send your CV as normal, and put this link with it. The employer presses it and your CV answers their questions.</p>" +
      "<p>Nobody can find it without the link, and we ask Google to leave it alone. It lasts 90 days and you can switch it off any time. Your name, email, town and work history will be on the page. So will anyone you've quoted, so check they're happy with that.</p>" + ticks() +
      '<p><button type="button" class="btn" data-do="make">Make my private link</button></p>';
    else box.innerHTML = top + '<p class="ll-row"><label class="ll-sr" for="ll-url">Your private link</label><input id="ll-url" readonly value="' + esc(link.url) + '"><button type="button" class="btn" data-do="copy">Copy link</button></p>' +
      '<p><a href="' + esc(link.url) + '" target="_blank" rel="noopener">Open it</a> and see what they\'ll see. It works until ' + day(link.until) + ".</p>" +
      (link.old ? "<p><strong>You've changed your CV since.</strong> The link still shows the older one.</p>" : "") +
      tick("ll-oncv", link.onCv, from === "cv" ? "Put the link on my CV and cover letter when I download them" : "Put the link on my CV when I download it") +
      '<details class="ll-more"' + (link.old ? " open" : "") + "><summary>Change what's on the page, or switch it off</summary>" + ticks() +
      '<p><button type="button" class="btn" data-do="make">Put this version on the link</button> <button type="button" class="btn ghost btn-ghost" data-do="off">Switch it off</button></p></details>' +
      "<p>Put it in your email, your cover letter, or the website box on an application form.</p>";
    box.insertAdjacentHTML("beforeend", '<p data-msg role="status" aria-live="polite"></p>');
    box.hidden = false;
  }
  function load() {
    return send("/api/live-link?from=" + from).then(function (j) {
      if (!j.available) { box.hidden = true; return; }
      if (!j.signedIn) { box.hidden = true; return; }
      link = j.link; draw();
    }).catch(function () { box.hidden = true; });
  }
  box.addEventListener("click", function (e) {
    var b = e.target.closest("[data-do]"); if (!b) return;
    var what = b.getAttribute("data-do");
    if (what === "copy") {
      var i = document.getElementById("ll-url"); i.select();
      (navigator.clipboard ? navigator.clipboard.writeText(link.url) : Promise.reject()).then(function () { say("Copied."); }, function () { say("Press Ctrl and C (or Cmd and C) to copy it."); });
      return;
    }
    if (what === "off") {
      if (!sure) { sure = true; b.textContent = "Press again to switch it off for good"; say("Any CV you've already sent will have a link that no longer works."); return; }
      b.disabled = true;
      send("/api/account/live-links/" + link.id, { action: "off" }).then(function () { link = null; draw(); say("It's off, and the page has been deleted."); changed(); }).catch(function (x) { b.disabled = false; say(x.message); });
      return;
    }
    var ok = document.getElementById("confirmTrue");
    if (!ok || !ok.checked) { say("Tick the box first to say you've read your CV through and it's accurate."); if (ok) ok.focus(); return; }
    var had = !!link, want = { from: from, confirmed: true, phone: document.getElementById("ll-phone").checked, photo: document.getElementById("ll-photo").checked };
    b.disabled = true; say("Making your page…");
    (window.cqBeforeLink ? window.cqBeforeLink() : Promise.resolve()).then(function () { return send("/api/live-link", want); })
      .then(function (j) { link = j.link; draw(); say((had ? "Done. The link now shows this version." : "Your link is ready.") + (want.photo && !link.photo ? " We couldn't find a photo to put on it." : "")); if (!had) changed(); })
      .catch(function (x) { b.disabled = false; say(x.message); });
  });
  box.addEventListener("change", function (e) {
    if (e.target.id !== "ll-oncv") return;
    var on = e.target.checked;
    send("/api/account/live-links/" + link.id, { onCv: on }).then(function () { link.onCv = on; say(on ? "It'll be on your next download." : "It won't be on your downloads."); changed(); }).catch(function (x) { e.target.checked = !on; say(x.message); });
  });
  // The preview shows the link too, so the page is told when to draw it again.
  function changed() { document.dispatchEvent(new CustomEvent("cq-link")); }
  window.cqLiveLink = load;
  load();
})();
