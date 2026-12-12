# 14 · Datos, persistencia, convenciones y pruebas

## 14.1 Dónde vive cada cosa

| Dato | Ubicación |
|------|-----------|
| Campaña activa (Cruzada, Templo, legión, favor) | `data/cruzada.json` (con revisión de servidor) |
| Ranuras de Cruzada | `data/cruzadas/` |
| Archivo Táctico | `data/archivo.json` |
| Sello de borrón | `data/reset.json` |
| Partida libre en curso, repeticiones, crónica, memoria del Cogitador, películas | `localStorage` (`aw-*`) |
| Listas del creador de ejércitos | `localStorage` (`aw-listas-v1`); la lista que se juega va dentro de la configuración de la partida |
| Claves (DeepSeek, AWS) | `.env.local` (fuera de git, nunca en el navegador) |

**`data/` es la partida real del jugador**: no son datos de prueba. Una pestaña abierta vuelve a subir su documento,
así que borrar el archivo no limpia nada.

### Conflictos y recuperación

- Los guardados y cambios de ranura presentan la revisión exacta y la generación activa (`ETag` / `If-Match`).
  Activar otra Cruzada o borrar la activa invalida las escrituras antiguas. Si hay un conflicto, no se fusiona
  la galaxia: se puede descargar el estado local antes de elegir el guardado del servidor.
- Un fallo de conexión permite abrir una copia local conocida. Una respuesta del servidor que confirma que
  no hay Cruzada activa elimina la copia limpia; los cambios no confirmados quedan separados para recuperación.
- Un `.bak` conserva la última versión válida de la ranura cuando está disponible. Si el activo es ilegible y
  no se puede recuperar, se puede activar otra ranura sana: el original dañado se conserva aparte con el
  prefijo `cruzada-danada-`. Las copias recuperadas pueden no contener el último turno.
- El Archivo fusiona decisiones sin borrar las de una instantánea más reciente. Se puede restaurar una entrada
  oculta desde Expediente. Su borrón no se da por hecho hasta que el servidor lo confirma.
- La escaramuza y una batalla de Cruzada no comparten punto de reanudación. Desde la galaxia, «volver a
  la batalla» restaura semilla y decisiones de esa ranura y esa batalla; abandonarla elimina sólo ese punto.
  La presentación del tutorial no reemplaza el guardado. Un asalto a un puente no se resuelve al avanzar
  de turno: abre el radar y decide si asaltas el puente o continúas el combate naval sin hacerlo.

## 14.2 Borrón total (`reset.ts`)

El servidor guarda un sello; las escrituras sin el sello vigente (pestañas antiguas) devuelven 409 e `index.html`
vacía las claves `aw-*` del navegador si el sello cambió. Para repetirlo: copia de seguridad, borrar `data/` y escribir
un sello nuevo.

## 14.3 Convenciones de código

- TypeScript estricto: `npx tsc --noEmit -p .` siempre limpio.
- Formato: `npx prettier --single-quote --print-width 200` (no hay `.prettierrc`; sin opciones reformatea archivos
  enteros).
- Comentario de cabecera en cada módulo explicando qué es y por qué, en español.
- Nombres de reglas en inglés (como en el juego); textos de interfaz en español.
- Cambios de reglas que afecten al RNG: siempre tras bandera de `BattleConfig` activada en `loadConfig`.
- Azar de la Cruzada: hash propio por subsistema (`>>>` para evitar índices negativos).
- Commits en español, descriptivos; se suben al terminar y comprobar.

## 14.4 Cómo probar sin tocar la partida real

- `npm test` reúne las pruebas offline. `npm run test:browser` compila y ejecuta el recorrido de Circe en Firefox
  con servicios simulados; admite `FIREFOX` y `GECKODRIVER` explícitos. Las pruebas de persistencia generan su
  propio directorio temporal con ranuras ficticias.
- Simulaciones de N turnos con `endTurn` real y la API interceptada (Playwright o scripts con `jiti`).
- Pruebas en navegador con Vite en un puerto aparte (3123) y **toda `/api` interceptada**.
- Si una prueba toca el Archivo, limpiar después.
- Repeticiones: comparar el *digest* de partidas guardadas con el código viejo y el nuevo; las películas se
  verifican repitiéndolas sin interfaz.
- Ojo: `pkill -f vite` mata también el propio shell (código 144).
- Equilibrio del creador de ejércitos: `scripts/equilibrio.ts` (motor contra motor con listas aleatorias, sin red).
  Para que el bando P juegue solo, la batería usa el modo película; sin él, P esperaría a un jugador.

### Batería y CI

- Versión de Node fijada en `.nvmrc`. `scripts/ci/github-actions-ci.yml` (copiar a `.github/workflows/ci.yml`; el token del agente no tiene el permiso `workflow`) ejecuta `lint`, `npm test`, la compilación y el
  presupuesto de carga (`scripts/presupuesto-carga.mjs`: el JS de arranque no puede pasar de 2.200 kB y Cruzada,
  Modo avanzado y Tutorial deben seguir siendo trozos aparte); después, `npm run test:browser` en Firefox.
- Ninguna prueba toca `data/`: la persistencia, las cachés y los proveedores usan directorios temporales y
  servidores simulados. Los proveedores reales (texto, voz, imagen) no se prueban en CI; su calidad se revisa a
  mano y con autorización. `scripts/pintar_fotos.py` no tiene prueba.
- Matriz de cobertura de órdenes: ver `docs/18-cobertura-pruebas.md`.

### Recursos públicos (`public/`, inventario de 2026-12-12)

117 MB en total (música 42 MB, `assets` 25 MB (el PDF, ya movido), intro 9 MB, unidades 9 MB, estancias 7 MB, mapas 4,5 MB, sfx 4 MB).
Un recurso se considera usado si su ruta o nombre aparece en `src/`, `index.html` o `vite.config.ts`; los mapas
(`mapas/<slug>.jpg`) y los efectos (`sfx/<nombre>-<n>.mp3`, vía `index.json`) se citan por nombre construido, así que
no se pueden podar con una búsqueda de texto. El único archivo claramente huérfano era el PDF de 25 MB de
*Renegade Raiders*, que se publicaba con cada compilación: ahora vive en `Diseño/origen/` (sigue en git, ya no se
sirve). Pendiente: medios de introducciones reemplazadas y mapas sin escenario, que requieren revisar el catálogo.

## 14.5 Posibles actualizaciones

- **Simulación de 60 turnos** con varias semillas y comprobaciones de invariantes (nadie con tesoro negativo,
  ninguna capital del Rey conquistada por legión…).
- **Migraciones de versión** del estado (`v: 2 → 3`) con funciones explícitas.
- **Copias de seguridad automáticas** de `data/` por fecha.
- **Simulación corta** añadida a la integración continua.

## 14.6 Ideas nuevas

- **Semillas de referencia** («galdet») con *snapshot* del estado tras 50 turnos, que alerten si un cambio altera el
  determinismo sin querer.
- **Modo replay de Cruzada**: volver a ver la campaña turno a turno a partir de las decisiones guardadas.
- **Telemetría local** (nunca enviada fuera): qué paneles se usan más, para saber qué pulir.
