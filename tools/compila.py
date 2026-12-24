#!/usr/bin/env python3
"""Compila una app de este repositorio en español. Lo ejecuta la pantalla del coche (mgu-repo.json).

Es kit/tools/build.py con tres diferencias: siempre en español, porque solo así van las letras con acento; con las
frases de textos/es.json, que al español del kit le faltan; y con la versión tal como está en app.json. El kit le añade
"-es.1" y la Store espera el paquete con la versión que ha leído.

   compila.py <app> [--preview-only]     MGU_KIT=<carpeta>: otra copia del kit (la del emulador)
"""
import json
import os
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.environ.get('MGU_KIT') or os.path.join(RAIZ, 'kit'), 'tools'))
import localize  # noqa: E402

del_kit = localize.load_locale


def con_las_mias(idioma):
    frases = del_kit(idioma)
    if idioma == 'es':
        with open(os.path.join(RAIZ, 'textos', 'es.json'), encoding='utf-8') as f:
            frases.update(json.load(f))
    return frases


# antes de importar build, que se queda con las funciones que haya en localize
localize.load_locale = con_las_mias
localize.package_version = lambda version, language: version
import build  # noqa: E402

if __name__ == '__main__':
    apps = [a for a in sys.argv[1:] if a != '--preview-only']
    if len(apps) != 1:
        raise SystemExit('uso: compila.py <app>')
    build.build(apps[0], 'es', '--preview-only' in sys.argv)
