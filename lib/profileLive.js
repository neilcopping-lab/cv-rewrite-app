// My profile, in the Live CV look (Neil, 19 Dec 2026): "can this look more
// like the Live CV page, with a video highlights reel".
//
// The account page shows the person their own CV the way an employer meets it
// on a Live CV: who they are, their proof as cards, where they've worked. It's
// built from the CV in their account by the same code as the Live CV
// (lib/liveCv.js), so the two never say different things. No AI, nothing new
// is written: every line here is already on their CV.
const liveCv = require("./liveCv");
const { opening, lines, edu, firstName, values } = require("./standout");
const { VIDEO_PARTS } = require("./journeys");

const clip = (s, n) => { const x = String(s || "").trim(); return x.length > n ? x.slice(0, n - 1).trim() + "\u2026" : x; };

// The four clips of the highlights reel: the four parts of a pitch from Field
// Guide N\u00b002, each recorded on its own (see public/js/intro-video.js).
const REEL = VIDEO_PARTS.map((p) => ({ id: p.id, title: p.title, time: p.time }));

function view(cv) {
  const c = cv || {}, h = c.header || {};
  const has = !!(h.name || c.personalStatement || (c.experience || []).length || (c.skills || []).length);
  if (!has) return { empty: true, reel: REEL };
  const off = new Set((c.layout || {}).hidden || []);
  const D = liveCv.data(c, off), op = opening(c);
  const jobs = (c.experience || []).slice(0, 12).map((r) => ({
    dates: clip(r.dates, 40), title: clip(r.title, 90), company: clip(r.company, 90),
    lines: lines(r).slice(0, 10).map(([x]) => clip(x, 300)),
  }));
  const more = [
    ["Skills", !off.has("skills") && (c.skills || []).filter((s) => s.skill).slice(0, 10).map((s) => ({ b: clip(s.skill, 80), t: clip(s.proof, 240) }))],
    ["Qualifications", !off.has("education") && edu(c).slice(0, 8).map((t) => ({ t: clip(t, 200) }))],
    ["Outside work", !off.has("outside") && (c.interests || []).slice(0, 8).map((t) => ({ t: clip(t, 200) }))],
  ].filter(([, x]) => x && x.length).map(([title, items]) => ({ title, items }));
  return {
    empty: false,
    first: firstName(c),
    role: clip(h.targetRole, 90),
    lead: clip(op.lead, 400),
    rest: clip(op.rest, 600),
    // The proof cards, best first, as the Live CV shows them before anyone picks.
    cards: D.P.filter((p) => p.h).slice(0, 8).map((p) => ({ h: clip(p.h, 120), t: clip(p.t, 300), w: clip(p.w, 90) })),
    values: values(c).slice(0, 4).map((v) => clip(v.value, 60)).filter(Boolean),
    jobs, more, reel: REEL,
  };
}

module.exports = { view, REEL };
