'use strict';
/**
 * ajustes.js - la página de Ajustes: todos los valores a la vista, a todo el ancho, y cada uno se cambia con un toque.
 *
 *   ajustes(delKit, settings, lugar, version)      la hoja que abre display.openSheet (kit/sheet.js explica sus funciones)
 *
 * delKit es la hoja que habría abierto el kit. Sus filas propias (parar todas las apps, historial, registro en QR) se
 * siguen usando: aquí solo se dibujan de otra forma. El historial también; la página del QR es la del kit, tal cual.
 */
const { withAlpha } = require('./kit/canvas');
const { THEMES } = require('./kit/themes');
const { CLAVES, NOMBRE, AJUSTE } = require('./estado');
const { texto, pieza } = require('./pista');
const medidas = require('./medidas');

const INCLINA = 15, HUECO = 12;

module.exports = function ajustes(delKit, settings, lugar, version) {
    let foco = -1, zonas = [];                      // foco: en qué botón está el mando (-1: aún no se ha usado)

    const pon = (clave, valor) => () => { if (settings.get(clave) !== valor) settings.set(clave, valor, 'user'); return null; };
    const historial = () => (delKit.child && delKit.child.title === 'Settings history' ? delKit.child : null);

    /** Un botón inclinado; encima(x, y, w, h) pinta lo que lleva. arriba: cuánto más se puede tocar por encima. */
    function boton(r, t, x, y, w, h, color, act, encima, arriba) {
        pieza(r, x, y, w, h, color, INCLINA);
        if (encima) encima(x, y, w, h);
        if (zonas.length === foco) r.polyline([[x + INCLINA - 6, y - 6], [x + w + 8, y - 6], [x + w - INCLINA + 6, y + h + 6], [x - 8, y + h + 6], [x + INCLINA - 6, y - 6]], 4, t.text);
        zonas.push({ x, y: y - (arriba || 10), w, h: h + (arriba || 10) + 10, act });
    }
    const rotulo = (r, s, tam, color) => (x, y, w, h) => texto(r, s, x + w / 2, y + h / 2 + tam * 0.35, tam, color, { centro: true, traduce: true, ancho: w - 2 * INCLINA });
    /** Un nombre a la izquierda y, a la derecha, lo que dice. */
    const linea = (r, t, nombre, dice, tam, color) => (x, y, w, h) => {
        const b = y + h / 2 + tam * 0.35, wd = texto(r, dice, x + w - 34, b, tam * 0.85, t.text, { der: true, traduce: true, ancho: w * 0.5 });
        texto(r, nombre, x + 34, b, tam, color, { traduce: true, ancho: w - wd - 100 });
    };

    function dibuja(r, t) {
        const { x, ancho } = medidas(lugar()), w1 = ancho * 0.545, x2 = x + ancho * 0.587, w2 = x + ancho - x2;
        /** Las opciones de un ajuste, una al lado de otra: pinta(opcion, elegida) -> [color, encima]. */
        const opciones = (clave, lista, bx, y, w, h, pinta, arriba) => {
            const paso = (w - INCLINA + HUECO) / lista.length;
            lista.forEach((o, i) => { const p = pinta(o, settings.get(clave) === o[0]); boton(r, t, bx + i * paso, y, paso - HUECO + INCLINA, h, p[0], pon(clave, o[0]), p[1], arriba); });
        };
        const chapa = (tam) => (o, si) => [si ? t.sel : t.track, rotulo(r, o[1], tam, si ? t.selText : t.text)];

        texto(r, 'Listo desde', x, 103, 38, t.dim);
        CLAVES.forEach((k, i) => {
            const y = 118 + i * 131, clave = AJUSTE[k];
            texto(r, NOMBRE[k], x, y + 47, 45, t.text);
            texto(r, settings.display(clave), x + w1, y + 47, 45, t.cold, { der: true });
            opciones(clave, settings.item(clave).steps.map((v) => [v, String(v)]), x, y + 60, w1, 52, chapa(36), 14);
        });

        texto(r, 'Datos de demostración', x2, 103, 38, t.dim);
        texto(r, 'Versión ' + version, x + ancho, 103, 32, t.dim, { der: true });
        opciones('demo', settings.item('demo').options, x2, 121, w2, 58, chapa(38));
        texto(r, 'Color', x2, 239, 38, t.dim);
        opciones('theme', settings.item('theme').options, x2, 255, w2, 58, (o, si) => [THEMES[o[0]].accent,
            (bx, y, w, h) => { if (si) r.fillRect(bx, y + h + 8, w - INCLINA, 5, t.text); }]);

        // las filas del kit, por su nombre en inglés: el texto que se ve sale traducido
        const filas = delKit.rows(), fila = (nombre) => filas.findIndex((f) => f.label === nombre);
        const abre = (i) => () => { delKit.focus = i; const v = delKit.choose(); if (delKit.child) foco = Math.min(foco, 0); return v; };
        const paso = (w2 - INCLINA + HUECO) / 2;
        ['Settings history', 'QR log'].forEach((nombre, j) => {
            if (fila(nombre) >= 0) boton(r, t, x2 + j * paso, 355, paso - HUECO + INCLINA, 58, t.track, abre(fila(nombre)), rotulo(r, nombre, 36, t.text));
        });
        const parar = fila('Stop all');
        if (parar >= 0) boton(r, t, x2, 441, w2, 62, withAlpha(t.crit, 0.26), abre(parar), linea(r, t, 'Stop all', filas[parar].value, 38, t.crit));
    }

    /** El historial: los 10 últimos cambios en dos columnas. Se vuelve a como estaba antes de uno con dos toques. */
    function dibujaHistorial(r, t, h) {
        const { x, ancho } = medidas(lugar()), filas = h.rows(), w = (ancho - 42) / 2;
        const elige = (i) => () => { h.focus = i; return h.choose(); };
        const wt = texto(r, 'Settings history', x, 103, 45, t.text, { traduce: true });
        texto(r, filas.length > 1 ? 'Toca un cambio para volver a como estaba antes' : 'Todavía no hay cambios', x + wt + 40, 103, 34, t.dim);
        boton(r, t, x + ancho - 590, 62, 340, 56, filas[0].on ? t.sel : t.track, elige(0), rotulo(r, filas[0].label, 36, filas[0].on ? t.selText : t.text));
        boton(r, t, x + ancho - 237, 62, 237, 56, t.track, () => delKit.back(), rotulo(r, 'Volver', 36, t.text));
        filas.slice(1).forEach((f, i) => {
            // f.color: ya se ha tocado una vez, y pide la segunda
            boton(r, t, x + Math.floor(i / 5) * (w + 42), 142 + i % 5 * 75, w, 58, f.color ? withAlpha(t.crit, 0.4) : t.track, elige(i + 1), linea(r, t, f.label, f.color ? f.value : '', 34, t.text), 8);
        });
    }

    const fuera = () => delKit.child && !historial();       // la página del QR: manda ella
    return {
        title: delKit.title, settings: true, onClose: delKit.onClose,
        draw(r, t) {
            if (fuera()) return delKit.draw(r, t);
            zonas = [];
            r.clear(t.bg);
            if (historial()) dibujaHistorial(r, t, historial()); else dibuja(r, t);
            return zonas;
        },
        move(d) { if (fuera()) delKit.move(d); else foco = foco < 0 ? 0 : Math.max(0, Math.min(zonas.length - 1, foco + d)); },
        press: () => (fuera() ? delKit.press() : zonas[foco] ? zonas[foco].act() : null),
        back: () => (delKit.child ? delKit.back() : 'close'),
        top: () => (fuera() ? delKit.top() : foco <= 0),
        scroll(dy) { if (fuera()) delKit.scroll(dy); },
        release() { if (fuera()) delKit.release(); },
    };
};
