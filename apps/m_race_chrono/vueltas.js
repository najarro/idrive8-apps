'use strict';
/**
 * vueltas.js - la página para mirar parado: las sesiones y, dentro de cada una, sus vueltas. Se copian y se borran aquí.
 *
 *   const v = new Vueltas({ almacen, circuitos, enMarcha, enCurso, reloj, memoria, log });
 *       enCurso(): id de la sesión que se está rodando, o null · memoria(): carpeta de la memoria USB, o null
 *   v.pinta(cv, tema, { senal, prueba, demo, parado })
 *   v.rueda(dy)     recorre la lista; false si ya estaba en ese extremo
 *   v.abre(id)  v.atras()
 *
 * En marcha, copiar y borrar no hacen nada, aunque el dedo ya estuviera encima.
 */
const { texto, pieza, marco, corto, conTrazado, ROJO, VERDE, RAYA } = require('./pista');
const { tiempo, sector } = require('./tiempos');
const { TEXTO } = require('./letras');
const { cuenta } = require('./almacen');
const { copia } = require('./usb');
const medidas = require('./medidas');

const CONFIRMA_MS = 5000, AVISO_MS = 10000;
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MOTIVO = { boxes: 'Boxes', senal: 'Sin señal' };

const ARRIBA = 54, BAJO_FRANJA = 116;                       // donde empieza; la franja roja de «Parar todas» llega hasta 112
const BOTON = 54, ROTULOS = 84, LISTA = 94, FILA = 52, FIN = 516, BASE = 38;
const LETRA = 40, ROTULO = 26, APAGADO = '#4a515e';
// dónde va cada columna, en partes del ancho; las de la lista de sesiones y las de las vueltas
const COL = { dia: 0.54, vueltas: 0.82, mejor: 0.985 }, COLV = { n: 0, tiempo: 0.08, s1: 0.25, s2: 0.36, s3: 0.47, kmh: 0.6, nota: 0.71 };

const cuando = (ms) => { const d = new Date(ms), m = d.getMinutes(); return d.getDate() + ' ' + MESES[d.getMonth()] + ' ' + d.getFullYear() + ', ' + d.getHours() + ':' + (m < 10 ? '0' : '') + m; };

class Vueltas {
    constructor(o) {
        this.o = o; this.almacen = o.almacen;
        this.abierta = null;                                 // id de la sesión que se mira
        this.donde = { lista: 0, vueltas: 0 }; this.fin = 0; // lo recorrido de cada lista, y hasta dónde se puede
        this.confirma = null; this.aviso = null; this.copiando = false;
    }

    abre(id) { this.abierta = id; this.donde = Object.assign({}, this.donde, { vueltas: 0 }); this.confirma = null; this.aviso = null; }

    atras() { this.abre(null); }

    rueda(dy) {
        const cual = this.abierta ? 'vueltas' : 'lista', antes = Math.min(this.donde[cual], this.fin), ahora = Math.max(0, Math.min(this.fin, antes + dy));
        this.donde = Object.assign({}, this.donde, { [cual]: ahora });
        return ahora !== antes;
    }

    /* ---------- copiar y borrar ---------- */
    _avisa(dice) { this.aviso = { dice, hasta: this.o.reloj() + AVISO_MS }; }

    _confirmando() {
        if (this.o.enMarcha() || (this.confirma !== null && this.o.reloj() - this.confirma >= CONFIRMA_MS)) this.confirma = null;
        return this.confirma !== null;
    }

    async _copia(s) {
        if (this.copiando || this.o.enMarcha()) return;
        const carpeta = this.o.memoria();
        if (!carpeta) { this._avisa('Sin memoria USB'); return; }
        this.copiando = true;
        try {
            const r = await copia(this.almacen, s, carpeta);
            if (r.error) this.o.log.warn(r.error); else this.o.log.info('copiada a USB: ' + r.archivo);
            if (this.abierta === s.id) this._avisa(r.error || 'Copiada: ' + r.archivo);
        } finally { this.copiando = false; }
    }

    _borra(s) {
        if (this.o.enMarcha() || this.o.enCurso() === s.id) { this.confirma = null; return; }
        if (!this._confirmando()) { this.confirma = this.o.reloj(); return; }
        const { olvidado } = this.almacen.borraSesion(s.id), sigue = this.almacen.sesiones().some((x) => x.id === s.id);
        this.confirma = null;
        if (sigue) { this._avisa('No se ha podido borrar. Prueba otra vez'); return; }
        this.o.log.info('sesión borrada: ' + s.id);
        this.atras();
        this._avisa('Sesión borrada' + (olvidado ? '. También se olvida «' + olvidado + '»' : ''));
    }

    /* ---------- qué se enseña ---------- */
    _circuito(id) { return this.o.circuitos.concat(this.almacen.circuitos()).filter((c) => c.id === id)[0] || { id, nombre: 'Circuito desconocido' }; }

    /** Una vuelta por confirmar solo vale mientras se rueda; después es que no se repitió ese recorrido. */
    _vale(s, v) { return cuenta(v) || (this.o.enCurso() === s.id && !v.motivo); }

    /** Lo mejor de cada trazado de esa sesión, el más rodado delante: [{ trazado, cuantas, ms }]. */
    _mejores(s) {
        const m = s.vueltas.filter((v) => this._vale(s, v)).reduce((r, v) => {
            const x = r.get(v.trazado) || { trazado: v.trazado, cuantas: 0, ms: Infinity };
            return r.set(v.trazado, { trazado: x.trazado, cuantas: x.cuantas + 1, ms: Math.min(x.ms, v.ms) });
        }, new Map());
        return Array.from(m.values()).sort((a, b) => b.cuantas - a.cuantas);
    }

    _nombre(s, mejor) {
        const c = this._circuito(s.circuito);
        return conTrazado(c.nombre, mejor && this.almacen.nombreTrazado(c, mejor.trazado)) + (s.prueba ? ' · prueba' : '');
    }

    /* ---------- dibujo ---------- */
    pinta(cv, t, e) {
        const { x, ancho } = medidas(cv.place), s = this.almacen.sesiones().filter((q) => q.id === this.abierta)[0], y = e.parado ? BAJO_FRANJA : ARRIBA;
        marco(cv, t, 1, e);
        if (!s) this.abierta = null;
        const dice = this.copiando ? 'Copiando…' : this.aviso && this.o.reloj() < this.aviso.hasta ? this.aviso.dice : null;
        if (s) this._pintaSesion(cv, t, x, y, ancho, s, dice); else this._pintaSesiones(cv, t, x, y, ancho, dice);
        return cv;
    }

    _pintaSesiones(cv, t, x, y, ancho, dice) {
        const todas = this.almacen.sesiones(), col = (k) => x + ancho * COL[k], rotulo = (s, px, der) => texto(cv, s, px, y + ROTULOS, ROTULO, t.dim, { der });
        corto(cv, dice || 'Sesiones', x, y + LETRA, LETRA + 2, t.text, ancho);
        if (!todas.length) { texto(cv, 'Todavía no hay sesiones', x, 300, 80, t.dim, { ancho }); this.fin = 0; return; }
        rotulo('Circuito', x); rotulo('Día', col('dia')); rotulo('Vueltas', col('vueltas'), true); rotulo('Mejor', col('mejor'), true);
        this._filas(cv, t, x, y + LISTA, ancho, todas, this.donde.lista, (s, fy) => {
            const mejor = this._mejores(s)[0], base = fy + BASE;
            texto(cv, this._nombre(s, mejor), x, base, LETRA, t.text, { ancho: ancho * COL.dia - 30 });
            texto(cv, cuando(s.empezada), col('dia'), base, LETRA - 4, t.dim);
            texto(cv, String(s.vueltas.length), col('vueltas'), base, LETRA, t.text, { der: true });
            texto(cv, tiempo(mejor ? mejor.ms : null), col('mejor'), base, LETRA + 4, mejor ? t.text : t.dim, { der: true });
            cv.target(x, fy, ancho, FILA, () => this.abre(s.id), 'sesion:' + s.id, 6);
        });
    }

    _pintaSesion(cv, t, x, y, ancho, s, dice) {
        const mejores = this._mejores(s), col = (k) => x + ancho * COLV[k], rotulo = (q, k) => texto(cv, q, col(k), y + ROTULOS, ROTULO, t.dim);
        const [izq, der] = cv.own ? this._botones(cv, t, x, y, ancho, s) : [x, x + ancho];
        corto(cv, dice || this._nombre(s, mejores[0]) + ' · ' + cuando(s.empezada), izq, y + LETRA, LETRA, t.text, der - izq);
        rotulo('Vuelta', 'n'); rotulo('Tiempo', 'tiempo'); rotulo('Sector 1', 's1'); rotulo('Sector 2', 's2'); rotulo('Sector 3', 's3'); rotulo('Máx. km/h', 'kmh');
        this._filas(cv, t, x, y + LISTA, ancho, s.vueltas, this.donde.vueltas, (v, fy) => {
            const vale = this._vale(s, v), color = vale ? t.text : t.dim, base = fy + BASE, mejor = mejores.some((m) => vale && m.trazado === v.trazado && m.ms === v.ms);
            texto(cv, String(v.n), col('n'), base, LETRA, t.dim);
            texto(cv, tiempo(v.ms, v.motivo === 'senal'), col('tiempo'), base, LETRA + 6, mejor ? VERDE : color);
            if (v.sectores) v.sectores.forEach((ms, i) => texto(cv, sector(ms), col('s' + (i + 1)), base, LETRA, color));
            texto(cv, String(Math.round(v.kmhMax)), col('kmh'), base, LETRA, color);
            const estado = v.motivo ? MOTIVO[v.motivo] : v.porConfirmar ? (vale ? 'Por confirmar' : 'Incompleta') : null;
            const nota = [mejores.length > 1 && vale && this.almacen.nombreTrazado({ id: s.circuito }, v.trazado), estado].filter(Boolean).join(' · ');
            if (nota) texto(cv, nota, col('nota'), base, LETRA - 6, t.dim, { ancho: ancho * (1 - COLV.nota) - 30 });
        });
    }

    /** Volver, copiar y borrar. Devuelve el sitio que queda en medio para el título. */
    _botones(cv, t, x, y, ancho, s) {
        const para = !this.o.enMarcha(), seguro = this._confirmando();
        const boton = (dice, clave, fin, run, fondo) => {
            const w = cv.textWidth(dice, LETRA - 4, { font: TEXTO, literal: true }) + 72, px = fin === null ? x : fin - w;
            pieza(cv, px, y, w, BOTON, fondo || t.track, 16);
            texto(cv, dice, px + w / 2, y + LETRA - 1, LETRA - 4, run ? t.text : APAGADO, { centro: true });
            if (run) cv.target(px, y, w, BOTON, run, clave, 6);
            return fin === null ? px + w : px;
        };
        const izq = boton('Sesiones', 'atras', null, () => this.atras());
        const borrar = para && this.o.enCurso() !== s.id && (() => this._borra(s));
        const b = boton(seguro && borrar ? 'Pulsa otra vez para borrar' : 'Borrar sesión', 'borrar', x + ancho, borrar, seguro && borrar && ROJO);
        const c = boton('Copiar a USB', 'copiar', b - 14, para && !this.copiando && (() => this._copia(s)));
        return [izq + 28, c - 28];
    }

    /** Las filas que caben, enteras, y la barra que dice por dónde se va. */
    _filas(cv, t, x, y, ancho, todas, donde, fila) {
        const caben = Math.floor((FIN - y) / FILA);
        this.fin = Math.max(0, todas.length - caben) * FILA;
        const primera = Math.floor(Math.min(donde, this.fin) / FILA);
        todas.slice(primera, primera + caben).forEach((una, i) => {
            cv.fillRect(x, y + i * FILA, ancho, 1, RAYA);
            fila(una, y + i * FILA);
        });
        if (!this.fin) return;
        const alto = caben * FILA, h = Math.max(30, alto * caben / todas.length), bar = { x: x + ancho - 6, y: y + (alto - h) * Math.min(donde, this.fin) / this.fin, w: 6, h };
        cv.fillRect(bar.x, y, bar.w, alto, t.track);
        cv.fillRect(bar.x, bar.y, bar.w, bar.h, t.dim);
        cv.scroll = { y, bar };
    }
}

module.exports = { Vueltas };
