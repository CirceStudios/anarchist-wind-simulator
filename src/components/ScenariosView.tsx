import React from 'react';
import { L } from '../i18n';
import { Map, Play, Shield, Target } from 'lucide-react';
import { ANARCHIST_WIND_UNITS } from '../data/anarchistWindArmy';
import { TRAINING_SCENARIOS } from '../data/scenarios';

interface ScenariosViewProps {
  activeScenarioId: string;
  onSelectScenario: (scenarioId: string) => void;
}

export const ScenariosView: React.FC<ScenariosViewProps> = ({
  activeScenarioId,
  onSelectScenario,
}) => {
  return (
    <div className="flex flex-col gap-5">
      <div className="bg-[#1C0E10] border border-white/10 rounded-lg p-5">
        <h1 className="font-display text-3xl font-bold tracking-wide text-slate-100 text-balance">
          {L('10 Escenarios Completos a 5 Turnos (Ejércitos 1000 pts · Mesa 60"×44")', '10 Full 5-Turn Scenarios (1000 pts Armies · 60"×44" Table)')}
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          {L('Cada escenario despliega un ejército enemigo completo con todas sus peanas individuales sobre mapas oficiales GW (12 ruinas de cobertura y 5 objetivos).', 'Each scenario deploys a full enemy army with all its individual bases on official GW maps (12 cover ruins and 5 objectives).')}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {TRAINING_SCENARIOS.map((sc) => {
          const isActive = sc.id === activeScenarioId;
          const totalEnemyModels = sc.enemies.reduce(
            (sum, e) => sum + e.modelsCount + (e.leaderProfile ? 1 : 0),
            0
          );

          return (
            <div
              key={sc.id}
              className={`bg-[#1C0E10] border rounded-lg p-5 flex flex-col justify-between gap-4 transition-colors ${
                isActive ? 'border-red-500/70' : 'border-white/10'
              }`}
            >
              <div className="flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-400">
                      Escenario {String(sc.number).padStart(2, '0')} · {sc.faction} ·{' '}
                      <span
                        className={
                          sc.difficulty === 'Letal'
                            ? 'text-red-400 font-medium'
                            : sc.difficulty === 'Blindado'
                              ? 'text-amber-300 font-medium'
                              : 'text-slate-300'
                        }
                      >
                        {L(sc.difficulty, ({ Estándar: 'Standard', Exigente: 'Demanding', Blindado: 'Armoured', Letal: 'Lethal' } as const)[sc.difficulty])}
                      </span>
                    </div>
                    <h3 className="font-display text-xl font-semibold text-slate-100 mt-0.5">
                      {sc.title}
                    </h3>
                  </div>

                  <div className="text-right font-mono-num text-xs text-slate-300 shrink-0">
                    <div>{sc.totalEnemyPoints} pts</div>
                    <div className="text-[11px] text-slate-400">{totalEnemyModels} peanas</div>
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  {sc.tacticalBrief}
                </p>

                {/* Complete Enemy Army Roster Preview */}
                <div className="flex flex-col gap-1 bg-[#140A0B] border border-white/10 rounded-md p-2.5">
                  {sc.enemies.map((en) => (
                    <div
                      key={en.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-medium text-slate-100">
                        {en.name}
                      </span>
                      <span className="font-mono-num text-[11px] text-slate-300">
                        R{en.stats.toughness} · Sv{en.stats.save}+
                        {en.stats.invuln ? `/${en.stats.invuln}++` : ''} ·{' '}
                        {en.stats.woundsPerModel}H · {en.points}p
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1 text-slate-300">
                    <Map className="w-3.5 h-3.5 text-amber-400" />
                    {sc.deploymentMap}
                  </span>
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Shield className="w-3.5 h-3.5" />
                    12 Ruinas GW
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <Target className="w-3.5 h-3.5" />
                    5 Objetivos
                  </span>
                  <span>
                    Clave:{' '}
                    {sc.recommendedUnitIds
                      .map(
                        (id) =>
                          ANARCHIST_WIND_UNITS.find((u) => u.id === id)?.name.split(
                            ' ('
                          )[0]
                      )
                      .join(', ')}
                  </span>
                </div>

                <p className="text-[11px] text-slate-400 italic">
                  {sc.rulesHighlight11th}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onSelectScenario(sc.id)}
                className={`w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    : 'bg-red-600 hover:bg-red-500 text-white'
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                <span>
                  {isActive
                    ? L('Escenario Activo (Ir al Tablero)', 'Active Scenario (Go to Board)')
                    : L('Desplegar Ejército Completo (5 Turnos)', 'Deploy Full Army (5 Turns)')}
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
