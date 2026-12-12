// 🌱 PEDIR UNA COLONIA DESDE EL PLANETA: al pulsar un mundo habitable de un sistema sondeado, se encarga una nave
// colonia en el astillero que antes la pueda tener allí (grada + viaje). Al botarse zarpa sola (flotas.launchReady)
// y, al llegar, funda la colonia en ese planeta (colonize) en cuanto haya mano de obra y suministros.
import { nearInfluence } from './influencia';
import { L } from '../../i18n';
import { galaxy, gstate, ownerOf, save, type GState } from './estado';
import { colonize, colonizeBlock, colonyOpen, habitable, isSurveyed, outpostUpgrade } from './economia';
import { etaTurns, fl, pathFor, shipBlock, shipTurns, orderShip, yardWait, type Fleet } from './flotas';
import { completeMilestone } from './hitosCirce';
import type { Body } from './gen';

export function colonyTravel(g: GState, from: string, to: string): number | null {
  if (from === to) return 0;
  const ship: Fleet = { id: '_', name: '', ships: { colonia: 1 }, at: from, path: [], prog: 0, mode: 'discreto', cargo: {}, troops: 0 };
  const path = pathFor(g, ship, to);
  const eta = path && etaTurns(g, ship, path);
  return eta !== null && Number.isFinite(eta) ? eta : null;
}

// La nave recién botada puede moverse en el mismo cierre de jornada.
export const colonyArrival = (build: number, travel: number) => build + Math.max(0, travel - 1);

/** Ya hay colonos pedidos o en camino hacia ese sistema. */
export function colonyPending(g: GState, sys: string): boolean {
  const s = fl(g);
  return Object.values(s.yards).some((y) => y.queue.some((b) => b.dest?.sys === sys)) || s.fleets.some((f) => f.colon?.sys === sys);
}

/** Planes posibles: cada astillero tuyo con su tiempo total (grada + viaje) hasta el planeta. */
export function colonyPlans(g: GState, sys: string): { yard: string; build: number; travel: number; total: number; why: string | null }[] {
  const out = [];
  for (const yard of Object.keys(fl(g).yards)) {
    if (ownerOf(g, yard) !== 'anarquia') continue;
    const travel = colonyTravel(g, yard, sys);
    if (travel === null) continue;
    const build = yardWait(g, yard) + shipTurns('colonia', g, yard);
    out.push({ yard, build, travel, total: colonyArrival(build, travel), why: shipBlock(g, yard, 'colonia') });
  }
  return out.sort((a, b) => a.total - b.total);
}

/** Por qué no se puede pedir una colonia a este planeta (null: se puede). */
export function requestBlock(g: GState, sys: string, b: Body): string | null {
  if (b.kind !== 'planeta' || !habitable(b)) return L('Solo en mundos habitables.', 'Only on habitable worlds.');
  if (!colonyOpen(g, sys)) return L('Solo en sistemas sin dueño o en puestos de avanzada tuyos sin colonia.', 'Only in unclaimed systems or your outposts without a colony.');
  if (!isSurveyed(g, sys)) return L('Sondéalo antes con una sonda o una nave científica.', 'Survey it first with a probe or science ship.');
  if (!outpostUpgrade(g, sys) && !nearInfluence(g, sys)) return L('Tiene que estar a un salto de tu área de influencia (tus sistemas, atalayas o puestos de investigación).', 'Must be 1 jump from your area of influence (your systems, watchtowers or research posts).');
  if (colonyPending(g, sys)) return L('Ya hay colonos en camino a este sistema.', 'Settlers are already on their way here.');
  const plans = colonyPlans(g, sys);
  if (!plans.length) return L('Ningún astillero tuyo tiene ruta hasta aquí.', 'None of your shipyards has a route here.');
  if (plans.every((p) => p.why)) return plans[0].why;
  return null;
}

export function settlementBlock(g: GState, f: Fleet, c: NonNullable<Fleet['colon']>): string | null {
  const body = galaxy(g).byId[c.sys]?.bodies.find((x) => x.id === c.body);
  if (!body || !habitable(body)) return L('El mundo de destino ya no es habitable.', 'The destination world is no longer habitable.');
  return colonizeBlock(g, c.sys, f.id);
}

/** Encarga la nave colonia en el astillero que antes llegue. Devuelve el aviso (con los turnos) o el motivo del rechazo. */
export function requestColony(sys: string, bodyId: string): { ok: boolean; text: string } {
  const g = gstate();
  if (!g) return { ok: false, text: L('No hay cruzada.', 'No active crusade.') };
  const gal = galaxy(g);
  const b = gal.byId[sys]?.bodies.find((x) => x.id === bodyId);
  if (!b) return { ok: false, text: L('Ese mundo no existe.', 'That world does not exist.') };
  const why = requestBlock(g, sys, b);
  if (why) return { ok: false, text: why };
  const best = colonyPlans(g, sys).find((p) => !p.why)!;
  const err = orderShip(best.yard, 'colonia');
  if (err) return { ok: false, text: err };
  const q = fl(g).yards[best.yard].queue;
  q[q.length - 1].dest = { sys, body: bodyId };
  save();
  return {
    ok: true,
    text: L(
      `🌱 Nave colonia encargada en ${gal.byId[best.yard].name} para ${b.name}. Cola y construcción: ${best.build} t; trayecto: ${best.travel} t. Llegada estimada en ${best.total} t; la fundación se comprueba al llegar.`,
      `🌱 Colony ship ordered at ${gal.byId[best.yard].name} for ${b.name}. Queue and construction: ${best.build} turns; travel: ${best.travel} turns. Estimated arrival in ${best.total} turns; founding is checked on arrival.`,
    ),
  };
}

/** Fin de turno (tras mover las flotas): los colonos que han llegado fundan la colonia. */
export function colonosTurn(g: GState): string[] {
  const notes: string[] = [];
  const gal = galaxy(g);
  for (const f of [...fl(g).fleets]) {
    const c = f.colon;
    if (!c) continue;
    if (!(f.ships.colonia ?? 0)) {
      f.colon = undefined;
      continue;
    }
    const body = gal.byId[c.sys]?.bodies.find((x) => x.id === c.body);
    if (!colonyOpen(g, c.sys)) {
      completeMilestone(g, c.operation, c.sys, 'aborted');
      f.colon = undefined;
      f.wait = undefined;
      notes.push(L(`🌱 ${gal.byId[c.sys].name} ya tiene dueño: los colonos de ${f.name} esperan tus órdenes.`, `🌱 ${gal.byId[c.sys].name} is already claimed: ${f.name}'s settlers await orders.`));
      continue;
    }
    if (f.at !== c.sys || f.prog) {
      // se quedó sin ruta (o la perdió): la recalcula
      if (!f.path.length) f.path = pathFor(g, f, c.sys) ?? [];
      continue;
    }
    const why = settlementBlock(g, f, c) ?? colonize(c.sys, c.body, f.id);
    if (why) {
      if (f.wait !== why) notes.push(L(`🌱 Los colonos de ${f.name} esperan en ${body?.name ?? c.sys}: ${why}`, `🌱 ${f.name}'s settlers wait at ${body?.name ?? c.sys}: ${why}`));
      f.wait = why;
      continue;
    }
    f.colon = undefined;
    f.wait = undefined;
    completeMilestone(g, c.operation, c.sys);
    notes.push(L(`⚑ Los colonos desembarcan en ${body?.name ?? c.sys}: ${gal.byId[c.sys].name} es ahora un sistema libre.`, `⚑ The settlers land on ${body?.name ?? c.sys}: ${gal.byId[c.sys].name} is now a free system.`));
  }
  return notes;
}
