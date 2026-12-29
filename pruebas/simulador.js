'use strict';
/**
 * Un coche y un GPS inventados sobre trazados reales, siempre iguales para la misma semilla.
 *
 *   pista(id)                        el circuito, con la meta donde más se corre
 *   tanda(pista, o)                  { fixes, verdad, pasos }: lo que da el GPS y lo que pasó de verdad
 *       semilla, vueltas             vueltas enteras; empieza y acaba a media vuelta
 *       sale          0,3            en qué parte de la vuelta empieza
 *       variantes     [0, 1, ...]    trazado de cada vuelta; el último se repite
 *       ritmos        [1, 0.98]      ritmo de cada vuelta; sin él, ±2 % al azar
 *       boxes         [2]            vueltas que acaban en boxes: 240 s parado y carril a 55 km/h
 *       cortes        [[s, dura]]    segundos sin GPS
 *       hz 1, conHora true, reves false, t0 0
 *       tiembla 0,5, deriva 1        metros que baila cada posición, y cuánto de la deriva lenta lleva
 *   viaje(puntos, kmh, semilla, t0)  por carretera, de un punto a otro
 *   quieto(lugar, segundos, semilla, t0)
 *
 * Nada de esto está medido en un M2: 1,1 g de lado, 0,9 g frenando, 0,45 g acelerando y 230 km/h de punta; el GPS se va
 * despacio hasta 1,5 m y además tiembla 0,5 m; el cuentakilómetros se equivoca en un 0,5 %.
 */
const TRAZADOS = require('./datos/trazados.json');

const METROS = 111320, PASO = 5, PUNTA = 230 / 3.6, LADO = 10.8, FRENA = 8.8, ACELERA = 4.4;
const TRAZADA = 4, CARRIL = 14, CARRIL_KMH = 55, PARADA_S = 240, ANTES_BOX = 60, DESPUES_BOX = 50;
const ESCALA_ODO = 1.005, META_ANTES = 20, JUNTOS = 8;

/** Números al azar entre 0 y 1, siempre los mismos para esa semilla (mulberry32). */
function azar(semilla) {
    let a = semilla >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const campana = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

const plano = (origen) => {
    const k = METROS * Math.cos(origen.lat * Math.PI / 180);
    return { xy: (p) => ({ x: (p.lon - origen.lon) * k, y: (p.lat - origen.lat) * METROS }), latLon: (q) => ({ lat: origen.lat + q.y / METROS, lon: origen.lon + q.x / k }) };
};
const rumbo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const giro = (a, b) => { const d = Math.abs(a - b) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };

/** La velocidad que aguanta el coche en cada punto: primero por la curva, luego por lo que frena y acelera. */
function velocidades(r) {
    const n = r.length, v = r.map((q, i) => {
        const a = r[(i + n - 4) % n], b = r[(i + 4) % n];
        return Math.min(PUNTA, Math.sqrt(LADO * 4 * PASO / Math.max(giro(rumbo(a, q), rumbo(q, b)), 1e-4)));
    });
    for (let z = 0; z < 2 * n; z++) { const i = z % n, j = (i + 1) % n; v[j] = Math.min(v[j], Math.sqrt(v[i] * v[i] + 2 * ACELERA * PASO)); }
    for (let z = 2 * n; z > 0; z--) { const i = z % n, j = (i + n - 1) % n; v[j] = Math.min(v[j], Math.sqrt(v[i] * v[i] + 2 * FRENA * PASO)); }
    return v;
}

/** Un punto cada PASO metros sobre los del archivo, que van cada 10. */
function densa(puntos) {
    const r = [];
    puntos.forEach((a, i) => { const b = puntos[(i + 1) % puntos.length]; r.push(a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); });
    return r;
}

const hechas = {};
function pista(id) {
    if (hechas[id]) return hechas[id];
    const datos = TRAZADOS[id], p = plano({ lat: datos[0].puntos[0][0], lon: datos[0].puntos[0][1] });
    const variantes = datos.map((d) => { const r = densa(d.puntos.map(([lat, lon]) => p.xy({ lat, lon }))); return { r, v: velocidades(r), largo: d.largo }; });
    // la meta, en un sitio por el que pasen todas las variantes
    const comun = (q, i, r) => variantes.every((x) => x.r.some((z, j) => Math.hypot(z.x - q.x, z.y - q.y) < JUNTOS && giro(rumbo(z, x.r[(j + 1) % x.r.length]), rumbo(q, r[(i + 1) % r.length])) < 0.3));
    const a = variantes[0], n = a.r.length;
    let mejor = -1;
    a.r.forEach((q, i) => { const m = (i + n - META_ANTES) % n; if ((mejor < 0 || a.v[i] > a.v[(mejor + META_ANTES) % n]) && comun(a.r[m], m, a.r)) mejor = m; });
    const meta = a.r[mejor], h = rumbo(a.r[(mejor + n - 1) % n], a.r[(mejor + 1) % n]);
    variantes.forEach((x) => {
        x.meta = x.r.reduce((m, q, i) => (Math.hypot(q.x - meta.x, q.y - meta.y) < Math.hypot(x.r[m].x - meta.x, x.r[m].y - meta.y) ? i : m), 0);
    });
    const circuito = Object.assign({ id, nombre: id, rumbo: (450 - h * 180 / Math.PI) % 360, deLaLista: true, prueba: false }, p.latLon(meta));
    hechas[id] = { id, largo: a.largo, variantes, circuito, latLon: p.latLon, xy: p.xy };
    return hechas[id];
}

/** La misma variante, rodada al revés. */
const alReves = (x) => { const r = x.r.slice().reverse(); return { r, v: velocidades(r), largo: x.largo, meta: r.length - 1 - x.meta }; };

/** El GPS: va escribiendo una posición cada 1/hz segundos con su error. */
function receptor(r, o, latLon) {
    const cada = 1 / (o.hz || 1), tiembla = o.tiembla === undefined ? 0.5 : o.tiembla, deriva = o.deriva === undefined ? 1 : o.deriva, cortes = o.cortes || [], t0 = o.t0 || 0, fixes = [];
    let sigue = cada * r(), bx = campana(r), by = campana(r), odo = 0, ultima = null;
    return {
        fixes,
        /** El coche va de a (en el segundo t) a b (en t + dt), a v m/s. */
        mueve(a, b, t, dt, v) {
            while (sigue <= t + dt) {
                const f = dt ? (sigue - t) / dt : 0, s = sigue;
                bx += 0.15 * Math.sqrt(cada) * campana(r) - 0.01 * cada * bx; by += 0.15 * Math.sqrt(cada) * campana(r) - 0.01 * cada * by;
                const q = latLon({ x: a.x + (b.x - a.x) * f + deriva * bx + tiembla * campana(r), y: a.y + (b.y - a.y) * f + deriva * by + tiembla * campana(r) });
                if (ultima) odo += (ultima.v + v) / 2 * (s - ultima.s) * ESCALA_ODO;
                ultima = { v, s };
                const t1 = t0 + s * 1000 + (o.conHora === false ? 100 * (r() - 0.5) : 0);
                if (!cortes.some(([c, dura]) => s > c && s < c + dura)) fixes.push({ t: t1, lat: q.lat, lon: q.lon, v, odo, llego: t1 });
                sigue += cada;
            }
        },
    };
}

function tanda(p, o) {
    const r = azar(o.semilla), gps = receptor(r, o, p.latLon), t0 = o.t0 || 0, boxes = o.boxes || [], elige = o.variantes || [0];
    const variantes = o.reves ? p.variantes.map(alReves) : p.variantes, de = (vuelta) => variantes[elige[Math.min(Math.max(vuelta, 1), elige.length) - 1]];
    const lado = r() < 0.5 ? 1 : -1, para = Math.round(60 * (r() - 0.5)), cruces = [], pasos = [];
    let x = de(1), n = x.r.length, vuelta = 0, t = 0, ritmo = 1, fase = 6 * r(), i = (x.meta + Math.floor(n * (o.sale === undefined ? 0.3 : o.sale))) % n;
    const fin = () => vuelta > o.vueltas && (i - x.meta + n) % n >= 0.3 * n;
    const sitio = (k, aparta) => { const a = x.r[(k + n - 1) % n], b = x.r[(k + 1) % n], h = rumbo(a, b), q = x.r[k]; return { x: q.x - Math.sin(h) * aparta, y: q.y + Math.cos(h) * aparta }; };
    while (!fin()) {
        if (i === x.meta) {
            vuelta++; x = de(vuelta); n = x.r.length; i = x.meta; fase = 6 * r();
            ritmo = o.ritmos ? o.ritmos[Math.min(vuelta, o.ritmos.length) - 1] : 1 + 0.02 * campana(r);
            cruces.push(t);
        }
        const D = (i - x.meta + n) % n, entra = boxes.indexOf(vuelta) >= 0 && D > n - ANTES_BOX, sale = boxes.indexOf(vuelta - 1) >= 0 && D < DESPUES_BOX, enBox = entra || sale;
        const v = enBox ? Math.min(x.v[i] * ritmo, CARRIL_KMH / 3.6) : x.v[i] * ritmo, aparta = enBox ? lado * CARRIL : TRAZADA * Math.sin(D / n * 18 + fase);
        const a = sitio(i, aparta), b = sitio((i + 1) % n, aparta);
        if (enBox && D === (n + para) % n) { gps.mueve(a, a, t, PARADA_S, 0); t += PARADA_S; }
        pasos.push({ t: t0 + t * 1000, D, vuelta });
        gps.mueve(a, b, t, PASO / v, v);
        t += PASO / v; i = (i + 1) % n;
    }
    const verdad = cruces.slice(1).map((c, k) => ({ desde: t0 + cruces[k] * 1000, ms: (c - cruces[k]) * 1000, boxes: boxes.indexOf(k + 1) >= 0 || boxes.indexOf(k) >= 0 }));
    return { fixes: gps.fixes, verdad, pasos };
}

function viaje(puntos, kmh, semilla, t0) {
    const p = plano(puntos[0]), gps = receptor(azar(semilla), { t0 }, p.latLon), v = kmh / 3.6, q = puntos.map(p.xy);
    let t = 0;
    q.slice(1).forEach((b, i) => { const a = q[i], dt = Math.hypot(b.x - a.x, b.y - a.y) / v; gps.mueve(a, b, t, dt, v); t += dt; });
    return gps.fixes;
}

function quieto(lugar, segundos, semilla, t0) {
    const gps = receptor(azar(semilla), { t0 }, plano(lugar).latLon), aqui = { x: 0, y: 0 };
    gps.mueve(aqui, aqui, 0, segundos, 0);
    return gps.fixes;
}

module.exports = { azar, pista, tanda, viaje, quieto, CIRCUITOS: Object.keys(TRAZADOS) };
