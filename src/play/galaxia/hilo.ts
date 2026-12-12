import { L } from '../../i18n';
import type { GState } from './estado';

/**
 * 🧵 El hilo de la novela: lo que cada voz ya ha preguntado y cómo empezaron sus últimas escenas,
 * para que DeepSeek no repita preguntas, contextos ni arranques y la historia avance como una novela.
 * Solo afecta al texto que se pide a la IA: no toca el RNG ni las reglas.
 */
type Marca = { who: string; t: string; turn: number };
type Hilo = { preguntas: Marca[]; aperturas: Marca[]; angulos: Marca[] };
const ext = (g: GState) => g as GState & { hilo?: Hilo };
const hilo = (g: GState): Hilo => {
  const h = (ext(g).hilo ??= { preguntas: [], aperturas: [], angulos: [] });
  h.angulos ??= [];
  return h;
};
const limpia = (s: string) => s.replace(/\[[^\]\n]{1,40}\]/g, '').replace(/\s+/g, ' ').trim();

/** Las preguntas que hay en un texto (frases con «?»), cortas y limpias. */
export function preguntasDe(texto: string): string[] {
  const t = limpia(texto);
  return (t.match(/¿[^?¿]{4,200}\?|[^.!?¿«»—\n]{6,200}\?/g) ?? []).map((x) => x.trim()).filter((x) => x.length > 6);
}

/** Apunta lo que una voz acaba de decir: sus preguntas y cómo empezó. */
export function anotaHilo(g: GState, who: string, texto: string, opts: { apertura?: boolean } = {}) {
  const h = hilo(g);
  const qs = preguntasDe(texto);
  for (const q of qs) if (!h.preguntas.some((p) => p.who === who && p.t === q)) h.preguntas.push({ who, t: q.slice(0, 200), turn: g.turn });
  h.preguntas = h.preguntas.slice(-80);
  if (opts.apertura !== false) {
    const first = limpia(texto).split(/(?<=[.!?…])\s/)[0]?.slice(0, 140);
    if (first && first.length > 8) h.aperturas = [...h.aperturas, { who, t: first, turn: g.turn }].slice(-40);
  }
}

const norma = (s: string) => limpia(s).replace(/^[\s—–\-“”"«»]+|[\s“”"«»]+$/g, '').toLowerCase();
/** Apunta tal cual la línea con la que se invitó al Rey a hablar (aunque no lleve «?»: «Dime qué…»). */
export function anotaPregunta(g: GState, who: string, linea: string) {
  const h = hilo(g);
  const t = limpia(linea).slice(0, 200);
  if (t.length < 4 || h.preguntas.some((p) => p.who === who && norma(p.t) === norma(t))) return;
  h.preguntas = [...h.preguntas, { who, t, turn: g.turn }].slice(-80);
}
/** ¿Ya se le dijo al Rey esta línea (o una de sus preguntas)? */
export function yaPreguntado(g: GState, who: string, linea: string) {
  const hechas = new Set(hilo(g).preguntas.filter((p) => p.who === who).map((p) => norma(p.t)));
  return hechas.has(norma(linea)) || preguntasDe(linea).some((q) => hechas.has(norma(q)));
}

/** Lo ya dicho por una voz (o varias), para meterlo en el mensaje a DeepSeek. */
export function yaDicho(g: GState, who: string | string[], n = 10) {
  const ws = Array.isArray(who) ? who : [who];
  const h = hilo(g);
  return {
    preguntas_ya_hechas_al_rey: h.preguntas.filter((p) => ws.includes(p.who)).slice(-n).map((p) => p.t),
    comienzos_ya_usados: h.aperturas.filter((p) => ws.includes(p.who)).slice(-6).map((p) => p.t),
  };
}

/** La pauta común de toda la narrativa: que fluya como una novela, sin plantillas. */
export const NOVELA = () =>
  L(
    `HILO DE NOVELA: esto es un capítulo más de una novela larga, no una plantilla. Avanza la historia desde donde quedó: cada vez algo nuevo (un detalle, un recuerdo, un cambio en la relación, una consecuencia de lo que pasó). Varía el arranque, el lugar dentro de la estancia, la hora, el gesto y el ritmo; nunca empieces como en "comienzos_ya_usados". NUNCA repitas ni reformules las preguntas de "preguntas_ya_hechas_al_rey": si el Rey ya contestó algo, constrúyelo sobre su respuesta. No hace falta acabar con una pregunta: a veces basta un silencio, una petición, una provocación o una imagen. Los temas de fondo (lo que une a los personajes) asoman solo cuando encajan, con un matiz distinto cada vez; no son el tema obligado de cada escena.`,
    `NOVEL THREAD: this is one more chapter of a long novel, not a template. Move the story on from where it left off: something new each time (a detail, a memory, a shift in the relationship, a consequence of what happened). Vary the opening, the spot in the room, the hour, the gesture and the pace; never begin like anything in "comienzos_ya_usados". NEVER repeat or rephrase the questions in "preguntas_ya_hechas_al_rey": if the King already answered something, build on his answer. There is no need to end with a question: sometimes a silence, a request, a provocation or an image is enough. Background themes (what binds the characters) surface only when they fit, with a different nuance each time; they are not the mandatory topic of every scene.`,
  );

const ANGULOS: Record<string, () => string[]> = {
  circe: () =>
    L(
      'de madrugada, sin haber dormido|en la galería de tiro, entre disparos de prueba|en el hangar, bajo el vientre de una cañonera|junto a las camillas de los heridos|en lo alto de la muralla, con viento de ceniza|en la armería, ajustando su propia servoarmadura|en el refectorio de la tropa, comiendo de pie|en la sala de mapas, a oscuras salvo por el hololito|en el patio de instrucción, corrigiendo a una escuadra|en la capilla abandonada que usa para pensar|junto a la forja, mientras templan una hoja|en su cuarto, con un recuerdo que no ha contado a nadie',
      'at dawn, without having slept|on the firing range, between test shots|in the hangar, beneath a gunship’s belly|by the stretchers of the wounded|atop the wall, in an ash wind|in the armoury, adjusting her own power armour|in the troops’ mess, eating standing up|in the map room, dark but for the hololith|on the drill yard, correcting a squad|in the abandoned chapel she uses to think|by the forge, while a blade is tempered|in her room, with a memory she has told no one',
    ).split('|'),
  dama: () =>
    L(
      'a la luz de una sola vela|junto a la ventana, con lluvia de ceniza|entre estantes caídos que nadie ha recogido|con un libro prohibido abierto sobre las rodillas|en la escalera de caracol, a medio subir|ante el cofre, sin abrirlo|copiando una carta de un muerto|con las manos manchadas de tinta y té frío|al amanecer, recién vuelta de pasear por las ruinas|mientras remienda el lomo de un códice|en el mirador, mirando las estrellas muertas|con una flor seca entre las páginas',
      'by the light of a single candle|by the window, in a rain of ash|among fallen shelves no one has tidied|with a forbidden book open on her knees|on the spiral stair, halfway up|before the chest, not opening it|copying a dead man’s letter|hands stained with ink and cold tea|at dawn, just back from walking the ruins|mending a codex’s spine|in the lookout, watching dead stars|with a dried flower between the pages',
    ).split('|'),
  ysolda: () =>
    L(
      'con la sala medio vacía tras una votación|entre delegados que discuten a gritos|en el pasillo, lejos de los oídos de la Asamblea|con un registro manchado de hollín|al cierre de la sesión, apagando lámparas|rodeada de peticiones sin leer',
      'with the hall half empty after a vote|among delegates shouting at each other|in the corridor, away from the Assembly’s ears|with a soot-stained ledger|as the session closes, snuffing lamps|surrounded by unread petitions',
    ).split('|'),
  noche: () =>
    L(
      'desde los muelles, donde cambian los turnos|desde los ojos de un centinela en la muralla|desde una taberna de obreros|desde la biblioteca, donde alguien escribe|desde el cuartel, donde no duerme nadie|desde las forjas que nunca se apagan|desde el cielo, bajando hasta el palacio|desde una comuna lejana que oye las noticias tarde|desde un niño que no puede dormir|desde el silencio del salón del trono vacío',
      'from the docks, where shifts change|through the eyes of a sentry on the wall|from a workers’ tavern|from the library, where someone writes|from the barracks, where no one sleeps|from the forges that never go out|from the sky, descending to the palace|from a distant commune that hears the news late|from a child who cannot sleep|from the silence of the empty throne room',
    ).split('|'),
  fiesta: () =>
    L(
      'desde la grada del astillero, entre chispas|desde la cola de los refugiados, con un hatillo al hombro|desde una azotea llena de bengalas|desde la taberna de los estibadores|desde el muelle de las naves colonia|desde los ojos de un niño subido a unos hombros|desde la banda de las comunas, que desafina feliz|desde la puerta de la obra recién terminada',
      'from the shipyard slipway, among sparks|from the refugees’ queue, a bundle on the shoulder|from a rooftop full of flares|from the dockers’ tavern|from the colony-ship pier|through the eyes of a child on someone’s shoulders|from the commune band, happily out of tune|from the door of the newly finished building',
    ).split('|'),
};
/** Un ángulo nuevo (lugar, hora, actividad) para esta voz, distinto de los últimos que usó. Determinista por jornada. */
export function angulo(g: GState, who: keyof typeof ANGULOS, salt = ''): string {
  const pool = ANGULOS[who]();
  const h = hilo(g);
  const usados = new Set(h.angulos.filter((a) => a.who === who).slice(-Math.floor(pool.length / 2)).map((a) => a.t));
  const libres = pool.filter((x) => !usados.has(x));
  let k = g.turn * 2654435761;
  for (const ch of who + salt) k = Math.imul(k ^ ch.charCodeAt(0), 2246822519);
  const pick = (libres.length ? libres : pool)[(k >>> 0) % (libres.length || pool.length)];
  h.angulos = [...h.angulos, { who, t: pick, turn: g.turn }].slice(-40);
  return pick;
}
