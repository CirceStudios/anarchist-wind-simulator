# 05 · Gran Cruzada: galaxia, niebla y turno

## 5.1 Concepto

Estrategia galáctica por turnos. El Rey Anarquista empieza en un sector aislado con su capital, **Roca Negra**, y
debe crecer entre tres imperios (Imperio, T'au y orkos), una aliada (la Legión de la Llama Negra), piratas y la Zona
Muerta. El tiempo avanza con el botón **Fin de turno**: órdenes, movimiento, producción, decisiones enemigas bajo la
niebla. Las batallas terrestres se juegan en el simulador, con el modo que elija el jugador: jugarla, 2 contra 2
con Circe, película o al instante.

## 5.2 Generación por semilla (`galaxia/gen.ts`, `mascara.ts`)

- **La misma semilla da siempre la misma galaxia.** Solo se guardan la semilla y lo que cambia.
- Unos **270 sistemas solares**, que solo nacen donde la imagen de fondo (`public/galaxia/fondo.jpg`) tiene estrellas:
  una máscara de densidad 0–9 sobre una cuadrícula de 130 × 55, sacada del brillo de los brazos, el núcleo y las
  nebulosas. El mapa mide 2600 × 1103.
- Cada sistema es único: estrella, planetas, cinturones de asteroides, estaciones y anomalías, cada uno con riqueza
  mineral, agua, oro, diamantes, habitabilidad, estabilidad gravitatoria y corrupción disforme.
- **13 sectores** por k-medias, unidos por 1–2 pasos (`lane.choke`): cuellos de botella estratégicos.
- **Regiones:** Imperio (3 sectores), T'au (2), orkos (2), el sector del Rey y, entre todos, la **Zona Muerta** (sistemas
  sin dueño, piratas y tormentas disformes).
- **Rutas:** grafo de Gabriel más árbol mínimo; cada ruta tiene **alarma** (0–3) y **peligro** (0–10).
- Huecos de construcción por cuerpo: 3 en un mundo inhóspito (solo minas, extracción e investigación, hasta que se terraforme), 2 en un cinturón de asteroides, 6 en gigantes gaseosos, y de 6 a 20 en un mundo habitable según tamaño y habitabilidad. Lo ya construido por encima del límite se conserva.

## 5.3 Estado (`galaxia/estado.ts`)

`GState` (v = 2) vive en `temple().crusade` y se guarda en `data/cruzada.json`: semilla, dueños cambiados,
guarniciones cambiadas (leer siempre con `garrisonOf`), explorados, sondas, recursos, Amenaza, turno y el estado de
cada subsistema (economía, flotas, política, Empíreo, diplomacia, agentes, rivales…).

## 5.4 Niebla de guerra y sondas

- Solo ves lo que alcanzan tus sistemas, tus flotas, tus sondas, tus atalayas y la visión compartida de tus aliados
  (Llama Negra, aliados por tratado).
- Las **sondas** tardan X turnos en viajar e Y turnos en sondear; se lanzan desde un sistema propio o una nave
  científica. El sondeo automático llega con tecnología (turnos 30–50).

## 5.5 Amenaza

Cada ruta que usas sube la **Amenaza** según su alarma. Las rutas comerciales se diseñaron para jugar con esto: unas
hacen saltar las alarmas de los imperios y otras pasan desapercibidas. Un convoy civil solo zarpa si su Armada
(escolta) iguala el Nivel de Amenaza de la ruta.

## 5.6 El fin de turno (`estado.endTurn`)

Orden fijo, que no debe alterarse porque cada sistema depende de lo anterior:

1. Economía (producción, consumo, mano de obra)
2. Flotas (movimiento, patrullas, encuentros, combates navales), y tras ellas el ☄ bombardeo orbital
   (`bombardeo.ts`), los 🌱 colonos que llegan (`colonos.ts`) y la 🏴✊ insurgencia (`insurgencia.ts`)
3. Megaproyectos
4. Espionaje propio
5. Enclave pirata
6. Logística (convoyes, piratería, descontento)
7. Taller (reparaciones, chatarra)
8. Guerra (guarniciones, legiones, asedios)
9. Empíreo (conocimiento, investigación, revelaciones)
10. Diplomacia (llamadas, tratados)
11. Agentes (planes de los caudillos)
12. Imperios rivales (Consejo de mando, D1–D5)
13. Llama Negra
14. Obras
15. Política (respeto, gobernadores, sindicatos)

Las órdenes que el Consejo rival decide tras el turno N se ejecutan al cerrar el N+1. El fin de turno **espera** a
que los imperios deliberen (`TurnoModals.tsx`), y no deja seguir si el Empíreo está sin investigación.

## 5.7 Interfaz (`Galaxia.tsx`, 3.859 l.)

- Mapa con zoom y desplazamiento, niebla, rutas con su alarma, iconos (⚒ obras, ☠ piratas, 🔥 rebeldes, flotas con
  rumbo siempre visible, atalayas sombreadas como influencia).
- Al pulsar un sistema: mapa táctico orbital (estrella, planetas, cinturones, estaciones, anomalías) y fichas
  (guarnición, legiones, gobernador rival, instalaciones).
- Clic derecho para soltar una flota en un destino.
- Paneles: Logística, Gobierno, Guerra, Empíreo, Inteligencia, Comunicador, Mando rival, Cogitadora, Templo.
- Ranuras de guardado (`/api/cruzadas`) y pantalla de inicio (`Inicio.tsx`): Nueva Cruzada, Continuar, Escaramuza,
  Salir.
- Intro cinemática (`IntroCruzada.tsx`) con «No Throne Owns the Living», el discurso del Rey Anarquista.

## 5.8 Posibles actualizaciones

- **Tamaños de galaxia** (pequeña 150, normal 270, enorme 450) y número de rivales configurable.
- **Eventos galácticos** por semilla: tormentas disformes que cierran rutas durante varios turnos, ecos de
  la Gran Grieta, migraciones de pecios.
- **Minimapa** y filtros de capa (económica, militar, diplomática, lealtad).
- **Historial de turnos** navegable: «¿qué pasó en el turno 23?», con el registro de cada subsistema.
- **Autoguardado por turno** con la posibilidad de volver N turnos atrás (el estado es pequeño).

## 5.9 Ideas nuevas

- **Condiciones de victoria múltiples**: dominación, revolución (todos los mundos rivales sublevados), disformidad
  (completar la Esfera de Dyson Oscura y abrir un portal), diplomacia (coalición anarquista con T'au y orkos).
- **Estaciones del año galácticas**: cada 25 turnos cambia la «marea disforme» y favorece a un dios distinto.
- **Mapa vivo**: el fondo galáctico cambia de tono según quién domina cada región (rojo anarquista que se extiende).
- **Crónica ilustrada al final**: un PDF/álbum con el mapa en momentos clave, las batallas y las frases de los caudillos.
- **Partida compartida asíncrona**: dos jugadores con su propio Rey en la misma semilla, turnos por correo/archivo.

**Niebla de prospección:** la riqueza y el agua de un sistema, y la habitabilidad y los recursos de sus mundos, solo se ven tras sondearlo (sonda o nave científica). Antes, el panel muestra «❔ sin sondear», el mapa no marca mundos colonizables 🌱 y Circe no los cuenta. La partida empieza con una nave científica (el Ojo de la Comuna), que sale en automático a sondear los vecinos.
