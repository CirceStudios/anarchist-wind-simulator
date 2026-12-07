// ⚙ Fase D4 · TECNOLOGÍA PROPIA DE LOS IMPERIOS RIVALES. Además de subir de nivel (cascos y armas, con su doctrina),
// cada Consejo elige proyectos de investigación de una lista cerrada, con nombre propio de su facción. Un proyecto a
// la vez; tarda varios turnos y tiene efectos reales: logística, astilleros, administración (lealtad), contraespionaje
// (tus espías fallan más en su territorio), redes de agentes (sus espías aciertan más), fortalezas y legiones (fase D5).
import { type GState } from './estado';
import { LEADER, RIVALS, type Rival } from './diplomacia';
import { emp } from './empireo';

export type TecId = 'logistica' | 'astilleros' | 'administracion' | 'contraespionaje' | 'redes' | 'fortalezas' | 'legiones';
export const TEC: Record<TecId, { sign: string; text: string; minLvl: number; turns: number }> = {
  logistica: { sign: '📦', text: 'la producción de los sistemas alejados no espera convoy hasta 5 saltos del astillero (antes 3)', minLvl: 0, turns: 3 },
  astilleros: { sign: '🏗', text: 'sus naves nuevas y refuerzos cuestan un 20 % menos', minLvl: 0, turns: 3 },
  administracion: { sign: '🏛', text: '+0,5 de lealtad por turno en todos sus sistemas', minLvl: 0, turns: 3 },
  contraespionaje: { sign: '🛡', text: 'tus espías tienen un 15 % menos de éxito en su territorio y caen más a menudo', minLvl: 1, turns: 4 },
  redes: { sign: '🕸', text: 'sus espías aciertan un 15 % más y pueden mantener uno más', minLvl: 1, turns: 4 },
  fortalezas: { sign: '🧱', text: 'cada recluta de guarnición da +2 en lugar de +1', minLvl: 1, turns: 4 },
  legiones: { sign: '🪖', text: 'sus legiones nacen con un 30 % más de poder', minLvl: 1, turns: 5 },
};
export const TEC_ORDER = Object.keys(TEC) as TecId[];
export const TEC_NAME: Record<Rival, Record<TecId, string>> = {
  imperio: {
    logistica: 'Rutas del Departamento Munitorum',
    astilleros: 'Bendición del Adeptus Mechanicus',
    administracion: 'Escribas del Administratum',
    contraespionaje: 'Ordo Hereticus',
    redes: 'Agentes del Officio Assassinorum',
    fortalezas: 'Plantillas STC de bastiones',
    legiones: 'Diezmo de regimientos',
  },
  tau: {
    logistica: 'Red de transporte de la casta del Aire',
    astilleros: 'Astilleros orbitales de la casta de la Tierra',
    administracion: 'Consenso de la casta del Agua',
    contraespionaje: 'Vigilancia de los drones centinela',
    redes: 'Infiltradores de la casta del Agua',
    fortalezas: 'Bastiones de campo modulares',
    legiones: 'Cadres de exploradores y crisis',
  },
  orkos: {
    logistica: 'Kamionez de chatarra',
    astilleros: '¡Máz chatarra pa los meks!',
    administracion: 'Jefes que gritan máz fuerte',
    contraespionaje: '¡Zi ez raro, a palos!',
    redes: 'Kommandoz zigilozoz',
    fortalezas: 'Fuertez de chatarra',
    legiones: '¡Máz chikoz pal ¡Waaagh!!',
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
export const garrisonStep = (g: GState, f: Rival) => (hasTec(g, f, 'fortalezas') ? 2 : 1);
/** Coste del siguiente proyecto (en unidades × ECO). */
export const tecCost = (g: GState, f: Rival) => 20 + 10 * rtec(g)[f].done.length;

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
  const lvl = emp(g).foe[f] ?? 0;
  const u = tecCost(g, f);
  return TEC_ORDER.filter((id) => !s.done.includes(id) && lvl >= TEC[id].minLvl).map((id) => ({
    id: `tecno:${id}`,
    kind: 'tecno' as const,
    arg: id,
    u,
    text: `investigar «${TEC_NAME[f][id]}» (${TEC[id].turns} turnos): ${TEC[id].text}`,
    score: 0.9 + t.ambicion / 50 + (TASTE[f][id] ?? 0) + (id === 'contraespionaje' || id === 'fortalezas' ? t.paranoia / 80 : 0),
  }));
}
export function tecApply(g: GState, f: Rival, id: TecId): string | null {
  const s = rtec(g)[f];
  if (s.prog || s.done.includes(id)) return null;
  s.prog = { id, left: TEC[id].turns };
  return `🔬 ${LEADER[f].name} pone a sus sabios a trabajar en «${TEC_NAME[f][id]}» (${TEC[id].turns} turnos).`;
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
