// 🏛 Fase D1 · LOS IMPERIOS RIVALES: cada facción (Imperio, t'au, orkos) tiene tesoro, ingresos por sistema,
// mantenimiento de su flota, astilleros e investigación. Cada turno su CONSEJO DE MANDO (DeepSeek, en el papel del
// caudillo) elige qué hacer de un menú de acciones legales con su coste: reclutar guarniciones, botar y reforzar
// flotas, levantar astilleros, investigar, colonizar o ahorrar. Lo que decide tras el turno N se ejecuta al cerrar
// el N+1 (determinista y repetible). Sin DeepSeek decide una IA local según la personalidad del caudillo.
// Fase D2 · FLOTAS REALES: cada flota rival lleva sus naves (escoltas, fragatas, cruceros de su facción), el consejo
// bota clases concretas y mueve sus flotas a las fronteras; colonizar exige una nave colonia que viaja salto a salto,
// y lo que producen los sistemas alejados de sus astilleros se acumula allí hasta que un convoy lo recoge.
// Sus naves civiles se pueden interceptar (flotas.ts): la colonia te la quedas, el convoy lo saqueas.
// Fase D3 · GOBIERNO (rivgob.ts): gobernadores con lealtad, leyes, rebeliones e independencias; el Consejo aplaca,
// aplasta, releva y legisla.
// Fase D4 · CIENCIA, SOMBRAS Y DIPLOMACIA (rivtec.ts, rivesp.ts, rivdip.ts): proyectos de investigación propios, agentes
// que operan contra el Rey, y pactos, guerras, coaliciones y embajadas decididas por el propio Consejo.
// Fase D5 · LEGIONES (rivleg.ts): reclutan legiones, las escoltan con flotas y asaltan sistemas libres, rivales o tuyos.
import { travel } from './influencia';
import { galaxy, gstate, log, ownerOf, save, visibleSet, type GRes, type GState, garrisonOf } from './estado';
import { ECO } from './escala';
import { other, type Fac } from './gen';
import { armada, CIVIL_MIX, fl, type Patrol } from './flotas';
import { ENEMY_HULLS, enemyFleet } from './naval';
import { hopsFrom } from './enclave';
import { atPeace, dip, LEADER, RIVALS, type Rival } from './diplomacia';
import { ag, personaContext, personaOf } from './agentes';
import { emp } from './empireo';
import { esp } from './espionaje';
import { govApply, govIntel, govMenu, govSnapshot, govTurn, lawMult, rivalRebel, type LawId } from './rivgob';
import { garrisonMax, garrisonStep, remoteHops, shipMult, tecApply, tecIntel, tecMenu, tecSnapshot, tecTurn, type TecId } from './rivtec';
import { spyApply, spyIntel, spyMenu, spySnapshot, spyTurn } from './rivesp';
import { dipApply, dipIntelAI, dipMenu, dipSnapshotAI, rdipTurn } from './rivdip';
import { legApply, legIntel, legionUpkeep, legMenu, legSnapshot, legTurn } from './rivleg';
import { L as Lx } from '../../i18n';

type Bag = Partial<Record<GRes, number>>;
export type ActKind =
  | 'guarnicion'
  | 'flota'
  | 'reforzar'
  | 'astillero'
  | 'investigar'
  | 'colonizar'
  | 'convoy'
  | 'mover'
  | 'ley'
  | 'calmar'
  | 'aplastar'
  | 'nombrar'
  | 'tecno'
  | 'espia'
  | 'mision'
  | 'pacto'
  | 'coalicion'
  | 'guerra_ia'
  | 'paz'
  | 'embajada'
  | 'legion'
  | 'asalto'
  | 'guarnecer'
  | 'ahorrar';
export const ACT: Record<ActKind, { name: string; sign: string; units: number }> = {
  guarnicion: { name: Lx('Reclutar guarnición', 'Recruit garrison'), sign: '🛡', units: 12 * ECO },
  flota: { name: Lx('Botar una flota', 'Launch a fleet'), sign: '⚓', units: 26 * ECO },
  reforzar: { name: Lx('Reforzar una flota', 'Reinforce a fleet'), sign: '🔧', units: 8 * ECO },
  astillero: { name: Lx('Levantar o ampliar astillero', 'Build or expand a shipyard'), sign: '🏗', units: 35 * ECO },
  investigar: { name: 'Investigar', sign: '🔬', units: 25 * ECO },
  colonizar: { name: Lx('Enviar una nave colonia', 'Send a colony ship'), sign: '🚩', units: 20 * ECO },
  convoy: { name: Lx('Botar un convoy', 'Launch a convoy'), sign: '📦', units: 10 * ECO },
  mover: { name: Lx('Mover una flota', 'Move a fleet'), sign: '➜', units: 0 },
  ley: { name: Lx('Cambiar de ley', 'Change law'), sign: '📜', units: 6 * ECO },
  calmar: { name: Lx('Comprar la lealtad de un gobernador', 'Buy a governor\'s loyalty'), sign: '🪙', units: 8 * ECO },
  aplastar: { name: Lx('Aplastar una rebelión', 'Crush a rebellion'), sign: '⚔', units: 5 * ECO },
  nombrar: { name: Lx('Relevar a un gobernador', 'Replace a governor'), sign: '🏛', units: 5 * ECO },
  tecno: { name: Lx('Proyecto de investigación', 'Research project'), sign: '🔬', units: 20 * ECO },
  espia: { name: Lx('Entrenar un agente', 'Train an agent'), sign: '🗡', units: 8 * ECO },
  mision: { name: Lx('Misión de espionaje contra el Rey', 'Espionage mission against the King'), sign: '🗡', units: 2 * ECO },
  pacto: { name: Lx('Proponer un pacto de no agresión', 'Propose a non-aggression pact'), sign: '🤝', units: 4 * ECO },
  coalicion: { name: Lx('Proponer una coalición contra el Rey', 'Propose a coalition against the King'), sign: '⛓', units: 6 * ECO },
  guerra_ia: { name: Lx('Declarar la guerra a otro imperio', 'Declare war on another empire'), sign: '⚔', units: 5 * ECO },
  paz: { name: Lx('Ofrecer la paz a otro imperio', 'Offer peace to another empire'), sign: '🕊', units: 3 * ECO },
  embajada: { name: Lx('Embajada al Rey Anarquista', 'Embassy to the Anarchist King'), sign: '📡', units: 2 * ECO },
  legion: { name: Lx('Reclutar una legión', 'Recruit a legion'), sign: '🪖', units: 14 * ECO },
  asalto: { name: Lx('Lanzar un asalto terrestre', 'Launch a ground assault'), sign: '⚔', units: 3 * ECO },
  guarnecer: { name: Lx('Disolver una legión en la guarnición', 'Disband a legion into the garrison'), sign: '🛡', units: 0 },
  ahorrar: { name: 'Ahorrar', sign: '💰', units: 0 },
};
/** De qué vive cada facción (y en qué paga). */
export const MAX_ACTS = 3;
const UPKEEP_STR = 45; // por punto de fuerza de flota y turno
const UPKEEP_GAR = 10; // por punto de guarnición por encima de 2
const TECH_STEPS = 4; // investigaciones para subir un nivel
const TECH_CAP = 6;
const PATROL_MAX = 12;
const HULL_U = 9 * ECO; // coste por punto de fuerza de una nave nueva
const UPKEEP_CIVIL = 20; // por nave civil y turno
export const CONVOY_CAP = 25 * ECO;
const COLONY_MAX = 2; // naves colonia en vuelo a la vez
const COL_GAP = 3; // turnos entre colonias

export interface Act {
  id: string;
  kind: ActKind;
  target?: string; // sistema o patrulla
  cls?: number; // clase de nave (botar / añadir)
  fleet?: string; // flota que se mueve
  law?: LawId;
  arg?: string; // parámetro extra (proyecto, agente:misión, otro imperio, propuesta)
  cost: Bag;
  text: string;
  score: number;
}
export interface RState {
  res: Bag;
  inc: number; // último ingreso (unidades)
  upkeep: number; // último mantenimiento (unidades)
  yards: Record<string, number>; // astilleros: sistema → nivel
  tech: number; // investigaciones hacia el siguiente nivel
  lastCol?: number; // turno de la última colonia
  stock?: Record<string, number>; // producción esperando convoy en sistemas alejados
  orders?: { turn: number; ids: string[]; dia?: string; ia: boolean };
  recent?: ActKind[]; // lo último que ha hecho (la IA local evita repetirse)
  log: { turn: number; text: string; vis: boolean }[];
}
const units = (b: Bag) => Object.values(b).reduce((a: number, v) => a + (v ?? 0), 0);
// (se lee al usarla: flotas.ts y este módulo se importan en ciclo)
export const costIn = (f: Rival, u: number): Bag => Object.fromEntries(Object.entries(CIVIL_MIX[f]).map(([k, w]) => [k, Math.round((u * (w ?? 0)) / 10) * 10]));
const canAfford = (s: RState, c: Bag) => Object.entries(c).every(([k, v]) => (s.res[k as GRes] ?? 0) >= (v ?? 0));
const spend = (s: RState, c: Bag) => Object.entries(c).forEach(([k, v]) => (s.res[k as GRes] = (s.res[k as GRes] ?? 0) - (v ?? 0)));
const gain = (s: RState, c: Bag) => Object.entries(c).forEach(([k, v]) => (s.res[k as GRes] = (s.res[k as GRes] ?? 0) + (v ?? 0)));
const hash = (...xs: (string | number)[]) => {
  let h = 2166136261;
  for (const x of xs) for (const ch of String(x)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
};
const ownSys = (g: GState, f: Fac) => galaxy(g).systems.filter((s) => ownerOf(g, s.id) === f);

export function rv(g: GState): Record<Rival, RState> {
  const x = g as GState & { rv?: Record<Rival, RState> };
  if (!x.rv) {
    x.rv = Object.fromEntries(
      RIVALS.map((f) => {
        const own = ownSys(g, f);
        const cap = own.find((s) => s.capital) ?? own[0];
        const second = own.filter((s) => s !== cap).sort((a, b) => b.wealth - a.wealth || a.id.localeCompare(b.id))[0];
        const yards: Record<string, number> = {};
        if (cap) yards[cap.id] = 2;
        if (second) yards[second.id] = 1;
        return [f, { res: costIn(f, 40 * ECO), inc: 0, upkeep: 0, yards, tech: 0, log: [] } as RState];
      }),
    ) as Record<Rival, RState>;
  }
  return x.rv;
}
const sysIncome = (s: { wealth: number }) => (0.35 + s.wealth / 180) * ECO;
export const incomeOf = (g: GState, f: Rival) => Math.round(ownSys(g, f).reduce((a, s) => a + (rivalRebel(g, s.id) ? 0 : sysIncome(s)), 0) * lawMult(g, f));
export const upkeepOf = (g: GState, f: Rival) =>
  fl(g)
    .patrols.filter((p) => p.fac === f)
    .reduce((a, p) => a + (p.civil ? UPKEEP_CIVIL : p.str * UPKEEP_STR), 0) +
  ownSys(g, f).reduce((a, s) => a + Math.max(0, garrisonOf(g, s.id) - 2) * UPKEEP_GAR, 0) +
  legionUpkeep(g, f);
/** Saltos desde el astillero propio más cercano. */
export function yardHops(g: GState, f: Rival): Map<string, number> {
  const gal = galaxy(g);
  const starts = Object.keys(rv(g)[f].yards).filter((id) => ownerOf(g, id) === f);
  const d = new Map<string, number>(starts.map((id) => [id, 0]));
  let front = starts;
  while (front.length) {
    const next: string[] = [];
    for (const a of front)
      for (const l of gal.adj[a]) {
        const b = other(l, a);
        if (d.has(b)) continue;
        d.set(b, d.get(a)! + 1);
        next.push(b);
      }
    front = next;
  }
  return d;
}
/** Astillero propio más cercano a un sistema. */
function nearestYard(g: GState, f: Rival, to: string): string | null {
  const d = hopsFrom(g, to);
  return (
    Object.keys(rv(g)[f].yards)
      .filter((id) => ownerOf(g, id) === f && d.has(id))
      .sort((a, b) => d.get(a)! - d.get(b)! || a.localeCompare(b))[0] ?? null
  );
}
/** Zona de recogida de un convoy: su sistema y los propios a 2 saltos. */
function reach(g: GState, home: string): string[] {
  const own = ownerOf(g, home);
  return [...hopsFrom(g, home)].filter(([id, d]) => d <= 2 && ownerOf(g, id) === own).map(([id]) => id);
}
/** Un paso por la ruta más corta (todas las rutas). */
function step(g: GState, from: string, to: string): string {
  if (from === to) return to;
  const d = hopsFrom(g, to);
  const opts = nbrs(g, from).filter((n) => d.has(n));
  return opts.sort((a, b) => d.get(a)! - d.get(b)! || a.localeCompare(b))[0] ?? from;
}
export const hullName = (f: Rival, i: number) => ENEMY_HULLS[f][i]?.name ?? 'nave';
export const fleetDesc = (p: Patrol) => {
  if (p.civil) return p.civil === 'colonia' ? Lx('nave colonia', 'colony ship') : `convoy (${Math.round(p.cargo ?? 0)} a bordo)`;
  const c: Record<number, number> = {};
  for (const h of p.hulls ?? []) c[h] = (c[h] ?? 0) + 1;
  return Object.entries(c)
    .sort((a, b) => +b[0] - +a[0])
    .map(([h, n]) => `${n}× ${hullName(p.fac as Rival, +h)}`)
    .join(', ');
};
const strOf = (f: Rival, hulls: number[]) => hulls.reduce((a, h) => a + (ENEMY_HULLS[f][h]?.str ?? 1), 0);
/** Lanza una nave colonia hacia un sistema libre (desde el astillero más cercano). La usa también agentes.ts. */
export function launchColony(g: GState, f: Rival, target: string): Patrol | null {
  const from = nearestYard(g, f, target) ?? ownSys(g, f).sort((a, b) => (hopsFrom(g, target).get(a.id) ?? 99) - (hopsFrom(g, target).get(b.id) ?? 99))[0]?.id;
  if (!from) return null;
  const p: Patrol = { id: `pc${f[0]}${g.turn}${fl(g).next++}`, fac: f, at: from, str: 0, civil: 'colonia', dest: target };
  fl(g).patrols.push(p);
  return p;
}
const nbrs = (g: GState, id: string) => galaxy(g).adj[id].map((l) => other(l, id));

// ───────── el menú de acciones legales ─────────
export function rivalMenu(g: GState, f: Rival): Act[] {
  const gal = galaxy(g);
  const s = rv(g)[f];
  const t = personaOf(g, f).t;
  const own = ownSys(g, f);
  if (!own.length) return [];
  const war = !atPeace(f, g);
  const out: Act[] = [];
  const add = (a: Omit<Act, 'cost'> & { u?: number }) => out.push({ ...a, cost: costIn(f, a.u ?? ACT[a.kind].units) });
  // guarniciones: fronteras, pasos y la capital primero
  own
    .filter((x) => garrisonOf(g, x.id) < garrisonMax(g, f))
    .map((x) => {
      const border = nbrs(g, x.id).some((n) => ownerOf(g, n) !== f && ownerOf(g, n) !== 'libre');
      const mine = nbrs(g, x.id).some((n) => ownerOf(g, n) === 'anarquia');
      return { x, v: (border ? 2 : 0) + (mine ? 2 : 0) + (x.capital ? 1.5 : 0) + (garrisonOf(g, x.id) < 2 ? 1.5 : 0) - garrisonOf(g, x.id) / 4 };
    })
    .sort((a, b) => b.v - a.v || a.x.id.localeCompare(b.x.id))
    .slice(0, 4)
    .forEach(({ x, v }) =>
      add({
        id: `guarnicion:${x.id}`,
        kind: 'guarnicion',
        target: x.id,
        text: Lx(`+${garrisonStep(g, f)} de guarnición en ${x.name} (tiene ${garrisonOf(g, x.id)})`, `+${garrisonStep(g, f)} garrison at ${x.name} (has ${garrisonOf(g, x.id)})`),
        score: 1 + v + t.paranoia / 25 + t.honor / 60,
      }),
    );
  // flotas nuevas desde un astillero: dos naves de la clase que elija (los cruceros piden astillero de nivel 2)
  const pats = fl(g).patrols.filter((p) => p.fac === f && !p.civil);
  const yards = Object.entries(s.yards).filter(([id]) => ownerOf(g, id) === f);
  const topLvl = Math.max(0, ...yards.map(([, l]) => l));
  const fleetCap = 3 + yards.reduce((a, [, l]) => a + 2 * l, 0);
  const best = yards.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (best && pats.length < fleetCap)
    for (let h = 0; h <= Math.min(2, best[1]); h++) {
      const hs = ENEMY_HULLS[f][h];
      add({
        id: `flota:${best[0]}:${h}`,
        kind: 'flota',
        target: best[0],
        cls: h,
        u: Math.round((4 * ECO + 2 * hs.str * HULL_U) * shipMult(g, f)),
        text: Lx(`botar 2× ${hs.name} (fuerza ${2 * hs.str}) en el astillero de ${gal.byId[best[0]].name}`, `launch 2× ${hs.name} (strength ${2 * hs.str}) at the shipyard of ${gal.byId[best[0]].name}`),
        score: 1.5 + t.agresion / 20 + t.ambicion / 40 + (war ? 1.5 : 0) - pats.length / 6 + h * (t.ambicion / 100 - 0.2),
      });
    }
  // añadir una nave a una flota que esté en casa
  const addH = Math.min(2, topLvl);
  pats
    .filter((p) => !p.goal && p.str < PATROL_MAX && ownerOf(g, p.at) === f)
    .sort((a, b) => a.str - b.str || a.id.localeCompare(b.id))
    .slice(0, 2)
    .forEach((p) =>
      add({
        id: `reforzar:${p.id}`,
        kind: 'reforzar',
        target: p.id,
        cls: addH,
        u: Math.round(ENEMY_HULLS[f][addH].str * HULL_U * shipMult(g, f)),
        text: Lx(`añadir 1× ${hullName(f, addH)} a la flota de ${gal.byId[p.at].name} (${fleetDesc(p)})`, `add 1× ${hullName(f, addH)} to the fleet at ${gal.byId[p.at].name} (${fleetDesc(p)})`),
        score: 1 + t.agresion / 30 + (p.str < 3 ? 1 : 0) - p.str / 5,
      }),
    );
  // mover flotas ociosas a las fronteras más calientes que no tengan ninguna
  const hot = own
    .filter((x) => nbrs(g, x.id).some((n) => (ownerOf(g, n) === 'anarquia' && war) || (ownerOf(g, n) !== f && RIVALS.includes(ownerOf(g, n) as Rival))))
    .filter((x) => !pats.some((p) => p.at === x.id || p.dest === x.id))
    .sort((a, b) => +nbrs(g, b.id).some((n) => ownerOf(g, n) === 'anarquia') - +nbrs(g, a.id).some((n) => ownerOf(g, n) === 'anarquia') || a.id.localeCompare(b.id))
    .slice(0, 2);
  const idle = pats.filter((p) => !p.goal && !p.dest && !p.leg && ownerOf(g, p.at) === f);
  for (const x of hot) {
    const d = hopsFrom(g, x.id);
    const p = idle.filter((q) => d.has(q.at) && !out.some((a) => a.id.startsWith(`mover:${q.id}:`))).sort((a, b) => d.get(a.at)! - d.get(b.at)! || a.id.localeCompare(b.id))[0];
    if (p)
      add({
        id: `mover:${p.id}:${x.id}`,
        kind: 'mover',
        target: x.id,
        fleet: p.id,
        text: Lx(`mover la flota de ${gal.byId[p.at].name} (${fleetDesc(p)}) a la frontera de ${x.name} (${d.get(p.at)} saltos)`, `move the fleet at ${gal.byId[p.at].name} (${fleetDesc(p)}) to the border of ${x.name} (${d.get(p.at)} jumps)`),
        score: 1 + t.paranoia / 30 + (war ? 1 : 0),
      });
  }
  // astilleros
  const yardSite = own
    .filter((x) => (s.yards[x.id] ?? 0) < 3)
    .sort((a, b) => (s.yards[b.id] ?? 0) - (s.yards[a.id] ?? 0) || +b.capital - +a.capital || b.wealth - a.wealth || a.id.localeCompare(b.id))[0];
  if (yardSite) {
    const lvl = s.yards[yardSite.id] ?? 0;
    add({
      id: `astillero:${yardSite.id}`,
      kind: 'astillero',
      target: yardSite.id,
      u: ACT.astillero.units * (lvl + 1),
      text: lvl ? Lx(`ampliar el astillero de ${yardSite.name} a nivel ${lvl + 1}`, `expand the shipyard at ${yardSite.name} to level ${lvl + 1}`) : Lx(`levantar un astillero en ${yardSite.name}`, `build a shipyard at ${yardSite.name}`),
      score: 0.8 + t.ambicion / 25 + t.codicia / 60 - Object.keys(s.yards).length / 3,
    });
  }
  // investigación (sube su nivel tecnológico: cascos y armas)
  if ((emp(g).foe[f] ?? 0) < TECH_CAP)
    add({
      id: 'investigar',
      kind: 'investigar',
      text: Lx(`investigar (${s.tech}/${TECH_STEPS} hacia el nivel tecnológico ${(emp(g).foe[f] ?? 0) + 1})`, `research (${s.tech}/${TECH_STEPS} towards tech level ${(emp(g).foe[f] ?? 0) + 1})`),
      score: 1.6 + t.ambicion / 30 + (f === 'tau' ? 1.5 : 0) + (f === 'orkos' ? -0.5 : 0),
    });
  // colonizar sistemas libres vecinos (sin flota anarquista de guerra en órbita)
  const free = new Set<string>();
  for (const x of own) for (const n of nbrs(g, x.id)) if (ownerOf(g, n) === 'libre' && !gal.byId[n].capital && (g.turn >= 40 || gal.byId[n].region !== 'anarquia')) free.add(n);
  // cada colonia cuesta más cuanto mayor es el imperio, y entre colonia y colonia hay un respiro
  const colU = Math.round(ACT.colonizar.units * (1 + own.length / 30));
  const flying = fl(g).patrols.filter((p) => p.fac === f && p.civil === 'colonia');
  if (g.turn - (s.lastCol ?? -9) >= COL_GAP && flying.length < COLONY_MAX)
    [...free]
      .filter((id) => !fl(g).fleets.some((x) => x.at === id && armada(x) > 0) && !garrisonOf(g, id) && !flying.some((p) => p.dest === id))
      .sort((a, b) => gal.byId[b].wealth - gal.byId[a].wealth || a.localeCompare(b))
      .slice(0, 2)
      .forEach((id) =>
        add({
          id: `colonizar:${id}`,
          kind: 'colonizar',
          target: id,
          u: colU,
          text: Lx(`enviar una nave colonia a ${gal.byId[id].name} (riqueza ${gal.byId[id].wealth})`, `send a colony ship to ${gal.byId[id].name} (wealth ${gal.byId[id].wealth})`),
          score: 1 + t.ambicion / 20 + t.codicia / 40 + gal.byId[id].wealth / 50,
        }),
      );
  // convoyes: recogen lo que se acumula en los sistemas alejados de sus astilleros (su sistema y los de alrededor)
  const convoys = fl(g).patrols.filter((p) => p.fac === f && p.civil === 'convoy');
  if (convoys.length < 2 + 2 * yards.length)
    Object.keys(s.stock ?? {})
      .filter((id) => ownerOf(g, id) === f && !convoys.some((p) => p.home && reach(g, p.home).includes(id)))
      .map((id) => ({ id, v: reach(g, id).reduce((a, x) => a + (s.stock?.[x] ?? 0), 0) }))
      .filter((x) => x.v >= 5 * ECO)
      .sort((a, b) => b.v - a.v || a.id.localeCompare(b.id))
      .slice(0, 2)
      .forEach(({ id, v }) =>
        add({
          id: `convoy:${id}`,
          kind: 'convoy',
          target: id,
          text: Lx(`botar un convoy para ${gal.byId[id].name}: hay ${Math.round(v)} sin recoger en la zona`, `launch a convoy for ${gal.byId[id].name}: ${Math.round(v)} uncollected in the area`),
          score: 2 + v / (5 * ECO) + t.codicia / 30,
        }),
      );
  // gobierno: leyes, gobernadores y rebeliones
  for (const a of govMenu(g, f)) add({ id: a.id, kind: a.kind, target: a.target, law: a.law, u: a.u * ECO, text: a.text, score: a.score });
  // ciencia, sombras y diplomacia (fase D4)
  for (const a of [...tecMenu(g, f, t), ...spyMenu(g, f, t), ...dipMenu(g, f), ...legMenu(g, f)])
    add({ id: a.id, kind: a.kind, target: 'target' in a ? a.target : undefined, arg: a.arg, u: a.u * ECO, text: a.text, score: a.score + 2 });
  add({ id: 'ahorrar', kind: 'ahorrar', text: Lx('ahorrar: no gastar este turno', 'save: spend nothing this turn'), score: 0.5 + t.codicia / 40 });
  return out;
}

// ───────── ejecución ─────────
function apply(g: GState, f: Rival, a: Act, vis: Set<string>, notes: string[]): string | null {
  const gal = galaxy(g);
  const s = rv(g)[f];
  const L = LEADER[f].name;
  const seen = !!a.target && vis.has(a.target);
  switch (a.kind) {
    case 'guarnicion':
      g.garrison[a.target!] = Math.min(garrisonMax(g, f), garrisonOf(g, a.target!) + garrisonStep(g, f));
      return Lx(`${L} refuerza la guarnición de ${gal.byId[a.target!].name}.`, `${L} reinforces the garrison of ${gal.byId[a.target!].name}.`);
    case 'flota': {
      const hulls = [a.cls ?? 0, a.cls ?? 0];
      const p: Patrol = { id: `pr${f[0]}${g.turn}${fl(g).next++}`, fac: f, at: a.target!, str: strOf(f, hulls), hulls };
      fl(g).patrols.push(p);
      return Lx(`⚓ ${L} bota 2× ${hullName(f, a.cls ?? 0)} en ${gal.byId[a.target!].name}.`, `⚓ ${L} launches 2× ${hullName(f, a.cls ?? 0)} at ${gal.byId[a.target!].name}.`);
    }
    case 'reforzar': {
      const p = fl(g).patrols.find((x) => x.id === a.target);
      if (!p) return null;
      p.hulls = [...(p.hulls ?? enemyFleet(f, p.str)), a.cls ?? 0];
      p.str = strOf(f, p.hulls);
      return Lx(`🔧 ${L} añade 1× ${hullName(f, a.cls ?? 0)} a su flota de ${gal.byId[p.at].name} (fuerza ${p.str}).`, `🔧 ${L} adds 1× ${hullName(f, a.cls ?? 0)} to its fleet at ${gal.byId[p.at].name} (strength ${p.str}).`);
    }
    case 'mover': {
      const p = fl(g).patrols.find((x) => x.id === a.fleet);
      if (!p || p.goal) return null;
      p.dest = a.target;
      return Lx(`➜ ${L} manda su flota de ${gal.byId[p.at].name} a la frontera de ${gal.byId[a.target!].name}.`, `➜ ${L} sends its fleet from ${gal.byId[p.at].name} to the border of ${gal.byId[a.target!].name}.`);
    }
    case 'convoy': {
      const from = nearestYard(g, f, a.target!);
      if (!from) return null;
      fl(g).patrols.push({ id: `pv${f[0]}${g.turn}${fl(g).next++}`, fac: f, at: from, str: 0, civil: 'convoy', home: a.target, dest: a.target, cargo: 0 });
      return Lx(`📦 ${L} bota un convoy para recoger la producción de ${gal.byId[a.target!].name}.`, `📦 ${L} launches a convoy to collect the production of ${gal.byId[a.target!].name}.`);
    }
    case 'astillero':
      s.yards[a.target!] = (s.yards[a.target!] ?? 0) + 1;
      return Lx(`${L} ${s.yards[a.target!] > 1 ? 'amplía' : 'levanta'} un astillero en ${gal.byId[a.target!].name} (nivel ${s.yards[a.target!]}).`, `${L} ${s.yards[a.target!] > 1 ? 'expands' : 'builds'} a shipyard at ${gal.byId[a.target!].name} (level ${s.yards[a.target!]}).`);
    case 'investigar':
      return techStep(g, f);
    case 'colonizar': {
      if (ownerOf(g, a.target!) !== 'libre') return null;
      const p = launchColony(g, f, a.target!);
      if (!p) return null;
      s.lastCol = g.turn;
      return Lx(`🚩 ${L} envía una nave colonia desde ${gal.byId[p.at].name} hacia ${gal.byId[a.target!].name}.`, `🚩 ${L} sends a colony ship from ${gal.byId[p.at].name} towards ${gal.byId[a.target!].name}.`);
    }
    case 'ley':
    case 'calmar':
    case 'aplastar':
    case 'nombrar':
      return govApply(g, f, { id: a.id, kind: a.kind, target: a.target, law: a.law, u: 0, text: '', score: 0 });
    case 'tecno':
      return tecApply(g, f, a.arg as TecId);
    case 'espia':
    case 'mision':
      return spyApply(g, f, { kind: a.kind, target: a.target, arg: a.arg });
    case 'pacto':
    case 'coalicion':
    case 'guerra_ia':
    case 'paz':
    case 'embajada':
      return dipApply(g, f, { kind: a.kind, arg: a.arg }, notes);
    case 'legion':
    case 'asalto':
    case 'guarnecer':
      return legApply(g, f, { kind: a.kind, target: a.target, arg: a.arg });
    case 'ahorrar':
      return null;
  }
}
/** IA local (sin DeepSeek): lo que haría el caudillo según su carácter. Determinista. */
export function fallbackOrders(g: GState, f: Rival, menu: Act[]): string[] {
  const s = rv(g)[f];
  const res = { ...s.res };
  const picks: string[] = [];
  const used = new Set<ActKind>();
  // rendimientos decrecientes: lo que ha hecho hace poco pesa menos (así reparte entre todos sus frentes)
  const rec = s.recent ?? [];
  const sc = (a: Act) => a.score + (hash(g.seed, g.turn, a.id) % 100) / 200 - (a.kind === 'ahorrar' ? 0 : 1.3 * rec.filter((k) => k === a.kind).length);
  const ranked = [...menu].sort((a, b) => sc(b) - sc(a));
  const net = Math.max(1, incomeOf(g, f) - upkeepOf(g, f));
  for (const a of ranked) {
    if (picks.length >= 2) break;
    if (a.kind === 'ahorrar') break; // ahorrar va antes que lo que queda: para aquí
    if (used.has(a.kind) && a.kind !== 'guarnicion' && a.kind !== 'calmar') continue;
    if (!Object.entries(a.cost).every(([k, v]) => (res[k as GRes] ?? 0) >= (v ?? 0))) {
      // lo que más quiere y no puede pagar: si lo junta en pocos turnos, ahorra para ello
      if (!picks.length && units(a.cost) <= 6 * net) break;
      continue;
    }
    Object.entries(a.cost).forEach(([k, v]) => (res[k as GRes] = (res[k as GRes] ?? 0) - (v ?? 0)));
    picks.push(a.id);
    used.add(a.kind);
  }
  return picks;
}
/** Fin de turno: ingresos, mantenimiento y las órdenes del consejo (o de la IA local). */
export function rivalsTurn(g: GState, vis: Set<string>): string[] {
  const notes: string[] = [];
  const all = rv(g);
  for (const f of RIVALS) {
    const s = all[f];
    if (!ownSys(g, f).length) continue;
    // las flotas de antes (solo «fuerza») pasan a tener naves de verdad
    for (const p of fl(g).patrols) if (p.fac === f && !p.civil && !p.hulls) p.hulls = enemyFleet(f, p.str);
    // producción: lo cercano a un astillero entra al tesoro; en lo alejado, la mitad espera a un convoy
    const yh = yardHops(g, f);
    const stock = (s.stock ??= {});
    let direct = 0;
    const lm = lawMult(g, f);
    for (const x of ownSys(g, f)) {
      if (rivalRebel(g, x.id)) continue; // sublevado: no paga
      const v = sysIncome(x) * lm;
      if ((yh.get(x.id) ?? 99) > remoteHops(g, f)) {
        direct += v / 2;
        stock[x.id] = Math.min(12 * v, (stock[x.id] ?? 0) + v / 2);
      } else direct += v;
    }
    for (const id of Object.keys(stock)) if (ownerOf(g, id) !== f) delete stock[id];
    s.inc = Math.round(direct);
    s.upkeep = upkeepOf(g, f);
    gain(s, costIn(f, s.inc));
    spend(s, costIn(f, s.upkeep));
    // gobierno: lealtades, rebeliones e independencias
    govTurn(g, f, vis, units(s.res) < 0 || Object.values(s.res).some((v) => (v ?? 0) < 0), (text, seen) => {
      s.log = [...s.log, { turn: g.turn, text, vis: seen }].slice(-30);
      if (seen) notes.push(`🏛 ${text}`);
    });
    // ciencia: el proyecto en curso avanza (lo que terminan se sabe: sus sabios presumen)
    const done = tecTurn(g, f);
    if (done) {
      s.log = [...s.log, { turn: g.turn, text: done, vis: true }].slice(-30);
      if (dip(g).rel[f].contact) notes.push(`🏛 ${done}`);
    }
    // sombras: sus agentes contra ti
    for (const text of spyTurn(
      g,
      f,
      notes,
      (u) => gain(s, costIn(f, u)),
      () => techStep(g, f),
    ))
      s.log = [...s.log, { turn: g.turn, text: `🗡 ${text}`, vis: false }].slice(-30);
    notes.push(...moveFleets(g, f, vis));
    // legiones: marchas, desembarcos y combates terrestres
    for (const text of legTurn(g, f, vis, notes)) s.log = [...s.log, { turn: g.turn, text, vis: false }].slice(-30);
    // en números rojos: desmantelan naves
    if (units(s.res) < 0 || Object.values(s.res).some((v) => (v ?? 0) < -10 * ECO)) {
      const p = fl(g)
        .patrols.filter((x) => x.fac === f && !x.goal && !x.civil && !x.leg)
        .sort((a, b) => b.str - a.str)[0];
      if (p) {
        if (p.hulls?.length) {
          p.hulls = [...p.hulls].sort((a, b) => a - b).slice(1);
          p.str = strOf(f, p.hulls);
        } else p.str -= 1;
        if (p.str <= 0) fl(g).patrols = fl(g).patrols.filter((x) => x !== p);
        s.log = [...s.log, { turn: g.turn, text: Lx(`Sin fondos: ${LEADER[f].name} desmantela naves.`, `Out of funds: ${LEADER[f].name} scraps ships.`), vis: false }].slice(-30);
      }
      for (const k of Object.keys(s.res) as GRes[]) s.res[k] = Math.max(0, s.res[k] ?? 0);
    }
    // las órdenes
    const menu = rivalMenu(g, f);
    const o = s.orders?.turn === g.turn ? s.orders : null;
    const ids = (o?.ids ?? fallbackOrders(g, f, menu)).slice(0, MAX_ACTS);
    for (const id of ids) {
      const a = rivalMenu(g, f).find((x) => x.id === id);
      if (!a || !canAfford(s, a.cost)) continue;
      spend(s, a.cost);
      const text = apply(g, f, a, vis, notes);
      if (!text) continue;
      s.recent = [...(s.recent ?? []), a.kind].slice(-10);
      // lo secreto (agentes, proyectos, pactos y coaliciones) solo lo ve tu espía; las embajadas, todo el mundo
      const secret = a.kind === 'espia' || a.kind === 'mision' || a.kind === 'tecno' || a.kind === 'pacto' || a.kind === 'coalicion' || a.kind === 'asalto';
      const seen = !secret && ((!!a.target && vis.has(a.target)) || a.kind === 'investigar' || a.kind === 'embajada' || a.kind === 'guerra_ia' || (a.kind === 'paz' && text.startsWith('🕊')));
      s.log = [...s.log, { turn: g.turn, text, vis: seen }].slice(-30);
      if (seen && (a.kind === 'colonizar' || a.kind === 'astillero' || a.kind === 'aplastar' || text.startsWith('⚙'))) notes.push(`🏛 ${text}`);
      if (a.kind === 'colonizar' && seen) log(g, 'imperio', text); // sin observación, el diario no nombra lo que el mapa oculta
    }
  }
  // diplomacia entre imperios: humores, choques fronterizos y coaliciones
  notes.push(...rdipTurn(g, vis));
  return notes;
}
/** Un paso de investigación (también lo dan los planos robados al Rey). */
function techStep(g: GState, f: Rival): string {
  const s = rv(g)[f];
  const L = LEADER[f].name;
  if ((emp(g).foe[f] ?? 0) >= TECH_CAP) return Lx(`${L} no saca nada nuevo de su investigación.`, `${L} gets nothing new out of its research.`);
  s.tech += 1;
  if (s.tech < TECH_STEPS) return Lx(`${L} invierte en investigación (${s.tech}/${TECH_STEPS}).`, `${L} invests in research (${s.tech}/${TECH_STEPS}).`);
  s.tech = 0;
  emp(g).foe[f] = (emp(g).foe[f] ?? 0) + 1;
  return Lx(`⚙ ${L} alcanza el nivel tecnológico ${emp(g).foe[f]}: sus naves son más duras.`, `⚙ ${L} reaches tech level ${emp(g).foe[f]}: its ships are tougher.`);
}

/** Colonias, convoyes y flotas con rumbo: dos saltos por turno (tres por territorio propio o aliado). */
function moveFleets(g: GState, f: Rival, vis: Set<string>): string[] {
  const gal = galaxy(g);
  const s = rv(g)[f];
  const notes: string[] = [];
  const L = LEADER[f].name;
  const note = (text: string, seen: boolean) => {
    s.log = [...s.log, { turn: g.turn, text, vis: seen }].slice(-30);
    if (seen) notes.push(`🏛 ${text}`);
  };
  for (const p of [...fl(g).patrols]) {
    if (p.fac !== f || p.goal) continue;
    if (p.civil === 'colonia') {
      const t = p.dest!;
      if (p.at !== t) {
        p.at = travel(g, f, p.at, (x) => step(g, x, t));
        if (p.at !== t) continue;
      }
      const ok = (id: string) => ownerOf(g, id) === 'libre' && !garrisonOf(g, id) && !gal.byId[id].capital && !fl(g).fleets.some((x) => x.at === id && armada(x) > 0);
      if (!ok(t)) {
        // ocupado: busca otro sistema libre cerca; si no hay, se pierde
        const alt = [...hopsFrom(g, t)].filter(([id, d]) => d <= 2 && ok(id)).sort((x, y) => x[1] - y[1] || x[0].localeCompare(y[0]))[0];
        if (alt) {
          p.dest = alt[0];
          continue;
        }
      }
      fl(g).patrols = fl(g).patrols.filter((x) => x !== p);
      if (ok(t)) {
        g.owner[t] = f as Fac;
        g.garrison[t] = 1;
        if (vis.has(t)) g.known[t] = f as Fac;
        note(Lx(`🚩 La nave colonia de ${L} llega a ${gal.byId[t].name} y lo coloniza.`, `🚩 ${L}'s colony ship reaches ${gal.byId[t].name} and colonises it.`), vis.has(t));
        if (vis.has(t)) log(g, 'imperio', `${L} coloniza ${gal.byId[t].name}.`);
      } else note(Lx(`La nave colonia de ${L} encuentra ${gal.byId[t].name} ocupado y se pierde en el vacío.`, `${L}'s colony ship finds ${gal.byId[t].name} occupied and is lost in the void.`), false);
      continue;
    }
    if (p.civil === 'convoy') {
      const stock = (s.stock ??= {});
      if (!p.home || ownerOf(g, p.home) !== f) {
        // su sistema ya no es suyo: busca otro que espere convoy, o se desguaza
        const next = Object.entries(stock)
          .filter(([id]) => !fl(g).patrols.some((q) => q !== p && q.civil === 'convoy' && q.home === id))
          .sort((a, b) => b[1] - a[1])[0];
        if (!next) {
          fl(g).patrols = fl(g).patrols.filter((x) => x !== p);
          continue;
        }
        p.home = next[0];
        p.dest = p.home;
      }
      if (p.at === p.dest) {
        if (p.at === p.home && !(p.cargo ?? 0)) {
          // carga lo de su zona (su sistema y lo que haya a 2 saltos)
          let room = CONVOY_CAP;
          for (const id of reach(g, p.home)) {
            const take = Math.min(room, stock[id] ?? 0);
            stock[id] = (stock[id] ?? 0) - take;
            room -= take;
          }
          p.cargo = CONVOY_CAP - room;
          p.dest = nearestYard(g, f, p.home) ?? p.home;
        } else {
          gain(s, costIn(f, p.cargo ?? 0));
          p.cargo = 0;
          p.dest = p.home;
        }
        continue;
      }
      p.at = travel(g, f, p.at, (x) => step(g, x, p.dest!));
      continue;
    }
    if (p.dest) {
      if (ownerOf(g, p.dest) !== f) {
        p.dest = undefined;
        continue;
      }
      p.at = travel(g, f, p.at, (x) => step(g, x, p.dest!));
      if (p.at === p.dest) {
        p.dest = undefined;
        note(Lx(`⚓ La flota de ${L} (${fleetDesc(p)}) toma posición en ${gal.byId[p.at].name}.`, `⚓ ${L}'s fleet (${fleetDesc(p)}) takes position at ${gal.byId[p.at].name}.`), vis.has(p.at));
      }
    }
  }
  return notes;
}

// ───────── el Consejo de mando (DeepSeek) ─────────
async function ask(system: string, user: unknown): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system, user: JSON.stringify(user), max: 400 }),
      signal: AbortSignal.timeout(45000),
    });
    const d = (await r.json()) as { content?: string };
    return r.ok && d.content ? (JSON.parse(d.content) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
export function empireSnapshot(g: GState, f: Rival) {
  const gal = galaxy(g);
  const s = rv(g)[f];
  const own = ownSys(g, f);
  return {
    turno: g.turn,
    tesoro: Object.fromEntries(Object.entries(s.res).map(([k, v]) => [k, Math.round(v ?? 0)])),
    ingreso_por_turno: incomeOf(g, f),
    mantenimiento_por_turno: upkeepOf(g, f),
    sistemas: own.length,
    astilleros: Object.entries(s.yards).map(([id, l]) => `${gal.byId[id].name} (nivel ${l})`),
    flotas: fl(g)
      .patrols.filter((p) => p.fac === f)
      .map((p) => `${fleetDesc(p)}${p.civil ? '' : ` (fuerza ${p.str})`} en ${gal.byId[p.at].name}${p.goal ? Lx(' (en misión)', '(on a mission)') : ''}${p.dest ? ` → ${gal.byId[p.dest].name}` : ''}`),
    produccion_esperando_convoy: Object.fromEntries(
      Object.entries(s.stock ?? {})
        .filter(([, v]) => v >= ECO)
        .map(([id, v]) => [gal.byId[id].name, Math.round(v)]),
    ),
    guarnicion_total: own.reduce((a, x) => a + garrisonOf(g, x.id), 0),
    gobierno: govSnapshot(g, f),
    nivel_tecnologico: emp(g).foe[f] ?? 0,
    tecnologia_propia: tecSnapshot(g, f),
    espionaje_contra_el_rey: spySnapshot(g, f),
    diplomacia: dipSnapshotAI(g, f),
    ejercito: legSnapshot(g, f),
    en_guerra_con_los_anarquistas: !atPeace(f, g),
    plan_estrategico_en_curso: ag(g).plan[f]?.text ?? 'ninguno',
    anarquistas: { sistemas: ownSys(g, 'anarquia').length, poder_naval: fl(g).fleets.reduce((a, x) => a + armada(x), 0) },
    tus_decisiones_recientes: s.log.slice(-5).map((l) => `T${l.turn}: ${l.text}`),
  };
}
/** Imperios cuyo consejo aún no ha decidido este turno. */
export const pendingCouncils = (g: GState) => RIVALS.filter((f) => ownSys(g, f).length && rv(g)[f].orders?.turn !== g.turn);
/** Tras el turno: cada consejo elige sus acciones (hasta 3) de la lista legal y da su orden del día. */
export async function councilTurn(onDone?: (f: Rival) => void): Promise<void> {
  const g0 = gstate();
  if (!g0) return;
  for (const f of pendingCouncils(g0)) {
    const g1 = gstate();
    if (!g1) break;
    const menu = rivalMenu(g1, f);
    const r = await ask(
      `Estás en Warhammer 40.000, en la Gran Cruzada de The Anarchist Wind. Eres el CONSEJO DE MANDO de ${LEADER[f].name} (${LEADER[f].title}). Carácter: ${LEADER[f].persona}
Gobiernas tu imperio entero: tesoro, guarniciones, flotas (qué clases de nave botas y adónde las mandas), astilleros, investigación, naves colonia, convoyes, proyectos de investigación propios, agentes secretos contra el Rey (robar oro o investigación, agitar a sus gobernadores, sabotear sus defensas; si los pillan estando en paz es un escándalo), legiones (se reclutan en sistemas con guarnición; necesitan una flota de guerra ociosa en su sistema que las escolte; asaltan sistemas libres, de imperios con los que estás en guerra o del Rey si estás en guerra con él; si hunden la escolta, la legión se pierde), diplomacia (pactos de no agresión, coaliciones contra el Rey, guerras y paces con los otros imperios, y embajadas al Rey proponiéndole tratados, tributos o ultimátums), leyes y gobernadores (si la lealtad de un sistema baja de 20 se subleva, no paga y en 10 turnos se independiza: aplácalo con oro, aplástalo con guarnición o flota, releva a los díscolos o cambia de ley; junto a los anarquistas sus ideas se contagian) y la logística (la mitad de lo que producen los sistemas alejados de tus astilleros espera a que un convoy lo recoja; tus naves civiles pueden ser interceptadas). Decide como lo haría tu personaje, según tus rasgos, tu agenda, tu rencor y tu plan estratégico. Cuida el tesoro: cada punto de fuerza de flota cuesta ${UPKEEP_STR} por turno de mantenimiento y si te quedas sin fondos desmantelas naves. Elige de 0 a ${MAX_ACTS} acciones de la lista (por su id, en el orden en que quieres pagarlas; solo se hacen las que puedas pagar) y da tu orden del día: 1 o 2 frases, en tu estilo, en español, sin nombres de personas reales.
Responde SOLO con JSON: {"acciones":["id", ...],"orden_del_dia":"..."}`,
      { tu_personalidad: personaContext(g1, f), tu_imperio: empireSnapshot(g1, f), acciones_legales: menu.map((a) => ({ id: a.id, accion: ACT[a.kind].name, detalle: a.text, coste: a.cost })) },
    );
    const g = gstate();
    if (!g) break;
    const ids = Array.isArray(r?.acciones) ? (r!.acciones as unknown[]).map(String).filter((id) => menu.some((a) => a.id === id)) : null;
    const dia = String(r?.orden_del_dia ?? '')
      .trim()
      .slice(0, 300);
    rv(g)[f].orders = { turn: g.turn, ids: ids ?? fallbackOrders(g, f, menu), dia: dia || undefined, ia: !!ids };
    save();
    onDone?.(f);
  }
}
/** Lo que tu Inteligencia sabe de cada imperio: exacto si tienes una nave espía en su territorio. */
export function rivalIntel(g: GState, f: Rival) {
  const s = rv(g)[f];
  const spied = esp(g).spies.some((x) => ownerOf(g, x.at) === f);
  const vis = visibleSet(g);
  return {
    spied,
    res: s.res,
    inc: incomeOf(g, f),
    upkeep: upkeepOf(g, f),
    yards: s.yards,
    dia: s.orders?.dia,
    ia: s.orders?.ia,
    log: spied ? s.log.slice(-8) : s.log.filter((l) => l.vis).slice(-5),
    tech: emp(g).foe[f] ?? 0,
    fleets: fl(g).patrols.filter((p) => p.fac === f && (spied || vis.has(p.at))),
    gov: govIntel(g, f, spied, vis),
    tec: tecIntel(g, f),
    spy: spyIntel(g, f, spied),
    dipAI: dipIntelAI(g, f, spied),
    legions: legIntel(g, f, spied, vis),
  };
}
