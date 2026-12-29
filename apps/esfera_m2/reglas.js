'use strict';
/**
 * reglas.js - de los datos del coche a lo que se ve en el cuadro.
 *
 *   angulo(rpm)                  grados de la aguja, en el sentido del reloj desde las 12
 *   cartaPuede(datos)            si la carta de ajuste puede salir: parado y sabiéndolo seguro
 *   escena(datos, carta)         { angulo, marcha, carta }     angulo null: sin aguja. carta: si está pedida en Ajustes
 */
const RPM_MAX = 8000, ROJO_DESDE = 7200, GIRO = 135;         // la escala va de -GIRO a +GIRO
const PARADO_KMH = 3, SIN_DATO = '—';

const angulo = (rpm) => Math.max(0, Math.min(1, rpm / RPM_MAX)) * 2 * GIRO - GIRO;

const cartaPuede = (d) => d.encendido && d.kmh !== null && d.kmh <= PARADO_KMH;

function escena(d, carta) {
    if (!d.encendido) return { angulo: null, marcha: '', carta: false };
    return { angulo: d.rpm === null ? null : angulo(d.rpm), marcha: d.marcha === null ? SIN_DATO : d.marcha, carta: carta && cartaPuede(d) };
}

module.exports = { angulo, cartaPuede, escena, RPM_MAX, ROJO_DESDE, PARADO_KMH, SIN_DATO };
