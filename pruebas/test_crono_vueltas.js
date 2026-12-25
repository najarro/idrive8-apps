'use strict';
// M Race Chrono: qué trazado es cada vuelta, la diferencia en vivo y aprender circuitos nuevos.
//   node pruebas/test_crono_vueltas.js [parte del nombre]

const assert = require('assert');
const { test, corre, cerca, app, percentil, mide } = require('./comun');
const { azar, pista, tanda, viaje, CIRCUITOS } = require('./simulador');

const G = app('geo'), { PRUEBA } = app('cronometro'), { Trazados } = app('trazados'), { Aprende, CONDICIONES, CONDICIONES_PRUEBA } = app('aprende');
const { Directo, sectores } = app('directo'), { tiempo, diferencia, sector } = app('tiempos');

/* ---------------- trazados.js ---------------- */
const vueltasDe = (id, o) => mide(pista(id).circuito, tanda(pista(id), o).fixes).vueltas;
const juzga = (t, vueltas) => vueltas.map((v, i) => t.juzga(v, i + 1));

test('trazados: la primera vuelta queda por confirmar y la segunda la confirma', () => {
    const t = new Trazados([]), r = juzga(t, vueltasDe('jarama', { semilla: 1, vueltas: 3 }));
    assert.deepStrictEqual(r.map((x) => [x.porConfirmar, x.confirma]), [[true, null], [false, 1], [false, null]]);
    assert(r.every((x) => x.trazado && x.trazado === r[0].trazado));
    assert.deepStrictEqual(t.cierra(), []);
    const [c] = t.confirmados();
    assert.deepStrictEqual([c.id, c.nombre, c.record], [r[0].trazado, '3,9 km', null]);
    cerca(c.largo, 3910, 80);
    assert(c.forma.length > 50 && c.forma.length < 400 && c.forma[0].t === 0);
});

test('trazados: uno ya conocido vale a la primera', () => {
    const antes = new Trazados([]);
    juzga(antes, vueltasDe('jarama', { semilla: 1, vueltas: 2 }));
    const conocidos = JSON.parse(JSON.stringify(antes.confirmados())), t = new Trazados(conocidos);
    assert.deepStrictEqual(t.juzga(vueltasDe('jarama', { semilla: 9, vueltas: 1 })[0], 1), { trazado: conocidos[0].id, porConfirmar: false, confirma: null });
    assert.deepStrictEqual(t.confirmados(), conocidos);
});

test('trazados: ni boxes ni la falta de senal abren uno', () => {
    const t = new Trazados([]), [v] = vueltasDe('jarama', { semilla: 1, vueltas: 1 });
    ['boxes', 'senal'].forEach((motivo) => assert.deepStrictEqual(t.juzga(Object.assign({}, v, { motivo }), 1), { trazado: null, porConfirmar: false, confirma: null }));
    assert.deepStrictEqual([t.cierra(), t.confirmados()], [[], []]);
});

test('trazados: una vuelta suelta por otro sitio se queda sin confirmar', () => {
    const t = new Trazados([]), v = vueltasDe('barcelona', { semilla: 3, vueltas: 5, variantes: [0, 0, 2, 0, 0] }), r = juzga(t, v);
    assert.deepStrictEqual(r.map((x) => x.porConfirmar), [true, false, true, false, false]);
    assert.deepStrictEqual(t.cierra(), [3]);
    assert.deepStrictEqual(t.confirmados().map((x) => x.nombre), ['4,7 km']);
});

test('trazados: dos en la misma sesion', () => {
    const t = new Trazados([]), r = juzga(t, vueltasDe('motorland', { semilla: 2, vueltas: 4, variantes: [0, 0, 1, 1] }));
    assert.deepStrictEqual(r.map((x) => x.confirma), [null, 1, null, 3]);
    // el cuentakilómetros se equivoca un poco: 5.339 m pueden salir como 5,3 o 5,4
    [5339, 5073].forEach((metros, i) => {
        const x = t.confirmados()[i];
        cerca(x.largo, metros, 0.02 * metros);
        assert.strictEqual(x.nombre, (x.largo / 1000).toFixed(1).replace('.', ',') + ' km');
    });
    assert.strictEqual(new Set(t.confirmados().map((x) => x.id)).size, 2);
});

test('trazados: si dos se llaman igual, el segundo lleva un numero', () => {
    const t = new Trazados([]);
    juzga(t, vueltasDe('jerez', { semilla: 1, vueltas: 4, variantes: [0, 0, 1, 1] }));
    const [uno, otro] = t.confirmados();
    assert(/^4,[45] km$/.test(uno.nombre), uno.nombre);
    assert.strictEqual(otro.nombre, uno.nombre + ' (2)');
});

test('trazados: el siguiente id libre, aunque falte alguno', () => {
    const lejos = vueltasDe('kotarr', { semilla: 1, vueltas: 2 }), t = new Trazados([{ id: 't4', nombre: '9 km', largo: 9000, forma: [], record: null }]);
    assert.strictEqual(juzga(t, lejos)[1].trazado, 't5');
});

test('trazados: una forma con cortes se cambia por la primera sin cortes', () => {
    const o = { semilla: 6, vueltas: 3 }, { verdad } = tanda(pista('jarama'), o), t = new Trazados([]);
    const huecos = () => { const f = t.confirmados()[0].forma; return f.slice(1).filter((p, i) => p.t - f[i].t > 3000).length; };
    const v = vueltasDe('jarama', Object.assign({ cortes: [[verdad[0].desde / 1000 + 40, 6], [verdad[1].desde / 1000 + 70, 6]] }, o));
    assert.deepStrictEqual(v.map((x) => x.motivo), [null, null, null]);
    t.juzga(v[0], 1); t.juzga(v[1], 2);
    assert.strictEqual(huecos(), 1);
    t.juzga(v[2], 3);
    assert.strictEqual(huecos(), 0);
});

test('trazados: dos vueltas en una, por no ver la meta, no son una vuelta buena', () => {
    const v = vueltasDe('jarama', { semilla: 1, vueltas: 5 }), t = new Trazados([]);
    juzga(t, v.slice(0, 2));
    const [a, b] = v.slice(2, 4), dA = a.puntos[a.puntos.length - 1].odo;
    const doble = Object.assign({}, a, { ms: a.ms + b.ms, puntos: G.conMetros(a.puntos.concat(b.puntos.slice(1).map((p) => Object.assign({}, p, { t: p.t + a.ms })))) });
    assert(doble.puntos[doble.puntos.length - 1].odo > dA);
    assert.strictEqual(t.juzga(doble, 3).porConfirmar, true);
    assert.deepStrictEqual(t.cierra(), [3]);
});

/* ---------------- tiempos.js ---------------- */
test('tiempos: decimas con coma y sin 60 segundos', () => {
    assert.strictEqual(tiempo(72449), '1:12,4');
    assert.strictEqual(tiempo(119960), '2:00,0');
    assert.strictEqual(tiempo(59949), '0:59,9');
    assert.strictEqual(tiempo(112800, true), '≈1:52,8');
    assert.strictEqual(tiempo(null), '—');
    assert.deepStrictEqual([-310, 80, 20, -20, null].map((x) => diferencia(x)), ['−0,3', '+0,1', '0,0', '0,0', '—']);
    assert.strictEqual(sector(36240), '36,2');
    assert.strictEqual(sector(61980), '62,0');
    assert.strictEqual(sector(null), '—');
});

/* ---------------- directo.js ---------------- */
/** Cuándo pasó de verdad por ese sitio de la pista cada vuelta de la tanda, en ms desde que la empezó. */
function pasoReal(t, k) {
    const mios = t.pasos.filter((p) => p.vuelta === k + 1), desde = t.verdad[k].desde;
    const entre = (deQue, aQue, valor) => { const i = Math.max(1, mios.findIndex((p) => p[deQue] >= valor)), a = mios[i - 1], b = mios[i]; return a[aQue] + (b[aQue] - a[aQue]) * (valor - a[deQue]) / (b[deQue] - a[deQue]); };
    return { sitio: (ms) => entre('t', 'D', desde + ms), cuando: (D) => entre('D', 't', D) - desde };
}

test('directo: la diferencia en vivo, al llegar una posicion y entre dos', () => {
    const e = [], entre = [];
    CIRCUITOS.forEach((id) => [1, 2, 3].forEach((semilla) => {
        const t = tanda(pista(id), { semilla, vueltas: 2 }), [ref, otra] = mide(pista(id).circuito, t.fixes).vueltas, d = new Directo(ref), una = pasoReal(t, 0), dos = pasoReal(t, 1);
        const real = (ms) => ms - una.cuando(dos.sitio(ms));
        d.posicion(otra.puntos[0]);
        otra.puntos.slice(1, -2).forEach((p, i) => {
            d.posicion({ t: p.t, x: p.x, y: p.y, v: p.v, odo: p.odo });             // en vivo aún no llevan s
            [0, 500, 900].filter((mas) => p.t + mas < otra.puntos[i + 2].t).forEach((mas) => { const x = d.diferencia(p.t + mas, p.v); assert(x !== null, id + ' ' + p.t); (mas ? entre : e).push(Math.abs(x - real(p.t + mas))); });
        });
    }));
    [e, entre].forEach((x) => assert(percentil(x, 0.5) <= 80 && percentil(x, 0.95) <= 300, percentil(x, 0.5) + ' ' + percentil(x, 0.95)));
});

/** Una vuelta por esos puntos a v m/s, con una posición por segundo. */
function vueltaPor(esquinas, v) {
    const linea = G.conMetros(esquinas.map(([x, y]) => ({ x, y }))), largo = linea[linea.length - 1].s, puntos = [];
    for (let s = 0; s <= largo; s += v) {
        const j = Math.max(1, linea.findIndex((p) => p.s >= s)), a = linea[j - 1], b = linea[j], f = (s - a.s) / (b.s - a.s);
        puntos.push({ t: s / v * 1000, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, v, odo: s });
    }
    return { desde: 0, ms: largo / v * 1000, kmhMax: v * 3.6, motivo: null, puntos: G.conMetros(puntos) };
}

test('directo: a mas de 20 m no hay diferencia, y vuelve al regresar', () => {
    const ref = vueltaPor([[0, 0], [2000, 0]], 40), d = new Directo(ref), en = (t, y) => { d.posicion({ t, x: t * 0.04, y, v: 40, odo: t * 0.04 }); return d.diferencia(t, 40); };
    cerca(en(0, 0), 0, 1); cerca(en(1000, 0), 0, 1);
    cerca(en(5000, 3), 0, 1); cerca(en(6000, 19), 0, 1);
    assert.strictEqual(en(7000, 25), null); assert.strictEqual(en(8000, 60), null);
    cerca(en(9000, 5), 0, 1);
});

test('directo: sin posiciones nuevas durante mas de 3 s no se inventa nada', () => {
    const d = new Directo(vueltaPor([[0, 0], [2000, 0]], 40));
    assert.strictEqual(d.diferencia(0, 40), null);
    [0, 5000].forEach((t) => d.posicion({ t, x: t * 0.04, y: 0, v: 40, odo: t * 0.04 }));
    cerca(d.diferencia(7900, 40), 0, 1);
    assert.strictEqual(d.diferencia(8100, 40), null);
});

test('directo: dos rectas paralelas a menos de 20 m no se confunden', () => {
    const ref = vueltaPor([[0, 0], [800, 0], [800, 15], [0, 15]], 40), d = new Directo(ref);
    // por la ida, pegado a la vuelta: está más cerca de la recta contraria que de la suya
    for (let t = 0; t <= 15000; t += 1000) { d.posicion({ t, x: t * 0.04, y: t ? 9 : 0, v: 40, odo: t * 0.04 }); cerca(d.diferencia(t, 40), 0, 60, 'ida ' + t); }
    const otra = vueltaPor([[0, 0], [800, 0], [800, 15], [0, 15]], 38), e = new Directo(ref);
    otra.puntos.forEach((p) => { e.posicion(p); cerca(e.diferencia(p.t, p.v), p.t - p.odo / 40 * 1000, 60, 'toda ' + p.t); });
});

test('directo: tras un corte de 12 s a 230 km/h vuelve a haber diferencia', () => {
    const ref = vueltaPor([[0, 0], [3000, 0]], 63.9), d = new Directo(ref);
    [0, 5000].forEach((t) => d.posicion({ t, x: t * 0.0639, y: 0, v: 63.9, odo: t * 0.0639 }));
    d.posicion({ t: 17000, x: 1086.3, y: 0, v: 63.9, odo: 1086.3 });
    cerca(d.diferencia(17000, 63.9), 0, 1);
});

test('directo: los sectores suman la vuelta y van apareciendo', () => {
    CIRCUITOS.forEach((id) => {
        const t = tanda(pista(id), { semilla: 4, vueltas: 2 }), [ref, otra] = mide(pista(id).circuito, t.fixes).vueltas, s = sectores(otra, ref), suyos = sectores(ref, ref);
        cerca(s[0] + s[1] + s[2], otra.ms, 1); cerca(suyos[0] + suyos[1] + suyos[2], ref.ms, 1);
        const d = new Directo(ref), vistos = [];
        ref.puntos.slice(0, -1).forEach((p) => { d.posicion(p); vistos.push(d.parciales().filter((x) => x !== null).length); });
        assert.deepStrictEqual(Array.from(new Set(vistos)), [0, 1, 2], id);
        assert.deepStrictEqual(d.parciales().slice(0, 2), suyos.slice(0, 2));
        // la frontera está donde la referencia lleva un tercio
        const una = pasoReal(t, 0), dos = pasoReal(t, 1);
        cerca(s[0], dos.cuando(una.sitio(suyos[0])), 400, id + ' primer sector');
    });
});

test('directo: sin haber pasado por el final de un sector no hay sectores', () => {
    const ref = vueltaPor([[0, 0], [3000, 0]], 50), corta = vueltaPor([[0, 0], [1500, 0]], 50);
    assert.strictEqual(sectores(corta, ref), null);
});

/* ---------------- aprende.js ---------------- */
/** La primera meta que encuentra, y en qué posición. */
function busca(fixes, condiciones) {
    const a = new Aprende(condiciones || CONDICIONES);
    for (let i = 0; i < fixes.length; i++) { const meta = a.posicion(fixes[i]); if (meta) return { a, meta, en: i }; }
    return { a, meta: null, en: -1 };
}
const nada = (fixes, condiciones, que) => assert.strictEqual(busca(fixes, condiciones).meta, null, que);
const LUGAR = { lat: 41, lon: -3 }, enMetros = ([x, y]) => G.plano(Object.assign({ rumbo: 0 }, LUGAR)).latLon({ x, y });
/** Varios viajes seguidos en una sola grabación: [[puntos, km/h, minutos de espera antes]]. */
function seguidos(viajes) {
    let t0 = 0, odo = 0, todos = [];
    viajes.forEach(([puntos, kmh, espera], i) => {
        t0 += (espera || 0) * 60000;
        const f = viaje(puntos.map(enMetros), kmh, i + 1, t0).map((x) => Object.assign({}, x, { odo: x.odo + odo })), z = f[f.length - 1];
        t0 = z.t + 1000; odo = z.odo + z.v; todos = todos.concat(f);
    });
    return todos;
}
const circulo = (radio, veces) => Array.from({ length: 72 * veces + 1 }, (_, i) => [radio * Math.cos(i * Math.PI / 36), radio * Math.sin(i * Math.PI / 36)]);

test('aprende: en todos los circuitos, antes de acabar la segunda vuelta', () => {
    CIRCUITOS.forEach((id) => [1, 2, 3].forEach((semilla) => {
        const p = pista(id), { fixes } = tanda(p, { semilla, vueltas: 3, sale: azar(semilla * 77)() }), { meta, en } = busca(fixes, id === 'kotarr' ? CONDICIONES_PRUEBA : CONDICIONES), donde = id + ' ' + semilla;
        assert(meta, donde + ': no la encuentra');
        assert(fixes[en].odo - fixes[0].odo < 2 * p.largo, donde + ': tarda ' + (fixes[en].odo - fixes[0].odo) / p.largo);
        cerca(meta.largo, p.largo, 0.03 * p.largo, donde);
        const { r, v } = p.variantes[0], q = p.xy(meta), k = r.reduce((m, z, i) => (Math.hypot(z.x - q.x, z.y - q.y) < Math.hypot(r[m].x - q.x, r[m].y - q.y) ? i : m), 0);
        assert(v[k] >= 0.6 * Math.max.apply(null, v), donde + ': meta en una curva');
    }));
});

test('aprende: con esa meta salen las vueltas ya dadas', () => {
    CIRCUITOS.filter((id) => id !== 'kotarr').forEach((id) => {
        const p = pista(id), t = tanda(p, { semilla: 8, vueltas: 3 }), { a, meta, en } = busca(t.fixes), circuito = Object.assign({ id: 'n', nombre: 'n' }, meta);
        const antes = mide(circuito, a.recorrido()), todas = mide(circuito, t.fixes);
        assert.strictEqual(a.recorrido().length, en + 1);
        assert(antes.c.ultimoCruce !== null, id + ': no la ha cruzado');
        assert.deepStrictEqual(antes.vueltas, todas.vueltas.slice(0, antes.vueltas.length));
        assert(todas.vueltas.length >= 2 && todas.vueltas.every((v) => v.motivo === null), id);
        // el ritmo cambia un 2 % de una vuelta a otra: el tiempo tiene que parecerse al de verdad
        todas.vueltas.forEach((v) => cerca(v.ms, t.verdad[1].ms, 0.08 * v.ms, id));
    });
});

test('aprende: ni una rotonda ni la vuelta a la manzana', () => {
    const rotonda = seguidos([[circulo(60, 10), 40]]);
    nada(rotonda, CONDICIONES, 'rotonda'); nada(rotonda, CONDICIONES_PRUEBA, 'rotonda en modo prueba');
    const manzana = seguidos([[[[0, 0], [350, 0], [350, 250], [0, 250], [0, 0], [350, 0], [350, 250], [0, 250], [0, 0]], 50]]);
    nada(manzana, CONDICIONES, 'manzana');
    const { meta } = busca(manzana, CONDICIONES_PRUEBA);
    assert(meta, 'en modo prueba si'); cerca(meta.largo, 1200, 40);
    assert(mide(Object.assign({ id: 'n', nombre: 'n' }, meta), manzana, PRUEBA).c.ultimoCruce !== null);
});

test('aprende: ida y vuelta por la misma carretera no es un circuito', () => {
    nada(seguidos([[[[0, 0], [3000, 0], [3000, 8], [0, 8]], 110]]), CONDICIONES);
});

test('aprende: dos viajes iguales por la misma autovia no son un circuito', () => {
    const ida = [[0, 0], [6000, 0]], vuelta = [[6000, 30], [0, 30]];
    nada(seguidos([[ida, 120], [vuelta, 120, 20], [ida, 120, 20]]), CONDICIONES);
    // la misma ruta sin esperas ya seria una vuelta: lo que la descarta es el tiempo
    assert(busca(seguidos([[ida, 120], [vuelta, 120], [ida, 120]])).meta);
});

test('aprende: un anillo de autovia de 40 km no es un circuito', () => {
    nada(seguidos([[circulo(6366, 2), 120]]), CONDICIONES);
});

test('aprende: la memoria no crece sin fin, y se olvida', () => {
    const a = new Aprende(CONDICIONES), f = viaje([LUGAR, { lat: 41, lon: 1.5 }], 80, 1);
    assert(f.length > 15000);
    f.forEach((x) => assert.strictEqual(a.posicion(x), null));
    assert(a.recorrido().length <= 10000 && a.recorrido().length > 5000);
    assert.strictEqual(a.recorrido()[a.recorrido().length - 1], f[f.length - 1]);
    a.olvida();
    assert.deepStrictEqual(a.recorrido(), []);
});

corre();
