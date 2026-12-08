# 13 · Interfaz, estética y sonido

## 13.1 Estética rojinegra (`src/index.css`)

- `@theme` redefine las paletas de Tailwind: slate, gray, zinc, neutral y stone pasan a negros rojizos; sky, cyan y teal
  a brasa; blue e indigo a carmesí; violet y purple a vino. Los fondos azulados (#0E1318…) pasan a #140A0B y similares.
- **No se tocan** los colores con significado: facciones, recursos, verde positivo, ámbar de aviso, dioses, y el azul
  del bando enemigo en el tablero.
- Pantallas nuevas: usar `slate` o `red`, nunca hex azulados ni `emerald` decorativo.

## 13.2 Fotos provisionales (`Foto.tsx`, `UnitPhoto.tsx`, `Galeria.tsx`)

- Cada cosa busca su imagen en `public/<carpeta>/<clave>.(jpg|png|webp)`. Si no existe, hueco provisional con emoji
  y «📷». Cada clave se busca una sola vez por sesión.
- Carpetas: unidades, naves, edificios, defensas, módulos, planetas, retratos, recursos (con `LEEME.txt` de claves).
- La **Galería** muestra todas las fotos, las que ya existen y las que faltan, con contador por carpeta.
- Lista de fotos pendientes en `Diseño/Fotos necesarias.md`; el jugador las genera por IA poco a poco.

## 13.3 Cartas de unidad (`UnitCards.tsx`)

Al estilo de Total War: retratos verticales con foto a sangre, insignia de rol, número de miniaturas o nivel, nombre en
la franja inferior y una barra fina (vida, instrucción o nivel).

## 13.4 Sonido (`sfx.ts`, `voice.ts`, `soundFx.ts`)

- **BSO propia** hecha por el jugador con Suno: «Veterans Of The Long War», «Wind of Anarchy» y el discurso «No Throne
  Owns the Living». Sube en combate.
- Efectos sintetizados con Web Audio; clics con sonido en la Cruzada.
- Voces Polly en cola (capítulo 3).

## 13.5 Intro cinemática (`IntroCruzada.tsx`)

Vídeo del trono y cinco escenas en orden con el discurso, fundidos, zoom lento (Ken Burns) y subtítulos con traducción.
El reloj es el del audio.

## 13.6 Posibles actualizaciones

- **Diseño adaptado al móvil**: paneles plegables y gestos (pellizcar para zoom) en `Galaxia.tsx`.
- **Accesibilidad**: tamaño de texto, alto contraste, subtítulos de todas las voces.
- **Temas por dios**: variantes de la paleta (Khorne sangre, Nurgle óxido, Tzeentch azul cambiante, Slaanesh rosa).
- **Más pistas de BSO** por situación (diplomacia, derrota, victoria, Empíreo).

## 13.7 Ideas nuevas

- **Retratos animados** de los caudillos (vídeo corto o sprite) que reaccionan al tono del mensaje.
- **Modo «mesa real»**: proyectar el tablero en una tele o tablet sobre la mesa y usar miniaturas físicas con el
  simulador como árbitro.
- **Reacciones de la interfaz al Caos**: cuanta más corrupción, más glitches, sangre en los bordes y susurros.
- **Banda sonora dinámica por capas** (percusión cuando hay guerra, coro con el Templo abierto).
