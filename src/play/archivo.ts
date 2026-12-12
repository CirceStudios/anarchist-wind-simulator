// ARCHIVO TÁCTICO: lo que las IAs saben de sus rivales (el cadete, Circe y el Cogitador).
// · Decisiones: cada jugada, sacada de las grabaciones (micrófonos de tap.ts al repetir la partida en silencio).
// · Estadísticas y perfil psicológico (seis ejes + mezcla de Dioses del Caos), calculados aquí, exactos.
// · Fortalezas, debilidades, patrones, lecciones y contramedidas: detectores locales + lo que propone DeepSeek.
// · Consulta por etiquetas: el juego etiqueta el momento, DeepSeek añade las suyas (para la siguiente consulta),
//   se comparan (exactas, sinónimos y parecidas) y se devuelve un informe recortado para su autovaloración.
// Se guarda en el servidor local (data/archivo.json); si no hay servidor, en el navegador.
import { L } from '../i18n';
import { battle, withBattleContext } from './battle';
import { awHeaders, reloadIfStale } from './reset';
import type { Game, Side } from './game';
import { isVehicle, PHASE_NAME, squads, terrainPolys, unitName, withGameContext } from './game';
import { withFlowContext } from './flow';
import * as Mi from './missions';
import { Session, type SavedGame } from './session';
import { tap, type TapEvent } from './tap';
import { archiveVisibility, hiddenKeysOf, visibilityKey, type Visibility } from './archivePrefs';
import { saveDeadline } from './crusadeSave';

export type Player = 'cadete' | 'circe' | 'cogitador';
export const PLAYER_NAME: Record<Player, string> = {
  get cadete() {
    return L('El Rey Anarquista', 'The Anarchist King');
  },
  circe: 'Circe',
  get cogitador() {
    return L('el Cogitador', 'the Cogitator');
  },
};
type Who = Player | 'motor';

/** Una jugada registrada. */
export interface Dec {
  g: string; // partida
  who: Who;
  vs: Who;
  r: number;
  ph: string;
  k: TapEvent['k'];
  u?: string; // unidad (nombre)
  t?: string; // objetivo (nombre)
  tt?: 'personaje' | 'vehiculo' | 'tropa';
  p?: number;
  ok?: boolean;
  dmg?: number;
  kills?: number;
  d?: number;
  adv?: boolean;
  fb?: boolean;
  key?: string;
  char?: boolean;
  sit: -1 | 0 | 1; // va perdiendo / igualado / ganando (5 PV o más)
  after?: boolean; // en el turno siguiente a perder una unidad propia
  fwd?: number; // fin de turno: cuánto ha avanzado (0 = su borde, 1 = el del rival)
  cover?: number; // fin de turno: fracción de unidades en ruinas
  res?: number; // unidades en la Reserva
  cp?: number;
  held?: number;
  zone?: [number, number, number]; // despliegue: unidades al norte, centro y sur
}

export interface GameSum {
  id: string;
  date: string;
  mode: 'libre' | 'pelicula';
  who: { P: Who; E: Who };
  faction: string;
  map: string;
  primary: string;
  winner: Who | 'empate';
  score: string;
  rounds: number;
  undos?: number;
  think?: number; // segundos medios por decisión (solo el cadete)
  thinkBy?: Record<string, number>;
  surrender?: Who;
}

export type Kind = 'fortaleza' | 'debilidad' | 'patron' | 'leccion' | 'contramedida';
export interface Entry {
  id: string;
  about: Player;
  by?: Player; // quién lo apuntó (las de la IA)
  kind: Kind;
  text: string;
  tags: string[];
  n: number; // evidencia
  conf: number; // 0..1
  at: number;
  src: 'datos' | 'ia';
  key?: string; // detector que la mantiene
  para?: string; // contramedida → entrada que explota
  uses?: number;
  wins?: number;
  hidden?: boolean;
}

export interface Axes {
  agresion: number;
  riesgo: number;
  paciencia: number;
  objetivos: number;
  adaptabilidad: number;
  tilt: number;
}
export interface Profile {
  axes: Axes;
  gods: { khorne: number; tzeentch: number; nurgle: number; slaanesh: number };
  conf: number;
  games: number;
  decisions: number;
}

export interface Stats {
  games: number;
  wins: number;
  losses: number;
  decisions: number;
  turns: number;
  charges: number;
  chargeOk: number;
  risky: number; // cargas con menos del 40 %
  riskyLosing: [number, number];
  riskyWinning: [number, number];
  riskyAfter: [number, number]; // tras perder una unidad
  moves: number;
  advances: number;
  fallbacks: number;
  fwd: number;
  fwdR1: number;
  cover: number;
  reserveR1: number;
  cpLeft: number;
  strats: number;
  pacts: number;
  held: number;
  attacks: number;
  focus: number; // ataques por objetivo distinto en cada fase
  charShare: number;
  vehShare: number;
  lost: number;
  charLostEarly: number;
  unitDmg: Record<string, number>; // daño medio por partida
  firstLost: Record<string, number>; // veces que fue la primera en caer
  deploy: [number, number, number];
  think: number;
  thinkBy: Record<string, number>;
  undos: number; // por partida
  surrenders: number;
}

export interface Thought {
  at: number;
  g?: string;
  by: Player;
  about: Player;
  ctx: string;
  text: string;
  tags: string[];
  used?: string[];
}

export interface Archive {
  v: 1;
  games: GameSum[];
  decs: Dec[];
  entries: Entry[];
  profiles: Partial<Record<Player, Profile>>;
  stats: Partial<Record<Player, Stats>>;
  thoughts: Thought[];
  interest: Partial<Record<Player, string[]>>;
  hiddenKeys: string[];
  visibility?: Visibility;
  ingested: string[];
  deleted?: string[]; // entradas borradas (para que otra pestaña no las resucite)
  epoch?: string; // cambia al borrar el archivo entero
  migrated?: boolean;
}

const MAX_DECS = 12000;
const newEpoch = () => Math.random().toString(36).slice(2, 10);
const empty = (): Archive => ({ v: 1, games: [], decs: [], entries: [], profiles: {}, stats: {}, thoughts: [], interest: {}, hiddenKeys: [], ingested: [], deleted: [], epoch: 'e0' }); // la época solo cambia al borrar el archivo entero

// ───────── carga y guardado ─────────

let db: Archive = empty();
let ready: Promise<Archive> | null = null;
const LOCAL = 'aw-archivo';
const listeners = new Set<() => void>();
export const onArchive = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));
const changed = () => listeners.forEach((f) => f());
type ArchiveSync = 'pending' | 'offline' | 'conflict' | 'storage' | null;
let sync: ArchiveSync = null;
export const archiveSync = () => sync;
let resetFrom: string | undefined;
let dirty = false;
let inflight = Promise.resolve();
const setSync = (value: ArchiveSync) => { sync = value; changed(); };
const normalized = (j: Archive): Archive => {
  const visibility = archiveVisibility(j.hiddenKeys, j.visibility);
  return { ...empty(), ...j, visibility, hiddenKeys: hiddenKeysOf(visibility) };
};

export function loadArchive(): Promise<Archive> {
  if (!ready)
    ready = (async () => {
      try {
        const local = JSON.parse(localStorage.getItem(LOCAL) ?? 'null');
        if (local?.pending?.v === 1) {
          db = normalized(local.pending);
          dirty = true;
          resetFrom = local.resetFrom;
          await flushArchive();
          return db;
        }
        if (local?.v === 1) {
          db = normalized(local);
          dirty = true;
          await flushArchive();
          return db;
        }
        if (local?.confirmed?.v === 1) db = normalized(local.confirmed);
      } catch (error) {
        console.warn('[archivo] browser storage:', error);
      }
      const mine = rev;
      try {
        const r = await fetch('/api/archivo', { cache: 'no-store', signal: saveDeadline() });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j: Archive | null = await r.json();
        if (j !== null && j?.v !== 1) throw new Error('Invalid archive response');
        if (rev !== mine) return db;
        db = j ? normalized(j) : empty();
        setSync(storePending() ? null : 'storage');
      } catch (error) {
        console.warn('[archivo] load:', error);
        setSync('offline');
      }
      if (!db.migrated) {
        migrateOld();
        changed();
      }
      return db;
    })();
  return ready;
}
export const archive = () => db;

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let rev = 0;
function adopt(j: Archive) {
  const before = new Set(db.games.map((g) => g.id));
  db = normalized(j);
  if (db.games.some((g) => !before.has(g.id))) for (const p of ['cadete', 'circe', 'cogitador'] as Player[]) if (db.games.some((g) => g.who.P === p || g.who.E === p)) refreshLocal(p);
  changed();
}
function storePending() {
  try {
    if (dirty) localStorage.setItem(LOCAL, JSON.stringify({ pending: db, resetFrom }));
    else localStorage.setItem(LOCAL, JSON.stringify({ confirmed: db }));
    return true;
  } catch (error) {
    console.warn('[archivo] browser storage:', error);
    return false;
  }
}
async function putArchive() {
  if (!dirty || sync === 'conflict') return;
  const mine = rev;
  const epoch = db.epoch;
  try {
    const r = await fetch('/api/archivo', { method: 'PUT', headers: awHeaders(), body: JSON.stringify({ ...db, resetFrom }), signal: saveDeadline() });
    if (r.status === 409) {
      if (!(await reloadIfStale())) setSync('conflict');
      return;
    }
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j: Archive = await r.json();
    if (j?.v !== 1 || j.epoch !== epoch) throw new Error('Invalid archive acknowledgement');
    if (epoch === db.epoch) resetFrom = undefined;
    if (rev === mine) {
      dirty = false;
      adopt(j);
    }
    setSync(storePending() ? (dirty ? 'pending' : null) : 'storage');
  } catch (error) {
    console.warn('[archivo] save:', error);
    setSync(storePending() ? 'offline' : 'storage');
  }
}
export async function flushArchive() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  inflight = inflight.then(putArchive);
  await inflight;
}
export async function retryArchive() {
  if (dirty) return flushArchive();
  await loadArchive();
  ready = null;
  await loadArchive();
}
function save() {
  rev++;
  dirty = true;
  const stored = storePending();
  if (sync !== 'conflict') setSync(stored ? 'pending' : 'storage');
  else changed();
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void flushArchive(), 1200);
}

export async function wipeArchive() {
  await loadArchive();
  if (sync === 'conflict' || resetFrom !== undefined) return;
  resetFrom = db.epoch ?? 'e0';
  db = { ...empty(), migrated: true, epoch: newEpoch() };
  save();
  await flushArchive();
}

export function discardLocalArchive() {
  try {
    localStorage.removeItem(LOCAL);
    location.reload();
  } catch (error) {
    console.warn('[archivo] discard:', error);
    setSync('storage');
  }
}

// ───────── etiquetas ─────────

const SYN: Record<string, string> = {
  melee: 'combate',
  cuerpo_a_cuerpo: 'combate',
  cac: 'combate',
  fight: 'combate',
  pelea: 'combate',
  lucha: 'combate',
  shooting: 'disparo',
  tiro: 'disparo',
  fuego: 'disparo',
  disparos: 'disparo',
  disparar: 'disparo',
  charge: 'carga',
  cargas: 'carga',
  cargar: 'carga',
  asalto: 'carga',
  deep_strike: 'despliegue_rapido',
  deepstrike: 'despliegue_rapido',
  reserva: 'despliegue_rapido',
  reservas: 'despliegue_rapido',
  rapid_ingress: 'despliegue_rapido',
  move: 'movimiento',
  mover: 'movimiento',
  avance: 'movimiento',
  advance: 'movimiento',
  command: 'mando',
  pm: 'estratagemas',
  cp: 'estratagemas',
  estratagema: 'estratagemas',
  stratagems: 'estratagemas',
  objetivo: 'objetivos',
  objective: 'objetivos',
  objectives: 'objetivos',
  primaria: 'objetivos',
  control: 'objetivos',
  agresivo: 'agresion',
  agresividad: 'agresion',
  ataque: 'agresion',
  arriesgado: 'riesgo',
  temerario: 'riesgo',
  temeridad: 'riesgo',
  apuesta: 'riesgo',
  prudente: 'paciencia',
  defensivo: 'paciencia',
  conservador: 'paciencia',
  paciente: 'paciencia',
  personaje: 'personajes',
  characters: 'personajes',
  lider: 'personajes',
  lideres: 'personajes',
  warlord: 'personajes',
  senor_de_la_guerra: 'personajes',
  vehiculo: 'vehiculos',
  vehicle: 'vehiculos',
  tanque: 'vehiculos',
  monstruo: 'vehiculos',
  pacto: 'pactos',
  pact: 'pactos',
  pactos_oscuros: 'pactos',
  dark_pacts: 'pactos',
  cobertura: 'cobertura',
  ruinas: 'cobertura',
  ruina: 'cobertura',
  cover: 'cobertura',
  duda: 'indecision',
  dudas: 'indecision',
  deshacer: 'indecision',
  indeciso: 'indecision',
  enfado: 'tilt',
  frustracion: 'tilt',
  revancha: 'tilt',
  temprano: 'temprana',
  inicio: 'temprana',
  final: 'final',
  ultima: 'final',
  perdiendo: 'perdiendo',
  detras: 'perdiendo',
  ganando: 'ganando',
  delante: 'ganando',
  norte: 'norte',
  arriba: 'norte',
  north: 'norte',
  sur: 'sur',
  abajo: 'sur',
  south: 'sur',
  centro: 'centro',
  medio: 'centro',
  center: 'centro',
  centre: 'centro',
  flank: 'flanco',
  early: 'temprana',
  late: 'final',
  losing: 'perdiendo',
  behind: 'perdiendo',
  winning: 'ganando',
  ahead: 'ganando',
};

export const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9:]+/g, '_')
    .replace(/^_+|_+$/g, '');

/** Etiqueta normalizada: familia:valor, valor canónico. */
export function normTag(raw: string): string {
  const t = slug(raw);
  const [fam, ...rest] = t.includes(':') ? t.split(':') : ['tema', t];
  const val = rest.join('_').replace(/:/g, '_');
  if (!val) return '';
  return `${fam || 'tema'}:${SYN[val] ?? val}`;
}

function grams(s: string): Set<string> {
  const x = `  ${s} `;
  const out = new Set<string>();
  for (let i = 0; i < x.length - 2; i++) out.add(x.slice(i, i + 3));
  return out;
}
function jaccard(a: string, b: string): number {
  const A = grams(a);
  const B = grams(b);
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  return inter / (A.size + B.size - inter || 1);
}

/** Parecido entre dos etiquetas normalizadas (1 = la misma). */
export function tagSim(a: string, b: string): number {
  if (a === b) return 1;
  const [fa, va] = a.split(':');
  const [fb, vb] = b.split(':');
  if (va === vb) return fa === fb ? 1 : 0.7;
  if (va === fb || vb === fa) return 0.6; // flanco:norte ~ tema:flanco
  const j = jaccard(va, vb);
  if (va.includes(vb) || vb.includes(va)) return fa === fb ? 0.75 : 0.55;
  if (j >= 0.45) return (fa === fb ? 0.85 : 0.6) * j;
  return 0;
}

/** Etiquetas sacadas de un texto libre (para lecciones antiguas y de la IA sin etiquetas). */
export function tagsFromText(text: string): string[] {
  const t = slug(text).replace(/_/g, ' ');
  const out = new Set<string>();
  const add = (re: RegExp, tag: string) => re.test(t) && out.add(tag);
  add(/carg|charg/, 'accion:carga');
  add(/dispar|fuego|tiro|shoot|fire/, 'fase:disparo');
  add(/combate|cuerpo a cuerpo|melee|fight/, 'fase:combate');
  add(/objetiv|primar/, 'tema:objetivos');
  add(/deep strike|reserva|rapid ingress|reserve/, 'tema:despliegue_rapido');
  add(/despliega|despliegue|deploy/, 'fase:despliegue');
  add(/flanco|flank/, 'tema:flanco');
  add(/personaje|lider|warlord|senor|character|leader/, 'tema:personajes');
  add(/vehiculo|tanque|lancer|dreadnought|vehicle|tank|monster/, 'tema:vehiculos');
  add(/pacto|pact/, 'tema:pactos');
  add(/estratagema| pm |command re|stratagem|\bcp\b/, 'tema:estratagemas');
  add(/cobertura|ruina|cover|ruin/, 'tema:cobertura');
  add(/arriesg|temerar|probabilidad|risk|reckless|odds/, 'rasgo:riesgo');
  add(/agresiv|empuja|avanza|aggress|push|advance/, 'rasgo:agresion');
  add(/norte|north/, 'flanco:norte');
  add(/sur\b|south\b/, 'flanco:sur');
  add(/ronda 1|primera ronda|round 1|first round/, 'ronda:temprana');
  return [...out];
}

// ───────── extracción de una grabación ─────────

const whoOf = (s: SavedGame): { P: Who; E: Who } => (s.cfg.film ? { P: 'circe', E: 'cogitador' } : { P: 'cadete', E: s.cfg.brain === 'deepseek' ? 'cogitador' : 'motor' });
export const gameId = (s: SavedGame) => `${s.seed}:${s.cfg.film ? 'f' : 'l'}`;

function inRuins(x: number, y: number): boolean {
  for (const T of terrainPolys()) {
    const P = T.P;
    let inside = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i].y > y !== P[j].y > y && x < ((P[j].x - P[i].x) * (y - P[i].y)) / (P[j].y - P[i].y) + P[i].x) inside = !inside;
    if (inside) return true;
  }
  return false;
}

const typeOf = (id: string): Dec['tt'] => (isVehicle(id) ? 'vehiculo' : Mi.isCharacterUnit(id) ? 'personaje' : 'tropa');

interface Extracted {
  sum: GameSum;
  decs: Dec[];
  g: Game;
}

/** Repite la grabación en silencio con los micrófonos puestos y devuelve sus jugadas. */
export function extract(saved: SavedGame): Extracted | null {
  return withBattleContext(() => withGameContext(() => withFlowContext(() => Mi.withMissionContext(() => extractReplay(saved)))));
}

function extractReplay(saved: SavedGame): Extracted | null {
  const who = whoOf(saved);
  const id = gameId(saved);
  const decs: Dec[] = [];
  const tilt: Record<Side, boolean> = { P: false, E: false };
  const phaseAt: string[] = [];
  let s: Session;
  const previousTap = tap.on;
  tap.on = (g, e) => {
    const side = e.side;
    const foe: Side = side === 'P' ? 'E' : 'P';
    const diff = g.vp[side] - g.vp[foe];
    const base: Dec = { g: id, who: who[side], vs: who[foe], r: g.round, ph: PHASE_NAME[g.phase as keyof typeof PHASE_NAME] ?? g.phase, k: e.k, sit: diff >= 5 ? 1 : diff <= -5 ? -1 : 0 };
    if (e.k === 'lost') {
      if (g.turn !== side) tilt[side] = true;
      decs.push({ ...base, u: unitName(e.unit!), char: e.char });
      return;
    }
    if (tilt[side] && g.turn === side) base.after = true;
    if (e.k === 'turnEnd' || e.k === 'deployed') {
      const snap = e.snap ?? [];
      const on = snap.filter((x) => !x.reserve);
      const fwdOf = (x: number) => (side === 'P' ? x / 60 : (60 - x) / 60);
      const d: Dec = { ...base, res: snap.length - on.length };
      if (on.length) {
        d.fwd = +(on.reduce((a, x) => a + fwdOf(x.x), 0) / on.length).toFixed(3);
        d.cover = +(on.filter((x) => inRuins(x.x, x.y)).length / on.length).toFixed(3);
      }
      if (e.k === 'deployed') d.zone = [on.filter((x) => x.y < 44 / 3).length, on.filter((x) => x.y >= 44 / 3 && x.y <= 88 / 3).length, on.filter((x) => x.y > 88 / 3).length];
      else {
        d.cp = e.cp;
        d.held = e.held;
        tilt[side] = false;
      }
      decs.push(d);
      return;
    }
    decs.push({
      ...base,
      u: e.unit ? unitName(e.unit) : undefined,
      t: e.target ? unitName(e.target) : undefined,
      tt: e.target ? typeOf(e.target) : undefined,
      p: e.p !== undefined ? +e.p.toFixed(3) : undefined,
      ok: e.ok,
      dmg: e.dmg,
      kills: e.kills,
      d: e.d !== undefined ? +e.d.toFixed(1) : undefined,
      adv: e.adv || undefined,
      fb: e.fb || undefined,
      key: e.key,
    });
  };
  try {
    s = new Session(saved.seed, saved.mission, saved.difficulty, saved.cfg);
    for (const inp of saved.log) {
      phaseAt.push(PHASE_NAME[s.g.phase as keyof typeof PHASE_NAME] ?? s.g.phase);
      if (inp.k === 'next') s.next(inp.a, inp.cp);
      else if (inp.k === 'arm') s.arm(inp.on, inp.key);
      else if (inp.k === 'surrender') s.surrender(inp.side);
      else s.startAction(inp.unit, inp.action);
    }
  } catch {
    return null;
  } finally {
    tap.on = previousTap;
  }
  const g = s.g;
  // tiempo de decisión (solo partidas del cadete con marcas de tiempo)
  let think: number | undefined;
  let thinkBy: Record<string, number> | undefined;
  if (!saved.cfg.film && saved.times && saved.times.length === saved.log.length) {
    const by: Record<string, number[]> = {};
    for (let i = 1; i < saved.log.length; i++) {
      const inp = saved.log[i];
      const isCp = inp.k === 'action' || inp.k === 'arm' || (inp.k === 'next' && inp.cp);
      if (!isCp) continue;
      const dt = (saved.times[i] - saved.times[i - 1]) / 1000;
      if (dt <= 0 || dt > 120) continue;
      (by[phaseAt[i]] ??= []).push(dt);
    }
    const all = Object.values(by).flat();
    if (all.length >= 5) {
      think = +(all.reduce((a, b) => a + b, 0) / all.length).toFixed(1);
      thinkBy = Object.fromEntries(
        Object.entries(by)
          .filter(([, v]) => v.length >= 3)
          .map(([k, v]) => [k, +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)]),
      );
    }
  }
  const surr = saved.log.find((i) => i.k === 'surrender') as { side: Side } | undefined;
  const sum: GameSum = {
    id,
    date: new Date(saved.savedAt || Date.now()).toISOString().slice(0, 10),
    mode: saved.cfg.film ? 'pelicula' : 'libre',
    who,
    faction: battle().scenario.faction,
    map: saved.cfg.map,
    primary: Mi.PRIMARIES[g.ms.primary]?.name ?? '',
    winner: g.over?.winner === 'P' || g.over?.winner === 'E' ? who[g.over.winner] : 'empate',
    score: `${g.vp.P}-${g.vp.E}`,
    rounds: g.round,
    undos: saved.undos,
    think,
    thinkBy,
    surrender: surr ? who[surr.side] : undefined,
  };
  return { sum, decs, g };
}

// ───────── estadísticas ─────────

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const ratio = (a: number, b: number) => (b ? a / b : 0);

export function computeStats(p: Player): Stats {
  const ds = db.decs.filter((d) => d.who === p);
  const gs = db.games.filter((g) => g.who.P === p || g.who.E === p);
  const by = (k: Dec['k']) => ds.filter((d) => d.k === k);
  const charges = by('charge');
  const risky = (xs: Dec[]) => [xs.filter((d) => (d.p ?? 1) < 0.4).length, xs.length] as [number, number];
  const turns = by('turnEnd');
  const moves = by('move');
  const attacks = by('shoot').concat(by('melee'));
  const groups = new Map<string, Dec[]>();
  for (const a of attacks) {
    const key = `${a.g}|${a.r}|${a.ph}`;
    groups.set(key, [...(groups.get(key) ?? []), a]);
  }
  const focus = avg([...groups.values()].map((xs) => xs.length / new Set(xs.map((x) => x.t)).size));
  const lost = by('lost');
  const unitDmg: Record<string, number> = {};
  for (const a of attacks) if (a.u) unitDmg[a.u] = (unitDmg[a.u] ?? 0) + (a.dmg ?? 0);
  for (const k of Object.keys(unitDmg)) unitDmg[k] = +(unitDmg[k] / Math.max(1, gs.length)).toFixed(1);
  const firstLost: Record<string, number> = {};
  for (const gid of new Set(lost.map((d) => d.g))) {
    const f = lost.find((d) => d.g === gid);
    if (f?.u) firstLost[f.u] = (firstLost[f.u] ?? 0) + 1;
  }
  const deploy: [number, number, number] = [0, 0, 0];
  for (const d of by('deployed')) if (d.zone) d.zone.forEach((n, i) => (deploy[i] += n));
  const thinkGames = gs.filter((g) => g.think !== undefined);
  const thinkBy: Record<string, number> = {};
  for (const g of thinkGames) for (const [k, v] of Object.entries(g.thinkBy ?? {})) thinkBy[k] = thinkBy[k] === undefined ? v : (thinkBy[k] + v) / 2;
  return {
    games: gs.length,
    wins: gs.filter((g) => g.winner === p).length,
    losses: gs.filter((g) => g.winner !== p && g.winner !== 'empate').length,
    decisions: ds.length,
    turns: turns.length,
    charges: charges.length,
    chargeOk: charges.filter((c) => c.ok).length,
    risky: risky(charges)[0],
    riskyLosing: risky(charges.filter((c) => c.sit < 0)),
    riskyWinning: risky(charges.filter((c) => c.sit > 0)),
    riskyAfter: risky(charges.filter((c) => c.after)),
    moves: moves.length,
    advances: moves.filter((m) => m.adv).length,
    fallbacks: moves.filter((m) => m.fb).length,
    fwd: avg(turns.filter((t) => t.fwd !== undefined).map((t) => t.fwd!)),
    fwdR1: avg(turns.filter((t) => t.r === 1 && t.fwd !== undefined).map((t) => t.fwd!)),
    cover: avg(turns.filter((t) => t.cover !== undefined).map((t) => t.cover!)),
    reserveR1: avg(by('deployed').map((d) => ratio(d.res ?? 0, (d.res ?? 0) + (d.zone ?? [0, 0, 0]).reduce((a, b) => a + b, 0)))),
    cpLeft: avg(turns.filter((t) => t.cp !== undefined).map((t) => t.cp!)),
    strats: by('strat').length,
    pacts: by('pact').length,
    held: avg(turns.filter((t) => t.held !== undefined).map((t) => t.held!)),
    attacks: attacks.length,
    focus: +focus.toFixed(2),
    charShare: ratio(attacks.filter((a) => a.tt === 'personaje').length, attacks.length),
    vehShare: ratio(attacks.filter((a) => a.tt === 'vehiculo').length, attacks.length),
    lost: lost.length,
    charLostEarly: lost.filter((d) => d.char && d.r <= 2).length,
    unitDmg,
    firstLost,
    deploy,
    think: avg(thinkGames.map((g) => g.think!)),
    thinkBy,
    undos: avg(gs.filter((g) => g.undos !== undefined).map((g) => g.undos!)),
    surrenders: gs.filter((g) => g.surrender === p).length,
  };
}

const clamp = (x: number) => Math.max(0, Math.min(100, Math.round(x)));

export function computeProfile(p: Player, st: Stats): Profile {
  const perTurn = ratio(st.charges, st.turns);
  const riskShare = ratio(st.risky, st.charges);
  const advRate = ratio(st.advances, st.moves);
  const pactRate = ratio(st.pacts, Math.max(1, st.attacks));
  const stratsPerGame = ratio(st.strats, st.games);
  const heldShare = st.held / 5;
  const rl = ratio(...st.riskyLosing);
  const rw = ratio(...st.riskyWinning);
  const ra = ratio(...st.riskyAfter);
  const agresion = clamp(100 * (0.45 * Math.min(1, perTurn / 1.2) + 0.35 * Math.min(1, st.fwd / 0.6) + 0.2 * Math.min(1, advRate / 0.5)));
  const riesgo = clamp(100 * (0.6 * riskShare + 0.2 * Math.min(1, pactRate * 3) + 0.2 * Math.min(1, advRate / 0.5)));
  const paciencia = clamp(100 * (0.4 * (1 - Math.min(1, st.fwdR1 / 0.5)) + 0.3 * Math.min(1, st.reserveR1 * 2.5) + 0.3 * Math.min(1, st.cpLeft / 3)));
  const objetivos = clamp(100 * Math.min(1, heldShare / 0.6));
  const adaptabilidad = clamp(100 * (0.5 * Math.min(1, Math.abs(rl - rw) * 2) + 0.5 * Math.min(1, stratsPerGame / 4)));
  const tilt = clamp(50 + 100 * (ra - riskShare) * (st.riskyAfter[1] >= 2 ? 1 : 0));
  const axes = { agresion, riesgo, paciencia, objetivos, adaptabilidad, tilt };
  // Dioses: Khorne = sangre y choque · Tzeentch = planes, trucos y estratagemas · Nurgle = aguante y objetivos · Slaanesh = exceso y riesgo
  const raw = {
    khorne: 0.7 * agresion + 0.3 * (100 - paciencia),
    tzeentch: 0.4 * adaptabilidad + 0.35 * clamp(st.reserveR1 * 250) + 0.25 * clamp(stratsPerGame * 25),
    nurgle: 0.5 * objetivos + 0.35 * paciencia + 0.15 * clamp(st.cover * 150),
    slaanesh: 0.65 * riesgo + 0.35 * clamp(advRate * 200),
  };
  const tot = Object.values(raw).reduce((a, b) => a + b, 0) || 1;
  const gods = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Math.round((100 * v) / tot)])) as Profile['gods'];
  return { axes, gods, conf: +Math.min(1, st.decisions / 150).toFixed(2), games: st.games, decisions: st.decisions };
}

export const GOD_TITLE: Record<keyof Profile['gods'], string> = {
  get khorne() {
    return L('Elegido de Khorne: sangre y choque', 'Chosen of Khorne: blood and shock');
  },
  get tzeentch() {
    return L('Hijo de Tzeentch: planes y trucos', 'Child of Tzeentch: schemes and tricks');
  },
  get nurgle() {
    return L('Bendecido por Nurgle: aguantar y sostener', 'Blessed by Nurgle: endure and hold');
  },
  get slaanesh() {
    return L('Favorito de Slaanesh: exceso y riesgo', 'Favored of Slaanesh: excess and risk');
  },
};
export const dominantGod = (pr: Profile) => Object.entries(pr.gods).sort((a, b) => b[1] - a[1])[0][0] as keyof Profile['gods'];

// ───────── detectores (entradas «datos») ─────────

interface Found {
  key: string;
  kind: Kind;
  text: string;
  tags: string[];
  n: number;
}
const pct = (x: number) => `${Math.round(x * 100)}%`;

function detect(p: Player, st: Stats): Found[] {
  const out: Found[] = [];
  const f = (key: string, kind: Kind, text: string, tags: string[], n: number) => out.push({ key, kind, text, tags, n });
  const who = PLAYER_NAME[p];
  if (st.charges >= 3) {
    const rs = st.risky / st.charges;
    if (rs >= 0.35)
      f(
        'riesgo_cargas',
        'debilidad',
        L(
          `${who} carga con probabilidades bajas: ${st.risky} de ${st.charges} cargas con menos del 40 %; acierta el ${pct(st.chargeOk / st.charges)}.`,
          `${who} attempts low-odds charges: ${st.risky} of ${st.charges} charges under 40%; ${pct(st.chargeOk / st.charges)} success rate.`,
        ),
        ['accion:carga', 'fase:carga', 'rasgo:riesgo'],
        st.charges,
      );
    if (rs <= 0.1 && st.charges >= 5)
      f(
        'cargas_seguras',
        'fortaleza',
        L(
          `${who} solo carga cuando le sale: ${pct(st.chargeOk / st.charges)} de cargas logradas en ${st.charges}.`,
          `${who} only commits to reliable charges: ${pct(st.chargeOk / st.charges)} success across ${st.charges} attempts.`,
        ),
        ['accion:carga', 'fase:carga', 'rasgo:paciencia'],
        st.charges,
      );
  }
  const [rl, tl] = st.riskyLosing;
  const [rw, tw] = st.riskyWinning;
  if (tl >= 3 && ratio(rl, tl) - ratio(rw, Math.max(1, tw)) >= 0.25)
    f(
      'temerario_perdiendo',
      'patron',
      L(
        `Cuando va perdiendo se vuelve temerario: ${rl} de ${tl} cargas arriesgadas yendo por detrás.`,
        `Turns reckless when behind: ${rl} of ${tl} risky charges while trailing.`,
      ),
      ['sit:perdiendo', 'rasgo:tilt', 'accion:carga'],
      tl,
    );
  const [ra, ta] = st.riskyAfter;
  if (ta >= 2 && ratio(ra, ta) >= ratio(st.risky, Math.max(1, st.charges)) + 0.25)
    f(
      'tilt_bajas',
      'debilidad',
      L(
        `Tras perder una unidad, se lanza: ${ra} de ${ta} cargas arriesgadas en el turno de la venganza.`,
        `Tilts after losing a unit: ${ra} of ${ta} risky revenge charges on the following turn.`,
      ),
      ['rasgo:tilt', 'accion:carga', 'tema:bajas'],
      ta,
    );
  if (st.turns >= 4) {
    if (st.held / 5 < 0.25)
      f(
        'descuida_objetivos',
        'debilidad',
        L(
          `Descuida los objetivos: controla de media ${st.held.toFixed(1)} de 5 al acabar su turno.`,
          `Neglects objectives: holds an average of ${st.held.toFixed(1)} of 5 at turn end.`,
        ),
        ['tema:objetivos', 'rasgo:objetivos'],
        st.turns,
      );
    if (st.held / 5 >= 0.5)
      f(
        'domina_objetivos',
        'fortaleza',
        L(
          `Sabe sostener objetivos: ${st.held.toFixed(1)} de 5 de media al acabar su turno.`,
          `Strong objective control: holds ${st.held.toFixed(1)} of 5 on average at turn end.`,
        ),
        ['tema:objetivos', 'rasgo:objetivos'],
        st.turns,
      );
    if (st.cpLeft >= 2.5)
      f(
        'acumula_pm',
        'debilidad',
        L(
          `Acumula PM sin gastarlos: acaba sus turnos con ${st.cpLeft.toFixed(1)} PM de media.`,
          `Hoards CP unspent: ends turns with ${st.cpLeft.toFixed(1)} CP on average.`,
        ),
        ['tema:estratagemas', 'fase:mando'],
        st.turns,
      );
    if (st.cover >= 0.45)
      f(
        'usa_cobertura',
        'fortaleza',
        L(
          `Se pega a las ruinas: el ${pct(st.cover)} de sus unidades acaba el turno a cubierto.`,
          `Hugs ruins well: ${pct(st.cover)} of units end their turn in cover.`,
        ),
        ['tema:cobertura', 'fase:movimiento'],
        st.turns,
      );
    if (st.cover <= 0.15)
      f(
        'sin_cobertura',
        'debilidad',
        L(
          `Deja sus unidades al descubierto: solo el ${pct(st.cover)} acaba el turno en ruinas.`,
          `Leaves units exposed: only ${pct(st.cover)} end their turn in ruins.`,
        ),
        ['tema:cobertura', 'fase:movimiento', 'fase:disparo'],
        st.turns,
      );
    if (st.fwdR1 >= 0.42)
      f(
        'sale_a_por_todas',
        'patron',
        L(
          `Sale a por todas en la ronda 1: adelanta el ejército hasta el ${pct(st.fwdR1)} de la mesa.`,
          `Pushes hard on Round 1: advances army to ${pct(st.fwdR1)} across the board.`,
        ),
        ['ronda:temprana', 'rasgo:agresion', 'fase:movimiento'],
        st.turns,
      );
  }
  if (st.attacks >= 8) {
    if (st.focus < 1.4)
      f(
        'reparte_fuego',
        'debilidad',
        L(
          `Reparte el fuego: ${st.focus} ataques por objetivo en cada fase; rara vez remata.`,
          `Splits fire too much: ${st.focus} attacks per target per phase; rarely finishes units.`,
        ),
        ['fase:disparo', 'accion:disparo'],
        st.attacks,
      );
    if (st.focus >= 2.2)
      f(
        'concentra_fuego',
        'fortaleza',
        L(
          `Concentra el fuego: ${st.focus} ataques por objetivo en cada fase; remata lo que toca.`,
          `Focuses fire well: ${st.focus} attacks per target per phase; finishes off targets.`,
        ),
        ['fase:disparo', 'accion:disparo'],
        st.attacks,
      );
    if (st.charShare >= 0.3)
      f(
        'caza_personajes',
        'patron',
        L(
          `Caza personajes: el ${pct(st.charShare)} de sus ataques va a por ellos.`,
          `Hunts Characters: ${pct(st.charShare)} of attacks target them.`,
        ),
        ['tema:personajes', 'fase:disparo'],
        st.attacks,
      );
    if (st.vehShare >= 0.35)
      f(
        'caza_vehiculos',
        'patron',
        L(
          `Prioriza vehículos y monstruos: el ${pct(st.vehShare)} de sus ataques.`,
          `Prioritizes Vehicles and Monsters: ${pct(st.vehShare)} of attacks.`,
        ),
        ['tema:vehiculos', 'fase:disparo'],
        st.attacks,
      );
  }
  if (st.moves >= 8) {
    const ar = st.advances / st.moves;
    if (ar >= 0.4)
      f(
        'avanza_mucho',
        'patron',
        L(
          `Avanza en el ${pct(ar)} de sus movimientos: llega antes, pero dispara menos.`,
          `Advances on ${pct(ar)} of moves: gets there faster, shoots less.`,
        ),
        ['fase:movimiento', 'rasgo:agresion'],
        st.moves,
      );
  }
  if (st.games >= 2) {
    if (st.reserveR1 === 0)
      f(
        'sin_reserva',
        'patron',
        L(
          'Nunca deja nada en la Reserva: todo su ejército empieza en la mesa.',
          'Never holds Reserves: starts their entire army on the table.',
        ),
        ['tema:despliegue_rapido', 'fase:despliegue'],
        st.games,
      );
    if (st.reserveR1 >= 0.3)
      f(
        'mucha_reserva',
        'patron',
        L(
          `Guarda mucho en la Reserva: el ${pct(st.reserveR1)} de sus unidades empieza fuera de la mesa.`,
          `Holds heavy Reserves: ${pct(st.reserveR1)} of units start off the board.`,
        ),
        ['tema:despliegue_rapido', 'fase:despliegue'],
        st.games,
      );
    const tot = st.deploy.reduce((a, b) => a + b, 0);
    const names = ['norte', 'centro', 'sur'];
    const namesEn = ['north', 'center', 'south'];
    const i = st.deploy.indexOf(Math.max(...st.deploy));
    if (tot >= 8 && st.deploy[i] / tot >= 0.5)
      f(
        `flanco_${names[i]}`,
        'patron',
        L(
          `Despliega cargado ${i === 1 ? 'en el centro' : `al flanco ${names[i]}`}: el ${pct(st.deploy[i] / tot)} de sus unidades.`,
          `Deploys heavily ${i === 1 ? 'in the center' : `on the ${namesEn[i]} flank`}: ${pct(st.deploy[i] / tot)} of units.`,
        ),
        ['fase:despliegue', `flanco:${names[i]}`, 'tema:flanco'],
        tot,
      );
    if (st.charLostEarly >= 2)
      f(
        'expone_personajes',
        'debilidad',
        L(
          `Expone a sus personajes pronto: ${st.charLostEarly} personajes perdidos en las rondas 1-2.`,
          `Exposes Characters early: ${st.charLostEarly} Characters lost in Rounds 1-2.`,
        ),
        ['tema:personajes', 'ronda:temprana'],
        st.charLostEarly,
      );
    const best = Object.entries(st.unitDmg).sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] >= 4)
      f(
        `letal_${slug(best[0])}`,
        'fortaleza',
        L(
          `Su unidad más letal es ${best[0]}: ${best[1]} de daño por partida.`,
          `Deadliest unit is ${best[0]}: ${best[1]} damage per match.`,
        ),
        [`unidad:${slug(best[0])}`, 'fase:disparo', 'fase:combate'],
        st.games,
      );
    const weak = Object.entries(st.firstLost).sort((a, b) => b[1] - a[1])[0];
    if (weak && weak[1] >= 2)
      f(
        `cae_${slug(weak[0])}`,
        'debilidad',
        L(
          `${weak[0]} suele ser lo primero que pierde (${weak[1]} partidas).`,
          `${weak[0]} is usually their first unit lost (${weak[1]} matches).`,
        ),
        [`unidad:${slug(weak[0])}`, 'tema:bajas'],
        weak[1],
      );
    if (st.pacts / st.games >= 4)
      f(
        'pactos',
        'patron',
        L(
          `Abusa de los Pactos Oscuros: ${(st.pacts / st.games).toFixed(1)} por partida.`,
          `Leans heavily on Dark Pacts: ${(st.pacts / st.games).toFixed(1)} per match.`,
        ),
        ['tema:pactos', 'rasgo:riesgo'],
        st.pacts,
      );
    if (st.undos >= 3)
      f(
        'indeciso',
        'debilidad',
        L(
          `Se arrepiente a menudo: ${st.undos.toFixed(1)} veces Deshacer por partida.`,
          `Second-guesses often: ${st.undos.toFixed(1)} Undos per match.`,
        ),
        ['rasgo:indecision'],
        st.games,
      );
    if (st.surrenders >= 1)
      f(
        'se_rinde',
        'patron',
        L(
          `Se ha rendido ${st.surrenders} ${st.surrenders === 1 ? 'vez' : 'veces'}: cuando la cosa se tuerce, tira la toalla.`,
          `Surrendered ${st.surrenders} ${st.surrenders === 1 ? 'time' : 'times'}: throws in the towel when things go south.`,
        ),
        ['rasgo:moral', 'sit:perdiendo'],
        st.surrenders,
      );
  }
  const slow = Object.entries(st.thinkBy).sort((a, b) => b[1] - a[1])[0];
  if (slow && st.think > 0 && slow[1] >= st.think * 1.5 && slow[1] >= 8)
    f(
      'duda_fase',
      'debilidad',
      L(
        `Duda en la fase de ${slow[0]}: ${slow[1]} s por decisión, frente a ${st.think.toFixed(1)} s de media.`,
        `Hesitates in the ${slow[0]} phase: ${slow[1]}s per decision vs ${st.think.toFixed(1)}s average.`,
      ),
      ['rasgo:indecision', `fase:${slug(slow[0])}`],
      st.games,
    );
  return out;
}

function refreshLocal(p: Player) {
  const st = computeStats(p);
  db.stats[p] = st;
  db.profiles[p] = computeProfile(p, st);
  const found = detect(p, st);
  const keep = db.entries.filter((e) => !(e.about === p && e.src === 'datos'));
  const now = Date.now();
  const fresh = found
    .map((x) => {
      const old = db.entries.find((e) => e.about === p && e.key === x.key);
      return {
        id: old?.id ?? `d-${p}-${x.key}`,
        about: p,
        kind: x.kind,
        text: x.text,
        tags: x.tags.map(normTag),
        n: x.n,
        conf: +Math.min(0.95, 0.3 + x.n / 15).toFixed(2),
        at: old && old.text === x.text ? old.at : now,
        src: 'datos' as const,
        key: x.key,
      };
    });
  db.entries = [...keep, ...fresh];
}

// ───────── ingesta ─────────

/** Mete una partida acabada en el archivo (y recalcula estadísticas, perfil y detectores). */
export function ingest(saved: SavedGame): GameSum | null {
  const id = gameId(saved);
  if (db.ingested.includes(id)) return db.games.find((g) => g.id === id) ?? null;
  const ex = extract(saved);
  if (!ex) return null;
  db.games = [...db.games.filter((g) => g.id !== id), ex.sum].slice(-200);
  db.decs = [...db.decs.filter((d) => d.g !== id), ...ex.decs].slice(-MAX_DECS);
  db.ingested = [...db.ingested, id].slice(-400);
  // contramedidas usadas en esta partida: se puntúan con el resultado
  for (const t of db.thoughts.filter((t) => t.g === id && t.used?.length)) {
    for (const cid of new Set(t.used)) {
      const c = db.entries.find((e) => e.id === cid && e.kind === 'contramedida');
      if (!c || (c as Entry & { scored?: string[] }).scored?.includes(id)) continue;
      c.uses = (c.uses ?? 0) + 1;
      c.at = Math.max(Date.now(), c.at + 1);
      if (ex.sum.winner === t.by) c.wins = (c.wins ?? 0) + 1;
      (c as Entry & { scored?: string[] }).scored = [...((c as Entry & { scored?: string[] }).scored ?? []), id];
      if (c.uses >= 3) c.conf = +Math.max(0.1, Math.min(0.95, (c.wins ?? 0) / c.uses)).toFixed(2);
    }
  }
  for (const p of new Set([ex.sum.who.P, ex.sum.who.E])) if (p !== 'motor') refreshLocal(p);
  save();
  return ex.sum;
}

/** Rellena el archivo con las grabaciones que aún no tiene (poco a poco, sin congelar la página). */
export function backfill(saves: SavedGame[], onDone?: () => void, keepGoing: () => boolean = () => true) {
  const todo = saves.filter((s) => s.log?.length && !db.ingested.includes(gameId(s)));
  const stepOne = () => {
    if (!keepGoing()) return; // ha empezado una partida: repetir otra grabación cambiaría la configuración en uso
    const s = todo.shift();
    if (!s) return onDone?.();
    try {
      ingest(s);
    } catch {
      /* grabación vieja incompatible: se salta */
    }
    setTimeout(stepOne, 50);
  };
  setTimeout(stepOne, 50);
}

function migrateOld() {
  try {
    const brain = JSON.parse(localStorage.getItem('aw-ia-memoria') ?? 'null') as { lessons?: string[] } | null;
    for (const l of brain?.lessons ?? []) addEntry({ about: 'cadete', by: 'cogitador', kind: 'leccion', text: l, tags: tagsFromText(l) }, 0.4);
    const films = JSON.parse(localStorage.getItem('aw-peliculas') ?? 'null') as { lessons?: Record<'circe' | 'cogitador', string[]> } | null;
    for (const l of films?.lessons?.circe ?? []) addEntry({ about: 'cogitador', by: 'circe', kind: 'leccion', text: l, tags: tagsFromText(l) }, 0.4);
    for (const l of films?.lessons?.cogitador ?? []) addEntry({ about: 'circe', by: 'cogitador', kind: 'leccion', text: l, tags: tagsFromText(l) }, 0.4);
  } catch {
    /* nada que migrar */
  }
  db.migrated = true;
  save();
}

let seq = 0;
function addEntry(e: Pick<Entry, 'about' | 'by' | 'kind' | 'text' | 'tags'> & { para?: string }, conf = 0.35): Entry {
  const text = e.text.replace(/\s+/g, ' ').trim().slice(0, 240);
  const twin = db.entries.find((x) => x.about === e.about && x.kind === e.kind && jaccard(slug(x.text), slug(text)) >= 0.6);
  if (twin) {
    twin.n += 1;
    twin.conf = +Math.min(0.95, twin.conf + (0.95 - twin.conf) * 0.25).toFixed(2);
    twin.at = Date.now();
    return twin;
  }
  const tags = [...new Set((e.tags.length ? e.tags : tagsFromText(text)).map(normTag).filter(Boolean))].slice(0, 8);
  const entry: Entry = { id: `i-${Date.now().toString(36)}-${(seq++).toString(36)}`, about: e.about, by: e.by, kind: e.kind, text, tags, n: 1, conf, at: Date.now(), src: 'ia', para: e.para };
  db.entries.push(entry);
  return entry;
}

export function hideEntry(id: string) {
  const e = db.entries.find((x) => x.id === id);
  if (!e) return;
  setVisibility(visibilityKey(e), true);
}
export const entryHidden = (e: Entry) => e.hidden || db.hiddenKeys.includes(visibilityKey(e));
export function setVisibility(key: string, hidden: boolean) {
  const visibility = archiveVisibility(db.hiddenKeys, db.visibility);
  visibility[key] = { hidden, at: Math.max(Date.now(), (visibility[key]?.at ?? 0) + 1), id: newEpoch() };
  db.visibility = visibility;
  db.hiddenKeys = hiddenKeysOf(visibility);
  if (!hidden) {
    for (const player of ['cadete', 'circe', 'cogitador'] as const) if (key.startsWith(`${player}:`)) refreshLocal(player);
  }
  save();
}

// ───────── partida en curso ─────────

let live: { get: () => Session | null; cacheLen: number; cache: Dec[] } = { get: () => null, cacheLen: -1, cache: [] };
export function setLiveSession(get: () => Session | null) {
  live = { get, cacheLen: -1, cache: [] };
}
export const liveGameId = () => {
  const s = live.get();
  return s ? `${s.seed}:${s.cfg.film ? 'f' : 'l'}` : undefined;
};

/** Jugadas de la partida en curso (se recalculan cuando cambia el registro; cuesta una repetición rápida). */
function liveDecs(): Dec[] {
  const s = live.get();
  if (!s) return [];
  if (s.log.length === live.cacheLen) return live.cache;
  // como mucho una vez cada 12 decisiones nuevas: la repetición no es gratis
  if (live.cacheLen >= 0 && s.log.length - live.cacheLen < 12 && s.log.length > live.cacheLen) return live.cache;
  const ex = extract(s.save());
  live.cacheLen = s.log.length;
  live.cache = ex?.decs ?? [];
  return live.cache;
}

function liveFacts(p: Player): { text: string; tags: string[] }[] {
  const ds = liveDecs().filter((d) => d.who === p);
  if (!ds.length) return [];
  const out: { text: string; tags: string[] }[] = [];
  const ch = ds.filter((d) => d.k === 'charge');
  const risky = ch.filter((d) => (d.p ?? 1) < 0.4);
  if (ch.length)
    out.push({
      text: L(
        `En ESTA partida: ${ch.length} cargas (${risky.length} con menos del 40 %), ${ch.filter((c) => c.ok).length} logradas.`,
        `In THIS match: ${ch.length} charges (${risky.length} under 40%), ${ch.filter((c) => c.ok).length} succeeded.`,
      ),
      tags: ['accion:carga', 'fase:carga', 'rasgo:riesgo'],
    });
  const lost = ds.filter((d) => d.k === 'lost');
  if (lost.length)
    out.push({
      text: L(`En ESTA partida ha perdido: ${lost.map((d) => d.u).join(', ')}.`, `In THIS match they lost: ${lost.map((d) => d.u).join(', ')}.`),
      tags: ['tema:bajas', 'rasgo:tilt'],
    });
  const turns = ds.filter((d) => d.k === 'turnEnd');
  const last = turns[turns.length - 1];
  if (last)
    out.push({
      text: L(
        `Al acabar su último turno: ${last.held ?? 0} objetivos, ${last.cp ?? 0} PM sin gastar, ${Math.round((last.cover ?? 0) * 100)} % a cubierto, avance ${Math.round((last.fwd ?? 0) * 100)} % de la mesa.`,
        `At end of last turn: ${last.held ?? 0} objectives, ${last.cp ?? 0} unspent CP, ${Math.round((last.cover ?? 0) * 100)}% in cover, ${Math.round((last.fwd ?? 0) * 100)}% board push.`,
      ),
      tags: ['tema:objetivos', 'tema:estratagemas', 'tema:cobertura'],
    });
  const adv = ds.filter((d) => d.k === 'move' && d.adv).length;
  if (adv >= 2)
    out.push({
      text: L(`En ESTA partida ha avanzado ${adv} veces.`, `In THIS match they Advanced ${adv} times.`),
      tags: ['fase:movimiento', 'rasgo:agresion'],
    });
  if (ds.some((d) => d.after && d.k === 'charge' && (d.p ?? 1) < 0.4))
    out.push({
      text: L(
        'En ESTA partida ya se ha vengado con una carga temeraria tras perder una unidad.',
        'In THIS match they already attempted a reckless revenge charge after losing a unit.',
      ),
      tags: ['rasgo:tilt'],
    });
  return out;
}

// ───────── consulta ─────────

const PHASE_TAG: Record<string, string> = { DESPLIEGUE: 'despliegue', DESTACAMENTO: 'despliegue', MANDO: 'mando', MOVIMIENTO: 'movimiento', DISPARO: 'disparo', CARGA: 'carga', COMBATE: 'combate' };

/** Etiquetas del momento, puestas por el juego (al instante). `about` = el bando del que se quiere saber. */
export function stateTags(g: Game, about: Side, extra: string[] = []): string[] {
  const foe: Side = about === 'P' ? 'E' : 'P';
  const diff = g.vp[about] - g.vp[foe];
  const t = [
    `fase:${PHASE_TAG[g.phase] ?? slug(g.phase)}`,
    `ronda:${g.round}`,
    `ronda:${g.round <= 2 ? 'temprana' : g.round === 3 ? 'media' : 'final'}`,
    `sit:${diff >= 5 ? 'ganando' : diff <= -5 ? 'perdiendo' : 'igualado'}`,
    `mapa:${g.cfg.map}`,
    `faccion:${battle().scenario.faction}`,
    ...squads(g, about)
      .slice(0, 6)
      .map((id) => `unidad:${unitName(id)}`),
    ...extra,
  ];
  if (g.phase === 'CARGA') t.push('accion:carga');
  if (g.phase === 'DISPARO') t.push('accion:disparo');
  return [...new Set(t.map(normTag).filter(Boolean))];
}

const KIND_W: Record<Kind, number> = { debilidad: 1.25, contramedida: 1.15, patron: 1.1, fortaleza: 1, leccion: 0.9 };

function score(e: Entry, q: string[]): number {
  if (!q.length) return e.conf * KIND_W[e.kind];
  let s = 0;
  for (const qt of q) {
    let best = 0;
    for (const et of e.tags) best = Math.max(best, tagSim(qt, et));
    s += best;
  }
  const rel = s / Math.sqrt(q.length);
  const age = (Date.now() - e.at) / 86_400_000;
  const recency = Math.pow(0.5, age / 60);
  const record = e.kind === 'contramedida' && (e.uses ?? 0) >= 2 ? 0.6 + 0.8 * ((e.wins ?? 0) / (e.uses ?? 1)) : 1;
  return (0.25 + rel) * (0.35 + e.conf) * (0.6 + 0.4 * recency) * KIND_W[e.kind] * record;
}

export interface Dossier {
  sobre: string;
  partidas_estudiadas: number;
  jugadas_estudiadas: number;
  perfil?: Record<string, number | string>;
  dioses?: string;
  arquetipo?: string;
  relevante: { id: string; tipo: Kind; texto: string; evidencia: string }[];
  contramedidas: { id: string; para?: string; texto: string; historial: string }[];
  esta_partida: string[];
  etiquetas_consultadas: string[];
}

/** Informe del Archivo sobre `about`, elegido para las etiquetas `tags` (las del juego + las que pidió la IA). */
export function dossier(about: Player, by: Player, tags: string[], budget = 1800): Dossier | null {
  const pr = db.profiles[about];
  const q = [...new Set([...tags, ...(db.interest[by] ?? [])].map(normTag).filter(Boolean))];
  const facts = liveFacts(about);
  const pool = db.entries.filter((e) => e.about === about && !entryHidden(e) && (e.src === 'datos' || !e.by || e.by === by));
  if (!pr && !pool.length && !facts.length) return null;
  const ranked = pool.map((e) => ({ e, s: score(e, q) })).sort((a, b) => b.s - a.s);
  const rel: Dossier['relevante'] = [];
  const cms: Dossier['contramedidas'] = [];
  let used = 0;
  for (const { e } of ranked) {
    const len = e.text.length + 40;
    if (used + len > budget) continue;
    if (e.kind === 'contramedida') {
      if (cms.length >= 4) continue;
      cms.push({ id: e.id, para: e.para, texto: e.text, historial: e.uses ? L(`usada ${e.uses}, funcionó ${e.wins ?? 0}`, `used ${e.uses}, worked ${e.wins ?? 0}`) : L('sin probar', 'untested') });
    } else {
      if (rel.length >= 8) continue;
      rel.push({ id: e.id, tipo: e.kind, texto: e.text, evidencia: `${e.src === 'datos' ? L('datos', 'data') : L('observado', 'observed')} n=${e.n}, ${L('fiabilidad', 'confidence')} ${Math.round(e.conf * 100)}%` });
    }
    used += len;
  }
  return {
    sobre: PLAYER_NAME[about],
    partidas_estudiadas: pr?.games ?? 0,
    jugadas_estudiadas: pr?.decisions ?? 0,
    perfil: pr ? { ...pr.axes, fiabilidad: `${Math.round(pr.conf * 100)}%` } : undefined,
    dioses: pr
      ? Object.entries(pr.gods)
          .sort((a, b) => b[1] - a[1])
          .map(([k, v]) => `${k[0].toUpperCase()}${k.slice(1)} ${v}%`)
          .join(', ')
      : undefined,
    arquetipo: pr ? GOD_TITLE[dominantGod(pr)] : undefined,
    relevante: rel,
    contramedidas: cms,
    esta_partida: facts
      .map((f) => ({ f, s: f.tags.reduce((a, t) => a + Math.max(0, ...q.map((x) => tagSim(x, normTag(t)))), 0) }))
      .sort((a, b) => b.s - a.s)
      .slice(0, 4)
      .map((x) => x.f.text),
    etiquetas_consultadas: q.slice(0, 14),
  };
}

/** Instrucciones comunes: autovaloración, etiquetas para la próxima consulta y contramedidas usadas. */
export const ARCHIVO_RULES = () =>
  L(
    `ARCHIVO TÁCTICO: en "archivo" tienes lo que sabes de tu rival (perfil psicológico 0-100, mezcla de Dioses del Caos, fortalezas, debilidades, patrones, lecciones y contramedidas con su historial, y lo que lleva hecho en ESTA partida), elegido para este momento. Antes de responder, en "valoracion" (interna: no se muestra ni se dice en voz alta) evalúa en 1 o 2 frases qué de eso aplica AHORA, cuánto te fías (mira la evidencia y la fiabilidad) y cómo lo vas a aprovechar. En "etiquetas" pon de 2 a 5 etiquetas familia:valor de lo que querrás consultar la próxima vez (p. ej. "fase:carga", "unidad:havocs", "flanco:sur", "rasgo:riesgo", "tema:objetivos"). Si aplicas alguna contramedida del archivo, pon sus ids en "contramedidas_usadas". No inventes datos del archivo.`,
    `TACTICAL ARCHIVE: in "archivo" you have everything you know about your rival (0-100 psych profile, Chaos God alignment, strengths, weaknesses, patterns, lessons, countermeasures with track record, and actions in THIS match), curated for this moment. Before answering, in "valoracion" (internal: never shown or spoken aloud) assess in 1-2 sentences what applies NOW, how much you trust it (check n and confidence), and how you will exploit it. In "etiquetas" include 2 to 5 family:value tags for what you want queried next time (e.g. "fase:carga", "unidad:havocs", "flanco:sur", "rasgo:riesgo", "tema:objetivos"). If you apply any countermeasure from the archive, put its ids in "contramedidas_usadas". Never invent archive facts.`,
  );
export const IMPLACABLE = () =>
  L(
    `SÉ IMPLACABLE con lo que sabes: cuando el cadete repita un patrón o una debilidad del archivo, échaselo en cara con el dato concreto ("cuarta carga temeraria con menos del 40 %, cadete", "otra vez todo cargado al flanco norte"). Si una fortaleza suya te ha funcionado en contra, reconócelo seco y di cómo la vas a neutralizar. Solo datos del archivo o de la partida; nada inventado.`,
    `BE RUTHLESS with what you know: when the cadet repeats a pattern or weakness from the archive, call them out with the exact stat ("fourth reckless charge under 40%, cadet", "stacked the north flank again"). If one of their strengths worked against you, acknowledge it bluntly and state how you'll counter it. Only archive or live match facts; never invent anything.`,
  );

/** Apunta lo que la IA pensó (autovaloración) y las etiquetas que quiere para la próxima consulta. */
export function noteThought(by: Player, about: Player, ctx: string, j: { valoracion?: unknown; etiquetas?: unknown; contramedidas_usadas?: unknown }) {
  const tags = Array.isArray(j.etiquetas)
    ? j.etiquetas
        .filter((x): x is string => typeof x === 'string')
        .map(normTag)
        .filter(Boolean)
        .slice(0, 6)
    : [];
  if (tags.length) db.interest[by] = tags;
  const used = Array.isArray(j.contramedidas_usadas) ? j.contramedidas_usadas.filter((x): x is string => typeof x === 'string' && db.entries.some((e) => e.id === x)).slice(0, 6) : [];
  const text = typeof j.valoracion === 'string' ? j.valoracion.replace(/\s+/g, ' ').trim().slice(0, 400) : '';
  if (!text && !tags.length && !used.length) return;
  db.thoughts = [...db.thoughts, { at: Date.now(), g: liveGameId(), by, about, ctx, text, tags, used: used.length ? used : undefined }].slice(-150);
  save();
}

// ───────── aprendizaje con DeepSeek al acabar ─────────

async function call(body: object): Promise<string> {
  const r = await fetch('/api/cogitador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = (await r.json()) as { content?: string; error?: string };
  if (!r.ok || !d.content) throw new Error(d.error ?? `error ${r.status}`);
  return d.content;
}

function statsBrief(st: Stats) {
  return {
    partidas: `${st.games} (${st.wins} victorias, ${st.losses} derrotas)`,
    cargas: L(`${st.charges} (${st.risky} con menos del 40 %, ${st.chargeOk} logradas; perdiendo: ${st.riskyLosing[0]}/${st.riskyLosing[1]} arriesgadas; tras perder una unidad: ${st.riskyAfter[0]}/${st.riskyAfter[1]})`, `${st.charges} (${st.risky} under 40 %, ${st.chargeOk} made; while losing: ${st.riskyLosing[0]}/${st.riskyLosing[1]} risky; after losing a unit: ${st.riskyAfter[0]}/${st.riskyAfter[1]})`),
    movimiento: L(`${st.moves} movimientos, ${st.advances} avances, ${st.fallbacks} retiradas; avance medio ${Math.round(st.fwd * 100)} % de la mesa (ronda 1: ${Math.round(st.fwdR1 * 100)} %); a cubierto ${Math.round(st.cover * 100)} %`, `${st.moves} moves, ${st.advances} advances, ${st.fallbacks} fall backs; average advance ${Math.round(st.fwd * 100)} % of the table (round 1: ${Math.round(st.fwdR1 * 100)} %); in cover ${Math.round(st.cover * 100)} %`),
    objetivos_medios_al_acabar_turno: st.held.toFixed(1),
    pm_sin_gastar_al_acabar_turno: st.cpLeft.toFixed(1),
    estratagemas: st.strats,
    pactos: st.pacts,
    fuego: L(`${st.attacks} ataques, ${st.focus} por objetivo y fase; a personajes ${Math.round(st.charShare * 100)} %, a vehículos ${Math.round(st.vehShare * 100)} %`, `${st.attacks} attacks, ${st.focus} per target and phase; at characters ${Math.round(st.charShare * 100)} %, at vehicles ${Math.round(st.vehShare * 100)} %`),
    reserva_inicial: `${Math.round(st.reserveR1 * 100)} %`,
    despliegue_norte_centro_sur: st.deploy.join('/'),
    bajas_propias: st.lost,
    daño_medio_por_unidad: st.unitDmg,
    primera_en_caer: st.firstLost,
    segundos_por_decision: st.think ? st.think.toFixed(1) : undefined,
    deshacer_por_partida: st.undos ? st.undos.toFixed(1) : undefined,
  };
}

/**
 * Tras una partida, `by` estudia a `about`: propone entradas nuevas (con etiquetas), refuerza o desmiente las que
 * hay y escribe contramedidas. Las de datos ya se han recalculado en ingest().
 */
export async function learnAbout(about: Player, by: Player, sum: GameSum, persona: string): Promise<number> {
  const st = db.stats[about];
  if (!st) return 0;
  const known = db.entries
    .filter((e) => e.about === about && !entryHidden(e))
    .sort((a, b) => b.conf - a.conf)
    .slice(0, 30)
    .map((e) => ({
      id: e.id,
      tipo: e.kind,
      texto: e.text,
      n: e.n,
      fiabilidad: Math.round(e.conf * 100),
      ...(e.kind === 'contramedida' ? { historial: L(`usada ${e.uses ?? 0}, funcionó ${e.wins ?? 0}`, `used ${e.uses ?? 0}, worked ${e.wins ?? 0}`) } : {}),
    }));
  const thoughts = db.thoughts
    .filter((t) => t.g === sum.id && t.by === by)
    .slice(-12)
    .map((t) => `${t.ctx}: ${t.text}`);
  const raw = await call({
    system: `${persona}

${L(
  `Eres la ANALISTA del Archivo Táctico: acabas de jugar contra ${PLAYER_NAME[about]} y actualizas su expediente para ganarle la próxima vez. Te llegan sus estadísticas exactas (todas sus partidas), su perfil psicológico, lo que ya sabes de él (con ids) y tus autovaloraciones durante esta partida.
1) "nuevas": de 0 a 4 observaciones NUEVAS y concretas que no estén ya (fortaleza, debilidad, patron o leccion), basadas en los datos; cada una con 2 a 5 etiquetas familia:valor (fase:, accion:, tema:, rasgo:, unidad:, flanco:, sit:, ronda:, mapa:).
2) "refuerza": ids de lo ya sabido que esta partida confirma; "desmiente": ids que esta partida contradice.
3) "contramedidas": de 0 a 3 formas concretas de explotar sus debilidades o neutralizar sus fortalezas, cada una con "para" (id de la entrada que explota), "texto" y etiquetas.
Textos de máximo 180 caracteres, en español de España, sin inventar números. Responde SOLO JSON:
{"nuevas":[{"tipo":"debilidad","texto":"...","etiquetas":["..."]}],"refuerza":["id"],"desmiente":["id"],"contramedidas":[{"para":"id","texto":"...","etiquetas":["..."]}]}`,
  `You are the TACTICAL ARCHIVE ANALYST: you just played against ${PLAYER_NAME[about]} and are updating their dossier to beat them next time. You receive their exact stats (across all matches), psychological profile, what you already know (with ids), and your in-match self-assessments.
1) "nuevas": 0 to 4 NEW, concrete observations not already listed ("fortaleza", "debilidad", "patron", or "leccion"), grounded in the stats; each with 2 to 5 family:value tags (fase:, accion:, tema:, rasgo:, unidad:, flanco:, sit:, ronda:, mapa:).
2) "refuerza": ids of existing entries confirmed by this match; "desmiente": ids contradicted by this match.
3) "contramedidas": 0 to 3 concrete ways to exploit their weaknesses or neutralize strengths, each with "para" (id of target entry), "texto", and tags.
Keep texts under 180 chars, in natural English, inventing zero numbers. Respond ONLY JSON:
{"nuevas":[{"tipo":"debilidad","texto":"...","etiquetas":["..."]}],"refuerza":["id"],"desmiente":["id"],"contramedidas":[{"para":"id","texto":"...","etiquetas":["..."]}]}`,
)}`,
    user: JSON.stringify({
      partida: L(
        `${sum.mode === 'pelicula' ? 'Película' : 'Partida'} en ${sum.map} contra ${sum.faction}; ganó ${sum.winner === 'empate' ? 'nadie (empate)' : sum.winner}; marcador ${sum.score}; ${sum.rounds} rondas${sum.surrender ? `; se rindió ${sum.surrender}` : ''}`,
        `${sum.mode === 'pelicula' ? 'Film' : 'Skirmish'} on ${sum.map} vs ${sum.faction}; winner ${sum.winner === 'empate' ? 'none (draw)' : sum.winner}; score ${sum.score}; ${sum.rounds} rounds${sum.surrender ? `; surrendered ${sum.surrender}` : ''}`,
      ),
      estadisticas: statsBrief(st),
      perfil: db.profiles[about],
      ya_sabido: known,
      tus_autovaloraciones: thoughts,
    }),
    max: 1200,
  });
  const j = JSON.parse(raw) as {
    nuevas?: { tipo?: string; texto?: string; etiquetas?: unknown }[];
    refuerza?: unknown;
    desmiente?: unknown;
    contramedidas?: { para?: string; texto?: string; etiquetas?: unknown }[];
  };
  const strs = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
  let n = 0;
  for (const x of (j.nuevas ?? []).slice(0, 4)) {
    const kind = (['fortaleza', 'debilidad', 'patron', 'leccion'] as Kind[]).find((k) => k === x.tipo);
    if (!kind || typeof x.texto !== 'string' || !x.texto.trim()) continue;
    addEntry({ about, by, kind, text: x.texto, tags: strs(x.etiquetas) });
    n++;
  }
  for (const id of strs(j.refuerza)) {
    const e = db.entries.find((x) => x.id === id && x.about === about);
    if (!e || e.src === 'datos') continue;
    e.n += 1;
    e.conf = +Math.min(0.95, e.conf + (0.95 - e.conf) * 0.25).toFixed(2);
    e.at = Date.now();
  }
  for (const id of strs(j.desmiente)) {
    const e = db.entries.find((x) => x.id === id && x.about === about);
    if (!e || e.src === 'datos') continue;
    e.conf = +(e.conf * 0.7).toFixed(2);
    e.at = Math.max(Date.now(), e.at + 1);
    if (e.conf < 0.15) {
      db.entries = db.entries.filter((x) => x.id !== id);
      db.deleted = [...(db.deleted ?? []), id];
    }
  }
  for (const c of (j.contramedidas ?? []).slice(0, 3)) {
    if (typeof c.texto !== 'string' || !c.texto.trim()) continue;
    const para = db.entries.find((e) => e.id === c.para && e.about === about)?.id;
    addEntry({ about, by, kind: 'contramedida', text: c.texto, tags: [...strs(c.etiquetas), ...(para ? db.entries.find((e) => e.id === para)!.tags : [])], para }, 0.4);
    n++;
  }
  save();
  return n;
}

/** Quién es cada bando en esta partida. */
export const playerOf = (g: Game, side: Side): Player | null => (g.cfg.film ? (side === 'P' ? 'circe' : 'cogitador') : side === 'P' ? 'cadete' : g.cfg.brain === 'deepseek' ? 'cogitador' : null);

/** Informe sobre el rival de `mySide`, para meterlo en el prompt (null si aún no hay nada). */
export function rivalDossier(g: Game, mySide: Side, extra: string[] = [], budget?: number): Dossier | null {
  const foe: Side = mySide === 'P' ? 'E' : 'P';
  const by = playerOf(g, mySide) ?? 'cogitador';
  const about = playerOf(g, foe);
  if (!about) return null;
  return dossier(about, by, stateTags(g, foe, extra), budget);
}

/** Apunta la autovaloración de la IA del bando `mySide`. */
export function noteFor(g: Game, mySide: Side, ctx: string, j: object) {
  const by = playerOf(g, mySide) ?? (!g.cfg.film && mySide === 'E' ? 'cogitador' : null); // la comisaria estudia al cadete aunque el rival lo mueva el motor
  const about = playerOf(g, mySide === 'P' ? 'E' : 'P');
  if (by && about) noteThought(by, about, `R${g.round} ${PHASE_NAME[g.phase as keyof typeof PHASE_NAME] ?? g.phase} · ${ctx}`, j as never);
}
