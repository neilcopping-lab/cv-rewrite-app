// Guards the progress bar used by "Find the gaps" and "Write my CV".
// A crash here means the buttons do nothing at all (29 Nov 2026).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const src = fs.readFileSync(path.join(__dirname, "..", "public", "js", "app.js"), "utf8");
function grab(name) {
  const start = src.indexOf("function " + name + "(");
  assert.ok(start >= 0, name + " not found");
  let depth = 0, i = src.indexOf("{", start);
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) break;
  }
  return src.slice(start, i + 1);
}

function fakeEl() {
  const el = { style: {}, textContent: "", children: {}, parentNode: null };
  let html = "";
  Object.defineProperty(el, "innerHTML", { get: () => html, set: (v) => { html = v; } });
  el.querySelector = (sel) => (el.children[sel] = el.children[sel] || fakeEl());
  el.appendChild = () => {};
  return el;
}

for (const hostId of ["prog1", "prog2"]) {
  test("startProgress runs without crashing for " + hostId, () => {
    const host = fakeEl();
    const ctx = {
      document: { getElementById: (id) => (id === hostId ? host : null), body: fakeEl(), createElement: fakeEl },
      setInterval: () => 1, clearInterval: () => {}, setTimeout: () => {}, Date, Math,
      FUN_MESSAGES: ["Working"]
    };
    vm.createContext(ctx);
    vm.runInContext(grab("shuffle") + "\n" + grab("startProgress") + "\nthis.p = startProgress(" + JSON.stringify(hostId) + ", 25, []);", ctx);
    assert.ok(ctx.p && typeof ctx.p.done === "function");
    assert.match(host.innerHTML, hostId === "prog1" ? /about a minute/ : /3 to 5 minutes/);
  });
}
