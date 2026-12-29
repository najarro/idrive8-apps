'use strict';
/**
 * demo.js - un coche inventado para ver la pantalla sin coche. Sus mensajes entran en la sonda por el mismo sitio que los
 * de verdad. Las cifras son de mentira: no dicen qué hará un M2.
 *
 *   const d = new Demo(sonda);  d.paso(t)     manda lo que toque hasta el ms t
 *   discoInventado(ARCHIVOS)                  un USB con una memoria y un teléfono, con la forma de fs, para usb.js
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

/* ---------------- el USB ---------------- */
const aparato = (puerto, numero, id, clase) => ({
    [puerto + '/idVendor']: id.slice(0, 4), [puerto + '/idProduct']: id.slice(5), [puerto + '/bDeviceClass']: '00', [puerto + '/speed']: '480',
    [puerto + '/busnum']: '1', [puerto + '/devnum']: String(numero), [puerto + ':1.0/bInterfaceClass']: clase,
});
const enSys = (o) => Object.keys(o).reduce((r, k) => Object.assign(r, { ['/sys/bus/usb/devices/' + k]: o[k] }), {});
const ARCHIVOS = Object.freeze(Object.assign({
    '/etc/group': 'root:x:0:\ntm_oap_app:x:800:\nmgu_usb:x:904:\n', '/proc/sys/kernel/osrelease': '4.14.0-prueba\n',
    '/sys/bus/usb/drivers/hub/x': '', '/sys/bus/usb/drivers/usb-storage/x': '', '/sys/bus/usb/drivers/usbfs/x': '',
    '/dev/bus/usb/001/004': { modo: 0o20664, gid: 904 }, '/dev/bus/usb/001/005': { modo: 0o20664, gid: 904 },
}, enSys(Object.assign({ 'usb1/authorized_default': '1', 'usb1/bDeviceClass': '09' }, aparato('1-2', 4, '0781:5567', '08'), aparato('1-4', 5, '05ac:12a8', '06')))));

/** Esos archivos con la forma de fs; un Error en vez de texto: no se deja leer. */
function discoInventado(archivos) {
    const falla = (code) => { throw Object.assign(new Error(code), { code }); };
    const da = (ruta) => { const v = archivos[ruta]; return v === undefined ? falla('ENOENT') : v instanceof Error ? falla(v.message) : v; };
    return {
        readFileSync: da, statSync: (ruta) => { const n = da(ruta); return { mode: n.modo, gid: n.gid }; },
        readdirSync(ruta) {
            const dentro = Object.keys(archivos).filter((k) => k.indexOf(ruta + '/') === 0).map((k) => k.slice(ruta.length + 1).split('/')[0]);
            return dentro.length ? Array.from(new Set(dentro)) : falla('ENOENT');
        },
    };
}

module.exports = { Demo, discoInventado, ARCHIVOS };
