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

## 10.2 Árbol tecnológico sinérgico (`galaxia/tecnologia.ts`, 1.313 l.)

Basado en «Diseño/Tratado del Árbol Tecnológico».
- **Ramas:** ⚖ Gobierno (políticas por sector), 🛰 Logística (vehículos, rutas, muelles), ⚙ Minería e industria,
  ⚔ Armamento (penetración, cadencia, blindaje, armas nuevas), 🔮 Empíreo (conocimiento, sigilo, pactos),
  🏗 Megaproyectos (Esfera de Dyson Oscura y Relés) y 🌱 Terraformación.
- **Estadísticas reales** de una lista cerrada: cada una mueve un cálculo concreto del juego.
- **Sinergias multiplicativas acotadas**, desbloqueos utilizables y un **validador de balance**.
- **Forja con DeepSeek:** tecnologías nuevas generadas, validadas antes de entrar.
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
