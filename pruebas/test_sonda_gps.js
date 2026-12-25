'use strict';
// Sonda GPS: el ritmo (medidor.js), los formatos (formatos.js), las fuentes (sonda.js) y el dibujo (pantalla.js),
// sin coche ni SDK:
//   node pruebas/test_sonda_gps.js

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');

const ROOT = path.join(__dirname, '..'), KIT = path.join(ROOT, 'kit', 'runtime'), APP = path.join(ROOT, 'apps', 'sonda_gps');
const load = Module._load;
Module._load = function (req, parent, isMain) {
    if (req.startsWith('./kit/')) return load.call(this, path.join(KIT, req.slice(6)), parent, isMain);
    return load.call(this, req, parent, isMain);
};

const { Medidor } = require(path.join(APP, 'medidor'));
const F = require(path.join(APP, 'formatos'));
const { Sonda, FUENTES } = require(path.join(APP, 'sonda'));
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const cerca = (a, b, margen, que) => assert(Math.abs(a - b) <= margen, (que || '') + ' ' + a + ' no es ' + b);

/* ---------------- medidor.js ---------------- */
test('ritmo: diez mensajes por segundo, con el hueco menor, tipico y mayor', () => {
    const m = new Medidor();
    [0, 100, 200, 290, 400, 500].forEach((t) => m.nuevo(t));
    const d = m.datos();
    assert.strictEqual(d.total, 6);
    cerca(d.ritmo, 10, 0.001);
    assert.deepStrictEqual([d.min, d.tipico, d.max], [90, 100, 110]);
});

test('ritmo: con uno solo no se inventa nada', () => {
    const m = new Medidor();
    assert.deepStrictEqual(m.datos(), { total: 0, huecos: 0, ritmo: null, min: null, tipico: null, max: null });
    m.nuevo(5);
    assert.strictEqual(m.datos().ritmo, null);
});

test('ritmo: un corte no cuenta como hueco', () => {
    const m = new Medidor();
    m.nuevo(0); m.nuevo(1000); m.corte(); m.nuevo(90000); m.nuevo(91000);
    const d = m.datos();
    assert.deepStrictEqual([d.total, d.huecos, d.max], [4, 2, 1000]);
});

test('ritmo: dos mensajes en el mismo instante no dan un ritmo infinito', () => {
    const m = new Medidor();
    m.nuevo(7); m.nuevo(7);
    assert.strictEqual(m.datos().ritmo, null);
});

/* ---------------- formatos.js ---------------- */
const suma = (s) => '$' + s + '*' + ('0' + Array.from(s).reduce((x, c) => x ^ c.charCodeAt(0), 0).toString(16).toUpperCase()).slice(-2);
// posiciones de mentira: el ejemplo de la norma NMEA
const RMC = (hora, lat, nudos) => suma('GNRMC,' + hora + ',A,' + (lat || '4807.03800') + ',N,01131.00000,E,' + (nudos || '022.40') + ',084.4,251226,,,A');
const GGA = (hora, q) => suma('GNGGA,' + hora + ',4807.03800,N,01131.00000,E,' + (q === undefined ? 1 : q) + ',14,0.8,545.4,M,46.9,M,,');

test('red del coche: posicion valida, vacia y sin satelites', () => {
    const lee = F.red('CAN');
    const v = { statusGPSLatitudeCAN: 2323529010, statusGPSLongitudeCAN: 2156016555 };
    assert.strictEqual(lee(v).clave, '2323529010,2156016555');
    assert.strictEqual(lee({ statusGPSLatitudeCAN: 2147483647, statusGPSLongitudeCAN: 2147483647 }).clave, null);
    assert.strictEqual(lee({ statusGPSLatitudeCAN: 4294967295, statusGPSLongitudeCAN: 4294967295 }).clave, null);
    // un entero con signo es el mismo numero
    assert.strictEqual(lee({ statusGPSLatitudeCAN: 2323529010 - 4294967296, statusGPSLongitudeCAN: 2156016555 - 4294967296 }).clave, '2323529010,2156016555');
    [null, undefined, 5, {}, { statusGPSLatitudeCAN: 'x', statusGPSLongitudeCAN: null }].forEach((x) => assert.strictEqual(lee(x).clave, null));
});

test('red del coche: velocidad GPS en centesimas de m/s desde 32768', () => {
    const lee = F.velocidadRed('CAN');
    cerca(lee({ speedGPSCAN: 32768 + 2778 }).kmh, 100, 0.02);
    assert.strictEqual(lee({ speedGPSCAN: 32768 + 2778 }).bruto, 35546);
    assert.deepStrictEqual(lee({ speedGPSCAN: 65535 }), { kmh: null, bruto: 65535 });
    assert.deepStrictEqual(lee({ speedGPSCAN: 17000 }), { kmh: null, bruto: 17000 });      // otra escala: se apunta en bruto
    assert.deepStrictEqual(lee({}), { kmh: null, bruto: null });
});

test('navegacion: grados y si valen', () => {
    assert.strictEqual(F.navegacion({ latitude: 48.1, longitude: 11.5, coordinatesValid: true }).clave, '48.1,11.5');
    assert.strictEqual(F.navegacion({ latitude: 0, longitude: 0, coordinatesValid: false }).clave, null);
    assert.strictEqual(F.navegacion({ latitude: 0, longitude: 0 }).clave, null);
    assert.strictEqual(F.navegacion({ position: { latitude: 48.1, longitude: 11.5, coordinatesValid: true } }).clave, '48.1,11.5');
});

test('fix de la navegacion: solo con 2D o 3D', () => {
    const pos = { latitude: 48.1, longitude: 11.5, coordinatesValid: true };
    assert.strictEqual(F.fix({ fixType: 3, position: pos }).clave, '48.1,11.5');
    assert.strictEqual(F.fix({ fixType: 'FIX_2D', position: pos }).clave, '48.1,11.5');
    assert.strictEqual(F.fix({ fixType: 0, position: pos }).clave, null);
    assert.strictEqual(F.fix({ fixType: 'NO_FIX', position: pos }).clave, null);
});

test('NMEA: posicion, velocidad, hora y calidad', () => {
    const r = F.nmea({ nmeaString: RMC('123519.40') + '\r\n' + GGA('123519.40') + '\r\n' });
    assert.strictEqual(r.clave, '4807.03800N01131.00000E');
    cerca(r.kmh, 41.48, 0.01);
    assert.strictEqual(r.utc, ((12 * 60 + 35) * 60 + 19) * 1000 + 400);
    assert.deepStrictEqual([r.satelites, r.hdop, r.malas], [14, 0.8, 0]);
    assert.deepStrictEqual(r.tipos, ['GNRMC', 'GNGGA']);
});

test('NMEA: una suma mala o sin satelites no es una posicion', () => {
    const rota = RMC('123519').replace('4807', '4907');
    assert.deepStrictEqual([F.nmea({ nmeaString: rota }).clave, F.nmea({ nmeaString: rota }).malas], [null, 1]);
    assert.strictEqual(F.nmea({ nmeaString: GGA('123519', 0) }).clave, null);
    assert.strictEqual(F.nmea({ nmeaString: suma('GNRMC,123519,V,,,,,,,251226,,,N') }).clave, null);
    ['', 'hola', null, undefined].forEach((s) => assert.strictEqual(F.nmea({ nmeaString: s }).clave, null));
    assert.strictEqual(F.nmea(null).clave, null);
});

test('formatos sin documentar: cambia o no cambia, y cero no vale', () => {
    assert.strictEqual(F.cualquiera({ longitude: 137000000, latitude: 573000000 }).clave, '573000000,137000000');
    assert.strictEqual(F.cualquiera({ longitude: 0, latitude: 0 }).clave, null);
    assert.strictEqual(F.cualquiera({ nmeaString: RMC('123519') }).clave, '4807.03800N01131.00000E');
    assert.strictEqual(F.cualquiera({ algo: 1 }).clave, null);
});

test('los nombres de lo que llega se apuntan sin sus valores', () => {
    const s = F.miembros({ latitude: 48.123456, dentro: { fix: true, texto: 'abc' }, lista: [1, 2] });
    assert.strictEqual(s, 'latitude:number dentro{fix:boolean texto:string} lista:array');
    assert(!/48|abc/.test(s));
    assert.strictEqual(F.miembros(null), 'nada');
});

/* ---------------- sonda.js ---------------- */
const GPS = 'de.bmw.infotainment.GPSData', SAT = 'de.bmw.infotainment.SatellitePositioning', VEL = 'de.bmw.infotainment.vehicle.Vehicle2';
const NAV = 'de.bmw.infotainment.navigation.positioning.Positioning';
const log = () => { const l = { lineas: [] }; ['info', 'warn', 'error'].forEach((k) => { l[k] = (m) => l.lineas.push(m); }); return l; };

/** Un coche simulado: da(iface, miembro, valor) es un mensaje; hay = los servicios que tiene. */
async function coche(hay, o) {
    o = o || {};
    const manejadores = {}, reloj = { t: 1000 }, l = log();
    const signals = {
        watch(iface, instancia, h) {
            manejadores[iface] = h;
            const si = hay.indexOf(iface) >= 0;
            return Promise.resolve({ iface, available: si, error: si || o.callados ? null : 'Error: no SOME/IP config for ' + iface, proxy: { getValue: (m) => Promise.resolve(o.valor ? o.valor(m) : null) }, shutdown: () => Promise.resolve() });
        },
    };
    const sonda = new Sonda({ signals, log: l, reloj: () => reloj.t, faltan: o.faltan });
    await sonda.empieza();
    const da = (iface, miembro, v) => manejadores[iface][miembro](v);
    const fuente = (id) => sonda.estado().fuentes.find((f) => f.id === id);
    return { sonda, reloj, da, fuente, l, manejadores };
}
const pos = (n) => ({ statusGPSLatitudeCAN: 2323529010 + n, statusGPSLongitudeCAN: 2156016555 });
const vel = (kmh) => ({ speedVehicleCentreOfGravity: Math.round(kmh / 0.015625) });

test('cada fuente dice lo suyo: no esta, sin servicio, no manda nada', async () => {
    const c = await coche([GPS]);
    assert.strictEqual(c.fuente('red').situacion, 'muda');
    assert.strictEqual(c.fuente('nmea').situacion, 'falta');
    const d = await coche([], { callados: true });
    assert.strictEqual(d.fuente('red').situacion, 'espera');
});

test('lo que la instalacion ha quitado sale como que no esta', async () => {
    const c = await coche([GPS, NAV], { faltan: { [NAV + ': rawPositionData']: 'x' } });
    assert.strictEqual(c.fuente('fix').situacion, 'falta');
    assert.strictEqual(c.fuente('nav').situacion, 'muda');
});

test('en marcha se mide el ritmo de los mensajes y el de las posiciones nuevas', async () => {
    const c = await coche([GPS, VEL]);
    c.da(VEL, 'statusCarSpeed2', vel(90));
    // diez mensajes por segundo que solo traen una posicion nueva por segundo
    for (let i = 0; i <= 100; i++) { c.reloj.t = 1000 + i * 100; c.da(GPS, 'GPSPositionCAN', pos(Math.floor(i / 10))); }
    const f = c.fuente('red');
    assert.strictEqual(f.situacion, 'llega');
    cerca(f.mensajes.ritmo, 10, 0.01);
    cerca(f.nuevas.ritmo, 1, 0.01);
    assert.strictEqual(c.sonda.estado().mejor.id, 'red');
});

test('parado no se cuentan los huecos sin moverse', async () => {
    const c = await coche([GPS, VEL]);
    const conduce = (desde, n) => { c.da(VEL, 'statusCarSpeed2', vel(60)); for (let i = 0; i < n; i++) { c.reloj.t = desde + i * 1000; c.da(GPS, 'GPSPositionCAN', pos(desde + i)); } };
    conduce(1000, 10);
    c.da(VEL, 'statusCarSpeed2', vel(0));
    for (let i = 0; i < 60; i++) { c.reloj.t += 1000; c.da(GPS, 'GPSPositionCAN', pos(5)); }
    conduce(c.reloj.t + 1000, 10);
    const n = c.fuente('red').nuevas;
    assert.strictEqual(n.max, 1000);
    cerca(n.ritmo, 1, 0.001);
});

test('sin satelites: llega, pero sin posicion', async () => {
    const c = await coche([GPS]);
    for (let i = 0; i < 5; i++) { c.reloj.t += 1000; c.da(GPS, 'GPSPositionCAN', { statusGPSLatitudeCAN: 4294967295, statusGPSLongitudeCAN: 4294967295 }); }
    assert.strictEqual(c.fuente('red').situacion, 'sinfix');
    assert.strictEqual(c.sonda.estado().mejor, null);
});

test('si deja de avisar se le pregunta, y se nota si solo contesta cuando se le pregunta', async () => {
    let n = 0;
    const c = await coche([GPS, VEL], { valor: (m) => (m === 'GPSPositionCAN' ? pos(n++) : null) });
    c.da(VEL, 'statusCarSpeed2', vel(80));
    c.da(GPS, 'GPSPositionCAN', pos(-1));                    // el valor inicial que el kit lee al empezar
    for (let i = 0; i < 6; i++) { c.reloj.t += 1000; await c.sonda.pregunta(); }
    assert.strictEqual(c.fuente('red').situacion, 'pregunta');
    // uno que no cambia es un dato quieto, no una fuente
    const q = await coche([GPS], { valor: () => pos(0) });
    q.da(GPS, 'GPSPositionCAN', pos(0));
    for (let i = 0; i < 9; i++) { q.reloj.t += 1000; await q.sonda.pregunta(); }
    assert.strictEqual(q.fuente('red').situacion, 'quieta');
});

test('a la que avisa no se le pregunta', async () => {
    let preguntas = 0;
    const c = await coche([GPS], { valor: () => { preguntas++; return null; } });
    for (let i = 0; i < 10; i++) { c.reloj.t += 1000; c.da(GPS, 'GPSPositionCAN', pos(i)); await c.sonda.pregunta(); }
    // (la otra señal de esa fuente, la velocidad, no se pregunta nunca)
    assert.strictEqual(preguntas, 0);
});

test('NMEA: cuanto baila la llegada respecto a su propia hora', async () => {
    const c = await coche([SAT]), retraso = [100, 140, 100, 120, 100, 140, 100, 120, 100, 140];
    retraso.forEach((r, i) => { c.reloj.t = 5000 + i * 1000 + r; c.da(SAT, 'updatePosition', { nmeaString: RMC('1235' + (10 + i) + '.00', '4807.0' + (3800 + i)) }); });
    const f = c.fuente('nmea');
    assert.strictEqual(f.baile, 40);
    cerca(f.nuevas.ritmo, 1, 0.02);
});

test('NMEA: RMC y GGA en mensajes distintos son una sola posicion', async () => {
    const c = await coche([SAT]);
    for (let i = 0; i < 10; i++) {
        c.reloj.t = 1000 + i * 1000; c.da(SAT, 'updatePosition', { nmeaString: RMC('1235' + (10 + i), '4807.0' + (3800 + i)) });
        c.reloj.t += 20; c.da(SAT, 'updatePosition', { nmeaString: GGA('1235' + (10 + i)) });
    }
    const f = c.fuente('nmea');
    cerca(f.nuevas.ritmo, 1, 0.01);
    assert.strictEqual(f.satelites, 14);
});

test('un mensaje raro no para la sonda', async () => {
    const c = await coche([GPS, SAT, NAV, VEL]);
    [null, undefined, 3, 'x', [], {}].forEach((v) => {
        c.da(GPS, 'GPSPositionCAN', v); c.da(GPS, 'GPSPositionExtendedCAN', v); c.da(SAT, 'updatePosition', v);
        c.da(NAV, 'currentLocation', v); c.da(NAV, 'rawPositionData', v); c.da(VEL, 'statusCarSpeed2', v);
    });
    assert.strictEqual(c.sonda.estado().coche.kmh, null);
});

test('empezar de cero borra lo medido', async () => {
    const c = await coche([GPS]);
    for (let i = 0; i < 10; i++) { c.reloj.t += 1000; c.da(GPS, 'GPSPositionCAN', pos(i)); }
    c.sonda.aCero();
    assert.strictEqual(c.fuente('red').mensajes.total, 0);
    assert.strictEqual(c.sonda.estado().segundos, 0);
});

test('empezar de cero parado: sigue sabiendo que esta parado', async () => {
    const c = await coche([GPS, VEL]);
    c.da(VEL, 'statusCarSpeed2', vel(0));                    // el coche solo avisa de la velocidad cuando cambia
    c.sonda.aCero();
    for (let i = 0; i < 10; i++) { c.reloj.t += 1000; c.da(GPS, 'GPSPositionCAN', pos(i)); }
    assert.strictEqual(c.fuente('red').nuevas.total, 0);
});

test('si leer una señal falla tres veces, no se insiste ni se para la sonda', async () => {
    let veces = 0;
    const c = await coche([GPS], { valor: () => { veces++; throw new Error('sin lectura'); } });
    for (let i = 0; i < 8; i++) { c.reloj.t += 1000; await c.sonda.pregunta(); }
    assert.strictEqual(veces, 3);
    assert(c.l.lineas.some((x) => /no contesta/.test(x)));
});

test('el informe: una linea por fuente, corta y sin ninguna posicion', async () => {
    const c = await coche([GPS, SAT, VEL]);
    c.da(VEL, 'statusCarSpeed2', vel(90));
    for (let i = 0; i < 20; i++) {
        c.reloj.t += 1000;
        c.da(GPS, 'GPSPositionCAN', pos(i)); c.da(GPS, 'GPSPositionExtendedCAN', { speedGPSCAN: 32768 + 2500 });
        c.da(SAT, 'updatePosition', { nmeaString: RMC('1235' + (10 + i), '4807.0' + (3800 + i)) });
    }
    const lineas = c.sonda.informe();
    assert.strictEqual(lineas.length, FUENTES.length + 1);
    lineas.forEach((s) => assert(s.length <= 300, s));
    const todo = lineas.concat(c.l.lineas).join('\n');
    ['23235290', '21560165', '4807', '01131'].forEach((x) => assert(todo.indexOf(x) < 0, 'el informe lleva una posicion: ' + x));
    assert(/red: llega.*1,00\/s/.test(todo), todo);
    assert(/90,0 km\/h/.test(todo), todo);
});

/* ---------------- app.json ---------------- */
const lee = (...p) => JSON.parse(fs.readFileSync(path.join(ROOT, ...p), 'utf8'));
const SPEC = lee('apps', 'sonda_gps', 'app.json');

test('app.json declara lo que se escucha, todo opcional y sin escribir nada', () => {
    const { ESCUCHA } = require(path.join(APP, 'sonda'));
    ESCUCHA.forEach((e) => {
        const s = SPEC.signals[e.iface];
        assert(s && s._optional, e.iface);
        assert.strictEqual(s._instances || '1', e.instancia, e.iface);
        e.miembros.forEach((m) => assert(s[m] || (s._broadcasts || []).indexOf(m) >= 0, e.iface + '.' + m));
    });
    assert.strictEqual(Object.keys(SPEC.signals).length, ESCUCHA.length);
    Object.keys(SPEC.signals).forEach((i) => Object.keys(SPEC.signals[i]).forEach((k) => {
        assert.notStrictEqual(k, '_methods');
        if (k[0] !== '_') assert(/^r?s$/.test(SPEC.signals[i][k]), i + '.' + k);
    }));
});

/* ---------------- pantalla.js ---------------- */
const FIRMA = lee('kit', 'localization', 'credit.es.json').corner;
require.cache[path.join(KIT, 'locale.json')] = { id: 'locale', loaded: true, exports: {
    language: 'es', strings: Object.assign(lee('kit', 'runtime', 'locales', 'es.json'), lee('textos', 'es.json')), credit: FIRMA } };
const { Recorder } = require(path.join(KIT, 'record')), { theme } = require(path.join(KIT, 'themes'));
const pinta = require(path.join(APP, 'pantalla'));
const ID8 = { full: true, w: 2880, h: 764, scale: 1.419, ox: 305, oy: 26 };

function lienzo(lugar) {
    const cv = new Recorder(1600, 520, { textScale: lugar ? lugar.scale : 1 }), text = cv.text;
    cv.place = lugar; cv.own = !!lugar; cv.chrome = lugar ? { tabs: null } : null;
    cv.textos = [];
    cv.text = function (s, x, y, tam, c, o) {
        const an = text.call(cv, s, x, y, tam, c, o), x0 = o && o.align === 'right' ? x - an : o && o.align === 'center' ? x - an / 2 : x;
        cv.textos.push({ s: String(s), x: x0, y: y - tam * 0.7, w: an, h: tam * 0.7, tam });
        return an;
    };
    return cv;
}
function repasa(cv, donde) {
    cv.textos.forEach((a, i) => {
        const delKit = a.y + a.h < 45;                       // su franja de arriba, con la etiqueta DEMO
        assert(a.x >= (delKit ? 0 : 39) && a.x + a.w <= (delKit ? 1600 : 1561) && a.y >= 0 && a.y + a.h <= 516, donde + ': se sale «' + a.s + '» ' + [a.x, a.x + a.w, a.y + a.h].map(Math.round));
        cv.textos.slice(i + 1).forEach((b) => assert(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, donde + ': «' + a.s + '» pisa «' + b.s + '»'));
    });
}

test('la pantalla: cabe en todas las situaciones, con y sin botones propios', () => {
    const { SITUACION } = pinta, lleno = { total: 99999, huecos: 600, ritmo: 25.04, min: 1234, tipico: 1234, max: 98765 };
    const vacio = new Medidor().datos();
    [ID8, null].forEach((lugar) => Object.keys(SITUACION).forEach((situacion) => [lleno, vacio].forEach((m) => {
        const cv = lienzo(lugar);
        const fuentes = FUENTES.map((f) => ({ id: f.id, nombre: f.nombre, situacion, mensajes: m, nuevas: m, callada: 4000, kmh: m.total ? 251.4 : null, bruto: 35546, satelites: m.total ? 24 : null, hdop: 10.5, baile: m.total ? 1234 : null }));
        pinta(cv, theme('m_tricolour'), { demo: true, fuentes, mejor: m.total ? fuentes[3] : null, enMarcha: true, segundos: 36000, coche: { kmh: m.total ? 250.4 : null, ritmo: 10 } }, { aCero() {}, qr() {} });
        repasa(cv, (lugar ? 'iDrive 8 ' : 'pantalla de BMW ') + situacion);
        FUENTES.forEach((f) => assert(cv.textos.some((x) => x.s === f.nombre), f.nombre));
        assert.strictEqual(cv.targets.length, lugar ? 2 : 0);
    })));
});

test('la demostracion alimenta la sonda por el mismo camino que el coche', () => {
    const { Demo } = require(path.join(APP, 'demo')), reloj = { t: 1.6e9 };       // encendido desde hace dieciocho días
    const sonda = new Sonda({ signals: null, log: log(), reloj: () => reloj.t }), demo = new Demo(sonda);
    for (const fin = reloj.t + 30000; reloj.t < fin; reloj.t += 20) demo.paso(reloj.t);
    const e = sonda.estado();
    assert(e.mejor, 'sin mejor fuente');
    ['red', 'nmea', 'nav'].forEach((id) => { const f = e.fuentes.find((x) => x.id === id); assert.strictEqual(f.situacion, 'llega', id); cerca(f.nuevas.ritmo, 1, 0.1, id); });
    assert(e.coche.kmh > 0);
});

(async () => {
    let bad = 0;
    for (const [name, fn] of tests) {
        try { await fn(); console.log('ok   ' + name); } catch (e) { bad++; console.log('MAL  ' + name + '\n     ' + (e && e.message || e)); }
    }
    console.log((tests.length - bad) + ' de ' + tests.length + ' correctas');
    process.exit(bad ? 1 : 0);
})();
