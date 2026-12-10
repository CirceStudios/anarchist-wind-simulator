// 🜏 Misiones de Circe: el juego calcula qué misiones son realistas AHORA (cercanas, medibles y con plazo) y Circe
// elige una del menú y la cuenta con su voz. Cada turno se comprueba si se ha cumplido.
import { L } from '../../i18n';
import { FAC_NAME, galaxy, GRES_INFO, mineSys, ownerOf, type GRes, type GState, garrisonOf } from './estado';
import { armada, fl } from './flotas';
import { atPeace } from './diplomacia';
import { lg } from './logistica';
import { pol } from './politica';
import { colonizeCost, colonizeLabor, eco, habitable, hasColony, network, relayLinked, shortages } from './economia';
import { other } from './gen';

export type CMisKind = 'colonizar' | 'tomar' | 'limpiar' | 'cazar' | 'saquear' | 'explorar' | 'convoy' | 'atalaya' | 'naval' | 'abastecer';
export interface CMision {
  id: string; // id del menú (p. ej. «tomar:s12»)
  kind: CMisKind;
  target?: string; // sistema (o la patrulla, en cazar/saquear)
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
/** Lo que tenemos para cumplir misiones: así Circe solo propone lo que está a nuestro alcance. */
function means(g: GState) {
  const fleets = fl(g).fleets;
  const troops = fleets.reduce((a, f) => a + (f.troops ?? 0), 0);
  const power = Math.max(0, ...fleets.map((f) => armada(f)));
  const colonyShip = fleets.some((f) => (f.ships.colonia ?? 0) > 0);
  const builder = fleets.some((f) => (f.ships.constructora ?? 0) > 0);
  const cost = colonizeCost(g);
  // ¿podemos pagar una colonia (nave + suministros) o casi (70 %)?
  const afford = Object.entries(cost).every(([k, v]) => (g.res[k as GRes] ?? 0) >= (v ?? 0) * 0.7) && eco(g).labor >= colonizeLabor(g) * 0.7;
  return { troops, power, colonyShip, builder, afford };
}
const hostile = (fac: string, g: GState) => fac === 'piratas' || fac === 'libre' || !atPeace(fac, g);
/** Un mundo colonizable conocido en el sistema (el más habitable). */
export function colonizable(g: GState, id: string) {
  if (ownerOf(g, id) !== 'libre' || !g.explored.includes(id)) return undefined;
  return galaxy(g)
    .byId[id].bodies.filter(habitable)
    .sort((a, b) => b.habit - a.habit)[0];
}
/**
 * El menú de misiones factibles ahora mismo, POR PRIORIDAD (la primera es la que más conviene):
 * 1 colonizar · 2 limpiar un nido pirata que estorba · 3 acabar con una flota enemiga · 4 saquear un convoy enemigo ·
 * 5 abastecer / abrir convoy · 6 puesto de avanzada · 7 atalaya · 8 explorar. Solo entra lo que nuestros medios permiten.
 */
export function missionMenu(g: GState): CMision[] {
  const gal = galaxy(g);
  const out: (CMision & { prio: number; d: number })[] = [];
  const near = [...nearIds(g, 2)].filter(([id]) => g.explored.includes(id));
  const name = (id: string) => gal.byId[id].name;
  const m = means(g);
  const mine = new Set(mineSys(g).map((s) => s.id));
  const jumps = (d: number) => L(`${d} salto${d > 1 ? 's' : ''}`, `${d} jump${d > 1 ? 's' : ''}`);
  for (const [id, d] of near) {
    if (ownerOf(g, id) !== 'libre') continue;
    const gar = garrisonOf(g, id);
    const world = colonizable(g, id);
    // 1 · colonizar: un mundo habitable a 1 salto, sin piratas, y con medios para la expedición
    if (world && d === 1 && gar === 0 && (m.colonyShip || m.afford))
      out.push({
        id: `colonizar:${id}`,
        kind: 'colonizar',
        target: id,
        prio: 1 - world.habit / 1000, // la más habitable, primero
        d,
        text: L(
          `Colonizar ${world.name} en ${name(id)} (a 1 salto, habitabilidad ${world.habit} %)${m.colonyShip ? '' : ': hay que construir una nave colonia'}`,
          `Colonize ${world.name} in ${name(id)} (1 jump, habitability ${world.habit}%)${m.colonyShip ? '' : ': a colony ship must be built'}`,
        ),
        plazo: m.colonyShip ? 8 : 12,
      });
    // 2 · limpiar un nido pirata, si tenemos escuadras para el asalto (más prioritario si esconde un mundo habitable)
    if (gar > 0 && m.troops >= gar)
      out.push({
        id: `limpiar:${id}`,
        kind: 'limpiar',
        target: id,
        prio: world ? 1.5 : 2,
        d,
        text: L(
          `Limpiar el nido pirata de ${name(id)} (${jumps(d)}, guarnición ${gar})${world ? `: después se puede colonizar ${world.name}` : ''}`,
          `Clear the pirate nest at ${name(id)} (${jumps(d)}, garrison ${gar})${world ? `: then ${world.name} can be colonized` : ''}`,
        ),
        plazo: 8,
      });
    // 6 · puesto de avanzada donde no hay mundo habitable
    if (!world && d === 1 && gar === 0 && m.builder)
      out.push({
        id: `tomar:${id}`,
        kind: 'tomar',
        target: id,
        prio: 6,
        d,
        text: L(`Levantar un puesto de avanzada en ${name(id)} (a 1 salto, sin mundos habitables)`, `Raise an outpost in ${name(id)} (1 jump, no habitable worlds)`),
        plazo: 10,
      });
    // 7 · atalaya de frontera
    if (d === 1 && gar === 0 && !lg(g).watch[id] && m.builder)
      out.push({
        id: `atalaya:${id}`,
        kind: 'atalaya',
        target: id,
        prio: 7,
        d,
        text: L(`Levantar una atalaya en ${name(id)} para vigilar la frontera`, `Build a watchtower in ${name(id)} to guard the frontier`),
        plazo: 8,
      });
  }
  // 3 · acabar con una flota enemiga que podamos vencer · 4 · saquear un convoy enemigo
  for (const p of fl(g).patrols) {
    const d = mine.has(p.at) ? 0 : near.find(([id]) => id === p.at)?.[1];
    if (d === undefined || !hostile(p.fac, g)) continue;
    const who = p.fac === 'piratas' || p.fac === 'libre' ? L('piratas', 'pirates') : FAC_NAME[p.fac as keyof typeof FAC_NAME];
    if (p.civil === 'convoy' && m.power > 0)
      out.push({
        id: `saquear:${p.id}`,
        kind: 'saquear',
        target: p.id,
        prio: 4,
        d,
        text: L(`Saquear el convoy de ${who} que cruza ${name(p.at)}: cortarles el suministro`, `Raid the ${who} convoy crossing ${name(p.at)}: cut their supply`),
        plazo: 5,
      });
    else if (!p.civil && p.str <= m.power)
      out.push({
        id: `cazar:${p.id}`,
        kind: 'cazar',
        target: p.id,
        prio: d === 0 ? 2.5 : 3,
        d,
        text: L(
          `Acabar con la flota de ${who} (fuerza ${p.str}) en ${name(p.at)}${d === 0 ? ', dentro de nuestro territorio' : ''}`,
          `Destroy the ${who} fleet (strength ${p.str}) at ${name(p.at)}${d === 0 ? ', inside our territory' : ''}`,
        ),
        plazo: 6,
      });
  }
  // 5 · logística: sectores aislados o que se quedan sin algo
  const net = network(g);
  const relays = relayLinked(g);
  for (const s of mineSys(g))
    if (s.id !== gal.home && hasColony(g, s.id) && !net.has(s.id) && !relays.includes(s.id) && !fl(g).fleets.some((f) => f.convoy && (f.convoy.a === s.id || f.convoy.b === s.id)))
      out.push({
        id: `convoy:${s.id}`,
        kind: 'convoy',
        target: s.id,
        prio: 5,
        d: 0,
        text: L(`Abrir un convoy de suministro con ${name(s.id)}, aislado de la red`, `Open a supply convoy to ${name(s.id)}, isolated from the network`),
        plazo: 4,
      });
  for (const x of shortages(g).slice(0, 2))
    out.push({
      id: `abastecer:${x.sys}:${x.k}`,
      kind: 'abastecer',
      target: x.sys,
      res: x.k,
      prio: x.runway <= 2 ? 2 : 5,
      d: 0,
      text: L(
        `Que a ${name(x.sys)} no le falte ${GRES_INFO[x.k].name.toLowerCase()} (se agota en ${x.runway} turnos)`,
        `Keep ${name(x.sys)} supplied with ${GRES_INFO[x.k].name.toLowerCase()} (runs out in ${x.runway} turns)`,
      ),
      plazo: 6,
    });
  // 8 · explorar, solo si no hay nada mejor que hacer
  out.push({
    id: 'explorar',
    kind: 'explorar',
    base: g.explored.length,
    prio: 8,
    d: 9,
    text: L('Explorar tres sistemas nuevos (sondas o flotas)', 'Explore three new systems (probes or fleets)'),
    plazo: 6,
  });
  out.sort((a, b) => a.prio - b.prio || a.d - b.d);
  // variedad: como mucho 2 de cada tipo; las 5 mejores
  const per: Record<string, number> = {};
  return out
    .filter((x) => (per[x.kind] = (per[x.kind] ?? 0) + 1) <= 2)
    .slice(0, 5)
    .map(({ prio: _p, d: _d, ...x }) => x);
}
/** ¿Cumplida? */
export function missionDone(g: GState, m: CMision): boolean {
  const t = m.target ?? '';
  switch (m.kind) {
    case 'tomar':
      return ownerOf(g, t) === 'anarquia';
    case 'colonizar':
      return ownerOf(g, t) === 'anarquia' && hasColony(g, t);
    case 'cazar':
    case 'saquear':
      return !fl(g).patrols.some((p) => p.id === t);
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
