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

// "Me in three words": a word only goes on with the reason behind it. An
// adjective on its own is filler, an adjective with a story is a person.
function cleanWords(list) {
  const seen = new Set(), tidy = (s, n) => one(s, n).replace(/\s*[—–]\s*/g, ", ");
  return (Array.isArray(list) ? list : []).map((w) => ({ word: tidy(w && w.word, 30).replace(/[.,;:]+$/, ""), why: tidy(w && w.why, 260) }))
    .map((w) => ({ word: w.word.charAt(0).toUpperCase() + w.word.slice(1), why: w.why.charAt(0).toUpperCase() + w.why.slice(1) }))
    .filter((w) => w.word && w.why.length >= 12 && !seen.has(w.word.toLowerCase()) && seen.add(w.word.toLowerCase())).slice(0, 3);
}
const cleanOthers = (o) => ({ testimonials: clean(o && o.testimonials), words: cleanWords(o && o.words) });
// Their three words are their own answer, so the opening can draw on them.
// Other people's quotes are never passed to the AI.
const asAnswers = (o) => ((o && o.words) || []).length ? [{ question: "Three words that describe me, and why", answer: o.words.map((w) => `${w.word}: ${w.why}`).join("\n") }] : [];

Object.assign(module.exports, { cleanWords, cleanOthers, asAnswers });
