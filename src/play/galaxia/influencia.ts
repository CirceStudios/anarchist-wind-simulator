// 🛣 ÁREA DE INFLUENCIA: por territorio propio o aliado se viaja más rápido (2 sistemas por turno, para cualquier
// imperio); por territorio enemigo, neutral o inexplorado, 1. El Rey suma las Hipervías (3 y 4).
import { ownerOf, type GState } from './estado';
import { dip, RIVALS, type Rival } from './diplomacia';
import { rtOf } from './rivdip';
import { other, type Fac } from './gen';
import { galaxy } from './estado';
import { lg } from './logistica';

const isRival = (f: string): f is Rival => (RIVALS as string[]).includes(f);
/** ¿Es ese sistema territorio amigo para la facción `fac`? (suyo o de un aliado) */
export function friendlyFor(g: GState, fac: Fac, sys: string): boolean {
  const own = ownerOf(g, sys);
  if (own === fac) return true;
  // el Rey y la Llama Negra son aliados; un rival con alianza también
  const kingSide = (f: Fac) => f === 'anarquia' || f === 'llama';
  if (kingSide(fac)) return kingSide(own) || (isRival(own) && dip(g).rel[own]?.treaty === 'alianza');
  if (isRival(fac)) {
    if (kingSide(own)) return dip(g).rel[fac]?.treaty === 'alianza';
    if (isRival(own)) return rtOf(g, fac, own) === 'coalicion';
  }
  return false;
}
/** ¿Ruta entre dos sistemas amigos para `fac`? */
export const friendlyHop = (g: GState, fac: Fac, a: string, b: string) => friendlyFor(g, fac, a) && friendlyFor(g, fac, b);
/** Un turno de viaje de una flota de IA: el primer salto siempre; un segundo si los dos van por territorio amigo. */
export function travel(g: GState, fac: Fac, from: string, stepper: (at: string) => string): string {
  // 2 saltos por turno; 3 si todo el trayecto va por territorio propio o aliado. Una flota tuya parada en medio les cierra el paso.
  let at = from;
  let friendly = true;
  const blocked = (id: string) => fac !== 'anarquia' && !!(g as GState & { fl?: { fleets: { at: string; prog: number }[] } }).fl?.fleets.some((x) => x.at === id && !x.prog);
  for (let i = 0; i < 3; i++) {
    const nx = stepper(at);
    if (nx === at) break;
    friendly &&= friendlyHop(g, fac, at, nx);
    if (i === 2 && !friendly) break;
    at = nx;
    if (blocked(at)) break;
  }
  return at;
}

/** 🗺 Tu área de influencia: tus sistemas (colonias y puestos de avanzada), tus atalayas y tus puestos de investigación. */
export const inInfluence = (g: GState, sys: string) => ownerOf(g, sys) === 'anarquia' || !!lg(g).watch[sys] || !!lg(g).posts[sys];
/** ¿Está el sistema dentro de tu área de influencia o a un salto de ella? (para colonizar y levantar puestos de avanzada) */
export const nearInfluence = (g: GState, sys: string) =>
  inInfluence(g, sys) || galaxy(g).adj[sys].some((l) => l.kind !== 'salto' && inInfluence(g, other(l, sys)));
