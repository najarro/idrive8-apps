'use strict';
/**
 * Lo que cuenta un Dragy Pro por Bluetooth, y si le sirve a M Race Chrono. Vale en node y en la página.
 *
 *   saludo(reto)    los cuatro bytes que espera para empezar a transmitir
 *   Tramas          junta los trozos y saca los mensajes UBX enteros: mete(bytes) -> [{ tipo, datos }]
 *   pvt(datos)      una posición: { itow, utc, horaBuena, fix, satelites, lat, lon, precision, v }
 *   Medida          llega(bytes, t); resumen(), juicio() y texto(aparato), que no dicen dónde está
 *
 * El saludo y los mensajes son los que han descrito github.com/jremick/dragy-dash y github.com/ezl0l/dragy-ble.
 */
(function (fuera) {
    const MARCA = [0xB5, 0x62], LARGO_MAX = 2048;             // un mensaje más largo es una marca que no lo era
    const POSICION = '01 07', LARGO_PVT = 92, FIX_3D = 3, HORA_ENTERA = 7;
    const SEMANA_MS = 604800000, SALTO_MS = 2000, VENTANA_MS = 120000;
    const QUIETO = 0.5, GRADO_M = 111195;                     // m/s; metros de un grado de latitud
    const MINIMO_S = 5, HZ_BIEN = 10, PIERDE_BIEN = 0.01;     // para juzgar: segundos oídos, ritmo y parte que se pierde

    function saludo(reto) {
        if (reto.length < 2) throw new Error('el Dragy no ha mandado los dos bytes del saludo');
        const [a, b] = reto;
        return Uint8Array.of(a, b, a ^ b, a & b);
    }

    /* ---------------- los mensajes ---------------- */
    const hex = (n) => ('0' + n.toString(16).toUpperCase()).slice(-2);

    /** Si cuadran los dos últimos bytes del mensaje que ocupa de i a fin. */
    function cuadra(todo, i, fin) {
        let a = 0, b = 0;
        for (let k = i + 2; k < fin - 2; k++) { a = (a + todo[k]) & 255; b = (b + a) & 255; }
        return a === todo[fin - 2] && b === todo[fin - 1];
    }

    class Tramas {
        constructor() { this.rotas = 0; this._resto = new Uint8Array(0); }

        mete(bytes) {
            const todo = new Uint8Array(this._resto.length + bytes.length), salen = [];
            todo.set(this._resto); todo.set(bytes, this._resto.length);
            let i = 0;
            for (;;) {
                while (i < todo.length && !(todo[i] === MARCA[0] && (i + 1 === todo.length || todo[i + 1] === MARCA[1]))) i++;
                if (i + 6 > todo.length) break;
                const largo = todo[i + 4] | todo[i + 5] << 8, fin = i + largo + 8;
                if (largo > LARGO_MAX) { i += 2; continue; }
                if (fin > todo.length) break;
                if (cuadra(todo, i, fin)) {
                    salen.push({ tipo: hex(todo[i + 2]) + ' ' + hex(todo[i + 3]), datos: todo.slice(i + 6, fin - 2) });
                    i = fin;
                } else { this.rotas++; i += 2; }
            }
            this._resto = todo.slice(i);
            return salen;
        }
    }

    function pvt(datos) {
        if (datos.length !== LARGO_PVT) return null;
        const d = new DataView(datos.buffer, datos.byteOffset, datos.length), u8 = (i) => d.getUint8(i), i32 = (i) => d.getInt32(i, true), u32 = (i) => d.getUint32(i, true);
        return {
            itow: u32(0), utc: Date.UTC(d.getUint16(4, true), u8(6) - 1, u8(7), u8(8), u8(9), u8(10)) + i32(16) / 1e6, horaBuena: (u8(11) & HORA_ENTERA) === HORA_ENTERA,
            fix: u8(20), satelites: u8(23), lat: i32(28) / 1e7, lon: i32(24) / 1e7, precision: u32(40) / 1000, v: i32(60) / 1000,
        };
    }

    /* ---------------- lo que se mide ---------------- */
    const percentil = (lista, q) => (lista.length ? lista.slice().sort((a, b) => a - b)[Math.floor((lista.length - 1) * q)] : null);
    const metros = (a, b) => Math.hypot((b.lat - a.lat) * GRADO_M, (b.lon - a.lon) * GRADO_M * Math.cos(a.lat * Math.PI / 180));
    const quieta = (p) => p.fix === FIX_3D && Math.abs(p.v) < QUIETO;

    /** Lo que se mueve la posición en un segundo con el aparato quieto; null si no lo ha estado. */
    function temblor(lista) {
        const saltos = []; let j = 0;
        lista.forEach((p) => {
            while (p.t - lista[j].t > 1000) j++;
            if (p.t - lista[j].t === 1000 && quieta(p) && quieta(lista[j])) saltos.push(metros(lista[j], p));
        });
        return percentil(saltos, 0.5);
    }

    const coma = (n, cifras) => (n === null ? 'sin datos' : n.toFixed(cifras).replace('.', ','));
    const siNo = (x) => (x ? 'sí' : 'no');

    /** Lo recibido en los últimos dos minutos. */
    class Medida {
        constructor() { this._tramas = new Tramas(); this._lista = []; this._bytes = 0; this._trozo = 0; }

        llega(bytes, t) {
            this._bytes += bytes.length; this._trozo = Math.max(this._trozo, bytes.length);
            this._tramas.mete(bytes).filter((m) => m.tipo === POSICION).map((m) => pvt(m.datos)).filter(Boolean).forEach((p) => this._apunta(p, t));
        }

        _apunta(p, llego) {
            const antes = this._lista[this._lista.length - 1], pasa = antes ? (p.itow - antes.itow + SEMANA_MS) % SEMANA_MS : 0;
            if (antes && !pasa) return;
            // al coger satélites pone en hora su reloj: eso no son posiciones perdidas, se empieza de nuevo
            const salta = antes && Math.abs(pasa - (llego - antes.llego)) > SALTO_MS;
            const nueva = Object.assign({ llego, t: antes && !salta ? antes.t + pasa : 0, bytes: this._bytes, rotas: this._tramas.rotas }, p);
            this._lista = (salta ? [] : this._lista.filter((x) => nueva.t - x.t <= VENTANA_MS)).concat(nueva);
        }

        resumen() {
            const l = this._lista; if (!l.length) return null;
            const a = l[0], z = l[l.length - 1], pasos = l.slice(1).map((p, i) => p.t - l[i].t), cada = percentil(pasos, 0.5);
            const tarda = l.map((p) => p.llego - p.t), buena = z.fix === FIX_3D;
            return {
                posiciones: l.length, segundos: (z.t - a.t) / 1000, hz: cada && Math.round(10000 / cada) / 10,
                perdidas: pasos.reduce((r, x) => r + Math.round(x / cada) - 1, 0), rotas: z.rotas - a.rotas,
                trozo: this._trozo, bytes: l.length > 1 ? (z.bytes - a.bytes) / (z.llego - a.llego) * 1000 : null, retraso: percentil(tarda, 0.95) - percentil(tarda, 0),
                fix: z.fix, satelites: z.satelites, horaBuena: z.horaBuena, precision: buena ? z.precision : null, temblor: temblor(l),
            };
        }

        /** Lo que necesita la app: [{ que, estado: bien, mal o falta, texto }]. */
        juicio() {
            const r = this.resumen(), pronto = !r || r.segundos < MINIMO_S, espera = 'hacen falta unos segundos', faltan = r && r.perdidas + r.rotas;
            const pon = (que, estado, texto) => ({ que, estado, texto });
            return [
                r ? pon('Transmite', 'bien', 'manda posiciones') : pon('Transmite', 'falta', 'todavía no ha llegado ninguna posición'),
                pronto ? pon('Ritmo', 'falta', espera) : pon('Ritmo', r.hz >= HZ_BIEN ? 'bien' : 'mal', coma(r.hz, r.hz % 1 ? 1 : 0) + ' por segundo; el coche da 1'),
                pronto ? pon('Sin pérdidas', 'falta', espera) : pon('Sin pérdidas', faltan <= PIERDE_BIEN * (r.posiciones + faltan) ? 'bien' : 'mal', faltan + ' perdidas de ' + (r.posiciones + faltan)),
                r && r.fix === FIX_3D && r.horaBuena ? pon('Posición y hora', 'bien', r.satelites + ' satélites') : pon('Posición y hora', 'falta', 'necesita ver el cielo: ' + (r ? r.satelites : 0) + ' satélites'),
            ];
        }

        /** Para copiar y mandar: sin el sitio y sin el número del aparato. */
        texto(aparato) {
            const r = this.resumen(), dice = (x) => (x === null || x === undefined ? 'no lo dice' : x);
            const quien = 'Dragy ' + aparato.nombre.slice(0, 5) + '-…; modelo ' + dice(aparato.modelo) + '; firmware ' + dice(aparato.firmware) + '; batería ' + (aparato.bateria === null ? 'no lo dice' : aparato.bateria + ' %');
            if (!r) return quien + '\nNo ha llegado ninguna posición.';
            return [quien,
                (r.hz === null ? 'Sin ritmo todavía: ' : coma(r.hz, r.hz % 1 ? 1 : 0) + ' posiciones por segundo: ') + r.posiciones + ' en ' + Math.round(r.segundos) + ' s, ' + r.perdidas + ' perdidas y ' + r.rotas + ' rotas',
                'Avisos de hasta ' + r.trozo + ' bytes; ' + (r.bytes === null ? 'sin datos' : Math.round(r.bytes)) + ' bytes por segundo; llegan con hasta ' + Math.round(r.retraso) + ' ms de retraso',
                'Posición: ' + siNo(r.fix === FIX_3D) + '; hora: ' + siNo(r.horaBuena) + '; satélites: ' + r.satelites + '; precisión que dice tener: ' + coma(r.precision, 1) + ' m',
                'Quieto, la posición se mueve en un segundo: ' + coma(r.temblor, 2) + ' m'].join('\n');
        }
    }

    Object.assign(fuera, { saludo, Tramas, pvt, Medida });
}(typeof module === 'undefined' ? (window.Dragy = {}) : module.exports));
