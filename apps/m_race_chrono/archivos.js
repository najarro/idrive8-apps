'use strict';
/**
 * archivos.js - archivos JSON que no se estropean si el coche corta la corriente a medias.
 *
 *   const a = new Archivos(dir, log)      dir null: todo en memoria
 *   a.lee(nombre, vale)       lo guardado, o null; lo que no se pueda leer o no pase vale() se aparta como «.roto»
 *   a.escribe(nombre, dato)   true si ha quedado en el disco; si no, avisa una vez
 *   a.borra(nombre)
 *   a.nombres(carpeta)        los que hay: ['sesiones/20261225-1.json', ...]
 *   a.total(), a.bytes(nombre)
 */
const fs = require('fs');
const path = require('path');

const TEMPORAL = '.tmp', ROTO = '.roto';

class Archivos {
    constructor(dir, log) { this.dir = dir; this.log = log; this.tam = {}; this.memoria = {}; this.avisado = false; }

    _ruta(nombre) { return path.join(this.dir, nombre); }

    /** Mira lo que hay en esas carpetas y quita los restos de una escritura cortada. '' es la principal. */
    mira(carpetas) {
        if (!this.dir) return;
        this.tam = {};
        carpetas.forEach((c) => {
            try {
                fs.readdirSync(this._ruta(c)).forEach((f) => {
                    const nombre = c ? c + '/' + f : f;
                    if (f.endsWith('.json' + TEMPORAL)) fs.unlinkSync(this._ruta(nombre));
                    else if (f.endsWith('.json')) this.tam[nombre] = fs.statSync(this._ruta(nombre)).size;
                });
            } catch (e) { if (e.code !== 'ENOENT') this.log.warn('datos: no se puede mirar ' + (c || 'la carpeta') + ': ' + e.message); }
        });
    }

    nombres(carpeta) { return Object.keys(this.tam).filter((n) => n.startsWith(carpeta + '/')); }

    bytes(nombre) { return this.tam[nombre] || 0; }

    total() { return Object.keys(this.tam).reduce((t, n) => t + this.tam[n], 0); }

    lee(nombre, vale) {
        let texto;
        try { texto = this.dir ? fs.readFileSync(this._ruta(nombre), 'utf8') : this.memoria[nombre]; } catch (e) {
            if (e.code !== 'ENOENT') this.log.warn('datos: no se puede leer ' + nombre + ': ' + e.message);
            return null;
        }
        if (texto === undefined) return null;
        try {
            const dato = JSON.parse(texto);
            if (vale(dato)) return dato;
            this._aparta(nombre, 'le falta algo');
        } catch (e) { this._aparta(nombre, e.message); }
        return null;
    }

    _aparta(nombre, porque) {
        this.log.warn('datos: ' + nombre + ' está dañado y se aparta: ' + porque);
        delete this.tam[nombre]; delete this.memoria[nombre];
        if (!this.dir) return;
        try { fs.renameSync(this._ruta(nombre), this._ruta(nombre + ROTO)); } catch (e) { this.log.warn('datos: no se puede apartar ' + nombre + ': ' + e.message); }
    }

    escribe(nombre, dato) {
        const texto = JSON.stringify(dato);
        if (!this.dir) { this.memoria[nombre] = texto; this.tam[nombre] = Buffer.byteLength(texto); return true; }
        const ruta = this._ruta(nombre);
        try {
            this._carpeta(path.dirname(ruta));
            escribeEntero(ruta, texto);
            this.tam[nombre] = Buffer.byteLength(texto); this.avisado = false;
            return true;
        } catch (e) {
            if (!this.avisado) this.log.warn('datos: no se puede guardar ' + nombre + ': ' + e.message);
            this.avisado = true;
            return false;
        }
    }

    /** mkdir -p: el del coche (Node 8) no lo trae. */
    _carpeta(ruta) {
        if (fs.existsSync(ruta)) return;
        this._carpeta(path.dirname(ruta));
        fs.mkdirSync(ruta);
    }

    borra(nombre) {
        delete this.tam[nombre]; delete this.memoria[nombre];
        if (!this.dir) return;
        try { fs.unlinkSync(this._ruta(nombre)); } catch (e) { if (e.code !== 'ENOENT') this.log.warn('datos: no se puede borrar ' + nombre + ': ' + e.message); }
    }
}

/** Primero en otro archivo, que llegue al disco, y solo entonces ocupa el sitio del anterior. */
function escribeEntero(ruta, texto) {
    const tmp = ruta + TEMPORAL;
    try {
        const fd = fs.openSync(tmp, 'w');
        try { fs.writeFileSync(fd, texto); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
        fs.renameSync(tmp, ruta);
    } catch (e) {
        try { fs.unlinkSync(tmp); } catch (e2) { /* no llegó a crearse: el fallo que importa es el primero */ }
        throw e;
    }
}

module.exports = { Archivos };
