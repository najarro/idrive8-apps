#!/usr/bin/env python3
"""Compila una app de este repositorio en español. Lo ejecuta la pantalla del coche (mgu-repo.json).

Es kit/tools/build.py con dos diferencias: siempre en español, porque solo así van las letras con acento, y con la
versión tal como está en app.json. El kit le añade "-es.1" y la Store espera el paquete con la versión que ha leído.
"""
import os
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RAIZ, 'kit', 'tools'))
import localize  # noqa: E402
import build  # noqa: E402

localize.package_version = lambda version, language: version

if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('uso: compila.py <app>')
    build.build(sys.argv[1], 'es')
