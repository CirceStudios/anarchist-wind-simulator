// ⚖ HITO 3 — POLÍTICA Y GOBIERNO DEL REY ANARQUISTA
// · Cada mundo con colonia tiene una asamblea anarquista que elige gobernador, con agenda propia y lealtad.
// · El Respeto al Rey sube con conquistas, victorias y agendas cumplidas, y baja con derrotas y pérdidas.
//   Es rey de por vida, pero si no le respetan las tropas desertan, la gente se va y los gobernadores se pasan al Imperio.
//   Más respeto = más producción entregada por los gobernadores.
// · Presupuestos: deslizadores por categoría de edificio y para el mantenimiento de flotas civiles, militares y tropas.
//   El oro paga sueldos, mantenimiento y ejércitos.
// · Sindicatos del Caos: exigencias con plazo; cumplidas, dan población gratis y mejores armas.
// · Misiones de gremio (DeepSeek escribe el encargo, el juego elige candidatos legales): plazo y recompensa.
// · Pactos ruinosos: sacrificar población (burócratas y CEOs primero) a cambio de infraestructura o conocimiento.
// · Gran Asamblea de gobernadores cada 25 turnos: el resultado se decide aquí (determinista); DeepSeek pone las palabras.
// Azar propio (semilla + turno + sal).
import { lessMult } from './tecnologia';
import { bagText, canPay, galaxy, gstate, log, mineSys, ownerOf, pay, save, type GRes, type GState } from './estado';
import { ECO, x100 } from './escala';
import { eco, INST, moralOf, network, type InstDef } from './economia';
import { fl, PATROL_NAME, SHIPS, type ShipCls } from './flotas';
import { emp, researchSources } from './empireo';
import { obras } from './obras';
import { lg, piracy, suppression } from './logistica';
import { dip, type Rival } from './diplomacia';
import { talkedToLlama } from './llama';

type Bag = Partial<Record<GRes, number>>;
export type Agenda = 'pan' | 'bienes' | 'moral' | 'ciencia' | 'guerra' | 'templos' | 'defensa' | 'expansion';
export const AGENDA: Record<Agenda, { name: string; sign: string; text: string }> = {
  pan: { name: 'Pan para todos', sign: '🌾', text: 'Que a su mundo no le falten alimentos ni agua.' },
  bienes: { name: 'Bienes para el pueblo', sign: '📦', text: 'Bienes de consumo en abundancia (más de 1.000 en reserva) y que no falten en su mundo.' },
  moral: { name: 'Pan y circo', sign: '🎭', text: 'Moral 2 o más en su sistema (administración, ocio, altares, coliseos).' },
  ciencia: { name: 'Saber prohibido', sign: '🔬', text: 'Una investigación en curso y al menos 6 de conocimiento por turno.' },
  guerra: { name: 'Guerra al tirano', sign: '⚔', text: 'Una victoria naval o una conquista en los últimos 10 turnos.' },
  templos: { name: 'Los dioses miran', sign: '🩸', text: 'Un altar de sacrificios o un coliseo en su sistema.' },
  defensa: { name: 'Muros y cañones', sign: '🛡', text: 'Sin piratería en su sistema y con alguna defensa (batería o naves de batalla).' },
  expansion: { name: 'Más mundos libres', sign: '⚑', text: 'Que tu territorio haya crecido en los últimos 15 turnos.' },
};
export type BudgetKey = InstDef['cat'] | 'flota_civil' | 'flota_militar' | 'tropas';
export const BUDGET_NAME: Record<BudgetKey, string> = {
  poblacion: 'Colonias',
  extraccion: 'Extracción',
  industria: 'Industria',
  ciencia: 'Ciencia',
  logistica: 'Logística',
  moral: 'Moral y ocio',
  flota_civil: 'Flota civil',
  flota_militar: 'Flota militar',
  tropas: 'Tropas',
};
const WAGE = 0.1; // oro por unidad de mano de obra empleada
const UPKEEP_CIVIL = 30;
const UPKEEP_ARMADA = 20; // por punto de Armada
const UPKEEP_TROOP = 20;

export type PactId = 'guillotina' | 'armas' | 'cimientos' | 'ofrenda';
export const PACTS: Record<PactId, { name: string; sign: string; text: string; labor: number; cd: number; prefer: 'burocratas' | 'ceos' }> = {
  guillotina: { name: 'Guillotina para los burócratas', sign: '🪓', text: 'La burocracia sube al cadalso: +60 de conocimiento y +3 de Respeto.', labor: 3 * ECO, cd: 10, prefer: 'burocratas' },
  armas: { name: 'Armas para el obrero', sign: '🔫', text: 'Se expropia a los CEOs y se reparte su arsenal: +3.000 armas y 2 escuadras.', labor: 2 * ECO, cd: 10, prefer: 'ceos' },
  cimientos: {
    name: 'Cimientos de sangre',
    sign: '🧱',
    text: 'Los sacrificados se emparedan en los cimientos: todas las obras en marcha avanzan 2 turnos.',
    labor: 4 * ECO,
    cd: 12,
    prefer: 'burocratas',
  },
  ofrenda: { name: 'Ofrenda a la disformidad', sign: '🌀', text: 'Una hecatombe para los dioses: +1.500 materia oscura y +40 de conocimiento.', labor: 6 * ECO, cd: 15, prefer: 'ceos' },
};

export interface Gov {
  name: string;
  agenda: Agenda;
  loyalty: number; // 0..100
  since: number;
  ok?: boolean; // agenda cumplida el último turno
  rebel?: number; // turno en que el sector se sublevó (sin definir: en paz)
}
export const REBEL_AT = 20; // por debajo, el sector se subleva
export const REBEL_END = 35; // por encima, la rebelión se apaga sola
export const REBEL_MAX = 10; // turnos de rebelión antes de independizarse
export const GRACE = 4; // turnos de gracia de un gobernador recién elegido
export const calmCost = (g: GState): Bag => x100({ oro: 15 + 5 * Object.values(pol(g).gov).filter((v) => v.rebel !== undefined).length });
export const isRebel = (g: GState, sys: string) => pol(g).gov[sys]?.rebel !== undefined;
export interface Demand {
  id: string;
  synd: string;
  kind: 'pago' | 'edificio' | 'pacto' | 'victoria';
  text: string;
  pay?: Bag;
  build?: 'altar' | 'coliseo' | 'fabrica' | 'ocio';
  base?: number; // cuántos había al pedirlo
  until: number;
  reward: number; // mano de obra gratis
}
export interface Mission {
  id: string;
  guild: string;
  kind: 'conquistar' | 'patrulla' | 'golpe' | 'excavar' | 'colonizar' | 'contacto' | 'explorar' | 'convoy';
  target: string; // sistema, patrulla o facción
  title: string;
  text: string;
  until: number;
  reward: Bag;
  base?: number;
  state: 'activa' | 'cumplida' | 'fallida';
}
export interface AssemblyLine {
  sys: string;
  who: string;
  stance: 'leal' | 'díscolo' | 'traidor';
  text: string;
}
export interface PolState {
  respect: number;
  gov: Record<string, Gov>;
  budget: Record<BudgetKey, number>;
  synd: Demand[];
  missions: Mission[];
  starter?: boolean; // encargos de bienvenida ya ofrecidos
  pacts: Partial<Record<PactId, number>>; // último turno usado
  strata: { burocratas: number; ceos: number };
  arsenal: number; // mejores armas de los sindicatos
  assembly: { next: number; last?: { turn: number; lines: AssemblyLine[]; defect: string[]; summary: string; pending?: boolean } };
  prev: { owned: number; lastWin: number; lastGrow: number };
  wins: Record<string, number>; // victorias navales por facción
  upkeep?: { wages: number; civil: number; military: number; troops: number; total: number; paid: number };
  next: number;
  seen?: number; // última asamblea vista por el jugador
}
export function pol(g: GState): PolState {
  const e = g as GState & { pol?: PolState };
  e.pol ??= {
    respect: 50,
    gov: {},
    budget: { poblacion: 100, extraccion: 100, industria: 100, ciencia: 100, logistica: 100, moral: 100, flota_civil: 100, flota_militar: 100, tropas: 100 },
    synd: [],
    missions: [],
    pacts: {},
    strata: { burocratas: 3, ceos: 2 },
    arsenal: 0,
    assembly: { next: 25 },
    prev: { owned: 1, lastWin: -99, lastGrow: -99 },
    wins: {},
    next: 1,
  };
  return e.pol;
}
const hashN = (a: number, s: string) => {
  let h = a >>> 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 2654435761) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
const tr = (g: GState, salt: string) => hashN(g.seed ^ Math.imul(g.turn, 7919), salt);
const pick = <T>(arr: T[], r: number) => arr[Math.floor(r * arr.length) % arr.length];

// ───────── multiplicadores que leen otros módulos ─────────
/** Producción de un edificio según el presupuesto de su categoría (0 % → 50 %, 100 % → 100 %, 150 % → 125 %). */
export const budgetMult = (g: GState, cat: InstDef['cat']) => 0.5 + 0.5 * ((pol(g).budget[cat] ?? 100) / 100);
/** Lo que entregan los gobernadores: más respeto y lealtad, más producción. */
export function govMult(g: GState, sys: string): number {
  const p = pol(g);
  const r = 0.85 + (p.respect / 100) * 0.3;
  const gv = p.gov[sys];
  return r * (gv?.rebel !== undefined ? 0.5 : gv && gv.loyalty < 30 ? 0.8 : 1);
}
/** La flota militar mal pagada suprime menos piratería; los sindicatos dan mejores armas. */
export const militaryMult = (g: GState) => Math.min(1.25, Math.max(0.5, pol(g).budget.flota_militar / 100)) * (1 + 0.1 * pol(g).arsenal);
export const civilMult = (g: GState) => 0.5 + 0.5 * Math.min(1.5, pol(g).budget.flota_civil / 100);

// ───────── nombres ─────────
const NOMBRES = [
  'Mara',
  'Ottokar',
  'Ilse',
  'Durán',
  'Zelia',
  'Tobías',
  'Nadja',
  'Bruno',
  'Vesna',
  'Hakon',
  'Lucía',
  'Emeric',
  'Saskia',
  'Iker',
  'Odile',
  'Ramiro',
  'Kassia',
  'Néstor',
  'Yara',
  'Fermín',
];
const APELLIDOS = ['Kessel', 'Vhane', 'Óxido', 'Brasa', 'Durruti-9', 'Morrow', 'Ceniza', 'Ferro', 'Sal', 'Grieta', 'Hollín', 'Vex', 'Aldaba', 'Quemada', 'Rastro', 'Turba', 'Yunque', 'Escoria'];
const SINDICATOS = ['Sindicato de la Llama Hambrienta', 'Hermandad del Engranaje Roto', 'Gremio de los Ocho Dolores', 'Colectivo Sangre y Pan', 'Comuna de los Ojos Cosidos'];
const GREMIOS = ['Gremio de Saqueadores del Vacío', 'Logia de Cartógrafos Herejes', 'Cofradía de la Pólvora Negra', 'Liga de Contrabandistas de Sal', 'Hermandad de Arqueólogos Malditos'];
const govName = (g: GState, sys: string, n: number) => `${pick(NOMBRES, hashN(g.seed, `gn${sys}${n}`))} ${pick(APELLIDOS, hashN(g.seed, `ga${sys}${n}`))}`;
const hasColony = (g: GState, sys: string) => Object.entries(eco(g).inst).some(([k, l]) => k.startsWith(`${sys}:`) && l.some((i) => i.k === 'colonia'));
const instCount = (g: GState, k: string, sys?: string) =>
  Object.entries(eco(g).inst)
    .filter(([key]) => !sys || key.startsWith(`${sys}:`))
    .reduce((a, [, l]) => a + l.filter((i) => i.k === k).length, 0);

function elect(g: GState, sys: string, notes: string[], n = 0) {
  const agendas = Object.keys(AGENDA) as Agenda[];
  const gv: Gov = { name: govName(g, sys, n + g.turn), agenda: pick(agendas, hashN(g.seed, `ag${sys}${g.turn}${n}`)), loyalty: 55, since: g.turn };
  pol(g).gov[sys] = gv;
  if (g.turn > 1)
    notes.push(
      `🗳 La asamblea de ${galaxy(g).byId[sys].name} elige gobernador a ${gv.name}. Su agenda: ${AGENDA[gv.agenda].sign} «${AGENDA[gv.agenda].name}» — ${AGENDA[gv.agenda].text} Si la cumples, su lealtad sube cada turno (la ves en 📜 Misiones).`,
    );
}

/** Aplacar una rebelión con oro: +15 de lealtad. */
export function calmRebel(sys: string): string | null {
  const g = gstate();
  if (!g) return 'No hay cruzada.';
  const gv = pol(g).gov[sys];
  if (!gv) return 'No hay gobernador.';
  const c = calmCost(g);
  if (!canPay(g, c)) return `Necesitas ${bagText(c)}.`;
  pay(g, c);
  gv.loyalty = Math.min(100, gv.loyalty + 15);
  if (gv.rebel !== undefined && gv.loyalty >= REBEL_AT) gv.rebel = undefined;
  save();
  return null;
}
/** Reprimir con una escuadra: la rebelión acaba ya (+10 de lealtad por miedo), pero el Rey pierde 3 de Respeto. */
export function crushRebel(sys: string): string | null {
  const g = gstate();
  if (!g) return 'No hay cruzada.';
  const gv = pol(g).gov[sys];
  if (!gv || gv.rebel === undefined) return 'No hay rebelión.';
  if (fl(g).troops < 1) return 'Necesitas una escuadra libre en Roca Negra.';
  fl(g).troops -= 1;
  gv.loyalty = Math.min(100, Math.max(gv.loyalty + 10, REBEL_AT));
  gv.rebel = undefined;
  pol(g).respect = Math.max(0, pol(g).respect - 3);
  save();
  return null;
}

/** ¿Cumple el mundo la agenda de su gobernador? */
export function agendaMet(g: GState, sys: string, a: Agenda): boolean {
  const L = lg(g);
  const short = L.short[sys] ?? [];
  const p = pol(g);
  switch (a) {
    case 'pan':
      return !short.includes('alimentos') && !short.includes('agua');
    case 'bienes':
      return !short.includes('bienes') && (g.res.bienes ?? 0) >= 1000;
    case 'moral':
      return moralOf(g, sys) * (p.budget.moral / 100) >= 2;
    case 'ciencia':
      return !!emp(g).goal && researchSources(g).total >= 6;
    case 'guerra':
      return g.turn - p.prev.lastWin <= 10;
    case 'templos':
      return instCount(g, 'altar', sys) + instCount(g, 'coliseo', sys) > 0;
    case 'defensa':
      return (g.turn < 4 || piracy(g, sys) === 0) && ((obras(g).sys[sys]?.bateria ?? 0) > 0 || suppression(g, sys) > 0);
    case 'expansion':
      return g.turn - p.prev.lastGrow <= 15;
  }
}

// ───────── acciones del jugador ─────────
export function setBudget(k: BudgetKey, v: number) {
  const g = gstate();
  if (!g) return;
  pol(g).budget[k] = Math.max(0, Math.min(150, Math.round(v / 10) * 10));
  save();
}
export function upkeepOf(g: GState) {
  const p = pol(g);
  let wages = 0;
  for (const list of Object.values(eco(g).inst)) for (const i of list) wages += INST[i.k].labor * i.lvl * WAGE * (p.budget[INST[i.k].cat] / 100);
  let civil = 0;
  let military = 0;
  let troops = fl(g).troops;
  for (const f of fl(g).fleets) {
    troops += f.troops;
    for (const [c, n] of Object.entries(f.ships)) {
      const d = SHIPS[c as ShipCls];
      if (d.armada) military += d.armada * UPKEEP_ARMADA * (n ?? 0);
      else civil += UPKEEP_CIVIL * (n ?? 0);
    }
  }
  civil *= p.budget.flota_civil / 100;
  military *= p.budget.flota_militar / 100;
  const tr_ = troops * UPKEEP_TROOP * (p.budget.tropas / 100);
  const r = (n: number) => Math.round(n);
  const k = lessMult(g, 'mantenimiento'); // tecnologías y políticas de gobierno abaratan la administración
  return { wages: r(wages * k), civil: r(civil * k), military: r(military * k), troops: r(tr_ * k), total: r((wages + civil + military + tr_) * k) };
}
export function pactBlock(g: GState, id: PactId): string | null {
  const last = pol(g).pacts[id];
  if (last !== undefined && g.turn - last < PACTS[id].cd) return `Los dioses aún digieren el último: faltan ${PACTS[id].cd - (g.turn - last)} turnos.`;
  if (eco(g).labor < PACTS[id].labor) return `Hacen falta ${PACTS[id].labor.toLocaleString('es-ES')} almas (mano de obra libre).`;
  return null;
}
export function pact(id: PactId): string {
  const g = gstate();
  if (!g) return 'No hay cruzada.';
  const why = pactBlock(g, id);
  if (why) return why;
  const p = pol(g);
  const P = PACTS[id];
  let who = '';
  const other_ = P.prefer === 'burocratas' ? 'ceos' : 'burocratas';
  if (p.strata[P.prefer] > 0) ((p.strata[P.prefer] -= 1), (who = P.prefer === 'burocratas' ? 'burócratas' : 'CEOs'));
  else if (p.strata[other_] > 0) ((p.strata[other_] -= 1), (who = other_ === 'burocratas' ? 'burócratas' : 'CEOs'));
  else {
    who = 'obreros';
    p.respect = Math.max(0, p.respect - 4);
    for (const s of mineSys(g)) if (hasColony(g, s.id)) lg(g).unrest[s.id] = (lg(g).unrest[s.id] ?? 0) + 1;
  }
  eco(g).labor -= P.labor;
  p.pacts[id] = g.turn;
  const research = (n: number) => {
    const e = emp(g);
    if (e.goal) e.prog = (e.prog ?? 0) + n;
    else e.research += n;
  };
  if (id === 'guillotina') (research(60), (p.respect = Math.min(100, p.respect + 3)));
  if (id === 'armas') ((g.res.armas = (g.res.armas ?? 0) + 3000), (fl(g).troops += 2));
  if (id === 'cimientos') {
    for (const j of eco(g).queue ?? []) j.left = Math.max(1, j.left - 2);
    for (const w of lg(g).works) w.left = Math.max(1, w.left - 2);
    for (const y of Object.values(fl(g).yards)) for (const b of y.queue) b.left = Math.max(1, b.left - 2);
  }
  if (id === 'ofrenda') ((g.res.materia = (g.res.materia ?? 0) + 1500), research(40));
  const msg = `${P.sign} ${P.name}: se sacrifica a ${who === 'obreros' ? 'obreros (¡no quedaban burócratas ni CEOs!: la gente se indigna)' : `los ${who}`}. ${P.text}`;
  log(g, 'sistema', msg);
  save();
  return msg;
}
export function payDemand(id: string): string | null {
  const g = gstate();
  if (!g) return 'No hay cruzada.';
  const d = pol(g).synd.find((x) => x.id === id);
  if (!d || d.kind !== 'pago' || !d.pay) return 'Esa exigencia ya no está.';
  if (!canPay(g, d.pay)) return `Necesitas ${bagText(d.pay)}.`;
  pay(g, d.pay);
  fulfil(g, d, []);
  save();
  return null;
}
function fulfil(g: GState, d: Demand, notes: string[]) {
  const p = pol(g);
  p.synd = p.synd.filter((x) => x !== d);
  eco(g).labor += d.reward;
  p.arsenal = Math.min(5, p.arsenal + 1);
  g.res.armas = (g.res.armas ?? 0) + 1000;
  p.respect = Math.min(100, p.respect + 2);
  const t = `⛓ ${d.synd} cumple su palabra: +${d.reward.toLocaleString('es-ES')} de mano de obra libre y armas mejores (arsenal ${p.arsenal}).`;
  notes.push(t);
  log(g, 'sistema', t);
}

// ───────── generación de exigencias y misiones ─────────
function newDemand(g: GState): Demand | null {
  const p = pol(g);
  const r = tr(g, 'synd');
  const synd = pick(SINDICATOS, tr(g, 'syndn'));
  const id = `d${p.next++}`;
  const reward = (3 + Math.floor(tr(g, 'syndr') * 4)) * ECO;
  if (r < 0.35) {
    const k = pick(['ceramita', 'oro', 'alimentos', 'bienes'] as GRes[], tr(g, 'syndk'));
    const n = Math.max(500, Math.round(((g.res[k] ?? 0) * 0.3) / 100) * 100);
    return { id, synd, kind: 'pago', text: `Exige ${n.toLocaleString('es-ES')} de ${k} para «la caja de resistencia».`, pay: { [k]: n }, until: g.turn + 6, reward };
  }
  if (r < 0.7) {
    const b = pick(['altar', 'coliseo', 'fabrica', 'ocio'] as const, tr(g, 'syndb'));
    return { id, synd, kind: 'edificio', text: `Exige que levantes un ${INST[b].name.toLowerCase()} en cualquiera de tus mundos.`, build: b, base: instCount(g, b), until: g.turn + 8, reward };
  }
  if (r < 0.85)
    return {
      id,
      synd,
      kind: 'pacto',
      text: 'Exige un pacto ruinoso: que corra la sangre de los poderosos.',
      base: Object.keys(p.pacts).length + Object.values(p.pacts).reduce((a, v) => a + (v ?? 0), 0),
      until: g.turn + 8,
      reward,
    };
  return { id, synd, kind: 'victoria', text: 'Exige una victoria naval: que el vacío tiemble.', base: p.prev.lastWin, until: g.turn + 10, reward };
}
interface Cand {
  kind: Mission['kind'];
  target: string;
  label: string;
}
function missionCands(g: GState): Cand[] {
  const gal = galaxy(g);
  const out: Cand[] = [];
  const mine = new Set(mineSys(g).map((s) => s.id));
  const near = new Set<string>();
  for (const id of mine) for (const l of gal.adj[id]) near.add(l.a === id ? l.b : l.a);
  for (const id of near) {
    const o = ownerOf(g, id);
    if (o === 'imperio' || o === 'tau' || o === 'orkos') {
      const forge = gal.byId[id].bodies.some((b) => b.type === 'forja');
      out.push({ kind: 'conquistar', target: id, label: `${forge ? 'Asalta el mundo forja' : 'Conquista'} ${gal.byId[id].name} (${o})` });
    }
  }
  const vis = g.explored;
  for (const p of fl(g).patrols)
    if (vis.includes(p.at) && p.fac !== 'anarquia' && p.fac !== 'llama')
      out.push({ kind: 'patrulla', target: p.id, label: `Destruye ${PATROL_NAME[p.fac]} (fuerza ${p.str}) en ${gal.byId[p.at].name}` });
  for (const f of ['imperio', 'tau', 'orkos']) out.push({ kind: 'golpe', target: f, label: `Golpea a la flota personal del líder ${f}: gana una batalla naval contra ellos` });
  const L = lg(g);
  for (const id of L.found) if (L.sites[id]?.kind === 'ruinas' && !L.sites[id]?.done) out.push({ kind: 'excavar', target: id, label: `Excava las ruinas de ${gal.byId[id].name}` });
  out.push({ kind: 'colonizar', target: '', label: 'Funda un mundo libre más' });
  return out.slice(0, 14);
}
function missionDone(g: GState, m: Mission): boolean {
  const p = pol(g);
  switch (m.kind) {
    case 'conquistar':
      return ownerOf(g, m.target) === 'anarquia';
    case 'patrulla':
      return !fl(g).patrols.some((x) => x.id === m.target);
    case 'golpe':
      return (p.wins[m.target] ?? 0) > (m.base ?? 0);
    case 'excavar':
      return !!lg(g).sites[m.target]?.done;
    case 'colonizar':
      return mineSys(g).length > (m.base ?? 0);
    case 'contacto':
      return m.target === 'llama' ? talkedToLlama(g) : !!dip(g).rel[m.target as Rival]?.contact;
    case 'explorar':
      return g.explored.length >= (m.base ?? 0) + 3;
    case 'convoy':
      return fl(g).fleets.some((f) => !!f.convoy);
  }
}
function newMission(g: GState, c: Cand): Mission {
  const p = pol(g);
  const k = c.kind === 'conquistar' ? 3 : c.kind === 'golpe' || c.kind === 'patrulla' ? 2 : 1.5;
  const rk = pick(['oro', 'adamantium', 'diamantes', 'armas'] as GRes[], tr(g, `mr${c.target}`));
  const reward = x100({ [rk]: Math.round((rk === 'diamantes' ? 6 : rk === 'adamantium' ? 10 : 25) * k) });
  return {
    id: `m${p.next++}`,
    guild: pick(GREMIOS, tr(g, `mg${c.target}`)),
    kind: c.kind,
    target: c.target,
    title: c.label,
    text: 'El gremio paga bien y no hace preguntas.',
    until: g.turn + (c.kind === 'conquistar' ? 20 : 14),
    reward,
    base: c.kind === 'golpe' ? (p.wins[c.target] ?? 0) : c.kind === 'colonizar' ? mineSys(g).length : undefined,
    state: 'activa',
  };
}

/** Encargos de bienvenida: los gremios pagan en oro por los primeros pasos del Rey (al empezar, o en partidas jóvenes). */
export function seedStarters(g: GState, notes: string[] = []) {
  const p = pol(g);
  if (!p.starter && g.turn <= 10) {
    p.starter = true;
    const W = (guild: number, kind: Mission['kind'], target: string, title: string, text: string, oro: number, base?: number): Mission => ({
      id: `m${p.next++}`,
      guild: GREMIOS[guild],
      kind,
      target,
      title,
      text,
      until: g.turn + 30,
      reward: x100({ oro }),
      base,
      state: 'activa',
    });
    const starters = [
      W(3, 'contacto', 'llama', 'Habla con la Señora de la Pira (📡 Comunicador)', 'Los contrabandistas quieren saber si la alianza con la Llama Negra es firme. Abre el canal y háblale.', 10),
      W(0, 'contacto', 'orkos', 'Establece contacto con los orkos', 'Los saqueadores quieren venderles chatarra a los pielesverdes. Explora uno de sus sistemas para abrir canal.', 20),
      W(1, 'explorar', '', 'Explora tres sistemas más', 'Los cartógrafos pagan por cada estrella nueva en sus mapas. Lanza sondas o mueve flotas.', 15, g.explored.length),
      W(3, 'convoy', '', 'Monta tu primer convoy', 'Sin rutas de suministro no hay comercio. Ordena a un carguero un convoy entre dos mundos.', 15),
      W(2, 'colonizar', '', 'Funda un segundo mundo libre', 'La Cofradía necesita otro puerto. Coloniza un sistema libre con una nave colonia.', 25, mineSys(g).length),
    ];
    p.missions.push(...starters);
    notes.push(`📜 Los gremios te ofrecen ${starters.length} encargos de bienvenida pagados en oro: míralos en ⚖ Gobierno → Misiones.`);
  }
}

// ───────── fin de turno ─────────
export function politicsTurn(g: GState, turnNotes: string[]): string[] {
  const notes: string[] = [];
  const p = pol(g);
  const gal = galaxy(g);
  const name = (id: string) => gal.byId[id].name;
  // hechos del turno: victorias, derrotas, territorio
  for (const n of turnNotes) {
    if (n.startsWith('⚓ Victoria naval')) {
      p.respect = Math.min(100, p.respect + 2);
      p.prev.lastWin = g.turn;
      for (const [fac, nm] of Object.entries(PATROL_NAME)) if (nm && n.includes(nm)) p.wins[fac] = (p.wins[fac] ?? 0) + 1;
    }
    if (n.startsWith('💀 Derrota naval')) p.respect = Math.max(0, p.respect - 2);
    if (n.startsWith('✝ La flota')) p.respect = Math.max(0, p.respect - 3);
  }
  const owned = mineSys(g).length;
  if (owned > p.prev.owned)
    ((p.respect = Math.min(100, p.respect + 3 * (owned - p.prev.owned))),
      (p.prev.lastGrow = g.turn),
      (p.prev.lastWin = Math.max(p.prev.lastWin, g.log.some((l) => l.turn >= g.turn - 1 && l.text.startsWith('⚑ Asalto victorioso')) ? g.turn : -99)));
  if (owned < p.prev.owned) p.respect = Math.max(0, p.respect - 5 * (p.prev.owned - owned));
  p.prev.owned = owned;
  // gobernadores: elecciones, agendas, lealtad
  for (const s of mineSys(g)) if (hasColony(g, s.id) && !p.gov[s.id]) elect(g, s.id, notes);
  for (const sys of Object.keys(p.gov)) if (ownerOf(g, sys) !== 'anarquia' || !hasColony(g, sys)) delete p.gov[sys];
  // presupuesto: el oro paga sueldos, flotas y tropas
  const up = upkeepOf(g);
  const paid = Math.min(up.total, Math.max(0, g.res.oro ?? 0));
  g.res.oro = (g.res.oro ?? 0) - paid;
  const wasBroke = !!p.upkeep && p.upkeep.paid < p.upkeep.total;
  p.upkeep = { ...up, paid };
  const broke = paid < up.total;
  if (broke) {
    if (!wasBroke || g.turn % 5 === 0) notes.push(`🪙 No hay oro para pagar sueldos y mantenimiento (faltan ${(up.total - paid).toLocaleString('es-ES')}): los gobernadores y las tropas murmuran.`);
    p.respect = Math.max(0, p.respect - 1);
  }
  let met = 0;
  for (const [sys, gv] of Object.entries(p.gov)) {
    const was = gv.ok;
    gv.ok = agendaMet(g, sys, gv.agenda);
    if (gv.ok) met++;
    const cut = (p.budget.poblacion < 70 ? 1 : 0) + (p.budget.moral < 70 ? 1 : 0);
    // agenda incumplida: −1 por turno (nada en los primeros turnos del gobernador); cumplida: +2
    const grace = g.turn - gv.since < GRACE;
    gv.loyalty = Math.max(0, Math.min(100, gv.loyalty + (gv.ok ? 2 : grace ? 0 : -1) + (p.respect >= 60 ? 1 : p.respect < 30 ? -1 : 0) - (broke ? 2 : 0) - (grace ? 0 : cut)));
    // rebeliones
    const nm = galaxy(g).byId[sys].name;
    if (gv.rebel === undefined && gv.loyalty < REBEL_AT) {
      gv.rebel = g.turn;
      notes.push(
        `🔥 REBELIÓN en ${nm}: el gobernador ${gv.name} (lealtad ${gv.loyalty}) se subleva. El sector produce la mitad y no construye. Aplácalo con oro o reprímelo con tropas (ficha del sistema), o cumple su agenda. En ${REBEL_MAX} turnos se independizará.`,
      );
    } else if (gv.rebel !== undefined && gv.loyalty >= REBEL_END) {
      gv.rebel = undefined;
      notes.push(`🕊 La rebelión de ${nm} se apaga: ${gv.name} vuelve a obedecer (lealtad ${gv.loyalty}).`);
    } else if (gv.rebel !== undefined) {
      const t = g.turn - gv.rebel;
      if (t >= REBEL_MAX) {
        g.owner[sys] = 'libre';
        delete p.gov[sys];
        p.respect = Math.max(0, p.respect - 5);
        notes.push(`⛓ ${nm} se declara independiente tras ${t} turnos de rebelión: pierdes el sector (−5 de Respeto).`);
        log(g, 'sistema', `⛓ ${nm} se independiza.`);
        continue;
      }
      if (t === Math.floor(REBEL_MAX / 2)) notes.push(`🔥 ${nm} lleva ${t} turnos sublevado: en ${REBEL_MAX - t} más se independizará.`);
    }
    // avisar solo cuando cambia (y no en el primer turno del gobernador)
    if (was !== undefined && was !== gv.ok) {
      const A = AGENDA[gv.agenda];
      notes.push(
        gv.ok
          ? `🏛 ${galaxy(g).byId[sys].name}: el gobernador ${gv.name} ve cumplida su agenda ${A.sign} «${A.name}». Su lealtad sube cada turno (${gv.loyalty}).`
          : `🏛 ${galaxy(g).byId[sys].name}: la agenda de ${gv.name}, ${A.sign} «${A.name}», ha dejado de cumplirse y su lealtad baja cada turno (${gv.loyalty}). Necesita: ${A.text}`,
      );
    }
  }
  const govs = Object.values(p.gov);
  if (govs.length && g.turn % 5 === 0) p.respect = Math.max(0, Math.min(100, p.respect + (met / govs.length >= 0.6 ? 1 : met / govs.length < 0.3 ? -1 : 0)));
  // deserción: sin respeto ni lealtad, se van tropas y gente
  const avgLoy = govs.length ? govs.reduce((a, x) => a + x.loyalty, 0) / govs.length : 60;
  if ((p.respect < 25 || avgLoy < 30 || (broke && up.troops > 0)) && tr(g, 'desert') < 0.35) {
    const troops = fl(g).troops > 0 ? 1 : 0;
    fl(g).troops -= troops;
    eco(g).labor = Math.max(0, eco(g).labor - ECO);
    notes.push(`🏃 Deserciones: ${troops ? 'una escuadra abandona Roca Negra y ' : ''}parte de la gente se marcha. Sin respeto al Rey, nadie se queda.`);
  }
  // los poderosos vuelven a medrar: cada 20 turnos, más burócratas y CEOs que sacrificar
  if (g.turn % 20 === 0) ((p.strata.burocratas += 1 + Math.floor(owned / 4)), (p.strata.ceos += Math.floor(owned / 3)));
  // sindicatos del Caos
  for (const d of [...p.synd]) {
    const done =
      d.kind === 'edificio'
        ? instCount(g, d.build!) > (d.base ?? 0)
        : d.kind === 'pacto'
          ? Object.keys(p.pacts).length + Object.values(p.pacts).reduce((a, v) => a + (v ?? 0), 0) > (d.base ?? 0)
          : d.kind === 'victoria'
            ? p.prev.lastWin > (d.base ?? -99)
            : false;
    if (done) fulfil(g, d, notes);
    else if (g.turn > d.until) {
      p.synd = p.synd.filter((x) => x !== d);
      p.respect = Math.max(0, p.respect - 2);
      notes.push(`⛓ ${d.synd} rompe contigo: no cumpliste su exigencia (−2 de Respeto).`);
    }
  }
  if (g.turn >= 6 && g.turn % 8 === 6 && p.synd.length < 2) {
    const d = newDemand(g);
    if (d) (p.synd.push(d), notes.push(`⛓ ${d.synd}: ${d.text} Plazo: ${d.until - g.turn} turnos. Recompensa: gente y armas.`));
  }
  // misiones de gremio
  for (const m of p.missions.filter((x) => x.state === 'activa')) {
    if (missionDone(g, m)) {
      m.state = 'cumplida';
      for (const [k, v] of Object.entries(m.reward)) g.res[k as GRes] = (g.res[k as GRes] ?? 0) + (v ?? 0);
      p.respect = Math.min(100, p.respect + 3);
      notes.push(`📜 Misión cumplida para ${m.guild}: «${m.title}». Recompensa: ${bagText(m.reward)} y +3 de Respeto.`);
    } else if (g.turn > m.until) {
      m.state = 'fallida';
      p.respect = Math.max(0, p.respect - 1);
      notes.push(`📜 Plazo vencido: ${m.guild} da por perdida «${m.title}».`);
    }
  }
  p.missions = p.missions.filter((m) => m.state === 'activa' || g.turn - m.until < 10);
  seedStarters(g, notes);
  if (g.turn >= 3 && g.turn % 10 === 3 && p.missions.filter((m) => m.state === 'activa').length < 2) {
    const cands = missionCands(g);
    if (cands.length) {
      const m = newMission(g, pick(cands, tr(g, 'mis')));
      p.missions.push(m);
      notes.push(`📜 ${m.guild} ofrece un encargo: «${m.title}». Plazo: ${m.until - g.turn} turnos.`);
      void writeMission(m.id, cands);
    }
  }
  // Gran Asamblea cada 25 turnos
  if (g.turn >= p.assembly.next) {
    p.assembly.next = g.turn + 25;
    notes.push(...grandAssembly(g));
  }
  return notes;
}

/** El resultado de la Gran Asamblea: leales, díscolos y traidores (los traidores se pasan al Imperio con su mundo). */
function grandAssembly(g: GState): string[] {
  const notes: string[] = [];
  const p = pol(g);
  const gal = galaxy(g);
  const lines: AssemblyLine[] = [];
  const defect: string[] = [];
  for (const [sys, gv] of Object.entries(p.gov)) {
    const stance: AssemblyLine['stance'] = gv.loyalty >= 55 ? 'leal' : gv.loyalty < 20 && p.respect < 45 && sys !== gal.home ? 'traidor' : 'díscolo';
    lines.push({ sys, who: gv.name, stance, text: fallbackLine(gv, gal.byId[sys].name, stance) });
    if (stance === 'traidor') defect.push(sys);
    if (stance === 'leal') eco(g).labor += ECO; // los leales mandan voluntarios
  }
  for (const sys of defect) {
    g.owner[sys] = 'imperio';
    delete p.gov[sys];
    notes.push(`🦅 TRAICIÓN: el gobernador de ${gal.byId[sys].name} se pasa al Imperio con su mundo.`);
    log(g, 'sistema', `🦅 ${gal.byId[sys].name} deserta al Imperio en la Gran Asamblea.`);
  }
  const leal = lines.filter((l) => l.stance === 'leal').length;
  p.respect = Math.max(0, Math.min(100, p.respect + (leal * 2 >= lines.length ? 3 : -3)));
  const summary = lines.length
    ? `${leal} de ${lines.length} gobernadores juran lealtad al Rey${defect.length ? `; ${defect.length} se pasan al Imperio` : ''}.`
    : 'La Gran Asamblea se reúne… y solo está el Rey. Funda colonias para que haya gobernadores.';
  p.assembly.last = { turn: g.turn, lines, defect, summary, pending: lines.length > 0 };
  notes.push(`🏛 GRAN ASAMBLEA DE GOBERNADORES: ${summary} Ábrela en ⚖ Gobierno.`);
  return notes;
}
function fallbackLine(gv: Gov, world: string, stance: AssemblyLine['stance']): string {
  const a = AGENDA[gv.agenda].name.toLowerCase();
  if (stance === 'leal') return `${world} está con el Rey. Pedimos solo una cosa: ${a}. Y la tenemos.`;
  if (stance === 'traidor') return `${world} no seguirá a un rey que no cumple. Mejor el águila que el hambre.`;
  return `${world} obedece, de momento. Prometiste ${a} y seguimos esperando.`;
}

// ───────── DeepSeek: palabras para la asamblea y los encargos ─────────
async function ask(system: string, user: unknown, max = 600): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system, user: JSON.stringify(user), max }),
      signal: AbortSignal.timeout(45000),
    });
    const d = (await r.json()) as { content?: string };
    return r.ok && d.content ? (JSON.parse(d.content) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
const clip = (v: unknown, n: number) => String(v ?? '').slice(0, n);
async function writeMission(id: string, cands: Cand[]) {
  const g0 = gstate();
  const m0 = g0 && pol(g0).missions.find((x) => x.id === id);
  if (!m0) return;
  const r = await ask(
    'Eres el narrador de un juego de estrategia grimdark (Warhammer 40k, facción anarquista del Caos, el jugador es "el Rey Anarquista"). Escribe en español un encargo breve de un gremio. Responde SOLO JSON: {"titulo": string (máx 70 car.), "texto": string (máx 300 car., voz del gremio, cínica y vívida)}.',
    { gremio: m0.guild, encargo: m0.title, plazo_turnos: m0.until - g0.turn, recompensa: bagText(m0.reward), otras_opciones_que_no_eligio: cands.slice(0, 4).map((c) => c.label) },
    300,
  );
  const g = gstate();
  const m = g && pol(g).missions.find((x) => x.id === id);
  if (!m || !r) return;
  m.title = clip(r.titulo, 80) || m.title;
  m.text = clip(r.texto, 400) || m.text;
  save();
}
/** DeepSeek pone voz a los gobernadores de la última Gran Asamblea (el resultado ya está decidido). */
let writing = false;
export async function writeAssembly(): Promise<boolean> {
  if (writing) return false;
  writing = true;
  try {
    return await writeAssembly_();
  } finally {
    writing = false;
  }
}
async function writeAssembly_(): Promise<boolean> {
  const g0 = gstate();
  const a0 = g0 && pol(g0).assembly.last;
  if (!g0 || !a0?.pending) return false;
  const p0 = pol(g0);
  const r = await ask(
    'Eres el narrador de la Gran Asamblea de gobernadores de un imperio anarquista del Caos (Warhammer 40k grimdark). El Rey Anarquista preside. Cada gobernador habla UNA vez (máx 220 car.), en español, en primera persona, según su postura (leal: jura lealtad y pide algo; díscolo: reprocha y amenaza veladamente; traidor: anuncia que se pasa al Imperio y escupe en el suelo). Menciona su mundo y su agenda. Añade un resumen de cronista (máx 300 car.). Responde SOLO JSON: {"discursos": [{"sistema": id, "texto": string}], "resumen": string}.',
    {
      respeto_al_rey: p0.respect,
      turno: g0.turn,
      gobernadores: a0.lines.map((l) => ({
        sistema: l.sys,
        nombre: l.who,
        mundo: galaxy(g0).byId[l.sys].name,
        postura: l.stance,
        agenda: AGENDA[p0.gov[l.sys]?.agenda ?? 'pan'].name,
        lealtad: p0.gov[l.sys]?.loyalty ?? 0,
      })),
    },
    900,
  );
  const g = gstate();
  const a = g && pol(g).assembly.last;
  if (!g || !a || a.turn !== a0.turn) return false;
  a.pending = false;
  if (r && Array.isArray(r.discursos))
    for (const d of r.discursos as Record<string, unknown>[]) {
      const l = a.lines.find((x) => x.sys === d.sistema);
      if (l && d.texto) l.text = clip(d.texto, 260);
    }
  if (r?.resumen) a.summary = `${a.summary} ${clip(r.resumen, 320)}`;
  save();
  return true;
}
/** Para Circe, la Cogitadora y los mandos enemigos. */
export function politicsSnapshot(g: GState) {
  const p = pol(g);
  return {
    respeto_al_rey: p.respect,
    gobernadores: Object.entries(p.gov).map(([id, gv]) => ({ mundo: galaxy(g).byId[id].name, nombre: gv.name, agenda: AGENDA[gv.agenda].name, lealtad: gv.loyalty, cumplida: !!gv.ok })),
    presupuesto: p.budget,
    mantenimiento: p.upkeep,
    sindicatos: p.synd.map((d) => ({ quien: d.synd, exige: d.text, plazo: d.until - g.turn })),
    misiones: p.missions.filter((m) => m.state === 'activa').map((m) => ({ gremio: m.guild, encargo: m.title, plazo: m.until - g.turn })),
    proxima_gran_asamblea: p.assembly.next - g.turn,
    red: network(g).size,
  };
}
