"""Clean status bar for the site's screenshots: paint over the emulator's bar, draw 9:41, signal, Wi-Fi, battery.
Run from design/launch: python shots-app/clean.py [names...]  (default: every PNG in shots-app)."""
import glob, os, sys
from PIL import Image, ImageDraw, ImageFont

BG, INK = (13, 8, 8), (246, 236, 231)
FONT = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 42)


def clean(src, dst):
    im = Image.open(src).convert("RGB")
    W = im.width  # 1080
    d = ImageDraw.Draw(im)
    # fill each column with the colour just under the bar, so a glow behind it carries on without a seam
    band = im.crop((0, 78, W, 79)).resize((W, 76))
    im.paste(band, (0, 0))
    d.text((64, 38), "9:41", font=FONT, fill=INK, anchor="lm")
    d.ellipse((W / 2 - 17, 21, W / 2 + 17, 55), fill=(0, 0, 0))  # camera
    x, base = W - 250, 52  # signal: four rising bars
    for i in range(4):
        h = 12 + i * 7
        d.rounded_rectangle((x + i * 13, base - h, x + i * 13 + 8, base), 2, fill=INK)
    cx, cy = W - 157, 54  # wifi: three arcs and a dot
    for r in (30, 20):
        d.arc((cx - r, cy - r, cx + r, cy + r), 225, 315, fill=INK, width=6)
    d.pieslice((cx - 10, cy - 10, cx + 10, cy + 10), 225, 315, fill=INK)
    bx = W - 112  # battery, full
    d.rounded_rectangle((bx, 24, bx + 56, 52), 8, outline=INK, width=3)
    d.rounded_rectangle((bx + 6, 30, bx + 50, 46), 4, fill=INK)
    d.rounded_rectangle((bx + 59, 33, bx + 64, 43), 2, fill=INK)
    im.resize((540, 1200), Image.LANCZOS).save(dst, quality=84, method=6)


names = sys.argv[1:] or [os.path.basename(f)[:-4] for f in glob.glob("shots-app/*.png")]
for n in names:
    clean(f"shots-app/{n}.png", f"img/{n}.webp")
    print(n, os.path.getsize(f"img/{n}.webp"))
