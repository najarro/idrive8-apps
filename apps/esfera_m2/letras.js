'use strict';
/**
 * letras.js - la tipografía de la app, Barlow (letras/, con su licencia libre OFL).
 *
 *   cv.text('hola', x, y, 40, color, { font: TEXTO })      MARCHA: solo las cifras, P R N D y el guion de «sin dato»
 *
 * El kit busca sus letras por nombre en su carpeta; aquí se le añaden estas dos sin tocar sus archivos.
 * letras/marcha.json es el tamaño 300 de kit/runtime/fonts/gear_barlow.json: el kit solo lo deja en la app Redline.
 */
const path = require('path');
const zlib = require('zlib');
const fonts = require('./kit/fonts');
const carpeta = require('./kit/pack').open(path.join(__dirname, 'letras'));

const TEXTO = 'esfera_m2_texto', MARCHA = 'esfera_m2_marcha';
const GUION = 45, RAYA = 8212, SUBE = 15;    // el guion va a la altura de las minúsculas: se sube al centro de las cifras

function lee(nombre, archivo) {
    try {
        const j = carpeta.json(archivo), s = j.sizes[0];
        return Object.assign({}, s, { family: nombre, cacheKey: j.cacheKey, alpha: zlib.inflateSync(Buffer.from(s.alpha, 'base64')) });
    } catch (e) { return null; }
}

/** Con «—» dibujada como el guion, que es lo que trae esta letra. */
function conRaya(f) {
    if (!f || !f.glyphs[GUION]) return f;
    const [x, y, w, h, dx, dy, avance] = f.glyphs[GUION];
    return Object.assign({}, f, { glyphs: Object.assign({}, f.glyphs, { [RAYA]: [x, y, w, h, dx, dy - SUBE, avance] }) });
}
const mias = { [TEXTO]: lee(TEXTO, 'texto.json'), [MARCHA]: conRaya(lee(MARCHA, 'marcha.json')) };

const delKit = fonts.get;
// si el archivo de letras no se puede leer, las del kit: la pantalla dice lo mismo
fonts.get = (nombre, tam, texto) => mias[nombre] || delKit(nombre in mias ? 'bold' : nombre, tam, texto);

module.exports = { TEXTO, MARCHA };
