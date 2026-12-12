# 01 · Visión general y arquitectura

## 1.1 Qué es

The Anarchist Wind es una herramienta personal con dos almas:

1. **Un simulador de mesa de Warhammer 40.000** (10ª/11ª edición simplificada pero fiel) para aprender a jugar con el
   ejército real del jugador, The Anarchist Wind: Chaos Space Marines del destacamento Renegade Raiders, liderados en
   la ficción por **el Rey Anarquista** (el propio jugador). Incluye tutorial, partida libre contra IA, modo película
   (IA contra IA), enseñanza visual y una sala de resolución de tiradas con probabilidades exactas.
2. **La Gran Cruzada**, un juego de estrategia galáctica por turnos (tipo 4X) construido encima: una galaxia de unos
   270 sistemas solares generada por semilla, con economía, logística, flotas, combate naval, política interna,
   ciencia, diplomacia, espionaje y tres imperios rivales (Imperio, T'au y orkos) gobernados por IAs con
   personalidad. Las batallas terrestres de la campaña se juegan en el simulador de mesa.

El tono es grimdark con un giro propio: los anarquistas del Caos «no adoran a nadie»; pactan con los dioses como
socios peligrosos y liberan mundos para que sus pueblos elijan.

## 1.2 Pila técnica

| Pieza | Elección |
|------|----------|
| Lenguaje | TypeScript estricto (`tsc --noEmit` como lint) |
| Interfaz | React 19 + Tailwind CSS 4 (`@tailwindcss/vite`), `motion` para animaciones, `lucide-react` para iconos |
| Empaquetado | Vite 8 (`npm run dev` en el puerto 3000, `npm run build`) |
| Servidor | El propio servidor de desarrollo de Vite con *middlewares* propios (no hay backend aparte) |
| IA de texto | DeepSeek (`deepseek-chat`, modo JSON) a través de `/api/cogitador` |
| Voz | Amazon Polly (motor estándar, región eu-north-1) a través de `/api/voz`, firma SigV4 hecha a mano |
| Persistencia | Archivos JSON en `data/` (servidor local) con respaldo en `localStorage` |
| Entorno | Node 26 instalado en `~/.local/node` (sin sudo); `start.sh` prepara el PATH y arranca |

## 1.3 Arranque

```sh
./start.sh          # instala dependencias la primera vez y lanza Vite en http://localhost:3000
npm run build       # compilación de producción en dist/
npm run lint        # comprobación de tipos (tsc --noEmit)
```

Para jugar desde otro dispositivo de la red: `npm run dev:lan` (o `npm run start:lan`) y abrir
`http://<IP-del-ordenador>:3000/?aw_token=<token>` (el token se imprime al arrancar o se fija con `AW_TOKEN`). Ojo: expone los puentes de DeepSeek y Polly a toda la red local; el token es de un solo jugador.

## 1.4 Mapa del código

```
index.html                 Arranque; comprueba el sello de borrón y limpia el navegador si toca
vite.config.ts             Plugins de React/Tailwind y los tres middlewares de servidor
cogitador-proxy.ts         Puente a DeepSeek (clave DEEPSEEK_API_KEY en .env.local)
voz-proxy.ts               Puente a Amazon Polly (credenciales AWS en .env.local)
archivo-proxy.ts           API de datos: /api/archivo, /api/cruzada, /api/cruzadas, /api/reset
src/
  main.tsx, Root.tsx, App.tsx   Entrada, menú inicial, simulador «avanzado» original
  components/               Piezas del simulador original (tablero táctico, consola de combate, listas…)
  engine/                   Motor del simulador original (combatEngine, opponentAi)
  data/                     Ejércitos, Códice 11ª, mapas oficiales y de Cruzada, escenarios, equipo
  tutorial/                 Tutorial guiado: escenas, tablero, dados en vivo, odds exactas, el Cogitador
  play/                     Partida libre, IAs, Templo, interfaz de la Cruzada…
  play/galaxia/             Toda la lógica de la Gran Cruzada (un módulo por sistema de juego)
public/                     Música, fondo galáctico, fotos (unidades, naves, edificios…), vídeo de intro
data/                       Partida real y archivo táctico (fuera de git)
Diseño/                     Documentos maestros de diseño en PDF y listas de fotos
reglamento/                 Material de reglas de referencia
```

## 1.5 Los puentes de servidor

### `/api/cogitador` (DeepSeek)
- Recibe `{ system, user, max }` y devuelve `{ content }` (JSON en texto). Algunos usos piden *streaming* para la
  tinta viva del chat.
- La clave vive solo en el servidor de Vite; nunca llega al navegador ni al repositorio.
- Coste aproximado: 0,001 $ por llamada (~3.000 tokens). Todas las funciones que lo usan tienen una alternativa
  local: si DeepSeek no responde (sin clave, sin red, error 5xx), el juego sigue con decisiones deterministas.

### `/api/voz` (Polly)
- Recibe un papel (`cogitador`, `circe`, `rival`, `brandt`, `austral`, `grakkuz`, `vhorska`, `morvax`…) y un texto;
  devuelve MP3. Firma AWS Signature V4 sin dependencias.
- Voces estándar (Lucía, Conchita, Enrique…). La cuenta solo permite eu-north-1, donde no hay motor neural; el
  código ya soporta `POLLY_ENGINE=neural|generative` para cuando se habilite otra región.
- Añadir un papel nuevo exige tocar `voz-proxy.ts` **y** `src/play/voice.ts`.

### API de datos (`archivo-proxy.ts`)
- `GET/PUT/DELETE /api/archivo`: el Archivo Táctico (`data/archivo.json`), con escritura atómica.
- `GET/PUT /api/cruzada`: el documento de la campaña activa (`data/cruzada.json`), con número de revisión; si otra
  pestaña guardó antes, responde 409 y el cliente adopta lo del servidor.
- `/api/cruzadas`: ranuras de guardado (listar, nueva, activar, borrar), en `data/cruzadas/`.
- `/api/reset`: sello del último borrón total. Las escrituras sin la cabecera `X-AW-Reset` vigente se rechazan.

## 1.6 Principios de diseño (las reglas de oro)

1. **Determinismo.** Las partidas se guardan como *semilla + configuración + lista de decisiones*. Deshacer es
   reconstruir desde cero sin la última decisión. Por eso:
   - ninguna capa de interfaz, IA o estadística puede llamar a `Math.random` ni consumir el RNG de la partida;
   - las respuestas de DeepSeek que cambian la partida se **registran** como decisiones, para que repetir no vuelva a
     preguntar;
   - todo cambio de reglas que altere tiradas va detrás de una bandera de `BattleConfig` (`cfg.codex11`,
     `termBolters`, `legionHits`, `stickyCultists`…) que solo encienden las partidas nuevas.
2. **Azar propio por subsistema.** En la Cruzada cada sistema (espías, piratas, Llama Negra, imperios rivales…)
   usa su propio hash `semilla + turno + identificador`, de modo que añadir un sistema nuevo no altera los demás.
3. **IA como voz, código como árbitro.** DeepSeek elige entre opciones **legales** calculadas por el código y pone
   la palabra; la mecánica (costes, límites, resultados) es local. Nunca se confía en que la IA respete reglas.
4. **Todo opcional.** Sin DeepSeek: IA local. Sin Polly: silencio. Sin fotos: huecos con emoji.
5. **Pulir, no recortar.** El jugador prefiere que lo existente brille antes que simplificar sistemas.
6. **Reglas reales.** El simulador enseña a jugar a la mesa: no se inventan reglas. Si algo no está implementado
   (p. ej. Battle-shock), se muestra como recordatorio honesto.

## 1.7 Posibles actualizaciones

- **Backend ligero opcional** (un único proceso Node con las mismas rutas) para poder servir `dist/` en producción
  sin el servidor de desarrollo, con autenticación sencilla al exponerlo en red.
- **Límite de gasto de DeepSeek y Polly** configurable (por día o por partida) con contador visible.
- **Modo sin conexión explícito**: un interruptor que fuerce la IA local y apague las voces.
- **PWA** (manifiesto + *service worker*) para instalar el juego en el móvil y jugar a pantalla completa.
- **División del paquete** (`import()` dinámico por pantallas): `Galaxia.tsx`, `PlayMode.tsx` y `flow.ts` superan
  las 2.500 líneas cada uno y todo va en un único *chunk*.

## 1.8 Ideas nuevas

- **Proveedor de IA intercambiable**: una capa `ai.ask()` común que permita elegir DeepSeek, un modelo local
  (Ollama) o cualquier otro, con el mismo contrato JSON.
- **Panel de salud del sistema**: estado de las claves, latencia de DeepSeek, último error, gasto estimado y
  tamaño de los archivos de `data/`.
- **Exportar e importar campañas** como un único archivo `.awcruzada` para compartirlas o guardarlas fuera.
