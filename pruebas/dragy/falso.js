'use strict';
/**
 * Un Dragy Pro inventado, con la forma del Bluetooth del navegador. Solo transmite si se le saluda bien.
 *
 *   falso(o)    { requestDevice, getAvailability }
 *       hz 25, trozo 20      posiciones por segundo y bytes de cada aviso
 *       satelites 14         con 0, sin posición ni hora
 *       pierde 0             se salta una posición de cada tantas
 *       mudo, fallos, sinInfo
 *   trama(clase, id, datos)  un mensaje UBX entero
 *   posicion(o)              los 92 bytes de un NAV-PVT
 */
(function (fuera) {
    const CORTO = (n) => '0000' + n.toString(16).padStart(4, '0') + '-0000-1000-8000-00805f9b34fb';
    const vista = (bytes) => new DataView(Uint8Array.from(bytes).buffer);
    const ascii = (texto) => Array.from(texto, (c) => c.charCodeAt(0));

    function trama(clase, id, datos) {
        const cuerpo = [clase, id, datos.length & 255, datos.length >> 8].concat(Array.from(datos));
        let a = 0, b = 0;
        cuerpo.forEach((x) => { a = (a + x) & 255; b = (b + a) & 255; });
        return [0xB5, 0x62].concat(cuerpo, a, b);
    }

    function posicion(o) {
        const d = new DataView(new ArrayBuffer(92)), h = new Date(o.utc), hay = o.satelites > 0;
        d.setUint32(0, o.itow, true); d.setUint16(4, h.getUTCFullYear(), true);
        [h.getUTCMonth() + 1, h.getUTCDate(), h.getUTCHours(), h.getUTCMinutes(), h.getUTCSeconds(), hay ? 7 : 0].forEach((x, i) => d.setUint8(6 + i, x));
        d.setUint32(12, 25, true); d.setInt32(16, h.getUTCMilliseconds() * 1e6, true);
        d.setUint8(20, hay ? 3 : 0); d.setUint8(21, hay ? 1 : 0); d.setUint8(23, o.satelites);
        d.setInt32(24, Math.round(o.lon * 1e7), true); d.setInt32(28, Math.round(o.lat * 1e7), true);
        d.setUint32(40, hay ? 900 : 4294967295, true); d.setInt32(60, Math.round((o.v || 0) * 1000), true); d.setUint32(68, 80, true);
        return new Uint8Array(d.buffer);
    }

    function eventos() {
        const oyen = {};
        return {
            addEventListener: (que, fn) => { oyen[que] = (oyen[que] || []).concat(fn); },
            avisa: (que, target) => (oyen[que] || []).forEach((fn) => fn({ target })),
        };
    }

    function falso(opciones) {
        const o = Object.assign({ hz: 25, trozo: 20, satelites: 14, pierde: 0, mudo: false, fallos: 0, sinInfo: false, nombre: 'DRG70-A1B2C3' }, opciones);
        const reto = [0x5A, 0x3C, 9, 9], estado = { fallos: o.fallos, saludado: false, reloj: null };
        const aparato = Object.assign({ name: o.nombre }, eventos()), flujo = Object.assign({ value: null }, eventos());
        const manda = (bytes) => { for (let i = 0; i < bytes.length; i += o.trozo) { flujo.value = vista(bytes.slice(i, i + o.trozo)); flujo.avisa('characteristicvaluechanged', flujo); } };
        const para = () => { clearInterval(estado.reloj); estado.reloj = null; };
        function transmite() {
            let n = 0; const cada = 1000 / o.hz, empieza = Date.now();
            estado.reloj = setInterval(() => {
                while (empieza + n * cada <= Date.now()) {
                    n++;
                    if (o.pierde && n % o.pierde === 0) continue;
                    manda(trama(1, 7, posicion({ itow: 1000 + n * cada, utc: empieza + n * cada, satelites: o.satelites, lat: 40 + Math.sin(n) * 5e-7, lon: -3 + Math.cos(n) * 5e-7 })));
                    if (n % o.hz === 0) manda(trama(1, 4, new Uint8Array(18)));
                }
            }, 5);
        }
        const lee = (bytes) => ({ readValue: async () => vista(bytes) });
        const SERVICIOS = {
            [CORTO(0xFD00)]: {
                [CORTO(0xFD02)]: Object.assign(flujo, { startNotifications: async () => flujo }),
                [CORTO(0xFD03)]: Object.assign(lee(reto), { writeValueWithResponse: async (b) => {
                    estado.saludado = Array.from(new Uint8Array(b.buffer || b)).join() === [reto[0], reto[1], reto[0] ^ reto[1], reto[0] & reto[1]].join();
                    if (estado.saludado && !o.mudo) transmite();
                } }),
                [CORTO(0xFD04)]: lee([1, 84]),
            },
            [CORTO(0x180A)]: o.sinInfo ? null : { [CORTO(0x2A24)]: lee(ascii('DRG70')), [CORTO(0x2A26)]: lee(ascii('2.1.7\0')) },
        };
        const busca = async (donde, uuid) => { if (!donde[uuid]) throw Object.assign(new Error('no está ' + uuid), { name: 'NotFoundError' }); return donde[uuid]; };
        const gatt = {
            connected: false,
            connect: async () => { if (estado.fallos-- > 0) throw Object.assign(new Error('GATT'), { name: 'NetworkError' }); gatt.connected = true; return gatt; },
            disconnect: () => { para(); gatt.connected = false; aparato.avisa('gattserverdisconnected', aparato); },
            getPrimaryService: async (uuid) => { const s = await busca(SERVICIOS, uuid); return { getCharacteristic: (c) => busca(s, c) }; },
        };
        aparato.gatt = gatt;
        return { requestDevice: async (filtro) => { falso.filtro = filtro; return aparato; }, getAvailability: async () => true };
    }

    Object.assign(fuera, { falso, trama, posicion });
}(typeof module === 'undefined' ? (window.Falso = {}) : module.exports));
