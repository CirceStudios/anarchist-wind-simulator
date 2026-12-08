# 02 · Partida libre: el motor de reglas

## 2.1 Propósito

La partida libre es el corazón táctico: una batalla de 40k a 5 rondas sobre un mapa oficial de 44" × 60", con
The Anarchist Wind contra uno de los ejércitos rivales. Sirve para aprender, para la Cruzada (cada asalto y abordaje
se juega aquí) y como escenario del modo película.

## 2.2 Archivos principales

| Archivo | Papel |
|---------|-------|
| `src/play/game.ts` (1.213 l.) | Estado de la partida y geometría: distancias borde a borde, línea de visión a través de ruinas, cobertura, objetivos, zona de amenaza de 1", fases (`PHASE_NAME`), rondas (`ROUNDS`) |
| `src/play/flow.ts` (3.251 l.) | El desarrollo de la partida como **generadores**: cada `yield` es un momento que la interfaz enseña (una tirada, una pregunta, un clic). El turno rival, las decisiones a mitad de acción y los combates se leen como una secuencia |
| `src/play/PlayMode.tsx` (2.491 l.) | La pantalla de juego: tablero, barras, paneles, carga de la configuración (`loadConfig`) y respuesta a los pasos del generador |
| `src/play/battle.ts` | `BattleConfig`: ejército rival, mapa, equipo (`LOADOUT_OPTIONS`), plantillas amigas, banderas de reglas, etiqueta de batalla de Cruzada |
| `src/play/session.ts` | Sesión con deshacer, guardado y repetición (semilla + configuración + decisiones) |
| `src/play/missions.ts` (1.511 l.) | Mazo 2025 (Chapter Approved): primarias, secundarias tácticas/fijas, cartas de giro y Challenger |
| `src/play/smStrats.ts` | Estratagemas de destacamento de los Space Marines que el rival sabe usar |
| `src/play/StratagemMenu.tsx` | Menú de estratagemas propias, con «Usar ahora» y «Preparar» |
| `src/play/ResolutionRoom.tsx` | Sala de Resolución a pantalla completa |
| `src/tutorial/dice.ts`, `src/tutorial/odds.ts` | Tiradas reales explicables y probabilidades exactas sin dados |
| `src/data/codex11.ts` | Códice de 11ª edición de las dos facciones (perfiles, doctrinas, destacamentos) |
| `src/data/officialMaps.ts`, `scenarios.ts`, `crusadeMaps.ts` | Mapas oficiales simétricos, terreno y objetivos; mapas asimétricos de abordaje y asedio |
| `src/data/anarchistWindArmy.ts`, `wargear.ts`, `siegeLegion.ts` | Ejército del jugador, equipo y la legión de asedio comprable en la Cruzada |
| `src/data/catalogo/`, `src/play/listaBattle.ts` | Creador de ejércitos: catálogo de 11ª y listas que sustituyen a los ejércitos fijos (ver capítulo 16) |

## 2.3 Ciclo de la partida

1. **Configuración**: ejército rival (Space Marines, orkos, necrones, tiránidos, piratas del vacío… hasta 10+
   escenarios), mapa (5 oficiales + mapas de Cruzada), dificultad, cerebro del rival (motor clásico o DeepSeek),
   equipo del Lord Discordant, misión. Desde la fase D del creador de ejércitos, también tu lista (de serie o una
   montada en el creador) y la del Cogitador (capítulo 16).
2. **Despliegue**: el jugador coloca sus unidades en su zona y decide qué va a la Reserva (Deep Strike).
3. **Rondas 1–5**, cada una con turno propio y turno rival. Fases: Mando → Movimiento → Disparo → Carga → Combate.
   - Mando: puntos de mando (PM), Pacto Oscuro y estratagemas de inicio.
   - Movimiento: normal, avance, retirada; reservas al final (Rapid Ingress del rival).
   - Disparo: blancos visibles en alcance; cada miniatura mide su propio alcance, así que de un arma solo disparan
     las copias cuyos portadores llegan al blanco. Big Guns Never Tire: vehículos y monstruos disparan trabados con
     −1; las pistolas (Close-quarters) disparan trabadas sin penalización.
   - Carga: 2D6 contra la distancia; Overwatch donde procede.
   - Combate: Fights First, alternancia, consolidación.
4. **Puntuación** de primarias y secundarias al final de cada ronda según la carta.
5. **Final**: ganador por puntos, análisis del Cogitador (3 lecciones), línea temporal y mapa de calor (V6), fama en
   la crónica, y en la Cruzada el resultado vuelve a la galaxia.

## 2.4 Reglas implementadas destacadas

- Precision contra líderes, Melta, plasma sobrecargado (Hazardous), Lethal Hits, Sustained Hits, Devastating Wounds,
  Anti-X, Lance, Rapid Fire, Blast, Torrent, cobertura, invulnerables y Feel No Pain.
- Epic Challenge, Scour and Seize, Counter-Offensive, Rapid Ingress, Trophy Taker, Command Re-roll, Unfailingly
  Obdurate, Warpcharged Engines, Opportunistic Raiders, Granadas, Reavers' Haste.
- Pacto Oscuro antes de atacar (Lethal o Sustained a cambio de una prueba de Liderazgo con mortales si falla).
- Reglas del ejército real del jugador, detrás de banderas para no romper repeticiones antiguas:
  - `termBolters`: Chaos Terminators con 4 combi-bolters y un Reaper autocannon;
  - Despoilers: los Terminators repiten todos los impactos si hacen Pacto;
  - `legionHits`: Legionaries repiten los 1 al impactar, o todo si el blanco está en un objetivo;
  - `stickyCultists`: solo los Cultists dejan objetivos marcados;
  - Possessed: Unholy Bloodshed (Devastating Wounds, una vez por partida) combinable con Lethal o Sustained.
- Códice 11ª (`cfg.codex11`): perfiles actualizados, Combat Doctrines del rival y destacamentos elegidos por el
  Cogitador (2 DP en Incursión), como Terminator Storm Force.

- Visión y coberturas (`cfg.coverLOS`): cualquier cobertura (ruinas, muros, barricadas, contenedores) entre dos
  miniaturas tapa la visión. Solo se ve a través de una pieza si una de las dos tiene la peana en ella (encima o a
  medio pulgado como mucho, `COVER_TOUCH`). Lo que se esconde detrás sin tocarla no se ve ni recibe disparos; para
  disparar por encima de una barricada hay que pegarse a ella, y entonces también te ven. Las IAs reciben la regla
  (`VISION_COBERTURAS`).
- Despliegue (`cfg.deployGap`): 1" libre entre unidades amigas, para que ninguna se cuele entre las miniaturas de
  otra.
- Orientación: el tablero dibuja NORTE (arriba), SUR (abajo), OESTE (izquierda) y ESTE (derecha). Las IAs reciben
  la misma convención (`ORIENTACION`) y el `rumbo` de cada unidad.

**No implementado (a propósito, de momento):** Battle-shock (se muestra como recordatorio), movimientos de reacción,
«combatir al morir».

## 2.5 Misiones (mazo 2025)

- **Primarias:** Take and Hold, A Tempting Target, Display of Might, Defend Stronghold, Extend Battle Lines,
  Overwhelming Force, entre otras (8 en total).
- **Secundarias (19):** Bloodlust, High Octane, Lords of War, Martial Pride, Night Fighting, Point Blank, Rapid
  Escalation, Attrition, Dug In, Establish Comms, Focused Effort, Over the Line, Secure Extraction Zone, Self
  Preservation, Sow Chaos, Zone Defence… tácticas (se roban y descartan) o fijas, con sus acciones.
- Cartas de giro (Twist) y Challenger: programadas pero desactivadas.

## 2.6 Determinismo y sesión

- Dados con semilla. Una partida es *semilla + configuración + decisiones*.
- **Deshacer** reconstruye desde cero repitiendo todas las decisiones menos la última.
- **Repetir** reproduce las decisiones. Las respuestas de DeepSeek (modo rival o película) son decisiones registradas.
- Toda capa didáctica (Sala, odds, profesora, capas del tablero, micrófonos `tap.ts`) **solo lee**.
- Verificación de cambios de reglas: comparar el *digest* de partidas guardadas con el código viejo y el nuevo.

## 2.7 La Sala de Resolución

Pantalla completa para cada tirada (disparo, combate, carga, pactos): a la izquierda el atacante y su arma, en el
centro la simulación arma por arma con los resultados en grande, a la derecha el defensor y su salvación. Los
números esperados salen de `odds.ts` (exactos: distribución discreta de impactos, heridas, salvaciones y reparto
del daño miniatura a miniatura, con el sobrante que se pierde y las mortales que pasan). Velocidad cinemática por
defecto, con conmutador recordado. Muestra el FP efectivo y si el blanco está en alcance de un marcador.

## 2.8 IA rival clásica

`src/engine/opponentAi.ts` y el flujo rival en `flow.ts`: puntúa movimientos hacia objetivos, blancos por daño
esperado y cargas por probabilidad. Tres dificultades. Cada rival tiene su comandante por radio y su regla.

## 2.9 Posibles actualizaciones

- **Battle-shock real** tras bandera `cfg.shock`: pruebas al quedar por debajo de media fuerza, pérdida de control
  de objetivos y de estratagemas.
- **Activar Twist y Challenger** con un selector en la configuración.
- **Movimientos de reacción** (Heroic Intervention, Fire Overwatch completo) y «combatir al morir».
- **Más facciones jugables por el jugador** (Space Marines, orkos) reutilizando `codex11.ts`.
- **Terreno destruible y alturas** (ruinas de varios pisos con bonus de visión).
- **Editor de mapas**: colocar piezas con arrastrar y soltar y guardar escenarios propios.
- **Partir `flow.ts`** por fases (`flow/mando.ts`, `flow/disparo.ts`…) para que sea más fácil de mantener.

## 2.10 Ideas nuevas

- **Modo «¿y si…?»**: en cualquier punto de una repetición, bifurcar y jugar desde ahí con otra decisión.
- **Retos diarios por semilla**: la misma situación táctica para todos los días, con récord personal.
- **Puzzles tácticos**: «mata al Captain en este turno con 2 PM»; la Sala enseña la solución óptima calculada.
- **Asistente de lista de ejército** con puntos oficiales y comparativa de daño esperado contra cada rival.
- **Exportar la batalla a un informe ilustrado** (mapa por ronda, bajas, momentos clave) en PDF.
