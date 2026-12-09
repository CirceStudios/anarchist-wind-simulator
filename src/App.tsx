import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Target } from 'lucide-react';
import {
  ANARCHIST_WIND_UNITS,
  FORMATION_PRESETS,
  RENEGADE_ENHANCEMENTS,
  RENEGADE_STRATAGEMS,
} from './data/anarchistWindArmy';
import { buildDefaultLoadout, hasActiveChaosIcon } from './data/wargear';
import { TRAINING_SCENARIOS } from './data/scenarios';
import {
  BOARD_HEIGHT_INCHES,
  BOARD_WIDTH_INCHES,
  buildCombatRuleNotes,
  calcClosestUnitDistanceInches,
  clampMoveToMaxRadius,
  computeObjectivesControl,
  ENGAGEMENT_RANGE_INCHES,
  estimateExpectedOutput,
  evaluateAllUnitsCoherency,
  executeDarkPactStep,
  executeHitRollsStep,
  executeSavesAndDamageStep,
  executeWoundRollsStep,
  gatherEffectiveWeapons,
  getSuggestedStratagems,
  getUnitMovementBudget,
  initCombatResolution,
  regroupBrokenUnitBases,
  rerollSingleDie,
  rollD6,
  spawnEnemyModelBases,
  spawnFriendlyModelBases,
  syncFriendlyBasesWithLoadouts,
  validateDeepStrikeDrop,
} from './engine/combatEngine';
import {
  AiTurnPhaseStep,
  ActiveCombatResolution,
  BoardPosition,
  BoardVisualEvent,
  DarkPactChoice,
  EnemyAttackResolution,
  EnemyRuntimeState,
  FriendlyBoardUnitState,
  ModelBaseInstance,
  PhaseType,
  SimulationHistoryEntry,
  TrainingScenario,
  TurnPhase,
  UnitLoadoutConfig,
} from './types/warhammer';
import {
  chooseAiReserves,
  enemyHasDeepStrike,
  getAiDeploymentPositions,
  getFriendlyDeploymentPositions,
  isPositionInDeploymentZone,
  resolveEnemyUnitAttack,
  runAiChargePhase,
  runAiFightPhase,
  runAiMovementPhase,
  runAiShootingPhase,
} from './engine/opponentAi';
import {
  clearSimulationHistory,
  deleteSimulationEntry,
  loadSimulationHistory,
  saveSimulationEntry,
} from './utils/historyStorage';
import { playDiceRollFx, playKillConfirmFx } from './utils/soundFx';
import { TacticalBoard } from './components/TacticalBoard';
import { CombatConsole } from './components/CombatConsole';
import { ArmyRosterView } from './components/ArmyRosterView';
import { ScenariosView } from './components/ScenariosView';
import { HistoryView } from './components/HistoryView';
import { DeepStrikeModal } from './components/DeepStrikeModal';
import { PhaseTransitionModal } from './components/PhaseTransitionModal';
import { AiTurnModal } from './components/AiTurnModal';
import { AnarchistCodexPanel } from './components/AnarchistCodexPanel';
import { L } from './i18n';

type AppView = 'BOARD' | 'ARMY' | 'SCENARIOS' | 'HISTORY';

const createEmptyPhaseDone = () => ({
  SCOUT: false,
  COMMAND: false,
  MOVEMENT: false,
  SHOOTING: false,
  CHARGE: false,
  FIGHT: false,
});

function computeBasesCentroid(bases: ModelBaseInstance[]): BoardPosition {
  const living = bases.filter((b) => !b.destroyed);
  const src = living.length > 0 ? living : bases;
  if (src.length === 0) return { x: 30, y: 22 };
  const sum = src.reduce(
    (acc, b) => ({ x: acc.x + b.position.x, y: acc.y + b.position.y }),
    { x: 0, y: 0 }
  );
  return {
    x: Number((sum.x / src.length).toFixed(2)),
    y: Number((sum.y / src.length).toFixed(2)),
  };
}

function buildInitialFriendlyStates(
  formationId: string,
  presetDeployed = false,
  preservedLoadouts?: Map<string, UnitLoadoutConfig>
): FriendlyBoardUnitState[] {
  const preset =
    FORMATION_PRESETS.find((f) => f.id === formationId) ?? FORMATION_PRESETS[0];

  return ANARCHIST_WIND_UNITS.map((u) => {
    const posCfg = preset.positions[u.id] ?? { x: 10, y: 22 };
    const defaultAttached =
      u.id === 'master_of_executions'
        ? 'legionaries'
        : u.id === 'master_of_possession'
          ? 'possessed'
          : null;
    const loadout = preservedLoadouts?.get(u.id) ?? buildDefaultLoadout(u.id);

    return {
      unitId: u.id,
      attachedToId: defaultAttached,
      deployed: presetDeployed,
      movedInches: posCfg.movedInches ?? 0,
      advanced: posCfg.advanced ?? false,
      advanceBonusInches: 0,
      advanceDieRaw: null,
      charged: false,
      chargeRollTotal: 0,
      chargeDice: null,
      fellBack: false,
      disembarked: false,
      inReserve: posCfg.inReserve ?? false,
      deepStrikeArrivedRound: null,
      scoutsMoved: false,
      usedStratagemThisPhase: false,
      warpchargedEnginesActive: false,
      reaversHasteActive: false,
      opportunisticRaidersActive: false,
      unfailinglyObdurateActive: false,
      unholyBloodshedUsed: false,
      sacrificialDaggerActive: false,
      warpArtilleryUsed: false,
      warpArtilleryActiveThisPhase: false,
      lordPrimaryWeapon: loadout.ldPrimary ?? 'helstalker_autocannon',
      obliteratorProfile: 'focused_warp',
      activeWeaponIds: [
        loadout.legPlasmaMode === 'standard' ? 'leg_plasma_std' : 'leg_plasma_super',
        loadout.mopRiteMode === 'witchfire' ? 'mop_rite_witchfire' : 'mop_rite_focused',
      ],
      loadout,
      phaseDone: createEmptyPhaseDone(),
    };
  });
}

function buildEnemyRuntimeStates(
  scenario: TrainingScenario,
  aiReservePlan: Record<string, boolean>,
  presetDeployed = false
): EnemyRuntimeState[] {
  return scenario.enemies.map((en) => {
    const inReserve = Boolean(aiReservePlan[en.id]);
    return {
      unitId: en.id,
      spiritThiefMarked: false,
      deployed: presetDeployed && !inReserve,
      inReserve,
      hasDeepStrike: enemyHasDeepStrike(en),
      chargedThisTurn: false,
      advancedThisTurn: false,
      foughtThisPhase: false,
    };
  });
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('BOARD');
  const [scenarioId, setScenarioId] = useState<string>(TRAINING_SCENARIOS[0].id);
  const [activeFormationId, setActiveFormationId] = useState<string>(
    FORMATION_PRESETS[0].id
  );

  // 5-Turn Battle Loop State
  const [battleRound, setBattleRound] = useState<number>(1);
  const [activeTurnSide, setActiveTurnSide] = useState<'ANARCHIST_WIND' | 'ENEMY'>(
    'ANARCHIST_WIND'
  );
  const [turnPhase, setTurnPhase] = useState<TurnPhase>('DEPLOYMENT');
  const [friendlyVp, setFriendlyVp] = useState<number>(0);
  const [enemyVp, setEnemyVp] = useState<number>(0);

  const [aiReservePlan, setAiReservePlan] = useState<Record<string, boolean>>(() =>
    chooseAiReserves(TRAINING_SCENARIOS[0])
  );
  const [friendlyStates, setFriendlyStates] = useState<FriendlyBoardUnitState[]>(
    () => buildInitialFriendlyStates(FORMATION_PRESETS[0].id, false)
  );
  const [enemyStates, setEnemyStates] = useState<EnemyRuntimeState[]>(() =>
    buildEnemyRuntimeStates(
      TRAINING_SCENARIOS[0],
      chooseAiReserves(TRAINING_SCENARIOS[0]),
      false
    )
  );

  const [allBases, setAllBases] = useState<ModelBaseInstance[]>(() => {
    const initialFStates = buildInitialFriendlyStates(FORMATION_PRESETS[0].id, false);
    return [
      ...spawnFriendlyModelBases(
        initialFStates,
        FORMATION_PRESETS[0].id,
        TRAINING_SCENARIOS[0].deploymentMap
      ),
      ...spawnEnemyModelBases(TRAINING_SCENARIOS[0]),
    ];
  });

  const [enhancementId, setEnhancementId] = useState<string>('mark_of_the_hound');
  const [enhancementHolderId, setEnhancementHolderId] = useState<string>(
    'master_of_executions'
  );

  const [selectedAttackerId, setSelectedAttackerId] =
    useState<string>('legionaries');
  const [selectedTargetId, setSelectedTargetId] = useState<string>(
    TRAINING_SCENARIOS[0].enemies[0].id
  );
  const [darkPact, setDarkPact] = useState<DarkPactChoice>('LETHAL_HITS');
  const [selectedStratagemId, setSelectedStratagemId] = useState<string | null>(
    null
  );
  const [cpRemaining, setCpRemaining] = useState<number>(0);
  const [enemyCp, setEnemyCp] = useState<number>(0);
  const [friendlyCpAwardedRound, setFriendlyCpAwardedRound] = useState<number>(0);
  const [enemyCpAwardedRound, setEnemyCpAwardedRound] = useState<number>(0);

  const [combat, setCombat] = useState<ActiveCombatResolution | null>(null);
  const [enemyFightBack, setEnemyFightBack] = useState<EnemyAttackResolution | null>(
    null
  );
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Interactive Rules Enforcement, Alternating Deployment, Inter-Phase Screens & Opponent AI
  const [showDeepStrikeModal, setShowDeepStrikeModal] = useState<boolean>(true);
  const [deployingFriendlyUnitId, setDeployingFriendlyUnitId] = useState<string | null>(
    'legionaries'
  );
  const [showPhaseScreens, setShowPhaseScreens] = useState<boolean>(true);
  const [showPhaseTransition, setShowPhaseTransition] = useState<boolean>(false);

  const [showAiTurnModal, setShowAiTurnModal] = useState<boolean>(false);
  const [aiStep, setAiStep] = useState<AiTurnPhaseStep>('AI_COMMAND');
  const [aiLogs, setAiLogs] = useState<string[]>([]);
  const [aiAttacks, setAiAttacks] = useState<EnemyAttackResolution[]>([]);
  const [isAutoPlayingAi, setIsAutoPlayingAi] = useState<boolean>(false);
  const [boardEvents, setBoardEvents] = useState<BoardVisualEvent[]>([]);
  const [reopenAiModalAfterRapidIngress, setReopenAiModalAfterRapidIngress] =
    useState<boolean>(false);

  const [deepStrikeDeployUnitId, setDeepStrikeDeployUnitId] = useState<string | null>(
    null
  );
  const [enforceMovementCap, setEnforceMovementCap] = useState<boolean>(true);
  const [movementBlockedNotice, setMovementBlockedNotice] = useState<string | null>(
    null
  );
  const [despotsClaimRolledRound, setDespotsClaimRolledRound] = useState<number | null>(
    null
  );
  const [lastUtilityRollLog, setLastUtilityRollLog] = useState<string | null>(null);

  const [historyEntries, setHistoryEntries] = useState<SimulationHistoryEntry[]>(
    () => loadSimulationHistory()
  );

  const combatPhase: PhaseType = turnPhase === 'FIGHT' ? 'FIGHT' : 'SHOOTING';

  const activeScenario = useMemo(
    () =>
      TRAINING_SCENARIOS.find((s) => s.id === scenarioId) ??
      TRAINING_SCENARIOS[0],
    [scenarioId]
  );

  const attackerTemplate = useMemo(
    () =>
      ANARCHIST_WIND_UNITS.find((u) => u.id === selectedAttackerId) ??
      ANARCHIST_WIND_UNITS[0],
    [selectedAttackerId]
  );

  const attackerState = useMemo(
    () =>
      friendlyStates.find((s) => s.unitId === selectedAttackerId) ??
      friendlyStates[0],
    [friendlyStates, selectedAttackerId]
  );

  const targetTemplate = useMemo(
    () =>
      activeScenario.enemies.find((e) => e.id === selectedTargetId) ??
      activeScenario.enemies[0],
    [activeScenario, selectedTargetId]
  );

  const targetRuntime = useMemo(
    () =>
      enemyStates.find((e) => e.unitId === targetTemplate.id) ?? enemyStates[0],
    [enemyStates, targetTemplate.id]
  );

  const coherencyList = useMemo(
    () => evaluateAllUnitsCoherency(allBases, friendlyStates, activeScenario),
    [allBases, friendlyStates, activeScenario]
  );

  const onBoardActiveBases = useMemo(() => {
    const hiddenF = new Set(
      friendlyStates.filter((s) => s.inReserve || !s.deployed).map((s) => s.unitId)
    );
    const hiddenE = new Set(
      enemyStates.filter((e) => e.inReserve || !e.deployed).map((e) => e.unitId)
    );
    return allBases.filter((b) => {
      if (b.side === 'FRIENDLY' && hiddenF.has(b.unitId)) return false;
      if (b.side === 'ENEMY' && hiddenE.has(b.unitId)) return false;
      return true;
    });
  }, [allBases, friendlyStates, enemyStates]);

  const objectiveControls = useMemo(
    () => computeObjectivesControl(onBoardActiveBases, activeScenario.objectives),
    [onBoardActiveBases, activeScenario.objectives]
  );

  const attackerBases = useMemo(() => {
    const leaderIds = friendlyStates
      .filter((s) => s.attachedToId === selectedAttackerId)
      .map((s) => s.unitId);
    const ids = new Set([selectedAttackerId, ...leaderIds]);
    return allBases.filter((b) => b.side === 'FRIENDLY' && ids.has(b.unitId));
  }, [allBases, friendlyStates, selectedAttackerId]);

  const targetBases = useMemo(
    () =>
      allBases.filter(
        (b) => b.side === 'ENEMY' && b.unitId === targetTemplate.id
      ),
    [allBases, targetTemplate.id]
  );

  const {
    entries: weaponEntries,
    distanceInches,
    targetInCover,
    targetOnObjective,
    attachedLeader,
  } = useMemo(
    () =>
      gatherEffectiveWeapons({
        attackerState,
        allFriendlyStates: friendlyStates,
        attackerBases,
        targetBases,
        enemyTemplate: targetTemplate,
        enemyRuntime: targetRuntime,
        terrain: activeScenario.terrain,
        objectives: activeScenario.objectives,
        phase: combatPhase,
        darkPact,
        stratagemUsed: selectedStratagemId,
        enhancementId,
        enhancementHolderId,
      }),
    [
      attackerState,
      friendlyStates,
      attackerBases,
      targetBases,
      targetTemplate,
      targetRuntime,
      activeScenario,
      combatPhase,
      darkPact,
      selectedStratagemId,
      enhancementId,
      enhancementHolderId,
    ]
  );

  const { expectedWounds, expectedKills } = useMemo(
    () => estimateExpectedOutput(weaponEntries, targetTemplate),
    [weaponEntries, targetTemplate]
  );

  const movementBudget = useMemo(
    () =>
      getUnitMovementBudget({
        unitId: selectedAttackerId,
        turnPhase,
        friendlyStates,
        enhancementId,
        enhancementHolderId,
        enforceMovementCap,
      }),
    [
      selectedAttackerId,
      turnPhase,
      friendlyStates,
      enhancementId,
      enhancementHolderId,
      enforceMovementCap,
    ]
  );

  const stratagemSuggestions = useMemo(
    () =>
      getSuggestedStratagems({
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
        anyReserveUnits: friendlyStates.some((s) => s.inReserve),
      }),
    [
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
      friendlyStates,
    ]
  );

  const attachedLeaderState = useMemo(
    () =>
      friendlyStates.find((s) => s.attachedToId === selectedAttackerId) ?? null,
    [friendlyStates, selectedAttackerId]
  );

  const activeRuleNotes = useMemo(
    () =>
      buildCombatRuleNotes({
        attackerTemplate,
        attachedLeader,
        attackerState,
        attachedLeaderState,
        targetTemplate,
        enemyRuntime: targetRuntime,
        phase: combatPhase,
        darkPact,
        stratagemUsed: combat?.stratagemUsed ?? selectedStratagemId,
        enhancementId,
        enhancementHolderId,
        targetOnObjective,
        targetInCover,
        distanceInches,
      }),
    [
      attackerTemplate,
      attachedLeader,
      attackerState,
      attachedLeaderState,
      targetTemplate,
      targetRuntime,
      combatPhase,
      darkPact,
      combat?.stratagemUsed,
      selectedStratagemId,
      enhancementId,
      enhancementHolderId,
      targetOnObjective,
      targetInCover,
      distanceInches,
    ]
  );

  const snapshotTurnStartPositions = () => {
    setAllBases((prev) =>
      prev.map((b) => ({
        ...b,
        turnStartPosition: { ...b.position },
      }))
    );
  };

  const enterFriendlyPhase = (nextPhase: TurnPhase, roundOverride?: number) => {
    const targetRound = roundOverride ?? battleRound;
    if (
      nextPhase === 'SCOUT' ||
      nextPhase === 'MOVEMENT' ||
      nextPhase === 'CHARGE' ||
      nextPhase === 'FIGHT'
    ) {
      snapshotTurnStartPositions();
    }
    if (turnPhase === 'SCOUT' && nextPhase !== 'SCOUT') {
      setFriendlyStates((prev) => prev.map((u) => ({ ...u, scoutsMoved: true })));
    }
    if (nextPhase === 'COMMAND' && friendlyCpAwardedRound < targetRound) {
      setCpRemaining((c) => c + 1);
      setFriendlyCpAwardedRound(targetRound);
      setLastUtilityRollLog(
        L(`Fase de Mando (Ronda ${targetRound}): +1 CP recibido al inicio de tu fase.`, `Command Phase (Round ${targetRound}): +1 CP received at the start of your phase.`)
      );
    } else {
      setLastUtilityRollLog(null);
    }

    if (nextPhase === 'FIGHT') {
      setEnemyStates((prev) => prev.map((e) => ({ ...e, foughtThisPhase: false })));
    }

    setTurnPhase(nextPhase);
    setCombat(null);
    setEnemyFightBack(null);
    setSelectedStratagemId(null);
    setMovementBlockedNotice(null);
    setBoardEvents([]);
    setFriendlyStates((prev) =>
      prev.map((u) => ({
        ...u,
        usedStratagemThisPhase: false,
        opportunisticRaidersActive: false,
        unfailinglyObdurateActive: false,
      }))
    );

    if (nextPhase !== 'DEPLOYMENT' && showPhaseScreens) {
      setShowPhaseTransition(true);
    }
  };

  const handleConfirmDeepStrikeModal = (choices: {
    chaos_terminators: boolean;
    obliterators: boolean;
    startAlternatingDeployment: boolean;
  }) => {
    const startAlt = choices.startAlternatingDeployment;
    const updatedFriendly = friendlyStates.map((u) => {
      const inRes =
        u.unitId === 'chaos_terminators'
          ? choices.chaos_terminators
          : u.unitId === 'obliterators'
            ? choices.obliterators
            : u.inReserve;
      return {
        ...u,
        inReserve: inRes,
        deployed: startAlt ? false : !inRes,
      };
    });

    const updatedEnemies = enemyStates.map((e) => ({
      ...e,
      inReserve: Boolean(aiReservePlan[e.unitId]),
      deployed: startAlt ? false : !aiReservePlan[e.unitId],
      chargedThisTurn: false,
      advancedThisTurn: false,
      foughtThisPhase: false,
    }));

    setFriendlyStates(updatedFriendly);
    setEnemyStates(updatedEnemies);

    if (!startAlt) {
      setAllBases([
        ...spawnFriendlyModelBases(
          updatedFriendly,
          activeFormationId,
          activeScenario.deploymentMap
        ),
        ...spawnEnemyModelBases(activeScenario),
      ]);
      setShowDeepStrikeModal(false);
      const firstPhase: TurnPhase =
        enhancementId === 'mark_of_the_hound' ? 'SCOUT' : 'COMMAND';
      enterFriendlyPhase(firstPhase, 1);
    } else {
      const firstUndeployed = ANARCHIST_WIND_UNITS.find((u) => {
        const st = updatedFriendly.find((s) => s.unitId === u.id);
        return st && !st.attachedToId && !st.inReserve && !st.deployed;
      });
      setDeployingFriendlyUnitId(firstUndeployed?.id ?? null);
      setShowDeepStrikeModal(false);
      setTurnPhase('DEPLOYMENT');
      setShowPhaseTransition(false);
      setMovementBlockedNotice(null);
    }
  };

  const handleAttemptDeployFriendlyUnit = (
    unitId: string,
    centerPos: BoardPosition
  ) => {
    const proposed = getFriendlyDeploymentPositions(
      unitId,
      centerPos,
      allBases,
      friendlyStates
    );
    const allValid =
      proposed.length > 0 &&
      proposed.every((p) =>
        isPositionInDeploymentZone(p.pos, 'FRIENDLY', activeScenario.deploymentMap)
      );
    if (!allValid) {
      setMovementBlockedNotice(
        L(`Zona ilegal: debes desplegar toda la unidad dentro de tu zona de despliegue (${activeScenario.deploymentMap}).`, `Illegal zone: you must deploy the whole unit inside your deployment zone (${activeScenario.deploymentMap}).`)
      );
      return;
    }

    const posMap = new Map(proposed.map((p) => [p.baseId, p.pos]));
    let nextBases = allBases.map((b) =>
      posMap.has(b.id)
        ? {
            ...b,
            position: posMap.get(b.id)!,
            turnStartPosition: { ...posMap.get(b.id)! },
          }
        : b
    );

    const attachedIds = new Set(
      friendlyStates.filter((s) => s.attachedToId === unitId).map((s) => s.unitId)
    );
    const nextFriendly = friendlyStates.map((u) =>
      u.unitId === unitId || attachedIds.has(u.unitId)
        ? { ...u, deployed: true }
        : u
    );

    // Enemy AI deploys 1 non-reserve unit in response
    let nextEnemies = enemyStates.map((e) => ({ ...e }));
    const nextAiUnit = nextEnemies.find((e) => !e.inReserve && !e.deployed);
    let aiNotice = '';

    if (nextAiUnit) {
      const enemyTmpl = activeScenario.enemies.find((en) => en.id === nextAiUnit.unitId);
      if (enemyTmpl) {
        const aiPositions = getAiDeploymentPositions(enemyTmpl, nextBases, activeScenario);
        const aiMap = new Map(aiPositions.map((p) => [p.baseId, p.pos]));
        nextBases = nextBases.map((b) =>
          aiMap.has(b.id)
            ? {
                ...b,
                position: aiMap.get(b.id)!,
                turnStartPosition: { ...aiMap.get(b.id)! },
              }
            : b
        );
        nextAiUnit.deployed = true;
        aiNotice = L(` La IA respondió desplegando ${enemyTmpl.name}.`, `The AI responded by deploying ${enemyTmpl.name}.`);
      }
    }

    const remainingFriendly = ANARCHIST_WIND_UNITS.filter((u) => {
      const st = nextFriendly.find((s) => s.unitId === u.id);
      return st && !st.attachedToId && !st.inReserve && !st.deployed;
    });

    // If player has deployed all friendly units, AI places any leftover non-reserve units
    if (remainingFriendly.length === 0) {
      for (const rem of nextEnemies) {
        if (!rem.inReserve && !rem.deployed) {
          const enemyTmpl = activeScenario.enemies.find((en) => en.id === rem.unitId);
          if (enemyTmpl) {
            const aiPositions = getAiDeploymentPositions(enemyTmpl, nextBases, activeScenario);
            const aiMap = new Map(aiPositions.map((p) => [p.baseId, p.pos]));
            nextBases = nextBases.map((b) =>
              aiMap.has(b.id)
                ? {
                    ...b,
                    position: aiMap.get(b.id)!,
                    turnStartPosition: { ...aiMap.get(b.id)! },
                  }
                : b
            );
            rem.deployed = true;
          }
        }
      }
    }

    setAllBases(nextBases);
    setFriendlyStates(nextFriendly);
    setEnemyStates(nextEnemies);
    setMovementBlockedNotice(null);
    playDiceRollFx(soundEnabled);

    const fName = ANARCHIST_WIND_UNITS.find((u) => u.id === unitId)?.name ?? unitId;
    setLastUtilityRollLog(`Desplegada: ${fName}.${aiNotice}`);

    if (remainingFriendly.length === 0) {
      setDeployingFriendlyUnitId(null);
      const firstPhase: TurnPhase =
        enhancementId === 'mark_of_the_hound' ? 'SCOUT' : 'COMMAND';
      enterFriendlyPhase(firstPhase, 1);
    } else {
      setDeployingFriendlyUnitId(remainingFriendly[0].id);
    }
  };

  const handleAutoDeployRemaining = () => {
    const presetFriendlyBases = spawnFriendlyModelBases(
      friendlyStates,
      activeFormationId,
      activeScenario.deploymentMap
    );
    const presetEnemyBases = spawnEnemyModelBases(activeScenario);
    const presetMap = new Map([...presetFriendlyBases, ...presetEnemyBases].map((b) => [b.id, b.position]));

    const undeployedFriendlyIds = new Set(
      friendlyStates.filter((s) => !s.inReserve && !s.deployed).map((s) => s.unitId)
    );
    const undeployedEnemyIds = new Set(
      enemyStates.filter((e) => !e.inReserve && !e.deployed).map((e) => e.unitId)
    );

    setAllBases((prev) =>
      prev.map((b) => {
        const shouldPlace =
          (b.side === 'FRIENDLY' && undeployedFriendlyIds.has(b.unitId)) ||
          (b.side === 'ENEMY' && undeployedEnemyIds.has(b.unitId));
        if (!shouldPlace) return b;
        const pos = presetMap.get(b.id) ?? b.position;
        return { ...b, position: pos, turnStartPosition: { ...pos } };
      })
    );

    setFriendlyStates((prev) =>
      prev.map((u) => (u.inReserve ? u : { ...u, deployed: true }))
    );
    setEnemyStates((prev) =>
      prev.map((e) => (e.inReserve ? e : { ...e, deployed: true }))
    );
    setDeployingFriendlyUnitId(null);
    const firstPhase: TurnPhase =
      enhancementId === 'mark_of_the_hound' ? 'SCOUT' : 'COMMAND';
    enterFriendlyPhase(firstPhase, 1);
  };

  const handleLoadScenario = (nextScenarioId: string) => {
    const sc =
      TRAINING_SCENARIOS.find((s) => s.id === nextScenarioId) ??
      TRAINING_SCENARIOS[0];
    const nextAiReserves = chooseAiReserves(sc);
    const preservedLoadouts = new Map(
      friendlyStates.map((s) => [s.unitId, s.loadout])
    );
    const freshFriendly = buildInitialFriendlyStates(
      activeFormationId,
      false,
      preservedLoadouts
    );
    setScenarioId(sc.id);
    setAiReservePlan(nextAiReserves);
    setBattleRound(1);
    setActiveTurnSide('ANARCHIST_WIND');
    setTurnPhase('DEPLOYMENT');
    setFriendlyVp(0);
    setEnemyVp(0);
    setCpRemaining(0);
    setEnemyCp(0);
    setFriendlyCpAwardedRound(0);
    setEnemyCpAwardedRound(0);
    setFriendlyStates(freshFriendly);
    setEnemyStates(buildEnemyRuntimeStates(sc, nextAiReserves, false));
    setAllBases([
      ...spawnFriendlyModelBases(freshFriendly, activeFormationId, sc.deploymentMap),
      ...spawnEnemyModelBases(sc),
    ]);
    setSelectedTargetId(sc.enemies[0].id);
    setCombat(null);
    setEnemyFightBack(null);
    setSelectedStratagemId(null);
    setDeepStrikeDeployUnitId(null);
    setDeployingFriendlyUnitId('legionaries');
    setMovementBlockedNotice(null);
    setDespotsClaimRolledRound(null);
    setLastUtilityRollLog(null);
    setShowAiTurnModal(false);
    setIsAutoPlayingAi(false);
    setBoardEvents([]);
    setShowPhaseTransition(false);
    setShowDeepStrikeModal(true);
    setActiveView('BOARD');
  };

  const handleApplyFormation = (formationId: string) => {
    const preset =
      FORMATION_PRESETS.find((f) => f.id === formationId) ??
      FORMATION_PRESETS[0];
    setActiveFormationId(preset.id);
    const updatedStates = friendlyStates.map((unit) => {
      const cfg = preset.positions[unit.unitId];
      if (!cfg) return { ...unit, deployed: true };
      return {
        ...unit,
        deployed: true,
        movedInches: cfg.movedInches ?? 0,
        advanced: cfg.advanced ?? false,
        inReserve: cfg.inReserve ?? false,
      };
    });
    setFriendlyStates(updatedStates);
    setAllBases((prev) => [
      ...spawnFriendlyModelBases(
        updatedStates,
        preset.id,
        activeScenario.deploymentMap
      ),
      ...prev.filter((b) => b.side === 'ENEMY'),
    ]);
    setCombat(null);
    setEnemyFightBack(null);
    setMovementBlockedNotice(null);
  };

  const handleMoveBase = (
    baseId: string,
    newPos: BoardPosition,
    moveWholeUnit: boolean
  ) => {
    setAllBases((prev) => {
      const movedBase = prev.find((b) => b.id === baseId);
      if (!movedBase) return prev;

      if (movedBase.side === 'ENEMY' || !enforceMovementCap) {
        if (!moveWholeUnit) {
          return prev.map((b) =>
            b.id === baseId ? { ...b, position: newPos } : b
          );
        }
        const dx = newPos.x - movedBase.position.x;
        const dy = newPos.y - movedBase.position.y;
        return prev.map((b) => {
          if (b.side === movedBase.side && b.unitId === movedBase.unitId && !b.destroyed) {
            return {
              ...b,
              position: {
                x: Math.max(0.6, Math.min(BOARD_WIDTH_INCHES - 0.6, Number((b.position.x + dx).toFixed(2)))),
                y: Math.max(0.6, Math.min(BOARD_HEIGHT_INCHES - 0.6, Number((b.position.y + dy).toFixed(2)))),
              },
            };
          }
          return b;
        });
      }

      // Friendly movement strictly capped to unit's legal movement allowance in current TurnPhase
      const st = friendlyStates.find((s) => s.unitId === movedBase.unitId);
      const hostId = st?.attachedToId ?? movedBase.unitId;
      const budget = getUnitMovementBudget({
        unitId: hostId,
        turnPhase,
        friendlyStates,
        enhancementId,
        enhancementHolderId,
        enforceMovementCap: true,
      });

      const clampRes = clampMoveToMaxRadius(
        movedBase.turnStartPosition,
        newPos,
        budget.maxMoveInches
      );

      if (clampRes.wasClamped) {
        const tmpl = ANARCHIST_WIND_UNITS.find((u) => u.id === hostId);
        if (budget.maxMoveInches === 0) {
          setMovementBlockedNotice(
            L(`Movimiento bloqueado para ${tmpl?.name}: en fase ${turnPhase} su movimiento permitido es 0" (${budget.moveLabel}).`, `Movement blocked for ${tmpl?.name}: in phase ${turnPhase} its allowed move is 0" (${budget.moveLabel}).`)
          );
        } else {
          setMovementBlockedNotice(
            L(`Límite alcanzado (${budget.maxMoveInches}"): ${tmpl?.name} no puede mover ${clampRes.attemptedDist.toFixed(1)}" más allá de su halo legal.`, `Limit reached (${budget.maxMoveInches}"): ${tmpl?.name} cannot move ${clampRes.attemptedDist.toFixed(1)}" beyond its legal halo.`)
          );
        }
      } else {
        setMovementBlockedNotice(null);
      }

      const finalMovedPos = clampRes.clampedPos;
      const movedDistFromStart = Math.hypot(
        finalMovedPos.x - movedBase.turnStartPosition.x,
        finalMovedPos.y - movedBase.turnStartPosition.y
      );

      if (turnPhase === 'MOVEMENT') {
        setFriendlyStates((fs) =>
          fs.map((u) =>
            u.unitId === hostId
              ? { ...u, movedInches: Number(movedDistFromStart.toFixed(1)) }
              : u
          )
        );
      }

      if (!moveWholeUnit) {
        return prev.map((b) =>
          b.id === baseId ? { ...b, position: finalMovedPos } : b
        );
      }

      const dx = finalMovedPos.x - movedBase.position.x;
      const dy = finalMovedPos.y - movedBase.position.y;
      const leaders = friendlyStates
        .filter((s) => s.attachedToId === hostId)
        .map((s) => s.unitId);
      const groupIds = new Set([hostId, ...leaders]);

      return prev.map((b) => {
        if (b.side === 'FRIENDLY' && groupIds.has(b.unitId) && !b.destroyed) {
          const desired = {
            x: Math.max(0.6, Math.min(BOARD_WIDTH_INCHES - 0.6, Number((b.position.x + dx).toFixed(2)))),
            y: Math.max(0.6, Math.min(BOARD_HEIGHT_INCHES - 0.6, Number((b.position.y + dy).toFixed(2)))),
          };
          const memberClamp = clampMoveToMaxRadius(
            b.turnStartPosition,
            desired,
            budget.maxMoveInches
          );
          return { ...b, position: memberClamp.clampedPos };
        }
        return b;
      });
    });
  };

  const handleRegroupUnit = (unitId: string, side: 'FRIENDLY' | 'ENEMY') => {
    setAllBases((prev) =>
      regroupBrokenUnitBases(prev, unitId, side, friendlyStates)
    );
  };

  const handleAttemptDeepStrikeDrop = (unitId: string, centerPos: BoardPosition) => {
    const offBoardEnemyIds = new Set(
      enemyStates.filter((e) => e.inReserve || !e.deployed).map((e) => e.unitId)
    );
    const basesForDropCheck = allBases.filter(
      (b) => b.side === 'FRIENDLY' || !offBoardEnemyIds.has(b.unitId)
    );
    const res = validateDeepStrikeDrop(centerPos, unitId, basesForDropCheck);
    if (!res.isValid) {
      setMovementBlockedNotice(
        L(`Deep Strike ilegal (${res.minEnemyDistance.toFixed(1)}" < 9.0"): debes desplegar a más de 9.0" horizontales de toda peana enemiga.`, `Illegal Deep Strike (${res.minEnemyDistance.toFixed(1)}" < 9.0"): you must deploy more than 9.0" horizontally from every enemy base.`)
      );
      return;
    }

    const posMap = new Map(res.proposedPositions.map((p) => [p.baseId, p.pos]));
    setAllBases((prev) =>
      prev.map((b) =>
        posMap.has(b.id)
          ? {
              ...b,
              position: posMap.get(b.id)!,
              turnStartPosition: { ...posMap.get(b.id)! },
            }
          : b
      )
    );

    const usedRapidIngress = activeTurnSide === 'ENEMY';
    if (usedRapidIngress) {
      setCpRemaining((c) => Math.max(0, c - 1));
    }

    setFriendlyStates((prev) =>
      prev.map((u) =>
        u.unitId === unitId
          ? {
              ...u,
              deployed: true,
              inReserve: false,
              deepStrikeArrivedRound: battleRound,
              movedInches: 0,
              advanced: false,
              phaseDone: {
                ...u.phaseDone,
                MOVEMENT: true,
              },
            }
          : u
      )
    );

    const tmpl = ANARCHIST_WIND_UNITS.find((u) => u.id === unitId);
    setDeepStrikeDeployUnitId(null);
    setSelectedAttackerId(unitId);
    setMovementBlockedNotice(null);
    setBoardEvents((prev) => [
      ...prev,
      {
        id: `ds_player_${unitId}_${Date.now()}`,
        type: 'DEEP_STRIKE',
        side: 'FRIENDLY',
        unitName: tmpl?.name ?? unitId,
        from: centerPos,
        to: centerPos,
        label: `DS ${tmpl?.name.replace('Chaos ', '') ?? unitId} (${res.minEnemyDistance.toFixed(1)}")`,
        success: true,
      },
    ]);
    setLastUtilityRollLog(
      L(`${tmpl?.name} desplegada por ${usedRapidIngress ? 'Rapid Ingress (1 CP)' : 'Deep Strike'} a ${res.minEnemyDistance.toFixed(1)}" del enemigo más cercano (>9.0" válido).`, `${tmpl?.name} deployed by ${usedRapidIngress ? 'Rapid Ingress (1 CP)' : 'Deep Strike'} ${res.minEnemyDistance.toFixed(1)}" from the nearest enemy (>9.0" valid).`)
    );
    playKillConfirmFx(soundEnabled);

    if (reopenAiModalAfterRapidIngress) {
      setReopenAiModalAfterRapidIngress(false);
      setShowAiTurnModal(true);
      setAiLogs((logs) => [
        ...logs,
        L(`Rapid Ingress (1 CP): ${tmpl?.name} cae desde Reserva a ${res.minEnemyDistance.toFixed(1)}" de tus rivales.`, `Rapid Ingress (1 CP): ${tmpl?.name} drops from Reserves ${res.minEnemyDistance.toFixed(1)}" from your opponents.`),
      ]);
    }
  };

  const startEnemyAiTurn = () => {
    setCombat(null);
    setEnemyFightBack(null);
    setSelectedStratagemId(null);
    setDeepStrikeDeployUnitId(null);
    setMovementBlockedNotice(null);

    let gainedFriendly = 0;
    if (battleRound >= 2) {
      const held = objectiveControls.filter(
        (o) => o.controller === 'ANARCHIST_WIND'
      ).length;
      gainedFriendly = Math.min(15, held * 5);
      setFriendlyVp((vp) => vp + gainedFriendly);
    }

    setFriendlyStates((prev) =>
      prev.map((u) => ({
        ...u,
        usedStratagemThisPhase: false,
        opportunisticRaidersActive: false,
        unfailinglyObdurateActive: false,
        warpArtilleryActiveThisPhase: false,
        sacrificialDaggerActive: false,
      }))
    );

    const initialLogs: string[] = [];
    if (enemyCpAwardedRound < battleRound) {
      setCpRemaining((c) => c + 1);
      setEnemyCp((c) => c + 1);
      setEnemyCpAwardedRound(battleRound);
      initialLogs.push(
        L(`Fase de Mando IA (Ronda ${battleRound}): +1 CP para Anarchist Wind y +1 CP para la IA Enemiga.`, `AI Command Phase (Round ${battleRound}): +1 CP for the Anarchist Wind and +1 CP for the Enemy AI.`)
      );
    }

    if (battleRound >= 2) {
      const heldE = objectiveControls.filter((o) => o.controller === 'ENEMY').length;
      const gainedE = Math.min(15, heldE * 5);
      setEnemyVp((vp) => vp + gainedE);
      initialLogs.push(
        L(`Primaria IA (Ronda ${battleRound}): ${heldE} objetivo(s) -> +${gainedE} VP para ${activeScenario.faction}.`, `AI Primary (Round ${battleRound}): ${heldE} objective(s) -> +${gainedE} VP for ${activeScenario.faction}.`)
      );
    } else {
      initialLogs.push(
        L(`Ronda 1 Mando IA: los objetivos puntúan a partir de la Ronda 2. (Tus marcadores sumaron +${gainedFriendly} VP).`, `Round 1 AI Command: objectives score from Round 2. (Your markers added +${gainedFriendly} VP).`)
      );
    }

    setActiveTurnSide('ENEMY');
    setAiStep('AI_COMMAND');
    setAiLogs(initialLogs);
    setAiAttacks([]);
    setBoardEvents([]);
    setIsAutoPlayingAi(false);
    setShowAiTurnModal(true);
  };

  const handleNextAiStep = () => {
    if (aiStep === 'AI_COMMAND') {
      const res = runAiMovementPhase({
        scenario: activeScenario,
        battleRound,
        allBases,
        enemyStates,
        friendlyStates,
      });
      setAllBases(res.updatedBases);
      setEnemyStates(res.updatedEnemyStates);
      setBoardEvents(res.visualEvents);
      setAiLogs((prev) => [...prev, ...res.logs]);
      setAiStep('AI_MOVEMENT');
      playDiceRollFx(soundEnabled);
    } else if (aiStep === 'AI_MOVEMENT') {
      const res = runAiShootingPhase({
        scenario: activeScenario,
        allBases,
        enemyStates,
        friendlyStates,
      });
      setAllBases(res.updatedBases);
      setBoardEvents(res.visualEvents);
      setAiAttacks((prev) => [...prev, ...res.resolutions]);
      setAiLogs((prev) => [...prev, ...res.logs]);
      setAiStep('AI_SHOOTING');
      playDiceRollFx(soundEnabled);
    } else if (aiStep === 'AI_SHOOTING') {
      const res = runAiChargePhase({
        scenario: activeScenario,
        allBases,
        enemyStates,
        friendlyStates,
        enemyCp,
      });
      setAllBases(res.updatedBases);
      setEnemyStates(res.updatedEnemyStates);
      setEnemyCp(res.enemyCpRemaining);
      setBoardEvents(res.visualEvents);
      setAiLogs((prev) => [...prev, ...res.logs]);
      setAiStep('AI_CHARGE');
      playDiceRollFx(soundEnabled);
    } else if (aiStep === 'AI_CHARGE') {
      const res = runAiFightPhase({
        scenario: activeScenario,
        allBases,
        enemyStates,
        friendlyStates,
      });
      setAllBases(res.updatedBases);
      setBoardEvents(res.visualEvents);
      setAiAttacks((prev) => [...prev, ...res.resolutions]);
      setAiLogs((prev) => [...prev, ...res.logs]);
      setAiStep('AI_DONE');
      setIsAutoPlayingAi(false);
      if (res.resolutions.some((r) => r.friendlyModelsDestroyed > 0)) {
        playKillConfirmFx(soundEnabled);
      } else {
        playDiceRollFx(soundEnabled);
      }
    }
  };

  useEffect(() => {
    if (!showAiTurnModal || !isAutoPlayingAi || aiStep === 'AI_DONE') {
      return;
    }
    const timer = window.setTimeout(() => {
      handleNextAiStep();
    }, 1050);
    return () => window.clearTimeout(timer);
  });

  const handleFinishAiTurn = () => {
    setShowAiTurnModal(false);
    setIsAutoPlayingAi(false);
    setBoardEvents([]);
    if (battleRound < 5) {
      const nextRound = battleRound + 1;
      setBattleRound(nextRound);
      setActiveTurnSide('ANARCHIST_WIND');
      setEnemyStates((prev) =>
        prev.map((e) => ({
          ...e,
          chargedThisTurn: false,
          advancedThisTurn: false,
          foughtThisPhase: false,
        }))
      );
      setFriendlyStates((prev) =>
        prev.map((u) => ({
          ...u,
          movedInches: 0,
          advanced: false,
          advanceBonusInches: 0,
          advanceDieRaw: null,
          charged: false,
          chargeRollTotal: 0,
          chargeDice: null,
          fellBack: false,
          usedStratagemThisPhase: false,
          warpchargedEnginesActive: false,
          reaversHasteActive: false,
          opportunisticRaidersActive: false,
          unfailinglyObdurateActive: false,
          sacrificialDaggerActive: false,
          warpArtilleryActiveThisPhase: false,
          phaseDone: createEmptyPhaseDone(),
        }))
      );
      snapshotTurnStartPositions();
      enterFriendlyPhase('COMMAND', nextRound);
    } else {
      setLastUtilityRollLog(
        L(`¡Fin de la Ronda 5! Marcador final: Anarchist Wind ${friendlyVp} VP vs ${enemyVp} VP ${activeScenario.faction}.`, `End of Round 5! Final score: Anarchist Wind ${friendlyVp} VP vs ${enemyVp} VP ${activeScenario.faction}.`)
      );
    }
  };

  const handleAdvanceTurn = () => {
    if (activeTurnSide === 'ANARCHIST_WIND') {
      startEnemyAiTurn();
    } else {
      handleFinishAiTurn();
    }
  };

  const handleResetRound = () => {
    const freshReserves = chooseAiReserves(activeScenario);
    setAiReservePlan(freshReserves);
    setBattleRound(1);
    setActiveTurnSide('ANARCHIST_WIND');
    setTurnPhase('DEPLOYMENT');
    setFriendlyVp(0);
    setEnemyVp(0);
    setCpRemaining(0);
    setEnemyCp(0);
    setFriendlyCpAwardedRound(0);
    setEnemyCpAwardedRound(0);
    setCombat(null);
    setEnemyFightBack(null);
    setSelectedStratagemId(null);
    setDeepStrikeDeployUnitId(null);
    setDeployingFriendlyUnitId('legionaries');
    setMovementBlockedNotice(null);
    setDespotsClaimRolledRound(null);
    setLastUtilityRollLog(null);
    setShowAiTurnModal(false);
    setIsAutoPlayingAi(false);
    setBoardEvents([]);
    setShowPhaseTransition(false);
    const preservedLoadouts = new Map(
      friendlyStates.map((s) => [s.unitId, s.loadout])
    );
    const freshF = buildInitialFriendlyStates(
      activeFormationId,
      false,
      preservedLoadouts
    );
    setFriendlyStates(freshF);
    setEnemyStates(buildEnemyRuntimeStates(activeScenario, freshReserves, false));
    setAllBases([
      ...spawnFriendlyModelBases(
        freshF,
        activeFormationId,
        activeScenario.deploymentMap
      ),
      ...spawnEnemyModelBases(activeScenario),
    ]);
    setShowDeepStrikeModal(true);
  };

  const handleResetDummies = () => {
    setCombat(null);
    setEnemyFightBack(null);
    setAllBases((prev) => [
      ...prev.filter((b) => b.side === 'FRIENDLY'),
      ...spawnEnemyModelBases(activeScenario),
    ]);
  };

  const handleChangeTurnPhase = (nextPhase: TurnPhase) => {
    enterFriendlyPhase(nextPhase);
  };

  const handleUpdateUnitFlag = (
    unitId: string,
    patch: Partial<FriendlyBoardUnitState>
  ) => {
    setFriendlyStates((prev) =>
      prev.map((u) => (u.unitId === unitId ? { ...u, ...patch } : u))
    );
  };

  const handleUpdateUnitLoadout = (
    unitId: string,
    loadoutPatch: Partial<UnitLoadoutConfig>
  ) => {
    setFriendlyStates((prev) => {
      const next = prev.map((u) => {
        if (u.unitId !== unitId) return u;
        const merged: UnitLoadoutConfig = {
          ...(u.loadout ?? buildDefaultLoadout(unitId)),
          ...loadoutPatch,
        };
        return {
          ...u,
          loadout: merged,
          lordPrimaryWeapon:
            unitId === 'lord_discordant' && merged.ldPrimary
              ? merged.ldPrimary
              : u.lordPrimaryWeapon,
        };
      });
      setAllBases((bases) => syncFriendlyBasesWithLoadouts(bases, next));
      return next;
    });
    setCombat(null);
  };

  const handleResetOptimalLoadouts = (unitId?: string) => {
    setFriendlyStates((prev) => {
      const next = prev.map((u) => {
        if (unitId && u.unitId !== unitId) return u;
        const def = buildDefaultLoadout(u.unitId);
        return {
          ...u,
          loadout: def,
          lordPrimaryWeapon:
            u.unitId === 'lord_discordant'
              ? 'helstalker_autocannon'
              : u.lordPrimaryWeapon,
          obliteratorProfile:
            u.unitId === 'obliterators' ? 'focused_warp' : u.obliteratorProfile,
        };
      });
      setAllBases((bases) => syncFriendlyBasesWithLoadouts(bases, next));
      return next;
    });
    setCombat(null);
  };

  const handleToggleUnitPhaseDone = (unitId: string) => {
    if (turnPhase === 'DEPLOYMENT') return;
    setFriendlyStates((prev) =>
      prev.map((u) =>
        u.unitId === unitId
          ? {
              ...u,
              phaseDone: {
                ...u.phaseDone,
                [turnPhase]: !u.phaseDone[turnPhase],
              },
            }
          : u
      )
    );
  };

  const handleToggleSpiritThief = (enemyId: string) => {
    setEnemyStates((prev) =>
      prev.map((e) =>
        e.unitId === enemyId
          ? { ...e, spiritThiefMarked: !e.spiritThiefMarked }
          : e
      )
    );
  };

  const handleToggleAttachment = (
    leaderId: string,
    targetSquadId: string | null
  ) => {
    setFriendlyStates((prev) =>
      prev.map((u) =>
        u.unitId === leaderId ? { ...u, attachedToId: targetSquadId } : u
      )
    );
    if (targetSquadId && selectedAttackerId === leaderId) {
      setSelectedAttackerId(targetSquadId);
    }
  };

  const handleRollDespotsClaim = () => {
    if (despotsClaimRolledRound === battleRound) return;
    playDiceRollFx(soundEnabled);
    const holderBases = allBases.filter(
      (b) => b.side === 'FRIENDLY' && b.unitId === enhancementHolderId && !b.destroyed
    );
    const inEnemyHalfBonus = holderBases.some((b) => {
      if (activeScenario.deploymentMap === 'Dawn of War') {
        return b.position.y >= 22;
      }
      if (
        activeScenario.deploymentMap === 'Search and Destroy' ||
        activeScenario.deploymentMap === 'Crucible of Battle'
      ) {
        return b.position.x / 60 + b.position.y / 44 >= 1;
      }
      return b.position.x >= 30;
    })
      ? 1
      : 0;
    const raw = rollD6();
    const total = raw + inEnemyHalfBonus;
    const success = total >= 5;
    setDespotsClaimRolledRound(battleRound);
    if (success) {
      setCpRemaining((c) => c + 1);
    }
    setLastUtilityRollLog(
      `Despot's Claim: 1D6(${raw})${inEnemyHalfBonus ? L('+1 (≤12" zona rival)', '+1 (≤12" enemy zone)') : ''} = ${total} -> ${
        success ? L('¡ÉXITO (5+)! +1 CP obtenido.', 'SUCCESS (5+)! +1 CP gained.') : 'Fallo (<5).'
      }`
    );
  };

  const handleRollAdvance = (rerollMode?: 'TYRANT' | 'CP') => {
    if (rerollMode === 'CP') {
      if (cpRemaining < 1 || attackerState.usedStratagemThisPhase) return;
      setCpRemaining((c) => c - 1);
      handleUpdateUnitFlag(selectedAttackerId, { usedStratagemThisPhase: true });
    }
    playDiceRollFx(soundEnabled);
    const raw = rollD6();
    const daemonBonus = movementBudget.hasDaemonkin ? 1 : 0;
    const totalAdv = raw + daemonBonus;
    handleUpdateUnitFlag(selectedAttackerId, {
      advanced: true,
      advanceDieRaw: raw,
      advanceBonusInches: totalAdv,
    });
    setLastUtilityRollLog(
      L(`${rerollMode ? 'Avance Repetido' : 'Avance'}: 1D6(${raw})${
        daemonBonus ? '+1 (Daemonkin)' : ''
      } = +${totalAdv}" -> Movimiento Máximo ${movementBudget.baseMoveInches + totalAdv}" ([ASSAULT] activo).`, `${rerollMode ? 'Re-rolled Advance' : 'Advance'}: 1D6(${raw})${ daemonBonus ? '+1 (Daemonkin)' : '' } = +${totalAdv}" -> Maximum Move ${movementBudget.baseMoveInches + totalAdv}" ([ASSAULT] active).`)
    );
  };

  const handleRollCharge = (rerollWithCp = false) => {
    if (rerollWithCp) {
      if (cpRemaining < 1 || attackerState.usedStratagemThisPhase) return;
      setCpRemaining((c) => c - 1);
      handleUpdateUnitFlag(selectedAttackerId, { usedStratagemThisPhase: true });
    }
    playDiceRollFx(soundEnabled);
    const d1 = rollD6();
    const d2 = rollD6();
    const daemonBonus = movementBudget.hasDaemonkin ? 1 : 0;
    const reaverObjBonus =
      attackerState.reaversHasteActive && targetOnObjective ? 1 : 0;
    const total = d1 + d2 + daemonBonus + reaverObjBonus;
    const minNeeded = Math.max(2, Math.ceil(distanceInches - ENGAGEMENT_RANGE_INCHES));
    const chargePassed = total >= minNeeded;
    setFriendlyStates((prev) =>
      prev.map((u) =>
        u.unitId === selectedAttackerId
          ? {
              ...u,
              charged: chargePassed,
              chargeDice: [d1, d2],
              chargeRollTotal: total,
              phaseDone: {
                ...u.phaseDone,
                CHARGE: chargePassed ? u.phaseDone.CHARGE : true,
              },
            }
          : u
      )
    );
    setBoardEvents((prev) => [
      ...prev,
      {
        id: `chg_player_${selectedAttackerId}_${Date.now()}`,
        type: 'CHARGE',
        side: 'FRIENDLY',
        unitName: attackerTemplate.name,
        targetName: targetTemplate.name,
        from: computeBasesCentroid(attackerBases),
        to: computeBasesCentroid(targetBases),
        label: L(`Carga 2D6[${d1}+${d2}]=${total}" ${chargePassed ? '✓' : '✗'}`, `Charge 2D6[${d1}+${d2}]=${total}" ${chargePassed ? '✓' : '✗'}`),
        success: chargePassed,
      },
    ]);
    setLastUtilityRollLog(
      `${rerollWithCp ? L('Carga Repetida', 'Re-rolled Charge') : L('Tirada de Carga', 'Charge Roll')}: 2D6[${d1}+${d2}]${
        daemonBonus ? '+1 (Daemonkin)' : ''
      }${reaverObjBonus ? '+1 (Reavers Objective)' : ''} = ${total}" (${
        chargePassed ? L(`Necesitabas ${minNeeded}+ ✓ Arrastra las peanas en el halo hasta ≤2.0"`, `You needed ${minNeeded}+ ✓ Drag the bases within the halo to ≤2.0"`) : `Fallo: necesitabas ${minNeeded}+`
      }).`
    );
  };

  const handleActivateStratagemNow = (stratId: string) => {
    const strat = RENEGADE_STRATAGEMS.find((s) => s.id === stratId);
    if (!strat) return;
    if (cpRemaining < strat.cpCost) return;

    if (stratId === 'rapid_ingress') {
      const reserveUnit = friendlyStates.find((s) => s.inReserve);
      if (reserveUnit && battleRound >= 2) {
        setDeepStrikeDeployUnitId(reserveUnit.unitId);
        setLastUtilityRollLog(
          L('Rapid Ingress (1 CP): Pulsa en el mapa a >9.0" del enemigo para desplegar desde Reserva.', 'Rapid Ingress (1 CP): Click on the map >9.0" from the enemy to deploy from Reserves.')
        );
      }
      return;
    }

    if (stratId === 'counter_offensive') {
      setCpRemaining((c) => Math.max(0, c - 2));
      setTurnPhase('FIGHT');
      setLastUtilityRollLog(
        L(`Counter-Offensive (2 CP): ¡Interrumpe la Fase de Combate enemiga y lucha ya con ${attackerTemplate.name}!`, `Counter-Offensive (2 CP): Interrupt the enemy Fight phase and fight now with ${attackerTemplate.name}!`)
      );
      return;
    }

    if (attackerState.usedStratagemThisPhase) return;

    if (stratId === 'warpcharged_engines') {
      setCpRemaining((c) => Math.max(0, c - 1));
      handleUpdateUnitFlag(selectedAttackerId, {
        warpchargedEnginesActive: true,
        advanced: true,
        advanceBonusInches: 6,
        usedStratagemThisPhase: true,
      });
      setLastUtilityRollLog(
        L('Warpcharged Engines (1 CP): Lord Discordant avanza +6" automáticos -> ¡MUEVE 20" FIJOS!', 'Warpcharged Engines (1 CP): the Lord Discordant advances an automatic +6" -> MOVES A FIXED 20"!')
      );
      return;
    }

    if (stratId === 'reavers_haste') {
      setCpRemaining((c) => Math.max(0, c - 1));
      handleUpdateUnitFlag(selectedAttackerId, {
        reaversHasteActive: true,
        usedStratagemThisPhase: true,
      });
      setLastUtilityRollLog(
        L("Reavers' Haste (1 CP): Carga tras Avanzar desbloqueada (+1 a Carga sobre marcadores).", 'Reavers\' Haste (1 CP): Charge after Advancing unlocked (+1 to Charge on markers).')
      );
      return;
    }

    if (stratId === 'opportunistic_raiders') {
      setCpRemaining((c) => Math.max(0, c - 1));
      snapshotTurnStartPositions();
      handleUpdateUnitFlag(selectedAttackerId, {
        opportunisticRaidersActive: true,
        usedStratagemThisPhase: true,
      });
      setTurnPhase('FIGHT');
      setLastUtilityRollLog(
        L(`Opportunistic Raiders (1 CP): Arrastra ${attackerTemplate.name} hasta ${
          attackerTemplate.keywords.includes('MOUNTED') ? '12"' : '6"'
        } tras combatir.`, `Opportunistic Raiders (1 CP): Drag ${attackerTemplate.name} up to ${ attackerTemplate.keywords.includes('MOUNTED') ? '12"' : '6"' } after fighting.`)
      );
      return;
    }

    if (stratId === 'unfailingly_obdurate') {
      setCpRemaining((c) => Math.max(0, c - 1));
      handleUpdateUnitFlag(selectedAttackerId, {
        unfailinglyObdurateActive: true,
        usedStratagemThisPhase: true,
      });
      setLastUtilityRollLog(
        L(`Unfailingly Obdurate (1 CP): FP enemigo empeorado en 1 contra ${attackerTemplate.name} esta fase.`, `Unfailingly Obdurate (1 CP): enemy AP worsened by 1 against ${attackerTemplate.name} this phase.`)
      );
      return;
    }

    // Combat-step stratagems (Grenades, Scour and Seize, Epic Challenge, Ruinous Raid)
    if (strat.phase === 'SHOOTING' && turnPhase !== 'SHOOTING') {
      setTurnPhase('SHOOTING');
    } else if (strat.phase === 'FIGHT' && turnPhase !== 'FIGHT') {
      setTurnPhase('FIGHT');
    }
    setSelectedStratagemId(strat.id);
    setLastUtilityRollLog(
      L(`Estratagema preparada: ${strat.name} (${strat.cpCost} CP). Se consumirá al lanzar el Paso 1.`, `Stratagem ready: ${strat.name} (${strat.cpCost} CP). It will be spent when Step 1 is launched.`)
    );
  };

  const recordSimulationToHistory = (finalCombat: ActiveCombatResolution) => {
    const attackerTmpl = ANARCHIST_WIND_UNITS.find(
      (u) => u.id === finalCombat.attackerUnitId
    )!;
    const enhPts =
      RENEGADE_ENHANCEMENTS.find((e) => e.id === enhancementId)?.points ?? 0;
    const leaderPts =
      attachedLeader &&
      (enhancementHolderId === attachedLeader.id
        ? attachedLeader.points + enhPts
        : attachedLeader.points);
    const attackerTotalPts =
      attackerTmpl.points +
      (enhancementHolderId === attackerTmpl.id ? enhPts : 0) +
      (leaderPts || 0);

    const stratObj = finalCombat.stratagemUsed
      ? RENEGADE_STRATAGEMS.find((s) => s.id === finalCombat.stratagemUsed)
      : null;

    const formationName =
      FORMATION_PRESETS.find((f) => f.id === activeFormationId)?.name ??
      'Personalizada';

    const entry: SimulationHistoryEntry = {
      id: `sim_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      battleRound,
      activeTurnSide,
      scenarioId: activeScenario.id,
      scenarioTitle: `#${activeScenario.number} ${activeScenario.title}`,
      enemyFaction: activeScenario.faction,
      formationName,
      attackerName: attachedLeader
        ? `${attackerTmpl.name} + ${attachedLeader.name}`
        : attackerTmpl.name,
      targetName: targetTemplate.name,
      phase: finalCombat.phase,
      darkPact: finalCombat.darkPact,
      stratagemUsed: stratObj?.name ?? null,
      enhancementId,
      distanceInches: finalCombat.distanceInches,
      totalWoundsDealt: finalCombat.totalWoundsLost,
      expectedWounds: finalCombat.expectedWounds,
      modelsDestroyed: finalCombat.modelsDestroyed,
      mortalWoundsDealt:
        finalCombat.devastatingMortalWounds +
        finalCombat.grenadesMortals +
        finalCombat.corruptMachineSpiritsMortals,
      attackerPoints: attackerTotalPts,
      cpSpent: stratObj?.cpCost ?? 0,
      efficiencyPer100Pts:
        (finalCombat.totalWoundsLost / Math.max(1, attackerTotalPts)) * 100,
    };

    const updated = saveSimulationEntry(entry);
    setHistoryEntries(updated);
  };

  const handleStepStartOrDarkPact = () => {
    playDiceRollFx(soundEnabled);
    const attackerTmpl = ANARCHIST_WIND_UNITS.find(
      (u) => u.id === selectedAttackerId
    )!;

    let activeStrat = selectedStratagemId;
    if (activeStrat) {
      const stratObj = RENEGADE_STRATAGEMS.find((s) => s.id === activeStrat);
      if (stratObj && cpRemaining >= stratObj.cpCost && !attackerState.usedStratagemThisPhase) {
        setCpRemaining((c) => Math.max(0, c - stratObj.cpCost));
        handleUpdateUnitFlag(attackerState.unitId, {
          usedStratagemThisPhase: true,
        });
      } else {
        activeStrat = null;
      }
    }

    const baseCombat = initCombatResolution({
      attackerUnitId: selectedAttackerId,
      targetEnemyId: selectedTargetId,
      phase: combatPhase,
      darkPact,
      stratagemUsed: activeStrat,
      distanceInches,
      inHalfRange: weaponEntries.some((e) => e.inRange && e.inHalfRange),
      targetOnObjective,
      targetInCover,
      expectedWounds,
      expectedKills,
      ruleNotes: activeRuleNotes,
    });

    const hasIcon = hasActiveChaosIcon(
      attackerTmpl,
      attackerState,
      attachedLeader,
      attachedLeaderState
    );
    const afterPact = executeDarkPactStep(
      baseCombat,
      attackerTmpl,
      attachedLeader,
      hasIcon,
      targetTemplate.keywords.includes('VEHICLE')
    );

    setCombat(afterPact);
  };

  const handleStepRollHits = () => {
    if (!combat) return;
    playDiceRollFx(soundEnabled);
    const livingBodyguard = targetBases.filter(
      (d) => !d.destroyed && !d.isLeader
    ).length;
    const livingTotal = targetBases.filter((d) => !d.destroyed).length;
    const afterHits = executeHitRollsStep(
      combat,
      weaponEntries,
      livingBodyguard,
      livingTotal
    );
    setCombat(afterHits);
  };

  const handleStepRollWounds = () => {
    if (!combat) return;
    playDiceRollFx(soundEnabled);
    const afterWounds = executeWoundRollsStep(
      combat,
      weaponEntries,
      targetTemplate
    );
    setCombat(afterWounds);
  };

  const finalizeAfterDamage = (finalCombat: ActiveCombatResolution, updatedTargetBases: ModelBaseInstance[]) => {
    if (finalCombat.modelsDestroyed > 0) {
      playKillConfirmFx(soundEnabled);
    } else {
      playDiceRollFx(soundEnabled);
    }

    if (finalCombat.trophyTakerCpGained) {
      setCpRemaining((c) => c + 1);
    }

    const updatedMap = new Map(updatedTargetBases.map((b) => [b.id, b]));
    setAllBases((prev) => prev.map((b) => updatedMap.get(b.id) ?? b));

    setFriendlyStates((prev) =>
      prev.map((u) => {
        if (u.unitId !== finalCombat.attackerUnitId) return u;
        return {
          ...u,
          unholyBloodshedUsed:
            selectedAttackerId === 'possessed' &&
            combatPhase === 'FIGHT' &&
            darkPact !== 'NONE'
              ? true
              : u.unholyBloodshedUsed,
          warpArtilleryUsed:
            selectedAttackerId === 'obliterators' &&
            combatPhase === 'SHOOTING' &&
            attackerState.warpArtilleryActiveThisPhase
              ? true
              : u.warpArtilleryUsed,
          warpArtilleryActiveThisPhase:
            selectedAttackerId === 'obliterators' && combatPhase === 'SHOOTING'
              ? false
              : u.warpArtilleryActiveThisPhase,
          phaseDone: {
            ...u.phaseDone,
            [combatPhase === 'FIGHT' ? 'FIGHT' : 'SHOOTING']: true,
          },
        };
      })
    );

    setBoardEvents((prev) => [
      ...prev,
      {
        id: `atk_player_${finalCombat.attackerUnitId}_${Date.now()}`,
        type: combatPhase === 'FIGHT' ? 'MELEE' : 'SHOOT',
        side: 'FRIENDLY',
        unitName: attackerTemplate.name,
        targetName: targetTemplate.name,
        from: computeBasesCentroid(attackerBases),
        to: computeBasesCentroid(targetBases),
        label: `${combatPhase === 'FIGHT' ? 'CaC' : 'Disp'}: ${finalCombat.totalWoundsLost}D (${finalCombat.modelsDestroyed}B)`,
        success: finalCombat.totalWoundsLost > 0,
      },
    ]);

    setCombat(finalCombat);
    setEnemyFightBack(null);
    setSelectedStratagemId(null);
    recordSimulationToHistory(finalCombat);
  };

  const handleTriggerEnemyFightBack = () => {
    const res = resolveEnemyUnitAttack({
      enemy: targetTemplate,
      allBases,
      targetFriendlyUnitId: selectedAttackerId,
      friendlyStates,
      terrain: activeScenario.terrain,
      phase: 'FIGHT',
    });

    if (res.resolution) {
      setAllBases(res.updatedBases);
      setEnemyFightBack(res.resolution);
      setEnemyStates((prev) =>
        prev.map((e) =>
          e.unitId === targetTemplate.id ? { ...e, foughtThisPhase: true } : e
        )
      );
      if (res.resolution.friendlyModelsDestroyed > 0) {
        playKillConfirmFx(soundEnabled);
      } else {
        playDiceRollFx(soundEnabled);
      }
    }
  };

  const handleStepRollSavesAndDamage = () => {
    if (!combat) return;
    const { combat: finalCombat, updatedTargetBases } = executeSavesAndDamageStep(
      combat,
      weaponEntries,
      targetTemplate,
      targetBases
    );
    finalizeAfterDamage(finalCombat, updatedTargetBases);
  };

  const handleQuickResolveAll = () => {
    const attackerTmpl = ANARCHIST_WIND_UNITS.find(
      (u) => u.id === selectedAttackerId
    )!;
    let activeStrat = selectedStratagemId;
    if (activeStrat) {
      const stratObj = RENEGADE_STRATAGEMS.find((s) => s.id === activeStrat);
      if (stratObj && cpRemaining >= stratObj.cpCost && !attackerState.usedStratagemThisPhase) {
        setCpRemaining((c) => Math.max(0, c - stratObj.cpCost));
        handleUpdateUnitFlag(attackerState.unitId, {
          usedStratagemThisPhase: true,
        });
      } else {
        activeStrat = null;
      }
    }

    const c0 = initCombatResolution({
      attackerUnitId: selectedAttackerId,
      targetEnemyId: selectedTargetId,
      phase: combatPhase,
      darkPact,
      stratagemUsed: activeStrat,
      distanceInches,
      inHalfRange: weaponEntries.some((e) => e.inRange && e.inHalfRange),
      targetOnObjective,
      targetInCover,
      expectedWounds,
      expectedKills,
      ruleNotes: activeRuleNotes,
    });
    const hasIcon = hasActiveChaosIcon(
      attackerTmpl,
      attackerState,
      attachedLeader,
      attachedLeaderState
    );
    const c1 = executeDarkPactStep(
      c0,
      attackerTmpl,
      attachedLeader,
      hasIcon,
      targetTemplate.keywords.includes('VEHICLE')
    );
    const livingBodyguard = targetBases.filter(
      (d) => !d.destroyed && !d.isLeader
    ).length;
    const livingTotal = targetBases.filter((d) => !d.destroyed).length;
    const c2 = executeHitRollsStep(c1, weaponEntries, livingBodyguard, livingTotal);
    const c3 = executeWoundRollsStep(c2, weaponEntries, targetTemplate);
    const { combat: finalCombat, updatedTargetBases } = executeSavesAndDamageStep(
      c3,
      weaponEntries,
      targetTemplate,
      targetBases
    );
    finalizeAfterDamage(finalCombat, updatedTargetBases);
  };

  const handleRerollDie = (dieId: string, stage: 'HIT' | 'WOUND' | 'SAVE') => {
    if (!combat || cpRemaining < 1 || attackerState.usedStratagemThisPhase) {
      return;
    }
    playDiceRollFx(soundEnabled);
    setCpRemaining((c) => Math.max(0, c - 1));
    handleUpdateUnitFlag(attackerState.unitId, { usedStratagemThisPhase: true });
    setCombat(rerollSingleDie(combat, dieId, stage));
  };

  const friendlyHeldCount = objectiveControls.filter(
    (o) => o.controller === 'ANARCHIST_WIND'
  ).length;
  const enemyHeldCount = objectiveControls.filter(
    (o) => o.controller === 'ENEMY'
  ).length;

  const targetAlive = targetBases.some((b) => !b.destroyed);
  const canEnemyFightBack =
    combatPhase === 'FIGHT' &&
    combat?.step === 'DAMAGE_APPLIED' &&
    targetAlive &&
    !targetRuntime.foughtThisPhase &&
    calcClosestUnitDistanceInches(attackerBases, targetBases).distanceInches <=
      ENGAGEMENT_RANGE_INCHES;

  return (
    <div className="min-h-screen flex flex-col bg-[#140A0B] text-slate-100">
      <DeepStrikeModal
        isOpen={showDeepStrikeModal}
        scenario={activeScenario}
        friendlyStates={friendlyStates}
        enhancementId={enhancementId}
        enhancementHolderId={enhancementHolderId}
        aiReservePlan={aiReservePlan}
        onConfirm={handleConfirmDeepStrikeModal}
        onCancel={() => setShowDeepStrikeModal(false)}
      />

      <PhaseTransitionModal
        isOpen={showPhaseTransition}
        turnPhase={turnPhase}
        battleRound={battleRound}
        cpRemaining={cpRemaining}
        enemyCp={enemyCp}
        friendlyStates={friendlyStates}
        allBases={allBases}
        enhancementId={enhancementId}
        enhancementHolderId={enhancementHolderId}
        despotsClaimRolledRound={despotsClaimRolledRound}
        lastUtilityRollLog={lastUtilityRollLog}
        selectedAttackerId={selectedAttackerId}
        onSelectAttacker={setSelectedAttackerId}
        onRollDespotsClaim={handleRollDespotsClaim}
        onRollAdvanceForUnit={(unitId) => {
          setSelectedAttackerId(unitId);
          playDiceRollFx(soundEnabled);
          const tmpl = ANARCHIST_WIND_UNITS.find((u) => u.id === unitId)!;
          const attached = friendlyStates.find((s) => s.attachedToId === unitId);
          const hasDaemonkin =
            unitId === 'possessed' && attached?.unitId === 'master_of_possession';
          const raw = rollD6();
          const bonus = raw + (hasDaemonkin ? 1 : 0);
          handleUpdateUnitFlag(unitId, {
            advanced: true,
            advanceDieRaw: raw,
            advanceBonusInches: bonus,
          });
          setLastUtilityRollLog(
            L(`${tmpl.name} Avance: 1D6(${raw})${hasDaemonkin ? '+1 Daemonkin' : ''} = +${bonus}" (Mov. máx ${tmpl.stats.movement + bonus}").`, `${tmpl.name} Advance: 1D6(${raw})${hasDaemonkin ? '+1 Daemonkin' : ''} = +${bonus}" (max Move ${tmpl.stats.movement + bonus}").`)
          );
        }}
        onRollChargeForUnit={(unitId) => {
          setSelectedAttackerId(unitId);
          playDiceRollFx(soundEnabled);
          const tmpl = ANARCHIST_WIND_UNITS.find((u) => u.id === unitId)!;
          const attached = friendlyStates.find((s) => s.attachedToId === unitId);
          const hasDaemonkin =
            unitId === 'possessed' && attached?.unitId === 'master_of_possession';
          const st = friendlyStates.find((s) => s.unitId === unitId);
          const d1 = rollD6();
          const d2 = rollD6();
          const reaverBonus = st?.reaversHasteActive && targetOnObjective ? 1 : 0;
          const tot = d1 + d2 + (hasDaemonkin ? 1 : 0) + reaverBonus;
          handleUpdateUnitFlag(unitId, {
            charged: true,
            chargeDice: [d1, d2],
            chargeRollTotal: tot,
          });
          setLastUtilityRollLog(
            L(`${tmpl.name} Carga: 2D6[${d1}+${d2}]${hasDaemonkin ? '+1' : ''}${reaverBonus ? '+1' : ''} = ${tot}".`, `${tmpl.name} Charge: 2D6[${d1}+${d2}]${hasDaemonkin ? '+1' : ''}${reaverBonus ? '+1' : ''} = ${tot}".`)
          );
        }}
        onActivateWarpcharged={() => handleActivateStratagemNow('warpcharged_engines')}
        onCloseAndPlayPhase={() => setShowPhaseTransition(false)}
      />

      {/* Phase Transition Modal & Deep Strike Setup stay before header */}

      {/* Strict 3-Zone Top Navigation Contract */}
      <header className="border-b border-white/10 bg-[#140A0B]/95 backdrop-blur sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveView('BOARD')}
            className="font-display text-2xl font-bold tracking-wide text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            The Anarchist Wind
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(
              [
                ['BOARD', L('Campo Táctico', 'Tactical Field')],
                ['ARMY', L('Ejército PDF', 'PDF Army')],
                ['SCENARIOS', '10 Escenarios'],
                ['HISTORY', `Historial (${historyEntries.length})`],
              ] as const
            ).map(([viewKey, label]) => {
              const active = activeView === viewKey;
              return (
                <button
                  key={viewKey}
                  type="button"
                  onClick={() => setActiveView(viewKey)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-red-600 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetRound}
              className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {L('Reiniciar Partida', 'Restart Game')}
            </button>
          </div>
        </div>

        <div className="md:hidden flex items-center gap-4 px-4 pb-2.5 overflow-x-auto text-xs font-medium border-t border-white/5 pt-2">
          {(
            [
              ['BOARD', L('Campo Táctico', 'Tactical Field')],
              ['ARMY', L('Ejército PDF', 'PDF Army')],
              ['SCENARIOS', '10 Escenarios'],
              ['HISTORY', `Historial (${historyEntries.length})`],
            ] as const
          ).map(([viewKey, label]) => (
            <button
              key={viewKey}
              type="button"
              onClick={() => setActiveView(viewKey)}
              className={`whitespace-nowrap shrink-0 pb-1 border-b-2 ${
                activeView === viewKey
                  ? 'border-red-600 text-white'
                  : 'border-transparent text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5">
        {activeView === 'BOARD' && (
          <div className="flex flex-col gap-4">
            {/* Active Scenario + 5-Turn Battle Round Control Bar */}
            <div className="bg-[#1C0E10] border border-white/10 rounded-lg px-4 py-3 flex flex-col gap-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span>
                      Escenario {String(activeScenario.number).padStart(2, '0')} / 10
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeScenario.faction} ({activeScenario.totalEnemyPoints} pts)</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-300">{activeScenario.deploymentMap}</span>
                  </div>
                  <h1 className="font-display text-2xl font-bold text-slate-100 leading-tight text-balance">
                    {activeScenario.title}
                  </h1>
                  <p className="text-xs text-slate-300 mt-0.5 max-w-3xl">
                    {activeScenario.rulesHighlight11th}
                  </p>
                </div>

                <label className="flex flex-col gap-1 shrink-0 min-w-[270px]">
                  <span className="text-xs text-slate-400">
                    {L('Escenario Enemigo (Ejército Completo)', 'Enemy Scenario (Full Army)')}
                  </span>
                  <select
                    value={activeScenario.id}
                    onChange={(e) => handleLoadScenario(e.target.value)}
                    className="bg-[#140A0B] border border-white/15 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-red-500"
                  >
                    {TRAINING_SCENARIOS.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        #{String(sc.number).padStart(2, '0')} · {sc.title} ({sc.totalEnemyPoints}p)
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* 5 Battle Rounds Bar + Objective Scoring */}
              <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setBattleRound(r)}
                        className={`px-2.5 py-1 rounded text-xs font-mono-num font-semibold border cursor-pointer transition-colors ${
                          battleRound === r
                            ? 'bg-red-600 border-red-500 text-white'
                            : r < battleRound
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                              : 'bg-[#140A0B] border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        T{r}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex bg-[#140A0B] border border-white/10 rounded p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setActiveTurnSide('ANARCHIST_WIND')}
                      className={`px-2.5 py-1 rounded cursor-pointer ${
                        activeTurnSide === 'ANARCHIST_WIND'
                          ? 'bg-red-600/80 text-white font-medium'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {L('Turno Anarchist Wind', 'Anarchist Wind Turn')}
                    </button>
                    <button
                      type="button"
                      onClick={startEnemyAiTurn}
                      className={`px-2.5 py-1 rounded cursor-pointer ${
                        activeTurnSide === 'ENEMY'
                          ? 'bg-sky-700 text-white font-medium'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {L('Turno IA Enemiga', 'Enemy AI Turn')}
                    </button>
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer ml-1">
                    <input
                      type="checkbox"
                      checked={showPhaseScreens}
                      onChange={(e) => setShowPhaseScreens(e.target.checked)}
                      className="accent-red-600"
                    />
                    <span>{L('Pantallas entre fases', 'Screens between phases')}</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <div className="flex items-center gap-2 font-mono-num">
                    <Target className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-slate-300">
                      Objetivos: <strong className="text-emerald-400">{friendlyHeldCount}</strong> vs{' '}
                      <strong className="text-sky-400">{enemyHeldCount}</strong>
                    </span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-slate-300">
                      Primaria VP: <strong className="text-red-400">{friendlyVp}</strong> -{' '}
                      <strong className="text-sky-400">{enemyVp}</strong>
                    </span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-amber-300 font-semibold">
                      CP: {cpRemaining} / IA: {enemyCp}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleAdvanceTurn}
                    disabled={battleRound === 5 && activeTurnSide === 'ENEMY'}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-700 hover:bg-sky-600 disabled:opacity-40 border border-sky-400/30 rounded text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                  >
                    <span>
                      {battleRound === 5 && activeTurnSide === 'ENEMY'
                        ? L('Fin Ronda 5', 'End of Round 5')
                        : activeTurnSide === 'ANARCHIST_WIND'
                          ? L(`Ejecutar Turno IA Enemiga (R${battleRound})`, `Run Enemy AI Turn (R${battleRound})`)
                          : L(`Avanzar a Ronda ${battleRound + 1}`, `Advance to Round ${battleRound + 1}`)}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* 2-Column 60x44 Board + Anarchist Console */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 xl:col-span-8">
                <TacticalBoard
                  scenario={activeScenario}
                  allBases={allBases}
                  friendlyStates={friendlyStates}
                  enemyStates={enemyStates}
                  coherencyList={coherencyList}
                  boardEvents={boardEvents}
                  selectedAttackerId={selectedAttackerId}
                  selectedTargetId={targetTemplate.id}
                  activeFormationId={activeFormationId}
                  combatPhase={combatPhase}
                  turnPhase={turnPhase}
                  battleRound={battleRound}
                  activeTurnSide={activeTurnSide}
                  movementBudget={movementBudget}
                  enforceMovementCap={enforceMovementCap}
                  movementBlockedNotice={movementBlockedNotice}
                  deepStrikeDeployUnitId={deepStrikeDeployUnitId}
                  deployingUnitId={deployingFriendlyUnitId}
                  cpRemaining={cpRemaining}
                  onToggleEnforceMovementCap={() => {
                    setEnforceMovementCap((v) => !v);
                    setMovementBlockedNotice(null);
                  }}
                  onSelectAttacker={(id) => {
                    setSelectedAttackerId(id);
                    setCombat(null);
                    setEnemyFightBack(null);
                    setMovementBlockedNotice(null);
                  }}
                  onSelectTarget={(id) => {
                    setSelectedTargetId(id);
                    setCombat(null);
                    setEnemyFightBack(null);
                  }}
                  onMoveBase={handleMoveBase}
                  onRegroupUnit={handleRegroupUnit}
                  onApplyFormation={handleApplyFormation}
                  onResetDummies={handleResetDummies}
                  onClearBoardEvents={() => setBoardEvents([])}
                  onStartDeepStrikeDeploy={setDeepStrikeDeployUnitId}
                  onAttemptDeepStrikeDrop={handleAttemptDeepStrikeDrop}
                  onSelectDeployUnit={setDeployingFriendlyUnitId}
                  onAttemptDeployUnit={handleAttemptDeployFriendlyUnit}
                  onAutoDeployRemaining={handleAutoDeployRemaining}
                  onOpenReservesModal={() => setShowDeepStrikeModal(true)}
                />
              </div>

              <div className="lg:col-span-5 xl:col-span-4">
                {showAiTurnModal ? (
                  <AiTurnModal
                    isOpen={showAiTurnModal}
                    battleRound={battleRound}
                    aiStep={aiStep}
                    aiLogs={aiLogs}
                    aiAttacks={aiAttacks}
                    cpRemaining={cpRemaining}
                    enemyCp={enemyCp}
                    friendlyStates={friendlyStates}
                    selectedAttackerId={selectedAttackerId}
                    isAutoPlayingAi={isAutoPlayingAi}
                    onToggleAutoPlayAi={() => setIsAutoPlayingAi((v) => !v)}
                    onActivateObdurateForUnit={(unitId) => {
                      if (cpRemaining < 1) return;
                      setCpRemaining((c) => Math.max(0, c - 1));
                      handleUpdateUnitFlag(unitId, {
                        unfailinglyObdurateActive: true,
                        usedStratagemThisPhase: true,
                      });
                      const uName = ANARCHIST_WIND_UNITS.find((u) => u.id === unitId)?.name ?? unitId;
                      setAiLogs((logs) => [
                        ...logs,
                        L(`Estratagema Defensiva: Unfailingly Obdurate (-1 FP) activada sobre ${uName}.`, `Defensive Stratagem: Unfailingly Obdurate (-1 AP) activated on ${uName}.`),
                      ]);
                    }}
                    onTriggerRapidIngress={(unitId) => {
                      if (cpRemaining < 1 || battleRound < 2) return;
                      setIsAutoPlayingAi(false);
                      setReopenAiModalAfterRapidIngress(true);
                      setShowAiTurnModal(false);
                      setDeepStrikeDeployUnitId(unitId);
                      setMovementBlockedNotice(
                        L('Rapid Ingress (1 CP): Haz clic en un punto verde (>9.0" de enemigos) para desplegar tu unidad.', 'Rapid Ingress (1 CP): Click a green point (>9.0" from enemies) to deploy your unit.')
                      );
                    }}
                    onNextAiStep={handleNextAiStep}
                    onFinishAiTurn={handleFinishAiTurn}
                  />
                ) : (
                  <CombatConsole
                    scenario={activeScenario}
                    allBases={allBases}
                    friendlyStates={friendlyStates}
                    enemyRuntime={targetRuntime}
                    selectedAttackerId={selectedAttackerId}
                    selectedTargetId={targetTemplate.id}
                    turnPhase={turnPhase}
                    combatPhase={combatPhase}
                    battleRound={battleRound}
                    activeTurnSide={activeTurnSide}
                    darkPact={darkPact}
                    selectedStratagemId={selectedStratagemId}
                    cpRemaining={cpRemaining}
                    enhancementId={enhancementId}
                    enhancementHolderId={enhancementHolderId}
                    despotsClaimRolledRound={despotsClaimRolledRound}
                    lastUtilityRollLog={lastUtilityRollLog}
                    combat={combat}
                    enemyFightBack={enemyFightBack}
                    canEnemyFightBack={canEnemyFightBack}
                    weaponEntries={weaponEntries}
                    movementBudget={movementBudget}
                    suggestions={stratagemSuggestions}
                    ruleNotes={activeRuleNotes}
                    distanceInches={distanceInches}
                    targetInCover={targetInCover}
                    targetOnObjective={targetOnObjective}
                    expectedWounds={expectedWounds}
                    expectedKills={expectedKills}
                    soundEnabled={soundEnabled}
                    onToggleSound={() => setSoundEnabled((v) => !v)}
                    onSelectAttacker={(id) => {
                      setSelectedAttackerId(id);
                      setCombat(null);
                      setEnemyFightBack(null);
                      setMovementBlockedNotice(null);
                    }}
                    onSelectTarget={(id) => {
                      setSelectedTargetId(id);
                      setCombat(null);
                      setEnemyFightBack(null);
                    }}
                    onChangeTurnPhase={handleChangeTurnPhase}
                    onChangeDarkPact={setDarkPact}
                    onSelectStratagem={setSelectedStratagemId}
                    onActivateStratagemNow={handleActivateStratagemNow}
                    onUpdateUnitFlag={handleUpdateUnitFlag}
                    onUpdateUnitLoadout={handleUpdateUnitLoadout}
                    onOpenArmyLoadouts={() => setActiveView('ARMY')}
                    onToggleSpiritThief={handleToggleSpiritThief}
                    onRollDespotsClaim={handleRollDespotsClaim}
                    onRollAdvance={handleRollAdvance}
                    onRollCharge={handleRollCharge}
                    onStartDeepStrikeDeploy={setDeepStrikeDeployUnitId}
                    onStepStartOrDarkPact={handleStepStartOrDarkPact}
                    onStepRollHits={handleStepRollHits}
                    onStepRollWounds={handleStepRollWounds}
                    onStepRollSavesAndDamage={handleStepRollSavesAndDamage}
                    onQuickResolveAll={handleQuickResolveAll}
                    onRerollDie={handleRerollDie}
                    onResetCombat={() => {
                      setCombat(null);
                      setEnemyFightBack(null);
                    }}
                    onTriggerEnemyFightBack={handleTriggerEnemyFightBack}
                    onAutoDeployRemaining={handleAutoDeployRemaining}
                    onPassToEnemyTurn={startEnemyAiTurn}
                    onToggleUnitPhaseDone={handleToggleUnitPhaseDone}
                  />
                )}
              </div>
            </div>

            {/* Full PDF Codex & Explanatory Rules Panel */}
            <AnarchistCodexPanel
              turnPhase={turnPhase}
              activeTurnSide={activeTurnSide}
              battleRound={battleRound}
              selectedAttackerId={selectedAttackerId}
              attackerState={attackerState}
              movementBudget={movementBudget}
              suggestions={stratagemSuggestions}
              ruleNotes={activeRuleNotes}
              combat={combat}
              enhancementId={enhancementId}
              enhancementHolderId={enhancementHolderId}
              cpRemaining={cpRemaining}
              onActivateSuggestedStratagem={handleActivateStratagemNow}
            />
          </div>
        )}

        {activeView === 'ARMY' && (
          <ArmyRosterView
            friendlyStates={friendlyStates}
            enhancementId={enhancementId}
            enhancementHolderId={enhancementHolderId}
            onSelectEnhancement={(enhId, holderId) => {
              setEnhancementId(enhId);
              setEnhancementHolderId(holderId);
            }}
            onToggleAttachment={handleToggleAttachment}
            onUpdateUnitLoadout={handleUpdateUnitLoadout}
            onUpdateObliteratorProfile={(prof) =>
              handleUpdateUnitFlag('obliterators', { obliteratorProfile: prof })
            }
            onResetOptimalLoadouts={handleResetOptimalLoadouts}
          />
        )}

        {activeView === 'SCENARIOS' && (
          <ScenariosView
            activeScenarioId={activeScenario.id}
            onSelectScenario={handleLoadScenario}
          />
        )}

        {activeView === 'HISTORY' && (
          <HistoryView
            entries={historyEntries}
            onDeleteEntry={(id) => setHistoryEntries(deleteSimulationEntry(id))}
            onClearAll={() => setHistoryEntries(clearSimulationHistory())}
          />
        )}
      </main>
    </div>
  );
}
