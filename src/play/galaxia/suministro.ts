// 📦 SUMINISTRO DE OBRAS: una obra encargada sin materiales espera en cola. Aquí se calcula qué falta, quién lo trae
// (red de relés, convoyes, producción de Roca Negra) y en cuántos turnos; si no hay convoy, qué transporte libre
// se puede asignar.
import { L } from '../../i18n';
import { bagText, galaxy, GLOBAL_RES, GRES_INFO, gstate, ownerOf, stockOf, type GRes, type GState } from './estado';
import { eatsOf, economy, lackBag, queueOf, relayLinked, spareOf } from './economia';
import { cargoCap, etaTurns, findPath, fl, setConvoy, type Fleet } from './flotas';

type Bag = Partial<Record<GRes, number>>;
export interface SupplyPlan {
  miss: Bag; // lo que falta ahora en el almacén
  turns: number | null; // turnos estimados hasta tenerlo todo (null: nadie lo trae)
  how: string; // quién lo trae
  warn?: string; // aviso (sin convoy, el origen no lo tiene, convoy parado…)
  convoys: Fleet[]; // convoyes que atienden el sector
  free: { f: Fleet; turns: number | null }[]; // transportes libres que se pueden asignar
}
const nm = (g: GState, id: string) => galaxy(g).byId[id].name;
/** Lo que esperan todas las obras sin materiales de un sector (sumado). */
export function waitingAt(g: GState, sys: string): Bag {
  const out: Bag = {};
  for (const j of queueOf(g)) if (j.sys === sys && j.wait) for (const [k, v] of Object.entries(j.wait)) out[k as GRes] = (out[k as GRes] ?? 0) + (v ?? 0);
  return out;
}
/** Turnos que tarda en producirse lo que falta con el balance de Roca Negra (o del tesoro, para el oro). */
function byProduction(g: GState, miss: Bag): number | null {
  const net = economy(g).net;
  let t = 0;
  for (const [k, v] of Object.entries(miss)) {
    const n = net[k as GRes] ?? 0;
    if (n <= 0) return null;
    t = Math.max(t, Math.ceil((v ?? 0) / n));
  }
  return t;
}
/** Turnos de viaje de una flota entre dos sistemas (por su modo y velocidad). */
function legTurns(g: GState, f: Fleet, a: string, b: string): number | null {
  if (a === b) return 0;
  const p = findPath(g, a, b, f.mode);
  if (!p) return null;
  return etaTurns(g, { ...f, at: a, prog: 0, mv: undefined }, p);
}
/** Turnos para que un convoy que atiende `sys` traiga la carga (viaje de ida al origen, carga y vuelta; varios viajes si no cabe). */
function convoyTurns(g: GState, f: Fleet, sys: string, miss: Bag): number | null {
  const load = Object.values(miss).reduce((a, v) => a + (v ?? 0), 0);
  const c = f.convoy!;
  const stops = [c.a, c.b, c.c].filter(Boolean) as string[];
  const src = stops.find((x) => x !== sys) ?? c.a;
  const leg = legTurns(g, f, src, sys);
  if (leg === null) return null;
  const dest = f.path.length ? f.path[f.path.length - 1] : f.at;
  const toDest = f.path.length ? etaTurns(g, f) : 0;
  // va hacia el sector: si ya lleva lo que falta, llega con ello; si no, tiene que volver al origen y regresar
  const carries = Object.entries(miss).every(([k, v]) => (f.cargo[k as GRes] ?? 0) >= (v ?? 0));
  let first: number;
  if (dest === sys) first = carries ? toDest : toDest + 2 * leg;
  else first = toDest + (legTurns(g, f, dest, sys) ?? leg);
  const cap = Math.max(1, cargoCap(f));
  const trips = Math.max(1, Math.ceil(load / cap));
  return first + (trips - 1) * 2 * leg;
}
/** Plan de suministro para lo que necesita un sector (`need`: el coste de sus obras sin materiales). */
export function supplyPlan(g: GState, sys: string, need: Bag): SupplyPlan {
  const home = galaxy(g).home;
  const miss = lackBag(g, sys, need);
  const local: Bag = {};
  const global: Bag = {};
  for (const [k, v] of Object.entries(miss)) ((GLOBAL_RES.includes(k as GRes) ? global : local)[k as GRes] = v);
  const convoys = fl(g).fleets.filter((f) => f.convoy && !f.convoy.ally && [f.convoy.a, f.convoy.b, f.convoy.c].includes(sys));
  const out: SupplyPlan = { miss, turns: 0, how: '', convoys, free: [] };
  if (!Object.keys(miss).length) return { ...out, how: L('Ya está todo en el almacén: arranca al acabar el turno.', 'Everything is in stock: it starts at turn end.') };
  const parts: string[] = [];
  let turns: number | null = 0;
  const worst = (t: number | null) => (turns = turns === null || t === null ? null : Math.max(turns, t));
  // oro (tesoro común): solo lo da la producción
  if (Object.keys(global).length) {
    const t = byProduction(g, global);
    worst(t);
    parts.push(t === null ? L(`${bagText(global)}: tu tesoro no crece, no llegará solo`, `${bagText(global)}: your treasury is not growing, it won't arrive by itself`) : L(`${bagText(global)} del tesoro en ~${t} t`, `${bagText(global)} from the treasury in ~${t} t`));
  }
  if (Object.keys(local).length) {
    if (sys === home) {
      const t = byProduction(g, local);
      worst(t);
      parts.push(t === null ? L(`${bagText(local)}: Roca Negra no lo produce`, `${bagText(local)}: Black Rock doesn't produce it`) : L(`${bagText(local)} de la producción de Roca Negra en ~${t} t`, `${bagText(local)} from Black Rock's output in ~${t} t`));
    } else {
      // ¿lo tiene el origen? (Roca Negra o el otro extremo del convoy)
      const srcOf = (f?: Fleet) => (f ? ([f.convoy!.a, f.convoy!.b, f.convoy!.c].filter(Boolean) as string[]).find((x) => x !== sys) ?? home : home);
      // lo que puede soltar el origen para obras (Roca Negra tira de su reserva, pero no de la comida de 5 turnos)
      const avail = (src: string, k: GRes) => (src === home ? Math.max(0, (stockOf(g, src)[k] ?? 0) - (eatsOf(g, src)[k] ?? 0) * 5) : spareOf(g, src, k));
      const short = (src: string) => Object.entries(local).filter(([k, v]) => avail(src, k as GRes) < (v ?? 0)).map(([k]) => GRES_INFO[k as GRes].name.toLowerCase());
      const load = Object.values(local).reduce((a, v) => a + (v ?? 0), 0);
      if (relayLinked(g).includes(sys)) {
        const s = short(home);
        worst(s.length ? byProduction(g, local) : 1);
        parts.push(L(`${bagText(local)} por la red de relés en 1 t`, `${bagText(local)} via the relay network in 1 t`));
        if (s.length) out.warn = L(`Roca Negra no tiene bastante ${s.join(', ')} de sobra: llegará cuando se produzca.`, `Black Rock lacks spare ${s.join(', ')}: it arrives once produced.`);
      } else if (convoys.length) {
        const ts = convoys.map((f) => ({ f, t: convoyTurns(g, f, sys, local) })).filter((x) => x.t !== null).sort((a, b) => a.t! - b.t!);
        const best = ts[0];
        worst(best ? best.t : null);
        parts.push(best ? L(`${bagText(local)} con el convoy ${best.f.name} en ~${best.t} t`, `${bagText(local)} on convoy ${best.f.name} in ~${best.t} t`) : L(`${bagText(local)}: el convoy no encuentra ruta`, `${bagText(local)}: the convoy has no route`));
        const stuck = convoys.find((f) => f.wait);
        const s = short(srcOf(best?.f ?? convoys[0]));
        if (stuck) out.warn = L(`⏸ ${stuck.name} está parado: ${stuck.wait}`, `⏸ ${stuck.name} is stopped: ${stuck.wait}`);
        else if (s.length) out.warn = L(`En ${nm(g, srcOf(best?.f ?? convoys[0]))} no sobra bastante ${s.join(', ')}: el convoy lo traerá cuando lo haya.`, `${nm(g, srcOf(best?.f ?? convoys[0]))} lacks spare ${s.join(', ')}: the convoy brings it when available.`);
      } else {
        turns = null;
        parts.push(L(`${bagText(local)}: ningún convoy atiende ${nm(g, sys)}`, `${bagText(local)}: no convoy serves ${nm(g, sys)}`));
        // transportes libres: con bodega, sin convoy y sin mercenarios
        out.free = fl(g)
          .fleets.filter((f) => cargoCap(f) > 0 && !f.convoy && f.merc === undefined && !f.colon)
          .map((f) => {
            const toHome = f.prog ? null : legTurns(g, f, f.at, home);
            const leg = legTurns(g, f, home, sys);
            const cap = Math.max(1, cargoCap(f));
            const t = toHome === null || leg === null ? null : toHome + leg + (Math.ceil(load / cap) - 1) * 2 * leg;
            return { f, t };
          })
          .sort((a, b) => (a.t ?? 999) - (b.t ?? 999))
          .map(({ f, t }) => ({ f, turns: t }));
        out.warn = out.free.length
          ? L(`⚠ No hay convoy: asígnale uno de tus transportes libres.`, `⚠ No convoy: assign one of your free transports.`)
          : L(`⚠ No hay convoy ni transportes libres: encarga un carguero en un astillero y móntale una ruta de convoy.`, `⚠ No convoy and no free transports: order a freighter at a shipyard and give it a convoy route.`);
      }
    }
  }
  return { ...out, turns, how: parts.join(' · ') };
}
/** Texto corto: «faltan X; llega en ~N turnos con …» */
export function supplyText(g: GState, sys: string, need: Bag): string {
  const p = supplyPlan(g, sys, need);
  if (!Object.keys(p.miss).length) return p.how;
  return [
    L(`Faltan ${bagText(p.miss)}.`, `Missing ${bagText(p.miss)}.`),
    p.turns !== null ? L(`Llega en ~${p.turns} turno${p.turns === 1 ? '' : 's'}: ${p.how}.`, `Arrives in ~${p.turns} turn${p.turns === 1 ? '' : 's'}: ${p.how}.`) : `${p.how}.`,
    p.warn ?? '',
  ]
    .filter(Boolean)
    .join(' ');
}
/** 🚚 Asigna un transporte libre como convoy Roca Negra ⇄ sector (carga primero en Roca Negra). */
export function assignSupply(fid: string, sys: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  if (ownerOf(g, sys) !== 'anarquia') return L('El sector ya no es tuyo.', 'The sector is no longer yours.');
  return setConvoy(fid, galaxy(g).home, sys);
}
