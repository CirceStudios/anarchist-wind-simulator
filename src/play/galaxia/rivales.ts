// 🏛 Fase D1 · LOS IMPERIOS RIVALES: cada facción (Imperio, t'au, orkos) tiene tesoro, ingresos por sistema,
// mantenimiento de su flota, astilleros e investigación. Cada turno su CONSEJO DE MANDO (DeepSeek, en el papel del
// caudillo) elige qué hacer de un menú de acciones legales con su coste: reclutar guarniciones, botar y reforzar
// flotas, levantar astilleros, investigar, colonizar o ahorrar. Lo que decide tras el turno N se ejecuta al cerrar
// el N+1 (determinista y repetible). Sin DeepSeek decide una IA local según la personalidad del caudillo.
import { galaxy, gstate, log, ownerOf, save, type GRes, type GState, garrisonOf } from './estado';
import { ECO } from './escala';
import { other, type Fac } from './gen';
import { armada, fl, type Patrol } from './flotas';
import { atPeace, LEADER, RIVALS, type Rival } from './diplomacia';
import { ag, personaContext, personaOf } from './agentes';
import { emp } from './empireo';
import { esp } from './espionaje';

type Bag = Partial<Record<GRes, number>>;
export type ActKind = 'guarnicion' | 'flota' | 'reforzar' | 'astillero' | 'investigar' | 'colonizar' | 'ahorrar';
export const ACT: Record<ActKind, { name: string; sign: string; units: number }> = {
  guarnicion: { name: 'Reclutar guarnición', sign: '🛡', units: 12 * ECO },
  flota: { name: 'Botar una flota', sign: '⚓', units: 26 * ECO },
  reforzar: { name: 'Reforzar una flota', sign: '🔧', units: 8 * ECO },
  astillero: { name: 'Levantar o ampliar astillero', sign: '🏗', units: 35 * ECO },
  investigar: { name: 'Investigar', sign: '🔬', units: 25 * ECO },
  colonizar: { name: 'Colonizar', sign: '🚩', units: 20 * ECO },
  ahorrar: { name: 'Ahorrar', sign: '💰', units: 0 },
};
/** De qué vive cada facción (y en qué paga). */
export const MIX: Record<Rival, Bag> = {
  imperio: { ceramita: 0.4, armas: 0.3, oro: 0.2, alimentos: 0.1 },
  tau: { ceramita: 0.3, materia: 0.25, oro: 0.3, diamantes: 0.15 },
  orkos: { armas: 0.4, explosivos: 0.3, ceramita: 0.2, oro: 0.1 },
};
export const MAX_ACTS = 3;
const UPKEEP_STR = 45; // por punto de fuerza de flota y turno
const UPKEEP_GAR = 10; // por punto de guarnición por encima de 2
const TECH_STEPS = 4; // investigaciones para subir un nivel
const TECH_CAP = 6;
const PATROL_MAX = 9;
const COL_GAP = 3; // turnos entre colonias

export interface Act {
  id: string;
  kind: ActKind;
  target?: string; // sistema o patrulla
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
  orders?: { turn: number; ids: string[]; dia?: string; ia: boolean };
  log: { turn: number; text: string; vis: boolean }[];
}
const units = (b: Bag) => Object.values(b).reduce((a: number, v) => a + (v ?? 0), 0);
export const costIn = (f: Rival, u: number): Bag => Object.fromEntries(Object.entries(MIX[f]).map(([k, w]) => [k, Math.round((u * (w ?? 0)) / 10) * 10]));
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
export const incomeOf = (g: GState, f: Rival) => Math.round(ownSys(g, f).reduce((a, s) => a + (0.35 + s.wealth / 180) * ECO, 0));
export const upkeepOf = (g: GState, f: Rival) =>
  fl(g)
    .patrols.filter((p) => p.fac === f)
    .reduce((a, p) => a + p.str * UPKEEP_STR, 0) + ownSys(g, f).reduce((a, s) => a + Math.max(0, garrisonOf(g, s.id) - 2) * UPKEEP_GAR, 0);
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
    .filter((x) => garrisonOf(g, x.id) < 8)
    .map((x) => {
      const border = nbrs(g, x.id).some((n) => ownerOf(g, n) !== f && ownerOf(g, n) !== 'libre');
      const mine = nbrs(g, x.id).some((n) => ownerOf(g, n) === 'anarquia');
      return { x, v: (border ? 2 : 0) + (mine ? 2 : 0) + (x.capital ? 1.5 : 0) + (garrisonOf(g, x.id) < 2 ? 1.5 : 0) - garrisonOf(g, x.id) / 4 };
    })
    .sort((a, b) => b.v - a.v || a.x.id.localeCompare(b.x.id))
    .slice(0, 4)
    .forEach(({ x, v }) =>
      add({ id: `guarnicion:${x.id}`, kind: 'guarnicion', target: x.id, text: `+1 de guarnición en ${x.name} (tiene ${garrisonOf(g, x.id)})`, score: 1 + v + t.paranoia / 25 + t.honor / 60 }),
    );
  // flotas nuevas desde un astillero
  const pats = fl(g).patrols.filter((p) => p.fac === f);
  const yards = Object.entries(s.yards).filter(([id]) => ownerOf(g, id) === f);
  const fleetCap = 3 + yards.reduce((a, [, l]) => a + 2 * l, 0);
  if (pats.length < fleetCap)
    yards
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .forEach(([id, lvl]) =>
        add({
          id: `flota:${id}`,
          kind: 'flota',
          target: id,
          text: `botar una flota de fuerza ${2 + lvl} en el astillero de ${gal.byId[id].name}`,
          score: 1.5 + t.agresion / 20 + t.ambicion / 40 + (war ? 1.5 : 0) - pats.length / 6,
        }),
      );
  // reforzar las flotas más flojas que estén en casa
  pats
    .filter((p) => !p.goal && p.str < PATROL_MAX && ownerOf(g, p.at) === f)
    .sort((a, b) => a.str - b.str || a.id.localeCompare(b.id))
    .slice(0, 2)
    .forEach((p) =>
      add({
        id: `reforzar:${p.id}`,
        kind: 'reforzar',
        target: p.id,
        text: `+1 de fuerza a la flota de ${gal.byId[p.at].name} (fuerza ${p.str})`,
        score: 1 + t.agresion / 30 + (p.str < 3 ? 1 : 0) - p.str / 5,
      }),
    );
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
      text: lvl ? `ampliar el astillero de ${yardSite.name} a nivel ${lvl + 1}` : `levantar un astillero en ${yardSite.name}`,
      score: 0.8 + t.ambicion / 25 + t.codicia / 60 - Object.keys(s.yards).length / 3,
    });
  }
  // investigación (sube su nivel tecnológico: cascos y armas)
  if ((emp(g).foe[f] ?? 0) < TECH_CAP)
    add({
      id: 'investigar',
      kind: 'investigar',
      text: `investigar (${s.tech}/${TECH_STEPS} hacia el nivel tecnológico ${(emp(g).foe[f] ?? 0) + 1})`,
      score: 1.6 + t.ambicion / 30 + (f === 'tau' ? 1.5 : 0) + (f === 'orkos' ? -0.5 : 0),
    });
  // colonizar sistemas libres vecinos (sin flota anarquista de guerra en órbita)
  const free = new Set<string>();
  for (const x of own) for (const n of nbrs(g, x.id)) if (ownerOf(g, n) === 'libre' && !gal.byId[n].capital && (g.turn >= 40 || gal.byId[n].region !== 'anarquia')) free.add(n);
  // cada colonia cuesta más cuanto mayor es el imperio, y entre colonia y colonia hay un respiro
  const colU = Math.round(ACT.colonizar.units * (1 + own.length / 30));
  if (g.turn - (s.lastCol ?? -9) >= COL_GAP)
    [...free]
      .filter((id) => !fl(g).fleets.some((x) => x.at === id && armada(x) > 0) && !garrisonOf(g, id))
      .sort((a, b) => gal.byId[b].wealth - gal.byId[a].wealth || a.localeCompare(b))
      .slice(0, 2)
      .forEach((id) =>
        add({
          id: `colonizar:${id}`,
          kind: 'colonizar',
          target: id,
          u: colU,
          text: `colonizar ${gal.byId[id].name} (riqueza ${gal.byId[id].wealth})`,
          score: 1 + t.ambicion / 20 + t.codicia / 40 + gal.byId[id].wealth / 50,
        }),
      );
  add({ id: 'ahorrar', kind: 'ahorrar', text: 'ahorrar: no gastar este turno', score: 0.5 + t.codicia / 40 });
  return out;
}

// ───────── ejecución ─────────
function apply(g: GState, f: Rival, a: Act, vis: Set<string>): string | null {
  const gal = galaxy(g);
  const s = rv(g)[f];
  const L = LEADER[f].name;
  const seen = !!a.target && vis.has(a.target);
  switch (a.kind) {
    case 'guarnicion':
      g.garrison[a.target!] = Math.min(8, garrisonOf(g, a.target!) + 1);
      return `${L} refuerza la guarnición de ${gal.byId[a.target!].name}.`;
    case 'flota': {
      const lvl = s.yards[a.target!] ?? 1;
      const p: Patrol = { id: `pr${f[0]}${g.turn}${fl(g).next++}`, fac: f, at: a.target!, str: 2 + lvl };
      fl(g).patrols.push(p);
      return `${L} bota una flota de fuerza ${p.str} en ${gal.byId[a.target!].name}.`;
    }
    case 'reforzar': {
      const p = fl(g).patrols.find((x) => x.id === a.target);
      if (!p) return null;
      p.str = Math.min(PATROL_MAX, p.str + 1);
      return `${L} refuerza su flota de ${gal.byId[p.at].name} (fuerza ${p.str}).`;
    }
    case 'astillero':
      s.yards[a.target!] = (s.yards[a.target!] ?? 0) + 1;
      return `${L} ${s.yards[a.target!] > 1 ? 'amplía' : 'levanta'} un astillero en ${gal.byId[a.target!].name} (nivel ${s.yards[a.target!]}).`;
    case 'investigar': {
      s.tech += 1;
      if (s.tech < TECH_STEPS) return `${L} invierte en investigación (${s.tech}/${TECH_STEPS}).`;
      s.tech = 0;
      emp(g).foe[f] = (emp(g).foe[f] ?? 0) + 1;
      return `⚙ ${L} alcanza el nivel tecnológico ${emp(g).foe[f]}: sus naves son más duras.`;
    }
    case 'colonizar':
      if (ownerOf(g, a.target!) !== 'libre') return null;
      g.owner[a.target!] = f as Fac;
      g.garrison[a.target!] = 1;
      s.lastCol = g.turn;
      if (g.explored.includes(a.target!) && seen) g.known[a.target!] = f as Fac;
      return `🚩 ${L} coloniza ${gal.byId[a.target!].name}.`;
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
  const ranked = [...menu].sort((a, b) => b.score + (hash(g.seed, g.turn, a.id) % 100) / 200 - (a.score + (hash(g.seed, g.turn, b.id) % 100) / 200));
  const net = Math.max(1, incomeOf(g, f) - upkeepOf(g, f));
  for (const a of ranked) {
    if (picks.length >= 2) break;
    if (a.kind === 'ahorrar') break; // ahorrar va antes que lo que queda: para aquí
    if (used.has(a.kind) && a.kind !== 'guarnicion') continue;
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
    s.inc = incomeOf(g, f);
    s.upkeep = upkeepOf(g, f);
    gain(s, costIn(f, s.inc));
    spend(s, costIn(f, s.upkeep));
    // en números rojos: desmantelan naves
    if (units(s.res) < 0 || Object.values(s.res).some((v) => (v ?? 0) < -10 * ECO)) {
      const p = fl(g)
        .patrols.filter((x) => x.fac === f && !x.goal)
        .sort((a, b) => b.str - a.str)[0];
      if (p) {
        p.str -= 1;
        if (p.str <= 0) fl(g).patrols = fl(g).patrols.filter((x) => x !== p);
        s.log = [...s.log, { turn: g.turn, text: `Sin fondos: ${LEADER[f].name} desmantela naves.`, vis: false }].slice(-30);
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
      const text = apply(g, f, a, vis);
      if (!text) continue;
      const seen = (!!a.target && vis.has(a.target)) || a.kind === 'investigar';
      s.log = [...s.log, { turn: g.turn, text, vis: seen }].slice(-30);
      if (seen && (a.kind === 'colonizar' || a.kind === 'astillero' || text.startsWith('⚙'))) notes.push(`🏛 ${text}`);
      if (a.kind === 'colonizar') log(g, 'imperio', text);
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
      .map((p) => `fuerza ${p.str} en ${gal.byId[p.at].name}${p.goal ? ' (en misión)' : ''}`),
    guarnicion_total: own.reduce((a, x) => a + garrisonOf(g, x.id), 0),
    nivel_tecnologico: emp(g).foe[f] ?? 0,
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
Gobiernas tu imperio entero: tesoro, guarniciones, flotas, astilleros, investigación y colonias. Decide como lo haría tu personaje, según tus rasgos, tu agenda, tu rencor y tu plan estratégico. Cuida el tesoro: cada punto de fuerza de flota cuesta ${UPKEEP_STR} por turno de mantenimiento y si te quedas sin fondos desmantelas naves. Elige de 0 a ${MAX_ACTS} acciones de la lista (por su id, en el orden en que quieres pagarlas; solo se hacen las que puedas pagar) y da tu orden del día: 1 o 2 frases, en tu estilo, en español, sin nombres de personas reales.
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
  };
}
