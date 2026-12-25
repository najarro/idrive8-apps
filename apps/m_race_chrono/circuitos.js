'use strict';
/**
 * circuitos.js - los circuitos que la app conoce de fábrica (datos/circuitos.json) y cuáles hay cerca.
 *
 *   lista(avisa)                 los de la lista, ya revisados
 *   revisa(entradas, avisa)      deja fuera las rotas o repetidas y dice cuáles
 *   cercanos(circuitos, lugar)   los que tienen la meta a menos de 3 km, el más cercano primero. Uno aprendido puede ser más
 *                                grande: guarda en radio los metros de la meta a su punto más lejano
 *
 * Las metas están medidas sobre la foto aérea del IGN; datos/DATOS.txt dice de dónde sale todo.
 */
const path = require('path');
const datos = require('./kit/pack').open(path.join(__dirname, 'datos'));
const { distancia } = require('./geo');

const CERCA_M = 3000, FUERA_M = 1000, RADIO_MAX_M = 25000;

const esNumero = (x, desde, hasta) => typeof x === 'number' && x >= desde && x <= hasta;

/** Lo que le pasa a esa entrada, o null si está bien. */
function fallo(c, vistos) {
    if (!c || typeof c.id !== 'string' || !c.id) return 'no tiene id';
    if (vistos.indexOf(c.id) >= 0) return 'está repetida';
    if (typeof c.nombre !== 'string' || !c.nombre) return 'no tiene nombre';
    if (!esNumero(c.lat, -90, 90) || !esNumero(c.lon, -180, 180)) return 'no está en ningún sitio';
    if (c.radio !== undefined && !esNumero(c.radio, 0, RADIO_MAX_M)) return 'tiene un tamaño imposible';
    return esNumero(c.rumbo, 0, 359.999) ? null : 'tiene un rumbo imposible';
}

function revisa(entradas, avisa) {
    if (!Array.isArray(entradas)) { avisa('La lista de circuitos no es una lista.'); return []; }
    return entradas.reduce((buenas, c, i) => {
        const mal = fallo(c, buenas.map((x) => x.id));
        if (!mal) return buenas.concat(c);
        avisa('Circuito ' + (c && c.id || 'número ' + (i + 1)) + ' fuera de la lista: ' + mal + '.');
        return buenas;
    }, []);
}

function lista(avisa) {
    return revisa(datos.json('circuitos.json'), avisa || (() => undefined)).map((c) => Object.assign({}, c, { deLaLista: true, prueba: false, creado: null }));
}

const alcance = (c) => Math.max(CERCA_M, (c.radio || 0) + FUERA_M);

function cercanos(circuitos, lugar) {
    return circuitos.map((c) => ({ c, m: distancia(c, lugar) })).filter((x) => x.m < alcance(x.c)).sort((a, b) => a.m - b.m).map((x) => x.c);
}

module.exports = { lista, revisa, cercanos };
