import { L } from '../../i18n';
import { allyConvoyBlock, allyFavor, allyName, allyOf, fairRatio, negotiate, setAllyConvoy } from './comercio';
import { dip, dipBag, inclination, LEADER, PKIND, propose, treatyOfferBlock, TREATY_INFO, type PKind, type Rival } from './diplomacia';
import { buildersAt } from './economia';
import { bagText, canPay, galaxy, GRES, ownerOf, type GRes, type GState } from './estado';
import { convoyLaneBlocked, etaTurns, fl, fleetById, laneBetween, pathFor, type Fleet } from './flotas';
import { isHunting } from './caza';
import {
  buildRelay, dysonBlock, DYSON_STAGES, jumpBlock, JUMP_COST, mega, projectShare, projectShortage, relayBlock,
  relayJump, RELAY_COST, RELAY_TURNS, startDyson, startTerra, terraBlock, TERRA, type TerraKind,
} from './megaproyectos';
import { calmCost, calmRebel, crushRebel, pact, pactBlock, PACTS, payDemand, pol, REBEL_AT, type PactId } from './politica';
import { unlocked } from './tecnologia';

type Bag = Partial<Record<GRes, number>>;
type Bid = Extract<PKind, 'tregua' | 'comercio' | 'alianza' | 'romper' | 'intercambio'>;
type SiteAction = 'dyson' | 'rele' | 'aplacar' | 'reprimir';
type Action =
  | { [K in SiteAction]: { type: K; sys: string } }[SiteAction]
  | { type: 'terraformar'; sys: string; body: string; process: TerraKind }
  | { type: 'salto_rele'; sys: string; from: string; fleet: string }
  | { type: 'pacto'; id: PactId }
  | { type: 'sindicato'; id: string }
  | { type: 'tratado'; fac: Rival; bid: Bid; give: Bag; take: Bag }
  | { type: 'convoy_aliado'; sys: string; from: string; fleet: string }
  | { type: 'negociar_convoy'; sys: string; from: string; fleet: string; how: 'proponer' | 'pedir' | 'ofrecer' };

export type OrdenImperio = { kind: 'accion_imperio'; action: Action; previous: string };
type Resolvers = {
  system: (s: string) => string | undefined;
  fleet: (s: string) => Fleet | undefined;
  rival: (s: string) => Rival | undefined;
  terra: (s: string) => TerraKind | undefined;
  body: (sys: string, s: string) => string | undefined;
  pact: (s: string) => PactId | undefined;
  demand: (s: string) => string | undefined;
};

export const formasImperio = [
  'inicia esfera de dyson en <sistema>',
  'construye rele de transporte en <sistema>',
  'terraformar <cuerpo> en <sistema> con <clave de proceso>',
  'salta por rele con flota <flota> a <sistema>',
  'aplaca rebelion en <sistema>',
  'reprime rebelion en <sistema>',
  'celebra pacto <clave de pacto interno>',
  'paga exigencia <id de exigencia sindical>',
  'ofrece tratado <tregua|comercio|alianza> a <faccion>',
  'ofrece tratado <tregua|comercio|alianza> a <faccion> dando <cantidad recurso; cantidad recurso>',
  'propone intercambio a <faccion> dando <cantidad recurso; cantidad recurso> por <cantidad recurso; cantidad recurso>',
  'rompe tratado con <faccion>',
  'asigna convoy aliado <flota> entre <sistema propio> y <sistema aliado>',
  'negocia convoy aliado <flota> con <proponer|pedir|ofrecer>',
];

export function empireRoom(a: Action) {
  switch (a.type) {
    case 'dyson':
    case 'rele':
    case 'terraformar': return 'gabinete';
    case 'salto_rele': return 'cuartel';
    case 'tratado':
    case 'convoy_aliado':
    case 'negociar_convoy': return 'embajadas';
    default: return 'asamblea';
  }
}

export const empireTargets = (a: Action) => 'sys' in a ? ('from' in a ? [a.from, a.sys] : [a.sys]) : [];
const fail = (error: string) => ({ error });
const missing = () => fail(L('Falta un objetivo conocido o no se puede distinguir de otros.', 'A known, unambiguous target is required.'));
const changed = () => L('La situación ha cambiado. Solicita otra vez la orden.', 'The situation has changed. Request the order again.');

function examine(g: GState, a: Action) {
  const gal = galaxy(g);
  const sys = 'sys' in a ? a.sys : gal.home;
  const s = gal.byId[sys];
  if (!s || !g.explored.includes(sys) || ('from' in a && !g.explored.includes(a.from))) return fail(changed());
  const review = (description: string, state: unknown) => ({ description, previous: JSON.stringify([s.name, state]) });
  if (a.type === 'dyson' || a.type === 'rele' || a.type === 'terraformar') {
    const b = a.type === 'terraformar' ? s.bodies.find((b) => b.id === a.body) : undefined;
    const why = a.type === 'dyson' ? dysonBlock(g, sys) : a.type === 'rele' ? relayBlock(g, sys)
      : b ? terraBlock(g, sys, b, a.process) : changed();
    if (why) return fail(why);
    const stages = a.type === 'dyson' ? DYSON_STAGES : a.type === 'rele' ? [{ cost: RELAY_COST, turns: RELAY_TURNS }] : [TERRA[a.process]];
    const costs = stages.map((st) => projectShare(st.cost, st.turns));
    const total = stages.reduce((n, st) => n + st.turns, 0);
    const label = a.type === 'dyson' ? L('Esfera de Dyson Oscura', 'Dark Dyson Sphere') : a.type === 'rele'
      ? L('Relé de transporte', 'Transport relay') : `${TERRA[a.process].name} · ${b?.name}`;
    const breakdown = stages.map((st, i) => `${st.turns} t × ${bagText(costs[i])}`).join(' → ');
    const lack = bagText(projectShortage(g, sys, costs[0]));
    const builder = a.type === 'terraformar' ? '' : buildersAt(g, sys)
      ? L(' Requiere mantener una constructora en órbita.', ' Keep a construction ship in orbit.')
      : L(' Sin constructora en órbita: no avanzará aún.', ' No construction ship in orbit: work cannot progress yet.');
    const stock = lack ? L(` Ahora falta ${lack} para el primer turno.`, ` Currently missing ${lack} for the first turn.`) : '';
    const effect = a.type === 'terraformar' ? ` ${TERRA[a.process].text}` : '';
    return review(L(`${label} en ${s.name}: mínimo ${total} t de trabajo sin interrupciones. Consumo local por etapas: ${breakdown}.${builder}${stock}${effect}`,
      `${label} at ${s.name}: at least ${total} uninterrupted work turns. Local supply by stage: ${breakdown}.${builder}${stock}${effect}`), [b?.name, costs, total]);
  }
  switch (a.type) {
    case 'salto_rele': {
      const f = fleetById(g, a.fleet);
      if (!f || f.at !== a.from) return fail(changed());
      if (mega(g).jumps[f.id]) return fail(L('Esa flota ya tiene un salto programado.', 'That fleet already has a jump scheduled.'));
      const why = jumpBlock(g, f, sys);
      if (why) return fail(why);
      if (f.convoy || f.colon || mega(g).auto.includes(f.id) || isHunting(g, f.id)) return fail(L('Detén antes la misión activa de la flota.', 'Stop the fleet’s active mission first.'));
      return review(L(`${f.name}: salto de ${gal.byId[a.from].name} a ${s.name} al cerrar la jornada, si ambos relés siguen operativos. Se paga ${bagText(JUMP_COST)} al confirmar.`,
        `${f.name}: jump from ${gal.byId[a.from].name} to ${s.name} at day end if both relays remain operational. Pay ${bagText(JUMP_COST)} now.`), f);
    }
    case 'aplacar':
    case 'reprimir': {
      const gov = pol(g).gov[sys], cost = calmCost(g);
      if (ownerOf(g, sys) !== 'anarquia' || gov?.rebel === undefined) return fail(L('No hay una rebelión activa en un sector tuyo.', 'No active rebellion in one of your sectors.'));
      if (a.type === 'aplacar') {
        if (!canPay(g, cost)) return fail(L(`Necesitas ${bagText(cost)}.`, `You need ${bagText(cost)}.`));
        const ends = gov.loyalty + 15 >= REBEL_AT;
        return review(L(`Aplacar ${s.name}: cuesta ${bagText(cost)} y suma 15 de lealtad. ${ends ? 'La rebelión se apaga al confirmar.' : 'No basta para apagarla aún.'}`,
          `Appease ${s.name}: costs ${bagText(cost)} and raises loyalty by 15. ${ends ? 'Ends the rebellion on approval.' : 'Not enough to end it yet.'}`), [gov, cost]);
      }
      if (fl(g).troops < 1) return fail(L('Necesitas una escuadra libre en Roca Negra.', 'You need an idle squad on Black Rock.'));
      return review(L(`Sofocar la rebelión en ${s.name} al confirmar. Consume una escuadra libre y pierdes hasta 3 de Respeto.`,
        `End the rebellion at ${s.name} on approval. Uses one idle squad and costs up to 3 Respect.`), gov);
    }
    case 'pacto': {
      const why = pactBlock(g, a.id);
      if (why) return fail(why);
      const p = PACTS[a.id], strata = pol(g).strata;
      const warning = !strata.burocratas && !strata.ceos
        ? L(' Sin burócratas ni CEOs: pierdes hasta 4 de Respeto y aumenta el malestar.', ' No bureaucrats or CEOs: costs up to 4 Respect and increases unrest.') : '';
      return review(L(`${p.name}: ${p.text} Cuesta ${p.labor.toLocaleString('es-ES')} de mano de obra libre; espera de ${p.cd} t para repetirlo.${warning}`,
        `${p.name}: ${p.text} Costs ${p.labor.toLocaleString('en-US')} free labor; ${p.cd}-turn cooldown.${warning}`), [strata.burocratas, strata.ceos, p.labor, p.cd]);
    }
    case 'sindicato': {
      const d = pol(g).synd.find((d) => d.id === a.id && d.kind === 'pago');
      if (!d?.pay || d.until < g.turn) return fail(L('La exigencia de pago ya no está vigente.', 'The payment demand is no longer active.'));
      if (!canPay(g, d.pay)) return fail(L(`Necesitas ${bagText(d.pay)}.`, `You need ${bagText(d.pay)}.`));
      return review(L(`${d.synd}: pagar ${bagText(d.pay)} al confirmar. Plazo hasta el cierre de la jornada ${d.until}; concede ${d.reward.toLocaleString('es-ES')} de mano de obra, armas y mejoras al arsenal.`,
        `${d.synd}: pay ${bagText(d.pay)} on approval. Due by the end of day ${d.until}; grants ${d.reward.toLocaleString('en-US')} labor, weapons and arsenal improvements.`), d);
    }
    case 'tratado': {
      const rel = dip(g).rel[a.fac];
      if (!rel.contact) return fail(L('Todavía no hay contacto con esa facción.', 'You have not contacted that faction yet.'));
      if (a.bid === 'romper' && rel.treaty === 'guerra') return fail(L('No hay tratado que romper.', 'There is no treaty to break.'));
      if (a.bid === 'tregua' || a.bid === 'comercio' || a.bid === 'alianza') {
        const why = treatyOfferBlock(g, a.fac, a.bid);
        if (why) return fail(why);
      }
      if (a.bid !== 'romper' && dip(g).calls.some((c) => c.fac === a.fac && c.mine && c.turn === g.turn && c.state === 'pendiente'))
        return fail(L('Ya hay una propuesta tuya esperando respuesta.', 'One of your proposals is already awaiting a reply.'));
      if (!canPay(g, a.give)) return fail(L(`No tienes ${dipBag(a.give)}.`, `You do not have ${dipBag(a.give)}.`));
      const leader = LEADER[a.fac].name;
      if (a.bid === 'romper') return review(L(`Romper ${TREATY_INFO[rel.treaty].name} con ${leader}: guerra inmediata; −40 de actitud con esa facción y −10 con las otras.`,
        `Break ${TREATY_INFO[rel.treaty].name} with ${leader}: immediate war; −40 attitude with that faction and −10 with the others.`), [rel.treaty, rel.since]);
      const inc = inclination(g, a.fac, { kind: a.bid, give: a.give, take: a.take });
      if (GRES.some((k) => (g.res[k] ?? 0) - (a.give[k] ?? 0) + (a.take[k] ?? 0) > Number.MAX_SAFE_INTEGER))
        return fail(L('El intercambio supera el límite contable de recursos.', 'The exchange exceeds the resource accounting limit.'));
      const offer = dipBag(a.give) || L('nada', 'nothing');
      const request = dipBag(a.take) || L('nada', 'nothing');
      return review(L(`Enviar a ${leader}: ${PKIND[a.bid]}. Ofreces ${offer}; pides ${request}. Inclinación: ${inc} (no es un porcentaje). Solo se aplica si acepta y puedes pagar.`,
        `Send to ${leader}: ${PKIND[a.bid]}. Offer ${offer}; request ${request}. Inclination: ${inc} (not a percentage). Takes effect only if accepted and affordable.`), [rel.treaty, rel.since, inc]);
    }
    case 'convoy_aliado':
    case 'negociar_convoy': {
      const f = fleetById(g, a.fleet);
      if (!f) return fail(changed());
      const why = allyConvoyBlock(g, f, a.from, sys);
      if (why) return fail(why);
      if (f.prog || f.colon || mega(g).auto.includes(f.id) || isHunting(g, f.id))
        return fail(L('La flota debe estar en un sistema y sin otra misión activa.', 'The fleet must be in a system without another active mission.'));
      const ally = allyOf(g, sys)!;
      const legs = [[a.from, sys], [sys, a.from]].map(([at, to]) => {
        const docked = { ...f, at, prog: 0 };
        const path = pathFor(g, docked, to);
        if (!path || path.some((id, i) => {
          const lane = laneBetween(g, i ? path[i - 1] : at, id);
          return !!lane && convoyLaneBlocked(f, lane);
        })) return null;
        return { path, turns: etaTurns(g, docked, path) };
      });
      if (!legs.every((leg) => leg && Number.isFinite(leg.turns)))
        return fail(L('No hay una ruta de ida y vuelta que pueda cubrir la escolta.', 'The escort cannot cover a round-trip route.'));
      const ratio = fairRatio(g, ally);
      const base = `${f.name}: ${gal.byId[a.from].name} ⇄ ${s.name} (${allyName(ally)}).`;
      const state = [f, ally, ratio, allyFavor(g, ally), legs];
      if (a.type === 'convoy_aliado') {
        const permanent = unlocked(g, 'nuevo:tratado_permanente');
        const terms = permanent ? L(`Tu tecnología activa el trato permanente con proporción inicial ${ratio}.`, `Your technology activates permanent trade at a starting ratio of ${ratio}.`)
          : L('Queda inmóvil hasta que cierres el trato en Embajadas.', 'Remains idle until you close the deal in the Embassy Hall.');
        return review(L(`${base} Estimación sin incidentes: ${legs.map((l) => l!.turns).join(' / ')} t por tramo. ${terms} No implica una entrega.`,
          `${base} Estimated without incidents: ${legs.map((l) => l!.turns).join(' / ')} turns per leg. ${terms} No delivery is implied.`), [state, permanent]);
      }
      const c = f.convoy;
      if (c?.a !== a.from || c?.b !== sys || c.ally !== ally || !c.deal || c.deal.ok)
        return fail(L('Ya no hay un trato pendiente para este convoy.', 'This convoy no longer has a pending deal.'));
      if (a.how === 'pedir' && c.deal.asked) return fail(L('Ya hubo una contraoferta.', 'A counteroffer has already been made.'));
      const terms = a.how === 'proponer' ? L(`Cerrar al valor de retorno ${ratio} por cada unidad de valor entregada.`, `Close at ${ratio} return value for each unit of value delivered.`)
        : a.how === 'pedir' ? L('Pedir un 20 % más; si no acepta, la flota sigue esperando y pierdes simpatía.', 'Ask for 20% more; if refused, the fleet keeps waiting and you lose favour.')
        : L('Aceptar un 15 % menos a cambio de ganar simpatía.', 'Accept 15% less in exchange for gaining favour.');
      return review(`${base} ${terms}`, state);
    }
  }
}

const terms = (input: string): Bag | null => {
  const result: Bag = {};
  for (const piece of input.split(';')) {
    const m = piece.trim().match(/^([1-9]\d*) (.+)$/);
    const k = m && GRES.find((r) => r === m[2]);
    const n = m && Number(m[1]);
    if (!k || !n || !Number.isSafeInteger(n) || result[k] !== undefined) return null;
    result[k] = n;
  }
  return result;
};

export function leerImperio(g: GState, input: string, r: Resolvers) {
  const ready = (action: Action) => {
    const p = examine(g, action);
    if ('error' in p) return p;
    const order: OrdenImperio = { kind: 'accion_imperio', action, previous: p.previous };
    return { order, description: p.description };
  };
  const sites = [
    [/^(?:inicia esfera de dyson en|start dyson sphere at) (.+)$/, 'dyson'],
    [/^(?:construye rele de transporte en|build transport relay at) (.+)$/, 'rele'],
    [/^(?:aplaca rebelion en|appease rebellion at) (.+)$/, 'aplacar'],
    [/^(?:reprime rebelion en|suppress rebellion at) (.+)$/, 'reprimir'],
  ] as const;
  for (const [pattern, type] of sites) {
    const m = input.match(pattern);
    if (m) {
      const sys = r.system(m[1]);
      return sys ? ready({ type, sys }) : missing();
    }
  }
  const terra = input.match(/^terraformar (.+) en (.+) con (.+)$/) ?? input.match(/^terraform (.+) at (.+) using (.+)$/);
  if (terra) {
    const sys = r.system(terra[2]), process = r.terra(terra[3]);
    const body = sys && r.body(sys, terra[1]);
    return sys && body && process ? ready({ type: 'terraformar', sys, body, process }) : missing();
  }
  const jump = input.match(/^salta por rele con flota (.+) a (.+)$/) ?? input.match(/^relay jump fleet (.+) to (.+)$/);
  if (jump) {
    const f = r.fleet(jump[1]), sys = r.system(jump[2]);
    return f && sys ? ready({ type: 'salto_rele', sys, from: f.at, fleet: f.id }) : missing();
  }
  const edict = input.match(/^(?:celebra pacto|perform pact) (.+)$/);
  if (edict) {
    const id = r.pact(edict[1]);
    return id ? ready({ type: 'pacto', id }) : missing();
  }
  const demand = input.match(/^(?:paga exigencia|pay demand) (.+)$/);
  if (demand) {
    const id = r.demand(demand[1]);
    return id ? ready({ type: 'sindicato', id }) : missing();
  }
  const treaty = input.match(/^ofrece tratado (tregua|comercio|alianza) a (.+?)(?: dando (.+))?$/)
    ?? input.match(/^offer treaty (truce|trade|alliance) to (.+?)(?: giving (.+))?$/);
  if (treaty) {
    const fac = r.rival(treaty[2]), give = treaty[3] ? terms(treaty[3]) : {};
    const bid = treaty[1] === 'truce' ? 'tregua' : treaty[1] === 'trade' ? 'comercio' : treaty[1] === 'alliance' ? 'alianza' : treaty[1];
    return fac && give && (bid === 'tregua' || bid === 'comercio' || bid === 'alianza') ? ready({ type: 'tratado', fac, bid, give, take: {} }) : missing();
  }
  const swap = input.match(/^propone intercambio a (.+) dando (.+) por (.+)$/) ?? input.match(/^offer exchange to (.+) giving (.+) for (.+)$/);
  if (swap) {
    const fac = r.rival(swap[1]), give = terms(swap[2]), take = terms(swap[3]);
    return fac && give && take ? ready({ type: 'tratado', fac, bid: 'intercambio', give, take }) : missing();
  }
  const rupture = input.match(/^(?:rompe tratado con|break treaty with) (.+)$/);
  if (rupture) {
    const fac = r.rival(rupture[1]);
    return fac ? ready({ type: 'tratado', fac, bid: 'romper', give: {}, take: {} }) : missing();
  }
  const convoy = input.match(/^asigna convoy aliado (.+) entre (.+) y (.+)$/) ?? input.match(/^assign allied convoy (.+) between (.+) and (.+)$/);
  if (convoy) {
    const f = r.fleet(convoy[1]), from = r.system(convoy[2]), sys = r.system(convoy[3]);
    return f && from && sys ? ready({ type: 'convoy_aliado', sys, from, fleet: f.id }) : missing();
  }
  const deal = input.match(/^negocia convoy aliado (.+) con (proponer|pedir|ofrecer)$/) ?? input.match(/^negotiate allied convoy (.+) with (propose|ask|offer)$/);
  if (deal) {
    const f = r.fleet(deal[1]), c = f?.convoy;
    const how = deal[2] === 'propose' ? 'proponer' : deal[2] === 'ask' ? 'pedir' : deal[2] === 'offer' ? 'ofrecer' : deal[2];
    return f && c?.ally && (how === 'proponer' || how === 'pedir' || how === 'ofrecer') ? ready({ type: 'negociar_convoy', sys: c.b, from: c.a, fleet: f.id, how }) : missing();
  }
  return null;
}

export async function executeEmpireAction(g: GState, o: OrdenImperio): Promise<string> {
  const a = o.action;
  const p = examine(g, a);
  if ('error' in p) return p.error;
  if (p.previous !== o.previous) return changed();
  switch (a.type) {
    case 'dyson': return startDyson(a.sys) ?? L('Esfera iniciada, aún sin etapas completadas.', 'Sphere started; no stages completed yet.');
    case 'rele': return buildRelay(a.sys) ?? L('Relé en obras; todavía no está operativo.', 'Relay under construction; not operational yet.');
    case 'terraformar': return startTerra(a.sys, a.body, a.process) ?? L('Terraformación iniciada.', 'Terraforming started.');
    case 'salto_rele': return relayJump(a.fleet, a.sys) ?? L('Salto programado; la flota aún no ha llegado.', 'Jump scheduled; the fleet has not arrived yet.');
    case 'aplacar': return calmRebel(a.sys) ?? (pol(g).gov[a.sys]?.rebel === undefined ? L('Rebelión aplacada.', 'Rebellion appeased.') : L('Lealtad aumentada; la rebelión sigue activa.', 'Loyalty increased; rebellion remains active.'));
    case 'reprimir': return crushRebel(a.sys) ?? L('Rebelión sofocada.', 'Rebellion suppressed.');
    case 'pacto': return pact(a.id);
    case 'sindicato': return payDemand(a.id) ?? L('Exigencia pagada. Recompensa recibida.', 'Demand paid. Reward received.');
    case 'convoy_aliado': return setAllyConvoy(a.fleet, a.from, a.sys) ?? (fleetById(g, a.fleet)?.convoy?.deal?.ok
      ? L('Ruta y trato permanente activos; aún no ha habido entrega.', 'Route and permanent deal active; no delivery yet.')
      : L('Ruta registrada; pendiente de cerrar el trato.', 'Route registered; awaiting a trade deal.'));
    case 'negociar_convoy': return negotiate(a.fleet, a.how).text;
    case 'tratado': {
      const result = await propose(a.fac, a.bid, a.give, a.take, '');
      return [...result.notes, result.text].filter(Boolean).join(' · ');
    }
  }
}
