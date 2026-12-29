'use strict';
/**
 * cara.js - el dibujo: M clásico, fondo negro, números y marcas blancos, aguja roja.
 *
 *   cara()                       la esfera sin aguja ni marcha, del tamaño de medidas.DIBUJO
 *   aguja()                      { cv, px, py }    apuntando a las 12; (px, py), el punto sobre el que gira
 *   carta()                      la carta de ajuste, a la mitad de tamaño que el lienzo del cuadro
 *   casilla(x, y)                en qué casilla de la carta cae ese punto del lienzo
 *   pintaCara / pintaAguja / pintaMarcha(cv, cx, cy, k, ...)       las piezas, a escala k, para la pantalla central
 */
const { Canvas } = require('./kit/canvas');
const { TEXTO, MARCHA } = require('./letras');
const M = require('./medidas');
const { angulo, RPM_MAX, ROJO_DESDE } = require('./reglas');
const { base } = require('./tipos');

const NEGRO = '#000000', BLANCO = '#ffffff', GRIS = '#8d96a5', ROJO = '#e8261c';
const ARO = ['#4b525e', '#15181d'], BUJE = ['#0c0e12', '#2a303b'], AGUJA = ['#b3130b', '#ff3a2e'];
const FRANJAS = ['#62c8ff', '#2f4bd8', '#ff3a2e'];           // las tres barras inclinadas, como en Panel M2
const RAD = Math.PI / 180;

const MARCA = { grande: [196, 229, 7], chica: [212, 229, 3] };       // de qué radio a cuál, y su grosor
const PASO_CHICA = 200, PASO_GRANDE = 1000;
const NUMERO = { r: 168, tam: 50 };
const AGUJA_R = [M.BUJE + 5, 214], AGUJA_ANCHO = [5, 1.5];           // de la base a la punta; medio ancho en cada una

/** El punto a esa distancia del centro y con ese giro desde las 12. */
const punto = (cx, cy, r, grados) => [cx + Math.sin(grados * RAD) * r, cy - Math.cos(grados * RAD) * r];

function marca(cv, cx, cy, k, grados, [r0, r1, ancho], color) {
    const [a, b] = [r0, r1].map((r) => punto(cx, cy, r * k, grados));
    cv.line(a[0], a[1], b[0], b[1], ancho * k, color);
}

function pintaEscala(cv, cx, cy, k) {
    const color = (rpm) => (rpm >= ROJO_DESDE ? ROJO : BLANCO);
    cv.arc(cx, cy, 219 * k, 229 * k, angulo(ROJO_DESDE), angulo(RPM_MAX), ROJO);
    for (let rpm = 0; rpm <= RPM_MAX; rpm += PASO_CHICA) {
        const g = angulo(rpm), grande = rpm % PASO_GRANDE === 0;
        marca(cv, cx, cy, k, g, grande ? MARCA.grande : MARCA.chica, color(rpm));
        if (!grande) continue;
        const [x, y] = punto(cx, cy, NUMERO.r * k, g);
        cv.text(String(rpm / PASO_GRANDE), x, y + NUMERO.tam * 0.35 * k, NUMERO.tam * k, color(rpm), { font: TEXTO, align: 'center', literal: true });
    }
}

function pintaFranjas(cv, cx, cy, k) {
    const w = 15 * k, h = 20 * k, inclina = 7 * k, y = cy + 132 * k;
    FRANJAS.forEach((c, i) => { const x = cx + (i - 1) * (w + 3 * k) - w / 2; cv.quad([[x + inclina, y], [x + w + inclina, y], [x + w, y + h], [x, y + h]], c); });
}

function pintaCara(cv, cx, cy, k) {
    cv.circle(cx, cy, M.RADIO * k - 1, NEGRO);
    cv.arc(cx, cy, (M.RADIO - 5) * k, M.RADIO * k - 1, 0, 360, ARO[0]);
    cv.arc(cx, cy, (M.RADIO - 8) * k, (M.RADIO - 5) * k, 0, 360, ARO[1]);
    pintaEscala(cv, cx, cy, k);
    cv.circle(cx, cy, (M.BUJE - 2) * k, BUJE[0]);
    cv.arc(cx, cy, (M.BUJE - 4) * k, (M.BUJE - 2) * k, 0, 360, BUJE[1]);
    pintaFranjas(cv, cx, cy, k);
    cv.text('×1000 rpm', cx, cy + 184 * k, 25 * k, GRIS, { font: TEXTO, align: 'center', literal: true });
}

function pintaAguja(cv, cx, cy, k, grados) {
    const [r0, r1] = AGUJA_R, [a0, a1] = AGUJA_ANCHO, c = Math.cos(grados * RAD), s = Math.sin(grados * RAD);
    // de (hacia un lado, hacia la punta) al sitio que toca con ese giro
    const pon = (lado, r) => [cx + (lado * c + r * s) * k, cy + (lado * s - r * c) * k];
    cv.quad([pon(-a0, r0), pon(-a1, r1), pon(a1, r1), pon(a0, r0)], AGUJA[0]);
    cv.quad([pon(-a0, r0), pon(-a1, r1), pon(0, r1), pon(0, r0)], AGUJA[1]);
}

function pintaMarcha(cv, cx, cy, k, marcha) {
    const { tam, h } = M.MARCHA;
    cv.text(marcha, cx, cy + (base(h, tam) - h / 2) * k, tam * k, BLANCO, { font: MARCHA, align: 'center', literal: true });
}

function cara() {
    const cv = new Canvas(M.DIBUJO.w, M.DIBUJO.h);
    pintaCara(cv, M.CENTRO.x - M.DIBUJO.x, M.CENTRO.y - M.DIBUJO.y, 1);
    return cv;
}

function aguja() {
    const medio = AGUJA_ANCHO[0] + 3, alto = AGUJA_R[1] + 4, cv = new Canvas(2 * medio, alto);
    pintaAguja(cv, medio, alto, 1, 0);
    return { cv, px: medio, py: alto };
}

/* ---------------- la carta de ajuste ---------------- */
const CASILLA = 112, MITAD = 0.5;            // px del lienzo: 20 casillas a lo ancho y 8 a lo alto, justas
const COLUMNAS = 'ABCDEFGHIJKLMNOPQRST';
const CARTA = { fondo: ['#10141b', '#1b222d'], raya: '#56606f', texto: '#ffffff', chico: '#aab3c0', normal: '#62c8ff', m: '#ffb224', dibujo: '#2fd27a' };

const casilla = (x, y) => COLUMNAS[Math.floor(x / CASILLA)] + (Math.floor(y / CASILLA) + 1);

function recuadro(cv, z, grueso, color) {
    const [x, y, w, h] = [z.x, z.y, z.w, z.h].map((n) => n * MITAD);
    [[x, y, w, grueso], [x, y + h - grueso, w, grueso], [x, y, grueso, h], [x + w - grueso, y, grueso, h]].forEach((r) => cv.fillRect(r[0], r[1], r[2], r[3], color));
}

function pintaCasilla(cv, x, y) {
    const lado = CASILLA * MITAD, px = x * MITAD, py = y * MITAD, centro = { font: TEXTO, align: 'center', literal: true };
    cv.fillRect(px, py, lado, lado, CARTA.fondo[(x / CASILLA + y / CASILLA) % 2]);
    cv.fillRect(px, py, lado, 1, CARTA.raya); cv.fillRect(px, py, 1, lado, CARTA.raya);
    cv.text(casilla(x, y), px + lado / 2, py + 32, 27, CARTA.texto, centro);
    cv.text(x + ',' + y, px + lado / 2, py + 48, 14, CARTA.chico, centro);
}

function carta() {
    const cv = new Canvas(M.LIENZO.w * MITAD, M.LIENZO.h * MITAD);
    for (let y = 0; y < M.LIENZO.h; y += CASILLA) for (let x = 0; x < M.LIENZO.w; x += CASILLA) pintaCasilla(cv, x, y);
    recuadro(cv, M.SEGURA.normal, 2, CARTA.normal);
    recuadro(cv, M.SEGURA.m, 2, CARTA.m);
    recuadro(cv, M.DIBUJO, 2, CARTA.dibujo);
    cv.arc(M.CENTRO.x * MITAD, M.CENTRO.y * MITAD, M.RADIO * MITAD - 2, M.RADIO * MITAD, 0, 360, CARTA.dibujo);
    return cv;
}

module.exports = { cara, aguja, carta, casilla, pintaCara, pintaAguja, pintaMarcha };
