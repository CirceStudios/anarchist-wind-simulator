import { CRUSADE_MAPS, isCrusadeMap } from '../data/crusadeMaps';
import { ANARCHIST_WIND_UNITS } from '../data/anarchistWindArmy';
import {
  BOARD_HEIGHT_INCHES,
  BOARD_WIDTH_INCHES,
  calcClosestUnitDistanceInches,
  DEEP_STRIKE_MIN_DISTANCE_INCHES,
  ENGAGEMENT_RANGE_INCHES,
  generateCoherentClusterOffsets,
  getNearestEnemyDistanceInches,
  isUnitInCover,
  requiredWoundRoll,
  resolveDiceExpr,
  rollD6,
} from './combatEngine';
import {
  BoardPosition,
  BoardVisualEvent,
  DeploymentMapType,
  DieOutcome,
  EnemyAttackResolution,
  EnemyRuntimeState,
  EnemyUnitInScenario,
  FriendlyBoardUnitState,
  ModelBaseInstance,
  ObjectiveMarker,
  TerrainZone,
  TrainingScenario,
  WeaponProfile,
} from '../types/warhammer';
import { L } from '../i18n';

export function enemyHasDeepStrike(enemy: EnemyUnitInScenario): boolean {
  if (enemy.keywords.includes('DEEP_STRIKE') || enemy.keywords.includes('TERMINATOR')) {
    return true;
  }
  const n = enemy.name.toLowerCase();
  return (
    n.includes('jump pack') ||
    n.includes('winged') ||
    n.includes('crisis') ||
    n.includes('allarus') ||
    n.includes('deathshroud') ||
    n.includes('terminator') ||
    n.includes('scorpions')
  );
}

export function chooseAiReserves(scenario: TrainingScenario): Record<string, boolean> {
  const maxReservePts = Math.floor(scenario.totalEnemyPoints * 0.5);
  let usedPts = 0;
  const result: Record<string, boolean> = {};

  for (const en of scenario.enemies) {
    const canDs = enemyHasDeepStrike(en);
    if (canDs && usedPts + en.points <= maxReservePts) {
      // Hold up to 2 Deep Strike units in reserve tactically (100% if single DS elite, or up to 50% pts)
      const putInReserve = Object.values(result).filter(Boolean).length < 2;
      result[en.id] = putInReserve;
      if (putInReserve) usedPts += en.points;
    } else {
      result[en.id] = false;
    }
  }
  return result;
}

export function isPositionInDeploymentZone(
  pos: BoardPosition,
  side: 'FRIENDLY' | 'ENEMY',
  map: DeploymentMapType
): boolean {
  if (pos.x < 0.8 || pos.x > BOARD_WIDTH_INCHES - 0.8 || pos.y < 0.8 || pos.y > BOARD_HEIGHT_INCHES - 0.8) {
    return false;
  }

  if (isCrusadeMap(map)) return CRUSADE_MAPS[map].inZone(pos.x, pos.y, side === 'FRIENDLY' ? 'P' : 'E');
  if (map === 'Hammer and Anvil') {
    return side === 'FRIENDLY' ? pos.x <= 18 : pos.x >= 42;
  }
  if (map === 'Dawn of War') {
    return side === 'FRIENDLY' ? pos.y <= 12 : pos.y >= 32;
  }
  if (map === 'Sweeping Engagement') {
    const splitFriendly = pos.y < 22 ? 16 : 20;
    const splitEnemy = pos.y < 22 ? 40 : 44;
    return side === 'FRIENDLY' ? pos.x <= splitFriendly : pos.x >= splitEnemy;
  }
  if (map === 'Crucible of Battle') {
    // Triángulos oficiales: rojo (0,0)-(30,0)-(0,44), azul (60,0)-(60,44)-(30,44)
    const redMaxX = 30 - (pos.y / BOARD_HEIGHT_INCHES) * 30;
    const blueMinX = 60 - (pos.y / BOARD_HEIGHT_INCHES) * 30;
    return side === 'FRIENDLY' ? pos.x <= redMaxX : pos.x >= blueMinX;
  }
  // Search and Destroy: Top-Left quadrant (Friendly) vs Bottom-Right quadrant (Enemy), outside 9" center circle
  const distCenter = Math.hypot(pos.x - 30, pos.y - 22);
  if (distCenter < 9.0) return false;
  return side === 'FRIENDLY'
    ? pos.x <= 30 && pos.y <= 22
    : pos.x >= 30 && pos.y >= 22;
}

export function getFriendlyDeploymentPositions(
  unitId: string,
  centerPos: BoardPosition,
  allBases: ModelBaseInstance[],
  friendlyStates: FriendlyBoardUnitState[]
): { baseId: string; pos: BoardPosition }[] {
  const unit = ANARCHIST_WIND_UNITS.find((u) => u.id === unitId);
  if (!unit) return [];

  const unitBases = allBases.filter(
    (b) => b.side === 'FRIENDLY' && b.unitId === unitId && !b.destroyed
  );
  const offsets = generateCoherentClusterOffsets(unitBases.length, unit.baseMm);
  const out: { baseId: string; pos: BoardPosition }[] = [];

  unitBases.forEach((b, idx) => {
    const off = offsets[idx] ?? { x: 0, y: 0 };
    out.push({
      baseId: b.id,
      pos: {
        x: Math.max(0.8, Math.min(BOARD_WIDTH_INCHES - 0.8, Number((centerPos.x + off.x).toFixed(2)))),
        y: Math.max(0.8, Math.min(BOARD_HEIGHT_INCHES - 0.8, Number((centerPos.y + off.y).toFixed(2)))),
      },
    });
  });

  // Also deploy any attached leader right behind the squad
  const attachedLeaders = friendlyStates.filter((s) => s.attachedToId === unitId);
  attachedLeaders.forEach((ldrState, lIdx) => {
    const ldrBases = allBases.filter(
      (b) => b.side === 'FRIENDLY' && b.unitId === ldrState.unitId && !b.destroyed
    );
    ldrBases.forEach((lb) => {
      out.push({
        baseId: lb.id,
        pos: {
          x: Math.max(0.8, Math.min(BOARD_WIDTH_INCHES - 0.8, Number((centerPos.x - 1.6).toFixed(2)))),
          y: Math.max(0.8, Math.min(BOARD_HEIGHT_INCHES - 0.8, Number((centerPos.y + (lIdx === 0 ? 0.5 : -0.5)).toFixed(2)))),
        },
      });
    });
  });

  return out;
}

export function getAiDeploymentPositions(
  enemy: EnemyUnitInScenario,
  allBases: ModelBaseInstance[],
  scenario: TrainingScenario
): { baseId: string; pos: BoardPosition }[] {
  // Use scenario's curated position if inside enemy DZ, otherwise clamp inside enemy DZ
  let anchorX = enemy.position.x;
  let anchorY = enemy.position.y;
  if (!isPositionInDeploymentZone({ x: anchorX, y: anchorY }, 'ENEMY', scenario.deploymentMap)) {
    if (scenario.deploymentMap === 'Dawn of War') {
      anchorX = Math.max(8, Math.min(52, anchorX));
      anchorY = Math.max(34, Math.min(40, anchorY));
    } else if (scenario.deploymentMap === 'Search and Destroy') {
      anchorX = Math.max(36, Math.min(55, anchorX));
      anchorY = Math.max(26, Math.min(40, anchorY));
    } else if (scenario.deploymentMap === 'Crucible of Battle') {
      anchorY = Math.max(12, Math.min(40, anchorY));
      const minX = 58 - (anchorY / BOARD_HEIGHT_INCHES) * 24 + 2;
      anchorX = Math.max(minX, Math.min(57, anchorX));
    } else {
      anchorX = Math.max(44, Math.min(56, anchorX));
    }
  }

  const enemyBases = allBases.filter(
    (b) => b.side === 'ENEMY' && b.unitId === enemy.id && !b.destroyed
  );
  const bodyguard = enemyBases.filter((b) => !b.isLeader);
  const leader = enemyBases.find((b) => b.isLeader);

  const offsets = generateCoherentClusterOffsets(
    bodyguard.length,
    enemy.baseMm,
    Boolean(leader)
  );

  const out: { baseId: string; pos: BoardPosition }[] = [];
  bodyguard.forEach((b, idx) => {
    const off = offsets[idx] ?? { x: 0, y: 0 };
    out.push({
      baseId: b.id,
      pos: {
        x: Math.max(1, Math.min(BOARD_WIDTH_INCHES - 1, Number((anchorX + off.x).toFixed(2)))),
        y: Math.max(1, Math.min(BOARD_HEIGHT_INCHES - 1, Number((anchorY + off.y).toFixed(2)))),
      },
    });
  });

  if (leader) {
    const lOff = offsets[offsets.length - 1] ?? { x: 1.5, y: 0 };
    out.push({
      baseId: leader.id,
      pos: {
        x: Math.max(1, Math.min(BOARD_WIDTH_INCHES - 1, Number((anchorX + lOff.x).toFixed(2)))),
        y: Math.max(1, Math.min(BOARD_HEIGHT_INCHES - 1, Number((anchorY + lOff.y).toFixed(2)))),
      },
    });
  }

  return out;
}

// Derive realistic 11th Edition Ranged + Melee weapons for any of the 50 enemy units across all 10 scenarios
export function getEnemyUnitWeapons(enemy: EnemyUnitInScenario): {
  ranged: WeaponProfile[];
  melee: WeaponProfile[];
} {
  if (enemy.weapons) return enemy.weapons;
  const n = enemy.name.toLowerCase();
  const isVehicleOrMonster =
    enemy.keywords.includes('VEHICLE') || enemy.keywords.includes('MONSTER');

  const ranged: WeaponProfile[] = [];
  const melee: WeaponProfile[] = [];

  if (n.includes('lancer') || n.includes('hammerhead')) {
    ranged.push({
      id: `${enemy.id}_main_cannon`,
      name: n.includes('lancer') ? 'Lancer laser destroyer' : 'Railgun',
      type: 'RANGED',
      rangeInches: 72,
      attacks: 2,
      skill: 3,
      strength: 14,
      ap: -4,
      damage: 'D6+3',
      countInUnit: 1,
      abilities: ['HEAVY'],
    });
    melee.push({
      id: `${enemy.id}_hull`,
      name: 'Armoured hull',
      type: 'MELEE',
      rangeInches: 0,
      attacks: 3,
      skill: 4,
      strength: 6,
      ap: 0,
      damage: 1,
      countInUnit: 1,
      abilities: [],
    });
  } else if (n.includes('leman russ') || n.includes('doomsday ark') || n.includes('plagueburst') || n.includes('exocrine') || n.includes('ballistus')) {
    ranged.push({
      id: `${enemy.id}_heavy_gun`,
      name: n.includes('exocrine') ? 'Bio-plasmic cannon' : n.includes('ballistus') ? 'Twin lascannon & missiles' : 'Battle cannon pesado',
      type: 'RANGED',
      rangeInches: 48,
      attacks: 'D6+3',
      skill: 3,
      strength: 10,
      ap: -2,
      damage: 3,
      countInUnit: 1,
      abilities: [],
    });
    melee.push({
      id: `${enemy.id}_hull`,
      name: 'Blindaje / Garras',
      type: 'MELEE',
      rangeInches: 0,
      attacks: 4,
      skill: 4,
      strength: 6,
      ap: 0,
      damage: 1,
      countInUnit: 1,
      abilities: [],
    });
  } else if (n.includes('custod') || n.includes('allarus')) {
    ranged.push({
      id: `${enemy.id}_spear_shot`,
      name: 'Guardian spear / Castellan axe',
      type: 'RANGED',
      rangeInches: 24,
      attacks: 2,
      skill: 2,
      strength: 4,
      ap: -1,
      damage: 2,
      countInUnit: enemy.modelsCount,
      abilities: ['ASSAULT'],
    });
    melee.push({
      id: `${enemy.id}_spear_melee`,
      name: 'Guardian spear (CaC)',
      type: 'MELEE',
      rangeInches: 0,
      attacks: 5,
      skill: 2,
      strength: 7,
      ap: -2,
      damage: 2,
      countInUnit: enemy.modelsCount,
      abilities: [],
    });
  } else if (n.includes('terminator') || n.includes('deathshroud')) {
    if (!n.includes('assault')) {
      ranged.push({
        id: `${enemy.id}_storm_bolter`,
        name: 'Storm bolter',
        type: 'RANGED',
        rangeInches: 24,
        attacks: 2,
        skill: 3,
        strength: 4,
        ap: 0,
        damage: 1,
        countInUnit: enemy.modelsCount,
        abilities: ['RAPID_FIRE_1'],
      });
    }
    melee.push({
      id: `${enemy.id}_power_fist`,
      name: n.includes('deathshroud') ? 'Manreaper' : 'Power fist / Thunder hammer',
      type: 'MELEE',
      rangeInches: 0,
      attacks: 3,
      skill: 3,
      strength: 8,
      ap: -2,
      damage: 2,
      countInUnit: enemy.modelsCount,
      abilities: [],
    });
  } else if (n.includes('eradicator')) {
    ranged.push({
      id: `${enemy.id}_melta`,
      name: 'Melta rifle',
      type: 'RANGED',
      rangeInches: 18,
      attacks: 2,
      skill: 3,
      strength: 9,
      ap: -4,
      damage: 'D6',
      countInUnit: enemy.modelsCount,
      abilities: ['MELTA_2'],
    });
    melee.push({
      id: `${enemy.id}_ccw`,
      name: 'Close combat weapon',
      type: 'MELEE',
      rangeInches: 0,
      attacks: 3,
      skill: 3,
      strength: 4,
      ap: 0,
      damage: 1,
      countInUnit: enemy.modelsCount,
      abilities: [],
    });
  } else if (n.includes('crisis')) {
    ranged.push({
      id: `${enemy.id}_crisis_guns`,
      name: n.includes('sunforge') ? 'Fusion blaster (×2)' : 'Plasma rifle / Missile pod',
      type: 'RANGED',
      rangeInches: 24,
      attacks: 2,
      skill: 4,
      strength: 8,
      ap: -3,
      damage: 3,
      countInUnit: enemy.modelsCount,
      abilities: [],
    });
    melee.push({
      id: `${enemy.id}_battlesuit_fists`,
      name: 'Battlesuit fists',
      type: 'MELEE',
      rangeInches: 0,
      attacks: 3,
      skill: 5,
      strength: 5,
      ap: 0,
      damage: 1,
      countInUnit: enemy.modelsCount,
      abilities: [],
    });
  } else if (n.includes('wraithguard')) {
    ranged.push({
      id: `${enemy.id}_wraithcannon`,
      name: 'Wraithcannon',
      type: 'RANGED',
      rangeInches: 18,
      attacks: 1,
      skill: 4,
      strength: 14,
      ap: -4,
      damage: 'D6',
      countInUnit: enemy.modelsCount,
      abilities: ['DEVASTATING_WOUNDS'],
    });
    melee.push({
      id: `${enemy.id}_ccw`,
      name: 'Wraith fists',
      type: 'MELEE',
      rangeInches: 0,
      attacks: 2,
      skill: 4,
      strength: 5,
      ap: 0,
      damage: 1,
      countInUnit: enemy.modelsCount,
      abilities: [],
    });
  } else if (n.includes('ork') || n.includes('nobz') || n.includes('deff dread')) {
    ranged.push({
      id: `${enemy.id}_slugga`,
      name: 'Slugga / Big shoota',
      type: 'RANGED',
      rangeInches: 12,
      attacks: 1,
      skill: 5,
      strength: 4,
      ap: 0,
      damage: 1,
      countInUnit: enemy.modelsCount,
      abilities: ['CLOSE_QUARTERS'],
    });
    melee.push({
      id: `${enemy.id}_choppa`,
      name: n.includes('nobz') || n.includes('dread') ? 'Power klaw / Dread klaw' : 'Choppa',
      type: 'MELEE',
      rangeInches: 0,
      attacks: n.includes('dread') ? 6 : 3,
      skill: 3,
      strength: n.includes('nobz') || n.includes('dread') ? 9 : 4,
      ap: n.includes('nobz') || n.includes('dread') ? -2 : -1,
      damage: n.includes('dread') ? 3 : n.includes('nobz') ? 2 : 1,
      countInUnit: enemy.modelsCount,
      abilities: [],
    });
  } else if (isVehicleOrMonster) {
    ranged.push({
      id: `${enemy.id}_monster_ranged`,
      name: L('Armamento pesado de chasis/monstruo', 'Chassis/monster heavy armament'),
      type: 'RANGED',
      rangeInches: 24,
      attacks: 4,
      skill: 3,
      strength: 8,
      ap: -2,
      damage: 2,
      countInUnit: 1,
      abilities: [],
    });
    melee.push({
      id: `${enemy.id}_monster_melee`,
      name: L('Garras / Embestida titánica', 'Claws / Titanic ram'),
      type: 'MELEE',
      rangeInches: 0,
      attacks: 5,
      skill: 3,
      strength: 9,
      ap: -2,
      damage: 3,
      countInUnit: 1,
      abilities: [],
    });
  } else {
    // Standard infantry (Intercessors, Warriors, Plague Marines, Cadians, Hormagaunts, Scorpions, etc.)
    const eliteBs = enemy.stats.save <= 3 ? 3 : 4;
    ranged.push({
      id: `${enemy.id}_rifle`,
      name: L('Rifle / Arma básica de escuadra', 'Rifle / Basic squad weapon'),
      type: 'RANGED',
      rangeInches: 24,
      attacks: enemy.stats.save <= 3 ? 2 : 1,
      skill: eliteBs,
      strength: 4,
      ap: enemy.stats.save <= 3 ? -1 : 0,
      damage: 1,
      countInUnit: enemy.modelsCount,
      abilities: ['ASSAULT'],
    });
    melee.push({
      id: `${enemy.id}_melee`,
      name: L('Combate de escuadra', 'Squad melee'),
      type: 'MELEE',
      rangeInches: 0,
      attacks: n.includes('skorpekh') || n.includes('vanguard') || n.includes('lychguard') ? 4 : 2,
      skill: eliteBs,
      strength: n.includes('skorpekh') || n.includes('lychguard') ? 7 : 4,
      ap: n.includes('skorpekh') || n.includes('lychguard') ? -2 : 0,
      damage: n.includes('skorpekh') ? 2 : 1,
      countInUnit: enemy.modelsCount,
      abilities: [],
    });
  }

  if (enemy.leaderProfile) {
    melee.push({
      id: `${enemy.id}_leader_melee`,
      name: L(`${enemy.leaderProfile.name} (Arma reliquia)`, `${enemy.leaderProfile.name} (Relic weapon)`),
      type: 'MELEE',
      rangeInches: 0,
      attacks: 5,
      skill: 2,
      strength: 6,
      ap: -2,
      damage: 2,
      countInUnit: 1,
      abilities: ['PRECISION'],
    });
  }

  return { ranged, melee };
}

export function resolveEnemyUnitAttack(params: {
  enemy: EnemyUnitInScenario;
  allBases: ModelBaseInstance[];
  targetFriendlyUnitId: string;
  friendlyStates: FriendlyBoardUnitState[];
  terrain: TerrainZone[];
  phase: 'SHOOTING' | 'FIGHT';
}): {
  resolution: EnemyAttackResolution | null;
  updatedBases: ModelBaseInstance[];
} {
  const {
    enemy,
    allBases,
    targetFriendlyUnitId,
    friendlyStates,
    terrain,
    phase,
  } = params;

  const enemyLivingBases = allBases.filter(
    (b) => b.side === 'ENEMY' && b.unitId === enemy.id && !b.destroyed
  );
  if (enemyLivingBases.length === 0) {
    return { resolution: null, updatedBases: allBases };
  }

  const targetTemplate = ANARCHIST_WIND_UNITS.find((u) => u.id === targetFriendlyUnitId);
  const targetState = friendlyStates.find((s) => s.unitId === targetFriendlyUnitId);
  if (!targetTemplate || !targetState || targetState.inReserve) {
    return { resolution: null, updatedBases: allBases };
  }

  const leaderIds = friendlyStates
    .filter((s) => s.attachedToId === targetFriendlyUnitId)
    .map((s) => s.unitId);
  const groupIds = new Set([targetFriendlyUnitId, ...leaderIds]);

  const clonedBases = allBases.map((b) => ({ ...b, position: { ...b.position } }));
  const friendlyGroupBases = clonedBases.filter(
    (b) => b.side === 'FRIENDLY' && groupIds.has(b.unitId) && !b.destroyed
  );
  if (friendlyGroupBases.length === 0) {
    return { resolution: null, updatedBases: allBases };
  }

  const { distanceInches } = calcClosestUnitDistanceInches(
    enemyLivingBases,
    friendlyGroupBases
  );

  const weaponsSet = getEnemyUnitWeapons(enemy);
  const weapons = phase === 'FIGHT' ? weaponsSet.melee : weaponsSet.ranged;

  const livingBodyguardRatio =
    enemyLivingBases.filter((b) => !b.isLeader).length / Math.max(1, enemy.modelsCount);
  const enemyLeaderAlive = enemyLivingBases.some((b) => b.isLeader);

  const targetInCover = isUnitInCover(
    friendlyGroupBases,
    terrain,
    targetTemplate.keywords.includes('INFANTRY')
  );
  const obdurateActive = Boolean(targetState.unfailinglyObdurateActive);

  const hitRolls: DieOutcome[] = [];
  const woundRolls: DieOutcome[] = [];
  const saveRolls: DieOutcome[] = [];

  let totalWoundsInflicted = 0;
  let friendlyModelsDestroyed = 0;

  for (const w of weapons) {
    const isLeaderWep = w.id.endsWith('_leader_melee');
    if (isLeaderWep && !enemyLeaderAlive) continue;

    if (w.type === 'MELEE' && distanceInches > ENGAGEMENT_RANGE_INCHES) continue;
    if (
      w.type === 'RANGED' &&
      (distanceInches > w.rangeInches ||
        (distanceInches <= ENGAGEMENT_RANGE_INCHES &&
          !w.abilities.includes('CLOSE_QUARTERS') &&
          !enemy.keywords.includes('VEHICLE') &&
          !enemy.keywords.includes('MONSTER')))
    ) {
      continue;
    }

    const activeCount = isLeaderWep
      ? 1
      : Math.max(1, Math.round(w.countInUnit * livingBodyguardRatio));

    let attackCount = 0;
    for (let m = 0; m < activeCount; m++) {
      attackCount += resolveDiceExpr(w.attacks).total;
      if (w.abilities.includes('RAPID_FIRE_1') && distanceInches <= w.rangeInches / 2) {
        attackCount += 1;
      }
    }

    const hitMod =
      w.type === 'RANGED' && targetInCover && !w.abilities.includes('IGNORES_COVER')
        ? -1
        : 0;

    // 1. Hit Rolls
    const successfulHits: number[] = [];
    for (let a = 0; a < attackCount; a++) {
      if (w.skill === null) {
        hitRolls.push({
          id: `ai_h_${hitRolls.length}`,
          raw: 6,
          modified: 6,
          needed: 1,
          isCrit: false,
          isSuccess: true,
          weaponName: w.name,
          damageExpr: w.damage,
          ap: w.ap,
        });
        successfulHits.push(6);
      } else {
        const raw = rollD6();
        const mod = raw === 1 || raw === 6 ? raw : raw + hitMod;
        const ok = raw === 6 || (raw !== 1 && mod >= w.skill);
        hitRolls.push({
          id: `ai_h_${hitRolls.length}`,
          raw,
          modified: mod,
          needed: w.skill,
          isCrit: raw === 6,
          isSuccess: ok,
          tag: hitMod < 0 ? 'Cobertura -1' : undefined,
          weaponName: w.name,
          damageExpr: w.damage,
          ap: w.ap,
        });
        if (ok) successfulHits.push(raw);
      }
    }

    // 2. Wound Rolls
    const woundNeeded = requiredWoundRoll(w.strength, targetTemplate.stats.toughness);
    const successfulWounds: { isDev: boolean; isPrec: boolean }[] = [];
    for (let i = 0; i < successfulHits.length; i++) {
      const raw = rollD6();
      const ok = raw === 6 || (raw !== 1 && raw >= woundNeeded);
      const isDev = ok && raw === 6 && w.abilities.includes('DEVASTATING_WOUNDS');
      woundRolls.push({
        id: `ai_w_${woundRolls.length}`,
        raw,
        modified: raw,
        needed: woundNeeded,
        isCrit: raw === 6,
        isSuccess: ok,
        isDevastating: isDev,
        isPrecision: w.abilities.includes('PRECISION'),
        weaponName: w.name,
        damageExpr: w.damage,
        ap: w.ap,
      });
      if (ok) {
        successfulWounds.push({
          isDev,
          isPrec: w.abilities.includes('PRECISION'),
        });
      }
    }

    // 3. Saves & Allocate Damage
    const worsenedAp = obdurateActive ? Math.min(0, w.ap + 1) : w.ap;
    const armorNeeded = targetTemplate.stats.save - worsenedAp;
    const bestSave = targetTemplate.stats.invuln
      ? Math.min(armorNeeded, targetTemplate.stats.invuln)
      : armorNeeded;

    for (const wnd of successfulWounds) {
      const dmg =
        resolveDiceExpr(w.damage).total +
        (w.abilities.includes('MELTA_2') && distanceInches <= w.rangeInches / 2 ? 2 : 0);

      let failed = wnd.isDev;
      if (!wnd.isDev) {
        const raw = rollD6();
        const saved = raw !== 1 && raw >= bestSave && bestSave <= 6;
        saveRolls.push({
          id: `ai_s_${saveRolls.length}`,
          raw,
          modified: raw,
          needed: Math.min(7, bestSave),
          isCrit: raw === 6,
          isSuccess: saved,
          tag: obdurateActive ? 'Obdurate -1FP' : undefined,
          weaponName: w.name,
          damageExpr: w.damage,
          ap: worsenedAp,
        });
        failed = !saved;
      }

      if (failed) {
        const pickFriendlyVictim = () => {
          if (wnd.isPrec) {
            const ldr = friendlyGroupBases.find((b) => b.isLeader && !b.destroyed);
            if (ldr) return ldr;
          }
          return (
            friendlyGroupBases.find((b) => !b.isLeader && !b.destroyed && b.currentWounds < b.maxWounds) ??
            friendlyGroupBases.find((b) => !b.isLeader && !b.destroyed) ??
            friendlyGroupBases.find((b) => !b.destroyed)
          );
        };

        if (wnd.isDev) {
          let rem = dmg;
          while (rem > 0) {
            const v = pickFriendlyVictim();
            if (!v) break;
            v.currentWounds -= 1;
            totalWoundsInflicted += 1;
            if (v.currentWounds <= 0) {
              v.destroyed = true;
              friendlyModelsDestroyed += 1;
            }
            rem -= 1;
          }
        } else {
          const v = pickFriendlyVictim();
          if (v) {
            const lost = Math.min(v.currentWounds, dmg);
            v.currentWounds -= lost;
            totalWoundsInflicted += lost;
            if (v.currentWounds <= 0) {
              v.destroyed = true;
              friendlyModelsDestroyed += 1;
            }
          }
        }
      }
    }
  }

  if (hitRolls.length === 0) {
    return { resolution: null, updatedBases: allBases };
  }

  const targetDisplay = `${targetTemplate.name}`;
  const summaryLine = L(`${enemy.name} (${
    phase === 'FIGHT' ? 'Contraataque CaC' : 'Disparo IA'
  }) vs ${targetDisplay}: ${hitRolls.filter((h) => h.isSuccess).length} impactos -> ${
    woundRolls.filter((w) => w.isSuccess).length
  } heridas -> ${totalWoundsInflicted} daño real (${friendlyModelsDestroyed} bajas).`, `${enemy.name} (${ phase === 'FIGHT' ? 'Melee counter-attack' : 'AI Shooting' }) vs ${targetDisplay}: ${hitRolls.filter((h) => h.isSuccess).length} hits -> ${ woundRolls.filter((w) => w.isSuccess).length } wounds -> ${totalWoundsInflicted} actual damage (${friendlyModelsDestroyed} casualties).`);

  return {
    resolution: {
      enemyUnitId: enemy.id,
      enemyName: enemy.name,
      targetFriendlyUnitId,
      targetFriendlyName: targetDisplay,
      phase,
      hitRolls,
      woundRolls,
      saveRolls,
      unfailinglyObdurateApplied: obdurateActive,
      totalWoundsInflicted,
      friendlyModelsDestroyed,
      summaryLine,
    },
    updatedBases: clonedBases,
  };
}

type AiRole = 'MELEE_HUNTER' | 'GUNLINE_SUPPORT' | 'SKIRMISHER';

function getEnemyTacticalRole(enemy: EnemyUnitInScenario): AiRole {
  const n = enemy.name.toLowerCase();
  if (
    n.includes('lancer') ||
    n.includes('hammerhead') ||
    n.includes('doomsday ark') ||
    n.includes('plagueburst') ||
    n.includes('exocrine') ||
    n.includes('ballistus') ||
    n.includes('broadside') ||
    n.includes('eradicator') ||
    n.includes('wraithguard')
  ) {
    return 'GUNLINE_SUPPORT';
  }
  if (
    n.includes('custod') ||
    n.includes('allarus') ||
    n.includes('assault terminator') ||
    n.includes('deathshroud') ||
    n.includes('skorpekh') ||
    n.includes('lychguard') ||
    n.includes('ork') ||
    n.includes('nobz') ||
    n.includes('deff dread') ||
    n.includes('hormagaunt') ||
    n.includes('genestealer') ||
    n.includes('scorpion') ||
    n.includes('vanguard') ||
    n.includes('screamer') ||
    n.includes('warden') ||
    n.includes('wraith')
  ) {
    return 'MELEE_HUNTER';
  }
  return 'SKIRMISHER';
}

function getCentroid(bases: ModelBaseInstance[]): BoardPosition {
  if (bases.length === 0) return { x: 30, y: 22 };
  const x = bases.reduce((s, b) => s + b.position.x, 0) / bases.length;
  const y = bases.reduce((s, b) => s + b.position.y, 0) / bases.length;
  return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
}

function getActiveFriendlyGroups(
  allBases: ModelBaseInstance[],
  friendlyStates: FriendlyBoardUnitState[]
): { unitId: string; name: string; bases: ModelBaseInstance[]; isVehicleOrElite: boolean }[] {
  const out: {
    unitId: string;
    name: string;
    bases: ModelBaseInstance[];
    isVehicleOrElite: boolean;
  }[] = [];

  for (const u of ANARCHIST_WIND_UNITS) {
    const st = friendlyStates.find((s) => s.unitId === u.id);
    if (!st || st.attachedToId || st.inReserve || !st.deployed) continue;
    const leaderIds = friendlyStates
      .filter((s) => s.attachedToId === u.id)
      .map((s) => s.unitId);
    const ids = new Set([u.id, ...leaderIds]);
    const bases = allBases.filter(
      (b) => b.side === 'FRIENDLY' && ids.has(b.unitId) && !b.destroyed
    );
    if (bases.length > 0) {
      out.push({
        unitId: u.id,
        name: u.name,
        bases,
        isVehicleOrElite:
          u.stats.toughness >= 6 || u.stats.woundsPerModel >= 3 || u.keywords.includes('VEHICLE'),
      });
    }
  }
  return out;
}

export function runAiMovementPhase(params: {
  scenario: TrainingScenario;
  battleRound: number;
  allBases: ModelBaseInstance[];
  enemyStates: EnemyRuntimeState[];
  friendlyStates: FriendlyBoardUnitState[];
}): {
  updatedBases: ModelBaseInstance[];
  updatedEnemyStates: EnemyRuntimeState[];
  visualEvents: BoardVisualEvent[];
  logs: string[];
} {
  const { scenario, battleRound, allBases, enemyStates, friendlyStates } = params;
  let nextBases = allBases.map((b) => ({ ...b, position: { ...b.position } }));
  const nextEnemyStates = enemyStates.map((e) => ({
    ...e,
    advancedThisTurn: false,
    chargedThisTurn: false,
  }));
  const visualEvents: BoardVisualEvent[] = [];
  const logs: string[] = [];

  const friendlyGroups = getActiveFriendlyGroups(nextBases, friendlyStates);
  const livingFriendlyBases = friendlyGroups.flatMap((g) => g.bases);

  for (const en of scenario.enemies) {
    const st = nextEnemyStates.find((s) => s.unitId === en.id);
    if (!st) continue;

    const unitBases = nextBases.filter(
      (b) => b.side === 'ENEMY' && b.unitId === en.id && !b.destroyed
    );
    if (unitBases.length === 0) continue;

    const role = getEnemyTacticalRole(en);

    // 1. Dynamic Tactical Deep Strike (Turn 2+) strictly at >9.0" around vulnerable high-value targets or NML objectives
    if (st.inReserve && battleRound >= 2) {
      const targetAnchors: BoardPosition[] = [
        ...friendlyGroups.map((g) => getCentroid(g.bases)),
        ...scenario.objectives.map((o) => ({ x: o.x, y: o.y })),
      ];

      let chosen: BoardPosition | null = null;
      let bestScore = -Infinity;

      for (const anchor of targetAnchors) {
        const ringRadius = 10.6; // center-to-center ~10.6" gives >9.1" edge-to-edge
        for (let step = 0; step < 16; step++) {
          const ang = (step / 16) * Math.PI * 2;
          const cx = Number((anchor.x + Math.cos(ang) * ringRadius).toFixed(2));
          const cy = Number((anchor.y + Math.sin(ang) * ringRadius).toFixed(2));
          if (cx < 2.2 || cx > BOARD_WIDTH_INCHES - 2.2 || cy < 2.2 || cy > BOARD_HEIGHT_INCHES - 2.2) {
            continue;
          }

          const offsets = generateCoherentClusterOffsets(unitBases.length, en.baseMm);
          let minDistToFriendly = Infinity;
          for (const off of offsets) {
            const mx = cx + off.x;
            const my = cy + off.y;
            for (const fb of livingFriendlyBases) {
              const d = Math.hypot(mx - fb.position.x, my - fb.position.y) - (en.baseMm / 25.4 / 2 + fb.baseMm / 25.4 / 2);
              if (d < minDistToFriendly) minDistToFriendly = d;
            }
          }

          if (minDistToFriendly > DEEP_STRIKE_MIN_DISTANCE_INCHES + 0.15) {
            // Prefer landing near a friendly squad (within ~9.5-11" so we can shoot & charge!) or on objective
            const distToClosestObj = Math.min(
              ...scenario.objectives.map((o) => Math.hypot(cx - o.x, cy - o.y))
            );
            const score = 20 - minDistToFriendly - distToClosestObj * 0.35;
            if (score > bestScore) {
              bestScore = score;
              chosen = { x: cx, y: cy };
            }
          }
        }
      }

      if (chosen) {
        const offsets = generateCoherentClusterOffsets(unitBases.length, en.baseMm);
        const posMap = new Map<string, BoardPosition>();
        unitBases.forEach((b, idx) => {
          const off = offsets[idx] ?? { x: 0, y: 0 };
          const pos = {
            x: Math.max(1.5, Math.min(BOARD_WIDTH_INCHES - 1.5, Number((chosen!.x + off.x).toFixed(2)))),
            y: Math.max(1.5, Math.min(BOARD_HEIGHT_INCHES - 1.5, Number((chosen!.y + off.y).toFixed(2)))),
          };
          posMap.set(b.id, pos);
        });
        nextBases = nextBases.map((b) =>
          posMap.has(b.id)
            ? { ...b, position: posMap.get(b.id)!, turnStartPosition: { ...posMap.get(b.id)! } }
            : b
        );
        st.inReserve = false;
        st.deployed = true;
        visualEvents.push({
          id: `ev_ds_${en.id}_${Date.now()}`,
          type: 'DEEP_STRIKE',
          side: 'ENEMY',
          from: { x: chosen.x, y: Math.max(1, chosen.y - 4) },
          to: chosen,
          label: `⚡ Deep Strike: ${en.name}`,
          success: true,
        });
        logs.push(
          L(`IA Deep Strike (Turno ${battleRound}): ${en.name} cae en flanco táctico a >9.0" listo para disparar y cargar.`, `AI Deep Strike (Turn ${battleRound}): ${en.name} drops on a tactical flank >9.0" away, ready to shoot and charge.`)
        );
      }
      continue;
    }

    if (st.inReserve || !st.deployed) continue;

    // 2. Smart Role-Based Movement
    const oldCentroid = getCentroid(unitBases);

    // Find closest friendly unit edge-to-edge
    let closestGroup = friendlyGroups[0];
    let closestDist = Infinity;
    for (const fg of friendlyGroups) {
      const d = calcClosestUnitDistanceInches(unitBases, fg.bases).distanceInches;
      if (d < closestDist) {
        closestDist = d;
        closestGroup = fg;
      }
    }

    // Already engaged in melee? Hold engagement
    if (closestDist <= ENGAGEMENT_RANGE_INCHES + 0.1) {
      logs.push(L(`IA Movimiento: ${en.name} mantiene trabado a ${closestGroup?.name ?? 'tu unidad'} a ≤2".`, `AI Movement: ${en.name} keeps ${closestGroup?.name ?? 'your unit'} engaged within 2".`));
      continue;
    }

    const nearestObj = scenario.objectives.reduce((best, obj) => {
      const d = Math.hypot(obj.x - oldCentroid.x, obj.y - oldCentroid.y);
      const bestD = Math.hypot(best.x - oldCentroid.x, best.y - oldCentroid.y);
      return d < bestD ? obj : best;
    }, scenario.objectives[0]);

    let dest: BoardPosition = { x: nearestObj.x, y: nearestObj.y };
    let moveReason = `hacia ${nearestObj.label}`;
    let stepCap = en.stats.movement;
    let shouldAdvance = false;

    if (closestGroup && role === 'MELEE_HUNTER') {
      // Hunt closest reachable friendly unit directly to set up Charge (<10")
      const fCent = getCentroid(closestGroup.bases);
      dest = fCent;
      moveReason = `cazando a ${closestGroup.name}`;
      // If normal move still leaves us >11.5" away (outside 12" charge), sprint with Advance!
      if (closestDist - en.stats.movement > 11.5) {
        shouldAdvance = true;
      }
    } else if (closestGroup && role === 'SKIRMISHER') {
      const distToObj = Math.hypot(nearestObj.x - oldCentroid.x, nearestObj.y - oldCentroid.y);
      if (closestDist <= en.stats.movement + 9.5) {
        // Close enough to push onto target and charge!
        dest = getCentroid(closestGroup.bases);
        moveReason = L(`acortando para cargar a ${closestGroup.name}`, `closing in to charge ${closestGroup.name}`);
      } else if (distToObj > 3.5) {
        dest = { x: nearestObj.x, y: nearestObj.y };
        if (distToObj > en.stats.movement + 1.5 && battleRound <= 2) {
          shouldAdvance = true; // Units have ASSAULT rifles or rush NML Turn 1-2
        }
      }
    } else if (role === 'GUNLINE_SUPPORT') {
      const weapons = getEnemyUnitWeapons(en);
      const maxGunRange = weapons.ranged.reduce((m, w) => Math.max(m, w.rangeInches), 24);
      if (closestGroup && closestDist > maxGunRange - 2) {
        dest = getCentroid(closestGroup.bases);
        moveReason = L(`buscando ángulo de tiro (${maxGunRange}")`, `looking for a firing angle (${maxGunRange}")`);
      } else {
        // Already in firing range! Hold stationary for [HEAVY] +1 Hit or nudge onto back objective
        const distToObj = Math.hypot(nearestObj.x - oldCentroid.x, nearestObj.y - oldCentroid.y);
        if (distToObj <= 2.5) {
          logs.push(L(`IA Movimiento: ${en.name} mantiene posición de tiro sobre ${nearestObj.label} ([HEAVY]).`, `AI Movement: ${en.name} holds a firing position on ${nearestObj.label} ([HEAVY]).`));
          continue;
        }
        stepCap = Math.min(en.stats.movement, Math.max(0, distToObj - 1.5));
      }
    }

    let advanceRoll = 0;
    if (shouldAdvance) {
      advanceRoll = rollD6();
      st.advancedThisTurn = true;
      stepCap += advanceRoll;
    }

    const dx = dest.x - oldCentroid.x;
    const dy = dest.y - oldCentroid.y;
    const centerDist = Math.hypot(dx, dy);

    // Prevent illegal movement inside 1.2" Engagement Range during Movement phase
    const maxLegalMove = closestGroup && dest.x === getCentroid(closestGroup.bases).x && dest.y === getCentroid(closestGroup.bases).y
      ? Math.max(0, closestDist - 2.3) // stops cleanly around 2.3"-3" if in range for an automatic 2+ charge!
      : Math.max(0, centerDist - 1.2);

    const actualStep = Number(Math.min(stepCap, maxLegalMove).toFixed(2));
    if (actualStep > 0.35 && centerDist > 0.1) {
      const mx = (dx / centerDist) * actualStep;
      const my = (dy / centerDist) * actualStep;

      nextBases = nextBases.map((b) => {
        if (b.side === 'ENEMY' && b.unitId === en.id && !b.destroyed) {
          const nx = Math.max(1.0, Math.min(BOARD_WIDTH_INCHES - 1.0, Number((b.position.x + mx).toFixed(2))));
          const ny = Math.max(1.0, Math.min(BOARD_HEIGHT_INCHES - 1.0, Number((b.position.y + my).toFixed(2))));
          return { ...b, position: { x: nx, y: ny } };
        }
        return b;
      });

      const newBases = nextBases.filter(
        (b) => b.side === 'ENEMY' && b.unitId === en.id && !b.destroyed
      );
      const newCentroid = getCentroid(newBases);

      visualEvents.push({
        id: `ev_mv_${en.id}_${Date.now()}`,
        type: 'MOVE',
        side: 'ENEMY',
        from: oldCentroid,
        to: newCentroid,
        label: shouldAdvance
          ? `Avance +${actualStep.toFixed(1)}" (1D6=${advanceRoll})`
          : L(`Mueve ${actualStep.toFixed(1)}"`, `Moves ${actualStep.toFixed(1)}"`),
        success: true,
      });

      logs.push(
        L(`IA Movimiento: ${en.name} ${
          shouldAdvance ? `corre (M+${advanceRoll}") ` : 'avanza '
        }${actualStep.toFixed(1)}" ${moveReason}.`, `AI Movement: ${en.name} ${ shouldAdvance ? `runs (M+${advanceRoll}") ` : 'advances ' }${actualStep.toFixed(1)}" ${moveReason}.`)
      );
    }
  }

  return { updatedBases: nextBases, updatedEnemyStates: nextEnemyStates, visualEvents, logs };
}

export function runAiShootingPhase(params: {
  scenario: TrainingScenario;
  allBases: ModelBaseInstance[];
  enemyStates: EnemyRuntimeState[];
  friendlyStates: FriendlyBoardUnitState[];
}): {
  updatedBases: ModelBaseInstance[];
  resolutions: EnemyAttackResolution[];
  visualEvents: BoardVisualEvent[];
  logs: string[];
} {
  const { scenario, allBases, enemyStates, friendlyStates } = params;
  let currentBases = allBases;
  const resolutions: EnemyAttackResolution[] = [];
  const visualEvents: BoardVisualEvent[] = [];
  const logs: string[] = [];

  for (const en of scenario.enemies) {
    const st = enemyStates.find((s) => s.unitId === en.id);
    if (!st || st.inReserve || !st.deployed) continue;

    const enemyLiving = currentBases.filter(
      (b) => b.side === 'ENEMY' && b.unitId === en.id && !b.destroyed
    );
    if (enemyLiving.length === 0) continue;

    const weaponsSet = getEnemyUnitWeapons(en);
    if (weaponsSet.ranged.length === 0) continue;

    // If enemy advanced without ASSAULT weapons, skip shooting
    const hasAssault = weaponsSet.ranged.some((w) => w.abilities.includes('ASSAULT'));
    if (st.advancedThisTurn && !hasAssault) {
      logs.push(L(`IA Disparo: ${en.name} corrió este turno sin armas [ASSAULT].`, `AI Shooting: ${en.name} ran this turn with no [ASSAULT] weapons.`));
      continue;
    }

    const maxRange = weaponsSet.ranged.reduce((m, w) => Math.max(m, w.rangeInches), 0);
    const maxStrength = weaponsSet.ranged.reduce((m, w) => Math.max(m, w.strength), 0);
    const groups = getActiveFriendlyGroups(currentBases, friendlyStates);

    // Score each reachable friendly squad based on weapon efficiency
    let bestTargetId: string | null = null;
    let bestScore = -Infinity;

    for (const grp of groups) {
      const dist = calcClosestUnitDistanceInches(enemyLiving, grp.bases).distanceInches;
      if (dist > maxRange) continue;
      if (
        dist <= ENGAGEMENT_RANGE_INCHES &&
        !en.keywords.includes('VEHICLE') &&
        !en.keywords.includes('MONSTER') &&
        !weaponsSet.ranged.some((w) => w.abilities.includes('CLOSE_QUARTERS'))
      ) {
        continue;
      }

      let score = 50 - dist * 0.5;
      if (maxStrength >= 9 && grp.isVehicleOrElite) score += 30; // Anti-tank hunts Lord Discordant/Terminators/Obliterators
      if (maxStrength <= 5 && !grp.isVehicleOrElite) score += 20; // Anti-infantry hunts Legionaries/Havocs
      if (dist <= maxRange / 2) score += 12; // Melta / Rapid Fire half-range bonus

      if (score > bestScore) {
        bestScore = score;
        bestTargetId = grp.unitId;
      }
    }

    if (!bestTargetId) continue;

    const fromPos = getCentroid(enemyLiving);
    const targetBasesBefore = currentBases.filter(
      (b) => b.side === 'FRIENDLY' && b.unitId === bestTargetId && !b.destroyed
    );
    const toPos = getCentroid(targetBasesBefore);

    const res = resolveEnemyUnitAttack({
      enemy: en,
      allBases: currentBases,
      targetFriendlyUnitId: bestTargetId,
      friendlyStates,
      terrain: scenario.terrain,
      phase: 'SHOOTING',
    });

    if (res.resolution) {
      currentBases = res.updatedBases;
      resolutions.push(res.resolution);
      logs.push(res.resolution.summaryLine);
      visualEvents.push({
        id: `ev_sh_${en.id}_${Date.now()}`,
        type: 'SHOOT',
        side: 'ENEMY',
        from: fromPos,
        to: toPos,
        label:
          res.resolution.totalWoundsInflicted > 0
            ? L(`🔫 ${res.resolution.totalWoundsInflicted}H · ${res.resolution.friendlyModelsDestroyed} bajas`, `🔫 ${res.resolution.totalWoundsInflicted}W · ${res.resolution.friendlyModelsDestroyed} casualties`)
            : '🛡 Bloqueado',
        success: res.resolution.totalWoundsInflicted > 0,
      });
    }
  }

  if (logs.length === 0) {
    logs.push(L('IA Disparo: ninguna unidad enemiga tuvo línea de fuego válida.', 'AI Shooting: no enemy unit had a valid line of fire.'));
  }

  return { updatedBases: currentBases, resolutions, visualEvents, logs };
}

export function runAiChargePhase(params: {
  scenario: TrainingScenario;
  allBases: ModelBaseInstance[];
  enemyStates: EnemyRuntimeState[];
  friendlyStates: FriendlyBoardUnitState[];
  enemyCp: number;
}): {
  updatedBases: ModelBaseInstance[];
  updatedEnemyStates: EnemyRuntimeState[];
  enemyCpRemaining: number;
  visualEvents: BoardVisualEvent[];
  logs: string[];
} {
  const { scenario, allBases, enemyStates, friendlyStates } = params;
  let remainingCp = params.enemyCp;
  let nextBases = allBases.map((b) => ({ ...b, position: { ...b.position } }));
  const nextEnemyStates = enemyStates.map((e) => ({ ...e, chargedThisTurn: false }));
  const visualEvents: BoardVisualEvent[] = [];
  const logs: string[] = [];

  for (const en of scenario.enemies) {
    const st = nextEnemyStates.find((s) => s.unitId === en.id);
    if (!st || st.inReserve || !st.deployed || st.advancedThisTurn) continue;

    const enemyLiving = nextBases.filter(
      (b) => b.side === 'ENEMY' && b.unitId === en.id && !b.destroyed
    );
    if (enemyLiving.length === 0) continue;

    const role = getEnemyTacticalRole(en);
    const groups = getActiveFriendlyGroups(nextBases, friendlyStates);

    let closestGroup = groups[0];
    let closestDist = Infinity;

    for (const grp of groups) {
      const d = calcClosestUnitDistanceInches(enemyLiving, grp.bases).distanceInches;
      if (d < closestDist) {
        closestDist = d;
        closestGroup = grp;
      }
    }

    // Gunline tanks generally avoid suicidal charges unless target is <=5" and squishy
    if (role === 'GUNLINE_SUPPORT' && closestDist > 5.5) {
      continue;
    }

    // Any eligible unit between 2.01" and 12.0" declares a real charge!
    if (closestGroup && closestDist > ENGAGEMENT_RANGE_INCHES && closestDist <= 12.0) {
      let d1 = rollD6();
      let d2 = rollD6();
      let roll = d1 + d2;
      const needed = Math.max(2, Math.ceil(closestDist - 1.5));
      let usedCpReroll = false;

      // Smart AI uses 1 Enemy CP Command Re-roll when a strong Melee/Skirmisher unit misses a key charge!
      if (roll < needed && remainingCp >= 1 && (role === 'MELEE_HUNTER' || needed <= 8)) {
        remainingCp -= 1;
        usedCpReroll = true;
        d1 = rollD6();
        d2 = rollD6();
        roll = d1 + d2;
      }

      const oldCent = getCentroid(enemyLiving);
      const targetCent = getCentroid(closestGroup.bases);

      if (roll >= needed) {
        // Compute exact edge-to-edge vector to closest friendly model so bases end at ~0.8" Engagement Range!
        const pair = calcClosestUnitDistanceInches(enemyLiving, closestGroup.bases);
        const fromPt = pair.fromPos ?? oldCent;
        const toPt = pair.toPos ?? targetCent;
        const dx = toPt.x - fromPt.x;
        const dy = toPt.y - fromPt.y;
        const ptDist = Math.hypot(dx, dy);
        // Move so the edge-to-edge gap closes from closestDist down to 0.75"
        const targetClose = Math.max(0.5, closestDist - 0.75);
        const moveStep = Math.min(roll, targetClose);

        if (ptDist > 0.1) {
          const mx = (dx / ptDist) * moveStep;
          const my = (dy / ptDist) * moveStep;
          nextBases = nextBases.map((b) => {
            if (b.side === 'ENEMY' && b.unitId === en.id && !b.destroyed) {
              return {
                ...b,
                position: {
                  x: Math.max(1.0, Math.min(BOARD_WIDTH_INCHES - 1.0, Number((b.position.x + mx).toFixed(2)))),
                  y: Math.max(1.0, Math.min(BOARD_HEIGHT_INCHES - 1.0, Number((b.position.y + my).toFixed(2)))),
                },
              };
            }
            return b;
          });
        }

        const movedEnemyBases = nextBases.filter(
          (b) => b.side === 'ENEMY' && b.unitId === en.id && !b.destroyed
        );
        const newCent = getCentroid(movedEnemyBases);
        st.chargedThisTurn = true;

        visualEvents.push({
          id: `ev_chg_${en.id}_${Date.now()}`,
          type: 'CHARGE',
          side: 'ENEMY',
          from: oldCent,
          to: newCent,
          label: L(`⚔ Carga 2D6=${roll}" (${needed}+)${usedCpReroll ? ' [Re-roll CP]' : ''} ¡TRABA!`, `⚔ Charge 2D6=${roll}" (${needed}+)${usedCpReroll ? ' [CP Re-roll]' : ''} ENGAGED!`),
          success: true,
        });

        logs.push(
          L(`IA Carga EXITOSA: ${en.name} saca 2D6[${d1}+${d2}]=${roll}" (pedía ${needed}+${
            usedCpReroll ? ' tras gastar 1 CP en Command Re-roll' : ''
          }) y carga contra ${closestGroup.name}!`, `AI Charge SUCCESSFUL: ${en.name} rolls 2D6[${d1}+${d2}]=${roll}" (needed ${needed}+${ usedCpReroll ? ' after spending 1 CP on Command Re-roll' : '' }) and charges ${closestGroup.name}!`)
        );
      } else {
        visualEvents.push({
          id: `ev_chgfail_${en.id}_${Date.now()}`,
          type: 'CHARGE',
          side: 'ENEMY',
          from: oldCent,
          to: targetCent,
          label: L(`❌ Carga ${roll}" vs ${needed}+${usedCpReroll ? ' [CP]' : ''}`, `❌ Charge ${roll}" vs ${needed}+${usedCpReroll ? ' [CP]' : ''}`),
          success: false,
        });

        logs.push(
          L(`IA Carga FALLIDA: ${en.name} saca 2D6[${d1}+${d2}]=${roll}" vs ${needed}+${
            usedCpReroll ? ' (gastó 1 CP en Command Re-roll)' : ''
          } hacia ${closestGroup.name}.`, `AI Charge FAILED: ${en.name} rolls 2D6[${d1}+${d2}]=${roll}" vs ${needed}+${ usedCpReroll ? ' (spent 1 CP on Command Re-roll)' : '' } towards ${closestGroup.name}.`)
        );
      }
    }
  }

  if (logs.length === 0) {
    logs.push(L('IA Carga: ninguna unidad enemiga estaba a ≤12.0" sin haber avanzado.', 'AI Charge: no enemy unit was within 12.0" without having advanced.'));
  }

  return {
    updatedBases: nextBases,
    updatedEnemyStates: nextEnemyStates,
    enemyCpRemaining: remainingCp,
    visualEvents,
    logs,
  };
}

export function runAiFightPhase(params: {
  scenario: TrainingScenario;
  allBases: ModelBaseInstance[];
  enemyStates: EnemyRuntimeState[];
  friendlyStates: FriendlyBoardUnitState[];
}): {
  updatedBases: ModelBaseInstance[];
  resolutions: EnemyAttackResolution[];
  visualEvents: BoardVisualEvent[];
  logs: string[];
} {
  const { scenario, allBases, enemyStates, friendlyStates } = params;
  let currentBases = allBases;
  const resolutions: EnemyAttackResolution[] = [];
  const visualEvents: BoardVisualEvent[] = [];
  const logs: string[] = [];

  // Chargers with Fights First strike before ongoing engaged enemies
  const orderedEnemies = [...scenario.enemies].sort((a, b) => {
    const sa = enemyStates.find((s) => s.unitId === a.id)?.chargedThisTurn ? 1 : 0;
    const sb = enemyStates.find((s) => s.unitId === b.id)?.chargedThisTurn ? 1 : 0;
    return sb - sa;
  });

  for (const en of orderedEnemies) {
    const st = enemyStates.find((s) => s.unitId === en.id);
    if (!st || st.inReserve || !st.deployed) continue;

    const enemyLiving = currentBases.filter(
      (b) => b.side === 'ENEMY' && b.unitId === en.id && !b.destroyed
    );
    if (enemyLiving.length === 0) continue;

    const groups = getActiveFriendlyGroups(currentBases, friendlyStates);
    let engagedFriendlyId: string | null = null;
    let engagedCent: BoardPosition | null = null;

    for (const grp of groups) {
      const d = calcClosestUnitDistanceInches(enemyLiving, grp.bases);
      if (d.distanceInches <= ENGAGEMENT_RANGE_INCHES + 0.1) {
        engagedFriendlyId = grp.unitId;
        engagedCent = getCentroid(grp.bases);
        break;
      }
    }

    if (!engagedFriendlyId || !engagedCent) continue;

    const res = resolveEnemyUnitAttack({
      enemy: en,
      allBases: currentBases,
      targetFriendlyUnitId: engagedFriendlyId,
      friendlyStates,
      terrain: scenario.terrain,
      phase: 'FIGHT',
    });

    if (res.resolution) {
      currentBases = res.updatedBases;
      resolutions.push(res.resolution);
      logs.push(
        `${st.chargedThisTurn ? '[Fights First] ' : ''}${res.resolution.summaryLine}`
      );
      visualEvents.push({
        id: `ev_mel_${en.id}_${Date.now()}`,
        type: 'MELEE',
        side: 'ENEMY',
        from: getCentroid(enemyLiving),
        to: engagedCent,
        label: L(`💥 ${res.resolution.totalWoundsInflicted}H CaC · ${res.resolution.friendlyModelsDestroyed} bajas`, `💥 ${res.resolution.totalWoundsInflicted}W melee · ${res.resolution.friendlyModelsDestroyed} casualties`),
        success: true,
      });
    }
  }

  if (logs.length === 0) {
    logs.push(L('IA Combate: sin combates activos en Zona de Amenaza (≤2.0").', 'AI Fight: no active fights in Engagement Range (≤2.0").'));
  }

  return { updatedBases: currentBases, resolutions, visualEvents, logs };
}

