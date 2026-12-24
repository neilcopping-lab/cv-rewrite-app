"use strict";
// "Apply with my Com’mon People CV" (30 Nov 2026). A job on a recruitment agency's
// job page links here. The job seeker signs in, sees the job and
// exactly what they're agreeing to, ticks, and their master CV goes to the
// agency as a Word document. Server to server with APPLY_LINK_SECRET, which
// must match the one on Commercial for Recruiters. Off unless it's set.
const RECRUITERS = () => (process.env.RECRUITERS_URL || "https://recruiters.the-common-people.com").replace(/\/$/, "");
const on = () => String(process.env.APPLY_LINK_SECRET || "").length >= 32;
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const slugOk = (s) => /^[a-z0-9-]{3,90}$/.test(String(s || ""));

function page(title, inner) {
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)}</title><style>
*{box-sizing:border-box}body{margin:0;background:#FFF8EE;font-family:Arial,Helvetica,sans-serif;color:#17191C;font-size:17px;line-height:1.55}
.wrap{max-width:620px;margin:0 auto;padding:24px 18px 48px}.card{background:#fff;border:1px solid #E9DCC8;border-radius:16px;padding:22px 20px;margin-bottom:16px}
h1{font-size:26px;line-height:1.2;margin:0 0 8px}p{margin:0 0 12px}.muted{color:#5B5F66}.small{font-size:14px}
label{display:block;font-weight:bold;margin:14px 0 6px}input[type=text],input[type=tel],textarea{width:100%;border:1px solid #E9DCC8;border-radius:10px;padding:11px 12px;font:inherit}
.check{display:flex;gap:10px;align-items:flex-start;font-weight:normal}.check input{width:20px;height:20px;margin-top:3px;flex:none;accent-color:#17191C}
.btn{display:inline-block;background:linear-gradient(120deg,#FFB547,#FF8A1F 45%,#F25C54);color:#17191C;border:0;border-radius:999px;padding:13px 24px;font:inherit;font-weight:bold;text-decoration:none;cursor:pointer;margin-top:10px}
.flag{background:#fdecea;border-radius:12px;padding:12px 14px;margin-bottom:14px}.ok{background:#e5f4e4;border-radius:12px;padding:14px;margin-bottom:14px}
.tag{display:inline-block;background:#FF8A1F;border-radius:999px;padding:2px 10px;font-size:13px;font-weight:bold;margin:0 0 10px}
</style></head><body><div class="wrap"><p class="small muted"><b>Free tools</b> from The Com'mon People</p>${inner}</div></body></html>`;
}

async function jobInfo(slug) {
  const r = await fetch(`${RECRUITERS()}/jobs/${encodeURIComponent(slug)}/info.json`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) return { found: false };
  return r.json();
}

function mount(app, { accountsOn, loadMaster, masterCv, sanitizeForOutput, buildDocx, byId, recordConfirmation }) {
  async function show(req, res, { error, form = {} } = {}) {
    const slug = String(req.params.slug || "");
    if (!slugOk(slug)) return res.status(404).send(page("Job not found", `<div class="card"><h1>We couldn't find that job</h1></div>`));
    const back = `${RECRUITERS()}/jobs/${slug}`;
    if (!on() || !accountsOn()) return res.redirect(back);
    if (!req.user) return res.redirect(`/account/?next=${encodeURIComponent(`/apply/${slug}`)}`);
    let job;
    try { job = await jobInfo(slug); } catch (_) { job = null; }
    if (!job || !job.found) return res.status(404).send(page("Job not found", `<div class="card"><h1>We couldn't find that job</h1><p>It may have been taken down.</p></div>`));
    if (!job.open) return res.status(410).send(page("Job closed", `<div class="card"><h1>${esc(job.title)}</h1><p>This job has closed and is no longer taking applications.</p></div>`));
    const m = await loadMaster(req).catch(() => null);
    if (!m || !masterCv.hasContent(m.cv)) {
      return res.send(page("Build your CV first", `<div class="card"><span class="tag">Apply with my Com’mon People CV</span><h1>${esc(job.title)}</h1><p class="muted">With ${esc(job.agency)}</p>
<p>You haven't built your master CV yet. It takes about 10 minutes, it's free, and then you can apply to jobs like this in one tap.</p>
<p><a class="btn" href="/account/me.html">Build my master CV</a></p><p class="small"><a href="${esc(back)}">Or go back and upload a CV instead</a></p></div>`));
    }
    const h = masterCv.normalise(m.cv).header;
    const v = (k, d) => esc(form[k] !== undefined ? form[k] : d || "");
    res.send(page(`Apply: ${job.title}`, `<div class="card"><span class="tag">Apply with my Com’mon People CV</span><h1>${esc(job.title)}</h1>
<p class="muted">With ${esc(job.agency)}${job.location ? ` &middot; ${esc(job.location)}` : ""}${job.salary ? ` &middot; ${esc(job.salary)}` : ""}</p>
<p class="small"><a href="${esc(back)}">Read the full advert</a></p></div>
<div class="card">${error ? `<div class="flag">${esc(error)}</div>` : ""}<p>We'll send <b>your master CV</b> to ${esc(job.agency)} as a Word document, with the details below.</p>
<form method="post" action="/apply/${esc(slug)}">
<label for="n">Your name</label><input id="n" name="name" type="text" required maxlength="120" value="${v("name", h.name)}">
<p class="small muted">Email: <b>${esc(req.user.email)}</b> (the one you sign in with)</p>
<label for="p">Phone <span class="muted">(optional)</span></label><input id="p" name="phone" type="tel" maxlength="40" value="${v("phone", h.contacts && h.contacts.phone)}">
<label for="m">Anything you'd like to add? <span class="muted">(optional)</span></label><textarea id="m" name="note" maxlength="3000" rows="4">${v("note")}</textarea>
<label class="check"><input type="checkbox" name="true_cv" value="1" required><span>I've read my master CV through and it's accurate. <a href="/account/me.html" target="_blank" rel="noopener">Check it</a></span></label>
<label class="check"><input type="checkbox" name="agree" value="1" required><span>${esc(job.consent)}</span></label>
<label class="check"><input type="checkbox" name="other_jobs" value="1"${form.other_jobs ? " checked" : ""}><span>${esc(job.otherJobs)} <span class="muted">(Optional. You can stop these at any time.)</span></span></label>
<button class="btn">Send my application</button></form></div>`));
  }

  app.get("/apply/:slug", (req, res) => { show(req, res).catch(() => res.status(500).send(page("Something went wrong", `<div class="card"><h1>Something went wrong</h1><p>Please try again in a minute.</p></div>`))); });
  app.post("/apply/:slug", async (req, res) => {
    const slug = String(req.params.slug || "");
    const b = req.body || {};
    const form = { name: String(b.name || "").trim().slice(0, 120), phone: String(b.phone || "").trim().slice(0, 40), note: String(b.note || "").trim().slice(0, 3000), other_jobs: b.other_jobs === "1" };
    try {
      if (!on() || !accountsOn() || !slugOk(slug)) return res.redirect(`${RECRUITERS()}/jobs/${slug}`);
      if (!req.user) return res.redirect(`/account/?next=${encodeURIComponent(`/apply/${slug}`)}`);
      if (!form.name) return show(req, res, { error: "Add your name.", form });
      if (b.true_cv !== "1") return show(req, res, { error: "Tick the box to say you've read your CV through and it's accurate.", form });
      if (b.agree !== "1") return show(req, res, { error: "Tick the box to say the agency can use your details for this job.", form });
      const m = await loadMaster(req);
      if (!m || !masterCv.hasContent(m.cv)) return show(req, res, { form });
      await recordConfirmation(req, "master", m.updatedAt || "");
      const clean = sanitizeForOutput(masterCv.forOutput(m.cv));
      const docx = await buildDocx(clean, byId("modern-minimal"), { ats: false });
      const nameSafe = (form.name || "My").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "_") || "My";
      const r = await fetch(`${RECRUITERS()}/api/link/apply`, {
        method: "POST", headers: { "content-type": "application/json", "x-apply-link": process.env.APPLY_LINK_SECRET },
        body: JSON.stringify({ slug, name: form.name, email: req.user.email, phone: form.phone, note: form.note, otherJobs: form.other_jobs, agree: true, cvName: `${nameSafe}_CV.docx`, cvBase64: Buffer.from(docx).toString("base64") }),
        signal: AbortSignal.timeout(20000),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return show(req, res, { error: d.error || "We couldn't send your application just now. Please try again.", form });
      res.send(page("Application sent", `<div class="card"><div class="ok"><b>Done. Your application is in.</b></div><p>Your master CV has gone to the agency, and they've emailed you to say it arrived. If you can't see it, check your spam or junk folder.</p>
${d.statusUrl ? `<p><a class="btn" href="${esc(d.statusUrl)}">See how it's going</a></p>` : ""}<p class="small"><a href="/account/me.html">Back to my account</a></p></div>`));
    } catch (e) {
      console.error("[apply-link]", e.message);
      show(req, res, { error: "We couldn't send your application just now. Please try again.", form }).catch(() => res.status(500).end());
    }
  });
}

module.exports = { mount, on };
