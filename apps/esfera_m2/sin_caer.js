'use strict';
/**
 * sin_caer.js - para lo que llaman los relojes y los avisos del cuadro: un error sin recoger cierra la app, y el coche
 * puede borrar sus datos.
 *
 *   sinCaer(log, fn)     fn, pero si falla se apunta y se sigue; el mismo fallo repetido, una sola vez
 */
module.exports = function sinCaer(log, fn) {
    let ultimo = null;
    return (...x) => {
        try { return fn(...x); } catch (e) {
            if (e.message !== ultimo) { ultimo = e.message; log.warn('fallo: ' + (e.stack || e)); }
            return undefined;
        }
    };
};
