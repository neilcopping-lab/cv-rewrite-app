"use strict";
// Keeps two promises about the Comquat Talent Showcase (Neil, 23 Dec 2026):
//   1. A trusted adult who doesn't answer in 7 days has their name and email
//      deleted, along with what was waiting to be sent.
//   2. Closing an account always clears the agency side, even if the recruiter
//      app can't be reached at that moment. We keep trying until it answers.
//
// Both leave a small note in our own folder of the private bucket, which no
// job seeker can open. The first holds an account id, the second only the
// reference the agency side knows. No names, no emails. A round every hour
// works through the notes and takes them away.
const link = require("./showcaseLink");
const BUCKET = "documents", ASK = "_showcase/ask", LEAVE = "_showcase/leave", DAYS = 7;
const box = (admin) => admin.storage.from(BUCKET);
const statePath = (uid) => `${uid}/showcase.json`;
const waiting = (st) => !!(st && st.adult && !st.adult.okAt && !st.joinedAt);
const runOut = (st, now = Date.now()) => waiting(st) && !(now - Date.parse(st.adult.askedAt) <= DAYS * 864e5);
// What's left once a request has run out: that it did, and nothing about anyone.
const lapsed = (now = Date.now()) => ({ under18: true, adultLapsedAt: new Date(now).toISOString() });

async function put(admin, path, text) {
  const { error } = await box(admin).upload(path, Buffer.from(text), { contentType: "text/plain", upsert: true });
  if (error) throw new Error(error.message);
}
async function drop(admin, path) {
  const { error } = await box(admin).remove([path]);
  if (error) throw new Error(error.message);
}
async function names(admin, folder) {
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await box(admin).list(folder, { limit: 1000, offset });
    if (error) throw new Error(error.message);
    out.push(...(data || []).filter((o) => o && /\.txt$/.test(o.name)).map((o) => o.name.replace(/\.txt$/, "")));
    if (!data || data.length < 1000) return out;
  }
}
// Is showcase.json in their folder? Throws if we can't tell.
async function hasState(admin, uid) {
  const { data, error } = await box(admin).list(uid, { limit: 100, search: "showcase.json" });
  if (error) throw new Error(error.message);
  return (data || []).some((o) => o && o.name === "showcase.json");
}

const asked = (admin, uid) => put(admin, `${ASK}/${uid}.txt`, "1");

// Called as an account closes. The note goes down first, so if anything after
// this fails the next round still clears the agency side.
async function closing(admin, uid) {
  if (!link.linked() || !(await hasState(admin, uid).catch(() => true))) return;
  const ref = link.refFor(uid);
  await put(admin, `${LEAVE}/${ref}.txt`, "1");
  try { await link.leaveRef(ref); await drop(admin, `${LEAVE}/${ref}.txt`); }
  catch (e) { console.error("[showcase] leaving, will try again:", e.message); }
}

async function round(admin, now = Date.now()) {
  if (link.linked()) for (const ref of await names(admin, LEAVE)) {
    try { await link.leaveRef(ref); await drop(admin, `${LEAVE}/${ref}.txt`); }
    catch (e) { console.error("[showcase] still leaving:", e.message); }
  }
  for (const uid of await names(admin, ASK)) {
    try {
      if (await hasState(admin, uid)) {
        const { data, error } = await box(admin).download(statePath(uid));
        if (error || !data) throw new Error((error && error.message) || "no file");
        const st = JSON.parse(await data.text());
        if (waiting(st) && !runOut(st, now)) continue; // still time to answer
        if (runOut(st, now)) await put(admin, statePath(uid), JSON.stringify(lapsed(now)));
      }
      await drop(admin, `${ASK}/${uid}.txt`);
    } catch (e) { console.error("[showcase] unanswered request:", e.message); }
  }
}

function start({ admin, firstRunMs = 5 * 60e3, everyMs = 60 * 60e3 }) {
  if (!admin) return null;
  let busy = false;
  const run = () => { if (busy) return; busy = true; round(admin).catch((e) => console.error("[showcase] round:", e.message)).finally(() => { busy = false; }); };
  const a = setTimeout(run, firstRunMs), b = setInterval(run, everyMs);
  a.unref && a.unref(); b.unref && b.unref();
  return { stop: () => { clearTimeout(a); clearInterval(b); } };
}
module.exports = { DAYS, asked, closing, round, start, runOut, lapsed };
