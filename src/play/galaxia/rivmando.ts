// 🏛 Fase D5 · PANEL DE MANDO RIVAL: el expediente completo de un imperio tal y como lo conoce tu Inteligencia.
// Con una nave espía en su territorio lo sabes todo (tesoro, agentes, pactos, legiones, gobernadores); sin ella, solo
// lo que se ve desde tus sistemas y lo que es público (guerras, leyes, proyectos terminados, doctrinas).
import { galaxy, garrisonOf, ownerOf, visibleSet, type GState } from './estado';
import { dip, DOC, LEADER, TREATY_INFO, type Rival } from './diplomacia';
import { ag, ORDEN } from './agentes';
import { fleetDesc, rivalIntel, rv } from './rivales';
import { LAW_INFO, LAW_NAME, rgov, REBEL_MAX } from './rivgob';
import { legionCap, legionsOf, legionUpkeep } from './rivleg';

export function rivalDossier(g: GState, f: Rival) {
  const gal = galaxy(g);
  const ri = rivalIntel(g, f);
  const vis = visibleSet(g);
  const s = rv(g)[f];
  const d = dip(g);
  const own = gal.systems.filter((x) => ownerOf(g, x.id) === f);
  const plan = ag(g).plan[f];
  const gv = rgov(g)[f];
  const govs = Object.entries(gv.gov)
    .filter(([id]) => ri.spied || vis.has(id))
    .map(([id, v]) => ({ id, name: gal.byId[id].name, gov: v.name, loyalty: Math.round(v.loyalty), rebel: v.rebel !== undefined ? REBEL_MAX - (g.turn - v.rebel) : null, garrison: garrisonOf(g, id) }))
    .sort((a, b) => a.loyalty - b.loyalty);
  return {
    spied: ri.spied,
    leader: LEADER[f],
    systems: own.length,
    capital: own.find((x) => x.capital)?.name ?? null,
    treaty: TREATY_INFO[d.rel[f].treaty],
    att: d.rel[f].att,
    contact: d.rel[f].contact,
    rencor: ri.spied ? ag(g).rencor[f] : null,
    // consejo
    dia: ri.dia,
    ia: ri.ia,
    plan: plan && !plan.done ? (plan.read || ri.spied ? { sign: ORDEN[plan.orden].sign, name: ORDEN[plan.orden].name, text: plan.text, until: plan.until } : ('oculto' as const)) : null,
    orders: ri.spied && s.orders?.turn === g.turn ? s.orders.ids : null,
    log: ri.log,
    // economía
    res: ri.spied ? ri.res : null,
    inc: ri.inc,
    upkeep: ri.upkeep,
    yards: Object.entries(ri.yards)
      .filter(([id]) => ownerOf(g, id) === f)
      .map(([id, l]) => ({ id, name: gal.byId[id].name, lvl: l })),
    stock: ri.spied
      ? Object.entries(s.stock ?? {})
          .filter(([, v]) => v >= 100)
          .sort((a, b) => b[1] - a[1])
          .map(([id, v]) => ({ id, name: gal.byId[id].name, v: Math.round(v) }))
      : null,
    // gobierno
    law: { name: LAW_NAME[f][gv.law], ...LAW_INFO[gv.law] },
    gov: ri.gov,
    govs: govs.slice(0, 10),
    // ciencia
    tech: ri.tech,
    docs: d.docs.filter((x) => x.fac === f).map((x) => ({ name: x.name, text: DOC[x.kind], why: x.text })),
    tec: ri.tec,
    // sombras
    spy: ri.spy,
    // diplomacia
    dipAI: ri.dipAI,
    // ejército
    fleets: ri.fleets.map((p) => ({
      id: p.id,
      desc: fleetDesc(p),
      str: p.str,
      civil: p.civil,
      at: p.at,
      atName: gal.byId[p.at].name,
      dest: p.dest ? gal.byId[p.dest].name : p.goal ? gal.byId[p.goal].name : null,
      leg: !!p.leg,
    })),
    legions: ri.legions.map((l) => ({ ...l, atName: gal.byId[l.at].name, targetName: l.target ? gal.byId[l.target].name : null })),
    legionsTotal: ri.spied ? legionsOf(g, f).length : null,
    legionCap: legionCap(g, f),
    legionUpkeep: ri.spied ? legionUpkeep(g, f) : null,
    garrison: ri.spied ? own.reduce((a, x) => a + garrisonOf(g, x.id), 0) : null,
  };
}
export type Dossier = ReturnType<typeof rivalDossier>;
