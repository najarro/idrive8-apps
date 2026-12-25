'use strict';
/**
 * demo.js - un coche inventado para ver la pantalla sin coche. Sus mensajes entran en la sonda por el mismo sitio que los
 * de verdad. Las cifras son de mentira: no dicen qué hará un M2.
 *
 *   const d = new Demo(sonda);  d.paso(t)     manda lo que toque hasta el ms t
 */
const { ESCUCHA } = require('./sonda');

const de = (miembro) => ESCUCHA.find((e) => e.miembros.indexOf(miembro) >= 0).iface;
const conSuma = (s) => '$' + s + '*' + ('0' + Array.from(s).reduce((x, c) => x ^ c.charCodeAt(0), 0).toString(16).toUpperCase()).slice(-2);
const dos = (n) => ('0' + n).slice(-2);

const kmh = (t) => 90 + 40 * Math.sin(t / 9000);
const centesimas = (t) => 32768 + Math.round(kmh(t) / 3.6 * 100);
const grados = (t) => 48.1173 + t * 1e-7;
const nmea = (t) => {
    const s = Math.floor(t / 1000), hora = dos(12 + Math.floor(s / 3600) % 12) + dos(Math.floor(s / 60) % 60) + dos(s % 60) + '.00';
    const lat = '48' + ((grados(t) - 48) * 60).toFixed(5).replace(/^(\d)\./, '0$1.');
    return [conSuma('GNRMC,' + hora + ',A,' + lat + ',N,01131.00000,E,' + (kmh(t) / 1.852).toFixed(2) + ',084.4,251226,,,A'),
        conSuma('GNGGA,' + hora + ',' + lat + ',N,01131.00000,E,1,14,0.8,545.4,M,46.9,M,,')].join('\r\n');
};

// [miembro, cada cuántos ms, retraso que varía, el mensaje]
const MANDA = [
    ['statusCarSpeed2', 100, 0, (t) => ({ speedVehicleCentreOfGravity: Math.round(kmh(t) / 0.015625) })],
    ['GPSPositionCAN', 1000, 30, (t) => ({ statusGPSLatitudeCAN: Math.round(grados(t) * 3600000) + 2147483648, statusGPSLongitudeCAN: 2188943648 })],
    ['GPSPositionExtendedCAN', 1000, 30, (t) => ({ speedGPSCAN: centesimas(t) })],
    ['updatePosition', 1000, 60, (t) => ({ nmeaString: nmea(t) })],
    ['currentLocation', 1000, 200, (t) => ({ latitude: grados(t), longitude: 11.5167, coordinatesValid: true })],
    ['rawPositionData', 1000, 60, () => ({ fixType: 0 })],
];
const SIN_SERVICIO = ['positioning'];

class Demo {
    constructor(sonda) {
        this.sonda = sonda;
        this.siguiente = MANDA.map(() => 0);
        this.desde = null;
        ESCUCHA.forEach((e) => {
            const falta = SIN_SERVICIO.some((m) => e.miembros.indexOf(m) >= 0);
            sonda.subs[e.iface] = { available: !falta, error: falta ? 'demo' : null, proxy: null };
        });
    }

    paso(reloj) {
        if (this.desde === null) this.desde = reloj;           // el reloj cuenta desde que se encendió la pantalla
        const t = reloj - this.desde;
        MANDA.forEach(([miembro, cada, varia, mensaje], i) => {
            if (t < this.siguiente[i]) return;
            this.sonda.recibe(de(miembro), miembro, mensaje(t));
            const vez = Math.floor(t / cada) + 1;
            this.siguiente[i] = vez * cada + (varia ? (vez * 37) % varia : 0);
        });
    }
}

module.exports = { Demo };
