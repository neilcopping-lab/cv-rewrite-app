/* The trusted adult's page for the Comquat Talent Showcase (lib/showcaseLink.js).
   Shows what the young person has asked to join. Only pressing Yes counts. */
(function () {
  "use strict";
  var panel = document.getElementById("sa-panel"), msg = document.getElementById("sa-msg");
  var t = new URLSearchParams(location.search).get("t") || "";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function say(text, bad) { msg.textContent = text || ""; msg.className = "msg" + (bad ? " bad" : ""); }
  function done(first) {
    panel.innerHTML = '<h2>Thank you</h2><p>' + esc(first) + ' is now in the Comquat Talent Showcase. A partner recruitment agency near them will be in touch with them to arrange an interview.' +
      '</p><p>If you change your mind, ' + esc(first) + ' can leave at any time from their account, and their card comes down straight away. If you have a worry, <a href="/safeguarding.html#report">tell us here</a>.</p>';
    panel.focus();
  }
  fetch("/api/showcase/adult?t=" + encodeURIComponent(t), { credentials: "same-origin" }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); }).then(function (x) {
    if (!x.ok) { panel.innerHTML = "<p>" + esc(x.d.error || "This link doesn't work.") + "</p>"; return; }
    var d = x.d, first = d.seeker || "They";
    if (d.done) { done(first); return; }
    panel.innerHTML =
      '<h2>Hello ' + esc(String(d.adult || "").split(" ")[0]) + '</h2>' +
      '<p>' + esc(first) + ' has asked to join the Comquat Talent Showcase, from The Com\'mon People. It puts job seekers in front of employers, through a partner recruitment agency near them.</p>' +
      '<h3>What happens</h3><ul class="sa-list">' +
      '<li>A recruiter at the agency interviews ' + esc(first) + ' and helps write their profile. You\'re welcome to sit in on the interview.</li>' +
      '<li>' + esc(first) + ' and the recruiter both check and sign off the profile before anyone sees it.</li>' +
      '<li>Employers first see an anonymised card: no name, photo or contact details.</li>' +
      '<li>Employers only see more after they\'ve signed the agency\'s terms and ' + esc(first) + ' has said yes. Their name only goes when an interview is agreed.</li>' +
      '<li>' + esc(first) + ' can leave at any time, and their card comes down straight away.</li></ul>' +
      (d.profile ? '<h3>The profile ' + esc(first) + ' wrote and checked</h3><div class="sa-profile">' + esc(d.profile) + '</div>' : '') +
      ((d.clips || []).length ? '<h3>Their video clips</h3><p class="small">Please check nothing in shot shows where they live or study, like a house number, a school badge or a street sign.</p><div class="sa-clips">' + d.clips.map(function (c) { return '<video controls preload="metadata" playsinline src="/api/showcase/adult/clip/' + encodeURIComponent(c) + '?t=' + encodeURIComponent(t) + '"></video>'; }).join("") + '</div>' : '') +
      '<p>The agency follows its own safeguarding policy for 16 and 17 year olds. <a href="/safeguarding.html">How we keep young people safe</a> and our <a href="/privacy.html#showcase">privacy notice</a>.</p>' +
      '<form id="sa-form" novalidate>' +
      '<label class="check"><input type="checkbox" name="sitIn"' + (d.sitIn ? " checked" : "") + '> I\'d like to sit in on the interview</label>' +
      '<label class="check"><input type="checkbox" name="yes" required> I\'m happy for ' + esc(first) + ' to join the Comquat Talent Showcase</label>' +
      '<div class="row"><button class="btn" type="submit">Yes, I\'m happy for them to join</button></div></form>' +
      '<p class="small muted">Not happy, or don\'t know ' + esc(first) + '? Just close this page. Nothing happens without your yes.</p>';
    var f = document.getElementById("sa-form");
    f.onsubmit = function (e) {
      e.preventDefault();
      if (!f.yes.checked) { say("Tick to say you're happy for them to join.", true); return; }
      var btn = f.querySelector("button"); btn.disabled = true; say("Saving…");
      fetch("/api/showcase/adult", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ t: t, yes: true, sitIn: f.sitIn.checked }) })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (x) { if (!x.ok) { btn.disabled = false; say(x.d.error || "Something went wrong.", true); return; } say(""); done(first); })
        .catch(function () { btn.disabled = false; say("We couldn't connect just now. Please try again.", true); });
    };
  }).catch(function () { panel.innerHTML = "<p>We couldn't load this just now. Please try again in a minute.</p>"; });
})();
