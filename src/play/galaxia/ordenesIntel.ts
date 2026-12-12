import { L } from '../../i18n';
import { bagText, galaxy, gstate, ownerOf, type GState } from './estado';
import { buildCenter, centerBlock, centerCost, chance, esp, MIS_ORDER, MISSION, missionBlock, sendSpy, SPY_COST, SPY_HOPS, spyBlock, spySlots, startMission, trainSpy, type MisKind, type Spy } from './espionaje';
import { findPath } from './flotas';

type IntelAction =
  | { type: 'centro' | 'reclutar' }
  | { type: 'viaje'; spy: string; to: string }
  | { type: 'mision'; spy: string; mission: MisKind };
export type OrdenIntel = { kind: 'inteligencia'; sys: string; action: IntelAction; previous: string };
export const formasIntel = ['amplia centro de inteligencia', 'recluta nave espia', 'envia espia <nombre> a <sistema>', 'asigna mision <clave de mision disponible> a espia <nombre>'];

type IntelLookups = {
  spy: (name: string) => Spy | undefined;
  system: (name: string) => string | undefined;
};

function describe(g: GState, a: IntelAction): { description: string; sys: string; state: unknown } | { error: string } {
  const e = esp(g), gal = galaxy(g);
  if (a.type === 'centro') {
    const why = centerBlock(g);
    if (why) return { error: why };
    const level = e.center + 1, cost = bagText(centerCost(level));
    return { sys: gal.home, state: level, description: L(`Centro de Inteligencia de nivel ${level}, operativo al confirmar. Coste: ${cost}. Añade dos plazas para naves espía.`, `Level ${level} Intelligence Centre, operational on confirmation. Cost: ${cost}. Adds two spy ship slots.`) };
  }
  if (a.type === 'reclutar') {
    const why = spyBlock(g);
    if (why) return { error: why };
    const cost = bagText(SPY_COST);
    return { sys: gal.home, state: [e.center, spySlots(g)], description: L(`Reclutar una nave espía en ${gal.byId[gal.home].name}, disponible al confirmar. Coste: ${cost}.`, `Recruit a spy ship at ${gal.byId[gal.home].name}, available on confirmation. Cost: ${cost}.`) };
  }
  if (!('spy' in a)) return { error: L('Orden de Inteligencia desconocida.', 'Unknown intelligence order.') };
  const spy = e.spies.find((s) => s.id === a.spy);
  if (!spy) return { error: L('La nave espía ya no existe.', 'The spy ship no longer exists.') };
  if (a.type === 'viaje') {
    if (spy.mission || spy.at === a.to || !g.explored.includes(a.to)) return { error: L('El agente debe estar libre y el destino debe ser otro sistema conocido.', 'The agent must be free, and the destination must be another known system.') };
    const path = findPath(g, spy.at, a.to, 'discreto');
    if (!path) return { error: L('No hay ruta hasta el destino.', 'There is no route to the destination.') };
    const turns = Math.ceil(path.length / SPY_HOPS);
    return { sys: a.to, state: [spy, path], description: L(`Enviar a ${spy.name} a ${gal.byId[a.to].name}. Sustituye su rumbo. Viaje estimado: ${turns} t, llegada al abrir la jornada ${g.turn + turns}.`, `Send ${spy.name} to ${gal.byId[a.to].name}. Replaces its course. Estimated travel: ${turns} t, arrival at the start of day ${g.turn + turns}.`) };
  }
  const why = missionBlock(g, spy, a.mission);
  if (why) return { error: why };
  const m = MISSION[a.mission], odds = Math.round(chance(g, spy, a.mission) * 100);
  const target = gal.byId[spy.at].name;
  return { sys: spy.at, state: [spy, odds, ownerOf(g, spy.at)], description: L(
    `${spy.name} en ${target}: ${m.name}. ${m.text} Resultado estimado al abrir la jornada ${g.turn + m.turns}. Éxito estimado: ${odds} % si no cambian las condiciones.`,
    `${spy.name} at ${target}: ${m.name}. ${m.text} Result expected at the start of day ${g.turn + m.turns}. Estimated success: ${odds}% if conditions hold.`,
  ) };
}

export function leerIntel(g: GState, input: string, lookups: IntelLookups) {
  let action: IntelAction | undefined;
  const travel = input.match(/^(?:envia espia|send spy) (.+?) (?:a|to) (.+)$/);
  const mission = input.match(/^(?:asigna mision|assign mission) (.+?) (?:a espia|to spy) (.+)$/);
  if (/^(?:construye|amplia|build|upgrade) (?:el |the )?(?:centro de inteligencia|intelligence centre)$/.test(input)) action = { type: 'centro' };
  if (/^(?:recluta|recruit) (?:una |a )?(?:nave espia|spy ship)$/.test(input)) action = { type: 'reclutar' };
  if (travel) {
    const spy = lookups.spy(travel[1]), to = lookups.system(travel[2]);
    if (!spy || !to) return { error: L('Especifica un agente y un sistema conocido sin ambigüedad.', 'Specify one agent and one known system unambiguously.') };
    action = { type: 'viaje', spy: spy.id, to };
  }
  if (mission) {
    const spy = lookups.spy(mission[2]);
    const m = MIS_ORDER.find((k) => k === mission[1]);
    if (!spy || !m) return { error: L(`Indica un agente y una misión válida: ${MIS_ORDER.join(', ')}.`, `Specify an agent and a valid mission: ${MIS_ORDER.join(', ')}.`) };
    action = { type: 'mision', spy: spy.id, mission: m };
  }
  if (!action) return null;
  const preview = describe(g, action);
  if ('error' in preview) return preview;
  const order: OrdenIntel = { kind: 'inteligencia', sys: preview.sys, action, previous: JSON.stringify(preview.state) };
  return { order, description: preview.description };
}

export function executeIntel(g: GState, order: OrdenIntel): string {
  if (gstate() !== g) return L('La partida ha cambiado.', 'The campaign has changed.');
  const a = order.action;
  const current = describe(g, a);
  if ('error' in current) return current.error;
  if (current.sys !== order.sys || JSON.stringify(current.state) !== order.previous) return L('El agente, el objetivo o las condiciones han cambiado. Prepara otra orden.', 'The agent, target, or conditions have changed. Draft a new order.');
  switch (a.type) {
    case 'centro': return buildCenter() ?? L('Centro de Inteligencia operativo.', 'Intelligence Centre operational.');
    case 'reclutar': return trainSpy() ?? L('Nave espía reclutada.', 'Spy ship recruited.');
    case 'viaje': return sendSpy(a.spy, a.to) ?? L('Rumbo de Inteligencia establecido.', 'Intelligence course set.');
    case 'mision': return startMission(a.spy, a.mission) ?? L('Misión de Inteligencia iniciada.', 'Intelligence mission started.');
  }
}
