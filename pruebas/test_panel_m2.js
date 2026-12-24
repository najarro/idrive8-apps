'use strict';
// Panel M2: la decision (estado.js), las lecturas (lecturas.js) y el dibujo (panel.js, ajustes.js), sin coche ni SDK:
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
    assert.strictEqual(v.motivo, 'Faltan aceite y caja');
    assert.deepStrictEqual(v.frias, ['aceite', 'caja']);
    assert.strictEqual(veredicto({ aceite: 'frio', refrigerante: 'frio', caja: 'frio' }).motivo, 'Faltan aceite, refrigerante y caja');
});

test('lo que falta por saber va aparte de lo que falta por calentar', () => {
    const v = veredicto({ aceite: 'frio', refrigerante: 'listo', caja: 'sindato' });
    assert.deepStrictEqual([v.motivo, v.nota], ['Falta el aceite', 'sin dato de la caja']);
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

/* ---------------- medidas.js ---------------- */
// donde pone el kit la página de 1600 x 520 (kit/runtime/display.js, _place)
const ID8 = { full: true, w: 2880, h: 764, scale: 1.419, ox: 305, oy: 26 }, ID7 = { full: true, w: 1920, h: 720, scale: 1.164, ox: 71, oy: 95 };
const medidas = require(path.join(APP, 'medidas'));

test('en iDrive 8 se llega a los dos lados, con el margen de la cabecera', () => {
    const m = medidas(ID8), izq = m.x * ID8.scale + ID8.ox, der = ID8.w - ((m.x + m.ancho) * ID8.scale + ID8.ox);
    assert(Math.abs(izq - 57) < 3, 'izquierda ' + izq);
    assert(Math.abs(izq - der) < 3, izq + ' / ' + der);
});

test('sin sitio a los lados, la pagina normal', () => {
    [null, undefined, ID7, Object.assign({}, ID8, { full: false })].forEach((p) => assert.deepStrictEqual(medidas(p), { x: 40, ancho: 1520 }));
});

/* ---------------- dibujo ---------------- */
// lo que la compilacion pone en el kit: el español, con las frases de textos/es.json, y la firma de la traduccion
const lee = (...p) => JSON.parse(require('fs').readFileSync(path.join(ROOT, ...p), 'utf8'));
const SPEC = lee('apps', 'panel_m2', 'app.json'), FIRMA = lee('kit', 'localization', 'credit.es.json').corner;
require.cache[path.join(KIT, 'locale.json')] = { id: 'locale', loaded: true, exports: {
    language: 'es', strings: Object.assign(lee('kit', 'runtime', 'locales', 'es.json'), lee('textos', 'es.json')), credit: FIRMA } };
const { Recorder } = require(path.join(KIT, 'record')), fonts = require(path.join(KIT, 'fonts')), G = require(path.join(KIT, 'gauges'));
const { theme, THEMES } = require(path.join(KIT, 'themes')), { listSheet } = require(path.join(KIT, 'sheet')), kitpages = require(path.join(KIT, 'kitpages'));
const { TEXTO, GRANDE } = require(path.join(APP, 'letras')), pinta = require(path.join(APP, 'panel')), ajustes = require(path.join(APP, 'ajustes'));

/** Un lienzo que apunta cada texto y su sitio. lugar: ID8 o null (la pantalla de BMW). */
function lienzo(lugar, w, h) {
    const cv = new Recorder(w || 1600, h || 520, { textScale: lugar && !w ? lugar.scale : 1 }), text = cv.text;
    cv.place = lugar; cv.own = !!lugar; cv.chrome = lugar ? { tabs: null } : null;
    cv.textos = [];
    cv.text = function (s, x, y, tam, c, o) {
        const an = text.call(cv, s, x, y, tam, c, o), f = fonts.get((o && o.font) || 'label', tam * cv.textScale, String(s));
        const x0 = o && o.align === 'right' ? x - an : o && o.align === 'center' ? x - an / 2 : x;
        const visto = o && o.literal ? String(s) : require(path.join(KIT, 'i18n')).t(s);
        cv.textos.push({ s: visto, x: x0, y: y - tam * 0.7, w: an, h: tam * 0.7, tam, faltan: Array.from(visto).filter((l) => !f.glyphs[l.codePointAt(0)]), font: o && o.font });
        return an;
    };
    return cv;
}
/** Nada fuera de la pantalla, ningun texto sobre otro, ninguna letra que no exista ni demasiado pequeña. */
function repasa(cv, donde, izq, der, minimo) {
    cv.textos.forEach((a, i) => {
        // (la firma la escribe el kit con sus letras en español, que pone la compilacion)
        if (a.s !== FIRMA) assert.deepStrictEqual(a.faltan, [], donde + ': letras que faltan en «' + a.s + '»');
        assert(a.x >= izq - 0.5 && a.x + a.w <= der + 0.5 && a.y + a.h <= cv.h, donde + ': se sale «' + a.s + '» ' + [a.x, a.x + a.w, a.y + a.h].map(Math.round));
        assert(a.tam >= minimo, donde + ': demasiado pequeño «' + a.s + '» ' + a.tam.toFixed(1));
        cv.textos.slice(i + 1).forEach((b) => assert(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, donde + ': «' + a.s + '» pisa «' + b.s + '»'));
    });
}
const LADOS = [[ID8, 'iDrive 8', -174, 1774], [null, 'pantalla de BMW', 40, 1560]];
const VALOR = { sindato: null, frio: 17, listo: 98, caliente: 136 };

test('la pantalla principal, en todos los estados y en los dos anchos', () => {
    const E = Object.keys(VALOR);
    let vistas = 0;
    LADOS.forEach(([lugar, nombre, izq, der]) => E.forEach((a) => E.forEach((r) => E.forEach((c) => [null, 1, 45].forEach((minutos) => {
        const e = { aceite: a, refrigerante: r, caja: c }, aviso = veredicto(e), cv = lienzo(lugar);
        pinta(cv, theme('azul'), {
            demo: true, aviso, minutos: aviso.estado === 'frio' ? minutos : null, turbo: minutos ? -0.62 : null, maxima: minutos ? 1.5 : null, toque: cv.own ? () => {} : null,
            mapa: minutos ? { numero: 2, detalle: '98 RON · 100 %' } : null,
            temps: Object.keys(e).map((k) => ({ clave: k, valor: VALOR[e[k]], estado: e[k], listo: 80 })),
        });
        const donde = nombre + ' ' + [a, r, c, minutos];
        if (!lugar) cv.text(FIRMA, 1600 - 96, 25, 12, '#fff', { align: 'right', font: 'label' });       // donde la pone el kit
        const firma = cv.textos.filter((x) => x.s === FIRMA);
        firma.forEach((x) => { x.tam = 99; });
        repasa(cv, donde, izq, der, lugar ? 24 : 15);
        assert(cv.textos.some((x) => x.s === aviso.palabra && x.font === GRANDE), donde);
        vistas++;
    })))));
    assert.strictEqual(vistas, 384);
});

test('las palabras grandes se leen: LISTO y TODAVIA NO a lo grande, DEMASIADO CALIENTE a la mitad o mas', () => {
    const tam = (e) => { const cv = lienzo(ID8); pinta(cv, theme('azul'), { aviso: veredicto(e), turbo: 0, maxima: 0, mapa: null, temps: [] }); return cv.textos.find((x) => x.font === GRANDE).tam; };
    assert(tam({ aceite: 'listo', refrigerante: 'listo', caja: 'listo' }) > 160);
    assert(tam({ aceite: 'frio', refrigerante: 'listo', caja: 'listo' }) > 160);
    assert(tam({ aceite: 'caliente', refrigerante: 'listo', caja: 'listo' }) > 86);
});

test('con todas las apps paradas, la franja roja del kit no tapa nada ni se le quita el toque', () => {
    LADOS.forEach(([lugar, nombre, izq, der]) => ['listo', 'frio', 'caliente', 'sindato'].forEach((e) => {
        const cv = lienzo(lugar);
        pinta(cv, theme('azul'), { parado: true, aviso: veredicto({ aceite: e, refrigerante: e, caja: e }), minutos: 45, turbo: -0.62, maxima: 1.5, toque() {}, mapa: null, temps: [] });
        const cabeza = lugar ? 0 : 38;                       // (sin la cabecera)
        cv.textos = cv.textos.filter((x) => x.y + x.h > cabeza);
        repasa(cv, nombre + ' parado ' + e, izq, der, lugar ? 24 : 15);
        cv.textos.forEach((x) => assert(x.y > 106, x.s));    // kitpages.js, banner: de 50 a 106
        cv.targets.forEach((q) => assert(q.y > 106, q.key));
    }));
});

test('la cabecera: pestañas que se tocan, el mapa a la derecha y la firma a la vista', () => {
    const { cabecera } = require(path.join(APP, 'pista')), cv = lienzo(ID8, 2880, 764);
    cabecera.mapa = { numero: 2, detalle: '98 RON · 100 %' };
    // como la llama display.js en iDrive 8, y luego la firma
    assert.strictEqual(G.header(cv, theme('azul'), 0, 0, 2880, 80, 'Panel M2', ['Panel', 'Settings'], 1, [{ text: 'DEMO' }], true, true), 2880);
    cv.text(FIRMA, 2880 - 18, 97, 12, '#ffffff40', { align: 'right', font: 'label' });
    assert.deepStrictEqual(cv.textos.map((x) => x.s), ['Panel', 'Ajustes', 'DEMO', 'Mapa 2', '98 RON · 100 %', FIRMA]);
    assert.deepStrictEqual(cv.tabRects.map((r) => r.i), [0, 1]);
    cv.tabRects.forEach((r) => assert(r.w >= 150 && r.h === 80));
    repasa(cv, 'cabecera', 57, 2880 - 17, 12);
    // el texto mas alto de la pagina empieza por debajo de la firma
    const p = lienzo(ID8);
    pinta(p, theme('azul'), { aviso: veredicto({ aceite: 'frio', refrigerante: 'frio', caja: 'frio' }), turbo: 1, maxima: 1.5, toque() {}, mapa: null, temps: [] });
    p.textos.forEach((x) => assert(x.y * ID8.scale + ID8.oy >= 101, x.s));
});

/** Los Ajustes como los abre el kit: su hoja, con sus filas, dentro de la nuestra. */
function abreAjustes(historia) {
    historia = historia || [];
    const vueltas = [], valores = {}, cambios = [], panic = { on: false, set(v) { this.on = v; } };
    SPEC.settings.forEach((s) => { valores[s.key] = s.default; });
    const settings = {
        schema: SPEC.settings, get: (k) => valores[k], item: (k) => SPEC.settings.find((s) => s.key === k),
        set(k, v, quien) { valores[k] = v; cambios.push([k, v, quien]); }, display: (k) => valores[k] + ' °C', history: () => historia,
        restore(i) { vueltas.push(i); return []; },
    };
    const filas = kitpages.kitRows({ panic, saved: () => settings }), qr = { draw: () => [], back: () => 'close' };
    const delKit = listSheet(settings, null, { version: '1', first: filas.first, extra: () => filas.rows().concat([{ label: 'QR log', value: 'x', open: () => qr }]) });
    delKit.settings = true;
    return { hoja: ajustes(delKit, settings, () => ID8, '10.20.30'), delKit, valores, cambios, panic, qr, vueltas };
}
const dibuja = (hoja, t) => { const cv = lienzo(ID8); cv.place = undefined; cv.zonas = hoja.draw(cv, theme(t || 'azul')); return cv; };

test('ajustes: todo cabe, nada se pisa y se toca sin apuntar', () => {
    const { hoja } = abreAjustes();
    Object.keys(THEMES).filter((k) => THEMES[k].pico).forEach((t) => {
        const cv = dibuja(hoja, t);
        repasa(cv, 'ajustes ' + t, -174, 1774, 22);
        cv.textos.forEach((x) => assert(x.y * ID8.scale + ID8.oy >= 101, x.s));
        // 200 px de la pantalla del M2 son una pulgada: 1 cm de alto por lo menos; y ninguna zona sobre otra
        cv.zonas.forEach((z, i) => {
            assert(z.h * ID8.scale >= 78 && z.w * ID8.scale >= 150, JSON.stringify(z));
            cv.zonas.slice(i + 1).forEach((q) => assert(z.x + z.w <= q.x + 20 || q.x + q.w <= z.x + 20 || z.y + z.h <= q.y || q.y + q.h <= z.y, JSON.stringify([z, q])));
        });
    });
});

test('ajustes: un toque cambia el valor y queda en el historial como tuyo', () => {
    const { hoja, valores, cambios } = abreAjustes(), cv = dibuja(hoja);
    // aceite 7, refrigerante 6, caja 5, demostracion 3, color 4, historial, QR y parar
    assert.strictEqual(cv.zonas.length, 28);
    cv.zonas[4].act(); cv.zonas[13].act(); cv.zonas[19].act(); cv.zonas[22].act();
    assert.deepStrictEqual(cambios, [['listoAceite', 85, 'user'], ['listoCaja', 40, 'user'], ['demo', 'auto', 'user'], ['theme', 'rojo', 'user']]);
    cv.zonas[4].act();
    assert.strictEqual(cambios.length, 4);                  // tocar el que ya esta no es un cambio
    assert.strictEqual(valores.listoRefrigerante, 80);
});

test('ajustes: historial y QR abren la pagina del kit y se vuelve de ella', async () => {
    const { hoja, delKit, qr } = abreAjustes(), z = dibuja(hoja).zonas;
    z[25].act();
    assert.strictEqual(delKit.child.title, 'Settings history');
    assert.strictEqual(await hoja.back(), null);            // vuelve a los ajustes, no a la pantalla
    assert.strictEqual(delKit.child, null);
    z[26].act();
    assert.strictEqual(delKit.child, qr);
    await hoja.back();
    assert.strictEqual(hoja.back(), 'close');
});

test('historial: diez cambios a todo el ancho, y se vuelve atras con dos toques', async () => {
    const uno = (i) => ({ at: Date.UTC(2026, 11, 24, 22, i), by: ['user', 'app', 'rollback', 'reset'][i % 4], before: {},
        changes: [{ key: 'listoRefrigerante', from: 80, to: 85 }].concat(i % 2 ? [{ key: 'theme', from: 'azul', to: 'rojo' }] : []) });
    const { hoja, vueltas, delKit } = abreAjustes(Array.from({ length: 10 }, (_, i) => uno(i)));
    dibuja(hoja).zonas[25].act();
    let cv = dibuja(hoja);
    repasa(cv, 'historial', -174, 1774, 22);
    assert.strictEqual(cv.zonas.length, 12);                // solo mis cambios, volver y diez
    cv.zonas.forEach((z) => assert(z.h * ID8.scale >= 78, JSON.stringify(z)));
    cv.zonas[4].act();
    assert.deepStrictEqual(vueltas, []);
    cv = dibuja(hoja);
    assert(cv.textos.some((x) => /otra vez/.test(x.s)));
    cv.zonas[4].act();
    assert.deepStrictEqual(vueltas, [2]);
    cv.zonas[0].act();
    assert.strictEqual(dibuja(hoja).zonas.length, 5);       // tres eran mios
    await dibuja(hoja).zonas[1].act();
    assert.strictEqual(delKit.child, null);
    const vacio = abreAjustes().hoja;
    dibuja(vacio).zonas[25].act();
    repasa(dibuja(vacio), 'historial vacio', -174, 1774, 22);
});

test('ajustes: parar todas las apps pide dos toques', () => {
    const { hoja, panic } = abreAjustes(), z = dibuja(hoja).zonas;
    z[27].act();
    assert.strictEqual(panic.on, false);
    assert(dibuja(hoja).textos.some((x) => /otra vez/.test(x.s)));
    z[27].act();
    assert.strictEqual(panic.on, true);
    repasa(dibuja(hoja), 'parado', -174, 1774, 22);
});

test('ajustes: con el mando se llega a todo', () => {
    const { hoja, valores } = abreAjustes();
    dibuja(hoja);
    assert.strictEqual(hoja.press(), null);                 // sin girar aun, pulsar no cambia nada
    hoja.move(1); hoja.press();
    assert.strictEqual(valores.listoAceite, 60);
    assert.strictEqual(hoja.top(), true);
    for (let i = 0; i < 60; i++) hoja.move(1);
    dibuja(hoja); hoja.move(-8); hoja.press();
    assert.strictEqual(valores.demo, 'auto');
    assert.strictEqual(hoja.top(), false);
});

/* ---------------- lecturas.js ---------------- */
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
