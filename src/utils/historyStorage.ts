import { SimulationHistoryEntry } from '../types/warhammer';
import { L } from '../i18n';

const STORAGE_KEY = 'anarchist_wind_40k11_history_v1';

export function loadSimulationHistory(): SimulationHistoryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSimulationEntry(
  entry: SimulationHistoryEntry
): SimulationHistoryEntry[] {
  const current = loadSimulationHistory();
  const updated = [entry, ...current].slice(0, 200);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage quota errors
  }
  return updated;
}

export function deleteSimulationEntry(id: string): SimulationHistoryEntry[] {
  const updated = loadSimulationHistory().filter((item) => item.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function clearSimulationHistory(): SimulationHistoryEntry[] {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return [];
}

export function exportHistoryAsCsv(entries: SimulationHistoryEntry[]): string {
  const headers = [
    'Fecha',
    'Ronda',
    'Turno',
    'Escenario',
    L('Facción Enemiga', 'Enemy Faction'),
    L('Formación', 'Formation'),
    L('Unidad Atacante', 'Attacking Unit'),
    'Objetivo',
    'Fase',
    'Pacto Oscuro',
    'Estratagema',
    L('Distancia (pulg)', 'Distance (in)'),
    'Heridas Reales',
    'Heridas Esperadas',
    'Monigotes Eliminados',
    'Heridas Mortales',
    L('Puntos Unidad', 'Unit Points'),
    'CP Gastados',
    'Eficiencia / 100 pts',
  ];
  const rows = entries.map((e) => [
    e.timestamp,
    e.battleRound ?? 1,
    e.activeTurnSide === 'ENEMY' ? 'Enemigo' : 'Anarchist Wind',
    `"${e.scenarioTitle.replace(/"/g, '""')}"`,
    `"${e.enemyFaction.replace(/"/g, '""')}"`,
    `"${e.formationName.replace(/"/g, '""')}"`,
    `"${e.attackerName.replace(/"/g, '""')}"`,
    `"${e.targetName.replace(/"/g, '""')}"`,
    e.phase,
    e.darkPact,
    e.stratagemUsed ?? 'Ninguna',
    e.distanceInches.toFixed(1),
    e.totalWoundsDealt,
    e.expectedWounds.toFixed(1),
    e.modelsDestroyed,
    e.mortalWoundsDealt,
    e.attackerPoints,
    e.cpSpent,
    e.efficiencyPer100Pts.toFixed(2),
  ]);
  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}
