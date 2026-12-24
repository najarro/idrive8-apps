'use strict';
/**
 * estado.js - decide si el coche está listo para apretar. Sin dibujo ni lecturas, para poder probarlo
 * (pruebas/test_panel_m2.js).
 *
 *   estadoTemp(clave, valor, listoDesde, previo) -> 'sindato' | 'frio' | 'listo' | 'caliente'
 *   veredicto({ aceite, refrigerante, caja })    -> { palabra, estado, motivo, nota, frias: [clave] }
 *   new Ritmo()  .muestra(ms, { aceite, refrigerante, caja })   .minutos(clave, valor, objetivo, coche) -> min o null
 *
 * Los límites son los de la app Warm-Up del kit, no cifras oficiales de BMW.
 */
const CLAVES = ['aceite', 'refrigerante', 'caja'];
const NOMBRE = { aceite: 'Aceite', refrigerante: 'Refrigerante', caja: 'Caja' };
const AJUSTE = { aceite: 'listoAceite', refrigerante: 'listoRefrigerante', caja: 'listoCaja' };      // app.json
const CALIENTE = { aceite: 135, refrigerante: 118, caja: 125 };     // °C
// una vez alcanzado un estado, hace falta pasarse un poco para salir de él: rondando el límite no parpadea
const VUELVE_A_FRIO = 5, DEJA_DE_QUEMAR = 3;
const EL = { aceite: 'el aceite', refrigerante: 'el refrigerante', caja: 'la caja' };
const SOLO = { aceite: 'aceite', refrigerante: 'refrigerante', caja: 'caja' };
const DEL = { aceite: 'del aceite', refrigerante: 'del refrigerante', caja: 'de la caja' };

const esNum = (v) => typeof v === 'number' && isFinite(v);
/** 'el aceite, el refrigerante y la caja' */
function lista(claves, nombres, union) {
    const n = claves.map((k) => nombres[k]);
    return n.length > 1 ? n.slice(0, -1).join(', ') + union + n[n.length - 1] : n.join('');
}

function estadoTemp(clave, valor, listoDesde, previo) {
    if (!esNum(valor)) return 'sindato';
    if (valor >= CALIENTE[clave] - (previo === 'caliente' ? DEJA_DE_QUEMAR : 0)) return 'caliente';
    const caldeado = previo === 'listo' || previo === 'caliente';
    return valor >= listoDesde - (caldeado ? VUELVE_A_FRIO : 0) ? 'listo' : 'frio';
}

function veredicto(estados) {
    const con = (e) => CLAVES.filter((k) => estados[k] === e);
    const calientes = con('caliente'), frias = con('frio'), faltan = con('sindato');
    const nota = faltan.length ? 'sin dato ' + lista(faltan, DEL, ' ni ') : '';
    if (calientes.length) return { palabra: 'DEMASIADO CALIENTE', estado: 'caliente', motivo: 'Baja el ritmo hasta que se enfríe ' + lista(calientes, EL, ' y '), nota: '', frias };
    // el aceite es lo que manda: sin él no hay veredicto
    if (estados.aceite === 'sindato') return { palabra: 'SIN DATOS', estado: 'sindato', motivo: 'No llega la temperatura del aceite', nota: '', frias };
    if (frias.length) return { palabra: 'TODAVÍA NO', estado: 'frio', motivo: frias.length > 1 ? 'Faltan ' + lista(frias, SOLO, ' y ') : 'Falta ' + EL[frias[0]], nota, frias };
    return { palabra: 'LISTO', estado: 'listo', motivo: nota ? 'Lo demás a temperatura' : 'Todo a temperatura', nota, frias };
}

/* Cuánto falta: el ritmo medido en los últimos 3 minutos; al principio, uno típico (los de Warm-Up, °C por minuto). */
const TIPICO = { aceite: { marcha: 4, parado: 1.5 }, refrigerante: { marcha: 7, parado: 3 }, caja: { marcha: 3, parado: 0.8 } };
const VENTANA_MS = 180000, CADA_MS = 5000, MEDIDO_MS = 120000, MINIMO = 0.15, MAX_MIN = 45, MOTOR_PARADO = 300;

class Ritmo {
    constructor() { this.puntos = []; }

    muestra(ms, temps) {
        const n = this.puntos.length;
        if (n && ms - this.puntos[n - 1].ms < CADA_MS) return;
        this.puntos.push({ ms, temps: Object.assign({}, temps) });
        while (ms - this.puntos[0].ms > VENTANA_MS) this.puntos.shift();
    }

    /** °C por minuto (mínimos cuadrados) y el tiempo que abarca, o null con menos de 4 muestras. */
    _medido(clave) {
        const p = this.puntos.filter((x) => esNum(x.temps[clave])), n = p.length;
        if (n < 4) return null;
        const mx = p.reduce((a, x) => a + x.ms, 0) / n, my = p.reduce((a, x) => a + x.temps[clave], 0) / n;
        let num = 0, den = 0;
        p.forEach((x) => { num += (x.ms - mx) * (x.temps[clave] - my); den += (x.ms - mx) * (x.ms - mx); });
        return den ? { ritmo: num / den * 60000, abarca: p[n - 1].ms - p[0].ms } : null;
    }

    minutos(clave, valor, objetivo, coche) {
        if (!esNum(valor) || valor >= objetivo || (esNum(coche.rpm) && coche.rpm < MOTOR_PARADO)) return null;
        const tipico = TIPICO[clave][coche.speed > 10 ? 'marcha' : 'parado'], m = this._medido(clave);
        const peso = m ? Math.min(1, m.abarca / MEDIDO_MS) : 0;
        const ritmo = m ? peso * m.ritmo + (1 - peso) * tipico : tipico;
        if (ritmo < MINIMO) return null;                // no se está calentando
        const min = (objetivo - valor) / ritmo;
        return min > MAX_MIN ? null : min;
    }
}

module.exports = { CLAVES, NOMBRE, AJUSTE, CALIENTE, estadoTemp, veredicto, Ritmo };
