#!/usr/bin/env python3
"""Rehace kit/ con lo que hace falta de una copia de cauliflowermossgrape/idrive7-apps (para pasar a una versión nueva).

   python tools/trae_kit.py ../kit
"""
import os
import shutil
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COPIAR = ['runtime', 'platform', 'localization', 'tools/build.py', 'tools/localize.py', 'tools/locale-revisions.json',
          'tools/pack_data.py', 'tools/oapgen']


def fuera(carpeta, nombres):
    """Lo que solo usan otros idiomas o el lector de averías: 27 MB que no hacen falta."""
    quitar = {n for n in nombres if n == '__pycache__' or n.startswith('diagnostic-')}
    if carpeta.replace('\\', '/').endswith('kit/localization/fonts'):
        quitar |= {n for n in nombres if n != 'es'}
    return quitar


def main(origen):
    if not os.path.isfile(os.path.join(origen, 'kit', 'tools', 'build.py')):
        raise SystemExit(origen + ' no es una copia de idrive7-apps')
    destino = os.path.join(RAIZ, 'kit')
    shutil.rmtree(destino, ignore_errors=True)
    os.makedirs(os.path.join(destino, 'tools'))
    shutil.copy(os.path.join(origen, 'LICENSE'), os.path.join(destino, 'LICENSE'))
    for p in COPIAR:
        de, a = os.path.join(origen, 'kit', p), os.path.join(destino, p)
        if os.path.isdir(de):
            shutil.copytree(de, a, ignore=fuera)
        else:
            shutil.copy(de, a)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
