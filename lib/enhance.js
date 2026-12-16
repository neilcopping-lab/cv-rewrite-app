// "Make it better" options at step 3 of CV Rewrite (asked for by Neil, 30 Nov 2026).
//
// Once the CV is written, the person can ask for more in one area at a time,
// without rewriting the whole CV (which would undo their own line edits):
//
//   skills     Find more key skills from their CV, or from something they tell us
//   match      "I do have this": they tell us how they meet a requirement from
//              the skills match, and we add a row to the skills-match page
//   statement  "Doesn't sound like me": they tell us more, we rewrite the
//              opening paragraph with it
//   values     one of the company's values: they tell us a time they lived it,
//              and it goes on next to theirs
//   role       "Tell us more about this job": we turn what they say into new
//              lines for that job
//
// Every word that comes back goes through the same honesty check as the rest
// of the CV, against their CV, their answers AND what they've just told us.
// Anything we can't trace is left out and we say so. Nothing is invented.
const { askJSON } = require("./anthropic");
const { CORE_RULES } = require("./prompts");
const fabrication = require("./fabricationChecker");
const sourceOfTruth = require("./sourceOfTruth");
const matchReport = require("./matchReport");

const values = require("./values");
const drafts = require("./drafts");

const KINDS = ["skills", "match", "statement", "role", "values"];
const MAX_NOTE = 2000;

const RULES = `
HONESTY (hard):
- Use ONLY the candidate's CV, their earlier answers and WHAT THEY'VE JUST TOLD US. Never add a claim, number, scope, team size, sector or result that isn't there.
- Copy every number exactly as the source gives it.
- Never write [MISSING] or leave a gap in a sentence. If you can't say something fully and truthfully, leave it out.
- Plain verb-led lines or the first person, never "he" or "she".
- No em dashes or en dashes. UK spelling.
- THE STRANGER TEST: the reader has never met this person and never worked where they worked. Every line must make sense on its own and tell that reader something useful for this job. Say what a thing WAS, not its internal name: if the source only gives a name and never says what it was, leave the line out. Spell out an abbreviation unless everybody knows it (UK, HR, IT).
- Plain statements. No clever half-sentences, no riddles, and never make a point by saying what they'd rather not do.`;

const answerBlock = (answers) => (answers || [])
  .filter((a) => a && a.answer)
  .map((a, i) => `[A${i + 1}] Q: ${a.question || ""}\nA: ${a.answer}`)
  .join("\n\n");

const clean = (s, max = 400) => String(s == null ? "" : s).replace(/[—–]/g, ",").replace(/\s+/g, " ").trim().slice(0, max);
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function cleanNote(note) {
  return String(note == null ? "" : note).replace(/\s+/g, " ").trim().slice(0, MAX_NOTE);
}

// What they've just told us, as an answer, so the honesty check counts it.
function noteAnswer(kind, label, note) {
  if (!note) return null;
  const q = {
    skills: "Anything else I'm good at for this job",
    // Never put the requirement itself in the question: the honesty check
    // reads questions too, and the advert's words aren't the person's own.
    match: "How I meet a requirement from the job advert",
    statement: "More about me for my statement of intent",
    role: "More about one of my jobs",
    values: "A time I lived one of my values",
  }[kind];
  return { question: q, answer: note, fromEnhance: true };
}

function cvSummary(cv) {
  const roles = (cv.experience || []).map((r, i) => `[ROLE ${i}] ${r.title} | ${r.company} | ${r.dates}\n${[...(r.responsibilities || []), ...(r.achievements || [])].map((b) => "- " + b).join("\n")}`).join("\n\n");
  return `OPENING PARAGRAPH: ${cv.personalStatement || "(none)"}

KEY SKILLS:
${(cv.skills || []).map((s) => `- ${s.skill}: ${s.proof}`).join("\n") || "(none)"}

SKILLS-MATCH PAGE:
${(cv.skillsMatch || []).map((m) => `- ${m.requirement}: ${m.proof}`).join("\n") || "(none)"}

CAREER HISTORY:
${roles}`;
}

function promptFor(kind, { cv, st, note, target }) {
  const common = `JOB ADVERT:
"""${String(st.advertText || "").slice(0, 15000)}"""

THE CANDIDATE'S ORIGINAL CV:
"""${String(st.cvText || "").slice(0, 30000)}"""

THEIR EARLIER ANSWERS:
"""${answerBlock(st.answers).slice(0, 20000) || "(none)"}"""

THE CV AS IT STANDS NOW:
${cvSummary(cv)}

WHAT THEY'VE JUST TOLD US:
"""${note || "(nothing extra, use their CV and answers)"}"""`;

  if (kind === "skills") {
    return {
      system: CORE_RULES + "\n\nYou are the more-skills pass. The candidate wants more key skills on their CV. You find extra real skills for THIS job that aren't on the CV yet." + RULES,
      prompt: `Find up to 3 MORE key skills for this job that the candidate can genuinely prove from their CV, their answers or what they've just told us. Don't repeat or reword a skill that's already listed. If what they've just told us names a skill, lead with it. Phrase each skill in the advert's own terms where true. If there's nothing more that's real, return an empty list.

Return JSON: {"skills":[{"skill":"2 to 5 words","proof":"one or two sentences, up to 35 words, of real proof in the candidate's own voice"}]}

${common}`,
    };
  }
  if (kind === "match") {
    return {
      system: CORE_RULES + "\n\nYou are the skills-match pass. The candidate has told us how they meet a requirement from the job advert. You turn what they said into one honest line for the skills-match page." + RULES,
      prompt: `REQUIREMENT FROM THE ADVERT: "${target.requirement}"

Turn what they've just told us (and anything in their CV that backs it up) into ONE short proof line for this requirement. Then judge honestly how well it now meets the requirement: "strong" = clear evidence with an example or result, "partial" = some but thin or indirect, "gap" = they say they haven't done it, but tell us the closest thing they HAVE done or how they'd get up to speed. For "gap", "proof" is the closest real thing (or "") and "plan" is their plan in their own words (or ""). For "partial", "plan" is how they'd close it, only if they said so. Never write a plan for them. If what they told us has nothing to do with this requirement, return an empty proof and plan.

Return JSON: {"proof":"one or two short sentences, up to 35 words","plan":"","status":"strong"|"partial"|"gap","evidence":"max 20 words"}

${common}`,
    };
  }
  if (kind === "statement") {
    return {
      system: CORE_RULES + "\n\nYou are the opening-paragraph pass. The candidate says their opening paragraph doesn't feel quite right and has told us more about themselves." + RULES,
      prompt: `Rewrite the OPENING PARAGRAPH using what they've just told us, as a PITCH SANDWICH: Connect (something real and human about them, never a job title or years of experience first), Fit (one sentence on why they suit this job), Values (what they stand for and how it shows), Intent (what they'd set out to do in this job, starting "I want to", "I'd like to" or "I'd start by", and only if they've told us: never write a plan for them). The first sentence is set as a headline, so keep it under 20 words. If another person could say a sentence, cut it. 60 to 110 words. It should sound like them introducing themselves, not a summary of their career. Keep the facts from the current paragraph that are still right. Use their own words where you can.

Return JSON: {"personalStatement":""}

${common}`,
    };
  }
  if (kind === "values") {
    return {
      system: CORE_RULES + "\n\nYou are the one-value pass. The candidate has told us about a time they lived a value. You turn it into one honest line." + RULES,
      prompt: `VALUE: "${target.value}"

Turn what they've just told us into one or two short sentences, first person, up to 30 words: what happened, and what they did. A thing they DID, never a claim about what they're like. Don't name the value. If what they've told us isn't a real thing that happened, return "".

Return JSON: {"proof":""}

${common}`,
    };
  }
  // role
  return {
    system: CORE_RULES + "\n\nYou are the more-about-this-job pass. The candidate has told us more about one of their jobs. You turn it into new CV lines for that job." + RULES,
    prompt: `THE JOB: [ROLE ${target.index}] ${target.title} | ${target.company} | ${target.dates}

Turn what they've just told us into 1 to 3 NEW lines for this job only. Each line starts with a strong verb, and carries a number only if they gave one. Don't repeat anything already in this job's lines. Put results or achievements under "achievements", day-to-day work under "responsibilities". ${/\b(present|now|current|to date|today)\b/i.test(String(target.dates || "")) ? "This is their CURRENT job: day-to-day work in the present tense." : "This is a PAST job: everything in the past tense."}

Return JSON: {"responsibilities":[""],"achievements":[""]}

${common}`,
  };
}

// The new content on its own, shaped like a CV, for the honesty check.
function partial(fields) {
  return { header: {}, personalStatement: "", experience: [], skills: [], skillsMatch: [], interests: [], education: [], ...fields };
}

// Run one enhancement. Returns what changed, ready to merge into st.cv.
async function run(st, { kind, index, note }) {
  if (!KINDS.includes(kind)) throw new Error("We can't improve that part here.");
  const cv = st.cv;
  if (!cv) throw new Error("Write your CV first.");
  note = cleanNote(note);

  let target = null, label = "";
  if (kind === "role") {
    const r = (cv.experience || [])[+index];
    if (!r) throw new Error("We couldn't find that job.");
    if (!note) throw new Error("Tell us a bit more about this job first.");
    target = { index: +index, title: r.title, company: r.company, dates: r.dates };
    label = `${r.title} at ${r.company}`;
  } else if (kind === "match") {
    const row = ((st.matchReport && st.matchReport.rows) || [])[+index];
    if (!row) throw new Error("We couldn't find that requirement.");
    if (!note) throw new Error("Tell us how you meet this one first.");
    target = row; label = row.requirement;
  } else if (kind === "values") {
    const v = ((st.others || {}).values || []).filter((x) => x.theirs)[+index];
    if (!v) throw new Error("We couldn't find that value.");
    if (!note) throw new Error("Tell us about a time you did this first.");
    target = v; label = v.value;
  } else if (kind === "statement" && !note) {
    throw new Error("Tell us a bit more about yourself first.");
  }

  const extra = noteAnswer(kind, label, note);
  const answers = [...(st.answers || []), ...(extra ? [extra] : [])];
  const p = promptFor(kind, { cv, st: { ...st, answers: st.answers }, note, target });
  const out = await askJSON({ system: p.system, prompt: p.prompt, maxTokens: 3000 });

  // Shape the new content.
  let fresh;
  if (kind === "skills") {
    const have = new Set((cv.skills || []).map((s) => norm(s.skill)));
    const skills = (out.skills || [])
      .map((s) => ({ skill: clean(s && s.skill, 80), proof: clean(s && s.proof, 200) }))
      .filter((s) => s.skill && s.proof && !have.has(norm(s.skill)))
      .slice(0, 3);
    fresh = partial({ skills });
  } else if (kind === "match") {
    const proof = clean(out.proof, 300), plan = clean(out.plan, 240);
    const status = ["partial", "gap"].includes(out.status) ? out.status : "strong";
    const row = { requirement: target.requirement, proof, status, ...(plan && status !== "strong" ? { plan } : {}) };
    fresh = partial({ skillsMatch: proof || (status === "gap" && plan) ? [row] : [] });
  } else if (kind === "values") {
    const proof = clean(out.proof, 260);
    fresh = partial({ values: proof ? [{ value: target.value, proof }] : [] });
  } else if (kind === "statement") {
    fresh = partial({ personalStatement: clean(out.personalStatement, 1200) });
  } else {
    const have = new Set([...(cv.experience[target.index].responsibilities || []), ...(cv.experience[target.index].achievements || [])].map(norm));
    const pick = (a) => (Array.isArray(a) ? a : []).map((x) => clean(x, 300)).filter((x) => x && !have.has(norm(x))).slice(0, 3);
    fresh = partial({ experience: [{ company: target.company, title: target.title, dates: target.dates, responsibilities: pick(out.responsibilities), achievements: pick(out.achievements) }] });
  }

  // Honesty check: the new words against everything they've given us.
  // Drafts of ours they never changed don't count as proof. Their career file does.
  const sot = await sourceOfTruth.build({ cvText: st.cvText, answers: [...drafts.sourceAnswers(answers), ...values.asAnswers((st.others || {}).values, { proof: true }), ...(st.library ? [{ question: "My earlier CVs and answers", answer: st.library }] : [])] });
  const fab = await fabrication.check(fresh, sot);
  const ok = fab.cleanedCV;
  let leftOut = (ok.missing || []).length;
  if (kind === "values" && fab.flags.length) { ok.values = []; leftOut = 1; }
  // A skills-match row is one claim: if anything in it (the requirement it
  // says they meet, or the proof) can't be traced, the whole row stays off.
  // (The shared clean-up only looks at the proof line.)
  if (kind === "match" && fab.flags.length && (ok.skillsMatch || []).length) { ok.skillsMatch = []; leftOut = Math.max(leftOut, 1); }

  return { kind, target, note, extra, checked: ok, leftOut, status: out.status, evidence: clean(out.evidence, 220) };
}

// Put the checked content onto the CV. Returns how many things were added.
function apply(st, res) {
  const cv = st.cv;
  const c = res.checked;
  let added = 0;
  if (res.kind === "skills") {
    cv.skillSources = cv.skillSources || [];
    for (const s of c.skills || []) { cv.skills.push({ skill: s.skill, proof: s.proof }); cv.skillSources.push(res.note ? "you" : "cv"); added++; }
  } else if (res.kind === "match") {
    const m = (c.skillsMatch || [])[0];
    if (m) {
      cv.skillsMatch = cv.skillsMatch || [];
      const at = cv.skillsMatch.findIndex((x) => norm(x.requirement) === norm(m.requirement));
      if (at >= 0) cv.skillsMatch[at] = m; else cv.skillsMatch.push(m);
      added++;
      // Update the private match report: this requirement now has evidence.
      const mr = st.matchReport;
      const row = mr && mr.rows.find((r) => norm(r.requirement) === norm(res.target.requirement));
      if (row) {
        const was = row.status;
        row.status = ["strong", "gap"].includes(res.status) ? res.status : "partial";
        row.evidence = res.evidence || m.proof || m.plan;
        row.owned = row.status === "gap"; // an honest "not yet" that's on the CV
        row.byYou = true;
        if (was !== row.status) { row.missing = ""; row.nextStep = row.status === "gap" ? row.nextStep : ""; }
        matchReport.score(mr);
      }
    }
  } else if (res.kind === "values") {
    const v = (c.values || [])[0], flat = values.flat;
    if (v) {
      cv.values = (cv.values || []).filter((x) => flat(x.value) !== flat(v.value));
      cv.values.push({ value: res.target.value, theirs: true, family: res.target.family || "", proof: v.proof, raw: v.proof });
      const mine = ((st.others || {}).values || []).find((x) => flat(x.value) === flat(v.value)); if (mine) mine.why = res.note.slice(0, 400);
      added++;
    }
  } else if (res.kind === "statement") {
    if (c.personalStatement && c.personalStatement.length > 40) { cv.personalStatement = c.personalStatement; cv.statementBy = "you"; added++; }
  } else {
    const r = cv.experience[res.target.index];
    const nr = (c.experience || [])[0] || {};
    r.sources = r.sources || { responsibilities: [], achievements: [] };
    for (const k of ["responsibilities", "achievements"]) {
      r[k] = r[k] || []; r.sources[k] = r.sources[k] || [];
      for (const line of nr[k] || []) { r[k].push(line); r.sources[k].push("you"); added++; }
    }
  }
  // What they told us is now part of their story, for any later rewrite.
  if (res.extra && added) st.answers = [...(st.answers || []), res.extra];
  return added;
}

function message(kind, added, leftOut) {
  const out = leftOut ? ` We left out ${leftOut} thing${leftOut > 1 ? "s" : ""} we couldn't trace back to what you've told us, so nothing unconfirmed goes on your CV.` : "";
  if (!added) {
    return {
      skills: "We couldn't find any more key skills we could prove from what you've given us. Tell us about something you're good at and we'll try again.",
      match: "We couldn't turn that into a line we could stand behind. Try adding a real example: where it was, what you did and what happened.",
      statement: "We couldn't write a better opening from that. Try telling us a bit more: what you do, what you care about and why this job.",
      values: "We couldn't turn that into something we could stand behind. Try a real moment: what happened, and what you did.",
      role: "We couldn't turn that into new lines. Try a real example: what you did and what happened.",
    }[kind] + out;
  }
  return {
    skills: `Added ${added} more key skill${added > 1 ? "s" : ""}. Have a read and change anything that isn't quite right.`,
    match: "Added to the skills-match page of your CV, and your match report is updated.",
    values: "Added. Your CV now shows where you've lived that one.",
    statement: "Your statement of intent has been rewritten with what you told us. Have a read.",
    role: `Added ${added} new line${added > 1 ? "s" : ""} to this job. Have a read and change anything that isn't quite right.`,
  }[kind] + out;
}

module.exports = { run, apply, message, KINDS, noteAnswer, promptFor };
