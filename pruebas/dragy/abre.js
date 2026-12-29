'use strict';
/**
 * Abre en Chrome o Edge la página que conecta un Dragy Pro a este PC.
 *
 *   node pruebas/dragy/abre.js [--simulado]
 *
 * La página solo se ve desde este PC y no puede mandar nada fuera. Se cierra con Ctrl+C.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

const PUERTO = 8733;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const DA = { '/': 'index.html', '/pagina.css': 'pagina.css', '/dragy.js': 'dragy.js', '/conexion.js': 'conexion.js', '/falso.js': 'falso.js', '/pagina.js': 'pagina.js' };
const CABECERAS = { 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; base-uri 'none'; form-action 'none'", 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' };

function responde(pide, da) {
    const ruta = pide.url.split('?')[0], archivo = Object.prototype.hasOwnProperty.call(DA, ruta) ? DA[ruta] : null;
    if (!archivo) { da.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); da.end('no está'); return; }
    fs.readFile(path.join(__dirname, archivo), (e, texto) => {
        da.writeHead(e ? 500 : 200, Object.assign({ 'Content-Type': e ? 'text/plain; charset=utf-8' : TIPOS[path.extname(archivo)] }, CABECERAS));
        da.end(e ? 'no se puede leer ' + archivo : texto);
    });
}

/** El servidor, ya escuchando; con 0, en el puerto que haya libre. */
const sirve = (puerto) => new Promise((si, no) => {
    const s = http.createServer(responde);
    s.once('error', no); s.listen(puerto, '127.0.0.1', () => si(s));
});

/** Chrome, o Edge si no está; null si no hay ninguno donde siempre. */
const navegador = () => [['ProgramFiles', 'Google/Chrome/Application/chrome.exe'], ['ProgramFiles(x86)', 'Google/Chrome/Application/chrome.exe'], ['LOCALAPPDATA', 'Google/Chrome/Application/chrome.exe'], ['ProgramFiles(x86)', 'Microsoft/Edge/Application/msedge.exe']]
    .filter(([de]) => process.env[de]).map(([de, resto]) => path.join(process.env[de], resto)).find((r) => fs.existsSync(r)) || null;

if (require.main === module) {
    const url = 'http://127.0.0.1:' + PUERTO + '/' + (process.argv.includes('--simulado') ? '?simulado' : ''), con = navegador();
    sirve(PUERTO).then(() => {
        console.log((con ? 'Abierta en el navegador: ' : 'Abre en Chrome o Edge: ') + url + '\nCtrl+C para cerrarla.');
        if (con) spawn(con, [url], { detached: true, stdio: 'ignore' }).on('error', () => console.log('No se ha podido abrir el navegador: abre tú esa dirección.')).unref();
    }).catch((e) => { console.error(e.code === 'EADDRINUSE' ? 'Ya está abierta: ' + url : e.message); process.exitCode = 1; });
}

module.exports = { sirve };
