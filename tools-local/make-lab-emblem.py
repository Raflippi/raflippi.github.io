from PIL import Image, ImageDraw
import numpy as np

SRC = '/workspace/raflippi-homepage-lab-banner/assets/img/emblems/raf-lippi.webp'
OUT = '/workspace/raflippi-homepage-lab-banner/assets/img/emblems/raflippi-lab.webp'

src_img = Image.open(SRC).convert('RGB')
base = np.array(src_img).astype(int)
H, W = base.shape[:2]
r, g, b = base[..., 0], base[..., 1], base[..., 2]
yellow = (r > 215) & (g > 150) & (b < 90)

PALE = np.array([243, 206, 186])     # warm band, lab accent, quiet
GRAY = np.array([187, 188, 185])
INK = (18, 18, 18)
FIRE = (238, 72, 28)

out = base.copy()
out[yellow] = PALE
img = Image.fromarray(out.astype('uint8'))

# Original diagonal: centre ~286.5 at x=100, ~12.5 at x=2300. Vertical thickness ~18.
slope = (12.5 - 286.5) / (2300 - 100)
def line_c(x):
    return 286.5 + slope * (x - 100)
TH = 18.0

# Clear Raf's knot and its vertical strokes, keeping the band split at y=150.
x0, x1 = 1055, 1365
d = ImageDraw.Draw(img)
d.rectangle([x0, 0, x1, 149], fill=tuple(int(v) for v in PALE))
d.rectangle([x0, 150, x1, H - 1], fill=tuple(int(v) for v in GRAY))

S = 4
big = img.resize((W * S, H * S), Image.NEAREST)
d = ImageDraw.Draw(big)

cx, cy = 1200.0, line_c(1200)
scale = 6.0
def P(px, py):
    return ((cx + (px - 20) * scale) * S, (cy + (py - 19) * scale) * S)

# outline of the stacked mark, expanded by a margin, used to stop the diagonal cleanly
m = 0.9
halo = [(-m, 10 - m * 0.5), (20, -m * 1.0), (40 + m, 10 - m * 0.5),
        (40 + m, 28 + m * 0.6), (20, 38 + m * 1.0), (-m, 28 + m * 0.6)]

# diagonal across the cleared window, drawn first
d.line([((x0 - 40) * S, line_c(x0 - 40) * S), ((x1 + 40) * S, line_c(x1 + 40) * S)], fill=INK, width=int(round(TH * S)))

# knock out the diagonal behind the mark with the band colours, then draw the mark
mask = Image.new('L', big.size, 0)
ImageDraw.Draw(mask).polygon([P(x, y) for x, y in halo], fill=255)
band = Image.new('RGB', big.size, tuple(int(v) for v in PALE))
bd = ImageDraw.Draw(band)
bd.rectangle([0, 150 * S, W * S, H * S], fill=tuple(int(v) for v in GRAY))
big.paste(band, (0, 0), mask)

d = ImageDraw.Draw(big)
top = [(0, 10), (20, 0), (40, 10), (20, 20)]
mid = [(0, 15), (20, 25), (40, 15), (40, 20), (20, 30), (0, 20)]
bot = [(0, 24), (20, 34), (40, 24), (40, 28), (20, 38), (0, 28)]
d.polygon([P(x, y) for x, y in top], fill=(28, 27, 25))
d.polygon([P(x, y) for x, y in bot], fill=(28, 27, 25))
d.polygon([P(x, y) for x, y in mid], fill=FIRE)

img = big.resize((W, H), Image.LANCZOS)
img.save(OUT, 'WEBP', quality=92, method=6)

bg = Image.new('RGB', img.size, (244, 241, 235))
Image.blend(bg, img, 0.28).resize((1200, 150)).save('/workspace/raflippi-homepage-lab-banner/shots/lab-emblem-preview.png')
Image.blend(bg, img, 0.78).resize((1200, 150)).save('/workspace/raflippi-homepage-lab-banner/shots/lab-emblem-hover.png')
img.crop((1000, 0, 1420, 300)).resize((840, 600)).save('/workspace/raflippi-homepage-lab-banner/shots/lab-emblem-crop.png')
print('saved', OUT)
