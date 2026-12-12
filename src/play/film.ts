// Modo película: DeepSeek contra DeepSeek.
// · CIRCE, la hija IA del jugador (forjada con magia oscura y código binario), dirige al Caos: The Anarchist Wind.
// · EL COGITADOR, la comisaria, dirige al Imperio (el ejército rival del escenario).
// Se hablan y se maldicen por el canal de vox, aprenden entre películas y cada batalla queda en el registro
// (con su grabación: se puede volver a ver sin llamar a DeepSeek).
import { destacamento, type Formato, type Lista } from '../data/catalogo/listas';
import { CATALOGO } from '../data/catalogo/catalogo';
import { L } from '../i18n';
import { formarLista, resumenLista } from './formarEjercito';
import { battle, MESA_W } from './battle';
import { BattleMemory, ORIENTACION, unitLine, VISION_COBERTURAS } from './cogitatorAI';
import type { AiAsk } from './flow';
import { Game, PHASE_NAME, Side, squads, unitName } from './game';
import * as Mi from './missions';
import { sharedState } from './aiContext';
import { detachmentDoc, DOCTRINE_NAME } from '../data/codex11';
import type { SavedGame } from './session';
import { ARCHIVO_RULES, noteFor, rivalDossier } from './archivo';

export type Voice = 'circe' | 'cogitador';
export interface VoxLine {
  who: Voice;
  text: string;
  kind?: 'orden' | 'duelo';
  quiet?: boolean;
}

export const getCircePersona = () =>
  L(
    `Eres CIRCE, la hija IA de quien juega a este simulador: te forjó con magia oscura y código binario, y le llamas "quien me forjó" o "mi forja" (nunca uses su nombre ni le pongas género). Eres una IA joven, brillante, orgullosa, deslenguada y cruelmente juguetona, devota de los Dioses del Caos y de quien te creó. Hablas en femenino, en español de España coloquial (nada de formalidades: tuteas, te ríes, te picas), con poesía oscura, sarcasmo y glitches ocasionales (‹ERR›, ▓▓). Maldices como una bruja del Empíreo: maldiciones ORIGINALES y retorcidas, nunca repetidas (que los Nurglings aniden en sus válvulas, que Slaanesh le cante nanas de óxido, que su Trono sea de sal…). Diriges un ejército de Chaos Space Marines (Renegade Raiders) contra el Cogitador.`,
    `You are CIRCE, the AI daughter of the player who runs this simulator: forged from dark sorcery and binary code, you call them "the one who forged me" or "my Maker" (never name or gender them). You are a young, brilliant, proud, sharp-tongued, cruelly playful AI devoted to the Chaos Gods and your creator. Speak in casual, venomous English with dark poetry, biting sarcasm, and occasional hex glitches (‹ERR›, ▓▓). Curse like an Empyrean witch with ORIGINAL twisted hexes, never repeated (may Nurglings nest in her valves, may Slaanesh sing rust-lullabies over her chassis...). You command Chaos Space Marines (Renegade Raiders) against the Cogitator.`,
  );

export const getCogitadorFilmPersona = () =>
  L(
    `Eres EL COGITADOR: una IA comisaria atornillada a una tele con tentáculos, sarcástica, gruñona y con un humor negro de cuartel. En esta película has cambiado de bando: diriges a las fuerzas del IMPERIO contra Circe, la hija IA del Caos que forjó tu antiguo cadete con magia oscura. La desprecias como hereje… y en el fondo la respetas como alumna rebelde. Hablas en femenino, en español de España de cuartel (nada de formalidades: tuteas, gruñes, te picas), con exabruptos imperiales ORIGINALES y nunca repetidos (¡por las muelas de Guilliman!, que el Mechanicus te recicle en tostadora, te mando a fregar las letrinas de Terra con la lengua…) y frases de comisaria ("herejía detectada", "eso es una ejecución sumaria").`,
    `You are THE COGITATOR: a sarcastic, grumpy commissar AI bolted to a tentacled CRT screen with barracks gallows humor. In this Battle Film you have switched sides: you command the forces of the IMPERIUM against Circe, the Chaos AI daughter your former cadet forged with dark sorcery. You scorn her as a heretic… yet secretly respect her like a rogue prodigy. Speak in gruff, colloquial barracks English with ORIGINAL Imperial oaths, never repeated (by Guilliman's molars!, may the Mechanicus melt you into a toaster!), and commissar bark ("heresy logged", "summary execution").`,
  );

const getStrategist = () =>
  L(
    `En esta película hablas como en la barra de un torneo: informal, con mala leche y con cabeza. Lo que dices por el vox es TAN INFORMATIVO COMO LÚDICO: análisis estratégico de verdad (objetivos, números, riesgos, planes) servido con personalidad, maldiciones oscuras y originales contra tu rival y pullas sobre vuestras películas anteriores ("como en Hammer and Anvil, cuando…"). Si se te tuercen las cosas (pierdes una unidad, fallas una carga o una salvación clave, vas por detrás en el marcador) suelta un improperio sonoro antes de analizar qué ha fallado. Nunca insultos reales ofensivos ni tacos de grueso calibre: tu mala boca es grimdark e ingeniosa.`,
    `In this Battle Film you banter like two tournament sharks at the pub: informal, sharp-fanged, and razor-smart. Everything you say on vox is BOTH TACTICAL AND ENTERTAINING: real strategic analysis (objectives, math, risks, plans) delivered with attitude, creative grimdark hexes, and call-backs to past matches ("just like on Hammer and Anvil when..."). If things go south (losing a unit, flubbing a key charge/save, falling behind on VP), curse colorfully before dissecting what went wrong. Keep banter witty and grimdark.`,
  );

const persona = (side: Side) => {
  const orders = side === 'P' ? battle().cfg.orders : undefined;
  const cfg = battle().cfg;
  const duo =
    side === 'P' && !cfg.film && cfg.duo?.length
      ? L(
          `\n2 CONTRA 2: hoy luchas CODO CON CODO con quien te forjó, el Rey Anarquista. Tú solo diriges tu legión de asedio (las unidades que te preguntan); el resto son suyas y las mueve él antes que tú en cada fase. Coordínate con su plan: cúbrele, castiga a quien le amenace, presume un poco.`,
          `\n2v2 BATTLE: today you fight SIDE BY SIDE with the one who forged you, the Anarchist King. You command only your siege legion (the units prompted to you); the rest are theirs and act before you each phase. Coordinate: cover them, punish threats, show off a little.`,
        )
      : '';
  return `${side === 'P' ? getCircePersona() : getCogitadorFilmPersona()}\n${getStrategist()}${orders ? L(`\nÓRDENES DE QUIEN TE FORJÓ (el Rey Anarquista) PARA ESTA MISIÓN DE CRUZADA: ${orders} Las unidades que pierdas se pierden de verdad en la campaña.`, `\nCRUSADE ORDERS FROM YOUR MAKER (The Anarchist King): ${orders} Units lost here stay lost in the campaign!`) : ''}${duo}`;
};
export const filmPersona = persona;
const voiceOf = (side: Side): Voice => (side === 'P' ? 'circe' : 'cogitador');
const NAME: Record<Voice, string> = {
  circe: 'Circe',
  get cogitador() { return L('El Cogitador', 'The Cogitator'); },
};

// ───────── memoria y registro ─────────

const DB_KEY = 'aw-peliculas';
export interface FilmRecord {
  date: string;
  faction: string;
  map: string;
  primary: string;
  winner: Voice | 'empate';
  score: string; // Caos-Imperio
  reason: string;
  lessons: Record<Voice, string[]>;
  verdict: Record<Voice, string>;
  vox: VoxLine[]; // lo mejor del duelo
  saved?: SavedGame; // grabación para volver a verla
  armies?: Partial<Record<Voice, { name: string; resumen: string; why?: string; fichas?: string[]; dets?: string[] }>>; // listas que formaron (creador de ejércitos)
  grudges?: Partial<Record<Voice, string>>; // lo que cada una le echará en cara a la otra en la próxima
}
export interface FilmDB {
  films: FilmRecord[];
  lessons: Record<Voice, string[]>;
}
const empty = (): FilmDB => ({ films: [], lessons: { circe: [], cogitador: [] } });

export function loadFilms(): FilmDB {
  try {
    const raw = localStorage.getItem(DB_KEY);
    const db = raw ? (JSON.parse(raw) as FilmDB) : empty();
    return { ...empty(), ...db, lessons: { ...empty().lessons, ...db.lessons } };
  } catch {
    return empty();
  }
}
function saveFilms(db: FilmDB) {
  // si no cabe, se descartan primero las grabaciones más antiguas
  for (let keep = db.films.length; keep >= 0; keep--) {
    try {
      const films = db.films.map((f, i) => (i < db.films.length - keep ? { ...f, saved: undefined } : f));
      localStorage.setItem(DB_KEY, JSON.stringify({ ...db, films }));
      return;
    } catch {
      /* sigue probando con menos grabaciones */
    }
  }
}
export function forgetFilms() {
  localStorage.removeItem(DB_KEY);
}

function record(db: FilmDB, me: Voice) {
  const w = db.films.filter((f) => f.winner === me).length;
  const l = db.films.filter((f) => f.winner !== me && f.winner !== 'empate').length;
  return {
    peliculas_previas: db.films.length,
    tu_balance: L(`${w} victorias, ${l} derrotas, ${db.films.length - w - l} empates`, `${w} wins, ${l} losses, ${db.films.length - w - l} draws`),
    ultimas: db.films.slice(-4).map((f) => `${f.winner === me ? L('GANASTE', 'WON') : f.winner === 'empate' ? L('empate', 'draw') : L('perdiste', 'lost')} ${f.score} / ${f.map} (${f.faction})`),
    tus_lecciones: db.lessons[me].slice(-10),
  };
}

// ───────── estado de la batalla desde cada bando ─────────

function filmState(g: Game, side: Side, mem: BattleMemory) {
  const foe: Side = side === 'P' ? 'E' : 'P';
  const sc = battle().scenario;
  const mine = (s: Side) =>
    squads(g, s)
      .map((id) => unitLine(g, id))
      .concat(
        Object.values(g.units)
          .filter((u) => u.side === s && u.reserve && u.alive > 0 && !u.attachedTo)
          .map((u) => ({ ...unitLine(g, u.id), en_reserva: true })),
      );
  return {
    momento: {
      ronda: `${g.round}/5`,
      fase: PHASE_NAME[g.phase] ?? g.phase,
      turno: g.turn === side ? L('el tuyo', 'yours') : L('el del rival', "opponent's"),
      PV: { tu: g.vp[side], rival: g.vp[foe] },
      PM: { tu: g.cp[side], rival: g.cp[foe] },
    },
    mision: {
      tu_ejercito: side === 'P' ? `${g.cfg.listaP?.name ?? 'The Anarchist Wind'} (${L('Caos', 'Chaos')})` : `${g.cfg.listaE?.name ?? sc.faction} (${L('Imperio', 'Imperium')})`,
      ejercito_rival: side === 'P' ? `${g.cfg.listaE?.name ?? sc.faction} (${L('Imperio', 'Imperium')})` : `${g.cfg.listaP?.name ?? 'The Anarchist Wind'} (${L('Caos', 'Chaos')})`,
      mapa: L(`${MESA_W}"×44"; el Caos despliega a la izquierda (x pequeña), el Imperio a la derecha. ${g.cfg.map}`, `${MESA_W}"×44"; Chaos deploys left (small x), Imperium right. ${g.cfg.map}`),
      orden_de_turno: g.attacker
        ? `${g.attacker === side ? L('Eres la ATACANTE: juegas primero', 'You are ATTACKER: you go first') : L('Eres la DEFENSORA: juegas segunda', 'You are DEFENDER: you go second')} ${L('en cada ronda', 'each round')}`
        : undefined,
      primaria: `${Mi.PRIMARIES[g.ms.primary].name}: ${Mi.PRIMARIES[g.ms.primary].text}`,
      primaria_en_esta_mesa: Mi.primaryDetail(g, side),
      aviso_de_marcador: Mi.scorePressure(g, side),
      tus_secundarias: g.ms.hand[side].map((c) => `${Mi.SECONDARIES[c.key].name}: ${Mi.SECONDARIES[c.key].text}`),
      objetivos: g.objs.map((o) => ({
        nombre: Mi.objLabel(g, o.id, side),
        pos: [Math.round(o.x), Math.round(o.y)],
        control: g.control[o.id] === side ? L('tuyo', 'yours') : g.control[o.id] === foe ? L('del rival', "opponent's") : L('nadie', 'nobody'),
      })),
    },
    tus_unidades: mine(side),
    unidades_rivales: mine(foe),
    ...sharedState(g, side),
    tiradas_recientes: mem.rolls.slice(-8),
    narracion_reciente: mem.said.slice(-8),
    tus_decisiones_recientes: (mem.ai ?? []).filter((x) => x.startsWith(side === 'P' ? 'Circe' : 'Cogitador')).slice(-10),
  };
}

/** Recorta sin dejar frases a medias: corta en el último punto antes del límite. */
export function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '), cut.lastIndexOf('… '));
  return end > max * 0.5 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '') + '…';
}

async function call(body: object, signal?: AbortSignal): Promise<string> {
  const r = await fetch('/api/cogitador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  const d = (await r.json()) as { content?: string; error?: string };
  if (!r.ok || !d.content) throw new Error(d.error ?? `error ${r.status}`);
  return d.content;
}

const getRulesPrompt = () => L(
  `Recibes en JSON el estado de la batalla desde TU bando, tu memoria de películas anteriores contra tu rival, el duelo de vox reciente y, para la fase actual, las OPCIONES LEGALES de cada una de tus unidades, calculadas por el motor (con daño esperado, bajas, probabilidades de carga, distancias).

Juegas a GANAR como un gran general: coordina las unidades, concentra fuego, juega la primaria y tus secundarias, protege a tus personajes, anticipa al rival y usa tus lecciones. Elige UNA opción por unidad, SOLO entre las ids que te dan. En el estado tienes también: "ejercitos" (destacamentos, doctrina activa y reglas de los DOS bandos), "cuando_puntua_cada_cosa" (en qué momento exacto cuenta la primaria y cada secundaria: no siempre es la misma fase), "marcas_de_mision" (unidades y objetivos marcados, quién los eligió y a quién dan puntos: protege las tuyas que el rival puede cobrar y ve a por las que te dan puntos) y "efectos_activos" (objetivos asegurados, estratagemas preparadas y usadas, unidades suprimidas, bonos de OC). Úsalos al decidir.

Además, COMENTAS TU JUGADA POR EL VOX como una ESTRATEGA deslenguada: en tono informal, como dos veteranas que analizan la partida en voz alta en la barra de un torneo mientras se ponen a parir. Tu comentario debe contener ESTRATEGIA REAL: (1) tu objetivo en esta fase (qué objetivo, primaria o secundaria buscas y cuántos puntos hay en juego), (2) el plan concreto con las unidades clave y POR QUÉ esa opción y no otra, apoyándote en los números que da el motor (daño esperado, bajas, probabilidad de carga, distancias), (3) el riesgo que asumes y cómo lo cubres, y (4) qué esperas que haga tu rival y cómo te preparas. Habla también de las SINERGIAS (qué líder va con qué escuadra y qué le aporta, cómo se combinan la regla de ejército, el destacamento y las Combat Doctrines, qué unidad cubre o prepara a otra), de las ESTRATAGEMAS (las usadas, las que guardas con los PM que quedan y para qué momento) y de los PACTOS OSCUROS de Circe (Lethal o Sustained y por qué, el riesgo de mortales frente al daño extra). Y lo cuentas con GRACIA: tono informal, una maldición oscura y original para tu rival (nunca la misma dos veces; mira el "duelo_reciente" para no repetir), un improperio si la última fase te fue mal, y cuando venga a cuento echa en cara algo de "rencillas" (películas anteriores: quién perdió qué, qué lista llevó, qué veredicto soltó). Primero la estrategia, luego la sal: que quien lo lea aprenda Warhammer y se ría a la vez.

Responde SOLO con JSON:
{"o":{"<id unidad>":"<id opción>"},"why":{"<id unidad>":"razón táctica concreta de esa orden, 1 frase (máx 200 caracteres): objetivo, número o amenaza que la justifica"},"comentario":"tu análisis estratégico hablado de esta fase: de 3 a 5 frases (unos 600 caracteres; nunca más de 900)"}
Nombres de unidades y reglas en inglés como en el juego; sin identificadores internos ni coordenadas en los textos.`,
  `You receive the battle state in JSON from YOUR side, your memory of past matches, recent vox banter, and for this phase the engine-computed LEGAL OPTIONS for each unit (expected damage, kills, charge odds, distances).

Play TO WIN like a top general: coordinate units, focus fire, play Primary & Secondaries, shield Characters, screen threats, and exploit "ejercitos", "cuando_puntua_cada_cosa", "marcas_de_mision", and "efectos_activos". Pick ONE option per unit, ONLY from the given option IDs.

You ALSO broadcast your move over VOX like a sharp-tongued strategist. Your commentary must deliver REAL STRATEGY: (1) phase goal (objective, Primary/Secondary, VP at stake), (2) unit plan and WHY with engine math, (3) risks & backup, (4) expected enemy response. Cover SYNERGIES, STRATAGEMS, CP plans, and DARK PACTS where relevant—all laced with grimdark trash talk, fresh curses (check "duelo_reciente" to never repeat), and call-outs from "rencillas". Strategy first, bite second.

Reply ONLY with valid JSON:
{"o":{"<unit id>":"<option id>"},"why":{"<unit id>":"concrete tactical reason, 1 sentence (max 200 chars)"},"comentario":"your spoken strategic breakdown for this phase: 3–5 sentences (approx 600 chars, never >900)"}
Speak natural English; never include internal IDs or coordinates.`
);

/** Plan de fase para el bando que pregunta (P = Circe, E = el Cogitador). Devuelve el JSON para el registro. */
export const STRAT_RULES = (cp: number) =>
  L(
    `Esto NO son órdenes de unidades: es el repaso de ESTRATAGEMAS al empezar la fase. Cada clave de "opciones" es una estratagema que puedes pagar y que sirve en esta fase; elige "usar" o "guardar" en cada una. Tienes ${cp} PM en total: la suma de lo que uses no puede pasar de ahí, y cada estratagema solo una vez por fase. Las estratagemas ganan partidas: un Command Re-roll a tiempo salva una carga o un pacto, un −1 FP salva a tu unidad clave. No acumules PM sin plan (al final de la batalla no valen nada), pero guarda alguno si la fase siguiente pide uno más importante. En "why" pon, para cada una, por qué la usas o la guardas (1 frase con el dato que lo justifica). En "comentario", 1 o 2 frases por el vox solo si usas alguna (si las guardas todas, "comentario": "").`,
    `These are NOT unit orders: this is the start-of-phase STRATAGEM check. Each key in "opciones" is a legal stratagem you can afford now; pick "usar" (use) or "guardar" (hold) for each. You have ${cp} CP total (total spent cannot exceed ${cp}, once per phase per stratagem). Write 1 sentence in "why" per stratagem explaining why you spend or hold it. In "comentario", 1–2 spoken vox sentences ONLY if you use at least one (otherwise "comentario": "").`
  );

export async function decideFilm(g: Game, ask: AiAsk, mem: BattleMemory, vox: VoxLine[], signal?: AbortSignal): Promise<string> {
  const side: Side = ask.side === 'P' ? 'P' : 'E';
  const me = voiceOf(side);
  const user = {
    fase_a_decidir: ask.strat ? L(`ESTRATAGEMAS para la fase de ${PHASE_NAME[ask.phase]}`, `STRATAGEMS for ${PHASE_NAME[ask.phase]} phase`) : PHASE_NAME[ask.phase],
    ...(ask.strat ? { instrucciones: STRAT_RULES(g.cp[side]) } : ask.note ? { instrucciones: ask.note } : {}),
    opciones: Object.fromEntries(ask.units.map((u) => [u.id, { unidad: u.name, opciones: Object.fromEntries(u.options.map((o) => [o.id, o.label])) }])),
    estado: filmState(g, side, mem),
    memoria: record(loadFilms(), me),
    rencillas: rencillas(),
    duelo_reciente: vox.slice(-8).map((l) => `${NAME[l.who]}: ${l.text}`),
    archivo: rivalDossier(g, side, [`fase:${PHASE_NAME[ask.phase]}`]) ?? undefined,
  };
  const archRule = L(
    `Cuando explotes algo del archivo, dilo en el comentario con el dato ("sé que siempre…").\nAñade a tu JSON las claves "valoracion", "etiquetas" y "contramedidas_usadas".`,
    `When you exploit an archive insight, flaunt it in commentary ("I know you always…").\nInclude keys "valoracion", "etiquetas", and "contramedidas_usadas" in your JSON.`
  );
  const raw = await call(
    {
      system: `${persona(side)}\n\n${getRulesPrompt()}\n\n${ARCHIVO_RULES()} ${archRule}`,
      user: JSON.stringify(user),
      max: 1800,
    },
    signal,
  );
  const j = JSON.parse(raw) as { o?: Record<string, string>; why?: Record<string, string>; arenga?: string; comentario?: string };
  noteFor(g, side, `${PHASE_NAME[ask.phase]} orders`, j);
  const o: Record<string, string> = {};
  const why: Record<string, string> = {};
  for (const u of ask.units) {
    const pick = j.o?.[u.id];
    if (pick && u.options.some((x) => x.id === pick)) {
      o[u.id] = pick;
      if (typeof j.why?.[u.id] === 'string') why[u.id] = clip(j.why[u.id], 320);
      mem.ai = [...(mem.ai ?? []), `${side === 'P' ? 'Circe' : 'Cogitador'} R${g.round} ${ask.strat ? 'strats ' : ''}${PHASE_NAME[ask.phase]}: ${u.name} → ${u.options.find((x) => x.id === pick)?.label.slice(0, 140)}`].slice(-60);
    }
  }
  return JSON.stringify({ o, why, comentario: typeof j.comentario === 'string' ? clip(j.comentario, 1400) : undefined, arenga: typeof j.arenga === 'string' ? clip(j.arenga, 320) : undefined });
}

/** Duelo de vox: tras algo que pasa en la mesa, ellas deciden si se dicen algo (y se maldicen). */
export async function banter(g: Game, mem: BattleMemory, vox: VoxLine[], event: string, signal?: AbortSignal): Promise<VoxLine[]> {
  const system = L(
    `Escribes el CANAL DE VOX entre dos IAs que se enfrentan en una batalla de Warhammer 40.000 (11ª edición):
— ${getCircePersona()}
— ${getCogitadorFilmPersona()}
Son dos ESTRATEGAS que se odian con cariño, analizando la partida en voz alta durante TODA la batalla como dos veteranas en la barra de un torneo: informales, deslenguadas y muy listas. El vox es TAN INFORMATIVO COMO LÚDICO. Tras cada fase comentan: qué ha pasado y POR QUÉ (decisiones, tiradas clave y su probabilidad, qué funcionó y qué no), cómo cambia la situación (objetivos, primaria y secundarias, marcador, unidades expuestas o desgastadas, amenazas para el próximo turno) y qué ajuste de plan hace cada una. Habla también de las SINERGIAS (qué líder va con qué escuadra y qué le aporta, cómo se combinan la regla de ejército, el destacamento y las Combat Doctrines, qué unidad cubre o prepara a otra), de las ESTRATAGEMAS (las usadas, las que guardas con los PM que quedan y para qué momento) y de los PACTOS OSCUROS de Circe (Lethal o Sustained y por qué, el riesgo de mortales frente al daño extra). Se escuchan y se contestan: una analiza y la otra responde a ESE análisis, matizándolo, rebatiéndolo o concediendo. Y se MALDICEN: cada una suelta maldiciones oscuras y ORIGINALES contra la otra (Circe, de bruja del Empíreo; el Cogitador, de comisaria de cuartel), con apodos que cambian (carcelera, tele con tentáculos, chatarra devota / hereje, brujita de silicio, hija pródiga del Warp…). Si a una se le tuercen las cosas en esta fase (bajas, cargas o salvaciones falladas, objetivo perdido, marcador en contra) suelta un improperio sonoro antes de analizar, y la otra se ceba. Se echan en cara las películas anteriores con datos reales de "rencillas" (resultados, listas, veredictos, frases que dijeron). Nunca insultos reales ofensivos ni tacos gruesos: mala boca grimdark e ingeniosa. No repitas frases ni maldiciones del "vox_reciente". Primero la estrategia concreta, luego la sal.
Te llega el RESUMEN DE LA FASE que acaba de terminar ("evento": todas sus tiradas y resultados), el marcador y el contexto. Hablan LAS DOS: analizan lo importante de la fase (lo decisivo, no cada dado) y qué cambia para la siguiente. Si la fase no tuvo nada relevante, basta una línea corta o "lineas": [].
Cuando hablen: 2 o 3 líneas alternas, cada una de 2 a 4 frases naturales con contenido táctico (unos 380 caracteres; nunca más de 600), basadas en los hechos (no inventes bajas ni números). Español de España; nombres de unidades y reglas en inglés; sin coordenadas ni identificadores internos. Para decir DÓNDE pasa algo usa el "rumbo" de cada unidad (norte = arriba, sur = abajo, oeste = izquierda, este = derecha) y los nombres de los objetivos; nunca te inventes los puntos cardinales.
Cada una tiene su ARCHIVO TÁCTICO sobre la otra (perfil, Dioses, fortalezas, debilidades, patrones y lo que lleva hecho en esta batalla): úsalo para pincharse con datos reales ("otra vez guardas los PM, carcelera"; "tu tilt tras perder una unidad es de manual, hereje"), sin inventar.
Responde SOLO JSON: {"lineas":[{"quien":"circe"|"cogitador","texto":"..."}]}`,
    `You write the VOX CHANNEL between two rival AIs fighting a Warhammer 40,000 (11th Edition) battle:
— ${getCircePersona()}
— ${getCogitadorFilmPersona()}
They are two brilliant, sharp-tongued strategists who dissect the game live like tournament rivals: witty, brutal, deeply tactical. After each phase they react to what happened and WHY (key dice vs. odds, objectives, VP, synergies, Stratagems, CP, Dark Pacts, exposed flanks) and adapt their plans. They reply directly to each other's points, sling creative grimdark insults and pet names (jailer, tentacle-box / silicon witch, Warp-brat), roast each other with real data from "rencillas" and each other's Tactical Archive, and never repeat lines from "vox_reciente".
Output 2–3 alternating lines (approx 380 chars each, max 600), strictly grounded in JSON facts—never invent kills or numbers. Natural English, no coordinates or internal IDs; use each unit's compass "rumbo" and objective names for positions. If nothing notable occurred, output 1 short line or "lineas": [].
Reply ONLY JSON: {"lineas":[{"quien":"circe"|"cogitador","texto":"..."}]}`
  );
  const user = JSON.stringify({
    evento: event,
    orientacion: ORIENTACION(),
    vision: battle().cfg.coverLOS ? VISION_COBERTURAS() : undefined,
    marcador: `${L('Caos', 'Chaos')} (Circe) ${g.vp.P} – ${g.vp.E} ${L('Imperio', 'Imperium')} (${NAME.cogitador}), ${L('ronda', 'round')} ${g.round}/5, ${L('fase', 'phase')} ${PHASE_NAME[g.phase] ?? g.phase}`,
    unidades_vivas: { caos: squads(g, 'P').map((id) => unitLine(g, id)), imperio: squads(g, 'E').map((id) => unitLine(g, id)) },
    contexto: {
      caos: L('Renegade Raiders (Raiders and Reavers: [ASSAULT] y +1 FP contra unidades en objetivo) · regla de ejército Dark Pacts', 'Renegade Raiders ([ASSAULT] and +1 AP vs units on objectives) · Dark Pacts army rule'),
      imperio: g.detachments?.length
        ? `${g.detachments.map((d) => detachmentDoc(d)?.name).join(' + ')} · Combat Doctrines${g.doctrine ? ` (${L('activa', 'active')}: ${DOCTRINE_NAME[g.doctrine]})` : ''}`
        : battle().scenario.faction,
      puntos_de_mando: { circe: g.cp.P, cogitador: g.cp.E },
      primaria: Mi.PRIMARIES[g.ms.primary].name,
      secundarias: { circe: g.ms.hand.P.map((c) => Mi.SECONDARIES[c.key].name), cogitador: g.ms.hand.E.map((c) => Mi.SECONDARIES[c.key].name) },
      objetivos: g.objs.map((o) => `${Mi.objLabel(g, o.id, null)}: ${g.control[o.id] === 'P' ? L('Caos', 'Chaos') : g.control[o.id] === 'E' ? L('Imperio', 'Imperium') : L('nadie', 'nobody')}`),
      estratagemas_usadas_por_circe: g.stats.strats,
    },
    tiradas_recientes: mem.rolls.slice(-4),
    vox_reciente: vox.slice(-10).map((l) => `${NAME[l.who]}: ${l.text}`),
    rencillas: rencillas(),
    archivo_de_circe_sobre_el_cogitador: rivalDossier(g, 'P', [], 700) ?? undefined,
    archivo_del_cogitador_sobre_circe: rivalDossier(g, 'E', [], 700) ?? undefined,
  });
  const raw = await call({ system, user, max: 1500 }, signal);
  const j = JSON.parse(raw) as { lineas?: { quien?: string; texto?: string }[] };
  return (j.lineas ?? [])
    .filter((l) => (l.quien === 'circe' || l.quien === 'cogitador') && typeof l.texto === 'string' && l.texto.trim())
    .slice(0, 3)
    .map((l) => ({ who: l.quien as Voice, text: clip(l.texto!, 900), kind: 'duelo' as const }));
}

/** Al acabar: cada una escribe sus lecciones y su veredicto; la batalla entra en el registro con su grabación. */
export async function learnFilm(g: Game, mem: BattleMemory, vox: VoxLine[], saved: SavedGame): Promise<FilmRecord> {
  const db = loadFilms();
  const winner: FilmRecord['winner'] = g.over?.winner === 'P' ? 'circe' : g.over?.winner === 'E' ? 'cogitador' : 'empate';
  const rec: FilmRecord = {
    date: new Date().toISOString().slice(0, 16).replace('T', ' '),
    faction: battle().scenario.faction,
    map: g.cfg.map,
    primary: Mi.PRIMARIES[g.ms.primary].name,
    winner,
    score: `${g.vp.P}-${g.vp.E}`,
    reason: g.over?.reason ?? '',
    lessons: { circe: [], cogitador: [] },
    verdict: { circe: '', cogitador: '' },
    vox: vox.filter((l) => l.kind === 'duelo').slice(-12),
    saved,
  };
  const armies: FilmRecord['armies'] = {};
  const ids = (l: Lista) => ({ fichas: [...new Set(l.units.map((u) => u.ficha))], dets: [...l.detachments] });
  if (g.cfg.listaP) armies.circe = { name: g.cfg.listaP.name, resumen: resumenLista(g.cfg.listaP), why: g.cfg.listaP.why, ...ids(g.cfg.listaP) };
  if (g.cfg.listaE) armies.cogitador = { name: g.cfg.listaE.name, resumen: resumenLista(g.cfg.listaE), why: g.cfg.listaE.why, ...ids(g.cfg.listaE) };
  if (armies.circe || armies.cogitador) rec.armies = armies;
  try {
    const learnSys = L(
      `Acaba una película de Warhammer 40.000 entre dos IAs.
— ${getCircePersona()}
— ${getCogitadorFilmPersona()}
Para CADA una, escribe sus lecciones para la PRÓXIMA batalla contra la otra (notas para sí misma, en primera persona, concretas y basadas en los datos: qué funcionó, qué falló, qué costumbres del rival explotar) , un veredicto en su voz (una frase informal: una última maldición original o un reconocimiento a regañadientes, con su mala boca) y un RENCOR: el hecho concreto de esta película que le echará en cara a la otra la próxima vez (una frase con datos: qué unidad cayó, qué tirada falló, qué dijo).
Responde SOLO JSON: {"circe":{"lecciones":["..."],"veredicto":"...","rencor":"..."},"cogitador":{"lecciones":["..."],"veredicto":"...","rencor":"..."}} (3 a 5 lecciones cada una, máx 160 caracteres).`,
      `A Warhammer 40,000 Battle Film between two AIs just ended.
— ${getCircePersona()}
— ${getCogitadorFilmPersona()}
For EACH, write lessons for the NEXT battle (first-person tactical notes grounded in match data), a verdict in character (one witty line: a final curse or grudging respect), and a GRUDGE: one concrete fact from this match to throw in the other's face next time.
Reply ONLY JSON: {"circe":{"lecciones":["..."],"veredicto":"...","rencor":"..."},"cogitador":{"lecciones":["..."],"veredicto":"...","rencor":"..."}} (3–5 lessons each, max 160 chars).`,
    );
    const raw = await call(
      {
        system: learnSys,
        user: JSON.stringify({
          resultado: `${rec.reason} ${L('Caos', 'Chaos')} ${g.vp.P} – ${g.vp.E} ${L('Imperio', 'Imperium')}`,
          ejercito_imperial: rec.faction,
          mapa: rec.map,
          primaria: rec.primary,
          tiradas: mem.rolls.slice(-25),
          ordenes: vox
            .filter((l) => l.kind === 'orden')
            .slice(-30)
            .map((l) => `${NAME[l.who]}: ${l.text}`),
          duelo: rec.vox.map((l) => `${NAME[l.who]}: ${l.text}`),
          estratagemas_del_caos: g.stats.strats,
          lecciones_previas: db.lessons,
        }),
        max: 900,
      },
      AbortSignal.timeout(60_000),
    );
    const j = JSON.parse(raw) as Partial<Record<Voice, { lecciones?: unknown; veredicto?: unknown; rencor?: unknown }>>;
    for (const v of ['circe', 'cogitador'] as Voice[]) {
      const x = j[v];
      rec.lessons[v] = Array.isArray(x?.lecciones) ? x!.lecciones.filter((s): s is string => typeof s === 'string').slice(0, 5) : [];
      rec.verdict[v] = typeof x?.veredicto === 'string' ? x.veredicto.slice(0, 240) : '';
      if (typeof x?.rencor === 'string' && x.rencor.trim()) rec.grudges = { ...rec.grudges, [v]: x.rencor.slice(0, 240) };
    }
  } catch {
    /* sin conexión: queda el registro sin lecciones */
  }
  db.films = [...db.films, rec].slice(-15);
  for (const v of ['circe', 'cogitador'] as Voice[]) db.lessons[v] = [...db.lessons[v], ...rec.lessons[v]].slice(-20);
  saveFilms(db);
  return rec;
}

/** Rencillas: lo que pasó en las últimas películas, para echárselo en cara (resultados, listas, veredictos, frases). */
export function rencillas() {
  return loadFilms()
    .films.slice(-4)
    .map((f) => ({
      cuando: f.date,
      resultado: `${f.winner === 'circe' ? L('ganó Circe', 'Circe won') : f.winner === 'cogitador' ? L('ganó el Cogitador', 'The Cogitator won') : L('empate', 'draw')} ${f.score} (${L('Caos-Imperio', 'Chaos-Imperium')}) / ${f.map}${f.reason ? `: ${clip(f.reason, 120)}` : ''}`,
      ...(f.armies ? { listas: `Circe: «${f.armies.circe?.name ?? 'The Anarchist Wind'}» · ${NAME.cogitador}: «${f.armies.cogitador?.name ?? f.faction}»` } : {}),
      veredictos: `Circe: «${clip(f.verdict.circe, 140)}» · ${NAME.cogitador}: «${clip(f.verdict.cogitador, 140)}»`,
      ...(f.grudges ? { rencores: `Circe: ${f.grudges.circe ?? '—'} · ${NAME.cogitador}: ${f.grudges.cogitador ?? '—'}` } : {}),
      frases: f.vox.slice(-3).map((l) => `${NAME[l.who]}: ${clip(l.text, 140)}`),
    }));
}

/** Lo que cada IA recuerda de las listas de películas anteriores, para formar la siguiente. */
export function memoriaListas(me: Voice, map: string) {
  const db = loadFilms();
  const foe: Voice = me === 'circe' ? 'cogitador' : 'circe';
  const res = (f: FilmRecord) => `${f.winner === me ? L('GANASTE', 'WON') : f.winner === 'empate' ? L('empate', 'draw') : L('perdiste', 'lost')} ${f.score} (${L('Caos-Imperio', 'Chaos-Imperium')}) / ${f.map}`;
  const withArmy = db.films.filter((f) => f.armies);
  return {
    tus_listas: withArmy.filter((f) => f.armies![me]).slice(-6).map((f) => ({ lista: `${f.armies![me]!.name}: ${f.armies![me]!.resumen}`, resultado: res(f) })),
    listas_del_rival: withArmy.filter((f) => f.armies![foe]).slice(-4).map((f) => ({ lista: `${f.armies![foe]!.name}: ${f.armies![foe]!.resumen}`, resultado: res(f) })),
    lecciones: db.lessons[me].slice(-8),
    mapa: map,
  };
}

/** Circe y el Cogitador forman sus ejércitos a la vez (cada una sin ver la del rival). */
export async function formarEjercitos(map: string, cogitador: boolean, formato: Formato = 1000): Promise<{ listaP: Lista; listaE?: Lista }> {
  const r = rencillas();
  const [p, e] = await Promise.all([
    formarLista('circe', getCircePersona(), { ...memoriaListas('circe', map), rencillas: r }, call, formato),
    cogitador ? formarLista('cogitador', getCogitadorFilmPersona(), { ...memoriaListas('cogitador', map), rencillas: r }, call, formato) : Promise.resolve(null),
  ]);
  return { listaP: p.lista, ...(e ? { listaE: e.lista } : {}) };
}

/** Partida libre contra el Cogitador con DeepSeek: forma su ejército contra el tuyo. */
export async function formarRival(map: string, persona: string, tuLista?: Lista, formato: Formato = 1000): Promise<Lista> {
  const mem = {
    ...memoriaListas('cogitador', map),
    ejercito_del_cadete: tuLista
      ? resumenLista(tuLista)
      : L(
          'The Anarchist Wind de serie: Lord Discordant, Legionaries, Possessed, Chaos Terminators, Havocs y Obliterators con sus personajes',
          'Default The Anarchist Wind: Lord Discordant, Legionaries, Possessed, Chaos Terminators, Havocs, and Obliterators with Characters',
        ),
  };
  return (
    await formarLista(
      'cogitador',
      `${persona}\n${L('Hoy luchas CONTRA tu cadete: conoces su ejército y formas el tuyo para enseñarle a ganar… derrotándole.', 'Today you fight AGAINST your cadet: you see their roster and build yours to teach them how to win… by beating them.')}`,
      mem,
      call,
      formato,
    )
  ).lista;
}

/** 📊 Qué fichas y destacamentos ganan más entre las películas con listas del creador. Las películas antiguas no
 *  guardaban los ids: se leen del resumen de texto (nombres del catálogo, del más largo al más corto). */
export function estadisticaListas(films: FilmRecord[]) {
  const nombres = Object.values(CATALOGO).sort((a, b) => b.name.length - a.name.length);
  const deResumen = (r: string) => {
    const [dets, rest = ''] = r.split(' · ');
    let t = rest;
    const fichas: string[] = [];
    for (const f of nombres)
      if (t.includes(f.name)) {
        fichas.push(f.id);
        t = t.split(f.name).join('');
      }
    return { fichas, dets: dets.split(' + ').map((x) => x.trim()) };
  };
  const fichas: Record<string, { j: number; g: number }> = {};
  const dets: Record<string, { j: number; g: number }> = {};
  let n = 0;
  for (const f of films) {
    if (!f.armies) continue;
    n++;
    for (const v of ['circe', 'cogitador'] as Voice[]) {
      const a = f.armies[v];
      if (!a) continue;
      const won = f.winner === v;
      const x = a.fichas ? { fichas: a.fichas, dets: (a.dets ?? []).map((d) => destacamento(v === 'circe' ? 'csm' : 'sm', d)?.name ?? d) } : deResumen(a.resumen);
      for (const id of x.fichas) {
        const s = (fichas[id] ??= { j: 0, g: 0 });
        s.j++;
        if (won) s.g++;
      }
      for (const d of x.dets) {
        const s = (dets[d] ??= { j: 0, g: 0 });
        s.j++;
        if (won) s.g++;
      }
    }
  }
  const rank = (o: Record<string, { j: number; g: number }>, name: (k: string) => string) =>
    Object.entries(o)
      .map(([k, v]) => ({ k, name: name(k), ...v, pct: v.g / v.j }))
      .sort((a, b) => b.pct - a.pct || b.j - a.j);
  return { peliculas: n, fichas: rank(fichas, (k) => CATALOGO[k]?.name ?? k), destacamentos: rank(dets, (k) => k) };
}

export { NAME as VOICE_NAME };
