# 18 · Matriz de cobertura de pruebas

Qué cubre cada archivo de `scripts/*.test.mjs` hoy, y qué queda sin cubrir. «Cubierto» significa que hay una prueba
automática con datos ficticios; no significa que toda variante esté probada. Se priorizan las acciones con cola,
coste o efectos irreversibles. **Las decisiones de una batalla táctica no se automatizan**: solo se prueban la
continuidad, la reanudación y la aplicación única de resultados.

| Acción / contrato | Orden de Circe y sala | Coste y bloqueos | Resultado comprobable | Guardado | Prueba |
|---|---|---|---|---|---|
| Políticas (Asamblea) | sí | investigación exigida, retardo, derogación | sí | — | `ordenes-mapa` |
| Convoy circular | sí | revisión de escolta, investigación y paradas | sin entrega al confirmar | — | `ordenes-mapa`, `seguimiento-circe`, `motor-estrategico` |
| Flotas: fusión, división, reacondicionar, salto | sí | coste nativo, enfriamiento compartido | cantidades exactas, revisión caducada | — | `ordenes-mapa` |
| Megaproyectos y relés | sí | esperan suministros y constructor | viaje resuelto al procesar turno | — | `ordenes-imperio`, `motor-estrategico` |
| Embajadas y tratados | sí | no cobra ni acepta por sí solas | oferta antigua no pisa una alianza | — | `ordenes-imperio`, `motor-estrategico` |
| Sindicatos / rebelión | sí | pagos revisados | rebelión parcial no se da por terminada | — | `ordenes-imperio` |
| Construcción, investigación, colonia, frontera, excavación, inteligencia, sondas | sí | sin fecha si no hay fondos; pausa sin constructor | finalización solo si el trabajo termina de verdad | trabajo ligado a su nave tras guardar | `seguimiento-circe` |
| Condiciones del Rey, respuestas tardías, propuestas interrumpidas | sí | — | nunca orden incondicional; no cruza días | — | `circe-salas` |
| Guardado y ranuras | — | — | escrituras antiguas rechazadas; copia `.bak` | sí | `persistencia` |
| Batalla manual de Cruzada | — | — | recompensas y bajas una sola vez | punto de reanudación | `batallas-manuales` |
| Reglas y listas (FNP, Havocs, Forgefiend) | — | — | tiradas y probabilidades | — | `reglas-listas` |
| Proveedores, red y cachés | — | topes por minuto y concurrencia | 504/413, token LAN, poda | — | `proveedores`, `caches`, `medios` |
| Recorrido completo en navegador | sí | — | órdenes, recibos y continuidad | sí | `circe-browser` (Firefox) |

## Huecos conocidos

- Sin pruebas propias: cambios de dueño de un mundo con colas pendientes en cadena larga, y recursos escasos
  durante muchos turnos (fixtures de 50+ turnos).
- La navegación completa solo se ejecuta en Firefox de escritorio. Faltan Chromium y móvil, inglés/español en el
  recorrido, teclado puro, audio fallido y la carga de partidas antiguas a través de la interfaz.
- La calidad de texto, voz e imagen con proveedores reales no se prueba en CI y exige una revisión autorizada.
- `scripts/pintar_fotos.py` solo se ha comprobado sintácticamente.
