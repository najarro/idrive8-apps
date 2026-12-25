'use strict';
// M Race Chrono: las cuentas del cronómetro, sin pantalla ni coche.
//   node pruebas/test_crono_reglas.js [parte del nombre]

const assert = require('assert');
const { test, corre, cerca, app, percentil } = require('./comun');
const { pista, tanda, viaje, quieto, CIRCUITOS } = require('./simulador');

const G = app('geo'), { Cronometro, NORMAL, PRUEBA } = app('cronometro'), { Trazados } = app('trazados');
const { Directo, sectores } = app('directo'), { tiempo, diferencia, sector } = app('tiempos');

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

/* ---------------- cronometro.js ---------------- */
const mide = (circuito, fixes, reglas) => { const c = new Cronometro({ circuito, reglas: reglas || NORMAL }); return { c, vueltas: fixes.map((f) => c.posicion(f)).filter(Boolean) }; };
const motivos = (r) => r.vueltas.map((v) => v.motivo);

/** Un anillo de 1.885 m a 150 km/h (o.kmh), con la meta a o.enMeta km/h y o.para segundos parado en la recta de enfrente. */
function anillo(o) {
    const R = 300, circuito = { id: 'anillo', nombre: 'Anillo', lat: 41, lon: -3, rumbo: 0 }, plano = G.plano(circuito), fixes = [];
    let a = -2, t = 0, sigue = 0, odo = 0;                      // a: ángulo desde la meta, en sentido contrario a las agujas
    for (let paro = o.para || 0; a < 2 * Math.PI * (o.vueltas || 3) + 1;) {
        const enMeta = Math.abs(((a + Math.PI) % (2 * Math.PI)) - Math.PI) < 0.5, enfrente = a > Math.PI && paro > 0, v = enfrente ? 0 : (enMeta ? o.enMeta || o.kmh || 150 : o.kmh || 150) / 3.6;
        if (t >= sigue) { fixes.push(Object.assign({ t: t * 1000, llego: t * 1000, v, odo }, plano.latLon({ x: R * Math.cos(a) - R, y: R * Math.sin(a) }))); sigue += 1; }
        if (enfrente) paro -= 0.01;
        a += v * 0.01 / R; odo += v * 0.01; t += 0.01;
    }
    return { circuito, fixes };
}

/** Las vueltas medidas frente a las de verdad: ninguna de más ni de menos. Devuelve los errores en ms. */
function errores(vueltas, verdad, donde) {
    assert.strictEqual(vueltas.length, verdad.length, donde + ': vueltas');
    return vueltas.map((v, i) => { cerca(v.desde, verdad[i].desde, 1000, donde); return Math.abs(v.ms - verdad[i].ms); });
}

test('cronometro: cuenta todas las vueltas y acierta el tiempo', () => {
    [[true, 30, 80], [false, 70, 180]].forEach(([conHora, mediana, casiTodas]) => {
        let e = [];
        CIRCUITOS.forEach((id) => {
            for (let semilla = 1; semilla <= 5; semilla++) {
                const t = tanda(pista(id), { semilla, vueltas: 6, conHora }), r = mide(pista(id).circuito, t.fixes);
                e = e.concat(errores(r.vueltas, t.verdad, id + ' ' + semilla));
                assert.deepStrictEqual(motivos(r), [null, null, null, null, null, null], id);
            }
        });
        assert(percentil(e, 0.5) <= mediana && percentil(e, 0.95) <= casiTodas, [conHora, percentil(e, 0.5), percentil(e, 0.95)].join(' '));
    });
});

test('cronometro: parado encima de la meta no la cruza nunca', () => {
    const { circuito } = pista('jarama');
    [1, 2, 3].forEach((semilla) => {
        const r = mide(circuito, quieto(circuito, 1800, semilla));
        assert.strictEqual(r.vueltas.length, 0);
        assert.strictEqual(r.c.ultimoCruce, null);
    });
});

test('cronometro: la A-1, que pasa en paralelo junto a Jarama, no cuenta', () => {
    const { circuito } = pista('jarama'), plano = G.plano(circuito), h = plano.meta.rumbo;
    [50, -50].forEach((aparta) => [1, -1].forEach((sentido) => {
        const en = (s) => plano.latLon({ x: Math.cos(h) * s * sentido - Math.sin(h) * aparta, y: Math.sin(h) * s * sentido + Math.cos(h) * aparta });
        assert.strictEqual(mide(circuito, viaje([en(-1500), en(1500)], 120, 4)).c.ultimoCruce, null);
    }));
    // por encima de la propia meta si cruzaria: la prueba no pasa por casualidad
    const en = (s) => plano.latLon({ x: Math.cos(h) * s, y: Math.sin(h) * s });
    assert(mide(circuito, viaje([en(-1500), en(1500)], 120, 4)).c.ultimoCruce !== null);
});

test('cronometro: en sentido contrario no cuenta', () => {
    assert.strictEqual(mide(pista('jarama').circuito, tanda(pista('jarama'), { semilla: 1, vueltas: 3, reves: true }).fixes).c.ultimoCruce, null);
});

test('cronometro: la vuelta que entra en boxes y la que sale no cuentan', () => {
    let separadas = 0;
    CIRCUITOS.forEach((id) => [1, 2, 3, 4, 5].forEach((semilla) => {
        const t = tanda(pista(id), { semilla, vueltas: 6, boxes: [3] }), r = mide(pista(id).circuito, t.fixes), m = motivos(r);
        // si el GPS pone el carril a más de 15 m no se ve cruzar la meta: entrada y salida quedan en una sola vuelta
        if (m.length === 6) separadas++;
        assert.deepStrictEqual(m, m.length === 6 ? [null, null, 'boxes', 'boxes', null, null] : [null, null, 'boxes', null, null], id + ' ' + semilla);
        r.vueltas.filter((v) => !v.motivo).forEach((v, i) => cerca(v.ms, t.verdad[i < 2 ? i : i + 2].ms, 200, id));
    }));
    assert(separadas >= 40, 'se cruza la meta por boxes en ' + separadas);
});

test('cronometro: parado en boxes junto a la meta no la cruza dos veces', () => {
    const { circuito } = pista('jarama'), plano = G.plano(circuito), h = plano.meta.rumbo, c = new Cronometro({ circuito, reglas: NORMAL });
    // llega, para 3 m pasada la meta, el GPS se va 5 m hacia atrás y sale
    const pasos = [[-30, 15], [-15, 15], [3, 10], [3, 0], [-2, 0], [-2, 0], [8, 10], [20, 15]];
    const v = pasos.map(([s, vel], i) => c.posicion(Object.assign({ t: i * 1000, llego: i * 1000, v: vel, odo: i * 8 }, plano.latLon({ x: Math.cos(h) * s, y: Math.sin(h) * s }))));
    assert.deepStrictEqual(v.filter(Boolean), []);
    assert(c.ultimoCruce > 1000 && c.ultimoCruce < 2000, String(c.ultimoCruce));
});

test('cronometro: boxes sin parar, por la velocidad en la meta', () => {
    const de = (enMeta) => { const a = anillo({ enMeta }); return motivos(mide(a.circuito, a.fixes)); };
    assert.deepStrictEqual(de(60), ['boxes', 'boxes', 'boxes']);
    assert.deepStrictEqual(de(85), [null, null, null]);
});

test('cronometro: sin senal en la meta marca las dos vueltas; a media vuelta, ninguna', () => {
    const p = pista('jarama'), o = { semilla: 5, vueltas: 4 }, { verdad } = tanda(p, o), con = (s) => motivos(mide(p.circuito, tanda(p, Object.assign({ cortes: [[s, 5]] }, o)).fixes));
    assert.deepStrictEqual(con(verdad[2].desde / 1000 - 2.5), [null, 'senal', 'senal', null]);
    assert.deepStrictEqual(con(verdad[2].desde / 1000 + 30), [null, null, null, null]);
});

test('cronometro: marca() deja sin valor solo la vuelta en curso', () => {
    const p = pista('jarama'), t = tanda(p, { semilla: 5, vueltas: 3 }), c = new Cronometro({ circuito: p.circuito, reglas: NORMAL }), v = [];
    c.marca();                                                  // antes de cruzar la meta no hay nada que marcar
    t.fixes.forEach((f) => { const x = c.posicion(f); if (x) v.push(x.motivo); if (v.length === 1 && c.enCurso.puntos.length === 20) c.marca(); });
    assert.deepStrictEqual(v, [null, 'senal', null]);
});

test('cronometro: boxes manda sobre la falta de senal', () => {
    const p = pista('jarama'), o = { semilla: 5, vueltas: 3, boxes: [1] }, meta = tanda(p, o).verdad[1].desde / 1000;
    assert.deepStrictEqual(motivos(mide(p.circuito, tanda(p, Object.assign({ cortes: [[meta - 2.5, 5]] }, o)).fixes)), ['boxes', 'boxes', null]);
});

test('cronometro: en modo prueba solo es boxes parar del todo mas de 30 s', () => {
    const de = (para) => { const a = anillo({ kmh: 40, para }); return motivos(mide(a.circuito, a.fixes, PRUEBA)); };
    assert.deepStrictEqual(de(20), [null, null, null]);
    assert.deepStrictEqual(de(40), ['boxes', null, null]);
    const a = anillo({ kmh: 40 });
    assert.deepStrictEqual(motivos(mide(a.circuito, a.fixes)), ['boxes', 'boxes', 'boxes'], 'fuera del modo prueba, 40 km/h es boxes');
});

test('cronometro: la vuelta va de meta a meta y lleva su velocidad maxima', () => {
    const p = pista('jarama'), r = mide(p.circuito, tanda(p, { semilla: 2, vueltas: 2 }).fixes), v = r.vueltas[0], z = v.puntos[v.puntos.length - 1];
    assert.strictEqual(v.puntos[0].t, 0); assert.strictEqual(z.t, v.ms);
    [v.puntos[0], z].forEach((q) => assert(Math.hypot(q.x, q.y) < 15));
    assert.strictEqual(v.puntos[0].s, 0);
    cerca(z.odo - v.puntos[0].odo, 3910, 0.02 * 3910, 'cuentakilometros'); cerca(z.s, 3910, 0.04 * 3910, 'uniendo posiciones');
    v.puntos.slice(1).forEach((q, i) => assert(q.t > v.puntos[i].t && q.odo >= v.puntos[i].odo));
    cerca(v.kmhMax, 230, 12);
    assert.strictEqual(r.vueltas[1].desde, v.desde + v.ms);
});

test('cronometro: una posicion repetida o con la hora hacia atras se ignora', () => {
    const p = pista('jarama'), { fixes } = tanda(p, { semilla: 2, vueltas: 2 }), sucias = [];
    fixes.forEach((f, i) => { sucias.push(f); if (i % 7 === 3) sucias.push(f, fixes[i - 2]); });
    const limpias = mide(p.circuito, fixes).vueltas;
    assert.strictEqual(limpias.length, 2);
    assert.deepStrictEqual(mide(p.circuito, sucias).vueltas, limpias);
});

/* ---------------- trazados.js ---------------- */
const vueltasDe = (id, o) => mide(pista(id).circuito, tanda(pista(id), o).fixes).vueltas;
const juzga = (t, vueltas) => vueltas.map((v, i) => t.juzga(v, i + 1));

test('trazados: la primera vuelta queda por confirmar y la segunda la confirma', () => {
    const t = new Trazados([]), r = juzga(t, vueltasDe('jarama', { semilla: 1, vueltas: 3 }));
    assert.deepStrictEqual(r.map((x) => [x.porConfirmar, x.confirma]), [[true, null], [false, 1], [false, null]]);
    assert(r.every((x) => x.trazado && x.trazado === r[0].trazado));
    assert.deepStrictEqual(t.cierra(), []);
    const [c] = t.confirmados();
    assert.deepStrictEqual([c.id, c.nombre, c.record], [r[0].trazado, '3,9 km', null]);
    cerca(c.largo, 3910, 80);
    assert(c.forma.length > 50 && c.forma.length < 400 && c.forma[0].t === 0);
});

test('trazados: uno ya conocido vale a la primera', () => {
    const antes = new Trazados([]);
    juzga(antes, vueltasDe('jarama', { semilla: 1, vueltas: 2 }));
    const conocidos = JSON.parse(JSON.stringify(antes.confirmados())), t = new Trazados(conocidos);
    assert.deepStrictEqual(t.juzga(vueltasDe('jarama', { semilla: 9, vueltas: 1 })[0], 1), { trazado: conocidos[0].id, porConfirmar: false, confirma: null });
    assert.deepStrictEqual(t.confirmados(), conocidos);
});

test('trazados: ni boxes ni la falta de senal abren uno', () => {
    const t = new Trazados([]), [v] = vueltasDe('jarama', { semilla: 1, vueltas: 1 });
    ['boxes', 'senal'].forEach((motivo) => assert.deepStrictEqual(t.juzga(Object.assign({}, v, { motivo }), 1), { trazado: null, porConfirmar: false, confirma: null }));
    assert.deepStrictEqual([t.cierra(), t.confirmados()], [[], []]);
});

test('trazados: una vuelta suelta por otro sitio se queda sin confirmar', () => {
    const t = new Trazados([]), v = vueltasDe('barcelona', { semilla: 3, vueltas: 5, variantes: [0, 0, 2, 0, 0] }), r = juzga(t, v);
    assert.deepStrictEqual(r.map((x) => x.porConfirmar), [true, false, true, false, false]);
    assert.deepStrictEqual(t.cierra(), [3]);
    assert.deepStrictEqual(t.confirmados().map((x) => x.nombre), ['4,7 km']);
});

test('trazados: dos en la misma sesion', () => {
    const t = new Trazados([]), r = juzga(t, vueltasDe('motorland', { semilla: 2, vueltas: 4, variantes: [0, 0, 1, 1] }));
    assert.deepStrictEqual(r.map((x) => x.confirma), [null, 1, null, 3]);
    // el cuentakilómetros se equivoca un poco: 5.339 m pueden salir como 5,3 o 5,4
    [5339, 5073].forEach((metros, i) => {
        const x = t.confirmados()[i];
        cerca(x.largo, metros, 0.02 * metros);
        assert.strictEqual(x.nombre, (x.largo / 1000).toFixed(1).replace('.', ',') + ' km');
    });
    assert.strictEqual(new Set(t.confirmados().map((x) => x.id)).size, 2);
});

test('trazados: si dos se llaman igual, el segundo lleva un numero', () => {
    const t = new Trazados([]);
    juzga(t, vueltasDe('jerez', { semilla: 1, vueltas: 4, variantes: [0, 0, 1, 1] }));
    const [uno, otro] = t.confirmados();
    assert(/^4,[45] km$/.test(uno.nombre), uno.nombre);
    assert.strictEqual(otro.nombre, uno.nombre + ' (2)');
});

test('trazados: el siguiente id libre, aunque falte alguno', () => {
    const lejos = vueltasDe('kotarr', { semilla: 1, vueltas: 2 }), t = new Trazados([{ id: 't4', nombre: '9 km', largo: 9000, forma: [], record: null }]);
    assert.strictEqual(juzga(t, lejos)[1].trazado, 't5');
});

test('trazados: una forma con cortes se cambia por la primera sin cortes', () => {
    const o = { semilla: 6, vueltas: 3 }, { verdad } = tanda(pista('jarama'), o), t = new Trazados([]);
    const huecos = () => { const f = t.confirmados()[0].forma; return f.slice(1).filter((p, i) => p.t - f[i].t > 3000).length; };
    const v = vueltasDe('jarama', Object.assign({ cortes: [[verdad[0].desde / 1000 + 40, 6], [verdad[1].desde / 1000 + 70, 6]] }, o));
    assert.deepStrictEqual(v.map((x) => x.motivo), [null, null, null]);
    t.juzga(v[0], 1); t.juzga(v[1], 2);
    assert.strictEqual(huecos(), 1);
    t.juzga(v[2], 3);
    assert.strictEqual(huecos(), 0);
});

test('trazados: dos vueltas en una, por no ver la meta, no son una vuelta buena', () => {
    const v = vueltasDe('jarama', { semilla: 1, vueltas: 5 }), t = new Trazados([]);
    juzga(t, v.slice(0, 2));
    const [a, b] = v.slice(2, 4), dA = a.puntos[a.puntos.length - 1].odo;
    const doble = Object.assign({}, a, { ms: a.ms + b.ms, puntos: G.conMetros(a.puntos.concat(b.puntos.slice(1).map((p) => Object.assign({}, p, { t: p.t + a.ms })))) });
    assert(doble.puntos[doble.puntos.length - 1].odo > dA);
    assert.strictEqual(t.juzga(doble, 3).porConfirmar, true);
    assert.deepStrictEqual(t.cierra(), [3]);
});

/* ---------------- tiempos.js ---------------- */
test('tiempos: decimas con coma y sin 60 segundos', () => {
    assert.strictEqual(tiempo(72449), '1:12,4');
    assert.strictEqual(tiempo(119960), '2:00,0');
    assert.strictEqual(tiempo(59949), '0:59,9');
    assert.strictEqual(tiempo(112800, true), '≈1:52,8');
    assert.strictEqual(tiempo(null), '—');
    assert.deepStrictEqual([-310, 80, 20, -20, null].map((x) => diferencia(x)), ['−0,3', '+0,1', '0,0', '0,0', '—']);
    assert.strictEqual(sector(36240), '36,2');
    assert.strictEqual(sector(61980), '62,0');
    assert.strictEqual(sector(null), '—');
});

/* ---------------- directo.js ---------------- */
/** Cuándo pasó de verdad por ese sitio de la pista cada vuelta de la tanda, en ms desde que la empezó. */
function pasoReal(t, k) {
    const mios = t.pasos.filter((p) => p.vuelta === k + 1), desde = t.verdad[k].desde;
    const entre = (deQue, aQue, valor) => { const i = Math.max(1, mios.findIndex((p) => p[deQue] >= valor)), a = mios[i - 1], b = mios[i]; return a[aQue] + (b[aQue] - a[aQue]) * (valor - a[deQue]) / (b[deQue] - a[deQue]); };
    return { sitio: (ms) => entre('t', 'D', desde + ms), cuando: (D) => entre('D', 't', D) - desde };
}

test('directo: la diferencia en vivo, al llegar una posicion y entre dos', () => {
    const e = [], entre = [];
    CIRCUITOS.forEach((id) => [1, 2, 3].forEach((semilla) => {
        const t = tanda(pista(id), { semilla, vueltas: 2 }), [ref, otra] = mide(pista(id).circuito, t.fixes).vueltas, d = new Directo(ref), una = pasoReal(t, 0), dos = pasoReal(t, 1);
        const real = (ms) => ms - una.cuando(dos.sitio(ms));
        d.posicion(otra.puntos[0]);
        otra.puntos.slice(1, -2).forEach((p, i) => {
            d.posicion({ t: p.t, x: p.x, y: p.y, v: p.v, odo: p.odo });             // en vivo aún no llevan s
            [0, 500, 900].filter((mas) => p.t + mas < otra.puntos[i + 2].t).forEach((mas) => { const x = d.diferencia(p.t + mas, p.v); assert(x !== null, id + ' ' + p.t); (mas ? entre : e).push(Math.abs(x - real(p.t + mas))); });
        });
    }));
    [e, entre].forEach((x) => assert(percentil(x, 0.5) <= 80 && percentil(x, 0.95) <= 300, percentil(x, 0.5) + ' ' + percentil(x, 0.95)));
});

/** Una vuelta por esos puntos a v m/s, con una posición por segundo. */
function vueltaPor(esquinas, v) {
    const linea = G.conMetros(esquinas.map(([x, y]) => ({ x, y }))), largo = linea[linea.length - 1].s, puntos = [];
    for (let s = 0; s <= largo; s += v) {
        const j = Math.max(1, linea.findIndex((p) => p.s >= s)), a = linea[j - 1], b = linea[j], f = (s - a.s) / (b.s - a.s);
        puntos.push({ t: s / v * 1000, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, v, odo: s });
    }
    return { desde: 0, ms: largo / v * 1000, kmhMax: v * 3.6, motivo: null, puntos: G.conMetros(puntos) };
}

test('directo: a mas de 20 m no hay diferencia, y vuelve al regresar', () => {
    const ref = vueltaPor([[0, 0], [2000, 0]], 40), d = new Directo(ref), en = (t, y) => { d.posicion({ t, x: t * 0.04, y, v: 40, odo: t * 0.04 }); return d.diferencia(t, 40); };
    cerca(en(0, 0), 0, 1); cerca(en(1000, 0), 0, 1);
    cerca(en(5000, 3), 0, 1); cerca(en(6000, 19), 0, 1);
    assert.strictEqual(en(7000, 25), null); assert.strictEqual(en(8000, 60), null);
    cerca(en(9000, 5), 0, 1);
});

test('directo: sin posiciones nuevas durante mas de 3 s no se inventa nada', () => {
    const d = new Directo(vueltaPor([[0, 0], [2000, 0]], 40));
    assert.strictEqual(d.diferencia(0, 40), null);
    [0, 5000].forEach((t) => d.posicion({ t, x: t * 0.04, y: 0, v: 40, odo: t * 0.04 }));
    cerca(d.diferencia(7900, 40), 0, 1);
    assert.strictEqual(d.diferencia(8100, 40), null);
});

test('directo: dos rectas paralelas a menos de 20 m no se confunden', () => {
    const ref = vueltaPor([[0, 0], [800, 0], [800, 15], [0, 15]], 40), d = new Directo(ref);
    // por la ida, pegado a la vuelta: está más cerca de la recta contraria que de la suya
    for (let t = 0; t <= 15000; t += 1000) { d.posicion({ t, x: t * 0.04, y: t ? 9 : 0, v: 40, odo: t * 0.04 }); cerca(d.diferencia(t, 40), 0, 60, 'ida ' + t); }
    const otra = vueltaPor([[0, 0], [800, 0], [800, 15], [0, 15]], 38), e = new Directo(ref);
    otra.puntos.forEach((p) => { e.posicion(p); cerca(e.diferencia(p.t, p.v), p.t - p.odo / 40 * 1000, 60, 'toda ' + p.t); });
});

test('directo: tras un corte de 12 s a 230 km/h vuelve a haber diferencia', () => {
    const ref = vueltaPor([[0, 0], [3000, 0]], 63.9), d = new Directo(ref);
    [0, 5000].forEach((t) => d.posicion({ t, x: t * 0.0639, y: 0, v: 63.9, odo: t * 0.0639 }));
    d.posicion({ t: 17000, x: 1086.3, y: 0, v: 63.9, odo: 1086.3 });
    cerca(d.diferencia(17000, 63.9), 0, 1);
});

test('directo: los sectores suman la vuelta y van apareciendo', () => {
    CIRCUITOS.forEach((id) => {
        const t = tanda(pista(id), { semilla: 4, vueltas: 2 }), [ref, otra] = mide(pista(id).circuito, t.fixes).vueltas, s = sectores(otra, ref), suyos = sectores(ref, ref);
        cerca(s[0] + s[1] + s[2], otra.ms, 1); cerca(suyos[0] + suyos[1] + suyos[2], ref.ms, 1);
        const d = new Directo(ref), vistos = [];
        ref.puntos.slice(0, -1).forEach((p) => { d.posicion(p); vistos.push(d.parciales().filter((x) => x !== null).length); });
        assert.deepStrictEqual(Array.from(new Set(vistos)), [0, 1, 2], id);
        assert.deepStrictEqual(d.parciales().slice(0, 2), suyos.slice(0, 2));
        // la frontera está donde la referencia lleva un tercio
        const una = pasoReal(t, 0), dos = pasoReal(t, 1);
        cerca(s[0], dos.cuando(una.sitio(suyos[0])), 400, id + ' primer sector');
    });
});

test('directo: sin haber pasado por el final de un sector no hay sectores', () => {
    const ref = vueltaPor([[0, 0], [3000, 0]], 50), corta = vueltaPor([[0, 0], [1500, 0]], 50);
    assert.strictEqual(sectores(corta, ref), null);
});

corre();
