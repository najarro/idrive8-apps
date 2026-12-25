'use strict';
// El coche lleva Node 8: comprueba que estos archivos no usan una sintaxis más nueva.
//   node --expose-internals pruebas/node8.js apps/m_race_chrono/*.js

const fs = require('fs');
const lector = require('internal/deps/acorn/acorn/dist/acorn');       // el que trae Node

process.argv.slice(2).forEach((archivo) => {
    try {
        lector.parse(fs.readFileSync(archivo, 'utf8'), { ecmaVersion: 2017 });
        console.log('ok   ' + archivo);
    } catch (e) {
        console.log('MAL  ' + archivo + '  ' + e.message);
        process.exitCode = 1;
    }
});
