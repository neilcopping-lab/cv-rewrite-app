// The master CV: one full CV a signed-in person builds once and keeps in their
// Com’mon People account, then tailors for each job with CV Rewrite.
//
// It uses the same shape as the CVs CV Rewrite makes, so the same Word designs
// work for it. Nothing here talks to the AI (see lib/masterWriter.js for the
// optional "write it up for me" step).

const behaviours = require("./behaviours");
const journeys = require("./journeys");
const { reasonFor } = require("./freshCv");
const others = require("./testimonials");
const values = require("./values");
const story = require("./story");
const STYLES = ["professional", "warm", "concise", "senior"];

const LIMITS = { text: 300, long: 2500, line: 400, lines: 20, roles: 30, skills: 30, education: 20, interests: 15 };

const str = (v, n = LIMITS.text) => String(v == null ? "" : v).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n);
const oneLine = (v, n) => str(v, n).replace(/\s*\n\s*/g, " ");
const lines = (v) => (Array.isArray(v) ? v : String(v || "").split("\n"))
  .map((l) => oneLine(l, LIMITS.line).replace(/^[-*••]\s*/, ""))
  .filter(Boolean)
  .slice(0, LIMITS.lines);
const link = (v) => {
  const s = oneLine(v, 300);
  if (!s) return null;
  return /^https?:\/\//i.test(s) ? s : /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(s) ? "https://" + s : null;
};
const list = (v, max, fn) => (Array.isArray(v) ? v : []).slice(0, max).map(fn).filter((x) => Object.values(x).some((y) => (Array.isArray(y) ? y.length : y)));

// Turns whatever the page sent into a clean master CV. Never throws.
// The words on screen for a styled video (Professional, For your socials),
// kept with the 90 seconds notes. Short by design.
const OVERLAY = { name: 40, role: 50, hook: 70, s1skill: 32, s1proof: 60, s2skill: 32, s2proof: 60, bring: 140 };
function overlay(o) {
  if (!o || typeof o !== "object") return {};
  const out = {};
  for (const k of Object.keys(OVERLAY)) if (o[k] != null) out[k] = str(o[k], OVERLAY[k]);
  if (o.brand === false) out.brand = false;
  if (["kumquat", "leaf", "peel", "zest", "bright"].includes(o.theme)) out.theme = o.theme;
  const s = o.suits && typeof o.suits === "object" ? o.suits : null;
  if (s) out.suits = { professional: lines(s.professional).slice(0, 3).map((x) => x.slice(0, 50)), socials: lines(s.socials).slice(0, 3).map((x) => x.slice(0, 50)) };
  return Object.keys(out).length ? { overlay: out } : {};
}

function normalise(input) {
  const c = input && typeof input === "object" ? input : {};
  const h = c.header || {};
  const ct = h.contacts || {};
  return {
    header: {
      name: oneLine(h.name, 120),
      targetRole: oneLine(h.targetRole, 120),
      contacts: { email: oneLine(ct.email, 200), phone: oneLine(ct.phone, 40), location: oneLine(ct.location, 120) },
      linkedin: link(h.linkedin),
      portfolio: link(h.portfolio),
      introVideo: link(h.introVideo),
    },
    personalStatement: str(c.personalStatement, LIMITS.long),
    experience: list(c.experience, LIMITS.roles, (r) => ({
      title: oneLine(r.title, 150),
      company: oneLine(r.company, 150),
      location: oneLine(r.location, 120),
      dates: oneLine(r.dates, 60),
      responsibilities: lines(r.responsibilities),
      achievements: lines(r.achievements),
      // A career break has no reason for leaving.
      reasonForLeaving: r.kind === "break" ? "" : oneLine(r.reasonForLeaving, 200),
      // Their own words about it, typed or recorded, before it's written up.
      about: str(r.about, 3000),
      // "break" for a career break; plain jobs and experience have none.
      ...(r.kind === "break" ? { kind: "break" } : {}),
    })),
    skills: list(c.skills, LIMITS.skills, (s) => ({ skill: oneLine(s.skill, 120), proof: oneLine(s.proof, LIMITS.line) })).filter((s) => s.skill),
    behaviours: behaviours.clean(c.behaviours),
    // Their own "prove it" line for a strength they ticked, in place of ours.
    behaviourProof: behaviours.clean(c.behaviours).reduce((o, id) => {
      const v = oneLine(c.behaviourProof && c.behaviourProof[id], LIMITS.line);
      if (v) o[id] = v;
      return o;
    }, {}),
    education: list(c.education, LIMITS.education, (e) => ({
      qualification: oneLine(e.qualification, 200),
      institution: oneLine(e.institution, 200),
      dates: oneLine(e.dates, 60),
      grade: oneLine(e.grade, 60),
    })),
    interests: lines(c.interests).slice(0, LIMITS.interests),
    // What they stand for, what people say about them and their turning points.
    // Kept as typed, finished or not: forOutput decides what's fit to print.
    values: (Array.isArray(c.values) ? c.values : []).slice(0, 8).map((v) => ({ value: oneLine(v && v.value, 60), why: oneLine(v && v.why, 400) })).filter((v) => v.value),
    quotes: (Array.isArray(c.quotes) ? c.quotes : []).slice(0, 3).map((q) => ({ quote: oneLine(q && q.quote, 1500), name: oneLine(q && q.name, 80), role: oneLine(q && q.role, 140) })).filter((q) => q.quote || q.name),
    quotesOk: c.quotesOk === true,
    moments: (Array.isArray(c.moments) ? c.moments : []).slice(0, 6).map((m) => ({ when: oneLine(m && m.when, 18), what: oneLine(m && m.what, 90) })).filter((m) => m.what),
    usePhoto: c.usePhoto === true,
    ...(c.story && typeof c.story === "object" ? { story: cleanStory(c.story) } : {}),
    // The answers to the statement questions, kept so people can come back to them.
    // How they'd like it written, and the design they last picked.
    writingStyle: STYLES.includes(c.writingStyle) ? c.writingStyle : "warm",
    styleSample: str(c.styleSample, 3000),
    design: /^[a-z0-9-]{2,40}$/.test(String(c.design || "")) ? String(c.design) : "f-sunrise",
    // "Your 90 seconds": their talking notes and the checklist ticks.
    videoPlan: ["company", "role", ...journeys.VIDEO_PARTS.map((x) => x.id)].reduce((o, k) => {
      const v = str(c.videoPlan && c.videoPlan[k], k === "company" || k === "role" ? 120 : 1500);
      if (v) o[k] = v;
      return o;
    }, overlay(c.videoPlan && c.videoPlan.overlay)),
    videoChecks: (Array.isArray(c.videoChecks) ? c.videoChecks : []).filter((id) => journeys.VIDEO_CHECKS.some((x) => x.id === id)),
    // Which way in they chose: first, update or back. Empty until they pick.
    journey: journeys.isJourney(c.journey) ? c.journey : "",
    // How many of the seven stops were green when they first uploaded a CV,
    // so the page can show how far it's come.
    ...(c.healthStart && Number.isInteger(c.healthStart.greens) ? { healthStart: { greens: Math.max(0, Math.min(7, c.healthStart.greens)), at: oneLine(c.healthStart.at, 40) } } : {}),
    statementAnswers: journeys.ANSWER_KEYS.reduce((o, k) => {
      const v = str(c.statementAnswers && c.statementAnswers[k], 1500);
      if (v) o[k] = v;
      return o;
    }, {}),
  };
}

// The design words (lib/story.js), in a shape we trust: they come back from the page.
function cleanStory(s) {
  const pickText = (o, keys) => keys.reduce((r, k) => { const v = oneLine(o && o[k], 260).replace(/[<>]/g, ""); if (v) r[k] = v; return r; }, {});
  return {
    wins: (Array.isArray(s.wins) ? s.wins : []).slice(0, 12).map((w) => ({ ...pickText(w, ["src", ...Object.keys(story.FIELDS)]), job: Number(w && w.job) || 0 })).filter((w) => w.src && w.task && w.plain),
    jobs: (Array.isArray(s.jobs) ? s.jobs : []).slice(0, 30).map((j) => ({ ...pickText(j, ["key", "short", "matters"]), job: Number(j && j.job) || 0 })).filter((j) => j.key),
    ...(s.zine ? { zine: oneLine(s.zine, 16) } : {}),
  };
}
// Only what's finished goes on a CV: a value needs the time they lived it, and a
// quote needs a name and their tick to say it's real.
const extras = (cv) => ({
  values: values.cleanValues((cv.values || []).map((v) => ({ ...v, theirs: false }))).map((v) => ({ value: v.value, proof: v.why, family: v.family })),
  testimonials: cv.quotesOk ? others.clean((cv.quotes || [])) : [],
  moments: others.cleanMoments(cv.moments),
});

// How complete it is, for the progress hints on the page.
function progress(cv) {
  const h = cv.header || {};
  const steps = [
    ["Your name", !!h.name],
    ["How to reach you", !!(h.contacts && (h.contacts.email || h.contacts.phone))],
    ["A few lines about you", (cv.personalStatement || "").length >= 60],
    ["At least one job", (cv.experience || []).some((r) => r.title && r.company)],
    ["Three or more key skills or behaviours", (cv.skills || []).length + (cv.behaviours || []).length >= 3],
    ["Education or training", (cv.education || []).length >= 1],
  ];
  return { done: steps.filter((s) => s[1]).length, total: steps.length, missing: steps.filter((s) => !s[1]).map((s) => s[0]) };
}

const hasContent = (cv) => progress(cv).done > 0 || (cv.interests || []).length > 0;

// Their own skills first, then the strengths from the behaviours they ticked.
const allSkills = (cv) => [...(cv.skills || []), ...behaviours.toSkills(cv.behaviours, cv.behaviourProof)];

// A reason for leaving only belongs on a CV once you've left (not "Still here").
const leaving = (cv) => (cv.experience || []).map((r) => ({ ...r, reasonForLeaving: reasonFor(r) }));

// The CV as the Word file builder wants it.
function forOutput(cv) {
  return { ...cv, ...extras(cv), experience: leaving(cv), skills: allSkills(cv), skillsHeading: "Key skills and behaviours" };
}
// For the Stand out designs and the Live CV. A strength they've proved with
// their own example is what they're like to work with. One with only our words
// behind it stays off: these designs are built on proof.
function forStandout(cv) {
  const own = cv.behaviourProof || {}, toldUs = (cv.behaviours || []).filter((id) => String(own[id] || "").trim());
  return { ...cv, ...extras(cv), experience: leaving(cv).map((r) => ({ ...r, level: "full" })), skills: (cv.skills || []).filter((s) => s.skill && s.proof),
    words: others.cleanWords(behaviours.toSkills(toldUs, own).map((s) => ({ word: s.skill, why: s.proof }))), skillsMatch: [] };
}

// The CV as the Fresh designs want it: their own skills and the strengths from
// their ticks kept apart, so each gets its own section.
function forFresh(cv) {
  return { ...cv, ...extras(cv), experience: leaving(cv), strengths: behaviours.toSkills(cv.behaviours, cv.behaviourProof) };
}

// Plain text, for dropping into CV Rewrite's "paste your CV" box.
function toText(cv) {
  const h = cv.header || {};
  const c = h.contacts || {};
  const out = [];
  if (h.name) out.push(h.name);
  if (h.targetRole) out.push(h.targetRole);
  const contact = [c.email, c.phone, c.location, h.linkedin, h.portfolio, h.introVideo].filter(Boolean).join(" | ");
  if (contact) out.push(contact);
  if (cv.personalStatement) out.push("", "PROFILE", cv.personalStatement);
  if ((cv.experience || []).length) {
    out.push("", "WORK HISTORY");
    for (const r of cv.experience) {
      out.push("", [r.title, r.company].filter(Boolean).join(", ") + (r.location ? ` (${r.location})` : "") + (r.dates ? `, ${r.dates}` : ""));
      for (const l of r.responsibilities || []) out.push("- " + l);
      if ((r.achievements || []).length) {
        out.push("Achievements:");
        for (const l of r.achievements) out.push("- " + l);
      }
      if (reasonFor(r)) out.push("Reason for leaving: " + reasonFor(r));
    }
  }
  const skills = allSkills(cv);
  if (skills.length) {
    out.push("", "KEY SKILLS AND BEHAVIOURS");
    for (const s of skills) out.push("- " + s.skill + (s.proof ? `: ${s.proof}` : ""));
  }
  if ((cv.education || []).length) {
    out.push("", "EDUCATION AND TRAINING");
    for (const e of cv.education) out.push("- " + [e.qualification, e.institution, e.dates, e.grade].filter(Boolean).join(", "));
  }
  // What other people said stays out: this text goes to the AI when they tailor
  // the CV, and nobody else's words ever do.
  const x = extras(cv);
  if (x.values.length) out.push("", "WHAT I STAND FOR", ...x.values.map((v) => `- ${v.value}: ${v.proof}`));
  if (x.moments.length) out.push("", "TURNING POINTS", ...x.moments.map((m) => "- " + [m.when, m.what].filter(Boolean).join(": ")));
  if ((cv.interests || []).length) out.push("", "INTERESTS", ...cv.interests.map((i) => "- " + i));
  return out.join("\n").trim();
}

module.exports = { forStandout, extras, normalise, progress, hasContent, toText, forOutput, forFresh, LIMITS, STYLES };
