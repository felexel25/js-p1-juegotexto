# Tarsis

Aventura de texto en la estación automática **Tarsis**, entre Ceres y Marte. Llegas para la revisión de rutina de siempre y encuentras polvo donde no debería haberlo, una nave que ya no está y un mensaje grabado con tu propia voz.

Tienes treinta minutos de oxígeno. No alcanzan para verlo todo.

## Cómo jugar

Abre `index.html` en el navegador y escribe `JUGAR`. Se juega escribiendo órdenes en español, sin importar mayúsculas ni tildes:

| Orden | |
| --- | --- |
| `MIRAR` | describe la sala |
| `IR <sala>` o solo `<sala>` | muévete a una sala contigua |
| `EXAMINAR <cosa>` | inspecciona algo |
| `BUSCAR` | registra la sala a fondo |
| `USAR <cosa>` | acciona un panel o sistema |
| `PENSAR` | ordena lo que sabes, útil si te atascas |
| `TRAJE` · `PISTAS` | estado del traje y lo descubierto |
| `AYUDA` | todas las órdenes |

Cuando el oxígeno empieza a correr, cada acción gasta un minuto; mirar, pensar y consultar el traje no gastan. Tab autocompleta y las flechas recorren las órdenes anteriores.

Hay **cinco finales** y siete pistas. Uno de los finales solo se alcanza si entiendes qué pasó en Tarsis.

## Desarrollo

HTML, CSS y JavaScript sin dependencias ni build.

- `tarsis.js`: la historia y la lógica, sin DOM.
- `interfaz.js`: la consola, el historial y los paneles.
- `historias/tarsis.md`: el relato original.

```bash
node --test test/partidas.test.js   # juega una partida hasta cada final
```

*Félix Llerena*
