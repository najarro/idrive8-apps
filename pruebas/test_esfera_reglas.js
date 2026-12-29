'use strict';
// Esfera M2: los datos del coche (datos.js), las reglas (reglas.js) y el dibujo (cara.js, tipos.js), sin coche ni SDK.
//   node pruebas/test_esfera_reglas.js [parte del nombre]

const assert = require('assert');
const path = require('path');
const { test, corre, RAIZ } = require('./comun');

const app = (modulo) => require(path.join(RAIZ, 'apps', 'esfera_m2', modulo));
const { Datos, ESCUCHA } = app('datos');
const { angulo, cartaPuede, escena } = app('reglas');
const { cara, aguja, carta, casilla } = app('cara'), { tipoMarcha } = app('tipos');
const M = app('medidas');

const RPM = 'statusEngineSpeed2', KMH = 'statusCarSpeed2', CAJA = 'statusGearboxDrive', SELECTOR = 'DataPowerTrain2';
const CUADRO = 'dataDisplayGearboxSecure', DATOS_CUADRO = 'functionalLibraryData';
const INFO = 'de.bmw.infrastructure.VehicleInformation';

function coche() {
    const reloj = { ms: 1000 }, d = new Datos({ reloj: () => reloj.ms });
    return {
        reloj, d, lee: () => d.lee(), pasa: (ms) => { reloj.ms += ms; },
        rpm: (crudo) => d.recibe(RPM, { actualValueRPMEngineCrankshaft: crudo }),
        kmh: (crudo) => d.recibe(KMH, { speedVehicleCentreOfGravity: crudo }),
        caja: (marcha, posicion) => d.recibe(CAJA, { statusActualGearDrive: marcha, statusActualStageDrive: posicion }),
        selector: (s) => d.recibe(SELECTOR, { statusGearSelectionDrive: s }),
    };
}

/* ---------------- datos.js: revoluciones ---------------- */
test('revoluciones: la escala del coche, el resto que deja al parar y el «sin valor»', () => {
    const c = coche();
    assert.strictEqual(c.lee().rpm, null, 'antes del primer mensaje no se sabe');
    c.rpm(12000); assert.strictEqual(c.lee().rpm, 3000);
    c.rpm(640); assert.strictEqual(c.lee().rpm, 0, '160 rpm es un resto, no el motor girando');
    c.rpm(1600); assert.strictEqual(c.lee().rpm, 400);
    c.rpm(65535); assert.strictEqual(c.lee().rpm, null);
});

test('revoluciones: caducan al segundo, salvo con el motor parado', () => {
    const c = coche();
    c.rpm(12000); c.pasa(1000); assert.strictEqual(c.lee().rpm, 3000);
    c.pasa(1); assert.strictEqual(c.lee().rpm, null);
    c.rpm(0); c.pasa(3600e3); assert.strictEqual(c.lee().rpm, 0);
});

test('un mensaje roto cuenta como dato perdido y no rompe nada', () => {
    const c = coche();
    [undefined, null, {}, 7, 'x', { actualValueRPMEngineCrankshaft: 'x' }, { actualValueRPMEngineCrankshaft: NaN }].forEach((v) => {
        c.rpm(12000); c.d.recibe(RPM, v); assert.strictEqual(c.lee().rpm, null, JSON.stringify(v));
    });
    [CAJA, SELECTOR, CUADRO, DATOS_CUADRO, KMH].forEach((campo) => [undefined, null, {}, 7].forEach((v) => c.d.recibe(campo, v)));
    assert.deepStrictEqual([c.lee().marcha, c.lee().kmh], [null, null]);
    c.d.recibe('otroCampo', { x: 1 });
});

/* ---------------- datos.js: marcha ---------------- */
test('marcha del automático: el número, P, R y N, con nombres o con cifras', () => {
    const c = coche();
    const casos = [['G3', 'D', '3'], ['G8', 'D', '8'], ['N_OR_P', 'P', 'P'], ['N_OR_P', 'N', 'N'], ['R', 'R', 'R'], [5, 4, '3'], [2, 1, 'P'],
        ['R', undefined, 'R'], ['G2', undefined, '2'], ['N_OR_P', undefined, null], ['INVALID', 'D', 'D'], ['INVALID', 'INVALID', null], [15, 15, null]];
    casos.forEach(([marcha, posicion, sale]) => { c.caja(marcha, posicion); assert.strictEqual(c.lee().marcha, sale, marcha + '/' + posicion); });
});

test('marcha: el selector vale si la caja no dice nada, y olvida lo que tenía', () => {
    const c = coche();
    c.selector('_4'); assert.strictEqual(c.lee().marcha, '4');
    c.selector('NP'); assert.strictEqual(c.lee().marcha, null, 'N o P, sin saber cuál');
    c.selector('R'); assert.strictEqual(c.lee().marcha, 'R');
    c.selector('INITIALISIERUNG'); assert.strictEqual(c.lee().marcha, null);
});

test('marcha del manual: la del cuadro y, si no, la de sus datos', () => {
    const c = coche();
    c.d.recibe(DATOS_CUADRO, { currentGear: 3 }); assert.strictEqual(c.lee().marcha, 'N');
    c.d.recibe(DATOS_CUADRO, { currentGear: 100 }); assert.strictEqual(c.lee().marcha, '1');
    c.d.recibe(CUADRO, { dummy1: '_2_P_GANG', dummy4: 'D' }); assert.strictEqual(c.lee().marcha, '2');
    c.d.recibe(CUADRO, { dummy1: 15, dummy4: 7 }); assert.strictEqual(c.lee().marcha, '1');
    c.d.recibe(DATOS_CUADRO, { currentGear: 42 }); assert.strictEqual(c.lee().marcha, null);
});

test('marcha: manda la caja; si su servicio se va, el que quede; y no caduca por tiempo', () => {
    const c = coche();
    c.d.servicio(INFO, true);
    c.caja('G3', 'D'); c.selector('_5'); c.d.recibe(DATOS_CUADRO, { currentGear: 103 });
    c.pasa(3600e3); assert.strictEqual(c.lee().marcha, '3');
    c.caja('INVALID', 'INVALID'); assert.strictEqual(c.lee().marcha, '5');
    c.d.servicio(INFO, false); assert.strictEqual(c.lee().marcha, '4', 'caja y selector van en el mismo servicio');
});

/* ---------------- datos.js: velocidad, servicios y encendido ---------------- */
test('velocidad: la escala, el «sin valor» y que caduca a los 6 s', () => {
    const c = coche();
    assert.strictEqual(c.lee().kmh, null);
    c.kmh(640); assert.strictEqual(c.lee().kmh, 10);
    c.pasa(6000); assert.strictEqual(c.lee().kmh, 10);
    c.pasa(1); assert.strictEqual(c.lee().kmh, null);
    c.kmh(0); assert.strictEqual(c.lee().kmh, 0);
    c.kmh(65535); assert.strictEqual(c.lee().kmh, null);
});

test('un servicio que se va se lleva sus datos; uno que aún no ha dicho que está, no', () => {
    const c = coche(), CDS = 'de.bmw.infotainment.vehicle.CDS';
    c.rpm(0); c.d.servicio(CDS, false); assert.strictEqual(c.lee().rpm, 0, 'nunca dijo que estuviera: puede ser un coche que no lo avisa');
    c.d.servicio(CDS, true); assert.strictEqual(c.lee().rpm, 0);
    c.d.servicio(CDS, false); assert.strictEqual(c.lee().rpm, null);
    c.d.servicio('otro', true); c.d.servicio('otro', false);
});

test('apagado: se calla del todo, y al encender vuelve lo que el coche ya había dicho', () => {
    const c = coche();
    c.caja('N_OR_P', 'P'); c.rpm(0); c.kmh(0);
    assert.strictEqual(c.lee().encendido, true, 'sin noticia del contacto se da por encendido');
    c.d.condicion(5); assert.deepStrictEqual(c.lee(), { rpm: null, marcha: null, kmh: null, encendido: false });
    c.d.condicion(10); assert.deepStrictEqual(c.lee(), { rpm: 0, marcha: 'P', kmh: 0, encendido: true });
    c.d.condicion(7); assert.strictEqual(c.lee().encendido, true);
});

test('el ritmo de las revoluciones, para saber en el coche si llegan seguidas', () => {
    const c = coche();
    assert.deepStrictEqual(c.d.ritmo(), { mensajes: 0, hueco: 0 });
    [0, 100, 100, 350, 50].forEach((ms) => { c.pasa(ms); c.rpm(12000); });
    c.kmh(0); assert.deepStrictEqual(c.d.ritmo(), { mensajes: 5, hueco: 350 });
    c.pasa(80); c.rpm(12000); assert.deepStrictEqual(c.d.ritmo(), { mensajes: 1, hueco: 80 }, 'desde la vez anterior');
});

test('lo que se escucha: cada campo una vez y todos sabe leerlos', () => {
    const campos = ESCUCHA.reduce((l, e) => l.concat(e.campos), []);
    assert.deepStrictEqual(campos.slice().sort(), [CAJA, CUADRO, DATOS_CUADRO, KMH, RPM, SELECTOR].sort());
    assert.strictEqual(new Set(ESCUCHA.map((e) => e.iface)).size, ESCUCHA.length);
});

/* ---------------- reglas.js y medidas.js ---------------- */
test('la aguja: de -135 a 135 grados, sin salirse de la escala', () => {
    assert.deepStrictEqual([0, 2000, 4000, 8000, 9000, -5].map(angulo), [-135, -67.5, 0, 135, 135, -135]);
});

test('lo que se ve cuando falta un dato', () => {
    const e = (d) => escena(Object.assign({ rpm: 4000, marcha: '3', kmh: 60, encendido: true }, d), false);
    assert.deepStrictEqual(e({}), { angulo: 0, marcha: '3', carta: false });
    assert.strictEqual(e({ rpm: null }).angulo, null);
    assert.strictEqual(e({ marcha: null }).marcha, '—');
    assert.deepStrictEqual(e({ rpm: null, marcha: null, kmh: null, encendido: false }), { angulo: null, marcha: '', carta: false });
});

test('la carta solo sale parado y sabiéndolo seguro', () => {
    const d = (kmh, encendido) => ({ rpm: 0, marcha: 'P', kmh, encendido: encendido !== false });
    assert.deepStrictEqual([0, 3, 3.1, 4, 120, null].map((k) => cartaPuede(d(k))), [true, true, false, false, false, false]);
    assert.strictEqual(cartaPuede(d(0, false)), false, 'apagado');
    assert.strictEqual(escena(d(0), true).carta, true);
    assert.strictEqual(escena(d(4), true).carta, false);
    assert.strictEqual(escena(d(0), false).carta, false);
});

test('el dibujo cabe en la zona segura de las dos vistas, se cuente la altura desde donde se cuente', () => {
    const dentro = (a, z) => a.x >= z.x && a.y >= z.y && a.x + a.w <= z.x + z.w && a.y + a.h <= z.y + z.h;
    const vuelta = (z) => Object.assign({}, z, { y: M.LIENZO.h - z.y - z.h });
    assert.deepStrictEqual(M.LIENZO, { w: 2240, h: 896 });
    Object.keys(M.SEGURA).forEach((v) => [M.SEGURA[v], vuelta(M.SEGURA[v])].forEach((z) => assert(dentro(M.DIBUJO, z), v)));
    assert(M.DIBUJO.y >= 185 && M.DIBUJO.y + M.DIBUJO.h <= 700, 'lo que otro autor midió en fotos');
    const esfera = { x: M.CENTRO.x - M.RADIO, y: M.CENTRO.y - M.RADIO, w: 2 * M.RADIO, h: 2 * M.RADIO };
    assert(dentro(esfera, M.DIBUJO));
});

/* ---------------- cara.js y tipos.js: el dibujo ---------------- */
const punto = (cv, x, y) => { const i = (Math.round(y) * cv.w + Math.round(x)) * 4; return Array.from(cv.d.subarray(i, i + 4)); };
const EN_CARA = { x: M.CENTRO.x - M.DIBUJO.x, y: M.CENTRO.y - M.DIBUJO.y };
const enArco = (cv, r, grados) => { const a = grados * Math.PI / 180; return punto(cv, EN_CARA.x + Math.sin(a) * r - 0.5, EN_CARA.y - Math.cos(a) * r - 0.5); };
const esRojo = (p) => p[0] > 150 && p[1] < 90 && p[2] < 90 && p[3] > 200;

test('la cara: del tamaño del dibujo, transparente fuera de la esfera y opaca dentro', () => {
    const cv = cara();
    assert.deepStrictEqual([cv.w, cv.h], [M.DIBUJO.w, M.DIBUJO.h]);
    [[0, 0], [611, 0], [0, 479], [611, 479], [60, 240], [551, 240]].forEach(([x, y]) => assert.strictEqual(punto(cv, x, y)[3], 0, x + ',' + y));
    for (let g = 0; g < 360; g += 5) [0, 60, 120, 180, 230].forEach((r) => assert.strictEqual(enArco(cv, r, g)[3], 255, r + ' a ' + g + '°'));
});

test('la zona roja va de 7200 a 8000 y no antes', () => {
    const cv = cara(), rojoEn = (rpm) => [215, 219, 223, 227].some((r) => esRojo(enArco(cv, r, angulo(rpm))));
    [7300, 7500, 7700, 7900].forEach((rpm) => assert(rojoEn(rpm), rpm + ''));
    for (let rpm = 0; rpm <= 7100; rpm += 50) assert(!rojoEn(rpm), rpm + '');
});

test('la aguja apunta a las 12, no pisa la marcha y no se sale de la esfera', () => {
    const { cv, px, py } = aguja();
    let min = 1e9, max = 0;
    for (let y = 0; y < cv.h; y++) for (let x = 0; x < cv.w; x++) {
        if (!cv.d[(y * cv.w + x) * 4 + 3]) continue;
        const r = Math.hypot(x + 0.5 - px, y + 0.5 - py);
        min = Math.min(min, r); max = Math.max(max, r); assert(y < py, 'todo por encima del eje');
    }
    assert(min >= M.BUJE, 'desde ' + min); assert(max < 217, 'hasta ' + max); assert(max > 190);
    assert(cv.w * cv.h * 4 < 60000, 'pesa poco');
});

test('la marcha: todas las letras dentro de su hoja, igual de altas y sin rozar la aguja', () => {
    const t = tipoMarcha(), g = t.glyphs.split(' ').map((x) => { const [cod, v] = x.split(':'); return [String.fromCodePoint(Number(cod))].concat(v.split(',').map(Number)); });
    assert.strictEqual(g.map((x) => x[0]).sort().join(''), 'PRND0123456789—'.split('').sort().join(''));
    assert.strictEqual(t.pixels.length, t.w * t.h); assert(Buffer.isBuffer(t.pixels)); assert(t.w <= 2048 && t.h <= 2048);
    assert.strictEqual(t.line, M.MARCHA.h);
    g.forEach(([c, x, y, w, h, izq, arriba, avance]) => {
        [x, y, w, h, izq, arriba, avance].forEach((n) => assert(Number.isInteger(n), c));
        assert(x >= 0 && y >= 0 && x + w <= t.w && y + h <= t.h, c); assert.strictEqual(h, M.MARCHA.h, c); assert.strictEqual(arriba, 0, c);
        assert(avance > 0 && avance <= M.MARCHA.w, c);
        let tinta = 0, lejos = 0;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (t.pixels[(y + j) * t.w + x + i] > 30) { tinta++; lejos = Math.max(lejos, Math.hypot(i + 0.5 + izq - avance / 2, j + 0.5 - h / 2)); }
        assert(tinta > 200, c + ' está vacía'); assert(lejos < M.BUJE - 4, c + ' llega a ' + lejos);
    });
});

test('la carta: tapa el lienzo entero y numera cada casilla', () => {
    const cv = carta();
    assert.deepStrictEqual([cv.w * 2, cv.h * 2], [M.LIENZO.w, M.LIENZO.h]);
    for (let i = 3; i < cv.d.length; i += 4) assert.strictEqual(cv.d[i], 255);
    assert.deepStrictEqual([casilla(0, 0), casilla(2239, 895), casilla(1120, 455)], ['A1', 'T8', 'K5']);
});

corre();
