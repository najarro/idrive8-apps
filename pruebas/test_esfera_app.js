'use strict';
// Esfera M2: la app entera, como la arranca el kit, con un coche y un cuadro de mentira.
//   node pruebas/test_esfera_app.js [parte del nombre]

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, corre, RAIZ } = require('./comun');
const { sirve, hasta } = require('./cuadro_falso');

const KIT = path.join(RAIZ, 'kit', 'runtime'), APP = path.join(RAIZ, 'apps', 'esfera_m2');
const app = (modulo) => require(path.join(APP, modulo)), lee = (...p) => JSON.parse(fs.readFileSync(path.join(RAIZ, ...p), 'utf8'));
require.cache[path.join(KIT, 'locale.json')] = { id: 'locale', loaded: true, exports: { language: 'es', strings: lee('kit', 'runtime', 'locales', 'es.json'), credit: '' } };
let impl = null, ruta = path.join(os.tmpdir(), 'sin-cuadro');
require.cache[path.join(KIT, 'mgu.js')] = { id: 'mgu', loaded: true, exports: { run: (x) => { impl = x; } } };
// el cliente de verdad, pero conectado al cuadro de mentira
const { ClusterRender } = app('cluster_render_client');
require.cache[path.join(APP, 'cluster_render_client.js')].exports = { ClusterRender: class extends ClusterRender { constructor(nombre) { super(nombre, ruta); } } };
const { Recorder } = require(path.join(KIT, 'record')), { theme } = require(path.join(KIT, 'themes'));
/** main.js recién cargado, como en cada arranque del coche. */
function carga() { delete require.cache[path.join(APP, 'main.js')]; app('main'); return impl; }
const { ESCUCHA } = app('datos'), { ENTRADAS } = app('cuadro'), SPEC = lee('apps', 'esfera_m2', 'app.json');
const ESTADO = 'de.bmw.infrastructure.VehicleCondition', CDS = 'de.bmw.infotainment.vehicle.CDS', COCHE = 'de.bmw.infotainment.vehicle.Vehicle2', INFO = 'de.bmw.infrastructure.VehicleInformation';
const DESTINOS = ENTRADAS.reduce((r, d) => Object.assign(r, { [d]: '2240x896' }), { map: '874x749' });
const ID8 = { full: true, w: 2880, h: 764, scale: 1.419, ox: 305, oy: 26 };

/* ---------------- el coche y el kit, de mentira ---------------- */
const ponReloj = global.setInterval, quitaReloj = global.clearInterval, hr = process.hrtime, abiertas = [];
const respira = () => new Promise((r) => setTimeout(r, 15));

function lienzo() {
    const cv = new Recorder(1600, 520, { textScale: ID8.scale }), text = cv.text;
    cv.place = ID8; cv.own = true; cv.chrome = { tabs: null }; cv.textos = [];
    cv.text = function (s, ...x) { cv.textos.push(String(s)); return text.call(cv, s, ...x); };
    return cv;
}

/** Arranca la app como el kit. Los setInterval no corren solos: los mueve pasa(ms), que también mueve el reloj. */
async function arranca(o) {
    o = o || {};
    const reloj = { ms: 5e6 }, manejadores = {}, servicios = {}, lineas = [], panico = [], cada = new Map(), cambios = [];
    const dir = o.dir || fs.mkdtempSync(path.join(os.tmpdir(), 'esfera-app-')), anota = (x) => lineas.push(String(x));
    const valores = Object.assign(SPEC.settings.reduce((r, s) => Object.assign(r, { [s.key]: s.default }), {}), o.ajustes);
    const settings = { get: (k) => valores[k], set: (k, v) => { valores[k] = v; cambios.push(k + '=' + v); } };
    // como el del kit: con pollMs vuelve a pedir el último valor, aunque el coche no avise
    const signals = { watch: async (iface, instancia, h, log, op) => { manejadores[iface] = h; if (op && op.pollMs) setInterval(() => { if (servicios[iface].available && a.quieto[iface]) a.quieto[iface](); }, op.pollMs); servicios[iface] = { iface, available: true, proxy: null, error: null }; return servicios[iface]; } };
    const bg = { app: {}, log: { info: anota, warn: anota, error: anota }, settings, signals, spec: SPEC, dataDir: dir, onPanic: (fn) => panico.push(fn) };
    const a = { quieto: {} };
    let serie = 0;
    global.setInterval = (fn, ms) => { const id = ++serie; cada.set(id, { fn, ms, toca: reloj.ms + ms, veces: 0 }); return id; };
    global.clearInterval = (id) => cada.delete(id);
    process.hrtime = () => [Math.floor(reloj.ms / 1000), Math.round(reloj.ms % 1000 * 1e6)];
    const { background: detras, start } = carga(), background = o.seguro ? null : await detras(bg), pantalla = { visible: true, cv: null, fn: null };
    const ctx = Object.assign({}, bg, {
        background, theme: () => theme('m_tricolour'), canvas: () => lienzo(),
        ui: { isVisible: (s) => s === 'MAIN' && pantalla.visible, image: (n, cv) => { assert.strictEqual(n, 'MAIN_GFX'); pantalla.cv = cv; return Promise.resolve(); } },
        loop: (s, fps, fn) => { pantalla.fn = fn; },
    });
    // en modo seguro el kit no llama a la app; «Volver a arrancar normal» llama a las dos partes, pero ctx.background se queda en null
    const deSeguro = o.seguro ? await detras(bg) : null;
    if (!o.sinPantalla) await start(ctx);
    await respira();
    /** Pasa el tiempo; sigue (opcional) es lo que hace el coche cada 50 ms. */
    const pasa = async (ms, sigue) => {
        process.hrtime = () => [Math.floor(reloj.ms / 1000), Math.round(reloj.ms % 1000 * 1e6)];
        for (const fin = reloj.ms + ms; reloj.ms < fin;) {
            reloj.ms += 50; if (sigue) sigue();
            Array.from(cada.values()).forEach((c) => { while (reloj.ms >= c.toca) { c.toca += c.ms; c.veces++; c.fn(); } });
        }
        await respira();
    };
    Object.assign(a, {
        dir, valores, cambios, manejadores, servicios, lineas, background, pantalla, pasa, panico, cada, cierra: () => { (background || deSeguro).cuadro.para(); },
        rpm: (n) => manejadores[CDS].statusEngineSpeed2({ actualValueRPMEngineCrankshaft: n * 4 }),
        kmh: (n) => manejadores[COCHE].statusCarSpeed2({ speedVehicleCentreOfGravity: n * 64 }),
        marcha: (g, p) => manejadores[INFO].statusGearboxDrive({ statusActualGearDrive: g, statusActualStageDrive: p }),
        contacto: (n) => manejadores[ESTADO].VehicleCondition({ statusConditionVehicle: n }),
        dice: () => { pantalla.fn(); return pantalla.cv.textos.join(' '); },
    });
    abiertas.push(a);
    return a;
}

/** Una prueba con la app conectada y, si se pide, a la vista en el cuadro. */
const prueba = (nombre, o, fn) => test(nombre, async () => {
    const falso = await sirve({ destinos: o.destinos || DESTINOS, textos: o.textos }); ruta = falso.ruta;
    try {
        const a = await arranca(o);
        const capa = (filtro) => Array.from(falso.capas.values()).filter((c) => c.target === ENTRADAS[0] && filtro(c))[0];
        Object.assign(a, { falso, aguja: () => capa((c) => c.kind === 'image' && c.z === 1), letra: () => capa((c) => c.kind === 'text'), carta: () => capa((c) => c.class === 'overlay') });
        if (o.vista) {
            await a.pasa(2000); await hasta(() => a.letra(), 'capas');
            falso.enseña(ENTRADAS[0]); await hasta(() => a.background.cuadro.visible, 'a la vista');
        }
        await fn(a, falso); assert.deepStrictEqual(falso.rechazos, []);
    } finally {
        abiertas.splice(0).forEach((a) => { a.cierra(); fs.rmSync(a.dir, { recursive: true, force: true }); });
        global.setInterval = ponReloj; global.clearInterval = quitaReloj; process.hrtime = hr; await falso.corta();
    }
});

/* ---------------- app.json y el paquete ---------------- */
test('app.json: nombre, version, arranque solo, lo que necesita y las señales que se escuchan, sin escribir nada', () => {
    assert.deepStrictEqual([SPEC.id, SPEC.title, SPEC.version, SPEC.autostart, SPEC.mguHmi], ['esfera_m2', 'Esfera M2', '0.1.0', true, ['ID8']]);
    assert.deepStrictEqual(SPEC.requires, { 'idrive7-renderd': '2.1.15', 'cluster-render': '0.9.13', 'esfera-m2-cuadro': '0.1.0' });
    ['m_race_chrono', 'panel_m2', 'sonda_gps'].forEach((otra) => assert.notStrictEqual(lee('apps', otra, 'app.json').loggingId, SPEC.loggingId));
    ESCUCHA.concat({ iface: ESTADO, campos: ['VehicleCondition', 'vehicleConditionNoCrc'] }).forEach((e) => {
        assert(SPEC.signals[e.iface] && SPEC.signals[e.iface]._optional, e.iface); e.campos.forEach((c) => assert(SPEC.signals[e.iface][c], e.iface + '.' + c));
    });
    assert.strictEqual(Object.keys(SPEC.signals).length, ESCUCHA.length + 1);
    Object.keys(SPEC.signals).forEach((i) => Object.keys(SPEC.signals[i]).filter((k) => k !== '_optional').forEach((k) => assert(/^r?s$/.test(SPEC.signals[i][k]), i + '.' + k)));
    // las de la marcha solo se escuchan: pedirlas, si el coche no sabe contestar, puede impedir instalar la app
    ESCUCHA.slice(2).forEach((e) => e.campos.forEach((c) => assert.strictEqual(SPEC.signals[e.iface][c], 's', c)));
    assert.deepStrictEqual(SPEC.screens.map((s) => [s.name, s.title, s.buttons]), [['MAIN', 'Esfera M2', [['BTN_SETTINGS', 'Ajustes']]]]);
    assert.deepStrictEqual(SPEC.settings, [{ key: 'carta', label: 'Carta de ajuste', type: 'choice', default: 'off', options: [['off', 'No'], ['on', 'Sí']] }]);
});

test('todo lo que la app necesita viaja en el paquete, y el cliente conserva su licencia', () => {
    const sueltos = fs.readdirSync(APP).filter((f) => !f.endsWith('.js') && !fs.statSync(path.join(APP, f)).isDirectory());
    assert.deepStrictEqual(sueltos.sort(), ['app.json', 'icon.png']);
    fs.readdirSync(APP).filter((f) => f.endsWith('.js')).forEach((f) => (fs.readFileSync(path.join(APP, f), 'utf8').match(/require\('\.[^']*'\)/g) || [])
        .map((r) => r.slice(9, -2)).filter((r) => r.indexOf('./kit/') < 0 && r.indexOf('/js/') < 0).forEach((r) => assert(fs.existsSync(path.join(APP, r.replace(/\.js$/, '') + '.js')), f + ': ' + r)));
    ['marcha.json', 'texto.json', 'OFL.txt'].forEach((f) => assert(fs.existsSync(path.join(APP, 'letras', f)), f));
    assert(/^\/\/ SPDX-License-Identifier: MPL-2\.0\r?\n\/\/ Copyright \(C\) 2026 Robert Nisipeanu/.test(fs.readFileSync(path.join(APP, 'cluster_render_client.js'), 'utf8')));
});

/* ---------------- en el coche ---------------- */
prueba('por el camino de verdad: de las señales del coche a la aguja y la marcha del cuadro', { vista: true }, async (a, falso) => {
    a.kmh(0); a.marcha('G2', 'D'); await a.pasa(300, () => a.rpm(4000));
    await hasta(() => a.letra().text === '2' && a.aguja().visible === 1, 'escena'); assert(Math.abs(falso.giro(a.aguja())) < 0.3);
    await a.pasa(500, () => a.rpm(6000)); await hasta(() => Math.abs(falso.giro(a.aguja()) - 67.5) < 0.3, 'sube');
    await a.pasa(1200); await hasta(() => a.aguja().visible === 0, 'sin mensajes, sin aguja');
    a.servicios[INFO].available = false; await a.pasa(1100); await hasta(() => a.letra().text === '—', 'sin servicio, sin marcha');
    assert(/A la vista en el cuadro/.test(a.dice()));
});

prueba('la carta: solo parado, se quita al moverse y no vuelve al parar', { vista: true, ajustes: { carta: 'on' } }, async (a) => {
    assert.strictEqual(a.valores.carta, 'off', 'la de otro día no sigue puesta');
    a.kmh(0); await a.pasa(100); a.valores.carta = 'on'; await a.pasa(100); await hasta(() => a.carta(), 'carta');
    assert(/Carta de ajuste puesta/.test(a.dice()));
    a.kmh(4); await a.pasa(50); await hasta(() => !a.carta(), 'fuera'); assert.strictEqual(a.valores.carta, 'off');
    a.kmh(0); await a.pasa(2000, () => a.kmh(0)); assert(!a.carta());
    a.valores.carta = 'on'; await a.pasa(100); await hasta(() => a.carta(), 'otra vez'); a.contacto(5); await a.pasa(100);
    await hasta(() => !a.carta(), 'al apagar, fuera'); assert.strictEqual(a.valores.carta, 'off');
});

prueba('parado mucho rato, el coche no repite la velocidad y la carta aguanta', { vista: true }, async (a) => {
    a.quieto[COCHE] = () => a.kmh(0); a.kmh(0); a.valores.carta = 'on'; await a.pasa(100); await hasta(() => a.carta(), 'carta');
    await a.pasa(30000); assert(a.carta() && a.valores.carta === 'on'); assert(/0 km\/h/.test(a.dice()));
});

prueba('sin velocidad del coche la carta no sale, y la página dice por qué', { vista: true }, async (a) => {
    a.valores.carta = 'on'; await a.pasa(500); assert(!a.carta());
    assert(/No llega la velocidad del coche/.test(a.dice()));
    a.kmh(0); await a.pasa(100); await hasta(() => a.carta(), 'en cuanto llega');
});

prueba('con el coche apagado se calla y mira una vez por segundo', { vista: true }, async (a) => {
    a.marcha('N_OR_P', 'P'); await a.pasa(200, () => a.rpm(900)); await hasta(() => a.letra().text === 'P', 'en marcha');
    a.contacto(5); await a.pasa(100); await hasta(() => a.letra().text === '' && a.aguja().visible === 0, 'callada');
    a.cada.forEach((c) => { c.veces = 0; }); const antes = a.falso.mensajes.length;
    await a.pasa(10000); Array.from(a.cada.values()).forEach((c) => assert(c.veces <= 10, c.veces + ' veces en 10 s')); assert.strictEqual(a.falso.mensajes.length, antes);
    a.contacto(10); await a.pasa(100); await hasta(() => a.letra().text === 'P', 'al encender vuelve sola');
});

const CASOS = [
    ['a la vista', { vista: true }, 'A la vista en el cuadro'],
    ['sin elegir', {}, 'Elige “Esfera M2” en el menú del cuadro'],
    ['falta el reinicio', { destinos: { map: '874x749' } }, 'Reinicia la pantalla desde la Store para que aparezca en el cuadro'],
    ['programa viejo', { textos: false }, 'Con el coche parado, instala o actualiza Cluster renderer desde la Store y reinicia la pantalla'],
];
CASOS.forEach(([nombre, o, texto]) => prueba('la página dice cómo está: ' + nombre, o, async (a) => {
    await a.pasa(3000); await hasta(() => a.background.cuadro.estado() !== 'conectando', 'conecta'); assert(a.dice().indexOf(texto) >= 0, a.dice());
}));

prueba('sin el programa que dibuja: primero espera y luego lo dice', {}, async (a, falso) => {
    await a.pasa(2000); await falso.corta(); await hasta(() => a.background.cuadro.estado() === 'conectando', 'corte');
    assert(/Conectando con el cuadro/.test(a.dice())); await a.pasa(6000); assert(/instala o actualiza Cluster renderer/.test(a.dice()));
    await falso.vuelve(); await hasta(() => a.background.cuadro.estado() === 'sinElegir', 'vuelve sola');
});

prueba('la página enseña lo mismo que el cuadro', { vista: true }, async (a) => {
    a.marcha('G5', 'D'); a.kmh(80); await a.pasa(200, () => a.rpm(3000)); const d = a.dice();
    assert(/(^| )5( |$)/.test(d) && /3000 rpm/.test(d) && /80 km\/h/.test(d), d);
    await a.pasa(7000); assert(/— rpm/.test(a.dice()) && /— km\/h/.test(a.dice()), a.dice());
});

prueba('«Parar todas las apps» suelta el cuadro y al reanudar vuelve', { vista: true }, async (a, falso) => {
    a.panico.forEach((fn) => fn(true)); await a.pasa(1000); await hasta(() => falso.capas.size === 0, 'suelto'); assert(/Parada/.test(a.dice()));
    a.panico.forEach((fn) => fn(false)); await a.pasa(3000); await hasta(() => a.letra(), 'vuelve');
});

prueba('dos copias a la vez: solo dibuja la última, y si se cierra sigue la otra', {}, async (a) => {
    await a.pasa(3000); await hasta(() => a.background.cuadro.estado() === 'sinElegir', 'la primera');
    const b = await arranca({ dir: a.dir }); a.pantalla.visible = false;
    // en el coche son dos procesos; aquí, dos números, y el de verdad es el único vivo
    b.background.turno.pid = 999; b.background.turno.toma(); a.background.turno.vive = () => true;
    await a.pasa(1000); await b.pasa(3000); await hasta(() => b.background.cuadro.estado() === 'sinElegir', 'la segunda');
    assert.strictEqual(a.background.cuadro.estado(), 'conectando', 'la primera lo ha soltado');
    b.background.cuadro.para(); a.background.turno.vive = () => false; await a.pasa(3000); await hasta(() => a.background.cuadro.estado() === 'sinElegir', 'la primera otra vez');
    a.background.turno.vive = () => true; b.background.turno.toma(); await a.pasa(1000); a.pantalla.visible = true; await a.pasa(3000);
    await hasta(() => a.background.cuadro.estado() === 'sinElegir', 'la que se está mirando se lo queda');
});

prueba('al salir del modo seguro dibuja una sola vez', { seguro: true }, async (a, falso) => {
    await a.pasa(3000); await hasta(() => falso.mensajes.some((m) => m.op === 'hello'), 'conecta'); await a.pasa(2000);
    assert.strictEqual(falso.mensajes.filter((m) => m.op === 'hello').length, 1); assert(a.dice().length > 0);
});

prueba('si se pierde la velocidad con la carta puesta, se quita y no vuelve en el siguiente semáforo', { vista: true }, async (a) => {
    a.kmh(0); a.valores.carta = 'on'; await a.pasa(100); await hasta(() => a.carta(), 'carta');
    await a.pasa(6200); await hasta(() => !a.carta(), 'fuera'); a.kmh(0); await a.pasa(500, () => a.kmh(0));
    assert.deepStrictEqual([!!a.carta(), a.valores.carta], [false, 'off']);
});

prueba('sin pantalla también funciona, y un error suelto no la tumba', {}, async () => {
    const b = await arranca({ sinPantalla: true }); await b.pasa(2000);
    b.background.cuadro.paso = () => { throw new Error('uy'); }; b.lineas.length = 0; await b.pasa(1000);
    assert.strictEqual(b.lineas.filter((l) => /uy/.test(l)).length, 1, 'se apunta una vez');
});

prueba('apunta cada minuto si las revoluciones llegan seguidas', { vista: true }, async (a) => {
    await a.pasa(61000, () => a.rpm(2000)); const l = a.lineas.filter((x) => /^revoluciones:/.test(x));
    assert.strictEqual(l.length, 1); assert(/ 1\d\d\d mensajes en 60 s, el hueco mayor 50 ms/.test(l[0]), l[0]);
});

corre();
