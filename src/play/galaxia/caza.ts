// ☠ PATRULLA CAZA-PIRATAS: una flota de guerra en este modo busca sola naves piratas en tu imperio y hasta 2 saltos
// fuera de tu perímetro, va a por ellas (seek and destroy: el combate naval se libra al acabar el turno, como siempre) y,
// si no hay ninguna a su alcance, vuelve a su base. Solo ataca lo que puede ganar: piratas con fuerza no mayor que su Armada.
import { L } from '../../i18n';
import { galaxy, gstate, ownerOf, save, type GState } from './estado';
import { other } from './gen';
import { armada, findPath, fl, fleetById, type Fleet } from './flotas';

interface CazaState {
  hunt: Record<string, string>; // flota → sistema base
}
export function caza(g: GState): CazaState {
  const x = g as GState & { caza?: CazaState };
  x.caza ??= { hunt: {} };
  return x.caza;
}
export const RANGE = 2; // saltos fuera del perímetro
export const isHunting = (g: GState, id: string) => !!caza(g).hunt[id];
const isPirateFac = (fac: string) => fac === 'piratas' || fac === 'libre';

/** Sistemas que patrulla: los tuyos y los que están a 2 saltos o menos de alguno. */
export function huntZone(g: GState): Map<string, number> {
  const gal = galaxy(g);
  const d = new Map<string, number>();
  const q: string[] = [];
  for (const s of gal.systems)
    if (ownerOf(g, s.id) === 'anarquia') {
      d.set(s.id, 0);
      q.push(s.id);
    }
  while (q.length) {
    const a = q.shift()!;
    const da = d.get(a)!;
    if (da >= RANGE) continue;
    for (const l of gal.adj[a]) {
      if (l.kind === 'salto') continue;
      const b = other(l, a);
      if (!d.has(b)) (d.set(b, da + 1), q.push(b));
    }
  }
  return d;
}
export function huntBlock(g: GState, f: Fleet): string | null {
  if (!armada(f)) return L('Hacen falta naves de guerra.', 'Warships are required.');
  return null;
}
export function toggleHunt(id: string): string | null {
  const g = gstate();
  const f = g && fleetById(g, id);
  if (!g || !f) return L('Esa flota ya no existe.', 'That fleet no longer exists.');
  const c = caza(g);
  if (c.hunt[id]) {
    delete c.hunt[id];
    save();
    return null;
  }
  const why = huntBlock(g, f);
  if (why) return why;
  // la base: donde está ahora si es tuyo; si no, tu sistema más cercano
  c.hunt[id] = ownerOf(g, f.at) === 'anarquia' ? f.at : (galaxy(g).systems.find((s) => ownerOf(g, s.id) === 'anarquia')?.id ?? f.at);
  f.convoy = undefined;
  save();
  return null;
}
/** Antes de mover: cada cazadora ociosa (o persiguiendo) elige la presa pirata más cercana que puede vencer dentro de su zona. */
export function cazaPreTurn(g: GState): string[] {
  const c = caza(g);
  const ids = Object.keys(c.hunt);
  if (!ids.length) return [];
  const notes: string[] = [];
  const gal = galaxy(g);
  const zone = huntZone(g);
  const claimed = new Set<string>();
  for (const id of ids) {
    const f = fleetById(g, id);
    if (!f || !armada(f)) {
      delete c.hunt[id];
      if (f) notes.push(L(`☠ ${f.name} deja la caza de piratas: ya no le quedan naves de guerra.`, `☠ ${f.name} stops hunting pirates: no warships left.`));
      continue;
    }
    if (f.prog) continue; // en mitad de una ruta: decide al llegar
    const pw = armada(f);
    // presas: patrullas piratas dentro de la zona que puede vencer, por cercanía
    const preys = fl(g)
      .patrols.filter((p) => isPirateFac(p.fac) && !p.civil && zone.has(p.at) && p.str <= pw && !claimed.has(p.id))
      .map((p) => ({ p, path: p.at === f.at ? [] : findPath(g, f.at, p.at, f.mode, pw + 1) }))
      .filter((x) => x.path !== null)
      .sort((a, b) => a.path!.length - b.path!.length);
    const best = preys[0];
    if (best) {
      claimed.add(best.p.id);
      // ¿ya va hacia ella? no hace falta avisar otra vez
      const already = f.path.length && f.path[f.path.length - 1] === best.p.at;
      f.path = best.path!;
      f.wait = undefined;
      if (!already && best.path!.length)
        notes.push(L(`☠ ${f.name} sale de caza: piratas (fuerza ${best.p.str}) en ${gal.byId[best.p.at].name}, a ${best.path!.length} salto${best.path!.length > 1 ? 's' : ''}.`, `☠ ${f.name} goes hunting: pirates (strength ${best.p.str}) at ${gal.byId[best.p.at].name}, ${best.path!.length} jump${best.path!.length > 1 ? 's' : ''} away.`));
      continue;
    }
    // sin presa: vuelve a la base (si sigue siendo tuya)
    let base = c.hunt[id];
    if (ownerOf(g, base) !== 'anarquia') base = c.hunt[id] = gal.systems.find((s) => ownerOf(g, s.id) === 'anarquia')?.id ?? base;
    if (f.at !== base && !(f.path.length && f.path[f.path.length - 1] === base)) {
      const p = findPath(g, f.at, base, f.mode, pw + 1);
      if (p) f.path = p;
    }
  }
  return notes;
}
