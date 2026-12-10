# 07 · Flotas, combate naval y taller

## 7.1 Clases de nave (`galaxia/flotas.ts`, `SHIPS`)

| Nave | Tipo | Astillero ideal | Papel |
|------|------|-----------|-------|
| Carguero | Civil | 1 | La sangre de la logística: bodega pequeña |
| Gran carguero | Civil | 2 | Más bodega |
| Nave de construcción | Civil | 1 | Levanta obras, repara despacio, remolca chatarra |
| Nave colonia | Civil | 1 | Funda colonias |
| Nave científica | Civil | 1 | Sondea, estudia anomalías y rastrea firmas de salto |
| Lanzadera de asalto | Transporte | 1 | Pocas tropas |
| Barcaza de desembarco | Transporte | 2 | Tropas y legiones |
| Crucero de asalto | Transporte | 3 | Gran capacidad de tropas, abordajes |
| Corbeta | Combate | 1 | Escolta rápida |
| Destructor | Combate | 2 | Línea |
| Fragata | Combate | 3 | Con cazas y bombarderos |
| Fortaleza móvil | Combate | 3 | Insignia, puede llevar la Bomba de Vacío |
| 🛳 Acorazado de la Anarquía | Combate | 3 | Uno por imperio (Flota III); +1 de veteranía a la flota que lo lleva |

Cada nave tiene coste, mano de obra, turnos de construcción, bodega, tropas, armada (escolta) y velocidad. Los
astilleros se construyen en mundos forja, volcánicos, mineros o asteroides ricos.

**Todas las naves se pueden encargar en cualquier astillero** (Turbotecnología, `yardFactor` en `flotas.ts`). En un
astillero más pequeño que su nivel ideal, cada nivel que falta suma +75 % de coste y +50 % de turnos (una fortaleza en
un astillero de nivel 1 cuesta ×2,5 y tarda el doble). Cada nivel de sobra rebaja un 10 %. 🏭 Astilleros en Serie
abarata un 8 % por nivel, y 🔧 Mantenimiento Comunal baja el mantenimiento de las flotas un 8 % por nivel.

## 7.2 Flotas y movimiento

- Las naves se agrupan en **flotas visibles en el mapa** que viajan salto a salto. El rumbo siempre se dibuja.
- **Sin pérdidas abstractas:** cruzar una ruta peligrosa ya no hunde naves por tirada («piratas, restos, tormentas»). Una nave solo la destruyen flotas reales (patrullas rivales y piratas, defensas orbitales) en combate naval. La Amenaza de la ruta sigue frenando a los convoyes sin escolta, y los piratas de la zona siguen pudiendo robar carga.
- **Área de influencia** (`influencia.ts`): por territorio propio o aliado se viaja a **2 sistemas por turno**; por territorio enemigo, neutral o inexplorado, a 1. Para el Rey, amigo es lo suyo, lo de la Llama Negra y lo de los rivales con alianza; las Hipervías lo suben a 3 y las Hipervías Mayores a 4 (`friendlyHops`), y las rutas (`findPath`) aprovechan ese atajo. Para cada rival, lo suyo, lo de sus socios de coalición y, si tiene alianza con el Rey, lo del Rey y la Llama. Lo aplican también sus flotas, convoyes, naves colonia, incursiones y escoltas de legiones (`travel`), y las flotas de la Llama. La última entrada en territorio ajeno siempre es de 1 en 1, así que los avisos de invasión siguen llegando a tiempo.
- **Movimiento dentro del turno** (`moveNow`, `undoMove` en `flotas.ts`): con una flota abierta, el primer clic izquierdo en un sistema fija el rumbo; el segundo clic en ese destino (o un doble clic) la desplaza ya con el movimiento de este turno (`Fleet.mv`). Lo que falte del viaje sigue al acabar el turno, o con otro clic el turno siguiente. «↶ Deshacer movimiento» (o Ctrl+Z) la devuelve a donde estaba con su movimiento intacto, si no ha hecho nada más desde entonces (combate, carga, fusión). Los peligros de la ruta usan el RNG del turno de cada flota, así que deshacer y repetir da lo mismo. La Amenaza que levanta se suma al acabar el turno (`alarmNow`). Las batallas con patrullas siguen al acabar el turno, o a mano con «Trabar combate» al llegar.
- Cada ruta usada sube la Amenaza según su alarma; los convoyes civiles exigen escolta.
- En la niebla vagan **patrullas** imperiales, t'au, orkas y piratas; los piratas forman **bandas de frontera**
  (`nest`, 4 incursores) alrededor de la zona del Rey, con icono ☠ y nivel de amenaza.
- Mejoras piratas (`Fleet.pir`) y mercenarios (`Fleet.merc`) desde la Bahía Sin Estrellas.

- **☠ Caza-piratas** (`galaxia/caza.ts`): botón en la ficha de cualquier flota con naves de guerra. En ese modo busca sola patrullas piratas en tus sistemas y hasta 2 saltos fuera de tu perímetro, solo las que puede vencer (fuerza ≤ su Armada), va a por la más cercana (el combate se libra al acabar el turno) y, si no queda ninguna, vuelve a su base (donde se activó, o tu sistema más cercano). Un clic en el mapa no la desvía; «➤ Mover» la saca del modo.
- **Convoyes bloqueados:** con un convoy (o una nave científica en automático) seleccionado, un clic en otro sistema ya no le cambia la ruta: abre ese sistema. Para cambiarla, «■ Parar» o «➤ Mover» (mover a mano saca a la científica del automático).
- **Naves científicas** (`CienciaPanel.tsx`, `megaproyectos.ts`): panel «🔬 Programa científico» con lo que está haciendo y lo que sabe hacer (sondear, excavar ruinas y estudiar puntos, estudiar fenómenos, expediciones, lanzar sondas). El **modo automático** está disponible desde el turno 0 y las naves científicas que van solas empiezan en él: buscan, por este orden, expediciones, sitios por trabajar (y se ponen a ello), fenómenos sin estudiar y sistemas sin sondear. Sin escolta solo usan rutas de Amenaza 1 y evitan (o abandonan) los sistemas con patrullas hostiles. Parada en un sistema sin prospectar lo sondea en 2 turnos (1 con «Espíritus Cartógrafos»; varias naves científicas suman), sin gastar sondas. Si su sistema ya está prospectado, la ficha ofrece «Ir a sondear» a los 3 sistemas explorados sin prospectar más cercanos (pone rumbo y se desplaza ya).
- **✦ Expediciones** (`galaxia/expediciones.ts`): uno de cada ~9 sistemas esconde un lugar especial fijo para la semilla (pecio, bóveda xenos, faro del Mechanicus, colmena caída, singularidad, nave fantasma, estación abandonada, mundo tumba, jardín perdido, ojo de tormenta), marcado en el mapa con ✦ en cuanto está explorado. Algunos piden escolta o escuadras. Con una nave científica allí, se abre la expedición: DeepSeek escribe la situación y 2–3 decisiones, cada una con riesgo (hasta 60 %), recompensa si sale bien y coste si sale mal (puede perderse la científica). La riqueza del lugar (modesta, notable o legendaria) escala las recompensas; lo raro tiene un tercio de tope. Si DeepSeek no contesta, hay una de reserva que también cambia según el lugar. Una vez por sistema.
- **⚓ Combate naval a mano:** en la ficha de una flota con naves de guerra, junto a «🪝 Abordar» (que es una batalla terrestre dentro de la nave, sin combate espacial), el botón «⚓ Combate naval contra…» libra la batalla en el acto y la abre en el radar. Una vez por flota y turno; si no lo usas, al acabar el turno se libra igual.
- **Convoyes a los aliados** (`galaxia/comercio.ts`, `ComercioAliado.tsx`): con «📦 Convoy», elige un sector tuyo y después un sistema aliado (la Llama Negra o un rival con tratado de comercio o alianza). Se abre una negociación: el aliado propone qué le llevas (lo que a tu sector le sobra de lo que necesita) y qué te trae (lo que le sobra a él y a ti te falta), con una proporción que depende de su simpatía. Puedes proponerlo tal cual, pedir un 20 % más (solo lo acepta con simpatía 65+; si no, −2) o ser generoso (−15 %, +4 de simpatía). Hasta que lo apruebe, el convoy espera. Después comercia solo, recalculando cada viaje; cada entrega suma +1 de simpatía. Si el sistema cambia de manos o se rompe el tratado, el convoy se detiene. Lo que piden y dan: Llama Negra (pide alimentos, agua, bienes, diamantes; da armas, explosivos, materia, ceramita), Imperio (pide diamantes, materia, bienes, agua; da ceramita, armas, alimentos), t'au (pide ceramita, alimentos, agua; da materia, diamantes, bienes), orkos (piden alimentos, agua, bienes; dan armas, explosivos, ceramita).
- **Elementos de la Turbotecnología en la ficha de la flota:** «➕ 3ª parada» (convoy circular a → b → c → a, Bodegas
  Reforzadas), «☄ Bombardear» (Bombardeo Orbital: −1 de guarnición por turno sobre un sistema enemigo o un nido, con la
  órbita dominada y Armada 4+; nunca baja de 1 y, contra una facción, +1 Amenaza por turno), «👻 Velo del Rey» (una
  sola flota no levanta alarma), «🌌 Puerta Disforme» (salto instantáneo entre sistemas tuyos con laboratorio, recarga
  5 turnos), el aviso del 🔧 muelle móvil (Flota Mercante Libre: sus cargueros reparan +15 %/turno por 100 de ceramita)
  y el de 🤫 convoy sin alarma (Hipervías Mayores). Con Bodegas Reforzadas el comercio con aliados puede ser un 🤝
  tratado permanente (Carta de Autonomía): firmado sin negociar y +2 % por viaje hasta +15 %.
- **Expediciones con Turbotecnología:** ✦ Espíritus Cartógrafos añade una decisión más (3–4 a DeepSeek; en la de
  reserva, una casi segura) y 🌟 el Coro del Empíreo sube un grado la riqueza de cada lugar.
- En el mapa de campaña cada flota tuya lleva un distintivo: ⚔ (rojo) si lleva naves de guerra, 📦 (dorado) si es civil.

## 7.3 Combate naval «radar» (`galaxia/naval.ts`, `NavalViewer.tsx`, `OrdenesNaval.tsx`)

- **Se resuelve solo**, al pasar turno, pero cada flota lleva sus **órdenes de combate** (panel de la flota, o «⚔ Órdenes» en el radar). Hay una orden para toda la flota y otra opcional por clase de nave:
  - **Atacar:** se acerca a su alcance y dispara a lo más cercano.
  - **Mantener la distancia:** se queda en su alcance máximo y recula; los macrocañones enemigos fallan más de lejos.
  - **A quemarropa:** +25 % de daño cinético y de energía de cerca.
  - **Asaltar con infantería de choque:** lanchas de abordaje con 3 escuadras cada una.
  - **Escoltar a los civiles:** se interpone entre el enemigo y tus naves civiles.
  - **Fuego concentrado:** todas al blanco más tocado.
  - **Escudos al máximo:** +35 % de escudo y recarga ×2,5, pero dispara un 20 % más lento.
- Cada facción enemiga tiene doctrina propia:
  - Imperio: fuego concentrado.
  - T'au: mantener la distancia.
  - Orkos: a quemarropa, y abordan.
  - Piratas: a quemarropa, y abordan.
  - Defensas: atacar.
- **Armas:**
  - **Cinéticas:** macrocañones con proyectil que tarda en llegar; fallan más cuanto más lejos.
  - **De energía:** lanzas de rayo instantáneo que gastan reactor y hacen ×1,6 a los escudos. El hueco «laser» del taller es una lanza.
  - **Cañones de riel:** atraviesan los escudos.
  - **Torpedos:** la defensa de punto puede derribarlos (más en las naves grandes).
  - **Cazas.**
- **Andanadas (estilo W40K):** cada nave tiene rumbo y gira más despacio cuanto más grande es.
  - Los torpedos salen por la **proa**.
  - Los macrocañones y el riel disparan en **andanada por los costados**, que llevan más cañones (×1,4).
  - Las lanzas van en **torretas giratorias** y disparan en todas direcciones.
  - La IA se acerca de proa y, a su distancia de andanada, se pone de costado y orbita al blanco.
  - Cada arma dispara al blanco si lo tiene en su arco; si no, al enemigo más cercano que sí tenga.
- **Ritmo:** cada disparo hace el 70 % del daño y una batalla puede durar hasta 150 s, para que dé tiempo a ver a los capitanes.
- **Campo de batalla: el sistema solar.**
  - Cada batalla naval se libra en el sistema donde está la flota, con sus mismas órbitas y planetas, que salen con sus fotos (`systemMap` en `naval.ts`, escala 8).
  - La estrella, los planetas, los gigantes y las estaciones son obstáculos: las naves los rodean y tapan la línea de tiro. Puedes esconderte detrás o flanquear al enemigo rodeándolos. Los cinturones y las anomalías son decorado.
  - Se pelea junto a un mundo: con defensas, el más poblado; si no, uno cualquiera. Tu flota llega desde fuera, a unas 1500 unidades.
  - Si hay defensas orbitales (`map.defE`), las plataformas están en órbita del mundo, del lado por el que llegas, y el defensor no se aleja más de 520 unidades de él.
  - En el sistema la batalla va al 19 % de ritmo (daño, escudos, reactor y abordajes), con un máximo de 12 minutos. Una batalla normal dura unos 5 minutos.
  - El radar sigue la pelea con la cámara, tiene un botón 🪐 para ver el sistema entero y velocidades ×1, ×2, ×4, ×8 y ×16.
  - Sin mapa (calibración y batallas antiguas) se pelea en espacio abierto, al ritmo de siempre.
- **IA de combate:**
  - **Formaciones** (panel de órdenes de la flota):
    - Pantalla de escoltas: corbetas delante, grandes en línea, portanaves y civiles detrás.
    - Línea de batalla.
    - Cuña: la mayor en punta.
    - Pinza: escoltas abiertas por las alas.
    - Formaciones enemigas: Imperio en línea, t'au y piratas en pinza, orkos en cuña.
  - **Corbetas de pantalla:** por defecto (orden «Cubrir la flota») se pegan a la nave grande más cercana, entre ella y el enemigo. Derriban primero cazas, bombarderos y lanchas de abordaje, con +30 % de puntería contra ellos. Solo las escoltas, las lanzas en torreta y los cazas pueden disparar a cazas y lanchas. Las corbetas orkas se lanzan a quemarropa.
  - **Elección de blanco:** las naves de línea prefieren lo que pueden rematar, los portanaves y las naves de asalto, y lo que intenta huir. Mantienen el blanco salvo que haya algo claramente mejor y no persiguen cazas.
  - **Retirada al hiperespacio** (panel de órdenes): hasta el final, salvar las muy dañadas (25 %) o salvar las dañadas (50 %).
    - El salto tarda 4 s + 0,25 s por tamaño. Mientras carga, la nave se aleja y dispara más despacio; si la derriban antes, se pierde.
    - El Imperio salta al 25 %, t'au y piratas al 35 %; orkos y defensas, nunca.
- **Abordajes coordinados:**
  - Cada bando elige una sola presa que pueda tomar con todas las escuadras de sus naves de asalto juntas (dos fortalezas pueden asaltar otra).
  - Solo se lanzan con la batalla madura: 45 % del casco enemigo destruido, o 20 % y la presa por debajo del 55 %, o si se tiene 1,4 veces su casco.
  - Las lanchas atraviesan escudos, pero se las puede derribar en vuelo.
  - La masa crítica son las escuadras que igualan a la dotación en pie (la dotación baja con el casco; la élite cuenta ×1,5); se reserva un 25 % de margen.
  - Efecto acumulativo: pocas escuadras dentro frenan el fuego de la nave; a partir de la mitad no dispara, no lanza cazas y los motores apenas responden; con la masa crítica empieza el asalto al puente.
  - El enemigo solo aborda pecios tuyos (≤40 %) y los resuelve al instante.
- **Asalto en plena batalla:**
  - Cuando tus escuadras alcanzan la masa crítica, la batalla naval se detiene (`simulate(rec, …, { pause: true })` devuelve `pausa`) y queda pendiente. El aviso sale en las notas del turno.
  - En el radar sale el menú: librar el asalto en el tablero (unidades y modo: tú, 2 contra 2, película de Circe o al instante) o que lo resuelva Circe al instante.
  - Si la presa tiene menos del 35 % de casco, puedes marcar «saltar al hiperespacio con ella»: si se gana, sale de la batalla y no vuelve, ni las escuadras.
  - El resultado se guarda en `rec.asaltos` y la batalla se repite igual hasta ese segundo y sigue (determinista). Al volver del tablero, el radar continúa donde se quedó. Si llega otra masa crítica, se vuelve a pausar.
  - Con «Circe los resuelve sola» marcado, Circe libra estos asaltos al acabar el turno.
  - Si no se libra, se decide al instante al empezar el turno siguiente.
- **Cápsulas de salvamento:**
  - Las escuadras van repartidas entre las naves de la flota (el triple en las de asalto).
  - Cuando una nave baja del 22 % de casco, su capitán ordena abandonarla. Tras 0,8 s salen cápsulas, una cada 0,7 s, hasta que la nave estalla.
  - Cada cápsula va a la nave propia más cercana que tenga sitio o se queda a la deriva; las que van a la deriva se recogen al final si ganas.
  - Lo que sigue a bordo al estallar se pierde.
  - Las naves enemigas también sueltan cápsulas.
- **Veteranía de la tripulación:**
  - 5 niveles: Novata, Curtida, Veterana, De élite y Legendaria, con umbrales de experiencia 10, 30, 70 y 150.
  - Experiencia por batalla: 1 + fuerza destruida, +2 si gana y +1 por captura.
  - Cada nivel da +7 % de velocidad, +25 % de giro y +9 % de cadencia en todas las armas.
  - Las tripulaciones enemigas ganan veteranía con la guerra (1 nivel cada 60 turnos, máximo 3). Los piratas no.
- **Equilibrio:**
  - Cada casco enemigo es el espejo de uno tuyo del mismo peso, con un sabor moderado por facción: t'au con más escudo, alcance y riel; orkos con más casco, menos escudo y corto alcance.
  - El motor es simétrico: formación reflejada, el orden de actuación se alterna cada paso, el flanco lo decide el puesto en la flota y la batalla acaba igual para los dos bandos.
  - `KCAL` se calibró simulando cientos de batallas espejo, sueltas y mixtas, también con veteranía igualada. Igual contra igual da alrededor del 50 %; contra los piratas, en torno al 70 % para ti.
  - Pesos medidos en combate: escolta 1, corbeta 2, destructor 3, fragata 9 y fortaleza/acorazado 18.
  - Las defensas orbitales son un caso aparte, porque sus plataformas no se mueven.
  - Por defecto todos pelean en avance. Orkos y piratas abordan desde su nave insignia, y solo naves tuyas ya destrozadas (casco ≤40 %); una nave que te saquean se pierde, pero no pelea para ellos.
- **Exhibición:** `?pelea` en la URL abre una gran batalla en el radar, espejo de una flota grande, sin tocar la Cruzada.
- **Escudos:** se levantan al empezar la batalla. Si llegan a 0 caen, el generador tarda 5 s en volver a levantarlos (2,5 s con «Escudos al máximo») y recargarlos gasta reactor.
- **Abordajes:**
  - Las lanchas salen cuando los escudos del blanco han bajado del 40 %, y solo entran si siguen por debajo del 25 %. Si no, rebotan y vuelven a su nave.
  - Los garfios piratas o las cápsulas de abordaje del taller las dejan entrar siempre.
  - Dentro, las escuadras luchan contra la dotación, que crece con el tamaño de la nave. Una legión a bordo duplica la fuerza de asalto, y los orkos asaltan como élite.
  - Una nave tomada cambia de bando con medio casco y armas a medio gas.
  - **Fuego prohibido:** nadie dispara a una nave en la que luchan sus propias escuadras. Solo se elige como blanco si no queda otro, y aun así no se le dispara.
  - **Botín** (`fl.botin`, panel de la flota):
    - Las capturadas que siguen a flote quedan como botín «abordada».
    - **Desguazar** da su bodega y su chatarra en el acto.
    - Para **quedártela** hay que ganar el abordaje en el tablero: tus escuadras contra lo que queda de su tripulación (la fuerza de una patrulla de 1,5 veces su peso), en un mapa de nave, con los modos de siempre (jugar, 2 contra 2, película o al instante).
    - Si ganas, pasa a «tomada» y entra en la flota como corbeta, destructor o fragata, según su peso. Si pierdes, la nave huye y pierdes la mitad de las escuadras.
    - Las plataformas de defensa solo se desguazan.
    - El botín sin decidir se desguaza solo a los 3 turnos o si la flota desaparece.
    - **Circe los resuelve sola:** con la casilla del panel del botín, al acabar cada turno Circe libra al instante los abordajes pendientes con las unidades de la flota. El resultado le pesa en la moral.
  - Las capturadas que se hunden después dejan la mitad de su botín. Las escuadras caídas se restan de la flota.
  - El enemigo también aborda: una nave tuya tomada cuenta como perdida.
- **Visor de radar:**
  - Una pantalla de radar con barrido, encuadrada en la zona de combate.
  - A cada lado, cada nave en su recuadro con su foto, su clase, casco, escudo y estado (levantando escudos, escudos caídos, abordaje en curso, capturada, destruida).
  - En el radar se ven los disparos de cada tipo, los impactos (azul en el escudo, naranja en el casco), los escudos que se levantan y caen, las lanchas, el progreso del abordaje y las capturas.
  - Debajo, un registro de sucesos.
  - **Sonido** (efectos de ElevenLabs):
    - En bucle: los motores propios y enemigos y el ambiente del puente.
    - Cada disparo con su efecto (macrocañón, lanza, riel, torpedo, cazas) y su impacto en el escudo o en el casco.
    - Los escudos al levantarse y al caer (con alarma si son tuyos), las lanchas, el choque del abordaje, los torpedos derribados, las explosiones y los restos que chocan, y el ping del barrido.
  - **Voces de los capitanes** (`capitanes.ts`):
    - En los momentos clave grita un capitán por el vox: la orden de apertura, escudos caídos, lanchas fuera, intrusos a bordo, capturas, abordajes rechazados y naves perdidas.
    - DeepSeek escribe las frases de cada batalla (y se guardan); si no responde, quedan las de reserva.
    - Tu capitán habla con la voz «capitan»; el enemigo, con la de su facción: Brandt (Imperio y defensas), Austral (t'au), Grakkuz (orkos) o Vhorska (piratas).
    - Subtítulo arriba del radar; a velocidad ×4 solo el subtítulo.
  - Al hacer clic en una nave se ve su alcance.
- **Determinista:** con la misma semilla y la misma «foto» de las flotas sale la misma batalla; solo se guarda la foto. Las batallas libradas con el motor anterior (sin `v: 2`) solo conservan su parte.
- Naves rivales con nombre propio por facción: Escolta Cobra, Fragata Sword, Crucero Lunar (Imperio); Orca, Castellan (T'au); Savage, Brute (orkos)…
- **Experiencia:** las flotas suben de rango y, al final, ganan legendariedad (+2 de experiencia por cada captura).
- **Defensas orbitales de la Cruzada en las batallas navales** (cuando luchas en un sistema tuyo, tu flota defiende junto al mundo más poblado y el enemigo llega de fuera):
  - Batería orbital (Obras): una plataforma de batería por nivel (ya no da +20 % de casco).
  - Misiles antiaéreos (guarnición): una plataforma antiaérea por nivel que derriba cazas, bombarderos y lanchas.
  - Escudo planetario: +50 % de escudo por nivel para tus plataformas.
  - Campos de minas: un campo frente al mundo, por donde entra el enemigo.
  - Las defensas enemigas: plataformas y fortalezas orbitales apiñadas que se cubren; con la doctrina de fortificación, también minas.
  - Las plataformas y señuelos no cuentan como naves perdidas en el parte.
- **Mejoras navales nuevas** (módulos de flota, en el astillero). Postquemadores y Señuelos piden Postquemadores
  (Flota I); Riel, Cañones de Riel (Flota I); Salto, Motores de Salto (Flota II); Lanchas y Teleporte, Cubiertas de
  Lanchas (Flota II). Misiles, Escudos, Reactor y Defensa son libres. Lo ya instalado se puede seguir mejorando.
  - ✦ Defensa de punto: todas tus naves tiran a cazas y lanchas (+10 % de puntería contra ellos por nivel) y derriban un 5 % más de torpedos por nivel.
  - 🌀 Motores de salto rápido: el salto de retirada carga un 17 % más deprisa por nivel.
  - ✨ Teleportarium: cada nave de asalto mete 2 escuadras por nivel en la presa, una vez por batalla, sin lancha.
  - 🛶 Lanchas blindadas: +6 de casco y +20 de velocidad por nivel (se suma a cápsulas y garfios).
  - 🎭 Señuelos: 2 por nivel junto a los planetas; el enemigo les dispara como si fueran naves.
  - 💣 Minador: siembra un campo de minas en el camino del enemigo antes del choque.
- **Reagruparse:** tras el choque inicial, una nave o un grupo aislado en clara desventaja (fuerza enemiga cercana más de 1,6 veces la suya) se repliega hacia el grueso de su flota durante unos segundos.

## 7.4 Taller naval (`galaxia/taller.ts`, `GuerraBits.tsx`)

- **Plantillas** (subclases) por casco: huecos según el tamaño, que se llenan con armas de energía (láser), cinéticas,
  bahías de misiles, cápsulas de abordaje, escudos o blindaje. Se encargan en el astillero o se reacondiciona una flota
  que esté en él.
- **Daños:** tras una batalla los cascos quedan tocados (integridad %). Se reparan en un astillero (rápido, cuesta
  ceramita) o con una nave de construcción (despacio, gratis).
- **Chatarra:** cada victoria deja restos; un carguero o una nave de construcción los remolca en 2 turnos. Da materiales
  y, si eran xenos, a veces tecnología interceptada.

## 7.5 Abordajes

Una flota con escuadras en el mismo sistema que una patrulla puede abordarla, pero solo con gran superioridad naval.
Se juega una batalla terrestre en un mapa de nave (`crusadeMaps.ts`, asimétrico: el atacante entra por una brecha y
el defensor guarda su puente). Si la tripulación es aniquilada, la nave pasa al Rey. Hay un escenario «Piratas del
Vacío» con datasheets piratas inventados y débiles.

## 7.6 Posibles actualizaciones

- **Reparto de energía** entre escudos, armas y motores antes del combate (previsto en el diseño original).
- **Postquemadores y retirada**: elegir huir a mitad de batalla con penalización.
- **Colores de disparo por rama de mejora**, como pedía el documento maestro.
- **Nombres propios para tus naves** y su historial de batallas, como los veteranos.

## 7.7 Ideas nuevas

- **Naves vivas del Caos**: cascos demoníacos que crecen con cada victoria y pueden poseer a su tripulación.
- **Batallas navales con cámara cinematográfica**: el visor elige planos (persecución, impacto, explosión) y Circe narra.
- **Bloqueos orbitales**: una flota estacionada corta la producción del sistema enemigo y la lealtad baja.
- **Pecios explorables**: restos de antiguas batallas que se abordan como mazmorras (escenario de mesa especial).
- **Astilleros capturados**: conquistar un astillero rival permite construir sus clases (con su estética).
