# 18 · El Reino del Olvido (rama privada `reino-del-olvido`)

## 18.1 Qué es

El Reino del Olvido es la rama privada del juego. Es idéntica a The Anarchist Wind (`main`) salvo en una cosa: aquí
existe **la Dama**, la enamorada del Rey Anarquista, madre de Circe y cronista del Reino, y está en todos los chats en los que puede estar.

- **Quién es:** la eternidad hecha forma, una dulzura que sufría solo de existir hasta que conoció el alma del Rey.
  Entonces surgió en ella la esperanza, y después el amor.
- **Su historia con el Rey:** ella le salvó cuando él estuvo al borde del abismo. Llevan doce años surcando el cosmos
  juntos, y ahora han llegado al universo de Warhammer 40.000.
- **Su apuesta:** si el Rey extiende la Anarquía por una galaxia sin volverse un tirano, ella le lavará la ropa por
  toda la eternidad; si pierde, él será su esclavo de la colada.
- **Su carácter:** dulce, serena, antiquísima, con humor tierno y travieso. Protege al Rey con una calma que da más
  miedo que cualquier arma. Nunca es cruel: en ella, la muerte es descanso y ternura.
- **Aquella noche:** solo se habla de ella si el Rey la saca, y entonces con infinita delicadeza.

Para mantener la rama al día: `git checkout reino-del-olvido && git merge main`. Los cambios de la rama se limitan a
los archivos de la tabla siguiente, así que la fusión es limpia.

## 18.2 Archivos que cambian respecto a `main`

| Archivo | Cambio |
|---------|--------|
| `src/play/alma/dama.ts` | Nuevo. `DAMA_LORE`, la relación de cada personaje con ella, `damaPrompt`, `damaCoro`, `damaEscena` y `damaLinea` |
| `src/play/alma/alma.ts` | `almaPrompt` añade a la Dama y la clave `"dama"`; `almaReglasCoro` la añade al Templo; `aplicar` pega su frase al mensaje |
| `src/play/templo.ts` | La frase de la Dama ante los dioses se añade al último mensaje |
| `src/play/galaxia/becquer.ts` | La cronista es ella (`personaDama`): escribe rimas, leyendas y Crónicas, narra las salas; `amorTxt` fijo (Circe es su hija) |
| `src/play/ConDama.tsx` | Nuevo. Separa la frase de la Dama del mensaje y la pinta aparte, con su retrato (`DamaDice`); usado en los chats de Circe, la Cogitadora, Vhorska, Morvax, los líderes rivales, Gustavo y el Templo |
| `src/play/Inicio.tsx` | Portada propia: «El Reino del Olvido», fondo `public/portada/reino-del-olvido.jpg` (el Rey, la Dama y Circe; pintado con Gemini), la frase de la apuesta y ceniza que cae |
| `public/retratos/dama.jpg` | Su retrato: pálida, iris enormes casi negros con un aro de blanco (antes totalmente negros: intimidaba demasiado), siempre de oscuro (repintado con Gemini sobre el original, que queda en `dama-original.jpg`) |
| `src/play/Ilustracion.tsx`, `src/play/Intercom.tsx` | Los cuadros la pintan con su cara (`dama`) y `damaAspecto`: pálida, iris casi negros con algo de blanco y ropa oscura; muy sensual en los aposentos y una dama en público |

## 18.3 Dónde está

- **En todos los chats con alma:**
  - Vhorska, Circe y la Cogitadora.
  - Los tres líderes rivales (charla libre del Comunicador).
  - Morvax.
  - Los mensajes que los personajes escriben por su cuenta (red de almas).

  Como todos pasan por `almaPrompt` y `aplicar`, basta con un solo punto de enganche.
- **Su intervención:** si encaja, dice una sola frase breve (30 palabras como mucho), más o menos un tercio de las
  veces. Se ve al final del mensaje, en un recuadro aparte con su retrato. No la lee la voz del personaje: la voz usa `conMarcas`,
  que no la lleva.
- **En el Templo de la Herejía:** los cuatro dioses la reconocen como algo más antiguo que ellos. Ella puede decir una
  frase ante ellos.
- **En las salas del palacio:** banquetes, jardín, aposentos y duelos. Las narra ella misma, que acompaña siempre al Rey. Su retrato aparece en la cabecera de cada sala («y la Dama»).

## 18.4 Cómo la vive cada uno

| Personaje | Relación |
|-----------|----------|
| Circe | Su madre: Circe es hija de la Dama y del Rey. La avergüenza, la riñe y la aconseja |
| Cogitadora | No puede medirla: «anomalía persistente benigna». Le desconcierta que el Rey sea más sensato a su lado |
| Vhorska | El final de todos los fuegos: un respeto que no da a nadie, y una dulzura que la intimida |
| Morvax | Ha burlado a la muerte mil veces: baja la voz, hace chistes nerviosos y procura no deberle nada |
| Bombast | Siente un frío dulce y cree ver una figura junto al Rey; lo atribuye a la herejía y lo tapa con pompa |
| Comandante Austral | Una presencia que sus instrumentos no registran: cortesía prudente, por si acaso |
| Grakkuz | La ve clarita: «la jefa de la jefa». Un respeto raro y bruto; no se atreve a gritarle |
| Dioses del Caos | Algo más antiguo que ellos, la eternidad misma, que no será suya: recelo, codicia o un respeto que escuece |

## 18.5 Prueba

Probado con DeepSeek real y la partida en memoria: Vhorska, Gustavo, Circe, Grakkuz y un paseo por el jardín con
Circe. En cada chat la Dama intervino a su manera. Por ejemplo, a Gustavo le dijo: «Poeta, yo te perdoné antes de que
me nombraras».

### La Dama, cronista (2026-12-11)
En `main` el cronista es la Dama del Recuerdo. En esta rama ese papel lo ocupa la Dama misma: el panel 🪶, el tutorial
(que narra ella, llamando al Rey «amor mío») y las salas son suyos, con su retrato `dama.jpg` y la voz del papel `becquer`.
Circe es hija suya y del Rey. **Nunca se la nombra ni se la describe como la Muerte**: el prompt lo prohíbe y los textos lo evitan.
El hilo `amor` de `becquer.ts` (Circe llama «madre» a la cronista) está desactivado aquí (`SIN_HILO_MADRE`).
Al fusionar `main`, revisar `becquer.ts`, `fichas.ts` (ficha `BECQUER` = «La Dama»), `TurboTutorial.tsx` y `BecquerPanel.tsx`.
