# The Anarchist Wind · Simulador de Warhammer 40.000 y Gran Cruzada

Juego personal con dos almas:

1. **Un simulador de mesa de Warhammer 40.000** (11ª edición) para aprender a jugar con **The Anarchist Wind**: Chaos Space Marines del destacamento Renegade Raiders, liderados en la ficción por **el Rey Anarquista** (el jugador). Tiene tutorial, escaramuzas contra IA, IA contra IA y una sala que explica cada tirada con probabilidades exactas.
2. **La Gran Cruzada**, un juego de estrategia galáctica por turnos (4X) construido encima: unos 270 sistemas solares generados por semilla, economía, logística, flotas, combate naval, política, ciencia, diplomacia, espionaje y tres imperios rivales gobernados por IAs con personalidad. Las batallas terrestres de la campaña se juegan en el simulador.

El tono es grimdark con un giro propio: los anarquistas del Caos **no adoran a nadie**. Pactan con los dioses como socios peligrosos y liberan mundos para que sus pueblos decidan.

Los personajes hablan con **DeepSeek** (texto) y **ElevenLabs** (voz, con Amazon Polly de respaldo). Todo es opcional: sin claves, el juego usa IA local y va en silencio. El juego está en **español e inglés**.

> La especificación completa está en [`docs/`](docs/00-INDICE.md) (16 capítulos). Este README es el resumen.

---

## Menú inicial

| Opción | Qué es |
|---|---|
| **✚ Nueva Cruzada** | Empieza una campaña galáctica nueva (con su nombre y su semilla). Hay varias ranuras de guardado. |
| **🌌 Continuar Cruzada** | Retoma la campaña activa. |
| **⚔ Escaramuza** | Una batalla suelta contra el ejército que elijas, con tu lista o una montada en el creador. |
| **🎓 Tutorial del Cogitador** | Aprende Warhammer 40.000 y tu ejército sobre una partida real, con DeepSeek y voces. |

Arriba a la derecha se cambia el idioma (Español / English).

---

## 1. El simulador de batallas

Batalla de 5 rondas sobre un tablero de 44" × 60", con The Anarchist Wind contra uno de los ejércitos rivales. Detalle: [capítulo 02](docs/02-partida-libre-motor.md).

**Ejércitos rivales:** Space Marines, Orks, Astra Militarum, Adeptus Custodes, Tyranids, Necrons, Aeldari, T'au Empire, Death Guard, Piratas del Vacío… Cada uno tiene su comandante con regla de ejército (Oath of Moment y equivalentes) y su estratagema defensiva.

**Mapas:** los 5 despliegues oficiales (Dawn of War, Hammer and Anvil, Search and Destroy, Crucible of Battle, Sweeping Engagement) con 12 ruinas y objetivos, más mapas asimétricos de abordaje y asedio para la Cruzada.

**Desarrollo:**
- Despliegue en tu zona y declaración de Reservas (Deep Strike).
- Fases de cada turno: Mando → Movimiento → Disparo → Carga → Combate.
- Mando: puntos de mando, Pacto Oscuro y estratagemas de inicio de turno.
- Movimiento normal, avance y retirada; halo de movimiento legal en el tablero; Rapid Ingress.
- Disparo con línea de visión a través de ruinas, cobertura y alcance medido por miniatura: de un arma solo disparan las copias cuyos portadores llegan al blanco.
- Carga a 2D6 y combate con contraataque; Fights First, Epic Challenge.
- Misiones del mazo 2025 (Chapter Approved): 8 primarias y 19 secundarias, tácticas o fijas, con sus acciones.

**Reglas implementadas destacadas:** Códice de 11ª de las dos facciones (perfiles de Wahapedia, Pacto Oscuro, Combat Doctrines, destacamentos), Precision, Melta, plasma supercargado (Hazardous), Lance, Devastating Wounds, Feel No Pain, Scour and Seize, Counter-Offensive, Trophy Taker, unidades con líder (cada miniatura golpea por separado), repeticiones de Despoilers, Warp-sighted Butcher y Veterans of the Long War.

**Estratagemas:** menú con todas las del destacamento, su momento y su estado. «Usar ahora» cuando la partida lo permite y «Preparar» para que se gaste sola al llegar su momento (Command Re-roll, Unfailingly Obdurate, Warpcharged Engines, Opportunistic Raiders…).

**Sala de Resolución:** cada tirada a pantalla completa con la secuencia Pacto → Impactar → Herir → Salvar → Daño, el FP efectivo, la probabilidad esperada y los modificadores aplicados. Las **repeticiones** se ven: los dados originales se tachan y aparece una fila «↻ Repetición» con los dados nuevos y el motivo.

**Determinismo:** cada partida es *semilla + configuración + decisiones*. Por eso se puede deshacer, reanudar y ver repeticiones exactas sin grabar vídeo. Las decisiones de DeepSeek que cambian la partida se registran, así que repetir no vuelve a preguntarle.

**Ritmo:** los pasos sin decisión avanzan solos; solo se para cuando tienes que elegir algo.

**Rendición:** puedes retirarte a tiempo para salvar unidades; cuenta como derrota.

### Rivales y cerebros
- **Motor clásico:** IA local por reglas, con tres dificultades.
- **El Cogitador (DeepSeek):** tu comisaria, maestra y enemiga dirige al rival. Elige entre las opciones legales que calcula el motor (daño esperado, probabilidades de carga, distancias) y te explica cada jugada. Niveles Aprendiz, Beligerante y Agresivo. Al acabar apunta tus costumbres y escribe lecciones para la siguiente partida.

### 🎬 Modo película (IA contra IA)
**Circe**, la hija IA del Rey forjada con magia oscura y código binario, dirige a The Anarchist Wind; **el Cogitador** dirige al Imperio. Cada una forma su ejército con DeepSeek, decide sus órdenes por fase, maldice a la otra por el **canal de vox** y aprende entre películas. Cada batalla queda en el **registro** para volver a verla sin llamar a DeepSeek.

### Creador de ejércitos
Detalle: [capítulo 16](docs/16-creador-de-ejercitos.md).
- Catálogo de 11ª con 25 fichas de Chaos Space Marines y 25 de Space Marines: tamaños, puntos, peanas, perfiles, habilidades, líderes y opciones de equipo.
- Reglas de construcción: formatos Incursión (1000), Strike Force (2000) y Onslaught (3000), destacamentos, mejoras, regla de tres y Señor de la Guerra.
- Listas guardadas en el navegador, listas aleatorias válidas y **DeepSeek forma su propio ejército** para el Cogitador y para Circe.

### Tutorial y enseñanza
Detalle: [capítulo 04](docs/04-tutorial-y-ensenanza.md).
- Tutorial guiado por el Cogitador sobre una partida en vivo con dados reales: el ejército, sus sinergias y las estratagemas.
- Serie de enseñanza visual (V1–V6): líneas de visión, alcances, cargas y combates explicados sobre el tablero.
- Tour con foco en cada parte de la pantalla, preguntas libres al Cogitador y presentación de cada unidad.

---

## 2. La Gran Cruzada

Estrategia galáctica por turnos. El Rey empieza en un sector aislado con su capital, **Roca Negra**, y crece entre tres imperios (Imperio, T'au y orkos), una aliada (la Legión de la Llama Negra), piratas y la **Zona Muerta**. Detalle: capítulos [05](docs/05-gran-cruzada-galaxia.md) a [12](docs/12-imperios-rivales.md).

### Galaxia y turno
- **Generada por semilla:** la misma semilla da siempre la misma galaxia. Unos 270 sistemas que solo nacen donde la imagen de fondo tiene estrellas, en 13 sectores unidos por pasos estratégicos.
- Cada sistema es único: estrella, planetas, cinturones, estaciones y anomalías, cada uno con riqueza mineral, agua, oro, diamantes, habitabilidad, estabilidad y corrupción disforme.
- **Niebla de guerra** y **sondas**; rutas con **alarma** y **peligro**; cada ruta usada sube la **Amenaza**.
- **Fin de turno** en un orden fijo: economía, flotas, megaproyectos, espionaje, enclave pirata, logística, taller, guerra, Empíreo, diplomacia, agentes, imperios rivales y Llama Negra.
- **Primeros Pasos:** diez objetivos guiados para empezar. **Hitos** (primer mundo, primera legión, cinco mundos…) que hacen que los dioses se manifiesten.

### Economía, logística y obras
Detalle: [capítulo 06](docs/06-economia-logistica.md).
- 11 recursos a escala ×100: ceramita, alimentos, agua, bienes de consumo, armas, explosivos, oro, diamantes, adamantium, materia oscura y conocimiento.
- Instalaciones por cuerpo celeste (colonias, minas, granjas, fundiciones, fábricas de armamento, centros de investigación, altares, coliseos…) con **mano de obra**.
- Almacenes por sector, red interna, **convoyes** con escolta y **piratería**.
- Obras militares, monumentos a los dioses y **megaproyectos** (Esfera de Dyson Oscura, Relés de transporte, terraformación).

### Flotas, combate naval y taller
Detalle: [capítulo 07](docs/07-flotas-naval-taller.md).
- 12 clases de nave: cargueros, naves de construcción, colonia y científicas; lanzaderas, barcazas y cruceros de asalto; corbetas, destructores, fragatas y fortalezas móviles.
- Flotas visibles en el mapa que viajan salto a salto; patrullas rivales y bandas piratas en la niebla.
- **Combate naval «radar»:** se resuelve solo y se ve en una pantalla de radar.
  - Cada flota lleva órdenes de combate: mantener la distancia, a quemarropa, asaltar con infantería de choque, escoltar a los civiles, fuego concentrado o escudos al máximo.
  - Hay armas cinéticas con proyectil, lanzas de energía, cañones de riel, torpedos que la defensa de punto derriba y cazas.
  - Los escudos se levantan y caen. Las lanchas de abordaje toman naves enemigas, que cambian de bando. Nadie dispara a una nave que sus escuadras están abordando.
  - Las naves tomadas se desguazan o, si ganas su abordaje en el tablero (tus escuadras contra su tripulación), se quedan en tu flota.
  - Andanadas al estilo W40K: torpedos por la proa, macrocañones y riel por los costados, lanzas en torretas. Cápsulas de salvamento cuando una nave va a estallar. Cinco niveles de veteranía (maniobra y cadencia). Igual contra igual está equilibrado; los piratas, más flojos. Circe puede librar sola los abordajes. Formaciones, corbetas de pantalla antiaérea, retirada al hiperespacio y abordajes coordinados que, al reunir la masa crítica, pausan la batalla naval para librar el asalto en el tablero (o que lo resuelva Circe). Las batallas se libran dentro del sistema solar, con sus planetas (con foto) como obstáculos y coberturas, duran unos 5 minutos y tienen avance rápido hasta ×16. `?pelea` abre una batalla de exhibición.
  - Motores, disparos, impactos, escudos y explosiones suenan con efectos de ElevenLabs. Los capitanes gritan por el vox con frases de DeepSeek y voz propia.
  - Cada nave aparece en su recuadro con foto y clase.
  - Es determinista: se guarda la foto y se vuelve a simular para verlo. Las flotas ganan rango y legendariedad.
- Taller: reparaciones, daños y chatarra. **Abordajes** que se juegan en el simulador.

### Guerra terrestre y legiones
Detalle: [capítulo 08](docs/08-guerra-terrestre-legiones.md).
- Guarniciones y defensas: búnkeres, antiaéreos, escudo planetario, campos de minas y baterías orbitales.
- **Legiones** de 1.000, 2.000 o 3.000 puntos, reclutadas en Roca Negra, embarcadas y lanzadas a **asaltos planetarios**.
- Cada batalla se juega a elegir: tú, 2 contra 2 con Circe, película o al instante.
- **Veteranía** (solo en la Cruzada): experiencia, rangos, Marcas de los dioses, un árbol de mejoras y el memorial de los Caídos.

### Política y gobierno
Detalle: [capítulo 09](docs/09-politica-gobierno.md).
- Cada colonia tiene una **asamblea anarquista** que elige gobernador, con agenda y lealtad; si se la ignora, rebelión.
- **Respeto al Rey:** sin él, las tropas desertan y los gobernadores se pasan al Imperio.
- Presupuestos, Sindicatos del Caos, misiones de gremio, **pactos ruinosos** y la **Gran Asamblea** con voces.

### Ciencia: Empíreo y árbol tecnológico
Detalle: [capítulo 10](docs/10-ciencia-empireo-tecnologia.md).
- **Conocimiento** de laboratorios y naves científicas; investigación por proyectos.
- **Árbol tecnológico sinérgico** en 7 ramas (Gobierno, Logística, Minería e industria, Armamento, Empíreo, Megaproyectos, Terraformación) con estadísticas reales, sinergias acotadas, políticas por sector y armas que llegan al tablero.
- **Hallazgos** con dilemas escritos por DeepSeek, **Dioses Menores** y cinco **revelaciones** únicas inventadas por DeepSeek en cada cruzada.
- **Espionaje propio:** Centro de Inteligencia y naves espía (robar tecnología o fondos, sublevar sectores, leer planes, seguir el rastro pirata).

### Diplomacia, aliados y piratas
Detalle: [capítulo 11](docs/11-diplomacia-aliados-piratas.md).
- **Comunicador:** actitud y tratado con cada facción (guerra → tregua → comercio → alianza). DeepSeek pone la voz del líder y decide sus respuestas dentro de límites duros. Intercepciones entre IAs.
- **La Legión de la Llama Negra**, aliada desde el turno 1, con su señora de la guerra **Vhorska**: chat, regalos y suministros.
- **La Bahía Sin Estrellas**, enclave pirata secreto que hay que encontrar por pistas. Su señor, **Morvax Corona-de-Óxido**, ofrece mercado negro, encargos, astillero pirata y mercenarios, y la Bahía puede volverse anarquista.

### Imperios rivales
Detalle: [capítulo 12](docs/12-imperios-rivales.md). Cada caudillo tiene **las mismas herramientas que el Rey** y las usa con criterio propio:
- Personalidad por semilla (agresión, codicia, paranoia, honor, ambición), rencor, memoria y **planes** con su «orden del día».
- **Consejo de mando** con DeepSeek: tesoro, flotas reales, astilleros, colonización y convoyes.
- Gobierno rival con gobernadores, leyes y **rebeliones** (el contagio anarquista se extiende desde tus mundos).
- Ciencia, espías contra el Rey, diplomacia entre imperios (pactos, coaliciones, guerras) y **legiones rivales**.
- Panel de mando rival y expediente de cada imperio desde Inteligencia.

### 🜏 Templo de la Herejía
Los cuatro Poderes Ruinosos (Khorne, Tzeentch, Nurgle y Slaanesh) juzgan cada batalla con los datos de tu Expediente. Su favor compra bendiciones y sus ofensas traen maldiciones que se aplican en la siguiente batalla. Mesa de negociación para hablar con ellos y árbol de mejoras de la Legión. Detalle: [capítulo 03](docs/03-ias-y-personajes.md).

---

## 3. Personajes con IA y voz

| Personaje | Papel |
|---|---|
| **La Cogitadora** | Comisaria y maestra: consejos en partida, chat, asesora de la Cruzada, rival con DeepSeek |
| **Circe** | Hija IA del Rey: consejo en la Cruzada, comandante del Caos en el modo película, aliada en el 2 contra 2 |
| **Lord Gobernador Augustus Bombast** | Caudillo del Imperio (sátira, voz original) |
| **Comandante Fuego Austral** | Caudillo t'au |
| **Kaudillo Grakkuz** | Caudillo orko |
| **Coronel Ilse Brandt** | Comandante del Astra Militarum; voz de gobernadores |
| **Señora de la Pira Vhorska** | Aliada, Legión de la Llama Negra |
| **Morvax Corona-de-Óxido** | Dios Pirata de la Bahía Sin Estrellas |
| **Khorne, Tzeentch, Nurgle, Slaanesh** | Los dioses del Templo |

- **Vínculos y memoria:** cada personaje recuerda lo que el Rey le cuenta de sí mismo; el vínculo se ahonda con las charlas, las trivialidades y la insistencia aburren, y pueden cortar el canal hasta el turno siguiente.
- **Módulo Turbopepino** de personalidades. Los 12 personajes tienen alma: confianza, afecto, irritación, comodidad y respeto, movidos por las etiquetas de DeepSeek en cada respuesta.
  - **Tono:** cada mensaje tiene el suyo y se oye en la voz (ElevenLabs v3 con marcas como [susurra]).
  - **Secretos:** cada personaje guarda los suyos y los suelta cuando quiere. Los jugosos tienen efecto en la partida (oro, conocimiento, planes enemigos, Amenaza, favor de los dioses).
  - **Coqueteo:** cada uno a su manera, o nunca.
  - **Rumores y delaciones:** los rumores corren entre ellos, y las delaciones duelen.
  - **Iniciativa:** te escriben por su cuenta cuando están celosos, dolidos o encariñados. Diseño: [`Diseño/Turbopepino - Personalidades.md`](Diseño/Turbopepino%20-%20Personalidades.md).
- **Tinta viva:** los textos de las IAs se escriben letra a letra (streaming real desde DeepSeek), con pausas para leer.
- **Archivo Táctico:** perfil del jugador como oponente, con etiquetas y arquetipos de los dioses del Caos, que las IAs usan para jugar contra ti.
- **Idioma:** con el juego en inglés, el servidor indica a DeepSeek que responda en inglés.

### Voces
- **ElevenLabs** (principal): una voz diseñada para cada personaje con Voice Design, en español y en inglés. Las fichas de cada voz están en [`Diseño/Voces ElevenLabs.md`](Diseño/Voces%20ElevenLabs.md). Lo dicho se guarda en `.voz-cache/` para no pagar dos veces la misma frase.
- **Amazon Polly** (respaldo): si ElevenLabs falla o se queda sin créditos, habla Polly.
- El script `scripts/voces-elevenlabs.mjs` genera muestras de cada voz (`muestras`) y guarda en la cuenta las elegidas (`guardar`); los identificadores quedan en `scripts/voces-elegidas.json`.

---

## 4. Música, sonido e interfaz

- **Banda sonora original** hecha por el autor con Suno (`public/music/`): Wind of Anarchy, Veterans of the Long War, Chaos, Entropy Will Win, Chaotic Details, Dark Ceremony, Octopus Rage y Winds of Anarchic Change. La Cruzada reproduce toda la banda sonora en lista.
- **Efectos de sonido de ElevenLabs** (`public/sfx/`, 113 muestras de 42 efectos con varias variantes cada uno): bólteres, bólteres pesados, combi-bólteres, pistolas, espadas sierra, puños de combate, armas malditas, plasma, melta, lanzallamas, lanzagranadas, misiles, autocañones, láseres, gritos de carga (marines, guardias, orkos, t'au), gritos de muerte, motores en bucle, macrocañones, lanzas, torpedos, impactos, escudos, abordajes y explosiones de naves. Se generan con `node scripts/sfx-elevenlabs.mjs` a partir de `scripts/sfx.json`. Los dados y redobles se sintetizan en el navegador.
- **Disparos en el tablero:** al resolver un ataque, las balas de cada arma vuelan de las miniaturas del atacante a las del blanco (trazadoras, plasma, láser, llamaradas, misiles; tajos en cuerpo a cuerpo), con su sonido, antes de ver las heridas.
- **Estética rojinegra** en toda la interfaz, intro cinemática de la Cruzada, fotos de las miniaturas pintadas, arte de unidades, naves, planetas, edificios y retratos.
- Detalle: [capítulo 13](docs/13-interfaz-estetica-sonido.md).

---

## 5. Arrancar

```sh
./start.sh          # instala dependencias la primera vez y abre el juego en http://localhost:3000
npm run build       # compilación de producción en dist/
npm run lint        # comprobación de tipos (tsc --noEmit)
```

Necesita Node (en este equipo está en `~/.local/node`). Por defecto el servidor escucha solo en `127.0.0.1:3000`. Para jugar desde otro dispositivo de la red local usa `npm run dev:lan` o `npm run start:lan`: exigen un token (`AW_TOKEN`, o uno aleatorio que se imprime al arrancar), pero es de un único jugador y no aísla partidas entre personas; expone además los puentes de IA y voz a esa red. Variables `AW_*` en [`.env.example`](.env.example).

### Claves (opcionales)
Van en `.env.local` en la raíz (fuera de git; solo las lee el servidor de Vite, nunca llegan al navegador). Plantilla en [`.env.example`](.env.example).

| Variable | Para qué |
|---|---|
| `DEEPSEEK_API_KEY` | Texto de todos los personajes y decisiones de las IAs |
| `ELEVENLABS_API_KEY` | Voces principales (permisos: texto a voz; para diseñar voces, también Voice Generation) |
| `ELEVENLABS_MODEL` | `eleven_multilingual_v2` (por defecto), `eleven_flash_v2_5` (más barato) o `eleven_v3` (más expresivo) |
| `ELEVENLABS_VOZ_<PAPEL>` | Sustituye la voz de un papel por otra de tu biblioteca |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `POLLY_ENGINE` | Amazon Polly como voz de respaldo (usuario IAM con `polly:SynthesizeSpeech`) |

---

## 6. Arquitectura

| Pieza | Elección |
|---|---|
| Lenguaje | TypeScript estricto |
| Interfaz | React 19, Tailwind CSS 4, `motion`, `lucide-react` |
| Empaquetado y servidor | Vite 8 con *middlewares* propios (no hay backend aparte) |
| IA de texto | DeepSeek (`deepseek-chat`, modo JSON) por `/api/cogitador` (`cogitador-proxy.ts`) |
| Voz | ElevenLabs y Amazon Polly por `/api/voz` (`voz-proxy.ts`) |
| Datos | Archivos JSON en `data/` por `/api/archivo`, `/api/cruzada`, `/api/cruzadas` y `/api/reset` (`archivo-proxy.ts`), con respaldo en `localStorage` |
| Idiomas | `src/i18n.ts`: `L(es, en)`; el idioma se guarda en el navegador y viaja al servidor en una cookie |

**Reglas de oro** (detalle en el [capítulo 01](docs/01-vision-general-y-arquitectura.md)):
1. **Determinismo:** ninguna capa de interfaz, IA o estadística consume el generador aleatorio de la partida; los cambios de reglas que alteran tiradas van detrás de una bandera que solo encienden las partidas nuevas.
2. **Azar propio por subsistema** en la Cruzada (semilla + turno + identificador), para que añadir un sistema no altere los demás.
3. **La IA pone la voz, el código arbitra:** DeepSeek elige entre opciones legales calculadas por el código; costes, límites y resultados son locales.
4. **Todo opcional:** sin DeepSeek, IA local; sin voces, silencio; sin fotos, huecos con emoji.
5. **Reglas reales:** el simulador enseña a jugar a la mesa; lo que no está implementado se muestra como recordatorio honesto.

### Mapa del código

```
index.html, vite.config.ts      Arranque y servidor con los tres puentes
cogitador-proxy.ts              Puente a DeepSeek
voz-proxy.ts                    Puente a ElevenLabs y Amazon Polly
archivo-proxy.ts                API de datos (campaña, ranuras, Archivo Táctico, borrón)
src/
  i18n.ts                       Idiomas (español e inglés)
  App.tsx, components/, engine/ Simulador «avanzado» original
  data/                         Ejércitos, Códice 11ª, catálogo del creador, mapas, escenarios, equipo
  tutorial/                     Tutorial guiado, dados explicables, probabilidades exactas
  play/                         Escaramuza, modo película, IAs, Templo, interfaz de la Cruzada
  play/galaxia/                 Lógica de la Gran Cruzada (un módulo por sistema de juego)
  play/alma/                    Módulo Turbopepino de personalidades
public/                         Música, arte, fotos de miniaturas, naves, planetas, retratos, intro
scripts/                        Equilibrio de listas y diseño de voces de ElevenLabs
data/                           La partida real del jugador (fuera de git)
docs/                           Especificación completa en 16 capítulos
Diseño/                         Documentos maestros de diseño, fichas de voz y planes
TODO.md                         Lista viva de tareas
```

### Datos y pruebas
- `data/` es la **partida real**: las pruebas deben interceptar toda la `/api`. Detalle: [capítulo 14](docs/14-datos-persistencia-pruebas.md).
- Las escaramuzas, repeticiones, crónica, películas y listas viven en el `localStorage` del navegador (claves `aw-*`).
- Comprobación: `npx tsc --noEmit -p .` y `npx vite build`; simulaciones de turnos y pruebas en navegador con Playwright y la API interceptada.

---

## Documentación

| Nº | Capítulo |
|---|---|
| 01 | [Visión general y arquitectura](docs/01-vision-general-y-arquitectura.md) |
| 02 | [Partida libre: motor de reglas](docs/02-partida-libre-motor.md) |
| 03 | [IAs y personajes](docs/03-ias-y-personajes.md) |
| 04 | [Tutorial y enseñanza](docs/04-tutorial-y-ensenanza.md) |
| 05 | [Gran Cruzada: galaxia y turno](docs/05-gran-cruzada-galaxia.md) |
| 06 | [Economía, logística y obras](docs/06-economia-logistica.md) |
| 07 | [Flotas, combate naval y taller](docs/07-flotas-naval-taller.md) |
| 08 | [Guerra terrestre y legiones](docs/08-guerra-terrestre-legiones.md) |
| 09 | [Política y gobierno](docs/09-politica-gobierno.md) |
| 10 | [Ciencia: Empíreo y árbol tecnológico](docs/10-ciencia-empireo-tecnologia.md) |
| 11 | [Diplomacia, aliados y piratas](docs/11-diplomacia-aliados-piratas.md) |
| 12 | [Imperios rivales](docs/12-imperios-rivales.md) |
| 13 | [Interfaz, estética y sonido](docs/13-interfaz-estetica-sonido.md) |
| 14 | [Datos, persistencia y pruebas](docs/14-datos-persistencia-pruebas.md) |
| 15 | [Hoja de ruta e ideas](docs/15-hoja-de-ruta-e-ideas.md) |
| 16 | [Creador de ejércitos](docs/16-creador-de-ejercitos.md) |

---

*Warhammer 40.000 y sus nombres son de Games Workshop. Esto es un proyecto personal sin ánimo de lucro, para aprender a jugar con un ejército propio.*
