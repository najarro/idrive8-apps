'use strict';
/**
 * demo.js - una tanda inventada en Jarama para ver la app sin coche. Pasa por el mismo camino que las de verdad, pero con
 * su propio almacén, en memoria: no toca nada de lo guardado.
 *
 *   const d = new Demo(reloj);     al empezar ya lleva cuatro vueltas; new Demo(reloj, grabada), otra (pruebas/repite.js --demo)
 *   d.paso()                       lo que toque hasta ahora
 *   d.director  d.gps  d.almacen  d.reloj()
 *
 * datos/demo.json (lo hace tools/hace_demo.js): { abre: ms, vuelve: posición o null, fixes: [[ms, latitud, longitud, m/s, metros]] }.
 * Al llegar al final sigue desde «vuelve», que está en el mismo sitio de la pista: da vueltas sin fin.
 */
const path = require('path');
const datos = require('./kit/pack').open(path.join(__dirname, 'datos'));
const { Almacen } = require('./almacen');
const { Director } = require('./director');
const { lista } = require('./circuitos');

const SIN_MIRAR_MS = 5000, KMH = 3.6;        // si nadie la mira tanto tiempo, espera
const CALLADO = { info: () => undefined, warn: () => undefined };

class Demo {
    constructor(reloj, grabada) {
        this.grabada = grabada || datos.json('demo.json');
        this.fuera = reloj; this.pausa = 0; this.mirado = reloj();
        this.empieza = reloj() - this.grabada.abre;
        this.i = 0; this.ultima = null;
        this.almacen = new Almacen({ dir: null, log: CALLADO });
        this.director = new Director({
            almacen: this.almacen, circuitos: lista(), log: CALLADO,
            fecha: () => new Date(Date.now() - (this.ultima ? this.reloj() - this.ultima.llego : 0)),
            ajustes: { contraRecord: () => false, prueba: () => false, quitaPrueba: () => undefined },
        });
        this.gps = { estado: () => ({ senal: 'bien', kmh: this.ultima ? this.ultima.v * KMH : 0, enMarcha: true, fuente: 'demo' }) };
        this.paso();
    }

    /** El reloj de la demostración: se para con ella. */
    reloj() { return this.fuera() - this.pausa; }

    paso() {
        const t = this.fuera(), nada = t - this.mirado;
        if (nada > SIN_MIRAR_MS) this.pausa += nada;
        this.mirado = t;
        for (let f = this._fix(this.i); f && f.llego <= this.reloj(); f = this._fix(++this.i)) { this.ultima = f; this.director.fix(f); }
    }

    _fix(i) {
        const { fixes, vuelve } = this.grabada, z = fixes.length - 1;
        if (i > z && vuelve === null) return null;
        const largo = z - vuelve, veces = i < z || vuelve === null ? 0 : Math.floor((i - vuelve) / largo), k = veces ? vuelve + (i - vuelve) % largo : i;
        const [ms, lat, lon, v, metros] = fixes[k], t = this.empieza + ms + (veces && veces * (fixes[z][0] - fixes[vuelve][0]));
        return { t, llego: t, lat, lon, v, odo: metros + (veces && veces * (fixes[z][4] - fixes[vuelve][4])) };
    }
}

module.exports = { Demo };
