'use strict';
/**
 * Sonda GPS - qué fuentes de posición hay en este coche y a qué ritmo dan posiciones nuevas. Solo lee.
 * Es una app de usar y tirar: sirve para decidir con qué GPS se hace el cronómetro de vueltas.
 *   sonda.js      escucha, mide y resume
 *   formatos.js   cómo escribe la posición cada servicio; medidor.js, cada cuánto llega algo
 *   pantalla.js   la tabla; demo.js, un coche inventado para verla sin coche
 */
const fs = require('fs');
const path = require('path');
const mgu = require('./kit/mgu');
const { qrLogSheet } = require('./kit/qrlog');
const { Sonda } = require('./sonda');
const { Demo } = require('./demo');
const pinta = require('./pantalla');

const PREGUNTA_MS = 1000, INFORME_MS = 120000, REPINTA_MS = 250, DEMO_MS = 20;
const AYUDA = ['Lee el código con la cámara del móvil', 'y copia el texto. No lleva ninguna', 'posición: solo ritmos y calidad.'];

// el reloj del coche salta al arrancar: se mide con uno que solo avanza
const reloj = () => { const h = process.hrtime(); return h[0] * 1000 + h[1] / 1e6; };

/** Lo que la instalación ha quitado porque este coche no lo tiene; sin ese archivo, nada. */
function faltan(log) {
    try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'kit', 'missing-interfaces.json'), 'utf8')); } catch (e) {
        if (e.code !== 'ENOENT') log.warn('missing-interfaces.json: ' + e.message);
        return {};
    }
}

mgu.run({
    async start(ctx) {
        const { ui, settings, log, spec } = ctx;
        const real = new Sonda({ signals: ctx.signals, log, reloj, faltan: faltan(log) });
        const callado = { info() {}, warn() {}, error() {} };
        let demo = null, visto = null, vistoT = 0, parado = false;

        /** La sonda que se enseña: la del coche, o la inventada mientras los Ajustes lo digan. Nunca se mezclan. */
        function actual() {
            const quiere = settings.get('demo') === 'on';
            if (!quiere && demo) { clearInterval(demo.pasos); demo = null; }
            if (quiere && !demo) {
                const sonda = new Sonda({ log: callado, reloj }), coche = new Demo(sonda);
                demo = { sonda, pasos: setInterval(() => coche.paso(reloj()), DEMO_MS) };
                if (demo.pasos.unref) demo.pasos.unref();
            }
            return demo ? demo.sonda : real;
        }

        const informe = () => ['Sonda GPS ' + spec.version + (demo ? ' (DEMO)' : '')].concat(actual().informe());
        const acciones = {
            aCero() { actual().aCero(); vistoT = 0; log.info('empezar de cero'); },
            qr() {
                const hoja = qrLogSheet({ text: () => informe().join('\n'), plain: true, app: spec.id, version: spec.version, title: 'Resultado', help: AYUDA });
                if (!ctx.sheet(hoja)) log.warn('aquí no se puede abrir la página del QR: el resultado está en el registro');
            },
        };
        ui.onClick('BTN_RESET', acciones.aCero);
        ui.onClick('BTN_QR', acciones.qr);
        ctx.hideButton('BTN_RESET'); ctx.hideButton('BTN_QR');          // donde se puede tocar, están en la página
        if (ctx.onPanic) ctx.onPanic((si) => { parado = si; });          // con todo parado solo escucha, no pregunta

        ctx.loop('MAIN', 4, () => {
            const sonda = actual(), t = reloj();
            if (!visto || t - vistoT >= REPINTA_MS) { visto = Object.assign({}, sonda.estado(), { demo: !!demo }); vistoT = t; }
            return ui.image('MAIN_GFX', pinta(ctx.canvas(1600, 520), ctx.theme(), visto, acciones));
        });

        const cada = (ms, fn) => { const i = setInterval(fn, ms); if (i.unref) i.unref(); };
        cada(PREGUNTA_MS, () => { if (!parado) real.pregunta().catch((e) => log.warn('preguntar: ' + (e && e.message || e))); });
        cada(INFORME_MS, () => real.informe().forEach((l) => log.info(l)));
        await real.empieza();
    },
});
