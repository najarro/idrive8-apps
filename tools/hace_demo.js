'use strict';
/**
 * Hace apps/m_race_chrono/datos/demo.json: una tanda inventada en Jarama, con el coche y el GPS de pruebas/simulador.js.
 *
 *   node tools/hace_demo.js
 *
 * Son nueve vueltas y para en boxes al acabar la segunda. Con esta semilla el GPS no ve la meta desde boxes, así que la
 * segunda y la tercera salen juntas como «Boxes». La app la abre en la sexta (para ella, la quinta) y desde ahí repite
 * de la sexta a la novena.
 */
const fs = require('fs');
const path = require('path');
const { pista, tanda } = require('../pruebas/simulador');
const { paraDemo } = require('../pruebas/repite');

const SEMILLA = 2, RITMOS = [0.965, 0.985, 0.985, 0.97, 0.98, 0.99, 0.978, 1, 0.985], BOXES = [2], ABRE_MS = 45000;
const REPITE = [6, 9], MARGEN_MS = 15000;                    // las dos vueltas que se empalman, lejos de la meta

const p = pista('jarama'), t = tanda(p, { semilla: SEMILLA, vueltas: RITMOS.length, sale: 0.85, ritmos: RITMOS, boxes: BOXES }), empieza = t.fixes[0].t;
const cruce = (n) => t.verdad[n - 1].desde, dentro = (n) => t.fixes.filter((f) => f.t > cruce(n) + MARGEN_MS && f.t < cruce(n) + 60000);
// las dos posiciones más parecidas, una de cada vuelta: ahí el empalme no se nota
const parecido = (a, b) => { const q = p.xy(a), r = p.xy(b); return Math.hypot(q.x - r.x, q.y - r.y) + Math.abs(a.v - b.v); };
const [a, b] = dentro(REPITE[0]).reduce((m, f) => dentro(REPITE[1]).reduce((n, g) => (!n || parecido(f, g) < parecido(n[0], n[1]) ? [f, g] : n), m), null);

const fixes = t.fixes.filter((f) => f.t <= b.t), datos = Object.assign(paraDemo(fixes), { abre: Math.round(cruce(REPITE[0]) + ABRE_MS - empieza), vuelve: t.fixes.indexOf(a) });
fs.writeFileSync(path.join(__dirname, '..', 'apps', 'm_race_chrono', 'datos', 'demo.json'), JSON.stringify(datos) + '\n');
console.log(fixes.length + ' posiciones; se repite a ' + parecido(a, b).toFixed(1) + ' (metros + m/s) de donde acaba');
