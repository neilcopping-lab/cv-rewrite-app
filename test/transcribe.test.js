// Voice answers and pitch video captions on gpt-transcribe. OpenAI switches
// whisper-1 off on 26 Feb 2027, so everything has to work without it.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), os = require("os"), path = require("path");
const { execFileSync } = require("child_process");
const { transcribe, transcribeWords } = require("../lib/transcribe");

const timed = require("../lib/timedSpeech");

const BEFORE = Date.UTC(2027, 0, 10), AFTER = Date.UTC(2027, 2, 1);
const err = (status, message) => Object.assign(new Error(message), { status });
const fake = (handler) => { const calls = []; return { calls, audio: { transcriptions: { create: async (p) => { calls.push(p); return handler(p); } } } }; };
// Saved with no file ending, the way uploads arrive.
function take(talking, length) {
  const f = path.join(os.tmpdir(), `cq-take-${process.pid}-${Math.random().toString(36).slice(2)}`);
  const on = talking.map(([a, b]) => `between(t,${a},${b})`).join("+");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `aevalsrc='0.4*sin(2*PI*220*t)*(${on})':s=48000:d=${length}`, "-c:a", "libopus", "-f", "webm", f]);
  return f;
}
const noFfmpeg = (() => { try { execFileSync("ffmpeg", ["-version"]); return false; } catch (_) { return "ffmpeg isn't installed here"; } })();

test("a spoken answer still works once whisper-1 has gone, and the recording is deleted", async () => {
  const f = path.join(os.tmpdir(), `cq-ans-${process.pid}`); fs.writeFileSync(f, "sound");
  const c = fake(() => ({ text: " I ran the kitchen. " }));
  assert.strictEqual(await transcribe(f, "answer.webm", "audio/webm", { client: c, now: AFTER }), "I ran the kitchen.");
  assert.deepStrictEqual(c.calls.map((x) => x.model), ["gpt-transcribe"]);
  assert.ok(!fs.existsSync(f));
});

test("the old model steps in only until its last day, never for a bad key", async () => {
  const go = async (status, now) => {
    const f = path.join(os.tmpdir(), `cq-ans2-${process.pid}`); fs.writeFileSync(f, "sound");
    const c = fake((p) => { if (p.model === "gpt-transcribe") throw err(status, "no"); return { text: "Backup." }; });
    try { return [await transcribe(f, "a.webm", "audio/webm", { client: c, now }), c.calls.length]; } catch (e) { return [e.status, c.calls.length]; }
  };
  assert.deepStrictEqual(await go(404, BEFORE), ["Backup.", 2]);
  assert.deepStrictEqual(await go(404, AFTER), [404, 1]);
  assert.deepStrictEqual(await go(401, BEFORE), [401, 1]);
});

test("captions keep in step with the voice, with no times from the model", { skip: noFfmpeg }, async () => {
  const f = take([[1, 2.5], [4, 5.5]], 6.5);
  const texts = ["Hi I'm Maya.", "I love cooking."];
  const c = fake(() => ({ text: texts.shift() || "" }));
  // Pieces run a few at a time but start in order, so the replies line up.
  const w = await transcribeWords(f, "take.webm", "audio/webm", { client: c, now: AFTER });
  const heard = w.map((x) => x.w).join(" ");
  assert.ok(heard.startsWith("Hi I'm Maya."), heard);
  assert.ok(Math.abs(w[0].s - 1) < 0.3, `starts at ${w[0].s}`);
  const love = w.find((x) => x.w === "I");
  if (love) assert.ok(Math.abs(love.s - 4) < 0.3, `second sentence starts at ${love.s}`);
  for (let i = 1; i < w.length; i++) assert.ok(w[i].s >= w[i - 1].s && w[i].e >= w[i].s);
  assert.ok(c.calls.every((x) => x.model === "gpt-transcribe" && !x.timestamp_granularities));
  assert.ok(!fs.existsSync(f));
});

test("when the service is busy, it asks again with a fresh file", async () => {
  let n = 0;
  const ok = await timed.patiently(async () => { if (++n < 3) throw err(429, "Slow down"); return "words"; }, { wait: 1 });
  assert.deepStrictEqual([ok, n], ["words", 3]);
  await assert.rejects(timed.patiently(async () => { n++; throw err(401, "no"); }, { wait: 1 }));
  assert.strictEqual(n, 4, "a bad key isn't tried again");
});
