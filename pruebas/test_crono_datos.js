'use strict';
// M Race Chrono: la lista de circuitos y lo que se guarda en el coche.
//   node pruebas/test_crono_datos.js [parte del nombre]

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { test, corre, cerca, app, mide } = require('./comun');
const { pista, tanda } = require('./simulador');

const G = app('geo'), { lista, cercanos, revisa } = app('circuitos'), { Almacen } = app('almacen'), usb = app('usb');
const { Trazados } = app('trazados');

/* ---------------- circuitos.js ---------------- */
const IDS = ['albacete', 'almeria', 'andalucia', 'ascari', 'barcelona', 'calafat', 'cartagena', 'castelloli', 'cheste', 'guadix', 'jarama',
    'jerez', 'kotarr', 'monteblanco', 'motorland', 'navarra'];

test('circuitos: estan los 16 y cada uno con su meta', () => {
    assert.deepStrictEqual(lista().map((c) => c.id).sort(), IDS);
    lista().forEach((c) => {
        assert(['pintada', 'recta'].indexOf(c.meta) >= 0 && c.rumbo >= 0 && c.rumbo < 360, c.id);
        assert(c.deLaLista === true && c.prueba === false && c.nombre && c.fuente, c.id);
    });
});

test('circuitos: Almeria y Andalucia salen las dos y Jarama solo', () => {
    const en = (id) => cercanos(lista(), lista().filter((c) => c.id === id)[0]).map((c) => c.id);
    assert.deepStrictEqual(en('almeria'), ['almeria', 'andalucia']);
    assert.deepStrictEqual(en('andalucia'), ['andalucia', 'almeria']);
    assert.deepStrictEqual(en('jarama'), ['jarama']);
    assert.deepStrictEqual(cercanos(lista(), { lat: 40.4168, lon: -3.7038 }), []);
});

test('circuitos: uno aprendido muy grande esta cerca aunque la meta quede a mas de 3 km', () => {
    const c = { id: 'nuevo-1', nombre: 'Circuito nuevo', lat: 50, lon: 7, rumbo: 0 }, a = (km, radio) => cercanos([Object.assign({}, c, radio === undefined ? {} : { radio })], { lat: 50 + km / 111.32, lon: 7 }).length;
    assert.deepStrictEqual([a(2.9), a(3.1), a(2.9, 600), a(3.1, 600)], [1, 0, 1, 0], 'los demás, 3 km');
    assert.deepStrictEqual([a(7.7, 7000), a(8.1, 7000)], [1, 0], 'hasta 1 km más allá de su punto más lejano');
    [-1, 1e9, '700', null].forEach((radio) => assert.deepStrictEqual(revisa([Object.assign({}, c, { radio })], () => 0), [], String(radio)));
});

test('circuitos: una entrada rota se salta y se dice cual', () => {
    const [bueno, otro] = lista(), avisos = [], cambia = (c, que) => Object.assign({}, c, que);
    const quedan = revisa([bueno, cambia(otro, { lat: '40' }), cambia(otro, { rumbo: 400 }), cambia(otro, { lon: NaN }), cambia(otro, { nombre: '' }), bueno, null, otro], (m) => avisos.push(m));
    assert.deepStrictEqual(quedan.map((c) => c.id), [bueno.id, otro.id]);
    assert.strictEqual(avisos.length, 6);
    assert(avisos.slice(0, 4).every((m) => m.indexOf(otro.id) >= 0), avisos.join('\n'));
    assert.deepStrictEqual(revisa('no es una lista', () => 0), []);
});

test('circuitos: cada meta esta en la pista y mira hacia donde se rueda', () => {
    lista().forEach((c) => pista(c.id).variantes.forEach((x, n) => {
        const plano = G.plano(c), p = pista(c.id), linea = x.r.map((q) => plano.xy(p.latLon(q))), i = linea.reduce((m, q, k) => (Math.hypot(q.x, q.y) < Math.hypot(linea[m].x, linea[m].y) ? k : m), 0);
        const donde = c.id + ' ' + n;
        assert(Math.hypot(linea[i].x, linea[i].y) < 6, donde + ' a ' + Math.hypot(linea[i].x, linea[i].y));
        const h = G.rumbo(linea[(i + linea.length - 2) % linea.length], linea[(i + 2) % linea.length]);
        assert(G.girar(h, plano.meta.rumbo) < 15 * Math.PI / 180, donde + ': el rumbo no es el de la marcha');
        // y se cruza deprisa: por debajo de 80 km/h se tomaría por boxes
        assert(x.v[i] * 3.6 > 85, donde + ' a ' + x.v[i] * 3.6 + ' km/h');
    }));
});

test('circuitos: con las metas de verdad tambien salen todas las vueltas', () => {
    lista().forEach((c) => {
        const p = pista(c.id), t = tanda(p, { semilla: 11, vueltas: 4 }), r = mide(c, t.fixes);
        assert(r.vueltas.length >= 3, c.id + ' ' + r.vueltas.length);
        r.vueltas.forEach((v) => assert(v.motivo === null && Math.abs(v.ms - t.verdad[1].ms) < 0.08 * v.ms, c.id + ' ' + v.ms));
    });
});

/* ---------------- almacen.js ---------------- */
const carpetas = [];
const carpeta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'crono-')); carpetas.push(d); return d; };
process.on('exit', () => carpetas.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
/** Un registro que apunta los avisos en vez de escribirlos. */
const registro = () => { const avisos = []; return { avisos, warn: (m) => avisos.push(m), info: () => undefined }; };
const abre = (dir, mas) => { const log = registro(), a = new Almacen(Object.assign({ dir, log }, mas)); a.avisos = log.avisos; return a; };

const NUEVO = { id: 'nuevo-1', nombre: 'Circuito nuevo · 3,2 km', lat: 41.5, lon: -3.5, rumbo: 90, deLaLista: false, prueba: false, creado: 1766660000000 };
const JARAMA = lista().filter((c) => c.id === 'jarama')[0];
const vuelta = (n, ms, que) => Object.assign({ n, desde: (n - 1) * 120000, ms, kmhMax: 201.5, motivo: null, trazado: 't1', porConfirmar: false, sectores: [40000, 30000, ms - 70000] }, que);
const sesion = (id, que) => Object.assign({ id, circuito: 'jarama', empezada: Date.UTC(2026, 11, 25, 9, 30) + Number(id.slice(-1)) * 3600000, dia: '2026-12-25', prueba: false, cerrada: true, vueltas: [vuelta(1, 115000), vuelta(2, 112800)] }, que);
const recorrido = (cuantos, d) => Array.from({ length: cuantos || 100 }, (_, i) => ({ t: i * 1000, lat: 40.6 + i * 0.0001 + (d || 0), lon: -3.58 - i * 0.00005, v: 40.25, odo: i * 40.2 }));
/** Dos vueltas de verdad y su trazado ya confirmado. */
function trazadoDe(c, record) {
    const t = new Trazados([]);
    mide(c, tanda(pista(c.id), { semilla: 3, vueltas: 2 }).fixes).vueltas.forEach((v, i) => t.juzga(v, i + 1));
    return t.confirmados().map((x) => Object.assign({}, x, { record }));
}

test('almacen: lo guardado vuelve igual', () => {
    const dir = carpeta(), a = abre(dir), [t] = trazadoDe(JARAMA, { ms: 112800, sesion: 's-1', n: 2 });
    a.guardaCircuito(NUEVO); a.guardaSesion(sesion('s-1')); a.guardaSesion(sesion('s-2')); a.guardaTrazados(JARAMA, [t]); a.guardaRecorrido('s-1', 2, recorrido());
    const b = abre(dir);
    assert.deepStrictEqual(b.circuitos(), [NUEVO]);
    assert.deepStrictEqual(b.sesiones(), [sesion('s-2'), sesion('s-1')], 'la mas nueva primero');
    const [u] = b.trazados(JARAMA);
    assert.deepStrictEqual([u.id, u.nombre, u.record], [t.id, t.nombre, t.record]);
    cerca(u.largo, t.largo, 1); assert.strictEqual(u.forma.length, t.forma.length);
    u.forma.forEach((p, i) => ['x', 'y', 't', 'v', 'odo'].forEach((k) => cerca(p[k], t.forma[i][k], k === 't' ? 1 : 0.06, k)));
    assert(G.coincide(u.forma, t.forma) && u.forma[1].s > 0);
    b.recorrido('s-1', 2).forEach((p, i) => { const q = recorrido()[i]; cerca(p.lat, q.lat, 1e-7); cerca(p.lon, q.lon, 1e-7); cerca(p.t, q.t, 1); cerca(p.v, q.v, 0.01); cerca(p.odo, q.odo, 0.06); });
    assert.strictEqual(b.recorrido('s-1', 1), null);
    assert.deepStrictEqual(b.trazados(NUEVO), []);
    assert.deepStrictEqual(a.avisos.concat(b.avisos), []);
});

test('almacen: guardar otra vez cambia, no repite', () => {
    const dir = carpeta(), a = abre(dir);
    a.guardaSesion(sesion('s-1', { cerrada: false, vueltas: [] })); a.guardaSesion(sesion('s-1'));
    a.guardaCircuito(NUEVO); a.guardaCircuito(Object.assign({}, NUEVO, { nombre: 'Otro' }));
    [a, abre(dir)].forEach((x) => { assert.deepStrictEqual(x.sesiones(), [sesion('s-1')]); assert.deepStrictEqual(x.circuitos().map((c) => c.nombre), ['Otro']); });
});

test('almacen: sin carpeta lo guarda todo en memoria', () => {
    const a = abre(null), escribe = fs.writeFileSync;
    fs.writeFileSync = () => { throw new Error('no debe escribir'); };
    try { a.guardaSesion(sesion('s-1')); a.guardaRecorrido('s-1', 1, recorrido()); a.guardaCircuito(NUEVO); a.guardaTrazados(JARAMA, trazadoDe(JARAMA, null)); } finally { fs.writeFileSync = escribe; }
    assert.strictEqual(a.sesiones().length, 1); assert.strictEqual(a.recorrido('s-1', 1).length, 100); assert.strictEqual(a.trazados(JARAMA).length, 1);
    assert.strictEqual(a.mando(), true); assert.deepStrictEqual(a.avisos, []);
});

test('almacen: si se corta a media escritura se lee la version anterior', () => {
    const dir = carpeta();
    abre(dir).guardaSesion(sesion('s-1'));
    fs.writeFileSync(path.join(dir, 'sesiones', 's-1.json.tmp'), '{"id":"s-1","vuel');
    const b = abre(dir);
    assert.deepStrictEqual(b.sesiones(), [sesion('s-1')]); assert.deepStrictEqual(b.avisos, []);
    assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'sesiones')), ['s-1.json']);
});

test('almacen: un archivo danado se aparta y el resto se lee', () => {
    const dir = carpeta(), a = abre(dir), pon = (nombre, texto) => fs.writeFileSync(path.join(dir, nombre), texto);
    ['s-1', 's-2', 's-3', 's-4', 's-5', 's-6'].forEach((id) => a.guardaSesion(sesion(id)));
    a.guardaCircuito(NUEVO); a.guardaTrazados(JARAMA, trazadoDe(JARAMA, null));
    pon('sesiones/s-1.json', '{"id":"s-1","vueltas":['); pon('sesiones/s-2.json', 'null'); pon('sesiones/s-3.json', '[]');
    pon('sesiones/s-4.json', JSON.stringify(sesion('s-4', { vueltas: undefined }))); pon('sesiones/s-5.json', JSON.stringify(sesion('s-5', { vueltas: [vuelta(1, 'x')] })));
    pon('circuitos.json', '{"no":"es una lista"}'); pon('trazados/jarama.json', '[{"id":"t1"}]');
    const b = abre(dir);
    assert.deepStrictEqual(b.sesiones().map((s) => s.id), ['s-6']);
    assert.deepStrictEqual([b.circuitos(), b.trazados(JARAMA)], [[], []]);
    assert.strictEqual(b.avisos.length, 7);
    assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'sesiones')).sort(), ['s-1.json.roto', 's-2.json.roto', 's-3.json.roto', 's-4.json.roto', 's-5.json.roto', 's-6.json']);
    assert.deepStrictEqual(abre(dir).avisos, [], 'la siguiente vez ya no molesta');
});

test('almacen: con el disco lleno sigue en memoria y avisa una vez', () => {
    const a = abre(carpeta()), escribe = fs.writeFileSync;
    fs.writeFileSync = () => { throw Object.assign(new Error('no queda sitio'), { code: 'ENOSPC' }); };
    try { a.guardaSesion(sesion('s-1')); a.guardaSesion(sesion('s-2')); a.guardaRecorrido('s-1', 1, recorrido()); a.guardaTrazados(JARAMA, trazadoDe(JARAMA, null)); } finally { fs.writeFileSync = escribe; }
    assert.deepStrictEqual(a.sesiones().map((s) => s.id), ['s-2', 's-1']);
    assert.strictEqual(a.trazados(JARAMA).length, 1);
    assert.strictEqual(a.avisos.length, 1); assert(/no queda sitio/.test(a.avisos[0]));
});

test('almacen: al llegar al limite borra los recorridos mas viejos, no los de un record', () => {
    const dir = carpeta(), a = abre(dir, { maxBytes: 60000 });
    a.guardaTrazados(JARAMA, trazadoDe(JARAMA, { ms: 112800, sesion: 's-1', n: 2 }));
    ['s-1', 's-2', 's-3'].forEach((id) => { a.guardaSesion(sesion(id)); for (let n = 1; n <= 10; n++) a.guardaRecorrido(id, n, recorrido()); });
    const quedan = fs.readdirSync(path.join(dir, 'recorridos')), total = ['.', 'recorridos', 'sesiones', 'trazados'].reduce((t, d) => t + fs.readdirSync(path.join(dir, d)).reduce((m, f) => { const s = fs.statSync(path.join(dir, d, f)); return m + (s.isFile() ? s.size : 0); }, 0), 0);
    assert(total <= 60000, String(total));
    assert(quedan.indexOf('s-1-2.json') >= 0, 'el del record'); assert(quedan.indexOf('s-1-1.json') < 0 && quedan.indexOf('s-1-3.json') < 0);
    assert(quedan.indexOf('s-3-10.json') >= 0 && a.recorrido('s-3', 10), 'el ultimo');
    assert.strictEqual(a.sesiones().length, 3);
    assert.strictEqual(abre(dir, { maxBytes: 60000 }).recorrido('s-1', 2).length, 100);
});

test('almacen: al borrar la sesion del record pasa a la siguiente mejor vuelta buena', () => {
    const dir = carpeta(), a = abre(dir);
    a.guardaTrazados(JARAMA, trazadoDe(JARAMA, { ms: 112800, sesion: 's-1', n: 2 }));
    a.guardaSesion(sesion('s-1')); a.guardaRecorrido('s-1', 2, recorrido());
    a.guardaSesion(sesion('s-2', { vueltas: [vuelta(1, 111000, { motivo: 'boxes' }), vuelta(2, 113500), vuelta(3, 111500, { porConfirmar: true }), vuelta(4, 113400, { trazado: 't2' })] }));
    a.guardaSesion(sesion('s-3', { prueba: true, vueltas: [vuelta(1, 100000)] }));
    a.guardaSesion(sesion('s-4', { circuito: 'jerez', vueltas: [vuelta(1, 101000)] }));
    assert.deepStrictEqual(a.borraSesion('s-1'), { olvidado: null });
    assert.deepStrictEqual(a.trazados(JARAMA).map((t) => t.record), [{ ms: 113500, sesion: 's-2', n: 2 }]);
    assert.strictEqual(a.recorrido('s-1', 2), null);
    a.borraSesion('s-2');
    [a, abre(dir)].forEach((x) => { assert.deepStrictEqual(x.trazados(JARAMA), []); assert.deepStrictEqual(x.sesiones().map((s) => s.id), ['s-4', 's-3']); });
    assert.deepStrictEqual(a.borraSesion('s-9'), { olvidado: null });
});

test('almacen: al borrar la ultima sesion de un circuito aprendido se olvida', () => {
    const dir = carpeta(), a = abre(dir);
    a.guardaCircuito(NUEVO); a.guardaTrazados(NUEVO, trazadoDe(JARAMA, { ms: 112800, sesion: 's-1', n: 2 }));
    a.guardaSesion(sesion('s-1', { circuito: NUEVO.id })); a.guardaSesion(sesion('s-2', { circuito: NUEVO.id })); a.guardaSesion(sesion('s-3'));
    assert.deepStrictEqual(a.borraSesion('s-1'), { olvidado: null });
    assert.deepStrictEqual(a.borraSesion('s-2'), { olvidado: NUEVO.nombre });
    [a, abre(dir)].forEach((x) => assert.deepStrictEqual([x.circuitos(), x.trazados(NUEVO)], [[], []]));
    assert.deepStrictEqual(a.borraSesion('s-3'), { olvidado: null });
});

test('almacen: manda el ultimo en arrancar, y si se muere lo recupera el otro', () => new Promise((listo, mal) => {
    const dir = carpeta(), a = abre(dir), otro = spawn(process.execPath, ['-e', 'setTimeout(() => 0, 20000)']);
    a.guardaSesion(sesion('s-1'));
    const b = abre(dir, { pid: otro.pid });
    otro.on('exit', () => { try {
        assert.strictEqual(a.mando(), true, 'lo recupera');
        assert.deepStrictEqual(a.sesiones().map((s) => s.id), ['s-2', 's-1'], 'y se pone al dia');
        listo();
    } catch (e) { mal(e); } });
    try {
        assert.deepStrictEqual([a.mando(), b.mando()], [false, true]);
        b.guardaSesion(sesion('s-2')); a.guardaSesion(sesion('s-3'));
        a.borraSesion('s-1');
        assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'sesiones')), ['s-1.json', 's-2.json'], 'sin el mando no se toca el disco');
    } catch (e) { mal(e); }
    otro.kill();
}));

test('almacen: un identificador raro no sale de la carpeta', () => {
    const dir = carpeta(), a = abre(path.join(dir, 'dentro'));
    ['../fuera', 'a/b', '', 'A', '..'].forEach((id) => {
        assert.throws(() => a.guardaSesion(sesion('s-1', { id })), /identificador/, id);
        assert.throws(() => a.guardaRecorrido(id, 1, []), /identificador/); assert.throws(() => a.recorrido(id, 1), /identificador/);
        assert.throws(() => a.guardaTrazados({ id }, []), /identificador/);
    });
    assert.throws(() => a.recorrido('s-1', '1/../2'), /identificador/);
    assert.deepStrictEqual(fs.readdirSync(dir), ['dentro']);
});

/* ---------------- usb.js ---------------- */
test('usb: solo una memoria montada con escritura', () => {
    const m = (d, o) => '/dev/sda1 ' + d + ' vfat ' + o + ' 0 0';
    assert.strictEqual(usb.memoria([m('/', 'rw'), m('/media/usb0', 'rw,relatime')].join('\n')), '/media/usb0');
    assert.strictEqual(usb.memoria(m('/media/usb', 'rw')), '/media/usb');
    [m('/media/usb0', 'ro,relatime'), m('/media/usbx', 'rw'), m('/media/usb0/otra', 'rw'), m('/mnt/usb0', 'rw'), ''].forEach((t) => assert.strictEqual(usb.memoria(t), null, t));
});

test('usb: copia la sesion en CSV, con la hora de cada posicion', () => {
    const a = abre(null), salida = carpeta(), s = sesion('s-1');
    a.guardaSesion(s); a.guardaRecorrido('s-1', 1, recorrido(3)); a.guardaRecorrido('s-1', 2, recorrido(2));
    return usb.copia(a, s, salida).then((r) => {
        assert.deepStrictEqual(r, { archivo: 'm-race-chrono-jarama-s-1.csv' });
        const l = fs.readFileSync(path.join(salida, r.archivo), 'utf8').split('\n');
        assert.strictEqual(l[0], 'hora,latitud,longitud,velocidad_kmh,vuelta');
        assert.deepStrictEqual(l.slice(1), ['2026-12-25T10:30:00.000Z,40.6000000,-3.5800000,144.9,1', '2026-12-25T10:30:01.000Z,40.6001000,-3.5800500,144.9,1', '2026-12-25T10:30:02.000Z,40.6002000,-3.5801000,144.9,1',
            '2026-12-25T10:32:00.000Z,40.6000000,-3.5800000,144.9,2', '2026-12-25T10:32:01.000Z,40.6001000,-3.5800500,144.9,2', '']);
        assert.deepStrictEqual(fs.readdirSync(salida), [r.archivo]);
    });
});

test('usb: si falta un recorrido copia los demas, y si no queda ninguno lo dice', () => {
    const a = abre(null), salida = carpeta(), s = sesion('s-1');
    a.guardaSesion(s);
    return usb.copia(a, s, salida).then((r) => {
        assert(/recorrido/.test(r.error)); assert.deepStrictEqual(fs.readdirSync(salida), []);
        a.guardaRecorrido('s-1', 2, recorrido(2));
        return usb.copia(a, s, salida);
    }).then((r) => assert.strictEqual(fs.readFileSync(path.join(salida, r.archivo), 'utf8').split('\n').length, 4));
});

test('usb: si la memoria se quita no deja nada a medias', () => {
    const a = abre(null), s = sesion('s-1'), dir = carpeta();
    a.guardaSesion(s); a.guardaRecorrido('s-1', 1, recorrido(3));
    return usb.copia(a, s, path.join(dir, 'no-esta')).then((r) => {
        assert(r.error && !r.archivo);
        // se llena a media copia
        const escribe = fs.writeFile;
        fs.writeFile = (...x) => x[x.length - 1](Object.assign(new Error('no queda sitio'), { code: 'ENOSPC' }));
        return usb.copia(a, s, dir).then((q) => { fs.writeFile = escribe; assert(q.error); assert.deepStrictEqual(fs.readdirSync(dir), []); }, (e) => { fs.writeFile = escribe; throw e; });
    });
});

corre();
