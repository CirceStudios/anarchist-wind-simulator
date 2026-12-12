import { L } from '../../i18n';
import { galaxy, gstate, probeBlock, probeOrigin, probeScanTurns, probeTravel, save, type GState } from './estado';
import { etaFrom, fl, pathFor, shipBlock, shipTurns, yardWait } from './flotas';
import { buildTurns, INST, instOf, lackBag, levelCost } from './economia';
import { sciScan } from './logistica';
import type { RecursoGobierno } from './gobierno';
import { interpretarOrden, type PropuestaOrden } from './ordenesChat';
import { empireRoom, empireTargets } from './ordenesImperio';
import { constructionProgress, scienceProgress, type OperationTracking } from './seguimientoCirce';

export type CirceDraftItem = { t: string; done?: string; discarded?: boolean; tracking?: OperationTracking } & (
  { kind: 'orden'; p: PropuestaOrden } | { kind: 'plan'; resource: RecursoGobierno } | { kind: 'fallo'; msg: string }
);
type Dossier = { turn: number; items: CirceDraftItem[]; history?: CirceDraftItem[] };
const runningBriefs = new WeakSet<GState>();
export const briefInFlight = (g: GState) => runningBriefs.has(g);
export function beginBriefExecution(g: GState) {
  if (briefInFlight(g)) return;
  runningBriefs.add(g);
  return () => runningBriefs.delete(g);
}
const ext = (g: GState) => g as GState & { operacionesCirce?: Dossier };
export const circeDossier = (g: GState) => ext(g).operacionesCirce;
export const briefEntries = (g: GState) => {
  const d = circeDossier(g);
  return d ? [...d.items, ...(d.history ?? [])] : [];
};
export const pendingOperation = (item: CirceDraftItem) => item.kind !== 'fallo' && !item.done && !item.discarded;
export const reviewableOperation = (g: GState, dossier: Dossier, item: CirceDraftItem) =>
  pendingOperation(item) && g.turn === (item.kind === 'orden' ? item.p.turn : dossier.turn);
export type DecisionRoom = 'cuartel' | 'gabinete' | 'asamblea' | 'embajadas' | 'inteligencia';

export function operationRoom(item: CirceDraftItem): DecisionRoom | undefined {
  if (item.kind === 'fallo') return undefined;
  if (item.kind === 'plan') return 'asamblea';
  switch (item.p.order.kind) {
    case 'accion_imperio': return empireRoom(item.p.order.action);
    case 'inteligencia': return 'inteligencia';
    case 'accion_mapa': return item.p.order.action.type === 'politica' ? 'asamblea' : 'cuartel';
    case 'accion_sector':
      switch (item.p.order.action.type) {
        case 'puesto':
        case 'expedicion': return 'gabinete';
        case 'avanzada':
        case 'cancelar_suministros': return 'asamblea';
        default: return 'cuartel';
      }
    case 'sonda':
    case 'sondeo_auto':
    case 'sitio_cientifico':
    case 'investigar':
    case 'encolar':
    case 'desencolar': return 'gabinete';
    case 'rumbo': return item.p.order.survey ? 'gabinete' : 'cuartel';
    case 'convoy':
    case 'nave':
    case 'parar_flota':
    case 'avanzar_flota':
    case 'deshacer_flota': return 'cuartel';
    case 'respuesta_diplomatica': return 'embajadas';
    default: return 'asamblea';
  }
}

export function publishCirceDossier(g: GState, items: CirceDraftItem[]) {
  if (gstate() !== g || briefInFlight(g) || !items.length) return;
  const history = briefEntries(g).filter((item) => item.tracking);
  ext(g).operacionesCirce = { turn: g.turn, items, ...(history.length ? { history } : {}) };
  save();
}

export function updateCirceDossier(g: GState, dossier: Dossier, items: CirceDraftItem[]) {
  if (gstate() !== g || circeDossier(g) !== dossier) return;
  ext(g).operacionesCirce = { ...dossier, items };
  save();
}

export function recheckBriefOrder(g: GState, dossier: Dossier, index: number) {
  const item = dossier.items[index];
  if (!item?.t || briefInFlight(g) || gstate() !== g || circeDossier(g) !== dossier || item.done || item.discarded || item.kind === 'plan') return;
  const parsed = interpretarOrden(g, item.t);
  const revised: CirceDraftItem = parsed.proposal ? { kind: 'orden', t: item.t, p: parsed.proposal }
    : { kind: 'fallo', t: item.t, msg: parsed.message ?? L('No se puede formular una orden específica con ese texto.', 'This text cannot be turned into a specific order.') };
  updateCirceDossier(g, dossier, dossier.items.map((it, i) => i === index ? revised : it));
}

export function operationSystems(g: GState, item: CirceDraftItem): string[] {
  if (item.kind !== 'orden') return [];
  const o = item.p.order;
  const ids = o.kind === 'accion_imperio' ? empireTargets(o.action)
    : o.kind === 'accion_mapa' && o.action.type === 'parada' ? [...o.action.stops, o.sys]
    : o.kind === 'accion_mapa' && o.action.type === 'salto' ? [o.action.from, o.sys]
    : 'sys' in o ? [o.sys] : o.kind === 'convoy' ? [o.a, o.b]
    : 'fleet' in o ? [fl(g).fleets.find((f) => f.id === o.fleet)?.at] : [];
  const gal = galaxy(g);
  return [...new Set(ids.filter((id): id is string => !!id && !!gal.byId[id] && g.explored.includes(id)))];
}

export function buildingForecast(g: GState, sys: string, body: string, kind: keyof typeof INST, level: number): string {
  const duration = buildTurns(g, sys, level);
  const costs = levelCost(INST[kind], level);
  const wait = Object.keys(lackBag(g, sys, costs)).length ? costs : undefined;
  return constructionProgress(g, { id: '', sys, body, k: kind, lvl: level, left: duration, total: duration, wait }, true);
}

export function operationForecast(g: GState, item: CirceDraftItem): string | undefined {
  if (item.kind !== 'orden' || !pendingOperation(item)) return;
  const o = item.p.order;
  if (o.kind === 'investigar' || o.kind === 'encolar') return scienceProgress(g, o.id, o.kind);
  if (o.kind === 'nave') {
    const why = shipBlock(g, o.sys, o.cls);
    if (why) return why;
    const queue = yardWait(g, o.sys), build = shipTurns(o.cls, g, o.sys);
    return L(`Cola: ${queue} t · grada: ${build} t · botadura estimada al abrir la jornada ${g.turn + queue + build}.`,
      `Queue: ${queue} t · slipway: ${build} t · estimated launch at the start of day ${g.turn + queue + build}.`);
  }
  if (o.kind === 'obra') {
    const level = o.slot === undefined ? 1 : (instOf(g, o.sys, o.body)[o.slot]?.lvl ?? 0) + 1;
    return buildingForecast(g, o.sys, o.body, o.k, level);
  }
  if (o.kind === 'sonda') {
    const why = probeBlock(g, o.sys);
    if (why) return why;
    const origin = probeOrigin(g, o.sys);
    if (!origin) return L('No hay un punto de lanzamiento al alcance.', 'No launch point is within range.');
    const arrival = g.turn + probeTravel(origin.jumps), scan = probeScanTurns();
    return L(`Sale al confirmar · llegada jornada ${arrival} · resultados al abrir la jornada ${arrival + scan}, si no cambia la velocidad de sondeo.`,
      `Launches on approval · arrives day ${arrival} · results at the start of day ${arrival + scan}, if survey speed stays the same.`);
  }
  if (o.kind === 'rumbo') {
    const fleet = fl(g).fleets.find((f) => f.id === o.fleet);
    const path = fleet && pathFor(g, fleet, o.sys);
    if (!fleet || !path) return L('No hay una ruta disponible.', 'No route is available.');
    const travel = etaFrom(g, fleet, path);
    if (!Number.isFinite(travel)) return L('No se puede estimar el viaje actualmente.', 'Travel time cannot currently be estimated.');
    const science = fleet.ships.cientifica ?? 0;
    const scan = o.survey && science > 0 ? Math.ceil(sciScan(g) / science) : 0;
    return L(`Viaje estimado: ${travel} t${scan ? ` · sondeo: hasta ${scan} t si la flota puede quedarse` : ''}. Sin incidentes ni cambios de rumbo.`,
      `Estimated travel: ${travel} t${scan ? ` · survey: up to ${scan} t if the fleet can stay` : ''}. Assumes no incidents or changes of course.`);
  }
}
