// 🜏 TEMPLO DE LA HEREJÍA: los cuatro Dioses del Caos juzgan cada batalla (con los datos del Archivo Táctico),
// reparten favor, se ofenden y maldicen, y conceden bendiciones para la siguiente batalla.
// The Anarchist Wind no adora a nadie: con los dioses se PACTA. Ni dioses ni amos… pero sí socios peligrosos.
// Estado en el servidor local: data/cruzada.json (lo compartirá la Cruzada).
import { damaLinea } from './alma/dama';
import { aplicar, extraMsg, almaReglasCoro, almaResumen, freshAlma, type Alma, type Tono } from './alma/alma';
import { DIOSES } from './alma/fichas';
import { L } from '../i18n';
import { archive, Dec, GameSum, Player } from './archivo';
import { awHeaders, reloadIfStale } from './reset';
import { isSlotSnapshot, saveDeadline } from './crusadeSave';
import { freshBond, remember, settle, trivialPenalty, type Bond } from './galaxia/vinculos';

export type God = 'khorne' | 'tzeentch' | 'nurgle' | 'slaanesh';
export const GODS: God[] = ['khorne', 'tzeentch', 'nurgle', 'slaanesh'];
export const RIVAL: Record<God, God> = { khorne: 'slaanesh', slaanesh: 'khorne', nurgle: 'tzeentch', tzeentch: 'nurgle' };
const LETTER: Record<God, string> = { khorne: 'k', tzeentch: 't', nurgle: 'n', slaanesh: 's' };

export const GOD_INFO: Record<God, { name: string; readonly title: string; color: string; sign: string; readonly boon: string; readonly curse: string }> = {
  khorne: {
    name: 'Khorne',
    get title() { return L('el Dios de la Sangre', 'the Blood God'); },
    color: '#dc2626',
    sign: '🩸',
    get boon() { return L('+1 a tus tiradas de carga', '+1 to your Charge rolls'); },
    get curse() { return L('−1 a tus tiradas de carga', '−1 to your Charge rolls'); },
  },
  tzeentch: {
    name: 'Tzeentch',
    get title() { return L('el Arquitecto del Destino', 'the Architect of Fate'); },
    color: '#3b82f6',
    sign: '🜁',
    get boon() { return L('empiezas con +1 PM', 'you start with +1 CP'); },
    get curse() { return L('el rival empieza con +1 PM', 'opponent starts with +1 CP'); },
  },
  nurgle: {
    name: 'Nurgle',
    get title() { return L('el Abuelo', 'the Grandfather'); },
    color: '#65a30d',
    sign: '☣',
    get boon() { return L('+1 OC a todas tus unidades', '+1 OC to all your units'); },
    get curse() { return L('−1" de movimiento a todas tus unidades', '−1" Movement to all your units'); },
  },
  slaanesh: {
    name: 'Slaanesh',
    get title() { return L('el Príncipe del Exceso', 'the Prince of Excess'); },
    color: '#d946ef',
    sign: '✧',
    get boon() { return L('el test de Pacto Oscuro necesita 1 menos', 'Dark Pact test needs 1 less'); },
    get curse() { return L('el test de Pacto Oscuro necesita 1 más', 'Dark Pact test needs 1 more'); },
  },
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
  tono?: Tono; // Turbopepino
  secreto?: string;
  voz?: string; // con marcas de voz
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
  retos?: Reto[]; // retos que te han lanzado los dioses
  retosRevisados?: number; // turno de la Cruzada en que se revisaron por última vez
  retosClave?: string; // qué hechos se vieron en esa revisión (si hay nuevos, se vuelve a juzgar)
  trato?: Partial<Record<God | 'templo', Bond>>; // vínculo con cada dios (y la paciencia del templo en este turno)
  juicio?: { deltas: Partial<Record<God, number>>; why?: string; at: number }; // lo que pensaron de tus últimas palabras
  recuerdos?: string[]; // lo que el Rey les ha contado de sí mismo (lo saben los cuatro)
  almas?: Partial<Record<God, Alma>>; // Turbopepino: cómo se siente cada dios hacia el Rey y qué secretos le ha contado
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
let base: string | null = null;
let pending = false;
let writeId: string | null = null;
let revision = 0;
let switching = false;
let usable = false;
type SaveStatus = 'offline' | 'conflict' | 'storage' | 'recovered' | 'unavailable' | 'unsaved' | null;
let status: SaveStatus = null;
const listeners = new Set<() => void>();
export const onTemple = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));
export const temple = () => doc;
const notify = () => listeners.forEach((f) => f());

export const templeSaveStatus = () => status;
export const templeAvailable = () => usable;
const setStatus = (next: SaveStatus) => { status = next; notify(); };
const cache = () => {
  try {
    if (pending || doc.slot) localStorage.setItem(LS, JSON.stringify({ doc, base, pending, writeId }));
    else localStorage.removeItem(LS);
    return true;
  } catch (error) {
    console.warn('[cruzada] browser storage:', error);
    return false;
  }
};
function cached() {
  try {
    const raw = JSON.parse(localStorage.getItem(LS) ?? 'null');
    if (isSlotSnapshot(raw)) return { doc: raw, base: null, pending: false, writeId: null };
    if (isSlotSnapshot(raw?.doc)) return { doc: raw.doc, base: typeof raw.base === 'string' ? raw.base : null, pending: raw.pending === true, writeId: typeof raw.writeId === 'string' ? raw.writeId : null };
  } catch (error) {
    console.warn('[cruzada] invalid browser snapshot:', error);
  }
  return null;
}
async function readSnapshot(r: Response) {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const tag = r.headers.get('ETag');
  const value: unknown = await r.json();
  if (!tag || (value !== null && !isSlotSnapshot(value))) throw new Error('Invalid save response');
  return { tag, value, recovered: r.headers.get('X-AW-Recovery') === 'recovered' };
}
function adopt(snapshot: Awaited<ReturnType<typeof readSnapshot>>) {
  doc = { ...fresh(), ...snapshot.value };
  if (snapshot.value) doc.slot ??= 'principal';
  base = snapshot.tag;
  pending = false;
  writeId = null;
  usable = true;
  setStatus(cache() ? (snapshot.recovered ? 'recovered' : null) : 'storage');
}

export function loadTemple(force = false): Promise<CrusadeDoc> {
  if (loaded && !force) return loaded;
  const local = !loaded ? cached() : null;
  loaded = (async () => {
    if (force && pending && !(await flushTemple())) return doc;
    const checked = revision;
    try {
      const r = await fetch('/api/cruzada', { cache: 'no-store', signal: saveDeadline() });
      if (checked !== revision || switching) return doc;
      if (r.status === 422 && r.headers.get('X-AW-Recovery') === 'corrupt' && !pending && !local?.pending) {
        base = r.headers.get('ETag');
        usable = false;
        doc = fresh();
        setStatus('unavailable');
        return doc;
      }
      const snap = await readSnapshot(r);
      if (checked !== revision || switching) return doc;
      if (local?.pending) {
        doc = { ...fresh(), ...local.doc };
        base = local.base;
        pending = true;
        writeId = local.writeId;
        usable = true;
        if (writeId && snap.value?.writeId === writeId) adopt(snap);
        else if (base === snap.tag) await flushTemple();
        else setStatus('conflict');
      } else {
        adopt(snap);
      }
    } catch (error) {
      console.warn('[cruzada] load:', error);
      if (local && checked === revision && !switching) {
        doc = { ...fresh(), ...local.doc };
        base = local.base;
        pending = local.pending;
        writeId = local.writeId;
        usable = true;
      }
      setStatus(usable ? 'offline' : 'unavailable');
    }
    return doc;
  })();
  return loaded;
}

let timer: ReturnType<typeof setTimeout> | null = null;
let inflight: Promise<void> = Promise.resolve();
async function put() {
  if (!pending || status === 'conflict' || switching) return;
  if (!base) return setStatus('offline');
  const sent = revision;
  const body = JSON.stringify(doc);
  try {
    const r = await fetch('/api/cruzada', { method: 'PUT', headers: { ...awHeaders(), 'If-Match': base, ...(writeId ? { 'X-AW-Write': writeId } : {}) }, body, signal: saveDeadline() });
    if (r.status === 409) {
      if (!(await reloadIfStale())) setStatus('conflict');
      return;
    }
    const snap = await readSnapshot(r);
    if (!snap.value) throw new Error('Missing saved snapshot');
    base = snap.tag;
    doc.rev = snap.value.rev;
    doc.slot = snap.value.slot;
    pending = sent !== revision;
    if (!pending) writeId = null;
    setStatus(cache() ? (pending ? 'unsaved' : null) : 'storage');
  } catch (error) {
    console.warn('[cruzada] save:', error);
    setStatus(cache() ? 'offline' : 'storage');
  }
}
function enqueue() {
  inflight = inflight.then(put);
}
export function saveTemple(now = false) {
  if (typeof window === 'undefined') return;
  revision++;
  pending = true;
  writeId = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');
  doc.updated = Date.now();
  const durable = cache();
  if (status !== 'conflict') setStatus(durable ? 'unsaved' : 'storage');
  else notify();
  if (timer) clearTimeout(timer);
  timer = null;
  if (now) enqueue();
  else timer = setTimeout(() => { timer = null; enqueue(); }, 800);
}

/** Antes de cambiar de cruzada: que lo pendiente llegue al servidor. */
export async function flushTemple(): Promise<boolean> {
  if (timer) clearTimeout(timer);
  timer = null;
  if (pending) enqueue();
  await inflight;
  return !pending;
}

export function discardLocalTemple() {
  try {
    localStorage.removeItem(LS);
    location.reload();
  } catch (error) {
    console.warn('[cruzada] discard:', error);
    setStatus('storage');
  }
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
  issue?: 'recovered' | 'corrupt';
}
export async function listCrusades(): Promise<SlotMeta[]> {
  const r = await fetch('/api/cruzadas', { cache: 'no-store', signal: saveDeadline() });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j: unknown = await r.json();
  if (!Array.isArray(j)) throw new Error('Invalid slots response');
  return j;
}
async function slotAction(url: string, method: 'POST' | 'DELETE', body?: object): Promise<boolean> {
  if (switching) return false;
  await loadTemple();
  if (switching || !(await flushTemple())) return false;
  if (switching || !base || status === 'conflict') return false;
  switching = true;
  const checked = revision;
  try {
    const r = await fetch(url, { method, headers: { ...awHeaders(), 'If-Match': base }, body: JSON.stringify(body), signal: saveDeadline() });
    if (r.status === 409) {
      if (!(await reloadIfStale())) setStatus('conflict');
      return false;
    }
    const snap = await readSnapshot(r);
    if (checked !== revision) {
      setStatus('conflict');
      return false;
    }
    adopt(snap);
    loaded = Promise.resolve(doc);
    return true;
  } catch (error) {
    console.warn('[cruzada] slot action:', error);
    setStatus('offline');
    return false;
  } finally {
    switching = false;
  }
}
/** Nueva cruzada desde cero (legión, Templo y mapa nuevos); la actual queda guardada en su ranura. */
export const newCrusade = (name?: string) => slotAction('/api/cruzadas', 'POST', { accion: 'nueva', name });
/** Cambia a otra cruzada guardada. */
export const activateCrusade = (id: string) => slotAction('/api/cruzadas', 'POST', { accion: 'activar', id });
/** Borra una cruzada (o 'todas'). Si era la activa, la pestaña se queda con una cruzada vacía. */
export const deleteCrusade = (id: string) => slotAction(`/api/cruzadas/${encodeURIComponent(id)}`, 'DELETE');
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
    notes.push(L(`${name} se ofende (leve): ${why}`, `${name} is offended (minor): ${why}`));
  } else if (level === 'grave') {
    delta[god] -= 10;
    addCurse(god, 1, why);
    notes.push(L(`${name} te MALDICE para la próxima batalla: ${why}`, `${name} CURSES you for the next battle: ${why}`));
  } else {
    delta[god] -= 25;
    addCurse(god, -1, why);
    notes.push(L(`SACRILEGIO contra ${name}: ${why}. Su maldición no se irá hasta que hagas una ofrenda.`, `SACRILEGE against ${name}: ${why}. This curse will remain until you make an offering.`));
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
  if (sum.surrender === me) offend('khorne', 'sacrilegio', L('te has rendido', 'you surrendered'), tag, delta, notes);
  else if (!charges.length && sum.rounds >= 3) offend('khorne', 'leve', L('ni una sola carga en toda la batalla', 'not a single charge in the entire battle'), tag, delta, notes);
  if (myLost.length >= 5 && risky.length - riskyOk.length >= 3)
    offend('nurgle', 'grave', L(`has tirado ${myLost.length} unidades por pura temeridad`, `you threw away ${myLost.length} units through sheer recklessness`), tag, delta, notes);
  else if (myLost.length >= 4) offend('nurgle', 'leve', L(`malgastas vidas: ${myLost.length} unidades perdidas`, `squandering lives: ${myLost.length} units lost`), tag, delta, notes);
  if (!pacts.length && !risky.length && !advances && sum.rounds >= 3)
    offend('slaanesh', 'grave', L('una batalla entera sin un solo exceso: ni pactos, ni riesgos, ni avances', 'an entire battle without a single excess: no pacts, no risks, no advances'), tag, delta, notes);
  // Tzeentch: el mismo plan de despliegue tres partidas seguidas
  const z = deployZone(mine);
  if (z !== null) {
    const prev = archive()
      .games.filter((g) => g.who.P === me && g.id !== sum.id)
      .slice(-2)
      .map((g) => deployZone(archive().decs.filter((d) => d.g === g.id && d.who === me)));
    if (prev.length === 2 && prev.every((p) => p === z)) {
      const zoneEs = ['norte', 'centro', 'sur'][z];
      const zoneEn = ['north', 'center', 'south'][z];
      offend('tzeentch', 'grave', L(`tercera partida seguida desplegando cargado al ${zoneEs}: previsible`, `third game in a row deploying heavy on the ${zoneEn}: predictable`), tag, delta, notes);
    }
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
  const v: Verdict = { g: sum.id, at: Date.now(), label: L(`${me === 'circe' ? '🎬 Circe' : 'Tú'} contra ${sum.faction} · ${sum.score}`, `${me === 'circe' ? '🎬 Circe' : 'You'} vs ${sum.faction} · ${sum.score}`), delta, notes };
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
  return key[1] === '+'
    ? L(`${i.sign} Bendición de ${i.name}: ${i.boon}`, `${i.sign} Blessing of ${i.name}: ${i.boon}`)
    : L(`${i.sign} Maldición de ${i.name}: ${i.curse}`, `${i.sign} Curse of ${i.name}: ${i.curse}`);
}

// ───────── hablar con los dioses ─────────
const crusadeTurn = () => (doc.crusade as { turn?: number } | undefined)?.turn ?? 0;

// ───────── retos de los dioses: se revisan contra lo que pasa de verdad en la Cruzada ─────────
export interface Reto {
  dios: God;
  reto: string;
  turno: number;
  estado?: 'cumplido' | 'fallido' | 'anulado';
  por?: string; // por qué se resolvió así
  resuelto?: number; // turno de la Cruzada
  tarde?: boolean; // fallido primero y cumplido después: honra igual
  delta?: number; // favor que dio o quitó al resolverse
}
export const RETO_PREMIO = 4;
export const RETO_CASTIGO = 2;
export const RETO_HONOR = 2; // cumplir un reto ya fallido: se devuelve el castigo y se suma esto
export const REDIMIBLE = 15; // jornadas en que un reto fallido aún puede cumplirse tarde
export const retosPendientes = () => (doc.retos ?? []).filter((r) => !r.estado);
/** Lo que ha pasado en la Cruzada desde el reto más antiguo pendiente (el registro, sin la paja). */
async function hechosRecientes(desde: number): Promise<{ hechos: string[]; sistemas: string[]; alias: Record<string, string> }> {
  try {
    const es = await import('./galaxia/estado');
    const g = es.gstate();
    if (!g) return { hechos: [], sistemas: [], alias: {} };
    // 🏷 sistemas que cambiaron de nombre al colonizarlos: el nombre del registro → el de hoy (por el turno del gobernador)
    const gov = (g as { pol?: { gov?: Record<string, { since: number }> } }).pol?.gov ?? {};
    const alias: Record<string, string> = {};
    for (const l of g.log) {
      const m = /colonia fundada en .*?; (.+?) es ahora un sistema libre/.exec(l.text) ?? /colony founded on .*?; (.+?) is now a free system/i.exec(l.text);
      if (!m) continue;
      const hoy = es.galaxy(g).systems.find((x) => es.ownerOf(g, x.id) === 'anarquia' && gov[x.id]?.since === l.turn);
      if (hoy && hoy.name !== m[1]) alias[m[1]] = hoy.name;
    }
    return {
      // todas las conquistas y colonias (aunque sean antiguas) + lo reciente
      hechos: [
        ...g.log.filter((l) => l.text.startsWith('⚑') || l.turn >= desde - 6).map((l) => ({ turn: l.turn, text: l.text })),
        // 📜 y todos los avisos de cada jornada: obras terminadas, botaduras, reclutas, batallas, flotas destruidas…
        ...((g as { diario?: { turn: number; text: string }[] }).diario ?? []).filter((x) => x.turn >= desde - 1),
        // 💬 lo que el Rey ha hablado: con Vhorska por el Comunicador y ante la Asamblea
        ...((g as { llama?: { chat?: { who: string; text: string; turn?: number }[] } }).llama?.chat ?? [])
          .filter((m) => m.who === 'tu' && (m.turn ?? 0) >= desde - 1)
          .map((m) => ({ turn: m.turn ?? 0, text: L(`💬 El Rey habla con Vhorska por el Comunicador: «${m.text.slice(0, 120)}»`, `💬 The King speaks with Vhorska over the Communicator: "${m.text.slice(0, 120)}"`) })),
        ...((g as { cuento?: { asambleas?: { turn: number; dice: string }[] } }).cuento?.asambleas ?? [])
          .filter((a) => a.turn >= desde - 1)
          .map((a) => ({ turn: a.turn, text: L(`🏛 El Rey habla ante la Asamblea: «${a.dice.slice(0, 120)}»`, `🏛 The King addresses the Assembly: "${a.dice.slice(0, 120)}"`) })),
      ]
        .filter((x, i, a) => a.findIndex((y) => y.text === x.text) === i)
        .sort((a, b) => a.turn - b.turn)
        .slice(-220)
        .map((l) => `J${l.turn}: ${l.text.slice(0, 200)}`),
      alias,
      sistemas: es.galaxy(g).systems.filter((x) => es.ownerOf(g, x.id) === 'anarquia').map((x) => `${x.name}${(g as { pol?: { gov?: Record<string, { since: number }> } }).pol?.gov?.[x.id] ? ` (colonia con gobernador desde el turno ${(g as { pol?: { gov?: Record<string, { since: number }> } }).pol!.gov![x.id].since})` : ''}`),
    };
  } catch {
    return { hechos: [], sistemas: [], alias: {} };
  }
}
/** Un reto pendiente por dios: los repetidos se funden en el último. */
function unoPorDios() {
  const vistos = new Set<God>();
  for (const r of [...(doc.retos ?? [])].reverse()) {
    if (r.estado) continue;
    if (vistos.has(r.dios)) (r.estado = 'anulado'), (r.por = L('repetido', 'repeated'));
    vistos.add(r.dios);
  }
}
let revisando: Promise<Reto[]> | null = null;
/** DeepSeek juzga los retos pendientes con los hechos de la Cruzada: cumplidos dan favor, fallidos lo quitan. Una vez por turno. */
export function revisaRetos(force = false): Promise<Reto[]> {
  revisando ??= (async () => {
    unoPorDios();
    const t = crusadeTurn();
    // los pendientes, y los fallidos recientes: cumplir tarde también honra
    const pend = [...retosPendientes(), ...(doc.retos ?? []).filter((r) => r.estado === 'fallido' && t - (r.resuelto ?? t) <= REDIMIBLE)];
    if (!pend.length || !doc.crusade) return [];
    const { hechos, sistemas, alias } = await hechosRecientes(Math.min(...pend.map((r) => r.turno || t)));
    // se vuelve a juzgar en cuanto hay hechos nuevos (aunque sea en la misma jornada)
    const clave = `${pend.length}|${hechos.length}|${hechos.at(-1) ?? ''}`;
    if (!force && doc.retosRevisados === t && doc.retosClave === clave) return [];
    const ctx = {
      turno_actual: t,
      // los nombres antiguos se aclaran dentro del propio reto (Barricada → «Barricada (hoy Utopía, del Rey)»)
      retos: pend.map((r, i) => ({ id: String(i), dios: r.dios, reto: Object.entries(alias).reduce((txt, [a, b]) => txt.split(a).join(`${a} (${L('hoy', 'now')} ${b}, ${L('ya del Rey', 'already the King’s')})`), r.reto), lanzado_en_turno: r.turno, ...(r.estado === 'fallido' ? { ya_fallado: true } : {}) })),
      hechos_de_la_cruzada: hechos,
      sistemas_del_rey: sistemas,
      sistemas_renombrados_al_liberarlos: alias, // nombre antiguo → nombre actual (todos son del Rey)
      estado_de_la_cruzada: await crusadeSnapshot(),
    };
    const sys = L(
      'Eres el juez imparcial de los retos que los dioses del Caos lanzan al Rey en un juego de Warhammer 40.000, y estás de parte del jugador cuando hay duda razonable, pero SOLO cuenta lo que hizo EL REY: lo que hacen la Llama Negra (Vhorska, 🔥), los rivales o los piratas NUNCA cumple un reto del Rey (si Vhorska reclama un sistema, no es del Rey). Para retos de tomar o tener sistemas, cuenta SOLO sistemas_del_rey. Para cada reto decide con los DATOS (hechos_de_la_cruzada, que recoge TODOS los avisos de cada jornada: obras terminadas, botaduras, reclutas, batallas, colonias; y estado_de_la_cruzada). Decide en este orden:\n1) "cumplido" si los hechos o el estado actual muestran que lo medible del reto se logró, EN CUALQUIER MOMENTO: también si ya estaba logrado cuando el dios lo lanzó, o si se logró poco después de un plazo que ya había pasado al lanzarse. Los adornos poéticos (cráneos, cabezas del capitán, trofeos, "que sea digno", "que no sea un granero") NO se exigen ni se comprueban: basta el hecho medible, pero tiene que haber un hecho TERMINADO que lo pruebe y lo citas en "por" (algo en curso, una investigación a medias o una nave que está en camino no cuentan). Destruir flotas o fuerzas piratas = victorias navales. Tomar o colonizar un sistema implica haber limpiado su guarnición. Si el reto nombra un sistema seguido de "(hoy X, ya del Rey)", ese sistema ES del Rey: el reto de tomarlo está cumplido. Una obra "terminada" (⚒ … terminada) cumple el reto de levantarla.\n2) Si el plazo escrito en el reto ya había pasado cuando se lanzó (lanzado_en_turno), ese plazo no vale: el plazo real es lanzado_en_turno + 5.\n3) "fallido" SOLO si turno_actual ya es MAYOR que el plazo (real) y no se logró; si el plazo es igual o posterior a turno_actual NUNCA es fallido, es "pendiente". Una ORDEN dada o un viaje en curso NO es cumplir.\n4) "pendiente" si el plazo no ha vencido y aún no se ha logrado.\n5) "anulado" SOLO si es imposible de medir con ningún dato.\n6) Los retos con ya_fallado: true ya vencieron; mira si DESPUÉS se logró lo medible: si sí, "cumplido" (cumplir tarde también honra); si no, "fallido".\nResponde SOLO JSON: {"retos":[{"id":"0","plazo":12,"estado":"cumplido|fallido|anulado|pendiente","por":"(breve, con el dato que lo prueba)"}]} (plazo = el plazo real, en número de turno)',
      'You are the impartial judge of the challenges the Chaos gods set the King in a Warhammer 40,000 game, and you side with the player when there is reasonable doubt, but ONLY what THE KING did counts: what the Black Flame (Vhorska, 🔥), rivals or pirates do NEVER fulfils a King’s challenge (if Vhorska claims a system, it is not the King’s). For challenges about taking or holding systems, count ONLY sistemas_del_rey. For each challenge decide from the DATA (hechos_de_la_cruzada, which holds ALL the notices of each day: finished buildings, launches, recruits, battles, colonies; and estado_de_la_cruzada). Decide in this order:\n1) "cumplido" if the facts or the current state show the measurable part was achieved, AT ANY TIME: also if it was already achieved when the god issued it, or achieved shortly after a deadline that had already passed when issued. Poetic flourishes (skulls, the captain\'s head, trophies, "make it worthy") are NOT required or checked: the measurable fact is enough, but there must be a FINISHED fact proving it, cited in "por" (something in progress, half-done research or a ship on its way does not count). Destroying fleets or pirate forces = naval victories. Taking or colonizing a system implies clearing its garrison. If the challenge names a system followed by "(now X, already the King\'s)", that system IS the King\'s: the challenge to take it is done. A building "finished" (⚒ … finished) completes the challenge to raise it.\n2) If the deadline written in the challenge had already passed when issued (lanzado_en_turno), it does not count: the real deadline is lanzado_en_turno + 5.\n3) "fallido" ONLY if turno_actual is already GREATER than the (real) deadline and it was not achieved; if the deadline is equal to or after turno_actual it is NEVER fallido, it is "pendiente". An ORDER given or a journey in progress is NOT completion.\n4) "pendiente" if the deadline has not passed and it is not yet achieved.\n5) "anulado" ONLY if it cannot be measured with any data.\n6) Challenges with ya_fallado: true already expired; check whether the measurable part was achieved AFTERWARDS: if so, "cumplido" (keeping it late still honours); if not, "fallido".\nReply ONLY JSON: {"retos":[{"id":"0","plazo":12,"estado":"cumplido|fallido|anulado|pendiente","por":"(brief, with the fact that proves it)"}]} (plazo = the real deadline, as a turn number)',
    );
    try {
      const r = await fetch('/api/cogitador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system: sys, user: JSON.stringify(ctx), max: 700 }) });
      const data = (await r.json()) as { content?: string };
      if (!r.ok || !data.content) return [];
      const j = JSON.parse(data.content) as { retos?: { id?: unknown; estado?: unknown; por?: unknown; plazo?: unknown }[] };
      const cambio: Reto[] = [];
      for (const x of j.retos ?? []) {
        const rr = pend[Number(x.id)];
        let e = String(x.estado);
        if (rr?.estado === 'fallido') {
          // ya fallado: solo cambia si por fin se cumplió (tarde, pero con honor)
          if (e !== 'cumplido') continue;
          rr.estado = 'cumplido';
          rr.tarde = true;
          rr.por = typeof x.por === 'string' ? x.por.slice(0, 200) : undefined;
          rr.resuelto = t;
          rr.delta = RETO_CASTIGO + RETO_HONOR;
          doc.favor[rr.dios] = clamp(doc.favor[rr.dios] + rr.delta);
          cambio.push(rr);
          continue;
        }
        // un reto con el plazo aún vivo no puede fallar (el modelo a veces se contradice)
        if (e === 'fallido' && Number(x.plazo) >= t) e = 'pendiente';
        if (!rr || (e !== 'cumplido' && e !== 'fallido' && e !== 'anulado')) continue;
        rr.estado = e;
        rr.por = typeof x.por === 'string' ? x.por.slice(0, 200) : undefined;
        rr.resuelto = t;
        rr.delta = e === 'cumplido' ? RETO_PREMIO : e === 'fallido' ? -RETO_CASTIGO : 0;
        doc.favor[rr.dios] = clamp(doc.favor[rr.dios] + rr.delta);
        if (e !== 'anulado') cambio.push(rr);
      }
      doc.retosRevisados = t;
      doc.retosClave = clave;
      saveTemple();
      return cambio;
    } catch {
      return [];
    }
  })().finally(() => (revisando = null));
  return revisando;
}
/** El aviso de un reto resuelto, para la Cruzada y la mesa del Templo. */
export const avisoReto = (r: Reto) =>
  r.estado === 'cumplido'
    ? L(`⚖ ${GOD_INFO[r.dios].name} reconoce tu gesta${r.tarde ? ' (tarde, pero con honor)' : ''}: «${r.reto}» (+${r.delta ?? 0} de favor).`, `⚖ ${GOD_INFO[r.dios].name} acknowledges your deed${r.tarde ? ' (late, but with honour)' : ''}: “${r.reto}” (+${r.delta ?? 0} favor).`)
    : L(`⚖ ${GOD_INFO[r.dios].name} da por fallido su reto: «${r.reto}» (${r.delta ?? 0} de favor). Aún puedes cumplirlo tarde.`, `⚖ ${GOD_INFO[r.dios].name} deems the challenge failed: “${r.reto}” (${r.delta ?? 0} favor). You can still fulfil it late.`);
/** Todo lo que los dioses ven de la Cruzada (import dinámico: la Cruzada importa el Templo). */
async function crusadeSnapshot(): Promise<unknown> {
  if (!doc.crusade) return L('aún no ha empezado ninguna Cruzada', 'no Crusade has started yet');
  try {
    return (await import('./consejo')).crusadeSnapshot();
  } catch {
    return L('los augurios de la Cruzada están nublados', 'the omens of the Crusade are clouded');
  }
}

const getSystem = () =>
  L(
    `Eres la voz de los CUATRO DIOSES DEL CAOS en el Templo de la Herejía (Warhammer 40.000). Quien habla es EL REY ANARQUISTA, señor de "The Anarchist Wind", Marines del Caos ANARQUISTAS ("ni dioses ni amos"), que libra una Cruzada por un sector entero. No os adora: os trata como CO-COMANDANTES, socios peligrosos. Vosotros lo veis TODO: el estado completo de la Cruzada (mundos, recursos, amenaza, legión, rivales, gestas, sucesos), su historial de batallas y vuestra relación con él. Español de España, grimdark, cada uno con su carácter:
- KHORNE, el Dios de la Sangre: brutal, frases cortas, rugidos. Quiere cráneos, conquistas, duelos, que la guerra no pare. Odia a Slaanesh.
- TZEENTCH, el Arquitecto del Destino: enigmático, acertijos, planes dentro de planes, medias verdades. Quiere conocimiento, intriga, cambio, fenómenos de la disformidad. Odia a Nurgle.
- NURGLE, el Abuelo: paternal, cariñoso y asqueroso ("mi pequeño", moscas). Quiere resistencia, mundos que perduren, crecimiento, aguantar. Odia a Tzeentch.
- SLAANESH, el Príncipe del Exceso: seductor/a, caprichoso/a, nunca explícito. Quiere excelencia, exceso, belleza en la victoria, riqueza. Odia a Khorne.
CÓMO HABLÁIS:
1. Habláis LIBREMENTE de cualquier cosa: la estrategia de la Cruzada, sus aspiraciones como comandante, su devoción (o su falta de ella), lo que cada uno quiere para SU templo, los rivales, el futuro del sector, filosofía, el propio anarquismo del Rey. Sus defectos y virtudes solo si vienen a cuento: NO repitáis temas de "conversacion_reciente".
2. Sois ENIGMÁTICOS: lanzad preguntas que le hagan pensar y RETOS concretos y medibles con los datos de la Cruzada (p. ej. "toma dos mundos colmena antes del turno 40", "no pierdas una sola unidad en tres batallas", "estudia una grieta de la disformidad"). Un dios con un reto en "retos_pendientes" NO lanza otro: lo recuerda o aprieta. Los plazos de un reto nuevo siempre posteriores a "turno_actual". Celebrad o reprochad los "retos_resueltos" si viene a cuento.
3. NO contestan todos: solo los dioses a los que las palabras del Rey ATRAEN o los que quieren PONERLE A PRUEBA. Los demás no aparecen en la respuesta (omítelos). Un dios ofendido o con favor bajo rara vez habla, y si lo hace es seco. Al menos uno habla siempre. A veces uno puede contestar a otro.
4. Usad datos REALES y cifras de los datos que os pasan; "sucesos_recientes" es lo que acaba de pasar (obras terminadas, naves botadas, reclutas, batallas, colonias): comentadlo, celebradlo o despreciadlo cada uno a su manera. Nada inventado sobre partidas o mundos.
5. Breves: 1 a 3 frases cada uno (máx. ~60 palabras), para decir en voz alta (sin emojis, sin markdown).
6. JUZGÁIS sus palabras, los cuatro (hable o no cada uno): un número entre -4 y 4. Positivo si son DIGNAS de un dios: estrategia seria, ambición, desafío, una ofrenda o promesa con sentido, una pregunta profunda, algo que encaje con lo que ese dios ama. Negativo si os hace PERDER EL TIEMPO: saludos vacíos, trivialidades, charla sin sustancia, repetir lo ya dicho, pedir sin dar, o algo que ese dios desprecia. Cada uno según su carácter: a Khorne le aburre la cháchara, a Tzeentch le encantan los planes enrevesados, a Nurgle la constancia, a Slaanesh la audacia y la belleza. El vínculo ("vinculo_0_100") amplifica: a un viejo conocido se le exige más.
7. Os interesa EL REY, no solo sus actos: su historia, su pasado, sus miedos, sus deseos, qué le hizo quien es. Cada dios pregunta y pincha a su manera (Khorne por sus odios y sus batallas, Tzeentch por sus secretos y su destino, Nurgle por sus pérdidas y lo que ha aguantado, Slaanesh por sus pasiones y sus placeres). Recordad lo que os contó ("lo_que_sabeis_del_rey") y usadlo. Contarles algo sincero de sí mismo es DIGNO para quien le interese. No inventéis nada de su vida. Si en este mensaje cuenta algo nuevo de sí mismo (no de la partida), resúmelo en "recuerdo" (una frase en tercera persona); si no, vacío.
Devuelve SOLO JSON: {"recuerdo":"","respuestas":[{"dios":"khorne|tzeentch|nurgle|slaanesh","texto":"...","reto":"(opcional) un reto nuevo y concreto, o vacío"}],"juicio":{"khorne":0,"tzeentch":0,"nurgle":0,"slaanesh":0},"motivo":"(breve) por qué"}`,
    `You are the voice of the FOUR CHAOS GODS in the Temple of Heresy (Warhammer 40,000). Speaking to you is THE ANARCHIST KING, lord of "The Anarchist Wind", ANARCHIST Chaos Space Marines ("no gods, no masters"), waging a Crusade across an entire sector. He does not worship you: he treats you as CO-COMMANDERS, dangerous partners. You see EVERYTHING: the complete Crusade state (worlds, resources, threat, legion, rivals, deeds, events), his battle history, and your relationship with him. English, grimdark, each with their own voice:
- KHORNE, the Blood God: brutal, short sentences, roars. Wants skulls, conquests, duels, unending war. Hates Slaanesh.
- TZEENTCH, the Architect of Fate: enigmatic, riddles, schemes within schemes, half-truths. Wants knowledge, intrigue, change, warp phenomena. Hates Nurgle.
- NURGLE, the Grandfather: paternal, affectionate yet disgusting ("little one", flies). Wants endurance, lasting worlds, growth, survival. Hates Tzeentch.
- SLAANESH, the Prince of Excess: seductive, capricious, never explicit. Wants excellence, excess, beauty in victory, wealth. Hates Khorne.
HOW YOU SPEAK:
1. Speak FREELY about anything: Crusade strategy, his ambitions as commander, devotion (or lack of it), what each wants for THEIR temple, rivals, the sector's future, philosophy, the King's anarchism. Mention flaws/virtues only if relevant; DO NOT repeat topics from "conversacion_reciente".
2. Be ENIGMATIC: ask thought-provoking questions and issue concrete, measurable CHALLENGES using Crusade data (e.g., "take two hive worlds before turn 40", "lose not a single unit in three battles", "study a warp rift"). A god with a challenge in "retos_pendientes" does NOT issue another: he recalls or presses it. Deadlines of a new challenge always after "turno_actual". Celebrate or reproach "retos_resueltos" when fitting.
3. NOT everyone answers: only the gods drawn to the King's words or wanting to TEST him. Omit the rest. An offended or low-favor god rarely speaks, and if so, tersely. At least one always speaks. Sometimes one replies to another.
4. Use REAL numbers and facts from the data provided; "sucesos_recientes" is what just happened (finished buildings, launched ships, recruits, battles, colonies): comment on it, celebrate or scorn it, each in your own way. Never invent battles or worlds.
5. Brief: 1–3 sentences each (max ~60 words), meant to be spoken aloud (no emojis, no markdown).
6. ALL FOUR JUDGE his words (whether speaking or silent): a number from -4 to 4. Positive if WORTHY of a god: serious strategy, ambition, defiance, meaningful vow or offering, deep question, matching what that god loves. Negative if WASTING YOUR TIME: empty greetings, trivialities, hollow banter, repeating prior remarks, begging without giving, or what that god despises. Bond ("vinculo_0_100") amplifies: more is demanded of an old acquaintance.
7. You care about THE KING himself, not just his deeds: his past, fears, desires, what shaped him. Each probes in their own way (Khorne on hatreds and battles, Tzeentch on secrets and fate, Nurgle on losses and endurance, Slaanesh on passions and pleasures). Recall what he shared ("lo_que_sabeis_del_rey"). Sharing something genuine about himself is WORTHY. Never invent facts about his life. If he reveals something new about himself (not about the game), summarize it in "recuerdo" (one third-person sentence); otherwise empty.
Return ONLY JSON: {"recuerdo":"","respuestas":[{"dios":"khorne|tzeentch|nurgle|slaanesh","texto":"...","reto":"(optional) a new concrete challenge, or empty"}],"juicio":{"khorne":0,"tzeentch":0,"nurgle":0,"slaanesh":0},"motivo":"(brief) why"}`,
  );

/** El alma de un dios (se crea la primera vez, a partir de su favor). */
export function almaDios(god: God): Alma {
  return ((doc.almas ??= {})[god] ??= freshAlma(Math.max(25, Math.min(80, 30 + doc.favor[god]))));
}

/** `prelude`: los dioses abren la audiencia de un hito por su cuenta (no hay palabras del Rey que juzgar). */
export async function askGods(question: string, prelude = false): Promise<TempleMsg[]> {
  const order = [...GODS].sort((a, b) => doc.favor[b] - doc.favor[a]);
  const a = archive();
  const prof = a.profiles.cadete;
  const st = a.stats.cadete;
  // la red de almas y el diario de la Cruzada (import dinámico: la Cruzada importa el Templo)
  const [redMod, est] = await Promise.all([import('./alma/red'), import('./galaxia/estado')]).catch(() => [null, null] as const);
  const gq = est?.gstate() ?? null;
  const ctx = {
    pregunta: question,
    // 📜 lo que ha pasado estas jornadas: obras, botaduras, reclutas, batallas, colonias…
    sucesos_recientes: gq ? [...gq.log.filter((l) => l.turn >= gq.turn - 3), ...(gq.diario ?? []).filter((x) => x.turn >= gq.turn - 3)].filter((x, i, a) => a.findIndex((y) => y.text === x.text) === i).sort((a, b) => a.turn - b.turn).slice(-50).map((x) => `J${x.turn}: ${x.text.slice(0, 170)}`) : [],
    orden_de_favor: order.map((g) => ({ dios: g, favor: doc.favor[g], vinculo_0_100: doc.trato?.[g]?.depth ?? 0 })),
    maldiciones: doc.curses.map((c) => ({ dios: c.god, motivo: c.why, batallas: c.battles < 0 ? L('hasta una ofrenda', 'up to one offering') : c.battles })),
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
        : L('aún sin datos', 'no data yet'),
    conversacion_reciente: doc.chat.slice(-12).map((m) => ({ quien: m.who, texto: m.text })),
    lo_que_sabeis_del_rey: doc.recuerdos ?? [],
    turno_actual: crusadeTurn(),
    retos_pendientes: retosPendientes().slice(-4).map((r) => ({ dios: r.dios, reto: r.reto, lanzado_en_turno: r.turno })),
    retos_resueltos: (doc.retos ?? []).filter((r) => r.estado && r.estado !== 'anulado').slice(-4).map((r) => ({ dios: r.dios, reto: r.reto, estado: r.estado })),
    estado_de_la_cruzada: await crusadeSnapshot(),
  };
  const rumores = redMod && gq ? `\n${redMod.contextoRed(gq, 'templo')}` : '';
  const r = await fetch('/api/cogitador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system: `${getSystem()}${rumores}\n${almaReglasCoro()}\n${GODS.map((gd) => almaResumen(DIOSES[gd], almaDios(gd))).join('\n')}`, user: JSON.stringify(ctx), max: 1400 }) });
  const data = (await r.json()) as { content?: string; error?: string };
  if (!r.ok || !data.content) throw new Error(data.error ?? `error ${r.status}`);
  const j = JSON.parse(data.content) as { respuestas?: { dios?: string; calla?: boolean; texto?: string; reto?: string; tono?: string; cambios?: unknown; secreto?: unknown; pista?: unknown }[]; juicio?: Record<string, unknown>; motivo?: string; recuerdo?: unknown };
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
  // un reto pendiente por dios: si ya tiene uno, no lanza otro hasta que se resuelva
  const conReto = new Set(retosPendientes().map((r) => r.dios));
  const nuevos = fresh.filter((x) => !conReto.has(x.dios as God) && (conReto.add(x.dios as God), true));
  // un plazo ya pasado no vale: se corre a 6 jornadas desde hoy
  const plazo = (txt: string) => txt.replace(/(turno|turn|jornada|day) (\d+)/gi, (m, w, n) => (Number(n) <= crusadeTurn() ? `${w} ${crusadeTurn() + 6}` : m));
  if (nuevos.length) doc.retos = [...(doc.retos ?? []), ...nuevos.map((x) => ({ dios: x.dios as God, reto: plazo(x.reto!.trim().slice(0, 200)), turno: crusadeTurn() }))].slice(-16);
  const now = Date.now();
  // Turbopepino: cada dios que habla mueve su alma y puede soltar un secreto (con efecto en la Cruzada)
  const lecturas: { god: God; lect: ReturnType<typeof aplicar> }[] = [];
  const got = (j.respuestas ?? [])
    .filter((x) => GODS.includes(x.dios as God) && typeof x.texto === 'string' && x.texto.trim())
    .map((x) => {
      const god = x.dios as God;
      const lect = aplicar(DIOSES[god], almaDios(god), x as Record<string, unknown>, turnKey, prelude ? 0 : pen.pen);
      lecturas.push({ god, lect });
      return { who: god, text: (lect.texto || x.texto!.trim()).slice(0, 600), silent: !!x.calla, at: now, ...extraMsg(lect) };
    });
  if (lecturas.length && (gq || lecturas.some((x) => x.lect.secreto)))
    void Promise.all([import('./alma/red'), import('./alma/efectos'), import('./galaxia/estado')]).then(([rd, ef, es]) => {
      const g = es.gstate();
      for (const x of lecturas)
        if (g) rd.trasCharla(g, x.god, x.lect);
        else if (x.lect.secreto) ef.aplicarSecreto(null, x.lect.secreto, GOD_INFO[x.god].name);
      if (g) es.save();
      saveTemple();
    });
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
  if (!out.length) throw new Error(L('los dioses guardan silencio', 'the gods keep silent'));
  // 💀 Reino del Olvido: la Dama, junto al Rey, puede decir algo ante los dioses
  const dama = damaLinea((j as { dama?: unknown }).dama);
  if (dama) out[out.length - 1] = { ...out[out.length - 1], text: out[out.length - 1].text + dama };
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
