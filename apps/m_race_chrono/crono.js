'use strict';
/**
 * crono.js - la página que se mira en pista: el tiempo, la diferencia y los sectores. No hay nada que tocar.
 *
 *   pinta(cv, tema, estado, { parado })     estado: Director.estado(); parado: hay una franja roja encima de la página
 */
const { texto, conTrazado, pieza, marco, colorDif, AMBAR, RAYA } = require('./pista');
const { tiempo, diferencia, sector } = require('./tiempos');
const { GRANDE } = require('./letras');
const medidas = require('./medidas');

// de dónde a dónde va cada cosa; con la franja roja (llega hasta y = 112), lo de arriba baja y encoge
const NORMAL = { titulo: 86, letraTitulo: 46, tiempo: 284, letraTiempo: 240, dif: 225, letraDif: 180, contra: 290, letraContra: 42 };
const PARADO = { titulo: 142, letraTitulo: 40, tiempo: 288, letraTiempo: 180, dif: 243, letraDif: 124, contra: 292, letraContra: 34 };
const SECTORES = { y: 312, alto: 92, hueco: 14, inclina: 26 };
const PIE = 492;
const CONTRA = { hoy: 'contra tu mejor de hoy', record: 'contra tu récord' }, MOTIVO = { boxes: 'Boxes', senal: 'Sin señal' };
const PARTE_TIEMPO = 0.55;                   // lo que ocupa el tiempo a lo ancho; el resto, la diferencia

/** Un tiempo que corre: cada cifra en su casilla, para que no baile. */
function cifras(cv, s, x, y, tam, color) {
    const f = { font: GRANDE, literal: true }, casilla = cv.textWidth('4', tam, f);          // el 4 es la más ancha
    return Array.from(s).reduce((px, c) => {
        const w = c >= '0' && c <= '9' ? casilla : cv.textWidth(c, tam, f);
        texto(cv, c, px + w / 2, y, tam, color, { grande: true, centro: true });
        return px + w;
    }, x);
}

/** El nombre en mayúsculas, menos la unidad de los aprendidos: «CIRCUITO NUEVO · 3,3 km». */
const enGrande = (nombre) => nombre.toUpperCase().replace(/(\d) KM\b/g, '$1 km');
const lugar = (e) => conTrazado(e.circuito, e.trazado).replace(e.circuito, enGrande(e.circuito));

function pintaSectores(cv, t, x, ancho, e) {
    const { y, alto, hueco, inclina } = SECTORES, w = (ancho - 2 * hueco + 2 * inclina) / 3;
    e.sectores.forEach((s, i) => {
        const sx = x + i * (w - inclina + hueco), color = colorDif(t, s.dif), dentro = sx + inclina + 18, fin = sx + w - inclina - 18;
        pieza(cv, sx, y, w, alto, t.track, inclina);
        const wd = s.dif === null ? 0 : texto(cv, diferencia(s.dif), fin, y + 64, 56, color, { der: true }) + 20;
        const wn = texto(cv, 'S' + (i + 1), dentro, y + 64, 38, t.dim) + 18;
        texto(cv, sector(s.ms), dentro + wn, y + 64, 66, s.ms === null ? t.dim : t.text, { ancho: fin - wd - dentro - wn });
    });
}

/** Abajo, tres tiempos en columnas: [rótulo, tiempo en letra, nota]. */
function pintaPie(cv, t, x, ancho, tres) {
    const w = ancho / 3;
    cv.fillRect(x, 424, ancho, 2, RAYA);
    tres.forEach(([rotulo, dice, nota], i) => {
        const px = x + i * w, wr = texto(cv, rotulo, px, PIE, 38, t.dim) + 20;
        const wt = texto(cv, dice, px + wr, PIE, 66, nota ? t.dim : t.text) + 16;
        if (nota) texto(cv, nota, px + wr + wt, PIE, 34, t.dim, { ancho: w - wr - wt - 20 });
    });
}

const mejores = (e) => [['Mejor de hoy', tiempo(e.mejorHoy)], ['Récord', tiempo(e.record)]].filter((m, i) => [e.mejorHoy, e.record][i] !== null);

function pintaVuelta(cv, t, x, ancho, e, m) {
    const c = e.cerrada, dif = c ? c.dif : e.dif, x2 = x + ancho * PARTE_TIEMPO, ancho2 = x + ancho - x2;
    texto(cv, lugar(e) + ' · vuelta ' + (c ? e.vuelta - 1 + ' terminada' : e.vuelta), x, m.titulo, m.letraTitulo, t.text, { ancho });
    cifras(cv, c ? tiempo(c.ms, c.aprox) : tiempo(e.ms), x, m.tiempo, m.letraTiempo, t.text);
    if (c && c.motivo) texto(cv, MOTIVO[c.motivo], x2, m.dif, m.letraDif * 0.75, AMBAR, { ancho: ancho2 });
    else texto(cv, diferencia(dif), x2, m.dif, m.letraDif, colorDif(t, dif), { grande: true, ancho: ancho2 });
    if (dif !== null && e.contra) texto(cv, CONTRA[e.contra], x2, m.contra, m.letraContra, t.dim, { ancho: ancho2 });
    pintaSectores(cv, t, x, ancho, e);
    const u = e.ultima;
    pintaPie(cv, t, x, ancho, (u ? [['Última', tiempo(u.ms, u.aprox), u.motivo && MOTIVO[u.motivo].toLowerCase()]] : []).concat(mejores(e)));
}

/** Todavía no hay vuelta: dónde estás y qué falta para que empiece. */
function pintaEspera(cv, t, x, ancho, e, m) {
    const hay = e.fase === 'esperando';
    texto(cv, hay ? lugar(e) : 'M RACE CHRONO', x, m.titulo, m.letraTitulo, t.dim, { ancho });
    texto(cv, hay ? 'Cruza la meta para empezar' : 'Sin circuito cerca', x, 262, 128, t.text, { ancho });
    const ayuda = { esperando: 'No hay que tocar nada', aprendiendo: 'Da una vuelta y lo aprendo', lejos: 'Al llegar a uno se pone en marcha sola' };
    texto(cv, ayuda[e.fase], x, 346, 56, t.dim, { ancho });
    if (hay) pintaPie(cv, t, x, ancho, mejores(e));
}

module.exports = function pinta(cv, t, e, o) {
    const { x, ancho } = medidas(cv.place), m = o && o.parado ? PARADO : NORMAL;
    marco(cv, t, 0, e);
    (e.fase === 'rodando' || e.fase === 'cerrada' ? pintaVuelta : pintaEspera)(cv, t, x, ancho, e, m);
    return cv;
};
