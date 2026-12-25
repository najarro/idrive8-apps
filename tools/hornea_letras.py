#!/usr/bin/env python3
"""Convierte la tipografía de una app en lo que sabe dibujar el coche: una imagen con todas las letras, por tamaño.

Es el formato de kit/tools/bake_fonts.py de idrive7-apps. El resultado va en el repositorio: el coche no ejecuta esto.
Necesita Pillow (https://pypi.org/project/pillow) y las letras de https://github.com/google/fonts/tree/main/ofl/barlowcondensed

   python tools/hornea_letras.py <carpeta con los .ttf> [carpeta donde está Pillow, si no está instalado]
"""
import base64
import hashlib
import json
import os
import sys
import zlib

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ANCHO = 1024
# un tamaño por letra: el coche lo reduce al que haga falta. Cada fila ocupa memoria que comparten todas las apps
TEXTO = ''.join(chr(c) for c in range(32, 127)) + '°·–—…×±ÁÉÍÓÚÜÑáéíóúüñ¿¡ºª«»›'
AVISOS = 'TODAVÍA NO LISTO DEMASIADO CALIENTE SIN DATOS'
LETRAS = {
    'panel_m2': [('texto', 'BarlowCondensed-SemiBold.ttf', 64, TEXTO),
                 ('grande', 'BarlowCondensed-BoldItalic.ttf', 220, AVISOS + '0123456789,-°')],
    'm_race_chrono': [('texto', 'BarlowCondensed-SemiBold.ttf', 64, TEXTO + '≈−'),
                      ('grande', 'BarlowCondensed-BoldItalic.ttf', 220, '0123456789:,.+−≈—')],
}


def hornea(ImageFont, Image, ImageDraw, ttf, tam, letras):
    f, fina = ImageFont.truetype(ttf, tam), ImageFont.truetype(ttf, tam * 16)
    dibujos = []
    for c in sorted(set(letras)):
        x0, y0, x1, y1 = f.getbbox(c, anchor='ls')
        im = None
        if x1 > x0 and y1 > y0:
            im = Image.new('L', (x1 - x0, y1 - y0), 0)
            ImageDraw.Draw(im).text((-x0, -y0), c, font=f, fill=255, anchor='ls')
        dibujos.append((c, im, x0, y0, round(fina.getlength(c) / 16, 2)))
    # en estantes, de la más alta a la más baja: así ocupan menos filas
    x = y = alto = 0
    sitio = {}
    for c, im, _, _, _ in sorted(dibujos, key=lambda d: -(d[1].height if d[1] else 0)):
        if im is None:
            sitio[c] = (0, 0, 0, 0)
            continue
        if x + im.width > ANCHO:
            x, y, alto = 0, y + alto + 1, 0
        sitio[c] = (x, y, im.width, im.height)
        x, alto = x + im.width + 1, max(alto, im.height)
    hoja = Image.new('L', (ANCHO, y + alto + 1), 0)
    letra = {}
    for c, im, x0, y0, avance in dibujos:
        if im is not None:
            hoja.paste(im, sitio[c][:2])
        letra[ord(c)] = list(sitio[c]) + [x0, y0, avance]
    sube, baja = f.getmetrics()
    return {'size': tam, 'ascent': sube, 'descent': baja, 'atlasW': ANCHO, 'atlasH': hoja.height,
            'alpha': base64.b64encode(zlib.compress(hoja.tobytes(), 9)).decode(), 'glyphs': letra}


def main(ttfs, pillow=None):
    if pillow:
        sys.path.insert(0, pillow)
    from PIL import Image, ImageDraw, ImageFont
    for app, familias in LETRAS.items():
        destino = os.path.join(RAIZ, 'apps', app, 'letras')
        os.makedirs(destino, exist_ok=True)
        for nombre, ttf, tam, letras in familias:
            t = hornea(ImageFont, Image, ImageDraw, os.path.join(ttfs, ttf), tam, letras)
            # la clave la distingue de las letras de otras apps, que comparten la memoria de la pantalla
            clave = hashlib.sha256(json.dumps(t).encode()).hexdigest()[:16]
            p = os.path.join(destino, nombre + '.json')
            with open(p, 'w', encoding='utf-8', newline='\n') as f:
                json.dump({'family': app + '_' + nombre, 'source': ttf, 'cacheKey': clave, 'sizes': [t]}, f, separators=(',', ':'))
                f.write('\n')
            print('%s/%s: %d letras a %d px, %d filas, %d KB' % (app, nombre, len(t['glyphs']), tam, t['atlasH'], os.path.getsize(p) // 1024))


if __name__ == '__main__':
    if len(sys.argv) not in (2, 3):
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
