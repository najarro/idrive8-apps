'use strict';
/**
 * sonda.js - escucha todas las fuentes de posición del coche y mide qué llega de cada una. Solo lee.
 *
 *   const s = new Sonda({ signals, log, reloj, faltan });
 *   await s.empieza()      se suscribe a todo
 *   s.pregunta()           una vez por segundo: lee las que callan, por si solo contestan cuando se les pregunta
 *   s.estado()             lo que hay que pintar; s.informe(), lo mismo en líneas de texto; s.aCero(), borrón y cuenta nueva
 *   s.recibe(iface, miembro, valor)     por donde entra cada mensaje, del coche o de la demostración
 *
 * reloj: ms de un reloj que solo avanza (el del coche salta al arrancar). faltan: kit/missing-interfaces.json, lo que la
 * instalación ha quitado porque este coche no lo tiene.
 *
 * Los mensajes por segundo no bastan: una fuente puede repetir diez veces la misma posición. Por eso se miden aparte las
 * posiciones nuevas, y solo en marcha, que parado no cambian. Las posiciones no se enseñan ni se guardan.
 */
const F = require('./formatos');
const { Medidor } = require('./medidor');

const NAV = 'de.bmw.infotainment.navigation.positioning.Positioning', PROPIA = 'de.bmw.infotainment.navigation.PositioningCAN';
const RED = 'de.bmw.infotainment.GPSData', SAT = 'de.bmw.infotainment.SatellitePositioning';
const ASIS = 'de.bmw.infotainment.navigation.externalize.adasng.Positioning', GNSS = 'de.bmw.sensors.gnss.GnssPositioning';
const COCHE = 'de.bmw.infotainment.vehicle.Vehicle2', VELOCIDAD = 'statusCarSpeed2';

// campo: guarda su último valor y se le puede preguntar; las demás son avisos sueltos
const FUENTES = [
    { id: 'red', nombre: 'GPS en la red del coche', iface: RED, miembro: 'GPSPositionCAN', lee: F.red('CAN'), campo: true, velocidad: { miembro: 'GPSPositionExtendedCAN', lee: F.velocidadRed('CAN') } },
    { id: 'propia', nombre: 'Receptor de la pantalla', iface: PROPIA, miembro: 'statusGpsPosition', lee: F.red('MOST'), campo: true, velocidad: { miembro: 'statusGpsPositionExtension', lee: F.velocidadRed('MOST') } },
    { id: 'nmea', nombre: 'Frases NMEA del receptor', iface: SAT, miembro: 'updatePosition', lee: F.nmea },
    { id: 'nav', nombre: 'Navegación, en el mapa', iface: NAV, miembro: 'currentLocation', lee: F.navegacion, campo: true },
    { id: 'fix', nombre: 'Navegación, satélites', iface: NAV, miembro: 'rawPositionData', lee: F.fix, campo: true },
    { id: 'asisCalc', nombre: 'Asistentes, calculada', iface: ASIS, miembro: 'deadReckoningPosition', lee: F.cualquiera },
    { id: 'asisSat', nombre: 'Asistentes, satélites', iface: ASIS, miembro: 'gPSPosition', lee: F.cualquiera },
    { id: 'gnss', nombre: 'Unidad de satélites', iface: GNSS, miembro: 'positioning', lee: F.cualquiera },
];
const INSTANCIA = { [NAV]: 'Main_Instance' };
/** [{ iface, instancia, miembros }]: a qué se suscribe, una vez por servicio. */
const ESCUCHA = [COCHE, RED, PROPIA, SAT, NAV, ASIS, GNSS].map((iface) => ({
    iface, instancia: INSTANCIA[iface] || '1',
    miembros: iface === COCHE ? [VELOCIDAD] : FUENTES.filter((f) => f.iface === iface)
        .reduce((m, f) => m.concat(f.miembro, f.velocidad ? f.velocidad.miembro : []), []),
}));

const CALLADA_MS = 5000;                    // sin mensajes tanto tiempo: ya no llega
const SILENCIO_MS = 3000, LEER_MS = 3000, FALLOS = 3;
const EN_MARCHA_KMH = 5, KMH = 0.015625, VEL_NADA = 65535;
const HUECOS_MIN = 5;                       // con menos no se dice cuál es la mejor
const DIA_MS = 86400000, DESFASES = 120;
const LINEA_MAX = 300;                      // lo que cabe de una línea en el QR del registro (kit/runtime/qrlog.js)

const coma = (v, dec) => (v === null ? '--' : v.toFixed(dec).replace('.', ','));
const ms = (v) => (v === null ? '--' : String(Math.round(v)));

/** Lo medido de una fuente, vacío. */
const limpia = () => ({
    mensajes: new Medidor(), nuevas: new Medidor(), ultimo: null, clave: null, conPosicion: false, conRmc: false,
    leida: null, lecturas: 0, distintas: 0, fallos: 0, preguntando: false,
    kmh: null, bruto: null, rapida: null, satelites: null, hdop: null, malas: 0, desfases: [],
});

/** Lee un campo como lo hace el kit (kit/runtime/signals.js), en un turno nuevo: dentro de otra promesa puede bloquearse. */
const lee = (proxy, miembro) => new Promise((si, no) => setImmediate(() => {
    try { proxy.getValue(miembro, LEER_MS).then(si, no); } catch (e) { no(e); }
}));

/** Cuánto varía (del 5 al 95 %) lo que tarda en llegar un mensaje desde la hora que trae escrita. */
function baile(desfases) {
    if (desfases.length < HUECOS_MIN) return null;
    const cero = desfases[0], d = desfases.map((x) => ((x - cero + 1.5 * DIA_MS) % DIA_MS) - DIA_MS / 2).sort((a, b) => a - b), n = d.length - 1;
    return Math.round(d[Math.ceil(n * 0.95)] - d[Math.floor(n * 0.05)]);
}

class Sonda {
    constructor(o) {
        this.signals = o.signals; this.log = o.log; this.reloj = o.reloj; this.faltan = Object.keys(o.faltan || {});
        this.subs = {}; this.formatos = {};
        this.kmh = null;           // no se borra al empezar de cero: parado, el coche no la repite
        this.aCero();
    }

    aCero() {
        this.desde = this.reloj();
        this.velocidad = new Medidor();
        this.medido = FUENTES.reduce((m, f) => Object.assign(m, { [f.id]: limpia() }), {});
    }

    async empieza() {
        await Promise.all(ESCUCHA.map(async (e) => {
            const manejadores = e.miembros.reduce((h, m) => Object.assign(h, { [m]: (v) => this.recibe(e.iface, m, v) }), {});
            this.subs[e.iface] = await this.signals.watch(e.iface, e.instancia, manejadores, this.log);
        }));
    }

    /* ---------- lo que llega ---------- */
    recibe(iface, miembro, v) {
        this._formato(miembro, v);
        if (iface === COCHE) { this._coche(v); return; }
        FUENTES.filter((f) => f.iface === iface).forEach((f) => {
            if (f.miembro === miembro) this._posicion(f, v);
            else if (f.velocidad && f.velocidad.miembro === miembro) this._velocidad(f, f.velocidad.lee(v));
        });
    }

    /** Cómo es el primer mensaje de cada clase, al registro: sin valores. */
    _formato(miembro, v) {
        if (this.formatos[miembro]) return;
        this.formatos[miembro] = true;
        this.log.info(('formato ' + miembro + ': ' + F.miembros(v)).slice(0, LINEA_MAX));
    }

    get enMarcha() { return this.kmh === null || this.kmh > EN_MARCHA_KMH; }       // sin velocidad no se sabe: se mide igual

    _coche(v) {
        const raw = v && v.speedVehicleCentreOfGravity;
        this.kmh = typeof raw === 'number' && isFinite(raw) && raw !== VEL_NADA ? raw * KMH : null;
        this.velocidad.nuevo(this.reloj());
        // parado, el tiempo hasta la siguiente posición no dice nada de la fuente
        if (!this.enMarcha) FUENTES.forEach((f) => this.medido[f.id].nuevas.corte());
    }

    _posicion(f, v) {
        const t = this.reloj(), m = this.medido[f.id], p = f.lee(v);
        m.mensajes.nuevo(t); m.ultimo = t;
        m.leida = null; m.distintas = 0;
        m.conPosicion = p.clave !== null;
        if (p.deRmc) m.conRmc = true;
        if (typeof p.satelites === 'number') m.satelites = p.satelites;
        if (typeof p.hdop === 'number') m.hdop = p.hdop;
        m.malas += p.malas || 0;
        if (typeof p.kmh === 'number') this._velocidad(f, { kmh: p.kmh, bruto: null });
        if (typeof p.utc === 'number') m.desfases = m.desfases.concat(t - p.utc).slice(-DESFASES);
        // RMC y GGA dan la misma posición, a veces en dos mensajes: con RMC, la de GGA no cuenta
        if (m.conRmc && !p.deRmc) return;
        (p.claves || [p.clave]).forEach((clave) => {
            if (clave === null || clave === m.clave) return;
            m.clave = clave;
            if (this.enMarcha) m.nuevas.nuevo(t);
        });
    }

    _velocidad(f, x) {
        const m = this.medido[f.id];
        m.kmh = x.kmh; m.bruto = x.bruto;
        // las dos velocidades en el momento más rápido: para comprobar la escala
        if (this.kmh !== null && (!m.rapida || this.kmh > m.rapida.coche)) m.rapida = { gps: x.kmh, bruto: x.bruto, coche: this.kmh };
    }

    /* ---------- preguntar a las que callan ---------- */
    pregunta() {
        const ahora = this.reloj();
        return Promise.all(FUENTES.map((f) => {
            const m = this.medido[f.id], sub = this.subs[f.iface], hay = !!(sub && sub.available);
            if (!hay && !this._fresca(m, ahora, CALLADA_MS)) { m.mensajes.corte(); m.nuevas.corte(); }
            if (!f.campo || !hay || !sub.proxy || m.preguntando || m.fallos >= FALLOS || this._fresca(m, ahora, SILENCIO_MS - 1)) return null;
            m.preguntando = true;
            return lee(sub.proxy, f.miembro)
                .then((v) => { m.fallos = 0; this._leido(f, m, v); }, (e) => this._fallo(f, m, e))
                .then(() => { m.preguntando = false; });
        }));
    }

    _leido(f, m, v) {
        const clave = f.lee(v).clave, antes = m.leida === null ? m.clave : m.leida;
        m.lecturas++;
        if (clave === null) return;
        if (clave !== antes) m.distintas++;
        m.leida = clave;
    }

    _fallo(f, m, e) {
        m.fallos++;
        if (m.fallos === FALLOS) this.log.info(f.id + ': no contesta al preguntarle (' + (e && e.message || e) + ')');
    }

    /* ---------- lo que se sabe ---------- */
    _fresca(m, ahora, limite) { return m.ultimo !== null && ahora - m.ultimo <= limite; }

    _falta(f) {
        const sub = this.subs[f.iface];
        return !!(sub && sub.error) || this.faltan.some((k) => k === f.iface ||
            (k.indexOf(f.iface + ': ') === 0 && k.slice(f.iface.length + 2).split(', ').some((q) => q === f.miembro || q === f.miembro + ' (rs)' || /^instance /.test(q))));
    }

    _situacion(f, m, ahora) {
        if (this._falta(f)) return 'falta';
        const sub = this.subs[f.iface], fresca = this._fresca(m, ahora, CALLADA_MS);
        if (!fresca && !(sub && sub.available)) return 'espera';
        if (fresca && m.mensajes.total > 1) return m.conPosicion ? 'llega' : 'sinfix';
        if (m.distintas > 1) return 'pregunta';
        return m.mensajes.total || m.lecturas ? 'quieta' : 'muda';
    }

    /** { fuentes: [...], mejor, enMarcha, segundos, coche: { kmh, ritmo } } */
    estado() {
        const ahora = this.reloj();
        const fuentes = FUENTES.map((f) => {
            const m = this.medido[f.id];
            return {
                id: f.id, nombre: f.nombre, situacion: this._situacion(f, m, ahora), mensajes: m.mensajes.datos(), nuevas: m.nuevas.datos(),
                callada: m.ultimo === null ? null : ahora - m.ultimo, lecturas: m.lecturas, kmh: m.kmh, bruto: m.bruto, rapida: m.rapida,
                satelites: m.satelites, hdop: m.hdop, malas: m.malas, baile: baile(m.desfases),
            };
        });
        // la que más posiciones nuevas da en marcha; a igual ritmo, la que trae su propia hora
        const orden = (f) => Math.round(f.nuevas.ritmo * 10) + (f.baile === null ? 0 : 0.5);
        const mejor = fuentes.filter((f) => f.nuevas.huecos >= HUECOS_MIN && f.nuevas.ritmo !== null).sort((a, b) => orden(b) - orden(a))[0] || null;
        return { fuentes, mejor, enMarcha: this.enMarcha, segundos: Math.round((ahora - this.desde) / 1000), coche: { kmh: this.kmh, ritmo: this.velocidad.datos().ritmo } };
    }

    /** Una línea general y una por fuente: para el registro y el QR. */
    informe() {
        const e = this.estado();
        const general = e.segundos + ' s midiendo; velocidad del coche ' + coma(e.coche.ritmo, 1) + '/s; la mejor: ' + (e.mejor ? e.mejor.id : 'ninguna');
        return [general].concat(e.fuentes.map((f) => {
            const n = f.nuevas, r = f.rapida;
            return (f.id + ': ' + [
                f.situacion,
                f.mensajes.total && f.mensajes.total + ' mensajes, ' + coma(f.mensajes.ritmo, 2) + '/s',
                n.huecos && 'nuevas ' + coma(n.ritmo, 2) + '/s, cada ' + [n.min, n.tipico, n.max].map(ms).join('/') + ' ms',
                f.lecturas && f.lecturas + ' lecturas',
                f.satelites !== null && f.satelites + ' satelites, HDOP ' + coma(f.hdop, 1),
                f.baile !== null && 'baile ' + f.baile + ' ms',
                f.malas && f.malas + ' frases rotas',
                r && 'GPS ' + coma(r.gps, 1) + ' km/h con el coche a ' + coma(r.coche, 1) + ' km/h' + (r.bruto === null ? '' : ' (' + r.bruto + ')'),
            ].filter(Boolean).join('; ')).slice(0, LINEA_MAX);
        }));
    }
}

module.exports = { Sonda, FUENTES, ESCUCHA, coma };
