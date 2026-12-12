# The Anarchist Wind · Especificación completa del proyecto

> Simulador personal de Warhammer 40.000 para aprender a jugar con **The Anarchist Wind** (Chaos Space Marines,
> destacamento Renegade Raiders) y, sobre él, una gran campaña estratégica, **la Gran Cruzada**, poblada por IAs
> con personalidad (DeepSeek) y voces (Amazon Polly).
>
> Documento generado el 8 de diciembre de 2026 a partir del código (unas 61.000 líneas de TypeScript/React) y del
> historial de diseño. Cada capítulo describe **qué hay**, **cómo funciona**, **dónde está en el código**,
> **posibles actualizaciones** e **ideas nuevas**.

## Capítulos

| Nº | Capítulo | Contenido |
|----|----------|-----------|
| 01 | [Visión general y arquitectura](01-vision-general-y-arquitectura.md) | Qué es el proyecto, pila técnica, servidor local, puentes de IA y voz, principios de diseño (determinismo, repeticiones) |
| 02 | [Partida libre: motor de reglas](02-partida-libre-motor.md) | Tablero, fases, combate, misiones del mazo 2025, estratagemas, Códice 11ª, Sala de Resolución, deshacer y repeticiones |
| 03 | [IAs y personajes](03-ias-y-personajes.md) | El Cogitador, Circe, modo película, rival DeepSeek, Archivo Táctico, profesora, Templo de la Herejía, Consejo de Circe, voces, tinta viva |
| 04 | [Tutorial y enseñanza](04-tutorial-y-ensenanza.md) | Tutorial guiado, Ultrafurulada Visual (V1–V6), Tour con foco, Turbotutorial demoníaco, Primeros Pasos |
| 05 | [Gran Cruzada: galaxia y turno](05-gran-cruzada-galaxia.md) | Generación por semilla, sistemas solares, sectores, niebla, sondas, rutas y Amenaza, fin de turno, ranuras |
| 06 | [Economía, logística y obras](06-economia-logistica.md) | Recursos ×100, instalaciones, mano de obra, almacenes por sector, convoyes, piratería, obras militares, megaproyectos |
| 07 | [Flotas, combate naval y taller](07-flotas-naval-taller.md) | Clases de nave, astilleros, movimiento, combate naval determinista, rangos, taller, daños y chatarra, abordajes |
| 08 | [Guerra terrestre y legiones](08-guerra-terrestre-legiones.md) | Guarniciones y defensas, legiones 1k/2k/3k, asaltos planetarios, veteranos, Marcas, Caídos |
| 09 | [Política y gobierno del Rey](09-politica-gobierno.md) | Respeto, asambleas y gobernadores, presupuestos, sindicatos del Caos, pactos ruinosos, Gran Asamblea |
| 10 | [Ciencia: Empíreo y árbol tecnológico](10-ciencia-empireo-tecnologia.md) | Conocimiento, árbol del Tratado, revelaciones de DeepSeek, hallazgos, Dioses Menores, espionaje propio |
| 11 | [Diplomacia, aliados y piratas](11-diplomacia-aliados-piratas.md) | Comunicador, tratados, intercepciones, doctrinas, Llama Negra, Bahía Sin Estrellas, Morvax |
| 12 | [Imperios rivales (plan D)](12-imperios-rivales.md) | Agentes, Consejo de mando, economía rival, flotas, gobierno, ciencia, espías, diplomacia y legiones rivales, panel de mando |
| 13 | [Interfaz, estética y sonido](13-interfaz-estetica-sonido.md) | Pantallas y paneles, estética rojinegra, fotos provisionales, cartas de unidad, BSO, intro cinemática |
| 14 | [Datos, persistencia y pruebas](14-datos-persistencia-pruebas.md) | data/, ranuras, borrón, claves, convenciones de código, cómo probar sin tocar la partida real |
| 15 | [Hoja de ruta e ideas nuevas](15-hoja-de-ruta-e-ideas.md) | Deuda pendiente, actualizaciones priorizadas y un banco de ideas nuevas |
| 16 | [Creador de ejércitos](16-creador-de-ejercitos.md) | Catálogo de 11ª, reglas de construcción, motor con listas, pantalla del creador, DeepSeek forma ejércitos, partidas a 2000 y 3000, tono de las IAs, equilibrio |
| 17 | [Bécquer y las salas del palacio](17-becquer-y-las-salas.md) | Gustavo Adolfo Bécquer: rimas, leyendas, las Crónicas del Rey en su cofre; banquetes, Jardín del Reino, aposentos y duelos narrados en tiempo real; el amor de Circe |
| 18 | [Cobertura de pruebas](18-cobertura-pruebas.md) | Matriz de lo que se prueba hoy, huecos conocidos y límites de la automatización |
| 19 | [El Reino del Olvido](18-el-reino-del-olvido.md) | Rama privada: la Dama del Recuerdo, enamorada del Rey, presente en todos los chats y salas; cómo la vive cada personaje |

## Cómo leer este documento

- Los nombres de archivo van en `monoespaciado` y son rutas desde la raíz del repositorio.
- «Determinista» significa que con la misma semilla y las mismas decisiones el resultado es idéntico: es la regla de
  oro del proyecto, porque permite deshacer, repetir partidas y volver a ver batallas sin guardar vídeo.
- «DeepSeek» es el modelo de lenguaje que da voz y decisión a los personajes; «Polly» es la síntesis de voz de Amazon.
  Ambos son opcionales: sin claves, el juego funciona con IA local y en silencio.
