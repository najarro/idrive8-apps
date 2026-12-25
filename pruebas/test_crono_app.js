'use strict';
// M Race Chrono: la app entera, como la arranca el kit, con un coche de mentira.
//   node pruebas/test_crono_app.js [parte del nombre]

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, corre, cerca, app, RAIZ, APP } = require('./comun');
const { pista, tanda } = require('./simulador');

const KIT = path.join(RAIZ, 'kit', 'runtime'), lee = (...p) => JSON.parse(fs.readFileSync(path.join(RAIZ, ...p), 'utf8'));
require.cache[path.join(KIT, 'locale.json')] = { id: 'locale', loaded: true, exports: { language: 'es', strings: lee('kit', 'runtime', 'locales', 'es.json'), credit: '' } };
let impl = null;
require.cache[path.join(KIT, 'mgu.js')] = { id: 'mgu', loaded: true, exports: { run: (x) => { impl = x; } } };
const { Recorder } = require(path.join(KIT, 'record')), { theme } = require(path.join(KIT, 'themes'));
app('main');
const { ESCUCHA } = app('gps'), { Almacen } = app('almacen'), SPEC = lee('apps', 'm_race_chrono', 'app.json');
const ESTADO = 'de.bmw.infrastructure.VehicleCondition', RED = 'de.bmw.infotainment.GPSData', COCHE = 'de.bmw.infotainment.vehicle.Vehicle2';
const ID8 = { full: true, w: 2880, h: 764, scale: 1.419, ox: 305, oy: 26 };

/* ---------------- el coche y el kit, de mentira ---------------- */
const reloj = { ms: 5e6 }, relojes = [], ponReloj = global.setInterval, hr = process.hrtime;
const carpetas = [];
const carpeta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'crono-app-')); carpetas.push(d); return d; };
process.on('exit', () => carpetas.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

function lienzo() {
    const cv = new Recorder(1600, 520, { textScale: ID8.scale }), text = cv.text;
    cv.place = ID8; cv.own = true; cv.chrome = { tabs: null }; cv.textos = [];
    cv.text = function (s, ...x) { cv.textos.push(String(s)); return text.call(cv, s, ...x); };
    return cv;
}

/** Arranca la app como el kit. Los setInterval no corren solos: los mueve pasa(ms), que también mueve el reloj. */
async function arranca(o) {
    o = o || {};
    const manejadores = {}, lineas = [], anota = (x) => lineas.push(String(x)), dir = o.dir || carpeta(), panico = [];
    const valores = Object.assign(SPEC.settings.reduce((r, s) => Object.assign(r, { [s.key]: s.default }), {}), o.ajustes);
    const settings = { get: (k) => valores[k], set: (k, v) => { valores[k] = v; } };
    const signals = o.signals || { watch: async (iface, instancia, h) => { manejadores[iface] = h; return { iface, available: true, proxy: null, error: null }; } };
    const bg = { app: {}, log: { info: anota, warn: anota, error: anota }, settings, signals, spec: SPEC, dataDir: dir, onPanic: (fn) => panico.push(fn) };
    const cada = [], pantalla = { visible: true, cv: null, fn: null, tab: null, rueda: null };
    global.setInterval = (fn, ms) => { cada.push({ fn, ms, toca: reloj.ms + ms }); return { unref: () => undefined }; };
    process.hrtime = () => [Math.floor(reloj.ms / 1000), Math.round(reloj.ms % 1000 * 1e6)];
    relojes.push(cada);
    const background = o.seguro ? null : await impl.background(bg);
    const ctx = Object.assign({}, bg, {
        background, display: {}, theme: () => theme('azul'), canvas: () => lienzo(), hideButton: () => undefined,
        ui: { isVisible: (s) => s === 'MAIN' && pantalla.visible, image: (n, cv) => { pantalla.cv = cv; return Promise.resolve(); }, onClick: () => undefined },
        onTab: (fn) => { pantalla.tab = fn; }, onScroll: (fn) => { pantalla.rueda = fn; }, loop: (s, fps, fn) => { pantalla.fn = fn; },
    });
    if (!o.sinPantalla) await impl.start(ctx);
    const pasa = (ms) => { const fin = reloj.ms + ms; while (reloj.ms < fin) { reloj.ms = Math.min(fin, reloj.ms + 100); cada.forEach((c) => { if (reloj.ms >= c.toca) { c.toca += c.ms; c.fn(); } }); } };
    const dice = () => { pasa(100); pantalla.fn(); return pantalla.cv.textos.join(' | '); };
    /** La tanda entra por la red del coche, como en un M2: posición una vez por segundo y velocidad. */
    const rueda = (fixes, cadaUna) => {
        const t0 = reloj.ms - fixes[0].t;
        fixes.forEach((f) => {
            pasa(Math.max(0, f.t + t0 - reloj.ms));
            manejadores[COCHE].statusCarSpeed2({ speedVehicleCentreOfGravity: Math.round(f.v * 3.6 / 0.015625) });
            manejadores[RED].GPSPositionCAN({ statusGPSLatitudeCAN: Math.round(f.lat * 3600000) + 2147483648, statusGPSLongitudeCAN: Math.round(f.lon * 3600000) + 2147483648 });
            if (cadaUna) cadaUna(f);
        });
    };
    return { dir, valores, manejadores, lineas, background, pantalla, pasa, dice, rueda, panico, toca: (k) => { pantalla.fn(); return pantalla.cv.targets.filter((q) => q.key === k)[0].run(); }, disco: () => new Almacen({ dir: path.join(dir, 'crono'), log: bg.log }).sesiones() };
}
const huella = (dir) => fs.readdirSync(dir).sort().map((f) => { const p = path.join(dir, f), s = fs.statSync(p); return s.isDirectory() ? [f, huella(p)] : [f, fs.readFileSync(p, 'utf8')]; });

/* ---------------- app.json ---------------- */
test('app.json: nombre, version, arranque solo y las señales que se escuchan, sin escribir nada', () => {
    assert.deepStrictEqual([SPEC.id, SPEC.title, SPEC.version, SPEC.autostart, SPEC.mguHmi, SPEC.requires, SPEC.loggingId], ['m_race_chrono', 'M Race Chrono', '0.1.0', true, ['ID8'], { 'idrive7-renderd': '2.1.15' }, 'OAMR']);
    ESCUCHA.concat({ iface: ESTADO, instancia: '1', miembros: ['VehicleCondition', 'vehicleConditionNoCrc'] }).forEach((e) => {
        const s = SPEC.signals[e.iface];
        assert(s && s._optional, e.iface); assert.strictEqual(s._instances || '1', e.instancia, e.iface);
        e.miembros.forEach((m) => assert(s[m] || (s._broadcasts || []).indexOf(m) >= 0, e.iface + '.' + m));
    });
    assert.strictEqual(Object.keys(SPEC.signals).length, ESCUCHA.length + 1);
    Object.keys(SPEC.signals).forEach((i) => Object.keys(SPEC.signals[i]).forEach((k) => { assert.notStrictEqual(k, '_methods'); if (k[0] !== '_') assert(/^r?s$/.test(SPEC.signals[i][k]), i + '.' + k); }));
    assert.deepStrictEqual(SPEC.screens.map((s) => [s.name, s.title, s.buttons.map((b) => b[0])]), [['MAIN', 'M Race Chrono', ['BTN_SETTINGS']]]);
});

test('todo lo que la app necesita viaja en el paquete, y lo que guarda cabe en lo que el coche le da', () => {
    // kit/tools/build.py solo mete los .js y las carpetas: un .json suelto se queda fuera y la app no arranca en el coche
    const sueltos = fs.readdirSync(APP).filter((f) => !f.endsWith('.js') && !fs.statSync(path.join(APP, f)).isDirectory());
    assert.deepStrictEqual(sueltos.sort(), ['app.json', 'icon.png']);
    fs.readdirSync(APP).filter((f) => f.endsWith('.js')).forEach((f) => {
        (fs.readFileSync(path.join(APP, f), 'utf8').match(/require\('\.[^']*'\)/g) || []).map((r) => r.slice(9, -2)).filter((r) => r.indexOf('./kit/') < 0)
            .forEach((r) => assert(fs.existsSync(path.join(APP, r + '.js')), f + ': ' + r));
    });
    ['datos/circuitos.json', 'datos/demo.json', 'datos/DATOS.txt', 'letras/OFL.txt'].forEach((f) => assert(fs.existsSync(path.join(APP, f)), f));
    const delCoche = SPEC.maxDiskUsage || Number(/'maxDiskUsage', (\d+)/.exec(fs.readFileSync(path.join(RAIZ, 'kit', 'tools', 'build.py'), 'utf8'))[1]);
    const { MAX_BYTES } = app('almacen'), APP_Y_REGISTRO = 5 * 1024 * 1024;
    assert(MAX_BYTES + APP_Y_REGISTRO <= delCoche, MAX_BYTES + ' de ' + delCoche);
    assert(MAX_BYTES >= 1000 * 8 * 1024, 'mil vueltas con su recorrido');
});

test('ajustes: color, comparar con, probar fuera de circuito y demostracion', () => {
    const s = SPEC.settings.reduce((r, x) => Object.assign(r, { [x.key]: x }), {}), valores = (k) => s[k].options.map((o) => o[0]);
    assert.deepStrictEqual(Object.keys(s), ['theme', 'contra', 'prueba', 'demo']);
    assert.deepStrictEqual(s.theme, lee('apps', 'panel_m2', 'app.json').settings.filter((x) => x.key === 'theme')[0]);
    assert.deepStrictEqual([s.contra.label, s.contra.options, s.contra.default], ['Comparar con', [['hoy', 'Mi mejor de hoy'], ['record', 'Mi récord']], 'hoy']);
    ['prueba', 'demo'].forEach((k) => assert.deepStrictEqual([valores(k), s[k].default], [['off', 'on'], 'off']));
    assert.strictEqual(s.prueba.label, 'Probar fuera de circuito');
});

/* ---------------- en el coche ---------------- */
test('por el camino de verdad: de las señales del coche a la pantalla y al disco', async () => {
    const a = await arranca(), t = tanda(pista('jarama'), { semilla: 3, vueltas: 4, conHora: false }), fases = {};
    assert(/Sin circuito cerca/.test(a.dice()));
    a.rueda(t.fixes, () => { const e = a.background.director.estado(reloj.ms, a.background.gps.estado()); fases[e.fase] = 1; });
    const d = a.dice(); assert(/JARAMA/.test(d) && /vuelta 5/.test(d) && /contra tu mejor de hoy/.test(d), d);
    assert(fases.esperando && fases.rodando && fases.cerrada);
    const [s] = a.disco(); assert.strictEqual(s.vueltas.length, 4);
    s.vueltas.forEach((v, i) => cerca(v.ms, t.verdad[i].ms, 400, 'vuelta ' + (i + 1)));
    a.pantalla.tab(1, false); assert(/Sesiones/.test(a.dice()) && /Jarama/.test(a.dice()));
    // en marcha no se puede copiar ni borrar; la sesión en curso, ni parado
    a.toca('sesion:' + s.id); assert(!a.pantalla.cv.targets.some((q) => q.key === 'borrar'));
    a.manejadores[COCHE].statusCarSpeed2({ speedVehicleCentreOfGravity: 0 }); a.dice();
    assert.deepStrictEqual(a.pantalla.cv.targets.map((q) => q.key), ['atras', 'copiar']);
});

test('las dos paginas: la pestaña abierta lleva a la lista, cerrar los Ajustes no', async () => {
    const dir = carpeta(), alm = new Almacen({ dir: path.join(dir, 'crono'), log: { info() {}, warn() {} } });
    const vueltas = Array.from({ length: 30 }, (_, i) => ({ n: i + 1, desde: i * 1e5, ms: 1e5, kmhMax: 200, motivo: null, trazado: 't1', porConfirmar: false, sectores: null }));
    alm.guardaSesion({ id: '20260801-100000', circuito: 'jarama', empezada: Date.UTC(2026, 7, 1), dia: '2026-08-01', prueba: false, cerrada: true, vueltas });
    const a = await arranca({ dir });
    assert.strictEqual(a.pantalla.rueda(50), false, 'en el cronómetro no hay nada que recorrer');
    a.pantalla.tab(1, false); a.dice(); a.toca('sesion:20260801-100000'); assert(/Sector 1/.test(a.dice()));
    assert.strictEqual(a.pantalla.rueda(120), true);
    a.pantalla.tab(1, true); assert(/Sector 1/.test(a.dice()));
    a.pantalla.tab(1, false); assert(!/Sector 1/.test(a.dice()));
    a.pantalla.tab(0, false); assert(/Sin circuito cerca/.test(a.dice()));
});

test('solo aprende circuitos con la app a la vista', async () => {
    const a = await arranca(); a.pasa(1100); assert(/Da una vuelta y lo aprendo/.test(a.dice()));
    a.pantalla.visible = false; a.pasa(1100); assert(!/lo aprendo/.test(a.dice()));
});

test('coche apagado: se cierra la sesion y se quitan «probar fuera de circuito» y la demostracion', async () => {
    const a = await arranca({ ajustes: { prueba: 'on', demo: 'on' } });
    assert.deepStrictEqual([a.valores.prueba, a.valores.demo], ['off', 'off'], 'al arrancar siempre están quitados');
    a.rueda(tanda(pista('jarama'), { semilla: 3, vueltas: 2, conHora: false }).fixes);
    assert.strictEqual(a.disco()[0].cerrada, false);
    const estado = (n) => a.manejadores[ESTADO].VehicleCondition({ statusConditionVehicle: n });
    estado(10); assert.strictEqual(a.disco()[0].cerrada, false);
    a.valores.prueba = 'off'; estado(5);
    assert.strictEqual(a.disco()[0].cerrada, true); assert.strictEqual(a.background.director.enCurso, null);
    a.valores.prueba = 'on'; a.valores.demo = 'on'; estado(3); assert.deepStrictEqual([a.valores.prueba, a.valores.demo], ['off', 'off']);
});

test('sin señales del coche la app arranca y dice Sin GPS', async () => {
    const a = await arranca({ signals: { watch: async () => { throw new Error('no hay red del coche'); } } });
    a.pasa(5000); const d = a.dice(); assert(/Sin circuito cerca/.test(d), d);
    assert.strictEqual(app('pista').cabecera.senal, 'sin'); assert(a.lineas.some((l) => /no hay red del coche/.test(l)));
    // si solo falla una, las demás siguen
    const h = {}, b = await arranca({ signals: { watch: async (iface, i, m) => { if (iface === RED) throw new Error('esa no'); h[iface] = m; return { available: true }; } } });
    assert(h[COCHE] && b.lineas.some((l) => /esa no/.test(l)));
});

test('si una señal del coche no contesta nunca, la app se abre igual', async () => {
    const abierta = await Promise.race([arranca({ signals: { watch: () => new Promise(() => undefined) } }), new Promise((r) => setTimeout(r, 200, null))]);
    assert(abierta, 'se ha quedado esperando'); assert(/Sin circuito cerca/.test(abierta.dice()));
});

test('en modo seguro el kit no lanza lo de fondo: lo hace la pantalla', async () => {
    const a = await arranca({ seguro: true }); a.pasa(1100); assert(/Da una vuelta y lo aprendo/.test(a.dice()));
});

test('un fallo en lo que se hace cada segundo no tumba la app', async () => {
    const a = await arranca(); a.background.gps.tic = () => { throw new Error('se ha roto'); };
    a.pasa(5000); assert.strictEqual(a.lineas.filter((l) => /se ha roto/.test(l)).length, 1, 'se apunta una vez, no cada segundo');
    assert(/Sin circuito cerca/.test(a.dice()));
});

test('con «Parar todas las apps» la pagina deja sitio a la franja', async () => {
    const a = await arranca(); a.valores.demo = 'on';
    const alto = () => { a.dice(); return a.pantalla.cv.targets; };
    a.pantalla.tab(1, false); alto(); const antes = a.pantalla.cv.targets[0].y;
    a.panico.forEach((fn) => fn(true)); alto(); assert(antes < 200 && a.pantalla.cv.targets[0].y > antes + 50);
});

/* ---------------- demostración ---------------- */
test('la demostracion: ya lleva 4 vueltas de Jarama, una de Boxes, y no toca nada de lo guardado', async () => {
    const a = await arranca(); a.pasa(2000);
    const antes = JSON.stringify(huella(a.dir));
    a.valores.demo = 'on';
    let d = a.dice(); assert(/JARAMA/.test(d) && /vuelta 5/.test(d) && !/terminada/.test(d), d); assert.strictEqual(app('pista').cabecera.senal, 'bien');
    a.pantalla.tab(1, false); a.dice(); a.toca(a.pantalla.cv.targets[0].key); d = a.dice();
    assert.strictEqual((d.match(/Boxes/g) || []).length, 1, d); ['1', '2', '3', '4'].forEach((n) => assert(a.pantalla.cv.textos.indexOf(n) >= 0, n)); assert(a.pantalla.cv.textos.indexOf('5') < 0);
    a.pantalla.tab(0, false);
    for (let s = 0; s < 60; s++) { a.pasa(1000); a.dice(); }
    assert.strictEqual(JSON.stringify(huella(a.dir)), antes); assert.strictEqual(a.background.almacen.sesiones().length, 0);
    a.valores.demo = 'off'; assert(/Sin circuito cerca/.test(a.dice()));
});

test('la demostracion da vueltas sin fin, todas buenas, y se para si no se mira', () => {
    const { Demo } = app('demo'), r = { t: 1e6 }, demo = new Demo(() => r.t), v = () => demo.almacen.sesiones()[0].vueltas;
    assert.deepStrictEqual(v().map((x) => x.motivo).sort(), ['boxes', null, null, null].sort());
    for (let s = 0; s < 1800; s++) { r.t += 1000; demo.paso(); }
    const nuevas = v().slice(4); assert(nuevas.length >= 14, String(nuevas.length));
    nuevas.forEach((x) => { assert(!x.motivo && !x.porConfirmar, JSON.stringify(x)); assert(x.ms > 95000 && x.ms < 130000, String(x.ms)); });
    const difs = nuevas.map((x) => x.ms); assert(Math.max.apply(null, difs) - Math.min.apply(null, difs) > 500, 'unas mejores y otras peores');
    const cuantas = v().length, { ms } = demo.director.estado(demo.reloj(), demo.gps.estado());
    r.t += 3600000; demo.paso(); cerca(demo.director.estado(demo.reloj(), demo.gps.estado()).ms, ms, 6000); assert.strictEqual(v().length, cuantas);
});

test('una sesion copiada del coche vale para la demostracion, y al acabarse no pasa nada', () => {
    const { Demo } = app('demo'), { paraDemo } = require('./repite'), t = tanda(pista('jarama'), { semilla: 4, vueltas: 3 }), r = { t: 1e6 };
    const demo = new Demo(() => r.t, paraDemo(t.fixes)), fin = t.fixes[t.fixes.length - 1].t - t.fixes[0].t;
    assert.strictEqual(demo.almacen.sesiones().length, 0, 'empieza por el principio');
    for (let s = 0; s < fin / 1000 + 60; s++) { r.t += 1000; demo.paso(); demo.director.estado(demo.reloj(), demo.gps.estado()); }
    assert.strictEqual(demo.almacen.sesiones()[0].vueltas.length, 3);
});

corre().then(() => { global.setInterval = ponReloj; process.hrtime = hr; });
