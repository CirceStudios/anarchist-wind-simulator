// Tu legión con historia: cada unidad gana experiencia, sube de rango, recibe la Marca de un dios y mejoras de su
// rama, cae en batalla y, a cambio de mucha disformidad, vuelve… con una secuela.
import { DEFAULT_NAMES, loadChronicle } from './chronicle';
import type { Game } from './game';
import { GOD_INFO, God, RIVAL, saveTemple, temple, VetUnit } from './templo';
import { FX, SEQ_BAD, SEQ_GOOD, TREE } from './vetFx';
import { SIEGE_NAMES } from '../data/siegeLegion';

export const RANKS = ['Iniciado', 'Ensangrentado', 'Veterano de la Disformidad', 'Campeón', 'Ascensión'];
export const RANK_XP = [0, 6, 16, 31, 51];
export const UNIT_IDS = Object.keys(DEFAULT_NAMES);
/** Tus unidades con historia: las iniciales y las compradas en el comercio de la Cruzada. */
export const legionIds = () => [...UNIT_IDS, ...Object.keys(legion()).filter((id) => !UNIT_IDS.includes(id))];

export const rankOf = (xp: number) => RANK_XP.filter((t) => xp >= t).length - 1;
export const nextXp = (xp: number) => RANK_XP[rankOf(xp) + 1] ?? null;
export const reviveCost = (u: VetUnit) => 6 + 6 * rankOf(u.xp);
export const MARK_FAVOR = 5;

export function unitName(id: string): string {
  return loadChronicle().units[id]?.name ?? DEFAULT_NAMES[id] ?? SIEGE_NAMES[id] ?? id;
}

export function legion(): Record<string, VetUnit> {
  const d = temple();
  d.units ??= {};
  for (const id of UNIT_IDS) d.units[id] ??= { xp: 0, ups: [], seq: [], fallen: false, deaths: 0, battles: 0 };
  return d.units;
}
export const warp = () => temple().warp ?? 0;

/** Lo que la batalla recibe: mejoras y secuelas de cada unidad viva (los caídos luchan como reemplazos sin nombre). */
export function vetsForBattle(): Record<string, string[]> | undefined {
  const out: Record<string, string[]> = {};
  for (const [id, u] of Object.entries(legion())) {
    if (u.fallen) continue;
    const keys = [...u.ups, ...u.seq, ...(u.gear ?? [])];
    if (keys.length) out[id] = keys;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Puntos de mejora sin gastar: uno por rango por encima de Iniciado. */
export const freePoints = (u: VetUnit) => rankOf(u.xp) - u.ups.length;

export function canMark(u: VetUnit) {
  return !u.mark && !u.fallen && rankOf(u.xp) >= 1;
}

/** La Marca de un dios: abre su rama (y le complace), y su rival lo toma como una afrenta. */
export function setMark(id: string, god: God) {
  const u = legion()[id];
  if (!canMark(u)) return false;
  u.mark = god;
  const d = temple();
  d.favor[god] = Math.min(100, d.favor[god] + MARK_FAVOR);
  d.favor[RIVAL[god]] = Math.max(0, d.favor[RIVAL[god]] - MARK_FAVOR);
  saveTemple(true);
  return true;
}

/** Estado de una mejora del árbol para esa unidad. */
export function upState(u: VetUnit, key: string): 'tiene' | 'disponible' | 'rango' | 'cerrada' | 'bloqueada' {
  if (u.ups.includes(key)) return 'tiene';
  const god = (Object.keys(TREE) as God[]).find((g) => TREE[g].includes(key))!;
  if (!u.mark || u.mark !== god) return 'cerrada';
  const tier = TREE[god].indexOf(key) + 1;
  if (tier > 1 && !u.ups.includes(TREE[god][tier - 2])) return 'bloqueada';
  if (rankOf(u.xp) < tier || freePoints(u) <= 0) return 'rango';
  return u.fallen ? 'bloqueada' : 'disponible';
}

export function takeUp(id: string, key: string) {
  const u = legion()[id];
  if (upState(u, key) !== 'disponible') return false;
  u.ups = [...u.ups, key];
  saveTemple(true);
  return true;
}

/** Resucitar a un caído: cuesta disformidad y vuelve con una secuela al azar (buena o mala, a partes iguales). */
export function revive(id: string): string | null {
  const u = legion()[id];
  const cost = reviveCost(u);
  const d = temple();
  if (!u.fallen || warp() < cost) return null;
  d.warp = warp() - cost;
  const pool = Math.random() < 0.5 ? SEQ_GOOD : SEQ_BAD;
  const fresh = pool.filter((k) => !u.seq.includes(k));
  const seq = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length || pool.length))];
  u.seq = [...u.seq, seq];
  u.fallen = false;
  saveTemple(true);
  return seq;
}

/**
 * Al acabar una batalla libre: experiencia para cada unidad con nombre, ascensos, caídos y disformidad ganada.
 * Experiencia: 1 por luchar, 1 por miniatura enemiga eliminada, 3 por vehículo, 3 al héroe, 1 por sobrevivir.
 */
export function recordVeterans(g: Game, mvp?: string): string[] {
  const notes: string[] = [];
  const L = legion();
  const d = temple();
  const gained = 2 + (g.over?.winner === 'P' ? 2 : 0) + Math.min(3, g.stats.pacts.made);
  d.warp = warp() + gained;
  notes.push(`+${gained} de disformidad (total ${d.warp})`);
  for (const u of Object.values(g.units)) {
    if (u.side !== 'P') continue;
    const v = L[u.id];
    if (!v || v.fallen) continue; // los reemplazos no ganan la gloria de los caídos
    const before = rankOf(v.xp);
    const xp = 1 + u.kills + u.vehicles * 3 + (mvp === u.id ? 3 : 0) + (u.alive > 0 ? 1 : 0);
    v.xp += xp;
    v.battles += 1;
    const after = rankOf(v.xp);
    if (after > before) notes.push(`⬆ ${unitName(u.id)} asciende a ${RANKS[after]}${!v.mark ? ': ya puede recibir una Marca' : ': nueva mejora disponible'}`);
    if (u.alive === 0) {
      v.fallen = true;
      v.deaths += 1;
      if (v.gear?.length) notes.push(`${unitName(u.id)} pierde su equipo (${v.gear.map((k) => FX[k]?.name ?? k).join(', ')})`);
      v.gear = [];
      notes.push(`☠ ${unitName(u.id)} cae (${RANKS[after]}). Resucitarla costará ${reviveCost(v)} de disformidad.`);
    }
  }
  saveTemple(true);
  return notes;
}

export const fxName = (k: string) => FX[k]?.name ?? k;
export const markLabel = (g?: God) => (g ? `${GOD_INFO[g].sign} Marca de ${GOD_INFO[g].name}` : 'Sin Marca');
