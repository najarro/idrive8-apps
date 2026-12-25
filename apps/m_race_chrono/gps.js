'use strict';
/**
 * gps.js - del GPS del coche a posiciones con hora, velocidad y metros recorridos. Solo lee.
 *
 *   const g = new Gps({ signals, reloj, log, alFix, alPerder });
 *   await g.empieza()       se suscribe a todo
 *   g.tic()                 una vez por segundo: elige de dónde se lee
 *   g.enVuelta = true       no cambies de fuente si puedes evitarlo
 *   g.estado()              { senal: 'bien' | 'flojo' | 'sin', kmh, enMarcha, fuente }
 *   g.recibe(iface, miembro, valor)     por donde entra cada mensaje
 *
 *   alFix({ t, lat, lon, v, odo, llego })   t: cuándo estaba ahí, en ms del mismo reloj que llego; v: m/s; odo: metros
 *   alPerder()                              hay un salto: la vuelta en curso no se puede medir bien
 *
 * reloj: ms de un reloj que solo avanza. El cronómetro solo sabe de posiciones: otro GPS haría lo mismo que este archivo.
 */
const F = require('./formatos');
const { distancia, cuadra, HUECO_MS } = require('./geo');

const NAV = 'de.bmw.infotainment.navigation.positioning.Positioning', PROPIA = 'de.bmw.infotainment.navigation.PositioningCAN';
const RED = 'de.bmw.infotainment.GPSData', SAT = 'de.bmw.infotainment.SatellitePositioning';
const ASIS = 'de.bmw.infotainment.navigation.externalize.adasng.Positioning', GNSS = 'de.bmw.sensors.gnss.GnssPositioning';
const COCHE = 'de.bmw.infotainment.vehicle.Vehicle2', VELOCIDAD = 'statusCarSpeed2';

// a igual ritmo, la primera. La del mapa va al final: viene pegada a la calle más cercana
const FUENTES = [
    { id: 'nmea', iface: SAT, miembro: 'updatePosition', lee: F.nmea },
    { id: 'red', iface: RED, miembro: 'GPSPositionCAN', lee: F.red('CAN'), velocidad: { miembro: 'GPSPositionExtendedCAN', lee: F.velocidadRed('CAN') } },
    { id: 'propia', iface: PROPIA, miembro: 'statusGpsPosition', lee: F.red('MOST'), velocidad: { miembro: 'statusGpsPositionExtension', lee: F.velocidadRed('MOST') } },
    { id: 'gnss', iface: GNSS, miembro: 'positioning', lee: F.cualquiera },
    { id: 'asisSat', iface: ASIS, miembro: 'gPSPosition', lee: F.cualquiera },
    { id: 'fix', iface: NAV, miembro: 'rawPositionData', lee: F.fix },
    { id: 'asisCalc', iface: ASIS, miembro: 'deadReckoningPosition', lee: F.cualquiera },
    { id: 'nav', iface: NAV, miembro: 'currentLocation', lee: F.navegacion },
];
const INSTANCIA = { [NAV]: 'Main_Instance' };
/** [{ iface, instancia, miembros }]: a qué se suscribe, una vez por servicio. */
const ESCUCHA = [COCHE, RED, PROPIA, SAT, NAV, ASIS, GNSS].map((iface) => ({
    iface, instancia: INSTANCIA[iface] || '1',
    miembros: iface === COCHE ? [VELOCIDAD] : FUENTES.filter((f) => f.iface === iface)
        .reduce((m, f) => m.concat(f.miembro, f.velocidad ? f.velocidad.miembro : []), []),
}));

const VENTANA_MS = 10000;                       // para contar cuántas posiciones nuevas da cada una
const FRESCA_MS = 5000, CALLADA_MS = 10000;     // sin nada tanto tiempo: no se elige; en plena vuelta, se deja
const VENTAJA = 3;                              // tantas posiciones más en la ventana para cambiar de una a otra
const NUEVAS_HORA = 5;                          // en la ventana: con menos, la que trae hora va demasiado despacio
const SE_NOTA_MS = 250, SALTO_MS = 2000, DIA_MS = 86400000;
const DUDA_M = 8;                               // frenando, un mensaje tardío trae una velocidad que ya no es la suya: hasta 7 m
const BIEN = Object.freeze({ ritmo: 0.9, ms: 2000, hdop: 2.5 });
const KMH = 3.6, KMH_POR_CUENTA = 0.015625, VEL_NADA = 65535;
const PARADO_KMH = 5, EN_MARCHA_KMH = 3;

const esNum = (v) => typeof v === 'number' && isFinite(v);
const recientes = (lista, ahora) => lista.filter((t) => ahora - t <= VENTANA_MS);
const limpia = () => ({ clave: null, nuevas: [], ultima: null, conHora: false, conRmc: false, kmh: null, hdop: null });

class Gps {
    constructor(o) {
        this.signals = o.signals; this.reloj = o.reloj; this.log = o.log; this.alFix = o.alFix; this.alPerder = o.alPerder;
        this.enVuelta = false;
        this.subs = {};
        this.fuentes = FUENTES.reduce((m, f) => Object.assign(m, { [f.id]: limpia() }), {});
        this.actual = null; this.hora = null;      // hora: lo que hay que sumar a la del GPS para tener la del reloj
        this.kmh = null; this.odo = 0; this.odoT = o.reloj();
        this.fix = null; this.pasadas = [];
    }

    async empieza() {
        await Promise.all(ESCUCHA.map(async (e) => {
            const manejadores = e.miembros.reduce((h, m) => Object.assign(h, { [m]: (v) => this.recibe(e.iface, m, v) }), {});
            // si una falla, las demás siguen
            try { this.subs[e.iface] = await this.signals.watch(e.iface, e.instancia, manejadores, this.log); } catch (x) { this.log.warn('GPS: ' + e.iface + ': ' + x.message); }
        }));
    }

    /* ---------- lo que llega ---------- */
    recibe(iface, miembro, v) {
        if (iface === COCHE) { this._coche(v && v.speedVehicleCentreOfGravity); return; }
        FUENTES.filter((f) => f.iface === iface).forEach((f) => {
            if (f.miembro === miembro) this._posicion(f, v);
            else if (f.velocidad && f.velocidad.miembro === miembro) this.fuentes[f.id].kmh = f.velocidad.lee(v);
        });
    }

    _coche(cuenta) {
        this._avanza();
        this.kmh = esNum(cuenta) && cuenta !== VEL_NADA ? cuenta * KMH_POR_CUENTA : null;
    }

    /** km/h: la del coche; si no la da, la del GPS; null si nadie la da. */
    _velocidad() { return this.kmh !== null || !this.actual ? this.kmh : this.fuentes[this.actual].kmh; }

    /** Los metros hechos desde la última vez, a la velocidad que se llevaba. */
    _avanza() {
        const t = this.reloj();
        this.odo += (this._velocidad() || 0) / KMH * (t - this.odoT) / 1000;
        this.odoT = t;
    }

    _posicion(f, v) {
        const t = this.reloj(), s = this.fuentes[f.id], p = f.lee(v);
        if (esNum(p.hdop)) s.hdop = p.hdop;
        if (p.clave === null || (s.conRmc && !p.deRmc)) return;      // RMC y GGA dan la misma posición, a veces en dos mensajes
        s.conRmc = !!p.deRmc; s.conHora = esNum(p.utc);
        if (esNum(p.kmh)) s.kmh = p.kmh;
        const nueva = p.clave !== s.clave, despacio = this.kmh !== null && this.kmh < PARADO_KMH;
        if (!nueva && !despacio) return;
        s.clave = p.clave; s.ultima = t;
        s.nuevas = recientes(s.nuevas, t).concat(t);
        if (!this.actual) this._cambia(f.id);
        if (this.actual === f.id) this._pasa(p, t);
    }

    _pasa(p, llego) {
        const t = esNum(p.utc) ? this._cuando(p, llego) : llego, a = this.fix;
        if (a && t <= a.t) return;
        this._avanza();
        const kmh = this._velocidad(), v = kmh !== null ? kmh / KMH : a ? distancia(a, p) / (t - a.t) * 1000 : 0;
        if (kmh === null) this.odo += a ? distancia(a, p) : 0;
        // los metros de cuando estaba ahí, no los de cuando ha llegado el mensaje
        this.fix = { t, lat: p.lat, lon: p.lon, v, odo: kmh === null ? this.odo : this.odo - v * (llego - t) / 1000, llego };
        this.pasadas = recientes(this.pasadas, llego).concat(llego);
        this.alFix(this.fix);
    }

    /** La hora del GPS en ms de nuestro reloj: la primera las pone de acuerdo y, si luego salta, vuelta a empezar. */
    _cuando(p, llego) {
        if (this.hora !== null) {
            const dif = ((p.utc + this.hora - llego) % DIA_MS + 1.5 * DIA_MS) % DIA_MS - DIA_MS / 2;
            if (!this._salta(p, llego + dif, llego)) return llego + dif;
            this.log.info('la hora del GPS ha saltado: ' + Math.round(dif) + ' ms'); this.alPerder();
        }
        this.hora = llego - p.utc;
        return llego;
    }

    /** Los dos relojes no dicen lo mismo: ¿ha saltado la hora del GPS o es un mensaje que llega tarde? Lo dicen los metros. */
    _salta(p, t, llego) {
        const a = this.fix;
        if (!a) return false;
        const deGps = t - a.t, deReloj = llego - a.llego, separan = Math.abs(deGps - deReloj);
        if (separan < SE_NOTA_MS) return false;
        if (Math.min(deGps, deReloj) > HUECO_MS) return true;            // sin posiciones entre medias no hay forma de saberlo
        const kmh = this._velocidad(), v = kmh === null ? a.v : (a.v + kmh / KMH) / 2, metros = distancia(a, p);
        const sobra = Math.abs(metros - v * deGps / 1000) - Math.abs(metros - v * deReloj / 1000);
        if (separan >= SALTO_MS) return sobra > -DUDA_M;                 // casi parado no se distingue: por si acaso
        return sobra > DUDA_M && cuadra(metros, v, deReloj);
    }

    /* ---------- de dónde se lee ---------- */
    tic() {
        const ahora = this.reloj(), coche = this.subs[COCHE];
        if (coche && !coche.available && this.kmh !== null) this._coche(null);
        FUENTES.forEach((f) => { const s = this.fuentes[f.id]; s.nuevas = recientes(s.nuevas, ahora); });
        const frescas = FUENTES.map((f) => f.id).filter((id) => { const u = this.fuentes[id].ultima; return u !== null && ahora - u <= FRESCA_MS; });
        if (!this.actual || !frescas.length) return;
        if (!this.enVuelta) { this._cambia(this._mejor(frescas)); return; }
        if (ahora - this.fuentes[this.actual].ultima <= CALLADA_MS) return;
        this._cambia(this._mejor(frescas));
        this.alPerder();
    }

    /** La que trae su propia hora, si no va muy despacio; si no, la que más posiciones nuevas da. Por poca diferencia no se cambia. */
    _mejor(frescas) {
        const cuantas = (id) => this.fuentes[id].nuevas.length + (id === this.actual ? VENTAJA - 1 : 0);
        const conHora = frescas.filter((id) => this.fuentes[id].conHora && this.fuentes[id].nuevas.length >= NUEVAS_HORA)[0];
        return conHora || frescas.reduce((m, id) => (cuantas(id) > cuantas(m) ? id : m));
    }

    _cambia(id) {
        if (id === this.actual) return;
        this._avanza();
        this.actual = id;
        this.log.info('GPS: se lee de ' + id);
    }

    /* ---------- lo que se sabe ---------- */
    _senal() {
        const p = recientes(this.pasadas, this.reloj()), callado = this.fix ? this.reloj() - this.fix.llego : Infinity;
        if (callado > FRESCA_MS) return 'sin';
        const { hdop } = this.fuentes[this.actual], ritmo = p.length > 1 ? (p.length - 1) * 1000 / (p[p.length - 1] - p[0]) : 0;
        return callado <= BIEN.ms && ritmo >= BIEN.ritmo && (hdop === null || hdop <= BIEN.hdop) ? 'bien' : 'flojo';
    }

    estado() {
        const kmh = this._velocidad();
        return { senal: this._senal(), kmh, enMarcha: kmh !== null && kmh > EN_MARCHA_KMH, fuente: this.actual };
    }
}

module.exports = { Gps, FUENTES, ESCUCHA };
