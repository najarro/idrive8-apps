'use strict';
/**
 * Compara los tiempos de M Race Chrono con los de un Dragy Pro que iba en el mismo coche.
 *
 *   node pruebas/compara.js sesion.csv dragy.vbo
 *
 *   sesion.csv    lo que deja «Copiar a USB»
 *   dragy.vbo     la misma tanda, exportada desde dragy·Lap (o desde RaceChrono con el Dragy conectado)
 *
 * Cada vuelta se mide sobre la misma línea: el Dragy da 10 posiciones por segundo o más, y se mira cuándo pasó por el punto en el
 * que la app dio la meta por cruzada. Los relojes no tienen que ir iguales: se encajan por el recorrido. Lo que uno vaya por
 * delante del otro, en segundos o en metros, es lo mismo al empezar y al acabar la vuelta y no cambia su tiempo.
 * Los archivos dicen dónde ha estado el coche: van en grabaciones/, que git ignora.
 */
const fs = require('fs');
const { app, percentil } = require('./comun');
const { filas } = require('./repite');
const { plano, distancia, rumbo, girar } = app('geo');

const DIA = 86400000, LEJOS_M = 50000;
const HUECO_MS = 1000, ANDANDO = 8;              // más hueco entre dos posiciones del Dragy no se rellena; m/s
const MUESTRA = 40, PARTE = 0.6;                 // posiciones que se prueban al encajar, y cuántas tiene que ver el Dragy
const PASO_MS = 250, FINO_MS = 50, MEJORES = 30, ENCAJA_M = 10;
const META_MS = 5000, META_M = 15, GIRO_META = 0.8, RUMBO_MS = 500, RARO_M = 10;
const VELOCIDAD = { 'velocity kmh': 1 / 3.6, 'velocity mph': 0.44704, 'velocity knots': 1852 / 3600, 'velocity m/s': 1 };
const COLUMNAS = { t: /^time$/, lat: /^lat(itude)?$/, lon: /^long?(itude)?$/, v: /^(velocity|speed)/ };
// lo normal son minutos con el oeste en positivo; hay quien exporta grados, o el este en positivo
const UNIDADES = [[1 / 60, -1 / 60], [1 / 60, 1 / 60], [1, 1], [1, -1]];

/* ---------------- el archivo del Dragy ---------------- */
/** { nombre: líneas } de cada [sección]. */
function secciones(texto) {
    const r = {}; let en = null;
    texto.split(/\r?\n/).map((l) => l.trim()).forEach((l) => {
        const m = /^\[(.+)\]$/.exec(l);
        if (m) { en = m[1].toLowerCase(); r[en] = []; } else if (en && l) r[en].push(l);
    });
    return r;
}

/** hhmmss.sss, en ms desde medianoche. */
function delDia(texto) {
    const m = /^\+?(\d{1,6})(\.\d+)?$/.exec(texto), n = m ? ('00000' + m[1]).slice(-6) : '';
    const [h, min, s] = [0, 2, 4].map((i) => Number(n.slice(i, i + 2)));
    return m && min < 60 && s < 60 ? Math.round(((h * 60 + min) * 60 + s + Number('0' + (m[2] || ''))) * 1000) : NaN;
}

/** Las posiciones de ese VBO: { t, lat, lon, v }. cerca: una del coche { t, lat, lon }, para saber el día y las unidades. */
function leeVbo(texto, cerca) {
    const s = secciones(texto);
    if (!s['column names'] || !s.data) throw new Error('el archivo del Dragy no es un VBO: le faltan [column names] o [data]');
    const nombres = s['column names'].join(' ').toLowerCase().split(/\s+/), donde = {};
    Object.keys(COLUMNAS).forEach((k) => {
        donde[k] = nombres.findIndex((n) => COLUMNAS[k].test(n));
        if (donde[k] < 0) throw new Error('al VBO le falta la columna ' + { t: 'time', lat: 'lat', lon: 'long', v: 'velocity' }[k]);
    });
    const unidad = (s.header || []).map((l) => VELOCIDAD[l.toLowerCase()]).find(Boolean) || VELOCIDAD['velocity kmh'];
    let dia = cerca.t - cerca.t % DIA, antes = -Infinity;
    const crudas = s.data.map((l) => l.split(/\s+/)).map((c) => ({ t: delDia(c[donde.t]), lat: Number(c[donde.lat]), lon: Number(c[donde.lon]), v: Number(c[donde.v]) * unidad }))
        .filter((p) => isFinite(p.t + p.lat + p.lon + p.v) && p.lat && p.lon)
        .map((p) => { if (p.t < antes - DIA / 2) dia += DIA; antes = p.t; return Object.assign({}, p, { t: dia + p.t }); });
    if (crudas.length < 2) throw new Error('en el VBO no hay posiciones');
    const m = crudas[crudas.length >> 1], [mejor] = UNIDADES.map(([a, b]) => ({ a, b, d: distancia(cerca, { lat: m.lat * a, lon: m.lon * b }) })).sort((x, y) => x.d - y.d);
    if (!(mejor.d < LEJOS_M)) throw new Error('el archivo del Dragy es de otro sitio, a ' + Math.round(mejor.d / 1000) + ' km');
    let ultima = -Infinity;
    return crudas.filter((p) => { const nueva = p.t > ultima; if (nueva) ultima = p.t; return nueva; }).map((p) => Object.assign({}, p, { lat: p.lat * mejor.a, lon: p.lon * mejor.b }));
}

/* ---------------- encajar los dos recorridos ---------------- */
/** Dónde estaba en t, entre dos posiciones seguidas; null si ahí no hay. */
function enHora(lista, t) {
    let a = 0, b = lista.length - 1;
    if (!(t >= lista[a].t && t <= lista[b].t)) return null;
    while (b - a > 1) { const m = (a + b) >> 1; if (lista[m].t <= t) a = m; else b = m; }
    const p = lista[a], q = lista[b], f = (t - p.t) / (q.t - p.t);
    return q.t - p.t > HUECO_MS ? null : { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f };
}

/** Cuánto va adelantado el reloj del Dragy, en ms: con lo que los dos están en el mismo sitio a la vez. */
function encaja(coche, dragy) {
    const anda = coche.filter((p) => p.v > ANDANDO), cada = Math.max(1, anda.length / MUESTRA), muestra = anda.filter((p, i) => Math.floor(i / cada) !== Math.floor((i - 1) / cada));
    const lejos = (mas) => {
        const d = [];
        muestra.forEach((p) => { const q = enHora(dragy, p.t + mas); if (q) d.push(Math.hypot(p.x - q.x, p.y - q.y)); });
        return d.length < Math.max(2, PARTE * muestra.length) ? Infinity : percentil(d, 0.5);
    };
    const mejor = (lista) => lista.map((mas) => ({ mas, d: lejos(mas) })).sort((a, b) => a.d - b.d);
    const entre = (a, b, paso) => Array.from({ length: Math.max(0, Math.floor((b - a) / paso) + 1) }, (x, i) => a + i * paso);
    const [enPunto] = mejor(entre(-2000, 2000, FINO_MS));
    if (enPunto.d < ENCAJA_M) return enPunto.mas;
    // un reloj en hora local, o en la del GPS: se prueba todo lo que deje a los dos grabando a la vez
    const gordo = mejor(entre(dragy[0].t - coche[coche.length - 1].t, dragy[dragy.length - 1].t - coche[0].t, PASO_MS)).slice(0, MEJORES);
    const [fino] = mejor(gordo.reduce((r, g) => r.concat(entre(g.mas - PASO_MS, g.mas + PASO_MS, FINO_MS)), []));
    if (!fino || !(fino.d < ENCAJA_M)) throw new Error('los dos recorridos no coinciden: no son la misma tanda, o el Dragy grabó menos de la mitad');
    return fino.mas;
}

/** Lo que se separan en cada posición del coche, a lo largo (el coche por delante) y a los lados. */
function separados(coche, dragy, mas) {
    return coche.filter((p) => p.v > ANDANDO).map((p) => {
        const q = enHora(dragy, p.t + mas), a = enHora(dragy, p.t + mas - 200), b = enHora(dragy, p.t + mas + 200);
        if (!q || !a || !b) return null;
        const h = rumbo(a, b), dx = p.x - q.x, dy = p.y - q.y;
        return { v: p.v, largo: dx * Math.cos(h) + dy * Math.sin(h), lado: dy * Math.cos(h) - dx * Math.sin(h) };
    }).filter((s) => s && Math.abs(s.largo) < RARO_M && Math.abs(s.lado) < RARO_M);
}

/** Reparte lo que se separan a lo largo entre reloj (crece con la velocidad) y sitio (siempre igual). */
function reparte(s) {
    const media = (f) => s.reduce((r, x) => r + f(x), 0) / s.length, v = media((x) => x.v), l = media((x) => x.largo);
    const vv = media((x) => (x.v - v) * (x.v - v)), ms = vv > 1 ? media((x) => (x.v - v) * (x.largo - l)) / vv : l / v;
    return { ms: ms * 1000, metros: l - ms * v };
}

/* ---------------- las vueltas ---------------- */
/** Cuándo pasó el Dragy por la línea que cruza el recorrido en q, cerca de t; null si no se le ve pasar. */
function paso(dragy, meta, t) {
    const ux = Math.cos(meta.rumbo), uy = Math.sin(meta.rumbo), veces = [];
    const falta = (p) => (p.x - meta.x) * ux + (p.y - meta.y) * uy, lado = (p) => (p.y - meta.y) * ux - (p.x - meta.x) * uy;
    dragy.forEach((b, i) => {
        const a = dragy[i - 1];
        if (!a || Math.abs(b.t - t) > META_MS || b.t - a.t > HUECO_MS || !(falta(a) < 0 && falta(b) >= 0) || Math.abs(lado(b)) > META_M) return;
        // en 40 ms se avanza tan poco que el temblor tuerce el rumbo: se mira en un segundo entero
        const antes = enHora(dragy, b.t - RUMBO_MS), luego = enHora(dragy, b.t + RUMBO_MS);
        if (antes && luego && girar(rumbo(antes, luego), meta.rumbo) < GIRO_META) veces.push(a.t + (b.t - a.t) * falta(a) / (falta(a) - falta(b)));
    });
    return veces.length ? veces.sort((a, b) => Math.abs(a - t) - Math.abs(b - t))[0] : null;
}

/** La línea de meta en esa fila del coche: por ahí, y de través a como iba. */
function metaEn(coche, q) {
    const a = coche.filter((p) => p.t < q.t - 1).pop() || q, b = coche.find((p) => p.t > q.t + 1) || q;
    return { x: q.x, y: q.y, rumbo: rumbo(a, b) };
}

/** csv: el texto de la sesión; vbo: el del Dragy. Las vueltas llevan app y dragy en ms; dragy es null si no se puede medir. */
function compara(csv, vbo) {
    const todas = filas(csv);
    if (!todas.length) throw new Error('la sesión del coche no tiene ninguna posición');
    const pl = plano({ lat: todas[0].lat, lon: todas[0].lon, rumbo: 0 }), enPlano = (p) => Object.assign({}, p, pl.xy(p));
    const coche = todas.map(enPlano), suyas = leeVbo(vbo, todas[0]).map(enPlano);
    const sinAfinar = encaja(coche, suyas), parte = reparte(separados(coche, suyas, sinAfinar)), reloj = sinAfinar + parte.ms;
    const dragy = suyas.map((p) => Object.assign({}, p, { t: p.t - reloj }));
    const s = separados(coche, dragy, 0), medio = percentil(s.map((x) => x.largo), 0.5);
    const vueltas = Array.from(new Set(coche.map((p) => p.n))).map((n) => {
        const suya = coche.filter((p) => p.n === n), [a, b] = [suya[0], suya[suya.length - 1]], [ta, tb] = [a, b].map((q) => paso(dragy, metaEn(coche, q), q.t));
        return { n, app: b.t - a.t, dragy: ta === null || tb === null ? null : tb - ta };
    });
    return {
        vueltas, reloj, delante: -parte.metros, cada: percentil(suyas.slice(1).map((p, i) => p.t - suyas[i].t), 0.5),
        largo: percentil(s.map((x) => Math.abs(x.largo - medio)), 0.5), lado: percentil(s.map((x) => Math.abs(x.lado)), 0.5),
    };
}

/* ---------------- escribirlo ---------------- */
const coma = (n, cifras) => n.toFixed(cifras).replace('.', ',');
const crono = (ms) => { const r = Math.round(ms), s = r % 60000; return Math.floor(r / 60000) + ':' + (s < 10000 ? '0' : '') + coma(s / 1000, 3); };
const conSigno = (ms) => (ms < 0 ? '-' : '+') + coma(Math.abs(Math.round(ms)) / 1000, 3);

function escribe(r) {
    const difs = r.vueltas.filter((v) => v.dragy !== null).map((v) => Math.abs(Math.round(v.app) - Math.round(v.dragy)));
    const lineas = ['Dragy: ' + Math.round(1000 / r.cada) + ' posiciones por segundo; su reloj va ' + conSigno(r.reloj) + ' s respecto al del coche.', '', 'Vuelta  M Race Chrono   Dragy Pro   Diferencia'];
    r.vueltas.forEach((v) => lineas.push(String(v.n).padStart(4) + crono(v.app).padStart(15) + (v.dragy === null ? 'no se ve' : crono(v.dragy)).padStart(14) + (v.dragy === null ? '' : conSigno(Math.round(v.app) - Math.round(v.dragy))).padStart(12)));
    if (difs.length) lineas.push('', 'Diferencia típica: ' + coma(percentil(difs, 0.5) / 1000, 3) + ' s; la mayor: ' + coma(Math.max(...difs) / 1000, 3) + ' s, en ' + difs.length + (difs.length === 1 ? ' vuelta.' : ' vueltas.'));
    lineas.push('Entre posiciones: ' + coma(r.largo, 1) + ' m a lo largo y ' + coma(r.lado, 1) + ' m a los lados (lo típico).');
    console.log(lineas.join('\n'));
}

if (require.main === module) {
    const [sesion, vbo] = process.argv.slice(2);
    try {
        if (!vbo) throw new Error('uso: node pruebas/compara.js sesion.csv dragy.vbo');
        escribe(compara(fs.readFileSync(sesion, 'utf8'), fs.readFileSync(vbo, 'utf8')));
    } catch (e) { console.error(e.message); process.exitCode = 1; }
}

module.exports = { leeVbo, compara };
