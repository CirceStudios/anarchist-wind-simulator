// ⚓ COMBATE NAVAL (fase E). Una simulación en tiempo real que se mira pero no se controla: cada nave con su casco,
// sus escudos, su energía y sus armas (cinéticas, misiles, cañones de riel, cazas). Es determinista: con la misma
// semilla y la misma foto de las flotas sale siempre la misma batalla, así que se guarda solo la foto y se vuelve a
// simular para verla. Las flotas ganan experiencia: rango y, al final, legendariedad.
import { getLang, L } from '../../i18n';
import { rng } from './gen';
import type { ShipCls } from './flotas';

export type WKind = 'cinetico' | 'misil' | 'riel' | 'caza';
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

/** Tus naves en combate. */
export const HULLS: Record<ShipCls, HullDef> = {
  carguero: { get name() { return L('Carguero', 'Freighter'); }, hp: 30, shield: 0, energy: 2, speed: 38, size: 7, weapons: [], civil: true, str: 0 },
  granCarguero: { get name() { return L('Gran carguero', 'Heavy Freighter'); }, hp: 60, shield: 8, energy: 3, speed: 30, size: 10, weapons: [], civil: true, str: 0 },
  lanzadera: { get name() { return L('Lanzadera de asalto', 'Assault Lander'); }, hp: 34, shield: 6, energy: 3, speed: 55, size: 6, weapons: [K(2, 120)], str: 0.5 },
  barcaza: { get name() { return L('Barcaza de desembarco', 'Landing Barge'); }, hp: 55, shield: 12, energy: 3, speed: 36, size: 10, weapons: [K(3, 140)], str: 1 },
  crucero: { get name() { return L('Crucero de asalto', 'Assault Cruiser'); }, hp: 120, shield: 30, energy: 5, speed: 32, size: 13, weapons: [K(4), M(6)], str: 3 },
  corbeta: { get name() { return L('Corbeta', 'Corvette'); }, hp: 42, shield: 10, energy: 4, speed: 62, size: 7, weapons: [K(3, 150, 0.8), M(5)], str: 2 },
  destructor: { get name() { return L('Destructor', 'Destroyer'); }, hp: 105, shield: 25, energy: 6, speed: 46, size: 10, weapons: [K(4), M(7, 320, 3), M(7, 320, 3.4)], str: 4 },
  constructora: { get name() { return L('Nave de construcción', 'Construction Ship'); }, hp: 40, shield: 4, energy: 2, speed: 40, size: 8, weapons: [], civil: true, str: 0 },
  colonia: { get name() { return L('Nave colonia', 'Colony Ship'); }, hp: 50, shield: 6, energy: 2, speed: 34, size: 9, weapons: [], civil: true, str: 0 },
  cientifica: { get name() { return L('Nave científica', 'Science Vessel'); }, hp: 35, shield: 18, energy: 4, speed: 50, size: 7, weapons: [], civil: true, str: 0 },
  fortaleza: { get name() { return L('Fortaleza móvil', 'Mobile Fortress'); }, hp: 420, shield: 140, energy: 16, speed: 26, size: 20, weapons: [K(6, 200), K(6, 200), K(6, 200), M(10, 360), M(10, 360, 3.6)], hangar: 6, str: 14 },
  fragata: { get name() { return L('Fragata', 'Frigate'); }, hp: 165, shield: 50, energy: 9, speed: 38, size: 14, weapons: [K(5, 190), K(5, 190), M(8, 340)], hangar: 4, str: 7 },
};

/** Las naves de los demás, por facción y peso. */
export type EnemyFac = 'imperio' | 'tau' | 'orkos' | 'piratas' | 'defensa';
export const ENEMY_HULLS: Record<EnemyFac, HullDef[]> = {
  imperio: [
    { get name() { return L('Escolta Cobra', 'Cobra Escort'); }, hp: 40, shield: 12, energy: 0, speed: 58, size: 7, weapons: [K(3), M(6, 320, 4)], str: 1 },
    { get name() { return L('Fragata Sword', 'Sword Frigate'); }, hp: 80, shield: 25, energy: 0, speed: 44, size: 10, weapons: [K(4, 200), K(4, 200)], str: 2 },
    { get name() { return L('Crucero Lunar', 'Lunar Cruiser'); }, hp: 200, shield: 55, energy: 0, speed: 30, size: 16, weapons: [K(5, 210), K(5, 210), M(9, 360)], str: 4 },
  ],
  tau: [
    { name: 'Orca', hp: 36, shield: 18, energy: 0, speed: 64, size: 7, weapons: [K(3, 220, 1)], str: 1 },
    { name: 'Castellan', hp: 75, shield: 35, energy: 0, speed: 48, size: 10, weapons: [{ kind: 'riel', dmg: 9, range: 380, cd: 4 }, M(5)], str: 2 },
    { name: 'Lord Claw', hp: 170, shield: 60, energy: 0, speed: 34, size: 15, weapons: [{ kind: 'riel', dmg: 12, range: 400, cd: 3.5 }, M(7)], hangar: 3, str: 4 },
  ],
  orkos: [
    { name: 'Savage', hp: 45, shield: 0, energy: 0, speed: 60, size: 8, weapons: [K(4, 120, 0.7)], str: 1 },
    { name: 'Brute', hp: 95, shield: 0, energy: 0, speed: 52, size: 11, weapons: [K(6, 60, 0.8)], str: 2 },
    { name: 'Kroozer', hp: 230, shield: 10, energy: 0, speed: 32, size: 17, weapons: [K(5, 150), K(5, 150), M(8)], hangar: 3, str: 4 },
  ],
  piratas: [
    { get name() { return L('Corsario', 'Corsair'); }, hp: 34, shield: 6, energy: 0, speed: 64, size: 7, weapons: [K(3, 140)], str: 1 },
    { get name() { return L('Incursor', 'Raider'); }, hp: 58, shield: 12, energy: 0, speed: 50, size: 10, weapons: [K(4), M(4)], str: 2 },
  ],
  defensa: [
    { get name() { return L('Monitor del sistema', 'System Monitor'); }, hp: 70, shield: 20, energy: 0, speed: 40, size: 9, weapons: [K(4), M(6)], str: 1 },
    { get name() { return L('Plataforma de defensa', 'Defense Platform'); }, hp: 90, shield: 28, energy: 0, speed: 0, size: 13, weapons: [K(4, 220), M(7, 360, 4)], str: 2 },
  ],
};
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
export const NAVAL_XP = [0, 8, 22, 45, 80];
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
    if (s === 'laser') out.weapons.push({ kind: 'riel', dmg: 6, range: 300, cd: 1.8 } as Weapon);
    if (s === 'cinetico') out.weapons.push({ kind: 'cinetico', dmg: 5, range: 170, cd: 0.9 } as Weapon);
    if (s === 'misiles') out.weapons.push({ kind: 'misil', dmg: 9, range: 300, cd: 3.2 } as Weapon);
    if (s === 'escudo') out.shield = Math.round(out.shield * 1.25 + 4);
    if (s === 'blindaje') out.hp = Math.round(out.hp * 1.2);
  }
  out.hp = Math.max(1, Math.round((out.hp * hullPct) / 100));
  return out;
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
  turn: number;
  where: string;
  seed: number;
  ours: {
    name: string;
    ships: Partial<Record<ShipCls, number>>;
    mods: Partial<Record<ModKind, number>>;
    rank: number;
    tech?: { hp: number; hit: number };
    tpl?: Partial<Record<string, string[]>>; // taller naval: huecos de cada clase
    hull?: number; // integridad de los cascos al empezar
    edge?: number; // tecnología xenos interceptada a esta facción
  };
  theirs: { name: string; fac: EnemyFac; hulls: number[]; lvl?: number; doc?: string[] }; // doc: doctrinas de su facción (fase G) // lvl: nivel tecnológico enemigo (+10 % de casco cada uno)
  result?: NavalResult;
}
export interface Ent {
  id: number;
  side: 'P' | 'E';
  name: string;
  cls: string;
  hull: HullDef;
  hp: number;
  maxHp: number;
  sh: number;
  maxSh: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  ev: number;
  weapons: (Weapon & { t: number })[];
  fighter?: boolean;
  parent?: number;
  hangar: number;
  launchT: number;
  alive: boolean;
  fled: boolean;
  dmgK: number;
}
export interface Shot {
  t: number;
  from: number;
  to: number;
  kind: WKind;
  hit: boolean;
  fx: number;
  fy: number;
  tx: number;
  ty: number;
  dur: number;
}
export interface Frame {
  t: number;
  e: { id: number; x: number; y: number; hp: number; sh: number; alive: boolean; fled: boolean }[];
}
export interface NavalResult {
  winner: 'P' | 'E' | null;
  lostP: Record<string, number>; // tus naves perdidas por clase
  killedE: number; // fuerza enemiga destruida
  fled: number; // civiles que escaparon
  survivorsE: number;
}
const DT = 0.1;
const MAX_T = 70;

function build(rec: NavalRecord): Ent[] {
  const ents: Ent[] = [];
  const m = rec.ours.mods;
  const rk = rec.ours.rank;
  let id = 0;
  const ours = Object.entries(rec.ours.ships).flatMap(([c, n]) => Array.from({ length: n ?? 0 }, () => c as ShipCls));
  ours.forEach((c, i) => {
    const h = rec.ours.tpl?.[c] || rec.ours.hull !== undefined ? applyTpl(HULLS[c], rec.ours.tpl?.[c], rec.ours.hull ?? 100) : HULLS[c];
    const combat = !h.civil;
    const ws: (Weapon & { t: number })[] = h.weapons.map((w) => ({
      ...w,
      dmg: w.dmg * (w.kind === 'misil' ? 1 + 0.3 * (m.misiles ?? 0) : 1) * (1 + 0.06 * rk) * (rec.ours.edge ?? 1),
      t: 0.5 + (i % 5) * 0.3,
    }));
    if (combat && (m.riel ?? 0) > 0 && h.str >= 2) ws.push({ kind: 'riel', dmg: 8 * (m.riel ?? 0) * (1 + 0.06 * rk), range: 400, cd: 4, t: 1 + (i % 3) });
    const sh = h.shield * (1 + 0.25 * (m.escudos ?? 0));
    const hp = h.hp * (1 + 0.05 * rk + (rec.ours.tech?.hp ?? 0) / 100);
    ents.push({
      id: id++,
      side: 'P',
      name: h.name,
      cls: c,
      hull: h,
      hp,
      maxHp: hp,
      sh,
      maxSh: sh,
      x: -420 - (h.civil ? 80 : 0) - (i % 3) * 25,
      y: ((i % 7) - 3) * 55 + (i > 6 ? 20 : 0),
      vx: 0,
      vy: 0,
      speed: h.speed * (1 + 0.25 * (m.postquemadores ?? 0)),
      ev: 0.06 * (m.postquemadores ?? 0) + 0.02 * rk + (h.size <= 7 ? 0.08 : 0),
      weapons: ws,
      hangar: h.hangar ?? 0,
      launchT: 2,
      alive: true,
      fled: false,
      dmgK: 1,
    });
  });
  const pool = ENEMY_HULLS[rec.theirs.fac];
  const dn = (k: string) => (rec.theirs.doc ?? []).filter((x) => x === k).length;
  rec.theirs.hulls.forEach((hi, i) => {
    const h = pool[hi];
    ents.push({
      id: id++,
      side: 'E',
      name: h.name,
      cls: h.name,
      hull: h,
      hp: h.hp * (1 + 0.1 * (rec.theirs.lvl ?? 0) + 0.15 * dn('blindaje')),
      maxHp: h.hp * (1 + 0.1 * (rec.theirs.lvl ?? 0) + 0.15 * dn('blindaje')),
      sh: h.shield * (1 + 0.3 * dn('escudos')),
      maxSh: h.shield * (1 + 0.3 * dn('escudos')),
      x: 420 + (i % 3) * 25,
      y: ((i % 7) - 3) * 55,
      vx: 0,
      vy: 0,
      speed: h.speed,
      ev: (h.size <= 7 ? 0.08 : 0) + 0.06 * dn('sigilo'),
      weapons: h.weapons.map((w) => ({ ...w, dmg: w.dmg * (1 + 0.15 * dn('artilleria')), t: 0.8 + (i % 4) * 0.35 })),
      hangar: h.hangar ?? 0,
      launchT: 2.5,
      alive: true,
      fled: false,
      dmgK: 1,
    });
  });
  return ents;
}

/** Simula la batalla entera. Con `record` guarda fotogramas y disparos para el visor. */
export function simulate(rec: NavalRecord, record = false): { result: NavalResult; frames: Frame[]; shots: Shot[]; ents: Ent[] } {
  const r = rng(rec.seed);
  const ents = build(rec);
  const shots: Shot[] = [];
  const frames: Frame[] = [];
  const pending: { at: number; to: number; dmg: number; kind: WKind }[] = [];
  let nextId = ents.length;
  const live = (s: 'P' | 'E') => ents.filter((e) => e.side === s && e.alive && !e.fled);
  const armed = (s: 'P' | 'E') => live(s).some((e) => e.weapons.length);
  const snap = (t: number) => frames.push({ t, e: ents.map((e) => ({ id: e.id, x: Math.round(e.x), y: Math.round(e.y), hp: Math.round(e.hp), sh: Math.round(e.sh), alive: e.alive, fled: e.fled })) });
  const damage = (to: Ent, dmg: number, kind: WKind) => {
    if (!to.alive) return;
    let d = dmg;
    if (kind === 'riel') to.hp -= d;
    else {
      const toShield = kind === 'misil' ? d * 0.7 : d;
      const absorbed = Math.min(to.sh, toShield);
      to.sh -= absorbed;
      d -= absorbed;
      to.hp -= d;
    }
    if (to.hp <= 0) {
      to.hp = 0;
      to.alive = false;
    }
  };
  let t = 0;
  if (record) snap(0);
  for (let step = 0; t < MAX_T; step++) {
    t = step * DT;
    // se acaba cuando el enemigo no tiene armas o no te queda nada en el campo (los civiles que quedan siguen huyendo)
    if (!armed('E') || !live('P').length) break;
    // impactos de misiles que llegan
    for (let i = pending.length - 1; i >= 0; i--)
      if (pending[i].at <= t) {
        damage(ents[pending[i].to], pending[i].dmg, pending[i].kind);
        pending.splice(i, 1);
      }
    for (const e of ents) {
      if (!e.alive || e.fled) continue;
      const foes = live(e.side === 'P' ? 'E' : 'P');
      // los civiles huyen hacia su borde
      if (e.hull.civil) {
        e.x += (e.side === 'P' ? -1 : 1) * e.speed * DT;
        e.y += Math.sin(t * 0.7 + e.id) * 6 * DT;
        if (Math.abs(e.x) > 760) e.fled = true;
        continue;
      }
      if (!foes.length) continue;
      // blanco: el más cercano (los cazas, el que tengan más a mano)
      let tgt = foes[0];
      let bd = Infinity;
      for (const f of foes) {
        const d = (f.x - e.x) ** 2 + (f.y - e.y) ** 2 + (f.fighter && !e.fighter ? 40000 : 0);
        if (d < bd) {
          bd = d;
          tgt = f;
        }
      }
      const dist = Math.sqrt(bd);
      const want = e.fighter ? 25 : Math.min(...e.weapons.map((w) => w.range)) * 0.75;
      if (e.speed > 0) {
        const dx = (tgt.x - e.x) / (dist || 1);
        const dy = (tgt.y - e.y) / (dist || 1);
        const go = dist > want ? 1 : dist < want * 0.6 ? -0.6 : 0;
        // giro lateral para orbitar al blanco
        const side = ((e.id % 2) * 2 - 1) * 0.55;
        e.vx += ((dx * go - dy * side) * e.speed - e.vx) * 0.12;
        e.vy += ((dy * go + dx * side) * e.speed - e.vy) * 0.12;
        e.x += e.vx * DT;
        e.y += e.vy * DT;
        e.y = Math.max(-330, Math.min(330, e.y));
        e.x = Math.max(-780, Math.min(780, e.x));
      }
      // hangar: lanza cazas
      if (e.hangar > 0 && t >= e.launchT) {
        e.hangar -= 1;
        e.launchT = t + 1.5;
        const fh: HullDef = { get name() { return L('Caza', 'Fighter'); }, hp: 7, shield: 0, energy: 0, speed: 120, size: 3, weapons: [{ kind: 'caza', dmg: 1.6, range: 40, cd: 0.6 }], str: 0 };
        ents.push({
          id: nextId++,
          side: e.side,
          name: fh.name,
          cls: 'caza',
          hull: fh,
          hp: 7,
          maxHp: 7,
          sh: 0,
          maxSh: 0,
          x: e.x,
          y: e.y,
          vx: 0,
          vy: 0,
          speed: 120,
          ev: 0.3,
          weapons: fh.weapons.map((w) => ({ ...w, t: 0.3 })),
          fighter: true,
          parent: e.id,
          hangar: 0,
          launchT: 0,
          alive: true,
          fled: false,
          dmgK: 1,
        });
      }
      for (const w of e.weapons) {
        w.t -= DT;
        if (w.t > 0 || dist > w.range) continue;
        w.t = w.cd * (0.9 + r() * 0.2);
        const hit = r() < Math.max(0.15, 0.78 + (e.side === 'P' ? (rec.ours.tech?.hit ?? 0) / 100 : 0) - tgt.ev - (w.kind === 'misil' ? 0 : dist / w.range) * 0.18);
        const dur = w.kind === 'misil' ? dist / 260 : 0.18;
        if (record) shots.push({ t, from: e.id, to: tgt.id, kind: w.kind, hit, fx: e.x, fy: e.y, tx: tgt.x, ty: tgt.y, dur });
        if (!hit) continue;
        if (w.kind === 'misil') pending.push({ at: t + dur, to: tgt.id, dmg: w.dmg, kind: 'misil' });
        else damage(tgt, w.dmg, w.kind);
      }
      // regeneración de escudos
      if (e.maxSh) e.sh = Math.min(e.maxSh, e.sh + e.maxSh * (0.015 + 0.01 * (e.side === 'P' ? (rec.ours.mods.escudos ?? 0) : 0)) * DT);
    }
    if (record && step % 2 === 1) snap(t);
  }
  if (record) snap(t + DT);
  const big = (s: 'P' | 'E') => ents.filter((e) => e.side === s && !e.fighter);
  const pAlive = big('P').filter((e) => e.alive);
  const eAlive = big('E').filter((e) => e.alive);
  let winner: NavalResult['winner'] = null;
  if (!eAlive.length) winner = 'P';
  else if (!pAlive.length || !pAlive.some((e) => !e.hull.civil)) winner = 'E';
  else {
    // tiempo agotado: se retira quien ha perdido más
    const frac = (l: Ent[]) =>
      l.reduce((a, e) => a + (e.alive ? e.hp : 0), 0) /
      Math.max(
        1,
        l.reduce((a, e) => a + e.maxHp, 0),
      );
    winner = frac(big('P')) >= frac(big('E')) ? 'P' : 'E';
  }
  const lostP: Record<string, number> = {};
  for (const e of big('P')) if (!e.alive) lostP[e.cls] = (lostP[e.cls] ?? 0) + 1;
  const result: NavalResult = {
    winner,
    lostP,
    killedE: big('E')
      .filter((e) => !e.alive)
      .reduce((a, e) => a + e.hull.str, 0),
    fled: big('P').filter((e) => e.fled).length,
    survivorsE: eAlive.length,
  };
  return { result, frames, shots, ents };
}
