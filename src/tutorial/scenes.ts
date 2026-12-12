// Guion del tutorial: cada escena es un paso que el Cogitador explica sobre el tablero.
import { ANARCHIST_WIND_UNITS } from '../data/anarchistWindArmy';
import { TRAINING_SCENARIOS } from '../data/scenarios';
import { getLang, L } from '../i18n';
import { WeaponProfile } from '../types/warhammer';
import { RollResult, RollSpec, TargetProfile } from './dice';

export interface Pos {
  x: number;
  y: number;
}

export interface Placement {
  x: number;
  y: number;
  hidden?: boolean;
  reserve?: boolean;
}

export type Mood = 'feliz' | 'emocionado' | 'pensando' | 'preocupado' | 'malvado';

export interface Ring {
  at: string | Pos;
  r: number;
  color: 'red' | 'blue' | 'gold' | 'purple' | 'green';
  label?: string;
  dashed?: boolean;
}

export interface Arrow {
  from: string | Pos;
  to: string | Pos;
  kind: 'move' | 'shoot' | 'charge' | 'deep';
}

export type Card =
  | { kind: 'unit'; id: string }
  | { kind: 'strat'; id: string }
  | { kind: 'rule'; title: string; lines: string[]; tone?: 'red' | 'purple' | 'gold' | 'green' }
  | { kind: 'stratList' }
  | { kind: 'cheatsheet' };

export interface SceneRoll {
  spec: RollSpec;
  targetId?: string; // unidad que recibe el daño (para contar bajas)
  enemyRoll?: boolean; // la tira el rival (colores invertidos)
}

export interface Scene {
  chapter: number;
  phase?: string;
  title: string;
  say: string;
  after?: (r: RollResult) => string;
  mood?: Mood;
  afterMood?: (r: RollResult) => Mood;
  place?: Record<string, Partial<Placement>>;
  focus?: string[];
  rings?: Ring[];
  arrows?: Arrow[];
  card?: Card;
  cp?: number;
  roll?: SceneRoll;
  guide?: string | Pos;
  highlight?: 'zones' | 'objectives' | 'reserve';
}

const getChapters = () => [
  L('Bienvenida', 'Welcome'),
  L('Tu ejército', 'Your Army'),
  L('Sinergias', 'Synergies'),
  L('Estratagemas', 'Stratagems'),
  L('Partida en vivo', 'Live Match'),
  L('Chuleta', 'Cheat Sheet'),
];

export const CHAPTERS: string[] = new Proxy([] as string[], {
  get(_t, prop) {
    const arr = getChapters();
    const v = Reflect.get(arr, prop, arr);
    return typeof v === 'function' ? v.bind(arr) : v;
  },
  ownKeys() {
    return Reflect.ownKeys(getChapters());
  },
  getOwnPropertyDescriptor(_t, prop) {
    return Reflect.getOwnPropertyDescriptor(getChapters(), prop);
  },
});

const SCENARIO = TRAINING_SCENARIOS[0];
export const TUTORIAL_TERRAIN = SCENARIO.terrain;
export const TUTORIAL_OBJECTIVES = SCENARIO.objectives;

export interface BoardUnitInfo {
  id: string;
  label: string;
  side: 'FRIENDLY' | 'ENEMY';
  models: number;
  baseMm: number;
  ovalMm?: [number, number];
  leader?: boolean; // dibuja la última miniatura como líder
  attachedTo?: string; // personaje unido a otra unidad (comparten etiqueta)
}

const ATTACHED: Record<string, string> = {
  master_of_executions: 'legionaries',
  master_of_possession: 'possessed',
};

const SHORT: Record<string, string> = {
  lord_discordant: 'Lord Discordant',
  possessed: 'Possessed',
  master_of_possession: 'M. Possession',
  legionaries: 'Legionaries',
  master_of_executions: 'M. Executions',
  havocs: 'Havocs',
  chaos_terminators: 'Terminators',
  obliterators: 'Obliterators',
  get en_sm_intercessors() {
    return L('Intercessors + Capitán', 'Intercessors + Captain');
  },
  en_sm_terminators: 'Terminators UM',
  en_sm_eradicators: 'Eradicators',
  en_sm_vanguard: 'Vanguard',
  en_sm_lancer: 'Gladiator Lancer',
};

export const BOARD_UNITS: BoardUnitInfo[] = [
  ...ANARCHIST_WIND_UNITS.map((u) => ({
    id: u.id,
    get label() {
      return SHORT[u.id] ?? u.name;
    },
    side: 'FRIENDLY' as const,
    models: u.modelsCount,
    baseMm: u.baseMm,
    ovalMm: u.ovalDimsMm,
    attachedTo: ATTACHED[u.id],
  })),
  ...SCENARIO.enemies.map((e) => ({
    id: e.id,
    get label() {
      return SHORT[e.id] ?? e.name;
    },
    side: 'ENEMY' as const,
    models: e.modelsCount + (e.leaderProfile ? 1 : 0),
    baseMm: e.baseMm,
    ovalMm: e.ovalDimsMm,
    leader: !!e.leaderProfile,
  })),
];

const FRIENDLY_IDS = ANARCHIST_WIND_UNITS.map((u) => u.id);
const ENEMY_IDS = SCENARIO.enemies.map((e) => e.id);

function weapons(unitId: string, ids: string[]): WeaponProfile[] {
  const u = ANARCHIST_WIND_UNITS.find((x) => x.id === unitId)!;
  return ids.map((id) => u.weapons.find((w) => w.id === id)!);
}

function enemyTarget(id: string): TargetProfile {
  const e = SCENARIO.enemies.find((x) => x.id === id)!;
  return {
    toughness: e.stats.toughness,
    save: e.stats.save,
    invuln: e.stats.invuln,
    woundsPerModel: e.stats.woundsPerModel,
    models: e.modelsCount,
    isVehicle: e.keywords.includes('VEHICLE'),
    isInfantry: e.keywords.includes('INFANTRY'),
  };
}

function friendlyTarget(id: string): TargetProfile {
  const u = ANARCHIST_WIND_UNITS.find((x) => x.id === id)!;
  return {
    toughness: u.stats.toughness,
    save: u.stats.save,
    invuln: u.stats.invuln,
    woundsPerModel: u.stats.woundsPerModel,
    models: u.modelsCount,
    isInfantry: u.keywords.includes('INFANTRY'),
  };
}

const BOLT_RIFLES: WeaponProfile = {
  id: 'en_bolt_rifle',
  name: 'Bolt rifle (×10)',
  type: 'RANGED',
  rangeInches: 24,
  attacks: 2,
  skill: 3,
  strength: 4,
  ap: -1,
  damage: 1,
  countInUnit: 10,
  abilities: [],
};

// Posiciones iniciales sobre el mapa oficial Hammer and Anvil (sin pisar muros ni barricadas).
const ENEMY_START: Record<string, { x: number; y: number }> = {
  en_sm_intercessors: { x: 47.5, y: 19 },
  en_sm_terminators: { x: 52.5, y: 27 },
  en_sm_eradicators: { x: 46.5, y: 39.5 },
  en_sm_vanguard: { x: 46, y: 3 },
  en_sm_lancer: { x: 46, y: 11 },
};

const INITIAL: Record<string, Placement> = {
  lord_discordant: { x: 7.5, y: 22, hidden: true },
  possessed: { x: 13.5, y: 34, hidden: true },
  master_of_possession: { x: 9.8, y: 34, hidden: true },
  legionaries: { x: 15, y: 3.5, hidden: true },
  master_of_executions: { x: 11.4, y: 3.5, hidden: true },
  havocs: { x: 6, y: 14.5, hidden: true },
  chaos_terminators: { x: 0, y: 0, hidden: true, reserve: true },
  obliterators: { x: 0, y: 0, hidden: true, reserve: true },
  ...Object.fromEntries(
    SCENARIO.enemies.map((e) => [e.id, { ...(ENEMY_START[e.id] ?? e.position), hidden: true }])
  ),
};

export function initialPlacements(): Record<string, Placement> {
  return JSON.parse(JSON.stringify(INITIAL));
}

const show = (id: string) => ({ [id]: { hidden: false } });

function buildScenes(): Scene[] {
  return [
  // ───────────── 0 · BIENVENIDA ─────────────
  {
    chapter: 0,
    title: L('¡Saludos, mortal!', 'Greetings, mortal!'),
    mood: 'feliz',
    guide: { x: 30, y: 22 },
    say: L(
      'Soy el COGITADOR: una máquina de cálculo... ligeramente poseída. Voy a enseñarte a usar THE ANARCHIST WIND, tu ejército de Renegade Raiders de 1000 puntos. Paso a paso y sin prisas.',
      'I am the COGITATOR: a calculating engine... slightly possessed. I will teach you how to command THE ANARCHIST WIND, your 1000-point Renegade Raiders army. Step by step, no rush.',
    ),
  },
  {
    chapter: 0,
    title: L('El campo de batalla', 'The Battlefield'),
    mood: 'pensando',
    highlight: 'zones',
    guide: { x: 9, y: 38 },
    say: L(
      'Esto es la mesa: 60 × 44 pulgadas. Tu zona de despliegue es la franja ROJA de la izquierda. La del enemigo, la AZUL de la derecha. Es el mapa oficial Hammer and Anvil: los bloques grises son ruinas (tapan la visión), las tiras doradas son barricadas (solo dan cobertura) y los cilindros verdes, contenedores.',
      'This is the tabletop: 60 × 44 inches. Your deployment zone is the RED strip on the left; the enemy’s is BLUE on the right. It is the official Hammer and Anvil layout: hatched gray blocks are ruins (blocking line of sight), amber bars are barricades (cover only), and ovals are containers.',
    ),
  },
  {
    chapter: 0,
    title: L('Los objetivos', 'The Objectives'),
    mood: 'emocionado',
    highlight: 'objectives',
    guide: 'obj_center',
    say: L(
      'Esos 5 círculos dorados son los OBJETIVOS. Se gana puntuando con tropas encima de ellos. Y apúntate esto: tu ejército pega MÁS FUERTE a los enemigos que pisan un objetivo. Luego te cuento por qué.',
      'Those 5 gold circles are OBJECTIVES. You win by scoring with troops standing on them. And remember this: your army hits HARDER against enemies standing on an objective. I will explain why in a moment.',
    ),
  },
  {
    chapter: 0,
    title: L('Cómo seguir el tutorial', 'How to Follow the Tutorial'),
    mood: 'feliz',
    guide: { x: 30, y: 36 },
    say: L(
      'Pulsa SIGUIENTE (o la barra espaciadora) para avanzar y ATRÁS para repasar. Si prefieres verlo como una película, dale a AUTO. Arriba puedes saltar a cualquier capítulo.',
      'Press NEXT (or Spacebar) to advance and BACK to review. If you prefer to watch it like a movie, hit AUTO. You can jump to any chapter at the top.',
    ),
  },

  // ───────────── 1 · TU EJÉRCITO ─────────────
  {
    chapter: 1,
    title: 'Lord Discordant on Helstalker',
    mood: 'emocionado',
    place: show('lord_discordant'),
    focus: ['lord_discordant'],
    card: { kind: 'unit', id: 'lord_discordant' },
    guide: 'lord_discordant',
    say: L(
      'Tu pieza más rápida (mueve 14") y la más dura (Resistencia 9, salvación 2+ e invulnerable 4+). Su trabajo: correr hacia los VEHÍCULOS enemigos, freírlos con sus poderes y rematarlos cuerpo a cuerpo.',
      'Your fastest piece (Move 14") and toughest (Toughness 9, 2+ save, 4+ invuln). Its job: sprint toward enemy VEHICLES, fry them with its abilities, and finish them in melee.',
    ),
  },
  {
    chapter: 1,
    title: 'Possessed',
    mood: 'malvado',
    place: show('possessed'),
    focus: ['possessed'],
    card: { kind: 'unit', id: 'possessed' },
    guide: 'possessed',
    say: L(
      'Cinco demonios con patas. Mueven 9", aguantan muchísimo (R6 e invulnerable 5+) y en combate sueltan 20 ataques. Son tu MARTILLO de asalto: llegan pronto y rompen lo que tocan.',
      'Five legged daemons. Move 9", remarkably tough (T6, 5+ invuln), and unleash 20 melee attacks. They are your assault HAMMER: arrive fast and smash whatever they touch.',
    ),
  },
  {
    chapter: 1,
    title: 'Master of Possession',
    mood: 'pensando',
    place: show('master_of_possession'),
    focus: ['master_of_possession', 'possessed'],
    card: { kind: 'unit', id: 'master_of_possession' },
    guide: 'master_of_possession',
    say: L(
      'Solo no impresiona... pero metido DENTRO de los Possessed les da +1 al avanzar y +1 a cargar. Eso es una sinergia: dos unidades que juntas valen más. Ya verás.',
      'Alone he looks modest... but attached INSIDE the Possessed he gives them +1 to Advance and +1 to Charge. That is synergy: two units worth far more together.',
    ),
  },
  {
    chapter: 1,
    title: 'Legionaries',
    mood: 'feliz',
    place: show('legionaries'),
    focus: ['legionaries'],
    card: { kind: 'unit', id: 'legionaries' },
    guide: 'legionaries',
    say: L(
      'Tu tropa básica. Cada uno cuenta 2 para controlar objetivos, así que son los que se SIENTAN encima de los marcadores. Además llevan granadas.',
      'Your core Battleline infantry. Each model has OC 2 for holding objectives, so they are the ones who SIT on markers. They also carry Grenades.',
    ),
  },
  {
    chapter: 1,
    title: 'Master of Executions',
    mood: 'malvado',
    place: show('master_of_executions'),
    focus: ['master_of_executions', 'legionaries'],
    card: { kind: 'unit', id: 'master_of_executions' },
    guide: 'master_of_executions',
    say: L(
      'Un verdugo con un hacha enorme. El hacha tiene PRECISION: puede elegir matar al PERSONAJE enemigo aunque esté escondido entre sus escoltas. Va pegado a los Legionaries.',
      'An executioner with a massive axe. His axe has PRECISION: he can pick out and kill an enemy CHARACTER even when hidden inside bodyguards. Attached to Legionaries.',
    ),
  },
  {
    chapter: 1,
    title: 'Havocs',
    mood: 'feliz',
    place: show('havocs'),
    focus: ['havocs'],
    card: { kind: 'unit', id: 'havocs' },
    guide: 'havocs',
    say: L(
      'Tu artillería: 2 lascannons y 2 autocannons a 48". Se quedan atrás disparando a tanques y élite. Su truco: ignoran el -1 al impactar que da la cobertura.',
      'Your heavy artillery: 2 lascannons and 2 autocannons at 48". They hang back blasting tanks and elites. Their trick: ignoring hit penalties.',
    ),
  },
  {
    chapter: 1,
    title: 'Chaos Terminators',
    mood: 'emocionado',
    place: show('chaos_terminators'),
    focus: ['chaos_terminators'],
    card: { kind: 'unit', id: 'chaos_terminators' },
    highlight: 'reserve',
    guide: { x: 5, y: 4 },
    say: L(
      'Tu élite blindada (2+ y 4++). No empiezan en la mesa: esperan en la RESERVA (arriba a la izquierda) y caen del cielo con DEEP STRIKE a partir del turno 2.',
      'Your armored elites (2+ save, 4++ invuln). They do not start on the board: they wait in RESERVES (top left) and drop via DEEP STRIKE starting turn 2.',
    ),
  },
  {
    chapter: 1,
    title: 'Obliterators',
    mood: 'pensando',
    place: show('obliterators'),
    focus: ['obliterators'],
    card: { kind: 'unit', id: 'obliterators' },
    highlight: 'reserve',
    guide: { x: 5, y: 4 },
    say: L(
      'Mutantes fundidos con sus armas. También van en Reserva. Cada vez que disparan eligen el perfil: antitanque, contra élite o contra infantería escondida.',
      'Mutants fused with living weapons. Also in Reserves. Every time they shoot they pick their profile: anti-tank, elite-killer, or blast vs horde infantry.',
    ),
  },
  {
    chapter: 1,
    title: L('Tu ejército completo', 'Your Complete Army'),
    mood: 'feliz',
    focus: FRIENDLY_IDS,
    guide: { x: 20, y: 22 },
    say: L(
      'Ahí lo tienes: 8 unidades, 1000 puntos. Ahora viene lo importante de verdad: cómo se AYUDAN entre ellas.',
      'There you have it: 8 units, 1000 points. Now comes the real heart of the game: how they HELP each other.',
    ),
  },

  // ───────────── 2 · SINERGIAS ─────────────
  {
    chapter: 2,
    title: L('Pareja 1 · El verdugo y su escolta', 'Pair 1 · Executioner & Escort'),
    mood: 'malvado',
    focus: ['master_of_executions', 'legionaries'],
    guide: 'legionaries',
    card: {
      kind: 'rule',
      tone: 'red',
      title: 'Master of Executions + Legionaries',
      lines: [
        L('El Master se UNE a los Legionaries: se mueven y luchan como una sola unidad.', 'The Master ATTACHES to Legionaries: they move and fight as one unit.'),
        L('En combate repiten los 1 al herir... y TODAS las heridas si el enemigo pisa un objetivo.', 'In melee they re-roll Wound rolls of 1... and ALL Wounds if the target is on an objective.'),
        L('El hacha (Precision) busca al líder enemigo.', 'The axe (Precision) snipes the enemy Leader.'),
        L('Si mata un personaje: +1 Punto de Mando (Trophy Taker).', 'If he slays a Character: +1 Command Point (Trophy Taker).'),
      ],
    },
    say: L(
      'Primera pareja. Los Legionaries protegen al verdugo y el verdugo caza al jefe enemigo. Juntos son perfectos para pelear SOBRE un objetivo.',
      'First pairing. Legionaries shield the executioner while he hunts the enemy leader. Together they excel at brawling ON an objective.',
    ),
  },
  {
    chapter: 2,
    title: L('Pareja 2 · El brujo y sus demonios', 'Pair 2 · Sorcerer & Daemons'),
    mood: 'emocionado',
    focus: ['master_of_possession', 'possessed'],
    guide: 'possessed',
    card: {
      kind: 'rule',
      tone: 'purple',
      title: 'Master of Possession + Possessed',
      lines: [
        L('+1 a la tirada de Avance y +1 a la de Carga (Daemonkin).', '+1 to Advance rolls and +1 to Charge rolls (Daemonkin).'),
        L('Resultado: los Possessed llegan al cuerpo a cuerpo en el turno 1 o 2.', 'Result: Possessed crash into melee on Turn 1 or 2.'),
        L("Con Reavers' Haste pueden cargar incluso después de avanzar.", "With Reavers' Haste they can even charge after Advancing."),
      ],
    },
    say: L(
      'Segunda pareja. El brujo hace que los Possessed corran más y carguen más lejos. Es tu combo de velocidad.',
      'Second pairing. The sorcerer makes Possessed run faster and charge farther. This is your speed combo.',
    ),
  },
  {
    chapter: 2,
    title: L('Regla del ejército 1 · Total Mobility', 'Army Rule 1 · Total Mobility'),
    mood: 'pensando',
    focus: FRIENDLY_IDS,
    guide: 'havocs',
    card: {
      kind: 'rule',
      tone: 'gold',
      title: 'Total Mobility',
      lines: [
        L('TODAS tus armas de disparo tienen [ASSAULT].', 'ALL your ranged weapons gain [ASSAULT].'),
        L('Traducción: puedes AVANZAR (mover más) y aun así disparar ese turno.', 'Translation: you can ADVANCE (move extra) and still shoot that turn.'),
        L('Nunca tienes que elegir entre moverte y disparar.', 'You never have to choose between repositioning and firing.'),
      ],
    },
    say: L(
      'Tu destacamento, Renegade Raiders, tiene dos reglas que afectan a TODO el ejército. La primera: avanzar no te quita el disparo.',
      'Your detachment, Renegade Raiders, gives TWO rules to your whole army. First: Advancing never stops you from shooting.',
    ),
  },
  {
    chapter: 2,
    title: L('Regla del ejército 2 · Asalto a Objetivos', 'Army Rule 2 · Raiders / Objective Assault'),
    mood: 'malvado',
    highlight: 'objectives',
    guide: 'obj_center',
    card: {
      kind: 'rule',
      tone: 'gold',
      title: L('Asalto a Objetivos', 'Objective Assault (+1 AP)'),
      lines: [
        L('Cualquier ataque contra un enemigo que esté SOBRE un objetivo mejora su FP en 1.', 'Any attack targeting an enemy ON an objective improves its AP by 1.'),
        L('Ejemplo: FP -1 pasa a ser FP -2. Al rival le cuesta más salvar.', 'Example: AP -1 becomes AP -2. Enemy armor saves fail far more often.'),
        L('Plan general: atacar al enemigo cuando pisa un objetivo.', 'Game plan: punish enemies whenever they step onto an objective.'),
      ],
    },
    say: L(
      'La segunda regla es la que te dije antes. El FP (Factor de Penetración) es lo que empeora la armadura del rival. Sobre los objetivos, tus armas perforan más.',
      'The second rule is the one I teased earlier. AP (Armor Penetration) worsens enemy armor saves. Against foes on objectives, every weapon pierces deeper.',
    ),
  },
  {
    chapter: 2,
    title: L('Combo · La batería móvil', 'Combo · The Mobile Gunline'),
    mood: 'feliz',
    focus: ['havocs'],
    guide: 'havocs',
    card: {
      kind: 'rule',
      tone: 'green',
      title: 'Havocs: Talons + Total Mobility',
      lines: [
        L('Stabilisation Talons: ignoran el -1 al impactar por cobertura.', 'Stabilisation Talons: ignore hit-roll modifiers.'),
        L('Total Mobility: pueden avanzar para encontrar línea de visión y disparar igual.', 'Total Mobility: can Advance to find sightlines and still fire.'),
        L('Siempre impactan a 3+. Úsalos contra tanques y élite.', 'Always hitting on 3+. Aim them at tanks and elites.'),
      ],
    },
    say: L(
      'Los Havocs combinan su regla propia con la del ejército: se recolocan, disparan, y la cobertura del rival no les afecta.',
      'Havocs stack their datasheet ability with the army rule: reposition fast, fire everything, and ignore hit penalties.',
    ),
  },
  {
    chapter: 2,
    title: L('Combo · El cazatanques', 'Combo · The Tank Hunter'),
    mood: 'emocionado',
    focus: ['lord_discordant'],
    guide: 'lord_discordant',
    card: {
      kind: 'rule',
      tone: 'red',
      title: L('Lord Discordant contra vehículos', 'Lord Discordant vs Vehicles'),
      lines: [
        L('1. A 12" de un vehículo: Corrupt Machine Spirits, heridas mortales gratis.', '1. Within 12" of a vehicle: Corrupt Machine Spirits deals free mortal wounds.'),
        L('2. Spirit Thief: marca el vehículo y TODO tu ejército repite los 1 al herirlo.', '2. Spirit Thief: marks the vehicle so your WHOLE army re-rolls Wound 1s against it.'),
        L('3. Carga: su inyector hiere a los vehículos con 2+ (Anti-Vehicle 2+).', '3. Charge: its injector wounds vehicles on 2+ (Anti-Vehicle 2+).'),
      ],
    },
    say: L(
      'El Lord Discordant es una secuencia de tres pasos contra cualquier tanque. Lo verás en acción dentro de un momento.',
      'The Lord Discordant runs a three-step execution sequence against any tank. You will see it in action shortly.',
    ),
  },
  {
    chapter: 2,
    title: L('Combo · La pinza', 'Combo · The Pincer'),
    mood: 'malvado',
    focus: ['chaos_terminators', 'obliterators'],
    highlight: 'reserve',
    guide: { x: 5, y: 4 },
    card: {
      kind: 'rule',
      tone: 'purple',
      title: 'Deep Strike',
      lines: [
        L('Terminators y Obliterators empiezan en Reserva.', 'Terminators and Obliterators begin in Reserves.'),
        L('Desde el turno 2 aparecen en cualquier punto a MÁS de 9" de todo enemigo.', 'From turn 2 onward they drop anywhere MORE than 9" from all enemies.'),
        L('Mientras tu núcleo empuja por el centro, ellos atacan por un flanco.', 'While your core pushes the center, they strike from an unguarded flank.'),
      ],
    },
    say: L(
      'La última sinergia es de posición: tu núcleo atrae al rival por el centro y la élite cae por donde no lo espera.',
      'The final synergy is positional: your core draws the enemy mid-board while your elites drop where they least expect it.',
    ),
  },

  // ───────────── 3 · ESTRATAGEMAS ─────────────
  {
    chapter: 3,
    title: L('¿Qué es una estratagema?', 'What Is a Stratagem?'),
    mood: 'pensando',
    guide: { x: 30, y: 22 },
    card: {
      kind: 'rule',
      tone: 'gold',
      title: L('Puntos de Mando (PM)', 'Command Points (CP)'),
      lines: [
        L('Las estratagemas son trucos que se pagan con Puntos de Mando.', 'Stratagems are tactical tricks paid for with Command Points.'),
        L('Ganas 1 PM al inicio de CADA Fase de Mando: la tuya y la del rival.', 'You gain 1 CP at the start of EVERY Command phase: yours and your opponent’s.'),
        L('Casi todas cuestan 1 PM. Counter-Offensive cuesta 2.', 'Most cost 1 CP. Counter-Offensive costs 2.'),
      ],
    },
    say: L(
      'Las estratagemas son cartas que juegas en momentos concretos de la partida. Tu contador de PM está arriba a la derecha.',
      'Stratagems are tactical cards you play at key moments. Your CP counter sits at the top right.',
    ),
  },
  {
    chapter: 3,
    title: L('Las reglas de oro', 'The Golden Rules'),
    mood: 'preocupado',
    guide: { x: 30, y: 22 },
    card: {
      kind: 'rule',
      tone: 'red',
      title: L('Límites', 'Limits'),
      lines: [
        L('Cada estratagema solo se puede usar UNA vez por fase.', 'Each stratagem can only be used ONCE per phase.'),
        L('Cada unidad solo puede recibir UNA estratagema por fase.', 'Each unit can only be targeted by ONE stratagem per phase.'),
        L('Lee bien el CUÁNDO de cada una: fuera de su momento no vale.', 'Always check WHEN a stratagem triggers before spending CP.'),
      ],
    },
    say: L(
      'Dos límites que todo el mundo olvida. Si los respetas desde el principio, nunca te harás trampas sin querer.',
      'Two limits everyone forgets. Respect them from game one and you will never misplay by accident.',
    ),
  },
  {
    chapter: 3,
    title: L('Tus 11 estratagemas', 'Your 11 Stratagems'),
    mood: 'feliz',
    guide: { x: 30, y: 22 },
    card: { kind: 'stratList' },
    say: L(
      'Aquí las tienes ordenadas por fase. No hace falta memorizarlas ahora: en la partida te enseño cuándo usar cada una.',
      'Here they are sorted by phase. No need to memorize them now: during the match I will show you when each one shines.',
    ),
  },
  {
    chapter: 3,
    title: L('Regalo del Cogitador', "Cogitator's Gift"),
    mood: 'emocionado',
    cp: 5,
    guide: { x: 30, y: 22 },
    say: L(
      'Truco de tutorial: te regalo 5 PM para que puedas ver todas las estratagemas en acción. En una partida de verdad tendrás muchos menos y te tocará elegir.',
      'Tutorial bonus: I am granting you 5 CP so you can see every stratagem in action. In a real match CP is tighter and you will have to choose wisely.',
    ),
  },

  // ───────────── 4 · PARTIDA EN VIVO ─────────────
  // Mapa oficial Hammer and Anvil. Posiciones comprobadas: ningún disparo cruza una
  // ruina que tape la visión, el Deep Strike cae a más de 9" y las cargas cuadran.
  {
    chapter: 4,
    phase: L('Despliegue', 'Deployment'),
    title: L('¡Llegan los Ultramarines!', 'The Ultramarines Arrive!'),
    mood: 'malvado',
    place: Object.fromEntries(ENEMY_IDS.map((id) => [id, { hidden: false }])),
    focus: ENEMY_IDS,
    guide: { x: 40, y: 22 },
    say: L(
      'Enfrente: Intercessors con su Capitán (en la ruina de su base, sobre el objetivo), Terminators, Eradicators, Vanguard con retrorreactores y un tanque Gladiator Lancer. A partir de aquí los dados son REALES: cada tirada es distinta.',
      'Across from you: Intercessors with their Captain (in their home ruin on the objective), Terminators, Eradicators, Jump Pack Vanguard, and a Gladiator Lancer tank. From here on the dice are LIVE: every roll is real.',
    ),
  },
  {
    chapter: 4,
    phase: L('Despliegue', 'Deployment'),
    title: L('La Reserva', 'Reserves'),
    mood: 'pensando',
    highlight: 'reserve',
    focus: ['chaos_terminators', 'obliterators'],
    guide: { x: 5, y: 4 },
    say: L(
      'Tus Terminators y Obliterators se quedan en Reserva. Como máximo puedes guardar la mitad de tus puntos ahí. El resto ya está desplegado en tu franja roja.',
      'Your Terminators and Obliterators stay in Reserves. You may hold up to half your points off-board. Everyone else deploys inside your red zone.',
    ),
  },
  {
    chapter: 4,
    phase: L('Ronda 1 · Mando', 'Round 1 · Command'),
    title: L('Fase de Mando', 'Command Phase'),
    mood: 'feliz',
    cp: 1,
    guide: { x: 12, y: 22 },
    say: L(
      'Empieza la Ronda 1. Cada turno tiene 5 fases: Mando, Movimiento, Disparo, Carga y Combate. En la de Mando ganas 1 PM. ¡Al lío!',
      'Round 1 begins. Every turn has 5 phases: Command, Movement, Shooting, Charge, and Fight. In Command you gain 1 CP. Let’s go!',
    ),
  },
  {
    chapter: 4,
    phase: L('Ronda 1 · Movimiento', 'Round 1 · Movement'),
    title: 'Warpcharged Engines',
    mood: 'emocionado',
    cp: -1,
    card: { kind: 'strat', id: 'warpcharged_engines' },
    place: { lord_discordant: { x: 25.5, y: 14 } },
    rings: [{ at: { x: 7.5, y: 22 }, r: 20, color: 'purple', label: '20"', dashed: true }],
    arrows: [{ from: { x: 7.5, y: 22 }, to: 'lord_discordant', kind: 'move' }],
    focus: ['lord_discordant'],
    guide: 'lord_discordant',
    say: L(
      'El Lord Discordant mueve 14". Si avanza, normalmente tira un dado... pero con WARPCHARGED ENGINES (1 PM) suma 6" fijos: ¡20" garantizados! Se planta en el pasillo norte, entre dos ruinas.',
      'The Lord Discordant moves 14". Normally Advancing rolls D6... but WARPCHARGED ENGINES (1 CP) adds a flat 6": guaranteed 20"! It rockets into the north lane between two ruins.',
    ),
  },
  {
    chapter: 4,
    phase: L('Ronda 1 · Movimiento', 'Round 1 · Movement'),
    title: L('Los Possessed avanzan', 'Possessed Advance'),
    mood: 'emocionado',
    place: { possessed: { x: 23.5, y: 30.5 }, master_of_possession: { x: 19.9, y: 29.3 } },
    arrows: [{ from: { x: 13.5, y: 34 }, to: 'possessed', kind: 'move' }],
    focus: ['possessed', 'master_of_possession'],
    guide: 'possessed',
    roll: { spec: { kind: 'advance', baseMove: 9, bonus: 1 } },
    say: L(
      'Los Possessed AVANZAN: 9" + 1 dado + 1 extra gracias al Master of Possession. Tiramos...',
      'Possessed ADVANCE: 9" + D6 + 1 extra from the Master of Possession. Rolling...',
    ),
    after: (r) =>
      L(
        `¡Hasta ${r.total}" de movimiento! Con 11" nos basta para colocarnos detrás de la ruina central, donde el enemigo no nos ve. Ojo: quien avanza no puede cargar ese turno... salvo con Reavers' Haste.`,
        `Up to ${r.total}" of movement! 11" easily tucks them behind the central ruin out of enemy line of sight. Note: units that Advance cannot charge... unless you use Reavers' Haste.`,
      ),
  },
  {
    chapter: 4,
    phase: L('Ronda 1 · Movimiento', 'Round 1 · Movement'),
    title: L('A por el objetivo norte', 'Claim the North Objective'),
    mood: 'feliz',
    place: { legionaries: { x: 20.5, y: 4 }, master_of_executions: { x: 17, y: 4.8 } },
    arrows: [{ from: { x: 15, y: 3.5 }, to: 'legionaries', kind: 'move' }],
    focus: ['legionaries', 'master_of_executions'],
    highlight: 'objectives',
    guide: 'legionaries',
    say: L(
      'Los Legionaries y su verdugo caminan 6" y se SIENTAN en el objetivo norte, dentro de la ruina. Cada uno cuenta 2 para controlarlo: es justo el trabajo para el que existen.',
      'Legionaries and their Executioner walk 6" and SIT on the north objective inside the ruin. Each model counts as OC 2 to hold it—this is exactly what they were born for.',
    ),
  },
  {
    chapter: 4,
    phase: L('Ronda 1 · Disparo', 'Round 1 · Shooting'),
    title: L('Los Havocs abren fuego', 'Havocs Open Fire'),
    mood: 'pensando',
    focus: ['havocs', 'en_sm_lancer'],
    arrows: [{ from: 'havocs', to: 'en_sm_lancer', kind: 'shoot' }],
    guide: 'havocs',
    roll: {
      spec: {
        kind: 'attack',
        weapons: weapons('havocs', ['havoc_lascannon', 'havoc_autocannon']),
        target: enemyTarget('en_sm_lancer'),
      },
      targetId: 'en_sm_lancer',
    },
    say: L(
      'Fase de Disparo. Los Havocs tienen el tanque a la vista por el pasillo norte. Ojo: en 11ª una ruina o una barricada de por medio SÍ corta la línea de visión, así que buscar pasillos despejados es media batalla. Cada disparo pasa por 3 tiradas: IMPACTAR, HERIR y la SALVACIÓN del rival. Mira los dados.',
      'Shooting Phase. Havocs have the tank in sight down the north lane. Careful: in 11th a ruin or a barricade in between DOES block line of sight, so finding clear lanes is half the battle. Every shot goes through 3 rolls: HIT, WOUND, and the enemy SAVE. Watch the dice.',
    ),
    after: (r) =>
      r.damage > 0
        ? L(
            `¡${r.damage} de daño al Gladiator Lancer! Tiene 12 heridas, así que lo dejamos tocado para el Lord Discordant.`,
            `${r.damage} damage to the Gladiator Lancer! It has 12 Wounds, softened up nicely for the Lord Discordant.`,
          )
        : L(
            'Nada esta vez... así son los dados. Por eso nunca confíes en una sola unidad para matar algo importante.',
            'Whiffed this time... such are the dice. Never rely on a single unit to drop a priority target.',
          ),
    afterMood: (r) => (r.damage > 0 ? 'emocionado' : 'preocupado'),
  },
  {
    chapter: 4,
    phase: L('Ronda 1 · Turno rival', 'Round 1 · Enemy Turn'),
    title: L('Mueve el enemigo', 'Enemy Movement'),
    mood: 'preocupado',
    cp: 1,
    place: { en_sm_vanguard: { x: 33, y: 2.2 }, en_sm_eradicators: { x: 41.5, y: 38.5 } },
    arrows: [
      { from: { x: 46, y: 3 }, to: 'en_sm_vanguard', kind: 'move' },
      { from: { x: 46.5, y: 39.5 }, to: 'en_sm_eradicators', kind: 'move' },
    ],
    focus: ['en_sm_vanguard', 'en_sm_eradicators'],
    guide: 'en_sm_vanguard',
    say: L(
      'Turno del rival. En SU Fase de Mando tú también ganas 1 PM. Los Vanguard saltan con sus retrorreactores y amenazan a tus Legionaries. Al sur, los Eradicators se plantan sobre el otro objetivo.',
      'Enemy turn. At the start of THEIR Command phase you also gain 1 CP. Jump Pack Vanguard leap forward threatening your Legionaries. South, Eradicators step onto the far objective.',
    ),
  },
  {
    chapter: 4,
    phase: L('Ronda 1 · Turno rival', 'Round 1 · Enemy Turn'),
    title: L('¡Nos disparan! Unfailingly Obdurate', 'Incoming Fire! Unfailingly Obdurate'),
    mood: 'preocupado',
    cp: -1,
    card: { kind: 'strat', id: 'unfailingly_obdurate' },
    focus: ['en_sm_intercessors', 'lord_discordant'],
    arrows: [{ from: 'en_sm_intercessors', to: 'lord_discordant', kind: 'shoot' }],
    guide: 'lord_discordant',
    roll: {
      spec: {
        kind: 'attack',
        weapons: [BOLT_RIFLES],
        target: friendlyTarget('lord_discordant'),
        mods: { apPenalty: 1 },
      },
      targetId: 'lord_discordant',
      enemyRoll: true,
    },
    say: L(
      'Los Intercessors ven al Lord Discordant por el pasillo y le disparan. ¡Reacciona! UNFAILINGLY OBDURATE (1 PM) empeora su FP en 1: su -1 pasa a 0 y el Lord salva a 2+ en vez de a 3+. (Los Possessed, escondidos tras la ruina, ni se pueden elegir como objetivo.)',
      'Intercessors spot the Lord Discordant down the lane and fire. React! UNFAILINGLY OBDURATE (1 CP) worsens their AP by 1: AP -1 drops to 0, keeping your 2+ save intact. (Meanwhile, Possessed hidden behind the central ruin cannot even be targeted.)',
    ),
    after: (r) =>
      L(
        `${r.damage} de daño. Con Resistencia 9 los bólters solo le hieren con 6, y con salvación 2+ casi todo rebota. ¡Ni se inmuta!`,
        `${r.damage} damage. Against Toughness 9, bolters wound only on 6s, and a 2+ save shrugs almost everything off!`,
      ),
    afterMood: () => 'emocionado',
  },
  {
    chapter: 4,
    phase: L('Ronda 2 · Mando', 'Round 2 · Command'),
    title: L('Ronda 2', 'Round 2'),
    mood: 'feliz',
    cp: 1,
    guide: { x: 25, y: 22 },
    say: L(
      'Ronda 2, tu Fase de Mando: +1 PM. Ahora toca lo bueno: al final del Movimiento la Reserva ya puede entrar.',
      'Round 2, your Command Phase: +1 CP. Now the fun begins: at the end of Movement your Reserves can arrive.',
    ),
  },
  {
    chapter: 4,
    phase: L('Ronda 2 · Movimiento', 'Round 2 · Movement'),
    title: L('Todos adelante', 'Full Push Forward'),
    mood: 'emocionado',
    place: {
      lord_discordant: { x: 38.3, y: 14.6 },
      legionaries: { x: 25, y: 4.5 },
      master_of_executions: { x: 21.6, y: 5.5 },
    },
    arrows: [
      { from: { x: 25.5, y: 14 }, to: 'lord_discordant', kind: 'move' },
      { from: { x: 20.5, y: 4 }, to: 'legionaries', kind: 'move' },
    ],
    focus: ['lord_discordant', 'legionaries', 'master_of_executions'],
    guide: 'lord_discordant',
    say: L(
      'El Lord Discordant avanza por el pasillo hasta quedarse a 4" del tanque (sin entrar a 2" de nadie: eso solo se hace cargando). Los Legionaries se acercan a los Vanguard sin salir del objetivo.',
      'The Lord Discordant strides up the lane to 4" from the tank (never moving within 1"/Engagement Range outside a charge). Legionaries edge toward Vanguard without leaving the objective.',
    ),
  },
  {
    chapter: 4,
    phase: L('Ronda 2 · Movimiento', 'Round 2 · Movement'),
    title: L('Los Possessed corren otra vez', 'Possessed Surge Again'),
    mood: 'emocionado',
    place: { possessed: { x: 33, y: 32.5 }, master_of_possession: { x: 29.4, y: 31.2 } },
    arrows: [{ from: { x: 23.5, y: 30.5 }, to: 'possessed', kind: 'move' }],
    focus: ['possessed', 'master_of_possession', 'en_sm_eradicators'],
    guide: 'possessed',
    roll: { spec: { kind: 'advance', baseMove: 9, bonus: 1 } },
    say: L(
      'Los Possessed vuelven a avanzar, ahora hacia los Eradicators del objetivo sur. ¿Pero no podían cargar si avanzaban? Espera a la Fase de Carga...',
      'Possessed Advance again toward Eradicators on the south objective. Wait—can you charge after Advancing? Hold tight until the Charge Phase...',
    ),
    after: (r) =>
      L(
        `${r.total}" esta vez; con 10" ya estamos a tiro de carga de los Eradicators.`,
        `${r.total}" this time; 10" puts them comfortably inside charge range of the Eradicators.`,
      ),
  },
  {
    chapter: 4,
    phase: L('Ronda 2 · Movimiento', 'Round 2 · Movement'),
    title: L('Deep Strike de los Terminators', 'Terminator Deep Strike'),
    mood: 'malvado',
    place: { chaos_terminators: { reserve: false, x: 28.5, y: 14.6 } },
    rings: ENEMY_IDS.map((id) => ({ at: id, r: 9, color: 'red' as const, dashed: true })),
    arrows: [{ from: { x: 28.5, y: 6 }, to: 'chaos_terminators', kind: 'deep' }],
    focus: ['chaos_terminators'],
    guide: 'chaos_terminators',
    say: L(
      'Al FINAL del Movimiento llegan los refuerzos. Los Terminators caen del cielo a MÁS de 9" de cualquier enemigo (los círculos rojos son zona prohibida) y con visión a los Intercessors. Truco: con RAPID INGRESS (1 PM) podrías bajarlos al final del turno rival y moverte ya en el tuyo.',
      'At the END of Movement, reinforcements drop! Terminators arrive MORE than 9" from every enemy (red rings show the exclusion zone) with clear sight onto Intercessors. Pro tip: RAPID INGRESS (1 CP) lets you drop at the end of your opponent’s Movement instead.',
    ),
  },
  {
    chapter: 4,
    phase: L('Ronda 2 · Disparo', 'Round 2 · Shooting'),
    title: 'Corrupt Machine Spirits',
    mood: 'malvado',
    focus: ['lord_discordant', 'en_sm_lancer'],
    rings: [{ at: 'lord_discordant', r: 12, color: 'purple', label: '12"', dashed: true }],
    guide: 'lord_discordant',
    roll: { spec: { kind: 'machineSpirits', target: enemyTarget('en_sm_lancer') }, targetId: 'en_sm_lancer' },
    say: L(
      'Al empezar el Disparo, con un VEHÍCULO a 12" o menos, el Lord Discordant le corrompe los espíritus máquina: 1 dado y heridas mortales según la tabla. Las mortales no permiten salvación.',
      'Start of Shooting: with a VEHICLE within 12", the Lord Discordant corrupts its machine spirit—roll 1D6 for direct mortal wounds with no saves allowed.',
    ),
    after: (r) =>
      L(
        `${r.headline}. Además usa SPIRIT THIEF y marca el tanque: todo tu ejército repite los 1 al herirlo. Paso 1 y 2 del combo, hechos.`,
        `${r.headline}. He also triggers SPIRIT THIEF to mark the tank so your entire army re-rolls Wound 1s against it. Steps 1 and 2 of the combo complete.`,
      ),
  },
  {
    chapter: 4,
    phase: L('Ronda 2 · Disparo', 'Round 2 · Shooting'),
    title: L('Terminators contra el objetivo', 'Terminators vs the Objective'),
    mood: 'emocionado',
    focus: ['chaos_terminators', 'en_sm_intercessors'],
    arrows: [{ from: 'chaos_terminators', to: 'en_sm_intercessors', kind: 'shoot' }],
    highlight: 'objectives',
    guide: 'chaos_terminators',
    roll: {
      spec: {
        kind: 'attack',
        weapons: weapons('chaos_terminators', ['term_combi', 'term_reaper']),
        target: enemyTarget('en_sm_intercessors'),
        mods: { apBonus: 1 },
      },
      targetId: 'en_sm_intercessors',
    },
    say: L(
      'Los Intercessors están SOBRE un objetivo: Asalto a Objetivos les da +1 de FP a todos nuestros disparos. Y los combi-weapons son Anti-Infantry 4+: un 4+ al herir es crítico... y con Devastating Wounds eso es herida mortal.',
      'Intercessors are standing ON an objective, triggering +1 AP across all our shots! And combi-weapons have Anti-Infantry 4+ paired with Devastating Wounds: every 4+ to wound becomes mortal damage.',
    ),
    after: (r) =>
      L(
        `${r.headline}. ¿Ves los dados marcados como "mortal"? Esos se saltan la armadura.`,
        `${r.headline}. See those dice tagged "mortal wound"? They bypass armor saves completely.`,
      ),
  },
  {
    chapter: 4,
    phase: L('Ronda 2 · Disparo', 'Round 2 · Shooting'),
    title: L('¡Granadas!', 'Grenades!'),
    mood: 'malvado',
    cp: -1,
    card: { kind: 'strat', id: 'grenades' },
    focus: ['legionaries', 'en_sm_vanguard'],
    arrows: [{ from: 'legionaries', to: 'en_sm_vanguard', kind: 'shoot' }],
    rings: [{ at: 'legionaries', r: 8, color: 'gold', label: '8"', dashed: true }],
    guide: 'legionaries',
    roll: { spec: { kind: 'grenades', target: enemyTarget('en_sm_vanguard') }, targetId: 'en_sm_vanguard' },
    say: L(
      'Los Legionaries tienen GRENADES y los Vanguard están a menos de 8". Estratagema GRANADAS (1 PM): 6 dados, cada 4+ es una herida mortal.',
      'Legionaries have GRENADES and Vanguard are within 8". GRENADES stratagem (1 CP): roll 6D6, each 4+ inflicts 1 mortal wound.',
    ),
    after: (r) =>
      r.modelsKilled > 0
        ? L(
            `¡${r.damage} mortales y ${r.modelsKilled} Vanguard menos! Ideal para ablandar antes de cargar.`,
            `${r.damage} mortals and ${r.modelsKilled} Vanguard down! Perfect softening before the charge.`,
          )
        : L(
            `${r.damage} mortales. Algo es algo: ahora a rematar cuerpo a cuerpo.`,
            `${r.damage} mortals. Every wound helps—now finish them in melee.`,
          ),
  },
  {
    chapter: 4,
    phase: L('Ronda 2 · Carga', 'Round 2 · Charge'),
    title: "Reavers' Haste",
    mood: 'emocionado',
    cp: -1,
    card: { kind: 'strat', id: 'reavers_haste' },
    focus: ['possessed', 'en_sm_eradicators'],
    arrows: [{ from: 'possessed', to: 'en_sm_eradicators', kind: 'charge' }],
    guide: 'possessed',
    roll: { spec: { kind: 'charge', bonus: 2, needed: 7 } },
    say: L(
      "Aquí está la respuesta: REAVERS' HASTE (1 PM) permite cargar después de avanzar. Y como los Eradicators pisan un marcador, +1 a la carga. Con el +1 del Master of Possession: 2D6 + 2. Necesitamos 7\".",
      "Here is the payoff: REAVERS' HASTE (1 CP) lets you charge after Advancing. With Eradicators on an objective (+1 charge) plus the Master of Possession (+1), that is 2D6 + 2. Need 7\".",
    ),
    after: (r) =>
      r.success
        ? L(
            `¡${r.total}"! Los Possessed se estampan contra los Eradicators.${r.rerolledByCommand ? ' (La primera tirada falló y gastamos COMMAND RE-ROLL, 1 PM, para repetirla.)' : ''}`,
            `${r.total}"! Possessed slam into the Eradicators.${r.rerolledByCommand ? ' (First roll failed so we spent COMMAND RE-ROLL, 1 CP, to re-roll it.)' : ''}`,
          )
        : L(
            'Ni repitiendo con COMMAND RE-ROLL (1 PM)... En el tutorial seguimos como si hubiesen llegado, pero en una partida real se quedarían a medio camino.',
            'Failed even after COMMAND RE-ROLL (1 CP)... In the tutorial we continue as if they made it, though in a real game they would stop short.',
          ),
  },
  {
    chapter: 4,
    phase: L('Ronda 2 · Carga', 'Round 2 · Charge'),
    title: L('El Lord Discordant carga al tanque', 'Lord Discordant Charges the Tank'),
    mood: 'malvado',
    focus: ['lord_discordant', 'en_sm_lancer'],
    arrows: [{ from: 'lord_discordant', to: 'en_sm_lancer', kind: 'charge' }],
    guide: 'lord_discordant',
    roll: { spec: { kind: 'charge', bonus: 0, needed: 4 } },
    say: L(
      'El Lord Discordant no avanzó, así que puede cargar sin estratagema. 2D6, necesitamos 4".',
      'The Lord Discordant did not Advance, so he charges without needing a stratagem. 2D6, need 4".',
    ),
    after: (r) =>
      r.success
        ? L(
            `${r.total}". ¡Contacto con el tanque!${r.rerolledByCommand ? ' (Con Command Re-roll, 1 PM.)' : ''}`,
            `${r.total}". Contact with the tank!${r.rerolledByCommand ? ' (Via Command Re-roll, 1 CP.)' : ''}`,
          )
        : L('Falla incluso repitiendo. Seguimos el tutorial como si hubiera llegado.', 'Failed even on re-roll. Continuing the tutorial as if he connected.'),
  },
  {
    chapter: 4,
    phase: L('Ronda 2 · Carga', 'Round 2 · Charge'),
    title: L('Los Legionaries cargan', 'Legionaries Charge'),
    mood: 'feliz',
    focus: ['legionaries', 'master_of_executions', 'en_sm_vanguard'],
    arrows: [{ from: 'legionaries', to: 'en_sm_vanguard', kind: 'charge' }],
    guide: 'legionaries',
    roll: { spec: { kind: 'charge', bonus: 0, needed: 4 } },
    say: L(
      'Y los Legionaries con su verdugo cargan a los Vanguard. Solo 4". Fácil... ¿no?',
      'And Legionaries plus their Executioner charge the Vanguard. Only 4". Easy... right?',
    ),
    after: (r) =>
      r.success
        ? L(
            `${r.total}". Todos trabados en combate, y aún con un pie en el objetivo.${r.rerolledByCommand ? ' (Con Command Re-roll, 1 PM.)' : ''}`,
            `${r.total}". Locked in melee while still keeping a boot on the objective.${r.rerolledByCommand ? ' (Via Command Re-roll, 1 CP.)' : ''}`,
          )
        : L('Mala suerte incluso repitiendo. Seguimos como si hubiesen llegado.', 'Rough luck even on re-roll. Continuing as if they reached melee.'),
  },
  {
    chapter: 4,
    phase: L('Ronda 2 · Combate', 'Round 2 · Fight'),
    title: L('Pacto Oscuro', 'Dark Pact'),
    mood: 'malvado',
    place: { possessed: { x: 37, y: 35.8 }, master_of_possession: { x: 33.4, y: 35.5 } },
    focus: ['possessed', 'en_sm_eradicators'],
    guide: 'possessed',
    roll: { spec: { kind: 'pact', needed: 6, rerollWithIcon: true } },
    card: {
      kind: 'rule',
      tone: 'purple',
      title: L('Pactos Oscuros', 'Dark Pacts'),
      lines: [
        L('Al atacar, una unidad del Caos puede hacer un Pacto: elige Lethal Hits o Sustained Hits.', 'When attacking, a Chaos unit can make a Pact: pick Lethal Hits or Sustained Hits.'),
        L('Luego tira 2D6: con 6+ todo bien. Si falla, sufre D3 mortales, pero el bonus se mantiene.', 'Then roll 2D6: 6+ passes cleanly. If failed, suffer D3 mortals, yet keep the bonus.'),
        L('Possessed: Unholy Bloodshed (1/batalla) añade Devastating Wounds al pactar.', 'Possessed: Unholy Bloodshed (1/game) adds Devastating Wounds when pacting.'),
        L('El Chaos Icon permite repetir esa tirada.', 'Chaos Icon lets you re-roll failed Leadership tests.'),
      ],
    },
    say: L(
      'Fase de Combate. Antes de pegar, los Possessed hacen un PACTO OSCURO. Elegimos Sustained Hits (cada 6 al impactar da un impacto extra) y activamos UNHOLY BLOODSHED.',
      'Fight Phase. Before swinging, Possessed make a DARK PACT. Pick Sustained Hits (6s to hit score an extra hit) and trigger UNHOLY BLOODSHED.',
    ),
  },
  {
    chapter: 4,
    phase: L('Ronda 2 · Combate', 'Round 2 · Fight'),
    title: L('¡Los Possessed atacan!', 'Possessed Strike!'),
    mood: 'malvado',
    focus: ['possessed', 'en_sm_eradicators'],
    arrows: [{ from: 'possessed', to: 'en_sm_eradicators', kind: 'charge' }],
    guide: 'possessed',
    roll: {
      spec: {
        kind: 'attack',
        weapons: weapons('possessed', ['possessed_mutations']),
        target: enemyTarget('en_sm_eradicators'),
        mods: { apBonus: 1, sustained: true, devastating: true },
      },
      targetId: 'en_sm_eradicators',
    },
    say: L(
      '20 ataques. Con el objetivo bajo los pies del rival, su FP -1 pasa a -2. Los 6 al impactar suman impactos y los 6 al herir son heridas mortales. Es el momento estrella de tu ejército.',
      '20 attacks. Because the enemy stands on an objective, AP -1 becomes -2. Hit 6s generate extra hits and Wound 6s deal mortal damage. This is your army’s signature spike.',
    ),
    after: (r) =>
      L(
        `${r.headline}. ¡ESTO es lo que hacen los Possessed bien apoyados!`,
        `${r.headline}. THIS is what properly buffed Possessed do!`,
      ),
    afterMood: () => 'emocionado',
  },
  {
    chapter: 4,
    phase: L('Ronda 2 · Combate', 'Round 2 · Fight'),
    title: L('El Lord Discordant destroza el tanque', 'Lord Discordant Wrecks the Tank'),
    mood: 'emocionado',
    place: { lord_discordant: { x: 40.6, y: 14.95 } },
    focus: ['lord_discordant', 'en_sm_lancer'],
    guide: 'lord_discordant',
    roll: {
      spec: {
        kind: 'attack',
        weapons: weapons('lord_discordant', ['ld_chainglaive', 'ld_bladed_limbs', 'ld_injector']),
        target: enemyTarget('en_sm_lancer'),
        mods: { rerollWoundOnes: true },
      },
      targetId: 'en_sm_lancer',
    },
    say: L(
      'Paso 3 del combo: la guja (Lance: +1 al herir porque ha cargado), las patas y el inyector Anti-Vehicle 2+. Y gracias a Spirit Thief repetimos los 1 al herir.',
      'Combo Step 3: chainglaive (Lance: +1 to wound on charge), bladed limbs, and Anti-Vehicle 2+ injector—with Wound 1s re-rolled via Spirit Thief.',
    ),
    after: (r) =>
      L(
        `${r.headline}. Así se caza un tanque con el Lord Discordant.`,
        `${r.headline}. That is how a Lord Discordant hunts armor.`,
      ),
  },
  {
    chapter: 4,
    phase: L('Ronda 2 · Combate', 'Round 2 · Fight'),
    title: L('Legionaries contra Vanguard', 'Legionaries vs Vanguard'),
    mood: 'pensando',
    place: { legionaries: { x: 27.3, y: 3.8 }, master_of_executions: { x: 24.2, y: 4.6 } },
    focus: ['legionaries', 'master_of_executions', 'en_sm_vanguard'],
    guide: 'legionaries',
    roll: {
      spec: {
        kind: 'attack',
        weapons: [
          ...weapons('master_of_executions', ['moe_axe']),
          ...weapons('legionaries', ['leg_heavy_melee', 'leg_chainsword']),
        ],
        target: enemyTarget('en_sm_vanguard'),
        mods: { rerollWoundOnes: true },
      },
      targetId: 'en_sm_vanguard',
    },
    say: L(
      'Trampa clásica: el objetivo lo pisan TUS Legionaries, no los Vanguard. El +1 FP y la repetición de TODAS las heridas miran dónde está el ENEMIGO, así que aquí solo repetimos los 1. ¿Y Scour and Seize? Tampoco: sirve para cazar personajes y no hay ninguno. Saber cuándo NO gastar PM también es estrategia.',
      'Classic rules trap: YOUR Legionaries are on the objective, not the Vanguard. Both +1 AP and full Wound re-rolls check whether the ENEMY is on an objective, so here you only re-roll 1s. And Scour and Seize? Skip it—there is no enemy Character here. Knowing when NOT to spend CP is real strategy.',
    ),
    after: (r) =>
      L(
        `${r.headline}. Si hubieran tenido un Capitán, el hacha del verdugo lo habría buscado directamente.`,
        `${r.headline}. Had a Captain led them, the Executioner’s Precision axe would have picked him right out.`,
      ),
  },
  {
    chapter: 4,
    phase: L('Ronda 2 · Combate', 'Round 2 · Fight'),
    title: 'Opportunistic Raiders',
    mood: 'feliz',
    cp: -1,
    card: { kind: 'strat', id: 'opportunistic_raiders' },
    place: { lord_discordant: { x: 34.5, y: 13.3 } },
    arrows: [{ from: { x: 40.6, y: 14.95 }, to: 'lord_discordant', kind: 'move' }],
    focus: ['lord_discordant'],
    guide: 'lord_discordant',
    say: L(
      'Al terminar el combate, OPPORTUNISTIC RAIDERS (1 PM): el Lord Discordant se retira hasta 12" (es MOUNTED) y vuelve junto a tus Terminators. Pega y desaparece: así no se queda trabado frente a los Intercessors.',
      'At the end of fighting, OPPORTUNISTIC RAIDERS (1 CP): the Lord Discordant falls back up to 12" (since he is MOUNTED) beside your Terminators. Hit and fade so he does not stay exposed.',
    ),
  },
  {
    chapter: 4,
    phase: L('Fin de la Ronda 2', 'End of Round 2'),
    title: L('Lo que acabas de hacer', 'What You Just Pulled Off'),
    mood: 'emocionado',
    focus: FRIENDLY_IDS,
    highlight: 'objectives',
    guide: { x: 30, y: 22 },
    say: L(
      'En dos rondas has usado las dos parejas de líderes, las dos reglas del ejército, el combo cazatanques, el Deep Strike y 6 estratagemas. Y tus Legionaries siguen sentados en el objetivo norte. Las estratagemas que faltan (Rapid Ingress, Epic Challenge, Counter-Offensive y Ruinous Raid) te las resumo en la chuleta.',
      'In just two rounds you used both leader pairings, both detachment rules, the tank-hunter combo, Deep Strike, and 6 stratagems—while Legionaries still hold the north objective. The remaining stratagems (Rapid Ingress, Epic Challenge, Counter-Offensive, Ruinous Raid) are summarized on the cheat sheet.',
    ),
  },

  // ───────────── 5 · CHULETA ─────────────
  {
    chapter: 5,
    title: L('Tu chuleta de batalla', 'Your Battle Cheat Sheet'),
    mood: 'feliz',
    guide: { x: 30, y: 22 },
    card: { kind: 'cheatsheet' },
    say: L(
      'Guárdate esto. Qué hacer en cada fase y qué estratagema tener a mano. Cuando quieras, repite el tutorial (los dados saldrán distintos) o prueba el modo avanzado para jugar tú mismo.',
      'Keep this handy: what to prioritize every phase and which stratagems to watch for. Replay the tutorial anytime (dice roll fresh each run) or jump into live play yourself.',
    ),
  },
];
}

let cachedLang = '';
let cachedScenes: Scene[] = [];
function getScenes(): Scene[] {
  const l = getLang();
  if (l !== cachedLang) {
    cachedLang = l;
    cachedScenes = buildScenes();
  }
  return cachedScenes;
}

export const SCENES: Scene[] = new Proxy([] as Scene[], {
  get(_t, prop) {
    const arr = getScenes();
    const v = Reflect.get(arr, prop, arr);
    return typeof v === 'function' ? v.bind(arr) : v;
  },
  ownKeys() {
    return Reflect.ownKeys(getScenes());
  },
  getOwnPropertyDescriptor(_t, prop) {
    return Reflect.getOwnPropertyDescriptor(getScenes(), prop);
  },
});
