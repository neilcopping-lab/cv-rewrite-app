// We never say someone HASN'T done something unless they told us so.
//
// Neil's CV said "I haven't worked the floor or the pass" (17 Dec 2026). He's
// been a waiter and a head chef: his CV just didn't mention it. A thing that's
// missing from a CV isn't a thing the person hasn't done. So a "not yet" has to
// come from their own words. Anything else goes back to them as a question, in
// the match report, and never to the employer.
//
// It also keeps two other things off the page: notes to ourselves ("haven't
// described..."), and the names of children and partners.
const NOTE = /\b(?:haven't|have not|hasn't|didn't|did not|not|never|isn't|aren't|wasn't)\s+(?:been\s+|yet\s+|explicitly\s+|specifically\s+|clearly\s+)?(?:described?|mention(?:ed)?|list(?:ed)?|shown?|detail(?:ed)?|specif(?:y|ied)|stated?|evidenced?|covered|given|included?|documented|referenced)\b|\bno (?:clear |direct |specific |explicit )?(?:evidence|mention|detail|record|example)s?\b|\b(?:my|the|this) cv (?:doesn't|does not|only|shows|lists)\b|\bnot (?:clear|evident) (?:from|in)\b/i;
const NEG = /\b(?:haven't|have not|hasn't|don't|do not|didn't|did not|wasn't|can't|cannot|never|not|no|without|lack\w*|yet to)\b/i;
// Saying "I haven't", not just using the word "no" ("no accidents in five years" is a win).
const SELF = /\b(?:I(?:'ve| have)? (?:never|not|no)|I (?:haven't|hadn't|don't|do not|didn't|did not|can't|cannot|lack)|haven't|have not|never (?:worked|done|used|run|had|managed|led|been|held|written|sold)|not yet|yet to|no (?:direct |formal |hands.on |recent |real )?(?:experience|background|training|qualifications?))\b/i;
const TURN = /^(?:but|though|although|however)\b/i;
const FAMILY = /\b(my|our)\s+((?:(?:own|two|three|young|youngest|eldest|older|younger|little|late|teenage)\s+)*(?:daughter|son|child|children|daughters|sons|kids?|twins|baby|wife|husband|partner|girlfriend|boyfriend|mum|mother|dad|father|parents|brother|sister|grand(?:son|daughter|children|mother|father))),?\s+([A-Z][a-z]+(?:(?:,| and| &)\s+[A-Z][a-z]+)*)(?=[,.;:)\s]|$),?/g;
const NOT_NAMES = /^(?:January|February|March|April|May|June|July|August|September|October|November|December|In|At|And|But|The|While|When|Who|I|Is|Was|From|Since|During|After|Before|With|Working)\b/;

const flat = (s) => String(s || "").toLowerCase().replace(/[’‘]/g, "'");
const keys = (s) => [...new Set(flat(s).replace(/[^a-z0-9' ]+/g, " ").split(" ").filter((w) => w.length > 3 && !NEG.test(w) && !/^(?:have|with|that|this|from|been|though|although|however|specifically|there|would|which|them|they|across|those)$/.test(w)).map((w) => w.slice(0, 6)))];
const parts = (t) => String(t || "").replace(/[’‘]/g, "'").split(/(?<=[.!?])\s+/).map((s) => s.split(/,?\s+(?=(?:but|though|although|however)\s)/i));
const end = (s) => { const x = s.trim().replace(/^(?:but|though|although|however),?\s+/i, "").replace(/[,;\s]+$/, ""); return x ? x[0].toUpperCase() + x.slice(1) : ""; };

// Did they say it themselves? Their own sentence has to be a "no" too, about the same thing.
function theySaid(claim, said) {
  const k = keys(claim); if (!k.length) return false;
  return said.some((s) => { const have = keys(s); return k.filter((w) => have.includes(w)).length >= Math.max(1, Math.ceil(k.length * 0.4)); });
}
const noes = (texts) => texts.flatMap((t) => String(t || "").replace(/[’‘]/g, "'").split(/(?<=[.!?])\s+|\n+/)).filter((s) => NEG.test(s));

// One line, with any "I haven't" they never said taken out of it.
function honest(text, said) {
  let out = 0;
  const kept = parts(text).map((clauses) => {
    const ok = clauses.filter((c) => { const bad = NOTE.test(c) || ((SELF.test(c) || (TURN.test(c) && NEG.test(c))) && !theySaid(c, said)); if (bad) out++; return !bad; });
    if (!ok.length) return "";
    const s = ok.length === clauses.length ? clauses.join(" ").replace(/\s+(?=but|though|although|however)/i, ", ").replace(/,,/g, ",") : end(ok.join(" "));
    return /[.!?]$/.test(s) ? s : s + ".";
  }).filter(Boolean).join(" ");
  return out ? { text: kept, out } : { text: String(text || ""), out: 0 };
}

const unnamed = (t) => (typeof t === "string" ? t.replace(FAMILY, (all, my, who, name) => (NOT_NAMES.test(name) ? all : `${my} ${who}${/,$/.test(all) ? "," : ""}`)) : t);

// Goes over a finished CV. Gives back what changed, in the shape the spelling
// check uses, so the person sees it and can put it back.
function tidy(cv, { answers = [], cvText = "", mine = [] } = {}) {
  const said = noes([cvText, ...(answers || []).map((a) => (a && a.answer) || "")]), changes = [];
  const put = (o, k, path, after, why) => { if (o && typeof o[k] === "string" && after !== o[k]) { changes.push({ path, before: o[k], after, why }); o[k] = after; } };
  const NO = "We can't say you haven't done something unless you've told us";
  (cv.skillsMatch || []).forEach((m, i) => { const path = `skillsMatch.${i}.proof`; if (m.mine || mine.includes(path) || !/^(?:partial|gap)$/.test(m.status || "")) return; const h = honest(m.proof, said); if (h.out) put(m, "proof", path, h.text, NO); });
  cv.skillsMatch = (cv.skillsMatch || []).filter((m) => m.proof || m.plan);
  const name = (o, k, path) => put(o, k, path, unnamed(o && o[k]), "Employers don't need your family's names");
  name(cv, "personalStatement", "personalStatement");
  (cv.experience || []).forEach((r, i) => ["responsibilities", "achievements"].forEach((k) => (r[k] || []).forEach((_, j) => name(r[k], j, `experience.${i}.${k}.${j}`))));
  (cv.skills || []).forEach((s, i) => name(s, "proof", `skills.${i}.proof`));
  (cv.skillsMatch || []).forEach((s, i) => name(s, "proof", `skillsMatch.${i}.proof`));
  (cv.interests || []).forEach((_, i) => name(cv.interests, i, `interests.${i}`));
  return changes;
}

// Does a "partly" row actually say what's missing? If not, it's just evidence,
// and it doesn't belong under "what I haven't done yet".
const short = (m) => !!(m && (m.plan || NEG.test(m.proof || "") || /\b(?:only|rather than|ended in|yet|less than|limited|one-off|a while ago|years ago)\b/i.test(m.proof || "")));
module.exports = { honest, unnamed, tidy, short, noes, NOTE };
