# Copia las capturas del catálogo de un cliente tapando su logo con una marca genérica ("tumarca."),
# para usarlas en los posts de brixx sin mostrar al cliente.
# python3 -I sin-marca.py <repo>/public/material/video-nueve/catalogo <trabajo>/cap
import sys
from PIL import Image, ImageDraw, ImageFont
src, dst = sys.argv[1], sys.argv[2]
F = '/usr/share/fonts/opentype/inter/Inter-Black.otf'
# archivo, caja del logo (x0, y0, x1, y1), alto de letra
CAJAS = {'m-min-largo.jpg': ((30, 34, 166, 96), 31), 'm-cart.jpg': ((30, 28, 166, 88), 31), 'd-may.jpg': ((72, 22, 262, 64), 24)}
for nombre, ((x0, y0, x1, y1), tam) in CAJAS.items():
    im = Image.open(f'{src}/{nombre}').convert('RGB'); d = ImageDraw.Draw(im)
    fondo = im.getpixel((x1 + 4, y0 + 2)) if nombre != 'd-may.jpg' else im.getpixel((x0 - 6, y0 + 4))
    d.rectangle((x0, y0, x1, y1), fill=fondo)
    f = ImageFont.truetype(F, tam); txt = 'tumarca'
    tinta = (20, 20, 20) if sum(fondo) > 450 else (30, 30, 30)
    cy = (y0 + y1) // 2
    d.text((x0 + 8, cy), txt, font=f, fill=tinta, anchor='lm')
    w = d.textlength(txt, font=f); r = tam // 7
    d.ellipse((x0 + 10 + w, cy + tam * 0.18 - r, x0 + 10 + w + 2 * r, cy + tam * 0.18 + r), fill=(45, 97, 254))
    im.save(f'{dst}/cat-{nombre}', quality=92)
