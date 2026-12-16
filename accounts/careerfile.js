// Your career file: everything someone has told us while making CVs, kept in
// their own account so the next one starts from it (see lib/careerFile.js).
//
// Everything runs as the signed-in person (req.sb), so Supabase's row level
// security keeps each person's row to themselves. Until the 012 SQL has been
// run in Supabase, these routes answer "not switched on yet" and the pages
// hide the feature.
const cf = require("../lib/careerFile");
const masterCv = require("../lib/masterCv");
const missingTable = (e) => e && (e.code === "42P01" || /does not exist|schema cache/i.test(e.message || ""));

// null means "not available": signed out, or the table isn't there yet.
async function load(req) {
  if (!req.user || !req.sb) return null;
  const { data, error } = await req.sb.from("career_files").select("data").eq("user_id", req.user.id).maybeSingle();
  if (error) { if (!missingTable(error)) console.error("[careerfile] load:", error.message); return null; }
  return cf.normalise((data && data.data) || {});
}
async function save(req, file) {
  const { error } = await req.sb.from("career_files").upsert({ user_id: req.user.id, data: cf.normalise(file), updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
}
// Take in what this CV taught us. Only if they've switched it on, and never in
// the way: if it can't be saved, their CV carries on without it.
async function remember(req, st) {
  try {
    const was = await load(req);
    if (!was || !was.on) return false;
    await save(req, cf.learn(was, st, { cvToText: masterCv.toText }));
    return true;
  } catch (e) { console.error("[careerfile] save:", e.message); return false; }
}
// The first time: bring in what's already in their account, so it's useful on
// day one. Their master CV, the CVs on their job hunt, and their stories.
async function seed(req, file) {
  const own = (t, cols) => req.sb.from(t).select(cols).eq("user_id", req.user.id).then((r) => r.data || [], () => []);
  const [masters, jobs, stories] = await Promise.all([own("master_cvs", "data"), own("job_hunt", "title,company,cv_text,updated_at"), own("stories", "title,situation,action,result,updated_at")]);
  let f = cf.normalise(file);
  const day = (x) => String(x || "").slice(0, 10);
  for (const s of stories.slice(0, 60).reverse()) {
    const a = [s.situation, s.action, s.result].filter(Boolean).join(" ");
    if (a) f = cf.learn(f, { answers: [{ topic: s.title, question: s.title, answer: a }] }, { now: new Date(s.updated_at || Date.now()) });
  }
  for (const j of jobs.filter((x) => (x.cv_text || "").length > 200).sort((a, b) => String(a.updated_at).localeCompare(String(b.updated_at))).slice(-6)) f = cf.addCv(f, { kind: "written", at: day(j.updated_at), title: [j.title, j.company].filter(Boolean).join(", ") || "A CV we wrote together", text: j.cv_text });
  const m = masters[0] && masterCv.normalise(masters[0].data);
  if (m && masterCv.hasContent(m)) { f = cf.learn(f, { cv: m }, {}); f = cf.addCv(f, { kind: "uploaded", at: day(new Date().toISOString()), title: "My master CV", text: masterCv.toText(m) }); }
  return f;
}

function mountCareerFile(api, { needUser, writeLimit, requireJson }) {
  const off = (res) => res.status(503).json({ error: "This part of your account is being switched on. Please try again soon.", setup: true });
  const oops = (res, e) => { console.error("[careerfile]", e.message); res.status(500).json({ error: "Something went wrong just then. Please try again." }); };
  api.get("/career-file", needUser, async (req, res) => {
    res.set("Cache-Control", "no-store");
    const f = await load(req);
    if (!f) return off(res);
    res.json({ on: f.on, counts: cf.counts(f), file: req.query.full ? f : undefined, cvs: f.cvs.map(({ text, ...c }) => ({ ...c, start: text.replace(/\s+/g, " ").slice(0, 120) })) });
  });
  // On, off, take one thing out, or empty it.
  api.post("/career-file", writeLimit, requireJson, needUser, async (req, res) => {
    try {
      let f = await load(req); if (!f) return off(res);
      const b = req.body || {};
      if (typeof b.on === "boolean") { const first = b.on && !f.on; f.on = b.on; if (first) f = { ...(await seed(req, f)), on: true, since: new Date().toISOString().slice(0, 10) }; }
      if (b.forget) f = b.forget.line != null ? cf.forgetLine(f, b.forget.key, String(b.forget.line)) : cf.forget(f, String(b.forget.kind || ""), String(b.forget.key == null ? "" : b.forget.key));
      await save(req, f);
      res.json({ ok: true, on: f.on, counts: cf.counts(f), file: f });
    } catch (e) { oops(res, e); }
  });
  // One stored CV, to start a new one from.
  api.get("/career-file/cv/:id", needUser, async (req, res) => {
    res.set("Cache-Control", "no-store");
    const f = await load(req); if (!f) return off(res);
    const c = f.cvs.find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "We couldn't find that CV." });
    res.json({ text: c.text, title: c.title, at: c.at });
  });
}
module.exports = { mountCareerFile, load, save, remember, seed };
