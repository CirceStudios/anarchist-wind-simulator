# 10 · Ciencia: Empíreo, árbol tecnológico y espionaje propio

## 10.1 El Empíreo (`galaxia/empireo.ts`, `EmpireoPanel.tsx`)

La disformidad como ciencia y como tentación.
- **Conocimiento (🔮):** lo generan los laboratorios sobre anomalías y las naves científicas que las estudian.
- **Investigación por proyectos:** `emp.goal` y `prog`; el coste crece con cada tecnología. No se puede terminar el
  turno sin estudio elegido.
- **Hallazgos:** la primera vez que una nave científica estudia un fenómeno aparece un hallazgo. Al investigarlo,
  DeepSeek escribe una misión secundaria con un **dilema**; a veces con un **Dios Menor** de por medio, que puede
  seguir al Rey.
- **Revelaciones:** con cada hito de conocimiento, el Empíreo revela una tecnología **única** inventada por DeepSeek
  (cinco por cruzada), con nombre y leyenda propios y un efecto de una lista cerrada.
- Los rivales también avanzan: su nivel endurece patrullas y defensas.

## 10.2 Turbotecnología (`galaxia/tecnologia.ts`)

Plan completo en «Diseño/Turbotecnología - Plan.md» (6 fases). **Fases 1–3 hechas:** árbol nuevo, registro de
desbloqueos y migración; candados, navíos siempre disponibles y proyectos de eficiencia; interfaz nueva.
- **5 ramas × 3 tiers, 40 tecnologías:** ⚙ Industria, ⚓ Flota, ⚔ Guerra, ⚖ Gobierno y 🔮 Empíreo. Cada rama tiene
  3 de Tier I, 3 de Tier II (una es la **⭐ Piedra Angular**) y 2 de Tier III.
- **Candado por tiers** (`tierGate`): el Tier II pide 2 del Tier I de su rama; la Piedra Angular, 2 del Tier II; el Tier
  III, la Piedra Angular. Todas las ramas pueden llegar al Tier III pagando conocimiento.
- **Ritmo para partidas de ~250 turnos:** conocimiento base 35 (I) · 120 (II) · 260 (⭐) · 450 (III), +4 % por cada
  tecnología que ya tengas, y turnos mínimos de desarrollo 3 · 6 · 10 · 12. Los tiers altos piden también recursos.
- **Cada tecnología desbloquea algo** (`unlocks`, claves de `ELEMENTS`): edificios (`inst:`), defensas (`def:`), obras
  (`obra:`), módulos (`mod:`), terraformaciones (`terra:`), megaproyectos (`mega:`), espionaje y elementos nuevos
  (`nuevo:`, que llegan en las fases 4–5). `unlocked(g, clave)` dice si está disponible (lo que no pide tecnología,
  siempre) y `unlockTech(clave)` qué tecnología lo abre.
- **Candados** (`lockReason(g, clave)` → «🔒 Investiga «X» (Rama II) en el Empíreo»): `buildBlock` (edificios nuevos;
  ampliar los que ya tienes sigue libre), `defBlock`, `obraBlock` y `modBlock` (el nivel 1). Los menús los muestran
  con 🔒. Libres desde el turno 1: colonia, silo, prospección, granja, agua, mina, oro, laboratorio, centro, fábrica,
  polvorín, armería, estación, carreteras; búnker y cuartel; módulos Misiles, Escudos, Reactor y Defensa.
- **📈 Proyectos de eficiencia** (`EFF`, 5 niveles, 40 × nivel de conocimiento, sin el recargo por tecnologías): se
  investigan como cualquier tecnología con ids `ef:<proyecto>:<nivel>` (`effDef` crea la ficha). Astilleros en Serie
  (−8 % coste de naves), Mantenimiento Comunal (−8 % `mant_flota`), Leva Eficiente (−8 % reclutamiento, −5 %
  `mant_tropas`), Racionalización (+4 % extracción e industria) y Método Científico (+6 % conocimiento). Salen en una
  columna aparte del árbol.
- Las tecnologías ya no dan porcentajes: los números irán a los Proyectos de eficiencia (fase 2). Las políticas,
  armas, mejoras y reglas se reutilizan del catálogo del Tratado (`TRATADO`, que ya no se investiga).
- **Equivalencias** (`grants` → `GRANTED_BY`): una tecnología nueva incluye a las viejas que sustituye, y `has(id)` de
  `empireo.ts` responde por ellas, así que el código que pregunta por reglas viejas (`enlaces_blindados`,
  `hipervias`…) sigue funcionando. Todo el que mire tecnologías debe usar `has()`.
- **Migración** (`emp.tree` 2 → 3): cada tecnología del Tratado pasa a la nueva que la incluye. La que se queda sin
  heredera, o repite, devuelve 20 de conocimiento; la investigación en curso sigue si su heredera no la tienes ya.
- **Interfaz** (`ArbolTec.tsx`): el Empíreo tiene 4 pestañas (Investigación · Equipo y leyes · Revelaciones y Fragua ·
  Hallazgos y dioses). Investigación es una rejilla de tiers en filas × ramas en columnas; cada tarjeta lleva el icono
  de lo que desbloquea y una línea con todo lo que abre (el detalle, al pulsar el nombre). Debajo, los 📈 proyectos de
  eficiencia con su barra de niveles.
- **Cola de 3** (`emp.queue`, `enqueue`/`unqueue`): al completar una investigación empieza sola la siguiente que se
  pueda; las que aún no se pueden se saltan con aviso. Si no hay nada en curso, «+ cola» la empieza ya.
- **⭐ Recomendada** (`recommendTech`): mira el conocimiento por turno, los piratas, los mundos inhóspitos, las casillas
  y lo que ya llevas en cada rama, y da su porqué. Sale arriba de la rejilla y primera en la ventana de «El Empíreo
  está callado».
- **Candados con enlace** (`Candado.tsx`, `openTech`): el 🔒 de edificios, obras, módulos y defensas abre el Empíreo
  con esa tecnología señalada (evento `aw-tecnologia`, que escucha `Galaxia.tsx`).
- **Forja con DeepSeek:** sigue igual, con las ramas nuevas y tiers 1–3 (las forjas viejas se traducen).
- Las armas tácticas desbloqueadas llegan al tablero a través de `vetFx`.
- `efectos.ts` registra las fuentes de efectos sin importaciones (rompe ciclos).

## 10.3 Espionaje propio (`galaxia/espionaje.ts`, `InteligenciaPanel.tsx`)

- **Centro de Inteligencia** (nivel) y **naves espía furtivas**: no levantan alarma ni combaten.
- **Misiones:** robar tecnología, robar fondos, sublevar el sector, leer los planes del caudillo, seguir el rastro
  pirata.
- Experiencia por misión. Si las pillan, el caudillo se entera y no lo olvida (rencor).
- La contrainteligencia rival (proyecto `contraespionaje`, capítulo 12) da −15 % de éxito y +15 % de captura.
- Desde Inteligencia se abre el **Panel de mando rival** y el **expediente** de cada imperio.

## 10.4 Posibles actualizaciones

- **Árbol visual navegable** con zoom, rutas sugeridas y vista previa del efecto en cifras.
- **Investigación en paralelo** con varios laboratorios (con penalización).
- **Contraespionaje activo del Rey**: dobles agentes que pasan información falsa a los Consejos rivales.
- **Tecnologías prohibidas** con coste de corrupción y riesgo de que un dios se las cobre.

## 10.5 Ideas nuevas

- **Laboratorio del Empíreo jugable**: un minijuego de «sintonizar» la disformidad que da bonus de conocimiento.
- **Biblioteca de revelaciones entre campañas**: las cinco tecnologías únicas de cada cruzada quedan en un códice
  que puede consultarse (y una de ellas heredarse) en la siguiente.
- **Dioses Menores con carácter**: cada uno con su voz Polly, sus caprichos y misiones encadenadas.
- **Ciencia robada con identidad**: una tecnología t'au robada conserva su estética (naves con detalles t'au).
