'use strict';
/**
 * directo.js - cuánto se gana o se pierde ahora mismo contra una vuelta de referencia.
 *
 *   const d = new Directo(referencia);     una por vuelta
 *   d.posicion(punto)       cada punto de la vuelta en curso, empezando por el de la meta
 *   d.diferencia(t, v)      ms en el instante t, yendo a v m/s; negativo: ganando; null: no se sabe
 *   d.parciales()           lo que se tardó en cada sector ya acabado: [ms | null, ms | null, null]
 *   sectores(vuelta, ref)   los tres de una vuelta cerrada, o null
 *
 * Los sectores son tres tercios de la referencia, no los oficiales. El coche se sigue sobre la referencia solo hacia
 * delante: así dos rectas que van juntas no se confunden.
 */
const { sobre, tiempoHasta, HUECO_MS, IGUAL_M } = require('./geo');

const ATRAS_M = 30, DELANTE_M = 100, DELANTE_ODO = 1.5, SECTORES = 3;

class Directo {
    constructor(referencia) {
        this.linea = referencia.puntos;
        this.largo = this.linea[this.linea.length - 1].s;
        this.ultimo = null; this.fuera = false;
        this.pasos = [];                                 // cuándo se acabó cada sector, desde el principio de la vuelta
    }

    posicion(punto) {
        const u = this.ultimo, desde = u ? u.s : 0, hizo = u ? punto.odo - u.odo : 0;
        const { d, s } = sobre(punto, this.linea, desde - ATRAS_M, desde + DELANTE_M + DELANTE_ODO * hizo);
        this.fuera = d > IGUAL_M;
        if (this.fuera) return;
        const ahora = { s, t: punto.t, v: punto.v, odo: punto.odo };
        if (u) this._parte(u, ahora);
        this.ultimo = ahora;
    }

    diferencia(t, v) {
        const u = this.ultimo;
        if (!u || this.fuera || t - u.t > HUECO_MS) return null;
        return t - this._referencia(Math.min(this.largo, u.s + v * (t - u.t) / 1000));
    }

    parciales() {
        return Array.from({ length: SECTORES }, (_, i) => (i < this.pasos.length ? this.pasos[i] - (i ? this.pasos[i - 1] : 0) : null));
    }

    /** Lo que llevaba la referencia en el metro s. */
    _referencia(s) {
        const j = Math.max(1, this.linea.findIndex((p) => p.s >= s)), a = this.linea[j - 1], b = this.linea[j];
        return a.t + (b.s > a.s ? tiempoHasta(a, b, (s - a.s) / (b.s - a.s)) : 0);
    }

    /** Apunta los finales de sector que quedan entre dos posiciones; el último lo da la meta, no esto. */
    _parte(a, b) {
        while (this.pasos.length < SECTORES - 1) {
            const fin = this.largo * (this.pasos.length + 1) / SECTORES;
            if (b.s < fin) return;
            this.pasos.push(a.t + tiempoHasta(a, b, Math.max(0, (fin - a.s) / (b.s - a.s))));
        }
    }
}

function sectores(vuelta, referencia) {
    const d = new Directo(referencia);
    vuelta.puntos.forEach((p) => d.posicion(p));
    const [a, b] = d.parciales();
    return b === null ? null : [a, b, vuelta.ms - a - b];
}

module.exports = { Directo, sectores };
