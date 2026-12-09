import {
  FriendlyBoardUnitState,
  FriendlyUnitTemplate,
  HavocChampionMelee,
  HavocChampionRanged,
  HavocHeavyWeapon,
  LegionaryChampionMelee,
  LegionaryChampionRanged,
  LegionaryIconBearerGear,
  LegionarySpecialSlot,
  LegionaryTrooperGear,
  LordSecondaryWeapon,
  TerminatorHeavySlot,
  TerminatorMeleeOption,
  TerminatorRangedOption,
  UnitLoadoutConfig,
  WeaponProfile,
} from '../types/warhammer';
import { ANARCHIST_WIND_UNITS } from './anarchistWindArmy';
import { L } from '../i18n';

// ---------- OPTION CATALOGS (UI LABELS & METADATA) ----------

export const LEGIONARY_CHAMP_RANGED_OPTIONS: Array<{
  value: LegionaryChampionRanged;
  label: string;
}> = [
  { value: 'plasma_pistol', label: 'Plasma pistol (PDF)' },
  { value: 'bolt_pistol', label: 'Bolt pistol' },
  { value: 'boltgun', label: 'Boltgun (24")' },
];

export const LEGIONARY_CHAMP_MELEE_OPTIONS: Array<{
  value: LegionaryChampionMelee;
  label: string;
}> = [
  { value: 'heavy_melee', label: 'Heavy melee weapon (PDF)' },
  { value: 'accursed_weapon', label: 'Accursed weapon' },
  { value: 'chainsword', label: 'Astartes chainsword' },
];

export const LEGIONARY_SPECIAL_SLOT_OPTIONS: Array<{
  value: LegionarySpecialSlot;
  label: string;
}> = [
  { value: 'heavy_melee', label: 'Heavy melee weapon (PDF)' },
  { value: 'lascannon', label: 'Lascannon (48" F12)' },
  { value: 'havoc_autocannon', label: 'Havoc autocannon (48" F9)' },
  { value: 'heavy_bolter', label: 'Heavy bolter (36" Sust.1)' },
  { value: 'missile_launcher', label: 'Missile launcher (Krak/Frag)' },
  { value: 'reaper_chaincannon', label: 'Reaper chaincannon (24" A8)' },
  { value: 'meltagun', label: 'Meltagun (12" Melta 2)' },
  { value: 'plasma_gun', label: 'Plasma gun (24" RF1)' },
  { value: 'flamer', label: 'Flamer (12" Torrent)' },
  { value: 'chainsword', label: 'Astartes chainsword' },
];

export const LEGIONARY_ICON_GEAR_OPTIONS: Array<{
  value: LegionaryIconBearerGear;
  label: string;
}> = [
  { value: 'plasma_chainsword', label: 'Plasma pistol + Chainsword (PDF)' },
  { value: 'bolt_pistol_chainsword', label: 'Bolt pistol + Chainsword' },
  { value: 'boltgun_ccw', label: L('Boltgun + Arma combate', 'Boltgun + Close combat weapon') },
];

export const LEGIONARY_TROOPER_OPTIONS: Array<{
  value: LegionaryTrooperGear;
  label: string;
}> = [
  { value: 'chainsword_bolt_pistol', label: 'Chainsword + Bolt pistol (PDF)' },
  { value: 'boltgun_ccw', label: L('Boltgun + Arma combate', 'Boltgun + Close combat weapon') },
];

export const LORD_SECONDARY_OPTIONS: Array<{
  value: LordSecondaryWeapon;
  label: string;
}> = [
  { value: 'magma_cutter', label: L('Magma cutter (Disparo 6" Melta 2 · PDF)', 'Magma cutter (6" shooting Melta 2 · PDF)') },
  { value: 'techno_virus_injector', label: 'Techno-virus injector (CaC Anti-Vehicle 2+)' },
];

export const TERMINATOR_HEAVY_OPTIONS: Array<{
  value: TerminatorHeavySlot;
  label: string;
}> = [
  { value: 'reaper_autocannon', label: 'Reaper autocannon (PDF)' },
  { value: 'heavy_flamer', label: 'Heavy flamer (Torrent)' },
  { value: 'none', label: L('Sin arma pesada (Combi normal)', 'No heavy weapon (standard Combi)') },
];

export const TERMINATOR_RANGED_OPTIONS: Array<{
  value: TerminatorRangedOption;
  label: string;
}> = [
  { value: 'combi_weapon', label: 'Combi-weapon (PDF · Anti-Inf 4+)' },
  { value: 'combi_bolter', label: 'Combi-bolter (RF2 F4)' },
];

export const TERMINATOR_MELEE_OPTIONS: Array<{
  value: TerminatorMeleeOption;
  label: string;
}> = [
  { value: 'power_fist', label: 'Power fist (F8 FP-2 D2)' },
  { value: 'chainfist', label: 'Chainfist (Anti-Vehicle 3+)' },
  { value: 'accursed_weapon', label: 'Accursed weapon (A4 F5)' },
];

export const HAVOC_CHAMP_RANGED_OPTIONS: Array<{
  value: HavocChampionRanged;
  label: string;
}> = [
  { value: 'plasma_gun', label: 'Plasma gun (PDF)' },
  { value: 'meltagun', label: 'Meltagun (12" Melta 2)' },
  { value: 'flamer', label: 'Flamer (12" Torrent)' },
  { value: 'boltgun', label: 'Boltgun (24")' },
];

export const HAVOC_CHAMP_MELEE_OPTIONS: Array<{
  value: HavocChampionMelee;
  label: string;
}> = [
  { value: 'power_fist', label: 'Power fist (PDF · F8)' },
  { value: 'accursed_weapon', label: 'Accursed weapon (A4 F5)' },
  { value: 'chainsword', label: 'Astartes chainsword (A4 F4)' },
];

export const HAVOC_HEAVY_WEAPON_OPTIONS: Array<{
  value: HavocHeavyWeapon;
  label: string;
}> = [
  { value: 'havoc_lascannon', label: 'Havoc lascannon (48" F12 D6+1)' },
  { value: 'havoc_autocannon', label: 'Havoc autocannon (48" A2 F9 D3)' },
  { value: 'havoc_heavy_bolter', label: 'Havoc heavy bolter (36" A3 Sust.1)' },
  { value: 'havoc_missile_launcher', label: 'Havoc missile launcher (Krak/Frag)' },
  { value: 'havoc_reaper_chaincannon', label: 'Reaper chaincannon (24" A8 F5)' },
];

// ---------- DEFAULT LOADOUTS (EXACT PDF "EQUIPO ÓPTIMO") ----------

export function buildDefaultLoadout(unitId: string): UnitLoadoutConfig {
  switch (unitId) {
    case 'master_of_possession':
      return {
        mopRiteMode: 'focused',
      };
    case 'possessed':
      return {
        hasChaosIcon: true,
      };
    case 'legionaries':
      return {
        hasChaosIcon: true,
        legChampionRanged: 'plasma_pistol',
        legChampionMelee: 'heavy_melee',
        legSpecialSlot: 'heavy_melee',
        legIconBearerGear: 'plasma_chainsword',
        legTrooper4: 'chainsword_bolt_pistol',
        legTrooper5: 'chainsword_bolt_pistol',
        legPlasmaMode: 'supercharge',
        legMissileMode: 'krak',
      };
    case 'lord_discordant':
      return {
        ldPrimary: 'helstalker_autocannon',
        ldSecondary: 'magma_cutter',
      };
    case 'chaos_terminators':
      return {
        termHeavySlot: 'reaper_autocannon',
        termRanged: [
          'combi_weapon',
          'combi_weapon',
          'combi_weapon',
          'combi_weapon',
          'combi_weapon',
        ],
        termMelee: [
          'power_fist',
          'chainfist',
          'power_fist',
          'power_fist',
          'power_fist',
        ],
        termPaired5: false,
      };
    case 'havocs':
      return {
        havocChampRanged: 'plasma_gun',
        havocChampMelee: 'power_fist',
        havocHeavySlots: [
          'havoc_lascannon',
          'havoc_lascannon',
          'havoc_autocannon',
          'havoc_autocannon',
        ],
        havocPlasmaMode: 'supercharge',
        havocMissileMode: 'krak',
      };
    default:
      return {};
  }
}

// ---------- WEAPON PROFILES CATALOG ----------

const BASE_WEAPONS: Record<string, Omit<WeaponProfile, 'countInUnit'>> = {
  // Legionaries
  leg_bolt_pistol: {
    id: 'leg_bolt_pistol',
    name: 'Bolt pistol',
    type: 'RANGED',
    rangeInches: 12,
    attacks: 1,
    skill: 3,
    strength: 4,
    ap: 0,
    damage: 1,
    abilities: ['CLOSE_QUARTERS', 'ASSAULT'],
  },
  leg_boltgun: {
    id: 'leg_boltgun',
    name: 'Boltgun',
    type: 'RANGED',
    rangeInches: 24,
    attacks: 2,
    skill: 3,
    strength: 4,
    ap: 0,
    damage: 1,
    abilities: ['ASSAULT'],
  },
  leg_plasma_pistol_std: {
    id: 'leg_plasma_pistol_std',
    name: L('Plasma pistol (Estándar)', 'Plasma pistol (Standard)'),
    type: 'RANGED',
    rangeInches: 12,
    attacks: 1,
    skill: 3,
    strength: 7,
    ap: -2,
    damage: 1,
    abilities: ['CLOSE_QUARTERS', 'ASSAULT'],
  },
  leg_plasma_pistol_super: {
    id: 'leg_plasma_pistol_super',
    name: 'Plasma pistol (Sobrecarga)',
    type: 'RANGED',
    rangeInches: 12,
    attacks: 1,
    skill: 3,
    strength: 8,
    ap: -3,
    damage: 2,
    abilities: ['HAZARDOUS', 'CLOSE_QUARTERS', 'ASSAULT'],
  },
  leg_heavy_melee: {
    id: 'leg_heavy_melee',
    name: 'Heavy melee weapon',
    type: 'MELEE',
    rangeInches: 0,
    attacks: 3,
    skill: 3,
    strength: 8,
    ap: -2,
    damage: 2,
    abilities: [],
  },
  leg_accursed: {
    id: 'leg_accursed',
    name: 'Accursed weapon',
    type: 'MELEE',
    rangeInches: 0,
    attacks: 4,
    skill: 3,
    strength: 5,
    ap: -2,
    damage: 1,
    abilities: [],
  },
  leg_chainsword: {
    id: 'leg_chainsword',
    name: 'Astartes chainsword',
    type: 'MELEE',
    rangeInches: 0,
    attacks: 4,
    skill: 3,
    strength: 4,
    ap: -1,
    damage: 1,
    abilities: [],
  },
  leg_ccw: {
    id: 'leg_ccw',
    name: 'Close combat weapon',
    type: 'MELEE',
    rangeInches: 0,
    attacks: 3,
    skill: 3,
    strength: 4,
    ap: 0,
    damage: 1,
    abilities: [],
  },
  leg_lascannon: {
    id: 'leg_lascannon',
    name: 'Lascannon',
    type: 'RANGED',
    rangeInches: 48,
    attacks: 1,
    skill: 4,
    strength: 12,
    ap: -3,
    damage: 'D6+1',
    abilities: ['HEAVY', 'ASSAULT'],
  },
  leg_autocannon: {
    id: 'leg_autocannon',
    name: 'Havoc autocannon',
    type: 'RANGED',
    rangeInches: 48,
    attacks: 2,
    skill: 4,
    strength: 9,
    ap: -1,
    damage: 3,
    abilities: ['HEAVY', 'ASSAULT'],
  },
  leg_heavy_bolter: {
    id: 'leg_heavy_bolter',
    name: 'Heavy bolter',
    type: 'RANGED',
    rangeInches: 36,
    attacks: 3,
    skill: 4,
    strength: 5,
    ap: -1,
    damage: 2,
    abilities: ['HEAVY', 'SUSTAINED_HITS_1', 'ASSAULT'],
  },
  leg_missile_krak: {
    id: 'leg_missile_krak',
    name: 'Missile launcher (Krak)',
    type: 'RANGED',
    rangeInches: 48,
    attacks: 1,
    skill: 4,
    strength: 9,
    ap: -2,
    damage: 'D6',
    abilities: ['HEAVY', 'ASSAULT'],
  },
  leg_missile_frag: {
    id: 'leg_missile_frag',
    name: 'Missile launcher (Frag)',
    type: 'RANGED',
    rangeInches: 48,
    attacks: 'D6',
    skill: 4,
    strength: 4,
    ap: 0,
    damage: 1,
    abilities: ['BLAST', 'HEAVY', 'ASSAULT'],
  },
  leg_chaincannon: {
    id: 'leg_chaincannon',
    name: 'Reaper chaincannon',
    type: 'RANGED',
    rangeInches: 24,
    attacks: 8,
    skill: 4,
    strength: 5,
    ap: 0,
    damage: 1,
    abilities: ['HEAVY', 'ASSAULT'],
  },
  leg_meltagun: {
    id: 'leg_meltagun',
    name: 'Meltagun',
    type: 'RANGED',
    rangeInches: 12,
    attacks: 1,
    skill: 3,
    strength: 9,
    ap: -4,
    damage: 'D6',
    abilities: ['MELTA_2', 'ASSAULT'],
  },
  leg_plasma_gun_std: {
    id: 'leg_plasma_gun_std',
    name: L('Plasma gun (Estándar)', 'Plasma gun (Standard)'),
    type: 'RANGED',
    rangeInches: 24,
    attacks: 1,
    skill: 3,
    strength: 7,
    ap: -2,
    damage: 1,
    abilities: ['RAPID_FIRE_1', 'ASSAULT'],
  },
  leg_plasma_gun_super: {
    id: 'leg_plasma_gun_super',
    name: 'Plasma gun (Sobrecarga)',
    type: 'RANGED',
    rangeInches: 24,
    attacks: 1,
    skill: 3,
    strength: 8,
    ap: -3,
    damage: 2,
    abilities: ['HAZARDOUS', 'RAPID_FIRE_1', 'ASSAULT'],
  },
  leg_flamer: {
    id: 'leg_flamer',
    name: 'Flamer',
    type: 'RANGED',
    rangeInches: 12,
    attacks: 'D6',
    skill: null,
    strength: 4,
    ap: 0,
    damage: 1,
    abilities: ['IGNORES_COVER', 'TORRENT', 'ASSAULT'],
  },

  // Chaos Terminators
  term_combi_weapon: {
    id: 'term_combi_weapon',
    name: 'Combi-weapon',
    type: 'RANGED',
    rangeInches: 24,
    attacks: 1,
    skill: 4,
    strength: 4,
    ap: 0,
    damage: 1,
    abilities: ['ANTI_INFANTRY_4', 'DEVASTATING_WOUNDS', 'RAPID_FIRE_1', 'ASSAULT'],
  },
  term_combi_bolter: {
    id: 'term_combi_bolter',
    name: 'Combi-bolter',
    type: 'RANGED',
    rangeInches: 24,
    attacks: 2,
    skill: 3,
    strength: 4,
    ap: 0,
    damage: 1,
    abilities: ['RAPID_FIRE_2', 'ASSAULT'],
  },
  term_reaper: {
    id: 'term_reaper',
    name: 'Reaper autocannon',
    type: 'RANGED',
    rangeInches: 36,
    attacks: 4,
    skill: 3,
    strength: 7,
    ap: -1,
    damage: 1,
    abilities: ['DEVASTATING_WOUNDS', 'SUSTAINED_HITS_1', 'ASSAULT'],
  },
  term_heavy_flamer: {
    id: 'term_heavy_flamer',
    name: 'Heavy flamer',
    type: 'RANGED',
    rangeInches: 12,
    attacks: 'D6',
    skill: null,
    strength: 5,
    ap: -1,
    damage: 1,
    abilities: ['IGNORES_COVER', 'TORRENT', 'ASSAULT'],
  },
  term_power_fist: {
    id: 'term_power_fist',
    name: 'Power fist',
    type: 'MELEE',
    rangeInches: 0,
    attacks: 3,
    skill: 3,
    strength: 8,
    ap: -2,
    damage: 2,
    abilities: [],
  },
  term_chainfist: {
    id: 'term_chainfist',
    name: 'Chainfist',
    type: 'MELEE',
    rangeInches: 0,
    attacks: 3,
    skill: 4,
    strength: 8,
    ap: -2,
    damage: 2,
    abilities: ['ANTI_VEHICLE_3'],
  },
  term_accursed: {
    id: 'term_accursed',
    name: 'Accursed weapon',
    type: 'MELEE',
    rangeInches: 0,
    attacks: 4,
    skill: 3,
    strength: 5,
    ap: -2,
    damage: 1,
    abilities: [],
  },
  term_paired_accursed: {
    id: 'term_paired_accursed',
    name: 'Paired accursed weapons',
    type: 'MELEE',
    rangeInches: 0,
    attacks: 5,
    skill: 3,
    strength: 5,
    ap: -2,
    damage: 1,
    abilities: ['TWIN_LINKED'],
  },

  // Havocs (all Ranged gain IGNORES_HIT_MODS from Stabilisation Talons + ASSAULT from Total Mobility)
  havoc_plasma_std: {
    id: 'havoc_plasma_std',
    name: L('Plasma gun Campeón (Estándar)', 'Champion\'s plasma gun (Standard)'),
    type: 'RANGED',
    rangeInches: 24,
    attacks: 1,
    skill: 3,
    strength: 7,
    ap: -2,
    damage: 1,
    abilities: ['RAPID_FIRE_1', 'IGNORES_HIT_MODS', 'ASSAULT'],
  },
  havoc_plasma_super: {
    id: 'havoc_plasma_super',
    name: L('Plasma gun Campeón (Sobrecarga)', 'Champion\'s plasma gun (Supercharge)'),
    type: 'RANGED',
    rangeInches: 24,
    attacks: 1,
    skill: 3,
    strength: 8,
    ap: -3,
    damage: 2,
    abilities: ['HAZARDOUS', 'RAPID_FIRE_1', 'IGNORES_HIT_MODS', 'ASSAULT'],
  },
  havoc_meltagun: {
    id: 'havoc_meltagun',
    name: L('Meltagun Campeón', 'Champion\'s meltagun'),
    type: 'RANGED',
    rangeInches: 12,
    attacks: 1,
    skill: 3,
    strength: 9,
    ap: -4,
    damage: 'D6',
    abilities: ['MELTA_2', 'IGNORES_HIT_MODS', 'ASSAULT'],
  },
  havoc_flamer: {
    id: 'havoc_flamer',
    name: L('Flamer Campeón', 'Champion\'s flamer'),
    type: 'RANGED',
    rangeInches: 12,
    attacks: 'D6',
    skill: null,
    strength: 4,
    ap: 0,
    damage: 1,
    abilities: ['IGNORES_COVER', 'TORRENT', 'IGNORES_HIT_MODS', 'ASSAULT'],
  },
  havoc_boltgun: {
    id: 'havoc_boltgun',
    name: L('Boltgun Campeón', 'Champion\'s boltgun'),
    type: 'RANGED',
    rangeInches: 24,
    attacks: 2,
    skill: 3,
    strength: 4,
    ap: 0,
    damage: 1,
    abilities: ['IGNORES_HIT_MODS', 'ASSAULT'],
  },
  havoc_power_fist: {
    id: 'havoc_power_fist',
    name: L('Power fist (Campeón)', 'Power fist (Champion)'),
    type: 'MELEE',
    rangeInches: 0,
    attacks: 3,
    skill: 3,
    strength: 8,
    ap: -2,
    damage: 2,
    abilities: [],
  },
  havoc_accursed: {
    id: 'havoc_accursed',
    name: L('Accursed weapon (Campeón)', 'Accursed weapon (Champion)'),
    type: 'MELEE',
    rangeInches: 0,
    attacks: 4,
    skill: 3,
    strength: 5,
    ap: -2,
    damage: 1,
    abilities: [],
  },
  havoc_chainsword: {
    id: 'havoc_chainsword',
    name: L('Astartes chainsword (Campeón)', 'Astartes chainsword (Champion)'),
    type: 'MELEE',
    rangeInches: 0,
    attacks: 4,
    skill: 3,
    strength: 4,
    ap: -1,
    damage: 1,
    abilities: [],
  },
  havoc_lascannon: {
    id: 'havoc_lascannon',
    name: 'Havoc lascannon',
    type: 'RANGED',
    rangeInches: 48,
    attacks: 1,
    skill: 3,
    strength: 12,
    ap: -3,
    damage: 'D6+1',
    abilities: ['IGNORES_HIT_MODS', 'ASSAULT'],
  },
  havoc_autocannon: {
    id: 'havoc_autocannon',
    name: 'Havoc autocannon',
    type: 'RANGED',
    rangeInches: 48,
    attacks: 2,
    skill: 3,
    strength: 9,
    ap: -1,
    damage: 3,
    abilities: ['IGNORES_HIT_MODS', 'ASSAULT'],
  },
  havoc_heavy_bolter: {
    id: 'havoc_heavy_bolter',
    name: 'Havoc heavy bolter',
    type: 'RANGED',
    rangeInches: 36,
    attacks: 3,
    skill: 3,
    strength: 5,
    ap: -1,
    damage: 2,
    abilities: ['SUSTAINED_HITS_1', 'IGNORES_HIT_MODS', 'ASSAULT'],
  },
  havoc_missile_krak: {
    id: 'havoc_missile_krak',
    name: 'Havoc missile launcher (Krak)',
    type: 'RANGED',
    rangeInches: 48,
    attacks: 1,
    skill: 3,
    strength: 9,
    ap: -2,
    damage: 'D6',
    abilities: ['IGNORES_HIT_MODS', 'ASSAULT'],
  },
  havoc_missile_frag: {
    id: 'havoc_missile_frag',
    name: 'Havoc missile launcher (Frag)',
    type: 'RANGED',
    rangeInches: 48,
    attacks: 'D6',
    skill: 3,
    strength: 4,
    ap: 0,
    damage: 1,
    abilities: ['BLAST', 'IGNORES_HIT_MODS', 'ASSAULT'],
  },
  havoc_reaper_chaincannon: {
    id: 'havoc_reaper_chaincannon',
    name: 'Havoc reaper chaincannon',
    type: 'RANGED',
    rangeInches: 24,
    attacks: 8,
    skill: 3,
    strength: 5,
    ap: 0,
    damage: 1,
    abilities: ['IGNORES_HIT_MODS', 'ASSAULT'],
  },
  havoc_ccw: {
    id: 'havoc_ccw',
    name: 'Close combat weapon',
    type: 'MELEE',
    rangeInches: 0,
    attacks: 3,
    skill: 3,
    strength: 4,
    ap: 0,
    damage: 1,
    abilities: [],
  },
};

function mergeWeaponIds(ids: string[]): WeaponProfile[] {
  const map = new Map<string, { base: Omit<WeaponProfile, 'countInUnit'>; count: number }>();
  for (const id of ids) {
    const base = BASE_WEAPONS[id];
    if (!base) continue;
    const prev = map.get(id);
    if (prev) prev.count += 1;
    else map.set(id, { base, count: 1 });
  }
  return Array.from(map.values()).map(({ base, count }) => ({
    ...base,
    name: count > 1 ? `${base.name} (×${count})` : base.name,
    countInUnit: count,
  }));
}

export function getEffectiveLoadout(
  unitId: string,
  state?: FriendlyBoardUnitState | null
): UnitLoadoutConfig {
  const defaults = buildDefaultLoadout(unitId);
  if (!state) return defaults;
  const merged: UnitLoadoutConfig = {
    ...defaults,
    ...(state.loadout ?? {}),
  };

  // Keep backwards compatibility with top-level state flags if changed directly
  if (unitId === 'lord_discordant' && !state.loadout?.ldPrimary && state.lordPrimaryWeapon) {
    merged.ldPrimary = state.lordPrimaryWeapon;
  }
  if (unitId === 'legionaries' && !state.loadout?.legPlasmaMode && state.activeWeaponIds?.length) {
    if (state.activeWeaponIds.includes('leg_plasma_std')) merged.legPlasmaMode = 'standard';
  }
  if (
    unitId === 'master_of_possession' &&
    !state.loadout?.mopRiteMode &&
    state.activeWeaponIds?.length
  ) {
    if (state.activeWeaponIds.includes('mop_rite_witchfire')) merged.mopRiteMode = 'witchfire';
  }
  return merged;
}

export function hasActiveChaosIcon(
  unit: FriendlyUnitTemplate,
  state?: FriendlyBoardUnitState | null,
  attachedLeader?: FriendlyUnitTemplate | null,
  attachedLeaderState?: FriendlyBoardUnitState | null
): boolean {
  const mainHasIcon =
    state?.loadout?.hasChaosIcon !== undefined
      ? state.loadout.hasChaosIcon
      : Boolean(unit.hasChaosIcon);
  const leaderHasIcon = attachedLeader
    ? attachedLeaderState?.loadout?.hasChaosIcon !== undefined
      ? attachedLeaderState.loadout.hasChaosIcon
      : Boolean(attachedLeader.hasChaosIcon)
    : false;
  return mainHasIcon || leaderHasIcon;
}

// ---------- MODEL-BY-MODEL RESOLVER ----------

export interface ModelEquipmentRow {
  modelIndex: number;
  slotTitle: string;
  summary: string;
  roleTag?: string;
  weaponIds: string[];
}

export function getUnitModelEquipmentBreakdown(
  unitId: string,
  state?: FriendlyBoardUnitState | null
): ModelEquipmentRow[] {
  const cfg = getEffectiveLoadout(unitId, state);

  if (unitId === 'legionaries') {
    const plasmaKey =
      cfg.legPlasmaMode === 'standard' ? 'leg_plasma_pistol_std' : 'leg_plasma_pistol_super';
    const plasmaGunKey =
      cfg.legPlasmaMode === 'standard' ? 'leg_plasma_gun_std' : 'leg_plasma_gun_super';
    const missileKey =
      cfg.legMissileMode === 'frag' ? 'leg_missile_frag' : 'leg_missile_krak';

    // Model 0: Champion
    const champRanged = cfg.legChampionRanged ?? 'plasma_pistol';
    const champMelee = cfg.legChampionMelee ?? 'heavy_melee';
    const m0Ids = [
      champRanged === 'plasma_pistol'
        ? plasmaKey
        : champRanged === 'boltgun'
          ? 'leg_boltgun'
          : 'leg_bolt_pistol',
      champMelee === 'heavy_melee'
        ? 'leg_heavy_melee'
        : champMelee === 'accursed_weapon'
          ? 'leg_accursed'
          : 'leg_chainsword',
    ];
    const m0Summary = `${
      champRanged === 'plasma_pistol'
        ? 'Plasma pistol'
        : champRanged === 'boltgun'
          ? 'Boltgun'
          : 'Bolt pistol'
    } + ${
      champMelee === 'heavy_melee'
        ? 'Heavy melee weapon'
        : champMelee === 'accursed_weapon'
          ? 'Accursed weapon'
          : 'Astartes chainsword'
    }`;

    // Model 1: Especialista / Pesada
    const spec = cfg.legSpecialSlot ?? 'heavy_melee';
    const specMap: Record<
      LegionarySpecialSlot,
      { ids: string[]; label: string; tag?: string }
    > = {
      heavy_melee: {
        ids: ['leg_bolt_pistol', 'leg_heavy_melee'],
        label: 'Heavy melee weapon + Bolt pistol',
        tag: 'Pes.',
      },
      lascannon: {
        ids: ['leg_bolt_pistol', 'leg_lascannon', 'leg_ccw'],
        label: 'Lascannon + Bolt pistol',
        tag: 'Las',
      },
      havoc_autocannon: {
        ids: ['leg_bolt_pistol', 'leg_autocannon', 'leg_ccw'],
        label: 'Havoc autocannon + Bolt pistol',
        tag: 'Auto',
      },
      heavy_bolter: {
        ids: ['leg_bolt_pistol', 'leg_heavy_bolter', 'leg_ccw'],
        label: 'Heavy bolter + Bolt pistol',
        tag: 'HB',
      },
      missile_launcher: {
        ids: ['leg_bolt_pistol', missileKey, 'leg_ccw'],
        label: 'Missile launcher + Bolt pistol',
        tag: 'Msl',
      },
      reaper_chaincannon: {
        ids: ['leg_bolt_pistol', 'leg_chaincannon', 'leg_ccw'],
        label: 'Reaper chaincannon + Bolt pistol',
        tag: 'ChC',
      },
      meltagun: {
        ids: ['leg_bolt_pistol', 'leg_meltagun', 'leg_ccw'],
        label: 'Meltagun + Bolt pistol',
        tag: 'Mlt',
      },
      plasma_gun: {
        ids: ['leg_bolt_pistol', plasmaGunKey, 'leg_ccw'],
        label: 'Plasma gun + Bolt pistol',
        tag: 'Pls',
      },
      flamer: {
        ids: ['leg_bolt_pistol', 'leg_flamer', 'leg_ccw'],
        label: 'Flamer + Bolt pistol',
        tag: 'Flm',
      },
      chainsword: {
        ids: ['leg_bolt_pistol', 'leg_chainsword'],
        label: 'Astartes chainsword + Bolt pistol',
        tag: undefined,
      },
    };
    const specData = specMap[spec];

    // Model 2: Icon Bearer
    const iconGear = cfg.legIconBearerGear ?? 'plasma_chainsword';
    const hasIcon = cfg.hasChaosIcon ?? true;
    const m2Ids =
      iconGear === 'plasma_chainsword'
        ? [plasmaKey, 'leg_chainsword']
        : iconGear === 'bolt_pistol_chainsword'
          ? ['leg_bolt_pistol', 'leg_chainsword']
          : ['leg_boltgun', 'leg_ccw'];
    const m2Summary = `${
      iconGear === 'plasma_chainsword'
        ? 'Plasma pistol + Chainsword'
        : iconGear === 'bolt_pistol_chainsword'
          ? 'Bolt pistol + Chainsword'
          : L('Boltgun + Arma combate', 'Boltgun + Close combat weapon')
    }${hasIcon ? ' + Chaos Icon' : ''}`;

    // Models 3 & 4: Troopers
    const makeTrooper = (gear: LegionaryTrooperGear, idx: number): ModelEquipmentRow => ({
      modelIndex: idx,
      slotTitle: `Legionario #${idx + 1}`,
      summary:
        gear === 'boltgun_ccw'
          ? L('Boltgun + Arma combate', 'Boltgun + Close combat weapon')
          : 'Astartes chainsword + Bolt pistol',
      roleTag: gear === 'boltgun_ccw' ? 'Bol' : undefined,
      weaponIds:
        gear === 'boltgun_ccw'
          ? ['leg_boltgun', 'leg_ccw']
          : ['leg_bolt_pistol', 'leg_chainsword'],
    });

    return [
      {
        modelIndex: 0,
        slotTitle: 'Aspiring Champion (#1)',
        summary: m0Summary,
        roleTag: 'Camp.',
        weaponIds: m0Ids,
      },
      {
        modelIndex: 1,
        slotTitle: 'Especialista (#2)',
        summary: specData.label,
        roleTag: specData.tag,
        weaponIds: specData.ids,
      },
      {
        modelIndex: 2,
        slotTitle: 'Portador Icono (#3)',
        summary: m2Summary,
        roleTag: hasIcon
          ? 'Icon'
          : iconGear === 'plasma_chainsword'
            ? 'Pls'
            : undefined,
        weaponIds: m2Ids,
      },
      makeTrooper(cfg.legTrooper4 ?? 'chainsword_bolt_pistol', 3),
      makeTrooper(cfg.legTrooper5 ?? 'chainsword_bolt_pistol', 4),
    ];
  }

  if (unitId === 'chaos_terminators') {
    const heavy = cfg.termHeavySlot ?? 'reaper_autocannon';
    const rangedArr = cfg.termRanged ?? [
      'combi_weapon',
      'combi_weapon',
      'combi_weapon',
      'combi_weapon',
      'combi_weapon',
    ];
    const meleeArr = cfg.termMelee ?? [
      'power_fist',
      'chainfist',
      'power_fist',
      'power_fist',
      'power_fist',
    ];
    const paired5 = Boolean(cfg.termPaired5);

    const meleeId = (m: TerminatorMeleeOption) =>
      m === 'chainfist'
        ? 'term_chainfist'
        : m === 'accursed_weapon'
          ? 'term_accursed'
          : 'term_power_fist';
    const meleeLabel = (m: TerminatorMeleeOption) =>
      m === 'chainfist'
        ? 'Chainfist'
        : m === 'accursed_weapon'
          ? 'Accursed weapon'
          : 'Power fist';
    const rangedId = (r: TerminatorRangedOption) =>
      r === 'combi_bolter' ? 'term_combi_bolter' : 'term_combi_weapon';
    const rangedLabel = (r: TerminatorRangedOption) =>
      r === 'combi_bolter' ? 'Combi-bolter' : 'Combi-weapon';

    return [0, 1, 2, 3, 4].map((idx) => {
      if (idx === 4 && paired5) {
        return {
          modelIndex: 4,
          slotTitle: 'Terminator #5',
          summary: 'Paired accursed weapons (Twin-linked A5)',
          roleTag: 'Pair',
          weaponIds: ['term_paired_accursed'],
        };
      }
      const mOpt = meleeArr[idx] ?? 'power_fist';
      const rOpt = rangedArr[idx] ?? 'combi_weapon';
      if (idx === 0) {
        const hasHeavy = heavy !== 'none';
        const rWeapon =
          heavy === 'reaper_autocannon'
            ? 'term_reaper'
            : heavy === 'heavy_flamer'
              ? 'term_heavy_flamer'
              : rangedId(rOpt);
        const rName =
          heavy === 'reaper_autocannon'
            ? 'Reaper autocannon'
            : heavy === 'heavy_flamer'
              ? 'Heavy flamer'
              : rangedLabel(rOpt);
        const tag =
          heavy === 'reaper_autocannon'
            ? 'Reap'
            : heavy === 'heavy_flamer'
              ? 'HFlm'
              : mOpt === 'chainfist'
                ? 'ChF'
                : undefined;
        return {
          modelIndex: 0,
          slotTitle: hasHeavy ? L('Champion / Arma Pesada (#1)', 'Champion / Heavy Weapon (#1)') : 'Terminator Champion (#1)',
          summary: `${rName} + ${meleeLabel(mOpt)}`,
          roleTag: tag,
          weaponIds: [rWeapon, meleeId(mOpt)],
        };
      }
      return {
        modelIndex: idx,
        slotTitle: `Terminator #${idx + 1}`,
        summary: `${rangedLabel(rOpt)} + ${meleeLabel(mOpt)}`,
        roleTag:
          mOpt === 'chainfist'
            ? 'ChF'
            : mOpt === 'accursed_weapon'
              ? 'Acc'
              : undefined,
        weaponIds: [rangedId(rOpt), meleeId(mOpt)],
      };
    });
  }

  if (unitId === 'havocs') {
    const champRanged = cfg.havocChampRanged ?? 'plasma_gun';
    const champMelee = cfg.havocChampMelee ?? 'power_fist';
    const plasmaKey =
      cfg.havocPlasmaMode === 'standard' ? 'havoc_plasma_std' : 'havoc_plasma_super';
    const missileKey =
      cfg.havocMissileMode === 'frag' ? 'havoc_missile_frag' : 'havoc_missile_krak';

    const champRangedId =
      champRanged === 'plasma_gun'
        ? plasmaKey
        : champRanged === 'meltagun'
          ? 'havoc_meltagun'
          : champRanged === 'flamer'
            ? 'havoc_flamer'
            : 'havoc_boltgun';
    const champMeleeId =
      champMelee === 'power_fist'
        ? 'havoc_power_fist'
        : champMelee === 'accursed_weapon'
          ? 'havoc_accursed'
          : 'havoc_chainsword';

    const slots = cfg.havocHeavySlots ?? [
      'havoc_lascannon',
      'havoc_lascannon',
      'havoc_autocannon',
      'havoc_autocannon',
    ];
    const heavyMeta: Record<
      HavocHeavyWeapon,
      { id: string; label: string; tag: string }
    > = {
      havoc_lascannon: {
        id: 'havoc_lascannon',
        label: L('Havoc lascannon + Arma combate', 'Havoc lascannon + Close combat weapon'),
        tag: 'Las',
      },
      havoc_autocannon: {
        id: 'havoc_autocannon',
        label: L('Havoc autocannon + Arma combate', 'Havoc autocannon + Close combat weapon'),
        tag: 'Auto',
      },
      havoc_heavy_bolter: {
        id: 'havoc_heavy_bolter',
        label: L('Havoc heavy bolter + Arma combate', 'Havoc heavy bolter + Close combat weapon'),
        tag: 'HB',
      },
      havoc_missile_launcher: {
        id: missileKey,
        label: L('Havoc missile launcher + Arma combate', 'Havoc missile launcher + Close combat weapon'),
        tag: 'Msl',
      },
      havoc_reaper_chaincannon: {
        id: 'havoc_reaper_chaincannon',
        label: L('Havoc reaper chaincannon + Arma combate', 'Havoc reaper chaincannon + Close combat weapon'),
        tag: 'ChC',
      },
    };

    return [
      {
        modelIndex: 0,
        slotTitle: 'Havoc Champion (#1)',
        summary: `${
          champRanged === 'plasma_gun'
            ? 'Plasma gun'
            : champRanged === 'meltagun'
              ? 'Meltagun'
              : champRanged === 'flamer'
                ? 'Flamer'
                : 'Boltgun'
        } + ${
          champMelee === 'power_fist'
            ? 'Power fist'
            : champMelee === 'accursed_weapon'
              ? 'Accursed weapon'
              : 'Chainsword'
        }`,
        roleTag: 'Camp.',
        weaponIds: [champRangedId, champMeleeId],
      },
      ...slots.map((slot, i) => {
        const meta = heavyMeta[slot];
        return {
          modelIndex: i + 1,
          slotTitle: `Havoc #${i + 2}`,
          summary: meta.label,
          roleTag: meta.tag,
          weaponIds: [meta.id, 'havoc_ccw'],
        };
      }),
    ];
  }

  return [];
}

export function getModelRoleTagForLoadout(
  unitId: string,
  modelIndex: number,
  state?: FriendlyBoardUnitState | null
): string | undefined {
  const rows = getUnitModelEquipmentBreakdown(unitId, state);
  return rows.find((r) => r.modelIndex === modelIndex)?.roleTag;
}

// ---------- RESOLVE EFFECTIVE WEAPONS FOR ANY UNIT ----------

export function resolveUnitConfiguredWeapons(
  unit: FriendlyUnitTemplate,
  state?: FriendlyBoardUnitState | null,
  livingModelIndices?: Set<number>
): WeaponProfile[] {
  const cfg = getEffectiveLoadout(unit.id, state);
  const aliveFilter = (idx: number) =>
    !livingModelIndices || livingModelIndices.has(idx);

  if (
    unit.id === 'legionaries' ||
    unit.id === 'chaos_terminators' ||
    unit.id === 'havocs'
  ) {
    const rows = getUnitModelEquipmentBreakdown(unit.id, state);
    const activeIds: string[] = [];
    for (const row of rows) {
      if (!aliveFilter(row.modelIndex)) continue;
      activeIds.push(...row.weaponIds);
    }
    return mergeWeaponIds(activeIds);
  }

  if (unit.id === 'master_of_possession') {
    if (!aliveFilter(0)) return [];
    const riteMode = cfg.mopRiteMode ?? 'focused';
    return unit.weapons.filter((w) => {
      if (w.optionGroup !== 'mop_rite') return true;
      return riteMode === 'witchfire'
        ? w.id === 'mop_rite_witchfire'
        : w.id === 'mop_rite_focused';
    });
  }

  if (unit.id === 'lord_discordant') {
    if (!aliveFilter(0)) return [];
    const primary = cfg.ldPrimary ?? 'helstalker_autocannon';
    const secondary = cfg.ldSecondary ?? 'magma_cutter';
    return unit.weapons.filter((w) => {
      if (w.optionGroup === 'ld_primary') {
        return primary === 'helstalker_autocannon'
          ? w.id === 'ld_autocannon'
          : w.id === 'ld_baleflamer';
      }
      if (w.optionGroup === 'ld_secondary') {
        return secondary === 'magma_cutter'
          ? w.id === 'ld_magma_cutter'
          : w.id === 'ld_injector';
      }
      return true;
    });
  }

  if (unit.id === 'obliterators') {
    const livingCount = livingModelIndices
      ? [0, 1].filter((i) => livingModelIndices.has(i)).length
      : unit.modelsCount;
    if (livingCount <= 0) return [];
    const prof = state?.obliteratorProfile ?? 'focused_warp';
    const map: Record<string, string> = {
      focused_warp: 'oblit_focused',
      warp_hail: 'oblit_hail',
      warp_rupture: 'oblit_rupture',
    };
    return unit.weapons
      .filter((w) => w.optionGroup !== 'fleshmetal' || map[prof] === w.id)
      .map((w) => ({
        ...w,
        countInUnit: livingCount,
        name:
          livingCount === 1
            ? w.name.replace(' (×2)', '')
            : w.name,
      }));
  }

  if (unit.id === 'possessed') {
    const livingCount = livingModelIndices
      ? [0, 1, 2, 3, 4].filter((i) => livingModelIndices.has(i)).length
      : unit.modelsCount;
    if (livingCount <= 0) return [];
    return unit.weapons.map((w) => ({
      ...w,
      countInUnit: livingCount,
    }));
  }

  // Master of Executions (1 model, fixed loadout)
  if (!aliveFilter(0)) return [];
  return unit.weapons;
}

export function unitHasWeaponOption(
  unitId: string,
  state: FriendlyBoardUnitState | null | undefined,
  predicate: (w: WeaponProfile) => boolean
): boolean {
  const unit = ANARCHIST_WIND_UNITS.find((u) => u.id === unitId);
  if (!unit) return false;
  return resolveUnitConfiguredWeapons(unit, state).some(predicate);
}
