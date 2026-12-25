'use strict';
/**
 * letras.js - la tipografía de la app, Barlow Condensed (letras/, con su licencia libre OFL; tools/hornea_letras.py).
 *
 *   cv.text('hola', x, y, 40, color, { font: TEXTO })      GRANDE: solo las cifras de los tiempos
 *
 * El kit busca sus letras por nombre en su carpeta; aquí se le añaden estas dos sin tocar sus archivos.
 */
const path = require('path');
const zlib = require('zlib');
const fonts = require('./kit/fonts');
const carpeta = require('./kit/pack').open(path.join(__dirname, 'letras'));

const TEXTO = 'm_race_chrono_texto', GRANDE = 'm_race_chrono_grande';

function lee(nombre, archivo) {
    try {
        const j = carpeta.json(archivo), s = j.sizes[0];
        return Object.assign({}, s, { family: nombre, cacheKey: j.cacheKey, alpha: zlib.inflateSync(Buffer.from(s.alpha, 'base64')) });
    } catch (e) { return null; }
}
const mias = { [TEXTO]: lee(TEXTO, 'texto.json'), [GRANDE]: lee(GRANDE, 'grande.json') };

const delKit = fonts.get;
// si el archivo de letras no se puede leer, las del kit: la pantalla dice lo mismo
fonts.get = (nombre, tam, texto) => mias[nombre] || delKit(nombre in mias ? 'bold' : nombre, tam, texto);

module.exports = { TEXTO, GRANDE };
