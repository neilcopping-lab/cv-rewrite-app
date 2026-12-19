// Video clips saved to the account (Neil approved the wording, 19 Dec 2026).
//
//   * A clip from the guided intro video is only saved here when the person
//     presses "Save to my account" on it. Until then it stays on their device.
//   * Kept in the private storage bucket (Supabase, London), in the person's
//     own folder as reel-<part>.<mp4|webm>, so deleting the account deletes
//     them with everything else (documents.removeAllFor).
//   * Only the person can watch them. Never sent to any AI, never analysed.
//   * The page fetches a clip as a file and plays it from the browser, so it
//     never loads from another website.
const express = require("express");

const BUCKET = "documents";
const PARTS = ["intro", "story1", "story2", "close"];
const MAX_BYTES = 24 * 1024 * 1024; // under the documents bucket's 25 MB limit; a 30 second clip is about 5 MB
const TYPES = { mp4: "video/mp4", webm: "video/webm" };
const nameFor = (part, ext) => `reel-${part}.${ext}`;
const pathFor = (userId, part, ext) => `${userId}/${nameFor(part, ext)}`;

// What kind of video file is it, by its first bytes (never by what the browser says).
function kindOf(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return "webm";
  if (buf.toString("latin1", 4, 8) === "ftyp") return "mp4";
  return null;
}

async function listFor(admin, userId) {
  if (!admin) return [];
  const { data, error } = await admin.storage.from(BUCKET).list(userId, { limit: 100, search: "reel-" });
  if (error) { if (/not.?found/i.test(error.message || "")) return []; throw new Error(error.message); }
  return (data || []).map((o) => {
    const m = /^reel-([a-z0-9]+)\.(mp4|webm)$/.exec((o && o.name) || "");
    if (!m || !PARTS.includes(m[1])) return null;
    return { part: m[1], ext: m[2], bytes: (o.metadata && o.metadata.size) || 0, savedAt: o.updated_at || o.created_at || null };
  }).filter(Boolean);
}

function mount(api, h) {
  const raw = express.raw({ type: ["video/mp4", "video/webm", "application/octet-stream"], limit: MAX_BYTES });
  const off = (res) => res.status(503).json({ error: "Saving clips isn't switched on yet." });
  const partOk = (req, res) => { if (PARTS.includes(req.params.part)) return true; res.status(404).json({ error: "We don't know that clip." }); return false; };

  api.get("/clips", h.needUser, async (req, res) => {
    try { res.set("Cache-Control", "no-store"); res.json({ clips: await listFor(h.adminClient(), req.user.id) }); }
    catch (e) { console.error("[clips] list:", e.message); res.status(500).json({ error: "We couldn't load your saved clips just now." }); }
  });

  api.get("/clips/:part", h.needUser, async (req, res) => {
    if (!partOk(req, res)) return;
    const admin = h.adminClient(); if (!admin) return off(res);
    const have = (await listFor(admin, req.user.id).catch(() => [])).find((c) => c.part === req.params.part);
    if (!have) return res.status(404).end();
    const { data, error } = await admin.storage.from(BUCKET).download(pathFor(req.user.id, have.part, have.ext));
    if (error || !data) return res.status(404).end();
    res.set({ "Cache-Control": "private, no-store", "Content-Type": TYPES[have.ext], "Content-Disposition": `inline; filename="${nameFor(have.part, have.ext)}"` });
    res.send(Buffer.from(await data.arrayBuffer()));
  });

  api.post("/clips/:part", h.writeLimit, h.needUser, raw, async (req, res) => {
    if (!partOk(req, res)) return;
    const admin = h.adminClient(); if (!admin) return off(res);
    const ext = kindOf(req.body);
    if (!ext) return res.status(400).json({ error: "That doesn't look like a video clip we can keep. Please record it again." });
    const part = req.params.part, bucket = admin.storage.from(BUCKET);
    const up = await bucket.upload(pathFor(req.user.id, part, ext), req.body, { contentType: TYPES[ext], upsert: true });
    if (up.error) { console.error("[clips] upload:", up.error.message); return res.status(500).json({ error: "We couldn't save that clip just now. Please try again." }); }
    // One copy per clip: drop the other format if an older take was saved in it.
    const other = ext === "mp4" ? "webm" : "mp4";
    await bucket.remove([pathFor(req.user.id, part, other)]).catch(() => {});
    res.json({ ok: true, message: "Saved to your account. Only you can watch it." });
  });

  api.post("/clips/:part/delete", h.writeLimit, h.requireJson, h.needUser, async (req, res) => {
    if (!partOk(req, res)) return;
    const admin = h.adminClient(); if (!admin) return off(res);
    const { error } = await admin.storage.from(BUCKET).remove(["mp4", "webm"].map((x) => pathFor(req.user.id, req.params.part, x)));
    if (error) { console.error("[clips] delete:", error.message); return res.status(500).json({ error: "We couldn't remove that clip just now. Please try again." }); }
    res.json({ ok: true, message: "Removed from your account." });
  });
}

// For "Download my data": every saved clip, ready for the zip.
async function filesFor(admin, userId) {
  const out = [];
  for (const c of await listFor(admin, userId).catch(() => [])) {
    const { data } = await admin.storage.from(BUCKET).download(pathFor(userId, c.part, c.ext)).catch(() => ({}));
    if (data) out.push({ name: `video-clips/${nameFor(c.part, c.ext)}`, data: Buffer.from(await data.arrayBuffer()) });
  }
  return out;
}

module.exports = { mount, listFor, filesFor, kindOf, pathFor, PARTS, MAX_BYTES };
