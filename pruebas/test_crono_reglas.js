'use strict';
// M Race Chrono: las cuentas del cronómetro, sin pantalla ni coche.
//   node pruebas/test_crono_reglas.js [parte del nombre]

const assert = require('assert');
const { test, corre, cerca } = require('./comun');
const { pista, tanda, viaje, quieto } = require('./simulador');

/* ---------------- simulador.js ---------------- */
test('simulador: la misma semilla da la misma tanda, y otra semilla no', () => {
    const una = (semilla) => tanda(pista('jarama'), { semilla, vueltas: 3 }).fixes;
    assert.deepStrictEqual(una(7), una(7));
    assert.notDeepStrictEqual(una(7), una(8));
});

test('simulador: vueltas creibles y una posicion por segundo', () => {
    const { fixes, verdad } = tanda(pista('jarama'), { semilla: 1, vueltas: 4 });
    assert.strictEqual(verdad.length, 4);
    verdad.forEach((v) => assert(v.ms > 90000 && v.ms < 130000, String(v.ms)));
    fixes.slice(1).forEach((f, i) => cerca(f.t - fixes[i].t, 1000, 0.001));
    cerca(fixes[fixes.length - 1].odo - fixes[0].odo, 5 * 3910, 1500, 'cuentakilometros');
});

test('simulador: las paradas en boxes y los cortes se notan', () => {
    const normal = tanda(pista('jarama'), { semilla: 1, vueltas: 4 }), con = tanda(pista('jarama'), { semilla: 1, vueltas: 4, boxes: [2], cortes: [[60, 10]] });
    assert.deepStrictEqual(con.verdad.map((v) => v.boxes), [false, true, true, false]);
    assert(con.verdad[1].ms + con.verdad[2].ms > normal.verdad[1].ms + normal.verdad[2].ms + 240000, 'sin parada');
    const hueco = Math.max.apply(null, con.fixes.slice(1).map((f, i) => f.t - con.fixes[i].t));
    assert(hueco > 9000 && hueco < 12000, 'hueco ' + hueco);
});

test('simulador: las variantes de un circuito comparten la meta', () => {
    const largos = tanda(pista('motorland'), { semilla: 1, vueltas: 2, variantes: [0, 1] }).verdad.map((v) => v.ms);
    assert(largos[0] !== largos[1]);
});

test('simulador: viaje por carretera y coche parado', () => {
    const v = viaje([{ lat: 40, lon: -3 }, { lat: 40.01, lon: -3 }], 100, 1);
    cerca(v.length, 1113 / 27.78, 2, 'segundos');
    assert(quieto({ lat: 40, lon: -3 }, 60, 1).every((f) => f.v === 0 && Math.abs(f.lat - 40) < 0.0001));
});

corre();
