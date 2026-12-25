'use strict';
/**
 * El cronómetro montado sin pantalla ni coche, para las pruebas de tandas enteras.
 *
 *   monta(o)          un Director con el reloj de las posiciones que se le dan
 *   conCoche(o)       lo mismo, pero con lo que manda el coche: mensajes que pasan por gps.js
 *   carpeta()         una carpeta que se borra al acabar
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { app } = require('./comun');

const { lista } = app('circuitos'), { Almacen } = app('almacen'), { Director } = app('director'), { Gps } = app('gps');
const GPS = Object.freeze({ senal: 'bien', kmh: 100, enMarcha: true, fuente: 'nmea' });
const MANANA = new Date(2026, 11, 25, 10, 0, 0).getTime(), LISTA = lista();
const RED = 'de.bmw.infotainment.GPSData', SAT = 'de.bmw.infotainment.SatellitePositioning', COCHE = 'de.bmw.infotainment.vehicle.Vehicle2';

const carpetas = [];
const carpeta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'crono-')); carpetas.push(d); return d; };
process.on('exit', () => carpetas.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const log = { info: () => undefined, warn: () => undefined };

/** da(fixes, cada): cada(estado, fix) después de cada posición. */
function monta(o) {
    o = o || {};
    const reloj = { t: 0 }, ajustes = { record: false, prueba: !!o.prueba, quitadas: 0 };
    const almacen = o.almacen || new Almacen({ dir: o.dir || null, log, pid: o.pid });
    const d = new Director({
        almacen, circuitos: o.circuitos || LISTA, log, fecha: () => new Date((o.empieza || MANANA) + reloj.t),
        ajustes: { contraRecord: () => ajustes.record, prueba: () => ajustes.prueba, quitaPrueba: () => { ajustes.quitadas++; ajustes.prueba = false; } },
    });
    if (o.pantalla) d.pantalla(true);
    const estado = (mas) => d.estado(reloj.t + (mas || 0), GPS);
    const da = (fixes, cada) => fixes.forEach((f) => { reloj.t = f.llego; d.fix(f); if (cada) cada(estado(), f); });
    return { d, almacen, ajustes, estado, da, reloj, vueltas: () => almacen.sesiones().map((s) => s.vueltas) };
}

/* ---------------- lo que manda el coche ---------------- */
const dos = (n) => (n < 10 ? '0' : '') + n;
const suma = (s) => '$' + s + '*' + ('0' + Array.from(s).reduce((x, c) => x ^ c.charCodeAt(0), 0).toString(16).toUpperCase()).slice(-2);
const hhmmss = (ms) => { const s = Math.floor(ms / 1000) % 86400; return dos(Math.floor(s / 3600)) + dos(Math.floor(s / 60) % 60) + dos(s % 60) + '.' + ('00' + ms % 1000).slice(-3); };
const grados = (x, cifras) => { const g = Math.floor(x); return ('00' + g).slice(-cifras) + ('0' + ((x - g) * 60).toFixed(5)).slice(-8); };
const letra = (x, cifras, si, no) => grados(Math.abs(x), cifras) + ',' + (x < 0 ? no : si);
/** La posición de f en una frase NMEA con esa hora (ms del día), y en la red del coche, que no la trae. */
const enNmea = (f, utc) => ({ nmeaString: suma('GNRMC,' + hhmmss(Math.round(utc) % 86400000) + ',A,' + letra(f.lat, 2, 'N', 'S') + ',' + letra(f.lon, 3, 'E', 'W') + ',,,251226,,,A') + '\r\n' });
const enRed = (f) => ({ statusGPSLatitudeCAN: Math.round(f.lat * 3600000) + 2147483648, statusGPSLongitudeCAN: Math.round(f.lon * 3600000) + 2147483648 });
const enCoche = (v) => ({ speedVehicleCentreOfGravity: Math.round(v * 3.6 / 0.015625) });
const MEDIODIA = 43200000;

/**
 * da(fixes, { llega, utc, red, nmea }): las posiciones tal como las ve el coche, por gps.js.
 *   llega(f, i)      ms del reloj en que llega el mensaje de f; nunca antes que el anterior
 *   utc(f)           la hora que trae, en ms; por defecto, la buena
 *   nmea, red (i)    si esa fuente manda la posición i
 */
function conCoche(o) {
    const m = monta(o), reloj = { t: 0 }, cuenta = { perdidas: 0 };
    const gps = new Gps({ signals: {}, reloj: () => reloj.t, log, alFix: (f) => m.da([f]), alPerder: () => { cuenta.perdidas++; m.d.perdida(); } });
    const da = (fixes, q) => fixes.forEach((f, i) => {
        reloj.t = Math.max(reloj.t + 0.5, q.llega ? q.llega(f, i) : f.t + 5000);
        gps.recibe(COCHE, 'statusCarSpeed2', enCoche(f.v));
        if (q.red && q.red(i)) gps.recibe(RED, 'GPSPositionCAN', enRed(f));
        if (q.nmea && q.nmea(i)) gps.recibe(SAT, 'updatePosition', enNmea(f, MEDIODIA + (q.utc ? q.utc(f) : f.t)));
        gps.enVuelta = m.d.enVuelta; gps.tic();
        if (q.despues) q.despues(m);
    });
    return Object.assign({}, m, { gps, cuenta, coche: da, relojCoche: reloj });
}

module.exports = { monta, conCoche, carpeta, log, GPS, MANANA, LISTA, suma, hhmmss, grados, enNmea, enRed, RED, SAT, COCHE };
