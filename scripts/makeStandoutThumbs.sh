#!/usr/bin/env bash
# Draws the picker pictures for the Stand out designs, from a made-up person.
# Needs weasyprint and pdftoppm. Usage: bash scripts/makeStandoutThumbs.sh
set -e; cd "$(dirname "$0")/.."; T=$(mktemp -d)
for id in $(node -p 'require("./lib/standout").STANDOUT_TEMPLATES.map(t=>t.id).join(" ")'); do
  node -e 'const{sanitizeForOutput:s}=require("./lib/sanitize");process.stdout.write(require("./lib/standout").renderStandout(s(require("./test/fixtures/standout-sample.json")),process.argv[1]))' "$id" | python3 scripts/render_pdf.py 2>/dev/null > "$T/a.pdf"
  pdftoppm -r 60 -f 1 -l 1 -scale-to-x 500 -scale-to-y 707 -png -singlefile "$T/a.pdf" "public/img/thumbs/$id"
done
