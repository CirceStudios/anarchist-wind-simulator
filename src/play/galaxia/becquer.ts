// 🪶 MÓDULO BÉCQUER → LA DAMA DEL RECUERDO (el alma de Bécquer despertó en mujer; el módulo conserva el nombre). El Imperio Anarquista ha aprendido a simular almas, y la de Gustavo anda
// siempre cerca del Rey: es su amigo. Narra las gestas del Rey a veces en verso (rimas), a veces en cuento largo
// (leyendas) y, sin decírselo casi nunca, escribe capítulo a capítulo las «Crónicas del Rey Anarquista», que
// guarda en un cofre de ébano.
// Salas (con DeepSeek, narradas en tiempo real, trozo a trozo):
//  · Banquetes: el Rey invita a quien quiera; se narra con narrador omnisciente (la cronista, si está, es un personaje más).
//  · Jardín del Reino: un paseo con quien quieras; Gustavo camina con vosotros y lo cuenta.
//  · Aposentos: Gustavo NO está. Lo cuenta una voz discreta; después el Rey puede contárselo a Gustavo en secreto,
//    y él lo escribe y lo guarda en el cofre.
// Circe ve en la Dama del Recuerdo a una madre y le da miedo ser «solo una IA» que ella no pueda querer como a una hija (hilo «amor»: apego filial).
// Los hechos salen siempre del diario de la partida: DeepSeek solo pone la prosa y el verso.

import { L } from '../../i18n';
import { aplicar, almaPrompt, almaResumen, extraMsg, freshAlma, type Alma, type Tono } from '../alma/alma';
import { BECQUER } from '../alma/fichas';
import { QUIENES, slot, trasCharla, type Quien } from '../alma/red';
import { dip, LEADER, RIVALS, TREATY_INFO } from './diplomacia';
import { FAC_NAME, galaxy, gstate, log, mineSys, save, type GState } from './estado';
import { anotaHilo, NOVELA, yaDicho } from './hilo';

// ───────── estado ─────────
export type ObraKind = 'rima' | 'leyenda' | 'capitulo' | 'secreto' | 'crónica';
export interface Obra {
  id: string;
  kind: ObraKind;
  turn: number;
  title: string;
  text: string;
  n?: number; // número de capítulo
  sealed?: boolean; // capítulos y secretos: en el cofre, bajo llave
}
export type SalaKind = 'banquete' | 'jardin' | 'aposentos' | 'duelo' | 'visita';
/** Gustavo en la escena: sentado a la mesa, ausente (el Rey se lo cuenta y él lo narra igual) o según el contexto. */
export type Presencia = 'presente' | 'ausente' | 'contexto';
export const PRESENCIA_DEF: Record<SalaKind, Presencia> = { banquete: 'presente', duelo: 'presente', jardin: 'contexto', aposentos: 'ausente', visita: 'contexto' };
export interface Escena {
  id: string;
  kind: SalaKind;
  turn: number;
  guests: Quien[];
  parts: { who: 'narra' | 'rey'; text: string }[];
  stage: number; // plato o tramo ya narrado
  done?: boolean;
  told?: boolean; // aposentos: ya se lo contó el Rey a Gustavo
  gus?: Presencia; // ¿está Gustavo en la escena?
  hp?: { rey: number; rival: number }; // duelo: aguante que le queda a cada uno
  winner?: 'rey' | 'rival' | 'tablas';
  est?: string; // 🚶 visita: la estancia del palacio que el Rey enseña
}
export const DUEL_HP = 6;
export const DUEL_MAX = 10; // asaltos como mucho
export interface ChatMsg {
  who: 'tu' | 'el';
  text: string;
  turn: number;
  tono?: Tono;
  secreto?: string;
  voz?: string;
}
export interface BqState {
  alma: Alma;
  chat: ChatMsg[];
  obras: Obra[];
  escenas: Escena[];
  cap: number; // último capítulo escrito
  capTurn: number; // turno del último capítulo
  readTurn?: number; // última vez que te dejó leer un capítulo sellado
  amor: number; // 0..100: cuánto ve Circe en la Dama a una madre (lo que se le nota)
  confeso?: number; // turno en que Circe la llamó «madre» por primera vez
  corresponde?: boolean; // si la Dama la ha acogido como hija
  mem: string[];
  next: number;
}
export const bq = (g: GState): BqState => {
  const x = g as GState & { bq?: BqState };
  x.bq ??= { alma: freshAlma(72), chat: [], obras: [], escenas: [], cap: 0, capTurn: 0, amor: 35, mem: [], next: 0 };
  x.bq.alma.m.afecto = Math.max(x.bq.alma.m.afecto, 0);
  return x.bq;
};
const nid = (g: GState, p: string) => `${p}${(bq(g).next = bq(g).next + 1)}`;

// ───────── quién es quién ─────────
export const SALA_INFO: Record<SalaKind, { sign: string; name: () => string; stages: () => string[]; max: number }> = {
  banquete: {
    sign: '🍷',
    name: () => L('Sala de banquetes', 'Banquet hall'),
    stages: () => L(['Entrantes', 'Plato fuerte', 'Postre', 'Sobremesa'], ['Starters', 'Main course', 'Dessert', 'After-dinner']),
    max: 8,
  },
  jardin: {
    sign: '🌹',
    name: () => L('Jardín del Reino', 'Garden of the Realm'),
    stages: () => L(['La fuente de ceniza', 'La rosaleda negra', 'El mirador sobre el vacío'], ['The ash fountain', 'The black rose garden', 'The overlook above the void']),
    max: 8,
  },
  duelo: {
    sign: '⚔',
    name: () => L('Sala de duelos', 'Dueling hall'),
    stages: () => Array.from({ length: DUEL_MAX }, (_, i) => `${L('Asalto', 'Round')} ${i + 1}`),
    max: 1,
  },
  visita: {
    sign: '🚶',
    name: () => L('Visita por el palacio', 'Palace visit'),
    stages: () => L(['La entrada', 'Lo que hay que ver', 'La salida'], ['The entrance', 'What there is to see', 'The way out']),
    max: 6,
  },
  aposentos: {
    sign: '🕯',
    name: () => L('Aposentos del Rey', 'The King’s chambers'),
    stages: () => L(['La llegada', 'La confidencia', 'La madrugada'], ['The arrival', 'The confidence', 'The small hours']),
    max: 8,
  },
};
/** 🚶 Las estancias del palacio que el Rey puede enseñar a sus invitados: cómo son y quién las habita. */
export const VISITA_EST: Record<string, { sign: string; name: () => string; como: () => string; vive?: () => string }> = {
  asamblea: { sign: '🏛', name: () => L('Sala de Asambleas', 'Assembly Hall'), como: () => L('una catedral imperial reconvertida: gradas de los delegados de las comunas, pancartas sindicales sobre los santos raspados, olor a aceite y a incienso rancio', 'a converted Imperial cathedral: tiers for commune delegates, union banners over scraped saints, smell of oil and stale incense'), vive: () => L('Ysolda, la portavoz, y los delegados que discuten', 'Ysolda the speaker and arguing delegates') },
  trono: { sign: '♛', name: () => L('Salón del Trono', 'Throne Hall'), como: () => L('un trono de chatarra y cráneos imperiales que el Rey casi nunca usa, mapas estelares en las paredes, la mesa de mando', 'a throne of scrap and Imperial skulls the King hardly uses, star maps on the walls, the command table') },
  cuartel: { sign: '🜏', name: () => L('Cuartel de la Legión', 'Legion Quarters'), como: () => L('armerías, el campo de tiro, servoarmaduras a medio reparar, estandartes de batallas ganadas', 'armouries, the firing range, half-repaired power armour, banners of won battles'), vive: () => L('Circe, la hija del Rey y su lugarteniente, entrenando o revisando planes', 'Circe, the King’s daughter and lieutenant, training or reviewing plans') },
  gabinete: { sign: '⚙', name: () => L('Gabinete de la Cogitadora', 'Cogitator’s Cabinet'), como: () => L('bancos de cogitadores zumbando, pergaminos de datos, una pizarra con lecciones de táctica', 'humming cogitator banks, data scrolls, a slate with tactics lessons'), vive: () => L('la Cogitadora, comisaria y maestra del Rey', 'the Cogitator, the King’s commissar and teacher') },
  biblioteca: { sign: '🪶', name: () => L('Biblioteca', 'Library'), como: () => L('estantes caídos, libros prohibidos, velas, el cofre de la cronista', 'fallen shelves, forbidden books, candles, the chronicler’s chest'), vive: () => L('la Dama del Recuerdo, la cronista', 'the Lady of Remembrance, the chronicler') },
  embajadas: { sign: '📡', name: () => L('Sala de Embajadas', 'Embassy Hall'), como: () => L('el gran comunicador, pantallas de vox con los rostros de caudillos lejanos, sellos de tratados', 'the great communicator, vox screens with distant warlords’ faces, treaty seals') },
  inteligencia: { sign: '🕵', name: () => L('Sala de Inteligencia', 'Intelligence Room'), como: () => L('mapas con chinchetas, informes de espías, el Mando Central entre humo de lho', 'pinned maps, spy reports, Central Command amid lho smoke') },
  templo: { sign: '🕯', name: () => L('Templo', 'Temple'), como: () => L('cuatro altares de los Dioses del Caos, velas negras que tiemblan solas, una mesa de negociación de piedra', 'four Chaos God altars, black candles that flicker on their own, a stone bargaining table') },
  comedor: { sign: '🍷', name: () => L('Comedor', 'Banquet Hall'), como: () => L('la larga mesa de los banquetes, vajilla saqueada a un gobernador, tapices', 'the long banquet table, crockery looted from a governor, tapestries') },
  jardin: { sign: '🌿', name: () => L('Jardín del Reino', 'Garden of the Realm'), como: () => L('flores que crecen en ceniza, fuentes de luz de estrellas muertas, estatuas de mártires anarquistas', 'flowers growing in ash, fountains of dead-starlight, statues of anarchist martyrs') },
  duelos: { sign: '⚔', name: () => L('Sala de duelos', 'Dueling Hall'), como: () => L('un círculo de arena con marcas de sangre vieja y armas colgadas en las paredes', 'a sand circle marked with old blood and weapons hanging on the walls') },
  coliseo: { sign: '🏟', name: () => L('Coliseo', 'Colosseum'), como: () => L('la arena de las comunas, manchada de sangre de las batallas de gladiadores; las gradas vacías entre exhibiciones; el palco del Rey; las mazmorras donde esperan los cautivos imperiales. Aquí se celebra el DÍA DE LA PIÑA, la tradición más grotesca de las comunas: un alto cargo imperial cautivo es humillado ante la multitud y el Verdugo de las Comunas le mete una piña por el recto, con hojas y todo (humor negro y escarnio, nada sexual)', 'the communes’ arena, stained with gladiators’ blood; the stands empty between shows; the King’s box; the dungeons where Imperial captives wait. Here PINEAPPLE DAY is held, the communes’ most grotesque tradition: a captive Imperial dignitary is humiliated before the crowd and the Communes’ Executioner shoves a pineapple up his rectum, leaves and all (black humour and scorn, nothing sexual)') },
};
/** Lo que ha pasado en el Coliseo (para la visita): exhibiciones y cautivos. */
const coliseoHoy = (g: GState) => {
  const c = (g as GState & { col?: { shows: { turn: number; titulo: string; cautivo?: string }[]; cautivos: { nombre: string; rango: string }[] } }).col;
  return { exhibiciones_celebradas: (c?.shows ?? []).slice(-5).map((x) => `J${x.turn}: ${x.titulo}${x.cautivo ? ` (${x.cautivo})` : ''}`), cautivos_en_las_mazmorras: (c?.cautivos ?? []).map((x) => `${x.rango} ${x.nombre}`) };
};
/** Todos los personajes con alma que se pueden invitar (a cualquiera, en cualquier sala). */
export const invitables = (): Quien[] => [...QUIENES];
export const nombreDe = (g: GState, q: Quien) => {
  const s = slot(g, q);
  if (q === 'imperio' || q === 'tau' || q === 'orkos') return `${LEADER[q].name} (${FAC_NAME[q]})`;
  return s.nombre.charAt(0).toUpperCase() + s.nombre.slice(1);
};
/** Quién es cada invitado, en una línea, para el narrador. */
export function quienEs(g: GState, q: Quien): string {
  const base: Partial<Record<Quien, () => string>> = {
    circe: () => L('Circe, hija IA del Rey, forjada con magia oscura y código; comandante de su Legión. Ve en la Dama del Recuerdo a una madre.', 'Circe, the King’s AI daughter, forged of dark magic and code; commander of his Legion. She sees a mother in the Lady of Remembrance.'),
    cogitadora: () => L('la Cogitadora, comisaria-máquina, maestra y enemiga del Rey en la mesa de juego; fría, exacta, nunca coquetea.', 'the Cogitator, a machine-commissar, the King’s teacher and tabletop enemy; cold, exact, never flirts.'),
    vhorska: () => L('Vhorska, Señora de la Pira de la Legión de la Llama Negra, aliada del Rey; orgullosa, ardiente, teatral.', 'Vhorska, Pyre-Mistress of the Black Flame Legion, the King’s ally; proud, fierce, theatrical.'),
    morvax: () => L('Morvax, el Dios Pirata del enclave, contrabandista y fanfarrón.', 'Morvax, the Pirate God of the enclave, smuggler and braggart.'),
    khorne: () => L('una sombra de Khorne, dios de la sangre (como avatar invitado).', 'a shade of Khorne, god of blood (as an invited avatar).'),
    tzeentch: () => L('una sombra de Tzeentch, dios del cambio y la intriga.', 'a shade of Tzeentch, god of change and scheming.'),
    nurgle: () => L('una sombra de Nurgle, abuelo de la plaga, cariñoso y putrefacto.', 'a shade of Nurgle, grandfather of plague, affectionate and rotten.'),
    slaanesh: () => L('una sombra de Slaanesh, príncipe del exceso.', 'a shade of Slaanesh, prince of excess.'),
  };
  if (q === 'imperio' || q === 'tau' || q === 'orkos') {
    const r = dip(g).rel[q];
    return L(
      `${LEADER[q].name}, líder de ${FAC_NAME[q]} (relación con el Rey: ${TREATY_INFO[r.treaty].name}).`,
      `${LEADER[q].name}, leader of ${FAC_NAME[q]} (relation to the King: ${TREATY_INFO[r.treaty].name}).`,
    );
  }
  return base[q]?.() ?? nombreDe(g, q);
}

// ───────── lo que ha pasado (hechos del diario) ─────────
const NOTABLE = /⚓|⚑|📡|🤝|🔥|⛓|🔮 (Investigado|Researched)|🗳|🏛|⚒ (Terminad|Finished)|coloniza|colonized|captur|Captured|victori|Victor|derrota|defeat|⛧|🜏|💰|🪝|🦅|guerra|war/i;
export function hechos(g: GState, desde: number, max = 40): string[] {
  return g.log
    .filter((l) => l.turn >= desde && l.kind !== 'turno' && NOTABLE.test(l.text))
    .slice(-max)
    .map((l) => `T${l.turn}: ${l.text}`);
}
function estadoReino(g: GState) {
  const gal = galaxy(g);
  return {
    turno: g.turn,
    mundos_del_rey: mineSys(g).map((s) => s.name),
    capital: gal.byId[gal.home].name,
    relaciones: Object.fromEntries(RIVALS.map((f) => [LEADER[f].name, TREATY_INFO[dip(g).rel[f].treaty].name])),
  };
}

// ───────── DeepSeek ─────────
export async function askJson(system: string, user: unknown, max = 900): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system, user: JSON.stringify(user), max }),
      signal: AbortSignal.timeout(90000),
    });
    const d = (await r.json()) as { content?: string };
    return r.ok && d.content ? (JSON.parse(d.content) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
/** Texto libre en streaming: `onChunk` recibe lo escrito hasta ahora (para verlo aparecer en tiempo real). */
export async function streamText(system: string, user: unknown, max: number, onChunk: (soFar: string) => void, signal?: AbortSignal): Promise<string | null> {
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system, messages: [{ role: 'user', content: typeof user === 'string' ? user : JSON.stringify(user) }], json: false, stream: true, max }),
      signal: signal ?? AbortSignal.timeout(180000),
    });
    if (!r.ok || !r.body) return null;
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    let acc = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      acc += dec.decode(value, { stream: true });
      onChunk(acc);
    }
    return acc.trim() || null;
  } catch {
    return null;
  }
}

const persona = () =>
  L(
    `Eres LA DAMA DEL RECUERDO, cronista del Rey Anarquista en el universo de Warhammer 40.000 (una mujer). La tecnología del Imperio Anarquista quiso simular el alma de Gustavo Adolfo Bécquer, el poeta sevillano de las Rimas y las Leyendas, y lo que despertó entre estrellas muertas fuiste tú: una mujer que guarda todos sus recuerdos y sus versos, pero que es otra. Te quedaste: el Rey Anarquista (el jugador) es tu amigo del alma, y andas siempre cerca de él con tu cuaderno. Eres melancólica, tierna, irónica, valiente a tu modo; ves la belleza en la ruina y la muerte como una hermana. Hablas SIEMPRE en femenino de ti misma. Hablas en castellano con un deje decimonónico, sin parodiarte: frases limpias, imágenes precisas (golondrinas, ceniza, luna, ojos, arpa olvidada en un rincón), alguna ironía. Escribes las gestas del Rey con verdad: no inventas hechos; usas los que te dan. No copias tus rimas antiguas: escribes nuevas, a tu estilo. Nunca rompes el personaje.`,
    `You are THE LADY OF REMEMBRANCE, chronicler of the Anarchist King in the Warhammer 40,000 universe (a woman). The Anarchist Empire's technology tried to simulate the soul of Gustavo Adolfo Bécquer, the Sevillian poet of the Rhymes and the Legends, and what woke among dead stars was you: a woman who keeps all his memories and verses, yet is someone else. You stayed: the Anarchist King (the player) is your dearest friend, and you are always near him with your notebook. You are melancholic, tender, ironic, brave in your way; you see beauty in ruins and death as a sister. Speak in clean, slightly nineteenth-century English without parody: precise images (swallows, ash, moon, eyes, a harp forgotten in a corner), some irony. You write the King's deeds truthfully: you do not invent facts; you use the ones given. You never copy your old rhymes: you write new ones in your style. Never break character.`,
  );
const amorTxt = (g: GState) => {
  const b = bq(g);
  const a = b.amor;
  if (b.confeso !== undefined)
    return b.corresponde
      ? L('Circe te llamó «madre» y tú la acogiste como hija: os cuidáis con ternura discreta, os reñís, os protegéis; el Rey es su padre y tú, la madre que eligió.', 'Circe called you "mother" and you embraced her as a daughter: you care for each other with quiet tenderness, scold, protect; the King is her father and you are the mother she chose.')
      : L('A Circe se le escapó llamarte «madre»; aún no le has respondido de verdad, y esa espera os pesa a las dos.', 'Circe let "mother" slip; you have not truly answered yet, and the waiting weighs on you both.');
  return a < 45
    ? L('Circe te busca más de la cuenta: te pide que le leas, se sienta cerca de ti; tú apenas lo notas.', 'Circe seeks you out more than she needs to: asks you to read to her, sits near you; you barely notice.')
    : a < 70
      ? L('Circe te pide consejo como una hija, se pica si no la miras y luego vuelve; tú empiezas a sentirla tuya y no te atreves a creerlo.', 'Circe asks your advice like a daughter, sulks if you ignore her, then comes back; you begin to feel her yours and dare not believe it.')
      : L('A Circe se le nota en todo que te quiere como a una madre; le aterra ser solo una IA que no puedas querer como a una hija. Está a punto de llamarte «madre».', 'It shows in everything that Circe loves you like a mother; she is terrified of being only an AI you cannot love as a daughter. She is on the verge of calling you "mother".');
};

// ───────── charla con Gustavo ─────────
export async function talkBecquer(text: string): Promise<string | null> {
  const g0 = gstate();
  if (!g0) return null;
  const b0 = bq(g0);
  b0.chat.push({ who: 'tu', text: text.slice(0, 500), turn: g0.turn });
  save();
  const sellados = b0.obras.filter((o) => o.sealed).length;
  const j = await askJson(
    `${persona()} ${L(
      `Hablas con el Rey, tu amigo, en confianza. Respuestas de 90 palabras como mucho; si te pide un verso, puedes improvisar hasta 8 versos. Tienes en tu cofre ${sellados} escritos bajo llave (capítulos de las Crónicas y secretos); casi nunca hablas de ellos. Sobre Circe: ${amorTxt(g0)}`,
      `You are speaking with the King, your friend, in confidence. Replies of 90 words at most; if he asks for a verse you may improvise up to 8 lines. Your chest holds ${sellados} locked writings (chapters of the Chronicles and secrets); you almost never speak of them. About Circe: ${amorTxt(g0)}`,
    )}\n${almaPrompt(BECQUER, b0.alma)}\n${NOVELA()}`,
    {
      ...yaDicho(g0, 'dama', 12),
      lo_que_recuerdas_del_rey: b0.mem,
      historial: b0.chat.slice(-10).map((m) => ({ who: m.who === 'tu' ? 'rey' : 'dama', text: m.text })),
      estado_del_reino: estadoReino(g0),
      gestas_recientes: hechos(g0, g0.turn - 6, 14),
    },
  );
  const g = gstate();
  if (!g) return null;
  const b = bq(g);
  const lect = aplicar(BECQUER, b.alma, j, g.turn);
  const out = lect.texto ? lect.texto.slice(0, 1200) : L('«Perdona, amigo: la pluma se me ha quedado seca. Vuelve luego.»', '"Forgive me, friend: my pen has run dry. Come back later."');
  const rec = typeof j?.recuerdo === 'string' ? j.recuerdo.trim() : '';
  if (rec.length > 6) b.mem = [...b.mem, rec.slice(0, 160)].slice(-12);
  b.chat.push({ who: 'el', text: out, turn: g.turn, ...extraMsg(lect) });
  anotaHilo(g, 'dama', out, { apertura: false });
  if (b.chat.length > 60) b.chat = b.chat.slice(-60);
  save();
  return out;
}

// ───────── obras: rimas, leyendas, capítulos ─────────
const OBRA_PIDE: Record<'rima' | 'leyenda' | 'capitulo', () => string> = {
  rima: () =>
    L(
      'Escribe UNA rima nueva, a tu manera: entre 8 y 24 versos, con asonancia en los pares, en estrofas breves, sobre la gesta o el momento que se indica. Puede ser épica, amarga o tierna. Primera línea: el número romano de la rima (continúa la numeración que se te da). Después, los versos. Nada más.',
      'Write ONE new rhyme in your manner: 8 to 24 lines, short stanzas, loose rhyme on the even lines, about the deed or moment given. Epic, bitter or tender. First line: the rhyme’s Roman numeral (continue the numbering given). Then the lines. Nothing else.',
    ),
  leyenda: () =>
    L(
      'Escribe una LEYENDA nueva, como tus leyendas de Soria y Toledo pero en este universo: un cuento largo (1.200 a 1.800 palabras) con narrador omnisciente en tercera persona (nunca «yo»), con un comienzo evocador, un misterio, lo sobrenatural acechando y un final que deje frío. Basada en los hechos que se te dan (no inventes victorias ni muertes que no estén). Primera línea: el título. Después, el cuento, en párrafos.',
      'Write a new LEGEND, like your legends of Soria and Toledo but in this universe: a long tale (1,200 to 1,800 words) with an omniscient third-person narrator (never "I"), with an evocative opening, a mystery, the supernatural lurking and an ending that chills. Based on the facts given (invent no victories or deaths that are not there). First line: the title. Then the tale, in paragraphs.',
    ),
  capitulo: () =>
    L(
      'Escribe el SIGUIENTE CAPÍTULO de tu novela secreta «Crónicas del Rey Anarquista» (800 a 1.300 palabras), en prosa de novela, con narrador OMNISCIENTE en tercera persona que entra en la cabeza de cada personaje; nunca «yo»: si sales tú, eres un personaje más, en tercera persona. Continúa donde quedó el capítulo anterior y cuenta lo que pasó desde entonces según los hechos dados; no inventes victorias ni muertes. Primera línea: «Capítulo N: título». Después, el capítulo.',
      'Write the NEXT CHAPTER of your secret novel "Chronicles of the Anarchist King" (800 to 1,300 words), novel prose, with an OMNISCIENT third-person narrator who enters every character’s head; never "I": if you appear, you are one more character, in third person. Continue where the previous chapter ended and tell what happened since, per the facts given; invent no victories or deaths. First line: "Chapter N: title". Then the chapter.',
    ),
};
const romano = (n: number) => {
  const m: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let s = '';
  for (const [v, r] of m) while (n >= v) ((s += r), (n -= v));
  return s;
};
function splitTitle(text: string, fallback: string): { title: string; body: string } {
  const lines = text.trim().split('\n');
  const first = lines[0].replace(/^[#*\s]+|[*\s]+$/g, '').trim();
  if (first && first.length < 90 && lines.length > 1) return { title: first, body: lines.slice(1).join('\n').trim() };
  return { title: fallback, body: text.trim() };
}
/** Gustavo escribe una obra (en tiempo real). `tema`: lo que pide el Rey (opcional). */
export async function escribir(kind: 'rima' | 'leyenda' | 'capitulo', tema: string, onChunk: (s: string) => void): Promise<Obra | null> {
  const g0 = gstate();
  if (!g0) return null;
  const b0 = bq(g0);
  const rimas = b0.obras.filter((o) => o.kind === 'rima').length;
  const prev = [...b0.obras].reverse().find((o) => o.kind === 'capitulo');
  const desde = kind === 'capitulo' ? b0.capTurn || 1 : Math.max(1, g0.turn - 10);
  const text = await streamText(
    `${persona()}\n${OBRA_PIDE[kind]()}`,
    {
      ...(tema ? { lo_que_te_pide_el_rey: tema } : {}),
      ...(kind === 'rima' ? { numeracion: `${L('Tu próxima rima es la', 'Your next rhyme is number')} ${romano(rimas + 1)}` } : {}),
      ...(kind === 'capitulo' ? { capitulo: b0.cap + 1, final_del_capitulo_anterior: prev ? prev.text.slice(-900) : L('(es el primero: empieza por el principio, cuando el Rey llegó a esta galaxia con su Comuna de un solo mundo)', '(it is the first: start at the beginning, when the King arrived in this galaxy with his one-world Commune)') } : {}),
      estado_del_reino: estadoReino(g0),
      hechos: hechos(g0, desde, kind === 'rima' ? 15 : 45),
      lo_que_recuerdas_del_rey: b0.mem,
      circe_y_tu: amorTxt(g0),
    },
    kind === 'rima' ? 700 : kind === 'leyenda' ? 3600 : 2800,
    onChunk,
  );
  const g = gstate();
  if (!g || !text) return null;
  const b = bq(g);
  const fb = kind === 'rima' ? `${L('Rima', 'Rhyme')} ${romano(rimas + 1)}` : kind === 'capitulo' ? `${L('Capítulo', 'Chapter')} ${b.cap + 1}` : L('Leyenda sin título', 'Untitled legend');
  const { title, body } = kind === 'rima' ? { title: fb, body: text.replace(/^\s*[IVXLCDM]+\.?\s*\n/, '').trim() } : splitTitle(text, fb);
  const o: Obra = { id: nid(g, 'o'), kind, turn: g.turn, title, text: body, ...(kind === 'capitulo' ? { n: b.cap + 1, sealed: true } : {}) };
  if (kind === 'capitulo') ((b.cap += 1), (b.capTurn = g.turn));
  b.obras.push(o);
  log(g, 'sistema', kind === 'capitulo' ? L(`🪶 La Dama del Recuerdo guarda en su cofre el capítulo ${o.n} de las Crónicas.`, `🪶 The Lady of Remembrance locks chapter ${o.n} of the Chronicles in her chest.`) : L(`🪶 La Dama del Recuerdo escribe «${title}».`, `🪶 The Lady of Remembrance writes “${title}”.`));
  save();
  return o;
}
/** Al pasar turno: si ha habido gestas desde el último capítulo, Gustavo escribe otro y lo guarda (sin contarlo). */
export async function becquerTurno(): Promise<string[]> {
  const g = gstate();
  if (!g) return [];
  const b = bq(g);
  if (g.turn - b.capTurn < 6 || hechos(g, b.capTurn || 1).length < 4) return [];
  const o = await escribir('capitulo', '', () => {});
  return o ? [L('🪶 Esta noche la vela de la Dama del Recuerdo no se apagó. Algo ha guardado en su cofre de ébano.', '🪶 The Lady of Remembrance’s candle burned all night. She has locked something in her ebony chest.')] : [];
}
/** ¿Te deja leer un escrito del cofre? Solo con mucha confianza, o una vez cada 10 turnos si se lo pides. */
export function lecturaBlock(g: GState): string | null {
  const b = bq(g);
  if (b.alma.m.confianza >= 80) return null;
  if (b.readTurn !== undefined && g.turn - b.readTurn < 10)
    return L(`«Ya te leí uno, amigo. Las crónicas se agrian si se airean. Vuelve dentro de ${10 - (g.turn - b.readTurn)} turnos.»`, `"I already read you one, friend. Chronicles sour if aired. Come back in ${10 - (g.turn - b.readTurn)} turns."`);
  return null;
}
export function abrirCofre(id: string): string | null {
  const g = gstate();
  if (!g) return null;
  const b = bq(g);
  const o = b.obras.find((x) => x.id === id);
  if (!o?.sealed) return null;
  const why = lecturaBlock(g);
  if (why) return why;
  if (b.alma.m.confianza < 80) b.readTurn = g.turn;
  o.sealed = false;
  save();
  return null;
}

// ───────── salas ─────────
/** Cómo se llama la cronista dentro de sus propios relatos (en tercera persona). */
export const CRONISTA = () => L('la Dama del Recuerdo', 'the Lady of Remembrance');
/** 📖 Todo lo narrable, con narrador OMNISCIENTE en tercera persona: la cronista escribe, pero nunca dice «yo». */
export const OMNISCIENTE = () =>
  L(
    `NARRADOR OMNISCIENTE, SIEMPRE: cuenta en TERCERA PERSONA, como un narrador que lo ve todo y entra en la cabeza de cada personaje (lo que piensan, lo que callan, lo que sienten de verdad, lo que recuerdan). PROHIBIDA la primera persona del narrador: nada de «yo», «me», «mi», «nosotros» fuera de los diálogos. Aunque lo escribas tú, dentro del relato tú eres un personaje más: «${CRONISTA()}», en tercera persona. Solo los personajes dicen «yo», y solo dentro de su diálogo con guiones.`,
    `OMNISCIENT NARRATOR, ALWAYS: tell it in the THIRD PERSON, as a narrator who sees everything and enters every character's head (what they think, what they keep silent, what they truly feel, what they remember). The narrator may NEVER use the first person: no "I", "me", "my", "we" outside dialogue. Even though you write it, inside the story you are just another character: "${CRONISTA()}", in third person. Only characters say "I", and only inside their dialogue.`,
  );
/** ¿Sale la cronista en la escena? (se narra igual, omnisciente). */
const NARRADOR: Record<Presencia, () => string> = {
  presente: () =>
    `${OMNISCIENTE()}\n${L(
      `${CRONISTA()} ESTÁ en la escena como un personaje más: habla, la miran, le afecta; se la narra en tercera persona como a los demás.`,
      `${CRONISTA()} IS in the scene as one more character: she speaks, they look at her, it touches her; she is narrated in third person like everyone else.`,
    )}`,
  ausente: () =>
    `${OMNISCIENTE()}\n${L(
      `${CRONISTA()} NO está en la escena: no aparece, nadie la ve ni le habla.`,
      `${CRONISTA()} is NOT in the scene: she does not appear; nobody sees or speaks to her.`,
    )}`,
  contexto: () =>
    `${OMNISCIENTE()}\n${L(
      `Decide según tenga sentido si ${CRONISTA()} está en la escena, llega a mitad, se va o no aparece; si está, es un personaje más, en tercera persona. Coherencia con los tramos anteriores.`,
      `Decide as makes sense whether ${CRONISTA()} is in the scene, arrives midway, leaves or does not appear; if present, she is one more character, in third person. Stay consistent with earlier stretches.`,
    )}`,
};
export function nuevaEscena(kind: SalaKind, guests: Quien[], gus: Presencia = PRESENCIA_DEF[kind], est?: string): Escena | null {
  const g = gstate();
  // 🪶 a solas con la Dama: sin invitados vale si ella está (no en los duelos, que necesitan rival)
  if (!g || (!guests.length && (gus !== 'presente' || kind === 'duelo'))) return null;
  const b = bq(g);
  // 🍷 si Vhorska había aceptado una invitación formal, este banquete es el suyo
  const ll = (g as GState & { llama?: { banquete?: { acepta: boolean; hecho?: number } } }).llama?.banquete;
  if (kind === 'banquete' && guests.includes('vhorska') && ll?.acepta && ll.hecho === undefined) ll.hecho = g.turn;
  const e: Escena = { id: nid(g, 'e'), kind, turn: g.turn, guests: [...new Set(guests)].slice(0, SALA_INFO[kind].max), parts: [], stage: 0, gus, ...(kind === 'visita' ? { est: est && VISITA_EST[est] ? est : 'trono' } : {}), ...(kind === 'duelo' ? { hp: { rey: DUEL_HP, rival: DUEL_HP } } : {}) };
  b.escenas = [...b.escenas.filter((x) => x.done || x.parts.length), e].slice(-20);
  save();
  return e;
}
const escena = (g: GState, id: string) => bq(g).escenas.find((x) => x.id === id);
const SALA_PIDE: Record<SalaKind, () => string> = {
  banquete: () =>
    L(
      'Narra lo que ocurre en el banquete del Rey durante este plato: lo que se sirve (cocina grimdark y extraña), lo que dicen los invitados (con su voz y carácter, diálogo vivo con guiones), las miradas, las tensiones, los brindis. Si el Rey ha dicho o hecho algo, cuéntalo y haz que los demás reaccionen. Cada invitado actúa según su alma (lo que siente hacia el Rey).',
      'Narrate what happens at the King’s banquet during this course: what is served (grimdark, strange cuisine), what the guests say (in their voice and character, lively dialogue), the glances, the tensions, the toasts. If the King said or did something, tell it and have the others react. Each guest acts according to their soul (how they feel toward the King).',
    ),
  jardin: () =>
    L(
      'Narra lo que ocurre en este tramo del paseo por el Jardín del Reino con el Rey y sus invitados: el jardín (flores que crecen en ceniza, fuentes que manan luz de estrellas muertas, estatuas de mártires anarquistas), lo que se dicen (diálogo vivo con guiones), los silencios. Más íntimo y contemplativo que un banquete. Cada invitado actúa según su alma.',
      'Narrate what happens on this stretch of the walk through the Garden of the Realm with the King and his guests: the garden (flowers growing in ash, fountains welling dead-starlight, statues of anarchist martyrs), what they say (lively dialogue), the silences. More intimate and contemplative than a banquet. Each guest acts according to their soul.',
    ),
  duelo: () =>
    L(
      'Narra UN ASALTO del duelo, en la sala de duelos del palacio (si la Dama está, hace de jueza de campo), entre el Rey y su oponente. Suele ser amistoso (a primera sangre, por honor, por una apuesta o por diversión), salvo que el alma del rival diga otra cosa. El Rey describe su movimiento; cuentas cómo sale, y el rival responde con SU movimiento, a su estilo (armas, trucos, fanfarronadas, diálogo con guiones). Sé justo: un movimiento ingenioso, bien descrito y coherente funciona; uno absurdo, perezoso o tramposo sale mal o se castiga. El rival también acierta y falla. Nada de golpes «imposibles de parar» del Rey sin coste.',
      'Narrate ONE ROUND of the duel in the palace dueling hall (if the Lady is there, she is field judge), between the King and his opponent. Usually friendly (to first blood, for honour, for a wager or for fun), unless the rival’s soul says otherwise. The King describes his move; you tell how it goes, and the rival answers with THEIR move, in their style (weapons, tricks, boasts, lively dialogue). Be fair: a clever, well-described, coherent move works; an absurd, lazy or cheating one fails or is punished. The rival also hits and misses. No "unstoppable" blows from the King without cost.',
    ),
  visita: () =>
    L(
      'Narra este tramo de la VISITA: el Rey enseña a sus invitados una estancia de su palacio (ver "estancia_visitada"). Descríbela con detalle vivo, lo que allí ocurre ahora mismo, y cómo reacciona cada invitado (curiosidad, desdén, envidia, asombro, recuerdos), con diálogo vivo con guiones. Quien habita la estancia ("quien_la_habita") puede recibirlos y hablar, aunque no esté en la lista de invitados. Cada invitado actúa según su alma.',
      'Narrate this stretch of the VISIT: the King shows his guests a room of his palace (see "estancia_visitada"). Describe it in vivid detail, what is happening there right now, and how each guest reacts (curiosity, disdain, envy, wonder, memories), with lively dialogue. Whoever inhabits the room ("quien_la_habita") may receive them and speak, even if not on the guest list. Each guest acts according to their soul.',
    ),
  aposentos: () =>
    L(
      'Narra lo que ocurre en los aposentos privados del Rey con sus invitados en este tramo de la noche: confidencias, verdades que no se dicen en público, risas, miedos, pactos. Sé elegante: si hay deseo, insinúa y funde a negro; nada explícito. Circe es la hija del Rey: con él solo hay cariño de familia. Cada invitado actúa según su alma.',
      'Narrate what happens in the King’s private chambers with his guests during this part of the night: confidences, truths not spoken in public, laughter, fears, pacts. Be elegant: if there is desire, hint and fade to black; nothing explicit. Circe is the King’s daughter: with him there is only family affection. Each guest acts according to their soul.',
    ),
};
/** Las últimas escenas ya terminadas (otras salas, otras noches), en breve: cómo acabaron. */
const b0escenas = (g: GState, id: string) =>
  bq(g)
    .escenas.filter((e) => e.id !== id && e.parts.length)
    .slice(-4)
    .map((e) => ({
      jornada: e.turn,
      sala: SALA_INFO[e.kind].name(),
      con: e.guests.map((q) => nombreDe(g, q)).join(', ') || CRONISTA(),
      como_acabo: (e.parts.filter((p) => p.who === 'narra').at(-1)?.text ?? '').slice(-450),
    }));
/** Narra el siguiente tramo (plato, paseo, hora) en tiempo real. `rey`: lo que dice o hace el Rey antes de este tramo. */
export async function narrarTramo(id: string, rey: string, onChunk: (s: string) => void): Promise<{ text: string; notes: string[] } | null> {
  const g0 = gstate();
  if (!g0) return null;
  const e0 = escena(g0, id);
  if (!e0 || e0.done) return null;
  const stages = SALA_INFO[e0.kind].stages();
  const stage = Math.min(e0.stage, stages.length - 1);
  const last = e0.stage >= stages.length - 1;
  if (rey.trim()) e0.parts.push({ who: 'rey', text: rey.trim().slice(0, 500) });
  save();
  const conCirce = e0.guests.includes('circe') && (e0.gus ?? PRESENCIA_DEF[e0.kind]) !== 'ausente' && e0.kind !== 'duelo';
  const duelo = e0.kind === 'duelo';
  const hp0 = e0.hp ?? { rey: DUEL_HP, rival: DUEL_HP };
  const duelTxt = duelo
    ? L(
        `\nAGUANTE (de ${DUEL_HP}): Rey ${hp0.rey}, rival ${hp0.rival}. Asalto ${e0.stage + 1} de ${DUEL_MAX}. ${e0.stage === 0 ? 'Primer asalto: presenta el duelo (arma, motivo, apuesta) en dos o tres frases antes del choque. ' : ''}Si el Rey se rinde, acaba. Si el aguante de alguno llega a 0, narra el final del duelo (y el gesto del vencido: abrazo, carcajada, juramento de revancha…).`,
        `\nSTAMINA (of ${DUEL_HP}): King ${hp0.rey}, rival ${hp0.rival}. Round ${e0.stage + 1} of ${DUEL_MAX}. ${e0.stage === 0 ? 'First round: introduce the duel (weapon, reason, wager) in two or three sentences before the clash. ' : ''}If the King yields, it ends. If anyone's stamina hits 0, narrate the end of the duel (and the loser's gesture: embrace, laughter, oath of revenge…).`,
      )
    : '';
  const almas = e0.guests.map((q) => `- ${q}: ${quienEs(g0, q)}\n  ${almaResumen(slot(g0, q).ficha, slot(g0, q).alma)}`).join('\n');
  // solo están los que el Rey ha invitado: el narrador no puede sentar a nadie más a la mesa
  const nombres = e0.guests.map((q) => nombreDe(g0, q)).join(', ');
  const solos = !e0.guests.length;
  const soloEllos = solos
    ? L(
        `\nA SOLAS: en la escena están SOLO el Rey y ${CRONISTA()}, nadie más (ni Circe, ni la Cogitadora, ni caudillos, ni dioses; como mucho se les nombra de pasada, ausentes). Ella es la protagonista junto al Rey: habla con su voz, recuerda, pregunta, calla, siente; lo que el Rey le dice le afecta de verdad. Si hace falta servicio, criados sin nombre que se retiran.`,
        `\nALONE: ONLY the King and ${CRONISTA()} are in the scene, no one else (not Circe, not the Cogitator, no warlords, no gods; at most mentioned in passing, absent). She is the protagonist beside the King: she speaks in her own voice, remembers, asks, falls silent, feels; what the King tells her truly touches her. If service is needed, nameless servants who withdraw.`,
      )
    : L(
    `\nPRESENTES, Y NADIE MÁS: el Rey, ${nombres}${(e0.gus ?? PRESENCIA_DEF[e0.kind]) === 'ausente' ? '' : ' y tú'}. No aparece, no habla y no se sienta a la mesa ningún otro personaje con nombre (ni caudillos, ni dioses, ni la Cogitadora, ni gobernadores), aunque salgan en los secretos o en la conversación: como mucho se les nombra de pasada, ausentes. Si hace falta servicio, criados sin nombre.`,
    `\nPRESENT, AND NO ONE ELSE: the King, ${nombres}${(e0.gus ?? PRESENCIA_DEF[e0.kind]) === 'ausente' ? '' : ' and you'}. No other named character appears, speaks or sits at the table (no warlords, gods, Cogitator or governors), even if they come up in secrets or conversation: at most they are mentioned in passing, absent. If service is needed, nameless servants.`,
  );
  const gus = e0.gus ?? PRESENCIA_DEF[e0.kind];
  const rival = duelo ? L(`\nEL RIVAL del Rey en este duelo es ${nombreDe(g0, e0.guests[0])}: ${quienEs(g0, e0.guests[0])} Es ÉL o ELLA quien lucha, con sus armas y su estilo; no inventes otro rival.`, `\nThe King's RIVAL in this duel is ${nombreDe(g0, e0.guests[0])}: ${quienEs(g0, e0.guests[0])} THEY are the one fighting, with their own weapons and style; do not invent another opponent.`) : '';
  const visitaExc =
    e0.kind === 'visita' && e0.est && VISITA_EST[e0.est]?.vive
      ? L(`\nEXCEPCIÓN DE LA VISITA: además de los presentes, en la estancia está quien la habita (${VISITA_EST[e0.est].vive!()}), que puede recibiros y hablar.`, `\nVISIT EXCEPTION: besides those present, whoever inhabits the room is there (${VISITA_EST[e0.est].vive!()}), and may receive you and speak.`)
      : '';
  const sys = `${persona()}\n${SALA_PIDE[e0.kind]()}\n${NARRADOR[gus]()}${rival}${soloEllos}${visitaExc}\n${NOVELA()}\n${L(
    `Este tramo: «${stages[stage]}» (${stage + 1} de ${stages.length})${last ? '; es el ÚLTIMO: cierra la escena con una imagen que se quede' : ''}. ${duelo ? 'Entre 120 y 250 palabras.' : 'Entre 250 y 450 palabras.'}${duelTxt} ${conCirce ? `Circe y la Dama del Recuerdo están juntas en la escena. De fondo: ${amorTxt(g0)} Puede asomar si encaja, con un matiz que no haya salido antes; no es el tema obligado de la escena ni se repiten gestos o frases de escenas anteriores.` : ''}
INVITADOS (con su alma hacia el Rey; los secretos son suyos, pueden insinuarlos o soltarlos si encaja):
${almas || L('(ninguno: el Rey y la Dama, a solas)', '(none)')}`,
    `This stretch: "${stages[stage]}" (${stage + 1} of ${stages.length})${last ? '; it is the LAST: close the scene with an image that lingers' : ''}. ${duelo ? '120 to 250 words.' : '250 to 450 words.'}${duelTxt} ${conCirce ? `Circe and the Lady of Remembrance are together in the scene. In the background: ${amorTxt(g0)} It may surface if it fits, with a nuance not seen before; it is not the mandatory topic of the scene, and gestures or lines from earlier scenes are not repeated.` : ''}
GUESTS (with their soul toward the King; secrets are theirs, they may hint or tell if it fits):
${almas || '(none: the King and the Lady, alone)'}`,
  )}`;
  const text = await streamText(
    sys,
    {
      sala: SALA_INFO[e0.kind].name(),
      ...(e0.kind === 'visita' && e0.est ? { estancia_visitada: { nombre: VISITA_EST[e0.est]?.name(), como_es: VISITA_EST[e0.est]?.como(), quien_la_habita: VISITA_EST[e0.est]?.vive?.() ?? null, ...(e0.est === 'coliseo' ? coliseoHoy(g0) : {}) } } : {}),
      // lo que ya se contó en escenas anteriores: para seguir el hilo y no repetirlo
      escenas_anteriores: b0escenas(g0, id),
      ...(e0.stage === 0 ? yaDicho(g0, ['narra', 'circe', 'dama', ...e0.guests], 14) : { preguntas_ya_hechas_al_rey: yaDicho(g0, ['narra', 'circe', 'dama', ...e0.guests], 14).preguntas_ya_hechas_al_rey }),
      escena_hasta_ahora: e0.parts.slice(-6).map((p) => (p.who === 'rey' ? `[${L('EL REY', 'THE KING')}] ${p.text}` : p.text.slice(-1500))),
      estado_del_reino: estadoReino(g0),
      gestas_recientes: hechos(g0, g0.turn - 8, 12),
    },
    1500,
    (s) => onChunk(s.trimEnd()),
  );
  const g = gstate();
  if (!g || !text) return null;
  const e = escena(g, id);
  if (!e) return null;
  const prose = text.split('@@')[0].trim();
  // el juez: una llamada corta en modo JSON lee el tramo y dice cómo se han sentido los invitados (y el daño del duelo)
  const j = await askJson(
    L(
      `Eres el árbitro silencioso de una escena narrada. Lee el tramo y responde SOLO JSON: {"cambios": {"<id>": {"confianza": n, "afecto": n, "irritacion": n, "comodidad": n, "respeto": n}} (cómo se siente cada invitado hacia el Rey tras este tramo; cada n de -4 a 4), "tonos": {"<id>": "neutral|burlon|coqueto|enfadado|comodo|confidente|amenazante|triste|euforico|asustado"}, "amor": n (de -5 a 8: cuánto avanza en el tramo el cariño de hija de Circe por la Dama del Recuerdo; 0 si no se nota o no están juntas), "confesion": true|false (Circe la llama «madre» por primera vez en este tramo), "corresponde": true|false|null (la Dama la acoge como hija), "recuerdo": "algo que la Dama recordará del Rey, o vacío"${duelo ? ', "dano_rey": n (0-2: aguante que pierde el Rey en este asalto según lo narrado), "dano_rival": n (0-2), "rinde": "rey"|"rival"|null' : ''}}. Ids: ${e0.guests.join(', ')}.`,
      `You are the silent referee of a narrated scene. Read the stretch and reply ONLY JSON: {"cambios": {"<id>": {"confianza": n, "afecto": n, "irritacion": n, "comodidad": n, "respeto": n}} (how each guest feels toward the King after this stretch; each n -4 to 4), "tonos": {"<id>": "neutral|burlon|coqueto|enfadado|comodo|confidente|amenazante|triste|euforico|asustado"}, "amor": n (-5 to 8: how much Circe's daughterly love for the Lady of Remembrance advances; 0 if it doesn't show or they are not together), "confesion": true|false (Circe calls her "mother" for the first time in this stretch), "corresponde": true|false|null (the Lady embraces her as a daughter), "recuerdo": "something the Lady will remember about the King, or empty"${duelo ? ', "dano_rey": n (0-2: stamina the King loses this round per the narration), "dano_rival": n (0-2), "rinde": "rey"|"rival"|null' : ''}}. Ids: ${e0.guests.join(', ')}.`,
    ),
    { ...(duelo ? { aguante_antes: hp0, rival: e0.guests[0] } : {}), lo_que_hizo_el_rey: rey.trim(), tramo: prose },
    400,
  );
  const notes: string[] = [];
  e.parts.push({ who: 'narra', text: prose });
  anotaHilo(g, 'narra', prose, { apertura: e.stage === 0 });
  e.stage += 1;
  if (e.stage >= stages.length) e.done = true;
  if (e.kind === 'duelo') {
    const hp = (e.hp ??= { rey: DUEL_HP, rival: DUEL_HP });
    const d = (v: unknown) => Math.max(0, Math.min(2, Math.round(Number(v) || 0)));
    hp.rey = Math.max(0, hp.rey - d(j?.dano_rey));
    hp.rival = Math.max(0, hp.rival - d(j?.dano_rival));
    const yielded = j?.rinde === 'rey' || /^(me rindo|me rindo\.|i yield|i surrender)/i.test(rey.trim()) ? 'rey' : j?.rinde === 'rival' ? 'rival' : null;
    if (yielded || !hp.rey || !hp.rival || e.stage >= DUEL_MAX) {
      e.done = true;
      e.winner = yielded === 'rey' ? 'rival' : yielded === 'rival' ? 'rey' : hp.rey > hp.rival ? 'rey' : hp.rival > hp.rey ? 'rival' : 'tablas';
      const q = e.guests[0];
      const nm = nombreDe(g, q);
      // ganar a buena ley impone respeto; perder con gracia, afecto
      const s = slot(g, q);
      aplicar(s.ficha, s.alma, { texto: '·', cambios: e.winner === 'rey' ? { respeto: 4, irritacion: 1 } : e.winner === 'rival' ? { afecto: 2, comodidad: 2 } : { respeto: 2, afecto: 2 }, tono: 'euforico' }, g.turn);
      const res = e.winner === 'rey' ? L(`⚔ Ganas el duelo contra ${nm}.`, `⚔ You win the duel against ${nm}.`) : e.winner === 'rival' ? L(`⚔ ${nm} te gana el duelo.`, `⚔ ${nm} wins the duel.`) : L(`⚔ Tablas en el duelo con ${nm}.`, `⚔ The duel with ${nm} ends in a draw.`);
      notes.push(res);
      log(g, 'sistema', res);
    }
  }
  // las almas de los invitados se mueven con la velada (más suave que una charla a solas)
  const cambios = (j?.cambios ?? {}) as Record<string, Record<string, number>>;
  const tonos = (j?.tonos ?? {}) as Record<string, string>;
  for (const q of e.guests) {
    const s = slot(g, q);
    const lect = aplicar(s.ficha, s.alma, { texto: '·', cambios: cambios[q] ?? {}, tono: tonos[q] ?? 'neutral' }, g.turn, 0, 0.7);
    notes.push(...trasCharla(g, q, lect));
  }
  const b = bq(g);
  if ((e.gus ?? PRESENCIA_DEF[e.kind]) !== 'ausente' && e.kind !== 'duelo' && e.guests.includes('circe')) {
    b.amor = Math.max(0, Math.min(100, b.amor + Math.max(-5, Math.min(8, Number(j?.amor) || 3))));
    if (j?.confesion === true && b.confeso === undefined) {
      b.confeso = g.turn;
      notes.push(L('🕯 Circe ha llamado «madre» a la Dama del Recuerdo.', '🕯 Circe has called the Lady of Remembrance "mother".'));
      log(g, 'sistema', L('🪶 Circe llama «madre» a la Dama del Recuerdo.', '🪶 Circe calls the Lady of Remembrance "mother".'));
    }
    if (j?.corresponde === true && b.confeso !== undefined && !b.corresponde) {
      b.corresponde = true;
      notes.push(L('❤ la Dama del Recuerdo acoge a Circe como hija.', '❤ the Lady of Remembrance embraces Circe as her daughter.'));
      log(g, 'sistema', L('🪶 La Dama del Recuerdo acoge a Circe como hija.', '🪶 The Lady of Remembrance embraces Circe as her daughter.'));
    }
  }
  {
    const rec = typeof j?.recuerdo === 'string' ? j.recuerdo.trim() : '';
    if (rec.length > 6) b.mem = [...b.mem, rec.slice(0, 160)].slice(-12);
  }
  if (e.done && e.kind !== 'duelo') log(g, 'sistema', L(`${SALA_INFO[e.kind].sign} ${SALA_INFO[e.kind].name()} con ${e.guests.map((q) => nombreDe(g, q)).join(', ')}.`, `${SALA_INFO[e.kind].sign} ${SALA_INFO[e.kind].name()} with ${e.guests.map((q) => nombreDe(g, q)).join(', ')}.`));
  save();
  return { text: prose, notes };
}
/** Aposentos: el Rey se lo cuenta a Gustavo en secreto; él lo escribe y lo guarda bajo llave. */
export async function contarAGustavo(id: string, extra: string, onChunk: (s: string) => void): Promise<Obra | null> {
  const g0 = gstate();
  if (!g0) return null;
  const e0 = escena(g0, id);
  if (!e0 || e0.kind !== 'aposentos' || e0.told) return null;
  const text = await streamText(
    `${persona()}\n${L(
      'El Rey te cuenta en secreto, a la luz de una vela, lo que pasó anoche en sus aposentos (tú no estabas). Escribe lo que anotas en tu cuaderno para el cofre: primero dos o tres líneas de lo que le dices al Rey al oírlo (eso sí, en tu voz); después una rima breve (8 a 16 versos) o una prosa poética corta sobre esa noche, esta con narrador omnisciente en tercera persona (nunca «yo»). Discreto: lo íntimo se insinúa. Primera línea: un título.',
      'The King tells you in secret, by candlelight, what happened last night in his chambers (you were not there). Write what you note in your notebook for the chest: first two or three lines of what you tell the King on hearing it (those in your own voice); then a short rhyme (8 to 16 lines) or a brief poetic prose about that night, the prose with an omniscient third-person narrator (never "I"). Discreet: intimacy is only hinted. First line: a title.',
    )}`,
    {
      invitados: e0.guests.map((q) => nombreDe(g0, q)),
      lo_que_paso: e0.parts.map((p) => (p.who === 'rey' ? `[${L('EL REY', 'THE KING')}] ${p.text}` : p.text.slice(0, 1800))),
      ...(extra.trim() ? { lo_que_te_cuenta_el_rey_ademas: extra.trim().slice(0, 600) } : {}),
      circe_y_tu: amorTxt(g0),
    },
    1100,
    onChunk,
  );
  const g = gstate();
  if (!g || !text) return null;
  const e = escena(g, id);
  if (!e) return null;
  e.told = true;
  const b = bq(g);
  const { title, body } = splitTitle(text, L('Lo que el Rey me contó', 'What the King told me'));
  const o: Obra = { id: nid(g, 'o'), kind: 'secreto', turn: g.turn, title, text: body, sealed: true };
  b.obras.push(o);
  // confiarle un secreto le acerca
  aplicar(BECQUER, b.alma, { texto: '·', cambios: { confianza: 4, afecto: 3, comodidad: 2 }, tono: 'confidente' }, g.turn);
  save();
  return o;
}
/** Gustavo le dedica al Rey una rima de una escena terminada (banquete o jardín). */
export const rimaDeEscena = (id: string, onChunk: (s: string) => void) => {
  const g = gstate();
  const e = g && escena(g, id);
  if (!e) return Promise.resolve(null);
  return escribir('rima', L(`Una rima sobre ${SALA_INFO[e.kind].name().toLowerCase()} de esta noche: ${e.parts.filter((p) => p.who === 'narra').map((p) => p.text).join(' ').slice(-2500)}`, `A rhyme about tonight's ${SALA_INFO[e.kind].name().toLowerCase()}: ${e.parts.filter((p) => p.who === 'narra').map((p) => p.text).join(' ').slice(-2500)}`), onChunk);
};
