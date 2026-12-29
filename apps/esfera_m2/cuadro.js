'use strict';
/**
 * cuadro.js - la esfera en el cuadro, a través de Cluster renderer (cluster_render_client.js).
 *
 *   const c = new Cuadro({ cliente, reloj, escena, log })
 *                                cliente: un ClusterRender sin conectar; reloj(): ms que solo avanzan;
 *                                escena(): lo que toca enseñar en este momento (reglas.escena)
 *   c.empieza() / c.para()       conecta y vuelve a conectar solo / suelta el cuadro
 *   c.paso()                     lo pone al día, unas 20 veces por segundo
 *   c.visible                    si el cuadro la está enseñando
 *   c.estado()                   'conectando' | 'sinPrograma' | 'sinEntrada' | 'sinElegir' | 'visible'
 *
 * La cara se manda una vez. Después solo viajan ángulos y letras, y con la esfera escondida, nada: la aguja y la marcha
 * se borran al esconderse.
 *
 * Eso no basta para que al volver no asome un dato viejo: con la esfera escondida, el programa guarda los cambios y la
 * pantalla se queda con lo último que tenía. Por eso la aguja, la marcha y la carta caducan solas (VIDA): son animaciones
 * que ejecuta la pantalla con su reloj y las encogen a nada si la app no las renueva. También vale si la app se cuelga.
 */
const { cara, aguja, carta } = require('./cara');
const { tipoMarcha } = require('./tipos');
const sinCaer = require('./sin_caer');
const M = require('./medidas');

const ENTRADAS = ['esferam2', 'esferam2b'];  // las del menú del cuadro (tools/esfera-m2-cuadro)
const GIRO_MS = 80;                          // lo que tarda la aguja en llegar a cada lectura
const CADA_MS = 35;                          // entre giro y giro: menos que lo que hay de paso() a paso(), que no es exacto
const MINIMO = 0.2;                          // grados: por debajo no se nota (6 rpm)
const DORMIDA = -135;
const VIDA_MS = 1500, RENUEVA_MS = 500;      // lo que aguanta un dato sin renovar, y cada cuánto se renueva
const VIDA = '0:1,1,1 ' + VIDA_MS + ':1,1,1 ' + (VIDA_MS + 1) + ':0,0,1';
const MARGEN_MS = 5000;                      // lo que se espera al programa antes de decir que falta

const pixeles = (cv) => Buffer.from(cv.d.buffer, cv.d.byteOffset, cv.d.length);

/** Los dibujos que no cambian: se hacen una vez y valen para las dos entradas. */
function dibujos() { return { cara: cara(), aguja: aguja(), tipo: tipoMarcha() }; }

/** Una entrada del menú del cuadro, con sus capas. */
class Entrada {
    constructor(cr, destino, d, reloj) {
        this.cr = cr; this.destino = destino; this.reloj = reloj; this.visible = false;
        this.carta = 0; this.texto = ''; this.giro = 0;
        this.vidas = {};                     // capa -> { anim, t }: cuándo se renovó
        this.grados = null;                  // hacia dónde va la aguja; null: escondida
        this._creaCapas(d);
    }

    _creaCapas(d) {
        const cr = this.cr, target = this.destino, { x, y, w, h } = M.DIBUJO, { cv, px, py } = d.aguja, m = M.MARCHA;
        // remember: el cuadro la vuelve a poner al arrancar, al cambiar de vista y después de un aviso
        const fondo = cr.image({ target, klass: 'content', z: 0, x, y, w, h, visible: true, remember: true });
        cr.pixels(fondo, null, pixeles(d.cara));
        this.aguja = cr.image({ target, klass: 'content', z: 1, x: M.CENTRO.x - px, y: M.CENTRO.y - py, w: cv.w, h: cv.h, px, py, rotate: DORMIDA, sampling: 'bilinear', visible: false });
        cr.pixels(this.aguja, null, pixeles(cv));
        const font = cr.font(Object.assign({ target }, d.tipo));
        this.marcha = cr.text({ target, klass: 'content', z: 2, font, max: 2, align: 'center', x: M.CENTRO.x - m.w / 2, y: M.CENTRO.y - m.h / 2, w: m.w, h: m.h, text: '' });
    }

    pinta(e) {
        this._aguja(e.angulo);
        this._letra(e.marcha);
        this._carta(e.carta);
        if (this.grados !== null) this._renueva(this.aguja);
        if (this.texto) this._renueva(this.marcha);
        if (this.carta) this._renueva(this.carta);
    }

    _renueva(ref) {
        const v = this.vidas[ref], t = this.reloj();
        if (v && t - v.t < RENUEVA_MS) return;
        const anim = this.cr.animate(ref, { property: 'scale', anim: v ? v.anim : 0, keys: VIDA });
        this.vidas = Object.assign({}, this.vidas, { [ref]: { anim, t } });
    }

    /** Deja solo la cara: ni datos que puedan quedarse viejos ni la carta. Lo que ya ha caducado se queda caducado. */
    limpia() { this._aguja(null); this._letra(''); this._carta(false); this.vidas = this._porRenovar(); }

    /** Las mismas animaciones, pero para renovarlas en cuanto haga falta. */
    _porRenovar() { return Object.keys(this.vidas).reduce((r, ref) => Object.assign(r, { [ref]: { anim: this.vidas[ref].anim, t: -Infinity } }), {}); }

    _letra(s) { if (s !== this.texto && this.cr.setText(this.marcha, s)) this.texto = s; }

    _aguja(grados) {
        const t = this.reloj();
        if (grados === null) return this._escondeAguja();
        if (this.grados === null) {
            this.cr.set(this.aguja, { rotate: grados, visible: true });
            Object.assign(this, { grados, desde: grados, t: t - GIRO_MS });
            return undefined;
        }
        if (Math.abs(grados - this.grados) < MINIMO || t - this.t < CADA_MS) return undefined;
        const desde = this._donde(t);
        this.giro = this.cr.animate(this.aguja, { property: 'rotate', anim: this.giro, keys: '0:' + desde.toFixed(2) + ' ' + GIRO_MS + ':' + grados.toFixed(2) });
        Object.assign(this, { grados, desde, t });
        return undefined;
    }

    /** Dónde está ahora la aguja, que puede ir a medio camino. */
    _donde(t) { return this.desde + (this.grados - this.desde) * Math.min(1, (t - this.t) / GIRO_MS); }

    _escondeAguja() {
        if (this.grados === null) return;
        this.grados = null;
        this.cr.set(this.aguja, { visible: false });
        if (this.giro) this.cr.stop(this.aguja, this.giro);
        this.giro = 0;
    }

    _carta(quiere) {
        if (quiere === !!this.carta) return;
        if (!quiere) { this.cr.drop(this.carta); this.carta = 0; return; }
        const cv = carta();
        this.carta = this.cr.image({ target: this.destino, klass: 'overlay', x: 0, y: 0, w: M.LIENZO.w, h: M.LIENZO.h, iw: cv.w, ih: cv.h, sampling: 'bilinear' });
        this.cr.pixels(this.carta, null, pixeles(cv));
    }
}

class Cuadro {
    constructor(o) {
        this.cr = o.cliente; this.reloj = o.reloj; this.escena = o.escena; this.log = o.log;
        this.entradas = []; this.conectado = false; this.dicho = null;
        this.viejo = false; this.desde = null;   // desde cuándo se intenta conectar; null: no se intenta
        const en = (que, fn) => this.cr.on(que, sinCaer(o.log, fn));
        en('ready', () => this._listo());
        en('disconnected', () => { this._apunta('warn', 'cuadro: se ha cortado'); this._olvida(); });
        en('target', (destino, estado, quien, motivo) => this._destino(destino, estado, motivo));
        en('refused', (op, ref, motivo) => this._apunta('warn', 'cuadro: no acepta ' + op + ': ' + motivo));
        en('layer', (ref, estado, motivo) => { if (estado === 'error') this._apunta('warn', 'cuadro: capa con error: ' + motivo); });
        en('budget', (kb, max, motivo) => { if (kb < max) this._apunta('warn', 'cuadro: saturado, baja a ' + kb + ' KB/s: ' + motivo); });
        en('quarantine', (motivo) => { if (motivo) this._apunta('warn', 'cuadro: apartada hasta el próximo arranque: ' + motivo); });
    }

    empieza() {
        if (!this.cr.closed) return;
        this.desde = this.reloj();
        this.cr.connect();
    }

    para() {
        if (this.cr.closed) return;
        this._olvida();                      // antes de cerrar, para que el programa no se quede con nada viejo
        this.cr.close();
        this.desde = null;
    }

    paso() {
        if (!this.visible) return;
        const escena = this.escena();
        this.entradas.filter((e) => e.visible).forEach((e) => e.pinta(escena));
    }

    get visible() { return this.entradas.some((e) => e.visible); }

    estado() {
        if (this.viejo) return 'sinPrograma';
        if (!this.conectado) return this.desde === null || this.reloj() - this.desde <= MARGEN_MS ? 'conectando' : 'sinPrograma';
        return this.visible ? 'visible' : this.entradas.length ? 'sinElegir' : 'sinEntrada';
    }

    /** Conectado. El cliente rehace solo las capas que ya había; aquí se crean las de la primera vez. */
    _listo() {
        this.conectado = true; this.viejo = !this.cr.texts;      // uno que no sabe escribir letras es demasiado viejo
        this._apunta('info', 'cuadro: conectado; ofrece ' + this.cr.targets + (this.viejo ? '; demasiado viejo, no escribe letras' : ''));
        if (this.viejo || this.entradas.length) return;
        const ofrece = String(this.cr.targets).split(',').map((t) => t.split(':')[0]), mias = ENTRADAS.filter((d) => ofrece.indexOf(d) >= 0);
        if (!mias.length) return;
        const d = dibujos();
        this.entradas = mias.map((destino) => new Entrada(this.cr, destino, d, this.reloj));
    }

    _destino(destino, estado, motivo) {
        const e = this.entradas.filter((x) => x.destino === destino)[0];
        if (!e) return;
        this._apunta('info', 'cuadro: ' + destino + ' ' + estado + (motivo ? ' (' + motivo + ')' : ''));
        const visible = estado === 'shown';
        if (visible === e.visible) return;
        if (!visible) e.limpia();
        e.visible = visible;
        if (visible) e.pinta(this.escena());
    }

    _olvida() {
        this.conectado = false; this.viejo = false; this.desde = this.reloj();
        this.entradas.forEach((e) => { e.limpia(); e.visible = false; });
    }

    /** Al registro, sin repetir lo mismo seguido. */
    _apunta(nivel, que) { if (que === this.dicho) return; this.dicho = que; this.log[nivel](que); }
}

module.exports = { Cuadro, ENTRADAS };
