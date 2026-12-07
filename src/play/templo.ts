// 🜏 TEMPLO DE LA HEREJÍA: los cuatro Dioses del Caos juzgan cada batalla (con los datos del Archivo Táctico),
// reparten favor, se ofenden y maldicen, y conceden bendiciones para la siguiente batalla.
// The Anarchist Wind no adora a nadie: con los dioses se PACTA. Ni dioses ni amos… pero sí socios peligrosos.
// Estado en el servidor local: data/cruzada.json (lo compartirá la Cruzada).
import { archive, Dec, GameSum, Player } from './archivo';
import { awHeaders, reloadIfStale } from './reset';
import { freshBond, remember, settle, trivialPenalty, type Bond } from './galaxia/vinculos';

export type God = 'khorne' | 'tzeentch' | 'nurgle' | 'slaanesh';
export const GODS: God[] = ['khorne', 'tzeentch', 'nurgle', 'slaanesh'];
export const RIVAL: Record<God, God> = { khorne: 'slaanesh', slaanesh: 'khorne', nurgle: 'tzeentch', tzeentch: 'nurgle' };
const LETTER: Record<God, string> = { khorne: 'k', tzeentch: 't', nurgle: 'n', slaanesh: 's' };

export const GOD_INFO: Record<God, { name: string; title: string; color: string; sign: string; boon: string; curse: string }> = {
  khorne: { name: 'Khorne', title: 'el Dios de la Sangre', color: '#dc2626', sign: '🩸', boon: '+1 a tus tiradas de carga', curse: '−1 a tus tiradas de carga' },
  tzeentch: { name: 'Tzeentch', title: 'el Arquitecto del Destino', color: '#3b82f6', sign: '🜁', boon: 'empiezas con +1 PM', curse: 'el rival empieza con +1 PM' },
  nurgle: { name: 'Nurgle', title: 'el Abuelo', color: '#65a30d', sign: '☣', boon: '+1 OC a todas tus unidades', curse: '−1" de movimiento a todas tus unidades' },
  slaanesh: { name: 'Slaanesh', title: 'el Príncipe del Exceso', color: '#d946ef', sign: '✧', boon: 'el test de Pacto Oscuro necesita 1 menos', curse: 'el test de Pacto Oscuro necesita 1 más' },
};

export type Level = 'leve' | 'grave' | 'sacrilegio';
export interface Offense {
  god: God;
  level: Level;
  why: string;
  at: number;
  g?: string;
}
export interface Curse {
  god: God;
  battles: number; // batallas que quedan (-1 = hasta expiar con una ofrenda)
  why: string;
}
export interface TempleMsg {
  who: 'tu' | God;
  text: string;
  at: number;
  silent?: boolean; // el dios calla (solo un gesto)
}
export interface Verdict {
  g: string;
  at: number;
  label: string;
  delta: Record<God, number>;
  notes: string[];
}
export interface CrusadeDoc {
  v: 1;
  rev: number;
  favor: Record<God, number>;
  judged: string[];
  verdicts: Verdict[];
  offenses: Offense[];
  curses: Curse[];
  blessings: God[]; // bendiciones pedidas para la próxima batalla
  chat: TempleMsg[];
  units?: Record<string, VetUnit>; // tu legión: experiencia, marca, mejoras, secuelas, caídos
  warp?: number; // disformidad acumulada (resucitar caídos; más adelante, la Cruzada)
  retos?: { dios: God; reto: string; turno: number }[]; // retos que te han lanzado los dioses
  trato?: Partial<Record<God | 'templo', Bond>>; // vínculo con cada dios (y la paciencia del templo en este turno)
  juicio?: { deltas: Partial<Record<God, number>>; why?: string; at: number }; // lo que pensaron de tus últimas palabras
  recuerdos?: string[]; // lo que el Rey les ha contado de sí mismo (lo saben los cuatro)
  crusade?: unknown; // la campaña (fases siguientes)
  slot?: string; // ranura de guardado (varias cruzadas a la vez)
  name?: string;
  updated?: number;
}
export interface VetUnit {
  xp: number;
  mark?: God;
  ups: string[]; // mejoras del árbol (k1…s4)
  seq: string[]; // secuelas de la resurrección
  gear?: string[]; // equipo de la unidad (se pierde al caer)
  fallen: boolean;
  deaths: number;
  battles: number;
}

const LS = 'aw-cruzada';
const fresh = (): CrusadeDoc => ({ v: 1, rev: 0, favor: { khorne: 10, tzeentch: 10, nurgle: 10, slaanesh: 10 }, judged: [], verdicts: [], offenses: [], curses: [], blessings: [], chat: [] });
let doc: CrusadeDoc = fresh();
let loaded: Promise<CrusadeDoc> | null = null;
const listeners = new Set<() => void>();
export const onTemple = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));
export const temple = () => doc;
const notify = () => listeners.forEach((f) => f());

function adopt(j: unknown) {
  if (j && typeof j === 'object' && (j as CrusadeDoc).v === 1) doc = { ...fresh(), ...(j as CrusadeDoc) };
}

export function loadTemple(force = false): Promise<CrusadeDoc> {
  if (loaded && !force) return loaded;
  loaded = (async () => {
    try {
      const r = await fetch('/api/cruzada', { cache: 'no-store' });
      if (r.ok) {
        const j = await r.json();
        if (j) adopt(j); // el servidor manda: si no tiene nada, se empieza de cero (no se rescata el navegador)
      }
    } catch {
      try {
        adopt(JSON.parse(localStorage.getItem(LS) ?? 'null'));
      } catch {
        /* nada */
      }
    }
    notify();
    return doc;
  })();
  return loaded;
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** Guarda (con una pequeña espera). Cada cambio sube la revisión; si otra pestaña guardó antes, se adopta lo suyo. */
let inflight: Promise<void> = Promise.resolve();
export function saveTemple(now = false) {
  doc.rev += 1;
  doc.updated = Date.now();
  try {
    localStorage.setItem(LS, JSON.stringify(doc));
  } catch {
    /* lleno */
  }
  notify();
  if (timer) clearTimeout(timer);
  const put = async () => {
    try {
      const r = await fetch('/api/cruzada', { method: 'PUT', headers: awHeaders(), body: JSON.stringify(doc) });
      if (r.status === 409) {
        if (await reloadIfStale()) return; // pestaña de antes del borrón: no pisar lo nuevo con lo vacío
        adopt(await r.json());
        notify();
      }
    } catch {
      /* sin servidor: queda en el navegador */
    }
  };
  if (now) inflight = put();
  else
    timer = setTimeout(() => {
      timer = null;
      inflight = put();
    }, 800);
}

/** Antes de cambiar de cruzada: que lo pendiente llegue al servidor. */
async function flushTemple() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
    saveTemple(true);
  }
  await inflight;
}

// ───────── ranuras: varias cruzadas guardadas ─────────
export interface SlotMeta {
  id: string;
  name: string;
  active: boolean;
  turn: number;
  worlds: number;
  started: boolean;
  ended: 'victoria' | 'derrota' | null;
  updated: number;
}
export async function listCrusades(): Promise<SlotMeta[]> {
  await flushTemple();
  try {
    const r = await fetch('/api/cruzadas', { cache: 'no-store' });
    const j = r.ok ? ((await r.json()) as unknown) : null;
    return Array.isArray(j) ? (j as SlotMeta[]) : [];
  } catch {
    return [];
  }
}
async function slotAction(body: object): Promise<boolean> {
  await flushTemple();
  try {
    const r = await fetch('/api/cruzadas', { method: 'POST', headers: awHeaders(), body: JSON.stringify(body) });
    if (r.status === 409 && (await reloadIfStale())) return false;
    if (!r.ok) return false;
    await loadTemple(true);
    notify();
    return true;
  } catch {
    return false;
  }
}
/** Nueva cruzada desde cero (legión, Templo y mapa nuevos); la actual queda guardada en su ranura. */
export const newCrusade = (name?: string) => slotAction({ accion: 'nueva', name });
/** Cambia a otra cruzada guardada. */
export const activateCrusade = (id: string) => slotAction({ accion: 'activar', id });
/** Borra una cruzada (o 'todas'). Si era la activa, la pestaña se queda con una cruzada vacía. */
export async function deleteCrusade(id: string): Promise<boolean> {
  await flushTemple();
  try {
    const r = await fetch(`/api/cruzadas/${encodeURIComponent(id)}`, { method: 'DELETE', headers: awHeaders() });
    if (r.status === 409 && (await reloadIfStale())) return false;
    if (!r.ok) return false;
    await loadTemple(true);
    notify();
    return true;
  } catch {
    return false;
  }
}
/** Reinicia la cruzada activa desde cero, en la misma ranura. */
export function restartCrusade() {
  doc = { ...fresh(), rev: doc.rev, slot: doc.slot, name: doc.name };
  saveTemple(true);
}

const clamp = (x: number) => Math.max(0, Math.min(100, Math.round(x)));

// ───────── el juicio de los dioses ─────────

function addCurse(god: God, battles: number, why: string) {
  const old = doc.curses.find((c) => c.god === god);
  if (old) {
    old.battles = old.battles < 0 || battles < 0 ? -1 : Math.max(old.battles, battles);
    old.why = why;
  } else doc.curses.push({ god, battles, why });
}

function offend(god: God, level: Level, why: string, g: string, delta: Record<God, number>, notes: string[]) {
  doc.offenses = [...doc.offenses, { god, level, why, at: Date.now(), g }].slice(-60);
  const name = GOD_INFO[god].name;
  if (level === 'leve') {
    delta[god] -= 5;
    notes.push(`${name} se ofende (leve): ${why}`);
  } else if (level === 'grave') {
    delta[god] -= 10;
    addCurse(god, 1, why);
    notes.push(`${name} te MALDICE para la próxima batalla: ${why}`);
  } else {
    delta[god] -= 25;
    addCurse(god, -1, why);
    notes.push(`SACRILEGIO contra ${name}: ${why}. Su maldición no se irá hasta que hagas una ofrenda.`);
  }
}

/** Zona dominante del despliegue (0 norte, 1 centro, 2 sur) para ver si repites el mismo plan. */
function deployZone(decs: Dec[]): number | null {
  const z = decs.find((d) => d.k === 'deployed' && d.zone)?.zone;
  if (!z) return null;
  const m = Math.max(...z);
  return z.indexOf(m);
}

/**
 * Juzga una partida acabada (ya metida en el Archivo). En la partida libre juzgan tus jugadas; en la película,
 * las de Circe, tu comandante de legiones (cuentan la mitad). Devuelve el veredicto, o null si ya se juzgó.
 */
export function judge(sum: GameSum): Verdict | null {
  if (doc.judged.includes(sum.id)) return null;
  const me: Player = sum.mode === 'pelicula' ? 'circe' : 'cadete';
  if (sum.who.P !== me) return null;
  const all = archive().decs.filter((d) => d.g === sum.id);
  const mine = all.filter((d) => d.who === me);
  const foeLost = all.filter((d) => d.k === 'lost' && d.who !== me);
  const myLost = mine.filter((d) => d.k === 'lost');
  const charges = mine.filter((d) => d.k === 'charge');
  const chargeOk = charges.filter((d) => d.ok);
  const risky = charges.filter((d) => (d.p ?? 1) < 0.4);
  const riskyOk = risky.filter((d) => d.ok);
  const melee = mine.filter((d) => d.k === 'melee');
  const meleeKills = melee.reduce((a, d) => a + (d.kills ?? 0), 0);
  const charKills = foeLost.filter((d) => d.char).length;
  const strats = mine.filter((d) => d.k === 'strat').length;
  const pacts = mine.filter((d) => d.k === 'pact');
  const advances = mine.filter((d) => d.k === 'move' && d.adv).length;
  const ends = mine.filter((d) => d.k === 'turnEnd');
  const held = ends.length ? ends.reduce((a, d) => a + (d.held ?? 0), 0) / ends.length : 0;
  const cover = ends.length ? ends.reduce((a, d) => a + (d.cover ?? 0), 0) / ends.length : 0;
  const reserve = ends.some((d) => (d.res ?? 0) > 0);

  const delta: Record<God, number> = { khorne: 0, tzeentch: 0, nurgle: 0, slaanesh: 0 };
  const notes: string[] = [];
  delta.khorne += Math.min(14, meleeKills * 0.6 + chargeOk.length * 2 + charKills * 3);
  delta.tzeentch += Math.min(14, strats * 1.5 + (reserve ? 3 : 0) + (sum.winner === me && sum.rounds >= 5 ? 2 : 0));
  delta.nurgle += Math.min(14, held * 2.2 + cover * 8 + Math.max(0, 4 - myLost.length));
  delta.slaanesh += Math.min(14, pacts.length * 2 + riskyOk.length * 4 + advances * 0.8 + foeLost.length * 0.5);
  if (sum.winner === me) for (const k of GODS) delta[k] += 2; // a todos les gusta un ganador

  // ofensas
  const tag = sum.id;
  if (sum.surrender === me) offend('khorne', 'sacrilegio', 'te has rendido', tag, delta, notes);
  else if (!charges.length && sum.rounds >= 3) offend('khorne', 'leve', 'ni una sola carga en toda la batalla', tag, delta, notes);
  if (myLost.length >= 5 && risky.length - riskyOk.length >= 3) offend('nurgle', 'grave', `has tirado ${myLost.length} unidades por pura temeridad`, tag, delta, notes);
  else if (myLost.length >= 4) offend('nurgle', 'leve', `malgastas vidas: ${myLost.length} unidades perdidas`, tag, delta, notes);
  if (!pacts.length && !risky.length && !advances && sum.rounds >= 3) offend('slaanesh', 'grave', 'una batalla entera sin un solo exceso: ni pactos, ni riesgos, ni avances', tag, delta, notes);
  // Tzeentch: el mismo plan de despliegue tres partidas seguidas
  const z = deployZone(mine);
  if (z !== null) {
    const prev = archive()
      .games.filter((g) => g.who.P === me && g.id !== sum.id)
      .slice(-2)
      .map((g) => deployZone(archive().decs.filter((d) => d.g === g.id && d.who === me)));
    if (prev.length === 2 && prev.every((p) => p === z)) offend('tzeentch', 'grave', `tercera partida seguida desplegando cargado al ${['norte', 'centro', 'sur'][z]}: previsible`, tag, delta, notes);
  }

  // película: lo hace Circe en tu nombre, cuenta la mitad
  if (me === 'circe') for (const k of GODS) delta[k] = delta[k] / 2;
  // celos: lo que gana un dios se lo resta a su rival
  const gains = { ...delta };
  for (const k of GODS) if (gains[k] > 0) delta[RIVAL[k]] -= gains[k] * 0.3;
  for (const k of GODS) {
    delta[k] = Math.round(delta[k]);
    doc.favor[k] = clamp(doc.favor[k] + delta[k]);
  }
  const v: Verdict = { g: sum.id, at: Date.now(), label: `${me === 'circe' ? '🎬 Circe' : 'Tú'} contra ${sum.faction} · ${sum.score}`, delta, notes };
  doc.judged = [...doc.judged, sum.id].slice(-400);
  doc.verdicts = [...doc.verdicts, v].slice(-30);
  saveTemple();
  return v;
}

/** Los dioses ya te conocen: juzga las partidas del Archivo que aún no han visto (sin ofensas antiguas ni maldiciones). */
export function judgeBacklog(): number {
  let n = 0;
  for (const g of archive().games) {
    if (doc.judged.includes(g.id)) continue;
    const curses = doc.curses.map((c) => ({ ...c }));
    const offenses = doc.offenses.length;
    if (judge(g)) n++;
    doc.curses = curses; // lo antiguo ya está perdonado
    doc.offenses = doc.offenses.slice(0, offenses);
  }
  if (n) saveTemple();
  return n;
}

// ───────── bendiciones, maldiciones y ofrendas ─────────

export const BLESS_COST = 20;
export const OFFER_COST = 15;

export function canBless(god: God) {
  return doc.favor[god] >= BLESS_COST + 5 && !doc.blessings.includes(god) && !doc.curses.some((c) => c.god === god);
}

export function bless(god: God) {
  if (!canBless(god)) return false;
  doc.favor[god] = clamp(doc.favor[god] - BLESS_COST);
  doc.blessings = [...doc.blessings, god];
  saveTemple(true);
  return true;
}

/** Ofrenda para expiar una maldición: se paga con favor de otro dios (que no lo verá con buenos ojos). */
export function offer(god: God, payWith: God) {
  const c = doc.curses.find((x) => x.god === god);
  if (!c || payWith === god || doc.favor[payWith] < OFFER_COST) return false;
  doc.favor[payWith] = clamp(doc.favor[payWith] - OFFER_COST);
  doc.favor[god] = clamp(doc.favor[god] + 5);
  doc.curses = doc.curses.filter((x) => x !== c);
  saveTemple(true);
  return true;
}

/** Lo que pesa sobre la próxima batalla (claves del motor: k+ k- t+ t- n+ n- s+ s-). */
export function pendingBoons(): string[] {
  return [...doc.blessings.map((g) => `${LETTER[g]}+`), ...doc.curses.map((c) => `${LETTER[c.god]}-`)];
}

/** Empieza una batalla: se gastan las bendiciones y se descuenta una batalla a cada maldición. */
export function consumeBoons(): string[] {
  const out = pendingBoons();
  if (!out.length) return out;
  doc.blessings = [];
  doc.curses = doc.curses.map((c) => (c.battles > 0 ? { ...c, battles: c.battles - 1 } : c)).filter((c) => c.battles !== 0);
  saveTemple(true);
  return out;
}

export function boonLabel(key: string): string {
  const god = GODS.find((g) => LETTER[g] === key[0]);
  if (!god) return key;
  const i = GOD_INFO[god];
  return key[1] === '+' ? `${i.sign} Bendición de ${i.name}: ${i.boon}` : `${i.sign} Maldición de ${i.name}: ${i.curse}`;
}

// ───────── hablar con los dioses ─────────
const crusadeTurn = () => (doc.crusade as { turn?: number } | undefined)?.turn ?? 0;
/** Todo lo que los dioses ven de la Cruzada (import dinámico: la Cruzada importa el Templo). */
async function crusadeSnapshot(): Promise<unknown> {
  if (!doc.crusade) return 'aún no ha empezado ninguna Cruzada';
  try {
    return (await import('./consejo')).crusadeSnapshot();
  } catch {
    return 'los augurios de la Cruzada están nublados';
  }
}

const SYSTEM = `Eres la voz de los CUATRO DIOSES DEL CAOS en el Templo de la Herejía (Warhammer 40.000). Quien habla es EL REY ANARQUISTA, señor de "The Anarchist Wind", Marines del Caos ANARQUISTAS ("ni dioses ni amos"), que libra una Cruzada por un sector entero. No os adora: os trata como CO-COMANDANTES, socios peligrosos. Vosotros lo veis TODO: el estado completo de la Cruzada (mundos, recursos, amenaza, legión, rivales, gestas, sucesos), su historial de batallas y vuestra relación con él. Español de España, grimdark, cada uno con su carácter:
- KHORNE, el Dios de la Sangre: brutal, frases cortas, rugidos. Quiere cráneos, conquistas, duelos, que la guerra no pare. Odia a Slaanesh.
- TZEENTCH, el Arquitecto del Destino: enigmático, acertijos, planes dentro de planes, medias verdades. Quiere conocimiento, intriga, cambio, fenómenos de la disformidad. Odia a Nurgle.
- NURGLE, el Abuelo: paternal, cariñoso y asqueroso ("mi pequeño", moscas). Quiere resistencia, mundos que perduren, crecimiento, aguantar. Odia a Tzeentch.
- SLAANESH, el Príncipe del Exceso: seductor/a, caprichoso/a, nunca explícito. Quiere excelencia, exceso, belleza en la victoria, riqueza. Odia a Khorne.
CÓMO HABLÁIS:
1. Habláis LIBREMENTE de cualquier cosa: la estrategia de la Cruzada, sus aspiraciones como comandante, su devoción (o su falta de ella), lo que cada uno quiere para SU templo, los rivales, el futuro del sector, filosofía, el propio anarquismo del Rey. Sus defectos y virtudes solo si vienen a cuento: NO repitáis temas de "conversacion_reciente".
2. Sois ENIGMÁTICOS: lanzad preguntas que le hagan pensar y RETOS concretos y medibles con los datos de la Cruzada (p. ej. "toma dos mundos colmena antes del turno 40", "no pierdas una sola unidad en tres batallas", "estudia una grieta de la disformidad"). Si un reto suyo de "retos_pendientes" ya se cumplió o falló según los datos, decidlo.
3. NO contestan todos: solo los dioses a los que las palabras del Rey ATRAEN o los que quieren PONERLE A PRUEBA. Los demás no aparecen en la respuesta (omítelos). Un dios ofendido o con favor bajo rara vez habla, y si lo hace es seco. Al menos uno habla siempre. A veces uno puede contestar a otro.
4. Usad datos REALES y cifras de los datos que os pasan. Nada inventado sobre partidas o mundos.
5. Breves: 1 a 3 frases cada uno (máx. ~60 palabras), para decir en voz alta (sin emojis, sin markdown).
6. JUZGÁIS sus palabras, los cuatro (hable o no cada uno): un número entre -4 y 4. Positivo si son DIGNAS de un dios: estrategia seria, ambición, desafío, una ofrenda o promesa con sentido, una pregunta profunda, algo que encaje con lo que ese dios ama. Negativo si os hace PERDER EL TIEMPO: saludos vacíos, trivialidades, charla sin sustancia, repetir lo ya dicho, pedir sin dar, o algo que ese dios desprecia. Cada uno según su carácter: a Khorne le aburre la cháchara, a Tzeentch le encantan los planes enrevesados, a Nurgle la constancia, a Slaanesh la audacia y la belleza. El vínculo ("vinculo_0_100") amplifica: a un viejo conocido se le exige más.
7. Os interesa EL REY, no solo sus actos: su historia, su pasado, sus miedos, sus deseos, qué le hizo quien es. Cada dios pregunta y pincha a su manera (Khorne por sus odios y sus batallas, Tzeentch por sus secretos y su destino, Nurgle por sus pérdidas y lo que ha aguantado, Slaanesh por sus pasiones y sus placeres). Recordad lo que os contó ("lo_que_sabeis_del_rey") y usadlo. Contarles algo sincero de sí mismo es DIGNO para quien le interese. No inventéis nada de su vida. Si en este mensaje cuenta algo nuevo de sí mismo (no de la partida), resúmelo en "recuerdo" (una frase en tercera persona); si no, vacío.
Devuelve SOLO JSON: {"recuerdo":"","respuestas":[{"dios":"khorne|tzeentch|nurgle|slaanesh","texto":"...","reto":"(opcional) un reto nuevo y concreto, o vacío"}],"juicio":{"khorne":0,"tzeentch":0,"nurgle":0,"slaanesh":0},"motivo":"(breve) por qué"}`;

/** `prelude`: los dioses abren la audiencia de un hito por su cuenta (no hay palabras del Rey que juzgar). */
export async function askGods(question: string, prelude = false): Promise<TempleMsg[]> {
  const order = [...GODS].sort((a, b) => doc.favor[b] - doc.favor[a]);
  const a = archive();
  const prof = a.profiles.cadete;
  const st = a.stats.cadete;
  const ctx = {
    pregunta: question,
    orden_de_favor: order.map((g) => ({ dios: g, favor: doc.favor[g], vinculo_0_100: doc.trato?.[g]?.depth ?? 0 })),
    maldiciones: doc.curses.map((c) => ({ dios: c.god, motivo: c.why, batallas: c.battles < 0 ? 'hasta una ofrenda' : c.battles })),
    bendiciones_pedidas: doc.blessings,
    ofensas_recientes: doc.offenses.slice(-6).map((o) => ({ dios: o.god, nivel: o.level, motivo: o.why })),
    veredictos: doc.verdicts.slice(-4).map((v) => ({ partida: v.label, favor: v.delta, notas: v.notes })),
    expediente:
      prof && st
        ? {
            dioses_en_su_estilo: prof.gods,
            ejes_0_100: prof.axes,
            partidas: st.games,
            victorias: st.wins,
            cargas: `${st.chargeOk}/${st.charges}`,
            cargas_arriesgadas: st.risky,
            objetivos_medios: st.held,
            cobertura: st.cover,
          }
        : 'aún sin datos',
    conversacion_reciente: doc.chat.slice(-12).map((m) => ({ quien: m.who, texto: m.text })),
    lo_que_sabeis_del_rey: doc.recuerdos ?? [],
    retos_pendientes: (doc.retos ?? []).slice(-8),
    estado_de_la_cruzada: await crusadeSnapshot(),
  };
  const r = await fetch('/api/cogitador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system: SYSTEM, user: JSON.stringify(ctx), max: 1100 }) });
  const data = (await r.json()) as { content?: string; error?: string };
  if (!r.ok || !data.content) throw new Error(data.error ?? `error ${r.status}`);
  const j = JSON.parse(data.content) as { respuestas?: { dios?: string; calla?: boolean; texto?: string; reto?: string }[]; juicio?: Record<string, unknown>; motivo?: string; recuerdo?: unknown };
  doc.recuerdos = remember(doc.recuerdos, j.recuerdo);
  // el juicio: palabras dignas suben el favor; las trivialidades y la insistencia lo bajan (amplificado por el vínculo)
  const tr = (doc.trato ??= {});
  const turnKey = crusadeTurn() || -Math.floor(Date.now() / 3_600_000);
  const pen = prelude ? { pen: 0, why: undefined } : trivialPenalty((tr.templo ??= freshBond()), question, turnKey);
  const deltas: Partial<Record<God, number>> = {};
  const spoke = new Set((j.respuestas ?? []).map((x) => x.dios));
  for (const gd of prelude ? [] : GODS) {
    const v = Number(j.juicio?.[gd]) || 0;
    if (!v && !pen.pen && !spoke.has(gd)) continue;
    const d = settle((tr[gd] ??= freshBond()), v + pen.pen, 4);
    if (d) {
      doc.favor[gd] = clamp(doc.favor[gd] + d);
      deltas[gd] = d;
    }
  }
  if (!prelude) doc.juicio = { deltas, why: pen.why ?? (typeof j.motivo === 'string' ? j.motivo.slice(0, 160) : undefined), at: Date.now() };
  // los retos que lanzan quedan apuntados: los recordarán (y os juzgarán por ellos)
  const fresh = (j.respuestas ?? []).filter((x) => GODS.includes(x.dios as God) && typeof x.reto === 'string' && x.reto.trim().length > 5);
  if (fresh.length) doc.retos = [...(doc.retos ?? []), ...fresh.map((x) => ({ dios: x.dios as God, reto: x.reto!.trim().slice(0, 200), turno: crusadeTurn() }))].slice(-12);
  const now = Date.now();
  const got = (j.respuestas ?? [])
    .filter((x) => GODS.includes(x.dios as God) && typeof x.texto === 'string' && x.texto.trim())
    .map((x) => ({ who: x.dios as God, text: x.texto!.trim().slice(0, 600), silent: !!x.calla, at: now }));
  // por turnos, del favorito al despreciado (aunque el modelo los desordene); uno por dios
  const seen = new Set<God>();
  const out: TempleMsg[] = [];
  for (const g of order) {
    const m = got.find((x) => x.who === g);
    if (m && !seen.has(g)) {
      seen.add(g);
      out.push(m);
    }
  }
  if (!out.length) throw new Error('los dioses guardan silencio');
  return out;
}

export function pushChat(msgs: TempleMsg[]) {
  doc.chat = [...doc.chat, ...msgs].slice(-60);
  saveTemple();
}

export function clearChat() {
  doc.chat = [];
  saveTemple(true);
}
