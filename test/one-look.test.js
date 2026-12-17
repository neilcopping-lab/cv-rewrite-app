// Every job seeker page has the Job Finder look, in its own colour.
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8"), css = read("public/css/cq-look.css");
const COLOUR = { "public/app.html": "orange", "public/index.html": "orange", "public/cv-builder.html": "purple", "public/master.html": "purple", "public/options.html": "lime", "public/options-app.html": "lime", "public/privacy.html": "pink", "public/terms.html": "pink", "public/safeguarding.html": "pink", "accounts/public/index.html": "pink", "accounts/public/me.html": "pink", "accounts/public/reset.html": "pink", "accounts/public/save-profile.html": "pink" };
test("each page loads the look last, in its own colour", () => {
  for (const [f, c] of Object.entries(COLOUR)) { const t = read(f), head = t.slice(0, t.indexOf("</head>")); assert.match(t, new RegExp(`<body[^>]*\\blk lk-${c}\\b`), f); assert.match(head.trim(), /cq-look\.css\?v=\d+">$/, f + " has something after it"); }
});
test("every rule is for pages with the look, so nothing else changes", () => {
  for (const r of css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media[^{]*\{/g, "").split("}").map((x) => x.split("{")[0].trim()).filter(Boolean)) assert.match(r, /body[.:][^ ]*lk/, r.slice(0, 90));
});
test("text on each colour is easy to read", () => {
  const L = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const R = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }, full = (h) => (h.length === 4 ? "#" + [...h.slice(1)].map((x) => x + x).join("") : h);
  let n = 0;
  for (const m of css.matchAll(/html body\.lk[^{]*\{(--top:[^}]+)\}/g)) { const v = Object.fromEntries(m[1].split(/;(?=--)/).map((p) => [p.slice(0, p.indexOf(":")), p.slice(p.indexOf(":") + 1)])); n++;
    for (const top of v["--top"].match(/#[0-9A-F]{6}/gi)) for (const k of ["--on", "--head"]) assert.ok(R(top, full(v[k])) >= 4.5, `${k} on ${top}`);
    for (const k of ["--ink", "--deep", "--soft"]) for (const b of ["--tint", "--pale"]) assert.ok(R(full(v[b]), full(v[k])) >= 4.5, `${k} on ${v[b]}`); }
  assert.equal(n, 6);
});
