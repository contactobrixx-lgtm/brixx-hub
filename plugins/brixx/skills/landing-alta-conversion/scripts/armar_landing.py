#!/usr/bin/env python3
"""Arma una landing de alta conversión (skill `landing-alta-conversion` de brixx).

Uso:
  python3 -I armar_landing.py config.json salida.html [--final] [--url-base https://brixx-hub.vercel.app/material]

- Lee el config (ver references/config.md), revisa que tenga lo que pide su objetivo y lo inyecta en assets/plantilla.html.
- Las imágenes y videos con ruta local (relativa al config) se copian a una carpeta con el nombre de la salida
  (salida.html -> salida/) y el HTML las pide con ruta relativa. Las URLs (http…) y rutas del sitio (/…) quedan igual.
- Con --final no arma nada si quedan ejemplos, precios tachados sin respaldo o una cuenta regresiva vencida:
  es lo que se corre antes de publicar.
"""
import argparse
import html
import json
import re
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

AQUI = Path(__file__).resolve().parent
PLANTILLA = AQUI.parent / 'assets' / 'plantilla.html'
OBJETIVOS = ('venta', 'suscripcion', 'recurso', 'portfolio')
NECESARIOS = {
    'venta': ['promesa', 'dolores', 'oferta', 'faq', 'cta_final'],
    'suscripcion': ['promesa', 'dolores', 'oferta', 'faq', 'cta_final'],
    'recurso': ['promesa', 'oferta', 'formulario', 'cta_final'],
    'portfolio': ['promesa', 'portfolio', 'oferta', 'cta_final'],
}
RECOMENDADOS = {
    'venta': ['inspiracion', 'como_funciona', 'validacion', 'beneficios', 'comparacion', 'garantia', 'testimonios'],
    'suscripcion': ['inspiracion', 'como_funciona', 'validacion', 'beneficios', 'garantia', 'testimonios'],
    'recurso': ['inspiracion', 'dolores', 'como_funciona', 'beneficios'],
    'portfolio': ['inspiracion', 'como_funciona', 'validacion', 'testimonios', 'faq'],
}
CLAVES_MEDIO = {'src', 'imagen', 'mockup', 'logo', 'foto', 'captura', 'poster'}
EXT_MEDIO = re.compile(r'\.(jpe?g|png|webp|gif|svg|avif|mp4|webm|mov)$', re.I)


def avisos_y_errores(c, final):
    errores, avisos = [], []
    obj = c.get('objetivo')
    if obj not in OBJETIVOS:
        errores.append(f'objetivo tiene que ser uno de {", ".join(OBJETIVOS)} (vino {obj!r})')
        return errores, avisos
    if not (c.get('marca') or {}).get('nombre'):
        errores.append('falta marca.nombre')
    for k in NECESARIOS[obj]:
        if not c.get(k):
            errores.append(f'falta el bloque "{k}", que es obligatorio para objetivo {obj}')
    for k in RECOMENDADOS[obj]:
        if not c.get(k):
            avisos.append(f'sin bloque "{k}" (recomendado para {obj}): la página va a convertir menos')
    o = c.get('oferta') or {}
    if obj == 'venta' and not o.get('precio'):
        errores.append('oferta.precio vacío en una landing de venta')
    if obj in ('venta', 'suscripcion') and not (o.get('boton') or {}).get('url'):
        (errores if final else avisos).append('oferta.boton.url vacío: el botón de compra no lleva al checkout')
    if o.get('precio_antes') and not o.get('precio_antes_real'):
        (errores if final else avisos).append('oferta.precio_antes sin oferta.precio_antes_real: el precio tachado tiene que ser uno al que se vendió de verdad (decí cuál y hasta cuándo)')
    u = c.get('urgencia') or {}
    if u:
        if u.get('tipo') not in ('fecha', 'cupos', 'texto'):
            errores.append('urgencia.tipo tiene que ser fecha, cupos o texto (no hay contadores que se reinician)')
        if u.get('tipo') == 'fecha':
            try:
                fin = datetime.fromisoformat(str(u.get('fin')).replace('Z', '+00:00'))
                if fin.tzinfo is None:
                    fin = fin.replace(tzinfo=timezone.utc)
                if fin <= datetime.now(timezone.utc):
                    (errores if final else avisos).append('urgencia.fin ya pasó: actualizala o sacá la urgencia')
            except Exception:
                errores.append('urgencia.fin no es una fecha ISO (ej. 2027-01-15T23:59:00-03:00)')
        if u.get('tipo') == 'cupos' and not (u.get('total') and u.get('quedan') is not None):
            errores.append('urgencia de cupos sin total y quedan reales')
    ejemplos = []
    for bloque, lista in (('testimonios', 'items'), ('validacion', 'resultados'), ('portfolio', 'trabajos')):
        for i, x in enumerate((c.get(bloque) or {}).get(lista) or []):
            if x.get('ejemplo'):
                ejemplos.append(f'{bloque}.{lista}[{i}]')
    if ejemplos:
        (errores if final else avisos).append('quedan ejemplos (llevan la etiqueta "Ejemplo" en la página) en ' + ', '.join(ejemplos) + ': reemplazalos por testimonios, resultados o trabajos reales antes de publicar')
    f = c.get('formulario') or {}
    if f and (f.get('accion') or {}).get('tipo') not in ('whatsapp', 'webhook', 'url', None):
        errores.append('formulario.accion.tipo tiene que ser whatsapp, webhook o url')
    if obj == 'recurso' and f and not (f.get('accion') or {}).get('destino'):
        (errores if final else avisos).append('formulario sin accion.destino: los datos no se guardan en ningún lado')
    if obj == 'portfolio' and not (o.get('boton') or {}).get('url'):
        (errores if final else avisos).append('oferta.boton.url vacío: el botón de contacto no lleva a ningún lado (WhatsApp, Calendly…)')
    return errores, avisos


def copiar_medios(c, base, carpeta, prefijo):
    copiados = {}

    def mover(valor):
        if not isinstance(valor, str) or not valor or valor.startswith(('http://', 'https://', '/', 'data:', '#')):
            return valor
        if not EXT_MEDIO.search(valor):
            return valor
        origen = (base / valor).resolve()
        if not origen.is_file():
            print(f'  ! no encuentro {valor} (queda el recuadro con el nombre)', file=sys.stderr)
            return ''
        if origen not in copiados:
            carpeta.mkdir(parents=True, exist_ok=True)
            nombre = re.sub(r'[^a-z0-9._-]+', '-', origen.name.lower())
            destino = carpeta / nombre
            n = 1
            while destino.exists() and destino.resolve() != origen:
                destino = carpeta / f'{destino.stem}-{n}{destino.suffix}'
                n += 1
            if destino.resolve() != origen:
                shutil.copyfile(origen, destino)
            copiados[origen] = f'{prefijo}/{destino.name}'
        return copiados[origen]

    def recorrer(x):
        if isinstance(x, dict):
            return {k: (mover(v) if k in CLAVES_MEDIO and isinstance(v, str) else recorrer(v)) for k, v in x.items()}
        if isinstance(x, list):
            return [recorrer(v) for v in x]
        return x

    return recorrer(c), len(copiados)


def fuentes(c):
    t = ((c.get('marca') or {}).get('tipografia') or {})
    familias = []
    for nombre, pesos in ((t.get('titulos') or 'Bricolage Grotesque', '600;700;800'), (t.get('texto') or 'Figtree', '400;600;700')):
        if nombre not in [f for f, _ in familias]:
            familias.append((nombre, pesos))
    q = '&'.join('family=' + f.replace(' ', '+') + ':wght@' + p for f, p in familias)
    return f'<link rel="stylesheet" href="https://fonts.googleapis.com/css2?{q}&display=swap">'


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('config')
    ap.add_argument('salida')
    ap.add_argument('--final', action='store_true', help='falla si queda algo que no se puede publicar')
    ap.add_argument('--url-base', default='', help='URL pública de la carpeta donde queda la salida (para la imagen al compartir)')
    a = ap.parse_args()

    ruta = Path(a.config).resolve()
    c = json.loads(ruta.read_text(encoding='utf-8'))
    errores, avisos = avisos_y_errores(c, a.final)
    for x in avisos:
        print('  · ' + x, file=sys.stderr)
    if errores:
        for x in errores:
            print('  ✕ ' + x, file=sys.stderr)
        sys.exit(1)

    salida = Path(a.salida).resolve()
    carpeta = salida.with_suffix('')
    c, n = copiar_medios(c, ruta.parent, carpeta, carpeta.name)

    seo = c.get('seo') or {}
    marca = c.get('marca') or {}
    titulo = seo.get('titulo') or re.sub(r'\*', '', (c.get('promesa') or {}).get('titulo', marca.get('nombre', '')))
    desc = seo.get('descripcion') or re.sub(r'\*', '', (c.get('promesa') or {}).get('bajada', ''))
    og = seo.get('imagen') or (c.get('promesa') or {}).get('imagen') or ''
    if og and not og.startswith('http') and a.url_base:
        og = a.url_base.rstrip('/') + '/' + og.lstrip('/')

    datos = json.dumps(c, ensure_ascii=False).replace('</', '<\\/')
    p = PLANTILLA.read_text(encoding='utf-8')
    p = (p.replace('{{TITULO}}', html.escape(titulo))
          .replace('{{DESCRIPCION}}', html.escape(desc[:300]))
          .replace('{{OG_IMAGEN}}', html.escape(og))
          .replace('{{COLOR_TEMA}}', html.escape((marca.get('colores') or {}).get('fondo', '#faf8f4')))
          .replace('{{FUENTES}}', fuentes(c))
          .replace('/*__CONFIG__*/null', datos))
    if '{{' in p:
        sys.exit('  ✕ quedó un marcador sin reemplazar en la plantilla')
    salida.parent.mkdir(parents=True, exist_ok=True)
    salida.write_text(p, encoding='utf-8')
    print(f'Listo: {salida} ({len(p) // 1024} KB) · {n} archivos en {carpeta.name}/ · {len(avisos)} avisos')


if __name__ == '__main__':
    main()
