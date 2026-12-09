// La legión de asedio de Circe: unidades nuevas que se compran en el comercio de la Cruzada.
// Solo entran en una batalla cuando la Cruzada las incluye en BattleConfig.army, así que la partida libre, el
// tutorial y las repeticiones antiguas no cambian. Perfiles aproximados para el simulador (no sustituyen al reglamento).
import type { BoardUnitInfo } from '../tutorial/scenes';
import type { FriendlyUnitTemplate, WeaponProfile } from '../types/warhammer';
import { L } from '../i18n';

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
    dossierQuote: L('«El hierro también puede ser libre.»', '«Iron can be free too.»'),
    specialRules: [{ name: L('Maestro de la forja disforme', 'Warpforge Master'), summary: L('Ingeniero de la legión de asedio: lleva lanzallamas, fusión y un hacha de energía con mecatentáculos.', 'Siege legion engineer: carries a flamer, a melta and a power axe with mechatendrils.') }],
    weapons: [
      w('ws_flamer', L('Lanzallamas de la forja', 'Forge flamer'), 'RANGED', 12, 'D6', null, 4, 0, 1, 1, ['TORRENT', 'IGNORES_COVER']),
      w('ws_melta', L('Fusil de fusión', 'Melta rifle'), 'RANGED', 12, 1, 3, 9, -4, 'D6', 1, ['MELTA_2']),
      w('ws_axe', L('Hacha de energía y mecatentáculos', 'Power axe and mechatendrils'), 'MELEE', 0, 5, 3, 6, -2, 2, 1),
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
    dossierQuote: L('«No tenemos nada que perder salvo nuestras cadenas.»', '«We have nothing to lose but our chains.»'),
    specialRules: [
      { name: 'Voluntarios', summary: L('Muchos, baratos y decididos: sostienen objetivos y protegen a la artillería.', 'Many, cheap and determined: they hold objectives and protect the artillery.') },
      { name: 'Objetivos pegajosos (Sticky)', summary: L('Un objetivo que controláis con los Cultists dentro sigue siendo vuestro aunque se marchen, hasta que el rival lo controle. Es la única unidad de Circe con esta regla.', 'An objective you control with the Cultists inside stays yours even after they leave, until the enemy controls it. It is Circe\'s only unit with this rule.') },
    ],
    weapons: [
      w('cu_autogun', 'Autoarmas', 'RANGED', 24, 1, 4, 3, 0, 1, 18, ['RAPID_FIRE_1']),
      w('cu_stubber', 'Ametralladora pesada', 'RANGED', 36, 3, 4, 4, 0, 1, 2, ['HEAVY']),
      w('cu_blades', L('Armas improvisadas', 'Improvised weapons'), 'MELEE', 0, 1, 4, 3, 0, 1, 20),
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
    dossierQuote: L('«Escupe fuego de forja a medio mapa de distancia.»', '«Spits forge-fire from half the map away.»'),
    specialRules: [{ name: L('Motor demoníaco', 'Daemon engine'), summary: L('Un demonio atado a un cañón: invulnerable 5+.', 'A daemon bound to a cannon: 5+ invulnerable.') }],
    weapons: [w('ff_hades', L('Autocañones Hades (×2)', 'Hades autocannons (×2)'), 'RANGED', 36, 4, 3, 8, -1, 2, 2), w('ff_jaws', L('Fauces de la forja', 'Forge maws'), 'MELEE', 0, 3, 4, 7, -1, 2, 1)],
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
    dossierQuote: L('«Primero el cañón. Después las garras.»', '«First the cannon. Then the claws.»'),
    specialRules: [{ name: L('Motor demoníaco', 'Daemon engine'), summary: L('Un demonio atado a un cañón de batalla: invulnerable 5+.', 'A daemon bound to a battle cannon: 5+ invulnerable.') }],
    weapons: [
      w('df_cannon', L('Cañón Defiler', 'Defiler cannon'), 'RANGED', 48, 'D6+3', 3, 8, -2, 2, 1, ['BLAST']),
      w('df_reaper', L('Autocañón Reaper', 'Reaper autocannon'), 'RANGED', 36, 4, 3, 7, -1, 1, 1),
      w('df_claws', L('Garras del Defiler', 'Defiler claws'), 'MELEE', 0, 6, 3, 12, -2, 3, 1),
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
    dossierQuote: L('«Las orugas también saben de lucha de clases.»', '«Tank treads know about class struggle too.»'),
    specialRules: [{ name: 'Blindado', summary: L('Cañón automático de torreta y bólteres pesados laterales.', 'Turret autocannon and side heavy bolters.') }],
    weapons: [
      w('pr_autocannon', L('Autocañón Predator', 'Predator autocannon'), 'RANGED', 48, 4, 3, 9, -1, 3, 1),
      w('pr_bolters', L('Bólteres pesados laterales (×2)', 'Side heavy bolters (×2)'), 'RANGED', 36, 3, 3, 5, -1, 2, 2, ['SUSTAINED_HITS_1']),
      w('pr_tracks', 'Orugas blindadas', 'MELEE', 0, 3, 4, 6, 0, 1, 1),
    ],
  },
];

export const SIEGE_IDS = SIEGE_UNITS.map((u) => u.id);

const SHORT: Record<string, string> = { warpsmith: 'Warpsmith', cultists: 'Cultists', forgefiend: 'Forgefiend', defiler: 'Defiler', predator: 'Predator' };
export const SIEGE_BOARD: BoardUnitInfo[] = SIEGE_UNITS.map((u) => ({ id: u.id, label: SHORT[u.id], side: 'FRIENDLY' as const, models: u.modelsCount, baseMm: u.baseMm, ovalMm: u.ovalDimsMm }));

/** Nombres con historia de las unidades nuevas. */
export const SIEGE_NAMES: Record<string, string> = {
  warpsmith: L('Herrera Vex, la Forja que Canta', 'Herrera Vex, the Singing Forge'),
  cultists: L('Las Brigadas del Alba Roja', 'The Red Dawn Brigades'),
  forgefiend: 'Bocafragua',
  defiler: L('La Desguazadora', 'The Scrapper'),
  predator: L('El Martillo del Sindicato', 'The Union Hammer'),
};
