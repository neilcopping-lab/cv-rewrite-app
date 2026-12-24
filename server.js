// ─── CV Rewrite (from The Com'mon People) · server ───────────────────────────
require("dotenv").config();
const path = require("path");
const fs = require("fs");
const express = require("express");
const session = require("express-session");
const multer = require("multer");

const brand = require("./lib/brand");
const extract = require("./lib/extractText");
const { transcribe, transcribeWords } = require("./lib/transcribe");
const gapEngine = require("./lib/gapEngine");
const theJob = require("./lib/theJob");
const saidSo = require("./lib/saidSo");
const cvGenerator = require("./lib/cvGenerator");
const cvWriter = require("./lib/cvWriter");
const careerRecord = require("./lib/careerRecord");
const readability = require("./lib/readability");
const sourceOfTruth = require("./lib/sourceOfTruth");
const fabrication = require("./lib/fabricationChecker");
const checks = require("./lib/checks");
const reviewer = require("./lib/reviewer");
const { designs, byId } = require("./lib/designs");
const { buildDocx } = require("./lib/docxExport");
const { docxToPdf, libreAvailable } = require("./lib/pdfExport");
const enhance = require("./lib/enhance");
const proofread = require("./lib/proofread");
const htmlPreview = require("./lib/htmlPreview");
const { DESIGNER_TEMPLATES, isDesigner, renderDesignerHtml } = require("./lib/htmlDesigner");
const { PALETTES, STANDOUT_TEMPLATES, isStandout, renderStandout, FONT_DIR } = require("./lib/standout");
const { renderPdf: renderHtmlPdf, available: weasyAvailable } = require("./lib/htmlToPdf");
const { sanitizeForOutput, hasContent } = require("./lib/sanitize");
const coverLetter = require("./lib/coverLetter");
const { buildCoverDocx } = require("./lib/coverLetterDoc");
const resolveDesign = (id) => DESIGNER_TEMPLATES.find((t) => t.id === id) || byId(id);
const payment = require("./lib/payment");
const email = require("./lib/email");
const matchReport = require("./lib/matchReport");
const aboutYou = require("./lib/aboutYou");
const testimonials = require("./lib/testimonials");
const pageEdit = require("./lib/pageEdit");
const marketingCheck = require("./lib/marketingCheck");
const standards = require("./lib/standards");
const liveCv = require("./lib/liveCv");
const photoLooks = require("./lib/photoLooks");
const sizing = require("./lib/sizing");
const soundsLikeYou = require("./lib/soundsLikeYou");
const { dropAlreadyAsked, askedAtStep2 } = require("./lib/askedFilter");
const db = require("./lib/db");
const auth = require("./lib/auth");
const cliches = require("./lib/cliches");
const { watermark } = require("./lib/watermark");

// Silently strip mechanical AI clichés from the CV's free-text fields, so the
// finished CV never reads like a machine wrote it (belt-and-braces with the
// prompt-level ban).
function scrubCv(cv) {
  if (!cv || typeof cv !== "object") return cv;
  if (cv.personalStatement) cv.personalStatement = cliches.scrub(cv.personalStatement);
  (cv.skills || []).forEach((s) => { if (s && s.proof) s.proof = cliches.scrub(s.proof); });
  (cv.experience || []).forEach((r) => {
    if (!r) return;
    r.responsibilities = (r.responsibilities || []).map((b) => cliches.scrub(b));
    r.achievements = (r.achievements || []).map((a) => cliches.scrub(a));
  });
  (cv.skillsMatch || []).forEach((m) => { if (m && m.proof) m.proof = cliches.scrub(m.proof); if (m && m.plan) m.plan = cliches.scrub(m.plan); });
  return cv;
}

const app = express();
const csp = require("./lib/csp");
// Render sits behind a proxy: trust it so rate limits see each visitor's real IP.
app.set("trust proxy", 1);
app.disable("x-powered-by");
// Security headers on every response (security check, 6 Dec 2026). Secure
// connections only; the browser mustn't guess file types; pages can't be shown
// inside another site's frame (clickjacking); no plugins; the microphone only
// for this site (voice answers), no camera or location. The content policy
// limits framing, plugins and the base address; it doesn't yet list allowed
// script sources, because the pages haven't been checked against one.
app.use((req, res, next) => {
  if (process.env.NODE_ENV === "production") res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(self), geolocation=(), usb=()");
  res.setHeader("Content-Security-Policy", "frame-ancestors 'self'; base-uri 'self'; object-src 'none'");
  csp.headers(res); // the full list, in watch mode until CSP_ENFORCE=on (lib/csp.js)
  next();
});
csp.setDir(path.dirname(db.DB_PATH));
// Browsers report here when a page breaks the content policy. Small, capped
// and rate limited: a few reports per visitor a minute is plenty.
const cspSeen = new Map();
app.post("/csp-report", express.json({ type: ["application/csp-report", "application/reports+json", "application/json"], limit: "64kb" }), (req, res) => {
  const ip = req.ip || "", now = Date.now(), hits = (cspSeen.get(ip) || []).filter((t) => now - t < 60e3);
  hits.push(now); cspSeen.set(ip, hits);
  if (cspSeen.size > 5000) cspSeen.clear();
  if (hits.length <= 20) { try { csp.record(req.body); } catch (_) {} }
  res.status(204).end();
});
// The tally of reports, for checking the list before it's switched on.
app.get("/admin/csp", (req, res) => {
  const key = process.env.ADMIN_KEY;
  if (!key) return res.status(503).send("Set ADMIN_KEY in the environment to see this.");
  const given = Buffer.from(String(req.query.key || "")), want = Buffer.from(key);
  if (given.length !== want.length || !require("crypto").timingSafeEqual(given, want)) return res.status(401).send("Not authorised.");
  res.set("Cache-Control", "no-store").set("X-Robots-Tag", "noindex");
  res.json(csp.summary());
});
// Uploads: a CV, an advert, a photo or a voice answer. 25 MB each at most (the
// speech-to-text service's own limit), three files a request, so nobody can
// fill the disk with one huge upload.
const upload = multer({ dest: path.join(__dirname, "tmp"), limits: { fileSize: 25 * 1024 * 1024, files: 3, fields: 60 } });
const BASE = process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;

// Stripe webhook needs the raw body, register BEFORE json parser.
app.post("/webhook/stripe", express.raw({ type: "application/json" }), async (req, res) => {
  try {
    const event = payment.verifyWebhook(req.body, req.headers["stripe-signature"]);
    if (event.type === "checkout.session.completed") {
      // Grant the account its credits (idempotent).
      await payment.grantForSession(event.data.object.id);
    }
    res.json({ received: true });
  } catch (e) {
    res.status(400).send(`Webhook error: ${e.message}`);
  }
});

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
// Work in progress is kept on disk (next to the accounts database, on the Render
// disk) so a restart or a new publish doesn't wipe everyone's half-finished CV.
// Each session file is deleted when the three hours are up. SESSION_STORE=memory
// switches back to the old in-memory store (lost on every restart).
const { FileSessionStore } = require("./lib/fileSessionStore");
// A private Live CV link, as an employer opens it. Before the sessions, so
// opening one never sets a cookie (accounts/livelink.js).
const livelink = require("./accounts/livelink");
livelink.mountPublic(app, { adminClient: () => accountsAdmin() });
const SESSION_DIR = process.env.SESSION_DIR || path.join(path.dirname(db.DB_PATH), "sessions");
let sessionStore;
if (process.env.SESSION_STORE !== "memory") {
  try {
    sessionStore = new FileSessionStore({ dir: SESSION_DIR });
    console.log("[sessions] kept on disk in", SESSION_DIR);
  } catch (e) {
    console.error("[sessions] couldn't use", SESSION_DIR, "- falling back to memory:", e.message);
  }
}
app.use(
  session({
    store: sessionStore, // undefined = express-session's in-memory store
    secret: process.env.SESSION_SECRET || "dev-secret-change-me",
    resave: false,
    saveUninitialized: true,
    cookie: { maxAge: 1000 * 60 * 60 * 3 } // 3h session, matches regeneration allowance
  })
);
app.use(express.static(path.join(__dirname, "public")));
app.use("/fonts", express.static(FONT_DIR, { maxAge: "30d", index: false }));
// Google's MediaPipe person cut-out (Apache 2.0), served from our own site for the
// video background options. It runs in the person's browser: no video comes back here.
// The video on its own page, without going through the CV steps.
app.get(["/video", "/video/", "/pitch", "/pitch/"], (req, res) => res.redirect(302, "/master.html?studio=video"));
app.use("/vendor/selfie", express.static(path.join(__dirname, "node_modules/@mediapipe/selfie_segmentation"), { maxAge: "30d", index: false }));

// ─── Identity shield ─────────────────────────────────────────────────────────
// Every AI call made while handling this request has the person's name, email,
// phone, address, links and date of birth swapped for placeholders first (see
// lib/identityShield.js and lib/anthropic.js). This tells the shield where to
// find those details: read fresh at each AI call.
const identityShield = require("./lib/identityShield");
const aiLevel = require("./lib/aiLevel");
const GUIDE_CV = "https://the-common-people.com/guide-cv.html";
const GUIDE_VIDEO = "https://the-common-people.com/guide-video-intro.html";
app.use((req, res, next) => identityShield.run(() => {
  const st = (req.session && req.session.cv) || {};
  const links = st.links && typeof st.links === "object" ? Object.values(st.links).filter((v) => typeof v === "string") : [];
  return {
    texts: [st.cvText, st.styleSample, st.library],
    emails: [req.session && req.session.userEmail, req.user && req.user.email],
    links,
  };
}, next));

// ─── Com’mon People accounts (one login for CV Rewrite + Interview Prep) ───────────
// Lives in ./accounts. Switched off until SUPABASE_URL and keys are set, in
// which case the older email-code sign-in below keeps working as before.
const { mountAccounts, enabled: accountsOn, startInactiveAccountJob, adminClient: accountsAdmin } = require("./accounts");
mountAccounts(app);
// The 12 month clean-up of unused accounts and the monthly check-in run here, and only here.
startInactiveAccountJob();
// The automatic bias test of the CV Builder's write-ups: after any change to
// the AI instructions, and quarterly. The report is emailed (lib/biasTest.js).
if (require.main === module && accountsOn()) require("./lib/biasTest").start({ admin: accountsAdmin() });
// Beyond the Obvious (Nov 2026): career options matched against Skills England
// and O*NET data, Your Options Report, then a tailored CV through CV Rewrite.
require("./lib/options/routes").mount(app, { accountsOn });
app.get(["/options", "/options/"], (req, res) => res.redirect(302, "/options.html"));
// Builds the career data in the background the first time, once the Skills England key is set.
if (require.main === module) {
  const careers = require("./lib/options/careerData"), ready = () => { const d = careers.load(); if (d) require("./lib/options/match").warm(d.occupations).catch(() => {}); };
  careers.ensure(); setTimeout(ready, 4000).unref(); setInterval(ready, 600e3).unref(); // only does anything when the data is new
}
// The Loudspeaker goes out by itself on the last Friday of each month (see lib/loudspeaker.js).
if (require.main === module) require("./lib/loudspeaker").start();

// ─── Newsletter signup ──────────────────────────────────────────────────────
// The static site at the-common-people.com posts here to add a subscriber to
// the Resend audience. Reuses RESEND_API_KEY (already set for purchase emails).
const SUBSCRIBE_ORIGINS = new Set([
  "https://the-common-people.com",
  "https://www.the-common-people.com",
]);
function subscribeCors(req, res) {
  const origin = req.headers.origin;
  if (origin && SUBSCRIBE_ORIGINS.has(origin)) {
    res.set("Access-Control-Allow-Origin", origin);
    res.set("Vary", "Origin");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.set("Access-Control-Allow-Headers", "Content-Type");
  }
}
app.options("/api/subscribe", (req, res) => {
  subscribeCors(req, res);
  res.sendStatus(204);
});
app.post("/api/subscribe", async (req, res) => {
  subscribeCors(req, res);
  const email = String((req.body && req.body.email) || "").trim().toLowerCase();
  const honeypot = String((req.body && req.body.company) || "");
  if (honeypot) return res.json({ message: "Thanks." }); // ignore bots
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return res.status(400).json({ error: "Please enter a valid email address." });
  }
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "Signup isn't configured yet. Please try again later." });
  }
  const audienceId = process.env.RESEND_AUDIENCE_ID || "c01541fc-f17e-4ef2-a3f1-f5d068f98df1";
  try {
    const r = await fetch(`https://api.resend.com/audiences/${audienceId}/contacts`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email, unsubscribed: false }),
    });
    if (!r.ok) {
      const t = (await r.text()).toLowerCase();
      const alreadyExists = r.status === 409 || r.status === 422 || t.includes("already");
      if (alreadyExists) return res.json({ message: "You're already on the list. Thanks." });
      return res.status(502).json({ error: "Couldn't subscribe right now. Please try again." });
    }
  } catch (e) {
    return res.status(502).json({ error: "Couldn't subscribe right now. Please try again." });
  }
  // Welcome email (best-effort: never fail the signup if this errors).
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || "The Com'mon People <cv@the-common-people.com>",
        to: email,
        subject: "You're on the list. The Com'mon People",
        text:
          "Thanks for subscribing to the Loudspeaker.\n\n" +
          "Once a month you'll get an editor's view from the recruitment frontline, plus a heads-up when new free guides and dispatches land. No spam, no selling your details, and you can unsubscribe any time from the link in every email.\n\n" +
          require("./lib/spamNote").SPAM_TEXT + "\n\n" +
          "The Com'mon People\nFree, always.",
      }),
    });
  } catch (e) {
    // ignore welcome-email errors
  }
  return res.json({ message: "You're on the list. Welcome aboard. We've sent you a welcome email: if it's not in your inbox, check your spam or junk folder and press \"Not spam\" so The Loudspeaker reaches you every month." });
});

const S = (req) => (req.session.cv = req.session.cv || {});
// With Com’mon People accounts switched on, the signed-in account is the only source
// of truth. Credits stay keyed by email, so existing customers keep theirs.
const currentEmail = (req) => accountsOn() ? ((req.user && req.user.email) || null) : (req.session.userEmail || null);

// Margin guard: cap how many AI rewrites one session can run for free, so a
// user can't rack up the AI bill by hammering "Regenerate" without ever paying.
const GEN_CAP = parseInt(process.env.REGEN_CAP || "8", 10);
// FREE MODE (Sept 2026): CV Rewrite is free, always. Downloads and cover letters
// no longer spend credits. Set FREE_MODE=off in Render to switch payments back on.
const FREE_MODE = process.env.FREE_MODE !== "off";
function overGenCap(st) {
  st.genCount = (st.genCount || 0) + 1;
  return st.genCount > GEN_CAP;
}

// ─── Background jobs ────────────────────────────────────────────────────────
// Writing a CV can take longer than a proxy will hold a single connection open
// (hence the 524 timeouts). So the slow work runs as a background job: the
// browser starts it, gets a jobId straight back, then polls /api/job/:id every
// couple of seconds until it's done. No single request stays open long enough
// to time out, however long the AI takes.
const crypto = require("crypto");
const jobs = new Map(); // jobId -> { status:'running'|'done'|'error', payload?, error?, ts }

function pruneJobs() {
  // Finished work is kept 15 minutes. Work still running is left alone for an
  // hour: dropping it made the page start a long CV all over again.
  const t = Date.now();
  for (const [id, j] of jobs) if (j.ts < t - (j.status === "running" ? 60 : 15) * 60 * 1000) jobs.delete(id);
}

// Start `worker` (an async fn that mutates st and returns the JSON payload).
// The session is saved BEFORE the job is marked done, so any follow-up request
// (preview, download) is guaranteed to see the finished CV.
// keep: false leaves the session alone, for work that runs while they carry on typing.
function startJob(req, worker, { keep = true } = {}) {
  pruneJobs();
  const id = crypto.randomBytes(12).toString("hex");
  jobs.set(id, { status: "running", ts: Date.now() });
  Promise.resolve()
    .then(worker)
    .then(
      (payload) =>
        new Promise((resolve) =>
          (keep ? (f) => req.session.save(f) : (f) => f())(() => {
            jobs.set(id, { status: "done", payload, ts: Date.now() });
            resolve();
          })
        )
    )
    .catch((e) => {
      jobs.set(id, { status: "error", error: e.message || String(e), ts: Date.now() });
    });
  return id;
}

app.get("/api/job/:id", (req, res) => {
  const j = jobs.get(req.params.id);
  if (!j) return res.status(404).json({ status: "unknown" });
  if (j.status === "running") return res.json({ status: "running" });
  jobs.delete(req.params.id);
  if (j.status === "error") return res.json({ status: "error", error: j.error });
  return res.json({ status: "done", ...j.payload });
});

// Build the CV (Word + PDF) and email them as attachments, so the person also
// receives their CV by email. Fire-and-forget from the download route.
async function emailCvFiles(userEmail, cv, design, photo, jobTitle) {
  if (!email.hasKey()) return;
  const nameSafe = (cv.header?.name || "cv").replace(/[^\w]+/g, "_");
  const attachments = [];
  try {
    if (isDesigner(design.id)) {
      // Designer templates are PDF-only.
      const pdf = await renderHtmlPdf(renderDesignerHtml(cv, design.id));
      attachments.push({ filename: `${nameSafe}_${design.id}.pdf`, content: pdf.toString("base64") });
    } else {
      const docx = await buildDocx(cv, design, { ats: false, photo });
      attachments.push({ filename: `${nameSafe}_${design.id}.docx`, content: docx.toString("base64") });
      if (libreAvailable()) {
        const pdf = await docxToPdf(docx);
        attachments.push({ filename: `${nameSafe}_${design.id}.pdf`, content: pdf.toString("base64") });
      }
    }
  } catch (_) { /* still send the note even if a file fails */ }
  return email.sendConfirmation({
    to: userEmail, name: cv.header?.name, role: jobTitle,
    designName: design.name, attachments
  });
}

// The user's own confirmed links (LinkedIn, portfolio, website, GitHub) are
// applied straight onto the CV header AFTER the honesty check, so they always
// appear and are never mistaken for something the model invented.
function applyUserLinks(cv, st) {
  if (!cv || !cv.header || !st.links) return cv;
  const L = st.links;
  if (L.linkedin) cv.header.linkedin = L.linkedin;
  if (L.portfolio) cv.header.portfolio = L.portfolio;
  if (L.github) cv.header.github = L.github;
  if (L.website) cv.header.website = L.website;
  if (L.youtube) cv.header.introVideo = L.youtube;
  return cv;
}

// ─── Health ────────────────────────────────────────────────────────────────
app.get("/health", (req, res) =>
  res.json({
    ok: true,
    anthropic: !!process.env.ANTHROPIC_API_KEY,
    voice: !!process.env.OPENAI_API_KEY,
    stripe: payment.hasKey(),
    resend: email.hasKey(),
    libreoffice: libreAvailable(),
    weasyprint: weasyAvailable(),
    designs: designs.length,
    designerTemplates: DESIGNER_TEMPLATES.length
  })
);

// ─── Accounts (passwordless magic-link login) ───────────────────────────────
app.post("/api/auth/request", async (req, res) => {
  if (accountsOn()) return res.status(409).json({ error: "Please sign in with your Com’mon People account.", signIn: "/account/" });
  try {
    const out = await auth.requestLink(req.body.email);
    // Remember which email we're expecting a code from (so the user only types
    // the 6 digits, and so a code can't be checked against the wrong address).
    req.session.pendingEmail = String(req.body.email || "").trim().toLowerCase();
    // In dev (no email provider) we return the link + code so it can be used.
    res.json({ ok: true, sent: out.sent, devLink: out.link || null, devCode: out.code || null });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Verify a typed 6-digit code, signs the user in WITHOUT reloading the page,
// so their finished CV stays exactly where it is. This is the primary flow.
app.post("/api/auth/verify-code", (req, res) => {
  const addr = (req.body.email || req.session.pendingEmail || "").trim().toLowerCase();
  const emailAddr = auth.verifyCode(addr, req.body.code);
  if (!emailAddr) return res.status(400).json({ ok: false, error: "That code isn't right or has expired. Check the email or send a new code." });
  req.session.userEmail = emailAddr;
  req.session.pendingEmail = null;
  req.session.save(() => res.json({ ok: true, signedIn: true, email: emailAddr, credits: db.credits(emailAddr), free: FREE_MODE }));
});

app.get("/auth", (req, res) => {
  const emailAddr = auth.verify(req.query.token);
  if (!emailAddr) return res.redirect("/app.html?signin=expired");
  req.session.userEmail = emailAddr;
  res.redirect("/app.html?signin=ok");
});

// Session snapshot, lets the front-end restore a user's finished CV after a
// reload or a magic-link sign-in (which reloads the page), so nothing is lost.
app.get("/api/state", (req, res) => {
  const st = S(req);
  const e = currentEmail(req);
  res.json({
    signedIn: !!e, email: e || null, credits: e ? db.credits(e) : 0, free: FREE_MODE,
    hasCv: !!st.cv, checked: !!(st.cv && st.proofread), designId: st.designId || null, coverLetter: !!st.coverLetter,
    huntJobId: st.jobId || null // which "Your job hunt" card this CV belongs to, if any
  });
});

// Rebuild the step-3 "review" payload from the session, so the rewritten CV can
// be re-displayed after a reload / sign-in even though the browser lost its
// in-memory copy. Same shape the /api/generate result uses.
// The career record as the page sees it (without each role's full CV text).
function publicRecord(r) {
  if (!r) return null;
  return {
    name: r.name, currentTitle: r.currentTitle, warnings: r.warnings || [],
    roles: (r.roles || []).map(({ source, ...x }) => x),
    education: (r.education || []).map((e) => e.text),
    interests: r.interests || [],
  };
}

// What goes into the file: the CV, without the skills-match page if the
// person has switched it off.
function outCv(st) {
  return sanitizeForOutput(sizing.trim(baseCv(st), sizing.BEST).cv);
}

// The finished CV at the length they chose, in one design. Sizing draws the real
// PDF to count its pages, so what it settled on is remembered per design until
// the CV changes. Returns { cv, buf?, ...size notes }.
const drawPdf = async (st, cv, id) => {
  const clean = sanitizeForOutput(cv);
  return isDesigner(id) ? renderHtmlPdf(renderDesignerHtml(clean, id)) : docxToPdf(await buildDocx(clean, byId(id), { ats: false, photo: st.photo }));
};
const sizeKey = (st, id) => `${st.cvVersion || 0}.${st.cvRev || 0}:${st.pages || 0}:${st.includeMatch === false ? 0 : 1}:${st.photo ? 1 : 0}${st.live && st.live.onCv ? `:${st.live.id}` : ""}:${id}`;
// Only the Stand out designs use the photo and the person's own running order.
// How a design was made to fit: closer spacing, or a section brought back.
const lookOf = (x) => ({ ...(x && x.snug ? { snug: x.snug } : {}), ...(x && x.extra ? { extra: x.extra } : {}) });
// Their private Live CV link goes on as a contact detail, if they want it there.
// It's added here, on the way out, so it's never part of the CV the AI sees.
const linked = (cv, url) => (url ? { ...cv, header: { ...(cv.header || {}), liveCv: url } } : cv);
const stLink = (st) => (st.live && st.live.onCv ? livelink.urlOf(BASE, st.live.id) : "");
const baseCv = (st, id) => ({ ...linked(st.cv, stLink(st)), palette: st.palette || null, ...(!id || isStandout(id) ? { layout: (st.layouts || {})[id || st.designId] || undefined, photo: st.photo && String(st.photo.data || "").length < 6e6 ? st.photo : undefined } : {}), ...(st.includeMatch === false ? { skillsMatch: [] } : {}) });
async function sized(st, id, { draw = false } = {}) {
  const key = sizeKey(st, id), can = isDesigner(id) ? weasyAvailable() : libreAvailable();
  const known = st.sizes && st.sizes[key];
  // Best fit: the Stand out designs open with a page about the person, so theirs is three.
  const wants = st.pages || (isStandout(id) ? 3 : 0);
  let r;
  if (known && !draw) { r = { ...sizing.trim({ ...baseCv(st, id), ...lookOf(known) }, known.step), ...known }; if (known.want && known.want <= 2) r.cv.inlineMatch = true; }
  else if (known) { const t = sizing.trim({ ...baseCv(st, id), ...lookOf(known) }, known.step); if (known.want && known.want <= 2) t.cv.inlineMatch = true; r = { ...t, ...known, buf: await drawPdf(st, t.cv, id) }; }
  else if (!can || (!wants && !draw)) r = { ...sizing.trim(baseCv(st, id), sizing.BEST), step: sizing.BEST, want: 0, fits: true };
  else {
    r = await sizing.fit(baseCv(st, id), wants, (cv) => drawPdf(st, cv, id), { auto: !st.pages });
    if (r.buf && r.buf.pageFill) st.pageFill = { ...(st.pageFill || {}), [id]: r.buf.pageFill };
    const { step, want, pages, fits } = r;
    st.sizes = Object.fromEntries([...Object.entries(st.sizes || {}).slice(-30), [key, { step, want, pages, fits, ...lookOf(r.cv) }]]);
    st.lastStep = { ...(st.lastStep || {}), [id]: step }; st.lastLook = { ...(st.lastLook || {}), [id]: lookOf(r.cv) };
    r.best = !st.pages;
  }
  return { ...r, cv: sanitizeForOutput(r.cv) };
}

// Edit one line of the CV at step 3, in the person's own words. An empty value
// removes the line. Their edits are theirs (they confirm the CV is true before
// downloading), so they aren't AI-checked, but they are checked for holes.
const EDITABLE = /^(header\.targetRole|personalStatement|experience\.(\d+)\.(title|company|dates)|education\.(\d+)\.qualification|experience\.(\d+)\.(responsibilities|achievements)\.(\d+|new)|skills\.(\d+)\.(skill|proof)|skills\.new|interests\.(\d+|new)|skillsMatch\.(\d+)\.(proof|plan)|testimonials\.(\d+)\.quote|words\.(\d+)\.(?:why|claim|means)|moments\.(\d+)\.what|values\.(\d+)\.proof|story\.wins\.(\d+|new)\.(task|head|plain|did|num|unit|q|daft|jargon)|story\.jobs\.(\d+)\.matters)$/;
const typed = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, 1200);
// Makes one change. Returns what's wrong, or "" if it went in.
function editCv(st, path, value, seed) {
  if (!EDITABLE.test(path)) return "That part can't be edited here.";
  if (/[\u2014\u2013]/.test(value)) return "Please use a comma or full stop instead of a dash.";
  const cv = st.cv;
  const p = path.split(".");
  const markYou = (arr, i) => { if (arr) arr[i] = "you"; };
  if (p[0] === "header") { cv.header.targetRole = value; cv.headlineSource = "you"; st.headline = value || null; }
  else if (p[0] === "personalStatement") { cv.personalStatement = value; cv.statementBy = "you"; }
  else if (p[0] === "experience") {
    const r = cv.experience[+p[1]]; if (!r) return "We couldn't find that role.";
    r.sources = r.sources || { responsibilities: [], achievements: [] };
    if (["title", "company", "dates"].includes(p[2])) { if (!value && p[2] === "title") return "Every job needs a title."; r[p[2]] = value; st.cvRev = (st.cvRev || 0) + 1; return ""; }
    const k = p[2], arr = r[k], src = r.sources[k];
    if (p[3] === "new") { if (value) { arr.push(value); src.push("you"); } }
    else { const i = +p[3]; if (i >= arr.length) return "We couldn't find that line."; if (value) { arr[i] = value; markYou(src, i); } else { arr.splice(i, 1); src.splice(i, 1); } }
  } else if (p[0] === "skills" && p[1] === "new") {
    // Their own skill, typed as "Skill: proof" (the proof is optional).
    if (value) {
      const at = value.indexOf(":");
      const skill = (at > 0 ? value.slice(0, at) : value).trim().slice(0, 80);
      const proof = (at > 0 ? value.slice(at + 1) : "").trim();
      cv.skills = cv.skills || []; cv.skillSources = cv.skillSources || [];
      cv.skills.push({ skill, proof }); cv.skillSources.push("you");
    }
  } else if (p[0] === "skills") {
    const i = +p[1]; if (!cv.skills[i]) return "We couldn't find that skill.";
    cv.skillSources = cv.skillSources || [];
    if (!value && p[2] === "skill") { cv.skills.splice(i, 1); cv.skillSources.splice(i, 1); }
    else { cv.skills[i][p[2]] = value; cv.skillSources[i] = "you"; }
  } else if (p[0] === "education") {
    const i = +p[1]; if (!(cv.education || [])[i]) return "We couldn't find that one.";
    if (value) cv.education[i].qualification = value; else cv.education.splice(i, 1);
  } else if (p[0] === "interests") {
    cv.interestSources = cv.interestSources || [];
    if (p[1] === "new") { if (value) { cv.interests.push(value); cv.interestSources.push("you"); } }
    else { const i = +p[1]; if (value) { cv.interests[i] = value; cv.interestSources[i] = "you"; } else { cv.interests.splice(i, 1); cv.interestSources.splice(i, 1); } }
  } else if (p[0] === "skillsMatch") {
    const i = +p[1]; if (!cv.skillsMatch[i]) return "We couldn't find that row.";
    if (p[2] === "plan") { if (value) cv.skillsMatch[i].plan = value; else delete cv.skillsMatch[i].plan; }
    else if (value) { cv.skillsMatch[i].proof = value; cv.skillsMatch[i].mine = true; } else cv.skillsMatch.splice(i, 1);
  }
  else if (p[0] === "testimonials" || p[0] === "words" || p[0] === "moments" || p[0] === "values") {
    const list = cv[p[0]] || [], i = +p[1];
    if (!list[i]) return "We couldn't find that one.";
    // Someone else's words can be taken off, never rewritten.
    if (p[0] === "testimonials" && value) return "That's somebody else's words, so it can't be changed here. You can take it off.";
    const part = p[2];
    if (value) { list[i][part] = value; delete list[i].ask; } else if (["claim", "means"].includes(part) ) delete list[i][part]; else list.splice(i, 1);
    if (p[0] === "values") { if (value) { list[i].raw = value; const v = ((st.others || {}).values || []).find((x) => x.value === list[i].value); if (v) v.why = value; } }
    else if (st.others && p[0] !== "words") st.others[p[0]] = list;
  } else if (p[0] === "story") {
    // The words a design is built from. Theirs to change, and it never alters
    // the line underneath. Taking the main sentence away takes the whole one off.
    cv.story = cv.story || { wins: [], jobs: [] };
    const list = (cv.story[p[1]] = cv.story[p[1]] || []), part = p[3];
    let x = list[+p[2]];
    if (p[2] === "new") { if (!seed || !seed.src || list.length >= 24) return "We couldn't find that one."; list.push((x = { ...seed })); }
    if (!x) return "We couldn't find that one.";
    if (value) { x[part] = value.slice(0, 260); x.mine = true; } else if (["task", "plain"].includes(part)) x.off = true; else delete x[part];
    if (!x.num) delete x.unit;
  }
  st.cvRev = (st.cvRev || 0) + 1;
  return "";
}
app.post("/api/draft/edit", (req, res) => {
  const st = S(req);
  if (!st.cv) return res.status(400).json({ error: "Write your CV first." });
  const value = typed(req.body.value), error = editCv(st, String(req.body.path || ""), value);
  if (error) return res.status(400).json({ error });
  res.json({ ok: true, cv: st.cv, broken: value ? readability.isBroken(value) : false });
});

// The same, from the CV page itself (step 4, "Edit on the page").
app.post("/api/draft/page-edit", (req, res) => {
  const st = S(req);
  if (!st.cv) return res.status(400).json({ error: "Write your CV first." });
  const b = req.body || {}, found = pageEdit.locate(st.cv, { k: String(b.k || ""), was: b.was, value: typed(b.value), role: b.role });
  const error = found.error || editCv(st, found.path, found.value, found.seed);
  if (error) return res.status(400).json({ error });
  res.json({ ok: true, cv: st.cv, broken: found.value ? readability.isBroken(found.value) : false });
});
app.post("/api/draft/layout", (req, res) => {
  const st = S(req);
  if (!st.cv) return res.status(400).json({ error: "Write your CV first." });
  const design = String((req.body && req.body.design) || "");
  if (!isStandout(design)) return res.status(400).json({ error: "Pick a Stand out design first." });
  // Each design has its own running order, so each remembers its own.
  st.layouts = { ...(st.layouts || {}), [design]: req.body.reset ? null : pageEdit.cleanLayout(req.body) };
  st.cvRev = (st.cvRev || 0) + 1;
  res.json({ ok: true, layout: st.layouts[design] });
});
// The chosen Stand out design as a page you can type on.
app.get("/api/edit-view", (req, res) => {
  const st = S(req), id = String(req.query.design || "");
  if (!st.cv || !isStandout(id)) return res.status(400).send("Pick a Stand out design first.");
  const trimmed = sizing.trim({ ...baseCv(st, id), extra: ((st.lastLook || {})[id] || {}).extra }, (st.lastStep || {})[id] ?? 6).cv;
  res.removeHeader("Content-Security-Policy-Report-Only");
  res.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; font-src 'self'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'");
  res.setHeader("Cache-Control", "private, no-store");
  res.type("html").send(renderStandout(sanitizeForOutput(trimmed), id, { edit: true }));
});

// A photo for the Stand out designs, shrunk in the browser first. JPEG only.
app.post("/api/photo", async (req, res) => {
  const st = S(req), data = String((req.body && req.body.data) || "").replace(/^data:image\/jpeg;base64,/, "");
  if (!data) st.photo = null;
  else {
    if (data.length > 1500000 || !/^[A-Za-z0-9+/]+=*$/.test(data) || !data.startsWith("/9j/")) return res.status(400).json({ error: "We couldn't use that picture. Try a different one." });
    st.photo = { data, type: "image/jpeg", ...(await photoLooks.looks(data)) };
  }
  st.cvRev = (st.cvRev || 0) + 1;
  res.json({ ok: true, hasPhoto: !!st.photo });
});

// Does it work as a piece of marketing? See lib/marketingCheck.js.
app.get("/api/marketing-check", (req, res) => {
  const st = S(req);
  if (!st.cv) return res.status(400).json({ error: "Write your CV first." });
  res.json({ ok: true, standards: standards.check(st.cv, { cvText: st.cvText, values: (st.others || {}).values || [], report: st.matchReport || matchReport.build(st.cv, st.gaps) }), ...marketingCheck.run(st.cv, st.matchReport || matchReport.build(st.cv, st.gaps), (st.layouts || {})[st.designId], st.advertText) });
});

// Step 4 options: include the skills-match page or not.
app.post("/api/draft/options", (req, res) => {
  const st = S(req);
  if (typeof req.body.includeMatch === "boolean") st.includeMatch = req.body.includeMatch;
  if (PALETTES.some((p) => p.id === req.body.palette)) st.palette = req.body.palette;
  if (req.body.pages !== undefined) st.pages = sizing.size(req.body.pages);
  else if (req.body.palette === undefined) st.cvRev = (st.cvRev || 0) + 1;
  res.json({ ok: true, includeMatch: st.includeMatch !== false, pages: st.pages || 0, palette: st.palette || null });
});

app.get("/api/draft", (req, res) => {
  const st = S(req);
  if (!st.cv) return res.json({ ok: false, hasCv: false });
  const cr = st.checkReport || {};
  const fab = cr.fabrication || {};
  const missing = st.cv.missing || [];
  // Anything the honesty check flagged was already taken out of the CV, so only
  // questions still waiting for an answer hold up the design step.
  const blocked = missing.length > 0;
  res.json({
    ok: true, hasCv: true, cv: st.cv, missing,
    programmatic: cr.programmatic || null, review: cr.review || {},
    read: st.cv.read || null,
    includeMatch: st.includeMatch !== false,
    pages: st.pages || 0,
    palette: st.palette || null,
    hasPhoto: !!st.photo,
    valuesReport: values.report(st.cv, (st.others || {}).values || []),
    matchReport: st.matchReport || matchReport.build(st.cv, st.gaps),
    downloadBlocked: blocked,
    message: blocked
      ? "We found a few details we couldn't trace to what you told us, so we've left them out. Before you can choose a design, add the real detail for each one below, or press 'Leave them all out and continue'."
      : "Here's your CV. Have a read through every line below, change anything that isn't right, then pick a design."
  });
});

app.get("/api/auth/me", (req, res) => {
  const e = currentEmail(req);
  res.set("Cache-Control", "no-store");
  res.json({ signedIn: !!e, email: e, credits: e ? db.credits(e) : 0, free: FREE_MODE, accountsOn: accountsOn() });
});

// ─── Feedback (star rating + comment) ───────────────────────────────────────
// Stored to the DB and emailed to the internal address. Viewable at
// /admin/feedback?key=ADMIN_KEY (set ADMIN_KEY in the environment to enable).
app.post("/api/feedback", (req, res) => {
  const stars = parseInt(req.body.stars, 10);
  if (!(stars >= 1 && stars <= 5)) return res.status(400).json({ error: "Please choose a star rating." });
  const st = S(req);
  const entry = db.addFeedback({
    stars, comment: req.body.comment,
    email: currentEmail(req) || st.softEmail || null,
    role: theJob.of(st).title || null,
    context: req.body.context || "post-download"
  });
  email.sendFeedbackNotice(entry).catch(() => {});
  res.json({ ok: true });
});

app.get("/admin/feedback", (req, res) => {
  const key = process.env.ADMIN_KEY;
  if (!key) return res.status(503).send("Feedback admin is disabled. Set ADMIN_KEY in the environment to enable it.");
  if (req.query.key !== key) return res.status(401).send("Not authorised. Add ?key=YOUR_ADMIN_KEY to the URL.");
  const items = db.listFeedback();
  const avg = items.length ? (items.reduce((a, b) => a + (b.stars || 0), 0) / items.length).toFixed(2) : ", ";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const rows = items.map((f) =>
    `<tr><td>${"★".repeat(f.stars)}${"☆".repeat(5 - f.stars)}</td><td>${esc(f.comment) || "<i>(no comment)</i>"}</td><td>${esc(f.email) || "anon"}</td><td>${esc(f.role) || ""}</td><td>${esc(f.at)}</td></tr>`
  ).join("");
  res.setHeader("Content-Type", "text/html");
  res.send(`<!doctype html><meta charset="utf-8"><title>CV Rewrite feedback</title>
    <style>body{font-family:system-ui,Arial,sans-serif;margin:30px;color:#1a1a1a}h1{margin:0 0 4px}
    .sum{color:#555;margin-bottom:18px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ddd;padding:8px 10px;text-align:left;vertical-align:top;font-size:14px}
    th{background:#f4f4f4}td:first-child{white-space:nowrap;color:#B8860B}</style>
    <h1>CV Rewrite, feedback</h1>
    <p class="sum">${items.length} responses · average ${avg} / 5</p>
    <table><tr><th>Rating</th><th>Comment</th><th>From</th><th>Role</th><th>When</th></tr>${rows || '<tr><td colspan="5">No feedback yet.</td></tr>'}</table>`);
});

app.post("/api/auth/logout", async (req, res) => {
  req.session.userEmail = null;
  if (req.sb) await req.sb.auth.signOut().catch(() => {});
  res.json({ ok: true });
});

// Local-only helper to grant credits for testing (never in production).
app.post("/api/dev/grant", (req, res) => {
  if (process.env.NODE_ENV === "production") return res.status(404).json({ error: "not found" });
  const e = currentEmail(req);
  if (!e) return res.status(401).json({ error: "sign in first" });
  const n = parseInt(req.body.credits || "4", 10);
  res.json({ ok: true, balance: db.addCredits(e, n) });
});

// ─── Step 1, inputs: extract CV + advert text ──────────────────────────────
app.post(
  "/api/extract",
  upload.fields([{ name: "cvFile" }, { name: "advertFile" }, { name: "photo" }]),
  async (req, res) => {
    try {
      const st = S(req);
      // Optional photo, kept in the session as bytes, shown only on the human
      // version of the CV (never on the ATS version). Deleted from disk at once.
      if (req.files?.photo?.[0]) {
        const p = req.files.photo[0];
        try {
          st.photo = { data: fs.readFileSync(p.path).toString("base64"), type: (p.mimetype || "image/jpeg") };
          Object.assign(st.photo, await photoLooks.looks(st.photo.data));
        } finally { try { fs.unlinkSync(p.path); } catch (_) {} }
      }
      if (req.body.removePhoto === "1") st.photo = null;
      // Links the user confirms are live (LinkedIn, portfolio, website, GitHub).
      if (req.body.links) { try { st.links = JSON.parse(req.body.links); } catch (_) {} }
      // Optional writing style + a sample of the candidate's own writing to mirror.
      if (req.body.writingStyle) st.writingStyle = req.body.writingStyle;
      // A job card from Your job hunt this CV is for.
      if (typeof req.body.jobId === "string" && /^[0-9a-f-]{36}$/i.test(req.body.jobId)) st.jobId = req.body.jobId;
      if (typeof req.body.styleSample === "string") st.styleSample = req.body.styleSample.slice(0, 4000);
      // CV
      if (req.files?.cvFile?.[0]) {
        const f = req.files.cvFile[0];
        st.cvText = await extract.fromFile(f.path, f.mimetype, f.originalname);
      } else if (req.body.cvText) {
        st.cvText = req.body.cvText.trim();
      }
      // Advert: file, URL, or pasted text. A failed URL should not blow up the
      // whole request, tell the user to paste the text instead.
      let advertUrlFailed = false;
      if (req.files?.advertFile?.[0]) {
        const f = req.files.advertFile[0];
        st.advertText = await extract.fromFile(f.path, f.mimetype, f.originalname);
      } else if (req.body.advertUrl) {
        try {
          const fetched = await extract.fromURL(req.body.advertUrl.trim());
          if (fetched && fetched.length > 60) st.advertText = fetched;
          else advertUrlFailed = true;
        } catch (_) {
          advertUrlFailed = true;
        }
      } else if (req.body.advertText) {
        st.advertText = req.body.advertText.trim();
      }

      if (!st.cvText) {
        return res.status(400).json({ error: "Please add your CV (upload a file or paste the text)." });
      }
      if (!st.advertText) {
        return res.status(400).json({
          error: advertUrlFailed
            ? "We couldn't read that job advert link (many sites block automatic reading). Please copy the advert text and paste it into the box instead."
            : "Please add the job advert (upload a file, paste a link, or paste the text)."
        });
      }
      // Return the extracted text so the page can show it in the boxes.
      res.json({
        ok: true,
        cvText: st.cvText,
        advertText: st.advertText,
        cvChars: st.cvText.length,
        advertChars: st.advertText.length
      });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  }
);

// ─── Step 2, the skills-gap engine (two passes) ────────────────────────────
const { fitVerdict } = require("./lib/fit");

// Save this job to the person's job hunt, so the CV and advert carry into
// Interview Prep. Signed-in people only; quietly skipped if it can't be done.
const NO_TITLE = "A job I'm applying for";
async function saveJobCard(req, st) {
  if (!req.user || !req.sb || !st.advertText) return;
  try {
    let cvText = "";
    try { cvText = masterCv.toText(st.cv) || ""; } catch (_) {}
    const job = theJob.of(st), mine = String((st.cv && st.cv.header && st.cv.header.targetRole) || "").trim();
    const row = { advert: String(st.advertText).slice(0, 30000), cv_text: cvText.slice(0, 40000), updated_at: new Date().toISOString() };
    if (st.fit) { row.fit = st.fit.level; row.fit_note = st.fit.note.slice(0, 2000); }
    // A card keeps the title and company the person gave it. We only fill in
    // blanks, and put right the ones we used to name after their own job.
    const named = (card) => ({
      ...row,
      ...(job.title && (!card.title || card.title === NO_TITLE || card.title === mine) ? { title: job.title } : {}),
      ...(job.company && !card.company ? { company: job.company } : {}),
    });
    if (st.jobId) {
      const { data: card } = await req.sb.from("job_hunt").select("id,title,company").eq("id", st.jobId).eq("user_id", req.user.id).maybeSingle();
      if (card) { await req.sb.from("job_hunt").update(named(card)).eq("id", card.id).eq("user_id", req.user.id); return; }
    }
    // Same advert already in their job hunt? Update that card rather than
    // adding another (27 Nov 2026: seven copies of one job appeared).
    const { data: same } = await req.sb.from("job_hunt").select("id,title,company").eq("user_id", req.user.id).eq("advert", row.advert).order("updated_at", { ascending: false }).limit(1);
    if (same && same[0]) {
      st.jobId = same[0].id;
      await req.sb.from("job_hunt").update(named(same[0])).eq("id", st.jobId).eq("user_id", req.user.id);
      return;
    }
    const { data } = await req.sb.from("job_hunt").insert({ ...row, title: job.title || NO_TITLE, ...(job.company ? { company: job.company } : {}), user_id: req.user.id }).select("id").single();
    if (data) st.jobId = data.id;
  } catch (e) { console.error("[jobhunt] save:", e.message); }
}

// Everything else the person has told us before, from their career file (if
// they've switched it on). Read fresh for each CV, as plain text.
const career = require("./accounts/careerfile");
const careerFile = require("./lib/careerFile");
const values = require("./lib/values");
const drafts = require("./lib/drafts");
const story = require("./lib/story");
async function readLibrary(req, st) {
  const f = accountsOn() && req.user && req.sb ? await career.load(req) : null;
  st.library = f && f.on && careerFile.hasContent(f) ? careerFile.asText(f) : "";
  // What's in their master CV comes across too, so nobody types it twice.
  const m = accountsOn() && req.user && req.sb ? await loadMaster(req).catch(() => null) : null, x = m ? masterCv.extras(m.cv) : { values: [], testimonials: [], moments: [] };
  const mw = m ? masterCv.forStandout(m.cv).words : [], on = !!(f && f.on), join = (a, b, k) => { const seen = new Set(); return [...a, ...b].filter((v) => { const s = values.flat(v[k]); return s && !seen.has(s) && seen.add(s); }); };
  st.libraryQuotes = join(x.testimonials, on ? f.quotes : [], "quote");
  st.libraryLooks = { words: join(on ? f.words : [], mw, "word"), values: join(x.values.map((v) => ({ value: v.value, why: v.proof })), on ? f.values : [], "value"), moments: join(x.moments, on ? f.moments : [], "what") };
}
const libraryAnswers = (st) => (st.library ? [{ question: "From my career file: my earlier CVs and answers", answer: st.library, library: true }] : []);

app.post("/api/gaps", async (req, res) => {
  if (!aiLevel.gate(req, res, "core", "", GUIDE_CV)) return;
  try {
    const st = S(req);
    if (!st.cvText || !st.advertText) return res.status(400).json({ error: "Add your CV and the advert first." });
    await readLibrary(req, st);
    // The career record (every role, with dates copied and checked) is read
    // at the same time as the gap analysis, so step 2 can show both.
    const [gaps, rec] = await Promise.all([
      gapEngine.detectGaps({ cvText: st.cvText, advertText: st.advertText, library: st.library }),
      careerRecord.extract({ cvText: st.cvText, advertText: st.advertText }),
    ]);
    st.gaps = gaps;
    st.record = rec;
    st.headline = null;
    st.questions = await gapEngine.buildQuestions({ cvText: st.cvText, advertText: st.advertText, gaps: st.gaps, library: st.library });
    st.companyValues = values.fromAdvert(st.advertText, st.gaps.values);
    st.fit = fitVerdict(st.gaps.requirements || []);
    res.json({
      fit: st.fit,
      ok: true,
      requirements: st.gaps.requirements || [],
      aboutYou: st.questions.aboutYou || [],
      testimonials: [...testimonials.fromCv(st.cvText), ...(st.libraryQuotes || [])].filter((t, i, a) => a.findIndex((x) => x.quote.slice(0, 60) === t.quote.slice(0, 60)) === i).slice(0, testimonials.MAX),
      companyValues: st.companyValues.map((v) => ({ ...v, idea: values.idea(v.value) })),
      valuePicks: values.PICKS,
      fromFile: st.libraryLooks ? { words: st.libraryLooks.words.slice(0, 3), values: st.libraryLooks.values, moments: st.libraryLooks.moments.slice(0, 6) } : null,
      draftsComing: aiHasKey(),
      sounds: { pairs: soundsLikeYou.pairs(st.advertText), more: soundsLikeYou.more() },
      scoreBefore: matchReport.before(st.gaps),
      gapQuestions: st.questions.gapQuestions || [],
      priorityQuestions: st.questions.priorityQuestions || [],
      sectionQuestions: st.questions.sectionQuestions || [],
      record: publicRecord(st.record),
      note: st.gaps.note
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Draft answers, from everything they've told us, for the person to change.
// Runs after step 2 is on the screen, so nobody waits for it. Nothing is kept
// here: the page sends each draft back with the answer (see drafts.mark).
app.post("/api/drafts", (req, res) => {
  if (!aiLevel.gate(req, res, "core", "", GUIDE_CV)) return;
  const st = S(req), q = st.questions;
  if (!st.cvText || !q) return res.status(400).json({ error: "Add your CV and the advert first." });
  if ((st.draftRuns || 0) >= 6) return res.json({ drafts: {} });
  st.draftRuns = (st.draftRuns || 0) + 1;
  const asked = req.body.only === "values" ? [] : [...(q.aboutYou || []), ...(q.priorityQuestions || []), ...(q.gapQuestions || []), ...(q.sectionQuestions || [])];
  const named = values.clean((Array.isArray(req.body.values) ? req.body.values : (st.companyValues || []).map((v) => v.value)).slice(0, 8));
  const jobId = startJob(req, async () => ({ ok: true, values: named, drafts: await drafts.write({ questions: asked, cvText: st.cvText, library: st.library, advertText: st.advertText, values: named }) }), { keep: false });
  res.status(202).json({ jobId });
});
// What they pasted from the company's website, one value each.
app.post("/api/values/split", (req, res) => res.json({ values: values.split(String(req.body.text || "").slice(0, 6000)).map((value) => ({ value, theirs: true, family: values.family(value), idea: values.idea(value) })) }));

// Voice answer -> text (same mechanism as Interview Prep Report)
app.post("/api/transcribe", (req, res, next) => (aiLevel.gate(req, res, "core", "", GUIDE_CV) ? next() : null), upload.single("audio"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "No audio uploaded." });
    const text = await transcribe(req.file.path, req.file.originalname, req.file.mimetype);
    res.json({ ok: true, text });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ─── Step 3, generate + fabrication gate ───────────────────────────────────
// The slow pipeline, run as a background job (see startJob).
// The facts the person corrected or added at step 2 count as their own words
// for the honesty check.
function confirmedFacts(st) {
  const r = st.record;
  if (!r || !r.confirmed) return [];
  const lines = careerRecord.onCv(r).map((x) => `${x.title}, ${x.company}, ${x.dates}${x.location ? ", " + x.location : ""}`);
  const extra = [...(r.education || []).map((e) => e.text), ...(r.interests || [])];
  return [{ question: "The roles, dates, qualifications and interests I confirmed", answer: [...lines, ...extra].join("\n") }];
}

// Write the CV from the checked career record, then honesty-check it and take
// out anything broken. Shared by "Write my CV", "Regenerate" and re-checks.
async function writeAndCheck(st) {
  if (!st.record) st.record = await careerRecord.extract({ cvText: st.cvText, advertText: st.advertText });
  // A draft of ours that nobody changed can't vouch for itself: it has to trace
  // back to their CV, their career file or something they did write.
  const answers = [...drafts.sourceAnswers(st.answers), ...testimonials.asAnswers(st.others), ...values.asAnswers((st.others || {}).values, { proof: true }), ...confirmedFacts(st), ...libraryAnswers(st)];
  const [sot, written] = await Promise.all([
    sourceOfTruth.build({ cvText: st.cvText, answers }),
    cvWriter.write(st),
  ]);
  st.sot = sot;
  let cv = written;
  st.matchReport = matchReport.build(cv, st.gaps);
  const sentencesBefore = readability.sentences(cv.personalStatement).length;
  const fab = await fabrication.check(cv, st.sot);
  cv = fab.cleanedCV;
  // If the honesty check had to take sentences out of the opening paragraph
  // (it happens when the rewrite after the hiring manager's read reached for
  // something they hadn't told us), check the first version: if that one is
  // clean, it goes on the CV instead of a thinned-out paragraph.
  if (written.statementFirst && readability.sentences(cv.personalStatement).length < sentencesBefore) {
    try {
      const alt = await fabrication.check({ personalStatement: written.statementFirst, experience: [], skills: [], skillsMatch: [], interests: [], education: [] }, st.sot);
      if (alt.pass) {
        cv.personalStatement = written.statementFirst;
        // The questions about the dropped rewrite no longer apply.
        cv.missing = (cv.missing || []).filter((m) => !fab.flags.some((f) => String(m.item || "").includes(String(f.text || f.value || "")) && /personalStatement|statement/i.test(String(f.location || ""))));
      }
    } catch (_) {}
  }
  delete cv.statementFirst;
  applyUserLinks(cv, st); // the user's own links, added after the gate
  // What others say, and their three words: exactly as they gave them.
  // The line that fits this job goes first, in their exact words.
  cv.testimonials = testimonials.rank((st.others && st.others.testimonials) || [], { title: `${st.headline || ""} ${String(st.advertText || "").slice(0, 140)}`, advert: st.advertText });
  cv.words = cvWriter.settleWords(cv.words && cv.words.length ? cv.words : (st.others && st.others.words) || [], fab.flags);
  cv.values = cvWriter.settleValues(cv.values || [], fab.flags);
  cv.moments = (st.others && st.others.moments) || []; // turning points, for The Course
  scrubCv(cv);            // strip mechanical AI clichés
  const broken = readability.gate(cv); // never a sentence with a hole in it
  cvWriter.fillBlankRoles(cv, st.record); // and never a job with nothing under it
  const prog = checks.run(cv);
  const review = { soundsHuman: null, overstatements: [], notes: [] };
  st.checkReport = { fabrication: fab, programmatic: prog, review, removedBroken: broken.length };
  st.cvVersion = (st.cvVersion || 0) + 1;
  st.cvRev = 0;
  st.paidVersion = null;
  return { cv, fab, prog, review };
}

async function generateWork(st) {
  const { cv, fab, prog, review } = await writeAndCheck(st);
  st.cv = cv;
  const blocked = (cv.missing && cv.missing.length > 0);
  return {
    ok: true,
    cv,
    missing: cv.missing || [],
    fabricationPass: fab.pass,
    fabricationFlags: fab.flags,
    programmatic: prog,
    matchReport: st.matchReport,
    review,
    valuesReport: values.report(cv, (st.others || {}).values || []),
    read: cv.read || null,
    downloadBlocked: blocked,
    message: blocked
      ? "We found a few details we couldn't trace to what you told us, so we've left them out. Before you can choose a design, add the real detail for each one below, or press 'Leave them all out and continue'."
      : "Here's your CV. Have a read through every line below, change anything that isn't right, then pick a design."
  };
}

app.post("/api/generate", (req, res) => {
  if (!aiLevel.gate(req, res, "core", "", GUIDE_CV)) return;
  const st = S(req);
  if (!st.cvText || !st.advertText) return res.status(400).json({ error: "Add your CV and the advert first." });
  if (overGenCap(st)) return res.status(429).json({ error: "rewrite-limit" });
  st.answers = req.body.answers ? drafts.mark(aboutYou.cleanAnswers(req.body.answers, st.questions)) : aboutYou.cleanAnswers(st.answers || [], st.questions);
  if (req.body.others) st.others = testimonials.cleanOthers(req.body.others);
  // The career record as the person checked it at step 2.
  if (req.body.record && st.record) st.record = careerRecord.applyEdits(st.record, req.body.record);
  if (typeof req.body.headline === "string") st.headline = req.body.headline.trim().slice(0, 120) || null;
  st.linksConfirmed = req.body.linksConfirmed || req.body.links || st.linksConfirmed || {};
  if (req.body.links) st.links = req.body.links;
  const jobId = startJob(req, () => generateWork(st).then((r) => { saveJobCard(req, st); career.remember(req, st); return r; }));
  res.status(202).json({ jobId });
});

// Candidate resolves [MISSING]/flagged items (answer, or accept leaving out).
async function resolveWork(st, { resolutions, acceptLeaveOutArr }, req) {
  const acceptLeaveOut = new Set(acceptLeaveOutArr || []);
  // Fold answers back into the answer set and write it again.
  st.answers = (st.answers || []).concat(
    resolutions.filter((r) => r.answer).map((r) => ({ question: r.item, answer: r.answer }))
  );
  const { cv, prog, review } = await writeAndCheck(st);
  // One re-check settles it. Anything the honesty check couldn't trace has
  // ALREADY been taken out of the CV, so we leave it out and say so, rather
  // than asking again.
  const leftOut = (cv.missing || []).map((m) => m.item).filter((i) => i && !acceptLeaveOut.has(i));
  cv.missing = [];
  st.cv = cv;
  saveJobCard(req, st);
  career.remember(req, st);

  const message = leftOut.length
    ? `Done. We added what you told us. We also left out ${leftOut.length} detail${leftOut.length > 1 ? "s" : ""} we still couldn't trace to what you gave us, so nothing unconfirmed is on your CV. Have a read, then pick a design.`
    : "Done. We added what you told us. Have a read, then pick a design.";
  return { ok: true, cv, missing: [], leftOut, downloadBlocked: false, message, programmatic: prog, review, read: cv.read || null, matchReport: st.matchReport, valuesReport: values.report(cv, (st.others || {}).values || []) };
}

// Candidate resolves [MISSING]/flagged items (answer, or accept leaving out).
app.post("/api/resolve", (req, res) => {
  if (!aiLevel.gate(req, res, "core", "", GUIDE_CV)) return;
  try {
    const st = S(req);
    if (!st.cv) return res.status(400).json({ error: "Generate a draft first." });
    if (overGenCap(st)) return res.status(429).json({ error: "rewrite-limit" });
    const resolutions = req.body.resolutions || [];
    const acceptLeaveOutArr = req.body.acceptLeaveOut || [];
    const jobId = startJob(req, () => resolveWork(st, { resolutions, acceptLeaveOutArr }, req));
    res.status(202).json({ jobId });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// "Make it better" at step 3: more key skills, "I do have this" on the skills
// match, "tell us more" on the opening paragraph or a job. One area at a time,
// so the person's own line edits elsewhere are kept. See lib/enhance.js.
const ENHANCE_CAP = +(process.env.ENHANCE_CAP || 25); // per CV, to keep AI use sensible
app.post("/api/enhance", (req, res) => {
  if (!aiLevel.gate(req, res, "core", "", GUIDE_CV)) return;
  const st = S(req);
  if (!st.cv) return res.status(400).json({ error: "Write your CV first." });
  const kind = String(req.body.kind || "");
  if (!enhance.KINDS.includes(kind)) return res.status(400).json({ error: "We can't improve that part here." });
  const note = String(req.body.note == null ? "" : req.body.note);
  if (/[\u2014\u2013]/.test(note)) return res.status(400).json({ error: "Please use a comma or full stop instead of a dash." });
  st.enhanceCount = st.enhanceCount || {};
  const v = String(st.cvVersion || 0);
  if ((st.enhanceCount[v] || 0) >= ENHANCE_CAP) return res.status(429).json({ error: "You've used all the improvements for this CV. You can still change any line yourself." });
  st.enhanceCount[v] = (st.enhanceCount[v] || 0) + 1;
  const jobId = startJob(req, async () => {
    const r = await enhance.run(st, { kind, index: req.body.index, note });
    const added = enhance.apply(st, r);
    if (added) { scrubCv(st.cv); readability.gate(st.cv); st.cvRev = (st.cvRev || 0) + 1; saveJobCard(req, st); career.remember(req, st); }
    return { ok: true, cv: st.cv, matchReport: st.matchReport, valuesReport: values.report(st.cv, (st.others || {}).values || []), added, leftOut: r.leftOut, kind, message: enhance.message(kind, added, r.leftOut) };
  });
  res.status(202).json({ jobId });
});

// Final spelling and grammar check, run when they press "Choose a design".
// Fixes spelling, grammar and UK English only; every change is shown to the
// person at step 4 and can be undone. See lib/proofread.js.
app.post("/api/proofread", (req, res) => {
  const st = S(req);
  if (!st.cv) return res.status(400).json({ error: "Write your CV first." });
  const key = `${st.cvVersion || 0}.${st.cvRev || 0}`;
  if (st.proofread && st.proofread.key === key) return res.json({ ok: true, cv: st.cv, changes: [], already: true, message: "" });
  if (!aiLevel.allows(aiLevel.levelOf(req), "core")) {
    return res.json({ ok: true, cv: st.cv, changes: [], skipped: true, message: proofread.message([], true) });
  }
  const jobId = startJob(req, async () => {
    // Nothing they never said, no family names, and the job they're in now.
    const first = saidSo.tidy(st.cv, { answers: st.answers || [], cvText: `${st.cvText || ""}\n${st.library || ""}` });
    if (st.cv.headlineSource === "cv" && st.record && st.cv.header) { const now = careerRecord.titleNow(st.record.roles, st.record.currentTitle); if (now && now !== st.cv.header.targetRole) { first.push({ path: "header.targetRole", before: st.cv.header.targetRole || "", after: now, why: "The job you're in now" }); st.cv.header.targetRole = now; } }
    // The Stand out designs need more than bullet points: a headline, a task, a
    // plain sentence. Written here, from the finished lines, while they wait for
    // the spelling check anyway (lib/story.js).
    const stale = !st.cv.story || st.storyFor !== (st.cvVersion || 0) || story.wins(st.cv, 8).filter((w) => !w.own).length < 3;
    const [{ changes: spelt }, words] = await Promise.all([proofread.run(st.cv), stale ? story.write({ cv: st.cv, advertText: st.advertText }).catch(() => null) : null]);
    if (words) { const ok = await story.check(words, st.sot || await sourceOfTruth.build({ cvText: st.cvText || "", answers: drafts.sourceAnswers(st.answers) })).catch(() => null); if (ok) { st.cv.story = ok; st.storyFor = st.cvVersion || 0; st.cvRev = (st.cvRev || 0) + 1; } }
    const changes = [...first.filter((f) => !spelt.some((s) => s.path === f.path)), ...spelt];
    if (changes.length) st.cvRev = (st.cvRev || 0) + 1;
    st.proofread = { key: `${st.cvVersion || 0}.${st.cvRev || 0}`, changes };
    saveJobCard(req, st);
    career.remember(req, st);
    return { ok: true, cv: st.cv, changes, message: proofread.message(changes) };
  });
  res.status(202).json({ jobId });
});

// "Leave them all out", drop the outstanding flags WITHOUT re-running the AI
// (the fabricated content was already stripped; this just clears the questions),
// so the user can proceed straight to choosing a design. No cost, no new flags.
// "Honesty check" button: a fresh check of the finished CV against everything
// the person told us. Nothing is changed or removed here: anything we can't
// trace is shown to them, and they decide what stays. With AI switched Off,
// only the figures-and-dates check runs (no AI involved).
app.post("/api/honesty-check", async (req, res) => {
  const st = S(req);
  if (!st.cv) return res.status(400).json({ error: "Generate your CV first, then you can check it." });
  st.honestyChecks = (st.honestyChecks || 0) + 1;
  if (st.honestyChecks > 20) return res.status(429).json({ error: "You've run a lot of checks on this CV. Have a read through yourself, and try again later." });
  try {
    const sot = st.sot || await sourceOfTruth.build({ cvText: st.cvText || "", answers: st.answers || [] });
    const cv = { ...st.cv, missing: undefined };
    const numberFlags = fabrication.checkNumbers(cv, sot);
    let semantic = [];
    const aiUsed = aiLevel.allows(aiLevel.levelOf(req), "core");
    if (aiUsed) {
      const r = await fabrication.checkSemantic(cv, sot);
      semantic = (r.flags || []).filter((f) => !(f.kind === "date" && fabrication.isTraceableDate(f.text, sot)));
    }
    const flags = [...numberFlags, ...semantic].map((f) => ({
      kind: f.kind || "claim",
      text: String(f.value || f.text || "").slice(0, 200),
      why: String(f.why || "").slice(0, 240),
      where: String(f.location || "").slice(0, 80),
    })).filter((f) => f.text);
    res.json({ ok: true, flags, aiUsed });
  } catch (e) {
    console.error("[honesty-check]", e.message);
    res.status(502).json({ error: "We couldn't run the check just now. Please try again in a moment." });
  }
});

app.post("/api/drop-flags", (req, res) => {
  const st = S(req);
  if (!st.cv) return res.status(400).json({ error: "Generate a draft first." });
  st.cv.missing = [];
  res.json({ ok: true, cv: st.cv, downloadBlocked: false });
});

// ─── Step 4, designs, preview, pay, download ───────────────────────────────
app.get("/api/designs", (req, res) => res.json({ designs, designerTemplates: DESIGNER_TEMPLATES, palettes: PALETTES }));

app.post("/api/preview", (req, res) => {
  const st = S(req);
  if (!st.cv) return res.status(400).json({ error: "No CV to preview yet." });
  st.designId = req.body.designId || st.designId || designs[0].id;
  const clean = outCv(st);
  if (isDesigner(st.designId)) {
    // Full HTML document, the front-end shows it in an iframe.
    return res.json({ ok: true, designId: st.designId, designer: true, html: renderDesignerHtml(clean, st.designId) });
  }
  res.json({ ok: true, designId: st.designId, html: htmlPreview.preview(clean, st.designId) });
});

// True-to-download preview: render the SELECTED design's real PDF (Word via
// LibreOffice, designer via weasyprint) and stream it inline for an <iframe>,
// so the preview looks exactly like the downloaded file. No credit is spent.
// A small in-memory cache keyed by CV version + design keeps re-selecting fast.
const _previewCache = new Map();
const _pvInflight = new Map(); // key -> Promise<Buffer> for a render in progress
function _pvGet(k) { return _previewCache.get(k); }
function _pvSet(k, buf) { _previewCache.set(k, buf); if (_previewCache.size > 48) _previewCache.delete(_previewCache.keys().next().value); }
app.get("/api/preview-pdf", async (req, res) => {
  try {
    const st = S(req);
    if (!st.cv) return res.status(400).send("No CV to preview yet.");
    const reqId = req.query.design || st.designId || designs[0].id;
    // Keyed by session (and colour) as well: the cache is shared by everyone using the app,
    // so without it two people's first CVs could share a preview.
    const key = `${req.sessionID}:${st.palette || ""}:${sizeKey(st, reqId)}`;
    let buf = _pvGet(key);
    // The page shows the preview and counts its pages; if both ask at once, or
    // someone clicks through designs quickly, share one render, not several.
    if (!buf && _pvInflight.has(key)) buf = await _pvInflight.get(key);
    if (!buf) {
      const designer = isDesigner(reqId);
      if (designer ? !weasyAvailable() : !libreAvailable()) return res.status(503).send("Preview renderer unavailable.");
      const p = (async () => {
        const { buf: raw } = await sized(st, reqId, { draw: true });
        return watermark(raw); // stamp "PREVIEW" so an un-paid preview is unusable
      })();
      _pvInflight.set(key, p);
      try { buf = await p; } finally { _pvInflight.delete(key); }
      _pvSet(key, buf);
    }
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "inline; filename=preview.pdf");
    res.setHeader("Cache-Control", "private, no-store");
    res.send(buf);
  } catch (e) {
    res.status(500).send("Preview error.");
  }
});

// How the length came out: what they asked for, what it is, and what's left off.
app.get("/api/size", async (req, res) => {
  const st = S(req);
  if (!st.cv) return res.status(400).json({ error: "Write your CV first." });
  try {
    const r = await sized(st, req.query.design || st.designId || designs[0].id);
    const id = req.query.design || st.designId || designs[0].id, full = (st.pageFill || {})[id];
    const space = full ? standards.check(st.cv, { cvText: st.cvText, values: (st.others || {}).values || [], fill: full }).items.find((x) => x.id === "space") : null;
    res.json({ ok: true, space: space && !space.ok ? space.text : "", want: st.pages || 0, pages: r.pages || null, left: r.left, message: r.pages ? sizing.message(st.pages ? r : { ...r, want: 0 }) : "" });
  } catch (e) { res.status(500).json({ error: "We couldn't check the length just now." }); }
});

// The Live CV, to try before downloading. It runs its own script and nothing
// else, walled off from the rest of the site (sandbox), because the page holds
// whatever the person typed.
app.get("/api/live", (req, res) => {
  const st = S(req);
  if (!st.cv) return res.status(400).send("Write your CV first.");
  res.removeHeader("Content-Security-Policy-Report-Only");
  res.setHeader("Content-Security-Policy", liveCv.POLICY + "; frame-ancestors 'self'; sandbox allow-scripts allow-popups allow-top-navigation-by-user-activation");
  res.setHeader("Cache-Control", "private, no-store");
  res.type("html").send(liveCv.renderLive(sanitizeForOutput(baseCv(st)), { preview: true }));
});

// Buy a credit pack (£5 = 4 CVs, £10 = 10 CVs). Must be signed in.
app.get("/api/packs", (req, res) => res.json({ packs: payment.PACKS }));

app.post("/api/checkout", async (req, res) => {
  try {
    const userEmail = currentEmail(req);
    if (!userEmail) return res.status(401).json({ error: "Please sign in first." });
    if (!payment.hasKey()) return res.status(503).json({ error: "Payment not configured (STRIPE_SECRET_KEY missing)." });
    if (!payment.pack(req.body.packId)) return res.status(400).json({ error: "Choose a pack." });
    const cs = await payment.createCheckoutSession({
      packId: req.body.packId,
      userEmail,
      successUrl: `${BASE}/app.html?paid=1&cs={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${BASE}/app.html?canceled=1`
    });
    res.json({ ok: true, url: cs.url });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Confirm a checkout on return from Stripe and grant credits (idempotent).
app.post("/api/confirm-payment", async (req, res) => {
  try {
    const csId = req.body.cs;
    if (!csId) return res.status(400).json({ error: "No checkout session." });
    const r = await payment.grantForSession(csId);
    const userEmail = currentEmail(req);
    const st = S(req);
    res.json({ ok: true, paid: r.paid, designId: st.designId || null, balance: userEmail ? db.credits(userEmail) : (r.balance || 0) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Download: costs 1 credit per finished CV. All formats of the SAME finished CV
// are free (paidVersion matches cvVersion). Regenerating makes a new CV that
// costs another credit. Must be signed in.
// ─── "I've checked it" confirmation before any download ─────────────────────
// The person must tick a box saying they've read the document and it's true.
// We keep a note of it in their session, and for Com’mon People account holders a
// dated record in their consent history (once per version of the document).
const CONFIRM_WORDING = {
  cv: "I've read this CV from top to bottom. Everything in it is true and accurate, and I'll fix anything that isn't before I send it to anyone.",
  cover: "I've read this cover letter from top to bottom. Everything in it is true and accurate, and I'll fix anything that isn't before I send it to anyone.",
  master: "I've read this CV from top to bottom. Everything in it is true and accurate, and I'll fix anything that isn't before I send it to anyone.",
};
// The CV Builder uses the same topic as CV Rewrite (the database accepts it); the
// source "cv-builder" tells the two apart.
const CONFIRM_TOPIC = { cv: "cv_confirm", cover: "cover_confirm", master: "cv_confirm" };
const CONFIRM_SOURCE = { cv: "cv-rewrite", cover: "cv-rewrite", master: "cv-builder" };
const CONFIRM_NEEDED = "Please tick the box to confirm you've read it through and it's accurate.";
// `version` is optional: the CV Builder passes the master CV's last-saved time,
// so each saved version of it is confirmed (and recorded) once.
async function recordConfirmation(req, kind, version) {
  const st = S(req);
  if (version === undefined) version = kind === "cv" ? st.cvVersion || 0 : `${st.coverLetterVersion || 0}.${st.coverLetterGen || 0}`;
  const key = `${kind}:${version}`;
  st.confirmations = st.confirmations || {};
  if (st.confirmations[key]) return;
  st.confirmations[key] = new Date().toISOString();
  if (accountsOn() && req.user && req.sb) {
    const { error } = await req.sb.from("consent_log").insert({
      user_id: req.user.id, topic: CONFIRM_TOPIC[kind],
      granted: true, source: CONFIRM_SOURCE[kind], wording: CONFIRM_WORDING[kind],
    });
    if (error) console.error("[confirm] could not record:", error.message);
  }
}

// Com’mon People accounts: a copy of every CV and cover letter a signed-in person
// downloads is kept in "My documents" on their account page. A failed save
// never stops the download; the page is told whether it worked.
const { sourceKey: docKey } = require("./accounts/documents");
async function keepCopy(req, res, kind, buf, fileName, made) {
  if (!accountsOn() || !req.user || typeof req.saveDocument !== "function") return;
  // Named after the job they're applying for, not the job they've got.
  const st = S(req);
  const job = theJob.of(st), role = job.title ? job.title + (job.company ? ` at ${job.company}` : "") : "";
  const r = await req.saveDocument({
    kind,
    title: (kind === "cv" ? "CV" : "Cover letter") + (role ? ` for ${role}` : ""),
    jobTitle: role,
    fileName,
    mimeType: /\.pdf$/i.test(fileName) ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    data: buf,
    sourceKey: docKey(kind, made, fileName.slice(fileName.lastIndexOf("_"))),
  });
  if (r && r.saved) res.setHeader("X-Comquat-Saved", "1");
}

// ---- Master CV: one full CV kept in a Com’mon People account -----------------------------
// Signed-in people only. Stored in Supabase as the person themselves, so only
// they can reach it. Nothing here goes to the AI unless they press "Write it up
// for me" or tailor it for a job, and then the identity shield applies as usual.
const aiHasKey = () => require("./lib/anthropic").hasKey();
const masterCv = require("./lib/masterCv");
const fresh = require("./lib/freshCv");
const masterWriter = require("./lib/masterWriter");
const journeys = require("./lib/journeys");
const healthCheck = require("./lib/healthCheck");
const masterImport = require("./lib/masterImport");
// AI calls from the builder hide the person's own name, email, phone and links
// as well as anything in the text being sent (lib/identityShield.js).
async function masterShield(req, texts, fn) {
  let h = {};
  try { const m = await loadMaster(req); h = (m && m.cv.header) || {}; } catch (_) { /* shield what we can */ }
  const c = h.contacts || {};
  return identityShield.run(() => ({
    texts: (texts || []).filter(Boolean),
    names: [h.name].filter(Boolean),
    emails: [c.email, req.user && req.user.email].filter(Boolean),
    phones: [c.phone].filter(Boolean),
    links: [h.linkedin, h.portfolio, h.introVideo].filter(Boolean),
  }), fn);
}
// A Fresh design downloaded as Word uses the nearest editable Word design.
const FRESH_WORD = { "f-sunrise": "warm-operational", "f-green": "two-column-sidebar", "f-bold": "bold-header-block", "f-sky": "graduate-entry" };
const freshClean = (cv) => sanitizeForOutput(masterCv.forFresh(cv));
// The Stand out designs and the Live CV, from the master CV. Their account photo
// goes on only if they've ticked to use it.
const accountPhoto = require("./accounts/photo");
const photoCache = new Map();
async function masterPhoto(req, cv) {
  if (!cv.usePhoto || !accountsOn()) return undefined;
  try {
    const buf = await accountPhoto.fileFor(accountsAdmin(), req.user.id); if (!buf) return undefined;
    const key = crypto.createHash("sha1").update(buf).digest("hex");
    if (!photoCache.has(key)) { if (photoCache.size > 40) photoCache.clear(); const data = buf.toString("base64"); photoCache.set(key, { data, type: "image/jpeg", ...(await photoLooks.looks(data)) }); }
    return photoCache.get(key);
  } catch (e) { console.error("[master] photo:", e.message); return undefined; }
}
const standoutFrom = async (req, cv) => ({ ...masterCv.forStandout(cv), photo: await masterPhoto(req, cv) });
function needAccount(req, res) {
  if (accountsOn() && req.user && req.sb) return true;
  res.status(401).json({ error: "Please sign in to use your master CV.", signIn: "/account/?next=" + encodeURIComponent("/account/me.html") });
  return false;
}
async function loadMaster(req) {
  const { data, error } = await req.sb.from("master_cvs").select("data, updated_at").eq("user_id", req.user.id);
  if (error) throw new Error(error.message);
  return data && data[0] ? { cv: masterCv.normalise(data[0].data), updatedAt: data[0].updated_at } : null;
}
// "Apply with my Com’mon People CV" for jobs on agencies' job pages (lib/applyLink.js).
require("./lib/applyLink").mount(app, { accountsOn, loadMaster, masterCv, sanitizeForOutput, buildDocx, byId, recordConfirmation });

// ─── Job Finder (lib/findjobs.js) ───────────────────────────────────────────
// Signed-in people only, because the match is against the CV in their account.
const findjobs = require("./lib/findjobs");
// Hidden from everyone until FIND_JOBS is on, except in a browser that has opened the private link.
const findOn = (req) => findjobs.on() || !!(req.session && req.session.tryJobs && findjobs.boards().length);
app.get("/job-finder/try/:key", (req, res) => {
  if (!findjobs.tryKey(req.params.key)) return res.redirect(302, "/job-finder.html");
  req.session.tryJobs = true; req.session.save(() => res.redirect(302, "/job-finder.html"));
});
// Are the boards answering? Only public adverts come back, and only to the private link.
app.get("/job-finder/check/:key", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!findjobs.tryKey(req.params.key)) return res.status(404).json({ error: "Not found" });
  if (!findRoom("check")) return res.status(429).json({ error: "Too many checks this hour." });
  try { const { jobs, quiet } = await findjobs.gather(findjobs.ask({ titles: req.query.titles, town: req.query.town, miles: req.query.miles, apprenticeships: true })); res.json({ boards: findjobs.boards().map((b) => b.name), quiet, total: jobs.length, jobs: jobs.slice(0, 12).map(findjobs.show), ...(quiet.length ? { why: await findjobs.why() } : {}) }); }
  catch (e) { res.status(400).json({ error: e.message }); }
});
const findNeed = (req, res, next) => {
  if (!findOn(req)) return res.status(404).json({ error: "Job Finder isn't open yet." });
  if (!accountsOn() || !req.user || !req.sb) return res.status(401).json({ error: "Sign in to your free Com’mon People account, so we can match jobs to your CV.", signIn: "/account/?next=" + encodeURIComponent("/job-finder.html") });
  next();
};
// The CV we match against: their master CV, or else the last one they made for a job.
async function cvToMatch(req) {
  const m = await loadMaster(req).catch(() => null);
  if (m && (m.cv.experience || []).length) return { text: masterCv.toText(m.cv), from: "your master CV", at: m.updatedAt, town: ((m.cv.header || {}).contacts || {}).location || "" };
  const { data } = await req.sb.from("job_hunt").select("title,cv_text,updated_at").eq("user_id", req.user.id).order("updated_at", { ascending: false }).limit(20);
  const j = (data || []).find((x) => String(x.cv_text || "").length > 200);
  if (j) return { text: j.cv_text, from: `the CV you wrote${j.title ? ` for ${j.title}` : ""}`, at: j.updated_at, town: "" };
  return null;
}
const findRuns = new Map(); // how many searches each person has run this hour
const findRoom = (id) => { const t = Date.now(), list = (findRuns.get(id) || []).filter((x) => t - x < 3600e3); if (findRuns.size > 5000) findRuns.clear(); findRuns.set(id, [...list, t]); return list.length < 15; };
app.get("/api/job-finder", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!findOn(req)) return res.json({ on: false });
  const signedIn = !!(accountsOn() && req.user && req.sb);
  const cv = signedIn ? await cvToMatch(req).catch(() => null) : null;
  const boards = findjobs.demo() ? ["Reed", "Adzuna", "Find an apprenticeship"] : findjobs.boards().map((b) => b.name);
  res.json({ on: true, testing: !findjobs.on(), demo: findjobs.demo(), signedIn, boards, aiOff: aiLevel.levelOf(req) === "off", cv: cv ? { from: cv.from, at: cv.at, town: String(cv.town).split(",")[0].replace(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i, "").trim().slice(0, 60) } : null });
});
const findMatch = (req, s, cv) => new Promise((ok, no) => { const next = s.jobs.filter((j) => !j.rows && !j.tried).slice(0, findjobs.BATCH); next.forEach((j) => (j.tried = true)); masterShield(req, [cv.text], () => findjobs.match(next, cv.text).then(ok, no)); });
const findOut = (s, id) => ({ ok: true, id, total: s.jobs.length, left: s.jobs.filter((j) => !j.tried).length, quiet: s.quiet, from: s.from, jobs: [...s.jobs].sort((a, b) => ((b.spot || 2) - (a.spot || 2)) || (b.order == null ? -1 : b.order) - (a.order == null ? -1 : a.order)).map(findjobs.show) });
app.post("/api/job-finder/search", findNeed, async (req, res) => {
  let q; try { q = findjobs.ask(req.body); } catch (e) { return res.status(400).json({ error: e.message }); }
  if (!findRoom(req.user.id)) return res.status(429).json({ error: "That's a lot of searching for one hour. Have a break, then come back to it." });
  const jobId = startJob(req, async () => {
    const [{ jobs, quiet }, cv] = await Promise.all([findjobs.gather(q), cvToMatch(req)]);
    const s = { jobs: findjobs.firstLook(jobs, cv ? cv.text : "", q.titles).slice(0, 80), quiet, from: cv ? cv.from : "" };
    if (cv && s.jobs.length && aiLevel.levelOf(req) !== "off") await findMatch(req, s, cv);
    return findOut(s, findjobs.keep(req.user.id, s));
  }, { keep: false });
  res.status(202).json({ jobId });
});
app.post("/api/job-finder/more", findNeed, (req, res) => {
  const s = findjobs.kepts(req.user.id, (req.body || {}).id);
  if (!s) return res.status(410).json({ error: "That search has timed out. Run it again and it'll be fresh." });
  if (!aiLevel.gate(req, res, "core", "", GUIDE_CV)) return;
  const jobId = startJob(req, async () => { const cv = await cvToMatch(req); if (cv) await findMatch(req, s, cv); return findOut(s, req.body.id); }, { keep: false });
  res.status(202).json({ jobId });
});
// Keep one: it goes in Your job hunt, with the whole advert, ready for CV Rewrite.
app.post("/api/job-finder/save", findNeed, async (req, res) => {
  const s = findjobs.kepts(req.user.id, (req.body || {}).id), j = s && s.jobs.find((x) => x.id === req.body.job);
  if (!j) return res.status(410).json({ error: "That search has timed out. Run it again and it'll be fresh." });
  if (j.saved) return res.json({ ok: true, id: j.saved, full: !j.short || !!j.whole });
  const row = { user_id: req.user.id, title: j.title.slice(0, 200), company: (j.company || "").slice(0, 200), advert: `${j.title}\n${j.company || ""}\n${j.town || ""}\n\n${j.about || ""}\n\nAdvert: ${j.url}`.slice(0, 30000) };
  const { data, error } = await req.sb.from("job_hunt").insert(row).select("id").single();
  if (error || !data) { console.error("[findjobs] save:", error && error.message); return res.status(500).json({ error: "We couldn't save that one. Please try again." }); }
  j.saved = data.id;
  res.json({ ok: true, id: data.id, full: !j.short || !!j.whole });
});
app.get(["/job-finder", "/jobfinder"], (req, res) => res.redirect(302, "/job-finder.html"));
app.get("/find-a-job", (req, res) => res.redirect(302, "/find-a-job.html"));
app.get("/pitch-video", (req, res) => res.redirect(302, "/pitch-video.html"));
app.get(["/jobseekers", "/job-seekers"], (req, res) => res.redirect(302, "/jobseekers.html"));

const masterFail = (res, e, what) => {
  console.error(`[master] ${what}:`, e.message);
  res.status(500).json({ error: "Something went wrong there. Your work is still on this page, so please try again in a moment." });
};

// Does it say enough? The same standards as CV Rewrite, without the two that need
// a job advert. Each thin part says which step to go to.
function masterStandards(cv) {
  const step = { jobs: "experience", skills: "strengths", enough: "experience", finished: "experience" };
  const r = standards.check(sanitizeForOutput(masterCv.forStandout(cv)), {});
  return r.items.filter((x) => step[x.id]).map((x) => ({ ok: x.ok, title: x.title, text: x.text, fix: x.fix.map((f) => [f.label, f.ask].filter(Boolean).join(": ")).slice(0, 3), step: step[x.id] }));
}
// ---- a private link to the Live CV (accounts/livelink.js) ----
const masterLink = async (req) => { try { const r = await livelink.find(req, { source: "master" }); return r && r.on_cv ? livelink.urlOf(BASE, r.id) : ""; } catch (_) { return ""; } };
// Switched off in their account since? Then it comes off the CV and letter too,
// so nobody sends out a dead link. If we can't tell, it's left as it was.
async function stillThere(req, st) {
  if (!st.live) return null;
  try { const r = await livelink.find(req, { id: st.live.id }); if (!r) st.live = null; else st.live.onCv = r.on_cv; return r; } catch (_) { return null; }
}
const linkRev = (st) => `${st.cvVersion || 0}.${st.cvRev || 0}`;
app.get("/api/live-link", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!accountsOn()) return res.json({ available: false });
  if (!req.user || !req.sb) return res.json({ available: true, signedIn: false });
  try {
    const st = S(req), m = req.query.from === "master";
    if (m) {
      const r = await livelink.find(req, { source: "master" }), mine = r && await loadMaster(req);
      return res.json({ available: true, signedIn: true, link: r ? { ...livelink.show(BASE, r), old: !!mine && String(mine.updatedAt || "") !== r.rev } : null });
    }
    await livelink.list(req); // answers "not switched on yet" if it isn't
    const r = await stillThere(req, st);
    res.json({ available: true, signedIn: true, link: r ? { ...livelink.show(BASE, r), old: linkRev(st) !== r.rev } : null });
  } catch (e) {
    if (e.setup) return res.json({ available: false });
    console.error("[livelink] state:", e.message); res.status(500).json({ error: "We couldn't check your private link just now." });
  }
});
app.post("/api/live-link", async (req, res) => {
  if (!req.is("application/json")) return res.status(415).json({ error: "Please send JSON." });
  if (!accountsOn() || !req.user || !req.sb) return res.status(401).json({ error: "Please sign in first, so you can switch your link off whenever you like." });
  const b = req.body || {}, m = b.from === "master", st = S(req);
  if (b.confirmed !== true) return res.status(400).json({ error: CONFIRM_NEEDED });
  try {
    let cv, title, rev, was;
    if (m) {
      const mine = await loadMaster(req);
      if (!mine || !masterCv.hasContent(mine.cv)) return res.status(400).json({ error: "There's nothing in your master CV yet. Add a few details first." });
      cv = await standoutFrom(req, { ...mine.cv, usePhoto: b.photo === true }); title = "My master CV"; rev = String(mine.updatedAt || "");
      was = await livelink.find(req, { source: "master" });
      await recordConfirmation(req, "master", mine.updatedAt || "");
    } else {
      if (!st.cv) return res.status(400).json({ error: "Write your CV first." });
      was = await stillThere(req, st);
      cv = baseCv(st); rev = linkRev(st);
      title = theJob.of(st).title || "A CV from CV Rewrite";
      await recordConfirmation(req, "cv");
    }
    const row = await livelink.put(req, { was, cv: sanitizeForOutput(cv), source: m ? "master" : "cv", title, rev, phone: b.phone === true, photo: b.photo === true });
    if (!m) st.live = { id: row.id, onCv: row.on_cv };
    res.json({ ok: true, link: { ...livelink.show(BASE, row), old: false } });
  } catch (e) {
    if (!e.status) console.error("[livelink] make:", e.message);
    res.status(e.status || 500).json({ error: e.status ? e.message : "We couldn't make your link just now. Please try again." });
  }
});
app.get("/api/master", async (req, res) => {
  if (!needAccount(req, res)) return;
  try {
    const m = await loadMaster(req);
    const cv = m ? m.cv : masterCv.normalise({});
    res.set("Cache-Control", "no-store");
    res.json({ cv, saved: !!m, updatedAt: m ? m.updatedAt : null, progress: masterCv.progress(cv), behaviours: require("./lib/behaviours").catalogue(),
      designs: designs.map((d) => ({ id: d.id, name: d.name, category: d.category, description: d.description })),
      designerTemplates: DESIGNER_TEMPLATES.filter((d) => !isStandout(d.id)).map((d) => ({ id: d.id, name: d.name, category: d.category, description: d.description })),
      standoutTemplates: STANDOUT_TEMPLATES.map((d) => ({ id: d.id, name: d.name, category: d.category, description: d.description })),
      valuePicks: values.PICKS, quoteMax: testimonials.MAX,
      standards: masterStandards(cv),
      freshTemplates: fresh.FRESH_TEMPLATES.map((d) => ({ id: d.id, name: d.name, category: d.category, description: d.description })),
      writeUp: aiHasKey(),
      voice: !!process.env.OPENAI_API_KEY,
      banned: cliches.BANNED_PHRASES,
      journeys: journeys.forPage(),
      health: healthCheck.check(cv) });
  } catch (e) { masterFail(res, e, "load"); }
});

// My profile on the account page, in the Live CV look (lib/profileLive.js).
// Built from the CV in their account; nothing new is written.
const profileLive = require("./lib/profileLive");
app.get("/api/profile-view", async (req, res) => {
  if (!needAccount(req, res)) return;
  try {
    const [m, reg] = await Promise.all([loadMaster(req), loadReg(req).catch(() => null)]);
    res.set("Cache-Control", "no-store");
    const v = !m || !masterCv.hasContent(m.cv) ? profileLive.view({}) : profileLive.view(sanitizeForOutput(masterCv.forStandout(m.cv)));
    // Their registration profile, with whether they've checked it (draft until they have).
    v.registration = reg && reg.profile ? { profile: reg.profile, checked: reg.checked, checkedAt: reg.checkedAt, started: true }
      : { started: !!(reg && Object.keys(reg.answers || {}).length) };
    res.json(v);
  } catch (e) { masterFail(res, e, "load"); }
});

// The registration interview (lib/registration.js). Kept in the person's own
// private folder as registration.json, so deleting the account deletes it.
// Only the story answers ever reach the AI, with their details hidden.
const registration = require("./lib/registration");
const REG_BUCKET = "documents";
const regPath = (req) => `${req.user.id}/registration.json`;
async function loadReg(req) {
  const { data, error } = await req.sb.storage.from(REG_BUCKET).download(regPath(req));
  if (error || !data) return null;
  try { return registration.normalise(JSON.parse(await data.text())); } catch (_) { return null; }
}
async function saveReg(req, state) {
  const body = Buffer.from(JSON.stringify(state));
  await req.sb.storage.from(REG_BUCKET).remove([regPath(req)]).catch(() => {});
  const { error } = await req.sb.storage.from(REG_BUCKET).upload(regPath(req), body, { contentType: "text/plain", upsert: false });
  if (error) throw new Error(error.message);
}
// Like masterShield, plus the name on their account, which may not be on a CV yet.
async function regShield(req, texts, fn) {
  let h = {}, name = "";
  try { const m = await loadMaster(req); h = (m && m.cv.header) || {}; } catch (_) { /* shield what we can */ }
  try { const { data } = await req.sb.from("profiles").select("full_name").eq("id", req.user.id).maybeSingle(); name = (data && data.full_name) || ""; } catch (_) { /* shield what we can */ }
  const c = h.contacts || {};
  return identityShield.run(() => ({
    texts: (texts || []).filter(Boolean),
    names: [h.name, name].filter(Boolean),
    emails: [c.email, req.user && req.user.email].filter(Boolean),
    phones: [c.phone].filter(Boolean),
    links: [h.linkedin, h.portfolio, h.introVideo].filter(Boolean),
  }), fn);
}
app.get("/api/registration", async (req, res) => {
  if (!needAccount(req, res)) return;
  try {
    res.set("Cache-Control", "no-store");
    res.json({ questions: registration.QUESTIONS, state: await loadReg(req), aiLevel: aiLevel.levelOf(req), writeUp: aiHasKey() });
  } catch (e) { masterFail(res, e, "load"); }
});
app.post("/api/registration", async (req, res) => {
  if (!needAccount(req, res)) return;
  if (!req.is("application/json")) return res.status(415).json({ error: "Please send JSON." });
  try {
    const state = registration.normalise(req.body && req.body.state);
    if (state.checked && !(req.body.state && req.body.state.checkedAt)) state.checkedAt = new Date().toISOString();
    await saveReg(req, state);
    res.json({ ok: true, state });
  } catch (e) { masterFail(res, e, "save"); }
});
app.post("/api/registration/write", async (req, res) => {
  if (!needAccount(req, res)) return;
  if (!aiLevel.gate(req, res, "core", "", GUIDE_CV)) return;
  if (!req.is("application/json")) return res.status(415).json({ error: "Please send JSON." });
  if (!aiHasKey()) return res.status(503).json({ error: "The AI isn't available just now. You can still answer the questions and write your profile yourself." });
  if (!writeAllowed(req.user.id)) return res.status(429).json({ error: "You've done a lot today. Have a go at writing it yourself, and try again tomorrow." });
  const b = req.body || {};
  const run = (texts, work) => new Promise((resolve, reject) => { regShield(req, texts, () => work().then(resolve, reject)); });
  try {
    if (b.task === "followup") {
      // Story questions only: practical answers (pay, where, hours) never go to the AI.
      const q = registration.QUESTIONS.find((x) => x.id === String(b.questionId || ""));
      if (!q || q.kind !== "story") return res.json({ ok: true, heard: [], followUp: "" });
      const answer = String(b.answer || "").slice(0, 2500);
      const out = await run([answer], () => masterWriter.followUp({ question: q.q, answer, journey: "", context: "This is a registration interview with a recruitment service." }));
      return res.json({ ok: true, ...out });
    }
    if (b.task === "fromDocs") {
      const state = (await loadReg(req)) || registration.normalise({});
      const sources = await profileSources(req);
      const out = await run([...sources.map((x) => x.text), registration.storyText(state)], () => registration.fromDocs(state, sources));
      return res.json({ ok: true, profile: out, used: sources.map((x) => x.label) });
    }
    if (b.task === "draft") {
      const state = await loadReg(req);
      if (!state) return res.status(400).json({ error: "Answer a few of the questions first, then we can write your profile." });
      const out = await run([registration.storyText(state)], () => registration.draft(state));
      return res.json({ ok: true, profile: out });
    }
    res.status(400).json({ error: "Unknown request." });
  } catch (e) {
    if (e.status && e.status < 500) return res.status(e.status).json({ error: e.message });
    console.error("[registration] write:", e.message);
    res.status(502).json({ error: e.status === 502 ? e.message : "We couldn't do that just now. Please try again in a moment." });
  }
});
app.get("/registration", (req, res) => res.redirect(302, "/registration.html"));

// ---------- the Talent Showcase (lib/showcaseLink.js; Neil, 19 Dec 2026) ----------
// Off unless SHOWCASE=on. Their choice is kept in their private folder as
// showcase.json, so deleting the account deletes it (and takes their card down).
const showcaseLink = require("./lib/showcaseLink");
const scPath = (uid) => `${uid}/showcase.json`;
const showcaseTidy = require("./lib/showcaseTidy");
const ADULT_DAYS = showcaseTidy.DAYS;
async function scLoad(sb, uid) {
  const { data, error } = await sb.storage.from(REG_BUCKET).download(scPath(uid));
  if (error || !data) return null;
  try { return JSON.parse(await data.text()); } catch (_) { return null; }
}
async function scSave(sb, uid, state) {
  await sb.storage.from(REG_BUCKET).remove([scPath(uid)]).catch(() => {});
  if (!state) return;
  const { error } = await sb.storage.from(REG_BUCKET).upload(scPath(uid), Buffer.from(JSON.stringify(state)), { contentType: "text/plain", upsert: false });
  if (error) throw new Error(error.message);
}
// They've just been sent to the agency side. If we can't write that down here, take them
// back out, so nobody is in the showcase without their account knowing.
async function scKeep(sb, uid, state) {
  try { await scSave(sb, uid, state); }
  catch (e) { await showcaseLink.leave(uid).catch((e2) => console.error("[showcase] undo join:", e2.message)); throw e; }
}
const scHash = (t) => crypto.createHash("sha256").update(String(t)).digest("hex");
// What goes to the agency: their name and sign-in email (so the recruiter can
// ask for their OK), where and what they're looking for, and the profile they checked.
async function scPayload(req, reg) {
  let name = "";
  try { const { data } = await req.sb.from("profiles").select("full_name").eq("id", req.user.id).maybeSingle(); name = (data && data.full_name) || ""; } catch (_) { /* try the CV */ }
  if (!name) { try { const m = await loadMaster(req); name = (m && m.cv.header && m.cv.header.name) || ""; } catch (_) { /* none */ } }
  const lf = (reg.profile && reg.profile.lookingFor) || {};
  return { name: String(name).trim().slice(0, 120), email: req.user.email, where: lf.where || reg.answers.where || "", roles: lf.roles || reg.answers.roles || "", profile: showcaseLink.profileText(reg.profile) };
}
app.get("/api/showcase", async (req, res) => {
  if (!needAccount(req, res)) return;
  res.set("Cache-Control", "no-store");
  if (!showcaseLink.enabled()) return res.json({ open: false });
  try {
    let [reg, st] = await Promise.all([loadReg(req).catch(() => null), scLoad(req.sb, req.user.id)]);
    // Their trusted adult didn't answer in time: the details go now, not at the next round.
    if (showcaseTidy.runOut(st)) { st = showcaseTidy.lapsed(); await scSave(req.sb, req.user.id, st); }
    const out = { open: true, ready: !!(reg && reg.profile && reg.checked), hasWhere: !!(reg && ((reg.profile && reg.profile.lookingFor && reg.profile.lookingFor.where) || reg.answers.where)), joined: !!(st && st.joinedAt), adultPending: !!(st && st.adult && !st.adult.okAt), adultName: st && st.adult ? st.adult.name : null, adultLapsed: !!(st && st.adultLapsedAt) };
    if (out.joined) {
      try { out.remote = await showcaseLink.status(req.user.id); } catch (_) { out.remote = null; }
    }
    res.json(out);
  } catch (e) { masterFail(res, e, "load"); }
});
app.post("/api/showcase/join", async (req, res) => {
  if (!needAccount(req, res)) return;
  if (!req.is("application/json")) return res.status(415).json({ error: "Please send JSON." });
  if (!showcaseLink.enabled()) return res.status(404).json({ error: "The showcase isn't open yet." });
  const b = req.body || {};
  if (b.agree !== true) return res.status(400).json({ error: "Tick to say you've read how the showcase works." });
  if (b.over18 !== true && b.over18 !== false) return res.status(400).json({ error: "Tell us whether you're 18 or over." });
  try {
    const reg = await loadReg(req);
    if (!reg || !reg.profile || !reg.checked) return res.status(400).json({ error: "Check and approve your registration profile first. It's what your recruiter reads before meeting you." });
    const payload = await scPayload(req, reg);
    if (!payload.name) return res.status(400).json({ error: "Add your name to your account or your CV first, so your recruiter knows who they're meeting." });
    if (!payload.where) return res.status(400).json({ error: "Say where you'd like to work in your registration profile, so we can match you with an agency near you." });
    if (b.over18) {
      const remote = await showcaseLink.join(req.user.id, payload);
      await scKeep(req.sb, req.user.id, { joinedAt: new Date().toISOString(), under18: false });
      return res.json({ ok: true, joined: true, remote });
    }
    // 16 or 17: a trusted adult says yes first, by email.
    const adultName = String(b.adultName || "").trim().slice(0, 120), adultEmail = String(b.adultEmail || "").trim().toLowerCase().slice(0, 200);
    if (!adultName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adultEmail)) return res.status(400).json({ error: "Add your trusted adult's name and email address." });
    if (adultEmail === String(req.user.email || "").toLowerCase()) return res.status(400).json({ error: "Your trusted adult needs their own email address, not yours." });
    const secret = crypto.randomBytes(24).toString("base64url");
    const admin = accountsAdmin();
    if (!admin) return res.status(503).json({ error: "We can't ask your trusted adult just now. Please try again later." });
    await showcaseTidy.asked(admin, req.user.id); // so their details go if they don't answer
    const token = `${Buffer.from(req.user.id).toString("base64url")}.${secret}`;
    await scSave(req.sb, req.user.id, { under18: true, payload, adult: { name: adultName, email: adultEmail, sitIn: !!b.sitIn, tokenHash: scHash(secret), askedAt: new Date().toISOString(), okAt: null } });
    await email.sendShowcaseAdult({ to: adultEmail, adultName, seekerName: payload.name.split(" ")[0], link: `${BASE}/showcase-adult.html?t=${encodeURIComponent(token)}` });
    res.json({ ok: true, adultPending: true });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    masterFail(res, e, "save");
  }
});
app.post("/api/showcase/leave", async (req, res) => {
  if (!needAccount(req, res)) return;
  if (!req.is("application/json")) return res.status(415).json({ error: "Please send JSON." });
  try {
    let out = { left: true, agencyKeeps: false };
    if (showcaseLink.linked()) out = await showcaseLink.leave(req.user.id);
    await scSave(req.sb, req.user.id, null);
    res.json({ ok: true, ...out });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    masterFail(res, e, "save");
  }
});
// The trusted adult's page: shows what they're agreeing to; only a person
// pressing Yes counts (email scanners open links).
async function scAdult(t) {
  const admin = accountsAdmin();
  const [u, secret] = String(t || "").split(".");
  if (!admin || !u || !secret) return null;
  let uid; try { uid = Buffer.from(u, "base64url").toString("utf8"); } catch (_) { return null; }
  if (!/^[0-9a-f-]{36}$/i.test(uid)) return null;
  const st = await scLoad(admin, uid);
  if (!st || !st.adult || !st.adult.tokenHash) return null;
  const a = Buffer.from(st.adult.tokenHash), b = Buffer.from(scHash(secret));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  if (!st.adult.okAt && Date.now() - Date.parse(st.adult.askedAt) > ADULT_DAYS * 864e5) return { expired: true };
  return { admin, uid, st };
}
app.get("/api/showcase/adult", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!showcaseLink.enabled()) return res.status(404).json({ error: "The showcase isn't open yet." });
  const x = await scAdult(req.query.t).catch(() => null);
  if (!x) return res.status(404).json({ error: "This link doesn't work. It may have been replaced by a newer one." });
  if (x.expired) return res.status(410).json({ error: "This link has run out. Ask them to send you a new one from their account." });
  // The adult can read the profile and watch any clips saved to the account, to
  // check nothing in shot shows where the young person lives or studies.
  const accClips = require("./accounts/clips");
  const saved = x.st.adult.okAt ? [] : await accClips.listFor(x.admin, x.uid).catch(() => []);
  res.json({ seeker: ((x.st.payload && x.st.payload.name) || "").split(" ")[0], adult: x.st.adult.name, sitIn: !!x.st.adult.sitIn, done: !!x.st.adult.okAt,
    profile: x.st.adult.okAt ? "" : ((x.st.payload && x.st.payload.profile) || ""), clips: saved.map((c) => c.part) });
});
app.get("/api/showcase/adult/clip/:part", async (req, res) => {
  if (!showcaseLink.enabled()) return res.status(404).end();
  const x = await scAdult(req.query.t).catch(() => null);
  if (!x || x.expired || x.st.adult.okAt) return res.status(404).end();
  const accClips = require("./accounts/clips");
  const c = (await accClips.listFor(x.admin, x.uid).catch(() => [])).find((y) => y.part === req.params.part);
  if (!c) return res.status(404).end();
  const { data } = await x.admin.storage.from(REG_BUCKET).download(accClips.pathFor(x.uid, c.part, c.ext)).catch(() => ({}));
  if (!data) return res.status(404).end();
  res.set({ "Cache-Control": "private, no-store", "Content-Type": c.ext === "mp4" ? "video/mp4" : "video/webm" });
  res.send(Buffer.from(await data.arrayBuffer()));
});
app.post("/api/showcase/adult", async (req, res) => {
  if (!req.is("application/json")) return res.status(415).json({ error: "Please send JSON." });
  if (!showcaseLink.enabled()) return res.status(404).json({ error: "The showcase isn't open yet." });
  if (req.body.yes !== true) return res.status(400).json({ error: "Tick to say yes." });
  try {
    const x = await scAdult(req.body.t);
    if (!x) return res.status(404).json({ error: "This link doesn't work. It may have been replaced by a newer one." });
    if (x.expired) return res.status(410).json({ error: "This link has run out. Ask them to send you a new one from their account." });
    if (x.st.adult.okAt) return res.json({ ok: true, already: true });
    const okAt = Date.now();
    const adult = { name: x.st.adult.name, email: x.st.adult.email, okAt, sitIn: req.body.sitIn === true || !!x.st.adult.sitIn };
    await showcaseLink.join(x.uid, { ...x.st.payload, under18: true, adult });
    await scKeep(x.admin, x.uid, { joinedAt: new Date(okAt).toISOString(), under18: true, adult: { name: adult.name, email: adult.email, sitIn: adult.sitIn, okAt: new Date(okAt).toISOString() } });
    res.json({ ok: true });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error("[showcase] adult:", e.message);
    res.status(500).json({ error: "Something went wrong. Please try again in a minute." });
  }
});


// "My CV" on My profile (Neil, 19 Dec 2026): their current CV, with Update and
// Remove. Never shown on the profile itself; it's read to build the profile.
// Kept in their own private folder: the file, its text, and when it was added.
const MYCV_EXT = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
const myCvPath = (req, x) => `${req.user.id}/my-cv.${x}`;
async function myCvMeta(req) {
  const { data } = await req.sb.storage.from(REG_BUCKET).download(myCvPath(req, "json"));
  if (!data) return null;
  try { return JSON.parse(await data.text()); } catch (_) { return null; }
}
async function myCvText(req) {
  const { data } = await req.sb.storage.from(REG_BUCKET).download(myCvPath(req, "txt"));
  return data ? (await data.text()).slice(0, 30000) : "";
}
app.get("/api/my-cv", async (req, res) => {
  if (!needAccount(req, res)) return;
  const m = await myCvMeta(req).catch(() => null);
  res.set("Cache-Control", "no-store");
  res.json(m ? { has: true, fileName: m.fileName, addedAt: m.addedAt } : { has: false });
});
app.post("/api/my-cv", (req, res, next) => (needAccount(req, res) ? next() : null), upload.single("cv"), async (req, res) => {
  const f = req.file;
  const drop = () => { if (f) try { fs.unlinkSync(f.path); } catch (_) {} };
  try {
    if (!f) return res.status(400).json({ error: "Please choose your CV file." });
    const ext = /\.pdf$/i.test(f.originalname) ? "pdf" : /\.docx$/i.test(f.originalname) ? "docx" : "";
    if (!ext) { drop(); return res.status(400).json({ error: "Please use a Word (.docx) or PDF file." }); }
    // Reading the file is its own step, so a file we can't read says so,
    // instead of the vague "couldn't save" message (Neil, 20 Dec 2026).
    // Take a copy of the file first: reading its words deletes the upload
    // from disk straight away (our no-retention rule), so it must be in
    // memory before that happens. (Found 20 Dec 2026: ENOENT on save.)
    const buf = fs.readFileSync(f.path);
    let text = "";
    try { text = String(await extract.fromFile(f.path, f.mimetype, f.originalname) || "").trim(); }
    catch (e) { drop(); console.error("[my-cv] read:", e.message); return res.status(400).json({ error: "We couldn't read that file. Try saving it again as a Word (.docx) or PDF and adding it again." }); }
    if (text.split(/\s+/).length < 50) { drop(); return res.status(400).json({ error: "We couldn't read enough words from that file. If it's a scanned PDF, try the Word version instead." }); }
    drop();
    const meta = { fileName: String(f.originalname || `my-cv.${ext}`).replace(/[^\w.\- ]+/g, "_").slice(0, 120), ext, addedAt: new Date().toISOString() };
    const files = [[myCvPath(req, ext), buf, MYCV_EXT[ext]], [myCvPath(req, "txt"), Buffer.from(text.slice(0, 60000)), "text/plain"], [myCvPath(req, "json"), Buffer.from(JSON.stringify(meta)), "text/plain"]];
    const other = myCvPath(req, ext === "pdf" ? "docx" : "pdf");
    // Saved with the server's own key, like the profile photo and clips, so
    // the storage rules on replacing a file can't block an update. The path
    // is always built from the signed-in person's own id, never from the page.
    const admin = accountsAdmin();
    if (admin) {
      const bucket = admin.storage.from(REG_BUCKET);
      for (const [path, body, type] of files) {
        const { error } = await bucket.upload(path, body, { contentType: type, upsert: true }); // admin
        if (error) throw new Error(`${path.split("/").pop()}: ${error.message}`);
      }
      await bucket.remove([other]).catch(() => {});
    } else {
      const bucket = req.sb.storage.from(REG_BUCKET);
      const gone = await bucket.remove([myCvPath(req, "pdf"), myCvPath(req, "docx"), myCvPath(req, "txt"), myCvPath(req, "json")]).catch((e) => ({ error: e }));
      if (gone && gone.error) console.error("[my-cv] clear old:", gone.error.message || gone.error);
      for (const [path, body, type] of files) {
        const { error } = await bucket.upload(path, body, { contentType: type, upsert: false });
        if (error) throw new Error(`${path.split("/").pop()}: ${error.message}`);
      }
    }
    res.json({ ok: true, has: true, fileName: meta.fileName, addedAt: meta.addedAt, message: "Your CV is saved. Only you can see it." });
  } catch (e) { drop(); console.error("[my-cv] upload:", e.message); res.status(500).json({ error: "We couldn't save your CV just now. Please try again." }); }
});
app.get("/api/my-cv/file", async (req, res) => {
  if (!needAccount(req, res)) return;
  const m = await myCvMeta(req).catch(() => null);
  if (!m || !MYCV_EXT[m.ext]) return res.status(404).end();
  const { data } = await req.sb.storage.from(REG_BUCKET).download(myCvPath(req, m.ext));
  if (!data) return res.status(404).end();
  res.set({ "Cache-Control": "private, no-store", "Content-Type": MYCV_EXT[m.ext], "Content-Disposition": `attachment; filename="${m.fileName}"` });
  res.send(Buffer.from(await data.arrayBuffer()));
});
app.post("/api/my-cv/delete", async (req, res) => {
  if (!needAccount(req, res)) return;
  const store = (accountsAdmin() || req.sb).storage.from(REG_BUCKET);
  const { error } = await store.remove(["pdf", "docx", "txt", "json"].map((x) => myCvPath(req, x)));
  if (error) { console.error("[my-cv] delete:", error.message); return res.status(500).json({ error: "We couldn't remove it just now. Please try again." }); }
  res.json({ ok: true, has: false, message: "Your CV is removed." });
});

// ─── Ask the assistant (Neil, 20 Dec 2026) ────────────────────────────────────────
// Help using the tools, on every job seeker page. Full help and Essentials
// only; with Off the page shows the written guide and this is never called.
const askComquat = require("./lib/askComquat");
const askSeen = new Map(); // ip -> [times], last hour
app.get("/api/ask-comquat/guide", (req, res) => {
  res.set("Cache-Control", "public, max-age=600");
  res.json({ guide: askComquat.GUIDE.map(([topic, q, a]) => ({ topic, q, a })) });
});
app.post("/api/ask-comquat", async (req, res) => {
  if (!req.is("application/json")) return res.status(415).json({ error: "Please send JSON." });
  if (!aiLevel.gate(req, res, "core", "Ask the assistant")) return;
  const ip = req.ip || "?", now = Date.now();
  const times = (askSeen.get(ip) || []).filter((t) => now - t < 3600e3);
  if (times.length >= 40) return res.status(429).json({ error: "That's a lot of questions for one hour. Have a look at the written answers, or try again a bit later." });
  times.push(now); askSeen.set(ip, times);
  if (askSeen.size > 5000) askSeen.clear();
  if (!aiHasKey()) return res.status(503).json({ error: "The assistant is resting just now. The written answers below should help." });
  try {
    const reply = await askComquat.answer({ question: req.body.question, history: req.body.history, page: req.body.page });
    res.json({ ok: true, reply });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error("[ask-comquat]", e.message);
    res.status(500).json({ error: "Sorry, I couldn't answer just now. Try again in a minute, or have a look at the written answers." });
  }
});

// Everything in their account that can build a profile, labelled and dated.
const accountDocs = require("./accounts/documents");
async function profileSources(req) {
  const out = [];
  const meta = await myCvMeta(req).catch(() => null);
  if (meta) out.push({ label: "The CV they uploaded as their current CV", date: meta.addedAt, text: await myCvText(req).catch(() => "") });
  const m = await loadMaster(req).catch(() => null);
  if (m && masterCv.hasContent(m.cv)) out.push({ label: "Their CV Builder CV", date: m.updatedAt, text: masterCv.toText(m.cv) });
  const docs = await accountDocs.list(req).catch(() => []);
  for (const d of docs.filter((x) => x.kind === "profile").slice(0, 2)) {
    const row = await accountDocs.getOne(req, d.id).catch(() => null);
    const v = row && await accountDocs.viewOf(req, row).catch(() => null);
    if (v) out.push({ label: `A profile their recruiter wrote with them${d.job_title ? ` for ${d.job_title}` : ""}`, date: d.created_at, text: [v.headline, ...v.sections.map((s) => [s.heading, ...s.paras, ...s.items].join("\n"))].filter(Boolean).join("\n\n") });
  }
  // The two newest CVs saved from CV Rewrite.
  for (const d of docs.filter((x) => x.kind === "cv").slice(0, 2)) {
    const row = await accountDocs.getOne(req, d.id).catch(() => null);
    if (!row) continue;
    const ext = /pdf/.test(d.mime_type) ? ".pdf" : /word/.test(d.mime_type) ? ".docx" : ".txt";
    const tmp = path.join(__dirname, "tmp", `doc-${crypto.randomBytes(8).toString("hex")}${ext}`);
    try {
      fs.writeFileSync(tmp, await accountDocs.fileOf(req, row));
      const text = await extract.fromFile(tmp, d.mime_type, d.file_name);
      if (text) out.push({ label: `A CV they saved from CV Rewrite${d.job_title ? ` for ${d.job_title}` : ""}`, date: d.created_at, text });
    } catch (_) { /* skip a file we can't read */ } finally { try { fs.unlinkSync(tmp); } catch (_) {} }
  }
  return out;
}

app.post("/api/master", async (req, res) => {
  if (!needAccount(req, res)) return;
  if (!req.is("application/json")) return res.status(415).json({ error: "Please send JSON." });
  try {
    const cv = masterCv.normalise(req.body && req.body.cv);
    const now = new Date().toISOString();
    const { data, error } = await req.sb.from("master_cvs").update({ data: cv, updated_at: now }).eq("user_id", req.user.id).select("user_id");
    if (error) throw new Error(error.message);
    if (!data || !data.length) {
      const { error: e2 } = await req.sb.from("master_cvs").insert({ user_id: req.user.id, data: cv, updated_at: now });
      if (e2) throw new Error(e2.message);
    }
    res.json({ ok: true, updatedAt: now, progress: masterCv.progress(cv), health: healthCheck.check(cv), standards: masterStandards(cv) });
  } catch (e) { masterFail(res, e, "save"); }
});

// Plain text, to drop into CV Rewrite's "paste your CV" box.
app.get("/api/master/text", async (req, res) => {
  if (!needAccount(req, res)) return;
  try {
    const m = await loadMaster(req);
    res.set("Cache-Control", "no-store");
    res.json({ text: m && masterCv.hasContent(m.cv) ? masterCv.toText(m.cv) : "", writingStyle: m ? m.cv.writingStyle : null, styleSample: m ? m.cv.styleSample || "" : "" });
  } catch (e) { masterFail(res, e, "text"); }
});

app.get("/api/master/download", async (req, res) => {
  if (!needAccount(req, res)) return;
  try {
    const m = await loadMaster(req);
    if (!m || !masterCv.hasContent(m.cv)) return res.status(400).json({ error: "There's nothing in your master CV yet. Add a few details first." });
    // Same rule as CV Rewrite: no file until they've ticked the "it's all true" box.
    if (req.query.confirmed !== "1") return res.status(400).json({ error: CONFIRM_NEEDED });
    await recordConfirmation(req, "master", m.updatedAt || "");
    const own = await masterLink(req);
    const clean = sanitizeForOutput(linked(masterCv.forOutput(m.cv), own));
    // Same designs and formats as CV Rewrite: Word/ATS templates (Word, PDF or
    // ATS-safe PDF) and Designer templates (PDF only).
    const reqId = String(req.query.design || "modern-minimal");
    const type = String(req.query.type || "docx").toLowerCase();
    const nameSafe = (clean.header.name || "My").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "_") || "My";
    let buf, ext, label;
    if (type === "live") {
      buf = Buffer.from(liveCv.renderLive(sanitizeForOutput(await standoutFrom(req, m.cv)))); ext = "html"; label = "Live";
    } else if (isStandout(reqId) && type === "pdf") {
      if (!weasyAvailable()) return res.status(503).json({ error: "The PDF isn't available just now. Please try Word instead." });
      const full = linked(await standoutFrom(req, m.cv), own);
      buf = (await sizing.fit(full, (STANDOUT_TEMPLATES.find((t) => t.id === reqId) || {}).pages || 3, (c) => renderHtmlPdf(renderStandout(sanitizeForOutput(c), reqId)), { auto: true })).buf; ext = "pdf"; label = reqId.replace(/^s-/, "");
    } else if (isStandout(reqId)) {
      // A Stand out design as Word, or ATS-safe: the plain, editable layout.
      const ats = type !== "docx", docx = await buildDocx(clean, byId("modern-minimal"), { ats });
      if (ats && !libreAvailable()) return res.status(503).json({ error: "The ATS-safe PDF isn't available just now. Please try Word instead." });
      buf = ats ? await docxToPdf(docx) : docx; ext = ats ? "pdf" : "docx"; label = ats ? "ATS" : "Word";
    } else if (fresh.isFresh(reqId) && (type === "pdf" || type === "")) {
      if (!weasyAvailable()) return res.status(503).json({ error: "The PDF isn't available just now. Please try Word instead." });
      buf = await renderHtmlPdf(fresh.renderFresh(linked(freshClean(m.cv), own), reqId)); ext = "pdf"; label = reqId.replace(/^f-/, "");
    } else if (fresh.isFresh(reqId)) {
      const ats = type === "ats" || type === "ats-pdf";
      const docx = await buildDocx(clean, byId(FRESH_WORD[reqId]), { ats });
      label = ats ? "ATS" : reqId.replace(/^f-/, "");
      if (type === "docx") { buf = docx; ext = "docx"; }
      else {
        if (!libreAvailable()) return res.status(503).json({ error: "The ATS-safe PDF isn't available just now. Please try Word instead." });
        buf = await docxToPdf(docx); ext = "pdf";
      }
    } else if (isDesigner(reqId)) {
      if (type === "docx") return res.status(400).json({ error: "Designer templates download as PDF. For an editable Word file, choose a Word template." });
      if (type === "ats" || type === "ats-pdf") {
        if (!libreAvailable()) return res.status(503).json({ error: "The ATS-safe PDF isn't available just now. Please try Word instead." });
        buf = await docxToPdf(await buildDocx(clean, byId("modern-minimal"), { ats: true })); ext = "pdf"; label = "ATS";
      } else {
        if (!weasyAvailable()) return res.status(503).json({ error: "Designer PDFs aren't available just now. Please pick a Word template." });
        buf = await renderHtmlPdf(renderDesignerHtml(clean, reqId)); ext = "pdf"; label = reqId;
      }
    } else {
      const design = byId(reqId) || byId("modern-minimal");
      const ats = type === "ats" || type === "ats-pdf";
      const docx = await buildDocx(clean, design, { ats });
      label = ats ? "ATS" : design.id;
      if (type === "docx") { buf = docx; ext = "docx"; }
      else {
        if (!libreAvailable()) return res.status(503).json({ error: "PDF isn't available just now. Please download Word instead." });
        buf = await docxToPdf(docx); ext = "pdf";
      }
    }
    const fileName = `${nameSafe}_Master_CV_${label}.${ext}`;
    const mime = { pdf: "application/pdf", html: "text/html" }[ext] || "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    res.setHeader("Content-Type", mime);
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    const saved = await req.saveDocument({
      kind: "cv", title: "Master CV", jobTitle: clean.header.targetRole || "",
      fileName, mimeType: mime, data: buf, sourceKey: docKey("master", m.cv, label, ext),
    });
    if (saved && saved.saved) res.setHeader("X-Comquat-Saved", "1");
    res.send(buf);
  } catch (e) { masterFail(res, e, "download"); }
});

// The live preview beside the builder: the Fresh design, exactly as the PDF
// will look, made from what's on the page right now (saved or not).
app.post("/api/master/preview", async (req, res) => {
  if (!needAccount(req, res)) return;
  if (!req.is("application/json")) return res.status(415).json({ error: "Please send JSON." });
  try {
    const cv = masterCv.normalise(req.body && req.body.cv);
    if (isStandout(String((req.body && req.body.design) || ""))) {
      res.set("Cache-Control", "no-store");
      return res.type("html").send(renderStandout(sanitizeForOutput(sizing.trim(await standoutFrom(req, cv), 0).cv), req.body.design, { screen: true }));
    }
    const id = fresh.isFresh(req.body && req.body.design) ? req.body.design : "f-sunrise";
    res.set("Cache-Control", "no-store");
    res.type("html").send(fresh.renderFresh(freshClean(cv), id, { forScreen: true }));
  } catch (e) { masterFail(res, e, "preview"); }
});

// "Write it up for me": their answers or their words about a job, written up
// in the style they picked. Only uses what they told us (lib/masterWriter.js).
const writeCounts = new Map();
function writeAllowed(userId) {
  const day = new Date().toISOString().slice(0, 10), key = userId + day;
  const n = (writeCounts.get(key) || 0) + 1;
  if (writeCounts.size > 5000) writeCounts.clear();
  writeCounts.set(key, n);
  return n <= 40;
}
// Captions for a practice video. Only the sound of the take arrives here,
// never the picture. It goes to OpenAI to be turned into timed words and the
// file is deleted straight after. Nothing is kept.
const captionUpload = multer({ dest: path.join(__dirname, "tmp"), limits: { fileSize: 20 * 1024 * 1024, files: 1 } });
app.post("/api/master/captions", (req, res, next) => (aiLevel.gate(req, res, "core", "", GUIDE_VIDEO) ? next() : null), (req, res, next) => captionUpload.single("audio")(req, res, (err) => {
  if (err) return res.status(413).json({ error: "That take is too long for captions. Keep it under three minutes." });
  next();
}), async (req, res) => {
  const drop = () => { if (req.file) try { fs.unlinkSync(req.file.path); } catch (_) {} };
  if (!needAccount(req, res)) return drop();
  if (!req.file) return res.status(400).json({ error: "No sound came through. Please try again." });
  if (!writeAllowed(req.user.id)) { drop(); return res.status(429).json({ error: "You've made a lot of captions today. Try again tomorrow." }); }
  try {
    const words = await transcribeWords(req.file.path, req.file.originalname, req.file.mimetype);
    if (!words.length) return res.status(422).json({ error: "We couldn't hear any words in that take. Check your microphone and try again." });
    res.json({ ok: true, words });
  } catch (e) {
    drop();
    console.error("[master] captions:", e.message);
    res.status(502).json({ error: "We couldn't make captions just now. Please try again in a moment." });
  }
});

app.post("/api/master/write", async (req, res) => {
  if (!needAccount(req, res)) return;
  {
    // Full help extras: suggested job roles and help with the pitch video.
    const t = String((req.body || {}).task || "");
    const extra = { roles: "Suggesting jobs your CV could suit", video: "Help planning your pitch video", videotext: "Help writing your pitch video words", videotiming: "Lining up your pitch video words" }[t];
    if (!aiLevel.gate(req, res, extra ? "extra" : "core", extra, GUIDE_CV)) return;
  }
  if (!req.is("application/json")) return res.status(415).json({ error: "Please send JSON." });
  if (!aiHasKey()) return res.status(503).json({ error: "Writing it up isn't available just now. You can still build it from your answers." });
  if (!writeAllowed(req.user.id)) return res.status(429).json({ error: "You've written up a lot today. Have a go at editing it yourself, and try again tomorrow." });
  const b = req.body || {};
  try {
    const style = String(b.style || ""), styleSample = String(b.styleSample || "").slice(0, 3000);
    const journey = journeys.isJourney(b.journey) ? b.journey : "";
    const run = (texts, work) => new Promise((resolve, reject) => { masterShield(req, texts, () => work().then(resolve, reject)); });
    if (b.task === "statement") {
      // Private answers (such as the hours someone needs) never leave the account.
      const answers = { ...(b.answers || {}) };
      for (const k of journeys.privateKeys(journey)) delete answers[k];
      const out = await run([b.current], () => masterWriter.statement({ answers, current: String(b.current || "").slice(0, 2500), targetRole: String(b.targetRole || "").slice(0, 120), style, styleSample, journey }));
      return res.json({ ok: true, ...out });
    }
    if (b.task === "job") {
      const out = await run([], () => masterWriter.job({ job: b.job || {}, style, styleSample }));
      return res.json({ ok: true, ...out });
    }
    if (b.task === "proof") {
      const out = await run([], () => masterWriter.proof({ strength: String(b.strength || ""), words: String(b.words || ""), style, styleSample }));
      return res.json({ ok: true, ...out });
    }
    if (b.task === "design") {
      // The headlines and tasks the Stand out designs are built from, written
      // from the saved CV and checked against it.
      const m = await loadMaster(req);
      if (!m) return res.status(400).json({ error: "Add a job or two first." });
      const out = await run([], () => masterWriter.design({ cv: sanitizeForOutput(masterCv.forStandout(m.cv)), source: masterCv.toText(m.cv) }));
      return res.json({ ok: true, story: out || null });
    }
    if (b.task === "video") {
      // Planned from the saved master CV, so the page saves first.
      const m = await loadMaster(req);
      if (!m) return res.status(400).json({ error: "Add a bit more to your CV first, then we can plan your pitch video." });
      const out = await run([], () => masterWriter.videoPlan({ cv: m.cv, company: String(b.company || "").slice(0, 120), role: String(b.role || "").slice(0, 120) }));
      return res.json({ ok: true, plan: out });
    }
    if (b.task === "videotext") {
      // The words on screen for a styled video, from the saved notes and CV.
      const m = await loadMaster(req);
      if (!m) return res.status(400).json({ error: "Plan your pitch first, then we can write the words for your video." });
      const out = await run([], () => masterWriter.videoText({ cv: m.cv, role: String(b.role || "").slice(0, 120) }));
      return res.json({ ok: true, text: out });
    }
    if (b.task === "videotiming") {
      // Lines the on-screen words up with what they said in a take (timed pieces of
      // their own words, from the captions step). The video itself never comes here.
      const m = await loadMaster(req);
      const segments = Array.isArray(b.segments) ? b.segments.slice(0, 200) : [];
      const said = segments.map((x) => String((x && x.text) || "")).join(" ").slice(0, 20000);
      const c = b.cards || {};
      const cards = { role: String(c.role || "").slice(0, 120), hook: String(c.hook || "").slice(0, 70), s1skill: String(c.s1skill || "").slice(0, 32), s1proof: String(c.s1proof || "").slice(0, 60),
        s2skill: String(c.s2skill || "").slice(0, 32), s2proof: String(c.s2proof || "").slice(0, 60), bring: (Array.isArray(c.bring) ? c.bring : []).slice(0, 3).map((x) => String(x).slice(0, 44)) };
      const out = await run([said], () => masterWriter.videoTiming({ cv: (m && m.cv) || {}, segments, cards, short: !!b.short }));
      return res.json({ ok: true, ...out });
    }
    if (b.task === "roles") {
      // Jobs the saved master CV could suit, for the account page.
      const m = await loadMaster(req);
      if (!m) return res.status(400).json({ error: "Build your CV first, then we can suggest jobs it could suit." });
      const out = await run([], () => masterWriter.roles({ cv: m.cv }));
      return res.json({ ok: true, roles: out });
    }
    if (b.task === "followup") {
      if (journeys.privateKeys(journey).includes(String(b.questionId || ""))) return res.json({ ok: true, heard: [], followUp: "" });
      const out = await run([], () => masterWriter.followUp({ question: String(b.question || ""), answer: String(b.answer || ""), journey, context: String(b.context || "").slice(0, 300) }));
      return res.json({ ok: true, ...out });
    }
    res.status(400).json({ error: "Unknown request." });
  } catch (e) {
    if (e.status && e.status < 500) return res.status(e.status).json({ error: e.message });
    console.error("[master] write:", e.message);
    res.status(502).json({ error: e.status === 502 ? e.message : "We couldn't write that up just now. Please try again in a moment." });
  }
});

// "Upload my CV": an existing CV read into the builder's sections, plus its
// health check. Nothing is saved here: the page shows it and the person
// chooses to use it. The file is deleted as soon as its text is read.
app.post("/api/master/import", (req, res, next) => { if (needAccount(req, res) && aiLevel.gate(req, res, "extra", "Reading and checking an old CV", GUIDE_CV)) next(); }, upload.single("cvFile"), async (req, res) => {
  const f = req.file;
  const drop = () => { if (f) try { fs.unlinkSync(f.path); } catch (_) {} };
  if (!f) return res.status(400).json({ error: "Please choose your CV file first." });
  if (!/\.(docx|pdf|txt)$/i.test(f.originalname || "") || f.size > 8 * 1024 * 1024) { drop(); return res.status(400).json({ error: "Please upload your CV as a Word file (.docx) or a PDF, under 8MB." }); }
  if (!aiHasKey()) { drop(); return res.status(503).json({ error: "Reading CVs isn't available just now. You can start from scratch instead." }); }
  if (!writeAllowed(req.user.id)) { drop(); return res.status(429).json({ error: "You've done a lot today. Please try again tomorrow." }); }
  try {
    const text = await extract.fromFile(f.path, f.mimetype, f.originalname);
    const header = masterImport.headerFrom(text);
    const cv = await new Promise((resolve, reject) => {
      identityShield.run(() => ({ texts: [text], names: [header.name].filter(Boolean), emails: [header.contacts.email, req.user.email].filter(Boolean), phones: [header.contacts.phone].filter(Boolean), links: [header.linkedin].filter(Boolean) }),
        () => masterImport.read(text).then(resolve, reject));
    });
    res.json({ ok: true, cv, health: healthCheck.check(cv, { journey: journeys.isJourney(req.body.journey) ? req.body.journey : "" }) });
  } catch (e) {
    drop();
    if (e.status && e.status < 500) return res.status(e.status).json({ error: e.message });
    console.error("[master] import:", e.message);
    res.status(502).json({ error: e.status === 502 ? e.message : "We couldn't read that CV just now. Please try again, or start from scratch." });
  }
});

app.post("/api/master/delete", async (req, res) => {
  if (!needAccount(req, res)) return;
  if (!req.is("application/json")) return res.status(415).json({ error: "Please send JSON." });
  try {
    const { error } = await req.sb.from("master_cvs").delete().eq("user_id", req.user.id);
    if (error) throw new Error(error.message);
    res.json({ ok: true });
  } catch (e) { masterFail(res, e, "delete"); }
});

app.get("/api/download", async (req, res) => {
  try {
    const st = S(req);
    if (!st.cv) return res.status(400).json({ error: "Nothing generated yet." });
    await stillThere(req, st);
    // Clean any leftover "[MISSING]" placeholders and drop empty entries, so the
    // file is a tidy CV with unanswered gaps simply left out (the fabricated
    // content was already stripped during the honesty check).
    const cleanCv = (await sized(st, req.query.design || st.designId || designs[0].id)).cv;
    if (!hasContent(cleanCv)) return res.status(400).json({ error: "There isn't enough content to build a CV yet. Please generate one first." });

    const userEmail = currentEmail(req);
    if (!userEmail) return res.status(401).json({ error: "Please sign in to download." });
    if (req.query.confirmed !== "1") return res.status(400).json({ error: CONFIRM_NEEDED });
    await recordConfirmation(req, "cv");

    const alreadyPaid = st.paidVersion && st.paidVersion === st.cvVersion;
    if (!alreadyPaid) {
      if (!FREE_MODE) {
        if (db.credits(userEmail) < 1) return res.status(402).json({ error: "no-credits" });
        if (!db.spendCredit(userEmail)) return res.status(402).json({ error: "no-credits" });
      }
      st.paidVersion = st.cvVersion;
      // On first paid download: email the CV (Word + PDF attached) + notify.
      const d0 = resolveDesign(req.query.design || st.designId || designs[0].id);
      emailCvFiles(userEmail, cleanCv, d0, st.photo, theJob.of(st).title).catch(() => {});
      email.sendInternalNotice({ email: userEmail, role: theJob.of(st).title, designId: d0.id }).catch(() => {});
    }

    const reqId = req.query.design || st.designId || designs[0].id;
    const type = (req.query.type || "docx").toLowerCase();
    const nameSafe = (cleanCv.header?.name || "cv").replace(/[^\w]+/g, "_");

    // ── The Live CV: one web page file that works anywhere. ──
    if (type === "live") {
      const page = Buffer.from(liveCv.renderLive(sanitizeForOutput(baseCv(st))));
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${nameSafe}_Live_CV.html"`);
      return res.send(page);
    }

    // ── Designer templates: PDF only (rendered by weasyprint). ──
    if (isDesigner(reqId)) {
      if (type === "docx") {
        return res.status(400).json({ error: "Designer templates download as PDF. For an editable Word file, choose a Word/ATS template." });
      }
      if (type === "ats" || type === "ats-pdf") {
        // ATS-safe fallback: a plain single-column render via the docx engine.
        if (!libreAvailable()) return res.status(503).json({ error: "ATS PDF unavailable (LibreOffice not installed)." });
        const atsBuf = await buildDocx(cleanCv, byId("modern-minimal"), { ats: true });
        const atsPdf = await docxToPdf(atsBuf);
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${nameSafe}_ATS.pdf"`);
        await keepCopy(req, res, "cv", atsPdf, `${nameSafe}_ATS.pdf`, cleanCv);
        return res.send(atsPdf);
      }
      if (!weasyAvailable()) return res.status(503).json({ error: "The designer PDF renderer isn't available on the server yet." });
      const dpdf = await renderHtmlPdf(renderDesignerHtml(cleanCv, reqId));
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${nameSafe}_${reqId}.pdf"`);
      await keepCopy(req, res, "cv", dpdf, `${nameSafe}_${reqId}.pdf`, cleanCv);
      return res.send(dpdf);
    }

    // ── Word / ATS templates (docx engine). ──
    const design = byId(reqId);
    const ats = type === "ats-pdf" || type === "ats";
    const buf = await buildDocx(cleanCv, design, { ats, photo: ats ? null : st.photo });
    const suffix = ats ? "ATS" : design.id;

    if (type === "docx") {
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      res.setHeader("Content-Disposition", `attachment; filename="${nameSafe}_${suffix}.docx"`);
      await keepCopy(req, res, "cv", buf, `${nameSafe}_${suffix}.docx`, cleanCv);
      return res.send(buf);
    }
    if (!libreAvailable()) return res.status(503).json({ error: "PDF conversion unavailable (LibreOffice not installed)." });
    const pdf = await docxToPdf(buf);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${nameSafe}_${suffix}.pdf"`);
    await keepCopy(req, res, "cv", pdf, `${nameSafe}_${suffix}.pdf`, cleanCv);
    res.send(pdf);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ─── Cover letter (optional add-on, costs 1 credit) ─────────────────────────
// Generates a personalised, honest cover letter from the finished CV + advert.
// One credit per letter; re-downloading the same letter (Word/PDF) is free.
// The (optional) questions we ask before writing the letter, tailored to the
// advert so the letter is built from the candidate's real reasons.
app.get("/api/cover-letter/questions", (req, res) => {
  const st = S(req);
  res.json({ questions: coverLetter.buildQuestions({ job: theJob.of(st) }) });
});

app.post("/api/cover-letter", async (req, res) => {
  if (!aiLevel.gate(req, res, "core", "", GUIDE_CV)) return;
  try {
    const st = S(req);
    if (!st.cv) return res.status(400).json({ error: "Generate your CV first." });
    const userEmail = currentEmail(req);
    if (!userEmail) return res.status(401).json({ error: "Please sign in to add a cover letter." });

    const answers = Array.isArray(req.body.answers) ? req.body.answers : (st.coverAnswers || []);
    const alreadyPaid = st.coverLetter && st.coverLetterVersion === st.cvVersion;
    const wantsRegen = req.body.regenerate === true || (Array.isArray(req.body.answers) && req.body.answers.length > 0);

    // Already paid for this CV version: regenerating with new answers is free;
    // otherwise just hand back the letter we already wrote.
    if (alreadyPaid && !wantsRegen) {
      return res.json({ ok: true, coverLetter: st.coverLetter, alreadyPaid: true, balance: db.credits(userEmail) });
    }
    // First letter for this CV version costs one credit.
    if (!alreadyPaid && !FREE_MODE) {
      if (db.credits(userEmail) < 1) return res.status(402).json({ error: "no-credits" });
      if (!db.spendCredit(userEmail)) return res.status(402).json({ error: "no-credits" });
    }

    st.coverAnswers = answers;
    const cleanCv = sanitizeForOutput(st.cv);
    const letter = await coverLetter.generate({
      cv: cleanCv, job: theJob.of(st), advertText: st.advertText, writingStyle: st.writingStyle, styleSample: st.styleSample, answers
    });
    st.coverLetter = letter;
    st.coverLetterVersion = st.cvVersion;
    st.coverLetterGen = (st.coverLetterGen || 0) + 1;

    // Email a copy on first creation (best-effort).
    if (email.hasKey()) {
      try {
        const docx = await buildCoverDocx(letter, cleanCv);
        const nameSafe = (cleanCv.header?.name || "cover").replace(/[^\w]+/g, "_");
        const attachments = [{ filename: `${nameSafe}_CoverLetter.docx`, content: docx.toString("base64") }];
        if (libreAvailable()) attachments.push({ filename: `${nameSafe}_CoverLetter.pdf`, content: (await docxToPdf(docx)).toString("base64") });
        email.sendConfirmation({ to: userEmail, name: cleanCv.header?.name, role: theJob.of(st).title, designName: "Cover letter", attachments }).catch(() => {});
      } catch (_) {}
    }
    res.json({ ok: true, coverLetter: letter, balance: db.credits(userEmail) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/cover-letter/download", async (req, res) => {
  try {
    const st = S(req);
    if (!st.coverLetter) return res.status(400).json({ error: "No cover letter yet, add one first." });
    if (!currentEmail(req)) return res.status(401).json({ error: "Please sign in to download." });
    if (req.query.confirmed !== "1") return res.status(400).json({ error: CONFIRM_NEEDED });
    await recordConfirmation(req, "cover");
    await stillThere(req, st);
    const cleanCv = sanitizeForOutput(linked(st.cv || {}, stLink(st)));
    const buf = await buildCoverDocx(st.coverLetter, cleanCv);
    const nameSafe = (cleanCv.header?.name || "cover").replace(/[^\w]+/g, "_");
    const type = (req.query.type || "docx").toLowerCase();
    if (type === "docx") {
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      res.setHeader("Content-Disposition", `attachment; filename="${nameSafe}_CoverLetter.docx"`);
      await keepCopy(req, res, "cover", buf, `${nameSafe}_CoverLetter.docx`, st.coverLetter);
      return res.send(buf);
    }
    if (!libreAvailable()) return res.status(503).json({ error: "PDF conversion unavailable (LibreOffice not installed)." });
    const pdf = await docxToPdf(buf);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${nameSafe}_CoverLetter.pdf"`);
    await keepCopy(req, res, "cover", pdf, `${nameSafe}_CoverLetter.pdf`, st.coverLetter);
    res.send(pdf);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ─── Soft email capture (before the CV is revealed) ─────────────────────────
// Lead capture, not a hard gate: store the email on the session, send a
// passwordless sign-in link so they can download when ready, and notify us.
app.post("/api/soft-email", async (req, res) => {
  try {
    const st = S(req);
    const em = (req.body.email || "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return res.status(400).json({ error: "Please enter a valid email." });
    st.softEmail = em;
    try { await auth.requestLink(em); } catch (_) {}   // emails a sign-in link for later download
    try { email.sendInternalNotice({ email: em, role: theJob.of(st).title, designId: "lead-soft-email" }); } catch (_) {}
    res.json({ ok: true, sent: email.hasKey() });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

const PORT = process.env.PORT || 3000;
// A file over the upload limits gets a plain answer, not a server error.
app.use((err, req, res, next) => {
  if (err && err.name === "MulterError") {
    return res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: err.code === "LIMIT_FILE_SIZE" ? "That file is too big. Please use one under 25 MB." : "We couldn't take that upload. Please try again with one file." });
  }
  next(err);
});

app.listen(PORT, () => console.log(`CV Rewrite app on ${BASE} (port ${PORT})`));
module.exports = app;
