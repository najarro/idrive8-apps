'use strict';
// M Race Chrono: del GPS del coche a posiciones con hora, velocidad y metros recorridos.
//   node pruebas/test_crono_gps.js [parte del nombre]

const assert = require('assert');
const { test, corre, cerca, app, mide, percentil } = require('./comun');
const { pista, tanda, azar } = require('./simulador');

const F = app('formatos'), { Gps } = app('gps'), { lista } = app('circuitos');

const RED = 'de.bmw.infotainment.GPSData', SAT = 'de.bmw.infotainment.SatellitePositioning', COCHE = 'de.bmw.infotainment.vehicle.Vehicle2';
const NAV = 'de.bmw.infotainment.navigation.positioning.Positioning', GNSS = 'de.bmw.sensors.gnss.GnssPositioning';

/* ---------------- lo que manda el coche ---------------- */
const suma = (s) => '$' + s + '*' + ('0' + Array.from(s).reduce((x, c) => x ^ c.charCodeAt(0), 0).toString(16).toUpperCase()).slice(-2);
const dos = (n) => (n < 10 ? '0' : '') + n;
const hhmmss = (ms) => { const s = Math.floor(ms / 1000) % 86400; return dos(Math.floor(s / 3600)) + dos(Math.floor(s / 60) % 60) + dos(s % 60) + '.' + ('00' + ms % 1000).slice(-3); };
const grados = (x, cifras) => { const g = Math.floor(x); return ('00' + g).slice(-cifras) + ('0' + ((x - g) * 60).toFixed(5)).slice(-8); };
const RMC = (utc, lat, nudos) => suma('GNRMC,' + hhmmss(utc) + ',A,' + grados(lat, 2) + ',N,00334.00000,W,' + (nudos === undefined ? '' : nudos) + ',,251226,,,A');
const GGA = (utc, lat, hdop) => suma('GNGGA,' + hhmmss(utc) + ',' + grados(lat, 2) + ',N,00334.00000,W,1,12,' + hdop + ',600.0,M,50.0,M,,');
const nmea = (...frases) => ({ nmeaString: frases.join('\r\n') + '\r\n' });
const enRed = (lat) => ({ statusGPSLatitudeCAN: Math.round(lat * 3600000) + 2147483648, statusGPSLongitudeCAN: 2147483648 - 12840000 });
const vel = (kmh) => ({ speedVehicleCentreOfGravity: kmh === null ? 65535 : Math.round(kmh / 0.015625) });

/** Un Gps con reloj de mano. Cada segundo de rueda() llega un mensaje por fuente, en su sitio de la recta. */
function monta(o) {
    const reloj = { t: 5000 }, fixes = [], perdidas = [], lineas = [];
    const gps = new Gps({ signals: o && o.signals, reloj: () => reloj.t, log: { info: (m) => lineas.push(m), warn: (m) => lineas.push(m) }, alFix: (f) => fixes.push(f), alPerder: () => perdidas.push(reloj.t) });
    const lat = () => 40.6 + reloj.t * 0.0000003;
    const da = {
        red: () => gps.recibe(RED, 'GPSPositionCAN', enRed(lat())),
        nmea: (utc) => gps.recibe(SAT, 'updatePosition', nmea(RMC(utc === undefined ? 36000000 + reloj.t : utc, lat()))),
        gga: (hdop) => gps.recibe(SAT, 'updatePosition', nmea(GGA(36000000 + reloj.t, lat(), hdop))),
        gnss: () => gps.recibe(GNSS, 'positioning', { latitude: lat(), longitude: -3.5666 }),
        vel: (kmh) => gps.recibe(COCHE, 'statusCarSpeed2', vel(kmh)),
    };
    /** segundos de marcha; cuantas: { red: 1, nmea: 1 } mensajes por segundo de cada una */
    const rueda = (segundos, cuantas) => {
        for (let s = 0; s < segundos; s++) {
            for (let d = 0; d < 10; d++) {
                reloj.t += 100;
                Object.keys(cuantas).forEach((id) => { if ((d + 1) % (10 / cuantas[id]) === 0) da[id](); });
            }
            gps.tic();
        }
    };
    da.vel(100);
    return { gps, reloj, fixes, perdidas, lineas, da, rueda };
}

/* ---------------- formatos.js ---------------- */
test('formatos: grados de una frase NMEA', () => {
    const lee = (campos) => F.nmea(nmea(suma('GNRMC,123519.40,A,' + campos + ',048.6,,251226,,,A')));
    const p = lee('4807.03800,N,01131.00000,E');
    cerca(p.lat, 48.1173, 1e-6); cerca(p.lon, 11.516667, 1e-6); cerca(p.kmh, 90.0, 0.01);
    assert.strictEqual(p.utc, ((12 * 60 + 35) * 60 + 19.4) * 1000);
    const q = lee('3330.00000,S,07040.50000,W');
    cerca(q.lat, -33.5, 1e-9); cerca(q.lon, -70.675, 1e-9);
    assert.notStrictEqual(p.clave, q.clave);
});

test('formatos: grados de la red del coche y de las demas', () => {
    const r = F.red('CAN')(enRed(40.6171));
    cerca(r.lat, 40.6171, 1e-6); cerca(r.lon, -3.566667, 1e-6);
    cerca(F.red('MOST')({ dentro: { statusGPSLatitudeMOST: String(2147483648 + 3600000), statusGPSLongitudeMOST: 2147483648 } }).lat, 1, 1e-9);
    const n = F.navegacion({ latitude: 40.5, longitude: -3.5 });
    assert.deepStrictEqual([n.lat, n.lon], [40.5, -3.5]);
    assert.deepStrictEqual([F.fix({ fixType: 3, position: { latitude: 40.5, longitude: -3.5 } }).lat, F.fix({ fixType: 'FIX_1D', latitude: 40.5, longitude: -3.5 }).clave], [40.5, null]);
    cerca(F.velocidadRed('CAN')({ speedGPSCAN: 32768 + 2778 }), 100, 0.01);
    assert.strictEqual(F.velocidadRed('CAN')({ speedGPSCAN: 65535 }), null);
});

test('formatos: lo que no es una posicion en grados se descarta', () => {
    const nada = (p) => assert.strictEqual(p.clave, null, JSON.stringify(p));
    nada(F.cualquiera({ latitude: 484000000, longitude: 41000000 })); nada(F.cualquiera({ latitude: 48, longitude: 11 }));
    nada(F.cualquiera({ latitude: 91.5, longitude: 11.5 })); nada(F.cualquiera({ latitude: 45.5, longitude: 180.5 }));
    nada(F.cualquiera({ latitude: NaN, longitude: 1.5 })); nada(F.cualquiera(null)); nada(F.cualquiera({}));
    assert.strictEqual(F.cualquiera({ latitude: 45.5, longitude: 3.25 }).lat, 45.5);
    nada(F.navegacion({ latitude: 40.5, longitude: 181 })); nada(F.navegacion({ latitude: 40.5, longitude: 3.5, coordinatesValid: false })); nada(F.navegacion({ latitude: 0, longitude: 0 }));
    nada(F.red('CAN')({ statusGPSLatitudeCAN: 2147483647, statusGPSLongitudeCAN: 2147483647 })); nada(F.red('CAN')(undefined));
    nada(F.nmea({ nmeaString: RMC(0, 40.5).replace('A,', 'V,') })); nada(F.nmea({ nmeaString: RMC(0, 40.5).slice(0, -1) + 'X' }));
    nada(F.nmea(nmea(suma('GNRMC,000000.00,A,9907.00000,N,01131.00000,E,,,251226,,,A'))));
    nada(F.nmea(nmea(suma('GNRMC,000000.00,A,basura,N,01131.00000,E,,,251226,,,A'))));
});

/* ---------------- gps.js: que fuente ---------------- */
test('gps: prefiere NMEA con hora aunque otra de mas posiciones por segundo', () => {
    const m = monta();
    m.rueda(15, { red: 5, nmea: 1 });
    assert.strictEqual(m.gps.estado().fuente, 'nmea');
    const n = m.fixes.length; m.rueda(10, { red: 5, nmea: 1 });
    assert.strictEqual(m.fixes.length - n, 10);
});

test('gps: sin NMEA, la que mas posiciones nuevas da', () => {
    const m = monta();
    m.rueda(3, { red: 1 }); assert.strictEqual(m.gps.estado().fuente, 'red');
    m.rueda(15, { red: 1, gnss: 5 }); assert.strictEqual(m.gps.estado().fuente, 'gnss');
    assert(m.lineas.some((l) => /gnss/.test(l)), 'queda en el registro');
    // muchos mensajes con la misma posición no son muchas posiciones
    const r = monta(), fija = { latitude: 40.61, longitude: -3.56 };
    for (let i = 0; i < 200; i++) { r.reloj.t += 100; r.gps.recibe(GNSS, 'positioning', fija); if (i % 10 === 9) { r.da.red(); r.gps.tic(); } }
    assert.strictEqual(r.gps.estado().fuente, 'red');
});

test('gps: en vuelta no cambia de fuente aunque aparezca otra mejor', () => {
    const m = monta();
    m.rueda(5, { red: 1 }); m.gps.enVuelta = true;
    m.rueda(30, { red: 1, nmea: 1, gnss: 5 });
    assert.strictEqual(m.gps.estado().fuente, 'red'); assert.strictEqual(m.fixes.length, 35);
    m.gps.enVuelta = false; m.rueda(2, { red: 1, nmea: 1 });
    assert.strictEqual(m.gps.estado().fuente, 'nmea');
    assert.deepStrictEqual(m.perdidas, []);
});

test('gps: si la fuente calla mas de 10 s en vuelta y hay otra, sigue con ella y lo dice una vez', () => {
    const m = monta();
    m.rueda(5, { nmea: 1, red: 1 }); m.gps.enVuelta = true;
    m.rueda(9, { red: 1 }); assert.deepStrictEqual([m.perdidas.length, m.gps.estado().fuente], [0, 'nmea']);
    m.rueda(5, { red: 1 }); assert.deepStrictEqual([m.perdidas.length, m.gps.estado().fuente], [1, 'red']);
    m.rueda(10, { red: 1, nmea: 1 }); assert.deepStrictEqual([m.perdidas.length, m.gps.estado().fuente], [1, 'red'], 'la vuelta sigue con la nueva');
    const solo = monta();
    solo.rueda(5, { nmea: 1 }); solo.gps.enVuelta = true; solo.rueda(40, {});
    assert.deepStrictEqual([solo.perdidas.length, solo.gps.estado().fuente], [0, 'nmea']);
    solo.rueda(3, { nmea: 1 }); assert.strictEqual(solo.fixes.length, 8);
});

test('gps: una fuente que en marcha se queda clavada cuenta como callada', () => {
    const m = monta(), fija = enRed(40.7);
    m.rueda(5, { red: 1 }); m.gps.enVuelta = true;
    for (let i = 0; i < 12; i++) { m.gps.recibe(RED, 'GPSPositionCAN', fija); m.rueda(1, { nmea: 1 }); }
    assert.deepStrictEqual([m.perdidas.length, m.gps.estado().fuente], [1, 'nmea']);
});

/* ---------------- gps.js: que sale ---------------- */
test('gps: la misma posicion repetida pasa parado y en marcha no', () => {
    const m = monta(), fija = enRed(40.7), diez = () => { const n = m.fixes.length; for (let i = 0; i < 10; i++) { m.reloj.t += 1000; m.gps.recibe(RED, 'GPSPositionCAN', fija); } return m.fixes.length - n; };
    assert.strictEqual(diez(), 1);
    m.da.vel(4); assert.strictEqual(diez(), 10);
    m.da.vel(6); assert.strictEqual(diez(), 0);
});

test('gps: RMC y GGA en mensajes sueltos son una sola posicion', () => {
    const m = monta();
    for (let i = 0; i < 10; i++) { m.reloj.t += 1000; m.da.nmea(); m.reloj.t += 30; m.da.gga(0.9); m.reloj.t -= 30; }
    assert.strictEqual(m.fixes.length, 10);
    const solo = monta();
    solo.rueda(5, {}); for (let i = 0; i < 10; i++) { solo.reloj.t += 1000; solo.da.gga(0.9); }
    assert.strictEqual(solo.fixes.length, 10, 'si no manda RMC, vale GGA');
});

test('gps: la hora es la del GPS, no la de llegada', () => {
    const m = monta(), retraso = [40, 300, 90, 0, 210, 120, 260, 30];
    retraso.forEach((r, i) => { m.reloj.t = 10000 + i * 1000 + r; m.da.nmea(43200000 + i * 1000); });
    assert.strictEqual(m.fixes.length, 8);
    m.fixes.forEach((f, i) => { assert.strictEqual(f.t, 10040 + i * 1000); assert.strictEqual(f.llego, 10000 + i * 1000 + retraso[i]); });
    const sin = monta(); sin.rueda(3, { red: 1 });
    sin.fixes.forEach((f) => assert.strictEqual(f.t, f.llego));
});

test('gps: pasa la medianoche UTC sin saltos', () => {
    const m = monta();
    [86398000, 86399000, 0, 1000].forEach((utc) => { m.reloj.t += 1000; m.da.nmea(utc); });
    assert.deepStrictEqual(m.fixes.map((f) => f.t - m.fixes[0].t), [0, 1000, 2000, 3000]);
    assert.deepStrictEqual(m.perdidas, []);
});

test('gps: si la hora del GPS salta 18 s lo dice una vez y no deja ningun hueco', () => {
    const m = monta(); let utc = 36000000;
    const sigue = (n) => { for (let i = 0; i < n; i++) { m.reloj.t += 1000; utc += 1000; m.da.nmea(utc); } };
    sigue(10); utc += 18000; sigue(10); utc -= 18000; sigue(10);
    assert.strictEqual(m.perdidas.length, 2, 'una por salto');
    assert.strictEqual(m.fixes.length, 30);
    m.fixes.forEach((f, i) => { if (i) cerca(f.t - m.fixes[i - 1].t, 1000, 1); });
});

test('gps: t nunca repite ni retrocede y no se separa de la llegada', () => {
    const m = monta(); let utc = 36000000;
    [0, 1000, 1000, 2000, -40000, 3000, 90000, 4000, 5000, 5000, 6000].forEach((mas, i) => { m.reloj.t += i % 3 === 0 ? 20 : 990; m.da.nmea(utc + mas); m.da.red(); if (i % 2) m.gps.tic(); });
    m.rueda(5, { red: 5 }); m.rueda(5, { red: 5, nmea: 1 }); m.rueda(14, { red: 2 });
    assert(m.fixes.length > 15, String(m.fixes.length));
    m.fixes.forEach((f, i) => { assert(!i || f.t > m.fixes[i - 1].t, 'en ' + i); assert(Math.abs(f.t - f.llego) < 2000, 'en ' + i); });
});

/* ---------------- gps.js: velocidad y metros ---------------- */
test('gps: odo suma la velocidad del coche', () => {
    const m = monta();
    m.rueda(37, { red: 1 });
    cerca(m.fixes[m.fixes.length - 1].odo - m.fixes[0].odo, 1000, 10);
    m.fixes.forEach((f) => cerca(f.v, 27.78, 0.01));
});

test('gps: los metros son los del momento de la posicion, no los de cuando llega', () => {
    const m = monta();
    [0, 400, 0, 200].forEach((r, i) => { m.reloj.t = 10000 + i * 1000 + r; m.da.nmea(43200000 + i * 1000); });
    assert.strictEqual(m.fixes.length, 4);
    m.fixes.forEach((f, i) => { if (i) cerca(f.odo - m.fixes[i - 1].odo, 27.78, 0.05); });
});

test('gps: 65535 no es velocidad; sin la del coche se usa la del GPS, y si no la calcula', () => {
    const m = monta(); m.da.vel(null);
    m.reloj.t += 1000; m.gps.recibe(SAT, 'updatePosition', nmea(RMC(36000000, 40.6, '054.0')));
    cerca(m.fixes[0].v, 27.78, 0.01); cerca(m.gps.estado().kmh, 100, 0.1);
    const r = monta(); r.da.vel(null);
    r.gps.recibe(RED, 'GPSPositionExtendedCAN', { speedGPSCAN: 32768 + 2778 }); r.reloj.t += 1000; r.da.red();
    cerca(r.fixes[0].v, 27.78, 0.01);
    const n = monta(); n.da.vel(null); n.rueda(5, { red: 1 });
    cerca(n.fixes[4].v, 33.4, 0.5); assert.strictEqual(n.fixes[0].v, 0);
});

test('gps: si el coche deja de dar la velocidad no se queda con la ultima', () => {
    const subs = {}, m = monta({ signals: { watch: (iface) => Promise.resolve(subs[iface] = { iface, available: true, error: null }) } });
    return m.gps.empieza().then(() => {
        m.rueda(2, { red: 1 }); assert.strictEqual(m.gps.estado().enMarcha, true);
        subs[COCHE].available = false; m.gps.tic();
        assert.deepStrictEqual([m.gps.estado().kmh, m.gps.estado().enMarcha], [null, false]);
    });
});

test('gps: en marcha es a mas de 3 km/h', () => {
    const m = monta(), con = (kmh) => { m.da.vel(kmh); return m.gps.estado().enMarcha; };
    assert.deepStrictEqual([0, 2.9, 3.1, 80].map(con), [false, false, true, true]);
});

/* ---------------- gps.js: como va ---------------- */
test('gps: senal bien, floja o sin ella', () => {
    const senal = (m) => m.gps.estado().senal;
    const m = monta(); assert.strictEqual(senal(m), 'sin');
    m.rueda(10, { nmea: 1 }); assert.strictEqual(senal(m), 'bien');
    m.da.gga(2.5); assert.strictEqual(senal(m), 'bien');
    m.da.gga(2.6); assert.strictEqual(senal(m), 'flojo');
    m.da.gga(1.0); m.reloj.t += 2000; assert.strictEqual(senal(m), 'bien');
    m.reloj.t += 1; assert.strictEqual(senal(m), 'flojo');
    m.reloj.t += 2999; assert.strictEqual(senal(m), 'flojo');
    m.reloj.t += 1; assert.strictEqual(senal(m), 'sin');
    const lenta = monta();
    for (let i = 0; i < 12; i++) { lenta.reloj.t += 1500; lenta.da.red(); }
    assert.strictEqual(senal(lenta), 'flojo', 'una cada segundo y medio');
});

test('gps: se suscribe a todas las fuentes y a la velocidad, y solo lee', () => {
    const pedidos = [], m = monta({ signals: { watch: (iface, instancia, h) => { pedidos.push([iface, instancia, Object.keys(h)]); h[Object.keys(h)[0]](undefined); return Promise.resolve({ iface, available: false, error: 'no esta' }); } } });
    return m.gps.empieza().then(() => {
        const de = (iface) => pedidos.filter((p) => p[0] === iface)[0];
        assert.strictEqual(pedidos.length, 7);
        assert.deepStrictEqual(de(COCHE)[2], ['statusCarSpeed2']); assert.deepStrictEqual(de(RED)[2], ['GPSPositionCAN', 'GPSPositionExtendedCAN']);
        assert.strictEqual(de(NAV)[1], 'Main_Instance'); assert.strictEqual(de(SAT)[1], '1');
        assert.deepStrictEqual([m.fixes.length, m.gps.estado().senal], [0, 'sin']);
    });
});

/* ---------------- del coche al tiempo de vuelta ---------------- */
test('gps: una tanda en Jarama por la red del coche o por NMEA da los mismos tiempos', () => {
    const jarama = lista().filter((c) => c.id === 'jarama')[0], t = tanda(pista('jarama'), { semilla: 5, vueltas: 6 });
    const letra = (x, cifras, si, no) => grados(Math.abs(x), cifras) + ',' + (x < 0 ? no : si);
    const linea = (f) => nmea(suma('GNRMC,' + hhmmss((36000000 + Math.round(f.t)) % 86400000) + ',A,' + letra(f.lat, 2, 'N', 'S') + ',' + letra(f.lon, 3, 'E', 'W') + ',,,251226,,,A'));
    const enCan = (f) => ({ statusGPSLatitudeCAN: Math.round(f.lat * 3600000) + 2147483648, statusGPSLongitudeCAN: Math.round(f.lon * 3600000) + 2147483648 });
    const directo = mide(jarama, t.fixes).vueltas;
    // con la hora del GPS no puede cambiar nada; sin ella, lo que baila la llegada de los mensajes (hasta 80 ms)
    [[SAT, 'updatePosition', linea, 5], [RED, 'GPSPositionCAN', enCan, 100]].forEach(([iface, miembro, escribe, margen]) => {
        const m = monta(), r = azar(9), cero = t.fixes[0].t - 1000;
        t.fixes.forEach((f) => { m.reloj.t = Math.max(m.reloj.t, f.t - cero + 5000 + r() * 80); m.da.vel(f.v * 3.6); m.gps.recibe(iface, miembro, escribe(f)); m.gps.tic(); });
        const { vueltas } = mide(jarama, m.fixes), errores = vueltas.map((v, i) => Math.abs(v.ms - directo[i].ms));
        assert(vueltas.length >= 5 && vueltas.length === directo.length && m.perdidas.length === 0, miembro + ' ' + vueltas.length);
        assert(percentil(errores, 1) < margen, miembro + ' ' + errores.map(Math.round));
        vueltas.forEach((v) => assert.strictEqual(v.motivo, null));
    });
});

corre();
