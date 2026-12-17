// In the app the shared pages are pink and each tool keeps its own colour. The website isn't touched.
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
test("every pink rule is for the app only, and only for the shared pages", () => {
  const css = read("public/css/cq-app.css"), part = css.slice(css.indexOf("/* In the app, every shared page is pink"));
  for (const sel of part.replace(/\/\*[\s\S]*?\*\//g, "").split("}").map((r) => r.split("{")[0].trim()).filter(Boolean)) assert.match(sel, /^html\.cq-inapp/, sel);
  assert.match(read("public/js/cq-app.js"), /if \(inApp\) \{ d\.documentElement\.classList\.add\("cq-inapp"\)/);
});
test("the shared pages are marked as shared", () => {
  for (const f of ["accounts/public/index.html", "accounts/public/me.html", "accounts/public/reset.html"]) assert.match(read(f), /<body[^>]*fx-account/, f);
  for (const f of ["public/privacy.html", "public/terms.html", "public/safeguarding.html"]) assert.match(read(f), /<body[^>]*fx-legal/, f);
  for (const f of ["public/app.html", "public/options-app.html"]) assert.doesNotMatch(read(f), /<body[^>]*fx-(account|legal)/, f);
});
