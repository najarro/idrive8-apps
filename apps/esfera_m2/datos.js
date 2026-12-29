'use strict';
/**
 * datos.js - lo último que ha dicho el coche y si todavía vale. No se inventa nada: lo que no se sabe es null.
 *
 *   ESCUCHA                      las señales que hacen falta: [{ iface, campos, pollMs }]     pollMs: además, pedirla cada tanto
 *   const d = new Datos({ reloj })                reloj(): ms que solo avanzan
 *   d.recibe(campo, valor)       cada mensaje del coche
 *   d.servicio(iface, hay)       si ese servicio sigue ahí: al irse se lleva sus datos
 *   d.condicion(n)               el estado del coche (kit/condition.js)
 *   d.lee()                      { rpm, marcha, kmh, encendido }
 *   d.ritmo()                    { mensajes, hueco }     de revoluciones desde la última vez; hueco: el mayor, en ms
 *
 * El car.js del kit se queda con el último valor bueno aunque el coche diga «sin valor». Aquí eso es un dato perdido.
 */
const Car = require('./kit/car');

const CDS = 'de.bmw.infotainment.vehicle.CDS', VEHICULO = 'de.bmw.infotainment.vehicle.Vehicle2';
const INFO = 'de.bmw.infrastructure.VehicleInformation', MOTOR = 'de.bmw.powertrain.Powertrain';
const CUADRO = 'de.bmw.infotainment.displaydataserver.DisplayDataServer';
const ESCUCHA = [
    { iface: CDS, campos: ['statusEngineSpeed2'] },
    { iface: VEHICULO, campos: ['statusCarSpeed2'], pollMs: 2000 },     // parado, el coche puede no repetirla
    { iface: INFO, campos: ['statusGearboxDrive', 'DataPowerTrain2'] },
    { iface: MOTOR, campos: ['dataDisplayGearboxSecure'] },
    { iface: CUADRO, campos: ['functionalLibraryData'] },
];
// de dónde sale la marcha, en orden: vale la primera que diga algo claro. Las dos últimas son las de un manual
const FUENTES_MARCHA = ['statusGearboxDrive', 'DataPowerTrain2', 'dataDisplayGearboxSecure', 'functionalLibraryData'];

const RPM_CADUCA_MS = 1000, KMH_CADUCA_MS = 6000;
const RPM_ESCALA = 0.25, KMH_ESCALA = 0.015625, SIN_VALOR = 65535;
const RPM_MINIMA = 400;                      // por debajo, el motor está parado: el coche deja a veces un resto de 160
const APAGADO = 5;                           // condition.js: de 1 a 5, el contacto está quitado
const PALANCA = { P: 'P', R: 'R', N: 'N', D: 'D', 1: 'P', 2: 'R', 3: 'N', 4: 'D' };

const numero = (x, escala) => (typeof x === 'number' && isFinite(x) && x !== SIN_VALOR ? x * escala : null);

/** De una marcha y una posición de palanca a lo que se enseña; null si no queda claro (N o P sin saber cuál). */
function letra(marcha, palanca) {
    if (palanca === 'P' || palanca === 'R' || palanca === 'N') return palanca;
    if (marcha > 0) return String(marcha);
    return marcha === -1 ? 'R' : palanca === 'D' ? 'D' : null;
}
const deCoche = (x) => (x ? letra(x.gear, x.stage) : null);

/** Cómo se lee cada campo. Un mensaje roto da null. */
const LEE = {
    statusEngineSpeed2: (v) => { const n = numero(v.actualValueRPMEngineCrankshaft, RPM_ESCALA); return n !== null && n < RPM_MINIMA ? 0 : n; },
    statusCarSpeed2: (v) => numero(v.speedVehicleCentreOfGravity, KMH_ESCALA),
    statusGearboxDrive: (v) => letra(Car.gearOf(v.statusActualGearDrive), PALANCA[v.statusActualStageDrive]),
    DataPowerTrain2: (v) => deCoche(Car.selectionOf(v.statusGearSelectionDrive)),
    dataDisplayGearboxSecure: (v) => deCoche(Car.displayGearOf(v)),
    functionalLibraryData: (v) => deCoche(Car.dataGearOf(v.currentGear)),
};

class Datos {
    constructor(o) {
        this.reloj = o.reloj;
        this.ultimo = {};                    // campo -> { valor, t }
        this.hay = {};                       // servicio -> si estaba la última vez que se miró
        this.cuenta = { mensajes: 0, hueco: 0 };
        this.encendido = true;               // sin noticia del contacto se enseña: lo que no llegue saldrá como «—»
    }

    recibe(campo, v) {
        if (!LEE[campo]) return;
        const t = this.reloj(), antes = this.ultimo[campo];
        if (campo === 'statusEngineSpeed2') this.cuenta = { mensajes: this.cuenta.mensajes + 1, hueco: Math.max(this.cuenta.hueco, antes ? t - antes.t : 0) };
        this.ultimo[campo] = { valor: v && typeof v === 'object' ? LEE[campo](v) : null, t };
    }

    ritmo() { const c = this.cuenta; this.cuenta = { mensajes: 0, hueco: 0 }; return c; }

    servicio(iface, hay) {
        const estaba = this.hay[iface];
        this.hay[iface] = hay;
        if (!estaba || hay) return;
        ESCUCHA.filter((e) => e.iface === iface).forEach((e) => e.campos.forEach((c) => { delete this.ultimo[c]; }));
    }

    condicion(n) { this.encendido = !(n <= APAGADO); }

    _valor(campo) { return this.ultimo[campo] ? this.ultimo[campo].valor : null; }

    _reciente(campo, ms) { return !!this.ultimo[campo] && this.reloj() - this.ultimo[campo].t <= ms; }

    lee() {
        if (!this.encendido) return { rpm: null, marcha: null, kmh: null, encendido: false };
        const rpm = this._valor('statusEngineSpeed2'), marchas = FUENTES_MARCHA.map((c) => this._valor(c)).filter((m) => m !== null);
        return {
            // con el motor parado el coche puede dejar de avisar: un 0 no caduca
            rpm: rpm === 0 || this._reciente('statusEngineSpeed2', RPM_CADUCA_MS) ? rpm : null,
            marcha: marchas.length ? marchas[0] : null,
            kmh: this._reciente('statusCarSpeed2', KMH_CADUCA_MS) ? this._valor('statusCarSpeed2') : null,
            encendido: true,
        };
    }
}

module.exports = { Datos, ESCUCHA, APAGADO };
