import React from 'react';
import {
  Anchor,
  ArrowRight,
  CheckCircle2,
  Compass,
  Crown,
  Dices,
  Flame,
  Footprints,
  Info,
  RefreshCw,
  Shield,
  ShieldAlert,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  ANARCHIST_WIND_UNITS,
  RENEGADE_STRATAGEMS,
} from '../data/anarchistWindArmy';
import { getEffectiveLoadout, resolveUnitConfiguredWeapons } from '../data/wargear';
import {
  EffectiveWeaponEntry,
  ENGAGEMENT_RANGE_INCHES,
  UnitMovementBudget,
} from '../engine/combatEngine';
import {
  ActiveCombatResolution,
  DarkPactChoice,
  DieOutcome,
  EnemyAttackResolution,
  EnemyRuntimeState,
  ExplanatoryRuleNote,
  FriendlyBoardUnitState,
  ModelBaseInstance,
  PhaseType,
  StratagemSuggestion,
  TrainingScenario,
  TurnPhase,
  UnitLoadoutConfig,
} from '../types/warhammer';
import { L } from '../i18n';

interface CombatConsoleProps {
  scenario: TrainingScenario;
  allBases: ModelBaseInstance[];
  friendlyStates: FriendlyBoardUnitState[];
  enemyRuntime: EnemyRuntimeState;
  selectedAttackerId: string;
  selectedTargetId: string;
  turnPhase: TurnPhase;
  combatPhase: PhaseType;
  battleRound: number;
  activeTurnSide: 'ANARCHIST_WIND' | 'ENEMY';
  darkPact: DarkPactChoice;
  selectedStratagemId: string | null;
  cpRemaining: number;
  enhancementId: string;
  enhancementHolderId: string;
  despotsClaimRolledRound: number | null;
  lastUtilityRollLog: string | null;
  combat: ActiveCombatResolution | null;
  enemyFightBack: EnemyAttackResolution | null;
  canEnemyFightBack: boolean;
  weaponEntries: EffectiveWeaponEntry[];
  movementBudget: UnitMovementBudget;
  suggestions: StratagemSuggestion[];
  ruleNotes: ExplanatoryRuleNote[];
  distanceInches: number;
  targetInCover: boolean;
  targetOnObjective: boolean;
  expectedWounds: number;
  expectedKills: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onSelectAttacker: (unitId: string) => void;
  onSelectTarget: (enemyId: string) => void;
  onChangeTurnPhase: (phase: TurnPhase) => void;
  onChangeDarkPact: (pact: DarkPactChoice) => void;
  onSelectStratagem: (stratId: string | null) => void;
  onActivateStratagemNow: (stratId: string) => void;
  onUpdateUnitFlag: (
    unitId: string,
    patch: Partial<FriendlyBoardUnitState>
  ) => void;
  onUpdateUnitLoadout: (unitId: string, patch: Partial<UnitLoadoutConfig>) => void;
  onOpenArmyLoadouts?: () => void;
  onToggleSpiritThief: (enemyId: string) => void;
  onRollDespotsClaim: () => void;
  onRollAdvance: (rerollWithTyrantOrCp?: 'TYRANT' | 'CP') => void;
  onRollCharge: (rerollWithCp?: boolean) => void;
  onStartDeepStrikeDeploy: (unitId: string | null) => void;
  onStepStartOrDarkPact: () => void;
  onStepRollHits: () => void;
  onStepRollWounds: () => void;
  onStepRollSavesAndDamage: () => void;
  onQuickResolveAll: () => void;
  onRerollDie: (dieId: string, stage: 'HIT' | 'WOUND' | 'SAVE') => void;
  onResetCombat: () => void;
  onTriggerEnemyFightBack: () => void;
  onAutoDeployRemaining: () => void;
  onPassToEnemyTurn: () => void;
  onToggleUnitPhaseDone: (unitId: string) => void;
}

const STEP_LABELS = [
  { key: 'DARK_PACT', label: '1. Pacto' },
  { key: 'HIT_ROLLS', label: L('2. Impactar', '2. Hit') },
  { key: 'WOUND_ROLLS', label: L('3. Herir', '3. Wound') },
  { key: 'DAMAGE_APPLIED', label: L('4. Salvación y Daño', '4. Save and Damage') },
] as const;

const DieChip: React.FC<{
  die: DieOutcome;
  canReroll: boolean;
  onReroll: () => void;
}> = ({ die, canReroll, onReroll }) => {
  const baseClass = die.isCrit
    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
    : die.isSuccess
      ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200'
      : 'bg-slate-800/80 border-white/10 text-slate-400';

  return (
    <button
      type="button"
      disabled={!canReroll || die.isSuccess}
      onClick={onReroll}
      title={
        canReroll && !die.isSuccess
          ? L(`${die.weaponName}: Clic para usar Command Re-roll (1 CP)`, `${die.weaponName}: Click to use Command Re-roll (1 CP)`)
          : `${die.weaponName}${die.tag ? ` · ${die.tag}` : ''}`
      }
      className={`relative inline-flex items-center justify-center min-w-9 h-9 px-1.5 rounded border font-mono-num text-sm font-bold transition-transform ${baseClass} ${
        canReroll && !die.isSuccess
          ? 'hover:scale-105 hover:border-red-400 cursor-pointer'
          : 'cursor-default'
      }`}
    >
      <span>{die.raw}</span>
      {die.rerolled && (
        <span className="ml-0.5 text-[10px] text-sky-300" aria-label="Repetido">
          ↻
        </span>
      )}
      {die.isCrit && (
        <span className="ml-0.5 text-[10px] text-amber-300" aria-label={L("Crítico", 'Critical')}>
          ★
        </span>
      )}
    </button>
  );
};

export const CombatConsole: React.FC<CombatConsoleProps> = ({
  scenario,
  allBases,
  friendlyStates,
  enemyRuntime,
  selectedAttackerId,
  selectedTargetId,
  turnPhase,
  combatPhase,
  battleRound,
  activeTurnSide,
  darkPact,
  selectedStratagemId,
  cpRemaining,
  enhancementId,
  enhancementHolderId,
  despotsClaimRolledRound,
  lastUtilityRollLog,
  combat,
  enemyFightBack,
  canEnemyFightBack,
  weaponEntries,
  movementBudget,
  suggestions,
  ruleNotes,
  distanceInches,
  targetInCover,
  targetOnObjective,
  expectedWounds,
  expectedKills,
  soundEnabled,
  onToggleSound,
  onSelectAttacker,
  onSelectTarget,
  onChangeTurnPhase,
  onChangeDarkPact,
  onSelectStratagem,
  onActivateStratagemNow,
  onUpdateUnitFlag,
  onUpdateUnitLoadout,
  onOpenArmyLoadouts,
  onToggleSpiritThief,
  onRollDespotsClaim,
  onRollAdvance,
  onRollCharge,
  onStartDeepStrikeDeploy,
  onStepStartOrDarkPact,
  onStepRollHits,
  onStepRollWounds,
  onStepRollSavesAndDamage,
  onQuickResolveAll,
  onRerollDie,
  onResetCombat,
  onTriggerEnemyFightBack,
  onAutoDeployRemaining,
  onPassToEnemyTurn,
  onToggleUnitPhaseDone,
}) => {
  const attackerTemplate = ANARCHIST_WIND_UNITS.find(
    (u) => u.id === selectedAttackerId
  )!;
  const attackerState = friendlyStates.find(
    (s) => s.unitId === selectedAttackerId
  )!;
  const attachedLeaderState = friendlyStates.find(
    (s) => s.attachedToId === selectedAttackerId
  );
  const attachedLeaderTemplate = attachedLeaderState
    ? ANARCHIST_WIND_UNITS.find((u) => u.id === attachedLeaderState.unitId) ?? null
    : null;

  const targetTemplate = scenario.enemies.find((e) => e.id === selectedTargetId)!;
  const targetBases = allBases.filter(
    (b) => b.side === 'ENEMY' && b.unitId === selectedTargetId
  );

  const inRangeWeapons = weaponEntries.filter((e) => e.inRange);
  const targetAlive = targetBases.some((d) => !d.destroyed);
  const targetIsVehicle = targetTemplate.keywords.includes('VEHICLE');

  const availableCombatStratagems = RENEGADE_STRATAGEMS.filter(
    (s) => s.phase === 'ANY' || s.phase === combatPhase
  );

  const canUseCommandReroll =
    !attackerState.usedStratagemThisPhase &&
    cpRemaining >= 1 &&
    combat !== null &&
    combat.stratagemUsed === null;

  const currentStep = combat?.step ?? 'SETUP';

  const selectableUnits = ANARCHIST_WIND_UNITS.filter((u) => {
    const st = friendlyStates.find((s) => s.unitId === u.id);
    return !st?.attachedToId;
  });

  const isCombatResolutionPhase =
    turnPhase === 'SHOOTING' || turnPhase === 'FIGHT';

  const topSuggestion = suggestions[0] ?? null;

  const phaseButtons: Array<{ key: TurnPhase; label: string }> = [
    ...(battleRound === 1 && enhancementId === 'mark_of_the_hound'
      ? [{ key: 'SCOUT' as const, label: 'Scouts 6"' }]
      : []),
    { key: 'COMMAND', label: 'Mando' },
    { key: 'MOVEMENT', label: 'Mov.' },
    { key: 'SHOOTING', label: 'Disparo' },
    { key: 'CHARGE', label: 'Carga' },
    { key: 'FIGHT', label: 'Combate' },
  ];

  const activeStepExplanations =
    combat && combat.step !== 'SETUP'
      ? ruleNotes.filter(
          (n) => n.appliesToStep === combat.step || n.appliesToStep === 'GENERAL'
        )
      : [];

  const phaseLabelsEs: Record<Exclude<TurnPhase, 'DEPLOYMENT'>, { title: string; skipAction: string; nextPhase: TurnPhase | 'ENEMY_TURN'; nextLabel: string }> = {
    SCOUT: { title: 'Scouts 6"', skipAction: 'Finalizar Scout', nextPhase: 'COMMAND', nextLabel: L('Pasar a Mando (Ronda 1)', 'Go to Command (Round 1)') },
    COMMAND: { title: 'Mando', skipAction: L('Marcar Mando Listo', 'Mark Command Done'), nextPhase: 'MOVEMENT', nextLabel: L('Pasar a Fase de Movimiento', 'Go to Movement Phase') },
    MOVEMENT: { title: 'Movimiento', skipAction: L('Finalizar Movimiento', 'End Movement'), nextPhase: 'SHOOTING', nextLabel: L('Pasar a Fase de Disparo', 'Go to Shooting Phase') },
    SHOOTING: { title: 'Disparo', skipAction: L('No Disparar / Lista', 'Don\'t Shoot / Done'), nextPhase: 'CHARGE', nextLabel: L('Pasar a Fase de Carga', 'Go to Charge Phase') },
    CHARGE: { title: 'Carga', skipAction: L('No Cargar / Lista', 'Don\'t Charge / Done'), nextPhase: 'FIGHT', nextLabel: L('Pasar a Fase de Combate', 'Go to Fight Phase') },
    FIGHT: { title: L('Combate CaC', 'Melee'), skipAction: L('Finalizar Combate', 'End Fight'), nextPhase: 'ENEMY_TURN', nextLabel: L(`Ejecutar Turno IA Enemiga (R${battleRound})`, `Run Enemy AI Turn (R${battleRound})`) },
  };

  const activePhaseKey = turnPhase !== 'DEPLOYMENT' ? turnPhase : null;
  const activePhaseMeta = activePhaseKey ? phaseLabelsEs[activePhaseKey] : null;

  const trackedHostUnits = activePhaseKey
    ? selectableUnits.filter((u) => {
        const st = friendlyStates.find((s) => s.unitId === u.id);
        if (!st) return false;
        const leaderIds = friendlyStates
          .filter((s) => s.attachedToId === u.id)
          .map((s) => s.unitId);
        const ids = new Set([u.id, ...leaderIds]);
        const alive = allBases.some(
          (b) => b.side === 'FRIENDLY' && ids.has(b.unitId) && !b.destroyed
        );
        if (!alive) return false;
        if (st.inReserve) {
          return activePhaseKey === 'MOVEMENT' && battleRound >= 2;
        }
        return st.deployed;
      })
    : [];

  const doneUnitsCount = activePhaseKey
    ? trackedHostUnits.filter((u) => {
        const st = friendlyStates.find((s) => s.unitId === u.id);
        return Boolean(st?.phaseDone?.[activePhaseKey]);
      }).length
    : 0;

  const allTrackedUnitsDone =
    activeTurnSide === 'ANARCHIST_WIND' &&
    activePhaseKey !== null &&
    trackedHostUnits.length > 0 &&
    doneUnitsCount === trackedHostUnits.length;

  const isSelectedUnitDone = activePhaseKey
    ? Boolean(attackerState.phaseDone?.[activePhaseKey])
    : false;

  return (
    <div className="flex flex-col bg-[#1C0E10] border border-white/10 rounded-lg overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold tracking-wide text-slate-100 leading-tight">
            Consola Anarquista · Paso a Paso
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            CP: <span className="font-mono-num text-amber-300 font-semibold">{cpRemaining}</span>
            <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
            11ª Ed.: {attackerState.usedStratagemThisPhase ? L('1/1 estratagema en fase', '1/1 stratagem this phase') : L('0/1 estratagema en fase', '0/1 stratagem this phase')}
            {attackerState.inReserve && (
              <>
                <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                <span className="text-amber-300 font-medium">{L('En Deep Strike', 'In Deep Strike')}</span>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleSound}
          title={soundEnabled ? L('Silenciar efectos de dados', 'Mute dice effects') : L('Activar sonidos de dados', 'Enable dice sounds')}
          className="p-2 rounded-md bg-[#271315] text-slate-300 hover:text-white border border-white/10 cursor-pointer shrink-0"
        >
          {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>
      </div>

      {/* Turn Phase Bar */}
      <div className="px-3 py-2 bg-[#160B0D] border-b border-white/10 flex flex-wrap gap-1">
        {phaseButtons.map((pb) => {
          const active = turnPhase === pb.key;
          return (
            <button
              key={pb.key}
              type="button"
              disabled={combat !== null && currentStep !== 'DAMAGE_APPLIED'}
              onClick={() => onChangeTurnPhase(pb.key)}
              className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-red-600 text-white'
                  : 'bg-[#1C0E10] text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              {pb.label}
            </button>
          );
        })}
      </div>

      {/* Per-Unit Phase Checklist (Clear Status Tracking per Phase) */}
      {activeTurnSide === 'ANARCHIST_WIND' && activePhaseKey && activePhaseMeta && trackedHostUnits.length > 0 && (
        <div className="px-4 py-3 bg-[#140A0B] border-b border-white/10 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-200">
              {L('Unidades en Fase', 'Units in Phase')} {activePhaseMeta.title}
            </span>
            <span
              className={`font-mono-num font-bold ${
                allTrackedUnitsDone ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {doneUnitsCount}/{trackedHostUnits.length} Listas
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {trackedHostUnits.map((u) => {
              const st = friendlyStates.find((s) => s.unitId === u.id)!;
              const done = Boolean(st.phaseDone?.[activePhaseKey]);
              const isSelected = selectedAttackerId === u.id;
              return (
                <button
                  key={`chk_${u.id}`}
                  type="button"
                  disabled={combat !== null && currentStep !== 'DAMAGE_APPLIED'}
                  onClick={() => onSelectAttacker(u.id)}
                  className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded border text-left text-[11px] cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-red-500 bg-red-950/30 text-white'
                      : done
                        ? 'border-emerald-500/35 bg-emerald-950/20 text-emerald-200'
                        : 'border-white/10 bg-[#1C0E10] text-slate-300 hover:border-white/25'
                  }`}
                >
                  <span className="truncate font-medium">
                    {u.name.replace('Chaos ', '').replace(' on Helstalker', '')}
                  </span>
                  <span
                    className={`shrink-0 font-mono-num text-[10px] font-bold ${
                      done ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {done ? '✓' : '●'}
                  </span>
                </button>
              );
            })}
          </div>

          {allTrackedUnitsDone && (
            <button
              type="button"
              onClick={() => {
                if (activePhaseMeta.nextPhase === 'ENEMY_TURN') {
                  onPassToEnemyTurn();
                } else {
                  onChangeTurnPhase(activePhaseMeta.nextPhase);
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-md cursor-pointer transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{L('¡Todas listas! →', 'All done! →')} {activePhaseMeta.nextLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Attacker & Target Selectors */}
      <div className="p-4 flex flex-col gap-3 border-b border-white/10">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-slate-400">{L('Unidad Anarchist Wind', 'Anarchist Wind Unit')}</span>
            <select
              value={selectedAttackerId}
              onChange={(e) => onSelectAttacker(e.target.value)}
              disabled={combat !== null && currentStep !== 'DAMAGE_APPLIED'}
              className="bg-[#140A0B] border border-white/15 rounded-md px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-red-500"
            >
              {selectableUnits.map((u) => {
                const st = friendlyStates.find((s) => s.unitId === u.id);
                const lead = friendlyStates.find((s) => s.attachedToId === u.id);
                const leadName = lead
                  ? ANARCHIST_WIND_UNITS.find((x) => x.id === lead.unitId)?.name
                  : null;
                const doneTag =
                  activePhaseKey && st?.phaseDone?.[activePhaseKey] ? ' [✓ Lista]' : '';
                return (
                  <option key={u.id} value={u.id}>
                    {u.name}
                    {leadName ? ` + ${leadName}` : ''}
                    {st?.inReserve ? ' [DEEP STRIKE]' : ''}
                    {doneTag}
                  </option>
                );
              })}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs text-slate-400">{L('Unidad Enemiga Objetivo', 'Enemy Target Unit')}</span>
            <select
              value={selectedTargetId}
              onChange={(e) => onSelectTarget(e.target.value)}
              disabled={combat !== null && currentStep !== 'DAMAGE_APPLIED'}
              className="bg-[#140A0B] border border-white/15 rounded-md px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
            >
              {scenario.enemies.map((en) => {
                const unitBases = allBases.filter(
                  (b) => b.side === 'ENEMY' && b.unitId === en.id
                );
                const alive = unitBases.filter((d) => !d.destroyed).length;
                return (
                  <option key={en.id} value={en.id}>
                    {en.name} ({alive}/{unitBases.length} peanas · R{en.stats.toughness} Sv{en.stats.save}+)
                  </option>
                );
              })}
            </select>
          </label>
        </div>

        {/* Explicit Active Unit Phase-Done Toggle */}
        {activeTurnSide === 'ANARCHIST_WIND' && activePhaseKey && activePhaseMeta && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#160B0D] border border-white/10 rounded-md px-3 py-2 text-xs">
            <span className="text-slate-300">
              {L('Estado de', 'Status of')} <strong className="text-white">{attackerTemplate.name}</strong> en{' '}
              <strong className="text-slate-200">{activePhaseMeta.title}</strong>:
            </span>
            <button
              type="button"
              onClick={() => onToggleUnitPhaseDone(attackerTemplate.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-semibold border cursor-pointer transition-colors ${
                isSelectedUnitDone
                  ? 'bg-emerald-600/20 border-emerald-400 text-emerald-200 hover:bg-emerald-600/30'
                  : 'bg-[#271315] border-white/15 text-amber-300 hover:border-emerald-400 hover:text-emerald-200'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {isSelectedUnitDone ? L('Finalizada (Clic para reactivar)', 'Done (Click to reactivate)') : activePhaseMeta.skipAction}
              </span>
            </button>
          </div>
        )}

        {/* Enemy Turn Reaction Panel */}
        {activeTurnSide === 'ENEMY' && (
          <div className="bg-sky-950/25 border border-sky-500/35 rounded-md p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-sky-300 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                {L('Reacción Herética en Turno Enemigo (Ronda', 'Heretic Reaction in the Enemy Turn (Round')} {battleRound})
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={cpRemaining < 1 || attackerState.usedStratagemThisPhase}
                onClick={() => onActivateStratagemNow('unfailingly_obdurate')}
                className="px-2.5 py-1.5 text-xs font-medium rounded bg-sky-700 hover:bg-sky-600 disabled:opacity-40 text-white cursor-pointer"
              >
                Unfailingly Obdurate (-1 FP · 1 CP)
              </button>
              <button
                type="button"
                disabled={cpRemaining < 2}
                onClick={() => onActivateStratagemNow('counter_offensive')}
                className="px-2.5 py-1.5 text-xs font-medium rounded bg-[#271315] hover:bg-[#3A1A1D] border border-white/15 disabled:opacity-40 text-slate-100 cursor-pointer"
              >
                Counter-Offensive (2 CP)
              </button>
              {battleRound >= 2 && attackerState.inReserve && (
                <button
                  type="button"
                  disabled={cpRemaining < 1}
                  onClick={() => onActivateStratagemNow('rapid_ingress')}
                  className="px-2.5 py-1.5 text-xs font-medium rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white cursor-pointer"
                >
                  Rapid Ingress Deep Strike (1 CP)
                </button>
              )}
            </div>
          </div>
        )}

        {/* Proactive PDF Stratagem Hint Banner */}
        {topSuggestion && (
          <div className="bg-red-950/20 border border-red-500/35 rounded-md px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="text-xs">
              <span className="font-semibold text-red-300 block">
                Sugerencia PDF: {topSuggestion.stratagem.name} ({topSuggestion.stratagem.cpCost} CP)
              </span>
              <span className="text-[11px] text-slate-300 leading-snug block mt-0.5">
                {topSuggestion.reason}
              </span>
            </div>
            <button
              type="button"
              disabled={!topSuggestion.canActivateNow}
              onClick={() => onActivateStratagemNow(topSuggestion.stratagem.id)}
              className="px-2.5 py-1.5 text-[11px] font-semibold rounded bg-red-600 hover:bg-red-500 disabled:bg-slate-800 disabled:text-slate-500 text-white shrink-0 cursor-pointer"
            >
              {topSuggestion.canActivateNow
                ? 'Activar'
                : topSuggestion.disabledReason ?? L('No disp.', 'N/A')}
            </button>
          </div>
        )}

        {/* NON-COMBAT PHASES: DEPLOYMENT / SCOUT / COMMAND / MOVEMENT / CHARGE */}
        {turnPhase === 'DEPLOYMENT' && (
          <div className="bg-[#160B0D] border border-amber-500/40 rounded-md p-3.5 flex flex-col gap-2.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-amber-300">
              <Compass className="w-4 h-4" />
              <span>{L('Despliegue Alternado 1 a 1 en Curso', 'Alternating 1-for-1 Deployment in Progress')}</span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              {L('Selecciona una unidad arriba del mapa táctico y haz clic dentro de tu Zona de Despliegue (lado izquierdo). Cada vez que despliegas una unidad, la', 'Select a unit above the tactical map and click inside your Deployment Zone (left side). Each time you deploy a unit, the')} <strong>{L('IA enemiga', 'enemy AI')}</strong>{' '}
              {L('colocará una unidad suya en respuesta.', 'will place one of its units in response.')}
            </p>
            <button
              type="button"
              onClick={onAutoDeployRemaining}
              className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-semibold rounded cursor-pointer"
            >
              <span>{L('Auto-Desplegar Todo y Empezar', 'Auto-Deploy All and Start')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {turnPhase === 'SCOUT' && (
          <div className="bg-[#160B0D] border border-emerald-500/35 rounded-md p-3.5 flex flex-col gap-2.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-emerald-300">
              <Compass className="w-4 h-4" />
              <span>Fase Pre-Batalla: Scouts 6" (Mark of the Hound)</span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              {L('Tu unidad portadora de', 'Your unit carrying')} <strong>Mark of the Hound</strong> {L('puede mover', 'can move')}{' '}
              <strong className="text-emerald-300">{L('hasta 6.0"', 'up to 6.0"')}</strong> {L('antes de iniciar la Ronda 1. Arrastra sus peanas dentro del halo azul en el tablero o pasa a Fase de Mando.', 'before Round 1 starts. Drag its bases inside the blue halo on the board or go to the Command Phase.')}
            </p>
            <button
              type="button"
              onClick={() => onChangeTurnPhase('COMMAND')}
              className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white font-semibold rounded cursor-pointer"
            >
              <span>{L('Continuar a Fase de Mando (Ronda 1)', 'Continue to Command Phase (Round 1)')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {turnPhase === 'COMMAND' && (
          <div className="bg-[#160B0D] border border-white/10 rounded-md p-3.5 flex flex-col gap-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-amber-300">
                <Crown className="w-4 h-4" />
                <span>{L('Fase de Mando · Ronda', 'Command Phase · Round')} {battleRound}</span>
              </div>
              <span className="font-mono-num text-slate-400">CP actual: {cpRemaining}</span>
            </div>

            {enhancementId === 'despots_claim' ? (
              <div className="bg-[#140A0B] border border-amber-500/30 rounded p-2.5 flex flex-col gap-2">
                <span className="text-slate-200 font-medium">
                  Despot&apos;s Claim (Portador:{' '}
                  {ANARCHIST_WIND_UNITS.find((u) => u.id === enhancementHolderId)?.name}):
                </span>
                <p className="text-[11px] text-slate-400">
                  {L('Tira 1D6 (+1 si estás a ≤12" de la zona enemiga). Con 5+ ganas +1 CP extra.', 'Roll 1D6 (+1 if you are within 12" of the enemy zone). On a 5+ you gain +1 extra CP.')}
                </p>
                <button
                  type="button"
                  disabled={despotsClaimRolledRound === battleRound}
                  onClick={onRollDespotsClaim}
                  className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold rounded cursor-pointer"
                >
                  <Dices className="w-3.5 h-3.5" />
                  <span>
                    {despotsClaimRolledRound === battleRound
                      ? L(`Ya tirado en Ronda ${battleRound}`, `Already rolled in Round ${battleRound}`)
                      : L('Tirar 1D6 por +1 CP', 'Roll 1D6 for +1 CP')}
                  </span>
                </button>
              </div>
            ) : (
              <p className="text-slate-300">
                {L('En Fase de Mando recibes +1 CP automático al inicio de tu turno y chequeas objetivos desde la Ronda 2.', 'In the Command Phase you get +1 CP automatically at the start of your turn and check objectives from Round 2.')}
              </p>
            )}

            {lastUtilityRollLog && (
              <div className="text-[11px] text-emerald-300 bg-emerald-950/20 border border-emerald-500/30 rounded px-2.5 py-1.5">
                {lastUtilityRollLog}
              </div>
            )}

            <button
              type="button"
              onClick={() => onChangeTurnPhase('MOVEMENT')}
              className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white font-semibold rounded cursor-pointer"
            >
              <span>{L('Pasar a Fase de Movimiento', 'Go to Movement Phase')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {turnPhase === 'MOVEMENT' && (
          <div className="bg-[#160B0D] border border-white/10 rounded-md p-3.5 flex flex-col gap-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-sky-300">
                <Footprints className="w-4 h-4" />
                <span>Movimiento: {attackerTemplate.name}</span>
              </div>
              <span className="font-mono-num text-amber-300 font-bold">
                Permitido: {movementBudget.moveLabel}
              </span>
            </div>

            {attackerState.inReserve ? (
              <div className="bg-amber-950/25 border border-amber-500/40 rounded p-3 flex flex-col gap-2">
                <span className="text-amber-200 font-semibold">
                  {L('Unidad en Reserva (Deep Strike)', 'Unit in Reserves (Deep Strike)')}
                </span>
                <p className="text-[11px] text-slate-300">
                  {battleRound >= 2
                    ? L('¡Turno 2+! Haz clic abajo y luego pulsa en el mapa a >9.0" de toda miniatura enemiga.', 'Turn 2+! Click below and then click on the map >9.0" from every enemy model.')
                    : L('Las reservas de Deep Strike solo pueden desplegar a partir del Turno 2.', 'Deep Strike reserves can only deploy from Turn 2.')}
                </p>
                <button
                  type="button"
                  disabled={battleRound < 2}
                  onClick={() => onStartDeepStrikeDeploy(attackerState.unitId)}
                  className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold rounded cursor-pointer"
                >
                  <Anchor className="w-3.5 h-3.5" />
                  <span>{L('Desplegar por Deep Strike (>9.0")', 'Deploy by Deep Strike (>9.0")')}</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={attackerState.warpchargedEnginesActive}
                  onClick={() => onRollAdvance()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-700 hover:bg-sky-600 disabled:opacity-40 text-white font-semibold rounded cursor-pointer"
                >
                  <Dices className="w-3.5 h-3.5" />
                  <span>
                    {attackerState.advanced
                      ? L(`Avanzó (+${attackerState.advanceBonusInches}")`, `Advanced (+${attackerState.advanceBonusInches}")`)
                      : `Tirar Avance (1D6${movementBudget.hasDaemonkin ? '+1' : ''})`}
                  </span>
                </button>

                {attackerState.advanced &&
                  !attackerState.warpchargedEnginesActive &&
                  movementBudget.hasTyrantsLash && (
                    <button
                      type="button"
                      onClick={() => onRollAdvance('TYRANT')}
                      className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white font-medium rounded cursor-pointer"
                    >
                      Repetir Avance (Tyrant&apos;s Lash)
                    </button>
                  )}

                {attackerState.advanced &&
                  !attackerState.warpchargedEnginesActive &&
                  cpRemaining >= 1 &&
                  !attackerState.usedStratagemThisPhase && (
                    <button
                      type="button"
                      onClick={() => onRollAdvance('CP')}
                      className="px-2.5 py-1.5 bg-[#271315] hover:bg-[#3A1A1D] border border-white/15 text-amber-300 font-medium rounded cursor-pointer"
                    >
                      Command Re-roll Avance (1 CP)
                    </button>
                  )}

                {movementBudget.canWarpchargedEngines &&
                  !attackerState.warpchargedEnginesActive && (
                    <button
                      type="button"
                      disabled={cpRemaining < 1 || attackerState.usedStratagemThisPhase}
                      onClick={() => onActivateStratagemNow('warpcharged_engines')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-semibold rounded cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>Warpcharged Engines = 20" (1 CP)</span>
                    </button>
                  )}

                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#140A0B] border border-white/10 rounded cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={attackerState.fellBack}
                    onChange={(e) =>
                      onUpdateUnitFlag(attackerState.unitId, {
                        fellBack: e.target.checked,
                      })
                    }
                    className="accent-red-600"
                  />
                  <span>Hizo Fall Back</span>
                </label>
              </div>
            )}

            {lastUtilityRollLog && (
              <div className="text-[11px] text-sky-300 bg-sky-950/25 border border-sky-500/30 rounded px-2.5 py-1.5">
                {lastUtilityRollLog}
              </div>
            )}

            <button
              type="button"
              onClick={() => onChangeTurnPhase('SHOOTING')}
              className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white font-semibold rounded cursor-pointer"
            >
              <span>{L('Pasar a Fase de Disparo', 'Go to Shooting Phase')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {turnPhase === 'CHARGE' && (
          <div className="bg-[#160B0D] border border-white/10 rounded-md p-3.5 flex flex-col gap-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-amber-300">
                <Swords className="w-4 h-4" />
                <span>{L('Fase de Carga:', 'Charge Phase:')} {attackerTemplate.name}</span>
              </div>
              <span className="font-mono-num text-amber-300 font-bold">
                {L('Dist. objetivo:', 'Target dist.:')} {distanceInches.toFixed(1)}" (Necesitas ≥{' '}
                {Math.max(2, Math.ceil(distanceInches - 2))}+)
              </span>
            </div>

            {attackerState.advanced && !attackerState.reaversHasteActive ? (
              <div className="bg-amber-950/25 border border-amber-500/40 rounded p-2.5 text-amber-200 flex flex-col gap-2">
                <span>
                  {L('Esta unidad Avanzó este turno y no puede Cargar salvo usando', 'This unit Advanced this turn and cannot Charge unless it uses')}{' '}
                  <strong>Reavers&apos; Haste (1 CP)</strong>.
                </span>
                <button
                  type="button"
                  disabled={cpRemaining < 1 || attackerState.usedStratagemThisPhase}
                  onClick={() => onActivateStratagemNow('reavers_haste')}
                  className="self-start px-3 py-1.5 bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-semibold rounded cursor-pointer"
                >
                  Activar Reavers&apos; Haste (1 CP)
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onRollCharge(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white font-semibold rounded cursor-pointer"
                >
                  <Dices className="w-3.5 h-3.5" />
                  <span>
                    {attackerState.chargeRollTotal > 0
                      ? L(`Carga Actual: ${attackerState.chargeRollTotal}"`, `Current Charge: ${attackerState.chargeRollTotal}"`)
                      : L(`Tirar Carga (2D6${movementBudget.hasDaemonkin ? '+1 Daemonkin' : ''}${attackerState.reaversHasteActive && targetOnObjective ? '+1 Obj' : ''})`, `Roll Charge (2D6${movementBudget.hasDaemonkin ? '+1 Daemonkin' : ''}${attackerState.reaversHasteActive && targetOnObjective ? '+1 Obj' : ''})`)}
                  </span>
                </button>

                {attackerState.chargeRollTotal > 0 &&
                  cpRemaining >= 1 &&
                  !attackerState.usedStratagemThisPhase && (
                    <button
                      type="button"
                      onClick={() => onRollCharge(true)}
                      className="px-2.5 py-1.5 bg-[#271315] hover:bg-[#3A1A1D] border border-white/15 text-amber-300 font-medium rounded cursor-pointer"
                    >
                      Command Re-roll 2D6 (1 CP)
                    </button>
                  )}

                {!attackerState.reaversHasteActive && (
                  <button
                    type="button"
                    disabled={cpRemaining < 1 || attackerState.usedStratagemThisPhase}
                    onClick={() => onActivateStratagemNow('reavers_haste')}
                    className="px-2.5 py-1.5 bg-[#271315] hover:bg-[#3A1A1D] border border-amber-500/40 text-amber-200 font-medium rounded cursor-pointer disabled:opacity-40"
                  >
                    {L('Reavers\' Haste (+1 Carga vs Obj · 1 CP)', 'Reavers\' Haste (+1 Charge vs Obj · 1 CP)')}
                  </button>
                )}
              </div>
            )}

            {attackerState.chargeRollTotal > 0 && (
              <p className="text-[11px] text-emerald-300">
                {L('Arrastra las peanas en el tablero dentro del halo azul de', 'Drag the bases on the board inside the blue halo of')}{' '}
                <strong>{attackerState.chargeRollTotal}"</strong> {L('hasta ≤2.0" del enemigo.', 'to within 2.0" of the enemy.')}
              </p>
            )}

            {lastUtilityRollLog && (
              <div className="text-[11px] text-amber-200 bg-amber-950/20 border border-amber-500/30 rounded px-2.5 py-1.5">
                {lastUtilityRollLog}
              </div>
            )}

            <button
              type="button"
              onClick={() => onChangeTurnPhase('FIGHT')}
              className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white font-semibold rounded cursor-pointer"
            >
              <span>{L('Pasar a Fase de Combate (CaC)', 'Go to Fight Phase (Melee)')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* COMBAT PHASE OPTIONS (SHOOTING or FIGHT) */}
        {isCombatResolutionPhase && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {combatPhase === 'FIGHT' && (
                  <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={attackerState.charged}
                      onChange={(e) =>
                        onUpdateUnitFlag(attackerState.unitId, {
                          charged: e.target.checked,
                        })
                      }
                      className="accent-red-600 rounded"
                    />
                    <span>{L('Cargó este turno ([LANCE])', 'Charged this turn ([LANCE])')}</span>
                  </label>
                )}
                {combatPhase === 'SHOOTING' && (
                  <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={attackerState.movedInches <= 3}
                      onChange={(e) =>
                        onUpdateUnitFlag(attackerState.unitId, {
                          movedInches: e.target.checked
                            ? 2
                            : attackerTemplate.stats.movement,
                        })
                      }
                      className="accent-red-600 rounded"
                    />
                    <span>{L('Movió ≤3" ([HEAVY])', 'Moved ≤3" ([HEAVY])')}</span>
                  </label>
                )}
              </div>

              {attackerTemplate.id === 'possessed' && combatPhase === 'FIGHT' && (
                <span
                  className={`text-[11px] font-medium ${
                    attackerState.unholyBloodshedUsed ? 'text-slate-500' : 'text-amber-300'
                  }`}
                >
                  {attackerState.unholyBloodshedUsed
                    ? L('Unholy Bloodshed ya usada', 'Unholy Bloodshed already used')
                    : L('Unholy Bloodshed lista ([DEVASTATING] con Pacto)', 'Unholy Bloodshed ready ([DEVASTATING] with Pact)')}
                </span>
              )}
            </div>

            {/* Active Equipped Wargear Summary Strip */}
            {(() => {
              const allActiveForUnit = [
                ...resolveUnitConfiguredWeapons(attackerTemplate, attackerState),
                ...(attachedLeaderTemplate
                  ? resolveUnitConfiguredWeapons(attachedLeaderTemplate, attachedLeaderState)
                  : []),
              ].filter((w) => (combatPhase === 'FIGHT' ? w.type === 'MELEE' : w.type === 'RANGED'));

              return (
                <div className="bg-[#140A0B] border border-white/10 rounded-md px-3 py-2 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-400 font-medium">
                      Armamento Equipado ({combatPhase === 'FIGHT' ? 'CaC' : 'Disparo'}):
                    </span>
                    {onOpenArmyLoadouts && (
                      <button
                        type="button"
                        onClick={onOpenArmyLoadouts}
                        className="text-amber-300 hover:text-amber-200 underline cursor-pointer"
                      >
                        Editar equipo
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {allActiveForUnit.length === 0 ? (
                      <span className="text-[11px] text-slate-500">
                        {L('Sin armas de', 'No weapons of type')} {combatPhase === 'FIGHT' ? 'CaC' : 'disparo'} equipadas.
                      </span>
                    ) : (
                      allActiveForUnit.map((w) => (
                        <span
                          key={`chip_${w.id}`}
                          className="px-2 py-0.5 rounded bg-[#1C0E10] border border-white/10 text-[11px] text-slate-200 font-mono-num"
                        >
                          {w.name}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Unit-Specific Controls */}
            {attackerTemplate.id === 'lord_discordant' && (() => {
              const ldCfg = getEffectiveLoadout('lord_discordant', attackerState);
              return (
                <div className="flex flex-col gap-2 bg-[#160B0D] border border-white/10 rounded-md px-3 py-2">
                  {combatPhase === 'SHOOTING' && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-300">{L('Arma Principal:', 'Main Weapon:')}</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout('lord_discordant', {
                              ldPrimary: 'helstalker_autocannon',
                            })
                          }
                          className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                            ldCfg.ldPrimary !== 'baleflamer'
                              ? 'bg-red-600 text-white'
                              : 'bg-[#271315] text-slate-300'
                          }`}
                        >
                          Autocannon 48"
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout('lord_discordant', {
                              ldPrimary: 'baleflamer',
                            })
                          }
                          className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                            ldCfg.ldPrimary === 'baleflamer'
                              ? 'bg-red-600 text-white'
                              : 'bg-[#271315] text-slate-300'
                          }`}
                        >
                          Baleflamer Torrent
                        </button>
                        {targetIsVehicle && (
                          <button
                            type="button"
                            onClick={() => onToggleSpiritThief(targetTemplate.id)}
                            className={`px-2.5 py-1 text-xs rounded border cursor-pointer ${
                              enemyRuntime.spiritThiefMarked
                                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                : 'border-white/10 bg-[#271315] text-slate-300'
                            }`}
                          >
                            {L('Spirit Thief (Rep. 1s Herir)', 'Spirit Thief (Re-roll 1s to Wound)')}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-300">{L('Arma Opcional PDF:', 'Optional PDF Weapon:')}</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateUnitLoadout('lord_discordant', {
                            ldSecondary: 'magma_cutter',
                          })
                        }
                        className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                          ldCfg.ldSecondary !== 'techno_virus_injector'
                            ? 'bg-red-600 text-white'
                            : 'bg-[#271315] text-slate-300'
                        }`}
                      >
                        Magma cutter (6" Melta 2)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateUnitLoadout('lord_discordant', {
                            ldSecondary: 'techno_virus_injector',
                          })
                        }
                        className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                          ldCfg.ldSecondary === 'techno_virus_injector'
                            ? 'bg-red-600 text-white'
                            : 'bg-[#271315] text-slate-300'
                        }`}
                      >
                        Techno-virus injector (CaC Anti-Veh 2+)
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {attackerTemplate.id === 'obliterators' && combatPhase === 'SHOOTING' && (
              <div className="flex flex-col gap-2 bg-[#160B0D] border border-white/10 rounded-md px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-300">Perfil Fleshmetal:</span>
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        ['focused_warp', 'Focused (F12 Melta 2)'],
                        ['warp_hail', 'Warp Hail (F8 Sust.)'],
                        ['warp_rupture', 'Warp Rupture (Torrent)'],
                      ] as const
                    ).map(([key, lbl]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          onUpdateUnitFlag('obliterators', { obliteratorProfile: key })
                        }
                        className={`px-2 py-1 text-xs rounded cursor-pointer ${
                          attackerState.obliteratorProfile === key
                            ? 'bg-red-600 text-white'
                            : 'bg-[#271315] text-slate-300'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs text-amber-300 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={attackerState.warpArtilleryUsed}
                    checked={attackerState.warpArtilleryActiveThisPhase}
                    onChange={(e) =>
                      onUpdateUnitFlag('obliterators', {
                        warpArtilleryActiveThisPhase: e.target.checked,
                      })
                    }
                    className="accent-red-600"
                  />
                  <span>
                    Warp-spawned Artillery (1/batalla): [INDIRECT FIRE] ignorando muros
                  </span>
                </label>
              </div>
            )}

            {attackerTemplate.id === 'legionaries' && combatPhase === 'SHOOTING' && (() => {
              const legCfg = getEffectiveLoadout('legionaries', attackerState);
              const hasPlasma =
                legCfg.legChampionRanged === 'plasma_pistol' ||
                legCfg.legIconBearerGear === 'plasma_chainsword' ||
                legCfg.legSpecialSlot === 'plasma_gun';
              const hasMissile = legCfg.legSpecialSlot === 'missile_launcher';
              if (!hasPlasma && !hasMissile) return null;

              return (
                <div className="flex flex-col gap-2 bg-[#160B0D] border border-white/10 rounded-md px-3 py-2">
                  {hasPlasma && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-300">Modo Plasma Legionarios:</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout('legionaries', {
                              legPlasmaMode: 'standard',
                            })
                          }
                          className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                            legCfg.legPlasmaMode === 'standard'
                              ? 'bg-red-600 text-white'
                              : 'bg-[#271315] text-slate-300'
                          }`}
                        >
                          {L('Estándar (F7 D1)', 'Standard (S7 D1)')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout('legionaries', {
                              legPlasmaMode: 'supercharge',
                            })
                          }
                          className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                            legCfg.legPlasmaMode !== 'standard'
                              ? 'bg-red-600 text-white'
                              : 'bg-[#271315] text-slate-300'
                          }`}
                        >
                          Sobrecarga (F8 D2 Haz.)
                        </button>
                      </div>
                    </div>
                  )}

                  {hasMissile && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-300">Lanzamisiles:</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout('legionaries', {
                              legMissileMode: 'krak',
                            })
                          }
                          className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                            legCfg.legMissileMode !== 'frag'
                              ? 'bg-red-600 text-white'
                              : 'bg-[#271315] text-slate-300'
                          }`}
                        >
                          Krak (F9 D6)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout('legionaries', {
                              legMissileMode: 'frag',
                            })
                          }
                          className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                            legCfg.legMissileMode === 'frag'
                              ? 'bg-red-600 text-white'
                              : 'bg-[#271315] text-slate-300'
                          }`}
                        >
                          Frag (D6 Blast)
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {attackerTemplate.id === 'havocs' && combatPhase === 'SHOOTING' && (() => {
              const havCfg = getEffectiveLoadout('havocs', attackerState);
              const hasChampPlasma = havCfg.havocChampRanged === 'plasma_gun';
              const hasMissile = havCfg.havocHeavySlots?.includes('havoc_missile_launcher');
              if (!hasChampPlasma && !hasMissile) return null;

              return (
                <div className="flex flex-col gap-2 bg-[#160B0D] border border-white/10 rounded-md px-3 py-2">
                  {hasChampPlasma && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-300">{L('Plasma gun Campeón:', 'Champion\'s plasma gun:')}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout('havocs', {
                              havocPlasmaMode: 'standard',
                            })
                          }
                          className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                            havCfg.havocPlasmaMode === 'standard'
                              ? 'bg-red-600 text-white'
                              : 'bg-[#271315] text-slate-300'
                          }`}
                        >
                          {L('Estándar (F7 D1)', 'Standard (S7 D1)')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout('havocs', {
                              havocPlasmaMode: 'supercharge',
                            })
                          }
                          className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                            havCfg.havocPlasmaMode !== 'standard'
                              ? 'bg-red-600 text-white'
                              : 'bg-[#271315] text-slate-300'
                          }`}
                        >
                          Sobrecarga (F8 D2 Haz.)
                        </button>
                      </div>
                    </div>
                  )}

                  {hasMissile && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-300">Havoc Missile Launcher:</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout('havocs', {
                              havocMissileMode: 'krak',
                            })
                          }
                          className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                            havCfg.havocMissileMode !== 'frag'
                              ? 'bg-red-600 text-white'
                              : 'bg-[#271315] text-slate-300'
                          }`}
                        >
                          Krak (F9 D6)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout('havocs', {
                              havocMissileMode: 'frag',
                            })
                          }
                          className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                            havCfg.havocMissileMode === 'frag'
                              ? 'bg-red-600 text-white'
                              : 'bg-[#271315] text-slate-300'
                          }`}
                        >
                          Frag (D6 Blast)
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {(attackerTemplate.id === 'master_of_possession' ||
              attachedLeaderTemplate?.id === 'master_of_possession') && (() => {
              const mopState =
                attackerTemplate.id === 'master_of_possession'
                  ? attackerState
                  : attachedLeaderState;
              const mopCfg = getEffectiveLoadout('master_of_possession', mopState);

              return (
                <div className="flex flex-col gap-2 bg-[#160B0D] border border-white/10 rounded-md px-3 py-2">
                  {combatPhase === 'SHOOTING' && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-300">
                        Rite of Possession (MoP):
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout('master_of_possession', {
                              mopRiteMode: 'witchfire',
                            })
                          }
                          className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                            mopCfg.mopRiteMode === 'witchfire'
                              ? 'bg-red-600 text-white'
                              : 'bg-[#271315] text-slate-300'
                          }`}
                        >
                          Witchfire (F4 D2)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout('master_of_possession', {
                              mopRiteMode: 'focused',
                            })
                          }
                          className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                            mopCfg.mopRiteMode !== 'witchfire'
                              ? 'bg-red-600 text-white'
                              : 'bg-[#271315] text-slate-300'
                          }`}
                        >
                          Focused (F6 D3 Haz.)
                        </button>
                      </div>
                    </div>
                  )}

                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mopState?.sacrificialDaggerActive ?? false}
                      onChange={(e) =>
                        onUpdateUnitFlag('master_of_possession', {
                          sacrificialDaggerActive: e.target.checked,
                        })
                      }
                      className="accent-red-600"
                    />
                    <span>{L('Sacrificial Dagger (+1 Impactar/+1 Herir Psíquico por 1 MW)', 'Sacrificial Dagger (+1 Hit/+1 Wound Psychic for 1 MW)')}</span>
                  </label>
                </div>
              );
            })()}

            {/* Dark Pact & Stratagem */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-xs text-slate-400">Pacto Oscuro (L6+)</span>
                <div className="grid grid-cols-3 gap-1 bg-[#140A0B] p-0.5 rounded-md border border-white/10">
                  {(
                    [
                      ['NONE', 'Ninguno'],
                      ['LETHAL_HITS', 'Lethal'],
                      ['SUSTAINED_HITS_1', 'Sustained'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      disabled={combat !== null && currentStep !== 'DAMAGE_APPLIED'}
                      onClick={() => onChangeDarkPact(val)}
                      className={`py-1.5 text-xs font-medium rounded cursor-pointer transition-colors ${
                        darkPact === val
                          ? 'bg-red-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs text-slate-400">{L('Estratagema (Máx. 1/fase)', 'Stratagem (Max. 1/phase)')}</span>
                <select
                  value={selectedStratagemId ?? ''}
                  disabled={
                    attackerState.usedStratagemThisPhase ||
                    (combat !== null && currentStep !== 'DAMAGE_APPLIED')
                  }
                  onChange={(e) => onSelectStratagem(e.target.value || null)}
                  className="bg-[#140A0B] border border-white/15 rounded-md px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-red-500 disabled:opacity-50"
                >
                  <option value="">{L('Ninguna (0 CP)', 'None (0 CP)')}</option>
                  {availableCombatStratagems.map((st) => (
                    <option
                      key={st.id}
                      value={st.id}
                      disabled={cpRemaining < st.cpCost}
                    >
                      {st.name} ({st.cpCost} CP)
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </>
        )}
      </div>

      {/* Expected Calculation + Combat Resolution (when in SHOOTING or FIGHT) */}
      {isCombatResolutionPhase && (
        <>
          <div className="px-4 py-3 bg-[#160B0D] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs text-slate-400 block">
                {L('Cálculo Rápido Esperado (', 'Quick Expected Calculation (')}{inRangeWeapons.length} {L('armas en rango)', 'weapons in range)')}
              </span>
              <div className="flex items-baseline gap-3 mt-0.5 font-mono-num">
                <span className="text-base font-bold text-slate-100">
                  {expectedWounds.toFixed(1)} heridas medias
                </span>
                <span className="text-xs text-amber-300">
                  ~{expectedKills.toFixed(1)} peanas abatidas
                </span>
              </div>
            </div>

            <div className="text-right text-xs text-slate-400 font-mono-num">
              <div>
                Dist: {distanceInches.toFixed(1)}" ·{' '}
                {combatPhase === 'FIGHT'
                  ? distanceInches <= ENGAGEMENT_RANGE_INCHES
                    ? L('En rango 2"', 'In range 2"')
                    : L('Fuera de 2"', 'Beyond 2"')
                  : L(`${inRangeWeapons.length}/${weaponEntries.length} en alcance`, `${inRangeWeapons.length}/${weaponEntries.length} in range`)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {targetOnObjective ? L('+1 FP Objetivo', '+1 AP Objective') : L('Sin +1 FP', 'No +1 AP')}
                {' · '}
                {targetInCover ? L('Cobertura -1 Hit', 'Cover -1 Hit') : L('Sin cobertura', 'No cover')}
              </div>
            </div>
          </div>

          <div className="p-4 flex flex-col gap-4">
            <div className="grid grid-cols-4 gap-1.5">
              {STEP_LABELS.map((s) => {
                const active = currentStep === s.key;
                const passed =
                  (currentStep === 'HIT_ROLLS' && s.key === 'DARK_PACT') ||
                  (currentStep === 'WOUND_ROLLS' &&
                    (s.key === 'DARK_PACT' || s.key === 'HIT_ROLLS')) ||
                  (currentStep === 'DAMAGE_APPLIED' && s.key !== 'DAMAGE_APPLIED');
                return (
                  <div
                    key={s.key}
                    className={`text-center py-1.5 px-1 rounded text-[11px] font-medium border ${
                      active
                        ? 'border-red-500 bg-red-600/20 text-red-200'
                        : passed
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                          : 'border-white/10 bg-[#140A0B] text-slate-400'
                    }`}
                  >
                    {s.label}
                  </div>
                );
              })}
            </div>

            {!targetAlive && (
              <div className="px-3 py-2 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-200">
                {L('Todas las peanas de esta unidad enemiga han sido eliminadas.', 'All the bases of this enemy unit have been destroyed.')}
              </div>
            )}

            {targetAlive && inRangeWeapons.length === 0 && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-amber-500/40 bg-amber-500/10 text-xs text-amber-200">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>
                  {attackerState.inReserve
                    ? L('Esta unidad está en Reserva (Deep Strike). Despliégala en Movimiento desde Ronda 2.', 'This unit is in Reserves (Deep Strike). Deploy it in the Movement phase from Round 2.')
                    : combatPhase === 'FIGHT'
                      ? L('Unidad a más de 2.0". Arrástrala dentro del anillo rojo de Zona de Amenaza (2") para combatir.', 'Unit more than 2.0" away. Drag it inside the red Engagement Range ring (2") to fight.')
                      : attackerState.fellBack
                        ? L('La unidad se Retiró (Fall Back) este turno y no puede disparar (requiere Tyrant\'s Lash).', 'The unit Fell Back this turn and cannot shoot (requires Tyrant\'s Lash).')
                        : L('Ningún arma está dentro de su alcance o estás trabado a ≤2" sin armas Close-Quarters.', 'No weapon is within range, or you are engaged within 2" without Close-Quarters weapons.')}
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {(!combat || currentStep === 'DAMAGE_APPLIED') && (
                <>
                  <button
                    type="button"
                    disabled={!targetAlive || inRangeWeapons.length === 0}
                    onClick={onStepStartOrDarkPact}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-500 disabled:bg-slate-700 disabled:text-slate-400 text-white text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Dices className="w-4 h-4" />
                    <span>
                      {currentStep === 'DAMAGE_APPLIED'
                        ? L('Nueva Secuencia: Paso 1 (Pacto)', 'New Sequence: Step 1 (Pact)')
                        : 'Paso 1: Tirar Pacto Oscuro'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!targetAlive || inRangeWeapons.length === 0}
                    onClick={onQuickResolveAll}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#271315] hover:bg-[#3A1A1D] disabled:opacity-40 border border-white/10 text-slate-200 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    <span>{L('Tirada Completa', 'Full Roll')}</span>
                  </button>
                </>
              )}

              {combat && currentStep === 'DARK_PACT' && (
                <button
                  type="button"
                  onClick={onStepRollHits}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Dices className="w-4 h-4" />
                  <span>{L('Paso 2: Tirar para Impactar', 'Step 2: Roll to Hit')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              {combat && currentStep === 'HIT_ROLLS' && (
                <button
                  type="button"
                  onClick={onStepRollWounds}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Dices className="w-4 h-4" />
                  <span>
                    {L('Paso 3: Tirar para Herir (', 'Step 3: Roll to Wound (')}{combat.hitRolls.filter((h) => h.isSuccess).length} impactos)
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              {combat && currentStep === 'WOUND_ROLLS' && (
                <button
                  type="button"
                  onClick={onStepRollSavesAndDamage}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Dices className="w-4 h-4" />
                  <span>
                    {L('Paso 4: Salvaciones y Daño (', 'Step 4: Saves and Damage (')}{combat.woundRolls.filter((w) => w.isSuccess).length} heridas)
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              {combat && currentStep !== 'DAMAGE_APPLIED' && (
                <button
                  type="button"
                  onClick={onResetCombat}
                  className="p-2.5 rounded-md bg-[#271315] hover:bg-[#3A1A1D] border border-white/10 text-slate-300 cursor-pointer"
                  title="Cancelar secuencia actual"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Post-Combat Opportunistic Raiders Shortcut */}
            {combatPhase === 'FIGHT' &&
              currentStep === 'DAMAGE_APPLIED' &&
              !attackerState.opportunisticRaidersActive && (
                <button
                  type="button"
                  disabled={cpRemaining < 1 || attackerState.usedStratagemThisPhase}
                  onClick={() => onActivateStratagemNow('opportunistic_raiders')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#271315] hover:bg-[#3A1A1D] border border-amber-500/40 disabled:opacity-40 text-amber-200 text-xs font-medium rounded-md cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  <span>
                    {L('Fin Combate: Opportunistic Raiders (Mover', 'End of Fight: Opportunistic Raiders (Move')}{' '}
                    {attackerTemplate.keywords.includes('MOUNTED') ? '12"' : '6"'} · 1 CP)
                  </span>
                </button>
              )}

            {/* Live Dice Tray + Explanatory Rule Cards */}
            {combat && (
              <div className="flex flex-col gap-3 bg-[#140A0B] border border-white/10 rounded-md p-3.5">
                {combat.darkPact !== 'NONE' && combat.darkPactRoll && (
                  <div className="flex items-center justify-between text-xs pb-2 border-b border-white/10">
                    <span className="text-slate-300">
                      Pacto Oscuro ({combat.darkPact === 'LETHAL_HITS' ? 'Lethal Hits' : 'Sustained Hits 1'})
                    </span>
                    <span
                      className={`font-mono-num font-semibold ${
                        combat.darkPactPassed ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      2D6: [{combat.darkPactRoll[0]} + {combat.darkPactRoll[1]}] ={' '}
                      {combat.darkPactRoll[0] + combat.darkPactRoll[1]}{' '}
                      {combat.darkPactPassed
                        ? '· Superado'
                        : `· Fallado (${combat.darkPactMortalWounds} MW)`}
                    </span>
                  </div>
                )}

                {combat.hitRolls.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-300 font-medium">
                        Impactos ({combat.hitRolls.filter((h) => h.isSuccess).length}/{combat.hitRolls.length})
                      </span>
                      {canUseCommandReroll && currentStep === 'HIT_ROLLS' && (
                        <span className="text-[11px] text-amber-300">
                          {L('Clic en dado fallido: Command Re-roll (1 CP)', 'Click a failed die: Command Re-roll (1 CP)')}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {combat.hitRolls.map((die) => (
                        <DieChip
                          key={die.id}
                          die={die}
                          canReroll={canUseCommandReroll && currentStep === 'HIT_ROLLS'}
                          onReroll={() => onRerollDie(die.id, 'HIT')}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {combat.woundRolls.length > 0 && (
                  <div className="pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-300 font-medium">
                        Heridas ({combat.woundRolls.filter((w) => w.isSuccess).length}/{combat.woundRolls.length})
                        {combat.woundRolls.some((w) => w.isDevastating) && (
                          <span className="ml-1.5 text-amber-300 font-mono-num">
                            · {combat.woundRolls.filter((w) => w.isDevastating).length} Devastadoras
                          </span>
                        )}
                      </span>
                      {canUseCommandReroll && currentStep === 'WOUND_ROLLS' && (
                        <span className="text-[11px] text-amber-300">
                          {L('Clic en dado fallido: Command Re-roll (1 CP)', 'Click a failed die: Command Re-roll (1 CP)')}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {combat.woundRolls.map((die) => (
                        <DieChip
                          key={die.id}
                          die={die}
                          canReroll={canUseCommandReroll && currentStep === 'WOUND_ROLLS'}
                          onReroll={() => onRerollDie(die.id, 'WOUND')}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {combat.saveRolls.length > 0 && (
                  <div className="pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-300 font-medium">
                        {L('Salvaciones Enemigas (', 'Enemy Saves (')}{combat.saveRolls.filter((s) => s.isSuccess).length} salvadas ·{' '}
                        {combat.saveRolls.filter((s) => !s.isSuccess).length} entran)
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {combat.saveRolls.map((die) => (
                        <DieChip
                          key={die.id}
                          die={die}
                          canReroll={false}
                          onReroll={() => {}}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {currentStep === 'DAMAGE_APPLIED' && (
                  <div className="pt-2.5 border-t border-white/10 flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-emerald-300 text-sm font-semibold">
                        <CheckCircle2 className="w-4 h-4" />
                        <span className="font-mono-num">
                          {combat.totalWoundsLost} Heridas reales · {combat.modelsDestroyed} Peanas abatidas
                        </span>
                      </div>
                      <span className="text-xs font-mono-num text-slate-400">
                        vs Media ({combat.expectedWounds.toFixed(1)} H):{' '}
                        <strong
                          className={
                            combat.totalWoundsLost >= combat.expectedWounds
                              ? 'text-emerald-400'
                              : 'text-amber-400'
                          }
                        >
                          {combat.totalWoundsLost >= combat.expectedWounds ? '+' : ''}
                          {(combat.totalWoundsLost - combat.expectedWounds).toFixed(1)}
                        </strong>
                      </span>
                    </div>

                    {combat.trophyTakerCpGained && (
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300 bg-amber-950/30 border border-amber-500/40 rounded px-2.5 py-1.5">
                        <Sparkles className="w-4 h-4" />
                        <span>{L('Trophy Taker (MoE): +1 CP obtenido por ejecutar al PERSONAJE enemigo.', 'Trophy Taker (MoE): +1 CP gained for executing the enemy CHARACTER.')}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Contextual PDF Explanatory Notes for this Roll */}
                {activeStepExplanations.length > 0 && (
                  <div className="pt-2 border-t border-white/10 flex flex-col gap-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-300">
                      <Info className="w-3.5 h-3.5" />
                      <span>{L('Reglas PDF aplicadas en esta tirada:', 'PDF rules applied to this roll:')}</span>
                    </div>
                    {activeStepExplanations.slice(0, 3).map((note, idx) => (
                      <div
                        key={`stepnote_${idx}`}
                        className="text-[11px] bg-[#1C0E10] border border-white/10 rounded px-2.5 py-1.5 text-slate-300"
                      >
                        <strong className="text-slate-100">{note.title}</strong>{' '}
                        <span className="text-slate-400">({note.source}):</span> {note.effect}
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-white/10 max-h-28 overflow-y-auto flex flex-col gap-1">
                  {combat.logLines.map((line, i) => (
                    <p key={i} className="text-[11px] text-slate-400 leading-relaxed">
                      {line}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {/* Enemy Fight-Back Panel in Player's FIGHT Phase */}
            {combatPhase === 'FIGHT' && (canEnemyFightBack || enemyFightBack) && (
              <div className="bg-[#160B0D] border border-sky-500/45 rounded-md p-3.5 flex flex-col gap-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-sky-300">
                    <Swords className="w-4 h-4" />
                    <span>{L('Contraataque Enemigo en CaC (11ª Ed.)', 'Enemy Melee Counter-attack (11th Ed.)')}</span>
                  </div>
                  {canEnemyFightBack && (
                    <span className="text-[11px] text-amber-300 font-medium">
                      {L('Supervivientes a ≤2.0" devuelven el golpe', 'Survivors within 2.0" strike back')}
                    </span>
                  )}
                </div>

                {canEnemyFightBack && (
                  <div className="flex flex-col gap-2">
                    <p className="text-slate-300 leading-relaxed">
                      <strong>{targetTemplate.name}</strong> {L('sigue con peanas vivas dentro de la Zona de Amenaza y debe responder en cuerpo a cuerpo contra', 'still has live bases within Engagement Range and must strike back in melee against')}{' '}
                      <strong>{attackerTemplate.name}</strong>.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {!attackerState.unfailinglyObdurateActive && (
                        <button
                          type="button"
                          disabled={cpRemaining < 1 || attackerState.usedStratagemThisPhase}
                          onClick={() => onActivateStratagemNow('unfailingly_obdurate')}
                          className="px-2.5 py-1.5 bg-[#271315] hover:bg-[#3A1A1D] border border-sky-500/40 disabled:opacity-40 text-sky-200 font-medium rounded cursor-pointer"
                        >
                          Activar Unfailingly Obdurate (-1 FP · 1 CP)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onTriggerEnemyFightBack}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold rounded cursor-pointer"
                      >
                        <Dices className="w-3.5 h-3.5" />
                        <span>{L('Resolver Contraataque de', 'Resolve Counter-attack by')} {targetTemplate.name}</span>
                      </button>
                    </div>
                  </div>
                )}

                {enemyFightBack && (
                  <div className="flex flex-col gap-2.5 bg-[#140A0B] border border-white/10 rounded p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-100">
                        {enemyFightBack.enemyName} → {enemyFightBack.targetFriendlyName}
                      </span>
                      <span className="font-mono-num text-red-300 font-bold">
                        {enemyFightBack.totalWoundsInflicted} {L('daño ·', 'damage ·')}{' '}
                        {enemyFightBack.friendlyModelsDestroyed} baja(s)
                      </span>
                    </div>

                    {enemyFightBack.hitRolls.length > 0 && (
                      <div>
                        <span className="text-[11px] text-slate-400 block mb-1">
                          {L('Impactos Enemigos (', 'Enemy Hits (')}{enemyFightBack.hitRolls.filter((h) => h.isSuccess).length}/
                          {enemyFightBack.hitRolls.length})
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {enemyFightBack.hitRolls.map((die) => (
                            <DieChip key={die.id} die={die} canReroll={false} onReroll={() => {}} />
                          ))}
                        </div>
                      </div>
                    )}

                    {enemyFightBack.woundRolls.length > 0 && (
                      <div>
                        <span className="text-[11px] text-slate-400 block mb-1">
                          {L('Heridas Enemigas (', 'Enemy Wounds (')}{enemyFightBack.woundRolls.filter((w) => w.isSuccess).length}/
                          {enemyFightBack.woundRolls.length})
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {enemyFightBack.woundRolls.map((die) => (
                            <DieChip key={die.id} die={die} canReroll={false} onReroll={() => {}} />
                          ))}
                        </div>
                      </div>
                    )}

                    {enemyFightBack.saveRolls.length > 0 && (
                      <div>
                        <span className="text-[11px] text-slate-400 block mb-1">
                          {L('Tus Salvaciones (', 'Your Saves (')}{enemyFightBack.saveRolls.filter((s) => s.isSuccess).length}{' '}
                          salvadas · {enemyFightBack.saveRolls.filter((s) => !s.isSuccess).length} entran
                          {enemyFightBack.unfailinglyObdurateApplied ? ' · Obdurate -1 FP' : ''})
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {enemyFightBack.saveRolls.map((die) => (
                            <DieChip key={die.id} die={die} canReroll={false} onReroll={() => {}} />
                          ))}
                        </div>
                      </div>
                    )}

                    <p className="text-[11px] text-slate-300">{enemyFightBack.summaryLine}</p>
                  </div>
                )}
              </div>
            )}

            {/* Next Phase / End Player Turn Shortcut */}
            {combatPhase === 'SHOOTING' && (
              <button
                type="button"
                onClick={() => onChangeTurnPhase('CHARGE')}
                className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#271315] hover:bg-[#3A1A1D] border border-white/15 text-slate-200 text-xs font-medium rounded cursor-pointer"
              >
                <span>{L('Pasar a Fase de Carga', 'Go to Charge Phase')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {combatPhase === 'FIGHT' && activeTurnSide === 'ANARCHIST_WIND' && (
              <button
                type="button"
                onClick={onPassToEnemyTurn}
                className="self-start inline-flex items-center gap-1.5 px-3.5 py-2 bg-sky-700 hover:bg-sky-600 text-white text-xs font-semibold rounded cursor-pointer"
              >
                <span>{L('Fin de Combate: Ejecutar Turno IA Enemiga (R', 'End of Fight: Run Enemy AI Turn (R')}{battleRound})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
