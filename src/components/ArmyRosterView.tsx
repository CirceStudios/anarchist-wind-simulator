import React from 'react';
import { BookOpen, Link2, RotateCcw, ShieldCheck, Wrench } from 'lucide-react';
import {
  ANARCHIST_WIND_BASE_POINTS,
  ANARCHIST_WIND_UNITS,
  DETACHMENT_CODEX_NOTES,
  RENEGADE_ENHANCEMENTS,
  RENEGADE_STRATAGEMS,
  RULES_11TH_SUMMARY,
} from '../data/anarchistWindArmy';
import {
  buildDefaultLoadout,
  getEffectiveLoadout,
  HAVOC_CHAMP_MELEE_OPTIONS,
  HAVOC_CHAMP_RANGED_OPTIONS,
  HAVOC_HEAVY_WEAPON_OPTIONS,
  LEGIONARY_CHAMP_MELEE_OPTIONS,
  LEGIONARY_CHAMP_RANGED_OPTIONS,
  LEGIONARY_ICON_GEAR_OPTIONS,
  LEGIONARY_SPECIAL_SLOT_OPTIONS,
  LEGIONARY_TROOPER_OPTIONS,
  LORD_SECONDARY_OPTIONS,
  resolveUnitConfiguredWeapons,
  TERMINATOR_HEAVY_OPTIONS,
  TERMINATOR_MELEE_OPTIONS,
  TERMINATOR_RANGED_OPTIONS,
} from '../data/wargear';
import {
  FriendlyBoardUnitState,
  HavocChampionMelee,
  HavocChampionRanged,
  HavocHeavyWeapon,
  LegionaryChampionMelee,
  LegionaryChampionRanged,
  LegionaryIconBearerGear,
  LegionarySpecialSlot,
  LegionaryTrooperGear,
  LordSecondaryWeapon,
  TerminatorHeavySlot,
  TerminatorMeleeOption,
  TerminatorRangedOption,
  UnitLoadoutConfig,
} from '../types/warhammer';
import { L } from '../i18n';

interface ArmyRosterViewProps {
  friendlyStates: FriendlyBoardUnitState[];
  enhancementId: string;
  enhancementHolderId: string;
  onSelectEnhancement: (enhId: string, holderId: string) => void;
  onToggleAttachment: (leaderId: string, targetSquadId: string | null) => void;
  onUpdateUnitLoadout: (unitId: string, loadoutPatch: Partial<UnitLoadoutConfig>) => void;
  onUpdateObliteratorProfile: (
    profile: 'focused_warp' | 'warp_hail' | 'warp_rupture'
  ) => void;
  onResetOptimalLoadouts: (unitId?: string) => void;
}

const CUSTOMIZABLE_UNIT_IDS = new Set([
  'master_of_possession',
  'possessed',
  'legionaries',
  'lord_discordant',
  'chaos_terminators',
  'havocs',
  'obliterators',
]);

export const ArmyRosterView: React.FC<ArmyRosterViewProps> = ({
  friendlyStates,
  enhancementId,
  enhancementHolderId,
  onSelectEnhancement,
  onToggleAttachment,
  onUpdateUnitLoadout,
  onUpdateObliteratorProfile,
  onResetOptimalLoadouts,
}) => {
  const selectedEnh = RENEGADE_ENHANCEMENTS.find((e) => e.id === enhancementId);
  const totalPoints = ANARCHIST_WIND_BASE_POINTS + (selectedEnh?.points ?? 0);

  return (
    <div className="flex flex-col gap-6">
      {/* Header & Enhancement Selector */}
      <div className="bg-[#1C0E10] border border-white/10 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-wide text-slate-100 text-balance">
            The Anarchist Wind — Renegade Raiders
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {L('Ejército de Incursión del Comandante Jordi ·', 'Commander Jordi\'s Incursion Army ·')}{' '}
            <span className="font-mono-num text-slate-200 font-semibold">
              {totalPoints} / 1000 pts
            </span>{' '}
            {L('· 3 DP Destacamento · Reglas 11ª Edición', '· 3 DP Detachment · 11th Edition Rules')}
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-slate-400">
              Mejora (25 pts disponibles)
            </span>
            <select
              value={enhancementId}
              onChange={(e) =>
                onSelectEnhancement(e.target.value, enhancementHolderId)
              }
              className="bg-[#140A0B] border border-white/15 rounded-md px-3 py-2 text-xs text-slate-100"
            >
              {RENEGADE_ENHANCEMENTS.map((enh) => (
                <option key={enh.id} value={enh.id}>
                  {enh.name} (+{enh.points} pts)
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs text-slate-400">Portador</span>
            <select
              value={enhancementHolderId}
              onChange={(e) => onSelectEnhancement(enhancementId, e.target.value)}
              className="bg-[#140A0B] border border-white/15 rounded-md px-3 py-2 text-xs text-slate-100"
            >
              <option value="master_of_executions">Master of Executions</option>
              <option value="master_of_possession">Master of Possession</option>
              <option value="lord_discordant">Lord Discordant</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => onResetOptimalLoadouts()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-xs font-semibold cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{L('Restaurar Equipo Óptimo PDF', 'Restore Optimal PDF Wargear')}</span>
          </button>
        </div>
      </div>

      {/* Selected Enhancement & Detachment Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-[#1C0E10] border border-white/10 rounded-lg p-4">
          <h3 className="font-display text-lg font-semibold text-slate-100">
            Raiders and Reavers
          </h3>
          <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
            {L('Todas las armas a distancia de miniaturas HERETIC ASTARTES ganan', 'All ranged weapons of HERETIC ASTARTES models gain')}{' '}
            <strong className="text-slate-100">[ASSAULT]</strong>{L('. Además, si el objetivo está dentro del alcance de un marcador, tus ataques obtienen', '. Also, if the target is within range of a marker, your attacks get')}{' '}
            <strong className="text-emerald-400">+1 FP (AP)</strong>.
          </p>
        </div>

        <div className="bg-[#1C0E10] border border-white/10 rounded-lg p-4">
          <h3 className="font-display text-lg font-semibold text-slate-100">
            Pactos Oscuros (L6+)
          </h3>
          <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
            {L('Al disparar o combatir, elige', 'When shooting or fighting, pick')}{' '}
            <strong className="text-slate-100">[LETHAL HITS]</strong> o{' '}
            <strong className="text-slate-100">[SUSTAINED HITS 1]</strong>{L('. Chequeo de Liderazgo 2D6 ≥ 6+ (con Chaos Icon repite si falla).', '. 2D6 Leadership test ≥ 6+ (re-roll if failed with a Chaos Icon).')}
          </p>
        </div>

        <div className="bg-[#1C0E10] border border-white/10 rounded-lg p-4">
          <h3 className="font-display text-lg font-semibold text-slate-100">
            Mejora Activa: {selectedEnh?.name}
          </h3>
          <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
            {selectedEnh?.summary}
          </p>
        </div>
      </div>

      {/* 8 Unit Datasheets + Interactive Wargear Loadouts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {ANARCHIST_WIND_UNITS.map((unit) => {
          const unitState = friendlyStates.find((s) => s.unitId === unit.id);
          const isLeader = Boolean(unit.canLeadUnitIds?.length);
          const attachedTarget = unitState?.attachedToId;
          const cfg = getEffectiveLoadout(unit.id, unitState);
          const activeWeapons = resolveUnitConfiguredWeapons(unit, unitState);

          return (
            <div
              key={unit.id}
              className="bg-[#1C0E10] border border-white/10 rounded-lg p-4 flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-semibold text-slate-100">
                    {unit.name}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {unit.role} · Peana{' '}
                    {unit.ovalDimsMm
                      ? `${unit.ovalDimsMm[0]}×${unit.ovalDimsMm[1]}mm`
                      : `${unit.baseMm}mm`}{' '}
                    ·{' '}
                    <span className="font-mono-num text-amber-300 font-semibold">
                      {unit.points} pts
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {CUSTOMIZABLE_UNIT_IDS.has(unit.id) && (
                    <button
                      type="button"
                      onClick={() => onResetOptimalLoadouts(unit.id)}
                      title={L("Restaurar equipo óptimo del PDF para esta unidad", 'Restore the optimal PDF wargear for this unit')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border border-white/10 bg-[#271315] text-slate-300 hover:text-amber-200 hover:border-amber-500/40 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{L('Óptimo PDF', 'Optimal PDF')}</span>
                    </button>
                  )}

                  {isLeader && unit.canLeadUnitIds && (
                    <button
                      type="button"
                      onClick={() =>
                        onToggleAttachment(
                          unit.id,
                          attachedTarget ? null : unit.canLeadUnitIds![0]
                        )
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium border cursor-pointer ${
                        attachedTarget
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                          : 'border-white/10 bg-[#271315] text-slate-300 hover:text-white'
                      }`}
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>
                        {attachedTarget
                          ? `Liderando ${attachedTarget === 'legionaries' ? 'Legionaries' : 'Possessed'}`
                          : 'Desacoplado'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Stat Table */}
              <div className="grid grid-cols-6 gap-1 bg-[#140A0B] border border-white/10 rounded p-2 text-center font-mono-num">
                {[
                  ['M', `${unit.stats.movement}"`],
                  ['R', `${unit.stats.toughness}`],
                  ['Sv', `${unit.stats.save}+${unit.stats.invuln ? `/${unit.stats.invuln}++` : ''}`],
                  ['H', `${unit.stats.woundsPerModel}`],
                  ['L', `${unit.stats.leadership}+`],
                  ['CO', `${unit.stats.oc}`],
                ].map(([k, v]) => (
                  <div key={k}>
                    <div className="text-[10px] text-slate-400">{k}</div>
                    <div className="text-xs font-bold text-slate-100">{v}</div>
                  </div>
                ))}
              </div>

              {/* Interactive Wargear Configurator */}
              <div className="bg-[#140A0B] border border-white/10 rounded-md p-3 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <Wrench className="w-3.5 h-3.5" />
                    <span>{L('Equipamiento de Armas (Wargear)', 'Weapon Wargear')}</span>
                  </span>
                  {unit.id === 'master_of_executions' && (
                    <span className="text-[11px] text-slate-400">Equipo fijo</span>
                  )}
                </div>

                {/* Master of Executions */}
                {unit.id === 'master_of_executions' && (
                  <p className="text-xs text-slate-300">
                    1× Bolt pistol + 1× Axe of dismemberment (equipo fijo del dossier, sin opciones sustituibles).
                  </p>
                )}

                {/* Master of Possession */}
                {unit.id === 'master_of_possession' && (
                  <div className="flex flex-col gap-2 text-xs">
                    <p className="text-slate-300">
                      Equipo fijo: Bolt pistol + Rite of Possession + Staff of possession.
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-slate-400">Perfil Rite of Possession:</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout('master_of_possession', {
                              mopRiteMode: 'witchfire',
                            })
                          }
                          className={`px-2.5 py-1 rounded text-xs cursor-pointer ${
                            cfg.mopRiteMode === 'witchfire'
                              ? 'bg-red-600 text-white font-semibold'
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
                          className={`px-2.5 py-1 rounded text-xs cursor-pointer ${
                            cfg.mopRiteMode !== 'witchfire'
                              ? 'bg-red-600 text-white font-semibold'
                              : 'bg-[#271315] text-slate-300'
                          }`}
                        >
                          Focused (F6 D3 Hazardous)
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Possessed */}
                {unit.id === 'possessed' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-300">
                      {L('5× Hideous mutations (arma fija CaC).', '5× Hideous mutations (fixed melee weapon).')}
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.hasChaosIcon ?? true}
                        onChange={(e) =>
                          onUpdateUnitLoadout('possessed', {
                            hasChaosIcon: e.target.checked,
                          })
                        }
                        className="accent-red-600"
                      />
                      <span>{L('Equipar Chaos Icon (repite Pactos L6+)', 'Equip Chaos Icon (re-roll Ld 6+ Pacts)')}</span>
                    </label>
                  </div>
                )}

                {/* Lord Discordant */}
                {unit.id === 'lord_discordant' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-slate-400">
                        {L('Arma Principal (Montura)', 'Main Weapon (Mount)')}
                      </span>
                      <select
                        value={cfg.ldPrimary ?? 'helstalker_autocannon'}
                        onChange={(e) =>
                          onUpdateUnitLoadout('lord_discordant', {
                            ldPrimary: e.target.value as
                              | 'helstalker_autocannon'
                              | 'baleflamer',
                          })
                        }
                        className="bg-[#1C0E10] border border-white/15 rounded px-2 py-1.5 text-xs text-slate-100"
                      >
                        <option value="helstalker_autocannon">
                          Helstalker autocannon (48" F9 D3 · PDF)
                        </option>
                        <option value="baleflamer">
                          {L('Baleflamer (12" D6+3 Torrent · Sin Cob.)', 'Baleflamer (12" D6+3 Torrent · Ignores Cover)')}
                        </option>
                      </select>
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-slate-400">
                        {L('Arma Secundaria (Opcional PDF)', 'Secondary Weapon (Optional PDF)')}
                      </span>
                      <select
                        value={cfg.ldSecondary ?? 'magma_cutter'}
                        onChange={(e) =>
                          onUpdateUnitLoadout('lord_discordant', {
                            ldSecondary: e.target.value as LordSecondaryWeapon,
                          })
                        }
                        className="bg-[#1C0E10] border border-white/15 rounded px-2 py-1.5 text-xs text-slate-100"
                      >
                        {LORD_SECONDARY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <p className="sm:col-span-2 text-[11px] text-slate-400">
                      {L('Cuerpo a cuerpo fijo: Impaler chainglaive ([LANCE]) + Bladed limbs ([EXTRA ATTACKS]).', 'Fixed melee: Impaler chainglaive ([LANCE]) + Bladed limbs ([EXTRA ATTACKS]).')}
                    </p>
                  </div>
                )}

                {/* Legionaries (5 models) */}
                {unit.id === 'legionaries' && (
                  <div className="flex flex-col gap-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                      <label className="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cfg.hasChaosIcon ?? true}
                          onChange={(e) =>
                            onUpdateUnitLoadout('legionaries', {
                              hasChaosIcon: e.target.checked,
                            })
                          }
                          className="accent-red-600"
                        />
                        <span>{L('Chaos Icon en #3 (repite Pactos L6+)', 'Chaos Icon on #3 (re-roll Ld 6+ Pacts)')}</span>
                      </label>
                      <span className="text-[11px] text-slate-400">
                        {L('5 miniaturas configurables', '5 configurable models')}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-slate-400">
                          {L('#1 Aspiring Champion (Disparo)', '#1 Aspiring Champion (Shooting)')}
                        </span>
                        <select
                          value={cfg.legChampionRanged ?? 'plasma_pistol'}
                          onChange={(e) =>
                            onUpdateUnitLoadout('legionaries', {
                              legChampionRanged: e.target
                                .value as LegionaryChampionRanged,
                            })
                          }
                          className="bg-[#1C0E10] border border-white/15 rounded px-2 py-1.5 text-xs text-slate-100"
                        >
                          {LEGIONARY_CHAMP_RANGED_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-slate-400">
                          #1 Aspiring Champion (CaC)
                        </span>
                        <select
                          value={cfg.legChampionMelee ?? 'heavy_melee'}
                          onChange={(e) =>
                            onUpdateUnitLoadout('legionaries', {
                              legChampionMelee: e.target
                                .value as LegionaryChampionMelee,
                            })
                          }
                          className="bg-[#1C0E10] border border-white/15 rounded px-2 py-1.5 text-xs text-slate-100"
                        >
                          {LEGIONARY_CHAMP_MELEE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-slate-400">
                          {L('#2 Especialista / Pesada (1 cada 5)', '#2 Specialist / Heavy (1 per 5)')}
                        </span>
                        <select
                          value={cfg.legSpecialSlot ?? 'heavy_melee'}
                          onChange={(e) =>
                            onUpdateUnitLoadout('legionaries', {
                              legSpecialSlot: e.target
                                .value as LegionarySpecialSlot,
                            })
                          }
                          className="bg-[#1C0E10] border border-white/15 rounded px-2 py-1.5 text-xs text-slate-100"
                        >
                          {LEGIONARY_SPECIAL_SLOT_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-slate-400">
                          {L('#3 Portador de Icono', '#3 Icon Bearer')}
                        </span>
                        <select
                          value={cfg.legIconBearerGear ?? 'plasma_chainsword'}
                          onChange={(e) =>
                            onUpdateUnitLoadout('legionaries', {
                              legIconBearerGear: e.target
                                .value as LegionaryIconBearerGear,
                            })
                          }
                          className="bg-[#1C0E10] border border-white/15 rounded px-2 py-1.5 text-xs text-slate-100"
                        >
                          {LEGIONARY_ICON_GEAR_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-slate-400">#4 Legionario</span>
                        <select
                          value={cfg.legTrooper4 ?? 'chainsword_bolt_pistol'}
                          onChange={(e) =>
                            onUpdateUnitLoadout('legionaries', {
                              legTrooper4: e.target.value as LegionaryTrooperGear,
                            })
                          }
                          className="bg-[#1C0E10] border border-white/15 rounded px-2 py-1.5 text-xs text-slate-100"
                        >
                          {LEGIONARY_TROOPER_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-slate-400">#5 Legionario</span>
                        <select
                          value={cfg.legTrooper5 ?? 'chainsword_bolt_pistol'}
                          onChange={(e) =>
                            onUpdateUnitLoadout('legionaries', {
                              legTrooper5: e.target.value as LegionaryTrooperGear,
                            })
                          }
                          className="bg-[#1C0E10] border border-white/15 rounded px-2 py-1.5 text-xs text-slate-100"
                        >
                          {LEGIONARY_TROOPER_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                )}

                {/* Chaos Terminators (5 models) */}
                {unit.id === 'chaos_terminators' && (() => {
                  const rangedArr = cfg.termRanged ?? [
                    'combi_weapon',
                    'combi_weapon',
                    'combi_weapon',
                    'combi_weapon',
                    'combi_weapon',
                  ];
                  const meleeArr = cfg.termMelee ?? [
                    'power_fist',
                    'chainfist',
                    'power_fist',
                    'power_fist',
                    'power_fist',
                  ];
                  const updateTermModel = (
                    idx: number,
                    field: 'ranged' | 'melee',
                    val: string
                  ) => {
                    if (field === 'ranged') {
                      const next = [...rangedArr] as NonNullable<
                        UnitLoadoutConfig['termRanged']
                      >;
                      next[idx] = val as TerminatorRangedOption;
                      onUpdateUnitLoadout('chaos_terminators', {
                        termRanged: next,
                      });
                    } else {
                      const next = [...meleeArr] as NonNullable<
                        UnitLoadoutConfig['termMelee']
                      >;
                      next[idx] = val as TerminatorMeleeOption;
                      onUpdateUnitLoadout('chaos_terminators', {
                        termMelee: next,
                      });
                    }
                  };

                  return (
                    <div className="flex flex-col gap-2 text-xs">
                      <div className="flex flex-wrap gap-1.5 pb-1 border-b border-white/10">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout(
                              'chaos_terminators',
                              buildDefaultLoadout('chaos_terminators')
                            )
                          }
                          className="px-2 py-1 rounded bg-[#271315] hover:bg-[#3A1A1D] text-amber-200 border border-white/10 text-[11px] cursor-pointer"
                        >
                          {L('Óptimo PDF', 'Optimal PDF')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout('chaos_terminators', {
                              termHeavySlot: 'reaper_autocannon',
                              termRanged: [
                                'combi_bolter',
                                'combi_bolter',
                                'combi_bolter',
                                'combi_bolter',
                                'combi_bolter',
                              ],
                              termMelee: [
                                'power_fist',
                                'power_fist',
                                'power_fist',
                                'accursed_weapon',
                                'accursed_weapon',
                              ],
                              termPaired5: true,
                            })
                          }
                          className="px-2 py-1 rounded bg-[#271315] hover:bg-[#3A1A1D] text-slate-200 border border-white/10 text-[11px] cursor-pointer"
                        >
                          {L('Saturación Bolter + Paired', 'Bolter saturation + Paired')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout('chaos_terminators', {
                              termHeavySlot: 'heavy_flamer',
                              termRanged: [
                                'combi_weapon',
                                'combi_weapon',
                                'combi_weapon',
                                'combi_weapon',
                                'combi_weapon',
                              ],
                              termMelee: [
                                'chainfist',
                                'power_fist',
                                'power_fist',
                                'power_fist',
                                'power_fist',
                              ],
                              termPaired5: false,
                            })
                          }
                          className="px-2 py-1 rounded bg-[#271315] hover:bg-[#3A1A1D] text-slate-200 border border-white/10 text-[11px] cursor-pointer"
                        >
                          Heavy Flamer + Combi
                        </button>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        {[0, 1, 2, 3, 4].map((idx) => (
                          <div
                            key={`term_m_${idx}`}
                            className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center bg-[#1C0E10] border border-white/5 rounded px-2 py-1.5"
                          >
                            <span className="sm:col-span-2 font-mono-num text-[11px] text-slate-400 font-semibold">
                              #{idx + 1} {idx === 0 ? 'Camp.' : 'Term.'}
                            </span>

                            {idx === 0 ? (
                              <div className="sm:col-span-5 flex flex-col gap-1">
                                <select
                                  value={cfg.termHeavySlot ?? 'reaper_autocannon'}
                                  onChange={(e) =>
                                    onUpdateUnitLoadout('chaos_terminators', {
                                      termHeavySlot: e.target
                                        .value as TerminatorHeavySlot,
                                    })
                                  }
                                  className="bg-[#140A0B] border border-white/15 rounded px-1.5 py-1 text-[11px] text-slate-100"
                                >
                                  {TERMINATOR_HEAVY_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                {cfg.termHeavySlot === 'none' && (
                                  <select
                                    value={rangedArr[0]}
                                    onChange={(e) =>
                                      updateTermModel(0, 'ranged', e.target.value)
                                    }
                                    className="bg-[#140A0B] border border-white/15 rounded px-1.5 py-1 text-[11px] text-slate-100"
                                  >
                                    {TERMINATOR_RANGED_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            ) : idx === 4 && cfg.termPaired5 ? (
                              <div className="sm:col-span-10 flex items-center justify-between gap-2 text-[11px] text-amber-200">
                                <span>Paired accursed weapons (A5 F5 FP-2 Twin-linked)</span>
                                <label className="inline-flex items-center gap-1 text-slate-300 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(cfg.termPaired5)}
                                    onChange={(e) =>
                                      onUpdateUnitLoadout('chaos_terminators', {
                                        termPaired5: e.target.checked,
                                      })
                                    }
                                    className="accent-red-600"
                                  />
                                  <span>Paired</span>
                                </label>
                              </div>
                            ) : (
                              <select
                                value={rangedArr[idx]}
                                onChange={(e) =>
                                  updateTermModel(idx, 'ranged', e.target.value)
                                }
                                className="sm:col-span-5 bg-[#140A0B] border border-white/15 rounded px-1.5 py-1 text-[11px] text-slate-100"
                              >
                                {TERMINATOR_RANGED_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            )}

                            {!(idx === 4 && cfg.termPaired5) && (
                              <div className="sm:col-span-5 flex items-center gap-1.5">
                                <select
                                  value={meleeArr[idx]}
                                  onChange={(e) =>
                                    updateTermModel(idx, 'melee', e.target.value)
                                  }
                                  className="flex-1 bg-[#140A0B] border border-white/15 rounded px-1.5 py-1 text-[11px] text-slate-100"
                                >
                                  {TERMINATOR_MELEE_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                {idx === 4 && (
                                  <label
                                    title={L("Cambiar arma de disparo y CaC por Paired accursed weapons", 'Swap shooting and melee weapon for Paired accursed weapons')}
                                    className="inline-flex items-center gap-1 text-[10px] text-slate-300 cursor-pointer shrink-0"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={Boolean(cfg.termPaired5)}
                                      onChange={(e) =>
                                        onUpdateUnitLoadout('chaos_terminators', {
                                          termPaired5: e.target.checked,
                                        })
                                      }
                                      className="accent-red-600"
                                    />
                                    <span>Pair</span>
                                  </label>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Havocs (Champion + 4 Heavy Weapons) */}
                {unit.id === 'havocs' && (() => {
                  const heavySlots = cfg.havocHeavySlots ?? [
                    'havoc_lascannon',
                    'havoc_lascannon',
                    'havoc_autocannon',
                    'havoc_autocannon',
                  ];
                  const updateHavocSlot = (slotIdx: number, val: HavocHeavyWeapon) => {
                    const next = [...heavySlots] as NonNullable<
                      UnitLoadoutConfig['havocHeavySlots']
                    >;
                    next[slotIdx] = val;
                    onUpdateUnitLoadout('havocs', { havocHeavySlots: next });
                  };
                  const setAllHeavy = (w: HavocHeavyWeapon) =>
                    onUpdateUnitLoadout('havocs', {
                      havocHeavySlots: [w, w, w, w],
                    });

                  return (
                    <div className="flex flex-col gap-2.5 text-xs">
                      <div className="flex flex-wrap gap-1.5 pb-1.5 border-b border-white/10">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUnitLoadout('havocs', {
                              havocHeavySlots: [
                                'havoc_lascannon',
                                'havoc_lascannon',
                                'havoc_autocannon',
                                'havoc_autocannon',
                              ],
                            })
                          }
                          className="px-2 py-1 rounded bg-[#271315] hover:bg-[#3A1A1D] text-amber-200 border border-white/10 text-[11px] cursor-pointer"
                        >
                          {L('Óptimo PDF (2 Las + 2 Auto)', 'Optimal PDF (2 Las + 2 Auto)')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAllHeavy('havoc_lascannon')}
                          className="px-2 py-1 rounded bg-[#271315] hover:bg-[#3A1A1D] text-slate-200 border border-white/10 text-[11px] cursor-pointer"
                        >
                          4× Lascannon
                        </button>
                        <button
                          type="button"
                          onClick={() => setAllHeavy('havoc_autocannon')}
                          className="px-2 py-1 rounded bg-[#271315] hover:bg-[#3A1A1D] text-slate-200 border border-white/10 text-[11px] cursor-pointer"
                        >
                          4× Autocannon
                        </button>
                        <button
                          type="button"
                          onClick={() => setAllHeavy('havoc_reaper_chaincannon')}
                          className="px-2 py-1 rounded bg-[#271315] hover:bg-[#3A1A1D] text-slate-200 border border-white/10 text-[11px] cursor-pointer"
                        >
                          4× Chaincannon (32 tir.)
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] text-slate-400">
                            {L('#1 Havoc Champion (Disparo)', '#1 Havoc Champion (Shooting)')}
                          </span>
                          <select
                            value={cfg.havocChampRanged ?? 'plasma_gun'}
                            onChange={(e) =>
                              onUpdateUnitLoadout('havocs', {
                                havocChampRanged: e.target
                                  .value as HavocChampionRanged,
                              })
                            }
                            className="bg-[#1C0E10] border border-white/15 rounded px-2 py-1.5 text-xs text-slate-100"
                          >
                            {HAVOC_CHAMP_RANGED_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] text-slate-400">
                            #1 Havoc Champion (CaC)
                          </span>
                          <select
                            value={cfg.havocChampMelee ?? 'power_fist'}
                            onChange={(e) =>
                              onUpdateUnitLoadout('havocs', {
                                havocChampMelee: e.target
                                  .value as HavocChampionMelee,
                              })
                            }
                            className="bg-[#1C0E10] border border-white/15 rounded px-2 py-1.5 text-xs text-slate-100"
                          >
                            {HAVOC_CHAMP_MELEE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </label>

                        {[0, 1, 2, 3].map((slotIdx) => (
                          <label key={`hav_slot_${slotIdx}`} className="flex flex-col gap-1">
                            <span className="text-[11px] text-slate-400">
                              #{slotIdx + 2} {L('Havoc Arma Pesada', 'Havoc Heavy Weapon')}
                            </span>
                            <select
                              value={heavySlots[slotIdx]}
                              onChange={(e) =>
                                updateHavocSlot(
                                  slotIdx,
                                  e.target.value as HavocHeavyWeapon
                                )
                              }
                              className="bg-[#1C0E10] border border-white/15 rounded px-2 py-1.5 text-xs text-slate-100"
                            >
                              {HAVOC_HEAVY_WEAPON_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Obliterators */}
                {unit.id === 'obliterators' && (
                  <div className="flex flex-col gap-2 text-xs">
                    <p className="text-slate-300">
                      Equipo fijo: 2× Fleshmetal guns + 2× Crushing fists. Perfil preseleccionado:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['focused_warp', 'Focused (F12 Melta 2)'],
                          ['warp_hail', 'Warp Hail (F8 Sust.)'],
                          ['warp_rupture', 'Warp Rupture (Torrent)'],
                        ] as const
                      ).map(([prof, lbl]) => (
                        <button
                          key={prof}
                          type="button"
                          onClick={() => onUpdateObliteratorProfile(prof)}
                          className={`px-2.5 py-1 rounded text-xs cursor-pointer ${
                            (unitState?.obliteratorProfile ?? 'focused_warp') === prof
                              ? 'bg-red-600 text-white font-semibold'
                              : 'bg-[#271315] text-slate-300'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Active Weapons Table (Reflects live Wargear Configuration) */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-slate-400 border-b border-white/10">
                      <th className="py-1 font-medium">Armamento Activo</th>
                      <th className="py-1 font-mono-num text-center">Alc</th>
                      <th className="py-1 font-mono-num text-center">A</th>
                      <th className="py-1 font-mono-num text-center">HP</th>
                      <th className="py-1 font-mono-num text-center">F</th>
                      <th className="py-1 font-mono-num text-center">FP</th>
                      <th className="py-1 font-mono-num text-center">D</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 font-mono-num">
                    {activeWeapons.map((w) => (
                      <tr key={w.id} className="text-slate-200">
                        <td className="py-1.5 pr-2 font-sans">
                          <div>{w.name}</div>
                          {w.abilities.length > 0 && (
                            <div className="text-[10px] text-amber-300/90 font-mono-num">
                              {w.abilities.join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="py-1.5 text-center">
                          {w.rangeInches === 0 ? 'CaC' : `${w.rangeInches}"`}
                        </td>
                        <td className="py-1.5 text-center">{w.attacks}</td>
                        <td className="py-1.5 text-center">
                          {w.skill === null ? 'Auto' : `${w.skill}+`}
                        </td>
                        <td className="py-1.5 text-center">{w.strength}</td>
                        <td className="py-1.5 text-center">{w.ap}</td>
                        <td className="py-1.5 text-center">{w.damage}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Special Rules */}
              <div className="pt-2 border-t border-white/10 flex flex-col gap-1">
                {unit.specialRules.map((r) => (
                  <p key={r.name} className="text-xs text-slate-300">
                    <ShieldCheck className="w-3.5 h-3.5 text-red-400 inline mr-1.5 -mt-0.5" />
                    <strong className="text-slate-100">{r.name}:</strong>{' '}
                    {r.summary}
                  </p>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* All 11 Stratagems from PDF */}
      <div className="bg-[#1C0E10] border border-white/10 rounded-lg p-5">
        <h2 className="font-display text-xl font-semibold text-slate-100 mb-3">
          {L('Estratagemas Completas del Dossier PDF (Renegade Raiders + Básicas 11ª Ed.)', 'Full PDF Dossier Stratagems (Renegade Raiders + 11th Ed. Core)')}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {RENEGADE_STRATAGEMS.map((st) => (
            <div
              key={st.id}
              className="bg-[#140A0B] border border-white/10 rounded-md p-3.5 flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-red-300">
                  {st.name} ({st.cpCost} CP)
                </h4>
                <span className="text-[10px] font-mono-num text-amber-300">
                  {st.source} · p.{st.pdfPage}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">{st.whenText}</p>
              <p className="text-xs text-slate-200 leading-relaxed">{st.summary}</p>
              <p className="text-[11px] text-emerald-300/90 italic">{st.pdfTip}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Turn-by-Turn Anarchist Gameplan */}
      <div className="bg-[#1C0E10] border border-white/10 rounded-lg p-5">
        <h2 className="font-display text-xl font-semibold text-slate-100 mb-3">
          Plan de Batalla Turno a Turno (Dossier The Anarchist Wind)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {DETACHMENT_CODEX_NOTES.turnChecklist.map((step) => (
            <div
              key={step.turn}
              className="bg-[#140A0B] border border-white/10 rounded-md p-3.5"
            >
              <h4 className="text-xs font-semibold text-amber-300">{step.turn}</h4>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{step.plan}</p>
            </div>
          ))}
        </div>
      </div>

      {/* 11th Edition Rules Reference */}
      <div className="bg-[#1C0E10] border border-white/10 rounded-lg p-5">
        <div className="flex items-center gap-2 mb-3">
          <BookOpen className="w-4 h-4 text-amber-400" />
          <h2 className="font-display text-xl font-semibold text-slate-100">
            {L('Resumen de Reglas de Warhammer 40K 11ª Edición Integradas', 'Summary of Integrated Warhammer 40K 11th Edition Rules')}
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {RULES_11TH_SUMMARY.map((rule) => (
            <div
              key={rule.title}
              className="bg-[#140A0B] border border-white/10 rounded-md p-3.5"
            >
              <h4 className="text-xs font-semibold text-amber-300">
                {rule.title}
              </h4>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                {rule.detail}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
