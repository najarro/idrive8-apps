'use strict';
// M Race Chrono: la lista de circuitos y lo que se guarda en el coche.
//   node pruebas/test_crono_datos.js [parte del nombre]

const assert = require('assert');
const { test, corre, app } = require('./comun');
const { pista, tanda } = require('./simulador');

const G = app('geo'), { lista, cercanos, revisa } = app('circuitos');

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
    const { mide } = require('./comun');
    lista().forEach((c) => {
        const p = pista(c.id), t = tanda(p, { semilla: 11, vueltas: 4 }), r = mide(c, t.fixes);
        assert(r.vueltas.length >= 3, c.id + ' ' + r.vueltas.length);
        r.vueltas.forEach((v) => assert(v.motivo === null && Math.abs(v.ms - t.verdad[1].ms) < 0.08 * v.ms, c.id + ' ' + v.ms));
    });
});

corre();
