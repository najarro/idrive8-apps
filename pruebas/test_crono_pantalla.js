'use strict';
// M Race Chrono: lo que se ve. Que quepa todo, que diga lo que toca y que en marcha no haya nada que tocar.
//   node pruebas/test_crono_pantalla.js [parte del nombre]

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { test, corre, app, RAIZ } = require('./comun');

const KIT = path.join(RAIZ, 'kit', 'runtime'), lee = (...p) => JSON.parse(fs.readFileSync(path.join(RAIZ, ...p), 'utf8'));
const FIRMA = lee('kit', 'localization', 'credit.es.json').corner;
require.cache[path.join(KIT, 'locale.json')] = { id: 'locale', loaded: true, exports: {
    language: 'es', strings: Object.assign(lee('kit', 'runtime', 'locales', 'es.json'), lee('textos', 'es.json')), credit: FIRMA } };
const { Recorder } = require(path.join(KIT, 'record')), { theme } = require(path.join(KIT, 'themes')), G = require(path.join(KIT, 'gauges'));

const medidas = app('medidas'), { cabecera, VERDE, ROJO } = app('pista'), { GRANDE } = app('letras'), crono = app('crono');
const { lista } = app('circuitos'), fonts = require(path.join(KIT, 'fonts'));
const ID8 = { full: true, w: 2880, h: 764, scale: 1.419, ox: 305, oy: 26 };
const PANTALLAS = [[ID8, 'iDrive 8'], [null, 'pantalla de BMW']], FRANJA = 112;

/** Un lienzo que apunta cada texto y su sitio. lugar: ID8 o null (la pantalla de BMW). */
function lienzo(lugar, w, h) {
    const cv = new Recorder(w || 1600, h || 520, { textScale: lugar && !w ? lugar.scale : 1 }), text = cv.text;
    cv.place = lugar; cv.own = !!lugar; cv.chrome = lugar ? { tabs: null } : null;
    cv.textos = [];
    cv.text = function (s, x, y, tam, c, o) {
        const an = text.call(cv, s, x, y, tam, c, o), f = fonts.get((o && o.font) || 'label', tam * cv.textScale, String(s));
        const x0 = o && o.align === 'right' ? x - an : o && o.align === 'center' ? x - an / 2 : x;
        cv.textos.push({ s: String(s), x: x0, y: y - tam * 0.7, w: an, h: tam * 0.7, tam, color: c, font: o && o.font, faltan: Array.from(String(s)).filter((l) => !f.glyphs[l.codePointAt(0)]) });
        return an;
    };
    return cv;
}
/** Nada se sale, nada se pisa, nada es demasiado pequeño y no falta ninguna letra. */
function repasa(cv, donde, minimo) {
    const { x, ancho } = medidas(cv.place);
    cv.textos.filter((a) => a.s !== FIRMA).forEach((a, i, todos) => {
        assert.deepStrictEqual(a.faltan, [], donde + ': letras que faltan en «' + a.s + '»');
        const deCabecera = a.y + a.h < 40;                  // la franja de arriba, que en la pantalla de BMW va en la página
        assert(a.x >= x - 0.5 && a.x + a.w <= x + ancho + 0.5 && a.y >= 0 && a.y + a.h <= 516, donde + ': se sale «' + a.s + '» ' + [a.x, a.x + a.w, a.y + a.h].map(Math.round));
        assert(deCabecera || a.tam >= (minimo || 24), donde + ': demasiado pequeño «' + a.s + '» ' + a.tam.toFixed(1));
        todos.slice(i + 1).forEach((b) => assert(a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y || b.y + b.h <= a.y, donde + ': «' + a.s + '» pisa «' + b.s + '»'));
    });
}
const dice = (cv) => cv.textos.map((t) => t.s).join(' | ');
/** Las cifras del cronómetro van de una en una, para que no bailen: aquí, juntas. */
const grandes = (cv) => cv.textos.filter((t) => t.font === GRANDE);

/* ---------------- la página del cronómetro ---------------- */
const NADA = { ms: null, dif: null }, S = (ms, dif) => ({ ms, dif });
const RODANDO = {
    fase: 'rodando', circuito: 'Jarama', trazado: '3,9 km', senal: 'bien', prueba: false, demo: false, vuelta: 5, ms: 72449, dif: -310, contra: 'hoy',
    sectores: [S(36200, -400), S(34000, 100), NADA], cerrada: null, ultima: { ms: 112800, motivo: null, aprox: false }, mejorHoy: 112100, record: 111800,
};
const es = (cambios) => Object.assign({}, RODANDO, cambios), VACIO = { vuelta: null, ms: null, dif: null, contra: null, sectores: [NADA, NADA, NADA], ultima: null };
const cerrada = (c) => es({ fase: 'cerrada', vuelta: 6, sectores: [S(36200, -400), S(34000, 100), S(42600, 0)], cerrada: Object.assign({ ms: 112800, dif: -700, motivo: null, aprox: false }, c) });
const pinta = (estado, o) => { const cv = lienzo(o && 'lugar' in o ? o.lugar : ID8); crono(cv, theme('azul'), estado, { parado: !!(o && o.parado) }); return cv; };

test('crono: cabe en todas las fases, en las dos pantallas', () => {
    const nombres = lista().map((c) => c.nombre).concat('Circuito nuevo · 12,3 km (2)', 'Barcelona-Catalunya · otra meta (2)').sort((a, b) => b.length - a.length).slice(0, 3).concat('Jarama');
    const fases = [];
    [59900, 754500].forEach((ms) => nombres.forEach((circuito) => [null, '12,3 km (2)'].forEach((trazado) => {
        const c = { circuito, trazado, prueba: true, demo: true, senal: 'flojo', mejorHoy: ms, record: ms };
        const tres = [S(ms / 3, 123400), S(ms / 3, -99900), S(ms / 3, 0)], ultimas = [null, { ms, motivo: null, aprox: false }, { ms, motivo: 'senal', aprox: true }, { ms, motivo: 'boxes', aprox: false }];
        fases.push(es(Object.assign({}, c, VACIO, { fase: 'esperando' })), es(Object.assign({}, c, VACIO, { fase: 'esperando', mejorHoy: null, record: null })));
        ultimas.forEach((ultima) => [null, 'hoy', 'record'].forEach((contra) => fases.push(es(Object.assign({}, c, { ms, ultima, contra, vuelta: 123, dif: contra ? 754500 : null, sectores: tres, mejorHoy: ultima && ms, record: contra && ms })))));
        [null, 'boxes', 'senal'].forEach((motivo) => [null, -754500, 0].forEach((dif) => fases.push(Object.assign(cerrada({ ms, dif, motivo, aprox: motivo === 'senal' }), c, { vuelta: 124, sectores: tres }))));
    })));
    ['lejos', 'aprendiendo'].forEach((fase) => fases.push(es(Object.assign({}, VACIO, { fase, circuito: null, trazado: null, mejorHoy: null, record: null, prueba: true, demo: true }))));
    PANTALLAS.forEach(([lugar, nombre]) => [false, true].forEach((parado) => fases.forEach((e, i) => {
        const cv = pinta(e, { lugar, parado });
        if (!lugar) cv.text(FIRMA, 1600 - 96, 25, 12, '#fff', { align: 'right', font: 'label' });      // donde la pone el kit
        repasa(cv, nombre + (parado ? ' parado ' : ' ') + e.fase + ' ' + i);
        assert(cv.textos.length >= 3, 'página vacía');
        assert.strictEqual(cv.targets.length, 0, 'en marcha no hay nada que tocar');
        if (parado) cv.textos.filter((t) => t.y + t.h > 40).forEach((t) => assert(t.y >= FRANJA, 'bajo la franja de «Parar todas»: ' + t.s));
    })));
    assert(fases.length > 300);
});

test('crono: rodando dice el circuito, la vuelta, contra que se compara y los mejores tiempos', () => {
    const d = dice(pinta(RODANDO));
    ['JARAMA', 'vuelta 5', 'contra tu mejor de hoy', 'S1', '36,2', '−0,4', '34,0', '+0,1', 'Última', '1:52,8', 'Mejor de hoy', '1:52,1', 'Récord', '1:51,8', '−0,3'].forEach((s) => assert(d.indexOf(s) >= 0, 'falta «' + s + '» en ' + d));
    assert.strictEqual(grandes(pinta(RODANDO)).map((t) => t.s).join('').slice(0, 6), '1:12,4');
    assert(dice(pinta(es({ contra: 'record' }))).indexOf('contra tu récord') >= 0);
    const primera = dice(pinta(es({ vuelta: 1, dif: null, contra: null, sectores: [NADA, NADA, NADA], ultima: null, mejorHoy: null, record: null })));
    assert(primera.indexOf('contra') < 0 && primera.indexOf('Récord') < 0 && /—/.test(primera), primera);
    assert(/≈1:52,8/.test(dice(pinta(es({ ultima: { ms: 112800, motivo: 'senal', aprox: true } })))));
});

test('crono: esperando y sin circuito', () => {
    const espera = dice(pinta(es(Object.assign({}, VACIO, { fase: 'esperando' }))));
    ['JARAMA', 'Cruza la meta para empezar', 'Récord', '1:51,8', 'Mejor de hoy', '1:52,1'].forEach((s) => assert(espera.indexOf(s) >= 0, s));
    const sinCircuito = Object.assign({}, VACIO, { circuito: null, trazado: null, mejorHoy: null, record: null });
    assert(/Sin circuito cerca/.test(dice(pinta(es(Object.assign({ fase: 'lejos' }, sinCircuito))))));
    assert(/Sin circuito cerca.*Da una vuelta y lo aprendo/.test(dice(pinta(es(Object.assign({ fase: 'aprendiendo' }, sinCircuito))))));
});

test('crono: verde es ganar y rojo es perder; ni 0,0 ni la raya llevan color', () => {
    const color = (dif) => { const cv = pinta(es({ dif, sectores: [NADA, NADA, NADA] })); return grandes(cv).pop().color; }, t = theme('azul');
    assert.deepStrictEqual([-310, 310, -40, 0, null].map(color), [VERDE, ROJO, t.text, t.text, t.dim]);
    const sectores = pinta(RODANDO).textos.filter((x) => x.s === '−0,4' || x.s === '+0,1').map((x) => x.color);
    assert.deepStrictEqual(sectores, [VERDE, ROJO]);
});

test('crono: lo grande es grande, y al cerrar lo ocupa la vuelta que acabas de hacer', () => {
    PANTALLAS.forEach(([lugar, nombre]) => [pinta(es({ ms: 754500, dif: -12300 }), { lugar }), pinta(cerrada(), { lugar })].forEach((cv) => {
        const g = grandes(cv), dif = g[g.length - 1];
        assert(g[0].tam >= 170 && dif.tam >= 130, nombre + ' ' + g[0].tam + ' ' + dif.tam);
    }));
    const cv = pinta(cerrada({ ms: 111400, dif: -1400 })), g = grandes(cv).map((t) => t.s).join('');
    assert.strictEqual(g, '1:51,4−1,4'); assert(/vuelta 5 terminada/.test(dice(cv)), dice(cv)); assert(/42,6/.test(dice(cv)));
    assert(/≈1:51,4/.test(grandes(pinta(cerrada({ ms: 111400, dif: null, motivo: 'senal', aprox: true }))).map((t) => t.s).join('')));
    assert(/Sin señal/.test(dice(pinta(cerrada({ dif: null, motivo: 'senal', aprox: true }))))); assert(/Boxes/.test(dice(pinta(cerrada({ dif: null, motivo: 'boxes' })))));
});

test('crono: las cifras que corren no bailan', () => {
    const sitio = (ms) => grandes(pinta(es({ ms, dif: null }))).slice(0, 6).map((t) => t.x + t.w / 2);
    const a = sitio(71111), b = sitio(84848);
    assert.strictEqual(a.length, 6);
    a.forEach((x, i) => assert(Math.abs(x - b[i]) < 0.6, i + ': ' + x + ' ' + b[i]));
});

test('la cabecera: pestanas, avisos y como va el GPS', () => {
    const t = theme('azul'), cv = lienzo(ID8, 2880, 764);
    const con = (senal) => { const c = lienzo(ID8, 2880, 764); cabecera.senal = senal; G.header(c, t, 0, 0, 2880, 80, 'M Race Chrono', ['Crono', 'Vueltas'], 0, []); return c.textos[c.textos.length - 1].s; };
    assert.deepStrictEqual(['bien', 'flojo', 'sin', null].map(con), ['GPS bien', 'GPS flojo', 'Sin GPS', 'Sin GPS']);
    // como la llama display.js en iDrive 8, y luego la firma
    cabecera.senal = 'flojo';
    assert.strictEqual(G.header(cv, t, 0, 0, 2880, 80, 'M Race Chrono', ['Crono', 'Vueltas', 'Settings'], 1, [{ text: 'PRUEBA' }, { text: 'DEMO' }], true, true), 2880);
    cv.text(FIRMA, 2880 - 18, 97, 12, '#ffffff40', { align: 'right', font: 'label' });
    assert.deepStrictEqual(cv.textos.map((x) => x.s), ['Crono', 'Vueltas', 'Settings', 'PRUEBA', 'DEMO', 'GPS flojo', FIRMA]);
    cv.tabRects.forEach((r) => assert(r.w >= 150 && r.h === 80));
    cv.textos.forEach((a, i) => cv.textos.slice(i + 1).forEach((b) => assert(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, a.s + ' pisa ' + b.s)));
    const p = pinta(es({ senal: 'sin', prueba: true, demo: true }), { lugar: null }); ['Sin GPS', 'PRUEBA', 'DEMO', 'Crono', 'Vueltas'].forEach((s) => assert(dice(p).indexOf(s) >= 0, s));
    // en iDrive 8 lo más alto de la página empieza por debajo de la firma
    pinta(RODANDO).textos.forEach((x) => assert(x.y * ID8.scale + ID8.oy >= 101, x.s));
});

corre();
