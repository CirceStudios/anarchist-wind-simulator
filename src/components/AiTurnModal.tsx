import React from 'react';
import {
  Anchor,
  ArrowRight,
  Bot,
  Crosshair,
  Flame,
  Footprints,
  Pause,
  Play,
  Shield,
  Swords,
} from 'lucide-react';
import { ANARCHIST_WIND_UNITS } from '../data/anarchistWindArmy';
import {
  AiTurnPhaseStep,
  EnemyAttackResolution,
  FriendlyBoardUnitState,
} from '../types/warhammer';
import { L } from '../i18n';

interface AiTurnModalProps {
  isOpen: boolean;
  battleRound: number;
  aiStep: AiTurnPhaseStep;
  aiLogs: string[];
  aiAttacks: EnemyAttackResolution[];
  cpRemaining: number;
  enemyCp: number;
  friendlyStates: FriendlyBoardUnitState[];
  selectedAttackerId: string;
  isAutoPlayingAi: boolean;
  onToggleAutoPlayAi: () => void;
  onActivateObdurateForUnit: (unitId: string) => void;
  onTriggerRapidIngress: (unitId: string) => void;
  onNextAiStep: () => void;
  onFinishAiTurn: () => void;
}

export const AiTurnModal: React.FC<AiTurnModalProps> = ({
  isOpen,
  battleRound,
  aiStep,
  aiLogs,
  aiAttacks,
  cpRemaining,
  enemyCp,
  friendlyStates,
  isAutoPlayingAi,
  onToggleAutoPlayAi,
  onActivateObdurateForUnit,
  onTriggerRapidIngress,
  onNextAiStep,
  onFinishAiTurn,
}) => {
  if (!isOpen) return null;

  const stepOrder: Array<{ key: AiTurnPhaseStep; label: string }> = [
    { key: 'AI_COMMAND', label: L('1. Mando', '1. Command') },
    { key: 'AI_MOVEMENT', label: '2. Mov/DS' },
    { key: 'AI_SHOOTING', label: L('3. Disparo', '3. Shooting') },
    { key: 'AI_CHARGE', label: L('4. Carga', '4. Charge') },
    { key: 'AI_FIGHT', label: '5. CaC' },
  ];

  const onBoardFriendly = ANARCHIST_WIND_UNITS.filter((u) => {
    const st = friendlyStates.find((s) => s.unitId === u.id);
    return st && !st.attachedToId && !st.inReserve && st.deployed;
  });

  const reserveFriendly = ANARCHIST_WIND_UNITS.filter((u) => {
    const st = friendlyStates.find((s) => s.unitId === u.id);
    return st?.inReserve;
  });

  return (
    <div className="bg-[#1C0E10] border border-sky-500/45 rounded-lg shadow-xl overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 bg-[#160B0D] border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-md bg-sky-500/15 border border-sky-500/40 text-sky-300 shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[11px] font-mono-num text-sky-300 uppercase tracking-wider">
              Ronda {battleRound} {L('/ 5 · En Vivo sobre el Mapa', '/ 5 · Live on the Map')}
            </div>
            <h2 className="font-display text-xl font-bold text-slate-100 leading-tight">
              {L('Turno IA Enemiga', 'Enemy AI Turn')}
            </h2>
          </div>
        </div>

        <div className="text-right font-mono-num bg-[#1C0E10] border border-white/10 rounded px-2.5 py-1 shrink-0">
          <div className="text-[10px] text-slate-400">{L('RESERVA CP', 'CP RESERVE')}</div>
          <div className="text-xs font-bold text-slate-200">
            Tú <span className="text-amber-300">{cpRemaining}</span> · IA{' '}
            <span className="text-sky-300">{enemyCp}</span>
          </div>
        </div>
      </div>

      {/* Stepper */}
      <div className="px-3 py-2 bg-[#140A0B] border-b border-white/10 grid grid-cols-5 gap-1">
        {stepOrder.map((s) => {
          const active = aiStep === s.key;
          const currentIdx = stepOrder.findIndex((x) => x.key === aiStep);
          const thisIdx = stepOrder.findIndex((x) => x.key === s.key);
          const done = aiStep === 'AI_DONE' || (currentIdx > -1 && thisIdx < currentIdx);
          return (
            <div
              key={s.key}
              className={`text-center py-1 px-1 rounded text-[11px] font-medium border ${
                active
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : done
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-white/10 bg-[#1C0E10] text-slate-400'
              }`}
            >
              {s.label}
            </div>
          );
        })}
      </div>

      {/* Body */}
      <div className="p-4 overflow-y-auto max-h-[540px] flex flex-col gap-3 text-xs">
        <div className="bg-sky-950/20 border border-sky-500/30 rounded-md px-3 py-2 text-[11px] text-sky-200 leading-snug">
          {L('Observa directamente en el tablero cómo se desplazan las peanas, trazan disparos, tiran cargas 2D6 y entran en combate CaC.', 'Watch on the board how the bases move, trace shots, roll 2D6 charges and get into melee.')}
        </div>

        {/* Reaction Controls BEFORE AI Shooting / Fight */}
        {(aiStep === 'AI_COMMAND' || aiStep === 'AI_MOVEMENT' || aiStep === 'AI_SHOOTING' || aiStep === 'AI_CHARGE') && (
          <div className="bg-[#160B0D] border border-amber-500/35 rounded-md p-3 flex flex-col gap-2">
            <span className="font-semibold text-amber-300 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" />
              Estratagemas Defensivas ({cpRemaining} CP disponibles)
            </span>

            {/* Rapid Ingress in AI Movement Turn 2+ */}
            {aiStep === 'AI_MOVEMENT' && battleRound >= 2 && reserveFriendly.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-300">Rapid Ingress (1 CP):</span>
                {reserveFriendly.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    disabled={cpRemaining < 1}
                    onClick={() => onTriggerRapidIngress(u.id)}
                    className="inline-flex items-center gap-1 px-2 py-1 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-semibold rounded cursor-pointer"
                  >
                    <Anchor className="w-3 h-3" />
                    <span>{u.name} (&gt;9")</span>
                  </button>
                ))}
              </div>
            )}

            {/* Unfailingly Obdurate before AI Shooting or AI Fight */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-300">Unfailingly Obdurate (-1 FP · 1 CP):</span>
              {onBoardFriendly.map((u) => {
                const st = friendlyStates.find((s) => s.unitId === u.id)!;
                return (
                  <button
                    key={u.id}
                    type="button"
                    disabled={cpRemaining < 1 || st.unfailinglyObdurateActive || st.usedStratagemThisPhase}
                    onClick={() => onActivateObdurateForUnit(u.id)}
                    className={`px-2 py-1 rounded border cursor-pointer text-[11px] ${
                      st.unfailinglyObdurateActive
                        ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200 font-semibold'
                        : 'bg-[#140A0B] border-white/15 text-slate-300 hover:text-white disabled:opacity-40'
                    }`}
                  >
                    {u.name} {st.unfailinglyObdurateActive ? '(-1 FP Activo)' : ''}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Logs */}
        <div className="bg-[#140A0B] border border-white/10 rounded-md p-3 flex flex-col gap-1.5 max-h-48 overflow-y-auto">
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide mb-0.5">
            {L('Crónica Táctica IA', 'AI Tactical Chronicle')}
          </div>
          {aiLogs.map((l, idx) => (
            <div key={idx} className="text-slate-200 leading-relaxed flex items-start gap-2">
              {l.includes('Deep Strike') ? (
                <Crosshair className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              ) : l.includes('Movimiento') || l.includes('Avance') ? (
                <Footprints className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
              ) : l.includes('Carga') ? (
                <Swords className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Flame className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
              )}
              <span>{l}</span>
            </div>
          ))}
        </div>

        {/* Detailed AI Attacks */}
        {aiAttacks.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="text-[11px] font-semibold text-red-300 uppercase tracking-wide">
              {L('Impactos y Bajas Recibidas (', 'Hits and Casualties Received (')}{aiAttacks.length})
            </div>
            {aiAttacks.map((atk, idx) => (
              <div
                key={`${atk.enemyUnitId}_${idx}`}
                className="bg-[#140A0B] border border-white/10 rounded-md p-2.5 flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-100">
                    {atk.enemyName} → {atk.targetFriendlyName}
                  </span>
                  <span className="font-mono-num text-red-300 font-bold">
                    {atk.totalWoundsInflicted} {L('daño ·', 'damage ·')} {atk.friendlyModelsDestroyed} bajas
                  </span>
                </div>
                <div className="text-[11px] font-mono-num text-slate-400">
                  Imp: {atk.hitRolls.filter((h) => h.isSuccess).length}/{atk.hitRolls.length} ·
                  Her: {atk.woundRolls.filter((w) => w.isSuccess).length}/{atk.woundRolls.length} ·
                  Salv: {atk.saveRolls.filter((s) => s.isSuccess).length}/{atk.saveRolls.length}
                  {atk.unfailinglyObdurateApplied && ' · [-1 FP Obdurate]'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-4 py-3 bg-[#160B0D] border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
        {aiStep !== 'AI_DONE' ? (
          <>
            <button
              type="button"
              onClick={onToggleAutoPlayAi}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border cursor-pointer ${
                isAutoPlayingAi
                  ? 'bg-amber-600/20 border-amber-400 text-amber-200'
                  : 'bg-[#271315] hover:bg-[#3A1A1D] border-white/15 text-slate-100'
              }`}
            >
              {isAutoPlayingAi ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pausar Auto</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{L('Reproducir Turno IA', 'Replay AI Turn')}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onNextAiStep}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded-md cursor-pointer"
            >
              <span>
                {aiStep === 'AI_COMMAND'
                  ? L('1. Mover y DS IA', '1. AI Move and DS')
                  : aiStep === 'AI_MOVEMENT'
                    ? L('2. Disparar IA', '2. AI Shoot')
                    : aiStep === 'AI_SHOOTING'
                      ? L('3. Cargar IA (2D6)', '3. AI Charge (2D6)')
                      : L('4. Combate CaC IA', '4. AI Melee')}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onFinishAiTurn}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold rounded-md cursor-pointer"
          >
            <span>
              {battleRound < 5
                ? L(`Iniciar Ronda ${battleRound + 1} (Tu Mando +1 CP)`, `Start Round ${battleRound + 1} (Your Command +1 CP)`)
                : L('Cerrar Fin de Batalla (Ronda 5)', 'Close End of Battle (Round 5)')}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

