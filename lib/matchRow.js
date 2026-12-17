// One row of the skills match, put into words the same way everywhere (Word,
// PDF, preview, Live CV). A row can be a match, partly there, or an honest
// "not yet" with the person's own plan to close it: the "cherry on top" from
// the Interview Prep Field Guide (Neil, 16 Dec 2026).
const LABEL = { strong: "Yes", partial: "Partly", gap: "Not yet" };
const status = (m) => (LABEL[m && m.status] ? m.status : "strong");
const label = (m) => LABEL[status(m)];
const honest = (rows) => (rows || []).some((m) => status(m) !== "strong" || (m && m.plan));
function text(m) {
  const s = status(m), bits = [];
  if (s !== "strong") bits.push(`${LABEL[s]}.`);
  if (m.proof) bits.push(/[.!?]$/.test(m.proof) ? m.proof : m.proof + ".");
  if (m.plan) bits.push(`How I'd close it: ${m.plan}`);
  return s === "strong" && !m.plan ? String(m.proof || "") : bits.join(" ");
}
module.exports = { LABEL, status, label, text, honest };
