'use strict';
/**
 * pantalla.js - una tabla con todas las fuentes y, arriba, cuál es la mejor.
 *
 *   pinta(cv, tema, estado, { aCero, qr })     estado: Sonda.estado(), con demo si los datos son inventados
 */
const G = require('./kit/gauges');
const { coma } = require('./sonda');

const PESTANAS = ['GPS', 'USB'];
const X = 40, ANCHO = 1520, FILA_Y = 146, FILA_H = 40, LETRA = 25;
const VERDE = '#2fd27a', RAYA = '#232a35', RESALTE = '#ffffff14';
// dónde acaba (derecha) o empieza (izquierda) cada columna
const COL = { situacion: 390, mensajes: 720, nuevas: 860, cada: 1115, detalle: 1140 };

const SITUACION = {
    llega: ['llega', VERDE], sinfix: ['llega sin posición', 'warn'], pregunta: ['solo si se le pregunta', 'warn'],
    quieta: ['no cambia', 'dim'], muda: ['no manda nada', 'dim'], espera: ['sin servicio', 'dim'], falta: ['no está en el coche', 'dim'],
};

/** Texto tal cual, sin pasar por la traducción del kit; o.ancho: si no cabe, letra más pequeña. */
function texto(cv, s, x, y, tam, color, o) {
    const f = { font: o && o.negrita ? 'bold' : 'label', literal: true, align: o && o.der ? 'right' : 'left' };
    return cv.text(s, x, y, o && o.ancho ? tam * Math.min(1, o.ancho / cv.textWidth(s, tam, f)) : tam, color, f);
}

function titular(e) {
    if (e.mejor) return 'La mejor: ' + e.mejor.nombre + ', ' + coma(e.mejor.nuevas.ritmo, 1) + ' posiciones por segundo';
    const hay = (s) => e.fuentes.some((f) => f.situacion === s);
    if (hay('llega')) return 'Llega posición. Conduce un poco para medir el ritmo';
    return hay('sinfix') ? 'Hay señal, pero todavía sin satélites' : 'Todavía no llega ninguna posición';
}

const detalle = (f) => [
    f.satelites !== null && f.satelites + ' sat.',
    f.hdop !== null && f.satelites !== null && 'HDOP ' + coma(f.hdop, 1),
    f.baile !== null && 'baila ' + f.baile + ' ms',
    f.kmh !== null && Math.round(f.kmh) + ' km/h',
].filter(Boolean).join(' · ');

function fila(cv, t, f, i, mejor) {
    const y = FILA_Y + i * FILA_H, base = y + 29, n = f.nuevas, [dice, color] = SITUACION[f.situacion];
    const viva = f.situacion === 'llega' || f.situacion === 'sinfix' || f.situacion === 'pregunta' || n.huecos > 0;
    const tinta = viva ? t.text : t.dim;
    if (mejor) cv.fillRect(X - 12, y + 1, ANCHO + 24, FILA_H - 1, RESALTE);
    cv.fillRect(X, y, ANCHO, 1, RAYA);
    texto(cv, f.nombre, X, base, LETRA, tinta, { ancho: COL.situacion - X - 20, negrita: mejor });
    texto(cv, dice, COL.situacion, base, LETRA, t[color] || color, { ancho: 250 });
    texto(cv, coma(f.mensajes.ritmo, 1), COL.mensajes, base, LETRA, tinta, { der: true });
    texto(cv, coma(n.ritmo, 1), COL.nuevas, base, LETRA, mejor ? VERDE : tinta, { der: true, negrita: mejor });
    if (n.huecos) texto(cv, [n.min, n.tipico, n.max].map(Math.round).join(' · '), COL.cada, base, LETRA, tinta, { der: true, ancho: COL.cada - COL.nuevas - 20 });
    const d = detalle(f);
    if (d) texto(cv, d, COL.detalle, base, LETRA, t.dim, { ancho: X + ANCHO - COL.detalle });
}

function pinta(cv, t, e, acciones) {
    cv.clear(t.bg);
    G.frame(cv, t, PESTANAS, 0, e.demo ? [{ text: 'DEMO' }] : []);
    const w = 240, x2 = X + ANCHO - w, x1 = x2 - w - 16;
    G.button(cv, t, x1, 56, w, 46, 'Resultado en QR', acciones.qr);
    G.button(cv, t, x2, 56, w, 46, 'Empezar de cero', acciones.aCero);
    texto(cv, titular(e), X, 92, 34, e.mejor ? t.text : t.dim, { negrita: true, ancho: (cv.own ? x1 : X + ANCHO) - X - 24 });

    const cabeza = (s, x, der) => texto(cv, s, x, 134, 19, t.dim, { der });
    cabeza('Fuente', X); cabeza('Estado', COL.situacion);
    cabeza('Mensajes/s', COL.mensajes, true); cabeza('Posiciones/s', COL.nuevas, true); cabeza('Cada (mín · típ · máx, ms)', COL.cada, true);
    cabeza('Detalle', COL.detalle);
    e.fuentes.forEach((f, i) => fila(cv, t, f, i, !!e.mejor && e.mejor.id === f.id));

    const coche = e.coche.kmh === null ? 'Sin velocidad del coche' : 'Coche a ' + Math.round(e.coche.kmh) + ' km/h';
    texto(cv, [coche, 'midiendo desde hace ' + (e.segundos < 120 ? e.segundos + ' s' : Math.round(e.segundos / 60) + ' min'),
        'las posiciones por segundo se miden en marcha: conduce y míralo al parar'].join(' · '), X, 496, 21, t.dim, { ancho: ANCHO });
    return cv;
}

module.exports = Object.assign(pinta, { SITUACION, PESTANAS, texto, X, ANCHO, VERDE, RAYA });
