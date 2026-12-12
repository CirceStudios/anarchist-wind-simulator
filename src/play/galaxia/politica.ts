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
import { getLang, L } from '../../i18n';
import { lessMult, unlocked } from './tecnologia';
import { bagText, canPay, FAC_NAME, galaxy, GRES_INFO, gstate, log, mineSys, ownerOf, pay, save, type GRes, type GState } from './estado';
import { ECO, x100 } from './escala';
import { buildersAt, eco, finishJobs, INST, jobHelpers, moralOf, network, type InstDef } from './economia';
import { fl, launchReady, PATROL_NAME, SHIPS, type ShipCls } from './flotas';
import { emp, researchSources } from './empireo';
import { obras } from './obras';
import { finishWork, lg, piracy, suppression } from './logistica';
import { dip, type Rival } from './diplomacia';
import { talkedToLlama } from './llama';

type Bag = Partial<Record<GRes, number>>;
export type Agenda = 'pan' | 'bienes' | 'moral' | 'ciencia' | 'guerra' | 'templos' | 'defensa' | 'expansion';
const agDef = (nEs: string, nEn: string, sign: string, tEs: string, tEn: string) => ({
  get name() {
    return L(nEs, nEn);
  },
  sign,
  get text() {
    return L(tEs, tEn);
  },
});
export const AGENDA: Record<Agenda, { name: string; sign: string; text: string }> = {
  pan: agDef('Pan para todos', 'Bread for All', '🌾', 'Que a su mundo no le falten alimentos ni agua.', 'Keep their world supplied with food and water.'),
  bienes: agDef('Bienes para el pueblo', 'Goods for the People', '📦', 'Bienes de consumo en abundancia (más de 1.000 en reserva) y que no falten en su mundo.', 'Abundant consumer goods (over 1,000 in stock) and none missing on their world.'),
  moral: agDef('Pan y circo', 'Bread and Circuses', '🎭', 'Moral 2 o más en su sistema (administración, ocio, altares, coliseos).', 'Morale 2 or higher in their system (admin, leisure, altars, coliseums).'),
  ciencia: agDef('Saber prohibido', 'Forbidden Lore', '🔬', 'Una investigación en curso y al menos 6 de conocimiento por turno.', 'Active research and at least 6 knowledge per turn.'),
  guerra: agDef('Guerra al tirano', 'War on the Tyrant', '⚔', 'Una victoria naval o una conquista en los últimos 10 turnos.', 'A naval victory or conquest in the last 10 turns.'),
  templos: agDef('Los dioses miran', 'The Gods Watch', '🩸', 'Un altar de sacrificios o un coliseo en su sistema.', 'A sacrificial altar or coliseum in their system.'),
  defensa: agDef('Muros y cañones', 'Walls and Cannons', '🛡', 'Sin piratería en su sistema y con alguna defensa (batería o naves de batalla).', 'No piracy in their system and some defense (battery or warships).'),
  expansion: agDef('Más mundos libres', 'More Free Worlds', '⚑', 'Que tu territorio haya crecido en los últimos 15 turnos.', 'Your territory has grown in the last 15 turns.'),
};
export type BudgetKey = InstDef['cat'] | 'flota_civil' | 'flota_militar' | 'tropas';
export const BUDGET_NAME: Record<BudgetKey, string> = {
  get poblacion() {
    return L('Colonias', 'Colonies');
  },
  get extraccion() {
    return L('Extracción', 'Extraction');
  },
  get industria() {
    return L('Industria', 'Industry');
  },
  get ciencia() {
    return L('Ciencia', 'Science');
  },
  get logistica() {
    return L('Logística', 'Logistics');
  },
  get moral() {
    return L('Moral y ocio', 'Morale & Leisure');
  },
  get flota_civil() {
    return L('Flota civil', 'Civil Fleet');
  },
  get flota_militar() {
    return L('Flota militar', 'War Fleet');
  },
  get tropas() {
    return L('Tropas', 'Troops');
  },
};
const WAGE = 0.1; // oro por unidad de mano de obra empleada
const UPKEEP_CIVIL = 30;
const UPKEEP_ARMADA = 20; // por punto de Armada
const UPKEEP_TROOP = 20;

export type PactId = 'guillotina' | 'armas' | 'cimientos' | 'ofrenda';
const pactDef = (nEs: string, nEn: string, sign: string, tEs: string, tEn: string, labor: number, cd: number, prefer: 'burocratas' | 'ceos') => ({
  get name() {
    return L(nEs, nEn);
  },
  sign,
  get text() {
    return L(tEs, tEn);
  },
  labor,
  cd,
  prefer,
});
export const PACTS: Record<PactId, { name: string; sign: string; text: string; labor: number; cd: number; prefer: 'burocratas' | 'ceos' }> = {
  guillotina: pactDef('Guillotina para los burócratas', 'Guillotine for Bureaucrats', '🪓', 'La burocracia sube al cadalso: +60 de conocimiento y +3 de Respeto.', 'Send the bureaucracy to the scaffold: +60 knowledge and +3 Respect.', 3 * ECO, 10, 'burocratas'),
  armas: pactDef('Armas para el obrero', 'Arms for the Workers', '🔫', 'Se expropia a los CEOs y se reparte su arsenal: +3.000 armas y 2 escuadras.', 'Expropriate the CEOs and arm the workers: +3,000 weapons and 2 squads.', 2 * ECO, 10, 'ceos'),
  cimientos: pactDef(
    'Cimientos de sangre',
    'Foundations of Blood',
    '🧱',
    'Los sacrificados se emparedan en los cimientos: todas las obras en marcha avanzan 2 turnos.',
    'Wall the sacrifices into the foundations: all active construction advances 2 turns.',
    4 * ECO,
    12,
    'burocratas',
  ),
  ofrenda: pactDef('Ofrenda a la disformidad', 'Offering to the Warp', '🌀', 'Una hecatombe para los dioses: +1.500 materia oscura y +40 de conocimiento.', 'A hecatomb for the gods: +1,500 dark matter and +40 knowledge.', 6 * ECO, 15, 'ceos'),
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
  prorrogada?: boolean; // ya le dieron más plazo una vez
  negociada?: boolean; // ya se cambió por oro una vez
  promesa?: number; // jornada en que el Rey se lo prometió al pueblo: cumplir da más Respeto y fallar quita más
  vencida?: number; // promesa cuyo plazo pasó: jornada en que venció (hay gracia para cumplir a destiempo)
  revuelta?: number; // promesa rota: jornada en que empezaron las revueltas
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
/** 🤝 Un crédito del pueblo: lo prestado se devuelve con una cuota fija por jornada, que sale del superávit de ese recurso. */
export interface Credito {
  id: string;
  synd: string; // quién presta
  k: GRes;
  prestado: number;
  debe: number; // lo que queda por devolver (con el interés del IPC ya sumado)
  cuota: number; // por jornada
  ipc: number; // % de interés pactado
  turn: number;
  impagos: number; // jornadas en que no llegó para la cuota
}
export interface PolState {
  respect: number;
  gov: Record<string, Gov>;
  creditos?: Credito[]; // 🤝 créditos del pueblo (galaxia/creditos.ts)
  nCred?: number;
  memoria?: { turn: number; t: string; como: 'cumplida' | 'tarde' | 'rota' }[]; // 🤝 lo que el pueblo recuerda de las promesas del Rey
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
export const sindicatos = () =>
  L(
    ['Sindicato de la Llama Hambrienta', 'Hermandad del Engranaje Roto', 'Gremio de los Ocho Dolores', 'Colectivo Sangre y Pan', 'Comuna de los Ojos Cosidos'],
    ['Hungry Flame Syndicate', 'Brotherhood of the Broken Gear', 'Guild of Eight Sorrows', 'Blood & Bread Collective', 'Commune of Stitched Eyes'],
  );
const gremios = () =>
  L(
    ['Gremio de Saqueadores del Vacío', 'Logia de Cartógrafos Herejes', 'Cofradía de la Pólvora Negra', 'Liga de Contrabandistas de Sal', 'Hermandad de Arqueólogos Malditos'],
    ['Void Raiders Guild', 'Heretic Cartographers Lodge', 'Black Powder Brotherhood', 'Salt Smugglers League', 'Cursed Archaeologists Guild'],
  );
const govName = (g: GState, sys: string, n: number) => `${pick(NOMBRES, hashN(g.seed, `gn${sys}${n}`))} ${pick(APELLIDOS, hashN(g.seed, `ga${sys}${n}`))}`;
const hasColony = (g: GState, sys: string) => Object.entries(eco(g).inst).some(([k, l]) => k.startsWith(`${sys}:`) && l.some((i) => i.k === 'colonia'));
const instCount = (g: GState, k: string, sys?: string) =>
  Object.entries(eco(g).inst)
    .filter(([key]) => !sys || key.startsWith(`${sys}:`))
    .reduce((a, [, l]) => a + l.filter((i) => i.k === k).length, 0);

/** Los edificios que dan moral y los templos piden tecnología: sin ella, esa agenda no se puede cumplir. */
const MORAL_INST = ['admin', 'ocio', 'altar', 'coliseo'] as const;
/** ¿Puede el Rey cumplir esta agenda ya, con lo que tiene investigado? (o ya la cumple) */
export function agendaOpen(g: GState, sys: string, a: Agenda): boolean {
  if (agendaMet(g, sys, a)) return true;
  switch (a) {
    case 'templos':
      return unlocked(g, 'inst:altar') || unlocked(g, 'inst:coliseo');
    case 'moral':
      return MORAL_INST.some((k) => unlocked(g, `inst:${k}`));
    default:
      return true;
  }
}
/** Agendas que se pueden pedir en ese mundo ahora mismo. */
const openAgendas = (g: GState, sys: string) => (Object.keys(AGENDA) as Agenda[]).filter((a) => agendaOpen(g, sys, a));
function elect(g: GState, sys: string, notes: string[], n = 0) {
  const agendas = openAgendas(g, sys);
  const gv: Gov = { name: govName(g, sys, n + g.turn), agenda: pick(agendas, hashN(g.seed, `ag${sys}${g.turn}${n}`)), loyalty: 55, since: g.turn };
  pol(g).gov[sys] = gv;
  if (g.turn > 1)
    notes.push(
      L(
        `🗳 La asamblea de ${galaxy(g).byId[sys].name} elige gobernador a ${gv.name}. Su agenda: ${AGENDA[gv.agenda].sign} «${AGENDA[gv.agenda].name}» — ${AGENDA[gv.agenda].text} Si la cumples, su lealtad sube cada turno (la ves en 📜 Misiones).`,
        `🗳 The assembly of ${galaxy(g).byId[sys].name} elects ${gv.name} as governor. Agenda: ${AGENDA[gv.agenda].sign} “${AGENDA[gv.agenda].name}” — ${AGENDA[gv.agenda].text} Fulfilling it raises loyalty every turn (see 📜 Missions).`,
      ),
    );
}

/** Aplacar una rebelión con oro: +15 de lealtad. */
export function calmRebel(sys: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const gv = pol(g).gov[sys];
  if (!gv) return L('No hay gobernador.', 'No governor.');
  const c = calmCost(g);
  if (!canPay(g, c)) return L(`Necesitas ${bagText(c)}.`, `You need ${bagText(c)}.`);
  pay(g, c);
  gv.loyalty = Math.min(100, gv.loyalty + 15);
  if (gv.rebel !== undefined && gv.loyalty >= REBEL_AT) gv.rebel = undefined;
  save();
  return null;
}
/** Reprimir con una escuadra: la rebelión acaba ya (+10 de lealtad por miedo), pero el Rey pierde 3 de Respeto. */
export function crushRebel(sys: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const gv = pol(g).gov[sys];
  if (!gv || gv.rebel === undefined) return L('No hay rebelión.', 'No rebellion.');
  if (fl(g).troops < 1) return L('Necesitas una escuadra libre en Roca Negra.', 'You need an idle squad on Black Rock.');
  fl(g).troops -= 1;
  gv.loyalty = Math.min(100, Math.max(gv.loyalty + 10, REBEL_AT));
  gv.rebel = undefined;
  pol(g).respect = Math.max(0, pol(g).respect - 3);
  save();
  return null;
}

/** ¿Cumple el mundo la agenda de su gobernador? */
export function agendaMet(g: GState, sys: string, a: Agenda): boolean {
  const Lg = lg(g);
  const short = Lg.short[sys] ?? [];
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
  // 🔧 Mantenimiento Comunal y 🪖 Leva Eficiente (proyectos de eficiencia)
  civil *= (p.budget.flota_civil / 100) * lessMult(g, 'mant_flota');
  military *= (p.budget.flota_militar / 100) * lessMult(g, 'mant_flota');
  const tr_ = troops * UPKEEP_TROOP * (p.budget.tropas / 100) * lessMult(g, 'mant_tropas');
  const r = (n: number) => Math.round(n);
  const k = lessMult(g, 'mantenimiento'); // tecnologías y políticas de gobierno abaratan la administración
  return { wages: r(wages * k), civil: r(civil * k), military: r(military * k), troops: r(tr_ * k), total: r((wages + civil + military + tr_) * k) };
}
export function pactBlock(g: GState, id: PactId): string | null {
  const last = pol(g).pacts[id];
  const loc = getLang() === 'en' ? 'en-US' : 'es-ES';
  if (last !== undefined && g.turn - last < PACTS[id].cd)
    return L(`Los dioses aún digieren el último: faltan ${PACTS[id].cd - (g.turn - last)} turnos.`, `The gods are still digesting the last one: ${PACTS[id].cd - (g.turn - last)} turns left.`);
  if (eco(g).labor < PACTS[id].labor)
    return L(`Hacen falta ${PACTS[id].labor.toLocaleString(loc)} almas (mano de obra libre).`, `Requires ${PACTS[id].labor.toLocaleString(loc)} souls (free labor).`);
  return null;
}
export function pact(id: PactId): string {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = pactBlock(g, id);
  if (why) return why;
  const p = pol(g);
  const P = PACTS[id];
  let who = '';
  const other_ = P.prefer === 'burocratas' ? 'ceos' : 'burocratas';
  if (p.strata[P.prefer] > 0) ((p.strata[P.prefer] -= 1), (who = P.prefer === 'burocratas' ? L('los burócratas', 'bureaucrats') : L('los CEOs', 'CEOs')));
  else if (p.strata[other_] > 0) ((p.strata[other_] -= 1), (who = other_ === 'burocratas' ? L('los burócratas', 'bureaucrats') : L('los CEOs', 'CEOs')));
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
  const extra: string[] = [];
  if (id === 'cimientos') {
    // las obras que están en marcha avanzan 2 turnos; las que llegan a cero se terminan en el acto
    const q = eco(g).queue ?? [];
    const run = new Set([...new Set(q.map((j) => j.sys))].flatMap((sys) => [...jobHelpers(g, sys).keys()]));
    for (const j of run) j.left -= 2;
    finishJobs(
      g,
      q.filter((j) => run.has(j) && j.left <= 0),
      extra,
    );
    for (const w of [...lg(g).works]) {
      if (!buildersAt(g, w.sys)) continue;
      w.left -= 2;
      if (w.left <= 0) finishWork(g, w, extra);
    }
    for (const [sys, y] of Object.entries(fl(g).yards)) {
      if (ownerOf(g, sys) !== 'anarquia') continue;
      for (const b of y.queue.slice(0, y.lvl)) b.left -= 2;
      launchReady(g, sys, extra);
    }
  }
  if (id === 'ofrenda') ((g.res.materia = (g.res.materia ?? 0) + 1500), research(40));
  const msg = L(
    `${P.sign} ${P.name}: se sacrifica a ${who === 'obreros' ? 'obreros (¡no quedaban burócratas ni CEOs!: la gente se indigna)' : who}. ${P.text}`,
    `${P.sign} ${P.name}: ${who === 'obreros' ? 'workers are sacrificed (no bureaucrats or CEOs left — the people are outraged!)' : `${who} are sacrificed`}. ${P.text}`,
  );
  log(g, 'sistema', msg);
  save();
  return extra.length ? `${msg} ${extra.join(' ')}` : msg;
}
export function payDemand(id: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const d = pol(g).synd.find((x) => x.id === id);
  if (!d || d.kind !== 'pago' || !d.pay) return L('Esa exigencia ya no está.', 'That demand is gone.');
  if (!canPay(g, d.pay)) return L(`Necesitas ${bagText(d.pay)}.`, `You need ${bagText(d.pay)}.`);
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
  const tarde = d.vencida !== undefined;
  // cumplir, aunque sea tarde, te hace honorable: también da Respeto y lealtad
  const honor = d.promesa !== undefined && (tarde || d.revuelta !== undefined);
  p.respect = Math.min(100, p.respect + 2 + (d.promesa !== undefined && !tarde ? PROMISE_KEPT : 0) + (honor ? PROMISE_HONOR : 0));
  if (honor) for (const gv of Object.values(p.gov)) gv.loyalty = Math.min(100, gv.loyalty + 2);
  if (d.promesa !== undefined) {
    const como = d.revuelta !== undefined ? 'tarde' : tarde ? 'tarde' : 'cumplida';
    recuerda(p, g, `${d.synd}: ${d.text}`, como);
    notes.push(
      d.revuelta !== undefined
        ? L(`🤝 Por fin cumples lo prometido a ${d.synd}: las revueltas se apagan y la huelga termina. Tarde, pero cumpliste: eso es honor (+${2 + PROMISE_HONOR} de Respeto, +2 de lealtad de los gobernadores).`, `🤝 You finally keep your promise to ${d.synd}: the riots die down and the strike ends. Late, but you kept it: that is honour (+${2 + PROMISE_HONOR} Respect, +2 governor loyalty).`)
        : tarde
          ? L(`🤝 Cumples a destiempo lo prometido a ${d.synd}: refunfuñan, pero cumpliste tu palabra y eso te hace honorable (+${2 + PROMISE_HONOR} de Respeto, +2 de lealtad de los gobernadores).`, `🤝 You keep your promise to ${d.synd} late: they grumble, but you kept your word and that makes you honourable (+${2 + PROMISE_HONOR} Respect, +2 governor loyalty).`)
          : L(`🤝 Cumpliste tu promesa al pueblo a tiempo: lo recordarán (+${2 + PROMISE_KEPT} de Respeto en total).`, `🤝 You kept your promise to the people on time: they will remember (+${2 + PROMISE_KEPT} Respect in all).`),
    );
  }
  const loc = getLang() === 'en' ? 'en-US' : 'es-ES';
  const t = L(
    `⛓ ${d.synd} cumple su palabra: +${d.reward.toLocaleString(loc)} de mano de obra libre y armas mejores (arsenal ${p.arsenal}).`,
    `⛓ ${d.synd} keeps its word: +${d.reward.toLocaleString(loc)} free labor and better weapons (arsenal ${p.arsenal}).`,
  );
  notes.push(t);
  log(g, 'sistema', t);
}

export const PROMISE_KEPT = 3;
export const PROMISE_HONOR = 2; // cumplir tarde: honor (Respeto y lealtad)
export const PROMISE_GRACE = 6; // jornadas para cumplir a destiempo y que te perdonen
export const REVUELTA_MAX = 10; // jornadas de revueltas antes de que se cansen (no lo olvidan)
const recuerda = (p: PolState, g: GState, t: string, como: 'cumplida' | 'tarde' | 'rota') => (p.memoria = [...(p.memoria ?? []), { turn: g.turn, t: t.slice(0, 160), como }].slice(-12));
/** ✊ Huelga por promesas rotas: −15 % de producción mientras dure alguna revuelta. */
export const huelgaPct = (g: GState) => (pol(g).synd.some((d) => d.revuelta !== undefined) ? 0.15 : 0);
export const PROMISE_BROKEN = 4;
/** El Rey se compromete ante el pueblo a cumplir una exigencia: +1 de Respeto ya; cumplirla da +3 más y fallarla, −4 más. */
export function promiseDemand(id: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const p = pol(g);
  const d = p.synd.find((x) => x.id === id);
  if (!d) return L('Esa exigencia ya no está.', 'That demand is gone.');
  if (d.promesa !== undefined) return L('Ya se lo prometiste.', 'You already promised it.');
  d.promesa = g.turn;
  p.respect = Math.min(100, p.respect + 1);
  log(g, 'sistema', L(`🤝 El Rey promete al pueblo: «${d.text.replace(/^Exige que /, '').replace(/\.$/, '')}» antes de la jornada ${d.until}.`, `🤝 The King promises the people: "${d.text.replace(/\.$/, '')}" by day ${d.until}.`));
  save();
  return null;
}
/** Darla por perdida: el sindicato rompe contigo ya, igual que si venciera el plazo (−2 de Respeto). */
export function rejectDemand(id: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const p = pol(g);
  const d = p.synd.find((x) => x.id === id);
  if (!d) return L('Esa exigencia ya no está.', 'That demand is gone.');
  p.synd = p.synd.filter((x) => x !== d);
  const extra = d.promesa !== undefined ? PROMISE_BROKEN : 0;
  p.respect = Math.max(0, p.respect - 2 - extra);
  log(g, 'sistema', extra
    ? L(`⛓ Das por perdida la exigencia de ${d.synd} que habías prometido al pueblo: −${2 + extra} de Respeto.`, `⛓ You give up on ${d.synd}'s demand you had promised the people: −${2 + extra} Respect.`)
    : L(`⛓ Das por perdida la exigencia de ${d.synd}: rompen contigo (−2 de Respeto).`, `⛓ You give up on ${d.synd}'s demand: they break with you (−2 Respect).`));
  save();
  return null;
}
/** Lo que el sindicato concede tras negociar en la Asamblea (lo decide DeepSeek con lo que dijo el Rey). */
export function negotiateDemand(g: GState, id: string, trato: string, oro?: number, jornadas?: number): string | null {
  const p = pol(g);
  const d = p.synd.find((x) => x.id === id);
  if (!d) return null;
  let t: string | null = null;
  if (trato === 'retira') {
    p.synd = p.synd.filter((x) => x !== d);
    t = L(`⛓ ${d.synd} retira su exigencia: te han creído. Sin recompensa, pero sin rencor.`, `⛓ ${d.synd} withdraws its demand: they believed you. No reward, but no grudge.`);
  } else if (trato === 'prorroga' && !d.prorrogada) {
    const n = Math.max(2, Math.min(8, Math.round(jornadas ?? 4)));
    d.until += n;
    d.prorrogada = true;
    t = L(`⛓ ${d.synd} te da ${n} jornadas más: nuevo plazo, jornada ${d.until}. La exigencia sigue en pie.`, `⛓ ${d.synd} grants you ${n} more days: new deadline, day ${d.until}. The demand still stands.`);
  } else if (trato === 'oro' && !d.negociada && d.kind !== 'pago') {
    const n = Math.max(5, Math.min(40, Math.round((oro ?? 1500) / ECO))) * ECO;
    d.kind = 'pago';
    d.pay = { oro: n };
    d.negociada = true;
    d.text = L(`Acepta ${n.toLocaleString('es-ES')} de oro en lugar de lo que pedía.`, `Accepts ${n.toLocaleString('en-US')} gold instead of what it asked.`);
    t = L(`⛓ ${d.synd} acepta oro en su lugar: ${n.toLocaleString('es-ES')} antes de la jornada ${d.until}.`, `⛓ ${d.synd} will take gold instead: ${n.toLocaleString('en-US')} by day ${d.until}.`);
  }
  if (t) log(g, 'sistema', t);
  return t;
}

/** ⚓ Una batalla naval resuelta (al acabar la jornada o a mitad, en la sala de batalla): la sala y los gobernadores lo saben ya. */
export function navalResult(g: GState, won: boolean, fac: string) {
  const p = pol(g);
  if (won) {
    p.respect = Math.min(100, p.respect + 2);
    p.prev.lastWin = g.turn;
    p.wins[fac] = (p.wins[fac] ?? 0) + 1;
  } else p.respect = Math.max(0, p.respect - 2);
}

// ───────── generación de exigencias y misiones ─────────
function newDemand(g: GState): Demand | null {
  const p = pol(g);
  const r = tr(g, 'synd');
  const synd = pick(sindicatos(), tr(g, 'syndn'));
  const id = `d${p.next++}`;
  const reward = (3 + Math.floor(tr(g, 'syndr') * 4)) * ECO;
  const loc = getLang() === 'en' ? 'en-US' : 'es-ES';
  if (r < 0.35) {
    const k = pick(['ceramita', 'oro', 'alimentos', 'bienes'] as GRes[], tr(g, 'syndk'));
    const n = Math.max(500, Math.round(((g.res[k] ?? 0) * 0.3) / 100) * 100);
    return {
      id,
      synd,
      kind: 'pago',
      text: L(
        `Exige ${n.toLocaleString(loc)} de ${GRES_INFO[k].name.toLowerCase()} para «la caja de resistencia».`,
        `Demands ${n.toLocaleString(loc)} ${GRES_INFO[k].name.toLowerCase()} for "the resistance chest".`,
      ),
      pay: { [k]: n },
      until: g.turn + 6,
      reward,
    };
  }
  if (r < 0.7) {
    const b = pick(['altar', 'coliseo', 'fabrica', 'ocio'] as const, tr(g, 'syndb'));
    return {
      id,
      synd,
      kind: 'edificio',
      text: L(
        `Exige que levantes un ${INST[b].name.toLowerCase()} en cualquiera de tus mundos.`,
        `Demands that you build a ${INST[b].name.toLowerCase()} on any of your worlds.`,
      ),
      build: b,
      base: instCount(g, b),
      until: g.turn + 8,
      reward,
    };
  }
  if (r < 0.85)
    return {
      id,
      synd,
      kind: 'pacto',
      text: L('Exige un pacto ruinoso: que corra la sangre de los poderosos.', 'Demands a ruinous pact: spill the blood of the mighty.'),
      base: Object.keys(p.pacts).length + Object.values(p.pacts).reduce((a, v) => a + (v ?? 0), 0),
      until: g.turn + 8,
      reward,
    };
  return {
    id,
    synd,
    kind: 'victoria',
    text: L('Exige una victoria naval: que el vacío tiemble.', 'Demands a naval victory: make the void tremble.'),
    base: p.prev.lastWin,
    until: g.turn + 10,
    reward,
  };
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
      out.push({
        kind: 'conquistar',
        target: id,
        label: L(
          `${forge ? 'Asalta el mundo forja' : 'Conquista'} ${gal.byId[id].name} (${FAC_NAME[o]})`,
          `${forge ? 'Storm the forge world of' : 'Conquer'} ${gal.byId[id].name} (${FAC_NAME[o]})`,
        ),
      });
    }
  }
  const vis = g.explored;
  for (const p of fl(g).patrols)
    if (vis.includes(p.at) && p.fac !== 'anarquia' && p.fac !== 'llama')
      out.push({
        kind: 'patrulla',
        target: p.id,
        label: L(`Destruye ${PATROL_NAME[p.fac]} (fuerza ${p.str}) en ${gal.byId[p.at].name}`, `Destroy ${PATROL_NAME[p.fac]} (strength ${p.str}) at ${gal.byId[p.at].name}`),
      });
  for (const f of ['imperio', 'tau', 'orkos'] as const)
    out.push({
      kind: 'golpe',
      target: f,
      label: L(`Golpea a la flota de ${FAC_NAME[f]}: gana una batalla naval contra ellos`, `Strike ${FAC_NAME[f]}'s fleet: win a naval battle against them`),
    });
  const Lg = lg(g);
  for (const id of Lg.found)
    if (Lg.sites[id]?.kind === 'ruinas' && !Lg.sites[id]?.done)
      out.push({ kind: 'excavar', target: id, label: L(`Excava las ruinas de ${gal.byId[id].name}`, `Excavate the ruins on ${gal.byId[id].name}`) });
  out.push({ kind: 'colonizar', target: '', label: L('Funda un mundo libre más', 'Found another free world') });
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
    guild: pick(gremios(), tr(g, `mg${c.target}`)),
    kind: c.kind,
    target: c.target,
    title: c.label,
    text: L('El gremio paga bien y no hace preguntas.', 'The guild pays well and asks no questions.'),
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
    const gr = gremios();
    const W = (guild: number, kind: Mission['kind'], target: string, title: string, text: string, oro: number, base?: number): Mission => ({
      id: `m${p.next++}`,
      guild: gr[guild],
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
      W(
        3,
        'contacto',
        'llama',
        L('Habla con la Señora de la Pira (📡 Comunicador)', 'Speak with the Pyre-Lady (📡 Comms)'),
        L(
          'Los contrabandistas quieren saber si la alianza con la Llama Negra es firme. Abre el canal y háblale.',
          'The smugglers want to know if the alliance with the Black Flame holds firm. Open the channel and speak to her.',
        ),
        10,
      ),
      W(
        0,
        'contacto',
        'orkos',
        L('Establece contacto con los orkos', 'Make contact with the Orks'),
        L(
          'Los saqueadores quieren venderles chatarra a los pielesverdes. Explora uno de sus sistemas para abrir canal.',
          'The raiders want to sell scrap to the greenskins. Explore one of their systems to open a channel.',
        ),
        20,
      ),
      W(
        1,
        'explorar',
        '',
        L('Explora tres sistemas más', 'Explore three more systems'),
        L('Los cartógrafos pagan por cada estrella nueva en sus mapas. Lanza sondas o mueve flotas.', 'The cartographers pay for every new star on their charts. Launch probes or move fleets.'),
        15,
        g.explored.length,
      ),
      W(
        3,
        'convoy',
        '',
        L('Monta tu primer convoy', 'Set up your first convoy'),
        L('Sin rutas de suministro no hay comercio. Ordena a un carguero un convoy entre dos mundos.', 'Without supply lanes there is no trade. Order a cargo ship to run a convoy between two worlds.'),
        15,
      ),
      W(
        2,
        'colonizar',
        '',
        L('Funda un segundo mundo libre', 'Found a second free world'),
        L('La Cofradía necesita otro puerto. Coloniza un sistema libre con una nave colonia.', 'The Brotherhood needs another port. Colonize a free system with a colony ship.'),
        25,
        mineSys(g).length,
      ),
    ];
    p.missions.push(...starters);
    notes.push(
      L(
        `📜 Los gremios te ofrecen ${starters.length} encargos de bienvenida pagados en oro: míralos en ⚖ Gobierno → Misiones.`,
        `📜 The guilds offer ${starters.length} welcome contracts paid in gold: view them in ⚖ Government → Missions.`,
      ),
    );
  }
}

// ───────── fin de turno ─────────
export function politicsTurn(g: GState, turnNotes: string[]): string[] {
  const notes: string[] = [];
  const p = pol(g);
  const gal = galaxy(g);
  const loc = getLang() === 'en' ? 'en-US' : 'es-ES';
  // hechos del turno: victorias, derrotas, territorio
  for (const n of turnNotes) {
    // (las victorias y derrotas navales se apuntan al resolverse la batalla: navalResult, también a mitad de jornada)
    if (n.startsWith('✝ La flota') || n.startsWith('✝ Fleet')) p.respect = Math.max(0, p.respect - 3);
  }
  // red de seguridad: cualquier victoria naval que esté en el registro cuenta para «Guerra al tirano» (también partidas antiguas)
  for (const l of g.log) if (l.text.startsWith('⚓ Victoria naval') || l.text.startsWith('⚓ Naval victory')) p.prev.lastWin = Math.max(p.prev.lastWin, l.turn);
  const owned = mineSys(g).length;
  if (owned > p.prev.owned)
    ((p.respect = Math.min(100, p.respect + 3 * (owned - p.prev.owned))),
      (p.prev.lastGrow = g.turn),
      (p.prev.lastWin = Math.max(p.prev.lastWin, g.log.some((l) => l.turn >= g.turn - 1 && (l.text.startsWith('⚑ Asalto victorioso') || l.text.startsWith('⚑ Victorious assault'))) ? g.turn : -99)));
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
    if (!wasBroke || g.turn % 5 === 0)
      notes.push(
        L(
          `🪙 No hay oro para pagar sueldos y mantenimiento (faltan ${(up.total - paid).toLocaleString(loc)}): los gobernadores y las tropas murmuran.`,
          `🪙 Not enough gold for wages and upkeep (short by ${(up.total - paid).toLocaleString(loc)}): governors and troops grumble.`,
        ),
      );
    p.respect = Math.max(0, p.respect - 1);
  }
  let met = 0;
  for (const [sys, gv] of Object.entries(p.gov)) {
    // una agenda que pide lo que aún no está investigado: la asamblea cambia la petición por una alcanzable
    if (!agendaOpen(g, sys, gv.agenda)) {
      const old = AGENDA[gv.agenda];
      const opts = openAgendas(g, sys);
      gv.agenda = pick(opts, hashN(g.seed, `ag${sys}${g.turn}x`));
      gv.ok = undefined;
      gv.since = Math.max(gv.since, g.turn - GRACE + 3); // unos turnos de margen para la nueva petición
      const A = AGENDA[gv.agenda];
      notes.push(
        L(
          `🏛 ${galaxy(g).byId[sys].name}: la asamblea retira «${old.name}» (aún no tienes la tecnología para ello) y ${gv.name} pide ahora ${A.sign} «${A.name}» — ${A.text}`,
          `🏛 ${galaxy(g).byId[sys].name}: the assembly drops “${old.name}” (you lack the technology) and ${gv.name} now asks for ${A.sign} “${A.name}” — ${A.text}`,
        ),
      );
    }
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
        L(
          `🔥 REBELIÓN en ${nm}: el gobernador ${gv.name} (lealtad ${gv.loyalty}) se subleva. El sector produce la mitad y no construye. Aplácalo con oro o reprímelo con tropas (ficha del sistema), o cumple su agenda. En ${REBEL_MAX} turnos se independizará.`,
          `🔥 REBELLION in ${nm}: governor ${gv.name} (loyalty ${gv.loyalty}) revolts. Output is halved and building stops. Appease with gold, crush with troops (system panel), or fulfill their agenda. Independence in ${REBEL_MAX} turns.`,
        ),
      );
    } else if (gv.rebel !== undefined && gv.loyalty >= REBEL_END) {
      gv.rebel = undefined;
      notes.push(L(`🕊 La rebelión de ${nm} se apaga: ${gv.name} vuelve a obedecer (lealtad ${gv.loyalty}).`, `🕊 The rebellion in ${nm} dies down: ${gv.name} obeys again (loyalty ${gv.loyalty}).`));
    } else if (gv.rebel !== undefined) {
      const t = g.turn - gv.rebel;
      if (t >= REBEL_MAX) {
        g.owner[sys] = 'libre';
        delete p.gov[sys];
        p.respect = Math.max(0, p.respect - 5);
        notes.push(L(`⛓ ${nm} se declara independiente tras ${t} turnos de rebelión: pierdes el sector (−5 de Respeto).`, `⛓ ${nm} declares independence after ${t} turns of rebellion: sector lost (−5 Respect).`));
        log(g, 'sistema', L(`⛓ ${nm} se independiza.`, `⛓ ${nm} breaks away.`));
        continue;
      }
      if (t === Math.floor(REBEL_MAX / 2))
        notes.push(L(`🔥 ${nm} lleva ${t} turnos sublevado: en ${REBEL_MAX - t} más se independizará.`, `🔥 ${nm} has been in revolt for ${t} turns: independence in ${REBEL_MAX - t} more.`));
    }
    // avisar solo cuando cambia (y no en el primer turno del gobernador)
    if (was !== undefined && was !== gv.ok) {
      const A = AGENDA[gv.agenda];
      notes.push(
        gv.ok
          ? L(
              `🏛 ${galaxy(g).byId[sys].name}: el gobernador ${gv.name} ve cumplida su agenda ${A.sign} «${A.name}». Su lealtad sube cada turno (${gv.loyalty}).`,
              `🏛 ${galaxy(g).byId[sys].name}: governor ${gv.name}’s agenda ${A.sign} “${A.name}” is met. Loyalty rises each turn (${gv.loyalty}).`,
            )
          : L(
              `🏛 ${galaxy(g).byId[sys].name}: la agenda de ${gv.name}, ${A.sign} «${A.name}», ha dejado de cumplirse y su lealtad baja cada turno (${gv.loyalty}). Necesita: ${A.text}`,
              `🏛 ${galaxy(g).byId[sys].name}: ${gv.name}’s agenda, ${A.sign} “${A.name}”, is no longer met and loyalty falls each turn (${gv.loyalty}). Needs: ${A.text}`,
            ),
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
    notes.push(
      L(
        `🏃 Deserciones: ${troops ? 'una escuadra abandona Roca Negra y ' : ''}parte de la gente se marcha. Sin respeto al Rey, nadie se queda.`,
        `🏃 Desertions: ${troops ? 'a squad abandons Black Rock and ' : ''}some workers leave. Without respect for the King, nobody stays.`,
      ),
    );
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
    else if (d.promesa !== undefined && g.turn > d.until) {
      // 🤝 promesas al pueblo: vencer no es el final. Hay gracia para cumplir tarde; después, revueltas.
      if (d.vencida === undefined) {
        d.vencida = g.turn;
        p.respect = Math.max(0, p.respect - 2);
        notes.push(L(`🤝 Venció el plazo de lo que prometiste a ${d.synd} (−2 de Respeto). El pueblo aún espera: tienes ${PROMISE_GRACE} jornadas para cumplir y que te perdonen.`, `🤝 The deadline you promised ${d.synd} has passed (−2 Respect). The people still wait: you have ${PROMISE_GRACE} days to deliver and be forgiven.`));
      } else if (d.revuelta === undefined && g.turn - d.vencida >= PROMISE_GRACE) {
        d.revuelta = g.turn;
        p.respect = Math.max(0, p.respect - PROMISE_BROKEN);
        recuerda(p, g, `${d.synd}: ${d.text}`, 'rota');
        notes.push(L(`🔥 Promesa rota: ${d.synd} se echa a la calle. Revueltas y huelga en los talleres (−15 % de producción) y tus gobernadores pierden lealtad cada jornada hasta que cumplas (−${PROMISE_BROKEN} de Respeto).`, `🔥 Promise broken: ${d.synd} takes to the streets. Riots and a workshop strike (−15% production), and your governors lose loyalty every day until you deliver (−${PROMISE_BROKEN} Respect).`));
      } else if (d.revuelta !== undefined) {
        for (const gv of Object.values(p.gov)) gv.loyalty = Math.max(0, gv.loyalty - 3);
        p.respect = Math.max(0, p.respect - 1);
        if (g.turn - d.revuelta >= REVUELTA_MAX) {
          p.synd = p.synd.filter((x) => x !== d);
          notes.push(L(`🔥 Las revueltas de ${d.synd} se apagan de puro cansancio. Nadie olvida la promesa rota.`, `🔥 ${d.synd}'s riots burn out from sheer exhaustion. No one forgets the broken promise.`));
        } else notes.push(L(`🔥 Siguen las revueltas de ${d.synd}: −3 de lealtad en tus sectores y −1 de Respeto. Cumple y se acaban.`, `🔥 ${d.synd}'s riots go on: −3 loyalty in your sectors and −1 Respect. Deliver and they end.`));
      }
    } else if (g.turn > d.until) {
      p.synd = p.synd.filter((x) => x !== d);
      const extra = d.promesa !== undefined ? PROMISE_BROKEN : 0;
      p.respect = Math.max(0, p.respect - 2 - extra);
      notes.push(
        extra
          ? L(`⛓ ${d.synd} rompe contigo, y el pueblo no olvida: prometiste cumplir y no lo hiciste (−${2 + extra} de Respeto).`, `⛓ ${d.synd} breaks with you, and the people do not forget: you promised and failed (−${2 + extra} Respect).`)
          : L(`⛓ ${d.synd} rompe contigo: no cumpliste su exigencia (−2 de Respeto).`, `⛓ ${d.synd} breaks with you: you failed their demand (−2 Respect).`),
      );
    }
  }
  if (g.turn >= 6 && g.turn % 8 === 6 && p.synd.length < 2) {
    const d = newDemand(g);
    if (d)
      (p.synd.push(d),
        notes.push(L(`⛓ ${d.synd}: ${d.text} Plazo: ${d.until - g.turn} turnos. Recompensa: gente y armas.`, `⛓ ${d.synd}: ${d.text} Deadline: ${d.until - g.turn} turns. Reward: labor and weapons.`)));
  }
  // misiones de gremio
  for (const m of p.missions.filter((x) => x.state === 'activa')) {
    if (missionDone(g, m)) {
      m.state = 'cumplida';
      for (const [k, v] of Object.entries(m.reward)) g.res[k as GRes] = (g.res[k as GRes] ?? 0) + (v ?? 0);
      p.respect = Math.min(100, p.respect + 3);
      notes.push(L(`📜 Misión cumplida para ${m.guild}: «${m.title}». Recompensa: ${bagText(m.reward)} y +3 de Respeto.`, `📜 Contract completed for ${m.guild}: “${m.title}”. Reward: ${bagText(m.reward)} and +3 Respect.`));
    } else if (g.turn > m.until) {
      m.state = 'fallida';
      p.respect = Math.max(0, p.respect - 1);
      notes.push(L(`📜 Plazo vencido: ${m.guild} da por perdida «${m.title}».`, `📜 Deadline expired: ${m.guild} writes off “${m.title}”.`));
    }
  }
  p.missions = p.missions.filter((m) => m.state === 'activa' || g.turn - m.until < 10);
  seedStarters(g, notes);
  if (g.turn >= 3 && g.turn % 10 === 3 && p.missions.filter((m) => m.state === 'activa').length < 2) {
    const cands = missionCands(g);
    if (cands.length) {
      const m = newMission(g, pick(cands, tr(g, 'mis')));
      p.missions.push(m);
      notes.push(L(`📜 ${m.guild} ofrece un encargo: «${m.title}». Plazo: ${m.until - g.turn} turnos.`, `📜 ${m.guild} offers a contract: “${m.title}”. Deadline: ${m.until - g.turn} turns.`));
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
    notes.push(L(`🦅 TRAICIÓN: el gobernador de ${gal.byId[sys].name} se pasa al Imperio con su mundo.`, `🦅 TREASON: the governor of ${gal.byId[sys].name} defects to the Imperium with their world.`));
    log(g, 'sistema', L(`🦅 ${gal.byId[sys].name} deserta al Imperio en la Gran Asamblea.`, `🦅 ${gal.byId[sys].name} defects to the Imperium at the Great Assembly.`));
  }
  const leal = lines.filter((l) => l.stance === 'leal').length;
  p.respect = Math.max(0, Math.min(100, p.respect + (leal * 2 >= lines.length ? 3 : -3)));
  const summary = lines.length
    ? L(
        `${leal} de ${lines.length} gobernadores juran lealtad al Rey${defect.length ? `; ${defect.length} se pasan al Imperio` : ''}.`,
        `${leal} of ${lines.length} governors swear loyalty to the King${defect.length ? `; ${defect.length} defect to the Imperium` : ''}.`,
      )
    : L('La Gran Asamblea se reúne… y solo está el Rey. Funda colonias para que haya gobernadores.', 'The Great Assembly convenes… and only the King sits in the hall. Found colonies to elect governors.');
  p.assembly.last = { turn: g.turn, lines, defect, summary, pending: lines.length > 0 };
  notes.push(L(`🏛 GRAN ASAMBLEA DE GOBERNADORES: ${summary} Ábrela en ⚖ Gobierno.`, `🏛 GREAT ASSEMBLY OF GOVERNORS: ${summary} Open it in ⚖ Government.`));
  return notes;
}
function fallbackLine(gv: Gov, world: string, stance: AssemblyLine['stance']): string {
  const a = AGENDA[gv.agenda].name.toLowerCase();
  if (stance === 'leal') return L(`${world} está con el Rey. Pedimos solo una cosa: ${a}. Y la tenemos.`, `${world} stands with the King. We ask for one thing: ${a}. And we have it.`);
  if (stance === 'traidor') return L(`${world} no seguirá a un rey que no cumple. Mejor el águila que el hambre.`, `${world} will not follow a king who breaks promises. Better the eagle than hunger.`);
  return L(`${world} obedece, de momento. Prometiste ${a} y seguimos esperando.`, `${world} obeys, for now. You promised ${a} and we are still waiting.`);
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
    L(
      'Eres el narrador de un juego de estrategia grimdark (Warhammer 40k, facción anarquista del Caos, el jugador es "el Rey Anarquista"). Escribe en español un encargo breve de un gremio. Responde SOLO JSON: {"titulo": string (máx 70 car.), "texto": string (máx 300 car., voz del gremio, cínica y vívida)}.',
      'You are the narrator of a grimdark strategy game (Warhammer 40k, anarchist Chaos faction, player is "the Anarchist King"). Write a brief guild contract in English. Respond ONLY JSON (keep JSON keys in Spanish): {"titulo": string (max 70 chars), "texto": string (max 300 chars, cynical, vivid guild voice)}.',
    ),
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
    L(
      'Eres el narrador de la Gran Asamblea de gobernadores de un imperio anarquista del Caos (Warhammer 40k grimdark). El Rey Anarquista preside. Cada gobernador habla UNA vez (máx 220 car.), en español, en primera persona, según su postura (leal: jura lealtad y pide lo de su agenda; díscolo: reprocha y amenaza veladamente; traidor: anuncia que se pasa al Imperio y escupe en el suelo). Menciona su mundo y su agenda. Lo que pidan o reprochen debe ser su agenda o algo que el Rey pueda hacer YA: nunca edificios, naves ni tecnologías que aún no ha investigado. Añade un resumen de cronista (máx 300 car.). Responde SOLO JSON: {"discursos": [{"sistema": id, "texto": string}], "resumen": string}.',
      'You are the narrator of the Great Assembly of governors of an anarchist Chaos empire (Warhammer 40k grimdark). The Anarchist King presides. Each governor speaks ONCE (max 220 chars), in English, first person, matching their stance (leal: swears loyalty and asks for something; díscolo: reproaches and veiled threats; traidor: announces defection to the Imperium and spits on the floor). Mention their world and agenda. Add a chronicler summary (max 300 chars). Respond ONLY JSON (keep JSON keys in Spanish): {"discursos": [{"sistema": id, "texto": string}], "resumen": string}.',
    ),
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
