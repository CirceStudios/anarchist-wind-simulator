// 🛡 HITO 4 — GUARNICIÓN Y LEGIONES
// · Guarnición: búnkeres, misiles antiaéreos, escudo planetario y campos de minas (más la batería orbital de Obras).
//   Cuanta más defensa, más difícil es saquear o conquistar el mundo, y más se desgastan los asediadores.
// · Legiones: listas de ejército de 1.000, 2.000 o 3.000 puntos con las reglas de 40k (puntos por datasheet y tamaño de
//   escuadra, opciones de armas, regla de tres, un Señor de la Guerra). Se reclutan en Roca Negra, se embarcan en
//   transportes, desembarcan como guarnición o asaltan. Las unidades de tu legión de verdad (las del tablero) van a la
//   batalla; el resto pesa en la guarnición y en el poder de la legión. Cada datasheet tiene hueco para su foto
//   (public/unidades/<clave>.jpg).
import { bagText, canPay, canPayAt, galaxy, lackAt, payAt, gstate, log, ownerOf, pay, save, type GRes, type GState } from './estado';
import { getLang, L } from '../../i18n';
import { ECO, x100 } from './escala';
import { eco } from './economia';
import { lessMult, lockReason } from './tecnologia';
import { fl, fleetById, moveFleet, recruitBlock as recruitBlockSquad, troopCap, troopCost, TROOP_LABOR, type Fleet } from './flotas';
import { obras } from './obras';
import { ANARCHIST_WIND_UNITS } from '../../data/anarchistWindArmy';
import { SIEGE_UNITS } from '../../data/siegeLegion';

type Bag = Partial<Record<GRes, number>>;

// ───────── guarnición ─────────
export type DefKind = 'bunker' | 'antiaerea' | 'escudo' | 'minas';
export const DEFS: Record<DefKind, { name: string; sign: string; text: string; cost: Bag; labor: number; value: number }> = {
  bunker: {
    get name() { return L('Búnkeres', 'Bunkers'); },
    sign: '🧱',
    get text() { return L('Red de búnkeres y trincheras: la infantería enemiga se desangra.', 'Network of bunkers and trenches: enemy infantry bleeds out.'); },
    cost: x100({ ceramita: 12, armas: 4 }),
    labor: ECO,
    value: 2,
  },
  antiaerea: {
    get name() { return L('Misiles antiaéreos', 'Anti-air missiles'); },
    sign: '🚀',
    get text() { return L('Baterías de misiles tierra-aire: derriban lanzaderas y cazas del invasor. En las batallas navales del sistema, una plataforma antiaérea por nivel derriba cazas, bombarderos y lanchas.', 'Surface-to-air missile batteries: shoot down invader shuttles and fighters. In the system’s naval battles, one flak platform per level shoots down fighters, bombers and boarding craft.'); },
    cost: x100({ ceramita: 8, explosivos: 6 }),
    labor: ECO,
    value: 1.5,
  },
  escudo: {
    get name() { return L('Escudo planetario', 'Planetary shield'); },
    sign: '🔰',
    get text() { return L('Generador de escudo de vacío: el bombardeo orbital rebota. En las batallas navales, +50 % de escudo por nivel para tus plataformas orbitales.', 'Void shield generator: orbital bombardment bounces off. In naval battles, +50% shields per level for your orbital platforms.'); },
    cost: x100({ ceramita: 15, diamantes: 3, materia: 2 }),
    labor: 2 * ECO,
    value: 3,
  },
  minas: {
    get name() { return L('Campos de minas', 'Minefields'); },
    sign: '💣',
    get text() { return L('Minas orbitales y terrestres: cada desembarco cuesta caro. En las batallas navales, un campo de minas cubre el mundo por donde llega el enemigo.', 'Orbital and ground mines: every landing pays a heavy price. In naval battles, a minefield covers the world where the enemy comes in.'); },
    cost: x100({ explosivos: 8, armas: 2 }),
    labor: ECO,
    value: 1,
  },
};
export const DEF_ORDER: DefKind[] = ['bunker', 'antiaerea', 'escudo', 'minas'];
export const DEF_MAX = 3;
export interface Legion {
  id: string;
  name: string;
  cap: 1000 | 2000 | 3000;
  entries: Entry[];
  at?: string; // sistema donde está (guarnición o Roca Negra)
  fleet?: string; // flota que la lleva
  recruited: boolean;
  training?: number; // turnos que le quedan en los cuarteles
  elite?: boolean; // 🎖 legión de élite (Legión de Hierro): sus veteranos ganan el doble de experiencia; solo una
}
export interface Entry {
  uid: string;
  key: string; // datasheet
  size: number;
  gear: Record<string, string>; // ranura → opción
  warlord?: boolean;
}
interface GuState {
  def: Record<string, Partial<Record<DefKind, number>>>;
  legions: Legion[];
  next: number;
  barr?: Barracks;
}
/** Cuarteles de Roca Negra: forman escuadras y legiones; cada nivel entrena una a la vez. */
export interface Barracks {
  lvl: number; // plazas de instrucción (1 + niveles de la obra Cuartel)
  merged?: boolean;
  queue: { kind: 'escuadra' | 'legion'; id?: string; left: number; total: number }[];
}
export function gu(g: GState): GuState {
  const e = g as GState & { gu?: GuState };
  e.gu ??= { def: {}, legions: [], next: 1 };
  return e.gu;
}
export const defCost = (k: DefKind, lvl: number): Bag => Object.fromEntries(Object.entries(DEFS[k].cost).map(([r, v]) => [r, (v ?? 0) * lvl]));
export function defBlock(g: GState, sys: string, k: DefKind): string | null {
  if (ownerOf(g, sys) !== 'anarquia') return L('El sistema no es tuyo.', 'This system is not yours.');
  const lvl = (gu(g).def[sys]?.[k] ?? 0) + 1;
  if (lvl === 1) {
    const lock = lockReason(g, `def:${k}`);
    if (lock) return lock;
  }
  if (lvl > DEF_MAX) return L('Ya está al máximo.', 'Already at maximum.');
  if (eco(g).labor < DEFS[k].labor)
    return L(
      `Necesitas ${DEFS[k].labor.toLocaleString('es-ES')} de mano de obra libre.`,
      `You need ${DEFS[k].labor.toLocaleString('en-US')} free workforce.`,
    );
  const c = defCost(k, lvl);
  return canPayAt(g, sys, c) ? null : lackAt(g, sys, c);
}
export function buildDef(sys: string, k: DefKind): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = defBlock(g, sys, k);
  if (why) return why;
  const d = (gu(g).def[sys] ??= {});
  const lvl = (d[k] ?? 0) + 1;
  payAt(g, sys, defCost(k, lvl));
  eco(g).labor -= DEFS[k].labor;
  d[k] = lvl;
  save();
  return null;
}
/** Defensa total de un mundo: instalaciones, batería orbital y legiones de guarnición. */
export function defenseOf(g: GState, sys: string): number {
  const d = gu(g).def[sys] ?? {};
  let v = 0;
  for (const k of DEF_ORDER) v += (d[k] ?? 0) * DEFS[k].value;
  v += 2 * (obras(g).sys[sys]?.bateria ?? 0);
  for (const l of gu(g).legions) if (l.recruited && !l.fleet && l.at === sys) v += legionPts(l) / 250;
  return Math.round(v * 10) / 10;
}

// ───────── catálogo de datasheets ─────────
export type Role = 'Cuartel general' | 'Línea' | 'Élite' | 'Ataque rápido' | 'Apoyo pesado' | 'Transporte';
export interface Profile {
  name: string;
  range: string; // "24\"" o "Melé"
  a: string;
  skill: string; // HA/HP
  s: string;
  ap: string;
  d: string;
  kw?: string;
}
export interface Sheet {
  key: string;
  name: string;
  role: Role;
  sizes: { n: number; pts: number }[];
  stats: { M: string; T: number; Sv: string; W: number; Ld: string; OC: number };
  keywords: string[];
  slots: { name: string; options: Profile[] }[];
  engine?: boolean; // existe en el tablero (tu legión de verdad)
  character?: boolean;
  transport?: number; // capacidad en miniaturas
}
const P = (name: string, range: string, a: string, skill: string, s: string, ap: string, d: string, kw?: string): Profile => ({ name, range, a, skill, s, ap, d, kw });
/** Las unidades del tablero (tus miniaturas): datos reales del ejército. */
function engineSheets(): Sheet[] {
  const role = (k: string[]): Role => (k.includes('CHARACTER') ? 'Cuartel general' : k.includes('VEHICLE') || k.includes('MONSTER') ? 'Apoyo pesado' : k.includes('BATTLELINE') ? 'Línea' : 'Élite');
  return [...ANARCHIST_WIND_UNITS, ...SIEGE_UNITS].map((u) => ({
    key: u.id,
    name: u.name,
    role: u.id === 'legionaries' ? 'Línea' : role(u.keywords ?? []),
    sizes: [{ n: u.modelsCount, pts: u.points }],
    stats: { M: `${u.stats.movement}"`, T: u.stats.toughness, Sv: `${u.stats.save}+`, W: u.stats.woundsPerModel, Ld: `${u.stats.leadership}+`, OC: u.stats.oc },
    keywords: u.keywords ?? [],
    slots: [
      {
        name: 'Armas',
        options: u.weapons.map((w) =>
          P(
            w.name,
            w.type === 'MELEE' ? 'Melé' : `${w.rangeInches ?? 0}"`,
            String(w.attacks),
            w.skill == null ? 'N/A' : `${w.skill}+`,
            String(w.strength),
            w.ap ? `-${Math.abs(w.ap)}` : '0',
            String(w.damage),
            (w.abilities ?? []).join(', ').replace(/_/g, ' '),
          ),
        ),
      },
    ],
    engine: true,
    character: (u.keywords ?? []).includes('CHARACTER'),
  }));
}
const EXTRA: Sheet[] = [
  {
    key: 'cultist_mob',
    get name() { return L('Cultist Mob (otra banda)', 'Cultist Mob (other warband)'); },
    role: 'Línea',
    sizes: [
      { n: 10, pts: 50 },
      { n: 20, pts: 100 },
    ],
    stats: { M: '6"', T: 3, Sv: '6+', W: 1, Ld: '7+', OC: 1 },
    keywords: ['INFANTRY', 'BATTLELINE', 'DAMNED'],
    slots: [
      { name: 'Distancia', options: [P('Autogun', '24"', '1', '4+', '3', '0', '1', 'RAPID FIRE 1'), P('Autopistol', '12"', '1', '4+', '3', '0', '1', 'PISTOL')] },
      { name: 'Especial', options: [P('Heavy stubber', '36"', '3', '4+', '4', '0', '1', 'RAPID FIRE 3'), P('Flamer', '12"', 'D6', 'N/A', '4', '0', '1', 'TORRENT')] },
    ],
  },
  {
    key: 'legionaries_band',
    get name() { return L('Legionaries (otra banda)', 'Legionaries (other warband)'); },
    role: 'Línea',
    sizes: [
      { n: 5, pts: 90 },
      { n: 10, pts: 180 },
    ],
    stats: { M: '6"', T: 4, Sv: '3+', W: 2, Ld: '6+', OC: 2 },
    keywords: ['INFANTRY', 'BATTLELINE'],
    slots: [
      {
        name: 'Distancia',
        options: [
          P('Boltgun', '24"', '2', '3+', '4', '0', '1', 'RAPID FIRE 1'),
          P('Plasma gun', '24"', '1', '3+', '7', '-2', '1', 'RAPID FIRE 1'),
          P('Heavy bolter', '36"', '3', '3+', '5', '-1', '2', 'SUSTAINED HITS 1'),
        ],
      },
      { name: 'Melé', options: [P('Astartes chainsword', 'Melé', '4', '3+', '4', '-1', '1'), P('Heavy melee weapon', 'Melé', '3', '3+', '6', '-1', '2')] },
    ],
  },
  {
    key: 'chaos_lord',
    name: 'Chaos Lord',
    role: 'Cuartel general',
    sizes: [{ n: 1, pts: 90 }],
    stats: { M: '6"', T: 4, Sv: '3+', W: 5, Ld: '6+', OC: 1 },
    keywords: ['INFANTRY', 'CHARACTER'],
    character: true,
    slots: [
      { name: 'Distancia', options: [P('Plasma pistol', '12"', '1', '2+', '7', '-2', '1', 'PISTOL'), P('Combi-bolter', '24"', '2', '2+', '4', '0', '1', 'RAPID FIRE 2')] },
      { name: 'Melé', options: [P('Exalted chainblade', 'Melé', '6', '2+', '5', '-2', '2'), P('Daemon hammer', 'Melé', '4', '3+', '8', '-2', '3')] },
    ],
  },
  {
    key: 'dark_apostle',
    name: 'Dark Apostle',
    role: 'Cuartel general',
    sizes: [{ n: 1, pts: 75 }],
    stats: { M: '6"', T: 4, Sv: '3+', W: 4, Ld: '6+', OC: 1 },
    keywords: ['INFANTRY', 'CHARACTER', 'PRIEST'],
    character: true,
    slots: [{ name: 'Armas', options: [P('Accursed crozius', 'Melé', '4', '2+', '6', '-1', '2')] }],
  },
  {
    key: 'daemon_prince',
    name: 'Daemon Prince',
    role: 'Cuartel general',
    sizes: [{ n: 1, pts: 180 }],
    stats: { M: '8"', T: 10, Sv: '2+', W: 10, Ld: '6+', OC: 3 },
    keywords: ['MONSTER', 'CHARACTER', 'DAEMON'],
    character: true,
    slots: [
      { name: 'Distancia', options: [P('Infernal cannon', '24"', '3', '2+', '5', '-1', '2')] },
      { name: 'Melé', options: [P('Hellforged weapons', 'Melé', '6', '2+', '8', '-2', '3'), P('Daemonic talons', 'Melé', '8', '2+', '6', '-1', '2')] },
    ],
  },

  {
    key: 'accursed_cultists',
    name: 'Accursed Cultists',
    role: 'Élite',
    sizes: [
      { n: 8, pts: 90 },
      { n: 16, pts: 180 },
    ],
    stats: { M: '6"', T: 5, Sv: '6+', W: 2, Ld: '7+', OC: 1 },
    keywords: ['INFANTRY', 'DAMNED'],
    slots: [{ name: 'Melé', options: [P('Hideous mutations', 'Melé', '4', '4+', '5', '-1', '1')] }],
  },
  {
    key: 'chosen',
    name: 'Chosen',
    role: 'Élite',
    sizes: [
      { n: 5, pts: 125 },
      { n: 10, pts: 250 },
    ],
    stats: { M: '6"', T: 4, Sv: '3+', W: 2, Ld: '6+', OC: 1 },
    keywords: ['INFANTRY'],
    slots: [
      { name: 'Distancia', options: [P('Combi-weapon', '24"', '1', '3+', '4', '0', '1', 'ANTI-INFANTRY 4+, DEVASTATING WOUNDS'), P('Plasma pistol', '12"', '1', '3+', '7', '-2', '1', 'PISTOL')] },
      { name: 'Melé', options: [P('Accursed weapon', 'Melé', '4', '3+', '5', '-2', '1'), P('Paired accursed weapons', 'Melé', '5', '3+', '5', '-2', '1', 'TWIN-LINKED')] },
    ],
  },
  {
    key: 'raptors',
    name: 'Raptors',
    role: 'Ataque rápido',
    sizes: [
      { n: 5, pts: 100 },
      { n: 10, pts: 200 },
    ],
    stats: { M: '12"', T: 4, Sv: '3+', W: 2, Ld: '6+', OC: 1 },
    keywords: ['INFANTRY', 'JUMP PACK', 'FLY'],
    slots: [
      { name: 'Distancia', options: [P('Bolt pistol', '12"', '1', '3+', '4', '0', '1', 'PISTOL'), P('Plasma gun', '24"', '1', '3+', '7', '-2', '1', 'RAPID FIRE 1')] },
      { name: 'Melé', options: [P('Astartes chainsword', 'Melé', '4', '3+', '4', '-1', '1')] },
    ],
  },
  {
    key: 'warp_talons',
    name: 'Warp Talons',
    role: 'Ataque rápido',
    sizes: [
      { n: 5, pts: 125 },
      { n: 10, pts: 250 },
    ],
    stats: { M: '12"', T: 4, Sv: '3+', W: 2, Ld: '6+', OC: 1 },
    keywords: ['INFANTRY', 'JUMP PACK', 'FLY', 'DEEP STRIKE'],
    slots: [{ name: 'Melé', options: [P('Warp claws', 'Melé', '5', '3+', '5', '-2', '1', 'TWIN-LINKED')] }],
  },
  {
    key: 'chaos_spawn',
    name: 'Chaos Spawn',
    role: 'Ataque rápido',
    sizes: [{ n: 2, pts: 70 }],
    stats: { M: '8"', T: 5, Sv: '4+', W: 4, Ld: '7+', OC: 1 },
    keywords: ['BEAST'],
    slots: [{ name: 'Melé', options: [P('Hideous mutations', 'Melé', 'D6+2', '4+', '5', '-1', '2')] }],
  },
  {
    key: 'helbrute',
    name: 'Helbrute',
    role: 'Apoyo pesado',
    sizes: [{ n: 1, pts: 140 }],
    stats: { M: '6"', T: 9, Sv: '2+', W: 8, Ld: '6+', OC: 3 },
    keywords: ['VEHICLE', 'WALKER'],
    slots: [
      {
        name: 'Brazo de fuego',
        options: [
          P('Multi-melta', '18"', '2', '3+', '9', '-4', 'D6', 'MELTA 2'),
          P('Reaper autocannon', '36"', '4', '3+', '7', '-1', '2', 'SUSTAINED HITS 1'),
          P('Twin lascannon', '48"', '1', '3+', '12', '-3', 'D6+1', 'TWIN-LINKED'),
        ],
      },
      { name: 'Brazo de melé', options: [P('Helbrute fist', 'Melé', '5', '3+', '12', '-2', '3'), P('Helbrute hammer', 'Melé', '3', '4+', '14', '-3', 'D6+1')] },
    ],
  },

  {
    key: 'venomcrawler',
    name: 'Venomcrawler',
    role: 'Apoyo pesado',
    sizes: [{ n: 1, pts: 120 }],
    stats: { M: '10"', T: 9, Sv: '3+', W: 10, Ld: '6+', OC: 3 },
    keywords: ['VEHICLE', 'DAEMON', 'DAEMON ENGINE'],
    slots: [{ name: 'Armas', options: [P('Excruciator cannon', '36"', 'D3', '3+', '10', '-2', '2', 'BLAST')] }],
  },
  {
    key: 'rhino',
    name: 'Chaos Rhino',
    role: 'Transporte',
    sizes: [{ n: 1, pts: 75 }],
    stats: { M: '12"', T: 9, Sv: '3+', W: 10, Ld: '6+', OC: 2 },
    keywords: ['VEHICLE', 'TRANSPORT', 'DEDICATED TRANSPORT'],
    transport: 12,
    slots: [{ name: 'Armas', options: [P('Combi-bolter', '24"', '2', '3+', '4', '0', '1', 'RAPID FIRE 2'), P('Havoc launcher', '48"', 'D6', '3+', '5', '0', '1', 'BLAST')] }],
  },
  {
    key: 'land_raider',
    name: 'Chaos Land Raider',
    role: 'Transporte',
    sizes: [{ n: 1, pts: 240 }],
    stats: { M: '10"', T: 12, Sv: '2+', W: 16, Ld: '6+', OC: 5 },
    keywords: ['VEHICLE', 'TRANSPORT'],
    transport: 10,
    slots: [{ name: 'Armas', options: [P('Soulshatter lascannon ×2', '48"', '2', '3+', '12', '-3', 'D6+1', 'TWIN-LINKED')] }],
  },
];
let sheetCache: Sheet[] | null = null;
export const SHEETS = (): Sheet[] => (sheetCache ??= [...engineSheets(), ...EXTRA]);
export const sheet = (key: string) => SHEETS().find((s) => s.key === key);
export const ROLE_ORDER: Role[] = ['Cuartel general', 'Línea', 'Élite', 'Ataque rápido', 'Apoyo pesado', 'Transporte'];

// ───────── legiones ─────────
export const entryPts = (e: Entry) => sheet(e.key)?.sizes.find((s) => s.n === e.size)?.pts ?? 0;
export const legionPts = (l: Legion) => l.entries.reduce((a, e) => a + entryPts(e), 0);
/** Escuadras de transporte que ocupa una legión (1 por cada 500 puntos, mínimo 1). */
export const legionSquads = (l: Legion) => Math.max(1, Math.ceil(legionPts(l) / 500));
export const legionCost = (l: Legion): Bag => {
  const p = legionPts(l);
  const k = lessMult(gstate(), 'reclutamiento');
  return { armas: Math.round(p * 2 * k), alimentos: Math.round(p * k), oro: Math.round((p / 2) * k) };
};
export const legionLabor = (l: Legion) => Math.round(legionPts(l) / 2);
/** Las reglas de construcción: puntos, regla de tres, un Señor de la Guerra, una sola copia de cada miniatura tuya. */
export function legionErrors(l: Legion): string[] {
  const out: string[] = [];
  const pts = legionPts(l);
  if (pts > l.cap) out.push(L(`Te pasas de puntos: ${pts}/${l.cap}.`, `Over points limit: ${pts}/${l.cap}.`));
  if (!l.entries.length) out.push(L('La legión está vacía.', 'The legion is empty.'));
  const count: Record<string, number> = {};
  for (const e of l.entries) count[e.key] = (count[e.key] ?? 0) + 1;
  for (const [k, n] of Object.entries(count)) {
    const s = sheet(k);
    if (!s) continue;
    if (s.engine && n > 1) out.push(L(`${s.name}: es una miniatura única de tu legión (máximo 1).`, `${s.name}: unique model of your legion (max 1).`));
    else if (n > (s.role === 'Línea' ? 6 : 3)) out.push(L(`${s.name}: máximo ${s.role === 'Línea' ? 6 : 3} (regla de tres).`, `${s.name}: max ${s.role === 'Línea' ? 6 : 3} (rule of three).`));
  }
  if (!l.entries.some((e) => sheet(e.key)?.character)) out.push(L('Falta un personaje que haga de Señor de la Guerra.', 'Missing a Character to serve as Warlord.'));
  else if (!l.entries.some((e) => e.warlord)) out.push(L('Elige un Señor de la Guerra (★).', 'Select a Warlord (★).'));
  for (const e of l.entries) {
    const s = sheet(e.key);
    if (s?.role === 'Transporte' && !l.entries.some((x) => x !== e && sheet(x.key)?.keywords.includes('INFANTRY'))) {
      out.push(L(`${s.name}: un transporte necesita infantería que llevar.`, `${s.name}: a transport needs infantry to carry.`));
      break;
    }
  }
  return out;
}
const edit = (fn: (g: GState) => string | null | void): string | null => {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const r = fn(g);
  save();
  return r ?? null;
};
export const newLegion = (cap: Legion['cap']) =>
  edit((g) => {
    const s = gu(g);
    const names = getLang() === 'en' ? ['Broken', 'Masterless', 'Iron', 'Ash', 'Hungry', 'Void', 'Crimson'] : ['Rota', 'Sin Amo', 'del Hierro', 'de Ceniza', 'Hambrienta', 'del Vacío', 'Escarlata'];
    s.legions.push({ id: `lg${s.next++}`, name: getLang() === 'en' ? `${names[s.next % 7]} Legion` : `Legión ${names[s.next % 7]}`, cap, entries: [], recruited: false });
  });
export const legionById = (g: GState, id: string) => gu(g).legions.find((l) => l.id === id);
/** 🎖 Nombra legión de élite a esta (solo una a la vez): sus veteranos suben de rango el doble de rápido. */
export const setElite = (id: string) =>
  edit((g) => {
    const lock = lockReason(g, 'nuevo:legion_elite');
    if (lock) return lock;
    const l = legionById(g, id)!;
    const on = !l.elite;
    for (const x of gu(g).legions) x.elite = undefined;
    if (on) l.elite = true;
  });
export const renameLegion = (id: string, name: string) => edit((g) => void (legionById(g, id)!.name = name.slice(0, 40) || L('Legión', 'Legion')));
export const setCap = (id: string, cap: Legion['cap']) =>
  edit((g) => {
    const l = legionById(g, id)!;
    if (l.recruited && cap < l.cap) return L('Una legión reclutada no puede encoger.', 'A recruited legion cannot shrink.');
    l.cap = cap;
  });
export const addEntry = (id: string, key: string) =>
  edit((g) => {
    const l = legionById(g, id)!;
    if (l.recruited) return L('Ya está reclutada: crea otra legión.', 'Already recruited: create another legion.');
    const s = sheet(key)!;
    const gear = Object.fromEntries(s.slots.map((sl) => [sl.name, sl.options[0].name]));
    const e: Entry = { uid: `e${gu(g).next++}`, key, size: s.sizes[0].n, gear };
    if (s.character && !l.entries.some((x) => x.warlord)) e.warlord = true;
    l.entries.push(e);
  });
export const removeEntry = (id: string, uid: string) =>
  edit((g) => {
    const l = legionById(g, id)!;
    if (l.recruited) return L('Ya está reclutada.', 'Already recruited.');
    l.entries = l.entries.filter((e) => e.uid !== uid);
  });
export const setEntry = (id: string, uid: string, patch: Partial<Entry>) =>
  edit((g) => {
    const l = legionById(g, id)!;
    if (l.recruited && patch.size !== undefined) return L('Ya está reclutada.', 'Already recruited.');
    const e = l.entries.find((x) => x.uid === uid)!;
    if (patch.warlord) for (const x of l.entries) x.warlord = false;
    Object.assign(e, patch);
  });
export const deleteLegion = (id: string) =>
  edit((g) => {
    const l = legionById(g, id)!;
    if (l.fleet) return L('Desembárcala antes.', 'Disembark it first.');
    gu(g).legions = gu(g).legions.filter((x) => x !== l);
  });
/** ¿Lleva vehículos, ingenios o monstruos (artillería y apoyo pesado)? */
export const needsHeavy = (l: Legion) =>
  l.entries.some((e) => {
    const k = SHEETS().find((x) => x.key === e.key)?.keywords ?? [];
    return k.includes('VEHICLE') || (k.includes('MONSTER') && !k.includes('CHARACTER'));
  });
/** ¿Hay una fábrica de armamento pesado en Roca Negra? */
export const heavyFactory = (g: GState) => Object.entries(eco(g).inst).some(([k, list]) => k.startsWith(`${galaxy(g).home}:`) && list.some((i) => i.k === 'pesada'));
export function recruitBlock(g: GState, l: Legion): string | null {
  if (l.recruited) return L('Ya está reclutada.', 'Already recruited.');
  const err = legionErrors(l);
  if (err.length) return err[0];
  if (ownerOf(g, galaxy(g).home) !== 'anarquia') return L('Sin Roca Negra no hay dónde reclutar.', 'Without Black Rock there is nowhere to recruit.');
  if (needsHeavy(l) && !heavyFactory(g)) return L('Vehículos, monstruos y artillería necesitan una Fábrica de armamento pesado en Roca Negra.', 'Vehicles, monsters and artillery need a Heavy Weapons Factory on Black Rock.');
  if (eco(g).labor < legionLabor(l))
    return L(
      `Necesitas ${legionLabor(l).toLocaleString('es-ES')} de mano de obra libre.`,
      `You need ${legionLabor(l).toLocaleString('en-US')} free workforce.`,
    );
  return canPay(g, legionCost(l)) ? null : L(`Necesitas ${bagText(legionCost(l))}.`, `You need ${bagText(legionCost(l))}.`);
}
export const recruitLegion = (id: string) =>
  edit((g) => {
    const l = legionById(g, id)!;
    const why = recruitBlock(g, l) ?? barrBlock(g);
    if (why) return why;
    pay(g, legionCost(l));
    eco(g).labor -= legionLabor(l);
    l.recruited = true; // ya no se puede editar: está en los cuarteles
    const t = legionTurns(l);
    l.training = t;
    barr(g).queue.push({ kind: 'legion', id: l.id, left: t, total: t });
    log(g, 'sistema', L(`⚔ ${l.name} (${legionPts(l)} pts) entra en los cuarteles de Roca Negra.`, `⚔ ${l.name} (${legionPts(l)} pts) enters the barracks on Black Rock.`));
  });

// ───────── cuarteles ─────────
/** Los cuarteles de Roca Negra instruyen 1 unidad a la vez, más 1 por cada nivel de la obra «Cuartel» en tus sectores. */
export const cuartelLevels = (g: GState) => Object.values(obras(g).sys).reduce((a, o) => a + (o.cuartel ?? 0), 0);
export function barr(g: GState): Barracks {
  const b = (gu(g).barr ??= { lvl: 1, queue: [] });
  // partidas de la fase 4: los niveles comprados de cuartel pasan a la obra Cuartel de Roca Negra
  if (!b.merged) {
    if (b.lvl > 1) {
      const o = (obras(g).sys[galaxy(g).home] ??= {});
      o.cuartel = Math.min(2, (o.cuartel ?? 0) + b.lvl - 1);
    }
    b.merged = true;
  }
  b.lvl = 1 + cuartelLevels(g);
  return b;
}
/** Lo que admite la cola de los cuarteles (entrenan a la vez tantos como su nivel). */
export const barrQueueMax = (lvl: number) => lvl * 3;
export const SQUAD_TURNS = 1;
/** Turnos de instrucción de una legión: 1 más 1 por cada 500 puntos. */
export const legionTurns = (l: Legion) => 1 + legionSquads(l);
export function barrBlock(g: GState): string | null {
  const b = barr(g);
  return b.queue.length >= barrQueueMax(b.lvl)
    ? L(
        `La cola de los cuarteles está llena (${barrQueueMax(b.lvl)}): levanta o amplía un Cuartel (obras militares de cualquier sector).`,
        `Barracks queue is full (${barrQueueMax(b.lvl)}): build or upgrade a Barracks (military works in any sector).`,
      )
    : null;
}
/** Encarga una escuadra a los cuarteles (se paga ya; sale al terminar la instrucción). */
/** Cambia el orden de la cola de los cuarteles. */
export function moveBarr(i: number, dir: -1 | 1): void {
  const g = gstate();
  const q = g && barr(g).queue;
  const k = i + dir;
  if (!g || !q || k < 0 || k >= q.length) return;
  [q[i], q[k]] = [q[k], q[i]];
  save();
}
export function trainSquad(): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = recruitBlockSquad(g) ?? barrBlock(g);
  if (why) return why;
  pay(g, troopCost());
  eco(g).labor -= TROOP_LABOR;
  barr(g).queue.push({ kind: 'escuadra', left: SQUAD_TURNS, total: SQUAD_TURNS });
  save();
  return null;
}
function barracksTurn(g: GState, notes: string[]) {
  const b = barr(g);
  if (ownerOf(g, galaxy(g).home) !== 'anarquia') return;
  for (const q of b.queue.slice(0, b.lvl)) q.left -= 1;
  const done = b.queue.filter((q) => q.left <= 0);
  b.queue = b.queue.filter((q) => q.left > 0);
  for (const q of b.queue)
    if (q.kind === 'legion') {
      const l = legionById(g, q.id!);
      if (l) l.training = q.left;
    }
  let squads = 0;
  for (const q of done) {
    if (q.kind === 'escuadra') squads++;
    else {
      const l = legionById(g, q.id!);
      if (!l) continue;
      l.training = undefined;
      l.at = galaxy(g).home;
      notes.push(L(`⚔ ${l.name} (${legionPts(l)} pts) sale de los cuarteles y jura la causa en Roca Negra.`, `⚔ ${l.name} (${legionPts(l)} pts) leaves the barracks and swears fealty on Black Rock.`));
      log(g, 'sistema', L(`⚔ ${l.name} lista en Roca Negra.`, `⚔ ${l.name} ready on Black Rock.`));
    }
  }
  if (squads) {
    fl(g).troops += squads;
    notes.push(
      L(
        `🪖 ${squads} escuadra${squads > 1 ? 's' : ''} sale${squads > 1 ? 'n' : ''} de los cuarteles de Roca Negra.`,
        `🪖 ${squads} squad${squads > 1 ? 's' : ''} emerge${squads > 1 ? '' : 's'} from Black Rock’s barracks.`,
      ),
    );
  }
}

// ───────── embarque (protocolo del PDF) ─────────
export const freeRoom = (f: Fleet) => troopCap(f) - f.troops;
/** Transportes en órbita del sistema de la legión con sitio para ella. */
export const transportsHere = (g: GState, l: Legion) => fl(g).fleets.filter((f) => f.at === l.at && !f.prog && !f.legion && freeRoom(f) >= legionSquads(l));
/** Transportes tuyos en otra parte que podrían venir a buscarla. */
export const transportsNear = (g: GState, l: Legion) => fl(g).fleets.filter((f) => (f.at !== l.at || f.prog) && !f.legion && troopCap(f) >= legionSquads(l));
export const callTransport = (fleetId: string, l: Legion) => (l.at ? moveFleet(fleetId, l.at) : L('La legión no está en tierra.', 'The legion is not ashore.'));
export const embarkLegion = (id: string, fleetId: string) =>
  edit((g) => {
    const l = legionById(g, id)!;
    const f = fleetById(g, fleetId);
    if (!l.recruited || !l.at) return L('La legión no está en tierra.', 'The legion is not ashore.');
    if (!f || f.at !== l.at || f.prog) return L('El transporte tiene que estar en órbita del mismo sistema.', 'The transport must be in orbit at the same system.');
    if (f.legion) return L('Ese transporte ya lleva otra legión.', 'That transport is already carrying another legion.');
    if (freeRoom(f) < legionSquads(l)) return L(`No cabe: necesita ${legionSquads(l)} escuadras de bodega.`, `Won’t fit: requires ${legionSquads(l)} troop bays.`);
    f.troops += legionSquads(l);
    f.legion = l.id;
    l.fleet = f.id;
    l.at = undefined;
  });
export const disembarkLegion = (fleetId: string) =>
  edit((g) => {
    const f = fleetById(g, fleetId);
    const l = f?.legion ? legionById(g, f.legion) : undefined;
    if (!f || !l) return L('No lleva ninguna legión.', 'Not carrying any legion.');
    if (f.prog) return L('Espera a que llegue al sistema.', 'Wait until it reaches the system.');
    if (ownerOf(g, f.at) !== 'anarquia')
      return L('Solo puede desembarcar como guarnición en un sistema tuyo (en uno enemigo: «Asalto planetario»).', 'Can only disembark as a garrison on one of your systems (in an enemy one, use "Planetary Assault").');
    f.troops = Math.max(0, f.troops - legionSquads(l));
    f.legion = undefined;
    l.fleet = undefined;
    l.at = f.at;
  });
/** Escuadras de bodega que ocupa la legión que lleva una flota. */
export function legionReserve(g: GState, f: Fleet): number {
  const l = f.legion ? legionById(g, f.legion) : undefined;
  return l ? legionSquads(l) : 0;
}
/** Las unidades de tablero de la legión que lleva una flota (para preparar el asalto). */
export function legionArmy(g: GState, f: Fleet): string[] {
  const l = f.legion ? legionById(g, f.legion) : undefined;
  if (!l) return [];
  return [...new Set(l.entries.filter((e) => sheet(e.key)?.engine).map((e) => e.key))];
}

/** Fin de turno: legiones perdidas con su transporte y guarniciones de mundos caídos. */
export function guerraTurn(g: GState): string[] {
  const notes: string[] = [];
  barracksTurn(g, notes);
  const s = gu(g);
  for (const l of [...s.legions]) {
    if (l.fleet && !fleetById(g, l.fleet)) {
      s.legions = s.legions.filter((x) => x !== l);
      notes.push(L(`✝ ${l.name} se pierde con la flota que la transportaba.`, `✝ ${l.name} is lost along with its transport fleet.`));
    } else if (l.at && l.recruited && ownerOf(g, l.at) !== 'anarquia') {
      s.legions = s.legions.filter((x) => x !== l);
      notes.push(L(`✝ ${l.name} cae defendiendo ${galaxy(g).byId[l.at].name}.`, `✝ ${l.name} falls defending ${galaxy(g).byId[l.at].name}.`));
    }
  }
  for (const sys of Object.keys(s.def)) if (ownerOf(g, sys) !== 'anarquia') delete s.def[sys];
  return notes;
}
export const guerraSnapshot = (g: GState) => ({
  legiones: gu(g)
    .legions.filter((l) => l.recruited)
    .map((l) => ({ nombre: l.name, puntos: legionPts(l), donde: l.at ? galaxy(g).byId[l.at].name : 'embarcada' })),
  defensas: Object.entries(gu(g).def).map(([id]) => ({ sistema: galaxy(g).byId[id].name, defensa: defenseOf(g, id) })),
});
