'use strict';
/**
 * usb.js - copia una sesión a una memoria USB, en CSV.
 *
 *   memoria(mounts)                   carpeta de la memoria, o null; mounts: el texto de /proc/mounts
 *   copia(almacen, sesion, carpeta)   promesa de { archivo } o { error }
 *
 * Ese archivo dice dónde ha estado el coche: solo se crea cuando se pide.
 */
const fs = require('fs');
const path = require('path');

const CABECERA = 'hora,latitud,longitud,velocidad_kmh,vuelta', KMH = 3.6;

function memoria(mounts) {
    const m = mounts.split('\n').map((l) => l.split(' ')).find((f) => /^\/media\/usb\d*$/.test(f[1] || '') && String(f[3]).split(',').indexOf('rw') >= 0);
    return m ? m[1] : null;
}

const hecho = (fn) => new Promise((si, no) => fn((e, r) => (e ? no(e) : si(r))));

function lineas(almacen, sesion) {
    return sesion.vueltas.reduce((todas, v) => todas.concat((almacen.recorrido(sesion.id, v.n) || []).map((p) => (
        [new Date(sesion.empezada + v.desde + p.t).toISOString(), p.lat.toFixed(7), p.lon.toFixed(7), (p.v * KMH).toFixed(1), v.n].join(',')))), []);
}

async function escribe(ruta, texto) {
    const fd = await hecho((cb) => fs.open(ruta, 'w', cb));
    try { await hecho((cb) => fs.writeFile(fd, texto, cb)); await hecho((cb) => fs.fsync(fd, cb)); } finally { await hecho((cb) => fs.close(fd, cb)); }
}

async function copia(almacen, sesion, carpeta) {
    const archivo = 'm-race-chrono-' + sesion.circuito + '-' + sesion.id + '.csv', tmp = path.join(carpeta, archivo + '.tmp');
    const filas = lineas(almacen, sesion);
    if (!filas.length) return { error: 'De esta sesión ya no queda ningún recorrido.' };
    try {
        await escribe(tmp, [CABECERA].concat(filas, '').join('\n'));
        await hecho((cb) => fs.rename(tmp, path.join(carpeta, archivo), cb));
        return { archivo };
    } catch (e) {
        await hecho((cb) => fs.unlink(tmp, () => cb(null)));             // si se ha quitado la memoria, tampoco se puede
        return { error: 'No se ha podido copiar: ' + e.message };
    }
}

module.exports = { memoria, copia };
