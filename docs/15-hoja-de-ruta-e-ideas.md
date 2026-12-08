# 15 · Hoja de ruta e ideas nuevas

## 15.1 Deuda y pendientes conocidos

1. **Consejo de mando DeepSeek real** sin probar con el menú completo de D3–D5 (solo IA local simulada).
2. **Equilibrio de coaliciones** contra un Rey pasivo.
3. **Battle-shock** sin implementar (solo recordatorio).
4. **Twist y Challenger** programadas pero desactivadas.
5. **Narrador de gestas** planeado y en pausa.
6. **Archivos gigantes** (`Galaxia.tsx` 3.859 l., `flow.ts` 3.251 l., `PlayMode.tsx` 2.491 l., `App.tsx` 2.413 l.):
   conviene partirlos.
7. **Paquete único** sin división por pantallas: carga inicial pesada, sobre todo en el móvil.
8. **Servidor en red local** expone los puentes de DeepSeek y Polly a cualquiera de la red.
9. **Fotos pendientes** (ver `Diseño/Fotos necesarias.md`).
10. **Voces neurales** bloqueadas por región en AWS.
11. **Creador de ejércitos:** pendientes en `TODO.md` y en el capítulo 16 (SUPPORT del Cogitador, habilidades de
    ficha sin efecto, reglas fijas atadas a mejoras, más destacamentos del Caos).

## 15.2 Actualizaciones priorizadas

### Corto plazo (pulido)
- Probar una partida de 30 turnos con DeepSeek activo en los Consejos y ajustar los textos del prompt.
- Paso del turbotutorial para el Panel de mando rival y la contrainteligencia.
- Aviso visible y cuenta atrás cuando una legión rival entra en órbita de un mundo tuyo.
- Interfaz móvil: paneles plegables y zoom con gestos.
- Contador de gasto de DeepSeek y Polly por sesión.

### Medio plazo (profundidad)
- Battle-shock y reacciones tras banderas nuevas.
- Leyes anarquistas del Rey y facciones internas.
- Asedios de varios turnos y campañas planetarias de 2–3 batallas.
- Rivales con Empíreo y megaproyectos propios.
- Batería de pruebas automática con semillas de referencia.

### Largo plazo (expansión)
- Condiciones de victoria múltiples y finales distintos.
- Narrador de gestas y crónica ilustrada en PDF.
- Más facciones jugables y galaxias de varios tamaños.
- PWA instalable y backend ligero para jugar fuera de casa con seguridad.

## 15.3 Banco de ideas nuevas

### Campaña y mundo
- **La Gran Grieta**: a mitad de partida se abre una tormenta que parte la galaxia en dos y cambia todas las rutas.
- **Reliquias legendarias**: objetos únicos en ruinas (el Martillo de la Primera Revuelta…) que dan bonus a una legión.
- **Mundos con historia**: DeepSeek escribe una ficha de cada mundo conquistado (cultura, tragedia, héroes locales).
- **Eventos de la población**: plagas, cultos, festivales de Slaanesh, revueltas, descubrimientos.
- **Ciclo día/noche estratégico**: turnos de «noche disforme» en los que la niebla es más densa y hay emboscadas.

### Personajes
- **Diario de Circe** que evoluciona con sus lecciones.
- **El Cogitador cambia de bando**: si el Rey trata mal a la Cogitadora, un día se pasa al Imperio y es su asesora rival.
- **Consejo de guerra** con los veteranos de rango alto opinando por turnos (con voz).
- **Sucesión de caudillos** rivales con personalidad nueva y rencor heredado.

### Juego de mesa
- **Modo «¿y si…?»** para bifurcar repeticiones.
- **Puzzles tácticos** y retos diarios por semilla.
- **Mesa real asistida**: el simulador como árbitro de una partida física (proyector o tablet).
- **Liga contra las IAs**: temporada de 10 partidas con clasificación y premios de Cruzada.

### Social y compartir
- **Exportar e importar campañas** (`.awcruzada`).
- **Crónica final ilustrada** en PDF con mapas, frases y batallas.
- **Podcast de campaña** a dos voces cada 10 turnos.
- **Cruzada asíncrona** entre dos jugadores en la misma semilla.

### Técnica
- **Capa de IA intercambiable** (DeepSeek, modelo local, otros).
- **Panel de salud** (claves, latencia, gasto, tamaño de datos).
- **Replay de Cruzada** turno a turno desde las decisiones.
- **Telemetría local** para saber qué pulir.

## 15.4 Cierre

El proyecto ya es un simulador de mesa fiel con una capa de estrategia galáctica viva encima. El siguiente salto
natural no es añadir más sistemas, sino **hacer que los existentes se hablen y se vean**: que cada decisión de un
caudillo se note en el mapa, que cada batalla deje huella en la crónica y que Circe y la Cogitadora recuerden la
campaña entera. «Pulir, no recortar.»
