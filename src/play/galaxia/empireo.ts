// 🔮 EL EMPÍREO (fase F). La disformidad como ciencia y como tentación:
//  · Conocimiento (🔮): lo generan los laboratorios sobre anomalías y las naves científicas que las estudian.
//  · Árbol de la Anarquía: cuatro ramas (logística, economía, guerra, empíreo) con efectos reales en la cruzada.
//  · Hallazgos: la primera vez que una nave científica estudia un fenómeno aparece un hallazgo. Al investigarlo,
//    DeepSeek escribe una misión secundaria con un dilema; a veces con un Dios Menor de por medio.
//  · Revelaciones: con cada hito de conocimiento, el Empíreo revela una tecnología ÚNICA inventada por DeepSeek
//    (cinco en toda la cruzada), con nombre y leyenda propios y un efecto de una lista cerrada.
//  · Las facciones enemigas también avanzan: su nivel tecnológico endurece patrullas y defensas.
// Todo lo que llega de DeepSeek se valida y se recorta; si no contesta, hay respaldos escritos a mano.
import { budgetMult } from './politica';
import { postsResearch } from './logistica';
import { PHENOMENA, type Phenomenon } from './gen';
import { ECO, x100 } from './escala';
import { tzeentchResearch } from './obras';
import { bagText, canPay, galaxy, GRES, GRES_INFO, log, mineSys, ownerOf, pay, save, type GRes, type GState, gstate } from './estado';
import {
  allTechs,
  BASE_TECHS,
  effNext,
  GRANTED_BY,
  LEGACY,
  tierGate,
  equipable,
  FORGE_SYSTEM,
  forgeCost,
  forgeRequest,
  isEquipped,
  lessMult,
  localForge,
  lockedElements,
  ELEMENTS,
  unlocked,
  unlockTech,
  RAMAS,
  setPolicy,
  statMult,
  statOfRes,
  statPct,
  tec,
  techDef,
  usoById,
  USO_TIPOS,
  validateTech,
  type Rama,
  type TechDef,
} from './tecnologia';
import { fl, shipCount, type ShipCls } from './flotas';
import { network, instOf, warpSpot } from './economia';
import { getLang, L } from '../../i18n';
import { completeMilestone, researchMilestone } from './hitosCirce';

type Bag = Partial<Record<GRes, number>>;
export type Branch = Rama;
export type Tech = TechDef;
// (reexportaciones vivas: tecnologia.ts puede no estar inicializado aún por el ciclo de importaciones)
export { RAMAS as BRANCHES, BASE_TECHS as TECHS } from './tecnologia';
/** Busca una tecnología (base o forjada) de la partida en curso. */
export const techById = new Proxy({} as Record<string, Tech>, { get: (_, id: string) => techDef(id) });

/** Efectos posibles de las tecnologías únicas y de los dilemas (lista cerrada: lo que DeepSeek no puede inventar). */
export type UEffect = 'produccion' | 'casco' | 'velo' | 'voluntarios' | 'velocidad' | 'conocimiento' | 'tierra' | 'bodega';
export const UEFFECT: Record<UEffect, { text: (v: number) => string; max: number }> = {
  produccion: { text: (v) => L(`+${v} % a toda la producción`, `+${v}% to all production`), max: 15 },
  casco: { text: (v) => L(`+${v} % de casco en combate naval`, `+${v}% hull in naval combat`), max: 20 },
  velo: { text: (v) => L(`la Amenaza baja ${v} más por turno`, `Threat drops ${v} more per turn`), max: 2 },
  voluntarios: { text: (v) => L(`+${v} voluntarios por turno`, `+${v} volunteers per turn`), max: 4 },
  velocidad: { text: (v) => L(`+${v} % de velocidad de las flotas`, `+${v}% fleet speed`), max: 20 },
  conocimiento: { text: (v) => L(`+${v} % de conocimiento`, `+${v}% knowledge`), max: 40 },
  tierra: { text: (v) => L(`+${v} % en las batallas al instante`, `+${v}% in instant ground battles`), max: 15 },
  bodega: { text: (v) => L(`+${v} % de bodega`, `+${v}% cargo capacity`), max: 30 },
};
export interface Unique {
  name: string;
  text: string;
  effect: UEffect;
  value: number;
  turn: number;
  elemento?: string; // 🔓 elemento del juego que regala (lista cerrada, Turbotecnología)
}
export interface MinorGod {
  id: string;
  name: string;
  domain: string;
  wants: string;
  color: string;
}
export const MINOR_GODS: MinorGod[] = [
  { id: 'vharul', get name() { return L('Vharul, el Que Susurra en las Rutas', 'Vharul, Whisperer in the Lanes'); }, get domain() { return L('los caminos ocultos y los contrabandistas', 'hidden paths and smugglers'); }, get wants() { return L('secretos y rutas nuevas', 'secrets and uncharted routes'); }, color: '#a78bfa' },
  { id: 'ossiara', get name() { return L('Ossiara de las Mil Bocas', 'Ossiara of the Thousand Mouths'); }, get domain() { return L('el hambre y la abundancia', 'hunger and abundance'); }, get wants() { return L('banquetes y sacrificios de grano', 'feasts and grain sacrifices'); }, color: '#f472b6' },
  { id: 'kethrax', get name() { return L('Kethrax, Herrero del Vacío', 'Kethrax, Smith of the Void'); }, get domain() { return L('el metal que canta y las naves', 'singing metal and voidships'); }, get wants() { return L('adamantium y naves rotas', 'adamantium and broken hulls'); }, color: '#fb923c' },
  { id: 'lumen', get name() { return L('La Llama Sin Nombre', 'The Nameless Flame'); }, get domain() { return L('la memoria de los mundos muertos', 'the memory of dead worlds'); }, get wants() { return L('conocimiento y ruinas', 'knowledge and ruins'); }, color: '#facc15' },
  { id: 'mordrae', get name() { return L('Mordrae, Madre de las Tormentas', 'Mordrae, Mother of Storms'); }, get domain() { return L('las tormentas disformes', 'Warp storms'); }, get wants() { return L('caos y naves perdidas', 'chaos and lost vessels'); }, color: '#38bdf8' },
  { id: 'sennach', get name() { return L('Sennach el Encadenado', 'Sennach the Chained'); }, get domain() { return L('las cadenas rotas y los esclavos liberados', 'broken chains and freed slaves'); }, get wants() { return L('que liberes mundos', 'you to liberate worlds'); }, color: '#ef4444' },
];
export interface Option {
  label: string;
  res?: Bag;
  research?: number;
  threat?: number;
  labor?: number;
  favor?: number;
  ship?: ShipCls;
  text: string; // lo que pasa
}
export interface Finding {
  id: string;
  sys: string;
  phen: Phenomenon;
  turn: number;
  god?: string;
  mission?: { title: string; text: string; options: Option[] };
  done?: string; // opción elegida
}
export interface EmpState {
  research: number; // conocimiento disponible
  total: number; // conocimiento acumulado (para las revelaciones)
  techs: string[];
  unique: Unique[];
  revelations: number; // revelaciones ganadas (hitos alcanzados)
  findings: Finding[];
  studied: string[]; // sistemas cuyo fenómeno ya se estudió
  gods: Record<string, number>; // favor de los Dioses Menores
  foe: Record<'imperio' | 'tau' | 'orkos', number>; // nivel tecnológico enemigo
  income?: number;
  goal?: string; // investigación en curso
  prog?: number; // puntos acumulados en ella
  since?: number; // turno en que empezó (turnos mínimos de la plantilla)
  queue?: string[]; // cola de investigación (hasta 3): al acabar la actual, empieza la siguiente
}
export function emp(g: GState): EmpState {
  const e = g as GState & { emp?: EmpState & { tree?: number } };
  e.emp ??= { research: 0, total: 0, techs: [], unique: [], revelations: 0, findings: [], studied: [], gods: {}, foe: { imperio: 0, tau: 0, orkos: 0 }, tree: 3 };
  // partidas antiguas: cada tecnología del árbol viejo pasa a su heredera del árbol del Tratado…
  if ((e.emp.tree ?? 0) < 2) {
    e.emp.techs = [...new Set(e.emp.techs.map((id) => LEGACY[id] ?? id))];
    if (e.emp.goal && LEGACY[e.emp.goal]) e.emp.goal = LEGACY[e.emp.goal];
    e.emp.tree = 2;
  }
  // …y del Tratado a la Turbotecnología: la que la incluye; la que no tiene heredera devuelve su conocimiento
  if (e.emp.tree === 2) migrateTurbo(e.emp);
  return e.emp;
}
/** ¿Tienes esta tecnología (o la nueva que incluye a esta vieja)? */
export const has = (id: string, g: GState | null = gstate()) => !!g && (emp(g).techs.includes(id) || (!!GRANTED_BY[id] && emp(g).techs.includes(GRANTED_BY[id])));
/** Árbol del Tratado → Turbotecnología (una vez por partida). */
function migrateTurbo(e: EmpState & { tree?: number }) {
  const known = new Set(BASE_TECHS.map((t) => t.id));
  const keep = new Set<string>();
  for (const id of e.techs) {
    const to = known.has(id) ? id : GRANTED_BY[id];
    if (to) keep.add(to);
  }
  // cada vieja que se queda sin heredera, o que cae en una nueva que ya tenías, devuelve 20 de conocimiento
  let refund = (e.techs.length - keep.size) * 20;
  e.techs = [...keep];
  if (e.goal) {
    const to = known.has(e.goal) ? e.goal : GRANTED_BY[e.goal];
    if (!to || keep.has(to)) {
      refund += e.prog ?? 0;
      e.goal = undefined;
      e.prog = 0;
    } else e.goal = to;
  }
  e.research += Math.max(0, Math.round(refund));
  e.tree = 3;
}
export const uniq = (effect: UEffect, g: GState | null = gstate()) =>
  g
    ? emp(g)
        .unique.filter((u) => u.effect === effect)
        .reduce((a, u) => a + u.value, 0)
    : 0;
export const REVELATIONS = [60, 160, 320, 540, 820];
export const MAX_UNIQUE = 5;

// ───────── multiplicadores que usan los demás módulos ─────────
export function prodMult(k: GRes, g: GState | null = gstate(), sys?: string): number {
  return (1 + uniq('produccion', g) / 100) * statMult(g, statOfRes(k), { sys });
}
export const workersMult = (g: GState | null = gstate()) => statMult(g, 'voluntarios');
export const workersFlat = (g: GState | null = gstate()) => uniq('voluntarios', g);
/** Bodega: en convoyes con ruta activa se suman las sinergias de ruta (extracción e industria encadenadas al transporte). */
export const cargoMult = (g: GState | null = gstate(), ruta = false) => statMult(g, 'carga', { ruta }) + uniq('bodega', g) / 100;
export const speedMult = (g: GState | null = gstate()) => statMult(g, 'velocidad') + uniq('velocidad', g) / 100;
export const shipCostMult = (g: GState | null = gstate()) => lessMult(g, 'coste_naves');
export const safeLane = (g: GState | null = gstate()) => (has('enlaces_blindados', g) ? 5 : 3);
export const alarmCut = (g: GState | null = gstate()) => (has('balizas_silenciosas', g) ? 1 : 0);
export const alarmMult = (g: GState | null = gstate()) => lessMult(g, 'sigilo');
export const threatDecay = (g: GState | null = gstate()) => 1 + (has('velo_del_rey', g) ? 1 : 0) + uniq('velo', g);
export const navalBonus = (g: GState | null = gstate()) => ({ hp: Math.round(statPct(g, 'casco')) + uniq('casco', g), hit: Math.round(statPct(g, 'punteria')) });
export const groundBonus = (g: GState | null = gstate()) => statPct(g, 'asalto') / 100 + uniq('tierra', g) / 100;
export const armyBonus = (g: GState | null = gstate()) => (has('capsulas_desembarco', g) ? 1 : 0);
export const probeTurns = (g: GState | null = gstate()) => (has('sondas_del_vacio', g) ? 10 : 5);
export const probeCostMult = (g: GState | null = gstate()) => (has('sondas_del_vacio', g) ? 0.5 : 1);
export const foeLevel = (fac: string, g: GState | null = gstate()) => (g && (fac === 'imperio' || fac === 'tau' || fac === 'orkos') ? emp(g).foe[fac] : 0);

// ───────── conocimiento ─────────
const PHEN_K: Record<Phenomenon, number> = { grieta: 3, veta: 2, ruina: 2.5, nebulosa: 1.5, pecio: 2 };
/** Fuentes de conocimiento por turno. */
export function researchSources(g: GState): { labs: number; ships: number; cols: number; total: number } {
  const gal = galaxy(g);
  let labs = 0;
  let cols = 0; // 🏘 cada colonia aporta 1 de conocimiento (escuelas libres, Turbotecnología)
  const net = network(g);
  const goldOk = (g.res.oro ?? 0) > 0;
  const goodsOk = (g.res.bienes ?? 0) > 0;
  for (const s of gal.systems) {
    if (ownerOf(g, s.id) !== 'anarquia') continue;
    let sys = 0;
    let libs = 0;
    for (const b of s.bodies)
      for (const i of instOf(g, s.id, b.id)) {
        // sin anomalía (laboratorio de colonia, Lectura del Empíreo) rinde la mitad
        if (i.k === 'laboratorio') sys += i.lvl * 2 * (b.phenomenon ? PHEN_K[b.phenomenon] : 1) * (b.kind === 'anomalia' || warpSpot(g, s.id, b) ? 1 : 0.5);
        // el centro rinde según lo que le llega: fuera de la red, o sin oro o sin bienes, mucho menos
        if (i.k === 'centro') sys += i.lvl * 4 * (net.has(s.id) ? 1 : 0.4) * (goldOk ? 1 : 0.5) * (goodsOk ? 1 : 0.6);
        if (i.k === 'biblioteca') ((sys += i.lvl * 2), (libs += i.lvl));
        if (i.k === 'colonia') cols += 1;
      }
    labs += sys * (1 + Math.min(0.75, 0.25 * libs)) * budgetMult(g, 'ciencia');
  }
  labs += postsResearch(g); // puestos avanzados y tecnología xenos
  let ships = 0;
  for (const f of fl(g).fleets) {
    const n = f.ships.cientifica ?? 0;
    if (!n || f.prog) continue;
    const an = gal.byId[f.at].bodies.find((b) => b.kind === 'anomalia');
    ships += n * (an?.phenomenon ? 1.5 * PHEN_K[an.phenomenon] : 1);
  }
  const mult = statMult(g, 'conocimiento') + uniq('conocimiento', g) / 100;
  const tz = tzeentchResearch(g);
  return { labs: Math.round(labs + tz), ships: Math.round(ships), cols, total: Math.round((labs + tz + ships + cols) * mult) };
}

/** Puntos que cuesta una investigación: crece con cada tecnología que ya tienes. */
/** Puntos que cuesta una investigación: el base de su tier, un 4 % más por cada tecnología que ya tienes (partidas de ~250 turnos). */
export const techCost = (t: Tech, g: GState | null = gstate()) => (t.eff ? t.cost : Math.round(t.cost * (1 + 0.04 * (g ? emp(g).techs.filter((x) => !x.startsWith('ef:')).length : 0))));
export function researchBlock(g: GState, id: string): string | null {
  const t = techDef(id, g);
  const e = emp(g);
  if (!t) return L('No existe.', 'Does not exist.');
  if (e.techs.includes(id)) return L('Ya la tienes.', 'Already researched.');
  if (e.goal === id) return L('Ya está en curso.', 'Already in progress.');
  if (t.minTurn && g.turn < t.minTurn) return L(`No antes del turno ${t.minTurn}.`, `Not before turn ${t.minTurn}.`);
  const gate = tierGate(g, t);
  if (gate) return gate;
  const miss = t.prereq.filter((p) => !e.techs.includes(p));
  if (miss.length) return L(`Primero: ${miss.map((p) => techDef(p, g)?.name ?? p).join(', ')}.`, `Requires first: ${miss.map((p) => techDef(p, g)?.name ?? p).join(', ')}.`);
  if (!canPay(g, t.coste.recursos)) return L(`Para empezarla hacen falta ${bagText(t.coste.recursos)} en Roca Negra.`, `Starting it requires ${bagText(t.coste.recursos)} at Black Rock.`);
  return null;
}
/** Elige la investigación en curso (paga sus recursos al empezar). Si cambias a mitad, conservas la mitad de los puntos y pierdes lo pagado. */
export function research(id: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = researchBlock(g, id);
  if (why) return why;
  const e = emp(g);
  const t = techDef(id, g)!;
  if (e.goal && e.prog) e.prog = Math.floor(e.prog / 2);
  pay(g, t.coste.recursos);
  e.goal = id;
  e.prog ??= 0;
  e.since = g.turn;
  log(g, 'sistema', L(`🔮 Investigación en curso: ${t.name}.`, `🔮 Research started: ${t.name}.`));
  save();
  return null;
}
// ───────── cola de investigación (hasta 3) ─────────
export const QUEUE_MAX = 3;
export const queueOf = (g: GState) => (emp(g).queue ??= []);
export function queueBlock(g: GState, id: string): string | null {
  const e = emp(g);
  const t = techDef(id, g);
  if (!t) return L('No existe.', 'Does not exist.');
  if (e.techs.includes(id)) return L('Ya la tienes.', 'Already researched.');
  if (e.goal === id || queueOf(g).includes(id)) return L('Ya está en marcha o en la cola.', 'Already running or queued.');
  if (queueOf(g).length >= QUEUE_MAX) return L(`La cola está llena (${QUEUE_MAX}).`, `The queue is full (${QUEUE_MAX}).`);
  return null;
}
/** Añade a la cola (si no hay nada en curso, empieza ya). */
export function enqueue(id: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  if (!emp(g).goal && !researchBlock(g, id)) return research(id);
  const why = queueBlock(g, id);
  if (why) return why;
  queueOf(g).push(id);
  save();
  return null;
}
export function unqueue(id: string) {
  const g = gstate();
  if (!g) return;
  emp(g).queue = queueOf(g).filter((x) => x !== id);
  save();
}
/** Empieza la siguiente de la cola que se pueda (las que aún no se pueden se saltan con un aviso). */
function startQueued(g: GState, notes: string[]) {
  const e = emp(g);
  while (!e.goal && queueOf(g).length) {
    const id = queueOf(g).shift()!;
    const t = techDef(id, g);
    const why = researchBlock(g, id);
    if (!t || why) {
      if (t) notes.push(L(`🔮 «${t.name}» sale de la cola: ${why}`, `🔮 “${t.name}” leaves the queue: ${why}`));
      continue;
    }
    pay(g, t.coste.recursos);
    e.goal = id;
    e.prog = 0;
    e.since = g.turn;
    notes.push(L(`🔮 De la cola: empieza «${t.name}».`, `🔮 From the queue: “${t.name}” begins.`));
  }
}

/** ⭐ La recomendada: la Cogitadora mira tu situación y señala una tecnología que puedes empezar ya, con su porqué. */
export function recommendTech(g: GState): { id: string; why: string } | null {
  const opts = researchOptions(g).filter((t) => !t.eff && !queueOf(g).includes(t.id));
  if (!opts.length) return null;
  const e = emp(g);
  const mine = mineSys(g);
  const inc = researchSources(g).total;
  const pirates = fl(g).patrols.filter((p) => (p.fac === 'piratas' || p.fac === 'libre') && !p.civil).length;
  const barren = mine.some((s) => s.bodies.some((b) => b.kind === 'planeta' && b.habit < 35));
  const owned = (r: string) => BASE_TECHS.filter((t) => t.rama === r && e.techs.includes(t.id)).length;
  const score = (t: TechDef): [number, string] => {
    let v = 10 - t.tier * 2 + owned(t.rama) * 1.5; // cerca de abrir el tier siguiente de una rama en la que ya inviertes
    let why = L(`acerca el siguiente tier de ${RAMAS[t.rama].name}`, `brings the next ${RAMAS[t.rama].name} tier closer`);
    if (t.key) (v += 4), (why = L('abre el Tier III de su rama', 'opens its branch’s Tier III'));
    if (inc < 10 && (t.id === 'lectura_empireo' || t.id === 'sondas_del_vacio')) (v += 8), (why = L(`tu conocimiento es bajo (${inc}/turno)`, `your research is low (${inc}/turn)`));
    if (pirates >= 3 && (t.id === 'baterias_costa' || t.id === 'canones_riel')) (v += 6), (why = L(`hay ${pirates} bandas piratas sueltas`, `${pirates} pirate bands roam free`));
    if (barren && (t.id === 'hidroponia_colmena' || t.id === 'respirabilidad_basica')) (v += 6), (why = L('tienes mundos inhóspitos que aprovechar', 'you have barren worlds to exploit'));
    if (mine.length >= 3 && t.id === 'arcologias') (v += 5), (why = L('tus mundos se quedan sin casillas', 'your worlds are running out of slots'));
    if ((t.unlocks ?? []).length) v += 1;
    return [v, why];
  };
  const best = opts.map((t) => ({ t, s: score(t) })).sort((a, b) => b.s[0] - a.s[0])[0];
  return { id: best.t.id, why: best.s[1] };
}
/** Abre el Empíreo con una tecnología señalada (desde un 🔒 de cualquier menú). */
export const TECH_EVENT = 'aw-tecnologia';
export function openTech(id: string) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(TECH_EVENT, { detail: id }));
}

/** La investigación en curso: puntos, coste y turnos que faltan al ritmo actual. */
export function researchNow(g: GState) {
  const e = emp(g);
  const t = e.goal ? techDef(e.goal, g) : null;
  if (!t) return null;
  const cost = techCost(t, g);
  const inc = researchSources(g).total;
  const prog = e.prog ?? 0;
  const minLeft = Math.max(0, (e.since ?? g.turn) + t.coste.turnos - g.turn);
  return { tech: t, prog, cost, inc, minLeft, eta: inc > 0 || prog >= cost ? Math.max(1, minLeft, inc > 0 ? Math.ceil((cost - prog) / inc) : 0) : null };
}
/** ¿Hay alguna investigación disponible para elegir? */
export const researchOptions = (g: GState) => [...allTechs(g), ...effNext(g)].filter((t) => !researchBlock(g, t.id));

/** Fin de turno del Empíreo: conocimiento, hallazgos, revelaciones y avance enemigo. */
export function empireoTurn(g: GState): string[] {
  const notes: string[] = [];
  const e = emp(g);
  const gal = galaxy(g);
  const inc = researchSources(g).total;
  e.income = inc;
  e.total += inc;
  if (!e.goal) startQueued(g, notes);
  // el conocimiento llena la investigación en curso; sin ninguna elegida, solo va a la reserva (descifrar, misiones)
  const goal = e.goal ? techDef(e.goal, g) : null;
  if (goal && !e.techs.includes(goal.id)) {
    e.prog = (e.prog ?? 0) + inc;
    const cost = techCost(goal, g);
    // la plantilla fija unos turnos mínimos de desarrollo
    if (e.prog >= cost && g.turn + 1 >= (e.since ?? 0) + goal.coste.turnos) {
      e.research += e.prog - cost;
      e.techs.push(goal.id);
      completeMilestone(g, researchMilestone(goal.id));
      e.goal = undefined;
      e.prog = 0;
      const use = goal.usos.filter((u) => u.tipo !== 'regla');
      notes.push(
        L(
          `🔮 Investigación completada: ${goal.name}. ${goal.text}.${use.length ? ` Ya puedes usarla: ${use.map((u) => `${USO_TIPOS[u.tipo]} «${u.nombre}»`).join(', ')}.` : ''}${queueOf(g).length ? '' : ' Elige la siguiente en el Empíreo.'}`,
          `🔮 Research complete: ${goal.name}. ${goal.text}.${use.length ? ` Now available: ${use.map((u) => `${USO_TIPOS[u.tipo]} "${u.nombre}"`).join(', ')}.` : ''}${queueOf(g).length ? '' : ' Pick the next one in the Empyrean.'}`,
        ),
      );
      log(g, 'sistema', L(`🔮 Investigada: ${goal.name}.`, `🔮 Researched: ${goal.name}.`));
      startQueued(g, notes);
    }
  } else {
    e.goal = undefined;
    e.research += inc;
  }
  // hallazgos: la primera vez que una nave científica estudia un fenómeno
  for (const f of fl(g).fleets) {
    if (!f.ships.cientifica || f.prog || e.studied.includes(f.at)) continue;
    const an = gal.byId[f.at].bodies.find((b) => b.kind === 'anomalia');
    if (!an?.phenomenon) continue;
    e.studied.push(f.at);
    let h = g.seed ^ g.turn;
    for (const ch of f.at) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const god = h % 100 < 45 ? MINOR_GODS[h % MINOR_GODS.length].id : undefined;
    e.findings.push({ id: `h${g.turn}-${f.at}`, sys: f.at, phen: an.phenomenon, turn: g.turn, god });
    notes.push(
      L(
        `🔭 La nave científica de ${f.name} hace un hallazgo en ${gal.byId[f.at].name} (${PHENOMENA[an.phenomenon].name})${god ? '. Algo te observa desde el otro lado.' : '.'}`,
        `🔭 ${f.name}’s science ship makes a discovery at ${gal.byId[f.at].name} (${PHENOMENA[an.phenomenon].name})${god ? '. Something watches from the other side.' : '.'}`,
      ),
    );
    log(g, 'sistema', L(`🔭 Hallazgo en ${gal.byId[f.at].name}.`, `🔭 Discovery at ${gal.byId[f.at].name}.`));
  }
  // revelaciones
  while (e.revelations < REVELATIONS.length && e.total >= REVELATIONS[e.revelations]) {
    e.revelations += 1;
    notes.push(L('✨ El Empíreo se abre: hay una REVELACIÓN esperándote (menú Empíreo).', '✨ The Empyrean parts: a REVELATION awaits you (Empyrean menu).'));
  }
  // las facciones enemigas avanzan: con el tiempo y con tu Amenaza
  if (g.turn % 40 === 0)
    for (const k of ['imperio', 'tau', 'orkos'] as const) {
      e.foe[k] += 1 + (k === 'imperio' && g.threat >= 20 ? 1 : 0);
      if (k === 'imperio') notes.push(L(`⚙ Los Adeptus Mechanicus refuerzan al Imperio: nivel tecnológico ${e.foe[k]}.`, `⚙ The Adeptus Mechanicus reinforces the Imperium: tech level ${e.foe[k]}.`));
    }
  return notes;
}
export const pendingRevelations = (g: GState) => emp(g).revelations - emp(g).unique.length;

// ───────── DeepSeek ─────────
async function ask(system: string, user: unknown, max = 700): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system, user: JSON.stringify(user), max }),
      signal: AbortSignal.timeout(90000),
    });
    const d = (await r.json()) as { content?: string };
    return r.ok && d.content ? (JSON.parse(d.content) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
const clip = (s: unknown, n: number) =>
  String(s ?? '')
    .trim()
    .slice(0, n);
const num = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));

const uniqueSystem = () =>
  getLang() === 'en'
    ? `You are the EMPYREAN, the Warp of Warhammer 40,000, revealing a UNIQUE, unrepeatable technology to The Anarchist Wind, an anarchist Chaos Space Marine warband liberating worlds from the Imperium, T'au, and Orks. Invent an original technology with an evocative name and a short lore blurb (2 sentences) blending arcane science, the Warp, and anarchism. Pick its effect ONLY from this list: produccion, casco, velo, voluntarios, velocidad, conocimiento, tierra, bodega. It also opens ONE game element: pick its key ONLY from "elementos_bloqueados" (the one that best fits the lore), or null if the list is empty. Consider the crusade state and already-revealed unique technologies (avoid repeating effects if possible). Never use real-world names. Write values in English.
Reply ONLY with JSON: {"nombre":"...","leyenda":"...","efecto":"one from the list","elemento":"key from elementos_bloqueados"}`
    : `Eres el EMPÍREO, la disformidad de Warhammer 40.000, revelando una tecnología ÚNICA e irrepetible a The Anarchist Wind, una legión de Marines del Caos anarquistas que libera mundos del Imperio, los T'au y los orkos. Inventa una tecnología original, con nombre evocador y una leyenda breve (2 frases) que mezcle ciencia arcana, disformidad y anarquismo. Elige su efecto SOLO de esta lista: produccion, casco, velo, voluntarios, velocidad, conocimiento, tierra, bodega. Además abre UN elemento del juego: elige su clave SOLO de "elementos_bloqueados" (el que mejor case con la leyenda), o null si la lista está vacía. Tenla en cuenta: el estado de la cruzada que te pasan y las tecnologías únicas que ya existen (no repitas efecto si puedes evitarlo). Nunca uses nombres reales. Español.
Responde SOLO con JSON: {"nombre":"...","leyenda":"...","efecto":"una de la lista","elemento":"clave de elementos_bloqueados"}`;
const fallbackUniques = (): { nombre: string; leyenda: string; efecto: UEffect }[] => [
  { nombre: L('El Telar de las Asambleas', 'The Loom of Assemblies'), leyenda: L('Un cogitador que teje las decisiones de mil comunas en un solo pulso. Nadie manda; todo funciona.', 'A cogitator weaving the decisions of a thousand communes into a single pulse. No one rules; everything works.'), efecto: 'produccion' },
  { nombre: L('Casco de Hueso Cantor', 'Singing-Bone Hull'), leyenda: L('Aleación crecida en la disformidad que se cierra sobre sus heridas entonando himnos prohibidos.', 'Warp-grown alloy that seals over its wounds while chanting forbidden hymns.'), efecto: 'casco' },
  { nombre: L('El Silencio de Vharul', 'The Silence of Vharul'), leyenda: L('Las naves aprenden a no existir para los augures imperiales. Solo un murmullo en los registros.', 'Ships learn not to exist to Imperial augurs. Only a whisper in the logs.'), efecto: 'velo' },
  { nombre: L('La Llamada de las Cadenas Rotas', 'Call of the Broken Chains'), leyenda: L('Una onda psíquica que despierta a los oprimidos en mil mundos. Vienen sin que nadie les llame.', 'A psychic wave waking the oppressed across a thousand worlds. They come unbidden.'), efecto: 'voluntarios' },
  { nombre: L('Velas de Tormenta', 'Storm Sails'), leyenda: L('Las corrientes del Empíreo empujan a quien no tiene amo. La tiranía, siempre a contraviento.', 'The currents of the Empyrean carry those without masters. Tyranny forever sails into a headwind.'), efecto: 'velocidad' },
];
/** Revela una tecnología única (DeepSeek). Devuelve la tecnología o un error. */
export async function reveal(snapshot: unknown): Promise<Unique | string> {
  const g0 = gstate();
  if (!g0) return L('No hay cruzada.', 'No active crusade.');
  if (pendingRevelations(g0) <= 0) return L('No hay revelaciones pendientes.', 'No revelations pending.');
  if (emp(g0).unique.length >= MAX_UNIQUE) return L('El Empíreo ya ha dicho todo lo que tenía que decir.', 'The Empyrean has already spoken all it had to say.');
  const existing = emp(g0).unique.map((u) => ({ nombre: u.name, efecto: u.effect }));
  const offer = lockedElements(g0, 2);
  const r = await ask(uniqueSystem(), { estado: snapshot, ya_reveladas: existing, elementos_bloqueados: Object.fromEntries(offer.map((k) => [k, ELEMENTS[k]?.name ?? k])) });
  const g = gstate();
  if (!g || pendingRevelations(g) <= 0) return L('No hay revelaciones pendientes.', 'No revelations pending.');
  const fbs = fallbackUniques();
  const fb = fbs[emp(g).unique.length % fbs.length];
  const eff = (r && (Object.keys(UEFFECT) as UEffect[]).includes(r.efecto as UEffect) ? r.efecto : fb.efecto) as UEffect;
  // 🔓 el elemento: el que elija DeepSeek si está en la lista cerrada; si no, uno de la lista por la semilla
  const still = lockedElements(g, 2);
  const el = still.includes(String(r?.elemento)) ? String(r!.elemento) : still.length ? still[(g.seed + emp(g).unique.length * 7) % still.length] : undefined;
  const u: Unique = { name: clip(r?.nombre, 60) || fb.nombre, text: clip(r?.leyenda, 300) || fb.leyenda, effect: eff, value: UEFFECT[eff].max, turn: g.turn, ...(el ? { elemento: el } : {}) };
  emp(g).unique.push(u);
  log(g, 'sistema', L(`✨ Revelación: ${u.name} (${UEFFECT[eff].text(u.value)}${el ? ` · desbloquea ${ELEMENTS[el].sign} ${ELEMENTS[el].name}` : ''}).`, `✨ Revelation: ${u.name} (${UEFFECT[eff].text(u.value)}${el ? ` · unlocks ${ELEMENTS[el].sign} ${ELEMENTS[el].name}` : ''}).`));
  save();
  return u;
}

const missionSystem = () =>
  getLang() === 'en'
    ? `You are the narrator of the Great Crusade of The Anarchist Wind (anarchist Chaos Space Marines, Warhammer 40,000). A science ship made a discovery inside a Warp phenomenon. Write a short side mission with an intriguing moral or strategic DILEMMA (no obvious choices): a title, a situation (3-4 sentences, grimdark tone with dry irony), and 2-3 choices. If a Minor God is provided, weave them in: they want something and offer something. Each choice has consequences ONLY from this list, with small numbers: recursos (ceramita, alimentos, agua, armas, explosivos, oro, diamantes, adamantium, materia; -30..+40 each), conocimiento (-20..+40), amenaza (-5..+8), mano_de_obra (-5..+8), favor (of the Minor God, -3..+3), and nave (optional: corbeta, destructor, or cientifica). Nothing should be free: good gains carry a cost. Never use real-world names. Write user-facing text in English, keeping the JSON keys exact.
Reply ONLY with JSON: {"titulo":"...","texto":"...","opciones":[{"etiqueta":"...","consecuencia":"what happens, 1 sentence","recursos":{"oro":10},"conocimiento":0,"amenaza":0,"mano_de_obra":0,"favor":0,"nave":null}]}`
    : `Eres el narrador de la Gran Cruzada de The Anarchist Wind (Marines del Caos anarquistas, Warhammer 40.000). Una nave científica ha hecho un hallazgo en un fenómeno de la disformidad. Escribe una misión secundaria breve con un DILEMA moral o estratégico interesante (nada de opciones obvias): un título, una situación (3 o 4 frases, tono grimdark, con ironía) y 2 o 3 opciones. Si te pasan un Dios Menor, inclúyelo: quiere algo y ofrece algo. Cada opción tiene consecuencias SOLO de esta lista, con números pequeños: recursos (ceramita, alimentos, agua, armas, explosivos, oro, diamantes, adamantium, materia; entre -30 y +40 cada uno), conocimiento (-20..+40), amenaza (-5..+8), mano_de_obra (-5..+8), favor (del Dios Menor, -3..+3) y nave (opcional: corbeta, destructor o cientifica). Ninguna opción debe ser gratis: lo bueno cuesta algo. Nunca uses nombres reales. Español.
Responde SOLO con JSON: {"titulo":"...","texto":"...","opciones":[{"etiqueta":"...","consecuencia":"lo que pasa, 1 frase","recursos":{"oro":10},"conocimiento":0,"amenaza":0,"mano_de_obra":0,"favor":0,"nave":null}]}`;
function fallbackMission(f: Finding, god?: MinorGod): Finding['mission'] {
  const where = PHENOMENA[f.phen].name.toLowerCase();
  return god
    ? {
        title: L(`La voz en la ${where}`, `The voice in the ${where}`),
        text: L(
          `${god.name}, señor de ${god.domain}, se asoma desde la ${where}. Ofrece un don a cambio de ${god.wants}. Los tripulantes ya sueñan con su voz.`,
          `${god.name}, master of ${god.domain}, peers out from the ${where}, offering a boon in exchange for ${god.wants}. The crew already dreams of their voice.`,
        ),
        options: [
          { label: L('Aceptar el trato', 'Accept the bargain'), res: x100({ materia: 10, oro: -15 }), research: 25, favor: 2, threat: 1, text: L('El dios sonríe con demasiados dientes.', 'The god smiles with far too many teeth.') },
          { label: L('Rechazarlo y sellar la grieta', 'Refuse and seal the rift'), research: 10, favor: -2, labor: -2 * ECO, text: L('Algunos tripulantes no despiertan del sueño.', 'Some crew members never wake from the dream.') },
        ],
      }
    : {
        title: L(`Ecos en la ${where}`, `Echoes in the ${where}`),
        text: L(
          `Los sensores captan una estructura imposible dentro de la ${where}. Estudiarla a fondo exige tiempo, gente y riesgo; venderla, solo discreción.`,
          `Sensors detect an impossible structure inside the ${where}. Studying it closely demands time, crew, and risk; selling the coordinates takes only discretion.`,
        ),
        options: [
          { label: L('Estudiarla a fondo', 'Study it in depth'), research: 30, labor: -3 * ECO, text: L('Tres técnicos no vuelven a ser los mismos.', 'Three technicians are never quite the same again.') },
          { label: L('Vender los datos a contrabandistas', 'Sell the data to smugglers'), res: x100({ oro: 25 }), threat: 2, text: L('El oro llega; los rumores, también.', 'The gold arrives; so do the rumors.') },
        ],
      };
}
/** DeepSeek escribe la misión de un hallazgo. */
export async function investigate(id: string, snapshot: unknown): Promise<string | null> {
  const g0 = gstate();
  const f0 = g0 && emp(g0).findings.find((x) => x.id === id);
  if (!g0 || !f0) return L('Ese hallazgo ya no está.', 'That discovery is gone.');
  if (f0.mission) return null;
  const god = MINOR_GODS.find((x) => x.id === f0.god);
  const gal = galaxy(g0);
  const r = await ask(missionSystem(), {
    sistema: gal.byId[f0.sys].name,
    fenomeno: PHENOMENA[f0.phen].name,
    descripcion: PHENOMENA[f0.phen].text,
    dios_menor: god ? { nombre: god.name, dominio: god.domain, quiere: god.wants, favor_actual: emp(g0).gods[god.id] ?? 0 } : null,
    estado: snapshot,
  });
  const g = gstate();
  const f = g && emp(g).findings.find((x) => x.id === id);
  if (!g || !f) return L('Ese hallazgo ya no está.', 'That discovery is gone.');
  const opts = Array.isArray(r?.opciones) ? (r!.opciones as Record<string, unknown>[]).slice(0, 3) : [];
  if (r && opts.length >= 2) {
    f.mission = {
      title: clip(r.titulo, 80) || L('Un hallazgo', 'A discovery'),
      text: clip(r.texto, 700),
      options: opts.map((o) => {
        const res: Bag = {};
        const rr = (o.recursos ?? {}) as Record<string, unknown>;
        for (const k of GRES) if (rr[k] !== undefined) res[k] = num(rr[k], -30, 40) * ECO;
        const ship = ['corbeta', 'destructor', 'cientifica'].includes(String(o.nave)) ? (String(o.nave) as ShipCls) : undefined;
        return {
          label: clip(o.etiqueta, 80) || L('Elegir', 'Choose'),
          text: clip(o.consecuencia, 200),
          res,
          research: num(o.conocimiento, -20, 40),
          threat: num(o.amenaza, -5, 8),
          labor: num(o.mano_de_obra, -5, 8) * ECO,
          favor: god ? num(o.favor, -3, 3) : 0,
          ship,
        };
      }),
    };
  } else f.mission = fallbackMission(f, god);
  save();
  return null;
}
/** Elige una opción del dilema y aplica sus consecuencias. */
export function choose(id: string, idx: number, addShip: (sys: string, cls: ShipCls) => void): string[] {
  const g = gstate();
  const f = g && emp(g).findings.find((x) => x.id === id);
  if (!g || !f?.mission || f.done) return [];
  const o = f.mission.options[idx];
  if (!o) return [];
  const e = emp(g);
  const notes = [`${f.mission.title}: «${o.label}». ${o.text}`];
  for (const [k, v] of Object.entries(o.res ?? {})) g.res[k as GRes] = Math.max(0, g.res[k as GRes] + (v ?? 0));
  if (o.research) ((e.research = Math.max(0, e.research + o.research)), (e.total += Math.max(0, o.research)));
  if (o.threat) g.threat = Math.max(0, g.threat + o.threat);
  const ex = g as GState & { eco?: { labor: number } };
  if (o.labor && ex.eco) ex.eco.labor = Math.max(0, ex.eco.labor + o.labor);
  if (f.god && o.favor) e.gods[f.god] = (e.gods[f.god] ?? 0) + o.favor + (o.favor > 0 && has('pacto_menor', g) ? 1 : 0);
  if (o.ship) addShip(f.sys, o.ship);
  const parts = [
    ...Object.entries(o.res ?? {})
      .filter(([, v]) => v)
      .map(([k, v]) => `${(v ?? 0) > 0 ? '+' : ''}${v} ${GRES_INFO[k as GRes].sign}`),
    o.research ? `${o.research > 0 ? '+' : ''}${o.research} 🔮` : '',
    o.threat ? `${o.threat > 0 ? '+' : ''}${o.threat} ${L('Amenaza', 'Threat')}` : '',
    o.labor ? `${o.labor > 0 ? '+' : ''}${o.labor} 👥` : '',
    f.god && o.favor ? `${o.favor > 0 ? '+' : ''}${o.favor} ${L('favor de', 'favor with')} ${MINOR_GODS.find((x) => x.id === f.god)?.name.split(',')[0]}` : '',
    o.ship ? `+1 ${o.ship}` : '',
  ].filter(Boolean);
  if (parts.length) notes.push(parts.join(' · '));
  f.done = o.label;
  // los Dioses Menores con mucho favor dan un regalo; con poco, una maldición
  if (f.god) {
    const fav = e.gods[f.god] ?? 0;
    const god = MINOR_GODS.find((x) => x.id === f.god)!;
    if (fav >= 5) {
      e.gods[f.god] = 1;
      e.research += 40;
      notes.push(L(`🎁 ${god.name} te bendice: +40 🔮.`, `🎁 ${god.name} blesses you: +40 🔮.`));
    } else if (fav <= -4) {
      e.gods[f.god] = 0;
      g.threat += 4;
      notes.push(L(`🩸 ${god.name} te maldice: tus rutas brillan en los augures imperiales (+4 Amenaza).`, `🩸 ${god.name} curses you: your lanes blaze on Imperial augurs (+4 Threat).`));
    }
  }
  log(g, 'sistema', notes[0]);
  save();
  return notes;
}

/** Lo que Circe y los dioses ven del Empíreo. */
export function empSnapshot(g: GState) {
  const e = emp(g);
  return {
    conocimiento: e.research,
    conocimiento_por_turno: e.income ?? 0,
    tecnologias: e.techs.map((id) => techDef(id, g)?.name ?? id),
    tecnologias_unicas: e.unique.map((u) => `${u.name}: ${UEFFECT[u.effect].text(u.value)}`),
    hallazgos_sin_resolver: e.findings.filter((f) => !f.done).length,
    dioses_menores: Object.entries(e.gods).map(([id, v]) => `${MINOR_GODS.find((x) => x.id === id)?.name}: favor ${v}`),
    nivel_tecnologico_enemigo: e.foe,
    // Turbotecnología: lo que ya puedes usar, lo que está en cola y lo que recomienda la Cogitadora
    elementos_desbloqueados: Object.keys(ELEMENTS)
      .filter((k) => unlockTech(k) && unlocked(g, k))
      .map((k) => ELEMENTS[k].name),
    cola: queueOf(g).map((id) => techDef(id, g)?.name ?? id),
    recomendada: ((r) => (r ? `${techDef(r.id, g)?.name}: ${r.why}` : null))(recommendTech(g)),
  };
}
export const shipsWithScience = (g: GState) => fl(g).fleets.filter((f) => (f.ships.cientifica ?? 0) > 0 && shipCount(f));

// ───────── usar lo investigado: equipar, legislar, forjar ─────────
/** Equipa una mejora de vehículos, una herramienta de trabajo o un arma nueva en todo el imperio (se paga una vez en Roca Negra). */
export function equipBlock(g: GState, id: string): string | null {
  const u = equipable(g).find((x) => x.id === id);
  if (!u) return L('Aún no está desbloqueada.', 'Not unlocked yet.');
  if (isEquipped(g, id)) return L('Ya está equipada.', 'Already equipped.');
  return canPay(g, u.coste ?? {}) ? null : L(`Necesitas ${bagText(u.coste ?? {})} en Roca Negra.`, `You need ${bagText(u.coste ?? {})} at Black Rock.`);
}
export function equip(id: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = equipBlock(g, id);
  if (why) return why;
  const u = equipable(g).find((x) => x.id === id)!;
  pay(g, u.coste ?? {});
  tec(g).equipped.push(id);
  log(g, 'sistema', L(`🔧 Equipado en todo el imperio: ${u.nombre}.`, `🔧 Equipped empire-wide: ${u.nombre}.`));
  save();
  return null;
}
/** Asigna (o retira) una política en un sector: surte efecto tras unos turnos de asamblea. */
export function assignPolicy(sys: string, id: string, on: boolean): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const r = setPolicy(g, sys, id, on);
  if (r) return r;
  const u = usoById(g, id);
  log(g, 'sistema', `⚖ ${on ? L('Política aprobada', 'Policy enacted') : L('Política derogada', 'Policy repealed')} ${L('en', 'at')} ${galaxy(g).byId[sys].name}: ${u?.nombre ?? id}.`);
  save();
  return null;
}
export function forgeBlock(g: GState, tier: number): string | null {
  if (tec(g).forged === g.turn) return L('La fragua ya ha trabajado este turno.', 'The forge has already worked this turn.');
  if (tier > 1 && !allTechs(g).some((t) => t.tier === tier - 1 && emp(g).techs.includes(t.id)))
    return L(`Para forjar una de tier ${tier} necesitas haber investigado alguna de tier ${tier - 1}.`, `To forge a tier ${tier} tech you must first research a tier ${tier - 1} tech.`);
  return canPay(g, forgeCost(tier)) ? null : L(`Encender la fragua cuesta ${bagText(forgeCost(tier))}.`, `Lighting the forge costs ${bagText(forgeCost(tier))}.`);
}
export interface ForgeResult {
  def: TechDef;
  fixes: string[];
  local: boolean;
}
/** Forja una tecnología nueva: DeepSeek rellena la plantilla, el validador la acota y entra en el árbol. Sin DeepSeek, la fragua local. */
export async function forge(rama: Rama, tier: number, intent: string): Promise<ForgeResult | string> {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = forgeBlock(g, tier);
  if (why) return why;
  pay(g, forgeCost(tier));
  tec(g).forged = g.turn;
  save();
  const raw = await ask(FORGE_SYSTEM(), forgeRequest(g, rama, tier, intent), 1200);
  let v = raw ? validateTech({ ...raw, rama, tier }, g) : null;
  let local = false;
  if (!v?.ok) {
    local = true;
    const fixes = v
      ? [L(`DeepSeek no pasó la validación (${v.errors.join(' ')}): forja local.`, `DeepSeek failed validation (${v.errors.join(' ')}): local forge.`)]
      : [L('DeepSeek no responde: forja local.', 'DeepSeek did not respond: local forge.')];
    v = validateTech(localForge(g, rama, tier), g);
    v.fixes = [...fixes, ...v.fixes];
    if (v.def) v.def.origen = 'forja';
  }
  if (!v.ok || !v.def) return L(`La fragua se apaga sin resultado: ${v.errors.join(' ')}`, `The forge goes cold with no result: ${v.errors.join(' ')}`);
  tec(g).custom.push(v.def);
  log(g, 'sistema', L(`⚒ Forjada una tecnología nueva: ${v.def.name} (${RAMAS[rama].name}, tier ${tier}).`, `⚒ Forged a new technology: ${v.def.name} (${RAMAS[rama].name}, tier ${tier}).`));
  save();
  return { def: v.def, fixes: v.fixes, local };
}
