'use strict';
/**
 * formatos.js - cómo escribe la posición cada servicio del coche. Cada lector devuelve, en grados:
 *
 *   { lat, lon, clave, kmh, utc, hdop, deRmc }
 *
 * clave: la posición tal como viene, para saber si ha cambiado; null si el mensaje no trae ninguna que valga. utc: ms del día.
 * Lo que un formato no da, falta.
 *
 * Son los formatos de la Sonda GPS: fórmulas que otros han leído en el programa de la pantalla (iDrive 7 y 8) o medido en un
 * X3. En un M2 están por comprobar.
 */
const NADA = Object.freeze({ clave: null });
const DOS32 = 4294967296, CENTRO = 2147483648, POR_GRADO = 3600000;     // milésimas de segundo de arco
const SIN_PONER = 2147483647;
const VEL_CERO = 32768, VEL_NADA = 65535;
const KMH_POR_NUDO = 1.852;
const HONDO = 3;            // hasta dónde se busca un dato metido dentro de otro

const esObjeto = (v) => !!v && typeof v === 'object';
const esNum = (v) => typeof v === 'number' && isFinite(v);

/** Un entero que puede venir como número, texto u objeto de 64 bits; null si no lo es. */
function entero(v) {
    if (esNum(v)) return v;
    const s = v === null || v === undefined || Array.isArray(v) ? '' : String(v);
    return /^-?\d{1,20}$/.test(s) ? Number(s) : null;
}
const sinSigno = (v) => { const n = entero(v); return n !== null && n < 0 ? n + DOS32 : n; };

/** El objeto que tiene ese miembro, esté arriba o dentro de otro; null si no está. */
function donde(v, miembro, hondo) {
    if (!esObjeto(v)) return null;
    if (miembro in v) return v;
    if (hondo === 0) return null;
    return Object.keys(v).reduce((r, k) => r || donde(v[k], miembro, (hondo === undefined ? HONDO : hondo) - 1), null);
}

/** Una posición, si está en la Tierra y no es el 0,0 de quien todavía no sabe dónde está. */
function posicion(lat, lon) {
    if (!esNum(lat) || !esNum(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || (!lat && !lon)) return NADA;
    return { lat, lon, clave: lat + ',' + lon };
}

/** La posición de la red del coche: milésimas de segundo de arco desde 2^31. cola: 'CAN' o 'MOST'. */
const red = (cola) => (v) => {
    const o = donde(v, 'statusGPSLatitude' + cola);
    if (!o) return NADA;
    const lat = sinSigno(o['statusGPSLatitude' + cola]), lon = sinSigno(o['statusGPSLongitude' + cola]);
    if (lat === null || lon === null || (lat === SIN_PONER && lon === SIN_PONER)) return NADA;
    return posicion((lat - CENTRO) / POR_GRADO, (lon - CENTRO) / POR_GRADO);
};

/** Su velocidad en km/h, que viene en otro mensaje: centésimas de m/s desde 32768. */
const velocidadRed = (cola) => (v) => {
    const o = donde(v, 'speedGPS' + cola), bruto = o ? entero(o['speedGPS' + cola]) : null;
    return bruto === null || bruto < VEL_CERO || bruto >= VEL_NADA ? null : (bruto - VEL_CERO) / 100 * 3.6;
};

/** La de la navegación: grados, ya pegados a la calle del mapa. */
function navegacion(v) {
    const o = donde(v, 'latitude');
    return !o || o.coordinatesValid === false || o.coordinatesValid === 0 ? NADA : posicion(o.latitude, o.longitude);
}

/** La de los satélites que la navegación reenvía; solo vale con 2D o 3D. */
function fix(v) {
    const o = donde(v, 'fixType');
    if (!o) return NADA;
    const tipo = esNum(o.fixType) ? o.fixType : ['NO_FIX', 'FIX_1D', 'FIX_2D', 'FIX_3D'].indexOf(String(o.fixType));
    return tipo >= 2 ? navegacion(o.position || o) : NADA;
}

/** hhmmss.sss a ms del día. */
function hora(s) {
    const m = /^(\d\d)(\d\d)(\d\d(?:\.\d+)?)$/.exec(s || '');
    return m ? Math.round(((Number(m[1]) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000) : null;
}
const numero = (s) => (/^\d+(\.\d+)?$/.test(s || '') ? Number(s) : null);

/** ddmm.mmmm y su letra, a grados; null si no lo es. */
function grados(s, letra) {
    const m = /^(\d{1,3})(\d\d(?:\.\d+)?)$/.exec(s || '');
    return m ? (Number(m[1]) + Number(m[2]) / 60) * (letra === 'S' || letra === 'W' ? -1 : 1) : null;
}

/** Una frase NMEA con su suma bien: { tipo: 'GNRMC', campos }; null si no lo es o está rota. */
function frase(linea) {
    const m = /^\$([A-Z0-9]+),([^*]*)\*([0-9A-Fa-f]{2})$/.exec(linea);
    if (!m) return null;
    const suma = Array.from(m[1] + ',' + m[2]).reduce((x, c) => x ^ c.charCodeAt(0), 0);
    return suma === parseInt(m[3], 16) ? { tipo: m[1], campos: m[2].split(',') } : null;
}

/** Las frases NMEA del receptor: la última posición del mensaje. RMC la trae con velocidad; GGA, con su calidad. */
function nmea(v) {
    const o = donde(v, 'nmeaString'), texto = o && typeof o.nmeaString === 'string' ? o.nmeaString : '';
    const frases = texto.split(/[\r\n]+/).map((l) => frase(l.trim())).filter(Boolean);
    const ultima = (tipo, vale) => frases.filter((f) => f.tipo.slice(-3) === tipo && vale(f.campos)).map((f) => f.campos).pop();
    const r = ultima('RMC', (c) => c[1] === 'A'), g = ultima('GGA', (c) => Number(c[5]) > 0);
    const c = r ? r.slice(2, 6) : g ? g.slice(1, 5) : [], p = posicion(grados(c[0], c[1]), grados(c[2], c[3]));
    const nudos = r ? numero(r[6]) : null;
    return Object.assign({}, p, {
        deRmc: !!r, utc: hora((r || g || [])[0]), kmh: nudos === null ? null : nudos * KMH_POR_NUDO, hdop: g ? numero(g[7]) : null,
    });
}

/** Los servicios de los que nadie ha escrito el formato: frases NMEA, o grados con decimales. Un entero no se sabe qué es. */
function cualquiera(v) {
    const n = nmea(v);
    if (n.clave !== null) return n;
    const o = donde(v, 'latitude');
    return !o || (Number.isInteger(o.latitude) && Number.isInteger(o.longitude)) ? NADA : posicion(o.latitude, o.longitude);
}

module.exports = { red, velocidadRed, navegacion, fix, nmea, cualquiera };
