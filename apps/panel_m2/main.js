'use strict';
/**
 * Panel M2 - ¿listo para apretar? El aviso, el mapa de MHD, el turbo y tres temperaturas en una pantalla. Solo lee.
 *   estado.js    decide (límites, aviso, minutos)
 *   lecturas.js  turbo y mapa de MHD
 *   gearbox.js   temperatura de la caja (de Warm-Up)
 *   mhd.js       memoria de un motor con MHD (de Live Adjustments)
 *   panel.js     dibuja la pantalla principal; ajustes.js, los Ajustes
 *   pista.js     colores, piezas y cabecera; letras.js, la tipografía; medidas.js, el ancho de cada pantalla
 */
const mgu = require('./kit/mgu');
const G = require('./kit/gauges');
const Car = require('./kit/car');
const { Gearbox } = require('./gearbox');
const { Lecturas } = require('./lecturas');
const { CLAVES, AJUSTE, estadoTemp, veredicto, Ritmo } = require('./estado');
const ajustes = require('./ajustes');
const pinta = require('./panel');

const CDS = 'de.bmw.infotainment.vehicle.CDS', FES = 'de.bmw.infotainment.drivingexcitement.FES';

mgu.run({
    async start(ctx) {
        const { ui, settings, log, display } = ctx, visible = () => ui.isVisible('MAIN');
        // cuando el kit abre sus Ajustes, se abren los nuestros con esa hoja dentro
        const abre = display.openSheet;
        display.openSheet = (hoja) => abre.call(display, hoja.settings ? ajustes(hoja, settings, () => display.place, ctx.spec.version) : hoja);

        const lecturas = new Lecturas(ctx.signals, log, visible);
        const car = new Car(ctx, ['rpm', 'speed'], {
            [CDS]: { statusEngineTemperature: (v) => lecturas.motor(v) },
            [FES]: { statusSwitchDriveDynamicSport2: (v) => lecturas.fes(v) },
        });
        const caja = new Gearbox(ctx, log, visible).start();
        lecturas.start();

        let maxima = null, ritmo = new Ritmo(), previos = {}, demo = false, parado = false;
        if (ctx.onPanic) ctx.onPanic((si) => { parado = si; });      // solo lee: no hay nada que parar, solo sitio que dejar a la franja
        const aCero = () => { maxima = null; };
        ui.onClick('BTN_RESET', aCero);
        ctx.hideButton('BTN_RESET');            // donde se puede tocar la pantalla, se toca el turbo
        // el reloj del coche salta al arrancar: el ritmo se mide con uno que solo avanza
        const reloj = () => { const h = process.hrtime(); return h[0] * 1000 + h[1] / 1e6; };

        /** Lo que hay que pintar ahora. */
        function estado() {
            const d = car.data();
            // los datos de demostración y los del coche no se mezclan
            if (d.demo !== demo) { demo = d.demo; maxima = null; ritmo = new Ritmo(); previos = {}; }
            const m = lecturas.temps(car.subs.find((s) => s.iface === CDS));
            const temps = demo ? { aceite: d.oil, refrigerante: d.coolant, caja: d.oil - 12 } : { aceite: m.aceite, refrigerante: m.refrigerante, caja: caja.temp() };
            const turbo = demo ? G.clamp((d.rpm - 2000) / 3000, -0.4, 1) * 1.5 : lecturas.turbo();
            if (G.isNum(turbo) && (maxima === null || turbo > maxima)) maxima = Math.max(0, turbo);
            ritmo.muestra(reloj(), temps);
            const estados = {}, listo = {};
            CLAVES.forEach((k) => { listo[k] = settings.get(AJUSTE[k]); estados[k] = estadoTemp(k, temps[k], listo[k], previos[k]); });
            previos = estados;
            const aviso = veredicto(estados), faltan = aviso.estado === 'frio' ? aviso.frias.map((k) => ritmo.minutos(k, temps[k], listo[k], d)) : [];
            return {
                demo, aviso, turbo, maxima, parado,
                // si de alguna no se sabe cuánto falta, no se dice nada
                minutos: faltan.length && faltan.every(G.isNum) ? Math.max(1, Math.round(Math.max.apply(null, faltan))) : null,
                mapa: demo ? { numero: 2, detalle: '98 RON · 100 %' } : lecturas.mapa(),
                temps: CLAVES.map((k) => ({ clave: k, valor: temps[k], estado: estados[k], listo: listo[k] })),
            };
        }

        ctx.loop('MAIN', 10, () => {
            const cv = ctx.canvas(1600, 520), s = estado();
            s.toque = cv.own ? aCero : null;
            return ui.image('MAIN_GFX', pinta(cv, ctx.theme(), s));
        });
    },
});
