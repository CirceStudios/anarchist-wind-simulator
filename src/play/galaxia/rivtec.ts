// ⚙ Fase D4 · TECNOLOGÍA PROPIA DE LOS IMPERIOS RIVALES. Además de subir de nivel (cascos y armas, con su doctrina),
// cada Consejo elige proyectos de investigación de una lista cerrada, con nombre propio de su facción. Un proyecto a
// la vez; tarda varios turnos y tiene efectos reales: logística, astilleros, administración (lealtad), contraespionaje
// (tus espías fallan más en su territorio), redes de agentes (sus espías aciertan más), fortalezas y legiones (fase D5).
import { type GState } from './estado';
import { LEADER, RIVALS, type Rival } from './diplomacia';
import { emp } from './empireo';
import { L as Lx } from '../../i18n';

export type TecId = 'logistica' | 'astilleros' | 'administracion' | 'contraespionaje' | 'redes' | 'fortalezas' | 'legiones' | 'armada' | 'baluarte';
export const TEC: Record<TecId, { sign: string; text: string; minLvl: number; turns: number; tier: 1 | 2 | 3 }> = {
  logistica: { sign: '📦', text: Lx('la producción de los sistemas alejados no espera convoy hasta 5 saltos del astillero (antes 3)', 'production from distant systems does not wait for a convoy up to 5 jumps from the shipyard (was 3)'), minLvl: 0, turns: 6, tier: 1 },
  astilleros: { sign: '🏗', text: Lx('sus naves nuevas y refuerzos cuestan un 20 % menos', 'its new ships and reinforcements cost 20 % less'), minLvl: 0, turns: 6, tier: 1 },
  administracion: { sign: '🏛', text: Lx('+0,5 de lealtad por turno en todos sus sistemas', '+0.5 loyalty per turn in all its systems'), minLvl: 0, turns: 6, tier: 1 },
  contraespionaje: { sign: '🛡', text: Lx('tus espías tienen un 15 % menos de éxito en su territorio y caen más a menudo', 'your spies have 15 % less success in its territory and are caught more often'), minLvl: 1, turns: 10, tier: 2 },
  redes: { sign: '🕸', text: Lx('sus espías aciertan un 15 % más y pueden mantener uno más', 'its spies succeed 15 % more often and can keep one more'), minLvl: 1, turns: 10, tier: 2 },
  fortalezas: { sign: '🧱', text: Lx('cada recluta de guarnición da +2 en lugar de +1', 'each garrison recruit gives +2 instead of +1'), minLvl: 1, turns: 10, tier: 2 },
  legiones: { sign: '🪖', text: Lx('sus legiones nacen con un 30 % más de poder', 'its legions are born with 30 % more power'), minLvl: 1, turns: 11, tier: 2 },
  // Tier III (Turbotecnología): hace falta haber terminado 2 proyectos de Tier II y nivel tecnológico 2
  armada: { sign: '🛳', text: Lx('sus flotas pelean como si tuvieran un nivel tecnológico más en combate naval', 'its fleets fight as if one tech level higher in naval combat'), minLvl: 2, turns: 16, tier: 3 },
  baluarte: { sign: '🏰', text: Lx('sus guarniciones llegan hasta 10 y cada recluta da +1 más', 'its garrisons reach up to 10 and each recruit gives +1 more'), minLvl: 2, turns: 16, tier: 3 },
};
export const TEC_ORDER = Object.keys(TEC) as TecId[];
export const TEC_NAME: Record<Rival, Record<TecId, string>> = {
  imperio: {
    logistica: Lx('Rutas del Departamento Munitorum', 'Departmento Munitorum Routes'),
    astilleros: Lx('Bendición del Adeptus Mechanicus', 'Blessing of the Adeptus Mechanicus'),
    administracion: Lx('Escribas del Administratum', 'Administratum Scribes'),
    contraespionaje: 'Ordo Hereticus',
    redes: Lx('Agentes del Officio Assassinorum', 'Officio Assassinorum Agents'),
    fortalezas: Lx('Plantillas STC de bastiones', 'STC Bastion Templates'),
    legiones: Lx('Diezmo de regimientos', 'Regimental Tithe'),
    armada: Lx('Flota de Batalla del Segmentum', 'Segmentum Battlefleet'),
    baluarte: Lx('Mundos Fortaleza', 'Fortress Worlds'),
  },
  tau: {
    logistica: Lx('Red de transporte de la casta del Aire', 'Air Caste Transport Network'),
    astilleros: Lx('Astilleros orbitales de la casta de la Tierra', 'Earth Caste Orbital Shipyards'),
    administracion: Lx('Consenso de la casta del Agua', 'Water Caste Consensus'),
    contraespionaje: Lx('Vigilancia de los drones centinela', 'Sentinel Drone Watch'),
    redes: Lx('Infiltradores de la casta del Agua', 'Water Caste Infiltrators'),
    fortalezas: Lx('Bastiones de campo modulares', 'Modular Field Bastions'),
    legiones: Lx('Cadres de exploradores y crisis', 'Pathfinder and Crisis Cadres'),
    armada: Lx('Contingente Kor’vattra', 'Kor’vattra Contingent'),
    baluarte: Lx('Cúpulas de defensa Tidewall', 'Tidewall Defense Domes'),
  },
  orkos: {
    logistica: Lx('Kamionez de chatarra', 'Scrap Trukks'),
    astilleros: Lx('¡Máz chatarra pa los meks!', 'More scrap for da meks!'),
    administracion: Lx('Jefes que gritan máz fuerte', 'Bosses who shout louder'),
    contraespionaje: Lx('¡Zi ez raro, a palos!', 'If it\'s weird, krump it!'),
    redes: 'Kommandoz zigilozoz',
    fortalezas: Lx('Fuertez de chatarra', 'Scrap Forts'),
    legiones: Lx('¡Máz chikoz pal ¡Waaagh!!', 'More boyz for da Waaagh!!'),
    armada: Lx('Kroozer de guerra gordo', 'Big Kill Kroozer'),
    baluarte: Lx('Fortaleza de chatarra gigante', 'Giant Scrap Fortress'),
  },
};
/** Lo que más le tira a cada facción (suma al interés del Consejo). */
const TASTE: Record<Rival, Partial<Record<TecId, number>>> = {
  imperio: { fortalezas: 1.2, administracion: 1, contraespionaje: 1.2, legiones: 0.8 },
  tau: { logistica: 1.2, redes: 1.2, contraespionaje: 0.8, astilleros: 0.6 },
  orkos: { legiones: 1.5, astilleros: 1, fortalezas: 0.6 },
};

export interface TecState {
  done: TecId[];
  prog?: { id: TecId; left: number };
}
export function rtec(g: GState): Record<Rival, TecState> {
  const x = g as GState & { rtec?: Record<Rival, TecState> };
  x.rtec ??= Object.fromEntries(RIVALS.map((f) => [f, { done: [] }])) as unknown as Record<Rival, TecState>;
  return x.rtec;
}
export const hasTec = (g: GState, f: string, id: TecId) => (RIVALS as string[]).includes(f) && !!(g as GState & { rtec?: Record<Rival, TecState> }).rtec?.[f as Rival]?.done.includes(id);
/** Saltos desde el astillero a partir de los cuales la producción espera convoy. */
export const remoteHops = (g: GState, f: Rival) => (hasTec(g, f, 'logistica') ? 5 : 3);
export const shipMult = (g: GState, f: Rival) => (hasTec(g, f, 'astilleros') ? 0.8 : 1);
export const garrisonStep = (g: GState, f: Rival) => (hasTec(g, f, 'fortalezas') ? 2 : 1) + (hasTec(g, f, 'baluarte') ? 1 : 0);
/** Guarnición máxima de sus sistemas (10 con Baluarte). */
export const garrisonMax = (g: GState, f: string) => (hasTec(g, f, 'baluarte') ? 10 : 8);
/** Nivel extra en combate naval (Armada, Tier III). */
export const navalEdge = (g: GState, f: string) => (hasTec(g, f, 'armada') ? 1 : 0);
/** ¿Puede empezar ese proyecto? Como el tuyo: Tier II pide 2 de Tier I; Tier III, 2 de Tier II. */
export const tecOpen = (g: GState, f: Rival, id: TecId) => {
  const done = rtec(g)[f].done;
  const lvl = emp(g).foe[f] ?? 0;
  const t = TEC[id].tier;
  return lvl >= TEC[id].minLvl && (t === 1 || done.filter((x) => TEC[x].tier === t - 1).length >= 2);
};
/** Coste del siguiente proyecto (en unidades × ECO). */
export const tecCost = (g: GState, f: Rival, id?: TecId) => (20 + 10 * rtec(g)[f].done.length) * (id ? TEC[id].tier : 1);

export interface TecAct {
  id: string;
  kind: 'tecno';
  target?: string;
  arg: TecId;
  u: number;
  text: string;
  score: number;
}
export function tecMenu(g: GState, f: Rival, t: { ambicion: number; paranoia: number }): TecAct[] {
  const s = rtec(g)[f];
  if (s.prog) return [];
  return TEC_ORDER.filter((id) => !s.done.includes(id) && tecOpen(g, f, id)).map((id) => ({
    id: `tecno:${id}`,
    kind: 'tecno' as const,
    arg: id,
    u: tecCost(g, f, id),
    text: `investigar «${TEC_NAME[f][id]}» (Tier ${['I', 'II', 'III'][TEC[id].tier - 1]}, ${TEC[id].turns} turnos): ${TEC[id].text}`,
    score: 0.9 + t.ambicion / 50 + (TASTE[f][id] ?? 0) + (id === 'contraespionaje' || id === 'fortalezas' ? t.paranoia / 80 : 0),
  }));
}
export function tecApply(g: GState, f: Rival, id: TecId): string | null {
  const s = rtec(g)[f];
  if (s.prog || s.done.includes(id)) return null;
  s.prog = { id, left: TEC[id].turns };
  return Lx(`🔬 ${LEADER[f].name} pone a sus sabios a trabajar en «${TEC_NAME[f][id]}» (${TEC[id].turns} turnos).`, `🔬 ${LEADER[f].name} puts his wise ones to work on «${TEC_NAME[f][id]}» (${TEC[id].turns} turns).`);
}
/** Avanza el proyecto en curso. Devuelve el texto si termina. */
export function tecTurn(g: GState, f: Rival): string | null {
  const s = rtec(g)[f];
  if (!s.prog) return null;
  if (--s.prog.left > 0) return null;
  const id = s.prog.id;
  s.prog = undefined;
  s.done.push(id);
  return `${TEC[id].sign} ${LEADER[f].name} completa «${TEC_NAME[f][id]}»: ${TEC[id].text}.`;
}
export function tecSnapshot(g: GState, f: Rival) {
  const s = rtec(g)[f];
  return {
    proyectos_terminados: s.done.map((id) => `${TEC_NAME[f][id]}: ${TEC[id].text}`),
    proyecto_en_curso: s.prog ? `${TEC_NAME[f][s.prog.id]} (${s.prog.left} turnos)` : 'ninguno',
  };
}
export function tecIntel(g: GState, f: Rival) {
  const s = rtec(g)[f];
  return {
    done: s.done.map((id) => ({ id, name: TEC_NAME[f][id], sign: TEC[id].sign, text: TEC[id].text })),
    prog: s.prog ? { name: TEC_NAME[f][s.prog.id], left: s.prog.left } : null,
  };
}
