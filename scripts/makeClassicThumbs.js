// Draws the picker pictures for the Word and designer designs from a made-up
// person, never a real CV: these pictures are public. Needs LibreOffice,
// WeasyPrint and pdftoppm. Usage: node scripts/makeClassicThumbs.js
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const { designs } = require("../lib/designs"), { buildDocx } = require("../lib/docxExport"), { docxToPdf } = require("../lib/pdfExport");
const { DESIGNER_TEMPLATES, renderDesignerHtml } = require("../lib/htmlDesigner"), { renderPdf } = require("../lib/htmlToPdf");
const { sanitizeForOutput } = require("../lib/sanitize"), sample = require("../test/fixtures/standout-sample.json");
const cv = () => sanitizeForOutput(JSON.parse(JSON.stringify(sample)));
const out = path.join(__dirname, "..", "public", "img", "thumbs"), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "thumbs-"));
const draw = (id, pdf) => {
  const f = path.join(tmp, id + ".pdf"); fs.writeFileSync(f, pdf);
  execFileSync("pdftoppm", ["-r", "110", "-f", "1", "-l", "1", "-scale-to-x", "500", "-scale-to-y", "707", "-png", "-singlefile", f, path.join(out, id)]);
};
(async () => {
  for (const d of DESIGNER_TEMPLATES) draw(d.id, await renderPdf(renderDesignerHtml(cv(), d.id)));
  for (const d of designs) draw(d.id, await docxToPdf(await buildDocx(cv(), d, { ats: false })));
  console.log("Drew", DESIGNER_TEMPLATES.length + designs.length, "pictures");
})().catch((e) => { console.error(e); process.exit(1); });
