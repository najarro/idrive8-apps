'use strict';
// M Race Chrono: las cuentas del cronómetro, sin pantalla ni coche.
//   node pruebas/test_crono_reglas.js [parte del nombre]

const assert = require('assert');
const { test, corre, cerca, app } = require('./comun');
const { pista, tanda, viaje, quieto, CIRCUITOS } = require('./simulador');

const G = app('geo');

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

/* ---------------- geo.js ---------------- */
const ESTE = { x: 0, y: 0, rumbo: 0 }, punto = (x, y, v) => ({ t: x, x, y, v: v === undefined ? 40 : v });

test('plano: rumbo de brujula a angulo, y vuelta a grados sin perder un centimetro', () => {
    const de = (rumbo) => G.plano({ lat: 40, lon: -3, rumbo });
    cerca(de(90).meta.rumbo, 0, 1e-9);
    cerca(de(0).meta.rumbo, Math.PI / 2, 1e-9);
    cerca(Math.cos(de(270).meta.rumbo), -1, 1e-9);
    const p = de(0), q = p.xy({ lat: 40.01, lon: -3.01 });
    cerca(q.y, 1113.2, 0.1); cerca(q.x, -852.8, 0.2);
    const r = p.latLon(q);
    cerca(r.lat, 40.01, 1e-8); cerca(r.lon, -3.01, 1e-8);
});

test('distancia: un grado de latitud son 111 km y uno de longitud, menos cuanto mas al norte', () => {
    cerca(G.distancia({ lat: 40, lon: -3 }, { lat: 41, lon: -3 }), 111320, 200);
    cerca(G.distancia({ lat: 60, lon: 0 }, { lat: 60, lon: 1 }), 55660, 200);
});

test('cruce: reparte el hueco con la velocidad', () => {
    cerca(G.cruce({ t: 0, x: -20, y: 0, v: 40 }, { t: 1000, x: 20, y: 0, v: 40 }, ESTE), 500, 0.01);
    cerca(G.cruce({ t: 0, x: -20, y: 0, v: 20 }, { t: 1000, x: 20, y: 0, v: 60 }, ESTE), 618.03, 0.01);
    cerca(G.cruce({ t: 0, x: -20, y: 0, v: 60 }, { t: 1000, x: 20, y: 0, v: 20 }, ESTE), 381.97, 0.01);
    cerca(G.cruce({ t: 0, x: -20, y: 0, v: 0 }, { t: 1000, x: 20, y: 0, v: 0 }, ESTE), 500, 0.01);
});

test('cruce: ni al reves, ni de lado, ni a mas de 15 m, ni sin llegar', () => {
    assert.strictEqual(G.cruce(punto(20, 0), punto(-20, 0), ESTE), null);
    assert.strictEqual(G.cruce(punto(-5, -40), punto(5, 40), ESTE), null);
    assert.strictEqual(G.cruce(punto(-20, 16), punto(20, 16), ESTE), null);
    assert.strictEqual(G.cruce(punto(-20, -16), punto(20, -16), ESTE), null);
    assert(G.cruce(punto(-20, 14), punto(20, 14), ESTE) !== null);
    assert.strictEqual(G.cruce(punto(-20, 0), punto(-1, 0), ESTE), null);
    // justo encima cuenta una vez, no dos
    assert(G.cruce(punto(-20, 0), punto(0, 0), ESTE) !== null);
    assert.strictEqual(G.cruce(punto(0, 0), punto(20, 0), ESTE), null);
});

test('sobre: a que distancia de la linea y en que metro, tambien buscando solo en un trozo', () => {
    const linea = G.conMetros([punto(0, 0), punto(100, 0), punto(100, 50), punto(0, 50)]);
    assert.deepStrictEqual(linea.map((p) => p.s), [0, 100, 150, 250]);
    const a = G.sobre({ x: 40, y: 10 }, linea);
    cerca(a.d, 10, 1e-9); cerca(a.s, 40, 1e-9);
    const b = G.sobre({ x: 40, y: 10 }, linea, 150, 250);
    cerca(b.d, 40, 1e-9); cerca(b.s, 210, 1e-9);
    assert.strictEqual(G.sobre({ x: 0, y: 0 }, linea, 900, 950).d, Infinity);
});

test('aligera: un punto cada 10 m o mas, con el primero y el ultimo', () => {
    const muchos = G.conMetros(Array.from({ length: 101 }, (_, i) => punto(i, 0)));
    const pocos = G.aligera(muchos);
    assert.deepStrictEqual(pocos.map((p) => p.s), [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
    assert.strictEqual(G.aligera(G.conMetros([punto(0, 0), punto(3, 0)])).length, 2);
});

/** Los puntos de la vuelta k (0, 1...) de una tanda, de meta a meta, en metros. */
function puntosDe(p, t, k) {
    const v = t.verdad[k], plano = G.plano(p.circuito), dentro = t.fixes.filter((f) => f.t > v.desde && f.t < v.desde + v.ms);
    const puntos = dentro.map((f) => Object.assign({ v: f.v, odo: f.odo, t: f.t - v.desde }, plano.xy(f))), u = puntos[0], z = puntos[puntos.length - 1];
    const enMeta = (q, cuando) => ({ x: 0, y: 0, v: q.v, t: cuando, odo: q.odo + q.v * (cuando - q.t) / 1000 });
    return G.aligera(G.conMetros([enMeta(u, 0)].concat(puntos, enMeta(z, v.ms))));
}
const corte = (t, k, semilla) => [[(t.verdad[k].desde + 9000 + (semilla * 7919) % (t.verdad[k].ms - 24000)) / 1000, 4 + semilla % 8]];

test('coincide: la misma vuelta, con y sin cortes de senal', () => {
    let n = 0, limpias = 0, conCorte = 0;
    CIRCUITOS.forEach((id) => {
        const p = pista(id);
        for (let z = 1; z <= 10; z++) {
            const o = { semilla: z, vueltas: 2 }, t = tanda(p, o), roto = tanda(p, Object.assign({ cortes: corte(t, 1, z) }, o));
            n++;
            if (G.coincide(puntosDe(p, t, 0), puntosDe(p, t, 1))) limpias++;
            if (G.coincide(puntosDe(p, roto, 1), puntosDe(p, t, 0))) conCorte++;
        }
    });
    assert.strictEqual(limpias, n);
    assert(conCorte >= 0.97 * n, conCorte + ' de ' + n);
});

test('coincide: dos trazados distintos del mismo circuito', () => {
    let n = 0, bien = 0;
    // en Jerez las dos variantes solo se separan en un trozo: con un corte justo ahi no se puede saber
    CIRCUITOS.filter((id) => id !== 'jerez').forEach((id) => {
        const p = pista(id);
        p.variantes.slice(1).forEach((x, i) => {
            for (let z = 1; z <= 10; z++) {
                const o = { semilla: z, vueltas: 2, variantes: [0, i + 1] }, t = tanda(p, o), roto = tanda(p, Object.assign({ cortes: corte(t, 1, z) }, o));
                n++;
                if (!G.coincide(puntosDe(p, roto, 1), puntosDe(p, t, 0))) bien++;
            }
        });
    });
    assert(n >= 90 && bien >= 0.97 * n, bien + ' de ' + n);
});

corre();
