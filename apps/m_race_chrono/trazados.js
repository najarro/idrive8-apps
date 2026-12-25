'use strict';
/**
 * trazados.js - qué trazado del circuito es cada vuelta, y si es una vuelta de verdad.
 *
 *   const t = new Trazados(conocidos);
 *   t.juzga(vuelta, n)    { trazado, porConfirmar, confirma }: confirma es la vuelta que esta da por buena al repetirla
 *   t.cierra()            las vueltas que nadie ha repetido
 *   t.confirmados()       los conocidos y los nuevos ya repetidos
 *
 * Un trazado nuevo no vale hasta la segunda vuelta igual: así una vuelta a medias, o entrar a la pista por otro sitio, no
 * deja un récord falso.
 */
const { coincide, aligera, HUECO_MS } = require('./geo');

const LARGO_IGUAL = 0.15;                    // dos vueltas seguidas sin ver la meta tienen la misma forma, pero el doble de largo

const largoDe = (puntos) => puntos[puntos.length - 1].odo - puntos[0].odo;
const conHuecos = (puntos) => puntos.some((p, i) => i > 0 && p.t - puntos[i - 1].t > HUECO_MS);
const enKm = (metros) => (metros / 1000).toFixed(1).replace('.', ',') + ' km';

/** El primer nombre que no esté cogido: «4,4 km», «4,4 km (2)»... */
function nombreLibre(nombre, cogidos) {
    let n = 1;
    const prueba = () => (n === 1 ? nombre : nombre + ' (' + n + ')');
    while (cogidos.indexOf(prueba()) >= 0) n++;
    return prueba();
}

class Trazados {
    constructor(conocidos) {
        this.lista = conocidos.map((t) => ({ datos: t, huecos: conHuecos(t.forma), pendiente: null }));
        this.siguiente = conocidos.reduce((m, t) => Math.max(m, Number(t.id.slice(1)) || 0), 0) + 1;
    }

    juzga(vuelta, n) {
        if (vuelta.motivo) return { trazado: null, porConfirmar: false, confirma: null };
        const largo = largoDe(vuelta.puntos), huecos = conHuecos(vuelta.puntos), forma = aligera(vuelta.puntos);
        const cual = this.lista.findIndex((x) => Math.abs(x.datos.largo - largo) < LARGO_IGUAL * x.datos.largo && coincide(forma, x.datos.forma));
        if (cual < 0) return this._nuevo({ largo, forma, huecos, n });
        const x = this.lista[cual], confirma = x.pendiente, mejor = x.huecos && !huecos;
        this._cambia(cual, {
            datos: Object.assign({}, x.datos, mejor ? { largo, forma } : null, confirma === null ? null : { nombre: this._nombre(x.datos.largo) }),
            huecos: x.huecos && huecos, pendiente: null,
        });
        return { trazado: x.datos.id, porConfirmar: false, confirma };
    }

    cierra() { return this.lista.filter((x) => x.pendiente !== null).map((x) => x.pendiente); }

    confirmados() { return this.lista.filter((x) => x.pendiente === null).map((x) => x.datos); }

    _nombre(largo) { return nombreLibre(enKm(largo), this.confirmados().map((t) => t.nombre)); }

    _cambia(cual, por) { this.lista = this.lista.map((x, i) => (i === cual ? por : x)); }

    _nuevo(o) {
        const id = 't' + this.siguiente++;
        this.lista = this.lista.concat({ datos: { id, nombre: '', largo: o.largo, forma: o.forma, record: null }, huecos: o.huecos, pendiente: o.n });
        return { trazado: id, porConfirmar: true, confirma: null };
    }
}

module.exports = { Trazados, enKm, nombreLibre };
