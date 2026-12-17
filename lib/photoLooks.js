// Black and white, and photocopied dots, made from the person's own photo for
// the designs that use them. If it can't be done, the photo is used as it is.
const { spawn } = require("child_process");
const path = require("path");
function run(data, args, pick) {
  return new Promise((ok) => {
    let out = "", done = false; const end = (x) => { if (!done) { done = true; clearTimeout(t); ok(x); } };
    const p = spawn(process.env.PYTHON_BIN || "python3", [path.join(__dirname, "..", "scripts", "photo.py"), ...args], { stdio: ["pipe", "pipe", "ignore"] });
    const t = setTimeout(() => { p.kill("SIGKILL"); end({}); }, 15000);
    p.on("error", () => end({})); p.stdin.on("error", () => {});
    p.stdout.on("data", (c) => { out += c; if (out.length > 8e6) p.kill("SIGKILL"); });
    p.on("close", () => { try { const j = JSON.parse(out); end(pick(j)); } catch (_) { end({}); } });
    p.stdin.end(Buffer.from(String(data || ""), "base64"));
  });
}
const looks = (data) => run(data, [], (j) => ({ mono: String(j.mono || ""), dots: String(j.dots || "") }));
// For a private link: a smaller copy with nothing hidden in it, or "" if that
// can't be done. The original is never used instead.
const web = async (data) => String((await run(data, ["--web"], (j) => j)).web || "");
module.exports = { looks, web };
