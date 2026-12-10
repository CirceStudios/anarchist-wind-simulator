# 12 · Imperios rivales (plan D) y agentes

El objetivo del plan D: que cada caudillo rival tenga **las mismas herramientas que el Rey** (naves, tropas, civiles,
gobierno, ciencia, espías, diplomacia, legiones) y las use con criterio propio. Todo se ejecuta de forma determinista;
DeepSeek solo elige entre acciones legales.

## 12.1 Agentes de las facciones (`galaxia/agentes.ts`)

- **Personalidad por semilla**: agresión, codicia, paranoia, honor, ambición, epíteto, manías y agenda.
- **Rencor y memoria**: sistemas que le quitas, patrullas que hundes, bombas, traiciones, espías capturados.
- **Planes** cada pocos turnos: expandirse, fortificar un paso, incursión, conquista, rearme, caza, ¡Waaagh!,
  traición… DeepSeek elige y escribe la «orden del día». Periodo de gracia hasta el turno 15.
- Los planes de conquista evitan a los socios (`friendsAI`) y prefieren a los enemigos en guerra (`warAI` +2).
- Se pueden **descifrar** con 20 de conocimiento o leer con un espía o un agente capturado.

## 12.2 D1 · Tesoro y Consejo de mando (`galaxia/rivales.ts`)

- Cada facción tiene tesoro, ingresos por sistema, mantenimiento de flota, astilleros e investigación.
- Cada turno su **Consejo de mando** (DeepSeek en el papel del caudillo) elige hasta **3 acciones** de un menú de
  acciones legales con su coste: reclutar guarniciones, botar y reforzar flotas, levantar astilleros, investigar,
  colonizar, ahorrar… Lo decidido tras el turno N se ejecuta al cerrar el N+1.
- **IA local de respaldo** según la personalidad, con rendimientos decrecientes (`RState.recent`) para variar.
- Las acciones secretas (espías, pactos) no salen en el registro visible.

## 12.3 D2 · Flotas reales

- Cada flota rival lleva naves concretas de su facción; el Consejo bota clases y mueve flotas a las fronteras.
- Colonizar exige una **nave colonia** que viaja salto a salto.
- Lo que producen los sistemas lejanos a sus astilleros se acumula allí hasta que un convoy lo recoge.

## 12.4 D3 · Gobierno rival (`galaxia/rivgob.ts`)

- Cada sistema rival tiene **gobernador con lealtad** (nombre por hash).
- Cada imperio tiene una **ley vigente**: tributo, mano dura, pan o propaganda.
- La lealtad baja lejos de la capital, sin guarnición, sin fondos y sobre todo **junto a tus mundos** (contagio
  anarquista, mayor cuanto más Respeto). La tecnología `administracion` da +0,5.
- Por debajo de 20 el sistema **se subleva** (🔥): no paga; si en 10 turnos nadie lo aplaca (oro) o lo aplasta
  (guarnición o flota), se independiza. Por encima de 35 la rebelión acaba. Si linda con tus mundos, los rebeldes te
  abren las puertas: queda libre y sin guarnición.

## 12.5 D4 · Ciencia, espías y diplomacia rival

**Tecnología (`rivtec.ts`):** proyectos de una lista cerrada con nombre propio por facción, uno a la vez, por **tiers
como los tuyos** (Turbotecnología): el Tier II pide 2 de Tier I terminados; el Tier III, 2 de Tier II y nivel
tecnológico 2 (`tecOpen`). Tiempos para partidas de ~250 turnos (6 · 10–11 · 16 turnos) y coste
`(20 + 10 × hechos) × tier`:

| Tier | Proyecto | Efecto |
|------|----------|--------|
| I | Logística | Sus sistemas remotos llegan a 5 saltos en vez de 3 |
| I | Astilleros | Naves un 20 % más baratas |
| I | Administración | +0,5 de lealtad por turno |
| II | Contraespionaje | Tus espías fallan más y caen más en su territorio |
| II | Redes | Sus espías aciertan más |
| II | Fortalezas | Guarniciones que crecen de 2 en 2 |
| II | Legiones | Legiones un 30 % más fuertes |
| III | Armada | Sus flotas pelean con un nivel tecnológico más en combate naval (`navalEdge`) |
| III | Baluarte | Guarnición máxima 10 en vez de 8 (`garrisonMax`) y +1 por recluta |

**Espías contra el Rey (`rivesp.ts`):** misiones de robar fondos, robar tecnología, agitar gobernadores y sabotear
defensas. Contrainteligencia = `0,08 × nivel del Centro + min(0,15; 0,03 × guarnición)`. Un agente capturado confiesa
el plan de su caudillo; si no sabes quién fue, sale «Un agente desconocido».

**Diplomacia entre imperios (`rivdip.ts`):** relaciones guerra / frío / pacto / coalición (al empezar, Imperio y orkos
en guerra). Pactos, coaliciones y paces exigen consentimiento (`consent()`); la guerra se declara sin permiso (edad ≥ 8
y frontera común). Las propuestas recíprocas del mismo turno se aceptan. Coaliciones contra el Rey cuando su poder
supera un umbral (≥10, o ≥30 si entra el Imperio); el socio se une a los ataques. Choques en la frontera. Guerras y
paces son públicas; pactos y coaliciones solo se ven interceptando o con espías.

## 12.6 D5 · Legiones rivales (`rivleg.ts`) y Panel de mando (`rivmando.ts`, `MandoRivalPanel.tsx`)

- Acciones: **legión** (14, recluta regimientos imperiales, cadres t'au o bandas orkas), **asalto** (3) y
  **guarnecer**.
- Poder `(4 + nivel) × 1,3 con Legiones × 1,15 si son orkos`. Mantenimiento 6 por punto de poder y tope por imperio.
- Necesitan una **escolta** (la patrulla de guerra ociosa más cercana a 5 saltos o menos); juntas viajan al objetivo.
- Objetivos legales: nunca la capital del Rey; sistemas libres con guarnición; rivales en guerra (no su capital);
  los del Rey solo si no hay paz.
- Al llegar esperan **un turno en órbita** con aviso; si no hay flota tuya, desembarcan y combaten. Si ganan, el sistema
  es suyo y la legión queda de guarnición. Si hundes la escolta, la legión se hunde con ella.
- Acuartelada, refuerza la defensa también contra tus asaltos en el tablero.
- **Panel de mando rival:** pestañas por facción con Consejo, Tesoro, Gobierno, Ciencia, Sombras, Diplomacia y
  Ejército. Exacto con una nave espía en su territorio; si no, solo lo visible y público.

## 12.7 Verificación hecha

Simulaciones de 40–60 turnos con la API interceptada y prueba de legiones en tres variantes: sin defensas conquistan,
con búnkeres se les rechaza y si se hunde la escolta la legión se pierde.

## 12.8 Pendiente y posibles actualizaciones

- **Probar el Consejo DeepSeek real** con el menú ampliado (solo se ha simulado la IA local).
- **Equilibrio:** un Rey pasivo tiende a sufrir coaliciones; afinar umbrales y dar al jugador herramientas para
  romperlas (sobornar a un socio, filtrar un pacto).
- **Rivales que usan el Empíreo** (revelaciones propias) y megaproyectos propios (un Titán imperial, una Gran Gargant).
- **Batallas rival contra rival visibles** como combates navales y terrestres reproducibles.

## 12.9 Ideas nuevas

- **Guerra civil imperial**: si el Imperio pierde muchos sistemas, un gobernador se proclama señor y nace un cuarto
  imperio.
- **Caudillos que mueren y heredan**: un caudillo derrotado es sustituido por otro con personalidad distinta (y rencor
  heredado).
- **Mensajes privados entre caudillos** que el jugador puede leer con espías: chats DeepSeek reales entre IAs.
- **Waaagh! migratorio**: los orkos con mucho poder lanzan una marea que cruza la galaxia arrasando a todos.
- **Diplomacia T'au del Bien Supremo**: los t'au intentan «convertir» tus mundos con propaganda, un espejo de tu
  contagio anarquista.
