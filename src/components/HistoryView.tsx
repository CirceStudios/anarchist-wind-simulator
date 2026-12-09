import React, { useMemo, useState } from 'react';
import { Download, History, Trash2 } from 'lucide-react';
import { TRAINING_SCENARIOS } from '../data/scenarios';
import { SimulationHistoryEntry } from '../types/warhammer';
import { exportHistoryAsCsv } from '../utils/historyStorage';
import { L } from '../i18n';

interface HistoryViewProps {
  entries: SimulationHistoryEntry[];
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  entries,
  onDeleteEntry,
  onClearAll,
}) => {
  const [scenarioFilter, setScenarioFilter] = useState<string>('ALL');

  const filtered = useMemo(() => {
    if (scenarioFilter === 'ALL') return entries;
    return entries.filter((e) => e.scenarioId === scenarioFilter);
  }, [entries, scenarioFilter]);

  const stats = useMemo(() => {
    if (filtered.length === 0) {
      return {
        count: 0,
        totalWounds: 0,
        totalKills: 0,
        avgLuckDelta: 0,
        bestEfficiency: 0,
      };
    }
    const totalWounds = filtered.reduce((s, e) => s + e.totalWoundsDealt, 0);
    const totalKills = filtered.reduce((s, e) => s + e.modelsDestroyed, 0);
    const avgLuckDelta =
      filtered.reduce(
        (s, e) => s + (e.totalWoundsDealt - e.expectedWounds),
        0
      ) / filtered.length;
    const bestEfficiency = Math.max(
      ...filtered.map((e) => e.efficiencyPer100Pts)
    );
    return {
      count: filtered.length,
      totalWounds,
      totalKills,
      avgLuckDelta,
      bestEfficiency,
    };
  }, [filtered]);

  const handleDownloadCsv = () => {
    const csv = exportHistoryAsCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anarchist_wind_simulaciones_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header & Actions */}
      <div className="bg-[#1C0E10] border border-white/10 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-wide text-slate-100">
            {L('Historial de Simulaciones', 'Simulation History')}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {L('Registro automático en el navegador con estadísticas de heridas reales, bajas de monigotes y comparación frente a la media teórica.', 'Automatic in-browser log with real wound stats, model casualties and comparison with the theoretical average.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={scenarioFilter}
            onChange={(e) => setScenarioFilter(e.target.value)}
            className="bg-[#140A0B] border border-white/15 rounded-md px-3 py-2 text-xs text-slate-100"
          >
            <option value="ALL">{L('Todos los escenarios (', 'All scenarios (')}{entries.length})</option>
            {TRAINING_SCENARIOS.map((sc) => (
              <option key={sc.id} value={sc.id}>
                #{sc.number} {sc.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#271315] hover:bg-[#3A1A1D] disabled:opacity-40 border border-white/10 rounded-md text-xs font-medium text-slate-200 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>

          <button
            type="button"
            disabled={entries.length === 0}
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-red-600/15 hover:bg-red-600/30 disabled:opacity-40 border border-red-500/30 rounded-md text-xs font-medium text-red-300 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{L('Limpiar Todo', 'Clear All')}</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#1C0E10] border border-white/10 rounded-lg p-4">
          <div className="text-xs text-slate-400">Simulaciones Guardadas</div>
          <div className="font-mono-num text-2xl font-bold text-slate-100 mt-1">
            {stats.count}
          </div>
        </div>
        <div className="bg-[#1C0E10] border border-white/10 rounded-lg p-4">
          <div className="text-xs text-slate-400">Heridas Totales Infligidas</div>
          <div className="font-mono-num text-2xl font-bold text-emerald-400 mt-1">
            {stats.totalWounds}
          </div>
        </div>
        <div className="bg-[#1C0E10] border border-white/10 rounded-lg p-4">
          <div className="text-xs text-slate-400">Monigotes Eliminados</div>
          <div className="font-mono-num text-2xl font-bold text-amber-300 mt-1">
            {stats.totalKills}
          </div>
        </div>
        <div className="bg-[#1C0E10] border border-white/10 rounded-lg p-4">
          <div className="text-xs text-slate-400">{L('Desviación Media vs Esperada', 'Average Deviation vs Expected')}</div>
          <div
            className={`font-mono-num text-2xl font-bold mt-1 ${
              stats.avgLuckDelta >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {stats.avgLuckDelta >= 0 ? '+' : ''}
            {stats.avgLuckDelta.toFixed(1)} H
          </div>
        </div>
      </div>

      {/* Empty State or History Table */}
      {filtered.length === 0 ? (
        <div className="bg-[#1C0E10] border border-white/10 rounded-lg p-12 text-center flex flex-col items-center gap-2">
          <History className="w-8 h-8 text-slate-500" />
          <h3 className="font-display text-xl font-semibold text-slate-200">
            {L('Aún no hay simulaciones registradas', 'No simulations recorded yet')}
          </h3>
          <p className="text-xs text-slate-400 max-w-md">
            {L('Completa una secuencia de combate en el Campo Táctico para que sus estadísticas de heridas, bajas y eficiencia se guarden automáticamente aquí.', 'Complete a combat sequence on the Tactical Field so its wound, casualty and efficiency stats are saved here automatically.')}
          </p>
        </div>
      ) : (
        <div className="bg-[#1C0E10] border border-white/10 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#160B0D] text-slate-400 border-b border-white/10">
                <tr>
                  <th className="py-3 px-4 font-medium">Hora</th>
                  <th className="py-3 px-4 font-medium">{L('Escenario / Objetivo', 'Scenario / Target')}</th>
                  <th className="py-3 px-4 font-medium">{L('Atacante y Formación', 'Attacker and Formation')}</th>
                  <th className="py-3 px-4 font-medium">{L('Fase / Pacto', 'Phase / Pact')}</th>
                  <th className="py-3 px-4 font-medium text-right font-mono-num">
                    Heridas (Real / Esp.)
                  </th>
                  <th className="py-3 px-4 font-medium text-right font-mono-num">
                    Bajas
                  </th>
                  <th className="py-3 px-4 font-medium text-right font-mono-num">
                    H / 100 pts
                  </th>
                  <th className="py-3 px-4 font-medium text-right">{L('Acción', 'Action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filtered.map((item) => {
                  const delta = item.totalWoundsDealt - item.expectedWounds;
                  return (
                    <tr key={item.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4 font-mono-num text-slate-400 whitespace-nowrap">
                        <div>
                          {new Date(item.timestamp).toLocaleTimeString('es-ES', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                        <div className="text-[10px] text-amber-300">
                          Ronda {item.battleRound ?? 1}/5
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-100">
                          {item.scenarioTitle}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {item.targetName} · {item.distanceInches.toFixed(1)}"
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-200">
                          {item.attackerName}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {item.formationName}
                          {item.stratagemUsed ? ` · ${item.stratagemUsed}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                        {item.phase === 'SHOOTING' ? 'Disparo' : 'Combate'} ·{' '}
                        {item.darkPact === 'NONE'
                          ? L('Sin Pacto', 'No Pact')
                          : item.darkPact === 'LETHAL_HITS'
                            ? 'Lethal'
                            : 'Sustained'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num whitespace-nowrap">
                        <span className="font-bold text-slate-100">
                          {item.totalWoundsDealt}
                        </span>{' '}
                        <span className="text-slate-400">
                          / {item.expectedWounds.toFixed(1)}
                        </span>{' '}
                        <span
                          className={
                            delta >= 0 ? 'text-emerald-400' : 'text-red-400'
                          }
                        >
                          ({delta >= 0 ? '+' : ''}
                          {delta.toFixed(1)})
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold text-amber-300">
                        {item.modelsDestroyed}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-slate-200">
                        {item.efficiencyPer100Pts.toFixed(1)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(item.id)}
                          className="p-1.5 rounded hover:bg-red-600/20 text-slate-400 hover:text-red-300 cursor-pointer"
                          title="Eliminar entrada"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
