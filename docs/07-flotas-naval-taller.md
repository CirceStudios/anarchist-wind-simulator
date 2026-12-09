# 07 · Flotas, combate naval y taller

## 7.1 Clases de nave (`galaxia/flotas.ts`, `SHIPS`)

| Nave | Tipo | Astillero | Papel |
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

Cada nave tiene coste, mano de obra, turnos de construcción, bodega, tropas, armada (escolta) y velocidad. Los
astilleros se construyen en mundos forja, volcánicos, mineros o asteroides ricos.

## 7.2 Flotas y movimiento

- Las naves se agrupan en **flotas visibles en el mapa** que viajan salto a salto. El rumbo siempre se dibuja.
- Cada ruta usada sube la Amenaza según su alarma; los convoyes civiles exigen escolta.
- En la niebla vagan **patrullas** imperiales, t'au, orkas y piratas; los piratas forman **bandas de frontera**
  (`nest`, 4 incursores) alrededor de la zona del Rey, con icono ☠ y nivel de amenaza.
- Mejoras piratas (`Fleet.pir`) y mercenarios (`Fleet.merc`) desde la Bahía Sin Estrellas.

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
- Las baterías orbitales dan +20 % de casco por nivel.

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
- **Formaciones** (línea, cuña, pantalla de escoltas) con efecto en la simulación.
- **Nombres propios para tus naves** y su historial de batallas, como los veteranos.

## 7.7 Ideas nuevas

- **Naves vivas del Caos**: cascos demoníacos que crecen con cada victoria y pueden poseer a su tripulación.
- **Batallas navales con cámara cinematográfica**: el visor elige planos (persecución, impacto, explosión) y Circe narra.
- **Bloqueos orbitales**: una flota estacionada corta la producción del sistema enemigo y la lealtad baja.
- **Pecios explorables**: restos de antiguas batallas que se abordan como mazmorras (escenario de mesa especial).
- **Astilleros capturados**: conquistar un astillero rival permite construir sus clases (con su estética).
