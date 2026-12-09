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
import { L } from '../i18n';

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
    title: L('Fase de Despliegue Alternado', 'Alternating Deployment Phase'),
    subtitle: L('Coloca 1 unidad tuya, la IA coloca 1 unidad suya hasta agotarse', 'Place 1 of your units, the AI places 1 of its own until exhausted'),
    color: 'text-amber-300',
    ruleSummary:
      L('Despliega dentro de tu zona roja marcada en el mapa. Las unidades en Deep Strike esperan al Turno 2+.', 'Deploy inside your red zone marked on the map. Units in Deep Strike wait until Turn 2+.'),
  },
  SCOUT: {
    title: 'Pre-Batalla · Scouts 6" (Mark of the Hound)',
    subtitle: L('Movimiento gratuito de vanguardia antes de la Ronda 1', 'Free vanguard move before Round 1'),
    color: 'text-emerald-300',
    ruleSummary:
      'Tu unidad portadora de Mark of the Hound puede adelantarse hasta 6.0" gratuitos antes del primer turno para tomar cobertura u objetivos.',
  },
  COMMAND: {
    title: L('Fase de Mando', 'Command Phase'),
    subtitle: L('+1 CP para Anarchist Wind · Chequeos de Mando y Primaria', '+1 CP for the Anarchist Wind · Command and Primary checks'),
    color: 'text-amber-300',
    ruleSummary:
      L('Recibes +1 CP al inicio de la Fase de Mando (¡y otro +1 CP al iniciar la Fase de Mando enemiga!). Tira Despot\'s Claim si lo equipas y puntúa objetivos desde la Ronda 2.', 'You receive +1 CP at the start of the Command Phase (and another +1 CP at the start of the enemy Command Phase!). Roll Despot\'s Claim if equipped and score objectives from Round 2.'),
  },
  MOVEMENT: {
    title: L('Fase de Movimiento', 'Movement Phase'),
    subtitle: L('Movimiento M", Avances (1D6) y Llegada de Deep Strike (Turno 2+)', 'M" Movement, Advances (1D6) and Deep Strike Arrival (Turn 2+)'),
    color: 'text-sky-300',
    ruleSummary:
      L('Total Mobility [ASSAULT] permite Avanzar y seguir disparando con TODO tu ejército. Possessed (+MoP) suman +1 a Avance. Lord Discordant mueve 20" con Warpcharged Engines (1 CP).', 'Total Mobility [ASSAULT] lets your WHOLE army Advance and keep shooting. Possessed (+MoP) add +1 to the Advance. The Lord Discordant moves 20" with Warpcharged Engines (1 CP).'),
  },
  SHOOTING: {
    title: L('Fase de Disparo', 'Shooting Phase'),
    subtitle: 'Fuego completo · [ASSAULT] · Corrupt Machine Spirits · Granadas',
    color: 'text-red-300',
    ruleSummary:
      L('Recuerda +1 FP contra enemigos sobre marcadores de objetivo, Stabilisation Talons de los Havocs contra cobertura (-1 Hit) y Granadas (1 CP) a ≤8" con Legionaries/MoE.', 'Remember +1 AP against enemies on objective markers, the Havocs\' Stabilisation Talons against cover (-1 Hit) and Grenades (1 CP) within 8" with Legionaries/MoE.'),
  },
  CHARGE: {
    title: L('Fase de Carga', 'Charge Phase'),
    subtitle: L('Tiradas 2D6 para trabar a ≤2.0" · Reavers\' Haste', '2D6 rolls to engage within 2.0" · Reavers\' Haste'),
    color: 'text-amber-300',
    ruleSummary:
      L('Las unidades que declaran Carga tiran 2D6 (+1 con Daemonkin en Possessed, +1 vs objetivo con Reavers\' Haste). IMPORTANTE: en la Fase de Combate las unidades enemigas supervivientes devolverán el golpe!', 'Units declaring a Charge roll 2D6 (+1 with Daemonkin on Possessed, +1 vs objective with Reavers\' Haste). IMPORTANT: in the Fight Phase surviving enemy units will strike back!'),
  },
  FIGHT: {
    title: L('Fase de Combate (Cuerpo a Cuerpo)', 'Fight Phase (Melee)'),
    subtitle: L('Fights First (Cargas) + Contraataque Enemigo Obligatorio', 'Fights First (Charges) + Mandatory Enemy Counter-attack'),
    color: 'text-red-400',
    ruleSummary:
      L('Primero golpean tus unidades que Cargaron este turno. Después de cada combate, cualquier unidad enemiga viva a ≤2.0" DEVUELVE EL GOLPE en tu mismo turno!', 'Your units that Charged this turn strike first. After each fight, any live enemy unit within 2.0" STRIKES BACK in your own turn!'),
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
      setBattleshockLog(L('Ninguna unidad por debajo de la mitad de efectivos: todos superan moral.', 'No unit is Below Half-strength: everyone passes morale.'));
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
              Ronda {battleRound} {L('/ 5 · Turno Anarchist Wind', '/ 5 · Anarchist Wind Turn')}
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
                {L('El portador de', 'The bearer of')} <strong>Mark of the Hound</strong> ({ANARCHIST_WIND_UNITS.find((u) => u.id === enhancementHolderId)?.name}{L(') tiene su halo de', ') has its halo of')} <strong>6.0"</strong> {L('desbloqueado en el tablero.', 'unlocked on the board.')}
              </span>
            </div>
          )}

          {turnPhase === 'COMMAND' && (
            <div className="flex flex-col gap-2.5">
              <div className="bg-amber-950/20 border border-amber-500/35 rounded-md p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-amber-200">
                  <Crown className="w-4 h-4" />
                  <span>{L('+1 CP recibido al inicio de tu Fase de Mando (Total:', '+1 CP received at the start of your Command Phase (Total:')} {cpRemaining} CP).</span>
                </div>
              </div>

              {enhancementId === 'despots_claim' && (
                <div className="bg-[#140A0B] border border-white/10 rounded-md p-3 flex items-center justify-between gap-3">
                  <div>
                    <strong className="text-slate-100 block">
                      Despot&apos;s Claim (1D6 · 5+ otorga +1 CP)
                    </strong>
                    <span className="text-slate-400">
                      {L('+1 al dado si el portador está a ≤12" de la zona enemiga.', '+1 to the die if the bearer is within 12" of the enemy zone.')}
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
                    {L('Chequeos de Acobardamiento (Battle-shock · L6+)', 'Battle-shock Tests (Ld 6+)')}
                  </strong>
                  <span className="text-slate-400">
                    {unitsBelowHalf.length > 0
                      ? L(`${unitsBelowHalf.length} unidad(es) bajo la mitad de efectivos requieren 2D6 ≥ 6+.`, `${unitsBelowHalf.length} unit(s) Below Half-strength require 2D6 ≥ 6+.`)
                      : L('Todas tus unidades mantienen >50% de fuerza.', 'All your units keep >50% strength.')}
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
                <span>{L('Tiradas Rápidas de Avance (todas tus armas tienen [ASSAULT]):', 'Quick Advance Rolls (all your weapons have [ASSAULT]):')}</span>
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
                                ? L(' (+1 Daemonkin al Avanzar)', '(+1 Daemonkin when Advancing)')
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
                  <strong>{L('En Reserva Deep Strike:', 'In Deep Strike Reserves:')}</strong>{' '}
                  {reserveUnits.map((u) => u.name).join(', ')} —{' '}
                  {battleRound >= 2
                    ? L('¡YA puedes desplegarlas en el mapa a >9.0" de enemigos!', 'You can NOW deploy them on the map >9.0" from enemies!')
                    : L('Se desbloquean en el Turno 2.', 'They unlock on Turn 2.')}
                </div>
              )}
            </div>
          )}

          {turnPhase === 'SHOOTING' && (
            <div className="bg-red-950/20 border border-red-500/35 rounded-md p-3 flex flex-col gap-1.5 text-slate-200">
              <div className="font-semibold text-red-300 flex items-center gap-1.5">
                <Flame className="w-4 h-4" />
                <span>{L('Lista de Disparo Táctico', 'Tactical Shooting List')}</span>
              </div>
              <p>
                {L('• El', '• The')} <strong>Lord Discordant</strong> {L('a ≤12" de un VEHICLE dispara automáticamente', 'within 12" of a VEHICLE automatically fires')}{' '}
                <em>Corrupt Machine Spirits</em> {L('y marca', 'and marks')} <em>Spirit Thief</em>.
              </p>
              <p>
                • <strong>Legionaries / MoE</strong> {L('a ≤8" pueden usar', 'within 8" can use')} <strong>Granadas (1 CP)</strong>{' '}
                {L('para 6D6 Mortales a 4+.', 'for 6D6 Mortal Wounds on 4+.')}
              </p>
            </div>
          )}

          {turnPhase === 'CHARGE' && (
            <div className="flex flex-col gap-2.5">
              <div className="bg-amber-950/25 border border-amber-500/40 rounded p-3 flex items-center gap-2 text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {L('Recuerda: toda unidad enemiga que sobreviva a tu carga', 'Remember: every enemy unit that survives your charge')}{' '}
                  <strong>{L('devolverá el golpe en CaC', 'will strike back in melee')}</strong> {L('en esta misma ronda!', 'this very round!')}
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
                            ? L(`Carga: ${st.chargeRollTotal}"`, `Charge: ${st.chargeRollTotal}"`)
                            : blocked
                              ? L('Avanzó (Requiere Reavers Haste)', 'Advanced (Requires Reavers\' Haste)')
                              : L('Listo para 2D6 Carga', 'Ready for 2D6 Charge')}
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
                        <span>{st.chargeRollTotal > 0 ? 'Repetir' : L('Cargar 2D6', 'Charge 2D6')}</span>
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
                <span>{L('Secuencia de Combate 11ª Ed. (Con Respuesta Enemiga)', '11th Ed. Combat Sequence (With Enemy Response)')}</span>
              </div>
              <p>
                {L('1. Resuelve tus ataques paso a paso (Pacto → Impactar → Herir → Salvaciones) con', '1. Resolve your attacks step by step (Pact → Hit → Wound → Saves) with')}{' '}
                <em>Unholy Bloodshed</em>, <em>Veterans</em> y <em>Trophy Taker</em>.
              </p>
              <p>
                {L('2. Si quedan enemigos vivos a ≤2.0", se abrirá automáticamente la', '2. If live enemies remain within 2.0", the')}{' '}
                <strong>{L('Respuesta Enemiga en CaC', 'Enemy Melee Response')}</strong> {L('para tirar sus golpes contra tus peanas!', 'opens automatically to roll their blows against your bases!')}
              </p>
              <p>
                {L('3. Al terminar puedes gastar 1 CP en', '3. When done you can spend 1 CP on')} <em>Opportunistic Raiders</em> {L('para mover 6" (o 12" el Lord Discordant).', 'to move 6" (or 12" the Lord Discordant).')}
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
            <span>{L('Entrar en', 'Enter')} {meta.title}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
