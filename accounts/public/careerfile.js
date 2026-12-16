// My account: Your career file. Everything kept from making CVs, shown in full,
// with a way to take anything out, switch it off or empty it.
(function () {
  "use strict";
  var card = document.getElementById("career-card");
  if (!card) return;
  var body = card.querySelector("[data-body]"), msg = card.querySelector("[data-msg]"), file = null;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function call(b) { return fetch("/api/account/career-file" + (b ? "" : "?full=1"), b ? { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) } : { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "That didn't work. Please try again."); return j; }); }); }
  function day(v) { return v ? String(v).split("-").reverse().join("/") : ""; }
  function del(kind, key, label, line) { return '<button type="button" class="btn btn-ghost" style="padding:6px 12px;font-size:14px" data-kind="' + esc(kind) + '" data-key="' + esc(key) + '"' + (line != null ? ' data-line="' + esc(line) + '"' : "") + ' aria-label="Take out: ' + esc(String(label).slice(0, 60)) + '">Take out</button>'; }
  function row(html, b) { return '<li style="display:flex;gap:14px;justify-content:space-between;align-items:flex-start;padding:10px 0;border-top:1px solid rgba(0,0,0,.12)"><div style="min-width:0;flex:1">' + html + "</div>" + b + "</li>"; }
  function part(title, rows) { return rows.length ? "<details><summary style=\"cursor:pointer;font-weight:700;padding:10px 0\">" + title + " (" + rows.length + ')</summary><ul style="list-style:none;margin:0;padding:0">' + rows.join("") + "</ul></details>" : ""; }
  function draw(j) {
    file = j.file; card.classList.remove("hidden");
    var f = file, empty = !(f.cvs.length || f.answers.length || f.jobs.length);
    body.innerHTML = '<p><button type="button" class="btn ' + (j.on ? "btn-ghost" : "btn-primary") + '" data-on="' + (j.on ? "0" : "1") + '">' + (j.on ? "Switch it off" : "Switch it on") + "</button>" + (empty ? "" : ' <button type="button" class="btn btn-danger" data-empty="1">Empty it</button>') + "</p>" +
      '<p class="small">' + (j.on ? "It's on. Each CV you make adds to it, and the next one reads all of it." : empty ? "It's off, and there's nothing in it." : "It's off. Nothing new goes in and we don't read what's there. It's kept for you until you empty it.") + "</p>" +
      part("CVs", f.cvs.map(function (c) { return row("<strong>" + esc(c.title) + '</strong><br><span class="small">' + (c.kind === "written" ? "Written here" : "You gave us this") + (c.at ? ", " + day(c.at) : "") + '</span><details><summary class="small" style="cursor:pointer;padding:6px 0">Read it</summary><pre style="white-space:pre-wrap;font:inherit;font-size:15px">' + esc(c.text) + "</pre></details>", del("cvs", c.id, c.title)); })) +
      part("Your answers", f.answers.map(function (a) { return row('<span class="small">' + esc(a.q || a.topic) + "</span><br>" + esc(a.a), del("answers", a.id, a.a)); })) +
      part("Jobs and the lines you've used", f.jobs.map(function (x, i) { return row("<strong>" + esc([x.title, x.company].filter(Boolean).join(", ")) + '</strong><br><span class="small">' + esc(x.dates) + '</span><ul style="list-style:none;margin:6px 0 0;padding:0">' + x.lines.map(function (l) { return row(esc(l), del("jobs", i, l, l)); }).join("") + "</ul>", del("jobs", i, x.title)); })) +
      part("Skills", f.skills.map(function (x, i) { return row("<strong>" + esc(x.skill) + ".</strong> " + esc(x.proof), del("skills", i, x.skill)); })) +
      part("What you're like", f.words.map(function (x, i) { return row("<strong>" + esc(x.word) + ".</strong> " + esc(x.why), del("words", i, x.word)); })) +
      part("Values", f.values.map(function (x, i) { return row("<strong>" + esc(x.value) + ".</strong> " + esc(x.why), del("values", i, x.value)); })) +
      part("Turning points", f.moments.map(function (x, i) { return row(esc([x.when, x.what].filter(Boolean).join(": ")), del("moments", i, x.what)); })) +
      part("What people have said", f.quotes.map(function (x, i) { return row("\u201c" + esc(x.quote) + "\u201d<br><strong>" + esc([x.name, x.role].filter(Boolean).join(", ")) + "</strong>", del("quotes", i, x.name)); })) +
      part("Education", f.education.map(function (x, i) { return row(esc(x), del("education", i, x)); })) +
      part("Interests", f.interests.map(function (x, i) { return row(esc(x), del("interests", i, x)); })) +
      part("How you've introduced yourself", f.openings.map(function (x, i) { return row(esc(x), del("openings", i, x)); }));
  }
  var sure = false;
  card.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b || !card.contains(b)) return;
    var open = [].map.call(body.querySelectorAll(":scope > details"), function (d) { return d.open && d.querySelector("summary").textContent.replace(/ \(.*/, ""); });
    var send;
    if (b.dataset.on) send = { on: b.dataset.on === "1" };
    else if (b.dataset.empty) { if (!sure) { sure = true; b.textContent = "Press again to empty it for good"; return; } sure = false; send = { forget: { kind: "all" } }; }
    else if (b.dataset.kind) send = { forget: { kind: b.dataset.kind, key: b.dataset.key, line: b.dataset.line } };
    else return;
    b.disabled = true; msg.textContent = "Saving…";
    call(send).then(function (j) { draw(j); [].forEach.call(body.querySelectorAll(":scope > details"), function (d) { if (open.indexOf(d.querySelector("summary").textContent.replace(/ \(.*/, "")) >= 0) d.open = true; }); msg.textContent = b.dataset.kind ? "Taken out." : "Saved."; }).catch(function (x) { msg.textContent = x.message; b.disabled = false; });
  });
  call().then(draw).catch(function () {});
})();
