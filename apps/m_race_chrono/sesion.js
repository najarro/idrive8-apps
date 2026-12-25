'use strict';
/**
 * sesion.js - las vueltas de una tanda: las juzga, las guarda y las compara.
 *
 *   const s = new Sesion({ almacen, circuito, prueba, empezo, cruce, contraRecord });
 *       empezo: la fecha (ms) del primer cruce de meta; cruce: el mismo momento en el reloj de las posiciones
 *   s.empiezaVuelta()          elige con qué se compara la que empieza
 *   s.sigue(puntos)            los de la vuelta en curso, según llegan
 *   s.cierraVuelta(v, llego)   una vuelta del cronómetro
 *   s.cierra()                 se acabó; sin ninguna vuelta no queda nada
 *   s.vivo(ms, v)              { dif, contra, sectores } en ese momento de la vuelta
 *   resumen(almacen, circuito, { dia, prueba, enCurso })    { trazado, hoy, record }
 *
 * Si hay una sesión abierta de hace poco en el mismo circuito, sigue esa: la app se ha cerrado a mitad de tanda.
 */
const { plano, conMetros } = require('./geo');
const { Trazados } = require('./trazados');
const { Directo, sectores } = require('./directo');
const { mejorVuelta, cuenta } = require('./almacen');

const SIN_CRUZAR_MS = 2 * 3600000;           // tanto tiempo sin pasar por la meta: la sesión se ha acabado
const SIN_SECTORES = Object.freeze([0, 1, 2].map(() => Object.freeze({ ms: null, dif: null })));

const dos = (n) => (n < 10 ? '0' : '') + n;
const diaDe = (fecha) => fecha.getFullYear() + '-' + dos(fecha.getMonth() + 1) + '-' + dos(fecha.getDate());
const idDe = (fecha) => diaDe(fecha).replace(/-/g, '') + '-' + [fecha.getHours(), fecha.getMinutes(), fecha.getSeconds()].map(dos).join('');

const acabo = (s) => s.vueltas.reduce((m, v) => Math.max(m, s.empezada + v.desde + v.ms), s.empezada);
const con = (objeto, cambios) => Object.assign({}, objeto, cambios);

/** En qué trazado se rueda (el de la última vuelta buena) y sus mejores vueltas, { ms, sesion, n } o null. */
function resumen(almacen, circuito, o) {
    const esta = (s) => s.id === o.enCurso, vale = (v, s) => cuenta(v) || (esta(s) && !v.motivo);
    const suyas = almacen.sesiones().filter((s) => (o.prueba ? esta(s) : s.circuito === circuito.id && !s.prueba)), hoy = suyas.filter((s) => s.dia === o.dia);
    const ultima = (sesiones, sirve) => sesiones.reduce((r, s) => r || s.vueltas.slice().reverse().filter((v) => sirve(v, s))[0], undefined);
    // una vuelta por confirmar solo sirve de referencia mientras no haya otra cosa hoy
    const v = ultima(hoy, cuenta) || ultima(hoy, vale) || ultima(suyas, cuenta);
    if (!v) return { trazado: null, hoy: null, record: null };
    return { trazado: v.trazado, hoy: mejorVuelta(hoy, v.trazado, vale), record: o.prueba ? null : mejorVuelta(suyas, v.trazado) };
}

class Sesion {
    constructor(o) {
        this.almacen = o.almacen; this.circuito = o.circuito; this.contraRecord = o.contraRecord;
        this.plano = plano(o.circuito);
        const fecha = new Date(o.empezo), abiertas = o.almacen.sesiones().filter((s) => !s.cerrada);
        const sigue = abiertas.filter((s) => s.circuito === o.circuito.id && s.prueba === o.prueba && Math.abs(o.empezo - acabo(s)) < SIN_CRUZAR_MS)[0];
        abiertas.filter((s) => s !== sigue).forEach((s) => o.almacen.guardaSesion(con(s, { cerrada: true })));
        const datos = sigue || { id: this._idLibre(idDe(fecha)), circuito: o.circuito.id, empezada: o.empezo, dia: diaDe(fecha), prueba: o.prueba, cerrada: false, vueltas: [] };
        this.cero = o.cruce - (o.empezo - datos.empezada);           // el principio de la sesión, en el reloj de las posiciones
        this.ref = null; this.directo = null; this.vistos = 0; this.cerrada = null;
        this._toma(datos);
    }

    _idLibre(id) { return this.almacen.sesiones().some((s) => s.id === id) ? this._idLibre(id + '-2') : id; }

    /** Parte de unas vueltas ya guardadas: hay que volver a mirar de qué trazado es cada una. */
    _toma(datos) {
        this.guardada = datos;
        this.puntos = {};                                            // los recorridos de esta sesión, por si no se pueden guardar
        this.trazados = new Trazados(this.almacen.trazados(this.circuito));
        this.datos = datos.vueltas.filter((v) => !v.motivo).reduce((d, v) => {
            const puntos = this._puntos(datos.id, v.n);
            return puntos ? this._juzgada(d, v, this.trazados.juzga({ motivo: null, puntos }, v.n)) : d;
        }, datos);
    }

    /** La sesión con esa vuelta ya juzgada, y con la que esa confirma. */
    _juzgada(datos, v, juicio) {
        const nueva = con(v, { trazado: juicio.trazado, porConfirmar: juicio.porConfirmar });
        const otras = datos.vueltas.filter((x) => x.n !== v.n).map((x) => (x.n === juicio.confirma ? con(x, { porConfirmar: false }) : x));
        return con(datos, { vueltas: otras.concat(nueva).sort((a, b) => a.n - b.n) });
    }

    /** Otro proceso ha podido llevar la sesión un rato: se sigue desde lo último que haya guardado. */
    _alDia() {
        if (!this.almacen.mando()) return;
        const todas = this.almacen.sesiones(), abierta = todas.filter((x) => !x.cerrada && x.circuito === this.circuito.id && x.prueba === this.datos.prueba)[0];
        const s = abierta || todas.filter((x) => x.id === this.datos.id)[0];
        if (!s || s === this.guardada) return;
        this.cero += s.empezada - this.datos.empezada;
        this._toma(s);
    }

    _puntos(sesion, n) {
        if (sesion === this.guardada.id && this.puntos[n]) return this.puntos[n];
        const r = this.almacen.recorrido(sesion, n);
        return r && r.length > 1 ? conMetros(r.map((p) => Object.assign({ t: p.t, v: p.v, odo: p.odo }, this.plano.xy(p)))) : null;
    }

    resumen() { return resumen(this.almacen, this.circuito, { dia: this.datos.dia, prueba: this.datos.prueba, enCurso: this.datos.id }); }

    /* ---------- la vuelta en curso ---------- */
    empiezaVuelta() {
        const r = this.resumen(), orden = this.contraRecord() ? ['record', 'hoy'] : ['hoy', 'record'];
        this.ref = orden.reduce((ref, contra) => ref || this._referencia(r[contra], contra, r.trazado), null);
        this.directo = this.ref && new Directo(this.ref);
        this.vistos = 0;
    }

    _referencia(mejor, contra, trazado) {
        const puntos = mejor && this._puntos(mejor.sesion, mejor.n);
        if (!puntos) return null;
        const vuelta = { ms: mejor.ms, puntos };
        return Object.assign({ contra, trazado, sectores: sectores(vuelta, vuelta) }, vuelta);
    }

    sigue(puntos) {
        if (this.directo) puntos.slice(this.vistos).forEach((p) => this.directo.posicion(p));
        this.vistos = puntos.length;
    }

    vivo(ms, v) {
        if (!this.ref) return { dif: null, contra: null, sectores: SIN_SECTORES };
        return { dif: this.directo.diferencia(ms, v), contra: this.ref.contra, sectores: this._contra(this.directo.parciales()) };
    }

    _contra(tres) {
        const suyos = this.ref.sectores;
        return tres.map((ms, i) => ({ ms, dif: ms === null || !suyos ? null : ms - suyos[i] }));
    }

    /* ---------- al cruzar la meta ---------- */
    cierraVuelta(v, llego) {
        this._alDia();
        const n = this.datos.vueltas.reduce((m, x) => Math.max(m, x.n), 0) + 1, juicio = this.trazados.juzga(v, n);
        const igual = !!this.ref && !v.motivo && this.ref.trazado === juicio.trazado, suyos = igual ? sectores(v, this.ref) : null;
        const ms = Math.round(v.ms), a = suyos && Math.round(suyos[0]), b = suyos && Math.round(suyos[1]);
        const entrada = {
            n, desde: Math.round(v.desde - this.cero), ms, kmhMax: Math.round(v.kmhMax * 10) / 10, motivo: v.motivo,
            sectores: suyos && [a, b, ms - a - b],
        };
        this.datos = con(this._juzgada(this.datos, entrada, juicio), { cerrada: false });
        if (!v.motivo) this.puntos = con(this.puntos, { [n]: v.puntos });
        this.cerrada = { llego, ms, dif: igual ? v.ms - this.ref.ms : null, contra: igual ? this.ref.contra : null, motivo: v.motivo, aprox: v.motivo === 'senal', sectores: suyos ? this._contra(entrada.sectores) : SIN_SECTORES };
        this._guarda(n, v);
    }

    _guarda(n, v) {
        const { almacen, circuito, datos } = this;
        if (!circuito.deLaLista && !almacen.circuitos().some((c) => c.id === circuito.id)) almacen.guardaCircuito(circuito);
        almacen.guardaSesion(datos);
        this.guardada = datos;
        almacen.guardaRecorrido(datos.id, n, v.puntos.map((p) => Object.assign({ t: p.t, v: p.v, odo: p.odo }, this.plano.latLon(p))));
        if (datos.prueba || v.motivo) return;
        const suyas = almacen.sesiones().filter((s) => s.circuito === circuito.id && !s.prueba);
        almacen.guardaTrazados(circuito, this.trazados.confirmados().map((t) => con(t, { record: mejorVuelta(suyas, t.id) })).filter((t) => t.record));
    }

    cierra() {
        this._alDia();
        if (this.datos.vueltas.length && !this.datos.cerrada) this.almacen.guardaSesion(con(this.datos, { cerrada: true }));
    }
}

module.exports = { Sesion, resumen, diaDe, SIN_CRUZAR_MS, SIN_SECTORES };
