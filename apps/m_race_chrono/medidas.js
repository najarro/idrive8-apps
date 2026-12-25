'use strict';
/**
 * medidas.js - de dónde a dónde se dibuja a lo ancho, en px de la página del kit (1600 x 520).
 *
 * El kit nació para iDrive 7. En la pantalla de iDrive 8, más alargada, centra esa página y le sobra sitio a los lados:
 * ahí también se puede dibujar (y tocar).
 *
 * lugar: cv.place, dónde pone el kit la página en la pantalla; null si la dibuja la propia pantalla de BMW.
 */
const PAGINA = 1600, MARGEN = 40;

module.exports = function medidas(lugar) {
    const sobra = lugar && lugar.full ? Math.max(0, Math.floor(Math.min(lugar.ox, lugar.w - lugar.ox - PAGINA * lugar.scale) / lugar.scale)) : 0;
    return { x: MARGEN - sobra, ancho: PAGINA - 2 * MARGEN + 2 * sobra };
};
