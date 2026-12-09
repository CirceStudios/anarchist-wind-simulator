# The Anarchist Wind · Simulador táctico de Warhammer 40,000

Campo de entrenamiento interactivo para aprender y poner a prueba **The Anarchist Wind**, una fuerza de Chaos Space Marines con el destacamento Renegade Raiders. El proyecto combina un tablero 2D, resolución paso a paso y herramientas de aprendizaje con partidas contra la IA.

> Proyecto personal en desarrollo. Algunas reglas y capacidades siguen pendientes; consulta la sección [Alcance y estado](#alcance-y-estado) antes de usarlo como referencia reglamentaria.

## Qué puedes hacer

- **Tutorial:** recorrer escenas guiadas sobre el ejército, sus sinergias y estratagemas mientras juegas.
- **Partida libre:** jugar cinco rondas contra distintos ejércitos enemigos, elegir mapa y despliegue, gestionar objetivos y recibir consejos del Cogitador.
- **Crear ejércitos:** construir y guardar listas de Caos o Space Marines, elegir formato, destacamentos, unidades, equipo, líderes y mejoras. El creador valida la lista y muestra sus puntos.
- **Modo película:** ver a Circe y al Cogitador dirigir sus ejércitos. Si configuras DeepSeek, pueden formar listas y narrar la batalla.
- **Cruzada y modo avanzado:** explorar las experiencias adicionales del simulador.
- **Repeticiones y crónica:** consultar partidas guardadas, resultados y la historia de tus unidades.
- **Voces opcionales:** Amazon Polly puede dar voz a los personajes y comandantes.

La partida libre incluye escenarios enemigos y mapas de despliegue, selección de misiones y resolución de distintas reglas de combate. La disponibilidad concreta depende del modo de juego.

## Requisitos

- Node.js y npm. Se recomienda una versión compatible con las dependencias actuales de Vite y TypeScript.
- Las claves de API son opcionales: sin DeepSeek, el Cogitador utiliza consejos predefinidos; sin credenciales de AWS, no se sintetiza voz.

## Instalación y ejecución

```sh
npm install
npm run dev
```

Vite inicia el servidor de desarrollo en el puerto `3000` y abre la aplicación en el navegador. También puedes ejecutar `./start.sh`; el script instala dependencias si faltan y arranca el servidor.

Para validar o compilar el proyecto:

```sh
npm run lint
npm run build
npm run preview
```

`npm run lint` ejecuta la comprobación de tipos de TypeScript. `npm run build` genera la versión de producción en `dist/`; `npm run preview` permite previsualizarla localmente.

## Integraciones opcionales

Copia `.env.example` como `.env.local` y añade solo las credenciales que quieras usar:

- **DeepSeek:** `DEEPSEEK_API_KEY` activa las respuestas del Cogitador y las funciones de IA que dependen de este servicio.
- **Amazon Polly:** `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION` y, opcionalmente, `POLLY_ENGINE` activan las voces. El usuario de AWS necesita permiso `polly:SynthesizeSpeech`; la disponibilidad de motores y voces depende de la región.

Las claves las leen los puentes del servidor de desarrollo de Vite y no deben incluirse en el repositorio ni exponerse en el código del navegador. No publiques estos puentes en una red accesible sin añadir antes controles de acceso adecuados.

## Organización del proyecto

- `src/tutorial/`: tutorial, tablero y componentes relacionados.
- `src/play/`: partida libre, creador de ejércitos y lógica de juego.
- `src/data/`: datos de unidades, listas, mapas y configuración.
- `public/`: recursos estáticos, como imágenes y música.
- `docs/` y `Diseño/`: documentación y materiales de diseño.
- `scripts/`: utilidades y pruebas del motor.
- `cogitador-proxy.ts` y `voz-proxy.ts`: puentes locales para DeepSeek y Amazon Polly.

## Alcance y estado

El simulador está evolucionando junto con sus reglas y contenidos. Algunas capacidades se muestran como texto o recordatorios, pero todavía no tienen efecto completo en el motor; otras reglas, facciones y opciones están pendientes. Los puntos, límites y perfiles son los que utiliza esta implementación, y pueden no coincidir con una actualización oficial. No sustituye el reglamento ni las fuentes oficiales de Warhammer 40,000.

El archivo [`TODO.md`](TODO.md) recoge el trabajo pendiente y el progreso detallado. Las contribuciones y los informes de errores son bienvenidos.
