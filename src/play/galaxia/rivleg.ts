// 🪖 Fase D5 · LEGIONES Y ASALTOS TERRESTRES DE LOS IMPERIOS RIVALES. Cada Consejo recluta legiones (regimientos
// imperiales, cadres t'au, bandas orkas) en sus sistemas con guarnición. Una legión necesita una flota de guerra que la
// escolte: juntas viajan salto a salto hasta el objetivo (un sistema libre, uno de un imperio con el que están en
// guerra o uno tuyo si están en guerra contigo; nunca Roca Negra). Al llegar, si no hay flota tuya en órbita,
// desembarcan y combaten contra la guarnición: si ganan, el sistema es suyo y la legión se queda de guarnición.
// Si hundes la escolta por el camino, la legión se hunde con ella. Acuartelada en un sistema propio, una legión
// refuerza su defensa (también contra tus asaltos en el tablero). Azar propio por hash.
import { travel } from './influencia';
import { galaxy, garrisonOf, log, ownerOf, type GState } from './estado';
import { other, type Fac } from './gen';
import { atPeace, LEADER, RIVALS, type Rival } from './diplomacia';
import { ag, agentNote, personaOf } from './agentes';
import { armada, fl, type Patrol } from './flotas';
import { emp } from './empireo';
import { defenseOf } from './guerra';
import { hasTec } from './rivtec';
import { warAI } from './rivdip';
import { L as Lx } from '../../i18n';

export interface RLeg {
  id: string;
  fac: Rival;
  name: string;
  pow: number;
  at: string;
  esc?: string; // flota que la escolta
  target?: string;
  warned?: boolean; // ya te avisaron de que viene a por ti
  boarded?: boolean; // la escolta ya la ha recogido (si no, va a por ella)
  orbit?: number; // turno en que llegó a la órbita del objetivo (desembarca al siguiente: da tiempo a reaccionar)
  since: number;
}
export interface RLegState {
  legions: RLeg[];
  n: number;
  log: { turn: number; text: string; vis: boolean }[];
}
const NAMES: Record<Rival, [string[], string[]]> = {
  imperio: [
    ['Regimiento', Lx('Guardia de Acero', 'Steel Guard'), Lx('Batallón', 'Battalion'), 'Cohorte'],
    ['Cadio 412', 'Valhalla 9', 'Mordia 31', Lx('Catachán 6', 'Catachan 6'), 'Krieg 88', 'Tallarn 17', 'Vostroya 5', 'Armageddon 23'],
  ],
  tau: [
    ['Cadre', 'Contingente', Lx('Partida de caza', 'Hunting party'), Lx('Equipo de contacto', 'Contact team')],
    [Lx("Fuego de Vior'la", 'Fire of Vior\'la'), Lx('Lanza de Dal’yth', 'Spear of Dal’yth'), Lx('Sombra de Sa’cea', 'Shadow of Sa’cea'), Lx("Ala de Bork'an", 'Wing of Bork\'an'), 'Monte Kauyon', 'Furia Mont’ka', 'Paciencia Azul', Lx('Eco de Fal’shia', 'Echo of Fal’shia')],
  ],
  orkos: [
    ['Banda', 'Horda', 'Pandilla', 'Kuadrilla'],
    [Lx('de Snagrod', 'of Snagrod'), 'Kraneoz Rotoz', 'Dientez Rojoz', 'Lunaz Malaz', 'Hachaz Zangrientaz', 'Pielez Verdez', 'Grotz Kabreadoz', Lx('del Gran Mek', 'of da Big Mek')],
  ],
};
const hash = (...xs: (string | number)[]) => {
  let h = 2166136261;
  for (const x of xs) for (const ch of String(x)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
};
const roll = (...xs: (string | number)[]) => (hash(...xs) % 10000) / 10000;
const facName = (f: string) => (f === 'imperio' ? Lx('el Imperio', 'the Imperium') : f === 'tau' ? Lx("los t'au", 'the T\'au') : f === 'orkos' ? Lx('los orkos', 'the Orks') : f === 'anarquia' ? Lx('los anarquistas', 'the anarchists') : Lx('sus habitantes', 'its inhabitants'));
const deFac = (f: string) => (f === 'imperio' ? Lx('del Imperio', 'of the Imperium') : `de ${facName(f)}`);

export function rleg(g: GState): RLegState {
  const x = g as GState & { rleg?: RLegState };
  x.rleg ??= { legions: [], n: 0, log: [] };
  return x.rleg;
}
export const legionsOf = (g: GState, f: Rival) => ((g as GState & { rleg?: RLegState }).rleg?.legions ?? []).filter((l) => l.fac === f);
/** Defensa extra de un sistema por las legiones acuarteladas (en puntos de guarnición). */
export const legionGarrison = (g: GState, sys: string) =>
  Math.ceil(((g as GState & { rleg?: RLegState }).rleg?.legions ?? []).filter((l) => l.at === sys && !l.target && ownerOf(g, sys) === l.fac).reduce((a, l) => a + l.pow, 0) / 4);
export const legionCap = (g: GState, f: Rival) => 1 + Math.floor(galaxy(g).systems.filter((s) => ownerOf(g, s.id) === f).length / 20) + (hasTec(g, f, 'legiones') ? 1 : 0);
export const newPow = (g: GState, f: Rival) => Math.round((4 + (emp(g).foe[f] ?? 0)) * (hasTec(g, f, 'legiones') ? 1.3 : 1) * (f === 'orkos' ? 1.15 : 1));
export const LEG_UPKEEP = 6; // por punto de poder y turno
export const legionUpkeep = (g: GState, f: Rival) => legionsOf(g, f).reduce((a, l) => a + l.pow * LEG_UPKEEP, 0);

/** Distancias (saltos) desde un sistema por todas las rutas. */
function hops(g: GState, from: string, max = 6): Map<string, number> {
  const gal = galaxy(g);
  const d = new Map<string, number>([[from, 0]]);
  let front = [from];
  while (front.length) {
    const next: string[] = [];
    for (const a of front) {
      if (d.get(a)! >= max) continue;
      for (const l of gal.adj[a]) {
        const b = other(l, a);
        if (d.has(b)) continue;
        d.set(b, d.get(a)! + 1);
        next.push(b);
      }
    }
    front = next;
  }
  return d;
}
function stepTo(g: GState, from: string, to: string): string {
  const d = hops(g, to, 12);
  const gal = galaxy(g);
  return (
    gal.adj[from]
      .map((l) => other(l, from))
      .filter((n) => d.has(n))
      .sort((a, b) => d.get(a)! - d.get(b)! || a.localeCompare(b))[0] ?? from
  );
}
/** La flota de guerra ociosa más cercana (hasta 5 saltos) que puede escoltar una legión desde ese sistema. */
function escortFor(g: GState, f: Rival, sys: string): { p: Patrol; d: number } | null {
  const d = hops(g, sys, 5);
  const p = fl(g)
    .patrols.filter((x) => x.fac === f && !x.civil && !x.goal && !x.dest && !x.leg && x.str > 0 && d.has(x.at) && ownerOf(g, x.at) === f)
    .sort((a, b) => d.get(a.at)! - d.get(b.at)! || b.str - a.str || a.id.localeCompare(b.id))[0];
  return p ? { p, d: d.get(p.at)! } : null;
}
/** Defensa terrestre de un sistema frente a una legión. */
export function groundDef(g: GState, sys: string): number {
  const own = ownerOf(g, sys);
  const gar = garrisonOf(g, sys);
  const cap = galaxy(g).byId[sys].capital ? 4 : 0;
  if (own === 'anarquia') return gar + defenseOf(g, sys) + cap;
  if (own === 'libre') return gar * 1.5 + 1;
  return (
    gar * 1.5 +
    cap +
    legionsOf(g, own as Rival)
      .filter((l) => l.at === sys && !l.target)
      .reduce((a, l) => a + l.pow, 0)
  );
}
/** ¿Puede esta facción lanzar una legión contra ese sistema? */
function legalTarget(g: GState, f: Rival, sys: string): boolean {
  const own = ownerOf(g, sys);
  const gal = galaxy(g);
  if (sys === gal.home) return false;
  // libres: solo los que resisten (con guarnición); los vacíos son para las naves colonia
  if (own === 'libre') return garrisonOf(g, sys) >= 1 && !gal.byId[sys].capital && (g.turn >= 40 || gal.byId[sys].region !== 'anarquia');
  if (own === 'anarquia') return !atPeace(f, g);
  return RIVALS.includes(own as Rival) && own !== f && warAI(g, f, own as Rival) && !gal.byId[sys].capital;
}

export interface LegAct {
  id: string;
  kind: 'legion' | 'asalto' | 'guarnecer';
  target?: string;
  arg?: string;
  u: number;
  text: string;
  score: number;
}
export function legMenu(g: GState, f: Rival): LegAct[] {
  const out: LegAct[] = [];
  const gal = galaxy(g);
  const t = personaOf(g, f).t;
  const own = gal.systems.filter((s) => ownerOf(g, s.id) === f);
  if (!own.length) return out;
  const mine = legionsOf(g, f);
  // reclutar: donde haya guarnición (o la capital), mejor si hay una flota ociosa y objetivos cerca
  if (mine.length < legionCap(g, f)) {
    const site = own
      .filter((s) => s.capital || garrisonOf(g, s.id) >= 2)
      .map((s) => {
        const d = hops(g, s.id, 3);
        const near = [...d.keys()].filter((id) => legalTarget(g, f, id)).length;
        return { s, v: near + (escortFor(g, f, s.id) ? 2 : 0) + (s.capital ? 0.5 : 0) };
      })
      .sort((a, b) => b.v - a.v || a.s.id.localeCompare(b.s.id))[0];
    if (site)
      out.push({
        id: `legion:${site.s.id}`,
        kind: 'legion',
        target: site.s.id,
        u: 14,
        text: Lx(`reclutar una legión (poder ${newPow(g, f)}) en ${site.s.name}; mantenimiento ${LEG_UPKEEP} por punto de poder`, `recruit a legion (power ${newPow(g, f)}) at ${site.s.name}; upkeep ${LEG_UPKEEP} per power point`),
        score: 1 + t.agresion / 30 + t.ambicion / 40 - mine.length / 2,
      });
  }
  for (const l of mine.filter((x) => !x.target && ownerOf(g, x.at) === f)) {
    const ef = escortFor(g, f, l.at);
    if (ef) {
      const esc = ef.p;
      const d = hops(g, l.at, 4);
      const cands = [...d.keys()]
        .filter((id) => id !== l.at && legalTarget(g, f, id) && !fl(g).fleets.some((x) => x.at === id && !x.prog && armada(x) > 0))
        .map((id) => ({ id, def: groundDef(g, id), d: d.get(id)! }))
        .filter((c) => l.pow >= c.def * 0.9)
        .sort((a, b) => b.def - a.def || a.d - b.d || a.id.localeCompare(b.id))
        .slice(0, 3);
      for (const c of cands) {
        const own2 = ownerOf(g, c.id);
        const vsRey = own2 === 'anarquia';
        out.push({
          id: `asalto:${l.id}:${c.id}`,
          kind: 'asalto',
          target: c.id,
          arg: l.id,
          u: 3,
          text: Lx(`lanzar la legión ${l.name} (poder ${l.pow}) escoltada por la flota de ${gal.byId[esc.at].name} (fuerza ${esc.str}${ef.d ? `, a ${ef.d} saltos: primero la recoge` : ''}) contra ${gal.byId[c.id].name}, ${own2 === 'libre' ? 'libre' : deFac(own2)} (defensa ≈ ${Math.round(c.def)}, ${c.d} saltos)`, `launch legion ${l.name} (power ${l.pow}) escorted by the fleet at ${gal.byId[esc.at].name} (strength ${esc.str}${ef.d ? `, ${ef.d} jumps away: it picks it up first` : ''}) against ${gal.byId[c.id].name}, ${own2 === 'libre' ? 'free' : deFac(own2)} (defence ≈ ${Math.round(c.def)}, ${c.d} jumps)`),
          score: 1.5 + t.agresion / 25 + (l.pow - c.def) / 3 + gal.byId[c.id].wealth / 60 + (vsRey ? ag(g).rencor[f] / 25 + 1 : 0) - ef.d / 3,
        });
      }
    }
    if (garrisonOf(g, l.at) < 8)
      out.push({
        id: `guarnecer:${l.id}`,
        kind: 'guarnecer',
        target: l.at,
        arg: l.id,
        u: 0,
        text: Lx(`disolver la legión ${l.name} en la guarnición de ${gal.byId[l.at].name} (+${Math.ceil(l.pow / 3)})`, `disband legion ${l.name} into the garrison of ${gal.byId[l.at].name} (+${Math.ceil(l.pow / 3)})`),
        score: 0.3 + t.paranoia / 50,
      });
  }
  return out;
}
export function legApply(g: GState, f: Rival, a: { kind: LegAct['kind']; target?: string; arg?: string }): string | null {
  const s = rleg(g);
  const gal = galaxy(g);
  const L = LEADER[f].name;
  if (a.kind === 'legion') {
    if (!a.target || ownerOf(g, a.target) !== f || legionsOf(g, f).length >= legionCap(g, f)) return null;
    const [ts, ns] = NAMES[f];
    const h = hash(g.seed, f, s.n);
    const l: RLeg = { id: `rl${f[0]}${++s.n}`, fac: f, name: `${ts[h % ts.length]} ${ns[(h >>> 8) % ns.length]}`, pow: newPow(g, f), at: a.target, since: g.turn };
    s.legions.push(l);
    return Lx(`🪖 ${L} recluta la legión ${l.name} (poder ${l.pow}) en ${gal.byId[a.target].name}.`, `🪖 ${L} recruits legion ${l.name} (power ${l.pow}) at ${gal.byId[a.target].name}.`);
  }
  const l = s.legions.find((x) => x.id === a.arg && x.fac === f);
  if (!l || l.target) return null;
  if (a.kind === 'guarnecer') {
    g.garrison[l.at] = Math.min(8, garrisonOf(g, l.at) + Math.ceil(l.pow / 3));
    s.legions = s.legions.filter((x) => x !== l);
    return Lx(`🛡 ${L} disuelve la legión ${l.name} en la guarnición de ${gal.byId[l.at].name}.`, `🛡 ${L} disbands legion ${l.name} into the garrison of ${gal.byId[l.at].name}.`);
  }
  const ef = escortFor(g, f, l.at);
  if (!ef || !a.target || !legalTarget(g, f, a.target)) return null;
  const esc = ef.p;
  l.target = a.target;
  l.esc = esc.id;
  l.boarded = esc.at === l.at;
  esc.leg = l.id;
  return Lx(`⚔ ${L} lanza la legión ${l.name} contra ${gal.byId[a.target].name}.`, `⚔ ${L} launches legion ${l.name} against ${gal.byId[a.target].name}.`);
}

/** Fin de turno: marchas, desembarcos y combates terrestres. */
export function legTurn(g: GState, f: Rival, vis: Set<string>, notes: string[]): string[] {
  const s = rleg(g);
  const gal = galaxy(g);
  const L = LEADER[f].name;
  const own: string[] = [];
  const say = (text: string, seen: boolean) => {
    s.log = [...s.log, { turn: g.turn, text, vis: seen }].slice(-30);
    own.push(text);
    if (seen) notes.push(text);
  };
  for (const l of legionsOf(g, f)) {
    const esc = l.esc ? fl(g).patrols.find((p) => p.id === l.esc) : undefined;
    // en marcha
    if (l.target) {
      if ((!esc || esc.str <= 0) && !l.boarded) {
        // la escolta cayó antes de recogerla: la legión sigue en tierra, sin orden
        l.target = undefined;
        l.esc = undefined;
        continue;
      }
      if (!esc || esc.str <= 0) {
        s.legions = s.legions.filter((x) => x !== l);
        say(Lx(`💀 La legión ${l.name} ${deFac(f)} se hunde en el vacío con su escolta.`, `💀 Legion ${l.name} ${deFac(f)} sinks into the void with its escort.`), vis.has(l.at));
        if (ownerOf(g, l.target) === 'anarquia') agentNote(g, f, Lx(`perdimos la legión ${l.name} camino de ${gal.byId[l.target].name}`, `we lost legion ${l.name} on the way to ${gal.byId[l.target].name}`), 4);
        continue;
      }
      if (!legalTarget(g, f, l.target) && ownerOf(g, l.target) !== f) {
        // el objetivo ya no es legal (tratado, paz…): desembarcan donde estén si es suyo, o vuelven
        esc.leg = undefined;
        l.target = undefined;
        l.esc = undefined;
        l.boarded = undefined;
        l.orbit = undefined;
        continue;
      }
      // la escolta aún no la ha recogido: va a por ella
      if (!l.boarded) {
        if (esc.at !== l.at) esc.at = travel(g, f, esc.at, (x) => stepTo(g, x, l.at));
        if (esc.at === l.at) l.boarded = true;
        continue;
      }
      if (esc.at !== l.target) {
        esc.at = travel(g, f, esc.at, (x) => stepTo(g, x, l.target!));
        l.at = esc.at;
        if (ownerOf(g, l.target) === 'anarquia' && !l.warned && (vis.has(l.at) || vis.has(l.target))) {
          l.warned = true;
          notes.push(
            Lx(`⚠ Una legión ${deFac(f)} (${l.name}, poder ${l.pow}) escoltada por una flota de fuerza ${esc.str} se dirige a ${gal.byId[l.target].name}. Intercepta la escolta o refuerza su guarnición.`, `⚠ A legion ${deFac(f)} (${l.name}, power ${l.pow}) escorted by a fleet of strength ${esc.str} is heading for ${gal.byId[l.target].name}. Intercept the escort or reinforce its garrison.`),
          );
        }
        if (esc.at !== l.target) continue;
      }
      // otra legión de su propia facción ya tomó el sector: refuerza la guarnición, sin combate ni parte de conquista
      if (ownerOf(g, l.target) === f) {
        const own = l.target;
        g.garrison[own] = Math.min(4, garrisonOf(g, own) + 1);
        l.at = own;
        esc.leg = undefined;
        l.esc = undefined;
        l.target = undefined;
        l.boarded = undefined;
        l.orbit = undefined;
        continue;
      }
      // en órbita: un turno de preparativos antes de desembarcar (te da tiempo a mandar una flota)
      if (l.orbit === undefined) {
        l.orbit = g.turn;
        if (ownerOf(g, l.target) === 'anarquia')
          notes.push(Lx(`⚠ ¡La legión ${l.name} ${deFac(f)} (poder ${l.pow}) está en órbita de ${gal.byId[l.target].name}! Desembarcará el próximo turno si no llega una flota tuya a impedirlo.`, `⚠ Legion ${l.name} ${deFac(f)} (power ${l.pow}) is in orbit over ${gal.byId[l.target].name}! It will land next turn unless one of your fleets arrives to stop it.`));
        continue;
      }
      // en el objetivo: si hay flota tuya armada en órbita, primero la batalla naval (la resuelve el turno de flotas)
      const t = l.target;
      if (ownerOf(g, t) === 'anarquia' && fl(g).fleets.some((x) => x.at === t && !x.prog && armada(x) > 0)) continue;
      const prev = ownerOf(g, t) as Fac;
      const def = groundDef(g, t);
      const atk = l.pow * (0.75 + 0.5 * roll(g.seed, g.turn, l.id, 'atk'));
      const dfn = def * (0.75 + 0.5 * roll(g.seed, g.turn, l.id, 'def'));
      const seen = vis.has(t) || prev === 'anarquia';
      const nm = gal.byId[t].name;
      esc.leg = undefined;
      l.esc = undefined;
      l.target = undefined;
      l.boarded = undefined;
      l.orbit = undefined;
      if (atk > dfn) {
        g.owner[t] = f;
        g.garrison[t] = Math.max(1, Math.min(4, Math.round((atk - dfn) / 2)));
        if (vis.has(t) || g.explored.includes(t)) g.known[t] = f;
        l.pow = Math.max(1, Math.round(l.pow - def / 2));
        l.at = t;
        // los defensores rivales que estaban allí caen
        if (RIVALS.includes(prev as Rival)) s.legions = s.legions.filter((x) => !(x.fac === prev && x.at === t && !x.target));
        const text =
          prev === 'anarquia'
            ? Lx(`💀 La legión ${l.name} ${deFac(f)} desembarca en ${nm}, arrolla tu guarnición y toma el sistema. Tendrás que reconquistarlo.`, `💀 Legion ${l.name} ${deFac(f)} lands at ${nm}, overruns your garrison and takes the system. You will have to retake it.`)
            : Lx(`🪖 La legión ${l.name} ${deFac(f)} conquista ${nm}${prev === 'libre' ? '' : `, arrebatándoselo ${prev === 'imperio' ? 'al Imperio' : `a ${facName(prev)}`}`}.`, `🪖 Legion ${l.name} ${deFac(f)} conquers ${nm}${prev === 'libre' ? '' : `, seizing it from ${prev === 'imperio' ? 'the Imperium' : `${facName(prev)}`}`}.`);
        say(text, seen);
        if (seen) log(g, 'imperio', text);
        // la escolta vuelve a casa
        const home = gal.systems.filter((x) => ownerOf(g, x.id) === f && x.id !== t).sort((a, b) => (hops(g, t, 12).get(a.id) ?? 99) - (hops(g, t, 12).get(b.id) ?? 99))[0];
        if (home && ownerOf(g, esc.at) !== f) esc.dest = home.id;
      } else {
        s.legions = s.legions.filter((x) => x !== l);
        if (prev !== 'libre') g.garrison[t] = Math.max(1, garrisonOf(g, t) - 1);
        const text =
          prev === 'anarquia'
            ? Lx(`🛡 Tu guarnición de ${nm} rechaza el desembarco de la legión ${l.name} ${deFac(f)}: la legión queda aniquilada.`, `🛡 Your garrison at ${nm} repels the landing of legion ${l.name} ${deFac(f)}: the legion is annihilated.`)
            : Lx(`⚔ ${Cap(facName(prev))} ${prev === 'imperio' ? 'rechaza' : 'rechazan'} en ${nm} el asalto de la legión ${l.name} ${deFac(f)}.`, `⚔ ${Cap(facName(prev))} ${prev === 'imperio' ? 'repels' : 'repel'} the assault of legion ${l.name} ${deFac(f)} at ${nm}.`);
        say(text, seen);
        if (prev === 'anarquia') {
          log(g, 'imperio', text);
          agentNote(g, f, Lx(`el Rey aniquiló nuestra legión ${l.name} en ${nm}`, `the King annihilated our legion ${l.name} at ${nm}`), 5);
        }
        const home = gal.systems.filter((x) => ownerOf(g, x.id) === f).sort((a, b) => (hops(g, t, 12).get(a.id) ?? 99) - (hops(g, t, 12).get(b.id) ?? 99))[0];
        if (home) esc.dest = home.id;
      }
      continue;
    }
    // acuartelada: si su sistema ya no es suyo (lo perdió), la legión cae con él
    if (ownerOf(g, l.at) !== f) {
      s.legions = s.legions.filter((x) => x !== l);
      say(Lx(`💀 La legión ${l.name} ${deFac(f)} cae con ${gal.byId[l.at].name}.`, `💀 Legion ${l.name} ${deFac(f)} falls with ${gal.byId[l.at].name}.`), vis.has(l.at));
    }
  }
  // escoltas huérfanas (su legión ya no existe)
  for (const p of fl(g).patrols) if (p.fac === f && p.leg && !s.legions.some((x) => x.id === p.leg)) p.leg = undefined;
  return own;
}
const Cap = (x: string) => x[0].toUpperCase() + x.slice(1);
export function legSnapshot(g: GState, f: Rival) {
  const gal = galaxy(g);
  return {
    legiones: legionsOf(g, f).map(
      (l) => `${l.name} (poder ${l.pow}) ${l.target ? Lx(`en marcha hacia ${gal.byId[l.target].name}, ahora en ${gal.byId[l.at].name}`, `marching on ${gal.byId[l.target].name}, now at ${gal.byId[l.at].name}`) : Lx(`acuartelada en ${gal.byId[l.at].name}`, `quartered at ${gal.byId[l.at].name}`)}`,
    ),
    plazas_de_legion: legionCap(g, f),
    mantenimiento_legiones: legionUpkeep(g, f),
  };
}
export function legIntel(g: GState, f: Rival, spied: boolean, vis: Set<string>) {
  return legionsOf(g, f)
    .filter((l) => spied || vis.has(l.at))
    .map((l) => ({ id: l.id, name: l.name, pow: l.pow, at: l.at, target: l.target }));
}
