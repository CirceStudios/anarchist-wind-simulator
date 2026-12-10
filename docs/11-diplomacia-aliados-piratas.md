# 11 · Diplomacia, aliados y piratas

## 11.1 Diplomacia con el Rey (`galaxia/diplomacia.ts`, `ComunicadorPanel.tsx`)

- Relación con cada facción: **actitud** (−100..100) y **tratado**: guerra → tregua → comercio → alianza.
  El Imperio nunca pasa de tregua: odia al Caos. T'au y orkos pueden ser aliados.
- **Ofrecer tratados desde el comunicador** (`TREATY_OFFERS`, `treatyOfferBlock`): en el canal de cada líder salen siempre
  las tres ofertas: 🕊 **Pacto de no agresión** (la tregua), 💰 **Derechos de comercio** y 🤝 **Alianza**. Las que no
  caben salen apagadas con el motivo en el tooltip: lo que ya tienes, o lo que ese líder no firmará nunca (el Imperio no
  pasa del pacto). Se pueden saltar escalones (de la guerra a la alianza de golpe), pero cada escalón saltado resta 20 a
  su inclinación.
- **Mecánica local y determinista** (quién llama, qué propone, cuánto pide); DeepSeek pone la voz del líder,
  escribe sus mensajes, contesta y decide si acepta tus propuestas, con límites duros.
- Efectos: tregua = sus patrullas y defensas no te atacan; comercio = además ingresos por turno y sus rutas no hacen
  saltar alarmas; alianza = además visión compartida y te pasan sus intercepciones.
- **Embajadas rivales** (capítulo 12, D4): el Consejo rival elige qué proponerte (tregua, comercio, alianza, tributo
  o ultimátum) con `embassyCall`; enfriamiento de 15 turnos para ultimátum/tributo y 8 para el resto.
- **Intercepciones** entre IAs (incluidos pactos y paces entre imperios) y **doctrinas enemigas** en el Comunicador.

## 11.2 La Legión de la Llama Negra (`galaxia/llama.ts`, `AliadoCanal.tsx`)

- Imperio del Caos aliado desde el turno 1. Ocupa unos sistemas cerca de Roca Negra, comparte visión, manda tributo
  de guerra y crece despacio a costa de los sistemas libres.
- **🔥 Consejo de la Pira** (`llamaMenu`, `llamaCouncil`): como los consejos rivales, tras cada turno DeepSeek decide en
  el papel de Vhorska hasta 2 acciones de una lista cerrada (reclamar un sistema libre vecino fuera de tu región, como
  mucho uno cada 6 turnos; arrasar un nido pirata vecino; mandar una armada a guardar un sistema tuyo vecino; reforzar
  su armada más débil; un tributo extra si te aprecia) y da su orden del día, que sale en las notas del turno. Las
  acciones fuera de la lista se descartan. Sin DeepSeek decide su criterio local (`llamaFallback`). Antes crecía con
  una tirada del 12 % por turno y podía pasarse 16 turnos sin moverse.
- Su líder, la **Señora de la Pira Vhorska**, tiene canal propio: chat con DeepSeek y voz Polly, regalos de oro (favor)
  y petición de suministros de guerra.

## 11.3 La Bahía Sin Estrellas (`galaxia/enclave.ts`, `EnclaveCanal.tsx`)

- En toda partida hay un **enclave pirata secreto** que no sale en ningún mapa. Se encuentra reuniendo pistas
  (espías: «Seguir el rastro pirata»; naves científicas: «Rastrear firmas de salto»).
- **Morvax Corona-de-Óxido, el Dios Pirata** (DeepSeek + voz): mercado negro, encargos de ataque contra una facción
  en un sistema y un turno concretos, astillero pirata (mejoras `Fleet.pir`) y mercenarios (`Fleet.merc`).
- Con respeto (relación 80) y diez tratos turbios, la Bahía **se declara anarquista**: pasa a ser del Rey y los piratas
  de todo el mapa se ponen a su servicio.
- Azar propio (semilla + turno).

## 11.4 Posibles actualizaciones

- **Mesa de negociación con varios líderes a la vez** (cumbres a tres bandas).
- **Tratados con cláusulas** (no colonizar un sector, ceder un sistema, entregar un espía capturado).
- **Reputación global**: traicionar un tratado baja la confianza de todos, no solo de la víctima.
- **Más canales vivos**: un mercader Rogue Trader neutral, un Inquisidor disidente.

## 11.5 Ideas nuevas

- **Cartas de vox grabadas**: los líderes dejan mensajes de voz cuando no contestas, que se acumulan en un buzón.
- **Rehenes e intercambios**: capturar a un gobernador rival y canjearlo por tecnología o sistemas.
- **La Llama Negra con agenda propia**: puede pedir ayuda, enfadarse si no se la das o competir por un mundo.
- **Morvax como némesis**: si traicionas a la Bahía, Morvax persigue tus convoyes el resto de la partida.
- **Congreso Anarquista Galáctico**: con la Bahía convertida y aliados xenos, un evento final que reescribe la
  diplomacia de toda la galaxia.
