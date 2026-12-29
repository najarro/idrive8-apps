'use strict';
/**
 * turno.js - qué copia de la app dibuja en el cuadro. Puede haber dos a la vez, la que arranca con el coche y la que se
 * abre en la pantalla, y las dos dibujarían su aguja.
 *
 *   const t = new Turno({ dir, pid, vive, log })
 *   t.toma()                     al arrancar: la última que llega se lo queda
 *   t.mio()                      si le toca a esta; si la otra ha muerto, lo recupera
 */
const fs = require('fs');
const path = require('path');

const ARCHIVO = 'turno.json';

function estaVivo(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }

class Turno {
    constructor(o) {
        this.archivo = path.join(o.dir, ARCHIVO); this.pid = o.pid || process.pid;
        this.vive = o.vive || estaVivo; this.log = o.log; this.avisado = false;
    }

    toma() {
        const nuevo = this.archivo + '.' + this.pid;
        try {
            fs.writeFileSync(nuevo, JSON.stringify({ pid: this.pid }));
            fs.renameSync(nuevo, this.archivo);
        } catch (e) {
            if (!this.avisado) this.log.warn('turno: no se puede escribir: ' + e.message);
            this.avisado = true;
        }
    }

    _quien() { try { return JSON.parse(fs.readFileSync(this.archivo, 'utf8')).pid; } catch (e) { return null; } }

    mio() {
        const pid = this._quien();
        if (pid === this.pid) return true;
        if (typeof pid === 'number' && this.vive(pid)) return false;
        this.toma();
        return true;
    }
}

module.exports = { Turno };
