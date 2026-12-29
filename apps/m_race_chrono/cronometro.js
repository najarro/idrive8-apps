'use strict';
/**
 * cronometro.js - de posiciones a vueltas, para la meta de un circuito.
 *
 *   const c = new Cronometro({ circuito, reglas: NORMAL });
 *   c.posicion(fix)     cada posición; devuelve la vuelta que se cierra con ella, o null
 *   c.marca()           la vuelta en curso no contará: se ha perdido la señal
 *   c.enCurso           { desde, puntos } desde el último cruce, o null
 *   c.ultimoCruce       cuándo fue, o null
 *
 *   vuelta: { desde, ms, kmhMax, motivo, puntos }   motivo: null (vale), 'boxes' o 'senal'
 *
 * El pit lane puede pasar a 10 m de la pista y el GPS falla en unos cuantos: por la posición no se sabe si se ha entrado
 * en boxes. Se sabe por la velocidad.
 */
const { plano, conMetros, cruce, cuadra, HUECO_MS } = require('./geo');

// cruceKmh: más despacio no se cruza la meta (parado, el GPS baila) · lentoKmh durante lentoMs seguidos, o cruzar la meta
// por debajo de metaKmh: boxes
const NORMAL = Object.freeze({ cruceKmh: 20, lentoKmh: 20, lentoMs: 5000, metaKmh: 80 });
const PRUEBA = Object.freeze({ cruceKmh: 20, lentoKmh: 3, lentoMs: 30000, metaKmh: 0 });
const KMH = 3.6;
const MISMO_MS = 1;                          // la meta de un circuito aprendido es una de sus posiciones: no se apunta dos veces
const VUELTA_M = 200;                        // con menos metros no es una vuelta: es el GPS, que baila parado junto a la meta

class Cronometro {
    constructor(o) {
        this.reglas = o.reglas;
        this.plano = plano(o.circuito);
        this.anterior = null; this.lento = 0;           // ms seguidos despacio
        this.vuelta = null; this.ultimoCruce = null;
    }

    get enCurso() { return this.vuelta && { desde: this.vuelta.desde, puntos: this.vuelta.puntos }; }

    marca() { if (this.vuelta) this.vuelta.senal = true; }

    posicion(fix) {
        const a = this.anterior, b = Object.assign({ t: fix.t, v: fix.v, odo: fix.odo }, this.plano.xy(fix));
        if (a && b.t <= a.t) return null;
        this.anterior = b;
        if (!a) return null;
        const r = this.reglas, despacio = Math.max(a.v, b.v) * KMH < r.lentoKmh;
        this.lento = despacio ? this.lento + b.t - a.t : 0;
        if (this.vuelta && this.lento >= r.lentoMs) this.vuelta.boxes = true;
        const puede = Math.max(a.v, b.v) * KMH >= r.cruceKmh && !(this.vuelta && b.odo - this.vuelta.puntos[0].odo < VUELTA_M);
        const ms = puede ? cruce(a, b, this.plano.meta) : null;
        const cerrada = ms === null ? null : this._cruza(a, b, ms);
        if (this.vuelta && b.t - this.vuelta.desde >= MISMO_MS) this._apunta(b);
        return cerrada;
    }

    _apunta(q) {
        this.vuelta.puntos.push(Object.assign({}, q, { t: q.t - this.vuelta.desde }));
        this.vuelta.vMax = Math.max(this.vuelta.vMax, q.v);
    }

    /** Cierra la vuelta en la propia meta y abre la siguiente en el mismo instante. */
    _cruza(a, b, ms) {
        const { meta } = this.plano, lejos = (q) => q.x * Math.cos(meta.rumbo) + q.y * Math.sin(meta.rumbo), f = lejos(a) / (lejos(a) - lejos(b));
        const entre = (k, parte) => a[k] + (b[k] - a[k]) * parte;
        const q = { t: a.t + ms, x: entre('x', f), y: entre('y', f), v: entre('v', ms / (b.t - a.t)), odo: entre('odo', f) };
        // si los metros no salen con ese tiempo, los mensajes se han atascado: el instante del cruce no vale
        const creible = b.t - a.t <= HUECO_MS && cuadra(Math.hypot(b.x - a.x, b.y - a.y), (a.v + b.v) / 2, b.t - a.t);
        const boxes = q.v * KMH < this.reglas.metaKmh, senal = !creible, antes = this.vuelta;
        let cerrada = null;
        if (antes) {
            this._apunta(q);
            cerrada = {
                desde: antes.desde, ms: q.t - antes.desde, kmhMax: antes.vMax * KMH,
                motivo: antes.boxes || boxes ? 'boxes' : antes.senal || senal ? 'senal' : null, puntos: conMetros(antes.puntos),
            };
        }
        this.vuelta = { desde: q.t, puntos: [], vMax: 0, boxes, senal };
        this.ultimoCruce = q.t;
        this._apunta(q);
        return cerrada;
    }
}

module.exports = { Cronometro, NORMAL, PRUEBA };
