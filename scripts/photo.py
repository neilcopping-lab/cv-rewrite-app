#!/usr/bin/env python3
# Two looks for a person's photo, for the Stand out designs that want one:
# plain black and white (No Synergy), and photocopied dots (The Fanzine).
# Reads the picture on stdin, writes JSON with both to stdout. Nothing is
# saved, and it's only ever the picture the person gave us.
import base64, io, json, sys
from PIL import Image, ImageDraw, ImageEnhance, ImageOps
Image.MAX_IMAGE_PIXELS = 40_000_000

def b64(im, kind, **kw):
    out = io.BytesIO(); im.save(out, kind, **kw)
    return base64.b64encode(out.getvalue()).decode()

src = ImageOps.exif_transpose(Image.open(io.BytesIO(sys.stdin.buffer.read())))
if src.mode in ("RGBA", "LA", "P"):
    src = src.convert("RGBA"); bg = Image.new("RGBA", src.size, "white"); bg.alpha_composite(src); src = bg
# A clean copy for a web page: smaller, and redrawn so nothing hidden in the file
# (where and when it was taken, for one) goes with it.
if "--web" in sys.argv:
    web = src.convert("RGB"); web.thumbnail((900, 900))
    print(json.dumps({"web": b64(Image.frombytes("RGB", web.size, web.tobytes()), "JPEG", quality=84)})); sys.exit()
im = src.convert("L"); im.thumbnail((900, 900))
im = ImageOps.autocontrast(im, cutoff=1)
mono = b64(ImageEnhance.Contrast(im).enhance(1.12), "JPEG", quality=86)

# Dots: bigger where it's darker, every other row shifted half a step.
w, h = im.size; n = 78; k = 14
cols = n if w <= h else round(n * w / h); rows = round(cols * h / w)
px = ImageEnhance.Contrast(ImageOps.autocontrast(im, cutoff=2)).enhance(1.3).resize((cols, rows), Image.LANCZOS).load()
dots = Image.new("L", (cols * k, rows * k), 255); d = ImageDraw.Draw(dots)
for y in range(rows):
    for x in range(cols):
        r = (1 - px[x, y] / 255) ** 0.62 * k * 0.74
        if r > 1:
            cx = x * k + k / 2 + (k / 2 if y % 2 else 0); cy = y * k + k / 2
            d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=18)
dots.thumbnail((900, 900), Image.LANCZOS)
print(json.dumps({"mono": mono, "dots": b64(dots.quantize(8), "PNG")}))
