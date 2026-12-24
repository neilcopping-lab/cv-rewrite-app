"use strict";
// Speech to text WITH timings, from a model that only gives back plain words.
//
// OpenAI's whisper-1 was the only model that said when each word was spoken,
// and it shuts down on 26 February 2027. gpt-transcribe replaces it but gives
// text with no times. So we find the times ourselves:
//
//  1. Listen for the pauses: how loud the recording is, 50 times a second.
//  2. Cut it into short pieces at the quietest moments, never at a loud one if
//     there's a pause nearby. We know exactly where each piece starts.
//  3. Turn each piece into words.
//  4. Spread the words over the moments someone was actually speaking in that
//     piece, and line the sentences up with the pauses between them.
//
// A time can only be out by a little, because every piece starts afresh.
// This same file is used in Commercial for Recruiters (reels) and CV Rewrite
// (captions). Change one, change the other. Needs ffmpeg.
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");

const RATE = 16000, FRAME = 320;            // 20 ms of sound at 16 kHz
const FPS = RATE / FRAME;                   // 50 a second
const round = (n) => Math.round(n * 100) / 100;

// Turns any recording into plain mono sound on disk, measuring the loudness of
// each 20 ms as it goes by, so a long interview never sits in memory.
function decode(file, pcm) {
  return new Promise((resolve, reject) => {
    const p = spawn("ffmpeg", ["-v", "error", "-nostdin", "-threads", "2", "-i", file, "-vn", "-ac", "1", "-ar", String(RATE), "-f", "s16le", "-"], { stdio: ["ignore", "pipe", "pipe"] });
    try { if (p.pid) os.setPriority(p.pid, 15); } catch (_) {}
    const out = fs.createWriteStream(pcm, { mode: 0o600 });
    const db = [];
    let err = "", sum = 0, n = 0, odd = null, failed = null;
    const stop = (e) => { if (failed) return; failed = e; p.kill("SIGKILL"); out.destroy(); reject(e); };
    const timer = setTimeout(() => stop(new Error("ffmpeg timed out")), 20 * 60 * 1000);
    p.stdout.on("data", (b) => {
      if (!out.write(b)) { p.stdout.pause(); out.once("drain", () => p.stdout.resume()); }
      if (odd) { b = Buffer.concat([odd, b]); odd = null; }
      const even = b.length - (b.length % 2);
      if (even !== b.length) odd = b.subarray(even);
      for (let i = 0; i < even; i += 2) {
        const v = b.readInt16LE(i); sum += v * v;
        if (++n === FRAME) { db.push(10 * Math.log10(sum / FRAME + 1)); sum = 0; n = 0; }
      }
    });
    p.stderr.on("data", (d) => { err = (err + d).slice(-2000); });
    p.on("error", (e) => { clearTimeout(timer); stop(e); });
    out.on("error", (e) => { clearTimeout(timer); stop(e); });
    p.on("close", (code) => {
      clearTimeout(timer);
      if (failed) return;
      if (code !== 0) return stop(new Error(`ffmpeg failed: ${err.trim().split("\n").pop()}`));
      out.end(() => resolve(db));
    });
  });
}

// Which moments have someone speaking. The line between speech and background
// is set from this recording, so a noisy café and a quiet room both work.
function speechMap(db) {
  const n = db.length, smooth = new Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) { s += db[j]; c++; }
    smooth[i] = s / c;
  }
  const sorted = [...smooth].sort((a, b) => a - b);
  const at = (q) => sorted[Math.min(n - 1, Math.floor(q * n))] || 0;
  const quiet = at(0.05), loud = at(0.9);
  // Barely any difference all the way through: either all speech or all
  // background, so go by plain loudness.
  const line = loud - quiet < 8 ? Math.min(35, quiet - 1) : quiet + (loud - quiet) * 0.4;
  const on = smooth.map((v) => v > line && v > 20);
  return { smooth, on };
}

// Where to cut: pieces between min and max seconds, at the quietest moment.
function pieces({ smooth, on }, { min, target, max }) {
  const n = on.length, out = [];
  let from = 0;
  while (from < n) {
    let to = n;
    if (n - from > max * FPS) {
      let best = Infinity;
      for (let i = from + Math.round(min * FPS); i <= from + Math.round(max * FPS) && i < n; i++) {
        const cost = smooth[i] + (on[i] ? 15 : 0) + Math.abs((i - from) / FPS - target) * 0.4;
        if (cost < best) { best = cost; to = i; }
      }
    }
    let speaking = 0;
    for (let i = from; i < to; i++) if (on[i]) speaking++;
    if (speaking >= 0.16 * FPS) out.push({ from, to });   // nothing said: nothing to send
    from = to;
  }
  return out;
}

function wav(fd, { from, to }) {
  const bytes = (to - from) * FRAME * 2, b = Buffer.alloc(44 + bytes);
  b.write("RIFF", 0); b.writeUInt32LE(36 + bytes, 4); b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(bytes, 40);
  fs.readSync(fd, b, 44, bytes, from * FRAME * 2);
  return b;
}

// The pauses inside a piece, as frame numbers, longest first when they matter.
function pauses(on, from, to, least = 0.14) {
  const out = [];
  let a = null;
  for (let i = from; i <= to; i++) {
    const quiet = i < to && !on[i];
    if (quiet && a === null) a = i;
    if (!quiet && a !== null) { if (i - a >= least * FPS && a > from && i < to) out.push({ a, b: i }); a = null; }
  }
  return out;
}

// Gives every word in a piece a start and an end.
function timeWords(text, on, { from, to }) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const talk = [];
  for (let i = from; i < to; i++) if (on[i]) talk.push(i);
  if (!talk.length) for (let i = from; i < to; i++) talk.push(i);
  const weight = (w) => w.replace(/[^\p{L}\p{N}]/gu, "").length + 2 + (/\d/.test(w) ? 4 : 0);
  // Lines up a run of words with a run of talking.
  const spread = (ws, t) => {
    const total = ws.reduce((s, w) => s + weight(w), 0);
    let done = 0;
    return ws.map((w) => {
      const s = t[Math.min(t.length - 1, Math.floor((done / total) * t.length))];
      done += weight(w);
      const e = t[Math.min(t.length - 1, Math.max(0, Math.ceil((done / total) * t.length) - 1))] + 1;
      return { w, s, e: Math.max(e, s + 1) };
    });
  };
  // First guess, then pin the end of each sentence or comma to a real pause
  // close by, so a slow start doesn't push everything after it out.
  const guess = spread(words, talk), gaps = pauses(on, from, to);
  const cuts = [];
  let last = from;
  guess.forEach((g, i) => {
    if (i === guess.length - 1 || !/[.!?,;:]["')\]]?$/.test(g.w)) return;
    const reach = (/[.!?]/.test(g.w.slice(-2)) ? 1.2 : 0.6) * FPS;
    const near = gaps.filter((p) => p.a > last && Math.abs((p.a + p.b) / 2 - g.e) <= reach)
      .sort((x, y) => (Math.abs((x.a + x.b) / 2 - g.e) - (x.b - x.a)) - (Math.abs((y.a + y.b) / 2 - g.e) - (y.b - y.a)))[0];
    if (near) { cuts.push({ i: i + 1, p: near }); last = near.b; }
  });
  const out = [];
  let wi = 0, t0 = from;
  for (const c of [...cuts, { i: words.length, p: { a: to, b: to } }]) {
    const t = talk.filter((f) => f >= t0 && f < c.p.a);
    if (t.length) { out.push(...spread(words.slice(wi, c.i), t)); wi = c.i; t0 = c.p.b; }
  }
  if (wi < words.length) return guess.map((g) => ({ w: g.w, s: round(g.s / FPS), e: round(g.e / FPS) }));
  return out.map((g) => ({ w: g.w, s: round(g.s / FPS), e: round(g.e / FPS) }));
}

// Sentences from timed words. A long one is split so a reel can use part of it.
function sentences(words, { longest = 12, gap = 1.2 } = {}) {
  const out = [];
  let cur = [];
  const push = () => { if (cur.length) out.push({ start: cur[0].s, end: cur.at(-1).e, text: cur.map((x) => x.w).join(" ") }); cur = []; };
  for (const w of words) {
    if (cur.length && (w.s - cur.at(-1).e > gap || w.e - cur[0].s > longest)) push();
    cur.push(w);
    if (/[.!?]["')\]]?$/.test(w.w)) push();
  }
  push();
  return out;
}

// Runs a few at a time, in order, and stops at the first real failure.
async function pool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0, dead = false;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (!dead && next < items.length) {
      const i = next++;
      try { out[i] = await fn(items[i], i); } catch (e) { dead = true; throw e; }
    }
  }));
  return out;
}

// Asks again when the service is busy or the line drops. The openai package's
// own retry can't be used here: it sends the same, already used up, sound file
// again and then waits for ever. So each go makes a fresh file.
const busy = (e) => !!e && e.code !== "insufficient_quota" && (e.status === 429 || e.status === 408 || e.status >= 500 || /connection|timed? ?out|ECONNRESET/i.test(String(e.message || "")));
async function patiently(fn, { tries = 5, wait = 1000 } = {}) {
  for (let i = 1; ; i++) {
    try { return await fn(); }
    catch (e) {
      if (i >= tries || !busy(e)) throw e;
      await new Promise((r) => setTimeout(r, wait * 2 ** (i - 1) * (0.75 + Math.random() / 2)));
    }
  }
}

// file: a recording on disk. say(wavBuffer): turns one piece into plain text.
// Gives back { words: [{ w, s, e }], pieces }. Leaves nothing behind.
async function timedWords(file, say, { min = 6, target = 12, max = 22, atOnce = 4, tmpDir = os.tmpdir() } = {}) {
  const pcm = path.join(tmpDir, `cq-${crypto.randomBytes(12).toString("hex")}.pcm`);
  let fd = null;
  try {
    const map = speechMap(await decode(file, pcm));
    const cuts = pieces(map, { min, target, max });
    fd = fs.openSync(pcm, "r");
    const got = await pool(cuts, atOnce, (c) => say(wav(fd, c)));
    return { words: got.flatMap((t, i) => timeWords(t, map.on, cuts[i])), pieces: cuts.length };
  } finally {
    if (fd !== null) try { fs.closeSync(fd); } catch (_) {}
    try { fs.unlinkSync(pcm); } catch (_) {}
  }
}

module.exports = { timedWords, patiently, sentences, timeWords, speechMap, pieces, FPS };
