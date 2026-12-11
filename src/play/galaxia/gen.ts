// 🌌 GENERADOR DE LA GALAXIA (Gran Cruzada, fase B). Todo sale de una semilla: la misma semilla da siempre la misma
// galaxia, así que solo se guarda la semilla y lo que cambia (dueños, exploración…).
// Cada punto del mapa es un SISTEMA SOLAR único: su estrella, sus planetas, cinturones de asteroides, estaciones y
// anomalías, con riqueza mineral, agua, estabilidad gravitatoria y corrupción disforme propias.
// Sectores: la galaxia sigue la imagen de fondo y se parte en 13 sectores unidos por pocos pasos (cuellos de botella).
// Regiones: el Imperio (3 sectores), los T'au y los orkos (2 cada uno), tu sector y, entre
// todos, la ZONA MUERTA: sistemas sin dueño, piratas y tormentas de la disformidad.

import { getLang, L } from '../../i18n';
import { MASK, MASK_H, MASK_W } from './mascara';

export type Fac = 'anarquia' | 'imperio' | 'tau' | 'orkos' | 'libre' | 'llama';
export type Region = 'anarquia' | 'imperio' | 'tau' | 'orkos' | 'muerta';
export type BodyKind = 'planeta' | 'gigante' | 'asteroides' | 'estacion' | 'anomalia';
export type PlanetType = 'colmena' | 'forja' | 'agricola' | 'minero' | 'oceanico' | 'helado' | 'desertico' | 'volcanico' | 'toxico' | 'jardin' | 'muerto' | 'tumba' | 'gaseoso';
export type Phenomenon = 'grieta' | 'veta' | 'ruina' | 'nebulosa' | 'pecio';
export type LaneKind = 'imperial' | 'esfera' | 'senda' | 'anarquista' | 'frontera' | 'muerta' | 'contrabando' | 'salto';

export interface Body {
  id: string;
  name: string;
  kind: BodyKind;
  type?: PlanetType; // planetas y gigantes
  phenomenon?: Phenomenon; // anomalías
  orbit: number; // radio de la órbita (unidades del mapa orbital)
  angle: number; // posición inicial (grados)
  size: number;
  minerals: number; // 0–100
  water: number;
  gold: number;
  diamonds: number;
  habit: number; // habitabilidad 0–100
  moons: number;
  pop: number; // millones (solo mundos habitados)
}
export interface Star {
  kind: string;
  color: string;
  size: number;
}
export interface Sys {
  id: string;
  name: string;
  x: number;
  y: number;
  region: Region;
  owner: Fac; // dueño al empezar
  capital: boolean;
  garrison: number;
  star: Star;
  bodies: Body[];
  wealth: number; // riqueza mineral media
  water: number;
  stability: number; // estabilidad gravitatoria
  corruption: number; // índice de corrupción disforme
  sector?: number; // sector estelar (entre sectores solo hay unos pocos pasos)
}
export interface Lane {
  id: string;
  a: string;
  b: string;
  kind: LaneKind;
  alarm: number; // 0–3: cuánto hace saltar las alarmas de los imperios usarla (Amenaza)
  danger: number; // 0–10: Nivel de Amenaza de la ruta (piratas, patrullas, tormentas)
  len: number;
  choke?: boolean; // paso entre sectores: un cuello de botella
}
export interface Sector {
  id: number;
  name: string;
  x: number;
  y: number;
  region: Region;
}
export interface Galaxy {
  seed: number;
  w: number;
  h: number;
  systems: Sys[];
  lanes: Lane[];
  byId: Record<string, Sys>;
  adj: Record<string, Lane[]>;
  home: string;
  sectors?: Sector[];
}

/** El mapa tiene las proporciones de la imagen de fondo (3168×1344). */
export const GW = 2600;
export const GH = 1103;

// ───────── azar con semilla ─────────
export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type R = () => number;
const pick = <T>(r: R, xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
const int = (r: R, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
function weighted<T extends string>(r: R, w: Partial<Record<T, number>>): T {
  const ent = Object.entries(w) as [T, number | undefined][];
  const tot = ent.reduce((a, [, v]) => a + (v ?? 0), 0);
  let x = r() * tot;
  for (const [k, v] of ent) if ((x -= v ?? 0) <= 0) return k;
  return Object.keys(w)[0] as T;
}

// ───────── nombres ─────────
const SYL: Record<Region, { a: string[]; b: string[]; c: string[] }> = {
  imperio: {
    a: ['Hes', 'Vael', 'Cad', 'Mor', 'Ost', 'Ar', 'Bel', 'Cas', 'Dor', 'Gal', 'Ner', 'Sol', 'Tyr', 'Val', 'Aur', 'Prae', 'Sev', 'Ter', 'Lux', 'Cor'],
    b: ['pe', 'ra', 'ri', 'tor', 'ma', 'lis', 'ga', 've', 'cu', 'do', 'na', 'si', 'ther', 'mon', 'lan'],
    c: ['ra', 'ia', 'us', 'on', 'is', 'um', 'ax', 'ar', 'ex', 'ane', 'ium', 'ora'],
  },
  tau: {
    a: ["Fal'", "Sha'", "Vel'", "Dal'", "Bork'", "Ke'", "Vior'", "Sa'", "T'", "Ksi'", "Mu'", "Ior'"],
    b: ['shi', 'vor', 'ka', 'yth', 'lum', 'ra', 'mo', 'ten', 'au'],
    c: ['a', 'an', 'ra', 'o', 'el', 'ya', ''],
  },
  orkos: {
    a: ['Gork', 'Mork', 'Zog', 'Grot', 'Krump', 'Snag', 'Rokk', 'Skab', 'Gaz', 'Urk', 'Drog', 'Brak', 'Muk', 'Nob'],
    b: ['', 'ga', 'za', 'ul', 'ruk', 'og', 'dak'],
    c: ['', 'gutz', 'toof', 'nadir', 'krag', 'snot', 'zap'],
  },
  anarquia: {
    a: [
      'Barricada',
      'Comuna Libre',
      'Alba Roja',
      'La Huelga',
      'Fragua del Pueblo',
      'Asamblea',
      'Ágora',
      'Mutua',
      'Insumisa',
      'Utopía',
      'Sin Patria',
      'Tierra y Libertad',
      'Ateneo',
      'Bandera Negra',
      'Comuna de Hierro',
      'Durruti',
      'Nadie Manda',
      'Pan y Rosas',
    ],
    b: [''],
    c: [''],
  },
  muerta: {
    a: ['Ceniza', 'Silencio', 'Morrow', 'Ruina', 'Ecos', 'Vacío', 'Hollín', 'Penumbra', 'Osario', 'Grieta', 'Escoria', 'Ocaso', 'Herrumbre', 'Sombra', 'Lamento', 'Deriva', 'Sudario', 'Fosa'],
    b: [' de '],
    c: ['Nadie', 'los Ahogados', 'Hierro', 'Ámbar', 'las Mil Tumbas', 'Kethis', 'Puerta Mortis', 'la Vigilia', 'Óxido', 'Cristal', 'las Viudas', 'los Olvidados', 'Sal', 'Plomo', 'la Última Luz'],
  },
};
const SUFFIX: Record<Region, string[]> = { imperio: ['', ' Prime', ' Secundus', ' Majoris', ' Minor', ''], tau: ['', '', ' Sept'], orkos: ['', '', ' Prime'], anarquia: [''], muerta: [''] };
function sysName(r: R, region: Region, used: Set<string>): string {
  for (let k = 0; k < 30; k++) {
    const s = SYL[region];
    let n =
      region === 'muerta'
        ? r() < 0.6
          ? `${pick(r, s.a)}${pick(r, s.b)}${pick(r, s.c)}`
          : `${pick(r, s.a)}-${int(r, 2, 99)}`
        : region === 'anarquia'
          ? pick(r, s.a)
          : `${pick(r, s.a)}${pick(r, s.b)}${pick(r, s.c)}${pick(r, SUFFIX[region])}`;
    n = n.charAt(0).toUpperCase() + n.slice(1);
    if (!used.has(n)) {
      used.add(n);
      return n;
    }
  }
  const n = `${pick(r, SYL[region].a)}-${int(r, 100, 999)}`;
  used.add(n);
  return n;
}
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

// ───────── estrellas y cuerpos ─────────
const STARS: Record<string, { color: string; size: number; w: number }> = {
  'enana amarilla': { color: '#fde68a', size: 9, w: 30 },
  'enana roja': { color: '#f87171', size: 7, w: 26 },
  'gigante roja': { color: '#fb923c', size: 14, w: 10 },
  'gigante azul': { color: '#93c5fd', size: 13, w: 7 },
  'enana blanca': { color: '#f1f5f9', size: 5, w: 9 },
  'estrella binaria': { color: '#fcd34d', size: 10, w: 8 },
  púlsar: { color: '#c4b5fd', size: 5, w: 4 },
  'agujero negro': { color: '#1e1b4b', size: 11, w: 3 },
  'estrella moribunda': { color: '#9ca3af', size: 8, w: 3 },
};
const STAR_NAMES: Record<string, [string, string]> = {
  'enana amarilla': ['enana amarilla', 'yellow dwarf'],
  'enana roja': ['enana roja', 'red dwarf'],
  'gigante roja': ['gigante roja', 'red giant'],
  'gigante azul': ['gigante azul', 'blue giant'],
  'enana blanca': ['enana blanca', 'white dwarf'],
  'estrella binaria': ['estrella binaria', 'binary star'],
  púlsar: ['púlsar', 'pulsar'],
  'agujero negro': ['agujero negro', 'black hole'],
  'estrella moribunda': ['estrella moribunda', 'dying star'],
};
/** 🌟 Cómo es de verdad cada estrella: una variante vistosa de su tipo (quásar, magnetar, Wolf-Rayet…). Sale de un
 *  hash del sistema, NO del generador aleatorio: las galaxias y las partidas guardadas no cambian. `img` es su cuadro
 *  pintado (public/estrellas/<img>.jpg). */
const LOOK: Record<string, [string, string, string]> = {
  'enana-amarilla': ['enana amarilla', 'yellow dwarf', 'enana-amarilla'],
  'enana-roja': ['enana roja', 'red dwarf', 'enana-roja'],
  'gigante-roja': ['gigante roja', 'red giant', 'gigante-roja'],
  'gigante-azul': ['gigante azul', 'blue giant', 'gigante-azul'],
  'enana-blanca': ['enana blanca', 'white dwarf', 'enana-blanca'],
  'estrella-binaria': ['estrella binaria', 'binary star', 'estrella-binaria'],
  pulsar: ['púlsar', 'pulsar', 'pulsar'],
  'agujero-negro': ['agujero negro', 'black hole', 'agujero-negro'],
  'estrella-moribunda': ['estrella moribunda', 'dying star', 'estrella-moribunda'],
  quasar: ['quásar', 'quasar', 'quasar'],
  'estrella-de-neutrones': ['estrella de neutrones', 'neutron star', 'estrella-de-neutrones'],
  magnetar: ['magnetar', 'magnetar', 'magnetar'],
  'supergigante-azul': ['supergigante azul', 'blue supergiant', 'supergigante-azul'],
  'wolf-rayet': ['estrella de Wolf-Rayet', 'Wolf-Rayet star', 'wolf-rayet'],
  'enana-marron': ['enana marrón', 'brown dwarf', 'enana-marron'],
  'nebulosa-planetaria': ['nebulosa planetaria', 'planetary nebula', 'nebulosa-planetaria'],
  'hipergigante-roja': ['hipergigante roja', 'red hypergiant', 'hipergigante-roja'],
  'estrella-del-caos': ['estrella tocada por la disformidad', 'warp-touched star', 'estrella-del-caos'],
};
const VARIANTES: Record<string, [string, number][]> = {
  'agujero negro': [['quasar', 0.35]],
  púlsar: [['estrella-de-neutrones', 0.35], ['magnetar', 0.25]],
  'gigante azul': [['supergigante-azul', 0.3], ['wolf-rayet', 0.2]],
  'enana roja': [['enana-marron', 0.2]],
  'gigante roja': [['hipergigante-roja', 0.25]],
  'estrella moribunda': [['nebulosa-planetaria', 0.5]],
};
const slugStar = (k: string) => k.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-');
export function starLook(s: { id: string; star: Star; corruption?: number }): { key: string; name: string; img: string } {
  let h = 2166136261;
  for (const c of `${s.id}*`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  let x = (h % 10000) / 10000;
  let key = slugStar(s.star.kind);
  if ((s.corruption ?? 0) >= 60 && x < 0.3) key = 'estrella-del-caos';
  else
    for (const [v, p] of VARIANTES[s.star.kind] ?? []) {
      if (x < p) {
        key = v;
        break;
      }
      x -= p;
    }
  const l = LOOK[key] ?? [s.star.kind, s.star.kind, key];
  return { key, name: L(l[0], l[1]), img: l[2] };
}
export const starKindName = (k: string) => {
  const pair = STAR_NAMES[k];
  return pair ? L(pair[0], pair[1]) : k;
};
export const PHENOMENA: Record<Phenomenon, { name: string; text: string; color: string }> = {
  grieta: {
    get name() { return L('Grieta psíquica', 'Psychic rift'); },
    get text() { return L('Una herida en la realidad que canta. Acelera la investigación disforme y potencia los templos cercanos.', 'A singing wound in reality. Accelerates warp research and empowers nearby temples.'); },
    color: '#a855f7',
  },
  veta: {
    get name() { return L('Veta cristalina etérea', 'Aetheric crystal seam'); },
    get text() { return L('Cristales que crecen hacia dentro del espacio. Mejoras de extracción de oro, diamantes y mineral.', 'Crystals growing inward into space. Boosts gold, diamond, and mineral extraction.'); },
    color: '#22d3ee',
  },
  ruina: {
    get name() { return L('Ruina arqueológica', 'Archaeological ruin'); },
    get text() { return L('Un mundo tumba anterior a la humanidad. Riesgo de catástrofe… o de despertar a un Dios Menor del Caos.', 'A tomb world older than humanity. Risk of catastrophe… or of awakening a Minor Chaos God.'); },
    color: '#f59e0b',
  },
  nebulosa: {
    get name() { return L('Nebulosa cantora', 'Singing nebula'); },
    get text() { return L('Gas psíquico que emite frecuencias imposibles. Oculta flotas y confunde sensores.', 'Psychic gas emitting impossible frequencies. Conceals fleets and scrambles sensors.'); },
    color: '#f472b6',
  },
  pecio: {
    get name() { return L('Pecio ancestral', 'Ancestral hulk'); },
    get text() { return L('Una nave petrificada en el tiempo. Puede guardar tecnología olvidada… o algo que espera.', 'A vessel petrified in time. May hold forgotten technology… or something waiting.'); },
    color: '#94a3b8',
  },
};
export const PLANET_TYPES: Record<PlanetType, { name: string; color: string }> = {
  colmena: { get name() { return L('mundo colmena', 'hive world'); }, color: '#d6b37a' },
  forja: { get name() { return L('mundo forja', 'forge world'); }, color: '#ef4444' },
  agricola: { get name() { return L('mundo agrícola', 'agri-world'); }, color: '#84cc16' },
  minero: { get name() { return L('mundo minero', 'mining world'); }, color: '#a8a29e' },
  oceanico: { get name() { return L('mundo oceánico', 'ocean world'); }, color: '#3b82f6' },
  helado: { get name() { return L('mundo helado', 'ice world'); }, color: '#e0f2fe' },
  desertico: { get name() { return L('mundo desértico', 'desert world'); }, color: '#eab308' },
  volcanico: { get name() { return L('mundo volcánico', 'volcanic world'); }, color: '#f97316' },
  toxico: { get name() { return L('mundo tóxico', 'toxic world'); }, color: '#65a30d' },
  jardin: { get name() { return L('mundo jardín', 'garden world'); }, color: '#10b981' },
  muerto: { get name() { return L('mundo muerto', 'dead world'); }, color: '#6b7280' },
  tumba: { get name() { return L('mundo tumba', 'tomb world'); }, color: '#78716c' },
  gaseoso: { get name() { return L('gigante gaseoso', 'gas giant'); }, color: '#c084fc' },
};

function planetType(r: R, zone: number, region: Region): PlanetType {
  // zona 0 = interior (caliente), 1 = templada, 2 = exterior (fría)
  if (zone === 0) return weighted(r, { volcanico: 4, desertico: 3, toxico: 2, minero: 2, muerto: 1 });
  if (zone === 2) return weighted(r, { helado: 5, muerto: 2, minero: 2, tumba: region === 'muerta' ? 2 : 0.5 });
  const civ =
    region === 'imperio' ? { colmena: 3, forja: 1.2, agricola: 3 } : region === 'tau' ? { colmena: 1.5, agricola: 2, forja: 0.8 } : region === 'orkos' ? { forja: 0.6, minero: 2 } : { colmena: 0.3 };
  return weighted<PlanetType>(r, { oceanico: 2, desertico: 1.5, toxico: 1, jardin: 1, agricola: 1, minero: 1.5, tumba: region === 'muerta' ? 1.2 : 0.2, ...civ });
}

function makeBodies(r: R, sysName_: string, region: Region, starKind: string): Body[] {
  const bodies: Body[] = [];
  const n = int(r, 2, 8);
  let orbit = 38 + int(r, 0, 12);
  let pn = 0;
  for (let i = 0; i < n; i++) {
    const zone = i < n * 0.3 ? 0 : i < n * 0.7 ? 1 : 2;
    const belt = r() < 0.18;
    if (belt) {
      const beltNames: [string, string][] = [
        ['Cinturón de Hierro', 'Iron Belt'],
        ['Cinturón Rojo', 'Red Belt'],
        ['Cinturón de Escarcha', 'Frost Belt'],
        ['Cinturón de Ceniza', 'Ash Belt'],
        ['Cinturón Hueco', 'Hollow Belt'],
        ['Cinturón de Cristal', 'Crystal Belt'],
      ];
      const bn = beltNames[int(r, 0, 5)];
      bodies.push({
        id: `b${i}`,
        name: L(bn[0], bn[1]),
        kind: 'asteroides',
        orbit,
        angle: 0,
        size: 0,
        minerals: int(r, 40, 100),
        water: zone === 2 ? int(r, 30, 80) : int(r, 0, 25),
        gold: int(r, 5, 60),
        diamonds: int(r, 0, 45),
        habit: 0,
        moons: 0,
        pop: 0,
      });
    } else {
      const gas = zone === 2 && r() < 0.45;
      const type: PlanetType = gas ? 'gaseoso' : planetType(r, zone, region);
      const habitable = ['colmena', 'agricola', 'jardin', 'oceanico', 'forja'].includes(type);
      const civ = region !== 'muerta' && region !== 'anarquia' && habitable;
      bodies.push({
        id: `b${i}`,
        name: `${sysName_} ${ROMAN[pn++] ?? pn}`,
        kind: gas ? 'gigante' : 'planeta',
        type,
        orbit,
        angle: int(r, 0, 359),
        size: gas ? int(r, 9, 14) : int(r, 4, 8),
        minerals: type === 'minero' ? int(r, 60, 100) : type === 'volcanico' ? int(r, 40, 90) : int(r, 5, 60),
        water: type === 'oceanico' ? int(r, 80, 100) : type === 'helado' ? int(r, 60, 100) : type === 'jardin' || type === 'agricola' ? int(r, 40, 80) : int(r, 0, 35),
        gold: int(r, 0, type === 'desertico' || type === 'volcanico' ? 70 : 35),
        diamonds: int(r, 0, type === 'volcanico' || type === 'helado' ? 50 : 20),
        habit: type === 'jardin' ? int(r, 75, 100) : habitable ? int(r, 45, 85) : gas ? 0 : int(r, 0, 25),
        moons: gas ? int(r, 2, 9) : int(r, 0, 3),
        pop: civ ? (type === 'colmena' ? int(r, 4000, 60000) : type === 'forja' ? int(r, 900, 9000) : int(r, 50, 900)) : 0,
      });
    }
    orbit += 22 + int(r, 0, 18);
  }
  // estación abandonada y anomalía
  if (r() < 0.18) {
    const stNames: [string, string][] = [
      ['Estación Vigilia', 'Watch Station'],
      ['Estación Caronte', 'Charon Station'],
      ['Estación Sextante', 'Sextant Station'],
      ['Estación Letanía', 'Litany Station'],
      ['Estación Pozo', 'Well Station'],
      ['Estación Faro', 'Beacon Station'],
    ];
    const sn = stNames[int(r, 0, 5)];
    bodies.push({
      id: 'st',
      name: L(sn[0], sn[1]),
      kind: 'estacion',
      orbit: int(r, 50, Math.max(60, orbit - 20)),
      angle: int(r, 0, 359),
      size: 3,
      minerals: int(r, 0, 20),
      water: 0,
      gold: int(r, 0, 40),
      diamonds: 0,
      habit: 0,
      moons: 0,
      pop: 0,
    });
  }
  const anomalyChance = region === 'muerta' ? 0.22 : starKind === 'agujero negro' || starKind === 'púlsar' ? 0.5 : 0.05;
  if (r() < anomalyChance) {
    const ph = weighted<Phenomenon>(r, { grieta: 3, veta: 3, ruina: 2, nebulosa: 2, pecio: 2 });
    bodies.push({
      id: 'an',
      name: PHENOMENA[ph].name,
      kind: 'anomalia',
      phenomenon: ph,
      orbit: int(r, 45, Math.max(55, orbit)),
      angle: int(r, 0, 359),
      size: 6,
      minerals: 0,
      water: 0,
      gold: 0,
      diamonds: ph === 'veta' ? int(r, 40, 90) : 0,
      habit: 0,
      moons: 0,
      pop: 0,
    });
  }
  return bodies;
}

// ───────── sectores ─────────
const SECTOR_NAMES = [
  'Erebo',
  'Ceniza',
  'Vigilia',
  'Hierro Negro',
  'Lamento',
  'Brasa',
  'Umbra',
  'Ofrenda',
  'Herrumbre',
  'Sudario',
  'Ocaso',
  'Abismo',
  'Espina',
  'Grieta',
  'Calavera',
  'Letanía',
  'Mortaja',
  'Escoria',
];
const sectorRad = (x: number, y: number) => Math.hypot((x - GW / 2) / (GW / 2), (y - GH / 2) / (GH / 2));
export const REGION_OWNER: Record<Region, Fac> = { anarquia: 'libre', imperio: 'imperio', tau: 'tau', orkos: 'orkos', muerta: 'libre' };

/** Poisson disc (Bridson): puntos repartidos sin amontonarse. */
function poisson(r: R, w: number, h: number, d: number): { x: number; y: number }[] {
  const cell = d / Math.SQRT2;
  const gw = Math.ceil(w / cell);
  const gh = Math.ceil(h / cell);
  const grid: number[] = new Array(gw * gh).fill(-1);
  const pts: { x: number; y: number }[] = [];
  const active: number[] = [];
  const add = (x: number, y: number) => {
    pts.push({ x, y });
    active.push(pts.length - 1);
    grid[Math.floor(y / cell) * gw + Math.floor(x / cell)] = pts.length - 1;
  };
  add(w / 2 + (r() - 0.5) * 100, h / 2 + (r() - 0.5) * 100);
  while (active.length) {
    const ai = Math.floor(r() * active.length);
    const p = pts[active[ai]];
    let found = false;
    for (let k = 0; k < 24; k++) {
      const ang = r() * Math.PI * 2;
      const rad = d * (1 + r());
      const x = p.x + Math.cos(ang) * rad;
      const y = p.y + Math.sin(ang) * rad;
      if (x < 40 || y < 40 || x > w - 40 || y > h - 40) continue;
      const gx = Math.floor(x / cell);
      const gy = Math.floor(y / cell);
      let ok = true;
      for (let yy = Math.max(0, gy - 2); yy <= Math.min(gh - 1, gy + 2) && ok; yy++)
        for (let xx = Math.max(0, gx - 2); xx <= Math.min(gw - 1, gx + 2); xx++) {
          const q = grid[yy * gw + xx];
          if (q >= 0 && (pts[q].x - x) ** 2 + (pts[q].y - y) ** 2 < d * d) {
            ok = false;
            break;
          }
        }
      if (ok) {
        add(x, y);
        found = true;
        break;
      }
    }
    if (!found) active.splice(ai, 1);
  }
  return pts;
}

const LANE_INFO: Record<LaneKind, { alarm: [number, number]; danger: [number, number] }> = {
  imperial: { alarm: [3, 3], danger: [1, 2] },
  esfera: { alarm: [3, 3], danger: [1, 3] },
  senda: { alarm: [1, 1], danger: [4, 6] },
  anarquista: { alarm: [0, 0], danger: [1, 2] },
  frontera: { alarm: [2, 2], danger: [3, 5] },
  muerta: { alarm: [0, 0], danger: [5, 8] },
  contrabando: { alarm: [1, 1], danger: [2, 4] },
  salto: { alarm: [0, 0], danger: [8, 10] },
};

const cache = new Map<string, Galaxy>();

export function generateGalaxy(seed: number): Galaxy {
  const ckey = `${seed}:${getLang()}`;
  const hit = cache.get(ckey);
  if (hit) return hit;
  const r = rng(seed);
  // los sistemas nacen donde la imagen de fondo tiene galaxia (brazos, núcleo, nebulosas)
  const dens = (x: number, y: number) => {
    const cx = Math.min(MASK_W - 1, Math.max(0, Math.floor((x / GW) * MASK_W)));
    const cy = Math.min(MASK_H - 1, Math.max(0, Math.floor((y / GH) * MASK_H)));
    return +MASK[cy][cx] / 9;
  };
  const pts = poisson(r, GW, GH, 50).filter((p) => r() < Math.min(1, dens(p.x, p.y) * 1.5));
  const n = pts.length;
  // rutas candidatas: grafo de Gabriel (vecinos naturales)
  const cand: [number, number, number][] = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const a = pts[i];
      const b = pts[j];
      const d2 = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
      if (d2 > 175 * 175) continue;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      let gab = true;
      for (let k = 0; k < n && gab; k++) if (k !== i && k !== j && (pts[k].x - mx) ** 2 + (pts[k].y - my) ** 2 < d2 / 4) gab = false;
      if (gab) cand.push([i, j, Math.sqrt(d2)]);
    }
  cand.sort((a, b) => a[2] - b[2]);
  // sectores: k-medias sobre los sistemas (semillas lo más separadas posible)
  const K = 13;
  const cen: { x: number; y: number }[] = [{ ...pts[Math.floor(r() * n)] }];
  while (cen.length < K) {
    let bi = 0;
    let bd = -1;
    pts.forEach((p, i) => {
      const d = Math.min(...cen.map((c) => (c.x - p.x) ** 2 + (c.y - p.y) ** 2));
      if (d > bd) ((bd = d), (bi = i));
    });
    cen.push({ ...pts[bi] });
  }
  const sec: number[] = new Array(n).fill(0);
  for (let it = 0; it < 12; it++) {
    pts.forEach((p, i) => {
      let b = 0;
      cen.forEach((c, k) => {
        if ((c.x - p.x) ** 2 + (c.y - p.y) ** 2 < (cen[b].x - p.x) ** 2 + (cen[b].y - p.y) ** 2) b = k;
      });
      sec[i] = b;
    });
    cen.forEach((c, k) => {
      const m = pts.filter((_, i) => sec[i] === k);
      if (m.length) ((c.x = m.reduce((a, q) => a + q.x, 0) / m.length), (c.y = m.reduce((a, q) => a + q.y, 0) / m.length));
    });
  }
  const size = cen.map((_, k) => sec.filter((x) => x === k).length);
  const sAdj: Set<number>[] = cen.map(() => new Set<number>());
  for (const [i, j] of cand) if (sec[i] !== sec[j]) (sAdj[sec[i]].add(sec[j]), sAdj[sec[j]].add(sec[i]));
  const hops = (from: number) => {
    const d = cen.map(() => 99);
    d[from] = 0;
    const q = [from];
    while (q.length) {
      const x = q.shift()!;
      for (const y of sAdj[x]) if (d[y] > d[x] + 1) ((d[y] = d[x] + 1), q.push(y));
    }
    return d;
  };
  // a quién pertenece cada sector: tu cuna a media distancia del núcleo, las tres potencias lejos de ti y entre sí
  const secRegion: Region[] = cen.map(() => 'muerta');
  const core = cen.reduce((b, c, k) => (sectorRad(c.x, c.y) < sectorRad(cen[b].x, cen[b].y) ? k : b), 0);
  const homeOpts = cen.map((c, k) => k).filter((k) => k !== core && size[k] >= 8 && sectorRad(cen[k].x, cen[k].y) > 0.28 && sectorRad(cen[k].x, cen[k].y) < 0.72);
  const hs = homeOpts.length ? homeOpts[Math.floor(r() * homeOpts.length)] : cen.map((_, k) => k).find((k) => k !== core)!;
  secRegion[hs] = 'anarquia';
  const taken = new Set([core, hs]);
  const dists = [hops(hs)];
  const seeds: Partial<Record<Region, number>> = {};
  for (const f of ['imperio', 'tau', 'orkos'] as const) {
    const opts = cen.map((_, k) => k).filter((k) => !taken.has(k) && size[k] >= 6);
    const score = (k: number) => Math.min(...dists.map((d) => Math.min(d[k], 6))) * 10 + size[k] / 10 + r();
    const k = opts.sort((a, b) => score(b) - score(a))[0];
    if (k === undefined) continue;
    seeds[f] = k;
    secRegion[k] = f;
    taken.add(k);
    dists.push(hops(k));
  }
  const nearHome = sAdj[hs];
  for (const [f, extra] of [
    ['imperio', 2],
    ['tau', 1],
    ['orkos', 1],
  ] as const)
    for (let e = 0; e < extra; e++) {
      const mine = cen.map((_, k) => k).filter((k) => secRegion[k] === f);
      const opts = [...new Set(mine.flatMap((k) => [...sAdj[k]]))].filter((k) => !taken.has(k));
      const best = opts.sort((a, b) => Number(nearHome.has(a)) - Number(nearHome.has(b)) || size[b] - size[a])[0];
      if (best === undefined) break;
      secRegion[best] = f;
      taken.add(best);
    }
  const REGIONS = (['imperio', 'tau', 'orkos', 'anarquia'] as const)
    .filter((f) => f === 'anarquia' || seeds[f] !== undefined)
    .map((f) => ({ id: f, ...cen[f === 'anarquia' ? hs : seeds[f]!], r: f === 'anarquia' ? 150 : 300 }));
  const names = [...SECTOR_NAMES].sort(() => r() - 0.5);
  const sectors: Sector[] = cen.map((c, k) => ({ id: k, name: k === core ? L('Núcleo', 'Core') : names[k % names.length], x: Math.round(c.x), y: Math.round(c.y), region: secRegion[k] }));
  const used = new Set<string>();
  const systems: Sys[] = pts.map((p, i) => {
    const region = secRegion[sec[i]];
    const starKind = weighted(
      r,
      Object.fromEntries(Object.entries(STARS).map(([k, v]) => [k, region === 'muerta' && (k === 'agujero negro' || k === 'estrella moribunda' || k === 'púlsar') ? v.w * 3 : v.w])) as Record<
        string,
        number
      >,
    );
    const name = sysName(r, region, used);
    const bodies = makeBodies(r, name, region, starKind);
    const mats = bodies.filter((b) => b.kind !== 'anomalia');
    const avg = (f: (b: Body) => number) => Math.round(mats.reduce((a, b) => a + f(b), 0) / Math.max(1, mats.length));
    const owner = REGION_OWNER[region];
    return {
      id: `s${i}`,
      name,
      x: Math.round(p.x),
      y: Math.round(p.y),
      region,
      owner,
      capital: false,
      garrison: owner === 'libre' ? (r() < 0.3 ? 1 : 0) : int(r, 1, 3),
      star: { kind: starKind, color: STARS[starKind].color, size: STARS[starKind].size },
      bodies,
      wealth: avg((b) => b.minerals),
      water: avg((b) => b.water),
      stability: starKind === 'agujero negro' || starKind === 'púlsar' ? int(r, 5, 40) : int(r, 40, 100),
      corruption: Math.min(100, (region === 'muerta' ? int(r, 25, 70) : int(r, 0, 35)) + (bodies.some((b) => b.kind === 'anomalia') ? 25 : 0)),
      sector: sec[i],
    };
  });
  const byId = Object.fromEntries(systems.map((s) => [s.id, s]));
  // capitales: el sistema más cercano al centro de cada facción; refuerzos alrededor
  for (const g of REGIONS) {
    const mine = systems.filter((s) => s.region === g.id);
    if (!mine.length) continue;
    const cap = mine.reduce((a, b) => (Math.hypot(a.x - g.x, a.y - g.y) < Math.hypot(b.x - g.x, b.y - g.y) ? a : b));
    cap.capital = true;
    if (g.id !== 'anarquia') {
      cap.garrison = 6;
      for (const s of mine) if (s !== cap && Math.hypot(s.x - cap.x, s.y - cap.y) < g.r * 0.45) s.garrison = Math.max(s.garrison, int(r, 3, 5));
      // un mundo forja en la capital imperial
      if (g.id === 'imperio') {
        const p = cap.bodies.find((b) => b.kind === 'planeta');
        if (p) Object.assign(p, { type: 'forja', pop: 12000, habit: 60 });
      }
    }
  }
  // tu sistema natal: Roca Negra (asteroide hueco) y un mundo habitable
  const home = systems.find((s) => s.region === 'anarquia' && s.capital) ?? systems[0];
  home.owner = 'anarquia';
  home.garrison = 0;
  const homeName = L('Roca Negra', 'Black Rock');
  home.name = homeName;
  home.star = { kind: 'enana roja', color: STARS['enana roja'].color, size: 7 };
  home.bodies = [
    { id: 'roca', name: L('Roca Negra (asteroide hueco)', 'Black Rock (hollow asteroid)'), kind: 'asteroides', orbit: 46, angle: 0, size: 0, minerals: 70, water: 20, gold: 15, diamonds: 10, habit: 0, moons: 0, pop: 0 },
    {
      id: 'nac',
      name: L('El nacimiento de The Anarchist Wind', 'Birthplace of The Anarchist Wind'),
      kind: 'planeta',
      type: 'agricola',
      orbit: 82,
      angle: 140,
      size: 7,
      minerals: 30,
      water: 65,
      gold: 10,
      diamonds: 5,
      habit: 70,
      moons: 1,
      pop: 3,
    },
    ...home.bodies.slice(0, 3).map((b, i) => ({ ...b, id: `h${i}`, orbit: 118 + i * 34, name: b.kind === 'planeta' || b.kind === 'gigante' ? `${homeName} ${ROMAN[i + 2]}` : b.name })),
  ];
  // el sector principal siempre tiene una veta rica en oro (si no, la bancarrota llega sola)
  {
    const rich = home.bodies.find((b) => b.id.startsWith('h') && (b.kind === 'asteroides' || (b.kind === 'planeta' && b.habit < 35)));
    if (rich) rich.gold = Math.max(rich.gold, 72);
    else home.bodies[0].gold = Math.max(home.bodies[0].gold, 65);
  }

  // rutas: dentro de un sector, todos los vecinos naturales; ENTRE sectores, solo uno o dos pasos (cuellos de botella)
  const pairs = new Map<number, number[]>();
  cand.forEach(([i, j], k) => {
    if (sec[i] === sec[j]) return;
    const key = Math.min(sec[i], sec[j]) * 100 + Math.max(sec[i], sec[j]);
    pairs.set(key, [...(pairs.get(key) ?? []), k]);
  });
  const allowed = new Set(cand.map((c, k) => k).filter((k) => sec[cand[k][0]] === sec[cand[k][1]]));
  const mid = (k: number) => ({ x: (pts[cand[k][0]].x + pts[cand[k][1]].x) / 2, y: (pts[cand[k][0]].y + pts[cand[k][1]].y) / 2 });
  for (const ks of pairs.values()) {
    allowed.add(ks[0]);
    if (ks.length >= 6 && r() < 0.5) {
      const m0 = mid(ks[0]);
      const second = ks.find((k) => Math.hypot(mid(k).x - m0.x, mid(k).y - m0.y) > 250);
      if (second !== undefined) allowed.add(second);
    }
  }
  const kept = cand.filter((_, k) => allowed.has(k));
  cand.length = 0;
  cand.push(...kept);
  const parent = systems.map((_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const keep = new Set<number>();
  cand.forEach(([i, j], k) => {
    const a = find(i);
    const b = find(j);
    if (a !== b) {
      parent[a] = b;
      keep.add(k);
    }
  });
  // puentes por el vacío: si algún brazo ha quedado aislado, se une por el par de sistemas más cercano
  for (;;) {
    const roots = new Set(systems.map((_, i) => find(i)));
    if (roots.size <= 1) break;
    let best: [number, number, number] | null = null;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        if (find(i) === find(j)) continue;
        const d = Math.hypot(systems[i].x - systems[j].x, systems[i].y - systems[j].y);
        if (!best || d < best[2]) best = [i, j, d];
      }
    if (!best) break;
    parent[find(best[0])] = find(best[1]);
    keep.add(cand.length);
    cand.push(best);
  }
  const lanes: Lane[] = [];
  const kindOf = (a: Sys, b: Sys): LaneKind => {
    if (a.region === 'anarquia' || b.region === 'anarquia') return a.region === b.region ? 'anarquista' : 'muerta';
    if (a.region === 'muerta' && b.region === 'muerta') return 'muerta';
    if (a.region !== b.region) return 'frontera';
    return a.region === 'imperio' ? 'imperial' : a.region === 'tau' ? 'esfera' : 'senda';
  };
  cand.forEach(([i, j, len], k) => {
    const a = systems[i];
    const b = systems[j];
    let kind = kindOf(a, b);
    const choke = a.sector !== b.sector;
    // la zona muerta es dispersa: se pierden rutas que no hacen falta para llegar a todo
    if (!keep.has(k) && !choke && kind === 'muerta' && r() < 0.4) return;
    if (!keep.has(k) && (kind === 'imperial' || kind === 'esfera' || kind === 'frontera') && r() < 0.14) kind = 'contrabando';
    const li = LANE_INFO[kind];
    lanes.push({ id: `l${lanes.length}`, a: a.id, b: b.id, kind, alarm: li.alarm[0], danger: int(r, li.danger[0], li.danger[1]), len: Math.round(len), ...(choke ? { choke: true } : {}) });
  });
  // saltos disformes: atajos largos y peligrosos entre sistemas corruptos de la zona muerta
  const dead = systems.filter((s) => s.region === 'muerta' && s.corruption > 45);
  for (let k = 0; k < 4 && dead.length > 3; k++) {
    const a = pick(r, dead);
    const b = pick(r, dead);
    const len = Math.hypot(a.x - b.x, a.y - b.y);
    if (a === b || len < 350) continue;
    lanes.push({ id: `l${lanes.length}`, a: a.id, b: b.id, kind: 'salto', alarm: 0, danger: int(r, 8, 10), len: Math.round(len) });
  }
  const adj: Record<string, Lane[]> = Object.fromEntries(systems.map((s) => [s.id, []]));
  for (const l of lanes) {
    adj[l.a].push(l);
    adj[l.b].push(l);
  }
  const g: Galaxy = { seed, w: GW, h: GH, systems, lanes, byId, adj, home: home.id, sectors };
  cache.set(ckey, g);
  return g;
}

export const other = (l: Lane, id: string) => (l.a === id ? l.b : l.a);
