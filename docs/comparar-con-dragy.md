# Comparar M Race Chrono con un Dragy Pro

Los dos aparatos van en el mismo coche y graban a la vez. Después, en un ordenador, `pruebas/compara.js` mide cada vuelta con los
dos sobre la misma línea de meta y escribe la diferencia. El coche y el Dragy no se conectan entre sí.

## En el coche
1. Pon el Dragy Pro donde vea el cielo y espera a que tenga satélites.
2. Empieza a grabar en el Dragy **antes** de la primera vuelta. Con dragy·Lap vale grabar en su memoria o con el teléfono
   guardado; con RaceChrono, el teléfono graba mientras sigue conectado.
3. M Race Chrono no necesita nada. Fuera de un circuito, activa «Probar fuera de circuito» y respeta los límites.
4. Da al menos cinco vueltas y para el Dragy **después** de cruzar la meta por última vez. Con menos vueltas sale igual, pero una
   diferencia suelta dice poco.

## Después
1. En M Race Chrono, abre la sesión y elige «Copiar a USB».
2. En dragy·Lap, exporta la sesión en **.vbo**. RaceChrono Pro también lo hace.
3. En el ordenador, desde la carpeta del repositorio:

```
node pruebas/compara.js sesion.csv dragy.vbo
```

```
Vuelta  M Race Chrono   Dragy Pro   Diferencia
   1       1:55,453      1:55,461      -0,008
   2       1:52,975      1:52,951      +0,024
```
(ejemplo inventado)

## Qué dice y qué no
- No hace falta que los relojes vayan iguales, ni que las dos antenas estén juntas: el programa lo encaja por el recorrido.
- «no se ve»: el Dragy no estaba grabando medio segundo antes y después de esa meta, o pasó a más de 15 m.
- El programa añade muy poco error: 0,002 s de típico y 0,031 s como mucho en 128 vueltas simuladas a 10 posiciones por segundo, que es
  como viene el Dragy Pro.
- El Dragy también usa GPS y puede compartir parte del error con el coche. La comprobación definitiva es un cronometraje oficial
  con transpondedor.
- `compara.js` está probado con archivos VBO hechos según el formato de Racelogic, todavía no con uno de un Dragy Pro.

Los dos archivos dicen dónde ha estado el coche. Guárdalos en `grabaciones/`, que no se sube a GitHub.
