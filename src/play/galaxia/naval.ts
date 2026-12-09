// ⚓ COMBATE NAVAL (v2, «radar»). Se resuelve solo, pero cada flota lleva sus ÓRDENES DE COMBATE (para toda la flota o
// por clase): mantener la distancia, quemarropa, asaltar con infantería de choque, escoltar a los civiles, fuego
// concentrado o escudos al máximo. Cada nave tiene casco, escudos que se levantan, caen y se vuelven a levantar,
// un reactor que alimenta las armas de energía y los escudos, y armas cinéticas (macrocañones con proyectil),
// de energía (lanzas), cañones de riel, torpedos que la defensa de punto puede derribar y cazas. Las lanchas de
// abordaje cruzan el vacío y, si los escudos del blanco han caído, sus escuadras luchan dentro: una nave tomada
// cambia de bando. Es determinista: con la misma semilla y la misma foto de las flotas sale siempre la misma
// batalla, así que se guarda solo la foto y se vuelve a simular para verla. Las batallas antiguas (sin v: 2) se
// libraron con el motor anterior: de ellas solo queda el parte.
import { getLang, L } from '../../i18n';
import { rng } from './gen';
import type { ShipCls } from './flotas';

export type WKind = 'cinetico' | 'lanza' | 'misil' | 'riel' | 'caza';
export interface Weapon {
  kind: WKind;
  dmg: number;
  range: number;
  cd: number; // segundos entre disparos
}
export interface HullDef {
  name: string;
  hp: number;
  shield: number;
  energy: number; // capacidad del reactor
  speed: number; // unidades de combate por segundo
  size: number;
  weapons: Weapon[];
  hangar?: number; // cazas
  civil?: boolean; // huye en vez de luchar
  str: number; // cuánto pesa en la fuerza de una patrulla
}
const K = (dmg: number, range = 170, cd = 0.9): Weapon => ({ kind: 'cinetico', dmg, range, cd });
const M = (dmg: number, range = 300, cd = 3.2): Weapon => ({ kind: 'misil', dmg, range, cd });
/** Lanza de energía: rayo instantáneo, gasta reactor, castiga los escudos. */
const E = (dmg: number, range = 260, cd = 2.2): Weapon => ({ kind: 'lanza', dmg, range, cd });

/** Tus naves en combate. */
export const HULLS: Record<ShipCls, HullDef> = {
  carguero: { get name() { return L('Carguero', 'Freighter'); }, hp: 30, shield: 0, energy: 2, speed: 38, size: 7, weapons: [], civil: true, str: 0 },
  granCarguero: { get name() { return L('Gran carguero', 'Heavy Freighter'); }, hp: 60, shield: 8, energy: 3, speed: 30, size: 10, weapons: [], civil: true, str: 0 },
  lanzadera: { get name() { return L('Lanzadera de asalto', 'Assault Lander'); }, hp: 34, shield: 6, energy: 3, speed: 55, size: 6, weapons: [K(2, 120)], str: 0.5 },
  barcaza: { get name() { return L('Barcaza de desembarco', 'Landing Barge'); }, hp: 55, shield: 12, energy: 3, speed: 36, size: 10, weapons: [K(3, 140)], str: 1 },
  crucero: { get name() { return L('Crucero de asalto', 'Assault Cruiser'); }, hp: 120, shield: 30, energy: 5, speed: 32, size: 13, weapons: [K(4), E(5), M(6)], str: 3 },
  corbeta: { get name() { return L('Corbeta', 'Corvette'); }, hp: 42, shield: 10, energy: 4, speed: 62, size: 7, weapons: [K(3, 150, 0.8), E(3, 220, 2), M(5)], str: 2 },
  destructor: { get name() { return L('Destructor', 'Destroyer'); }, hp: 105, shield: 25, energy: 6, speed: 46, size: 10, weapons: [K(4), M(7, 320, 3), M(7, 320, 3.4)], str: 3 },
  constructora: { get name() { return L('Nave de construcción', 'Construction Ship'); }, hp: 40, shield: 4, energy: 2, speed: 40, size: 8, weapons: [], civil: true, str: 0 },
  colonia: { get name() { return L('Nave colonia', 'Colony Ship'); }, hp: 50, shield: 6, energy: 2, speed: 34, size: 9, weapons: [], civil: true, str: 0 },
  cientifica: { get name() { return L('Nave científica', 'Science Vessel'); }, hp: 35, shield: 18, energy: 4, speed: 50, size: 7, weapons: [], civil: true, str: 0 },
  fortaleza: { get name() { return L('Fortaleza móvil', 'Mobile Fortress'); }, hp: 420, shield: 140, energy: 16, speed: 26, size: 20, weapons: [K(6, 200), K(6, 200), K(6, 200), E(8, 300), E(8, 300, 2.5), M(10, 360), M(10, 360, 3.6)], hangar: 6, str: 18 },
  fragata: { get name() { return L('Fragata', 'Frigate'); }, hp: 165, shield: 50, energy: 9, speed: 38, size: 14, weapons: [K(5, 190), K(5, 190), E(6, 280), M(8, 340)], hangar: 4, str: 9 },
};

/** Las naves de los demás, por facción y peso. */
export type EnemyFac = 'imperio' | 'tau' | 'orkos' | 'piratas' | 'defensa';
// Cada casco enemigo es el espejo de uno tuyo del mismo peso (str, medido en combate: una nave grande vale más que
// su peso en pequeñas): 1 = escolta (media corbeta), 2 = corbeta,
// 3 = destructor, 9 = fragata, 18 = fortaleza. Cada facción le da un sabor moderado (no una fuerza distinta) y K
// afina la fuerza para que un combate de igual a igual quede equilibrado (calibrado simulando cientos de batallas
// espejo, sueltas y mixtas). Los piratas son más flojos a propósito. Los índices de cada lista no cambian nunca (las
// patrullas guardan sus cascos por índice): los nuevos van al final.
interface Sabor {
  hp: number;
  sh: number;
  dmg: number;
  range: number;
  speed: number;
  riel?: boolean; // el primer cañón cinético pasa a riel (mismo daño por segundo)
  sinMisil?: boolean; // los misiles pasan a cinéticos de corto alcance
}
const SABOR: Record<EnemyFac, Sabor> = {
  imperio: { hp: 1.05, sh: 1, dmg: 1, range: 1.05, speed: 0.95 },
  tau: { hp: 0.85, sh: 1.3, dmg: 1, range: 1.15, speed: 1.05, riel: true },
  orkos: { hp: 1.2, sh: 0.6, dmg: 1.05, range: 0.92, speed: 1.05 },
  piratas: { hp: 0.9, sh: 0.85, dmg: 0.9, range: 1, speed: 1.05 },
  defensa: { hp: 1.3, sh: 1.1, dmg: 1, range: 1.15, speed: 0 },
};
function espejo(fac: EnemyFac, name: string | (() => string), base: HullDef, str: number, k: number, extra: Partial<HullDef> = {}): HullDef {
  const f = SABOR[fac];
  const half = str === 1 && base.str > 1 ? 0.5 : 1;
  let rielDone = false;
  const weapons = base.weapons.map((w): Weapon => {
    let x: Weapon = { ...w, dmg: w.dmg * f.dmg * Math.sqrt(k) * (half < 1 ? 0.6 : 1), range: Math.round(w.range * f.range) };
    if (f.sinMisil && x.kind === 'misil') x = { kind: 'cinetico', dmg: x.dmg * (0.9 / x.cd) * 1.0, range: Math.round(150 * f.range), cd: 0.9 };
    if (f.riel && !rielDone && x.kind === 'cinetico') {
      rielDone = true;
      x = { kind: 'riel', dmg: (x.dmg / x.cd) * 3.4, range: Math.round(x.range * 1.6), cd: 3.4 };
    }
    x.dmg = Math.round(x.dmg * 10) / 10;
    return x;
  });
  const h: HullDef = {
    name: '',
    hp: Math.round(base.hp * f.hp * k * half),
    shield: Math.round(base.shield * f.sh * k * half),
    energy: base.energy,
    speed: Math.round(base.speed * f.speed),
    size: half < 1 ? base.size - 1 : base.size,
    weapons,
    ...(base.hangar ? { hangar: base.hangar } : {}),
    str,
    ...extra,
  };
  Object.defineProperty(h, 'name', typeof name === 'function' ? { get: name, enumerable: true } : { value: name, enumerable: true });
  return h;
}
const H = () => HULLS;
/** K de cada casco (calibrado): [escolta, corbeta, destructor, fragata, fortaleza]. */
export const KCAL: Record<EnemyFac, number[]> = {
  imperio: [1, 0.93, 1, 1, 1],
  tau: [0.77, 0.82, 0.63, 0.87, 0.93],
  orkos: [1, 1.07, 1, 1, 1],
  piratas: [1.12, 1.16, 1.12],
  defensa: [0.89, 0.82, 0.77],
};
const tier = (fac: EnemyFac, names: (string | (() => string))[]): HullDef[] => {
  const bases = [H().corbeta, H().corbeta, H().destructor, H().fragata, H().fortaleza];
  const strs = [1, 2, 3, 9, 18];
  return names.map((nm, i) => espejo(fac, nm, bases[i], strs[i], KCAL[fac][i]));
};
const NAMES: Record<EnemyFac, (string | (() => string))[]> = {
  imperio: [() => L('Escolta Cobra', 'Cobra Escort'), () => L('Fragata Sword', 'Sword Frigate'), () => L('Crucero Lunar', 'Lunar Cruiser'), () => L('Acorazado Retribución', 'Retribution Battleship'), () => L('Acorazado Emperador', 'Emperor Battleship')],
  tau: ['Orca', 'Castellan', 'Lord Claw', () => L('Custodio', 'Custodian'), "Gal'leath"],
  orkos: ['Savage', 'Brute', 'Kroozer', () => L('Krucero Azesino', 'Kill Kroozer'), () => L('Akorazado Rompeplanetaz', 'Planet-Smasha Battlekroozer')],
  piratas: [() => L('Corsario', 'Corsair'), () => L('Incursor', 'Raider'), () => L('Galeón del vacío', 'Void Galleon')],
  defensa: [() => L('Monitor del sistema', 'System Monitor'), () => L('Plataforma de defensa', 'Defense Platform'), () => L('Fortaleza orbital', 'Orbital Fortress')],
};
export const ENEMY_HULLS = {} as Record<EnemyFac, HullDef[]>;
/** (Re)construye los cascos enemigos con KCAL (también lo usa la calibración). */
export function buildEnemyHulls() {
  for (const f of Object.keys(NAMES) as EnemyFac[]) ENEMY_HULLS[f] = tier(f, NAMES[f]);
  // el monitor del sistema sí navega (despacio); plataformas y fortalezas no
  ENEMY_HULLS.defensa[0].speed = Math.round(HULLS.corbeta.speed * 0.7);
}
buildEnemyHulls();
/** Una patrulla de fuerza n se descompone en naves (de mayor a menor; cada lista va de menor a mayor fuerza). */
export function enemyFleet(fac: EnemyFac, str: number): number[] {
  const pool = ENEMY_HULLS[fac];
  const out: number[] = [];
  let left = Math.max(1, Math.round(str));
  while (left > 0) {
    let i = pool.length - 1;
    while (i > 0 && pool[i].str > left) i--;
    out.push(i);
    left -= pool[i].str;
  }
  return out;
}

// ───────── módulos de flota ─────────
export type ModKind = 'postquemadores' | 'riel' | 'misiles' | 'escudos' | 'reactor';
export const MODS: Record<ModKind, { name: string; sign: string; text: string; energy: number; cost: Partial<Record<string, number>> }> = {
  postquemadores: {
    get name() { return L('Postquemadores', 'Afterburners'); },
    sign: '🔥',
    get text() { return L('+25 % de velocidad y +6 % de evasión por nivel (también en la galaxia: +15 % de velocidad).', '+25% speed and +6% evasion per level (also on the galaxy map: +15% speed).'); },
    energy: 1,
    cost: { materia: 1, adamantium: 1 },
  },
  riel: {
    get name() { return L('Cañones de riel', 'Railguns'); },
    sign: '⚡',
    get text() { return L('Un cañón de riel por nave de combate: atraviesa los escudos desde muy lejos. 8 de daño por nivel.', 'One railgun per combat ship: pierces shields from afar. 8 damage per level.'); },
    energy: 2,
    cost: { adamantium: 2, diamantes: 1 },
  },
  misiles: {
    get name() { return L('Bahías de misiles', 'Missile Bays'); },
    sign: '🚀',
    get text() { return L('+30 % de daño de misiles por nivel.', '+30% missile damage per level.'); },
    energy: 1,
    cost: { explosivos: 3, armas: 2 },
  },
  escudos: {
    get name() { return L('Escudos reforzados', 'Reinforced Shields'); },
    sign: '🛡',
    get text() { return L('+25 % de escudos por nivel y regeneran más rápido.', '+25% shields per level and faster recharge.'); },
    energy: 2,
    cost: { diamantes: 1, materia: 1 },
  },
  reactor: {
    get name() { return L('Reactor sobrealimentado', 'Overcharged Reactor'); },
    sign: '⚛',
    get text() { return L('+3 de energía por nave y nivel: alimenta los demás módulos.', '+3 power per ship and level: powers the other modules.'); },
    energy: 0,
    cost: { materia: 2, adamantium: 1 },
  },
};
export const MOD_ORDER: ModKind[] = ['reactor', 'escudos', 'misiles', 'riel', 'postquemadores'];
export const MOD_MAX = 3;

// ───────── rangos ─────────
const NAVAL_RANKS_ES = ['Novata', 'Curtida', 'Veterana', 'De élite', 'Legendaria'];
const NAVAL_RANKS_EN = ['Rookie', 'Seasoned', 'Veteran', 'Elite', 'Legendary'];
export const NAVAL_RANKS: string[] = new Proxy([] as string[], {
  get(_, p) {
    const arr = getLang() === 'en' ? NAVAL_RANKS_EN : NAVAL_RANKS_ES;
    return Reflect.get(arr, p);
  },
});
/** Veteranía de la tripulación: 5 niveles, cada uno más difícil de ganar. */
export const NAVAL_XP = [0, 10, 30, 70, 150];
/** Lo que da cada nivel de veteranía: maniobra (velocidad y giro) y cadencia de todas las armas. */
export const vetBonus = (rk = 0) => ({ speed: 1 + 0.07 * rk, agil: 1 + 0.25 * rk, rate: 1 + 0.09 * rk });
export const navalRank = (xp = 0) => NAVAL_XP.filter((t) => xp >= t).length - 1;
const EPITHETS_ES = ['la Imparable', 'Rompecadenas', 'la Sin Amo', 'Devoraflotas', 'la Que No Se Rinde', 'Martillo del Vacío', 'la Pesadilla de la Armada', 'Viento de Fuego'];
const EPITHETS_EN = ['the Unstoppable', 'Chainbreaker', 'the Masterless', 'Fleet-Eater', 'the Unyielding', 'Hammer of the Void', 'Bane of the Navy', 'Wind of Fire'];
export const epithet = (id: string) => {
  const arr = getLang() === 'en' ? EPITHETS_EN : EPITHETS_ES;
  return arr[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % arr.length];
};

/** Aplica una plantilla al casco base (lo usa el combate naval). */
export function applyTpl(h: HullDef, slots: string[] | undefined, hullPct = 100): HullDef {
  const out: HullDef = { ...h, weapons: [...h.weapons] };
  for (const s of slots ?? []) {
    if (s === 'laser') out.weapons.push(E(6, 300, 1.8));
    if (s === 'cinetico') out.weapons.push({ kind: 'cinetico', dmg: 5, range: 170, cd: 0.9 } as Weapon);
    if (s === 'misiles') out.weapons.push({ kind: 'misil', dmg: 9, range: 300, cd: 3.2 } as Weapon);
    if (s === 'escudo') out.shield = Math.round(out.shield * 1.25 + 4);
    if (s === 'blindaje') out.hp = Math.round(out.hp * 1.2);
  }
  out.hp = Math.max(1, Math.round((out.hp * hullPct) / 100));
  return out;
}

// ───────── órdenes de combate ─────────
export type Orden = 'avance' | 'distancia' | 'quemarropa' | 'abordar' | 'escolta' | 'concentrar' | 'escudos';
export const ORDEN_LIST: Orden[] = ['avance', 'distancia', 'quemarropa', 'abordar', 'escolta', 'concentrar', 'escudos'];
export const ORDEN_INFO: Record<Orden, { sign: string; readonly name: string; readonly text: string }> = {
  avance: { sign: '➤', get name() { return L('Atacar', 'Attack'); }, get text() { return L('Se acerca al alcance de sus armas y dispara a lo que tenga más cerca.', 'Closes to weapon range and fires at the nearest target.'); } },
  distancia: { sign: '↔', get name() { return L('Mantener la distancia', 'Keep distance'); }, get text() { return L('Se queda en el límite de su alcance y recula si se le echan encima: los macrocañones enemigos fallan más de lejos.', 'Holds at the edge of its range and backs off if rushed: enemy macrocannons miss more at long range.'); } },
  quemarropa: { sign: '⚡', get name() { return L('A quemarropa', 'Point blank'); }, get text() { return L('Se lanza al cuerpo a cuerpo: +25 % de daño cinético y de energía a corta distancia, pero lo recibe todo.', 'Dives into close quarters: +25% kinetic and energy damage at short range, but takes everything.'); } },
  abordar: { sign: '⚔', get name() { return L('Asaltar con infantería de choque', 'Board with shock troops'); }, get text() { return L('Lanza lanchas de abordaje con las escuadras de la flota. Solo entran si los escudos del blanco han caído (con garfios piratas o cápsulas de abordaje, siempre). Una nave tomada lucha de tu lado.', 'Launches boarding craft with the fleet’s squads. They only get in once the target’s shields are down (always with pirate grapples or boarding pods). A captured ship fights for you.'); } },
  escolta: { sign: '🛡', get name() { return L('Escoltar a los civiles', 'Escort civilians'); }, get text() { return L('Se interpone entre el enemigo y tus cargueros, colonos y científicas.', 'Places itself between the enemy and your freighters, colony and science ships.'); } },
  concentrar: { sign: '◎', get name() { return L('Fuego concentrado', 'Focus fire'); }, get text() { return L('Todas las naves con esta orden disparan al mismo blanco, el más tocado.', 'Every ship with this order fires at the same, most damaged target.'); } },
  escudos: { sign: '🔰', get name() { return L('Escudos al máximo', 'Max shields'); }, get text() { return L('Desvía el reactor a los escudos: +35 % de escudo y recarga mucho más rápida, pero dispara más despacio.', 'Diverts the reactor to shields: +35% shields and much faster recharge, but slower fire.'); } },
};
/** Cómo pelea cada facción enemiga. */
// En un combate de igual a igual todos pelean como tú por defecto (el sabor está en sus cascos); orkos y piratas
// abordan desde su nave insignia, que es lo que cambia el panorama.
const DOCTRINA: Record<EnemyFac, (i: number) => Orden> = {
  imperio: () => 'avance',
  tau: () => 'avance',
  orkos: (i) => (i === 0 ? 'abordar' : 'avance'), // la insignia (la mayor) lanza los abordajes
  piratas: (i) => (i === 0 ? 'abordar' : 'avance'),
  defensa: () => 'avance',
};
/** Escuadras que lleva cada lancha de abordaje. */
const BOAT_TROOPS = 4;

// ───────── la simulación ─────────
export interface NavalSide {
  name: string;
  ships: { cls: string; hull: HullDef }[];
  mods?: Partial<Record<ModKind, number>>;
  rank?: number;
}
export interface NavalRecord {
  id: string;
  v?: 2 | 3; // motor «radar» (las antiguas no se pueden repetir: solo queda su parte)
  turn: number;
  where: string;
  seed: number;
  ours: {
    name: string;
    fid?: string; // id de la flota (para cambiarle las órdenes desde el visor)
    ships: Partial<Record<ShipCls, number>>;
    mods: Partial<Record<ModKind, number>>;
    rank: number;
    tech?: { hp: number; hit: number };
    tpl?: Partial<Record<string, string[]>>; // taller naval: huecos de cada clase
    hull?: number; // integridad de los cascos al empezar
    edge?: number; // tecnología xenos interceptada a esta facción
    orden?: Orden; // orden de toda la flota
    ordenes?: Partial<Record<ShipCls, Orden>>; // órdenes por clase
    troops?: number; // escuadras a bordo (para los abordajes)
    legion?: boolean; // lleva una legión: abordajes de élite
    garfios?: boolean; // garfios magnéticos piratas: las lanchas entran aunque haya escudos
  };
  theirs: { name: string; fac: EnemyFac; hulls: number[]; lvl?: number; doc?: string[]; rank?: number }; // doc: doctrinas de su facción (fase G) // lvl: nivel tecnológico enemigo (+10 % de casco cada uno)
  result?: NavalResult;
}
export interface Ent {
  id: number;
  side: 'P' | 'E';
  orig: 'P' | 'E'; // bando con que empezó (una nave abordada cambia de bando)
  name: string;
  cls: string;
  hull: HullDef;
  hp: number;
  maxHp: number;
  sh: number;
  maxSh: number;
  shOn: boolean; // generador de escudo activo
  shCd: number; // segundos para volver a levantarlos tras caer
  en: number; // reactor
  maxEn: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  ev: number;
  weapons: (Weapon & { t: number })[];
  orden: Orden;
  fighter?: boolean;
  boat?: { to: number; troops: number; elite: boolean; back?: boolean }; // back: rebotó en los escudos y vuelve a su nave
  parent?: number;
  hangar: number;
  launchT: number;
  boardCd: number;
  pods: boolean; // cápsulas de abordaje del taller
  crew: number; // defensa contra abordajes
  boarders?: { side: 'P' | 'E'; troops: number; elite: boolean; start: number; crew0: number };
  captured?: boolean;
  alive: boolean;
  fled: boolean;
  dmgK: number;
  agil: number; // veteranía: lo rápido que gira y corrige el rumbo
  flank?: number; // por qué lado abre el flanco (±1), según su puesto en su propia flota
  raider?: boolean; // enemigo incursor: pelea normal y lanza lanchas a los pecios que tenga a tiro
  h: number; // rumbo (radianes): de él depende qué armas apuntan (proa, costados, torretas)
  sq: number; // escuadras a bordo
  cap: number; // escuadras que caben
  evac?: number; // segundo en que el capitán ordenó abandonar la nave
  podT?: number; // próxima cápsula
  pod?: { to: number; troops: number; drift?: boolean }; // cápsula de salvamento
}
export interface Shot {
  t: number;
  from: number;
  to: number;
  kind: WKind;
  hit: boolean;
  icpt?: boolean; // torpedo derribado por la defensa de punto
  fx: number;
  fy: number;
  tx: number;
  ty: number;
  dur: number;
}
export type EvKind = 'shUp' | 'shDown' | 'launch' | 'board' | 'bounce' | 'capture' | 'repel' | 'boom' | 'intercept' | 'abandon' | 'rescue';
export interface NavalEv {
  t: number;
  k: EvKind;
  id: number; // nave afectada
  by?: number; // quien lo causa
  side?: 'P' | 'E'; // bando que gana la nave (capturas)
  x: number;
  y: number;
}
export interface FrameEnt {
  id: number;
  x: number;
  y: number;
  hp: number;
  sh: number;
  alive: boolean;
  fled: boolean;
  side: 'P' | 'E';
  on: boolean; // escudo activo
  b: number; // abordaje en curso: progreso 0..1 (−1 si no)
  a: number; // rumbo (grados)
}
export interface Frame {
  t: number;
  e: FrameEnt[];
}
export interface NavalResult {
  winner: 'P' | 'E' | null;
  lostP: Record<string, number>; // tus naves perdidas (destruidas o abordadas) por clase
  killedE: number; // fuerza enemiga destruida o capturada
  fled: number; // civiles que escaparon
  survivorsE: number;
  captured?: number; // naves enemigas tomadas al abordaje
  capturedStr?: number;
  taken?: { name: string; str: number; mobile: boolean }[]; // las capturadas que siguen a flote al acabar
  troopsLost?: number; // escuadras perdidas (abordajes y naves que estallaron con gente dentro)
  rescued?: number; // escuadras recogidas de las cápsulas a la deriva al acabar
}
const DT = 0.1;
const MAX_T = 150;
const SPEED = { cinetico: 520, misil: 230, riel: 2600, lanza: 0, caza: 0 } as const;
/** Más lento: cada disparo hace menos y la batalla dura más (para ver morir a los capitanes). */
const DMG = 0.7;
/** Por dónde dispara cada arma: torpedos por la proa, macrocañones y riel en andanada por los costados, lanzas en
 *  torretas giratorias (todas direcciones). Los costados llevan más cañones: sus andanadas pegan más. */
export type Arco = 'proa' | 'costado' | 'torreta';
export const ARCO: Record<WKind, Arco> = { misil: 'proa', cinetico: 'costado', riel: 'costado', lanza: 'torreta', caza: 'torreta' };
const BROADSIDE = 1.4;
const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** ¿El blanco está en el arco de esta arma? (rel: ángulo del blanco respecto a la proa) */
function enArco(arco: Arco, rel: number): boolean {
  const a = Math.abs(wrapA(rel));
  if (arco === 'proa') return a < 0.62;
  if (arco === 'costado') return Math.abs(a - Math.PI / 2) < 0.8;
  return true;
}
/** Peso de escuadras que lleva cada casco (los de asalto, el triple). */
const troopW = (cls: string, h: HullDef) => h.size * (cls === 'crucero' || cls === 'barcaza' || cls === 'lanzadera' ? 3 : 1);

function build(rec: NavalRecord): Ent[] {
  const ents: Ent[] = [];
  const m = rec.ours.mods;
  const rk = rec.ours.rank;
  const vP = vetBonus(rk);
  const vE = vetBonus(rec.theirs.rank ?? 0);
  let id = 0;
  const ours = Object.entries(rec.ours.ships).flatMap(([c, n]) => Array.from({ length: n ?? 0 }, () => c as ShipCls));
  ours.forEach((c, i) => {
    const slots = rec.ours.tpl?.[c];
    const h = slots || rec.ours.hull !== undefined ? applyTpl(HULLS[c], slots, rec.ours.hull ?? 100) : HULLS[c];
    const combat = !h.civil;
    const orden: Orden = h.civil ? 'avance' : (rec.ours.ordenes?.[c] ?? rec.ours.orden ?? 'avance');
    const slow = (orden === 'escudos' ? 1.2 : 1) / vP.rate;
    const ws: (Weapon & { t: number })[] = h.weapons.map((w) => ({
      ...w,
      cd: w.cd * slow,
      dmg: w.dmg * (w.kind === 'misil' ? 1 + 0.3 * (m.misiles ?? 0) : 1) * (rec.ours.edge ?? 1) * (ARCO[w.kind] === 'costado' ? BROADSIDE : 1),
      t: 0.5 + (i % 5) * 0.3,
    }));
    if (combat && (m.riel ?? 0) > 0 && h.str >= 2) ws.push({ kind: 'riel', dmg: 8 * (m.riel ?? 0) * BROADSIDE, range: 400, cd: 4 * slow, t: 1 + (i % 3) });
    const sh = h.shield * (1 + 0.25 * (m.escudos ?? 0)) * (orden === 'escudos' ? 1.35 : 1);
    const hp = h.hp * (1 + (rec.ours.tech?.hp ?? 0) / 100);
    const en = (20 + h.energy * 6) * (1 + 0.3 * (m.reactor ?? 0));
    ents.push({
      id: id++,
      side: 'P',
      orig: 'P',
      name: h.name,
      cls: c,
      hull: h,
      hp,
      maxHp: hp,
      sh: 0,
      maxSh: sh,
      shOn: sh > 0,
      shCd: 0,
      en,
      maxEn: en,
      x: -440 - (h.civil ? 90 : 0) - (i % 3) * 28,
      y: ((i % 7) - 3) * 60 + (i > 6 ? 22 : 0),
      vx: 0,
      vy: 0,
      speed: h.speed * (1 + 0.25 * (m.postquemadores ?? 0)) * vP.speed,
      agil: vP.agil,
      flank: (i % 2) * 2 - 1,
      h: 0,
      sq: 0,
      cap: troopW(c, h),
      ev: 0.06 * (m.postquemadores ?? 0) + (h.size <= 7 ? 0.08 : 0),
      weapons: ws,
      orden,
      hangar: h.hangar ?? 0,
      launchT: 2,
      boardCd: 2 + (i % 4) * 0.7,
      pods: !!slots?.includes('abordaje'),
      crew: h.size ** 1.25 * 0.6 * (1 + 0.1 * rk) + (rec.ours.legion && !h.civil ? 4 : 0),
      alive: true,
      fled: false,
      dmgK: 1,
    });
  });
  // las escuadras de la flota van repartidas entre sus naves (más en las de asalto)
  const wsum = ents.reduce((a, e) => a + e.cap, 0);
  for (const e of ents) e.sq = wsum ? ((rec.ours.troops ?? 0) * e.cap) / wsum : 0;
  for (const e of ents) e.cap = Math.max(2, (e.cap / Math.max(1, wsum)) * Math.max(6, (rec.ours.troops ?? 0) * 1.6));
  const pool = ENEMY_HULLS[rec.theirs.fac];
  const dn = (k: string) => (rec.theirs.doc ?? []).filter((x) => x === k).length;
  rec.theirs.hulls.forEach((hi, i) => {
    const h = pool[hi];
    const hp = h.hp * (1 + 0.1 * (rec.theirs.lvl ?? 0) + 0.15 * dn('blindaje'));
    const sh = h.shield * (1 + 0.3 * dn('escudos'));
    const en = 20 + h.energy * 6;
    ents.push({
      id: id++,
      side: 'E',
      orig: 'E',
      name: h.name,
      cls: h.name,
      hull: h,
      hp,
      maxHp: hp,
      sh: 0,
      maxSh: sh,
      shOn: sh > 0,
      shCd: 0,
      en,
      maxEn: en,
      x: 440 + (i % 3) * 28,
      y: -(((i % 7) - 3) * 60 + (i > 6 ? 22 : 0)), // reflejo exacto de tu formación (giro de 180°): nadie empieza con ventaja
      vx: 0,
      vy: 0,
      speed: h.speed * vE.speed,
      agil: vE.agil,
      flank: (i % 2) * 2 - 1,
      h: Math.PI,
      sq: DOCTRINA[rec.theirs.fac](i) === 'abordar' ? h.str * 1.5 : 0,
      cap: h.size,
      ev: (h.size <= 7 ? 0.08 : 0) + 0.06 * dn('sigilo'),
      weapons: h.weapons.map((w) => ({ ...w, cd: w.cd / vE.rate, dmg: w.dmg * (1 + 0.15 * dn('artilleria')) * (ARCO[w.kind] === 'costado' ? BROADSIDE : 1), t: 0.5 + (i % 5) * 0.3 })),
      orden: DOCTRINA[rec.theirs.fac](i) === 'abordar' ? 'avance' : DOCTRINA[rec.theirs.fac](i),
      raider: DOCTRINA[rec.theirs.fac](i) === 'abordar',
      hangar: h.hangar ?? 0,
      launchT: 2,
      boardCd: 2 + (i % 4) * 0.7,
      pods: false,
      crew: h.size ** 1.25 * 0.6 * (1 + 0.1 * (rec.theirs.rank ?? 0) + 0.05 * (rec.theirs.lvl ?? 0)),
      alive: true,
      fled: false,
      dmgK: 1,
    });
  });
  return ents;
}

/** Simula la batalla entera. Con `record` guarda fotogramas, disparos y sucesos para el visor. */
export function simulate(rec: NavalRecord, record = false): { result: NavalResult; frames: Frame[]; shots: Shot[]; evs: NavalEv[]; ents: Ent[] } {
  const r = rng(rec.seed);
  const ents = build(rec);
  const shots: Shot[] = [];
  const evs: NavalEv[] = [];
  const frames: Frame[] = [];
  const pending: { at: number; to: number; dmg: number; kind: WKind; from: number }[] = [];
  let nextId = ents.length;
  const elite = { P: !!rec.ours.legion, E: rec.theirs.fac === 'orkos' };
  const ev = (k: EvKind, e: Ent, extra: Partial<NavalEv> = {}) => record && evs.push({ t: Math.round(t * 10) / 10, k, id: e.id, x: Math.round(e.x), y: Math.round(e.y), ...extra });
  const live = (s: 'P' | 'E') => ents.filter((e) => e.side === s && e.alive && !e.fled);
  const armed = (s: 'P' | 'E') => live(s).some((e) => e.weapons.length && !e.boat);
  const big = (e: Ent) => !e.fighter && !e.boat && !e.pod;
  const snap = (tt: number) =>
    frames.push({
      t: Math.round(tt * 100) / 100,
      e: ents.map((e) => ({
        id: e.id,
        x: Math.round(e.x),
        y: Math.round(e.y),
        hp: Math.round(e.hp),
        sh: Math.round(e.sh),
        alive: e.alive,
        fled: e.fled,
        side: e.side,
        on: e.shOn,
        b: e.boarders ? Math.min(0.99, Math.max(0, 1 - e.crew / Math.max(0.1, e.boarders.crew0))) : -1,
        a: Math.round((e.h * 180) / Math.PI),
      })),
    });
  const kill = (to: Ent, by?: number) => {
    to.hp = 0;
    to.alive = false;
    if (big(to)) ev('boom', to, { by });
  };
  const damage = (to: Ent, dmg: number, kind: WKind, by: number) => {
    if (!to.alive) return;
    let d = dmg * DMG;
    if (kind !== 'riel' && to.sh > 0) {
      // los escudos se comen lo que pueden: las lanzas les hacen un 60 % más; los torpedos se cuelan en parte
      const mult = kind === 'lanza' ? 1.6 : 1;
      const toShield = (kind === 'misil' ? d * 0.7 : d) * mult;
      const absorbed = Math.min(to.sh, toShield);
      to.sh -= absorbed;
      d -= absorbed / mult;
      if (to.sh <= 0.01) {
        to.sh = 0;
        to.shOn = false;
        to.shCd = to.orden === 'escudos' ? 2.5 : 5;
        ev('shDown', to, { by });
      }
    }
    to.hp -= Math.max(0, d);
    if (to.hp <= 0) kill(to, by);
  };
  // fuego concentrado: el blanco común de cada bando (se revisa cada segundo)
  const focus: Record<'P' | 'E', number> = { P: -1, E: -1 };
  let t = 0;
  if (record) snap(0);
  for (const e of ents) if (e.shOn) ev('shUp', e);
  for (let step = 0; t < MAX_T; step++) {
    t = step * DT;
    // termina cuando a un bando no le quedan naves grandes (los cazas sueltos no sostienen la batalla, de ningún lado)
    if (!live('E').some((e) => big(e)) || !live('P').some((e) => big(e))) break;
    // proyectiles que llegan
    for (let i = pending.length - 1; i >= 0; i--)
      if (pending[i].at <= t) {
        const p = pending[i];
        pending.splice(i, 1);
        const to = ents[p.to];
        if (!to?.alive) continue;
        damage(to, p.dmg, p.kind, p.from);
      }
    if (step % 10 === 0)
      for (const s of ['P', 'E'] as const) {
        const foes = live(s === 'P' ? 'E' : 'P').filter(big);
        const mine = live(s).filter(big);
        if (!foes.length || !mine.length) continue;
        const cx = mine.reduce((a, e) => a + e.x, 0) / mine.length;
        const cy = mine.reduce((a, e) => a + e.y, 0) / mine.length;
        const score = (f: Ent) => (f.hp + f.sh) / Math.max(1, f.maxHp + f.maxSh) + Math.hypot(f.x - cx, f.y - cy) / 900 + (f.boarders?.side === s ? 9 : 0);
        focus[s] = foes.reduce((a, f) => (score(f) < score(a) ? f : a)).id;
      }
    // un paso empiezan unos y el siguiente los otros: ningún bando dispara siempre primero
    for (const e of step % 2 ? [...ents].reverse() : [...ents]) {
      if (!e.alive || e.fled) continue;
      const enemy = e.side === 'P' ? 'E' : 'P';
      // reactor y escudos
      e.en = Math.min(e.maxEn, e.en + e.maxEn * 0.08 * DT);
      if (e.maxSh) {
        if (!e.shOn) {
          e.shCd -= DT;
          if (e.shCd <= 0 && !e.boarders) {
            e.shOn = true;
            ev('shUp', e);
          }
        } else if (e.sh < e.maxSh) {
          const first = t < 3; // al empezar se levantan deprisa
          const rate = first ? 0.35 : (0.04 + 0.01 * (e.side === 'P' ? (rec.ours.mods.escudos ?? 0) : 0)) * (e.orden === 'escudos' ? 2.5 : 1);
          const add = Math.min(e.maxSh - e.sh, e.maxSh * rate * DT);
          const cost = first ? 0 : add * 0.15;
          if (e.en >= cost) {
            e.sh += add;
            e.en -= cost;
          }
        }
      }
      // cápsulas de salvamento: van a una nave propia con sitio o se quedan a la deriva hasta que acabe la batalla
      if (e.pod) {
        let to = e.pod.drift ? undefined : ents[e.pod.to];
        if (!e.pod.drift && (!to?.alive || to.side !== e.side || to.evac !== undefined)) {
          const dock = live(e.side).filter((x) => big(x) && x.evac === undefined && x.sq + e.pod!.troops <= x.cap);
          to = dock.sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))[0];
          if (to) e.pod.to = to.id;
          else e.pod.drift = true;
        }
        if (e.pod.drift || !to) {
          e.x += e.vx * DT;
          e.y += e.vy * DT;
          e.vx *= 0.985;
          e.vy *= 0.985;
          continue;
        }
        const d = Math.hypot(to.x - e.x, to.y - e.y);
        if (d < to.hull.size + 3) {
          to.sq += e.pod.troops;
          e.alive = false;
          if (e.pod.troops > 0) ev('rescue', to, { by: e.id });
          continue;
        }
        e.x += ((to.x - e.x) / d) * e.speed * DT;
        e.y += ((to.y - e.y) / d) * e.speed * DT;
        continue;
      }
      // a punto de estallar: el capitán ordena abandonar la nave; las cápsulas salen mientras haya tiempo
      if (big(e) && !e.hull.civil && e.evac === undefined && e.hp <= e.maxHp * 0.22 && !e.boarders) {
        e.evac = t;
        e.podT = t + 0.8; // lo que tardan en llegar a las cápsulas
        ev('abandon', e);
      }
      if (e.evac !== undefined && t >= (e.podT ?? 0) && (e.sq > 0.05 || t - e.evac < 3)) {
        e.podT = t + 0.7;
        const n = Math.min(1.5, e.sq);
        e.sq -= n;
        const dock = live(e.side).filter((x) => big(x) && x !== e && x.evac === undefined && x.sq + n <= x.cap);
        const to = dock.sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))[0];
        const ang = e.h + Math.PI + (r() - 0.5) * 2.4;
        const ph: HullDef = { get name() { return L('Cápsula de salvamento', 'Escape pod'); }, hp: 3, shield: 0, energy: 0, speed: 70, size: 2, weapons: [], str: 0 };
        ents.push({ id: nextId++, side: e.side, orig: e.side, name: ph.name, cls: 'capsula', hull: ph, hp: 3, maxHp: 3, sh: 0, maxSh: 0, shOn: false, shCd: 0, en: 0, maxEn: 0, x: e.x, y: e.y, vx: Math.cos(ang) * 40, vy: Math.sin(ang) * 40, speed: 70, ev: 0.5, weapons: [], orden: 'avance', pod: { to: to?.id ?? -1, troops: n, drift: !to }, parent: e.id, hangar: 0, launchT: 0, boardCd: 0, pods: false, crew: 0, alive: true, fled: false, dmgK: 1, agil: 1, h: ang, sq: 0, cap: 0 });
      }
      // lanchas de abordaje: vuelan hacia su blanco (o vuelven a su nave si rebotaron en los escudos)
      if (e.boat) {
        const home = ents[e.parent ?? -1];
        if (e.boat.back) {
          if (!home?.alive || home.side !== e.side) {
            kill(e);
            continue;
          }
          const d = Math.hypot(home.x - e.x, home.y - e.y);
          if (d < home.hull.size + 4) {
            home.sq += e.boat.troops;
            e.alive = false;
            continue;
          }
          e.x += ((home.x - e.x) / d) * e.speed * DT;
          e.y += ((home.y - e.y) / d) * e.speed * DT;
          continue;
        }
        const to = ents[e.boat.to];
        if (!to?.alive || to.side === e.side) {
          e.boat.back = true;
          continue;
        }
        const d = Math.hypot(to.x - e.x, to.y - e.y);
        if (d < to.hull.size + 4) {
          const garfio = e.side === 'P' && (rec.ours.garfios || home?.pods);
          if (to.sh > to.maxSh * 0.25 && !garfio) {
            ev('bounce', to, { by: e.id });
            e.boat.back = true;
            continue;
          }
          if (to.boarders && to.boarders.side === e.side) to.boarders.troops += e.boat.troops;
          else if (!to.boarders) {
            to.boarders = { side: e.side, troops: e.boat.troops, elite: e.boat.elite, start: t, crew0: to.crew };
            to.shOn = false;
            to.sh = 0;
            ev('board', to, { by: e.parent });
          }
          e.alive = false; // la lancha se queda dentro (no cuenta como baja)
          continue;
        }
        e.x += ((to.x - e.x) / d) * e.speed * DT;
        e.y += ((to.y - e.y) / d) * e.speed * DT;
        continue;
      }
      // combate a bordo
      if (e.boarders) {
        const b = e.boarders;
        const atk = b.troops * (b.elite ? 1.5 : 1);
        e.crew -= atk * 0.3 * DT * (0.6 + r() * 0.8);
        const lost = Math.min(b.troops, Math.max(0, e.crew) * 0.065 * DT * (0.6 + r() * 0.8));
        b.troops -= lost;
        if (e.crew <= 0 && b.side === 'E' && e.orig === 'P') {
          // el enemigo saquea la nave y la deja a la deriva: la pierdes, pero no pelea para ellos
          e.boarders = undefined;
          ev('capture', e, { side: 'E' });
          e.alive = false;
          continue;
        }
        if (e.crew <= 0) {
          e.side = b.side;
          e.captured = e.side !== e.orig;
          e.crew = b.troops * 1.5 + 1;
          e.sq = b.troops; // los supervivientes se quedan a bordo como dotación de presa
          e.cap = Math.max(e.cap, e.hull.size * 0.4);
          e.boarders = undefined;
          e.orden = 'avance';
          // destrozada por dentro y con una dotación de presa: medio casco y armas a medio gas
          e.hp = Math.min(e.hp, e.maxHp * 0.5);
          for (const w of e.weapons) w.dmg *= 0.55;
          e.shCd = 3;
          ev('capture', e, { side: e.side });
          continue;
        }
        if (b.troops <= 0.05) {
          e.boarders = undefined;
          e.shCd = 2;
          ev('repel', e);
        }
      }
      const foes = live(enemy).filter((f) => !f.pod);
      // los civiles huyen hacia su borde
      if (e.hull.civil) {
        e.x += (e.orig === 'P' ? -1 : 1) * e.speed * DT;
        e.y += Math.sin(t * 0.7 + e.id) * 6 * DT;
        if (Math.abs(e.x) > 760) e.fled = true;
        continue;
      }
      if (!foes.length) continue;
      // blanco
      let tgt: Ent | null = null;
      let bd = Infinity;
      const pickFrom = (list: Ent[], ox: number, oy: number) => {
        for (const f of list) {
          // una nave que tus escuadras están tomando solo se elige si no queda otra (y entonces no se le dispara)
          const d = (f.x - ox) ** 2 + (f.y - oy) ** 2 + ((f.fighter || f.boat) && !e.fighter ? 40000 : 0) + (f.boarders?.side === e.side ? 4e6 : 0);
          if (d < bd) {
            bd = d;
            tgt = f;
          }
        }
      };
      const civ = live(e.side).filter((x) => x.hull.civil);
      const abordar = e.orden === 'abordar' && e.sq >= 1 && !e.fighter && e.evac === undefined;
      const asalto = (abordar || (e.raider && e.sq >= 1 && e.evac === undefined)) && !e.fighter;
      const fc = focus[e.side] >= 0 ? ents[focus[e.side]] : undefined;
      if (e.orden === 'concentrar' && fc?.alive && !fc.fled && fc.side === enemy && fc.boarders?.side !== e.side) tgt = fc;
      else if (e.orden === 'escolta' && civ.length) pickFrom(foes, civ.reduce((a, x) => a + x.x, 0) / civ.length, civ.reduce((a, x) => a + x.y, 0) / civ.length);
      else if (abordar) {
        // presa: la que de verdad se puede tomar (dotación pequeña para las escuadras que lleva, tocada, cerca);
        // si ya hay escuadras propias dentro, refuerzos
        const score = (f: Ent) =>
          Math.hypot(f.x - e.x, f.y - e.y) / 120 + (f.crew / (e.sq * 1.5 + 1)) * 2.5 - (1 - f.hp / f.maxHp) * 2 - (f.boarders?.side === e.side ? 3 : 0);
        const cands = foes.filter(big);
        if (cands.length) tgt = cands.reduce((a2, f) => (score(f) < score(a2) ? f : a2));
      }
      if (!tgt) pickFrom(foes, e.x, e.y);
      if (!tgt) continue;
      tgt = tgt as Ent;
      const dist = Math.hypot(tgt.x - e.x, tgt.y - e.y);
      // a qué distancia quiere pelear: la de sus andanadas (si no tiene, la de sus otras armas)
      const side_ = e.weapons.filter((w) => ARCO[w.kind] === 'costado').map((w) => w.range);
      const all_ = e.weapons.map((w) => w.range);
      const rs = side_.length ? side_ : all_.length ? all_ : [150];
      let want = e.fighter ? 25 : Math.min(...rs) * 0.8;
      if (e.orden === 'distancia') want = Math.max(...rs) * 0.95;
      else if (e.orden === 'quemarropa') want = 55;
      else if (abordar) want = 120;
      if (e.speed > 0 && e.fighter) {
        // los cazas persiguen como siempre
        const dx = (tgt.x - e.x) / (dist || 1);
        const dy = (tgt.y - e.y) / (dist || 1);
        const go = dist > want ? 1 : -0.3;
        const sd = (e.flank ?? 1) * 0.55;
        const turn = Math.min(0.45, 0.12 * e.agil);
        e.vx += ((dx * go - dy * sd) * e.speed - e.vx) * turn;
        e.vy += ((dy * go + dx * sd) * e.speed - e.vy) * turn;
        e.h = Math.atan2(e.vy, e.vx);
        e.x += e.vx * DT;
        e.y += e.vy * DT;
      } else if (e.speed > 0) {
        // naves grandes: se acercan de proa (torpedos) y, a su distancia, se ponen de costado para soltar la andanada
        const brg = Math.atan2(tgt.y - e.y, tgt.x - e.x);
        const fl = e.flank ?? 1;
        let des: number;
        let thr = 1;
        if (e.orden === 'escolta' && civ.length) {
          const cx = civ.reduce((a2, x) => a2 + x.x, 0) / civ.length;
          const cy = civ.reduce((a2, x) => a2 + x.y, 0) / civ.length;
          const gx = cx + (tgt.x - cx) * 0.35 - e.x;
          const gy = cy + (tgt.y - cy) * 0.35 - e.y;
          const gd = Math.hypot(gx, gy);
          des = gd > 25 ? Math.atan2(gy, gx) : brg + (fl * Math.PI) / 2;
          thr = gd > 25 ? 1 : 0.4;
        } else if (!side_.length || dist > want * 1.25) des = brg;
        else {
          // órbita de costado, corrigiendo la distancia (se abre si está muy cerca, se cierra si está lejos)
          const err = Math.max(-0.6, Math.min(0.6, (dist - want) / Math.max(40, want)));
          des = brg + fl * (Math.PI / 2 - err * 1.1);
          thr = 0.6;
        }
        const turnRate = Math.max(0.35, Math.min(1.5, 2.1 - e.hull.size * 0.09)) * e.agil;
        const dh = wrapA(des - e.h);
        e.h = wrapA(e.h + Math.max(-turnRate * DT, Math.min(turnRate * DT, dh)));
        const v = e.speed * thr;
        e.vx += (Math.cos(e.h) * v - e.vx) * 0.25;
        e.vy += (Math.sin(e.h) * v - e.vy) * 0.25;
        e.x += e.vx * DT;
        e.y += e.vy * DT;
      } else e.h = Math.atan2(tgt.y - e.y, tgt.x - e.x) + (e.flank ?? 1) * (Math.PI / 2); // plataformas: de costado al blanco
      e.y = Math.max(-340, Math.min(340, e.y));
      e.x = Math.max(-780, Math.min(780, e.x));
      // lanchas de abordaje
      e.boardCd -= DT;
      const garfioYa = e.side === 'P' && (rec.ours.garfios || e.pods);
      // el enemigo solo aborda naves ya destrozadas (remata pecios): así un combate igualado sigue igualado
      const presa = e.side === 'P' || tgt.hp <= tgt.maxHp * 0.4;
      if (asalto && presa && big(tgt) && dist < 280 && e.boardCd <= 0 && (garfioYa || tgt.sh <= tgt.maxSh * 0.4 || tgt.boarders?.side === e.side)) {
        const n = Math.min(BOAT_TROOPS, Math.floor(e.sq));
        e.sq -= n;
        e.boardCd = e.pods ? 3.5 : 5;
        const bh: HullDef = { get name() { return L('Lancha de abordaje', 'Boarding craft'); }, hp: 8, shield: 0, energy: 0, speed: 150, size: 3, weapons: [], str: 0 };
        ents.push({ id: nextId++, side: e.side, orig: e.side, name: bh.name, cls: 'lancha', hull: bh, hp: 8, maxHp: 8, sh: 0, maxSh: 0, shOn: false, shCd: 0, en: 0, maxEn: 0, x: e.x, y: e.y, vx: 0, vy: 0, speed: 150, ev: 0.35, weapons: [], orden: 'avance', boat: { to: tgt.id, troops: n, elite: elite[e.side] }, parent: e.id, hangar: 0, launchT: 0, boardCd: 0, pods: false, crew: 0, alive: true, fled: false, dmgK: 1, agil: 2, flank: e.flank, h: e.h, sq: 0, cap: 0 });
        ev('launch', e, { by: tgt.id });
      }
      // hangar: lanza cazas
      if (e.hangar > 0 && t >= e.launchT) {
        e.hangar -= 1;
        e.launchT = t + 1.5;
        const fh: HullDef = { get name() { return L('Caza', 'Fighter'); }, hp: 7, shield: 0, energy: 0, speed: 120, size: 3, weapons: [{ kind: 'caza', dmg: 1.6, range: 40, cd: 0.6 }], str: 0 };
        ents.push({ id: nextId++, side: e.side, orig: e.side, name: fh.name, cls: 'caza', hull: fh, hp: 7, maxHp: 7, sh: 0, maxSh: 0, shOn: false, shCd: 0, en: 0, maxEn: 0, x: e.x, y: e.y, vx: 0, vy: 0, speed: 120, ev: 0.3, weapons: fh.weapons.map((w) => ({ ...w, t: 0.3 })), orden: 'avance', fighter: true, parent: e.id, hangar: 0, launchT: 0, boardCd: 0, pods: false, crew: 0, alive: true, fled: false, dmgK: 1, agil: e.agil, flank: (e.hangar % 2) * 2 - 1, h: e.h, sq: 0, cap: 0 });
      }
      // armas (a bordo hay tiros por los pasillos: disparan más despacio)
      const chaos = e.boarders ? 1.5 : 1;
      // FUEGO PROHIBIDO: nadie dispara a una nave en la que luchan sus propias escuadras. Cada arma dispara al blanco
      // si lo tiene en su arco; si no, al enemigo más cercano que sí tenga en su arco y a tiro.
      const ok = (f: Ent) => f.alive && f.boarders?.side !== e.side;
      const near = foes.filter(ok).map((f) => ({ f, d: Math.hypot(f.x - e.x, f.y - e.y) })).sort((a2, b2) => a2.d - b2.d);
      for (const w of e.weapons) {
        w.t -= DT;
        if (w.t > 0) continue;
        const arco = e.fighter ? 'torreta' : ARCO[w.kind];
        const fits = (f: Ent, d: number) => d <= w.range && enArco(arco, Math.atan2(f.y - e.y, f.x - e.x) - e.h);
        let wt: Ent | undefined;
        let dist = 0;
        if (ok(tgt) && fits(tgt, Math.hypot(tgt.x - e.x, tgt.y - e.y))) ((wt = tgt), (dist = Math.hypot(tgt.x - e.x, tgt.y - e.y)));
        else {
          const c = near.find((x) => (x.f.fighter || x.f.boat ? !!e.fighter || w.kind === 'lanza' : true) && fits(x.f, x.d));
          if (c) ((wt = c.f), (dist = c.d));
        }
        if (!wt) {
          w.t = 0;
          continue;
        }
        const tgt2 = wt;
        if (w.kind === 'lanza') {
          if (e.en < 3) continue;
          e.en -= 3;
        }
        w.t = w.cd * chaos * (0.9 + r() * 0.2);
        const far = w.kind === 'cinetico' ? (dist / w.range) * 0.3 : w.kind === 'misil' ? 0 : (dist / w.range) * 0.12;
        const hit = r() < Math.max(0.15, 0.8 + (e.side === 'P' ? (rec.ours.tech?.hit ?? 0) / 100 : 0) - tgt2.ev - far);
        const close = e.orden === 'quemarropa' && dist < 140 && (w.kind === 'cinetico' || w.kind === 'lanza') ? 1.25 : 1;
        const dmg = w.dmg * close;
        const v = SPEED[w.kind];
        const dur = v ? dist / v : 0.25;
        // defensa de punto: los torpedos pueden caer antes de llegar
        const icpt = w.kind === 'misil' && hit && r() < 0.12 + (tgt2.hull.size >= 13 ? 0.15 : 0) + (tgt2.orden === 'escudos' ? 0.05 : 0);
        if (record) shots.push({ t: Math.round(t * 100) / 100, from: e.id, to: tgt2.id, kind: w.kind, hit, ...(icpt ? { icpt } : {}), fx: Math.round(e.x), fy: Math.round(e.y), tx: Math.round(tgt2.x), ty: Math.round(tgt2.y), dur: Math.round(dur * 100) / 100 });
        if (icpt) {
          if (record) evs.push({ t: Math.round((t + dur * 0.8) * 10) / 10, k: 'intercept', id: tgt2.id, by: e.id, x: Math.round(e.x + (tgt2.x - e.x) * 0.8), y: Math.round(e.y + (tgt2.y - e.y) * 0.8) });
          continue;
        }
        if (!hit) continue;
        if (v && w.kind !== 'riel') pending.push({ at: t + dur, to: tgt2.id, dmg, kind: w.kind, from: e.id });
        else damage(tgt2, dmg, w.kind, e.id);
      }
    }
    if (record && step % 2 === 1) snap(t);
  }
  if (record) snap(t + DT);
  const origP = ents.filter((e) => e.orig === 'P' && big(e));
  const origE = ents.filter((e) => e.orig === 'E' && big(e));
  const pAlive = ents.filter((e) => e.side === 'P' && big(e) && e.alive && !e.hull.civil);
  const eAlive = ents.filter((e) => e.side === 'E' && big(e) && e.alive);
  let winner: NavalResult['winner'] = null;
  if (!eAlive.length) winner = 'P';
  else if (!pAlive.length) winner = 'E';
  else {
    // tiempo agotado: se retira quien ha perdido más
    const frac = (s: 'P' | 'E') => {
      const l = ents.filter((e) => e.orig === s && big(e));
      return l.reduce((a, e) => a + (e.alive && e.side === s ? e.hp : 0), 0) / Math.max(1, l.reduce((a, e) => a + e.maxHp, 0));
    };
    winner = frac('P') >= frac('E') ? 'P' : 'E';
  }
  // escuadras: siguen vivas las de tus naves a flote (y las capturadas); si ganas, recoges las cápsulas a la deriva y
  // las lanchas en vuelo. Las que estaban a bordo de una nave que estalló, o abordando cuando acabó, se pierden.
  const aboard = ents.filter((e) => e.alive && e.side === 'P' && big(e)).reduce((a, e) => a + e.sq, 0);
  const floating = ents.filter((e) => e.alive && e.side === 'P' && (e.pod || e.boat)).reduce((a, e) => a + (e.pod?.troops ?? (e.boat?.back ? e.boat.troops : 0)), 0);
  const rescued = winner === 'P' ? ents.filter((e) => e.alive && e.side === 'P' && e.pod?.drift).reduce((a, e) => a + e.pod!.troops, 0) : 0;
  const troopsLostP = Math.max(0, (rec.ours.troops ?? 0) - aboard - (winner === 'P' ? floating : 0));
  const lostP: Record<string, number> = {};
  for (const e of origP) if (!e.alive || e.side !== 'P') lostP[e.cls] = (lostP[e.cls] ?? 0) + 1;
  const takenE = origE.filter((e) => e.side === 'P');
  const result: NavalResult = {
    winner,
    lostP,
    killedE: origE.filter((e) => !e.alive || e.side === 'P').reduce((a, e) => a + e.hull.str, 0),
    fled: origP.filter((e) => e.fled).length,
    survivorsE: origE.filter((e) => e.alive && e.side === 'E').length,
    ...(takenE.length ? { captured: takenE.length, capturedStr: takenE.reduce((a, e) => a + e.hull.str, 0) } : {}),
    ...(takenE.some((e) => e.alive) ? { taken: takenE.filter((e) => e.alive).map((e) => ({ name: e.name, str: e.hull.str, mobile: e.hull.speed > 0 })) } : {}),
    ...(troopsLostP >= 0.5 ? { troopsLost: Math.min(rec.ours.troops ?? 0, Math.round(troopsLostP)) } : {}),
    ...(rescued >= 0.5 ? { rescued: Math.round(rescued) } : {}),
  };
  return { result, frames, shots, evs, ents };
}
