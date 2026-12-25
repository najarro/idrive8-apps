'use strict';
// Lo que comparten las pruebas de M Race Chrono (test_crono_*.js).

const assert = require('assert');
const path = require('path');
const Module = require('module');

const RAIZ = path.join(__dirname, '..'), KIT = path.join(RAIZ, 'kit', 'runtime'), APP = path.join(RAIZ, 'apps', 'm_race_chrono');
const carga = Module._load;
// en el coche el kit va dentro de cada app; aquí está en kit/runtime
Module._load = function (que, padre, principal) {
    return carga.call(this, que.startsWith('./kit/') ? path.join(KIT, que.slice(6)) : que, padre, principal);
};

const pruebas = [];
const test = (nombre, fn) => { pruebas.push([nombre, fn]); };
const cerca = (a, b, margen, que) => assert(Math.abs(a - b) <= margen, (que || '') + ' ' + a + ' no es ' + b + ' (±' + margen + ')');
const app = (modulo) => require(path.join(APP, modulo));

/** Ejecuta las pruebas en orden. Con un argumento, solo las que lo lleven en el nombre. */
async function corre() {
    const filtro = process.argv[2], elegidas = pruebas.filter(([nombre]) => !filtro || nombre.indexOf(filtro) >= 0);
    let mal = 0;
    for (const [nombre, fn] of elegidas) {
        try { await fn(); console.log('ok   ' + nombre); } catch (e) { mal++; console.log('MAL  ' + nombre + '\n     ' + (e && e.message || e)); }
    }
    console.log((elegidas.length - mal) + ' de ' + elegidas.length + ' correctas');
    process.exitCode = mal ? 1 : 0;
}

/** El valor que deja por debajo a esa parte de la lista (0,5: la mediana). */
const percentil = (lista, parte) => lista.slice().sort((a, b) => a - b)[Math.floor((lista.length - 1) * parte)];

/** Pasa esas posiciones por un cronómetro nuevo. */
function mide(circuito, fixes, reglas) {
    const { Cronometro, NORMAL } = app('cronometro'), c = new Cronometro({ circuito, reglas: reglas || NORMAL });
    return { c, vueltas: fixes.map((f) => c.posicion(f)).filter(Boolean) };
}

module.exports = { mide, test, corre, cerca, app, percentil, RAIZ, APP };
