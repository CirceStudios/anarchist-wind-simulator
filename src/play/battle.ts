// Configuración de la batalla: qué ejército rival, en qué mapa oficial y con qué equipo.
// Todo el motor de la partida libre lee de aquí el terreno, los objetivos y las unidades.
import { ANARCHIST_WIND_UNITS } from '../data/anarchistWindArmy';
import { SIEGE_BOARD, SIEGE_IDS, SIEGE_UNITS } from '../data/siegeLegion';
import type { Formato, Lista } from '../data/catalogo/listas';
import { ejercitoE, ejercitoP } from './listaBattle';
import { officialObjectives, officialTerrain } from '../data/officialMaps';
import { isCrusadeMap } from '../data/crusadeMaps';
import { TRAINING_SCENARIOS } from '../data/scenarios';
import { DeploymentMapType, EnemyUnitInScenario, FriendlyUnitTemplate, ObjectiveMarker, TerrainZone, TrainingScenario } from '../types/warhammer';
import { BOARD_UNITS, BoardUnitInfo } from '../tutorial/scenes';
import { DEFAULT_MISSION, MissionConfig } from './missions';
import { L } from '../i18n';

export const MAPS: DeploymentMapType[] = ['Hammer and Anvil', 'Dawn of War', 'Search and Destroy', 'Crucible of Battle', 'Sweeping Engagement'];

export const SCENARIOS = TRAINING_SCENARIOS;

/** Equipo configurable del Lord Discordant. */
export const LOADOUT_OPTIONS: { group: string; label: string; options: { id: string; label: string; hint: string }[] }[] = [
  {
    group: 'ld_primary',
    get label() { return L('Lord Discordant · arma principal', 'Lord Discordant · primary weapon'); },
    options: [
      { id: 'ld_autocannon', label: 'Helstalker autocannon', get hint() { return L('48", 3 disparos F9 D3: dispara desde lejos', '48", 3 shots S9 D3: fires from afar'); } },
      { id: 'ld_baleflamer', label: 'Baleflamer', get hint() { return L('12", D6+3 impactos automáticos, ignora cobertura', '12", D6+3 auto-hits, Ignores Cover'); } },
    ],
  },
  {
    group: 'ld_secondary',
    get label() { return L('Lord Discordant · arma secundaria', 'Lord Discordant · secondary weapon'); },
    options: [
      { id: 'ld_injector', label: 'Techno-virus injector', get hint() { return L('cuerpo a cuerpo, Anti-Vehicle 2+: el cazatanques', 'melee, Anti-Vehicle 2+: the tank hunter'); } },
      { id: 'ld_magma_cutter', label: 'Magma cutter', get hint() { return L('6", F9 FP-4 D6, Melta 2', '6", S9 AP-4 D6, Melta 2'); } },
    ],
  },
];

export interface BattleConfig {
  scenario: number; // índice en SCENARIOS
  map: DeploymentMapType;
  loadout: Record<string, string>;
  deploy: boolean; // despliegue propio antes de empezar
  mission: MissionConfig;
  brain?: 'classic' | 'deepseek'; // quién manda en el ejército rival
  aiStyle?: 'aprendiz' | 'beligerante' | 'agresivo'; // carácter del comandante DeepSeek
  aiSecondaries?: boolean; // la IA juega sus secundarias (partidas guardadas antiguas: no, para no cambiar lo ya jugado)
  scouts?: boolean; // Mark of the Hound: Scouts 6" antes de la ronda 1 (partidas antiguas: no)
  rerolls?: boolean; // reglas de repetir completas: Despoilers, Warp-sighted Butcher, Veterans of the Long War en CaC (partidas antiguas: no)
  film?: boolean; // modo película: Circe (DeepSeek) dirige al Caos y el Cogitador (DeepSeek) al Imperio
  duo?: string[]; // 2 contra 2: estas unidades tuyas las dirige Circe (DeepSeek) y el resto tú
  allies?: { scenario: number; foes: string[] }; // una segunda facción enemiga en la misma batalla (p. ej. Space Marines y Astra Militarum juntos)
  orders?: string; // Cruzada: el plan de la misión, que Circe recibe como órdenes si dirige ella (solo texto, no toca los dados)
  surrender?: boolean; // el rival (y en la película, cualquiera de las dos) puede rendirse si la partida está perdida
  secFill?: boolean; // secundarias tácticas: robar HASTA tener 2 (partidas antiguas: 2 nuevas cada turno)
  altDeploy?: boolean; // despliegue alterno, una unidad cada bando por turno (partidas antiguas: no)
  codex11?: boolean; // códice de 11ª: perfiles nuevos, Pacto Oscuro antes de atacar, Combat Doctrines y destacamentos del rival (partidas antiguas: no)
  modelRange?: boolean; // cada miniatura mide su alcance: las armas de las que no llegan no disparan (partidas antiguas: no)
  eFallback?: boolean; // el Cogitador no pierde disparos ni cargas si su blanco ya ha caído (partidas antiguas: se quedaba quieto)
  engage2?: boolean; // alcance de trabado de 11ª: 2" (partidas antiguas: 1")
  mesa90?: boolean; // Onslaught (3000) en la mesa reglamentaria de 90"×44" (las partidas guardadas antes siguen en la de 60")
  splitLeader?: boolean; // unidades con líder: cada miniatura pega por separado y sus reglas van con quien lleva el arma; reglas por tipo de ficha también en las listas
  coverLOS?: boolean; // toda cobertura tapa la visión salvo que una de las dos peanas esté en ella (partidas antiguas: solo las ruinas opacas)
  voxAgil?: boolean; // película: en el despliegue solo habla por el vox la última unidad de cada bando (partidas antiguas: todas)
  deployGap?: boolean; // despliegue: 1" libre entre unidades amigas (sin colarse unas entre otras); partidas antiguas: solo no pisarse
  smKit?: boolean; // el Cogitador lleva el equipo pesado de sus fichas (lanzagranadas, Cyclone, multi-melta, plasma, martillos)
  aiSurrender?: boolean; // DeepSeek decide si se rinde al empezar las rondas 4 y 5 (partidas antiguas: regla fija)
  freeForm?: boolean; // colocación libre de cada miniatura (coherencia de 11ª, nunca encima de un muro)
  chargeWrap?: boolean; // una carga con el camino recto tapado rodea al blanco hasta quedar trabada
  bigGuns?: boolean; // Big Guns Never Tire: vehículos y monstruos disparan trabados con −1 al impactar
  bloodAny?: boolean; // Possessed: el Unholy Bloodshed (Devastating Wounds, 1/partida) va con Lethal o con Sustained (partidas antiguas: solo Sustained)
  tsfFull?: boolean; // Terminator Storm Force completo: mejora (Champion / Reliquary) y Gunship Extraction (partidas antiguas: no)
  legionHits?: boolean; // Legionaries: repiten los 1 al impactar, todos si el blanco pisa objetivo (partidas antiguas: heridas)
  aiFull?: boolean; // DeepSeek decide también las cartas de misión, el combate, los pactos y el reparto de fuego por arma
  missionMarks?: boolean; // la Gamma de Marked for Death la elige quien roba la carta (partidas antiguas: la máquina)
  smStrats?: boolean; // el Cogitador usa las estratagemas de sus destacamentos y Armour of Contempt solo si alguno la da (partidas antiguas: no)
  stratCheck?: boolean; // DeepSeek revisa sus estratagemas al empezar cada fase (partidas antiguas: no, para no cambiar lo ya jugado)
  termBolters?: boolean; // los Terminators de Circe llevan 4 combi-bolters y el Reaper (partidas antiguas: 4 Combi-weapons y el Reaper)
  stickyCultists?: boolean; // un objetivo vacío solo sigue siendo tuyo si lo «pegaron» tus Cultists (partidas antiguas: cualquiera lo conservaba)
  heavyInRuins?: boolean; // 11ª: todas las unidades pueden atravesar ruinas y quedarse dentro (partidas guardadas antiguas: no)
  crusade?: string; // Cruzada: la batalla preparada en la campaña a la que pertenece
  crusadeSlot?: string;
  army?: string[]; // Cruzada: solo estas unidades tuyas (las demás están caídas o en otra parte)
  listaP?: Lista; // creador de ejércitos: tu ejército (o el de Circe) sale de esta lista
  listaE?: Lista; // creador de ejércitos: el del Cogitador (solo contra Space Marines)
  formato?: Formato; // tamaño de la batalla elegido en la partida libre (1000 por defecto; 2000 y 3000 solo con listas)
  foes?: string[]; // Cruzada: solo estas unidades rivales (escoltas de convoy, guarniciones pequeñas)
  vets?: Record<string, string[]>; // tu legión: mejoras del árbol y secuelas de cada unidad (claves de vetFx)
  boons?: string[]; // Templo de la Herejía: bendiciones (k+ t+ n+ s+) y maldiciones (k- t- n- s-) de los dioses para el Caos
}

/** Bendición o maldición activa en esta batalla (k = Khorne, t = Tzeentch, n = Nurgle, s = Slaanesh). */
export const boon = (key: string) => !!battle().cfg.boons?.includes(key);

export const DEFAULT_CONFIG: BattleConfig = { scenario: 0, map: 'Hammer and Anvil', loadout: { ld_primary: 'ld_autocannon', ld_secondary: 'ld_injector' }, deploy: true, mission: DEFAULT_MISSION };

// ───────────── comandantes rivales ─────────────

export interface Commander {
  name: string;
  mark: string; // su regla de ejército para marcar una presa (Oath of Moment y equivalentes)
  defense: string; // estratagema defensiva: el FP del atacante empeora en 1
}

const commanders = (): Record<string, Commander> => ({
  'Piratas del Vacío': {
    name: L('Capitana Brea Saltagarfios', 'Captain Brea Hookleap'),
    mark: L('Botín marcado', 'Marked Plunder'),
    defense: L('¡A las escotillas!', 'Batten the hatches!'),
  },
  'Space Marines': {
    name: L('Capitán de los Ultramarines', 'Ultramarines Captain'),
    mark: 'Oath of Moment',
    defense: 'Armour of Contempt',
  },
  'Space Marines (Dark Angels)': {
    name: L('Maestre Azkaron', 'Master Azkaron'),
    mark: 'Oath of Moment',
    defense: 'Armour of Contempt',
  },
  Orks: {
    name: L('Kaudillo Grakkuz', 'Warboss Grakkuz'),
    mark: L('¡Ezoz zon loz máz grandez!', "Dose 'uns are da biggest!"),
    defense: L('¡Duroz komo rokaz!', "'Ard as rokz!"),
  },
  'Astra Militarum': {
    name: L('Coronel Ilse Brandt', 'Colonel Ilse Brandt'),
    mark: L('Fuego coordinado', 'Coordinated Fire'),
    defense: L('¡Cuerpo a tierra!', 'Take cover!'),
  },
  'Adeptus Custodes': {
    name: L('Escudo-Capitán Andraxis', 'Shield-Captain Andraxis'),
    mark: L('Juicio del Trono', 'Judgement of the Throne'),
    defense: L('Escudos del Trono', 'Shields of the Throne'),
  },
  Tyranids: {
    name: L('La Mente Enjambre', 'The Hive Mind'),
    mark: L('Presa sináptica', 'Synaptic Prey'),
    defense: L('Caparazón adaptativo', 'Adaptive Carapace'),
  },
  Necrons: {
    name: L('Señor Supremo Imotar', 'Overlord Imotar'),
    mark: L('Protocolo de exterminio', 'Protocol of Extermination'),
    defense: L('Protocolo de reanimación', 'Reanimation Protocol'),
  },
  Aeldari: {
    name: L('Vidente Ilmarë', 'Farseer Ilmarë'),
    mark: L('Runa de condena', 'Rune of Doom'),
    defense: 'Fortune',
  },
  "T'au Empire": {
    name: L('Comandante Fuego Austral', 'Commander Southern Fire'),
    mark: L('Marcador de puntería', 'Markerlight Lock'),
    defense: L('Escudos de interferencia', 'Disruption Field'),
  },
  'Death Guard': {
    name: L('Señor de la Plaga Vorulgh', 'Lord of Virulence Vorulgh'),
    mark: L('Regalo del Abuelo', "Grandfather's Gift"),
    defense: L('Hedor de plaga', 'Disgusting Stench'),
  },
});

export function commanderFor(faction: string): Commander {
  const c = commanders()[faction] ?? {
    name: L('El comandante rival', 'Enemy Commander'),
    mark: L('Presa marcada', 'Marked Prey'),
    defense: L('Aguantad', 'Hold Fast'),
  };
  return c;
}

// ───────────── la batalla en curso ─────────────

export interface Battle {
  cfg: BattleConfig;
  scenario: TrainingScenario;
  terrain: TerrainZone[];
  objectives: ObjectiveMarker[];
  enemies: Record<string, EnemyUnitInScenario>;
  infos: Record<string, BoardUnitInfo>;
  units: BoardUnitInfo[];
  commander: Commander;
  warlord: string | null; // unidad rival cuyo líder es el señor de la guerra
  warlordP: string; // tu señor de la guerra (el Lord Discordant salvo que tu lista diga otro)
}

function shortName(n: string): string {
  return n
    .replace(/\s*\(×\d+\)/g, '')
    .replace(/\bSquad\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

let current: Battle | null = null;
export function withBattleContext<T>(run: () => T): T {
  const previous = current;
  const templates = { ...FRIENDLY_TEMPLATES };
  try { return run(); }
  finally {
    current = previous;
    for (const id of Object.keys(FRIENDLY_TEMPLATES)) if (!(id in templates)) delete FRIENDLY_TEMPLATES[id];
    Object.assign(FRIENDLY_TEMPLATES, templates);
  }
}

export function setBattle(raw: BattleConfig): Battle {
  // configuraciones guardadas por versiones anteriores no traen todo
  const cfg: BattleConfig = { ...DEFAULT_CONFIG, ...raw, loadout: { ...DEFAULT_CONFIG.loadout, ...raw.loadout }, mission: { ...DEFAULT_MISSION, ...raw.mission } };
  const base = SCENARIOS[cfg.scenario] ?? SCENARIOS[0];
  // Cruzada: fuerzas parciales (sin cambiar nada en las partidas que no lo piden)
  const own = cfg.foes?.length ? base.enemies.filter((e) => cfg.foes!.includes(e.id)) : base.enemies;
  // 2 contra 2: la facción aliada del rival aporta sus unidades (solo si la Cruzada lo pide)
  const allied = cfg.allies ? (SCENARIOS[cfg.allies.scenario]?.enemies ?? []).filter((e) => cfg.allies!.foes.includes(e.id) && !own.some((o) => o.id === e.id)) : [];
  let scenario = cfg.foes?.length || allied.length ? { ...base, enemies: [...own, ...allied] } : base;
  // creador de ejércitos: el Cogitador juega la lista que ha formado (solo en el escenario de Space Marines)
  const listE = cfg.listaE && base.faction === 'Space Marines' ? ejercitoE(cfg.listaE) : null;
  if (listE) scenario = { ...base, enemies: listE.enemies, totalEnemyPoints: listE.enemies.reduce((s, e) => s + e.points + (e.leaderProfile?.points ?? 0), 0) };
  const tutorialLabels = Object.fromEntries(BOARD_UNITS.map((u) => [u.id, u.label]));
  // la legión de asedio de Circe solo entra cuando la Cruzada la lleva en cfg.army
  const listP = cfg.listaP ? ejercitoP(cfg.listaP) : null;
  for (const t of listP?.templates ?? []) FRIENDLY_TEMPLATES[t.id] = t; // plantillas creadas al vuelo para esta batalla
  const friendly = listP ? listP.board : [...BOARD_UNITS.filter((u) => u.side === 'FRIENDLY'), ...SIEGE_BOARD]
    .filter((u) => (cfg.army?.length ? cfg.army.includes(u.id) : !SIEGE_IDS.includes(u.id)))
    .map((u) => (u.attachedTo && cfg.army?.length && !cfg.army.includes(u.attachedTo) ? { ...u, attachedTo: undefined } : u));
  const enemies: BoardUnitInfo[] = scenario.enemies.map((e) => ({
    id: e.id,
    label: listE?.labels[e.id] ?? tutorialLabels[e.id] ?? shortName(e.name),
    side: 'ENEMY' as const,
    models: e.modelsCount + (e.leaderProfile ? 1 : 0),
    baseMm: e.baseMm,
    ovalMm: e.ovalDimsMm,
    leader: !!e.leaderProfile,
  }));
  const units = [...friendly, ...enemies];
  MESA_W = mesaAncho(cfg);
  current = {
    cfg,
    scenario,
    terrain: officialTerrain(cfg.map, MESA_W),
    objectives: officialObjectives(cfg.map, MESA_W),
    enemies: Object.fromEntries(scenario.enemies.map((e) => [e.id, e])),
    infos: Object.fromEntries(units.map((u) => [u.id, u])),
    units,
    commander: commanderFor(scenario.faction),
    warlordP: listP?.warlord ?? 'lord_discordant',
    warlord: listE ? listE.warlord : (scenario.enemies.find((e) => e.leaderProfile)?.id ?? null),
  };
  return current;
}

/** 📏 Ancho de la mesa de la batalla en curso: 60" (Incursión y Strike Force) o 90" en Onslaught (3000 pts) con los
 *  mapas reglamentarios; los de la Cruzada (abordajes y asaltos) son siempre de 60". Vivo: game.ts lo reexporta como W. */
export let MESA_W = 60;
export const mesaAncho = (cfg: { formato?: Formato; map: DeploymentMapType; mesa90?: boolean }) => (cfg.mesa90 && cfg.formato === 3000 && !isCrusadeMap(cfg.map) ? 90 : 60);

export function battle(): Battle {
  return current ?? setBattle(DEFAULT_CONFIG);
}

export const FRIENDLY_TEMPLATES: Record<string, FriendlyUnitTemplate> = Object.fromEntries([...ANARCHIST_WIND_UNITS, ...SIEGE_UNITS].map((u) => [u.id, u]));
