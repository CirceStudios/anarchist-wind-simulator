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
import { PHENOMENA, PLANET_TYPES, rng, starLook, type Sys } from './gen';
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
  escolta?: boolean; // nave ligera: su sitio es la pantalla antiaérea de la flota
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
  corbeta: { get name() { return L('Corbeta', 'Corvette'); }, hp: 42, shield: 10, energy: 4, speed: 62, size: 7, weapons: [K(3, 150, 0.8), E(3, 220, 2), M(5)], escolta: true, str: 2 },
  destructor: { get name() { return L('Destructor', 'Destroyer'); }, hp: 105, shield: 25, energy: 6, speed: 46, size: 10, weapons: [K(4), M(7, 320, 3), M(7, 320, 3.4)], str: 3 },
  constructora: { get name() { return L('🔧 Nave de construcción', '🔧 Construction Ship'); }, hp: 40, shield: 4, energy: 2, speed: 40, size: 8, weapons: [], civil: true, str: 0 },
  colonia: { get name() { return L('Nave colonia', 'Colony Ship'); }, hp: 50, shield: 6, energy: 2, speed: 34, size: 9, weapons: [], civil: true, str: 0 },
  cientifica: { get name() { return L('Nave científica', 'Science Vessel'); }, hp: 35, shield: 18, energy: 4, speed: 50, size: 7, weapons: [], civil: true, str: 0 },
  fortaleza: { get name() { return L('Fortaleza móvil', 'Mobile Fortress'); }, hp: 420, shield: 140, energy: 16, speed: 26, size: 20, weapons: [K(6, 200), K(6, 200), K(6, 200), E(8, 300), E(8, 300, 2.5), M(10, 360), M(10, 360, 3.6)], hangar: 6, str: 18 },
  acorazado: { get name() { return L('Acorazado de la Anarquía', 'Anarchy Battleship'); }, hp: 520, shield: 170, energy: 18, speed: 28, size: 21, weapons: [K(7, 210), K(7, 210), K(7, 210), E(9, 310), E(9, 310, 2.5), M(11, 370), M(11, 370, 3.6)], hangar: 4, str: 22 },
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
    ...(base.escolta ? { escolta: true } : {}),
    str,
    ...extra,
  };
  Object.defineProperty(h, 'name', typeof name === 'function' ? { get: name, enumerable: true } : { value: name, enumerable: true });
  return h;
}
const H = () => HULLS;
/** K de cada casco (calibrado): [escolta, corbeta, destructor, fragata, fortaleza]. */
export const KCAL: Record<EnemyFac, number[]> = {
  imperio: [1.05, 1.07, 1, 1.05, 1],
  tau: [1, 0.86, 0.73, 1, 0.93],
  orkos: [0.93, 0.87, 1.07, 1, 1],
  piratas: [1.39, 1.21, 1.2],
  defensa: [0.93, 0.95, 1.02],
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
export type ModKind = 'postquemadores' | 'riel' | 'misiles' | 'escudos' | 'reactor' | 'defensa' | 'salto' | 'teleporte' | 'lanchas' | 'senuelos' | 'minas';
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
  defensa: {
    get name() { return L('Defensa de punto', 'Point Defence'); },
    sign: '✦',
    get text() { return L('Torretas automáticas: todas tus naves pueden tirar a cazas y lanchas (+10 % de puntería contra ellos por nivel) y derriban un 5 % más de torpedos por nivel.', 'Automated turrets: all your ships can fire at fighters and boarding craft (+10% accuracy against them per level) and shoot down 5% more torpedoes per level.'); },
    energy: 1,
    cost: { armas: 2, adamantium: 1 },
  },
  salto: {
    get name() { return L('Motores de salto rápido', 'Rapid Warp Drives'); },
    sign: '🌀',
    get text() { return L('El salto al hiperespacio de la retirada carga un 17 % más deprisa por nivel (a nivel 3, en la mitad de tiempo).', 'The warp jump for retreating charges 17% faster per level (at level 3, in half the time).'); },
    energy: 1,
    cost: { materia: 2, diamantes: 1 },
  },
  teleporte: {
    get name() { return L('Teleportarium', 'Teleportarium'); },
    sign: '✨',
    get text() { return L('Cada nave de asalto teletransporta 2 escuadras por nivel directamente a la presa (una vez por batalla), sin lancha que derribar.', 'Each assault ship teleports 2 squads per level straight into the prey (once per battle), with no craft to shoot down.'); },
    energy: 2,
    cost: { materia: 3, diamantes: 2 },
  },
  lanchas: {
    get name() { return L('Lanchas blindadas', 'Armoured Boarding Craft'); },
    sign: '🛶',
    get text() { return L('+6 de casco y +20 de velocidad por nivel para las lanchas de abordaje (se suma a las cápsulas del taller y a los garfios).', '+6 hull and +20 speed per level for boarding craft (stacks with workshop pods and grapples).'); },
    energy: 0,
    cost: { ceramita: 2, adamantium: 1 },
  },
  senuelos: {
    get name() { return L('Señuelos', 'Decoys'); },
    sign: '🎭',
    get text() { return L('2 señuelos por nivel junto a los planetas del campo de batalla: el enemigo los toma por naves y gasta fuego en ellos.', '2 decoys per level next to the battlefield’s planets: the enemy takes them for ships and wastes fire on them.'); },
    energy: 0,
    cost: { materia: 1, armas: 1 },
  },
  minas: {
    get name() { return L('Minador', 'Minelayer'); },
    sign: '💣',
    get text() { return L('Antes del choque, la flota siembra un campo de minas en el camino del enemigo (más grande y letal por nivel).', 'Before contact, the fleet sows a minefield in the enemy’s path (bigger and deadlier per level).'); },
    energy: 1,
    cost: { explosivos: 3, armas: 1 },
  },
  reactor: {
    get name() { return L('Reactor sobrealimentado', 'Overcharged Reactor'); },
    sign: '⚛',
    get text() { return L('+3 de energía por nave y nivel: alimenta los demás módulos.', '+3 power per ship and level: powers the other modules.'); },
    energy: 0,
    cost: { materia: 2, adamantium: 1 },
  },
};
export const MOD_ORDER: ModKind[] = ['reactor', 'escudos', 'misiles', 'riel', 'postquemadores', 'defensa', 'salto', 'teleporte', 'lanchas', 'senuelos', 'minas'];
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
export type Orden = 'avance' | 'distancia' | 'quemarropa' | 'abordar' | 'escolta' | 'concentrar' | 'escudos' | 'pantalla';
export const ORDEN_LIST: Orden[] = ['avance', 'pantalla', 'distancia', 'quemarropa', 'abordar', 'escolta', 'concentrar', 'escudos'];
export const ORDEN_INFO: Record<Orden, { sign: string; readonly name: string; readonly text: string }> = {
  avance: { sign: '➤', get name() { return L('Atacar', 'Attack'); }, get text() { return L('Se acerca al alcance de sus armas y dispara a lo que tenga más cerca.', 'Closes to weapon range and fires at the nearest target.'); } },
  distancia: { sign: '↔', get name() { return L('Mantener la distancia', 'Keep distance'); }, get text() { return L('Se queda en el límite de su alcance y recula si se le echan encima: los macrocañones enemigos fallan más de lejos.', 'Holds at the edge of its range and backs off if rushed: enemy macrocannons miss more at long range.'); } },
  quemarropa: { sign: '⚡', get name() { return L('A quemarropa', 'Point blank'); }, get text() { return L('Se lanza al cuerpo a cuerpo: +25 % de daño cinético y de energía a corta distancia, pero lo recibe todo.', 'Dives into close quarters: +25% kinetic and energy damage at short range, but takes everything.'); } },
  abordar: { sign: '⚔', get name() { return L('Asaltar con infantería de choque', 'Board with shock troops'); }, get text() { return L('Tus naves de asalto se coordinan y eligen una presa que puedan tomar entre todas, ya avanzada la batalla. Las lanchas atraviesan escudos pero se las puede derribar. Pocas escuadras dentro frenan su fuego; más, lo paran y paran sus motores; con la masa crítica, la batalla se detiene y se libra el asalto en el tablero.', 'Your assault ships coordinate and pick a prey they can take together, once the battle is under way. Boarding craft pierce shields but can be shot down. A few squads inside slow its fire; more stop its guns and engines; at critical mass the battle pauses and the assault is fought on the board.'); } },
  escolta: { sign: '🛡', get name() { return L('Escoltar a los civiles', 'Escort civilians'); }, get text() { return L('Se interpone entre el enemigo y tus cargueros, colonos y científicas.', 'Places itself between the enemy and your freighters, colony and science ships.'); } },
  concentrar: { sign: '◎', get name() { return L('Fuego concentrado', 'Focus fire'); }, get text() { return L('Todas las naves con esta orden disparan al mismo blanco, el más tocado.', 'Every ship with this order fires at the same, most damaged target.'); } },
  pantalla: { sign: '✦', get name() { return L('Cubrir la flota', 'Screen the fleet'); }, get text() { return L('Se pega a las naves grandes y derriba cazas, bombarderos y lanchas de abordaje antes de que lleguen. Es lo que hacen por defecto las corbetas (salvo las orkas, que se lanzan a lo loco).', 'Sticks to the capital ships and shoots down fighters, bombers and boarding craft before they arrive. Corvettes do this by default (except ork ones, which charge in).'); } },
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
/** Formación inicial de la flota. */
export type Formacion = 'pantalla' | 'linea' | 'cuna' | 'pinza';
export const FORMACION_LIST: Formacion[] = ['pantalla', 'linea', 'cuna', 'pinza'];
export const FORMACION_INFO: Record<Formacion, { sign: string; readonly name: string; readonly text: string }> = {
  pantalla: { sign: '⛨', get name() { return L('Pantalla de escoltas', 'Escort screen'); }, get text() { return L('Las naves grandes en línea, las corbetas delante cubriéndolas y los portanaves y civiles detrás. Equilibrada.', 'Capital ships in line, corvettes in front covering them, carriers and civilians behind. Balanced.'); } },
  linea: { sign: '☰', get name() { return L('Línea de batalla', 'Line of battle'); }, get text() { return L('Todas en una sola línea, de costado: el máximo de andanadas desde el primer momento, pero sin reservas.', 'Everyone in a single line, broadside on: maximum broadsides from the start, but no reserves.'); } },
  cuna: { sign: '▶', get name() { return L('Cuña', 'Wedge'); }, get text() { return L('La nave mayor en punta y las demás escalonadas detrás: entra de proa con los torpedos y rompe la línea enemiga.', 'The largest ship at the tip, the rest staggered behind: goes in prow-first with torpedoes and breaks the enemy line.'); } },
  pinza: { sign: '⋔', get name() { return L('Pinza', 'Pincer'); }, get text() { return L('El grueso en el centro y las escoltas abiertas por las alas para envolver al enemigo y cogerle de costado.', 'The main body in the centre and the escorts spread on the wings to envelop the enemy and catch it broadside.'); } },
};
/** Cuándo salta al hiperespacio una nave dañada (fracción de casco). */
export type Retirada = 'nunca' | 'muy' | 'tocadas';
export const RETIRADA_LIST: Retirada[] = ['nunca', 'muy', 'tocadas'];
export const RETIRADA_INFO: Record<Retirada, { sign: string; at: number; readonly name: string; readonly text: string }> = {
  nunca: { sign: '⚓', at: 0, get name() { return L('Hasta el final', 'To the end'); }, get text() { return L('Nadie se retira.', 'Nobody retreats.'); } },
  muy: { sign: '🌀', at: 0.25, get name() { return L('Salvar las muy dañadas', 'Save the crippled'); }, get text() { return L('Por debajo del 25 % de casco la nave carga el salto al hiperespacio. Tarda unos segundos: a veces la derriban antes.', 'Below 25% hull the ship charges its warp jump. It takes a few seconds: sometimes it is shot down first.'); } },
  tocadas: { sign: '🌀🌀', at: 0.4, get name() { return L('Salvar las dañadas', 'Save the damaged'); }, get text() { return L('Por debajo del 40 % de casco saltan al hiperespacio: se salvan más naves, pero la flota pierde fuerza antes.', 'Below 40% hull they jump to warp: more ships are saved, but the fleet loses strength sooner.'); } },
};
/** La IA de cada facción: formación y cuándo se retira. */
const FORM_E: Record<EnemyFac, Formacion> = { imperio: 'linea', tau: 'pinza', orkos: 'cuna', piratas: 'pinza', defensa: 'linea' };
const RET_E: Record<EnemyFac, number> = { imperio: 0.25, tau: 0.35, orkos: 0, piratas: 0.35, defensa: 0 };
/** Un asalto ya resuelto (en el tablero, por Circe o al instante): quién se quedó la nave, o si saltó al hiperespacio. */
export interface Asalto {
  e: number;
  r: 'P' | 'E' | 'salto' | 'retirada';
}
/** La batalla se detiene: tus escuadras han reunido la masa crítica para tomar una nave. */
export interface Pausa {
  e: number;
  t: number;
  name: string;
  str: number;
  hp: number; // fracción de casco de la presa
  troops: number;
  need: number;
  elite: boolean;
}
/** Escuadras que lleva cada lancha de abordaje. */
const BOAT_TROOPS = 4;

// ───────── el campo de batalla: el sistema solar ─────────
/** Un cuerpo del sistema en el mapa de batalla (unidades de combate). Los obstáculos tapan la línea de tiro. */
export interface MapBody {
  id: string;
  name: string;
  kind: 'estrella' | 'planeta' | 'gigante' | 'estacion' | 'asteroides' | 'anomalia';
  x: number;
  y: number;
  r: number;
  orbit: number;
  col: string;
  foto?: string; // tipo de planeta (foto en public/planetas)
  obst: boolean;
}
export interface NavalMap {
  sys: string;
  name: string;
  star: { kind: string; color: string; img?: string; fondo?: string }; // img: estrella pintada; fondo: nebulosa pintada
  bodies: MapBody[];
  R: number; // radio del sistema
  anchor: number; // índice del cuerpo junto al que se pelea
  enter: number; // dirección (radianes) por la que llega el atacante
  defE?: boolean; // el defensor tiene defensas orbitales en ese cuerpo: no se aleja de él
  defP?: boolean; // eres tú quien defiende ese mundo (tu sistema): tu flota está junto a él y el enemigo llega de fuera
}
/** Escala: unidades del mapa orbital → unidades de combate. */
const SYS_K = 8;
/** Monta el campo de batalla a partir del sistema generado (las mismas órbitas y planetas que se ven en el mapa). */
export function systemMap(sys: Sys, seed: number, opts: { defended?: boolean; ours?: boolean } = {}): NavalMap {
  const r = rng(seed ^ 0x5eed);
  const bodies: MapBody[] = [{ id: 'star', name: starLook(sys).name, kind: 'estrella', x: 0, y: 0, r: sys.star.size * 1.6 * SYS_K * 0.8, orbit: 0, col: sys.star.color, obst: true }];
  for (const b of sys.bodies) {
    const a = (b.angle * Math.PI) / 180;
    const o = b.orbit * SYS_K;
    const x = Math.round(Math.cos(a) * o);
    const y = Math.round(Math.sin(a) * o);
    if (b.kind === 'asteroides') bodies.push({ id: b.id, name: b.name, kind: 'asteroides', x, y, r: 26, orbit: o, col: '#a8a29e', foto: 'asteroides', obst: false });
    else if (b.kind === 'anomalia') bodies.push({ id: b.id, name: b.name, kind: 'anomalia', x, y, r: b.size * 2.4 * SYS_K * 0.5, orbit: o, col: PHENOMENA[b.phenomenon!].color, obst: false });
    else if (b.kind === 'estacion') bodies.push({ id: b.id, name: b.name, kind: 'estacion', x, y, r: 26, orbit: o, col: '#94a3b8', obst: true });
    else bodies.push({ id: b.id, name: b.name, kind: b.kind === 'gigante' ? 'gigante' : 'planeta', x, y, r: Math.round(b.size * SYS_K * (b.kind === 'gigante' ? 1.15 : 1.4)), orbit: o, col: PLANET_TYPES[b.type ?? 'gaseoso'].color, foto: b.type ?? 'gaseoso', obst: true });
  }
  const R = Math.max(900, ...bodies.map((b) => b.orbit + b.r)) + 500;
  // se pelea junto a un mundo: el más poblado si se defiende, si no uno cualquiera (o la estación)
  const cands = bodies.map((b, i) => ({ b, i })).filter(({ b }) => b.kind === 'planeta' || b.kind === 'gigante' || b.kind === 'estacion');
  const popOf = (id: string) => sys.bodies.find((x) => x.id === id)?.pop ?? 0;
  let anchor = 0;
  if (cands.length) anchor = opts.defended || opts.ours ? cands.reduce((a, c) => (popOf(c.b.id) > popOf(a.b.id) || (popOf(c.b.id) === popOf(a.b.id) && c.b.r > a.b.r) ? c : a)).i : cands[Math.floor(r() * cands.length)].i;
  const an = bodies[anchor];
  // el atacante llega desde fuera del sistema (por el lado contrario a la estrella, más o menos)
  const out = Math.hypot(an.x, an.y) > 1 ? Math.atan2(an.y, an.x) : r() * Math.PI * 2;
  const enter = out + (r() - 0.5) * 1.6;
  return { sys: sys.id, name: sys.name, star: { kind: sys.star.kind, color: sys.star.color, img: starLook(sys).img, fondo: ['nebulosa-roja', 'nebulosa-violeta', 'nebulosa-verde'][parseInt(sys.id.replace(/\D/g, '') || '0', 10) % 3] }, bodies, R, anchor, enter, ...(opts.defended ? { defE: true } : {}), ...(opts.ours ? { defP: true } : {}) };
}
/** ¿Tapa algún cuerpo la línea entre dos puntos? */
export function blocked(map: NavalMap | undefined, ax: number, ay: number, bx: number, by: number): boolean {
  if (!map) return false;
  const dx = bx - ax;
  const dy = by - ay;
  const L2 = dx * dx + dy * dy || 1;
  for (const b of map.bodies) {
    if (!b.obst) continue;
    const k = Math.max(0, Math.min(1, ((b.x - ax) * dx + (b.y - ay) * dy) / L2));
    const px = ax + dx * k - b.x;
    const py = ay + dy * k - b.y;
    if (px * px + py * py < (b.r * 0.92) ** 2) return true;
  }
  return false;
}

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
    masivo?: boolean; // 🪝 Abordaje masivo (Cubiertas de Lanchas): toda la flota aborda desde el principio
    troops?: number; // escuadras a bordo (para los abordajes)
    legion?: boolean; // lleva una legión: abordajes de élite
    garfios?: boolean; // garfios magnéticos piratas: lanchas más rápidas y duras
    formacion?: Formacion;
    retirada?: Retirada;
    planet?: { bateria: number; antiaerea: number; escudo: number; minas: number }; // tus defensas orbitales (si se pelea en un sistema tuyo)
  };
  asaltos?: Asalto[]; // asaltos resueltos (la batalla se repite igual hasta cada uno y sigue con su resultado)
  pausa?: Pausa; // pendiente de librar el asalto
  map?: NavalMap; // el sistema solar donde se libra (sin él: espacio abierto, como en la calibración)
  resumeAt?: number; // segundo desde el que reanudar el visor tras el último asalto
  ctx?: { k: 'patrulla' | 'defensa'; id: string }; // qué cambia en la galaxia al acabar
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
  press?: number; // presión de los abordadores: <0,5 frena el fuego, ≥0,5 lo para y para los motores, 1 = masa crítica
  jump?: number; // segundo en que completa el salto al hiperespacio
  jump0?: number; // cuándo empezó a cargarlo
  jumped?: boolean;
  decoy?: boolean; // señuelo: parece una nave, pero no lo es
  tele?: boolean; // ya usó el teleportarium
  regroup?: number; // se repliega hacia el grueso de su flota hasta este segundo
  pdx?: boolean; // plataforma antiaérea
  tg?: number; // blanco que mantiene (no cambia por cualquier cosa)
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
export type EvKind = 'shUp' | 'shDown' | 'launch' | 'board' | 'bounce' | 'capture' | 'repel' | 'boom' | 'intercept' | 'abandon' | 'rescue' | 'asalto' | 'jumpStart' | 'salto' | 'regroup' | 'mina' | 'tele' | 'decoy';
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
  b: number; // abordaje en curso: presión 0..1 (1 = masa crítica; −1 si no)
  j: number; // carga del salto al hiperespacio 0..1 (−1 si no)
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
  jumpedP?: number; // naves tuyas que se salvaron saltando al hiperespacio
  jumpedE?: number;
  asaltos?: number; // asaltos librados
  minas?: number; // daño causado por tus minas
}
const DT = 0.1;
const MAX_T = 150;
/** En el sistema solar la batalla va más despacio (menos daño por disparo, escudos y reactores al mismo ritmo): unos
 *  5 minutos, para que se saboree. Sin mapa (calibración) va al ritmo de siempre. */
const TEMPO_SYS = 0.19;
const MAX_T_SYS = 720;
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
/** Puestos de salida (lado izquierdo; el enemigo es el reflejo con un giro de 180°). */
function place(hulls: HullDef[], form: Formacion, back: boolean[] = []): { x: number; y: number; flank: number }[] {
  const out: { x: number; y: number; flank: number }[] = hulls.map(() => ({ x: -450, y: 0, flank: 1 }));
  const idx = hulls.map((h, i) => ({ h, i }));
  const civ = idx.filter((o) => o.h.civil);
  const esc = idx.filter((o) => !o.h.civil && o.h.escolta);
  // segunda línea: las naves de asalto (esperan su momento) y los portanaves ligeros
  const car = idx.filter((o) => !o.h.civil && !o.h.escolta && (back[o.i] || (o.h.hangar && o.h.size < 14)));
  const cap = idx.filter((o) => !o.h.civil && !o.h.escolta && !car.includes(o)).sort((a, b) => b.h.str - a.h.str || a.i - b.i);
  // del centro hacia fuera: 0, +1, −1, +2, −2…
  const centre = <T,>(l: T[]) => l.map((o, k) => ({ o, off: k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) }));
  const line = (l: { h: HullDef; i: number }[], x: number, gap: number, y0 = 0) => {
    const g = Math.min(gap, 620 / Math.max(1, l.length));
    for (const { o, off } of centre(l)) out[o.i] = { x, y: y0 + off * g, flank: 1 };
  };
  line(civ, -585, 46);
  if (form === 'linea') line(centre([...cap, ...car]).map((c) => c.o).concat(esc), -450, 54);
  else if (form === 'cuna') {
    const all = [...cap, ...car, ...esc];
    all.forEach((o, k) => {
      const row = Math.ceil(k / 2);
      out[o.i] = { x: -395 - row * 34, y: (k % 2 ? 1 : -1) * row * 44 * (k ? 1 : 0), flank: 1 };
    });
  } else if (form === 'pinza') {
    line(cap, -470, 62);
    line(car, -530, 62);
    const half = Math.ceil(esc.length / 2);
    line(esc.slice(0, half), -405, 50, 235);
    line(esc.slice(half), -405, 50, -235);
  } else {
    line(cap, -465, 66);
    line(car, -540, 66);
    line(esc, -425, 70);
  }
  out.forEach((o, i) => {
    o.y = Math.max(-325, Math.min(325, o.y));
    o.flank = o.y > 0.5 ? 1 : o.y < -0.5 ? -1 : (i % 2) * 2 - 1;
  });
  return out;
}
/** Bodega de escuadras de cada clase (como en el astillero: crucero 10, barcaza 5, lanzadera 2; las cápsulas del taller, +1). */
const troopW = (cls: string, pods: boolean) => (cls === 'crucero' ? 10 : cls === 'barcaza' ? 5 : cls === 'lanzadera' ? 2 : 0) + (pods ? 1 : 0);

function build(rec: NavalRecord): Ent[] {
  const ents: Ent[] = [];
  const m = rec.ours.mods;
  const rk = rec.ours.rank;
  const vP = vetBonus(rk);
  const vE = vetBonus(rec.theirs.rank ?? 0);
  let id = 0;
  const ours = Object.entries(rec.ours.ships).flatMap(([c, n]) => Array.from({ length: n ?? 0 }, () => c as ShipCls));
  const hullOf = (c: ShipCls) => {
    const slots = rec.ours.tpl?.[c];
    return slots || rec.ours.hull !== undefined ? applyTpl(HULLS[c], slots, rec.ours.hull ?? 100) : HULLS[c];
  };
  const ordOf = (c: ShipCls) => rec.ours.ordenes?.[c] ?? rec.ours.orden;
  const posP = place(ours.map(hullOf), rec.ours.formacion ?? 'pantalla', ours.map((c) => ordOf(c) === 'abordar' && !HULLS[c].escolta));
  ours.forEach((c, i) => {
    const slots = rec.ours.tpl?.[c];
    const h = hullOf(c);
    const combat = !h.civil;
    // las corbetas cubren la flota salvo que les mandes otra cosa (una orden de flota «Atacar» no las saca de la pantalla)
    const gen = rec.ours.orden && rec.ours.orden !== 'avance' ? rec.ours.orden : h.escolta ? 'pantalla' : 'avance';
    // 🪝 abordaje masivo: todas las naves grandes asaltan (las escoltas siguen cubriendo)
    const orden: Orden = h.civil ? 'avance' : rec.ours.masivo && !h.escolta ? 'abordar' : (rec.ours.ordenes?.[c] ?? gen);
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
      x: posP[i].x,
      y: posP[i].y,
      vx: 0,
      vy: 0,
      speed: h.speed * (1 + 0.25 * (m.postquemadores ?? 0)) * vP.speed,
      agil: vP.agil,
      flank: posP[i].flank,
      h: 0,
      sq: 0,
      cap: troopW(c, !!slots?.includes('abordaje')),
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
  for (const e of ents) e.cap = Math.max(2, e.cap * 1.3); // algo de sitio de más para recoger cápsulas
  const pool = ENEMY_HULLS[rec.theirs.fac];
  const dn = (k: string) => (rec.theirs.doc ?? []).filter((x) => x === k).length;
  const posE = place(rec.theirs.hulls.map((hi) => pool[hi]), FORM_E[rec.theirs.fac], rec.theirs.hulls.map((_, i) => DOCTRINA[rec.theirs.fac](i) === 'abordar' && i > 0));
  const docE = (h: HullDef, i: number): Orden => {
    const d = DOCTRINA[rec.theirs.fac](i);
    if (d === 'abordar') return 'avance';
    if (h.escolta) return rec.theirs.fac === 'orkos' ? 'quemarropa' : 'pantalla'; // los orkos se lanzan; los demás cubren
    return d;
  };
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
      x: -posE[i].x,
      y: -posE[i].y, // reflejo con giro de 180°: con la misma formación, nadie empieza con ventaja
      vx: 0,
      vy: 0,
      speed: h.speed * vE.speed,
      agil: vE.agil,
      flank: posE[i].flank,
      h: Math.PI,
      sq: DOCTRINA[rec.theirs.fac](i) === 'abordar' ? h.str * 1.5 : 0,
      cap: h.size,
      ev: (h.size <= 7 ? 0.08 : 0) + 0.06 * dn('sigilo'),
      weapons: h.weapons.map((w) => ({ ...w, cd: w.cd / vE.rate, dmg: w.dmg * (1 + 0.15 * dn('artilleria')) * (ARCO[w.kind] === 'costado' ? BROADSIDE : 1), t: 0.5 + (i % 5) * 0.3 })),
      orden: docE(h, i),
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
  // tus defensas orbitales (las de la Cruzada: batería orbital de Obras, misiles antiaéreos, escudo planetario)
  const pl = rec.map?.defP ? rec.ours.planet : undefined;
  if (pl) {
    const base = ENEMY_HULLS.defensa[1];
    const shK = 1 + 0.5 * pl.escudo;
    for (let i = 0; i < pl.bateria; i++) {
      const hp = base.hp;
      ents.push({ id: id++, side: 'P', orig: 'P', name: L('Batería orbital', 'Orbital Battery'), cls: 'bateria', hull: { ...base, name: L('Batería orbital', 'Orbital Battery') }, hp, maxHp: hp, sh: 0, maxSh: base.shield * shK, shOn: true, shCd: 0, en: 40, maxEn: 40, x: -450, y: 0, vx: 0, vy: 0, speed: 0, ev: 0, weapons: base.weapons.map((w) => ({ ...w, dmg: w.dmg * (ARCO[w.kind] === 'costado' ? BROADSIDE : 1), t: 1 + i * 0.4 })), orden: 'avance', hangar: 0, launchT: 0, boardCd: 9, pods: false, crew: base.size ** 1.25 * 0.6, alive: true, fled: false, dmgK: 1, agil: 1, flank: 1, h: 0, sq: 0, cap: 0 });
    }
    for (let i = 0; i < pl.antiaerea; i++) {
      const hd: HullDef = { name: L('Plataforma antiaérea', 'Flak Platform'), hp: 60, shield: 20, energy: 4, speed: 0, size: 7, weapons: [E(2.5, 280, 0.9), K(2, 200, 0.5)], escolta: true, str: 0 };
      ents.push({ id: id++, side: 'P', orig: 'P', name: hd.name, cls: 'antiaerea', hull: hd, hp: 60, maxHp: 60, sh: 0, maxSh: 20 * shK, shOn: true, shCd: 0, en: 40, maxEn: 40, x: -450, y: 0, vx: 0, vy: 0, speed: 0, ev: 0, weapons: hd.weapons.map((w) => ({ ...w, t: 0.5 + i * 0.3 })), orden: 'pantalla', hangar: 0, launchT: 0, boardCd: 9, pods: false, crew: 6, alive: true, fled: false, dmgK: 1, agil: 1, flank: 1, h: 0, sq: 0, cap: 0, pdx: true });
    }
  }
  // señuelos: parecen naves (para el enemigo) y se quedan junto a los planetas
  const nDec = 2 * (m.senuelos ?? 0);
  for (let i = 0; i < nDec; i++) {
    const hd: HullDef = { name: L('Señuelo', 'Decoy'), hp: 26, shield: 0, energy: 0, speed: 0, size: 9, weapons: [], str: 0 };
    ents.push({ id: id++, side: 'P', orig: 'P', name: hd.name, cls: 'senuelo', hull: hd, hp: 26, maxHp: 26, sh: 0, maxSh: 0, shOn: false, shCd: 0, en: 0, maxEn: 0, x: -330, y: (i - (nDec - 1) / 2) * 90, vx: 0, vy: 0, speed: 0, ev: 0, weapons: [], orden: 'avance', hangar: 0, launchT: 0, boardCd: 99, pods: false, crew: 1, alive: true, fled: false, dmgK: 1, agil: 1, flank: 1, h: 0, sq: 0, cap: 0, decoy: true });
  }
  if (rec.map) {
    // al sistema: el atacante llega de fuera hacia el mundo junto al que se pelea; el defensor lo cubre
    const an = rec.map.bodies[rec.map.anchor];
    const ux = Math.cos(rec.map.enter);
    const uy = Math.sin(rec.map.enter);
    const defP = !!rec.map.defP;
    const eD = an.r + (rec.map.defE || defP ? 160 : 260);
    const near_ = { x: an.x + ux * eD, y: an.y + uy * eD };
    const far_ = { x: an.x + ux * (eD + 1500), y: an.y + uy * (eD + 1500) };
    const ec = defP ? far_ : near_;
    const pc = defP ? near_ : far_;
    const inward = Math.atan2(-uy, -ux); // hacia el mundo
    const thP = defP ? rec.map.enter : inward;
    const thE = defP ? inward : rec.map.enter;
    let k = 0;
    let kp = 0;
    const plat = ents.filter((e) => e.side === 'E' && e.speed === 0 && !e.decoy);
    const platP = ents.filter((e) => e.side === 'P' && e.speed === 0 && !e.decoy);
    // los planetas que quedan entre las dos flotas (donde se esconden los señuelos)
    const mid = { x: (pc.x + ec.x) / 2, y: (pc.y + ec.y) / 2 };
    const hides = rec.map.bodies.filter((b) => b.obst && b.kind !== 'estrella').sort((a, b) => Math.hypot(a.x - mid.x, a.y - mid.y) - Math.hypot(b.x - mid.x, b.y - mid.y));
    let kd = 0;
    for (const e of ents) {
      const P = e.side === 'P';
      if (e.decoy) {
        const b = hides[kd % Math.max(1, hides.length)] ?? an;
        const a = Math.atan2(ec.y - b.y, ec.x - b.x) + ((kd >> 1) % 2 ? 0.5 : -0.5) * (1 + Math.floor(kd / Math.max(1, hides.length)));
        kd++;
        e.x = b.x + Math.cos(a) * (b.r + 45);
        e.y = b.y + Math.sin(a) * (b.r + 45);
        e.h = a;
        continue;
      }
      if (P && e.speed === 0) {
        // tus plataformas: en órbita de tu mundo, del lado por el que llega el enemigo
        const sp = platP.length > 1 ? (kp++ / (platP.length - 1) - 0.5) * 2.4 : 0;
        const a = rec.map.enter + sp;
        e.x = an.x + Math.cos(a) * (an.r + 70);
        e.y = an.y + Math.sin(a) * (an.r + 70);
        e.h = a + Math.PI / 2;
        continue;
      }
      if (!P && e.speed === 0) {
        // plataformas fijas: en órbita del mundo, del lado por el que llega el atacante
        const sp = plat.length > 1 ? (k++ / (plat.length - 1) - 0.5) * Math.min(1.2, 0.25 * plat.length) : 0; // apiñadas: se cubren unas a otras
        const a = thE + sp;
        e.x = an.x + Math.cos(a) * (an.r + 70);
        e.y = an.y + Math.sin(a) * (an.r + 70);
        e.h = a + Math.PI / 2;
        continue;
      }
      // coordenadas locales de la formación (P mira a +x desde x≈−450; E es su reflejo)
      const lx = P ? e.x + 450 : -e.x + 450;
      const ly = P ? e.y : -e.y;
      const th = P ? thP : thE;
      const c = P ? pc : ec;
      e.x = c.x + Math.cos(th) * lx - Math.sin(th) * ly;
      e.y = c.y + Math.sin(th) * lx + Math.cos(th) * ly;
      e.h = th;
    }
  }
  return ents;
}

/** Simula la batalla entera. Con `record` guarda fotogramas, disparos y sucesos para el visor. */
/** Simula la batalla. Con `pause`, se detiene en el primer asalto sin resolver (masa crítica de tus escuadras dentro
 *  de una nave enemiga) y lo devuelve en `pausa`; sin él, los asaltos sin resolver se deciden al instante. */
export interface Minefield {
  x: number;
  y: number;
  r: number;
  side: 'P' | 'E';
  dmg: number;
  left: number;
}
export function simulate(rec: NavalRecord, record = false, opts: { pause?: boolean } = {}): { result: NavalResult; frames: Frame[]; shots: Shot[]; evs: NavalEv[]; ents: Ent[]; pausa?: Pausa; mines: Minefield[] } {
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
  const real = (e: Ent) => big(e) && !e.decoy; // los señuelos no sostienen la batalla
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
        b: e.boarders ? Math.round(Math.min(1, e.press ?? 0) * 100) / 100 : -1,
        j: e.jump !== undefined && e.jump0 !== undefined ? Math.round(Math.min(1, (t - e.jump0) / Math.max(0.1, e.jump - e.jump0)) * 100) / 100 : -1,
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
    let d = dmg * DMG * TEMPO;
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
  // ABORDAJES COORDINADOS: cada bando elige UNA presa que pueda tomar de verdad con todas las escuadras de sus naves de
  // asalto juntas (dos fortalezas pueden asaltar otra), y solo cuando la batalla va madura o la presa está tocada.
  const plan: Record<'P' | 'E', number> = { P: -1, E: -1 };
  const hp0 = { P: 0, E: 0 };
  for (const e of ents) if (real(e) && !e.hull.civil) hp0[e.side] += e.maxHp;
  const eliteK = (s: 'P' | 'E') => (elite[s] ? 1.5 : 1);
  const crewEff = (f: Ent) => f.crew * (0.35 + 0.65 * Math.max(0, f.hp) / f.maxHp); // una nave destrozada tiene menos gente en pie
  const need = (f: Ent, s: 'P' | 'E') => crewEff(f) / eliteK(s) / (s === 'P' && rec.ours.masivo ? 1.15 : 1); // escuadras para la masa crítica (🪝 el asalto masivo coordinado necesita menos)
  const boarderShips = (s: 'P' | 'E') => live(s).filter((x) => big(x) && x.sq >= 1 && x.evac === undefined && x.jump === undefined && (s === 'P' ? x.orden === 'abordar' : !!x.raider));
  const flying = (s: 'P' | 'E', to: number) => ents.filter((x) => x.alive && x.boat && !x.boat.back && x.side === s && x.boat.to === to).reduce((a, x) => a + x.boat!.troops, 0);
  const inside = (f: Ent, s: 'P' | 'E') => (f.boarders?.side === s ? f.boarders.troops : 0);
  const winOdds = (press: number, el: boolean) => Math.max(0.2, Math.min(0.93, 0.6 + 0.7 * (press - 1) + (el ? 0.08 : 0)));
  let pausa: Pausa | undefined;
  let nAsaltos = 0;
  const map = rec.map;
  const TEMPO = map ? TEMPO_SYS : 1;
  const maxT = map ? MAX_T_SYS : MAX_T;
  // límite del campo: el sistema (o más, si alguien empieza fuera de él)
  const lim = map ? Math.max(map.R, ...ents.map((e) => Math.hypot(e.x, e.y) + 250)) : 0;
  const obst = map ? map.bodies.filter((b) => b.obst) : [];
  const anchorB = map ? map.bodies[map.anchor] : undefined;
  /** Rumbo deseado corregido para rodear planetas, la estrella y estaciones en vez de atravesarlos. */
  const avoid = (e: Ent, des: number) => {
    for (const b of obst) {
      const dx = b.x - e.x;
      const dy = b.y - e.y;
      const d = Math.hypot(dx, dy);
      const clear = b.r + e.hull.size * 2 + 35;
      if (d > clear + 260) continue;
      const ang = Math.atan2(dy, dx);
      const off = wrapA(des - ang);
      const half = Math.asin(Math.min(1, clear / Math.max(d, 1)));
      if (Math.abs(off) < half) des = ang + (off >= 0 ? 1 : -1) * half * 1.08;
    }
    return des;
  };
  // campos de minas: los de tus mundos (guarnición), el de tu minador y los de las fortificaciones enemigas
  const mines: Minefield[] = [];
  let minasDmg = 0;
  if (map && anchorB) {
    const lvlP = rec.ours.planet?.minas ?? 0;
    if (map.defP && lvlP) mines.push({ x: anchorB.x + Math.cos(map.enter) * (anchorB.r + 260), y: anchorB.y + Math.sin(map.enter) * (anchorB.r + 260), r: 160 + 50 * lvlP, side: 'P', dmg: 10 * lvlP, left: 70 * lvlP });
    const lvlE = rec.theirs.fac === 'defensa' ? 1 + (rec.theirs.doc ?? []).filter((x) => x === 'fortificacion').length : 0;
    if (map.defE && lvlE) mines.push({ x: anchorB.x + Math.cos(map.enter) * (anchorB.r + 300), y: anchorB.y + Math.sin(map.enter) * (anchorB.r + 300), r: 160 + 40 * lvlE, side: 'E', dmg: 8 * lvlE, left: 60 * lvlE });
  }
  const lvlM = rec.ours.mods.minas ?? 0;
  if (lvlM) {
    // el minador siembra a un 40 % del camino hacia el enemigo
    const pr = ents.filter((e) => e.side === 'P' && e.speed > 0);
    const er = ents.filter((e) => e.side === 'E');
    if (pr.length && er.length) {
      const px = pr.reduce((a, e) => a + e.x, 0) / pr.length;
      const py = pr.reduce((a, e) => a + e.y, 0) / pr.length;
      const qx = er.reduce((a, e) => a + e.x, 0) / er.length;
      const qy = er.reduce((a, e) => a + e.y, 0) / er.length;
      mines.push({ x: px + (qx - px) * 0.4, y: py + (qy - py) * 0.4, r: 130 + 40 * lvlM, side: 'P', dmg: 6 * lvlM, left: 45 * lvlM });
    }
  }
  /** Nadie atraviesa un cuerpo: si se mete, sale por la normal. */
  const pushOut = (e: Ent) => {
    for (const b of obst) {
      const dx = e.x - b.x;
      const dy = e.y - b.y;
      const d = Math.hypot(dx, dy) || 1;
      const m = b.r + e.hull.size;
      if (d < m) ((e.x = b.x + (dx / d) * m), (e.y = b.y + (dy / d) * m));
    }
  };
  const retAt = (e: Ent) => (e.side === 'P' && e.orig === 'P' ? RETIRADA_INFO[rec.ours.retirada ?? 'nunca'].at : e.orig === 'E' && e.side === 'E' ? RET_E[rec.theirs.fac] : 0);
  let t = 0;
  if (record) snap(0);
  for (const e of ents) if (e.shOn) ev('shUp', e);
  for (let step = 0; t < maxT; step++) {
    t = step * DT;
    // termina cuando a un bando no le quedan naves grandes (los cazas sueltos no sostienen la batalla, de ningún lado)
    if (pausa || !live('E').some((e) => real(e)) || !live('P').some((e) => real(e))) break;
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
        // REAGRUPARSE: una nave (o un grupo) aislada y en clara desventaja se repliega hacia el grueso de su flota
        const pw = (x: Ent) => (x.hp + x.sh) * (x.weapons.reduce((a, w) => a + w.dmg / w.cd, 0) + 1);
        const rad = 480;
        const local = (x: Ent, l: Ent[]) => l.filter((o) => (o.x - x.x) ** 2 + (o.y - x.y) ** 2 < rad * rad).reduce((a, o) => a + pw(o), 0);
        const mob = mine.filter((x) => real(x) && !x.hull.civil);
        if (mob.length > 1) {
          // el punto de reunión: donde más fuerza propia hay junta (y menos enemiga)
          let hub = mob[0];
          let hs = -Infinity;
          for (const x of mob) {
            const v = local(x, mob) - 0.5 * local(x, foes);
            if (v > hs) ((hs = v), (hub = x));
          }
          for (const x of mob) {
            if (x.speed === 0 || x === hub || x.jump !== undefined || x.orden === 'pantalla' || (x.regroup ?? 0) > t) continue;
            if (Math.hypot(x.x - hub.x, x.y - hub.y) < rad * 0.9) continue;
            const mineL = local(x, mob);
            const foeL = local(x, foes);
            if (foeL > 1.6 * mineL && local(hub, mob) > mineL * 1.3) {
              x.regroup = t + 6;
              x.tg = hub.id; // reutiliza: hacia quién se repliega se calcula al moverse
              ev('regroup', x, { by: hub.id });
            }
          }
        }
        // plan de abordaje
        const bs = boarderShips(s);
        const avail = bs.reduce((a, x) => a + Math.floor(x.sq), 0);
        const cur = plan[s] >= 0 ? ents[plan[s]] : undefined;
        const engaged = cur && cur.alive && !cur.fled && cur.side !== s && (inside(cur, s) > 0 || flying(s, cur.id) > 0);
        if (engaged) continue; // no se abandona a los que ya están dentro
        plan[s] = -1;
        if (!avail) continue;
        const hpNow = (x: 'P' | 'E') => live(x).filter((f) => big(f) && !f.hull.civil).reduce((a, f) => a + f.hp, 0);
        const stage = 1 - hpNow(s === 'P' ? 'E' : 'P') / Math.max(1, hp0[s === 'P' ? 'E' : 'P']);
        const strong = hpNow(s) >= 1.4 * hpNow(s === 'P' ? 'E' : 'P');
        const bx = bs.reduce((a, x) => a + x.x, 0) / bs.length;
        const by = bs.reduce((a, x) => a + x.y, 0) / bs.length;
        let best: Ent | undefined;
        let bsc = Infinity;
        for (const f of foes) {
          if (f.hull.civil || f.jumped || f.decoy) continue;
          if (s === 'E' && f.hp > f.maxHp * 0.4) continue; // el enemigo solo remata pecios
          if (s === 'P' && f.hp < f.maxHp * 0.12 && f.hull.str < 3) continue; // una escolta a punto de estallar no vale el riesgo
          const late = (s === 'P' && rec.ours.masivo) || stage >= 0.45 || (stage >= 0.2 && (f.hp <= f.maxHp * 0.55 || strong));
          const left = need(f, s) * 1.25 - inside(f, s) - flying(s, f.id); // un 25 % de margen por las que caigan
          if (!late || left > avail) continue;
          const sc = Math.hypot(f.x - bx, f.y - by) / 300 - f.hull.str / 2.5 + left / avail; // lo más gordo que se pueda tomar
          if (sc < bsc) ((bsc = sc), (best = f));
        }
        if (best) plan[s] = best.id;
      }
    // minas: dañan a los enemigos que cruzan el campo hasta que se agotan
    for (const mf of mines) {
      if (mf.left <= 0) continue;
      for (const e of ents) {
        if (!e.alive || e.fled || e.side === mf.side || e.pod || (e.x - mf.x) ** 2 + (e.y - mf.y) ** 2 > mf.r * mf.r) continue;
        const d = Math.min(mf.left, mf.dmg * DT * (e.fighter || e.boat ? 3 : 1));
        mf.left -= d;
        const hp0_ = e.hp;
        damage(e, d / DMG, 'misil', -1);
        if (mf.side === 'P') minasDmg += hp0_ - Math.max(0, e.hp);
        if (r() < 0.02) ev('mina', e);
      }
    }
    // un paso empiezan unos y el siguiente los otros: ningún bando dispara siempre primero
    for (const e of step % 2 ? [...ents].reverse() : [...ents]) {
      if (!e.alive || e.fled) continue;
      const enemy = e.side === 'P' ? 'E' : 'P';
      // reactor y escudos
      e.en = Math.min(e.maxEn, e.en + e.maxEn * 0.08 * DT * TEMPO);
      if (e.maxSh) {
        if (!e.shOn) {
          e.shCd -= DT;
          if (e.shCd <= 0 && !e.boarders) {
            e.shOn = true;
            ev('shUp', e);
          }
        } else if (e.sh < e.maxSh) {
          const first = t < 3; // al empezar se levantan deprisa
          const rate = first ? 0.35 : (0.04 + 0.01 * (e.side === 'P' ? (rec.ours.mods.escudos ?? 0) : 0)) * (e.orden === 'escudos' ? 2.5 : 1) * TEMPO;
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
      // (si su doctrina es retirarse, primero intenta el salto; si ya lo está cargando, solo abandona en el último momento)
      const tryJump = retAt(e) > 0 && e.speed > 0 && !e.captured && (e.press ?? 0) < 0.5;
      if (big(e) && !e.hull.civil && e.evac === undefined && e.hp <= e.maxHp * (e.jump !== undefined || tryJump ? 0.08 : 0.22) && !e.boarders) {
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
        if (!to?.alive || to.fled || to.side === e.side) {
          e.boat.back = true;
          continue;
        }
        const d = Math.hypot(to.x - e.x, to.y - e.y);
        if (d < to.hull.size + 4) {
          // las lanchas de abordaje atraviesan los escudos: se clavan en el casco
          if (to.boarders && to.boarders.side === e.side) to.boarders.troops += e.boat.troops;
          else if (!to.boarders) {
            to.boarders = { side: e.side, troops: e.boat.troops, elite: e.boat.elite, start: t, crew0: to.crew };
            ev('board', to, { by: e.parent });
          } else {
            // ya hay abordadores del otro bando dentro: se matan entre ellos
            to.boarders.troops -= e.boat.troops;
            if (to.boarders.troops < 0) to.boarders = { side: e.side, troops: -to.boarders.troops, elite: e.boat.elite, start: t, crew0: to.crew };
          }
          e.alive = false; // la lancha se queda dentro (no cuenta como baja)
          continue;
        }
        e.x += ((to.x - e.x) / d) * e.speed * DT;
        e.y += ((to.y - e.y) / d) * e.speed * DT;
        e.h = Math.atan2(to.y - e.y, to.x - e.x);
        continue;
      }
      // combate a bordo: la dotación caza a los abordadores poco a poco; mientras, cuantos más hay, menos dispara y se
      // mueve la nave. Al reunir la masa crítica empieza el asalto al puente.
      e.press = undefined;
      if (e.boarders) {
        const b = e.boarders;
        b.troops -= crewEff(e) * 0.012 * DT * TEMPO * (0.6 + r() * 0.8);
        if (b.troops <= 0.05) {
          e.boarders = undefined;
          ev('repel', e);
        } else {
          const p = b.troops / Math.max(0.5, need(e, b.side));
          e.press = p;
          if (p >= 1) {
            const done = rec.asaltos?.find((a) => a.e === e.id);
            if (b.side === 'P' && done?.r === 'retirada') {
              e.boarders = undefined;
              e.press = undefined;
              continue;
            }
            if (b.side === 'P' && !done && opts.pause) {
              pausa = { e: e.id, t: Math.round(t * 10) / 10, name: e.name, str: e.hull.str, hp: Math.round((e.hp / e.maxHp) * 100) / 100, troops: Math.round(b.troops * 10) / 10, need: Math.round(need(e, 'P') * 10) / 10, elite: b.elite };
              ev('asalto', e);
              break;
            }
            const roll = r();
            nAsaltos++;
            ev('asalto', e);
            const won = done ? done.r !== 'E' : roll < winOdds(p, b.elite);
            if (b.side === 'E' && e.orig === 'P') {
              if (won) {
                // el enemigo saquea la nave y la deja a la deriva: la pierdes, pero no pelea para ellos
                e.boarders = undefined;
                ev('capture', e, { side: 'E' });
                e.alive = false;
                continue;
              }
            } else if (won) {
              const salto = done ? done.r === 'salto' : e.hp < e.maxHp * 0.2; // muy dañada: mejor sacarla de aquí
              e.side = b.side;
              e.captured = e.side !== e.orig;
              e.boarders = undefined;
              ev('capture', e, { side: e.side });
              if (salto) {
                // salto interestelar: la nave sale de la batalla y no vuelve, ni las escuadras que la tomaron
                e.fled = true;
                e.jumped = true;
                e.sq = 0;
                ev('salto', e);
                continue;
              }
              e.crew = b.troops * 1.5 + 1;
              e.sq = b.troops * 0.6; // dotación de presa
              e.cap = Math.max(e.cap, e.hull.size * 0.4);
              e.orden = 'avance';
              e.jump = undefined;
              e.hp = Math.min(e.hp, e.maxHp * 0.5);
              for (const w of e.weapons) w.dmg *= 0.55;
              e.shCd = 3;
              continue;
            }
            // el asalto fracasa: los abordadores caen y la dotación queda mermada
            e.boarders = undefined;
            e.crew *= 0.75;
            ev('repel', e);
          }
        }
      }
      // retirada: por debajo del umbral, la nave carga el salto al hiperespacio (si la derriban antes, mala suerte)
      if (big(e) && !e.hull.civil && e.speed > 0 && e.jump === undefined && e.evac === undefined && !e.captured && retAt(e) > 0 && e.hp <= e.maxHp * retAt(e) && (e.press ?? 0) < 0.5) {
        e.jump0 = t;
        e.jump = t + ((4 + e.hull.size * 0.25) / Math.sqrt(TEMPO)) * (e.side === 'P' ? 1 - 0.17 * (rec.ours.mods.salto ?? 0) : 1);
        ev('jumpStart', e);
      }
      if (e.jump !== undefined && t >= e.jump) {
        e.fled = true;
        e.jumped = true;
        ev('salto', e);
        continue;
      }
      const foes = live(enemy).filter((f) => !f.pod);
      // los civiles huyen hacia su borde
      if (e.hull.civil) {
        if (map) {
          // en el sistema: se alejan del enemigo, rodeando lo que haya en medio
          const ecx = foes.length ? foes.reduce((a2, f) => a2 + f.x, 0) / foes.length : e.x - 1;
          const ecy = foes.length ? foes.reduce((a2, f) => a2 + f.y, 0) / foes.length : e.y;
          e.h = avoid(e, Math.atan2(e.y - ecy, e.x - ecx));
          e.x += Math.cos(e.h) * e.speed * DT;
          e.y += Math.sin(e.h) * e.speed * DT;
          pushOut(e);
          if (Math.hypot(e.x - ecx, e.y - ecy) > 1900 || Math.hypot(e.x, e.y) > lim) e.fled = true;
          continue;
        }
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
      const mineBig = live(e.side).filter((x) => big(x) && !x.hull.civil && !x.hull.escolta && x !== e);
      const abordar = e.orden === 'abordar' && e.sq >= 1 && !e.fighter && e.evac === undefined;
      const asalto = (abordar || (e.raider && e.sq >= 1 && e.evac === undefined)) && !e.fighter && e.jump === undefined;
      const presaP = asalto && plan[e.side] >= 0 ? ents[plan[e.side]] : undefined;
      const fc = focus[e.side] >= 0 ? ents[focus[e.side]] : undefined;
      // pantalla: la escolta que tiene asignada (la nave grande propia más cercana)
      const lineBig = mineBig.filter((x) => x.orden !== 'abordar' && !x.raider);
      const nearest = (l: Ent[]) => (l.length ? l.reduce((a, x) => (Math.hypot(x.x - e.x, x.y - e.y) < Math.hypot(a.x - e.x, a.y - e.y) ? x : a)) : undefined);
      const guard = e.orden === 'pantalla' ? nearest(mineBig) : undefined;
      // naves de asalto sin presa todavía: esperan detrás de la línea, a cubierto, disparando a lo que llegue
      const shelter = asalto && e.orden === 'abordar' && plan[e.side] < 0 ? nearest(lineBig) : undefined;
      const dps = e.weapons.reduce((a, w) => a + w.dmg / w.cd, 0) || 1;
      if (presaP?.alive && !presaP.fled && presaP.side === enemy) tgt = presaP;
      else if (e.orden === 'concentrar' && fc?.alive && !fc.fled && fc.side === enemy && fc.boarders?.side !== e.side) tgt = fc;
      else if (e.orden === 'escolta' && civ.length) pickFrom(foes, civ.reduce((a, x) => a + x.x, 0) / civ.length, civ.reduce((a, x) => a + x.y, 0) / civ.length);
      else if (e.orden === 'pantalla') {
        // primero los cazas, bombarderos y lanchas que se acercan a la flota; si no hay, lo que tenga más cerca
        const ox = guard?.x ?? e.x;
        const oy = guard?.y ?? e.y;
        const air = foes.filter((f) => (f.fighter || f.boat) && Math.hypot(f.x - ox, f.y - oy) < 320);
        if (air.length) tgt = air.reduce((a, f) => (Math.hypot(f.x - e.x, f.y - e.y) < Math.hypot(a.x - e.x, a.y - e.y) ? f : a));
        else pickFrom(foes.filter(big), e.x, e.y);
      } else if (!e.fighter) {
        // naves de línea: lo que pueden rematar, los portanaves y naves de asalto, lo que huye; sin perseguir cazas
        const score = (f: Ent) =>
          Math.hypot(f.x - e.x, f.y - e.y) / 260 +
          (f.hp + f.sh) / (dps * 10) -
          (f.hangar > 0 ? 0.25 : 0) -
          (f.jump !== undefined ? 0.5 : 0) +
          (f.fighter || f.boat ? 6 : 0) +
          (f.boarders?.side === e.side ? 50 : 0) -
          (f.id === e.tg ? 0.3 : 0); // no cambia de blanco por poca cosa
        if (foes.length) tgt = foes.reduce((a, f) => (score(f) < score(a) ? f : a));
      }
      if (!tgt) pickFrom(foes, e.x, e.y);
      if (!tgt) continue;
      e.tg = (tgt as Ent).id;
      tgt = tgt as Ent;
      const dist = Math.hypot(tgt.x - e.x, tgt.y - e.y);
      // a qué distancia quiere pelear: la de sus andanadas (si no tiene, la de sus otras armas)
      const side_ = e.weapons.filter((w) => ARCO[w.kind] === 'costado').map((w) => w.range);
      const all_ = e.weapons.map((w) => w.range);
      const rs = side_.length ? side_ : all_.length ? all_ : [150];
      let want = e.fighter ? 25 : Math.min(...rs) * 0.8;
      if (e.orden === 'distancia') want = Math.max(...rs) * 0.95;
      else if (e.orden === 'quemarropa') want = 55;
      else if (presaP) want = 140;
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
        const rg = (e.regroup ?? 0) > t ? live(e.side).filter((x) => real(x) && x !== e && x.speed > 0) : [];
        if (rg.length && e.jump === undefined) {
          // replegarse hacia el grueso: hacia el centro de la fuerza propia más cercana y numerosa
          const w = (x: Ent) => (x.hp + x.sh) / (1 + Math.hypot(x.x - e.x, x.y - e.y) / 600);
          const sw = rg.reduce((a2, x) => a2 + w(x), 0) || 1;
          const gx = rg.reduce((a2, x) => a2 + x.x * w(x), 0) / sw;
          const gy = rg.reduce((a2, x) => a2 + x.y * w(x), 0) / sw;
          des = Math.atan2(gy - e.y, gx - e.x);
          thr = 1;
        } else if (e.jump !== undefined) {
          // cargando el salto: se aleja de la pelea
          const nf = foes.filter(big).reduce((a2, f) => (Math.hypot(f.x - e.x, f.y - e.y) < Math.hypot(a2.x - e.x, a2.y - e.y) ? f : a2), tgt);
          des = Math.atan2(e.y - nf.y, e.x - nf.x);
          thr = 0.8;
        } else if (e.orden === 'pantalla' && guard) {
          // pantalla: por delante de su nave grande, entre ella y el enemigo, un poco abierta
          const ecx = foes.reduce((a2, f) => a2 + f.x, 0) / foes.length;
          const ecy = foes.reduce((a2, f) => a2 + f.y, 0) / foes.length;
          const gd0 = Math.hypot(ecx - guard.x, ecy - guard.y) || 1;
          const ux = (ecx - guard.x) / gd0;
          const uy = (ecy - guard.y) / gd0;
          const gx = guard.x + ux * 35 - uy * fl * 62 - e.x;
          const gy = guard.y + uy * 35 + ux * fl * 62 - e.y;
          const gd = Math.hypot(gx, gy);
          des = gd > 30 ? Math.atan2(gy, gx) : dist < 260 ? brg + (fl * Math.PI) / 2 : Math.atan2(uy, ux);
          thr = gd > 30 ? Math.min(1, gd / 60) : 0.35;
        } else if (shelter) {
          const ecx = foes.reduce((a2, f) => a2 + f.x, 0) / foes.length;
          const ecy = foes.reduce((a2, f) => a2 + f.y, 0) / foes.length;
          const gd0 = Math.hypot(ecx - shelter.x, ecy - shelter.y) || 1;
          const ux = (ecx - shelter.x) / gd0;
          const uy = (ecy - shelter.y) / gd0;
          const gx = shelter.x - ux * 130 - uy * fl * 30 - e.x;
          const gy = shelter.y - uy * 130 + ux * fl * 30 - e.y;
          const gd = Math.hypot(gx, gy);
          des = gd > 30 ? Math.atan2(gy, gx) : Math.atan2(uy, ux) + (fl * Math.PI) / 2;
          thr = gd > 30 ? Math.min(1, gd / 60) : 0.3;
        } else if (e.orden === 'escolta' && civ.length) {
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
        // el defensor de un mundo con defensas orbitales no se aleja de ellas
        if (anchorB && e.side === e.orig && ((map?.defE && e.side === 'E') || (map?.defP && e.side === 'P')) && e.jump === undefined && Math.hypot(e.x - anchorB.x, e.y - anchorB.y) > anchorB.r + 520) {
          des = Math.atan2(anchorB.y - e.y, anchorB.x - e.x);
          thr = 0.8;
        }
        if (map) des = avoid(e, des);
        const turnRate = Math.max(0.35, Math.min(1.5, 2.1 - e.hull.size * 0.09)) * e.agil;
        const dh = wrapA(des - e.h);
        e.h = wrapA(e.h + Math.max(-turnRate * DT, Math.min(turnRate * DT, dh)));
        // abordada: con muchos intrusos dentro, los motores apenas responden
        const v = e.speed * thr * ((e.press ?? 0) >= 0.5 ? 0.2 : 1);
        e.vx += (Math.cos(e.h) * v - e.vx) * 0.25;
        e.vy += (Math.sin(e.h) * v - e.vy) * 0.25;
        e.x += e.vx * DT;
        e.y += e.vy * DT;
      } else e.h = Math.atan2(tgt.y - e.y, tgt.x - e.x) + (e.flank ?? 1) * (Math.PI / 2); // plataformas: de costado al blanco
      if (map) {
        pushOut(e);
        const d0 = Math.hypot(e.x, e.y);
        if (d0 > lim) ((e.x *= lim / d0), (e.y *= lim / d0));
      } else {
        e.y = Math.max(-340, Math.min(340, e.y));
        e.x = Math.max(-780, Math.min(780, e.x));
      }
      // teleportarium: un primer grupo aparece dentro de la presa, sin lancha
      if (asalto && presaP && e.side === 'P' && !e.tele && (rec.ours.mods.teleporte ?? 0) > 0 && dist < 520) {
        e.tele = true;
        const n = Math.min(Math.floor(e.sq), 2 * (rec.ours.mods.teleporte ?? 0));
        if (n >= 1) {
          e.sq -= n;
          if (presaP.boarders?.side === 'P') presaP.boarders.troops += n;
          else if (!presaP.boarders) presaP.boarders = { side: 'P', troops: n, elite: elite.P, start: t, crew0: presaP.crew };
          else presaP.boarders.troops -= n;
          ev('tele', presaP, { by: e.id });
        }
      }
      // lanchas de abordaje: solo hacia la presa del plan, y sin mandar más de las que hacen falta
      e.boardCd -= DT;
      if (asalto && presaP && tgt === presaP && dist < 300 && e.boardCd <= 0) {
        const left = need(presaP, e.side) * 1.25 - inside(presaP, e.side) - flying(e.side, presaP.id);
        const n = Math.min(BOAT_TROOPS, Math.floor(e.sq), Math.max(1, Math.ceil(left)));
        if (left > 0 && n >= 1) {
          e.sq -= n;
          e.boardCd = 2.5;
          const tough = e.side === 'P' && (rec.ours.garfios || e.pods);
          const arm = e.side === 'P' ? (rec.ours.mods.lanchas ?? 0) : 0;
          const bh: HullDef = { get name() { return L('Lancha de abordaje', 'Boarding craft'); }, hp: (tough ? 12 : 8) + 6 * arm, shield: 0, energy: 0, speed: (tough ? 140 : 110) + 20 * arm, size: 3, weapons: [], str: 0 };
          ents.push({ id: nextId++, side: e.side, orig: e.side, name: bh.name, cls: 'lancha', hull: bh, hp: bh.hp, maxHp: bh.hp, sh: 0, maxSh: 0, shOn: false, shCd: 0, en: 0, maxEn: 0, x: e.x, y: e.y, vx: 0, vy: 0, speed: bh.speed, ev: 0.3, weapons: [], orden: 'avance', boat: { to: presaP.id, troops: n, elite: elite[e.side] }, parent: e.id, hangar: 0, launchT: 0, boardCd: 0, pods: false, crew: 0, alive: true, fled: false, dmgK: 1, agil: 2, flank: e.flank, h: e.h, sq: 0, cap: 0 });
          ev('launch', e, { by: presaP.id });
        }
      }
      // hangar: lanza cazas
      const jammed = (e.press ?? 0) >= 0.5; // con media nave tomada no se dispara ni se lanza nada
      if (e.hangar > 0 && t >= e.launchT && !jammed) {
        e.hangar -= 1;
        e.launchT = t + 1.5;
        const fh: HullDef = { get name() { return L('Caza', 'Fighter'); }, hp: 7, shield: 0, energy: 0, speed: 120, size: 3, weapons: [{ kind: 'caza', dmg: 1.6, range: 40, cd: 0.6 }], str: 0 };
        ents.push({ id: nextId++, side: e.side, orig: e.side, name: fh.name, cls: 'caza', hull: fh, hp: 7, maxHp: 7, sh: 0, maxSh: 0, shOn: false, shCd: 0, en: 0, maxEn: 0, x: e.x, y: e.y, vx: 0, vy: 0, speed: 120, ev: 0.3, weapons: fh.weapons.map((w) => ({ ...w, t: 0.3 })), orden: 'avance', fighter: true, parent: e.id, hangar: 0, launchT: 0, boardCd: 0, pods: false, crew: 0, alive: true, fled: false, dmgK: 1, agil: e.agil, flank: (e.hangar % 2) * 2 - 1, h: e.h, sq: 0, cap: 0 });
      }
      // armas (a bordo hay tiros por los pasillos: disparan más despacio)
      if (jammed) continue;
      const chaos = (1 + 2 * (e.press ?? 0)) * (e.jump !== undefined ? 1.5 : 1);
      // FUEGO PROHIBIDO: nadie dispara a una nave en la que luchan sus propias escuadras. Cada arma dispara al blanco
      // si lo tiene en su arco; si no, al enemigo más cercano que sí tenga en su arco y a tiro.
      const ok = (f: Ent) => f.alive && f.boarders?.side !== e.side;
      const near = foes.filter(ok).map((f) => ({ f, d: Math.hypot(f.x - e.x, f.y - e.y) })).sort((a2, b2) => a2.d - b2.d);
      for (const w of e.weapons) {
        w.t -= DT;
        if (w.t > 0) continue;
        const arco = e.fighter ? 'torreta' : ARCO[w.kind];
        // en el sistema, los planetas tapan la línea de tiro: se puede uno esconder detrás o rodearlos para flanquear
        const fits = (f: Ent, d: number) => d <= w.range && enArco(arco, Math.atan2(f.y - e.y, f.x - e.x) - e.h) && !blocked(map, e.x, e.y, f.x, f.y);
        let wt: Ent | undefined;
        let dist = 0;
        if (ok(tgt) && fits(tgt, Math.hypot(tgt.x - e.x, tgt.y - e.y))) ((wt = tgt), (dist = Math.hypot(tgt.x - e.x, tgt.y - e.y)));
        else {
          // a cazas y lanchas solo les tiran los cazas, las torretas de energía y las escoltas (defensa de punto)
          const pdOk = !!e.fighter || !!e.hull.escolta || w.kind === 'lanza' || (e.side === 'P' && (rec.ours.mods.defensa ?? 0) > 0);
          const c = near.find((x) => (x.f.fighter || x.f.boat ? pdOk : true) && fits(x.f, x.d));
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
        const pd = (tgt2.fighter || tgt2.boat ? (e.hull.escolta ? 0.3 : 0) + (e.side === 'P' ? 0.1 * (rec.ours.mods.defensa ?? 0) : 0) : 0); // las escoltas (y la defensa de punto) están hechas para esto
        const hit = r() < Math.max(0.15, 0.8 + pd + (e.side === 'P' ? (rec.ours.tech?.hit ?? 0) / 100 : 0) - tgt2.ev - far);
        const close = e.orden === 'quemarropa' && dist < 140 && (w.kind === 'cinetico' || w.kind === 'lanza') ? 1.25 : 1;
        const dmg = w.dmg * close;
        const v = SPEED[w.kind];
        const dur = v ? dist / v : 0.25;
        // defensa de punto: los torpedos pueden caer antes de llegar
        const icpt = w.kind === 'misil' && hit && r() < 0.12 + (tgt2.hull.size >= 13 ? 0.15 : 0) + (tgt2.orden === 'escudos' ? 0.05 : 0) + (tgt2.side === 'P' ? 0.05 * (rec.ours.mods.defensa ?? 0) : 0);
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
    if (record && step % (map ? 3 : 2) === (map ? 2 : 1)) snap(t);
  }
  if (record) snap(t + DT);
  // en el parte no cuentan los señuelos ni tus plataformas orbitales (no son naves de la flota)
  const origP = ents.filter((e) => e.orig === 'P' && real(e) && !(e.speed === 0 && (e.cls === 'bateria' || e.cls === 'antiaerea')));
  const origE = ents.filter((e) => e.orig === 'E' && big(e));
  const pAlive = ents.filter((e) => e.side === 'P' && real(e) && e.alive && !e.fled && !e.hull.civil);
  const eAlive = ents.filter((e) => e.side === 'E' && real(e) && e.alive && !e.fled);
  let winner: NavalResult['winner'] = null;
  if (!eAlive.length) winner = 'P';
  else if (!pAlive.length) winner = 'E';
  else {
    // tiempo agotado: se retira quien ha perdido más
    const frac = (s: 'P' | 'E') => {
      const l = ents.filter((e) => e.orig === s && big(e));
      return l.reduce((a, e) => a + (e.alive && !e.fled && e.side === s ? e.hp : 0), 0) / Math.max(1, l.reduce((a, e) => a + e.maxHp, 0));
    };
    winner = frac('P') >= frac('E') ? 'P' : 'E';
  }
  // escuadras: siguen vivas las de tus naves a flote (y las capturadas); si ganas, recoges las cápsulas a la deriva y
  // las lanchas en vuelo. Las que estaban a bordo de una nave que estalló, o abordando cuando acabó, se pierden.
  const aboard = ents.filter((e) => e.alive && e.side === 'P' && big(e) && !(e.captured && e.jumped)).reduce((a, e) => a + e.sq, 0);
  const floating = ents.filter((e) => e.alive && e.side === 'P' && (e.pod || e.boat)).reduce((a, e) => a + (e.pod?.troops ?? (e.boat?.back ? e.boat.troops : 0)), 0);
  const rescued = winner === 'P' ? ents.filter((e) => e.alive && e.side === 'P' && e.pod?.drift).reduce((a, e) => a + e.pod!.troops, 0) : 0;
  const troopsLostP = Math.max(0, (rec.ours.troops ?? 0) - aboard - (winner === 'P' ? floating : 0));
  const lostP: Record<string, number> = {};
  for (const e of origP) if (!e.alive || e.side !== 'P') lostP[e.cls] = (lostP[e.cls] ?? 0) + 1;
  const takenE = origE.filter((e) => e.side === 'P');
  const taken = takenE.filter((e) => e.alive && !e.fled);
  const result: NavalResult = {
    winner,
    lostP,
    killedE: origE.filter((e) => !e.alive || e.side === 'P').reduce((a, e) => a + e.hull.str, 0),
    fled: origP.filter((e) => e.fled).length,
    survivorsE: origE.filter((e) => e.alive && e.side === 'E').length,
    ...(takenE.length ? { captured: takenE.length, capturedStr: takenE.reduce((a, e) => a + e.hull.str, 0) } : {}),
    ...(taken.length ? { taken: taken.map((e) => ({ name: e.name, str: e.hull.str, mobile: e.hull.speed > 0 })) } : {}),
    ...(origP.some((e) => e.jumped && e.side === 'P') ? { jumpedP: origP.filter((e) => e.jumped && e.side === 'P').length } : {}),
    ...(origE.some((e) => e.jumped && e.side === 'E') ? { jumpedE: origE.filter((e) => e.jumped && e.side === 'E').length } : {}),
    ...(nAsaltos ? { asaltos: nAsaltos } : {}),
    ...(minasDmg >= 1 ? { minas: Math.round(minasDmg) } : {}),
    ...(troopsLostP >= 0.5 ? { troopsLost: Math.min(rec.ours.troops ?? 0, Math.round(troopsLostP)) } : {}),
    ...(rescued >= 0.5 ? { rescued: Math.round(rescued) } : {}),
  };
  return { result, frames, shots, evs, ents, mines: mines.map((m) => ({ ...m })), ...(pausa ? { pausa } : {}) };
}
