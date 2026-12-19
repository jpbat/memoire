# Gera os ícones da app "Memórias" (web/): azul do dashboard, com um marcador (bookmark) branco.
#   python src/make-icons.py
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / 'web'
BLUE, WHITE, DOT = (37, 125, 224), (255, 255, 255), (255, 196, 61)


def draw(size, maskable=False):
    s = 4  # supersampling
    W = size * s
    im = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if maskable:
        d.rectangle([0, 0, W, W], fill=BLUE)
        k = 0.62  # glyph inside the ~80% safe zone
    else:
        d.rounded_rectangle([0, 0, W - 1, W - 1], radius=int(W * 0.22), fill=BLUE)
        k = 0.78
    g = W * k
    x0, y0 = (W - g * 0.62) / 2, (W - g) / 2 + g * 0.02
    w, h = g * 0.62, g * 0.9
    # bookmark: rectangle with a V notch at the bottom
    d.polygon([(x0, y0), (x0 + w, y0), (x0 + w, y0 + h), (x0 + w / 2, y0 + h * 0.74), (x0, y0 + h)], fill=WHITE)
    r = w * 0.17  # a yellow dot: "guardado"
    cx, cy = x0 + w / 2, y0 + h * 0.34
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=DOT)
    return im.resize((size, size), Image.LANCZOS)


OUT.mkdir(exist_ok=True)
draw(192).save(OUT / 'icon-192.png')
draw(512).save(OUT / 'icon-512.png')
draw(512, maskable=True).save(OUT / 'icon-maskable.png')
draw(180, maskable=True).convert('RGB').save(OUT / 'apple-touch-icon.png')  # iOS rounds the corners itself
draw(64).save(OUT / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
print('ícones em', OUT)
