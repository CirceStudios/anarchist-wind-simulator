// 🌌 LA CRUZADA ANARQUISTA: el sector Ceniza-Austral, sus imperios, sus rutas de comercio y tu ascenso.
// Empiezas escondido en Roca Negra con dos legiones (la tuya, de asalto; la de Circe, de asedio) y solo puedes
// permitirte objetivos menores: apostarte en las rutas y asaltar convoyes. Con lo saqueado tomas tu primer mundo
// (Carcer-9, que pasará a llamarse "El nacimiento de The Anarchist Wind") y de ahí, a por el sector.
// El sector vive: el frente T'au–Imperio se mueve, los orkos asaltan, el Imperio refuerza escoltas y contraataca.
// Cada batalla es un turno de campaña. Estado en data/cruzada.json (junto al Templo).
import { CRUSADE_MAPS, isCrusadeMap, type CrusadeMapName } from '../data/crusadeMaps';
import type { BattleConfig } from './battle';
import { MAPS, SCENARIOS } from './battle';
import type { Game } from './game';
import { planOf, type Plan } from './planes';
import { FRIENDLY_TEMPLATES } from './battle';
import { recordVeterans } from './veteranos';
import { buyPrice, GEAR, GEAR_MAX, market, rollPrices, sellPrice, SHOP, siegeName } from './comercio';
import { adm, administer, build, buildBlock, pirateBroadcast, planetProd, structureBoons } from './administracion';
import { saveTemple, temple } from './templo';
import { legion, rankOf, unitName } from './veteranos';

// ───────── recursos ─────────
export type Res = 'ceramita' | 'alimentos' | 'armas' | 'explosivos' | 'oro' | 'diamantes' | 'adamantium' | 'materia';
export const RES: Res[] = ['ceramita', 'alimentos', 'armas', 'explosivos', 'oro', 'diamantes', 'adamantium', 'materia'];
export const RES_INFO: Record<Res, { name: string; sign: string; color: string }> = {
  ceramita: { name: 'Ceramita', sign: '🛡', color: '#cbd5e1' },
  alimentos: { name: 'Alimentos', sign: '🌾', color: '#a3e635' },
  armas: { name: 'Armas', sign: '🔫', color: '#f97316' },
  explosivos: { name: 'Explosivos', sign: '💥', color: '#ef4444' },
  oro: { name: 'Oro', sign: '🪙', color: '#facc15' },
  diamantes: { name: 'Diamantes', sign: '💎', color: '#67e8f9' },
  adamantium: { name: 'Adamantium', sign: '⬢', color: '#94a3b8' },
  materia: { name: 'Materia oscura', sign: '🌑', color: '#a855f7' },
};
type Bag = Partial<Record<Res, number>>;

// ───────── el sector ─────────
export type Fac = 'imperio' | 'tau' | 'orkos' | 'libre' | 'anarquia';
export const FAC_INFO: Record<Fac, { name: string; color: string; leader: string }> = {
  imperio: { name: 'Liga del Imperium', color: '#e5c07b', leader: 'Capitán Severus Varn y la Coronel Ilse Brandt' },
  tau: { name: "Imperio T'au", color: '#38bdf8', leader: 'Comandante Fuego Austral' },
  orkos: { name: 'Orkos de Grakkuz', color: '#65a30d', leader: 'Kaudillo Grakkuz' },
  libre: { name: 'Sin dueño', color: '#64748b', leader: '—' },
  anarquia: { name: 'The Anarchist Wind', color: '#dc2626', leader: 'El Rey Anarquista' },
};
export type PType = 'asteroide' | 'penal' | 'colmena' | 'forja' | 'agricola' | 'minero' | 'santuario' | 'fortaleza' | 'muerto';
export const TYPE_NAME: Record<PType, string> = {
  asteroide: 'Asteroide pirata',
  penal: 'Mundo penal',
  colmena: 'Mundo colmena',
  forja: 'Mundo forja',
  agricola: 'Mundo agrícola',
  minero: 'Mundo minero',
  santuario: 'Mundo santuario',
  fortaleza: 'Mundo fortaleza',
  muerto: 'Mundo muerto',
};
export interface Planet {
  id: string;
  name: string;
  sector: 0 | 1 | 2;
  x: number;
  y: number;
  type: PType;
  owner: Fac; // dueño inicial
  garrison: number; // 0–3
  prod: Bag;
  capital?: boolean;
  sm?: boolean; // guarnición de Space Marines (si no, Astra Militarum)
}
export const SECTORS = ['Confines de Varn', 'Frontera del Fuego Austral', 'Páramos de Grakkuz'];
export const BIRTH = 'carcer';
export const BIRTH_NAME = 'El nacimiento de The Anarchist Wind';

export const PLANETS: Planet[] = [
  // I · Confines de Varn (Imperio)
  { id: 'roca', name: 'Roca Negra', sector: 0, x: 8, y: 62, type: 'asteroide', owner: 'anarquia', garrison: 0, prod: { materia: 2 } },
  { id: 'carcer', name: 'Carcer-9', sector: 0, x: 17, y: 50, type: 'penal', owner: 'imperio', garrison: 1, prod: { explosivos: 3, armas: 3 } },
  { id: 'morrow', name: 'Morrow', sector: 0, x: 6, y: 37, type: 'muerto', owner: 'libre', garrison: 0, prod: { materia: 4 } },
  { id: 'ostrava', name: 'Ostrava', sector: 0, x: 30, y: 54, type: 'agricola', owner: 'imperio', garrison: 1, prod: { alimentos: 8 } },
  { id: 'kethis', name: 'Kethis', sector: 0, x: 40, y: 64, type: 'minero', owner: 'imperio', garrison: 1, prod: { diamantes: 4, oro: 2 } },
  { id: 'hespera', name: 'Hespera Prime', sector: 0, x: 28, y: 31, type: 'colmena', owner: 'imperio', garrison: 3, prod: { oro: 4, armas: 4 }, capital: true },
  { id: 'vaelor', name: 'Forja Vaelor', sector: 0, x: 12, y: 21, type: 'forja', owner: 'imperio', garrison: 2, prod: { ceramita: 5, adamantium: 3 } },
  { id: 'sanctum', name: 'Santuario de San Ilse', sector: 0, x: 23, y: 9, type: 'santuario', owner: 'imperio', garrison: 2, prod: { oro: 3, alimentos: 2 } },
  { id: 'varn', name: 'Bastión Varn', sector: 0, x: 41, y: 16, type: 'fortaleza', owner: 'imperio', garrison: 3, prod: { armas: 5, ceramita: 2 }, capital: true, sm: true },
  // II · Frontera del Fuego Austral (la gran guerra)
  { id: 'tessaly', name: 'Tessaly', sector: 1, x: 51, y: 43, type: 'colmena', owner: 'imperio', garrison: 2, prod: { oro: 3, alimentos: 3 } },
  { id: 'dunmoor', name: 'Dunmoor', sector: 1, x: 58, y: 22, type: 'fortaleza', owner: 'imperio', garrison: 3, prod: { armas: 5 }, sm: true },
  { id: 'aurea', name: 'Aurea', sector: 1, x: 54, y: 64, type: 'minero', owner: 'imperio', garrison: 1, prod: { oro: 5, diamantes: 2 } },
  { id: 'mortis', name: 'Puerta Mortis', sector: 1, x: 66, y: 57, type: 'muerto', owner: 'libre', garrison: 0, prod: { materia: 5 } },
  { id: 'velkara', name: "Velk'ara", sector: 1, x: 71, y: 31, type: 'forja', owner: 'tau', garrison: 2, prod: { ceramita: 4, adamantium: 3 } },
  { id: 'shavor', name: "Sha'vor", sector: 1, x: 77, y: 50, type: 'agricola', owner: 'tau', garrison: 1, prod: { alimentos: 7 } },
  { id: 'falshia', name: "Fal'shia", sector: 1, x: 69, y: 9, type: 'santuario', owner: 'tau', garrison: 1, prod: { diamantes: 3 } },
  { id: 'korvesa', name: "Nexo Kor'vesa", sector: 1, x: 81, y: 22, type: 'fortaleza', owner: 'tau', garrison: 3, prod: { adamantium: 4, armas: 3 }, capital: true },
  // III · Páramos de Grakkuz (Orkos)
  { id: 'chatarra', name: 'Chatarra', sector: 2, x: 93, y: 12, type: 'forja', owner: 'orkos', garrison: 2, prod: { explosivos: 5, adamantium: 2 } },
  { id: 'grakkuz', name: 'Grakkuz Prime', sector: 2, x: 104, y: 30, type: 'fortaleza', owner: 'orkos', garrison: 3, prod: { armas: 6, explosivos: 4 }, capital: true },
  { id: 'fungal', name: 'Hondonada Fúngica', sector: 2, x: 90, y: 45, type: 'agricola', owner: 'orkos', garrison: 1, prod: { alimentos: 6 } },
  { id: 'rokk', name: 'Rokk Rojo', sector: 2, x: 113, y: 49, type: 'minero', owner: 'orkos', garrison: 1, prod: { explosivos: 3, diamantes: 2 } },
  { id: 'gork', name: 'Agujero de Gork', sector: 2, x: 114, y: 12, type: 'santuario', owner: 'orkos', garrison: 2, prod: { materia: 4 } },
  { id: 'zog', name: 'Zog', sector: 2, x: 97, y: 59, type: 'muerto', owner: 'orkos', garrison: 1, prod: { materia: 3 } },
  { id: 'ojo', name: 'Ojo del Abismo', sector: 2, x: 104, y: 68, type: 'muerto', owner: 'libre', garrison: 0, prod: { materia: 8 } },
  { id: 'ferrum', name: 'Ferrum Nadir', sector: 2, x: 116, y: 64, type: 'forja', owner: 'imperio', garrison: 2, prod: { adamantium: 5 } },
];
export const P = Object.fromEntries(PLANETS.map((p) => [p.id, p])) as Record<string, Planet>;

export interface Route {
  id: string;
  name: string;
  a: string;
  b: string;
  owner: Fac;
  cargo: Res[];
  escort: number; // 1 ligera · 2 media · 3 pesada
  temp?: number; // ruta temporal: turno en que desaparece
}
export const ROUTES: Route[] = [
  { id: 'diezmo', name: 'Ruta del Diezmo', a: 'hespera', b: 'carcer', owner: 'imperio', cargo: ['armas', 'alimentos', 'explosivos'], escort: 1 },
  { id: 'vaelor', name: 'Ruta de Vaelor', a: 'vaelor', b: 'hespera', owner: 'imperio', cargo: ['ceramita', 'adamantium'], escort: 1 },
  { id: 'frente', name: 'Ruta de Suministro al Frente', a: 'hespera', b: 'tessaly', owner: 'imperio', cargo: ['armas', 'explosivos', 'alimentos'], escort: 1 },
  { id: 'dorada', name: 'Senda Dorada', a: 'kethis', b: 'hespera', owner: 'imperio', cargo: ['diamantes', 'oro'], escort: 2 },
  { id: 'peregrino', name: 'Ruta del Peregrinaje de San Ilse', a: 'sanctum', b: 'varn', owner: 'imperio', cargo: ['oro', 'alimentos'], escort: 1 },
  { id: 'aurea', name: 'Ruta de Aurea', a: 'aurea', b: 'dunmoor', owner: 'imperio', cargo: ['oro', 'diamantes'], escort: 2 },
  { id: 'abismo', name: 'Corriente Mortis', a: 'mortis', b: 'dunmoor', owner: 'imperio', cargo: ['materia', 'adamantium'], escort: 2 },
  { id: 'bien', name: 'Vía del Bien Supremo', a: 'velkara', b: 'korvesa', owner: 'tau', cargo: ['ceramita', 'adamantium', 'armas'], escort: 2 },
  { id: 'shavor', name: "Ruta de Sha'vor", a: 'shavor', b: 'velkara', owner: 'tau', cargo: ['alimentos', 'diamantes'], escort: 1 },
  { id: 'chatarra', name: 'Vía de Chatarra', a: 'chatarra', b: 'grakkuz', owner: 'orkos', cargo: ['explosivos', 'armas'], escort: 1 },
  { id: 'ojo', name: 'Senda del Ojo', a: 'ojo', b: 'zog', owner: 'orkos', cargo: ['materia', 'explosivos'], escort: 1 },
];

// ───────── las dos legiones ─────────
export const LEGIONS: { id: 'rey' | 'circe'; name: string; role: string; units: string[]; coming: string[] }[] = [
  {
    id: 'rey',
    name: 'Legión del Rey Anarquista',
    role: 'Asalto: golpear rápido y de cerca',
    units: ['lord_discordant', 'possessed', 'master_of_possession', 'legionaries', 'master_of_executions', 'chaos_terminators'],
    coming: [],
  },
  {
    id: 'circe',
    name: 'Legión de Asedio de Circe',
    role: 'Asedio: romper murallas desde lejos y bombardear planetas',
    units: ['havocs', 'obliterators'],
    coming: ['Warpsmith', 'Chaos Cultists ×20', 'Forgefiend', 'Defiler', 'Chaos Predator'],
  },
];
export const legionOf = (id: string) => (LEGIONS[1].units.includes(id) || SHOP[id] ? 'circe' : 'rey');
/** La legión de Circe: las unidades iniciales y las compradas. */
export const circeUnits = (c: CState | null) => [...LEGIONS[1].units, ...(c ? market(c).owned : [])];

// ───────── estado ─────────
export interface LogLine {
  turn: number;
  text: string;
  kind: 'guerra' | 'tuyo' | 'imperio' | 'tau' | 'orkos' | 'aviso' | 'victoria';
}
export type Kind = 'raid' | 'assault' | 'defense' | 'claim' | 'sack' | 'skirmish' | 'groundDef' | 'airDef' | 'assassinate' | 'laststand';
export interface Pending {
  kind: Kind;
  target: string; // ruta o planeta
  army: string[];
  foes: string[];
  faction: string;
  tag: string;
  plan?: string; // plan elegido para esta misión (planes.ts)
}
export interface CState {
  turn: number;
  res: Record<Res, number>;
  owner: Record<string, Fac>;
  garrison: Record<string, number>;
  escort: Record<string, number>;
  temp: Route[];
  names: Record<string, string>;
  threat: number;
  front: number; // −100 (gana el Imperio) … +100 (ganan los T'au)
  dyson: number; // etapas de la Esfera de Dyson Oscura (0–5)
  raids: number;
  conquests: number;
  liberated: string[];
  bombarded?: number; // turno del último bombardeo de Circe
  defense?: string; // planeta tuyo amenazado: la próxima batalla es su defensa
  pending?: Pending;
  log: LogLine[];
  victory?: string;
  bought?: boolean; // Mercado Negro: la flota comprada
  noAir?: string[]; // planetas sin defensas antiaéreas (Circe bombardea gratis y sin límite; guarnición −1 al asaltar)
  stunned?: Partial<Record<string, number>>; // líder asesinado: esa facción, desorganizada hasta el turno indicado
  killed?: string[]; // líderes asesinados (vuelven con un sucesor más prudente)
  finale?: number; // turno en que la Cruzada Imperial llega a tu mundo (se anuncia antes)
  held?: boolean; // La Última Resistencia: aguantaste
  lost?: boolean; // la Cruzada ha perecido (sin ningún mundo)
  feats?: string[]; // gestas cumplidas (tecno, revolucion, disformidad, mercado, resistencia)
  probes?: number; // sondas demoníacas compradas en el mercado
  probed?: string[]; // objetivos sondeados este turno ('turno:objetivo')
}

const RAND = () => Math.random();
const pick = <T>(a: T[]) => a[Math.floor(RAND() * a.length)];

export function crusade(): CState | null {
  const c = temple().crusade as (CState & { v?: number }) | undefined;
  return c && c.v !== 2 ? c : null; // la Gran Cruzada (v2) vive en galaxia/estado.ts
}

export function startCrusade(): CState {
  const c: CState = {
    turn: 1,
    res: { ceramita: 5, alimentos: 10, armas: 5, explosivos: 0, oro: 0, diamantes: 0, adamantium: 0, materia: 3 },
    owner: Object.fromEntries(PLANETS.map((p) => [p.id, p.owner])),
    garrison: Object.fromEntries(PLANETS.map((p) => [p.id, p.garrison])),
    escort: Object.fromEntries(ROUTES.map((r) => [r.id, r.escort])),
    temp: [],
    names: {},
    threat: 0,
    front: 0,
    dyson: 0,
    raids: 0,
    conquests: 0,
    liberated: [],
    log: [
      {
        turn: 1,
        kind: 'tuyo',
        text: "Roca Negra, un asteroide hueco en el borde de los Confines de Varn. Dos legiones, pocas balas y ningún amo. El Imperio y los T'au se desangran en la Frontera del Fuego Austral: nadie mira hacia aquí. Todavía.",
      },
      {
        turn: 1,
        kind: 'aviso',
        text: 'Sin recursos para asaltar un mundo, solo te quedan objetivos menores: apóstate en una ruta de comercio y asalta sus convoyes. Las escoltas de la Ruta del Diezmo son ligeras.',
      },
    ],
  };
  temple().crusade = c;
  saveTemple(true);
  return c;
}

export function abandonCrusade() {
  temple().crusade = undefined;
  saveTemple(true);
}

const save = () => saveTemple(true);
const say = (c: CState, kind: LogLine['kind'], text: string) => {
  c.log = [...c.log, { turn: c.turn, kind, text }].slice(-120);
};
export const planetName = (c: CState, id: string) => c.names[id] ?? P[id].name;
export const allRoutes = (c: CState) => [...ROUTES, ...c.temp];
export const routeById = (c: CState, id: string) => allRoutes(c).find((r) => r.id === id);
export const mine = (c: CState) => PLANETS.filter((p) => c.owner[p.id] === 'anarquia');

export const THREAT_LEVELS = [
  { at: 0, name: 'Desapercibido', hint: 'Solo te contestan las escoltas y las guarniciones locales.' },
  { at: 20, name: 'Molestia', hint: '"Una banda de herejes, nada serio." Las rutas asaltadas refuerzan su escolta.' },
  { at: 45, name: 'Amenaza regional', hint: 'Escoltas más fuertes y contraataques contra tus mundos.' },
  { at: 75, name: 'Cruzada Imperial', hint: "El Imperio firma una tregua con los T'au para cazarte. Se acerca la batalla final." },
];
export const threatLevel = (t: number) => THREAT_LEVELS.filter((l) => t >= l.at).length - 1;

// ───────── alcance ─────────
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
export const routeMid = (r: Route) => ({ x: (P[r.a].x + P[r.b].x) / 2, y: (P[r.a].y + P[r.b].y) / 2 });
export const RAID_RANGE = 42;
export const ASSAULT_RANGE = 30;
export function routeInReach(c: CState, r: Route) {
  return mine(c).some((p) => dist(p, routeMid(r)) <= RAID_RANGE);
}
export function planetInReach(c: CState, id: string) {
  return c.owner[id] !== 'anarquia' && mine(c).some((p) => dist(p, P[id]) <= ASSAULT_RANGE);
}

// ───────── escalafón de misiones ─────────
export const TIERS = [
  { name: 'Piratas', need: 'al empezar' },
  { name: 'Saqueadores', need: '2 convoyes asaltados' },
  { name: 'Libertadores', need: 'tu primer mundo' },
  { name: 'Señores de la Guerra', need: '3 mundos o Amenaza regional' },
  { name: 'Cruzada Imperial', need: 'Amenaza 75 (final de campaña)' },
];
export function tier(c: CState): number {
  if (c.threat >= 75) return 4;
  if (c.conquests >= 3 || threatLevel(c.threat) >= 2) return 3;
  if (c.conquests >= 1) return 2;
  if (c.raids >= 2) return 1;
  return 0;
}
export interface MissionDef {
  id: Kind | 'raid2' | 'raid3' | 'barcaza' | 'siege' | 'resistencia';
  tier: number;
  sign: string;
  name: string;
  text: string;
  where: 'ruta' | 'planeta' | 'facción' | '—';
  map: CrusadeMapName | 'mapa oficial';
  soon?: boolean;
}
export const MISSIONS: MissionDef[] = [
  {
    id: 'raid',
    tier: 0,
    sign: '☠',
    name: 'Asalto a convoy (escolta ligera)',
    text: 'Te apuestas en una ruta y abordas un carguero. Poca resistencia: es la forma de empezar sin perder a nadie.',
    where: 'ruta',
    map: 'Carguero Clase Gélida',
  },
  {
    id: 'skirmish',
    tier: 0,
    sign: '⚔',
    name: 'Escaramuza en territorio enemigo',
    text: 'Golpe rápido contra una patrulla en un mundo enemigo: algo de botín, información y fogueo para tus novatos.',
    where: 'planeta',
    map: 'mapa oficial',
  },
  {
    id: 'raid2',
    tier: 1,
    sign: '☠',
    name: 'Abordaje a escolta media',
    text: 'Los convoyes con escolta media viajan con un crucero: hay que tomar sus cubiertas.',
    where: 'ruta',
    map: 'Crucero de Escolta',
  },
  {
    id: 'sack',
    tier: 1,
    sign: '🔥',
    name: 'Saqueo de ciudad',
    text: 'Un distrito con poca guarnición (▮ o menos): entras, vacías el almacén del diezmo y te vas. No lo conquistas, y queda en alerta.',
    where: 'planeta',
    map: 'Distrito del Diezmo',
  },
  {
    id: 'groundDef',
    tier: 1,
    sign: '🧨',
    name: 'Desactivar defensas terrestres',
    text: 'Comando contra los búnkeres de un mundo: si vences, su guarnición pierde un nivel.',
    where: 'planeta',
    map: 'Muralla de la Colmena',
  },
  {
    id: 'assault',
    tier: 1,
    sign: '⚑',
    name: 'Toma de Carcer-9 · y asaltos a mundos con poca guarnición',
    text: 'Conquista un mundo con guarnición ▮ o menos. El primero tiene que ser Carcer-9: ahí nace The Anarchist Wind.',
    where: 'planeta',
    map: 'Distrito del Diezmo',
  },
  {
    id: 'claim',
    tier: 2,
    sign: '🌑',
    name: 'Colonizar un mundo muerto',
    text: 'Mundos sin dueño, ricos en materia oscura. Solo hay que echar a los carroñeros orkos.',
    where: 'planeta',
    map: 'mapa oficial',
  },
  {
    id: 'airDef',
    tier: 2,
    sign: '📡',
    name: 'Desactivar defensas antiaéreas',
    text: 'Asalto a una plataforma orbital: si vences, el planeta queda sin cielo. Circe lo bombardea gratis y sin límite, y su guarnición luchará con una unidad menos.',
    where: 'planeta',
    map: 'Muelle Orbital',
  },
  {
    id: 'barcaza',
    tier: 2,
    sign: '🪙',
    name: 'Golpe a la Barcaza del Tesoro',
    text: 'Las rutas temporales (barcazas, materia oscura) atracan en un muelle orbital. Botín enorme.',
    where: 'ruta',
    map: 'Muelle Orbital',
  },
  { id: 'raid3', tier: 3, sign: '☠', name: 'Abordaje a escolta pesada', text: 'Los convoyes que el Imperio protege con Space Marines.', where: 'ruta', map: 'Muelle Orbital' },
  {
    id: 'siege',
    tier: 3,
    sign: '🏰',
    name: 'Asedio de mundo fortificado',
    text: 'Asalto a un mundo con guarnición ▮▮ o más: murallas y bastión. Que Circe abra brechas antes.',
    where: 'planeta',
    map: 'Muralla de la Colmena',
  },
  {
    id: 'assassinate',
    tier: 3,
    sign: '🗡',
    name: 'Asesinar objetivo',
    text: 'Una incursión para matar al señor de la guerra de una facción. Cuenta como éxito si muere, aunque pierdas la batalla. Su facción queda desorganizada 3 turnos: escoltas debilitadas y sin contraataques.',
    where: 'facción',
    map: 'mapa oficial',
  },
  {
    id: 'resistencia',
    tier: 4,
    sign: '🛡',
    name: 'La Última Resistencia',
    text: 'Con Amenaza 75 llega la Cruzada Imperial (Varn y Brandt juntos): te rodea en tu primer mundo y solo queda aguantar junto a Circe. Si vuelves a ser una amenaza, volverá.',
    where: '—',
    map: 'El Último Bastión',
  },
];
export const KIND_NAME: Record<Kind, string> = {
  raid: 'asalto a convoy',
  assault: 'asalto planetario',
  defense: 'defensa',
  claim: 'colonización',
  sack: 'saqueo de ciudad',
  skirmish: 'escaramuza',
  groundDef: 'sabotaje de defensas terrestres',
  airDef: 'sabotaje antiaéreo',
  assassinate: 'asesinato',
  laststand: 'La Última Resistencia',
};
/** Objetivos de asesinato: el señor de la guerra de cada facción. */
export const TARGETS: { id: string; faction: string; fac: Fac; who: string }[] = [
  { id: 'varn', faction: 'Space Marines', fac: 'imperio', who: 'Capitán Severus Varn' },
  { id: 'brandt', faction: 'Astra Militarum', fac: 'imperio', who: 'Coronel Ilse Brandt' },
  { id: 'austral', faction: "T'au Empire", fac: 'tau', who: 'Comandante Fuego Austral' },
  { id: 'grakkuz', faction: 'Orks', fac: 'orkos', who: 'Kaudillo Grakkuz' },
];

// ───────── fuerzas ─────────
const FAC_SCENARIO: Record<string, number> = { 'Space Marines': 0, Orks: 1, 'Astra Militarum': 3, "T'au Empire": 8 };
function factionFor(owner: Fac, heavy: boolean): string {
  if (owner === 'tau') return "T'au Empire";
  if (owner === 'orkos') return 'Orks';
  return heavy ? 'Space Marines' : 'Astra Militarum';
}
function weakest(faction: string, n: number): string[] {
  const sc = SCENARIOS[FAC_SCENARIO[faction]];
  return [...sc.enemies]
    .sort((a, b) => a.points - b.points)
    .slice(0, Math.max(1, Math.min(n, sc.enemies.length)))
    .map((e) => e.id);
}
export function escortOf(c: CState, r: Route) {
  const stun = (c.stunned?.[r.owner] ?? 0) > c.turn ? 1 : 0;
  return Math.max(1, Math.min(3, (c.escort[r.id] ?? r.escort) + (threatLevel(c.threat) >= 2 ? 1 : 0) - stun));
}
export const ESCORT_NAME = ['', 'ligera', 'media', 'pesada'];
export function raidForce(c: CState, r: Route) {
  const e = escortOf(c, r);
  const faction = factionFor(r.owner, e >= 3);
  return { faction, foes: weakest(faction, e + 1) };
}
export function garrisonForce(c: CState, id: string) {
  const p = P[id];
  const g = c.garrison[id] ?? p.garrison;
  const faction = factionFor(c.owner[id], !!p.sm);
  const n = ([2, 3, 5, 99][g] ?? 99) - (c.noAir?.includes(id) ? 1 : 0);
  return { faction, foes: weakest(faction, Math.max(2, n)) };
}
/** Fuerza de una misión contra un planeta (escaramuza, saqueo, sabotajes). */
function strikeForce(c: CState, id: string, kind: Kind) {
  const faction = factionFor(c.owner[id], !!P[id].sm && kind !== 'skirmish' && kind !== 'sack');
  const g = c.garrison[id] ?? 0;
  const n = kind === 'skirmish' ? 2 : kind === 'sack' ? 2 + g : 3;
  return { faction, foes: weakest(faction, n) };
}
export function missionForce(c: CState, id: string, kind: Kind) {
  return kind === 'assault' || kind === 'claim' ? garrisonForce(c, id) : strikeForce(c, id, kind);
}
function assassinForce(t: (typeof TARGETS)[number]) {
  const sc = SCENARIOS[FAC_SCENARIO[t.faction]];
  const boss = sc.enemies.find((e) => e.leaderProfile)!;
  const guards = [...sc.enemies]
    .filter((e) => e.id !== boss.id)
    .sort((a, b) => a.points - b.points)
    .slice(0, 2)
    .map((e) => e.id);
  return { faction: t.faction, foes: [boss.id, ...guards] };
}
export function mapFor(c: CState, kind: Kind, target: string): string {
  if (kind === 'raid') {
    const r = routeById(c, target);
    if (r?.temp) return 'Muelle Orbital';
    const e = r ? escortOf(c, r) : 1;
    return ['Carguero Clase Gélida', 'Carguero Clase Gélida', 'Crucero de Escolta', 'Muelle Orbital'][e];
  }
  if (kind === 'assault') return (c.garrison[target] ?? 0) >= 2 ? 'Muralla de la Colmena' : 'Distrito del Diezmo';
  if (kind === 'sack') return 'Distrito del Diezmo';
  if (kind === 'groundDef') return 'Muralla de la Colmena';
  if (kind === 'airDef') return 'Muelle Orbital';
  return pick(MAPS);
}

/** Unidades de las dos legiones que pueden luchar (las caídas no, hasta resucitarlas o reclutarlas de nuevo). */
export function available(): string[] {
  const L = legion();
  return [...LEGIONS[0].units, ...circeUnits(crusade())].filter((id) => !L[id]?.fallen);
}

export const ASSAULT_COST: Bag = { armas: 10, explosivos: 10 };
export const CLAIM_COST: Bag = { alimentos: 10 };
export const BOMBARD_COST: Bag = { explosivos: 8 };
export const RECRUIT_COST: Bag = { armas: 12, alimentos: 10 };
export const canPay = (c: CState, b: Bag) => RES.every((k) => (c.res[k] ?? 0) >= (b[k] ?? 0));
const pay = (c: CState, b: Bag) => RES.forEach((k) => (c.res[k] -= b[k] ?? 0));
const gain = (c: CState, b: Bag) => RES.forEach((k) => (c.res[k] += b[k] ?? 0));
export const bagText = (b: Bag) =>
  RES.filter((k) => b[k])
    .map((k) => `${b[k]} ${RES_INFO[k].name.toLowerCase()}`)
    .join(', ');

/** Por qué no se puede asaltar ese planeta ahora (o null si se puede). */
const tierBlock = (c: CState, t: number) => (tier(c) < t ? `Requiere el rango ${TIERS[t].name} (${TIERS[t].need}).` : null);
export function assaultBlock(c: CState, id: string): string | null {
  if (c.defense) return `Primero defiende ${planetName(c, c.defense)}.`;
  if (c.owner[id] === 'anarquia') return 'Ya es tuyo.';
  if (!planetInReach(c, id)) return 'Fuera de alcance: necesitas un mundo propio más cerca.';
  if (!c.conquests && id !== BIRTH) return `Tu primer mundo tiene que ser Carcer-9: ahí nacerá The Anarchist Wind.`;
  if (c.owner[id] === 'libre') return tierBlock(c, 2) ?? (canPay(c, CLAIM_COST) ? null : `Para colonizarlo necesitas ${bagText(CLAIM_COST)}.`);
  const t = tierBlock(c, (c.garrison[id] ?? 0) >= 2 ? 3 : 1);
  if (t) return t;
  if (!canPay(c, ASSAULT_COST)) return `Para asaltar un mundo necesitas ${bagText(ASSAULT_COST)} (cargas de brecha y munición).`;
  return null;
}
/** Misiones estratégicas contra un planeta enemigo (no lo conquistan). */
export function strikeBlock(c: CState, id: string, kind: Kind): string | null {
  if (c.defense) return `Primero defiende ${planetName(c, c.defense)}.`;
  const owner = c.owner[id];
  if (owner === 'anarquia' || owner === 'libre') return 'Aquí no hay enemigos que golpear.';
  if (!planetInReach(c, id)) return 'Fuera de alcance.';
  if (kind === 'skirmish') return null;
  if (kind === 'sack') return tierBlock(c, 1) ?? ((c.garrison[id] ?? 0) > 1 ? 'Demasiada guarnición para un saqueo (máximo ▮).' : null);
  if (kind === 'groundDef') return tierBlock(c, 1) ?? ((c.garrison[id] ?? 0) <= 0 ? 'No le quedan defensas terrestres.' : null);
  if (kind === 'airDef') return tierBlock(c, 2) ?? (c.noAir?.includes(id) ? 'Ya no tiene defensas antiaéreas.' : null);
  return null;
}
export function raidBlock(c: CState, r: Route): string | null {
  if (c.defense) return `Primero defiende ${planetName(c, c.defense)}.`;
  if (!routeInReach(c, r)) return 'Fuera de alcance: tus naves no llegan hasta esa ruta.';
  if (r.temp) return tierBlock(c, 2);
  const e = escortOf(c, r);
  return tierBlock(c, e >= 3 ? 3 : e === 2 ? 1 : 0);
}
export function assassinBlock(c: CState, id: string): string | null {
  if (c.defense) return `Primero defiende ${planetName(c, c.defense)}.`;
  const t = TARGETS.find((x) => x.id === id);
  if (!t) return 'Objetivo desconocido.';
  if ((c.stunned?.[t.fac] ?? 0) > c.turn) return 'Su facción aún no ha nombrado un sucesor.';
  return tierBlock(c, 3);
}

/** Prepara la batalla (gasta el coste del asalto, que se devuelve si se cancela). Devuelve la configuración para el motor. */
/** Fuerza enemiga real de una misión: la conocida y, a veces, refuerzos ocultos que solo revela una sonda demoníaca. */
export function forceFor(c: CState, kind: Kind, target: string): { faction: string; base: string[]; foes: string[]; hidden: string | null } {
  let faction = 'Astra Militarum';
  let base: string[] = [];
  if (kind === 'raid') ({ faction, foes: base } = raidForce(c, routeById(c, target)!));
  else if (kind === 'defense') {
    faction = c.threat >= 60 ? 'Space Marines' : 'Astra Militarum';
    base = weakest(faction, 2 + threatLevel(c.threat));
  } else if (kind === 'assassinate') ({ faction, foes: base } = assassinForce(TARGETS.find((x) => x.id === target)!));
  else if (kind === 'laststand') return { faction: 'Space Marines', base: finalForce().sm, foes: finalForce().sm, hidden: null };
  else if ((kind === 'assault' || kind === 'claim') && c.owner[target] === 'libre') {
    faction = 'Orks'; // mundo sin dueño: lo reclaman los carroñeros orkos
    base = weakest('Orks', 2);
  } else ({ faction, foes: base } = missionForce(c, target, kind));
  const sc = SCENARIOS[FAC_SCENARIO[faction]];
  // refuerzos ocultos: fijos para ese objetivo en ese turno (la sonda y la batalla ven lo mismo)
  let h = 0;
  for (const ch of `${c.turn}:${kind}:${target}`) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const extra = h % 100 < 30 ? [...sc.enemies].sort((a, b) => a.points - b.points).find((e) => !base.includes(e.id)) : undefined;
  return { faction, base, foes: extra ? [...base, extra.id] : base, hidden: extra?.id ?? null };
}

/** Por qué no se puede usar este plan con esta fuerza (o null). */
export function planBlock(c: CState, kind: Kind, planId: string, army: string[]): string | null {
  const pl = planOf(kind, planId);
  if (pl.needs && !army.includes(pl.needs)) return `Necesita a ${unitName(pl.needs)} en la fuerza.`;
  if (pl.cost && !canPay(c, pl.cost)) return `Cuesta ${bagText(pl.cost)}.`;
  return null;
}

function applyPlan(foes: string[], faction: string, kind: Kind, pl: Plan): string[] {
  if (!pl.dropFoe || foes.length <= 1) return foes;
  const sc = SCENARIOS[FAC_SCENARIO[faction]];
  const pts = (id: string) => sc.enemies.find((e) => e.id === id)?.points ?? 0;
  const boss = kind === 'assassinate' ? foes[0] : null; // al líder no se le puede sobornar
  const drop = foes.filter((f) => f !== boss).sort((a, b) => pts(b) - pts(a))[0];
  return foes.filter((f) => f !== drop);
}

export function prepare(c: CState, kind: Kind, target: string, army: string[], planId?: string): Partial<BattleConfig> | null {
  if (!army.length) return null;
  if (kind === 'raid') {
    const r = routeById(c, target);
    if (!r || raidBlock(c, r)) return null;
  } else if (kind === 'assassinate') {
    if (!TARGETS.some((x) => x.id === target) || assassinBlock(c, target)) return null;
  } else if (kind === 'assault' || kind === 'claim') {
    if (assaultBlock(c, target)) return null;
    kind = c.owner[target] === 'libre' ? 'claim' : 'assault';
  } else if (kind === 'laststand') {
    if (!finaleNow(c)) return null;
    c.defense = undefined; // la Cruzada Imperial engulle cualquier otro contraataque
  } else if (kind !== 'defense' && strikeBlock(c, target, kind)) return null;
  if (finaleNow(c) && kind !== 'laststand') return null; // ha llegado la Cruzada Imperial: solo queda resistir
  if (c.pending) cancelPending(); // ya había una batalla preparada: se cancela y se devuelve su coste (no se paga dos veces)
  const pl = planOf(kind, planId);
  if (planBlock(c, kind, pl.id, army)) return null;
  const f = forceFor(c, kind, target);
  const faction = f.faction;
  const foes = applyPlan(f.foes, faction, kind, pl);
  if (kind === 'assault' || kind === 'claim') pay(c, kind === 'claim' ? CLAIM_COST : ASSAULT_COST);
  if (pl.cost) pay(c, pl.cost);
  const tag = `${c.turn}:${kind}:${target}`;
  c.pending = { kind, target, army, foes, faction, tag, plan: pl.id };
  save();
  const at = kind === 'raid' ? routeMid(routeById(c, target)!) : kind === 'assassinate' ? null : P[target];
  const boons = [...new Set([...(at ? structureBoons(c, P, at) : []), ...(pl.boons ?? [])])];
  if (kind === 'laststand') {
    const ff = finalForce();
    return {
      scenario: 0,
      map: 'El Último Bastión' as BattleConfig['map'],
      army,
      foes: ff.sm,
      allies: { scenario: FAC_SCENARIO['Astra Militarum'], foes: ff.am },
      laststand: { orks: orkRound() },
      crusade: tag,
      orders: `${pl.name}. ${pl.orders}`,
      ...(boons.length ? { boons } : {}),
    };
  }
  return { scenario: FAC_SCENARIO[faction], map: mapFor(c, kind, target) as BattleConfig['map'], army, foes, crusade: tag, orders: `${pl.name}. ${pl.orders}`, ...(boons.length ? { boons } : {}) };
}

export function cancelPending() {
  const c = crusade();
  if (!c?.pending) return;
  if (c.pending.kind === 'assault') gain(c, ASSAULT_COST);
  if (c.pending.kind === 'claim') gain(c, CLAIM_COST);
  const pc = planOf(c.pending.kind, c.pending.plan).cost;
  if (pc) gain(c, pc);
  c.pending = undefined;
  save();
}

// ───────── tras la batalla ─────────

export function resolveBattle(g: Game): string[] {
  const c = crusade();
  const pend = c?.pending;
  if (!c || !pend || g.cfg.crusade !== pend.tag) return [];
  const notes: string[] = [];
  const pl = planOf(pend.kind, pend.plan);
  const draw = !g.over?.winner;
  const won = g.over?.winner === 'P' || (draw && !!pl.drawWins);
  if (draw && pl.drawWins) notes.push(`🧨 ${pl.name}: con el empate basta`);
  const mult = (won ? 1 : draw ? 0.5 : 0) * (pl.loot ?? 1);
  if (pend.kind === 'raid') {
    const r = routeById(c, pend.target)!;
    const e = escortOf(c, r);
    const loot: Bag = {};
    for (const k of r.cargo) loot[k] = Math.round((8 + e * 6 + Math.floor(RAND() * 6)) * mult * (k === 'materia' ? 0.6 : 1));
    gain(c, loot);
    c.raids += 1;
    c.threat += won ? 4 + e : 2;
    c.escort[r.id] = Math.min(3, (c.escort[r.id] ?? r.escort) + (threatLevel(c.threat) >= 1 && RAND() < 0.5 ? 1 : 0));
    const what = bagText(loot);
    say(c, 'tuyo', won ? `Convoy asaltado en la ${r.name}: ${what}.` : draw ? `Abordaje a medias en la ${r.name}: rescatas ${what}.` : `Los escoltas de la ${r.name} rechazan el abordaje.`);
    notes.push(won ? `☠ Convoy saqueado: ${what}` : draw ? `Botín a medias: ${what || 'nada'}` : 'El convoy escapa: sin botín');
  } else if (pend.kind === 'defense') {
    const pl = pend.target;
    c.defense = undefined;
    if (won) {
      c.threat = Math.max(0, c.threat - 3);
      say(c, 'tuyo', `${planetName(c, pl)} resiste el contraataque imperial. Las asambleas celebran en las calles.`);
      notes.push(`🛡 ${planetName(c, pl)} sigue siendo libre`);
    } else {
      c.owner[pl] = 'imperio';
      c.garrison[pl] = 2;
      delete adm(c).struct[pl]; // tus estructuras, arrasadas
      c.liberated = c.liberated.filter((x) => x !== pl);
      say(c, 'imperio', `${planetName(c, pl)} cae ante el Imperio. Las horcas vuelven a las plazas.`);
      notes.push(`☠ Pierdes ${planetName(c, pl)}`);
    }
  } else if (pend.kind === 'laststand') {
    c.finale = undefined; // si la Amenaza vuelve a 75, el Imperio volverá a intentarlo
    if (won) {
      c.held = true;
      say(
        c,
        'victoria',
        `LA ÚLTIMA RESISTENCIA. Rodeados en las ruinas de ${planetName(c, pend.target)}, sin retirada posible, aguantasteis. La horda de Grakkuz arrasó la retaguardia y la Cruzada Imperial se retira. The Anarchist Wind sigue soplando: ahora, a por el resto del sector.`,
      );
      notes.push('🛡 ¡HABÉIS RESISTIDO! La Cruzada Imperial se retira');
    } else {
      const pl = pend.target;
      c.owner[pl] = 'imperio';
      c.garrison[pl] = 3;
      delete adm(c).struct[pl];
      c.liberated = c.liberated.filter((x) => x !== pl);
      c.threat = 50;
      say(c, 'imperio', `${planetName(c, pl)} cae ante la Cruzada Imperial. Las horcas se alzan en la plaza de la asamblea. Los supervivientes huyen a vuestros otros mundos… si os queda alguno.`);
      notes.push(`☠ Pierdes ${planetName(c, pl)} ante la Cruzada Imperial`);
    }
  } else if (pend.kind === 'assassinate') {
    const t = TARGETS.find((x) => x.id === pend.target)!;
    if (g.warlordDead) {
      c.stunned = { ...(c.stunned ?? {}), [t.fac]: c.turn + 4 };
      c.killed = [...new Set([...(c.killed ?? []), t.id])];
      c.threat += 8;
      say(c, t.fac === 'imperio' ? 'imperio' : t.fac === 'tau' ? 'tau' : 'orkos', `${t.who} ha muerto a manos de The Anarchist Wind. Su facción queda desorganizada mientras busca un sucesor.`);
      notes.push(`🗡 ${t.who} ha muerto: su facción, desorganizada 3 turnos`);
    } else {
      c.threat += 3;
      say(c, 'tuyo', `${t.who} sobrevive al intento de asesinato y redobla su guardia.`);
      notes.push(`${t.who} escapa con vida`);
    }
  } else if (pend.kind === 'skirmish' || pend.kind === 'sack') {
    const id = pend.target;
    const loot: Bag = {};
    const k = pend.kind === 'sack' ? 3 : 1;
    for (const r of RES) if (P[id].prod[r]) loot[r] = Math.round(P[id].prod[r]! * k * mult + (won ? 2 : 0));
    if (pend.kind === 'skirmish' && won) loot.armas = (loot.armas ?? 0) + 4;
    gain(c, loot);
    c.threat += pend.kind === 'sack' ? (won ? 6 : 3) : 2;
    if (pend.kind === 'sack' && won) {
      c.garrison[id] = Math.min(3, (c.garrison[id] ?? 0) + 1);
      adm(c).pureza = Math.max(0, adm(c).pureza - 2); // saquear a trabajadores no es muy anarquista
    }
    const what = bagText(loot) || 'nada';
    say(
      c,
      'tuyo',
      pend.kind === 'sack'
        ? won
          ? `Saqueo de ${planetName(c, id)}: el almacén del diezmo, vaciado (${what}). La ciudad queda en alerta.`
          : `El saqueo de ${planetName(c, id)} sale mal: ${what}.`
        : `Escaramuza en ${planetName(c, id)}: ${won ? 'la patrulla enemiga cae' : 'tablas en la espesura'} (${what}).`,
    );
    notes.push(`${pend.kind === 'sack' ? '🔥 Saqueo' : '⚔ Escaramuza'}: ${what}`);
  } else if (pend.kind === 'groundDef' || pend.kind === 'airDef') {
    const id = pend.target;
    c.threat += 4;
    if (won && pend.kind === 'groundDef') {
      c.garrison[id] = Math.max(0, (c.garrison[id] ?? 0) - 1);
      say(c, 'tuyo', `Los búnkeres de ${planetName(c, id)} vuelan por los aires: su guarnición se debilita.`);
      notes.push(`🧨 ${planetName(c, id)}: guarnición −1`);
    } else if (won) {
      c.noAir = [...new Set([...(c.noAir ?? []), id])];
      say(c, 'tuyo', `La plataforma antiaérea de ${planetName(c, id)} cae. Su cielo es de Circe.`);
      notes.push(`📡 ${planetName(c, id)} queda sin defensas antiaéreas`);
    } else {
      say(c, 'tuyo', `El sabotaje en ${planetName(c, id)} fracasa.`);
      notes.push('El sabotaje fracasa');
    }
  } else if (won) {
    const id = pend.target;
    const first = !c.conquests;
    c.owner[id] = 'anarquia';
    c.garrison[id] = 0;
    c.noAir = (c.noAir ?? []).filter((x) => x !== id);
    c.conquests += 1;
    if (['penal', 'colmena', 'agricola', 'minero'].includes(P[id].type)) c.liberated = [...new Set([...c.liberated, id])];
    if (first && id === BIRTH) {
      c.names[id] = BIRTH_NAME;
      say(c, 'victoria', `Carcer-9 ha caído. Los presos rompen sus cadenas y la asamblea vota su nuevo nombre: ${BIRTH_NAME.toUpperCase()}. Se abren el comercio y la administración de tus mundos.`);
      notes.push(`✊ ${BIRTH_NAME}: tu primer mundo libre`);
    } else {
      say(c, 'tuyo', `${planetName(c, id)} es vuestro${c.liberated.includes(id) ? ': su pueblo se gobierna ahora en asamblea' : ''}.`);
      notes.push(`⚑ Conquistas ${planetName(c, id)}`);
    }
    c.threat += pend.kind === 'claim' ? 3 : P[id].capital ? 18 : 10;
  } else {
    say(c, 'tuyo', `El asalto a ${planetName(c, pend.target)} fracasa.`);
    notes.push(`El asalto a ${planetName(c, pend.target)} fracasa`);
  }
  if (pl.threat) c.threat = Math.max(0, c.threat + pl.threat);
  if (pl.pureza && (won || pend.kind !== 'assault')) adm(c).pureza = Math.max(0, Math.min(100, adm(c).pureza + pl.pureza));
  if (pl.id === 'reparto' && pend.kind === 'sack') {
    adm(c).unrest[pend.target] = (adm(c).unrest[pend.target] ?? 0) + 30;
    notes.push(`✊ El pueblo de ${planetName(c, pend.target)} recuerda quién abrió los almacenes (+30 de descontento)`);
  }
  c.pending = undefined;
  notes.push(...endTurn(c));
  checkVictory(c, notes);
  save();
  return notes;
}

// ───────── el sector vive ─────────

function endTurn(c: CState): string[] {
  const notes: string[] = [];
  c.turn += 1;
  // producción de tus mundos
  const prod: Bag = {};
  for (const p of mine(c)) for (const [k, v] of Object.entries(planetProd(c, p)) as [Res, number][]) prod[k] = (prod[k] ?? 0) + v;
  if (Object.keys(prod).length) {
    gain(c, prod);
    notes.push(`Producción de tus mundos: ${bagText(prod)}`);
  }
  // la Cruzada Imperial: con Amenaza 75 se anuncia; dos turnos después cae sobre tu primer mundo
  if (c.threat >= 75 && !c.finale && !c.victory && !c.lost) {
    c.finale = c.turn + 2;
    say(
      c,
      'imperio',
      `LA CRUZADA IMPERIAL. Las flotas de Varn y Brandt se reúnen en los Confines: Space Marines y Astra Militarum, juntos, contra The Anarchist Wind. Llegarán a ${planetName(c, finalSite(c))} en el turno ${c.finale}. Prepárate: será la última batalla.`,
    );
    notes.push(`⚠ ¡LA CRUZADA IMPERIAL! Llega en el turno ${c.finale}`);
  }
  // gesta de la Esfera de Dyson Oscura: una estrella apagada que alimenta la disformidad
  if (c.feats?.includes('tecno')) {
    c.res.materia += 6;
    temple().warp = (temple().warp ?? 0) + 4;
    notes.push('🌑 La Esfera de Dyson Oscura: +6 de materia oscura, +4 de disformidad');
  }
  // el mercado de Ulla Varr se mueve
  rollPrices(c, RAND);
  // administración: estructuras, Pureza, agitación, corrupción
  notes.push(...administer(c, P, PLANETS, (k, t) => say(c, k, t), RAND));
  // rutas temporales que caducan
  c.temp = c.temp.filter((r) => (r.temp ?? 0) > c.turn);
  // la gran guerra
  c.front = Math.max(-100, Math.min(100, c.front + Math.round((RAND() - 0.5) * 34)));
  if (Math.abs(c.front) >= 45) {
    const tauWins = c.front > 0;
    const pool = PLANETS.filter((p) => p.sector === 1 && c.owner[p.id] === (tauWins ? 'imperio' : 'tau') && !p.capital);
    if (pool.length) {
      const p = pick(pool);
      c.owner[p.id] = tauWins ? 'tau' : 'imperio';
      c.garrison[p.id] = 2;
      say(
        c,
        tauWins ? 'tau' : 'imperio',
        tauWins
          ? `Los T'au toman ${planetName(c, p.id)} "por el Bien Supremo". El Imperio retira escoltas de sus rutas para reforzar el frente.`
          : `El Imperio recupera ${planetName(c, p.id)} a sangre y fuego. Las fábricas imperiales trabajan para la guerra.`,
      );
      if (tauWins) for (const r of ROUTES.filter((x) => x.owner === 'imperio')) c.escort[r.id] = Math.max(1, (c.escort[r.id] ?? r.escort) - (RAND() < 0.4 ? 1 : 0));
    }
    c.front = 0;
  }
  // un acontecimiento del sector
  const events: (() => void)[] = [
    () => {
      const r: Route = {
        id: `tesoro${c.turn}`,
        name: 'Barcaza del Tesoro',
        a: pick(['hespera', 'kethis', 'tessaly']),
        b: pick(['varn', 'dunmoor', 'sanctum']),
        owner: 'imperio',
        cargo: ['oro', 'diamantes', 'adamantium'],
        escort: 2,
        temp: c.turn + 3,
      };
      if (r.a !== r.b) {
        c.temp.push(r);
        c.escort[r.id] = 2;
        say(c, 'aviso', `Interceptas un mensaje: una Barcaza del Tesoro cruzará de ${P[r.a].name} a ${P[r.b].name}. Solo durante 2 turnos.`);
      }
    },
    () => {
      const r: Route = {
        id: `materia${c.turn}`,
        name: 'Ruta de la materia oscura',
        a: pick(['mortis', 'aurea']),
        b: pick(['vaelor', 'hespera']),
        owner: 'imperio',
        cargo: ['materia', 'adamantium'],
        escort: 1,
        temp: c.turn + 3,
      };
      c.temp.push(r);
      c.escort[r.id] = 1;
      say(c, 'aviso', `El Adeptus Mechanicus traslada materia oscura de ${P[r.a].name} a ${P[r.b].name} con escolta ligera. Oportunidad de 2 turnos.`);
    },
    () => {
      const r = pick(ROUTES.filter((x) => x.owner === 'imperio'));
      c.escort[r.id] = Math.max(1, (c.escort[r.id] ?? r.escort) - 1);
      say(c, 'orkos', `Los orkos de Grakkuz han asaltado la ${r.name}. Sus escoltas están diezmadas.`);
    },
    () => {
      if (c.threat < 20) return say(c, 'imperio', 'El Imperio sigue sin hacer caso a los rumores sobre piratas en Roca Negra.');
      const r = pick(allRoutes(c).filter((x) => x.owner === 'imperio'));
      c.escort[r.id] = Math.min(3, (c.escort[r.id] ?? r.escort) + 1);
      say(c, 'imperio', `La Coronel Brandt refuerza la escolta de la ${r.name}: "esos herejes empiezan a ser una molestia".`);
    },
    () => say(c, 'guerra', `Combates en la Frontera del Fuego Austral: ${c.front > 0 ? "los T'au avanzan" : c.front < 0 ? 'el Imperio resiste' : 'el frente no se mueve'}.`),
    () => {
      if (c.threat < 15) return;
      say(c, 'orkos', '¡WAAAGH! Un mensaje burdo en el vox: "Ezoz piratiyaz zon buenoz pa’ zakear. El Kaudillo Grakkuz kiere hablar… o pegaroz." La Liga Secreta empieza a tomar forma.');
    },
  ];
  pick(events)();
  // contraataques cuando ya eres una amenaza
  const targets = mine(c).filter((p) => p.id !== 'roca');
  if (threatLevel(c.threat) >= 2 && targets.length && !c.defense && (c.stunned?.imperio ?? 0) <= c.turn && RAND() < 0.3) {
    const p = pick(targets);
    c.defense = p.id;
    say(c, 'imperio', `¡Contraataque! El Imperio desembarca en ${planetName(c, p.id)}. Tu próxima batalla será su defensa, o lo perderás.`);
    notes.push(`⚠ El Imperio ataca ${planetName(c, p.id)}: defiéndelo en tu próxima batalla`);
  }
  c.threat = Math.max(0, c.threat - 1);
  return notes;
}

// ───────── acciones entre batallas ─────────

/** Circe bombardea un planeta antes de tu asalto: −1 a su guarnición (una vez por turno, si su legión está en pie). */
export function bombard(id: string): string | null {
  const c = crusade();
  if (!c) return null;
  const free = !!c.noAir?.includes(id);
  if (c.bombarded === c.turn && !free) return 'Circe ya ha bombardeado este turno.';
  if (!circeUnits(c).some((u) => available().includes(u))) return 'La legión de asedio de Circe está caída.';
  if (!planetInReach(c, id) || c.owner[id] === 'libre' || (c.garrison[id] ?? 0) <= 0) return 'No hay nada que bombardear ahí.';
  if (!free && !canPay(c, BOMBARD_COST)) return `Faltan ${bagText(BOMBARD_COST)}.`;
  if (!free) pay(c, BOMBARD_COST);
  c.garrison[id] -= 1;
  if (!free) c.bombarded = c.turn;
  c.threat += 2;
  say(c, 'tuyo', `Circe abre fuego orbital sobre ${planetName(c, id)}: sus defensas se derrumban.`);
  save();
  return null;
}

/** Reclutar de nuevo una unidad caída: vuelve sin rango, sin Marca y sin secuelas (otros hombres, el mismo estandarte). */
export function recruit(id: string): boolean {
  const c = crusade();
  const u = legion()[id];
  if (!c || !u?.fallen || !canPay(c, RECRUIT_COST)) return false;
  pay(c, RECRUIT_COST);
  Object.assign(u, { xp: 0, ups: [], seq: [], mark: undefined, fallen: false });
  say(c, 'tuyo', `Nuevos voluntarios toman el estandarte de ${unitName(id)}.`);
  save();
  return true;
}

/** La materia oscura alimenta la disformidad: 1 de materia → 2 de disformidad. */
export function feedWarp(n: number) {
  const c = crusade();
  if (!c) return;
  const k = Math.min(n, c.res.materia);
  if (k <= 0) return;
  c.res.materia -= k;
  temple().warp = (temple().warp ?? 0) + k * 2;
  save();
}

// ───────── victorias ─────────

export const DYSON: { name: string; cost: Bag; need?: PType }[] = [
  { name: 'Planos robados del Mechanicus', cost: { adamantium: 20, ceramita: 20 } },
  { name: 'Esqueleto orbital', cost: { adamantium: 30, diamantes: 15, materia: 10 }, need: 'forja' },
  { name: 'Lentes de diamante negro', cost: { diamantes: 25, materia: 30, explosivos: 15 }, need: 'forja' },
  { name: 'Núcleo de materia oscura', cost: { materia: 50, adamantium: 30, oro: 30 }, need: 'forja' },
  { name: 'Ignición: la estrella se apaga', cost: { materia: 80, diamantes: 40 }, need: 'forja' },
];
export function dysonBlock(c: CState): string | null {
  const st = DYSON[c.dyson];
  if (!st) return 'Completada.';
  if (!c.conquests) return 'Necesitas un mundo propio para empezar.';
  if (st.need && !mine(c).some((p) => p.type === st.need)) return 'Necesitas un mundo forja para seguir construyendo.';
  if (!canPay(c, st.cost)) return `Faltan recursos: ${bagText(st.cost)}.`;
  return null;
}
export function buildDyson(): boolean {
  const c = crusade();
  if (!c || dysonBlock(c)) return false;
  const st = DYSON[c.dyson];
  pay(c, st.cost);
  c.dyson += 1;
  c.threat += 4;
  say(c, 'tuyo', `Esfera de Dyson Oscura, etapa ${c.dyson}/5: ${st.name}.`);
  const notes: string[] = [];
  checkVictory(c, notes);
  save();
  return true;
}

export const MARKET_COST: Bag = { oro: 250, diamantes: 120 };
export function buyFleet(): boolean {
  const c = crusade();
  if (!c || c.bought || !canPay(c, MARKET_COST)) return false;
  pay(c, MARKET_COST);
  c.bought = true;
  checkVictory(c, []);
  save();
  return true;
}

export interface VictoryTrack {
  id: string;
  name: string;
  sign: string;
  text: string;
  have: number;
  need: number;
  soon?: boolean;
  final?: boolean; // la única que termina la campaña
  reward?: string; // gesta: lo que te da al cumplirla
}
export function victories(c: CState): VictoryTrack[] {
  const warp = temple().warp ?? 0;
  const wealth = Math.min(c.res.oro / (MARKET_COST.oro ?? 1), c.res.diamantes / (MARKET_COST.diamantes ?? 1));
  return [
    {
      id: 'conquista',
      name: 'EL FINAL: conquistarlo todo',
      sign: '⚑',
      text: 'Los 25 mundos del sector libres o en tus manos. Es la única forma de terminar la Cruzada… la otra es perecer en el intento (quedarte sin ningún mundo).',
      have: mine(c).length,
      need: 25,
      final: true,
    },
    {
      id: 'tecno',
      name: 'La Esfera de Dyson Oscura',
      sign: '🌑',
      text: 'Completa el Proyecto Esfera de Dyson Oscura: apaga una estrella y el sector entero dependerá de ti.',
      have: c.dyson,
      need: 5,
      reward: 'cada turno, +6 de materia oscura y +4 de disformidad',
    },
    {
      id: 'revolucion',
      name: 'La Gran Huelga Galáctica',
      sign: '✊',
      text: 'Libera 6 mundos de trabajo (penales, colmenas, agrícolas, mineros): el sector se gobierna en asamblea y el Imperio se queda sin mano de obra.',
      have: c.liberated.length,
      need: 6,
      reward: 'todos los mundos de trabajo enemigos, +40 de descontento',
    },
    {
      id: 'disformidad',
      name: 'Apoteosis Disforme',
      sign: '🌀',
      text: 'Acumula 150 de disformidad: abre una Tormenta Disforme que se traga el sector y lo aísla del Imperio para siempre.',
      have: warp,
      need: 150,
      reward: '+10 de experiencia a toda tu legión',
    },
    {
      id: 'mercado',
      name: 'El Mercado Negro',
      sign: '🪙',
      text: `Reúne ${bagText(MARKET_COST)} y compra la lealtad de la flota imperial del sector: los almirantes se pasan a tu bando.`,
      have: c.bought ? 1 : Math.min(0.99, wealth),
      need: 1,
      reward: 'la flota imperial deserta: −1 guarnición en todos los mundos imperiales',
    },
    {
      id: 'resistencia',
      name: 'La Última Resistencia',
      sign: '🛡',
      text: 'Cuando llegue la Cruzada Imperial (Amenaza 75), aguanta hasta el último hombre junto a Circe… y quizá no estés solo.',
      have: c.held ? 1 : 0,
      need: 1,
      reward: 'el Imperio queda desorganizado 4 turnos y la Amenaza baja a 30',
    },
  ];
}
function checkVictory(c: CState, notes: string[]) {
  if (c.victory || c.lost) return;
  // perecer en el intento: sin ningún mundo, la Cruzada ha terminado
  if (!mine(c).length) {
    c.lost = true;
    say(c, 'imperio', 'No queda ningún mundo libre. The Anarchist Wind se apaga… por ahora. La Cruzada Anarquista ha perecido en el intento.');
    notes.push('☠ LA CRUZADA HA PERECIDO');
    return;
  }
  const feats = (c.feats ??= []);
  for (const v of victories(c)) {
    if (v.have < v.need) continue;
    if (v.final) {
      c.victory = v.id;
      say(c, 'victoria', `${v.sign} ¡LOS 25 MUNDOS SON LIBRES! El sector Ceniza-Austral ya no tiene amos. The Anarchist Wind ha soplado sobre todo el sector.`);
      notes.push(`${v.sign} ¡EL FINAL: lo habéis conquistado todo!`);
      return;
    }
    if (feats.includes(v.id)) continue;
    feats.push(v.id);
    grantFeat(c, v.id);
    say(c, 'victoria', `${v.sign} GESTA: ${v.name.toUpperCase()}. ${v.reward ? `Recompensa: ${v.reward}.` : ''} La Cruzada sigue: el final es conquistarlo todo.`);
    notes.push(`${v.sign} Gesta: ${v.name}`);
  }
}

/** Recompensa de cada gesta (una sola vez, salvo la Esfera, que produce cada turno). */
function grantFeat(c: CState, id: string) {
  if (id === 'revolucion')
    for (const p of PLANETS)
      if (['penal', 'colmena', 'agricola', 'minero'].includes(p.type) && (c.owner[p.id] === 'imperio' || c.owner[p.id] === 'tau')) adm(c).unrest[p.id] = (adm(c).unrest[p.id] ?? 0) + 40;
  if (id === 'disformidad') for (const u of Object.values(legion())) if (!u.fallen) u.xp += 10;
  if (id === 'mercado') for (const p of PLANETS) if (c.owner[p.id] === 'imperio') c.garrison[p.id] = Math.max(0, (c.garrison[p.id] ?? p.garrison) - 1);
  if (id === 'resistencia') {
    c.stunned = { ...(c.stunned ?? {}), imperio: c.turn + 4 };
    c.threat = 30;
  }
}

/** Lo que el selector de fuerzas muestra de cada unidad. */
export const unitTag = (id: string) => {
  const v = legion()[id];
  return `${unitName(id)} · ${['Iniciado', 'Ensangrentado', 'Veterano', 'Campeón', 'Ascensión'][rankOf(v.xp)]}`;
};

/** Texto de presentación de la batalla de Cruzada preparada (lo que se lee al empezar). */
export function briefing(map: string): string | null {
  const c = crusade();
  const pd = c?.pending;
  if (!c || !pd) return null;
  const where =
    pd.kind === 'raid' ? `la ${routeById(c, pd.target)?.name ?? 'ruta'}` : pd.kind === 'assassinate' ? (TARGETS.find((t) => t.id === pd.target)?.who ?? 'el objetivo') : planetName(c, pd.target);
  const intro: Record<Kind, string> = {
    raid: `Turno ${c.turn} de la Cruzada. Tus naves se apuestan en ${where} y abordan un convoy (${pd.faction}). Lo que pierdas, perdido queda.`,
    assault: `Turno ${c.turn} de la Cruzada. Asalto planetario a ${where}. Si cae, será un mundo libre.`,
    claim: `Turno ${c.turn} de la Cruzada. Colonizáis ${where}: solo hay carroñeros orkos entre vosotros y su materia oscura.`,
    defense: `Turno ${c.turn} de la Cruzada. El Imperio desembarca en ${where}. Defiéndelo o vuelve a ser suyo.`,
    sack: `Turno ${c.turn} de la Cruzada. Saqueo de ${where}: entrad, vaciad el almacén del diezmo y salid.`,
    skirmish: `Turno ${c.turn} de la Cruzada. Escaramuza en territorio enemigo: una patrulla de ${where}.`,
    groundDef: `Turno ${c.turn} de la Cruzada. Comando de sabotaje contra los búnkeres de ${where}.`,
    airDef: `Turno ${c.turn} de la Cruzada. Asalto a la plataforma antiaérea de ${where}: si cae, su cielo será de Circe.`,
    assassinate: `Turno ${c.turn} de la Cruzada. Incursión para asesinar a ${where}. Basta con que muera.`,
    laststand: `Turno ${c.turn} de la Cruzada. LA CRUZADA IMPERIAL. Varn y Brandt os rodean en ${where}: Space Marines y Astra Militarum juntos. No hay retirada. Se gana estando vivos al final de la ronda 5.`,
  };
  return `${intro[pd.kind]}${isCrusadeMap(map) ? ` ${CRUSADE_MAPS[map].blurb}` : ''}`;
}

// ───────── administración (envoltorios para la pantalla) ─────────
export function buildStructBlock(pid: string, sid: string): string | null {
  const c = crusade();
  return c ? buildBlock(c, P, pid, sid, (b) => canPay(c, b)) : 'Sin campaña.';
}
export function buildStruct(pid: string, sid: string): boolean {
  const c = crusade();
  if (!c || buildStructBlock(pid, sid)) return false;
  build(c, pid, sid, (b) => pay(c, b));
  say(c, 'tuyo', `Se levanta ${sid === 'radio' ? 'una' : 'un'} ${STRUCT_NAME(sid)} en ${planetName(c, pid)}.`);
  save();
  return true;
}
const STRUCT_NAME = (sid: string) =>
  ({
    altar: 'Altar de Cráneos',
    biblioteca: 'Biblioteca de Cristal',
    pozo: 'Pozo de la Plaga',
    palacio: 'Palacio del Exceso',
    grieta: 'Grieta Disforme',
    radio: 'Radio Libre',
    ateneo: 'Ateneo Herético',
    comuna: 'Comuna de Forja',
  })[sid] ?? sid;
export function setWorldPolicy(pid: string, pol: 'asamblea' | 'hierro') {
  const c = crusade();
  if (!c || c.owner[pid] !== 'anarquia') return;
  adm(c).policy[pid] = pol;
  say(c, pol === 'hierro' ? 'aviso' : 'tuyo', pol === 'hierro' ? `Mano de hierro en ${planetName(c, pid)}: más producción, menos libertad.` : `${planetName(c, pid)} vuelve a gobernarse en asamblea.`);
  save();
}
export function broadcast(pid: string): string | null {
  const c = crusade();
  if (!c) return 'Sin campaña.';
  const r = pirateBroadcast(c, P, pid, (k, t) => say(c, k, t));
  if (!r) {
    const notes: string[] = [];
    checkVictory(c, notes);
    save();
  }
  return r;
}

// ───────── comercio ─────────
const hasForge = (c: CState) => mine(c).some((p) => p.type === 'forja');
export function unitShopBlock(id: string): string | null {
  const c = crusade();
  if (!c) return 'Sin campaña.';
  const u = SHOP[id];
  const m = market(c);
  if (m.owned.includes(id)) return 'Ya forma parte de la legión de Circe.';
  const need = u.need(c, m.owned, hasForge(c));
  if (need) return need;
  if (!canPay(c, u.cost)) return 'Faltan recursos.';
  if ((u.warp ?? 0) > (temple().warp ?? 0)) return `Faltan ${u.warp} de disformidad para atar al demonio.`;
  return null;
}
export function buyUnit(id: string): boolean {
  const c = crusade();
  if (!c || unitShopBlock(id)) return false;
  const u = SHOP[id];
  pay(c, u.cost);
  if (u.warp) temple().warp = (temple().warp ?? 0) - u.warp;
  market(c).owned.push(id);
  const L = legion();
  L[id] = { xp: 0, ups: [], seq: [], fallen: false, deaths: 0, battles: 0 };
  say(c, 'tuyo', `${siegeName(id)} se une a la Legión de Asedio de Circe.`);
  save();
  return true;
}
export function gearBlock(unit: string, gid: string): string | null {
  const c = crusade();
  const v = legion()[unit];
  if (!c || !v) return 'Sin campaña.';
  if (v.fallen) return 'La unidad está caída.';
  if (v.gear?.includes(gid)) return 'Ya lo lleva.';
  if ((v.gear?.length ?? 0) >= GEAR_MAX) return `Como mucho ${GEAR_MAX} piezas de equipo por unidad.`;
  const g = GEAR.find((x) => x.id === gid)!;
  return canPay(c, g.cost) ? null : 'Faltan recursos.';
}
export function buyGear(unit: string, gid: string): boolean {
  const c = crusade();
  if (!c || gearBlock(unit, gid)) return false;
  pay(c, GEAR.find((x) => x.id === gid)!.cost);
  const v = legion()[unit];
  v.gear = [...(v.gear ?? []), gid];
  save();
  return true;
}
/** Comprar o vender un lote en el mercado de Ulla Varr (se paga en oro). */
export function tradeBlock(r: Res, side: 'buy' | 'sell'): string | null {
  const c = crusade();
  if (!c) return 'Sin campaña.';
  if (!c.conquests) return 'Ulla Varr solo comercia con quien tiene un puerto: conquista tu primer mundo.';
  if (side === 'buy') return c.res.oro >= buyPrice(c, r) ? null : 'Falta oro.';
  return c.res[r] >= 5 ? null : 'No tienes un lote que vender.';
}
export function trade(r: Res, side: 'buy' | 'sell'): boolean {
  const c = crusade();
  if (!c || tradeBlock(r, side)) return false;
  if (side === 'buy') {
    c.res.oro -= buyPrice(c, r);
    c.res[r] += 5;
  } else {
    c.res.oro += sellPrice(c, r);
    c.res[r] -= 5;
  }
  save();
  return true;
}

// ───────── sondas demoníacas ─────────
export const PROBE_COST: Bag = { materia: 4, oro: 8 };
export const probeKey = (c: CState, target: string) => `${c.turn}:${target}`;
export const isProbed = (c: CState, target: string) => (c.probed ?? []).includes(probeKey(c, target));
export function buyProbe(): boolean {
  const c = crusade();
  if (!c || !canPay(c, PROBE_COST)) return false;
  pay(c, PROBE_COST);
  c.probes = (c.probes ?? 0) + 1;
  save();
  return true;
}
export function useProbe(target: string): boolean {
  const c = crusade();
  if (!c || !(c.probes ?? 0) || isProbed(c, target)) return false;
  c.probes = (c.probes ?? 0) - 1;
  c.probed = [...(c.probed ?? []).filter((k) => k.startsWith(`${c.turn}:`)), probeKey(c, target)];
  say(
    c,
    'tuyo',
    `Una sonda demoníaca se desliza entre las sombras hacia ${routeById(c, target)?.name ?? (P[target] ? planetName(c, target) : (TARGETS.find((t) => t.id === target)?.who ?? target))}… y susurra lo que ha visto.`,
  );
  save();
  return true;
}

// ───────── Circe al mando: resolución rápida (sin batalla) ─────────
/** Cómo de probable es ganar con esta fuerza (puntos, rangos y equipo contra puntos enemigos). */
export function odds(c: CState, army: string[], faction: string, foes: string[]): number {
  const L = legion();
  const mine = army.reduce((a, id) => a + (FRIENDLY_TEMPLATES[id]?.points ?? 100) * (1 + 0.12 * rankOf(L[id]?.xp ?? 0)) * (1 + 0.08 * (L[id]?.gear?.length ?? 0)), 0);
  const sc = SCENARIOS[FAC_SCENARIO[faction]];
  const theirs = foes.reduce((a, id) => a + (sc.enemies.find((e) => e.id === id)?.points ?? 100), 0) * 1.1; // el que defiende juega en casa
  const k = 2.5; // la ventaja de fuerzas pesa más que en proporción directa: cuatro legionarios arrasan dos escuadras de guardias
  return Math.max(0.05, Math.min(0.95, mine ** k / (mine ** k + theirs ** k)));
}

/** Circe resuelve la misión preparada sin jugarla: tirada según la fuerza, bajas, experiencia y turno del sector. */
export function quickResolve(): string[] {
  const c = crusade();
  const pend = c?.pending;
  if (!c || !pend) return [];
  const p = odds(c, pend.army, pend.faction, pend.foes);
  const pl = planOf(pend.kind, pend.plan);
  const r = RAND();
  const won = r < p;
  const draw = !won && r < p + 0.12;
  const sc = SCENARIOS[FAC_SCENARIO[pend.faction]];
  const theirs = pend.foes.reduce((a, id) => a + (sc.enemies.find((e) => e.id === id)?.points ?? 100), 0);
  const mine = pend.army.reduce((a, id) => a + (FRIENDLY_TEMPLATES[id]?.points ?? 100), 0);
  const risk = Math.max(0.01, Math.min(0.6, (won ? 0.02 : draw ? 0.12 : 0.3) * Math.min(2.5, (theirs / Math.max(1, mine)) * 1.5)));
  const units: Record<string, { id: string; side: 'P'; alive: number; kills: number; vehicles: number }> = {};
  let kills = Math.round(pend.foes.length * (won ? 2.5 : draw ? 1.5 : 0.8) * 3);
  for (const id of pend.army) {
    const k = Math.min(kills, Math.floor(RAND() * 5));
    kills -= k;
    units[id] = { id, side: 'P', alive: RAND() < risk ? 0 : 1, kills: k, vehicles: 0 };
  }
  const mvp = Object.values(units).sort((a, b) => b.kills - a.kills)[0]?.id;
  const fake = {
    cfg: { crusade: pend.tag },
    over: { winner: won ? 'P' : draw ? undefined : 'E' },
    warlordDead: pend.kind === 'assassinate' && won,
    units,
    stats: { pacts: { made: 0 } },
  } as unknown as Game;
  const head = `⚡ Circe dirige ${KIND_NAME[pend.kind].toLowerCase()} (${pl.name}): ${won ? 'VICTORIA' : draw ? 'EMPATE' : 'DERROTA'} · probabilidad estimada ${Math.round(p * 100)} %`;
  say(
    c,
    won ? 'victoria' : 'tuyo',
    `Informe de Circe: ${won ? '"Hecho, mi forja. Ni lo han visto venir."' : draw ? '"Tablas. Me retiro con lo que he podido salvar."' : '"‹ERR› Han sido más de lo previsto. Me retiro."'}`,
  );
  return [head, ...recordVeterans(fake, mvp), ...resolveBattle(fake)];
}

// ───────── para los líderes de facción y la Liga Secreta (lideres.ts) ─────────
export const crusadeSay = (kind: LogLine['kind'], text: string) => {
  const c = crusade();
  if (c) say(c, kind, text);
};
export const crusadePay = (b: Bag) => {
  const c = crusade();
  if (c) pay(c, b);
};
export const crusadeGain = (b: Bag) => {
  const c = crusade();
  if (c) gain(c, b);
};
export const crusadeSave = () => save();

// ───────── La Última Resistencia ─────────
/** Dónde te asedian: tu primer mundo libre, o Roca Negra si lo perdiste. */
export const finalSite = (c: CState) => (c.owner[BIRTH] === 'anarquia' ? BIRTH : 'roca');
/** ¿Ha llegado ya la Cruzada Imperial? Entonces solo queda una batalla. */
export const finaleNow = (c: CState) => !!c.finale && c.turn >= c.finale && !c.lost && !c.victory;
/** La fuerza de la Cruzada Imperial, según lo que te queda en pie: Space Marines de Varn y Astra Militarum de Brandt. */
export function finalForce() {
  const n = available().length;
  return { sm: weakest('Space Marines', Math.min(5, 2 + Math.floor(n / 3))), am: weakest('Astra Militarum', Math.min(4, 1 + Math.floor(n / 3))) };
}
/** Los orkos llegan antes si te respetan. */
export function orkRound(): number {
  const c = crusade();
  const lg = (c as (CState & { liga?: { bonus: number } }) | null)?.liga;
  const respect = c ? 25 + 3 * c.raids + 6 * c.conquests + (lg?.bonus ?? 0) : 0;
  return respect >= 60 ? 2 : 3;
}
