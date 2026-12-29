'use strict';
// Esfera M2: vista previa en el PC del centro del cuadro, a tamaño real. El emulador del kit no enseña el cuadro, así que
// la app dibuja en el de mentira (cuadro_falso.js) y aquí se marca lo que BMW se queda en cada vista (medidas.js).
//   node pruebas/captura_esfera.js [carpeta]     deja esfera-m2-normal.png, esfera-m2-m.png y esfera-m2-carta.png

const fs = require('fs');
const path = require('path');
const { RAIZ } = require('./comun');
const { sirve, hasta } = require('./cuadro_falso');

const app = (modulo) => require(path.join(RAIZ, 'apps', 'esfera_m2', modulo));
const { Cuadro, ENTRADAS } = app('cuadro'), { ClusterRender } = app('cluster_render_client'), { escena } = app('reglas'), M = app('medidas'), { TEXTO } = app('letras');
const { Canvas } = require(path.join(RAIZ, 'kit', 'runtime', 'canvas'));
const CARPETA = process.argv[2] || path.join(RAIZ, 'capturas'), LETRA = { font: TEXTO, literal: true };

const VISTAS = [
    { archivo: 'esfera-m2-normal.png', zona: 'normal', nombre: 'Vista normal', color: '#4aa3ff', datos: { rpm: 3150, marcha: '4', kmh: 72, encendido: true }, carta: false },
    { archivo: 'esfera-m2-m.png', zona: 'm', nombre: 'Vista M', color: '#ffb224', datos: { rpm: 7350, marcha: '3', kmh: 134, encendido: true }, carta: false },
    { archivo: 'esfera-m2-carta.png', zona: 'normal', nombre: 'Carta de ajuste, vista normal', color: '#4aa3ff', datos: { rpm: 850, marcha: 'P', kmh: 0, encendido: true }, carta: true },
];

function marco(cv, z, color) {
    const T = 14, H = 24;
    for (let x = z.x; x < z.x + z.w; x += H) { cv.fillRect(x, z.y, Math.min(T, z.x + z.w - x), 2, color); cv.fillRect(x, z.y + z.h - 2, Math.min(T, z.x + z.w - x), 2, color); }
    for (let y = z.y; y < z.y + z.h; y += H) { cv.fillRect(z.x, y, 2, Math.min(T, z.y + z.h - y), color); cv.fillRect(z.x + z.w - 2, y, 2, Math.min(T, z.y + z.h - y), color); }
}

/** Lo que se vería: el hueco que da BMW en esa vista y, en gris, lo que se queda. */
function compone(v, dibujo) {
    const { w, h } = M.LIENZO, d = M.DADA[v.zona], cv = new Canvas(w, h);
    cv.clear('#000000');
    cv.blit(dibujo, 0, 0);
    [[0, 0, d.x, h], [d.x + d.w, 0, w - d.x - d.w, h], [d.x, 0, d.w, d.y], [d.x, d.y + d.h, d.w, h - d.y - d.h]].forEach(([x, y, a, b]) => { if (a > 0 && b > 0) cv.fillRect(x, y, a, b, '#23272f'); });
    if (!v.carta) marco(cv, M.SEGURA[v.zona], v.color);
    const ancho = d.x - 40;
    cv.text(v.nombre, 24, 50, ancho > 500 ? 36 : 24, '#ffffff', LETRA);
    cv.text('Gris: lo dibuja BMW', 24, 90, 24, '#aeb6c2', LETRA);
    if (!v.carta) cv.text('Raya: lo que se ve seguro', 24, 122, 24, v.color, LETRA);
    return cv;
}

async function captura(v) {
    const falso = await sirve({ destinos: { [ENTRADAS[0]]: '2240x896', [ENTRADAS[1]]: '2240x896' } });
    let ms = 0;
    const c = new Cuadro({ cliente: new ClusterRender('esfera_m2', falso.ruta), reloj: () => ms, escena: () => escena(v.datos, v.carta), log: { info() {}, warn: (x) => { throw new Error(x); } } });
    try {
        c.empieza();
        await hasta(() => c.estado() === 'sinElegir', 'conexión');
        falso.enseña(ENTRADAS[0]);
        await hasta(() => c.visible, 'a la vista');
        ms += 1000; c.paso();
        await hasta(() => { const l = falso.deDestino(ENTRADAS[0]); return l.length === (v.carta ? 4 : 3) && l.every((x) => x.kind === 'text' ? x.text === v.datos.marcha : x.pixeles); }, 'dibujo');
        if (falso.rechazos.length) throw new Error(falso.rechazos.join('; '));
        fs.writeFileSync(path.join(CARPETA, v.archivo), compone(v, falso.pinta(ENTRADAS[0])).png(9));
        console.log(v.archivo);
    } finally { c.para(); await falso.corta(); }
}

VISTAS.reduce((p, v) => p.then(() => captura(v)), Promise.resolve()).catch((e) => { console.error(e.stack || e); process.exitCode = 1; });
