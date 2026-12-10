# 06 · Economía, logística, obras y megaproyectos

## 6.1 Escala (`galaxia/escala.ts`)

Todo (recursos, costes, producción, consumo, mano de obra, bodegas) va multiplicado por **ECO = 100** para reflejar
una guerra estelar. Los números grandes se muestran legibles: 12.500 · 1,2 M.

## 6.2 Recursos

| Recurso | Signo | Uso principal |
|---------|-------|---------------|
| Ceramita | ⛊ | Construcción, naves, reparaciones |
| Alimentos | 🌾 | Las colonias comen |
| Agua | 💧 | Las colonias beben |
| Bienes de consumo | 📦 | Necesidades civiles y moral |
| Armas | 🔫 | Tropas y legiones (fábricas de armamento ligero y pesado) |
| Explosivos | 💥 | Artillería, minas, asaltos |
| Oro | 🪙 | Tesoro común: sueldos, mantenimiento, diplomacia, sobornos |
| Diamantes | 💎 | Lujo, tecnología |
| Adamantium | ⬢ | Cascos pesados, obras de élite |
| Materia oscura | 🌑 | Empíreo y megaproyectos |
| Conocimiento | 🔮 | Investigación (ver capítulo 10) |

## 6.3 Instalaciones (`galaxia/economia.ts`)

Cada cuerpo celeste admite instalaciones según su tipo y sus recursos. Todas cuestan recursos y **mano de obra**
(trabajadores asignados que salen de las colonias y de los voluntarios a la causa anarquista).

- **Población:** Colonia (nivel 3 solo con la Piedra Angular Colmenas sin Amo; cada colonia da +1 de conocimiento) y
  🏙 Arcología (Arcologías, Industria II: ocupa 1 casilla y abre 3, una por mundo).
- **🌱 Pedir colonia desde el planeta** (`colonos.ts`): en un mundo habitable de un sistema libre ya sondeado (y a un
  salto de uno tuyo), «Pedir colonia aquí» encarga una nave colonia en el astillero que antes llegue (espera de la
  cola + grada + viaje, `colonyPlans`) y avisa de los turnos. Al botarse zarpa sola (`Build.dest` → `Fleet.colon`) y
  funda la colonia en ese planeta al llegar, en cuanto haya mano de obra y suministros. Moverla a mano cancela la
  misión.
- **Extracción:** Prospección y perforación, Granjas hidropónicas, Extractor de agua, Mina, Mina de oro, Mina de
  diamantes, Cosechadora de gas.
- **Industria:** Fundición, Estación reactivada, Planta de procesado de alimentos, Fábrica de bienes de consumo,
  Fábrica de explosivos, Fábrica de armamento ligero, Fábrica de armamento pesado (la artillería exige fábrica).
- **Ciencia:** Centro de investigación, Centro de investigación disforme, Biblioteca de la disformidad.
- **Logística:** Silos de almacenaje, Complejo de carreteras.
- **Moral:** Edificio administrativo, Centro de entretenimiento, Altar de sacrificios, Coliseo.

Colas: una obra por planeta y turno; las naves de construcción levantan las obras; astilleros y cuarteles tienen cola
propia y ampliable. Oro rico garantizado en el sector inicial.

## 6.4 Almacenes por sector y red interna

- Lo producido se guarda en el **almacén del sector**. Solo se construye con lo local.
- Un sistema unido a Roca Negra por sistemas propios forma parte de la red interna. Los sectores con **relé**
  terminado vuelcan y reciben del almacén central sin convoy.
- El oro es un tesoro común.
- **Obras sin materiales (`galaxia/suministro.ts`):** en un sistema tuyo se puede encargar cualquier obra aunque el
  almacén no tenga con qué pagarla. Entra en cola «📦 sin materiales» (`Job.wait`), sin pagar, y lo que cuesta pasa al
  pedido del sector. Los convoyes cargan primero lo pedido para obras (Roca Negra tira de su reserva salvo 5 turnos de
  consumo) y, en cuanto está en el almacén, la obra se paga y arranca sola (`fundJobs`). El recuadro «Obras esperando
  materiales» dice qué falta, quién lo trae (relés, convoy, producción) y en cuántos turnos. Si ningún convoy atiende
  el sector, avisa (también la asesora) y ofrece asignar un transporte libre como convoy Roca Negra ⇄ sector.
  Cancelar una obra que esperaba materiales no devuelve nada (no se había pagado) y anula su pedido.
- Alertas de agotamiento, pestaña de recursos del sector y colonias dependientes al empezar.

## 6.5 Logística y piratería (`galaxia/logistica.ts`, `LogisticaPanel.tsx`)

- **Necesidades civiles:** cada colonia come, bebe y consume bienes. Un mundo fuera de la red solo tiene lo que produce
  y lo que le traen; si le falta, crece el **descontento** y la gente emigra.
- **Convoyes automáticos** de ida y vuelta que cubren lo que piden otros sectores, con la ruta de suministro dibujada
  en el mapa y repetición hasta nueva orden. La capacidad está equilibrada: 1–2 barcazas bastan al principio.
- **Piratería** desde el turno 4: presión según la cercanía a la Zona Muerta y la riqueza. La frenan las naves de
  batalla (cada clase con su índice de supresión), las baterías y las **atalayas** (influencia sombreada, que prospecta
  su guarnición).
- **Sitios:** las sondas y naves científicas descubren ruinas (se excavan) y puntos de disformidad (se estudian y
  admiten un puesto de investigación avanzado, que hay que fortificar).
- **Área de influencia** (`inInfluence`, `nearInfluence` en `influencia.ts`): tus sistemas, tus atalayas y tus puestos de investigación. Para colonizar (expedición o pedir colonia desde el planeta) y para levantar un puesto de avanzada, basta con que el sistema esté dentro de ella o a un salto. Circe mide sus distancias desde ahí.
- **Puestos de avanzada** para minar sistemas no colonizados. Si el sistema tiene un mundo habitable, el puesto se puede ascender a colonia después (`colonyOpen` y `outpostUpgrade` en `economia.ts`): con la nave colonia allí, o pidiendo la colonia desde el planeta. No hace falta que esté a un salto, conserva sus estaciones y Circe lo propone como misión.

## 6.6 Obras militares y monumentos (`galaxia/obras.ts`)

- **Cuartel** (nv 1–2): escuadras más baratas y más fuerza en batallas al instante.
- **Batería orbital** (nv 1–3): +20 % de casco por nivel a tus flotas que luchan en ese sistema.
- **Monumento a la disformidad** (uno por sistema, a un dios), con efecto a 2 saltos:
  - Khorne: +10 % en batallas cuyo objetivo esté en su radio;
  - Tzeentch: +2 🔮 por sistema propio en su radio;
  - Nurgle: +25 % de alimentos y agua;
  - Slaanesh: +25 % de oro y +1 de actitud por turno con todos.
- **Fortaleza móvil** (astillero 3) y **Bomba de Vacío Caótico** (una por fortaleza, final de partida, carísima).

## 6.7 Megaproyectos y terraformación (`galaxia/megaproyectos.ts`)

- Son premios de la Turbotecnología: **Esfera de Dyson Oscura** (Industria III), **Relés de transporte** (Empíreo III)
  y **terraformación** (Respirabilidad en Industria II; Siembra y Tectónica en Industria III; Mundo Bastión en Guerra III).
- Se pagan turno a turno con el almacén del sector: si los convoyes no llegan, la obra se para.
- **Sondeo automático** de las naves científicas.

## 6.8 Posibles actualizaciones

- **Mercado interno** con precios que suben y bajan por escasez (el oro compra lo que falta en un sector).
- **Cadenas de producción visibles**: diagrama de flujo de cada sector (qué se extrae, qué se transforma, qué falta).
- **Huelgas** de los sindicatos que paralizan una categoría de edificios.
- **Rutas comerciales con los aliados** (Llama Negra, t'au en comercio) que se puedan saquear o proteger.
- **Agotamiento de yacimientos** a largo plazo, para empujar la expansión.

## 6.9 Ideas nuevas

- **Economía del Caos «de regalo»**: un sistema alternativo de reparto (sin precios) que dé más moral y menos
  producción, coherente con el anarquismo; el jugador elige modelo por sector.
- **Ciudades colmena liberadas**: conquistar un mundo colmena imperial da muchísima mano de obra pero exige reeducación.
- **Contrabando**: rutas ocultas con los piratas que no suben la Amenaza pero arriesgan la lealtad.
- **Monumentos compuestos**: dos monumentos de dioses enfrentados cerca provocan una tormenta disforme local.
- **Arcologías flotantes**: estaciones que se mueven por las rutas y llevan población y fábricas.
