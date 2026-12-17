// The private link to a Live CV (Neil, 17 Dec 2026). Someone presses "Make my
// private link" and gets a web address to put in their email, cover letter or
// the website box on a form, so an employer can open the CV that answers back.
//
//   * Off until they press it. One address per CV, made of 12 random letters and
//     numbers, so it can't be guessed (and guessing is stopped after 20 tries). Search engines are told to leave it alone.
//   * It works for 90 days, then it's deleted. They can switch it off before
//     then (which deletes it) or keep it for another 90 days.
//   * The page holds its own copy of the CV, so later edits don't appear until
//     they press "Put this version on the link".
//   * Their phone number and photo stay off unless they tick them. A photo is
//     redrawn first, so nothing hidden in the file (such as where it was taken)
//     goes with it.
//   * The public page sets no cookies, loads nothing from anywhere else and
//     keeps no record of who opened it.
//
// People make and manage links as themselves (req.sb), so Supabase's row level
// security keeps each person to their own. The public page is read with the
// server's key, one row at a time, by its full address. Until the 013 SQL has
// been run these routes answer "not switched on yet" and the pages hide it.
const crypto = require("crypto");
const photoLooks = require("../lib/photoLooks");
const { renderLive, POLICY } = require("../lib/liveCv");

const DAY = 24 * 60 * 60 * 1000, LIFE = 90 * DAY, MOST = 10;
const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789"; // no i, l, o, 0 or 1 to misread
const ID = /^[a-hjkmnp-z2-9]{12}$/; // no hyphens: a CV would break the line at one
const newId = () => Array.from({ length: 12 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join("");
const missingTable = (e) => e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache/i.test(e.message || ""));
const fail = (msg, status, more) => Object.assign(new Error(msg), { status, ...more });
const NOT_YET = () => fail("Private links are being switched on. Please try again soon.", 503, { setup: true });
const COLS = "id, source, title, on_cv, rev, phone, photo, created_at, updated_at, expires_at";
const alive = (r) => Boolean(r && new Date(r.expires_at).getTime() > Date.now());

// Only what the page shows, with their phone number and photo as they chose.
// A location with a number in it is likely to be a street address, so it stays off.
const KEEP = ["personalStatement", "skills", "experience", "education", "interests", "skillsMatch", "testimonials", "words", "values", "moments", "story", "strengths", "behaviours", "palette", "layout"];
async function copyOf(cv, { phone = false, photo = false } = {}) {
  const h = (cv && cv.header) || {}, c = h.contacts || {}, out = {};
  for (const k of KEEP) if (cv[k] != null) out[k] = cv[k];
  out.experience = (cv.experience || []).map(({ reasonForLeaving, ...r }) => r);
  out.header = { name: h.name || "", targetRole: h.targetRole || "", contacts: { ...(c.email ? { email: c.email } : {}), ...(phone && c.phone ? { phone: c.phone } : {}), ...(c.location && !/\d/.test(c.location) ? { location: c.location } : {}) } };
  for (const k of ["linkedin", "portfolio", "website", "github", "introVideo"]) if (h[k]) out.header[k] = h[k];
  if (photo && cv.photo && cv.photo.data) { const data = await photoLooks.web(cv.photo.data); if (data) out.photo = { type: "image/jpeg", data }; }
  return out;
}

const mine = (req) => Boolean(req.user && req.sb);
async function list(req) {
  if (!mine(req)) return [];
  const { data, error } = await req.sb.from("live_links").select(COLS).eq("user_id", req.user.id).order("updated_at", { ascending: false });
  if (error) throw missingTable(error) ? NOT_YET() : new Error(error.message);
  return (data || []).filter(alive);
}
// One of their own links: by address, or the one for their master CV.
const find = async (req, by) => (await list(req)).find((r) => (by.id ? r.id === by.id : r.source === by.source)) || null;

// Makes a link, or puts a new version of the CV on the one they've got.
async function put(req, { was, cv, source, title, rev = "", phone = false, photo = false }) {
  const all = await list(req), now = new Date(), row = {
    data: await copyOf(cv, { phone, photo }), source, title: String(title || "My CV").slice(0, 160), rev: String(rev).slice(0, 60),
    phone: Boolean(phone), photo: Boolean(photo), updated_at: now.toISOString(), expires_at: new Date(now.getTime() + LIFE).toISOString(),
  };
  if (was && all.some((r) => r.id === was.id)) {
    const { error } = await req.sb.from("live_links").update(row).eq("id", was.id).eq("user_id", req.user.id);
    if (error) throw new Error(error.message);
    return { ...was, ...row, data: undefined };
  }
  if (all.length >= MOST) throw fail(`You've got ${MOST} private links on the go, which is the most you can have. Switch one off in your account first.`, 400);
  const fresh = { id: newId(), user_id: req.user.id, on_cv: true, created_at: now.toISOString(), ...row };
  const { error } = await req.sb.from("live_links").insert(fresh);
  if (error) throw missingTable(error) ? NOT_YET() : new Error(error.message);
  return { ...fresh, data: undefined };
}
async function change(req, id, set) {
  const { error } = await req.sb.from("live_links").update(set).eq("id", id).eq("user_id", req.user.id);
  if (error) throw new Error(error.message);
}
async function off(req, id) {
  const { error } = await req.sb.from("live_links").delete().eq("id", id).eq("user_id", req.user.id);
  if (error) throw new Error(error.message);
}
const urlOf = (base, id) => `${String(base).replace(/\/+$/, "")}/live/${id}`;
const show = (base, r) => ({ id: r.id, url: urlOf(base, r.id), source: r.source, title: r.title, onCv: r.on_cv, phone: r.phone, photo: r.photo, updated: r.updated_at, until: r.expires_at });

// ---- the page an employer opens ------------------------------------------------
const GONE = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>This CV isn't here any more</title><style>body{margin:0;background:#FFF8EE;color:#17191C;font:18px/1.55 system-ui,Arial,sans-serif}main{max-width:34em;margin:0 auto;padding:14vh 24px}h1{font-size:clamp(34px,6vw,56px);line-height:1.04;letter-spacing:-.04em;margin:0 0 18px}a{color:inherit}</style></head><body><main><h1>This CV isn't here any more</h1><p>The link has run out, or the person has switched it off. Or a letter went missing on the way, so check the whole address came across.</p><p>If they sent you their CV as well, their details are at the top of it. Give them a ring.</p><p><a href="https://the-common-people.com/">The Com'mon People</a></p></main></body></html>`;
// Goes in before the sessions and accounts, so opening a CV never sets a cookie.
function mountPublic(app, { adminClient }) {
  const misses = new Map();
  app.get("/live/:id", async (req, res) => {
    for (const h of ["Content-Security-Policy-Report-Only", "Reporting-Endpoints"]) res.removeHeader(h);
    res.set({ "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet", "X-Frame-Options": "DENY",
      "Content-Security-Policy": POLICY + "; frame-ancestors 'none'; sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation" });
    const id = String(req.params.id || "").toLowerCase(), now = Date.now(), ip = req.ip || "?";
    const tried = (misses.get(ip) || []).filter((t) => now - t < 10 * 60e3);
    // Guessing: after twenty wrong addresses, nothing opens from there for a bit.
    if (tried.length >= 20) return res.status(429).type("html").send(GONE);
    let row = null;
    if (ID.test(id)) {
      try {
        const admin = adminClient();
        const { data, error } = admin ? await admin.from("live_links").select("data, expires_at").eq("id", id).maybeSingle() : {};
        if (error && !missingTable(error)) { console.error("[livelink] open:", error.message); return res.status(503).type("html").send(GONE.replace(/This CV isn't here any more/g, "Give it a minute").replace(/<p>The link[\s\S]*?<\/p>/, "<p>We couldn't open this CV just now. Please try again in a minute.</p>")); }
        row = data;
      } catch (e) { console.error("[livelink] open:", e.message); }
    }
    if (!alive(row)) {
      if (misses.size > 5000) misses.clear();
      misses.set(ip, [...tried, now]);
      return res.status(404).type("html").send(GONE);
    }
    res.type("html").send(renderLive(row.data, { hosted: true }));
  });
}

// ---- in their account -----------------------------------------------------------
function mountLiveLinks(api, { needUser, writeLimit, requireJson, base }) {
  const oops = (res, e) => { if (!e.status) console.error("[livelink]", e.message); res.status(e.status || 500).json({ error: e.status ? e.message : "Something went wrong just then. Please try again.", setup: e.setup }); };
  api.get("/live-links", needUser, async (req, res) => {
    res.set("Cache-Control", "no-store");
    try { res.json({ links: (await list(req)).map((r) => show(base(), r)) }); } catch (e) { oops(res, e); }
  });
  api.post("/live-links/:id", writeLimit, requireJson, needUser, async (req, res) => {
    try {
      const row = await find(req, { id: String(req.params.id) }), b = req.body || {};
      if (!row) return res.status(404).json({ error: "That link has already gone." });
      if (b.action === "off") await off(req, row.id);
      else if (b.action === "keep") await change(req, row.id, { expires_at: new Date(Date.now() + LIFE).toISOString() });
      else if (typeof b.onCv === "boolean") await change(req, row.id, { on_cv: b.onCv });
      else return res.status(400).json({ error: "We didn't catch that. Please try again." });
      res.json({ ok: true, links: (await list(req)).map((r) => show(base(), r)) });
    } catch (e) { oops(res, e); }
  });
}

// Run-out links are deleted, not just hidden. Twice a day.
async function tidy(admin, now = Date.now()) {
  const { error } = await admin.from("live_links").delete().lt("expires_at", new Date(now).toISOString());
  if (error && !missingTable(error)) throw new Error(error.message);
}
function start({ admin, firstRunMs = 15 * 60e3, everyMs = 12 * 60 * 60e3 }) {
  if (!admin) return null;
  const run = () => tidy(admin).catch((e) => console.error("[livelink] tidy:", e.message));
  const a = setTimeout(run, firstRunMs), b = setInterval(run, everyMs);
  a.unref && a.unref(); b.unref && b.unref();
  return { stop: () => { clearTimeout(a); clearInterval(b); } };
}
module.exports = { mountPublic, mountLiveLinks, list, find, put, change, off, show, urlOf, start, tidy, copyOf, newId, ID, alive, LIFE, MOST };
