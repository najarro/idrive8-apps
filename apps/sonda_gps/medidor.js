'use strict';
/**
 * medidor.js - cada cuánto llega algo.
 *
 *   const m = new Medidor();
 *   m.nuevo(t)     ha llegado uno, en el ms t de un reloj que solo avanza
 *   m.corte()      lo que pase hasta el siguiente no es un hueco (el coche parado, el servicio caído)
 *   m.datos()      { total, huecos, ritmo (por segundo), min, tipico, max (ms entre uno y otro) }; null si no se sabe
 */
const HUECOS = 600;         // los últimos: diez minutos a uno por segundo

class Medidor {
    constructor() { this.total = 0; this.ultimo = null; this.huecos = []; }

    nuevo(t) {
        this.total++;
        if (this.ultimo !== null) {
            this.huecos.push(t - this.ultimo);
            if (this.huecos.length > HUECOS) this.huecos.shift();
        }
        this.ultimo = t;
    }

    corte() { this.ultimo = null; }

    datos() {
        const h = this.huecos.slice().sort((a, b) => a - b), n = h.length, suma = h.reduce((a, b) => a + b, 0);
        if (!n) return { total: this.total, huecos: 0, ritmo: null, min: null, tipico: null, max: null };
        return { total: this.total, huecos: n, ritmo: suma > 0 ? n * 1000 / suma : null, min: h[0], tipico: h[n >> 1], max: h[n - 1] };
    }
}

module.exports = { Medidor };
