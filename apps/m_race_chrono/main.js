'use strict';
/**
 * M Race Chrono - cronómetro de vueltas para circuito, con el GPS del coche y sin tocar nada. Solo lee.
 *   gps.js        del GPS del coche a posiciones; formatos.js, cómo lo escribe cada servicio
 *   director.js   decide solo qué circuito es, cuándo hay sesión y cuándo un circuito nuevo; sesion.js, sus vueltas
 *   cronometro.js, trazados.js, directo.js, aprende.js, geo.js     las cuentas
 *   circuitos.js  la lista; almacen.js, lo guardado; usb.js, copiarlo
 *   crono.js      la página de pista; vueltas.js, la de mirar parado; pista.js, el estilo
 *   demo.js       una tanda inventada para verla sin coche
 *
 * El cronómetro va en background: funciona desde que arranca el coche, con la app abierta o no.
 */
const fs = require('fs');
const path = require('path');
const mgu = require('./kit/mgu');
const { watchCondition } = require('./kit/condition');
const { Almacen } = require('./almacen');
const { lista } = require('./circuitos');
const { Director } = require('./director');
const { Gps } = require('./gps');
const { Vueltas } = require('./vueltas');
const { Demo } = require('./demo');
const { memoria } = require('./usb');
const pintaCrono = require('./crono');

const CADA_MS = 1000, ESTADO_MS = 50, FPS = 10, CARPETA = 'crono';
const APAGADO = 5;                           // condition.js: de 1 a 5, el contacto está quitado
const VUELTAS = 1;                           // la segunda pestaña

// el reloj del coche salta al arrancar: se mide con uno que solo avanza
const reloj = () => { const h = process.hrtime(); return h[0] * 1000 + h[1] / 1e6; };

/** Repite fn cada segundo. Si falla se apunta y se sigue: un error sin recoger cierra la app, y el coche puede borrar sus datos. */
function cadaSegundo(log, fn) {
    let ultimo = null;
    const una = () => { try { fn(); } catch (e) { if (e.message !== ultimo) { ultimo = e.message; log.warn('cada segundo: ' + (e.stack || e)); } } };
    una();
    setInterval(una, CADA_MS);
}

async function background(bg) {
    const { log, settings, signals } = bg;
    // lo que no debe seguir puesto otro día: con la demostración, en pista se verían tiempos inventados
    const quitaPrueba = () => ['prueba', 'demo'].filter((k) => settings.get(k) === 'on').forEach((k) => settings.set(k, 'off', 'app'));
    quitaPrueba();
    const circuitos = lista((m) => log.warn(m)), almacen = new Almacen({ dir: path.join(bg.dataDir, CARPETA), log });
    const director = new Director({
        almacen, circuitos, log, fecha: () => new Date(),
        ajustes: { contraRecord: () => settings.get('contra') === 'record', prueba: () => settings.get('prueba') === 'on', quitaPrueba },
    });
    const gps = new Gps({ signals, reloj, log, alFix: (f) => director.fix(f), alPerder: () => director.perdida() });
    // sin esperarlas: si un servicio del coche no contesta, la app se abre igual
    watchCondition(signals, log, (n) => { if (n <= APAGADO) director.apagado(); });
    gps.empieza().catch((e) => log.warn('GPS: ' + (e.stack || e)));
    cadaSegundo(log, () => { gps.enVuelta = director.enVuelta; gps.tic(); });
    return { director, gps, almacen, circuitos };
}

function memoriaUsb(log) {
    try { return memoria(fs.readFileSync('/proc/mounts', 'utf8')); } catch (e) { log.warn('memoria USB: ' + e.message); return null; }
}

async function start(ctx) {
    const { ui, settings, log } = ctx, fondo = ctx.background || await background(ctx);
    /** De dónde sale lo que se enseña. Se copia y se borra solo con el coche de verdad parado, también en la demostración. */
    const vista = (de, suReloj, demo) => ({
        director: de.director, gps: de.gps, reloj: suReloj, demo,
        vueltas: new Vueltas({ almacen: de.almacen, circuitos: fondo.circuitos, enMarcha: () => fondo.gps.estado().enMarcha, enCurso: () => de.director.enCurso, reloj, memoria: () => memoriaUsb(log), log }),
    });
    const real = vista(fondo, reloj, null);
    let inventada = null, visto = null, pagina = 0, parado = false;

    /** La de verdad, o la inventada mientras los Ajustes lo digan. Nunca se mezclan. */
    function actual() {
        if (settings.get('demo') !== 'on') inventada = null;
        else if (!inventada) { const demo = new Demo(reloj); inventada = vista(demo, () => demo.reloj(), demo); }
        return inventada || real;
    }

    ctx.onPanic((si) => { parado = si; });                   // solo lee: no hay nada que parar, solo sitio que dejar a la franja
    ctx.onTab((i, cierraAjustes) => {
        if (i === VUELTAS && pagina === VUELTAS && !cierraAjustes) actual().vueltas.atras();
        pagina = i;
    });
    ctx.onScroll((dy) => pagina === VUELTAS && actual().vueltas.rueda(dy));
    cadaSegundo(log, () => fondo.director.pantalla(ui.isVisible('MAIN') && settings.get('demo') !== 'on'));

    ctx.loop('MAIN', FPS, () => {
        const a = actual(), t = reloj(), cv = ctx.canvas(1600, 520);
        if (a.demo) a.demo.paso();
        if (!visto || visto.a !== a || t - visto.t >= ESTADO_MS) visto = { a, t, e: Object.assign({}, a.director.estado(a.reloj(), a.gps.estado()), { demo: !!a.demo }) };
        if (pagina === VUELTAS) a.vueltas.pinta(cv, ctx.theme(), Object.assign({}, visto.e, { parado }));
        else pintaCrono(cv, ctx.theme(), visto.e, { parado });
        return ui.image('MAIN_GFX', cv);
    });
}

mgu.run({ background, start });
