# The Anarchist Wind · Simulador de Warhammer 40k

Herramienta personal para aprender a jugar con los **Anarchist Wind** (Chaos Space Marines, destacamento Renegade Raiders) contra 10 ejércitos distintos, sobre los 5 mapas oficiales de despliegue.

## Modos

- **Tutorial:** una secuencia de escenas con el Cogitador, que explica el ejército, sus sinergias y las estratagemas mientras se juega una partida en vivo con dados reales.
- **Partida libre:** juegas tú contra la IA. Son 5 rondas con puntuación de objetivos y tres dificultades. El Cogitador te aconseja, pero decides tú.
  - Eliges ejército rival (Space Marines, Orks, Necrons, Tiránidos...), cada uno con su comandante por radio y su regla, y uno de los 5 mapas oficiales.
  - Despliegas tú y decides qué va a la Reserva. También eliges el equipo del Lord Discordant.
  - Misiones del mazo 2025: 8 primarias y las 19 secundarias (tácticas o fijas, con sus acciones). Las cartas de giro y Challenger están programadas pero desactivadas.
  - Reglas: Precision contra líderes, Melta, plasma en sobrecarga (Hazardous), Epic Challenge, Scour and Seize, Rapid Ingress, Counter-Offensive y Trophy Taker.
  - Cogitador con IA (opcional): con `DEEPSEEK_API_KEY` en `.env.local`, el Cogitador de la esquina lee toda la batalla (unidades, objetivos, misión, tiradas frente a lo esperado, tus errores y aciertos) y decide qué decirte, qué callarse y qué guardarse para más adelante. La clave solo la usa el servidor de Vite (`cogitador-proxy.ts`), nunca el navegador. Botón «🧠 IA» para activarlo o desactivarlo.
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
