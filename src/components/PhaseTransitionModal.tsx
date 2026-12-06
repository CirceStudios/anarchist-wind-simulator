import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Compass,
  Crown,
  Dices,
  Flame,
  Footprints,
  Sparkles,
  Swords,
  Zap,
} from 'lucide-react';
import { ANARCHIST_WIND_UNITS } from '../data/anarchistWindArmy';
import {
  FriendlyBoardUnitState,
  ModelBaseInstance,
  TurnPhase,
} from '../types/warhammer';

interface PhaseTransitionModalProps {
  isOpen: boolean;
  turnPhase: TurnPhase;
  battleRound: number;
  cpRemaining: number;
  enemyCp: number;
  friendlyStates: FriendlyBoardUnitState[];
  allBases: ModelBaseInstance[];
  enhancementId: string;
  enhancementHolderId: string;
  despotsClaimRolledRound: number | null;
  lastUtilityRollLog: string | null;
  selectedAttackerId: string;
  onSelectAttacker: (unitId: string) => void;
  onRollDespotsClaim: () => void;
  onRollAdvanceForUnit: (unitId: string) => void;
  onRollChargeForUnit: (unitId: string) => void;
  onActivateWarpcharged: () => void;
  onCloseAndPlayPhase: () => void;
}

const PHASE_META: Record<
  TurnPhase,
  { title: string; subtitle: string; color: string; ruleSummary: string }
> = {
  DEPLOYMENT: {
    title: 'Fase de Despliegue Alternado',
    subtitle: 'Coloca 1 unidad tuya, la IA coloca 1 unidad suya hasta agotarse',
    color: 'text-amber-300',
    ruleSummary:
      'Despliega dentro de tu zona roja marcada en el mapa. Las unidades en Deep Strike esperan al Turno 2+.',
  },
  SCOUT: {
    title: 'Pre-Batalla · Scouts 6" (Mark of the Hound)',
    subtitle: 'Movimiento gratuito de vanguardia antes de la Ronda 1',
    color: 'text-emerald-300',
    ruleSummary:
      'Tu unidad portadora de Mark of the Hound puede adelantarse hasta 6.0" gratuitos antes del primer turno para tomar cobertura u objetivos.',
  },
  COMMAND: {
    title: 'Fase de Mando',
    subtitle: '+1 CP para Anarchist Wind · Chequeos de Mando y Primaria',
    color: 'text-amber-300',
    ruleSummary:
      'Recibes +1 CP al inicio de la Fase de Mando (¡y otro +1 CP al iniciar la Fase de Mando enemiga!). Tira Despot\'s Claim si lo equipas y puntúa objetivos desde la Ronda 2.',
  },
  MOVEMENT: {
    title: 'Fase de Movimiento',
    subtitle: 'Movimiento M", Avances (1D6) y Llegada de Deep Strike (Turno 2+)',
    color: 'text-sky-300',
    ruleSummary:
      'Total Mobility [ASSAULT] permite Avanzar y seguir disparando con TODO tu ejército. Possessed (+MoP) suman +1 a Avance. Lord Discordant mueve 20" con Warpcharged Engines (1 CP).',
  },
  SHOOTING: {
    title: 'Fase de Disparo',
    subtitle: 'Fuego completo · [ASSAULT] · Corrupt Machine Spirits · Granadas',
    color: 'text-red-300',
    ruleSummary:
      'Recuerda +1 FP contra enemigos sobre marcadores de objetivo, Stabilisation Talons de los Havocs contra cobertura (-1 Hit) y Granadas (1 CP) a ≤8" con Legionaries/MoE.',
  },
  CHARGE: {
    title: 'Fase de Carga',
    subtitle: 'Tiradas 2D6 para trabar a ≤2.0" · Reavers\' Haste',
    color: 'text-amber-300',
    ruleSummary:
      'Las unidades que declaran Carga tiran 2D6 (+1 con Daemonkin en Possessed, +1 vs objetivo con Reavers\' Haste). IMPORTANTE: en la Fase de Combate las unidades enemigas supervivientes devolverán el golpe!',
  },
  FIGHT: {
    title: 'Fase de Combate (Cuerpo a Cuerpo)',
    subtitle: 'Fights First (Cargas) + Contraataque Enemigo Obligatorio',
    color: 'text-red-400',
    ruleSummary:
      'Primero golpean tus unidades que Cargaron este turno. Después de cada combate, cualquier unidad enemiga viva a ≤2.0" DEVUELVE EL GOLPE en tu mismo turno!',
  },
};

export const PhaseTransitionModal: React.FC<PhaseTransitionModalProps> = ({
  isOpen,
  turnPhase,
  battleRound,
  cpRemaining,
  enemyCp,
  friendlyStates,
  allBases,
  enhancementId,
  enhancementHolderId,
  despotsClaimRolledRound,
  lastUtilityRollLog,
  onSelectAttacker,
  onRollDespotsClaim,
  onRollAdvanceForUnit,
  onRollChargeForUnit,
  onActivateWarpcharged,
  onCloseAndPlayPhase,
}) => {
  const [battleshockLog, setBattleshockLog] = useState<string | null>(null);

  if (!isOpen || turnPhase === 'DEPLOYMENT') return null;

  const meta = PHASE_META[turnPhase];

  const onBoardUnits = ANARCHIST_WIND_UNITS.filter((u) => {
    const st = friendlyStates.find((s) => s.unitId === u.id);
    return st && !st.attachedToId && !st.inReserve && st.deployed;
  });

  const reserveUnits = ANARCHIST_WIND_UNITS.filter((u) => {
    const st = friendlyStates.find((s) => s.unitId === u.id);
    return st?.inReserve;
  });

  const unitsBelowHalf = onBoardUnits.filter((u) => {
    const uBases = allBases.filter((b) => b.side === 'FRIENDLY' && b.unitId === u.id);
    const alive = uBases.filter((b) => !b.destroyed).length;
    return alive > 0 && alive <= Math.floor(uBases.length / 2);
  });

  const rollBattleshockChecks = () => {
    if (unitsBelowHalf.length === 0) {
      setBattleshockLog('Ninguna unidad por debajo de la mitad de efectivos: todos superan moral.');
      return;
    }
    const results = unitsBelowHalf.map((u) => {
      const d1 = Math.floor(Math.random() * 6) + 1;
      const d2 = Math.floor(Math.random() * 6) + 1;
      const tot = d1 + d2;
      const ok = tot >= u.stats.leadership;
      return `${u.name}: 2D6[${d1}+${d2}]=${tot} vs L${u.stats.leadership}+ -> ${ok ? 'SUPERADO' : 'ACOBARDADA (OC 0)'}`;
    });
    setBattleshockLog(results.join(' | '));
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl bg-[#1C0E10] border border-red-500/45 rounded-lg shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto">
        <div className="px-5 py-4 bg-[#160B0D] border-b border-white/10 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-mono-num text-amber-300 uppercase tracking-wider">
              Ronda {battleRound} / 5 · Turno Anarchist Wind
            </div>
            <h2 className={`font-display text-2xl font-bold mt-0.5 ${meta.color}`}>
              {meta.title}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">{meta.subtitle}</p>
          </div>
          <div className="text-right font-mono-num bg-[#1C0E10] border border-white/10 rounded px-3 py-1.5 shrink-0">
            <div className="text-[10px] text-slate-400">CP DISPONIBLES</div>
            <div className="text-sm font-bold text-amber-300">
              Tú: {cpRemaining} CP · IA: {enemyCp} CP
            </div>
          </div>
        </div>

        <div className="p-5 flex flex-col gap-4 text-xs">
          <div className="bg-[#140A0B] border border-white/10 rounded-md p-3.5 text-slate-200 leading-relaxed">
            {meta.ruleSummary}
          </div>

          {/* Phase-Specific Interactive Quick Rolls */}
          {turnPhase === 'SCOUT' && (
            <div className="bg-emerald-950/20 border border-emerald-500/35 rounded-md p-3.5 flex items-center gap-2.5 text-emerald-200">
              <Compass className="w-5 h-5 shrink-0" />
              <span>
                El portador de <strong>Mark of the Hound</strong> ({ANARCHIST_WIND_UNITS.find((u) => u.id === enhancementHolderId)?.name})
                tiene su halo de <strong>6.0"</strong> desbloqueado en el tablero.
              </span>
            </div>
          )}

          {turnPhase === 'COMMAND' && (
            <div className="flex flex-col gap-2.5">
              <div className="bg-amber-950/20 border border-amber-500/35 rounded-md p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-amber-200">
                  <Crown className="w-4 h-4" />
                  <span>+1 CP recibido al inicio de tu Fase de Mando (Total: {cpRemaining} CP).</span>
                </div>
              </div>

              {enhancementId === 'despots_claim' && (
                <div className="bg-[#140A0B] border border-white/10 rounded-md p-3 flex items-center justify-between gap-3">
                  <div>
                    <strong className="text-slate-100 block">
                      Despot&apos;s Claim (1D6 · 5+ otorga +1 CP)
                    </strong>
                    <span className="text-slate-400">
                      +1 al dado si el portador está a ≤12" de la zona enemiga.
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={despotsClaimRolledRound === battleRound}
                    onClick={onRollDespotsClaim}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold rounded cursor-pointer shrink-0"
                  >
                    {despotsClaimRolledRound === battleRound ? 'Tirado' : 'Tirar 1D6'}
                  </button>
                </div>
              )}

              <div className="bg-[#140A0B] border border-white/10 rounded-md p-3 flex items-center justify-between gap-3">
                <div>
                  <strong className="text-slate-100 block">
                    Chequeos de Acobardamiento (Battle-shock · L6+)
                  </strong>
                  <span className="text-slate-400">
                    {unitsBelowHalf.length > 0
                      ? `${unitsBelowHalf.length} unidad(es) bajo la mitad de efectivos requieren 2D6 ≥ 6+.`
                      : 'Todas tus unidades mantienen >50% de fuerza.'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={rollBattleshockChecks}
                  className="px-3 py-1.5 bg-[#271315] hover:bg-[#3A1A1D] border border-white/15 text-slate-200 font-medium rounded cursor-pointer shrink-0"
                >
                  Chequear Moral
                </button>
              </div>
              {battleshockLog && (
                <div className="text-emerald-300 bg-emerald-950/20 border border-emerald-500/30 rounded px-3 py-2">
                  {battleshockLog}
                </div>
              )}
            </div>
          )}

          {turnPhase === 'MOVEMENT' && (
            <div className="flex flex-col gap-2.5">
              <div className="text-slate-300 font-semibold flex items-center gap-1.5">
                <Footprints className="w-4 h-4 text-sky-400" />
                <span>Tiradas Rápidas de Avance (todas tus armas tienen [ASSAULT]):</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {onBoardUnits.map((u) => {
                  const st = friendlyStates.find((s) => s.unitId === u.id)!;
                  const attached = friendlyStates.find((s) => s.attachedToId === u.id);
                  const hasDaemonkin = u.id === 'possessed' && attached?.unitId === 'master_of_possession';
                  return (
                    <div
                      key={u.id}
                      className="bg-[#140A0B] border border-white/10 rounded p-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-slate-100">{u.name}</div>
                        <div className="text-[11px] font-mono-num text-amber-300">
                          M {u.stats.movement}"
                          {st.warpchargedEnginesActive
                            ? ' +6" = 20" (Warpcharged)'
                            : st.advanced
                              ? ` +${st.advanceBonusInches}" Avance`
                              : hasDaemonkin
                                ? ' (+1 Daemonkin al Avanzar)'
                                : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {u.id === 'lord_discordant' && !st.warpchargedEnginesActive && (
                          <button
                            type="button"
                            disabled={cpRemaining < 1 || st.usedStratagemThisPhase}
                            onClick={onActivateWarpcharged}
                            className="px-2 py-1 text-[11px] bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white rounded cursor-pointer"
                            title="Warpcharged Engines (1 CP): 20 pulgadas fijas"
                          >
                            20" (1CP)
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={st.advanced}
                          onClick={() => onRollAdvanceForUnit(u.id)}
                          className="px-2 py-1 text-[11px] bg-sky-700 hover:bg-sky-600 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded cursor-pointer"
                        >
                          {st.advanced ? 'Listo' : 'Avanzar'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {reserveUnits.length > 0 && (
                <div className="bg-amber-950/20 border border-amber-500/35 rounded p-2.5 text-amber-200">
                  <strong>En Reserva Deep Strike:</strong>{' '}
                  {reserveUnits.map((u) => u.name).join(', ')} —{' '}
                  {battleRound >= 2
                    ? '¡YA puedes desplegarlas en el mapa a >9.0" de enemigos!'
                    : 'Se desbloquean en el Turno 2.'}
                </div>
              )}
            </div>
          )}

          {turnPhase === 'SHOOTING' && (
            <div className="bg-red-950/20 border border-red-500/35 rounded-md p-3 flex flex-col gap-1.5 text-slate-200">
              <div className="font-semibold text-red-300 flex items-center gap-1.5">
                <Flame className="w-4 h-4" />
                <span>Lista de Disparo Táctico</span>
              </div>
              <p>
                • El <strong>Lord Discordant</strong> a ≤12" de un VEHICLE dispara automáticamente{' '}
                <em>Corrupt Machine Spirits</em> y marca <em>Spirit Thief</em>.
              </p>
              <p>
                • <strong>Legionaries / MoE</strong> a ≤8" pueden usar <strong>Granadas (1 CP)</strong>{' '}
                para 6D6 Mortales a 4+.
              </p>
            </div>
          )}

          {turnPhase === 'CHARGE' && (
            <div className="flex flex-col gap-2.5">
              <div className="bg-amber-950/25 border border-amber-500/40 rounded p-3 flex items-center gap-2 text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Recuerda: toda unidad enemiga que sobreviva a tu carga{' '}
                  <strong>devolverá el golpe en CaC</strong> en esta misma ronda!
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {onBoardUnits.map((u) => {
                  const st = friendlyStates.find((s) => s.unitId === u.id)!;
                  const blocked = st.advanced && !st.reaversHasteActive;
                  return (
                    <div
                      key={u.id}
                      className="bg-[#140A0B] border border-white/10 rounded p-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-slate-100">{u.name}</div>
                        <div className="text-[11px] font-mono-num text-amber-300">
                          {st.chargeRollTotal > 0
                            ? `Carga: ${st.chargeRollTotal}"`
                            : blocked
                              ? 'Avanzó (Requiere Reavers Haste)'
                              : 'Listo para 2D6 Carga'}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={blocked}
                        onClick={() => {
                          onSelectAttacker(u.id);
                          onRollChargeForUnit(u.id);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] bg-red-600 hover:bg-red-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded cursor-pointer"
                      >
                        <Dices className="w-3 h-3" />
                        <span>{st.chargeRollTotal > 0 ? 'Repetir' : 'Cargar 2D6'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {turnPhase === 'FIGHT' && (
            <div className="bg-red-950/25 border border-red-500/40 rounded-md p-3.5 flex flex-col gap-1.5 text-slate-200">
              <div className="font-semibold text-red-300 flex items-center gap-1.5">
                <Swords className="w-4 h-4" />
                <span>Secuencia de Combate 11ª Ed. (Con Respuesta Enemiga)</span>
              </div>
              <p>
                1. Resuelve tus ataques paso a paso (Pacto → Impactar → Herir → Salvaciones) con{' '}
                <em>Unholy Bloodshed</em>, <em>Veterans</em> y <em>Trophy Taker</em>.
              </p>
              <p>
                2. Si quedan enemigos vivos a ≤2.0", se abrirá automáticamente la{' '}
                <strong>Respuesta Enemiga en CaC</strong> para tirar sus golpes contra tus peanas!
              </p>
              <p>
                3. Al terminar puedes gastar 1 CP en <em>Opportunistic Raiders</em> para mover 6" (o 12"
                el Lord Discordant).
              </p>
            </div>
          )}

          {lastUtilityRollLog && (
            <div className="bg-sky-950/25 border border-sky-500/35 rounded px-3 py-2 text-sky-200 font-medium flex items-center gap-2">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{lastUtilityRollLog}</span>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-[#160B0D] border-t border-white/10 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCloseAndPlayPhase}
            className="inline-flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold rounded-md cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Entrar en {meta.title}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
