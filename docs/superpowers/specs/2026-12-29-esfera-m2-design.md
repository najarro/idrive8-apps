# Esfera M2: diseño

**Estado:** aprobado el 29-12-2026. Etapa 1 en marcha.

## 1. Qué es y para qué

Una esfera propia en el centro del cuadro de tu M2 G87, la pantalla que tienes delante al conducir. Es un cuentavueltas redondo de
aguja con la marcha en grande, en tres estilos.

**Lo que decidiste tú**
- Cambiar solo el centro del cuadro. Las esferas de BMW de los lados se quedan.
- Que la haga como te la propuse: una sola esfera con aceite, turbo y luces de cambio, y tres estilos.

## 2. Objetivos y límites

**Tiene que**
- Leerse de un vistazo: primero la marcha, luego la aguja.
- Estar ahí sola al arrancar, una vez elegida en el cuadro.
- Verse entera en las dos vistas del cuadro, la normal y la M.
- Enseñar «—» cuando no sabe un dato.

**No entra en esta versión**
- Quitar o tapar las esferas, los testigos o los avisos de BMW. En iDrive 8 no se puede, y los avisos no los tocaría aunque se pudiera.
- Velocidad, mapa, música, consumos, HUD y cambiar de estilo según el modo de conducción.
- Un editor para hacerte tus propias esferas.

**Sería un fracaso aunque funcionara**
- Que tape o retrase un aviso de BMW.
- Que enseñe un dato viejo o inventado con el coche en marcha.
- Que la aguja vaya a tirones o llegue tan tarde que las luces de cambio engañen.
- Que gaste batería con el coche cerrado.

**Lo que pierdes al usarla:** el centro del cuadro deja de enseñar el mapa o lo que tengas ahí. Se recupera eligiendo otro contenido en
el mismo menú del cuadro.

## 3. Cómo se usa

1. **Instalas** Esfera M2 desde la MGU Store. La Store instala también el programa que dibuja en el cuadro (*Cluster renderer*) y la
   pieza que añade la esfera a su menú.
2. **Reinicias la pantalla** una vez, desde la Store. Sin eso, el cuadro no ve la entrada nueva.
3. **Eliges «Esfera M2»** en el menú de contenidos del cuadro, una vez en la vista normal y otra en la M: se recuerda por separado en cada una.
4. **Conduces.** No hay nada que tocar.

El estilo y los demás ajustes están en la app, en la pantalla central.

## 4. La esfera

```
   ACEITE        ▪ ▪ ▪ ▪ ▪ ▪ ▪ ▪       TURBO
   92 °C        3     4     5         1,1 bar
             2                 6
                      ╱
            1       4            7
                                  ▓
              0               8▓▓
```

- **Aguja y escala:** de 0 a 8 (×1000 rpm), con la zona roja desde 7200.
- **Marcha:** en el centro, lo más grande de todo. P, R, N o el número.
- **Luces de cambio:** ocho en el arco de arriba. Se encienden una a una en las últimas 1000 rpm antes del punto de cambio y parpadean
  todas al llegar. Punto de cambio de fábrica: 7000. No sustituyen a las de BMW, que siguen saliendo.
- **Aceite:** azul por debajo de 80 °C, blanco a temperatura y rojo desde 135 °C: los límites que ya usa Panel M2, no cifras de BMW.
- **Turbo:** en bar sobre la presión exterior, con un decimal.

| Estilo | Cómo es |
|---|---|
| **M clásico** (el de salida) | fondo negro, números y marcas blancos, aguja roja |
| **Ámbar** | como un BMW de los 90 de noche: números, marcas y aguja en ámbar |
| **Carreras** | sin aguja: un arco de segmentos que se llena con las revoluciones y la marcha aún más grande |

Los tres comparten sitio, tamaño, datos y reglas; solo cambia el dibujo. En Ámbar y Carreras, la zona roja, el aceite pasado de temperatura y
las luces de cambio al llegar siguen siendo rojos.

## 5. Dónde cabe

El cuadro da un lienzo de 2240 × 896 y enseña una parte, distinta en cada vista. Medido por otro dueño en su M2 G87:

| Vista | Zona que da el cuadro | Zona segura |
|---|---|---|
| Normal | 1568 × 896 en (336, 0), con las esferas de BMW encima de los lados | 630 × 570 en (805, 125) |
| M | 670 × 527 en (785, 170) | 612 × 527 en (814, 170) |

No está claro si el cuadro cuenta la altura desde arriba o desde abajo. Estas medidas caben en los dos casos, y también en lo que otro
autor midió sobre fotos del cuadro (de 185 a 700 de alto, contando desde arriba):

- **Todo el dibujo** ocupa 612 × 480 en (814, 215), contando desde arriba: cabe entero en las dos zonas seguras y empieza por debajo de la
  muesca de la cámara. A lo alto llena casi todo el hueco, así que no hay ajuste para subirlo o bajarlo.
- **La esfera** mide 480 de diámetro, con centro en (1120, 455). Son unos 6 cm en el cuadro, calculado.
- **Aceite y turbo** van en las esquinas de arriba, que la esfera redonda deja libres.
- El cuadro no le dice a la app qué vista está puesta. Por eso hay un solo tamaño que vale para las dos.

## 6. De dónde salen los datos

| Dato | Fuente en el coche | Se enseña «—» cuando |
|---|---|---|
| Revoluciones | `CDS.statusEngineSpeed2` | pasa 1 s sin mensajes y la última lectura no era 0 |
| Marcha, automático | `VehicleInformation.statusGearboxDrive` o `DataPowerTrain2` | el coche dice «sin valor» o el servicio se va |
| Marcha, manual | `Powertrain.dataDisplayGearboxSecure` o `DisplayDataServer.functionalLibraryData` | igual |
| Aceite | `CDS.statusEngineTemperature` | igual. Solo avisa cuando cambia, así que no caduca por tiempo |
| Turbo | `FES.statusSwitchDriveDynamicSport2`; si se queda fija a cero, se pregunta al motor | pasan 3 s sin lectura buena del motor, o el coche dice «sin valor» |
| Velocidad | `Vehicle2.statusCarSpeed2` | no se enseña: solo sirve para saber si el coche está parado |
| Estado del coche | `VehicleCondition` | no se enseña: sirve para callarse al apagar |

- **Sin revoluciones, la aguja desaparece.** No se queda quieta donde estaba ni cae a cero.
- **Motor parado** (Auto Start-Stop): por debajo de 400 rpm cuenta como 0. El coche deja a veces un resto de 160.
- **Preguntar al motor por el turbo** solo se hace con la esfera a la vista en el cuadro y el contacto puesto, con el lector de solo lectura de
  Panel M2, unas dos veces por segundo. Hay un ajuste para apagarlo, por si usas MHD u otro aparato de diagnóstico.
- **Solo lee.** No cambia nada en el coche ni envía nada a internet.

## 7. Avisos de BMW y seguridad

En los registros de ese mismo M2 G87 se ve cómo reparte el sitio el cuadro:

| Aviso | Qué hace el cuadro |
|---|---|
| Cinturón, al arrancar | quita el dibujo de la app unos 9 s, enseña el suyo y después la app vuelve |
| Check Control | saca una franja que le quita sitio a la app; a los 2 s quita su dibujo del todo, unos 9 s, y después vuelve |

Manda el cuadro, no la app. Aun así, se comprueba en tu coche antes de circular con ella (sección 9).

- **Durante esos 2 s la app sigue dibujada** y no se entera de que le han quitado sitio. Doy por hecho que la franja de BMW va por encima, pero
  no lo he visto: es una prueba obligatoria de la etapa 1.
- **La esfera solo sale si la has elegido** en el menú del cuadro. Para volver sola tras arrancar, cambiar de vista o acabar un aviso, *Cluster
  renderer* se lo pide al cuadro. Mientras hay un aviso, el cuadro no hace caso de esa petición. Si eliges otro contenido, deja de pedirlo.
- **Demostración y carta de ajuste:** solo con el coche parado y la velocidad confirmada. Se quitan solas al moverse y al apagar, y la demostración
  lleva escrito «DEMO» en la esfera.
- **Ajustes en marcha:** el estilo se guarda, pero en el cuadro no cambia hasta que paras.

## 8. La app en la pantalla central

Una sola página con la esfera en pequeño y una línea que dice cómo está:

| Estado | Lo que pone |
|---|---|
| Todo bien | «A la vista en el cuadro» |
| No está elegida | «Elige “Esfera M2” en el menú del cuadro» |
| Falta el reinicio | «Reinicia la pantalla desde la Store para que aparezca en el cuadro» |
| Falta el programa que dibuja, o es viejo | «Con el coche parado, instala o actualiza Cluster renderer desde la Store y reinicia la pantalla» |

| Ajuste | Valores | De salida |
|---|---|---|
| Estilo | M clásico, Ámbar, Carreras | M clásico |
| Zona roja desde | 6000 a 7800, de 100 en 100 | 7200 |
| Cambiar a | 4000 a 7800, de 100 en 100 | 7000 |
| Aceite listo desde | 60 a 100 °C | 80 |
| Preguntar al motor por el turbo | Sí, No | Sí |
| Carta de ajuste | No, Sí | No |
| Demostración | No, Sí | No |

## 9. Cómo se hace y cómo se comprueba

Lo dudoso no es el dibujo, sino cómo se comporta en tu cuadro. Por eso va en dos etapas, y la segunda no empieza hasta que la primera sale bien.

**Etapa 1 (versión 0.1.0): ver si vale en tu coche.** Solo M clásico, con revoluciones y marcha, y la carta de ajuste: una cuadrícula
con números que enseña qué parte del lienzo se ve. El menú del cuadro trae dos entradas, con el centro de BMW en negro y sin él, para
elegir la que quede mejor.

**Etapa 2 (0.2.0): la esfera completa.** Aceite, turbo, luces de cambio, los otros dos estilos y todos los ajustes. Queda una sola
entrada en el menú.

**Antes de llegar al coche**
1. **Pruebas automáticas** de las reglas: datos que faltan o caducan, motor parado, zona roja, luces de cambio, colores del aceite,
   ajustes en marcha y carta y demostración en movimiento.
2. **Vista previa en el PC** a tamaño real, en las dos vistas y con las zonas de BMW marcadas. El emulador del kit no enseña el
   cuadro, así que hay que hacerla. Te enseño las capturas antes de que instales nada.

**En el coche, parado.** Todas en la etapa 1, y otra vez con la 0.2.0:

| Prueba | Vale si |
|---|---|
| Carta de ajuste en las dos vistas | los 612 × 480 se ven enteros, sin nada de BMW encima |
| Desabrochar el cinturón y arrancar | sale el aviso de BMW y después vuelve la esfera |
| Provocar un aviso de Check Control, por ejemplo abriendo el capó, y grabarlo | el aviso se lee entero desde que sale, y después vuelve la esfera |
| Durante un aviso, cambiar las revoluciones en punto muerto y grabar la vuelta | la aguja sale ya en su sitio: ni un instante donde estaba antes del aviso |
| Aceleraciones en punto muerto, grabadas a cámara lenta con las dos agujas en el plano | la nuestra va seguida, no a tirones, y llega como mucho 0,2 s después de la de BMW |
| Apagar, esperar una hora y arrancar | la esfera vuelve sola, sin abrir la app |
| Cambiar de vista varias veces | vuelve sola en las dos |
| De noche | no deslumbra y baja de brillo con el resto del cuadro |

**Después, en marcha:** un trayecto normal, sin mirar la app. Al volver se repasa el registro: ningún corte ni aviso de saturación.

**Si no sale**

| Si pasa esto | Entonces |
|---|---|
| Un aviso de BMW no se ve o llega tarde | se desinstala y se para el proyecto |
| La aguja llega más de 0,2 s tarde | sin luces de cambio, y lo hablamos |
| No cabe en alguna vista | se reduce el dibujo entero hasta que quepa en las dos |
| No vuelve sola al arrancar | la abres una vez en cada arranque, y lo hablamos |

## 10. Formas de hacerlo que he valorado

| Forma | A favor | En contra |
|---|---|---|
| **A. App del kit, más un archivo que la añade al menú del cuadro** (la que propongo) | como tus otras apps: mismo kit, mismos datos, misma instalación. Sin programas propios con permisos de administrador | depende de que la app arranque sola con el coche |
| B. App más un servicio propio en el sistema | el servicio arranca aunque la app no | dos programas que mantener, uno con todos los permisos. Más que romper |
| C. Adaptar Dash, de otro autor (licencia MIT) | ya dibuja esferas a partir de un archivo | su autor no la ha probado en un coche, no tiene turbo y usa la forma B |
| D. Instalar una ya hecha, como Schnimo | funciona hoy | no es tuya: el diseño es suyo y no se puede cambiar ni copiar |

Si A no arranca sola en tu coche, B es el plan de repuesto: el dibujo y las reglas se aprovechan.

## 11. Lo que hay que confirmar en tu M2

| Doy por hecho que | Por qué lo creo | Si no es así |
|---|---|---|
| *Cluster renderer* dibuja en tu cuadro | funciona en dos M2 G87, al menos uno con el programa `23w50.3-1-4`. No sé cuál tiene el tuyo | se mira la versión y se espera o se para |
| La app arranca sola con el coche | lo hacen otras del mismo kit. En la tuya, M Race Chrono, aún no está comprobado | forma B |
| Las revoluciones llegan seguidas | la velocidad te llega 45 veces por segundo; las revoluciones no las hemos medido | la aguja se suaviza más, con más retraso |
| El turbo sale de la señal de la pantalla deportiva | lo hace en otros coches | se pregunta al motor |

## 12. Restricciones para quien lo programe

- App nueva en `apps/esfera_m2/`, con `mguHmi: ["ID8"]` y `autostart: true`. El archivo del menú va en `tools/esfera-m2-cuadro/`, como
  herramienta de la Store que solo contiene ese archivo, y se declara en `components` de `mgu-repo.json`. No se tocan `kit/` ni las otras apps.
- Requiere `cluster-render` 0.9.13 o posterior, la primera que recuerda el contenido elegido (`remember`).
- El cuadro se dibuja en el widget propio de categoría `Ca_Widget_IC`, con un identificador de contenido y otro de escena que no use ningún
  proyecto conocido, `focus` 0 y `remember` 1. Nunca los del propio coche (43202020-43202120).
- **La cara de la esfera se envía una vez** y la aguja la gira el dibujante (`animate`, `rotate`). Durante la marcha solo viajan ángulos,
  textos y cambios de color o de visibilidad, nunca imágenes enteras. Con la esfera oculta no se envía nada.
- **Ni la app ni su herramienta reinician `cluster-render`** (`restart: []`): en iDrive 8 no se sabe qué hace la pantalla. La Store sí lo reinicia cuando
  lo actualiza, y eso no depende de nosotros: por eso se pide actualizarlo parado y reiniciar la pantalla después.
- Todo corre en `background`; la página central solo lee su estado. Los datos, las reglas, el dibujo y la conexión con el cuadro van separados, y
  los tres primeros se prueban sin coche.
- El `car.js` del kit se queda con el último valor bueno aunque el coche diga «sin valor». Aquí no vale: hay que tratarlo como dato perdido.
- Lo que necesite de Panel M2 se copia, como en M Race Chrono.
- Node 8 en el coche, sin dependencias externas. Código, textos y pruebas en español. Letra Barlow Condensed, como las otras apps.
- `cluster_render_client.js` es MPL-2.0: se copia sin quitar su cabecera y se cita en el README. De Schnimo no se copia nada, tampoco el aspecto.

**Queda a su criterio:** reparto en módulos, identificadores concretos, ritmo de envío, suavizado de la aguja, frecuencia del parpadeo y los
detalles gráficos que no salen aquí.

## 13. Decisiones mías que puedes cambiar

1. El nombre: Esfera M2, por Panel M2.
2. La velocidad no sale: ya la enseña BMW al lado y aquí le quitaría sitio a la marcha.
3. Zona roja en 7200 y cambio en 7000. La zona roja es el límite del S58 de serie: si tu mapa de MHD lo sube, se cambia en Ajustes.
4. M clásico es el estilo de salida.
5. Los ajustes no cambian el cuadro en marcha.
6. Un retraso de hasta 0,2 s se da por bueno.

## 14. Fuentes

- [cluster-render](https://github.com/robertnisipeanu/idrive-apps/tree/main/native/cluster-render): qué deja dibujar iDrive 8.
- [Incidencia 164](https://github.com/robertnisipeanu/idrive-apps/issues/164) y [cambio 327](https://github.com/robertnisipeanu/idrive-apps/pull/327)
  del mismo proyecto: las medidas y los registros de los dos M2 G87.
- [Dash](https://github.com/grabandrey/idrive-apps/tree/main/packages/dash) y [Schnimo](https://github.com/schnimo/qm-apps): esferas parecidas en iDrive 8.
