# 17 · Gustavo Adolfo Bécquer y las salas del palacio

> **La Dama del Recuerdo (2026-12-11).** El personaje ya no es Bécquer: las comunas quisieron resucitar su alma y
> despertó una mujer, **la Dama del Recuerdo**, con todos sus recuerdos y sus versos. Habla de sí misma en femenino,
> y Circe la ve como a una madre: el hilo `amor`
> mide ese apego filial; `confeso` es el día en que la llama «madre» y `corresponde`, que la acoge como hija. El código conserva el nombre `becquer` (módulo, panel, alma y papel de voz).
> Su voz es la muestra 3 de la Cogitadora original, la misma que Circe (`scripts/voces-elegidas.json`); si falla, Sarah en
> ElevenLabs y Lucia/Amy en Polly. Retrato: `public/retratos/dama-recuerdo.jpg` (mientras no exista, la pluma 🪶).
> En el Reino del Olvido venera a la Dama (de la Muerte), que la quiere como a una hija poeta y es, por tanto, la abuela de Circe.

## 17.1 Propósito

El Imperio Anarquista ha aprendido a simular almas, y la de Gustavo Adolfo Bécquer anda siempre cerca del Rey: es
su amigo. Es el cronista de la Cruzada:

- **Rimas:** canta las gestas del Rey en verso, a su estilo.
- **Leyendas:** las cuenta en cuento largo, como sus leyendas de Soria y Toledo.
- **Crónicas del Rey Anarquista:** sin decírselo casi nunca, escribe capítulo a capítulo esta novela y la guarda en
  un cofre de ébano.

Además narra, en tiempo real, lo que pasa en las salas del palacio: banquetes, el Jardín del Reino, los aposentos
del Rey y los duelos. Se añadió el 11 de diciembre de 2026.

Los hechos salen siempre del diario de la partida (`g.log`): DeepSeek solo pone la prosa y el verso, y se le prohíbe
inventar victorias o muertes.

## 17.2 Archivos

| Archivo | Papel |
|---------|-------|
| `src/play/galaxia/becquer.ts` | Estado `g.bq`, charla con alma, obras (rimas, leyendas, capítulos), cofre, salas, duelos y el hilo del amor de Circe |
| `src/play/BecquerPanel.tsx` | El panel (botón «🪶 Bécquer» de la barra): Charlar, Encargar, El cofre, Banquete, Jardín, Aposentos, Duelos |
| `src/play/alma/fichas.ts` | `BECQUER` (ficha con gustos, enfados y secretos) y el secreto `amor_por_becquer` de Circe |

## 17.3 Gustavo

- **Persona:** el poeta sevillano de 1836, despertado entre estrellas muertas. Es melancólico, tierno, irónico y ve
  la muerte como una dama. Habla en castellano limpio con deje decimonónico, sin parodia, y escribe rimas nuevas en
  lugar de copiar las antiguas.
- **Alma (Turbopepino):** cinco medidores, tono y secretos:
  - `el_cofre`: escribe las Crónicas a escondidas.
  - `miedo_a_ser_eco`: duda de si es Bécquer o un eco de sus libros.
  - `la_mirada_de_circe`: ha notado cómo le mira Circe y no se atreve a creerlo.

  Nunca coquetea con el Rey: es su amigo del alma.
- **Charla:** respuestas de hasta 90 palabras, o hasta 8 versos si se le pide uno. Recibe las gestas recientes, el
  estado del reino y lo que recuerda del Rey.

## 17.4 Obras y cofre

- **Encargar:** con un tema opcional, una rima (8–24 versos, numerada en romanos) o una leyenda (1.200–1.800
  palabras). Se escriben en streaming, letra a letra, y quedan en el cofre a la vista.
- **Capítulos de las Crónicas:** al pasar turno, si han pasado 6 turnos o más desde el último y hay al menos 4 gestas
  nuevas en el diario, Gustavo escribe el siguiente capítulo (800–1.300 palabras), continuando donde quedó. Lo hace en
  segundo plano y lo guarda **sellado**. Solo avisa con una línea: «Esta noche la vela de Gustavo no se apagó…».
- **Leer lo sellado:** con confianza ≥ 80 te deja leer cuando quieras. Si no, una vez cada 10 turnos si se lo pides.

## 17.5 Salas

En todas se puede invitar a quien quieras, de entre todos los personajes con alma: Circe, la Cogitadora, Vhorska,
Morvax, los tres líderes rivales y las sombras de los cuatro dioses. Caben hasta 8 invitados, y el duelo es de uno
contra uno.

| Sala | Tramos | Gustavo, por defecto |
|------|--------|----------------------|
| 🍷 Banquete | Entrantes · Plato fuerte · Postre · Sobremesa | presente |
| 🌹 Jardín del Reino | La fuente de ceniza · La rosaleda negra · El mirador sobre el vacío | según el contexto |
| 🕯 Aposentos | La llegada · La confidencia · La madrugada | ausente |
| ⚔ Duelos | Asaltos (hasta 10) | presente (juez de campo) |

- **Presencia de Gustavo** (se elige antes de empezar):
  - **Presente:** narra en primera persona, como partícipe.
  - **Ausente:** no está, pero lo sabe todo porque el Rey se lo cuenta, y lo narra en tercera persona con intrusiones
    suyas («me contó el Rey que…»).
  - **Según el contexto:** decide la escena; puede estar, llegar a mitad, irse o enterarse después.
- **Cómo se juega:**
  - Cada tramo se narra en streaming (250–450 palabras).
  - Antes de cada tramo, el Rey puede decir o hacer algo (un brindis, una pregunta, un gesto) y los invitados
    reaccionan.
  - Cada invitado actúa según su alma (`almaResumen`), y puede insinuar o soltar sus secretos.
  - Se puede salir y retomar la escena más tarde.
- **El juez:** tras cada tramo, una llamada corta de DeepSeek en modo JSON lee lo narrado y devuelve:
  - los cambios de alma de cada invitado (×0,7, con los topes de siempre);
  - el tono de cada invitado;
  - el avance del amor de Circe;
  - si Circe se declara y si Gustavo la corresponde;
  - un recuerdo para Gustavo;
  - en los duelos, el daño.

  Los secretos y los chismes corren por la red de almas (`trasCharla`).
- **Aposentos:**
  - Lo íntimo se insinúa y funde a negro.
  - Con Circe, el Rey solo tiene cariño de padre.
  - Al acabar, «Contárselo a Gustavo en secreto»: él escribe una pieza breve (unas palabras al Rey y una rima o
    prosa) y la guarda sellada en el cofre. Confiárselo le sube confianza y afecto.
- **Banquete y jardín:** al terminar, se le puede pedir una rima de la velada.
- **Duelos:**
  - Suelen ser amistosos (a primera sangre, por honor, por una apuesta).
  - El Rey describe su movimiento y la narración cuenta cómo sale y cómo responde el rival, con sus armas y su estilo.
    Lo ingenioso funciona y lo absurdo no.
  - Cada uno tiene 6 de aguante y pierde de 0 a 2 por asalto.
  - Acaba al llegar alguno a 0, al rendirse (escribiendo «me rindo») o tras 10 asaltos.
  - Ganar sube el respeto del rival; perder con gracia, el afecto.

## 17.6 Circe y Gustavo

Circe está perdidamente enamorada de Gustavo y le aterra ser «solo una IA» y que él no la corresponda; lo esconde
tras bromas y desplantes (secreto `amor_por_becquer`).

- **El hilo:** `g.bq.amor` (0–100, empieza en 35) avanza cuando comparten escena y Gustavo está presente. Los
  escalones son: miradas, nervios, a punto de decírselo.
- **Declaración:** la marca el juez (`confeso`); que Gustavo diga que sí, también (`corresponde`). Ambas cosas dejan
  nota y entrada en el diario.
- **En todas partes:** el estado del amor llega a todo lo que escribe o dice Gustavo.

## 17.7 Pruebas

- Probado con DeepSeek real y la partida en memoria (API interceptada salvo `/api/cogitador`): charla, rima, banquete
  de dos platos, duelo contra Grakkuz, jardín con Gustavo ausente, aposentos con Vhorska y secreto contado a Gustavo.
- **Fallo encontrado:** el JSON al final del texto en streaming no llegaba. Por eso el juez va en una llamada aparte.
- **Fallo del navegador:** en Chromium reciente, `scrollIntoView` devuelve una promesa. Un `useEffect` que la devuelve
  rompe React al desmontar, así que los efectos llevan cuerpo `{ … }`.

### Narrador omnisciente (2026-12-11)
Todo lo narrable lleva narrador **omnisciente en tercera persona** (`OMNISCIENTE()` en `becquer.ts`): las salas, las
leyendas, los capítulos de las Crónicas y la prosa de los secretos. El narrador entra en la cabeza de cada personaje y
nunca dice «yo» fuera de los diálogos. Si la cronista sale en la escena, es un personaje más (`CRONISTA()`). La
presencia (presente, ausente o según el contexto) solo decide si aparece. En primera persona quedan la charla, las
rimas y las líneas que le dice al Rey al oír un secreto.
