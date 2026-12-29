# Dragy Pro en M Race Chrono: diseño

**Estado:** aprobado el 29-12-2026. Etapa 2 en marcha: la Sonda mira el USB. No hay nada más programado para el coche.

## 1. Qué es y para qué

Que M Race Chrono se conecte sola a tu Dragy Pro, sin móvil, para dos cosas: ver sus tiempos junto a los del coche y, si resulta
mejor, medir con él.

**Lo que decidiste tú**
- Poder conectarte al Dragy desde la app, si es posible.
- Probarlo antes en el PC, sin comprar nada.
- De la primera versión se mantiene: sin móvil y sin pulsar botones en pista.

**Sería un fracaso aunque funcionara**
- Que M Race Chrono mida peor, o deje de medir, porque el Dragy falle o no esté.
- Que se conecte al Dragy de otro coche en el paddock.
- Que cambie los ajustes del Dragy o borre sus grabaciones.
- Que compres un adaptador que el coche no deja usar.

## 2. Lo que ya sabemos

**Tu Dragy, medido en el PC durante dos minutos, quieto**

| Qué | Resultado |
|---|---|
| Conexión | Responde al saludo y transmite |
| Ritmo | 10 posiciones por segundo; esperábamos 25 |
| Pérdidas | 0 de 1201 |
| Retraso | Hasta 61 ms. No afecta a los tiempos: cada posición trae su hora |
| Precisión que dice tener | 6,0 m, con 15 satélites |
| Quieto, se mueve en un segundo | 0,27 m |

El GPS de tu coche se movía 0,09-0,17 m por segundo, pero no se pueden comparar: el del coche se midió en marcha y al aire libre.

**Los 25 por segundo son el máximo del Dragy Pro.** Subirlo exige escribir en sus ajustes. No hace falta, como se ve abajo.

**Qué aporta ir más rápido.** 240 vueltas simuladas, con el mismo error de GPS en todos los casos:

| Posiciones por segundo | Error típico | 95 % de las vueltas |
|---|---|---|
| 1, como el coche | 0,017 s | 0,050 s |
| 10 | 0,019 s | 0,050 s |
| 25 | 0,016 s | 0,043 s |

El error viene de cuánto se desvía el GPS de una vuelta a otra, no de cuántas veces escribe. **El Dragy solo mejorará los tiempos
si se desvía menos que el GPS del coche, y eso aún no lo sabemos.**

**El cronómetro de ahora no vale para esos ritmos.** Con 10 por segundo dejaría 70 de las 240 vueltas sin medir, y con 25, 146: en
tan poco tiempo se avanza tan poco que el temblor tuerce el rumbo. Tiene arreglo (sección 6).

## 3. Formas de hacerlo

| Forma | A favor | En contra |
|---|---|---|
| **A. Adaptador USB Bluetooth y un servicio propio** (la que propongo) | Sin móvil. Hay un proyecto MIT que ya maneja estos adaptadores en iDrive 7 | Ocupa un puerto USB. Nadie que yo sepa lo ha hecho con Bluetooth LE en un BMW, ni en iDrive 8 |
| B. Una placa ESP32 que haga de puente | El Bluetooth LE lo resuelve la placa | Necesita también un servicio con acceso al USB, y además programar y alimentar la placa |
| C. El móvil como puente | Sin adaptador | Lo que no querías: depender del móvil |
| D. No conectar: comparar los archivos después | Ya está hecho y no cuesta nada | No se ve en el coche |

La A no sustituye a la D: la D va primero, porque dice si la A merece la pena.

## 4. Cómo se usa

**Una vez, con el coche parado**
1. Pones el adaptador en un puerto USB e instalas «Dragy para M Race Chrono» desde la Store.
2. En Ajustes, «Dragy Pro» pasa de «No» a «Comparar».
3. La app enseña los Dragy que ve. Eliges el tuyo y lo recuerda. A los demás no se conecta nunca.

**Cada día:** enciendes el Dragy, y ya está. La app lo busca y se conecta sola.

**Los tres modos**
- **No** (el de fábrica): la app funciona como hasta ahora. El servicio no usa el adaptador.
- **Comparar:** manda el coche. En la lista de vueltas sale además el tiempo del Dragy.
- **Usar como GPS:** manda el Dragy. No aparece hasta que la comparación diga que es mejor (sección 8).

```
 JARAMA                         GPS bien · Dragy bien
 Vuelta      Coche       Dragy     Diferencia
   1        1:55,45     1:55,46      -0,01
   2        1:52,97     no se vio
```
(ejemplo inventado)

En marcha, la pantalla no cambia: solo se añade el estado del Dragy junto al del GPS.

## 5. Las piezas

```
 Dragy Pro ))) adaptador USB ─ servicio «mrc-dragy» ─ M Race Chrono
   Bluetooth LE                  solo pasa los bytes      entiende y mide
```

**El servicio, `mrc-dragy`**
- Un programa en Go, sin dependencias, que la Store instala aparte. Se publica el código y el programa ya compilado.
- Habla con el adaptador por el USB, busca el Dragy elegido, se conecta, le saluda y pasa lo que llega, sin interpretarlo.
- Al Dragy solo le escribe el saludo de cuatro bytes y la petición de avisos (`FD03` y `FD02`). No usa `FD01`, `FD05`, `FD11` ni
  `FC00`: ajustes, programa, pruebas de fábrica y grabaciones.
- No va como administrador: usuario propio, con los grupos `mgu_usb` (acceso al USB) y `tm_oap_app` (hablar con la app). Sin red.
- Solo toca el adaptador cuando la app se lo pide, y lo suelta al apagar el modo.
- Parte de `usb.go` y `hci.go` de mgu-bt-bridge, con su licencia. La parte de Bluetooth LE es nueva.

**La app**
- `dragy.js`: habla con el servicio y convierte sus mensajes en posiciones. Aprovecha lo que ya está probado en `pruebas/dragy`.
- La hora de cada posición es la del GPS del Dragy, pasada al reloj de la app, como se hace con la del coche.
- La app no necesita el servicio: si no está instalado, el ajuste lo dice y todo lo demás sigue igual.

**Adaptador:** primero, los de chip CSR8510, como el TP-Link UB400, que no necesitan ningún archivo del fabricante. TP-Link lo da por
retirado en algunos países y propone el UB500, con chip Realtek, que sí lo necesita. Se decide al comprar, no antes.

## 6. Reglas para medir

1. **Cada vuelta se mide entera con un solo GPS.** Hay dos cronómetros a la vez, uno por GPS, y nunca se mezclan.
2. **El cronómetro ve una posición por segundo, también con el Dragy.** Las de en medio solo sirven para afinar el instante en que
   se cruza la meta. En las 240 vueltas simuladas, a 10 y a 25 por segundo, no se perdió ninguna.
3. **Si el Dragy se corta en una vuelta,** esa vuelta se queda con el tiempo del coche, y se dice. El siguiente intento empieza en la
   próxima meta.
4. **Los récords no se mezclan en silencio:** cada vuelta guarda con qué GPS se midió.
5. **Circuito, boxes y aprendizaje** siguen con el GPS y la velocidad del coche.
6. **Al copiar a USB** sale el archivo de siempre y otro con el recorrido del Dragy.

## 7. Cuando algo falla

| Qué pasa | Qué se ve | Qué hace la app |
|---|---|---|
| Servicio sin instalar | «Falta el servicio del Dragy» en Ajustes | Mide con el coche |
| No hay adaptador, o lo usa otro programa | «Sin adaptador» o «Adaptador ocupado» | Mide con el coche; reintenta |
| Dragy apagado o conectado al móvil | «Dragy: no se ve» | Mide con el coche; reintenta cada 10 s |
| Dragy sin satélites | «Dragy flojo» | Esas vueltas no llevan su tiempo |
| Se corta en marcha | «Dragy: no se ve» | Regla 3 |
| El servicio se cae | «Dragy: no se ve» | El sistema lo arranca otra vez; la app reconecta |

## 8. Por etapas, y cuándo parar

Cada etapa cuesta poco y dice si merece la pena la siguiente.

| Etapa | Qué se hace | Sigue si… |
|---|---|---|
| **1. Comparar archivos** | Cinco vueltas con los dos grabando, y `compara.js` | Quieres verlo en el coche, o la diferencia típica pasa de 0,05 s o alguna de 0,1 s |
| **2. Mirar el USB del coche** | La Sonda dice si existe `mgu_usb` y qué ve en el puerto, con una memoria USB puesta | El grupo existe y el puerto tiene datos |
| **3. Compras el adaptador** | El servicio se prueba en este PC con tu Dragy | Media hora conectado sin cortes |
| **4. En el coche, parado** | Servicio y modo «Comparar» | Conecta solo tres arranques seguidos |
| **5. En pista** | «Comparar» en una sesión de verdad | El Dragy pierde menos de 1 de cada 20 vueltas |
| **6. «Usar como GPS»** | Solo si hay pruebas de que es mejor | Lo confirma un cronometraje oficial |

Los límites de la etapa 1 salen de mi simulación: dos GPS corrientes, cada uno por su lado, se quedan por debajo en unas 95 de cada
100 sesiones de cinco vueltas. Si los tuyos también, no habrá motivo para esperar tiempos mejores del Dragy: conectarlo solo daría la
comodidad de verlos juntos. Comparar dos GPS dice cuánto se llevan, no cuál acierta: por eso la etapa 6 pide un cronometraje oficial.

**Hasta la etapa 3 no compras nada.** Para la 3 hay que instalar en este PC Go, WSL (Linux dentro de Windows) y usbipd, que le
presta el adaptador. Te avisaré antes.

## 9. Cómo se comprueba

- El servicio, con un adaptador y un Dragy simulados: conexión, cortes, mensajes rotos y otro Dragy cerca.
- La app, con el Dragy simulado que ya existe: los tres modos, cada fila de la sección 7 y las reglas de la sección 6.
- Los 16 circuitos simulados a 1, 10 y 25 posiciones por segundo: ninguna vuelta perdida, y nunca peor que con el coche solo.
- Con el modo en «No», las pruebas de hoy tienen que dar exactamente lo mismo.

## 10. Lo que no sé todavía

- Si en iDrive 8 existe el grupo `mgu_usb`: está visto en iDrive 7. Lo aclara la etapa 2.
- Qué puertos de tu M2 llevan datos, y si el adaptador entra sin otro adaptador. Lo aclara la etapa 2.
- Si el Dragy se anuncia siempre con la misma dirección. Si no, se le reconoce por el nombre. Lo aclara la etapa 3.
- Si el adaptador aguanta el calor y las vibraciones. Lo aclara la etapa 5.
- Si el Dragy se desvía menos que el GPS del coche. Lo orienta la etapa 1 y lo decide la 6.

## 11. Fuera de esta versión

Poner el Dragy a 25 por segundo, descargar sus grabaciones desde el coche, usar su acelerómetro, otros GPS externos, y usar el
adaptador para llamadas o música.

## 12. Decisiones mías que puedes cambiar

- Que «No» sea el modo de fábrica.
- Que el Dragy no sustituya al GPS del coche hasta demostrar que es mejor.
- Dejarlo a 10 por segundo y no tocar sus ajustes.
- Empezar por el chip CSR8510.
- Los límites de la tabla de la sección 8.
