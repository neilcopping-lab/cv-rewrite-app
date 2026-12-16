// Final spelling and grammar check (asked for by Neil, 30 Nov 2026).
//
// Runs once the person presses "Choose a design", over every line of the CV,
// including lines they typed themselves and lines added with the "make it
// better" options (none of which had been proofread before).
//
// It fixes spelling, grammar, punctuation and UK English ONLY. It must not
// change what a line says. Every fix is checked here before it's applied:
// the numbers must be identical, no dashes as punctuation, and the line must
// still be essentially the same words. Anything that fails is ignored. The
// person sees every change and can undo any of them.
const { askJSON } = require("./anthropic");
const { extractNumbers } = require("./sourceOfTruth");

// Every line of the CV, with the same paths the step 3 editor uses (so an
// undo is just an ordinary edit).
function lines(cv) {
  const out = [];
  const add = (path, text) => { if (typeof text === "string" && text.trim()) out.push({ path, text }); };
  add("header.targetRole", cv.header && cv.header.targetRole);
  add("personalStatement", cv.personalStatement);
  (cv.skills || []).forEach((s, i) => { add(`skills.${i}.skill`, s.skill); add(`skills.${i}.proof`, s.proof); });
  (cv.experience || []).forEach((r, i) => {
    (r.responsibilities || []).forEach((b, j) => add(`experience.${i}.responsibilities.${j}`, b));
    (r.achievements || []).forEach((b, j) => add(`experience.${i}.achievements.${j}`, b));
  });
  (cv.skillsMatch || []).forEach((m, i) => { add(`skillsMatch.${i}.proof`, m.proof); add(`skillsMatch.${i}.plan`, m.plan); });
  (cv.values || []).forEach((v, i) => add(`values.${i}.proof`, v.proof));
  (cv.words || []).forEach((w, i) => add(`words.${i}.why`, w.why));
  (cv.words || []).forEach((w, i) => { if (w.claim) add(`words.${i}.claim`, w.claim); if (w.means) add(`words.${i}.means`, w.means); });
  (cv.objects || []).forEach((x, i) => { add(`objects.${i}.what`, x.what); if (x.why) add(`objects.${i}.why`, x.why); });
  (cv.moments || []).forEach((m, i) => add(`moments.${i}.what`, m.what));
  (cv.interests || []).forEach((t, i) => add(`interests.${i}`, t));
  return out;
}

function getAt(cv, path) {
  return path.split(".").reduce((o, k) => (o == null ? o : o[/^\d+$/.test(k) ? +k : k]), cv);
}
function setAt(cv, path, value) {
  const p = path.split(".");
  const last = p.pop();
  const parent = p.reduce((o, k) => (o == null ? o : o[/^\d+$/.test(k) ? +k : k]), cv);
  if (parent == null) return false;
  parent[/^\d+$/.test(last) ? +last : last] = value;
  return true;
}

const words = (s) => String(s || "").toLowerCase().match(/[a-z0-9£%']+/g) || [];
const numKey = (s) => extractNumbers(s).map((n) => n.replace(/\s+/g, "")).sort().join("|");

// Is this a proofreading fix, and nothing more?
function safeFix(before, after) {
  if (typeof after !== "string") return false;
  const a = after.replace(/\s+/g, " ").trim();
  if (!a || a === before) return false;
  if (/[—–]|\s-\s/.test(a)) return false;                 // no dashes as punctuation
  if (numKey(a) !== numKey(before)) return false;                   // figures untouched
  const ratio = a.length / Math.max(1, before.length);
  if (ratio < 0.8 || ratio > 1.25) return false;                    // not a rewrite
  // Most words the same (spelling fixes change a word or two, not the line).
  const wb = words(before), wa = new Set(words(a));
  const kept = wb.filter((w) => wa.has(w)).length;
  const changed = wb.length - kept;
  if (changed > Math.max(2, Math.ceil(wb.length * 0.25))) return false;
  return a;
}

// Ask for fixes, check each one, and apply the safe ones to the CV.
async function run(cv) {
  const all = lines(cv);
  if (!all.length) return { changes: [] };
  const numbered = all.map((l, i) => `[${i}] ${l.text}`).join("\n");
  const out = await askJSON({
    system: "You are the proofreading pass for a UK CV. You correct spelling, grammar, punctuation and capitalisation, and change US spellings to UK English. You NEVER change what a line says: no new words for style, no new facts, no rephrasing, no changes to numbers, names, employers, job titles or the person's voice. CV lines often have no full stop and start with a verb; that is correct, leave it. Never use em dashes or en dashes.",
    prompt: `Proofread every line below. Return ONLY the lines that need a correction, with the whole corrected line. If a line is fine, leave it out. If nothing needs fixing, return an empty list.

Return JSON: {"fixes":[{"id":0,"text":"the whole corrected line","why":"a few plain words, e.g. spelling of 'received'"}]}

LINES:
${numbered}`,
    maxTokens: 6000,
  });
  const changes = [];
  for (const f of (out && out.fixes) || []) {
    const l = all[+f.id];
    if (!l) continue;
    const ok = safeFix(l.text, f.text);
    if (!ok) continue;
    if (getAt(cv, l.path) !== l.text) continue; // line changed under us
    setAt(cv, l.path, ok);
    changes.push({ path: l.path, before: l.text, after: ok, why: String(f.why || "").replace(/[—–]/g, ",").slice(0, 120) });
  }
  return { changes };
}

function message(changes, skipped) {
  if (skipped) return "Your AI setting is Off, so we haven't run the spelling and grammar check. Please read every line carefully yourself before you send it.";
  if (!changes.length) return "We checked every line and didn't find anything to correct.";
  return `We checked every line and corrected ${changes.length} thing${changes.length > 1 ? "s" : ""}. Have a look below and undo anything you'd rather keep your way.`;
}

module.exports = { run, lines, safeFix, message, getAt, setAt };
