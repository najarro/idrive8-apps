'use strict';
/**
 * Panel M2 - ¿listo para apretar? El aviso, el mapa de MHD, el turbo y tres temperaturas en una pantalla. Solo lee.
 *   estado.js    decide (límites, aviso, minutos)
 *   lecturas.js  turbo y mapa de MHD
 *   gearbox.js   temperatura de la caja (de Warm-Up)
 *   mhd.js       memoria de un motor con MHD (de Live Adjustments)
 */
const mgu = require('./kit/mgu');
const G = require('./kit/gauges');
const Car = require('./kit/car');
const { withAlpha } = require('./kit/canvas');
const { Gearbox } = require('./gearbox');
const { Lecturas } = require('./lecturas');
const { CLAVES, CALIENTE, estadoTemp, veredicto, Ritmo } = require('./estado');

const CDS = 'de.bmw.infotainment.vehicle.CDS', FES = 'de.bmw.infotainment.drivingexcitement.FES';
const TITULO = { aceite: 'Aceite', refrigerante: 'Refrigerante', caja: 'Caja' };
const AJUSTE = { aceite: 'listoAceite', refrigerante: 'listoRefrigerante', caja: 'listoCaja' };
const PALABRA = { sindato: 'sin dato', frio: 'frío', listo: 'listo', caliente: 'demasiado caliente' };
const VERDE = '#2fd27a', TURBO_MAX = 2.5, GRADOS_MAX = 150;
const X0 = 24, ANCHO = 1552, HUECO = 16;
const LIT = { literal: true }, NEGRITA = { literal: true, font: 'bold' };

const colorDe = (t, e) => (e === 'listo' ? VERDE : e === 'frio' ? t.cold : e === 'caliente' ? t.crit : t.dim);
const bares = (v) => (G.isNum(v) ? v.toFixed(2).replace('-0.00', '0.00').replace('.', ',') : '--');
const der = (o) => Object.assign({ align: 'right' }, o);

function pintaAviso(cv, t, x, y, w, h, s) {
    const c = colorDe(t, s.aviso.estado);
    cv.roundRect(x, y, w, h, 10, withAlpha(c, 0.16));
    cv.fillRect(x, y, 10, h, c);
    const m = y + h / 2;
    cv.text(s.aviso.palabra, x + 40, m + 6, 76, c, NEGRITA);
    const min = s.minutos && (s.minutos === 1 ? 'un minuto' : 'unos ' + s.minutos + ' min');
    const linea = [s.aviso.motivo, min, s.aviso.nota].filter(Boolean).join(' · ');
    cv.text(linea, x + 40, m + 56, 30 * Math.min(1, (w - 60) / cv.textWidth(linea, 30, LIT)), t.text, LIT);
}

function pintaMapa(cv, t, x, y, w, h, mapa) {
    G.panel(cv, t, x, y, w, h, 'Mapa MHD');
    if (!mapa) { cv.text('sin dato', x + 18, y + 106, 34, t.dim, LIT); return; }
    const b = y + h / 2 + 50;
    cv.text(String(mapa.numero), x + 18, b, 88, t.text, { literal: true, font: 'num' });
    cv.text(mapa.detalle, x + 84, b - 6, 28, t.dim, LIT);
}

function pintaTurbo(cv, t, x, y, w, h, s) {
    G.panel(cv, t, x, y, w, h, 'Turbo');
    const maxima = 'máx. ' + bares(s.maxima);
    cv.text(maxima, x + w - 18, y + 42, 28, t.text, der(NEGRITA));
    if (s.toque && s.maxima) cv.text('toca para ponerla a cero', x + w - 36 - cv.textWidth(maxima, 28, NEGRITA), y + 41, 20, t.dim, der(LIT));
    const wn = cv.text(bares(s.turbo), x + 120, y + 48, 48, G.isNum(s.turbo) ? t.text : t.dim, { literal: true, font: 'num' });
    cv.text('bar', x + 130 + wn, y + 48, 24, t.dim, LIT);
    G.bar(cv, t, x + 18, y + 62, w - 36, 56, { value: s.turbo, min: 0, max: TURBO_MAX, step: 0.5, peak: s.maxima, ramp: 'hot', head: false,
        labels: [0, 0.5, 1, 1.5, 2, 2.5].map((v) => ({ value: v, text: String(v).replace('.', ',') })) });
    if (s.toque) cv.target(x, y, w, h, s.toque, 'turbo', 6);
}

function pintaTemp(cv, t, x, y, w, h, c) {
    const col = colorDe(t, c.estado);
    G.panel(cv, t, x, y, w, h, TITULO[c.clave]);
    cv.text(PALABRA[c.estado], x + w - 18, y + 42, 26, col, der(NEGRITA));
    const abajo = y + h + (cv.extra || 0);
    cv.text(G.isNum(c.valor) ? Math.round(c.valor) + '°' : '--', x + 18, abajo - 54, 64, G.isNum(c.valor) ? t.text : t.dim, { literal: true, font: 'num' });
    if (c.estado === 'frio') cv.text('listo a ' + c.listo + '°', x + w - 18, abajo - 54, 24, t.dim, der(LIT));
    // de 0 a 150 °C, con una marca donde empieza a estar listo y otra donde quema
    const bx = x + 18, bw = w - 36, by = abajo - 34, X = (g) => bx + G.clamp(g / GRADOS_MAX, 0, 1) * bw;
    cv.roundRect(bx, by, bw, 10, 5, t.track);
    if (G.isNum(c.valor) && c.valor > 0) cv.roundRect(bx, by, Math.max(10, X(c.valor) - bx), 10, 5, col);
    cv.fillRect(X(c.listo) - 1.5, by - 5, 3, 20, t.text);
    cv.fillRect(X(CALIENTE[c.clave]) - 1.5, by - 5, 3, 20, t.crit);
}

function pinta(cv, t, s) {
    cv.clear(t.bg);
    G.frame(cv, t, ['Panel'], 0, [s.demo && { text: 'DEMO' }]);
    // el sitio que sobra bajo la página (pantalla completa) se reparte: 'mas' para el aviso, el resto para las tarjetas
    const wm = 400, w3 = (ANCHO - 2 * HUECO) / 3, mas = Math.round((cv.extra || 0) * 0.5);
    pintaAviso(cv, t, X0, 44, ANCHO - wm - HUECO, 160 + mas, s);
    pintaMapa(cv, t, X0 + ANCHO - wm, 44, wm, 160 + mas, s.mapa);
    pintaTurbo(cv, t, X0, 220 + mas, ANCHO, 124, s);
    s.temps.forEach((c, i) => pintaTemp(cv, t, X0 + i * (w3 + HUECO), 360 + mas, w3, 152 - mas, c));
    return cv;
}

mgu.run({
    async start(ctx) {
        const { ui, settings, log } = ctx, visible = () => ui.isVisible('MAIN');
        const lecturas = new Lecturas(ctx.signals, log, visible);
        const car = new Car(ctx, ['rpm', 'speed'], {
            [CDS]: { statusEngineTemperature: (v) => lecturas.motor(v) },
            [FES]: { statusSwitchDriveDynamicSport2: (v) => lecturas.fes(v) },
        });
        const caja = new Gearbox(ctx, log, visible).start();
        lecturas.start();

        let maxima = null, ritmo = new Ritmo(), previos = {}, demo = false;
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
                demo, aviso, turbo, maxima,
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
