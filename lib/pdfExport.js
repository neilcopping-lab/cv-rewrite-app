// PDF export rides on the docx (Section 12): rather than a second rendering
// pipeline, we convert the generated .docx straight to PDF. Uses LibreOffice
// headless via libreoffice-convert. On Render, add the LibreOffice buildpack
// (or apt: libreoffice-writer). Falls back with a clear error if unavailable.
const { enqueue } = require("./renderQueue");
let libre;
try { libre = require("libreoffice-convert"); } catch (_) { libre = null; }

// A stuck LibreOffice is killed after this long so it can't hold the queue.
const TIMEOUT_MS = +(process.env.PDF_TIMEOUT_MS || 90000);

function docxToPdf(docxBuffer) {
  if (!libre) return Promise.reject(new Error("libreoffice-convert not installed"));
  return enqueue(() => new Promise((resolve, reject) => {
    const opts = { execOptions: { timeout: TIMEOUT_MS, killSignal: "SIGKILL" } };
    libre.convertWithOptions(docxBuffer, ".pdf", undefined, opts, (err, done) => {
      if (err) reject(err);
      else resolve(done);
    });
  }));
}

// Is a working soffice binary present? Used by /health and render tests.
// Checked once: it can't change while the server runs, and running a shell
// command on every request slowed the health check and every preview.
let _libre;
function libreAvailable() {
  if (_libre !== undefined) return _libre;
  const { execSync } = require("child_process");
  try { execSync("which soffice || which libreoffice", { stdio: "ignore" }); _libre = true; }
  catch (_) { _libre = false; }
  return _libre;
}

module.exports = { docxToPdf, libreAvailable };
