'use strict';
/**
 * pantalla.js - la página de la pantalla central: la esfera en pequeño y cómo está en el cuadro.
 *
 *   pinta(cv, tema, { estado, datos, escena, carta })
 *       estado: el de cuadro.estado(), o 'parada'; datos: Datos.lee(); escena: reglas.escena(); carta: si está pedida
 */
const G = require('./kit/gauges');
const { pintaCara, pintaAguja, pintaMarcha } = require('./cara');
const { TEXTO } = require('./letras');
const { SIN_DATO } = require('./reglas');

const ESFERA = { x: 290, y: 284, k: 0.88 };
const X = 580, ANCHO = 980;                  // la columna de textos
const VERDE = '#2fd27a', AMBAR = '#ffb224';

// los cuatro primeros son los del diseño, tal cual
const DICE = {
    visible: ['A la vista en el cuadro', VERDE],
    sinElegir: ['Elige “Esfera M2” en el menú del cuadro', AMBAR],
    sinEntrada: ['Reinicia la pantalla desde la Store para que aparezca en el cuadro', AMBAR],
    sinPrograma: ['Con el coche parado, instala o actualiza Cluster renderer desde la Store y reinicia la pantalla', AMBAR],
    conectando: ['Conectando con el cuadro…', null],
    parada: ['Parada, como todas las apps', null],
};

/** Parte el texto en líneas que quepan. */
function lineas(cv, s, tam, ancho) {
    return s.split(' ').reduce((l, palabra) => {
        const junta = l.length ? l[l.length - 1] + ' ' + palabra : palabra;
        const cabe = l.length && cv.textWidth(junta, tam, { font: TEXTO, literal: true }) <= ancho;
        return cabe ? l.slice(0, -1).concat(junta) : l.concat(palabra);
    }, []);
}

/** Escribe un párrafo y devuelve dónde acaba. */
function parrafo(cv, s, y, tam, color) {
    const l = lineas(cv, s, tam, ANCHO);
    l.forEach((linea, i) => cv.text(linea, X, y + i * tam * 1.15, tam, color, { font: TEXTO, literal: true }));
    return y + l.length * tam * 1.15;
}

function diceCarta(v) {
    if (v.escena.carta && v.estado === 'visible') return 'Carta de ajuste puesta. Se quita sola al moverte o al apagar.';
    if (!v.datos.encendido) return 'La carta de ajuste sale con el contacto puesto.';
    if (v.datos.kmh === null) return 'No llega la velocidad del coche. Sin saber que está parado, la carta de ajuste no sale.';
    return 'La carta de ajuste sale cuando la esfera está a la vista en el cuadro.';
}

const lectura = (d) => [
    (d.rpm === null ? SIN_DATO : Math.round(d.rpm)) + ' rpm',
    'marcha ' + (d.marcha === null ? SIN_DATO : d.marcha),
    (d.kmh === null ? SIN_DATO : Math.round(d.kmh)) + ' km/h',
].join('  ·  ');

module.exports = function pinta(cv, t, v) {
    const [dice, color] = DICE[v.estado], { x, y, k } = ESFERA;
    cv.clear(t.bg);
    G.frame(cv, t, ['Esfera'], 0, []);
    pintaCara(cv, x, y, k);
    pintaMarcha(cv, x, y, k, v.escena.marcha);
    if (v.escena.angulo !== null) pintaAguja(cv, x, y, k, v.escena.angulo);
    const fin = parrafo(cv, dice, 190, 56, color || t.text);
    if (v.carta) parrafo(cv, diceCarta(v), fin + 14, 32, t.text);
    cv.text('Lo que llega del coche', X, 432, 26, t.dim, { font: TEXTO, literal: true });
    cv.text(lectura(v.datos), X, 474, 36, t.text, { font: TEXTO, literal: true });
    return cv;
};
