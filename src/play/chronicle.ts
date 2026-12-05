// Crónica de campaña: tus unidades ganan fama, los caídos se recuerdan y cada batalla
// tiene un motivo. Se guarda en el navegador (localStorage).
import { Game } from './game';

export interface UnitRecord {
  name: string;
  kills: number;
  vehicles: number;
  battles: number;
  falls: number;
}

export interface BattleRecord {
  date: string;
  result: 'victoria' | 'derrota' | 'empate';
  vp: [number, number];
  mission: string;
  mvp?: string;
  fallen: string[];
}

export interface Chronicle {
  units: Record<string, UnitRecord>;
  battles: BattleRecord[];
}

const KEY = 'aw-cronica-v1';

export const DEFAULT_NAMES: Record<string, string> = {
  lord_discordant: 'Vhorrak el Discordante',
  possessed: 'Los Hijos del Eco',
  master_of_possession: 'Sathrax el Poseído',
  legionaries: 'La Guardia de Ceniza',
  master_of_executions: 'Kael Cortacabezas',
  havocs: 'Los Cañones de Ruina',
  chaos_terminators: 'Los Juramentados de Hierro',
  obliterators: 'Los Gemelos de Carne y Forja',
};

export function loadChronicle(): Chronicle {
  let ch: Chronicle = { units: {}, battles: [] };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) ch = JSON.parse(raw);
  } catch {
    /* crónica nueva */
  }
  for (const [id, name] of Object.entries(DEFAULT_NAMES)) {
    ch.units[id] ??= { name, kills: 0, vehicles: 0, battles: 0, falls: 0 };
  }
  return ch;
}

export function saveChronicle(ch: Chronicle) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ch));
  } catch {
    /* sin almacenamiento: la crónica vive solo esta sesión */
  }
}

export function fame(r: UnitRecord): string {
  const t: string[] = [];
  if (r.kills >= 30) t.push('Leyenda del Torbellino');
  else if (r.kills >= 15) t.push('Temidos');
  else if (r.kills >= 5) t.push('Veteranos');
  else if (r.battles > 0) t.push('Sangre nueva');
  if (r.vehicles >= 3) t.push('Cazatanques');
  else if (r.vehicles >= 1) t.push('Rompeblindados');
  if (r.falls >= 3) t.push('Vuelven una y otra vez de la muerte');
  return t.join(' · ') || 'Aún sin historia';
}

const MISSIONS = [
  'Los Ultramarines custodian un depósito de munición en las ruinas de Armageddon. Los Anarchist Wind quieren ese botín... y sus cabezas.',
  'Un relicario imperial cruza el sector bajo escolta. Si caen los cinco objetivos, el relicario es tuyo.',
  'El Capitán Varn ha jurado limpiar el sector de herejes. Demuéstrale que se ha equivocado de sector.',
  'Los espíritus máquina de una vieja forja aún funcionan. Quien controle el terreno, controla la forja.',
  'Una baliza de teletransporte imperial late en el centro de las ruinas. Apágala ocupando el campo.',
];

export function nextMission(ch: Chronicle): string {
  const n = ch.battles.length + 1;
  const last = ch.battles[ch.battles.length - 1];
  const base = MISSIONS[(n - 1) % MISSIONS.length];
  if (!last) return `Batalla 1. ${base}`;
  if (last.result === 'derrota') {
    const fallen = last.fallen.length ? ` Recuerda a ${last.fallen.join(', ')}.` : '';
    return `Batalla ${n} · VENGANZA. La última vez Varn se rió de nosotros (${last.vp[0]}-${last.vp[1]}).${fallen} ${base}`;
  }
  if (last.result === 'victoria') {
    const mvp = last.mvp ? ` ${ch.units[last.mvp]?.name ?? last.mvp} sigue sediento de gloria.` : '';
    return `Batalla ${n}. Varn vuelve con refuerzos tras su humillación (${last.vp[0]}-${last.vp[1]}).${mvp} ${base}`;
  }
  return `Batalla ${n}. Tras las tablas, ambos bandos vuelven al mismo campo. ${base}`;
}

/** Apunta la batalla terminada en la crónica y devuelve el registro. */
export function recordBattle(ch: Chronicle, g: Game): BattleRecord {
  const friendly = Object.values(g.units).filter((u) => u.side === 'P');
  const fallen: string[] = [];
  let mvp: string | undefined;
  let best = 0;
  for (const u of friendly) {
    const r = ch.units[u.id];
    if (!r) continue;
    r.battles += 1;
    r.kills += u.kills;
    r.vehicles += u.vehicles;
    if (u.alive === 0) {
      r.falls += 1;
      fallen.push(r.name);
    }
    const score = u.kills + u.vehicles * 5;
    if (score > best) {
      best = score;
      mvp = u.id;
    }
  }
  const rec: BattleRecord = {
    date: new Date().toLocaleDateString('es-ES'),
    result: g.over?.winner === 'P' ? 'victoria' : g.over?.winner === 'E' ? 'derrota' : 'empate',
    vp: [g.vp.P, g.vp.E],
    mission: g.mission,
    mvp,
    fallen,
  };
  ch.battles.push(rec);
  saveChronicle(ch);
  return rec;
}
