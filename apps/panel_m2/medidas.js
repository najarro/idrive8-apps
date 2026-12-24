'use strict';
/**
 * medidas.js - dónde van las tarjetas, en px de la página del kit (1600 x 520).
 *
 * El kit nació para iDrive 7. En la pantalla de iDrive 8, más alargada, centra esa página y le sobra sitio a los lados:
 * ahí también se puede dibujar (y tocar), así que las tarjetas lo ocupan.
 *
 * lugar: cv.place, dónde pone el kit la página en la pantalla; null si la dibuja la propia pantalla de BMW.
 */
const PAGINA = 1600, MARGEN = 24, ARRIBA = 44;
// a los lados, la firma de la traducción (display.js: a 97 px) queda encima de las tarjetas, no detrás del título
const ARRIBA_ANCHA = 54;

module.exports = function medidas(lugar) {
    const sobra = lugar && lugar.full ? Math.floor(Math.min(lugar.ox, lugar.w - lugar.ox - PAGINA * lugar.scale) / lugar.scale) : 0;
    if (!(sobra > 0)) return { x: MARGEN, y: ARRIBA, ancho: PAGINA - 2 * MARGEN };
    return { x: MARGEN - sobra, y: ARRIBA_ANCHA, ancho: PAGINA - 2 * MARGEN + 2 * sobra };
};
