#!/usr/bin/env python3
"""Arma el video "navegando" con lo que grabó grabar-navegando-tienda.cjs: cada cuadro de la página con la barra de estado
arriba y la de Safari abajo (o la franja del teclado), los tramos simulados a pantalla completa y los toques del dedo
(círculos como los de "Mostrar toques" del iPhone). Saca un MP4 vertical sin audio.

python3 componer-navegando.py <carpeta de la grabación> <carpeta con estado.png, safari.png y tec.png> <salida.mp4>
(las barras salen de tienda-drip/barras.html, capturadas a la misma escala que la grabación)
"""
import json, subprocess, sys
from PIL import Image, ImageDraw

carpeta, barras, salida = sys.argv[1:4]
linea = json.load(open(f'{carpeta}/linea.json'))
fps = linea['fps']
estado = Image.open(f'{barras}/estado.png').convert('RGB')
safari = Image.open(f'{barras}/safari.png').convert('RGB')
tec = Image.open(f'{barras}/tec.png').convert('RGB')
esc = estado.width / 390
W, H = estado.width, round(844 * esc)
ANCHO, ALTO = 1080, round(H * 1080 / W / 2) * 2


def tipo_de(f):
    for tr in linea['tramos']:
        if tr['a'] <= f < tr['b']:
            return tr['tipo']
    return 'pag'


def teclado_arriba(s):
    arriba = False
    for e in linea['teclado']:
        if s >= e['t'] + 0.13:
            arriba = e['arriba']
    return arriba


def toque(s):
    """El toque a la vista en el segundo s: el más reciente, que se desvanece en 0,28 s"""
    vis = [x for x in linea['toques'] if x['t'] - 0.08 <= s <= x['t'] + 0.28]
    if not vis:
        return None
    x = max(vis, key=lambda v: v['t'] if v['t'] <= s + 0.04 else -1)
    a = 1 if s <= x['t'] else 1 - (s - x['t']) / 0.28
    return x['x'], x['y'], a


ff = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-',
                       '-vf', f'scale={ANCHO}:{ALTO}:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p',
                       '-movflags', '+faststart', salida], stdin=subprocess.PIPE)
ultimo = {}
for f in range(linea['cuadros']):
    s = f / fps
    tipo = tipo_de(f)
    nombre = f'{carpeta}/{tipo}/{f:04d}.jpg'
    try:
        img = Image.open(nombre).convert('RGB'); ultimo[tipo] = img
    except FileNotFoundError:
        img = ultimo.get(tipo)
    if tipo == 'pag':
        lienzo = Image.new('RGB', (W, H), (0, 0, 0))
        lienzo.paste(estado, (0, 0)); lienzo.paste(img, (0, estado.height))
        lienzo.paste(tec if teclado_arriba(s) else safari, (0, H - safari.height))
    else:
        lienzo = img.copy()
    t = toque(s)
    if t:
        x, y, a = t
        capa = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(capa)
        r = 21 * esc
        d.ellipse([x * esc - r, y * esc - r, x * esc + r, y * esc + r], fill=(120, 120, 120, int(150 * a)), outline=(255, 255, 255, int(200 * a)), width=round(2 * esc))
        lienzo = Image.alpha_composite(lienzo.convert('RGBA'), capa).convert('RGB')
    ff.stdin.write(lienzo.tobytes())
ff.stdin.close(); ff.wait()
print('listo', salida, linea['cuadros'] / fps, 's')
