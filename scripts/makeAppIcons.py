# The Comquat Job Seekers app icon. Same comquat as the other two apps (black for
# Recruiters, blue for the sales teams), on its own colour. Run: python3 scripts/makeAppIcons.py
import cairosvg, sys, os
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "public", "img")
LOOKS = {"pink": ("#FF86B2", "#E5266E", "#FFB3CF"), "yellow": ("#FFE45C", "#FFC400", "#FFF3A8"), "teal": ("#19B5A5", "#006E66", "#6FE0D3")}
def svg(look, size, r, scale=1.0):
    a, b, glow = LOOKS[look]
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 512 512"><defs>
<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>
<radialGradient id="h" cx=".5" cy=".6" r=".5"><stop offset="0" stop-color="{glow}" stop-opacity=".75"/><stop offset="1" stop-color="{glow}" stop-opacity="0"/></radialGradient>
<radialGradient id="f" cx=".4" cy=".34" r=".75"><stop offset="0" stop-color="#FFA63D"/><stop offset=".55" stop-color="#FF8A1F"/><stop offset="1" stop-color="#E56A0C"/></radialGradient>
<linearGradient id="l" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#1F6B45"/><stop offset="1" stop-color="#2F9160"/></linearGradient></defs>
<rect width="512" height="512" rx="{r}" fill="url(#g)"/><circle cx="256" cy="310" r="230" fill="url(#h)"/>
<g transform="translate(256 256) scale({scale}) translate(-256 -256)"><ellipse cx="250" cy="283" rx="149" ry="168" transform="rotate(-8 250 283)" fill="url(#f)"/>
<ellipse cx="193" cy="224" rx="29" ry="39" transform="rotate(16 193 224)" fill="#FFE3C2" opacity=".85"/><rect x="261" y="114" width="14" height="22" rx="5" fill="#1F6B45"/>
<path d="M275 127C306 78 366 54 425 70 404 116 338 133 275 127Z" fill="url(#l)"/><path d="M285 120C324 98 366 84 412 76" fill="none" stroke="#7CC79D" stroke-width="3" stroke-linecap="round"/></g></svg>'''
def make(look, name, size, r, scale=1.0): cairosvg.svg2png(bytestring=svg(look, size, r, scale).encode(), write_to=os.path.join(OUT, name), output_width=size, output_height=size)
if "--looks" in sys.argv:
    for k in LOOKS: make(k, f"look-{k}.png", 512, 100)
else:
    make("pink", "js-icon-192.png", 192, 100); make("pink", "js-icon-512.png", 512, 100)
    make("pink", "js-icon-maskable.png", 512, 0, .78); make("pink", "js-apple-touch.png", 180, 0, .92)
