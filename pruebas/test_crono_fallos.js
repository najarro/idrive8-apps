'use strict';
// M Race Chrono: lo que el coche, el GPS o el disco pueden hacer mal. Ninguna vuelta falsa puede quedar como buena.
//   node pruebas/test_crono_fallos.js [parte del nombre]

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { test, corre, app } = require('./comun');
const { azar, pista, tanda, viaje } = require('./simulador');
const { monta, conCoche, carpeta, log, MANANA } = require('./montaje');

const G = app('geo'), { Almacen } = app('almacen');
const DIA = 86400000, ERROR_MS = 300, SI = () => true;

/** Una tanda en Jarama y las vueltas que salen cuando nada falla, con t: cuándo empezó cada una. */
function limpia(semilla) {
    const { fixes } = tanda(pista('jarama'), { semilla, vueltas: 6 }), m = monta(); m.da(fixes);
    const [s] = m.almacen.sesiones();
    return { fixes, vueltas: s.vueltas.map((v) => Object.assign({}, v, { t: s.empezada - MANANA + v.desde })) };
}
/** Las que no cuentan. Falla si alguna de las que sí cuentan tiene mal el tiempo. */
function malas(m, buenas, que) {
    const [v] = m.vueltas(); assert.strictEqual(v.length, buenas.length, que);
    v.forEach((x, i) => assert(x.motivo || Math.abs(x.ms - buenas[i].ms) < ERROR_MS, que + ': la ' + x.n + ' cuenta con ' + (x.ms - buenas[i].ms) + ' ms de error'));
    return v.filter((x) => x.motivo).map((x) => x.n);
}

/* ---------------- la hora y los mensajes ---------------- */
test('hora: si la del GPS salta menos de 2 s, esa vuelta no cuenta', () => {
    const { fixes, vueltas } = limpia(5), z = vueltas[2], lento = fixes.filter((f) => f.t > z.t && f.t < z.t + z.ms).reduce((m, f) => (f.v < m.v ? f : m));
    [-1900, -1000, -400, 400, 1000, 1900].forEach((salto) => [z.t + 40000, lento.t, z.t + z.ms - 2500].forEach((cuando) => {
        const m = conCoche(), que = 'salta ' + salto + ' en ' + Math.round((cuando - z.t) / 1000) + ' s';
        m.coche(fixes, { nmea: SI, utc: (f) => f.t + (f.t >= cuando ? salto : 0) });
        // el salto se nota por los metros: medio segundo, solo yendo deprisa; un segundo, no en la curva más lenta (límite conocido)
        if (Math.abs(salto) < (cuando === lento.t ? 1900 : cuando === z.t + z.ms - 2500 ? 0 : 1000)) return;
        assert.deepStrictEqual([malas(m, vueltas, que), m.cuenta.perdidas], [[3], 1], que);
    }));
});

test('hora: sin ella, un atasco de mensajes en la meta quita las dos vueltas; en otro sitio, ninguna', () => {
    const { fixes, vueltas } = limpia(5), z = vueltas[2];
    [1000, 2000, 2800].forEach((atasco) => {
        const con = (cuando) => { const m = conCoche(); m.coche(fixes, { red: SI, llega: (f) => (f.t >= cuando && f.t < cuando + atasco ? cuando + atasco : f.t) + 5000 }); return malas(m, vueltas, atasco + ' ms en ' + (cuando - z.t)); };
        // malas() ya comprueba que ninguna de las que cuentan tenga mal el tiempo, caiga donde caiga el atasco
        const quitadas = [-2500, -2000, -1500, -1000, -500, 0].map((antes) => con(z.t + antes));
        assert(quitadas.some((q) => q.join() === '2,3') && quitadas.every((q) => q.every((n) => n === 2 || n === 3)), atasco + ' ' + JSON.stringify(quitadas));
        assert.deepStrictEqual(con(z.t + 40000), [], String(atasco));
    });
});

test('hora: los mensajes que llegan tarde con su hora no quitan ninguna vuelta', () => {
    const { fixes, vueltas } = limpia(7), r = azar(3), meta = vueltas.map((v) => v.t + v.ms);
    const casos = {
        'hasta 0,8 s': (f) => f.t + 5000 + 800 * r(),
        'uno suelto, 2,5 s': (f, i) => f.t + 5000 + (i % 97 === 50 ? 2500 : 0),
        'un parón de 4 s tras cada meta': (f) => { const k = meta.filter((t) => f.t > t + 1000 && f.t < t + 5000)[0]; return (k ? k + 5000 : f.t) + 5000; },
    };
    Object.keys(casos).forEach((que) => { const m = conCoche(); m.coche(fixes, { nmea: SI, llega: casos[que] }); assert.deepStrictEqual([malas(m, vueltas, que), m.cuenta.perdidas], [[], 0], que); });
});

test('fuente: unas frases NMEA que llegan cada 4 s no le ganan a otra de una por segundo', () => {
    const { fixes, vueltas } = limpia(5), m = conCoche();
    m.coche(fixes, { nmea: (i) => i % 4 === 0, red: SI });
    assert.strictEqual(m.gps.estado().fuente, 'red'); assert.deepStrictEqual(malas(m, vueltas, 'NMEA lenta'), []);
});

/* ---------------- el disco y los dos procesos ---------------- */
test('dos procesos: si el segundo se muere, el primero cierra la sesion sin pisar sus vueltas', () => {
    const dir = carpeta(), t = tanda(pista('jarama'), { semilla: 1, vueltas: 8 }), en = (k) => t.verdad[k].desde + 40000, tramo = (a, b) => t.fixes.filter((f) => f.t >= a && f.t < b);
    const uno = monta({ dir }); uno.da(tramo(0, en(3)));
    const dos = monta({ dir, pid: process.ppid }); tramo(en(3), en(6)).forEach((f) => { uno.da([f]); dos.da([f]); });
    const enDisco = () => new Almacen({ dir: copia(dir), log }).sesiones(), [antes] = enDisco();
    fs.writeFileSync(path.join(dir, 'mando.json'), JSON.stringify({ pid: 999999999 }));
    uno.d.apagado();
    assert.deepStrictEqual(enDisco(), [Object.assign({}, antes, { cerrada: true })]);
    // y si el segundo ya la había cerrado, se queda como la dejó
    const otra = carpeta(), a = monta({ dir: otra }); a.da(tramo(0, en(3)));
    const b = monta({ dir: otra, pid: process.ppid }); tramo(en(3), en(6)).forEach((f) => { a.da([f]); b.da([f]); });
    b.d.apagado(); const texto = lee(otra); fs.writeFileSync(path.join(otra, 'mando.json'), JSON.stringify({ pid: 999999999 }));
    a.d.apagado(); assert.strictEqual(lee(otra), texto);
});
const lee = (dir) => fs.readdirSync(path.join(dir, 'sesiones')).map((n) => fs.readFileSync(path.join(dir, 'sesiones', n), 'utf8')).join('\n');
/** Para mirar lo guardado sin quitarle el mando a nadie. */
function copia(dir) { const d = carpeta(); fs.cpSync(dir, d, { recursive: true }); return d; }

test('disco: si ya estaba lleno al arrancar, la tanda se cronometra igual', () => {
    const { fixes } = tanda(pista('jarama'), { semilla: 1, vueltas: 4 }), escribe = fs.writeFileSync, bien = monta(); let difs = 0;
    bien.da(fixes, (e) => { if (e.dif !== null) difs++; });
    // con un mando de otro arranque, y sin él
    [true, false].forEach((viejo) => {
        const dir = carpeta(); if (viejo) fs.writeFileSync(path.join(dir, 'mando.json'), JSON.stringify({ pid: 999999999 }));
        let suyas = 0, m;
        fs.writeFileSync = () => { throw Object.assign(new Error('no queda sitio'), { code: 'ENOSPC' }); };
        try { m = monta({ dir }); m.da(fixes, (e) => { if (e.dif !== null) suyas++; }); } finally { fs.writeFileSync = escribe; }
        assert.deepStrictEqual([m.vueltas(), suyas, m.estado().mejorHoy], [bien.vueltas(), difs, bien.estado().mejorHoy]);
        // en cuanto hay sitio, la sesión entera se guarda
        m.d.apagado(); assert.deepStrictEqual(new Almacen({ dir, log }).sesiones().map((s) => [s.cerrada, s.vueltas.length]), [[true, 4]]);
    });
});

test('disco: con miles de recorridos guardados, hacer sitio no los suma uno por uno', () => {
    const a = new Almacen({ dir: null, log, maxBytes: 40000 }), punto = [{ t: 0, lat: 40, lon: -3, v: 1, odo: 0 }, { t: 1000, lat: 40.1, lon: -3, v: 1, odo: 1 }];
    let sumas = 0; const { archivos } = a, total = archivos.total.bind(archivos); archivos.total = () => { sumas++; return total(); };
    for (let n = 1; n <= 2000; n++) a.guardaRecorrido('s-1', n, punto);
    assert(total() <= 40000, String(total())); assert(sumas <= 2000, sumas + ' sumas para 2000 recorridos');
});

/* ---------------- circuitos aprendidos ---------------- */
/** Un óvalo con esos semiejes, a una posición por segundo. */
function ovalo(ancho, alto, vueltas) {
    const p = G.plano({ lat: 50.34, lon: 6.95, rumbo: 0 }), esquinas = Array.from({ length: 721 }, (_, i) => i * Math.PI / 360);
    const una = esquinas.slice(1).map((a) => p.latLon({ x: ancho * Math.cos(a), y: alto * Math.sin(a) * (1 + 0.15 * Math.sin(5 * a)) }));
    return viaje(Array.from({ length: vueltas }, () => una).reduce((r, x) => r.concat(x), []), 170, 3);
}

test('circuito nuevo: uno de 20 km, con la meta a mas de 3 km de la otra punta, tambien se cronometra', () => {
    const almacen = new Almacen({ dir: null, log }), fixes = ovalo(3900, 2500, 5), m = monta({ almacen, circuitos: [], pantalla: true }); m.da(fixes); m.d.apagado();
    assert.deepStrictEqual(m.almacen.sesiones().map((s) => s.vueltas.length >= 3), [true]);
    const luego = monta({ almacen, circuitos: [], empieza: MANANA + DIA }); luego.da(fixes);
    assert.deepStrictEqual(almacen.sesiones().map((s) => [s.dia, s.vueltas.length >= 3]), [['2026-12-26', true], ['2026-12-25', true]]);
    // y la sesión acaba al alejarse de verdad
    const [c] = almacen.circuitos(), lejos = { lat: c.lat + 0.2, lon: c.lon }, z = fixes[fixes.length - 1];
    luego.da(viaje([z, lejos], 100, 1, z.t + 1000)); assert.strictEqual(almacen.sesiones()[0].cerrada, true);
});

test('circuito nuevo: dar la vuelta por la autovia para volver a pasar no deja nada guardado', () => {
    const p = G.plano({ lat: 41.8, lon: -4.2, rumbo: 0 });
    const ruta = [[0, 0], [9000, 0], [9200, -150], [9000, -300], [3000, -300], [2800, -150], [3000, 0], [12000, 0]].map(([x, y]) => p.latLon({ x, y }));
    const dir = carpeta(), m = monta({ dir, pantalla: true }); let rodando = false;
    m.da(viaje(ruta, 118, 1), (e) => { rodando = rodando || e.fase === 'rodando'; }); m.d.apagado();
    assert(rodando, 'el viaje sirve para la prueba: parece un circuito');
    assert.deepStrictEqual([m.almacen.circuitos(), m.almacen.sesiones()], [[], []]);
    assert.deepStrictEqual(['sesiones', 'recorridos'].map((d) => fs.readdirSync(path.join(dir, d))), [[], []]);
    // lo mismo si se quedó abierta porque la app se cerró de golpe: se quita al empezar la siguiente
    const roto = carpeta(); monta({ dir: roto, pantalla: true }).da(viaje(ruta, 118, 1).filter((f, i, l) => i < l.length - 60));
    const antes = new Almacen({ dir: copia(roto), log }).circuitos().length, luego = monta({ dir: roto, empieza: MANANA + DIA });
    luego.da(tanda(pista('jarama'), { semilla: 1, vueltas: 2 }).fixes);
    assert.deepStrictEqual([antes, luego.almacen.circuitos(), luego.almacen.sesiones().map((s) => s.circuito)], [1, [], ['jarama']]);
});

corre();
