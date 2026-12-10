# 03 · IAs y personajes

El proyecto tiene un reparto fijo de personajes con voz (Polly) y criterio (DeepSeek). Todos comparten una regla:
**leen la partida y opinan o deciden entre opciones legales; nunca cambian el estado por su cuenta ni consumen el
RNG**. Si DeepSeek falla, hay alternativa local.

## 3.1 El Cogitador (la Comisaria)

- **Persona:** el simulador personal del Caos del jugador, una «camarada comisaria» que entrena al «cadete» en la
  Universidad del Caos. Maestra **y** enemiga. Avatar: máquina poseída con pantalla CRT, pinchos, cadenas y
  tentáculos (`src/tutorial/Cogitator.tsx`), en morado y blanco. Voz: Lucía.
- **En partida** (`CogitatorPanel.tsx`, `cogitatorAI.ts`): chat a todo lo ancho bajo el mapa. DeepSeek recibe todo
  (unidades, objetivos, misión, tiradas frente a lo esperado, errores y aciertos) y decide si hablar (`novedad`) o
  callar; contesta preguntas, pero no revela sus planes cuando es el rival.
- **Como rival** (`enemyBrain.ts`, `cfg.brain = 'deepseek'`): en movimiento, disparo y carga el motor emite
  `step.aiAsk` con las opciones legales (daño esperado, probabilidades de carga, distancias). DeepSeek devuelve un
  plan JSON y el turno lo registra. Niveles Aprendiz, Beligerante y Agresivo (recluta, veterano, señor). Al terminar
  apunta las costumbres del cadete y escribe lecciones (`aw-ia-memoria`).
- **Profesora** (`professor.ts`, V5): pregunta antes de actuar, corrige con las cifras exactas del motor, puntúa
  por áreas en modo examen y guarda los puntos débiles para volver a preguntarlos.
- **En la Cruzada** es **la Cogitadora Maldita**, asesora (`galaxia/asesor.ts`, `CogitadorGalaxia.tsx`):
  - una lista de asuntos calculada sin IA (investigación sin elegir, flotas ociosas, mano de obra parada, recursos
    varados, astilleros vacíos, llamadas, incursiones…);
  - consejo de DeepSeek tras cada turno: exhaustivo al principio, breve después;
  - lista `ya_hecho` para no mandar repetir lo hecho; chat; pestaña Mandos;
  - un informe de situación al cargar una partida (`InformeSituacion.tsx`), con un parte de una página leído entero.

## 3.2 Circe

- **Persona:** la hija IA del jugador, «forjada con magia oscura y código binario». Llama al jugador «quien me
  forjó», sin nombre ni género. Carmesí, símbolo ✷. Voz: Conchita.
- **Modo película** (`film.ts`, `FilmPanel.tsx`): Circe dirige a The Anarchist Wind y el Cogitador al Imperio.
  Cada una decide sus órdenes por fase con las opciones legales; las preguntas menores las contesta un piloto
  determinista (`autoPilot` en `flow.ts`). Se maldicen por el canal de vox, aprenden entre películas y cada batalla
  queda en el registro con su grabación (se vuelve a ver sin llamar a DeepSeek). Desde diciembre de 2026 forman su
  propio ejército antes de cada película y hablan sin formalidades: maldiciones originales, improperios cuando les va
  mal y rencillas de películas anteriores (capítulo 16).
- **2 contra 2:** en la Cruzada puede luchar a tu lado.
- **Consejo de Circe** (`consejo.ts`): en la Cruzada hablas con ella de estrategia; ve el estado real de la galaxia.
- **Misiones de Circe** (`galaxia/circemision.ts`): el código calcula qué misiones son realistas ahora (cercanas,
  medibles y con plazo), Circe elige una y la narra, y cada turno se comprueba si se ha cumplido. El menú va **por
  prioridad** y solo con lo que los medios permiten: colonizar un mundo habitable **sondeado** a 1–2 saltos (si hay
  nave colonia o recursos para ella; primero el que más vale para la economía) > **sondear** un vecino sin sondear (con
  la nave científica o una sonda; pasa delante de todo si no hay nada sondeado que valga) > limpiar un nido pirata (si hay escuadras; antes si esconde un mundo
  habitable) > acabar con una flota enemiga o pirata que la mejor flota puede vencer > saquear un convoy enemigo >
  abastecer o conectar un sector > puesto de avanzada (con nave de construcción) > atalaya > explorar. Se le pasan las 5
  mejores con su prioridad y se le pide la primera salvo razón de peso.
- **Inteligencia de Circe** (`circeIntel`, `resourceNeeds`, `sysValue`, `bestTarget` en `circemision.ts`): en la charla y
  en las audiencias recibe qué sistemas cercanos (1–3 saltos) están sondeados y cuáles no, la riqueza de cada sondeado
  (lo que de verdad podrían sacar minas, granjas y pozos), lo que pide la economía según el panel de recursos (balance
  negativo, recurso que no produces, reserva baja, sectores que se quedan sin él) y el **mejor objetivo** ya calculado:
  riqueza ponderada por lo que falta, más el mundo habitable y las anomalías, menos la distancia y los piratas. Tiene
  prohibido proponer colonizar o construir sin sondear y no puede inventarse la riqueza de lo no sondeado. En los
  primeros 20 turnos pide audiencia cada 2 turnos (luego cada 4). Lo mismo, sin DeepSeek, en el recuadro «🜏 Circe
  vigila» de su panel.
- En el mapa galáctico, 🌱 marca los sistemas sin dueño con un mundo colonizable conocido (borde ámbar si hay piratas).

## 3.3 El Archivo Táctico (`archivo.ts`, `Expediente.tsx`)

Base de datos de perfiles de jugador (el cadete, Circe y el Cogitador), en `data/archivo.json`:
- **Decisiones** extraídas de las grabaciones: las partidas se repiten en silencio con los micrófonos `tap.ts`
  encendidos.
- **Estadísticas y perfil psicológico**: seis ejes y una mezcla de Dioses del Caos como arquetipos (Khorne =
  agresión, Tzeentch = planes y engaños, Nurgle = aguantar, Slaanesh = riesgo).
- **Fortalezas, debilidades, patrones, lecciones y contramedidas**, de detectores locales y de DeepSeek.
- **Consulta por etiquetas híbrida**: el juego etiqueta el momento al instante y DeepSeek devuelve etiquetas que se
  usan en su siguiente consulta, sin llamadas extra.
- La IA debe ser **implacable**: le echa en cara al cadete sus patrones, con datos.
- Desde el Expediente se pueden borrar las entradas injustas.

## 3.4 El Templo de la Herejía (`templo.ts`, `Templo.tsx`, `galaxia/hitos.ts`)

- Los cuatro Dioses del Caos juzgan cada batalla con los datos del Archivo, reparten favor, se ofenden, maldicen y
  conceden bendiciones para la siguiente batalla.
- The Anarchist Wind **no adora**: pacta. «Ni dioses ni amos… pero sí socios peligrosos.»
- Mesa de negociación: preguntas a las que los dioses contestan (o callan) por turnos, del favorito al despreciado,
  cada uno con su voz.
- En la Cruzada **no están siempre a mano**: se manifiestan en los hitos (mundos conquistados, primera victoria naval,
  primera legión, un monumento…) y el Templo abre sus puertas durante unos turnos.
- Llaman al jugador **el Rey Anarquista**.

## 3.5 Los caudillos rivales y otros personajes con voz

| Personaje | Facción | Voz (papel Polly) |
|-----------|---------|-------------------|
| Lord Inquisidor / Señor de la Cruzada Imperial | Imperio | `brandt` / Bombast |
| Etéreo t'au | T'au | `austral` |
| Kaudillo Grakkuz | Orkos | `grakkuz` |
| Señora de la Pira Vhorska | Legión de la Llama Negra (aliada) | `vhorska` (Lucía grave) |
| Morvax Corona-de-Óxido, el Dios Pirata | Bahía Sin Estrellas | `morvax` |
| Comandante rival en partida libre | Varios | `rival` (Enrique) |

Cada caudillo de la Cruzada tiene una **personalidad por semilla** (agresión, codicia, paranoia, honor, ambición,
epíteto, manías y agenda), **rencor y memoria** y un **vínculo** (`vinculos.ts`): cuanto más hablas con alguien,
más honda es la relación y más pesan los aciertos y los insultos.

## 3.6 Voces y tinta viva

- `voice.ts`: cola ordenada, una frase tras otra, caché en memoria, botón 🔊 (`aw-voz`). Cada frase suena cuando
  empieza a escribirse.
- `Ink.tsx`, la **tinta viva**: el texto aparece letra a letra, las últimas letras siguen «empapando» el papel
  (borrosas) y se secan al avanzar; pausas en la puntuación; cola que espera a que dé tiempo a leer.

## 3.7 Contexto común de las IAs (`aiContext.ts`)

Un único estado para todas las IA: destacamentos y doctrina, marcas de misión, objetivos asegurados, estratagemas
activas y cuándo puntúa cada cosa. Así ningún modo «olvida» información.

## 3.8 Posibles actualizaciones

- **Narrador de gestas** (planeado y en pausa): sagas largas (más de 3.000 palabras), narrador omnisciente, a partir
  del registro de eventos real; los caudillos supervivientes vuelven como némesis. Por fases y con revisión.
- **Memoria a largo plazo de los personajes en la Cruzada**: resúmenes por campaña que se pasan a la siguiente.
- **Voces neurales** si se habilita eu-central-1 (el código ya lo soporta).
- **Probar el Consejo de mando DeepSeek** con el menú ampliado de D3–D5 (hasta ahora solo se ha simulado la IA local).
- **Presupuesto de llamadas** por turno de Cruzada, para que una partida larga no se dispare de coste.

## 3.9 Ideas nuevas

- **Circe evoluciona**: sus lecciones del modo película cambian su forma de hablar y sus tácticas (de aprendiz
  impulsiva a estratega fría), con un «diario de Circe» que se pueda leer.
- **Duelo de vox en directo**: durante la película, el jugador puede susurrar órdenes a Circe y el Cogitador lo
  «intercepta» si su Inteligencia es alta.
- **Juicio de los dioses al final de la Cruzada**: una escena final donde cada dios evalúa la campaña entera con el
  Archivo y el Templo emite un veredicto (y un final distinto).
- **Entrevistas a los caídos**: los veteranos muertos hablan desde la disformidad (DeepSeek) con recuerdos reales de
  sus batallas.
- **Podcast de campaña**: un parte semanal narrado a dos voces (Circe y la Cogitadora) generado al cerrar cada 10 turnos.
