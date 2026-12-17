// The CV writer, rebuilt (28 Nov 2026).
//
// The old writer did everything in one giant AI call, from the first 9,000
// characters of the CV, and trusted the AI with dates. Long careers lost their
// older roles, dates went wrong and the opening paragraph could contradict
// the rest. This one works in stages, from the career record the person has
// checked at step 2:
//
//   1. Career history: the AI writes the bullet points for each role from
//      that role's own text in the CV, plus anything the person told us.
//      Employer, job title and dates are copied from the record, never
//      written by the AI, and every role the person kept is on the CV.
//   2. Skills and the skills-match, from the finished history (in parallel
//      with 3).
//   3. The personal statement, written last from the finished history, so
//      it can't contradict it.
//   4. A hiring manager's read: fixes repeats and contradictions, and says
//      plainly how the CV lands for this job.
//
// Every line keeps a note of where it came from (your CV, an answer, or your
// story bank), so the person can see it at step 3.
// The honesty check still runs after all of this (server.js).

const { askJSON, hasKey, FAST_MODEL } = require("./anthropic");
const { CORE_RULES } = require("./prompts");
const house = require("./house");
const { EMPTY_CV } = require("./cvGenerator");
const record = require("./careerRecord");
const readability = require("./readability");
const matchRow = require("./matchRow");
const testimonials = require("./testimonials");
const standards = require("./standards");
const values = require("./values");

const STYLE_GUIDE = {
  professional: "PROFESSIONAL & POLISHED: clear, credible and recruiter-friendly. Confident but not flashy.",
  warm: "WARM & PERSONABLE: friendly and human, a natural first-person voice, genuine without being casual.",
  concise: "CONCISE & PUNCHY: short, high-impact sentences, minimal filler, every word earning its place.",
  senior: "CONFIDENT & SENIOR: authoritative and strategic, leadership-focused, the register of an experienced professional."
};

const WRITER_RULES = `
HONESTY (hard):
- Use only what is in the role's own CV text and the candidate's answers. Never add a claim, number, scope, team size, sector or result that isn't there.
- Copy every number exactly as the source gives it.
- Never write [MISSING] or leave a gap in a sentence. If you can't say something fully and truthfully, leave that sentence out.
- Don't work out totals or durations the candidate never stated ("five years' experience" from their dates).
- Write in the first person or as plain verb-led bullets, never "he" or "she".
- Never name their children, partner or other family ("my daughter", not her name).
- No em dashes or en dashes. UK spelling.
- An answer headed "From my career file" holds everything they've told us on earlier CVs: old CVs, answers, and every line they've used for each job. It's as true as their CV. Use whatever there helps with THIS job, and keep each fact with the job it belongs to. If it disagrees with their CV or a newer answer, the CV and the newer answer win.
${house.STRANGER}`;

const answerBlock = (answers) => (answers || [])
  .filter((a) => a && a.answer)
  .map((a, i) => `[A${i + 1}] Q: ${a.question || ""}\nA: ${a.answer}`)
  .join("\n\n");

// Where a line came from: "cv", "answer" or "story" (an answer that came out
// of the person's story bank). We check the words ourselves rather than trust
// the AI's label: the line goes to whichever source shares most of its
// distinctive words. The AI's label only settles a tie.
const STOPW = new Set("the and for with from that this have has had was were are our their they them into over across within about after before also such than then which while where when what who whom your you yours of to in on at by as an a or it its is be been being".split(" "));
const keyWords = (t) => [...new Set(String(t || "").toLowerCase().replace(/[^a-z0-9£%\s]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !STOPW.has(w)))];
const kindOf = (a) => (a && a.fromStory ? "story" : a && a.library ? "file" : "answer");
function attribute(text, cvText, answers, from) {
  const words = keyWords(text);
  if (!words.length) return sourceOf(from, answers);
  const share = (src) => { const s = " " + String(src || "").toLowerCase().replace(/[^a-z0-9£%\s]/g, " ").replace(/\s+/g, " ") + " "; return words.filter((w) => s.includes(" " + w + " ")).length / words.length; };
  const cvShare = share(cvText);
  // Words the line shares with an answer but that aren't anywhere in the CV
  // mean the line includes something they told us.
  const cvFlat = " " + String(cvText || "").toLowerCase().replace(/[^a-z0-9£%\s]/g, " ").replace(/\s+/g, " ") + " ";
  const inCv = (w) => cvFlat.includes(" " + w + " ");
  const onlyAnswer = (a) => { const s = " " + String(a || "").toLowerCase().replace(/[^a-z0-9£%\s]/g, " ").replace(/\s+/g, " ") + " "; return words.filter((w) => s.includes(" " + w + " ") && !inCv(w)).length; };
  const answered = (answers || []).filter((x) => x && x.answer);
  const mixed = answered.map((a, i) => [onlyAnswer(a.answer), i]).sort((x, y) => y[0] - x[0])[0];
  if (mixed && mixed[0] >= 2) return kindOf(answered[mixed[1]]);
  let best = -1, bestShare = 0;
  (answers || []).filter((x) => x && x.answer).forEach((a, i) => { const v = share(a.answer); if (v > bestShare) { bestShare = v; best = i; } });
  if (best >= 0 && bestShare > cvShare + 0.1) return kindOf(answers.filter((x) => x && x.answer)[best]);
  if (cvShare > bestShare + 0.1) return "cv";
  return sourceOf(from, answers);
}
function sourceOf(from, answers) {
  const m = /^A(\d+)$/i.exec(String(from || "").trim());
  if (!m) return "cv";
  const a = (answers || []).filter((x) => x && x.answer)[Number(m[1]) - 1];
  return kindOf(a);
}

const coreOf = (gaps) => (gaps && gaps.requirements || []).filter((r) => r.core).map((r) => r.requirement);

// ---------- 1. career history ----------
async function writeHistory({ rec, advertText, gaps, answers, styleLine, sampleBlock, only }) {
  const roles = record.onCv(rec).filter((r) => !only || only.includes(r.id));
  const isNow = (d) => /\b(present|now|current|to date|today)\b/i.test(String(d || ""));
  const roleBlock = roles.map((r) => `### ROLE ${r.id} (${r.level === "full" ? "FULL: up to 8 bullets" : "SHORT: up to 3 bullets"}; ${isNow(r.dates) ? "CURRENT ROLE: responsibilities in the present tense" : "PAST ROLE: everything in the past tense"})
${r.title} | ${r.company} | ${r.dates}
CV TEXT FOR THIS ROLE:
"""${(r.source || "(none: the candidate added this role themselves; only use what their answers say about it)").slice(0, 6000)}"""`).join("\n\n");

  const data = await askJSON({
    system: CORE_RULES + "\n\nYou are the career-history pass. You write the bullet points for each role, one role at a time, from that role's own text." + WRITER_RULES,
    prompt: `Write the bullets for EVERY role listed below. Return one entry per role id, in the same order. Do not skip any role, do not merge roles, do not invent roles.

For each role:
- "responsibilities": what they did, verb-led, tailored to the job advert where it's true.
- "achievements": results, with the numbers the source gives.
- Each bullet is {"text":"...","from":"cv"} or {"text":"...","from":"A3"} when it comes from answer A3.
- Put first whatever shows the advert's CORE REQUIREMENTS (listed below), for example leading and developing a team. If the candidate's answers describe this role in more detail (team size, offices, coaching, results), use those answers under this role.
- FULL roles: up to 8 bullets in total, and at least 3 whenever the source holds that many, because white space sells nobody. SHORT roles: up to 3. MOST IMPORTANT FOR THIS JOB FIRST in each list, because the candidate picks the length afterwards and the last ones come off first. Only as many as the source really supports: never split one fact into two or pad. Keep every bullet to one or two lines.
- Tense: each role's heading says CURRENT or PAST. CURRENT role: responsibilities in the present tense ("Lead", "Connect"). PAST roles: past tense ("Led", "Generated"). Achievements are always in the past tense ("Built", "Authored"), even in the current role.
- Never repeat the same fact in two roles.

Also return:
- "education": each qualification from EDUCATION below, as {"qualification":"","institution":"","dates":"","grade":""}, copied, not reworded. Add any qualification the candidate gives in their answers.
- "interests": 3 to 6 real interests, as {"text":"","from":"cv"|"A2"}. Use the CV's interests and anything the candidate says in their answers. Keep their meaning, tidy the wording. Never add an interest they didn't give.

Return JSON:
{"roles":[{"id":"r1","responsibilities":[{"text":"","from":"cv"}],"achievements":[{"text":"","from":"cv"}]}],"education":[{"qualification":"","institution":"","dates":"","grade":""}],"interests":[{"text":"","from":"cv"}]}

WRITING STYLE: ${styleLine}${sampleBlock}

CORE REQUIREMENTS OF THE JOB:
${coreOf(gaps).map((r) => "- " + r).join("\n") || "- (see advert)"}

JOB ADVERT:
"""${String(advertText || "").slice(0, 20000)}"""

ROLES:
${roleBlock}

EDUCATION (from the CV):
${(rec.education || []).map((e) => "- " + e.text + (e.dates ? ` (${e.dates})` : "")).join("\n") || "- (none listed)"}

INTERESTS (from the CV):
${(rec.interests || []).map((x) => "- " + x).join("\n") || "- (none listed)"}

CANDIDATE ANSWERS:
"""${answerBlock(answers).slice(0, 30000) || "(none)"}"""`,
    maxTokens: 16000,
  });
  return data || {};
}

// ---------- no job is ever left blank (16 Dec 2026) ----------
// A garbled AI reply once came back with nothing under any job, and the CV
// went out like that. Now any job we have words for but no lines under is
// asked for again, and if that fails too it gets the person's own words.
const roleId = (id) => { const t = String(id == null ? "" : id).trim(); const m = /\b([ru]\d+)\b/i.exec(t); return m ? m[1].toLowerCase() : /^\d+$/.test(t) ? "r" + t : t; };
const hasLines = (w) => !!w && ["responsibilities", "achievements"].some((k) => (Array.isArray(w[k]) ? w[k] : []).some((b) => String((b && b.text) || (typeof b === "string" ? b : "")).trim()));
const blankRoles = (rec, written) => {
  const byId = new Map(((written && written.roles) || []).filter(Boolean).map((r) => [roleId(r.id), r]));
  return record.onCv(rec).filter((r) => ownLines(r).length && !hasLines(byId.get(r.id)));
};

// A long career used to be written in one go, and a CV with twelve jobs took
// longer than the page would wait (17 Dec 2026). Past five jobs it's written in
// up to four batches side by side, newest jobs first, then put back together.
const BATCH_OVER = 5;
function batches(ids) {
  if (ids.length <= BATCH_OVER) return [null];
  const n = Math.min(4, Math.ceil(ids.length / 3)), size = Math.ceil(ids.length / n), out = [];
  for (let i = 0; i < ids.length; i += size) out.push(ids.slice(i, i + size));
  return out;
}
function mergeHistory(parts) {
  const out = { roles: [], education: [], interests: [] }, seen = new Set();
  const flat = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9£%]+/g, " ").trim();
  for (const p of parts.filter(Boolean)) {
    for (const r of (Array.isArray(p.roles) ? p.roles : []).filter(Boolean)) {
      // The same answer can fit two jobs in two batches: it goes on the first only.
      for (const k of ["responsibilities", "achievements"]) if (Array.isArray(r[k])) r[k] = r[k].filter((b) => { const t = flat(b && b.text !== undefined ? b.text : b); if (!t || seen.has(t)) return false; seen.add(t); return true; });
      out.roles.push(r);
    }
    for (const k of ["education", "interests"]) if (!out[k].length && (p[k] || []).length) out[k] = p[k];
  }
  return out;
}

async function completeHistory(args) {
  const groups0 = batches(record.onCv(args.rec).map((r) => r.id));
  let written;
  if (groups0.length === 1) written = { ...((await writeHistory(args)) || {}) };
  else {
    const parts = await Promise.all(groups0.map((only) => writeHistory({ ...args, only }).catch((e) => { if (e && e.aiUnavailable) throw e; console.warn("[cvWriter] a batch of jobs failed, asking again:", e.message); return null; })));
    written = mergeHistory(parts);
  }
  written.roles = (Array.isArray(written.roles) ? written.roles : []).filter(Boolean);
  const blank = blankRoles(args.rec, written).map((r) => r.id);
  if (blank.length) {
    console.warn(`[cvWriter] ${blank.length} job(s) came back blank, asking again: ${blank.join(", ")}`);
    // A few at a time, so the replies are short and one slip can't take the lot.
    const groups = [];
    for (let i = 0; i < blank.length; i += 4) groups.push(blank.slice(i, i + 4));
    const more = await Promise.all(groups.map((only) => writeHistory({ ...args, only }).catch(() => null)));
    for (const m of more) {
      if (!m) continue;
      const good = (m.roles || []).filter((r) => r && blank.includes(roleId(r.id)) && hasLines(r));
      written.roles = written.roles.filter((r) => !good.some((g) => roleId(g.id) === roleId(r.id))).concat(good);
      for (const k of ["education", "interests"]) if (!(written[k] || []).length && (m[k] || []).length) written[k] = m[k];
    }
  }
  if (!(written.interests || []).length) written.interests = (args.rec.interests || []).map((text) => ({ text, from: "cv" }));
  return written;
}

// The person's own lines for a job, straight from their CV.
function ownLines(role) {
  const flat = (t) => record.norm(t).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const facts = [role.company, role.title, role.dates, role.location].map(flat).filter(Boolean);
  const isFact = (t) => { let x = ` ${flat(t)} `; for (const f of facts) x = x.replace(` ${f} `, " "); return x.trim().length < 12; };
  const bits = String(role.source || "").split(/\r?\n|\s*[•●▪◦]\s*/).map((t) => t.replace(/^[\s*·\-–—]+/, "").trim()).filter(Boolean);
  const out = [];
  for (const b of bits) for (const piece of (b.length > 220 ? readability.sentences(b) : [b])) {
    const t = piece.replace(/(\d)\s*[–—]\s*(?=\d)/g, "$1 to ").replace(/\s*[–—]\s*|\s+-\s+/g, ", ").replace(/\s+/g, " ").trim();
    if (t.length < 15 || /:$/.test(t) || isFact(t) || readability.isBroken(t)) continue;
    out.push(t.charAt(0).toUpperCase() + t.slice(1));
  }
  return out;
}

// Last look before the CV is shown: the honesty check and the tidy-ups can
// take lines out, so any job they emptied gets the person's own words back.
// "volunteer cook" from the middle of a sentence still starts a line on a CV.
const upper = (s) => { const x = String(s || ""); return /^[a-z][a-z' ]/.test(x) ? x[0].toUpperCase() + x.slice(1) : x; };
function fillBlankRoles(cv, rec) {
  const filled = [];
  const byId = new Map(record.onCv(rec).map((r) => [r.id, r]));
  (cv.experience || []).forEach((x) => {
    const r = byId.get(x.roleId);
    if (!r || (x.responsibilities || []).length + (x.achievements || []).length) return;
    const lines = ownLines(r).slice(0, r.level === "full" ? 8 : 3);
    if (!lines.length) return;
    x.responsibilities = lines;
    x.achievements = [];
    x.sources = { responsibilities: lines.map(() => "cv"), achievements: [] };
    filled.push(r.id);
  });
  if (filled.length) console.warn(`[cvWriter] used the person's own words for: ${filled.join(", ")}`);
  return filled;
}

// Build the experience section: facts from the record, bullets from the AI.
// Every kept role appears, in the record's order, whatever the AI returned.
function assembleHistory(rec, written, answers, cvText) {
  const byId = new Map(((written && written.roles) || []).filter(Boolean).map((r) => [roleId(r.id), r]));
  return record.onCv(rec).map((r) => {
    const w = byId.get(r.id) || {};
    const lines = (arr) => (Array.isArray(arr) ? arr : [])
      .map((b) => (typeof b === "string" ? { text: b, from: "cv" } : b))
      .filter((b) => b && String(b.text || "").trim());
    const resp = lines(w.responsibilities), ach = lines(w.achievements);
    const cap = r.level === "full" ? 8 : 3;
    const keepAch = ach.slice(0, r.level === "full" ? 4 : (resp.length ? 1 : 3));
    const keepResp = resp.slice(0, Math.max(0, cap - keepAch.length));
    return {
      company: upper(r.company),
      title: upper(r.title),
      dates: r.dates,
      location: r.location,
      responsibilities: keepResp.map((b) => String(b.text).trim()),
      achievements: keepAch.map((b) => String(b.text).trim()),
      reasonForLeaving: null,
      roleId: r.id,
      level: r.level,
      relevance: r.relevance,
      sources: {
        responsibilities: keepResp.map((b) => attribute(b.text, cvText, answers, b.from)),
        achievements: keepAch.map((b) => attribute(b.text, cvText, answers, b.from)),
      },
    };
  });
}

// ---------- 2. skills and skills-match ----------
async function writeSkills({ cv, advertText, gaps, answers, styleLine }) {
  return askJSON({
    system: CORE_RULES + "\n\nYou are the skills pass. You pick the candidate's strongest real skills for this job, each with proof from their finished career history." + WRITER_RULES,
    prompt: `From the FINISHED CAREER HISTORY and the candidate's answers, write:
- "skills": 5 or 6 key skills for THIS job, in the advert's own terms where true. Each {"skill":"","proof":"one or two sentences, 15 to 35 words: what they did, where, and what came of it, in the candidate's own voice, as "I" or starting with a past-tense verb ("I run a 90 seat restaurant", never "Runs a 90 seat restaurant" or "describes self as")","from":"cv"|"A2"}. Lead with the CORE REQUIREMENTS. Join up evidence from different jobs where it shows the same skill: that is what makes this section worth reading. Do NOT copy a history line word for word. Use each figure (like a percentage or a £ amount) in at most ONE skill.
- "skillsMatch": the advert's requirements, essential ones first, then desirable, at most 14: {"requirement":"the advert's words, short","status":"strong"|"partial"|"gap","proof":"","plan":""}. This goes to the employer, and it is HONEST: employers trust a CV that says plainly what someone can and can't do yet, and how they'd close the gap.
  - "strong": clear evidence. "proof" = one or two short sentences with the example. "plan" = "".
  - "partial": some or indirect evidence. "proof" = what they HAVE done. Only add what's missing if THEY told you in their answers, or their own dates and jobs make it certain ("Agency side rather than client side"). "plan" = how they say they'd close it, ONLY if their answers say so, else "".
  - NEVER write that they haven't done something just because it isn't on their CV. People leave things out, and "I haven't worked in a kitchen" is a false statement if they have. "I haven't", "I've never" and "not" are only allowed when their own answers say so. And never write about the CV itself ("haven't described", "no evidence of"): put that in matchReport "missing", as a question to them.
  - "gap": they haven't done it, and their answers say so. Include a gap row ONLY if the candidate's answers give the closest thing they've done or a plan. "proof" = the closest real thing they've done, said as that and no more. "plan" = their own plan in their own words. If their answers say nothing about this gap, leave the row out: never write a plan for them.
  - "proof" and "plan" are the candidate speaking, so write them as "I": "I haven't used Excel, but I cash up and do the stock every day", never "Hasn't used Excel" or "Manages stock". A line can start with a verb in the past tense ("Cut food waste from 9% to 4%").
  - Never dress a partial or a gap up as a match. Don't reuse a proof line word for word from the skills.
- "matchReport": one row for EVERY requirement in the GAP ANALYSIS, same order: {"requirement":"","status":"strong"|"partial"|"gap","evidence":"max 20 words","missing":"","nextStep":""}. "strong" = clear evidence with an example or result, "partial" = some but thin or indirect, "gap" = none. Never upgrade without real evidence.
  For "partial" and "gap" rows also give: "missing" = exactly what would turn it into a strong match, talking to the candidate as "you", max 18 words ("An example where you briefed the agency, not where you were one"); "nextStep" = one realistic, free or cheap thing they could start this week to close it, max 18 words. Never name a course, provider or price. Leave "nextStep" empty if it can't be closed by learning or practice (a licence, a location, years in a sector), and never suggest bending the truth. For "strong" rows both are "".

Return JSON: {"skills":[{"skill":"","proof":"","from":"cv"}],"skillsMatch":[{"requirement":"","status":"strong","proof":"","plan":""}],"matchReport":[{"requirement":"","status":"strong","evidence":"","missing":"","nextStep":""}]}

WRITING STYLE: ${styleLine}

CORE REQUIREMENTS: ${coreOf(gaps).join("; ") || "(see advert)"}

GAP ANALYSIS:
${JSON.stringify((gaps && gaps.requirements) || []).slice(0, 8000)}

JOB ADVERT:
"""${String(advertText || "").slice(0, 20000)}"""

FINISHED CAREER HISTORY:
${historyText(cv)}

CANDIDATE ANSWERS:
"""${answerBlock(answers).slice(0, 30000) || "(none)"}"""`,
    maxTokens: 8000,
  });
}

function historyText(cv) {
  return (cv.experience || []).map((r) => `${r.title} | ${r.company} | ${r.dates}\n${[...r.responsibilities, ...r.achievements].map((b) => "- " + b).join("\n")}`).join("\n\n");
}

// ---------- 3. personal statement (last) ----------
async function writeStatement({ cv, rec, cvText, advertText, gaps, answers, styleLine, sampleBlock, feedback }) {
  const timeline = (rec.roles || []).map((r) => `- ${r.title}, ${r.company}: ${r.dates || "dates not given"}`).join("\n");
  return askJSON({
    system: CORE_RULES + "\n\nYou are the personal-statement pass. You write the opening, a STATEMENT OF INTENT, LAST, from the finished CV, so it matches it exactly." + WRITER_RULES,
    prompt: `Write:
- The opening paragraph, as a STATEMENT OF INTENT: a pitch sandwich with a plan at the end, in four parts. Most personal statements sound the same because they look back and list adjectives. This one says who they are and what they mean to do. Test every sentence: if you could swap in another person's name and it would still be true, cut it. It is about the PERSON, not a summary of their experience: the history section does that job. First person, the way they'd say it out loud to someone they'd just met. 60 to 110 words in all.
  "connect" (one or two sentences): the human. Its FIRST sentence is set as a headline on the page, so keep it under 20 words and make it the one thing to remember. If they answered "If they only remember one thing about you tomorrow", build that sentence from their answer, in their words, and add nothing to it. Something real and specific from THE REAL YOU answers, their interests, their profile or how they got started, that a stranger would remember. Never open with a job title, an employer, a number of years or a percentage. If they've told us nothing personal anywhere, return "".
  "fit" (ONE sentence): why they suit THIS job, with one real example. At most one figure. If they said why they want this job, use it here.
  "values" (one or two sentences): what they stand for and what it looks like in how they work, from their own answers, or shown by something they really did. Show it, don't list adjectives. What clients or colleagues say about them belongs here if they've told us: report it plainly ("clients tell me"), never as a quotation, and never stronger than they put it. If nothing supports it, return "".
  "intent" (one or two sentences): what they'd set out to do in THIS job, starting "I want to", "I'd like to" or "I'd start by". ONLY from their answer to "Say you got this job. What would you want to have sorted, changed or started six months in?" or the same thing said elsewhere in their answers. It is a hope and a plan, never a promise of a result, a figure or a date they didn't give. If they haven't told us, return "": never write a plan for them.
  Use their own words and turns of phrase wherever you can. Plain and warm beats clever.
  Facts must match the TIMELINE exactly: say what they do now in the present tense, and say how long they've done something ONLY in the words their CV or answers use ("nine years in recruitment", "15 years in hospitality management"). Never invent a duration like "the last few years".
  Every work claim names a real example from the finished history (an employer, a team, a number). If they gave something practical (where they live, a licence, when they can start), it can close "fit" in a few words. No generic lines like "a track record of delivering measurable results" or "strong stakeholder management".
- "header": {"name":"","contacts":{"email":"","phone":"","location":""}} copied from the CV (placeholders like [NAME] stay exactly as written). location = town only.

Return JSON: {"connect":"","fit":"","values":"","intent":"","header":{"name":"","contacts":{"email":"","phone":"","location":""}}}
${feedback ? `\nA HIRING MANAGER READ YOUR LAST VERSION AND SAID:\n${feedback}\nFix what you can with facts that are ALREADY in the finished history or the answers. If a point asks for something the candidate hasn't given us (a target, a number, a team they didn't mention), ignore that point: never fill a gap with a claim.\n` : ""}

WRITING STYLE: ${styleLine}${sampleBlock}

CORE REQUIREMENTS: ${coreOf(gaps).join("; ") || "(see advert)"}

TIMELINE (facts, checked by the candidate):
${timeline}

THE TOP OF THEIR CV (their own profile and contact details: build on THEIR words and claims first, they're already true):
"""${String(cvText || "").slice(0, 4000)}"""

FINISHED CAREER HISTORY:
${historyText(cv).slice(0, 20000)}

JOB ADVERT:
"""${String(advertText || "").slice(0, 12000)}"""

CANDIDATE ANSWERS:
"""${answerBlock(answers).slice(0, 20000) || "(none)"}"""`,
    maxTokens: 3000,
  });
}

// ---------- what they'd get ----------
// "Quick: I was one of eight picked to launch Tate Professional" means nothing
// to a stranger. Takes each word and the story behind it, and turns it into what
// the employer would notice, what happened, and why that's useful in this job.
// If the story can't be followed, it asks instead of guessing. Other people's
// words never come here, only the person's own.
async function explainWords({ words, advertText }) {
  if (!(words || []).length) return [];
  const out = await askJSON({
    system: CORE_RULES + "\n\nYou are the what-they'd-get pass. You turn words a candidate uses about themselves into something a stranger understands and an employer wants." + WRITER_RULES,
    prompt: `For each one, return:
  "claim": up to 9 words, what an employer would NOTICE working with them. A plain sentence, not an adjective ("I take on more than my own job", "You'll hear bad news early").
  "why": one or two short sentences of proof, first person: what happened and what came of it. Only facts from their story.
  "means": finishes the sentence "For you: ..." in up to 18 words, starting with a small letter. Why that's useful in THIS job. It's a plain benefit, never a promised result, figure or date.
  "ask": "" if a stranger could follow their story. If it leans on an internal name, an abbreviation or a detail that's never explained, or you can't see why it matters, put the ONE short question that would fix it.

Return JSON: {"words":[{"word":"exactly as given","claim":"","why":"","means":"","ask":""}]}

THE CANDIDATE'S WORDS AND STORIES:
${words.map((w) => `- ${w.word}: ${w.why}`).join("\n")}

JOB ADVERT:
"""${String(advertText || "").slice(0, 8000)}"""`,
    maxTokens: 1500,
  }).catch(() => ({}));
  const by = new Map((out.words || []).map((w) => [String((w && w.word) || "").trim().toLowerCase(), w]));
  return words.map((w) => mergeWord(w, by.get(w.word.toLowerCase())));
}
const nodash = (x) => String(x == null ? "" : x).replace(/\s*[\u2014\u2013]\s*/g, ", ").replace(/\s+/g, " ").trim();
// Their own words stand wherever the rewrite is missing or incomplete.
function mergeWord(raw, w) {
  if (!w) return raw;
  const claim = nodash(w.claim).replace(/[.]$/, ""), why = nodash(w.why), means = nodash(w.means).replace(/^for you:?\s*/i, ""), ask = nodash(w.ask).slice(0, 200);
  if (ask || !claim || !why) return { ...raw, ...(ask ? { ask } : {}) };
  return { word: raw.word, claim: claim.slice(0, 90), why: why.slice(0, 320), ...(means ? { means: (means.charAt(0).toLowerCase() + means.slice(1)).replace(/^i('|\b)/, "I$1").slice(0, 180) } : {}), raw: raw.why };
}
// Anything the honesty check couldn't trace goes back to what they wrote.
function settleWords(words, flags) {
  const low = (x) => String(x || "").toLowerCase(), bad = (flags || []).map((f) => low(f.value || f.text)).filter((x) => x.length > 1);
  return (words || []).map((w) => (w.raw && bad.some((b) => low(`${w.claim} ${w.why} ${w.means || ""}`).includes(b)) ? { word: w.word, why: w.raw } : w));
}

// ---------- values ----------
// What the company stands for, and a real time this person did it. Their own
// story wins. If they didn't give one, we look through what they've told us.
// No example, no value on the CV: it's shown to them in the app instead.
async function writeValues({ list, cv, cvText, answers, advertText }) {
  if (!(list || []).length) return [];
  const out = await askJSON({
    system: CORE_RULES + "\n\nYou are the values pass. For each value, you give the one real time this person lived it." + WRITER_RULES,
    prompt: `For each VALUE, write "proof": one or two short sentences, first person, up to 30 words: what happened, and what they did. A thing they DID, never a claim about what they're like.
- If they've told us a story for it, use that story and nothing else.
- If they haven't, look through their history and answers for something that truly shows it. It must plainly be an example of THAT value to a stranger. If nothing is, return "".
- Don't name the value in the sentence, and don't use the same event twice.

Return JSON: {"values":[{"n":0,"proof":""}]}

VALUES:
${list.map((v, i) => `[${i}] ${v.value}${v.why ? `\n    Their story: ${v.why}` : "\n    (no story given)"}`).join("\n")}

THEIR FINISHED HISTORY:
${historyText(cv)}

THEIR CV:
"""${String(cvText || "").slice(0, 12000)}"""

THEIR ANSWERS:
"""${answerBlock(answers).slice(0, 24000) || "(none)"}"""

JOB ADVERT (for what matters to them, never as a source of facts):
"""${String(advertText || "").slice(0, 5000)}"""`,
    maxTokens: 1500,
  }).catch(() => ({}));
  const by = new Map(((out && out.values) || []).map((x) => [Number(x && x.n), nodash(x && x.proof)]));
  return list.map((v, i) => { const p = (by.get(i) || "").slice(0, 260), raw = v.drafted ? "" : v.why || ""; return { value: v.value, theirs: !!v.theirs, family: v.family || "", proof: p.length > 11 ? p : v.why || "", ...(raw ? { raw } : {}) }; }).filter((v) => v.proof).slice(0, 6);
}
// Anything the honesty check couldn't trace goes back to what they wrote, or comes off.
function settleValues(list, flags) {
  const low = (x) => String(x || "").toLowerCase(), bad = (flags || []).map((f) => low(f.value || f.text)).filter((x) => x.length > 1);
  return (list || []).map((v) => (v.proof !== v.raw && bad.some((b) => low(v.proof).includes(b)) ? { ...v, proof: v.raw || "" } : v)).filter((v) => v.proof);
}

// ---------- fill it ----------
// Checks the CV against our standards (lib/standards.js) and, where it's thin,
// goes back to the old CV and their answers for what got left behind. Adds only,
// never rewrites, and everything added goes through the honesty check like the
// rest. What still falls short is put to the person at step 3.
async function topUp({ cv, st, answers }) {
  const r = standards.check(cv, { cvText: st.cvText, report: { rows: cv.matchReport || [] } });
  const todo = r.items.filter((x) => !x.ok && ["answers", "jobs", "lost", "skills", "enough"].includes(x.id));
  if (!todo.length) return 0;
  const jobs = (cv.experience || []).map((x, i) => `[${i}] ${x.title} | ${x.company} | ${x.dates}\n${[...x.responsibilities, ...x.achievements].map((b) => "- " + b).join("\n") || "- (nothing yet)"}`).join("\n\n");
  const out = await askJSON({
    system: CORE_RULES + "\n\nYou are the fill-it pass. This CV is too thin in places. You find real, specific things in the candidate's old CV and answers that would help sell them for this job and aren't on the new CV yet." + WRITER_RULES,
    prompt: `WHERE IT'S THIN:
${todo.map((x) => `- ${x.title}. ${x.text}${x.fix.length ? "\n" + x.fix.map((f) => `  - ${f.label}${f.text ? `: "${f.text}"` : ""}`).join("\n") : ""}`).join("\n")}

Return ONLY additions, each one something in the OLD CV or ANSWERS that isn't on the new CV:
- "jobs": [{"job":0,"text":"one new line for that job: what they did there and what came of it","result":true}] (the number in square brackets. "result" is true if it says what changed). Keep a fact with the job it belongs to.
- "skills": [{"skill":"","proof":"15 to 35 words: what they did, where, and what came of it"}] only if there are fewer than 6, and only for something this job asks for.
- "answers": [{"requirement":"the advert's words, short","status":"strong"|"partial","proof":"one or two sentences: where, and what came of it. Never say what they haven't done unless their answers say it"}] for asks that have no answer yet.
- Never stretch: a saving is a saving, not a marketing result. A figure stays with the thing it measured.
- If the old CV and answers really don't hold anything for a thin part, return nothing for it. We'll ask the candidate.

Return JSON: {"jobs":[],"skills":[],"answers":[]}

THE NEW CV SO FAR:
${jobs}
Skills:
${(cv.skills || []).map((x) => `- ${x.skill}: ${x.proof}`).join("\n")}
Answers to the advert:
${(cv.skillsMatch || []).map((m) => `- ${m.requirement}: ${m.proof}`).join("\n")}

OLD CV:
"""${String(st.cvText || "").slice(0, 24000)}"""

ANSWERS:
"""${answerBlock(answers).slice(0, 12000) || "(none)"}"""

JOB ADVERT:
"""${String(st.advertText || "").slice(0, 10000)}"""`,
    maxTokens: 4000,
  }).catch(() => ({}));
  return addIn(cv, out, { cvText: st.cvText, answers });
}
function addIn(cv, out, { cvText = "", answers = [] } = {}) {
  const flat = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9£%]+/g, " ").trim(), have = new Set(flat("").split("|"));
  (cv.experience || []).forEach((x) => [...x.responsibilities, ...x.achievements].forEach((b) => have.add(flat(b))));
  let n = 0;
  for (const j of (out && out.jobs) || []) {
    const job = (cv.experience || [])[Number(j && j.job)], text = nodash(j && j.text), k = j && j.result ? "achievements" : "responsibilities";
    if (!job || text.length < 12 || have.has(flat(text)) || job.responsibilities.length + job.achievements.length >= (job.level === "short" ? 4 : 8)) continue;
    have.add(flat(text)); job[k].push(text); n++;
    job.sources = job.sources || { responsibilities: [], achievements: [] }; (job.sources[k] = job.sources[k] || []).push(attribute(text, cvText, answers, "cv"));
  }
  for (const s of (out && out.skills) || []) {
    const skill = nodash(s && s.skill), proof = nodash(s && s.proof);
    if (!skill || !proof || (cv.skills || []).length >= 6 || cv.skills.some((x) => flat(x.skill) === flat(skill))) continue;
    cv.skills.push({ skill, proof }); (cv.skillSources = cv.skillSources || []).push(attribute(proof, cvText, answers, "cv")); n++;
  }
  const rows = tidyMatch(((out && out.answers) || []).map((m) => ({ ...m, requirement: nodash(m && m.requirement), proof: nodash(m && m.proof), plan: "" }))).filter((m) => m.status !== "gap" && m.proof && !(cv.skillsMatch || []).some((x) => flat(x.requirement) === flat(m.requirement)));
  rows.slice(0, 14 - (cv.skillsMatch || []).length).forEach((m) => { cv.skillsMatch.push(m); n++; });
  return n;
}

// ---------- 4. hiring manager's read ----------
// Reads the finished CV as the hiring manager would. It may only rewrite the
// statement using facts already in the CV, and drop lines that repeat a fact
// made elsewhere. Anything it changes is honesty-checked afterwards.
async function hiringManagerRead({ cv, advertText, gaps }) {
  const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const lines = [];
  (cv.experience || []).forEach((r) => [...r.responsibilities, ...r.achievements].forEach((b) => lines.push(`[${r.roleId}] ${b}`)));
  return askJSON({
    system: `You are the hiring manager for the job advert below, reading a candidate's CV carefully. You are fair, specific and honest. You never add facts. Today is ${today}.`,
    prompt: `Read this CV as the hiring manager for this job. Return JSON:
{
  "verdict": "2 sentences: how this CV lands for this job, and the one thing that would most strengthen it",
  "issues": ["specific problems: the same fact or figure repeated, anything that doesn't make sense, a claim with no example behind it, the job's core requirement not obvious on page one. The employers, job titles and dates have been checked by the candidate against their own CV, so never question those"],
  "statementIssues": ["problems with the opening paragraph only. It is MEANT to open with the person, not their experience, so never object to that. Say if it contradicts the history, is generic, could be about anyone, or never says why they suit this job. [] if it's fine"],
  "unclear": [{"line": "exact text of any line a stranger couldn't follow or wouldn't care about: an internal name, an abbreviation nobody outside would know, or a line that says nothing", "ask": "the one short question that would fix it"}],
  "dropLines": ["exact text of any history line that repeats a fact already made in another line (keep the one in the role it belongs to)"],
  "dropSkills": ["exact skill name of any key skill whose proof repeats another skill's proof"]
}

CORE REQUIREMENTS: ${coreOf(gaps).join("; ") || "(see advert)"}

JOB ADVERT:
"""${String(advertText || "").slice(0, 12000)}"""

CV:
Headline: ${cv.header && cv.header.targetRole}
Statement: ${cv.personalStatement}
Skills:
${(cv.skills || []).map((s) => `- ${s.skill}: ${s.proof}`).join("\n")}
History:
${historyText(cv)}`,
    maxTokens: 4000,
  }).catch(() => ({}));
}

function applyRead(cv, read) {
  if (!read) return cv;
  const drop = new Set((read.dropLines || []).map((t) => String(t).replace(/^\[[^\]]*\]\s*/, "").trim().toLowerCase()));
  (cv.experience || []).forEach((r) => {
    const next = {};
    let left = 0;
    for (const k of ["responsibilities", "achievements"]) {
      next[k] = { keep: [], src: [] };
      (r[k] || []).forEach((b, i) => { if (!drop.has(String(b).trim().toLowerCase())) { next[k].keep.push(b); next[k].src.push((r.sources && r.sources[k] || [])[i]); } });
      left += next[k].keep.length;
    }
    // Never empty a role on the reader's say-so.
    if (!left && ((r.responsibilities || []).length + (r.achievements || []).length)) return;
    r.sources = r.sources || {};
    for (const k of ["responsibilities", "achievements"]) { r[k] = next[k].keep; r.sources[k] = next[k].src; }
  });
  const dropSkills = new Set((read.dropSkills || []).map((t) => String(t).trim().toLowerCase()));
  if (dropSkills.size && (cv.skills || []).length > 4) cv.skills = cv.skills.filter((s) => !dropSkills.has(String(s.skill).trim().toLowerCase()));

  cv.read = { verdict: nodash(read.verdict), issues: (read.issues || []).map(nodash).filter(Boolean).slice(0, 8),
    unclear: (read.unclear || []).filter((u) => u && u.line).map((u) => ({ line: String(u.line).replace(/^\[[^\]]*\]\s*/, "").trim(), ask: nodash(u.ask) })).slice(0, 5) };
  return cv;
}

// The three layers of the sandwich, as one paragraph. Anything they gave us
// nothing for is simply left out.
function sandwich(s) {
  const parts = ["connect", "fit", "values", "intent"].map((k) => String((s && s[k]) || "").trim()).filter(Boolean)
    .map((t) => (/[.!?]$/.test(t) ? t : t + "."));
  return parts.length ? parts.join(" ") : String((s && s.personalStatement) || "").trim();
}

// Skills-match rows: an honest gap needs something from the person (the
// closest thing they've done, or a plan) or it doesn't go on.
function tidyMatch(rows) {
  const one = (t) => String(t == null ? "" : t).replace(/\s+/g, " ").trim();
  return (rows || []).filter(Boolean).map((m) => {
    const r = { requirement: one(m.requirement), proof: one(m.proof), status: matchRow.status(m) };
    if (one(m.plan) && r.status !== "strong") r.plan = one(m.plan);
    return r;
  }).filter((r) => r.requirement && (r.proof || r.plan)).slice(0, 14);
}

// ---------- the whole thing ----------
async function write(st) {
  if (!hasKey()) return EMPTY_CV();
  const rec = st.record;
  const answers = [...(st.answers || []), ...testimonials.asAnswers(st.others), ...values.asAnswers((st.others || {}).values), ...(st.library ? [{ question: "From my career file: my earlier CVs and answers", answer: String(st.library).slice(0, 18000), library: true }] : [])];
  const styleLine = STYLE_GUIDE[st.writingStyle] || STYLE_GUIDE.professional;
  const sampleBlock = (st.styleSample || "").trim()
    ? `\n\nVOICE SAMPLE - the candidate's own writing. Mirror its tone, rhythm and vocabulary (NOT its content):\n"""${String(st.styleSample).slice(0, 2500)}"""`
    : "";

  // How long each part takes, for the server log: times only, nothing about them.
  let t0 = Date.now(); const lap = (what) => { console.log(`[cvWriter] ${what}: ${Math.round((Date.now() - t0) / 1000)}s`); t0 = Date.now(); };
  const written = await completeHistory({ rec, advertText: st.advertText, gaps: st.gaps, answers, styleLine, sampleBlock });
  const cv = EMPTY_CV();
  cv.experience = assembleHistory(rec, written, answers, st.cvText);
  fillBlankRoles(cv, rec); // so the skills and opening paragraph have a history to work from
  cv.education = (written.education || []).map((e) => ({ qualification: String(e.qualification || "").trim(), institution: String(e.institution || "").trim(), dates: String(e.dates || "").trim(), grade: String(e.grade || "").trim() })).filter((e) => e.qualification || e.institution);
  if (!cv.education.length) cv.education = (rec.education || []).map((e) => ({ qualification: e.text, institution: "", dates: e.dates || "", grade: "" }));
  const ints = (written.interests || []).map((x) => (typeof x === "string" ? { text: x, from: "cv" } : x)).filter((x) => x && String(x.text || "").trim()).slice(0, 6);
  cv.interests = ints.map((x) => String(x.text).trim());
  cv.interestSources = ints.map((x) => attribute(x.text, st.cvText, answers, x.from));

  lap("jobs");
  const [skills, statement, words, lived] = await Promise.all([
    writeSkills({ cv, advertText: st.advertText, gaps: st.gaps, answers, styleLine }),
    writeStatement({ cv, rec, cvText: st.cvText, advertText: st.advertText, gaps: st.gaps, answers, styleLine, sampleBlock }),
    explainWords({ words: (st.others && st.others.words) || [], advertText: st.advertText }),
    writeValues({ list: (st.others && st.others.values) || [], cv, cvText: st.cvText, answers, advertText: st.advertText }),
  ]);
  cv.words = words;
  cv.values = lived;
  cv.skills = (skills.skills || []).filter((s) => s && s.skill).map((s) => ({ skill: String(s.skill).trim(), proof: String(s.proof || "").trim() }));
  cv.skillSources = (skills.skills || []).filter((s) => s && s.skill).map((s) => attribute(s.proof, st.cvText, answers, s.from));
  cv.skillsMatch = tidyMatch(skills.skillsMatch);
  cv.matchReport = skills.matchReport || [];
  cv.personalStatement = sandwich(statement);
  const h = statement.header || {};
  cv.header = { ...cv.header, name: h.name || rec.name || "", contacts: h.contacts || {} };
  // The line under the name: the person's real current title, unless they've
  // chosen something else. Never the advert's job title by default.
  cv.header.targetRole = st.headline || rec.currentTitle || "";
  cv.headlineSource = st.headline && st.headline !== rec.currentTitle ? "you" : "cv";

  lap("skills, opening and values");
  const read = await hiringManagerRead({ cv, advertText: st.advertText, gaps: st.gaps });
  applyRead(cv, read);
  // If the hiring manager had a problem with the opening paragraph, the
  // statement pass writes it again with that feedback (it never rewrites it
  // itself, so the facts stay tied to the checked timeline).
  const sIssues = ((read && read.statementIssues) || []).map(String).filter(Boolean);
  if (sIssues.length) {
    const again = await writeStatement({ cv, rec, cvText: st.cvText, advertText: st.advertText, gaps: st.gaps, answers, styleLine, sampleBlock, feedback: sIssues.map((x) => "- " + x).join("\n") }).catch(() => null);
    if (again && sandwich(again).length > 40) { cv.statementFirst = cv.personalStatement; cv.personalStatement = sandwich(again); }
    cv.read.issues = [...sIssues, ...(cv.read.issues || [])].slice(0, 8);
  }
  lap("hiring manager's read");
  cv.missing = [];
  await topUp({ cv, st, answers }); // last, so nothing trims what it adds
  lap("filling thin parts");
  require("./saidSo").tidy(cv, { answers: [...(st.answers || []), ...answers.filter((a) => !a.library)], cvText: `${st.cvText || ""}\n${st.library || ""}` });
  return cv;
}

module.exports = { batches, mergeHistory, write, topUp, addIn, explainWords, mergeWord, settleWords, writeValues, settleValues, assembleHistory, applyRead, sourceOf, attribute, writeHistory, completeHistory, fillBlankRoles, ownLines, sandwich, tidyMatch };
