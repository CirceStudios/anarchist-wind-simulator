// 🜏 Misiones de Circe: el juego calcula qué misiones son realistas AHORA (cercanas, medibles y con plazo) y Circe
// elige una del menú y la cuenta con su voz. Cada turno se comprueba si se ha cumplido.
import { inInfluence } from './influencia';
import { L } from '../../i18n';
import { FAC_NAME, galaxy, GRES_INFO, mineSys, ownerOf, type GRes, type GState, garrisonOf } from './estado';
import { armada, fl } from './flotas';
import { atPeace } from './diplomacia';
import { lg } from './logistica';
import { pol } from './politica';
import { colonizeCost, colonizeLabor, colonyOpen, eco, economy, habitable, hasColony, isSurveyed, network, relayLinked, shortages, warpRaw } from './economia';
import { canPay, probeCost } from './estado';
import { ECO, fmt } from './escala';
import { other } from './gen';

export type CMisKind = 'colonizar' | 'sondear' | 'tomar' | 'limpiar' | 'cazar' | 'saquear' | 'explorar' | 'convoy' | 'atalaya' | 'naval' | 'abastecer';
export interface CMision {
  id: string; // id del menú (p. ej. «tomar:s12»)
  kind: CMisKind;
  target?: string; // sistema (o la patrulla, en cazar/saquear)
  res?: GRes; // para abastecer
  base?: number;
  text: string; // lo que se mide, en claro
  plazo: number; // turnos
}
/** Sistemas a 1..max saltos de tu área de influencia (tus mundos, atalayas y puestos; sin contar los propios), con su distancia.
 *  Un sistema libre con atalaya tuya cuenta como a 1 salto. */
export function nearIds(g: GState, max = 3): Map<string, number> {
  const gal = galaxy(g);
  const dist = new Map<string, number>();
  let front = gal.systems.filter((s) => inInfluence(g, s.id)).map((s) => s.id);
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
  for (const [id, d] of [...dist]) if (!d) (ownerOf(g, id) === 'anarquia' ? dist.delete(id) : dist.set(id, 1));
  return dist;
}
/** Lo que tenemos para cumplir misiones: así Circe solo propone lo que está a nuestro alcance. */
function means(g: GState) {
  const fleets = fl(g).fleets;
  const troops = fleets.reduce((a, f) => a + (f.troops ?? 0), 0);
  const power = Math.max(0, ...fleets.map((f) => armada(f)));
  const colonyShip = fleets.some((f) => (f.ships.colonia ?? 0) > 0);
  const builder = fleets.some((f) => (f.ships.constructora ?? 0) > 0);
  const sci = fleets.some((f) => (f.ships.cientifica ?? 0) > 0);
  const probe = canPay(g, probeCost());
  const cost = colonizeCost(g);
  // ¿podemos pagar una colonia (nave + suministros) o casi (70 %)?
  const afford = colonyShip || (Object.entries(cost).every(([k, v]) => (g.res[k as GRes] ?? 0) >= (v ?? 0) * 0.7) && eco(g).labor >= colonizeLabor(g) * 0.7);
  return { troops, power, colonyShip, builder, afford, sci, probe };
}
const hostile = (fac: string, g: GState) => fac === 'piratas' || fac === 'libre' || !atPeace(fac, g);
/** Un mundo colonizable conocido en el sistema (el más habitable). */
export function colonizable(g: GState, id: string) {
  // la habitabilidad solo se sabe tras sondear el sistema
  if (!colonyOpen(g, id) || !g.explored.includes(id) || !isSurveyed(g, id)) return undefined;
  return galaxy(g)
    .byId[id].bodies.filter(habitable)
    .sort((a, b) => b.habit - a.habit)[0];
}
// ───────── 🜏 INTELIGENCIA DE CIRCE: qué está sondeado, qué riqueza tiene y qué le conviene a la economía ─────────
type Need = { k: GRes; w: number; neto: number; reserva: number; por: string };
/** Lo que pide la economía según el panel de recursos: peso de cada recurso (1 = normal; más, cuanto más falta). */
export function resourceNeeds(g: GState): Need[] {
  const e = economy(g);
  const short = shortages(g);
  const out: Need[] = [];
  for (const k of ['ceramita', 'alimentos', 'agua', 'oro', 'diamantes', 'adamantium'] as GRes[]) {
    const neto = e.net[k] ?? 0;
    const reserva = g.res[k] ?? 0;
    let w = 1;
    const por: string[] = [];
    if (neto < 0) (w += 2, por.push(L(`pierdes ${fmt(-neto)} por turno`, `losing ${fmt(-neto)} per turn`)));
    else if (neto === 0) (w += 0.8, por.push(L('no lo produces', 'not produced')));
    if (reserva < 10 * ECO) (w += 1, por.push(L('reserva baja', 'low reserve')));
    if (short.some((x) => x.k === k)) (w += 1.5, por.push(L('algún sector se queda sin él', 'a sector is running out')));
    out.push({ k, w, neto, reserva, por: por.join(', ') });
  }
  return out.sort((a, b) => b.w - a.w);
}
/** Potencial de cada recurso en un sistema (0–100, el mejor cuerpo): solo lo que una mina o granja podría sacar de verdad. */
export function sysPotential(g: GState, id: string): Partial<Record<GRes, number>> {
  const pot: Partial<Record<GRes, number>> = {};
  const up = (k: GRes, v: number) => (pot[k] = Math.max(pot[k] ?? 0, Math.round(v)));
  for (const b of galaxy(g).byId[id].bodies) {
    const solid = b.kind === 'planeta' || b.kind === 'asteroides';
    if (solid && b.minerals >= 20) up('ceramita', b.minerals);
    if (solid && b.minerals >= 70) up('adamantium', b.minerals);
    if (solid && b.gold >= 20) up('oro', b.gold);
    if (solid && b.diamonds >= 15) up('diamantes', b.diamonds);
    if (b.water >= 25 && b.kind !== 'anomalia' && b.kind !== 'gigante') up('agua', b.water);
    if (habitable(b)) up('alimentos', b.habit);
  }
  return pot;
}
/** Valor de un sistema SONDEADO para tu economía: riqueza ponderada por lo que te falta (+ mundo habitable + anomalía). */
export function sysValue(g: GState, id: string, needs = resourceNeeds(g)): { v: number; why: string; world?: ReturnType<typeof colonizable> } {
  const pot = sysPotential(g, id);
  let v = 0;
  const best: [GRes, number][] = [];
  for (const n of needs) {
    const p = pot[n.k] ?? 0;
    if (!p) continue;
    v += (p / 100) * n.w * 10;
    best.push([n.k, (p / 100) * n.w]);
  }
  const world = colonizable(g, id);
  if (world) v += 8 + world.habit / 10;
  const warp = galaxy(g).byId[id].bodies.some((b) => warpRaw(g, id, b));
  if (warp) v += 3;
  best.sort((a, b) => b[1] - a[1]);
  const top = best.slice(0, 2).map(([k]) => `${GRES_INFO[k].name.toLowerCase()} ${pot[k]} %`);
  const why = [top.length ? L(`rico en ${top.join(' y ')}`, `rich in ${top.join(' & ')}`) : L('pobre', 'poor'), world ? L(`mundo habitable ${world.name} (${world.habit} %)`, `habitable world ${world.name} (${world.habit}%)`) : '', warp ? L('anomalía disforme', 'warp anomaly') : '']
    .filter(Boolean)
    .join(', ');
  return { v: Math.round(v * 10) / 10, why, world };
}
/** El mejor objetivo sondeado a 1–3 saltos (libre y sin piratas, o con pocos), para la economía. */
export function bestTarget(g: GState) {
  const needs = resourceNeeds(g);
  return [...nearIds(g, 3)]
    .filter(([id]) => g.explored.includes(id) && ownerOf(g, id) === 'libre' && isSurveyed(g, id))
    .map(([id, d]) => ({ id, d, gar: garrisonOf(g, id), ...sysValue(g, id, needs) }))
    .map((x) => ({ ...x, score: x.v - (x.d - 1) * 2 - x.gar * 1.5 }))
    .sort((a, b) => b.score - a.score)[0];
}
/** Lo que sabe Circe de la vecindad, para DeepSeek: sondeado o no, riqueza y valor para la economía, y el mejor objetivo. */
export function circeIntel(g: GState) {
  const gal = galaxy(g);
  const needs = resourceNeeds(g);
  const near = [...nearIds(g, 3)].filter(([id]) => g.explored.includes(id) && ['libre'].includes(ownerOf(g, id)));
  const sist = near
    .map(([id, d]) => {
      const sond = isSurveyed(g, id);
      const val = sond ? sysValue(g, id, needs) : null;
      return {
        sistema: gal.byId[id].name,
        saltos: d,
        sondeado: sond,
        nido_pirata: garrisonOf(g, id) || undefined,
        ...(val ? { riqueza: sysPotential(g, id), lo_mejor: val.why, valor_para_la_economia: val.v } : { riqueza: L('desconocida: hay que sondearlo (nave científica 2 turnos parada, o una sonda)', 'unknown: survey it first (science ship stationed 2 turns, or a probe)') }),
        sondeando: !sond && (fl(g).fleets.some((f) => f.at === id && !f.prog && (f.ships.cientifica ?? 0) > 0) || g.probes.some((p) => p.sys === id && p.until > g.turn)) ? true : undefined,
      };
    })
    .sort((a, b) => a.saltos - b.saltos || ('valor_para_la_economia' in b ? b.valor_para_la_economia : -1) - ('valor_para_la_economia' in a ? a.valor_para_la_economia : -1))
    .slice(0, 14);
  const bt = bestTarget(g);
  const sci = fl(g).fleets.filter((f) => (f.ships.cientifica ?? 0) > 0).length;
  return {
    LEE_ESTO: L(
      'Tu inteligencia. Solo se coloniza o se construye en sistemas SONDEADOS: nunca recomiendes colonizar uno sin sondear; primero, sondearlo. Recomienda el "mejor_objetivo" para la economía (es el de más valor, ya ponderado por lo que falta) y explica por qué con su riqueza y con lo que pide la economía. Si no hay ninguno sondeado que valga, lo urgente es sondear los cercanos: con la nave científica (gratis) antes que con sondas (caras).',
      'Your intelligence. Colonies and buildings need SURVEYED systems: never recommend colonizing an unsurveyed one; survey it first. Recommend the "mejor_objetivo" for the economy (highest value, already weighted by shortages) and explain why with its riches and what the economy needs. If none surveyed is worth it, the priority is surveying nearby systems: with the science ship (free) rather than probes (expensive).',
    ),
    lo_que_pide_la_economia: needs.filter((n) => n.w > 1).map((n) => ({ recurso: GRES_INFO[n.k].name, por_que: n.por, neto_por_turno: n.neto, reserva: n.reserva })),
    sistemas_cercanos: sist,
    mejor_objetivo: bt ? { sistema: gal.byId[bt.id].name, saltos: bt.d, por_que: bt.why, nido_pirata: bt.gar || undefined, valor: bt.v } : null,
    sin_sondear_cerca: near.filter(([id]) => !isSurveyed(g, id)).length,
    naves_cientificas: sci,
    sonda_asequible: canPay(g, probeCost()),
  };
}

/**
 * El menú de misiones factibles ahora mismo, POR PRIORIDAD (la primera es la que más conviene):
 * 1 colonizar (sondeado, por valor para la economía) · 1b sondear (urgente si no hay nada bueno sondeado) · 2 limpiar un nido pirata que estorba · 3 acabar con una flota enemiga · 4 saquear un convoy enemigo ·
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
  const needs = resourceNeeds(g);
  // ¿hay algo sondeado a mano que merezca la pena? si no, sondear pasa delante de casi todo
  const bt = bestTarget(g);
  const noGoodTarget = !bt || bt.v < 12;
  for (const [id, d] of near) {
    if (ownerOf(g, id) !== 'libre') continue;
    const gar = garrisonOf(g, id);
    const world = colonizable(g, id);
    const surveyed = isSurveyed(g, id);
    // 1 · colonizar: un mundo habitable SONDEADO a 1–2 saltos, sin piratas, con medios; primero el que más vale para la economía
    if (world && surveyed && d <= 2 && gar === 0 && (m.colonyShip || m.afford)) {
      const val = sysValue(g, id, needs);
      out.push({
        id: `colonizar:${id}`,
        kind: 'colonizar',
        target: id,
        prio: 1 + (d - 1) * 0.3 - Math.min(0.9, val.v / 100),
        d,
        text: L(
          `Colonizar ${world.name} en ${name(id)} (${jumps(d)}; ${val.why})${m.colonyShip ? '' : ': hay que construir una nave colonia'}`,
          `Colonize ${world.name} in ${name(id)} (${jumps(d)}; ${val.why})${m.colonyShip ? '' : ': a colony ship must be built'}`,
        ),
        plazo: (m.colonyShip ? 8 : 12) + (d - 1) * 2,
      });
    }
    // 1b · sondear: sin sondear no se sabe qué hay ni se puede colonizar ni construir. Urgente si no hay nada sondeado que valga
    if (!surveyed && gar === 0 && (m.sci || m.probe) && !g.probes.some((p) => p.sys === id && p.until > g.turn))
      out.push({
        id: `sondear:${id}`,
        kind: 'sondear',
        target: id,
        prio: (noGoodTarget ? 1.2 : 4.5) + d * 0.1,
        d,
        text: L(
          `Sondear ${name(id)} (${jumps(d)}) ${m.sci ? 'con la nave científica: dos turnos parada allí, gratis' : 'con una sonda (o encarga una nave científica, que sondea gratis)'}: aún no sabemos qué riqueza esconde`,
          `Survey ${name(id)} (${jumps(d)}) ${m.sci ? 'with the science ship: two turns stationed there, free' : 'with a probe (or order a science ship, which surveys for free)'}: we do not yet know what riches it hides`,
        ),
        plazo: d + 4,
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
          `Limpiar el nido pirata de ${name(id)} (${jumps(d)}, guarnición ${gar})${world ? `: después se puede ${surveyed ? '' : 'sondear y '}colonizar ${world.name}` : ''}`,
          `Clear the pirate nest at ${name(id)} (${jumps(d)}, garrison ${gar})${world ? `: then ${world.name} can be ${surveyed ? '' : 'surveyed and '}colonized` : ''}`,
        ),
        plazo: 8,
      });
    // 6 · puesto de avanzada donde no hay mundo habitable, en un sistema sondeado y que dé algo que nos falte
    if (!world && surveyed && d === 1 && gar === 0 && m.builder) {
      const val = sysValue(g, id, needs);
      if (val.v >= 6)
        out.push({
          id: `tomar:${id}`,
          kind: 'tomar',
          target: id,
          prio: 6 - Math.min(3, val.v / 15),
          d,
          text: L(`Levantar un puesto de avanzada en ${name(id)} (a 1 salto; ${val.why})`, `Raise an outpost in ${name(id)} (1 jump; ${val.why})`),
          plazo: 10,
        });
    }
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
  // 1c · ascender a colonia un puesto de avanzada propio con mundo habitable (conserva sus estaciones)
  for (const s of mineSys(g)) {
    const world = s.id !== gal.home && !hasColony(g, s.id) ? colonizable(g, s.id) : undefined;
    if (!world || !isSurveyed(g, s.id) || !(m.colonyShip || m.afford)) continue;
    const val = sysValue(g, s.id, needs);
    out.push({
      id: `colonizar:${s.id}`,
      kind: 'colonizar',
      target: s.id,
      prio: 0.9 - Math.min(0.9, val.v / 100),
      d: 0,
      text: L(
        `Colonizar ${world.name} en nuestro puesto de avanzada de ${name(s.id)} (${val.why})${m.colonyShip ? '' : ': hay que construir una nave colonia'}`,
        `Colonize ${world.name} at our outpost in ${name(s.id)} (${val.why})${m.colonyShip ? '' : ': a colony ship must be built'}`,
      ),
      plazo: m.colonyShip ? 8 : 12,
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
    case 'sondear':
      return isSurveyed(g, t);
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
