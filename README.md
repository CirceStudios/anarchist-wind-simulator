# The Anarchist Wind · Simulador de Warhammer 40k

Herramienta personal para aprender a jugar con los **Anarchist Wind** (Chaos Space Marines, destacamento Renegade Raiders) contra Ultramarines, sobre el mapa oficial **Hammer and Anvil**.

## Modos

- **Tutorial:** una secuencia de escenas con el Cogitador, que explica el ejército, sus sinergias y las estratagemas mientras se juega una partida en vivo con dados reales.
- **Partida libre:** juegas tú contra la IA del Capitán Severus Varn. Son 5 rondas con puntuación de objetivos y tiene tres dificultades. El Cogitador te aconseja, pero decides tú. Tus unidades ganan fama en la crónica de campaña.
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
