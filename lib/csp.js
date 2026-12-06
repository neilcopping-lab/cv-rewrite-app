// Content security policy, in watch mode (security check, 6 Dec 2026).
//
// The policy lists the only places the pages may load scripts, styles, fonts,
// pictures and connections from. In watch mode ("report only") the browser
// blocks nothing: it just reports anything that breaks the list to
// /csp-report. We keep a short tally of those reports, so after a week we can
// see whether the list is right before switching it on for real.
//
// To switch it on: set CSP_ENFORCE=on in Render (no code change needed).
// See the tally at /admin/csp?key=ADMIN_KEY.
const fs = require("fs");
const path = require("path");

const POLICY = [
  "default-src 'self'",
  // Savri counts visits; 'wasm-unsafe-eval' lets the photo background tool
  // (MediaPipe, served from /vendor/selfie) run its WebAssembly.
  "script-src 'self' https://savri.io 'wasm-unsafe-eval'",
  // Inline style attributes are used across the pages, so they stay allowed.
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self' https://savri.io",
  // The PDF preview shows in a frame from this site, sometimes from a blob.
  "frame-src 'self' blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
  "form-action 'self' https://checkout.stripe.com",
  "report-uri /csp-report",
  "report-to csp",
].join("; ");

const enforcing = () => String(process.env.CSP_ENFORCE || "").toLowerCase() === "on";

// The headers for every response: the full list, either enforced or in watch
// mode. The small enforced policy (framing, plugins, base address) set by
// server.js stays on in both cases.
function headers(res) {
  res.setHeader("Reporting-Endpoints", 'csp="/csp-report"');
  res.setHeader(enforcing() ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only", POLICY);
}

// ---------- the tally of reports ----------
const KEEP = 300;
let file = null;
function setDir(dir) { file = path.join(dir, "csp-reports.json"); }
function load() { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch (_) { return { since: new Date().toISOString(), items: [] }; } }
const clean = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").slice(0, n);
// Only the address's origin and path are kept, never its query string, so no
// sign-in link or personal detail ends up in the tally.
const strip = (u) => { const s = clean(u, 400); try { const x = new URL(s); return `${x.origin}${x.pathname}`; } catch (_) { return s.split("?")[0]; } };

// Accepts both report formats: the older {"csp-report": {...}} and the
// newer Reporting API list [{type: "csp-violation", body: {...}}].
function record(body) {
  if (!file) return 0;
  const list = Array.isArray(body) ? body.filter((r) => r && r.type === "csp-violation").map((r) => r.body || {}) : body && body["csp-report"] ? [body["csp-report"]] : [];
  if (!list.length) return 0;
  const d = load();
  for (const r of list.slice(0, 20)) {
    const directive = clean(r["effective-directive"] || r.effectiveDirective || r["violated-directive"] || r.violatedDirective, 60);
    const blocked = strip(r["blocked-uri"] || r.blockedURL || r.blockedUri);
    const page = strip(r["document-uri"] || r.documentURL || r.documentUri);
    const where = clean(r["source-file"] || r.sourceFile ? `${strip(r["source-file"] || r.sourceFile)}:${r["line-number"] || r.lineNumber || ""}` : "", 300);
    const key = `${directive}|${blocked}|${page}`;
    const hit = d.items.find((x) => x.key === key);
    if (hit) { hit.count++; hit.last = new Date().toISOString(); }
    else d.items.push({ key, directive, blocked, page, where, sample: clean(r["script-sample"] || r.sample, 80), count: 1, first: new Date().toISOString(), last: new Date().toISOString() });
  }
  d.items.sort((a, b) => b.last.localeCompare(a.last));
  d.items = d.items.slice(0, KEEP);
  try { fs.writeFileSync(file, JSON.stringify(d)); } catch (_) {}
  return list.length;
}
function summary() { const d = load(); return { since: d.since, enforcing: enforcing(), policy: POLICY, items: d.items.sort((a, b) => b.count - a.count) }; }

module.exports = { POLICY, headers, enforcing, setDir, record, summary };
