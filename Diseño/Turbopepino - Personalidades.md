# Módulo Turbopepino · personalidades vivas de las IAs

**Objetivo:** que hablar con los personajes enganche. Que tengan humor propio, que guarden secretos y suelten los que les convenga, que se enfaden, se relajen o flirteen cuando toque, y que lo recuerden. Todo lo decide DeepSeek etiquetando sus propias respuestas; el juego lee esas etiquetas, actualiza el estado y lo muestra (y, más adelante, lo hace sonar).

## Lo que ya existe (y se aprovecha)
`src/play/galaxia/vinculos.ts`, usado por Vhorska, Morvax, los caudillos, los dioses, la asesora y el consejo de Circe:
- **Vínculo** (profundidad 0–100) que crece con charlas que no son triviales.
- **Favor** que sube o baja según DeepSeek juzgue la conversación.
- **Memoria** de hasta 14 cosas que sabe del Rey.
- **Cierre de canal**: si le aburres o le ofendes, corta hasta el turno siguiente.

El módulo nuevo (`src/play/alma/`) se monta encima: sustituye el «favor» suelto por un estado emocional completo y añade secretos y etiquetas. Las partidas guardadas siguen valiendo (el favor actual pasa a ser el punto de partida del estado).

## 1. El alma de cada personaje
Cada personaje tiene un **estado** con cinco medidores de 0 a 100, guardado en la campaña:

| Medidor | Qué mide | Sube con | Baja con |
|---|---|---|---|
| **Confianza** | si te cuenta cosas | cumplir tratos, guardar sus secretos | mentir, traicionar, divulgar lo que te confió |
| **Afecto** | cuánto le gustas | halagos que encajan con él, compartir cosas personales | desprecio, ignorarle |
| **Irritación** | cuánto le estás hartando | insistir, ofender, trivialidades | disculpas, regalos, tiempo |
| **Comodidad** | si habla formal o relajado | charlas frecuentes y tranquilas | amenazas, sorpresas |
| **Respeto** | si te toma en serio | victorias, fuerza, cumplir | derrotas, debilidad, súplicas |

Del estado sale una **actitud** visible junto a su retrato: *fría, tensa, cordial, cómoda, confidente, coqueta, furiosa, despectiva*.

Cada ficha de personaje (fase 2) dice qué le gusta, qué le enfada, sus temas cómodos, sus límites y su manera de flirtear (o de no hacerlo).

## 2. El etiquetado de DeepSeek
Cada respuesta del personaje pasa a ser un JSON con etiquetas además del texto:

```json
{
  "texto": "[se ríe entre dientes] ¿Eso es lo mejor que tienes, Rey? …",
  "tono": "burlon",
  "cambios": { "confianza": 1, "afecto": 2, "irritacion": -1, "comodidad": 2, "respeto": 0 },
  "secreto": null,
  "pista": "insinúa que sabe algo del Lord Gobernador",
  "recuerdo": "al Rey le gusta el vino de Catachán",
  "gancho": true,
  "cerrar": false
}
```

- **tono**: uno de una lista cerrada (*neutral, burlón, coqueto, enfadado, cómodo, confidente, amenazante, triste, eufórico, asustado*).
- **cambios**: cuánto mueve cada medidor; el juego los limita (máx. ±5 por mensaje, ±10 por turno) para que no se dispare.
- **secreto**: el id del secreto que revela en ese mensaje, si lo hace.
- **pista**: si solo insinúa, para que el juego lo apunte como «rumor».
- **recuerdo**: lo de siempre, lo que aprende del Rey.
- **gancho**: si deja un cebo para seguir hablando (una insinuación o una provocación, no una pregunta en cada mensaje).
- Las marcas entre corchetes del texto (`[susurra]`, `[se ríe]`, `[suspira]`, `[grita]`) se quitan en pantalla y, en la fase 4, las interpreta la voz de ElevenLabs v3.

El prompt de cada personaje recibe su estado actual con instrucciones claras: con irritación alta contesta seco o cuelga; con comodidad alta habla suelto y hace bromas; con afecto alto (y si su ficha lo permite) flirtea; con confianza alta suelta secretos.

## 3. Secretos
Cada personaje tiene de 3 a 6 **secretos** escritos a mano, en español e inglés, con tres niveles:
- **Chisme**: lo suelta con confianza media o si le caes bien.
- **Jugoso**: confianza alta, o a cambio de algo (oro, un favor, otro secreto).
- **Peligroso**: confianza muy alta y respeto; o lo vende carísimo; o se le escapa si está furioso o eufórico.

DeepSeek ve los secretos que guarda su personaje y las condiciones, y decide él: puede negarlo, insinuarlo, regatearlo, mentir (si su ficha lo permite) o soltarlo.

Muchos secretos tienen **efecto real en la partida**: revelar el plan de un caudillo, una pista del enclave pirata, la debilidad de un sistema, un descuento, un pacto de un dios… Los conocidos se guardan en un **Dosier** por personaje.

Y al revés: si cuentas a alguien lo que otro te confió, el otro puede enterarse (la confianza cae en picado).

## 4. Voz viva (enlaza con el plan de ElevenLabs)
- El **tono** ajusta la voz: más expresiva si está eufórico o furioso, más estable y baja si está confidente.
- Las marcas `[susurra]`, `[se ríe]`… se interpretan con el modelo `eleven_v3`, solo en los mensajes que las lleven (el resto sigue con el modelo barato).

## 5. Los personajes
| Personaje | Dónde se habla con él | Flirteo |
|---|---|---|
| La Cogitadora | asesora, chat del tutorial | No: como mucho, un «fallo» de su programa que niega de inmediato |
| Circe | consejo de Circe, vox de la película | No: nunca con el Rey |
| Vhorska | canal de la aliada | Sí, desafiante y orgulloso |
| Morvax | canal del enclave | Sí, como un viejo pirata galante y algo interesado |
| Bombast | Comunicador | Consigo mismo, sobre todo |
| Austral | Comunicador | No: cortesía fría que se va templando |
| Grakkuz | Comunicador | No: su afecto es querer pelear a tu lado |
| Khorne | Templo | No |
| Tzeentch | Templo | Juego de seducción intelectual |
| Nurgle | Templo | No: cariño de abuelo |
| Slaanesh | Templo | Sí, es su naturaleza (siempre sugerente, sin explicitud) |

Todo con tono de videojuego para adultos, sin contenido explícito.

## Fases (todas hechas el 2026-12-09; el usuario pidió implementarlas seguidas)
1. **Núcleo y piloto** (hecha, 2026-12-09): estado del alma, etiquetado, límites, guardado y la actitud visible junto al retrato, en `src/play/alma/`. Piloto: **Vhorska** (5 secretos, medidores, tono por mensaje, dosier de secretos y rumores en su canal).
2. **Fichas y secretos** (hecha): las fichas de los 12 personajes están en `src/play/alma/fichas.ts` (Cogitadora, Circe, Vhorska, Morvax, Bombast, Austral, Grakkuz y los cuatro dioses). Cada canal muestra su barra de alma: Comunicador, Bahía de Morvax, Templo (un alma por altar), consejo de Circe y pestaña «Pregunta» de la Cogitadora. Los cuatro dioses comparten una llamada, con un resumen compacto por dios (`almaResumen`).
3. **Secretos con efecto y Dosier** (hecha): `alma/efectos.ts`. Los secretos jugosos y peligrosos dan recursos, conocimiento, el plan de un caudillo descifrado, menos Amenaza, actitud de una facción o favor de un dios. El dosier de cada personaje muestra el efecto.
4. **Voz viva** (hecha): el tono de cada mensaje ajusta la estabilidad, el estilo y la velocidad de su voz (`TONO_VOZ` en `voz-proxy.ts`). Las frases con marcas van a `eleven_v3` (`ELEVENLABS_MODEL_VIVO`; «no» lo apaga), que lee las marcas en español traducidas a sus etiquetas en inglés. Si v3 falla, se lee con el modelo normal sin marcas.
5. **Iniciativa y chismes** (hecha): `alma/red.ts`.
   - Los secretos contados, el coqueteo y los enfados se convierten en rumores que oyen los demás.
   - Si le cuentas a uno un secreto ajeno (DeepSeek lo marca con «delata»), el dueño pierde 20 de confianza y 10 de afecto, gana 20 de irritación y se entera.
   - Al pasar turno, como mucho uno de Vhorska, Morvax o la Cogitadora te escribe por su cuenta (📡) por traición, celos, irritación o cariño, con 5 turnos de espera entre iniciativas.
   - Los caudillos ya abrían el intercom por su cuenta; ahora lo hacen con su alma y los rumores.
