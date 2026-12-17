// Pick your length (Neil, 16 Dec 2026): 1, 2, 3 or 4 pages, or "best fit".
//
// The writer writes more than most CVs need. Choosing a length never rewrites
// anything: it decides what shows, then we draw the real PDF, count the pages
// and try again until it fits. So people can flick between lengths freely.
//
// Older jobs can shrink to one line each under "Earlier roles", the way most
// recruiters suggest, but they never disappear.
//
// What's never cut to save space: a job, a line the person wrote themselves,
// and an honest gap. What we do leave off is listed for them. And we never pad
// a CV to fill a length, or shrink the type to squeeze it in.
const SIZES = [0, 1, 2, 3, 4]; // 0 = best fit
const BEST = 2;
// Roomiest first. full/short = lines per job, old = lines for jobs after the fifth.
const STEPS = [
  { full: 8, short: 3, old: 8, match: 14, ints: 6, said: 3, edu: 8, skills: 10, words: 5 },
  { full: 6, short: 2, old: 6, match: 14, ints: 6, said: 3, edu: 8, skills: 8, words: 5 },
  { full: 5, short: 1, old: 5, match: 14, ints: 6, said: 3, edu: 8, skills: 8, words: 5 },
  { full: 4, short: 1, old: 3, match: 12, ints: 5, said: 3, edu: 6, skills: 6, words: 4 },
  { full: 4, short: 1, old: 2, match: 9, ints: 4, said: 2, edu: 5, skills: 6, words: 3 },
  { full: 3, short: 1, old: 1, match: 8, ints: 3, said: 2, edu: 4, skills: 6, words: 3 },
  { full: 2, short: 1, old: 1, match: 8, ints: 3, said: 2, edu: 4, skills: 6, words: 3 },
  { full: 3, short: 1, old: 1, match: 8, ints: 3, said: 2, edu: 3, skills: 5, words: 3, early: 5 },
  { full: 3, short: 1, old: 1, match: 7, ints: 2, said: 1, edu: 3, skills: 4, words: 2, early: 4 },
  { full: 2, short: 1, old: 1, match: 6, ints: 2, said: 1, edu: 3, skills: 4, words: 2, early: 4 },
  { full: 2, short: 1, old: 1, match: 3, ints: 2, said: 1, edu: 2, skills: 4, words: 2, early: 3 },
  { full: 2, short: 1, old: 1, match: 0, ints: 1, said: 1, edu: 2, skills: 3, words: 0, early: 2 },
];
const size = (v) => (SIZES.includes(Number(v)) ? Number(v) : 0);

// Show `cv` at one step. Returns { cv, left }, where left is what's not shown.
function trim(cv, step) {
  const s = STEPS[Math.max(0, Math.min(STEPS.length - 1, step))];
  const out = JSON.parse(JSON.stringify(cv || {})), left = [];
  out.allJobs = (out.experience || []).map((r) => ({ title: r.title, company: r.company, dates: r.dates, relevance: r.relevance })); // The Course and the Annual Report use every job
  // The designs pick their best lines from all of them, not only the ones that fit.
  out.allLines = (out.experience || []).flatMap((r, i) => [["achievements", true], ["responsibilities", false]].flatMap(([k, win]) => (r[k] || []).map((x) => ({ x, win, where: r.company || r.title, i }))));
  out.strongCount = (out.skillsMatch || []).filter((m) => (m.status || "strong") === "strong").length;
  (out.experience || []).forEach((r, i) => { r.at = i; }); // where each job sits in the full CV, for the on-screen editor
  (out.experience || []).forEach((r, i) => {
    const src = r.sources || {}, short = r.level === "short";
    // The jobs that fit this advert best keep four lines until it gets really tight.
    const best = r.relevance === "high" && !short && step < STEPS.length - 2;
    const cap = best ? Math.max(4, s.full) : Math.min(short ? s.short : s.full, i >= 5 && !short ? s.old : 99);
    const all = [];
    for (const k of ["responsibilities", "achievements"]) (r[k] || []).forEach((t, j) => all.push({ k, j, t, mine: (src[k] || [])[j] === "you" }));
    let over = all.length - Math.max(1, cap);
    // Day-to-day lines go before results, last ones first. Their own lines stay.
    for (const k of ["responsibilities", "achievements"]) {
      for (let j = (r[k] || []).length - 1; j >= 0 && over > 0; j--) {
        const x = all.find((y) => y.k === k && y.j === j);
        if (x.mine || (k === "responsibilities" && j === 0 && cap > 1)) continue;
        x.cut = true; over--;
      }
    }
    for (const k of ["responsibilities", "achievements"]) {
      const keep = all.filter((x) => x.k === k && !x.cut);
      r[k] = keep.map((x) => x.t);
      if (src[k]) src[k] = keep.map((x) => src[k][x.j]);
    }
    all.filter((x) => x.cut).forEach((x) => left.push(`${[r.title, r.company].filter(Boolean).join(", ")}: ${x.t}`));
  });
  // The jobs that matter least to THIS advert fold to a line each: least
  // relevant first, then oldest. Never by age alone, because the job that fits
  // best may be twenty years old. Never the latest job, or one they wrote on.
  if (s.early && (out.experience || []).length > s.early + 1) {
    const rank = { low: 0, medium: 1, high: 2 }, ex = out.experience;
    const can = ex.map((r, i) => ({ r, i })).filter(({ r, i }) => i > 0 && !["responsibilities", "achievements"].some((k) => ((r.sources || {})[k] || []).includes("you")))
      .sort((x, y) => (rank[x.r.relevance] ?? 1) - (rank[y.r.relevance] ?? 1) || y.i - x.i).slice(0, ex.length - s.early).map((x) => x.i);
    if (can.length > 1) {
      const fold = new Set(can), gone = ex.filter((_, i) => fold.has(i)), kept = ex.filter((_, i) => !fold.has(i));
      const rows = gone.map((r) => [r.title, r.company, r.dates].filter(Boolean).join(", "));
      gone.forEach((r) => [...(r.responsibilities || []), ...(r.achievements || [])].forEach((t) => left.push(`${[r.title, r.company].filter(Boolean).join(", ")}: ${t}`)));
      const older = Math.min(...can) > Math.max(...ex.map((_, i) => i).filter((i) => !fold.has(i)));
      out.experience = [...kept, { title: older ? "Earlier roles" : "Other roles", company: "", dates: "", location: "", level: "full", folded: true, responsibilities: rows, achievements: [], sources: { responsibilities: rows.map(() => "cv"), achievements: [] } }];
    }
  }
  const cut = (key, n, name) => { const a = out[key] || []; a.slice(n).forEach((x) => left.push(name(x))); out[key] = a.slice(0, n); };
  cut("skills", s.skills, (x) => `Skill: ${x.skill}`);
  cut("interests", s.ints, (x) => `Interest: ${x}`);
  cut("testimonials", s.said, (x) => `What ${x.name} said`);
  cut("words", s.words, (x) => `What you're like: ${x.word}`);
  cut("values", s.words ? Math.max(3, s.words) : 2, (x) => `Where you've lived "${x.value}"`);
  cut("education", s.edu, (x) => `Education: ${x.qualification || x.institution}`);
  // Matches go from the end. An honest gap never does, unless the whole
  // section comes off (one page only), and then we say so.
  const rows = out.skillsMatch || [];
  let spare = (s.match ? out.strongCount : rows.length) - s.match;
  const gone = new Set();
  for (let i = rows.length - 1; i >= 0 && spare > 0; i--) if (!s.match || (rows[i].status || "strong") === "strong") { gone.add(i); spare--; }
  rows.forEach((m, i) => { if (gone.has(i)) left.push(`Skills match: ${m.requirement}`); });
  out.skillsMatch = rows.filter((_, i) => !gone.has(i));
  return { cv: out, left };
}

// Pages in a finished PDF, counted the same way the page itself counts them.
const pages = (buf) => (Buffer.from(buf).toString("latin1").match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;

// Find the roomiest step that fits. `draw(cv)` makes the real PDF. Each try
// costs a few seconds, so it halves the range each time (three or four tries).
// `auto` is a best fit: aim for `want`, but never by throwing away what sells
// them. If it won't go in without cutting deep, it gets the extra page.
const DEEP = 6; // past this, jobs start folding into one line each
async function fit(cv, want, draw, { auto = false } = {}) {
  want = size(want);
  if (auto) {
    const best = await (async () => {
    const snug = (x, n = 1) => fit({ ...cv, snug: n }, x, draw), end = (x) => (x.buf && x.buf.pageFill || []).slice(-1)[0];
    const r = await fit(cv, want, draw);
    if (r.fits && r.step <= DEEP) {
      // A last page with next to nothing on it: pull it back if that costs little.
      if (r.pages > 1 && end(r) != null && end(r) < 0.3) for (const n of [1, 2]) { const less = await snug(r.pages - 1, n); if (less.fits && less.step <= DEEP) return less; }
      return r;
    }
    const more = await fit(cv, want + 1, draw);
    if (more.fits && more.step <= DEEP) return end(more) == null || end(more) >= 0.3 ? more : r;
    const tight = await snug(want + 1);
    return [more, tight, r].filter((x) => x.fits).sort((a, b) => a.step - b.step)[0] || more;
    })();
    // White space on the last page is room for words that sell them: their key
    // skills, with the proof, which most Stand out designs leave off otherwise.
    const gap = (best.buf && best.buf.pageFill || []).slice(-1)[0];
    if (best.pages > 1 && gap != null && gap < 0.6 && !cv.layout && (cv.skills || []).length > 2) {
      const t = trim({ ...cv, snug: best.cv.snug, extra: ["skills"] }, best.step), buf = await draw(t.cv);
      if (pages(buf) === best.pages && ((buf.pageFill || []).slice(-1)[0] || 0) > gap + 0.04) return { ...best, ...t, buf };
    }
    return best;
  }
  if (!want) { const t = trim(cv, BEST), buf = await draw(t.cv); return { ...t, buf, step: BEST, want, pages: pages(buf), fits: true }; }
  let lo = 0, hi = want === 1 ? STEPS.length - 1 : STEPS.length - 2, best = null, tightest = null;
  while (lo <= hi) {
    const mid = best || tightest ? (lo + hi) >> 1 : Math.min(hi, [0, 10, 7, 4, 0][want]);
    const t = trim(cv, mid);
    if (want <= 2) t.cv.inlineMatch = true; // the skills match runs on, rather than starting a page of its own
    const buf = await draw(t.cv), n = pages(buf), r = { ...t, buf, step: mid, want, pages: n, fits: n <= want };
    if (n <= want) { best = r; hi = mid - 1; } else { if (!tightest || mid > tightest.step) tightest = r; lo = mid + 1; }
  }
  return best || tightest;
}

// What we tell them, in plain words.
function message(r) {
  if (!r.want) return `Best fit: ${r.pages} page${r.pages === 1 ? "" : "s"} in this design.`;
  if (!r.fits) return `The shortest we can honestly get this one is ${r.pages} pages in this design, without dropping a job or a line you wrote yourself. A plainer design will be shorter.`;
  if (r.pages < r.want) return `Your CV fills ${r.pages} page${r.pages === 1 ? "" : "s"}, so we've left it at that. We never pad a CV to make it longer. To add more, tell us more about a job at step 3.`;
  return `${r.pages} page${r.pages === 1 ? "" : "s"}, as you asked.`;
}

module.exports = { SIZES, BEST, STEPS, size, trim, fit, pages, message };
