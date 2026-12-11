import { L } from '../../i18n';
import { bagText, galaxy, gstate, launchProbe, probeBlock, probeCost, type GState } from './estado';
import { fl, moveFleet } from './flotas';
import { BUDGET_NAME, pol, setBudget, type BudgetKey } from './politica';
import { detenerPlan, planGobierno } from './gobierno';

type Orden =
  | { kind: 'sonda'; sys: string; name: string; cost: string }
  | { kind: 'rumbo'; sys: string; name: string; fleet: string; fleetName: string; previous: string }
  | { kind: 'presupuesto'; budget: BudgetKey; amount: number; old: number }
  | { kind: 'detener'; previous: string };

export type PropuestaOrden = { turn: number; order: Orden; description: string };
export type LecturaOrden = { proposal?: PropuestaOrden; message?: string; handled: boolean };

const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.,!?¿¡]/g, '').trim().replace(/\s+/g, ' ');
const course = (f: ReturnType<typeof fl>['fleets'][number]) => JSON.stringify([f.at, f.path, f.prog, f.convoy, f.wait, f.colon]);
const budgets: { key: BudgetKey; names: string[] }[] = [
  { key: 'poblacion', names: ['colonias', 'poblacion', 'colonies', 'population'] },
  { key: 'extraccion', names: ['extraccion', 'extraction'] },
  { key: 'industria', names: ['industria', 'industry'] },
  { key: 'ciencia', names: ['ciencia', 'science'] },
  { key: 'logistica', names: ['logistica', 'logistics'] },
  { key: 'moral', names: ['moral', 'morale'] },
  { key: 'flota_civil', names: ['flota civil', 'civil fleet'] },
  { key: 'flota_militar', names: ['flota militar', 'military fleet'] },
  { key: 'tropas', names: ['tropas', 'troops'] },
];

export function interpretarOrden(g: GState, text: string): LecturaOrden {
  const input = normalize(text);
  if (/^(deten|detener|para|stop)\s+(?:el\s+)?(?:plan|plan de circe)$/.test(input)) {
    const plan = planGobierno(g);
    if (!plan || !['activo', 'bloqueado'].includes(plan.status)) return { handled: true, message: L('No hay ningún plan activo.', 'There is no active plan.') };
    return { handled: true, proposal: { turn: g.turn, order: { kind: 'detener', previous: JSON.stringify(plan) }, description: L('Detener el plan de Circe. La obra ya encargada no se cancela ni se reembolsa.', "Stop Circe's plan. The project already ordered is not cancelled or refunded.") } };
  }
  const budget = input.match(/^(?:pon|fija|ajusta|set)\s+(?:el\s+)?(?:presupuesto|budget)\s+(?:de\s+|para\s+|for\s+)?(.+?)\s+(?:al|a|to)\s+(\d{1,3})\s*%?$/);
  if (budget) {
    const category = budgets.find((b) => b.names.includes(budget[1]));
    const amount = Number(budget[2]);
    if (!category || amount > 150 || amount % 10 !== 0)
      return { handled: true, message: L('Indica una categoría existente y un porcentaje de 0 a 150 en múltiplos de 10.', 'Specify an existing category and a percentage from 0 to 150 in multiples of 10.') };
    const old = pol(g).budget[category.key];
    return { handled: true, proposal: { turn: g.turn, order: { kind: 'presupuesto', budget: category.key, amount, old }, description: L(`Cambiar ${BUDGET_NAME[category.key]} del ${old} % al ${amount} %. Afecta al gasto y al rendimiento.`, `Change ${BUDGET_NAME[category.key]} from ${old}% to ${amount}%. This affects spending and output.`) } };
  }
  const probe = input.match(/^(?:lanza|enviar|envia|manda|launch|send)\s+(?:una?\s+|a\s+)?(?:sonda|probe)\s+(?:a|al|hacia|to)\s+(.+)$/);
  const move = input.match(/^(?:mueve|mover|envia|manda|move|send)\s+(?:la\s+)?(?:flota|fleet)\s+(.+?)\s+(?:a|al|hacia|to)\s+(.+)$/);
  if (probe || move) {
    const target = probe ? probe[1] : move![2];
    const systems = galaxy(g).systems.filter((s) => g.explored.includes(s.id) && normalize(s.name) === target);
    if (systems.length !== 1) return { handled: true, message: L('Indica el nombre exacto de un sistema explorado y sin ambigüedad.', 'Specify the exact, unambiguous name of an explored system.') };
    const sys = systems[0];
    if (probe) {
      const why = probeBlock(g, sys.id);
      if (why) return { handled: true, message: why };
      const cost = bagText(probeCost());
      return { handled: true, proposal: { turn: g.turn, order: { kind: 'sonda', sys: sys.id, name: sys.name, cost }, description: L(`Lanzar una sonda a ${sys.name}. Coste: ${cost}. Viaja y después sondea.`, `Launch a probe to ${sys.name}. Cost: ${cost}. It travels and then surveys.`) } };
    }
    const fleets = fl(g).fleets.filter((f) => normalize(f.name) === move![1]);
    if (fleets.length !== 1) return { handled: true, message: L('Indica el nombre exacto de una flota propia y sin ambigüedad.', 'Specify the exact, unambiguous name of one of your fleets.') };
    const f = fleets[0];
    if (f.prog) return { handled: true, message: L('La flota está en mitad de una ruta.', 'The fleet is mid-lane.') };
    return { handled: true, proposal: { turn: g.turn, order: { kind: 'rumbo', sys: sys.id, name: sys.name, fleet: f.id, fleetName: f.name, previous: course(f) }, description: L(`Fijar rumbo de ${f.name} a ${sys.name}. Sustituye sus órdenes de convoy y puede cancelar una misión de colonización.`, `Set ${f.name}'s course to ${sys.name}. This replaces convoy orders and can cancel a colonization mission.`) } };
  }
  return { handled: false };
}

export function ejecutarOrden(g: GState, proposal: PropuestaOrden): string {
  if (gstate() !== g || proposal.turn !== g.turn) return L('La partida o el turno han cambiado. Solicita de nuevo la orden.', 'The campaign or turn has changed. Request the order again.');
  const o = proposal.order;
  if (o.kind === 'detener') {
    if (JSON.stringify(planGobierno(g)) !== o.previous) return L('El plan ha cambiado. Solicita de nuevo la orden.', 'The plan has changed. Request the order again.');
    detenerPlan(g);
    return L('Plan detenido.', 'Plan stopped.');
  }
  if (o.kind === 'presupuesto') {
    if (pol(g).budget[o.budget] !== o.old) return L('El presupuesto ha cambiado. Solicita de nuevo la orden.', 'The budget has changed. Request the order again.');
    setBudget(o.budget, o.amount);
    return L('Presupuesto actualizado.', 'Budget updated.');
  }
  const sys = galaxy(g).byId[o.sys];
  if (!sys || !g.explored.includes(o.sys) || sys.name !== o.name) return L('El destino ha cambiado. Solicita de nuevo la orden.', 'The destination has changed. Request the order again.');
  if (o.kind === 'sonda') {
    if (bagText(probeCost()) !== o.cost) return L('El coste ha cambiado. Solicita de nuevo la orden.', 'The cost has changed. Request the order again.');
    return launchProbe(o.sys) ?? L('Sonda lanzada.', 'Probe launched.');
  }
  const fleet = fl(g).fleets.find((f) => f.id === o.fleet);
  if (!fleet || fleet.name !== o.fleetName || course(fleet) !== o.previous) return L('La flota ha cambiado. Solicita de nuevo la orden.', 'The fleet has changed. Request the order again.');
  return moveFleet(o.fleet, o.sys) ?? L('Rumbo establecido.', 'Course set.');
}
