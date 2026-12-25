'use strict';
/**
 * geo.js - las cuentas sobre el terreno: metros, cruce de meta y si dos recorridos son el mismo.
 *
 *   plano(circuito)              { xy(lugar), latLon(punto), meta }: metros al este y al norte de su meta
 *   distancia(a, b)              metros entre dos lugares { lat, lon }
 *   conMetros(puntos)            los mismos, cada uno con s: metros recorridos hasta él
 *   aligera(puntos)              uno cada 10 m o más: para comparar basta
 *   cruce(a, b, meta)            ms desde a hasta la meta, o null si no la cruza
 *   cuadra(metros, v, ms)        ¿se hacen esos metros en ese tiempo, a esa velocidad media?
 *   sobre(p, linea, desde, hasta)  { d, s }: a cuánto queda p de la línea y en qué metro; se puede buscar solo en un trozo
 *   coincide(a, b)               ¿son la misma vuelta? Aguanta trozos sin señal
 *
 * En los circuitos el rumbo va en grados de brújula (0 norte, 90 este); aquí dentro, en radianes desde el este.
 */
const METROS = 111320;                       // por grado de latitud
const HUECO_MS = 3000;                       // más tiempo entre dos posiciones: falta señal
const IGUAL_M = 20, CERCA_META_M = 15, GIRO_META = 0.8;
const CADA_M = 10, ODO_M = 15, ODO_PARTE = 0.05, CUADRA_M = 10;

const radianes = (grados) => grados * Math.PI / 180;
const rumbo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const brujula = (angulo) => ((450 - angulo * 180 / Math.PI) % 360 + 360) % 360;
/** Lo que se separan dos rumbos, de 0 a π. */
const girar = (a, b) => { const d = Math.abs(a - b) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };

function plano(circuito) {
    const k = METROS * Math.cos(radianes(circuito.lat));
    return {
        xy: (p) => ({ x: (p.lon - circuito.lon) * k, y: (p.lat - circuito.lat) * METROS }),
        latLon: (q) => ({ lat: circuito.lat + q.y / METROS, lon: circuito.lon + q.x / k }),
        meta: { x: 0, y: 0, rumbo: radianes(90 - (circuito.rumbo || 0)) },
    };
}

function distancia(a, b) {
    return Math.hypot((b.lat - a.lat) * METROS, (b.lon - a.lon) * METROS * Math.cos(radianes((a.lat + b.lat) / 2)));
}

function conMetros(puntos) {
    let s = 0;
    return puntos.map((p, i) => {
        if (i) s += Math.hypot(p.x - puntos[i - 1].x, p.y - puntos[i - 1].y);
        return Object.assign({}, p, { s });
    });
}

function aligera(puntos) {
    let ultimo = -Infinity;
    return puntos.filter((p, i) => {
        if (i < puntos.length - 1 && p.s - ultimo < CADA_M) return false;
        ultimo = p.s;
        return true;
    });
}

/** Entre las dos posiciones acelera por igual, de a.v a b.v. */
function cruce(a, b, meta) {
    const ux = Math.cos(meta.rumbo), uy = Math.sin(meta.rumbo);
    const da = (a.x - meta.x) * ux + (a.y - meta.y) * uy, db = (b.x - meta.x) * ux + (b.y - meta.y) * uy;
    if (!(da < 0 && db >= 0) || girar(rumbo(a, b), meta.rumbo) > GIRO_META) return null;
    const f = -da / (db - da), lado = (a.y + (b.y - a.y) * f - meta.y) * ux - (a.x + (b.x - a.x) * f - meta.x) * uy;
    return Math.abs(lado) > CERCA_META_M ? null : tiempoHasta(a, b, f);
}

/** ms desde a hasta recorrer esa parte (0 a 1) del camino a b. */
function tiempoHasta(a, b, parte) {
    const T = b.t - a.t, media = (a.v + b.v) / 2;
    if (!(media > 0)) return parte * T;
    // con r = parte del tiempo: recorrido(r) = (a.v r + (b.v - a.v) r² / 2) / media
    const A = (b.v - a.v) / 2, C = -parte * media;
    return T * (Math.abs(A) < 1e-9 ? parte : (-a.v + Math.sqrt(Math.max(0, a.v * a.v - 4 * A * C))) / (2 * A));
}

const cuadra = (metros, v, ms) => Math.abs(metros - v * ms / 1000) <= CUADRA_M + ODO_PARTE * metros;

function sobre(p, linea, desde, hasta) {
    let mejor = { d: Infinity, s: 0 };
    for (let j = 1; j < linea.length; j++) {
        const a = linea[j - 1], b = linea[j];
        if (b.s < desde || a.s > hasta) continue;
        const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
        const f = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
        const d = Math.hypot(p.x - a.x - f * dx, p.y - a.y - f * dy);
        if (d < mejor.d) mejor = { d, s: a.s + f * (b.s - a.s) };
    }
    return mejor;
}

/** Los trozos de b que a no vio por falta de señal; null si no cuadran con el cuentakilómetros. */
function tapados(a, b) {
    const trozos = [];
    for (let j = 1; j < a.length; j++) {
        if (a[j].t - a[j - 1].t <= HUECO_MS) continue;
        const u = sobre(a[j - 1], b).s, v = sobre(a[j], b).s, hizo = a[j].odo - a[j - 1].odo;
        if (Math.abs(v - u - hizo) > ODO_M + ODO_PARTE * hizo) return null;
        trozos.push([u, v]);
    }
    return trozos;
}

/** El segundo punto que más se aparta: uno suelto puede ser un salto del GPS. */
function separacion(a, b, sinMirar) {
    const d = a.filter((p) => !sinMirar.some(([u, v]) => p.s > u && p.s < v)).map((p) => sobre(p, b).d).sort((x, y) => y - x);
    return d.length > 1 ? d[1] : 0;
}

function coincide(a, b) {
    const deA = tapados(a, b), deB = tapados(b, a);
    return !!deA && !!deB && separacion(b, a, deA) < IGUAL_M && separacion(a, b, deB) < IGUAL_M;
}

module.exports = { plano, distancia, conMetros, aligera, cruce, cuadra, tiempoHasta, sobre, coincide, rumbo, brujula, girar, HUECO_MS, IGUAL_M };
