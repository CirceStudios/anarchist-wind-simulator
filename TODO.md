# TODO · The Anarchist Wind

Lista viva de todo lo que queda por hacer. Proyecto a largo plazo: aquí se cuelga cada pendiente en cuanto aparece,
y se tacha (`[x]`) con el commit que lo cierra. Lo más urgente, arriba.

---

## Reparto del trabajo (2026-12-12)

- **Sección 0 (Auditoría del casco):** la lleva otra sesión (Copilot), con cambios sin subir en la carpeta de trabajo.
- **Claude (sesión del 12-12), fases 1–3. NO las toques:**
  - **Fase 1 · Catálogo y armas: HECHA (9826c47).** Habilidades de arma de 11ª y escudos.
  - **Fase 2 · Creador: HECHA (fc3a208).** Exportar/importar texto, comprobar lista, estadística de listas.
  - **Fase 3 · Tablero: EN MARCHA.**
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
    equilibrio del Cogitador, y [BLAST] (decidir antes: cambia las tiradas de siempre).
  - **Fase 6 · Resto:** lo que queda abierto en la sección 1 (puntos de la 3ª copia, Cultists y Dark Disciples,
    personajes épicos, destacamentos, SUPPORT, perfiles a elegir, habilidades de ficha, IA por rol), la fase F de
    equilibrio y la sección 4.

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
- [ ] **[BLAST] no suma ataques en la partida libre ni en la Cruzada** (+1 A por cada 5 miniaturas del objetivo): solo
      impide disparar a quien está trabado. Aplicarlo cambia las tiradas de los ejércitos de siempre: decidir antes.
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
- [ ] Armas con varios perfiles: elegir perfil al disparar (frag/krak, normal/supercargado) en las unidades nuevas.
- [ ] Habilidades de ficha sin efecto aún: Stealth, Lone Operative, Scouts, Infiltrators, Fights First, auras…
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
- [ ] Onslaught se juega en una mesa de 90"×44": el simulador usa la de 60"×44" para todo (mapas, terreno, geometría).
- [ ] Los rivales que no son Space Marines solo tienen su ejército fijo de 1000 (sin catálogo propio).
- [ ] A 3000 las etiquetas del tablero se pisan: agruparlas o mostrarlas al pasar el ratón.
- [x] Despliegue: ninguna unidad se cuela entre las miniaturas de otra (1" libre entre amigas, cfg.deployGap) y la
      formación que se coloca es la misma que se comprobó.
- [x] Película ágil en el despliegue (cfg.voxAgil): una línea corta por unidad; solo hablan las reservas y la última
      unidad de cada bando.
- [x] Rosa de los vientos en el tablero y la misma convención para las IAs (rumbo de cada unidad).
- [x] Visión de las coberturas (cfg.coverLOS): tapan la visión salvo que una de las dos peanas esté en la pieza.
- [ ] Tutorial: alguna escena dice que «una barricada no tapa la visión» (regla antigua); revisar textos y capas.
- [ ] Capa «Visión» del tablero: dibujar en qué piezas tiene la peana cada unidad (quién puede asomarse).
- [ ] Al mover (no al desplegar) dos unidades amigas aún pueden acabar pegadas; valorar impedir que una entre en el
      contorno de otra también moviendo.
- [ ] La Cruzada sigue con el ejército real (sus legiones de 1000/2000/3000 no cambian la batalla).

### Fase F · Equilibrio, pruebas y documentación
- [x] Batería motor contra motor (`scripts/equilibrio.ts`) a 1000/2000/3000: el motor está equilibrado; la lista
      base del Cogitador perdía por 65 puntos sin gastar (ahora 1000 justos con Scouts). Resultados en docs/16.
- [x] Catálogo en PDF (`Diseño/Catálogo del creador de ejércitos (11ª).pdf`), capítulo 16 en docs/ y PDF de
      especificaciones regenerado.

Pendientes de la fase F:
- [ ] Ampliar las muestras de 2000 y 3000 (pocas partidas: cada una de 3000 tarda unos 2 minutos).
- [ ] Revisar por qué el motor favorece a las fichas de carga (Maulerfiend, Assault Terminators) y castiga a Bikers,
      Vanguard y Redemptor.
- [ ] Circe sigue ganando a la base del Cogitador 13–7 a 1000: valorar otro ajuste si se quiere un rival más duro.

---

## 2. Veteranía (solo Cruzada)

Desde 2026-12-08 la veteranía **solo cuenta en la Cruzada**: en las escaramuzas se juega con perfiles de serie, no se
gana experiencia y el botón «Veteranos» ya no está en la pantalla de Escaramuza.

- [ ] Revisar que ningún otro sitio (Expediente, crónica, informe final) siga hablando de veteranía fuera de la Cruzada.
- [ ] Veteranía para las unidades que se unen a la legión durante la Cruzada (`legionIds`): comprobar rangos, Marcas y Caídos.
- [ ] Héroes de la legión con personalidad: frase y manía de cada veterano de rango alto, generadas por DeepSeek.
- [ ] Consejo de guerra con los veteranos de rango alto opinando (con voz).
- [ ] Ver la veteranía de cada unidad en la pantalla de batalla de la Cruzada (rango, Marca, mejoras activas).
- [ ] Batalla al instante: experiencia y bajas por unidad también en el informe.
- [ ] Actualizar `docs/08-guerra-terrestre-legiones.md` (8.4) con la regla «solo Cruzada».

---

## 3. Partida libre y Cogitador

- [ ] Equilibrio del Cogitador: aun con el equipo pesado pierde 6 de 6 contra Circe en las pruebas (daño 192 contra 419).
      Con el creador de ejércitos (sección 1) DeepSeek podrá formar listas mejores; si no basta, darle +2 PM o +150 pts.
- [ ] El jugador no puede elegir la forma de sus unidades al mover (abierta, compacta, a cubierto): siempre «abierta».
- [ ] Rendición: el respaldo sin DeepSeek llegó a rendir a Circe con 8 miniaturas contra 4 (11 puntos por detrás). Revisar `surrenderOdds`.
- [ ] Battle-shock: hoy solo es un recordatorio.
- [ ] Twist y Challenger: programados pero desactivados.

---

## 4. Deuda técnica conocida (de `docs/15-hoja-de-ruta-e-ideas.md`)

- [ ] Consejo de mando DeepSeek real sin probar con el menú completo de D3–D5.
- [ ] Equilibrio de coaliciones contra un Rey pasivo.
- [ ] Narrador de gestas: planeado y en pausa.
- [ ] Partir los archivos gigantes (`Galaxia.tsx`, `flow.ts`, `PlayMode.tsx`, `App.tsx`).
- [ ] Dividir el paquete por pantallas (carga inicial pesada, sobre todo en el móvil).
- [ ] El servidor en red local expone los puentes de DeepSeek y Polly a cualquiera de la red.
- [ ] Fotos pendientes (`Diseño/Fotos necesarias.md`).
- [ ] Voces neurales bloqueadas por región en AWS.
