'use strict';
/**
 * pista.js - el estilo de la app: colores, piezas inclinadas y cabecera. El mismo de Panel M2.
 *
 *   texto(cv, s, x, y, tam, color, { der, centro, ancho, grande })   ancho: si no cabe, letra más pequeña; devuelve su ancho
 *   corto(cv, s, x, y, tam, color, ancho)                            como texto, pero si no cabe ni encogido lo corta
 *   conTrazado(nombre, trazado)                                      «Jarama · 3,9 km»
 *   pieza(cv, x, y, w, h, color, inclina)                            un rectángulo inclinado; w incluye la inclinación
 *   marco(cv, t, cual, { senal, prueba, demo })                      borra y pone la cabecera, en la pestaña cual
 *   colorDif(t, ms)                                                  verde si se gana, rojo si se pierde
 */
const G = require('./kit/gauges');
const { CREDIT } = require('./kit/credits');
const { THEMES } = require('./kit/themes');
const { TEXTO, GRANDE } = require('./letras');
const { diferencia } = require('./tiempos');
const medidas = require('./medidas');

const HIELO = '#62c8ff', ROJO = '#ff4438', VERDE = '#2fd27a', AMBAR = '#ffb224', RAYA = '#2a303b';
const PESTANAS = ['Crono', 'Vueltas'], ALTO_FRANJA = 38;        // la franja, cuando va en la página (la pantalla de BMW)

/* los colores que se eligen en Ajustes (app.json, "theme"); el resto lo usan las páginas del kit */
const BASE = Object.assign({}, THEMES.m_tricolour, { bg: '#000000', text: '#ffffff', dim: '#8d96a5', track: '#1c222d', cold: HIELO, crit: ROJO });
const tema = (name, c, mas) => Object.assign({}, BASE, { name, accent: c, sel: c, bar: c, selText: '#ffffff' }, mas);
THEMES.azul = tema('Azul', '#2f6bff');
THEMES.rojo = tema('Rojo', '#e5322d');
THEMES.verde = tema('Verde', '#17b978', { selText: '#04140c' });
THEMES.plata = tema('Plata', '#b9c4d6', { selText: '#10141b' });

function texto(cv, s, x, y, tam, color, o) {
    o = o || {};
    const f = { font: o.grande ? GRANDE : TEXTO, literal: !o.traduce };
    if (o.ancho) tam *= Math.min(1, o.ancho / cv.textWidth(s, tam, f));
    f.align = o.der ? 'right' : o.centro ? 'center' : 'left';
    return cv.text(s, x, y, tam, color, f);
}

/** Un texto que puede ser largo, como un error: encoge hasta poder leerse y, si ni así cabe, se corta. */
const LEGIBLE = 26;
function corto(cv, s, x, y, tam, color, ancho) {
    const cabe = (q) => cv.textWidth(q, LEGIBLE, { font: TEXTO, literal: true }) <= ancho;
    let q = s;
    while (!cabe(q)) q = q.slice(0, -2) + '…';
    return texto(cv, q, x, y, tam, color, { ancho });
}

/** «Jarama · 3,9 km»; sin repetirlo si el nombre ya lo dice. */
const conTrazado = (nombre, trazado) => (trazado && nombre.indexOf(trazado) < 0 ? nombre + ' · ' + trazado : nombre);

function pieza(cv, x, y, w, h, color, inclina) {
    cv.quad([[x + inclina, y], [x + w, y], [x + w - inclina, y + h], [x, y + h]], color);
}

/** El color sale de lo que se lee: si pone «0,0», ni verde ni rojo. */
function colorDif(t, ms) {
    if (ms === null) return t.dim;
    const signo = diferencia(ms)[0];
    return signo === '−' ? VERDE : signo === '+' ? ROJO : t.text;
}

const senal = (t, s) => (s === 'bien' ? ['GPS bien', t.text] : s === 'flojo' ? ['GPS flojo', AMBAR] : ['Sin GPS', ROJO]);

/**
 * Las pestañas a la izquierda y cómo va el GPS a la derecha, en una franja de alto h. margen: el de la página.
 * Devuelve dónde acaba; deja en cv.tabRects dónde se toca cada pestaña, como la del kit.
 */
function cabecera(cv, t, x, y, w, h, margen, pestanas, sel, avisos) {
    const u = h / 80, base = (tam) => y + h / 2 + tam * 0.35;
    cv.fillRect(x, y, w, h, t.bg);
    let px = x + margen;
    cv.tabRects = [];
    pestanas.forEach((p, i) => {
        const pw = cv.textWidth(p, 46 * u, { font: TEXTO }) + 92 * u;
        if (i === sel) pieza(cv, px, y + 8 * u, pw, 64 * u, t.sel, 21 * u);
        texto(cv, p, px + pw / 2, base(46 * u), 46 * u, i === sel ? t.selText : t.dim, { centro: true, traduce: true });
        cv.tabRects.push({ i, x: px, y, w: pw, h });
        px += pw + 16 * u;
    });
    (avisos || []).forEach((a) => { px += 20 * u; px += texto(cv, a.text, px, base(36 * u), 36 * u, t.text); });
    const [dice, color] = senal(t, cabecera.senal);
    texto(cv, dice, x + w - margen, base(50 * u), 50 * u, color, { der: true });
    return x + w;
}
cabecera.senal = null;

// con la pantalla completa, la franja la pinta el kit llamando a G.header, en píxeles de la pantalla
const MARGEN_PX = 57;
G.header = (cv, t, x, y, w, h, titulo, pestanas, sel, avisos) => cabecera(cv, t, x, y, w, h, MARGEN_PX, pestanas || [], sel, avisos);

function marco(cv, t, cual, e) {
    const avisos = [e.prueba && 'PRUEBA', e.demo && 'DEMO'].filter(Boolean).map((text) => ({ text }));
    cv.clear(t.bg);
    cabecera.senal = e.senal;
    if (cv.chrome) G.frame(cv, t, PESTANAS, cual, avisos);       // la franja la pide luego el kit
    // si la dibuja la pantalla de BMW, la franja va en la página; a la derecha, la firma de la traducción
    else cabecera(cv, t, 0, 0, cv.w - 96 - cv.textWidth(CREDIT, 12), ALTO_FRANJA, medidas(cv.place).x, PESTANAS, cual, avisos);
}

module.exports = { texto, corto, conTrazado, pieza, marco, cabecera, colorDif, HIELO, ROJO, VERDE, AMBAR, RAYA };
