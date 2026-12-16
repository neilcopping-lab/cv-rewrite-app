#!/usr/bin/env python3
# Reads an HTML document on stdin, writes a PDF to stdout. Used by
# lib/htmlToPdf.js to render the "designer" CV templates via weasyprint.
# Also says on stderr how far down each page the words go ("FILL:1.00,0.62"),
# so we can tell people when a page has white space to use (lib/standards.js).
import sys

def lowest(box, floor):
    """The bottom of the lowest words or picture that end above `floor`."""
    low = 0
    kind = type(box).__name__
    if kind == "MarginBox":
        return 0
    if kind == "TextBox" or "Replaced" in kind:
        y = float(getattr(box, "position_y", 0) or 0) + float(getattr(box, "height", 0) or 0)
        low = y if y <= floor else floor
    for child in getattr(box, "children", []) or []:
        low = max(low, lowest(child, floor))
    return low

def fill(page):
    box = page._page_box
    top = float(box.margin_top)
    floor = top + float(box.height)
    return max(0.0, min(1.0, (lowest(box, floor) - top) / float(box.height)))

def main():
    html = sys.stdin.buffer.read().decode("utf-8", "replace")
    from weasyprint import HTML
    doc = HTML(string=html, base_url=".").render()
    sys.stdout.buffer.write(doc.write_pdf())
    sys.stdout.buffer.flush()
    try:
        sys.stderr.write("\nFILL:" + ",".join("%.2f" % fill(p) for p in doc.pages) + "\n")
    except Exception:
        pass  # only a hint: never let it stop a PDF

if __name__ == "__main__":
    main()
