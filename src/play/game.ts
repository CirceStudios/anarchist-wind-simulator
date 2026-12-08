// Partida libre: reglas simplificadas (10ª/11ª) para jugar de verdad contra la IA.
// Todo es geometría sobre un mapa oficial: distancias borde a borde, línea de visión
// a través de ruinas, cobertura, objetivos y zona de amenaza de 1".
import { generateCoherentClusterOffsets, resolveDiceExpr } from '../engine/combatEngine';
import { getEnemyUnitWeapons, isPositionInDeploymentZone } from '../engine/opponentAi';
import { DiceExpr, ObjectiveMarker, TerrainZone, UnitKeyword, UnitStats, WeaponProfile } from '../types/warhammer';
import { AttackMods, RollResult, TargetProfile, resolveRoll } from '../tutorial/dice';
import { Pos, initialPlacements } from '../tutorial/scenes';
import { applyStats, applyWeapon, chargeFx } from './vetFx';
import { Battle, BattleConfig, battle, boon, FRIENDLY_TEMPLATES as FRIENDLY, setBattle } from './battle';
import { DEFAULT_MISSION, MissionState, recordDestroyed, recordHit, setupMissions } from './missions';
import { emit } from './tap';
import { ocBonus, smAttack } from './smStrats';
import { CSM11_STATS, CSM11_WEAPONS, Doctrine, FLESHMETAL_11, SM11_LEADER, SM11_STATS, isGravis, isTacticus, sm11Weapons } from '../data/codex11';

export type Side = 'P' | 'E';
export type Phase = 'DESTACAMENTO' | 'DESPLIEGUE' | 'MANDO' | 'MOVIMIENTO' | 'DISPARO' | 'CARGA' | 'COMBATE';
export type MoveMode = 'move' | 'advance' | 'fallback' | 'deep' | 'raid' | 'deploy' | 'edge' | 'scout';
export const PHASE_NAME: Record<Phase, string> = {
  DESTACAMENTO: 'Elección de destacamento',
  DESPLIEGUE: 'Despliegue',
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

export interface Unit {
  id: string;
  side: Side;
  name: string;
  x: number;
  y: number;
  alive: number; // miniaturas vivas (guardaespaldas + líder)
  max: number;
  wounds: number; // heridas de la miniatura de la escuadra que está recibiendo el daño
  leaderAlive?: boolean; // unidades rivales con líder (Capitán, Warboss...)
  leaderWounds?: number;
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
  pivotal?: boolean; // Pivotal Moment: dispara y carga aunque haya avanzado o retrocedido
  focus?: boolean; // Renewed Focus
  harbored?: 'LETHAL' | 'SUSTAINED'; // Harbored Power
  escalated?: boolean; // entró en la ronda 1 con Rapid Escalation
}

/** Lo que el Cogitador apunta para el análisis de después. */
export interface Stats {
  turns: { round: number; cpLeft: number; idle: string[]; held: number; theirs: number }[];
  charges: { unit: string; target: string; p: number; ok: boolean; round: number; side: Side }[];
  pacts: { made: number; failed: number; selfDamage: number };
  dealt: Record<string, number>;
  taken: Record<string, number>;
  strats: Record<string, number>;
  leaders: string[]; // líderes rivales que has matado
  reserveLost: string[];
  firstBlood: Side | null;
  // informe final (V6): solo se apunta, no cambia nada de la partida
  timeline?: { round: number; turn: Side; P: number; E: number }[]; // marcador al final de cada turno
  trail?: { id: string; side: Side; x: number; y: number }[]; // dónde estaba cada unidad al final de cada turno
  deaths?: { id: string; side: Side; x: number; y: number; round: number }[]; // dónde cayó cada unidad
}

export interface Game {
  cfg: BattleConfig;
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
  sticky?: Record<string, Side>; // objetivos «pegados» por Cultists: siguen siendo de ese bando aunque se vacíen, hasta que el rival los controle
  mood: 'firme' | 'furioso';
  warlordDead: boolean;
  over: null | { winner: Side | 'empate'; reason: string };
  log: string[];
  mission: string;
  oath: string | null; // Oath of Moment del rival: su unidad marcada
  difficulty: Difficulty;
  stats: Stats;
  objs: ObjectiveMarker[]; // objetivos que siguen en la mesa (algunas misiones los mueven o queman)
  ms: MissionState;
  cmdArmed?: boolean; // Command Re-roll preparado desde el menú de estratagemas
  armed?: string[]; // otras estratagemas preparadas desde el menú: se gastan solas al llegar su momento
  smArmed?: { key: string; unit?: string; obj?: string; phase: string }[]; // estratagemas de los marines preparadas por el Cogitador (se pagan al hacer efecto)
  smActive?: { key: string; unit: string; phase: string }[]; // … y ya pagadas, activas el resto de la fase
  suppressed?: string[]; // Domination Fire: unidades de Circe con −1 al impactar hasta el siguiente turno del Imperio
  forEmperor?: string; // For the Emperor!: unidad con +1 OC hasta la siguiente fase de Mando del Imperio
  stratLog?: { n: number; side: Side; key: string; cp: number; unit?: string; round: number; phase: Phase }[]; // cada estratagema usada (para la pantalla que la explica)
  enhancement?: 'champion' | 'reliquary'; // Terminator Storm Force: mejora que lleva el sargento de sus Terminators
  aiOrders?: Partial<Record<Side, { key: string; o: Record<string, string> }>>; // DeepSeek: órdenes de la fase en curso (reparto de fuego, combate, pactos)
  aiStrat?: Partial<Record<Side, { phase: string; asked: string[]; use: string[] }>>; // DeepSeek: estratagemas que decidió usar (o no) en la fase en curso
  detachments?: string[]; // 11ª: destacamentos del rival (los elige el Cogitador al empezar)
  doctrine?: Doctrine | null; // 11ª: Combat Doctrine activa del rival
  doctrineUsed?: Partial<Record<Doctrine, number>>;
  pendingDeploy?: { P: string[]; E: string[] }; // despliegue alterno: miniaturas aún por colocar (no están en la Reserva)
  attacker?: Side; // tirada de atacante/defensor (despliegue alterno): el atacante despliega y juega primero; sin ella, el Caos va primero
}

/** Partida nueva con el códice de 11ª (perfiles, Pacto Oscuro antes de atacar, doctrinas). */
export const codex11 = () => !!battle().cfg.codex11;
/** El rival es el ejército de Space Marines con datasheets de 11ª. */
export const smArmy = () => codex11() && battle().scenario.faction === 'Space Marines';
export const hasDet = (g: Game, d: string) => smArmy() && !!g.detachments?.includes(d);
export const doctrineOn = (g: Game, d: Doctrine) => smArmy() && g.doctrine === d;

export type Difficulty = 'recluta' | 'veterano' | 'senor';
export const DIFFICULTY: Record<Difficulty, { label: string; hint: string; startCp: number; oathWounds: boolean }> = {
  recluta: { label: 'Recluta', hint: 'el rival no usa su regla de ejército (Oath of Moment y similares)', startCp: 0, oathWounds: false },
  veterano: { label: 'Veterano', hint: 'reglas completas del rival', startCp: 0, oathWounds: false },
  senor: { label: 'Señor de la Guerra', hint: 'rival con +2 PM; su regla de ejército también repite los 1 al herir', startCp: 2, oathWounds: true },
};

// ───────────── perfiles ─────────────

const enemyOf = (id: string) => battle().enemies[id];

export function hasLeader(u: Unit): boolean {
  return u.side === 'E' && !!enemyOf(u.id)?.leaderProfile && !!u.leaderAlive;
}

/** Guardaespaldas vivos (sin contar al líder). */
export function bodyguards(u: Unit): number {
  return u.alive - (hasLeader(u) ? 1 : 0);
}

export function leaderName(id: string): string {
  return enemyOf(id)?.leaderProfile?.name ?? 'el líder';
}

export function statsOf(u: Unit, part: 'auto' | 'leader' = 'auto'): UnitStats {
  if (u.side === 'P') return friendStats(u.id);
  const e = enemyOf(u.id);
  if (e.leaderProfile && u.leaderAlive && (part === 'leader' || bodyguards(u) <= 0)) return (smArmy() && SM11_LEADER[u.id]) || e.leaderProfile.stats;
  return foeStats(u.id);
}

function friendStats(id: string): UnitStats {
  const st = FRIENDLY[id].stats;
  const raw = codex11() && CSM11_STATS[id] ? { ...st, ...CSM11_STATS[id] } : st;
  const base = applyStats(raw, battle().cfg.vets?.[id]); // veteranía: mejoras del árbol y secuelas
  // Nurgle: su bendición da +1 OC; su maldición, −1" de movimiento
  if (!battle().cfg.boons?.length) return base;
  return { ...base, oc: base.oc + (boon('n+') ? 1 : 0), movement: Math.max(1, base.movement - (boon('n-') ? 1 : 0)) };
}
function foeStats(id: string): UnitStats {
  return (smArmy() && SM11_STATS[id]) || enemyOf(id).stats;
}

export function keywordsOf(id: string): UnitKeyword[] {
  return FRIENDLY[id]?.keywords ?? enemyOf(id)?.keywords ?? [];
}

export const isVehicle = (id: string) => keywordsOf(id).includes('VEHICLE') || keywordsOf(id).includes('MONSTER');
export const unitName = (id: string) => battle().infos[id]?.label ?? id;
export const hasChaosIcon = (id: string) => !!FRIENDLY[id]?.hasChaosIcon;

/** Grupos de armas que se eligen al disparar (no en el equipo). */
const SHOT_CHOICE = new Set(['leg_plasma', 'havoc_plasma', 'mop_rite']);
const SHOT_DEFAULT: Record<string, string> = {
  leg_plasma: 'leg_plasma_std',
  havoc_plasma: 'havoc_plasma_std',
  mop_rite: 'mop_rite_witchfire',
  fleshmetal: 'oblit_focused',
  ld_primary: 'ld_autocannon',
  ld_secondary: 'ld_injector',
};

export const FLESHMETAL = [
  { id: 'oblit_focused', label: 'Focused Warp Fire', hint: 'antitanque: F12 FP-3 D6+1, Melta 2' },
  { id: 'oblit_hail', label: 'Warp Hail', hint: 'contra élite: D6+3 disparos F8 FP-2 D2' },
  { id: 'oblit_rupture', label: 'Warp Rupture', hint: 'lanzallamas: impacta solo, ignora cobertura' },
];

/** Armas de carne de los Obliterators (perfiles de 11ª en las partidas nuevas). */
export const fleshmetalChoices = () => (codex11() ? FLESHMETAL_11 : FLESHMETAL);

export interface WeaponOpts {
  fleshmetal?: string;
  all?: boolean; // incluye las alternativas (plasma estándar / sobrecarga, ritos)
}

/** Terminators de Circe tal como son en su mesa: 4 combi-bolters (A2, Rapid Fire 2) y el Reaper autocannon,
 *  en lugar de las 4 Combi-weapons. El Reaper y las armas de combate no cambian. */
function termBolterKit(ws: WeaponProfile[]): WeaponProfile[] {
  const bolter: WeaponProfile = { id: 'term_combi_bolter', name: 'Combi-bolter (×4)', type: 'RANGED', rangeInches: 24, attacks: 2, skill: 3, strength: 5, ap: -1, damage: 1, countInUnit: 4, abilities: ['RAPID_FIRE_2', 'ASSAULT'] };
  return ws.map((w) => (w.id === 'term_combi' ? bolter : w));
}

/** Cambia cuántas copias del arma disparan y, si el nombre lleva «(×4)», lo pone al día («(×3)»). */
function withCount(w: WeaponProfile, n: number): WeaponProfile {
  return { ...w, countInUnit: n, name: w.name.replace(/\(×\d+\)/, `(×${n})`) };
}

export function weaponsOf(u: Unit, type: 'RANGED' | 'MELEE', o: WeaponOpts = {}): WeaponProfile[] {
  let list: WeaponProfile[];
  let body = u.alive;
  let maxBody = u.max;
  if (u.side === 'P') {
    const loadout = battle().cfg.loadout;
    const c11 = codex11();
    const vk = battle().cfg.vets?.[u.id];
    const base = u.id === 'chaos_terminators' && battle().cfg.termBolters ? termBolterKit(FRIENDLY[u.id].weapons) : FRIENDLY[u.id].weapons;
    list = base.map((w) => applyWeapon(c11 && CSM11_WEAPONS[w.id] ? { ...w, ...CSM11_WEAPONS[w.id] } : w, vk)).filter((w) => {
      const grp = w.optionGroup;
      if (!grp) return true;
      if (o.all && SHOT_CHOICE.has(grp)) return true;
      const pick = grp === 'fleshmetal' && o.fleshmetal ? o.fleshmetal : loadout[grp] ?? SHOT_DEFAULT[grp];
      return w.id === pick;
    });
  } else {
    const e = enemyOf(u.id);
    const ws = (smArmy() && sm11Weapons(e.id, e.modelsCount)) || getEnemyUnitWeapons(e);
    list = [...ws.ranged, ...ws.melee].filter((w) => !w.id.includes('leader') || u.leaderAlive);
    if (e.leaderProfile) {
      body = bodyguards(u);
      maxBody = u.max - 1;
    }
  }
  let ofType = list.filter((w) => w.type === type);
  if (lordsOfWar(u)) {
    ofType = ofType.map((w) => (isWarlordWeapon(u, w) && typeof w.attacks === 'number' ? { ...w, attacks: w.attacks + 3, name: `${w.name} (+3 A)` } : w));
  }
  const scaled = ofType
    .map((w) => {
      if (w.id.includes('leader') || u.max <= 1) return w; // el arma del líder no escala
      return withCount(w, Math.round((w.countInUnit * Math.max(0, body)) / maxBody));
    })
    .filter((w) => w.countInUnit > 0);
  const anyBody = scaled.some((w) => !w.id.includes('leader'));
  if (!anyBody && body > 0) {
    const first = ofType.find((w) => !w.id.includes('leader'));
    if (first) scaled.unshift(withCount(first, 1));
  }
  return scaled;
}

let lordsActive = false;
/** Lords of War: +3 ataques a las armas del señor de la guerra (no vehículos). */
export function setLordsOfWar(on: boolean) {
  lordsActive = on;
}
function lordsOfWar(u: Unit): boolean {
  if (!lordsActive || isVehicle(u.id)) return false;
  return u.id === 'lord_discordant' || (u.side === 'E' && battle().warlord === u.id && !!u.leaderAlive);
}
function isWarlordWeapon(u: Unit, w: WeaponProfile): boolean {
  return u.side === 'P' || w.id.includes('leader');
}

/** Perfil de quien recibe los ataques. Con `precision`, el líder directamente. */
export function targetOf(g: Game, id: string, precision = false): TargetProfile {
  const u = g.units[id];
  const kw = keywordsOf(id);
  const toLeader = hasLeader(u) && (precision || bodyguards(u) <= 0);
  const s = statsOf(u, toLeader ? 'leader' : 'auto');
  return {
    toughness: s.toughness,
    save: s.save,
    invuln: s.invuln,
    woundsPerModel: s.woundsPerModel,
    models: toLeader ? 1 : hasLeader(u) ? bodyguards(u) : u.alive,
    currentWounds: toLeader ? u.leaderWounds : u.wounds,
    isVehicle: kw.includes('VEHICLE'),
    isInfantry: kw.includes('INFANTRY'),
  };
}

/** Heridas totales que le quedan a la unidad. */
export function woundsLeft(g: Game, id: string): number {
  const u = g.units[id];
  if (u.alive <= 0) return 0;
  const lead = hasLeader(u) ? u.leaderWounds ?? 0 : 0;
  const body = bodyguards(u);
  if (body <= 0) return lead;
  return lead + u.wounds + (body - 1) * enemyOrFriendStats(u).woundsPerModel;
}

/** Heridas totales con las que empezó la unidad (líder incluido). */
export function maxWounds(u: Unit): number {
  const lp = u.side === 'E' ? enemyOf(u.id)?.leaderProfile : undefined;
  const w = enemyOrFriendStats(u).woundsPerModel;
  return lp ? lp.stats.woundsPerModel + (u.max - 1) * w : u.max * w;
}

export const enemyOrFriendStats = (u: Unit): UnitStats => (u.side === 'P' ? friendStats(u.id) : foeStats(u.id));

// ───────────── unidades y escuadras ─────────────

export function newGame(cfg: BattleConfig, mission: string, difficulty: Difficulty = 'veterano'): Game {
  const b = setBattle(cfg);
  const tutorialLayout = cfg.scenario === 0 && cfg.map === 'Hammer and Anvil';
  const init = initialPlacements();
  const units: Record<string, Unit> = {};
  for (const info of b.units) {
    const side: Side = info.side === 'FRIENDLY' ? 'P' : 'E';
    const p = tutorialLayout ? init[info.id] : undefined;
    const kw = side === 'P' ? FRIENDLY[info.id].keywords : b.enemies[info.id].keywords;
    const u: Unit = {
      id: info.id,
      side,
      name: info.label,
      x: p?.x ?? 0,
      y: p?.y ?? 0,
      alive: info.models,
      max: info.models,
      wounds: 0,
      reserve: side === 'P' && kw.includes('DEEP_STRIKE'),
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
    if (side === 'E' && b.enemies[info.id].leaderProfile) {
      u.leaderAlive = true;
      u.leaderWounds = b.enemies[info.id].leaderProfile!.stats.woundsPerModel;
    }
    u.wounds = enemyOrFriendStats(u).woundsPerModel;
    units[info.id] = u;
  }
  const g: Game = {
    cfg,
    objs: b.objectives.map((o, i) => ({ ...o, num: i + 1 })),
    ms: undefined as unknown as MissionState,
    round: 1,
    turn: 'P',
    phase: 'MANDO',
    cp: { P: boon('t+') ? 1 : 0, E: DIFFICULTY[difficulty].startCp + (boon('t-') ? 1 : 0) }, // Tzeentch: bendición = +1 PM al empezar; maldición = +1 PM al rival
    vp: { P: 0, E: 0 },
    units,
    used: [],
    usedTurn: [],
    marked: null,
    bloodshedUsed: false,
    control: {},
    mood: 'firme',
    warlordDead: false,
    over: null,
    log: [],
    mission,
    oath: null,
    difficulty,
    stats: {
      turns: [],
      charges: [],
      pacts: { made: 0, failed: 0, selfDamage: 0 },
      dealt: {},
      taken: {},
      strats: {},
      leaders: [],
      reserveLost: [],
      firstBlood: null,
      timeline: [],
      trail: [],
      deaths: [],
    },
  };
  if (!tutorialLayout) {
    autoDeploy(g, 'E');
    autoDeploy(g, 'P');
  }
  setupMissions(g, cfg.mission ?? DEFAULT_MISSION);
  setLordsOfWar(g.ms.twist === 'lords');
  updateControl(g);
  if (cfg.altDeploy) {
    // despliegue alterno: la partida empieza con el campo limpio (todo fuera de la mesa, conservando la formación)
    for (const u of Object.values(g.units)) {
      if (u.attachedTo && g.units[u.attachedTo]) continue;
      moveSquad(g, u.id, { x: -50, y: -50 });
      for (const m of members(g, u.id)) m.reserve = true;
    }
    // todo está «por desplegar» (no en la Reserva) hasta que se decidan las reservas y se coloque
    const all = (side: Side) => Object.values(g.units).filter((u) => u.side === side).map((u) => u.id);
    g.pendingDeploy = { P: all('P'), E: all('E') };
    updateControl(g);
  }
  return g;
}

export const onTable = (u: Unit) => u.alive > 0 && !u.reserve;

/** Unidad "cabeza" de la escuadra (el guardaespaldas si el personaje está unido). */
export function squadOf(g: Game, id: string): string {
  const u = g.units[id];
  if (u?.attachedTo && g.units[u.attachedTo]?.alive > 0) return u.attachedTo;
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
  const info = battle().infos[id];
  const key = `${id}:${info.models}:${info.baseMm}`;
  OFFSETS[key] ??= generateCoherentClusterOffsets(info.models, info.baseMm);
  return OFFSETS[key];
}

export function unitModels(u: Unit, at?: Pos): Circle[] {
  const info = battle().infos[u.id];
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

interface TerrainPoly {
  t: TerrainZone;
  P: Pos[];
  hard: boolean;
}
const TERRAIN_CACHE = new WeakMap<Battle, TerrainPoly[]>();
export const terrainPolys = (): TerrainPoly[] => terrain();
function terrain(): TerrainPoly[] {
  const b = battle();
  let t = TERRAIN_CACHE.get(b);
  if (!t) {
    t = b.terrain.map((z) => ({ t: z, P: poly(z), hard: z.wallStyle === 'CONTAINER' || z.wallStyle.startsWith('BAR') }));
    TERRAIN_CACHE.set(b, t);
  }
  return t;
}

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

/** Línea de visión de un punto a otro (para las capas didácticas del tablero): ninguna ruina opaca en medio. */
export function pointSees(a: Pos, b: Pos): boolean {
  return terrain()
    .filter((x) => x.t.losBlocked)
    .every(({ P }) => inside(P, a) || inside(P, b) || !segHitsPoly(a, b, P));
}

/** Línea de visión: basta con que una miniatura vea a otra sin una ruina en medio. */
export function canSee(g: Game, from: string, to: string): boolean {
  const A = squadModels(g, from);
  const B = squadModels(g, to);
  const blockers = terrain().filter((x) => x.t.losBlocked);
  return A.some((m) =>
    B.some((n) => blockers.every(({ P }) => inside(P, m) || inside(P, n) || !segHitsPoly(m, n, P)))
  );
}

/** Beneficio de Cobertura: dentro de una pieza de terreno o con terreno de por medio. */
export function inCover(g: Game, from: string, to: string): boolean {
  const B = squadModels(g, to);
  const T = terrain();
  if (B.some((m) => T.some(({ P }) => inside(P, m)))) return true;
  const a = centerOf(g, from);
  const b = centerOf(g, to);
  return T.some(({ P }) => !inside(P, a) && segHitsPoly(a, b, P));
}

export function objectiveOf(g: Game, id: string): string | null {
  const ms = squadModels(g, id);
  for (const o of g.objs) {
    if (ms.some((m) => Math.hypot(m.x - o.x, m.y - o.y) - m.r <= o.radiusInches)) return o.id;
  }
  return null;
}

/** Unidades con objetivos pegajosos (Sticky): en el ejército de Circe, solo los Cultists. */
export const isStickyUnit = (u: Unit) => u.side === 'P' && u.id === 'cultists';

export function updateControl(g: Game) {
  for (const o of g.objs) {
    const oc: Record<Side, number> = { P: 0, E: 0 };
    for (const u of Object.values(g.units)) {
      if (!onTable(u)) continue;
      const n = unitModels(u).filter((m) => Math.hypot(m.x - o.x, m.y - o.y) - m.r <= o.radiusInches).length;
      oc[u.side] += n * (enemyOrFriendStats(u).oc + ocBonus(g, u.id));
    }
    if (!g.cfg.stickyCultists) {
      // partidas antiguas: cualquier objetivo vacío seguía siendo de quien lo tuvo
      if (oc.P > oc.E) g.control[o.id] = 'P';
      else if (oc.E > oc.P) g.control[o.id] = 'E';
      else if (oc.P === 0) g.control[o.id] = g.control[o.id] ?? null;
      else g.control[o.id] = null;
      continue;
    }
    const sticky = (g.sticky ??= {});
    const winner: Side | null = oc.P > oc.E ? 'P' : oc.E > oc.P ? 'E' : null;
    if (winner) {
      g.control[o.id] = winner;
      if (sticky[o.id] && sticky[o.id] !== winner) delete sticky[o.id]; // el rival lo toma: se despega
      // Cultists dentro del radio de un objetivo que su bando controla: lo dejan «pegado»
      if (Object.values(g.units).some((u) => u.side === winner && isStickyUnit(u) && onTable(u) && unitModels(u).some((m) => Math.hypot(m.x - o.x, m.y - o.y) - m.r <= o.radiusInches))) sticky[o.id] = winner;
    } else if (oc.P === 0) g.control[o.id] = sticky[o.id] ?? null; // vacío: solo sigue controlado si estaba pegado
    else g.control[o.id] = null; // empate disputado
  }
}

export function engagedWith(g: Game, id: string): string[] {
  const side = g.units[id].side;
  const A = squadModels(g, id);
  return squads(g, other(side)).filter((e) => edge(A, squadModels(g, e)) <= ENGAGE + 0.05);
}

export const isEngaged = (g: Game, id: string) => engagedWith(g, id).length > 0;
/** Big Guns Never Tire: vehículos y monstruos disparan aunque estén trabados (con −1 al impactar). */
export const bigGuns = (g: Game, id: string) => !!battle().cfg.bigGuns && isVehicle(id);

export function inZone(p: Pos, side: Side): boolean {
  return isPositionInDeploymentZone(p, side === 'P' ? 'FRIENDLY' : 'ENEMY', battle().cfg.map);
}

/** Comprueba si una escuadra puede acabar en `dest`. Devuelve el motivo si no puede. */
export function checkDestination(g: Game, id: string, dest: Pos, max: number, mode: MoveMode): string | null {
  const head = g.units[squadOf(g, id)];
  if (mode !== 'deep' && mode !== 'deploy' && mode !== 'edge' && Math.hypot(dest.x - head.x, dest.y - head.y) > max + 0.05) {
    return `Demasiado lejos: ahí hay ${Math.hypot(dest.x - head.x, dest.y - head.y).toFixed(1)}" y solo puedes mover ${max}".`;
  }
  const ms = squadModels(g, id, dest);
  if (ms.some((m) => m.x - m.r < 0 || m.y - m.r < 0 || m.x + m.r > W || m.y + m.r > H)) return 'Te sales de la mesa.';
  if (mode === 'deploy') {
    const pts = ms.flatMap((m) => [m, { x: m.x - m.r, y: m.y }, { x: m.x + m.r, y: m.y }, { x: m.x, y: m.y - m.r }, { x: m.x, y: m.y + m.r }]);
    if (!pts.every((p) => inZone(p, head.side))) return 'Tiene que quedar ENTERA dentro de tu zona de despliegue (la franja roja).';
  }
  if (mode === 'edge') {
    const pts = ms.flatMap((m) => [m, { x: m.x - m.r, y: m.y }, { x: m.x + m.r, y: m.y }, { x: m.x, y: m.y - m.r }, { x: m.x, y: m.y + m.r }]);
    if (!pts.every((p) => Math.min(p.x, p.y, W - p.x, H - p.y) <= 6)) return 'Desde la Reserva Estratégica se entra ENTERA a 6" o menos de un borde de la mesa.';
    if (pts.some((p) => inZone(p, other(head.side)))) return 'No puedes entrar dentro de la zona de despliegue rival.';
  }
  const mine = new Set(members(g, id).map((m) => m.id));
  for (const u of Object.values(g.units)) {
    if (!onTable(u) || mine.has(u.id)) continue;
    const d = edge(ms, unitModels(u));
    if (d < 0) return `Ahí ya está ${u.name}: las peanas no se pueden pisar.`;
    if (u.side !== head.side && d < ENGAGE) {
      return 'No puedes acabar a menos de 1" de un enemigo moviendo: eso solo se hace CARGANDO.';
    }
    // 9": contra cualquier miniatura enemiga (también los personajes unidos; las partidas antiguas medían solo a la cabeza)
    if ((mode === 'deep' || mode === 'edge') && u.side !== head.side && (g.cfg.altDeploy || squadOf(g, u.id) === u.id) && d <= 9) {
      return `Los refuerzos tienen que caer a MÁS de 9" de cualquier enemigo (${u.name} está a ${d.toFixed(1)}").`;
    }
    if (mode === 'scout' && u.side !== head.side && d <= 9) {
      return `El movimiento Scouts tiene que acabar a MÁS de 9" de cualquier enemigo (${u.name} está a ${d.toFixed(1)}").`;
    }
  }
  const bulky = tooBigForRuins(head.id);
  for (const { t, P, hard } of terrain()) {
    if (hard && ms.some((m) => circleHitsPoly(m, P))) return `No puedes acabar encima de ${t.name.toLowerCase()}.`;
    if (!hard && bulky && ms.some((m) => circleHitsPoly(m, P))) {
      return `${head.name} es demasiado grande para meterse en una ruina (solo entra la INFANTERÍA).`;
    }
  }
  return null;
}

export function moveSquad(g: Game, id: string, dest: Pos) {
  const head = g.units[squadOf(g, id)];
  const dx = dest.x - head.x;
  const dy = dest.y - head.y;
  if (g.phase !== 'DESPLIEGUE' && !head.reserve && Math.hypot(dx, dy) <= 30 /* más es colocar o caer de la Reserva */) emit(g, { k: 'move', side: head.side, unit: head.id, d: Math.hypot(dx, dy), adv: head.advanced, fb: head.fellBack });
  for (const m of members(g, id)) {
    m.x += dx;
    m.y += dy;
  }
  updateControl(g);
}

/** Despliegue automático: cada escuadra en el mejor hueco libre de su zona, hacia el centro. */
export function autoDeploy(g: Game, side: Side) {
  const heads = Object.values(g.units).filter((u) => u.side === side && !u.reserve && !(u.attachedTo && g.units[u.attachedTo]));
  // primero lo grande, que es lo que menos cabe
  heads.sort((a, b) => (battle().infos[b.id].ovalMm ? 1 : 0) - (battle().infos[a.id].ovalMm ? 1 : 0) || b.max - a.max);
  const cands: Pos[] = [];
  for (let x = 2; x <= W - 2; x += 1.5) for (let y = 2; y <= H - 2; y += 1.5) if (inZone({ x, y }, side)) cands.push({ x, y });
  const front = (p: Pos) => Math.hypot(p.x - 30, p.y - 22);
  cands.sort((a, b) => front(a) - front(b));
  const placed = new Set<string>();
  for (const u of heads) {
    const chars = Object.values(g.units).filter((c) => c.attachedTo === u.id);
    let best: Pos | null = null;
    let bestScore = -Infinity;
    for (const p of cands) {
      // colocar provisionalmente al personaje a su lado
      u.x = p.x;
      u.y = p.y;
      chars.forEach((c, i) => {
        c.x = p.x - (battle().infos[u.id].baseMm / 25.4) * 1.6 - 0.8;
        c.y = p.y + i * 1.5;
      });
      const others = Object.values(g.units).filter((o) => placed.has(o.id) || o.side !== side);
      const ms = squadModels(g, u.id);
      const zoneOk = ms.every((m) => inZone({ x: m.x - m.r, y: m.y }, side) && inZone({ x: m.x + m.r, y: m.y }, side) && inZone({ x: m.x, y: m.y - m.r }, side) && inZone({ x: m.x, y: m.y + m.r }, side));
      if (!zoneOk) continue;
      const clear = others.filter((o) => onTable(o)).every((o) => edge(ms, unitModels(o)) >= 1.5);
      if (!clear) continue;
      const err = checkTerrain(u.id, ms);
      if (err) continue;
      const spread = others.filter((o) => o.side === side && onTable(o)).reduce((s, o) => s + Math.min(6, edge(ms, unitModels(o))), 0);
      const score = -front(p) + spread * 0.6;
      if (score > bestScore) {
        bestScore = score;
        best = { ...p };
      }
    }
    if (best) {
      u.x = best.x;
      u.y = best.y;
      chars.forEach((c, i) => {
        c.x = best!.x - (battle().infos[u.id].baseMm / 25.4) * 1.6 - 0.8;
        c.y = best!.y + i * 1.5;
      });
    }
    placed.add(u.id);
    chars.forEach((c) => placed.add(c.id));
  }
}

/** Reglas de 11ª: cualquier unidad entra en las ruinas. Partidas guardadas antiguas: solo la infantería. */
function tooBigForRuins(id: string): boolean {
  if (battle().cfg.heavyInRuins) return false;
  const kw = keywordsOf(id);
  return kw.includes('MOUNTED') || kw.includes('VEHICLE') || kw.includes('MONSTER');
}

function checkTerrain(id: string, ms: Circle[]): string | null {
  const bulky = tooBigForRuins(id);
  for (const { P, hard } of terrain()) {
    if ((hard || bulky) && ms.some((m) => circleHitsPoly(m, P))) return 'terreno';
  }
  return null;
}

/** Coloca la escuadra que carga en contacto con su objetivo. */
export function placeInContact(g: Game, id: string, target: string, maxMove = Infinity) {
  moveSquad(g, id, contactSpot(g, id, target, maxMove));
}

/** Dónde acaba una carga: en línea recta hasta el contacto o, si está tapado, rodeando al blanco. */
export function contactSpot(g: Game, id: string, target: string, maxMove = Infinity): Pos {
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
  let best = { x: start.x + (tc.x - start.x) * lo, y: start.y + (tc.y - start.y) * lo };
  // Si el camino recto está tapado (p. ej. por otra unidad que ya cargó), rodea al blanco:
  // el hueco trabado más cercano, sin solaparse con nadie y sin pasarse de lo que sacó en la carga.
  if (battle().cfg.chargeWrap && edge(squadModels(g, id, best), T) > ENGAGE) {
    const R0 = Math.hypot(start.x - tc.x, start.y - tc.y);
    const a0 = Math.atan2(start.y - tc.y, start.x - tc.x);
    const inBoard = (p: Pos) => squadModels(g, id, p).every((c) => c.x - c.r >= 0 && c.x + c.r <= W && c.y - c.r >= 0 && c.y + c.r <= H);
    let pick: Pos | null = null;
    let pickD = Infinity;
    for (let k = 1; k <= 36; k++) {
      const a = a0 + Math.ceil(k / 2) * (Math.PI / 18) * (k % 2 ? 1 : -1); // alterna a izquierda y derecha, 10° cada vez
      const from = { x: tc.x + Math.cos(a) * R0, y: tc.y + Math.sin(a) * R0 };
      const okAt = (t: number) => {
        const p = { x: from.x + (tc.x - from.x) * t, y: from.y + (tc.y - from.y) * t };
        const ms = squadModels(g, id, p);
        return edge(ms, T) >= 0.2 && others.every((u) => edge(ms, unitModels(u)) >= 0);
      };
      let l = 0;
      let h = 1;
      if (!okAt(0)) {
        // el punto de partida está ocupado: busca dónde deja de estarlo
        let t0 = 0.05;
        while (t0 < 1 && !okAt(t0)) t0 += 0.05;
        if (t0 >= 1) continue;
        l = t0;
      }
      for (let i = 0; i < 30; i++) {
        const mid = (l + h) / 2;
        if (okAt(mid)) l = mid;
        else h = mid;
      }
      // basta con quedar trabada (a 1"): no hace falta pegarse del todo, así gasta menos movimiento
      const at = (t: number) => ({ x: from.x + (tc.x - from.x) * t, y: from.y + (tc.y - from.y) * t });
      if (edge(squadModels(g, id, at(l)), T) > ENGAGE) continue;
      let lo2 = 0;
      let hi2 = l;
      for (let i = 0; i < 30; i++) {
        const mid = (lo2 + hi2) / 2;
        if (okAt(mid) && edge(squadModels(g, id, at(mid)), T) <= ENGAGE - 0.05) hi2 = mid;
        else lo2 = mid;
      }
      const p = okAt(hi2) && edge(squadModels(g, id, at(hi2)), T) <= ENGAGE ? at(hi2) : at(l);
      const d = Math.hypot(p.x - start.x, p.y - start.y);
      if (d <= maxMove + 0.05 && d < pickD && inBoard(p) && edge(squadModels(g, id, p), T) <= ENGAGE) [pick, pickD] = [p, d];
    }
    if (pick) best = pick;
  }
  return best;
}

// ───────────── estratagemas ─────────────

export function canUse(g: Game, side: Side, key: string, cost = 1): boolean {
  return g.cp[side] >= cost && !g.used.includes(`${side}:${key}`);
}

/** ¿Está preparada (desde el menú) y se puede pagar? Si es así, la retira de las preparadas. */
export function takeArmed(g: Game, key: string, cost = 1): boolean {
  if (!g.armed?.includes(key) || !canUse(g, 'P', key, cost)) return false;
  g.armed = g.armed.filter((k) => k !== key);
  return true;
}

export function useStrat(g: Game, side: Side, key: string, cost = 1, unit?: string) {
  g.cp[side] -= cost;
  g.used.push(`${side}:${key}`);
  g.stratLog = [...(g.stratLog ?? []), { n: (g.stratLog?.length ?? 0) + 1, side, key, cp: cost, unit, round: g.round, phase: g.phase }];
  emit(g, { k: 'strat', side, key, cp: cost });
  if (side === 'P') g.stats.strats[key] = (g.stats.strats[key] ?? 0) + 1;
}

// ───────────── ataques ─────────────

export interface AttackOpts {
  pact?: 'LETHAL' | 'SUSTAINED' | null;
  bloodshed?: boolean;
  apPenalty?: boolean; // Unfailingly Obdurate / Armour of Contempt
  fleshmetal?: string;
  only?: string[]; // solo estas armas (cada tipo de arma se resuelve por separado)
  precision?: boolean; // los ataques van directos al líder
  precisionAll?: boolean; // Scour and Seize / Epic Challenge: todas las armas ganan Precision
  allWeapons?: boolean; // incluir alternativas (sobrecarga del plasma)
  commit?: boolean; // ataque de verdad: las estratagemas preparadas se pagan (en cálculos y etiquetas, no)
}

export interface AttackPlan {
  weapons: WeaponProfile[];
  mods: AttackMods;
  notes: string[];
}

function rapidFire(w: WeaponProfile, dist: number, full = false): WeaponProfile {
  const n = w.abilities.includes('RAPID_FIRE_6') ? 6 : w.abilities.includes('RAPID_FIRE_2') ? 2 : w.abilities.includes('RAPID_FIRE_1') ? 1 : 0;
  if (!n || typeof w.attacks !== 'number' || dist > (full ? w.rangeInches : w.rangeInches / 2)) return w;
  return { ...w, attacks: w.attacks + n };
}

const MELTA_UP: Partial<Record<string, DiceExpr>> = { D3: 'D6', D6: 'D6+2', 'D6+1': 'D6+3' };
function melta(w: WeaponProfile, dist: number): WeaponProfile {
  if (!w.abilities.includes('MELTA_2') || dist > w.rangeInches / 2) return w;
  const d = typeof w.damage === 'number' ? w.damage + 2 : MELTA_UP[w.damage] ?? w.damage;
  return { ...w, damage: d, name: `${w.name} (Melta +2)` };
}

/** Armas de una escuadra que llegan al objetivo. */
export function weaponsInRange(g: Game, id: string, target: string, type: 'RANGED' | 'MELEE', o: WeaponOpts = {}) {
  const dist = squadEdge(g, id, target);
  const out: WeaponProfile[] = [];
  const pointBlank = type === 'RANGED' && g.ms?.twist === 'blank' && isEngaged(g, id); // Point Blank: disparo trabado, sin [BLAST]
  for (const m of members(g, id)) {
    for (const w of weaponsOf(m, type, o)) {
      if (type === 'MELEE') {
        let mw = m.charged ? w : { ...w, abilities: w.abilities.filter((a) => a !== 'LANCE') };
        // Vanguard Assault (11ª): +1 A en el turno en que cargan
        if (m.charged && m.side === 'E' && smArmy() && m.id === 'en_sm_vanguard' && typeof mw.attacks === 'number') mw = { ...mw, attacks: mw.attacks + 1, name: `${mw.name} (+1 A Vanguard Assault)` };
        out.push(mw);
        continue;
      }
      if (dist > w.rangeInches) continue;
      if (m.advanced && !m.pivotal && !w.abilities.includes('ASSAULT') && !(m.side === 'E' && doctrineOn(g, 'devastator'))) continue;
      if (pointBlank && w.abilities.includes('BLAST')) continue;
      if (g.ms?.twist === 'night' && dist > 18) continue;
      let ww = w;
      if (battle().cfg.modelRange) {
        // cada miniatura mide su propio alcance: solo disparan tantas copias como portadores lleguen
        const tm = squadModels(g, target);
        const reach = unitModels(m).filter((a) => tm.some((b) => Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r <= w.rangeInches)).length;
        if (!reach) continue;
        if (reach < w.countInUnit) ww = withCount(w, reach);
      }
      const fullRF = m.side === 'E' && hasDet(g, 'tacticus_ff') && isTacticus(m.id, m.name); // Codex Fire-patterns
      out.push(melta(rapidFire(ww, dist, fullRF), dist));
    }
  }
  return out;
}

export function planAttack(g: Game, id: string, target: string, type: 'RANGED' | 'MELEE', o: AttackOpts = {}): AttackPlan {
  const weapons = weaponsInRange(g, id, target, type, { fleshmetal: o.fleshmetal, all: o.allWeapons }).filter((w) => !o.only || o.only.includes(w.id));
  const attacker = g.units[id];
  const mods: AttackMods = {};
  const notes: string[] = [];
  const onObj = objectiveOf(g, target);
  if (attacker.side === 'P' && onObj) {
    mods.apBonus = 1;
    notes.push('Asalto a Objetivos: +1 FP (el rival pisa un objetivo)');
    if (members(g, id).some((m) => m.id === 'legionaries') && !battle().cfg.legionHits && (!battle().cfg.rerolls || type === 'MELEE')) {
      mods.rerollWounds = true;
      notes.push('Veterans of the Long War: repites TODAS las heridas');
    }
  }
  const full = battle().cfg.rerolls; // reglas de repetir completas (partidas nuevas)
  if (full && attacker.side === 'P' && type === 'MELEE') {
    const crew = members(g, id);
    // Veterans of the Long War: en CaC repiten los 1 al herir (todas si el rival pisa objetivo, arriba)
    if (!onObj && !battle().cfg.legionHits && crew.some((m) => m.id === 'legionaries')) {
      mods.rerollWoundOnes = true;
      notes.push('Veterans of the Long War: repites los 1 al herir en combate');
    }
    // Warp-sighted Butcher (Master of Executions y su unidad): rival tocado → repite impactos; bajo la mitad → también heridas
    if (crew.some((m) => m.id === 'master_of_executions')) {
      const T = g.units[target];
      const tw = statsOf(T).woundsPerModel;
      const hurt = T.alive < T.max || T.wounds < tw || (hasLeader(T) && (T.leaderWounds ?? 0) < (statsOf(T, 'leader').woundsPerModel ?? 0));
      const half = T.max > 1 ? T.alive * 2 <= T.max : T.wounds * 2 <= tw;
      if (hurt) {
        mods.rerollHits = true;
        notes.push(`Warp-sighted Butcher: ${unitName(target)} ha perdido fuerzas, repites los impactos fallados`);
      }
      if (half) {
        mods.rerollWounds = true;
        notes.push('Warp-sighted Butcher: está por debajo de la mitad, repites también las heridas falladas');
      }
    }
  }
  // Veterans of the Long War (como en la mesa de Circe): repiten los 1 al impactar; TODOS los impactos fallados si el blanco pisa un objetivo
  if (battle().cfg.legionHits && attacker.side === 'P' && members(g, id).some((m) => m.id === 'legionaries')) {
    if (onObj) {
      mods.rerollHits = true;
      notes.push('Veterans of the Long War: el blanco pisa un objetivo, repites TODOS los impactos fallados');
    } else {
      mods.rerollHitOnes = true;
      notes.push('Veterans of the Long War: repites los 1 al impactar');
    }
  }
  if (attacker.side === 'E' && smArmy()) sm11Mods(g, id, target, type, mods, notes);
  if (attacker.side === 'P' && smArmy() && hasDet(g, 'gravis_sf') && isGravis(target, g.units[target].name) && objectiveOf(g, target)) {
    mods.woundPenaltyStrGtT = true;
    notes.push('Indomitable Defence (Gravis Siege Force): -1 al herir con F mayor que su R');
  }
  if (attacker.side === 'E' && g.oath === target && g.difficulty !== 'recluta') {
    mods.rerollHits = true;
    if (DIFFICULTY[g.difficulty].oathWounds) mods.rerollWoundOnes = true;
    notes.push(`${battle().commander.mark}: el rival repite los impactos contra esta unidad`);
  }
  if (members(g, id).some((m) => m.focus)) {
    mods.rerollHitOnes = true;
    mods.rerollWoundOnes = true;
    notes.push('Renewed Focus: repites los 1 al impactar y al herir');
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
  if (type === 'RANGED' && attacker.side === 'E' && attacker.moved && !attacker.advanced && hasDet(g, 'gravis_lb') && isGravis(id, attacker.name)) {
    mods.hitMod = 1;
    notes.push('Walking Fortress (Gravis Linebreaker): pierde Heavy y +1 al impactar tras mover');
  }
  if (type === 'RANGED' && bigGuns(g, id) && isEngaged(g, id)) {
    mods.bigGuns = true;
    notes.push(`Big Guns Never Tire: dispara trabado en combate, con −1 al impactar${weapons.some((w) => w.abilities.includes('CLOSE_QUARTERS')) ? ' (las pistolas, sin penalización)' : ''}`);
  }
  if (weapons.some((w) => w.name.includes('Melta +2'))) notes.push('Melta: +2 al daño a media distancia');
  if (o.precision) notes.push(`Precision: los ataques van directos a ${leaderName(target)}`);
  if (o.apPenalty) {
    mods.apPenalty = 1;
    notes.push(attacker.side === 'E' ? 'Unfailingly Obdurate: su FP empeora en 1' : `${battle().commander.defense}: tu FP empeora en 1`);
  }
  if (o.pact && attacker.side === 'P' && battle().cfg.rerolls && members(g, id).some((m) => m.id === 'chaos_terminators')) {
    mods.rerollHits = true;
    notes.push('Despoilers: con Pacto Oscuro los Terminators repiten los impactos fallados');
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
  return { weapons: smAttack(g, id, target, type, weapons, mods, notes, !!o.commit), mods, notes };
}

/** Habilidades de 11ª de los datasheets y destacamentos de Space Marines. */
function sm11Mods(g: Game, id: string, target: string, type: 'RANGED' | 'MELEE', mods: AttackMods, notes: string[]) {
  const u = g.units[id];
  if (id === 'en_sm_intercessors' && type === 'RANGED' && g.phase === 'DISPARO' && g.turn === 'E' && (objectiveOf(g, target) || objectiveOf(g, id))) {
    mods.hitMod = 1;
    notes.push('Bolter Discipline: +1 al impactar (ellos o su blanco están en un objetivo)');
  }
  if (id === 'en_sm_terminators' && squadEdge(g, id, target) <= 9) {
    mods.apBonus = (mods.apBonus ?? 0) + 1;
    notes.push('Fury of the First: +1 FP a 9" o menos');
  }
  if (id === 'en_sm_eradicators' && type === 'RANGED' && isVehicle(target)) {
    mods.rerollHits = true;
    mods.rerollWounds = true;
    notes.push('Total Obliteration: repiten impactos y heridas contra vehículos y monstruos');
  }
  if (type === 'RANGED' && hasDet(g, 'ironstorm') && keywordsOf(id).includes('VEHICLE') && !/dreadnought/i.test(u.name)) {
    mods.rerollOneHit = true;
    mods.rerollOneWound = true;
    notes.push('Ironstorm Auto-targeters: repite un impacto y una herida fallados');
  }
}

export function attack(g: Game, id: string, target: string, type: 'RANGED' | 'MELEE', o: AttackOpts = {}) {
  const plan = planAttack(g, id, target, type, { ...o, commit: true });
  const toLeader = !!o.precision && hasLeader(g.units[target]);
  const tp = targetOf(g, target, toLeader);
  const t = g.units[target];
  const before = { alive: t.alive, max: t.max };
  // Command Re-roll preparado: un dado fallido de tu ataque, o una salvación tuya contra el rival
  if (g.cmdArmed && canUse(g, 'P', 'reroll')) plan.mods.cmdReroll = g.units[id].side === 'P' ? 'attack' : t.side === 'P' ? 'save' : undefined;
  const result = resolveRoll({ kind: 'attack', weapons: plan.weapons, target: tp, mods: plan.mods });
  if (result.cmdRerollUsed) {
    useStrat(g, 'P', 'reroll');
    g.cmdArmed = false;
    plan.notes.push(g.units[id].side === 'P' ? 'Command Re-roll (1 PM): repites un dado fallido' : 'Command Re-roll (1 PM): repites una salvación fallada');
  }
  // quién empuña cada arma (para la Sala de Resolución); no toca los dados
  const crew = members(g, id);
  const owners = plan.weapons.map((w) => (crew.find((m) => weaponsOf(m, type, { all: true }).some((x) => x.id === w.id)) ?? crew[0])?.id ?? id);
  result.ctx = { kind: 'attack', attacker: id, defender: target, type, weapons: plan.weapons, owners, target: tp, mods: plan.mods, notes: plan.notes, precision: toLeader, before };
  const outcome = applyResult(g, target, result, id, toLeader);
  emit(g, { k: type === 'RANGED' ? 'shoot' : 'melee', side: g.units[id].side, unit: squadOf(g, id), target, dmg: result.damage, kills: before.alive - t.alive, ok: outcome.destroyed });
  return { plan, result, outcome };
}

export interface Outcome {
  destroyed: boolean;
  leaderKilled: boolean;
  warlordKilled: boolean;
  freedLeaders: string[];
}

function credit(g: Game, attackerId: string | undefined, target: string, damage: number, killed: number, vehicle: boolean) {
  const t = g.units[target];
  g.stats.taken[target] = (g.stats.taken[target] ?? 0) + damage;
  if (killed > 0 && !g.stats.firstBlood) g.stats.firstBlood = t.side === 'E' ? 'P' : 'E';
  if (!attackerId) return;
  const a = g.units[squadOf(g, attackerId)] ?? g.units[attackerId];
  g.stats.dealt[a.id] = (g.stats.dealt[a.id] ?? 0) + damage;
  a.kills += killed;
  if (vehicle) a.vehicles += 1;
}

export function applyResult(g: Game, id: string, res: RollResult, attackerId?: string, toLeader = false): Outcome {
  const u = g.units[id];
  const before = u.alive;
  const leaderBefore = !!u.leaderAlive;
  const hitLeader = hasLeader(u) && (toLeader || bodyguards(u) <= 0);
  if (hitLeader) {
    if (res.modelsKilled > 0) {
      u.leaderAlive = false;
      u.leaderWounds = 0;
      u.alive -= 1;
    } else if (res.woundsLeftOnModel !== undefined) u.leaderWounds = res.woundsLeftOnModel;
  } else {
    u.alive = Math.max(hasLeader(u) ? 1 : 0, u.alive - res.modelsKilled);
    if (res.woundsLeftOnModel !== undefined) u.wounds = res.woundsLeftOnModel;
  }
  if (attackerId && res.damage > 0) recordHit(g, attackerId, id);
  return finishDamage(g, id, before, leaderBefore, res.damage, attackerId);
}

export function applyMortals(g: Game, id: string, n: number, attackerId?: string): Outcome {
  const u = g.units[id];
  const before = u.alive;
  const leaderBefore = !!u.leaderAlive;
  let dealt = 0;
  for (let i = 0; i < n && u.alive > 0; i++) {
    dealt++;
    if (hasLeader(u) && bodyguards(u) <= 0) {
      u.leaderWounds = (u.leaderWounds ?? 1) - 1;
      if (u.leaderWounds <= 0) {
        u.leaderAlive = false;
        u.alive -= 1;
      }
      continue;
    }
    u.wounds -= 1;
    if (u.wounds <= 0) {
      u.alive -= 1;
      u.wounds = enemyOrFriendStats(u).woundsPerModel;
    }
  }
  return finishDamage(g, id, before, leaderBefore, dealt, attackerId);
}

/** Hazardous: cada 1 mata una miniatura (o 3 mortales si es un personaje solo). */
export function hazard(g: Game, id: string, failures: number): Outcome {
  const u = g.units[id];
  if (u.max === 1) return applyMortals(g, id, 3 * failures);
  const before = u.alive;
  u.alive = Math.max(0, u.alive - failures);
  return finishDamage(g, id, before, !!u.leaderAlive, 0);
}

function finishDamage(g: Game, id: string, before: number, leaderBefore: boolean, damage: number, attackerId?: string): Outcome {
  const u = g.units[id];
  const killed = before - u.alive;
  const destroyed = u.alive === 0 && before > 0;
  credit(g, attackerId, id, damage, killed, destroyed && isVehicle(id));
  const leaderKilled = leaderBefore && !u.leaderAlive;
  const warlordKilled = leaderKilled && battle().warlord === id;
  if (leaderKilled && u.side === 'E') g.stats.leaders.push(leaderName(id));
  if (destroyed || leaderKilled) recordDestroyed(g, id, destroyed, leaderKilled, attackerId ? g.units[attackerId]?.side : undefined);
  if (destroyed) emit(g, { k: 'lost', side: u.side, unit: id, char: leaderBefore || u.max === 1 });
  if (warlordKilled) g.warlordDead = true;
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
  return { destroyed, leaderKilled, warlordKilled, freedLeaders };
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
  const t = targetOf(g, target, !!o.precision && hasLeader(g.units[target]));
  let dmg = 0;
  let kills = 0;
  let wipe = 0;
  const total = o.precision ? t.currentWounds ?? t.woundsPerModel : woundsLeft(g, target);
  for (let i = 0; i < n; i++) {
    const r = resolveRoll({ kind: 'attack', weapons: plan.weapons, target: t, mods: plan.mods });
    dmg += r.damage;
    kills += r.modelsKilled;
    if (r.damage >= total || (!hasLeader(g.units[target]) && r.modelsKilled >= t.models)) wipe++;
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
  if (g.units[id].side === 'P' && g.cfg.vets) {
    const fx = Math.max(...members(g, id).map((m) => chargeFx(g.cfg.vets?.[m.id])), 0);
    if (fx) {
      bonus += fx;
      why.push(`+${fx} veteranía de la legión`);
    }
  }
  if (g.units[id].side === 'P' && boon('k+')) {
    bonus++;
    why.push('+1 bendición de Khorne');
  }
  if (g.units[id].side === 'P' && boon('k-')) {
    bonus--;
    why.push('−1 maldición de Khorne');
  }
  if (g.units[id].side === 'E' && hasDet(g, 'terminator_sf') && keywordsOf(id).includes('TERMINATOR')) {
    bonus++;
    why.push('+1 Death Blow (Terminator Storm Force)');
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
    u.pivotal = u.focus = false;
    u.harbored = undefined;
  }
  g.usedTurn = [];
}

const FRIENDLY_VALUE: Record<string, number> = {
  lord_discordant: 3,
  possessed: 2.5,
  chaos_terminators: 2.2,
  obliterators: 2.2,
  legionaries: 1.6,
  havocs: 1.8,
  master_of_executions: 1.5,
  master_of_possession: 1.5,
};

/** Lo valiosa que es una unidad (para la IA y el consejero). */
export function unitValue(id: string): number {
  if (FRIENDLY_VALUE[id]) return FRIENDLY_VALUE[id];
  const e = enemyOf(id);
  return e ? Math.max(1, (e.points + (e.leaderProfile?.points ?? 0)) / 100) : 1;
}
