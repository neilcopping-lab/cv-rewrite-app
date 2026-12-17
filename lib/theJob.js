// Which job are they applying for? Everything that names it (the cover letter,
// their saved documents, their job hunt card, the emails) asks here.
//
// It must come from the ADVERT. The line under the name on a CV is the person's
// own job title, and using that asked Neil about "Senior Consultant at This"
// (17 Dec 2026). If we can't be sure, we say nothing rather than guess.
const flat = (s) => ` ${String(s || "").toLowerCase().replace(/[^a-z0-9&]+/g, " ").trim()} `;
const tidy = (s) => String(s || "").replace(/\s*[–—]\s*/g, ", ").replace(/\s+/g, " ").replace(/^[\s"'*#:,.-]+|[\s"'*,.:;-]+$/g, "").trim();
const NOT_A_NAME = /^(this|that|these|those|the|a|an|our|we|you|your|us|it|its|they|their|here|there|home|work|all|any|every|some|once|least|times?|what|who|if|when|as|in|on|for|to|no|yes|and|or|but|company|the company|client|our client|my client|confidential|not (stated|given|specified|named)|unknown|n\/?a|none|null|role|the role|job|position|vacancy)$/i;

function ok(value, advert, max) {
  const v = tidy(value);
  if (v.length < 2 || v.length > max || NOT_A_NAME.test(v) || !/[a-z]/i.test(v)) return "";
  if (/[!?]|[a-z]{3}\.\s/.test(v) || v.split(/\s+/).length > 12) return ""; // a sentence, not a name
  return flat(advert).includes(flat(v)) ? v : ""; // only ever words that are in the advert
}

// What the AI read in the advert, kept only if those words really are there.
const fromModel = (advert, job) => ({ title: ok(job && job.title, advert, 90), company: ok(job && job.company, advert, 70) });

// No AI: only believes a line that's labelled, such as "Job title: Head Chef".
function spot(advert) {
  const line = (rx) => { const m = String(advert || "").match(rx); return m ? m[1] : ""; };
  return {
    title: ok(line(/^[ \t*]*(?:job[ \t]*title|job[ \t]*role|role|position|vacancy)[ \t*]*[:\-][ \t*]*(.{3,90})$/im), advert, 90),
    company: ok(line(/^[ \t*]*(?:company(?:[ \t]*name)?|employer|organisation|business)[ \t*]*[:\-][ \t*]*(.{2,70})$/im), advert, 70),
  };
}

function of(st) {
  const s = st || {}, a = s.advertText, read = fromModel(a, (s.gaps || {}).job), seen = spot(a);
  return { title: read.title || seen.title, company: read.company || seen.company };
}
module.exports = { of, fromModel, spot };
