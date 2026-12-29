'use strict';
/**
 * tipos.js - la letra de la marcha, en el formato que pide el programa que dibuja en el cuadro (ClusterRender.font()).
 *
 *   tipoMarcha() -> { w, h, pixels, line, glyphs }     una hoja con las letras ya a su tamaño, una detrás de otra
 */
const { Canvas } = require('./kit/canvas');
const { MARCHA } = require('./letras');
const medidas = require('./medidas');
const { SIN_DATO } = require('./reglas');

const LETRAS = 'PRND0123456789' + SIN_DATO, BLANCO = [255, 255, 255, 255];
const ALTO_MAYUSCULA = 0.703;                // de esta letra, en partes de su tamaño
const AIRE = 1;                              // px vacíos a cada lado, para que no se cuele la vecina

/** Dónde apoya la letra para que quede centrada en una línea de ese alto. */
const base = (alto, tam) => Math.round((alto + ALTO_MAYUSCULA * tam) / 2);

function tipoMarcha() {
    const { tam, h } = medidas.MARCHA, pluma = new Canvas(1, 1), letra = { font: MARCHA, literal: true };
    const anchos = LETRAS.split('').map((c) => Math.ceil(pluma.textWidth(c, tam, letra)));
    const w = anchos.reduce((n, a) => n + a + 2 * AIRE, 0), hoja = new Canvas(w, h), glyphs = [];
    LETRAS.split('').reduce((x, c, i) => {
        hoja.text(c, x + AIRE, base(h, tam), tam, BLANCO, letra);
        glyphs.push(c.codePointAt(0) + ':' + [x, 0, anchos[i] + 2 * AIRE, h, -AIRE, 0, anchos[i]].join(','));
        return x + anchos[i] + 2 * AIRE;
    }, 0);
    const pixels = Buffer.alloc(w * h);
    for (let i = 0; i < pixels.length; i++) pixels[i] = hoja.d[i * 4 + 3];
    return { w, h, pixels, line: h, glyphs: glyphs.join(' ') };
}

module.exports = { tipoMarcha, base, LETRAS };
