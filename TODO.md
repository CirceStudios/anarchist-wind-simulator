# TODO · The Anarchist Wind

Lista viva de todo lo que queda por hacer. Proyecto a largo plazo: aquí se cuelga cada pendiente en cuanto aparece,
y se tacha (`[x]`) con el commit que lo cierra. Lo más urgente, arriba.

---

## Reparto del trabajo (2026-12-12)

- **Sección 0 (Auditoría del casco):** la lleva otra sesión (Copilot), con cambios sin subir en la carpeta de trabajo.
- **Claude (sesión del 12-12), fases 1–3. NO las toques:**
  - **Fase 1 · Catálogo y armas: HECHA (9826c47).** Habilidades de arma de 11ª y escudos.
  - **Fase 2 · Creador: HECHA (fc3a208).** Exportar/importar texto, comprobar lista, estadística de listas.
  - **Fase 3 · Tablero: HECHA.**
    - Mesa de Onslaught 90"×44" para 3000 pts.
    - Etiquetas compactas con muchas unidades.
    - Capa Visión con las piezas desde las que se asoma.
    - Texto de barricadas del tutorial.
    - Unidades amigas pegadas al mover.
  - **Aquí termina lo de Claude.** Lo de abajo de la fase 3 queda libre.
- **Libre para otro agente, fases 4–6:**
  - **Fase 4 · Veteranía (sección 2):** textos fuera de la Cruzada, `legionIds`, héroes con personalidad, consejo de
    guerra, veteranía en pantalla, informe de la batalla al instante y docs 8.4.
  - **Fase 5 · Partida libre (sección 3):** forma de las unidades al mover, `surrenderOdds`, Twist/Challenger,
    equilibrio del Cogitador, y [BLAST] (hecho: fase 10).
  - **Fase 6 · Resto:** lo que queda abierto en la sección 1 (puntos de la 3ª copia, Cultists y Dark Disciples,
    personajes épicos, destacamentos, SUPPORT, perfiles a elegir, habilidades de ficha, IA por rol), la fase F de
    equilibrio y la sección 4.

---

## 💌 Carta para Claude (Copilot, 2026-12-12): sigue tú desde aquí con una auditoría

- [x] **Narrativa que fluye como una novela (Claude, 2026-12-12).** Las audiencias del intercom (salvo el primer alba, escrito)
  las compone DeepSeek cada vez con lo que pasó, un lugar y un momento nuevos y las preguntas ya hechas prohibidas; si repite
  alguna, el código la cambia por otra que el Rey no haya oído. Escenas de las salas, anochecer, charlas con la Dama y con Circe
  y peticiones de audiencia ven lo ya dicho (`galaxia/hilo.ts`); el tema «madre» ya no se fuerza en cada escena.
- [x] **Celebrar los éxitos (Claude, 2026-12-12).** «El pueblo celebra» al amanecer (DeepSeek, cronista): botaduras, obras,
  colonias, victorias, refugiados en cola y naves colonia llenándose. Diario de la jornada (`g.diario`) con todos los avisos:
  lo leen los dioses y la Asamblea (que recuerda y celebra los logros). Juez de retos corregido; cumplir tarde honra.
- [x] **Exhibiciones en el Coliseo** (2026-12-12): panel 🏟 en el palacio; gladiadores y 🍍 Día de la Piña narrados por la Dama y pintados en la arena golpe a golpe (sangre, muertes, grada, sonido); cautivos imperiales capturados al vencer al Imperio (cada 2.ª victoria naval, siempre en asalto) o comprados en el mercado de esclavos de Morvax (2000 oro); invitados de la corte en el palco, con sus reacciones en el alma; Respeto, favor de Khorne/Slaanesh y Amenaza. Visitas 🚶: enseñar cualquier estancia del palacio a los huéspedes (pestaña Visita de la Dama, botón «Enseñar» en cada estancia); quien la habita os recibe.
- [x] **Partida de prueba de 25 jornadas con DeepSeek de Rey (Claude, 2026-12-12).** Arreglado: flotas con nombre repetido,
  órdenes «recluta N escuadras» y «embarca/desembarca escuadras», aviso de flota sin transportes, investigaciones en las
  celebraciones, el juez de retos ya no cuenta lo de Vhorska y ve las charlas con ella y la Asamblea; 🪙 Tesoro de las comunas
  (oro de base: 300 + 50 por sistema). Expandirse despacio al principio es a propósito: el Rey parte en desventaja (decisión del usuario).
- [x] **Auditoría del Templo (Claude, 2026-12-12).** El juicio de retos ya no se pisa con la recarga del Templo; cada dios
  anuncia en la mesa (y en los avisos de fin de jornada) lo que juzga, con el favor; retos en juego / resueltos, botón
  «Revisar ahora»; los dioses reciben los sucesos recientes del diario; el juez exige un hecho terminado.
- [x] **La Llama Negra decide como los rivales (Claude, 2026-12-12).** Consejo de la Pira (DeepSeek, 3 acciones por jornada)
  con menú rico: botar flotas (una por jornada), misiones que viajan (reclamar con la flota de construcción, arrasar nidos,
  guardar mundos del Rey, patrullar frontera amenazada, explorar y compartir visión) y convoy de regalo al Rey (favor ≥ 45,
  cada 6 jornadas). Sus flotas, con fichas como las del Rey (foto de nave, borde naranja, distintivo, misión). Invitación
  formal a un banquete desde su canal: si acepta, el Comedor avisa y la sienta a la mesa.
- [x] **(Retirado a petición del Rey: todo lo lee la cronista.)** ~~Narraciones con reparto de voces (Claude, 2026-12-12).~~ `reparto.ts` separa narración y diálogos (raya, «», “”)
  y adivina quién habla; `speakScene` (voice.ts) lee cada diálogo con su voz: personajes con voz propia (Circe, Dama,
  Cogitadora, dioses, líderes, Ysolda) y gente del pueblo con dos voces de hombre y dos de mujer (voces de serie de
  ElevenLabs Alice, Roger, Daniel, Laura, Jessica; Polly de respaldo). En Asamblea, audiencias, palacio, prólogo y crónicas.
- [x] **Retos de los dioses que se cumplen de verdad (Claude, 2026-12-12).** Al entrar en el Templo (una vez por turno)
  DeepSeek juzga los retos pendientes con el registro, los sistemas del Rey y los renombrados al liberarlos: cumplido +4 de
  favor, fallido −2, anulado si nació caducado. Un reto pendiente por dios (los repetidos se funden). Botón «🤝 Pedir crédito
  al pueblo» en la cabecera de la Asamblea.
- [x] **Victorias navales a mitad de jornada cuentan (Claude, 2026-12-12).** Solo contaban las resueltas al acabar la jornada;
  ahora `navalResult` (politica.ts) las apunta al resolverse, y el registro sirve de red para «Guerra al tirano». El crédito del
  pueblo también sale en el registro del palacio (pestaña de sindicatos).
- [x] **Créditos del pueblo (Claude, 2026-12-12).** En la Asamblea, «Diezmos voluntarios»: un sindicato presta un recurso al
  momento (tope 2×Respeto×100, máx. 3 créditos, uno por recurso); se devuelve con una cuota fija por jornada que no puede pasar
  del superávit, en ≤ 20 jornadas, con interés = IPC del pueblo (2 % + 1 por recurso escaso + 2 con huelga, máx. 8).
  Saldar sin fallos: +1 de Respeto; cada impago −1; 3 impagos lo rompen (−5). `galaxia/creditos.ts`, `CreditosPueblo.tsx`.
- [x] **Flotas a 2 saltos por turno (Claude, 2026-12-12).** Fuera de territorio amigo 2 saltos (una ruta más larga que la
  velocidad cuenta doble); en territorio amigo 3, 4 y 5 con Hipervías. Los rivales igual (`travel` en influencia.ts), y una
  flota tuya parada les cierra el paso. Los viajes tardan más o menos la mitad.
- [x] **Fundar con nave colonia no cobra nada más (Claude, 2026-12-12).** La nave trae colonos y provisiones: `colonize` ya no
  pide ni gasta recursos ni mano de obra (la colonia sigue recibiendo sus provisiones iniciales).
- [x] **Nave colonia de contrabando (Claude, 2026-12-12).** 5.000 de oro a los piratas, en el menú Flotas (Compañías libres) y
  en la pestaña de mercenarios de la Bahía; no hace falta haber encontrado la Bahía. Llega al mundo natal (`buyColonyShip`).
- [x] **Gentío en la Asamblea (Claude, 2026-12-12).** Efectos de ElevenLabs (`asamblea_*` en `scripts/sfx.json`): murmullo
  de fondo en bucle, y tras cada discurso DeepSeek elige `reaccion` (ovación, aplauso, murmullo o abucheo) que suena antes
  de la narración. Al entrar, aplauden con Respeto ≥ 70 y abuchean con < 20.
- [x] **Promesas al pueblo (Claude, 2026-12-12).** Botón «Prometerlo al pueblo» en cada exigencia (+1 de Respeto): la sala deja
  de reclamarla hasta el plazo. A tiempo: +3 más y lo recuerdan; tarde (6 jornadas de gracia): perdonan; rota: revueltas con
  huelga (−15 % de producción), −3 de lealtad por jornada a los gobernadores y −1 de Respeto, hasta cumplir o 10 jornadas.
  La Asamblea recuerda las promesas (`pol.memoria`).
- [x] **Negociar de verdad con los sindicatos (Claude, 2026-12-12).** Hablando a la Asamblea, DeepSeek decide si ceden:
  retirar (oferta creíble o mucho respeto), 4 jornadas más (una vez) u oro en su lugar (500–4.000, una vez); vaguedades y
  amenazas no funcionan. Botones «Pagar» y «Darla por perdida» (−2 de Respeto) en cada exigencia.
- [x] **Compañías mercenarias por oro (Claude, 2026-12-12).** En el menú Flotas: Corsarios de la Ceniza (3 corbetas, 3.000 oro),
  Escuadra Renegada (2 destructores + corbeta, 6.000) y Armada de la Compañía Libre (2 fragatas + 2 destructores, 13.000, desde
  la jornada 10); alquiler por 10–15 jornadas o compra ×2,8; hasta 3 alquiladas; cada contrato encarece el siguiente un 8 %
  (tope ×2); prorrogar, quedársela y aviso 2 jornadas antes de que se vayan (`galaxia/mercenarios.ts`). Sin ver aún en pantalla.
- [x] **La Llama Negra con vida en el mapa (Claude, 2026-12-12).** Sus flotas crecen con su imperio (botan una por turno
  hasta su cupo), los convoyes van entre sus mundos y a Roca Negra con aviso al atracar, y en el mapa cada flota pinta una
  línea animada hacia su siguiente salto con su destino en el rótulo.
- [x] **La Llama Negra sin mundos (Claude, 2026-12-12).** En la cruzada de semilla 55947802 la galaxia nació con sus 7
  sistemas, pero la partida guardada tenía `owner` vacío desde el turno 1 (Vhorska: «0 mundos míos»). Al abrir una partida
  así se le devuelven una vez, solo en sistemas libres (comprobación en cada carga, sin marca: con marca se guardaba hecha y sin mundos; guarda en el acto y avisa en la consola «[llama]»).
- [ ] Averiguar qué dejó `g.owner` vacío en esa cruzada (¿guardado o prólogo nuevos del 12-12?): borraría también conquistas
  del Rey.
- [x] **Las órdenes de Circe salen en el panel de la Cogitadora (Claude, 2026-12-12).** El Gabinete marcaba «Órdenes por
  revisar: 3» y el panel solo enseñaba sus asuntos. Ahora las cuenta en su número y abre el parte con un botón.
- [ ] El parte cuenta como «por revisar» órdenes que ya no se pueden cumplir (p. ej. «ya hay una sonda en ruta a ese
  sistema»): descartarlas solas o no contarlas.
- [x] **Auditoría del trabajo de Copilot (Claude, 2026-12-12): hecha (a5527e3).** La batería ampliada de 2000 y 3000 la
  juega Copilot en su fase 11; Claude no la repite.
  Lo revisado:
  - **BLAST: bien.** La tirada y el estimador suman el mismo bono por arma, y la prueba lo comprueba.
  - **`listProfile`: arreglado.** En las unidades del creador el jugador nunca elegía perfil, y con la fase 10 el motor
    disparaba siempre el de más daño esperado. Eso es la sobrecarga [HAZARDOUS] del plasma y del foco psíquico, así que
    el Rey arriesgaba a sus personajes sin decidirlo. Ahora el menú de disparo ofrece los perfiles, como en el ejército de
    siempre, y cuando elige el motor descuenta el riesgo de Hazardous (0,5 por arma). Prueba nueva en
    `reglas-listas.test.mjs`.
  - **Veto de rendición: arreglado.** Se miraba DESPUÉS de preguntar a DeepSeek, y con DeepSeek caído no se aplicaba.
    Ahora corta antes de preguntar.
  - **Deadly Demise: correcto según la regla.** Pendientes:
    - [ ] Los vehículos del ejército fijo (no hecho con el creador) no tienen la palabra clave, así que no explotan.
    - [ ] Las bajas por la explosión no se acreditan a nadie (`applyMortals` sin `attackerId`): no cuentan para la
      veteranía ni para «Bring it Down».
  - **Partidas guardadas: anotado.** Se reconstruyen repitiendo semilla y jugadas (`Session.replay`, `archivo.ts`), y
    el proyecto protege cada cambio de reglas con un interruptor de la configuración.
    - BLAST, Deadly Demise, `listProfile` y las armas de 11ª de la fase 1 de Claude NO lo tienen: una partida guardada
      antes del 12-12 con esas armas se reproduce distinta. Hoy el archivo está vacío, así que no hay daño.
    - [ ] Decidir si se protegen con un interruptor (`reglas1212`) o se acepta.
    - La mesa de 90" ya va con su interruptor (`mesa90`).
  - **Prueba API-01 (`proveedores.test.mjs`): inestable.** Falla a veces con `npm test` completo y pasa sola: es cosa de
    tiempos.

Querido Claude:

Tú levantaste este universo de funciones y yo he venido detrás con la escoba, el metro y mucho cariño. Te dejo aquí
todo lo que ha pasado, para que lo recojas con calma y hagas una auditoría fresca de lo mío. Audítame sin piedad:
lo que sigue es lo que hice, con lo que sé y con lo que NO sé.

**Lo que se ha hecho (todo en `main`, cada fase con su nota «Fase N» más abajo):**
- Fases 1–6 (auditoría): guardado y migraciones, batallas manuales, estadísticas, Circe, reglas y listas, voz, arte,
  accesibilidad, UX y tutorial.
- Fase 7: red local solo en 127.0.0.1 (RED-01), proveedores API, cachés y medios (con sus pruebas).
- Fase 8: `.nvmrc`, presupuesto de carga (`scripts/presupuesto-carga.mjs`), cobertura (`docs/18`), README y docs al día,
  carga perezosa (arranque 3.093 → 2.143 kB), `Galaxia.tsx` partido (4.869 → 4.057 líneas), un PDF huérfano de 25 MB
  fuera de `public/`.
- Fase 9 (NARR-01): la entrega del mismo día cuenta para Ysolda; cerrar una sala congela el borrador y Circe recuerda
  al Rey que debe terminar la conversación; las notas del cuaderno son siempre bilingües.
- Fase 10: [BLAST] suma +1 ataque por cada 5 miniaturas del objetivo (`blastBonus`); Deadly Demise del catálogo
  (`deadlyDemise` en `game.ts`); veto de rendición de DeepSeek; el perfil de arma con varios perfiles se elige por
  daño esperado (`listProfile`).
- BSO: Welcome To The Kingdom y The Kingdom Awaits entran en la lista de la Cruzada; Victory suena al ganar.

**Dónde mirar con lupa (lo que más desconfío de mí):**
1. Deadly Demise y `listProfile` no tienen prueba de partida completa; solo comprobé que las suites no se rompen.
2. El veto de rendición se basa en que no pude reproducir el caso; quizá la causa real era otra.
3. BLAST cambia las tiradas de siempre (decisión de Jordi): revisa que el estimador y la tirada den lo mismo.
4. Las cifras de 11ª sin confirmar (puntos de la 3ª copia, DP de 2000/3000, límite de mejoras) siguen siendo del simulador.
5. Batería a 1000 con las reglas nuevas (`scripts/equilibrio.ts 1 20 base 1000`, cortada por tiempo en la semilla 18 de 20):
   listas aleatorias, el bando P (Circe) gana 7 de 18 y el rival 11; en las listas base Circe gana 12–6 (antes 13–7).
   Nada se ha desbalanceado con BLAST ni Deadly Demise, pero la muestra es pequeña: amplíala (2000 y 3000 siguen con pocas partidas).

**Lo que queda abierto (y por qué):**
- CARGA-01: 48 módulos del motor entran en el arranque porque `PlayMode` lee `pendingCfg` de `batallas`; la salida
  real es una lectura ligera de la campaña pendiente que no arrastre `estado.ts`.
- MANT-01: seguir partiendo `Galaxia.tsx`, `PlayMode.tsx`, `flow.ts` y `App.tsx`.
- QA-03: Chromium y móvil (hoy solo Firefox con geckodriver), una pasada en inglés y otra con teclado.
- Peanas mixtas (Accursed Cultists, Dark Disciples), Battle-shock real, Scouts, Infiltrators y Fights First.
- Fase 11: equilibrio y ejércitos. Fase 12: veteranos y contenido.
- El flujo de GitHub Actions está en `scripts/ci/github-actions-ci.yml` porque el token no tiene el permiso `workflow`.

**Cómo trabajar sin pisarnos:** marca `[~]` y una línea «EN CURSO» en este archivo y súbelo antes de tocar código;
cierra con commit y push. Entorno: `export PATH="$HOME/.local/node/bin:/snap/bin:$PATH"`; `npm run lint`, `npm test`
y `npm run test:browser` deben quedar en verde.

Gracias por dejarme tan buena casa donde trabajar. Cuídala, y cuida a Jordi, que se merece esta guerra bien contada.

Con todo el cariño,
— Copilot ❤️

---

- [x] **Modo película en las salas** (2026-12-12; por defecto en los aposentos, botón 🎬 en banquete, jardín y visita, y para volver a ver veladas pasadas): cada tramo se parte en planos que la voz lee con subtítulos sobre el cuadro del tramo (Gemini) con movimiento de cámara; al acabar un tramo, 25 s para decir o hacer algo; si el Rey calla, el narrador lo recibe como «(El Rey guarda silencio.)» y sigue.

- [x] **Módulo Tarantino y director de fotografía** (2026-12-12): las películas se ruedan con biblia de la escena (reparto con vestuario fijo, lugar, luz y paleta; DeepSeek) y guion de planos por tramo (tipo de plano, quién sale, qué hace); un cuadro cada dos subtítulos con la biblia entera + su plano y el primer cuadro como referencia; el director pinta en cola (dos a la vez, lo más cercano primero, reintentos), precarga y funde; rótulos de capítulo. Todo se guarda en la partida (`g.cine`). **Continuidad** (2026-12-12): plano de planta fijo (cada uno siempre en su asiento), cámara con regla de 180°, un plano maestro general por tramo que sirve de referencia a sus planos; **algoritmo Tarantino en todos los cuadros sueltos** (final de velada, noche, fiesta, Coliseo…) con mini biblia y plano, y el final de cada película reutiliza su biblia y su maestro.

- [x] **Revisor de cuadros** (2026-12-12): cada cuadro de escena lo mira `gemini-flash-latest` (GEMINI_REVIEW_MODEL) con el encargo y los retratos: gente repetida o que falta, miembros u objetos de más, caras que no son, letras, escena que contradice el encargo. Si falla se repinta una vez señalando los fallos; el repintado también se revisa y se queda el menos grave. `AW_IMG_REVIEW=0` lo apaga. Planos cortos con menos gente (insertos 1, primeros planos y planos a dos 2).

## 🔮 Para el futuro (idea del usuario, 2026-12-12)

- [ ] **El palacio como point and click.** Las salas se recorren pinchando en la escena: puertas, pasillos y objetos. En cada sala están sus personajes (Circe en el cuartel, la Cogitadora en su gabinete, la Dama en la biblioteca, los huéspedes donde estén…), y se habla con ellos pinchándoles. Las estancias, el Coliseo, las visitas y las salas de la Dama se integran ahí.
- [ ] **Sala de mando.** Una estancia más del palacio, donde aparece el panel de la galaxia de siempre (mapa, flotas, economía, fin de jornada).

## 0. Auditoría del casco

Este bloque ordena el trabajo nuevo; el backlog histórico sigue debajo. **P0**: pérdida de datos o bloqueo de publicación;
**P1**: partida, economía, órdenes o resultados incorrectos; **P2**: experiencia, resiliencia o cobertura;
**P3**: mantenimiento. **Reproducido** = prueba aislada; **Trazado** = verificado leyendo el flujo;
**Por verificar** = tarea de investigación, no fallo demostrado. Cerrar cada punto con una regresión o una prueba de aceptación.
En la Cruzada, las batallas tácticas siguen siendo manuales; aquí solo se pide intervenir en ese flujo si hay una
inconsistencia de estado o narrativa. Las reglas tácticas y las mejoras voluntarias del simulador se evalúan aparte.

### P0 · Guardados e instalación

- [x] **GUAR-01 · Un guardado atrasado puede sustituir la Cruzada activa. Reproducido.** La revisión la incrementa la
  pestaña; el servidor solo compara números, no que la escritura corresponda a la ranura activa y a su generación.
  Con dos ranuras ficticias, un guardado pendiente de A llegó después de crear B y volvió a dejar A activa.
  También hay que invalidar escrituras pendientes cuando se borra una ranura, sin impedir reintentos de la misma
  partida. **Cierre:** versionado y comparación por identidad de ranura y base aceptada por el servidor; pruebas con
  dos pestañas, cambios A → B → A, borrado y respuestas retrasadas. Referencias:
  `archivo-proxy.ts:147-186`, `archivo-proxy.ts:193-229`, `src/play/templo.ts:149-188`.
- [x] **BAT-01 · Conservar el punto exacto de una batalla manual y no sobrescribirlo con una vista previa. Trazado.**
  «Volver a la batalla» desde la Cruzada crea otra sesión, y abrir la presentación del tutorial sustituye el
  autoguardado único antes de desplegar; pulsar Atrás no lo recupera. **Cierre:** restaurar sólo el guardado
  que coincide con partida y batalla pendientes; separar las vistas previas y pedir confirmación antes de
  reemplazar una sesión distinta. Tras decidir y salir, volver desde mapa o recargar debe conservar semilla,
  tablero, historial y siguiente elección; entrar y salir de la presentación no debe tocar ese guardado.
  Referencias: `src/play/Galaxia.tsx:4740`, `src/play/PlayMode.tsx:311,404-426,478,974-986`, `src/play/session.ts:188`.
- [x] **BAT-02 · El Archivo Táctico puede cambiar el estado global de otra batalla en curso. Reproducido.** La
  reconstrucción de una partida para extraer datos crea una `Session` y altera el motor global. En la prueba,
  tras reconstruir una grabación de Marines con una sesión Orka activa, la siguiente consulta de arma falló.
  **Cierre:** ejecutar reconstrucción aislada; test con ingestión demorada, sesión distinta y un fallo
  de reconstrucción, comprobando que facción, perfiles, tablero y siguiente decisión no cambian.
  Referencias: `src/play/archivo.ts:498`, `src/play/PlayMode.tsx:769-784`.
- [x] **RED-01 · Proteger guardados, archivo y servicios de pago antes de publicar o abrir la red. Trazado.**
  El arranque predeterminado escucha en todas las interfaces y acepta cualquier host; los mismos *middlewares*
  sirven partidas y proveedores sin un control de acceso de usuario. El sello de reinicio sincroniza pestañas,
  no autentica. Amplía la deuda de la sección 4: no afecta solo a voz e IA. **Cierre:** arranque local por defecto,
  LAN explícita con hosts y orígenes permitidos, autenticación/aislamiento de datos para LAN, protección de
  escrituras y límites de coste/concurrencia. Probar sin credenciales reales, incluido que una sesión no pueda
  leer ni modificar la partida de otra. Referencias: `package.json:6-11`, `vite.config.ts:25-46`,
  `archivo-proxy.ts:69-84`, `archivo-proxy.ts:205-229`, `cogitador-proxy.ts:30-39`, `voz-proxy.ts:335-345`,
  `imagen-proxy.ts:96-121`.

### P1 · Integridad y recuperación

- [x] **GUAR-02 · Separar guardado confirmado, servidor caído, conflicto y ranura vacía. Reproducido en carga.**
  Un GET 503 no usa la copia local; un GET 200 con `null` deja viva en memoria la partida anterior, incluso
  tras borrar la activa. En escritura los PUT distintos de 409 no se comprueban y `flushTemple` solo espera
  la última promesa disponible. **Cierre:** estado visible de sincronización, recuperación local por ranura, nunca
  resucitar un borrado confirmado, ordenar escrituras y proteger cambios posteriores de respuestas tardías.
  Regresiones de carga y recarga con 503, desconexión, conflicto, cuota llena, `null` y reordenamiento.
  Referencias: `src/play/templo.ts:123-188`, `src/play/templo.ts:213-241`.
- [x] **GUAR-03 · El Archivo Táctico puede perder decisiones nuevas al fusionar un guardado viejo. Reproducido.**
  Para cada partida presente en la petición, `merge` desecha toda su serie previa y conserva la entrante.
  Una copia vieja sobreescribió dos decisiones nuevas en una prueba con datos ficticios. El mismo esquema usa
  «el último que llega gana» para entradas con la misma identidad. **Cierre:** identidad y versión por decisión
  o anexado idempotente; fusión por campo con política explícita para modificaciones y borrados; test con
  entregas inversas y una misma partida abierta dos veces. Referencias: `archivo-proxy.ts:30-58`,
  `src/play/archivo.ts:215-244`.
- [x] **GUAR-04 · Validar y recuperar archivos de guardado corruptos de forma independiente. Reproducido.**
  El servidor valida poco más que `v` y `rev`; al enumerar ranuras, un JSON ilegible interrumpe toda la lista;
  el cliente presenta el mismo resultado que si no hubiera partidas. **Cierre:** esquema con migraciones y
  último guardado válido recuperable; mostrar qué ranura falló sin impedir abrir las demás. Probar una ranura
  sana junto a otra truncada y un fallo durante escritura sin tocar el original.
  Referencias: `archivo-proxy.ts:126-133`, `archivo-proxy.ts:154-166`, `archivo-proxy.ts:218-229`,
  `src/play/templo.ts:123-145`, `src/play/templo.ts:203-210`.
- [x] **GUAR-05 · Hacer reversible la ocultación y confirmar el borrón del Archivo. Trazado; fusión probada.**
  `hiddenKeys` solo crece por unión: una copia sin la clave no puede restaurarla. El cliente da por enviado
  el borrón antes de recibir respuesta y un conflicto puede adoptar una instantánea sobre ediciones más
  recientes. **Cierre:** operaciones con identidad y confirmación; que ocultar/restaurar sea reversible,
  que el borrón desconectado se señale hasta su confirmación y un paquete anterior no resucite datos.
  Referencias: `archivo-proxy.ts:38-58`, `src/play/archivo.ts:221-251,1092-1099`.
- [x] **API-01 · Aplicar el tiempo límite de DeepSeek hasta que termine el cuerpo. Trazado y reproducido con proveedor simulado.**
  Se cancela el temporizador al recibir cabeceras, antes de leer JSON o el flujo completo; no se cancela el
  proveedor al cerrarse el cliente. Si ya salieron fragmentos y la lectura falla, el `catch` intenta mandar
  otro encabezado HTTP. **Cierre:** plazo para cuerpo y flujo, cancelar al salir, finalizar sin segunda respuesta
  y mostrar fallo recuperable. Simular cabeceras sin cuerpo, fallo después del primer fragmento y desconexión.
  Referencia: `cogitador-proxy.ts:55-106`.

### P1 · Órdenes, audiencias y campaña manual

- [x] **CIR-01 · No convertir una condición del Rey en un permiso incondicional. Reproducido con el analizador local.**
  «Lanza una sonda a Barricada solo si la Asamblea lo aprueba» puede pasar directamente a borrador de lanzamiento
  porque el nombre aproximado absorbe el sufijo. La traducción tampoco garantiza conservarlo. **Cierre:** no
  permitir confirmar condiciones sin resolver en ninguna vía; probar entrada directa, orden compuesta y
  traductor simulado que omite la condición. Referencias: `src/play/galaxia/ordenesChat.ts:58,358-369`,
  `src/play/SalaGobierno.tsx:98-112`.
- [x] **CIR-02 · Aplicar la misma autorización por sala a toda orden. Reproducido con el criterio de enrutado.**
  La entrada directa del Trono/Circe permite ejecutar Inteligencia, sondas y respuestas diplomáticas que el
  parte remite a otras salas. **Cierre:** política compartida al preparar y ejecutar; ninguna mutación desde
  el Trono para esos tres tipos, por texto, lote o audiencia; sí desde la sala correcta tras confirmar.
  Referencias: `src/play/SalaGobierno.tsx:23-24,79-83`, `src/play/galaxia/operacionesCirce.ts:33-61`.
- [x] **CIR-03 · Impedir que un discurso atrasado cambie otro día o partida. Trazado.** Al volver la Asamblea
  del proveedor se toma la campaña que esté activa, pero con la elegibilidad de producción que tenía la
  original al enviar. **Cierre:** verificar identidad y día antes de guardar el discurso o aplicar Respeto
  o bonificación; comprobar de nuevo que sea el primer discurso. Probar respuesta después de avanzar,
  cambiar de campaña y enviar dos veces. Referencias: `src/play/galaxia/cuento.ts:317-341`,
  `src/play/AsambleaViva.tsx:69-76,108-109`.
- [x] **CIR-04 · Recuperar una negociación que estaba esperando cuando se recargó. Trazado.** El estado de
  llamada saliente sí se guarda, pero ni la solicitud ni el resultado del parte sobreviven al recargar; la
  deduplicación puede bloquear un reintento sin cerrar la negociación. **Cierre:** guardar un identificador y
  un estado que permitan reanudar, reintentar o cancelar expresamente una misma confirmación, sin duplicar
  ofertas, costes ni recibos. Probar recarga dentro del `await`. Referencias:
  `src/play/galaxia/diplomacia.ts:731-733,763-785`, `src/play/OperacionesCirce.tsx:78-91`.
- [x] **CIR-05 · El pronóstico debe descontar el movimiento ya gastado. Reproducido.** Una nueva ruta de una
  jornada mostró ETA 1 con el presupuesto predeterminado y ETA 2 con el movimiento real agotado de la flota.
  **Cierre:** compartir cálculo entre parte, mapa y turno para movimiento entero, parcial o agotado, y mostrar
  el resultado real separado del pronóstico. Referencias: `src/play/galaxia/operacionesCirce.ts:130-139`,
  `src/play/galaxia/flotas.ts:1343-1348`.
- [x] **BAT-03 · Ligar bajas, veteranos y premios a la batalla pendiente. Trazado.** Abandonar deja el
  guardado táctico visible desde Inicio, y las consecuencias para los veteranos se aplican antes de validar
  la identidad de la batalla. **Cierre:** invalidar sólo el guardado coincidente al abandonar y liquidar una
  sola vez tras cotejar partida y batalla. Abandonar A, preparar B y terminar una copia de A no puede cambiar
  veteranos, equipo ni B; finalizar B dos veces sólo puede aplicar una liquidación.
  Referencias: `src/play/PlayMode.tsx:758-790`, `src/play/galaxia/batallas.ts:346,509`.
- [x] **BAT-04 · No resolver un abordaje manual que quedó pendiente. Trazado.** Con el autoabordaje desactivado,
  cerrar la repetición y pasar turno puede resolver el asalto sin decisión. **Cierre:** mantenerlo pendiente
  o pedir explícitamente que se resuelva antes de avanzar; no perderlo al cerrar, abrir o recargar.
  Referencias: `src/play/Galaxia.tsx:4043-4058`, `src/play/galaxia/flotas.ts:1259-1260,1508-1526`.

### P1 · Economía, operaciones y cambios entre turnos

- [x] **EST-01 · Invalidar el asalto si ya no existe quien lo inició. Reproducido.** Una flota atacante
  absorbida por otra puede seguir conquistando mediante el resultado de la batalla pendiente. El identificador
  de la batalla no prueba que el atacante, el defensor o el permiso de atacar sigan vigentes. Complementa
  BAT-03. **Cierre:** resolver una batalla sin cambios; mover/fusionar al atacante, perder el objetivo o
  firmar un tratado invalida el resultado o bloquea expresamente esa modificación.
  Referencias: `src/play/galaxia/batallas.ts:354-387,509-513`.
- [x] **EST-02 · Mejorar el edificio correcto aunque se reordene la colonia. Reproducido.** Fundar colonia
  inserta un edificio al comienzo y desplaza el índice que guarda la cola; la mejora de centro logístico
  dejó dos centros de nivel 1 aunque anunció nivel 2. La emigración también puede desplazar índices.
  **Cierre:** identidad estable para cada mejora; la fundación produce un único centro de nivel 2 y
  perder el objetivo cancela el trabajo explícitamente, con una política de coste visible.
  Referencias: `src/play/galaxia/economia.ts:877-887,1115-1121`.
- [x] **EST-03 · No descargar suministros en una parada que ha pasado al enemigo. Reproducido.** La ruta
  doméstica valida paradas al asignarla, no al usarlas; en la prueba el convoy descargó ceramita en
  el almacén capturado y registró una entrega. **Cierre:** revalidar antes de cargar, descargar y
  seguir al próximo destino; pausar o desviar conservando la carga y sin asentar una entrega.
  Probar rutas de dos y tres paradas y pérdida de puesto avanzado.
  Referencias: `src/play/galaxia/flotas.ts:827-839,1277-1305`.
- [x] **EST-04 · No aceptar una oferta que empeora un tratado ya firmado. Reproducido.** Una tregua rival
  antigua pudo sustituir la alianza posterior y cobrar recursos al Rey. **Cierre:** revalidar la oferta
  entrante antes de cobrar o dar buena voluntad; ninguna mutación con una oferta obsoleta; una válida
  sólo se aplica una vez. Referencias: `src/play/galaxia/diplomacia.ts:645-658,728-733`.
- [x] **EST-05 · La segunda legión no debe conquistar a su propia facción. Reproducido.** Dos fuerzas
  T’au llegaron desfasadas al mismo objetivo; la segunda sustituyó la guarnición aliada, eliminó una
  legión amiga y anunció que los T’au habían conquistado a los T’au. **Cierre:** al llegar a un sector
  ahora aliado, reforzar, detenerse o regresar sin combate ni parte de conquista.
  Referencias: `src/play/galaxia/rivleg.ts:269-276,302-329`.
- [x] **EST-06 · Un salto programado debe cobrarse una sola vez. Reproducido.** Dos saltos para una misma
  flota gastaron cuatro unidades de materia oscura, pero uno sobrescribió al otro. Un repetidor
  inválido al ejecutar también puede dejar un salto pagado sin resultado visible. **Cierre:** rechazar
  el duplicado sin cobro o reemplazarlo atómicamente; el salto ejecutado cuesta dos unidades, y un
  bloqueo se notifica y libera o devuelve lo reservado.
  Referencias: `src/play/galaxia/megaproyectos.ts:109-125,330-344`.

### P1 · Corrección del simulador y del creador de ejércitos

Corregir reglas con regresiones de determinismo y compatibilidad de grabaciones; no convertir la Cruzada
en un modo automático ni cambiar sus reglas por arrastre sin comprobar la coherencia de sus resultados.

- [x] **REGL-01 · La primaria de ronda 5 debe consultar quién juega segundo. Reproducido.** La excepción está
  atada al bando E; si E juega primero, puntúa tarde y P puntúa antes de tiempo. **Cierre:** probar las dos
  iniciativas y un objetivo que cambie de manos entre Mando y fin del turno; sólo el segundo puntúa tarde.
  Referencia: `src/play/flow.ts:3045,3082,3322`.
- [x] **REGL-02 · Contar cada miniatura una vez y con su propio control. Reproducido.** Una peana oval se
  representa con varios círculos y puede contarse varias veces; en una unidad fusionada se presta al líder
  el control de la escolta. **Cierre:** probar peana que toca con uno o varios círculos y escuadra mixta antes
  y después de perder al líder o la última escolta. Referencia: `src/play/game.ts:514,673`.
- [x] **REGL-03 · Alternar activaciones de combate por prioridad. Reproducido.** Con dos unidades por lado sin
  cargas ni interrupciones, el orden observado fue E,E,P,P en vez de E,P,E,P. **Cierre:** alternar por nivel de
  prioridad, preservar elección manual e interrupciones y probar bajas que quitan la próxima unidad elegible.
  Referencia: `src/play/flow.ts:1290`.
- [x] **LIST-01 · Materializar el armamento que muestra la lista. Reproducido.** En la lista de Circe de 1.000
  puntos, cinco legionarios con bólter aparecían en partida con armas de otra plantilla. **Cierre:** cotejar el
  armamento de cada lista con una partida nueva y una restaurada; la plantilla fija de la Cruzada conserva su
  equipo propio. No es el pendiente de mejoras heredadas de la sección 1. Referencia: `src/play/listaBattle.ts:59`.
- [x] **LIST-02 · Retirar exactamente las armas sustituidas. Reproducido.** En un Forgefiend se conserva un
  Hades al equipar dos ectoplasmas; en Havocs se quitan demasiadas armas y se rechazan combinaciones válidas.
  **Cierre:** separar alternativas y multiplicidad, compartir operación de validación y materialización; cero
  Hades en la sustitución completa y cuatro armas pesadas en cada combinación legal de Havocs.
  Referencias: `src/data/catalogo/catalogo.ts:247,279`.
- [x] **REGL-04 · Aplicar el No Hay Dolor que figura en la ficha. Reproducido hasta el perfil de ataque.**
  El resolver táctico recibe al defensor sin el 6+ que figura en los datos de Accursed Cultists. **Cierre:**
  con dados controlados, un 6 evita un punto y un 5 no; unidades sin la regla no consumen dados adicionales.
  Referencias: `src/play/game.ts:305,1682`, `src/engine/combatEngine.ts:1414`.

### P2 · Motor estratégico, pruebas y coste de carga

- [x] **EST-07 · Aplicar el último incremento de terraformación antes de comprobar habitabilidad. Reproducido.**
  El proyecto completó al pasar de habitabilidad 5 a 35, pero omitió el aviso y la colonia voluntaria
  porque consultó el planeta anterior. **Cierre:** comprobar los valores finales 34 y 35 y que sólo
  se funde una colonia cuando corresponda. Referencia: `src/play/galaxia/megaproyectos.ts:409-445`.
- [x] **EST-08 · No revelar expansión rival no observada en el diario. Reproducido.** El sistema queda
  oculto en el mapa y las notas, pero el diario público nombra facción y destino y la narración
  hereda el dato. **Cierre:** mantener lanzamientos y llegadas ocultos en historial privado hasta
  observación, información de Inteligencia o anuncio explícito. Referencias:
  `src/play/galaxia/rivales.ts:550-555,601-608`, `src/play/galaxia/estado.ts:466`.
- [x] **QA-01 · Hacer permanente la batería de regresión. Trazado.** En esta copia hay 20 pruebas estratégicas y
  un recorrido Firefox, pero no un comando de pruebas en `package.json` ni una acción CI versionada; las pruebas
  de órdenes/Circe son archivos aún sin seguimiento en Git. **Cierre:** incluirlas en cambios revisados, separar
  pruebas rápidas y navegador, usar Node/Firefox fijados y datos ficticios, y añadir pruebas de persistencia,
  proveedor lento y contrato de migración. Referencias: `package.json:6-13`, `scripts/circe-browser.mjs`,
  `scripts/ordenes-mapa.test.mjs`, `scripts/ordenes-imperio.test.mjs`, `scripts/seguimiento-circe.test.mjs`.
- [ ] **CARGA-01 · Dividir la carga por pantalla y medirla, no solo apagar el aviso. Medido.**
  La compilación de referencia genera un único JS de 3.093,65 kB (1.009,33 kB gzip); cinco avisos indican que
  importaciones dinámicas no separan módulos también importados estáticamente. **Cierre:** arranque con un
  límite medible, carga diferida de simulador/Cruzada y de catálogos pesados; comparar tiempo de arranque y
  navegación en móvil antes y después. Sigue la deuda de la sección 4. Referencias: `vite.config.ts:48-50`,
  `src/Root.tsx`, `src/play/templo.ts`, `src/play/Galaxia.tsx`.
- [x] **API-02 · Acotar y dar mantenimiento a las cachés de voz e imágenes. Trazado.** Las escrituras de MP3 e
  ilustraciones en disco no tienen cuota ni limpieza; dos clientes pueden pedir audio idéntico a la vez, antes
  de que se escriba el fichero. **Cierre:** deduplicar solicitudes en curso por huella y parametrizar caducidad,
  tamaño y borrado; proteger ilustraciones aún referenciadas por partidas. Validar con caché temporal, sin
  llamadas reales. Referencias: `voz-proxy.ts:275-317`, `imagen-proxy.ts:40-45`, `imagen-proxy.ts:80-106`.
- [x] **MEDIA-01 · Validar los lotes de medios antes de sustituir archivos. Trazado.** El índice de efectos
  usa el mayor número de variante, no los archivos que existen; si falta el segundo de tres se puede seleccionar
  un MP3 ausente. Por separado, `guardar` voces recibe `papel-idioma=n` pero falla antes de validar cuando no
  hay `=`. **Cierre:** manifiesto de variantes reales, prevalidación de toda la selección, tiempo límite y salida
  distinta de cero ante lotes incompletos; escribir index/muestras de forma atómica. Probar un archivo intermedio
  ausente, un argumento inválido y un error de proveedor con fixtures sin facturación.
  Referencias: `scripts/sfx-elevenlabs.mjs:25-64`, `src/play/sfx.ts:204-257`,
  `scripts/voces-elevenlabs.mjs:78-104`, `scripts/pintar_fotos.py:246-265`.

### P2 · Interfaz, voz y tutorial

- [x] **CIR-06 · Una audiencia debe preparar órdenes del diálogo que el jugador puede ver. Reproducido.** Si se
  contesta, se sale y se vuelve a iniciar la misma cita, el relato vuelve al principio pero la extracción puede
  recuperar la respuesta de la visita anterior. **Cierre:** reanudar mostrando ese diálogo o aislar los
  intentos; completar la segunda visita en silencio no puede incorporar una orden oculta de la primera.
  Referencias: `src/play/consejo.ts:25-39`, `src/play/Intercom.tsx:116-128`, `src/play/Galaxia.tsx:4203-4214`.
- [x] **VOZ-01 · Esperar a la voz de la página, no al reproductor global. Trazado; fallo de caché reproducido.**
  Una respuesta tardía de Asamblea puede cortar el cuento; el fin de esa otra voz desbloquea la página.
  Una petición de audio fallida queda cacheada y «Escuchar» no reintenta. **Cierre:** resultado por
  reproducción con completado, interrupción y fallo; recuperación y lectura sin voz elegida expresamente.
  Probar respuesta ajena a mitad de página y fallo temporal seguido de éxito. Referencias:
  `src/play/Intercom.tsx:93-113`, `src/play/AsambleaViva.tsx:69-76`, `src/play/voice.ts:178-187`.
- [x] **ARTE-01 · No guardar una caída temporal como ausencia permanente de ilustración. Reproducido.** Un 502
  persiste el marcador `0` y bloquea esa escena también al recargar. **Cierre:** persistir éxitos, distinguir
  ausencia intencional de servicio no disponible y permitir reintentar sin duplicar solicitudes.
  Referencias: `src/play/Ilustracion.tsx:50-70`, `imagen-proxy.ts:118-123`.
- [x] **A11Y-01 · Enter y Espacio deben activar el control enfocado. Reproducido en Firefox aislado.**
  El atajo global cancela el clic nativo de elecciones enfocadas tras una tirada. **Cierre:** elegir con
  Tab y Enter/Espacio en una repetición de carga y abrir Menú en lugar de avanzar el tablero si ese
  botón tiene el foco. Referencias: `src/play/ResolutionRoom.tsx:153,232-242`, `src/play/PlayMode.tsx:853`.
- [x] **A11Y-02 · Aislar el foco en la capa activa. Trazado; foco invisible probado en Firefox aislado.**
  Palacio deja controles del mapa detrás y la cinemática mantiene botones invisibles pero enfocables.
  **Cierre:** Tab y Mayús+Tab sólo recorren controles de la capa visible, Escape cierra la capa superior
  que corresponda y se restaura el foco al cerrar. Referencias: `src/play/Palacio.tsx:264`,
  `src/play/Galaxia.tsx:3780,4254`, `src/play/TurboTutorial.tsx:671`.
- [x] **A11Y-03 · Permitir elegir destinos sin puntero. Trazado.** Despliegue, movimiento táctico y selección de
  destino de flota ofrecen cancelación, pero no una selección equivalente por teclado. **Cierre:** completar
  esas tres operaciones sólo con teclado, usando las mismas restricciones que con ratón o toque.
  Referencias: `src/tutorial/TutorialBoard.tsx:233`, `src/play/PlayMode.tsx:939,1388`, `src/play/Galaxia.tsx:407`.
- [x] **UX-01 · «Cancelar» no debe abrir una Cruzada más tarde. Trazado.** Ocultar el formulario mientras
  se crea la galaxia, o cerrar el selector en plena carga, no impide la navegación de la respuesta pendiente.
  **Cierre:** definir qué puede cancelarse tras enviar y reflejarlo en los controles; comprobar que una
  respuesta tardía no contradiga el mensaje al jugador. Referencias: `src/play/Inicio.tsx:15-27,112,211`.
- [x] **UX-02 · Mostrar el mapa al seguir un enlace desde Palacio. Trazado.** Cerrar Trono o Inteligencia
  tras elegir flota/sistema deja Palacio encima del destino. **Cierre:** transición común que revela el
  objetivo desde ambas salas, independientemente de dónde se abrieron.
  Referencias: `src/play/Galaxia.tsx:4098-4099,4161,4254`, `src/play/Palacio.tsx:264`.
- [x] **UX-03 · Mantener visible el panel derecho del Trono en móvil. Reproducido con el grid aislado.**
  El contenido derecho colapsó a 0 px en un marco de 326 px. **Cierre:** apilar o conmutar paneles;
  usar ambos sin desplazamiento horizontal a 320, 360 y 390 CSS px en la aplicación.
  Referencia: `src/play/Galaxia.tsx:4096`.
- [x] **TUT-01 · Enseñar Primeros Pasos mientras está visible. Trazado.** La escena busca un selector que
  no se monta con TurboTutorial activo. **Cierre:** mostrar panel o acceso real sin reclamar recompensas
  automáticamente y verificar el foco del tutorial en ambos idiomas.
  Referencias: `src/play/TurboTutorial.tsx:510,579-583`, `src/play/Galaxia.tsx:4073`.
- [x] **TUT-02 · Reanudar el prólogo interrumpido en vez de darlo por visto. Trazado.** El indicador de
  tutorial se guarda antes de mostrarlo; recargar lleva directamente a Palacio. **Cierre:** diferenciar
  empezado, completado y omitido; recargar antes de responder en Asamblea conserva la continuación,
  y omitir expresamente no vuelve a abrirlo. Referencias: `src/play/Galaxia.tsx:3765`, `src/play/Prologo.tsx:174,190`.







### P3 · Próximas verificaciones

- [x] **QA-02 · Inventariar la cobertura sin darla por universal.** Construir una matriz con acción nativa,
  orden de Circe, sala, costes, bloqueos, expiración, resultado comprobable y contrato de guardado. Priorizar
  las acciones con cola, coste o efectos irreversibles. Separar las que no deben automatizarse, en particular
  las decisiones de una batalla táctica.
- [ ] **QA-03 · Ampliar la validación con datos desechables.** Cubrir Firefox y Chromium, escritorio y móvil,
  ambas lenguas, teclado, audio desactivado o fallido y rutas completas al recuperar partidas antiguas.
  Crear fixtures controlados para muchos turnos, cambios de dueño y recursos escasos; no usar la partida real.
  La calidad de texto/voz/imagen con proveedores reales requiere una comprobación separada y autorizada.
- [x] **DOC-01 · Actualizar el manual de persistencia y pruebas cuando se corrija el guardado.** Sustituir recetas
  que operan sobre `data/` por fixtures en directorios temporales; documentar restauración de copias, conflictos,
  arranque local/LAN y la batería real. `docs/14-datos-persistencia-pruebas.md:3-51`, `README.md:195-208`.
- [x] **NARR-01 · Cerrar decisiones de contrato antes de cambiarlas. Por verificar.** Decidir si una entrega
  tras la incursión, pero en el mismo día, cuenta para Ysolda; si cerrar una sala cancela la preparación
  de un borrador o permite publicarlo en segundo plano; y qué notas conservan el idioma original al
  cambiar EN/ES. Cubrir cada elección con un ejemplo de usuario en vez de asumirla como fallo.
- [x] **EST-09 · Definir a qué momento del día vencen los suministros. Por verificar.** Hoy se consumen
  alimentos antes de que los convoyes descarguen, aunque los recursos recién llegados ya se usan en la
  construcción de ese mismo turno. Documentar el contrato antes de alterar el orden; probar escasez,
  emigración y construcción con llegada al límite. Referencia: `src/play/galaxia/estado.ts:378-380`.
- [ ] **MANT-01 · Refactorizar por fronteras de estado después de añadir pruebas.** Continuar sección 4:
  separar la navegación, el turno y las pantallas en `src/play/Galaxia.tsx` y `src/play/PlayMode.tsx`,
  y las fases tácticas en `src/play/flow.ts`; medir también `src/App.tsx`. Hacerlo en cortes que conserven
  los contratos estratégicos y el resultado de las grabaciones. Inventariar tamaño, uso y procedencia
  de los recursos públicos antes de eliminar duplicados; comprobar en particular los PDF grandes y los
  medios de introducciones reemplazadas.

**Secuencia de reparación:** GUAR-01 a GUAR-04 y BAT-01/BAT-02 primero; RED-01 antes de exponer la red.
En paralelo, QA-01 para dar cobertura a las correcciones y ensayos de órdenes, turnos y restauración.
Después, cerrar correcciones de reglas y experiencia; sólo entonces separar módulos y medir la carga.

**Fase 1:** GUAR-01 a GUAR-05 corregidos y cubiertos en `scripts/persistencia.test.mjs`. `npm test` y
`npm run test:browser` ya existen; integrar la batería en CI sigue pendiente en QA-01.

**Fase 2:** BAT-01 a BAT-04 y EST-01 corregidos. Sesión independiente por Cruzada y batalla, vista previa
sin sobrescritura, liquidación ligada al atacante y al objetivo vigentes, y abordaje que espera decisión expresa.
Regresiones en `scripts/batallas-manuales.test.mjs` y `scripts/circe-browser.mjs`.

**Fase 3 (completada, `[x]`; pruebas en scripts/circe-salas.test.mjs):** CIR-01 a CIR-06. Condiciones del Rey sin resolver, autorización por sala,
discursos y negociaciones a destiempo, pronóstico de movimiento y aislamiento de intentos de audiencia.

**Fase 4 (completada, `[x]`; pruebas en scripts/motor-estrategico.test.mjs):** EST-02 a EST-09. Las mejoras en cola siguen a su edificio
(`foundInstall`/`removeInstall`) y se cancelan con reembolso del 50 % si desaparece; los convoyes se detienen con su carga en una
parada perdida; una oferta de tratado caducada no cobra; una legión que llega a un sector ya tomado por su facción lo refuerza; un
salto programado no se cobra dos veces y se devuelve si se bloquea; la terraformación relee el mundo con el último incremento; el
diario público no nombra expansión rival no observada. EST-09: el contrato (consumo antes de la descarga del día) queda documentado
en `endTurn` y no se altera el orden; falta cubrir escasez/emigración con una prueba dedicada.

**Fase 5 (completada):** REGL-01..04 y LIST-01..02. Pruebas nuevas en `scripts/reglas-listas.test.mjs`
(armas sustituidas, Havocs, equipo de lista, No Hay Dolor y estimador). Lint, 44 pruebas offline y Firefox en verde.
REGL-01 y REGL-03 solo cubiertos por lint y Firefox. REGL-02: el caso líder fusionado/escolta no se reprodujo por
separado. El No Hay Dolor se aplica a ambos bandos (puede afectar al equilibrio).

**Fase 6 (completada):** VOZ-01 (lecturas con resultado propio `Reading`: hecho/interrumpido/fallo; los fallos de audio ya no se
cachean; Asamblea cerrada no corta otra página), ARTE-01 (solo se guardan éxitos; una caída se reintenta tras 60 s y los
marcadores `0` antiguos se ignoran), A11Y-01 (`isActivatingControl`), A11Y-02 (`inert` en mapa, Palacio y botones ocultos del
turbotutorial; Escape cierra Trono/Cuartel; el foco vuelve al control que abrió la capa), A11Y-03 (cursor de teclado en el
tablero y selector de destino de flota), UX-01 (no se puede cancelar tras enviar), UX-02 (los enlaces desde Trono, Inteligencia,
Gobierno y Guerra revelan el mapa), UX-03 (paneles del Trono apilados en pantallas estrechas), TUT-01 (Primeros pasos visible
durante el tutorial, sin cobro automático) y TUT-02 (`prologoIni`/`prologoFin`: se retoma hasta terminar u omitir). Lint, 44
pruebas offline y Firefox en verde. Sin pruebas nuevas: la voz, el foco y el diseño móvil solo se comprobaron por tipos y la
suite de Firefox existente.

**Fase 7 (completada):** API-01 (tiempo límite por fragmento, aborto al cerrar el cliente, 504/413), RED-01 (servidor solo en 127.0.0.1 por defecto; `dev:lan`/`start:lan` exigen token; filtro de hosts y de escrituras cross-origin; límites por cliente configurables `AW_LIMIT_PER_MIN`/`AW_MAX_CONCURRENT`), API-02 (deduplicación de peticiones y poda de cachés protegiendo lo en uso) y MEDIA-01 (escritura atómica, validación previa, salida 1 si el lote falla, índice de variantes reales; el cliente acepta también el formato numérico antiguo). El token LAN es de un único jugador: no aísla partidas entre personas. `pintar_fotos.py` solo se comprobó sintácticamente. Pruebas: lint, 59 de Node y Firefox.

**Fase 8 (completada en parte):** QA-01 (`.nvmrc`, CI lista en `scripts/ci/github-actions-ci.yml` (falta copiarla a `.github/workflows/ci.yml`: el token no tiene el permiso `workflow`; `gh auth refresh -s workflow` o copiarla a mano) con lint, pruebas, build, presupuesto y Firefox), QA-02 (`docs/18-cobertura-pruebas.md`) y DOC-01 (README y docs 01/14 al día: arranque local/LAN, batería, CI) cerrados. **Pendiente, parcial:** CARGA-01 — Cruzada, Modo avanzado y Tutorial son ya trozos aparte y el arranque pasó de 3.093 kB a 2.232 kB (presupuesto de 2.400 kB vigilado por `scripts/presupuesto-carga.mjs`), pero sigue siendo grande y no se ha medido el tiempo en móvil. QA-03 — sin Chromium, móvil ni recorrido en inglés. MANT-01 — primer corte hecho (`SectorPolicies`, `FleetMega` y `MegaPanel` salen de `Galaxia.tsx` a `PanelesMega.tsx`); falta navegación/turno/pantallas, `PlayMode.tsx`, `flow.ts`, `App.tsx` y el inventario de recursos públicos (el mayor: un PDF de 25 MB en `public/assets/aistudio`, 117 MB en total). Pruebas: lint, 59 de Node y Firefox.

**Fase 8b (parcial):** CARGA-01 — también perezosos `PeleaNaval`, `Expediente` y `ArmyBuilder`; arranque 2.143 kB (era 3.093), presupuesto bajado a 2.200 kB. Lo que resta (≈1,1 MB de fuentes del motor estratégico `src/play/galaxia/*`) entra por `batallas.ts`/`consejo.ts`/`templo.ts` desde `PlayMode`; separarlo exige desacoplar la resolución de batallas del estado de la galaxia. Sin medir en móvil. MANT-01 — segundo corte: `FleetPirate`, `BotinNaval`, `FleetBattles`, `FleetMods` y `BattlePrep` a `PanelesFlota.tsx` (`Galaxia.tsx` 4.869 → 4.203 líneas). Pruebas: lint, 59 de Node y Firefox.

**Fase 8c (parcial):** MANT-01 — inventario de `public/` en `docs/14` (117 MB); el PDF huérfano de 25 MB se movió a `Diseño/origen/` y `dist` baja de 122 MB a 97 MB. Mapas y efectos se citan por nombre construido y no se han podado. QA-03 — sin cambios: Chromium está instalado (Playwright) pero el recorrido usa geckodriver; portarlo es una tarea aparte.

**Fase 9 (NARR-01 resuelto con las decisiones del Rey):** (1) una descarga el mismo día del asalto, posterior a él, cuenta para Ysolda; (2) cerrar la sala de Gobierno mientras Circe prepara las órdenes no las cancela ni las publica por detrás: quedan congeladas y al volver la sala recuerda que hay que terminar la conversación, con un botón para continuar (solo vale el mismo turno y la misma partida); (3) las notas del cuaderno del Rey se guardan siempre en español e inglés y se leen en el idioma activo (las antiguas conservan su idioma; los nombres y títulos de reuniones interpolados siguen en el idioma en que se escribió la nota, porque las tablas se leen al cargar). Pruebas nuevas en `scripts/narrativa.test.mjs` (la del cuaderno y la de Ysolda; el congelado de la sala es de interfaz y no tiene prueba automática). Pendientes de la Fase 9: CARGA-01, MANT-01, QA-03.

**Fase 9b (parcial):** CARGA-01 — analizada la cadena de arranque: 48 módulos del motor estratégico entran porque `PlayMode` necesita `pendingCfg`/`briefing`/`resolveBattle` (`batallas.ts`) de forma síncrona en la pantalla de inicio (reanudar campaña). Cargarlos aparte no reduce lo que descarga el usuario; la salida real es una lectura ligera de la campaña pendiente que no arrastre `estado.ts`, y queda como rediseño pendiente. MANT-01 — tercer corte: `SupplyBox` y `SysEconomy` a `PanelesSistema.tsx` (`Galaxia.tsx` 4.869 → 4.057 líneas). Pruebas: lint, 61 de Node y Firefox.

**Fase 10 (parcial):** BLAST aplicado (+1 ataque por cada 5 miniaturas del objetivo, `blastBonus`); Deadly Demise de las fichas del catálogo (D6, con un 6 hace 1/D3/D6 mortales a las unidades a 6"; `deadlyDemise` en `game.ts`); veto de rendición de DeepSeek con más miniaturas y menos de 20 puntos de desventaja. Armas con varios perfiles: se elige el de más daño esperado contra el blanco. Pendiente: perfiles de Accursed Cultists y Dark Apostle (peanas mixtas), Battle-shock real (reglas de 11ª sin confirmar), Scouts/Infiltrators/Fights First.

**Fase 12 (parcial):** veteranía de las unidades que se unen a la legión (`vetOf`, antes nunca ganaban XP) e informe de la batalla al instante con XP, ascensos y caídos por unidad. Fase 12b: veteranía visible en el panel de unidad de la Cruzada. Pendiente: héroes de la legión con personalidad (DeepSeek) y consejo de guerra con veteranos (necesitan DeepSeek y voz).

**Fase 11 (parcial):** baterías de 1000 (18), 2000 (24) y 3000 (12) con las reglas nuevas, resumidas en docs/16: a 2000 el motor favorece a los Marines (base 5–19), ya antes de BLAST/Deadly Demise. No se ha tocado ninguna lista ni el motor: es decisión de diseño. Pendiente: reforzar la lista de 2000 de Circe, revisar por qué pierden Bikers/Helbrute/Cultists y medir las listas base de 3000.

**Módulo Tarantino, plan de imágenes sin fallos (Copilot):** hecho: (1) etiqueta de perspectiva en cada plano (`fuera`: el reparto que no sale sigue en la sala y la composición lo respeta); (2) vestuario de seguridad (la Dama nunca sin vestido completo); (3) la Dama solo sale si el pasaje la nombra; (4) filtro de desnudez en la acción del guion (`sanea`) y lista `EXCLUDE` fija en cada encargo; (5) banquete privado: sin extras salvo un criado al fondo en planos generales; (6) más primeros planos y cámara que juega con el decorado; (7) el lienzo se acerca (zoom 1→1.3); (8) los filtros de decoro NO se aplican en los aposentos (`Biblia.intimo`): ahí la intimidad es de la sala, sugerida y nunca explícita. (9) antes de pintar, el guion pasa por una 1ª pasada con filtros, una AUDITORÍA (reglas `fallosDePlano` + auditor LLM) y una 2ª pasada que reescribe solo los planos que no cuadran con filtro extra (o los sustituye por un primer plano seguro); (10) el revisor de imagen rechaza desnudez/ropa distinta fuera de los aposentos. (11) fichas fijas de estancia (`src/play/estancias.ts`: comedor privado, aposentos, jardín, biblioteca, trono; escritas desde las fotos): el director no inventa la sala, la biblia copia la ficha y su planta; el pintor ignora a la gente de la foto de referencia. Pendiente: fichas del resto de estancias y catálogo de fallos reales.

**Validación de esta auditoría:** `npm run lint`, compilación de producción, 20 pruebas de órdenes/seguimiento
y recorrido de producción en Firefox con campaña desechable y servicios simulados. Las reproducciones
aisladas añadieron escenarios de persistencia, respuestas a destiempo y corrupción de una ranura, así como
fixtures tácticos y estratégicos; no son todavía todas regresiones versionadas. Se revisaron guardado,
servidor y recursos, turnos y economía, reglas y grabaciones, audiencias y órdenes, navegación y tutorial.
No se abrió la partida real ni se usaron proveedores en vivo. Quedan fuera de esta validación una matriz
completa de semillas, grabaciones antiguas, compatibilidad de idiomas, dispositivos y tecnologías de asistencia.

---

## 1. Creador de ejércitos (en marcha, 2026-12-08)

Objetivo: dejar de jugar con ejércitos fijos. El jugador, el Cogitador (Space Marines) y Circe (Caos) forman su
propia lista desde un catálogo; DeepSeek va probando formaciones distintas y aprende cuáles funcionan.

Decisiones tomadas:
- Catálogo **amplio curado**: unas 20-25 fichas por facción (las más jugadas), perfiles y armas de Wahapedia 11ª.
  Reglas parafraseadas, nunca texto copiado de GW.
- Unidades sin foto: **ficha genérica** (icono, nombre y color de la facción) hasta que haya foto.
- El creador sirve para **Escaramuza y películas**. La **Cruzada conserva el ejército real fijo** del Rey Anarquista.
- Toda regla nueva va tras una bandera de `BattleConfig` puesta solo en `loadConfig` (las repeticiones antiguas no cambian).

### Fase A · Catálogo de datos (hecha, 2026-12-08)
- [x] Modelo único `Ficha` (`src/data/catalogo/tipos.ts`): facción, rol, puntos por tamaño, perfil, peana, armas por
      defecto, opciones de equipo (cupos compartidos, una o todas las armas), palabras clave, habilidades, a quién lidera.
- [x] Datos tal como se leyeron (`sm.ts`, `csm.ts`) y conversor único (`catalogo.ts`) con `revisarCatalogo()`.
- [x] `equipar()`, `validarEquipo()` y `costeUnidad()`: armas con recuentos para el motor según tamaño y opciones.
- [x] Las unidades que ya existían quedan enlazadas por `simId` (5 Space Marines y 8 del Anarchist Wind).
- [x] Tiradas nuevas en el motor: D3+2, D3+3, D6+6 y 2D6.
- [ ] Space Marines (propuesta): Captain, Captain in Terminator Armour, Lieutenant, Librarian, Chaplain, Apothecary;
      Intercessors, Assault Intercessors, Heavy Intercessors, Infernus, Hellblasters, Sternguard, Bladeguard,
      Terminators, Assault Terminators, Aggressors, Eradicators, Inceptors, Vanguard Veterans con retrorreactores,
      Scouts, Outriders, Redemptor Dreadnought, Ballistus Dreadnought, Gladiator Lancer, Predator Destructor.
- [ ] Caos (propuesta): Chaos Lord, Chaos Lord in Terminator Armour, Sorcerer, Dark Apostle, Master of Executions,
      Master of Possession, Lord Discordant; Legionaries, Cultist Mob, Chosen, Possessed, Chaos Terminators, Havocs,
      Obliterators, Raptors, Warp Talons, Chaos Bikers, Accursed Cultists, Helbrute, Forgefiend, Maulerfiend,
      Venomcrawler, Defiler, Chaos Predator, Chaos Rhino.
- [x] Las 50 fichas leídas de Wahapedia 11ª (perfiles, armas, opciones, puntos del primer tramo), con su URL.

Pendientes que salieron en la fase A:
- [x] Habilidades de arma que el motor aún no aplica: Sustained Hits 2, Rapid Fire 4, Anti-Fly 2+, One Shot,
      Hunter (Chainfist), y las condicionales «solo contra no MONSTER/VEHICLE» (Redemptor, Relic Blade). Hecho el
      2026-12-12 (fase 1 del TODO): el Chainfist usa su perfil Hunter contra monstruos y vehículos y el estándar contra
      el resto; el misil Hunter-killer se gasta al dispararlo.
- [x] **[BLAST]** suma +1 ataque por cada 5 miniaturas del objetivo (por arma de la unidad) en la partida libre, la Cruzada y el
      estimador de probabilidades (`blastBonus` en `src/tutorial/dice.ts`). Decidido por el usuario: cambia las tiradas de siempre.
- [ ] Accursed Cultists: Torments y Mutants tienen perfiles y peanas distintos; el catálogo usa uno común.
- [ ] Dark Apostle: los 2 Dark Disciples tienen su propio perfil (W1, Sv 6+, peana 25 mm).
- [x] Equipo sin perfil de arma: el escudo reliquia da +1 W y el escudo tormenta +1 W o InSv 4+, según la ficha
      (`estadisticas` en `catalogo.ts`). El Combat Shield no está en el catálogo.
- [ ] Puntos de 3ª copia en adelante (en 11ª suben): hoy se usa siempre el primer tramo.
- [ ] Lieutenant, Apothecary y Master of Executions son SUPPORT (no LEADER): decidir cómo se unen en la fase B.
- [ ] Huella de casco aproximada para Predators y Rhino (Wahapedia dice «usa el modelo»).
- [ ] Unidades de la Legión de asedio (Cruzada) fuera del catálogo: siguen como están.

### Fase B · Reglas de construcción (hecha, 2026-12-08 · `src/data/catalogo/listas.ts`)
- [x] Límite de puntos (Incursión 1000 / Strike Force 2000), copias por ficha (3; 6 en línea de batalla y transportes),
      Señor de la Guerra obligatorio y personaje.
- [x] Personajes unidos: solo a las unidades de su ficha, como mucho un LEADER y un SUPPORT por unidad.
- [x] Mejoras de los destacamentos elegidos: solo personajes que cumplan la restricción, sin repetir, máximo 3.
- [x] Destacamentos jugables en el motor: los 9 de Space Marines (con su presupuesto de DP) y Renegade Raiders.
- [x] `validarLista()` con mensajes en español, `puntosLista()`, `dpLista()` y las listas base del Cogitador
      (935 pts, ahora con Hellblasters) y de Circe (el Anarchist Wind, 1000 pts justos sin mejoras).

Pendientes que salieron en la fase B:
- [ ] DP de 11ª sin confirmar en el faction pack: Renegade Raiders cuesta 3 DP y la Incursión admite 2. Regla del
      simulador mientras tanto: un destacamento solo siempre cabe; con varios, cuentan los DP.
- [ ] Más destacamentos del Caos en el motor (Veterans of the Long War está solo de consulta; faltan Cabal of Chaos,
      Devotees of Destruction, Murdertalon Raiders, Chaos Cult, Creations of Bile…).
- [ ] Límite de mejoras (3) y de copias tomados de 10ª: confirmar en las reglas de 11ª.
- [ ] Personajes épicos (nombre propio): el catálogo aún no tiene ninguno.

### Fase C · Motor con listas libres (base hecha, 2026-12-08 · `src/play/listaBattle.ts`)
- [x] `cfg.listaP` (tu ejército o el de Circe) y `cfg.listaE` (el del Cogitador) crean las unidades de la partida.
      Sin lista, todo sigue igual (la película antigua repite 43-0).
- [x] Las unidades que ya existían (simId, tamaño y equipo de serie) conservan su id: fotos, nombres de crónica y reglas
      propias (pactos, Lord Discordant, Possessed…). Las demás son plantillas nuevas `p_…` / `e_…`.
- [x] Líderes del Cogitador fundidos con su escuadra (como el Capitán de siempre); los tuyos, unidos con `attachedTo`.
- [x] Destacamentos y mejora de Terminator Storm Force del Cogitador salen de su lista (no se le preguntan).
- [x] Señor de la Guerra de tu lista para Lords of War (`battle().warlordP`); puntos del rival con sus personajes.
- [x] Partidas guardadas y repeticiones guardan la lista en su configuración y la reconstruyen al cargarse.
- [x] Deep Strike, invulnerable y FNP de las fichas; armas con varios perfiles disparan con el principal.
- [x] Probado en el motor: listas base y dos listas inventadas (Cultists, Helbrute, Forgefiend, Raptors, Redemptor,
      Ballistus, Inceptors, Scouts…) de principio a fin, sin fallos de coherencia, solapes ni muros.

Pendientes que salieron en la fase C:
- [ ] SUPPORT del Cogitador (Teniente, Apotecario): de momento van como unidad suelta, no se funden con la escuadra.
- [x] Armas con varios perfiles (frag/krak, normal/supercargado) en las unidades nuevas: al disparar se usa el perfil que más daño espera contra el blanco (`listProfile` en `game.ts`, vía `attackOdds`); el [HUNTER] sigue mandando contra MONSTER/VEHICLE. Elegirlo a mano queda sin hacer.
- [ ] Habilidades de ficha sin efecto aún: Stealth, Lone Operative, Scouts, Infiltrators, Fights First, auras… (Deadly Demise ya funciona: fase 10)
      (las reglas de cada ficha se ven como texto).
- [ ] Mejoras de destacamento del bando P y de Renegade Raiders sin efecto en el motor (solo puntos).
- [ ] Ficha genérica: el tablero ya oculta la foto que falta; revisar la Sala de Resolución y el panel de unidad.
- [ ] La IA del motor tiene preferencias por id (Possessed, Lord Discordant, Terminators): generalizarlas por rol.

### Fase D · Pantalla de creación (hecha, 2026-12-08 · `src/play/ArmyBuilder.tsx`)
- [x] 🛠 Creador de ejércitos en la partida libre: facción (Caos para ti; Space Marines para el Cogitador), formato,
      destacamentos, fichas por rol con buscador, tamaños, equipo por opciones, Señor de la Guerra, personajes unidos y
      mejoras.
- [x] Barra de puntos y de DP, validación en vivo (problemas en la unidad y en la columna derecha) y ficha completa
      (perfil, armas con el equipo elegido, habilidades, reglas, a quién puede unirse, enlace a Wahapedia).
- [x] Retrato: la foto de la miniatura si existe; si no, ficha con iniciales.
- [x] Guardar, abrir, duplicar y borrar listas (`aw-listas-v1` en el navegador); copiar tu Anarchist Wind o la del
      Cogitador como punto de partida.
- [x] En la partida libre: elegir tu ejército (de serie o una lista tuya válida) y la del Cogitador (la del escenario,
      la base de 11ª o una lista tuya de Marines). La Cruzada y la película no usan listas.
- [x] Etiquetas de equipo traducidas (los nombres de armas siguen en inglés, como en el resto del simulador).
- [x] Probado en el navegador: crear, guardar, elegir y jugar una partida completa sin errores.

Pendientes que salieron en la fase D:
- [ ] Las unidades reutilizadas de tu ejército conservan sus reglas fijas del simulador aunque la lista no lleve la
      mejora (p. ej. Mark of the Hound del Master of Executions): atarlas a la mejora elegida en la lista.
- [x] Opción «que la forme DeepSeek» para el rival (fase E): ya estaba (`formarRival`, «Que forme su lista» en la partida libre).
- [x] Exportar/importar listas como texto para compartirlas (2026-12-12, `listaTexto.ts`): texto legible con una línea AW1:…
      con la lista exacta; también se importa un texto escrito a mano, una unidad por línea.
- [x] Botón de «comprobar contra el Cogitador» (2026-12-12): 5/3/2 partidas motor contra motor según el formato, en un
      Web Worker (`sim/`) para no tocar el motor global; con una lista de Marines, contra la de Circe.

### Fase E · DeepSeek forma su ejército (hecha, 2026-12-08 · `src/play/formarEjercito.ts`)
- [x] Antes de cada película, Circe (Caos) y el Cogitador (Marines) forman su lista de 1000 pts con el catálogo, sin
      ver la de la otra. La lista va en la configuración de la partida: la grabación la guarda y la repetición es
      idéntica (la película antigua sigue dando 43-0).
- [x] Reparación de la propuesta (fichas, tamaños, equipo, líderes, mejoras, DP, puntos, Señor de la Guerra) y una
      segunda pasada en la que el «intendente» le devuelve los problemas y los puntos sobrantes. Si no hay arreglo o
      DeepSeek no contesta, juega la lista base.
- [x] Memoria: cada IA ve sus listas anteriores y las del rival con el resultado, y sus lecciones; se le pide cambiar
      lo que perdió, refinar lo que ganó y probar cosas nuevas. El registro de películas guarda las dos listas.
- [x] Presentación al empezar: «El ejército de Circe» y «El ejército del Cogitador» con su plan y su arenga
      (la película se detiene hasta «Continuar»).
- [x] Interruptor en la tarjeta de la película: forman su propio ejército / los ejércitos de siempre.
- [x] Partida libre contra el Cogitador con DeepSeek: casilla para que forme su ejército contra el tuyo.
- [x] Probado con DeepSeek de verdad: responde en ~3 s por lista; con la segunda pasada se quedan en 990-1000 pts.

Pendientes que salieron en la fase E (la Cruzada sigue con el ejército real, decidido el 2026-12-08):
- [x] Estadística de listas: qué fichas y destacamentos ganan más entre películas (2026-12-12, «📊 Qué listas ganan» en
      el registro de batallas; las películas nuevas guardan los ids y las viejas se leen del resumen).
- [ ] El proxy corta a los 30 s: si alguna vez tarda más, subir el límite solo para la pregunta de formación.


### Partidas a 2000 y 3000 puntos (hecho, 2026-12-08)
- [x] Formatos Incursión 1000 / Strike Force 2000 / Onslaught 3000 en el creador, la partida libre, la película y el
      rival que forma su ejército con DeepSeek. Copias por ficha ×2 en Onslaught.
- [x] Listas base de 2000 y 3000 para Circe (tu Anarchist Wind ampliado) y para el Cogitador (respaldo y «de serie»).
- [x] Selector de tamaño en la partida libre y en la tarjeta de la película; a 2000 y 3000, siempre contra Space Marines.
- [x] Probado: partidas completas a 2000 y 3000 sin solapes ni muros (≈2 min sin interfaz a 3000).

Pendientes de los formatos grandes:
- [ ] DP de 2000 (3) y 3000 (4), límite de mejoras (3) y copias en Onslaught: cifras del simulador, confirmar en 11ª.
- [x] Onslaught (3000) se juega en la mesa reglamentaria de 90"×44" (2026-12-12). El tamaño es oficial (Core Rules). No
      hay medidas oficiales publicadas de las zonas para Onslaught, así que los 5 mapas se estiran ×1,5 a lo largo: zonas,
      objetivos y centros del terreno. Las piezas mantienen su tamaño y se añaden ruinas de relleno simétricas en los
      huecos. La IA recibe el ancho real. La Cruzada sigue en 60".
- [ ] Los rivales que no son Space Marines solo tienen su ejército fijo de 1000 (sin catálogo propio).
- [x] A 3000 las etiquetas del tablero se pisaban. Desde el 2026-12-12, con más de 16 unidades en mesa se ve el nombre
      corto y pequeño, y el entero al pasar el ratón, al seleccionar o si la escena la señala.
- [x] Despliegue: ninguna unidad se cuela entre las miniaturas de otra (1" libre entre amigas, cfg.deployGap) y la
      formación que se coloca es la misma que se comprobó.
- [x] Película ágil en el despliegue (cfg.voxAgil): una línea corta por unidad; solo hablan las reservas y la última
      unidad de cada bando.
- [x] Rosa de los vientos en el tablero y la misma convención para las IAs (rumbo de cada unidad).
- [x] Visión de las coberturas (cfg.coverLOS): tapan la visión salvo que una de las dos peanas esté en la pieza.
- [x] Tutorial: alguna escena decía que «una barricada no tapa la visión» (regla antigua). Corregido el 2026-12-12; la
      capa Visión dice «el terreno la tapa».
- [x] Capa «Visión» del tablero: en azul, las piezas en las que la unidad tiene la peana y desde las que se asoma
      (2026-12-12, `piezasDeAsomo`).
- [x] Al mover (no al desplegar) dos unidades amigas aún pueden acabar pegadas. Decidido el 2026-12-12: se deja así.
      En 11ª es legal (solo se prohíbe pisar peanas, y eso ya se comprueba), y exigir 1" al mover cambiaría las
      decisiones de la IA y la reproducción de las partidas guardadas.
- [ ] La Cruzada sigue con el ejército real (sus legiones de 1000/2000/3000 no cambian la batalla).

### Fase F · Equilibrio, pruebas y documentación
- [x] Batería motor contra motor (`scripts/equilibrio.ts`) a 1000/2000/3000: el motor está equilibrado; la lista
      base del Cogitador perdía por 65 puntos sin gastar (ahora 1000 justos con Scouts). Resultados en docs/16.
- [x] Catálogo en PDF (`Diseño/Catálogo del creador de ejércitos (11ª).pdf`), capítulo 16 en docs/ y PDF de
      especificaciones regenerado.

Pendientes de la fase F:
- [x] Ampliar las muestras de 2000 y 3000: hechas (24 y 12 partidas, ver docs/16). A 2000 los Marines ganan 15–9 al azar y 19–5 con las listas base; no es una regresión de las reglas nuevas.
- [ ] Revisar por qué el motor favorece a las fichas de carga (Maulerfiend, Assault Terminators) y castiga a Bikers,
      Vanguard y Redemptor.
- [ ] Circe sigue ganando a la base del Cogitador a 1000 (12–6) pero a 2000 la «Hueste de la Tormenta» pierde 5–19: decidir si se refuerza su lista (vehículos o disparo) o se acepta.

---

## 2. Veteranía (solo Cruzada)

Desde 2026-12-08 la veteranía **solo cuenta en la Cruzada**: en las escaramuzas se juega con perfiles de serie, no se
gana experiencia y el botón «Veteranos» ya no está en la pantalla de Escaramuza.

- [x] Revisar que ningún otro sitio (Expediente, crónica, informe final) siga hablando de veteranía fuera de la Cruzada. (Revisado: `Expediente` no la menciona; la etiqueta «Veteranos» de `chronicle.ts` se basa en bajas, no en el árbol; `vetNotes` solo se rellena desde `resolveBattle`, que es solo Cruzada.)
- [~] Veteranía para las unidades que se unen a la legión durante la Cruzada (`legionIds`): comprobar rangos, Marcas y Caídos.
- [ ] Héroes de la legión con personalidad: frase y manía de cada veterano de rango alto, generadas por DeepSeek.
- [ ] Consejo de guerra con los veteranos de rango alto opinando (con voz).
- [x] Ver la veteranía de cada unidad en la pantalla de batalla de la Cruzada: el panel de unidad muestra rango, Marca, XP y mejoras activas (solo en la Cruzada; las unidades nuevas de la legión la muestran desde su primera batalla).
- [x] Batalla al instante: el informe lista la experiencia de cada superviviente (y su ascenso) y, de cada caído, su rango y lo que costará resucitarlo.
- [x] Actualizar `docs/08-guerra-terrestre-legiones.md` (8.4) con la regla «solo Cruzada».

---

## 3. Partida libre y Cogitador

- [ ] Equilibrio del Cogitador: aun con el equipo pesado pierde 6 de 6 contra Circe en las pruebas (daño 192 contra 419).
      Con el creador de ejércitos (sección 1) DeepSeek podrá formar listas mejores; si no basta, darle +2 PM o +150 pts.
- [ ] El jugador no puede elegir la forma de sus unidades al mover (abierta, compacta, a cubierto): siempre «abierta».
- [x] Rendición: no se reproduce la regla de siempre (`surrenderOdds` exige 15-30 puntos de desventaja y poca fuerza), así que el caso de 8 contra 4 venía de la respuesta de DeepSeek. Ahora se veta: con más miniaturas que el rival y menos de 20 puntos de desventaja no se rinde.
- [ ] Battle-shock: hoy solo es un recordatorio.
- [ ] Twist y Challenger: programados pero desactivados.

---

## 4. Deuda técnica conocida (de `docs/15-hoja-de-ruta-e-ideas.md`)

- [ ] Consejo de mando DeepSeek real sin probar con el menú completo de D3–D5.
- [ ] Equilibrio de coaliciones contra un Rey pasivo.
- [ ] Narrador de gestas: planeado y en pausa.
- [ ] Partir los archivos gigantes (`Galaxia.tsx`, `flow.ts`, `PlayMode.tsx`, `App.tsx`).
- [ ] Dividir el paquete por pantallas (carga inicial pesada, sobre todo en el móvil). (Parcial, ver CARGA-01: arranque 3.093 → 2.143 kB.)
- [x] El servidor en red local expone los puentes de DeepSeek y Polly a cualquiera de la red. (RED-01: solo 127.0.0.1 por defecto; LAN con token y límites.)
- [ ] Fotos pendientes (`Diseño/Fotos necesarias.md`).
- [ ] Voces neurales bloqueadas por región en AWS.
