'use strict';
// M Race Chrono: comparar sus tiempos con los de un Dragy Pro que iba en el mismo coche.
//   node pruebas/test_crono_compara.js [parte del nombre]

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { test, corre, cerca, app, percentil } = require('./comun');
const { azar, pista, tanda, CIRCUITOS } = require('./simulador');
const { monta, carpeta, MANANA } = require('./montaje');
const { leeVbo, compara } = require('./compara');

const usb = app('usb'), G = app('geo');
const HORA = 3600000, DIA = 24 * HORA;
const dos = (n) => ('0' + n).slice(-2);
const hhmmss = (t) => { const d = new Date(Math.round(t)); return dos(d.getUTCHours()) + dos(d.getUTCMinutes()) + dos(d.getUTCSeconds()) + '.' + ('00' + d.getUTCMilliseconds()).slice(-3); };

/** Esas posiciones en un VBO, como lo describe Racelogic: minutos, y el oeste en positivo. */
const enVbo = (fixes, o) => {
    const q = Object.assign({ mas: 0, lat: (x) => x * 60, lon: (x) => -x * 60 }, o);
    return ['File created on 29/12/2026 at 10:00:00', '', '[header]', 'satellites', 'time', 'latitude', 'longitude', 'velocity kmh', '', '[comments]', 'inventado', '',
        '[column names]', 'sats time lat long velocity', '', '[data]']
        .concat(fixes.map((f) => ['012', hhmmss(MANANA + f.t + q.mas), q.lat(f.lat).toFixed(6), q.lon(f.lon).toFixed(6), (f.v * 3.6).toFixed(3)].join(' ')), '').join('\r\n');
};

/** La misma tanda vista por los dos: el Dragy, 25 veces por segundo; el coche, una, con su propio temblor. */
const hechas = {};
async function losDos(id, semilla) {
    if (hechas[id + semilla]) return hechas[id + semilla];
    const { fixes, verdad } = tanda(pista(id), { semilla, vueltas: 5, hz: 25, tiembla: 0.05, deriva: 0 }), r = azar(semilla + 1), baila = () => (r() - 0.5) * 5e-6;
    // con la meta del simulador, que es donde se sabe la verdad
    const m = monta({ circuitos: [pista(id).circuito] }), salida = carpeta();
    m.da(fixes.filter((f, i) => i % 25 === 7).map((f) => Object.assign({}, f, { lat: f.lat + baila(), lon: f.lon + baila() })));
    const { archivo } = await usb.copia(m.almacen, m.almacen.sesiones()[0], salida);
    hechas[id + semilla] = { csv: fs.readFileSync(path.join(salida, archivo), 'utf8'), ruta: path.join(salida, archivo), salida, fixes, verdad, vueltas: m.vueltas()[0] };
    return hechas[id + semilla];
}

/* ---------------- el archivo del Dragy ---------------- */
test('vbo: hora del dia, minutos con el oeste en positivo y km/h', () => {
    // las tres primeras filas del ejemplo de Racelogic, con más canales de los que hacen falta
    const texto = '[header]\nsatellites\ntime\nlatitude\nlongitude\nvelocity kmh\nheading\n\n[column names]\nsats time lat long velocity heading\n\n[data]\n'
        + '007 140208.80 001832.29573 005773.42012 030.725 223.24\n007 140208.90 001832.29533 005773.42046 031.902 220.29\n007 140209.00 001832.29494 005773.42081 033.030 217.39\n';
    const p = leeVbo(texto, { t: Date.UTC(2014, 11, 7, 14), lat: 30.5, lon: -96.2 });
    assert.deepStrictEqual(p.map((x) => new Date(x.t).toISOString()), ['2014-12-07T14:02:08.800Z', '2014-12-07T14:02:08.900Z', '2014-12-07T14:02:09.000Z']);
    cerca(p[0].lat, 30.5382622, 1e-6); cerca(p[0].lon, -96.2236687, 1e-6); cerca(p[0].v, 30.725 / 3.6, 1e-6);
});

test('vbo: en otras unidades o con el este en positivo sale el mismo sitio', () => {
    const f = [{ t: 0, lat: 40.617, lon: -3.585, v: 30 }, { t: 40, lat: 40.61701, lon: -3.585, v: 30 }], aqui = { t: MANANA, lat: 40.6, lon: -3.6 };
    [{}, { lon: (x) => x * 60 }, { lat: (x) => x, lon: (x) => x }, { lat: (x) => x, lon: (x) => -x }].forEach((o) => {
        const p = leeVbo(enVbo(f, o), aqui);
        cerca(p[1].lat, 40.61701, 1e-6); cerca(p[1].lon, -3.585, 1e-6);
    });
    const mph = leeVbo(enVbo(f).replace('velocity kmh', 'velocity mph'), aqui); cerca(mph[0].v, 30 * 1.609344, 1e-3);
});

test('vbo: pasa la medianoche, se salta lo que no tiene satelites y avisa si no es un VBO', () => {
    const lugar = { lat: 40.617, lon: -3.585, v: 30 }, noche = DIA - MANANA % DIA - 40, aqui = Object.assign({ t: MANANA + noche }, lugar);
    const p = leeVbo(enVbo([0, 40, 80].map((t) => Object.assign({}, lugar, { t: noche + t }))), aqui);
    assert.deepStrictEqual(p.map((x) => x.t - p[0].t), [0, 40, 80]);
    const texto = enVbo([0, 40, 80].map((t) => Object.assign({}, lugar, { t }))), lineas = texto.split('\r\n'), i = lineas.indexOf('[data]') + 2;
    lineas[i] = '000 ' + lineas[i].split(' ')[1] + ' 0.0 0.0 0.0';
    assert.strictEqual(leeVbo(lineas.join('\r\n'), aqui).length, 2);
    assert.throws(() => leeVbo('hola', aqui), /no es un VBO/);
    assert.throws(() => leeVbo(texto.replace('sats time', 'sats tiempo'), aqui), /time/);
    assert.throws(() => leeVbo(texto, { t: MANANA, lat: 52, lon: 1 }), /otro sitio/);
});

/* ---------------- los tiempos ---------------- */
test('compara: en cada circuito, los tiempos del Dragy son los de verdad y los de la app, los del coche', async () => {
    const errores = [];
    for (const id of CIRCUITOS) {
        const s = await losDos(id, 3), r = compara(s.csv, enVbo(s.fixes));
        assert.deepStrictEqual(r.vueltas.map((v) => [v.n, Math.round(v.app)]), s.vueltas.map((v, i) => [i + 1, Math.round(v.ms)]), id);
        r.vueltas.forEach((v, i) => errores.push(Math.abs(v.dragy - s.verdad[i].ms)));
        cerca(r.reloj, 0, 60, id); assert(r.cada > 39 && r.cada < 41);
    }
    assert(percentil(errores, 0.95) < 10 && percentil(errores, 1) < 20, percentil(errores, 0.95) + ' ' + percentil(errores, 1));
});

test('compara: con menos posiciones por segundo mide igual de bien', async () => {
    const errores = [];
    for (const id of CIRCUITOS) {
        const s = await losDos(id, 3), r = compara(s.csv, enVbo(s.fixes.filter((f, i) => i % 5 === 0)));
        r.vueltas.forEach((v, i) => errores.push(Math.abs(v.dragy - s.verdad[i].ms)));
    }
    assert(percentil(errores, 0.95) < 15 && percentil(errores, 1) < 30, percentil(errores, 0.95) + ' ' + percentil(errores, 1));
});

test('compara: con el reloj del Dragy en hora local, o en la del GPS, sale lo mismo', async () => {
    const s = await losDos('jarama', 3), bien = compara(s.csv, enVbo(s.fixes));
    [HORA, -5 * HORA, 18000, DIA - 7 * HORA].forEach((mas) => {
        const r = compara(s.csv, enVbo(s.fixes, { mas }));
        r.vueltas.forEach((v, i) => cerca(v.dragy, bien.vueltas[i].dragy, 3, 'reloj ' + mas));
        const resto = ((mas - r.reloj) % DIA + DIA + DIA / 2) % DIA - DIA / 2;
        cerca(resto, 0, 100, 'reloj');
    });
});

test('compara: si el Dragy no estaba grabando en una meta, esa vuelta no tiene tiempo', async () => {
    const s = await losDos('jarama', 3), desde = s.verdad[1].desde - 5000;
    const r = compara(s.csv, enVbo(s.fixes.filter((f) => f.t > desde)));
    assert.deepStrictEqual(r.vueltas.map((v) => v.dragy === null), [true, false, false, false, false]);
});

test('compara: el Dragy 1,5 m por delante de la antena del coche no cambia los tiempos', async () => {
    const s = await losDos('jarama', 3), pl = G.plano(pista('jarama').circuito), xy = s.fixes.map(pl.xy);
    const delante = s.fixes.map((f, i) => { const a = xy[Math.max(0, i - 5)], b = xy[Math.min(xy.length - 1, i + 5)], h = G.rumbo(a, b); return Object.assign({}, f, pl.latLon({ x: xy[i].x + 1.5 * Math.cos(h), y: xy[i].y + 1.5 * Math.sin(h) })); });
    const r = compara(s.csv, enVbo(delante));
    r.vueltas.forEach((v, i) => cerca(v.dragy, s.verdad[i].ms, 15));
    cerca(r.delante, 1.5, 0.7, 'antena');
});

test('compara: otra tanda, u otro sitio, se dice y no se inventa', async () => {
    const s = await losDos('jarama', 3), otra = await losDos('kotarr', 3);
    assert.throws(() => compara(s.csv.split('\n')[0], enVbo(s.fixes)), /ninguna posición/);
    assert.throws(() => compara(s.csv, enVbo(otra.fixes)), /otro sitio/);
    assert.throws(() => compara(s.csv, enVbo(s.fixes.slice(0, 500))), /no coinciden/);
    assert.throws(() => compara(s.csv, enVbo(s.fixes.map((f) => Object.assign({}, f, { lat: f.lat + 0.01 })))), /no coinciden/);
});

test('compara.js: la tabla, y que decir si falta algo', async () => {
    const s = await losDos('jarama', 3), vbo = path.join(s.salida, 'dragy.vbo'); fs.writeFileSync(vbo, enVbo(s.fixes));
    const orden = (...mas) => spawnSync(process.execPath, [path.join(__dirname, 'compara.js')].concat(mas), { encoding: 'utf8' });
    const bien = orden(s.ruta, vbo);
    assert.strictEqual(bien.status, 0, bien.stderr); assert(/^ +1 +1:\d\d,\d{3} +1:\d\d,\d{3} +[+-]0,\d{3}$/m.test(bien.stdout), bien.stdout);
    assert(/25 posiciones por segundo/.test(bien.stdout)); assert(/Diferencia típica/.test(bien.stdout));
    const mal = orden(s.ruta); assert.strictEqual(mal.status, 1); assert(/uso:/.test(mal.stdout + mal.stderr));
    const cambiado = orden(vbo, s.ruta); assert.strictEqual(cambiado.status, 1); assert(/cabecera/.test(cambiado.stderr) && !/ at /.test(cambiado.stderr), cambiado.stderr);
});

corre();
