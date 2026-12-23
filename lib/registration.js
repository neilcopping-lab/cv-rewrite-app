// The registration interview (Neil, 19 Dec 2026): "questions asked by AI to
// create a general registration", step one before a partner agency's recruiter
// does the full interview (privacy and safeguarding wording approved 19 Dec).
//
// How it works:
//   * Everyone gets the same core questions, in the same order. That's fairer
//     (and easier to bias test) than an AI making up different questions for
//     different people, and it still works with the AI setting on Off.
//   * With AI on, when an answer is thin, the AI asks ONE follow-up to draw out
//     the detail (masterWriter.followUp, the same one the CV Builder uses).
//   * At the end the AI drafts a profile from the story answers only. The
//     practical answers (where, hours, when, pay) are never sent to the AI:
//     they go into the profile exactly as typed.
//   * The draft is labelled as written by AI. The person edits it and ticks
//     that it's true before it counts. Nothing is shared with anyone.
//   * No scoring, ranking or judging of the person, ever.
const ai = require("./anthropic");
const { VIDEO_PARTS } = require("./journeys");
const cliches = require("./cliches");
const { personal, invented, articles } = require("./masterWriter");

const QUESTIONS = [
  { id: "about", kind: "story", q: "Tell us a bit about you. What do you do now, or what did you do last, and how did you get into it?", hint: "A few sentences is plenty. School, college, caring, volunteering and Saturday jobs all count." },
  { id: "best", kind: "story", q: "What are you best at? Give us one real example of you doing it.", hint: "Where were you, what was going on, and what did you do?" },
  { id: "proud", kind: "story", q: "Tell us about something you're proud of, at work, school, college or anywhere else. What happened, what did you do, and what changed?", hint: "A number helps if you have one, like customers served or money saved." },
  { id: "people", kind: "story", q: "What do the people you've worked with say about you?", hint: "Their words if you can remember them. A manager, a customer, a teacher or a teammate." },
  { id: "values", kind: "story", q: "What matters to you in a place to work?", hint: "How you like to be treated, the kind of team, what you won't put up with." },
  { id: "bring", kind: "story", q: "What would you bring to a new team? Two or three things, said as things you do.", hint: "Like \"I tell the truth when it's awkward\" or \"I'm the one who stays calm when it's busy\"." },
  { id: "learn", kind: "story", q: "Is there anything you haven't done yet that you'd like to learn or get better at?", hint: "Being honest here helps your recruiter find the right fit." },
  { id: "roles", kind: "practical", q: "What kind of job are you looking for next?", hint: "Job titles, or the sort of work, like 'kitchen work' or 'anything in an office'." },
  { id: "where", kind: "practical", q: "Where would you like to work, and how far are you happy to travel?", hint: "Towns or areas, and whether you drive or use buses or trains." },
  { id: "hours", kind: "practical", q: "What hours or kind of contract suit you?", hint: "Full time, part time, weekends, temporary or permanent." },
  { id: "start", kind: "practical", q: "When could you start?", hint: "Straight away, or after your notice, and how long that is." },
  { id: "pay", kind: "practical", optional: true, q: "What pay are you looking for? You can skip this one.", hint: "Only you see this. It isn't sent to an agency, even if you join the showcase." },
];
// The video meeting (Neil, 19 Dec 2026): the person answers on camera, and four
// of the answers follow the video creator's rules (Field Guide N\u00b002) so they
// become the four clips of their highlights reel. Same order, same parts, same
// tips and timings as the guided intro video (public/js/intro-video.js).
const CLIPS = { about: "intro", best: "story1", proud: "story2", bring: "close" };
const ON_CAMERA = {
  about: "Introduce yourself as a person, not a CV. Your name, the kind of job you want, one line on how you got here, when you're at your best, and one real thing about you outside work.",
  best: "Tell me about something you're really good at, as a short story. Where were you, what was going on, what did you do, and what changed?",
  proud: "Now a second story, showing a different skill: something you're proud of. Where, what was going on, what you did and what changed. Then one line on why it matters for the job you want.",
  bring: "To finish, what would you bring to a new team? Two or three things, said as things you do. Then: CV attached, happy to chat.",
};
for (const q of QUESTIONS) {
  if (q.kind !== "story") continue;
  const part = VIDEO_PARTS.find((p) => p.id === CLIPS[q.id]);
  q.video = { ask: ON_CAMERA[q.id] || q.q, ...(part ? { clip: part.id, title: part.title, time: part.time, putIn: part.putIn, leaveOut: part.leaveOut } : {}) };
}
const IDS = QUESTIONS.map((q) => q.id);
const STORY = QUESTIONS.filter((q) => q.kind === "story").map((q) => q.id);
const PRACTICAL = QUESTIONS.filter((q) => q.kind === "practical").map((q) => q.id);

const LIMITS = { answer: 2500, follow: 1500, line: 300, para: 900 };
const str = (x, n) => String(x == null ? "" : x).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n);
const noDashes = (t) => String(t || "").replace(/(\d)\s*[\u2014\u2013]\s*(?=\d)/g, "$1 to ").replace(/\s*[\u2014\u2013]\s*/g, ", ").replace(/\s+-\s+/g, ", ").trim();

// What the account keeps: answers (with any follow-up answers), the profile and whether they've checked it.
function normalise(s) {
  const x = s && typeof s === "object" ? s : {};
  const answers = {}, follow = {};
  for (const id of IDS) {
    const a = str((x.answers || {})[id], LIMITS.answer); if (a) answers[id] = a;
    const f = (x.follow || {})[id];
    if (f && STORY.includes(id)) { const q = str(f.q, 300), a2 = str(f.a, LIMITS.follow); if (q) follow[id] = { q, a: a2 }; }
  }
  const p = x.profile && typeof x.profile === "object" ? x.profile : null;
  const profile = p ? {
    headline: str(p.headline, 160),
    about: str(p.about, LIMITS.para),
    strengths: (Array.isArray(p.strengths) ? p.strengths : []).slice(0, 5).map((s) => ({ skill: str(s && s.skill, 60), proof: str(s && s.proof, LIMITS.line) })).filter((s) => s.skill),
    proud: str(p.proud, LIMITS.para),
    people: str(p.people, LIMITS.line),
    values: (Array.isArray(p.values) ? p.values : []).slice(0, 5).map((v) => str(v, 80)).filter(Boolean),
    learn: (Array.isArray(p.learn) ? p.learn : []).slice(0, 4).map((v) => str(v, 120)).filter(Boolean),
    bring: str(p.bring, LIMITS.line),
    lookingFor: Object.fromEntries(PRACTICAL.map((k) => [k, str(((p.lookingFor || {})[k]), 300)]).filter(([, v]) => v)),
    byAi: !!p.byAi, fromDocs: !!p.fromDocs,
  } : null;
  return {
    answers, follow, profile,
    checked: !!(profile && x.checked),
    checkedAt: profile && x.checked ? str(x.checkedAt, 40) || new Date().toISOString() : null,
    updatedAt: new Date().toISOString(),
  };
}

// What they said, for the AI: story answers (and follow-ups) only.
function storyText(state) {
  return STORY.map((id) => {
    const q = QUESTIONS.find((x) => x.id === id), a = state.answers[id], f = state.follow[id];
    if (!a && !(f && f.a)) return "";
    return `QUESTION: ${q.q}\nANSWER: ${a || "(skipped)"}${f && f.a ? `\nFOLLOW-UP: ${f.q}\nANSWER: ${f.a}` : ""}`;
  }).filter(Boolean).join("\n\n");
}
const lookingFor = (state) => Object.fromEntries(PRACTICAL.map((k) => [k, state.answers[k] || ""]).filter(([, v]) => v));

// With AI Off: the profile is their own words, as they gave them.
function manual(state) {
  const a = state.answers, f = (id) => [a[id], state.follow[id] && state.follow[id].a].filter(Boolean).join(" ");
  return {
    headline: a.roles ? `Looking for: ${a.roles}`.slice(0, 160) : "",
    about: f("about"), strengths: a.best ? [{ skill: "What I'm best at", proof: f("best").slice(0, LIMITS.line) }] : [],
    proud: f("proud"), people: f("people").slice(0, LIMITS.line),
    values: a.values ? [a.values.slice(0, 80)] : [], learn: a.learn ? [a.learn.slice(0, 120)] : [],
    bring: f("bring").slice(0, LIMITS.line),
    lookingFor: lookingFor(state), byAi: false,
  };
}

// With AI on: a draft written from the story answers, checked line by line.
async function draft(state) {
  const source = storyText(state);
  if (source.split(/\s+/).length < 40) { const e = new Error("Answer a few more of the questions first, then we can write your profile."); e.status = 400; throw e; }
  const system = `You write a short job seeker profile from their own answers to a registration interview, the registration profile pass. A recruiter will read it before meeting them, so it must sound like a real person and be completely true.
Write:
"headline": one line, under 14 words, saying who they are and what they're good at, in plain words. Third person is not allowed: write it as a label, such as "Calm, organised kitchen team leader who trains new starters".
"about": two or three sentences in the first person, from what they told you about themselves.
"strengths": two to four, each {"skill": 1 to 4 words an employer would recognise, "proof": one first-person sentence from a real example they gave}.
"proud": two or three first-person sentences: what happened, what they did, what changed.
"people": one sentence on what others say about them, ONLY if they told you, otherwise "".
"values": up to four short phrases on what matters to them at work, in their words.
"learn": up to three short phrases on what they want to learn, ONLY if they told you.
"bring": one first-person sentence on what they'd bring to a team, said as things they do, ONLY from what they told you.
HONESTY RULES (non-negotiable):
- Use ONLY facts they gave you. Never add an employer, job title, qualification, number, result, skill or detail they did not say. Keep any number exactly as they said it.
- If they skipped something, leave that field empty. Never fill a gap yourself.
- They may have spoken their answers: tidy the grammar, keep their meaning and their voice.
- Leave out age, health, disability, religion, nationality, where they were born, marital status and family, even if they mention them.
- Never judge, rate or score them. No "excellent", "outstanding", "ideal candidate".
${cliches.promptBlock()}
- UK English. Plain words. Never use an em dash or en dash.
Reply with JSON only: {"headline": "...", "about": "...", "strengths": [{"skill": "...", "proof": "..."}], "proud": "...", "people": "...", "values": ["..."], "learn": ["..."], "bring": "..."}`;
  const out = (await ai.askJSON({ system, prompt: `THEIR ANSWERS:\n${source}`, maxTokens: 1400, model: ai.FAST_MODEL })) || {};
  // Anything with a number they never said, a cliché or a personal detail is dropped.
  const ok = (t) => { const x = articles(noDashes(t)); return x && !invented(x, source).length && !cliches.detect(x).length && !personal(x).length ? x : ""; };
  const list = (arr, n, cap) => (Array.isArray(arr) ? arr : []).map((x) => ok(str(x, cap))).filter(Boolean).slice(0, n);
  const profile = {
    headline: ok(str(out.headline, 160)), about: ok(str(out.about, LIMITS.para)),
    strengths: (Array.isArray(out.strengths) ? out.strengths : []).map((s) => ({ skill: ok(str(s && s.skill, 60)), proof: ok(str(s && s.proof, LIMITS.line)) })).filter((s) => s.skill && s.proof).slice(0, 4),
    proud: ok(str(out.proud, LIMITS.para)), people: state.answers.people ? ok(str(out.people, LIMITS.line)) : "",
    values: list(out.values, 4, 80), learn: state.answers.learn ? list(out.learn, 3, 120) : [],
    bring: state.answers.bring ? ok(str(out.bring, LIMITS.line)) : "",
    lookingFor: lookingFor(state), byAi: true,
  };
  if (!profile.about && !profile.strengths.length) { const e = new Error("We couldn't write your profile just now. Please try again in a moment."); e.status = 502; throw e; }
  return profile;
}

// "Build my profile from my documents" (Neil, 19 Dec 2026): one profile from
// everything in their account: the CV they uploaded, their CV Builder CV, CVs
// saved from CV Rewrite, any recruiter profile, and their registration answers.
// Sources come labelled and newest first; where they disagree, the newest wins.
// Pay, hours, start and where only ever come from what they typed.
// sources: [{ label, date, text }]
const SOURCE_CAP = 6000, TOTAL_CAP = 24000;
function sourcesText(sources) {
  let left = TOTAL_CAP;
  return (sources || []).filter((x) => x && String(x.text || "").trim())
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))
    .map((x) => { const t = String(x.text).slice(0, Math.min(SOURCE_CAP, left)); left -= t.length; return t ? `=== ${x.label}${x.date ? ` (${String(x.date).slice(0, 10)})` : ""} ===\n${t}` : ""; })
    .filter(Boolean).join("\n\n");
}
async function fromDocs(state, sources) {
  const all = [sourcesText(sources), storyText(state) && `=== Their registration interview answers ===\n${storyText(state)}`].filter(Boolean).join("\n\n");
  if (all.split(/\s+/).length < 60) { const e = new Error("There isn't enough in your account yet. Add your current CV, or answer a few of the interview questions, then try again."); e.status = 400; throw e; }
  const system = `You write one short job seeker profile from everything in their account: CVs, a recruiter's profile of them and their own interview answers, the documents profile pass. A recruiter will read it before meeting them, so it must sound like a real person and be completely true.
The documents are labelled and dated, newest first. Where they disagree (a job title, what they do now, what they want next), go with the NEWEST. Their own interview answers are their own words: prefer them for how they describe themselves.
Write:
"headline": one line, under 14 words, saying who they are and what they're good at, as a label, such as "Calm, organised kitchen team leader who trains new starters".
"about": two or three first-person sentences about who they are and what they do now.
"strengths": two to four, each {"skill": 1 to 4 words an employer would recognise, "proof": one first-person sentence with a real example or result from the documents}.
"proud": two or three first-person sentences about one achievement: what happened, what they did, what changed.
"people": one sentence on what others say about them, ONLY if a document says so (a reference, a quote, a recruiter's note), otherwise "".
"values": up to four short phrases on what matters to them at work, ONLY from what they or their recruiter said.
"bring": one first-person sentence on what they'd bring to a team, said as things they do.
"learn": up to three short phrases on what they want to learn or haven't done yet, ONLY if a document says so.
HONESTY RULES (non-negotiable):
- Use ONLY facts in the documents. Never add an employer, job title, qualification, number, result, skill or detail that isn't there. Keep any number exactly as written.
- If nothing supports a field, leave it empty. Never fill a gap yourself.
- Never copy pay, salary, notice periods, hours or where they want to work into any field.
- Leave out age, health, disability, religion, nationality, where they were born, marital status and family, even if a document mentions them. Leave out names of referees and anyone else.
- Never judge, rate or score them. No "excellent", "outstanding", "ideal candidate".
${cliches.promptBlock()}
- UK English. Plain words. Never use an em dash or en dash.
Reply with JSON only: {"headline": "...", "about": "...", "strengths": [{"skill": "...", "proof": "..."}], "proud": "...", "people": "...", "values": ["..."], "bring": "...", "learn": ["..."]}`;
  const out = (await ai.askJSON({ system, prompt: `EVERYTHING IN THEIR ACCOUNT:\n${all}`, maxTokens: 1600, model: ai.FAST_MODEL })) || {};
  const ok = (t) => { const x = articles(noDashes(t)); return x && !invented(x, all).length && !cliches.detect(x).length && !personal(x).length ? x : ""; };
  const list = (arr, n, cap) => (Array.isArray(arr) ? arr : []).map((x) => ok(str(x, cap))).filter(Boolean).slice(0, n);
  const profile = {
    headline: ok(str(out.headline, 160)), about: ok(str(out.about, LIMITS.para)),
    strengths: (Array.isArray(out.strengths) ? out.strengths : []).map((s) => ({ skill: ok(str(s && s.skill, 60)), proof: ok(str(s && s.proof, LIMITS.line)) })).filter((s) => s.skill && s.proof).slice(0, 4),
    proud: ok(str(out.proud, LIMITS.para)), people: ok(str(out.people, LIMITS.line)),
    values: list(out.values, 4, 80), bring: ok(str(out.bring, LIMITS.line)), learn: list(out.learn, 3, 120),
    lookingFor: lookingFor(state), byAi: true, fromDocs: true,
  };
  if (!profile.about && !profile.strengths.length) { const e = new Error("We couldn't build your profile just now. Please try again in a moment."); e.status = 502; throw e; }
  return profile;
}

module.exports = { QUESTIONS, IDS, STORY, PRACTICAL, CLIPS, normalise, storyText, manual, draft, fromDocs, sourcesText };
