'use strict';
// El programa que dibuja en el cuadro (cluster-render), de mentira: habla su mismo idioma por el mismo tipo de conexión,
// apunta lo que le mandan y sabe pintarlo. Escrito a partir de su PROTOCOL.md; hace solo lo que usa Esfera M2.
//
//   const c = await sirve({ destinos: { esferam2: '2240x896' }, textos: true })
//   c.ruta                    dónde conectarse
//   c.capas                   Map ref -> { op, kind, target, ... }     c.mensajes: todo lo recibido, { op, bytes, ... }
//   c.enseña(destino) / c.esconde(destino)     lo que haría el cuadro al elegir la esfera o al salir un aviso
//   c.pinta(destino)          Canvas del tamaño del destino con lo que se vería
//   c.primerCuadro(destino)   al volver de estar escondida, lo primero que asoma: con la esfera escondida el programa guarda
//                             los cambios y no los pasa a la pantalla, que se queda con lo último que tenía. Las animaciones
//                             sí siguen, con el reloj de la pantalla (graph_ramses27.cpp, AnimationSystemRealTime)
//   c.adelanta(ms)            mueve ese reloj
//   await c.corta()           se cae; await c.vuelve()     arranca de nuevo, sin recordar nada

const net = require('net');
const os = require('os');
const path = require('path');
const { RAIZ } = require('./comun');
const { Canvas } = require(path.join(RAIZ, 'kit', 'runtime', 'canvas'));

const JSON_T = 0x4a, FRAME_T = 0x46, CLASES = ['ambient', 'content', 'overlay', 'alert'];
let serie = 0;
const rutaNueva = () => (process.platform === 'win32' ? '\\\\.\\pipe\\cuadro-' : path.join(os.tmpdir(), 'cuadro-')) + process.pid + '-' + (++serie);

function glifos(texto) {
    const g = {};
    texto.split(' ').forEach((x) => { const [cod, v] = x.split(':'); g[cod] = v.split(',').map(Number); });
    return g;
}

/** El valor (el primero, si lleva varios) de una animación pasado un tiempo desde que llegó; al acabar se queda en el último. */
function valor(claves, ms) {
    const k = claves.split(' ').map((x) => x.split(':').map((y) => Number(y.split(',')[0])));
    if (ms <= k[0][0]) return k[0][1];
    for (let i = 1; i < k.length; i++) if (ms < k[i][0]) return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * (ms - k[i - 1][0]) / (k[i][0] - k[i - 1][0]);
    return k[k.length - 1][1];
}

/** Una imagen en su sitio, estirada y girada sobre su eje. */
function pintaImagen(cv, c, grados) {
    if (!c.pixeles) return;
    const [w, h, iw, ih] = [c.w, c.h, c.iw, c.ih], px = c.px === undefined ? w / 2 : c.px, py = c.py === undefined ? h / 2 : c.py;
    const a = grados * Math.PI / 180, cos = Math.cos(a), sen = Math.sin(a), ex = c.x + px, ey = c.y + py;
    const esquinas = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => [ex + (x - px) * cos - (y - py) * sen, ey + (x - px) * sen + (y - py) * cos]);
    const lim = (i, f) => f.apply(null, esquinas.map((e) => e[i]));
    const muestra = (x, y, i) => (x < 0 || y < 0 || x >= iw || y >= ih ? 0 : c.pixeles[(y * iw + x) * 4 + i]);
    for (let y = Math.max(0, Math.floor(lim(1, Math.min))); y < Math.min(cv.h, Math.ceil(lim(1, Math.max))); y++) {
        for (let x = Math.max(0, Math.floor(lim(0, Math.min))); x < Math.min(cv.w, Math.ceil(lim(0, Math.max))); x++) {
            const dx = x + 0.5 - ex, dy = y + 0.5 - ey, sx = (dx * cos + dy * sen + px) * iw / w - 0.5, sy = (dy * cos - dx * sen + py) * ih / h - 0.5;
            if (sx < -1 || sy < -1 || sx > iw || sy > ih) continue;
            const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0, p = [0, 0, 0, 0];
            [[x0, y0, (1 - fx) * (1 - fy)], [x0 + 1, y0, fx * (1 - fy)], [x0, y0 + 1, (1 - fx) * fy], [x0 + 1, y0 + 1, fx * fy]].forEach(([qx, qy, peso]) => {
                const alfa = muestra(qx, qy, 3) * peso;
                for (let i = 0; i < 3; i++) p[i] += muestra(qx, qy, i) * alfa;
                p[3] += alfa;
            });
            if (p[3] > 0) cv._blend(x, y, [p[0] / p[3], p[1] / p[3], p[2] / p[3], p[3]], 1);
        }
    }
}

function pintaTexto(cv, c, capas) {
    const fuente = capas.get(c.font), hoja = capas.get(fuente.asset), g = glifos(fuente.glyphs), color = c.color.split(' ').map((v) => Number(v) * 255);
    const escala = (c.size || c.h) / fuente.line, letras = Array.from(c.text || '').slice(0, c.max).map((l) => g[l.codePointAt(0)]).filter(Boolean);
    if (escala !== 1) throw new Error('la letra no está hecha a su tamaño');
    const ancho = letras.reduce((n, l) => n + l[6], 0);
    let pluma = Math.round(c.x + (c.align === 'center' ? (c.w - ancho) / 2 : c.align === 'right' ? c.w - ancho : 0));
    letras.forEach(([x, y, w, h, izq, arriba, avance]) => {
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
            const v = hoja.pixeles[(y + j) * hoja.w + x + i], qx = pluma + izq + i, qy = c.y + arriba + j;
            if (v && qx >= c.x && qx < c.x + c.w && qy >= c.y && qy < c.y + c.h) cv._blend(qx, qy, color, v / 255);
        }
        pluma += avance;
    });
}

class Cuadro {
    constructor(o) {
        this.destinos = o.destinos; this.textos = o.textos !== false; this.ruta = rutaNueva();
        this.capas = new Map(); this.mensajes = []; this.rechazos = []; this.vistos = {}; this.enchufe = null; this.orden = 0;
        this.cristal = {}; this.adelanto = 0; this.abiertos = new Set();
    }

    abre() {
        this.servidor = net.createServer((s) => { this.enchufe = s; this.abiertos.add(s); let resto = Buffer.alloc(0); s.on('error', () => undefined); s.on('data', (d) => { resto = this._lee(Buffer.concat([resto, d])); }); s.on('close', () => { this.abiertos.delete(s); if (this.enchufe === s) { this.enchufe = null; this.capas = new Map(); } }); });
        return new Promise((listo, mal) => { this.servidor.on('error', mal); this.servidor.listen(this.ruta, listo); });
    }

    _lee(b) {
        while (b.length >= 5) {
            const n = b.readUInt32LE(0);
            if (b.length < 4 + n) break;
            const cuerpo = b.slice(5, 4 + n), bytes = 4 + n;
            if (b[4] === JSON_T) this._recibe(Object.assign(JSON.parse(cuerpo.toString('utf8')), { bytes }));
            else if (b[4] === FRAME_T) this._pixeles(cuerpo, bytes);
            else throw new Error('mensaje desconocido ' + b[4]);
            b = b.slice(4 + n);
        }
        return b;
    }

    _manda(ev) { if (!this.enchufe) return; const c = Buffer.from(JSON.stringify(ev)), m = Buffer.alloc(5 + c.length); m.writeUInt32LE(c.length + 1, 0); m[4] = JSON_T; c.copy(m, 5); this.enchufe.write(m); }
    _rechaza(m, reason) { this.rechazos.push(m.op + ' ' + m.ref + ': ' + reason); this._manda({ ev: 'error', op: m.op, ref: m.ref, reason }); }

    _recibe(m) {
        this.mensajes.push(m);
        const haz = { hello: '_hola', layer: '_capa', asset: '_capa', font: '_capa', set: '_cambia', text: '_cambia', animate: '_anima', stop: '_quieta', drop: '_quita' }[m.op];
        if (!haz) return this._rechaza(m, 'unknown op');
        return this[haz](m);
    }

    _hola() {
        this._manda({ ev: 'hello', proto: 1, backend: 'id8', targets: Object.keys(this.destinos).map((d) => d + ':' + this.destinos[d]).join(','), text: this.textos ? 1 : 0, cutout: 0 });
        Object.keys(this.vistos).forEach((d) => { if (this.vistos[d]) this._estado(d, 'shown'); });
    }

    _capa(m) {
        if (m.op !== 'font' && !this.destinos[m.target]) return this._rechaza(m, 'unknown target');
        if ((m.kind === 'text' || m.op === 'font') && !this.textos) return this._rechaza(m, 'unknown op');
        if (m.op === 'font' && !(this.capas.get(m.asset) && this.capas.get(m.asset).format === 'r8')) return this._rechaza(m, "a font's atlas is an r8 asset");
        if (m.kind === 'image' && !(m.iw > 0 && m.ih > 0 && m.iw <= 1920 && m.ih <= 720)) return this._rechaza(m, 'image size');
        if (m.kind === 'text' && !(this.capas.get(m.font) && this.capas.get(m.font).op === 'font')) return this._rechaza(m, 'no such font');
        this.capas.set(m.ref, Object.assign({ visible: 1, z: 0, class: 'content', rotate: 0 }, m, { orden: ++this.orden, anims: new Map(), pixeles: null }));
        return undefined;
    }

    _pixeles(b, bytes) {
        const ref = b.readUInt32LE(0), trozos = b.readUInt16LE(12), c = this.capas.get(ref), px = b.slice(14 + trozos * 8);
        this.mensajes.push({ op: 'pixeles', ref, bytes });
        if (!c || trozos) return this._rechaza({ op: 'frame', ref }, 'no such layer');
        if (px.length !== (c.op === 'asset' ? c.w * c.h * (c.format === 'r8' ? 1 : 4) : c.iw * c.ih * 4)) return this._rechaza({ op: 'frame', ref }, 'size');
        c.pixeles = px;
        return undefined;
    }

    _con(m, fn) { const c = this.capas.get(m.ref); return c ? fn(c) : this._rechaza(m, 'no such layer'); }
    _cambia(m) { return this._con(m, (c) => { const x = Object.assign({}, m); delete x.op; delete x.bytes; Object.assign(c, x); }); }
    _anima(m) {
        return this._con(m, (c) => {
            const valores = { rotate: 1, scale: 3 }[m.property], malas = m.keys.split(' ').some((k) => k.split(':')[1].split(',').length !== valores);
            if (!valores || malas || c.op !== 'layer' || !(m.anim > 0)) return this._rechaza(m, 'animation');
            c.anims.set(m.anim, { que: m.property, claves: m.keys, t: this._ahora() });
            return undefined;
        });
    }
    _quieta(m) { return this._con(m, (c) => (c.anims.delete(m.anim) ? undefined : this._rechaza(m, 'no such animation'))); }
    _quita(m) { return this._con(m, () => { if (Array.from(this.capas.values()).some((c) => c.font === m.ref || c.asset === m.ref)) return this._rechaza(m, 'in use'); this.capas.delete(m.ref); return undefined; }); }

    _estado(destino, state) { this._manda({ ev: 'target', target: destino, state, holder: '', reason: '' }); }
    enseña(destino) { this.vistos[destino] = true; this._estado(destino, 'shown'); }
    esconde(destino) {
        this.cristal[destino] = this.deDestino(destino).map((c) => Object.assign({}, c, { anims: new Map(c.anims) }));
        this.vistos[destino] = false; this._estado(destino, 'parked');
    }

    _ahora() { return Date.now() + this.adelanto; }
    adelanta(ms) { this.adelanto += ms; }
    _anim(c, que) { return Array.from(c.anims.values()).filter((a) => a.que === que).pop(); }

    /** Hacia dónde apunta esa capa, en grados; sin ms, cuando acabe de moverse. */
    giro(c, ms) { const g = this._anim(c, 'rotate'); return g ? valor(g.claves, ms === undefined ? 1e9 : ms) : c.rotate; }

    /** Si ahora mismo se vería: una capa encogida a nada no se ve. */
    seVe(c) { const e = this._anim(c, 'scale'); return !!c.visible && !(c.kind === 'text' && !c.text) && (!e || valor(e.claves, this._ahora() - e.t) > 0); }

    primerCuadro(destino) { return this.cristal[destino].filter((c) => this.seVe(c)); }

    /** Las capas de ese destino que se verían, de abajo arriba. */
    deDestino(destino) {
        return Array.from(this.capas.values()).filter((c) => c.op === 'layer' && c.target === destino && c.visible)
            .sort((a, b) => CLASES.indexOf(a.class) - CLASES.indexOf(b.class) || a.z - b.z || a.orden - b.orden);
    }

    pinta(destino) {
        const [w, h] = this.destinos[destino].split('x').map(Number), cv = new Canvas(w, h);
        this.deDestino(destino).filter((c) => this.seVe(c)).forEach((c) => (c.kind === 'text' ? pintaTexto(cv, c, this.capas) : pintaImagen(cv, c, this.giro(c))));
        return cv;
    }

    /** Lo que ocuparía en la memoria del programa, que cuenta el doble de cada imagen. */
    memoria() { return Array.from(this.capas.values()).reduce((n, c) => n + (c.pixeles ? c.pixeles.length * 2 : 0), 0); }

    corta() { this.capas = new Map(); this.abiertos.forEach((s) => s.destroy()); this.enchufe = null; return new Promise((listo) => this.servidor.close(listo)); }
    vuelve() { return this.abre(); }
}

async function sirve(o) { const c = new Cuadro(o); await c.abre(); return c; }

/** Espera a que se cumpla; falla si tarda. */
async function hasta(fn, que, ms) {
    const fin = Date.now() + (ms || 4000);
    while (!fn()) { if (Date.now() > fin) throw new Error('no llega: ' + que); await new Promise((r) => setTimeout(r, 5)); }
}

module.exports = { sirve, hasta };
