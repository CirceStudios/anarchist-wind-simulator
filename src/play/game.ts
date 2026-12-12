// Partida libre: reglas simplificadas (10ª/11ª) para jugar de verdad contra la IA.
// Todo es geometría sobre un mapa oficial: distancias borde a borde, línea de visión
// a través de ruinas, cobertura, objetivos y zona de amenaza (alcance de trabado).
import { fotoFicha } from './fotoAlias';
import { generateCoherentClusterOffsets, resolveDiceExpr } from '../engine/combatEngine';
import { getEnemyUnitWeapons, isPositionInDeploymentZone } from '../engine/opponentAi';
import { DiceExpr, ObjectiveMarker, TerrainZone, UnitKeyword, UnitStats, WeaponProfile } from '../types/warhammer';
import { AttackMods, RollResult, TargetProfile, resolveRoll } from '../tutorial/dice';
import { attackOdds } from '../tutorial/odds';
import { Pos, initialPlacements } from '../tutorial/scenes';
import { applyStats, applyWeapon, chargeFx } from './vetFx';
import { Battle, BattleConfig, battle, boon, FRIENDLY_TEMPLATES as FRIENDLY, MESA_W, setBattle } from './battle';
import { DEFAULT_MISSION, MissionState, recordDestroyed, recordHit, setupMissions } from './missions';
import { emit } from './tap';
import { ocBonus, smAttack } from './smStrats';
import { CSM11_STATS, CSM11_WEAPONS, Doctrine, FLESHMETAL_11, SM11_LEADER, SM11_STATS, isGravis, isTacticus, sm11Weapons } from '../data/codex11';
import { L } from '../i18n';

export type Side = 'P' | 'E';
export type Phase = 'DESTACAMENTO' | 'DESPLIEGUE' | 'MANDO' | 'MOVIMIENTO' | 'DISPARO' | 'CARGA' | 'COMBATE';
export type MoveMode = 'move' | 'advance' | 'fallback' | 'deep' | 'raid' | 'deploy' | 'edge' | 'scout';
export const PHASE_NAME: Record<Phase, string> = {
  get DESTACAMENTO() { return L('Elección de destacamento', 'Detachment Selection'); },
  get DESPLIEGUE() { return L('Despliegue', 'Deployment'); },
  get MANDO() { return L('Mando', 'Command'); },
  get MOVIMIENTO() { return L('Movimiento', 'Movement'); },
  get DISPARO() { return L('Disparo', 'Shooting'); },
  get CARGA() { return L('Carga', 'Charge'); },
  get COMBATE() { return L('Combate', 'Fight'); },
};
export const ROUNDS = 5;
/** Ancho de la mesa: 60", o 90" en Onslaught (vivo, lo fija setBattle). */
export { MESA_W as W };
const W_ = () => MESA_W;
export const H = 44;
/** Alcance de trabado (pulgadas): 2" en 11ª; las partidas antiguas siguen con 1". */
export function engageRange(): number {
  return battle().cfg.engage2 ? 2 : 1;
}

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
  oneShot?: string[]; // armas [ONE SHOT] ya gastadas en esta batalla
  form?: Pos[]; // colocación libre: posición de cada miniatura respecto a (x, y); sin ella, la rejilla de siempre
  formAlive?: number; // miniaturas vivas cuando se ordenó la forma (las vivas van delante)
  style?: FormStyle; // forma al mover, la decide DeepSeek: abierta, compacta o a cubierto
}

/** Forma de la unidad al mover (colocación libre). */
export type FormStyle = 'abierta' | 'compacta' | 'cubierto';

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
  recluta: {
    get label() { return L('Recluta', 'Recruit'); },
    get hint() { return L('el rival no usa su regla de ejército (Oath of Moment y similares)', 'the enemy does not use its army rule (Oath of Moment, etc.)'); },
    startCp: 0,
    oathWounds: false,
  },
  veterano: {
    get label() { return L('Veterano', 'Veteran'); },
    get hint() { return L('reglas completas del rival', 'full enemy rules'); },
    startCp: 0,
    oathWounds: false,
  },
  senor: {
    get label() { return L('Señor de la Guerra', 'Warlord'); },
    get hint() { return L('rival con +2 PM; su regla de ejército también repite los 1 al herir', 'enemy starts with +2 CP; their army rule also re-rolls Wound rolls of 1'); },
    startCp: 2,
    oathWounds: true,
  },
};

// ───────────── perfiles ─────────────

const enemyOf = (id: string) => battle().enemies[id];
/** 📷 La clave de la foto de una unidad: la de su ficha del creador de ejércitos o, si no, su propio id. */
export const fotoDe = (id: string): string => fotoFicha(FRIENDLY[id]?.ficha ?? enemyOf(id)?.ficha ?? id);

export function hasLeader(u: Unit): boolean {
  return u.side === 'E' && !!enemyOf(u.id)?.leaderProfile && !!u.leaderAlive;
}

/** Guardaespaldas vivos (sin contar al líder). */
export function bodyguards(u: Unit): number {
  return u.alive - (hasLeader(u) ? 1 : 0);
}

export function leaderName(id: string): string {
  return enemyOf(id)?.leaderProfile?.name ?? L('el líder', 'the leader');
}

export function statsOf(u: Unit, part: 'auto' | 'leader' = 'auto'): UnitStats {
  if (u.side === 'P') return friendStats(u.id);
  const e = enemyOf(u.id);
  if (e.leaderProfile && u.leaderAlive && (part === 'leader' || bodyguards(u) <= 0)) return (smArmy() && !e.fromList && SM11_LEADER[u.id]) || e.leaderProfile.stats;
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
  const e = enemyOf(id);
  return (smArmy() && !e.fromList && SM11_STATS[id]) || e.stats;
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
  { id: 'oblit_focused', label: 'Focused Warp Fire', get hint() { return L('antitanque: F12 FP-3 D6+1, Melta 2', 'anti-tank: S12 AP-3 D6+1, Melta 2'); } },
  { id: 'oblit_hail', label: 'Warp Hail', get hint() { return L('contra élite: D6+3 disparos F8 FP-2 D2', 'anti-elite: D6+3 shots S8 AP-2 D2'); } },
  { id: 'oblit_rupture', label: 'Warp Rupture', get hint() { return L('lanzallamas: impacta solo, ignora cobertura', 'flamer: auto-hits, Ignores Cover'); } },
];

/** Armas de carne de los Obliterators (perfiles de 11ª en las partidas nuevas). */
export const fleshmetalChoices = () => (codex11() ? FLESHMETAL_11 : FLESHMETAL);

export interface WeaponOpts {
  fleshmetal?: string;
  all?: boolean; // incluye las alternativas (plasma estándar / sobrecarga, ritos)
  vs?: TargetProfile; // el blanco: entre los perfiles de un arma del creador se usa el que más daño espera
  vsMV?: boolean; // el blanco es MONSTER o VEHICLE: las armas del creador usan su perfil [HUNTER] si lo tienen
}

/** Terminators de Circe tal como son en su mesa: 4 combi-bolters (A2, Rapid Fire 2) y el Reaper autocannon,
 *  en lugar de las 4 Combi-weapons. El Reaper y las armas de combate no cambian. */
function termBolterKit(ws: WeaponProfile[]): WeaponProfile[] {
  const bolter: WeaponProfile = { id: 'term_combi_bolter', name: 'Combi-bolter (×4)', type: 'RANGED', rangeInches: 24, attacks: 2, skill: 3, strength: 5, ap: -1, damage: 1, countInUnit: 4, abilities: ['RAPID_FIRE_2', 'ASSAULT'] };
  return ws.map((w) => (w.id === 'term_combi' ? bolter : w));
}

/** Cambia cuántas copias del arma disparan y, si el nombre lleva «(×4)», lo pone al día («(×3)»). */
/** Armas con varios perfiles (frag/krak, normal/supercargado) del creador de ejércitos: el principal es el que da nombre al grupo. */
const mainProfile = (w: WeaponProfile) => !w.optionGroup || w.id.endsWith(w.optionGroup);
/** Perfil de un arma del creador: el principal, o el [HUNTER] contra MONSTER/VEHICLE si el arma lo tiene. */
const listProfile = (list: WeaponProfile[], vsMV?: boolean, vs?: TargetProfile) => (w: WeaponProfile) => {
  if (!w.optionGroup) return true;
  const hunter = vsMV && list.find((x) => x.optionGroup === w.optionGroup && x.abilities.includes('HUNTER_MV'));
  if (hunter) return w === hunter;
  if (w.abilities.includes('HUNTER_MV')) return false;
  const group = list.filter((x) => x.optionGroup === w.optionGroup && !x.abilities.includes('HUNTER_MV'));
  if (!vs || group.length < 2) return mainProfile(w);
  // varios perfiles (frag/krak, normal/supercargado): dispara el que más daño espera contra este blanco; empata el principal.
  // [HAZARDOUS] descuenta su riesgo: 1 de cada 6 armas revienta (una miniatura, o 3 mortales a un personaje)
  const score = (x: WeaponProfile) => attackOdds([x], vs).damage - (x.abilities.includes('HAZARDOUS') ? x.countInUnit * 0.5 : 0);
  const best = group.reduce((a, b) => (score(b) > score(a) + 1e-9 ? b : a), group.find(mainProfile) ?? group[0]);
  return w === best;
};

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
    const fromList = !!FRIENDLY[u.id].fromList;
    const all0 = base.map((w) => applyWeapon(c11 && CSM11_WEAPONS[w.id] ? { ...w, ...CSM11_WEAPONS[w.id] } : w, vk));
    const pick0 = listProfile(all0, o.vsMV, o.vs);
    list = all0.filter((w) => {
      const grp = w.optionGroup;
      if (!grp) return true;
      // unidad del creador de ejércitos: en el menú de disparo (all) se elige el perfil como en el ejército de siempre;
      // si no, el que más daño espera (o el [HUNTER] contra monstruos y vehículos)
      if (fromList) return o.all ? !w.abilities.includes('HUNTER_MV') || !!o.vsMV : pick0(w);
      if (o.all && SHOT_CHOICE.has(grp)) return true;
      const pick = grp === 'fleshmetal' && o.fleshmetal ? o.fleshmetal : loadout[grp] ?? SHOT_DEFAULT[grp];
      return w.id === pick;
    });
  } else {
    const e = enemyOf(u.id);
    const ws = (smArmy() && !e.fromList && sm11Weapons(e.id, e.modelsCount, !!battle().cfg.smKit)) || getEnemyUnitWeapons(e);
    list = [...ws.ranged, ...ws.melee].filter((w) => !w.id.includes('leader') || u.leaderAlive);
    if (e.fromList) list = list.filter(listProfile(list, o.vsMV, o.vs)); // armas con varios perfiles: el principal (o el [HUNTER] contra monstruos y vehículos)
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
export function withGameContext<T>(run: () => T): T {
  const previous = lordsActive;
  const layouts = new Map(LAYOUT_CACHE);
  LAYOUT_CACHE.clear();
  try { return run(); }
  finally {
    lordsActive = previous;
    LAYOUT_CACHE.clear();
    for (const [key, layout] of layouts) LAYOUT_CACHE.set(key, layout);
  }
}
/** Lords of War: +3 ataques a las armas del señor de la guerra (no vehículos). */
export function setLordsOfWar(on: boolean) {
  lordsActive = on;
}
function lordsOfWar(u: Unit): boolean {
  if (!lordsActive || isVehicle(u.id)) return false;
  return u.id === battle().warlordP || (u.side === 'E' && battle().warlord === u.id && !!u.leaderAlive);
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
    fnp: s.fnp,
    woundsPerModel: s.woundsPerModel,
    models: toLeader ? 1 : hasLeader(u) ? bodyguards(u) : u.alive,
    currentWounds: toLeader ? u.leaderWounds : u.wounds,
    isVehicle: kw.includes('VEHICLE'),
    isInfantry: kw.includes('INFANTRY'),
    isMonster: kw.includes('MONSTER'),
    isFly: kw.includes('FLY'),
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
  if (head.form && head.formAlive !== undefined && head.formAlive !== head.alive && battle().cfg.freeForm) tidyForm(head, out.slice(1));
  return out;
}

/** Bajas con colocación libre: se retiran las miniaturas que no rompen la unidad (como haría el jugador),
 *  empezando a conservar por la que está junto al personaje unido. */
function tidyForm(u: Unit, leaders: Unit[]) {
  const form = u.form!;
  const prev = Math.min(form.length, Math.max(u.formAlive ?? form.length, u.alive));
  const keep = Math.max(0, Math.min(u.alive, prev));
  u.formAlive = u.alive;
  if (keep <= 1 && !leaders.length) return;
  const pts = form.slice(0, prev).map((f) => ({ x: u.x + f.x, y: u.y + f.y }));
  const r = battle().infos[u.id].baseMm / 50.8;
  const lead = leaders.flatMap((l) => unitModels(l));
  // la primera que se queda: la más cercana al personaje (o la primera)
  const start = lead.length ? pts.map((p, i) => ({ i, d: Math.min(...lead.map((q) => Math.hypot(p.x - q.x, p.y - q.y))) })).sort((a, b) => a.d - b.d)[0].i : 0;
  const chosen = [start];
  const left = new Set(pts.map((_, i) => i).filter((i) => i !== start));
  while (chosen.length < keep && left.size) {
    // la siguiente: la más pegada al grupo que ya se queda
    let best = -1;
    let bd = Infinity;
    for (const i of left) {
      const d = Math.min(...chosen.map((j) => Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) - 2 * r));
      if (d < bd) [best, bd] = [i, d];
    }
    chosen.push(best);
    left.delete(best);
  }
  const nf = [...chosen, ...left].map((i) => form[i]).concat(form.slice(prev));
  // el centro de la unidad pasa a la primera viva
  const at = { x: u.x + nf[0].x, y: u.y + nf[0].y };
  u.form = nf.map((f) => ({ x: u.x + f.x - at.x, y: u.y + f.y - at.y }));
  u.x = at.x;
  u.y = at.y;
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
  return (u.form && battle().cfg.freeForm ? u.form : offsetsOf(u.id))
    .slice(0, Math.max(1, u.alive))
    .map((o) => ({ x: p.x + o.x, y: p.y + o.y, r }));
}

/** Posición de cada miniatura respecto al centro de la unidad (la forma libre o la rejilla de siempre). */
export function formOf(u: Unit): Pos[] {
  if (battle().infos[u.id]?.ovalMm) return [{ x: 0, y: 0 }];
  return u.form && battle().cfg.freeForm ? u.form : offsetsOf(u.id);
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

/** Peana «en» la cobertura: encima o tocándola (a medio pulgado como mucho de su borde). */
export const COVER_TOUCH = 0.5;
const onCover = (c: Circle, P: Pos[]) => inside(P, c) || P.some((a, i) => segDist(c, a, P[(i + 1) % P.length]) - c.r <= COVER_TOUCH);

/**
 * Qué terreno tapa la visión. Con cfg.coverLOS, TODA cobertura (ruinas, muros, barricadas, contenedores): lo que hay
 * detrás no se ve ni se puede disparar, salvo que el que mira o el que es mirado tenga la peana en esa pieza (encima o
 * tocándola: se asoma por encima). Partidas antiguas: solo las ruinas opacas, y se ve desde dentro de ellas.
 */
const blockers = () => (battle().cfg.coverLOS ? terrain() : terrain().filter((x) => x.t.losBlocked));
const lineClear = (m: Circle, n: Circle, P: Pos[]) => (battle().cfg.coverLOS ? onCover(m, P) || onCover(n, P) : inside(P, m) || inside(P, n)) || !segHitsPoly(m, n, P);

/** 👁 Piezas de terreno en las que la unidad tiene alguna peana (encima o tocándola): desde ellas se asoma y la pieza
 *  no le tapa la visión, ni a ella ni a quien la mire (capa «Visión» del tablero). */
export function piezasDeAsomo(g: Game, id: string): TerrainPoly[] {
  const ms = squadModels(g, id);
  const on = battle().cfg.coverLOS ? onCover : (c: Circle, P: Pos[]) => inside(P, c);
  return blockers().filter(({ P }) => ms.some((m) => on(m, P)));
}

/** Línea de visión de un punto a otro (para las capas didácticas del tablero y la IA). */
export function pointSees(a: Pos, b: Pos): boolean {
  const m = { ...a, r: 0 };
  const n = { ...b, r: 0 };
  return blockers().every(({ P }) => lineClear(m, n, P));
}

/** Línea de visión: basta con que una miniatura vea a otra sin una cobertura en medio. */
export function canSee(g: Game, from: string, to: string): boolean {
  const A = squadModels(g, from);
  const B = squadModels(g, to);
  const bl = blockers();
  return A.some((m) => B.some((n) => bl.every(({ P }) => lineClear(m, n, P))));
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
/**
 * Tipo de unidad para sus reglas especiales: el id del simulador, o el de la ficha si la unidad viene de una lista
 * (una segunda copia de Legionaries, o una de otro tamaño, tiene otro id pero las mismas reglas). cfg.splitLeader.
 */
export const kindOf = (id: string): string => (battle().cfg.splitLeader ? (FRIENDLY[id]?.kind ?? id) : id);
const isKind = (u: { id: string }, k: string) => kindOf(u.id) === k;

export const isStickyUnit = (u: Unit) => u.side === 'P' && isKind(u, 'cultists');

export function updateControl(g: Game) {
  for (const o of g.objs) {
    const oc: Record<Side, number> = { P: 0, E: 0 };
    for (const u of Object.values(g.units)) {
      if (!onTable(u)) continue;
      const touching = unitModels(u).filter((m) => Math.hypot(m.x - o.x, m.y - o.y) - m.r <= o.radiusInches).length;
      // una peana oval se dibuja con varios círculos pero es una sola miniatura: cuenta una vez
      const n = battle().infos[u.id]?.ovalMm ? Math.min(1, touching) : touching;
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
  return squads(g, other(side)).filter((e) => edge(A, squadModels(g, e)) <= engageRange() + 0.05);
}

export const isEngaged = (g: Game, id: string) => engagedWith(g, id).length > 0;
/** Big Guns Never Tire: vehículos y monstruos disparan aunque estén trabados (con −1 al impactar). */
export const bigGuns = (g: Game, id: string) => !!battle().cfg.bigGuns && isVehicle(id);

export function inZone(p: Pos, side: Side): boolean {
  // en la mesa de 90" de Onslaught las zonas se estiran a lo largo: se comprueba en la mesa de 60" equivalente
  return isPositionInDeploymentZone(W_() === 60 ? p : { x: (p.x * 60) / W_(), y: p.y }, side === 'P' ? 'FRIENDLY' : 'ENEMY', battle().cfg.map);
}

/** Comprueba si una escuadra puede acabar en `dest`. Devuelve el motivo si no puede. */
export function checkDestination(g: Game, id: string, dest: Pos, max: number, mode: MoveMode): string | null {
  const head = g.units[squadOf(g, id)];
  if (mode !== 'deep' && mode !== 'deploy' && mode !== 'edge' && Math.hypot(dest.x - head.x, dest.y - head.y) > max + 0.05) {
    return L(
      `Demasiado lejos: ahí hay ${Math.hypot(dest.x - head.x, dest.y - head.y).toFixed(1)}" y solo puedes mover ${max}".`,
      `Too far: that is ${Math.hypot(dest.x - head.x, dest.y - head.y).toFixed(1)}" away and you can only move ${max}".`,
    );
  }
  const lay = battle().cfg.freeForm ? layoutFor(g, id, dest, layoutOptsFor(head, mode)) : null;
  const ms = lay ? layoutCircles(lay) : squadModels(g, id, dest);
  if (ms.some((m) => m.x - m.r < 0 || m.y - m.r < 0 || m.x + m.r > MESA_W || m.y + m.r > H)) return L('Te sales de la mesa.', 'Off the battlefield edge.');
  if (battle().cfg.freeForm && ms.some(hitsWall)) return L('Ninguna miniatura puede quedarse encima de un muro (las líneas amarillas de cobertura alta).', 'No model can end on top of a wall (the yellow tall-cover lines).');
  if (mode === 'deploy') {
    const pts = ms.flatMap((m) => [m, { x: m.x - m.r, y: m.y }, { x: m.x + m.r, y: m.y }, { x: m.x, y: m.y - m.r }, { x: m.x, y: m.y + m.r }]);
    if (!pts.every((p) => inZone(p, head.side))) return L('Tiene que quedar ENTERA dentro de tu zona de despliegue (la franja roja).', 'Must fit WHOLLY within your deployment zone (the red strip).');
  }
  if (mode === 'edge') {
    const pts = ms.flatMap((m) => [m, { x: m.x - m.r, y: m.y }, { x: m.x + m.r, y: m.y }, { x: m.x, y: m.y - m.r }, { x: m.x, y: m.y + m.r }]);
    if (!pts.every((p) => Math.min(p.x, p.y, MESA_W - p.x, H - p.y) <= 6)) return L('Desde la Reserva Estratégica se entra ENTERA a 6" o menos de un borde de la mesa.', 'From Strategic Reserves you must set up WHOLLY within 6" of a battlefield edge.');
    if (pts.some((p) => inZone(p, other(head.side)))) return L('No puedes entrar dentro de la zona de despliegue rival.', 'Cannot set up inside the enemy deployment zone.');
  }
  const mine = new Set(members(g, id).map((m) => m.id));
  for (const u of Object.values(g.units)) {
    if (!onTable(u) || mine.has(u.id)) continue;
    const d = edge(ms, unitModels(u));
    if (d < 0) return L(`Ahí ya está ${u.name}: las peanas no se pueden pisar.`, `${u.name} is already there: bases cannot overlap.`);
    if (mode === 'deploy' && g.cfg.deployGap && u.side === head.side && d < DEPLOY_GAP - 0.01)
      return L(
        `Demasiado pegada a ${u.name}: al desplegar deja al menos 1" entre tus unidades (ninguna se cuela entre las miniaturas de otra).`,
        `Too close to ${u.name}: leave at least 1" between friendly units during deployment.`,
      );
    if (u.side !== head.side && d < engageRange()) {
      return L(
        'No puedes acabar a menos de 1" de un enemigo moviendo: eso solo se hace CARGANDO.',
        `Cannot end within ${engageRange()}" of an enemy during a Normal move: only CHARGES can enter Engagement Range.`,
      );
    }
    // 9": contra cualquier miniatura enemiga (también los personajes unidos; las partidas antiguas medían solo a la cabeza)
    if ((mode === 'deep' || mode === 'edge') && u.side !== head.side && (g.cfg.altDeploy || squadOf(g, u.id) === u.id) && d <= 9) {
      return L(
        `Los refuerzos tienen que caer a MÁS de 9" de cualquier enemigo (${u.name} está a ${d.toFixed(1)}").`,
        `Reinforcements must land MORE than 9" from all enemies (${u.name} is ${d.toFixed(1)}" away).`,
      );
    }
    if (mode === 'scout' && u.side !== head.side && d <= 9) {
      return L(
        `El movimiento Scouts tiene que acabar a MÁS de 9" de cualquier enemigo (${u.name} está a ${d.toFixed(1)}").`,
        `Scouts move must end MORE than 9" from all enemies (${u.name} is ${d.toFixed(1)}" away).`,
      );
    }
  }
  const bulky = tooBigForRuins(head.id);
  for (const { t, P, hard } of terrain()) {
    if (hard && ms.some((m) => circleHitsPoly(m, P))) return L(`No puedes acabar encima de ${t.name.toLowerCase()}.`, `Cannot end on top of ${t.name.toLowerCase()}.`);
    if (!hard && bulky && ms.some((m) => circleHitsPoly(m, P))) {
      return L(`${head.name} es demasiado grande para meterse en una ruina (solo entra la INFANTERÍA).`, `${head.name} is too large to enter ruins (INFANTRY only).`);
    }
  }
  return null;
}

/** Opciones de colocación según el tipo de movimiento: las mismas al comprobar el destino y al mover. */
function layoutOptsFor(head: Unit, mode: MoveMode): LayoutOpts {
  return { minEnemy: mode === 'deep' || mode === 'edge' || mode === 'scout' ? 9.05 : engageRange(), zone: mode === 'deploy' ? head.side : undefined, style: head.style };
}

/** Mueve la escuadra. Con `mode` (y cfg.deployGap) coloca las miniaturas igual que las comprobó checkDestination. */
export function moveSquad(g: Game, id: string, dest: Pos, mode?: MoveMode) {
  const head = g.units[squadOf(g, id)];
  const dx = dest.x - head.x;
  const dy = dest.y - head.y;
  if (battle().cfg.freeForm) {
    const lay = layoutFor(g, id, dest, mode && g.cfg.deployGap ? layoutOptsFor(head, mode) : { minEnemy: head.reserve ? 9.05 : engageRange(), style: head.style });
    LAYOUT_CACHE.clear();
    if (lay) {
      if (g.phase !== 'DESPLIEGUE' && !head.reserve && Math.hypot(dx, dy) <= 30) emit(g, { k: 'move', side: head.side, unit: head.id, d: Math.hypot(dx, dy), adv: head.advanced, fb: head.fellBack });
      applyLayout(lay);
      updateControl(g);
      return;
    }
  }
  if (g.phase !== 'DESPLIEGUE' && !head.reserve && Math.hypot(dx, dy) <= 30 /* más es colocar o caer de la Reserva */) emit(g, { k: 'move', side: head.side, unit: head.id, d: Math.hypot(dx, dy), adv: head.advanced, fb: head.fellBack });
  for (const m of members(g, id)) {
    m.x += dx;
    m.y += dy;
  }
  updateControl(g);
}

// ───────────── colocación libre de las miniaturas (coherencia de 11ª) ─────────────
// Coherencia (11ª): cada miniatura a 2" o menos de otra de su unidad y a 9" o menos de todas; un solo grupo.
// Ninguna peana puede acabar encima de un muro (cobertura alta: las líneas amarillas del tablero).

const WALL_CACHE = new WeakMap<Battle, [Pos, Pos][]>();
/** Muros de cobertura alta (las líneas amarillas): los lados de las ruinas, los muros y el borde dibujado de las ruinas oficiales. */
export function wallSegments(): [Pos, Pos][] {
  const b = battle();
  let out = WALL_CACHE.get(b);
  if (out) return out;
  out = [];
  for (const t of b.terrain) {
    if (t.outline) {
      out.push([t.outline[0], t.outline[1]]);
      continue;
    }
    const { x, y, width: w, height: h } = t;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const a = ((t.angleDeg || 0) * Math.PI) / 180;
    const rot = (px: number, py: number): Pos => ({ x: cx + (px - cx) * Math.cos(a) - (py - cy) * Math.sin(a), y: cy + (px - cx) * Math.sin(a) + (py - cy) * Math.cos(a) });
    const L = 0.75;
    const segs: [number, number, number, number][] = [];
    if (t.wallStyle === 'L_TOP_LEFT') segs.push([x, y, x + w * L, y], [x, y, x, y + h * L]);
    if (t.wallStyle === 'L_TOP_RIGHT') segs.push([x + w * (1 - L), y, x + w, y], [x + w, y, x + w, y + h * L]);
    if (t.wallStyle === 'L_BOTTOM_LEFT') segs.push([x, y + h * (1 - L), x, y + h], [x, y + h, x + w * L, y + h]);
    if (t.wallStyle === 'L_BOTTOM_RIGHT') segs.push([x + w, y + h * (1 - L), x + w, y + h], [x + w * (1 - L), y + h, x + w, y + h]);
    if (t.wallStyle === 'U_SHAPE') segs.push([x, y, x + w, y], [x, y, x, y + h], [x + w, y, x + w, y + h]);
    if (t.wallStyle === 'BAR_H') segs.push([x + 0.3, cy, x + w - 0.3, cy]);
    if (t.wallStyle === 'BAR_V') segs.push([cx, y + 0.3, cx, y + h - 0.3]);
    for (const [x1, y1, x2, y2] of segs) out.push([rot(x1, y1), rot(x2, y2)]);
  }
  WALL_CACHE.set(b, out);
  return out;
}

/** ¿La peana pisa un muro de cobertura alta? */
export const hitsWall = (c: Circle) => wallSegments().some(([a, b]) => segDist(c, a, b) < c.r - 0.02);

/** Separación mínima entre unidades amigas al desplegar (cfg.deployGap). */
export const DEPLOY_GAP = 1;

export interface LayoutPart {
  u: Unit;
  at: Pos;
  form: Pos[];
  circles: Circle[];
}
interface LayoutOpts {
  minEnemy?: number; // distancia mínima a cualquier enemigo (1" moviendo, 9" llegando de la Reserva)
  zone?: Side; // tiene que quedar entera en la zona de despliegue de este bando
  target?: string; // carga: se pega a esta unidad (la única enemiga a la que se puede acercar)
  maxMove?: number; // carga: ninguna miniatura acaba más lejos que esto de donde estaba alguna de la unidad
  fresh?: boolean; // recolocar aunque la forma actual quepa
  style?: FormStyle; // abierta (línea de cara al enemigo), compacta (piña) o a cubierto (donde no la vean)
}
const LAYOUT_CACHE = new Map<string, LayoutPart[] | null>();
export const layoutCircles = (l: LayoutPart[]) => l.flatMap((p) => p.circles);
function applyLayout(l: LayoutPart[]) {
  for (const p of l) {
    p.u.x = p.at.x;
    p.u.y = p.at.y;
    if (!battle().infos[p.u.id]?.ovalMm) {
      p.u.form = p.form;
      p.u.formAlive = p.u.alive;
    }
  }
}
/** Hash determinista (no toca la semilla de los dados): da irregularidad natural a la colocación. */
function jitter(s: string, k: number): number {
  let h = 2166136261 ^ k;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

/** Dónde quedan las miniaturas de la escuadra si su centro va a `dest`: con su forma actual si cabe; si no, colocadas una a una. */
export function layoutFor(g: Game, id: string, dest: Pos, o: LayoutOpts = {}): LayoutPart[] | null {
  const key = `${squadOf(g, id)}|${dest.x.toFixed(3)}|${dest.y.toFixed(3)}|${o.minEnemy ?? engageRange()}|${o.zone ?? ''}|${o.target ?? ''}|${o.maxMove ?? ''}|${o.fresh ? 1 : 0}|${o.style ?? ''}`;
  if (LAYOUT_CACHE.has(key)) return LAYOUT_CACHE.get(key)!;
  const res = computeLayout(g, id, dest, o);
  if (LAYOUT_CACHE.size > 400) LAYOUT_CACHE.clear();
  LAYOUT_CACHE.set(key, res);
  return res;
}

function computeLayout(g: Game, id: string, dest: Pos, o: LayoutOpts): LayoutPart[] | null {
  const head = g.units[squadOf(g, id)];
  const mems = members(g, id);
  const mine = new Set(mems.map((m) => m.id));
  const side = head.side;
  const minEnemy = o.minEnemy ?? engageRange();
  const bulky = tooBigForRuins(head.id);
  const hardP = terrain().filter((t) => t.hard || bulky);
  const others = Object.values(g.units).filter((u) => onTable(u) && !mine.has(u.id));
  const foreign = others.map((u) => ({ cs: unitModels(u), foe: u.side !== side, tgt: !!o.target && squadOf(g, u.id) === squadOf(g, o.target) }));
  // al desplegar, 1" libre con las demás unidades amigas: así ninguna se cuela por los huecos de coherencia de otra
  const friendGap = o.zone && battle().cfg.deployGap ? DEPLOY_GAP : 0.05;
  const zoneOk = (c: Circle) => !o.zone || [c, { x: c.x - c.r, y: c.y }, { x: c.x + c.r, y: c.y }, { x: c.x, y: c.y - c.r }, { x: c.x, y: c.y + c.r }].every((q) => inZone(q, o.zone!));
  const original = squadModels(g, id);
  const legal = (c: Circle, placed: Circle[]) => {
    if (c.x - c.r < 0 || c.y - c.r < 0 || c.x + c.r > MESA_W || c.y + c.r > H) return false;
    if (hitsWall(c) || !zoneOk(c)) return false;
    if (hardP.some(({ P }) => circleHitsPoly(c, P))) return false;
    for (const q of placed) if (Math.hypot(c.x - q.x, c.y - q.y) < c.r + q.r + 0.05) return false;
    for (const f of foreign) {
      const lim = f.foe && !f.tgt ? minEnemy : f.foe ? 0.05 : friendGap;
      for (const q of f.cs) if (Math.hypot(c.x - q.x, c.y - q.y) - c.r - q.r < lim) return false;
    }
    if (o.maxMove !== undefined && !original.some((q) => Math.hypot(c.x - q.x, c.y - q.y) <= o.maxMove! + 0.05)) return false;
    return true;
  };
  // 1) la forma actual trasladada, si cabe entera (la rejilla inicial no cuenta: se recoloca de forma natural)
  if (!o.fresh && !o.target && (head.form || !mems.some((m) => !battle().infos[m.id]?.ovalMm))) {
    const parts = mems.map((u) => {
      const at = { x: u.x + dest.x - head.x, y: u.y + dest.y - head.y };
      return { u, at, form: formOf(u).map((f) => ({ ...f })), circles: unitModels(u, at) };
    });
    const all: Circle[] = [];
    if (parts.every((p) => p.circles.every((c) => legal(c, all) && (all.push(c), true)))) return parts;
  }
  // 2) colocar una a una
  const foes = others.filter((u) => u.side !== side);
  const aim = o.target ? centerOf(g, o.target) : foes.length ? foes.map((u) => ({ u, d: Math.hypot(u.x - dest.x, u.y - dest.y) })).sort((a, b) => a.d - b.d)[0].u : { x: MESA_W / 2, y: H / 2 };
  let fx = aim.x - dest.x;
  let fy = aim.y - dest.y;
  const fl = Math.hypot(fx, fy) || 1;
  fx /= fl;
  fy /= fl;
  const T = o.target ? squadModels(g, o.target) : [];
  // a cubierto: desde dónde mira el enemigo (sus miniaturas más cercanas)
  const eyes =
    o.style === 'cubierto'
      ? foes
          .flatMap((u) => unitModels(u))
          .sort((a, b) => Math.hypot(a.x - dest.x, a.y - dest.y) - Math.hypot(b.x - dest.x, b.y - dest.y))
          .slice(0, 10)
      : [];
  const score = (c: Circle, k: number) => {
    const dx = c.x - dest.x;
    const dy = c.y - dest.y;
    if (o.target) return Math.max(0, Math.min(...T.map((q) => Math.hypot(c.x - q.x, c.y - q.y) - c.r - q.r))) * 3 + Math.hypot(dx, dy) * 0.25 + jitter(head.id, k) * 0.2;
    if (o.style === 'compacta') return Math.hypot(dx, dy) + jitter(head.id, k) * 0.15;
    if (o.style === 'cubierto') return Math.hypot(dx, dy) * 0.35 + (eyes.some((e) => pointSees(e, c)) ? 4 : 0) + jitter(head.id, k) * 0.2;
    const depth = dx * fx + dy * fy;
    const along = -dx * fy + dy * fx;
    return Math.abs(depth) * 1.25 + Math.abs(along) * 0.45 + jitter(head.id, k) * 0.35;
  };
  // los guardaespaldas primero y los personajes unidos al final: así las bajas no rompen el grupo
  const order = [...mems.filter((m) => m.id === head.id), ...mems.filter((m) => m.id !== head.id)];
  const attempt = (firstPick: Pos | null): LayoutPart[] | null => {
    const placed: Circle[] = [];
    const parts: LayoutPart[] = [];
    for (const u of order) {
      const info = battle().infos[u.id];
      if (info.ovalMm) {
        // vehículo de peana ovalada: un solo bloque
        let best: { at: Pos; cs: Circle[]; s: number } | null = null;
        if (o.target) {
          // carga: alrededor del blanco, el sitio trabado que menos hay que mover
          const tc = centerOf(g, o.target);
          const reach = Math.max(...T.map((q) => Math.hypot(q.x - tc.x, q.y - tc.y) + q.r));
          for (let rr = reach; rr <= reach + 6; rr += 0.35)
            for (let a = 0; a < 48; a++) {
              const at = { x: tc.x + Math.cos((a * Math.PI) / 24) * rr, y: tc.y + Math.sin((a * Math.PI) / 24) * rr };
              const cs = unitModels(u, at);
              if (edge(cs, T) > engageRange() || !cs.every((c) => legal(c, placed))) continue;
              const sc = Math.hypot(at.x - u.x, at.y - u.y);
              if (!best || sc < best.s) best = { at, cs, s: sc };
            }
        }
        for (let r = 0; r <= 6 && !best && !o.target; r += 0.5)
          for (let a = 0; a < 16; a++) {
            const at = { x: dest.x + Math.cos((a * Math.PI) / 8) * r + (u.x - head.x), y: dest.y + Math.sin((a * Math.PI) / 8) * r + (u.y - head.y) };
            const cs = unitModels(u, at);
            if (!cs.every((c) => legal(c, placed))) continue;
            const sc = cs.reduce((s2, c) => s2 + score(c, a), 0) / cs.length;
            if (!best || sc < best.s) best = { at, cs, s: sc };
            if (r === 0) break;
          }
        if (!best) return null;
        placed.push(...best.cs);
        parts.push({ u, at: best.at, form: [{ x: 0, y: 0 }], circles: best.cs });
        continue;
      }
      const r = info.baseMm / 50.8;
      const n = Math.max(1, u.alive);
      const mine2: Circle[] = [];
      for (let k = 0; k < n; k++) {
        const kk = mine2.length + placed.length;
        let best: Circle | null = null;
        let bestS = Infinity;
        if (!placed.length && !mine2.length && firstPick) {
          best = { x: firstPick.x, y: firstPick.y, r };
        } else if (!placed.length && !mine2.length && o.target) {
          // carga: la primera, pegada a una miniatura del blanco, en el hueco que menos hay que mover
          for (const q of T)
            for (let a = 0; a < 24; a++)
              for (const gap of [0.1, 0.5, 0.9]) {
                const ang = (a * Math.PI) / 12;
                const c = { x: q.x + Math.cos(ang) * (q.r + r + gap), y: q.y + Math.sin(ang) * (q.r + r + gap), r };
                if (!legal(c, [])) continue;
                const sc = Math.min(...original.map((m) => Math.hypot(c.x - m.x, c.y - m.y)));
                if (sc < bestS) [best, bestS] = [c, sc];
              }
        } else if (!placed.length && !mine2.length) {
          // la primera: el sitio libre más cercano al destino
          for (let rr = 0; rr <= 6; rr += 0.4) {
            for (let a = 0; a < 16; a++) {
              const c = { x: dest.x + Math.cos((a * Math.PI) / 8) * rr, y: dest.y + Math.sin((a * Math.PI) / 8) * rr, r };
              if (!legal(c, [])) continue;
              const sc = score(c, kk) + rr * 0.5;
              if (sc < bestS) [best, bestS] = [c, sc];
              if (rr === 0) break;
            }
            if (best) break;
          }
        } else {
          const all = [...placed, ...mine2];
          const anchors = all.length > 14 ? all.slice(-14) : all;
          const gaps = o.style === 'compacta' ? [0.15 + jitter(u.id, kk) * 0.3] : [0.3 + jitter(u.id, kk) * 0.4, 1.1 + jitter(u.id, kk * 7) * 0.6];
          for (const p of anchors)
            for (let a = 0; a < 10; a++)
              for (const gap of gaps) {
                const ang = (a * Math.PI) / 5 + jitter(u.id, kk) * 0.6;
                const d = p.r + r + gap;
                const c = { x: p.x + Math.cos(ang) * d, y: p.y + Math.sin(ang) * d, r };
                if (!o.target && Math.hypot(c.x - dest.x, c.y - dest.y) > 7.5) continue;
                if (!legal(c, all)) continue;
                if (all.some((q) => Math.hypot(c.x - q.x, c.y - q.y) - c.r - q.r > 9)) continue;
                const sc = score(c, kk);
                if (sc < bestS) [best, bestS] = [c, sc];
              }
        }
        if (!best) return null;
        mine2.push(best);
      }
      const at = { x: mine2[0].x, y: mine2[0].y };
      const form = mine2.map((c) => ({ x: c.x - at.x, y: c.y - at.y }));
      // las ya muertas conservan un hueco (no se dibujan): la forma tiene tantas posiciones como la unidad completa
      const full = offsetsOf(u.id).length;
      while (form.length < full) form.push({ ...form[form.length - 1] });
      placed.push(...mine2);
      parts.push({ u, at, form, circles: mine2 });
    }
    return parts;
  };
  const first = attempt(null);
  if (first || !o.target) return first;
  // carga: si empezando por el mejor hueco no cabe la unidad (un rincón entre muros), prueba con los siguientes
  const lead = order.find((m) => !battle().infos[m.id]?.ovalMm);
  if (!lead) return null;
  const r0 = battle().infos[lead.id].baseMm / 50.8;
  const cands: { c: Pos; s: number }[] = [];
  for (const q of T)
    for (let a = 0; a < 24; a++)
      for (const gap of [0.1, 0.5, 0.9]) {
        const ang = (a * Math.PI) / 12;
        const c = { x: q.x + Math.cos(ang) * (q.r + r0 + gap), y: q.y + Math.sin(ang) * (q.r + r0 + gap), r: r0 };
        if (!legal(c, [])) continue;
        cands.push({ c, s: Math.min(...original.map((m) => Math.hypot(c.x - m.x, c.y - m.y))) });
      }
  cands.sort((a, b) => a.s - b.s);
  const tried: Pos[] = [];
  for (const { c } of cands) {
    if (tried.length >= 15) break;
    if (tried.some((t) => Math.hypot(t.x - c.x, t.y - c.y) < 1)) continue;
    tried.push(c);
    const res = attempt(c);
    if (res) return res;
  }
  return null;
}

// ───────────── reagrupamiento (pile-in) y consolidación: cada miniatura mueve hasta 3" ─────────────

/** ¿Cuántas miniaturas de `m` pegan a `target`? Las que están a su alcance y las que tocan a una de delante. */
function meleeCount(g: Game, m: Unit, target: string, w: WeaponProfile): number {
  const T = squadModels(g, target);
  const squad = squadModels(g, m.id);
  const front = squad.filter((c) => edge([c], T) <= 0.5);
  const ok = (c: Circle) => edge([c], T) <= engageRange() || front.some((f) => f !== c && Math.hypot(c.x - f.x, c.y - f.y) - c.r - f.r <= 0.5);
  const ms = unitModels(m);
  if (battle().infos[m.id]?.ovalMm || ms.length <= 1) return ms.some(ok) ? w.countInUnit : 0;
  if (w.id.includes('leader')) return ok(ms[ms.length - 1]) ? w.countInUnit : 0;
  const body = hasLeader(m) ? ms.slice(0, -1) : ms;
  return Math.round((w.countInUnit * body.filter(ok).length) / Math.max(1, body.length));
}

/** Cuántas miniaturas de la escuadra pegarían ahora a `target` (para explicarlo). */
export function fightersOf(g: Game, id: string, target: string): { n: number; total: number } {
  const T = squadModels(g, target);
  const squad = squadModels(g, id);
  const front = squad.filter((c) => edge([c], T) <= 0.5);
  const ok = (c: Circle) => edge([c], T) <= engageRange() || front.some((f) => f !== c && Math.hypot(c.x - f.x, c.y - f.y) - c.r - f.r <= 0.5);
  // un vehículo de peana ovalada es una sola miniatura (aunque se mida con varios círculos)
  const models = members(g, id).flatMap((m) => (battle().infos[m.id]?.ovalMm ? [unitModels(m)] : unitModels(m).map((c) => [c])));
  return { n: models.filter((cs) => cs.some(ok)).length, total: models.length };
}

/** Coherencia de 11ª: grupo único a 2" y todas a 9" o menos. */
function coherent(cs: Circle[]): boolean {
  if (cs.length <= 1) return true;
  for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) if (Math.hypot(cs[a].x - cs[b].x, cs[a].y - cs[b].y) - cs[a].r - cs[b].r > 9) return false;
  const seen = new Set([0]);
  const q = [0];
  while (q.length) {
    const a = q.pop()!;
    for (let b = 0; b < cs.length; b++) if (!seen.has(b) && Math.hypot(cs[a].x - cs[b].x, cs[a].y - cs[b].y) - cs[a].r - cs[b].r <= 2) (seen.add(b), q.push(b));
  }
  return seen.size === cs.length;
}

interface StepOpts {
  goal: (c: Circle) => number; // menos es mejor (distancia a lo que se busca)
  allow: Set<string>; // escuadras enemigas a las que se puede pegar
  stopAt?: number; // si ya está a esta distancia del objetivo, no se mueve
  avoidEngage?: boolean; // consolidar a un objetivo: acaba sin trabar
}

/** Mueve cada miniatura hasta 3" hacia su meta, una a una, sin pisar a nadie ni ningún muro y sin romper la coherencia. */
function stepModels(g: Game, id: string, o: StepOpts): number {
  const head = g.units[squadOf(g, id)];
  const mems = members(g, id);
  const mine = new Set(mems.map((m) => m.id));
  const bulky = tooBigForRuins(head.id);
  const hardP = terrain().filter((t) => t.hard || bulky);
  const foreign = Object.values(g.units)
    .filter((u) => onTable(u) && !mine.has(u.id))
    .map((u) => ({ cs: unitModels(u), foe: u.side !== head.side, ok: o.allow.has(squadOf(g, u.id)) }));
  // cada miniatura (los óvalos, enteros) con su posición actual
  const models: { u: Unit; i: number; cs: Circle[] }[] = [];
  for (const u of mems) {
    if (battle().infos[u.id]?.ovalMm) models.push({ u, i: -1, cs: unitModels(u) });
    else unitModels(u).forEach((c, i) => models.push({ u, i, cs: [c] }));
  }
  const all = () => models.flatMap((m) => m.cs);
  const fits = (cs: Circle[], self: number) =>
    cs.every((c) => {
      if (c.x - c.r < 0 || c.y - c.r < 0 || c.x + c.r > MESA_W || c.y + c.r > H) return false;
      if (hitsWall(c) || hardP.some(({ P }) => circleHitsPoly(c, P))) return false;
      for (const [j, m] of models.entries()) if (j !== self) for (const q of m.cs) if (Math.hypot(c.x - q.x, c.y - q.y) < c.r + q.r + 0.03) return false;
      for (const f of foreign) {
        const lim = f.foe && !(f.ok && !o.avoidEngage) ? engageRange() : 0.03;
        for (const q of f.cs) if (Math.hypot(c.x - q.x, c.y - q.y) - c.r - q.r < lim) return false;
      }
      return true;
    });
  const gOf = (cs: Circle[]) => Math.min(...cs.map(o.goal));
  let moved = 0;
  const order = models.map((m, j) => ({ j, d: gOf(m.cs) })).sort((a, b) => a.d - b.d);
  for (const { j } of order) {
    const m = models[j];
    const now = gOf(m.cs);
    if (o.stopAt !== undefined && now <= o.stopAt) continue;
    let best: Circle[] | null = null;
    let bestG = now - 0.05; // tiene que acabar más cerca que antes
    for (let a = 0; a < 24; a++)
      for (const d of [3, 2.4, 1.8, 1.2, 0.6]) {
        const dx = Math.cos((a * Math.PI) / 12) * d;
        const dy = Math.sin((a * Math.PI) / 12) * d;
        const cs = m.cs.map((c) => ({ x: c.x + dx, y: c.y + dy, r: c.r }));
        const gg = gOf(cs);
        if (gg >= bestG || !fits(cs, j)) continue;
        // sin romper la coherencia de la unidad
        const prev = m.cs;
        m.cs = cs;
        const okC = coherent(all());
        m.cs = prev;
        if (!okC) continue;
        [best, bestG] = [cs, gg];
      }
    if (best) {
      m.cs = best;
      moved++;
    }
  }
  if (!moved) return 0;
  // escribir las nuevas posiciones en cada unidad
  for (const u of mems) {
    const mine2 = models.filter((m) => m.u === u);
    if (battle().infos[u.id]?.ovalMm) {
      const d = { x: mine2[0].cs[0].x - unitModels(u)[0].x, y: mine2[0].cs[0].y - unitModels(u)[0].y };
      u.x += d.x;
      u.y += d.y;
      continue;
    }
    const old = formOf(u).map((f) => ({ x: u.x + f.x, y: u.y + f.y }));
    const pos = mine2.map((m) => ({ x: m.cs[0].x, y: m.cs[0].y }));
    const at = pos[0];
    const form = old.map((p, i) => (i < pos.length ? { x: pos[i].x - at.x, y: pos[i].y - at.y } : { x: p.x - at.x, y: p.y - at.y }));
    u.x = at.x;
    u.y = at.y;
    u.form = form;
    u.formAlive = u.alive;
  }
  LAYOUT_CACHE.clear();
  updateControl(g);
  return moved;
}

/** Reagrupamiento (pile-in) antes de pegar: cada miniatura se acerca hasta 3" a quien la traba, para que peguen las máximas. */
export function pileIn(g: Game, id: string): number {
  if (!battle().cfg.freeForm) return 0;
  const foes = engagedWith(g, id);
  if (!foes.length) return 0;
  const T = foes.flatMap((t) => squadModels(g, t));
  return stepModels(g, id, { goal: (c) => Math.max(0, Math.min(...T.map((q) => Math.hypot(c.x - q.x, c.y - q.y) - c.r - q.r))), allow: new Set(foes), stopAt: 0.1 });
}

/** Las consolidaciones posibles tras pegar (para DeepSeek o el jugador). */
export function consolOptions(g: Game, id: string): { id: string; label: string }[] {
  const engaged = isEngaged(g, id);
  const out = [
    {
      id: 'pegarse',
      label: engaged
        ? L('seguir en combate: cada miniatura se pega hasta 3" a quien la traba (pegarán más en el próximo combate)', 'stay locked in combat: each model piles up to 3" closer to engaged foes')
        : L('quedarse donde está', 'stay put'),
    },
  ];
  const ms = squadModels(g, id);
  const side = g.units[squadOf(g, id)].side;
  for (const o of g.objs) {
    const d = Math.min(...ms.map((m) => Math.hypot(m.x - o.x, m.y - o.y) - m.r - o.radiusInches));
    if (d > 0 && d <= 3)
      out.push({
        id: `obj:${o.id}`,
        label: L(
          `si su rival cae: consolidar hasta 3" para tomar el objetivo ${o.label} (acaba sin trabar)`,
          `if target falls: consolidate up to 3" onto objective ${o.label} (ends unengaged)`,
        ),
      });
  }
  for (const t of squads(g, other(side))) {
    if (engagedWith(g, id).includes(t)) continue;
    const d = squadEdge(g, id, t);
    if (d <= 3 + engageRange())
      out.push({
        id: `foe:${t}`,
        label: L(
          `si su rival cae: consolidar hasta 3" para trabar a ${unitName(t)} (no podrá dispararle ni huir sin retirarse)`,
          `if target falls: consolidate up to 3" into ${unitName(t)} (locks them in combat)`,
        ),
      });
  }
  return out;
}

/** Consolidación tras pegar (hasta 3" cada miniatura). Trabada, siempre sigue pegada; libre, hace lo elegido. */
export function consolidate(g: Game, id: string, mode: string): { moved: number; what: string } {
  if (!battle().cfg.freeForm || g.units[squadOf(g, id)].alive <= 0) return { moved: 0, what: '' };
  if (isEngaged(g, id)) return { moved: pileIn(g, id), what: L('se pega más a quien la traba', 'closes in tighter on engaged foes') };
  const ms = () => squadModels(g, id);
  if (mode.startsWith('obj:')) {
    const o = g.objs.find((x) => x.id === mode.slice(4));
    if (o && Math.min(...ms().map((m) => Math.hypot(m.x - o.x, m.y - o.y) - m.r - o.radiusInches)) <= 3)
      return { moved: stepModels(g, id, { goal: (c) => Math.max(0, Math.hypot(c.x - o.x, c.y - o.y) - c.r - o.radiusInches), allow: new Set(), avoidEngage: true }), what: L(`va a por el objetivo ${o.label}`, `moves onto objective ${o.label}`) };
  }
  if (mode.startsWith('foe:')) {
    const t = mode.slice(4);
    if (g.units[t]?.alive > 0 && squadEdge(g, id, t) <= 3 + engageRange()) {
      const T = squadModels(g, t);
      const n = stepModels(g, id, { goal: (c) => Math.max(0, Math.min(...T.map((q) => Math.hypot(c.x - q.x, c.y - q.y) - c.r - q.r))), allow: new Set([t]), stopAt: 0.1 });
      return { moved: n, what: engagedWith(g, id).includes(t) ? L(`traba a ${unitName(t)}`, `engages ${unitName(t)}`) : L(`se acerca a ${unitName(t)}`, `moves toward ${unitName(t)}`) };
    }
  }
  return { moved: 0, what: '' };
}

/** Despliegue automático: cada escuadra en el mejor hueco libre de su zona, hacia el centro. */
export function autoDeploy(g: Game, side: Side) {
  const heads = Object.values(g.units).filter((u) => u.side === side && !u.reserve && !(u.attachedTo && g.units[u.attachedTo]));
  // primero lo grande, que es lo que menos cabe
  heads.sort((a, b) => (battle().infos[b.id].ovalMm ? 1 : 0) - (battle().infos[a.id].ovalMm ? 1 : 0) || b.max - a.max);
  const cands: Pos[] = [];
  for (let x = 2; x <= MESA_W - 2; x += 1.5) for (let y = 2; y <= H - 2; y += 1.5) if (inZone({ x, y }, side)) cands.push({ x, y });
  const front = (p: Pos) => Math.hypot(p.x - MESA_W / 2, p.y - 22);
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
    if (battle().cfg.freeForm) {
      const lay = layoutFor(g, u.id, { x: u.x, y: u.y }, { zone: side, fresh: true });
      if (lay) applyLayout(lay);
    }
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
  const lay = chargeLayout(g, id, target, maxMove);
  if (lay) {
    const head = g.units[squadOf(g, id)];
    emit(g, { k: 'move', side: head.side, unit: head.id, d: Math.hypot(lay[0].at.x - head.x, lay[0].at.y - head.y), adv: head.advanced, fb: head.fellBack });
    applyLayout(lay);
    LAYOUT_CACHE.clear();
    updateControl(g);
    return;
  }
  moveSquad(g, id, contactSpot(g, id, target, maxMove));
}

/** Colocación libre al cargar: las miniaturas se pegan al blanco rodeándolo, sin pasarse de la tirada. Null si no queda trabada. */
export function chargeLayout(g: Game, id: string, target: string, maxMove: number): LayoutPart[] | null {
  if (!battle().cfg.freeForm) return null;
  const spot = contactSpot(g, id, target, maxMove);
  const lay = layoutFor(g, id, spot, { target, maxMove: Number.isFinite(maxMove) ? maxMove : undefined });
  if (!lay) return null;
  return edge(layoutCircles(lay), squadModels(g, target)) <= engageRange() ? lay : null;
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
  if (battle().cfg.chargeWrap && edge(squadModels(g, id, best), T) > engageRange()) {
    const R0 = Math.hypot(start.x - tc.x, start.y - tc.y);
    const a0 = Math.atan2(start.y - tc.y, start.x - tc.x);
    const inBoard = (p: Pos) => squadModels(g, id, p).every((c) => c.x - c.r >= 0 && c.x + c.r <= MESA_W && c.y - c.r >= 0 && c.y + c.r <= H);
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
      // basta con quedar trabada (al alcance de trabado): no hace falta pegarse del todo, así gasta menos movimiento
      const at = (t: number) => ({ x: from.x + (tc.x - from.x) * t, y: from.y + (tc.y - from.y) * t });
      if (edge(squadModels(g, id, at(l)), T) > engageRange()) continue;
      let lo2 = 0;
      let hi2 = l;
      for (let i = 0; i < 30; i++) {
        const mid = (lo2 + hi2) / 2;
        if (okAt(mid) && edge(squadModels(g, id, at(mid)), T) <= engageRange() - 0.05) hi2 = mid;
        else lo2 = mid;
      }
      const p = okAt(hi2) && edge(squadModels(g, id, at(hi2)), T) <= engageRange() ? at(hi2) : at(l);
      const d = Math.hypot(p.x - start.x, p.y - start.y);
      if (d <= maxMove + 0.05 && d < pickD && inBoard(p) && edge(squadModels(g, id, p), T) <= engageRange()) [pick, pickD] = [p, d];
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
  who?: string; // cfg.splitLeader: la miniatura de la escuadra que pega (su líder o sus guardaespaldas), para la Sala
}

export interface AttackPlan {
  weapons: WeaponProfile[];
  mods: AttackMods;
  notes: string[];
}

function rapidFire(w: WeaponProfile, dist: number, full = false): WeaponProfile {
  const n = w.abilities.includes('RAPID_FIRE_6') ? 6 : w.abilities.includes('RAPID_FIRE_4') ? 4 : w.abilities.includes('RAPID_FIRE_2') ? 2 : w.abilities.includes('RAPID_FIRE_1') ? 1 : 0;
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
  const vsMV = isVehicle(squadOf(g, target));
  for (const m of members(g, id)) {
    for (const w of weaponsOf(m, type, { ...o, vsMV, vs: type === 'RANGED' ? targetOf(g, target) : undefined })) {
      if (w.abilities.includes('HUNTER_MV') && !vsMV) continue; // [HUNTER]: solo contra monstruos y vehículos
      if (w.abilities.includes('ONE_SHOT') && m.oneShot?.includes(w.id)) continue; // [ONE SHOT] ya disparado
      if (type === 'MELEE') {
        let mw = m.charged ? w : { ...w, abilities: w.abilities.filter((a) => a !== 'LANCE') };
        // Vanguard Assault (11ª): +1 A en el turno en que cargan
        if (m.charged && m.side === 'E' && smArmy() && m.id === 'en_sm_vanguard' && typeof mw.attacks === 'number') mw = { ...mw, attacks: mw.attacks + 1, name: `${mw.name} (+1 A Vanguard Assault)` };
        if (battle().cfg.freeForm && engagedWith(g, id).includes(squadOf(g, target))) {
          // colocación libre: solo pegan las miniaturas a su alcance (las de delante y las que tocan a una de delante)
          const n = meleeCount(g, m, target, mw);
          if (n <= 0) continue;
          if (n < mw.countInUnit) mw = { ...withCount(mw, n), name: `${mw.name.replace(/\s*\(×\d+\)/, '')} (×${n} ${L('en alcance', 'in range')})` };
        }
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
  // quién lleva las armas de este ataque: con cfg.splitLeader las reglas de una miniatura (Veterans of the Long War)
  // solo valen para sus armas, no para las del líder unido; sin la bandera, toda la escuadra
  const bearers = battle().cfg.splitLeader
    ? (() => {
        const own = members(g, id).filter((m) => weaponsOf(m, type, { all: true }).some((w) => weapons.some((x) => x.id === w.id)));
        return own.length ? own : members(g, id);
      })()
    : members(g, id);
  if (attacker.side === 'P' && onObj) {
    mods.apBonus = 1;
    notes.push(L('Asalto a Objetivos: +1 FP (el rival pisa un objetivo)', 'Objectives Assault: +1 AP (target on an objective)'));
    if (members(g, id).some((m) => isKind(m, 'legionaries')) && !battle().cfg.legionHits && (!battle().cfg.rerolls || type === 'MELEE')) {
      mods.rerollWounds = true;
      notes.push(L('Veterans of the Long War: repites TODAS las heridas', 'Veterans of the Long War: re-roll ALL failed Wounds'));
    }
  }
  const full = battle().cfg.rerolls; // reglas de repetir completas (partidas nuevas)
  if (full && attacker.side === 'P' && type === 'MELEE') {
    const crew = members(g, id);
    // Veterans of the Long War: en CaC repiten los 1 al herir (todas si el rival pisa objetivo, arriba)
    if (!onObj && !battle().cfg.legionHits && crew.some((m) => isKind(m, 'legionaries'))) {
      mods.rerollWoundOnes = true;
      notes.push(L('Veterans of the Long War: repites los 1 al herir en combate', 'Veterans of the Long War: re-roll Wound rolls of 1 in melee'));
    }
    // Warp-sighted Butcher (Master of Executions y su unidad): rival tocado → repite impactos; bajo la mitad → también heridas
    if (crew.some((m) => isKind(m, 'master_of_executions'))) {
      const T = g.units[target];
      const tw = statsOf(T).woundsPerModel;
      const hurt = T.alive < T.max || T.wounds < tw || (hasLeader(T) && (T.leaderWounds ?? 0) < (statsOf(T, 'leader').woundsPerModel ?? 0));
      const half = T.max > 1 ? T.alive * 2 <= T.max : T.wounds * 2 <= tw;
      if (hurt) {
        mods.rerollHits = true;
        notes.push(L(`Warp-sighted Butcher: ${unitName(target)} ha perdido fuerzas, repites los impactos fallados`, `Warp-sighted Butcher: ${unitName(target)} is below Starting Strength, re-roll Hits`));
      }
      if (half) {
        mods.rerollWounds = true;
        notes.push(L('Warp-sighted Butcher: está por debajo de la mitad, repites también las heridas falladas', 'Warp-sighted Butcher: target is Below Half-strength, re-roll Wounds too'));
      }
    }
  }
  // Veterans of the Long War (como en la mesa de Circe): repiten los 1 al impactar; TODOS los impactos fallados si el blanco pisa un objetivo
  if (battle().cfg.legionHits && attacker.side === 'P' && bearers.some((m) => isKind(m, 'legionaries'))) {
    if (onObj) {
      mods.rerollHits = true;
      notes.push(L('Veterans of the Long War: el blanco pisa un objetivo, repites TODOS los impactos fallados', 'Veterans of the Long War: target on objective, re-roll ALL failed Hits'));
    } else {
      mods.rerollHitOnes = true;
      notes.push(L('Veterans of the Long War: repites los 1 al impactar', 'Veterans of the Long War: re-roll Hit rolls of 1'));
    }
  }
  if (attacker.side === 'E' && smArmy()) sm11Mods(g, id, target, type, mods, notes);
  if (attacker.side === 'P' && smArmy() && hasDet(g, 'gravis_sf') && isGravis(target, g.units[target].name) && objectiveOf(g, target)) {
    mods.woundPenaltyStrGtT = true;
    notes.push(L('Indomitable Defence (Gravis Siege Force): -1 al herir con F mayor que su R', 'Indomitable Defence (Gravis Siege Force): -1 to wound when S > T'));
  }
  if (attacker.side === 'E' && g.oath === target && g.difficulty !== 'recluta') {
    mods.rerollHits = true;
    if (DIFFICULTY[g.difficulty].oathWounds) mods.rerollWoundOnes = true;
    notes.push(`${battle().commander.mark}: ${L('el rival repite los impactos contra esta unidad', 'enemy re-rolls Hits against this unit')}`);
  }
  if (members(g, id).some((m) => m.focus)) {
    mods.rerollHitOnes = true;
    mods.rerollWoundOnes = true;
    notes.push(L('Renewed Focus: repites los 1 al impactar y al herir', 'Renewed Focus: re-roll Hit and Wound rolls of 1'));
  }
  if (attacker.side === 'P' && g.marked === target) {
    mods.rerollWoundOnes = true;
    notes.push(L('Spirit Thief: repites los 1 al herir', 'Spirit Thief: re-roll Wound rolls of 1'));
  }
  if (type === 'RANGED' && inCover(g, id, target)) {
    mods.cover = true;
    notes.push(L('El objetivo está a cubierto: +1 a su salvación (salvo FP 0 con 3+ o mejor)', 'Target has Benefit of Cover: +1 to save (except AP 0 vs 3+ or better)'));
  }
  if (type === 'RANGED' && !attacker.moved && weapons.some((w) => w.abilities.includes('HEAVY'))) {
    mods.hitMod = 1;
    notes.push(L('Heavy: +1 al impactar por no haber movido', 'Heavy: +1 to hit for Remaining Stationary'));
  }
  if (type === 'RANGED' && attacker.side === 'E' && attacker.moved && !attacker.advanced && hasDet(g, 'gravis_lb') && isGravis(id, attacker.name)) {
    mods.hitMod = 1;
    notes.push(L('Walking Fortress (Gravis Linebreaker): pierde Heavy y +1 al impactar tras mover', 'Walking Fortress (Gravis Linebreaker): loses Heavy, +1 to hit after moving'));
  }
  if (type === 'RANGED' && bigGuns(g, id) && isEngaged(g, id)) {
    mods.bigGuns = true;
    notes.push(
      L(
        `Big Guns Never Tire: dispara trabado en combate, con −1 al impactar${weapons.some((w) => w.abilities.includes('CLOSE_QUARTERS')) ? ' (las pistolas, sin penalización)' : ''}`,
        `Big Guns Never Tire: shoots while engaged, −1 to hit${weapons.some((w) => w.abilities.includes('CLOSE_QUARTERS')) ? ' (Pistols unaffected)' : ''}`,
      ),
    );
  }
  if (weapons.some((w) => w.name.includes('Melta +2'))) notes.push(L('Melta: +2 al daño a media distancia', 'Melta: +2 damage within half range'));
  if (o.precision) notes.push(L(`Precision: los ataques van directos a ${leaderName(target)}`, `Precision: attacks allocated directly to ${leaderName(target)}`));
  if (o.apPenalty) {
    mods.apPenalty = 1;
    notes.push(attacker.side === 'E' ? L('Unfailingly Obdurate: su FP empeora en 1', 'Unfailingly Obdurate: attacker AP worsened by 1') : `${battle().commander.defense}: ${L('tu FP empeora en 1', 'your AP worsened by 1')}`);
  }
  if (o.pact && attacker.side === 'P' && battle().cfg.rerolls && members(g, id).some((m) => isKind(m, 'chaos_terminators'))) {
    mods.rerollHits = true;
    notes.push(L('Despoilers: con Pacto Oscuro los Terminators repiten los impactos fallados', 'Despoilers: with Dark Pact, Terminators re-roll failed Hits'));
  }
  if (o.pact === 'LETHAL') {
    mods.lethal = true;
    notes.push(L('Pacto Oscuro: Lethal Hits (los 6 al impactar hieren solos)', 'Dark Pact: Lethal Hits (critical hits auto-wound)'));
  }
  if (o.pact === 'SUSTAINED') {
    mods.sustained = true;
    notes.push(L('Pacto Oscuro: Sustained Hits (los 6 al impactar dan uno extra)', 'Dark Pact: Sustained Hits (critical hits score 1 extra hit)'));
  }
  if (o.bloodshed) {
    mods.devastating = true;
    notes.push(L('Unholy Bloodshed: los críticos al herir son mortales', 'Unholy Bloodshed: Critical Wounds inflict mortal wounds'));
  }
  return { weapons: smAttack(g, id, target, type, weapons, mods, notes, !!o.commit), mods, notes };
}

/** Habilidades de 11ª de los datasheets y destacamentos de Space Marines. */
function sm11Mods(g: Game, id: string, target: string, type: 'RANGED' | 'MELEE', mods: AttackMods, notes: string[]) {
  const u = g.units[id];
  if (id === 'en_sm_intercessors' && type === 'RANGED' && g.phase === 'DISPARO' && g.turn === 'E' && (objectiveOf(g, target) || objectiveOf(g, id))) {
    mods.hitMod = 1;
    notes.push(L('Bolter Discipline: +1 al impactar (ellos o su blanco están en un objetivo)', 'Bolter Discipline: +1 to hit (they or target on an objective)'));
  }
  if (id === 'en_sm_terminators' && squadEdge(g, id, target) <= 9) {
    mods.apBonus = (mods.apBonus ?? 0) + 1;
    notes.push(L('Fury of the First: +1 FP a 9" o menos', 'Fury of the First: +1 AP within 9"'));
  }
  if (id === 'en_sm_eradicators' && type === 'RANGED' && isVehicle(target)) {
    mods.rerollHits = true;
    mods.rerollWounds = true;
    notes.push(L('Total Obliteration: repiten impactos y heridas contra vehículos y monstruos', 'Total Obliteration: re-roll Hits & Wounds vs Vehicles and Monsters'));
  }
  if (type === 'RANGED' && hasDet(g, 'ironstorm') && keywordsOf(id).includes('VEHICLE') && !/dreadnought/i.test(u.name)) {
    mods.rerollOneHit = true;
    mods.rerollOneWound = true;
    notes.push(L('Ironstorm Auto-targeters: repite un impacto y una herida fallados', 'Ironstorm Auto-targeters: re-roll one failed Hit and one failed Wound'));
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
    plan.notes.push(g.units[id].side === 'P' ? L('Command Re-roll (1 PM): repites un dado fallido', 'Command Re-roll (1 CP): re-roll one failed die') : L('Command Re-roll (1 PM): repites una salvación fallada', 'Command Re-roll (1 CP): re-roll one failed save'));
  }
  // quién empuña cada arma (para la Sala de Resolución); no toca los dados
  const crew = members(g, id);
  const owners = plan.weapons.map((w) => (crew.find((m) => weaponsOf(m, type, { all: true, vsMV: isVehicle(squadOf(g, target)) }).some((x) => x.id === w.id)) ?? crew[0])?.id ?? id);
  // [ONE SHOT]: el arma se gasta para el resto de la batalla
  plan.weapons.forEach((w, i) => {
    if (!w.abilities.includes('ONE_SHOT')) return;
    const u = g.units[owners[i]];
    if (u) u.oneShot = [...new Set([...(u.oneShot ?? []), w.id])];
  });
  result.ctx = { kind: 'attack', attacker: o.who && g.units[o.who] ? o.who : id, defender: target, type, weapons: plan.weapons, owners, target: tp, mods: plan.mods, notes: plan.notes, precision: toLeader, before };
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

/** Deadly Demise: al destruirse, con un 6 en D6 hace X heridas mortales a las unidades a 6". */
function deadlyDemise(g: Game, id: string) {
  const kw = keywordsOf(id);
  const x = kw.includes('DEADLY_DEMISE_D6') ? 'D6' : kw.includes('DEADLY_DEMISE_D3') ? 'D3' : kw.includes('DEADLY_DEMISE_1') ? 1 : 0;
  if (!x) return;
  const roll = resolveDiceExpr('D6').total;
  const name = unitName(id);
  if (roll < 6) {
    g.log.push(L(`${name}: Deadly Demise (${roll}), no explota`, `${name}: Deadly Demise (${roll}), no blast`));
    return;
  }
  const hit = Object.values(g.units).filter((o) => o.alive > 0 && !o.attachedTo && !o.reserve && o.id !== id && squadOf(g, o.id) === o.id && edge(squadModels(g, id), squadModels(g, o.id)) <= 6);
  g.log.push(L(`${name}: ¡Deadly Demise (6)! Explota y daña a ${hit.length} unidad(es) a 6"`, `${name}: Deadly Demise (6)! It explodes, hitting ${hit.length} unit(s) within 6"`));
  for (const o of hit) applyMortals(g, o.id, x === 1 ? 1 : resolveDiceExpr(x).total);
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
    g.log.push(`${u.name} ${L('destruida', 'destroyed')}`);
    deadlyDemise(g, id);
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
  return Math.max(2, Math.ceil(squadEdge(g, id, target) - engageRange() - 1e-6));
}

export function chargeBonus(g: Game, id: string, target: string, haste: boolean): { bonus: number; why: string[] } {
  const why: string[] = [];
  let bonus = 0;
  if (members(g, id).some((m) => isKind(m, 'master_of_possession'))) {
    bonus++;
    why.push('+1 Master of Possession');
  }
  if (g.units[id].side === 'P' && g.cfg.vets) {
    const fx = Math.max(...members(g, id).map((m) => chargeFx(g.cfg.vets?.[m.id])), 0);
    if (fx) {
      bonus += fx;
      why.push(`+${fx} ${L('veteranía de la legión', 'legion veterancy')}`);
    }
  }
  if (g.units[id].side === 'P' && boon('k+')) {
    bonus++;
    why.push(L('+1 bendición de Khorne', '+1 Khorne blessing'));
  }
  if (g.units[id].side === 'P' && boon('k-')) {
    bonus--;
    why.push(L('−1 maldición de Khorne', '−1 Khorne curse'));
  }
  if (g.units[id].side === 'E' && hasDet(g, 'terminator_sf') && keywordsOf(id).includes('TERMINATOR')) {
    bonus++;
    why.push('+1 Death Blow (Terminator Storm Force)');
  }
  if (haste && objectiveOf(g, target)) {
    bonus++;
    why.push(L("+1 Reavers' Haste (objetivo sobre un marcador)", "+1 Reavers' Haste (target on an objective)"));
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
  if (!alive('E')) g.over = { winner: 'P', reason: L('Has aniquilado al ejército enemigo.', 'You have wiped out the enemy army.') };
  else if (!alive('P')) g.over = { winner: 'E', reason: L('Tu ejército ha sido aniquilado.', 'Your army has been wiped out.') };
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
