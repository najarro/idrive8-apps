# M Race Chrono: plan de trabajo

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** un cronómetro de vueltas para el M2 G87 que reconoce el circuito, cierra las vueltas y guarda la sesión sin tocar nada.

**Arquitectura:** el GPS del coche se convierte en posiciones `{hora, lugar, velocidad}`. Un director las reparte a los cronómetros de
los circuitos cercanos, al aprendizaje y al almacén. Todo eso corre en `background`; la pantalla solo lee `director.estado()`.

**Tecnología:** JavaScript para Node 8, el `kit/` del repositorio, sin dependencias. Python y Pillow solo para hornear las letras.

**Diseño:** [2026-12-25-m-race-chrono-design.md](../specs/2026-12-25-m-race-chrono-design.md). Se leen los dos: el plan no repite el porqué.

## Restricciones globales

- App nueva en `apps/m_race_chrono/`, versión `0.1.0`, `mguHmi: ["ID8"]`, `autostart: true`. No se toca `kit/`, `apps/panel_m2/` ni `apps/sonda_gps/`.
- Node 8: sintaxis ES2017. Sin `{...objeto}`, `?.`, `??`, `Array.flat` ni `catch {}`. Lo comprueba `pruebas/node8.js` (tarea 1).
- Sin dependencias externas ni internet. No se escribe nada en el coche: solo se leen señales.
- Código, textos, pruebas y commits en español. Archivos de menos de 400 líneas y funciones de menos de 50.
- Lo que haga falta de la Sonda o de Panel M2 se copia.
- Los datos de la demostración nunca llegan al almacén real.
- Nunca se suben el SDK de BMW, recorridos grabados ni fotos aéreas.
- Cada tarea: prueba que falla, código, prueba que pasa, `/verify` (no en commits de solo pruebas o documentos) y commit local en la
  rama `m-race-chrono`. Los commits van como
  `najarro <6606745+najarro@users.noreply.github.com>` (variables `GIT_AUTHOR_*` y `GIT_COMMITTER_*`) y acaban con
  `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. **A GitHub no se sube nada hasta que el usuario lo pida.**

## Qué vigilar

Lo que el diseño no dice y más probablemente fastidiaría a quien la use. Cada línea tiene su prueba en la tarea indicada.

1. **La pantalla abre otro proceso.** El kit no asegura que la app arrancada con el coche y la que se abre en el paddock sean la misma. La
   sesión debe seguir con su numeración y solo un proceso puede escribir (tareas 8 y 10).
2. **La hora del GPS salta** al coger satélites o a medianoche UTC. Esa vuelta no puede salir con un tiempo absurdo y «buena» (tarea 9).
3. **Dos viajes iguales por la misma autovía** con la app abierta no son un circuito (tarea 6).
4. **Se borra la sesión que tenía el récord.** El récord pasa a la siguiente mejor vuelta que quede (tarea 8).
5. **El disco está lleno o no deja escribir.** El cronómetro sigue y la pantalla no se cae (tarea 8).

## Decisiones que añade este plan

- **Límite al aprendizaje:** la vuelta tiene que durar menos de 15 minutos y medir menos de 25 km (Nürburgring Nordschleife mide 20,8).
  El recorrido en memoria se borra al apagar el coche. Refuerza el objetivo de no crear circuitos por la calle.
- **Aprender mira solo el último paso por cada sitio.** Si valiera cualquier paso anterior a más de 800 m, tres vueltas a una rotonda pasarían por
  circuito en modo prueba: lo hacía la simulación. Con esta regla no, y sigue aprendiendo 600 de 600 tandas en 15 circuitos.
- **El largo se mide con el cuentakilómetros** (`odo`), no uniendo posiciones, que en las curvas recorta: error máximo del 1,9 % en vez del 3,8 %.
- **Solo fuentes que avisan solas.** Las que hay que preguntar no valen: no se sabe cuánto hace de esa posición.
- **Comparar trazados cuando falta señal:** el tramo sin señal se cambia por el de la otra vuelta si los metros cuadran con los del
  cuentakilómetros. Simulado con cortes de 4 a 12 s: 479 de 480 vueltas iguales reconocidas y 357 de 360 distintas separadas. Las tres que
  fallan son de Jerez, donde las dos variantes solo se diferencian en 10 m.
- **Dos circuitos a la vez:** mientras no haya vueltas cerradas manda la última meta cruzada, pero una meta aprendida no quita el sitio a una
  de la lista. Con vueltas cerradas, solo se cambia si otro circuito cierra una vuelta entera sin que se cruce la meta del actual.
- **«Incompleta» sin escribir al apagar:** la vuelta sin repetir se guarda como `porConfirmar`. Al leer una sesión que ya no está en curso, eso
  significa «Incompleta». Así da igual que el coche corte la corriente.
- **Ajustes:** la página del kit, como en la Sonda. No se copia la de Panel M2.

## Archivos

| Archivo en `apps/m_race_chrono/` | Se encarga de |
|---|---|
| `geo.js` | metros, cruce de meta, comparar recorridos |
| `cronometro.js` | de posiciones a vueltas, para una meta |
| `trazados.js` | qué trazado es cada vuelta y si es buena |
| `directo.js` | diferencia en vivo y sectores |
| `aprende.js` | descubrir una meta |
| `circuitos.js`, `circuitos.json`, `DATOS.txt` | la lista, quién está cerca y las licencias |
| `almacen.js`, `usb.js` | guardar, borrar, límite de espacio, CSV |
| `formatos.js`, `gps.js` | leer las señales del coche y elegir fuente |
| `director.js` | juntarlo todo: sesiones, reglas, modo prueba |
| `tiempos.js` | «1:12,4», «−0,3», «≈» |
| `pista.js`, `letras.js`, `letras/`, `medidas.js` | estilo, copiado de Panel M2 |
| `crono.js`, `vueltas.js` | las dos páginas |
| `demo.js`, `demo.json`, `main.js`, `app.json`, `icon.png` | demostración y arranque |

Pruebas: `pruebas/comun.js`, `pruebas/node8.js`, `pruebas/simulador.js`, `pruebas/datos/trazados.json`, `pruebas/repite.js` y
`pruebas/test_crono_{reglas,datos,gps,tandas,pantalla}.js`. Herramienta: `tools/trazados_osm.js`.

## Tipos comunes

```
Circuito { id, nombre, lat, lon, rumbo, deLaLista, prueba, creado }   rumbo: grados de brújula, 0 norte, 90 este
Fix      { t, lat, lon, v, odo, llego }      t: ms, siempre avanza · v: m/s · odo: metros sumados con la velocidad del coche ·
                                             llego: ms del reloj que solo avanza, al recibirla
Punto    { t, x, y, v, odo, s }              t: ms desde el principio de la vuelta · x, y: metros al este y norte de la meta ·
                                             s: metros recorridos desde el principio de la vuelta
Vuelta   { desde, ms, kmhMax, motivo, puntos }   motivo: null, 'boxes' o 'senal' · desde: t del cruce que la abre
Trazado  { id, nombre, largo, forma: Punto[], record: { ms, sesion, n } | null }
Sesion   { id, circuito, empezada, dia, prueba, cerrada, vueltas: [{ n, desde, ms, kmhMax, motivo, trazado, porConfirmar, sectores }] }
```

`empezada` es la fecha en ms, `dia` es `'AAAA-MM-DD'` local, `sectores` son tres ms o `null`.

---

### Task 1: trazados reales y simulador

**Archivos:** crear `tools/trazados_osm.js`, `pruebas/datos/trazados.json`, `pruebas/datos/LICENCIA.txt`, `pruebas/comun.js`, `pruebas/node8.js`,
`pruebas/simulador.js`, `pruebas/test_crono_reglas.js`. Modificar `.gitignore` (añadir `grabaciones/`).

**Interfaces que produce:**
- `comun.js`: `test(nombre, fn)`, `corre()`, `cerca(a, b, margen, que)`, `app(modulo)` → `require` de `apps/m_race_chrono/<modulo>` con `./kit/` resuelto como en `test_sonda_gps.js:15-20`.
- `simulador.js`: `azar(semilla)` → función `[0,1)`; `pista(id, variante = 0)` → `{ id, largo, puntos, circuito: Circuito }` con la meta donde más se corre;
  `tanda(pista, { semilla, vueltas, boxes, cortes, hz, conHora, reves })` → `{ fixes: Fix[], verdad: [{ desde, ms, boxes }] }`;
  `viaje(puntosLatLon, kmh, semilla)` → `Fix[]`; `quieto(latLon, segundos, semilla)` → `Fix[]`.

- [ ] **Paso 1:** crear la rama `m-race-chrono` y hacer commit del diseño y de este plan: `docs: diseño y plan de M Race Chrono`.
- [ ] **Paso 2:** escribir `tools/trazados_osm.js <respuesta de Overpass>`: junta los tramos `highway=raceway` hasta cerrar la vuelta más parecida al largo
  pedido, suaviza y deja un punto cada 10 m con 6 decimales. Consulta: `way["highway"="raceway"]` en España, con `out geom`. El algoritmo está hecho en
  `trazado()` de `scratchpad/circ/sim_reglas.js`; si ya no existe esa carpeta, se vuelve a pedir a Overpass (con un User-Agent genérico).
  Largos en metros: jarama 3910, barcelona 4660 y 4730, jerez 4430 y 4440, cheste 4010 y 3360, motorland 5340 y 5080, navarra 3960 y 2650,
  albacete 3530 y 2260, calafat 3250, castelloli 4130, monteblanco 4430, ascari 5440 y 4310, almeria 4025, guadix 2780 y 1980, cartagena 3500 y 3310,
  kotarr 1780. Añadir andalucia si el trazado sale cerrado. `LICENCIA.txt`: © colaboradores de OpenStreetMap, ODbL.
- [ ] **Paso 3:** escribir `node8.js`: recibe archivos y los analiza con el lector que trae Node (`internal/deps/acorn/acorn/dist/acorn`, `ecmaVersion: 2017`).
  Se ejecuta con `node --expose-internals pruebas/node8.js apps/m_race_chrono/*.js`.
- [ ] **Paso 4: pruebas que fallan**, en `test_crono_reglas.js`:

```js
test('simulador: la misma semilla da la misma tanda', () => {
    const o = { semilla: 7, vueltas: 3 };
    assert.deepStrictEqual(tanda(pista('jarama'), o), tanda(pista('jarama'), o));
});
test('simulador: vueltas creibles y una posicion por segundo', () => {
    const { fixes, verdad } = tanda(pista('jarama'), { semilla: 1, vueltas: 4 });
    verdad.forEach((v) => assert(v.ms > 90000 && v.ms < 130000, String(v.ms)));
    fixes.slice(1).forEach((f, i) => cerca(f.t - fixes[i].t, 1000, 1));
});
```

- [ ] **Paso 5:** ejecutar `node pruebas/test_crono_reglas.js`. Esperado: `MAL` en las dos.
- [ ] **Paso 6:** escribir `simulador.js`. Coche: 1,1 g de lado, 0,9 g frenando, 0,45 g acelerando, tope 230 km/h, ritmo ±2 % por vuelta y trazada ±4 m.
  GPS: error lento de 1,5 m más ruido de 0,5 m. Con `conHora: false`, cada hora baila ±50 ms. En `boxes`: carril a 14 m del centro a 55 km/h y 240 s
  parado. `cortes: [[segundo, dura]]` quita posiciones. `odo` lleva un error de escala fijo del 0,5 %. Referencia: `tanda2()` de `sim_reglas.js`.
- [ ] **Paso 7:** ejecutar otra vez. Esperado: `2 de 2 correctas`. Commit: `test: trazados reales y simulador de tandas`.

---

### Task 2: `geo.js`

**Archivos:** crear `apps/m_race_chrono/geo.js`; probar en `pruebas/test_crono_reglas.js`.

**Produce:** `plano(circuito)` → `{ xy(fix) → {x, y}, latLon({x, y}) → {lat, lon}, meta: { x: 0, y: 0, rumbo } }` (aquí `rumbo` en radianes desde el este);
`distancia(a, b)` en metros entre `{lat, lon}`; `conMetros(puntos)` → los mismos con `s`; `aligera(puntos)` → un punto cada 10 m o más, con el
primero y el último; `cruce(a, b, meta)` → ms desde `a`, o `null`; `sobre(punto, linea, desde, hasta)` → `{ d, s }`; `coincide(a, b)` → bool.

- [ ] **Paso 1: pruebas que fallan**

```js
test('cruce: reparte el hueco con la velocidad', () => {
    const meta = { x: 0, y: 0, rumbo: 0 };
    cerca(cruce({ t: 0, x: -20, y: 0, v: 40 }, { t: 1000, x: 20, y: 0, v: 40 }, meta), 500, 0.01);
    cerca(cruce({ t: 0, x: -20, y: 0, v: 20 }, { t: 1000, x: 20, y: 0, v: 60 }, meta), 618.03, 0.01);
});
test('cruce: ni al reves, ni a 16 m, ni sin llegar', () => {
    const meta = { x: 0, y: 0, rumbo: 0 }, p = (x, y) => ({ t: x, x, y, v: 40 });
    assert.strictEqual(cruce(p(20, 0), p(-20, 0), meta), null);
    assert.strictEqual(cruce(p(-20, 16), p(20, 16), meta), null);
    assert(cruce(p(-20, 14), p(20, 14), meta) !== null);
    assert.strictEqual(cruce(p(-20, 0), p(-1, 0), meta), null);
});
```

  Además: `plano: ida y vuelta con menos de 1 cm` (rumbo de brújula 90 → 0 rad; 0 → π/2) y, con el simulador, `coincide` en 12 circuitos con 10 parejas
  cada uno: iguales sin cortes 100 %; iguales con un corte de 4 a 12 s en una, al menos el 97 %; variantes distintas al menos el 97 % sin contar Jerez.
- [ ] **Paso 2:** ejecutar. Esperado: `MAL` en las nuevas.
- [ ] **Paso 3:** escribir `geo.js`. Estas dos fórmulas están ya probadas en simulación y se ponen tal cual; el resto es libre:

```js
const HUECO_MS = 3000, IGUAL_M = 20, CERCA_META_M = 15, GIRO_META = 0.8;
const girar = (a, b) => { const d = Math.abs(a - b) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };

/** Milisegundos desde a hasta la meta, o null. Entre las dos posiciones acelera por igual, de a.v a b.v. */
function cruce(a, b, meta) {
    const ux = Math.cos(meta.rumbo), uy = Math.sin(meta.rumbo);
    const da = (a.x - meta.x) * ux + (a.y - meta.y) * uy, db = (b.x - meta.x) * ux + (b.y - meta.y) * uy;
    if (!(da < 0 && db >= 0) || girar(Math.atan2(b.y - a.y, b.x - a.x), meta.rumbo) > GIRO_META) return null;
    const f = -da / (db - da), lado = (a.y + (b.y - a.y) * f - meta.y) * ux - (a.x + (b.x - a.x) * f - meta.x) * uy;
    if (Math.abs(lado) > CERCA_META_M) return null;
    const T = b.t - a.t, media = (a.v + b.v) / 2;
    if (!(media > 0)) return f * T;
    const A = (b.v - a.v) / 2, C = -f * media;
    return T * (Math.abs(A) < 1e-9 ? f : (-a.v + Math.sqrt(a.v * a.v - 4 * A * C)) / (2 * A));
}

/** Los trozos de b que a no vio por falta de señal; null si no cuadran con el cuentakilómetros. */
function tapados(a, b) {
    const trozos = [];
    for (let j = 1; j < a.length; j++) {
        if (a[j].t - a[j - 1].t <= HUECO_MS) continue;
        const u = sobre(a[j - 1], b).s, v = sobre(a[j], b).s, hizo = a[j].odo - a[j - 1].odo;
        if (Math.abs(v - u - hizo) > 15 + 0.05 * hizo) return null;
        trozos.push([u, v]);
    }
    return trozos;
}
/** El segundo punto que más se aparta: uno suelto puede ser un salto del GPS. */
function separacion(a, b, sinMirar) {
    const d = a.filter((p) => !sinMirar.some(([u, v]) => p.s > u && p.s < v)).map((p) => sobre(p, b).d).sort((x, y) => y - x);
    return d.length > 1 ? d[1] : 0;
}
function coincide(a, b) {
    const deA = tapados(a, b), deB = tapados(b, a);
    return !!deA && !!deB && separacion(b, a, deA) < IGUAL_M && separacion(a, b, deB) < IGUAL_M;
}
```

- [ ] **Paso 4:** ejecutar. Esperado: todas `ok`. Commit: `feat: M Race Chrono, cruce de meta y comparación de recorridos`.

---

### Task 3: `cronometro.js`

**Archivos:** crear `apps/m_race_chrono/cronometro.js`; probar en `pruebas/test_crono_reglas.js`.

**Usa:** `geo.plano`, `geo.cruce`, `geo.conMetros`.
**Produce:** `NORMAL = { cruceKmh: 20, lentoKmh: 20, lentoMs: 5000, metaKmh: 80 }`, `PRUEBA = { cruceKmh: 20, lentoKmh: 3, lentoMs: 30000, metaKmh: 0 }`;
`class Cronometro({ circuito, reglas })`: `posicion(fix)` → `Vuelta` cerrada o `null`; `marca()` → la vuelta en curso será `'senal'`;
`enCurso` → `{ desde, puntos }` o `null`; `ultimoCruce` → `t` o `null`.

- [ ] **Paso 1: pruebas que fallan** (nombre → comprobación)
  - `cuenta todas las vueltas y acierta el tiempo`: 15 circuitos × 5 semillas × 6 vueltas; mismas vueltas que `verdad` salvo las que caen en los 3
    primeros o últimos segundos; error: mediana ≤ 30 ms y 95 % ≤ 80 ms con hora, ≤ 70 y ≤ 180 ms sin ella.
  - `parado encima de la meta no cruza nunca`: `quieto(meta, 1800, 3)` → 0 vueltas y `ultimoCruce === null`.
  - `la A-1 junto a Jarama no cuenta`: `viaje` recto paralelo a la recta de meta, a 50 m, a 120 km/h, en los dos sentidos → 0 cruces.
  - `en sentido contrario no cuenta`: `tanda(jarama, { reves: true })` → 0 vueltas.
  - `boxes`: con `boxes: [3]`, la vuelta que entra y la que sale tienen `motivo === 'boxes'` y las demás `null`.
  - `boxes sin parar`: cruzar la meta a 60 km/h marca las dos vueltas que la comparten; a 85 km/h, ninguna.
  - `hueco en la meta`: un corte de 5 s sobre la meta deja `'senal'` en las dos vueltas; el mismo corte a media vuelta las deja en `null`.
  - `boxes manda sobre senal` cuando se dan los dos.
  - `modo prueba`: a 40 km/h con una parada de 20 s la vuelta es buena; con 40 s, `'boxes'`.
  - `la vuelta empieza y acaba en la meta`: `puntos[0].t === 0`, último `t === ms`, y los dos a menos de 15 m de `(0, 0)`.
- [ ] **Paso 2:** ejecutar y ver que fallan.
- [ ] **Paso 3:** escribir la clase. El tiempo lento se suma por la diferencia entre dos posiciones seguidas por debajo de `lentoKmh`. `kmhMax` sale de `v`.
- [ ] **Paso 4:** ejecutar, todas `ok`. Commit: `feat: M Race Chrono, cronómetro de vueltas`.

---

### Task 4: `trazados.js`

**Archivos:** crear `apps/m_race_chrono/trazados.js`; probar en `pruebas/test_crono_reglas.js`.

**Usa:** `geo.coincide`, `geo.aligera`.
**Produce:** `class Trazados(conocidos: Trazado[])`: `juzga(vuelta, n)` → `{ trazado: id | null, porConfirmar: bool, confirma: n | null }`;
`cierra()` → los `n` que quedan sin repetir; `confirmados()` → `Trazado[]`.

- [ ] **Paso 1: pruebas que fallan**
  - `la primera vuelta queda por confirmar y la segunda la confirma`: `{ porConfirmar: true, confirma: null }` y luego `{ porConfirmar: false, confirma: 1 }`, mismo `trazado`.
  - `un trazado ya conocido vale a la primera`: `porConfirmar === false`.
  - `boxes y senal no abren trazado`: `trazado === null`.
  - `una media vuelta suelta sale en cierra()` y no aparece en `confirmados()`; las buenas anteriores siguen bien.
  - `dos trazados en la misma sesion`: motorland variante 0 y 1, dos vueltas cada una → dos confirmados, `'5,3 km'` y `'5,1 km'`.
  - `si dos se llaman igual, el segundo lleva « (2)»` (jerez, 4,4 km).
  - `una forma con cortes se cambia por la primera sin cortes`.
- [ ] **Paso 2:** ejecutar y ver que fallan.
- [ ] **Paso 3:** escribir la clase. `forma` va aligerada. El `id` es `'t' + número`, el siguiente libre. `largo` es la diferencia de `odo` y
  `nombre`, ese largo en km con una décima y coma.
- [ ] **Paso 4:** ejecutar, todas `ok`. Commit: `feat: M Race Chrono, reconoce el trazado de cada vuelta`.

---

### Task 5: `directo.js` y `tiempos.js`

**Archivos:** crear los dos; probar en `pruebas/test_crono_reglas.js`.

**Usa:** `geo.sobre`.
**Produce:** `class Directo(referencia: Vuelta)`: `posicion(punto)`, `diferencia(t, v)` → ms o `null` (negativo: ganando), `parciales()` → `[ms|null, ms|null, ms|null]`;
`sectores(vuelta, referencia)` → tres ms; `tiempo(ms, aprox)`, `diferencia(ms)`, `sector(ms)` → texto.

- [ ] **Paso 1: pruebas que fallan**

```js
test('tiempos: decimas con coma y sin 60 segundos', () => {
    assert.strictEqual(tiempo(72449), '1:12,4');
    assert.strictEqual(tiempo(119960), '2:00,0');
    assert.strictEqual(tiempo(59949), '0:59,9');
    assert.strictEqual(tiempo(112800, true), '≈1:52,8');
    assert.strictEqual(tiempo(null), '—');
    assert.deepStrictEqual([-310, 80, 20, -20, null].map(diferencia), ['−0,3', '+0,1', '0,0', '0,0', '—']);
    assert.strictEqual(sector(36240), '36,2');
});
```

  - `diferencia en vivo`: 15 circuitos, referencia = vuelta 1, comparada con la verdad de la vuelta 2, justo en cada posición y 0,5 y 0,9 s después:
    mediana ≤ 80 ms y 95 % ≤ 300 ms.
  - `apartado mas de 20 m da null y vuelve al regresar`.
  - `dos rectas paralelas a menos de 20 m no se confunden`: referencia en horquilla con las rectas a 15 m; `s` nunca salta de una a otra.
  - `tras un corte de 12 s a 230 km/h vuelve a dar diferencia`.
  - `los sectores suman la vuelta` (±1 ms) y los de la referencia consigo misma son iguales a los suyos.
- [ ] **Paso 2:** ejecutar y ver que fallan.
- [ ] **Paso 3:** escribirlos. La proyección solo avanza: busca desde 30 m antes de la última hasta 100 m más 1,5 veces lo que marque el cuentakilómetros desde
  entonces. Entre dos posiciones suma `v × tiempo`. El tiempo de la referencia en un metro se calcula con la misma aceleración uniforme que `cruce`.
- [ ] **Paso 4:** ejecutar, todas `ok`. Commit: `feat: M Race Chrono, diferencia en vivo y sectores`.

---

### Task 6: `aprende.js`

**Archivos:** crear `apps/m_race_chrono/aprende.js`; probar en `pruebas/test_crono_reglas.js`.

**Usa:** `geo.distancia`.
**Produce:** `CONDICIONES = { minM: 800, seguidas: 5, cercaM: 15, kmh: 100, maxM: 25000, maxMs: 900000 }`, `CONDICIONES_PRUEBA` igual con `kmh: 30`;
`class Aprende(condiciones)`: `posicion(fix)` → `{ lat, lon, rumbo, largo }` o `null`; `recorrido()` → `Fix[]`; `olvida()`.

- [ ] **Paso 1: pruebas que fallan**
  - `aprende en los 15 circuitos`: 3 semillas cada uno, saliendo de un punto al azar; meta encontrada antes de acabar la 2.ª vuelta, `largo` a menos del 3 % del real y
    puesta donde la pista permite al menos el 60 % de la punta (en simulación, lo peor fue el 71 %).
  - `con esa meta salen las vueltas ya dadas`: `recorrido()` repetido por un `Cronometro` nuevo da las mismas vueltas que `verdad`, menos la primera a medias.
  - `una rotonda de 60 m de radio, diez vueltas a 40 km/h` → `null`, también con `CONDICIONES_PRUEBA`.
  - `una vuelta a la manzana de 1.200 m a 50 km/h` → `null`; con `CONDICIONES_PRUEBA` → meta.
  - `ida y vuelta por la misma carretera` (sentidos contrarios, separados 8 m) → `null`.
  - `dos viajes iguales por autovia a 120 km/h, el segundo 40 minutos despues` → `null`.
  - `un circulo de 40 km de autovia a 120 km/h, dos veces` → `null`.
  - `la memoria no crece sin fin`: 30.000 posiciones → `recorrido().length <= 10000`.
- [ ] **Paso 2:** ejecutar y ver que fallan.
- [ ] **Paso 3:** escribir la clase. Para cada posición se busca hacia atrás, sin contar los últimos 60 m, el paso más reciente a menos de `cercaM` y con rumbo a menos
  de 0,5 rad. «Repite» si desde ese paso hay de `minM` a `maxM` metros y menos de `maxMs`; si el más reciente está más cerca, no se sigue buscando. A las `seguidas` repeticiones seguidas hay vuelta, si en ella se pasó de `kmh`. La meta es la posición más rápida de
  esa vuelta, con el rumbo desde la anterior. Referencia: `aprende()` de `sim_reglas.js`.
- [ ] **Paso 4:** ejecutar, todas `ok`. Commit: `feat: M Race Chrono, aprende circuitos nuevos`.

---

### Task 7: lista de circuitos

**Archivos:** crear `apps/m_race_chrono/circuitos.json`, `circuitos.js`, `DATOS.txt`; probar en `pruebas/test_crono_datos.js`.

**Usa:** `geo.distancia`.
**Produce:** `lista()` → `Circuito[]` validados con `deLaLista: true`; `cercanos(circuitos, latLon)` → los que tienen la meta a menos de 3.000 m, el más cercano primero.
Entrada del archivo: `{ "id", "nombre", "lat", "lon", "rumbo", "meta": "pintada" | "recta", "fuente" }`.

- [ ] **Paso 1: pruebas que fallan**

```js
const IDS = ['albacete', 'almeria', 'andalucia', 'ascari', 'barcelona', 'calafat', 'cartagena', 'castelloli', 'cheste', 'guadix', 'jarama',
    'jerez', 'kotarr', 'monteblanco', 'motorland', 'navarra'];
test('estan los 16 y cada uno con su meta', () => {
    assert.deepStrictEqual(lista().map((c) => c.id).sort(), IDS);
    lista().forEach((c) => assert(['pintada', 'recta'].indexOf(c.meta) >= 0 && c.rumbo >= 0 && c.rumbo < 360, c.id));
});
test('Almeria y Andalucia salen las dos y Jarama solo', () => { /* cercanos() en cada meta: 2, 2 y 1 */ });
test('una entrada rota se salta y se dice cual', () => { /* lat de texto, rumbo 400, id repetido: aviso y fuera */ });
```

  - `cada meta esta en la pista`: a menos de 15 m del trazado de OpenStreetMap y con el rumbo de la marcha a menos de 15°. Excepciones escritas en la prueba, con su
    motivo: solo se admiten `andalucia` y `kotarr`.
- [ ] **Paso 2:** ejecutar y ver que fallan.
- [ ] **Paso 3:** colocar las 16 metas, una a una. Para cada circuito: pedir al WMS del IGN (`https://www.ign.es/wms-inspire/pnoa-ma`, capa `OI.OrthoimageCoverage`) unos
  200 m alrededor de la recta, mirar la foto y apuntar el centro de la línea. Las fotos van al scratchpad. Punto de partida: Barcelona `41.570019,2.261210`,
  `41.573088,2.261306` y `41.570986,2.262025`; MotorLand `41.075452,-0.188645` y `41.078289,-0.197815`; Guadix `37.399798,-3.073003`; Jarama, línea ya vista dentro de
  `40.61640,-3.58530` a `40.61760,-3.58330`. El sentido se comprueba con dos fuentes: `oneway` de OpenStreetMap y un plano público del circuito.
  Si la línea no se ve, `"meta": "recta"`.
- [ ] **Paso 4:** escribir `circuitos.js` y `DATOS.txt` (OpenStreetMap ODbL; PNOA © IGN, CC BY 4.0, scne.es). Ejecutar, todas `ok`.
- [ ] **Paso 5:** apuntar en la tabla de la sección 6 del diseño lo que se haya encontrado. Commit: `feat: M Race Chrono, los 16 circuitos`.

---

### Task 8: `almacen.js` y `usb.js`

**Archivos:** crear los dos; probar en `pruebas/test_crono_datos.js` con carpetas temporales.

**Produce:** `class Almacen({ dir, log, maxBytes = 40 * 1024 * 1024, pid = process.pid })`, con `dir: null` solo en memoria:
`circuitos()`, `guardaCircuito(c)`, `trazados(circuito)`, `guardaTrazados(circuito, trazados)`, `sesiones()` (la más nueva primero), `guardaSesion(s)`,
`guardaRecorrido(sesion, n, puntosLatLon)`, `recorrido(sesion, n)` → puntos o `null`, `borraSesion(id)` → `{ olvidado: nombre | null }`, `mando()` → bool.
`usb.js`: `memoria(mounts)` → carpeta o `null`; `copia(almacen, sesion, carpeta)` → `Promise<{ archivo } | { error }>`.

Carpetas: `circuitos.json`, `trazados/<circuito>.json`, `sesiones/<id>.json`, `recorridos/<sesion>-<n>.json`, `mando.json`. Las posiciones se guardan en latitud y longitud.

- [ ] **Paso 1: pruebas que fallan**
  - `lo guardado vuelve igual` con otro `Almacen` sobre la misma carpeta; `con dir null no escribe nada`.
  - `se corta a media escritura`: con un `.tmp` a medias, se lee la versión anterior.
  - `archivo danado`: JSON cortado, `null`, `[]` y una sesión sin `vueltas` → se renombra a `*.roto`, un aviso en el registro y el resto se lee.
  - `disco lleno`: con `fs.writeFileSync` lanzando `ENOSPC`, `guardaSesion` no lanza, avisa una vez y `sesiones()` incluye la sesión de memoria.
  - `limite de espacio`: con `maxBytes` pequeño se borran los recorridos más viejos, nunca los de una vuelta récord ni ninguna sesión.
  - `borrar la sesion del record`: el récord pasa a la mejor vuelta buena que quede en ese trazado, sin contar las de prueba; si no queda ninguna, el trazado se olvida.
  - `borrar la ultima sesion de un circuito aprendido` → `{ olvidado: 'Circuito nuevo · 3,2 km' }`; con uno de la lista → `{ olvidado: null }`.
  - `mando`: con dos procesos manda el último en arrancar; si ese proceso ya no existe, lo recupera el otro.
  - `memoria USB`: solo `/media/usb\d*` montada con escritura.
  - `CSV`: cabecera `hora,latitud,longitud,velocidad_kmh,vuelta`, hora ISO con ms, archivo `m-race-chrono-<circuito>-<sesion>.csv`; si el recorrido ya se borró por espacio, se
    copian las demás vueltas; si la memoria se quita, `{ error }` y nada a medias.
- [ ] **Paso 2:** ejecutar y ver que fallan.
- [ ] **Paso 3:** escribirlos. Escritura en `.tmp`, `fsync` y cambio de nombre. `mando.json` guarda el `pid`; se mira con `process.kill(pid, 0)`. Quien no tiene el mando no
  escribe. Los identificadores se comprueban con `/^[a-z0-9-]+$/` antes de formar una ruta. Patrón de la copia: `usbStick()` de `apps/live_data/logger.js` del kit original.
- [ ] **Paso 4:** ejecutar, todas `ok`. Commit: `feat: M Race Chrono, guarda sesiones y copia a USB`.

---

### Task 9: `formatos.js` y `gps.js`

**Archivos:** crear los dos, a partir de los de la Sonda; probar en `pruebas/test_crono_gps.js`.

**Produce:** los lectores de `formatos.js` devuelven `{ lat, lon, clave, kmh, utc, hdop }` en grados, o `{ clave: null }`.
`class Gps({ signals, reloj, log, alFix, alPerder })`: `empieza()`, `recibe(iface, miembro, valor)`, `tic()` cada segundo, `enVuelta` (bool; lo pone `main.js` con `director.enVuelta`),
`estado()` → `{ senal: 'bien' | 'flojo' | 'sin', kmh: number | null, enMarcha: bool, fuente: id | null }`.

- [ ] **Paso 1: pruebas que fallan**
  - `grados`: NMEA `4807.03800,N,01131.00000,E` → 48,1173 y 11,516667; con `S` y `W`, negativos; red del coche `(bruto − 2147483648) / 3600000`; `cualquiera` descarta enteros y
    lo que no cabe en ±90 y ±180.
  - `prefiere NMEA con hora aunque otra de mas posiciones por segundo`; `sin NMEA, la que mas nuevas da en 10 s`.
  - `en vuelta no cambia de fuente aunque aparezca otra mejor`.
  - `si la fuente calla mas de 10 s en vuelta y hay otra`: `alPerder()` una vez y sigue con la otra; si no hay otra, espera y no llama.
  - `misma posicion repetida`: en marcha no pasa; por debajo de 5 km/h, sí.
  - `medianoche UTC`: 23:59:59 → 00:00:00 da `t` + 1000.
  - `la hora del GPS salta 18 s`: `alPerder()` una vez, `t` sigue avanzando y ningún hueco falso posterior.
  - `t nunca repite ni retrocede`; `t` y `llego` van en la misma escala: difieren menos de 2 s siempre.
  - `odo suma la velocidad del coche` (100 km/h durante 36 s → 1.000 m ± 1 %); `65535 no es velocidad`; sin velocidad del coche se usa la del GPS.
  - `senal`: `bien` con al menos 0,9 posiciones/s, la última hace 2 s o menos y HDOP desconocido o hasta 2,5; `flojo` hasta 5 s; después, `sin`.
  - `enMarcha`: más de 3 km/h.
- [ ] **Paso 2:** ejecutar y ver que fallan.
- [ ] **Paso 3:** escribirlos. Las fuentes y los servicios son los de `sonda.js:23-40`, sin `pregunta()`. La hora UTC se ancla a `reloj()` con el primer mensaje; si luego
  se separa más de 2 s, se vuelve a anclar y cuenta como pérdida.
- [ ] **Paso 4:** ejecutar, todas `ok`. Commit: `feat: M Race Chrono, lee el GPS del coche`.

---

### Task 10: `director.js`

**Archivos:** crear `apps/m_race_chrono/director.js` (si pasa de 400 líneas, la sesión va a `sesion.js`); probar en `pruebas/test_crono_tandas.js`; crear `pruebas/repite.js`.

**Usa:** todo lo anterior.
**Produce:** `class Director({ almacen, circuitos, log, fecha, ajustes })` con `fecha()` → `Date` y `ajustes: { contraRecord(), prueba(), quitaPrueba() }`:
`fix(f)`, `perdida()`, `pantalla(abierta)`, `apagado()`, `enVuelta` (bool) y `estado(ahora, gps)` →

```
{ fase: 'lejos' | 'aprendiendo' | 'esperando' | 'rodando' | 'cerrada', circuito, trazado, senal, prueba, demo: false,
  vuelta: n, ms, dif, contra: 'hoy' | 'record' | null, sectores: [{ ms, dif } × 3], cerrada: { ms, dif, motivo, aprox } | null,
  ultima: { ms, motivo, aprox } | null, mejorHoy: ms | null, record: ms | null }
```

`repite.js <csv>`: pasa un CSV copiado del coche por un `Director` en memoria y escribe las vueltas; con `--demo`, escribe un `demo.json`.

- [ ] **Paso 1: pruebas que fallan**
  - `tanda normal`: sin tocar nada; fases `esperando → rodando → cerrada → rodando`; `cerrada` dura 8.000 ms; `mejorHoy` es la mejor de las buenas.
  - `900 tandas`: 15 circuitos × 60, 5 a 8 vueltas, la mitad con la meta aprendida → ninguna vuelta perdida ni de más, fuera de los 3 s de los extremos.
  - `600 tandas con dos paradas y seis cortes` → ninguna vuelta buena con más de 0,5 s de error ni que pase por boxes, y al menos el 80 % de las normales son buenas.
  - `una vuelta suelta no es record`: atajo repetido por nadie → al cerrar sesión, `porConfirmar` sigue en `true`, sin trazado guardado y récord sin cambiar.
  - `hoy junta sesiones`: apagar, arrancar otro `Director` el mismo día → `mejorHoy` se mantiene; al día siguiente `contra === 'record'` hasta la primera buena.
  - `lluvia`: con récord de 1:50 y hoy 2:10, `contra === 'hoy'`; con `contraRecord()`, `'record'`.
  - `primera vuelta de todas`: `dif === null` y sectores vacíos; en la segunda ya hay.
  - `la sesion acaba` a más de 3 km, a las 2 h sin cruzar y con `apagado()`.
  - `otro proceso`: a mitad de sesión, otro `Director` con el mismo almacén sigue la misma sesión y la numeración; el primero deja de escribir.
  - `Almeria y Andalucia`: rodar en una nunca abre sesión en la otra; pasar a la otra cierra una y abre la siguiente con su primera vuelta.
  - `meta aprendida y meta de la lista en la misma pista`: manda la de la lista y no hay cambios de ida y vuelta.
  - `circuito nuevo`: con la pantalla cerrada no aprende ni guarda; abierta, crea `Circuito nuevo · 3,2 km`, con las vueltas ya dadas. Al volver otro día lo reconoce con la pantalla cerrada.
  - `Jarama al reves con la pantalla abierta`: aprende `Jarama · otra meta`; con la pantalla cerrada, nada.
  - `calle`: 60 km por carretera, con y sin pantalla abierta → carpeta de datos vacía; lejos de todo mira una posición cada 30 s.
  - `modo prueba`: sesión con `prueba: true`, sin récord; el circuito aprendido no aparece con el modo quitado; `apagado()` llama a `quitaPrueba()`.
  - `almacen sin escritura`: la tanda se cronometra igual.
- [ ] **Paso 2:** ejecutar y ver que fallan.
- [ ] **Paso 3:** escribir el director. Un `Cronometro` por circuito cercano, todos a la vez. La referencia se elige al empezar cada vuelta, en el trazado de la última
  buena; si no hay, en el del último récord. `ms` en marcha es `ahora − llego + t − desde`. Cada vuelta se guarda al cerrarse. La memoria de `Aprende` se vacía en cada
  cruce de una meta conocida, al cerrar la pantalla y al apagar.
- [ ] **Paso 4:** ejecutar, todas `ok`, en menos de 60 s. Commit: `feat: M Race Chrono, sesiones sin tocar nada`.

---

### Task 11: página del cronómetro

**Archivos:** crear `crono.js`, `pista.js`, `medidas.js`, `letras.js`, `letras/`; modificar `tools/hornea_letras.py:24-27`; probar en `pruebas/test_crono_pantalla.js`.

**Usa:** `director.estado()`, `tiempos.js`.
**Produce:** `pinta(cv, tema, estado, { parado })`; `cabecera(cv, t, x, y, w, h, margen, pestanas, sel, avisos)`, con `cabecera.senal` en lugar de `cabecera.mapa`.

- [ ] **Paso 1:** hornear las letras. Bajar de `google/fonts`, carpeta `ofl/barlowcondensed`, `BarlowCondensed-SemiBold.ttf` (109 KB), `BarlowCondensed-BoldItalic.ttf` (112 KB) y `OFL.txt`
  al scratchpad. En `LETRAS`: `'m_race_chrono'`, con `texto` = `TEXTO + '≈−'` a 64 px y `grande` = `'0123456789:,.+−≈—'` a 220 px. Las letras de Panel M2 no deben cambiar: `git diff --stat apps/panel_m2` vacío.
- [ ] **Paso 2: pruebas que fallan** con el lienzo y `repasa()` de `test_sonda_gps.js`, en la pantalla de iDrive 8 y en la de BMW:
  - `cabe en todas las fases`: cada fase × tiempos cortos y largos (`0:59,9`, `12:34,5`) × nombre más largo de la lista × `parado`; nada se sale ni se pisa.
  - `dice lo que toca`: `Cruza la meta para empezar`, `Récord 1:51,8`, `GPS bien`, `GPS flojo`, `Sin GPS`, `vuelta 5`, `contra tu mejor de hoy`, `contra tu récord`, `Última`, `Mejor de hoy`,
    `Sin circuito cerca` y, aprendiendo, `Da una vuelta y lo aprendo`; `PRUEBA` y `DEMO` en la cabecera.
  - `colores`: diferencia negativa verde, positiva roja, `0,0` y `—` neutras.
  - `lo grande es grande`: el tiempo mide al menos 170 px y la diferencia al menos 130; en `cerrada`, el tiempo grande es el de la vuelta cerrada.
  - `con la franja de «Parar todas»`: nada importante por encima de y = 112.
  - `no hay nada que tocar`: `cv.targets.length === 0`.
- [ ] **Paso 3:** ejecutar y ver que fallan. Escribir la página. Ejecutar, todas `ok`.
- [ ] **Paso 4:** Commit: `feat: M Race Chrono, página del cronómetro`.

---

### Task 12: página de vueltas

**Archivos:** crear `vueltas.js`; probar en `pruebas/test_crono_pantalla.js`.

**Usa:** `Almacen`, `usb.copia`, `gps.estado().enMarcha`.
**Produce:** `class Vueltas({ almacen, circuitos, enMarcha, enCurso, reloj, log })`: `pinta(cv, tema)`, `rueda(dy)` → bool, `abre(id)`, `atras()`. `enCurso()` → `id` de la sesión abierta o `null`.

- [ ] **Paso 1: pruebas que fallan**
  - `lista de sesiones`: circuito, trazado, día, vueltas y mejor; vacía: `Todavía no hay sesiones`.
  - `dentro de una sesion`: número, tiempo, tres sectores y `kmhMax`; las que no cuentan, atenuadas con `Boxes`, `Sin señal` o `Incompleta`; `Por confirmar` solo en la sesión en curso.
  - `Copiar a USB`: copia la sesión abierta; `Sin memoria USB`, `Copiada` y el error, a la vista.
  - `Borrar sesion pide confirmacion`: primer toque → `Pulsa otra vez para borrar`; se olvida a los 5 s y al cambiar de sesión; el segundo borra; si se olvida un circuito, lo dice.
  - `en marcha los dos botones estan apagados`: sin zona de toque, también si se arranca entre el primer toque y el segundo.
  - `la sesion en curso no se puede borrar`.
  - `40 vueltas se pueden recorrer` y nada se sale.
- [ ] **Paso 2:** ejecutar y ver que fallan. Escribir la página. Ejecutar, todas `ok`.
- [ ] **Paso 3:** Commit: `feat: M Race Chrono, sesiones y vueltas`.

---

### Task 13: la app completa y el emulador

**Archivos:** crear `main.js`, `app.json`, `demo.js`, `demo.json`, `icon.png`, `capturas/m-race-chrono.png`; modificar `README.md`, `textos/es.json` si falta alguna frase del kit; probar en `pruebas/test_crono_pantalla.js`.

**Produce:** `background(bg)` → `{ director, gps, almacen }`; `start(ctx)` usa `ctx.background || await background(ctx)`. `class Demo(reloj)`: `paso()`, `director`, `gps`, con `Almacen({ dir: null })`.

- [ ] **Paso 1: pruebas que fallan**
  - `app.json`: `id` `m_race_chrono`, `title` `M Race Chrono`, `version` `0.1.0`, `autostart`, `mguHmi` `["ID8"]`, `requires` `idrive7-renderd 2.1.15`, `loggingId` `OAMR`; todas las señales que
    escucha `gps.js` más `VehicleCondition` están declaradas; pantalla `MAIN` con `BTN_SETTINGS`.
  - `ajustes`: `theme` (como Panel M2), `contra` `hoy`/`record` (`Comparar con`: `Mi mejor de hoy`, `Mi récord`), `prueba` y `demo` `off`/`on`.
  - `la demostracion`: al abrirla ya lleva 4 vueltas de Jarama, una de ellas `Boxes`; 60 s después, la carpeta de datos real sigue igual; al quitarla vuelve lo real.
  - `coche apagado`: `watchCondition` con 5 o menos → `director.apagado()`; al arrancar, `prueba` vuelve a `off`.
  - `sin senales del coche` (`signals` que falla) la app arranca y dice `Sin GPS`.
- [ ] **Paso 2:** ejecutar y ver que fallan. Escribir `main.js` y `demo.js`: `gps.tic()` y `gps.enVuelta = director.enVuelta` cada segundo, `ctx.loop('MAIN', 10, …)`, `director.pantalla(ui.isVisible('MAIN'))`, pestañas `Crono` y
  `Vueltas` con `ctx.onTab`, y `ctx.onScroll` en la segunda. Ejecutar, todas `ok`.
- [ ] **Paso 3:** compilar sin el SDK y abrir en el emulador a 2880 × 960 (receta en la memoria `emulador-idrive8-en-este-pc`). Mirar cada fase, las dos páginas y los Ajustes; con la demostración,
  con señales inventadas por el camino real y con un recorrido pasado por `repite.js --demo`. Guardar la captura.
- [ ] **Paso 4:** README: apartado propio (qué hace, qué no se ha probado en el coche, precisión supuesta), fila de `pruebas/` y licencias de los datos. Decir que RaceChrono es otra app, sin relación.
- [ ] **Paso 5:** Commit: `feat: M Race Chrono 0.1.0`.

---

### Task 14: comprobación final

- [ ] **Paso 1:** todas las pruebas, también `test_panel_m2.js` y `test_sonda_gps.js`. Esperado: `N de N correctas` en todas.
- [ ] **Paso 2:** `node --experimental-test-coverage --test-coverage-include="apps/m_race_chrono/**" --test pruebas/test_crono_*.js`. Esperado: 80 % o más de líneas en cada archivo.
- [ ] **Paso 3:** `node --expose-internals pruebas/node8.js apps/m_race_chrono/*.js`. Esperado: todo `ok`.
- [ ] **Paso 4:** `git diff --stat main` no toca `kit/`, `apps/panel_m2/` ni `apps/sonda_gps/`; buscar en lo nuevo `console.log`, claves, correos y rutas del PC. Esperado: nada fuera de `pruebas/` y `tools/`.
- [ ] **Paso 5:** revisión de código de toda la rama, arreglos y repaso del diseño sección a sección. Lo que no se haya podido comprobar se dice.

**Fuera de este plan, en manos del usuario:** el resultado de la Sonda, la prueba en la calle, la prueba en circuito y subirlo a GitHub.

---

## Lo que se decidió al programarla

Cada una dice qué se decidió, por qué y qué pasa si está mal.

**Antes de empezar**

- Los títulos de las tareas pasan a «### Task N» — el guion que las extrae solo entiende esa palabra — nada si está mal.

**Tarea 1**

- Navarra 4300 m en vez de 3960 — el trazado de 3960 estaba montado con caminos de servicio; la pista es una vía cerrada de 4302 m en OSM — si OSM está mal dibujado, solo afecta a pruebas; se mira en la tarea 7.
- Barcelona 4660/4675/3000 en vez de 4660/4730 — la de 4730 incluía la vuelta de penalización de MotoGP — nada para el usuario.
- Vías de servicio, grava y hormigón fuera del extractor; el sentido lo fija la tabla cuando el mapa no lo dice (Calafat por comprobar en la 7).

**Tarea 3**

- Si el GPS pone el carril de boxes a más de 15 m de la meta, entrada y salida quedan en una sola vuelta 'boxes' (70 de 320 tandas simuladas) — ninguna de las dos cuenta, da igual — si alguien quiere ver dos filas, verá una.
- Un segundo cruce con menos de 200 m recorridos se ignora (no estaba en el plan) — parado en boxes junto a la meta el GPS la cruzaba dos veces y salía una vuelta de más en 2 de 320 tandas — un circuito de menos de 200 m no se podría cronometrar.

**Tarea 4**

- Para ser el mismo trazado el largo también tiene que cuadrar (15 %) — cruzar boxes sin parar por un carril alejado juntaba dos vueltas en una «buena» del doble de tiempo — dos trazados con más de 15 % de diferencia de cuentakilómetros nunca se confunden.
- Las pruebas aceptan 5,3 o 5,4 km (y 4,4 o 4,5) — el nombre sale del cuentakilómetros, que se equivoca un poco — el nombre puede diferir 0,1 km del oficial.

**Tarea 6**

- Las pruebas de reglas van en dos archivos, test_crono_reglas.js y test_crono_vueltas.js (nuevo) — uno solo pasaba de 400 líneas — nada.
- Kotarr se prueba con las condiciones de prueba — es tan revirado que el simulador no pasa de 100 km/h — un circuito nuevo donde nunca se pase de 100 km/h no se aprende fuera del modo prueba (lo dice el diseño); Kotarr está en la lista.

**Tarea 7**

- El sentido de la marcha se confirma con la parrilla pintada en la foto (14 circuitos) o con el carril de boxes (Ascari, Andalucía) y con OpenStreetMap, no con un plano público — la foto es mejor prueba — si alguno se rueda al revés, la app no cuenta vueltas en su meta y aprende otra con la pantalla abierta.
- Jarama tiene tres líneas en la recta (3208, 3319 y 3623 m); se usa la de la torre de control — el tiempo de vuelta es el mismo con cualquiera, solo cambia unas décimas entre vueltas distintas.
- Navarra vuelve a 3930 m (sustituye al ruling de la tarea 1: 4300 daba un rodeo por la grava); el extractor une puntas a menos de 30 m solo ahí — solo afecta a pruebas.
- Ninguna excepción en la prueba «cada meta está en la pista»: las 16 están a menos de 6 m del trazado.

**Tarea 8**

- Un archivo más de los previstos, archivos.js (escritura en .tmp, fsync, cambio de nombre, apartar dañados), para que almacen.js solo trate de sesiones y trazados — si sobra, es un require de más.
- Los puntos se guardan como listas de números redondeadas (ms, 7 decimales de grado, 0,01 m/s, 0,1 m) y no como objetos — ocupan la tercera parte — el error que añade es de centímetros.

**Tarea 9**

- Si no hay velocidad del coche ni del GPS, se calcula con las posiciones — el plan no lo decía y sin velocidad no se contaría ninguna vuelta — es menos exacta, pero solo sale si falla lo demás.
- Los metros (odo) se corrigen al momento de la posición (llego − t) — así el retraso del mensaje no los mueve — sin efecto si la fuente no trae hora.
- Para cambiar de fuente fuera de vuelta hacen falta 3 posiciones más en 10 s; con menos se queda — evita ir y venir entre dos parecidas — podría tardar unos segundos en pasar a la mejor.
- Si un mensaje NMEA trae varias posiciones se usa la última — no se sabe si en el M2 pasa; la Sonda lo dirá — si pasara, se mediría a menos ritmo del posible.

**Tarea 10**

- La sesión va en sesion.js aunque director.js no llegaba a 400 líneas — cada archivo tiene un solo trabajo — sin coste.
- Una meta aprendida solo le quita la sesión a otra tras dos vueltas seguidas sin pasar por la de la sesión; una de la lista se la quita al cruzarla — así saltarse la meta por boxes no inventa un circuito — al rodar en otro sentido, el cambio tarda dos vueltas, que se cuentan igualmente.
- Para aprender, la vuelta tiene que ser de un tirón (sin cortes de más de 3 s ni paradas) y el circuito no se guarda hasta cerrar su primera vuelta — evita circuitos falsos — con mal GPS tardará una vuelta más.
- Una sesión que quedó abierta en las últimas dos horas se retoma aunque la app se haya cerrado de golpe; se pierde solo la vuelta en curso.
- «Vuelta cerrada» enseña durante 8 s los tres sectores de esa vuelta — si no, el tercero no se vería nunca.
- Los mejores tiempos se calculan siempre de las sesiones guardadas, no de un dato aparte — no se pueden contradecir.

**Tarea 11**

- Al cerrar una vuelta, «contra …» dice con qué se comparó esa vuelta, no con qué se compara la siguiente (sesion.js y director.js, con prueba) — sin esto diría «contra tu mejor de hoy» tras compararse con el récord.
- «vuelta 5 terminada» en el título durante los 8 s — distingue de un vistazo el tiempo parado del que corre.

**Tarea 12**

- Vueltas recibe también memoria() (dónde está la memoria USB), y pinta() recibe { senal, prueba, demo, parado } — la cabecera los necesita — sin coste.
- Se compara la mejor vuelta con las del mismo trazado; en la lista manda el trazado más rodado de la sesión — si no, la variante corta saldría siempre como mejor.
- Donde no se puede tocar (la pantalla de BMW sin el dibujante) solo se ve la lista, sin abrir sesiones — la app pide el dibujante 2.1.15, así que es solo un respaldo.

**Tarea 13**

- Las pruebas de la app entera van en pruebas/test_crono_app.js, no en test_crono_pantalla.js — esa pasaría de 400 líneas — sin coste.
- Circuitos.json, demo.json y DATOS.txt van en datos/ y se leen con kit/pack.js — el compilador del kit no mete en el paquete los archivos sueltos que no sean .js: la app no habría arrancado en el coche (visto al compilarla; hay prueba) — sin coste.
- El máximo guardado baja de 40 MB (diseño aprobado) a 14 MB — el kit da 20 MB a cada app y el instalador del coche los reserva de un fondo común a todas: pedir más puede impedir instalar esta u otras — quedan más de mil vueltas con recorrido; al llenarse se borran antes los recorridos viejos, nunca tiempos ni récords. Diseño corregido.
- No se espera a las señales del coche para abrir la app, y si una falla las demás siguen (gps.js) — un servicio que no conteste dejaría la pantalla en negro — sin coste.
- La demostración sale de tools/hace_demo.js y da vueltas sin fin; se para sola si nadie la mira 5 s — sin coste.
- Con la demostración puesta no se aprenden circuitos, pero el cronómetro de verdad sigue contando por detrás — olvidarla puesta en circuito no pierde vueltas — un circuito nuevo no se aprendería hasta quitarla.

**Tras la revisión final**

- Un salto de la hora de 1 s o menos en una curva por debajo de unos 35 km/h no se nota — son menos de 8 m, igual que un mensaje tarde frenando — si pasara, esa vuelta contaría con hasta 1 s de error.
- Un circuito aprendido se vigila hasta 1 km más allá de su punto más lejano, y no 3 km — el diseño decía 3 km para todos, pero también promete aprender circuitos de hasta 25 km — la sesión tarda algo más en cerrarse al irse de uno grande.
- Un circuito aprendido solo se conserva si la sesión acaba con dos vueltas iguales — el diseño llama fracaso a crear circuitos por la calle — quien dé una sola vuelta cronometrada en un circuito desconocido la pierde.
- La demostración se quita sola al apagar y al arrancar (cambia lo decidido en la tarea 13) — olvidada, en pista se verían tiempos inventados y no se aprenderían circuitos — hay que volver a ponerla cada vez.
- NMEA solo gana por traer hora si da 5 posiciones en 10 s — más lenta, todas las vueltas saldrían «Sin señal» — entre una y otra se pierde algo de precisión.
- Un atasco de mensajes solo quita la vuelta si pilla la meta — en otro sitio no cambia el tiempo — con una fuente sin hora y mensajes que bailan 0,3 s se descarta un 5 % de vueltas (24 de 474 simuladas); con 80 ms, ninguna; con hora y hasta 0,8 s de retraso, 3 de 474.
- Formatos y ritmo reales del GPS, dos procesos en el coche, y CPU, memoria y disco de la pantalla: no se pueden comprobar aquí — lo dirán la Sonda y la primera prueba — si van mal habrá que ajustar.
- La posición de las 16 metas sobre la foto la comprobé yo al hacer la lista; el revisor no la ha repetido — si una estuviera mal, los tiempos valdrían entre sí pero no contra el oficial.
- No se ha ejecutado con Node 8 de verdad, solo se ha comprobado la sintaxis — si faltara alguna función, la app no abriría en el coche; se vería al instalarla.
- Cruzar la meta a menos de 80 km/h sigue siendo «Boxes» — regla aprobada — en un circuito muy lento quitaría vueltas normales.
- Al abrirse otro proceso se pierde la vuelta en curso — ya decidido en la tarea 10 — se abre en el paddock, no en pista.
- Un atajo que solo se aparta más de 20 m en una posición cuenta como el mismo trazado — regla aprobada, para aguantar un salto suelto del GPS — un recorte de menos de 2 s podría contar.
- La velocidad del cruce es la de cuando llega el mensaje — la diferencia es de centésimas — sin medir en el coche.

**Detalles menores sin tocar**

- Parado con contacto sigue apuntando posiciones.
- EnMarcha es false si nadie da la velocidad.
- Sesión con fecha mala si el reloj del coche está mal al empezar.
- Borrar sin el mando dice «Prueba otra vez».
- Los .roto no cuentan para el límite.
- El simulador salta de lado en su meta a 10 Hz y ninguna prueba usa otro ritmo.
- Trazados.cierra() solo se usa en pruebas.
