// Crónica de campaña: tus unidades ganan fama, los caídos se recuerdan y cada batalla
// tiene un motivo. Se guarda en el navegador (localStorage).
import { Game } from './game';
import { L } from '../i18n';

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
  rival?: string; // facción rival
  boss?: string; // su comandante
}

export interface Chronicle {
  units: Record<string, UnitRecord>;
  battles: BattleRecord[];
}

const KEY = 'aw-cronica-v1';

export const DEFAULT_NAMES: Record<string, string> = {
  get lord_discordant() { return L('Vhorrak el Discordante', 'Vhorrak the Discordant'); },
  get possessed() { return L('Los Hijos del Eco', 'The Echo-Born'); },
  get master_of_possession() { return L('Sathrax el Poseído', 'Sathrax the Possessed'); },
  get legionaries() { return L('La Guardia de Ceniza', 'The Ash Guard'); },
  get master_of_executions() { return L('Kael Cortacabezas', 'Kael Skulltaker'); },
  get havocs() { return L('Los Cañones de Ruina', 'The Ruin Cannons'); },
  get chaos_terminators() { return L('Los Juramentados de Hierro', 'The Iron-Sworn'); },
  get obliterators() { return L('Los Gemelos de Carne y Forja', 'The Flesh-and-Forge Twins'); },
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
  if (r.kills >= 30) t.push(L('Leyenda del Torbellino', 'Legend of the Maelstrom'));
  else if (r.kills >= 15) t.push(L('Temidos', 'Feared'));
  else if (r.kills >= 5) t.push(L('Veteranos', 'Veterans'));
  else if (r.battles > 0) t.push(L('Sangre nueva', 'Fresh blood'));
  if (r.vehicles >= 3) t.push(L('Cazatanques', 'Tank-hunters'));
  else if (r.vehicles >= 1) t.push(L('Rompeblindados', 'Armor-breakers'));
  if (r.falls >= 3) t.push(L('Vuelven una y otra vez de la muerte', 'Returned from death time and again'));
  return t.join(' · ') || L('Aún sin historia', 'Untested');
}

const MISSIONS = [
  () => L('{army} custodian un depósito de munición en las ruinas de Armageddon. Los Anarchist Wind quieren ese botín... y sus cabezas.', '{army} guard an ammunition depot in the ruins of Armageddon. The Anarchist Wind want that plunder... and their heads.'),
  () => L('Un relicario imperial cruza el sector bajo escolta. Si caen los cinco objetivos, el relicario es tuyo.', 'An Imperial reliquary is crossing the sector under escort. Take the five objectives and the reliquary is yours.'),
  () => L('{boss} ha jurado limpiar el sector de herejes. Demuéstrale que se ha equivocado de sector.', '{boss} has sworn to purge this sector of heretics. Show him he picked the wrong sector.'),
  () => L('Los espíritus máquina de una vieja forja aún funcionan. Quien controle el terreno, controla la forja.', 'The machine spirits of an ancient forge still stir. Whoever holds the ground claims the forge.'),
  () => L('Una baliza de teletransporte imperial late en el centro de las ruinas. Apágala ocupando el campo.', 'An Imperial teleport homer pulses in the center of the ruins. Silence it by taking the field.'),
];

/** Informe de la próxima batalla contra `army` (facción) dirigida por `boss`. */
export function nextMission(ch: Chronicle, army = 'Space Marines', boss = L('Capitán de los Ultramarines', 'Ultramarines Captain')): string {
  const n = ch.battles.length + 1;
  const last = ch.battles[ch.battles.length - 1];
  const base = MISSIONS[(n - 1) % MISSIONS.length]().replace('{army}', L(`Los ${army}`, `The ${army}`)).replace('{boss}', boss);
  const rematch = !!last && (last.rival ?? 'Space Marines') === army;
  const lastBoss = last?.boss ?? L('Capitán de los Ultramarines', 'Ultramarines Captain');
  if (last && !rematch) {
    return L(
      `Batalla ${n}. Nuevo enemigo: ${army}, a las órdenes de ${boss}.${last.result === 'derrota' ? ` La herida de la última derrota (${last.vp[0]}-${last.vp[1]}) aún escuece: descárgala aquí.` : ''} ${base}`,
      `Battle ${n}. New enemy: ${army}, led by ${boss}.${last.result === 'derrota' ? ` The sting of the last defeat (${last.vp[0]}-${last.vp[1]}) still burns: unleash it here.` : ''} ${base}`,
    );
  }
  if (!last) return L(`Batalla 1. ${base}`, `Battle 1. ${base}`);
  if (last.result === 'derrota') {
    const fallen = last.fallen.length ? L(` Recuerda a ${last.fallen.join(', ')}.`, ` Remember ${last.fallen.join(', ')}.`) : '';
    return L(
      `Batalla ${n} · VENGANZA. La última vez ${lastBoss} se rió de nosotros (${last.vp[0]}-${last.vp[1]}).${fallen} ${base}`,
      `Battle ${n} · VENGEANCE. Last time ${lastBoss} laughed at us (${last.vp[0]}-${last.vp[1]}).${fallen} ${base}`,
    );
  }
  if (last.result === 'victoria') {
    const mvp = last.mvp ? L(` ${ch.units[last.mvp]?.name ?? last.mvp} sigue sediento de gloria.`, ` ${ch.units[last.mvp]?.name ?? last.mvp} still hungers for glory.`) : '';
    return L(
      `Batalla ${n}. ${lastBoss} vuelve con refuerzos tras su humillación (${last.vp[0]}-${last.vp[1]}).${mvp} ${base}`,
      `Battle ${n}. ${lastBoss} returns with reinforcements after his humiliation (${last.vp[0]}-${last.vp[1]}).${mvp} ${base}`,
    );
  }
  return L(
    `Batalla ${n}. Tras las tablas, ambos bandos vuelven al mismo campo. ${base}`,
    `Battle ${n}. After the draw, both sides return to the same battlefield. ${base}`,
  );
}

/** Apunta la batalla terminada en la crónica y devuelve el registro. */
export function recordBattle(ch: Chronicle, g: Game, rival?: string, boss?: string): BattleRecord {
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
    date: new Date().toLocaleDateString(L('es-ES', 'en-US')),
    result: g.over?.winner === 'P' ? 'victoria' : g.over?.winner === 'E' ? 'derrota' : 'empate',
    vp: [g.vp.P, g.vp.E],
    mission: g.mission,
    mvp,
    fallen,
    rival,
    boss,
  };
  ch.battles.push(rec);
  saveChronicle(ch);
  return rec;
}
