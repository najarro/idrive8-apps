'use strict';
/**
 * pantalla_usb.js - la pestaña USB: si serviría para un adaptador, y por qué.
 *
 *   pintaUsb(cv, tema, estado, { aCero, qr })     estado: Usb.estado(), con demo si los datos son inventados
 */
const G = require('./kit/gauges');
const { texto, PESTANAS, X, ANCHO, VERDE, RAYA } = require('./pantalla');

const FILA_Y = 150, FILA_H = 56, LETRA = 27, COL_ESTADO = 390, COL_DETALLE = 760, OTROS_MAX = 4;
const TITULAR = {
    bien: 'Buena señal: un programa podría usar el USB de este coche', falta: 'Pon una memoria USB en el puerto y espera unos segundos',
    singrupo: 'Este coche no tiene el grupo mgu_usb', admin: 'Se ve el USB, pero solo lo puede usar el administrador',
    otro: 'Se ve el USB, pero lo maneja otro grupo', bloquea: 'El coche rechaza los aparatos USB que no conoce', nolee: 'Esta app no puede mirar el USB de este coche',
    sinver: 'Se ve la memoria, pero esta app no puede ver su permiso',
};
const PERMISO = { grupo: 'sí', todos: 'sí, cualquiera', otro: 'lo tiene otro grupo', admin: 'solo el administrador', sinver: 'no se ve' };
const NOMBRES = { telefono: 'teléfono', camara: 'cámara', propia: 'sin clase conocida', red: 'red', mando: 'mando o teclado', bluetooth: 'Bluetooth', audio: 'audio', memoria: 'memoria', otro: 'sin clase conocida' };

/** [qué, cómo está, si está bien (null: no se sabe), detalle] */
function filas(e) {
    const { memoria: m, permiso: p } = e, vistos = e.puertos.length ? 'puertos vistos: ' + e.puertos.join(', ') : null;
    return [
        ['Grupo mgu_usb', !e.hayGrupos ? 'no se puede leer' : e.grupo === null ? 'no existe' : 'existe', e.hayGrupos ? e.grupo !== null : null, 'el permiso que pediría el programa del adaptador'],
        ['Memoria USB', m ? 'se ve' : 'no se ve', m ? true : null, [m && 'ahora en ' + m.puerto + (m.velocidad ? ', a ' + m.velocidad + ' Mb/s' : ''), vistos].filter(Boolean).join(' · ') || 'dice si el puerto lleva datos'],
        ['Permiso para usarla', p ? PERMISO[p.tipo] : 'sin memoria', p && p.tipo !== 'sinver' ? p.tipo === 'grupo' || p.tipo === 'todos' : null, p ? p.texto : ''],
        ['Aparatos nuevos', e.nuevos === null ? 'no lo dice' : e.nuevos ? 'los acepta' : 'los rechaza', e.nuevos, ''],
    ];
}

function pintaUsb(cv, t, e, acciones) {
    cv.clear(t.bg);
    G.frame(cv, t, PESTANAS, 1, e.demo ? [{ text: 'DEMO' }] : []);
    const w = 240, x2 = X + ANCHO - w, x1 = x2 - w - 16;
    G.button(cv, t, x1, 56, w, 46, 'Resultado en QR', acciones.qr);
    G.button(cv, t, x2, 56, w, 46, 'Empezar de cero', acciones.aCero);
    texto(cv, TITULAR[e.situacion], X, 92, 34, e.situacion === 'bien' ? VERDE : t.text, { negrita: true, ancho: (cv.own ? x1 : X + ANCHO) - X - 24 });
    filas(e).forEach(([que, como, bien, detalle], i) => {
        const y = FILA_Y + i * FILA_H, base = y + 38;
        cv.fillRect(X, y, ANCHO, 1, RAYA);
        texto(cv, que, X, base, LETRA, t.text, { ancho: COL_ESTADO - X - 20 });
        texto(cv, como, COL_ESTADO, base, LETRA, bien === null ? t.dim : bien ? VERDE : t.warn, { ancho: COL_DETALLE - COL_ESTADO - 20 });
        if (detalle) texto(cv, detalle, COL_DETALLE, base, LETRA, t.dim, { ancho: X + ANCHO - COL_DETALLE });
    });
    const otros = e.aparatos.filter((a) => a.clase !== 'memoria').map((a) => NOMBRES[a.clase] + ' en ' + a.puerto), mas = otros.length - OTROS_MAX;
    if (otros.length) texto(cv, 'También se ve: ' + otros.slice(0, OTROS_MAX).join(' · ') + (mas > 0 ? ' y ' + mas + ' más' : ''), X, 424, 23, t.dim, { ancho: ANCHO });
    texto(cv, 'Prueba los puertos de uno en uno, con esta pestaña abierta. Solo mira: no abre la memoria ni cambia nada.', X, 496, 21, t.dim, { ancho: ANCHO });
    return cv;
}

module.exports = { pintaUsb, TITULAR };
