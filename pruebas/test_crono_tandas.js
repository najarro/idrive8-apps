'use strict';
// M Race Chrono: tandas enteras, de que el coche llega al circuito a que se apaga, sin tocar nada.
//   node pruebas/test_crono_tandas.js [parte del nombre]

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, corre, cerca, app, percentil } = require('./comun');
const { azar, pista, tanda, viaje, quieto, CIRCUITOS } = require('./simulador');

const G = app('geo'), { lista } = app('circuitos'), { Almacen } = app('almacen'), { Director } = app('director');
const GPS = Object.freeze({ senal: 'bien', kmh: 100, enMarcha: true, fuente: 'nmea' }), HORA = 3600000, DIA = 24 * HORA;
const MANANA = new Date(2026, 11, 25, 10, 0, 0).getTime();
const LISTA = lista(), sin = (id) => LISTA.filter((c) => c.id !== id), de = (id) => LISTA.filter((c) => c.id === id)[0];

const carpetas = [];
const carpeta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'crono-')); carpetas.push(d); return d; };
process.on('exit', () => carpetas.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const log = { info: () => undefined, warn: () => undefined };

/** Un Director con el reloj de las posiciones que se le dan. da(fixes, cada): cada(estado, fix) después de cada una. */
function monta(o) {
    o = o || {};
    const reloj = { t: 0 }, ajustes = { record: false, prueba: !!o.prueba, quitadas: 0 };
    const almacen = o.almacen || new Almacen({ dir: o.dir || null, log, pid: o.pid });
    const d = new Director({
        almacen, circuitos: o.circuitos || LISTA, log, fecha: () => new Date((o.empieza || MANANA) + reloj.t),
        ajustes: { contraRecord: () => ajustes.record, prueba: () => ajustes.prueba, quitaPrueba: () => { ajustes.quitadas++; ajustes.prueba = false; } },
    });
    if (o.pantalla) d.pantalla(true);
    const estado = (mas) => d.estado(reloj.t + (mas || 0), GPS);
    const da = (fixes, cada) => fixes.forEach((f) => { reloj.t = f.llego; d.fix(f); if (cada) cada(estado(), f); });
    return { d, almacen, ajustes, estado, da, reloj, vueltas: () => almacen.sesiones().map((s) => s.vueltas) };
}

/** Une varias grabaciones: el cuentakilómetros y la hora siguen. */
function seguidas(grabaciones) {
    let t = 0, odo = 0;
    return grabaciones.reduce((todas, fixes) => {
        const f0 = fixes[0], unas = fixes.map((f) => Object.assign({}, f, { t: f.t - f0.t + t, llego: f.llego - f0.llego + t, odo: f.odo - f0.odo + odo })), z = unas[unas.length - 1];
        t = z.t + 1000; odo = z.odo + z.v;
        return todas.concat(unas);
    }, []);
}

/** Cuándo pasó de verdad el coche por ese lugar, y si en la vuelta que empieza ahí pisó los boxes. */
function pasos(p, t, lugar, o) {
    const variante = p.variantes[(o.variantes || [0])[0]], { r } = variante, n = r.length, q = p.xy(lugar), boxes = o.boxes || [];
    const k = r.reduce((m, z, i) => (Math.hypot(z.x - q.x, z.y - q.y) < Math.hypot(r[m].x - q.x, r[m].y - q.y) ? i : m), 0), D = (k - variante.meta + n) % n;
    const cruces = t.pasos.filter((x) => x.D === D).map((x) => x.t), enBox = t.pasos.filter((x) => (boxes.indexOf(x.vuelta) >= 0 && x.D > n - 60) || (boxes.indexOf(x.vuelta - 1) >= 0 && x.D < 50)).map((x) => x.t);
    const [primera, ultima] = [t.fixes[0].t, t.fixes[t.fixes.length - 1].t];
    return cruces.slice(1).map((fin, i) => ({ desde: cruces[i], ms: fin - cruces[i], boxes: enBox.some((x) => x >= cruces[i] && x <= fin), borde: cruces[i] - primera < 3000 || ultima - fin < 3000 }));
}
/** Las vueltas guardadas, con su hora en el reloj de las posiciones. */
const guardadas = (m) => m.almacen.sesiones().slice().reverse().reduce((r, s) => r.concat(s.vueltas.map((v) => Object.assign({}, v, { t: s.empezada - MANANA + v.desde }))), []);

/* ---------------- una tanda ---------------- */
test('tanda normal: sin tocar nada, de esperar a rodar y a cada vuelta', () => {
    const m = monta(), t = tanda(pista('jarama'), { semilla: 1, vueltas: 5, ritmos: [0.97, 1, 0.98, 0.99, 0.97] }), fases = [], alCerrar = [];
    m.da(t.fixes, (e, f) => {
        if (fases[fases.length - 1] !== e.fase) fases.push(e.fase);
        if (e.fase === 'cerrada' && (!alCerrar.length || alCerrar[alCerrar.length - 1].n !== e.vuelta)) alCerrar.push({ n: e.vuelta, t: f.t, e });
    });
    assert.deepStrictEqual(fases, ['esperando', 'rodando'].concat(...Array.from({ length: 5 }, () => ['cerrada', 'rodando'])));
    assert.deepStrictEqual(alCerrar.map((x) => x.n), [2, 3, 4, 5, 6]);
    const [s] = m.almacen.sesiones();
    assert.deepStrictEqual([s.circuito, s.dia, s.prueba, s.cerrada, s.vueltas.length], ['jarama', '2026-12-25', false, false, 5]);
    alCerrar.forEach(({ e }, i) => { assert.strictEqual(Math.round(e.cerrada.ms), s.vueltas[i].ms); assert.strictEqual(e.ultima.ms, s.vueltas[i].ms); });
    const ms = s.vueltas.map((v) => v.ms), e = m.estado();
    assert.strictEqual(e.mejorHoy, Math.min.apply(null, ms)); assert.strictEqual(e.mejorHoy, ms[1]); assert.strictEqual(e.record, ms[1]);
    assert.deepStrictEqual([e.circuito, e.trazado, e.vuelta, e.contra, e.senal, e.prueba, e.demo], ['Jarama', '3,9 km', 6, 'hoy', 'bien', false, false]);
    assert(s.vueltas.every((v) => v.motivo === null && v.porConfirmar === false));
    // la diferencia al cerrar es contra la mejor hasta entonces
    assert.strictEqual(alCerrar[0].e.cerrada.dif, null);
    cerca(alCerrar[1].e.cerrada.dif, ms[1] - ms[0], 1); cerca(alCerrar[2].e.cerrada.dif, ms[2] - ms[1], 1);
});

test('tanda normal: la vuelta cerrada se ensena 8 segundos', () => {
    const m = monta(), t = tanda(pista('jarama'), { semilla: 1, vueltas: 2 });
    let i = 0; while (m.estado().fase !== 'cerrada') m.da([t.fixes[i++]]);
    assert.deepStrictEqual([m.estado(7999).fase, m.estado(8000).fase], ['cerrada', 'rodando']);
    // el tiempo de la vuelta en curso no ha dejado de contar
    cerca(m.estado(5000).ms - m.estado().ms, 5000, 1e-6);
    const crucero = guardadas(m)[0]; cerca(m.estado().ms, t.fixes[i - 1].t - crucero.t - crucero.ms, 1);
});

test('la primera vuelta de todas no tiene con que compararse; la segunda si', () => {
    const m = monta(), difs = { 1: 0, 2: 0 }, t = tanda(pista('jerez'), { semilla: 4, vueltas: 2 }), alCerrar = [];
    m.da(t.fixes, (e) => {
        if (e.vuelta === 1 || e.vuelta === 2) difs[e.vuelta] += e.dif === null ? 0 : 1;
        if (e.vuelta === 1) assert.deepStrictEqual([e.contra, e.sectores], [null, [{ ms: null, dif: null }, { ms: null, dif: null }, { ms: null, dif: null }]]);
        if (e.vuelta === 2) assert.strictEqual(e.contra, e.fase === 'cerrada' ? null : 'hoy');       // la primera, al cerrarse, no se ha comparado con nada
        if (e.fase === 'cerrada' && e.vuelta === 3) alCerrar.push(e);
    });
    assert(difs[1] === 0 && difs[2] > 80, JSON.stringify(difs));
    const [uno, dos] = guardadas(m);
    assert.strictEqual(uno.sectores, null); assert.strictEqual(dos.sectores.length, 3); assert.strictEqual(dos.sectores.reduce((a, b) => a + b, 0), dos.ms);
    // recién cerrada, se ven los tres sectores de esa vuelta
    assert.deepStrictEqual(alCerrar[0].sectores.map((s) => Math.round(s.ms)), dos.sectores);
    cerca(alCerrar[0].sectores.reduce((a, s) => a + s.dif, 0), alCerrar[0].cerrada.dif, 1);
});

test('900 tandas: ni una vuelta de menos ni de mas, con la meta de la lista o aprendida', () => {
    const errores = [], r = azar(2026);
    CIRCUITOS.filter((id) => id !== 'kotarr').forEach((id) => {
        const p = pista(id);
        for (let k = 0; k < 60; k++) {
            const aprendida = k % 2 === 1, o = { semilla: 1000 + k, vueltas: 5 + Math.floor(4 * r()), sale: r(), variantes: [k % p.variantes.length] }, donde = id + ' ' + k;
            const t = tanda(p, o), m = monta({ circuitos: aprendida ? [] : LISTA, pantalla: aprendida });
            m.da(t.fixes);
            const lugar = aprendida ? m.almacen.circuitos()[0] : de(id);
            assert(lugar && m.almacen.sesiones().length === 1, donde + ': ' + m.almacen.sesiones().length + ' sesiones');
            const hubo = pasos(p, t, lugar, o), hay = guardadas(m);
            hubo.filter((w) => !w.borde).forEach((w) => assert(hay.some((v) => Math.abs(v.t - w.desde) < 500 && Math.abs(v.ms - w.ms) < 500), donde + ': falta una'));
            hay.forEach((v) => {
                const w = hubo.filter((x) => Math.abs(x.desde - v.t) < 500)[0];
                assert(w && v.motivo === null && !v.porConfirmar, donde + ': sobra una o no vale');
                errores.push(Math.abs(w.ms - v.ms));
            });
        }
    });
    assert(errores.length > 5000 && percentil(errores, 0.5) < 30 && percentil(errores, 0.95) < 80, [errores.length, percentil(errores, 0.5), percentil(errores, 0.95)].join(' '));
});

test('600 tandas con dos paradas y seis cortes: ninguna vuelta mala se da por buena', () => {
    const r = azar(7); let normales = 0, buenas = 0;
    CIRCUITOS.filter((id) => id !== 'kotarr').forEach((id) => {
        const p = pista(id);
        for (let k = 0; k < 40; k++) {
            const largo = p.largo / 35, o = { semilla: 5000 + k, vueltas: 9, sale: r(), boxes: [3, 6], variantes: [k % p.variantes.length] };
            const cortes = Array.from({ length: 6 }, () => [r() * (9 * largo + 480), 3 + 17 * r()]), donde = id + ' ' + k;
            const t = tanda(p, Object.assign({ cortes }, o)), m = monta({ pantalla: k % 2 === 1 });
            m.da(t.fixes);
            // con la pantalla abierta tampoco se inventa otra meta: ni por los boxes ni por los cortes
            assert.deepStrictEqual(m.almacen.circuitos(), [], donde);
            const hubo = pasos(p, t, de(id), o);
            const vale = guardadas(m).filter((v) => !v.motivo && !v.porConfirmar);
            vale.forEach((v) => { const w = hubo.filter((x) => Math.abs(x.desde - v.t) < 500)[0]; assert(w && !w.boxes && Math.abs(w.ms - v.ms) < 500, donde + ': vale una que no debe'); });
            normales += hubo.filter((w) => !w.boxes && !w.borde).length; buenas += vale.length;
        }
    });
    assert(normales > 2500 && buenas / normales > 0.8, buenas + ' de ' + normales);
});

/* ---------------- que cuenta y que no ---------------- */
test('una vuelta suelta por otro sitio no es record', () => {
    const dir = carpeta(), m = monta({ dir }), p = pista('barcelona');
    m.da(tanda(p, { semilla: 2, vueltas: 4, variantes: [0, 0, 1, 0] }).fixes); m.d.apagado();
    const [s] = m.almacen.sesiones(), record = Math.min(s.vueltas[0].ms, s.vueltas[1].ms, s.vueltas[3].ms);
    assert.deepStrictEqual(s.vueltas.map((v) => v.porConfirmar), [false, false, true, false]);
    assert.strictEqual(s.cerrada, true);
    const trazados = new Almacen({ dir, log }).trazados(de('barcelona'));
    assert.deepStrictEqual(trazados.map((t) => t.record.ms), [record]);
});

test('hoy junta las sesiones del dia; al dia siguiente se compara con el record', () => {
    const dir = carpeta(), p = pista('jarama'), uno = monta({ dir });
    uno.da(tanda(p, { semilla: 1, vueltas: 3 }).fixes); uno.d.apagado();
    const mejor = Math.min.apply(null, uno.vueltas()[0].map((v) => v.ms));
    const dos = monta({ dir, empieza: MANANA + 2 * HORA }), t = tanda(p, { semilla: 2, vueltas: 1, ritmos: [0.95] });
    dos.da(t.fixes.slice(0, 3)); assert.deepStrictEqual([dos.estado().fase, dos.estado().mejorHoy, dos.estado().record], ['esperando', mejor, mejor]);
    dos.da(t.fixes.slice(3)); assert.deepStrictEqual([dos.estado().mejorHoy, dos.estado().contra, dos.almacen.sesiones().length], [mejor, 'hoy', 2]);
    dos.d.apagado();
    const tres = monta({ dir, empieza: MANANA + DIA }), contra = {}, alCerrar = {}, difs = [];
    tres.da(tanda(p, { semilla: 3, vueltas: 2, ritmos: [0.93] }).fixes, (e) => { if (e.vuelta) (e.fase === 'cerrada' ? alCerrar : contra)[e.vuelta] = e.contra; if (e.vuelta === 1 && e.dif !== null) difs.push(e.dif); if (e.vuelta === 1) assert.strictEqual(e.mejorHoy, null); });
    assert.deepStrictEqual(contra, { 1: 'record', 2: 'hoy', 3: 'hoy' });
    assert.deepStrictEqual(alCerrar, { 2: 'record', 3: 'hoy' }, 'la primera se comparó con el récord, aunque la que empieza ya sea contra hoy');
    assert(difs.length > 80 && difs[difs.length - 1] > 5000, 'va perdiendo');
    assert.strictEqual(tres.estado().record, mejor);
});

test('lluvia: se compara con hoy, o con el record si se pide', () => {
    const p = pista('jarama'), m = monta(), seco = tanda(p, { semilla: 1, vueltas: 3, ritmos: [1] }).fixes;
    m.da(seco); m.d.apagado();
    const mojado = monta({ almacen: m.almacen, empieza: MANANA + DIA }), t = tanda(p, { semilla: 2, vueltas: 3, ritmos: [0.85] }).fixes;
    mojado.da(t); let e = mojado.estado();
    assert(e.contra === 'hoy' && e.mejorHoy > e.record + 10000);
    const otro = monta({ almacen: m.almacen, empieza: MANANA + 2 * DIA }); otro.ajustes.record = true;
    otro.da(t); e = otro.estado();
    assert.strictEqual(e.contra, 'record'); assert(e.dif > 1000);
});

/* ---------------- cuando empieza y cuando acaba ---------------- */
test('la sesion acaba a mas de 3 km, a las dos horas sin cruzar o al apagar', () => {
    const p = pista('jarama'), t = tanda(p, { semilla: 1, vueltas: 2 }).fixes, z = t[t.length - 1], abierta = (m) => m.almacen.sesiones().filter((s) => !s.cerrada).length;
    const lejos = monta(); lejos.da(seguidas([t, viaje([z, { lat: z.lat - 0.05, lon: z.lon }], 100, 1)]));
    assert.deepStrictEqual([abierta(lejos), lejos.estado().fase, lejos.d.enVuelta], [0, 'lejos', false]);
    const parado = monta(), rato = seguidas([t, quieto(z, 2 * 3600 + 120, 1)]);
    parado.da(rato.filter((f) => f.t < z.t - t[0].t + 1.9 * HORA)); assert.strictEqual(abierta(parado), 1);
    parado.da(rato.filter((f) => f.t >= z.t - t[0].t + 1.9 * HORA)); assert.deepStrictEqual([abierta(parado), parado.estado().fase, parado.d.enVuelta], [0, 'esperando', false]);
    const apaga = monta(); apaga.da(t); assert.strictEqual(apaga.d.enVuelta, true); apaga.d.apagado();
    assert.deepStrictEqual([abierta(apaga), apaga.d.enVuelta, apaga.ajustes.quitadas], [0, false, 1]);
});

test('una sesion sin ninguna vuelta no se guarda', () => {
    const m = monta(), t = tanda(pista('jarama'), { semilla: 1, vueltas: 1, sale: 0.9 }).fixes;
    m.da(t.slice(0, 60)); assert.strictEqual(m.estado().fase, 'rodando'); m.d.apagado();
    assert.deepStrictEqual(m.almacen.sesiones(), []);
});

test('si la app se cierra de golpe, al volver sigue la misma sesion', () => {
    const dir = carpeta(), { fixes } = tanda(pista('motorland'), { semilla: 3, vueltas: 7, variantes: [0, 1, 0, 0, 1, 0, 1] });
    const entera = monta(); entera.da(fixes); const todas = entera.vueltas()[0];
    const antes = monta({ dir }); let i = 0;
    while (antes.estado().vuelta !== 3) antes.da([fixes[i++]]);
    antes.da(fixes.slice(i, i + 30));
    assert.deepStrictEqual(antes.vueltas()[0].map((v) => v.porConfirmar), [true, true]);
    const luego = monta({ dir }); luego.da(fixes.slice(i + 30)); luego.d.apagado();
    const guardado = new Almacen({ dir, log }).sesiones(), [s] = guardado;
    assert.strictEqual(guardado.length, 1);
    // se pierde la vuelta que se estaba dando; las de antes quedan confirmadas por las de después, cada una en su trazado
    const quedan = todas.filter((v) => v.n !== 3);
    assert(todas.length >= 6); assert.deepStrictEqual(s.vueltas.map((v) => v.n), quedan.map((v, k) => k + 1));
    s.vueltas.forEach((v, k) => { cerca(v.ms, quedan[k].ms, 1); cerca(v.desde, quedan[k].desde, 2); assert.strictEqual(v.trazado, quedan[k].trazado); assert(!v.porConfirmar && !v.motivo, 'la ' + v.n); });
});

test('una sesion que quedo abierta otro dia se cierra y empieza otra', () => {
    const dir = carpeta(), p = pista('jarama'); monta({ dir }).da(tanda(p, { semilla: 1, vueltas: 2 }).fixes);
    const m = monta({ dir, empieza: MANANA + DIA }); m.da(tanda(p, { semilla: 2, vueltas: 1 }).fixes);
    assert.deepStrictEqual(m.almacen.sesiones().map((s) => [s.dia, s.cerrada, s.vueltas.length]), [['2026-12-26', false, 1], ['2026-12-25', true, 2]]);
});

test('dos procesos a la vez: escribe el ultimo, en la misma sesion, y si se muere sigue el primero', () => {
    const dir = carpeta(), t = tanda(pista('jarama'), { semilla: 1, vueltas: 9 }), en = (k) => t.verdad[k].desde + 40000, tramo = (a, b) => t.fixes.filter((f) => f.t >= a && f.t < b);
    const uno = monta({ dir }); uno.da(tramo(0, en(3)));
    const dos = monta({ dir, pid: process.ppid });
    tramo(en(3), en(6)).forEach((f) => { uno.da([f]); dos.da([f]); });
    const enDisco = () => JSON.parse(fs.readFileSync(path.join(dir, 'sesiones', fs.readdirSync(path.join(dir, 'sesiones'))[0]), 'utf8'));
    assert.strictEqual(fs.readdirSync(path.join(dir, 'sesiones')).length, 1);
    assert.deepStrictEqual(enDisco().vueltas.map((v) => v.n), [1, 2, 3, 4, 5], 'la vuelta del cambio se pierde');
    // el segundo desaparece: se apunta en el mando un proceso que no existe
    fs.writeFileSync(path.join(dir, 'mando.json'), JSON.stringify({ pid: 999999999 }));
    uno.da(tramo(en(6), Infinity));
    assert.strictEqual(fs.readdirSync(path.join(dir, 'sesiones')).length, 1);
    const s = enDisco(); assert.deepStrictEqual(s.vueltas.map((v) => v.n), [1, 2, 3, 4, 5, 6, 7, 8]);
    s.vueltas.forEach((v) => { assert(!v.motivo && !v.porConfirmar); assert(t.verdad.some((w) => Math.abs(w.ms - v.ms) < 4000)); assert(new Almacen({ dir, log }).recorrido(s.id, v.n).length > 60); });
    assert(s.vueltas.every((v, i) => !i || v.desde >= s.vueltas[i - 1].desde + s.vueltas[i - 1].ms - 5));
});

/* ---------------- que circuito es ---------------- */
test('Almeria y Andalucia, que estan juntas, no se mezclan', () => {
    const una = (id) => { const m = monta(); m.da(tanda(pista(id), { semilla: 3, vueltas: 3 }).fixes); return m.almacen.sesiones().map((s) => [s.circuito, s.vueltas.length]); };
    assert.deepStrictEqual(una('almeria'), [['almeria', una('almeria')[0][1]]]); assert.deepStrictEqual(una('andalucia'), [['andalucia', una('andalucia')[0][1]]]);
    const m = monta(), cruzadas = seguidas([tanda(pista('almeria'), { semilla: 3, vueltas: 3 }).fixes, tanda(pista('andalucia'), { semilla: 4, vueltas: 3 }).fixes]);
    m.da(cruzadas);
    assert.deepStrictEqual(m.almacen.sesiones().map((s) => [s.circuito, s.cerrada, s.vueltas.length >= 2]), [['andalucia', false, true], ['almeria', true, true]]);
});

test('con una meta aprendida en la misma pista manda la de la lista', () => {
    const p = pista('jarama'), m = monta({ circuitos: [], pantalla: true }); m.da(tanda(p, { semilla: 1, vueltas: 3 }).fixes); m.d.apagado();
    const [aprendida] = m.almacen.circuitos(); assert(aprendida);
    [0.05, 0.3, 0.6, 0.95].forEach((sale, i) => {
        const almacen = new Almacen({ dir: null, log }); almacen.guardaCircuito(aprendida);
        const n = monta({ almacen, pantalla: i % 2 === 0 }), t = tanda(p, { semilla: 5 + i, vueltas: 4, sale }); n.da(t.fixes);
        assert.deepStrictEqual(n.almacen.sesiones().map((s) => s.circuito), ['jarama'], 'sale ' + sale);
        assert.strictEqual(n.vueltas()[0].length, 4, 'sale ' + sale);
    });
});

test('circuito nuevo: se aprende con la pantalla abierta y luego se reconoce sin ella', () => {
    const dir = carpeta(), p = pista('jerez'), t = tanda(p, { semilla: 1, vueltas: 4 }), otros = sin('jerez');
    const cerrada = monta({ dir, circuitos: otros }); cerrada.da(t.fixes); cerrada.d.apagado();
    assert.deepStrictEqual(fs.readdirSync(dir), ['mando.json']);
    const m = monta({ dir, circuitos: otros, pantalla: true }), fases = [];
    m.da(t.fixes, (e) => { if (fases[fases.length - 1] !== e.fase) fases.push(e.fase); }); m.d.apagado();
    assert.deepStrictEqual(fases.slice(0, 2), ['aprendiendo', 'rodando']);
    const [c] = m.almacen.circuitos();
    assert.deepStrictEqual([c.nombre, c.deLaLista, c.prueba, c.creado > MANANA && c.creado < MANANA + HORA], ['Circuito nuevo · 4,4 km', false, false, true]);
    const hubo = pasos(p, t, c, {}); assert.strictEqual(m.vueltas()[0].length, hubo.length, 'con las que ya había dado');
    const otroDia = monta({ dir, circuitos: otros, empieza: MANANA + 7 * DIA }); otroDia.da(tanda(p, { semilla: 2, vueltas: 3 }).fixes);
    assert.deepStrictEqual([otroDia.almacen.circuitos().length, otroDia.almacen.sesiones()[0].circuito, otroDia.estado().circuito], [1, c.id, c.nombre]);
    assert(otroDia.estado().record > 0);
});

test('Jarama al reves: con la pantalla abierta aprende otra meta; con ella cerrada, nada', () => {
    const t = tanda(pista('jarama'), { semilla: 1, vueltas: 4, reves: true }), cerrada = monta(), abierta = monta({ pantalla: true });
    cerrada.da(t.fixes); assert.deepStrictEqual([cerrada.almacen.circuitos(), cerrada.almacen.sesiones(), cerrada.estado().fase], [[], [], 'esperando']);
    abierta.da(t.fixes); assert.deepStrictEqual(abierta.almacen.circuitos().map((c) => c.nombre), ['Jarama · otra meta']);
    assert(abierta.vueltas()[0].length >= 3 && abierta.estado().circuito === 'Jarama · otra meta');
    // si además se rueda en el sentido bueno, la sesión pasa a la meta de la lista
    abierta.da(seguidas([t.fixes, tanda(pista('jarama'), { semilla: 2, vueltas: 3 }).fixes]).slice(t.fixes.length));
    assert.deepStrictEqual(abierta.almacen.sesiones().map((s) => s.circuito), ['jarama', abierta.almacen.circuitos()[0].id]);
    // y al volver al revés, a la otra en cuanto da dos vueltas sin pasar por la de la lista
    const m = monta({ almacen: abierta.almacen, empieza: MANANA + DIA }); m.da(seguidas([tanda(pista('jarama'), { semilla: 3, vueltas: 2 }).fixes, t.fixes]));
    const [ultima, primera] = m.almacen.sesiones(); assert.deepStrictEqual([primera.circuito, ultima.circuito, ultima.vueltas.length >= 3], ['jarama', abierta.almacen.circuitos()[0].id, true]);
});

test('dos circuitos nuevos del mismo largo no se llaman igual', () => {
    const almacen = new Almacen({ dir: null, log });
    [['jerez', 0], ['monteblanco', DIA]].forEach(([id, mas]) => { const m = monta({ almacen, circuitos: [], pantalla: true, empieza: MANANA + mas }); m.da(tanda(pista(id), { semilla: 1, vueltas: 3 }).fixes); m.d.apagado(); });
    assert.deepStrictEqual(almacen.circuitos().map((c) => c.nombre), ['Circuito nuevo · 4,4 km', 'Circuito nuevo · 4,4 km (2)']);
});

test('por la calle no guarda nada, y lejos de los circuitos solo mira cada 30 segundos', () => {
    const casa = { lat: 40.40, lon: -3.70 }, ruta = [casa, { lat: 40.45, lon: -3.65 }, { lat: 40.60, lon: -3.59 }, { lat: 40.72, lon: -3.60 }, { lat: 40.80, lon: -3.62 }];
    [false, true].forEach((pantalla) => {
        const dir = carpeta(), m = monta({ dir, pantalla }), circuitos = m.almacen.circuitos.bind(m.almacen); let miradas = 0;
        m.almacen.circuitos = () => { miradas++; return circuitos(); };
        const fixes = viaje(ruta, 100, 1); m.da(fixes);
        assert.deepStrictEqual(fs.readdirSync(dir), ['mando.json']);
        assert(fixes.length > 1500 && miradas <= fixes.length / 30 + 2, miradas + ' de ' + fixes.length);
        assert.strictEqual(m.estado().fase, pantalla ? 'aprendiendo' : 'lejos');
    });
});

test('modo prueba: vale para la calle y no cuenta para nada mas', () => {
    const lados = [[0, 0], [350, 0], [350, 250], [0, 250]], origen = G.plano({ lat: 41, lon: -3, rumbo: 0 }), manzana = [0, 1, 2, 3, 4].reduce((r) => r.concat(lados), []).map(([x, y]) => origen.latLon({ x, y }));
    const m = monta({ prueba: true, pantalla: true }), t = viaje(manzana, 50, 1); m.da(t);
    const [c] = m.almacen.circuitos(), [s] = m.almacen.sesiones();
    assert.deepStrictEqual([c.prueba, s.prueba, s.vueltas.length >= 2, m.estado().prueba], [true, true, true, true]);
    assert.deepStrictEqual([m.estado().record, m.almacen.trazados(c)], [null, []]);
    assert(s.vueltas.every((v) => v.motivo === null), 'a 50 km/h no son boxes'); assert(m.estado().mejorHoy > 0);
    m.d.apagado(); assert.strictEqual(m.ajustes.prueba, false);
    const luego = seguidas([t, t]).slice(t.length); m.da(luego);
    assert.deepStrictEqual([m.almacen.sesiones().length, m.estado().circuito], [1, null], 'quitado el modo, ese circuito no existe');
    const jarama = monta({ prueba: true }); jarama.da(tanda(pista('jarama'), { semilla: 1, vueltas: 3 }).fixes);
    assert.deepStrictEqual([jarama.almacen.sesiones()[0].prueba, jarama.estado().record, jarama.almacen.trazados(de('jarama'))], [true, null, []]);
    jarama.ajustes.prueba = false; jarama.da([quieto(de('jarama'), 2, 1, 9 * HORA)[0]]);
    assert.deepStrictEqual([jarama.almacen.sesiones()[0].cerrada, jarama.estado().mejorHoy], [true, null], 'al quitarlo se cierra la sesión de prueba');
});

/* ---------------- cuando algo falla ---------------- */
test('si se pierde el GPS a media vuelta, esa vuelta no cuenta', () => {
    const m = monta(), t = tanda(pista('jarama'), { semilla: 1, vueltas: 3 }), corte = t.verdad[1].desde + 40000;
    m.da(t.fixes.filter((f) => f.t < corte)); m.d.perdida(); m.da(t.fixes.filter((f) => f.t >= corte));
    assert.deepStrictEqual(m.vueltas()[0].map((v) => v.motivo), [null, 'senal', null]);
});

test('sin poder escribir en el disco la tanda se cronometra igual', () => {
    const dir = carpeta(), m = monta({ dir }), escribe = fs.writeFileSync, t = tanda(pista('jarama'), { semilla: 1, vueltas: 4 }); let difs = 0;
    fs.writeFileSync = () => { throw Object.assign(new Error('solo lectura'), { code: 'EROFS' }); };
    try { m.da(t.fixes, (e) => { if (e.dif !== null) difs++; }); } finally { fs.writeFileSync = escribe; }
    assert.strictEqual(m.vueltas()[0].length, 4); assert(difs > 200, String(difs)); assert(m.estado().mejorHoy > 0);
});

test('repite.js: lo copiado a USB da las mismas vueltas', () => {
    const { lee, pasa } = require('./repite'), usb = app('usb'), salida = carpeta(), m = monta();
    m.da(tanda(pista('jarama'), { semilla: 1, vueltas: 5 }).fixes);
    const [s] = m.almacen.sesiones();
    return usb.copia(m.almacen, s, salida).then((r) => {
        const { sesiones } = pasa(lee(fs.readFileSync(path.join(salida, r.archivo), 'utf8')));
        // la primera empieza justo en la meta: no se la ve cruzar
        assert.deepStrictEqual(sesiones.map((x) => [x.circuito, x.vueltas.length]), [['jarama', 4]]);
        sesiones[0].vueltas.forEach((v, i) => cerca(v.ms, s.vueltas[i + 1].ms, 40));
        assert.throws(() => lee('hola\n1,2'), /cabecera/); assert.throws(() => lee('hora,latitud,longitud,velocidad_kmh,vuelta\nx,y,z,1,1'), /línea 2/);
    });
});

corre();
