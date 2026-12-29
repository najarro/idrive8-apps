'use strict';
// Sonda GPS, pestaña USB: si el coche dejaría usar un adaptador. Sin coche ni SDK:
//   node pruebas/test_sonda_usb.js [parte del nombre]

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { test, corre, RAIZ } = require('./comun');

const KIT = path.join(RAIZ, 'kit', 'runtime'), APP = path.join(RAIZ, 'apps', 'sonda_gps');
const { Usb } = require(path.join(APP, 'usb')), { discoInventado, ARCHIVOS } = require(path.join(APP, 'demo'));
const lee = (...p) => JSON.parse(fs.readFileSync(path.join(RAIZ, ...p), 'utf8'));

const SYS = '/sys/bus/usb/devices/';
/** Los archivos de la demostración, con cambios; null quita uno. */
const con = (cambios) => { const a = Object.assign({}, ARCHIVOS, cambios); return Object.keys(a).filter((k) => a[k] !== null).reduce((r, k) => Object.assign(r, { [k]: a[k] }), {}); };
const sin = (trozo) => con(Object.keys(ARCHIVOS).filter((k) => k.indexOf(trozo) >= 0).reduce((r, k) => Object.assign(r, { [k]: null }), {}));
const mira = (archivos) => { const u = new Usb({ fs: discoInventado(archivos) }); u.mira(); return u; };
const nodo = (modo, gid) => con({ '/dev/bus/usb/001/004': { modo, gid } });

test('usb: con el grupo, la memoria y el permiso, se puede seguir', () => {
    const e = mira(ARCHIVOS).estado();
    assert.deepStrictEqual([e.situacion, e.grupo, e.permiso.tipo, e.permiso.texto, e.nuevos, e.puertos], ['bien', 904, 'grupo', 'crw-rw-r-- mgu_usb', true, ['1-2']]);
    assert.deepStrictEqual(e.aparatos.map((a) => [a.puerto, a.id, a.clase, a.velocidad]), [['1-2', '0781:5567', 'memoria', '480'], ['1-4', '05ac:12a8', 'telefono', '480']]);
    assert.strictEqual(e.memoria.puerto, '1-2');
});

test('usb: sin memoria puesta, la pide; al cambiarla de puerto, recuerda los dos', () => {
    const vacio = sin('1-2'), otro = Object.assign({}, vacio);
    Object.keys(ARCHIVOS).filter((k) => k.indexOf(SYS + '1-2') === 0).forEach((k) => { otro[k.replace('1-2', '1-3')] = ARCHIVOS[k]; });
    const u = new Usb({ fs: discoInventado(vacio) }); u.mira();
    assert.deepStrictEqual([u.estado().situacion, u.estado().memoria, u.estado().puertos], ['falta', null, []]);
    u.fs = discoInventado(ARCHIVOS); u.mira(); u.fs = discoInventado(otro); u.mira(); u.mira();
    assert.deepStrictEqual([u.estado().situacion, u.estado().puertos], ['bien', ['1-2', '1-3']]);
    u.fs = discoInventado(vacio); u.mira(); assert.deepStrictEqual([u.estado().situacion, u.estado().memoria], ['bien', null], 'ya quitada, lo visto sigue valiendo');
    u.aCero(); u.mira(); assert.deepStrictEqual(u.estado().puertos, []);
});

test('usb: sin el grupo, o si el aparato es solo del administrador, lo dice', () => {
    const sinGrupo = con({ '/etc/group': 'root:x:0:\ntm_oap_app:x:800:\n', '/dev/bus/usb/001/004': { modo: 0o20664, gid: 0 } });
    assert.deepStrictEqual([mira(sinGrupo).estado().situacion, mira(sinGrupo).estado().grupo], ['singrupo', null]);
    assert.strictEqual(mira(nodo(0o20664, 0)).estado().situacion, 'admin');
    assert.deepStrictEqual([mira(nodo(0o20660, 800)).estado().situacion, mira(nodo(0o20660, 800)).estado().permiso.grupo], ['otro', 'tm_oap_app']);
    assert.strictEqual(mira(nodo(0o20644, 904)).estado().situacion, 'admin', 'el grupo solo puede leer');
    assert.strictEqual(mira(nodo(0o20666, 0)).estado().situacion, 'bien', 'abierto a todos');
    assert.strictEqual(mira(con({ '/dev/bus/usb/001/004': null })).estado().situacion, 'sinver', 'la app puede no ver /dev: eso no dice nada del coche');
});

test('usb: si el coche rechaza aparatos nuevos, no se da por bueno', () => {
    const e = mira(con({ [SYS + 'usb1/authorized_default']: '0' })).estado();
    assert.deepStrictEqual([e.situacion, e.nuevos], ['bloquea', false]);
    assert.strictEqual(mira(con({ [SYS + 'usb1/authorized_default']: '2' })).estado().situacion, 'bloquea', 'solo los de dentro del coche');
    assert.strictEqual(mira(con({ [SYS + 'usb1/authorized_default']: null })).estado().nuevos, null);
    assert.strictEqual(mira(con({ [SYS + 'usb2/authorized_default']: '0' })).estado().situacion, 'bien', 'cuenta el puerto de la memoria, no los demás');
});

test('usb: lo que no se deja leer se apunta, y no para la app', () => {
    const e = mira(con({ '/etc/group': new Error('EACCES') })); assert.strictEqual(e.estado().situacion, 'nolee'); assert(/\/etc\/group EACCES/.test(e.informe().join('\n')));
    const nada = mira({}); assert.strictEqual(nada.estado().situacion, 'nolee'); assert(/devices ENOENT/.test(nada.informe().join('\n'))); assert(!/null|undefined|no existe/.test(nada.informe().join('\n')));
    assert.deepStrictEqual([nada.estado().hayGrupos, mira(ARCHIVOS).estado().hayGrupos], [false, true], 'sin la lista de grupos no se sabe si existe');
    const raro = mira(con({ [SYS + '1-2/busnum']: 'x', [SYS + '1-2/speed']: null })); assert.strictEqual(raro.estado().situacion, 'sinver');
});

test('usb: el informe cabe en un codigo y no lleva numeros de serie', () => {
    const l = mira(con({ [SYS + '1-2/serial']: 'SERIE123', [SYS + '1-2/product']: 'De Ana' })).informe();
    const todo = l.join('\n'); assert(todo.length < 900, String(todo.length)); assert(!/SERIE123|Ana/.test(todo));
    ['bien', 'mgu_usb: 904', '1-2 0781:5567 memoria 480', 'crw-rw-r-- mgu_usb', '4.14.0-prueba', 'usb-storage'].forEach((x) => assert(todo.indexOf(x) >= 0, x + ' en ' + todo));
});

test('usb: solo lee, y solo lo suyo', () => {
    const pedido = [], de = discoInventado(ARCHIVOS), espia = {};
    ['readFileSync', 'readdirSync', 'statSync'].forEach((k) => { espia[k] = (ruta, o) => { pedido.push(ruta); return de[k](ruta, o); }; });
    const u = new Usb({ fs: espia }); u.mira(); u.informe();
    assert(pedido.length > 10 && pedido.every((r) => /^\/(etc\/group|proc\/sys\/kernel\/osrelease|sys\/bus\/usb\/(devices|drivers)|dev\/bus\/usb)/.test(r)), pedido.join());
    assert(!pedido.some((r) => /serial|product$|manufacturer/.test(r)));
});

/* ---------------- la pestaña ---------------- */
require.cache[path.join(KIT, 'locale.json')] = { id: 'locale', loaded: true, exports: { language: 'es', strings: Object.assign(lee('kit', 'runtime', 'locales', 'es.json'), lee('textos', 'es.json')), credit: lee('kit', 'localization', 'credit.es.json').corner } };
const { Recorder } = require(path.join(KIT, 'record')), { theme } = require(path.join(KIT, 'themes'));
const { pintaUsb, TITULAR } = require(path.join(APP, 'pantalla_usb'));

test('usb: con muchos aparatos dentro del coche, la línea no se hace pequeña', () => {
    const muchos = Array.from({ length: 12 }, (x, i) => ({ puerto: '1-1.' + i, clase: 'propia' })), dichos = [];
    const cv = new Recorder(1600, 520, { textScale: 1 }), text = cv.text; cv.chrome = null;
    cv.text = (s, x, y, tam, c, o) => { dichos.push([String(s), tam]); return text.call(cv, s, x, y, tam, c, o); };
    pintaUsb(cv, theme('m_tricolour'), Object.assign({}, mira(ARCHIVOS).estado(), { aparatos: muchos }), { aCero() {}, qr() {} });
    const linea = dichos.find((d) => /^También se ve/.test(d[0])); assert(/ y 8 más$/.test(linea[0]), linea[0]); assert.strictEqual(linea[1], 23);
});

test('usb: la pestaña cabe en todas las situaciones', () => {
    const casos = { bien: ARCHIVOS, falta: sin('1-2'), admin: nodo(0o20664, 0), otro: nodo(0o20660, 800), nolee: {}, sinver: con({ '/dev/bus/usb/001/004': null }), bloquea: con({ [SYS + 'usb1/authorized_default']: '0' }),
        singrupo: con({ '/etc/group': 'root:x:0:\n', '/dev/bus/usb/001/004': { modo: 0o20664, gid: 0 } }) };
    assert.deepStrictEqual(Object.keys(TITULAR).sort(), Object.keys(casos).sort());
    [true, false].forEach((propia) => Object.keys(casos).forEach((caso) => {
        const cv = new Recorder(1600, 520, { textScale: propia ? 1.419 : 1 }), text = cv.text, cajas = [];
        cv.place = propia ? { full: true, w: 2880, h: 764, scale: 1.419, ox: 305, oy: 26 } : null; cv.own = propia; cv.chrome = propia ? { tabs: null } : null;
        cv.text = (s, x, y, tam, c, o) => { const w = text.call(cv, s, x, y, tam, c, o); cajas.push({ s: String(s), x: o && o.align === 'right' ? x - w : o && o.align === 'center' ? x - w / 2 : x, y: y - tam * 0.7, w, h: tam * 0.7 }); return w; };
        const e = mira(casos[caso]).estado(); assert.strictEqual(e.situacion, caso);
        pintaUsb(cv, theme('m_tricolour'), Object.assign({ demo: true }, e), { aCero() {}, qr() {} });
        assert(cajas.some((a) => a.s === TITULAR[caso]), caso); assert.strictEqual(cajas.some((a) => a.s === 'no existe'), caso === 'singrupo', caso);
        cajas.filter((a) => a.y > 45).forEach((a, i, todas) => {
            assert(a.x >= 39 && a.x + a.w <= 1561 && a.y + a.h <= 516, caso + ': se sale «' + a.s + '»');
            todas.slice(i + 1).forEach((b) => assert(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, caso + ': «' + a.s + '» pisa «' + b.s + '»'));
        });
        assert.strictEqual(cv.targets.length, propia ? 2 : 0);
    }));
});

corre();
