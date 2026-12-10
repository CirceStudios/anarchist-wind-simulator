// 🜏 Misiones de Circe: el juego calcula qué misiones son realistas AHORA (cercanas, medibles y con plazo) y Circe
// elige una del menú y la cuenta con su voz. Cada turno se comprueba si se ha cumplido.
import { L } from '../../i18n';
import { galaxy, GRES_INFO, mineSys, ownerOf, type GRes, type GState, garrisonOf } from './estado';
import { fl } from './flotas';
import { lg } from './logistica';
import { pol } from './politica';
import { hasColony, network, relayLinked, shortages } from './economia';
import { other } from './gen';

export type CMisKind = 'tomar' | 'limpiar' | 'explorar' | 'convoy' | 'atalaya' | 'naval' | 'abastecer';
export interface CMision {
  id: string; // id del menú (p. ej. «tomar:s12»)
  kind: CMisKind;
  target?: string; // sistema
  res?: GRes; // para abastecer
  base?: number;
  text: string; // lo que se mide, en claro
  plazo: number; // turnos
}
/** Sistemas a 1..max saltos de tus mundos (sin contar los propios), con su distancia. */
export function nearIds(g: GState, max = 3): Map<string, number> {
  const gal = galaxy(g);
  const dist = new Map<string, number>();
  let front = mineSys(g).map((s) => s.id);
  front.forEach((id) => dist.set(id, 0));
  for (let d = 1; d <= max; d++) {
    const next: string[] = [];
    for (const a of front)
      for (const l of gal.adj[a]) {
        if (l.kind === 'salto') continue;
        const b = other(l, a);
        if (dist.has(b)) continue;
        dist.set(b, d);
        next.push(b);
      }
    front = next;
  }
  for (const [id, d] of [...dist]) if (!d) dist.delete(id);
  return dist;
}
/** El menú de misiones factibles ahora mismo (máximo 8, las más cercanas primero). */
export function missionMenu(g: GState): CMision[] {
  const gal = galaxy(g);
  const out: CMision[] = [];
  const near = [...nearIds(g, 2)].filter(([id]) => g.explored.includes(id)).sort((a, b) => a[1] - b[1]);
  const name = (id: string) => gal.byId[id].name;
  for (const [id, d] of near) {
    if (ownerOf(g, id) !== 'libre') continue;
    const gar = garrisonOf(g, id);
    if (gar > 0)
      out.push({
        id: `limpiar:${id}`,
        kind: 'limpiar',
        target: id,
        text: L(
          `Limpiar los piratas atrincherados en ${name(id)} (${d} salto${d > 1 ? 's' : ''}, guarnición ${gar})`,
          `Clear the pirates entrenched in ${name(id)} (${d} jump${d > 1 ? 's' : ''}, garrison ${gar})`,
        ),
        plazo: 8,
      });
    else if (d === 1)
      out.push({
        id: `tomar:${id}`,
        kind: 'tomar',
        target: id,
        text: L(
          `Hacer tuyo ${name(id)} (a 1 salto, sin defensas): colonia o puesto de avanzada`,
          `Claim ${name(id)} (1 jump away, undefended): colony or outpost`,
        ),
        plazo: 10,
      });
    if (d === 1 && gar === 0 && !lg(g).watch[id])
      out.push({
        id: `atalaya:${id}`,
        kind: 'atalaya',
        target: id,
        text: L(`Levantar una atalaya en ${name(id)} para vigilar la frontera`, `Build a watchtower in ${name(id)} to guard the frontier`),
        plazo: 8,
      });
  }
  const net = network(g);
  const relays = relayLinked(g);
  for (const s of mineSys(g))
    if (s.id !== gal.home && hasColony(g, s.id) && !net.has(s.id) && !relays.includes(s.id) && !fl(g).fleets.some((f) => f.convoy && (f.convoy.a === s.id || f.convoy.b === s.id)))
      out.push({
        id: `convoy:${s.id}`,
        kind: 'convoy',
        target: s.id,
        text: L(`Abrir un convoy de suministro con ${name(s.id)}, aislado de la red`, `Open a supply convoy to ${name(s.id)}, isolated from the network`),
        plazo: 4,
      });
  for (const x of shortages(g).slice(0, 2))
    out.push({
      id: `abastecer:${x.sys}:${x.k}`,
      kind: 'abastecer',
      target: x.sys,
      res: x.k,
      text: L(
        `Que a ${name(x.sys)} no le falte ${GRES_INFO[x.k].name.toLowerCase()} (se agota en ${x.runway} turnos)`,
        `Keep ${name(x.sys)} supplied with ${GRES_INFO[x.k].name.toLowerCase()} (runs out in ${x.runway} turns)`,
      ),
      plazo: 6,
    });
  out.push({
    id: 'explorar',
    kind: 'explorar',
    base: g.explored.length,
    text: L('Explorar tres sistemas nuevos (sondas o flotas)', 'Explore three new systems (probes or fleets)'),
    plazo: 6,
  });
  if (fl(g).fleets.some((f) => Object.entries(f.ships).some(([c, n]) => (n ?? 0) > 0 && !['carguero', 'granCarguero', 'colonia', 'cientifica', 'constructora'].includes(c))))
    out.push({
      id: 'naval',
      kind: 'naval',
      base: pol(g).prev.lastWin,
      text: L('Ganar una batalla naval contra piratas o enemigos', 'Win a naval battle against pirates or enemies'),
      plazo: 10,
    });
  // variedad: como mucho 2 de cada tipo (las más cercanas)
  const per: Record<string, number> = {};
  return out.filter((m) => (per[m.kind] = (per[m.kind] ?? 0) + 1) <= 2).slice(0, 8);
}
/** ¿Cumplida? */
export function missionDone(g: GState, m: CMision): boolean {
  const t = m.target ?? '';
  switch (m.kind) {
    case 'tomar':
      return ownerOf(g, t) === 'anarquia';
    case 'limpiar':
      return garrisonOf(g, t) === 0;
    case 'atalaya':
      return !!lg(g).watch[t] || ownerOf(g, t) === 'anarquia';
    case 'convoy':
      return fl(g).fleets.some((f) => f.convoy && (f.convoy.a === t || f.convoy.b === t)) || network(g).has(t) || relayLinked(g).includes(t);
    case 'abastecer':
      return !shortages(g).some((x) => x.sys === t && x.k === m.res);
    case 'explorar':
      return g.explored.length >= (m.base ?? 0) + 3;
    case 'naval':
      return pol(g).prev.lastWin > (m.base ?? -99);
  }
}
