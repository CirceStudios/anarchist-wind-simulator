export type PhaseType = 'SHOOTING' | 'FIGHT';

export type TurnPhase = 'DEPLOYMENT' | 'SCOUT' | 'COMMAND' | 'MOVEMENT' | 'SHOOTING' | 'CHARGE' | 'FIGHT';

export type DarkPactChoice = 'NONE' | 'LETHAL_HITS' | 'SUSTAINED_HITS_1';

export type DiceExpr = number | 'D3' | 'D3+2' | 'D3+3' | 'D6' | 'D6+1' | 'D6+2' | 'D6+3' | 'D6+6' | '2D6';

export type WeaponAbility =
  | 'ASSAULT'
  | 'CLOSE_QUARTERS'
  | 'HEAVY'
  | 'RAPID_FIRE_1'
  | 'RAPID_FIRE_2'
  | 'RAPID_FIRE_6'
  | 'BLAST'
  | 'TORRENT'
  | 'IGNORES_COVER'
  | 'IGNORES_HIT_MODS'
  | 'INDIRECT_FIRE'
  | 'LETHAL_HITS'
  | 'SUSTAINED_HITS_1'
  | 'DEVASTATING_WOUNDS'
  | 'PRECISION'
  | 'HAZARDOUS'
  | 'MELTA_2'
  | 'LANCE'
  | 'EXTRA_ATTACKS'
  | 'TWIN_LINKED'
  | 'PSYCHIC'
  | 'ANTI_VEHICLE_2'
  | 'ANTI_VEHICLE_3'
  | 'ANTI_INFANTRY_4'
  | 'ANTI_PSYKER_2'
  | 'CLEAVE_1'
  // 11ª: habilidades del catálogo del creador de ejércitos
  | 'SUSTAINED_HITS_2'
  | 'RAPID_FIRE_4'
  | 'ANTI_FLY_2'
  | 'ONE_SHOT' // una vez por batalla
  | 'HUNTER_MV' // [HUNTER: MONSTER/VEHICLE]: este perfil solo ataca a MONSTER o VEHICLE
  | 'LETHAL_HITS_NMV' // las condicionales «non-MONSTER/VEHICLE»: solo contra lo que no es monstruo ni vehículo
  | 'DEVASTATING_WOUNDS_NMV'
  | 'SUSTAINED_HITS_2_NMV';

export type UnitKeyword = 'HERETIC_ASTARTES' | 'INFANTRY' | 'CHARACTER' | 'MOUNTED' | 'VEHICLE' | 'MONSTER' | 'PSYKER' | 'TERMINATOR' | 'DEEP_STRIKE' | 'GRENADES' | 'FLY' | 'DEADLY_DEMISE_1' | 'DEADLY_DEMISE_D3' | 'DEADLY_DEMISE_D6';

export interface WeaponProfile {
  id: string;
  name: string;
  type: 'RANGED' | 'MELEE';
  rangeInches: number; // 0 for melee
  attacks: DiceExpr;
  skill: number | null; // null for Torrent
  strength: number;
  ap: number;
  damage: DiceExpr;
  countInUnit: number;
  abilities: WeaponAbility[];
  optionGroup?: string;
  notes?: string;
}

export interface UnitStats {
  movement: number;
  toughness: number;
  save: number;
  invuln?: number;
  fnp?: number;
  woundsPerModel: number;
  leadership: number;
  oc: number;
}

export interface FriendlyUnitTemplate {
  id: string;
  name: string;
  points: number;
  modelsCount: number;
  baseMm: number;
  ovalDimsMm?: [number, number]; // e.g. [120, 92] for Lord Discordant
  stats: UnitStats;
  keywords: UnitKeyword[];
  role: string;
  pdfPage: number;
  dossierQuote: string;
  movementNotes: string[];
  tacticalCombos: string[];
  idealStratagems: string[];
  canLeadUnitIds?: string[];
  hasChaosIcon?: boolean;
  hasStabilisationTalons?: boolean;
  specialRules: { name: string; summary: string }[];
  weapons: WeaponProfile[];
  /** Creada al vuelo desde una lista del creador de ejércitos. */
  fromList?: boolean;
  kind?: string; // creador de ejércitos: id de la unidad del simulador de su ficha (para sus reglas especiales)
  ficha?: string; // creador de ejércitos: id de su ficha del catálogo (su foto: public/unidades/<ficha>.jpg)
}

export interface Enhancement {
  id: string;
  name: string;
  points: number;
  targetUnitIds: string[];
  summary: string;
  pdfPage: number;
}

export type StratagemPhaseScope = 'COMMAND' | 'MOVEMENT' | 'SHOOTING' | 'CHARGE' | 'FIGHT' | 'ENEMY_TURN' | 'ANY';

export interface Stratagem {
  id: string;
  name: string;
  cpCost: number;
  phase: StratagemPhaseScope;
  source: 'Renegade Raiders' | 'Básico 11ª Ed.';
  category: string;
  whenText: string;
  summary: string;
  pdfTip: string;
  pdfPage: number;
  effectKey:
    | 'COMMAND_REROLL'
    | 'SCOUR_AND_SEIZE'
    | 'GRENADES'
    | 'REAVERS_HASTE'
    | 'RUINOUS_RAID'
    | 'EPIC_CHALLENGE'
    | 'UNFAILINGLY_OBDURATE'
    | 'OPPORTUNISTIC_RAIDERS'
    | 'WARPCHARGED_ENGINES'
    | 'COUNTER_OFFENSIVE'
    | 'RAPID_INGRESS';
}

export interface BoardPosition {
  x: number; // inches 0..60
  y: number; // inches 0..44
}

export interface ModelBaseInstance {
  id: string;
  side: 'FRIENDLY' | 'ENEMY';
  unitId: string;
  modelIndex: number;
  label: string;
  baseMm: number;
  ovalDimsMm?: [number, number];
  position: BoardPosition;
  turnStartPosition: BoardPosition;
  isLeader: boolean;
  maxWounds: number;
  currentWounds: number;
  destroyed: boolean;
  oc: number;
  roleTag?: string; // e.g. 'Lascannon', 'Champion', 'Warboss'
}

export interface CoherencyStatus {
  unitId: string;
  unitName: string;
  side: 'FRIENDLY' | 'ENEMY';
  livingCount: number;
  requiredNeighbors: number; // 1 for 2-6 models, 2 for 7+ models
  isCoherent: boolean;
  brokenModelIds: string[];
  links: Array<[string, string]>; // pairs of model IDs within 2.0"
  reason?: string;
}

export type LegionaryChampionRanged = 'plasma_pistol' | 'bolt_pistol' | 'boltgun';
export type LegionaryChampionMelee = 'heavy_melee' | 'accursed_weapon' | 'chainsword';
export type LegionarySpecialSlot = 'heavy_melee' | 'lascannon' | 'havoc_autocannon' | 'heavy_bolter' | 'missile_launcher' | 'reaper_chaincannon' | 'meltagun' | 'plasma_gun' | 'flamer' | 'chainsword';
export type LegionaryIconBearerGear = 'plasma_chainsword' | 'bolt_pistol_chainsword' | 'boltgun_ccw';
export type LegionaryTrooperGear = 'chainsword_bolt_pistol' | 'boltgun_ccw';

export type LordSecondaryWeapon = 'magma_cutter' | 'techno_virus_injector';

export type TerminatorHeavySlot = 'reaper_autocannon' | 'heavy_flamer' | 'none';
export type TerminatorRangedOption = 'combi_weapon' | 'combi_bolter';
export type TerminatorMeleeOption = 'power_fist' | 'chainfist' | 'accursed_weapon';

export type HavocChampionRanged = 'plasma_gun' | 'meltagun' | 'flamer' | 'boltgun';
export type HavocChampionMelee = 'power_fist' | 'accursed_weapon' | 'chainsword';
export type HavocHeavyWeapon = 'havoc_lascannon' | 'havoc_autocannon' | 'havoc_heavy_bolter' | 'havoc_missile_launcher' | 'havoc_reaper_chaincannon';

export interface UnitLoadoutConfig {
  // Chaos Icon toggle (Possessed & Legionaries)
  hasChaosIcon?: boolean;

  // Master of Possession firing mode
  mopRiteMode?: 'witchfire' | 'focused';

  // Legionaries (5 models)
  legChampionRanged?: LegionaryChampionRanged;
  legChampionMelee?: LegionaryChampionMelee;
  legSpecialSlot?: LegionarySpecialSlot; // Model #2
  legIconBearerGear?: LegionaryIconBearerGear; // Model #3
  legTrooper4?: LegionaryTrooperGear; // Model #4
  legTrooper5?: LegionaryTrooperGear; // Model #5
  legPlasmaMode?: 'standard' | 'supercharge';
  legMissileMode?: 'krak' | 'frag';

  // Lord Discordant
  ldPrimary?: 'helstalker_autocannon' | 'baleflamer';
  ldSecondary?: LordSecondaryWeapon;

  // Chaos Terminators (5 models)
  termHeavySlot?: TerminatorHeavySlot; // Model #1 ranged (or falls back to termRanged1)
  termRanged?: [TerminatorRangedOption, TerminatorRangedOption, TerminatorRangedOption, TerminatorRangedOption, TerminatorRangedOption];
  termMelee?: [TerminatorMeleeOption, TerminatorMeleeOption, TerminatorMeleeOption, TerminatorMeleeOption, TerminatorMeleeOption];
  termPaired5?: boolean; // Model #5 swaps gun + melee for Paired accursed weapons

  // Havocs (5 models: Champion + 4 Heavy Havocs)
  havocChampRanged?: HavocChampionRanged;
  havocChampMelee?: HavocChampionMelee;
  havocHeavySlots?: [HavocHeavyWeapon, HavocHeavyWeapon, HavocHeavyWeapon, HavocHeavyWeapon];
  havocPlasmaMode?: 'standard' | 'supercharge';
  havocMissileMode?: 'krak' | 'frag';
}

export interface FriendlyBoardUnitState {
  unitId: string;
  attachedToId?: string | null;
  deployed: boolean;
  movedInches: number;
  advanced: boolean;
  advanceBonusInches: number; // rolled 1D6 (+1 Daemonkin or fixed +6 Warpcharged)
  advanceDieRaw: number | null;
  charged: boolean;
  chargeRollTotal: number;
  chargeDice: [number, number] | null;
  fellBack: boolean;
  disembarked: boolean;
  inReserve: boolean;
  deepStrikeArrivedRound: number | null;
  scoutsMoved: boolean;
  usedStratagemThisPhase: boolean;
  warpchargedEnginesActive: boolean;
  reaversHasteActive: boolean;
  opportunisticRaidersActive: boolean;
  unfailinglyObdurateActive: boolean;
  unholyBloodshedUsed: boolean;
  sacrificialDaggerActive: boolean;
  warpArtilleryUsed: boolean;
  warpArtilleryActiveThisPhase: boolean;
  lordPrimaryWeapon: 'helstalker_autocannon' | 'baleflamer';
  obliteratorProfile: 'focused_warp' | 'warp_hail' | 'warp_rupture';
  activeWeaponIds: string[];
  loadout: UnitLoadoutConfig;
  phaseDone: { SCOUT: boolean; COMMAND: boolean; MOVEMENT: boolean; SHOOTING: boolean; CHARGE: boolean; FIGHT: boolean };
}

export interface EnemyUnitInScenario {
  id: string;
  name: string;
  points: number;
  faction: string;
  modelsCount: number;
  baseMm: number;
  ovalDimsMm?: [number, number];
  position: BoardPosition;
  stats: UnitStats;
  keywords: UnitKeyword[];
  leaderProfile?: { name: string; points: number; baseMm: number; stats: UnitStats; keywords: UnitKeyword[]; grantAbility: string };
  specialAbility?: string;
  /** Armas explícitas (datasheets inventados, como los piratas): si están, mandan sobre las deducidas por el nombre. */
  weapons?: { ranged: WeaponProfile[]; melee: WeaponProfile[] };
  /** Viene de una lista del creador de ejércitos: sus perfiles mandan sobre los de 11ª por id. */
  fromList?: boolean;
  kind?: string; // creador de ejércitos: id de la unidad del simulador de su ficha (para sus reglas especiales)
  ficha?: string; // creador de ejércitos: id de su ficha del catálogo (su foto: public/unidades/<ficha>.jpg)
}

export type RuinWallStyle = 'L_TOP_LEFT' | 'L_TOP_RIGHT' | 'L_BOTTOM_LEFT' | 'L_BOTTOM_RIGHT' | 'U_SHAPE' | 'BAR_H' | 'BAR_V' | 'OPEN' | 'CONTAINER';

export interface TerrainZone {
  id: string;
  name: string;
  sizeCategory: '12x6' | '10x5' | '6x4' | '10x3' | '10x10';
  x: number;
  y: number;
  width: number;
  height: number;
  angleDeg?: number;
  losBlocked?: boolean;
  splitDiagonal?: boolean;
  providesCover: boolean;
  wallStyle: RuinWallStyle;
  outline?: BoardPosition[]; // contorno real si la pieza no es rectangular (solo dibujo)
}

export interface ObjectiveMarker {
  id: string;
  label: string;
  x: number;
  y: number;
  radiusInches: number; // 3.79" (40mm marker + 3" control range)
  linkedTerrainId?: string;
  kind?: 'HOME_RED' | 'HOME_BLUE' | 'CENTER' | 'FLANK' | 'DIAMOND';
  /** Número fijo del objetivo en la partida (1, 2, 3…): no cambia aunque se retiren otros. */
  num?: number;
}

export type DeploymentMapType =
  | 'Hammer and Anvil'
  | 'Dawn of War'
  | 'Search and Destroy'
  | 'Crucible of Battle'
  | 'Sweeping Engagement'
  // Cruzada: abordajes y asaltos (asimétricos)
  | 'Carguero Clase Gélida'
  | 'Crucero de Escolta'
  | 'Muelle Orbital'
  | 'Distrito del Diezmo'
  | 'Muralla de la Colmena'
  | 'El Último Bastión';

export interface TrainingScenario {
  id: string;
  number: number;
  title: string;
  faction: string;
  totalEnemyPoints: number;
  deploymentMap: DeploymentMapType;
  difficulty: 'Estándar' | 'Exigente' | 'Blindado' | 'Letal';
  tacticalBrief: string;
  rulesHighlight11th: string;
  recommendedUnitIds: string[];
  terrain: TerrainZone[];
  objectives: ObjectiveMarker[];
  enemies: EnemyUnitInScenario[];
}

export interface EnemyRuntimeState {
  unitId: string;
  spiritThiefMarked: boolean;
  deployed: boolean;
  inReserve: boolean;
  hasDeepStrike: boolean;
  advancedThisTurn: boolean;
  chargedThisTurn: boolean;
  foughtThisPhase: boolean;
}

export type BoardVisualEventType = 'MOVE' | 'DEEP_STRIKE' | 'SHOOT' | 'CHARGE' | 'MELEE';

export interface BoardVisualEvent {
  id: string;
  type: BoardVisualEventType;
  side: 'FRIENDLY' | 'ENEMY';
  from: BoardPosition;
  to: BoardPosition;
  label: string;
  success?: boolean;
}

export interface EnemyAttackResolution {
  enemyUnitId: string;
  enemyName: string;
  targetFriendlyUnitId: string;
  targetFriendlyName: string;
  phase: 'SHOOTING' | 'FIGHT';
  hitRolls: DieOutcome[];
  woundRolls: DieOutcome[];
  saveRolls: DieOutcome[];
  unfailinglyObdurateApplied: boolean;
  totalWoundsInflicted: number;
  friendlyModelsDestroyed: number;
  summaryLine: string;
}

export type AiTurnPhaseStep = 'AI_COMMAND' | 'AI_MOVEMENT' | 'AI_SHOOTING' | 'AI_CHARGE' | 'AI_FIGHT' | 'AI_DONE';

export type CombatStep = 'SETUP' | 'DARK_PACT' | 'HIT_ROLLS' | 'WOUND_ROLLS' | 'SAVE_ROLLS' | 'DAMAGE_APPLIED';

export interface DieOutcome {
  id: string;
  raw: number;
  modified: number;
  needed: number;
  isCrit: boolean;
  isSuccess: boolean;
  rerolled?: boolean;
  previousRaw?: number;
  tag?: string;
  weaponName: string;
  isPrecision?: boolean;
  isDevastating?: boolean;
  damageExpr: DiceExpr;
  ap: number;
  ignoreCover?: boolean;
  targetObjectiveApBonus?: boolean;
}

export interface ExplanatoryRuleNote {
  title: string;
  source: string;
  effect: string;
  appliesToStep: 'GENERAL' | 'DARK_PACT' | 'HIT_ROLLS' | 'WOUND_ROLLS' | 'SAVE_ROLLS';
}

export interface ActiveCombatResolution {
  attackerUnitId: string;
  targetEnemyId: string;
  phase: 'SHOOTING' | 'FIGHT';
  step: CombatStep;
  darkPact: DarkPactChoice;
  darkPactPassed: boolean | null;
  darkPactRoll: [number, number] | null;
  darkPactMortalWounds: number;
  stratagemUsed: string | null;
  distanceInches: number;
  inHalfRange: boolean;
  targetOnObjective: boolean;
  targetInCover: boolean;
  hitRolls: DieOutcome[];
  autoHitsCount: number;
  sustainedBonusHits: number;
  lethalAutoWounds: number;
  woundRolls: DieOutcome[];
  devastatingMortalWounds: number;
  saveRolls: DieOutcome[];
  fnpRolls: DieOutcome[];
  hazardousRolls: DieOutcome[];
  hazardousMortals: number;
  corruptMachineSpiritsMortals: number;
  grenadesMortals: number;
  trophyTakerCpGained: boolean;
  totalDamageInflicted: number;
  totalWoundsLost: number;
  modelsDestroyed: number;
  leaderDestroyed: boolean;
  expectedWounds: number;
  expectedKills: number;
  ruleNotes: ExplanatoryRuleNote[];
  logLines: string[];
}

export interface SimulationHistoryEntry {
  id: string;
  timestamp: string;
  battleRound: number;
  activeTurnSide: 'ANARCHIST_WIND' | 'ENEMY';
  scenarioId: string;
  scenarioTitle: string;
  enemyFaction: string;
  formationName: string;
  attackerName: string;
  targetName: string;
  phase: 'SHOOTING' | 'FIGHT';
  darkPact: DarkPactChoice;
  stratagemUsed: string | null;
  enhancementId: string;
  distanceInches: number;
  totalWoundsDealt: number;
  expectedWounds: number;
  modelsDestroyed: number;
  mortalWoundsDealt: number;
  attackerPoints: number;
  cpSpent: number;
  efficiencyPer100Pts: number;
}

export interface FormationPreset {
  id: string;
  name: string;
  description: string;
  positions: Record<string, { x: number; y: number; inReserve?: boolean; movedInches?: number; advanced?: boolean }>;
}

export interface MovementAlert {
  id: string;
  severity: 'info' | 'warning' | 'boost';
  title: string;
  detail: string;
  pdfRef: string;
}

export interface StratagemSuggestion {
  stratagem: Stratagem;
  reason: string;
  priority: 'ALTA' | 'MEDIA';
  canActivateNow: boolean;
  disabledReason?: string;
}
