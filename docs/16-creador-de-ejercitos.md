# 16 · Creador de ejércitos

## 16.1 Propósito

Hasta diciembre de 2026 cada bando jugaba siempre con el mismo ejército: The Anarchist Wind contra la fuerza fija del
escenario. El creador de ejércitos cambia eso en la partida libre y en el modo película:

- **El jugador** monta sus propias listas del Caos (y listas de Space Marines para el Cogitador) en una pantalla.
- **Circe y el Cogitador** forman su propio ejército con DeepSeek antes de cada película, prueban formaciones
  distintas y aprenden qué listas ganan.
- **La Cruzada no cambia**: juega con el ejército real del jugador y su veteranía (que ahora solo existe allí).

Se hizo en seis fases (A–F), todas del 8 de diciembre de 2026; `TODO.md` en la raíz guarda lo que queda pendiente.

## 16.2 Archivos principales

| Archivo | Papel |
|---------|-------|
| `src/data/catalogo/tipos.ts` | Tipos del catálogo: `Ficha`, `ArmaFicha`, `OpcionEquipo`, `Eleccion`, `Reparto` |
| `src/data/catalogo/raw.ts`, `sm.ts`, `csm.ts` | Datos de Wahapedia 11ª en forma compacta: 25 fichas de Space Marines y 25 de Chaos Space Marines (reglas parafraseadas en español) |
| `src/data/catalogo/catalogo.ts` | Conversor a `Ficha`, `CATALOGO`, `fichasDe`, `validarEquipo`, `equipar` (armas listas para el motor), `costeUnidad`, `etiquetaES` (traduce las opciones de equipo) |
| `src/data/catalogo/listas.ts` | `Lista` y `UnidadLista`, formatos (Incursión 1000 / Strike Force 2000), destacamentos jugables, mejoras, `validarLista`, `puntosLista`, `dpLista`, `LISTAS_BASE` |
| `src/data/catalogo/aleatoria.ts` | Listas aleatorias válidas con semilla (baterías de equilibrio) |
| `src/play/listaBattle.ts` | Convierte una lista en unidades del motor: `ejercitoP` (plantillas amigas al vuelo) y `ejercitoE` (unidades rivales con armas explícitas, líder fundido) |
| `src/play/ArmyBuilder.tsx` | La pantalla del creador |
| `src/play/listasGuardadas.ts` | Listas del jugador en el navegador (`aw-listas-v1`) |
| `src/play/formarEjercito.ts` | Catálogo para la IA, pregunta a DeepSeek, reparación de la propuesta y segunda pasada |
| `scripts/equilibrio.ts` | Batería motor contra motor con listas aleatorias |

## 16.3 El catálogo (fase A)

- Una **ficha** por datasheet: tamaños y puntos, peana, perfil (M, R, Sv, invulnerable, FNP, H, L, CO), palabras
  clave, habilidades que el motor entiende (`DEEP_STRIKE`, `LEADER`, `SUPPORT`…), a quién puede unirse, armas por
  defecto con su **reparto** (todas, sargento, todas menos el sargento, n por cada m) y opciones de equipo.
- Las **opciones** dicen qué armas quitan y cuáles dan, cuántas miniaturas pueden tomarlas, si comparten cupo con
  otras (`group`) y si se elige una arma o se reciben todas (`pick`).
- Las armas con varios perfiles (frag/krak, normal/supercargado) quedan enlazadas con `profileOf`.
- `simId` enlaza 13 fichas con las unidades que ya existían en el simulador, para conservar fotos, nombres de
  crónica y reglas propias.
- Dados nuevos en el motor: D3+2, D3+3, D6+6 y 2D6.

## 16.4 Reglas de construcción (fase B)

`validarLista()` devuelve en español todo lo que impide jugar una lista:

- Puntos por encima del formato.
- Destacamentos desconocidos, repetidos o que el motor aún no juega; con varios, la suma de DP no puede pasar del
  límite (un destacamento solo siempre cabe: Renegade Raiders cuesta 3 DP).
- Tamaños no permitidos y copias de más (3; 6 en línea de batalla y transportes).
- Un Señor de la Guerra, que debe ser personaje.
- Personajes unidos solo a las unidades de su ficha: un LEADER y un SUPPORT como mucho por unidad, y nunca a otro
  personaje.
- Mejoras de los destacamentos elegidos, sin repetir, máximo 3, en personajes que cumplan la restricción
  (o en vehículos, si la mejora es «solo VEHICLE»).
- Equipo legal según `validarEquipo`.

## 16.5 El motor con listas (fase C)

- `BattleConfig.listaP` (tu ejército o el de Circe) y `BattleConfig.listaE` (el del Cogitador, solo en el escenario
  de Space Marines) sustituyen a los ejércitos fijos en `setBattle`.
- Las unidades del simulador que entran con su tamaño y equipo de serie conservan su id; las demás se crean como
  `p_<uid>` / `e_<uid>`.
- Los líderes del Cogitador se funden con su escuadra (`leaderProfile`); los del jugador se unen con `attachedTo`.
- Destacamentos y mejora de Terminator Storm Force del Cogitador salen de su lista; `battle().warlordP` marca tu
  Señor de la Guerra.
- La lista viaja en la configuración: las partidas guardadas y las repeticiones la reconstruyen solas.

## 16.6 La pantalla del creador (fase D)

- **Izquierda:** tus listas (abrir, duplicar, borrar; empezar de cero o copiando tu Anarchist Wind o la lista del
  Cogitador) y el catálogo por roles con buscador.
- **Centro:** destacamentos y unidades: tamaño, Señor de la Guerra, a quién se une, mejora y equipo opción por
  opción.
- **Derecha:** los problemas de la lista y la ficha completa de la unidad seleccionada.
- **Arriba:** barra de puntos y de DP y el estado de la lista.
- En la partida libre eliges tu ejército (de serie o una lista tuya válida) y la del Cogitador (la del escenario, la
  base de 11ª o una lista tuya de Marines). Las listas no válidas salen apagadas y explican qué les falta.

## 16.7 DeepSeek forma su ejército (fase E)

1. Al pulsar «Rodar película», cada IA recibe el catálogo de su facción (unos 30.000 caracteres: fichas, armas,
   opciones, destacamentos y mejoras), las reglas de construcción, su historial de listas con resultados, las listas
   anteriores de la rival, sus lecciones y las **rencillas** de películas anteriores.
2. Contesta un JSON compacto (nombre, destacamentos, unidades con equipo, plan y arenga) en unos 3 segundos.
3. `repararLista()` corrige lo justo (fichas desconocidas, tamaños, equipo ilegal, líderes imposibles, mejoras,
   DP, puntos, Señor de la Guerra).
4. Si hubo arreglos o sobran más de 60 puntos, el «intendente» le devuelve la lista con los problemas y ella la
   corrige (segunda pasada). Si no tiene arreglo o DeepSeek no contesta, juega la lista base.
5. La lista entra en la configuración **antes** de empezar la partida: la grabación la conserva y la repetición es
   idéntica sin volver a preguntar.
6. Al empezar se presentan «El ejército de Circe» y «El ejército del Cogitador» con su plan y su arenga; la película
   se detiene el tiempo justo para leerlas y a que terminen de hablar, y sigue sola (no hay botón «Continuar»).

En la partida libre contra el Cogitador con DeepSeek, una casilla le deja formar su ejército **contra el tuyo**.

## 16.8 Partidas a 2000 y 3000 puntos

- Tres formatos (`FORMATOS` en `listas.ts`): Incursión 1000 (2 DP), Strike Force 2000 (3 DP) y Onslaught 3000
  (4 DP, copias por ficha ×2). Los DP de 2000 y 3000 son del simulador, pendientes de confirmar en 11ª.
- `LISTAS_BASE_FORMATO` / `listaBase(autora, formato)`: tu Anarchist Wind ampliado («Hueste de la Tormenta» a 2000,
  «Cruzada Negra» a 3000) y la Fuerza de Choque Ultramarines a cada tamaño. Son el ejército «de serie» y el respaldo
  cuando DeepSeek no contesta.
- **Partida libre:** selector «Tamaño de la batalla»; a 2000 y 3000 solo hay rival Space Marines (los demás
  escenarios tienen un ejército fijo de 1000) y cada bando juega la lista base de ese tamaño o una del creador.
- **Película:** selector de tamaño en su tarjeta; Circe y el Cogitador forman listas del tamaño elegido.
- **Rival con DeepSeek:** forma su ejército del tamaño de la partida, pensado contra el tuyo.
- Todo se juega en la mesa de 60"×44" (la de Onslaught real es de 90"×44"). A 3000 hay unas 43 unidades en la mesa:
  sin solapes ni miniaturas en muros en las pruebas; algunas cargas no encuentran hueco.
- La Cruzada no cambia: sus legiones de 1000/2000/3000 siguen luchando con el ejército real.

## 16.9 Tono de las IAs en la película

Desde la fase E, Circe y el Cogitador hablan como dos veteranas en la barra de un torneo: informales, deslenguadas y
con cabeza. Cada comentario es **tan informativo como lúdico**: primero la estrategia (objetivo, plan con números,
riesgo, lo que esperan de la rival), luego la sal:

- Maldiciones oscuras y originales, nunca repetidas (Circe, de bruja del Empíreo; el Cogitador, de comisaria de
  cuartel), con apodos que cambian.
- Un improperio sonoro cuando se les tuercen las cosas (bajas, cargas o salvaciones falladas, marcador en contra).
- **Rencillas** (`rencillas()` en `film.ts`): resultados, listas, veredictos, frases y el **rencor** que cada una se
  guardó en las últimas películas, para echárselo en cara.
- Nunca insultos reales ofensivos ni tacos gruesos.

## 16.10 Equilibrio (fase F)

`scripts/equilibrio.ts` juega partidas motor contra motor con listas aleatorias válidas de los dos bandos (y, con
`base`, las listas base con las mismas semillas; el último argumento es el formato). Antes de jugar comprueba que
todas las listas base son válidas. No usa la red ni toca `data/`.

```
node node_modules/jiti/lib/jiti-cli.mjs scripts/equilibrio.ts 1 15 base 2000
```

Resultados del 2026-12-08 (victorias Caos–Marines, sin rendición forzada; misión táctica al azar):

| Formato | Listas aleatorias | VP medios (Caos–Marines) | Listas base |
| --- | --- | --- | --- |
| 1000 | 33–27 (60 partidas) | 26,9–29,6 | 49–11 con la base vieja del Cogitador (935 pts) |
| 1000, base nueva | — | — | 13–7 con Scouts (1000 justos): del 18 % al 35 % para el Cogitador |
| 2000 | 5–3 (8 partidas) | 40,9–37,6 | 4–3, 1 empate |
| 3000 | 3–3 (6 partidas) | 51,8–49,5 | 3–3 |

- **El motor está equilibrado:** con listas al azar, ningún bando domina en ningún formato.
- **El desequilibrio de 1000 estaba en la lista base del Cogitador:** le sobraban 65 puntos. Con 5 Scouts llega a
  1000 justos y gana el doble. Circe sigue algo por delante: su lista está pensada para ganar, la del Cogitador para
  enseñar.
- **Fichas que más ganan cuando están en la lista** (aleatorias de 1000): Maulerfiend 79 %, Terminator Assault
  Squad 77 %, Lord Discordant 77 %, Librarian 71 %. Las que menos: Chaos Bikers 31 %, Vanguard Veterans 33 %,
  Redemptor 35 %.
  Son indicios de cómo juega el motor, no de cómo juega el reglamento: el motor carga mejor de lo que dispara a
  distancia. Las muestras son pequeñas (8–25 partidas por ficha).
- A 2000 y 3000 las muestras son cortas (cada partida de 3000 tarda unos 2 minutos sin interfaz). Para ampliarlas,
  lanza la batería con más semillas.

### Muestras ampliadas (2026-12-12, con BLAST, Deadly Demise y perfiles por daño esperado)

Baterías en paralelo (`scripts/equilibrio.ts`), victorias Caos–Marines:

| Formato | Listas aleatorias | Listas base |
| --- | --- | --- |
| 1000 | 7–11 (18 partidas) | 12–6 |
| 2000 | 9–15 (24 partidas) | 5–19 |
| 3000 | 3–8, 1 empate (12 partidas) | sin medir |

- **A 2000 el motor favorece a los Marines**, y la lista base «Hueste de la Tormenta» pierde 5–19 contra la Fuerza de
  Choque del Cogitador (la medición anterior, 4–3, era una muestra corta). No es una regresión de las reglas nuevas:
  con el código anterior a BLAST/Deadly Demise (a9f0296) las mismas 12 primeras semillas dan 4–8 de base y 6–6 al azar,
  frente a 3–9 y 4–8 ahora.
- **Fichas del Caos que más pierden a 2000** (≥ 8 partidas): Accursed Cultists 17 %, Helbrute 17 %, Raptors 22 %,
  Venomcrawler 25 %, Chaos Bikers 30 %, Defiler 30 %, Cultist Mob 31 %, Master of Possession 31 %. Las que más ganan
  en el bando Marine: Librarian 86 %, Gladiator Lancer 82 %, Ballistus 80 %, Hellblaster 75 %, Assault Intercessors 75 %.
- **Hipótesis (sin comprobar):** los Marines tienen más disparo de largo alcance y vehículos pesados, y las fichas
  baratas de infantería del Caos mueren antes de llegar al combate. Revisa antes el motor que las listas: la base de
  Circe a 2000 puede subirse con vehículos o disparo, pero eso es decisión de diseño.

## 16.11 Posibles actualizaciones

- Atar las reglas fijas de tus unidades de siempre (p. ej. Mark of the Hound) a la mejora elegida en la lista.
- SUPPORT del Cogitador fundidos con su escuadra (hoy van sueltos).
- Elegir perfil al disparar en las armas con varios perfiles de las unidades nuevas.
- Habilidades de ficha sin efecto aún: Stealth, Lone Operative, Scouts, Infiltrators, Fights First, auras.
- Más destacamentos del Caos en el motor; personajes épicos en el catálogo.
- Exportar e importar listas como texto; estadística de listas ganadoras en el registro de películas.

## 16.12 Ideas nuevas

- **Liga de listas:** las listas de Circe, del Cogitador y del jugador compiten en un torneo motor contra motor y se
  publica una clasificación con las fichas más rentables.
- **Draft:** Circe y el Cogitador eligen fichas por turnos de un mismo fondo, viendo lo que coge la otra.
- **Reto del día:** una lista aleatoria (con semilla del día) para jugarla contra el Cogitador.
