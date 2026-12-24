'use strict';
/**
 * panel.js - la pantalla principal: el aviso, el turbo y las tres temperaturas (el mapa va en la cabecera).
 *
 *   pinta(cv, tema, estado)     estado: el que prepara main.js
 */
const G = require('./kit/gauges');
const { CREDIT } = require('./kit/credits');
const { CALIENTE, NOMBRE } = require('./estado');
const { texto, tramos, cabecera, VERDE, VERDE_APAGADO, RAYA } = require('./pista');
const { GRANDE } = require('./letras');
const medidas = require('./medidas');

const TURBO_MAX = 2.5, HUECO = 42;
// con todas las apps paradas, el kit pone una franja roja encima de la página, hasta aquí: el aviso y el turbo la esquivan
const FRANJA = 112;

const colorDe = (t, e) => (e === 'listo' ? VERDE : e === 'frio' ? t.cold : e === 'caliente' ? t.crit : t.dim);
const bares = (v) => (G.isNum(v) ? v.toFixed(2).replace('-0.00', '0.00').replace('.', ',') : '--');
const grados = (n) => (n === 1 ? 'falta 1°' : 'faltan ' + n + '°');

function pintaAviso(cv, t, x, w, s) {
    const c = colorDe(t, s.aviso.estado), p = s.aviso.palabra;
    // cuanto más larga la palabra, más pequeña; siempre centrada en su franja
    const max = s.parado ? 108 : 172, medio = s.parado ? 170 : 148;
    const tam = Math.min(max, max * w / cv.textWidth(p, max, { font: GRANDE, literal: true }));
    texto(cv, p, x, medio + tam * 0.35, tam, c, { grande: true });
    const min = s.minutos ? (s.minutos === 1 ? 'un minuto' : 'unos ' + s.minutos + ' min') : '';
    const wm = min ? texto(cv, min, x + w, 268, 44, c, { der: true }) + 30 : 0;
    texto(cv, [s.aviso.motivo, s.aviso.nota].filter(Boolean).join(' · '), x, 268, 44, t.text, { ancho: w - wm });
}

function pintaTurbo(cv, t, x, w, s) {
    const hay = G.isNum(s.turbo), de = (v) => G.clamp(v / TURBO_MAX, 0, 1) * 50;
    const y = s.parado ? 208 : 97;
    if (!s.parado) texto(cv, 'Turbo', x, y, 40, t.dim);
    const wm = texto(cv, 'máx. ' + bares(s.maxima), x + w, y, 42, G.isNum(s.maxima) ? t.text : t.dim, { der: true });
    if (s.toque && s.maxima && !s.parado) texto(cv, 'toca para borrar', x + w - wm - 30, y, 34, t.dim, { der: true });
    const wn = texto(cv, bares(s.turbo), x, 208, 120, hay ? t.text : t.dim, { grande: true });
    texto(cv, s.parado ? 'bar de turbo' : 'bar', x + wn + 18, 208, 42, t.dim);
    const hasta = hay ? de(s.turbo) : 0, pico = s.maxima ? Math.min(49, Math.floor(de(s.maxima))) : -1;
    tramos(cv, x, 224, w, 44, 50, (i) => (i === pico ? t.pico : i + 0.5 <= hasta ? t.bar : t.track));
    const desde = s.parado ? FRANJA : 52;
    if (s.toque) cv.target(x - 12, desde, w + 24, 280 - desde, s.toque, 'turbo', 6);
}

function pintaTemp(cv, t, x, w, c) {
    const hay = G.isNum(c.valor), col = colorDe(t, c.estado), quema = CALIENTE[c.clave];
    cv.fillRect(x, 308, w, 2, RAYA);
    texto(cv, NOMBRE[c.clave], x, 354, 40, t.dim);
    const wn = texto(cv, hay ? Math.round(c.valor) + '°' : '--', x, 471, 134, hay ? t.text : t.dim, { grande: true });
    const dice = { sindato: 'sin dato', frio: grados(Math.max(1, c.listo - Math.round(c.valor))), listo: c.clave === 'caja' ? 'lista' : 'listo', caliente: 'demasiado caliente' };
    texto(cv, dice[c.estado], x + w, 471, 42, col, { der: true, ancho: w - wn - 20 });
    // de 0 al límite donde quema; en verde apagado, la zona buena
    const n = 36, valor = hay ? c.valor : 0;
    tramos(cv, x, 485, w, 25, n, (i) => { const g = (i + 0.5) / n * quema; return g <= valor ? col : g >= c.listo ? VERDE_APAGADO : t.track; });
}

module.exports = function pinta(cv, t, s) {
    const { x, ancho } = medidas(cv.place), avisos = s.demo ? [{ text: 'DEMO' }] : [];
    cv.clear(t.bg);
    cabecera.mapa = s.mapa;
    if (cv.chrome) G.frame(cv, t, ['Panel'], 0, avisos);        // la franja la pide luego el kit (pista.js)
    // si la dibuja la pantalla de BMW, la franja va en la página; a la derecha, la firma de la traducción
    else cabecera(cv, t, 0, 0, cv.w - 96 - cv.textWidth(CREDIT, 12), 38, x, ['Panel'], 0, avisos);
    const w1 = ancho * 0.43, x2 = x + ancho * 0.485, w3 = (ancho - 2 * HUECO) / 3;
    pintaAviso(cv, t, x, w1, s);
    pintaTurbo(cv, t, x2, x + ancho - x2, s);
    s.temps.forEach((c, i) => pintaTemp(cv, t, x + i * (w3 + HUECO), w3, c));
    return cv;
};
