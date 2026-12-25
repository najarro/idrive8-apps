'use strict';
/**
 * formatos.js - cómo escribe la posición cada servicio del coche. Cada lector devuelve:
 *
 *   { clave, claves, deRmc, kmh, utc, satelites, hdop, tipos, malas }
 *
 * clave: la posición tal como viene, solo para saber si ha cambiado; null si el mensaje no trae ninguna. Es un dato
 * privado: no se enseña ni se escribe en ningún sitio. Lo demás falta o es null cuando el formato no lo da.
 *
 * Las fórmulas son las que otros han leído en el programa de la pantalla (iDrive 7 y 8) o medido en un X3. En un M2
 * están por comprobar, y para eso es esta app.
 */
const NADA = Object.freeze({ clave: null });
const DOS32 = 4294967296, CENTRO = 2147483648;
// fuera de aquí, la red del coche dice «sin posición» (los límites del CarPlay de BMW: 90 y 180 grados)
const LAT = [1823483648, 2471483648], LON = [1499483648, 2795483648], SIN_PONER = 2147483647;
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

/** La posición de la red del coche: milésimas de segundo de arco desde 2^31. cola: 'CAN' o 'MOST'. */
const red = (cola) => (v) => {
    const o = donde(v, 'statusGPSLatitude' + cola);
    if (!o) return NADA;
    const lat = sinSigno(o['statusGPSLatitude' + cola]), lon = sinSigno(o['statusGPSLongitude' + cola]);
    if (lat === null || lon === null || (lat === SIN_PONER && lon === SIN_PONER)) return NADA;
    if (lat < LAT[0] || lat > LAT[1] || lon < LON[0] || lon > LON[1]) return NADA;
    return { clave: lat + ',' + lon };
};

/** Su velocidad, que viene en otro mensaje: centésimas de m/s desde 32768. bruto: el número tal cual, por si la escala es otra. */
const velocidadRed = (cola) => (v) => {
    const o = donde(v, 'speedGPS' + cola), bruto = o ? entero(o['speedGPS' + cola]) : null;
    return { bruto, kmh: bruto === null || bruto < VEL_CERO || bruto >= VEL_NADA ? null : (bruto - VEL_CERO) / 100 * 3.6 };
};

/** La de la navegación: grados, ya pegados a la calle del mapa. */
function navegacion(v) {
    const o = donde(v, 'latitude');
    if (!o || o.coordinatesValid === false || o.coordinatesValid === 0) return NADA;
    if (!esNum(o.latitude) || !esNum(o.longitude) || (!o.latitude && !o.longitude)) return NADA;
    return { clave: o.latitude + ',' + o.longitude };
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

/** Una frase NMEA con su suma bien: { tipo: 'GNRMC', campos }; null si no lo es o está rota. */
function frase(linea) {
    const m = /^\$([A-Z0-9]+),([^*]*)\*([0-9A-Fa-f]{2})$/.exec(linea);
    if (!m) return null;
    const suma = Array.from(m[1] + ',' + m[2]).reduce((x, c) => x ^ c.charCodeAt(0), 0);
    return suma === parseInt(m[3], 16) ? { tipo: m[1], campos: m[2].split(',') } : null;
}

/** Las frases NMEA del receptor. RMC trae posición, velocidad y hora; GGA, posición, satélites y calidad. */
function nmea(v) {
    const o = donde(v, 'nmeaString'), texto = o && typeof o.nmeaString === 'string' ? o.nmeaString : '';
    const lineas = texto.split(/[\r\n]+/).map((l) => l.trim()).filter((l) => l[0] === '$');
    const frases = lineas.map(frase).filter(Boolean);
    const son = (tipo) => frases.filter((f) => f.tipo.slice(-3) === tipo).map((f) => f.campos);
    const rmc = son('RMC').filter((c) => c[1] === 'A' && c[2] && c[4]), gga = son('GGA').filter((c) => Number(c[5]) > 0 && c[1] && c[3]);
    const claves = rmc.length ? rmc.map((c) => c.slice(2, 6).join('')) : gga.map((c) => c.slice(1, 5).join(''));
    const r = rmc[rmc.length - 1], g = gga[gga.length - 1];
    const nudos = r ? numero(r[6]) : null;
    return {
        clave: claves.length ? claves[claves.length - 1] : null, claves, deRmc: rmc.length > 0,
        kmh: nudos === null ? null : nudos * KMH_POR_NUDO, utc: r ? hora(r[0]) : null,
        satelites: g ? numero(g[6]) : null, hdop: g ? numero(g[7]) : null,
        tipos: frases.map((f) => f.tipo), malas: lineas.length - frases.length,
    };
}

/** Los servicios de los que nadie ha escrito el formato: las frases NMEA si las hay, o los números tal cual. */
function cualquiera(v) {
    const n = nmea(v);
    if (n.clave !== null) return n;
    const o = donde(v, 'latitude'), lat = o ? entero(o.latitude) : null, lon = o ? entero(o.longitude) : null;
    return lat === null || lon === null || (!lat && !lon) ? NADA : { clave: lat + ',' + lon };
}

/** Cómo es un mensaje por dentro, con los nombres y los tipos y sin ningún valor: para el registro. */
function miembros(v) {
    if (!esObjeto(v)) return v === null || v === undefined ? 'nada' : typeof v;
    const uno = (x) => (Array.isArray(x) ? ':array' : esObjeto(x) ? '{' + miembros(x) + '}' : ':' + typeof x);
    return Object.keys(v).map((k) => k + uno(v[k])).join(' ') || 'vacio';
}

module.exports = { red, velocidadRed, navegacion, fix, nmea, cualquiera, miembros };
