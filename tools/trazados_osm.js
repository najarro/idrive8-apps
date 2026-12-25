'use strict';
/**
 * Saca de OpenStreetMap el trazado de los circuitos, para las pruebas del cronómetro (pruebas/datos/trazados.json).
 * El coche no ejecuta esto.
 *
 *   node tools/trazados_osm.js <respuesta de Overpass, en JSON>
 *
 * La consulta (https://overpass-api.de/api/interpreter):
 *   [out:json][timeout:120];area["ISO3166-1"="ES"][admin_level=2]->.es;way["highway"="raceway"](area.es);out tags geom;
 *
 * Los datos son © colaboradores de OpenStreetMap, con licencia ODbL.
 */
const fs = require('fs');
const path = require('path');

const METROS = 111320, RADIO = 2500, PASO = 5, ESCRIBE_CADA = 2, SUAVIZA = 4, INTENTOS = 300000, TRAMOS_MAX = 40;
// en esos sitios también hay pistas de karts, tierra o radiocontrol, y caminos de servicio
const FUERA = /kart|motocross|\brc\b|radio|bmx|autocross|pit|box|entrada|salida|sortida|service|deslizante|gravel|ground|concrete|dirt|penalty/i;

// dónde está cada uno y cuánto miden sus vueltas; horario: si se rueda como las agujas del reloj, cuando el mapa no lo dice;
// pega: metros que puede haber entre el final de una vía y otra por la que sigue, si en el mapa no llegan a tocarse
const CIRCUITOS = {
    albacete: { lat: 39.0055, lon: -1.7956, largos: [3530, 2260] },
    almeria: { lat: 37.0886, lon: -2.2692, largos: [4025] },
    andalucia: { lat: 37.0905, lon: -2.2745, largos: [4945], radio: 700 },
    ascari: { lat: 36.8249, lon: -5.0833, largos: [5440, 4310] },
    barcelona: { lat: 41.57, lon: 2.261, largos: [4660, 4675, 3000] },
    calafat: { lat: 40.932, lon: 0.8395, largos: [3250], horario: true },
    cartagena: { lat: 37.6448, lon: -1.0355, largos: [3500, 3310], horario: true },
    castelloli: { lat: 41.591, lon: 1.6865, largos: [4130] },
    cheste: { lat: 39.4848, lon: -0.6285, largos: [4010, 3360], horario: false },
    guadix: { lat: 37.3998, lon: -3.073, largos: [2780, 1980], horario: true },
    jarama: { lat: 40.617, lon: -3.585, largos: [3910] },
    jerez: { lat: 36.708, lon: -6.034, largos: [4430, 4440] },
    kotarr: { lat: 41.7913, lon: -3.5835, largos: [1780] },
    monteblanco: { lat: 37.3588, lon: -6.5715, largos: [4430] },
    motorland: { lat: 41.0775, lon: -0.2, largos: [5340, 5080] },
    navarra: { lat: 42.559, lon: -2.168, largos: [3930, 2650], pega: 30 },
};

const entre = (a, b) => Math.hypot((a.lat - b.lat) * METROS, (a.lon - b.lon) * METROS * Math.cos(a.lat * Math.PI / 180));
const nudo = (p) => p.lat.toFixed(7) + ',' + p.lon.toFixed(7);

/** Lleva cada punta suelta al punto más cercano de otra vía, si está a menos de esos metros. */
function pega(vias, metros) {
    // de una en una, mirando las ya movidas: si no, dos puntas cercanas se cambiarían el sitio
    return vias.reduce((hechas, sinMover, n) => {
        const w = hechas[n], otros = hechas.filter((x) => x !== w).reduce((r, x) => r.concat(x.geometry), []), z = w.geometry.length - 1;
        const cerca = (p) => otros.reduce((m, q) => (entre(p, q) < entre(p, m) ? q : m), { lat: p.lat + metros / METROS, lon: p.lon });
        const mueve = (p) => { const q = cerca(p); return entre(p, q) < metros * 0.99 ? q : p; };
        const movida = Object.assign({}, w, { geometry: w.geometry.map((p, i) => (i === 0 || i === z ? mueve(p) : p)) });
        return hechas.map((x) => (x === w ? movida : x));
    }, vias);
}

/** Los trozos de pista entre cruces: { nudo: [{ hasta, trozo, puntos, libre }] }. libre: se puede rodar en los dos sentidos. */
function red(vias) {
    const usos = {}, grafo = {};
    vias.forEach((w) => w.geometry.forEach((p, i) => { usos[nudo(p)] = (usos[nudo(p)] || 0) + (i === 0 || i === w.geometry.length - 1 ? 2 : 1); }));
    const une = (desde, tramo) => { (grafo[desde] = grafo[desde] || []).push(tramo); };
    let trozo = 0;
    vias.forEach((w) => {
        const g = w.geometry, libre = !w.tags.oneway || w.tags.oneway === 'no';
        let empieza = 0, largo = 0;
        for (let i = 1; i < g.length; i++) {
            largo += entre(g[i], g[i - 1]);
            if (i !== g.length - 1 && usos[nudo(g[i])] <= 1) continue;
            const puntos = g.slice(empieza, i + 1), de = nudo(g[empieza]), a = nudo(g[i]);
            une(de, { hasta: a, trozo, largo, puntos, libre });
            if (libre) une(a, { hasta: de, trozo, largo, puntos: puntos.slice().reverse(), libre });
            trozo++; empieza = i; largo = 0;
        }
    });
    return grafo;
}

/** La vuelta cerrada que más se acerca a ese largo. */
function vuelta(grafo, quiero) {
    let mejor = null, intentos = 0;
    Object.keys(grafo).forEach((salida) => {
        const cola = [{ en: salida, largo: 0, tramos: [], pasados: [salida] }];
        while (cola.length && intentos++ < INTENTOS) {
            const c = cola.pop();
            (grafo[c.en] || []).filter((t) => !c.tramos.some((x) => x.trozo === t.trozo)).forEach((t) => {
                const largo = c.largo + t.largo, tramos = c.tramos.concat(t);
                if (t.hasta === salida) {
                    if (!mejor || Math.abs(largo - quiero) < Math.abs(mejor.largo - quiero)) mejor = { largo, tramos };
                } else if (c.pasados.indexOf(t.hasta) < 0 && c.pasados.length <= TRAMOS_MAX) {
                    cola.push({ en: t.hasta, largo, tramos, pasados: c.pasados.concat(t.hasta) });
                }
            });
        }
    });
    return mejor;
}

/** Un punto cada PASO metros, y las esquinas del mapa redondeadas. */
function suave(puntos) {
    let r = [], sobra = 0;
    puntos.forEach((a, i) => {
        const b = puntos[(i + 1) % puntos.length], l = Math.hypot(b.x - a.x, b.y - a.y);
        let s = sobra;
        for (; s < l; s += PASO) r.push({ x: a.x + (b.x - a.x) * s / l, y: a.y + (b.y - a.y) * s / l });
        sobra = s - l;
    });
    for (let z = 0; z < SUAVIZA; z++) {
        r = r.map((q, i) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length]; return { x: (a.x + 2 * q.x + b.x) / 4, y: (a.y + 2 * q.y + b.y) / 4 }; });
    }
    return r;
}

function trazado(vias, c, largo) {
    const cerca = vias.filter((w) => w.geometry.some((p) => entre(p, c) < (c.radio || RADIO)));
    const v = vuelta(red(c.pega ? pega(cerca, c.pega) : cerca), largo), k = METROS * Math.cos(c.lat * Math.PI / 180);
    if (!v) throw new Error('no hay ninguna vuelta cerrada');
    const enMetros = v.tramos.reduce((o, t) => o.concat(t.puntos.slice(0, -1)), []).map((q) => ({ x: (q.lon - c.lon) * k, y: (q.lat - c.lat) * METROS }));
    const area = enMetros.reduce((s, a, i) => { const b = enMetros[(i + 1) % enMetros.length]; return s + a.x * b.y - b.x * a.y; }, 0);
    const loDiceElMapa = !v.tramos.every((t) => t.libre), horario = loDiceElMapa || c.horario === undefined ? area < 0 : c.horario;
    const r = suave(horario === area < 0 ? enMetros : enMetros.reverse());
    return {
        largo: Math.round(v.largo), horario, loDiceElMapa,
        puntos: r.filter((q, i) => i % ESCRIBE_CADA === 0).map((q) => [Number((c.lat + q.y / METROS).toFixed(6)), Number((c.lon + q.x / k).toFixed(6))]),
    };
}

function main(archivo) {
    const vias = JSON.parse(fs.readFileSync(archivo, 'utf8')).elements
        .filter((e) => e.type === 'way' && e.geometry && !FUERA.test([e.tags.name, e.tags.sport, e.tags.raceway, e.tags.surface].join(' ')));
    const lineas = Object.keys(CIRCUITOS).map((id) => {
        const c = CIRCUITOS[id], variantes = c.largos.map((l) => trazado(vias, c, l));
        variantes.forEach((v) => console.log(id + ': ' + v.largo + ' m, ' + (v.horario ? 'horario' : 'antihorario') + (v.loDiceElMapa ? '' : ' (el mapa no dice el sentido)')));
        return JSON.stringify(id) + ':' + JSON.stringify(variantes.map((v) => ({ largo: v.largo, puntos: v.puntos })));
    });
    fs.writeFileSync(path.join(__dirname, '..', 'pruebas', 'datos', 'trazados.json'), '{\n' + lineas.join(',\n') + '\n}\n');
}

if (process.argv.length !== 3) { console.error('uso: node tools/trazados_osm.js <respuesta de Overpass>'); process.exit(1); }
main(process.argv[2]);
