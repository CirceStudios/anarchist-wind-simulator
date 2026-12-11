# 09 · Política y gobierno del Rey Anarquista

## 9.1 Módulos

`galaxia/politica.ts` (lógica, `pol(g)`) y `GobiernoPanel.tsx` (interfaz).

## 9.2 Asambleas y gobernadores

- Cada mundo con colonia tiene una **asamblea anarquista** que elige gobernador, con agenda propia y lealtad.
- Solo se piden agendas alcanzables ya (`agendaOpen`): «Los dioses miran» exige tener investigado el altar o el coliseo,
  y «Pan y circo» algún edificio de moral. Si un gobernador tiene una agenda imposible, la asamblea la cambia por otra
  al pasar turno, con unos turnos de gracia. En la Gran Asamblea, DeepSeek tampoco puede pedir lo que no está investigado.
- La lealtad baja con agendas incumplidas (suavizado en la fase B de depuración) y puede acabar en **rebelión**.

## 9.3 Respeto al Rey

- Sube con conquistas, victorias y agendas cumplidas; baja con derrotas y pérdidas.
- Es rey de por vida, pero sin respeto las tropas desertan, la gente se va y los gobernadores se pasan al Imperio.
- Más respeto significa más producción entregada por los gobernadores y más contagio anarquista en los mundos
  rivales vecinos (ver capítulo 12, D3).

## 9.4 Presupuestos

Deslizadores por categoría de edificio y para el mantenimiento de flotas civiles, militares y tropas. El oro paga
sueldos, mantenimiento y ejércitos.

## 9.5 Sindicatos del Caos, misiones de gremio y pactos ruinosos

- **Sindicatos:** exigencias con plazo; cumplidas, dan población gratis y mejores armas.
- **Misiones de gremio** y **pactos ruinosos**: tratos tentadores con un precio a largo plazo.
- **Gran Asamblea**: escena con las voces de DeepSeek y Polly (`writeAssembly`) donde se debaten las grandes
  decisiones del imperio.
- **Sala de Circe**: al abrir su panel, el Rey puede escribir un objetivo y consultar a Circe; la Cogitadora muestra
  sus avisos. Para oro, diamantes, agua, alimentos, ceramita y adamantium se ofrecen obras viables en sistemas
  propios sondeados. Se elige la primera y se autoriza un máximo de una a cinco obras; Circe encarga las siguientes
  una por una cuando termina la anterior, seleccionando entre las viables en ese momento. Sus costes y ubicaciones
  pueden variar. El plan se bloquea si no hay obra viable con materiales y nave libre, si se cancela la obra
  en curso o si se pierde su sector. Detenerlo impide nuevas órdenes, pero no cancela ni reembolsa la obra ya encargada. El plan se guarda en
  la campaña; los demás objetivos solo se conversan, no existe todavía una automatización general.
- Las delegaciones rivales aparecen tras establecer contacto; «Recibir» abre su canal diplomático existente, con sus
  conversaciones, propuestas y condiciones habituales. La sala no crea tratados ni contactos automáticamente.
- **Órdenes escritas, primera etapa**: el campo de la sala acepta órdenes explícitas para fijar presupuestos,
  lanzar sondas a sistemas explorados, fijar rumbo a flotas propias y detener el plan de Circe. Los nombres de
  sistemas y flotas deben ser exactos. La propuesta describe consecuencias y exige «confirmo» o el botón de
  confirmación; «cancelar» la descarta. También se puede elegir una obra escribiendo «acepto opción 1» y ajustar el
  límite con «2 obras». Se revalidan los requisitos antes de ejecutar.
- **Segunda etapa**: «investiga», «encola» y «desencola» aceptan el nombre o identificador exacto de una tecnología.
  La propuesta indica el coste y el posible perjuicio de cambiar la investigación activa. «Cancela obra», «sube obra»
  y «baja obra» aceptan el identificador de la cola, mostrado en la sala; se detallan el reembolso y el efecto sobre
  un plan activo. Todas estas acciones requieren confirmación y comprueban de nuevo el estado antes de ejecutarse.
- **Tercera etapa**: «para flota», «avanza flota» y «deshaz flota» utilizan el nombre exacto de una flota propia.
  Parar cancela el convoy y la misión colonial, pero termina el tramo actual si está en tránsito. Avanzar gasta
  movimiento y puede provocar sucesos; deshacer está sujeto a las restricciones habituales. «Acepta propuesta de»
  y «rechaza propuesta de» responden a la única oferta rival pendiente de la facción o líder indicados; advierten de
  sus consecuencias y comprueban los recursos y el estado al confirmar. Las demás acciones todavía requieren su interfaz.
- **Cuarta etapa**: «coloniza [planeta] en [sistema]» propone encargar una nave colonial en el astillero viable más
  rápido, no fundar una colonia inmediatamente. La propuesta muestra costes, mano de obra y tiempo estimado; al llegar
  se comprueban de nuevo los requisitos y costes de fundación. «Asigna convoy flota [nombre] entre [sistema] y
  [sistema]» establece una ruta entre dos sectores propios, atalayas o puestos y reemplaza la ruta anterior. Exige
  capacidad de carga; se deben detener antes las misiones coloniales, el sondeo automático y la caza de piratas de esa
  flota. Ambas órdenes usan nombres exactos, requieren confirmación y revalidan su estado. Los convoyes aliados y
  otras acciones aún requieren su interfaz.
- **Ajustes tras la fusión (11-12-2026)**:
  - **Dónde está la sala:** abajo del panel de Circe, fuera del historial. Avisos, delegaciones, plan y ayuda van en un
    desplegable con indicadores en la cabecera (☩ avisos, 📡 propuestas pendientes, 🜏 plan en marcha). La caja de
    escribir siempre queda al final; Enter envía y Mayús+Enter salta de línea.
  - **Nombres:** ya no hace falta escribirlos exactos (`byName`). Vale el nombre contenido o todas sus palabras, si no
    hay duda; si varios encajan, la sala pregunta «¿Cuál?» con las opciones. Las obras se pueden nombrar por edificio
    y lugar («cancela obra mina en Barricada II»), además de por identificador.
  - **Órdenes libres:** si una orden no encaja en ninguna forma pero lo parece (verbos de mando, o nombra una flota o
    un sistema tuyo), DeepSeek la reescribe en la forma exacta con los nombres reales (`traducirOrden`). La propuesta
    dice «Entendido como «…»» y exige confirmación igual que siempre.
  - **Estilo:** el recurso del plan se muestra traducido y la sala usa la estética rojinegra.
- **El Trono Anarquista (♛ Trono)**: la Sala de gobierno en grande, en su propia ventana, sobre la ilustración de la sala
  del trono (`public/art/trono_anarquista.jpg`, «Ni dios, ni señor, ni rey — sólo el Caos»). A la izquierda, Circe y la
  conversación; a la derecha, la sala desplegada (avisos, delegaciones, plan) y una caja de órdenes grande con el foco
  puesto. Es lo primero que sale al entrar en una cruzada empezada (el informe de la Cogitadora aparece al levantarse)
  y adonde lleva «Sentarme en el trono» al acabar el tutorial. En el panel lateral de Circe la sala sigue en pequeño.
  A la izquierda, la **vista rápida** (`VistaRapida.tsx`): recursos con su saldo por turno, mano de obra, Respeto,
  Amenaza y mantenimiento; investigación en curso y cola; tus sistemas (población, gobernador, obras); tus flotas
  (naves, dónde están, rumbo, convoy, cascos, tropas) y legiones; obras y astilleros; diplomacia con la Llama Negra;
  y lo pendiente (propuestas, sindicatos, misiones). Pulsar un sistema o una flota te lleva a él en el mapa.

## 9.6 Posibles actualizaciones

- **Leyes del Rey** al estilo de las de los rivales (mano dura, pan, propaganda), pero anarquistas: autogestión,
  milicias populares, consejos obreros, con efectos y tensiones.
- **Facciones internas** (veteranos de la Legión, sindicatos, cultos de cada dios) con influencia que cambia.
- **Elecciones periódicas** de gobernadores con candidatos que el jugador puede apoyar.

## 9.7 Ideas nuevas

- **El trono vacío**: un evento en el que la asamblea pide al Rey que abdique; si acepta, cambia el modo de juego
  (consejo colegiado) con bonus de moral.
- **Herejes dentro de la herejía**: un culto que quiere volver a adorar a un dios y rompe el pacto anarquista.
- **Prensa clandestina**: hojas de propaganda generadas por DeepSeek que circulan por tus mundos y por los rivales.
- **Juicios populares** a gobernadores corruptos, con el jugador como testigo.

### Órdenes en lote y planes largos
Si lo que escribes en la sala no es una orden exacta, Circe te contesta y, a la vez, DeepSeek (`traducirOrdenes` en
`ordenesChat.ts`) lo convierte en hasta 8 órdenes ejecutables con los nombres reales de la partida: sondas, presupuestos,
investigación, flotas, convoyes, colonias o «quiero minar X» (abre las opciones de minería). Salen como una lista
**«Órdenes que Circe ha formulado»**, con ✓/✕ en cada una y un botón «Confirmar todas» (o escribe «sí» o «todas»).
Nada se ejecuta sin confirmar. Las preguntas cortas son solo charla.
Si pides un plan, un análisis o medidas a corto, medio y largo plazo (`pidePlan` en `consejo.ts`), Circe contesta largo,
de 250 a 600 palabras, por fases y con pasos numerados, y la voz lo lee en trozos.
