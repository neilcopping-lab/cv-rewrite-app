// Thin Anthropic wrapper. Everything model-facing goes through here so the
// system rules, JSON handling and error behaviour live in one place.
const Anthropic = require("@anthropic-ai/sdk");
// Identity shield: personal details are swapped for placeholders before
// anything reaches the model, and put back when the reply comes in.
const shield = require("./identityShield");

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5";
// A faster, cheaper model for secondary analytical passes (self-review) where
// deep creative judgement isn't required. The main write and the fabrication
// gate stay on MODEL. Override with FAST_MODEL if needed.
const FAST_MODEL = process.env.FAST_MODEL || "claude-haiku-4-5-20251001";
let client = null;
function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  if (!client) client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

// How long to wait for one reply before asking again. The default is ten
// minutes whatever the size, so one stuck call could hold a whole CV up.
// Longer replies get longer, so a good one is never cut off.
const waitFor = (budget) => (budget <= 8000 ? 4 : budget <= 16000 ? 6 : 10) * 60 * 1000;

// Test-only mock switch (MOCK_MODEL=1) so the full pipeline can run offline.
const MOCK = process.env.MOCK_MODEL === "1";
function mock() { return require("./mockModel"); }

// What people see if the AI service can't be reached (out of credit, busy,
// key problem, network blip). The real reason goes to the server log only,
// so job seekers never see technical error codes.
const AI_UNAVAILABLE =
  "Sorry, our AI helper is taking a quick breather. Your details are still on this page, so please try again in a few minutes.";
function friendlyAIError(e) {
  const raw = (e && e.message) || String(e);
  const tag = /credit balance/i.test(raw) ? "OUT OF CREDIT: top up the Anthropic account" : "service error";
  console.error(`[anthropic] ${tag}:`, e && e.status ? e.status : "", raw);
  const out = new Error(AI_UNAVAILABLE);
  out.aiUnavailable = true;
  out.cause = e;
  return out;
}
// For tests: record exactly what would be sent to the model.
function audit(system, prompt) {
  if (!process.env.MODEL_PROMPT_LOG) return;
  try { require("fs").appendFileSync(process.env.MODEL_PROMPT_LOG, JSON.stringify({ system, prompt }) + "\n"); } catch (_) {}
}
function shielded(system, prompt) {
  const m = shield.mask(prompt, system);
  const sys = m.note ? `${m.texts[1] || ""}\n\n${m.note}` : m.texts[1];
  return { m, system: sys, prompt: m.texts[0] };
}

// Ask the model and get raw text back.
// Notes on newer models:
//  - They reject the `temperature` parameter, so we do not send it.
//  - On a big task they can spend their whole token budget before producing any
//    visible text, returning an EMPTY reply with stop_reason "max_tokens". So if
//    we get nothing back, we automatically retry with a larger budget (guarding
//    against the model rejecting a budget that is too large for it).
async function ask({ system, prompt, maxTokens = 4000, model }) {
  const s = shielded(system, prompt);
  return s.m.restore(await askRaw({ system: s.system, prompt: s.prompt, maxTokens, model }));
}

// Talks to the model. Only ever called with text the shield has already masked.
async function askRaw({ system, prompt, maxTokens = 4000, model }) {
  audit(system, prompt);
  if (MOCK) return JSON.stringify(mock().respond({ system, prompt }));
  const c = getClient();
  if (!c) throw friendlyAIError(new Error("ANTHROPIC_API_KEY not set"));

  const budgets = [maxTokens];
  for (const bigger of [16000, 32000]) if (bigger > maxTokens) budgets.push(bigger);

  let text = "";
  for (const budget of budgets) {
    let res;
    try {
      res = await c.messages.create({
        model: model || MODEL,
        max_tokens: budget,
        system,
        messages: [{ role: "user", content: prompt }]
      }, { timeout: waitFor(budget) });
    } catch (e) {
      // Model won't accept this budget (too large): try the next one down/up.
      if (budget !== maxTokens && /max_tokens|max output|too large|maximum/i.test(e.message || "")) continue;
      throw friendlyAIError(e);
    }
    text = (res.content || []).map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    if (text) return text;                         // got a real answer
    if (res.stop_reason !== "max_tokens") break;   // empty for another reason: stop
  }
  return text;
}

// Ask and parse strict JSON. We ask the model to emit only JSON, then defend
// against stray prose by extracting the first {...} / [...] block.
async function askJSON({ system, prompt, maxTokens = 8000, model }) {
  const s = shielded(system, prompt);
  if (MOCK) { audit(s.system, s.prompt); return s.m.restoreDeep(mock().respond({ system: s.system, prompt: s.prompt })); }
  let lastErr, best = null, budget = maxTokens;
  // Two attempts: guards against the occasional cut-off / malformed reply.
  // A reply we could only part-read counts as a failed attempt too: accepting
  // it silently is how a CV went out with no job history (16 Dec 2026).
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await askRaw({
      system: s.system + "\n\nReturn ONLY valid, COMPLETE JSON. No markdown fences, no commentary. Inside a value, write quote marks as single quotes and never use a line break. Do not truncate the response.",
      prompt: s.prompt,
      maxTokens: budget,
      model
    });
    try {
      // Placeholders are restored after parsing, so a detail containing a
      // quote mark can never break the JSON.
      const info = {};
      const data = parseJSON(text, info);
      if (!info.partial) return s.m.restoreDeep(data);
      const size = JSON.stringify(data).length;
      if (!best || size > best.size) best = { data, size };
      console.warn(`[anthropic] reply only part-readable (attempt ${attempt + 1}, kept ${size} of ${text.length} characters)`);
      budget = Math.max(budget, 16000);
    } catch (e) {
      lastErr = e;
    }
  }
  // Still only part of it after two goes: hand back the fuller of the two.
  // Callers that can't do without the rest check for what's missing.
  if (best) return s.m.restoreDeep(best.data);
  throw new Error(
    "The AI reply could not be read as JSON (it may have been cut off). Please try again. (" +
      (lastErr ? lastErr.message : "unknown") + ")"
  );
}

// Put right the two slips that break an otherwise complete reply, without
// losing a word: a real line break inside a value, and a quote mark inside a
// value that wasn't escaped ("Built "Shout", a newsletter").
function tidyStrings(s) {
  let out = "", inStr = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (!inStr) { out += c; if (c === '"') inStr = true; continue; }
    if (c === "\\") { out += c + (s[i + 1] || ""); i++; continue; }
    if (c === "\n" || c === "\r" || c === "\t") { out += " "; continue; }
    if (c === '"') {
      // A closing quote is followed by : ] } or the end, or by a comma and
      // then the start of another value. Anything else is part of the words.
      if (/^\s*(?:[:\]}]|$|,\s*(?:["{[\d-]|true\b|false\b|null\b))/.test(s.slice(i + 1, i + 60))) { out += c; inStr = false; }
      else out += '\\"';
      continue;
    }
    out += c;
  }
  return out;
}

// `info.partial` is set when some of the reply had to be thrown away.
function parseJSON(text, info = {}) {
  if (!text) throw new Error("Empty model response");
  let t = text.trim();
  // strip ```json fences if present
  t = t.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(t);
  } catch (_) {
    /* fall through to extraction + repair */
  }
  // Narrow to the first JSON opener onward.
  const first = Math.min(
    ...["{", "["].map((c) => (t.indexOf(c) === -1 ? Infinity : t.indexOf(c)))
  );
  if (first === Infinity) throw new Error("Model did not return parseable JSON");
  const body = t.slice(first);

  // Try the clean span first (opener to last closer).
  const lastObj = body.lastIndexOf("}");
  const lastArr = body.lastIndexOf("]");
  const last = Math.max(lastObj, lastArr);
  if (last > 0) {
    try { return JSON.parse(body.slice(0, last + 1)); } catch (_) {}
    try { return JSON.parse(tidyStrings(body.slice(0, last + 1))); } catch (_) {}
  }

  // Repair a truncated reply: trim to a structurally balanced point and close
  // any still-open braces/brackets. Salvages a reply cut off mid-list.
  const repaired = repairTruncatedJSON(tidyStrings(body)) || repairTruncatedJSON(body);
  if (repaired) { info.partial = true; return repaired; }

  throw new Error("Model did not return parseable JSON");
}

// Walk back from the end to the last position where brackets balance and we're
// not inside a string, drop a dangling comma, close open structures, parse.
function repairTruncatedJSON(s) {
  for (let end = s.length; end > 0; end--) {
    const stack = [];
    let inStr = false, esc = false, ok = true;
    for (let i = 0; i < end; i++) {
      const c = s[i];
      if (inStr) {
        if (esc) esc = false;
        else if (c === "\\") esc = true;
        else if (c === '"') inStr = false;
        continue;
      }
      if (c === '"') inStr = true;
      else if (c === "{") stack.push("}");
      else if (c === "[") stack.push("]");
      else if (c === "}" || c === "]") {
        if (stack.pop() !== c) { ok = false; break; }
      }
    }
    if (!ok || inStr) continue;               // unbalanced or mid-string: back up
    let cand = s.slice(0, end).replace(/,\s*$/, "");
    for (let k = stack.length - 1; k >= 0; k--) cand += stack[k];
    try { return JSON.parse(cand); } catch (_) {}
  }
  return null;
}

module.exports = { ask, askJSON, parseJSON, MODEL, FAST_MODEL, AI_UNAVAILABLE, friendlyAIError, hasKey: () => MOCK || !!process.env.ANTHROPIC_API_KEY };
