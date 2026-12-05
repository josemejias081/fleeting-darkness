"""
Genera public/og.png (1200×630), la imagen que muestran redes sociales y
mensajería al compartir un enlace del sitio. Usa las mismas fuentes y colores.

    python3 -I scripts/make-og.py
"""
import math
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
INK, INK2, RULE, PAPER, DIM, AMBER = "#0d1014", "#141921", "#2a313b", "#e9e4d8", "#9c978b", "#f2a93b"
serif = "node_modules/@fontsource-variable/newsreader/files/newsreader-latin-opsz-normal.woff2"
mono = "node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff"

img = Image.new("RGB", (W, H), INK)
d = ImageDraw.Draw(img)

# Retícula discreta y filete superior
for x in range(0, W, 60):
    d.line([(x, 0), (x, H)], fill="#11151b")
for y in range(0, H, 60):
    d.line([(0, y), (W, y)], fill="#11151b")
d.line([(72, 96), (W - 72, 96)], fill=PAPER, width=2)

# Eclipse: corona de rayos finos, disco solar y Luna desplazada
cx, cy, r = 880, 360, 150
for i in range(120):
    a = i / 120 * 2 * math.pi
    ln = r + 18 + (i * 37 % 11) * 4.5
    d.line([(cx + math.cos(a) * (r + 6), cy + math.sin(a) * (r + 6)), (cx + math.cos(a) * ln, cy + math.sin(a) * ln)], fill=AMBER, width=2)
d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=AMBER)
d.ellipse([cx - r + 6, cy - r - 5, cx + r + 6, cy + r - 5], fill=INK)
d.ellipse([cx - 250, cy - 250, cx + 250, cy + 250], outline=RULE, width=1)

d.text((72, 60), "01 — ALMANAQUE DEL CIELO · SKY ALMANAC", font=ImageFont.truetype(mono, 22), fill=AMBER)
title = ImageFont.truetype(serif, 104)
d.text((68, 170), "Fleeting", font=title, fill=PAPER)
d.text((68, 280), "Darkness", font=title, fill=PAPER)
sub = ImageFont.truetype(mono, 24)
for k, line in enumerate(["Eclipses · lluvias de estrellas", "conjunciones · planetario · noticias"]):
    d.text((72, 430 + k * 36), line, font=sub, fill=DIM)

img.save("public/og.png", optimize=True)
print("public/og.png")
