import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  Flame,
  Info,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  ANARCHIST_WIND_UNITS,
  DETACHMENT_CODEX_NOTES,
  RENEGADE_ENHANCEMENTS,
  RENEGADE_STRATAGEMS,
} from '../data/anarchistWindArmy';
import { UnitMovementBudget } from '../engine/combatEngine';
import {
  ActiveCombatResolution,
  ExplanatoryRuleNote,
  FriendlyBoardUnitState,
  StratagemSuggestion,
  TurnPhase,
} from '../types/warhammer';
import { L } from '../i18n';

interface AnarchistCodexPanelProps {
  turnPhase: TurnPhase;
  activeTurnSide: 'ANARCHIST_WIND' | 'ENEMY';
  battleRound: number;
  selectedAttackerId: string;
  attackerState: FriendlyBoardUnitState;
  movementBudget: UnitMovementBudget;
  suggestions: StratagemSuggestion[];
  ruleNotes: ExplanatoryRuleNote[];
  combat: ActiveCombatResolution | null;
  enhancementId: string;
  enhancementHolderId: string;
  cpRemaining: number;
  onActivateSuggestedStratagem: (stratagemId: string) => void;
}

export const AnarchistCodexPanel: React.FC<AnarchistCodexPanelProps> = ({
  turnPhase,
  activeTurnSide,
  battleRound,
  selectedAttackerId,
  movementBudget,
  suggestions,
  ruleNotes,
  combat,
  enhancementId,
  enhancementHolderId,
  cpRemaining,
  onActivateSuggestedStratagem,
}) => {
  const unit =
    ANARCHIST_WIND_UNITS.find((u) => u.id === selectedAttackerId) ??
    ANARCHIST_WIND_UNITS[0];
  const activeEnh = RENEGADE_ENHANCEMENTS.find((e) => e.id === enhancementId);
  const holder = ANARCHIST_WIND_UNITS.find((u) => u.id === enhancementHolderId);

  const visibleStepNotes =
    combat && combat.step !== 'SETUP'
      ? ruleNotes.filter(
          (n) => n.appliesToStep === 'GENERAL' || n.appliesToStep === combat.step
        )
      : ruleNotes;

  return (
    <div className="bg-[#1C0E10] border border-white/10 rounded-lg overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 bg-[#160B0D] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-red-400" />
          <h3 className="font-display text-lg font-bold tracking-wide text-slate-100">
            {L('Códice Anarquista · Reglas del PDF en Vivo', 'Anarchist Codex · Live PDF Rules')}
          </h3>
        </div>
        <span className="text-[11px] font-mono-num text-amber-300">
          PDF p.{unit.pdfPage} {L('· Ronda', '· Round')} {battleRound} ({activeTurnSide === 'ANARCHIST_WIND' ? turnPhase : L('TURNO ENEMIGO', 'ENEMY TURN')}) · {cpRemaining} CP
        </span>
      </div>

      <div className="p-4 grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Column 1: Proactive Stratagem Suggestions + 1-Click Activate */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300 uppercase tracking-wide">
            <Zap className="w-3.5 h-3.5" />
            <span>{L('Estratagemas Sugeridas Ahora', 'Suggested Stratagems Now')}</span>
          </div>

          {suggestions.map((s) => (
            <div
              key={s.stratagem.id}
              className={`rounded-md border p-3 flex flex-col gap-1.5 ${
                s.priority === 'ALTA'
                  ? 'bg-red-950/20 border-red-500/40'
                  : 'bg-[#140A0B] border-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-100">
                  {s.stratagem.name}{' '}
                  <span className="font-mono-num text-amber-300">
                    ({s.stratagem.cpCost} CP)
                  </span>
                </div>
                <span className="text-[10px] font-mono-num text-slate-400">
                  {s.stratagem.source} · p.{s.stratagem.pdfPage}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">{s.reason}</p>
              <p className="text-[10px] text-slate-400 italic">{s.stratagem.pdfTip}</p>

              <div className="pt-1 flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-400">{s.stratagem.whenText}</span>
                <button
                  type="button"
                  disabled={!s.canActivateNow}
                  onClick={() => onActivateSuggestedStratagem(s.stratagem.id)}
                  className="px-2.5 py-1 text-[11px] font-semibold rounded bg-red-600 hover:bg-red-500 disabled:bg-slate-800 disabled:text-slate-500 text-white shrink-0 cursor-pointer"
                >
                  {s.canActivateNow
                    ? `Aplicar (${s.stratagem.cpCost} CP)`
                    : s.disabledReason ?? L('No disp.', 'N/A')}
                </button>
              </div>
            </div>
          ))}

          {/* Quick reference of unit's ideal stratagems */}
          <div className="text-[11px] text-slate-400 bg-[#140A0B] border border-white/10 rounded p-2.5">
            <strong className="text-slate-200 block mb-1">
              {L('Chuleta PDF de', 'PDF cheat sheet for')} {unit.name}:
            </strong>
            {unit.idealStratagems
              .map((id) => RENEGADE_STRATAGEMS.find((r) => r.id === id)?.name)
              .filter(Boolean)
              .join(' · ')}
          </div>
        </div>

        {/* Column 2: Active Movement Alerts & Special Rules for Selected Unit */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-300 uppercase tracking-wide">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{L('Alertas de Movimiento y Habilidades (', 'Movement and Ability Alerts (')}{unit.name})</span>
          </div>

          <div className="bg-[#140A0B] border border-white/10 rounded-md p-3 text-xs">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-slate-400">{L('Presupuesto Legal en Fase:', 'Legal Budget in Phase:')}</span>
              <span className="font-mono-num font-bold text-amber-300">
                {movementBudget.moveLabel}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 italic leading-relaxed">
              {unit.dossierQuote}
            </p>
          </div>

          <div className="flex flex-col gap-2 max-h-72 overflow-y-auto pr-1">
            {movementBudget.alerts.map((al) => (
              <div
                key={al.id}
                className={`rounded-md border p-2.5 text-xs ${
                  al.severity === 'boost'
                    ? 'bg-emerald-950/20 border-emerald-500/35'
                    : al.severity === 'warning'
                      ? 'bg-amber-950/25 border-amber-500/40'
                      : 'bg-[#140A0B] border-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-semibold text-[11px] ${
                      al.severity === 'boost'
                        ? 'text-emerald-300'
                        : al.severity === 'warning'
                          ? 'text-amber-300'
                          : 'text-slate-200'
                    }`}
                  >
                    {al.title}
                  </span>
                  <span className="text-[10px] font-mono-num text-slate-400 shrink-0">
                    {al.pdfRef}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">{al.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Column 3: Explanatory Rule Links for Current Combat Roll / PDF Combos */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300 uppercase tracking-wide">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {combat && combat.step !== 'SETUP'
                ? L(`Explicación Tirada (${combat.step})`, `Roll Explanation (${combat.step})`)
                : L('Combos y Modificadores Activos (PDF)', 'Active Combos and Modifiers (PDF)')}
            </span>
          </div>

          <div className="flex flex-col gap-2 max-h-72 overflow-y-auto pr-1">
            {visibleStepNotes.map((note, idx) => (
              <div
                key={`${note.title}_${idx}`}
                className="bg-[#140A0B] border border-white/10 rounded-md p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-red-300 text-[11px]">{note.title}</span>
                  <span className="text-[10px] font-mono-num text-slate-400">{note.source}</span>
                </div>
                <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">{note.effect}</p>
              </div>
            ))}

            {unit.tacticalCombos.map((combo, idx) => (
              <div
                key={`combo_${idx}`}
                className="bg-[#160B0D] border border-white/10 rounded-md p-2.5 text-[11px] text-slate-300 leading-relaxed flex gap-2"
              >
                <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <span>{combo}</span>
              </div>
            ))}

            <div className="bg-[#160B0D] border border-white/10 rounded-md p-2.5 text-[11px] text-slate-400 leading-relaxed flex gap-2">
              <Info className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-200">
                  {activeEnh?.name} ({holder?.name}):
                </strong>{' '}
                {activeEnh?.summary} · {DETACHMENT_CODEX_NOTES.detachmentRule.apRule}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
