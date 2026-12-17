// Skills match report (Comquat CV Rewrite, Nov 2026).
// A private, candidate-only read-out of how the rewritten CV lines up with
// what the job advert asks for: every requirement from the gap analysis,
// marked strong / partial / gap, with the evidence (or what's missing) and a
// headline match score. It is shown in the app after the rewrite and is NOT
// added to the CV the candidate sends (the CV keeps its own "skills-match
// exercise" page, which only lists requirements the candidate can prove).
//
// Source, in order of preference:
//   1. cv.matchReport from the rewrite pass (judged against the finished CV
//      and the candidate's Q&A answers).
//   2. Fallback: the gap analysis run before the questions (covered -> strong,
//      thin -> partial, missing -> gap), so the report is never empty when a
//      gap analysis exists.

const STATUS = { strong: "strong", partial: "partial", gap: "gap", covered: "strong", thin: "partial", missing: "gap" };

function clean(s, max) {
  const t = String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
}

function fromRewrite(rows) {
  return (Array.isArray(rows) ? rows : [])
    .map((r) => ({
      requirement: clean(r && r.requirement, 140),
      status: STATUS[String((r && r.status) || "").toLowerCase()] || null,
      evidence: clean(r && r.evidence, 220),
      missing: clean(String((r && r.missing) || "").replace(/\s*[—–]\s*/g, ", "), 200),
      nextStep: clean(String((r && r.nextStep) || "").replace(/\s*[—–]\s*/g, ", "), 200)
    }))
    .filter((r) => r.requirement && r.status);
}

function fromGaps(gaps) {
  return ((gaps && gaps.requirements) || [])
    .map((r) => ({
      requirement: clean(r.requirement, 140),
      status: STATUS[String(r.status || "").toLowerCase()] || null,
      evidence: clean(r.evidenceInCV || r.why || "", 220)
    }))
    .filter((r) => r.requirement && r.status);
}

function build(cv, gaps) {
  let rows = fromRewrite(cv && cv.matchReport);
  let basis = "rewrite";
  if (!rows.length) { rows = fromGaps(gaps); basis = "gaps"; }
  rows = rows.slice(0, 15);
  // Strongest first, then partial, then gaps, so the good news leads.
  const order = { strong: 0, partial: 1, gap: 2 };
  rows.sort((a, b) => order[a.status] - order[b.status]);
  return score({ rows, basis, before: before(gaps) });
}

// The score, and what would make it 100% (Neil, 16 Dec 2026). For the person
// only: it lives in the app and is never printed on a CV. Every requirement is
// worth the same; a partial counts as half. `worth` is what closing a row adds.
function score(m) {
  const n = (s) => m.rows.filter((r) => r.status === s).length;
  m.strong = n("strong"); m.partial = n("partial"); m.gap = n("gap"); m.total = m.rows.length;
  const exact = (extra) => (m.total ? ((m.strong + m.partial * 0.5 + extra) / m.total) * 100 : 0);
  m.percent = m.total ? Math.round(exact(0)) : null;
  // Worked out as a running total, so what's left always adds up to 100.
  let sum = 0, at = m.percent || 0;
  m.rows.forEach((r) => {
    if (r.status === "strong") { r.worth = 0; return; }
    sum += r.status === "gap" ? 1 : 0.5;
    const next = Math.round(exact(sum)); r.worth = next - at; at = next;
    if (!r.missing) r.missing = r.status === "gap" ? "Nothing on your CV or in your answers shows this yet." : "You've touched on this, but there's no clear example with a result.";
  });
  return m;
}
// Roughly where their old CV stood, from the check before any questions.
function before(gaps) {
  const rows = fromGaps(gaps);
  return rows.length ? Math.round((rows.reduce((t, r) => t + (r.status === "strong" ? 1 : r.status === "partial" ? 0.5 : 0), 0) / rows.length) * 100) : null;
}

module.exports = { build, score, before };
