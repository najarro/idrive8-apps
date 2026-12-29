'use strict';
/**
 * usb.js - si este coche dejaría usar un adaptador Bluetooth en su USB. Solo lee: no abre ningún aparato ni cambia nada.
 *
 *   const u = new Usb({ fs });
 *   u.mira()         lo relee todo
 *   u.estado()       lo que hay que pintar; u.informe(), en líneas de texto; u.aCero(), olvida los puertos vistos
 *
 * El adaptador lo usaría un programa sin permisos de administrador: necesita el grupo mgu_usb y que los aparatos sean de ese
 * grupo. Una memoria USB cualquiera dice si el puerto lleva datos y de quién es lo que se enchufa. No se leen ni el nombre ni el
 * número de serie de los aparatos.
 */
const GRUPO = 'mgu_usb', GRUPOS = '/etc/group', NUCLEO = '/proc/sys/kernel/osrelease';
const APARATOS = '/sys/bus/usb/devices', PROGRAMAS = '/sys/bus/usb/drivers', NODOS = '/dev/bus/usb';
const CLASES = { '01': 'audio', '02': 'red', '03': 'mando', '06': 'telefono', '08': 'memoria', '09': 'hub', '0a': 'red', '0e': 'camara', e0: 'bluetooth', ff: 'propia' };
const RECHAZA = ['0', '2'];                 // authorized_default: ninguno, o solo los de dentro del coche
const LEER_ESCRIBIR = 0o6, LETRAS = ['r', 'w', 'x'];

const tres = (n) => ('00' + n).slice(-3);
/** 0o20664 -> crw-rw-r-- */
const enLetras = (modo) => 'c' + Array.from({ length: 9 }, (x, i) => (modo & (0o400 >> i) ? LETRAS[i % 3] : '-')).join('');

class Usb {
    constructor(o) { this.fs = o.fs; this.aCero(); this.ahora = null; }

    aCero() { this.puertos = []; this.permiso = null; }

    /* ---------- leer ---------- */
    _pide(que, ruta, opcion) {
        try { return this.fs[que](ruta, opcion); } catch (e) { this.sinLeer = this.sinLeer.concat(ruta + ' ' + (e.code || e.message)); return null; }
    }

    /** Un dato de un aparato; null si no lo tiene, que es normal. */
    _dato(aparato, cual) {
        try { return this.fs.readFileSync(APARATOS + '/' + aparato + '/' + cual, 'utf8').trim(); } catch (e) { return null; }
    }

    /** { nombre: número } de los grupos del sistema, o null. */
    _grupos() {
        const texto = this._pide('readFileSync', GRUPOS, 'utf8');
        return texto === null ? null : texto.split('\n').map((l) => l.split(':')).filter((c) => c.length > 2).reduce((r, c) => Object.assign(r, { [c[0]]: Number(c[2]) }), {});
    }

    /** Quién puede usar ese aparato: { tipo: 'grupo' | 'todos' | 'otro' | 'admin' | 'sinver', grupo, texto }. */
    _permiso(puerto, grupos) {
        const [bus, numero] = ['busnum', 'devnum'].map((k) => this._dato(puerto, k));
        const n = /^\d+$/.test(bus) && /^\d+$/.test(numero) ? this._pide('statSync', [NODOS, tres(bus), tres(numero)].join('/')) : null;
        if (!n) return { tipo: 'sinver', grupo: null, texto: 'sin archivo en /dev' };      // quizá solo se le esconde a la app
        const grupo = Object.keys(grupos || {}).find((k) => grupos[k] === n.gid) || String(n.gid), puede = (x) => (x & LEER_ESCRIBIR) === LEER_ESCRIBIR;
        const tipo = puede(n.mode) ? 'todos' : !puede(n.mode >> 3) || n.gid === 0 ? 'admin' : grupo === GRUPO ? 'grupo' : 'otro';
        return { tipo, grupo, texto: enLetras(n.mode) + ' ' + grupo };
    }

    _aparato(puerto, nombres, grupos) {
        const propia = this._dato(puerto, 'bDeviceClass');
        const partes = nombres.filter((n) => n.indexOf(puerto + ':') === 0).map((n) => this._dato(n, 'bInterfaceClass'));
        const clases = (propia === '00' || propia === 'ef' ? partes : [propia]).map((c) => CLASES[c]).filter(Boolean);
        return {
            puerto, id: this._dato(puerto, 'idVendor') + ':' + this._dato(puerto, 'idProduct'), velocidad: this._dato(puerto, 'speed'),
            clase: clases.indexOf('memoria') >= 0 ? 'memoria' : clases[0] || 'otro', permiso: this._permiso(puerto, grupos),
        };
    }

    mira() {
        this.sinLeer = [];
        const grupos = this._grupos(), nombres = this._pide('readdirSync', APARATOS);
        const aparatos = (nombres || []).filter((n) => /^\d+-[\d.]+$/.test(n)).sort().map((n) => this._aparato(n, nombres, grupos)).filter((a) => a.clase !== 'hub');
        const memorias = aparatos.filter((a) => a.clase === 'memoria');
        this.puertos = this.puertos.concat(memorias.map((a) => a.puerto).filter((p) => this.puertos.indexOf(p) < 0));
        if (memorias.length) this.permiso = memorias[0].permiso;
        // si acepta aparatos nuevos se decide en cada bus: cuentan los de la memoria, o todos si aún no se ha visto
        const buses = (nombres || []).filter((n) => /^usb\d+$/.test(n) && (!this.puertos.length || this.puertos.some((p) => 'usb' + p.split('-')[0] === n)));
        const acepta = buses.map((n) => this._dato(n, 'authorized_default')).filter((v) => v !== null);
        this.ahora = {
            hayGrupos: grupos !== null, seLee: grupos !== null && nombres !== null, grupo: grupos && GRUPO in grupos ? grupos[GRUPO] : null, aparatos, memoria: memorias[0] || null,
            nuevos: acepta.length ? acepta.every((v) => RECHAZA.indexOf(v) < 0) : null, programas: this._pide('readdirSync', PROGRAMAS) || [], nucleo: this._pide('readFileSync', NUCLEO, 'utf8'),
        };
    }

    /* ---------- lo que se sabe ---------- */
    _situacion() {
        const a = this.ahora;
        if (!a.seLee) return 'nolee';
        if (!this.puertos.length) return 'falta';
        if (a.nuevos === false) return 'bloquea';
        if (this.permiso.tipo === 'grupo' || this.permiso.tipo === 'todos') return 'bien';
        return this.permiso.tipo === 'admin' && a.grupo === null ? 'singrupo' : this.permiso.tipo;
    }

    estado() {
        if (!this.ahora) this.mira();
        const { hayGrupos, grupo, aparatos, memoria, nuevos } = this.ahora;
        return { situacion: this._situacion(), hayGrupos, grupo, aparatos, memoria, nuevos, permiso: this.permiso, puertos: this.puertos };
    }

    /** Para el QR: sin nombres ni números de serie. */
    informe() {
        const e = this.estado(), a = this.ahora;
        return ['USB: ' + e.situacion, GRUPO + ': ' + (!e.hayGrupos ? 'no se lee' : e.grupo === null ? 'no existe' : e.grupo),
            'puertos con memoria: ' + (e.puertos.join(', ') || 'ninguno'), 'permiso: ' + (e.permiso ? e.permiso.texto : 'sin memoria'),
            'aparatos nuevos: ' + (e.nuevos === null ? 'no lo dice' : e.nuevos ? 'si' : 'no')]
            .concat(e.aparatos.map((x) => [x.puerto, x.id, x.clase, x.velocidad, x.permiso.texto].join(' ')),
                'programas: ' + (a.programas.join(', ') || 'ninguno'), 'nucleo: ' + (a.nucleo || 'no se lee').trim(), this.sinLeer.length ? 'sin leer: ' + this.sinLeer.join(', ') : [])
            .map((l) => l.slice(0, 300));
    }
}

module.exports = { Usb };
