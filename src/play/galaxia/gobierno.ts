import { L } from '../../i18n';
import { build, buildBlock, buildersAt, INST, instOf, jobWaiting, needsShip, queueOf, worksHere, type InstKind, type Job } from './economia';
import { galaxy, gstate, log, mineSys, save, type GState } from './estado';
import { completeMilestone } from './hitosCirce';

export type RecursoGobierno = 'oro' | 'diamantes' | 'agua' | 'alimentos' | 'ceramita' | 'adamantium';
export type OpcionGobierno = { sys: string; body: string; kind: InstKind; slot?: number; level: number };
type Plan = {
  operation?: string;
  resource: RecursoGobierno;
  kind: InstKind;
  total: number;
  completed: number;
  job?: string;
  status: 'activo' | 'bloqueado' | 'terminado' | 'detenido';
  detail?: string;
};

const resourceKinds: Record<RecursoGobierno, InstKind> = {
  oro: 'oro', diamantes: 'diamantes', agua: 'agua', alimentos: 'granja', ceramita: 'mina', adamantium: 'mina',
};
const ext = (g: GState) => g as GState & { planGobierno?: Plan };
export const planGobierno = (g: GState) => ext(g).planGobierno;

export function opcionesGobierno(g: GState, resource: RecursoGobierno, affordable = false): OpcionGobierno[] {
  const kind = resourceKinds[resource];
  const found: { option: OpcionGobierno; output: number }[] = [];
  for (const sys of mineSys(g)) for (const body of sys.bodies) {
    const output = INST[kind].out(body, 1)[resource] ?? 0;
    if (!output) continue;
    const slots: (number | undefined)[] = [undefined, ...instOf(g, sys.id, body.id).flatMap((inst, i) => inst.k === kind ? [i] : [])];
    for (const slot of slots) {
      if (buildBlock(g, sys.id, body, kind, slot, !affordable)) continue;
      if (affordable && needsShip(g, { sys: sys.id, body: body.id })) {
        const busy = queueOf(g).filter((j) => j.sys === sys.id && !jobWaiting(g, j) && needsShip(g, j)).length;
        if (busy >= buildersAt(g, sys.id)) continue;
      }
      found.push({ option: { sys: sys.id, body: body.id, kind, slot, level: slot === undefined ? 1 : instOf(g, sys.id, body.id)[slot].lvl + 1 }, output });
    }
  }
  return found.sort((a, b) => b.output - a.output).map((x) => x.option);
}

export function iniciarPlan(g: GState, resource: RecursoGobierno, option: OpcionGobierno, total: number): string {
  const existing = planGobierno(g);
  if (existing && (existing.status === 'activo' || existing.status === 'bloqueado')) return L('Detén el plan actual antes de aprobar otro.', 'Stop the current plan before approving another.');
  if (gstate() !== g || !Number.isInteger(total) || total < 1 || total > 5 || option.kind !== resourceKinds[resource]) return L('El plan ya no es válido.', 'The plan is no longer valid.');
  const body = galaxy(g).byId[option.sys]?.bodies.find((b) => b.id === option.body);
  if (!body || (option.slot !== undefined && (instOf(g, option.sys, option.body)[option.slot]?.k !== option.kind || instOf(g, option.sys, option.body)[option.slot]?.lvl !== option.level - 1))) return L('La situación ha cambiado. Vuelve a solicitar el plan.', 'The situation has changed. Request the plan again.');
  const blocked = buildBlock(g, option.sys, body, option.kind, option.slot, true);
  if (blocked || !(INST[option.kind].out(body, 1)[resource] ?? 0)) return blocked ?? L('Esta obra no produce el recurso.', 'This project does not produce the resource.');
  const before = queueOf(g).length;
  const message = build(option.sys, option.body, option.kind, option.slot, false);
  if (queueOf(g).length === before) return message ?? L('No se pudo encargar la obra.', 'Could not order construction.');
  ext(g).planGobierno = { resource, kind: option.kind, total, completed: 0, job: queueOf(g).at(-1)!.id, status: 'activo', detail: message ?? undefined };
  save();
  return message ?? L('Obra encargada; Circe seguirá el plan.', 'Construction ordered; Circe will follow the plan.');
}

export function detenerPlan(g: GState) {
  const plan = planGobierno(g);
  if (!plan || !['activo', 'bloqueado'].includes(plan.status)) return;
  plan.status = 'detenido';
  plan.detail = undefined;
  save();
}

export function completarObrasGobierno(g: GState, done: Job[]) {
  const plan = planGobierno(g);
  if (!plan || !['activo', 'detenido'].includes(plan.status) || !plan.job || !done.some((j) => j.id === plan.job)) return;
  plan.completed++;
  plan.job = undefined;
  plan.detail = undefined;
  if (plan.status === 'activo' && plan.completed >= plan.total) {
    plan.status = 'terminado';
    completeMilestone(g, plan.operation);
  }
}

export function gobiernoTurn(g: GState): string[] {
  const plan = planGobierno(g);
  if (!plan || plan.status !== 'activo') return [];
  if (plan.job) {
    const job = queueOf(g).find((j) => j.id === plan.job);
    if (job && worksHere(g, job.sys)) return [];
    plan.status = 'bloqueado';
    plan.detail = job
      ? L('El sector de la obra ya no está bajo nuestro control; el plan se ha detenido.', 'The project sector is no longer under our control; the plan has stopped.')
      : L('La obra encargada ya no está en la cola; el plan se ha detenido.', 'The ordered project is no longer in the queue; the plan has stopped.');
  } else if (plan.completed < plan.total) {
    const option = opcionesGobierno(g, plan.resource, true)[0];
    if (!option) {
      plan.status = 'bloqueado';
      plan.detail = L('No hay una obra viable con materiales y nave disponibles. Revisa el plan.', 'No project is feasible with available materials and construction ships. Review the plan.');
    } else {
      const before = queueOf(g).length;
      const message = build(option.sys, option.body, option.kind, option.slot, false);
      if (queueOf(g).length > before) {
        plan.job = queueOf(g).at(-1)!.id;
        plan.detail = message ?? undefined;
        const note = L(`🜏 Circe encarga otra obra para ${plan.resource} (${plan.completed + 1}/${plan.total}).`, `🜏 Circe orders another project for ${plan.resource} (${plan.completed + 1}/${plan.total}).`);
        log(g, 'sistema', note);
        return [note];
      }
      plan.status = 'bloqueado';
      plan.detail = message ?? L('No se pudo encargar la obra.', 'Could not order construction.');
    }
  }
  if (plan.detail) {
    log(g, 'sistema', `🜏 ${plan.detail}`);
    return [`🜏 ${plan.detail}`];
  }
  return [];
}
