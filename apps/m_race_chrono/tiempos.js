'use strict';
/** tiempos.js - los tiempos en letra: décimas, con coma, y una raya cuando no hay. */
const NADA = '—';

const decimas = (d) => Math.floor(d / 10) + ',' + d % 10;

/** 72449 → «1:12,4»; aprox le pone «≈» delante. */
function tiempo(ms, aprox) {
    if (ms === null) return NADA;
    const d = Math.round(ms / 100), resto = d % 600;                 // en décimas antes de partir: nunca sale «1:60,0»
    return (aprox ? '≈' : '') + Math.floor(d / 600) + ':' + (resto < 100 ? '0' : '') + decimas(resto);
}

/** -310 → «−0,3»; +80 → «+0,1»; sin signo si no llega a media décima. */
function diferencia(ms) {
    if (ms === null) return NADA;
    const d = Math.round(Math.abs(ms) / 100);
    return (d === 0 ? '' : ms < 0 ? '−' : '+') + decimas(d);
}

const sector = (ms) => (ms === null ? NADA : decimas(Math.round(ms / 100)));

module.exports = { tiempo, diferencia, sector };
