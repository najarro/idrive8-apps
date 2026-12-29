'use strict';
// El Dragy Pro en el PC: sus mensajes, la conexión y lo que se mide.
//   node pruebas/test_dragy.js [parte del nombre]

const assert = require('assert');
const http = require('http');
const { test, corre, cerca } = require('./comun');
const { falso, trama, posicion } = require('./dragy/falso');
const { saludo, Tramas, pvt, Medida } = require('./dragy/dragy');
const { conecta } = require('./dragy/conexion');
const { sirve } = require('./dragy/abre');

const espera = (ms) => new Promise((si) => setTimeout(si, ms));
const hex = (texto) => Uint8Array.from(texto.trim().split(/\s+/), (x) => parseInt(x, 16));

/* ---------------- los mensajes ---------------- */
test('saludo: los dos primeros bytes, su XOR y su AND', () => {
    assert.deepStrictEqual(Array.from(saludo(hex('12 34 77'))), [0x12, 0x34, 0x26, 0x10]);
    assert.throws(() => saludo(hex('12')), /saludo/);
});

test('pvt: el ejemplo publicado del protocolo', () => {
    // de github.com/ezl0l/dragy-ble, PROTOCOL.md, apartado 5.2: inventado, no es un recorrido
    const f = hex('B5 62 01 07 5C 00 40 E2 01 00 EA 07 0C 12 08 00 00 00 00 00 00 00 00 00 00 00 03 00 00 0C 50 5E 1E 24 60 CA E0 21 00 00 00 00 90 D0 03 00 B0 04 '
        + '00 00 D0 07 00 00 00 00 00 00 00 00 00 00 00 00 00 00 82 6C 00 00 40 54 89 00 64 00 00 00 40 0D 03 00 55 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 CA 23');
    const t = new Tramas(), [m] = t.mete(f), p = pvt(m.datos);
    assert.deepStrictEqual([m.tipo, t.rotas, p.itow, p.fix, p.satelites, p.horaBuena], ['01 07', 0, 123456, 3, 12, false]);
    assert.deepStrictEqual([p.lat, p.lon, p.precision, new Date(p.utc).toISOString()], [56.838, 60.597, 1.2, '2026-12-18T08:00:00.000Z']);
    cerca(p.v * 3.6, 100.0008, 1e-6);
    assert.strictEqual(pvt(new Uint8Array(18)), null);
});

test('tramas: en trozos de cualquier tamaño, con basura por medio y con una rota', () => {
    const uno = trama(1, 7, posicion({ itow: 40, utc: 0, satelites: 9, lat: 40, lon: -3 })), dos = trama(1, 4, [0xB5, 0x62, 1]);
    const mala = uno.slice(); mala[30] ^= 1;
    const todo = [9, 0xB5, 7].concat(uno, mala, [0xB5], dos, uno);
    [1, 3, 20, 100, 244, todo.length].forEach((n) => {
        const t = new Tramas(), sale = [];
        for (let i = 0; i < todo.length; i += n) t.mete(Uint8Array.from(todo.slice(i, i + n))).forEach((m) => sale.push(m.tipo));
        assert.deepStrictEqual([sale, t.rotas], [['01 07', '01 04', '01 07'], 1], 'de ' + n + ' en ' + n);
    });
    const t = new Tramas(); t.mete(Uint8Array.from([0xB5, 0x62, 1, 7, 255, 255])); assert.strictEqual(t.mete(Uint8Array.from(uno)).length, 1, 'un largo imposible no la atasca');
});

/* ---------------- lo que se mide ---------------- */
const llena = (o) => {
    const m = new Medida(), q = Object.assign({ n: 250, cada: 40, satelites: 14, salta: 0 }, o);
    for (let i = 0; i < q.n; i++) {
        if (q.salta && i % q.salta === 1) continue;
        const f = Uint8Array.from(trama(1, 7, posicion({ itow: q.itow === undefined ? i * q.cada : (q.itow + i * q.cada) % 604800000, utc: 1e12 + i * q.cada, satelites: q.satelites, lat: 40 + (i % 2) * 1e-6, lon: -3 })));
        for (let k = 0; k < 100; k += 20) m.llega(f.slice(k, k + 20), 5000 + i * q.cada + (i % 10 === 0 ? 30 : 0));
    }
    return m;
};

test('medida: ritmo, trozos, retraso y temblor, sin decir donde esta', () => {
    const m = llena(), r = m.resumen();
    assert.deepStrictEqual([r.posiciones, r.hz, r.perdidas, r.rotas, r.trozo, r.fix, r.satelites, r.horaBuena], [250, 25, 0, 0, 20, 3, 14, true]);
    cerca(r.retraso, 30, 1); cerca(r.temblor, 0.11, 0.01); cerca(r.precision, 0.9, 1e-9); cerca(r.bytes, 2500, 30);
    const texto = m.texto({ nombre: 'DRG70-A1B2C3', bateria: 84, firmware: '2.1.7', modelo: 'DRG70' });
    assert(/25 posiciones por segundo/.test(texto) && /DRG70-…/.test(texto) && /batería 84 %/.test(texto), texto);
    assert(!/A1B2C3|40[.,]0|-3[.,]0/.test(texto), 'ni el número del aparato ni el sitio: ' + texto);
});

test('medida: las que se pierden, el cambio de semana y sin satelites', () => {
    assert.strictEqual(llena({ salta: 10 }).resumen().perdidas, 25);
    const semana = llena({ itow: 604800000 - 2000 }).resumen(); assert.deepStrictEqual([semana.hz, semana.perdidas], [25, 0]);
    const nada = llena({ satelites: 0 }).resumen(); assert.deepStrictEqual([nada.fix, nada.horaBuena, nada.precision, nada.temblor], [0, false, null, null]);
    assert.strictEqual(new Medida().resumen(), null);
});

test('medida: al ponerse en hora empieza de nuevo, y un mensaje repetido no cuenta', () => {
    const m = new Medida(), da = (itow, t) => m.llega(Uint8Array.from(trama(1, 7, posicion({ itow, utc: 1e12, satelites: 9, lat: 40, lon: -3 }))), t);
    [0, 40, 80].forEach((x) => da(1000 + x, x)); [120, 160, 200, 200].forEach((x) => da(300000 + x, x));
    const r = m.resumen(); assert.deepStrictEqual([r.posiciones, r.perdidas, r.hz], [3, 0, 25]);
    const uno = new Medida(); uno.llega(Uint8Array.from(trama(1, 7, posicion({ itow: 40, utc: 1e12, satelites: 9, lat: 40, lon: -3 }))), 0);
    assert.deepStrictEqual([uno.resumen().hz, uno.resumen().perdidas], [null, 0]); assert(/Sin ritmo todavía/.test(uno.texto({ nombre: 'DRGPR9', modelo: null, firmware: null, bateria: null })));
});

test('medida: que dice de cada cosa que necesita la app', () => {
    const juicio = (m) => m.juicio().map((j) => j.estado).join(' ');
    assert.strictEqual(juicio(llena()), 'bien bien bien bien');
    assert.strictEqual(juicio(llena({ cada: 100 })), 'bien bien bien bien'); assert(/10 por segundo/.test(llena({ cada: 100 }).juicio()[1].texto));
    assert.strictEqual(juicio(llena({ cada: 1000, n: 30 })), 'bien mal bien bien');
    assert.strictEqual(juicio(llena({ salta: 10 })), 'bien bien mal bien');
    assert.strictEqual(juicio(llena({ satelites: 0 })), 'bien bien bien falta');
    assert.strictEqual(juicio(new Medida()), 'falta falta falta falta');
});

/* ---------------- la conexión ---------------- */
const prueba = async (o, mas) => {
    const pasos = [], medida = new Medida(); let corte = 0;
    const c = await conecta(falso(o), Object.assign({ paso: (p) => pasos.push(p), llega: (b, t) => medida.llega(b, t), corte: () => { corte++; }, pausa: 5, espera: 300 }, mas));
    return { c, pasos, medida, cortes: () => corte };
};

test('conexion: elige, saluda y empieza a recibir', async () => {
    const r = await prueba({});
    await espera(300); r.c.corta();
    assert.deepStrictEqual(r.pasos, ['elige', 'conecta', 'saluda', 'recibe']);
    assert.deepStrictEqual(r.c.datos, { nombre: 'DRG70-A1B2C3', modelo: 'DRG70', firmware: '2.1.7', bateria: 84 });
    assert(r.medida.resumen().posiciones >= 5); assert.strictEqual(r.cortes(), 0, 'cortar uno mismo no es un corte');
    const { filters, optionalServices } = falso.filtro;
    assert.deepStrictEqual([filters[0].namePrefix, optionalServices.length], ['DRG', 2]);
});

test('conexion: reintenta, y sin ficha del aparato sigue', async () => {
    const r = await prueba({ fallos: 2, sinInfo: true }); r.c.corta();
    assert.deepStrictEqual([r.c.datos.modelo, r.c.datos.firmware, r.c.datos.bateria], [null, null, 84]);
    await assert.rejects(prueba({ fallos: 9 }), /no se ha podido conectar/i);
});

test('conexion: lo que se dice cuando algo no va', async () => {
    await assert.rejects(prueba({ mudo: true }), /no transmite/);
    const llama = (b) => conecta(b, { paso: () => undefined, llega: () => undefined, corte: () => undefined, pausa: 1, espera: 50 });
    await assert.rejects(llama(undefined), /Chrome o Edge/);
    const otro = { addEventListener: () => undefined, gatt: { connected: false, connect: async () => ({ getPrimaryService: async () => { throw Object.assign(new Error('x'), { name: 'NotFoundError' }); } }) } };
    await assert.rejects(llama({ getAvailability: async () => true, requestDevice: async () => otro }), /no responde como un Dragy/);
    await assert.rejects(llama({ getAvailability: async () => false }), /apagado/);
    await assert.rejects(llama({ getAvailability: async () => true, requestDevice: async () => { throw Object.assign(new Error('x'), { name: 'NotFoundError' }); } }), /elegido/);
});

test('conexion: si se corta a medias, avisa una vez', async () => {
    let aparato; const f = falso({}), r = { requestDevice: async (q) => { aparato = await f.requestDevice(q); return aparato; }, getAvailability: f.getAvailability };
    let cortes = 0; await conecta(r, { paso: () => undefined, llega: () => undefined, corte: () => { cortes++; }, pausa: 1, espera: 300 });
    aparato.gatt.disconnect(); assert.strictEqual(cortes, 1);
});

/* ---------------- la página ---------------- */
test('abre.js: solo da la pagina, y solo a este PC', async () => {
    const s = await sirve(0), { port, address } = s.address();
    const pide = (ruta) => new Promise((si, no) => http.get({ port, host: '127.0.0.1', path: ruta }, (r) => { let t = ''; r.on('data', (c) => { t += c; }); r.on('end', () => si([r.statusCode, r.headers['content-type'], t])); }).on('error', no));
    try {
        assert.strictEqual(address, '127.0.0.1');
        const [estado, tipo, texto] = await pide('/'); assert.deepStrictEqual([estado, tipo], [200, 'text/html; charset=utf-8']); assert(/Dragy/.test(texto));
        for (const [, archivo] of texto.matchAll(/src="([^"]+)"/g)) assert.strictEqual((await pide('/' + archivo))[0], 200, archivo);
        for (const mala of ['/../repite.js', '/%2e%2e/repite.js', '/abre.js', '/nada']) assert.strictEqual((await pide(mala))[0], 404, mala);
    } finally { s.close(); }
});

corre();
