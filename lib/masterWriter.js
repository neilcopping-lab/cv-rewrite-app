// "Write it up for me" on the master CV builder.
//
// People answer questions, type or speak about a job in their own words, and
// pick a writing style. This turns those words into CV wording in that style.
// The rules are strict: it may only use what the person told us. No new
// employers, numbers, qualifications or claims. Personal details are taken out
// before anything reaches the AI (lib/anthropic.js uses the identity shield).

const ai = require("./anthropic");
const journeys = require("./journeys");
const cliches = require("./cliches");
const house = require("./house");
const story = require("./story");
const sourceOfTruth = require("./sourceOfTruth");

const STYLES = {
  professional: "PROFESSIONAL & POLISHED: clear, credible and recruiter-friendly. Confident but not flashy.",
  warm: "WARM & PERSONABLE: friendly and human, a natural first-person voice, genuine without being casual.",
  concise: "CONCISE & PUNCHY: short, high-impact sentences, minimal filler, every word earning its place.",
  senior: "CONFIDENT & SENIOR: authoritative and strategic, leadership-focused, the register of an experienced professional.",
};
const styleKey = (s) => (STYLES[s] ? s : "professional");

const RULES = `HONESTY RULES (non-negotiable):
- Use ONLY facts the person gave you. Never add an employer, job title, qualification, number, percentage, award, tool, skill or result they did not state.
- If they gave no numbers, use no numbers. Keep any number exactly as they wrote it.
- You may tidy grammar, order and wording, and turn chatty speech (this may be a voice transcript) into clear CV language.
- UK English spelling. Never use an em dash or en dash; use a comma, a full stop or "and".
- Plain words. Write the way a real, plain-spoken person talks.
${house.STRANGER}
${cliches.promptBlock()}
PERSONAL DETAILS (non-negotiable): leave out their age or date of birth, health, disability or conditions such as dyslexia, religion or beliefs (including where they volunteer if it names a church, mosque, temple or other faith group), nationality or where they were born or grew up, marital status, and their children or family, EVEN IF THEY MENTION THEM. Employers don't need these, and they can lead to unfair treatment. Leave them out completely: don't hint at them either. The person can add anything like that themselves if they choose.`;

const sample = (s) => (String(s || "").trim()
  ? `\n\nVOICE SAMPLE: the person's own writing. Mirror its tone, rhythm and vocabulary (NOT its content):\n"""${String(s).slice(0, 2000)}"""`
  : "");

// ---- tidy-ups that run on every answer -------------------------------------------
// A spaced hyphen used as a dash counts as a dash too ("2014 - 2018" becomes "2014 to 2018").
const noDashes = (t) => String(t || "").replace(/(\d)\s*[—–]\s*(?=\d)/g, "$1 to ").replace(/(\d)\s+-\s+(?=\d)/g, "$1 to ").replace(/\s*[—–]\s*/g, ", ").replace(/\s+-\s+/g, ", ").replace(/,\s*,/g, ",").trim();
const tidy = (t) => articles(cliches.scrub(noDashes(t)));

// Personal details an employer doesn't need (see PERSONAL DETAILS above). If
// one slips into a write-up we ask once more, then drop that sentence.
const PERSONAL = [
  /\b\d{2}[- ]year[- ]old\b/i, /\b(i'?m|i am|aged?)\s+\d{2}\b(?!\s*(percent|%|staff|people|covers|years? (of|in|at|as)))/i,
  /\bdyslexi|\bdyspraxi|\bautis|\badhd\b|\bdisab|\bneurodiver|\bwheelchair/i,
  /\bchurch|\bmosque|\bsynagogue|\btemple\b|\bgurdwara|\bmuslim|\bchristian|\bhindu|\bsikh|\bjewish|\bmy faith\b|\breligio/i,
  /\bborn in\b|\bgrew up in\b|\bmoved (here|to the uk|to england|to britain) from\b|\bmy (home )?country\b/i,
  /\b(my|our) (husband|wife|partner)\b|\bmarried\b|\bdivorced\b/i,
];
const FAMILY = /\b(my|our) (\w+ )?(children|kids|little ones|son|daughter|baby|family)\b|\bchildcare\b|\bschool run/i;
function personal(text, journey) {
  const t = String(text || "");
  const hits = PERSONAL.filter((re) => re.test(t)).map((re) => (t.match(re) || [""])[0]);
  // Back to work: a break named in their own words ("raising my family") is fine.
  if (journey !== "back" && FAMILY.test(t)) hits.push(t.match(FAMILY)[0]);
  return hits;
}
function dropPersonal(text, journey) {
  return String(text || "").split(/(?<=[.!?])\s+/).filter((sen) => !personal(sen, journey).length).join(" ").trim();
}
// "a 18-strong team" reads wrong: numbers said with a vowel sound take "an".
const articles = (t) => String(t || "").replace(/\b([Aa]) (8\d*|11|18)(?=[\s-])/g, (m, a) => (a === "A" ? "An " : "an ") + m.slice(2));

// Any number in the output must already be in what they told us.
function invented(out, source) {
  const nums = (t) => (String(t).match(/\d[\d,.]*/g) || []).map((n) => n.replace(/[.,]$/, "").replace(/,/g, ""));
  const have = new Set(nums(source));
  return nums(out).filter((n) => !have.has(n));
}

// ---- the personal statement ---------------------------------------------------------
// The questions differ by journey (lib/journeys.js). Private answers, such as
// the hours someone needs, are never sent.
async function statement({ answers, current, targetRole, style, styleSample, journey }) {
  const labels = journeys.labelsFor(journey);
  const given = Object.keys(labels)
    .filter((k) => answers && String(answers[k] || "").trim())
    .map((k) => `${labels[k]}: ${String(answers[k]).trim().slice(0, 1200)}`);
  if (!given.length && !String(current || "").trim()) {
    const e = new Error("Answer at least one of the questions first, by typing or recording.");
    e.status = 400; throw e;
  }
  const source = [given.join("\n"), current ? `Their current draft: ${current}` : "", targetRole ? `The kind of job they want: ${targetRole}` : ""].filter(Boolean).join("\n");
  const system = `You write the opening of a CV, the master CV writer's statement pass.
Write in the FIRST PERSON, as the person themselves, the way they'd say it out loud. Three to five short sentences, 50 to 110 words.
Be a person, not a press release: specific, warm and memorable. If they shared something real about their life outside work, keep it: it makes them memorable.
${house.OPENING}
${journeys.isJourney(journey) ? journeys.JOURNEYS[journey].statementBrief : "Many people using this are writing their first CV and may have no work history. School, college, caring, sport, volunteering and hobbies all count. Never apologise for a lack of experience."}
WRITING STYLE: ${STYLES[styleKey(style)]}${sample(styleSample)}
${RULES}
Reply with JSON only: {"statement": "..."}`;
  const prompt = `WHAT THEY TOLD US:\n${source}`;
  let out = await ai.askJSON({ system, prompt, maxTokens: 800, model: ai.FAST_MODEL });
  let text = tidy(out && out.statement);
  let bad = invented(text, source);
  let hits = cliches.detect(text);
  let pers = personal(text, journey);
  if (text && (bad.length || hits.length || pers.length)) {
    const why = [bad.length && `it used numbers they never gave (${bad.join(", ")})`, hits.length && `it used banned phrases (${hits.join(", ")})`, pers.length && `it included personal details an employer doesn't need (${pers.join(", ")})`].filter(Boolean).join(" and ");
    out = await ai.askJSON({ system, prompt: `${prompt}\n\nYOUR LAST TRY broke the rules: ${why}. Write it again without them.`, maxTokens: 800, model: ai.FAST_MODEL });
    text = tidy(out && out.statement);
    bad = invented(text, source); hits = cliches.detect(text);
    if (personal(text, journey).length) text = dropPersonal(text, journey);
  }
  if (!text || bad.length) { const e = new Error("We couldn't write that up just now. Please try again, or build it from your answers instead."); e.status = 502; throw e; }
  return { statement: text, warnings: hits };
}

// ---- one job or experience ---------------------------------------------------------
async function job({ job: j, style, styleSample }) {
  const r = j || {};
  const about = String(r.about || "").trim().slice(0, 3000);
  const did = (Array.isArray(r.responsibilities) ? r.responsibilities : String(r.responsibilities || "").split("\n")).map((x) => String(x).trim()).filter(Boolean);
  const won = (Array.isArray(r.achievements) ? r.achievements : String(r.achievements || "").split("\n")).map((x) => String(x).trim()).filter(Boolean);
  if (!about && !did.length && !won.length) {
    const e = new Error("Tell us a bit about it first, by typing or recording, then press the button again.");
    e.status = 400; throw e;
  }
  const source = [
    r.title ? `Role: ${r.title}` : "", r.company ? `Where: ${r.company}` : "", r.dates ? `When: ${r.dates}` : "",
    about ? `In their own words: ${about}` : "",
    did.length ? `What they did:\n- ${did.join("\n- ")}` : "",
    won.length ? `What they achieved:\n- ${won.join("\n- ")}` : "",
  ].filter(Boolean).join("\n");
  const system = `You turn what someone tells you about a job, placement, volunteering role or project into CV bullet points, the master CV writer's job pass.
"responsibilities": what they did, three to six lines. Start each with a doing word (served, cooked, organised, looked after). No "I".
"achievements": results, praise, trust or anything that got better because of them, nought to three lines. Only include one if they actually told you about it. Never make one up.
The best lines say what they did AND what changed because of it, so put the two together wherever they told you both.
Each line under 24 words. No full stop at the end of a line.
WRITING STYLE: ${STYLES[styleKey(style)]}${sample(styleSample)}
${RULES}
Reply with JSON only: {"responsibilities": ["..."], "achievements": ["..."]}`;
  const prompt = `WHAT THEY TOLD US:\n${source}`;
  const clean = (o) => ({
    responsibilities: (Array.isArray(o && o.responsibilities) ? o.responsibilities : []).map(tidy).map((x) => x.replace(/[.;]$/, "")).filter(Boolean).slice(0, 8),
    achievements: (Array.isArray(o && o.achievements) ? o.achievements : []).map(tidy).map((x) => x.replace(/[.;]$/, "")).filter(Boolean).slice(0, 4),
  });
  let res = clean(await ai.askJSON({ system, prompt, maxTokens: 900, model: ai.FAST_MODEL }));
  const all = (x) => [...x.responsibilities, ...x.achievements].join("\n");
  let bad = invented(all(res), source);
  if (bad.length || cliches.detect(all(res)).length) {
    res = clean(await ai.askJSON({ system, prompt: `${prompt}\n\nYOUR LAST TRY broke the rules${bad.length ? ` (numbers they never gave: ${bad.join(", ")})` : " (banned phrases)"}. Write it again.`, maxTokens: 900, model: ai.FAST_MODEL }));
    bad = invented(all(res), source);
  }
  if (!res.responsibilities.length || bad.length) { const e = new Error("We couldn't write that up just now. Please try again in a moment."); e.status = 502; throw e; }
  // Personal details never become CV bullet points.
  for (const k of ["responsibilities", "achievements"]) if (Array.isArray(res[k])) res[k] = res[k].filter((b) => !personal(b, "").length);
  return { ...res, warnings: cliches.detect(all(res)) };
}

// ---- a "prove it" line for a strength they ticked ------------------------------------
async function proof({ strength, words: said, style, styleSample }) {
  const own = String(said || "").trim().slice(0, 1500);
  if (own.split(/\s+/).length < 4) { const e = new Error("Tell us a bit more first: when did you do that, and what happened?"); e.status = 400; throw e; }
  const source = `The strength: ${String(strength || "").slice(0, 120)}\nWhat they told us: ${own}`;
  const system = `You turn someone's example into ONE "prove it" line for a key skill on their CV, the master CV proof pass.
One line, under 22 words. Start with a doing word. No "I". No full stop at the end. Say what they did and, if they told you, what came of it.
WRITING STYLE: ${STYLES[styleKey(style)]}${sample(styleSample)}
${RULES}
Reply with JSON only: {"proof": "..."}`;
  const prompt = `WHAT THEY TOLD US:\n${source}`;
  let line = tidy((await ai.askJSON({ system, prompt, maxTokens: 400, model: ai.FAST_MODEL }) || {}).proof).replace(/[.;]$/, "");
  if (line && (invented(line, own).length || cliches.detect(line).length)) {
    line = tidy((await ai.askJSON({ system, prompt: `${prompt}\n\nYOUR LAST TRY broke the rules. Write it again using only what they said.`, maxTokens: 400, model: ai.FAST_MODEL }) || {}).proof).replace(/[.;]$/, "");
  }
  if (!line || invented(line, own).length) { const e = new Error("We couldn't write that up just now. You can type the line yourself."); e.status = 502; throw e; }
  if (personal(line, "").length) line = dropPersonal(line, "") || "";
  if (!line) { const e = new Error("We couldn't tidy that one. Try telling us a bit more about what you did and what happened."); e.status = 400; throw e; }
  return { proof: line.slice(0, 300) };
}

// ---- the words the Stand out designs are built from --------------------------------
// The same pass CV Rewrite uses (lib/story.js): headlines, tasks and plain
// sentences, each tied to a real line on this CV and honesty-checked against it.
async function design({ cv, source }) {
  const out = await story.write({ cv, advertText: cv.header && cv.header.targetRole ? `The kind of job they want: ${cv.header.targetRole}` : "" });
  if (!out) return null;
  const sot = await sourceOfTruth.build({ cvText: source, answers: [] });
  return story.check(out, sot);
}

// ---- one follow-up question, and what we heard ------------------------------------
// After someone answers a question (or tells us about a job), we play back the
// facts we picked up and ask ONE short question to draw out the detail a
// recruiter wants. It only ever asks. It never suggests an answer.
async function followUp({ question, answer, journey, context }) {
  const said = String(answer || "").trim().slice(0, 2000);
  if (said.split(/\s+/).length < 5) { const e = new Error("Say a bit more first, then we'll ask you a follow-up."); e.status = 400; throw e; }
  const who = journeys.isJourney(journey) ? journeys.JOURNEYS[journey].who : "";
  const system = `You help someone tell their story for their CV by listening and asking one good follow-up question, the master CV follow-up pass.
Who they are: ${who || "a job seeker"}
"heard": two to four short lines playing back the facts they told you, starting "You". Restate ONLY what they said. Never add a number, name, result or skill they didn't say.
"followUp": ONE short, friendly question (under 25 words) that draws out the detail a recruiter would want and that their answer is missing: what they actually did, how many or how much, how long, what changed because of them, who noticed, what they learned. Ask about ONE thing. Never suggest an answer or put words in their mouth. Never ask about health, family circumstances, age or the reason for a career break unless they raised it themselves, and even then never ask for more detail about it. If their answer already has plenty of detail, return an empty string.
Plain, warm UK English. Never use an em dash or en dash.
Reply with JSON only: {"heard": ["..."], "followUp": "..."}`;
  const prompt = `${context ? `${context}\n` : ""}THE QUESTION: ${String(question || "").slice(0, 300)}\nTHEIR ANSWER (may be a voice transcript): ${said}`;
  const out = (await ai.askJSON({ system, prompt, maxTokens: 600, model: ai.FAST_MODEL })) || {};
  const heard = (Array.isArray(out.heard) ? out.heard : []).map(noDashes).map((x) => x.trim()).filter((x) => x && x.length < 220 && !invented(x, said).length).slice(0, 4);
  let q = noDashes(out.followUp || "").trim();
  if (q && (!/\?$/.test(q) || q.length > 220 || invented(q, said).length)) q = "";
  return { heard, followUp: q };
}

// ---- "Your 90 seconds": talking notes for an intro video ---------------------------
// Built from their master CV, in the four parts from Field Guide N\u00b002. Notes to
// talk from, never a script: the guide is clear that reading gives it away.
function cvSource(cv) {
  const out = [];
  const h = cv.header || {};
  if (h.targetRole) out.push(`The job they want: ${h.targetRole}`);
  if (cv.personalStatement) out.push(`Their personal statement: ${cv.personalStatement}`);
  const labels = journeys.labelsFor(cv.journey);
  for (const k of Object.keys(labels)) if (cv.statementAnswers && cv.statementAnswers[k]) out.push(`${labels[k]}: ${cv.statementAnswers[k]}`);
  for (const r of cv.experience || []) {
    const head = r.kind === "break" ? `Career break${r.dates ? `, ${r.dates}` : ""}` : [r.title, r.company, r.dates].filter(Boolean).join(", ");
    const bits = [r.about && `In their words: ${r.about}`, (r.responsibilities || []).length && `Did: ${r.responsibilities.join("; ")}`, (r.achievements || []).length && `Results: ${r.achievements.join("; ")}`].filter(Boolean);
    if (head || bits.length) out.push(`ROLE: ${head}\n${bits.join("\n")}`);
  }
  const proofs = Object.entries(cv.behaviourProof || {});
  if (proofs.length) out.push("Their own examples: " + proofs.map(([, v]) => v).join("; "));
  for (const sk of cv.skills || []) if (sk.proof) out.push(`Skill: ${sk.skill}: ${sk.proof}`);
  if ((cv.education || []).length) out.push("Education: " + cv.education.slice(0, 3).map((e) => [e.qualification, e.dates].filter(Boolean).join(", ")).join("; "));
  if ((cv.interests || []).length) out.push("Interests: " + cv.interests.join("; "));
  return out.join("\n").slice(0, 9000);
}

async function videoPlan({ cv, company, role }) {
  const source = cvSource(cv);
  if (source.split(/\s+/).length < 25) { const e = new Error("Add a bit more to your CV first, especially your story and a job or two, then we can plan your pitch video."); e.status = 400; throw e; }
  const jobLine = [role ? `The role: ${role}` : "", company ? `The company: ${company}` : ""].filter(Boolean).join("\n");
  const system = `You plan a 90-second intro video for a job application, the master CV video plan pass. You write TALKING NOTES, not a script: short prompts the person glances at while rehearsing, then puts away.
Four parts, from The Com'mon People's guide:
"intro" (15 to 25 seconds): name, role and company once; one line on how they got here; when they're at their best; one real, specific thing from outside work.
"story1" and "story2" (20 to 30 seconds each): two DIFFERENT work stories showing different skills, each as four lines starting "Where:", "What was going on:", "What I did:", "What changed:". School, college, volunteering, caring, sport and Saturday jobs all count for people with little work history.
"close" (15 to 20 seconds): two or three things they'd bring, said as actions in their own plain words, then "CV attached, happy to chat any time".
RULES (non-negotiable):
- Use ONLY facts they gave you. Never add a number, result, employer, skill or detail they didn't give.
- Where a story is missing something, write the line as a prompt in brackets, such as "What changed: (what got better? a number if you have one)". Never fill the gap yourself.
- Each line under 14 words. Fragments are fine. First person.
- Start the intro with "Hi, I'm [NAME]" exactly, so we can put their name in.
- Never include a home address, date of birth, or the name of a school or college: say "at school" or "at college".
- No "passionate", no "team player", no "I look forward to hearing from you". UK English. Never use an em dash or en dash.
Reply with JSON only: {"intro": ["..."], "story1": ["Where: ...", "..."], "story2": ["..."], "close": ["..."]}`;
  const prompt = `${jobLine ? jobLine + "\n" : ""}WHAT THEY'VE TOLD US:\n${source}`;
  const out = (await ai.askJSON({ system, prompt, maxTokens: 1500, model: ai.FAST_MODEL })) || {};
  const all = source + "\n" + jobLine;
  const clean = (arr) => (Array.isArray(arr) ? arr : []).map(noDashes).map((x) => x.replace(/^[-*\u2022]\s*/, "").trim())
    .filter((x) => x && x.length < 200 && !invented(x, all).length && !cliches.detect(x).length && !personal(x, cv.journey).length).slice(0, 6);
  const plan = { intro: clean(out.intro), story1: clean(out.story1), story2: clean(out.story2), close: clean(out.close) };
  if (!plan.intro.length && !plan.story1.length) { const e = new Error("We couldn't plan that just now. Please try again in a moment."); e.status = 502; throw e; }
  return plan;
}


// "Jobs your CV could suit": a few job titles the CV already points to, each
// with the evidence from the CV. Built only from what's in the CV. It never
// guesses from age, family, health, background or anything else personal.
async function roles({ cv }) {
  const source = cvSource(cv);
  if (source.split(/\s+/).length < 25) { const e = new Error("Add a bit more to your CV first, especially your story and a job or two, then we can suggest jobs it could suit."); e.status = 400; throw e; }
  const system = `You suggest job roles a person's CV could suit, the master cv role suggestion pass. You are a fair, experienced UK careers adviser.
Suggest 5 job roles:
- 2 that fit what they do now or have just done,
- 2 sideways moves where the same skills carry over into a different kind of workplace or sector,
- 1 step up they could aim for next.
For each, give "why": one plain sentence pointing to the specific evidence in their CV, and "check": one short thing to check or build before applying (a licence, a course, a kind of experience), or "" if nothing.
RULES (non-negotiable):
- Use ONLY what is in the CV. Never invent experience, qualifications or skills.
- Base suggestions on skills, experience, qualifications and stated interests only. NEVER on age, sex, family, caring, health, disability, nationality, where they grew up, how they write, religion or any other personal characteristic, even if the CV mentions one. Never steer anyone towards or away from a role because of those.
- No age-coded or gendered words (no "energetic", "young", "mature", "seasoned", "digital native").
- Use real UK job titles people search for. UK English. Never use an em dash or en dash.
Reply with JSON only: {"roles": [{"role": "...", "kind": "now|sideways|step up", "why": "...", "check": "..."}]}`;
  const out = (await ai.askJSON({ system, prompt: `THE CV:\n${source}`, maxTokens: 1200, model: ai.FAST_MODEL })) || {};
  const list = (Array.isArray(out.roles) ? out.roles : []).map((r) => ({
    role: noDashes(String((r && r.role) || "")).slice(0, 80).trim(),
    kind: ["now", "sideways", "step up"].includes(r && r.kind) ? r.kind : "now",
    why: noDashes(String((r && r.why) || "")).slice(0, 300).trim(),
    check: noDashes(String((r && r.check) || "")).slice(0, 200).trim(),
  })).filter((r) => r.role && r.why && !cliches.detect(r.why).length && !personal(r.why, "").length).slice(0, 6);
  if (!list.length) { const e = new Error("We couldn't suggest jobs just now. Please try again in a moment."); e.status = 502; throw e; }
  return list;
}

// "Your video, styled": the words that go on screen in a Professional or a
// For your socials video. Built from their own 90 seconds notes and CV, so the
// text matches what they're saying. Plus the kinds of job each style suits,
// from the job they want and the work norms of that sector, nothing personal.
const VIDEO_TEXT_CAPS = { skill: 32, proof: 60, bring: 44, hook: 70, suit: 50 };
async function videoText({ cv, role }) {
  const vp = (cv && cv.videoPlan) || {};
  const notes = ["intro", "story1", "story2", "close"].map((k) => vp[k] ? `${k.toUpperCase()} NOTES:\n${vp[k]}` : "").filter(Boolean).join("\n");
  const source = cvSource(cv);
  if ((notes + " " + source).split(/\s+/).length < 25) { const e = new Error("Plan your pitch first, or add a bit more to your CV, then we can write the words for your video."); e.status = 400; throw e; }
  const system = `You write the on-screen text for a 90-second job application video, the master cv video text pass. The person talks to camera in four parts: an intro, story one, story two and a close. Short text appears on screen while they talk, so it must match what they're saying in that part.
Write:
"story1" and "story2": for each story, "skill": the skill that story shows, 1 to 4 words, a real skill an employer would search for (such as "Stock control", "Calm under pressure", "Customer service"); and "proof": the result or what they did, as a short fragment, 3 to 9 words, taken from that story.
"bring": 2 or 3 things they'd bring from the close, each 2 to 7 words, said as actions ("Turns up early, every shift").
"hook": one opening line for a social media version, 4 to 10 words, built from the job they want and one real thing from their notes, that makes a scroller stop. A plain question or statement, no hype.
"suits": which kinds of job each style of video fits best for THIS person, from the job they want and the jobs in their CV. "professional" (a polished, landscape video to send with an application) and "socials" (a punchy, portrait, TikTok style video to post or send to employers who recruit on social media). 2 or 3 short job types each, real UK job titles or sectors.
RULES (non-negotiable):
- Use ONLY facts in their notes and CV. Never add a number, result, employer, skill or detail they didn't give. If a story has no result yet, use what they did.
- Base "suits" on the job, the sector and how that sector hires. NEVER on age, sex, family, caring, health, disability, nationality, religion, how they write, or any other personal characteristic.
- No age-coded or gendered words. No "passionate", "team player", "rockstar", "superstar", "game changer". No emojis. No hashtags.
- Never include a home address, date of birth, or the name of a school or college.
- UK English. Never use an em dash or en dash.
Reply with JSON only: {"story1": {"skill": "...", "proof": "..."}, "story2": {"skill": "...", "proof": "..."}, "bring": ["..."], "hook": "...", "suits": {"professional": ["..."], "socials": ["..."]}}`;
  const jobLine = [role ? `The job they want: ${role}` : "", vp.company ? `The company: ${vp.company}` : ""].filter(Boolean).join("\n");
  const prompt = `${jobLine ? jobLine + "\n" : ""}THEIR 90 SECONDS NOTES:\n${notes || "(none yet)"}\n\nTHEIR CV:\n${source}`;
  const out = (await ai.askJSON({ system, prompt, maxTokens: 900, model: ai.FAST_MODEL })) || {};
  const all = notes + "\n" + source + "\n" + jobLine;
  const fit = (x, cap) => {
    const t = noDashes(String(x || "")).replace(/^[-*•]\s*/, "").replace(/[#\u{1F300}-\u{1FAFF}☀-➿]/gu, "").replace(/\s+/g, " ").trim();
    if (!t || t.length > cap || invented(t, all).length || cliches.detect(t).length || personal(t, cv.journey).length) return "";
    return articles(t);
  };
  const story = (s) => { s = s || {}; const skill = fit(s.skill, VIDEO_TEXT_CAPS.skill), proof = fit(s.proof, VIDEO_TEXT_CAPS.proof); return skill ? { skill, proof } : { skill: "", proof: "" }; };
  const list = (arr, cap, n) => (Array.isArray(arr) ? arr : []).map((x) => fit(x, cap)).filter(Boolean).slice(0, n);
  const suits = out.suits || {};
  const text = {
    story1: story(out.story1), story2: story(out.story2),
    bring: list(out.bring, VIDEO_TEXT_CAPS.bring, 3),
    hook: fit(out.hook, VIDEO_TEXT_CAPS.hook),
    suits: { professional: list(suits.professional, VIDEO_TEXT_CAPS.suit, 3), socials: list(suits.socials, VIDEO_TEXT_CAPS.suit, 3) },
  };
  if (!text.story1.skill && !text.story2.skill && !text.bring.length) { const e = new Error("We couldn't write that just now. Please try again in a moment."); e.status = 502; throw e; }
  return text;
}

// "Line it up with what I said": after recording, the words they actually said
// (in timed pieces) decide when each card comes on screen, and the card text is
// matched to what they said. Facts only from what they said, their notes or CV.
const screenFit = (x, cap, all, journey) => {
  const t = noDashes(String(x || "")).replace(/^[-*\u2022]\s*/, "").replace(/[#\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, "").replace(/\s+/g, " ").trim();
  if (!t || t.length > cap || invented(t, all).length || cliches.detect(t).length || personal(t, journey).length) return "";
  return articles(t);
};
async function videoTiming({ cv, segments, cards, short }) {
  const segs = (Array.isArray(segments) ? segments : []).slice(0, 200)
    .map((x) => ({ t: Math.max(0, Number(x && x.t) || 0), text: String((x && x.text) || "").slice(0, 300).trim() })).filter((x) => x.text);
  if (segs.length < 2 || segs.map((x) => x.text).join(" ").split(/\s+/).length < 8) { const e = new Error("We couldn't hear enough in that take to line it up. Try a take where you talk for longer."); e.status = 400; throw e; }
  const c = cards || {}, vp = (cv && cv.videoPlan) || {};
  const said = segs.map((x, i) => `[${i}] (${x.t.toFixed(1)}s) ${x.text}`).join("\n");
  const planned = [c.hook && `Opening line: ${c.hook}`, c.s1skill && `Story one card: ${c.s1skill}: ${c.s1proof || ""}`, !short && c.s2skill && `Story two card: ${c.s2skill}: ${c.s2proof || ""}`,
    (c.bring || []).length && `What they'd bring: ${(c.bring || []).join("; ")}`].filter(Boolean).join("\n");
  const system = `You line up on-screen words with a person's job application video, the master cv video timing pass. You get what they said, in numbered pieces with the second each piece starts, and the words they planned to show.
The video has parts in this order: "intro" (who they are), "story1" (their first work story)${short ? "" : ', "story2" (a second, different story)'}, "close" (what they would bring, and signing off).
Do this:
1. Find the piece number where each part starts. intro is usually 0. Each part starts after the one before.
2. Write the card for each story to match what they ACTUALLY said in it: "skill", 1 to 4 words, a real skill an employer would search for; "proof", 3 to 9 words, what they did or what changed, in their own words where you can. Keep the planned card if it still matches what they said.
3. "bring": 2 or 3 things they said they'd bring in the close, each 2 to 7 words said as actions, with the piece number where they say it.
4. "hook": one opening line, 4 to 10 words, from the job they want and something real they said, that makes a scroller stop. A plain question or statement, no hype.
RULES (non-negotiable):
- Use ONLY facts they said, or that are in their planned words. Never add a number, result, employer, skill or detail.
- Never put age, sex, family, caring, health, disability, nationality, religion or anything else personal on screen, even if they said it.
- No "passionate", "team player", "rockstar", "game changer". No emojis or hashtags. UK English. Never use an em dash or en dash.
Reply with JSON only: {"intro": 0, "story1": n${short ? "" : ', "story2": n'}, "close": n, "story1Card": {"skill": "...", "proof": "..."}${short ? "" : ', "story2Card": {"skill": "...", "proof": "..."}'}, "bring": [{"text": "...", "piece": n}], "hook": "..."}`;
  const role = String(c.role || vp.role || "").slice(0, 120);
  const prompt = `${role ? "The job they want: " + role + "\n" : ""}WHAT THEY PLANNED TO SHOW:\n${planned || "(nothing yet)"}\n\nWHAT THEY SAID:\n${said}`;
  const out = (await ai.askJSON({ system, prompt, maxTokens: 1200, model: ai.FAST_MODEL })) || {};
  const n = segs.length, idx = (v) => (Number.isInteger(v) && v >= 0 && v < n ? v : null);
  // Part starts, in order. If the AI's answer doesn't hold together, share the time out evenly.
  const order = short ? ["intro", "story1", "close"] : ["intro", "story1", "story2", "close"];
  let starts = order.map((k) => idx(out[k]));
  starts[0] = 0;
  const ok = starts.every((v, i) => v !== null && (i === 0 || v > starts[i - 1]));
  if (!ok) starts = order.map((k, i) => Math.min(n - 1, Math.round((i * n) / order.length)));
  const timing = {}; order.forEach((k, i) => { timing[k] = segs[starts[i]].t; });
  if (short) timing.story2 = null;
  const all = said + "\n" + planned + "\n" + cvSource(cv || {});
  const journey = (cv && cv.journey) || "";
  const card = (o, skill, proof) => { o = o || {}; const sk = screenFit(o.skill, 32, all, journey), pr = screenFit(o.proof, 60, all, journey); return sk ? { skill: sk, proof: pr } : { skill: skill || "", proof: proof || "" }; };
  const closeAt = starts[starts.length - 1];
  const bring = (Array.isArray(out.bring) ? out.bring : []).map((b) => ({ text: screenFit(b && b.text, 44, all, journey), piece: idx(b && b.piece) }))
    .filter((b) => b.text).slice(0, 3)
    .map((b, i, arr) => ({ text: b.text, t: segs[b.piece !== null && b.piece >= closeAt ? b.piece : Math.min(n - 1, closeAt + i)].t }));
  for (let i = 1; i < bring.length; i++) if (bring[i].t <= bring[i - 1].t) bring[i].t = bring[i - 1].t + 1.2;
  const words = {
    hook: screenFit(out.hook, 70, all, journey) || String(c.hook || ""),
    s1: card(out.story1Card, c.s1skill, c.s1proof),
    s2: short ? null : card(out.story2Card, c.s2skill, c.s2proof),
    bring: bring.length ? bring.map((b) => b.text) : (c.bring || []).slice(0, 3),
  };
  timing.bring = bring.length ? bring.map((b) => b.t) : [];
  return { timing, words };
}

module.exports = { design, statement, job, proof, followUp, videoPlan, videoText, videoTiming, roles, personal, dropPersonal, articles, cvSource, STYLES, invented, tidy };
