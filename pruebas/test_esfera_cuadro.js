'use strict';
// Esfera M2: lo que se manda al cuadro (cuadro.js), quién dibuja (turno.js) y la entrada del menú (tools/esfera-m2-cuadro).
// Con el cliente de verdad contra un cuadro de mentira (cuadro_falso.js).
//   node pruebas/test_esfera_cuadro.js [parte del nombre]

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, corre, cerca, RAIZ } = require('./comun');
const { sirve, hasta } = require('./cuadro_falso');

const app = (modulo) => require(path.join(RAIZ, 'apps', 'esfera_m2', modulo));
const { Cuadro, ENTRADAS } = app('cuadro'), { Turno } = app('turno'), { ClusterRender } = app('cluster_render_client');
const { angulo } = app('reglas'), M = app('medidas');
const [NEGRA, LIMPIA] = ENTRADAS, DESTINOS = { map: '874x749', widget: '2240x896', [NEGRA]: '2240x896', [LIMPIA]: '2240x896' };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** La app conectada a un cuadro de mentira. El reloj lo mueve la prueba. */
async function monta(o) {
    o = o || {};
    const falso = await sirve({ destinos: o.destinos || DESTINOS, textos: o.textos }), reloj = { ms: 1000 }, lineas = [];
    const actual = { angulo: null, marcha: '', carta: false };
    const anota = (x) => lineas.push(String(x));
    const c = new Cuadro({ cliente: new ClusterRender('esfera_m2', falso.ruta), reloj: () => reloj.ms, escena: () => Object.assign({}, actual), log: { info: anota, warn: anota } });
    c.empieza();
    await hasta(() => falso.mensajes.some((m) => m.op === 'hello'), 'saludo');
    return {
        falso, c, reloj, lineas, actual,
        capa: (d, kind, z) => Array.from(falso.capas.values()).filter((x) => x.target === d && x.kind === kind && (z === undefined || x.z === z))[0],
        pon: (angulo1, marcha, carta) => { reloj.ms += 50; Object.assign(actual, { angulo: angulo1, marcha: marcha === undefined ? '3' : marcha, carta: !!carta }); c.paso(); },
        listo: () => hasta(() => Array.from(falso.capas.values()).filter((x) => x.kind === 'image' && x.pixeles).length === 4 && Array.from(falso.capas.values()).filter((x) => x.kind === 'text').length === 2, 'capas'),
        enseña: async (d) => { falso.enseña(d); await hasta(() => c.visible, 'a la vista'); },
        esconde: async (d) => { falso.esconde(d); await hasta(() => !c.visible, 'escondida'); },
        cierra: async () => { c.para(); await falso.corta(); },
    };
}
const prueba = (nombre, o, fn) => test(nombre, async () => { const m = await monta(o); try { await fn(m); assert.deepStrictEqual(m.falso.rechazos, []); } finally { await m.cierra(); } });

/* ---------------- cuadro.js ---------------- */
prueba('al conectar deja en cada entrada la cara, la aguja escondida y la marcha vacía', {}, async (m) => {
    await m.listo();
    ENTRADAS.forEach((d) => {
        const cara = m.capa(d, 'image', 0), aguja = m.capa(d, 'image', 1), marcha = m.capa(d, 'text');
        assert.deepStrictEqual([cara.x, cara.y, cara.w, cara.h, cara.remember, cara.visible], [M.DIBUJO.x, M.DIBUJO.y, M.DIBUJO.w, M.DIBUJO.h, 1, 1]);
        assert.strictEqual(aguja.visible, 0); assert.strictEqual(marcha.text, '');
        assert.deepStrictEqual([aguja.x + aguja.px, aguja.y + aguja.py], [M.CENTRO.x, M.CENTRO.y], 'gira sobre el centro de la esfera');
        assert.deepStrictEqual([marcha.x + marcha.w / 2, marcha.y + marcha.h / 2], [M.CENTRO.x, M.CENTRO.y]);
    });
    assert(!Array.from(m.falso.capas.values()).some((c) => c.target && ENTRADAS.indexOf(c.target) < 0), 'nada fuera de sus entradas');
    assert.strictEqual(m.c.estado(), 'sinElegir');
});

prueba('escondida no manda nada; a la vista, solo ángulos y letras', {}, async (m) => {
    await m.listo(); const antes = m.falso.mensajes.length;
    for (let i = 0; i < 20; i++) m.pon(i, String(i % 8 + 1));
    await espera(60); assert.strictEqual(m.falso.mensajes.length, antes);
    await m.enseña(NEGRA); assert.strictEqual(m.c.estado(), 'visible');
    const n = m.falso.mensajes.length;
    for (let i = 0; i < 100; i++) m.pon(-135 + i * 2.7, String(i % 8 + 1));
    await hasta(() => Math.abs(m.falso.giro(m.capa(NEGRA, 'image', 1)) - 132.3) < 0.1, 'última posición');
    const nuevos = m.falso.mensajes.slice(n), bytes = nuevos.reduce((s, x) => s + x.bytes, 0);
    assert(bytes < 40000, bytes + ' bytes'); assert(nuevos.every((x) => ['set', 'animate', 'text'].indexOf(x.op) >= 0), nuevos.map((x) => x.op).join(' '));
    assert.strictEqual(m.capa(LIMPIA, 'image', 1).visible, 0, 'la otra entrada, quieta');
});

prueba('la misma escena no se repite, y dos cambios casi seguidos mandan uno', {}, async (m) => {
    await m.listo(); await m.enseña(NEGRA); m.pon(0); m.pon(10); await espera(30);
    const cambios = () => m.falso.mensajes.filter((x) => x.property !== 'scale').length, n = cambios();
    m.pon(10); m.pon(10.05); await espera(30); assert.strictEqual(cambios(), n);
    m.pon(20); m.reloj.ms += 10; m.actual.angulo = 30; m.c.paso(); await espera(30);
    assert.strictEqual(cambios(), n + 1);
    m.pon(30); await hasta(() => m.falso.giro(m.capa(NEGRA, 'image', 1)) === 30, 'el que faltaba');
});

prueba('la aguja sigue desde donde iba y llega en menos de 0,1 s', {}, async (m) => {
    await m.listo(); await m.enseña(NEGRA); m.pon(0); m.pon(80); m.pon(100);
    const giros = () => m.falso.mensajes.filter((x) => x.property === 'rotate'); await hasta(() => giros().length === 2, 'dos giros');
    const [a, b] = giros().map((x) => x.keys.split(' ').map((k) => k.split(':').map(Number)));
    assert.deepStrictEqual(a[0], [0, 0]); assert.strictEqual(a[1][1], 80); assert(a[1][0] <= 100);
    cerca(b[0][1], 80 * 50 / a[1][0], 0.1, 'a los 50 ms'); assert.strictEqual(b[1][1], 100);
});

prueba('sin revoluciones la aguja desaparece, y reaparece en su sitio sin barrer', {}, async (m) => {
    await m.listo(); await m.enseña(NEGRA); m.pon(0); m.pon(50); m.pon(null, '—');
    const aguja = () => m.capa(NEGRA, 'image', 1);
    await hasta(() => aguja().visible === 0 && m.capa(NEGRA, 'text').text === '—', 'sin aguja');
    m.pon(-100); await hasta(() => aguja().visible === 1, 'vuelve');
    assert.strictEqual(m.falso.giro(aguja(), 0), -100);
});

prueba('al esconderse se borran la aguja y la marcha, y al volver salen con lo nuevo', {}, async (m) => {
    await m.listo(); await m.enseña(NEGRA); m.pon(0, '3'); m.pon(50, '4'); await m.esconde(NEGRA);
    await hasta(() => m.capa(NEGRA, 'image', 1).visible === 0 && m.capa(NEGRA, 'text').text === '', 'borradas');
    assert.strictEqual(m.capa(NEGRA, 'image', 0).visible, 1, 'la cara sigue ofrecida: es lo que pide el sitio al cuadro');
    m.pon(-20, '2'); await espera(30); assert.strictEqual(m.capa(NEGRA, 'text').text, '');
    Object.assign(m.actual, { angulo: -80, marcha: '1' });
    await m.enseña(NEGRA);
    await hasta(() => m.capa(NEGRA, 'text').text === '1' && m.capa(NEGRA, 'image', 1).visible === 1, 'lo de ahora mismo, sin esperar a otro paso()');
    assert.strictEqual(m.falso.giro(m.capa(NEGRA, 'image', 1), 0), -80);
});

prueba('al volver de un aviso, lo primero que asoma es la cara sola: ni la aguja, ni la marcha, ni la carta de antes', {}, async (m) => {
    const caras = () => m.falso.primerCuadro(NEGRA).map((c) => c.z + c.class);
    await m.listo(); await m.enseña(NEGRA); m.pon(0, '3', true); m.pon(50, '3', true);
    await hasta(() => m.falso.deDestino(NEGRA).length === 4 && m.falso.deDestino(NEGRA)[3].pixeles, 'todo puesto');
    await m.esconde(NEGRA); await espera(30);
    assert.strictEqual(caras().length, 4, 'la pantalla se queda con lo último: la app ya no puede cambiarlo');
    m.falso.adelanta(1600); assert.deepStrictEqual(caras(), ['0content'], 'pero caduca sola');
});

prueba('a la vista no caduca nada, y renovarlo cuesta poco', {}, async (m) => {
    await m.listo(); await m.enseña(NEGRA); m.pon(0, '3', true); await espera(20); const n = m.falso.mensajes.length;
    // 10 s sin que cambie ningún dato: el reloj del cuadro y el de la app, a la par
    for (let i = 0; i < 200; i++) { m.falso.adelanta(50); m.pon(0, '3', true); if (i % 5 === 0) { await espera(1); assert.strictEqual(m.falso.deDestino(NEGRA).filter((c) => m.falso.seVe(c)).length, 4, 'a los ' + i * 50 + ' ms'); } }
    const bytes = m.falso.mensajes.slice(n).filter((x) => x.op !== 'pixeles').reduce((s, x) => s + x.bytes, 0); assert(bytes < 10000, bytes + ' bytes en 10 s');
});

prueba('si la app se queda colgada con la esfera a la vista, los datos se borran solos', {}, async (m) => {
    await m.listo(); await m.enseña(NEGRA); m.pon(0, '3'); m.pon(50, '4'); await hasta(() => m.capa(NEGRA, 'text').text === '4', 'puesta');
    m.falso.adelanta(1600); assert.deepStrictEqual(m.falso.deDestino(NEGRA).filter((c) => m.falso.seVe(c)).map((c) => c.z), [0]);
});

prueba('un error al atender al cuadro no tumba la app: se apunta y se sigue', {}, async (m) => {
    await m.listo(); const escena = m.c.escena; m.c.escena = () => { throw new Error('uy'); };
    await m.enseña(NEGRA); assert(m.lineas.some((l) => /uy/.test(l))); m.c.escena = escena;
    m.pon(0, '3'); await hasta(() => m.capa(NEGRA, 'text').text === '3', 'sigue');
});

prueba('la carta de ajuste: encima de todo, solo donde se ve, y se quita', {}, async (m) => {
    const carta = (d) => Array.from(m.falso.capas.values()).filter((c) => c.target === d && c.class === 'overlay')[0];
    await m.listo(); m.pon(0, 'P', true); await espera(30); assert(!carta(NEGRA) && !carta(LIMPIA));
    await m.enseña(NEGRA); await hasta(() => carta(NEGRA) && carta(NEGRA).pixeles, 'carta');
    assert.deepStrictEqual([carta(NEGRA).x || 0, carta(NEGRA).y || 0, carta(NEGRA).w, carta(NEGRA).h], [0, 0, 2240, 896]); assert(!carta(LIMPIA));
    assert(m.falso.memoria() < 10e6, 'cabe en los 16 MB que se reparten todas las apps: ' + m.falso.memoria());
    m.pon(0, 'P', false); await hasta(() => !carta(NEGRA), 'sin carta');
    m.pon(0, 'P', true); await hasta(() => carta(NEGRA), 'otra vez'); await m.esconde(NEGRA); await hasta(() => !carta(NEGRA), 'escondida, fuera');
});

prueba('si el programa se cae, todo se rehace solo, sin la carta ni datos viejos', {}, async (m) => {
    await m.listo(); await m.enseña(NEGRA); m.pon(0, '3', true); m.pon(90, '6', true);
    await hasta(() => Array.from(m.falso.capas.values()).some((c) => c.class === 'overlay' && c.pixeles), 'carta');
    m.falso.vistos = {}; await m.falso.corta(); await hasta(() => m.c.estado() === 'conectando', 'se entera');
    m.reloj.ms += 6000; assert.strictEqual(m.c.estado(), 'sinPrograma');
    assert.strictEqual(m.c.visible, false); m.pon(10, '2', true);
    await m.falso.vuelve(); await m.listo();
    assert.strictEqual(m.capa(NEGRA, 'image', 1).visible, 0); assert.strictEqual(m.capa(NEGRA, 'text').text, '');
    assert(!Array.from(m.falso.capas.values()).some((c) => c.class === 'overlay')); assert.strictEqual(m.c.estado(), 'sinElegir');
    m.pon(10, '2', false); await m.enseña(NEGRA); await hasta(() => m.capa(NEGRA, 'text').text === '2', 'sigue');
    assert.strictEqual(m.falso.giro(m.capa(NEGRA, 'image', 1), 0), 10);
});

test('lo que falta: el programa, uno demasiado viejo o el reinicio', async () => {
    let ms = 0;
    const sola = new Cuadro({ cliente: new ClusterRender('esfera_m2', path.join(os.tmpdir(), 'no-hay-nadie')), reloj: () => ms, escena: () => ({ angulo: 0, marcha: '1', carta: true }), log: { info() {}, warn() {} } });
    assert.strictEqual(sola.estado(), 'conectando', 'aún no lo ha intentado'); sola.empieza(); sola.paso(); await espera(20);
    ms = 5000; assert.strictEqual(sola.estado(), 'conectando', 'se le da un margen antes de mandar a instalar nada');
    ms = 5001; assert.strictEqual(sola.estado(), 'sinPrograma'); sola.para(); assert.strictEqual(sola.estado(), 'conectando'); sola.para();
    const casos = [[{ textos: false }, 'sinPrograma'], [{ destinos: { map: '874x749' } }, 'sinEntrada']];
    for (const [o, sale] of casos) {
        const m = await monta(o);
        await espera(40); m.pon(0); assert.strictEqual(m.c.estado(), sale);
        assert.deepStrictEqual([m.falso.rechazos, m.falso.capas.size], [[], 0], 'no se le manda nada'); await m.cierra();
    }
});

prueba('para y vuelve a empezar: suelta el cuadro y lo recupera', {}, async (m) => {
    await m.listo(); await m.enseña(NEGRA); m.pon(5); m.c.para(); m.c.para();
    await hasta(() => m.falso.capas.size === 0, 'suelto'); assert.strictEqual(m.c.visible, false);
    m.c.empieza(); m.c.empieza(); await m.listo(); assert.strictEqual(m.falso.mensajes.filter((x) => x.op === 'hello').length, 2);
});

prueba('lo pintado: la aguja donde toca, la marcha en el centro y nada fuera del dibujo', {}, async (m) => {
    await m.listo(); await m.enseña(NEGRA); m.pon(angulo(4000), '3');
    await hasta(() => m.capa(NEGRA, 'text').text === '3' && m.capa(NEGRA, 'image', 1).visible, 'escena');
    const cv = m.falso.pinta(NEGRA), p = (x, y) => Array.from(cv.d.subarray((y * cv.w + x) * 4, (y * cv.w + x) * 4 + 4));
    const rojo = p(M.CENTRO.x - 1, M.CENTRO.y - 130); assert(rojo[0] > 150 && rojo[1] < 90, 'aguja a las 12: ' + rojo);
    let tinta = 0; for (let y = -70; y < 70; y++) for (let x = -60; x < 60; x++) if (p(M.CENTRO.x + x, M.CENTRO.y + y)[1] > 200) tinta++;
    assert(tinta > 2000, 'marcha: ' + tinta);
    for (let y = 0; y < cv.h; y += 3) for (let x = 0; x < cv.w; x += 3) if (x < M.DIBUJO.x || y < M.DIBUJO.y || x >= M.DIBUJO.x + M.DIBUJO.w || y >= M.DIBUJO.y + M.DIBUJO.h) assert.strictEqual(p(x, y)[3], 0, x + ',' + y);
});

/* ---------------- turno.js ---------------- */
test('turno: dibuja la última en arrancar; si se muere, la otra lo recupera', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'esfera-turno-')), vivos = { 11: true, 22: true }, log = { warn() {} };
    try {
        const una = new Turno({ dir, pid: 11, vive: (p) => !!vivos[p], log }), otra = new Turno({ dir, pid: 22, vive: (p) => !!vivos[p], log });
        una.toma(); assert.strictEqual(una.mio(), true);
        otra.toma(); assert.deepStrictEqual([una.mio(), otra.mio()], [false, true]);
        delete vivos[22]; assert.strictEqual(una.mio(), true); vivos[22] = true; assert.strictEqual(otra.mio(), false);
        fs.readdirSync(dir).forEach((f) => fs.writeFileSync(path.join(dir, f), 'roto{')); assert.strictEqual(una.mio(), true);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('turno: si no se puede escribir, dibuja igual y lo apunta una vez', () => {
    const lineas = [], t = new Turno({ dir: path.join(os.tmpdir(), 'no', 'existe', 'esto'), pid: 1, vive: () => true, log: { warn: (x) => lineas.push(x) } });
    t.toma(); assert.deepStrictEqual([t.mio(), t.mio()], [true, true]); assert.strictEqual(lineas.length, 1);
});

/* ---------------- la entrada del menú del cuadro ---------------- */
const lee = (...p) => fs.readFileSync(path.join(RAIZ, ...p), 'utf8');

test('el archivo del menú cumple las reglas del programa que lo lee (settings.cpp), que si no lo salta entero', () => {
    const lineas = lee('tools', 'esfera-m2-cuadro', 'cluster-render.d', 'esferam2.conf').split('\n').map((l) => l.trim()).filter((l) => l && l[0] !== '#');
    const sumas = lineas.filter((l) => l.indexOf('+=') > 0).map((l) => l.split('+=').map((x) => x.trim())), pone = {};
    lineas.filter((l) => l.indexOf('+=') < 0).forEach((l) => { const i = l.indexOf('='), k = l.slice(0, i).trim(); assert(i > 0 && !(k in pone), l); pone[k] = l.slice(i + 1).trim(); });
    assert.deepStrictEqual(Array.from(new Set(sumas.map((s) => s[0]))).sort(), ['id8_scene_ids_allowed', 'id8_targets']);
    const suma = (k) => sumas.filter((s) => s[0] === k).reduce((l, s) => l.concat(s[1].split(',')), []);
    assert.deepStrictEqual(suma('id8_targets'), ENTRADAS); ENTRADAS.forEach((d) => assert(/^[a-z0-9]+$/.test(d), d));
    const CAMPOS = ['category', 'content', 'scene_id', 'size', 'linger_ms', 'description', 'order', 'background_id', 'focus'];
    Object.keys(pone).forEach((k) => { const [, d, campo] = /^id8_([a-z0-9]+)_(.+)$/.exec(k); assert(ENTRADAS.indexOf(d) >= 0 && CAMPOS.indexOf(campo) >= 0, k); });
    const de = (campo) => ENTRADAS.map((d) => pone['id8_' + d + '_' + campo]), DE_FABRICA = [43204041, 43204012, 43204051, 43204001, 43204003];
    assert.deepStrictEqual(de('category'), ['43100301', '43100301']); assert.deepStrictEqual(de('size'), ['2240x896', '2240x896']); assert.deepStrictEqual(de('focus'), ['0', '0']);
    const contenidos = de('content').map(Number); assert.strictEqual(new Set(contenidos).size, 2);
    contenidos.forEach((n) => assert(n >= 43202001 && n <= 43205000 && !(n >= 43202020 && n <= 43202120) && DE_FABRICA.indexOf(n) < 0, n + ''));
    assert.strictEqual(new Set(de('scene_id')).size, 2); assert.deepStrictEqual(suma('id8_scene_ids_allowed'), de('scene_id')); de('scene_id').forEach((e) => assert(/^0x4d4755[0-9a-f]{6}$/.test(e), e));
    assert.deepStrictEqual(de('background_id'), ['43400005', undefined], 'la primera, con el centro de BMW en negro');
    assert.strictEqual(de('description')[0], 'Esfera M2'); de('description').forEach((t) => assert(/^[\x20-\x7e]+$/.test(t) && t.indexOf('#') < 0, t));
});

test('la herramienta solo lleva ese archivo, no reinicia nada y la Store la encuentra', () => {
    const c = JSON.parse(lee('tools', 'esfera-m2-cuadro', 'component.json')), repo = JSON.parse(lee('mgu-repo.json')), app1 = JSON.parse(lee('apps', 'esfera_m2', 'app.json'));
    assert.deepStrictEqual([c.id, c.kind, c.mguHmi, c.uninstallable, c.restart], ['esfera-m2-cuadro', 'tool', ['ID8'], true, []]);
    assert.deepStrictEqual(c.files, [{ path: 'cluster-render.d/esferam2.conf', from: 'cluster-render.d/esferam2.conf', mode: '0644' }]);
    ['units', 'enable', 'recmgr', 'activate', 'build'].forEach((k) => assert(!(k in c), k));
    assert.deepStrictEqual(repo.components, [{ id: c.id, kind: 'tool', path: 'tools/esfera-m2-cuadro', mguHmi: ['ID8'] }]); assert.strictEqual(repo.apps.path, 'apps/*');
    assert.strictEqual(app1.requires[c.id], c.version); assert.deepStrictEqual(c.requires, { 'cluster-render': app1.requires['cluster-render'] });
});

corre();
