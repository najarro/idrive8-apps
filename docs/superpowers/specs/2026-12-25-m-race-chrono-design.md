# M Race Chrono: diseño

**Estado:** aprobado el 25-12-2026 · Programada la 0.1.0, sin probar en un coche. Tras la revisión cambiaron las secciones 4, 5, 7 y 8.

## 1. Qué es y para qué

Un cronómetro de vueltas que vive en la pantalla de tu M2 G87 (iDrive 8). Sirve para rodar en circuito sin móvil en el
parabrisas y sin tocar nada en pista, porque con guantes no se acierta.

Se apoya en el GPS del propio coche. La Sonda GPS sigue siendo una app aparte: mide si ese GPS da la talla.

**Lo que decidiste tú**
- Solo circuitos cerrados.
- Una lista de circuitos, como RaceChrono: los 16 españoles de la sección 6.
- Que aprenda sola los circuitos que no estén en la lista.
- Sin móvil y sin pulsar botones en pista.

## 2. Objetivos y límites

**Tiene que**
- Empezar, cerrar vueltas, detectar boxes y guardar la sesión sin que toques nada.
- Enseñar en marcha, de un vistazo, el tiempo de la vuelta y si vas ganando o perdiendo.
- Decir «no lo sé» antes que dar un tiempo dudoso por bueno.

**No entra en esta versión**
- Dragy Pro u otro GPS externo, vídeo, mapa del circuito, avisos sonoros y proyección en el parabrisas (HUD).
- Tramos con salida y meta distintas.
- Exportar en el formato de RaceChrono.

**Sería un fracaso aunque funcionara**
- Que una vuelta falsa quede como tu mejor vuelta.
- Que haya que tocar la pantalla en marcha.
- Que cree «circuitos» mientras conduces por la calle.
- Que tus recorridos acaben en el repositorio, que es público.

## 3. Cómo se usa

1. **Arrancas el coche.** La app arranca sola, sin pantalla. Si estás lejos de los circuitos de la lista, solo mira de vez en
   cuando dónde está el coche y no guarda nada.
2. **Llegas al circuito.** Lo reconoce por la posición. Para ver el cronómetro, abre la app en el paddock, antes de los guantes.
   Si se te olvida, en los circuitos de la lista mide igual.
3. **Sales a pista.** El tiempo empieza la primera vez que cruzas la meta. Cada paso cierra una vuelta y abre la siguiente.
4. **Entras en boxes.** Esa vuelta se marca como «Boxes» y no cuenta. Al salir sigue sola.
5. **Te vas o apagas el coche.** La sesión ya está guardada: cada vuelta se guarda al cerrarse.

En un circuito que no está en la lista, la única diferencia es que la app tiene que estar abierta en la pantalla (sección 7).

## 4. Pantallas

Mismo estilo que Panel M2: fondo negro, piezas inclinadas y letra Barlow Condensed. Verde es ganar y rojo es perder.

**Esperando**

```
 JARAMA                                   GPS bien
 Cruza la meta para empezar
 Récord 1:51,8
```

El aviso de arriba a la derecha dice «GPS bien», «GPS flojo» o «Sin GPS», también en marcha.

**Rodando.** El tiempo y la diferencia ocupan la mayor parte de la pantalla.

```
 JARAMA · vuelta 5
 1:12,4                −0,3
                       contra tu mejor de hoy
 S1 36,2 (−0,4)    S2 34,0 (+0,1)    S3 …
 Última 1:52,8         Mejor de hoy 1:52,1
```

**Vuelta recién cerrada.** Durante 8 segundos el sitio grande lo ocupa el tiempo que acabas de hacer, con su diferencia.
Después vuelve la vuelta en curso, que no ha dejado de contar.

**Vueltas** (para mirar parado). Lista de sesiones y, dentro de cada una, sus vueltas con sectores y velocidad máxima. Las que
no cuentan salen atenuadas, con el motivo: «Boxes», «Sin señal» o «Incompleta». Aquí están los dos únicos botones con efecto:
**Copiar a USB**, que copia la sesión abierta, y **Borrar sesión**, que pide confirmación. Los dos están apagados con el coche en
marcha. Al borrar la última sesión de un circuito aprendido se olvida también el circuito, por si aprendió uno que no lo era.

**Ajustes.** Color, comparar con mi récord en vez de con hoy, probar fuera de circuito (sección 9) y datos de demostración. Los dos últimos
se quitan solos al apagar el coche.

## 5. Reglas del cronómetro

| Regla | Valor | Por qué |
|---|---|---|
| Circuito cercano | meta a menos de 3 km | si hay dos cerca, decide la meta que cruces: Almería y Andalucía están a unos 550 m |
| Cruce de meta | a menos de 15 m del centro de la pista, en el sentido correcto y a más de 20 km/h | la A-1 pasa en paralelo a unos 50 m de la recta de Jarama y no debe contar; parado, el GPS baila y cruzaría solo |
| Instante del cruce | se calcula entre las dos posiciones que rodean la meta, con la velocidad del coche | con una posición por segundo, a 200 km/h hay 55 m entre una y otra |
| Boxes | 5 s seguidos a menos de 20 km/h, o cruzar la meta a menos de 80 km/h | el pit lane puede pasar a unos 10 m del centro de la pista: por posición no se distingue |
| Sin señal | más de 3 s sin posición justo en la meta, mensajes atascados al cruzarla o un salto en la hora del GPS | el tiempo se enseña con «≈» y no cuenta |
| Incompleta | el recorrido no coincide con ningún trazado ya conocido y ninguna otra vuelta lo repite | atajos, salidas largas de pista o media vuelta |
| Mismo trazado | dos vueltas que no se separan más de 20 m en ningún punto | un salto suelto del GPS no cuenta como separación |

- **Vuelta buena:** la que no es de boxes, ni sin señal, ni incompleta. Solo las buenas pueden ser la mejor.
- **Primera vuelta buena en un trazado nuevo:** vale desde el principio como referencia provisional. Se confirma cuando otra vuelta
  repite el recorrido; si al acabar la sesión no lo ha repetido ninguna, queda «Incompleta» y nunca pasa a récord.
- **Circuitos con varios trazados** (Motorland, Navarra, Montmeló...): no hay que elegir nada. Cada trazado se reconoce por lo que
  has rodado y tiene su mejor vuelta. Se distinguen por la longitud: «Motorland · 5,3 km».
- **Diferencia en vivo:** compara el tiempo que llevas con el de la vuelta de referencia en el mismo punto. La referencia es tu
  mejor de hoy; hasta que haya una, tu récord. Entre dos posiciones avanza con la velocidad del coche. Si te apartas más de 20 m
  de la referencia, enseña «—» en vez de inventar.
- **Sectores:** tres partes de igual longitud sobre la referencia. No son los oficiales. Aparecen desde la segunda vuelta.
- **Precisión:** se enseñan décimas; las centésimas serían falsas con este GPS. La vuelta aparece uno o dos segundos después de cruzar
  la meta, porque hace falta la posición siguiente. El tiempo es el del cruce, no el de cuando aparece.
- **Sesión:** empieza en el primer cruce de meta. Acaba al alejarte más de 3 km (en un circuito aprendido más grande, 1 km más allá de su
  punto más lejano), tras dos horas sin cruzar o al apagar el coche.
- **«Hoy»:** todas las sesiones del mismo día en ese circuito. Si apagas el coche entre tandas, tu mejor de hoy se mantiene.

## 6. Lista de circuitos

Cada circuito es un nombre, la posición de la meta y el sentido de la marcha. Los trazados no hacen falta en la app: salen de lo que
ruedas. Se usan en las pruebas y uno de ellos en la demostración.

| Circuito | Vuelta (OpenStreetMap) | Meta en la foto aérea |
|---|---|---|
| Jarama | 3,9 km | pintada, frente a la torre de control. Hay otras dos líneas en la misma recta |
| Barcelona-Catalunya | 4,7 km | pintada: la de llegada, 127 m antes de la de salida |
| Jerez | 4,4 km | pintada |
| Ricardo Tormo (Cheste) | 4,0 km | pintada |
| MotorLand Aragón | 5,3 km | pintada; la confirma OpenStreetMap |
| Navarra | 3,9 km | pintada, a cuadros |
| Albacete | 3,5 km | pintada, bajo el pórtico |
| Calafat | 3,3 km | pintada |
| Castellolí | 4,1 km | pintada, a cuadros |
| Monteblanco | 4,4 km | pintada, a cuadros |
| Ascari | 5,4 km | pintada |
| Almería | 4,0 km | pintada, línea doble |
| Andalucía | 4,9 km | **no se ve pintada**: en la recta, junto al muro de boxes. Está al lado de Almería |
| Guadix | 2,8 km | pintada, línea doble; la confirma OpenStreetMap |
| Kotarr | 1,8 km | pintada |
| Cartagena | 3,5 km | pintada |

- **Cada meta está comprobada** con la foto aérea. En 14 la parrilla pintada justo antes de la línea confirma también el sentido de la
  marcha. Si no se ve pintada, se pone en la recta principal y la lista lo dice: los tiempos valen igual entre sí, aunque no coincidan con el cronometraje oficial.
- **Añadir un circuito** es añadir una entrada a un archivo de datos, sin tocar código.
- **Licencias:** trazados © colaboradores de OpenStreetMap (ODbL) y fotos PNOA del IGN (CC BY 4.0, scne.es). Se citan en el README y
  en un archivo junto a los datos. Las fotos no se guardan en el repositorio.

## 7. Circuitos que no están en la lista

Con la app abierta en la pantalla, si el coche vuelve a pasar por el mismo sitio y en el mismo sentido, ha dado una vuelta.

- **Condiciones:** al menos 800 m de recorrido, 5 posiciones seguidas a menos de 15 m del paso anterior y más de 100 km/h en algún
  punto. Así no confunde una rotonda ni una vuelta a la manzana.
- **Meta:** se pone donde más corres. Con el recorrido guardado en memoria se calculan también las vueltas ya dadas.
- **Después:** queda guardado como «Circuito nuevo · 3,2 km», con fecha. La próxima vez se reconoce como los de la lista y ya no hace
  falta tener la app abierta.
- **Si no repites la vuelta, no se queda:** al acabar la sesión hacen falta dos vueltas iguales. Con menos se borran la sesión y el circuito:
  cambiar de sentido en una autovía y volver a pasar por el mismo tramo también parece una vuelta.
- **También es la red de seguridad de la lista:** si estás en un circuito conocido y das una vuelta sin cruzar su meta (otro trazado, o
  sentido contrario), aprende una meta para ese caso. También aquí hace falta la app abierta.

Esa meta puede no ser la oficial. Tus vueltas se comparan bien entre sí, pero no con el tiempo del circuito.

## 8. GPS, datos y privacidad

- **Fuente:** usa las que ya lee la Sonda. Prefiere la que trae su propia hora (frases NMEA) si da al menos una posición cada 2 segundos;
  si no, la que más posiciones nuevas dé. Nunca cambia de fuente a mitad de una vuelta. Si la pierde, la vuelta queda «Sin señal».
- **Hora:** los tiempos se miden con la hora del GPS o con un reloj que solo avanza; el reloj del coche puede saltar. Si la hora del GPS
  salta, se nota porque los metros recorridos no salen. Por debajo de unos 35 km/h, un salto de 1 s o menos no se distingue.
- **El GPS se trata como una pieza cambiable:** el cronómetro recibe «hora, posición, velocidad» y no sabe de dónde vienen. Así el Dragy
  Pro podría añadirse más adelante sin rehacer nada.
- **Qué guarda, y dónde:** en la carpeta de datos de la app, dentro del coche: sesiones, vueltas, el recorrido de cada vuelta y los
  circuitos aprendidos. Solo dentro de un circuito.
- **Espacio:** 14 MB como máximo, más de mil vueltas con su recorrido. El coche da 20 MB a cada app, sacados de un fondo común: pedir
  más podría impedir instalar esta u otras. Al llegar, borra primero los recorridos más viejos; los tiempos y las vueltas récord se quedan.
- **Archivos dañados:** si uno no se puede leer, se aparta con otro nombre, se anota en el registro y la app sigue.
- **Sacar datos:** solo con **Copiar a USB**, en CSV (hora, latitud, longitud, velocidad y vuelta). Ese archivo dice dónde has estado. Si
  me pasas uno para desarrollar, irá a una carpeta que git ignora.
- No envía nada a internet ni escribe nada en el coche.

## 9. Cómo se comprueba

1. **Pruebas automáticas** del cronómetro sin pantalla: metas, boxes, cortes, trazados, aprendizaje y archivos dañados. Las
   simulaciones de abajo pasan a ser pruebas, con azar fijo para que siempre den lo mismo. Casos obligatorios: circular por la A-1
   junto a Jarama, estar parado encima de la meta, y Almería frente a Andalucía.
2. **Emulador** a tamaño iDrive 8: todas las pantallas, con demostración y con recorridos grabados.
3. **En la calle:** el ajuste «Probar fuera de circuito» sirve para dar vueltas a un polígono respetando los límites. Para aprender
   basta con pasar de 30 km/h en vez de 100, y solo se marca «Boxes» si el coche se para del todo más de 30 s. Las sesiones quedan
   marcadas como prueba, y ni ellas ni el circuito cuentan para nada más. El ajuste se quita solo al apagar el coche.
4. **En circuito:** comparar con el cronometraje oficial o con tu Dragy Pro y el móvil.

**Lo que ya he simulado** sobre trazados reales, con una posición por segundo y sin tocar nada:

| Prueba | Resultado |
|---|---|
| 900 tandas normales en 15 circuitos, con meta conocida y aprendida | ninguna vuelta perdida ni de más; no cuenta los tres primeros y últimos segundos |
| 600 tandas con dos paradas y seis cortes de GPS cada una (3.000 vueltas normales) | 2.655 dadas por buenas y ninguna mal; el resto sale marcado, nunca como bueno. Aquí «Incompleta» se decidía por la longitud, no por el recorrido |
| Distinguir dos trazados en 9 circuitos | 225 de 225, y ninguna vuelta igual tomada por distinta |
| Error por vuelta, con hora del GPS | típico 0,02 s; 95 % por debajo de 0,06 s |
| Error por vuelta, sin hora del GPS | típico 0,05 s; 95 % por debajo de 0,14 s |

El error del GPS y el ritmo de una posición por segundo son supuestos, no medidas de tu coche. Con supuestos más duros el error subía
hasta 0,2 s.

## 10. Lo que hay que confirmar en tu M2

| Doy por hecho que | Si no es así |
|---|---|
| Llega una posición nueva por segundo o más | con menos, el cronómetro no vale la pena sin GPS externo: paramos y lo hablamos |
| Las frases NMEA llegan con su hora | sigue valiendo, con más error (tabla anterior) |
| La app arranca sola con el coche (lo hacen eDrive y Redline, del mismo kit) | la abres una vez en el paddock |
| Sigue midiendo con otra cosa en pantalla | hay que dejarla a la vista mientras ruedas |

Las dos primeras las contesta la Sonda GPS. Se puede programar todo antes de tener la respuesta, pero no darlo por bueno.

## 11. Formas de hacerlo que he valorado

| Forma | A favor | En contra |
|---|---|---|
| **Lista propia más aprendizaje** (la que elegiste) | sola en cualquier circuito; meta oficial en los conocidos; datos que se pueden publicar | hay que colocar las metas a mano, una vez |
| Solo aprendizaje | sin lista que mantener | meta no oficial en todos y la app siempre abierta |
| Lista de AiM que circula por GitHub | miles de circuitos ya hechos | son datos de una empresa y tu repositorio es público |
| Ampliar Track Mode, de otro autor | ya tiene pantallas | cierra las vueltas a mano, justo lo que no quieres |

## 12. Restricciones para quien lo programe

- App nueva en `apps/m_race_chrono/`, versión 0.1.0, `mguHmi: ["ID8"]`, `autostart: true`. No toca `kit/`, Panel M2 ni la Sonda.
- Node 8 en el coche. Sin dependencias externas ni internet. Código, textos y pruebas en español, como el resto del repositorio.
- El cronómetro corre en `background` (funciona sin pantalla) y la pantalla solo lee su estado.
- Cronómetro, aprendizaje, circuitos, almacén, lectura del GPS y pantalla van separados. Los cinco primeros se prueban sin coche.
- Lo que necesite de la Sonda se copia, no se comparte: la Sonda desaparecerá.
- Los datos inventados de la demostración nunca se mezclan con sesiones reales.
- El SDK de BMW, los recorridos grabados y las fotos aéreas nunca se suben.

**Queda a su criterio:** formato interno de los archivos, reparto exacto en módulos, cada cuánto mira la posición lejos de un circuito y
los detalles gráficos que no salen aquí.

## 13. Decisiones mías que puedes cambiar

1. La diferencia se compara con tu mejor vuelta **de hoy**, no con tu récord: en un día de lluvia el récord no dice nada.
2. Se enseñan décimas, no centésimas.
3. Tres sectores iguales, no los oficiales.
4. El tiempo de la vuelta cerrada se queda 8 segundos en grande.
5. Un circuito nuevo solo se aprende con la app abierta, para que no guarde recorridos por la calle.
6. El nombre: RaceChrono es la marca de otra app. Para ti da igual; si algún día la anuncias a otros, convendría cambiarlo.
