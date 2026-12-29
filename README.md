# Apps para iDrive 8

Apps propias para la pantalla de un BMW con iDrive 8, en español. Se instalan con la
[MGU Store](https://github.com/robertnisipeanu/mgu-store): la pantalla del coche las compila a partir de este código.

No tienen relación con BMW. Úsalas bajo tu responsabilidad.

## Panel M2

![Panel M2 en el emulador, con datos de demostración](capturas/panel-m2-listo.png)

Dice de un vistazo si el coche está listo para apretar: LISTO, TODAVÍA NO o DEMASIADO CALIENTE. También muestra el mapa
activo de MHD, el turbo con su máxima y las temperaturas de aceite, refrigerante y caja. Solo lee: no cambia nada en el coche.

![Los Ajustes](capturas/panel-m2-ajustes.png)

Pensada para un M2 G87 (S58) con MHD multimapa. Los límites son los de la app Warm-Up del kit, no cifras oficiales de BMW, y
se cambian en Ajustes. **Por ahora solo está probada en el emulador, no en un coche.**

## M Race Chrono

![M Race Chrono en el emulador, con datos de demostración](capturas/m-race-chrono.png)

Cronómetro de vueltas para circuito con el GPS del coche, sin móvil y sin pulsar nada en pista. Arranca con el coche, reconoce
el circuito, abre la sesión al pasar por meta y guarda cada vuelta. Solo lee: no cambia nada en el coche.

- **Crono:** el tiempo en marcha, la diferencia con tu mejor vuelta de hoy (o con tu récord, en Ajustes), tres sectores (desde la segunda vuelta),
  la última y la mejor. Al cerrar una vuelta, su tiempo se queda 8 segundos.
- **Vueltas:** las sesiones guardadas. Con el coche parado se copian a una memoria USB, en CSV, o se borran.
- **Boxes y cortes de GPS:** esas vueltas salen marcadas y no cuentan para la mejor ni para el récord.
- **Circuitos que conoce:** Albacete, Almería, Andalucía, Ascari, Barcelona-Catalunya, Calafat, Cartagena, Castellolí, Ricardo Tormo (Cheste), Guadix, Jarama, Jerez, Kotarr, Monteblanco, MotorLand Aragón y Navarra.
- **Los demás los aprende:** deja la app en pantalla y rueda. Solo se guardan si das al menos dos vueltas iguales. La meta la pone donde más
  corres, así que tus vueltas se comparan entre sí, pero no con el tiempo oficial del circuito.
- **Probar fuera de circuito** (en Ajustes) sirve para comprobar en la calle que funciona, respetando los límites. Se quita solo
  al apagar el coche, igual que los datos de demostración.

**Funciona en un M2 G87, probada dos veces en la calle** con «Probar fuera de circuito»: aprendió sola los recorridos, contó las vueltas
y las comparó en directo. Falta probarla en un circuito y comparar sus tiempos con los de otro cronómetro.

**Precisión**, con lo grabado en esas dos pruebas (diez minutos de posiciones):

| Medido en el coche | |
|---|---|
| Posiciones | una por segundo, sin ningún corte, cada una con su hora |
| Temblor de una posición a la siguiente | 0,1 a 0,2 m; un salto suelto de 2 m |
| Tres vueltas al mismo recorrido, comparadas entre sí | cuadran a lo largo en 0,4 a 0,8 m |

Con ese temblor, 566 vueltas simuladas en los circuitos de la lista dan un error típico de 0,02 s, y por debajo de unos 0,05 s en 95 de cada
100. Eso dice que el GPS es estable, no que el tiempo sea exacto: lo dirá otro cronómetro. No sustituye al cronometraje oficial.

Todo se queda en el coche, en un máximo de 14 MB, y no se envía nada a internet. El CSV que copies a USB dice dónde has estado.
RaceChrono es otra app, de otros autores; esta no tiene relación con ella.

## Esfera M2

![Esfera M2 en la vista normal del cuadro, vista previa hecha en un PC](capturas/esfera-m2-normal.png)

Un cuentavueltas propio, con la marcha en grande, en el centro del cuadro que tiene delante el conductor. Las esferas de BMW, los testigos
y los avisos siguen donde estaban: las apps solo pueden dibujar en el centro. Solo lee: no cambia nada en el coche.

**Sin probar todavía en un coche.** Esta versión, la 0.1.0, es para ver cómo se comporta: trae un solo estilo, sin aceite ni turbo.
Pruébala parado. [Qué hay que mirar](docs/superpowers/specs/2026-12-29-esfera-m2-design.md) está en el punto 9 del diseño.

1. Con el coche parado, instala **Esfera M2** desde la Store. Con ella van *Cluster renderer*, el programa que dibuja en el cuadro, y
   *Esfera M2 en el menú del cuadro*. *Cluster renderer* es de [otro autor](https://github.com/robertnisipeanu/idrive-apps) y tiene que estar en tus fuentes.
2. Reinicia la pantalla desde la Store.
3. En el menú de contenidos del cuadro elige **Esfera M2** o **Esfera M2 sin fondo**. La primera pone en negro lo que BMW dibuja en el centro.
4. La página de la app dice cómo va: si está a la vista, si falta elegirla o si falta instalar algo.

- **Si falta un dato, no se inventa:** sin revoluciones la aguja desaparece, y sin marcha sale «—».
- **Carta de ajuste** (en Ajustes): una cuadrícula con números que enseña qué parte del dibujo se ve en cada vista. Solo sale con el coche
  parado y la esfera a la vista, y se quita sola al moverte o al apagar.

## Sonda GPS

![Sonda GPS en el emulador, con datos de demostración](capturas/sonda-gps.png)

Una app de usar y tirar: mide qué señales de GPS llegan en este coche y cuántas posiciones nuevas por segundo da cada una,
para decidir con cuál se puede hacer un cronómetro de vueltas. Escucha ocho fuentes de posición. No cambia nada en el coche, y
no enseña ni guarda dónde estás.

1. Abre la app con el coche a cielo abierto y conduce unos minutos. Mide aunque tengas otra cosa en la pantalla.
2. Al parar, mírala o pulsa **Resultado en QR** y léelo con la cámara del móvil: sale el informe en texto.

| Columna | |
|---|---|
| Mensajes/s | los que manda la fuente, repita o no la posición |
| Posiciones/s | las que son nuevas, solo en marcha: es la que cuenta |
| Cada | ms entre una posición nueva y la siguiente: la menor, la típica y la mayor |
| baila | cuánto varía lo que tarda en llegar el mensaje respecto a la hora de satélite que trae: cuanto menos, mejor |

**Lo que ha medido en un M2 G87 con iDrive 8** (12 minutos, diciembre de 2026):

| Fuente | Posiciones/s | Cada (ms) | |
|---|---|---|---|
| Frases NMEA del receptor | 1,00 | 961 · 1000 · 1039 | trae su hora, baila 10 ms; 8 satélites, HDOP 1,1. Es la que usa M Race Chrono |
| GPS en la red del coche | 1,00 | 965 · 1000 · 1040 | sin hora |
| Navegación, satélites | 1,00 | 967 · 1000 · 1035 | sin hora |
| Navegación, en el mapa | 4,68 | 74 · 201 · 319 | sin hora; puede venir ajustada a la calle |

El receptor de la pantalla no tenía servicio, y las dos fuentes de los asistentes y la unidad de satélites no están en ese coche.
La velocidad del coche llega 45 veces por segundo y se diferencia de la del GPS en menos de 0,5 km/h. Los formatos vienen de lo que
otros han leído en pantallas con iDrive 7 y 8; en otro coche puede cambiar.

![La pestaña USB en el emulador, con datos de demostración](capturas/sonda-usb.png)

**La pestaña USB** dice si el coche dejaría que un programa usara un adaptador Bluetooth USB, que es lo que haría falta para
[conectar un Dragy Pro](docs/superpowers/specs/2026-12-29-dragy-en-el-coche-design.md). Con la pestaña abierta, pon una memoria USB
cualquiera en cada puerto, de uno en uno, y pulsa **Resultado en QR**. Solo mira: no abre la memoria, y el resultado no lleva nombres
ni números de serie. Todavía no se ha probado en un coche.

## Instalar
En la Store: **Fuentes → Añadir fuente**, escribe `najarro/idrive8-apps` y elige la rama `main`. Las apps aparecen en **Store**.

## Carpetas
| | |
|---|---|
| `apps/` | una carpeta por app; una nueva aparece sola en la Store |
| `kit/` | piezas de [idrive7-apps](https://github.com/cauliflowermossgrape/idrive7-apps) (revisión `22643d8`), sin cambios |
| `textos/` | Frases que le faltan al español del kit |
| `tools/` | `compila.py` compila en el coche; `trae_kit.py` actualiza `kit/`; `hornea_letras.py` prepara la tipografía de una app; `hace_demo.js`, la tanda de demostración de M Race Chrono; `trazados_osm.js`, los trazados de sus pruebas; `esfera-m2-cuadro/`, las entradas de Esfera M2 en el menú del cuadro |
| `pruebas/` | `node pruebas/test_panel_m2.js`, `test_sonda_*.js`, `test_crono_*.js` y `test_esfera_*.js`. `captura_esfera.js` hace la vista previa del cuadro. `repite.js` pasa por el cronómetro una sesión copiada a USB; con `--prueba`, las de «Probar fuera de circuito». `compara.js` pone sus tiempos junto a los de un Dragy Pro: [cómo se hace](docs/comparar-con-dragy.md). `dragy/abre.js` conecta un Dragy Pro a un PC con Bluetooth y dice si transmite lo que necesita la app |

## Licencias
`kit/` es de cauliflowermossgrape y colaboradores, con licencia MIT ([kit/LICENSE](kit/LICENSE)). También vienen de ese
proyecto, con la misma licencia, `gearbox.js` (de Warm-Up) y `mhd.js` (de Live Adjustments), en `apps/panel_m2/`.
`apps/esfera_m2/cluster_render_client.js` es de [cluster-render](https://github.com/robertnisipeanu/idrive-apps/tree/main/native/cluster-render),
de Robert Nisipeanu, sin cambios y con licencia [MPL 2.0](https://www.mozilla.org/MPL/2.0/).

La letra es Barlow Condensed, de The Barlow Project Authors, con licencia
[SIL Open Font License 1.1](apps/panel_m2/letras/OFL.txt).

Los circuitos de M Race Chrono salen de dos sitios ([detalle](apps/m_race_chrono/datos/DATOS.txt)): las metas están medidas sobre las
fotos aéreas del PNOA, © Instituto Geográfico Nacional de España, CC BY 4.0; dónde está cada circuito, en qué sentido se rueda y los
trazados de las pruebas, de © colaboradores de OpenStreetMap, ODbL 1.0. Aquí no hay software de BMW.
