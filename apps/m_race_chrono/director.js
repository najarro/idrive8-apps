'use strict';
/**
 * director.js - decide solo qué circuito es, cuándo empieza y acaba una sesión y cuándo hay un circuito nuevo. Nadie toca nada.
 *
 *   const d = new Director({ almacen, circuitos, log, fecha, ajustes });
 *       fecha(): Date de ahora · ajustes: { contraRecord(), prueba(), quitaPrueba() }
 *   d.fix(f)              cada posición del GPS
 *   d.perdida()           el GPS ha dado un salto: la vuelta en curso no contará
 *   d.pantalla(abierta)   solo se aprenden circuitos con la app a la vista
 *   d.apagado()           el coche se ha apagado
 *   d.enVuelta            hay una vuelta en marcha
 *   d.enCurso             id de la sesión que se está guardando, o null
 *   d.estado(ahora, gps)  lo que hay que pintar; ahora, en el reloj de las posiciones
 *
 * Se cronometran a la vez todas las metas que haya cerca, y manda la que se cruce: Almería y Andalucía están juntas.
 */
const { Cronometro, NORMAL, PRUEBA } = require('./cronometro');
const { Aprende, CONDICIONES, CONDICIONES_PRUEBA } = require('./aprende');
const { cercanos } = require('./circuitos');
const { enKm, nombreLibre } = require('./trazados');
const { Sesion, resumen, diaDe, SIN_CRUZAR_MS, SIN_SECTORES } = require('./sesion');
const { HUECO_MS } = require('./geo');

const MIRA_MS = 30000;                       // cada cuánto se busca un circuito cerca
const ENSENA_MS = 8000;                      // lo que se enseña una vuelta recién cerrada
const VUELTAS_OTRA_META = 2;                 // seguidas sin pasar por la meta de la sesión, para cambiar a una aprendida
const KMH = 3.6;

class Director {
    constructor(o) {
        this.almacen = o.almacen; this.circuitos = o.circuitos; this.log = o.log; this.fecha = o.fecha; this.ajustes = o.ajustes;
        this.prueba = o.ajustes.prueba();
        this.sesion = null; this.aprende = null;
        this.ultimo = null; this.lento = 0;
        this._olvida();
    }

    _olvida() { this.cerca = []; this.mirado = null; this.nuevo = null; }

    get reglas() { return this.prueba ? PRUEBA : NORMAL; }

    get enCurso() { return this.sesion && this.sesion.datos.vueltas.length ? this.sesion.datos.id : null; }

    get enVuelta() { return this.cerca.some((c) => c.crono.enCurso !== null); }

    /* ---------- lo que pasa fuera ---------- */
    pantalla(abierta) {
        if (abierta === !!this.aprende) return;
        this.aprende = abierta ? new Aprende(this.prueba ? CONDICIONES_PRUEBA : CONDICIONES) : null;
    }

    perdida() {
        this.cerca.forEach((c) => c.crono.marca());
        if (this.aprende) this.aprende.olvida();
    }

    apagado() {
        this._cierraSesion();
        this._olvida();
        if (this.aprende) this.aprende.olvida();
        this.ajustes.quitaPrueba();
    }

    fix(f) {
        if (this.ultimo && f.t <= this.ultimo.t) return;
        const antes = this.ultimo;
        this.ultimo = f;
        this._modo();
        this._busca(f);
        this._caduca(f);
        const pasos = this._reparte(this.cerca, f);
        if (this.aprende) this._aprende(f, antes, pasos);
    }

    /** El modo prueba se puede poner y quitar en marcha: lo que hubiera a medias se cierra con sus reglas. */
    _modo() {
        const prueba = this.ajustes.prueba();
        if (prueba === this.prueba) return;
        this.prueba = prueba;
        this._cierraSesion();
        this._olvida();
        if (this.aprende) { this.pantalla(false); this.pantalla(true); }
    }

    /* ---------- qué circuitos hay cerca ---------- */
    _conocidos() { return this.circuitos.concat(this.almacen.circuitos(), this.nuevo || []).filter((c) => !c.prueba || this.prueba); }

    _busca(f) {
        if (this.mirado !== null && f.t - this.mirado < MIRA_MS) return;
        this.mirado = f.t;
        const hay = cercanos(this._conocidos(), f);
        this.cerca = hay.map((circuito) => this.cerca.filter((c) => c.circuito.id === circuito.id)[0] || this._vigila(circuito));
        if (this.sesion && this.cerca.indexOf(this.sesion.donde) < 0) this._cierraSesion();
    }

    /** sueltas: las vueltas dadas en esta meta sin pasar por la de la sesión. */
    _vigila(circuito) { return { circuito, crono: new Cronometro({ circuito, reglas: this.reglas }), sueltas: [] }; }

    _caduca(f) {
        if (!this.sesion || f.t - this.sesion.donde.crono.ultimoCruce < SIN_CRUZAR_MS) return;
        this._cierraSesion();
        this.cerca = this.cerca.map((c) => this._vigila(c.circuito));
    }

    /* ---------- cruces de meta ---------- */
    /** Una posición para esos cronómetros. Devuelve los que han cruzado su meta. */
    _reparte(cuales, f) {
        const pasos = cuales.map((donde) => { const antes = donde.crono.ultimoCruce, vuelta = donde.crono.posicion(f); return { donde, vuelta, cruza: donde.crono.ultimoCruce !== antes }; }).filter((p) => p.cruza);
        const suya = (p) => !!this.sesion && this.sesion.donde === p.donde;
        pasos.filter(suya).concat(pasos.filter((p) => !suya(p))).forEach((p) => this._cruza(p.donde, p.vuelta));
        if (this.sesion) this.sesion.sigue(this.sesion.donde.crono.enCurso.puntos);
        return pasos;
    }

    _cruza(donde, vuelta) {
        const s = this.sesion;
        if (s && s.donde === donde) {
            if (vuelta) s.cierraVuelta(vuelta, this.ultimo.llego);
            this._sinSueltas(donde);
            s.empiezaVuelta();
        } else if (!s || donde.circuito.deLaLista) {
            this._abre(donde, []);
        } else if (vuelta) {
            // una meta aprendida en la misma pista: solo si por la de la sesión ya no se pasa
            donde.sueltas = donde.sueltas.concat(vuelta);
            if (donde.sueltas.length >= VUELTAS_OTRA_META) this._abre(donde, donde.sueltas);
        }
    }

    /** Se ha pasado por la meta de la sesión: las vueltas de otras metas no cuentan, y una recién aprendida sobra. */
    _sinSueltas(donde) {
        this.cerca.forEach((c) => { c.sueltas = []; });
        if (!this.nuevo || donde.circuito.id === this.nuevo.id || !donde.circuito.deLaLista) return;
        this.cerca = this.cerca.filter((c) => c.circuito.id !== this.nuevo.id);
        this.nuevo = null;
    }

    _abre(donde, vueltas) {
        this._cierraSesion();
        const cruce = vueltas.length ? vueltas[0].desde : donde.crono.ultimoCruce, empezo = this.fecha().getTime() - Math.round(this.ultimo.llego - cruce);
        const s = new Sesion({ almacen: this.almacen, circuito: donde.circuito, prueba: this.prueba, empezo, cruce, contraRecord: this.ajustes.contraRecord });
        s.donde = donde;
        this.sesion = s;
        this.log.info('sesión en ' + donde.circuito.nombre + (this.prueba ? ', de prueba' : ''));
        this._sinSueltas(donde);
        vueltas.forEach((v) => s.cierraVuelta(v, this.ultimo.llego));
        s.empiezaVuelta();
    }

    _cierraSesion() {
        const s = this.sesion;
        this.sesion = null;
        if (s) s.cierra();
    }

    /* ---------- circuitos nuevos ---------- */
    _aprende(f, antes, pasos) {
        const lento = f.v * KMH < this.reglas.lentoKmh && antes;
        this.lento = lento ? this.lento + f.t - antes.t : 0;
        // para darla por una vuelta tiene que ser de un tirón: ni cortes, ni parar, ni pasar por una meta conocida
        if (pasos.length || this.lento >= this.reglas.lentoMs || (antes && f.t - antes.t > HUECO_MS)) this.aprende.olvida();
        const meta = this.aprende.posicion(f);
        if (meta) this._estrena(meta, f);
    }

    _estrena(meta, f) {
        const ahora = this.fecha().getTime(), junto = cercanos(this.circuitos, f)[0];
        const nombre = nombreLibre(junto ? junto.nombre + ' · otra meta' : 'Circuito nuevo · ' + enKm(meta.largo), this.almacen.circuitos().map((c) => c.nombre));
        this.nuevo = { id: 'nuevo-' + ahora, nombre, lat: meta.lat, lon: meta.lon, rumbo: meta.rumbo, radio: meta.radio, deLaLista: false, prueba: this.prueba, creado: ahora };
        const donde = this._vigila(this.nuevo), recorrido = this.aprende.recorrido();
        this.aprende.olvida();
        this.cerca = this.cerca.concat(donde);
        this.log.info('circuito nuevo: ' + nombre);
        recorrido.forEach((q) => this._reparte([donde], q));         // las vueltas que ya se habían dado
    }

    /* ---------- lo que hay que pintar ---------- */
    estado(ahora, gps) {
        const s = this.sesion, c = s ? s.circuito : this.cerca.length ? this.cerca[0].circuito : null, prueba = this.ajustes.prueba();
        const r = s ? s.resumen() : c ? resumen(this.almacen, c, { dia: diaDe(this.fecha()), prueba, enCurso: null }) : { trazado: null, hoy: null, record: null };
        const base = {
            fase: c ? 'esperando' : this.aprende ? 'aprendiendo' : 'lejos', circuito: c && c.nombre, trazado: r.trazado && this.almacen.nombreTrazado(c, r.trazado),
            senal: gps.senal, prueba, demo: false, vuelta: null, ms: null, dif: null, contra: null, sectores: SIN_SECTORES, cerrada: null, ultima: null,
            mejorHoy: r.hoy && r.hoy.ms, record: r.record && r.record.ms,
        };
        return s ? Object.assign(base, this._rodando(s, ahora)) : base;
    }

    _rodando(s, ahora) {
        const u = this.ultimo, ms = ahora - u.llego + u.t - s.donde.crono.enCurso.desde, vivo = s.vivo(ms, u.v), { vueltas } = s.datos, z = vueltas[vueltas.length - 1];
        const cerrada = s.cerrada && ahora - s.cerrada.llego < ENSENA_MS ? s.cerrada : null;
        return {
            fase: cerrada ? 'cerrada' : 'rodando', vuelta: z ? z.n + 1 : 1, ms, dif: vivo.dif, contra: (cerrada || vivo).contra,
            sectores: cerrada ? cerrada.sectores : vivo.sectores,
            cerrada: cerrada && { ms: cerrada.ms, dif: cerrada.dif, motivo: cerrada.motivo, aprox: cerrada.aprox },
            ultima: z ? { ms: z.ms, motivo: z.motivo, aprox: z.motivo === 'senal' } : null,
        };
    }
}

module.exports = { Director };
