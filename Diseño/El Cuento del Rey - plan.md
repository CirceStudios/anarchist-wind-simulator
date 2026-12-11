# 📖 El Cuento del Rey — jugar la Gran Cruzada como un cuento

Propuesta del 2026-12-11.

**Idea del usuario.** Jugar debe ser como un cuento, usando todos los sistemas que ya existen:
- El Rey es un avatar que vive en palacio.
- Antes de mandar, parlamenta con los personajes IA (NPCIA).
- Cuando ha decidido, va a su **mesa de mando**.
- El mapa galáctico ya no abre la partida: primero se habla con los personajes, en las **estancias**.
- Todo empieza unos meses después de la Revuelta, en la **Sala de Asambleas**. Allí alguien recuerda Roma: los
  verdaderos emperadores los elegía la voz del pueblo, para defenderlo en tiempos de necesidad.

## El ritmo de un turno: «una jornada en palacio»

1. **Amanece en palacio.** Al empezar cada jornada, el Cronista narra con narrador omnisciente lo que trae el día:
   la carta que ha llegado, quién espera audiencia y qué se rumorea en los pasillos.
2. **Las estancias.** El Rey recorre el palacio y parlamenta con quien quiera:
   - Circe, la Cogitadora y la Dama del Recuerdo.
   - Los caudillos, por el Comunicador de la Sala de Embajadas.
   - Los dioses, en el Templo.
   - La Llama Negra y el enclave pirata.
   - Los gobernadores, en la Asamblea.

   Lo que se acuerda en esas charlas se convierte en **acuerdos**. Es la misma pieza que ya saca el lote de órdenes
   en la Sala de gobierno (`traducirOrdenes`): nada se ejecuta solo.
3. **La mesa de mando.** El mapa galáctico de ahora es la mesa de guerra del palacio. Se abre con los acuerdos del
   día preparados para confirmar, y ahí el Rey hace de comandante: mueve flotas, construye y pasa turno.
4. **El anochecer.** Al pasar turno, el Cronista cierra la jornada como una página de las Crónicas (lo que salió
   bien y lo que costó), y el Rey vuelve a despertar en palacio.

## Las estancias (todas existen ya; cambia cómo se llega a ellas)

| Estancia | Qué hay | Sistema que usa |
|---|---|---|
| 🏛 Sala de Asambleas | Gobernadores, sindicatos, votaciones; el prólogo | `politica.ts` (Asamblea, sindicatos, agendas) |
| ♛ Salón del Trono | Sala de gobierno grande + vista rápida | `SalaGobierno`, `VistaRapida` |
| 🜏 Cuartel de la Legión | Circe: consejo, misiones, audiencias | `consejo.ts`, `circemision.ts` |
| ⚙ Gabinete de la Cogitadora | Consejos, informe de situación, lecciones | `CogitadorGalaxia`, `InformeSituacion` |
| 🪶 Biblioteca | La Dama del Recuerdo: rimas, leyendas, el cofre | `becquer.ts` |
| 📡 Sala de Embajadas | Caudillos, Llama Negra, Morvax, propuestas | `ComunicadorPanel`, `AliadoCanal`, `EnclaveCanal` |
| 🕯 Templo | Los cuatro dioses y los Dioses Menores | `Templo`, `empireo.ts` |
| 🕵 Sala de Inteligencia | Espías y Mando Central | `InteligenciaPanel` |
| 🍷 Comedor, jardín, aposentos y sala de duelos | Las escenas de palacio | salas de `becquer.ts` |
| 🗺 Mesa de mando | El mapa galáctico | `Galaxia` |

## El prólogo: «Unos meses después de la Revuelta»

- **El escenario.** La Sala de Asambleas de Roca Negra, llena: delegados de las comunas, sindicatos, milicianos y
  Circe en una columna.
- **Roma.** Una vieja delegada (o un archivero) recuerda Roma: en las horas de peligro, el pueblo daba la voz a
  uno solo para que lo defendiera, y cuando el peligro pasaba, volvía al arado. Los verdaderos emperadores no
  heredaban la corona: los aclamaba el pueblo.
- **La aclamación.** La Asamblea aclama al Rey Anarquista: no como amo, sino como «la última palabra cuando hace
  falta hierro contra el Imperio».
- **Cómo se juega.** El Rey contesta escribiendo, con su voz y no con un menú, y la Asamblea reacciona. La
  respuesta deja un primer rasgo de carácter y el primer Respeto.
- **El enlace con el tutorial.** El turbotutorial se vuelve el «capítulo 1» del cuento: la Dama del Recuerdo
  narra la primera jornada.

## Fases (con parada para revisar al final de cada una)

- **A · El palacio como pantalla de inicio.**
  - La partida abre en el palacio, con las estancias como lugares pulsables sobre una ilustración.
  - El avatar del Rey aparece en la estancia donde está.
  - La mesa de mando abre el mapa de siempre.
  - Desde el mapa se vuelve a palacio.
- **B · El prólogo de la Asamblea.**
  - La escena de Roma y la aclamación, narrada y con voz.
  - Se juega escribiendo.
  - Al acabar, la primera jornada.
- **C · La jornada.**
  - El amanecer narrado, y quién pide audiencia (lo que ya existe: audiencias de Circe, llamadas, sindicatos,
    misiones y avisos).
  - Los acuerdos que salen de cada charla se acumulan en el **cuaderno del Rey**.
  - La mesa de mando no se abre hasta haber parlamentado (ver decisiones).
- **D · La mesa de mando con los acuerdos.**
  - El mapa abre con los acuerdos del día listos para confirmar.
  - Al pasar turno, el anochecer narrado y la vuelta a palacio.
- **E · La Asamblea viva.**
  - La Asamblea de gobernadores (hoy, una vez cada 25 turnos) se convierte en una estancia jugable.
  - Debates, votaciones, peticiones y desplantes, con sus efectos de siempre.
- **F · Pulido.**
  - Ilustración y música por estancia, transiciones, voz del narrador en el amanecer y el anochecer, y el cuento
    entero guardado como libro.

**Lo que no cambia:** las reglas, la economía, las flotas, las batallas, la IA de los rivales, el orden del RNG y
los datos guardados. El cuento es la forma de llegar a los sistemas, no un juego nuevo.

## Decisiones pendientes del usuario

1. **¿Sustituye o convive?** ¿El modo cuento reemplaza la forma actual de jugar, o se elige al empezar la cruzada
   («Cuento» o «Comandante»)?
2. **¿Cómo de cerrada está la mesa de mando?** ¿Hay que hablar con alguien cada jornada para abrirla, o solo
   la primera vez y cuando alguien pide audiencia urgente?
3. **Ilustraciones.** Hace falta una imagen por estancia (como la del trono), o un plano del palacio. ¿Las
   hace el usuario, o se usan provisionales hasta entonces?

## Estado

Decisiones del usuario (2026-12-11):
- El cuento **sustituye** a la forma de jugar de antes.
- La mesa de mando exige **haber hablado antes con alguien** en cada jornada.
- Las ilustraciones **son del usuario**.

**Fase A, hecha.** `src/play/Palacio.tsx`:
- La cruzada empezada abre en el palacio. Tras el tutorial también se vuelve al palacio.
- Hay doce estancias pulsables, con aviso de quién espera (exigencias, audiencia de Circe, propuestas, dioses).
- El botón 🗺 Mesa de mando baja al mapa y el botón 🏰 Palacio, en la barra del mapa, vuelve.
- El Templo está cerrado si los dioses no conceden audiencia.
- El Cuartel de la Legión es una estancia propia con Circe.
- El comedor, el jardín, los aposentos y los duelos abren directamente su sala.
- En el palacio callan los avisos de la mesa de mando (decisiones y Primeros pasos).

Ilustraciones en `public/estancias/<clave>.jpg`:
- **Ya están:** `asamblea`, `jardin` (el paseo), `jardin-vacio` y `aposentos`.
- **Faltan:** `palacio` (el fondo; mientras, el del trono), `trono`, `cuartel`, `gabinete`, `biblioteca`, `embajadas`,
  `inteligencia`, `templo`, `comedor` y `duelos`.

Nuevo retrato de Circe (androide de runas violetas) en `public/retratos/circe.jpg`.

La guerrera del balcón en llamas está pendiente de que el usuario diga quién es.

**Fase B, hecha** (`src/play/Prologo.tsx`). Cambio del usuario: todo empieza con **un desayuno del Rey con la Dama y
Circe**.
- Primero, el desayuno: Circe avisa de que la Asamblea quiere verlo y el Rey habla escribiendo.
- Luego, la Sala de Asambleas: Ysolda, la archivera, recuerda Roma (Cincinato, «imperator» como aclamación que
  el pueblo da y quita), la sala aclama al Rey y el Rey responde.
- Lo que dice deja huella **una sola vez**: Respeto de −5 a +10 y un rasgo, guardados en `g.cuento`.
- Narrado con narrador omnisciente y la voz de la cronista.
- En una cruzada nueva va antes del tutorial. Al acabar, la Dama lo lleva a la mesa de mando y empieza el
  tutorial **sin los tres primeros pasos** (presentación, «la tierra que pisas», «hierro contra el Imperio»), que
  el prólogo ya cuenta.
- En el palacio, «📖 Cómo empezó todo» lo vuelve a contar (sin efectos).

Falta la ilustración del desayuno: `public/estancias/desayuno.jpg`. Mientras tanto se usa la de los aposentos.

**Fase C, hecha** (`src/play/galaxia/cuento.ts`, Palacio, BecquerPanel):
- **La jornada**: cada turno amanece en palacio, una sola vez, narrado y leído por la cronista. Cuenta qué trajo la
  noche, quién llega, quién se va y quién espera. Al pulsar «Fin de turno» se vuelve a palacio.
- **La mesa de mando está cerrada** hasta haber parlamentado esa jornada. Cuenta entrar en cualquier estancia con
  gente (todas salvo Inteligencia) o llevar a un huésped a una sala. La Asamblea del prólogo también cuenta.
- **Huéspedes** (petición del usuario: «todos los personajes podrán ir y venir al Reino si así lo desean y si se
  les invita»):
  - Con «✉ Invitar a palacio» se invita a cualquiera con quien se pueda hablar: caudillos con contacto, Vhorska,
    Morvax si se encontró el enclave, y los dioses.
  - Las ganas de venir salen de su alma y del tratado. Una buena carta convence a los dudosos.
  - Contestan en personaje con DeepSeek. Llegan la jornada siguiente y se quedan tres.
  - Quien tiene muchas ganas se presenta por su cuenta de vez en cuando. Para eso se usa un dado propio que no
    toca el RNG.
  - Desde la tira de huéspedes se les lleva al comedor, al jardín, a los aposentos o a la sala de duelos, o se les
    despide.
  - En las salas solo se sienta quien está en palacio: Circe y la Cogitadora, que viven allí, y los huéspedes.
- **El cuaderno del Rey** (📓) apunta por jornada con quién parlamentó, las invitaciones, las llegadas y las marchas.

Pendiente para la D: los **acuerdos** sacados de las charlas, que la mesa de mando abra con ellos, y el anochecer
narrado.

**Fase D, hecha** (`galaxia/cuento.ts`, `MesaAcuerdos.tsx`):
- **Acuerdos de la jornada**:
  - Al bajar a la mesa de mando, DeepSeek repasa lo hablado ese día: Circe, la Cogitadora, la Dama, Vhorska,
    Morvax, los caudillos (charla y propuestas) y las escenas de las salas.
  - Saca de 0 a 6 acuerdos, promesas u órdenes, con quién se hicieron.
  - Salen en un panel sobre el mapa (arriba a la izquierda, plegable). Se tachan a mano al cumplirlos y se apuntan
    en el cuaderno.
  - Si se vuelve a palacio y se habla más, al bajar se vuelven a sacar sin perder las marcas.
- **El anochecer**:
  - Al pulsar «Fin de turno» se toma la jornada que acaba (cuaderno, acuerdos y si se cumplieron, charlas, hechos
    del diario y huéspedes) y se narra con narrador omnisciente mientras deliberan los imperios.
  - El palacio lo muestra y lo lee al amanecer, antes del parte del día. Si llega tarde, aparece en cuanto está.
- Del parte de la noche se quitan la producción, los convoyes y las botaduras.

**Fase E, hecha** (`AsambleaViva.tsx`, `galaxia/cuento.ts`):
- **La escena**: entrar en la Sala de Asambleas abre una escena con la ilustración del usuario
  (`public/estancias/asamblea-viva.jpg`: Ysolda, el Rey, la Dama y Circe a la mesa redonda). Lo mismo se ve en la
  tarjeta del palacio.
- **Ysolda** abre la escena con una frase fija que depende del Respeto y de las exigencias pendientes. Por debajo de
  15 recuerda que la voz que se da también se quita. Su retrato es `public/retratos/ysolda.jpg`.
- **Lo que hay sobre la mesa**: las exigencias de los sindicatos con su plazo, la última Gran Asamblea y la barra de
  «La voz que te dieron» (el Respeto).
- **El Rey habla a la sala**: DeepSeek, con narrador omnisciente, narra la reacción con voces concretas. La primera
  intervención de cada jornada mueve el Respeto de −3 a +4; las siguientes solo se narran.
- **Lo dicho en la Asamblea** entra en los acuerdos del día y en el anochecer, y queda en el cuaderno.
- **Lo mecánico** (presupuesto, gobernadores, pactos, exigencias y órdenes) sigue en «📜 Registro de gobierno»,
  que se abre encima.
- **Arreglo**: en el Chromium actual `scrollIntoView` devuelve una promesa. Un efecto de React que la devuelva
  rompe la página, así que esos efectos siempre van con llaves.

**Ilustraciones (2026-12-11)**: el usuario mandó todas las estancias. Están en public/estancias:
palacio (el castillo sobre el acantilado), trono, cuartel (la armería), gabinete (el consejo de guerra), biblioteca,
embajadas, inteligencia, templo, comedor (el comedor popular de la catedral), duelos, desayuno y asamblea-viva.
En el prólogo: el desayuno usa desayuno.jpg; la aclamación usa trono.jpg, por el estandarte «Ni dios, ni señor,
ni rey»; el cierre usa palacio.jpg.

**Recuerdos de palacio en la mesa de mando** (`recuerdosPalacio` en `galaxia/cuento.ts`):
- Se inyectan desde `contextoRed` (`alma/red.ts`), así que llegan a todas las charlas con alma: Circe, la
  Cogitadora, Vhorska, Morvax, los caudillos (en sus charlas y en sus iniciativas) y los dioses del Templo.
- Cada personaje recuerda:
  - las escenas de las salas en que estuvo: con quién, lo último que dijo el Rey, cómo acabó y quién ganó el duelo;
  - sus visitas a palacio y las invitaciones que rechazó;
  - lo que el Rey le prometió, sacado de los acuerdos, y si lo ha cumplido.
- Todos saben lo público: lo que dijo el Rey al ser aclamado y en la Asamblea.
- El prompt les pide sacarlos por su cuenta y reclamar siempre las promesas pendientes. En la prueba, Vhorska le
  pidió al Rey el mundo prometido: «Lo juraste con vino negro en la mano».

**Tutorial**: si el objetivo de un paso vive dentro de un panel o está tapado por un panel abierto, el foco ilumina
el panel entero. Antes oscurecía justo el panel que estaba enseñando.

**Escuelas, ciudadanos ilustres y arengas** (`galaxia/escuela.ts`, `galaxia/ciudadanos.ts`):
- Los edificios los gestiona su asamblea de trabajadores: son de todos y nadie los posee. Lo dice la ficha de cada uno.
- **🏫 Escuela:** va en colonias, tiene 5 niveles y da +1 de moral por nivel. Cada jornada suma talento según los niveles
  de todas las escuelas. Cada 10 puntos, alguien destaca en una escuela (sale más en la que tiene más niveles) y se
  presenta a la Asamblea.
- **El ciudadano ilustre:** DeepSeek lo crea con nombre, oficio (de artista a general), una historia de cómo le empujaron
  desde pequeño, su carácter y su manera de dar los buenos días. Ayuda a su mundo:
  - arte, cuidados y mando: +1 de moral;
  - oficio y ciencia: +4 % de producción.
- **En la Asamblea:** tienen su lista, saludan al Rey al entrar, el narrador les da voz en la sala y se puede charlar
  con cada uno.
- **Arenga:** si el discurso del Rey sube el Respeto, da +3 % de producción por punto durante 3 jornadas.
- 🎨 **Retratos con Gemini** (`imagen-proxy.ts` y `/api/imagen`):
  - La clave va en `GEMINI_API_KEY`, en `.env.local`. El modelo por defecto es `gemini-3.1-flash-image` y se cambia con `GEMINI_IMAGE_MODEL`.
  - Cada ciudadano se pinta una sola vez, con su aspecto descrito por DeepSeek. Se le pasan Ysolda, Vhorska y Circe como
    referencia de estilo. Tarda unos 8 segundos y se guarda en `data/retratos/`, junto a la partida y fuera del repo.
- 🎨 **Fotos del juego pintadas por Gemini**: `scripts/pintar_fotos.py` pinta solo las que faltan y usa como referencia
  las imágenes que ya hay en cada carpeta. El 2026-12-11 pintó 67 de una vez, en 10 minutos y sin fallos:
  - 30 edificios, con escuela y arcología;
  - 8 defensas y 6 módulos navales;
  - 9 planetas y 5 naves;
  - 10 iconos de recursos;
  - los retratos de Morvax, Brandt y Austral.

  Quedan fuera, a propósito, las unidades (son las miniaturas) y los cuatro dioses.
- 🎨 **Ilustraciones vivas** (`Ilustracion.tsx`): la noche narrada del amanecer, cada escena de palacio al acabar y las
  obras de la Dama al abrirlas. DeepSeek elige el momento y lo describe; Gemini lo pinta con el estilo de las estancias
  y con los retratos de quienes salen. Se pinta solo lo que se mira, una vez.
