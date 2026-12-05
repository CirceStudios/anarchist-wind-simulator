// Partida libre: reglas simplificadas (10ª/11ª) para jugar de verdad contra la IA.
// Todo es geometría sobre el mapa oficial Hammer and Anvil: distancias borde a borde,
// línea de visión a través de ruinas, cobertura, objetivos y zona de amenaza de 1".
import { ANARCHIST_WIND_UNITS } from '../data/anarchistWindArmy';
import { TRAINING_SCENARIOS } from '../data/scenarios';
import { generateCoherentClusterOffsets, resolveDiceExpr } from '../engine/combatEngine';
import { getEnemyUnitWeapons } from '../engine/opponentAi';
import { TerrainZone, UnitKeyword, UnitStats, WeaponProfile } from '../types/warhammer';
import { AttackMods, RollResult, TargetProfile, resolveRoll } from '../tutorial/dice';
import { BOARD_UNITS, BoardUnitInfo, Pos, TUTORIAL_OBJECTIVES, TUTORIAL_TERRAIN, initialPlacements } from '../tutorial/scenes';

export type Side = 'P' | 'E';
export type Phase = 'MANDO' | 'MOVIMIENTO' | 'DISPARO' | 'CARGA' | 'COMBATE';
export type MoveMode = 'move' | 'advance' | 'fallback' | 'deep' | 'raid';
export const PHASE_NAME: Record<Phase, string> = {
  MANDO: 'Mando',
  MOVIMIENTO: 'Movimiento',
  DISPARO: 'Disparo',
  CARGA: 'Carga',
  COMBATE: 'Combate',
};
export const ROUNDS = 5;
export const W = 60;
export const H = 44;
export const ENGAGE = 1; // zona de amenaza (pulgadas)

const SCENARIO = TRAINING_SCENARIOS[0];
const INFO: Record<string, BoardUnitInfo> = Object.fromEntries(BOARD_UNITS.map((u) => [u.id, u]));
const FRIENDLY = Object.fromEntries(ANARCHIST_WIND_UNITS.map((u) => [u.id, u]));
const ENEMY = Object.fromEntries(SCENARIO.enemies.map((e) => [e.id, e]));
export const CAPTAIN_UNIT = 'en_sm_intercessors';

export interface Unit {
  id: string;
  side: Side;
  name: string;
  x: number;
  y: number;
  alive: number;
  max: number;
  wounds: number; // heridas de la miniatura que está recibiendo el daño
  reserve: boolean;
  attachedTo?: string; // personaje unido a otra unidad
  moved: boolean;
  advanced: boolean;
  fellBack: boolean;
  shot: boolean;
  charged: boolean;
  fought: boolean;
  kills: number; // miniaturas enemigas eliminadas en esta batalla
  vehicles: number; // vehículos destruidos
}

export interface Game {
  round: number;
  turn: Side;
  phase: Phase;
  cp: Record<Side, number>;
  vp: Record<Side, number>;
  units: Record<string, Unit>;
  used: string[]; // estratagemas usadas en la fase actual ("P:grenades")
  usedTurn: string[]; // habilidades de una vez por turno
  marked: string | null; // Spirit Thief
  bloodshedUsed: boolean;
  control: Record<string, Side | null>;
  mood: 'firme' | 'furioso';
  captainDead: boolean;
  over: null | { winner: Side | 'empate'; reason: string };
  log: string[];
  mission: string;
  oath: string | null; // Oath of Moment del rival: su unidad marcada
  difficulty: Difficulty;
}

export type Difficulty = 'recluta' | 'veterano' | 'senor';
export const DIFFICULTY: Record<Difficulty, { label: string; hint: string; startCp: number; oathWounds: boolean }> = {
  recluta: { label: 'Recluta', hint: 'el rival no usa Oath of Moment', startCp: 0, oathWounds: false },
  veterano: { label: 'Veterano', hint: 'reglas completas del rival', startCp: 0, oathWounds: false },
  senor: { label: 'Señor de la Guerra', hint: 'rival con +2 PM y Oath of Moment también repite los 1 al herir', startCp: 2, oathWounds: true },
};

// ───────────── perfiles ─────────────

export function statsOf(u: Unit): UnitStats {
  if (u.side === 'P') return FRIENDLY[u.id].stats;
  const e = ENEMY[u.id];
  if (u.id === CAPTAIN_UNIT && u.alive === 1 && e.leaderProfile) return e.leaderProfile.stats;
  return e.stats;
}

export function keywordsOf(id: string): UnitKeyword[] {
  return FRIENDLY[id]?.keywords ?? ENEMY[id]?.keywords ?? [];
}

export const isVehicle = (id: string) => keywordsOf(id).includes('VEHICLE');
export const unitName = (id: string) => INFO[id]?.label ?? id;
export const hasChaosIcon = (id: string) => !!FRIENDLY[id]?.hasChaosIcon;

const DEFAULT_OPTION: Record<string, string> = {
  ld_primary: 'ld_autocannon',
  ld_secondary: 'ld_injector',
  leg_plasma: 'leg_plasma_std',
  havoc_plasma: 'havoc_plasma_std',
  mop_rite: 'mop_rite_witchfire',
  fleshmetal: 'oblit_focused',
};

export const FLESHMETAL = [
  { id: 'oblit_focused', label: 'Focused Warp Fire', hint: 'antitanque: S12 FP-3 D6+1' },
  { id: 'oblit_hail', label: 'Warp Hail', hint: 'contra élite: D6+3 disparos S8 FP-2 D2' },
  { id: 'oblit_rupture', label: 'Warp Rupture', hint: 'lanzallamas: impacta solo, ignora cobertura' },
];

export function weaponsOf(u: Unit, type: 'RANGED' | 'MELEE', fleshmetal?: string): WeaponProfile[] {
  let list: WeaponProfile[];
  let body = u.alive;
  let maxBody = u.max;
  if (u.side === 'P') {
    list = FRIENDLY[u.id].weapons.filter((w) => {
      if (!w.optionGroup) return true;
      const pick = w.optionGroup === 'fleshmetal' && fleshmetal ? fleshmetal : DEFAULT_OPTION[w.optionGroup];
      return w.id === pick;
    });
  } else {
    const ws = getEnemyUnitWeapons(ENEMY[u.id]);
    list = [...ws.ranged, ...ws.melee];
    if (u.id === CAPTAIN_UNIT) {
      body = u.alive - 1;
      maxBody = u.max - 1;
    }
  }
  const ofType = list.filter((w) => w.type === type);
  const scaled = ofType
    .map((w) => {
      if (w.id.includes('leader')) return w; // el arma del Capitán no escala
      if (u.max <= 1) return w;
      return { ...w, countInUnit: Math.round((w.countInUnit * Math.max(0, body)) / maxBody) };
    })
    .filter((w) => w.countInUnit > 0);
  const anyBody = scaled.some((w) => !w.id.includes('leader'));
  if (!anyBody && body > 0) {
    const first = ofType.find((w) => !w.id.includes('leader'));
    if (first) scaled.unshift({ ...first, countInUnit: 1 });
  }
  return scaled;
}

export function targetOf(g: Game, id: string): TargetProfile {
  const u = g.units[id];
  const kw = keywordsOf(id);
  const s = statsOf(u);
  const captainGuarded = id === CAPTAIN_UNIT && u.alive > 1;
  return {
    toughness: s.toughness,
    save: s.save,
    invuln: s.invuln,
    woundsPerModel: s.woundsPerModel,
    models: captainGuarded ? u.alive - 1 : u.alive,
    currentWounds: u.wounds,
    isVehicle: kw.includes('VEHICLE'),
    isInfantry: kw.includes('INFANTRY'),
  };
}

/** Heridas totales que le quedan a la unidad. */
export function woundsLeft(g: Game, id: string): number {
  const u = g.units[id];
  if (u.alive <= 0) return 0;
  const s = statsOf(u);
  if (id === CAPTAIN_UNIT && u.alive > 1) {
    return u.wounds + (u.alive - 2) * s.woundsPerModel + (ENEMY[id].leaderProfile?.stats.woundsPerModel ?? 0);
  }
  return u.wounds + (u.alive - 1) * s.woundsPerModel;
}

// ───────────── unidades y escuadras ─────────────

export function newGame(mission: string, difficulty: Difficulty = 'veterano'): Game {
  const init = initialPlacements();
  const units: Record<string, Unit> = {};
  for (const info of BOARD_UNITS) {
    const p = init[info.id];
    const side: Side = info.side === 'FRIENDLY' ? 'P' : 'E';
    const u: Unit = {
      id: info.id,
      side,
      name: info.label,
      x: p.x,
      y: p.y,
      alive: info.models,
      max: info.models,
      wounds: 0,
      reserve: !!p.reserve,
      attachedTo: info.attachedTo,
      moved: false,
      advanced: false,
      fellBack: false,
      shot: false,
      charged: false,
      fought: false,
      kills: 0,
      vehicles: 0,
    };
    u.wounds = statsOf(u).woundsPerModel;
    units[info.id] = u;
  }
  const g: Game = {
    round: 1,
    turn: 'P',
    phase: 'MANDO',
    cp: { P: 0, E: 0 },
    vp: { P: 0, E: 0 },
    units,
    used: [],
    usedTurn: [],
    marked: null,
    bloodshedUsed: false,
    control: {},
    mood: 'firme',
    captainDead: false,
    over: null,
    log: [],
    mission,
    oath: null,
    difficulty,
  };
  g.cp.E += DIFFICULTY[difficulty].startCp;
  updateControl(g);
  return g;
}

export const onTable = (u: Unit) => u.alive > 0 && !u.reserve;

/** Unidad "cabeza" de la escuadra (el guardaespaldas si el personaje está unido). */
export function squadOf(g: Game, id: string): string {
  const u = g.units[id];
  if (u.attachedTo && g.units[u.attachedTo]?.alive > 0) return u.attachedTo;
  return id;
}

export function members(g: Game, id: string): Unit[] {
  const head = g.units[squadOf(g, id)];
  const out = head.alive > 0 ? [head] : [];
  for (const u of Object.values(g.units)) if (u.attachedTo === head.id && u.alive > 0) out.push(u);
  return out;
}

/** Escuadras de un bando sobre la mesa (sin contar personajes unidos por separado). */
export function squads(g: Game, side: Side): string[] {
  return Object.values(g.units)
    .filter((u) => u.side === side && onTable(u) && squadOf(g, u.id) === u.id)
    .map((u) => u.id);
}

export const other = (s: Side): Side => (s === 'P' ? 'E' : 'P');

// ───────────── geometría ─────────────

export interface Circle {
  x: number;
  y: number;
  r: number;
}

const OFFSETS: Record<string, { x: number; y: number }[]> = {};
function offsetsOf(id: string) {
  const info = INFO[id];
  OFFSETS[id] ??= generateCoherentClusterOffsets(info.models, info.baseMm);
  return OFFSETS[id];
}

export function unitModels(u: Unit, at?: Pos): Circle[] {
  const info = INFO[u.id];
  const p = at ?? u;
  if (info.ovalMm) {
    const rx = info.ovalMm[0] / 50.8;
    const ry = info.ovalMm[1] / 50.8;
    return [-1, -0.5, 0, 0.5, 1].map((k) => ({ x: p.x + k * (rx - ry), y: p.y, r: ry }));
  }
  const r = info.baseMm / 50.8;
  return offsetsOf(u.id)
    .slice(0, Math.max(1, u.alive))
    .map((o) => ({ x: p.x + o.x, y: p.y + o.y, r }));
}

/** Miniaturas de toda la escuadra; con `dest` la escuadra se traslada a esa posición. */
export function squadModels(g: Game, id: string, dest?: Pos): Circle[] {
  const head = g.units[squadOf(g, id)];
  const dx = dest ? dest.x - head.x : 0;
  const dy = dest ? dest.y - head.y : 0;
  return members(g, id).flatMap((m) => unitModels(m, { x: m.x + dx, y: m.y + dy }));
}

export function edge(A: Circle[], B: Circle[]): number {
  let best = Infinity;
  for (const a of A) for (const b of B) best = Math.min(best, Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r);
  return best;
}

export const squadEdge = (g: Game, a: string, b: string) => edge(squadModels(g, a), squadModels(g, b));

export function centerOf(g: Game, id: string): Pos {
  const ms = squadModels(g, id);
  return { x: ms.reduce((s, m) => s + m.x, 0) / ms.length, y: ms.reduce((s, m) => s + m.y, 0) / ms.length };
}

function poly(t: TerrainZone): Pos[] {
  if (t.outline) return t.outline;
  const cx = t.x + t.width / 2;
  const cy = t.y + t.height / 2;
  const a = ((t.angleDeg || 0) * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => {
    const dx = (i * t.width) / 2;
    const dy = (j * t.height) / 2;
    return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c };
  });
}

const TERRAIN = TUTORIAL_TERRAIN.map((t) => ({
  t,
  P: poly(t),
  hard: t.wallStyle === 'CONTAINER' || t.wallStyle.startsWith('BAR'),
}));

function inside(P: Pos[], q: Pos): boolean {
  let ins = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i];
    const b = P[j];
    if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) ins = !ins;
  }
  return ins;
}

function segDist(p: Pos, a: Pos, b: Pos): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

const circleHitsPoly = (c: Circle, P: Pos[]) =>
  inside(P, c) || P.some((a, i) => segDist(c, a, P[(i + 1) % P.length]) < c.r - 0.05);

function cross(a: Pos, b: Pos, c: Pos, d: Pos): boolean {
  const o = (p: Pos, q: Pos, r: Pos) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

const segHitsPoly = (a: Pos, b: Pos, P: Pos[]) => P.some((p, i) => cross(a, b, p, P[(i + 1) % P.length]));

/** Línea de visión: basta con que una miniatura vea a otra sin una ruina en medio. */
export function canSee(g: Game, from: string, to: string): boolean {
  const A = squadModels(g, from);
  const B = squadModels(g, to);
  const blockers = TERRAIN.filter((x) => x.t.losBlocked);
  return A.some((m) =>
    B.some((n) => blockers.every(({ P }) => inside(P, m) || inside(P, n) || !segHitsPoly(m, n, P)))
  );
}

/** Beneficio de Cobertura: dentro de una pieza de terreno o con terreno de por medio. */
export function inCover(g: Game, from: string, to: string): boolean {
  const B = squadModels(g, to);
  if (B.some((m) => TERRAIN.some(({ P }) => inside(P, m)))) return true;
  const a = centerOf(g, from);
  const b = centerOf(g, to);
  return TERRAIN.some(({ P }) => !inside(P, a) && segHitsPoly(a, b, P));
}

export function objectiveOf(g: Game, id: string): string | null {
  const ms = squadModels(g, id);
  for (const o of TUTORIAL_OBJECTIVES) {
    if (ms.some((m) => Math.hypot(m.x - o.x, m.y - o.y) - m.r <= o.radiusInches)) return o.id;
  }
  return null;
}

export function updateControl(g: Game) {
  for (const o of TUTORIAL_OBJECTIVES) {
    const oc: Record<Side, number> = { P: 0, E: 0 };
    for (const u of Object.values(g.units)) {
      if (!onTable(u)) continue;
      const n = unitModels(u).filter((m) => Math.hypot(m.x - o.x, m.y - o.y) - m.r <= o.radiusInches).length;
      oc[u.side] += n * statsOf(u).oc;
    }
    if (oc.P > oc.E) g.control[o.id] = 'P';
    else if (oc.E > oc.P) g.control[o.id] = 'E';
    else if (oc.P === 0) g.control[o.id] = g.control[o.id] ?? null; // nadie: se mantiene quien lo tenía
    else g.control[o.id] = null; // empate disputado
  }
}

export function engagedWith(g: Game, id: string): string[] {
  const side = g.units[id].side;
  const A = squadModels(g, id);
  return squads(g, other(side)).filter((e) => edge(A, squadModels(g, e)) <= ENGAGE + 0.05);
}

export const isEngaged = (g: Game, id: string) => engagedWith(g, id).length > 0;

/** Comprueba si una escuadra puede acabar en `dest`. Devuelve el motivo si no puede. */
export function checkDestination(g: Game, id: string, dest: Pos, max: number, mode: MoveMode): string | null {
  const head = g.units[squadOf(g, id)];
  if (mode !== 'deep' && Math.hypot(dest.x - head.x, dest.y - head.y) > max + 0.05) {
    return `Demasiado lejos: ahí hay ${Math.hypot(dest.x - head.x, dest.y - head.y).toFixed(1)}" y solo puedes mover ${max}".`;
  }
  const ms = squadModels(g, id, dest);
  if (ms.some((m) => m.x - m.r < 0 || m.y - m.r < 0 || m.x + m.r > W || m.y + m.r > H)) return 'Te sales de la mesa.';
  const mine = new Set(members(g, id).map((m) => m.id));
  for (const u of Object.values(g.units)) {
    if (!onTable(u) || mine.has(u.id)) continue;
    const d = edge(ms, unitModels(u));
    if (d < 0) return `Ahí ya está ${u.name}: las peanas no se pueden pisar.`;
    if (u.side !== head.side && d < ENGAGE) {
      return 'No puedes acabar a menos de 1" de un enemigo moviendo: eso solo se hace CARGANDO.';
    }
    if (mode === 'deep' && u.side !== head.side && squadOf(g, u.id) === u.id && d <= 9) {
      return `Los refuerzos tienen que caer a MÁS de 9" de cualquier enemigo (${u.name} está a ${d.toFixed(1)}").`;
    }
  }
  const kw = keywordsOf(head.id);
  const bulky = kw.includes('MOUNTED') || kw.includes('VEHICLE');
  for (const { t, P, hard } of TERRAIN) {
    if (hard && ms.some((m) => circleHitsPoly(m, P))) return `No puedes acabar encima de ${t.name.toLowerCase()}.`;
    if (!hard && bulky && ms.some((m) => circleHitsPoly(m, P))) {
      return `${head.name} es demasiado grande para meterse en una ruina (solo la INFANTERÍA entra).`;
    }
  }
  return null;
}

export function moveSquad(g: Game, id: string, dest: Pos) {
  const head = g.units[squadOf(g, id)];
  const dx = dest.x - head.x;
  const dy = dest.y - head.y;
  for (const m of members(g, id)) {
    m.x += dx;
    m.y += dy;
  }
  updateControl(g);
}

/** Coloca la escuadra que carga en contacto con su objetivo. */
export function placeInContact(g: Game, id: string, target: string) {
  const head = g.units[squadOf(g, id)];
  const start = { x: head.x, y: head.y };
  const tc = centerOf(g, target);
  const T = squadModels(g, target);
  const mine = new Set(members(g, id).map((m) => m.id));
  const others = Object.values(g.units).filter((u) => onTable(u) && !mine.has(u.id) && squadOf(g, u.id) !== target && u.id !== target);
  const ok = (t: number) => {
    const p = { x: start.x + (tc.x - start.x) * t, y: start.y + (tc.y - start.y) * t };
    const ms = squadModels(g, id, p);
    return edge(ms, T) >= 0.2 && others.every((u) => edge(ms, unitModels(u)) >= 0);
  };
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) lo = mid;
    else hi = mid;
  }
  moveSquad(g, id, { x: start.x + (tc.x - start.x) * lo, y: start.y + (tc.y - start.y) * lo });
}

// ───────────── estratagemas ─────────────

export function canUse(g: Game, side: Side, key: string, cost = 1): boolean {
  return g.cp[side] >= cost && !g.used.includes(`${side}:${key}`);
}

export function useStrat(g: Game, side: Side, key: string, cost = 1) {
  g.cp[side] -= cost;
  g.used.push(`${side}:${key}`);
}

// ───────────── ataques ─────────────

export interface AttackOpts {
  pact?: 'LETHAL' | 'SUSTAINED' | null;
  bloodshed?: boolean;
  apPenalty?: boolean; // Unfailingly Obdurate / Armour of Contempt
  fleshmetal?: string;
  only?: string[]; // disparar solo estas armas (cada arma se resuelve por separado)
}

export interface AttackPlan {
  weapons: WeaponProfile[];
  mods: AttackMods;
  notes: string[];
}

function rapidFire(w: WeaponProfile, dist: number): WeaponProfile {
  const n = w.abilities.includes('RAPID_FIRE_2') ? 2 : w.abilities.includes('RAPID_FIRE_1') ? 1 : 0;
  if (!n || typeof w.attacks !== 'number' || dist > w.rangeInches / 2) return w;
  return { ...w, attacks: w.attacks + n };
}

/** Armas de una escuadra que llegan al objetivo. */
export function weaponsInRange(g: Game, id: string, target: string, type: 'RANGED' | 'MELEE', fleshmetal?: string) {
  const dist = squadEdge(g, id, target);
  const out: WeaponProfile[] = [];
  for (const m of members(g, id)) {
    for (const w of weaponsOf(m, type, fleshmetal)) {
      if (type === 'MELEE') {
        out.push(m.charged ? w : { ...w, abilities: w.abilities.filter((a) => a !== 'LANCE') });
        continue;
      }
      if (dist > w.rangeInches) continue;
      if (m.advanced && !w.abilities.includes('ASSAULT')) continue;
      out.push(rapidFire(w, dist));
    }
  }
  return out;
}

export function planAttack(g: Game, id: string, target: string, type: 'RANGED' | 'MELEE', o: AttackOpts = {}): AttackPlan {
  const weapons = weaponsInRange(g, id, target, type, o.fleshmetal).filter((w) => !o.only || o.only.includes(w.id));
  const attacker = g.units[id];
  const mods: AttackMods = {};
  const notes: string[] = [];
  const onObj = objectiveOf(g, target);
  if (attacker.side === 'P' && onObj) {
    mods.apBonus = 1;
    notes.push('Asalto a Objetivos: +1 FP (el rival pisa un objetivo)');
    if (members(g, id).some((m) => m.id === 'legionaries')) {
      mods.rerollWounds = true;
      notes.push('Veterans of the Long War: repites TODAS las heridas');
    }
  }
  if (attacker.side === 'E' && g.oath === target && g.difficulty !== 'recluta') {
    mods.rerollHits = true;
    if (DIFFICULTY[g.difficulty].oathWounds) mods.rerollWoundOnes = true;
    notes.push('Oath of Moment: el rival repite los impactos contra esta unidad');
  }
  if (attacker.side === 'P' && g.marked === target) {
    mods.rerollWoundOnes = true;
    notes.push('Spirit Thief: repites los 1 al herir');
  }
  if (type === 'RANGED' && inCover(g, id, target)) {
    mods.cover = true;
    notes.push('El objetivo está a cubierto: +1 a su salvación (salvo FP 0 con 3+ o mejor)');
  }
  if (type === 'RANGED' && !attacker.moved && weapons.some((w) => w.abilities.includes('HEAVY'))) {
    mods.hitMod = 1;
    notes.push('Heavy: +1 al impactar por no haber movido');
  }
  if (o.apPenalty) {
    mods.apPenalty = 1;
    notes.push(attacker.side === 'E' ? 'Unfailingly Obdurate: su FP empeora en 1' : 'Armour of Contempt: tu FP empeora en 1');
  }
  if (o.pact === 'LETHAL') {
    mods.lethal = true;
    notes.push('Pacto Oscuro: Lethal Hits (los 6 al impactar hieren solos)');
  }
  if (o.pact === 'SUSTAINED') {
    mods.sustained = true;
    notes.push('Pacto Oscuro: Sustained Hits (los 6 al impactar dan uno extra)');
  }
  if (o.bloodshed) {
    mods.devastating = true;
    notes.push('Unholy Bloodshed: los críticos al herir son mortales');
  }
  return { weapons, mods, notes };
}

export function attack(g: Game, id: string, target: string, type: 'RANGED' | 'MELEE', o: AttackOpts = {}) {
  const plan = planAttack(g, id, target, type, o);
  const result = resolveRoll({ kind: 'attack', weapons: plan.weapons, target: targetOf(g, target), mods: plan.mods });
  const outcome = applyResult(g, target, result, id);
  return { plan, result, outcome };
}

export interface Outcome {
  destroyed: boolean;
  captainKilled: boolean;
  freedLeaders: string[];
}

function credit(g: Game, attackerId: string | undefined, killed: number, vehicle: boolean) {
  if (!attackerId) return;
  const a = g.units[squadOf(g, attackerId)] ?? g.units[attackerId];
  a.kills += killed;
  if (vehicle) a.vehicles += 1;
}

export function applyResult(g: Game, id: string, res: RollResult, attackerId?: string): Outcome {
  const u = g.units[id];
  const before = u.alive;
  const guarded = id === CAPTAIN_UNIT && u.alive > 1;
  u.alive = Math.max(0, u.alive - res.modelsKilled);
  if (res.woundsLeftOnModel !== undefined) u.wounds = res.woundsLeftOnModel;
  if (guarded && u.alive === 1) u.wounds = statsOf(u).woundsPerModel; // ahora recibe el Capitán
  return finishDamage(g, id, before, attackerId);
}

export function applyMortals(g: Game, id: string, n: number, attackerId?: string): Outcome {
  const u = g.units[id];
  const before = u.alive;
  for (let i = 0; i < n && u.alive > 0; i++) {
    u.wounds -= 1;
    if (u.wounds <= 0) {
      u.alive -= 1;
      u.wounds = u.alive > 0 ? statsOf(u).woundsPerModel : 0;
    }
  }
  return finishDamage(g, id, before, attackerId);
}

function finishDamage(g: Game, id: string, before: number, attackerId?: string): Outcome {
  const u = g.units[id];
  const killed = before - u.alive;
  const destroyed = u.alive === 0 && before > 0;
  credit(g, attackerId, killed, destroyed && isVehicle(id));
  const captainKilled = id === CAPTAIN_UNIT && destroyed;
  if (captainKilled) g.captainDead = true;
  const freedLeaders: string[] = [];
  if (destroyed) {
    for (const m of Object.values(g.units)) {
      if (m.attachedTo === id && m.alive > 0) {
        m.attachedTo = undefined;
        freedLeaders.push(m.id);
      }
    }
    g.log.push(`${u.name} destruida`);
  }
  updateControl(g);
  return { destroyed, captainKilled, freedLeaders };
}

// ───────────── probabilidades para el consejero ─────────────

export function p2d6(n: number): number {
  if (n <= 2) return 1;
  if (n > 12) return 0;
  let c = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b >= n) c++;
  return c / 36;
}

export function expected(g: Game, id: string, target: string, type: 'RANGED' | 'MELEE', o: AttackOpts = {}, n = 30) {
  const plan = planAttack(g, id, target, type, o);
  if (!plan.weapons.length) return { dmg: 0, kills: 0, killChance: 0 };
  const t = targetOf(g, target);
  let dmg = 0;
  let kills = 0;
  let wipe = 0;
  const total = woundsLeft(g, target);
  for (let i = 0; i < n; i++) {
    const r = resolveRoll({ kind: 'attack', weapons: plan.weapons, target: t, mods: plan.mods });
    dmg += r.damage;
    kills += r.modelsKilled;
    if (r.damage >= total || r.modelsKilled >= t.models) wipe++;
  }
  return { dmg: dmg / n, kills: kills / n, killChance: wipe / n };
}

export function chargeNeeded(g: Game, id: string, target: string): number {
  return Math.max(2, Math.ceil(squadEdge(g, id, target) - ENGAGE - 1e-6));
}

export function chargeBonus(g: Game, id: string, target: string, haste: boolean): { bonus: number; why: string[] } {
  const why: string[] = [];
  let bonus = 0;
  if (members(g, id).some((m) => m.id === 'master_of_possession')) {
    bonus++;
    why.push('+1 Master of Possession');
  }
  if (haste && objectiveOf(g, target)) {
    bonus++;
    why.push("+1 Reavers' Haste (objetivo sobre un marcador)");
  }
  return { bonus, why };
}

export function rollD3(): number {
  return resolveDiceExpr('D3').total;
}

// ───────────── puntuación ─────────────

export function objectivesHeld(g: Game, side: Side): number {
  updateControl(g);
  return Object.values(g.control).filter((c) => c === side).length;
}

/** Desde la ronda 2, al final de tu turno: 5 PV por objetivo controlado (máx. 15). */
export function scoreTurn(g: Game, side: Side): number {
  if (g.round < 2) return 0;
  const pts = Math.min(15, objectivesHeld(g, side) * 5);
  g.vp[side] += pts;
  return pts;
}

export function checkWipe(g: Game): boolean {
  if (g.over) return true;
  const alive = (s: Side) => Object.values(g.units).some((u) => u.side === s && u.alive > 0);
  if (!alive('E')) g.over = { winner: 'P', reason: 'Has aniquilado al ejército enemigo.' };
  else if (!alive('P')) g.over = { winner: 'E', reason: 'Tu ejército ha sido aniquilado.' };
  return !!g.over;
}

export function resetTurnFlags(g: Game, side: Side) {
  for (const u of Object.values(g.units)) {
    if (u.side !== side) {
      u.fought = false;
      continue;
    }
    u.moved = u.advanced = u.fellBack = u.shot = u.charged = u.fought = false;
  }
  g.usedTurn = [];
}

export const UNIT_VALUE: Record<string, number> = {
  lord_discordant: 3,
  possessed: 2.5,
  chaos_terminators: 2.2,
  obliterators: 2.2,
  legionaries: 1.6,
  havocs: 1.8,
  master_of_executions: 1.5,
  master_of_possession: 1.5,
  en_sm_intercessors: 2,
  en_sm_terminators: 2.2,
  en_sm_eradicators: 2,
  en_sm_vanguard: 1.6,
  en_sm_lancer: 2.6,
};
