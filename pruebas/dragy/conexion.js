'use strict';
/**
 * Conecta con un Dragy Pro desde el navegador (Web Bluetooth) y le escucha. Vale en node con un Bluetooth simulado.
 *
 *   conecta(navigator.bluetooth, { paso, llega, corte }) -> { datos, corta }
 *       paso(p)             elige, conecta, saluda, recibe
 *       llega(bytes, t)     cada aviso, y cuándo, en ms
 *       corte()             se ha cortado sin que nadie lo pida
 *
 * Solo escribe el saludo. No toca FD05 ni FD11, que cambian el programa del aparato, ni sus grabaciones.
 */
(function (fuera) {
    const { saludo } = typeof module === 'undefined' ? window.Dragy : require('./dragy');
    const entero = (corto) => '0000' + corto + '-0000-1000-8000-00805f9b34fb';
    const DRAGY = entero('fd00'), FLUJO = entero('fd02'), RETO = entero('fd03'), ESTADO = entero('fd04');
    const FICHA = entero('180a'), MODELO = entero('2a24'), FIRMWARE = entero('2a26');
    const FILTROS = [{ namePrefix: 'DRG' }, { namePrefix: 'Dragy' }, { services: [DRAGY] }];
    const INTENTOS = 3, PAUSA_MS = 700, ESPERA_MS = 8000;

    const falla = (texto, causa) => Object.assign(new Error(texto), { causa });
    const duerme = (ms) => new Promise((si) => setTimeout(si, ms));
    const enBytes = (v) => new Uint8Array(v.buffer, v.byteOffset, v.byteLength);

    async function elige(bluetooth) {
        if (!bluetooth) throw falla('Este navegador no deja usar el Bluetooth: abre la página en Chrome o Edge.');
        if (!await bluetooth.getAvailability()) throw falla('El Bluetooth de este PC está apagado.');
        try { return await bluetooth.requestDevice({ filters: FILTROS, optionalServices: [DRAGY, FICHA] }); } catch (e) {
            throw falla(e.name === 'NotFoundError' ? 'No has elegido ningún Dragy.' : 'El navegador no ha dejado buscar el Dragy.', e);
        }
    }

    /** El servicio del Dragy. En Windows la primera vez falla a menudo: se insiste. */
    async function enlaza(aparato, pausa) {
        let causa = null;
        for (let i = 0; i < INTENTOS; i++) {
            if (i) await duerme(pausa);
            try { return await (await aparato.gatt.connect()).getPrimaryService(DRAGY); } catch (e) { causa = e; }
            if (causa.name === 'NotFoundError') throw falla('Ese aparato no responde como un Dragy.', causa);
        }
        throw falla('No se ha podido conectar. Mira que ningún móvil esté conectado al Dragy y que esté cerca.', causa);
    }

    /** Un dato suelto; null si ese aparato no lo da. */
    async function dato(servicio, cual, lee) {
        try { return lee(enBytes(await (await servicio.getCharacteristic(cual)).readValue())); } catch (e) { return null; }
    }

    const enTexto = (b) => String.fromCharCode(...b).replace(/\0/g, '').trim() || null;

    async function conoce(aparato, servicio) {
        const ficha = await aparato.gatt.getPrimaryService(FICHA).catch(() => null);
        return {
            nombre: aparato.name || 'Dragy', modelo: ficha && await dato(ficha, MODELO, enTexto), firmware: ficha && await dato(ficha, FIRMWARE, enTexto),
            bateria: await dato(servicio, ESTADO, (b) => (b.length > 1 ? b[1] : null)),
        };
    }

    /** Escucha y saluda, en ese orden; acaba cuando llega algo. */
    async function empieza(servicio, llega, espera) {
        let reloj = null;
        const flujo = await servicio.getCharacteristic(FLUJO);
        const primero = new Promise((si, no) => {
            flujo.addEventListener('characteristicvaluechanged', (e) => { si(); llega(enBytes(e.target.value), performance.now()); });
            reloj = () => setTimeout(() => no(falla('El Dragy se ha conectado, pero no transmite.')), espera);
        });
        await flujo.startNotifications();
        const reto = await servicio.getCharacteristic(RETO);
        await reto.writeValueWithResponse(saludo(enBytes(await reto.readValue())));
        const quedan = reloj();
        try { await primero; } finally { clearTimeout(quedan); }
    }

    async function conecta(bluetooth, opciones) {
        const o = Object.assign({ pausa: PAUSA_MS, espera: ESPERA_MS }, opciones); let sigue = true, recibe = false;
        o.paso('elige'); const aparato = await elige(bluetooth);
        const corta = () => { sigue = false; if (aparato.gatt.connected) aparato.gatt.disconnect(); };
        aparato.addEventListener('gattserverdisconnected', () => { const avisa = sigue && recibe; if (recibe) sigue = false; if (avisa) o.corte(); });
        try {
            o.paso('conecta'); const servicio = await enlaza(aparato, o.pausa);
            o.paso('saluda'); await empieza(servicio, (bytes, t) => { if (sigue) o.llega(bytes, t); }, o.espera);
            const datos = await conoce(aparato, servicio);
            if (!aparato.gatt.connected) throw falla('El Dragy ha cortado la conexión nada más empezar.');
            recibe = true; o.paso('recibe');
            return { datos, corta };
        } catch (e) {
            corta();
            throw e.causa === undefined && e.name !== 'Error' ? falla('El Dragy no ha respondido como se esperaba.', e) : e;
        }
    }

    Object.assign(fuera, { conecta });
}(typeof module === 'undefined' ? (window.Conexion = {}) : module.exports));
