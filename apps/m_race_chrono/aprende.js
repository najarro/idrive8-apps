'use strict';
/**
 * aprende.js - descubre un circuito que no está en la lista: si se vuelve a pasar por el mismo sitio y en el mismo sentido,
 * se ha dado una vuelta.
 *
 *   const a = new Aprende(CONDICIONES);
 *   a.posicion(fix)     { lat, lon, rumbo, largo, radio } con la meta donde más se corre, o null
 *   a.recorrido()       las posiciones desde que empezó: sirven para contar las vueltas ya dadas
 *   a.olvida()          empieza de cero
 *
 * Solo cuenta el último paso por cada sitio. Si contara cualquiera anterior, dar tres vueltas a una rotonda parecería un circuito.
 */
const { plano, rumbo, brujula, girar } = require('./geo');

const CONDICIONES = Object.freeze({ minM: 800, seguidas: 5, cercaM: 15, kmh: 100, maxM: 25000, maxMs: 900000 });
const CONDICIONES_PRUEBA = Object.freeze(Object.assign({}, CONDICIONES, { kmh: 30 }));

const MAXIMO = 10000, SOBRA = 1000;          // posiciones guardadas; al llenarse se tiran las más viejas de golpe
const RECIENTE_M = 60, MISMO_RUMBO = 0.5, KMH = 3.6;

class Aprende {
    constructor(condiciones) { this.c = condiciones; this.olvida(); }

    olvida() { this.fixes = []; this.puntos = []; this.plano = null; this.racha = 0; }

    recorrido() { return this.fixes.slice(); }

    posicion(fix) {
        if (!this.plano) this.plano = plano({ lat: fix.lat, lon: fix.lon, rumbo: 0 });
        if (this.fixes.length >= MAXIMO) { this.fixes = this.fixes.slice(SOBRA); this.puntos = this.puntos.slice(SOBRA); }
        this.fixes.push(fix);
        this.puntos.push(this.plano.xy(fix));
        const antes = this._ultimoPaso();
        this.racha = antes > 0 ? this.racha + 1 : 0;
        return this.racha >= this.c.seguidas ? this._meta(antes) : null;
    }

    /** Dónde estaba la posición de hace una vuelta; 0 si esto no es una vuelta. */
    _ultimoPaso() {
        const { fixes, c } = this, i = fixes.length - 1, z = fixes[i];
        for (let j = i - 1; j >= 1; j--) {
            const metros = z.odo - fixes[j].odo;
            if (metros > c.maxM || z.t - fixes[j].t > c.maxMs) return 0;
            if (metros >= RECIENTE_M && this._pasa(i, j)) return metros >= c.minM ? j : 0;
        }
        return 0;
    }

    /** ¿Está la posición i sobre el tramo que acaba en j, yendo hacia el mismo lado? */
    _pasa(i, j) {
        const p = this.puntos[i], a = this.puntos[j - 1], b = this.puntos[j], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
        if (!l2) return false;
        const f = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
        if (f < -0.05 || f > 1.05) return false;                 // un poco de margen: en una curva cerrada quedan huecos entre tramos
        return Math.hypot(p.x - a.x - f * dx, p.y - a.y - f * dy) < this.c.cercaM && girar(rumbo(a, b), rumbo(this.puntos[i - 1], p)) < MISMO_RUMBO;
    }

    _meta(desde) {
        const { fixes, puntos } = this, i = fixes.length - 1;
        let m = desde;
        for (let k = desde; k < i; k++) if (fixes[k].v > fixes[m].v) m = k;
        if (fixes[m].v * KMH < this.c.kmh) return null;
        const radio = puntos.slice(desde).reduce((r, p) => Math.max(r, Math.hypot(p.x - puntos[m].x, p.y - puntos[m].y)), 0);
        return { lat: fixes[m].lat, lon: fixes[m].lon, rumbo: brujula(rumbo(puntos[m - 1], puntos[m])), largo: fixes[i].odo - fixes[desde].odo, radio: Math.round(radio) };
    }
}

module.exports = { Aprende, CONDICIONES, CONDICIONES_PRUEBA };
