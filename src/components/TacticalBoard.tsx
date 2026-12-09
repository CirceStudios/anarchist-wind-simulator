import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  Crosshair,
  Footprints,
  Lock,
  Move,
  RotateCcw,
  Shield,
  Sparkles,
  Target,
  Unlock,
  Users,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ANARCHIST_WIND_UNITS, FORMATION_PRESETS } from '../data/anarchistWindArmy';
import { resolveUnitConfiguredWeapons } from '../data/wargear';
import {
  BOARD_HEIGHT_INCHES,
  BOARD_WIDTH_INCHES,
  calcClosestUnitDistanceInches,
  computeObjectivesControl,
  DEEP_STRIKE_MIN_DISTANCE_INCHES,
  ENGAGEMENT_RANGE_INCHES,
  getModelRadiusInches,
  isUnitInCover,
  isUnitOnObjective,
  UnitMovementBudget,
  validateDeepStrikeDrop,
} from '../engine/combatEngine';
import {
  getFriendlyDeploymentPositions,
  isPositionInDeploymentZone,
} from '../engine/opponentAi';
import {
  BoardPosition,
  BoardVisualEvent,
  CoherencyStatus,
  EnemyRuntimeState,
  FriendlyBoardUnitState,
  ModelBaseInstance,
  PhaseType,
  TerrainZone,
  TrainingScenario,
  TurnPhase,
} from '../types/warhammer';
import { L } from '../i18n';

interface TacticalBoardProps {
  scenario: TrainingScenario;
  allBases: ModelBaseInstance[];
  friendlyStates: FriendlyBoardUnitState[];
  enemyStates: EnemyRuntimeState[];
  coherencyList: CoherencyStatus[];
  boardEvents: BoardVisualEvent[];
  selectedAttackerId: string;
  selectedTargetId: string;
  activeFormationId: string;
  combatPhase: PhaseType;
  turnPhase: TurnPhase;
  battleRound: number;
  activeTurnSide: 'ANARCHIST_WIND' | 'ENEMY';
  movementBudget: UnitMovementBudget;
  enforceMovementCap: boolean;
  movementBlockedNotice: string | null;
  deepStrikeDeployUnitId: string | null;
  deployingUnitId: string | null;
  cpRemaining: number;
  onToggleEnforceMovementCap: () => void;
  onSelectAttacker: (unitId: string) => void;
  onSelectTarget: (enemyId: string) => void;
  onMoveBase: (baseId: string, newPos: BoardPosition, moveWholeUnit: boolean) => void;
  onRegroupUnit: (unitId: string, side: 'FRIENDLY' | 'ENEMY') => void;
  onApplyFormation: (formationId: string) => void;
  onResetDummies: () => void;
  onClearBoardEvents?: () => void;
  onStartDeepStrikeDeploy: (unitId: string | null) => void;
  onAttemptDeepStrikeDrop: (unitId: string, centerPos: BoardPosition) => void;
  onSelectDeployUnit: (unitId: string | null) => void;
  onAttemptDeployUnit: (unitId: string, centerPos: BoardPosition) => void;
  onAutoDeployRemaining: () => void;
  onOpenReservesModal: () => void;
}

const SHORT_UNIT_CODE: Record<string, string> = {
  master_of_executions: 'MoE',
  master_of_possession: 'MoP',
  possessed: 'POS',
  legionaries: 'LEG',
  lord_discordant: 'LD',
  chaos_terminators: 'TRM',
  havocs: 'HAV',
  obliterators: 'OBL',
};

function renderRuinWalls(t: TerrainZone) {
  const { x, y, width: w, height: h, wallStyle } = t;
  const segments: Array<[number, number, number, number]> = [];
  if (wallStyle === 'L_TOP_LEFT') {
    segments.push([x, y, x + w * 0.75, y], [x, y, x, y + h * 0.75]);
  } else if (wallStyle === 'L_TOP_RIGHT') {
    segments.push([x + w * 0.25, y, x + w, y], [x + w, y, x + w, y + h * 0.75]);
  } else if (wallStyle === 'L_BOTTOM_LEFT') {
    segments.push([x, y + h * 0.25, x, y + h], [x, y + h, x + w * 0.75, y + h]);
  } else if (wallStyle === 'L_BOTTOM_RIGHT') {
    segments.push([x + w, y + h * 0.25, x + w, y + h], [x + w * 0.25, y + h, x + w, y + h]);
  } else if (wallStyle === 'U_SHAPE') {
    segments.push([x, y, x + w, y], [x, y, x, y + h], [x + w, y, x + w, y + h]);
  } else if (wallStyle === 'BAR_H') {
    segments.push(
      [x, y + h * 0.5, x + w, y + h * 0.5],
      [x + w * 0.44, y + h * 0.22, x + w * 0.44, y + h * 0.78],
      [x + w * 0.56, y + h * 0.22, x + w * 0.56, y + h * 0.78]
    );
  } else if (wallStyle === 'BAR_V') {
    segments.push(
      [x + w * 0.5, y, x + w * 0.5, y + h],
      [x + w * 0.22, y + h * 0.44, x + w * 0.78, y + h * 0.44],
      [x + w * 0.22, y + h * 0.56, x + w * 0.78, y + h * 0.56]
    );
  }
  return segments.map(([x1, y1, x2, y2], idx) => (
    <line
      key={idx}
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke="#F59E0B"
      strokeWidth="0.22"
      strokeLinecap="square"
    />
  ));
}

export const TacticalBoard: React.FC<TacticalBoardProps> = ({
  scenario,
  allBases,
  friendlyStates,
  enemyStates,
  coherencyList,
  boardEvents,
  selectedAttackerId,
  selectedTargetId,
  activeFormationId,
  combatPhase,
  turnPhase,
  battleRound,
  activeTurnSide,
  movementBudget,
  enforceMovementCap,
  movementBlockedNotice,
  deepStrikeDeployUnitId,
  deployingUnitId,
  cpRemaining,
  onToggleEnforceMovementCap,
  onSelectAttacker,
  onSelectTarget,
  onMoveBase,
  onRegroupUnit,
  onApplyFormation,
  onResetDummies,
  onClearBoardEvents,
  onStartDeepStrikeDeploy,
  onAttemptDeepStrikeDrop,
  onSelectDeployUnit,
  onAttemptDeployUnit,
  onAutoDeployRemaining,
  onOpenReservesModal,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingBaseId, setDraggingBaseId] = useState<string | null>(null);
  const [moveWholeUnit, setMoveWholeUnit] = useState<boolean>(false);
  const [showRanges, setShowRanges] = useState<boolean>(true);
  const [zoomLevel, setZoomLevel] = useState<1 | 1.6 | 2.3>(1);
  const [panCenter, setPanCenter] = useState<BoardPosition>({ x: 30, y: 22 });
  const [hoverBoardPos, setHoverBoardPos] = useState<BoardPosition | null>(null);

  const viewBox = useMemo(() => {
    const w = BOARD_WIDTH_INCHES / zoomLevel;
    const h = BOARD_HEIGHT_INCHES / zoomLevel;
    const minX = Math.max(0, Math.min(BOARD_WIDTH_INCHES - w, panCenter.x - w / 2));
    const minY = Math.max(0, Math.min(BOARD_HEIGHT_INCHES - h, panCenter.y - h / 2));
    return { minX, minY, w, h };
  }, [zoomLevel, panCenter]);

  const clientToBoardInches = (clientX: number, clientY: number): BoardPosition => {
    const svg = svgRef.current;
    if (!svg) return { x: 30, y: 22 };
    const rect = svg.getBoundingClientRect();
    const x = viewBox.minX + ((clientX - rect.left) / rect.width) * viewBox.w;
    const y = viewBox.minY + ((clientY - rect.top) / rect.height) * viewBox.h;
    return {
      x: Math.max(0.6, Math.min(BOARD_WIDTH_INCHES - 0.6, Number(x.toFixed(2)))),
      y: Math.max(0.6, Math.min(BOARD_HEIGHT_INCHES - 0.6, Number(y.toFixed(2)))),
    };
  };

  // Visible bases exclude Friendly AND Enemy units that are in Reserve or not yet Deployed
  const hiddenFriendlyIds = useMemo(
    () => new Set(friendlyStates.filter((s) => s.inReserve || !s.deployed).map((s) => s.unitId)),
    [friendlyStates]
  );
  const reserveUnitIds = useMemo(
    () => new Set(friendlyStates.filter((s) => s.inReserve).map((s) => s.unitId)),
    [friendlyStates]
  );
  const hiddenEnemyIds = useMemo(
    () => new Set(enemyStates.filter((s) => s.inReserve || !s.deployed).map((s) => s.unitId)),
    [enemyStates]
  );

  const visibleBases = useMemo(
    () =>
      allBases.filter((b) => {
        if (b.side === 'FRIENDLY' && hiddenFriendlyIds.has(b.unitId)) return false;
        if (b.side === 'ENEMY' && hiddenEnemyIds.has(b.unitId)) return false;
        return true;
      }),
    [allBases, hiddenFriendlyIds, hiddenEnemyIds]
  );

  const isDeploymentPhase = turnPhase === 'DEPLOYMENT';

  const deepStrikePreview = useMemo(() => {
    if (!deepStrikeDeployUnitId || !hoverBoardPos) return null;
    const basesForCheck = allBases.filter(
      (b) => b.side === 'FRIENDLY' || !hiddenEnemyIds.has(b.unitId)
    );
    return validateDeepStrikeDrop(hoverBoardPos, deepStrikeDeployUnitId, basesForCheck);
  }, [deepStrikeDeployUnitId, hoverBoardPos, allBases, hiddenEnemyIds]);

  const deploymentPreview = useMemo(() => {
    if (!isDeploymentPhase || !deployingUnitId || !hoverBoardPos) return null;
    const positions = getFriendlyDeploymentPositions(
      deployingUnitId,
      hoverBoardPos,
      allBases,
      friendlyStates
    );
    const allInside =
      positions.length > 0 &&
      positions.every((p) =>
        isPositionInDeploymentZone(p.pos, 'FRIENDLY', scenario.deploymentMap)
      );
    return { positions, isValid: allInside };
  }, [isDeploymentPhase, deployingUnitId, hoverBoardPos, allBases, friendlyStates, scenario.deploymentMap]);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pos = clientToBoardInches(e.clientX, e.clientY);
    if (deepStrikeDeployUnitId || (isDeploymentPhase && deployingUnitId)) {
      setHoverBoardPos(pos);
      return;
    }
    if (!draggingBaseId) return;
    onMoveBase(draggingBaseId, pos, moveWholeUnit);
  };

  const handlePointerUp = () => {
    setDraggingBaseId(null);
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const pos = clientToBoardInches(e.clientX, e.clientY);
    if (deepStrikeDeployUnitId) {
      onAttemptDeepStrikeDrop(deepStrikeDeployUnitId, pos);
      return;
    }
    if (isDeploymentPhase && deployingUnitId) {
      onAttemptDeployUnit(deployingUnitId, pos);
    }
  };

  const handleZoomFocus = (nextZoom: 1 | 1.6 | 2.3) => {
    setZoomLevel(nextZoom);
    if (nextZoom === 1) {
      setPanCenter({ x: 30, y: 22 });
    } else {
      const aBases = visibleBases.filter(
        (b) => b.side === 'FRIENDLY' && b.unitId === selectedAttackerId && !b.destroyed
      );
      const tBases = visibleBases.filter(
        (b) => b.side === 'ENEMY' && b.unitId === selectedTargetId && !b.destroyed
      );
      const sample = aBases[0] ?? tBases[0];
      if (sample) {
        setPanCenter(sample.position);
      }
    }
  };

  const attachedLeaderIds = friendlyStates
    .filter((s) => s.attachedToId === selectedAttackerId)
    .map((s) => s.unitId);
  const attackerGroupIds = new Set([selectedAttackerId, ...attachedLeaderIds]);

  const attackerBases = visibleBases.filter(
    (b) => b.side === 'FRIENDLY' && attackerGroupIds.has(b.unitId)
  );
  const targetBases = visibleBases.filter(
    (b) => b.side === 'ENEMY' && b.unitId === selectedTargetId
  );

  const closestMeasure = calcClosestUnitDistanceInches(attackerBases, targetBases);

  const selectedFriendlyTemplate = ANARCHIST_WIND_UNITS.find(
    (u) => u.id === selectedAttackerId
  );
  const selectedEnemyTemplate = scenario.enemies.find(
    (e) => e.id === selectedTargetId
  );

  const targetInCover = selectedEnemyTemplate
    ? isUnitInCover(
        targetBases,
        scenario.terrain,
        selectedEnemyTemplate.keywords.includes('INFANTRY')
      )
    : false;
  const targetOnObjective = isUnitOnObjective(targetBases, scenario.objectives);

  const selectedFriendlyState = friendlyStates.find(
    (s) => s.unitId === selectedAttackerId
  );
  const primaryRange =
    selectedFriendlyTemplate
      ? resolveUnitConfiguredWeapons(selectedFriendlyTemplate, selectedFriendlyState)
          .filter((w) => (combatPhase === 'FIGHT' ? w.type === 'MELEE' : w.type === 'RANGED'))
          .reduce((max, w) => Math.max(max, w.rangeInches), 0)
      : 0;

  const brokenUnits = coherencyList.filter(
    (c) =>
      !c.isCoherent &&
      !(c.side === 'FRIENDLY' && hiddenFriendlyIds.has(c.unitId)) &&
      !(c.side === 'ENEMY' && hiddenEnemyIds.has(c.unitId))
  );
  const brokenModelSet = new Set(brokenUnits.flatMap((c) => c.brokenModelIds));
  const objectiveControls = useMemo(
    () => computeObjectivesControl(visibleBases, scenario.objectives),
    [visibleBases, scenario.objectives]
  );

  const reserveUnits = friendlyStates.filter((s) => s.inReserve);
  const undeployedFriendlyUnits = ANARCHIST_WIND_UNITS.filter((u) => {
    const st = friendlyStates.find((s) => s.unitId === u.id);
    return st && !st.attachedToId && !st.inReserve && !st.deployed;
  });
  const undeployedEnemyCount = enemyStates.filter((e) => !e.inReserve && !e.deployed).length;
  const enemyReserveCount = enemyStates.filter((e) => e.inReserve).length;

  const canNormalDeepStrikeNow = activeTurnSide === 'ANARCHIST_WIND' && battleRound >= 2;
  const canRapidIngressNow = activeTurnSide === 'ENEMY' && battleRound >= 2 && cpRemaining >= 1;

  const primaryBoostAlerts = movementBudget.alerts.filter((a) => a.severity === 'boost');

  return (
    <div className="flex flex-col gap-3">
      {/* Workspace Toolbar: Formations, Base vs Squad Drag, Cap Enforcement, Zoom & Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#1C0E10] border border-white/10 rounded-lg px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {FORMATION_PRESETS.map((preset) => {
            const active = activeFormationId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyFormation(preset.id)}
                title={preset.description}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-red-600 text-white'
                    : 'bg-[#271315] text-slate-300 hover:bg-[#3A1A1D] hover:text-white'
                }`}
              >
                {preset.name}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {/* Individual Base vs Full Unit Drag Mode */}
          <div className="inline-flex bg-[#140A0B] border border-white/10 rounded-md p-0.5">
            <button
              type="button"
              onClick={() => setMoveWholeUnit(false)}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded cursor-pointer ${
                !moveWholeUnit
                  ? 'bg-red-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
              title={L("Arrastra cada peana una por una", 'Drag each base one by one')}
            >
              <Move className="w-3 h-3" />
              <span>Peana 1×1</span>
            </button>
            <button
              type="button"
              onClick={() => setMoveWholeUnit(true)}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded cursor-pointer ${
                moveWholeUnit
                  ? 'bg-red-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
              title={L("Arrastra todas las peanas de la unidad juntas", 'Drag all the unit\'s bases together')}
            >
              <Users className="w-3 h-3" />
              <span>Unidad</span>
            </button>
          </div>

          {/* Movement Cap Lock Toggle */}
          <button
            type="button"
            onClick={onToggleEnforceMovementCap}
            title={
              enforceMovementCap
                ? L('Límite estricto activo: ninguna miniatura puede moverse más de su M" legal', 'Strict limit active: no model can move more than its legal M"')
                : L('Modo Sandbox: movimiento libre sin límite', 'Sandbox Mode: free movement with no limit')
            }
            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
              enforceMovementCap
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-white/10 bg-[#271315] text-slate-300'
            }`}
          >
            {enforceMovementCap ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            <span>{enforceMovementCap ? L('Límite M" Estricto', 'Strict M" Limit') : 'Mov. Libre'}</span>
          </button>

          {/* Zoom Controls */}
          <div className="inline-flex items-center bg-[#140A0B] border border-white/10 rounded-md p-0.5">
            <button
              type="button"
              onClick={() => handleZoomFocus(1)}
              className={`px-2 py-1 text-[11px] font-mono-num rounded cursor-pointer ${
                zoomLevel === 1 ? 'bg-[#3A1A1D] text-white' : 'text-slate-400'
              }`}
              title="Vista completa 60×44"
            >
              1×
            </button>
            <button
              type="button"
              onClick={() => handleZoomFocus(1.6)}
              className={`inline-flex items-center px-1.5 py-1 text-[11px] font-mono-num rounded cursor-pointer ${
                zoomLevel === 1.6 ? 'bg-[#3A1A1D] text-white' : 'text-slate-400'
              }`}
              title="Zoom medio"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => handleZoomFocus(2.3)}
              className={`inline-flex items-center px-1.5 py-1 text-[11px] font-mono-num rounded cursor-pointer ${
                zoomLevel === 2.3 ? 'bg-[#3A1A1D] text-white' : 'text-slate-400'
              }`}
              title="Zoom cercano a peanas"
            >
              2.3×
            </button>
            {zoomLevel > 1 && (
              <button
                type="button"
                onClick={() => handleZoomFocus(1)}
                className="px-1.5 py-1 text-slate-300 hover:text-white cursor-pointer"
                title="Alejar"
              >
                <ZoomOut className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowRanges((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border cursor-pointer ${
              showRanges
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-white/10 bg-[#271315] text-slate-300'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>Alcances</span>
          </button>

          <button
            type="button"
            onClick={onResetDummies}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-white/10 bg-[#271315] text-slate-200 hover:bg-[#3A1A1D] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar</span>
          </button>
        </div>
      </div>

      {/* Special Movement Modifier Alert Banner (for selected unit) */}
      {(primaryBoostAlerts.length > 0 || movementBlockedNotice) && (
        <div className="bg-[#1C0E10] border border-white/10 rounded-lg px-3.5 py-2.5 flex flex-col gap-1.5">
          {movementBlockedNotice && (
            <div className="flex items-center gap-2 text-xs font-semibold text-red-300 bg-red-950/30 border border-red-500/40 rounded px-2.5 py-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{movementBlockedNotice}</span>
            </div>
          )}

          {primaryBoostAlerts.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="font-semibold text-emerald-300">
                  {L('Alerta de Movimiento (', 'Movement Alert (')}{selectedFriendlyTemplate?.name}):
                </span>
                <span className="text-slate-200">
                  {primaryBoostAlerts.map((a) => a.title).join(' · ')}
                </span>
              </div>
              <span className="font-mono-num text-amber-300 font-semibold">
                <Footprints className="w-3.5 h-3.5 inline mr-1" />
                Permitido: {movementBudget.moveLabel}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Alternating 1-by-1 Deployment Dock */}
      {isDeploymentPhase && (
        <div className="bg-[#1C0E10] border border-amber-500/45 rounded-lg px-4 py-3 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs">
              <span className="font-semibold text-amber-300">
                {L('Despliegue Alternado (1 unidad tuya ↔ 1 unidad IA)', 'Alternating Deployment (1 of your units ↔ 1 AI unit)')}
              </span>
              <span className="text-slate-400 ml-2 font-mono-num">
                {L('Pendientes — Tú:', 'Pending — You:')} {undeployedFriendlyUnits.length} · IA: {undeployedEnemyCount}
                {enemyReserveCount > 0 ? L(` (+${enemyReserveCount} IA en Reserva)`, `(+${enemyReserveCount} AI in Reserves)`) : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={onAutoDeployRemaining}
              className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold rounded-md cursor-pointer"
            >
              {L('Auto-Desplegar Todo', 'Auto-Deploy All')}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {undeployedFriendlyUnits.map((u) => {
              const attached = friendlyStates.find((s) => s.attachedToId === u.id);
              const attachedTmpl = attached
                ? ANARCHIST_WIND_UNITS.find((x) => x.id === attached.unitId)
                : null;
              const isPicking = deployingUnitId === u.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => onSelectDeployUnit(isPicking ? null : u.id)}
                  className={`px-2.5 py-1.5 rounded border text-xs font-medium cursor-pointer transition-colors ${
                    isPicking
                      ? 'bg-red-600 border-red-400 text-white'
                      : 'bg-[#140A0B] border-white/15 text-slate-200 hover:border-amber-400'
                  }`}
                >
                  {u.name}
                  {attachedTmpl ? ` + ${attachedTmpl.name}` : ''}
                </button>
              );
            })}
            {undeployedFriendlyUnits.length === 0 && (
              <span className="text-xs text-emerald-300 font-medium">
                {L('Todas tus unidades en mesa han sido desplegadas.', 'All your on-table units have been deployed.')}
              </span>
            )}
          </div>
          {deployingUnitId && (
            <p className="text-[11px] text-emerald-300">
              {L('Haz clic dentro de tu Zona de Despliegue (roja) para situar', 'Click inside your (red) Deployment Zone to place')}{' '}
              <strong>{ANARCHIST_WIND_UNITS.find((u) => u.id === deployingUnitId)?.name}</strong>{L('. La IA desplegará inmediatamente una unidad rival en respuesta.', '. The AI will immediately deploy an enemy unit in response.')}
            </p>
          )}
        </div>
      )}

      {/* Deep Strike Reserves Dock */}
      <div className="bg-[#1C0E10] border border-white/10 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Anchor className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="font-semibold text-slate-200">
            Reservas Deep Strike ({reserveUnits.length}):
          </span>
          {reserveUnits.length === 0 ? (
            <span className="text-slate-400">{L('Todas las unidades están desplegadas en mesa.', 'All units are deployed on the table.')}</span>
          ) : (
            reserveUnits.map((st) => {
              const tmpl = ANARCHIST_WIND_UNITS.find((u) => u.id === st.unitId)!;
              const isPicking = deepStrikeDeployUnitId === st.unitId;
              const canDrop = canNormalDeepStrikeNow || canRapidIngressNow;
              return (
                <button
                  key={st.unitId}
                  type="button"
                  disabled={!canDrop}
                  onClick={() => onStartDeepStrikeDeploy(isPicking ? null : st.unitId)}
                  title={
                    canDrop
                      ? L('Haz clic y luego pulsa en el mapa a >9.0" de cualquier enemigo', 'Click, then click on the map >9.0" from any enemy')
                      : L('Disponible desde Turno 2 (o Turno Enemigo T2+ con Rapid Ingress 1 CP)', 'Available from Turn 2 (or Enemy Turn T2+ with Rapid Ingress, 1 CP)')
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium cursor-pointer transition-colors ${
                    isPicking
                      ? 'bg-amber-600 border-amber-400 text-white'
                      : canDrop
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-200 hover:bg-amber-500/25'
                        : 'bg-[#140A0B] border-white/10 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <span>{tmpl.name}</span>
                  <span className="font-mono-num text-[10px]">
                    {isPicking
                      ? L('(Clic en mapa >9")', '(Click map >9")')
                      : canNormalDeepStrikeNow
                        ? 'Desplegar T2+'
                        : canRapidIngressNow
                          ? 'Rapid Ingress (1 CP)'
                          : 'Bloqueado T1'}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={onOpenReservesModal}
          className="px-2.5 py-1 text-[11px] font-medium bg-[#271315] hover:bg-[#3A1A1D] border border-white/10 text-slate-300 rounded cursor-pointer"
        >
          Configurar Reservas
        </button>
      </div>

      {/* Coherency Warning Banner */}
      {brokenUnits.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/40 rounded-lg px-4 py-2.5 flex flex-col gap-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {L('Aviso de Coherencia de Unidad (Regla oficial 2.0" · 7+ minis requieren 2 vecinas)', 'Unit Coherency Warning (Official 2.0" rule · 7+ models need 2 neighbours)')}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {brokenUnits.map((u) => (
              <div
                key={`${u.side}_${u.unitId}`}
                className="flex items-center gap-2 bg-[#140A0B] border border-amber-500/30 rounded px-2.5 py-1 text-xs"
              >
                <span className={u.side === 'FRIENDLY' ? 'text-red-300 font-medium' : 'text-slate-200 font-medium'}>
                  {u.side === 'FRIENDLY' ? '[Aliado]' : '[Enemigo]'} {u.unitName}
                </span>
                <span className="text-slate-400">· {u.reason}</span>
                <button
                  type="button"
                  onClick={() => onRegroupUnit(u.unitId, u.side)}
                  className="ml-1 px-2 py-0.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 rounded text-[11px] font-medium cursor-pointer"
                >
                  Reagrupar
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Official 60" x 44" Interactive SVG Tabletop */}
      <div className="relative bg-[#160B0D] border border-white/10 rounded-lg overflow-hidden select-none">
        {boardEvents.length > 0 && (
          <div className="px-4 py-2 bg-sky-950/30 border-b border-sky-500/30 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-200">
            <div className="flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>
                {L('Trazas tácticas en el mapa (', 'Tactical traces on the map (')}
                <strong className="font-mono-num">{boardEvents.length}</strong>{' '}
                {boardEvents.length === 1 ? L('acción', 'action') : 'acciones'}{L(': movimiento, disparos, cargas y CaC).', ': movement, shots, charges and melee).')}
              </span>
            </div>
            {onClearBoardEvents && (
              <button
                type="button"
                onClick={onClearBoardEvents}
                className="px-2.5 py-0.5 rounded bg-[#140A0B] border border-white/15 text-slate-200 hover:text-white cursor-pointer"
              >
                Limpiar Trazas
              </button>
            )}
          </div>
        )}

        {deepStrikeDeployUnitId && (
          <div className="px-4 py-2 bg-amber-600/20 border-b border-amber-500/40 flex items-center justify-between text-xs text-amber-200">
            <span>
              <strong>Modo Deep Strike (&gt;9.0"):</strong> {L('Pulsa en cualquier punto verde fuera de las zonas rojas de 9" para desplegar', 'Click any green point outside the red 9" zones to deploy')}{' '}
              <strong>
                {ANARCHIST_WIND_UNITS.find((u) => u.id === deepStrikeDeployUnitId)?.name}
              </strong>
              .
            </span>
            <button
              type="button"
              onClick={() => onStartDeepStrikeDeploy(null)}
              className="px-2 py-0.5 rounded bg-[#140A0B] border border-white/15 text-slate-200 cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        )}

        <svg
          ref={svgRef}
          viewBox={`${viewBox.minX} ${viewBox.minY} ${viewBox.w} ${viewBox.h}`}
          className={`w-full h-auto block touch-none ${
            deepStrikeDeployUnitId || (isDeploymentPhase && deployingUnitId)
              ? 'cursor-cell'
              : 'cursor-crosshair'
          }`}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            handlePointerUp();
            setHoverBoardPos(null);
          }}
          onClick={handleSvgClick}
        >
          <defs>
            <pattern id="grid1in" width="1" height="1" patternUnits="userSpaceOnUse">
              <path
                d="M 1 0 L 0 0 0 1"
                fill="none"
                stroke="rgba(173,139,139,0.08)"
                strokeWidth="0.04"
              />
            </pattern>
            <pattern id="grid6in" width="6" height="6" patternUnits="userSpaceOnUse">
              <rect width="6" height="6" fill="url(#grid1in)" />
              <path
                d="M 6 0 L 0 0 0 6"
                fill="none"
                stroke="rgba(173,139,139,0.18)"
                strokeWidth="0.08"
              />
            </pattern>
            <pattern
              id="coverHatch"
              width="1.2"
              height="1.2"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="1.2"
                stroke="rgba(217,119,6,0.22)"
                strokeWidth="0.14"
              />
            </pattern>
            <marker id="arrowCyan" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#38BDF8" />
            </marker>
            <marker id="arrowChargeOk" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 1.2 L 10 5 L 0 8.8 z" fill="#10B981" />
            </marker>
            <marker id="arrowChargeFail" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#94A3B8" />
            </marker>
            <marker id="arrowShootEnemy" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#F43F5E" />
            </marker>
            <marker id="arrowShootFriendly" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#F59E0B" />
            </marker>
          </defs>

          {/* 60" x 44" Mat */}
          <rect x="0" y="0" width={BOARD_WIDTH_INCHES} height={BOARD_HEIGHT_INCHES} fill="#1A0F11" />
          <rect
            x="0"
            y="0"
            width={BOARD_WIDTH_INCHES}
            height={BOARD_HEIGHT_INCHES}
            fill="url(#grid6in)"
          />

          {/* Official Deployment Map Zones */}
          <line x1="30" y1="0" x2="30" y2="44" stroke="rgba(173,139,139,0.16)" strokeWidth="0.08" strokeDasharray="0.45 0.35" />
          <line x1="0" y1="22" x2="60" y2="22" stroke="rgba(173,139,139,0.16)" strokeWidth="0.08" strokeDasharray="0.45 0.35" />

          {scenario.deploymentMap === 'Hammer and Anvil' && (
            <>
              <rect x="0" y="0" width="18" height="44" fill="rgba(220,38,38,0.06)" />
              <rect x="42" y="0" width="18" height="44" fill="rgba(59,130,246,0.06)" />
              <line x1="18" y1="0" x2="18" y2="44" stroke="rgba(248,113,113,0.48)" strokeWidth="0.14" strokeDasharray="0.55 0.35" />
              <line x1="42" y1="0" x2="42" y2="44" stroke="rgba(96,165,250,0.48)" strokeWidth="0.14" strokeDasharray="0.55 0.35" />
              <text x="16.4" y="3.2" fill="rgba(248,113,113,0.75)" fontSize="0.82" fontFamily="JetBrains Mono, monospace">18"</text>
              <text x="42.5" y="3.2" fill="rgba(96,165,250,0.75)" fontSize="0.82" fontFamily="JetBrains Mono, monospace">18"</text>
              {/* Faint faction tactical watermarks */}
              <g opacity="0.1" stroke="#F87171" strokeWidth="0.35" strokeLinecap="round">
                <line x1="6.5" y1="19" x2="11.5" y2="25" />
                <line x1="11.5" y1="19" x2="6.5" y2="25" />
              </g>
              <path d="M 49 19 L 53 19 L 53 23 C 53 25 51 26.2 51 26.2 C 51 26.2 49 25 49 23 Z" fill="rgba(96,165,250,0.1)" stroke="rgba(96,165,250,0.22)" strokeWidth="0.12" />
            </>
          )}

          {scenario.deploymentMap === 'Dawn of War' && (
            <>
              <rect x="0" y="0" width="60" height="12" fill="rgba(220,38,38,0.06)" />
              <rect x="0" y="32" width="60" height="12" fill="rgba(59,130,246,0.06)" />
              <line x1="0" y1="12" x2="60" y2="12" stroke="rgba(248,113,113,0.48)" strokeWidth="0.14" strokeDasharray="0.55 0.35" />
              <line x1="0" y1="32" x2="60" y2="32" stroke="rgba(96,165,250,0.48)" strokeWidth="0.14" strokeDasharray="0.55 0.35" />
              <text x="1.2" y="11.2" fill="rgba(248,113,113,0.75)" fontSize="0.82" fontFamily="JetBrains Mono, monospace">12"</text>
              <text x="1.2" y="33.4" fill="rgba(96,165,250,0.75)" fontSize="0.82" fontFamily="JetBrains Mono, monospace">12"</text>
              <g opacity="0.1" stroke="#F87171" strokeWidth="0.35" strokeLinecap="round">
                <line x1="28" y1="3.5" x2="32" y2="8.5" />
                <line x1="32" y1="3.5" x2="28" y2="8.5" />
              </g>
              <path d="M 28.2 35.5 L 31.8 35.5 L 31.8 39 C 31.8 40.7 30 41.8 30 41.8 C 30 41.8 28.2 40.7 28.2 39 Z" fill="rgba(96,165,250,0.1)" stroke="rgba(96,165,250,0.22)" strokeWidth="0.12" />
            </>
          )}

          {scenario.deploymentMap === 'Search and Destroy' && (
            <>
              <path
                d="M 0 0 L 30 0 L 30 13 A 9 9 0 0 0 21 22 L 0 22 Z"
                fill="rgba(220,38,38,0.06)"
                stroke="rgba(248,113,113,0.48)"
                strokeWidth="0.14"
                strokeDasharray="0.55 0.35"
              />
              <path
                d="M 39 22 L 60 22 L 60 44 L 30 44 L 30 31 A 9 9 0 0 0 39 22 Z"
                fill="rgba(59,130,246,0.06)"
                stroke="rgba(96,165,250,0.48)"
                strokeWidth="0.14"
                strokeDasharray="0.55 0.35"
              />
              <circle cx="30" cy="22" r="9" fill="none" stroke="rgba(173,139,139,0.28)" strokeWidth="0.1" strokeDasharray="0.4 0.35" />
              <line x1="0" y1="44" x2="60" y2="0" stroke="rgba(173,139,139,0.2)" strokeWidth="0.09" strokeDasharray="0.35 0.35" />
              <text x="21.8" y="14.2" fill="rgba(248,113,113,0.75)" fontSize="0.8" fontFamily="JetBrains Mono, monospace">9" R</text>
              <path d="M 43 30 L 47 30 L 47 34 C 47 36 45 37.2 45 37.2 C 45 37.2 43 36 43 34 Z" fill="rgba(96,165,250,0.1)" stroke="rgba(96,165,250,0.22)" strokeWidth="0.12" />
            </>
          )}

          {scenario.deploymentMap === 'Crucible of Battle' && (
            <>
              <polygon
                points="0,0 30,0 0,44"
                fill="rgba(220,38,38,0.06)"
                stroke="rgba(248,113,113,0.48)"
                strokeWidth="0.14"
                strokeDasharray="0.55 0.35"
              />
              <polygon
                points="60,0 60,44 30,44"
                fill="rgba(59,130,246,0.06)"
                stroke="rgba(96,165,250,0.48)"
                strokeWidth="0.14"
                strokeDasharray="0.55 0.35"
              />
              <line x1="0" y1="44" x2="60" y2="0" stroke="rgba(173,139,139,0.24)" strokeWidth="0.1" strokeDasharray="0.35 0.35" />
              <g opacity="0.1" stroke="#F87171" strokeWidth="0.35" strokeLinecap="round">
                <line x1="7" y1="9" x2="11" y2="14" />
                <line x1="11" y1="9" x2="7" y2="14" />
              </g>
              <path d="M 49 30 L 53 30 L 53 34 C 53 36 51 37.2 51 37.2 C 51 37.2 49 36 49 34 Z" fill="rgba(96,165,250,0.1)" stroke="rgba(96,165,250,0.22)" strokeWidth="0.12" />
            </>
          )}

          {scenario.deploymentMap === 'Sweeping Engagement' && (
            <>
              <polygon points="0,0 16,0 16,22 24,22 24,44 0,44" fill="rgba(220,38,38,0.06)" stroke="rgba(248,113,113,0.45)" strokeWidth="0.12" strokeDasharray="0.5 0.35" />
              <polygon points="36,0 60,0 60,44 44,44 44,22 36,22" fill="rgba(59,130,246,0.06)" stroke="rgba(96,165,250,0.45)" strokeWidth="0.12" strokeDasharray="0.5 0.35" />
            </>
          )}

          <text x="1" y="1.7" fill="rgba(248,113,113,0.78)" fontSize="1.0" fontFamily="JetBrains Mono, monospace">
            60" × 44" · {scenario.deploymentMap.toUpperCase()} · ANARCHIST WIND
          </text>
          <text
            x="43"
            y={scenario.deploymentMap === 'Hammer and Anvil' ? 1.7 : 42.9}
            fill="rgba(173,139,139,0.78)"
            fontSize="1.0"
            fontFamily="JetBrains Mono, monospace"
          >
            {L('ENEMIGO (', 'ENEMY (')}{scenario.totalEnemyPoints} PTS)
          </text>

          {/* Official GW Ruin Footprints */}
          {scenario.terrain.map((t) => {
            const cx = t.x + t.width / 2;
            const cy = t.y + t.height / 2;
            const eyeX = t.x + t.width - 0.85;
            const eyeY = t.y + t.height - 0.85;
            return (
              <g
                key={t.id}
                transform={t.angleDeg ? `rotate(${t.angleDeg} ${cx} ${cy})` : undefined}
              >
                <rect
                  x={t.x}
                  y={t.y}
                  width={t.width}
                  height={t.height}
                  rx="0.25"
                  fill="url(#coverHatch)"
                  stroke="rgba(217,119,6,0.48)"
                  strokeWidth="0.1"
                />
                {t.splitDiagonal && (
                  <line
                    x1={t.x}
                    y1={t.y + t.height}
                    x2={t.x + t.width}
                    y2={t.y}
                    stroke="rgba(217,119,6,0.45)"
                    strokeWidth="0.1"
                    strokeDasharray="0.4 0.3"
                  />
                )}
                {renderRuinWalls(t)}
                {t.losBlocked && (
                  <g opacity="0.8">
                    <circle cx={eyeX} cy={eyeY} r="0.52" fill="#140A0B" stroke="rgba(253,230,138,0.6)" strokeWidth="0.08" />
                    <ellipse cx={eyeX} cy={eyeY} rx="0.3" ry="0.15" fill="none" stroke="rgba(253,230,138,0.85)" strokeWidth="0.07" />
                    <line x1={eyeX - 0.3} y1={eyeY + 0.28} x2={eyeX + 0.3} y2={eyeY - 0.28} stroke="#F59E0B" strokeWidth="0.09" />
                  </g>
                )}
                <text
                  x={t.x + 0.45}
                  y={t.y + 1.15}
                  fill="rgba(253,230,138,0.8)"
                  fontSize="0.72"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {t.sizeCategory}
                </text>
              </g>
            );
          })}

          {/* 5 Official Objectives */}
          {scenario.objectives.map((obj, objIdx) => {
            const ctrl = objectiveControls.find((c) => c.objectiveId === obj.id);
            const ringColor =
              ctrl?.controller === 'ANARCHIST_WIND'
                ? '#10B981'
                : ctrl?.controller === 'ENEMY'
                  ? '#EF4444'
                  : ctrl?.controller === 'CONTESTED'
                    ? '#F59E0B'
                    : 'rgba(173,139,139,0.45)';
            const isHome = obj.kind === 'HOME_RED' || obj.kind === 'HOME_BLUE';
            const isDiamond = obj.kind === 'DIAMOND';
            const homeAccent =
              obj.kind === 'HOME_RED'
                ? '#F87171'
                : obj.kind === 'HOME_BLUE'
                  ? '#60A5FA'
                  : '#E2E8F0';

            return (
              <g key={obj.id}>
                <circle
                  cx={obj.x}
                  cy={obj.y}
                  r={obj.radiusInches}
                  fill="rgba(30,17,19,0.22)"
                  stroke={ringColor}
                  strokeWidth="0.1"
                  strokeDasharray="0.45 0.3"
                />
                {isDiamond && (
                  <rect
                    x={obj.x - 0.85}
                    y={obj.y - 0.85}
                    width="1.7"
                    height="1.7"
                    transform={`rotate(45 ${obj.x} ${obj.y})`}
                    fill="rgba(16,185,129,0.16)"
                    stroke={ringColor}
                    strokeWidth="0.1"
                  />
                )}
                <circle
                  cx={obj.x}
                  cy={obj.y}
                  r="0.9"
                  fill={isHome ? 'rgba(30,17,19,0.75)' : 'rgba(16,185,129,0.2)'}
                  stroke={ringColor}
                  strokeWidth="0.12"
                />
                {/* número del objetivo (el mismo que usan la misión, el vox y las IA: «objetivo 3») */}
                <text
                  x={obj.x}
                  y={obj.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={isHome ? homeAccent : '#F8FAFC'}
                  fontSize="1.05"
                  fontWeight="bold"
                  fontFamily="JetBrains Mono, monospace"
                  style={{ pointerEvents: 'none' }}
                >
                  {obj.num ?? objIdx + 1}
                </text>
                <text
                  x={obj.x}
                  y={obj.y - obj.radiusInches + 0.9}
                  textAnchor="middle"
                  fill="#E2E8F0"
                  fontSize="0.7"
                  fontFamily="JetBrains Mono, monospace"
                >
                  OC {ctrl?.friendlyOc ?? 0}:{ctrl?.enemyOc ?? 0}
                </text>
              </g>
            );
          })}

          {/* Deep Strike >9.0" Exclusion Zones around EVERY Living Enemy Base */}
          {deepStrikeDeployUnitId &&
            visibleBases
              .filter((b) => b.side === 'ENEMY' && !b.destroyed)
              .map((enemy) => (
                <circle
                  key={`ds_excl_${enemy.id}`}
                  cx={enemy.position.x}
                  cy={enemy.position.y}
                  r={
                    getModelRadiusInches(enemy.baseMm, enemy.ovalDimsMm) +
                    DEEP_STRIKE_MIN_DISTANCE_INCHES
                  }
                  fill="rgba(239,68,68,0.08)"
                  stroke="rgba(248,113,113,0.45)"
                  strokeWidth="0.09"
                  strokeDasharray="0.35 0.25"
                  pointerEvents="none"
                />
              ))}

          {/* Deployment Zone Preview during Alternating Deployment */}
          {isDeploymentPhase && deployingUnitId && deploymentPreview && hoverBoardPos && (
            <g pointerEvents="none">
              {deploymentPreview.positions.map((p) => (
                <circle
                  key={`depprev_${p.baseId}`}
                  cx={p.pos.x}
                  cy={p.pos.y}
                  r={0.85}
                  fill={
                    deploymentPreview.isValid
                      ? 'rgba(16,185,129,0.35)'
                      : 'rgba(239,68,68,0.4)'
                  }
                  stroke={deploymentPreview.isValid ? '#10B981' : '#EF4444'}
                  strokeWidth="0.14"
                />
              ))}
              <rect
                x={hoverBoardPos.x - 4.0}
                y={hoverBoardPos.y - 2.3}
                width="8.0"
                height="1.4"
                rx="0.25"
                fill="#140A0B"
                stroke={deploymentPreview.isValid ? '#10B981' : '#EF4444'}
                strokeWidth="0.09"
              />
              <text
                x={hoverBoardPos.x}
                y={hoverBoardPos.y - 1.35}
                textAnchor="middle"
                fill={deploymentPreview.isValid ? '#6EE7B7' : '#FCA5A5'}
                fontSize="0.72"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {deploymentPreview.isValid ? L('DESPLEGAR AQUÍ', 'DEPLOY HERE') : L('FUERA DE ZONA', 'OUT OF ZONE')}
              </text>
            </g>
          )}

          {/* Deep Strike Drop Preview */}
          {deepStrikeDeployUnitId && deepStrikePreview && hoverBoardPos && (
            <g pointerEvents="none">
              {deepStrikePreview.proposedPositions.map((p) => (
                <circle
                  key={`prev_${p.baseId}`}
                  cx={p.pos.x}
                  cy={p.pos.y}
                  r={0.85}
                  fill={
                    deepStrikePreview.isValid
                      ? 'rgba(16,185,129,0.35)'
                      : 'rgba(239,68,68,0.4)'
                  }
                  stroke={deepStrikePreview.isValid ? '#10B981' : '#EF4444'}
                  strokeWidth="0.14"
                />
              ))}
              <rect
                x={hoverBoardPos.x - 3.6}
                y={hoverBoardPos.y - 2.3}
                width="7.2"
                height="1.4"
                rx="0.25"
                fill="#140A0B"
                stroke={deepStrikePreview.isValid ? '#10B981' : '#EF4444'}
                strokeWidth="0.09"
              />
              <text
                x={hoverBoardPos.x}
                y={hoverBoardPos.y - 1.35}
                textAnchor="middle"
                fill={deepStrikePreview.isValid ? '#6EE7B7' : '#FCA5A5'}
                fontSize="0.72"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {deepStrikePreview.isValid
                  ? `OK (${deepStrikePreview.minEnemyDistance.toFixed(1)}")`
                  : `ILEGAL ${deepStrikePreview.minEnemyDistance.toFixed(1)}" < 9"`}
              </text>
            </g>
          )}

          {/* Movement Allowance Halos around Selected Unit's turnStartPosition */}
          {enforceMovementCap &&
            movementBudget.maxMoveInches !== null &&
            movementBudget.maxMoveInches > 0 &&
            attackerBases
              .filter((b) => !b.destroyed)
              .map((b) => (
                <g key={`mhalo_${b.id}`} pointerEvents="none">
                  <circle
                    cx={b.turnStartPosition.x}
                    cy={b.turnStartPosition.y}
                    r={movementBudget.maxMoveInches!}
                    fill="rgba(56,189,248,0.03)"
                    stroke="rgba(56,189,248,0.45)"
                    strokeWidth="0.09"
                    strokeDasharray="0.45 0.25"
                  />
                  {(b.position.x !== b.turnStartPosition.x ||
                    b.position.y !== b.turnStartPosition.y) && (
                    <line
                      x1={b.turnStartPosition.x}
                      y1={b.turnStartPosition.y}
                      x2={b.position.x}
                      y2={b.position.y}
                      stroke="rgba(56,189,248,0.65)"
                      strokeWidth="0.08"
                    />
                  )}
                </g>
              ))}

          {/* Coherency Links */}
          {coherencyList.map((coh) => {
            const shouldDraw =
              coh.unitId === selectedAttackerId ||
              coh.unitId === selectedTargetId ||
              !coh.isCoherent;
            if (!shouldDraw) return null;

            return coh.links.map(([idA, idB]) => {
              const mA = visibleBases.find((b) => b.id === idA);
              const mB = visibleBases.find((b) => b.id === idB);
              if (!mA || !mB) return null;
              return (
                <line
                  key={`lnk_${idA}_${idB}`}
                  x1={mA.position.x}
                  y1={mA.position.y}
                  x2={mB.position.x}
                  y2={mB.position.y}
                  stroke={
                    coh.isCoherent
                      ? coh.side === 'FRIENDLY'
                        ? 'rgba(248,113,113,0.45)'
                        : 'rgba(173,139,139,0.45)'
                      : '#F59E0B'
                  }
                  strokeWidth="0.09"
                  strokeDasharray="0.25 0.18"
                  pointerEvents="none"
                />
              );
            });
          })}

          {/* Range Rings around Living Bases of Selected Attacker */}
          {showRanges &&
            attackerBases
              .filter((b) => !b.destroyed)
              .map((b) => (
                <g key={`rng_${b.id}`} pointerEvents="none">
                  <circle
                    cx={b.position.x}
                    cy={b.position.y}
                    r={getModelRadiusInches(b.baseMm, b.ovalDimsMm) + ENGAGEMENT_RANGE_INCHES}
                    fill="none"
                    stroke="rgba(248,113,113,0.35)"
                    strokeWidth="0.07"
                    strokeDasharray="0.25 0.2"
                  />
                  {(turnPhase === 'SHOOTING' || combatPhase === 'SHOOTING') &&
                    primaryRange > 0 &&
                    b.id === attackerBases.find((x) => !x.destroyed)?.id && (
                      <circle
                        cx={b.position.x}
                        cy={b.position.y}
                        r={getModelRadiusInches(b.baseMm, b.ovalDimsMm) + primaryRange}
                        fill="none"
                        stroke="rgba(56,189,248,0.22)"
                        strokeWidth="0.09"
                        strokeDasharray="0.5 0.4"
                      />
                    )}
                </g>
              ))}

          {/* Closest Base-to-Base Measuring Tape */}
          {closestMeasure.fromPos && closestMeasure.toPos && (
            <g pointerEvents="none">
              <line
                x1={closestMeasure.fromPos.x}
                y1={closestMeasure.fromPos.y}
                x2={closestMeasure.toPos.x}
                y2={closestMeasure.toPos.y}
                stroke={
                  closestMeasure.distanceInches <= ENGAGEMENT_RANGE_INCHES
                    ? '#F87171'
                    : '#FBBF24'
                }
                strokeWidth="0.14"
                strokeDasharray="0.45 0.25"
              />
              {(() => {
                const mx = (closestMeasure.fromPos.x + closestMeasure.toPos.x) / 2;
                const my = (closestMeasure.fromPos.y + closestMeasure.toPos.y) / 2;
                return (
                  <g>
                    <rect
                      x={mx - 2.2}
                      y={my - 0.85}
                      width="4.4"
                      height="1.6"
                      rx="0.25"
                      fill="#140A0B"
                      stroke="rgba(251,191,36,0.85)"
                      strokeWidth="0.09"
                    />
                    <text
                      x={mx}
                      y={my + 0.28}
                      textAnchor="middle"
                      fill="#FDE68A"
                      fontSize="0.95"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {closestMeasure.distanceInches.toFixed(1)}"
                    </text>
                  </g>
                );
              })()}
            </g>
          )}

          {/* Live Action Vectors (underneath bases so miniatures remain crisp & clickable) */}
          {boardEvents.map((ev) => {
            if (ev.type === 'MOVE') {
              return (
                <line
                  key={`vec_${ev.id}`}
                  x1={ev.from.x}
                  y1={ev.from.y}
                  x2={ev.to.x}
                  y2={ev.to.y}
                  stroke="#38BDF8"
                  strokeWidth="0.18"
                  strokeDasharray="0.45 0.25"
                  markerEnd="url(#arrowCyan)"
                  pointerEvents="none"
                />
              );
            }
            if (ev.type === 'DEEP_STRIKE') {
              return (
                <g key={`vec_${ev.id}`} pointerEvents="none">
                  <circle
                    cx={ev.to.x}
                    cy={ev.to.y}
                    r={2.1}
                    fill="rgba(245,158,11,0.12)"
                    stroke="#F59E0B"
                    strokeWidth="0.15"
                    strokeDasharray="0.4 0.22"
                  />
                  <circle
                    cx={ev.to.x}
                    cy={ev.to.y}
                    r={1.15}
                    fill="none"
                    stroke="#FDE68A"
                    strokeWidth="0.12"
                  />
                </g>
              );
            }
            if (ev.type === 'SHOOT') {
              const strokeCol = ev.side === 'FRIENDLY' ? '#F59E0B' : '#F43F5E';
              const markerId =
                ev.side === 'FRIENDLY' ? 'url(#arrowShootFriendly)' : 'url(#arrowShootEnemy)';
              return (
                <line
                  key={`vec_${ev.id}`}
                  x1={ev.from.x}
                  y1={ev.from.y}
                  x2={ev.to.x}
                  y2={ev.to.y}
                  stroke={strokeCol}
                  strokeWidth="0.2"
                  strokeDasharray="0.4 0.22"
                  markerEnd={markerId}
                  pointerEvents="none"
                />
              );
            }
            if (ev.type === 'CHARGE') {
              const ok = ev.success !== false;
              return (
                <line
                  key={`vec_${ev.id}`}
                  x1={ev.from.x}
                  y1={ev.from.y}
                  x2={ev.to.x}
                  y2={ev.to.y}
                  stroke={ok ? '#10B981' : '#94A3B8'}
                  strokeWidth={ok ? '0.26' : '0.16'}
                  strokeDasharray={ok ? '0.6 0.22' : '0.3 0.3'}
                  markerEnd={ok ? 'url(#arrowChargeOk)' : 'url(#arrowChargeFail)'}
                  pointerEvents="none"
                />
              );
            }
            return (
              <g key={`vec_${ev.id}`} pointerEvents="none">
                <circle
                  cx={ev.to.x}
                  cy={ev.to.y}
                  r={1.65}
                  fill="rgba(239,68,68,0.16)"
                  stroke="#EF4444"
                  strokeWidth="0.18"
                  strokeDasharray="0.3 0.18"
                />
              </g>
            );
          })}

          {/* ALL VISIBLE INDIVIDUAL BASES */}
          {visibleBases.map((base) => {
            const isFriendly = base.side === 'FRIENDLY';
            const isSelectedUnit = isFriendly
              ? attackerGroupIds.has(base.unitId)
              : base.unitId === selectedTargetId;
            const isBrokenCoherency = brokenModelSet.has(base.id);

            const friendlyHostState = isFriendly
              ? (() => {
                  const st = friendlyStates.find((s) => s.unitId === base.unitId);
                  return st?.attachedToId
                    ? friendlyStates.find((s) => s.unitId === st.attachedToId)
                    : st;
                })()
              : null;

            const isPhaseDoneForBase =
              isFriendly &&
              !base.destroyed &&
              activeTurnSide === 'ANARCHIST_WIND' &&
              turnPhase !== 'DEPLOYMENT' &&
              Boolean(
                friendlyHostState?.phaseDone?.[
                  turnPhase as keyof FriendlyBoardUnitState['phaseDone']
                ]
              );

            const r = getModelRadiusInches(base.baseMm, base.ovalDimsMm);
            const rx = base.ovalDimsMm ? base.ovalDimsMm[0] / 25.4 / 2 : r;
            const ry = base.ovalDimsMm ? base.ovalDimsMm[1] / 25.4 / 2 : r;

            const fillColor = base.destroyed
              ? 'rgba(30,17,19,0.45)'
              : isFriendly
                ? isSelectedUnit
                  ? '#B91C1C'
                  : base.isLeader
                    ? '#7F1D1D'
                    : '#450A0A'
                : isSelectedUnit
                  ? '#1D4ED8'
                  : base.isLeader
                    ? '#B45309'
                    : '#473031';

            const strokeColor = base.destroyed
              ? '#EF4444'
              : isBrokenCoherency
                ? '#F59E0B'
                : isSelectedUnit
                  ? isFriendly
                    ? '#FCA5A5'
                    : '#93C5FD'
                  : isPhaseDoneForBase
                    ? '#10B981'
                    : isFriendly
                      ? '#DC2626'
                      : '#64748B';

            const codeText = isFriendly
              ? SHORT_UNIT_CODE[base.unitId] ?? 'CSM'
              : base.isLeader
                ? 'LDR'
                : `${base.modelIndex + 1}`;

            return (
              <g
                key={base.id}
                style={{
                  transform: `translate(${base.position.x}px, ${base.position.y}px)`,
                  transition:
                    draggingBaseId === base.id
                      ? 'none'
                      : 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className={
                  base.destroyed
                    ? 'cursor-not-allowed'
                    : deepStrikeDeployUnitId
                      ? 'cursor-cell'
                      : 'cursor-grab active:cursor-grabbing'
                }
                onPointerDown={(e) => {
                  if (deepStrikeDeployUnitId) return;
                  e.stopPropagation();
                  if (isFriendly) {
                    const st = friendlyStates.find((s) => s.unitId === base.unitId);
                    onSelectAttacker(st?.attachedToId ?? base.unitId);
                  } else {
                    onSelectTarget(base.unitId);
                  }
                  if (!base.destroyed) {
                    setDraggingBaseId(base.id);
                  }
                }}
              >
                {isBrokenCoherency && !base.destroyed && (
                  <circle
                    cx={0}
                    cy={0}
                    r={Math.max(rx, ry) + 0.35}
                    fill="rgba(245,158,11,0.18)"
                    stroke="#F59E0B"
                    strokeWidth="0.12"
                    strokeDasharray="0.25 0.15"
                  />
                )}

                {base.ovalDimsMm ? (
                  <ellipse
                    cx={0}
                    cy={0}
                    rx={rx}
                    ry={ry}
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth={isSelectedUnit || isBrokenCoherency ? '0.14' : '0.09'}
                    opacity={base.destroyed ? 0.45 : 1}
                  />
                ) : (
                  <circle
                    cx={0}
                    cy={0}
                    r={r}
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth={isSelectedUnit || isBrokenCoherency ? '0.14' : '0.09'}
                    opacity={base.destroyed ? 0.45 : 1}
                  />
                )}

                {base.destroyed ? (
                  <path
                    d={`M ${-r * 0.6} ${-r * 0.6} L ${r * 0.6} ${r * 0.6} M ${r * 0.6} ${-r * 0.6} L ${-r * 0.6} ${r * 0.6}`}
                    stroke="#EF4444"
                    strokeWidth="0.11"
                  />
                ) : (
                  <text
                    x={0}
                    y={0.2}
                    textAnchor="middle"
                    fill="#F8FAFC"
                    fontSize={r >= 1.2 ? '0.85' : r >= 0.7 ? '0.58' : '0.46'}
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                    pointerEvents="none"
                  >
                    {codeText}
                  </text>
                )}

                {isPhaseDoneForBase && (
                  <g pointerEvents="none">
                    <circle
                      cx={rx * 0.72}
                      cy={-ry * 0.72}
                      r={0.27}
                      fill="#10B981"
                      stroke="#140A0B"
                      strokeWidth="0.06"
                    />
                    <path
                      d={`M ${rx * 0.72 - 0.12} ${-ry * 0.72} L ${rx * 0.72 - 0.02} ${-ry * 0.72 + 0.1} L ${rx * 0.72 + 0.14} ${-ry * 0.72 - 0.1}`}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="0.07"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                )}

                {!base.destroyed && base.currentWounds < base.maxWounds && (
                  <text
                    x={0}
                    y={-ry - 0.25}
                    textAnchor="middle"
                    fill="#FBBF24"
                    fontSize="0.56"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                    pointerEvents="none"
                  >
                    {base.currentWounds}/{base.maxWounds}H
                  </text>
                )}
              </g>
            );
          })}

          {/* Action Vector Callout Badges on Top */}
          {boardEvents.map((ev, idx) => {
            const rawMx = ev.type === 'DEEP_STRIKE' || ev.type === 'MELEE'
              ? ev.to.x
              : (ev.from.x + ev.to.x) / 2;
            const rawMy = ev.type === 'DEEP_STRIKE' || ev.type === 'MELEE'
              ? ev.to.y - 1.65
              : (ev.from.y + ev.to.y) / 2 + ((idx % 2 === 0 ? -0.9 : 0.9));

            const boxW = Math.min(11.5, Math.max(4.4, ev.label.length * 0.36 + 1.0));
            const mx = Math.max(boxW / 2 + 0.5, Math.min(BOARD_WIDTH_INCHES - boxW / 2 - 0.5, rawMx));
            const my = Math.max(1.2, Math.min(BOARD_HEIGHT_INCHES - 1.2, rawMy));

            const borderColor =
              ev.type === 'MOVE'
                ? '#38BDF8'
                : ev.type === 'DEEP_STRIKE'
                  ? '#F59E0B'
                  : ev.type === 'CHARGE'
                    ? ev.success !== false
                      ? '#10B981'
                      : '#94A3B8'
                    : ev.type === 'MELEE'
                      ? '#EF4444'
                      : ev.side === 'FRIENDLY'
                        ? '#F59E0B'
                        : '#F43F5E';

            return (
              <g key={`lbl_${ev.id}`} pointerEvents="none">
                <rect
                  x={mx - boxW / 2}
                  y={my - 0.68}
                  width={boxW}
                  height={1.32}
                  rx="0.25"
                  fill="rgba(20,10,11,0.92)"
                  stroke={borderColor}
                  strokeWidth="0.08"
                />
                <text
                  x={mx}
                  y={my + 0.2}
                  textAnchor="middle"
                  fill="#F8FAFC"
                  fontSize="0.58"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {ev.label}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Bottom Contextual Board Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#1C0E10] border-t border-white/10 text-xs text-slate-300">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              {moveWholeUnit
                ? L('Modo Unidad: arrastra todas las peanas juntas', 'Unit Mode: drag all bases together')
                : L('Modo Peana 1×1: arrastra cada miniatura', '1×1 Base Mode: drag each model')}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="font-mono-num text-amber-300 font-medium">
              {L('Dist. más cercana:', 'Nearest dist.:')} {closestMeasure.distanceInches.toFixed(1)}"
            </span>
            {targetOnObjective && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                  <Target className="w-3.5 h-3.5" />
                  {L('En Objetivo (+1 FP)', 'On Objective (+1 AP)')}
                </span>
              </>
            )}
            {targetInCover && (
              <>
                <span aria-hidden="true" className="text-amber-600">·</span>
                <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                  <Shield className="w-3.5 h-3.5" />
                  {L('En Cobertura (-1 Hit)', 'In Cover (-1 Hit)')}
                </span>
              </>
            )}
          </div>

          <span className="font-mono-num text-slate-400">
            {L('Halo azul: límite M" · Coherencia 2.0"', 'Blue halo: M" limit · Coherency 2.0"')}
          </span>
        </div>
      </div>
    </div>
  );
};
