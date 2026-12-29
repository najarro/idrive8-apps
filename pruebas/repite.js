'use strict';
/**
 * Pasa por el cronómetro una sesión copiada del coche con «Copiar a USB».
 *
 *   node pruebas/repite.js sesion.csv             escribe las vueltas que salen
 *   node pruebas/repite.js sesion.csv --demo f    y guarda las posiciones en f, como las quiere la demostración
 *   node pruebas/repite.js sesion.csv --prueba    con las reglas de «Probar fuera de circuito», para las sesiones de prueba
 *
 * La primera vuelta del archivo empieza justo en la meta y no se la ve cruzar: sale una menos. Un circuito aprendido se
 * vuelve a aprender: la meta puede caer en otro sitio y los tiempos cambian un poco. Los CSV dicen dónde ha estado
 * el coche: van en grabaciones/, que git ignora.
 */
const fs = require('fs');
const { app } = require('./comun');

const CABECERA = 'hora,latitud,longitud,velocidad_kmh,vuelta';

/** Las líneas de ese texto: { t, lat, lon, v, n }, n la vuelta. La primera y la última de cada vuelta son la meta. */
function filas(csv) {
    const [cabecera, ...lineas] = csv.trim().split(/\r?\n/);
    if (cabecera !== CABECERA) throw new Error('la cabecera no es ' + CABECERA);
    return lineas.map((l, i) => {
        const [hora, lat, lon, kmh, n] = l.split(','), p = { t: Date.parse(hora), lat: Number(lat), lon: Number(lon), v: Number(kmh) / 3.6, n: Number(n) };
        if (Object.keys(p).some((k) => !isFinite(p[k]))) throw new Error('la línea ' + (i + 2) + ' no se entiende: ' + l);
        return p;
    });
}

/** Las posiciones de ese texto, como las daría el GPS. */
function lee(csv) {
    const puntos = filas(csv); let odo = 0;
    // al final de una vuelta y al principio de la siguiente está el mismo punto, el de la meta
    return puntos.filter((p, i) => !i || p.t > puntos[i - 1].t).map((p, i, todos) => {
        if (i) odo += (p.v + todos[i - 1].v) / 2 * (p.t - todos[i - 1].t) / 1000;
        return { odo, llego: p.t, t: p.t, lat: p.lat, lon: p.lon, v: p.v };
    });
}

/** Lo que haría la app en el coche con esas posiciones, con la pantalla abierta. o.prueba: con «Probar fuera de circuito». */
function pasa(fixes, o) {
    const { Almacen } = app('almacen'), { Director } = app('director'), log = { info: () => undefined, warn: () => undefined };
    const almacen = new Almacen({ dir: null, log }); let ahora = 0;
    const d = new Director({ almacen, circuitos: app('circuitos').lista(), log, fecha: () => new Date(ahora), ajustes: { contraRecord: () => false, prueba: () => !!(o && o.prueba), quitaPrueba: () => undefined } });
    d.pantalla(true);
    fixes.forEach((f) => { ahora = f.llego; d.fix(f); });
    return { sesiones: almacen.sesiones(), circuitos: almacen.circuitos() };
}

function escribe({ sesiones, circuitos }, prueba) {
    const { tiempo } = app('tiempos');
    circuitos.forEach((c) => console.log('aprendido: ' + c.nombre));
    sesiones.forEach((s) => {
        console.log(s.circuito + ', ' + s.dia);
        s.vueltas.forEach((v) => console.log('  ' + v.n + '  ' + tiempo(v.ms, v.motivo === 'senal') + '  ' + (v.motivo || (v.porConfirmar ? 'por confirmar' : v.trazado))));
    });
    if (!sesiones.length) console.log('no sale ninguna vuelta' + (prueba ? '' : '; si la sesión era de prueba, añade --prueba'));
}

/** Esas posiciones como las quiere demo.js, desde el principio y sin repetir. */
const paraDemo = (fixes) => ({ abre: 0, vuelve: null, fixes: fixes.map((f) => [Math.round(f.t - fixes[0].t), Number(f.lat.toFixed(6)), Number(f.lon.toFixed(6)), Number(f.v.toFixed(1)), Math.round(f.odo - fixes[0].odo)]) });

if (require.main === module) {
    const [archivo, ...mas] = process.argv.slice(2), demo = mas.indexOf('--demo') < 0 ? null : mas[mas.indexOf('--demo') + 1];
    if (!archivo || demo === undefined) { console.log('uso: node pruebas/repite.js sesion.csv [--prueba] [--demo salida.json]'); process.exit(1); }
    const fixes = lee(fs.readFileSync(archivo, 'utf8')), prueba = mas.indexOf('--prueba') >= 0;
    escribe(pasa(fixes, { prueba }), prueba);
    if (demo) fs.writeFileSync(demo, JSON.stringify(paraDemo(fixes)) + '\n');
}

module.exports = { filas, lee, pasa, paraDemo };
