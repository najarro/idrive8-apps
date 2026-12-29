'use strict';
/**
 * medidas.js - sitios y tamaños en el lienzo del centro del cuadro, en px desde arriba a la izquierda.
 *
 * El cuadro enseña una parte distinta del lienzo en cada vista y no dice cuál está puesta: hay un solo dibujo, que cabe
 * entero en las dos. Las zonas las midió otro dueño en su M2 G87 (docs/superpowers/specs/2026-12-29-esfera-m2-design.md).
 */
const LIENZO = { w: 2240, h: 896 };
const SEGURA = { normal: { x: 805, y: 125, w: 630, h: 570 }, m: { x: 814, y: 170, w: 612, h: 527 } };
const DADA = { normal: { x: 336, y: 0, w: 1568, h: 896 }, m: { x: 785, y: 170, w: 670, h: 527 } };

const DIBUJO = { x: 814, y: 215, w: 612, h: 480 };
const CENTRO = { x: 1120, y: 455 }, RADIO = 240;
const BUJE = 104;                            // el radio del círculo de la marcha: la aguja empieza fuera de él
const MARCHA = { tam: 190, w: 200, h: 150 }; // el tamaño de la letra, y el ancho y el alto de su línea, centrada en la esfera

module.exports = { LIENZO, SEGURA, DADA, DIBUJO, CENTRO, RADIO, BUJE, MARCHA };
