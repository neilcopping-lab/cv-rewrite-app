// ─── HTML → PDF via weasyprint ──────────────────────────────────────────────
// The "designer" templates (lib/htmlDesigner.js) are real HTML/CSS, so we
// render them with weasyprint (installed in the Docker image; see Dockerfile).
// Node shells out to scripts/render_pdf.py: HTML in on stdin, PDF out on stdout.
const { spawn, execSync } = require("child_process");
const path = require("path");
const { enqueue } = require("./renderQueue");
const TIMEOUT_MS = +(process.env.PDF_TIMEOUT_MS || 90000);

const PY = process.env.PYTHON_BIN || "python3";
const SCRIPT = path.join(__dirname, "..", "scripts", "render_pdf.py");

// Queued with the LibreOffice renders (see lib/renderQueue.js) so only one
// heavy PDF job runs at a time, and killed if it hangs.
function renderPdf(html) {
  return enqueue(() => renderPdfNow(html));
}
function renderPdfNow(html) {
  return new Promise((resolve, reject) => {
    let p;
    try { p = spawn(PY, [SCRIPT]); }
    catch (e) { return reject(new Error("Could not start the PDF renderer: " + e.message)); }
    const killer = setTimeout(() => { try { p.kill("SIGKILL"); } catch (_) {} }, TIMEOUT_MS);
    p.on("close", () => clearTimeout(killer));
    const out = [], err = [];
    p.on("error", (e) => reject(new Error("PDF renderer not available: " + e.message)));
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => err.push(d));
    p.on("close", (code) => {
      const buf = Buffer.concat(out);
      if (code === 0 && buf.length) {
        const m = /FILL:([\d.,]+)/.exec(Buffer.concat(err).toString());
        if (m) buf.pageFill = m[1].split(",").map(Number); // how full each page is
        return resolve(buf);
      }
      reject(new Error("PDF render failed" + (err.length ? ": " + Buffer.concat(err).toString().slice(0, 600) : "")));
    });
    p.stdin.on("error", () => {}); // ignore EPIPE if the child died early
    p.stdin.write(html);
    p.stdin.end();
  });
}

// Is weasyprint importable? Used by /health and to decide fallbacks.
// Checked once and remembered: importing weasyprint takes a second or two, and
// doing it on every health check and preview blocked the whole server while it
// ran (29 Nov 2026).
let _avail;
function available() {
  if (_avail !== undefined) return _avail;
  try { execSync(`${PY} -c "import weasyprint"`, { stdio: "ignore" }); _avail = true; }
  catch (_) { _avail = false; }
  return _avail;
}

module.exports = { renderPdf, available };
