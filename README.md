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

## Instalar
En la Store: **Fuentes → Añadir fuente**, escribe `najarro/idrive8-apps` y elige la rama `main`. La app aparece en **Store**.

## Carpetas
| | |
|---|---|
| `apps/` | una carpeta por app; una nueva aparece sola en la Store |
| `kit/` | piezas de [idrive7-apps](https://github.com/cauliflowermossgrape/idrive7-apps) (revisión `22643d8`), sin cambios |
| `textos/` | Frases que le faltan al español del kit |
| `tools/` | `compila.py` compila en el coche; `trae_kit.py` actualiza `kit/`; `hornea_letras.py` prepara la tipografía de una app |
| `pruebas/` | `node pruebas/test_panel_m2.js` |

## Licencias
`kit/` es de cauliflowermossgrape y colaboradores, con licencia MIT ([kit/LICENSE](kit/LICENSE)). También vienen de ese
proyecto, con la misma licencia, `gearbox.js` (de Warm-Up) y `mhd.js` (de Live Adjustments), en `apps/panel_m2/`.
La letra es Barlow Condensed, de The Barlow Project Authors, con licencia
[SIL Open Font License 1.1](apps/panel_m2/letras/OFL.txt). Aquí no hay software de BMW.
