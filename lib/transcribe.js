// Voice answers into words, with OpenAI gpt-transcribe. The recording is deleted
// from disk straight after. whisper-1 is only a safety net until OpenAI shuts it
// down on 26 Feb 2027.
//
// Important: the browser upload is saved by multer WITHOUT a file extension,
// and OpenAI infers the audio format from the filename. So we wrap the stream
// with toFile() and give it a proper name/type derived from the upload, or
// OpenAI returns "Unrecognized file format".
const fs = require("fs");
const OpenAI = require("openai");
const { toFile } = require("openai");
const timed = require("./timedSpeech");

// A setting left over from a model that's being switched off is ignored.
const RETIRING = /^(whisper-1|gpt-4o(-mini)?-transcribe)/;
const wanted = (process.env.TRANSCRIBE_MODEL || "").trim();
const MODEL = wanted && !RETIRING.test(wanted) ? wanted : "gpt-transcribe";
const OLD_MODEL = "whisper-1", OLD_MODEL_ENDS = Date.UTC(2027, 1, 26);
const said = (e) => String((e && e.message) || "");
const accountError = (e) => !!e && (e.status === 401 || e.status === 403 || e.code === "insufficient_quota");

// makeFile() gives a fresh copy each time, because a file can only be sent once.
async function words(openai, makeFile) {
  const ask = (extra) => timed.patiently(async () => openai.audio.transcriptions.create({ file: await makeFile(), model: MODEL, ...extra }, { maxRetries: 0, timeout: 120000 }), { tries: 4 });
  let res;
  try { res = await ask({ languages: ["en"] }); }
  catch (e) { if (!(e && e.status === 400 && /language/i.test(said(e)))) throw e; res = await ask({}); }
  return String((res && res.text) || "").trim();
}
// The new model, then the old one while it still exists.
async function withBackup(now, fresh, old) {
  try { return await fresh(); }
  catch (e) {
    if (accountError(e) || now >= OLD_MODEL_ENDS) throw e;
    console.warn(`[transcribe] ${MODEL} failed (${said(e)}), trying ${OLD_MODEL}`);
    return old();
  }
}

// Map a browser mime type to a file extension OpenAI accepts.
function extFor(mimetype, originalname) {
  const m = (mimetype || "").toLowerCase();
  if (m.includes("mp4") || m.includes("m4a")) return "mp4";
  if (m.includes("mpeg") || m.includes("mp3")) return "mp3";
  if (m.includes("ogg")) return "ogg";
  if (m.includes("wav")) return "wav";
  if (m.includes("webm")) return "webm";
  // fall back to the original filename's extension, else webm
  const dot = (originalname || "").lastIndexOf(".");
  if (dot > -1) return originalname.slice(dot + 1).toLowerCase();
  return "webm";
}

async function transcribe(filePath, originalname, mimetype, { client, now = Date.now() } = {}) {
  if (!process.env.OPENAI_API_KEY && !client) {
    fs.existsSync(filePath) && fs.unlinkSync(filePath);
    throw new Error("Voice transcription is not enabled. Please type your answer.");
  }
  const openai = client || new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  try {
    const ext = extFor(mimetype, originalname);
    const makeFile = () => toFile(fs.createReadStream(filePath), `answer.${ext}`, { type: mimetype || `audio/${ext}` });
    return await withBackup(now, () => words(openai, makeFile), async () =>
      (await openai.audio.transcriptions.create({ file: await makeFile(), model: OLD_MODEL, language: "en" })).text);
  } finally {
    try { fs.unlinkSync(filePath); } catch (_) {}
  }
}

module.exports = { transcribe };

// Captions for a practice video: only the SOUND of a take is sent (never the
// picture), and we work out a time for every word so the captions keep in step. The file
// is deleted straight after, as above.
async function transcribeWords(filePath, originalname, mimetype, { client, now = Date.now() } = {}) {
  if (process.env.MOCK_MODEL === "1") {
    try { fs.unlinkSync(filePath); } catch (_) {}
    const said = "Hi I'm Maya and I'd love to be your next trainee chef I work Saturdays at my uncle's cafe serving customers and cashing up";
    return said.split(" ").map((w, i) => ({ w, s: +(0.3 + i * 0.35).toFixed(2), e: +(0.6 + i * 0.35).toFixed(2) }));
  }
  if (!process.env.OPENAI_API_KEY && !client) {
    try { fs.unlinkSync(filePath); } catch (_) {}
    throw new Error("Captions aren't available just now.");
  }
  const openai = client || new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  try {
    const ext = extFor(mimetype, originalname);
    const tidy = (list) => list.slice(0, 900).map((x) => ({ w: String(x.w || "").trim(), s: Number(x.s) || 0, e: Number(x.e) || 0 })).filter((x) => x.w);
    // Short pieces, so captions keep close to the voice (lib/timedSpeech.js).
    return await withBackup(now, async () => {
      const got = await timed.timedWords(filePath, (wav) => words(openai, () => toFile(wav, "piece.wav", { type: "audio/wav" })), { min: 2, target: 4, max: 8 });
      return tidy(got.words);
    }, async () => {
      const res = await openai.audio.transcriptions.create({
        file: await toFile(fs.createReadStream(filePath), `take.${ext}`, { type: mimetype || `audio/${ext}` }), model: OLD_MODEL, language: "en",
        response_format: "verbose_json", timestamp_granularities: ["word"],
      });
      return tidy((res.words || []).map((x) => ({ w: x.word, s: x.start, e: x.end })));
    });
  } finally {
    try { fs.unlinkSync(filePath); } catch (_) {}
  }
}

module.exports.transcribeWords = transcribeWords;
