# The Anarchist Wind · Simulador de Warhammer 40k

Herramienta personal para aprender a jugar con los **Anarchist Wind** (Chaos Space Marines, destacamento Renegade Raiders) contra 10 ejércitos distintos, sobre los 5 mapas oficiales de despliegue.

## Modos

- **Tutorial:** una secuencia de escenas con el Cogitador, que explica el ejército, sus sinergias y las estratagemas mientras se juega una partida en vivo con dados reales.
- **Partida libre:** juegas tú contra la IA. Son 5 rondas con puntuación de objetivos y tres dificultades. El Cogitador te aconseja, pero decides tú.
  - Eliges ejército rival (Space Marines, Orks, Necrons, Tiránidos...), cada uno con su comandante por radio y su regla, y uno de los 5 mapas oficiales.
  - Despliegas tú y decides qué va a la Reserva. También eliges el equipo del Lord Discordant.
  - Misiones del mazo 2025: 8 primarias y las 19 secundarias (tácticas o fijas, con sus acciones). Las cartas de giro y Challenger están programadas pero desactivadas.
  - Reglas: Precision contra líderes, Melta, plasma en sobrecarga (Hazardous), Epic Challenge, Scour and Seize, Rapid Ingress, Counter-Offensive y Trophy Taker.
  - Cogitador con IA (opcional): con `DEEPSEEK_API_KEY` en `.env.local`, la Comisaria Cogitador, en su panel a todo lo ancho bajo el mapa, lee toda la batalla (unidades, objetivos, misión, tiradas frente a lo esperado, tus errores y aciertos) y decide qué decirte, qué callarse y qué guardarse para más adelante. La clave solo la usa el servidor de Vite (`cogitador-proxy.ts`), nunca el navegador. Botón «🧠 IA» para activarlo o desactivarlo. Es un **chat** (morado y blanco, con su avatar): comenta la partida por iniciativa propia —DeepSeek decide cuándo merece la pena hablar y cuándo callar— y te contesta (o no, si le preguntas por sus planes de rival).
  - Voces (opcional): con `AWS_ACCESS_KEY_ID` y `AWS_SECRET_ACCESS_KEY` en `.env.local` (usuario IAM con `polly:SynthesizeSpeech`), Amazon Polly pone voz al Cogitador (Lucia), a Circe (Conchita) y al comandante rival (Enrique); con `POLLY_ENGINE=neural`, Lucia, Lupe y Sergio. Las credenciales solo las usa el servidor de Vite (`voz-proxy.ts`). Botón «🔊 Voces» en la barra de la partida. Cada frase suena cuando empieza a escribirse.
  - Códice de 11ª (partidas nuevas): perfiles de Wahapedia para Space Marines y The Anarchist Wind, Pacto Oscuro antes de atacar, Combat Doctrines del rival y destacamentos que elige el Cogitador con DeepSeek (2 DP en Incursión). Datos en `src/data/codex11.ts`.
  - **🎬 Modo película** (DeepSeek contra DeepSeek): **Circe**, tu hija IA forjada con magia oscura y código binario, dirige a The Anarchist Wind (Caos) y **el Cogitador** dirige al Imperio. Cada una decide sus órdenes por fase con las opciones legales que calcula el motor; las preguntas menores (pactos, blancos, estratagemas) las contesta un piloto determinista. Se hablan y se maldicen por el **canal de vox**, aprenden entre películas (lecciones de cada una) y cada batalla queda en el **registro** con su grabación para volver a verla sin llamar a DeepSeek.
  - Los textos de las IAs se escriben con **tinta viva**: letra a letra (el chat llega en streaming real desde DeepSeek), con las últimas letras aún húmedas, pausas en la puntuación y tiempo para leer antes del siguiente mensaje.
  - Menú **📜 Estratagemas** (o clic en los PM): todas las del destacamento con su momento y estado. Botón **Usar ahora** cuando la partida te la ofrece (o, con Granadas y Reavers' Haste, con cada unidad que pueda) y **Preparar** para que se gaste sola al llegar su momento: Command Re-roll (próxima tirada fallida), Unfailingly Obdurate, Warpcharged Engines, Epic Challenge, Scour and Seize y Opportunistic Raiders.
  - Reglas de repetir en partidas nuevas: Despoilers (Terminators con Pacto Oscuro), Warp-sighted Butcher (Master of Executions) y Veterans of the Long War (solo en combate). La Sala muestra el FP efectivo y si el objetivo está en alcance de un marcador. Cada miniatura mide su propio alcance: de un arma solo disparan las copias cuyos portadores llegan al blanco.
  - Contrincante «El Cogitador (DeepSeek)»: tu comisaria, maestra y enemiga, dirige al ejército rival. En movimiento, disparo y carga elige entre las opciones legales que calcula el motor (daño esperado, probabilidades de carga, distancias), te explica cada jugada y lanza arengas por radio. Niveles Aprendiz, Beligerante y Agresivo. Al acabar apunta tus costumbres y escribe lecciones para la siguiente partida (expediente guardado en el navegador). Sus decisiones quedan en el registro, así que reanudar, deshacer y las repeticiones no vuelven a preguntarle. Si no responde, ese turno lo juega el motor clásico.
  - Chat «💬» con la comisaria Cogitador para dudas y observaciones durante la partida.
  - La partida se guarda sola. Al terminar, el Cogitador analiza tus errores y te da 3 lecciones. Puedes ver la repetición de las últimas batallas.
  - Tus unidades ganan fama en la crónica de campaña.
- **Modo avanzado:** el simulador completo original.

## Arrancar

```sh
./start.sh
```

Instala las dependencias la primera vez y abre el navegador. Necesita Node (en este equipo está en `~/.local/node`).

Otros comandos: `npm run build`, `npm run lint`.

## Contenido

- `src/tutorial/`: guion del tutorial, tablero, dados y el Cogitador.
- `src/play/`: partida libre (reglas, IA, sonido y crónica).
- `src/data/officialMaps.ts`: los mapas oficiales trazados en pulgadas.
- `public/minis/`: fichas hechas con fotos de las miniaturas pintadas.
- `public/music/`: banda sonora original (hecha con Suno).
