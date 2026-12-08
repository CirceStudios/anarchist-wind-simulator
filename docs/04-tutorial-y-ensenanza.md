# 04 · Tutorial y enseñanza

## 4.1 Tutorial guiado (`src/tutorial/`)

- `scenes.ts` (914 l.): el guion. Cada escena es un paso que el Cogitador explica sobre el tablero: el ejército, sus
  sinergias, las estratagemas y una partida en vivo.
- `TutorialBoard.tsx` y `TutorialMode.tsx`: tablero y conducción.
- `dice.ts`: tiradas en vivo con dados reales y resultados explicables paso a paso.
- `odds.ts`: probabilidades exactas que se muestran junto a cada tirada.

## 4.2 Ultrafurulada Visual (serie V1–V6, `Teach.tsx` y otros)

| Fase | Qué enseña |
|------|------------|
| V1 | Capas del tablero: alcances de armas, movimiento, carga, Deep Strike, objetivos, zona de amenaza; líneas de visión al pasar el ratón |
| V2 | La datasheet completa de la unidad, con fichas de lo que ya ha hecho este turno |
| V3 | Barra de fases con lo que se puede hacer ahora y recordatorios de mesa (Battle-shock solo como recordatorio) |
| V4 | Sala de Resolución pedagógica: cada paso de la tirada explicado |
| V5 | La Cogitador profesora: preguntas, examen por áreas y archivo de puntos débiles |
| V6 | Final de partida: línea temporal y mapa de calor de la batalla |

Además se añadió la **rendición** para el jugador, el rival y el modo película.

## 4.3 Tutoriales de la Gran Cruzada

- **Tour con foco** (`Tour.tsx`): oscurece la pantalla salvo el elemento que se explica (`data-tour="…"`), lo narra
  con Polly y puede avanzar solo al terminar la frase. Cada paso puede preparar la pantalla (abrir un menú,
  seleccionar un planeta…).
- **Turbotutorial demoníaco** (`TurboTutorial.tsx`): 16 pasos interactivos escritos a mano en los que la Cogitadora
  enseña la Cruzada haciéndolo de verdad; cada paso avanza cuando el jugador lo ha hecho. Al terminarlo
  (`aw-turbo-done`), la asesora pasa al modo breve.
- **Primeros Pasos** (`galaxia/pasos.ts`): diez metas que enseñan cada sistema, cada una con recompensa; se
  comprueban mirando el estado.

## 4.4 Posibles actualizaciones

- **Tutoriales por subsistema nuevo** (rivales D1–D5): un paso del turbotutorial que enseñe el Panel de mando rival,
  la contrainteligencia y cómo cazar una legión enemiga antes de que desembarque.
- **Glosario vivo**: cada término (Lethal Hits, Amenaza, Respeto…) con tooltip y enlace al capítulo de reglas.
- **Modo examen de Cruzada**: la Cogitadora pregunta «¿qué harías?» ante situaciones reales de la campaña.

## 4.5 Ideas nuevas

- **Academia del Caos**: un menú de lecciones cortas (5 minutos) con escenarios preparados y nota final.
- **Repeticiones comentadas**: la Cogitadora comenta una repetición antigua del propio jugador señalando los tres
  momentos decisivos.
- **Tarjetas de estudio** (repetición espaciada) con las reglas que el jugador falla más, sacadas del Archivo.
- **Tutorial para invitados**: una versión de 10 minutos para enseñar a un amigo antes de una partida real.
