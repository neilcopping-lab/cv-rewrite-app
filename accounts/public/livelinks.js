// My account: the private links to your Live CVs (accounts/livelink.js). Hidden
// when there aren't any.
(function () {
  "use strict";
  var card = document.getElementById("links-card"); if (!card) return;
  var body = card.querySelector("[data-body]"), msg = card.querySelector("[data-msg]"), sure = "";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function day(v) { return new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); }
  function call(id, b) { return fetch("/api/account/live-links" + (id ? "/" + id : ""), b ? { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) } : { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "That didn't work. Please try again."); return j; }); }); }
  function draw(j, keep) {
    card.classList.toggle("hidden", !j.links.length && !keep);
    body.innerHTML = j.links.map(function (l) {
      return '<li style="padding:14px 0;border-top:1px solid rgba(0,0,0,.12);display:block"><strong>' + esc(l.title) + '</strong><br><a href="' + esc(l.url) + '" target="_blank" rel="noopener" style="overflow-wrap:anywhere">' + esc(l.url.replace(/^https?:\/\//, "")) + '</a><br><span class="small">Works until ' + day(l.until) + ". " + (l.phone ? "Your phone number is on it. " : "") + (l.photo ? "Your photo is on it." : "") + "</span>" +
        '<p style="margin:10px 0 0"><button type="button" class="btn btn-ghost" data-do="keep" data-id="' + esc(l.id) + '">Keep it for 90 more days</button> <button type="button" class="btn btn-danger" data-do="off" data-id="' + esc(l.id) + '">Switch it off</button></p></li>';
    }).join("");
  }
  card.addEventListener("click", function (e) {
    var b = e.target.closest("[data-do]"); if (!b) return;
    var id = b.dataset.id, what = b.dataset.do;
    if (what === "off" && sure !== id) { sure = id; b.textContent = "Press again to switch it off for good"; msg.textContent = "Any CV you've already sent will have a link that no longer works."; return; }
    b.disabled = true;
    call(id, { action: what }).then(function (j) { sure = ""; draw(j, true); msg.textContent = what === "off" ? "It's off, and the page has been deleted." : "Done. That's another 90 days from today."; }).catch(function (x) { b.disabled = false; msg.textContent = x.message; });
  });
  call().then(draw).catch(function () {});
})();
