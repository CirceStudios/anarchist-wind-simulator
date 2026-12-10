// 🌱 PEDIR UNA COLONIA DESDE EL PLANETA: al pulsar un mundo habitable de un sistema sondeado, se encarga una nave
// colonia en el astillero que antes la pueda tener allí (grada + viaje). Al botarse zarpa sola (flotas.launchReady)
// y, al llegar, funda la colonia en ese planeta (colonize) en cuanto haya mano de obra y suministros.
import { nearInfluence } from './influencia';
import { L } from '../../i18n';
import { galaxy, gstate, ownerOf, save, type GState } from './estado';
import { colonize, colonizeBlock, colonyOpen, habitable, isSurveyed, outpostUpgrade } from './economia';
import { etaTurns, fl, pathFor, shipBlock, shipTurns, orderShip, type Fleet } from './flotas';
import type { Body } from './gen';

const other = (l: { a: string; b: string }, id: string) => (l.a === id ? l.b : l.a);

/** Ya hay colonos pedidos o en camino hacia ese sistema. */
export function colonyPending(g: GState, sys: string): boolean {
  const s = fl(g);
  return Object.values(s.yards).some((y) => y.queue.some((b) => b.dest?.sys === sys)) || s.fleets.some((f) => f.colon?.sys === sys);
}

/** Turnos que esperará un encargo nuevo en la cola de ese astillero antes de entrar en grada (estimación). */
function queueWait(g: GState, yard: string): number {
  const y = fl(g).yards[yard];
  if (!y || y.queue.length < y.lvl) return 0;
  const lefts = y.queue.map((b) => Math.max(0, b.left)).sort((a, b) => a - b);
  // cada grada se libera al terminar su nave; el encargo nuevo coge la primera que quede libre tras los que van antes
  const slots = Array.from({ length: y.lvl }, () => 0);
  for (const l of lefts) {
    slots.sort((a, b) => a - b);
    slots[0] += l;
  }
  return Math.min(...slots);
}

/** Planes posibles: cada astillero tuyo con su tiempo total (grada + viaje) hasta el planeta. */
export function colonyPlans(g: GState, sys: string): { yard: string; build: number; travel: number; total: number; why: string | null }[] {
  const out = [];
  for (const yard of Object.keys(fl(g).yards)) {
    if (ownerOf(g, yard) !== 'anarquia') continue;
    const probe = { id: '_', name: '', ships: { colonia: 1 }, at: yard, path: [], prog: 0, mode: 'discreto', cargo: {}, troops: 0 } as unknown as Fleet;
    const path = yard === sys ? [] : pathFor(g, probe, sys);
    if (!path) continue;
    const travel = etaTurns(g, probe, path);
    if (!isFinite(travel)) continue;
    const build = queueWait(g, yard) + shipTurns('colonia', g, yard);
    out.push({ yard, build, travel, total: build + travel, why: shipBlock(g, yard, 'colonia') });
  }
  return out.sort((a, b) => a.total - b.total);
}

/** Por qué no se puede pedir una colonia a este planeta (null: se puede). */
export function requestBlock(g: GState, sys: string, b: Body): string | null {
  const gal = galaxy(g);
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
      `🌱 Nave colonia encargada en ${gal.byId[best.yard].name} para ${b.name}: ${best.build} turno${best.build > 1 ? 's' : ''} en grada + ${best.travel} de viaje. Colonia en unos ${best.total} turnos (si hay mano de obra y suministros al llegar).`,
      `🌱 Colony ship ordered at ${gal.byId[best.yard].name} for ${b.name}: ${best.build} turn${best.build > 1 ? 's' : ''} building + ${best.travel} travelling. Colony in about ${best.total} turns.`,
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
    const why = colonizeBlock(g, c.sys);
    if (why) {
      if (f.wait !== why) notes.push(L(`🌱 Los colonos de ${f.name} esperan en ${body?.name ?? c.sys}: ${why}`, `🌱 ${f.name}'s settlers wait at ${body?.name ?? c.sys}: ${why}`));
      f.wait = why;
      continue;
    }
    f.colon = undefined;
    f.wait = undefined;
    colonize(c.sys, c.body);
    notes.push(L(`⚑ Los colonos desembarcan en ${body?.name ?? c.sys}: ${gal.byId[c.sys].name} es ahora un sistema libre.`, `⚑ The settlers land on ${body?.name ?? c.sys}: ${gal.byId[c.sys].name} is now a free system.`));
  }
  return notes;
}
