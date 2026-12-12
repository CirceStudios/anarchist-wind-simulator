import { L } from '../../i18n';
import { assignPolicy } from './empireo';
import { bagText, galaxy, ownerOf, type GState } from './estado';
import {
  addConvoyStop, cargoCap, convoyLaneBlocked, convoyStopBlock, etaTurns, fl, fleetById, installMod, laneBetween, mergeBlock, mergeFleets, modBlock, modCost,
  pathFor, setMode, SHIPS, shipCount, splitShips, toggleVelo, type Fleet, type ShipCls,
} from './flotas';
import { isSite } from './logistica';
import { MODS, type ModKind } from './naval';
import { gateBlock, GATE_COOLDOWN, warpJump } from './puerta';
import { efText, lockReason, policiesAt, policyBlock, policySlots, POLICY_DELAY, usoById } from './tecnologia';

type MapAction =
  | { type: 'politica'; id: string; on: boolean }
  | { type: 'parada'; fleet: string; stops: [string, string] }
  | { type: 'fusion'; fleet: string; from: string }
  | { type: 'separacion'; fleet: string; pick: Partial<Record<ShipCls, number>> }
  | { type: 'modo'; fleet: string; mode: Fleet['mode'] }
  | { type: 'modulo'; fleet: string; mod: ModKind }
  | { type: 'velo'; fleet: string; on: boolean }
  | { type: 'salto'; fleet: string; from: string };

export type OrdenMapa = { kind: 'accion_mapa'; sys: string; action: MapAction; previous: string };
type Resolvers = {
  system: (name: string) => string | undefined;
  fleet: (name: string) => Fleet | undefined;
  ship: (name: string) => ShipCls | undefined;
  policy: (name: string) => string | undefined;
  mod: (name: string) => ModKind | undefined;
};

export const formasMapa = [
  'aprueba politica <clave de politica> en <sistema>',
  'deroga politica <clave de politica> en <sistema>',
  'anade parada <sistema> al convoy <flota>',
  'une flota <flota a incorporar> a <flota que conserva el mando>',
  'separa <cantidad> <clave de clase> de flota <flota>',
  'separa <cantidad> <clave de clase>; <cantidad> <clave de clase> de flota <flota>',
  'pon rumbo <rapido|discreto> a flota <flota>',
  'instala modulo <clave de modulo> en flota <flota>',
  'activa velo de flota <flota>',
  'desactiva velo de flota <flota>',
  'salta con flota <flota> por puerta disforme a <sistema>',
];

const error = (text: string) => ({ error: text });
const missing = () => L('Indica un sistema, flota o elemento conocido, sin ambigüedad.', 'Specify an unambiguous known system, fleet or item.');
const changed = () => L('La situación ha cambiado. Solicita de nuevo la orden.', 'The situation has changed. Request the order again.');

function preview(g: GState, sys: string, a: MapAction) {
  const gal = galaxy(g);
  const name = gal.byId[sys]?.name;
  if (!name || !g.explored.includes(sys)) return error(changed());
  const review = (description: string, state: unknown) => ({ description, previous: JSON.stringify([name, state]) });
  if (a.type === 'politica') {
    const u = usoById(g, a.id);
    if (!u || u.tipo !== 'politica' || ownerOf(g, sys) !== 'anarquia') return error(L('Indica una política de un sector tuyo.', 'Specify a policy in one of your sectors.'));
    const policies = policiesAt(g, sys);
    const why = a.on ? policyBlock(g, sys, a.id)
      : policies.some((p) => p.id === a.id) ? null : L('Esa política no está asignada aquí.', 'That policy is not assigned here.');
    if (why) return error(why);
    const effects = u.efectos.map(efText).join(', ');
    const description = a.on
      ? L(`Aprobar ${u.nombre} en ${name}: ${effects}. Asamblea: ${POLICY_DELAY} t; en vigor al abrir la jornada ${g.turn + POLICY_DELAY}.`,
        `Enact ${u.nombre} at ${name}: ${effects}. Assembly: ${POLICY_DELAY} turns; effective at the start of day ${g.turn + POLICY_DELAY}.`)
      : L(`Derogar ${u.nombre} en ${name} al confirmar. Se retiran sus efectos o se cancela su trámite si aún está en asamblea.`,
        `Repeal ${u.nombre} at ${name} on approval. Its effects are removed, or its pending assembly process is canceled.`);
    return review(description, [u, policies, policySlots(g, sys)]);
  }
  const f = fleetById(g, a.fleet);
  if (!f || (a.type === 'salto' ? f.at !== a.from : a.type !== 'parada' && f.at !== sys)) return error(changed());
  switch (a.type) {
    case 'parada': {
      const why = convoyStopBlock(g, f, sys);
      if (why) return error(why);
      const route = f.convoy;
      if (!route || route.a !== a.stops[0] || route.b !== a.stops[1]) return error(changed());
      if (route.c) return error(L('Ese convoy ya tiene una tercera parada.', 'That convoy already has a third stop.'));
      if (!cargoCap(f)) return error(L('La flota necesita capacidad de carga.', 'The fleet needs cargo capacity.'));
      const stops = [route.a, route.b, sys];
      if (stops.some((id) => !g.explored.includes(id) || (ownerOf(g, id) !== 'anarquia' && !isSite(g, id))))
        return error(L('Las tres paradas deben seguir siendo sectores tuyos, atalayas o puestos conocidos.', 'All three stops must still be known sectors of yours, watchtowers or outposts.'));
      const legs = stops.map((at, i) => {
        const leg = { ...f, at, prog: 0 };
        const path = pathFor(g, leg, stops[(i + 1) % stops.length]);
        if (!path) return null;
        const needsEscort = path.some((id, i) => {
          const lane = laneBetween(g, i ? path[i - 1] : at, id);
          return !!lane && convoyLaneBlocked(f, lane);
        });
        return { path, needsEscort, turns: etaTurns(g, leg, path) };
      });
      if (!legs.every((leg) => leg !== null)) return error(L('No hay ruta para completar el circuito.', 'There is no route to complete the loop.'));
      if (legs.some((leg) => leg.needsEscort)) return error(L('La amenaza supera a la escolta en al menos un tramo. Refuerza el convoy antes de añadir la parada.', 'Threat exceeds escort strength on at least one leg. Reinforce the convoy before adding the stop.'));
      const itinerary = [...stops, stops[0]].map((id) => gal.byId[id].name).join(' → ');
      if (legs.some((leg) => !Number.isFinite(leg.turns))) return error(L('La flota no puede recorrer el circuito.', 'The fleet cannot travel the loop.'));
      const times = legs.map((leg) => leg.turns).join(' / ');
      return review(L(`${f.name}: ${itinerary}. Viaje por tramo: ${times} t desde reposo. No cambia el rumbo en curso; la escolta, la amenaza y la carga disponible condicionan las entregas.`,
        `${f.name}: ${itinerary}. Travel per leg: ${times} turns from rest. The current course is unchanged; escort, threat, and available cargo affect deliveries.`), [f, legs]);
    }
    case 'fusion': {
      const from = fleetById(g, a.from);
      if (!from) return error(changed());
      const why = mergeBlock(f, from);
      if (why) return error(why);
      return review(L(`Integrar ${from.name} en ${f.name} en ${name} al confirmar: ${shipCount(f) + shipCount(from)} naves. Quedan el rumbo y convoy de ${f.name}; solo se conservan mejoras comunes al menor nivel.`,
        `Merge ${from.name} into ${f.name} at ${name} on approval: ${shipCount(f) + shipCount(from)} ships. ${f.name} keeps its course and convoy; only shared upgrades remain, at the lower level.`), [f, from]);
    }
    case 'separacion': {
      if (f.prog) return error(L('Espera a que llegue a un sistema.', 'Wait until it arrives at a system.'));
      const entries = Object.entries(a.pick) as [ShipCls, number][];
      if (!entries.length || entries.some(([cls, n]) => !Number.isSafeInteger(n) || n < 1 || n > (f.ships[cls] ?? 0)))
        return error(L('La flota no tiene esa cantidad de las clases solicitadas.', 'The fleet does not have the requested ship quantities.'));
      if (entries.reduce((n, [, k]) => n + k, 0) >= shipCount(f))
        return error(L('Debe quedar al menos una nave en la flota original.', 'At least one ship must remain in the original fleet.'));
      const ships = entries.map(([cls, n]) => `${n} × ${SHIPS[cls].name}`).join(', ');
      return review(L(`Separar de ${f.name} en ${name}: ${ships}. Nueva flota al confirmar, sin heredar rumbo, convoy ni módulos. Se redistribuyen carga y tropas según capacidad.`,
        `Split from ${f.name} at ${name}: ${ships}. Creates a fleet on approval without inheriting course, convoy or modules. Cargo and troops redistribute by capacity.`), f);
    }
    case 'modo': {
      if (f.mode === a.mode) return error(L('La flota ya navega en ese modo.', 'The fleet already uses that mode.'));
      const mode = a.mode === 'rapido' ? L('rápido (prioriza distancia)', 'fast (prioritizes distance)') : L('discreto (evita alarma cuando puede)', 'stealth (avoids alarm when possible)');
      return review(L(`Poner a ${f.name} en modo ${mode} al confirmar. Si está entre sistemas, no se recalcula el trayecto en curso.`,
        `Set ${f.name} to ${mode} on approval. If between systems, the current course is not recalculated.`), f);
    }
    case 'modulo': {
      const why = modBlock(g, f, a.mod);
      if (why) return error(why);
      const lvl = (f.mods?.[a.mod] ?? 0) + 1, cost = modCost(f, a.mod);
      return review(L(`${f.name}: instalar ${MODS[a.mod].name} nivel ${lvl} en ${name} al confirmar. Coste: ${bagText(cost)}. No ocupa una grada de producción.`,
        `${f.name}: install ${MODS[a.mod].name} level ${lvl} at ${name} on approval. Cost: ${bagText(cost)}. Uses no production slipway.`), [f, cost]);
    }
    case 'velo': {
      if (!!f.velo === a.on) return error(L('El Velo ya está en ese estado.', 'The Veil is already in that state.'));
      const why = a.on && lockReason(g, 'nuevo:flota_invisible');
      if (why) return error(why);
      const current = fl(g).fleets.filter((fleet) => fleet.velo);
      const others = current.filter((fleet) => fleet !== f).map((fleet) => fleet.name).join(', ');
      const description = a.on
        ? L(`Cubrir a ${f.name} con el Velo al confirmar: deja de levantar alarma. ${others ? `Se retira de ${others}.` : 'Solo puede cubrir a una flota.'}`,
          `Veil ${f.name} on approval: it stops raising alarm. ${others ? `Removes the Veil from ${others}.` : 'Only one fleet can be veiled.'}`)
        : L(`Retirar el Velo de ${f.name} al confirmar. Vuelve a levantar alarma normalmente.`, `Unveil ${f.name} on approval. It will raise alarm normally again.`);
      return review(description, [f.name, current.map(({ id, name }) => [id, name])]);
    }
    case 'salto': {
      const why = gateBlock(g, f, sys);
      if (why) return error(why);
      return review(L(`${f.name}: salto instantáneo desde ${gal.byId[a.from].name} hasta ${name} al confirmar. Borra el rumbo y convoy actuales. La puerta se recarga durante ${GATE_COOLDOWN} t.`,
        `${f.name}: jump instantly from ${gal.byId[a.from].name} to ${name} on approval. Clears the current course and convoy. The gate recharges for ${GATE_COOLDOWN} turns.`), f);
    }
  }
}

export function leerAccionMapa(g: GState, input: string, r: Resolvers) {
  const ready = (sys: string | undefined, action: MapAction) => {
    if (!sys) return error(missing());
    const p = preview(g, sys, action);
    if ('error' in p) return p;
    const order: OrdenMapa = { kind: 'accion_mapa', sys, action, previous: p.previous };
    return { order, description: p.description };
  };
  const policy = input.match(/^(aprueba|deroga) politica (.+) en (.+)$/) ?? input.match(/^(enact|repeal) policy (.+) at (.+)$/);
  if (policy) {
    const id = r.policy(policy[2]);
    return id ? ready(r.system(policy[3]), { type: 'politica', id, on: ['aprueba', 'enact'].includes(policy[1]) }) : error(missing());
  }
  const stop = input.match(/^anade parada (.+) al convoy (.+)$/) ?? input.match(/^add stop (.+) to convoy (.+)$/);
  if (stop) {
    const f = r.fleet(stop[2]);
    if (!f) return error(missing());
    if (!f.convoy) return error(L('Primero asigna un convoy a esa flota.', 'Assign a convoy to that fleet first.'));
    return ready(r.system(stop[1]), { type: 'parada', fleet: f.id, stops: [f.convoy.a, f.convoy.b] });
  }
  const merge = input.match(/^une flota (.+) a (?:flota )?(.+)$/) ?? input.match(/^merge fleet (.+) into (?:fleet )?(.+)$/);
  if (merge) {
    const from = r.fleet(merge[1]), f = r.fleet(merge[2]);
    return from && f ? ready(f.at, { type: 'fusion', fleet: f.id, from: from.id }) : error(missing());
  }
  const split = input.match(/^separa (.+) de flota (.+)$/) ?? input.match(/^split (.+) from fleet (.+)$/);
  if (split) {
    const f = r.fleet(split[2]);
    if (!f) return error(missing());
    const pick: Partial<Record<ShipCls, number>> = {};
    for (const piece of split[1].split(';')) {
      const n = piece.trim().match(/^([1-9]\d*) (.+)$/);
      const cls = n && r.ship(n[2]);
      if (!n || !cls || pick[cls] !== undefined) return error(L('Indica una cantidad entera y una clase distinta por cada grupo, separados por punto y coma.', 'Specify an integer quantity and a distinct ship class per group, separated by semicolons.'));
      pick[cls] = Number(n[1]);
    }
    return ready(f.at, { type: 'separacion', fleet: f.id, pick });
  }
  const mode = input.match(/^pon rumbo (rapido|discreto) a flota (.+)$/) ?? input.match(/^set (fast|stealth) mode for fleet (.+)$/);
  if (mode) {
    const f = r.fleet(mode[2]);
    return f ? ready(f.at, { type: 'modo', fleet: f.id, mode: ['rapido', 'fast'].includes(mode[1]) ? 'rapido' : 'discreto' }) : error(missing());
  }
  const mod = input.match(/^instala modulo (.+) en flota (.+)$/) ?? input.match(/^install module (.+) on fleet (.+)$/);
  if (mod) {
    const k = r.mod(mod[1]), f = r.fleet(mod[2]);
    return k && f ? ready(f.at, { type: 'modulo', fleet: f.id, mod: k }) : error(missing());
  }
  const veil = input.match(/^(activa|desactiva) velo de flota (.+)$/) ?? input.match(/^(enable|disable) veil on fleet (.+)$/);
  if (veil) {
    const f = r.fleet(veil[2]);
    return f ? ready(f.at, { type: 'velo', fleet: f.id, on: ['activa', 'enable'].includes(veil[1]) }) : error(missing());
  }
  const gate = input.match(/^salta con flota (.+) por puerta disforme a (.+)$/) ?? input.match(/^jump fleet (.+) through warp gate to (.+)$/);
  if (gate) {
    const f = r.fleet(gate[1]);
    return f ? ready(r.system(gate[2]), { type: 'salto', fleet: f.id, from: f.at }) : error(missing());
  }
  return null;
}

export function executeMapAction(g: GState, o: OrdenMapa): string {
  const a = o.action;
  const p = preview(g, o.sys, a);
  if ('error' in p) return p.error;
  if (p.previous !== o.previous) return changed();
  switch (a.type) {
    case 'politica': return assignPolicy(o.sys, a.id, a.on) ?? (a.on
      ? L(`En asamblea; entra en vigor en la jornada ${g.turn + POLICY_DELAY}.`, `In assembly; takes effect on day ${g.turn + POLICY_DELAY}.`)
      : L('Política derogada.', 'Policy repealed.'));
    case 'parada': return addConvoyStop(a.fleet, o.sys) ?? L('Circuito de tres paradas asignado. Aún no implica ninguna entrega.', 'Three-stop circuit assigned. No delivery has been made yet.');
    case 'fusion': return mergeFleets(a.fleet, a.from) ?? L('Flotas unidas.', 'Fleets merged.');
    case 'separacion': return splitShips(a.fleet, a.pick) ?? L('Flota separada.', 'Fleet split.');
    case 'modo':
      setMode(a.fleet, a.mode);
      return L('Modo de rumbo actualizado.', 'Course mode updated.');
    case 'modulo': return installMod(a.fleet, a.mod) ?? L('Módulo instalado.', 'Module installed.');
    case 'velo': return toggleVelo(a.fleet) ?? (a.on ? L('Velo activado.', 'Veil enabled.') : L('Velo retirado.', 'Veil removed.'));
    case 'salto': return warpJump(a.fleet, o.sys) ?? L('Salto completado.', 'Jump completed.');
  }
}
