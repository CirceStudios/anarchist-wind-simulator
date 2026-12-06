import React, { useState } from 'react';
import { Anchor, Bot, Crosshair, Flame, ShieldAlert, Sparkles } from 'lucide-react';
import { ANARCHIST_WIND_UNITS } from '../data/anarchistWindArmy';
import { enemyHasDeepStrike } from '../engine/opponentAi';
import {
  FriendlyBoardUnitState,
  TrainingScenario,
} from '../types/warhammer';

interface DeepStrikeModalProps {
  isOpen: boolean;
  scenario: TrainingScenario;
  friendlyStates: FriendlyBoardUnitState[];
  enhancementId: string;
  enhancementHolderId: string;
  aiReservePlan: Record<string, boolean>;
  onConfirm: (choices: {
    chaos_terminators: boolean;
    obliterators: boolean;
    startAlternatingDeployment: boolean;
  }) => void;
  onCancel?: () => void;
}

export const DeepStrikeModal: React.FC<DeepStrikeModalProps> = ({
  isOpen,
  scenario,
  friendlyStates,
  enhancementId,
  enhancementHolderId,
  aiReservePlan,
  onConfirm,
  onCancel,
}) => {
  const termInit =
    friendlyStates.find((s) => s.unitId === 'chaos_terminators')?.inReserve ?? true;
  const oblitInit =
    friendlyStates.find((s) => s.unitId === 'obliterators')?.inReserve ?? true;

  const [termInReserve, setTermInReserve] = useState<boolean>(termInit);
  const [oblitInReserve, setOblitInReserve] = useState<boolean>(oblitInit);

  if (!isOpen) return null;

  const terms = ANARCHIST_WIND_UNITS.find((u) => u.id === 'chaos_terminators')!;
  const oblits = ANARCHIST_WIND_UNITS.find((u) => u.id === 'obliterators')!;
  const reservePts = (termInReserve ? terms.points : 0) + (oblitInReserve ? oblits.points : 0);

  const scoutHolder =
    enhancementId === 'mark_of_the_hound'
      ? ANARCHIST_WIND_UNITS.find((u) => u.id === enhancementHolderId)
      : null;

  const aiDeepStrikeUnits = scenario.enemies.filter((en) => enemyHasDeepStrike(en));
  const aiReservedUnits = aiDeepStrikeUnits.filter((en) => aiReservePlan[en.id]);
  const aiReservedPts = aiReservedUnits.reduce((s, u) => s + u.points, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl bg-[#1C0E10] border border-red-500/40 rounded-lg shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="px-5 py-4 bg-[#160B0D] border-b border-white/10 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-red-400 uppercase tracking-wider">
              <Flame className="w-4 h-4" />
              <span>Pre-Despliegue · Declaración de Reservas Deep Strike</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-100 mt-1">
              ¿Qué unidades comienzan en Reserva (Deep Strike)?
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Antes de alternar el despliegue 1 a 1 en la mesa, ambos bandos declaran sus Reservas
              (límite 50% de puntos).
            </p>
          </div>
          <div className="text-right font-mono-num shrink-0 bg-[#1C0E10] border border-white/10 rounded px-3 py-1.5">
            <div className="text-[10px] text-slate-400">TU RESERVA</div>
            <div className="text-sm font-bold text-amber-300">{reservePts} / 500 pts</div>
          </div>
        </div>

        <div className="p-5 flex flex-col gap-3.5">
          {/* Terminators Choice */}
          <div className="bg-[#140A0B] border border-white/10 rounded-md p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-lg font-semibold text-slate-100">
                  {terms.name}
                </h3>
                <span className="text-xs font-mono-num text-amber-300">{terms.points} pts</span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                PDF p.5: Despliega en Turno 2+ (o con Rapid Ingress 1 CP) a &gt;9.0" y repite TODO para Impactar con Pacto Oscuro.
              </p>
            </div>
            <div className="inline-flex bg-[#1C0E10] border border-white/10 rounded-md p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setTermInReserve(false)}
                className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                  !termInReserve ? 'bg-red-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Despliegue en Mesa
              </button>
              <button
                type="button"
                onClick={() => setTermInReserve(true)}
                className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                  termInReserve ? 'bg-amber-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Deep Strike (T2+)
              </button>
            </div>
          </div>

          {/* Obliterators Choice */}
          <div className="bg-[#140A0B] border border-white/10 rounded-md p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-lg font-semibold text-slate-100">
                  {oblits.name}
                </h3>
                <span className="text-xs font-mono-num text-amber-300">{oblits.points} pts</span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                PDF p.9: Con M 4", caer en Turno 2–3 a &gt;9.0" les da ángulo limpio de Melta 2 (12") o Warp Hail.
              </p>
            </div>
            <div className="inline-flex bg-[#1C0E10] border border-white/10 rounded-md p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setOblitInReserve(false)}
                className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                  !oblitInReserve ? 'bg-red-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Despliegue en Mesa
              </button>
              <button
                type="button"
                onClick={() => setOblitInReserve(true)}
                className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                  oblitInReserve ? 'bg-amber-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Deep Strike (T2+)
              </button>
            </div>
          </div>

          {/* Enemy AI Reserves Declaration */}
          <div className="bg-[#160B0D] border border-sky-500/35 rounded-md p-3.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-sky-300 flex items-center gap-1.5">
                <Bot className="w-4 h-4" />
                Declaración de la IA Enemiga ({scenario.faction})
              </span>
              <span className="font-mono-num text-sky-300">{aiReservedPts} pts en Reserva</span>
            </div>
            <p className="text-xs text-slate-300">
              {aiReservedUnits.length > 0
                ? `La IA ha puesto en Deep Strike (llegarán Turno 2+ a >9.0" de tus tropas): ${aiReservedUnits
                    .map((u) => `${u.name} (${u.points}p)`)
                    .join(' · ')}.`
                : 'Este ejército enemigo desplegará el 100% de sus unidades sobre el tablero.'}
            </p>
          </div>

          {/* Rules & Scouts Reminder */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="bg-[#160B0D] border border-amber-500/30 rounded-md p-3 flex gap-2.5">
              <Crosshair className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-slate-300 leading-relaxed">
                <strong className="text-amber-300 block">Despliegue Alternado 1 a 1</strong>
                Tras confirmar, pondrás 1 unidad tuya y la IA responderá poniendo 1 unidad suya hasta
                agotar ambos ejércitos.
              </div>
            </div>

            <div className="bg-[#160B0D] border border-emerald-500/30 rounded-md p-3 flex gap-2.5">
              {scoutHolder ? (
                <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              )}
              <div className="text-slate-300 leading-relaxed">
                <strong className="text-emerald-300 block">
                  {scoutHolder
                    ? `Mark of the Hound (${scoutHolder.name})`
                    : 'Scouts 6" Pre-Batalla'}
                </strong>
                {scoutHolder
                  ? 'Después del despliegue entrarás en la fase SCOUTS 6" antes del Turno 1.'
                  : 'Cambia Mejora a Mark of the Hound en "Ejército PDF" si deseas Scouts 6".'}
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-[#160B0D] border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white bg-[#271315] rounded-md cursor-pointer"
            >
              Cancelar
            </button>
          )}
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() =>
                onConfirm({
                  chaos_terminators: termInReserve,
                  obliterators: oblitInReserve,
                  startAlternatingDeployment: false,
                })
              }
              className="px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#271315] hover:bg-[#3A1A1D] border border-white/15 rounded-md cursor-pointer"
            >
              Despliegue Rápido (Preset)
            </button>
            <button
              type="button"
              onClick={() =>
                onConfirm({
                  chaos_terminators: termInReserve,
                  obliterators: oblitInReserve,
                  startAlternatingDeployment: true,
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-md cursor-pointer"
            >
              <Anchor className="w-3.5 h-3.5" />
              <span>Ir a Despliegue Alternado 1 a 1</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
