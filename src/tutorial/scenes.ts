// Guion del tutorial: cada escena es un paso que el Cogitador explica sobre el tablero.
import { ANARCHIST_WIND_UNITS } from '../data/anarchistWindArmy';
import { TRAINING_SCENARIOS } from '../data/scenarios';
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

export const CHAPTERS = ['Bienvenida', 'Tu ejército', 'Sinergias', 'Estratagemas', 'Partida en vivo', 'Chuleta'];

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
  en_sm_intercessors: 'Intercessors + Capitán',
  en_sm_terminators: 'Terminators UM',
  en_sm_eradicators: 'Eradicators',
  en_sm_vanguard: 'Vanguard',
  en_sm_lancer: 'Gladiator Lancer',
};

export const BOARD_UNITS: BoardUnitInfo[] = [
  ...ANARCHIST_WIND_UNITS.map((u) => ({
    id: u.id,
    label: SHORT[u.id] ?? u.name,
    side: 'FRIENDLY' as const,
    models: u.modelsCount,
    baseMm: u.baseMm,
    ovalMm: u.ovalDimsMm,
    attachedTo: ATTACHED[u.id],
  })),
  ...SCENARIO.enemies.map((e) => ({
    id: e.id,
    label: SHORT[e.id] ?? e.name,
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

export const SCENES: Scene[] = [
  // ───────────── 0 · BIENVENIDA ─────────────
  {
    chapter: 0,
    title: '¡Saludos, mortal!',
    mood: 'feliz',
    guide: { x: 30, y: 22 },
    say: 'Soy el COGITADOR: una máquina de cálculo... ligeramente poseída. Voy a enseñarte a usar THE ANARCHIST WIND, tu ejército de Renegade Raiders de 1000 puntos. Paso a paso y sin prisas.',
  },
  {
    chapter: 0,
    title: 'El campo de batalla',
    mood: 'pensando',
    highlight: 'zones',
    guide: { x: 9, y: 38 },
    say: 'Esto es la mesa: 60 × 44 pulgadas. Tu zona de despliegue es la franja ROJA de la izquierda. La del enemigo, la AZUL de la derecha. Es el mapa oficial Hammer and Anvil: los bloques grises son ruinas (tapan la visión), las tiras doradas son barricadas (solo dan cobertura) y los cilindros verdes, contenedores.',
  },
  {
    chapter: 0,
    title: 'Los objetivos',
    mood: 'emocionado',
    highlight: 'objectives',
    guide: 'obj_center',
    say: 'Esos 5 círculos dorados son los OBJETIVOS. Se gana puntuando con tropas encima de ellos. Y apúntate esto: tu ejército pega MÁS FUERTE a los enemigos que pisan un objetivo. Luego te cuento por qué.',
  },
  {
    chapter: 0,
    title: 'Cómo seguir el tutorial',
    mood: 'feliz',
    guide: { x: 30, y: 36 },
    say: 'Pulsa SIGUIENTE (o la barra espaciadora) para avanzar y ATRÁS para repasar. Si prefieres verlo como una película, dale a AUTO. Arriba puedes saltar a cualquier capítulo.',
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
    say: 'Tu pieza más rápida (mueve 14") y la más dura (Resistencia 9, salvación 2+ e invulnerable 4+). Su trabajo: correr hacia los VEHÍCULOS enemigos, freírlos con sus poderes y rematarlos cuerpo a cuerpo.',
  },
  {
    chapter: 1,
    title: 'Possessed',
    mood: 'malvado',
    place: show('possessed'),
    focus: ['possessed'],
    card: { kind: 'unit', id: 'possessed' },
    guide: 'possessed',
    say: 'Cinco demonios con patas. Mueven 9", aguantan muchísimo (R6 e invulnerable 5+) y en combate sueltan 20 ataques. Son tu MARTILLO de asalto: llegan pronto y rompen lo que tocan.',
  },
  {
    chapter: 1,
    title: 'Master of Possession',
    mood: 'pensando',
    place: show('master_of_possession'),
    focus: ['master_of_possession', 'possessed'],
    card: { kind: 'unit', id: 'master_of_possession' },
    guide: 'master_of_possession',
    say: 'Solo no impresiona... pero metido DENTRO de los Possessed les da +1 al avanzar y +1 a cargar. Eso es una sinergia: dos unidades que juntas valen más. Ya verás.',
  },
  {
    chapter: 1,
    title: 'Legionaries',
    mood: 'feliz',
    place: show('legionaries'),
    focus: ['legionaries'],
    card: { kind: 'unit', id: 'legionaries' },
    guide: 'legionaries',
    say: 'Tu tropa básica. Cada uno cuenta 2 para controlar objetivos, así que son los que se SIENTAN encima de los marcadores. Además llevan granadas.',
  },
  {
    chapter: 1,
    title: 'Master of Executions',
    mood: 'malvado',
    place: show('master_of_executions'),
    focus: ['master_of_executions', 'legionaries'],
    card: { kind: 'unit', id: 'master_of_executions' },
    guide: 'master_of_executions',
    say: 'Un verdugo con un hacha enorme. El hacha tiene PRECISION: puede elegir matar al PERSONAJE enemigo aunque esté escondido entre sus escoltas. Va pegado a los Legionaries.',
  },
  {
    chapter: 1,
    title: 'Havocs',
    mood: 'feliz',
    place: show('havocs'),
    focus: ['havocs'],
    card: { kind: 'unit', id: 'havocs' },
    guide: 'havocs',
    say: 'Tu artillería: 2 lascannons y 2 autocannons a 48". Se quedan atrás disparando a tanques y élite. Su truco: ignoran el -1 al impactar que da la cobertura.',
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
    say: 'Tu élite blindada (2+ y 4++). No empiezan en la mesa: esperan en la RESERVA (arriba a la izquierda) y caen del cielo con DEEP STRIKE a partir del turno 2.',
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
    say: 'Mutantes fundidos con sus armas. También van en Reserva. Cada vez que disparan eligen el perfil: antitanque, contra élite o contra infantería escondida.',
  },
  {
    chapter: 1,
    title: 'Tu ejército completo',
    mood: 'feliz',
    focus: FRIENDLY_IDS,
    guide: { x: 20, y: 22 },
    say: 'Ahí lo tienes: 8 unidades, 1000 puntos. Ahora viene lo importante de verdad: cómo se AYUDAN entre ellas.',
  },

  // ───────────── 2 · SINERGIAS ─────────────
  {
    chapter: 2,
    title: 'Pareja 1 · El verdugo y su escolta',
    mood: 'malvado',
    focus: ['master_of_executions', 'legionaries'],
    guide: 'legionaries',
    card: {
      kind: 'rule',
      tone: 'red',
      title: 'Master of Executions + Legionaries',
      lines: [
        'El Master se UNE a los Legionaries: se mueven y luchan como una sola unidad.',
        'En combate repiten los 1 al herir... y TODAS las heridas si el enemigo pisa un objetivo.',
        'El hacha (Precision) busca al líder enemigo.',
        'Si mata un personaje: +1 Punto de Mando (Trophy Taker).',
      ],
    },
    say: 'Primera pareja. Los Legionaries protegen al verdugo y el verdugo caza al jefe enemigo. Juntos son perfectos para pelear SOBRE un objetivo.',
  },
  {
    chapter: 2,
    title: 'Pareja 2 · El brujo y sus demonios',
    mood: 'emocionado',
    focus: ['master_of_possession', 'possessed'],
    guide: 'possessed',
    card: {
      kind: 'rule',
      tone: 'purple',
      title: 'Master of Possession + Possessed',
      lines: [
        '+1 a la tirada de Avance y +1 a la de Carga (Daemonkin).',
        'Resultado: los Possessed llegan al cuerpo a cuerpo en el turno 1 o 2.',
        "Con Reavers' Haste pueden cargar incluso después de avanzar.",
      ],
    },
    say: 'Segunda pareja. El brujo hace que los Possessed corran más y carguen más lejos. Es tu combo de velocidad.',
  },
  {
    chapter: 2,
    title: 'Regla del ejército 1 · Total Mobility',
    mood: 'pensando',
    focus: FRIENDLY_IDS,
    guide: 'havocs',
    card: {
      kind: 'rule',
      tone: 'gold',
      title: 'Total Mobility',
      lines: [
        'TODAS tus armas de disparo tienen [ASSAULT].',
        'Traducción: puedes AVANZAR (mover más) y aun así disparar ese turno.',
        'Nunca tienes que elegir entre moverte y disparar.',
      ],
    },
    say: 'Tu destacamento, Renegade Raiders, tiene dos reglas que afectan a TODO el ejército. La primera: avanzar no te quita el disparo.',
  },
  {
    chapter: 2,
    title: 'Regla del ejército 2 · Asalto a Objetivos',
    mood: 'malvado',
    highlight: 'objectives',
    guide: 'obj_center',
    card: {
      kind: 'rule',
      tone: 'gold',
      title: 'Asalto a Objetivos',
      lines: [
        'Cualquier ataque contra un enemigo que esté SOBRE un objetivo mejora su FP en 1.',
        'Ejemplo: FP -1 pasa a ser FP -2. Al rival le cuesta más salvar.',
        'Plan general: atacar al enemigo cuando pisa un objetivo.',
      ],
    },
    say: 'La segunda regla es la que te dije antes. El FP (Factor de Penetración) es lo que empeora la armadura del rival. Sobre los objetivos, tus armas perforan más.',
  },
  {
    chapter: 2,
    title: 'Combo · La batería móvil',
    mood: 'feliz',
    focus: ['havocs'],
    guide: 'havocs',
    card: {
      kind: 'rule',
      tone: 'green',
      title: 'Havocs: Talons + Total Mobility',
      lines: [
        'Stabilisation Talons: ignoran el -1 al impactar por cobertura.',
        'Total Mobility: pueden avanzar para encontrar línea de visión y disparar igual.',
        'Siempre impactan a 3+. Úsalos contra tanques y élite.',
      ],
    },
    say: 'Los Havocs combinan su regla propia con la del ejército: se recolocan, disparan, y la cobertura del rival no les afecta.',
  },
  {
    chapter: 2,
    title: 'Combo · El cazatanques',
    mood: 'emocionado',
    focus: ['lord_discordant'],
    guide: 'lord_discordant',
    card: {
      kind: 'rule',
      tone: 'red',
      title: 'Lord Discordant contra vehículos',
      lines: [
        '1. A 12" de un vehículo: Corrupt Machine Spirits, heridas mortales gratis.',
        '2. Spirit Thief: marca el vehículo y TODO tu ejército repite los 1 al herirlo.',
        '3. Carga: su inyector hiere a los vehículos con 2+ (Anti-Vehicle 2+).',
      ],
    },
    say: 'El Lord Discordant es una secuencia de tres pasos contra cualquier tanque. Lo verás en acción dentro de un momento.',
  },
  {
    chapter: 2,
    title: 'Combo · La pinza',
    mood: 'malvado',
    focus: ['chaos_terminators', 'obliterators'],
    highlight: 'reserve',
    guide: { x: 5, y: 4 },
    card: {
      kind: 'rule',
      tone: 'purple',
      title: 'Deep Strike',
      lines: [
        'Terminators y Obliterators empiezan en Reserva.',
        'Desde el turno 2 aparecen en cualquier punto a MÁS de 9" de todo enemigo.',
        'Mientras tu núcleo empuja por el centro, ellos atacan por un flanco.',
      ],
    },
    say: 'La última sinergia es de posición: tu núcleo atrae al rival por el centro y la élite cae por donde no lo espera.',
  },

  // ───────────── 3 · ESTRATAGEMAS ─────────────
  {
    chapter: 3,
    title: '¿Qué es una estratagema?',
    mood: 'pensando',
    guide: { x: 30, y: 22 },
    card: {
      kind: 'rule',
      tone: 'gold',
      title: 'Puntos de Mando (PM)',
      lines: [
        'Las estratagemas son trucos que se pagan con Puntos de Mando.',
        'Ganas 1 PM al inicio de CADA Fase de Mando: la tuya y la del rival.',
        'Casi todas cuestan 1 PM. Counter-Offensive cuesta 2.',
      ],
    },
    say: 'Las estratagemas son cartas que juegas en momentos concretos de la partida. Tu contador de PM está arriba a la derecha.',
  },
  {
    chapter: 3,
    title: 'Las reglas de oro',
    mood: 'preocupado',
    guide: { x: 30, y: 22 },
    card: {
      kind: 'rule',
      tone: 'red',
      title: 'Límites',
      lines: [
        'Cada estratagema solo se puede usar UNA vez por fase.',
        'Cada unidad solo puede recibir UNA estratagema por fase.',
        'Lee bien el CUÁNDO de cada una: fuera de su momento no vale.',
      ],
    },
    say: 'Dos límites que todo el mundo olvida. Si los respetas desde el principio, nunca te harás trampas sin querer.',
  },
  {
    chapter: 3,
    title: 'Tus 11 estratagemas',
    mood: 'feliz',
    guide: { x: 30, y: 22 },
    card: { kind: 'stratList' },
    say: 'Aquí las tienes ordenadas por fase. No hace falta memorizarlas ahora: en la partida te enseño cuándo usar cada una.',
  },
  {
    chapter: 3,
    title: 'Regalo del Cogitador',
    mood: 'emocionado',
    cp: 5,
    guide: { x: 30, y: 22 },
    say: 'Truco de tutorial: te regalo 5 PM para que puedas ver todas las estratagemas en acción. En una partida de verdad tendrás muchos menos y te tocará elegir.',
  },

  // ───────────── 4 · PARTIDA EN VIVO ─────────────
  // Mapa oficial Hammer and Anvil. Posiciones comprobadas: ningún disparo cruza una
  // ruina que tape la visión, el Deep Strike cae a más de 9" y las cargas cuadran.
  {
    chapter: 4,
    phase: 'Despliegue',
    title: '¡Llegan los Ultramarines!',
    mood: 'malvado',
    place: Object.fromEntries(ENEMY_IDS.map((id) => [id, { hidden: false }])),
    focus: ENEMY_IDS,
    guide: { x: 40, y: 22 },
    say: 'Enfrente: Intercessors con su Capitán (en la ruina de su base, sobre el objetivo), Terminators, Eradicators, Vanguard con retrorreactores y un tanque Gladiator Lancer. A partir de aquí los dados son REALES: cada tirada es distinta.',
  },
  {
    chapter: 4,
    phase: 'Despliegue',
    title: 'La Reserva',
    mood: 'pensando',
    highlight: 'reserve',
    focus: ['chaos_terminators', 'obliterators'],
    guide: { x: 5, y: 4 },
    say: 'Tus Terminators y Obliterators se quedan en Reserva. Como máximo puedes guardar la mitad de tus puntos ahí. El resto ya está desplegado en tu franja roja.',
  },
  {
    chapter: 4,
    phase: 'Ronda 1 · Mando',
    title: 'Fase de Mando',
    mood: 'feliz',
    cp: 1,
    guide: { x: 12, y: 22 },
    say: 'Empieza la Ronda 1. Cada turno tiene 5 fases: Mando, Movimiento, Disparo, Carga y Combate. En la de Mando ganas 1 PM. ¡Al lío!',
  },
  {
    chapter: 4,
    phase: 'Ronda 1 · Movimiento',
    title: 'Warpcharged Engines',
    mood: 'emocionado',
    cp: -1,
    card: { kind: 'strat', id: 'warpcharged_engines' },
    place: { lord_discordant: { x: 25.5, y: 14 } },
    rings: [{ at: { x: 7.5, y: 22 }, r: 20, color: 'purple', label: '20"', dashed: true }],
    arrows: [{ from: { x: 7.5, y: 22 }, to: 'lord_discordant', kind: 'move' }],
    focus: ['lord_discordant'],
    guide: 'lord_discordant',
    say: 'El Lord Discordant mueve 14". Si avanza, normalmente tira un dado... pero con WARPCHARGED ENGINES (1 PM) suma 6" fijos: ¡20" garantizados! Se planta en el pasillo norte, entre dos ruinas.',
  },
  {
    chapter: 4,
    phase: 'Ronda 1 · Movimiento',
    title: 'Los Possessed avanzan',
    mood: 'emocionado',
    place: { possessed: { x: 23.5, y: 30.5 }, master_of_possession: { x: 19.9, y: 29.3 } },
    arrows: [{ from: { x: 13.5, y: 34 }, to: 'possessed', kind: 'move' }],
    focus: ['possessed', 'master_of_possession'],
    guide: 'possessed',
    roll: { spec: { kind: 'advance', baseMove: 9, bonus: 1 } },
    say: 'Los Possessed AVANZAN: 9" + 1 dado + 1 extra gracias al Master of Possession. Tiramos...',
    after: (r) =>
      `¡Hasta ${r.total}" de movimiento! Con 11" nos basta para colocarnos detrás de la ruina central, donde el enemigo no nos ve. Ojo: quien avanza no puede cargar ese turno... salvo con Reavers' Haste.`,
  },
  {
    chapter: 4,
    phase: 'Ronda 1 · Movimiento',
    title: 'A por el objetivo norte',
    mood: 'feliz',
    place: { legionaries: { x: 20.5, y: 4 }, master_of_executions: { x: 17, y: 4.8 } },
    arrows: [{ from: { x: 15, y: 3.5 }, to: 'legionaries', kind: 'move' }],
    focus: ['legionaries', 'master_of_executions'],
    highlight: 'objectives',
    guide: 'legionaries',
    say: 'Los Legionaries y su verdugo caminan 6" y se SIENTAN en el objetivo norte, dentro de la ruina. Cada uno cuenta 2 para controlarlo: es justo el trabajo para el que existen.',
  },
  {
    chapter: 4,
    phase: 'Ronda 1 · Disparo',
    title: 'Los Havocs abren fuego',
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
    say: 'Fase de Disparo. Los Havocs ven el tanque por el pasillo norte (una barricada no tapa la visión, solo da cobertura... que ellos ignoran). Cada disparo pasa por 3 tiradas: IMPACTAR, HERIR y la SALVACIÓN del rival. Mira los dados.',
    after: (r) =>
      r.damage > 0
        ? `¡${r.damage} de daño al Gladiator Lancer! Tiene 12 heridas, así que lo dejamos tocado para el Lord Discordant.`
        : 'Nada esta vez... así son los dados. Por eso nunca confíes en una sola unidad para matar algo importante.',
    afterMood: (r) => (r.damage > 0 ? 'emocionado' : 'preocupado'),
  },
  {
    chapter: 4,
    phase: 'Ronda 1 · Turno rival',
    title: 'Mueve el enemigo',
    mood: 'preocupado',
    cp: 1,
    place: { en_sm_vanguard: { x: 33, y: 2.2 }, en_sm_eradicators: { x: 41.5, y: 38.5 } },
    arrows: [
      { from: { x: 46, y: 3 }, to: 'en_sm_vanguard', kind: 'move' },
      { from: { x: 46.5, y: 39.5 }, to: 'en_sm_eradicators', kind: 'move' },
    ],
    focus: ['en_sm_vanguard', 'en_sm_eradicators'],
    guide: 'en_sm_vanguard',
    say: 'Turno del rival. En SU Fase de Mando tú también ganas 1 PM. Los Vanguard saltan con sus retrorreactores y amenazan a tus Legionaries. Al sur, los Eradicators se plantan sobre el otro objetivo.',
  },
  {
    chapter: 4,
    phase: 'Ronda 1 · Turno rival',
    title: '¡Nos disparan! Unfailingly Obdurate',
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
    say: 'Los Intercessors ven al Lord Discordant por el pasillo y le disparan. ¡Reacciona! UNFAILINGLY OBDURATE (1 PM) empeora su FP en 1: su -1 pasa a 0 y el Lord salva a 2+ en vez de a 3+. (Los Possessed, escondidos tras la ruina, ni se pueden elegir como objetivo.)',
    after: (r) =>
      `${r.damage} de daño. Con Resistencia 9 los bólters solo le hieren con 6, y con salvación 2+ casi todo rebota. ¡Ni se inmuta!`,
    afterMood: () => 'emocionado',
  },
  {
    chapter: 4,
    phase: 'Ronda 2 · Mando',
    title: 'Ronda 2',
    mood: 'feliz',
    cp: 1,
    guide: { x: 25, y: 22 },
    say: 'Ronda 2, tu Fase de Mando: +1 PM. Ahora toca lo bueno: al final del Movimiento la Reserva ya puede entrar.',
  },
  {
    chapter: 4,
    phase: 'Ronda 2 · Movimiento',
    title: 'Todos adelante',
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
    say: 'El Lord Discordant avanza por el pasillo hasta quedarse a 4" del tanque (sin entrar a 2" de nadie: eso solo se hace cargando). Los Legionaries se acercan a los Vanguard sin salir del objetivo.',
  },
  {
    chapter: 4,
    phase: 'Ronda 2 · Movimiento',
    title: 'Los Possessed corren otra vez',
    mood: 'emocionado',
    place: { possessed: { x: 33, y: 32.5 }, master_of_possession: { x: 29.4, y: 31.2 } },
    arrows: [{ from: { x: 23.5, y: 30.5 }, to: 'possessed', kind: 'move' }],
    focus: ['possessed', 'master_of_possession', 'en_sm_eradicators'],
    guide: 'possessed',
    roll: { spec: { kind: 'advance', baseMove: 9, bonus: 1 } },
    say: 'Los Possessed vuelven a avanzar, ahora hacia los Eradicators del objetivo sur. ¿Pero no podían cargar si avanzaban? Espera a la Fase de Carga...',
    after: (r) => `${r.total}" esta vez; con 10" ya estamos a tiro de carga de los Eradicators.`,
  },
  {
    chapter: 4,
    phase: 'Ronda 2 · Movimiento',
    title: 'Deep Strike de los Terminators',
    mood: 'malvado',
    place: { chaos_terminators: { reserve: false, x: 28.5, y: 14.6 } },
    rings: ENEMY_IDS.map((id) => ({ at: id, r: 9, color: 'red' as const, dashed: true })),
    arrows: [{ from: { x: 28.5, y: 6 }, to: 'chaos_terminators', kind: 'deep' }],
    focus: ['chaos_terminators'],
    guide: 'chaos_terminators',
    say: 'Al FINAL del Movimiento llegan los refuerzos. Los Terminators caen del cielo a MÁS de 9" de cualquier enemigo (los círculos rojos son zona prohibida) y con visión a los Intercessors. Truco: con RAPID INGRESS (1 PM) podrías bajarlos al final del turno rival y moverte ya en el tuyo.',
  },
  {
    chapter: 4,
    phase: 'Ronda 2 · Disparo',
    title: 'Corrupt Machine Spirits',
    mood: 'malvado',
    focus: ['lord_discordant', 'en_sm_lancer'],
    rings: [{ at: 'lord_discordant', r: 12, color: 'purple', label: '12"', dashed: true }],
    guide: 'lord_discordant',
    roll: { spec: { kind: 'machineSpirits', target: enemyTarget('en_sm_lancer') }, targetId: 'en_sm_lancer' },
    say: 'Al empezar el Disparo, con un VEHÍCULO a 12" o menos, el Lord Discordant le corrompe los espíritus máquina: 1 dado y heridas mortales según la tabla. Las mortales no permiten salvación.',
    after: (r) =>
      `${r.headline}. Además usa SPIRIT THIEF y marca el tanque: todo tu ejército repite los 1 al herirlo. Paso 1 y 2 del combo, hechos.`,
  },
  {
    chapter: 4,
    phase: 'Ronda 2 · Disparo',
    title: 'Terminators contra el objetivo',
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
    say: 'Los Intercessors están SOBRE un objetivo: Asalto a Objetivos les da +1 de FP a todos nuestros disparos. Y los combi-weapons son Anti-Infantry 4+: un 4+ al herir es crítico... y con Devastating Wounds eso es herida mortal.',
    after: (r) => `${r.headline}. ¿Ves los dados marcados como "mortal"? Esos se saltan la armadura.`,
  },
  {
    chapter: 4,
    phase: 'Ronda 2 · Disparo',
    title: '¡Granadas!',
    mood: 'malvado',
    cp: -1,
    card: { kind: 'strat', id: 'grenades' },
    focus: ['legionaries', 'en_sm_vanguard'],
    arrows: [{ from: 'legionaries', to: 'en_sm_vanguard', kind: 'shoot' }],
    rings: [{ at: 'legionaries', r: 8, color: 'gold', label: '8"', dashed: true }],
    guide: 'legionaries',
    roll: { spec: { kind: 'grenades', target: enemyTarget('en_sm_vanguard') }, targetId: 'en_sm_vanguard' },
    say: 'Los Legionaries tienen GRENADES y los Vanguard están a menos de 8". Estratagema GRANADAS (1 PM): 6 dados, cada 4+ es una herida mortal.',
    after: (r) =>
      r.modelsKilled > 0
        ? `¡${r.damage} mortales y ${r.modelsKilled} Vanguard menos! Ideal para ablandar antes de cargar.`
        : `${r.damage} mortales. Algo es algo: ahora a rematar cuerpo a cuerpo.`,
  },
  {
    chapter: 4,
    phase: 'Ronda 2 · Carga',
    title: "Reavers' Haste",
    mood: 'emocionado',
    cp: -1,
    card: { kind: 'strat', id: 'reavers_haste' },
    focus: ['possessed', 'en_sm_eradicators'],
    arrows: [{ from: 'possessed', to: 'en_sm_eradicators', kind: 'charge' }],
    guide: 'possessed',
    roll: { spec: { kind: 'charge', bonus: 2, needed: 7 } },
    say: "Aquí está la respuesta: REAVERS' HASTE (1 PM) permite cargar después de avanzar. Y como los Eradicators pisan un marcador, +1 a la carga. Con el +1 del Master of Possession: 2D6 + 2. Necesitamos 7\".",
    after: (r) =>
      r.success
        ? `¡${r.total}"! Los Possessed se estampan contra los Eradicators.${r.rerolledByCommand ? ' (La primera tirada falló y gastamos COMMAND RE-ROLL, 1 PM, para repetirla.)' : ''}`
        : `Ni repitiendo con COMMAND RE-ROLL (1 PM)... En el tutorial seguimos como si hubiesen llegado, pero en una partida real se quedarían a medio camino.`,
  },
  {
    chapter: 4,
    phase: 'Ronda 2 · Carga',
    title: 'El Lord Discordant carga al tanque',
    mood: 'malvado',
    focus: ['lord_discordant', 'en_sm_lancer'],
    arrows: [{ from: 'lord_discordant', to: 'en_sm_lancer', kind: 'charge' }],
    guide: 'lord_discordant',
    roll: { spec: { kind: 'charge', bonus: 0, needed: 4 } },
    say: 'El Lord Discordant no avanzó, así que puede cargar sin estratagema. 2D6, necesitamos 4".',
    after: (r) =>
      r.success
        ? `${r.total}". ¡Contacto con el tanque!${r.rerolledByCommand ? ' (Con Command Re-roll, 1 PM.)' : ''}`
        : 'Falla incluso repitiendo. Seguimos el tutorial como si hubiera llegado.',
  },
  {
    chapter: 4,
    phase: 'Ronda 2 · Carga',
    title: 'Los Legionaries cargan',
    mood: 'feliz',
    focus: ['legionaries', 'master_of_executions', 'en_sm_vanguard'],
    arrows: [{ from: 'legionaries', to: 'en_sm_vanguard', kind: 'charge' }],
    guide: 'legionaries',
    roll: { spec: { kind: 'charge', bonus: 0, needed: 4 } },
    say: 'Y los Legionaries con su verdugo cargan a los Vanguard. Solo 4". Fácil... ¿no?',
    after: (r) =>
      r.success
        ? `${r.total}". Todos trabados en combate, y aún con un pie en el objetivo.${r.rerolledByCommand ? ' (Con Command Re-roll, 1 PM.)' : ''}`
        : 'Mala suerte incluso repitiendo. Seguimos como si hubiesen llegado.',
  },
  {
    chapter: 4,
    phase: 'Ronda 2 · Combate',
    title: 'Pacto Oscuro',
    mood: 'malvado',
    place: { possessed: { x: 37, y: 35.8 }, master_of_possession: { x: 33.4, y: 35.5 } },
    focus: ['possessed', 'en_sm_eradicators'],
    guide: 'possessed',
    roll: { spec: { kind: 'pact', needed: 6, rerollWithIcon: true } },
    card: {
      kind: 'rule',
      tone: 'purple',
      title: 'Pactos Oscuros',
      lines: [
        'Al atacar, una unidad del Caos puede hacer un Pacto: elige Lethal Hits o Sustained Hits.',
        'Luego tira 2D6: con 6+ todo bien. Si falla, sufre D3 mortales, pero el bonus se mantiene.',
        'Possessed: Unholy Bloodshed (1/batalla) añade Devastating Wounds al pactar.',
        'El Chaos Icon permite repetir esa tirada.',
      ],
    },
    say: 'Fase de Combate. Antes de pegar, los Possessed hacen un PACTO OSCURO. Elegimos Sustained Hits (cada 6 al impactar da un impacto extra) y activamos UNHOLY BLOODSHED.',
  },
  {
    chapter: 4,
    phase: 'Ronda 2 · Combate',
    title: '¡Los Possessed atacan!',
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
    say: '20 ataques. Con el objetivo bajo los pies del rival, su FP -1 pasa a -2. Los 6 al impactar suman impactos y los 6 al herir son heridas mortales. Es el momento estrella de tu ejército.',
    after: (r) => `${r.headline}. ¡ESTO es lo que hacen los Possessed bien apoyados!`,
    afterMood: () => 'emocionado',
  },
  {
    chapter: 4,
    phase: 'Ronda 2 · Combate',
    title: 'El Lord Discordant destroza el tanque',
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
    say: 'Paso 3 del combo: la guja (Lance: +1 al herir porque ha cargado), las patas y el inyector Anti-Vehicle 2+. Y gracias a Spirit Thief repetimos los 1 al herir.',
    after: (r) => `${r.headline}. Así se caza un tanque con el Lord Discordant.`,
  },
  {
    chapter: 4,
    phase: 'Ronda 2 · Combate',
    title: 'Legionaries contra Vanguard',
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
    say: 'Trampa clásica: el objetivo lo pisan TUS Legionaries, no los Vanguard. El +1 FP y la repetición de TODAS las heridas miran dónde está el ENEMIGO, así que aquí solo repetimos los 1. ¿Y Scour and Seize? Tampoco: sirve para cazar personajes y no hay ninguno. Saber cuándo NO gastar PM también es estrategia.',
    after: (r) => `${r.headline}. Si hubieran tenido un Capitán, el hacha del verdugo lo habría buscado directamente.`,
  },
  {
    chapter: 4,
    phase: 'Ronda 2 · Combate',
    title: 'Opportunistic Raiders',
    mood: 'feliz',
    cp: -1,
    card: { kind: 'strat', id: 'opportunistic_raiders' },
    place: { lord_discordant: { x: 34.5, y: 13.3 } },
    arrows: [{ from: { x: 40.6, y: 14.95 }, to: 'lord_discordant', kind: 'move' }],
    focus: ['lord_discordant'],
    guide: 'lord_discordant',
    say: 'Al terminar el combate, OPPORTUNISTIC RAIDERS (1 PM): el Lord Discordant se retira hasta 12" (es MOUNTED) y vuelve junto a tus Terminators. Pega y desaparece: así no se queda trabado frente a los Intercessors.',
  },
  {
    chapter: 4,
    phase: 'Fin de la Ronda 2',
    title: 'Lo que acabas de hacer',
    mood: 'emocionado',
    focus: FRIENDLY_IDS,
    highlight: 'objectives',
    guide: { x: 30, y: 22 },
    say: 'En dos rondas has usado las dos parejas de líderes, las dos reglas del ejército, el combo cazatanques, el Deep Strike y 6 estratagemas. Y tus Legionaries siguen sentados en el objetivo norte. Las estratagemas que faltan (Rapid Ingress, Epic Challenge, Counter-Offensive y Ruinous Raid) te las resumo en la chuleta.',
  },

  // ───────────── 5 · CHULETA ─────────────
  {
    chapter: 5,
    title: 'Tu chuleta de batalla',
    mood: 'feliz',
    guide: { x: 30, y: 22 },
    card: { kind: 'cheatsheet' },
    say: 'Guárdate esto. Qué hacer en cada fase y qué estratagema tener a mano. Cuando quieras, repite el tutorial (los dados saldrán distintos) o prueba el modo avanzado para jugar tú mismo.',
  },
];
