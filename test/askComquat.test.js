// Ask the assistant and the AI choice card (Neil, 20 Dec 2026).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const ask = require("../lib/askComquat");
const ai = require("../lib/aiLevel");

test("the written guide is plain, dash-free and covers every tool", () => {
  const all = ask.GUIDE.map((g) => g.join(" ")).join("\n");
  assert.doesNotMatch(all, /[\u2014\u2013]/, "no em or en dashes (Neil's house rule)");
  for (const tool of ["CV Rewrite", "CV Builder", "Pitch video", "Interview Prep", "Job Finder", "Beyond the Obvious"]) {
    assert.ok(ask.GUIDE.some((g) => g[0] === tool), `guide has a ${tool} section`);
  }
  assert.match(all, /customer\.service@the-common-people\.com/);
  for (const g of ask.GUIDE) assert.strictEqual(g.length, 3);
});

test("The assistant is told to stick to using the tools and to the guide", () => {
  const s = ask.system();
  assert.match(s, /Answer only from THE GUIDE/);
  assert.match(s, /can only help with using the tools/);
  assert.match(s, /Never ask for personal details/);
  assert.match(s, /Never use em dashes/);
});

test("people who aren't signed in can choose their AI setting on this device", () => {
  assert.strictEqual(ai.levelOf({ headers: { cookie: "a=1; cq_ai=off; b=2" } }), "off");
  assert.strictEqual(ai.levelOf({ headers: { cookie: "cq_ai=full" } }), "full");
  assert.strictEqual(ai.levelOf({ headers: { cookie: "cq_ai=wobbly" } }), "essentials");
  assert.strictEqual(ai.levelOf({ headers: {} }), "essentials");
  // Signed in: the account wins, whatever the cookie says.
  assert.strictEqual(ai.levelOf({ user: { aiLevel: "essentials" }, headers: { cookie: "cq_ai=full" } }), "essentials");
});

test("every job seeker page loads the AI choice and Ask the assistant, and the AI tools ask first", () => {
  const tools = ["public/app.html", "public/master.html", "public/options-app.html", "public/registration.html", "public/job-finder.html"];
  const others = ["public/jobseekers.html", "public/index.html", "public/cv-builder.html", "public/pitch-video.html", "public/find-a-job.html", "public/options.html", "public/intro-video.html", "accounts/public/me.html"];
  for (const f of tools) assert.match(fs.readFileSync(path.join(__dirname, "..", f), "utf8"), /cq-ai\.js[^>]*data-tool="/, f);
  for (const f of others) assert.match(fs.readFileSync(path.join(__dirname, "..", f), "utf8"), /cq-ai\.js[^>]*data-page="/, f);
});
