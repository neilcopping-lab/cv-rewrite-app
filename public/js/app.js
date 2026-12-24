/* Thumbnails that fail to load fade out (no inline handler, for the content policy). */
document.addEventListener("error", function (e) { var t = e.target; if (t && t.matches && t.matches("img[data-fade-on-error]")) t.style.opacity = ".3"; }, true);
// Front-end flow controller for the four steps. Talks to the JSON API in
// server.js. Kept dependency-free and small.
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
let STATE = { questions: [], answers: [], cv: null, designs: [], designId: null };

function showStep(n) {
  $$(".panel").forEach((p) => p.classList.remove("active"));
  $("#p" + n).classList.add("active");
  $$(".steps .s").forEach((s) => {
    const step = +s.dataset.step;
    s.classList.toggle("active", step === n);
    s.classList.toggle("done", step < n);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function busy(el, on, msg) { el.innerHTML = on ? `<span class="spinner"></span> ${msg || "Working…"}` : (msg || ""); }

// Fetch the current rewritten CV from the server and paint step 3. Used on load
// (after reload / sign-in) and before showing step 3, so it's never blank.
async function ensureDraft() {
  if (STATE.pendingDraft) { renderDraft(STATE.pendingDraft); return true; }
  try {
    const j = await api("/api/draft");
    if (j && j.ok) { STATE.cv = j.cv; STATE.softDone = true; renderDraft(j); return true; }
  } catch (_) {}
  return false;
}

// Let the user click back to a step they've already completed. Going to step 3
// re-paints the rewritten CV from the server if the browser dropped it.
function bindStepTabs() {
  $$(".steps .s").forEach((tab) => {
    tab.style.cursor = "pointer";
    tab.addEventListener("click", async () => {
      const n = +tab.dataset.step;
      // On step 3, the step 4 tab acts like "Choose a design" (and explains if
      // there are flagged details still to sort).
      if (n === 4 && $("#p3") && $("#p3").classList.contains("active") && $("#go3")) { $("#go3").click(); return; }
      if (!tab.classList.contains("done") && !tab.classList.contains("active")) return; // no skipping ahead
      if (n === 3) { await ensureDraft(); }
      showStep(n);
    });
  });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindStepTabs);
else bindStepTabs();

// A pool of warm, plain-spoken messages that pop up while the AI works. Shown
// in a random order each time so it feels alive, not scripted.
const FUN_MESSAGES = [
  "Pop the kettle on, this bit can take a minute or two.",
  "Reading your CV properly, not just skimming it.",
  "Lining you up against the advert, line by line.",
  "Writing it in your own voice, not robot-speak.",
  "Double-checking every number traces back to you.",
  "No inventing, no fluff. Just the real you, sharpened.",
  "Good CVs are worth a short wait. Nearly there.",
  "Making you look brilliant on paper. Hang tight."
];
function shuffle(a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

// Progress countdown shown while a long step runs. Fills a bar toward ~92%
// over an estimate, counts seconds up, and rotates reassuring messages (in a
// random order). The returned object's done()/fail() finish it.
function startProgress(hostId, estimate, messages) {
  messages = shuffle(messages && messages.length ? messages : FUN_MESSAGES);
  let host = document.getElementById(hostId);
  if (!host) {
    host = document.createElement("div");
    host.id = hostId;
    const anchor = document.getElementById(hostId.replace("prog", "go")) || document.body;
    (anchor.parentNode || document.body).appendChild(host);
  }
  host.innerHTML =
    '<div class="progress"><div class="bar"><i></i></div>' +
    '<div class="meta"><span class="msg"></span><span class="secs">0s</span></div>' +
    '<div class="eta">' + (hostId === "prog1" ? "Usually about a minute" : "Usually 3 to 5 minutes, because we read every line of your CV. A long one can take more") + '. You can keep this tab open.</div></div>';
  const fill = host.querySelector(".bar > i");
  const secsEl = host.querySelector(".secs");
  const msgEl = host.querySelector(".msg");
  const t0 = Date.now();
  let mi = 0, slow = false;
  msgEl.textContent = messages[0] || "Working";
  // Dad jokes, if they'd like some, while the CV itself is being written.
  const jokes = (hostId === "prog2" || hostId === "prog3") && typeof window !== "undefined" && window.DadJokes ? window.DadJokes.start(host) : null;
  const timer = setInterval(() => {
    const sec = (Date.now() - t0) / 1000;
    secsEl.textContent = Math.floor(sec) + "s";
    const pct = Math.min(92, (1 - Math.exp(-sec / (estimate * 0.55))) * 100);
    fill.style.width = pct.toFixed(1) + "%";
    if (jokes) jokes.tick(pct.toFixed(1));
    const step = estimate / messages.length;
    if (sec > (mi + 1) * step && mi < messages.length - 1) msgEl.textContent = messages[++mi];
    if (sec > estimate * 1.3) msgEl.textContent = sec < 330 ? "Almost there, thanks for your patience" : "Still writing. There's a lot on your CV, so it takes longer";
    if (sec > 330 && !slow && hostId !== "prog1") { slow = true; host.querySelector(".eta").textContent = "It's still going and nothing's lost. You can leave this page and come back later: your CV will be here when it's done."; }
  }, 300);
  return {
    done() { clearInterval(timer); if (jokes) jokes.done(); fill.style.width = "100%"; msgEl.textContent = "Done"; setTimeout(() => { host.innerHTML = ""; }, 600); },
    fail(m) { clearInterval(timer); if (jokes) jokes.fail(); host.innerHTML = '<div class="notice">⚠ ' + m + '</div>'; }
  };
}

// Every time we publish an update the server is away for up to a minute, and
// Cloudflare answers for it with a 502 page. Nobody should see that (it caught
// Neil out on 17 Dec 2026), so wait for it to come back and ask again. Our own
// errors come back as JSON, so those still show straight away.
const AWAY = [502, 503, 521, 522, 523];
async function api(url, opts, _waits) {
  const waits = _waits || [2000, 4000, 6000, 8000, 10000, 15000, 15000, 15000, 15000, 15000];
  for (let i = 0; ; i++) {
    const r = await fetch(url, opts);
    const j = await r.json().catch(() => null);
    if (r.ok) return j || {};
    if (j && j.error) throw new Error(j.error);
    if (!AWAY.includes(r.status)) throw new Error("Something went wrong at our end (" + r.status + "). What you've written is still on this page, so please try again.");
    if (i >= waits.length) throw new Error("Our server is taking a while to come back. What you've written is still on this page. Give it a minute, then press the button again.");
    await new Promise((z) => setTimeout(z, waits[i]));
  }
}
// Start a long job on the server and poll until it's finished. This is what
// keeps long CV writes from timing out: each request here is tiny and quick.
// If our server restarts mid-job (it does whenever we publish an update), the
// polls briefly fail and the job is lost. Your CV, advert and answers are kept
// on the server, so we ride out the blip and quietly start the job once more.
const RESTART_MSG = "Sorry, our server restarted while we were working on this. Your details are still here, so please press the button again.";
async function serverBack() {
  for (let i = 0; i < 45; i++) {
    try { const r = await fetch("/api/state", { cache: "no-store" }); if (r.ok) return true; } catch (_) {}
    await new Promise((r) => setTimeout(r, 2000));
  }
  return false;
}
async function runJob(url, body, _retried) {
  const start = await api(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!start.jobId) return start; // server answered directly (older path)
  const startedAt = Date.now();
  let blips = 0;
  while (true) {
    await new Promise((r) => setTimeout(r, 2000));
    // Nobody is sent back to the start while we're still writing (Neil's
    // twelve-job CV was finished, and the page had already given up on it).
    if (Date.now() - startedAt > 25 * 60 * 1000) throw new Error("This one's taking us far too long. Don't start again. Refresh this page in ten minutes: if your CV's done, it'll be here waiting for you.");
    let s;
    try {
      const r = await fetch("/api/job/" + start.jobId, { cache: "no-store" });
      if (r.status === 404) s = { status: "unknown" };
      else if (!r.ok) throw new Error("server " + r.status); // 502/503 while restarting
      else s = await r.json();
    } catch (e) {
      // Server unreachable for a moment: keep waiting (up to ~3 minutes).
      if (++blips > 90) throw new Error(RESTART_MSG);
      continue;
    }
    blips = 0;
    if (s.status === "running") continue;
    if (s.status === "error") throw new Error(s.error || "Something went wrong while writing your CV.");
    if (s.status === "unknown") {
      if (!_retried && await serverBack()) return runJob(url, body, true); // the restart lost the job: start it again once
      throw new Error(RESTART_MSG);
    }
    return s; // done
  }
}
// Turn internal error codes into plain English.
function mapErr(m) {
  if (/rewrite-limit/.test(m)) return "You've reached the rewrite limit for this CV. Download it to keep it, or start a new one later.";
  if (/no-credits/.test(m)) return "You're out of CV credits - choose a pack to download.";
  return m;
}

// ── STEP 1 ──
$("#go1").onclick = async () => {
  const s = $("#s1"); s.textContent = "";
  const prog = startProgress("prog1", 25, FUN_MESSAGES);
  try {
    const fd = new FormData();
    if ($("#cvFile").files[0]) fd.append("cvFile", $("#cvFile").files[0]);
    if ($("#cvText").value.trim()) fd.append("cvText", $("#cvText").value.trim());
    if ($("#advertFile").files[0]) fd.append("advertFile", $("#advertFile").files[0]);
    if ($("#advertUrl").value.trim()) fd.append("advertUrl", $("#advertUrl").value.trim());
    if ($("#advertText").value.trim()) fd.append("advertText", $("#advertText").value.trim());
    // Optional photo + links.
    if ($("#photoFile") && $("#photoFile").files[0]) fd.append("photo", $("#photoFile").files[0]);
    const links = {
      linkedin: ($("#linkLinkedin") || {}).value?.trim() || "",
      portfolio: ($("#linkPortfolio") || {}).value?.trim() || "",
      website: ($("#linkWebsite") || {}).value?.trim() || "",
      github: ($("#linkGithub") || {}).value?.trim() || "",
      youtube: ($("#linkYoutube") || {}).value?.trim() || ""
    };
    fd.append("links", JSON.stringify(links));
    // Writing style + optional voice sample.
    if ($("#writingStyle")) fd.append("writingStyle", $("#writingStyle").value);
    if (STATE.jobId) fd.append("jobId", STATE.jobId);
    if ($("#styleSample") && $("#styleSample").value.trim()) fd.append("styleSample", $("#styleSample").value.trim());
    const ex = await api("/api/extract", { method: "POST", body: fd });
    // Show the extracted text in the boxes so you can see it worked and edit it.
    if (ex.cvText) $("#cvText").value = ex.cvText;
    if (ex.advertText) $("#advertText").value = ex.advertText;
    const g = await api("/api/gaps", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    renderGaps(g); prog.done(); showStep(2);
    try { if (window.va) window.va("event", "CV Rewrite started", {}); } catch (e) {}
  } catch (e) { prog.fail(mapErr(e.message)); }
};

function renderGaps(g) {
  // Is it worth applying? Shown first, kindly, and never a dead end.
  const fb = $("#fitBox");
  if (fb) {
    if (g.fit) {
      const col = { green: "#1F6B45", amber: "#B25E00", red: "#B42318" }[g.fit.level];
      fb.innerHTML = `<div style="border-left:6px solid ${col};background:#fff;border-radius:10px;padding:14px 16px;margin:0 0 16px"><p style="margin:0;font-size:20px;font-weight:700;color:${col}">${escHtml(g.fit.label)}</p><p style="margin:6px 0 0">${escHtml(g.fit.note)}</p><p class="small" style="margin:6px 0 0">Two good applications beat fifty. You can carry on and rewrite your CV whatever this says.</p></div>`;
      fb.classList.remove("hidden");
    } else fb.classList.add("hidden");
  }
  if (g.note) { const n = $("#gapNote"); n.classList.remove("hidden"); n.textContent = g.note; }
  renderRecord(g.record);
  renderOthers(g.testimonials || [], g.sounds, g);
  const reqs = g.requirements || [];
  const covered = reqs.filter((r) => r.status === "covered").length;
  const thin = reqs.filter((r) => r.status === "thin").length;
  const missing = reqs.filter((r) => r.status === "missing").length;
  $("#reqSummary").innerHTML = reqs.length
    ? `<div class="notice">Against the advert, <strong>${covered}</strong> requirements are already covered by your CV, <strong>${thin}</strong> are thin and <strong>${missing}</strong> are missing. We only ask about genuine gaps.${typeof g.scoreBefore === "number" ? ` Your CV is at about <strong>${g.scoreBefore}%</strong> for this job right now.` : ""}</div>`
    : "";
  STATE.questions = [
    ...(g.aboutYou || []),
    ...(g.priorityQuestions || []).map((q) => ({ ...q, priority: true })),
    ...(g.gapQuestions || []),
    ...(g.sectionQuestions || [])
  ];
  if (!STATE.questions.length) {
    // Nothing genuinely missing - don't invent questions.
    $("#questions").innerHTML = `<div class="notice"><strong>Nothing to add.</strong> Your CV already covers what we need for this role, so there's nothing to ask. Press <em>Write my CV</em> whenever you're ready.</div>`;
    return;
  }
  $("#questions").innerHTML =
    `<h3 style="margin:18px 0 4px">A few questions</h3><p class="muted" style="margin:0 0 8px">All optional. The first few are about <strong>you</strong>, because your CV opens with a statement of intent: who you are and what you'd set out to do. That's why it won't sound like everyone else's. Then it's what this job cares about most. Stuck? Tap an idea to start a line, then finish it your way. If there's something you haven't done, say so and say how you'd get there. Employers respect a straight answer.</p>` +
    STATE.questions.map((q, i) => {
      const tag = q.about ? (q.section || "About you") : q.priority ? "Matters most for this job" : q.requirement ? "Gap" : (q.section || "Optional");
      const id = q.id || "q" + i;
      return `<div class="q" data-qid="${id}">
        <div class="tag">${tag}</div>
        <div class="qtext">${q.question}</div>
        ${(q.ideas || []).length ? `<div class="idea-row" role="group" aria-label="Ideas to get you started"><span class="idea-lead">${q.about ? "Start with:" : "Might be something like:"}</span>${q.ideas.map((t) => `<button type="button" class="idea" data-idea="${id}">${escHtml(t)}</button>`).join("")}</div>` : ""}
        <textarea data-answer="${id}" rows="4" placeholder="${q.about ? "Say it the way you'd say it out loud" : "Optional. Leave blank if it's already on your CV"}"></textarea>
        <button class="btn ghost" style="font-size:13px;padding:8px 12px" data-rec="${id}">● Record answer</button>
        <span class="muted" data-recs="${id}"></span>
      </div>`;
    }).join("");
  wireIdeas("#questions");
  wireRecordButtons("#questions");
  storyPickers("#questions [data-answer]");
  if (g.draftsComing) loadDrafts();
}

// ── Draft answers (16 Dec 2026) ──
// A first go at every answer, from their CV and their career file, so they
// only have to change it or add to it. Never types over anything they've
// started, and always says where it came from.
async function loadDrafts(values) {
  const host = $("#questions"), note = document.createElement("div");
  if (!values) { note.className = "notice"; note.id = "draftState"; note.setAttribute("role", "status"); note.innerHTML = '<span class="spinner"></span> We\'re writing a first draft of each answer from what you\'ve already told us. Start on any of them, and we won\'t touch yours.'; host.insertBefore(note, host.children[2] || null); }
  let j = null;
  try { j = await runJob("/api/drafts", values ? { only: "values", values } : {}); } catch (_) { /* they can write their own */ }
  let n = 0;
  const put = (ta, d) => { if (!ta || !d || ta.dataset.draft) return; n++; offerDraft(ta, d); };
  if (j && j.drafts) {
    $$("#questions [data-answer]").forEach((ta) => put(ta, j.drafts[ta.dataset.answer]));
    (j.values || []).forEach((v, i) => $$("#valRows .val-row").filter((r) => r.dataset.val.toLowerCase() === v.toLowerCase()).forEach((r) => put(r.querySelector("textarea"), j.drafts["v" + i])));
  }
  if (!values) note.innerHTML = n ? `<strong>We've made a start on ${n} answer${n > 1 ? "s" : ""} for you.</strong> Read each one, change anything that isn't right and fill in the parts in [square brackets]. If you leave a bracket in, we'll leave that bit out.` : "Over to you. We couldn't draft these from what we've got, so your own words are what we need.";
}
function offerDraft(ta, d) {
  const box = document.createElement("p"); box.className = "draft-note small"; box.setAttribute("role", "note");
  const say = (t) => { box.textContent = t + " "; }, btn = (t, f) => { const b = document.createElement("button"); b.type = "button"; b.className = "draft-b"; b.textContent = t; b.onclick = f; box.appendChild(b); };
  const use = (focus) => {
    ta.value = d.draft; ta.dataset.draft = d.draft; ta.classList.add("is-draft"); ta.rows = Math.max(ta.rows, Math.min(8, Math.ceil(d.draft.length / 70) + 1));
    say(`Our first draft${d.from ? `, from ${d.from}` : ""}. Make it yours.`); btn("Clear it", () => { ta.value = ""; delete ta.dataset.draft; ta.classList.remove("is-draft"); say("Cleared."); btn("Bring our draft back", () => use(true)); ta.focus(); });
    ta.dispatchEvent(new Event("input", { bubbles: true })); if (focus) ta.focus();
    // Put the cursor on the first thing to fill in.
    const m = /\[[^\]]+\]/.exec(d.draft); if (focus && m) ta.setSelectionRange(m.index, m.index + m[0].length);
  };
  ta.insertAdjacentElement("afterend", box);
  ta.addEventListener("input", () => { if (ta.dataset.draft && ta.value !== ta.dataset.draft) ta.classList.remove("is-draft"); });
  if (ta.value.trim() || document.activeElement === ta) { say("We've got a draft for this one too."); btn("Swap mine for yours", () => use(true)); } else use(false);
}

// ── Their values and yours (16 Dec 2026) ──
// Each value needs a real time you did it. No example, and it stays off the CV.
function valRow(v) {
  return `<div class="val-row" data-val="${escAttr(v.value)}" data-theirs="${v.theirs ? 1 : 0}"><div class="val-h"><strong>${escHtml(v.value)}</strong><span class="sly-ask">${v.theirs ? "Theirs" : "Yours"}</span><button type="button" class="sly-x" aria-label="Take off ${escAttr(v.value)}">&times;</button></div>
    <textarea rows="2" maxlength="500" aria-label="A time you did this: ${escAttr(v.value)}" placeholder="${escAttr(v.idea || "A time you did this, and what came of it")}">${escHtml(v.why || "")}</textarea></div>`;
}
function addValues(list) {
  const box = $("#valRows"), have = new Set($$("#valRows .val-row").map((r) => r.dataset.val.toLowerCase())), added = [];
  for (const v of list) { if (have.size >= 10 || have.has(v.value.toLowerCase())) continue; have.add(v.value.toLowerCase()); box.insertAdjacentHTML("beforeend", valRow(v)); added.push(v.value); }
  $$("#valRows .sly-x").forEach((b) => (b.onclick = () => { const r = b.closest(".val-row"); $$("#othersBox [data-mine]").forEach((x) => { if (x.dataset.mine === r.dataset.val) x.setAttribute("aria-pressed", "false"); }); r.remove(); }));
  return added;
}
function wireValues(g) {
  const kept = new Map((((g.fromFile || {}).values) || []).map((v) => [v.value.toLowerCase(), v.why]));
  const why = (v) => ({ ...v, why: kept.get(v.value.toLowerCase()) || "" });
  addValues((g.companyValues || []).map(why));
  // Values they've already given us an example for, in their CV Builder or career file.
  addValues((((g.fromFile || {}).values) || []).slice(0, 3).map((v) => ({ value: v.value, why: v.why, theirs: false })));
  $("#valAdd").onclick = async () => {
    const t = $("#valPaste").value.trim(), m = $("#valMsg"); if (!t) { m.textContent = "Paste or type their values first."; return; }
    try {
      const j = await api("/api/values/split", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: t }) });
      const added = addValues(j.values.map(why));
      m.textContent = added.length ? `Added ${added.join(", ")}. Now give us a time you did each one.` : j.values.length ? "You've already got those." : "We couldn't find any values in that. Try putting each one on its own line.";
      if (added.length) { $("#valPaste").value = ""; if (g.draftsComing) loadDrafts(added); }
    } catch (e) { m.textContent = e.message; }
  };
  $$("#othersBox [data-mine]").forEach((b) => (b.onclick = () => {
    const at = $$("#valRows .val-row").find((r) => r.dataset.val === b.dataset.mine);
    if (at) at.remove(); else { addValues([why({ value: b.dataset.mine, theirs: false, idea: b.dataset.tip })]); const x = document.querySelector("#valRows .val-row:last-child textarea"); if (x) x.focus(); }
    b.setAttribute("aria-pressed", at ? "false" : "true");
  }));
}

// ── As other people see you (16 Dec 2026) ──
// Their words go on exactly as written. Your words need a reason each.
function renderOthers(found, sounds, g = {}) {
  const box = $("#othersBox"); if (!box) return;
  const q = (t, i) => `<div class="oth-q" ${i && !t.quote ? "hidden" : ""}>
      <label>Their words, exactly as they wrote them<textarea rows="3" data-oq="quote" placeholder="Paste a LinkedIn recommendation, a line from an old boss, a thank-you from a customer">${escHtml(t.quote || "")}</textarea></label>
      <div class="oth-two"><label>Who said it<input type="text" data-oq="name" value="${escAttr(t.name || "")}" placeholder="Their name"></label><label>Who they are to you<input type="text" data-oq="role" value="${escAttr(t.role || "")}" placeholder="Operations Manager, my boss for six years"></label></div></div>`;
  const list = [0, 1, 2].map((i) => found[i] || {});
  const tp = [["Age 13", "Got my first paper round"], ["2009", "Stayed at home to bring up my daughter"], ["", "The teacher who told me I could"], ["", "Moved 200 miles for a job and loved it"], ["", "Started again from scratch"], ["", "The day I knew what I wanted to do"]];
  const theirs = g.companyValues || [], moments = ((g.fromFile || {}).moments) || [];
  box.innerHTML = `<h3 style="margin:30px 0 4px">What they stand for, and what you stand for</h3>
    <p class="muted" style="margin:0 0 12px">Most people say "I share your values" and leave it there. You're going to show it. Give us a real time you did each one, and it goes on your CV next to theirs. No example, and it stays off. All optional.</p>
    <div class="q"><div class="tag">Values</div>
      <p style="margin:8px 0">${theirs.length ? `The advert says they stand for ${theirs.length === 1 ? "this" : "these"}. When have you done the same?` : "The advert doesn't say what they stand for. Have a look at the About or Careers page on their website and paste their values here."}</p>
      <div id="valRows"></div>
      <label for="valPaste" style="margin-top:14px">${theirs.length ? "Found more on their website? Paste them here" : "Their values, from their website"}</label>
      <textarea id="valPaste" rows="2" placeholder="For example: honesty, people first, own it"></textarea>
      <p style="margin:8px 0 0"><button type="button" class="btn ghost" id="valAdd" style="font-size:14px;padding:8px 12px">Add their values</button> <span id="valMsg" class="small" role="status"></span></p>
      <p style="margin:16px 0 0"><strong>And what do you stand for?</strong></p>
      <div class="idea-row" role="group" aria-label="What you stand for">${(g.valuePicks || []).map((v) => `<button type="button" class="idea" data-mine="${escAttr(v.value)}" data-tip="${escAttr(v.idea)}" aria-pressed="false">${escHtml(v.value)}</button>`).join("")}</div></div>
    <h3 style="margin:30px 0 4px">The course of your life</h3>
    <p class="muted" style="margin:0 0 12px">That's what curriculum vitae means. So what were the turning points, in or out of work? They go on <strong>The Course</strong>, a design that draws your life as a line running forwards. All optional.</p>
    <div class="q"><div class="tag">Turning points</div>
      ${tp.map(([a, b], i) => `<div class="tp-row"><label><span class="${i ? "sr-only" : ""}">When, if you like</span><input type="text" data-tp="when" maxlength="18" value="${escAttr((moments[i] || {}).when || "")}" placeholder="${escAttr(a || "Any time")}"></label><label><span class="${i ? "sr-only" : ""}">What happened, in a few words</span><input type="text" data-tp="what" maxlength="90" value="${escAttr((moments[i] || {}).what || "")}" placeholder="${escAttr(b)}"></label></div>`).join("")}
      <p class="small muted" style="margin:10px 0 0">You choose what goes on. Years and ages can give away how old you are, so leave them off if you'd rather. Keep anything private to yourself.</p></div>
    <h3 style="margin:30px 0 4px">As other people see you</h3>
    <p class="muted" style="margin:0 0 12px">A few words from someone you've worked with can say more than anything you write yourself. All optional.</p>
    <div class="q"><div class="tag">In their words</div>
      ${found.length ? `<p style="margin:8px 0">We found ${found.length === 1 ? "this" : "these"} on your CV. Check ${found.length === 1 ? "it's" : "they're"} right.</p>` : ""}
      ${list.map(q).join("")}
      <button type="button" class="btn ghost" id="othMore" style="font-size:14px;padding:8px 12px">+ Add another</button>
      <label class="oth-ok"><input type="checkbox" id="othersOk"><span>These are real, word for word, and the person knows I'm using them (or they're public on LinkedIn).</span></label></div>
    <div class="q"><div class="tag">Skills and behaviours</div>
      <div class="qtext">What sounds most like you?</div>
      <p class="muted" style="margin:4px 0 10px">Pick one from each pair. Both or neither is fine too. There's no right answer, so choose what's true of you.</p>
      <div class="sly">${((sounds && sounds.pairs) || []).map((p) => `<div class="sly-pair" role="group" aria-label="${escAttr(p[0].tick)}, or ${escAttr(p[1].tick)}">${p.map((x) => slyBtn(x)).join('<span class="sly-or" aria-hidden="true">or</span>')}</div>`).join("")}</div>
      ${sounds && sounds.more.length ? `<details class="sly-more"><summary>See ${sounds.more.length} more, or add your own words</summary><div class="idea-row">${sounds.more.map((x) => slyBtn(x)).join("")}</div>
        <div class="sly-own"><label>Your own word<input type="text" id="slyOwn" maxlength="40" placeholder="For example, curious"></label><button type="button" class="btn ghost" id="slyAdd" style="padding:10px 16px">Add it</button></div></details>` : ""}
      <div id="slyPicks" aria-live="polite"></div></div>`;
  wireSounds(((g.fromFile || {}).words) || []);
  wireValues(g);
  $("#othMore").onclick = () => { const n = document.querySelector(".oth-q[hidden]"); if (n) { n.hidden = false; n.querySelector("textarea").focus(); } if (!document.querySelector(".oth-q[hidden]")) $("#othMore").hidden = true; };
}
function slyBtn(x) {
  return `<button type="button" class="sly-b" data-sly="${escAttr(x.title)}" aria-pressed="false">${escHtml(x.tick)}${x.asked ? '<span class="sly-ask">In the advert</span>' : ""}</button>`;
}
const SLY_MAX = 5;
function wireSounds(saved = []) {
  const box = $("#slyPicks"); if (!box) return;
  let picks = saved.map((w) => w.word);
  const draw = (focus) => {
    const kept = new Map($$("#slyPicks .oth-w").map((r) => [r.dataset.word, r.querySelector("input").value]));
    if (!box.dataset.once) { box.dataset.once = "1"; saved.forEach((w) => kept.set(w.word, w.why)); }
    $$("#othersBox [data-sly]").forEach((b) => b.setAttribute("aria-pressed", picks.includes(b.dataset.sly) ? "true" : "false"));
    box.innerHTML = picks.length ? `<p class="sly-h"><strong>Give a real example of each.</strong> It only goes on your CV if there's an example behind it.</p>` +
      picks.map((w, i) => `<div class="oth-w" data-word="${escAttr(w)}"><label for="sly${i}">${escHtml(w)}</label><input type="text" id="sly${i}" maxlength="260" placeholder="The time you showed it"><button type="button" class="sly-x" aria-label="Take off ${escAttr(w)}">&times;</button></div>`).join("") : "";
    $$("#slyPicks .oth-w").forEach((r) => {
      r.querySelector("input").value = kept.get(r.dataset.word) || "";
      r.querySelector(".sly-x").onclick = () => { picks = picks.filter((w) => w !== r.dataset.word); draw(); };
    });
    if (focus) { const x = box.querySelector(".oth-w:last-child input"); if (x) x.focus({ preventScroll: true }); }
  };
  const toggle = (w) => {
    if (picks.includes(w)) picks = picks.filter((x) => x !== w);
    else if (picks.length >= SLY_MAX) { const h = box.querySelector(".sly-h"); if (h) h.innerHTML = `<strong>You can choose up to five.</strong> Take one off to swap it.`; return; }
    else picks.push(w);
    draw();
  };
  $$("#othersBox [data-sly]").forEach((b) => (b.onclick = () => toggle(b.dataset.sly)));
  const own = $("#slyOwn"), add = $("#slyAdd");
  if (add) add.onclick = () => { const w = own.value.trim(); if (!w) return own.focus(); if (!picks.includes(w)) toggle(w); own.value = ""; };
  if (own) own.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); add.click(); } };
}
function collectOthers() {
  const get = (r, a) => ((r.querySelector(a) || {}).value || "").trim();
  return {
    values: $$("#valRows .val-row").map((r) => { const t = r.querySelector("textarea"); return { value: r.dataset.val, theirs: r.dataset.theirs === "1", why: t.value.trim(), ...(t.dataset.draft ? { draft: t.dataset.draft } : {}) }; }),
    moments: $$("#othersBox .tp-row").map((r) => ({ when: get(r, '[data-tp="when"]'), what: get(r, '[data-tp="what"]') })).filter((m) => m.what),
    testimonials: $$("#othersBox .oth-q").map((r) => ({ quote: get(r, '[data-oq="quote"]'), name: get(r, '[data-oq="name"]'), role: get(r, '[data-oq="role"]') })).filter((t) => t.quote && t.name),
    words: $$("#slyPicks .oth-w").map((r) => ({ word: r.dataset.word, why: get(r, "input") })).filter((w) => w.word && w.why),
  };
}

// Tap an idea: it starts a new line in the box for the person to finish. One
// they never finish is thrown away by the server, so a tap can't become a claim.
function wireIdeas(scope) {
  $$(`${scope} .idea`).forEach((b) => (b.onclick = () => {
    const ta = document.querySelector(`[data-answer="${b.dataset.idea}"]`); if (!ta) return;
    const start = `${b.textContent}: `;
    if (!ta.value.includes(start.trim())) ta.value = (ta.value.trim() ? ta.value.replace(/\s+$/, "") + "\n" : "") + start;
    b.classList.add("used");
    ta.focus(); const at = ta.value.indexOf(start) + start.length; ta.setSelectionRange(at, at);
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }));
}

// ── STEP 2 ──
$("#go2").onclick = async () => {
  const s = $("#s2"); s.textContent = "";
  const prog = startProgress("prog2", 45, FUN_MESSAGES);
  try {
    const answers = STATE.questions.map((q) => {
      const id = q.id;
      const ta = document.querySelector(`[data-answer="${id}"]`);
      return { id, question: q.question, answer: ta ? ta.value.trim() : "", ...(ta && ta.dataset.draft ? { draft: ta.dataset.draft } : {}), fromStory: !!(ta && ta.dataset.fromStory) };
    }).filter((a) => a.answer);
    STATE.answers = answers;
    const record = collectRecord();
    const body = { answers, others: collectOthers() };
    if (body.others.testimonials.length && !$("#othersOk").checked) { prog.fail("Please tick the box under the quotes to say they're real and you're happy to share them, or clear them."); return; }
    if (record) { body.record = record; body.headline = record.currentTitle; }
    const j = await runJob("/api/generate", body);
    STATE.cv = j.cv; STATE.pendingDraft = j; prog.done(); showStep(3);
    if (STATE.softDone) { revealDraft(j); }
    else { $("#draftContent").classList.add("hidden"); $("#softEmailGate").classList.remove("hidden"); const sm = $("#softMsg"); if (sm) sm.textContent = ""; }
  } catch (e) { prog.fail(mapErr(e.message)); }
};

// Reveal the rewritten CV (hides the soft-email gate) and render it. If the
// browser lost the draft (e.g. after a reload), pull it back from the server.
async function revealDraft(j) {
  const g = $("#softEmailGate"); if (g) g.classList.add("hidden");
  const c = $("#draftContent"); if (c) c.classList.remove("hidden");
  if (j) renderDraft(j);
  else if (!(await ensureDraft())) renderDraft({ message: "Your rewritten CV is ready.", missing: [], review: {} });
}
// Soft email step - capture the lead, then reveal.
const softEmailBtn = $("#softEmailBtn");
if (softEmailBtn) softEmailBtn.onclick = async () => {
  const em = ($("#softEmail").value || "").trim(); const m = $("#softMsg");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { busy(m, false, "Pop in a valid email, or tap skip."); return; }
  busy(m, true, "One moment…");
  try { await api("/api/soft-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: em }) }); STATE.softEmail = em; } catch (_) {}
  STATE.softDone = true;
  prefillSignin();
  revealDraft(STATE.pendingDraft);
};
const softSkip = $("#softSkip");
if (softSkip) softSkip.onclick = (e) => { e.preventDefault(); STATE.softDone = true; revealDraft(STATE.pendingDraft); };
function prefillSignin() {
  if (!STATE.softEmail) return;
  ["#signinEmail", "#topSigninEmail"].forEach((sel) => { const el = $(sel); if (el && !el.value) el.value = STATE.softEmail; });
}

// Turn a flagged item into a clear, plain-English question.
function friendlyGap(m) {
  if (m && m.question) return m.question;
  const it = ((m && m.item) || "").trim();
  const mm = it.match(/^(\w+):\s*(.+)$/);
  if (mm) {
    const kind = mm[1].toLowerCase(), val = mm[2];
    if (kind === "number") return `We couldn't find the figure "${val}" in what you gave us. What's the real number, if any?`;
    if (kind === "skill") return `We listed "${val}" as a skill but couldn't confirm it from your CV. Have you genuinely used it? If not, leave it out.`;
    if (kind === "qualification") return `We listed the qualification "${val}" but couldn't confirm it. Do you actually hold it?`;
    if (kind === "employer" || kind === "title" || kind === "date") return `We added "${val}", which isn't in your source. Is it correct?`;
    return `We added "${val}" but couldn't trace it to your CV. Is it right? If not, leave it out.`;
  }
  return it || "A detail we couldn't confirm from your CV.";
}

function renderDraft(j) {
  j = j || STATE.pendingDraft || {};        // never crash on a missing draft
  STATE.pendingDraft = j;
  STATE.previewV = (STATE.previewV || 0) + 1; // new CV → refresh the PDF preview
  resetConfirm("#confirmTrue"); // a new CV needs checking again
  const g = $("#softEmailGate"); if (g) g.classList.add("hidden");
  const c = $("#draftContent"); if (c) c.classList.remove("hidden");
  const banner = $("#checkBanner");
  banner.style.borderColor = j.downloadBlocked ? "var(--accent)" : "var(--ink)";
  banner.innerHTML = `<span class="sans">${j.message || ""}</span>`;
  // missing / fabrication flags to resolve
  const missing = j.missing || [];
  $("#missingBox").innerHTML = missing.length
    ? `<div class="flag"><strong>${missing.length} thing${missing.length > 1 ? "s" : ""} we couldn't confirm from your CV.</strong><br>
        These are details the honesty check couldn't trace to what you gave us. You can leave them out and carry on, or open the list to add the real detail for any of them.</div>
       <p><button class="btn accent" id="leaveAllBtn">Leave them all out and continue →</button> <span id="sr" class="muted"></span></p>
       <details style="margin-top:6px">
         <summary style="cursor:pointer;font-family:var(--font-label);text-transform:uppercase;letter-spacing:.06em;font-size:13px;color:var(--gold);padding:6px 0">Or review each one (${missing.length})</summary>
         ${missing.map((m, i) => `<div class="q" data-mi="${i}">
            <div class="qtext">${friendlyGap(m)}</div>
            <textarea data-mresolve="${i}" placeholder="Add the real detail, or leave blank to drop it"></textarea>
            <button class="btn ghost" type="button" style="font-size:13px;padding:8px 12px" data-rec="m${i}" data-rec-target='[data-mresolve="${i}"]'>● Record answer</button>
            <span class="muted" data-recs="m${i}"></span>
            <label style="font-family:var(--font-body);text-transform:none;letter-spacing:normal;font-weight:400;font-size:13px"><input type="checkbox" data-mdrop="${i}" style="width:auto"> Leave this one out</label>
          </div>`).join("")}
         <p><button class="btn" id="resolveBtn">Apply my answers and re-check</button></p>
       </details>`
    : "";
  renderMatchReport(j.matchReport); loadMarketing();
  if (typeof j.hasPhoto === "boolean" && $("#phOff")) $("#phOff").hidden = !j.hasPhoto;
  renderRead(j.read || (j.cv && j.cv.read));
  renderCvEdit(j.cv || STATE.cv);
  storySaveOffer();
  if (missing.length) {
    wireRecordButtons("#missingBox");
    const rb = $("#resolveBtn"); if (rb) rb.onclick = resolveMissing;
    const la = $("#leaveAllBtn"); if (la) la.onclick = leaveAllAndContinue;
  }
  // Hold "Choose a design" until nothing is outstanding, and SAY why, right
  // next to the button (a greyed-out button on its own left people stuck).
  setDesignHold(missing.length);
  const ok = $("#honestyPassed"); if (ok) ok.hidden = missing.length > 0; // not while there's something to sort out
  // review notes
  const rv = j.review || {};
  const notes = [];
  if (rv.soundsHuman === false) notes.push("Reads a little like a press release in places - regenerate or tweak the Word file.");
  (rv.overstatements || []).forEach((o) => notes.push("Possible overstatement: " + o));
  const prog = (j.programmatic && j.programmatic.issues) || [];
  prog.filter((p) => p.severity !== "info").forEach((p) => notes.push(p.detail));
  $("#reviewBox").innerHTML = notes.length ? `<div class="notice sans"><strong>Automated checks:</strong><br>${notes.map((n) => "• " + n).join("<br>")}</div>` : `<div class="notice sans">Automated checks passed: UK spelling, no banned punctuation, standard headings, every figure traced to your source.</div>`;
  previewDraft();
  const im = $("#includeMatch"); if (im && typeof j.includeMatch === "boolean") im.checked = j.includeMatch;
  if (typeof j.pages === "number") STATE.pages = j.pages;
  if (j.palette) STATE.palette = j.palette;
  syncSize();
}

// Skills match report: how the rewritten CV lines up with the job advert,
// requirement by requirement. Private to the candidate, never added to the CV.
function renderMatchReport(m) {
  const box = $("#matchBox"); if (!box) return;
  if (!m || !m.total) { box.innerHTML = ""; const c = $("#scoreChip"); if (c) c.hidden = true; return; }
  const label = { strong: "Strong match", partial: "Partial match", gap: "Not yet" };
  const todo = m.rows.map((r, i) => ({ ...r, i })).filter((r) => r.status !== "strong").sort((a, b) => b.worth - a.worth);
  const done = m.rows.filter((r) => r.status === "strong");
  const row = (r) => `<div class="mr-row">
      <span class="mr-worth" title="What closing this adds to your score">+${r.worth}%</span>
      <div style="flex:1;min-width:0"><strong>${escHtml(r.requirement)}</strong> <span class="mr-pill ${r.status}">${label[r.status]}</span>
        ${r.evidence ? `<div class="mr-ev"><b>What you've got:</b> ${escHtml(r.evidence)}${r.byYou ? ` <span class="enh-you">${r.owned ? "Owned up to on your CV, with your plan" : "From what you told us"}</span>` : ""}</div>` : ""}
        <div class="mr-ev"><b>What's missing:</b> ${escHtml(r.missing)}</div>
        ${r.nextStep ? `<div class="mr-ev"><b>If you haven't got it yet:</b> ${escHtml(r.nextStep)}</div>` : ""}
        ${enhBox("match", r.i, {
          open: r.status === "gap" ? (r.owned ? "Change my answer" : "I do have this, or here's my plan") : "I can show this better",
          ask: r.status === "gap" ? `"${r.requirement}". Done it? Give a real example. Not done it? Tell us the closest thing you have done, and your cherry on top: how you'd get up to speed.` : `How do you meet "${r.requirement}"? Give a real example: where it was, what you did and what happened.`,
          go: "Add it to my CV", required: true })}
      </div>
    </div>`;
  const up = typeof m.before === "number" && m.before < m.percent;
  box.innerHTML = `<div class="mr">
    <div class="mr-head"><div><div class="mr-kicker">Your match with this job</div>
      <div class="mr-sum">${m.percent === 100 ? "Every requirement in the advert has a clear example behind it." : `${m.total} things in the advert. <strong>${m.strong}</strong> strong, <strong>${m.partial}</strong> partly there, <strong>${m.gap}</strong> not yet.`}${up ? ` Your old CV was at about ${m.before}%.` : ""}</div></div>
      <div class="mr-score"><b>${m.percent}%</b><span>match</span></div></div>
    <div class="mr-bar" aria-hidden="true"><i style="width:${m.percent}%"></i></div>
    <p class="mr-private"><strong>Only you can see this score.</strong> It's our estimate, it stays here, and it never goes on your CV.</p>
    ${todo.length ? `<h4 class="mr-h">What would take you from ${m.percent}% to 100%</h4>
    <p class="mr-note" style="margin:0 0 8px">You don't need 100% to apply. Start at the top, where it counts most, and only add what's true.</p>${todo.map(row).join("")}` : ""}
    ${done.length ? `<details style="margin-top:12px"><summary>Already strong (${done.length})</summary>${done.map((r) => `<div class="mr-row"><span class="mr-pill strong">Strong</span><div style="flex:1;min-width:0"><strong>${escHtml(r.requirement)}</strong>${r.evidence ? `<div class="mr-ev">${escHtml(r.evidence)}</div>` : ""}</div></div>`).join("")}</details>` : ""}
  </div>`;
  const chip = $("#scoreChip"); if (chip) { chip.hidden = false; chip.innerHTML = `Your match: <b>${m.percent}%</b>${todo.length ? `<span>Worth the most: ${escHtml(todo[0].requirement)}, +${todo[0].worth}%</span>` : ""}<button type="button" class="btn ghost" id="scoreBack" style="font-size:13px;padding:6px 12px">See what's missing</button><i>Not shown on your CV</i>`; $("#scoreBack").onclick = () => { showStep(3); $("#matchBox").scrollIntoView({ block: "start" }); }; }
  wireEnhance("#matchBox");
}

// Drop all flagged items without re-running the AI, then go straight to design.
async function leaveAllAndContinue() {
  const sr = document.getElementById("sr");
  if (sr) busy(sr, true, "Finishing up…");
  try {
    const j = await api("/api/drop-flags", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    STATE.cv = j.cv;
    $("#missingBox").innerHTML = "";
    const banner = $("#checkBanner");
    banner.innerHTML = '<strong>Nearly there.</strong> <span id="lastThing" role="status"></span>';
    setDesignHold(0); const ok = $("#honestyPassed"); if (ok) ok.hidden = false;
    await goToDesign($("#lastThing"));
    banner.innerHTML = '<span>Ready. Pick a design and download.</span>';
  } catch (e) { if (sr) busy(sr, false, "⚠ " + e.message); }
}

async function resolveMissing() {
  // Place the progress bar next to the re-check button.
  const sr = document.getElementById("sr");
  if (sr && !document.getElementById("progr")) {
    const d = document.createElement("div"); d.id = "progr"; sr.parentNode.appendChild(d);
  }
  const prog = startProgress("progr", 30, FUN_MESSAGES);
  try {
    const resolutions = [], acceptLeaveOut = [];
    const flagged = (STATE.cv && STATE.cv.missing) || (STATE.pendingDraft && STATE.pendingDraft.missing) || [];
    flagged.forEach((m, i) => {
      const ta = document.querySelector(`[data-mresolve="${i}"]`);
      const drop = document.querySelector(`[data-mdrop="${i}"]`);
      if (ta && ta.value.trim()) resolutions.push({ item: m.item, answer: ta.value.trim() });
      if (drop && drop.checked) acceptLeaveOut.push(m.item);
    });
    const j = await runJob("/api/resolve", { resolutions, acceptLeaveOut });
    STATE.cv = j.cv; renderDraft(j); prog.done();
  } catch (e) { prog.fail(mapErr(e.message)); }
}

$("#regen").onclick = async () => {
  const prog = startProgress("prog3", 45, FUN_MESSAGES);
  try {
    const j = await runJob("/api/generate", { answers: STATE.answers });
    STATE.cv = j.cv; renderDraft(j); prog.done();
  } catch (e) { prog.fail(mapErr(e.message)); }
};

// The preview now renders the SELECTED design's REAL PDF (same engine as the
// download), so what you see is exactly what you get. A spinner shows until the
// PDF loads; the ?v= busts the browser cache whenever a new CV is generated.
// Our server sometimes restarts (every time we publish an update, or if it
// runs short of memory). For a few seconds it answers "502 Bad Gateway". These
// helpers wait and try again quietly, and if it still won't answer, show a
// plain message instead of Cloudflare's error page (29 Nov 2026).
const SERVER_BUSY = "Our server is having a quick breather. Your CV is safe. Give it a minute, then press Try again.";
function isBlip(status) { return [502, 503, 504, 520, 521, 522, 523, 524].includes(status); }
async function fetchRetry(url, opts, onWait) {
  const waits = [3000, 7000];
  for (let i = 0; ; i++) {
    let r = null;
    try { r = await fetch(url, opts); } catch (_) { r = null; }
    if (r && !isBlip(r.status)) return r;
    if (i >= waits.length) { if (r) return r; throw new Error(SERVER_BUSY); }
    if (onWait) onWait(i);
    await new Promise((z) => setTimeout(z, waits[i]));
  }
}

// The preview shows the selected design's REAL PDF (same engine as the
// download), so what you see is exactly what you get. We fetch it once and use
// the same file for the preview and the page count (two separate requests used
// to start two heavy renders at once). The ?v= busts the cache whenever a new
// CV is generated.
async function showPdfPreview(box, id) {
  if (!box) return;
  id = id || "modern-minimal";
  const tok = String(Date.now()) + Math.random();
  box.dataset.pvTok = tok;
  const note = pageNoteEl(box); note.textContent = "";
  box.innerHTML = `<div class="pvspin muted" style="padding:14px"><span class="spinner"></span> <span class="pvmsg">Rendering your exact CV…</span></div>`;
  try {
    const r = await fetchRetry(`/api/preview-pdf?design=${encodeURIComponent(id)}&v=${STATE.previewV || 0}`, { credentials: "same-origin" }, () => {
      const m = box.querySelector(".pvmsg"); if (m) m.textContent = "Taking a little longer than usual. Hang on, we're trying again…";
    });
    if (box.dataset.pvTok !== tok) return; // they've already picked another design
    if (!r.ok) throw new Error(isBlip(r.status) ? SERVER_BUSY : "We couldn't draw the preview just now. Your CV is safe, and you can still download it.");
    const buf = await r.arrayBuffer();
    if (box.dataset.pvTok !== tok) return;
    if (box._pvUrl) URL.revokeObjectURL(box._pvUrl);
    box._pvUrl = URL.createObjectURL(new Blob([buf], { type: "application/pdf" }));
    box.innerHTML = `<iframe title="CV preview" src="${box._pvUrl}#toolbar=0&navpanes=0&view=FitH" style="width:100%;height:900px;border:0;border-radius:6px;background:#fff"></iframe>`;
    if (box.id === "livePreview") writeSizeNote(id); else writePageNote(note, buf);
  } catch (e) {
    if (box.dataset.pvTok !== tok) return;
    box.innerHTML = `<div class="notice sans" role="status" style="margin:0"><strong>The preview didn't load.</strong> ${escHtml(e.message || SERVER_BUSY)}
      <p style="margin:10px 0 0"><button type="button" class="btn ghost pv-retry" style="padding:6px 0">Try again</button></p></div>`;
    const b = box.querySelector(".pv-retry"); if (b) b.onclick = () => showPdfPreview(box, id);
  }
}
function previewDraft() { showPdfPreview($("#draftPreview"), STATE.designId || "modern-minimal"); }

// How long is it? Counted from the same PDF as the preview, shown under it.
function pageNoteEl(box) {
  const tag = "pages-" + (box.id || "x");
  let note = document.getElementById(tag);
  if (!note) { note = document.createElement("p"); note.id = tag; note.className = "small"; note.setAttribute("role", "status"); note.style.margin = "8px 0 0"; box.insertAdjacentElement("afterend", note); }
  return note;
}
function writePageNote(note, b) {
  const n = (new TextDecoder("latin1").decode(b).match(/\/Type\s*\/Page[^s]/g) || []).length;
  if (!n) return;
  note.innerHTML = n <= 3
    ? `About <strong>${n} page${n > 1 ? "s" : ""}</strong> in this design.`
    : `About <strong>${n} pages</strong> in this design. Most hiring managers prefer two, or three at most for a long career. You can pick the length at step 4.`;
}

// ── STEP 3 -> 4 ──
// While flagged details are outstanding the button stays clickable but dimmed:
// pressing it takes you to the flagged details and explains, instead of doing
// nothing at all.
function setDesignHold(n) {
  const go3 = $("#go3"); if (!go3) return;
  go3.disabled = false;
  go3.classList.toggle("waiting", n > 0);
  go3.setAttribute("aria-disabled", n > 0 ? "true" : "false");
  go3.title = "";
  let why = $("#go3why");
  if (!why) {
    why = document.createElement("div"); why.id = "go3why"; why.className = "go3why"; why.setAttribute("role", "status");
    go3.parentNode.insertAdjacentElement("afterend", why);
  }
  if (!n) { why.innerHTML = ""; why.classList.add("hidden"); return; }
  why.classList.remove("hidden");
  why.innerHTML = `<strong>Why can't I choose a design yet?</strong> The honesty check found ${n} detail${n > 1 ? "s" : ""} in your new CV that we couldn't trace back to your original. Before you move on, add the real detail for ${n > 1 ? "each one" : "it"}, or press <strong>Leave ${n > 1 ? "them all" : "it"} out and continue</strong>. <a href="#missingBox" class="go3jump">Take me there</a>`;
  const j = why.querySelector(".go3jump"); if (j) j.onclick = (e) => { e.preventDefault(); showFlags(); };
}
function showFlags() {
  const box = $("#missingBox"); if (!box) return;
  box.scrollIntoView({ behavior: "smooth", block: "start" });
  box.classList.remove("flash"); void box.offsetWidth; box.classList.add("flash");
  const btn = $("#leaveAllBtn"); if (btn) setTimeout(() => { try { btn.focus({ preventScroll: true }); } catch (_) {} }, 600);
}
$("#go3").onclick = async () => {
  if ($("#go3").classList.contains("waiting")) { showFlags(); return; }
  await goToDesign($("#s3"));
};

// The last step before designs: a full spelling and grammar check of every
// line (30 Nov 2026). It never blocks: if it can't run, they still go on.
async function goToDesign(msgEl) {
  const go3 = $("#go3"); if (go3) go3.disabled = true;
  if (msgEl) busy(msgEl, true, "Last thing: checking every line for spelling and grammar…");
  let result = null;
  try { result = await runJob("/api/proofread", {}); }
  catch (e) { result = { changes: [], failed: true }; }
  if (go3) go3.disabled = false;
  if (msgEl) msgEl.textContent = "";
  if (result && result.cv) { STATE.cv = result.cv; if (STATE.pendingDraft) STATE.pendingDraft.cv = result.cv; renderCvEdit(result.cv); }
  showProofread(result);
  await loadDesigns(); await refreshAccount(); showStep(4);
}
function showProofread(r) {
  const p4 = $("#p4"); if (!p4 || !r || r.already) return;
  let box = $("#proofBox");
  if (!box) { box = document.createElement("div"); box.id = "proofBox"; box.setAttribute("role", "status"); const h = p4.querySelector("h2"); if (h) h.insertAdjacentElement("afterend", box); else p4.prepend(box); }
  const changes = r.changes || [];
  const head = r.failed
    ? "We couldn't run the spelling and grammar check just now. Please give every line a careful read yourself before you send it."
    : (r.message || "");
  box.className = "notice sans proof";
  box.innerHTML = `<strong>Spelling and grammar.</strong> ${escHtml(head)}
    ${changes.length ? `<details${changes.length <= 6 ? " open" : ""} style="margin-top:8px"><summary style="cursor:pointer">See what we changed (${changes.length})</summary>
      ${changes.map((c, i) => `<div class="pf-row" data-pi="${i}">
        <div class="pf-was"><span class="sr-only">Was: </span>${escHtml(c.before)}</div>
        <div class="pf-now"><span class="sr-only">Now: </span>${escHtml(c.after)}</div>
        ${c.why ? `<div class="small muted">${escHtml(c.why)}</div>` : ""}
        <button type="button" class="btn ghost pf-undo" style="font-size:13px;padding:4px 2px">Undo this one</button>
      </div>`).join("")}</details>` : ""}`;
  box.querySelectorAll(".pf-undo").forEach((b) => b.onclick = async () => {
    const c = changes[+b.closest(".pf-row").dataset.pi];
    b.disabled = true;
    if (await saveLine(c.path, c.before)) { b.textContent = "Undone, kept your way"; b.closest(".pf-row").classList.add("pf-undone"); try { livePreview(); } catch (_) {} }
    else b.disabled = false;
  });
}

async function loadDesigns() {
  if (!STATE.designs.length) {
    const j = await api("/api/designs");
    STATE.designs = j.designs || [];
    STATE.designerTemplates = j.designerTemplates || [];
    STATE.palettes = j.palettes || [];
  }
  STATE.kind = STATE.kind || (isStandoutId(STATE.designId) ? "standout" : isDesignerId(STATE.designId) ? "designer" : "word");
  STATE.designId = STATE.designId || STATE.designs[0].id;
  wireTemplateToggle();
  const pv = $("#prevDesign"), nx = $("#nextDesign");
  if (pv) pv.onclick = () => stepDesign(-1);
  if (nx) nx.onclick = () => stepDesign(1);
  if (typeof prefillSignin === "function") prefillSignin();
  renderDesignGrid();
}
function designIndex() { return currentList().findIndex((d) => d.id === STATE.designId); }
function updateDesignCaption() {
  const list = currentList(), i = designIndex(), d = list[i] || {};
  const cap = $("#designCaption");
  if (cap) cap.textContent = list.length ? `${i + 1} of ${list.length} · ${d.name || ""}` : "";
}
function stepDesign(dir) {
  const list = currentList(); if (!list.length) return;
  let i = designIndex(); if (i < 0) i = 0;
  i = (i + dir + list.length) % list.length;
  STATE.designId = list[i].id;
  $$(".design-card").forEach((c) => c.classList.toggle("sel", c.dataset.d === STATE.designId));
  const sel = document.querySelector(".design-card.sel");
  if (sel && sel.scrollIntoView) sel.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  updateDesignCaption();
  livePreview();
}
function isDesignerId(id) { return (STATE.designerTemplates || []).some((t) => t.id === id); }
const isStandoutId = (id) => (STATE.designerTemplates || []).some((t) => t.id === id && t.tier === "standout");
function currentList() {
  const d = STATE.designerTemplates || [];
  return STATE.kind === "standout" ? d.filter((t) => t.tier === "standout") : STATE.kind === "designer" ? d.filter((t) => t.tier !== "standout") : STATE.designs;
}
function wireTemplateToggle() {
  const w = $("#tplWord"), d = $("#tplDesigner"), so = $("#tplStandout");
  if (so) so.onclick = () => switchKind("standout");
  if (w) w.onclick = () => switchKind("word");
  if (d) d.onclick = () => switchKind("designer");
  [["word", w], ["designer", d], ["standout", so]].forEach(([k, b]) => {
    if (!b) return; const on = STATE.kind === k;
    b.style.background = on ? "var(--gold)" : ""; b.style.color = on ? "#161F29" : ""; b.style.borderColor = on ? "var(--gold)" : "";
  });
}
function switchKind(kind) {
  if (STATE.kind === kind) return;
  STATE.kind = kind;
  STATE.designId = (currentList()[0] || {}).id;
  const wb = document.querySelector('[data-dl="docx"]');
  if (wb) wb.style.display = kind === "word" ? "" : "none";
  const note = $("#tplNote");
  if (note) note.innerHTML = kind === "standout"
    ? '<strong style="color:var(--cream)">Stand out</strong> - for sending straight to a person. The links inside work. If you\'re uploading to a job site, use the ATS-safe PDF instead, because the software that reads those needs a plain layout.'
    : kind === "designer"
    ? '<strong style="color:var(--cream)">Designer</strong> - premium, print-ready PDF (with an ATS-safe PDF too). Not editable, and Word isn\'t available for these.'
    : '<strong style="color:var(--cream)">Word / ATS</strong> - fully editable, best for online application portals. Downloads as Word, PDF and an ATS-safe version.';
  STATE.designFilter = "All";
  wireTemplateToggle();
  renderDesignGrid();
}

// Map each design's specific category to a broad filter group.
const GROUP_MAP = {
  Traditional: "Classic", "Ops / Hospitality": "Classic",
  Minimal: "Simple", Plain: "Simple", "Early career": "Simple",
  Structured: "Modern", Technical: "Modern",
  Creative: "Creative", Statement: "Creative", Sales: "Creative",
  Professional: "Executive", Senior: "Executive",
  Academic: "Academic", Designer: "Designer"
};
const GROUP_ORDER = ["Simple", "Classic", "Modern", "Creative", "Executive", "Academic"];
function groupOf(d) { return GROUP_MAP[d.category] || (d.kind === "designer" ? "Designer" : "Other"); }
function renderDesignFilters() {
  const host = $("#designFilters");
  if (!host) return;
  // Filters only help the larger Word tier; the 5 designer templates don't need them.
  if (STATE.kind !== "word") { host.innerHTML = ""; return; }
  const present = new Set(currentList().map(groupOf));
  const groups = ["All", ...GROUP_ORDER.filter((g) => present.has(g))];
  const active = STATE.designFilter || "All";
  host.innerHTML = groups.map((g) =>
    `<button type="button" class="chip ${g === active ? "on" : ""}" data-filter="${g}">${g}</button>`).join("");
  host.querySelectorAll("[data-filter]").forEach((b) => (b.onclick = () => { STATE.designFilter = b.dataset.filter; renderDesignGrid(); }));
}
// Pick the format by the story, not the colour scheme (Neil, 16 Dec 2026).
const STORIES = [
  ["Just starting out", "s-verbs", "You've got more than you think, it just isn't job titles yet. This puts what you do first."],
  ["Changing direction", "s-verbs", "Where you worked matters less than what you can do. Each thing you do comes with the proof."],
  ["A long career", "s-course", "Draws the whole route, so it reads as a story, not a list."],
  ["I've got results", "s-boardroom", "Every job becomes a task with a result, and they make the decision."],
  ["I'm sick of buzzwords", "s-plain", "The corporate version crossed out, and what really happened next to it."],
  ["They've got a sense of humour", "s-form", "An official form to fill in about you. The red ticks are all true."],
  ["It's a creative place", "s-fanzine", "Cut out, stuck down and photocopied. Nobody will forget it."],
  ["They're very corporate", "s-report", "Looks like the annual report on their own shelf, and it's about you."],
  ["Words are my thing", "s-front-page", "You're the lead story, and every job has a headline."],
  ["They want a normal CV", "s-classic", "A proper traditional CV, done well. Safe anywhere."],
  ["They're busy", "s-short", "Two tidy pages they can skim in a minute."],
];
function renderStories() {
  let box = $("#storyBox"); if (!box) { box = document.createElement("div"); box.id = "storyBox"; box.className = "sizer"; $("#palBox").before(box); }
  box.hidden = STATE.kind !== "standout"; if (box.hidden) return;
  const on = STORIES[STATE.story];
  box.innerHTML = `<strong id="storyLabel">What's your story?</strong><p class="small muted" style="margin:4px 0 8px">Tell us which sounds like you, and we'll show you the design that tells it best. Or pick any you like.</p><div class="idea-row" role="group" aria-labelledby="storyLabel">${STORIES.map((x, i) => `<button type="button" class="idea" data-story="${i}" aria-pressed="${STATE.story === i}">${escHtml(x[0])}</button>`).join("")}</div>${on && on[1] === STATE.designId ? `<p class="small" role="status" style="margin:8px 0 0"><strong>${escHtml(((STATE.designerTemplates || []).find((t) => t.id === on[1]) || {}).name || "")}.</strong> ${escHtml(on[2])}</p>` : ""}`;
  box.querySelectorAll("[data-story]").forEach((b) => (b.onclick = () => { STATE.story = +b.dataset.story; selectDesign(STORIES[STATE.story][1]); }));
}
function renderDesignGrid() {
  renderDesignFilters();
  const f = STATE.designFilter || "All";
  const list = currentList().filter((d) => f === "All" || groupOf(d) === f);
  $("#designGrid").innerHTML = list.map((d) =>
    `<div class="design-card ${d.id === STATE.designId ? "sel" : ""}" data-d="${d.id}">
      <img class="thumb" src="/img/thumbs/${d.id}.png" alt="${d.name}" data-fade-on-error>
      <span class="pdf-badge">${STATE.kind === "word" ? "WORD" : "PDF"}</span>
      <div class="meta"><h4>${d.name}</h4><p>${d.description}</p></div>
    </div>`).join("");
  $$("[data-d]").forEach((c) => (c.onclick = () => selectDesign(c.dataset.d)));
  // Keep a valid selection visible within the current filter.
  if (list.length && !list.some((d) => d.id === STATE.designId)) {
    STATE.designId = list[0].id;
    $$(".design-card").forEach((c) => c.classList.toggle("sel", c.dataset.d === STATE.designId));
  }
  updateDesignCaption();
  livePreview();
}
async function selectDesign(id) {
  STATE.designId = id;
  updateDesignCaption();
  $$(".design-card").forEach((c) => c.classList.toggle("sel", c.dataset.d === id));
  livePreview();
}
function livePreview() {
  renderPalettes(); renderStories(); syncView();
  // Tell the server which design is selected (keeps session designId in sync),
  // then show the real rendered PDF - identical to the download.
  api("/api/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ designId: STATE.designId }) }).catch(() => {});
  if (STATE.view === "edit" && isStandoutId(STATE.designId)) showEditView(); else showPdfPreview($("#livePreview"), STATE.designId);
}

// Step 4: type on the CV itself (Stand out designs). See public/js/cv-edit.js.
function syncView() {
  const t = $("#viewTog"); if (!t) return;
  t.hidden = !isStandoutId(STATE.designId);
  const edit = STATE.view === "edit" && !t.hidden;
  $("#livePreview").classList.toggle("nocopy", !edit); // the preview lock would block typing
  t.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", (b.dataset.view === "edit") === edit ? "true" : "false"));
  $("#viewNote").textContent = edit ? "Click any words to change them. Point at a section, or tap it, to improve it, move it or hide it. It saves as you go. The page breaks show on the finished pages." : "Something not right? Press Edit on the page and change it where it stands.";
}
function showEditView() {
  const box = $("#livePreview"); box.dataset.pvTok = "edit" + Date.now();
  box.innerHTML = `<iframe title="Edit your CV" id="editFrame" src="/api/edit-view?design=${encodeURIComponent(STATE.designId)}" style="width:100%;height:min(1000px,88vh);border:0;border-radius:6px;background:#E9EAEC"></iframe>`;
  $("#sizeNote").textContent = "";
}
$$("#viewTog [data-view]").forEach((b) => (b.onclick = () => { STATE.view = b.dataset.view; livePreview(); }));
window.addEventListener("message", (e) => {
  const f = $("#editFrame");
  if (e.origin !== location.origin || !f || e.source !== f.contentWindow || !e.data || !e.data.cvEdit) return;
  STATE.previewV = (STATE.previewV || 0) + 1;
  if (e.data.cv) { STATE.cv = e.data.cv; if (STATE.pendingDraft) STATE.pendingDraft.cv = e.data.cv; renderCvEdit(e.data.cv); }
  loadMarketing();
});

// Your photo, shrunk here in the browser before it goes anywhere.
async function setPhoto(data) {
  const msg = $("#phMsg");
  try {
    const j = await api("/api/photo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data }) });
    STATE.hasPhoto = j.hasPhoto; $("#phOff").hidden = !j.hasPhoto; msg.textContent = j.hasPhoto ? "Added. It only shows on the human version, never on the ATS-safe one." : "Taken off.";
    STATE.previewV = (STATE.previewV || 0) + 1; livePreview();
  } catch (e) { msg.textContent = e.message; }
}
if ($("#phFile")) $("#phFile").onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const img = await createImageBitmap(f, { imageOrientation: "from-image" }), k = Math.min(1, 1100 / Math.max(img.width, img.height)), c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    setPhoto(c.toDataURL("image/jpeg", 0.86));
  } catch (_) { $("#phMsg").textContent = "We couldn't open that picture. Try a JPG or PNG."; }
};
if ($("#phOff")) $("#phOff").onclick = () => setPhoto("");

// Our standards: does it say enough? Each thin part has a box right there to
// fill it (Neil, 16 Dec 2026: white space should be words that sell you).
function renderStandards(s) {
  let box = $("#stdBox"); if (!box) { box = document.createElement("div"); box.id = "stdBox"; $("#mktBox").before(box); }
  if (!s) { box.innerHTML = ""; return; }
  const open = new Set([...box.querySelectorAll(".enh-panel:not(.hidden)")].map((x) => x.id)); if (open.size) return; // they're typing
  const todo = s.items.filter((x) => !x.ok), done = s.items.filter((x) => x.ok);
  box.innerHTML = `<div class="mk"><h3>Does it say enough?</h3>
    <p>White space never got anyone an interview. ${todo.length ? `Your CV meets <strong>${s.met} of our ${s.total}</strong> standards. Here's what would make it stronger. We write it up, check it's true to what you told us, and put it straight in.` : "Your CV meets every one of our standards. It's full, it's specific and it's all yours."}</p>
    ${STATE.stdMsg ? `<p class="${STATE.stdMsg.ok ? "enh-ok" : "enh-warn"}" role="status"><strong>${escHtml(STATE.stdMsg.text)}</strong></p>` : ""}
    ${todo.map((x) => `<div class="mk-row"><span class="mk-s">Needs more</span><div><h4>${escHtml(x.title)}</h4><p>${escHtml(x.text)}</p>
      ${x.fix.map((f) => f.kind === "lost" ? `<p class="mk-q"><strong>${escHtml(f.label)}</strong> ${escHtml(f.text)}</p>` : `<div class="std-fix"><strong>${escHtml(f.label)}</strong>${enhBox(f.kind, f.index, { open: "Add more here", ask: f.ask, go: "Put it in my CV", required: f.kind !== "skills" }).replace(/enh-(\w+)-(\d+)/g, "std-$1-$2")}</div>`).join("")}</div></div>`).join("")}
    ${done.length ? `<details style="margin-top:12px"><summary>Already there (${done.length})</summary>${done.map((x) => `<p style="margin:8px 0 0"><strong>${escHtml(x.title)}.</strong> ${escHtml(x.text)}</p>`).join("")}</details>` : ""}</div>`;
  STATE.stdMsg = null;
  wireEnhance("#stdBox");
}

// The marketing check: seven well-known marketing ideas, asked of your CV.
async function loadMarketing() {
  const box = $("#mktBox"); if (!box) return;
  let m; try { m = await api("/api/marketing-check"); } catch (_) { box.innerHTML = ""; return; }
  renderStandards(m.standards);
  const jump = { statement: "Change my opening", match: "See what they've asked for", others: "Add someone's words" };
  box.innerHTML = `<div class="mk"><h3>Marketing check</h3>
    <p>Your CV is an advert, and you're what it's selling. These are the ideas marketing people have used for years. <strong>${m.working} of ${m.total}</strong> are working on your CV. This is only for you, and none of it goes on your CV.</p>
    ${[...m.items].sort((a, b) => a.ok - b.ok).map((x) => `<div class="mk-row ${x.ok ? "ok" : ""}"><span class="mk-s">${x.ok ? "Working" : "Worth a look"}</span><div>
      <h4>${escHtml(x.title)}</h4><p>${escHtml(x.text)}</p>
      ${x.quote && !x.ok ? `<p class="mk-q">${escHtml(x.quote)}</p>` : ""}
      ${(x.lines || []).map((l) => `<button type="button" class="mk-line" data-mk-path="${escAttr(l.path)}"><span>${escHtml(l.text)}</span><b>${escHtml(l.ask || "So what?")}</b></button>`).join("")}
      ${!x.ok && jump[x.go] ? `<button type="button" class="btn ghost mk-go" data-mk="${x.go}">${jump[x.go]}</button>` : ""}
      <details><summary>The idea behind it</summary><p><strong>${escHtml(x.idea)}.</strong> ${escHtml(x.from)}.</p></details></div></div>`).join("")}</div>`;
  const to = (sel) => { const n = document.querySelector(sel); if (n) { n.scrollIntoView({ block: "center" }); if (n.isContentEditable) n.focus(); } };
  box.querySelectorAll("[data-mk-path]").forEach((b) => (b.onclick = () => to(`#cvEdit [data-path="${b.dataset.mkPath}"]`)));
  box.querySelectorAll("[data-mk]").forEach((b) => (b.onclick = () => { if (b.dataset.mk === "others") { showStep(2); to("#othersBox"); } else to(b.dataset.mk === "match" ? "#matchBox" : '#cvEdit [data-path="personalStatement"]'); }));
  const chip = $("#mktChip"); if (chip) { chip.hidden = false; chip.innerHTML = `Marketing check: <b>${m.working} of ${m.total}</b> working<button type="button" class="btn ghost" style="font-size:13px;padding:6px 12px">See what to fix</button>`; chip.querySelector("button").onclick = () => { showStep(3); to("#mktBox"); }; }
}

// ── Accounts + credits ──
// With Com’mon People accounts on, signing in happens on the account pages. Your work
// in progress is held on our server, so it's all still here when you come back.
function goToAccount(mode) {
  const back = "/app.html?signin=ok";
  location.assign("/account/?" + (mode === "signup" ? "mode=signup&" : "") + "next=" + encodeURIComponent(back));
}
async function refreshAccount() {
  try { STATE.account = await api("/api/auth/me"); }
  catch (e) { STATE.account = { signedIn: false, credits: 0 }; }
  renderAccountBar();
  renderStep4Payment();
}
function renderAccountBar() {
  const a = STATE.account || { signedIn: false };
  const st = $("#accountState"), act = $("#accountAction");
  if (!st) return;
  const topBox = $("#topSigninBox");
  if (a.signedIn) {
    st.innerHTML = a.free ? `Signed in as <strong>${a.email}</strong> · <strong style="color:var(--gold)">Free, always</strong>` : `Signed in as <strong>${a.email}</strong> · <strong style="color:var(--gold)">${a.credits} CV credit${a.credits === 1 ? "" : "s"}</strong>`;
    act.innerHTML = (a.accountsOn ? `<a class="btn ghost" href="/account/me.html" style="padding:8px 12px;margin-right:6px">My account</a>` : "") + `<button class="btn ghost" id="signoutBtn" style="padding:8px 12px">Sign out</button>`;
    const so = $("#signoutBtn"); if (so) so.onclick = async () => { await api("/api/auth/logout", { method: "POST" }); await refreshAccount(); };
    if (topBox) topBox.classList.add("hidden");
  } else {
    st.innerHTML = "New here? Just start below - it's free, and you can sign in with your email when you're ready to download.";
    act.innerHTML = `<button class="btn ghost" id="topSigninToggle" style="padding:8px 12px">Sign in</button>`;
    const tt = $("#topSigninToggle");
    if (tt && a.accountsOn) { st.innerHTML = "New here? Just start below, it's free. Sign in or create a free Com’mon People account when you're ready to download."; tt.onclick = () => goToAccount(); }
    else if (tt) tt.onclick = () => { if (topBox) { topBox.classList.toggle("hidden"); const e = $("#topSigninEmail"); if (e && !topBox.classList.contains("hidden")) e.focus(); } };
  }
}
function renderStep4Payment() {
  loadCoverQuestions();
  const a = STATE.account || { signedIn: false, credits: 0 };
  const signin = $("#signinBox"), buy = $("#buyBox"), dl = $("#downloads");
  [signin, buy, dl].forEach((x) => x && x.classList.add("hidden"));
  if (!a.signedIn) {
    if (signin && a.accountsOn && !signin.dataset.accounts) {
      signin.dataset.accounts = "1";
      signin.innerHTML = '<strong>Sign in to download.</strong> Use your free Com’mon People account: one login for CV Rewrite and Interview Prep, with your documents kept in one place. Your CV is saved here while you sign in, so nothing is lost.' +
        '<div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:center"><button class="btn accent" type="button" id="acctSignin">Sign in</button><button class="btn ghost" type="button" id="acctSignup">Create a free account</button></div>';
      $("#acctSignin").onclick = () => goToAccount();
      $("#acctSignup").onclick = () => goToAccount("signup");
    }
    signin && signin.classList.remove("hidden"); return;
  }
  if (a.free) {
    dl && dl.classList.remove("hidden");
    const b = $("#dlBalance"); if (b) b.textContent = "Free, always.";
    if (window.cqLiveLink) window.cqLiveLink();
  } else if ((a.credits || 0) > 0) {
    dl && dl.classList.remove("hidden");
    const b = $("#dlBalance"); if (b) b.textContent = `You have ${a.credits} CV${a.credits > 1 ? "s" : ""} left.`;
  } else {
    buy && buy.classList.remove("hidden");
  }
}

// Sign-in: email a 6-digit code (primary) plus a backup link. The code is
// typed into THIS page, so signing in never reloads and never loses your work.
async function requestSignin(email, msg) {
  if (STATE.account && STATE.account.accountsOn) { goToAccount(); return; }
  if (!email) { busy(msg, false, "Enter your email."); return; }
  busy(msg, true, "Sending your code…");
  try {
    const j = await api("/api/auth/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
    showCodeEntry(msg, email);
    if (j.sent) busy(msg, false, "We've emailed you a 6-digit code. Type it in below to sign in. You won't lose anything on this page. Can't see it? Check your spam or junk folder, and if it's there, press \"Not spam\" so our emails reach your inbox from now on.");
    else if (j.devCode) busy(msg, false, `Email isn't set up. Your code is <strong>${j.devCode}</strong> - type it in below.`);
    else busy(msg, false, "Code sent - type it in below.");
    pollForSignin(msg); // backup: if they click the emailed link instead
  } catch (e) { busy(msg, false, "⚠ " + e.message); }
}

// Reveal a code input directly under the sign-in message. Verifying the code
// updates the account in place - no navigation, so the CV in progress stays.
function showCodeEntry(msg, email) {
  if (!msg) return;
  let row = document.getElementById(msg.id + "-code");
  if (!row) {
    row = document.createElement("div");
    row.id = msg.id + "-code";
    row.style.cssText = "display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;align-items:center";
    row.innerHTML = `<input type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit code" style="flex:0 0 120px;letter-spacing:.25em;text-align:center;font-size:16px;padding:8px 10px;border:1px solid #cfc9bd;border-radius:8px"><button type="button" class="btn" style="padding:8px 16px">Sign in</button>`;
    msg.parentNode.insertBefore(row, msg.nextSibling);
    const input = row.querySelector("input"), btn = row.querySelector("button");
    const go = () => verifyCode(email, input.value.trim(), msg, row);
    btn.onclick = go;
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  }
  row.querySelector("input").focus();
}

async function verifyCode(email, code, msg, row) {
  if (!/^\d{6}$/.test(code)) { busy(msg, false, "Enter the 6-digit code from your email."); return; }
  busy(msg, true, "Signing you in…");
  try {
    const j = await api("/api/auth/verify-code", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, code }) });
    if (_signinPoll) { clearInterval(_signinPoll); _signinPoll = null; }
    STATE.account = { signedIn: true, email: j.email, credits: j.credits, free: j.free };
    if (row) row.remove();
    busy(msg, false, "Signed in - carry on right here, nothing was lost.");
    renderAccountBar(); renderStep4Payment();
  } catch (e) { busy(msg, false, "⚠ " + e.message); }
}
// After a sign-in link is sent, watch for the click (in this or another tab)
// and update the account UI in place - no reload, so the CV in progress stays.
let _signinPoll = null;
function pollForSignin(msg) {
  if (_signinPoll) clearInterval(_signinPoll);
  let tries = 0;
  _signinPoll = setInterval(async () => {
    tries++;
    try {
      const me = await api("/api/auth/me");
      if (me.signedIn) {
        clearInterval(_signinPoll); _signinPoll = null;
        STATE.account = me; renderAccountBar(); renderStep4Payment();
        if (msg) busy(msg, false, "Signed in - carry on right here.");
      }
    } catch (_) {}
    if (tries > 100) { clearInterval(_signinPoll); _signinPoll = null; }
  }, 3000);
}
const signinBtn = $("#signinBtn");
if (signinBtn) signinBtn.onclick = () => requestSignin($("#signinEmail").value.trim(), $("#signinMsg"));
const topSigninBtn = $("#topSigninBtn");
if (topSigninBtn) topSigninBtn.onclick = () => requestSignin($("#topSigninEmail").value.trim(), $("#topSigninMsg"));

// Buy a pack.
$$("[data-pack]").forEach((b) => (b.onclick = async () => {
  const s = $("#s4"); const agree = $("#agree");
  if (agree && !agree.checked) { busy(s, false, "⚠ Please tick the box to agree to the terms first."); return; }
  busy(s, true, "Opening secure checkout…");
  try {
    const j = await api("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ packId: b.dataset.pack }) });
    window.location.href = j.url;
  } catch (e) {
    if (/sign in/i.test(e.message)) { STATE.account = { signedIn: false, credits: 0 }; renderStep4Payment(); busy(s, false, "Please sign in first (below)."); }
    else if (/not configured/i.test(e.message)) busy(s, false, "Payments aren't switched on yet (no Stripe key set).");
    else busy(s, false, "⚠ " + e.message);
  }
}));

// "I've read it and it's true" box: downloads stay greyed out until it's ticked.
// A new CV or cover letter unticks it again, so each version gets checked.
function syncConfirm() {
  const cv = $("#confirmTrue"), cl = $("#confirmCover");
  $$("[data-dl]").forEach((b) => { b.disabled = !(cv && cv.checked); b.style.opacity = b.disabled ? ".5" : ""; });
  $$("[data-cover]").forEach((b) => { b.disabled = !(cl && cl.checked); b.style.opacity = b.disabled ? ".5" : ""; });
}
function resetConfirm(id) { const el = $(id); if (el) el.checked = false; syncConfirm(); }
["#confirmTrue", "#confirmCover"].forEach((id) => { const el = $(id); if (el) el.addEventListener("change", syncConfirm); });
syncConfirm();

// Download: costs 1 credit for a new finished CV; handle sign-in / no-credit.
async function downloadFile(type) {
  const s = $("#s4b");
  if (!($("#confirmTrue") || {}).checked) { busy(s, false, "Please tick the box above to confirm you've read your CV through and it's accurate."); return; }
  busy(s, true, "Preparing your file…");
  try {
    const r = await fetchRetry(`/api/download?type=${type}&design=${encodeURIComponent(STATE.designId)}&confirmed=1`, undefined,
      () => busy(s, true, "Taking a little longer than usual. Hang on, we're trying again…"));
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      if (r.status === 401) { await refreshAccount(); busy(s, false, "Please sign in to download."); return; }
      if (r.status === 402) { await refreshAccount(); busy(s, false, "You're out of CV credits - choose a pack below."); return; }
      busy(s, false, "⚠ " + (isBlip(r.status) ? SERVER_BUSY : (j.error || "Something went wrong making your file. Please try again."))); return;
    }
    const blob = await r.blob();
    try { if (window.va) window.va("event", "CV Rewrite downloaded", { type: type }); } catch (e) {}
    const cd = r.headers.get("Content-Disposition") || "";
    const m = cd.match(/filename="([^"]+)"/);
    const name = m ? m[1] : "cv." + (type === "docx" ? "docx" : "pdf");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    busy(s, false, r.headers.get("X-Comquat-Saved") ? 'Downloaded. A copy is saved in <a href="/account/me.html">My documents</a> on your account.' : "Downloaded.");
    try { if (window.comquatAiNudge) window.comquatAiNudge(s.parentNode); } catch (e) {}
    await refreshAccount();
    maybeAskFeedback();
  } catch (e) { busy(s, false, "⚠ " + e.message); }
}
$$("[data-dl]").forEach((b) => (b.onclick = () => downloadFile(b.dataset.dl)));

// ── Feedback pop-up (stars + comment), shown once after a download ──
let _fbStars = 0;
function litStars(n) { $$("#fbStars span").forEach((s) => s.classList.toggle("lit", +s.dataset.star <= n)); }
(function wireFeedback() {
  const stars = $("#fbStars");
  if (stars) {
    stars.querySelectorAll("span").forEach((s) => {
      const v = +s.dataset.star;
      s.onmouseenter = () => litStars(v);
      s.onclick = () => { _fbStars = v; litStars(v); };
      s.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { _fbStars = v; litStars(v); } };
    });
    stars.onmouseleave = () => litStars(_fbStars);
  }
  const close = () => { const m = $("#feedbackModal"); if (m) m.classList.add("hidden"); };
  const cl = $("#fbClose"), sk = $("#fbSkip");
  if (cl) cl.onclick = close;
  if (sk) sk.onclick = (e) => { e.preventDefault(); close(); };
  const send = $("#fbSend");
  if (send) send.onclick = async () => {
    const msg = $("#fbMsg");
    if (!_fbStars) { busy(msg, false, "Tap a star first."); return; }
    busy(msg, true, "Sending…");
    try {
      await api("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stars: _fbStars, comment: ($("#fbComment").value || "").trim(), context: "post-download" }) });
      busy(msg, false, "Thank you - that really helps.");
      setTimeout(close, 1100);
    } catch (e) { busy(msg, false, "⚠ " + e.message); }
  };
})();
function maybeAskFeedback() {
  if (STATE.feedbackShown) return;
  STATE.feedbackShown = true;
  const m = $("#feedbackModal");
  if (m) setTimeout(() => m.classList.remove("hidden"), 900); // let the download start first
}

// ── Cover letter add-on (1 credit) ──
// Load the optional questions once, so the letter is built from real answers.
let _coverQsLoaded = false;
async function loadCoverQuestions() {
  const host = $("#coverQs");
  if (!host || _coverQsLoaded) return;
  try {
    const j = await api("/api/cover-letter/questions");
    STATE.coverQuestions = j.questions || [];
    host.innerHTML = STATE.coverQuestions.map((q) => `
      <div style="margin:0 0 10px">
        <label style="display:block;font-size:13px;color:var(--muted);margin-bottom:4px;text-transform:none;letter-spacing:normal">${escHtml(q.question)}</label>
        <textarea data-cq="${escHtml(q.id)}" rows="2" placeholder="Optional - in your own words" style="width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:8px;font-family:var(--font-body);font-size:14px;resize:vertical"></textarea>
        <button class="btn ghost" type="button" style="font-size:13px;padding:6px 12px;margin-top:4px" data-rec="c_${escHtml(q.id)}" data-rec-target='[data-cq="${escHtml(q.id)}"]'>● Record answer</button>
        <span class="muted" data-recs="c_${escHtml(q.id)}"></span>
      </div>`).join("");
    _coverQsLoaded = true;
    wireRecordButtons("#coverQs");
    storyPickers("#coverQs [data-cq]");
  } catch (_) {}
}
function collectCoverAnswers() {
  const byId = {}; (STATE.coverQuestions || []).forEach((q) => (byId[q.id] = q.question));
  return $$("#coverQs [data-cq]").map((t) => ({ id: t.dataset.cq, question: byId[t.dataset.cq] || "", answer: t.value.trim() })).filter((a) => a.answer);
}

const coverBtn = $("#coverBtn");
if (coverBtn) coverBtn.onclick = async () => {
  const m = $("#coverMsg");
  const answers = collectCoverAnswers();
  const body = STATE.coverPaid ? { answers, regenerate: true } : { answers };
  busy(m, true, STATE.coverPaid ? "Rewriting in your voice…" : "Writing your cover letter…");
  try {
    const j = await api("/api/cover-letter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    renderCoverLetter(j.coverLetter);
    STATE.coverPaid = true;
    coverBtn.textContent = "Rewrite with my answers (free)";
    busy(m, false, j.alreadyPaid && !answers.length ? "Here's your cover letter." : "Done. Not quite you? Tweak your answers and rewrite - free.");
    await refreshAccount();
  } catch (e) {
    if (/no-credits/.test(e.message)) { await refreshAccount(); busy(m, false, "You're out of credits - choose a pack above to add one."); }
    else if (/sign in/i.test(e.message)) busy(m, false, "Please sign in first (above).");
    else busy(m, false, "⚠ " + mapErr(e.message));
  }
};
function escHtml(s) { return String(s == null ? "" : s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c])); }
function renderCoverLetter(cl) {
  if (!cl) return;
  const lines = [cl.greeting, ...(cl.paragraphs || []), cl.signOff].map((p) => `<p style="margin:0 0 12px">${escHtml(p)}</p>`).join("");
  const nameP = `<p style="margin:0"><strong>${escHtml(cl.name || "")}</strong></p>`;
  const box = $("#coverPreview");
  box.innerHTML = `<div style="font-family:Georgia,serif;color:#1A1A1A;background:#fff;padding:26px;line-height:1.6;border-radius:6px">${lines}${nameP}</div>`;
  box.classList.remove("hidden");
  if ($("#coverWarn")) $("#coverWarn").classList.remove("hidden");
  $("#coverDownloads").classList.remove("hidden");
  resetConfirm("#confirmCover"); // a new letter needs checking again
}
$$("[data-cover]").forEach((b) => (b.onclick = () => downloadCover(b.dataset.cover)));
async function downloadCover(type) {
  const m = $("#coverMsg");
  if (!($("#confirmCover") || {}).checked) { busy(m, false, "Please tick the box to confirm you've read your cover letter through and it's accurate."); return; }
  busy(m, true, "Preparing…");
  try {
    const r = await fetchRetry(`/api/cover-letter/download?type=${type}&confirmed=1`, undefined,
      () => busy(m, true, "Taking a little longer than usual. Hang on, we're trying again…"));
    if (!r.ok) { const j = await r.json().catch(() => ({})); busy(m, false, "⚠ " + (isBlip(r.status) ? SERVER_BUSY : (j.error || "Something went wrong making your file. Please try again."))); return; }
    const blob = await r.blob();
    const cd = r.headers.get("Content-Disposition") || "";
    const mm = cd.match(/filename="([^"]+)"/);
    const name = mm ? mm[1] : ("CoverLetter." + (type === "docx" ? "docx" : "pdf"));
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    busy(m, false, r.headers.get("X-Comquat-Saved") ? 'Downloaded. A copy is saved in <a href="/account/me.html">My documents</a> on your account.' : "Downloaded.");
  } catch (e) { busy(m, false, "⚠ " + e.message); }
}

// On load: handle return from Stripe / sign-in, then load account state.
// The seven-second read: fade out everything below the first glance.
document.addEventListener("click", (e) => {
  if (!e.target || e.target.id !== "sevenBtn") return;
  const p = $("#draftPreview"), on = !p.classList.contains("seven");
  p.classList.toggle("seven", on); $("#sevenBox").classList.toggle("hidden", !on);
  e.target.textContent = on ? "Show the whole CV" : "See the seven-second read";
});

(async function init() {
  const p = new URLSearchParams(location.search);
  let jumpToDesign = false, unchecked = false;
  if (p.get("paid") === "1") {
    try {
      const cp = await api("/api/confirm-payment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cs: p.get("cs") }) });
      if (cp && cp.designId) STATE.designId = cp.designId; // restore the design chosen before paying
    } catch (e) {}
    jumpToDesign = true;
  }
  await refreshAccount();

  // Coming from a card in Your job hunt: bring the advert (and the last CV for
  // this job) across, so nothing is pasted twice.
  if (/^[0-9a-f-]{36}$/i.test(p.get("job") || "")) {
    try {
      const r = await fetch(`/api/account/jobs/${p.get("job")}`, { credentials: "same-origin", cache: "no-store" });
      const d = r.ok ? await r.json() : null;
      if (d && d.job) {
        STATE.jobId = d.job.id;
        if (d.job.advert && $("#advertText") && !$("#advertText").value.trim()) $("#advertText").value = d.job.advert;
        if (d.job.cv_text && $("#cvText") && !$("#cvText").value.trim()) $("#cvText").value = d.job.cv_text;
      }
    } catch (e) {}
  }

  // Restore work after any reload - including the magic-link sign-in, which
  // reloads the page. If the server session still holds a finished CV, take the
  // user straight back to the design step with everything intact.
  try {
    const stt = await api("/api/state");
    // Arriving from a different job card means a new application, so start at
    // step 1 with that advert rather than jumping back to the last CV.
    if (stt.hasCv && (!STATE.jobId || stt.huntJobId === STATE.jobId)) {
      STATE.hasCv = true; STATE.softDone = true;
      unchecked = stt.checked === false;
      if (stt.designId && !STATE.designId) STATE.designId = stt.designId;
      // Rebuild step 3 from the server so the rewritten CV is viewable again
      // (the browser lost its in-memory copy on reload / sign-in).
      await ensureDraft();
      jumpToDesign = true;
    }
  } catch (_) {}

  if (jumpToDesign) {
    try {
      // Not been through "Choose a design" yet (they left while it was writing)?
      // Then the spelling check and the words the designs are built from haven't
      // happened, so they come back to step 3, not past it.
      if (STATE.hasCv && unchecked) { showStep(3); throw 0; }
      await loadDesigns(); showStep(4);
      // Let a returning visitor know we kept their work (only on a plain reload,
      // not straight after paying).
      if (STATE.hasCv && p.get("paid") !== "1") {
        const p4 = $("#p4");
        if (p4 && !document.getElementById("resumeNote")) {
          const n = document.createElement("div");
          n.id = "resumeNote"; n.className = "notice"; n.style.cssText = "border-color:var(--teal);margin-bottom:14px";
          n.innerHTML = '<strong style="color:var(--teal)">Welcome back.</strong> We kept your rewritten CV - pick up right here, choose a design and download.';
          p4.insertBefore(n, p4.firstChild);
        }
      }
    } catch (e) {}
  }
  if (p.get("signin") === "ok") { const b = $("#s4b"); if (b) b.textContent = "You're signed in - pick a design or add a cover letter below."; }
})();

// ── Voice recording ──
// Hook up every "Record answer" button inside `scope`. Each button names the
// box its words go into with data-rec-target.
function wireRecordButtons(scope) {
  document.querySelectorAll(`${scope} [data-rec]`).forEach((b) => {
    b.onclick = () => recordAnswer(b.dataset.rec, b.dataset.recTarget);
  });
}
// `target` is the box the words go into (defaults to the step 2 answer box).
// Anything already typed there is kept and the recording is added after it.
async function recordAnswer(id, target) {
  target = target || `[data-answer="${id}"]`;
  const label = document.querySelector(`[data-recs="${id}"]`);
  if (!navigator.mediaDevices) { label.textContent = "Recording not supported in this browser."; return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream); const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      label.innerHTML = '<span class="spinner"></span> Transcribing…';
      // Use the browser's actual recording type + matching file extension so
      // OpenAI recognises the audio format (Safari records mp4, Chrome webm).
      const mime = (rec.mimeType || (chunks[0] && chunks[0].type) || "audio/webm").split(";")[0];
      const ext = mime.includes("mp4") ? "mp4" : mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : mime.includes("mpeg") ? "mp3" : "webm";
      const fd = new FormData();
      fd.append("audio", new Blob(chunks, { type: mime }), "answer." + ext);
      try { const j = await api("/api/transcribe", { method: "POST", body: fd });
        const box = document.querySelector(target);
        if (box) { const had = box.value.trim(); box.value = had ? had + " " + j.text : j.text; box.dispatchEvent(new Event("input", { bubbles: true })); }
        label.textContent = "Transcribed. Have a read and tweak it if you need to."; }
      catch (e) { label.textContent = "⚠ " + e.message + " - you can type your answer instead."; }
    };
    rec.start(); label.textContent = "Recording… click again to stop.";
    const btn = document.querySelector(`[data-rec="${id}"]`);
    btn.textContent = "■ Stop"; btn.onclick = () => { rec.stop(); btn.textContent = "● Record answer"; btn.onclick = () => recordAnswer(id, target); };
  } catch (e) { label.textContent = "⚠ Mic blocked."; }
}

// Master CV: signed-in people with a master CV can drop it straight into the
// CV box. "Tailor it for a job" on the master CV page lands here with
// ?from=master, which fills it in automatically.
(function () {
  const bar = document.getElementById("masterLoad");
  const box = document.getElementById("cvText");
  if (!bar || !box) return;
  fetch("/api/master/text", { credentials: "same-origin", cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (!j || !j.text) return;
      const fill = () => {
        box.value = j.text;
        box.dispatchEvent(new Event("input", { bubbles: true }));
        const f = document.getElementById("cvFile"); if (f) f.value = "";
        // Carry over the writing style they picked in the CV builder.
        const ws = document.getElementById("writingStyle");
        if (ws && j.writingStyle && [...ws.options].some((o) => o.value === j.writingStyle)) ws.value = j.writingStyle;
        const ss = document.getElementById("styleSample");
        if (ss && j.styleSample && !ss.value.trim()) ss.value = j.styleSample;
        document.getElementById("masterLoadText").textContent = "Your master CV is in the box below. Now add the job advert.";
        document.getElementById("masterLoadBtn").remove();
      };
      bar.classList.remove("hidden");
      document.getElementById("masterLoadBtn").addEventListener("click", fill);
      if (/[?&]from=master\b/.test(location.search) && !box.value.trim()) fill();
    })
    .catch(() => {});
})();

// ── Your career file (16 Dec 2026) ──
// Everything they've told us on other CVs, kept in their own account. Off until
// they switch it on. If it isn't available yet, none of this shows.
(function () {
  const box = document.getElementById("careerBox"); if (!box) return;
  const call = (url, body) => fetch(url, body ? { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { credentials: "same-origin", cache: "no-store" }).then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "That didn't work. Please try again."); return j; });
  const many = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const draw = (j) => {
    box.classList.remove("hidden");
    if (!j.on) {
      box.innerHTML = `<strong>Never write it twice.</strong> Switch on your career file and we'll keep your CVs, your answers and your edits in your own account. Your next CV starts from all of it, and we draft the answers for you. Only you can see it. Take anything out, or switch it off, whenever you like.
        <p style="margin:10px 0 0"><button type="button" class="btn ghost" id="cfOn" style="padding:8px 14px;font-size:14px">Switch it on</button> <span id="cfMsg" class="small" role="status"></span></p>`;
      document.getElementById("cfOn").onclick = (e) => { e.target.disabled = true; const m = document.getElementById("cfMsg"); m.textContent = "One moment…"; call("/api/account/career-file", { on: true }).then(() => call("/api/account/career-file")).then(draw).catch((x) => { m.textContent = x.message; e.target.disabled = false; }); };
      return;
    }
    const c = j.counts;
    box.innerHTML = `<strong>Your career file is on.</strong> ${c.cvs || c.answers || c.jobs ? `It holds ${many(c.cvs, "CV")}, ${many(c.answers, "answer")} and ${many(c.lines, "line")} from ${many(c.jobs, "job")}. We'll read all of it for this one.` : "It's empty for now. It fills up as you go."} <a href="/account/me.html#career-card">See what's in it</a>
      ${j.cvs.length ? `<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px"><label for="cfPick" style="margin:0">Start from</label><select id="cfPick" style="max-width:100%;padding:9px 10px;font:inherit;font-size:15px">${j.cvs.map((v) => `<option value="${escAttr(v.id)}">${escHtml(v.title)}${v.at ? `, ${escHtml(v.at.split("-").reverse().join("/"))}` : ""}</option>`).join("")}</select><button type="button" class="btn ghost" id="cfUse" style="padding:8px 14px;font-size:14px">Use this CV</button> <span id="cfMsg" class="small" role="status"></span></div>` : ""}`;
    const b = document.getElementById("cfUse"); if (b) b.onclick = () => { const m = document.getElementById("cfMsg"); call("/api/account/career-file/cv/" + encodeURIComponent(document.getElementById("cfPick").value)).then((x) => { const t = document.getElementById("cvText"), f = document.getElementById("cvFile"); t.value = x.text; if (f) f.value = ""; t.dispatchEvent(new Event("input", { bubbles: true })); m.textContent = "It's in the box below. Now add the job advert."; }).catch((x) => { m.textContent = x.message; }); };
  };
  call("/api/account/career-file").then(draw).catch(() => {});
})();

// ── Story bank ──
// Signed-in people can drop a story they saved (in their account, the CV
// Builder or Interview Prep) into any question, and save their answers back.
// If the bank isn't set up yet, or they're not signed in, none of this shows.
let _storyLoad = null;
function loadStories(fresh) {
  if (fresh) _storyLoad = null;
  if (!_storyLoad) {
    _storyLoad = fetch("/api/account/stories", { credentials: "same-origin", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j && Array.isArray(j.stories) ? j.stories : null))
      .catch(() => null);
  }
  return _storyLoad;
}
function storyText(st) {
  return [st.situation, st.action, st.result].map((x) => String(x || "").trim()).filter(Boolean).join(" ");
}
async function storyPickers(sel) {
  const stories = await loadStories();
  if (!stories || !stories.length) return;
  $$(sel).forEach((ta) => {
    if (ta.dataset.storyPicker) return;
    ta.dataset.storyPicker = "1";
    const pick = document.createElement("select");
    pick.setAttribute("aria-label", "Use a story from my bank");
    pick.style.cssText = "display:block;margin:6px 0;max-width:100%;font-size:13px;padding:6px 8px";
    pick.innerHTML = `<option value="">Use a story from my bank…</option>` +
      stories.map((st, i) => `<option value="${i}">${escHtml(st.title || "Untitled story")}</option>`).join("");
    // Choosing a story doesn't add it: only the Add button does, so a slip of
    // the mouse or the arrow keys can't drop a story into an answer
    // (28 Nov 2026: three stories ended up in one answer by accident).
    const add = document.createElement("button");
    add.type = "button"; add.className = "btn ghost"; add.textContent = "Add this story";
    add.style.cssText = "padding:6px 8px;font-size:13px;margin-left:6px"; add.disabled = true;
    const wrap = document.createElement("div");
    wrap.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin:6px 0";
    pick.style.margin = "0";
    pick.onchange = () => { add.disabled = !pick.value; };
    add.onclick = () => {
      const st = stories[Number(pick.value)];
      if (st) {
        const text = storyText(st);
        ta.value = ta.value.trim() ? ta.value.trim() + "\n\n" + text : text;
        ta.dataset.fromStory = "1";
        ta.dispatchEvent(new Event("input", { bubbles: true }));
      }
      pick.value = ""; add.disabled = true;
    };
    wrap.appendChild(pick); wrap.appendChild(add);
    ta.insertAdjacentElement("afterend", wrap);
  });
}
async function storySaveOffer() {
  const old = $("#storySave"); if (old) old.remove();
  const answers = (STATE.answers || []).filter((a) => a.answer && a.answer.length >= 20);
  if (!answers.length) return;
  const stories = await loadStories();
  if (!stories) return; // not signed in, or the bank isn't switched on yet
  const have = new Set(stories.map((st) => storyText(st)));
  const fresh = answers.filter((a) => !have.has(a.answer.trim()));
  if (!fresh.length) return;
  const host = $("#missingBox"); if (!host) return;
  const box = document.createElement("div");
  box.id = "storySave";
  box.className = "notice";
  box.style.margin = "12px 0";
  box.innerHTML = `<strong>Keep your answers for next time.</strong> You wrote ${fresh.length} answer${fresh.length > 1 ? "s" : ""} about your experience. Save ${fresh.length > 1 ? "them" : "it"} to your story bank and you can use ${fresh.length > 1 ? "them" : "it"} in your next CV, cover letter or interview.
    <p style="margin:8px 0 0"><button class="btn ghost" id="storySaveBtn" style="padding:8px 12px">Save to my story bank</button> <span class="muted" id="storySaveMsg"></span></p>`;
  host.insertAdjacentElement("afterend", box);
  $("#storySaveBtn").onclick = async () => {
    const btn = $("#storySaveBtn"), msg = $("#storySaveMsg");
    btn.disabled = true; msg.textContent = "Saving…";
    let ok = 0, err = "";
    for (const a of fresh) {
      if (a.saved) { ok++; continue; }
      try {
        const r = await fetch("/api/account/stories", {
          method: "POST", credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: String(a.question || "My story").replace(/\s+/g, " ").slice(0, 200), action: a.answer, source: "cv_rewrite" }),
        });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.ok) { a.saved = true; ok++; } else { err = j.error || "Couldn't save that one."; break; }
      } catch (_) { err = "Couldn't reach your account. Try again in a moment."; break; }
    }
    loadStories(true);
    if (ok === fresh.length) { msg.textContent = `Saved. You'll find ${ok > 1 ? "them" : "it"} under Your story bank in your account.`; btn.remove(); }
    else { msg.textContent = (ok ? `Saved ${ok}. ` : "") + err; btn.disabled = false; }
  };
}


// Honesty check button: re-checks the finished CV against what the person told
// us and highlights anything we can't trace. Nothing is changed automatically.
(function () {
  const btn = document.getElementById("honestyBtn");
  const box = document.getElementById("honestyBox");
  if (!btn || !box) return;
  const KIND = { number: "Figure", employer: "Employer", title: "Job title", date: "Date", qualification: "Qualification", skill: "Skill", scope: "Responsibility", claim: "Claim" };
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    box.innerHTML = '<span class="muted">Checking every line against what you told us…</span>';
    try {
      const j = await api("/api/honesty-check", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const offNote = j.aiUsed ? "" : '<p class="muted" style="margin:6px 0 0">Your AI setting is Off, so we checked the figures and dates only.</p>';
      if (!j.flags.length) {
        box.innerHTML = '<p style="margin:0"><strong>All clear.</strong> Everything we checked traces back to what you told us. Have a final read through before you tick the box below.</p>' + offNote;
      } else {
        box.innerHTML = `<p style="margin:0 0 6px"><strong>${j.flags.length} thing${j.flags.length > 1 ? "s" : ""} to look at.</strong> We couldn't trace ${j.flags.length > 1 ? "these" : "this"} to what you told us. If it's true, keep it and be ready to talk about it. If not, take it out in the Word version, or go back and add the real detail.</p>
          <ul style="margin:0;padding-left:20px">${j.flags.map((f) => `<li style="margin:4px 0"><strong>${escHtml(KIND[f.kind] || "Claim")}:</strong> "${escHtml(f.text)}"${f.why ? ` <span class="muted">${escHtml(f.why)}</span>` : ""}</li>`).join("")}</ul>` + offNote;
      }
    } catch (e) {
      box.innerHTML = '<span class="muted">⚠ ' + escHtml(e.message) + "</span>";
    } finally {
      btn.disabled = false;
    }
  });
})();

// ── The rebuilt flow (28 Nov 2026) ──────────────────────────────────────────
// Step 2 starts with the career record: every role copied from the CV, with
// its dates checked against the CV word for word. The person fixes anything
// wrong and chooses how much space each role gets. Step 3 shows the CV line
// by line, with where each line came from, and lets them change any line.

const escAttr = (s) => escHtml(s).replace(/"/g, "&quot;");
const LEVEL_LABEL = { full: "Full detail", short: "Keep it short", out: "Leave it out" };
const FIELD_WORD = { employer: "employer", title: "job title", dates: "dates" };

function roleRow(r, i) {
  const warn = (r.checks || []).length
    ? `<p class="small" style="margin:6px 0 0;color:#B42318">${escHtml(((x) => x.charAt(0).toUpperCase() + x.slice(1))(r.checks.map((c) => FIELD_WORD[c] || c).join(" and ")))}: we couldn't find this in your CV. Please check it, or add it.</p>` : "";
  const why = r.why ? `<p class="small muted" style="margin:6px 0 0">${r.relevance === "high" ? "Very relevant: " : r.relevance === "low" ? "Less relevant: " : ""}${escHtml(r.why)}</p>` : "";
  return `<div class="rec-role" data-rid="${escAttr(r.id)}" style="background:#fff;border:1px solid #E9DCC8;border-radius:14px;padding:12px 14px;margin:10px 0">
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">
      <label class="small" style="margin:0;display:block;font-weight:700">Job title<input data-f="title" style="display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:9px 10px;border:1px solid #E0D3BE;border-radius:10px;font:inherit;font-size:15px;background:#fff;color:#17191C" value="${escAttr(r.title)}" aria-label="Job title for role ${i + 1}"></label>
      <label class="small" style="margin:0;display:block;font-weight:700">Employer<input data-f="company" style="display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:9px 10px;border:1px solid #E0D3BE;border-radius:10px;font:inherit;font-size:15px;background:#fff;color:#17191C" value="${escAttr(r.company)}" aria-label="Employer for role ${i + 1}"></label>
      <label class="small" style="margin:0;display:block;font-weight:700">Dates<input data-f="dates" style="display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:9px 10px;border:1px solid #E0D3BE;border-radius:10px;font:inherit;font-size:15px;background:#fff;color:#17191C" value="${escAttr(r.dates)}" aria-label="Dates for role ${i + 1}"></label>
      <label class="small" style="margin:0;display:block;font-weight:700">On your CV<select data-f="level" style="display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:9px 10px;border:1px solid #E0D3BE;border-radius:10px;font:inherit;font-size:15px;background:#fff;color:#17191C" aria-label="How much space role ${i + 1} gets">
        ${Object.keys(LEVEL_LABEL).map((k) => `<option value="${k}"${r.level === k ? " selected" : ""}>${LEVEL_LABEL[k]}</option>`).join("")}
      </select></label>
    </div>${why}${warn}
  </div>`;
}

function renderRecord(rec) {
  const box = $("#recordBox"); if (!box) return;
  STATE.record = rec || null;
  if (!rec || !(rec.roles || []).length) { box.innerHTML = ""; return; }
  box.innerHTML = `<div class="q" style="padding:16px">
    <div class="tag">Your facts</div>
    <h3 style="margin:4px 0 6px">Your career, as we read it</h3>
    <p class="muted" style="margin:0 0 8px">We've copied every role from your CV, ${rec.roles.length} in all. Nothing here is written by AI. Check the job titles and dates, fix anything that's wrong, and choose how much space each role gets. Older roles still count: if one shows what this job wants, give it full detail.</p>
    ${(rec.warnings || []).map((w) => `<div class="notice" style="margin:8px 0">${escHtml(w)}</div>`).join("")}
    <label class="small" style="display:block;margin:10px 0 4px;font-weight:700">The line under your name<input id="recHeadline" style="display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:9px 10px;border:1px solid #E0D3BE;border-radius:10px;font:inherit;font-size:15px;background:#fff;color:#17191C;max-width:520px" value="${escAttr(rec.currentTitle || "")}" aria-describedby="recHeadlineHint"></label>
    <p class="small muted" id="recHeadlineHint" style="margin:0 0 6px">Usually your current job title. You can change it, but it should be true.</p>
    <div id="recRoles">${rec.roles.map(roleRow).join("")}</div>
    <p style="margin:6px 0"><button type="button" class="btn ghost" id="recAdd" style="padding:8px 4px">+ Add a role we missed</button></p>
    <details style="margin-top:6px"><summary style="cursor:pointer;padding:6px 0">Education and interests (${(rec.education || []).length} and ${(rec.interests || []).length})</summary>
      <label class="small" style="display:block;margin:8px 0 4px">Education and training, one per line<textarea id="recEdu" data-novoice style="display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:9px 10px;border:1px solid #E0D3BE;border-radius:10px;font:inherit;font-size:15px;background:#fff;color:#17191C" rows="${Math.min(10, (rec.education || []).length + 2)}">${escHtml((rec.education || []).join("\n"))}</textarea></label>
      <label class="small" style="display:block;margin:8px 0 4px">Interests, one per line<textarea id="recInt" data-novoice style="display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:9px 10px;border:1px solid #E0D3BE;border-radius:10px;font:inherit;font-size:15px;background:#fff;color:#17191C" rows="${Math.min(8, (rec.interests || []).length + 2)}">${escHtml((rec.interests || []).join("\n"))}</textarea></label>
    </details>
  </div>`;
  let added = 0;
  $("#recAdd").onclick = () => {
    added++;
    $("#recRoles").insertAdjacentHTML("beforeend", roleRow({ id: "u" + added, title: "", company: "", dates: "", level: "full" }, rec.roles.length + added - 1));
    const last = $("#recRoles").lastElementChild; const f = last && last.querySelector("input"); if (f) f.focus();
  };
}

function collectRecord() {
  if (!STATE.record) return null;
  const roles = $$("#recRoles .rec-role").map((row) => {
    const v = (f) => { const el = row.querySelector(`[data-f="${f}"]`); return el ? el.value.trim() : ""; };
    return { id: row.dataset.rid, title: v("title"), company: v("company"), dates: v("dates"), level: v("level") || "full" };
  }).filter((r) => r.title || r.company);
  const lines = (sel) => { const el = $(sel); return el ? el.value.split("\n").map((x) => x.trim()).filter(Boolean) : undefined; };
  return { roles, currentTitle: ($("#recHeadline") || {}).value || "", education: lines("#recEdu"), interests: lines("#recInt") };
}

// Where a line came from, as a small label.
const SRC = {
  cv: ["From your CV", "#5B5F66", "#F2EEE6"],
  answer: ["From your answer", "#0B6E63", "#E3F4F1"],
  file: ["From your career file", "#1F6B45", "#E6F4EC"],
  story: ["From your story bank", "#6B3FA0", "#F1E9FB"],
  you: ["You wrote this", "#17191C", "#FFE9D2"],
  written: ["Written from your CV", "#5B5F66", "#F2EEE6"],
};
const chip = (k) => { const c = SRC[k] || SRC.cv; return `<span class="cq-src" style="display:inline-block;font-size:11px;font-weight:700;color:${c[1]};background:${c[2]};border-radius:999px;padding:2px 8px;margin-right:6px;white-space:nowrap">${c[0]}</span>`; };

function lineHtml(path, text, src, label) {
  return `<div class="cq-ln" style="display:flex;gap:6px;align-items:flex-start;margin:4px 0">
    <span style="flex:none;margin-top:2px">${chip(src)}</span>
    <span class="cq-txt" data-path="${escAttr(path)}" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${escAttr(label)}" tabindex="0" style="flex:1;min-width:0;padding:2px 4px;border-radius:6px;outline-offset:2px">${escHtml(text)}</span>
    <button type="button" class="cq-del" data-path="${escAttr(path)}" aria-label="Remove: ${escAttr(String(text).slice(0, 60))}" title="Remove this line" style="flex:none;background:none;border:0;color:#9A3412;cursor:pointer;font-size:16px;line-height:1;padding:2px 4px">&times;</button>
  </div>`;
}

// Their values with your proof beside them, and a box for any still missing one.
function valuesHtml(cv) {
  const rows = cv.values || [], rep = ((STATE.pendingDraft || {}).valuesReport) || [], open = rep.filter((v) => !v.ok);
  if (!rows.length && !open.length) return "";
  return `<p class="small" style="margin:14px 0 4px;font-weight:700">${rep.length ? "Their values, and where you've lived them" : "What you stand for"}</p>${rows.map((v, i) => lineHtml(`values.${i}.proof`, v.proof, v.raw ? "you" : "written", `Your proof for ${v.value}`).replace('<span class="cq-txt"', `<strong style="flex:none;margin-top:2px;max-width:34%">${escHtml(v.value)}:</strong><span class="cq-txt"`)).join("")}
    ${open.length ? `<p class="small muted" style="margin:8px 0 2px">They say they stand for ${open.length === 1 ? "this" : "these"} too. ${open.length === 1 ? "It isn't" : "They aren't"} on your CV, because we haven't got a real example yet.</p>${open.map((v) => `<div class="std-fix"><strong>${escHtml(v.value)}</strong>${enhBox("values", v.index, { open: "I've done this", ask: `${v.idea}. What happened?`, go: "Put it next to theirs", required: true })}</div>`).join("")}` : ""}`;
}

function renderCvEdit(cv) {
  const box = $("#cvEdit"); if (!box) return;
  if (!cv || !(cv.experience || []).length) { box.innerHTML = ""; return; }
  const roleBlocks = (cv.experience || []).map((r, i) => {
    const src = r.sources || {};
    const lines0 = [
      ...(r.responsibilities || []).map((b, j) => lineHtml(`experience.${i}.responsibilities.${j}`, b, (src.responsibilities || [])[j] || "cv", `${r.title} line ${j + 1}`)),
      ...(r.achievements || []).map((b, j) => lineHtml(`experience.${i}.achievements.${j}`, b, (src.achievements || [])[j] || "cv", `${r.title} achievement ${j + 1}`)),
    ];
    const lines = lines0.join("");
    return `<div style="margin:14px 0 6px">
      <p style="margin:0;font-weight:700">${escHtml(r.title)} · ${escHtml(r.company)} <span class="muted" style="font-weight:400">· ${escHtml(r.dates || "no dates")}</span></p>
      ${lines || `<p class="small muted" style="margin:4px 0">No lines for this role yet.</p>`}
      <button type="button" class="btn ghost cq-add" data-path="experience.${i}.responsibilities.new" style="padding:4px 2px;font-size:13px">+ Add a line</button>
      ${enhBox("role", i, { open: "Tell us more about this job", ask: `What else should a hiring manager know about your time as ${r.title}? Something you did, a result, a problem you sorted. Your own words are fine, we'll turn it into CV lines.`, go: "Add it to this job", required: true })}
    </div>`;
  }).join("");
  const skills = (cv.skills || []).map((s, i) => lineHtml(`skills.${i}.proof`, `${s.proof}`, (cv.skillSources || [])[i] || "cv", `Proof for ${s.skill}`).replace('<span class="cq-txt"', `<strong style="flex:none;margin-top:2px">${escHtml(s.skill)}:</strong><span class="cq-txt"`)).join("");
  const nSkills = (cv.skills || []).length;
  const matchRows = (cv.skillsMatch || []).map((m, i) => lineHtml(`skillsMatch.${i}.proof`, m.proof, "cv", `Proof for ${m.requirement}`).replace('<span class="cq-txt"', `<strong style="flex:none;margin-top:2px">${escHtml(m.requirement)}${m.status === "gap" ? " (not yet)" : m.status === "partial" ? " (partly)" : ""}:</strong><span class="cq-txt"`).replace(/<span style="flex:none;margin-top:2px"><span class="cq-src[\s\S]*?<\/span><\/span>/, "") + (m.plan ? lineHtml(`skillsMatch.${i}.plan`, m.plan, "answer", `Your plan for ${m.requirement}`).replace('<span class="cq-txt"', `<em style="flex:none;margin-top:2px">How I'd close it:</em><span class="cq-txt"`) : "")).join("");
  const ints = (cv.interests || []).map((t, i) => lineHtml(`interests.${i}`, t, (cv.interestSources || [])[i] || "cv", `Interest ${i + 1}`)).join("");
  box.innerHTML = `<div class="q" style="padding:16px;margin-top:16px">
    <div class="tag">Your CV, line by line</div>
    <p class="muted" style="margin:6px 0 10px">Each line says where it came from. Click any line to change it, or press &times; to remove it. Changes are saved as you go and the preview below updates. We've written more than you need, on purpose: at step 4 you pick the length, and the most important lines go first.</p>
    <p class="small" style="margin:0 0 4px;font-weight:700">The line under your name</p>
    ${lineHtml("header.targetRole", (cv.header && cv.header.targetRole) || "", cv.headlineSource || "cv", "The line under your name").replace(/<button[\s\S]*?<\/button>/, "")}
    <p class="small" style="margin:12px 0 4px;font-weight:700">Your statement of intent <span class="muted" style="font-weight:400">(who you are, what you stand for and what you'd do in this job)</span></p>
    ${lineHtml("personalStatement", cv.personalStatement || "", cv.statementBy === "you" ? "you" : "written", "Your statement of intent").replace(/<button[\s\S]*?<\/button>/, "")}
    ${enhBox("statement", 0, { open: "Doesn't sound quite like you? Tell us more", ask: "Forget your job title. What's the one thing you want them to remember? What do you stand for? What would you want to have done six months in? Write it the way you'd say it.", go: "Rewrite my statement of intent", required: true })}
    <p class="small" style="margin:14px 0 4px;font-weight:700">Key skills <span class="muted" style="font-weight:400">(${nSkills})</span></p>${skills}
    <button type="button" class="btn ghost cq-add" data-path="skills.new" data-placeholder="Skill: a line of proof, e.g. Team leadership: ran a team of six at Halton" style="padding:4px 2px;font-size:13px">+ Add a skill</button>
    ${enhBox("skills", 0, { open: "Find more key skills", ask: "Anything you're good at that we've missed? Tell us and we'll add it, or leave this blank and we'll look again at your CV.", go: "Find more key skills", required: false })}
    ${matchRows ? `<p class="small" style="margin:14px 0 4px;font-weight:700">Skills-match page</p><p class="small muted" style="margin:0 0 4px">What the advert asks for, and your proof. To add one, press <strong>I do have this</strong> in your skills match report.</p>${matchRows}` : ""}
    ${valuesHtml(cv)}
    <p class="small" style="margin:14px 0 0;font-weight:700">Career history</p>${roleBlocks}
    ${(cv.words || []).length ? `<p class="small" style="margin:14px 0 4px;font-weight:700">What you'd get from me</p>${cv.words.map((w, i) => lineHtml(`words.${i}.why`, w.why, "you", `Why ${w.word}`).replace('<span class="cq-txt"', `<strong style="flex:none;margin-top:2px;max-width:34%">${escHtml(w.claim || w.word)}:</strong><span class="cq-txt"`)).join("")}` : ""}
    ${(cv.testimonials || []).length ? `<p class="small" style="margin:14px 0 4px;font-weight:700">What people say about you <span class="muted" style="font-weight:400">(their words, so you can take one off but not change it)</span></p>${cv.testimonials.map((t, i) => lineHtml(`testimonials.${i}.quote`, `${t.quote} (${t.name})`, "you", `What ${t.name} said`).replace('contenteditable="true" role="textbox" aria-multiline="true"', 'data-fixed="1"').replace(chip("you"), "")).join("")}` : ""}
    <p class="small" style="margin:14px 0 4px;font-weight:700">Interests</p>${ints}
    <button type="button" class="btn ghost cq-add" data-path="interests.new" style="padding:4px 2px;font-size:13px">+ Add an interest</button>
    <p class="small muted" id="cvEditMsg" role="status" style="margin:8px 0 0"></p>
  </div>`;
  wireCvEdit();
  wireEnhance("#cvEdit");
}

// ── "Make it better" options (30 Nov 2026) ──
// A small "tell us more" box under a part of the CV. Opening it shows a text
// box (with Record answer); pressing go sends it to /api/enhance, which writes
// just that part again and honesty-checks it. Only that part changes.
function enhBox(kind, index, o) {
  const id = `enh-${kind}-${index}`;
  return `<div class="enh" data-enh="${kind}" data-ei="${index}">
    <button type="button" class="enh-open" aria-expanded="false" aria-controls="${id}">✦ ${escHtml(o.open)}</button>
    <div class="enh-panel hidden" id="${id}">
      <label class="enh-ask" for="${id}-t">${escHtml(o.ask)}</label>
      <textarea id="${id}-t" class="enh-note" rows="3" placeholder="${o.required ? "Type here, or press Record answer" : "Optional"}"></textarea>
      <div class="enh-row">
        <button type="button" class="btn ghost enh-rec" data-rec="${id}" data-rec-target="#${id}-t" style="font-size:13px;padding:6px 2px">● Record answer</button>
        <span class="muted small" data-recs="${id}"></span>
      </div>
      <div class="enh-row"><button type="button" class="btn accent enh-go" data-required="${o.required ? 1 : 0}" style="font-size:14px;padding:10px 16px">${escHtml(o.go)}</button>
        <button type="button" class="btn ghost enh-cancel" style="font-size:13px;padding:6px 2px">Cancel</button></div>
    </div>
    <p class="small enh-msg" role="status" data-enh-msg="${kind}:${index}"></p>
  </div>`;
}
function wireEnhance(scope) {
  wireRecordButtons(scope);
  $$(`${scope} .enh`).forEach((box) => {
    const panel = box.querySelector(".enh-panel"), open = box.querySelector(".enh-open");
    const show = (on) => { panel.classList.toggle("hidden", !on); open.setAttribute("aria-expanded", on ? "true" : "false"); open.classList.toggle("hidden", on); if (on) box.querySelector(".enh-note").focus(); };
    open.onclick = () => show(true);
    box.querySelector(".enh-cancel").onclick = () => show(false);
    box.querySelector(".enh-go").onclick = () => runEnhance(box);
  });
}
async function runEnhance(box) {
  const kind = box.dataset.enh, index = +box.dataset.ei;
  const note = box.querySelector(".enh-note").value.trim();
  const msg = box.querySelector(".enh-msg"), go = box.querySelector(".enh-go");
  if (box.querySelector(".enh-go").dataset.required === "1" && !note) { msg.textContent = "Tell us a little first, then press the button."; return; }
  if (/[—–]/.test(note)) { msg.textContent = "Please use a comma or full stop instead of a dash."; return; }
  go.disabled = true;
  busy(msg, true, "On it. We write it, then check every word traces back to you. About half a minute.");
  try {
    const j = await runJob("/api/enhance", { kind, index, note });
    STATE.cv = j.cv;
    if (STATE.pendingDraft) { STATE.pendingDraft.cv = j.cv; STATE.pendingDraft.matchReport = j.matchReport; if (j.valuesReport) STATE.pendingDraft.valuesReport = j.valuesReport; }
    if (box.closest("#stdBox")) { box.querySelector(".enh-panel").classList.add("hidden"); STATE.stdMsg = { text: j.message, ok: j.added }; }
    renderMatchReport(j.matchReport);
    renderCvEdit(j.cv); loadMarketing();
    if (j.added) refreshPreviewSoon();
    // The boxes were drawn again: put the message back where they pressed.
    const where = document.querySelector(`[data-enh-msg="${kind}:${index}"]`) || ((kind === "match") ? $("#matchBox") : null);
    if (where) { where.textContent = j.message; where.classList.add(j.added ? "enh-ok" : "enh-warn"); }
    const target = kind === "match" ? document.querySelector('#cvEdit [data-path^="skillsMatch."]') : null;
    if (target && j.added) target.closest(".cq-ln").classList.add("enh-new");
  } catch (e) {
    go.disabled = false;
    busy(msg, false, "⚠ " + mapErr(e.message));
  }
}

let _pvTimer = null;
function refreshPreviewSoon() {
  clearTimeout(_pvTimer);
  _pvTimer = setTimeout(() => { STATE.previewV = (STATE.previewV || 0) + 1; previewDraft(); }, 1200);
}
async function saveLine(path, value) {
  const msg = $("#cvEditMsg");
  if (/[—–]/.test(value)) { if (msg) msg.textContent = "Please use a comma or full stop instead of a dash."; return false; }
  try {
    const j = await api("/api/draft/edit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path, value }) });
    STATE.cv = j.cv; if (STATE.pendingDraft) STATE.pendingDraft.cv = j.cv;
    if (msg) msg.textContent = j.broken ? "Saved. That line looks unfinished, so give it another read." : "Saved.";
    refreshPreviewSoon(); loadMarketing();
    return true;
  } catch (e) { if (msg) msg.textContent = "⚠ " + e.message; return false; }
}
function wireCvEdit() {
  $$("#cvEdit .cq-txt").forEach((el) => {
    if (el.dataset.fixed) { el.removeAttribute("tabindex"); return; }
    el.dataset.was = el.textContent;
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); el.blur(); } });
    el.addEventListener("blur", async () => {
      const v = el.textContent.replace(/\s+/g, " ").trim();
      if (v === el.dataset.was) return;
      if (await saveLine(el.dataset.path, v)) { el.dataset.was = v; const c = el.parentNode.querySelector(".cq-src"); if (c) c.outerHTML = chip("you"); }
    });
  });
  $$("#cvEdit .cq-del").forEach((b) => b.onclick = async () => { if (await saveLine(b.dataset.path, "")) renderCvEdit(STATE.cv); });
  $$("#cvEdit .cq-add").forEach((b) => b.onclick = () => {
    const holder = document.createElement("div");
    holder.innerHTML = lineHtml(b.dataset.path, "", "you", b.dataset.placeholder || "New line");
    const ln = holder.firstElementChild; b.parentNode.insertBefore(ln, b);
    const t = ln.querySelector(".cq-txt"); t.dataset.was = "";
    ln.querySelector(".cq-del").remove();
    t.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); t.blur(); } });
    t.addEventListener("blur", async () => { const v = t.textContent.replace(/\s+/g, " ").trim(); if (v && await saveLine(b.dataset.path, v)) renderCvEdit(STATE.cv); else if (!v) ln.remove(); });
    t.focus();
  });
}

function renderRead(read) {
  const box = $("#readBox"); if (!box) return;
  if (!read || (!read.verdict && !(read.issues || []).length)) { box.innerHTML = ""; return; }
  box.innerHTML = `<div class="notice" style="border-left:6px solid #0B6E63">
    <strong>A hiring manager's read.</strong> ${escHtml(read.verdict || "")}
    ${(read.issues || []).length ? `<details style="margin-top:6px"><summary style="cursor:pointer">What they noticed (${read.issues.length})</summary><ul style="margin:6px 0 0 18px">${read.issues.map((x) => `<li>${escHtml(x)}</li>`).join("")}</ul><p class="small muted" style="margin:6px 0 0">We've already fixed repeats and anything that contradicted the rest of your CV. The rest is worth a look in the lines below.</p></details>` : ""}
  </div>`;
}

// Step 4: which colour, for the Stand out designs and the Live CV.
function renderPalettes() {
  const row = $("#palRow"); if (!row) return;
  $("#palBox").hidden = STATE.kind !== "standout";
  const d = (STATE.designerTemplates || []).find((t) => t.id === STATE.designId) || {}, on = STATE.palette || d.palette;
  row.innerHTML = (STATE.palettes || []).map((p) => `<button type="button" data-pal="${p.id}" aria-pressed="${p.id === on}"><i style="background:${p.field}"></i><i style="background:${p.ink}"></i>${escHtml(p.name)}</button>`).join("");
  row.querySelectorAll("[data-pal]").forEach((b) => (b.onclick = async () => {
    STATE.palette = b.dataset.pal; renderPalettes();
    try { await api("/api/draft/options", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ palette: STATE.palette }) }); STATE.previewV = (STATE.previewV || 0) + 1; livePreview(); } catch (_) {}
  }));
}

// Step 4: how long? It never rewrites the CV, it changes how much shows.
function syncSize() { $$("#sizeRow [data-pages]").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.pages === (STATE.pages || 0) ? "true" : "false")); }
$$("#sizeRow [data-pages]").forEach((b) => (b.onclick = async () => {
  STATE.pages = +b.dataset.pages; syncSize();
  $("#sizeNote").textContent = STATE.pages ? `Fitting your CV to ${STATE.pages} page${STATE.pages > 1 ? "s" : ""}. We draw it for real and count, so give it a few seconds…` : "";
  try { await api("/api/draft/options", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pages: STATE.pages }) }); STATE.previewV = (STATE.previewV || 0) + 1; livePreview(); }
  catch (e) { $("#sizeNote").textContent = "We couldn't change the length just now. Please try again."; }
}));
async function writeSizeNote(id) {
  const n = $("#sizeNote"); if (!n) return;
  try {
    const j = await api(`/api/size?design=${encodeURIComponent(id)}`);
    if (id !== STATE.designId) return;
    n.innerHTML = `${j.space ? `<p class="spacewarn"><strong>${escHtml(j.space)}</strong> <button type="button" class="btn ghost" id="fillIt" style="font-size:13px;padding:6px 12px">Show me what to add</button></p>` : ""}${escHtml(j.message || "")}${(j.left || []).length ? `<details style="margin-top:6px"><summary style="cursor:pointer">${j.left.length} thing${j.left.length > 1 ? "s" : ""} left off to keep it there. Nothing's lost</summary><ul style="margin:6px 0 0 18px">${j.left.map((x) => `<li>${escHtml(x)}</li>`).join("")}</ul></details>` : ""}`;
    const b = $("#fillIt"); if (b) b.onclick = () => { showStep(3); const s = $("#stdBox"); if (s) s.scrollIntoView({ block: "start" }); };
  } catch (_) { n.textContent = ""; }
}

// Step 4: include the skills-match page or not.
(function () {
  const cb = document.getElementById("includeMatch");
  if (!cb) return;
  cb.addEventListener("change", async () => {
    try {
      await api("/api/draft/options", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ includeMatch: cb.checked }) });
      STATE.previewV = (STATE.previewV || 0) + 1;
      livePreview();
    } catch (_) {}
  });
})();

// The private link (js/live-link.js) goes on the CV as a contact detail, so the
// preview is drawn again when it changes; and it's looked up again for each new CV.
document.addEventListener("cq-link", () => { STATE.previewV = (STATE.previewV || 0) + 1; try { livePreview(); } catch (_) {} });
