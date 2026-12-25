'use strict';
/**
 * almacen.js - lo que la app recuerda: sesiones, recorridos, trazados y circuitos aprendidos.
 *
 *   const a = new Almacen({ dir, log });       dir null: solo en memoria (demostración)
 *   a.sesiones()  a.guardaSesion(s)  a.terminaSesion(s)  a.borraSesion(id) -> { olvidado: nombre | null }
 *   a.trazados(circuito)  a.guardaTrazados(circuito, trazados)  a.nombreTrazado(circuito, id)
 *   a.circuitos()  a.guardaCircuito(c)         solo los aprendidos
 *   a.recorrido(sesion, n)  a.guardaRecorrido(sesion, n, puntos)     puntos: { t, lat, lon, v, odo }
 *   a.mando()                                  ¿es este proceso el que escribe?
 *
 * El coche puede tener la app abierta dos veces: la que arrancó con él y la de la pantalla. Solo escribe la última en arrancar;
 * si esa se cierra, la otra recupera el mando y vuelve a leerlo todo.
 */
const { Archivos } = require('./archivos');
const { plano, conMetros } = require('./geo');
const { revisa } = require('./circuitos');

const MAX_BYTES = 14 * 1024 * 1024;         // el coche da 20 MB a cada app, con su código y su registro dentro
const CARPETAS = ['', 'sesiones', 'trazados', 'recorridos'], MANDO = 'mando.json', CIRCUITOS = 'circuitos.json';

const esNumero = (x) => typeof x === 'number' && isFinite(x);
const esId = (x) => typeof x === 'string' && /^[a-z0-9-]+$/.test(x);
const redondo = (x, cifras) => Number(x.toFixed(cifras));

/** Los nombres de archivo salen de aquí: un id raro no puede llevar a otra carpeta. */
function id(x) { if (!esId(x)) throw new Error('identificador no válido: ' + x); return x; }
const deSesion = (s) => 'sesiones/' + id(s) + '.json';
const deTrazados = (c) => 'trazados/' + id(c.id) + '.json';
const deRecorrido = (s, n) => 'recorridos/' + id(s) + '-' + id(String(n)) + '.json';

/* Los puntos se guardan como listas de números, sin nombres: ocupan la tercera parte. */
const aLista = (p) => [redondo(p.t, 0), redondo(p.lat, 7), redondo(p.lon, 7), redondo(p.v, 2), redondo(p.odo, 1)];
const aPunto = (l) => ({ t: l[0], lat: l[1], lon: l[2], v: l[3], odo: l[4] });
const sonPuntos = (x) => Array.isArray(x) && x.every((l) => Array.isArray(l) && l.length === 5 && l.every(esNumero));

const esVuelta = (v) => !!v && [v.n, v.desde, v.ms, v.kmhMax].every(esNumero) && (v.sectores === null || (Array.isArray(v.sectores) && v.sectores.every(esNumero)));
const esSesion = (s) => !!s && esId(s.id) && esId(s.circuito) && esNumero(s.empezada) && typeof s.dia === 'string' && Array.isArray(s.vueltas) && s.vueltas.every(esVuelta);
const esRecord = (r) => r === null || (!!r && esNumero(r.ms) && esId(r.sesion) && esNumero(r.n));
const esTrazado = (t) => !!t && esId(t.id) && typeof t.nombre === 'string' && esNumero(t.largo) && sonPuntos(t.forma) && t.forma.length > 1 && esRecord(t.record);

/** ¿Vale para mejor vuelta y para récord? */
const cuenta = (v) => !v.motivo && !v.porConfirmar;

/** La vuelta más rápida de esas sesiones en ese trazado, de las que valgan: { ms, sesion, n }; null si no hay. */
function mejorVuelta(sesiones, trazado, vale) {
    return sesiones.reduce((mejor, s) => s.vueltas.reduce((m, v) => (
        v.trazado === trazado && (vale || cuenta)(v, s) && (!m || v.ms < m.ms) ? { ms: v.ms, sesion: s.id, n: v.n } : m), mejor), null);
}

class Almacen {
    constructor(o) {
        this.max = o.maxBytes || MAX_BYTES; this.pid = o.pid || process.pid; this.log = o.log;
        this.enDisco = !!o.dir;
        this.archivos = new Archivos(o.dir, o.log);
        this._carga();
        this.visto = this._quienManda();                 // de quién era el mando la última vez que se leyó todo
        if (this.enDisco) this.archivos.escribe(MANDO, { pid: this.pid });
    }

    _quienManda() {
        const m = this.enDisco ? this.archivos.lee(MANDO, (x) => !!x && esNumero(x.pid)) : null;
        return m && m.pid;
    }

    _carga() {
        const a = this.archivos;
        a.mira(CARPETAS);
        this.aprendidos = revisa(a.lee(CIRCUITOS, Array.isArray) || [], (m) => this.log.warn(m));
        this.lasSesiones = ordena(a.nombres('sesiones').map((n) => a.lee(n, esSesion)).filter(Boolean));
        this.losTrazados = a.nombres('trazados').reduce((r, n) => Object.assign({}, r, { [n]: a.lee(n, (x) => Array.isArray(x) && x.every(esTrazado)) || [] }), {});
    }

    mando() {
        if (!this.enDisco) return true;
        const pid = this._quienManda();
        if (pid === this.pid) return true;
        if (pid && vive(pid)) return false;
        // otro ha podido guardar cosas mientras tanto; si no ha habido otro (el disco no deja escribir), manda lo de memoria
        if (pid !== this.visto) { this._carga(); this.visto = pid; }
        return this.archivos.escribe(MANDO, { pid: this.pid });
    }

    _escribe(nombre, dato) { if (this.mando()) this.archivos.escribe(nombre, dato); }

    circuitos() { return this.aprendidos.slice(); }

    guardaCircuito(c) {
        id(c.id);
        const manda = this.mando();
        this.aprendidos = this.aprendidos.filter((x) => x.id !== c.id).concat(c);
        if (manda) this.archivos.escribe(CIRCUITOS, this.aprendidos);
    }

    sesiones() { return this.lasSesiones.slice(); }

    guardaSesion(s) {
        const nombre = deSesion(s.id), manda = this.mando();
        this.lasSesiones = ordena(this.lasSesiones.filter((x) => x.id !== s.id).concat(s));
        if (manda) this.archivos.escribe(nombre, s);
    }

    trazados(circuito) {
        const p = plano(circuito);
        return (this.losTrazados[deTrazados(circuito)] || []).map((t) => Object.assign({}, t, {
            forma: conMetros(t.forma.map((l) => { const q = aPunto(l); return Object.assign({ t: q.t, v: q.v, odo: q.odo }, p.xy(q)); })),
        }));
    }

    /** «5,3 km», o null si no se conoce. */
    nombreTrazado(circuito, cual) {
        const t = (this.losTrazados[deTrazados(circuito)] || []).filter((x) => x.id === cual)[0];
        return t ? t.nombre : null;
    }

    guardaTrazados(circuito, trazados) {
        const nombre = deTrazados(circuito), p = plano(circuito);
        this._ponTrazados(nombre, trazados.map((t) => Object.assign({}, t, { forma: t.forma.map((q) => aLista(Object.assign({}, q, p.latLon(q)))) })));
    }

    _ponTrazados(nombre, trazados) {
        const manda = this.mando();
        this.losTrazados = Object.assign({}, this.losTrazados, { [nombre]: trazados });
        if (!manda) return;
        if (trazados.length) this.archivos.escribe(nombre, trazados); else this.archivos.borra(nombre);
    }

    recorrido(sesion, n) {
        const l = this.archivos.lee(deRecorrido(sesion, n), sonPuntos);
        return l && l.map(aPunto);
    }

    guardaRecorrido(sesion, n, puntos) {
        this._escribe(deRecorrido(sesion, n), puntos.map(aLista));
        this._haceSitio();
    }

    /** Al pasar del límite se borran los recorridos más viejos; nunca una sesión ni el recorrido de un récord. */
    _haceSitio() {
        let total = this.archivos.total();
        if (total <= this.max || !this.mando()) return;
        const todos = Object.keys(this.losTrazados).reduce((r, k) => r.concat(this.losTrazados[k]), []);
        const records = todos.filter((t) => t.record).map((t) => deRecorrido(t.record.sesion, t.record.n));
        const orden = this.lasSesiones.map((s) => s.id).reverse(), partes = (n) => /^recorridos\/(.+)-(\d+)\.json$/.exec(n) || [n, '', '0'];
        const viejos = this.archivos.nombres('recorridos').filter((n) => records.indexOf(n) < 0).map((n) => ({ n, s: orden.indexOf(partes(n)[1]), v: Number(partes(n)[2]) }));
        viejos.sort((a, b) => a.s - b.s || a.v - b.v).forEach((x) => {
            if (total <= this.max) return;
            total -= this.archivos.bytes(x.n);
            this.archivos.borra(x.n);
        });
    }

    /** Se acabó: queda cerrada. Si en un circuito aprendido nadie ha repetido la vuelta, no era un circuito: fuera los dos. */
    terminaSesion(s) {
        const aprendido = this.aprendidos.some((c) => c.id === s.circuito), repetido = (this.losTrazados[deTrazados({ id: s.circuito })] || []).length > 0;
        if (aprendido && !repetido && !s.prueba && this.mando()) this.borraSesion(s.id);
        else this.guardaSesion(Object.assign({}, s, { cerrada: true }));
    }

    borraSesion(cual) {
        const nombre = deSesion(cual), s = this.lasSesiones.filter((x) => x.id === cual)[0];
        if (!s || !this.mando()) return { olvidado: null };
        this.lasSesiones = this.lasSesiones.filter((x) => x !== s);
        this.archivos.borra(nombre);
        s.vueltas.forEach((v) => this.archivos.borra(deRecorrido(cual, v.n)));
        const deEste = deTrazados({ id: s.circuito }), trazados = this.losTrazados[deEste] || [];
        if (trazados.some((t) => t.record && t.record.sesion === cual)) {
            const quedan = this.lasSesiones.filter((x) => x.circuito === s.circuito && !x.prueba);
            this._ponTrazados(deEste, trazados.map((t) => (t.record && t.record.sesion === cual ? Object.assign({}, t, { record: mejorVuelta(quedan, t.id) }) : t)).filter((t) => t.record));
        }
        return { olvidado: this._olvida(s.circuito) };
    }

    /** Un circuito aprendido sin ninguna sesión ya no hace falta: devuelve su nombre. */
    _olvida(circuito) {
        const c = this.aprendidos.filter((x) => x.id === circuito)[0];
        if (!c || this.lasSesiones.some((s) => s.circuito === circuito)) return null;
        this.aprendidos = this.aprendidos.filter((x) => x !== c);
        this.archivos.escribe(CIRCUITOS, this.aprendidos);
        this._ponTrazados(deTrazados(c), []);
        return c.nombre;
    }
}

const ordena = (sesiones) => sesiones.slice().sort((a, b) => b.empezada - a.empezada);

function vive(pid) {
    try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

module.exports = { Almacen, mejorVuelta, cuenta, MAX_BYTES };
