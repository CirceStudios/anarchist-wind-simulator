# 08 · Guerra terrestre, guarniciones y legiones

## 8.1 Guarnición y defensas (`galaxia/guerra.ts`)

- Defensas de un mundo: **búnkeres**, **misiles antiaéreos**, **escudo planetario**, **campos de minas** y la
  **batería orbital** de Obras. `defenseOf` suma todo.
- Cuanta más defensa, más difícil es saquear o conquistar el mundo y más se desgastan los asediadores.
- La guarnición se lee siempre con `garrisonOf` (el estado solo guarda las cambiadas).

## 8.2 Legiones del Rey

- Listas de ejército de **1.000, 2.000 o 3.000 puntos** con reglas de 40k: puntos por datasheet y tamaño de escuadra,
  opciones de armas, regla de tres y un Señor de la Guerra. Catálogo `SHEETS`, cada datasheet con hueco para su foto
  (`public/unidades/<clave>.jpg`).
- Se reclutan en Roca Negra, se embarcan en transportes, desembarcan como guarnición o asaltan.
- Las unidades de la legión real (las del tablero) van a la batalla; el resto pesa en la guarnición y en el poder.
- La **legión de asedio de Circe** (`siegeLegion.ts`): unidades nuevas compradas en el comercio de la Cruzada que solo
  entran en batallas de Cruzada.
- Interfaz: `GuerraPanel.tsx` (creador de legiones con fotos, embarque, taller, resumen de guarniciones).
- **🎖 Legión de élite** (Legión de Hierro, Guerra III): un botón en la ficha de la legión la nombra (solo una). Sus
  veteranos ganan el doble de experiencia, tanto en las batallas jugadas (`XP_MULT` de `veteranos.ts`) como en las
  resueltas al instante.
- **🏴 Guerrilla** (Doctrina Guerrillera, ⭐ Guerra II, `insurgencia.ts`): un mundo tuyo que cae en manos de un rival
  resiste 25 turnos: −1 de guarnición invasora por turno y una tirada de alzarse (35 % entre la guarnición) que lo
  devuelve a la Anarquía.
- **✊ Revolución** (Anarquía Galáctica, Gobierno III): cada 5 turnos, un sistema libre sin piratas junto a un sector
  tuyo con moral 4+ tiene un 30 % de unirse solo.

## 8.3 Batallas de la Cruzada (`galaxia/batallas.ts`)

- **Asalto planetario:** una flota con escuadras en un sistema con guarnición (y la órbita dominada si hay defensas
  orbitales) desembarca. Si ganas un sistema de otra facción, es tuyo. Si limpias un **nido pirata** (sistema libre con
  guarnición), queda libre y sin guarnición: hay que levantar un puesto de avanzada o colonizarlo para hacerlo tuyo.
- **Abordaje:** ver capítulo 7.
- Fuerza del defensor: `assaultForce = garrisonOf + legionGarrison` (incluye legiones rivales acuarteladas).
- Modo a elegir: jugar, 2 contra 2 con Circe, película o al instante. `BattleConfig.crusade` lleva la etiqueta y el
  resultado vuelve a la galaxia.

## 8.4 Veteranos (`veteranos.ts`, `vetFx.ts`, `Legion.tsx`, `chronicle.ts`)

- **Solo cuenta en la Cruzada**: en las escaramuzas y películas las unidades usan sus perfiles de serie y no ganan ni pierden veteranía (`resolveBattle` solo actúa sobre la batalla de Cruzada pendiente; la pantalla de resultado de escaramuza no muestra ascensos).
- Cada unidad gana experiencia, sube de rango y recibe la **Marca** de un dios y mejoras de un árbol de cuatro ramas.
- Las unidades caen en batalla y se recuerdan en **los Caídos**; a cambio de mucha disformidad pueden volver… con
  una secuela.
- Los efectos llegan al motor por `BattleConfig.vets` (unidad → claves), así las repeticiones siguen idénticas.
- Nombres de crónica del jugador: Vhorrak el Discordante, Sathrax el Poseído, Kael Cortacabezas…

## 8.5 Posibles actualizaciones

- **Asedios de varios turnos**: trincheras, bombardeo orbital previo que reduce defensas, hambre de la guarnición.
- **Batallas al instante más ricas**: un informe de bajas por unidad y momentos clave generados por el motor rápido.
- **Legiones aliadas**: pedir a la Llama Negra un destacamento para un asalto.
- **Cuarteles especializados** (Terminators, Possessed, artillería) con descuento por tipo.

## 8.6 Ideas nuevas

- **Campañas planetarias**: un mundo grande se conquista en 2–3 batallas encadenadas (órbita, ciudad, palacio), con
  mapas de `crusadeMaps.ts` y bajas que persisten.
- **Guerrilla anarquista**: en mundos rivales con lealtad baja puedes armar milicias que hostigan la guarnición
  antes del asalto.
- **Rendición negociada**: con mucho Respeto, el gobernador rival ofrece rendirse por oro antes de la batalla.
- **Héroes de la legión con personalidad**: cada veterano de rango alto tiene una frase y una manía generadas por
  DeepSeek, y opina en el Consejo.
