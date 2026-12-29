# Esfera M2, etapa 1: plan de trabajo

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** versión 0.1.0 de Esfera M2: M clásico con revoluciones y marcha en el centro del cuadro, y una carta de ajuste para medir en el coche.

**Arquitectura:** el coche manda mensajes → `datos.js` guarda el último y sabe cuándo ya no vale → `reglas.js` dice qué se enseña → `cuadro.js`
manda a *Cluster renderer* solo lo que cambia. La cara se envía una vez; la aguja la gira el dibujante. Todo en `background`; la página central solo lee.

**Tecnología:** JavaScript para Node 8, el `kit/` del repositorio, `cluster_render_client.js` 0.11.6 (MPL-2.0). Sin dependencias.

**Diseño:** [2026-12-29-esfera-m2-design.md](../specs/2026-12-29-esfera-m2-design.md). Se leen los dos.

## Restricciones globales

- App nueva en `apps/esfera_m2/`: versión `0.1.0`, `mguHmi: ["ID8"]`, `autostart: true`. Requiere `cluster-render` 0.9.13 y `esfera-m2-cuadro` 0.1.0.
- No se tocan `kit/` ni las otras apps. De Schnimo no se copia nada. `cluster_render_text.js` es GPL-3.0: tampoco se copia; las letras las prepara `tipos.js`.
- Node 8: sintaxis ES2017, comprobada con `pruebas/node8.js`. Archivos de menos de 400 líneas y funciones de menos de 50. Todo en español.
- Solo lee del coche. Nada reinicia `cluster-render` (`restart: []`).
- **Sin commits ni subidas hasta que el usuario lo pida.** Otra sesión trabaja en esta carpeta y en `main`: no se cambia de rama ni se tocan archivos ajenos.

## Qué vigilar

1. **Dos copias de la app a la vez** (la que arranca con el coche y la de la pantalla): saldrían dos agujas. Dibuja solo la última en arrancar (tarea 4).
2. **El dibujante se cae y vuelve** en marcha: la esfera se rehace sola, sin la carta y sin datos viejos (tarea 4).
3. **Al volver a verse tras un aviso** no puede asomar la aguja donde estaba antes (tarea 4).
4. **Se activa la carta y se arranca**: se quita sola, y no vuelve al parar (tareas 2 y 5).
5. **El coche no manda la velocidad**: no se sabe si está parado, así que la carta no sale y la página lo dice (tareas 2 y 5).

## Decisiones que añade este plan

- **Números:** la aguja barre de −135° (0) a +135° (8000). Se manda un movimiento cada 50 ms como mucho, de 80 ms: retraso calculado, menos de 0,17 s.
- **Marcha:** cuatro fuentes en orden (caja, selector, cuadro, datos del cuadro); vale la primera que diga algo claro. «N o P» sin distinguir es «—».
- **La letra de la marcha** es Barlow SemiBold, la que trae el kit para Redline. El kit la quita de las demás apps, por eso va copiada en `letras/`.
- **Sin demostración** en esta etapa. Las capturas del PC se hacen con un cuadro de mentira que entiende los mismos mensajes que el de verdad.
- **Identificadores:** contenidos 43204870 y 43204871, escenas 0x4d4755004d32 y 0x4d4755004d33. Ninguno sale en los proyectos que he mirado.

## Archivos

| En `apps/esfera_m2/` | Se encarga de |
|---|---|
| `datos.js` | qué señales se escuchan, el último valor de cada una y si todavía vale |
| `reglas.js` | de los datos a lo que se ve: ángulo, marcha y si la carta puede salir |
| `medidas.js` | sitios y tamaños en el lienzo del cuadro |
| `cara.js` | dibuja la esfera, la aguja y la carta |
| `letras.js`, `tipos.js`, `letras/` | la tipografía, y la marcha en el formato del dibujante |
| `cuadro.js` | capas en el cuadro: qué se manda y cuándo |
| `turno.js` | qué copia de la app dibuja |
| `pantalla.js`, `main.js`, `app.json`, `icon.png` | la página central y el arranque |
| `cluster_render_client.js` | copia del cliente, con su cabecera |

Fuera de la app: `tools/esfera-m2-cuadro/{component.json,cluster-render.d/esferam2.conf}`, `mgu-repo.json`, `README.md`,
`pruebas/{cuadro_falso.js,test_esfera_reglas.js,test_esfera_cuadro.js,test_esfera_app.js,captura_esfera.js}`.

---

### Tarea 1: los datos del coche

**Archivos:** crear `datos.js`; prueba `pruebas/test_esfera_reglas.js`.

**Da:** `ESCUCHA: [{ iface, campos }]`; `class Datos({ reloj })` con `recibe(campo, valor)`, `servicio(iface, hay)`, `condicion(n)` y
`lee() → { rpm, marcha, kmh, encendido }` (`null` = no se sabe).

- [ ] Pruebas, que fallan primero:
  - rpm: crudo 12000 → 3000; 640 (160 rpm) → 0; 65535 → `null`; con 3000, a los 1000 ms sigue y a los 1001 es `null`; con 0 sigue siendo 0 a la hora; si el servicio se va, `null`.
  - marcha: caja `{G3, D}` → `'3'`; `{N_OR_P, P}` → `'P'`; `{N_OR_P}` sin posición → `null`; `R` → `'R'`; selector `_4` → `'4'`, `INITIALISIERUNG` → lo olvida; datos del cuadro 3 → `'N'`, 100 → `'1'`; se va el servicio de la caja y queda el selector → manda el selector.
  - kmh: crudo 640 → 10; 65535 → `null`; a los 6001 ms sin mensajes → `null`.
  - encendido: sin noticia → `true`; 5 → `false`, con rpm y marcha a `null`; 10 → `true`.
- [ ] `datos.js`. Las conversiones de marcha salen de `kit/car.js` (`gearOf`, `selectionOf`, `displayGearOf`, `dataGearOf`), que no guardan nada.
- [ ] `node pruebas/test_esfera_reglas.js` → todas correctas.

### Tarea 2: lo que se ve

**Archivos:** crear `reglas.js`, `medidas.js`; ampliar `pruebas/test_esfera_reglas.js`.

**Da:** `angulo(rpm)`, `cartaPuede(datos) → bool`, `escena(datos, carta) → { angulo|null, marcha, carta }`. En `medidas.js`: `LIENZO`, `DIBUJO`, `CENTRO`, `RADIO`.

- [ ] Pruebas: `angulo(0) = -135`, `angulo(4000) = 0`, `angulo(8000) = angulo(9000) = 135`; sin rpm, ángulo `null`; sin marcha, `'—'`; apagado, marcha `''`; carta con 0 y 3 km/h sí, con 4, sin velocidad o apagado no; `DIBUJO` cabe en las dos zonas seguras del diseño, contando desde arriba y desde abajo.
- [ ] Escribir los dos módulos y pasar las pruebas.

### Tarea 3: el dibujo

**Archivos:** crear `cara.js`, `letras.js`, `tipos.js`, `letras/`; ampliar `pruebas/test_esfera_reglas.js`.

**Da:** `cara() → Canvas 612×480`, `aguja() → { cv, px, py }`, `carta() → Canvas 1120×448`, `pintaCara(cv, cx, cy, k)`, `pintaAguja(cv, cx, cy, k, grados)`; `tipoMarcha() → { w, h, pixels, line, glyphs }`, lo que pide `ClusterRender.font()`.

- [ ] Pruebas: la cara es transparente en las esquinas y opaca en la esfera; hay rojo entre 7200 y 8000 y no antes; la aguja no pisa el círculo de la marcha (radio 104) ni sale de la esfera; `tipoMarcha()` trae `PRN0123456789—` dentro de su hoja, con una altura igual para todas; la carta es opaca entera.
- [ ] Escribirlo. `letras/marcha.json`: solo el tamaño 300 de `kit/runtime/fonts/gear_barlow.json`; `texto.json` y `OFL.txt`, de M Race Chrono.
- [ ] Mirar la cara a tamaño real antes de seguir.

### Tarea 4: el cuadro

**Archivos:** crear `cuadro.js`, `turno.js`, copiar `cluster_render_client.js`; crear `tools/esfera-m2-cuadro/`; añadir `components` a `mgu-repo.json`; pruebas `cuadro_falso.js`, `test_esfera_cuadro.js`.

**Da:** `class Cuadro({ cliente, reloj, log })` con `empieza()`, `para()`, `pon(escena)`, `visible`, `estado() → 'sinPrograma'|'sinEntrada'|'sinElegir'|'visible'`; `class Turno({ dir, pid, vive, log })` con `toma()` y `mio()`.

`cuadro_falso.js`: `sirve({ destinos, textos }) → { ruta, capas, mensajes, enseña(destino), esconde(destino), corta(), pinta(destino) → Canvas 2240×896 }`, por el mismo tipo de conexión que el de verdad.

- [ ] Pruebas con el cliente de verdad contra el cuadro de mentira:
  - al conectar crea en cada entrada la cara (con `remember` 1), la aguja escondida y la marcha; la cara, una sola vez;
  - escondida, `pon()` no manda nada; a la vista, 100 posiciones distintas mandan menos de 40 KB y ninguna imagen;
  - la misma escena dos veces no manda nada; dos cambios en menos de 50 ms mandan uno;
  - sin rpm la aguja se esconde; al esconderse la esfera, la aguja y la marcha se borran, y al volver salen ya con los datos nuevos;
  - la carta crea su capa encima y al quitarla desaparece; tras un corte, se rehacen la cara, la aguja y la marcha, y la carta no;
  - sin servicio, `sinPrograma`; con servicio que no sabe escribir textos, `sinPrograma`; sin las entradas, `sinEntrada`;
  - turno: manda el último en tomarlo; si ese proceso muere, lo recupera el otro.
- [ ] Prueba del archivo del menú con las reglas de `settings.cpp`: solo `+=` en las dos listas, solo claves de sus destinos, categoría 43100301, contenido entre 43202001 y 43205000 y fuera de 43202020-43202120, escena 0x4d4755……, sin repetir ninguno de los de fábrica; `focus` 0. La primera entrada lleva `background_id` 43400005 y la segunda, no.
- [ ] Escribirlo y pasar las pruebas.

### Tarea 5: la app

**Archivos:** crear `main.js`, `pantalla.js`, `app.json`, `icon.png`; prueba `test_esfera_app.js`.

- [ ] Pruebas, con el kit de mentira como en `test_crono_app.js`: los mensajes del coche llegan al cuadro; la carta puesta de otro día se quita al arrancar; se quita al pasar de 3 km/h y no vuelve al parar; sin velocidad no sale y la página lo dice; con el coche apagado se mira una vez por segundo y no 20; cada estado sale en la página con el texto exacto del diseño; `app.json` declara lo que se escucha y nada que escriba.
- [ ] Escribirlo y pasar las pruebas.

### Tarea 6: comprobarlo todo

- [ ] `node --expose-internals pruebas/node8.js` sobre todos los archivos, y las pruebas con Node 8.17.
- [ ] `python tools/compila.py esfera_m2 --preview-only` acaba bien y el paquete lleva las letras y el cliente.
- [ ] `pruebas/captura_esfera.js` hace `capturas/esfera-m2-normal.png`, `-m.png` y `-carta.png` a partir de los mensajes que recibe el cuadro de mentira, con las zonas de BMW marcadas.
- [ ] Las pruebas de las otras apps siguen pasando. README con lo que hace, cómo se instala y que está sin probar en un coche.
- [ ] Revisión de código independiente y corrección de lo que encuentre.
