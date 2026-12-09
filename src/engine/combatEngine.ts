import {
  ANARCHIST_WIND_UNITS,
  FORMATION_PRESETS,
  RENEGADE_STRATAGEMS,
} from '../data/anarchistWindArmy';
import {
  getModelRoleTagForLoadout,
  hasActiveChaosIcon,
  resolveUnitConfiguredWeapons,
} from '../data/wargear';
import {
  ActiveCombatResolution,
  BoardPosition,
  CoherencyStatus,
  DarkPactChoice,
  DeploymentMapType,
  DiceExpr,
  DieOutcome,
  EnemyRuntimeState,
  EnemyUnitInScenario,
  ExplanatoryRuleNote,
  FriendlyBoardUnitState,
  FriendlyUnitTemplate,
  ModelBaseInstance,
  MovementAlert,
  ObjectiveMarker,
  StratagemSuggestion,
  TerrainZone,
  TrainingScenario,
  TurnPhase,
  WeaponProfile,
} from '../types/warhammer';
import { L } from '../i18n';

export const BOARD_WIDTH_INCHES = 60;
export const BOARD_HEIGHT_INCHES = 44;
export const ENGAGEMENT_RANGE_INCHES = 2.0; // 11th Edition
export const COHERENCY_RANGE_INCHES = 2.0; // Official GW horizontal coherency
export const DEEP_STRIKE_MIN_DISTANCE_INCHES = 9.0; // Official >9" Deep Strike distance

export function mmToRadiusInches(mm: number): number {
  return mm / 25.4 / 2;
}

export function getModelRadiusInches(baseMm: number, ovalDimsMm?: [number, number]): number {
  if (ovalDimsMm) {
    return (ovalDimsMm[0] + ovalDimsMm[1]) / 2 / 25.4 / 2;
  }
  return mmToRadiusInches(baseMm);
}

export function calcBaseEdgeDistanceInches(
  posA: BoardPosition,
  baseMmA: number,
  posB: BoardPosition,
  baseMmB: number,
  ovalA?: [number, number],
  ovalB?: [number, number]
): number {
  const dx = posA.x - posB.x;
  const dy = posA.y - posB.y;
  const centerDist = Math.hypot(dx, dy);
  const edgeDist =
    centerDist -
    getModelRadiusInches(baseMmA, ovalA) -
    getModelRadiusInches(baseMmB, ovalB);
  return Math.max(0, Number(edgeDist.toFixed(2)));
}

export function calcClosestUnitDistanceInches(
  attackerBases: ModelBaseInstance[],
  targetBases: ModelBaseInstance[]
): {
  distanceInches: number;
  fromPos: BoardPosition | null;
  toPos: BoardPosition | null;
} {
  const livingA = attackerBases.filter((b) => !b.destroyed);
  const livingB = targetBases.filter((b) => !b.destroyed);
  if (livingA.length === 0 || livingB.length === 0) {
    return { distanceInches: 99, fromPos: null, toPos: null };
  }

  let minD = Infinity;
  let fromPos = livingA[0].position;
  let toPos = livingB[0].position;

  for (const a of livingA) {
    for (const b of livingB) {
      const d = calcBaseEdgeDistanceInches(
        a.position,
        a.baseMm,
        b.position,
        b.baseMm,
        a.ovalDimsMm,
        b.ovalDimsMm
      );
      if (d < minD) {
        minD = d;
        fromPos = a.position;
        toPos = b.position;
      }
    }
  }
  return { distanceInches: minD, fromPos, toPos };
}

export function isBaseInCover(
  pos: BoardPosition,
  baseMm: number,
  terrain: TerrainZone[],
  isInfantry: boolean
): boolean {
  if (!isInfantry) return false;
  const r = mmToRadiusInches(baseMm) * 0.5;
  return terrain.some((t) => {
    if (!t.providesCover) return false;
    let lx = pos.x;
    let ly = pos.y;
    if (t.angleDeg) {
      const cx = t.x + t.width / 2;
      const cy = t.y + t.height / 2;
      const rad = (-t.angleDeg * Math.PI) / 180;
      const dx = pos.x - cx;
      const dy = pos.y - cy;
      lx = cx + dx * Math.cos(rad) - dy * Math.sin(rad);
      ly = cy + dx * Math.sin(rad) + dy * Math.cos(rad);
    }
    return (
      lx + r >= t.x &&
      lx - r <= t.x + t.width &&
      ly + r >= t.y &&
      ly - r <= t.y + t.height
    );
  });
}

export function isUnitInCover(
  bases: ModelBaseInstance[],
  terrain: TerrainZone[],
  isInfantry: boolean
): boolean {
  if (!isInfantry) return false;
  return bases
    .filter((b) => !b.destroyed)
    .some((b) => isBaseInCover(b.position, b.baseMm, terrain, true));
}

export function isUnitOnObjective(
  bases: ModelBaseInstance[],
  objectives: ObjectiveMarker[]
): boolean {
  return bases
    .filter((b) => !b.destroyed)
    .some((b) =>
      objectives.some(
        (obj) =>
          Math.hypot(b.position.x - obj.x, b.position.y - obj.y) -
            getModelRadiusInches(b.baseMm, b.ovalDimsMm) <=
          obj.radiusInches
      )
    );
}

export interface ObjectiveControlSummary {
  objectiveId: string;
  label: string;
  friendlyOc: number;
  enemyOc: number;
  controller: 'ANARCHIST_WIND' | 'ENEMY' | 'CONTESTED' | 'UNCONTROLLED';
}

export function computeObjectivesControl(
  allBases: ModelBaseInstance[],
  objectives: ObjectiveMarker[]
): ObjectiveControlSummary[] {
  return objectives.map((obj) => {
    let friendlyOc = 0;
    let enemyOc = 0;

    for (const b of allBases) {
      if (b.destroyed) continue;
      const dist =
        Math.hypot(b.position.x - obj.x, b.position.y - obj.y) -
        getModelRadiusInches(b.baseMm, b.ovalDimsMm);
      if (dist <= obj.radiusInches) {
        if (b.side === 'FRIENDLY') friendlyOc += b.oc;
        else enemyOc += b.oc;
      }
    }

    let controller: ObjectiveControlSummary['controller'] = 'UNCONTROLLED';
    if (friendlyOc > enemyOc) controller = 'ANARCHIST_WIND';
    else if (enemyOc > friendlyOc) controller = 'ENEMY';
    else if (friendlyOc > 0 && friendlyOc === enemyOc) controller = 'CONTESTED';

    return {
      objectiveId: obj.id,
      label: obj.label,
      friendlyOc,
      enemyOc,
      controller,
    };
  });
}

// Arrange N models in compact 2-to-5-column grid guaranteeing 7+ coherency (<=2" of 2 neighbors)
export function generateCoherentClusterOffsets(
  count: number,
  baseMm: number,
  hasLeaderOffset?: boolean
): BoardPosition[] {
  const diameter = (baseMm / 25.4) * 1.18; // tight 0.2" gap between bases
  const cols = count >= 12 ? 5 : count >= 6 ? 4 : count >= 3 ? 3 : count;
  const rows = Math.ceil(count / Math.max(1, cols));
  const offsets: BoardPosition[] = [];

  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const x = (col - (cols - 1) / 2) * diameter;
    const y = (row - (rows - 1) / 2) * diameter;
    offsets.push({ x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) });
  }

  if (hasLeaderOffset) {
    offsets.push({
      x: Number(((-(cols - 1) / 2 - 1) * diameter).toFixed(2)),
      y: 0,
    });
  }

  return offsets;
}

function adaptAnchorToDeploymentMap(
  anchor: BoardPosition,
  deploymentMap: DeploymentMapType = 'Hammer and Anvil'
): BoardPosition {
  if (deploymentMap === 'Dawn of War') {
    // Top 12" strip: map preset x (5..18) -> y (3..10), preset y (4..40) -> x (7..53)
    const nx = 6 + ((anchor.y - 4) / 36) * 48;
    const ny = 3.2 + ((Math.min(18, Math.max(4, anchor.x)) - 4) / 14) * 6.5;
    return {
      x: Math.max(3, Math.min(57, Number(nx.toFixed(2)))),
      y: Math.max(2.2, Math.min(10.2, Number(ny.toFixed(2)))),
    };
  }
  if (deploymentMap === 'Search and Destroy') {
    // Top-left quadrant (x: 0..29, y: 0..21) outside 9" center circle around (30,22)
    let nx = Math.max(3.5, Math.min(24.5, 3 + (anchor.x / 18) * 19));
    let ny = Math.max(3.0, Math.min(19.0, 2.5 + (anchor.y / 44) * 16));
    const d = Math.hypot(nx - 30, ny - 22);
    if (d < 10.8) {
      nx = Math.max(3.5, nx - 4.5);
      ny = Math.max(3.0, ny - 3.5);
    }
    return { x: Number(nx.toFixed(2)), y: Number(ny.toFixed(2)) };
  }
  if (deploymentMap === 'Crucible of Battle') {
    // Triángulo oficial: rojo <= 30 - (y/44)*30 (con 2" de margen)
    const ny = Math.max(3.2, Math.min(34, anchor.y * 0.78));
    const maxRedX = 28 - (ny / 44) * 30;
    const nx = Math.max(2.5, Math.min(maxRedX, (anchor.x / 18) * Math.max(6, maxRedX)));
    return { x: Number(nx.toFixed(2)), y: Number(ny.toFixed(2)) };
  }
  if (deploymentMap === 'Sweeping Engagement') {
    const nx = Math.min(15.5, anchor.x);
    return { x: Number(nx.toFixed(2)), y: anchor.y };
  }
  return anchor;
}

export function spawnFriendlyModelBases(
  friendlyStates: FriendlyBoardUnitState[],
  presetId: string,
  deploymentMap: DeploymentMapType = 'Hammer and Anvil'
): ModelBaseInstance[] {
  const preset =
    FORMATION_PRESETS.find((f) => f.id === presetId) ?? FORMATION_PRESETS[0];
  const bases: ModelBaseInstance[] = [];

  for (const unit of ANARCHIST_WIND_UNITS) {
    const state = friendlyStates.find((s) => s.unitId === unit.id);
    const rawAnchor = preset.positions[unit.id] ?? { x: 10, y: 22 };
    const anchor = adaptAnchorToDeploymentMap(rawAnchor, deploymentMap);

    // If this unit is an attached leader, spawn next to its host squad anchor
    const hostRawAnchor = state?.attachedToId
      ? preset.positions[state.attachedToId] ?? rawAnchor
      : rawAnchor;
    const hostAnchor = adaptAnchorToDeploymentMap(hostRawAnchor, deploymentMap);

    const offsets = generateCoherentClusterOffsets(
      unit.modelsCount,
      unit.baseMm
    );

    for (let i = 0; i < unit.modelsCount; i++) {
      const off = offsets[i];
      const posX = state?.attachedToId
        ? hostAnchor.x - (deploymentMap === 'Dawn of War' ? 0 : 1.9)
        : anchor.x + off.x;
      const posY = state?.attachedToId
        ? hostAnchor.y +
          (deploymentMap === 'Dawn of War'
            ? -1.6
            : unit.id === 'master_of_executions'
              ? 0.6
              : -0.6)
        : anchor.y + off.y;

      const roleTag = getModelRoleTagForLoadout(unit.id, i, state);

      const initialPos = {
        x: Math.max(1, Math.min(BOARD_WIDTH_INCHES - 1, Number(posX.toFixed(2)))),
        y: Math.max(1, Math.min(BOARD_HEIGHT_INCHES - 1, Number(posY.toFixed(2)))),
      };

      bases.push({
        id: `fr_${unit.id}_${i}`,
        side: 'FRIENDLY',
        unitId: unit.id,
        modelIndex: i,
        label:
          unit.modelsCount === 1
            ? unit.name
            : `${unit.name.split(' (')[0]} #${i + 1}`,
        baseMm: unit.baseMm,
        ovalDimsMm: unit.ovalDimsMm,
        position: initialPos,
        turnStartPosition: { ...initialPos },
        isLeader: unit.keywords.includes('CHARACTER'),
        maxWounds: unit.stats.woundsPerModel,
        currentWounds: unit.stats.woundsPerModel,
        destroyed: false,
        oc: unit.stats.oc,
        roleTag,
      });
    }
  }

  return bases;
}

export function syncFriendlyBasesWithLoadouts(
  bases: ModelBaseInstance[],
  friendlyStates: FriendlyBoardUnitState[]
): ModelBaseInstance[] {
  const stateMap = new Map(friendlyStates.map((s) => [s.unitId, s]));
  return bases.map((b) => {
    if (b.side !== 'FRIENDLY') return b;
    const st = stateMap.get(b.unitId);
    const updatedTag = getModelRoleTagForLoadout(b.unitId, b.modelIndex, st);
    return { ...b, roleTag: updatedTag };
  });
}

export function spawnEnemyModelBases(scenario: TrainingScenario): ModelBaseInstance[] {
  const bases: ModelBaseInstance[] = [];

  for (const en of scenario.enemies) {
    const offsets = generateCoherentClusterOffsets(
      en.modelsCount,
      en.baseMm,
      Boolean(en.leaderProfile)
    );

    for (let i = 0; i < en.modelsCount; i++) {
      const off = offsets[i];
      const ePos = {
        x: Math.max(1, Math.min(BOARD_WIDTH_INCHES - 1, Number((en.position.x + off.x).toFixed(2)))),
        y: Math.max(1, Math.min(BOARD_HEIGHT_INCHES - 1, Number((en.position.y + off.y).toFixed(2)))),
      };
      bases.push({
        id: `en_${en.id}_${i}`,
        side: 'ENEMY',
        unitId: en.id,
        modelIndex: i,
        label:
          en.modelsCount === 1
            ? en.name
            : `${en.name.split(' (')[0]} #${i + 1}`,
        baseMm: en.baseMm,
        ovalDimsMm: en.ovalDimsMm,
        position: ePos,
        turnStartPosition: { ...ePos },
        isLeader: false,
        maxWounds: en.stats.woundsPerModel,
        currentWounds: en.stats.woundsPerModel,
        destroyed: false,
        oc: en.stats.oc,
      });
    }

    if (en.leaderProfile) {
      const leaderOff = offsets[offsets.length - 1];
      const lPos = {
        x: Math.max(1, Math.min(BOARD_WIDTH_INCHES - 1, Number((en.position.x + leaderOff.x).toFixed(2)))),
        y: Math.max(1, Math.min(BOARD_HEIGHT_INCHES - 1, Number((en.position.y + leaderOff.y).toFixed(2)))),
      };
      bases.push({
        id: `en_${en.id}_leader`,
        side: 'ENEMY',
        unitId: en.id,
        modelIndex: en.modelsCount,
        label: en.leaderProfile.name,
        baseMm: en.leaderProfile.baseMm,
        position: lPos,
        turnStartPosition: { ...lPos },
        isLeader: true,
        maxWounds: en.leaderProfile.stats.woundsPerModel,
        currentWounds: en.leaderProfile.stats.woundsPerModel,
        destroyed: false,
        oc: en.leaderProfile.stats.oc,
        roleTag: 'LDR',
      });
    }
  }

  return bases;
}

// Official Warhammer 40K Unit Coherency Rules:
// - 1 model: always coherent
// - 2..6 living models: every model <= 2.0" of >= 1 other living model + single connected component
// - 7+ living models: every model <= 2.0" of >= 2 other living models + single connected component
export function checkGroupCoherency(
  groupBases: ModelBaseInstance[],
  unitId: string,
  unitName: string,
  side: 'FRIENDLY' | 'ENEMY'
): CoherencyStatus {
  const living = groupBases.filter((b) => !b.destroyed);
  const livingCount = living.length;
  const requiredNeighbors = livingCount >= 7 ? 2 : livingCount >= 2 ? 1 : 0;

  if (livingCount <= 1) {
    return {
      unitId,
      unitName,
      side,
      livingCount,
      requiredNeighbors: 0,
      isCoherent: true,
      brokenModelIds: [],
      links: [],
    };
  }

  const adj: Map<string, string[]> = new Map();
  for (const m of living) adj.set(m.id, []);
  const links: Array<[string, string]> = [];

  for (let i = 0; i < living.length; i++) {
    for (let j = i + 1; j < living.length; j++) {
      const a = living[i];
      const b = living[j];
      const dist = calcBaseEdgeDistanceInches(
        a.position,
        a.baseMm,
        b.position,
        b.baseMm,
        a.ovalDimsMm,
        b.ovalDimsMm
      );
      if (dist <= COHERENCY_RANGE_INCHES + 0.02) {
        adj.get(a.id)!.push(b.id);
        adj.get(b.id)!.push(a.id);
        links.push([a.id, b.id]);
      }
    }
  }

  // BFS connectivity check
  const visited = new Set<string>();
  const queue: string[] = [living[0].id];
  visited.add(living[0].id);
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const nxt of adj.get(cur) ?? []) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push(nxt);
      }
    }
  }

  const brokenSet = new Set<string>();
  for (const m of living) {
    const deg = adj.get(m.id)?.length ?? 0;
    if (deg < requiredNeighbors) {
      brokenSet.add(m.id);
    }
  }

  const isConnected = visited.size === livingCount;
  if (!isConnected) {
    for (const m of living) {
      if (!visited.has(m.id)) brokenSet.add(m.id);
    }
  }

  const isCoherent = brokenSet.size === 0 && isConnected;
  let reason: string | undefined;
  if (!isCoherent) {
    if (!isConnected && brokenSet.size === 0) {
      reason = L('Unidad dividida en subgrupos desconectados (>2.0").', 'Unit split into disconnected subgroups (>2.0").');
    } else if (livingCount >= 7) {
      reason = L(`${brokenSet.size} peana(s) sin 2 vecinas a ≤2.0" (regla 7+ minis).`, `${brokenSet.size} base(s) without 2 neighbours within 2.0" (7+ model rule).`);
    } else {
      reason = L(`${brokenSet.size} peana(s) aislada(s) a >2.0" de su unidad.`, `${brokenSet.size} base(s) isolated >2.0" from their unit.`);
    }
  }

  return {
    unitId,
    unitName,
    side,
    livingCount,
    requiredNeighbors,
    isCoherent,
    brokenModelIds: Array.from(brokenSet),
    links,
    reason,
  };
}

export function evaluateAllUnitsCoherency(
  allBases: ModelBaseInstance[],
  friendlyStates: FriendlyBoardUnitState[],
  scenario: TrainingScenario
): CoherencyStatus[] {
  const results: CoherencyStatus[] = [];

  // Friendly units (grouped with attached leaders!)
  for (const unit of ANARCHIST_WIND_UNITS) {
    const st = friendlyStates.find((s) => s.unitId === unit.id);
    if (st?.attachedToId) continue; // evaluated inside host squad

    const attachedLeaderStates = friendlyStates.filter(
      (s) => s.attachedToId === unit.id
    );
    const groupIds = new Set([unit.id, ...attachedLeaderStates.map((l) => l.unitId)]);
    const groupBases = allBases.filter(
      (b) => b.side === 'FRIENDLY' && groupIds.has(b.unitId)
    );
    const leaderNames = attachedLeaderStates
      .map((l) => ANARCHIST_WIND_UNITS.find((u) => u.id === l.unitId)?.name)
      .filter(Boolean);

    const displayName =
      leaderNames.length > 0 ? `${unit.name} + ${leaderNames.join(', ')}` : unit.name;

    results.push(checkGroupCoherency(groupBases, unit.id, displayName, 'FRIENDLY'));
  }

  // Enemy units
  for (const en of scenario.enemies) {
    const groupBases = allBases.filter(
      (b) => b.side === 'ENEMY' && b.unitId === en.id
    );
    results.push(checkGroupCoherency(groupBases, en.id, en.name, 'ENEMY'));
  }

  return results;
}

export function regroupBrokenUnitBases(
  allBases: ModelBaseInstance[],
  unitId: string,
  side: 'FRIENDLY' | 'ENEMY',
  friendlyStates: FriendlyBoardUnitState[]
): ModelBaseInstance[] {
  const attachedLeaders =
    side === 'FRIENDLY'
      ? friendlyStates.filter((s) => s.attachedToId === unitId).map((s) => s.unitId)
      : [];
  const groupIds = new Set([unitId, ...attachedLeaders]);
  const living = allBases.filter(
    (b) => b.side === side && groupIds.has(b.unitId) && !b.destroyed
  );
  if (living.length <= 1) return allBases;

  // Use average position of living bases as cluster center
  const cx = living.reduce((s, b) => s + b.position.x, 0) / living.length;
  const cy = living.reduce((s, b) => s + b.position.y, 0) / living.length;
  const maxMm = Math.max(...living.map((b) => b.baseMm));
  const offsets = generateCoherentClusterOffsets(living.length, maxMm);

  const posMap = new Map<string, BoardPosition>();
  living.forEach((b, idx) => {
    posMap.set(b.id, {
      x: Math.max(1, Math.min(BOARD_WIDTH_INCHES - 1, Number((cx + offsets[idx].x).toFixed(2)))),
      y: Math.max(1, Math.min(BOARD_HEIGHT_INCHES - 1, Number((cy + offsets[idx].y).toFixed(2)))),
    });
  });

  return allBases.map((b) =>
    posMap.has(b.id) ? { ...b, position: posMap.get(b.id)! } : b
  );
}

// ---------- DICE & COMBAT MATH ----------

export function rollD6(): number {
  return Math.floor(Math.random() * 6) + 1;
}

export function rollD3(): number {
  return Math.floor(Math.random() * 3) + 1;
}

export function resolveDiceExpr(expr: DiceExpr): { total: number; detail: string } {
  if (typeof expr === 'number') return { total: expr, detail: `${expr}` };
  if (expr === 'D3') {
    const r = rollD3();
    return { total: r, detail: `D3(${r})` };
  }
  if (expr === 'D3+2') {
    const r = rollD3();
    return { total: r + 2, detail: `D3(${r})+2=${r + 2}` };
  }
  if (expr === 'D6+6') {
    const r = rollD6();
    return { total: r + 6, detail: `D6(${r})+6=${r + 6}` };
  }
  if (expr === '2D6') {
    const a = rollD6();
    const b = rollD6();
    return { total: a + b, detail: `2D6(${a}+${b})=${a + b}` };
  }
  if (expr === 'D3+3') {
    const r = rollD3();
    return { total: r + 3, detail: `D3(${r})+3=${r + 3}` };
  }
  if (expr === 'D6') {
    const r = rollD6();
    return { total: r, detail: `D6(${r})` };
  }
  if (expr === 'D6+1') {
    const r = rollD6();
    return { total: r + 1, detail: `D6(${r})+1=${r + 1}` };
  }
  if (expr === 'D6+2') {
    const r = rollD6();
    return { total: r + 2, detail: `D6(${r})+2=${r + 2}` };
  }
  if (expr === 'D6+3') {
    const r = rollD6();
    return { total: r + 3, detail: `D6(${r})+3=${r + 3}` };
  }
  return { total: 1, detail: '1' };
}

export function avgDiceExpr(expr: DiceExpr): number {
  if (typeof expr === 'number') return expr;
  if (expr === 'D3') return 2;
  if (expr === 'D3+3') return 5;
  if (expr === 'D3+2') return 4;
  if (expr === 'D6+6') return 9.5;
  if (expr === '2D6') return 7;
  if (expr === 'D6') return 3.5;
  if (expr === 'D6+1') return 4.5;
  if (expr === 'D6+2') return 5.5;
  if (expr === 'D6+3') return 6.5;
  return 1;
}

export function requiredWoundRoll(strength: number, toughness: number): number {
  if (strength >= toughness * 2) return 2;
  if (strength > toughness) return 3;
  if (strength === toughness) return 4;
  if (strength * 2 <= toughness) return 6;
  return 5;
}

export interface EffectiveWeaponEntry {
  ownerUnitId: string;
  ownerName: string;
  weapon: WeaponProfile;
  attacksCountTotal: number;
  inRange: boolean;
  inHalfRange: boolean;
  effectiveAp: number;
  effectiveDamageAvg: number;
  hitModifier: number;
  woundModifier: number;
  rerollAllHits: boolean;
  rerollFailedWounds: boolean;
  rerollWoundOnes: boolean;
  hasPrecision: boolean;
  hasDevastating: boolean;
  hasLethal: boolean;
  hasSustained1: boolean;
  antiThreshold: number | null;
}

export function gatherEffectiveWeapons(params: {
  attackerState: FriendlyBoardUnitState;
  allFriendlyStates: FriendlyBoardUnitState[];
  attackerBases: ModelBaseInstance[];
  targetBases: ModelBaseInstance[];
  enemyTemplate: EnemyUnitInScenario;
  enemyRuntime: EnemyRuntimeState;
  terrain: TerrainZone[];
  objectives: ObjectiveMarker[];
  phase: 'SHOOTING' | 'FIGHT';
  darkPact: DarkPactChoice;
  stratagemUsed: string | null;
  enhancementId: string;
  enhancementHolderId: string;
}): {
  entries: EffectiveWeaponEntry[];
  distanceInches: number;
  targetInCover: boolean;
  targetOnObjective: boolean;
  attachedLeader: FriendlyUnitTemplate | null;
} {
  const {
    attackerState,
    allFriendlyStates,
    attackerBases,
    targetBases,
    enemyTemplate,
    enemyRuntime,
    terrain,
    objectives,
    phase,
    darkPact,
    stratagemUsed,
    enhancementId,
    enhancementHolderId,
  } = params;

  const baseUnit = ANARCHIST_WIND_UNITS.find((u) => u.id === attackerState.unitId)!;
  const attachedLeaderState = allFriendlyStates.find(
    (s) => s.attachedToId === attackerState.unitId
  );
  const attachedLeader = attachedLeaderState
    ? ANARCHIST_WIND_UNITS.find((u) => u.id === attachedLeaderState.unitId) ?? null
    : null;

  const { distanceInches } = calcClosestUnitDistanceInches(attackerBases, targetBases);

  const targetInCover = isUnitInCover(
    targetBases,
    terrain,
    enemyTemplate.keywords.includes('INFANTRY')
  );
  const targetOnObjective = isUnitOnObjective(targetBases, objectives);

  const livingBodyguard = targetBases.filter((d) => !d.destroyed && !d.isLeader).length;
  const livingTotal = targetBases.filter((d) => !d.destroyed).length;
  const enemyLostModels = targetBases.some(
    (d) => d.destroyed || d.currentWounds < d.maxWounds
  );
  const enemyBelowHalf = livingTotal <= Math.floor(targetBases.length / 2);

  const targetIsVehicle = enemyTemplate.keywords.includes('VEHICLE');
  const targetIsInfantry = enemyTemplate.keywords.includes('INFANTRY');
  const targetIsPsyker =
    enemyTemplate.keywords.includes('PSYKER') ||
    Boolean(enemyTemplate.leaderProfile?.keywords.includes('PSYKER'));

  const unitSources: { unit: FriendlyUnitTemplate; state: FriendlyBoardUnitState }[] = [
    { unit: baseUnit, state: attackerState },
  ];
  if (attachedLeader && attachedLeaderState) {
    unitSources.push({ unit: attachedLeader, state: attachedLeaderState });
  }

  const entries: EffectiveWeaponEntry[] = [];

  for (const src of unitSources) {
    const livingIndices = new Set(
      attackerBases
        .filter((b) => b.side === 'FRIENDLY' && b.unitId === src.unit.id && !b.destroyed)
        .map((b) => b.modelIndex)
    );
    const configuredWeapons = resolveUnitConfiguredWeapons(
      src.unit,
      src.state,
      attackerBases.some((b) => b.unitId === src.unit.id) ? livingIndices : undefined
    );

    for (const weapon of configuredWeapons) {
      if (phase === 'SHOOTING' && weapon.type !== 'RANGED') continue;
      if (phase === 'FIGHT' && weapon.type !== 'MELEE') continue;

      const isIndirectFire =
        weapon.type === 'RANGED' &&
        (weapon.abilities.includes('INDIRECT_FIRE') ||
          (src.unit.id === 'obliterators' && src.state.warpArtilleryActiveThisPhase));

      const effectiveRange = weapon.rangeInches;
      const canShootDespiteAdvance =
        !src.state.advanced || weapon.abilities.includes('ASSAULT');
      const canShootDespiteFallback =
        !src.state.fellBack ||
        (enhancementId === 'tyrants_lash' &&
          (enhancementHolderId === src.unit.id ||
            enhancementHolderId === attachedLeader?.id));

      const inRange =
        weapon.type === 'MELEE'
          ? distanceInches <= ENGAGEMENT_RANGE_INCHES
          : !src.state.inReserve &&
            canShootDespiteAdvance &&
            canShootDespiteFallback &&
            distanceInches <= effectiveRange &&
            (distanceInches > ENGAGEMENT_RANGE_INCHES ||
              weapon.abilities.includes('CLOSE_QUARTERS'));

      const inHalfRange =
        weapon.type === 'RANGED' && distanceInches <= weapon.rangeInches / 2;

      let perModelAttacks = avgDiceExpr(weapon.attacks);
      if (weapon.abilities.includes('RAPID_FIRE_1') && inHalfRange) perModelAttacks += 1;
      if (weapon.abilities.includes('RAPID_FIRE_2') && inHalfRange) perModelAttacks += 2;
      if (weapon.abilities.includes('CLEAVE_1')) {
        perModelAttacks += Math.floor(livingBodyguard / 5);
      }
      if (weapon.abilities.includes('BLAST')) {
        perModelAttacks += Math.floor(livingTotal / 5);
      }

      const totalExpectedAttacks = perModelAttacks * weapon.countInUnit;
      const objectiveApBonus = targetOnObjective ? -1 : 0;
      const effectiveAp = weapon.ap + objectiveApBonus;

      const ignoresCover =
        weapon.abilities.includes('IGNORES_COVER') ||
        weapon.abilities.includes('IGNORES_HIT_MODS') ||
        Boolean(src.unit.hasStabilisationTalons);

      let hitModifier = 0;
      if (weapon.type === 'RANGED' && targetInCover && !ignoresCover) hitModifier -= 1;
      if (isIndirectFire && targetInCover && !ignoresCover) {
        // Indirect Fire in 11th Ed incurs -1 to hit and target benefits from cover (capped at -1 total)
        hitModifier = -1;
      }
      if (weapon.abilities.includes('HEAVY') && src.state.movedInches <= 3) hitModifier += 1;
      if (weapon.abilities.includes('PSYCHIC') && src.state.sacrificialDaggerActive) {
        hitModifier += 1;
      }
      hitModifier = Math.max(-1, Math.min(1, hitModifier));

      let woundModifier = 0;
      if (weapon.type === 'MELEE' && weapon.abilities.includes('LANCE') && src.state.charged) {
        woundModifier += 1;
      }
      if (weapon.abilities.includes('PSYCHIC') && src.state.sacrificialDaggerActive) {
        woundModifier += 1;
      }
      woundModifier = Math.max(-1, Math.min(1, woundModifier));

      const hasDespoilers = src.unit.id === 'chaos_terminators' && darkPact !== 'NONE';
      const hasButcherHit =
        src.unit.id === 'master_of_executions' && phase === 'FIGHT' && enemyLostModels;
      const hasDreadReaver =
        enhancementId === 'dread_reaver' &&
        (enhancementHolderId === src.unit.id || enhancementHolderId === attachedLeader?.id) &&
        phase === 'FIGHT';
      const hasRuinousRaid = stratagemUsed === 'ruinous_raid' && targetOnObjective;

      const rerollAllHits = hasDespoilers || hasButcherHit || hasDreadReaver || hasRuinousRaid;

      const hasVeteransAll =
        src.unit.id === 'legionaries' && phase === 'FIGHT' && targetOnObjective;
      const hasVeteransOnes =
        src.unit.id === 'legionaries' && phase === 'FIGHT' && !targetOnObjective;
      const hasButcherWound =
        src.unit.id === 'master_of_executions' && phase === 'FIGHT' && enemyBelowHalf;
      const hasSpiritThief =
        phase === 'SHOOTING' && enemyRuntime.spiritThiefMarked && targetIsVehicle;

      const hasTwinLinked = weapon.abilities.includes('TWIN_LINKED');

      const rerollFailedWounds =
        hasVeteransAll || hasButcherWound || hasDreadReaver || hasRuinousRaid || hasTwinLinked;
      const rerollWoundOnes = hasVeteransOnes || hasSpiritThief;

      const hasPrecision =
        weapon.abilities.includes('PRECISION') ||
        (phase === 'FIGHT' && stratagemUsed === 'scour_and_seize' && targetOnObjective) ||
        (phase === 'FIGHT' &&
          stratagemUsed === 'epic_challenge' &&
          src.unit.keywords.includes('CHARACTER'));

      const hasUnholyBloodshed =
        src.unit.id === 'possessed' &&
        phase === 'FIGHT' &&
        darkPact !== 'NONE' &&
        !attackerState.unholyBloodshedUsed;

      const hasDevastating =
        weapon.abilities.includes('DEVASTATING_WOUNDS') || hasUnholyBloodshed;

      const hasLethal =
        weapon.abilities.includes('LETHAL_HITS') || darkPact === 'LETHAL_HITS';
      const hasSustained1 =
        weapon.abilities.includes('SUSTAINED_HITS_1') || darkPact === 'SUSTAINED_HITS_1';

      let antiThreshold: number | null = null;
      if (weapon.abilities.includes('ANTI_VEHICLE_2') && targetIsVehicle) antiThreshold = 2;
      else if (weapon.abilities.includes('ANTI_VEHICLE_3') && targetIsVehicle) antiThreshold = 3;
      else if (weapon.abilities.includes('ANTI_INFANTRY_4') && targetIsInfantry) antiThreshold = 4;
      else if (weapon.abilities.includes('ANTI_PSYKER_2') && targetIsPsyker) antiThreshold = 2;

      const meltaBonus = weapon.abilities.includes('MELTA_2') && inHalfRange ? 2 : 0;

      entries.push({
        ownerUnitId: src.unit.id,
        ownerName: src.unit.name,
        weapon,
        attacksCountTotal: totalExpectedAttacks,
        inRange,
        inHalfRange,
        effectiveAp,
        effectiveDamageAvg: avgDiceExpr(weapon.damage) + meltaBonus,
        hitModifier,
        woundModifier,
        rerollAllHits,
        rerollFailedWounds,
        rerollWoundOnes,
        hasPrecision,
        hasDevastating,
        hasLethal,
        hasSustained1,
        antiThreshold,
      });
    }
  }

  return {
    entries,
    distanceInches,
    targetInCover,
    targetOnObjective,
    attachedLeader,
  };
}

export function estimateExpectedOutput(
  entries: EffectiveWeaponEntry[],
  enemyTemplate: EnemyUnitInScenario
): { expectedWounds: number; expectedKills: number } {
  let totalExpectedWounds = 0;

  for (const e of entries) {
    if (!e.inRange) continue;
    const A = e.attacksCountTotal;

    let pHit = 1;
    let pCritHit = 0;
    if (e.weapon.skill !== null) {
      const targetHit = Math.max(2, Math.min(6, e.weapon.skill - e.hitModifier));
      pHit = (7 - targetHit) / 6;
      pCritHit = 1 / 6;
      if (e.rerollAllHits) {
        const pMiss = 1 - pHit;
        pHit = pHit + pMiss * pHit;
        pCritHit = pCritHit + pMiss * (1 / 6);
      }
    }

    const baseWoundNeeded = requiredWoundRoll(e.weapon.strength, enemyTemplate.stats.toughness);
    const modWoundNeeded = Math.max(2, Math.min(6, baseWoundNeeded - e.woundModifier));
    const effectiveWoundNeeded =
      e.antiThreshold !== null ? Math.min(modWoundNeeded, e.antiThreshold) : modWoundNeeded;

    let pWound = (7 - effectiveWoundNeeded) / 6;
    let pCritWound = e.antiThreshold !== null ? (7 - e.antiThreshold) / 6 : 1 / 6;

    if (e.rerollFailedWounds) {
      const pFailW = 1 - pWound;
      pWound += pFailW * pWound;
      pCritWound += pFailW * (e.antiThreshold !== null ? (7 - e.antiThreshold) / 6 : 1 / 6);
    } else if (e.rerollWoundOnes) {
      pWound += (1 / 6) * pWound;
      pCritWound += (1 / 6) * (e.antiThreshold !== null ? (7 - e.antiThreshold) / 6 : 1 / 6);
    }

    const lethalHits = e.hasLethal ? A * pCritHit : 0;
    const sustainedHits = e.hasSustained1 ? A * pCritHit : 0;
    const rollingWoundHits = Math.max(0, A * pHit + sustainedHits - lethalHits);

    const normalWounds =
      lethalHits + rollingWoundHits * Math.max(0, pWound - (e.hasDevastating ? pCritWound : 0));
    const devWounds = e.hasDevastating ? rollingWoundHits * pCritWound : 0;

    const armorNeeded = enemyTemplate.stats.save - e.effectiveAp;
    const bestSave = enemyTemplate.stats.invuln
      ? Math.min(armorNeeded, enemyTemplate.stats.invuln)
      : armorNeeded;
    const pFailSave = bestSave > 6 ? 1 : Math.max(0, (bestSave - 1) / 6);

    const pFailFnp = enemyTemplate.stats.fnp ? (enemyTemplate.stats.fnp - 1) / 6 : 1;

    const unsavedHits = normalWounds * pFailSave + devWounds;
    totalExpectedWounds += unsavedHits * e.effectiveDamageAvg * pFailFnp;
  }

  const expectedKills = Math.min(
    enemyTemplate.modelsCount + (enemyTemplate.leaderProfile ? 1 : 0),
    totalExpectedWounds / Math.max(1, enemyTemplate.stats.woundsPerModel)
  );

  return {
    expectedWounds: Number(totalExpectedWounds.toFixed(1)),
    expectedKills: Number(expectedKills.toFixed(1)),
  };
}

export function initCombatResolution(params: {
  attackerUnitId: string;
  targetEnemyId: string;
  phase: 'SHOOTING' | 'FIGHT';
  darkPact: DarkPactChoice;
  stratagemUsed: string | null;
  distanceInches: number;
  inHalfRange: boolean;
  targetOnObjective: boolean;
  targetInCover: boolean;
  expectedWounds: number;
  expectedKills: number;
  ruleNotes?: ExplanatoryRuleNote[];
}): ActiveCombatResolution {
  return {
    ...params,
    step: 'SETUP',
    darkPactPassed: null,
    darkPactRoll: null,
    darkPactMortalWounds: 0,
    hitRolls: [],
    autoHitsCount: 0,
    sustainedBonusHits: 0,
    lethalAutoWounds: 0,
    woundRolls: [],
    devastatingMortalWounds: 0,
    saveRolls: [],
    fnpRolls: [],
    hazardousRolls: [],
    hazardousMortals: 0,
    corruptMachineSpiritsMortals: 0,
    grenadesMortals: 0,
    trophyTakerCpGained: false,
    totalDamageInflicted: 0,
    totalWoundsLost: 0,
    modelsDestroyed: 0,
    leaderDestroyed: false,
    ruleNotes: params.ruleNotes ?? [],
    logLines: [
      L(`Combate iniciado (${params.phase === 'SHOOTING' ? 'Fase de Disparo' : 'Fase de Combate'}) · Distancia peana a peana ${params.distanceInches.toFixed(1)}"`, `Combat started (${params.phase === 'SHOOTING' ? 'Shooting Phase' : 'Fight Phase'}) · Base-to-base distance ${params.distanceInches.toFixed(1)}"`),
    ],
  };
}

export function executeDarkPactStep(
  combat: ActiveCombatResolution,
  attacker: FriendlyUnitTemplate,
  attachedLeader: FriendlyUnitTemplate | null,
  hasChaosIcon: boolean,
  enemyIsVehicle: boolean
): ActiveCombatResolution {
  const next = { ...combat, logLines: [...combat.logLines] };

  if (
    attacker.id === 'lord_discordant' &&
    combat.phase === 'SHOOTING' &&
    enemyIsVehicle &&
    combat.distanceInches <= 12
  ) {
    const spiritRoll = rollD6();
    let mw = 0;
    if (spiritRoll >= 6) mw = rollD3() + 3;
    else if (spiritRoll >= 4) mw = 3;
    else if (spiritRoll >= 2) mw = rollD3();
    next.logLines.push(
      L(`Corrupt Machine Spirits (1D6=${spiritRoll}): ${mw} Heridas Mortales directas al vehículo.`, `Corrupt Machine Spirits (1D6=${spiritRoll}): ${mw} direct Mortal Wounds to the vehicle.`)
    );
    next.corruptMachineSpiritsMortals = mw;
    next.totalDamageInflicted += mw;
  }

  const hasGrenadesKeyword =
    attacker.keywords.includes('GRENADES') ||
    Boolean(attachedLeader?.keywords.includes('GRENADES'));

  if (
    combat.stratagemUsed === 'grenades' &&
    combat.phase === 'SHOOTING' &&
    combat.distanceInches <= 8 &&
    hasGrenadesKeyword
  ) {
    const gRolls = Array.from({ length: 6 }, () => rollD6());
    const mw = gRolls.filter((r) => r >= 4).length;
    next.logLines.push(`Estratagema Granadas [${gRolls.join(', ')}]: ${mw} Heridas Mortales (4+).`);
    next.grenadesMortals = mw;
    next.totalDamageInflicted += mw;
  }

  if (combat.darkPact === 'NONE') {
    next.darkPactPassed = true;
    next.step = 'DARK_PACT';
    next.logLines.push(L('Sin Pacto Oscuro declarado: ataques estándar.', 'No Dark Pact declared: standard attacks.'));
    return next;
  }

  let d1 = rollD6();
  let d2 = rollD6();
  let total = d1 + d2;
  const ldTarget = Math.min(attacker.stats.leadership, attachedLeader?.stats.leadership ?? 99);
  let passed = total >= ldTarget;

  if (!passed && hasChaosIcon) {
    const r1 = rollD6();
    const r2 = rollD6();
    const newTotal = r1 + r2;
    next.logLines.push(
      L(`Pacto Oscuro fallido (${d1}+${d2}=${total} vs L${ldTarget}+) -> Chaos Icon repite: ${r1}+${r2}=${newTotal}`, `Dark Pact failed (${d1}+${d2}=${total} vs Ld${ldTarget}+) -> Chaos Icon re-roll: ${r1}+${r2}=${newTotal}`)
    );
    d1 = r1;
    d2 = r2;
    total = newTotal;
    passed = total >= ldTarget;
  }

  let mwSelf = 0;
  if (!passed) {
    mwSelf = rollD3();
    next.logLines.push(
      L(`Pacto Oscuro (${combat.darkPact === 'LETHAL_HITS' ? 'LETHAL HITS' : 'SUSTAINED HITS 1'}): ${d1}+${d2}=${total} vs L${ldTarget}+ → Fallado (${mwSelf} MW sufridas, bonificación activa).`, `Dark Pact (${combat.darkPact === 'LETHAL_HITS' ? 'LETHAL HITS' : 'SUSTAINED HITS 1'}): ${d1}+${d2}=${total} vs Ld${ldTarget}+ → Failed (${mwSelf} MW suffered, bonus active).`)
    );
  } else {
    next.logLines.push(
      `Pacto Oscuro (${combat.darkPact === 'LETHAL_HITS' ? 'LETHAL HITS' : 'SUSTAINED HITS 1'}): ${d1}+${d2}=${total} vs L${ldTarget}+ → Superado.`
    );
  }

  next.darkPactRoll = [d1, d2];
  next.darkPactPassed = passed;
  next.darkPactMortalWounds = mwSelf;
  next.step = 'DARK_PACT';
  return next;
}

export function executeHitRollsStep(
  combat: ActiveCombatResolution,
  entries: EffectiveWeaponEntry[],
  enemyLivingBodyguard: number,
  enemyLivingTotal = enemyLivingBodyguard
): ActiveCombatResolution {
  const next = {
    ...combat,
    hitRolls: [] as DieOutcome[],
    autoHitsCount: 0,
    sustainedBonusHits: 0,
    lethalAutoWounds: 0,
    step: 'HIT_ROLLS' as const,
    logLines: [...combat.logLines],
  };

  let idx = 0;
  for (const e of entries) {
    if (!e.inRange) continue;

    let totalAttacks = 0;
    for (let m = 0; m < e.weapon.countInUnit; m++) {
      const rolled = resolveDiceExpr(e.weapon.attacks);
      totalAttacks += rolled.total;
      if (e.weapon.abilities.includes('RAPID_FIRE_1') && e.inHalfRange) totalAttacks += 1;
      if (e.weapon.abilities.includes('RAPID_FIRE_2') && e.inHalfRange) totalAttacks += 2;
    }
    if (e.weapon.abilities.includes('CLEAVE_1')) {
      totalAttacks += Math.floor(enemyLivingBodyguard / 5) * e.weapon.countInUnit;
    }
    if (e.weapon.abilities.includes('BLAST')) {
      totalAttacks += Math.floor(enemyLivingTotal / 5) * e.weapon.countInUnit;
    }

    if (e.weapon.skill === null) {
      next.autoHitsCount += totalAttacks;
      for (let a = 0; a < totalAttacks; a++) {
        next.hitRolls.push({
          id: `hit_${idx++}`,
          raw: 6,
          modified: 6,
          needed: 1,
          isCrit: false,
          isSuccess: true,
          tag: 'TORRENT (Auto)',
          weaponName: e.weapon.name,
          isPrecision: e.hasPrecision,
          isDevastating: e.hasDevastating,
          damageExpr: e.weapon.damage,
          ap: e.effectiveAp,
          ignoreCover: true,
          targetObjectiveApBonus: combat.targetOnObjective,
        });
      }
      continue;
    }

    const skill = e.weapon.skill;
    for (let a = 0; a < totalAttacks; a++) {
      let raw = rollD6();
      let mod = raw === 1 || raw === 6 ? raw : raw + e.hitModifier;
      let success = raw === 6 || (raw !== 1 && mod >= skill);
      let rerolled = false;
      let prevRaw: number | undefined;

      if (!success && e.rerollAllHits) {
        prevRaw = raw;
        raw = rollD6();
        mod = raw === 1 || raw === 6 ? raw : raw + e.hitModifier;
        success = raw === 6 || (raw !== 1 && mod >= skill);
        rerolled = true;
      }

      const isCrit = raw === 6;
      const tags: string[] = [];
      if (e.hitModifier < 0) tags.push(L('Cobertura -1', 'Cover -1'));
      if (e.weapon.abilities.includes('IGNORES_HIT_MODS') && combat.targetInCover) {
        tags.push(L('Ignora Cobertura', 'Ignores Cover'));
      }
      if (isCrit && e.hasLethal) {
        tags.push('LETHAL HIT');
        next.lethalAutoWounds += 1;
      }
      if (isCrit && e.hasSustained1) {
        tags.push('SUSTAINED +1');
        next.sustainedBonusHits += 1;
      }

      next.hitRolls.push({
        id: `hit_${idx++}`,
        raw,
        modified: mod,
        needed: skill,
        isCrit,
        isSuccess: success,
        rerolled,
        previousRaw: prevRaw,
        tag: tags.join(' · ') || undefined,
        weaponName: e.weapon.name,
        isPrecision: e.hasPrecision,
        isDevastating: e.hasDevastating,
        damageExpr: e.weapon.damage,
        ap: e.effectiveAp,
        targetObjectiveApBonus: combat.targetOnObjective,
      });

      if (isCrit && e.hasSustained1) {
        next.hitRolls.push({
          id: `hit_${idx++}`,
          raw: 5,
          modified: 5,
          needed: skill,
          isCrit: false,
          isSuccess: true,
          tag: 'Extra SUSTAINED +1',
          weaponName: e.weapon.name,
          isPrecision: e.hasPrecision,
          isDevastating: e.hasDevastating,
          damageExpr: e.weapon.damage,
          ap: e.effectiveAp,
          targetObjectiveApBonus: combat.targetOnObjective,
        });
      }
    }
  }

  const hitsSuccess = next.hitRolls.filter((h) => h.isSuccess).length;
  next.logLines.push(
    L(`Impactar: ${hitsSuccess}/${next.hitRolls.length} impactos (${next.lethalAutoWounds} Letales, ${next.sustainedBonusHits} Sostenidos).`, `Hit: ${hitsSuccess}/${next.hitRolls.length} hits (${next.lethalAutoWounds} Lethal, ${next.sustainedBonusHits} Sustained).`)
  );
  return next;
}

export function executeWoundRollsStep(
  combat: ActiveCombatResolution,
  entries: EffectiveWeaponEntry[],
  enemyTemplate: EnemyUnitInScenario
): ActiveCombatResolution {
  const next = {
    ...combat,
    woundRolls: [] as DieOutcome[],
    devastatingMortalWounds: 0,
    step: 'WOUND_ROLLS' as const,
    logLines: [...combat.logLines],
  };

  let idx = 0;
  for (const hit of combat.hitRolls) {
    if (!hit.isSuccess) continue;

    if (hit.tag?.includes('LETHAL HIT')) {
      next.woundRolls.push({
        id: `wnd_${idx++}`,
        raw: 6,
        modified: 6,
        needed: 2,
        isCrit: false,
        isSuccess: true,
        tag: 'LETHAL (Auto-Herida)',
        weaponName: hit.weaponName,
        isPrecision: hit.isPrecision,
        isDevastating: false,
        damageExpr: hit.damageExpr,
        ap: hit.ap,
        targetObjectiveApBonus: hit.targetObjectiveApBonus,
      });
      continue;
    }

    const entry = entries.find((e) => e.weapon.name === hit.weaponName) ?? entries[0];
    const baseNeeded = requiredWoundRoll(entry.weapon.strength, enemyTemplate.stats.toughness);
    const critThreshold = entry.antiThreshold ?? 6;

    let raw = rollD6();
    let mod = raw === 1 || raw === 6 ? raw : raw + entry.woundModifier;
    let isCrit = raw >= critThreshold;
    let isSuccess = isCrit || (raw !== 1 && mod >= baseNeeded);
    let rerolled = false;
    let prevRaw: number | undefined;

    if (!isSuccess && (entry.rerollFailedWounds || (entry.rerollWoundOnes && raw === 1))) {
      prevRaw = raw;
      raw = rollD6();
      mod = raw === 1 || raw === 6 ? raw : raw + entry.woundModifier;
      isCrit = raw >= critThreshold;
      isSuccess = isCrit || (raw !== 1 && mod >= baseNeeded);
      rerolled = true;
    }

    const isDev = isSuccess && isCrit && entry.hasDevastating;
    const tags: string[] = [];
    if (entry.woundModifier > 0) tags.push(L('+1 Herir', '+1 Wound'));
    if (entry.antiThreshold !== null && isCrit) tags.push(`ANTI ${entry.antiThreshold}+`);
    if (isDev) tags.push('DEVASTATING');
    if (entry.hasPrecision && isSuccess) tags.push('PRECISION');

    next.woundRolls.push({
      id: `wnd_${idx++}`,
      raw,
      modified: mod,
      needed: Math.min(baseNeeded, critThreshold),
      isCrit,
      isSuccess,
      rerolled,
      previousRaw: prevRaw,
      tag: tags.join(' · ') || undefined,
      weaponName: hit.weaponName,
      isPrecision: entry.hasPrecision,
      isDevastating: isDev,
      damageExpr: hit.damageExpr,
      ap: hit.ap,
      targetObjectiveApBonus: hit.targetObjectiveApBonus,
    });
  }

  const totalWounds = next.woundRolls.filter((w) => w.isSuccess).length;
  const totalDev = next.woundRolls.filter((w) => w.isDevastating).length;
  next.logLines.push(
    L(`Herir (vs R${enemyTemplate.stats.toughness}): ${totalWounds}/${next.woundRolls.length} heridas (${totalDev} Devastadoras).`, `Wound (vs T${enemyTemplate.stats.toughness}): ${totalWounds}/${next.woundRolls.length} wounds (${totalDev} Devastating).`)
  );
  return next;
}

export function executeSavesAndDamageStep(
  combat: ActiveCombatResolution,
  entries: EffectiveWeaponEntry[],
  enemyTemplate: EnemyUnitInScenario,
  targetBases: ModelBaseInstance[]
): {
  combat: ActiveCombatResolution;
  updatedTargetBases: ModelBaseInstance[];
} {
  const next = {
    ...combat,
    saveRolls: [] as DieOutcome[],
    fnpRolls: [] as DieOutcome[],
    hazardousRolls: [] as DieOutcome[],
    hazardousMortals: 0,
    step: 'DAMAGE_APPLIED' as const,
    logLines: [...combat.logLines],
  };

  const clonedBases = targetBases.map((d) => ({ ...d, position: { ...d.position } }));

  const allocateDamage = (dmgAmount: number, isMortal: boolean, isPrecision: boolean) => {
    let remaining = dmgAmount;
    if (remaining <= 0) return;

    const pickTarget = (): ModelBaseInstance | undefined => {
      if (isPrecision) {
        const leader = clonedBases.find((d) => d.isLeader && !d.destroyed);
        if (leader) return leader;
      }
      return (
        clonedBases.find((d) => !d.isLeader && !d.destroyed && d.currentWounds < d.maxWounds) ??
        clonedBases.find((d) => !d.isLeader && !d.destroyed) ??
        clonedBases.find((d) => !d.destroyed)
      );
    };

    if (!isMortal) {
      const target = pickTarget();
      if (!target) return;

      let effectiveDmg = remaining;
      const fnpThreshold = target.isLeader
        ? enemyTemplate.leaderProfile?.stats.fnp ?? enemyTemplate.stats.fnp
        : enemyTemplate.stats.fnp;

      if (fnpThreshold) {
        let passedFnp = 0;
        for (let i = 0; i < remaining; i++) {
          const r = rollD6();
          const saved = r >= fnpThreshold;
          if (saved) passedFnp++;
          next.fnpRolls.push({
            id: `fnp_${next.fnpRolls.length}`,
            raw: r,
            modified: r,
            needed: fnpThreshold,
            isCrit: r === 6,
            isSuccess: saved,
            weaponName: L('No Hay Dolor', 'Feel No Pain'),
            damageExpr: 1,
            ap: 0,
          });
        }
        effectiveDmg = Math.max(0, remaining - passedFnp);
      }

      const applied = Math.min(target.currentWounds, effectiveDmg);
      target.currentWounds -= applied;
      next.totalWoundsLost += applied;
      next.totalDamageInflicted += effectiveDmg;
      if (target.currentWounds <= 0) {
        target.destroyed = true;
        next.modelsDestroyed += 1;
        if (target.isLeader) next.leaderDestroyed = true;
      }
    } else {
      while (remaining > 0) {
        const target = pickTarget();
        if (!target) break;

        const fnpThreshold = target.isLeader
          ? enemyTemplate.leaderProfile?.stats.fnp ?? enemyTemplate.stats.fnp
          : enemyTemplate.stats.fnp;

        let take = true;
        if (fnpThreshold) {
          const r = rollD6();
          const saved = r >= fnpThreshold;
          next.fnpRolls.push({
            id: `fnp_${next.fnpRolls.length}`,
            raw: r,
            modified: r,
            needed: fnpThreshold,
            isCrit: r === 6,
            isSuccess: saved,
            weaponName: L('No Hay Dolor (Mortal)', 'Feel No Pain (Mortal)'),
            damageExpr: 1,
            ap: 0,
          });
          if (saved) take = false;
        }

        if (take) {
          target.currentWounds -= 1;
          next.totalWoundsLost += 1;
          next.totalDamageInflicted += 1;
          if (target.currentWounds <= 0) {
            target.destroyed = true;
            next.modelsDestroyed += 1;
            if (target.isLeader) next.leaderDestroyed = true;
          }
        }
        remaining -= 1;
      }
    }
  };

  if (combat.totalDamageInflicted > 0) {
    const preMortals = combat.totalDamageInflicted;
    next.totalDamageInflicted = 0;
    allocateDamage(preMortals, true, false);
  }

  let saveIdx = 0;
  for (const wnd of combat.woundRolls) {
    if (!wnd.isSuccess) continue;

    const entry = entries.find((e) => e.weapon.name === wnd.weaponName);
    const dmgRes = resolveDiceExpr(wnd.damageExpr);
    const meltaBonus = entry?.weapon.abilities.includes('MELTA_2') && entry.inHalfRange ? 2 : 0;
    const totalDmg = dmgRes.total + meltaBonus;

    if (wnd.isDevastating) {
      next.devastatingMortalWounds += totalDmg;
      allocateDamage(totalDmg, true, Boolean(wnd.isPrecision));
      continue;
    }

    const armorSaveNeeded = enemyTemplate.stats.save - wnd.ap;
    const bestSave = enemyTemplate.stats.invuln
      ? Math.min(armorSaveNeeded, enemyTemplate.stats.invuln)
      : armorSaveNeeded;
    const usingInvuln = Boolean(
      enemyTemplate.stats.invuln && enemyTemplate.stats.invuln < armorSaveNeeded
    );

    const raw = rollD6();
    const saved = raw !== 1 && raw >= bestSave && bestSave <= 6;

    next.saveRolls.push({
      id: `sav_${saveIdx++}`,
      raw,
      modified: raw,
      needed: Math.min(7, bestSave),
      isCrit: raw === 6,
      isSuccess: saved,
      tag: usingInvuln
        ? `Invul ${enemyTemplate.stats.invuln}+`
        : bestSave > 6
          ? 'Sin Salvación'
          : `Sv ${bestSave}+${wnd.targetObjectiveApBonus ? ' (Obj +1FP)' : ''}`,
      weaponName: wnd.weaponName,
      isPrecision: wnd.isPrecision,
      damageExpr: wnd.damageExpr,
      ap: wnd.ap,
    });

    if (!saved) {
      allocateDamage(totalDmg, false, Boolean(wnd.isPrecision));
    }
  }

  const hazardousEntries = entries.filter(
    (e) => e.inRange && e.weapon.abilities.includes('HAZARDOUS')
  );
  for (const h of hazardousEntries) {
    for (let m = 0; m < h.weapon.countInUnit; m++) {
      const r = rollD6();
      const failed = r === 1;
      if (failed) next.hazardousMortals += 3;
      next.hazardousRolls.push({
        id: `haz_${next.hazardousRolls.length}`,
        raw: r,
        modified: r,
        needed: 2,
        isCrit: false,
        isSuccess: !failed,
        tag: failed ? 'SOBRECALENTAMIENTO (3 MW)' : 'Seguro',
        weaponName: h.weapon.name,
        damageExpr: 3,
        ap: 0,
      });
    }
  }

  const savedCount = next.saveRolls.filter((s) => s.isSuccess).length;
  next.logLines.push(
    L(`Salvaciones: ${savedCount}/${next.saveRolls.length} salvadas · Daño real: ${next.totalWoundsLost} heridas (${next.modelsDestroyed} peanas abatidas${next.leaderDestroyed ? ', incluyendo LÍDER' : ''}).`, `Saves: ${savedCount}/${next.saveRolls.length} saved · Actual damage: ${next.totalWoundsLost} wounds (${next.modelsDestroyed} bases destroyed${next.leaderDestroyed ? ', including the LEADER' : ''}).`)
  );

  // Trophy Taker (Master of Executions): +1 CP when destroying an enemy CHARACTER in Fight
  const hasMoe = entries.some((e) => e.ownerUnitId === 'master_of_executions');
  const killedCharacterUnit =
    next.leaderDestroyed ||
    (enemyTemplate.keywords.includes('CHARACTER') && clonedBases.every((b) => b.destroyed));
  if (combat.phase === 'FIGHT' && hasMoe && killedCharacterUnit) {
    next.trophyTakerCpGained = true;
    next.logLines.push(
      L('Trophy Taker (Master of Executions): ¡PERSONAJE enemigo ejecutado! Ganas +1 CP inmediato.', 'Trophy Taker (Master of Executions): enemy CHARACTER executed! You gain +1 CP immediately.')
    );
  }

  if (next.hazardousMortals > 0) {
    next.logLines.push(
      L(`Alerta Hazardous: tu unidad sufre ${next.hazardousMortals} Heridas Mortales.`, `Hazardous alert: your unit suffers ${next.hazardousMortals} Mortal Wounds.`)
    );
  }

  return { combat: next, updatedTargetBases: clonedBases };
}

export function rerollSingleDie(
  combat: ActiveCombatResolution,
  dieId: string,
  stage: 'HIT' | 'WOUND' | 'SAVE'
): ActiveCombatResolution {
  const next = { ...combat, logLines: [...combat.logLines] };
  const rollList =
    stage === 'HIT'
      ? [...next.hitRolls]
      : stage === 'WOUND'
        ? [...next.woundRolls]
        : [...next.saveRolls];

  const idx = rollList.findIndex((d) => d.id === dieId);
  if (idx === -1) return combat;

  const target = { ...rollList[idx] };
  const newRaw = rollD6();
  target.previousRaw = target.raw;
  target.raw = newRaw;
  target.modified = newRaw;
  target.isCrit = newRaw === 6;
  target.isSuccess = newRaw === 6 || (newRaw !== 1 && newRaw >= target.needed);
  target.rerolled = true;
  target.tag = target.tag ? `${target.tag} · Command Re-roll` : 'Command Re-roll';
  rollList[idx] = target;

  if (stage === 'HIT') next.hitRolls = rollList;
  else if (stage === 'WOUND') next.woundRolls = rollList;
  else next.saveRolls = rollList;

  next.stratagemUsed = 'command_reroll';
  next.logLines.push(
    L(`Command Re-roll en ${target.weaponName}: ${target.previousRaw} → ${newRaw} (${target.isSuccess ? 'Éxito' : 'Fallo'}).`, `Command Re-roll on ${target.weaponName}: ${target.previousRaw} → ${newRaw} (${target.isSuccess ? 'Success' : 'Fail'}).`)
  );

  return next;
}

// ---------- MOVEMENT ENFORCEMENT, DEEP STRIKE >9", ALERTS & PDF EXPLANATIONS ----------

export function clampMoveToMaxRadius(
  origin: BoardPosition,
  desiredPos: BoardPosition,
  maxRadiusInches: number | null
): {
  clampedPos: BoardPosition;
  wasClamped: boolean;
  attemptedDist: number;
  allowedDist: number | null;
} {
  const dx = desiredPos.x - origin.x;
  const dy = desiredPos.y - origin.y;
  const dist = Math.hypot(dx, dy);

  if (maxRadiusInches === null) {
    return {
      clampedPos: desiredPos,
      wasClamped: false,
      attemptedDist: Number(dist.toFixed(2)),
      allowedDist: null,
    };
  }

  if (maxRadiusInches <= 0.01) {
    return {
      clampedPos: { ...origin },
      wasClamped: dist > 0.15,
      attemptedDist: Number(dist.toFixed(2)),
      allowedDist: 0,
    };
  }

  if (dist <= maxRadiusInches) {
    return {
      clampedPos: desiredPos,
      wasClamped: false,
      attemptedDist: Number(dist.toFixed(2)),
      allowedDist: maxRadiusInches,
    };
  }

  const scale = maxRadiusInches / dist;
  const cx = Math.max(
    0.6,
    Math.min(BOARD_WIDTH_INCHES - 0.6, Number((origin.x + dx * scale).toFixed(2)))
  );
  const cy = Math.max(
    0.6,
    Math.min(BOARD_HEIGHT_INCHES - 0.6, Number((origin.y + dy * scale).toFixed(2)))
  );

  return {
    clampedPos: { x: cx, y: cy },
    wasClamped: true,
    attemptedDist: Number(dist.toFixed(2)),
    allowedDist: maxRadiusInches,
  };
}

export function getNearestEnemyDistanceInches(
  pos: BoardPosition,
  baseMm: number,
  ovalDimsMm: [number, number] | undefined,
  allBases: ModelBaseInstance[]
): number {
  const livingEnemies = allBases.filter((b) => b.side === 'ENEMY' && !b.destroyed);
  if (livingEnemies.length === 0) return 60;
  let minD = Infinity;
  for (const enemy of livingEnemies) {
    const d = calcBaseEdgeDistanceInches(
      pos,
      baseMm,
      enemy.position,
      enemy.baseMm,
      ovalDimsMm,
      enemy.ovalDimsMm
    );
    if (d < minD) minD = d;
  }
  return Number(minD.toFixed(2));
}

export function validateDeepStrikeDrop(
  centerPos: BoardPosition,
  unitId: string,
  allBases: ModelBaseInstance[]
): {
  isValid: boolean;
  minEnemyDistance: number;
  proposedPositions: { baseId: string; pos: BoardPosition }[];
} {
  const unit = ANARCHIST_WIND_UNITS.find((u) => u.id === unitId);
  if (!unit) {
    return { isValid: false, minEnemyDistance: 0, proposedPositions: [] };
  }
  const unitBases = allBases.filter(
    (b) => b.side === 'FRIENDLY' && b.unitId === unitId && !b.destroyed
  );
  const offsets = generateCoherentClusterOffsets(unitBases.length, unit.baseMm);

  const proposedPositions: { baseId: string; pos: BoardPosition }[] = [];
  let worstMinDist = Infinity;

  unitBases.forEach((b, idx) => {
    const off = offsets[idx] ?? { x: 0, y: 0 };
    const px = Math.max(
      1.0,
      Math.min(BOARD_WIDTH_INCHES - 1.0, Number((centerPos.x + off.x).toFixed(2)))
    );
    const py = Math.max(
      1.0,
      Math.min(BOARD_HEIGHT_INCHES - 1.0, Number((centerPos.y + off.y).toFixed(2)))
    );
    const pos = { x: px, y: py };
    proposedPositions.push({ baseId: b.id, pos });
    const d = getNearestEnemyDistanceInches(pos, b.baseMm, b.ovalDimsMm, allBases);
    if (d < worstMinDist) worstMinDist = d;
  });

  return {
    isValid: worstMinDist > DEEP_STRIKE_MIN_DISTANCE_INCHES,
    minEnemyDistance: Number(worstMinDist.toFixed(2)),
    proposedPositions,
  };
}

export interface UnitMovementBudget {
  unitId: string;
  baseMoveInches: number;
  maxMoveInches: number | null; // null = unrestricted sandbox mode when dragging enemy or setup
  moveLabel: string;
  hasDaemonkin: boolean;
  hasScouts6: boolean;
  hasTyrantsLash: boolean;
  hasTotalMobility: boolean;
  canWarpchargedEngines: boolean;
  canChargeAfterAdvance: boolean;
  chargeBonusVsObjective: number;
  alerts: MovementAlert[];
}

export function getUnitMovementBudget(params: {
  unitId: string;
  turnPhase: TurnPhase;
  friendlyStates: FriendlyBoardUnitState[];
  enhancementId: string;
  enhancementHolderId: string;
  enforceMovementCap: boolean;
}): UnitMovementBudget {
  const {
    unitId,
    turnPhase,
    friendlyStates,
    enhancementId,
    enhancementHolderId,
    enforceMovementCap,
  } = params;

  const unit =
    ANARCHIST_WIND_UNITS.find((u) => u.id === unitId) ?? ANARCHIST_WIND_UNITS[0];
  const state =
    friendlyStates.find((s) => s.unitId === unitId) ?? friendlyStates[0];
  const attachedLeaderState = friendlyStates.find((s) => s.attachedToId === unitId);
  const attachedLeader = attachedLeaderState
    ? ANARCHIST_WIND_UNITS.find((u) => u.id === attachedLeaderState.unitId) ?? null
    : null;

  const isLeaderHere = (id: string) =>
    unit.id === id || attachedLeader?.id === id;

  const hasDaemonkin = isLeaderHere('master_of_possession');
  const hasScouts6 =
    enhancementId === 'mark_of_the_hound' && isLeaderHere(enhancementHolderId);
  const hasTyrantsLash =
    enhancementId === 'tyrants_lash' && isLeaderHere(enhancementHolderId);
  const hasDespotsClaim =
    enhancementId === 'despots_claim' && isLeaderHere(enhancementHolderId);
  const hasDreadReaver =
    enhancementId === 'dread_reaver' && isLeaderHere(enhancementHolderId);
  const hasTotalMobility = resolveUnitConfiguredWeapons(unit, state).some(
    (w) => w.type === 'RANGED' && w.abilities.includes('ASSAULT')
  );
  const canWarpchargedEngines = unit.keywords.includes('MOUNTED');

  // If unit leads Possessed or Legionaries, effective M follows unit or Possessed 9"
  const baseMoveInches =
    unit.id === 'possessed'
      ? 9
      : unit.id === 'legionaries'
        ? 6
        : unit.stats.movement;

  const alerts: MovementAlert[] = [];

  if (hasScouts6) {
    alerts.push({
      id: 'al_scout',
      severity: 'boost',
      title: 'Mark of the Hound — Scouts 6" Pre-Batalla',
      detail: L(`${unit.name}${attachedLeader ? ` + ${attachedLeader.name}` : ''} puede mover hasta 6.0" gratuitos antes del Turno 1 para cazar cobertura u objetivos.`, `${unit.name}${attachedLeader ? ` + ${attachedLeader.name}` : ''} can move up to 6.0" for free before Turn 1 to hunt for cover or objectives.`),
      pdfRef: 'PDF p. 10 · Mejoras',
    });
  }

  if (hasDaemonkin) {
    alerts.push({
      id: 'al_daemonkin',
      severity: 'boost',
      title: L('Daemonkin (+1 Avance y +1 Carga)', 'Daemonkin (+1 Advance and +1 Charge)'),
      detail: L(`Master of Possession suma +1" automático al Avance (${baseMoveInches}" + 1D6+1") y +1 a las tiradas de Carga.`, `The Master of Possession adds an automatic +1" to the Advance (${baseMoveInches}" + 1D6+1") and +1 to Charge rolls.`),
      pdfRef: L('PDF p. 4 y 7', 'PDF p. 4 and 7'),
    });
  }

  if (canWarpchargedEngines) {
    alerts.push({
      id: 'al_warpcharged',
      severity: 'boost',
      title: L('Lord Discordant MOUNTED — ¡Mueve 20" con Warpcharged Engines!', 'Lord Discordant MOUNTED — Moves 20" with Warpcharged Engines!'),
      detail: L(`Su M base es 14". Activa Warpcharged Engines (1 CP) antes de mover para sumar +6" fijos (20" totales) sin tirar dado de Avance.`, `Its base M is 14". Activate Warpcharged Engines (1 CP) before moving to add a fixed +6" (20" in total) without rolling the Advance die.`),
      pdfRef: L('PDF p. 2 y 11', 'PDF p. 2 and 11'),
    });
  }

  if (hasTyrantsLash) {
    alerts.push({
      id: 'al_tyrant',
      severity: 'boost',
      title: L("Tyrant's Lash — Repite Avances y Dispara tras Retirarte", 'Tyrant\'s Lash — Re-roll Advances and Shoot after Falling Back'),
      detail: L('Puedes repetir cualquier tirada de Avance fallida/baja y disparar incluso tras hacer Fall Back.', 'You can re-roll any failed/low Advance roll and shoot even after Falling Back.'),
      pdfRef: 'PDF p. 10 · Mejoras',
    });
  }

  if (hasDespotsClaim) {
    alerts.push({
      id: 'al_despot',
      severity: 'info',
      title: L("Despot's Claim — Generador de CP en Fase de Mando", 'Despot\'s Claim — CP generator in the Command Phase'),
      detail: L('Al inicio de tu Fase de Mando tira 1D6 (+1 a ≤12" de zona enemiga): con 5+ obtienes +1 CP.', 'At the start of your Command phase roll 1D6 (+1 within 12" of the enemy zone): on a 5+ you get +1 CP.'),
      pdfRef: 'PDF p. 10 · Mejoras',
    });
  }

  if (hasDreadReaver) {
    alerts.push({
      id: 'al_dread',
      severity: 'info',
      title: L('Dread Reaver — Repeticiones Totales en Zona Enemiga', 'Dread Reaver — Full Re-rolls in the Enemy Zone'),
      detail: L('En CaC repite Impactar y Herir si estás completamente a ≤12" de la zona de despliegue enemiga.', 'In melee re-roll Hit and Wound rolls if wholly within 12" of the enemy deployment zone.'),
      pdfRef: 'PDF p. 10 · Mejoras',
    });
  }

  if (hasTotalMobility) {
    alerts.push({
      id: 'al_assault',
      severity: 'info',
      title: L('Total Mobility — Todas tus armas tienen [ASSAULT]', 'Total Mobility — All your weapons have [ASSAULT]'),
      detail: L('Regla Renegade Raiders: esta unidad puede Avanzar en Movimiento y seguir disparando todas sus armas a distancia.', 'Renegade Raiders rule: this unit can Advance in the Movement phase and still fire all its ranged weapons.'),
      pdfRef: 'PDF p. 10 · Regla Destacamento',
    });
  }

  if (unit.id === 'havocs') {
    alerts.push({
      id: 'al_havocs',
      severity: 'info',
      title: 'Havocs (M 5") — Stabilisation Talons',
      detail: L('Ignoran penalizadores al Impactar (como Cobertura -1 de 11ª Ed.) incluso si avanzan para ganar ángulo de tiro.', 'They ignore Hit penalties (like the 11th Ed. Cover -1) even if they advance to get a firing angle.'),
      pdfRef: 'PDF p. 8',
    });
  }

  if (unit.keywords.includes('DEEP_STRIKE')) {
    alerts.push({
      id: 'al_ds',
      severity: 'warning',
      title: state.inReserve
        ? L('En Reserva Táctica (Deep Strike)', 'In Tactical Reserves (Deep Strike)')
        : 'Deep Strike desplegado',
      detail: state.inReserve
        ? L('Despliega a partir del Turno 2 (o en Movimiento enemigo T2+ con Rapid Ingress 1 CP) estrictamente a >9.0" de toda miniatura enemiga.', 'Deploys from Turn 2 (or in the enemy Movement phase T2+ with Rapid Ingress, 1 CP) strictly more than 9.0" from every enemy model.')
        : L('Ya desplegada en mesa. Si llegó este turno por Deep Strike no puede mover normalmente, pero SÍ disparar y Cargar.', 'Already deployed on the table. If it arrived this turn by Deep Strike it cannot move normally, but it CAN shoot and Charge.'),
      pdfRef: L('PDF p. 5, 9 y 11', 'PDF p. 5, 9 and 11'),
    });
  }

  let maxMoveInches: number | null = null;
  let moveLabel = `${baseMoveInches}"`;

  if (enforceMovementCap) {
    if (state.inReserve) {
      maxMoveInches = 0;
      moveLabel = L('En Reserva (Despliega T2+)', 'In Reserves (deploys T2+)');
    } else if (turnPhase === 'SCOUT') {
      maxMoveInches = hasScouts6 && !state.scoutsMoved ? 6 : 0;
      moveLabel = hasScouts6 ? 'Scouts 6"' : L('0" (Sin Scouts)', '0" (No Scouts)');
    } else if (turnPhase === 'COMMAND' || turnPhase === 'SHOOTING') {
      maxMoveInches = 0;
      moveLabel = L('0" (Fase sin movimiento)', '0" (Phase without movement)');
    } else if (turnPhase === 'MOVEMENT') {
      if (state.deepStrikeArrivedRound !== null && state.movedInches === 0 && !state.advanced) {
        // Note: on the exact turn a Deep Strike unit arrives, core rules forbid normal moves; handled via deepStrikeArrivedRound matching battleRound in App/Board if desired, otherwise standard M
        maxMoveInches = state.warpchargedEnginesActive
          ? baseMoveInches + 6
          : state.advanced
            ? baseMoveInches + state.advanceBonusInches
            : baseMoveInches;
      } else {
        maxMoveInches = state.warpchargedEnginesActive
          ? baseMoveInches + 6
          : state.advanced
            ? baseMoveInches + state.advanceBonusInches
            : baseMoveInches;
      }
      if (state.warpchargedEnginesActive) {
        moveLabel = `${maxMoveInches}" (14"+6" Warpcharged)`;
      } else if (state.advanced) {
        moveLabel = `${maxMoveInches}" (${baseMoveInches}"+${state.advanceBonusInches}" Avance)`;
      } else {
        moveLabel = `${baseMoveInches}" (Normal)`;
      }
    } else if (turnPhase === 'CHARGE') {
      if (state.advanced && !state.reaversHasteActive) {
        maxMoveInches = 0;
        moveLabel = L('0" (Avanzó: requiere Reavers\' Haste 1 CP)', '0" (Advanced: needs Reavers\' Haste, 1 CP)');
      } else {
        maxMoveInches = state.chargeRollTotal;
        moveLabel =
          state.chargeRollTotal > 0
            ? L(`${state.chargeRollTotal}" (Carga)`, `${state.chargeRollTotal}" (Charge)`)
            : L('0" (Tira 2D6 Carga)', '0" (Roll 2D6 Charge)');
      }
    } else if (turnPhase === 'FIGHT') {
      if (state.opportunisticRaidersActive) {
        maxMoveInches = unit.keywords.includes('MOUNTED') ? 12 : 6;
        moveLabel = `${maxMoveInches}" (Opportunistic Raiders)`;
      } else {
        maxMoveInches = 3;
        moveLabel = '3" (Pile-In / Consolidate)';
      }
    }
  }

  return {
    unitId: unit.id,
    baseMoveInches,
    maxMoveInches,
    moveLabel,
    hasDaemonkin,
    hasScouts6,
    hasTyrantsLash,
    hasTotalMobility,
    canWarpchargedEngines,
    canChargeAfterAdvance: !state.advanced || state.reaversHasteActive,
    chargeBonusVsObjective: state.reaversHasteActive ? 1 : 0,
    alerts,
  };
}

export function getSuggestedStratagems(params: {
  turnPhase: TurnPhase;
  activeTurnSide: 'ANARCHIST_WIND' | 'ENEMY';
  battleRound: number;
  attackerTemplate: FriendlyUnitTemplate;
  attachedLeader: FriendlyUnitTemplate | null;
  attackerState: FriendlyBoardUnitState;
  targetTemplate: EnemyUnitInScenario;
  distanceInches: number;
  targetOnObjective: boolean;
  cpRemaining: number;
  anyReserveUnits: boolean;
}): StratagemSuggestion[] {
  const {
    turnPhase,
    activeTurnSide,
    battleRound,
    attackerTemplate,
    attachedLeader,
    attackerState,
    targetTemplate,
    distanceInches,
    targetOnObjective,
    cpRemaining,
    anyReserveUnits,
  } = params;

  const suggestions: StratagemSuggestion[] = [];
  const usedPhaseStrat = attackerState.usedStratagemThisPhase;
  const checkReady = (cost: number, ignorePhaseLimit = false) => {
    if (cpRemaining < cost) return { ok: false, reason: `Requiere ${cost} CP` };
    if (!ignorePhaseLimit && usedPhaseStrat) {
      return { ok: false, reason: L('Unidad ya usó 1 estratagema esta fase', 'Unit already used 1 stratagem this phase') };
    }
    return { ok: true, reason: undefined };
  };

  if (activeTurnSide === 'ENEMY') {
    if (anyReserveUnits && battleRound >= 2) {
      const r = checkReady(1, true);
      suggestions.push({
        stratagem: RENEGADE_STRATAGEMS.find((s) => s.id === 'rapid_ingress')!,
        priority: 'ALTA',
        reason: L(`Ronda ${battleRound} en Turno Enemigo: despliega Terminators u Obliterators tras cobertura (>9.0") al final de su Movimiento.`, `Round ${battleRound} in the Enemy Turn: deploy Terminators or Obliterators behind cover (>9.0") at the end of their Movement.`),
        canActivateNow: r.ok,
        disabledReason: r.reason,
      });
    }
    const ob = checkReady(1);
    suggestions.push({
      stratagem: RENEGADE_STRATAGEMS.find((s) => s.id === 'unfailingly_obdurate')!,
      priority: 'ALTA',
      reason: L(`Reduce en 1 el FP enemigo contra ${attackerTemplate.name} (clave en Sv 2+ de Terminators o Possessed R6).`, `Reduces enemy AP by 1 against ${attackerTemplate.name} (key with the Terminators' Sv 2+ or the Possessed's T6).`),
      canActivateNow: ob.ok,
      disabledReason: ob.reason,
    });
    const co = checkReady(2, true);
    suggestions.push({
      stratagem: RENEGADE_STRATAGEMS.find((s) => s.id === 'counter_offensive')!,
      priority: 'MEDIA',
      reason: L('Si el rival carga con múltiples unidades, interrumpe el combate con MoE+Legionaries o Possessed.', 'If the enemy charges with several units, interrupt the fight with MoE+Legionaries or Possessed.'),
      canActivateNow: co.ok,
      disabledReason: co.reason,
    });
    return suggestions;
  }

  if (turnPhase === 'MOVEMENT') {
    if (attackerTemplate.keywords.includes('MOUNTED')) {
      const r = checkReady(1);
      suggestions.push({
        stratagem: RENEGADE_STRATAGEMS.find((s) => s.id === 'warpcharged_engines')!,
        priority: 'ALTA',
        reason: L('Lord Discordant es MOUNTED: suma +6" automáticos en Avance para mover 20" exactos sin azar.', 'The Lord Discordant is MOUNTED: adds an automatic +6" when Advancing to move exactly 20" with no randomness.'),
        canActivateNow: r.ok,
        disabledReason: r.reason,
      });
    }
  }

  if (turnPhase === 'SHOOTING') {
    const hasGrenades =
      attackerTemplate.keywords.includes('GRENADES') ||
      Boolean(attachedLeader?.keywords.includes('GRENADES'));
    if (hasGrenades && distanceInches <= 8) {
      const r = checkReady(1);
      suggestions.push({
        stratagem: RENEGADE_STRATAGEMS.find((s) => s.id === 'grenades')!,
        priority: 'ALTA',
        reason: L(`¡Estás a ${distanceInches.toFixed(1)}" (≤8") con clave GRENADES! Tira 6D6 y haz 1 Herida Mortal por cada 4+.`, `You are ${distanceInches.toFixed(1)}" away (≤8") with the GRENADES keyword! Roll 6D6 and inflict 1 Mortal Wound per 4+.`),
        canActivateNow: r.ok,
        disabledReason: r.reason,
      });
    }
  }

  if (turnPhase === 'CHARGE') {
    if (
      attackerTemplate.keywords.includes('INFANTRY') ||
      attackerTemplate.keywords.includes('MOUNTED')
    ) {
      const r = checkReady(1);
      suggestions.push({
        stratagem: RENEGADE_STRATAGEMS.find((s) => s.id === 'reavers_haste')!,
        priority: attackerState.advanced || targetOnObjective ? 'ALTA' : 'MEDIA',
        reason: attackerState.advanced
          ? L('Permite Cargar tras haber Avanzado este turno', 'Lets the unit Charge after Advancing this turn') +
            (targetOnObjective ? L(' + otorga +1 a la tirada de Carga sobre objetivo.', '+ gives +1 to the Charge roll against an objective.') : '.')
          : targetOnObjective
            ? L('El objetivo pisa un marcador: otorga +1 a tu tirada de Carga.', 'The target stands on a marker: gives +1 to your Charge roll.')
            : L('Habilita Carga tras Avanzar y +1 Carga contra marcadores.', 'Enables Charging after Advancing and +1 Charge against markers.'),
        canActivateNow: r.ok,
        disabledReason: r.reason,
      });
    }
  }

  if (turnPhase === 'FIGHT') {
    if (targetOnObjective && targetTemplate.leaderProfile) {
      const r = checkReady(1);
      suggestions.push({
        stratagem: RENEGADE_STRATAGEMS.find((s) => s.id === 'scour_and_seize')!,
        priority: 'ALTA',
        reason: L(`${targetTemplate.name} tiene Líder (${targetTemplate.leaderProfile.name}) sobre un marcador: da [PRECISION] a todo tu CaC.`, `${targetTemplate.name} has a Leader (${targetTemplate.leaderProfile.name}) on a marker: gives [PRECISION] to all your melee.`),
        canActivateNow: r.ok,
        disabledReason: r.reason,
      });
    } else if (
      targetTemplate.leaderProfile &&
      (attackerTemplate.keywords.includes('CHARACTER') || Boolean(attachedLeader))
    ) {
      const r = checkReady(1);
      suggestions.push({
        stratagem: RENEGADE_STRATAGEMS.find((s) => s.id === 'epic_challenge')!,
        priority: 'MEDIA',
        reason: L(`Duelo directo: otorga [PRECISION] al CHARACTER atacante para cazar a ${targetTemplate.leaderProfile.name}.`, `Direct duel: gives [PRECISION] to the attacking CHARACTER to hunt ${targetTemplate.leaderProfile.name}.`),
        canActivateNow: r.ok,
        disabledReason: r.reason,
      });
    }

    const opp = checkReady(1);
    suggestions.push({
      stratagem: RENEGADE_STRATAGEMS.find((s) => s.id === 'opportunistic_raiders')!,
      priority: attackerTemplate.keywords.includes('MOUNTED') ? 'ALTA' : 'MEDIA',
      reason: attackerTemplate.keywords.includes('MOUNTED')
        ? L('Al terminar la pelea, el Lord Discordant puede reposicionarse 12" tras una ruina o hacia otro flanco.', 'When the fight ends, the Lord Discordant can reposition 12" behind a ruin or to another flank.')
        : L('Al terminar el combate, mueve 6" (o Fall Back) para tomar cobertura u otro marcador.', 'When the fight ends, move 6" (or Fall Back) to take cover or another marker.'),
      canActivateNow: opp.ok,
      disabledReason: opp.reason,
    });
  }

  // Always mention Command Re-roll if CP available
  if (suggestions.length === 0) {
    const cr = checkReady(1);
    suggestions.push({
      stratagem: RENEGADE_STRATAGEMS.find((s) => s.id === 'command_reroll')!,
      priority: 'MEDIA',
      reason: L('Guarda 1 CP para repetir un dado crítico de Impacto, Herida, Carga (2D6) o Salvación.', 'Keep 1 CP to re-roll a critical Hit, Wound, Charge (2D6) or Save die.'),
      canActivateNow: cr.ok,
      disabledReason: cr.reason,
    });
  }

  return suggestions;
}

export function buildCombatRuleNotes(params: {
  attackerTemplate: FriendlyUnitTemplate;
  attachedLeader: FriendlyUnitTemplate | null;
  attackerState: FriendlyBoardUnitState;
  attachedLeaderState?: FriendlyBoardUnitState | null;
  targetTemplate: EnemyUnitInScenario;
  enemyRuntime: EnemyRuntimeState;
  phase: 'SHOOTING' | 'FIGHT';
  darkPact: DarkPactChoice;
  stratagemUsed: string | null;
  enhancementId: string;
  enhancementHolderId: string;
  targetOnObjective: boolean;
  targetInCover: boolean;
  distanceInches: number;
}): ExplanatoryRuleNote[] {
  const {
    attackerTemplate,
    attachedLeader,
    attackerState,
    attachedLeaderState,
    targetTemplate,
    enemyRuntime,
    phase,
    darkPact,
    stratagemUsed,
    enhancementId,
    enhancementHolderId,
    targetOnObjective,
    targetInCover,
    distanceInches,
  } = params;

  const notes: ExplanatoryRuleNote[] = [];

  if (darkPact !== 'NONE') {
    const hasIcon = hasActiveChaosIcon(
      attackerTemplate,
      attackerState,
      attachedLeader,
      attachedLeaderState
    );
    notes.push({
      title: `Pacto Oscuro: ${darkPact === 'LETHAL_HITS' ? '[LETHAL HITS]' : '[SUSTAINED HITS 1]'}`,
      source: 'PDF p. 10 · Regla de Ejército CSM',
      effect:
        (darkPact === 'LETHAL_HITS'
          ? L('Los 6s al Impactar hieren automáticamente sin tirar para Herir.', '6s to Hit wound automatically without rolling to Wound.')
          : L('Los 6s al Impactar generan +1 impacto adicional.', '6s to Hit score +1 additional hit.')) +
        (hasIcon ? L(' Chaos Icon activo: repite el chequeo L6+ si fallas.', 'Chaos Icon active: re-roll the Ld 6+ test if you fail.') : ''),
      appliesToStep: 'DARK_PACT',
    });
  }

  if (targetOnObjective) {
    notes.push({
      title: 'Raiders and Reavers (+1 FP / AP)',
      source: 'PDF p. 10 · Destacamento Renegade Raiders',
      effect: L(`El enemigo está dentro de un marcador de objetivo -> todas tus armas mejoran su FP en 1 punto (ej. FP-1 pasa a FP-2).`, `The enemy is within an objective marker -> all your weapons improve their AP by 1 (e.g. AP-1 becomes AP-2).`),
      appliesToStep: 'SAVE_ROLLS',
    });
  }

  if (phase === 'SHOOTING' && targetInCover) {
    const ignores = Boolean(attackerTemplate.hasStabilisationTalons);
    notes.push({
      title: ignores
        ? L('Stabilisation Talons anula Cobertura', 'Stabilisation Talons cancel Cover')
        : L('Cobertura Rediseñada 11ª Edición (-1 al Impactar)', 'Redesigned 11th Edition Cover (-1 to Hit)'),
      source: ignores ? 'PDF p. 8 · Habilidad Havocs' : 'Reglamento 11ª Edición',
      effect: ignores
        ? L('Los Havocs ignoran modificadores al Impactar: disparan a HP 3+ ignorando la cobertura enemiga.', 'Havocs ignore Hit modifiers: they shoot at BS 3+ ignoring enemy cover.')
        : L('Al estar la unidad enemiga en ruinas recibe -1 al Impactar (salvo armas [IGNORES COVER] / [TORRENT]).', 'With the enemy unit in ruins it gets -1 to Hit (except [IGNORES COVER] / [TORRENT] weapons).'),
      appliesToStep: 'HIT_ROLLS',
    });
  }

  if (attackerTemplate.id === 'chaos_terminators' && darkPact !== 'NONE') {
    notes.push({
      title: L('Despoilers (Repetición Total para Impactar)', 'Despoilers (Full Hit Re-rolls)'),
      source: 'PDF p. 5 · Chaos Terminator Squad',
      effect: L('Al haber declarado Pacto Oscuro, repiten TODAS las tiradas fallidas para Impactar.', 'Having declared a Dark Pact, they re-roll ALL failed Hit rolls.'),
      appliesToStep: 'HIT_ROLLS',
    });
  }

  if (
    (attackerTemplate.id === 'master_of_executions' ||
      attachedLeader?.id === 'master_of_executions') &&
    phase === 'FIGHT'
  ) {
    notes.push({
      title: 'Warp-sighted Butcher & Trophy Taker',
      source: 'PDF p. 3 · Master of Executions',
      effect:
        L('Repite Impactos en CaC vs unidades heridas/diezmadas (y Heridas si están bajo la mitad). Si mata al CHARACTER rival, ¡ganas +1 CP!', 'Re-roll melee Hits against wounded/depleted units (and Wounds if Below Half-strength). If it kills the enemy CHARACTER, you gain +1 CP!'),
      appliesToStep: 'WOUND_ROLLS',
    });
  }

  if (attackerTemplate.id === 'legionaries' && phase === 'FIGHT') {
    notes.push({
      title: 'Veterans of the Long War',
      source: 'PDF p. 6 · Legionaries',
      effect: targetOnObjective
        ? L('El enemigo pisa un marcador -> repiten TODAS las tiradas fallidas para Herir en CaC.', 'The enemy stands on a marker -> they re-roll ALL failed melee Wound rolls.')
        : L('Repiten los 1s para Herir en CaC.', 'They re-roll Wound rolls of 1 in melee.'),
      appliesToStep: 'WOUND_ROLLS',
    });
  }

  if (
    attackerTemplate.id === 'possessed' &&
    phase === 'FIGHT' &&
    darkPact !== 'NONE' &&
    !attackerState.unholyBloodshedUsed
  ) {
    notes.push({
      title: 'Unholy Bloodshed (1/batalla)',
      source: 'PDF p. 7 · Possessed',
      effect: L('Al hacer Pacto Oscuro en Combate, sus 20 ataques ganan [DEVASTATING WOUNDS] (6s para Herir = 2 Heridas Mortales directas).', 'When making a Dark Pact in the Fight phase, their 20 attacks gain [DEVASTATING WOUNDS] (6s to Wound = 2 direct Mortal Wounds).'),
      appliesToStep: 'WOUND_ROLLS',
    });
  }

  if (
    attackerTemplate.id === 'lord_discordant' &&
    phase === 'SHOOTING' &&
    targetTemplate.keywords.includes('VEHICLE') &&
    distanceInches <= 12
  ) {
    notes.push({
      title: 'Corrupt Machine Spirits',
      source: 'PDF p. 2 · Lord Discordant',
      effect: L('A ≤12" de un VEHICLE: tira 1D6 al inicio de Disparo para causar D3, 3 o D3+3 Heridas Mortales directas.', 'Within 12" of a VEHICLE: roll 1D6 at the start of Shooting to inflict D3, 3 or D3+3 direct Mortal Wounds.'),
      appliesToStep: 'DARK_PACT',
    });
  }

  if (
    phase === 'SHOOTING' &&
    enemyRuntime.spiritThiefMarked &&
    targetTemplate.keywords.includes('VEHICLE')
  ) {
    notes.push({
      title: 'Spirit Thief Activo',
      source: 'PDF p. 2 · Lord Discordant',
      effect: L('Todo tu ejército repite 1s para Herir al disparar contra este vehículo marcado.', 'Your whole army re-rolls Wound rolls of 1 when shooting this marked vehicle.'),
      appliesToStep: 'WOUND_ROLLS',
    });
  }

  if (
    attachedLeader?.id === 'master_of_possession' &&
    attachedLeader &&
    attackerState
  ) {
    notes.push({
      title: 'Daemonkin + Sacrificial Dagger',
      source: 'PDF p. 4 · Master of Possession',
      effect: L('Su unidad suma +1 Avance/Carga. Con Sacrificial Dagger activa sus ataques [PSYCHIC] suman +1 Hit / +1 Wound y [ANTI-PSYKER 2+].', 'Its unit adds +1 Advance/Charge. With Sacrificial Dagger active its [PSYCHIC] attacks get +1 Hit / +1 Wound and [ANTI-PSYKER 2+].'),
      appliesToStep: 'GENERAL',
    });
  }

  if (
    enhancementId === 'dread_reaver' &&
    (enhancementHolderId === attackerTemplate.id ||
      enhancementHolderId === attachedLeader?.id) &&
    phase === 'FIGHT'
  ) {
    notes.push({
      title: 'Mejora: Dread Reaver',
      source: 'PDF p. 10 · Mejoras',
      effect: L('Repetición total para Impactar y Herir en Combate al operar en zona enemiga (≤12").', 'Full Hit and Wound re-rolls in melee when operating in the enemy zone (≤12").'),
      appliesToStep: 'HIT_ROLLS',
    });
  }

  if (stratagemUsed) {
    const st = RENEGADE_STRATAGEMS.find((s) => s.id === stratagemUsed);
    if (st) {
      notes.push({
        title: `Estratagema: ${st.name} (${st.cpCost} CP)`,
        source: `PDF p. ${st.pdfPage} · ${st.source}`,
        effect: st.summary,
        appliesToStep: 'GENERAL',
      });
    }
  }

  return notes;
}

