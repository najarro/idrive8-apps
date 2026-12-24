'use strict';
// Panel M2: la decision (estado.js) y las lecturas (lecturas.js), sin coche ni SDK:
//   node pruebas/test_panel_m2.js

const assert = require('assert');
const path = require('path');
const Module = require('module');

const ROOT = path.join(__dirname, '..'), KIT = path.join(ROOT, 'kit', 'runtime'), APP = path.join(ROOT, 'apps', 'panel_m2');
const load = Module._load;
Module._load = function (req, parent, isMain) {
    if (req.startsWith('./kit/')) return load.call(this, path.join(KIT, req.slice(6)), parent, isMain);
    return load.call(this, req, parent, isMain);
};

const { estadoTemp, veredicto, Ritmo } = require(path.join(APP, 'estado'));
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

/* ---------------- estado.js ---------------- */
test('limites de cada temperatura', () => {
    assert.strictEqual(estadoTemp('aceite', 79, 80), 'frio');
    assert.strictEqual(estadoTemp('aceite', 80, 80), 'listo');
    assert.strictEqual(estadoTemp('aceite', 134, 80), 'listo');
    assert.strictEqual(estadoTemp('aceite', 135, 80), 'caliente');
    assert.strictEqual(estadoTemp('refrigerante', 118, 80), 'caliente');
    assert.strictEqual(estadoTemp('caja', 60, 60), 'listo');
    assert.strictEqual(estadoTemp('caja', 125, 60), 'caliente');
    [null, undefined, NaN].forEach((v) => assert.strictEqual(estadoTemp('caja', v, 60), 'sindato'));
});

test('rondando el limite no parpadea', () => {
    assert.strictEqual(estadoTemp('aceite', 76, 80, 'listo'), 'listo');
    assert.strictEqual(estadoTemp('aceite', 75, 80, 'listo'), 'listo');
    assert.strictEqual(estadoTemp('aceite', 74, 80, 'listo'), 'frio');
    assert.strictEqual(estadoTemp('aceite', 76, 80, 'frio'), 'frio');
    assert.strictEqual(estadoTemp('aceite', 133, 80, 'caliente'), 'caliente');
    assert.strictEqual(estadoTemp('aceite', 131, 80, 'caliente'), 'listo');
});

test('LISTO solo con todo a temperatura', () => {
    const v = veredicto({ aceite: 'listo', refrigerante: 'listo', caja: 'listo' });
    assert.deepStrictEqual([v.palabra, v.estado, v.motivo, v.nota], ['LISTO', 'listo', 'Todo a temperatura', '']);
});

test('LISTO avisa del dato que falta', () => {
    const v = veredicto({ aceite: 'listo', refrigerante: 'listo', caja: 'sindato' });
    assert.strictEqual(v.palabra, 'LISTO');
    assert.strictEqual(v.nota, 'sin dato de la caja');
    const w = veredicto({ aceite: 'listo', refrigerante: 'sindato', caja: 'sindato' });
    assert.strictEqual(w.nota, 'sin dato del refrigerante ni de la caja');
});

test('TODAVIA NO dice que falta', () => {
    const v = veredicto({ aceite: 'frio', refrigerante: 'listo', caja: 'frio' });
    assert.strictEqual(v.palabra, 'TODAVÍA NO');
    assert.strictEqual(v.motivo, 'Falta calentar el aceite y la caja');
    assert.deepStrictEqual(v.frias, ['aceite', 'caja']);
    assert.strictEqual(veredicto({ aceite: 'frio', refrigerante: 'frio', caja: 'frio' }).motivo, 'Falta calentar el aceite, el refrigerante y la caja');
});

test('lo que falta por saber va aparte de lo que falta por calentar', () => {
    const v = veredicto({ aceite: 'frio', refrigerante: 'listo', caja: 'sindato' });
    assert.deepStrictEqual([v.motivo, v.nota], ['Falta calentar el aceite', 'sin dato de la caja']);
});

test('sin aceite no hay veredicto, pero el calor manda', () => {
    assert.strictEqual(veredicto({ aceite: 'sindato', refrigerante: 'listo', caja: 'listo' }).palabra, 'SIN DATOS');
    const v = veredicto({ aceite: 'sindato', refrigerante: 'caliente', caja: 'frio' });
    assert.strictEqual(v.palabra, 'DEMASIADO CALIENTE');
    assert.ok(/el refrigerante/.test(v.motivo), v.motivo);
});

test('minutos: ritmo tipico al principio, medido despues', () => {
    const r = new Ritmo(), coche = { rpm: 2000, speed: 60 };
    r.muestra(0, { aceite: 40 });
    assert.ok(Math.abs(r.minutos('aceite', 40, 80, coche) - 10) < 0.01);        // 4 grados por minuto de serie
    for (let s = 5; s <= 180; s += 5) r.muestra(s * 1000, { aceite: 40 + s / 60 * 8 });
    assert.ok(Math.abs(r.minutos('aceite', 64, 80, coche) - 2) < 0.1);          // sube 8 por minuto
});

test('minutos: nada inventado con el motor parado, sin calentarse o ya listo', () => {
    const r = new Ritmo();
    for (let s = 0; s <= 180; s += 5) r.muestra(s * 1000, { aceite: 50, caja: null });
    assert.strictEqual(r.minutos('aceite', 50, 80, { rpm: 2000, speed: 60 }), null);
    assert.strictEqual(new Ritmo().minutos('aceite', 50, 80, { rpm: 0, speed: 0 }), null);
    assert.strictEqual(new Ritmo().minutos('aceite', 85, 80, { rpm: 2000, speed: 60 }), null);
    assert.strictEqual(new Ritmo().minutos('caja', null, 60, { rpm: 2000, speed: 60 }), null);
});

/* ---------------- lecturas.js ---------------- */
// donde pone el kit la página de 1600 x 520 (kit/runtime/display.js, _place)
const ID8 = { full: true, w: 2880, h: 764, scale: 1.419, ox: 305, oy: 26 }, ID7 = { full: true, w: 1920, h: 720, scale: 1.164, ox: 71, oy: 95 };

test('en iDrive 8 las tarjetas llegan a los dos lados, con el mismo margen', () => {
    const m = require(path.join(APP, 'medidas'))(ID8), izq = m.x * ID8.scale + ID8.ox, der = ID8.w - ((m.x + m.ancho) * ID8.scale + ID8.ox);
    assert(izq >= 24 && izq <= 40, 'izquierda ' + izq);
    assert(Math.abs(izq - der) < 3, izq + ' / ' + der);
});

test('en iDrive 8 las tarjetas dejan ver la firma de la traduccion', () => {
    // kit/runtime/display.js la escribe a 97 px con letra de 12
    assert(require(path.join(APP, 'medidas'))(ID8).y * ID8.scale + ID8.oy >= 101);
});

test('sin sitio a los lados, la pagina normal', () => {
    const medidas = require(path.join(APP, 'medidas')), normal = { x: 24, y: 44, ancho: 1552 };
    [null, undefined, ID7, Object.assign({}, ID8, { full: false })].forEach((p) => assert.deepStrictEqual(medidas(p), normal));
});

const lecturas = () => require(path.join(APP, 'lecturas'));
const log = { info() {}, warn() {}, error() {} };

test('solo salen las tres peticiones permitidas', () => {
    const { soloLectura } = lecturas(), sent = [];
    const g = soloLectura({ p: {}, physical: (t, sid, d) => { sent.push([t, sid].concat(d)); return Promise.resolve(null); } });
    g.physical(0x12, 0x22, [0xF1, 0x01]);
    g.physical(0x12, 0x23, [0x24, 0xB0, 0x00, 0x60, 0xFD, 0x00, 0x01]);
    g.physical(0x12, 0x31, [0x01, 0x02, 0x05, 1, 2, 3, 4, 5, 6, 7, 8]);
    assert.strictEqual(sent.length, 3);
    [[0x12, 0x2F, [0x01, 0x01]], [0x12, 0x2F, [0x03, 0x01]], [0x12, 0x2E, [0xF1, 0x90, 0]], [0x12, 0x14, [0xFF, 0xFF, 0xFF]],
        [0x12, 0x31, [0x01, 0x02, 0x05]], [0x12, 0x31, [0x01, 0xFF, 0x00, 1, 2, 3, 4, 5, 6, 7, 8]], [0x12, 0x31, [0x02, 0x02, 0x05, 1, 2, 3, 4, 5, 6, 7, 8]],
        [0x12, 0x23, [0x24, 0xB0, 0x00, 0x60, 0xE5, 0x00, 0x01]], [0x18, 0x22, [0xF1, 0x01]], [0xDF, 0x22, [0xF1, 0x01]], [0x12, 0x11, [0x01]],
    ].forEach((x) => assert.throws(() => g.physical(x[0], x[1], x[2]), /no permitida/, JSON.stringify(x)));
    assert.strictEqual(sent.length, 3);
});

/** Un motor simulado: 5C64, mapa 2, un multimapa de MHD. */
const list = (id) => [0x62, 0xF1, 0x01].concat(new Array(17).fill(0), [0x08, 0, 0].concat(id, [20, 130, 5]), [0x0D, 0, 0, 0xC0, 0x29, 20, 130, 246]);
function motor(id, mapa) {
    const name = Buffer.alloc(64); name.write('s58 v1 stg1 91_95 - 93 100 - 91 60 - 91 80-1');
    return (t, sid, d, ms, ok) => {
        const r = sid === 0x22 ? list(id) : sid === 0x23 ? [0x63, mapa.n] : [0x71, 1, 2, 5, 0].concat(Array.from(name));
        return Promise.resolve(ok(r) ? r : null);
    };
}

test('mapa de MHD: numero, combustible y potencia', async () => {
    const { Lecturas } = lecturas(), mapa = { n: 1 };
    const l = new Lecturas({}, log, () => true);
    l.usar({ p: {}, physical: motor([0x5C, 0x64], mapa) });
    await l.leerMapa();
    assert.deepStrictEqual(l.mapa(), { numero: 2, detalle: '98 RON · 100 %' });
    mapa.n = 2;
    await l.leerMapa();
    assert.deepStrictEqual(l.mapa(), { numero: 3, detalle: '95 RON · 60 %' });
});

test('mapa de MHD: otro software o sin respuesta es sin dato', async () => {
    const { Lecturas } = lecturas();
    const l = new Lecturas({}, log, () => true);
    l.usar({ p: {}, physical: motor([0x12, 0x34], { n: 1 }) });
    await l.leerMapa();
    assert.strictEqual(l.mapa(), null);
    const m = new Lecturas({}, log, () => true);
    m.usar({ p: {}, physical: () => Promise.reject(new Error('sin enlace')) });
    await m.leerMapa();
    assert.strictEqual(m.mapa(), null);
});

test('mapa de MHD: un dato viejo caduca', async () => {
    const { Lecturas } = lecturas(), now = Date.now;
    const l = new Lecturas({}, log, () => true);
    l.usar({ p: {}, physical: motor([0x5C, 0x64], { n: 0 }) });
    await l.leerMapa();
    assert.strictEqual(l.mapa().numero, 1);
    try { const t = now() + 16000; Date.now = () => t; assert.strictEqual(l.mapa(), null); } finally { Date.now = now; }
});

test('turbo: la pantalla deportiva cuenta cuando se mueve; si no, el motor', () => {
    const { Lecturas } = lecturas(), l = new Lecturas({}, log, () => true);
    assert.strictEqual(l.turbo(), null);
    l.fes({ displayBoostPressure: 0 });
    assert.strictEqual(l.turbo(), null);                    // un cero fijo no es un dato
    l.motorTurbo(0.4);
    assert.strictEqual(l.turbo(), 0.4);
    l.fes({ displayBoostPressure: 85 });
    assert.strictEqual(l.turbo(), 0.85);
    l.fes({ displayBoostPressure: 255 });                   // sin valor: no se queda el ultimo
    assert.strictEqual(l.turbo(), 0.4);
    l.motorT = 0;
    assert.strictEqual(l.turbo(), null);
});

test('temperaturas: «sin valor» borra la ultima buena', () => {
    const { Lecturas } = lecturas(), l = new Lecturas({}, log, () => true);
    assert.deepStrictEqual(l.temps(), { aceite: null, refrigerante: null });
    l.motor({ temperatureEngineOilDrive: 143, temperatureEngineDrive: 138 });
    assert.deepStrictEqual(l.temps(), { aceite: 95, refrigerante: 90 });
    l.motor({ temperatureEngineOilDrive: 255, temperatureEngineDrive: 138 });
    assert.deepStrictEqual(l.temps(), { aceite: null, refrigerante: 90 });
});

test('temperaturas: si la senal del coche desaparece, no vale la ultima', () => {
    const { Lecturas } = lecturas(), l = new Lecturas({}, log, () => true);
    l.motor({ temperatureEngineOilDrive: 143, temperatureEngineDrive: 138 });
    assert.strictEqual(l.temps({ available: false }).aceite, 95);       // un enlace que nunca lo ha dicho no cuenta
    assert.strictEqual(l.temps({ available: true }).aceite, 95);
    assert.strictEqual(l.temps({ available: false }).aceite, null);
    assert.strictEqual(l.temps({ available: true }).aceite, null);      // al volver, hasta que llegue uno nuevo
    l.motor({ temperatureEngineOilDrive: 90, temperatureEngineDrive: 90 });
    assert.strictEqual(l.temps({ available: true }).aceite, 42);
});

(async () => {
    let bad = 0;
    for (const [name, fn] of tests) {
        try { await fn(); console.log('ok   ' + name); } catch (e) { bad++; console.log('MAL  ' + name + '\n     ' + (e && e.message || e)); }
    }
    console.log((tests.length - bad) + ' de ' + tests.length + ' correctas');
    process.exit(bad ? 1 : 0);
})();
