'use strict';
/**
 * lecturas.js - las temperaturas del motor, la presión de turbo y el mapa activo de MHD. Solo lee.
 *
 *   const l = new Lecturas(ctx.signals, log, () => pantallaVisible);
 *   l.motor(v)    la señal de temperaturas (CDS.statusEngineTemperature)
 *   l.temps(sub)  { aceite, refrigerante } en °C, o null; sub = la suscripción a esa señal
 *   l.fes(v)      la señal de la pantalla deportiva (FES.statusSwitchDriveDynamicSport2)
 *   l.start()     abre el enlace de diagnóstico y pregunta solo con la pantalla a la vista
 *   l.turbo()     bar sobre la presión exterior, o null
 *   l.mapa()      { numero: 1-4, detalle: '98 RON · 100 %' }, o null
 *
 * Las temperaturas no se toman de kit/car: ese se queda con la última buena aunque el coche diga «sin valor», y un
 * aceite de hace rato podría dar un LISTO falso. El coche solo avisa cuando cambian, así que no caducan por tiempo.
 * El turbo sale de la pantalla deportiva en cuanto se mueve (algunos coches la dejan fija a cero); si no, del
 * motor por el lector de solo lectura del kit (kit/readonly-diag). El mapa está en la memoria del motor, que ese
 * lector no deja leer: va por soloLectura(), que solo deja pasar las tres peticiones de mhd.js que hacen falta.
 */
const { Diag } = require('./kit/diag');
const { ReadOnlyDiag } = require('./kit/readonly-diag');
const { DidReader } = require('./kit/dids');
const { mhdMemory } = require('./mhd');

const DME = 0x12;
const TURBO_MS = 400, SIN_TURBO_MS = 5000, MAPA_MS = 3000, BARO_MS = 60000;
const TURBO_FRESCO_MS = 3000, MAPA_FRESCO_MS = 15000;
const TEMP_SIN_VALOR = 255, TEMP_CERO = -48;
const FES_BAR = 0.01, FES_SIN_VALOR = 255, SE_MUEVE = 0.03;

// presión absoluta del turbo y presión exterior en kPa: los identificadores de M Vitals (config.dme de car_vitals)
const PRESION = [
    { did: 'F470', bytes: 2, at: 3, factor: 0.03125, offset: 0, min: 20, max: 600 },
    { did: 'F487', bytes: 2, at: 1, factor: 0.03125, offset: 0, min: 20, max: 600 },
    { did: 'F40B', bytes: 1, at: 0, factor: 1, offset: 0, min: 20, max: 255 },
    { obd: '0B', bytes: 1, at: 0, factor: 1, offset: 0, min: 20, max: 255 },
];
const EXTERIOR = [
    { did: 'F433', bytes: 1, at: 0, factor: 1, offset: 0, min: 50, max: 115 },
    { obd: '33', bytes: 1, at: 0, factor: 1, offset: 0, min: 50, max: 115 },
];

const empieza = (d, b) => b.every((x, i) => d[i] === x);
const PERMITIDO = [
    (sid, d) => sid === 0x22 && d.length === 2 && empieza(d, [0xF1, 0x01]),                                   // lista de software
    (sid, d) => sid === 0x23 && d.length === 7 && empieza(d, [0x24, 0xB0, 0x00, 0x60, 0xFD, 0x00, 0x01]),     // el byte del mapa
    (sid, d) => sid === 0x31 && d.length === 11 && empieza(d, [0x01, 0x02, 0x05]),                            // el nombre del mapa
];

/** Un Diag que solo deja salir las peticiones de PERMITIDO, y solo al motor. */
function soloLectura(diag) {
    return {
        get p() { return diag.p; },
        physical(target, sid, data, timeoutMs, accept) {
            const d = data || [];
            if (target !== DME || !PERMITIDO.some((ok) => ok(sid, d))) {
                throw new Error('petición no permitida: ' + [target, sid].concat(d).map((x) => Number(x).toString(16)).join(' '));
            }
            return diag.physical(target, sid, d, timeoutMs, accept);
        },
    };
}

/** '98 RON · 100 %' de un mapa de mhd.js ({ fuel: '93 oct / 98 RON', power: 100 }). */
function detalleDe(m) {
    const ron = /(\d+) RON/.exec(m.fuel);
    return (ron ? ron[0] : m.fuel) + ' · ' + m.power + ' %';
}

class Lecturas {
    constructor(signals, log, visible) {
        this.signals = signals; this.log = log; this.visible = visible;
        this.dicho = {};
        this.grados = { aceite: null, refrigerante: null }; this.conSenal = false;
        this.fesPrimero = null; this.fesVale = false; this.fesBar = null;
        this.motorBar = null; this.motorT = 0;
        this.exterior = 101.3; this.exteriorT = 0;
        this.mapaN = null; this.mapaT = 0; this.nombre = null;
    }

    _una(clave, texto) { if (!this.dicho[clave]) { this.dicho[clave] = true; this.log.info(texto); } }

    /* ---------- temperaturas ---------- */
    motor(v) {
        const g = (raw) => (typeof raw === 'number' && isFinite(raw) && raw !== TEMP_SIN_VALOR ? raw + TEMP_CERO : null);
        this.grados = { aceite: g(v && v.temperatureEngineOilDrive), refrigerante: g(v && v.temperatureEngineDrive) };
    }

    temps(sub) {
        const hay = !!(sub && sub.available);
        if (this.conSenal && !hay) this.motor(null);        // la tenía y se ha ido: la última ya no vale
        this.conSenal = hay;
        return this.grados;
    }

    /* ---------- turbo ---------- */
    fes(v) {
        const raw = v && v.displayBoostPressure;
        if (typeof raw !== 'number') return;
        if (raw === FES_SIN_VALOR) { this.fesBar = null; return; }
        const bar = raw * FES_BAR;
        if (bar < -1 || bar > 4) return;
        if (this.fesPrimero === null) this.fesPrimero = bar;
        if (Math.abs(bar - this.fesPrimero) >= SE_MUEVE) this.fesVale = true;
        this.fesBar = bar;
        this._una('fes', 'turbo: la pantalla deportiva manda ' + raw);
    }

    motorTurbo(bar) { this.motorBar = bar; this.motorT = Date.now(); }

    get fesDa() { return this.fesVale && this.fesBar !== null; }

    turbo() {
        if (this.fesDa) return this.fesBar;
        return this.motorBar !== null && Date.now() - this.motorT < TURBO_FRESCO_MS ? this.motorBar : null;
    }

    async leerTurbo() {
        if (this.link.silent(DME)) this.link.wake(DME);      // ya se espera SIN_TURBO_MS entre fallos: se vuelve a intentar
        if (Date.now() - this.exteriorT > BARO_MS) {
            this.exteriorT = Date.now();
            const b = await this.lector.value('exterior', EXTERIOR);
            if (b !== null) this.exterior = b;
        }
        const abs = await this.lector.value('presion', PRESION);
        if (abs === null) return false;
        this._una('motor', 'turbo: el motor da ' + Math.round(abs) + ' kPa');
        this.motorTurbo((abs - this.exterior) / 100);
        return true;
    }

    /* ---------- mapa de MHD ---------- */
    /** El enlace por el que se lee la memoria del motor (en las pruebas, uno simulado). */
    usar(diag) {
        const g = soloLectura(diag), yo = this;
        this.mhd = mhdMemory({
            diag: g, get available() { return !!g.p; },
            log: { info: (m) => yo._una('mhd' + m, m), warn: (m) => yo._una('mhd' + m, m) },
        });
    }

    async leerMapa() {
        const n = await this.mhd.read('map');
        if (n === null) return;
        this.mapaN = n + 1; this.mapaT = Date.now();
        const nombre = await this.mhd.tune();
        if (nombre) this.nombre = nombre;
    }

    mapa() {
        if (this.mapaN === null || Date.now() - this.mapaT > MAPA_FRESCO_MS) return null;
        const n = this.nombre, m = n && n.maps && n.maps[this.mapaN - 1];
        return { numero: this.mapaN, detalle: m ? detalleDe(m) : n && n.name ? n.name : '' };
    }

    /* ---------- preguntar solo con la pantalla a la vista ---------- */
    async start() {
        const diag = new Diag(this.signals, this.log), link = this.link = new ReadOnlyDiag(this.signals, this.log);
        diag.quiet = true;
        this.usar(diag);
        this.lector = new DidReader(link, { ecu: DME });
        try { await diag.init(); await link.init(); } catch (e) { this.log.warn('diagnóstico: ' + (e && e.message || e)); return; }
        if (!diag.p) { this.log.info('sin enlace de diagnóstico: ni mapa ni turbo del motor'); return; }
        this._repite(() => this.leerMapa(), () => MAPA_MS);
        // con la pantalla deportiva dando el turbo no se pregunta al motor
        this._repite(() => (this.fesDa ? true : this.leerTurbo()), (ok) => (ok && !this.fesDa ? TURBO_MS : SIN_TURBO_MS));
    }

    _repite(leer, espera) {
        const vuelta = async () => {
            let ok = false;
            if (this.visible()) {
                try { ok = await leer(); } catch (e) { this._una('err' + (e && e.message), 'lectura: ' + (e && e.message || e)); }
            }
            const t = setTimeout(vuelta, this.visible() ? espera(ok) : 1000);
            if (t.unref) t.unref();
        };
        vuelta();
    }
}

module.exports = { Lecturas, soloLectura };
