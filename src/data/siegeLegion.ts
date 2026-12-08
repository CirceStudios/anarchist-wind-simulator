// La legión de asedio de Circe: unidades nuevas que se compran en el comercio de la Cruzada.
// Solo entran en una batalla cuando la Cruzada las incluye en BattleConfig.army, así que la partida libre, el
// tutorial y las repeticiones antiguas no cambian. Perfiles aproximados para el simulador (no sustituyen al reglamento).
import type { BoardUnitInfo } from '../tutorial/scenes';
import type { FriendlyUnitTemplate, WeaponProfile } from '../types/warhammer';

const w = (
  id: string,
  name: string,
  type: 'RANGED' | 'MELEE',
  range: number,
  attacks: WeaponProfile['attacks'],
  skill: number | null,
  strength: number,
  ap: number,
  damage: WeaponProfile['damage'],
  count: number,
  abilities: WeaponProfile['abilities'] = [],
): WeaponProfile => ({ id, name, type, rangeInches: range, attacks, skill, strength, ap, damage, countInUnit: count, abilities });

const base = { pdfPage: 0, movementNotes: [], tacticalCombos: [], idealStratagems: [] };

export const SIEGE_UNITS: FriendlyUnitTemplate[] = [
  {
    ...base,
    id: 'warpsmith',
    name: 'Warpsmith',
    points: 70,
    modelsCount: 1,
    baseMm: 40,
    stats: { movement: 6, toughness: 4, save: 2, invuln: 5, woundsPerModel: 4, leadership: 6, oc: 1 },
    keywords: ['HERETIC_ASTARTES', 'INFANTRY', 'CHARACTER'],
    role: 'Señor de la guerra de Circe: ingeniero hereje',
    dossierQuote: '«El hierro también puede ser libre.»',
    specialRules: [{ name: 'Maestro de la forja disforme', summary: 'Ingeniero de la legión de asedio: lleva lanzallamas, fusión y un hacha de energía con mecatentáculos.' }],
    weapons: [
      w('ws_flamer', 'Lanzallamas de la forja', 'RANGED', 12, 'D6', null, 4, 0, 1, 1, ['TORRENT', 'IGNORES_COVER']),
      w('ws_melta', 'Fusil de fusión', 'RANGED', 12, 1, 3, 9, -4, 'D6', 1, ['MELTA_2']),
      w('ws_axe', 'Hacha de energía y mecatentáculos', 'MELEE', 0, 5, 3, 6, -2, 2, 1),
    ],
  },
  {
    ...base,
    id: 'cultists',
    name: 'Chaos Cultists (×20)',
    points: 100,
    modelsCount: 20,
    baseMm: 25,
    stats: { movement: 6, toughness: 3, save: 6, woundsPerModel: 1, leadership: 7, oc: 1 },
    keywords: ['INFANTRY'],
    role: 'El pueblo armado: pantalla y control de objetivos',
    dossierQuote: '«No tenemos nada que perder salvo nuestras cadenas.»',
    specialRules: [
      { name: 'Voluntarios', summary: 'Muchos, baratos y decididos: sostienen objetivos y protegen a la artillería.' },
      { name: 'Objetivos pegajosos (Sticky)', summary: 'Un objetivo que controláis con los Cultists dentro sigue siendo vuestro aunque se marchen, hasta que el rival lo controle. Es la única unidad de Circe con esta regla.' },
    ],
    weapons: [
      w('cu_autogun', 'Autoarmas', 'RANGED', 24, 1, 4, 3, 0, 1, 18, ['RAPID_FIRE_1']),
      w('cu_stubber', 'Ametralladora pesada', 'RANGED', 36, 3, 4, 4, 0, 1, 2, ['HEAVY']),
      w('cu_blades', 'Armas improvisadas', 'MELEE', 0, 1, 4, 3, 0, 1, 20),
    ],
  },
  {
    ...base,
    id: 'forgefiend',
    name: 'Forgefiend',
    points: 140,
    modelsCount: 1,
    baseMm: 100,
    ovalDimsMm: [105, 70],
    stats: { movement: 8, toughness: 10, save: 3, invuln: 5, woundsPerModel: 12, leadership: 6, oc: 3 },
    keywords: ['VEHICLE'],
    role: 'Artillería demoníaca de largo alcance',
    dossierQuote: '«Escupe fuego de forja a medio mapa de distancia.»',
    specialRules: [{ name: 'Motor demoníaco', summary: 'Un demonio atado a un cañón: invulnerable 5+.' }],
    weapons: [w('ff_hades', 'Autocañones Hades (×2)', 'RANGED', 36, 4, 3, 8, -1, 2, 2), w('ff_jaws', 'Fauces de la forja', 'MELEE', 0, 3, 4, 7, -1, 2, 1)],
  },
  {
    ...base,
    id: 'defiler',
    name: 'Defiler',
    points: 190,
    modelsCount: 1,
    baseMm: 120,
    ovalDimsMm: [120, 92],
    stats: { movement: 8, toughness: 10, save: 3, invuln: 5, woundsPerModel: 14, leadership: 6, oc: 4 },
    keywords: ['VEHICLE'],
    role: 'Motor de asedio: bombardea y aplasta',
    dossierQuote: '«Primero el cañón. Después las garras.»',
    specialRules: [{ name: 'Motor demoníaco', summary: 'Un demonio atado a un cañón de batalla: invulnerable 5+.' }],
    weapons: [
      w('df_cannon', 'Cañón Defiler', 'RANGED', 48, 'D6+3', 3, 8, -2, 2, 1, ['BLAST']),
      w('df_reaper', 'Autocañón Reaper', 'RANGED', 36, 4, 3, 7, -1, 1, 1),
      w('df_claws', 'Garras del Defiler', 'MELEE', 0, 6, 3, 12, -2, 3, 1),
    ],
  },
  {
    ...base,
    id: 'predator',
    name: 'Chaos Predator',
    points: 130,
    modelsCount: 1,
    baseMm: 130,
    ovalDimsMm: [130, 90],
    stats: { movement: 10, toughness: 10, save: 3, woundsPerModel: 11, leadership: 6, oc: 3 },
    keywords: ['VEHICLE'],
    role: 'Blindado de apoyo y cazacarros',
    dossierQuote: '«Las orugas también saben de lucha de clases.»',
    specialRules: [{ name: 'Blindado', summary: 'Cañón automático de torreta y bólteres pesados laterales.' }],
    weapons: [
      w('pr_autocannon', 'Autocañón Predator', 'RANGED', 48, 4, 3, 9, -1, 3, 1),
      w('pr_bolters', 'Bólteres pesados laterales (×2)', 'RANGED', 36, 3, 3, 5, -1, 2, 2, ['SUSTAINED_HITS_1']),
      w('pr_tracks', 'Orugas blindadas', 'MELEE', 0, 3, 4, 6, 0, 1, 1),
    ],
  },
];

export const SIEGE_IDS = SIEGE_UNITS.map((u) => u.id);

const SHORT: Record<string, string> = { warpsmith: 'Warpsmith', cultists: 'Cultists', forgefiend: 'Forgefiend', defiler: 'Defiler', predator: 'Predator' };
export const SIEGE_BOARD: BoardUnitInfo[] = SIEGE_UNITS.map((u) => ({ id: u.id, label: SHORT[u.id], side: 'FRIENDLY' as const, models: u.modelsCount, baseMm: u.baseMm, ovalMm: u.ovalDimsMm }));

/** Nombres con historia de las unidades nuevas. */
export const SIEGE_NAMES: Record<string, string> = {
  warpsmith: 'Herrera Vex, la Forja que Canta',
  cultists: 'Las Brigadas del Alba Roja',
  forgefiend: 'Bocafragua',
  defiler: 'La Desguazadora',
  predator: 'El Martillo del Sindicato',
};
