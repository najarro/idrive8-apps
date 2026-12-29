'use strict';
/**
 * Esfera M2 - un cuentavueltas propio, con la marcha en grande, en el centro del cuadro. Solo lee.
 *   datos.js      lo que dice el coche y si todavía vale
 *   reglas.js     de los datos a lo que se ve
 *   cara.js       el dibujo; tipos.js y letras.js, sus letras; medidas.js, dónde cabe
 *   cuadro.js     lo que se manda al cuadro, con cluster_render_client.js (de cluster-render, licencia MPL-2.0)
 *   turno.js      qué copia de la app dibuja, si hay dos
 *   sin_caer.js   para que un error suelto no cierre la app
 *   pantalla.js   la página de la pantalla central
 *
 * Todo va en background: funciona desde que arranca el coche, con la app abierta o no. La página solo mira.
 */
const mgu = require('./kit/mgu');
const { watchCondition } = require('./kit/condition');
const { ClusterRender } = require('./cluster_render_client');
const { Cuadro } = require('./cuadro');
const { Datos, ESCUCHA } = require('./datos');
const { Turno } = require('./turno');
const { escena, PARADO_KMH } = require('./reglas');
const pinta = require('./pantalla');
const sinCaer = require('./sin_caer');

const PASO_MS = 50, CADA_MS = 1000, RITMO_MS = 60000, FPS = 10;

// el reloj del coche salta al arrancar: se mide con uno que solo avanza
const reloj = () => { const h = process.hrtime(); return h[0] * 1000 + h[1] / 1e6; };

/** Escucha al coche. Devuelve los servicios, que dicen si siguen ahí; se llena según van contestando. */
function escucha(signals, datos, log) {
    const servicios = [];
    // sin esperarlas: si un servicio del coche no contesta, la app se abre igual
    ESCUCHA.forEach((e) => {
        const campos = e.campos.reduce((r, c) => Object.assign(r, { [c]: (v) => datos.recibe(c, v) }), {});
        signals.watch(e.iface, '1', campos, log, { pollMs: e.pollMs }).then((s) => servicios.push(s)).catch((x) => log.warn(e.iface + ': ' + (x.stack || x)));
    });
    return servicios;
}

/** Cada minuto a la vista, si las revoluciones llegan seguidas: es lo que decide lo fina que va la aguja. */
function apuntaRitmo(datos, cuadro, log) {
    let desde = reloj();
    return () => {
        if (reloj() - desde < RITMO_MS) return;
        const r = datos.ritmo();
        desde = reloj();
        if (cuadro.visible) log.info('revoluciones: ' + r.mensajes + ' mensajes en ' + RITMO_MS / 1000 + ' s, el hueco mayor ' + Math.round(r.hueco) + ' ms');
    };
}

/** Quita la carta de ajuste al moverse, o si se pierde la velocidad con ella puesta: ya no se sabe si el coche está parado. */
function vigilaCarta(datos, pideCarta, quitaCarta) {
    let puesta = false;
    return () => {
        const kmh = datos.lee().kmh;
        if (kmh > PARADO_KMH || (kmh === null && puesta)) quitaCarta();
        puesta = pideCarta() && kmh !== null;
    };
}

function enMarcha(bg) {
    const { log, settings, signals } = bg, pideCarta = () => settings.get('carta') === 'on';
    const quitaCarta = () => { if (pideCarta()) settings.set('carta', 'off', 'app'); };
    quitaCarta();                            // la de otro día no sigue puesta
    const datos = new Datos({ reloj }), vigila = vigilaCarta(datos, pideCarta, quitaCarta);
    const turno = new Turno({ dir: bg.dataDir, log }), ahora = () => escena(datos.lee(), pideCarta());
    const cuadro = new Cuadro({ cliente: new ClusterRender('esfera_m2'), reloj, escena: ahora, log });
    const servicios = escucha(signals, datos, log), ritmo = apuntaRitmo(datos, cuadro, log);
    let parada = false, mio = false, seguido = null;
    turno.toma();

    const paso = sinCaer(log, () => { vigila(); cuadro.paso(); });
    /** Con el contacto puesto, 20 veces por segundo; sin él, una (cadaSegundo). */
    const ajustaPaso = () => {
        if (datos.encendido && !seguido) seguido = setInterval(paso, PASO_MS);
        if (datos.encendido || !seguido) return;
        clearInterval(seguido);
        seguido = null;
        quitaCarta();
        paso();
    };
    const cadaSegundo = sinCaer(log, () => {
        servicios.forEach((s) => datos.servicio(s.iface, s.available));
        // se conecta a la segunda, para que a la otra copia le dé tiempo a soltarlo
        const meToca = !parada && turno.mio();
        if (meToca && mio) cuadro.empieza();
        if (!meToca) cuadro.para();
        mio = meToca;
        if (!seguido) paso();
        ritmo();
    });

    watchCondition(signals, log, (n) => { datos.condicion(n); ajustaPaso(); });
    bg.onPanic((si) => { parada = si; });
    ajustaPaso();
    setInterval(cadaSegundo, CADA_MS);
    return { cuadro, turno, vista: () => ({ estado: parada ? 'parada' : cuadro.estado(), datos: datos.lee(), escena: ahora(), carta: pideCarta() }) };
}

let fondo = null;
/** Una sola vez por proceso: al salir del modo seguro el kit la llama, pero no se lo dice a start (ctx.background, null). */
async function background(bg) {
    if (!fondo) fondo = enMarcha(bg);
    return fondo;
}

async function start(ctx) {
    const { ui, log } = ctx, app = await background(ctx);
    // si hay otra copia dibujando, manda la que se está mirando: así la página dice la verdad
    setInterval(sinCaer(log, () => { if (ui.isVisible('MAIN') && !app.turno.mio()) app.turno.toma(); }), CADA_MS);
    ctx.loop('MAIN', FPS, () => ui.image('MAIN_GFX', pinta(ctx.canvas(1600, 520), ctx.theme(), app.vista())));
}

mgu.run({ background, start });
