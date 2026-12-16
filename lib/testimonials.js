// What people say about you (Neil, 16 Dec 2026): LinkedIn recommendations and
// words from past bosses, on the CV.
//
// The words are somebody else's, so the AI never sees or touches them: not to
// tidy, shorten or "improve". They go on exactly as given, with who said it.
// The person confirms each is real and that they're happy to share it.
const MAX = 3, MAX_QUOTE = 700;
const one = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const strip = (s) => s.replace(/^[\s"'“”‘’]+|[\s"“”]+$/g, "").trim();

// Too long? Keep whole sentences from the start, never half of one.
function fit(q) {
  if (q.length <= MAX_QUOTE) return q;
  const s = q.match(/[^.!?]+[.!?]+(?=\s|$)/g) || [];
  let out = "";
  for (const x of s) { if ((out + x).length > MAX_QUOTE) break; out += x; }
  return out.trim();
}
function clean(list) {
  return (Array.isArray(list) ? list : []).map((t) => ({
    quote: fit(strip(one(t && t.quote, 4000))), name: one(t && t.name, 80).replace(/[—–]/g, ","), role: one(t && t.role, 140).replace(/[—–]/g, ","),
  })).filter((t) => t.quote.length >= 20 && t.name).slice(0, MAX);
}

// Quotes already on their CV: a passage in quote marks with a name line under it.
function fromCv(cvText) {
  const out = [], rx = /[“"]([^“”"]{60,1600})[”"]\s*\n+\s*([^\n]{4,160})/g;
  let m;
  while ((m = rx.exec(String(cvText || ""))) && out.length < MAX) {
    const who = m[2].replace(/^[\s\-–—]+/, "").trim();
    const p = /^([A-Z][A-Za-z'’.-]+(?:\s+[A-Z][A-Za-z'’.-]+){1,3})\s*(?:[,|(–—-]\s*(.*))?$/.exec(who);
    if (p) out.push({ quote: m[1], name: p[1], role: (p[2] || "").replace(/^\(|\)$/g, "") });
  }
  return clean(out);
}
module.exports = { clean, fromCv, MAX };

// "What I'm like": a word only goes on with the reason behind it. An
// adjective on its own is filler, an adjective with a story is a person.
function cleanWords(list) {
  const seen = new Set(), tidy = (s, n) => one(s, n).replace(/\s*[—–]\s*/g, ", ");
  return (Array.isArray(list) ? list : []).map((w) => ({ word: tidy(w && w.word, 40).replace(/[.,;:]+$/, ""), why: tidy(w && w.why, 260) }))
    .map((w) => ({ word: w.word.charAt(0).toUpperCase() + w.word.slice(1), why: w.why.charAt(0).toUpperCase() + w.why.slice(1) }))
    .filter((w) => w.word && w.why.length >= 12 && !seen.has(w.word.toLowerCase()) && seen.add(w.word.toLowerCase())).slice(0, 5);
}
// Turning points: moments in their life, in or out of work, for The Course.
// Theirs, word for word. "when" is whatever they're happy to put: a year, an
// age, or nothing at all.
function cleanMoments(list) {
  const tidy = (s, n) => one(s, n).replace(/\s*[—–]\s*/g, ", ").replace(/[.,;:\s]+$/, "");
  return (Array.isArray(list) ? list : []).map((m) => ({ when: tidy(m && m.when, 18), what: tidy(m && m.what, 90) })).filter((m) => m.what.length > 2).slice(0, 6);
}
// Five objects that tell their story, for The Exhibition. Theirs, word for word.
function cleanObjects(list) {
  const tidy = (s, n) => one(s, n).replace(/\s*[—–]\s*/g, ", ").trim();
  return (Array.isArray(list) ? list : []).map((x) => ({ what: tidy(x && x.what, 48).replace(/[.,;:\s]+$/, ""), when: tidy(x && x.when, 28), why: tidy(x && x.why, 170) })).filter((x) => x.what.length > 1).slice(0, 5);
}
const cleanOthers = (o) => ({ objects: cleanObjects(o && o.objects), testimonials: clean(o && o.testimonials), words: cleanWords(o && o.words), moments: cleanMoments(o && o.moments) });
// Their three words are their own answer, so the opening can draw on them.
// Other people's quotes are never passed to the AI.
const asAnswers = (o) => [
  ...(((o && o.words) || []).length ? [{ question: "What I'm like, and a time I showed it", answer: o.words.map((w) => `${w.word}: ${w.why}`).join("\n") }] : []),
  ...(((o && o.objects) || []).length ? [{ question: "Objects that tell my story, and why", answer: o.objects.map((x) => [x.what, x.when, x.why].filter(Boolean).join(", ")).join("\n") }] : []),
  ...(((o && o.moments) || []).length ? [{ question: "Turning points in my life so far", answer: o.moments.map((m) => [m.when, m.what].filter(Boolean).join(": ")).join("\n") }] : []),
];

Object.assign(module.exports, { cleanObjects, cleanWords, cleanMoments, cleanOthers, asAnswers });
