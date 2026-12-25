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

test('crono: el nombre va en mayusculas, pero la unidad no', () => {
    const titulo = (cambios) => dice(pinta(es(cambios))), nuevo = { circuito: 'Circuito nuevo · 3,3 km', trazado: '3,3 km', vuelta: 2 };
    assert(titulo(nuevo).indexOf('CIRCUITO NUEVO · 3,3 km · vuelta 2') >= 0, titulo(nuevo));
    const repetido = Object.assign({}, VACIO, { fase: 'esperando', circuito: 'Circuito nuevo · 12,3 km (2)', trazado: '12,3 km' });
    assert(titulo(repetido).indexOf('CIRCUITO NUEVO · 12,3 km (2)') >= 0, titulo(repetido));
    assert(titulo({}).indexOf('JARAMA · 3,9 km · vuelta 5') >= 0, titulo({}));
});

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

/* ---------------- la página de vueltas ---------------- */
const { Vueltas } = app('vueltas'), { Almacen } = app('almacen');
const SILENCIO = { info: () => undefined, warn: () => undefined }, DIEZ = new Date(2026, 11, 25, 10, 30).getTime();
const vuelta = (n, ms, mas) => Object.assign({ n, desde: n * 120000, ms, kmhMax: 214.6, motivo: null, trazado: 't1', porConfirmar: false, sectores: [ms / 3, ms / 3, ms / 3] }, mas);
const sesion = (id, mas) => Object.assign({ id, circuito: 'jarama', empezada: DIEZ, dia: '2026-12-25', prueba: false, cerrada: true, vueltas: [vuelta(1, 112800), vuelta(2, 112100), vuelta(3, 95000, { motivo: 'boxes', trazado: null, sectores: null })] }, mas);
const APRENDIDO = { id: 'nuevo-7', nombre: 'Circuito nuevo · 4,4 km', lat: 41, lon: -2, rumbo: 90, deLaLista: false, prueba: false, creado: 7 };
const punto = (t) => ({ t, lat: 40.6 + t / 1e7, lon: -3.58, v: 40, odo: t / 25 });

/** La página, con lo de fuera a mano: si se rueda, qué sesión está en curso, la hora y la memoria USB. */
function monta(sesiones, o) {
    const almacen = new Almacen({ dir: null, log: SILENCIO }), fuera = Object.assign({ marcha: false, curso: null, t: 0, usb: null }, o);
    almacen.guardaCircuito(APRENDIDO);
    almacen.guardaTrazados(lista().filter((c) => c.id === 'jarama')[0], [{ id: 't1', nombre: '3,9 km', largo: 3850, forma: [{ t: 0, x: 0, y: 0, v: 40, odo: 0, s: 0 }, { t: 1000, x: 40, y: 0, v: 40, odo: 40, s: 40 }], record: { ms: 112100, sesion: 's-1', n: 2 } }]);
    sesiones.forEach((s) => { almacen.guardaSesion(s); s.vueltas.forEach((v) => almacen.guardaRecorrido(s.id, v.n, [punto(0), punto(1000)])); });
    const pagina = new Vueltas({ almacen, circuitos: lista(), enMarcha: () => fuera.marcha, enCurso: () => fuera.curso, reloj: () => fuera.t, memoria: () => fuera.usb, log: SILENCIO });
    const ve = (lugar, parado) => { const cv = lienzo(lugar === undefined ? ID8 : lugar); pagina.pinta(cv, theme('azul'), { senal: 'bien', prueba: true, demo: true, parado: !!parado }); return cv; };
    const boton = (cual) => ve().targets.filter((q) => q.key === cual)[0];
    return { almacen, pagina, fuera, ve, boton, toca: (cual) => { const b = boton(cual); assert(b, 'no se puede tocar ' + cual); return b.run(); }, dice: () => dice(ve()) };
}
const colorDe = (cv, s) => { const t = cv.textos.filter((x) => x.s === s)[0]; assert(t, 'no sale ' + s); return t.color; };

test('lista de sesiones: circuito, trazado, dia, vueltas y mejor', () => {
    assert(/Todavía no hay sesiones/.test(monta([]).dice()));
    const m = monta([sesion('s-1'), sesion('s-2', { circuito: 'nuevo-7', empezada: DIEZ - 26 * 3600000, dia: '2026-12-24', prueba: true, vueltas: [vuelta(1, 65000, { trazado: null, porConfirmar: true })] }), sesion('s-3', { circuito: 'ya-no-esta', empezada: DIEZ - 1e10, dia: '2026-08-31' })]);
    const cv = m.ve(), d = dice(cv);
    ['Jarama', '3,9 km', '25 dic 2026, 10:30', '3', '1:52,1', 'Circuito nuevo · 4,4 km', '24 dic 2026, 8:30', 'prueba', '31 ago 2026'].forEach((s) => assert(d.indexOf(s) >= 0, 'falta «' + s + '» en ' + d));
    assert(d.indexOf('1:05,0') < 0, 'una vuelta sin confirmar no es la mejor de una sesión terminada');
    assert.strictEqual(cv.targets.length, 3);
    m.toca('sesion:s-1'); assert(/Borrar sesión/.test(m.dice()));
    m.toca('atras'); assert(m.dice().indexOf('Borrar sesión') < 0);
    m.fuera.curso = 's-2'; assert(/1:05,0/.test(m.dice()), 'en la que está en curso, sí');
});

test('dentro de una sesion: numero, tiempo, sectores y velocidad; las que no cuentan, atenuadas y con su motivo', () => {
    const vueltas = [vuelta(1, 112800), vuelta(2, 112100, { sectores: [36200, 34100, 41800], kmhMax: 198.4 }), vuelta(3, 95000, { motivo: 'boxes', trazado: null, sectores: null }),
        vuelta(4, 113000, { motivo: 'senal', trazado: null, sectores: null }), vuelta(5, 101000, { trazado: null, porConfirmar: true, sectores: null })];
    const m = monta([sesion('s-1', { vueltas })]), t = theme('azul');
    m.pagina.abre('s-1');
    const cv = m.ve(), d = dice(cv);
    ['Jarama', '1:52,8', '1:52,1', '36,2', '34,1', '41,8', '198', 'Boxes', '≈1:53,0', 'Sin señal', 'Incompleta'].forEach((s) => assert(d.indexOf(s) >= 0, 'falta «' + s + '» en ' + d));
    assert.deepStrictEqual(['1:52,1', '1:52,8', '1:35,0', '≈1:53,0', '1:41,0'].map((s) => colorDe(cv, s)), [VERDE, t.text, t.dim, t.dim, t.dim]);
    m.fuera.curso = 's-1';
    assert(/Por confirmar/.test(m.dice()) && m.dice().indexOf('Incompleta') < 0);
    // con dos trazados, cada vuelta dice el suyo
    const dos = monta([sesion('s-1', { vueltas: [vuelta(1, 112800), vuelta(2, 80000, { trazado: 't2' })] })]);
    dos.pagina.abre('s-1'); assert((dos.dice().match(/3,9 km/g) || []).length === 2, dos.dice());
});

test('Copiar a USB: copia la sesion abierta y dice como ha ido', async () => {
    const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'crono-usb-'));
    try {
        const m = monta([sesion('s-1'), sesion('s-2', { empezada: DIEZ - 1e8 })]); m.pagina.abre('s-2');
        await m.toca('copiar'); assert(/Sin memoria USB/.test(m.dice()), m.dice());
        m.fuera.usb = dir; const va = m.toca('copiar');
        assert(/Copiando/.test(m.dice()) && !m.boton('copiar'), 'mientras copia no se puede volver a pulsar'); await va;
        assert(/Copiada: m-race-chrono-jarama-s-2\.csv/.test(m.dice()), m.dice()); assert.deepStrictEqual(fs.readdirSync(dir), ['m-race-chrono-jarama-s-2.csv']);
        m.fuera.usb = path.join(dir, 'no-esta', 'a'.repeat(120)); await m.toca('copiar');
        assert(/No se ha podido copiar/.test(m.dice())); PANTALLAS.forEach(([lugar, nombre]) => repasa(m.ve(lugar), nombre + ' con el error'));
        m.pagina.atras(); m.pagina.abre('s-1'); assert(!/No se ha podido/.test(m.dice()), 'el aviso era de la otra sesión');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Borrar sesion pide confirmacion', () => {
    const m = monta([sesion('s-1'), sesion('s-2', { empezada: DIEZ - 1e8, circuito: 'nuevo-7' })]), quedan = () => m.almacen.sesiones().map((s) => s.id);
    m.pagina.abre('s-1'); m.toca('borrar');
    assert(/Pulsa otra vez para borrar/.test(m.dice())); assert.strictEqual(quedan().length, 2);
    m.fuera.t = 5001; assert(!/Pulsa otra vez/.test(m.dice()), 'se olvida a los 5 s');
    m.toca('borrar'); m.pagina.atras(); m.pagina.abre('s-2'); assert(!/Pulsa otra vez/.test(m.dice()), 'se olvida al cambiar de sesión');
    m.toca('borrar'); assert.strictEqual(quedan().length, 2);
    m.fuera.t += 4900; m.toca('borrar'); assert.deepStrictEqual(quedan(), ['s-1']);
    assert(/Sesión borrada\. También se olvida «Circuito nuevo · 4,4 km»/.test(m.dice()), m.dice()); assert(m.boton('sesion:s-1'), 'vuelve a la lista');
    m.pagina.abre('s-1'); m.toca('borrar'); m.toca('borrar'); assert(/Sesión borrada/.test(m.dice()) && !/olvida/.test(m.dice()));
    assert(/Todavía no hay sesiones/.test(m.dice()));
    m.fuera.t += 60000; assert(!/Sesión borrada/.test(m.dice()));
});

test('si el almacen no puede borrarla, lo dice', () => {
    const m = monta([sesion('s-1')]); m.pagina.abre('s-1');
    m.almacen.borraSesion = () => ({ olvidado: null });          // otro proceso tiene el mando
    m.toca('borrar'); m.toca('borrar'); assert(/No se ha podido borrar/.test(m.dice()), m.dice());
});

test('en marcha los dos botones estan apagados', () => {
    const m = monta([sesion('s-1')]); m.pagina.abre('s-1');
    const antes = { copiar: m.boton('copiar'), borrar: m.boton('borrar') };
    m.toca('borrar');
    const otra = m.boton('borrar'); m.fuera.marcha = true;
    assert(!m.boton('copiar') && !m.boton('borrar')); assert(m.boton('atras'), 'mirar sí se puede');
    assert(!/Pulsa otra vez/.test(m.dice())); assert(/Borrar sesión/.test(m.dice()));
    otra.run(); antes.borrar.run(); assert.strictEqual(m.almacen.sesiones().length, 1, 'arrancó entre el primer toque y el segundo');
    m.fuera.marcha = false; assert(!/Pulsa otra vez/.test(m.dice()));
    m.fuera.marcha = true; return Promise.resolve(antes.copiar.run()).then(() => assert(!/Sin memoria/.test(m.dice())));
});

test('la sesion en curso no se puede borrar', () => {
    const m = monta([sesion('s-1')], { curso: 's-1' }); m.pagina.abre('s-1');
    assert(!m.boton('borrar') && m.boton('copiar'));
    m.fuera.curso = null; const b = m.boton('borrar'); b.run(); m.fuera.curso = 's-1'; b.run();
    assert.strictEqual(m.almacen.sesiones().length, 1);
});

test('40 vueltas y 40 sesiones se pueden recorrer, y nada se sale', () => {
    const LARGO = { circuito: 'nuevo-7', prueba: true };
    const vueltas = Array.from({ length: 40 }, (_, i) => vuelta(i + 1, 754500 + i, { sectores: [254500, 254500, 254500], trazado: i % 2 ? 't1' : 't2', kmhMax: 254.6, motivo: [null, 'boxes', 'senal'][i % 3] }));
    const m = monta(Array.from({ length: 40 }, (_, i) => sesion('s-' + (10 + i), Object.assign({ empezada: DIEZ - i * 1e7, vueltas }, i % 2 ? LARGO : null))));
    m.almacen.guardaCircuito(Object.assign({}, APRENDIDO, { nombre: 'Barcelona-Catalunya · otra meta (2)' }));
    const recorre = (clave) => {
        const vistas = {}; let pasos = 0;
        do { [false, true].forEach((parado) => PANTALLAS.forEach(([lugar, nombre]) => { const cv = m.ve(lugar, parado); repasa(cv, nombre + ' ' + clave + ' ' + pasos); if (parado) cv.textos.filter((t) => t.y + t.h > 40).forEach((t) => assert(t.y >= FRANJA, t.s)); }));
            clave(m.ve()).forEach((k) => { vistas[k] = 1; }); } while (m.pagina.rueda(40) && ++pasos < 1000);
        assert(m.pagina.rueda(40) === false && m.pagina.rueda(-40) === true); while (m.pagina.rueda(-500)); assert.strictEqual(m.pagina.rueda(-40), false);
        return Object.keys(vistas).length;
    };
    assert.strictEqual(recorre((cv) => cv.targets.map((q) => q.key)), 40);
    const cv = m.ve(), { y, bar } = cv.scroll; assert(y > 50 && bar.h > 20 && bar.y >= y && bar.y + bar.h <= 516, 'barra para el mando');
    cv.targets.forEach((q) => assert(q.h * ID8.scale >= 70, 'se puede tocar con el dedo'));
    m.pagina.rueda(300); const donde = m.ve().targets[0].key; m.pagina.abre('s-20');
    assert.strictEqual(recorre((c) => c.textos.filter((x) => /^\d+$/.test(x.s) && x.x < 0).map((x) => x.s)), 40);
    m.pagina.atras(); assert.strictEqual(m.ve().targets[0].key, donde, 'la lista vuelve a donde estaba');
    // si cabe todo no hay nada que recorrer
    const poco = monta([sesion('s-1')]); assert(!poco.ve().scroll); assert.strictEqual(poco.pagina.rueda(40), false);
});

corre();
