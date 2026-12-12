import { L } from '../../i18n';
import { bagText, galaxy, gstate, ownerOf, type GState } from './estado';
import { cancelOrders, ordersAt, worksHere } from './economia';
import { chooseExp, ex, expBlock, optionText } from './expediciones';
import { buildYard, fl, moveYard, SHIPS, YARD_COST, YARD_LABOR, yardBlock, yardLvl } from './flotas';
import { fmt } from './escala';
import { fortCost, fortify, fortifyBlock, lg, OUTPOST_COST, OUTPOST_TURNS, POST_COST, startWork, WATCH_COST, workBlock, WORK_TURNS } from './logistica';

type SectorAction =
  | { type: 'puesto' | 'atalaya' | 'avanzada' | 'fortificar' | 'astillero' | 'cancelar_suministros' }
  | { type: 'expedicion'; index: number }
  | { type: 'prioridad_nave'; index: number; direction: 1 | -1 };

export type OrdenSector = { kind: 'accion_sector'; sys: string; name: string; action: SectorAction; previous: string };
const support = {
  puesto: { name: () => L('Puesto de investigación', 'Research post'), cost: POST_COST, turns: WORK_TURNS },
  atalaya: { name: () => L('Atalaya', 'Watchtower'), cost: WATCH_COST, turns: WORK_TURNS },
  avanzada: { name: () => L('Colonia avanzada', 'Frontier outpost'), cost: OUTPOST_COST, turns: OUTPOST_TURNS },
};

const parts = [
  { form: 'levanta atalaya en <sistema>', match: /^(?:levanta|construye|build) (?:una? |a )?(?:atalaya|watchtower) (?:en|at) (.+)$/, action: { type: 'atalaya' } },
  { form: 'levanta puesto de investigacion en <sistema>', match: /^(?:levanta|construye|build) (?:un |a )?(?:puesto de investigacion|research post) (?:en|at) (.+)$/, action: { type: 'puesto' } },
  { form: 'funda colonia avanzada en <sistema>', match: /^(?:funda|construye|build) (?:una? |a )?(?:colonia avanzada|frontier outpost) (?:en|at) (.+)$/, action: { type: 'avanzada' } },
  { form: 'fortifica puesto en <sistema>', match: /^(?:fortifica|fortify) (?:el |the )?(?:puesto|research post) (?:en|at) (.+)$/, action: { type: 'fortificar' } },
  { form: 'construye astillero en <sistema>', match: /^(?:construye|amplia|build|upgrade) (?:el |un |the |a )?(?:astillero|shipyard) (?:en|at) (.+)$/, action: { type: 'astillero' } },
  { form: 'cancela pedido de suministros en <sistema>', match: /^(?:cancela (?:el )?pedido de suministros en|cancel (?:the )?supply request at) (.+)$/, action: { type: 'cancelar_suministros' } },
] as const;
export const formasSector = [...parts.map((p) => p.form), 'elige opcion <numero> de expedicion en <sistema>', 'sube nave <posicion> de cola en <sistema>', 'baja nave <posicion> de cola en <sistema>'];

function details(g: GState, sys: string, a: SectorAction): { description: string; snapshot: unknown } | { error: string } {
  const name = galaxy(g).byId[sys].name;
  if (a.type === 'cancelar_suministros') {
    const orders = ordersAt(g, sys);
    if (!worksHere(g, sys) || !Object.values(orders).some((amount) => amount > 0))
      return { error: L('No hay un pedido de suministros activo en ese sector.', 'There is no active supply request in that sector.') };
    const requested = bagText(orders);
    return { snapshot: orders, description: L(
      `Cancelar el pedido del sector ${name} (${requested}). Se quita la demanda de los convoyes; no se cancelan las obras, no se recupera carga y no hay reembolso.`,
      `Cancel the supply request at ${name} (${requested}). This removes the convoy demand; it does not cancel construction, recall cargo or issue a refund.`,
    ) };
  }
  if (a.type === 'astillero') {
    const why = yardBlock(g, sys);
    if (why) return { error: why };
    const level = yardLvl(g, sys) + 1;
    const cost = bagText(YARD_COST[level]), labor = fmt(YARD_LABOR[level]);
    return { snapshot: level, description: L(`Astillero de nivel ${level} en ${name}: ${cost} y ${labor} de mano de obra. Añade una grada en cuanto se confirma.`, `Level ${level} shipyard at ${name}: ${cost} and ${labor} labor. Adds a slipway when confirmed.`) };
  }
  if (a.type === 'prioridad_nave') {
    const y = fl(g).yards[sys];
    const next = a.index + a.direction;
    if (!y || ownerOf(g, sys) !== 'anarquia' || !y.queue[a.index] || !y.queue[next]) return { error: L('No se puede mover esa posición en la cola del astillero.', 'That shipyard queue position cannot be moved.') };
    const ship = SHIPS[y.queue[a.index].cls].name;
    return { snapshot: y.queue, description: L(`Mover ${ship} del puesto ${a.index + 1} al ${next + 1} en ${name}. Las primeras ${y.lvl} posiciones ocupan las gradas; se conserva el trabajo acumulado.`, `Move ${ship} from position ${a.index + 1} to ${next + 1} at ${name}. The first ${y.lvl} positions occupy the slipways; work already done is retained.`) };
  }
  if (a.type === 'expedicion') {
    const e = ex(g);
    const mission = e.open[sys];
    const option = mission?.options[a.index];
    const fleet = fl(g).fleets.find((f) => f.id === e.ready[sys]);
    if (!mission || !option || !fleet) return { error: L('No hay una expedición abierta con esa opción y una flota presente.', 'There is no open expedition with that option and a fleet present.') };
    const why = expBlock(g, fleet, sys);
    if (why) return { error: why };
    const risk = Math.round(option.risk * 100), reward = optionText(option);
    return { snapshot: [mission.title, option, fleet.id], description: L(
      `${mission.title} en ${name}: opción ${a.index + 1}, «${option.label}». Se resuelve al confirmar. Éxito: ${option.text}${reward ? ` (${reward})` : ''} Fallo (${risk} %): ${option.fail} ${bagText(option.failRes)}${option.failLoseSci ? ' Puedes perder la nave científica.' : ''}`,
      `${mission.title} at ${name}: option ${a.index + 1}, “${option.label}”. Resolves on confirmation. Success: ${option.text}${reward ? ` (${reward})` : ''} Failure (${risk}%): ${option.fail} ${bagText(option.failRes)}${option.failLoseSci ? ' The science ship may be lost.' : ''}`,
    ) };
  }
  if (a.type === 'fortificar') {
    const why = fortifyBlock(g, sys);
    if (why) return { error: why };
    const level = lg(g).posts[sys].def;
    const cost = bagText(fortCost(level));
    return { snapshot: level, description: L(`Fortificar el puesto de ${name} a nivel ${level + 1} al confirmar. Coste: ${cost}.`, `Fortify the post at ${name} to level ${level + 1} on confirmation. Cost: ${cost}.`) };
  }
  const why = workBlock(g, sys, a.type);
  if (why) return { error: why };
  const work = support[a.type], cost = bagText(work.cost);
  return { snapshot: ownerOf(g, sys), description: L(`${work.name()} en ${name}. Coste inmediato: ${cost}. Estimación: ${work.turns} t, jornada ${g.turn + work.turns} si permanece una constructora.`, `${work.name()} at ${name}. Immediate cost: ${cost}. Estimate: ${work.turns} t, day ${g.turn + work.turns} if a construction ship stays.`) };
}

export function leerAccionSector(g: GState, input: string, resolve: (name: string) => string | undefined) {
  let action: SectorAction | undefined;
  let target: string | undefined;
  for (const spec of parts) {
    const m = input.match(spec.match);
    if (m) { action = spec.action; target = m[1]; break; }
  }
  const choice = input.match(/^(?:elige opcion|choose option) (\d+) (?:de expedicion en|of expedition at) (.+)$/);
  const queue = input.match(/^(sube|baja|raise|lower) (?:nave|ship) (\d+) (?:de cola en|in queue at) (.+)$/);
  if (choice) { action = { type: 'expedicion', index: Number(choice[1]) - 1 }; target = choice[2]; }
  if (queue) { action = { type: 'prioridad_nave', index: Number(queue[2]) - 1, direction: /^(sube|raise)$/.test(queue[1]) ? -1 : 1 }; target = queue[3]; }
  if (!action || !target) return null;
  const sys = resolve(target);
  if (!sys) return { error: L('Indica un solo sistema explorado por su nombre.', 'Specify one explored system by name.') };
  const d = details(g, sys, action);
  if ('error' in d) return d;
  const order: OrdenSector = { kind: 'accion_sector', sys, name: galaxy(g).byId[sys].name, action, previous: JSON.stringify(d.snapshot) };
  return { order, description: d.description };
}

export function executeSectorAction(g: GState, order: OrdenSector): string {
  const { sys, action: a } = order;
  if (gstate() !== g || !g.explored.includes(sys) || galaxy(g).byId[sys]?.name !== order.name) return L('El destino ha cambiado.', 'The destination has changed.');
  const current = details(g, sys, a);
  if ('error' in current) return current.error;
  if (JSON.stringify(current.snapshot) !== order.previous) return L('La situación ha cambiado. Prepara otra orden.', 'The situation has changed. Draft a new order.');
  if (a.type === 'cancelar_suministros') {
    cancelOrders(sys);
    return L('Pedido de suministros anulado. Las obras siguen en cola.', 'Supply request cancelled. Construction remains queued.');
  }
  if (a.type === 'expedicion') return chooseExp(sys, a.index).join(' ') || L('La expedición no se resolvió.', 'The expedition did not resolve.');
  if (a.type === 'prioridad_nave') {
    moveYard(sys, a.index, a.direction);
    return L('Cola naval actualizada.', 'Shipyard queue updated.');
  }
  if (a.type === 'astillero') return buildYard(sys) ?? L('Astillero operativo.', 'Shipyard operational.');
  if (a.type === 'fortificar') return fortify(sys) ?? L('Puesto fortificado.', 'Post fortified.');
  return startWork(sys, a.type) ?? L('Obra de frontera iniciada.', 'Frontier construction started.');
}
