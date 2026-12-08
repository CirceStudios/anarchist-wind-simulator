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

## 7.3 Combate naval (`galaxia/naval.ts`, `NavalViewer.tsx`)

- Simulación **en tiempo real que se mira pero no se controla**: cada nave con casco, escudos, energía y armas
  (cinéticas, misiles, cañones de riel, cazas).
- **Determinista:** con la misma semilla y la misma «foto» de las flotas sale la misma batalla. Solo se guarda la foto
  y se vuelve a simular para verla.
- Naves rivales con nombre propio por facción: Escolta Cobra, Fragata Sword, Crucero Lunar (Imperio); Orca, Castellan
  (T'au); Savage, Brute (orkos)…
- **Experiencia:** las flotas suben de rango y, al final, ganan legendariedad.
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
