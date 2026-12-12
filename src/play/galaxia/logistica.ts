// 📦 HITO 2 — LOGÍSTICA Y PIRATERÍA
// · Necesidades civiles: cada colonia come, bebe y consume bienes. Un mundo fuera de tu red solo tiene lo que produce
//   y lo que le traen los convoyes; si le falta, crece el descontento y la gente emigra.
// · Convoyes de ida y vuelta: traen lo producido en el mundo aislado y le llevan suministros desde tu red.
// · Piratería desde el turno 4: presión según la cercanía a la zona muerta y la riqueza; la frenan tus naves de
//   batalla (cada clase con su índice de supresión), las baterías y las atalayas.
// · Sondas y naves científicas descubren ruinas (se excavan) y puntos de disformidad (se estudian y admiten un
//   puesto de investigación avanzado, que hay que fortificar contra los piratas).
// · Atalayas: puestos de vigilancia en sistemas libres; dan visión a 2 saltos y su guarnición hay que abastecerla.
// Azar propio (semilla + turno + sal): no toca el de las batallas.
import { nearInfluence } from './influencia';
import { L } from '../../i18n';
import { completeMilestone } from './hitosCirce';
import { statMult } from './tecnologia';
import { militaryMult } from './politica';
import { bagText, canPay, galaxy, gstate, GRES_INFO, log, ownerOf, pay, probeScanTurns, refreshFog, save, type GRes, type GState, garrisonOf } from './estado';
import { other } from './gen';
import { ECO, x100 } from './escala';
import { buildersAt, eco, removeInstall, isSurveyed, network, roadsOf, survey } from './economia';
import { fl, piratesAllied, type Fleet, type ShipCls, SHIPS } from './flotas';
import { emp, has } from './empireo';
import { obras } from './obras';

type Bag = Partial<Record<GRes, number>>;
export type SiteKind = 'ruinas' | 'punto';
export const SITE_INFO: Record<SiteKind, { name: string; sign: string; text: string }> = {
  ruinas: {
    get name() { return L('Ruinas arqueológicas', 'Archaeological ruins'); },
    sign: '🏺',
    get text() { return L('Restos de una civilización anterior al Imperio. Una nave científica puede excavarlas: conocimiento, botín y, a veces, tecnología xenos.', 'Remains of a civilization predating the Imperium. A science ship can excavate them: lore, loot, and sometimes xenos tech.'); },
  },
  punto: {
    get name() { return L('Punto de disformidad', 'Warp rift'); },
    sign: '🌀',
    get text() { return L('Un desgarro estable en el Empíreo. Una nave científica puede estudiarlo; después, una nave de construcción puede levantar un puesto de investigación avanzado.', 'A stable tear in the Empyrean. A science ship can study it; afterward, a construction ship can build an advanced research post.'); },
  },
};
/** Índice de supresión de piratería de cada clase de nave (las civiles no suprimen nada). */
export const SUPP: Partial<Record<ShipCls, number>> = { corbeta: 2, destructor: 3, crucero: 3, fragata: 5, fortaleza: 8, acorazado: 9, barcaza: 1 };
export const POST_COST: Bag = x100({ ceramita: 25, oro: 15, diamantes: 3 });
export const POST_FORT: Bag = x100({ ceramita: 10, armas: 10 });
export const WATCH_COST: Bag = x100({ ceramita: 15, armas: 5, alimentos: 10 });
/** Puesto de avanzada: reclama un sector sin colonizar para explotar sus recursos (estaciones mineras y centros disformes). */
export const OUTPOST_COST: Bag = x100({ ceramita: 20, explosivos: 4, oro: 8 });
export const OUTPOST_TURNS = 4;
export const OUTPOST_SEED: Bag = x100({ ceramita: 10, explosivos: 2 });
export const WATCH_SUPPLY: Bag = {}; // la guarnición de una atalaya se abastece sola: no hay que llevarle nada
export const DIG_TURNS = 4;
export const STUDY_TURNS = 3;
export const WORK_TURNS = 3;
/** Turnos que tarda una nave científica parada en sondear un sistema (dos naves, la mitad). */
export const SCI_SCAN = 2;
/** Turnos·nave para sondear un sistema (Espíritus Cartógrafos lo deja en 2). */
export const sciScan = (g: GState) => (has('sondeo_automatico', g) ? 1 : SCI_SCAN);

interface Site {
  kind: SiteKind;
  done?: boolean; // excavada / estudiada
}
interface Post {
  def: number; // fortificación 0..3
}
interface Watch {
  hungry: number; // turnos sin suministro
}
interface Work {
  sys: string;
  kind: 'puesto' | 'atalaya' | 'avanzada';
  left: number;
  operation?: string;
}
interface Task {
  sys: string;
  fleet: string;
  kind: 'excavar' | 'estudiar';
  left: number;
  operation?: string;
}
export interface LgState {
  found: string[]; // sistemas con sitio descubierto
  sites: Record<string, Site>;
  posts: Record<string, Post>;
  watch: Record<string, Watch>;
  works: Work[];
  tasks: Task[];
  store: Record<string, Bag>; // suministros entregados por convoy
  unrest: Record<string, number>;
  short: Record<string, GRes[]>; // lo que le faltó el último turno
  xeno: number; // tecnologías xenos interceptadas (+conocimiento por turno)
  scan?: Record<string, number>; // sondeo en curso de las naves científicas (turnos·nave acumulados)
}
export function lg(g: GState): LgState {
  const e = g as GState & { lg?: LgState };
  e.lg ??= { found: [], sites: {}, posts: {}, watch: {}, works: [], tasks: [], store: {}, unrest: {}, short: {}, xeno: 0 };
  return e.lg;
}
const hashN = (a: number, s: string) => {
  let h = a >>> 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 2654435761) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
const tr = (g: GState, salt: string) => hashN(g.seed ^ Math.imul(g.turn, 7919), salt);

/** El sitio oculto de un sistema (fijo para la semilla). */
export function siteOf(g: GState, sys: string): SiteKind | null {
  const s = galaxy(g).byId[sys];
  if (!s || s.capital || sys === galaxy(g).home) return null;
  const r = hashN(g.seed ^ 0x51735, sys);
  const dead = s.region === 'muerta';
  if (r < (dead ? 0.1 : 0.05)) return 'ruinas';
  if (r < (dead ? 0.16 : 0.09)) return 'punto';
  return null;
}
export const knownSite = (g: GState, sys: string) => (lg(g).found.includes(sys) ? (lg(g).sites[sys] ?? { kind: siteOf(g, sys)! }) : null);

function reveal(g: GState, sys: string, by: string, notes: string[]) {
  const k = siteOf(g, sys);
  const s = lg(g);
  if (!k || s.found.includes(sys)) return;
  s.found.push(sys);
  s.sites[sys] = { kind: k };
  notes.push(
    L(
      `🔭 ${by} descubre ${k === 'ruinas' ? 'unas ruinas arqueológicas' : 'un punto de disformidad'} en ${galaxy(g).byId[sys].name}.`,
      `🔭 ${by} discovers ${k === 'ruinas' ? 'archaeological ruins' : 'a warp point'} in ${galaxy(g).byId[sys].name}.`,
    ),
  );
  log(g, 'sistema', `🔭 ${SITE_INFO[k].name} (${galaxy(g).byId[sys].name}).`);
}

// ───────── piratería ─────────
let deadCache: { seed: number; d: Record<string, number> } | null = null;
/** Saltos hasta el sistema de la zona muerta más cercano. */
function deadDist(g: GState): Record<string, number> {
  if (deadCache?.seed === g.seed) return deadCache.d;
  const gal = galaxy(g);
  const d: Record<string, number> = {};
  const q: string[] = [];
  for (const s of gal.systems) if (s.region === 'muerta') ((d[s.id] = 0), q.push(s.id));
  while (q.length) {
    const a = q.shift()!;
    for (const l of gal.adj[a]) {
      const b = other(l, a);
      if (d[b] === undefined) ((d[b] = d[a] + 1), q.push(b));
    }
  }
  deadCache = { seed: g.seed, d };
  return d;
}
const stockSum = (b?: Bag) => Object.values(b ?? {}).reduce((a, v) => a + (v ?? 0), 0);
/** Presión pirata sobre un sistema (0 antes del turno 4). */
export function piracyPressure(g: GState, sys: string): number {
  if (g.turn < 4) return 0;
  const d = deadDist(g)[sys] ?? 9;
  const base = [6, 4, 3, 2, 1][Math.min(4, d)];
  const rich = Math.min(3, Math.floor((stockSum(eco(g).stock[sys]) + stockSum(lg(g).store[sys])) / 2500));
  const age = Math.min(3, Math.floor((g.turn - 4) / 30));
  const home = sys === galaxy(g).home ? -2 : 0;
  return Math.max(0, base + rich + age + home);
}
export const fleetSupp = (f: Fleet) => Object.entries(f.ships).reduce((a, [c, n]) => a + (SUPP[c as ShipCls] ?? 0) * (n ?? 0), 0);
/** Supresión: tus naves de batalla en el sistema (enteras) y en los vecinos (la mitad), baterías y atalayas. */
export function suppression(g: GState, sys: string): number {
  const gal = galaxy(g);
  const near = new Set(gal.adj[sys].map((l) => other(l, sys)));
  let s = 0;
  for (const f of fl(g).fleets) {
    if (f.prog) continue;
    if (f.at === sys) s += fleetSupp(f) * militaryMult(g);
    else if (near.has(f.at)) s += (fleetSupp(f) * militaryMult(g)) / 2;
  }
  s += 2 * (obras(g).sys[sys]?.bateria ?? 0);
  if (lg(g).watch[sys]) s += 1;
  if (lg(g).posts[sys]) s += lg(g).posts[sys].def;
  return Math.floor(s);
}
// con los piratas a tu servicio (enclave anarquista) no hay piratería en tus mundos
export const piracy = (g: GState, sys: string) => (piratesAllied(g) ? 0 : Math.max(0, piracyPressure(g, sys) - suppression(g, sys)));

/** Peaje pirata a un convoy que llega a un sistema: pierde parte de la carga si su Armada no basta. */
export function pirateToll(g: GState, f: Fleet, sys: string): { note: string; percent: number } | null {
  const p = piracy(g, sys);
  const load = stockSum(f.cargo) + stockSum(f.sup);
  if (!p || !load) return null;
  const arm = Object.entries(f.ships).reduce((a, [c, n]) => a + SHIPS[c as ShipCls].armada * (n ?? 0), 0);
  if (arm >= p * 2 || tr(g, `toll${f.id}${sys}`) > p * 0.07) return null;
  // 🛣 el centro logístico del sistema (muelles vigilados, rutas cortas) protege a los convoyes que llegan: −12 %/nivel
  const k = Math.min(0.6, p * 0.08) * (1 - 0.12 * roadsOf(g, sys));
  for (const bag of [f.cargo, f.sup ?? {}]) for (const r of Object.keys(bag) as GRes[]) bag[r] = Math.floor((bag[r] ?? 0) * (1 - k));
  const percent = Math.round(k * 100);
  return { percent, note: L(
    `☠ Piratas asaltan al convoy ${f.name} en ${galaxy(g).byId[sys].name}: se llevan el ${percent} % de la carga. Dale escolta (Armada ${p * 2}) o limpia la zona.`,
    `☠ Pirates ambush convoy ${f.name} in ${galaxy(g).byId[sys].name}: they take ${percent}% of the cargo. Give it an escort (Armada ${p * 2}) or clear the sector.`,
  ) };
}

// ───────── suministro local de los mundos aislados ─────────
/** Saca de lo producido allí y de lo entregado por convoy. Devuelve lo que no se pudo cubrir. */
export function drawLocal(g: GState, sys: string, k: GRes, need: number): number {
  let left = need;
  for (const bag of [eco(g).stock[sys], lg(g).store[sys]]) {
    if (!bag || left <= 0) continue;
    const take = Math.min(left, bag[k] ?? 0);
    bag[k] = (bag[k] ?? 0) - take;
    left -= take;
  }
  return left;
}
/** Lo que necesitaría un sitio para ~6 turnos (lo que carga un convoy en tu red para llevárselo). */
export function supplyWant(g: GState, sys: string, eats: Bag): Bag {
  const want: Bag = {};
  const add = (b: Bag) => {
    for (const [k, v] of Object.entries(b)) want[k as GRes] = (want[k as GRes] ?? 0) + (v ?? 0) * 6;
  };
  add(eats);
  if (lg(g).watch[sys]) add(WATCH_SUPPLY);
  const have = lg(g).store[sys] ?? {};
  for (const k of Object.keys(want) as GRes[]) want[k] = Math.max(0, (want[k] ?? 0) - (have[k] ?? 0));
  return want;
}
export const isSite = (g: GState, sys: string) => !!lg(g).watch[sys] || !!lg(g).posts[sys];

// ───────── descontento y migración (lo llama economyTurn por cada sistema con colonias) ─────────
export function civilTurn(g: GState, sys: string, missing: GRes[], notes: string[]) {
  const s = lg(g);
  s.short[sys] = missing;
  const civil = missing.filter((k) => k === 'alimentos' || k === 'agua' || k === 'bienes');
  // la estabilidad (tecnología y políticas del sector) amortigua el malestar y acelera la recuperación
  const st = statMult(g, 'estabilidad', { sys });
  if (!civil.length) {
    s.unrest[sys] = Math.max(0, (s.unrest[sys] ?? 0) - Math.max(0.5, st));
    return;
  }
  const gain = civil.length * Math.min(1.5, Math.max(0.3, 2 - st));
  s.unrest[sys] = Math.round(((s.unrest[sys] ?? 0) + gain) * 10) / 10;
  const name = galaxy(g).byId[sys].name;
  const missText = civil.map((k) => GRES_INFO[k].name.toLowerCase()).join(', ');
  if (s.unrest[sys] < 4) {
    if (s.unrest[sys] - gain < 2 && s.unrest[sys] >= 2)
      notes.push(L(`😠 En ${name} falta ${missText}: la asamblea protesta. Si sigue así, la gente se irá.`, `😠 ${name} lacks ${missText}: the assembly is protesting. If this continues, people will leave.`));
    return;
  }
  // emigran: la colonia más grande pierde un nivel (en la capital no baja de 1: solo se va gente)
  s.unrest[sys] = 1;
  const e = eco(g);
  e.labor = Math.max(0, e.labor - ECO);
  for (const [key, list] of Object.entries(e.inst)) {
    if (!key.startsWith(`${sys}:`)) continue;
    const c = list.find((i) => i.k === 'colonia');
    if (!c) continue;
    if (c.lvl > 1) c.lvl -= 1;
    else if (sys !== galaxy(g).home) removeInstall(g, sys, key.slice(sys.length + 1), c, notes);
    break;
  }
  const missOr = civil.map((k) => GRES_INFO[k].name.toLowerCase()).join(L(' ni ', ' or '));
  notes.push(
    L(
      `🚶 Sin ${missOr}, parte de la gente de ${name} emigra: pierdes mano de obra${sys === galaxy(g).home ? '' : ' y la colonia encoge'}.`,
      `🚶 Without ${missOr}, people leave ${name}: you lose labor${sys === galaxy(g).home ? '' : ' and the colony shrinks'}.`,
    ),
  );
  log(g, 'sistema', L(`🚶 Emigración en ${name}.`, `🚶 Emigration in ${name}.`));
}

// ───────── acciones ─────────
const sciAt = (g: GState, sys: string) => fl(g).fleets.find((f) => f.at === sys && !f.prog && (f.ships.cientifica ?? 0) > 0);
export function taskBlock(g: GState, sys: string): string | null {
  const st = knownSite(g, sys);
  if (!st) return L('No hay nada descubierto aquí.', 'Nothing discovered here.');
  if (st.done) return st.kind === 'ruinas' ? L('Ya está excavada.', 'Already excavated.') : L('Ya está estudiado.', 'Already studied.');
  if (lg(g).tasks.some((t) => t.sys === sys)) return L('Ya hay una expedición trabajando.', 'An expedition is already working here.');
  if (!sciAt(g, sys)) return L('Necesitas una nave científica parada aquí.', 'Requires a science ship stationed here.');
  return null;
}
export function startTask(sys: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = taskBlock(g, sys);
  if (why) return why;
  const kind = knownSite(g, sys)!.kind === 'ruinas' ? 'excavar' : 'estudiar';
  lg(g).tasks.push({ sys, fleet: sciAt(g, sys)!.id, kind, left: kind === 'excavar' ? DIG_TURNS : STUDY_TURNS });
  save();
  return null;
}
export function workBlock(g: GState, sys: string, kind: Work['kind']): string | null {
  const s = lg(g);
  if (s.works.some((w) => w.sys === sys)) return L('Ya hay obras aquí.', 'Construction is already underway here.');
  if (!buildersAt(g, sys)) return L('Necesitas una nave de construcción parada aquí.', 'Requires a construction ship stationed here.');
  const own = ownerOf(g, sys);
  if (kind === 'puesto') {
    const st = knownSite(g, sys);
    if (st?.kind !== 'punto' || !st.done) return L('Solo en un punto de disformidad ya estudiado.', 'Only on an already-studied warp point.');
    if (s.posts[sys]) return L('Ya hay un puesto.', 'A post already exists here.');
    if (own !== 'anarquia' && own !== 'libre') return L('El sistema es de otro.', 'Another faction owns this system.');
    if (!canPay(g, POST_COST)) return L(`Necesitas ${bagText(POST_COST)}.`, `Need ${bagText(POST_COST)}.`);
  } else if (kind === 'avanzada') {
    if (own !== 'libre') return L('Solo en sistemas sin dueño.', 'Only in unclaimed systems.');
    if (!isSurveyed(g, sys)) return L('Sin prospectar: manda antes una sonda o una nave científica.', 'Unsurveyed: send a probe or science ship first.');
    if (!nearInfluence(g, sys)) return L('Tiene que estar a un salto de tu área de influencia (tus sistemas, atalayas o puestos de investigación).', 'Must be 1 jump from your area of influence (your systems, watchtowers or research posts).');
    if (garrisonOf(g, sys) > 0) return L('Hay piratas atrincherados: límpialo antes.', 'Pirates are entrenched here: clear them first.');
    if (!canPay(g, OUTPOST_COST)) return L(`Necesitas ${bagText(OUTPOST_COST)} en Roca Negra.`, `Need ${bagText(OUTPOST_COST)} at Black Rock.`);
  } else {
    if (own !== 'libre') return L('Solo en sistemas libres (en los tuyos ya ves).', 'Only in free systems (you already have vision in yours).');
    if (s.watch[sys]) return L('Ya hay una atalaya.', 'A watchtower already exists here.');
    if (garrisonOf(g, sys) > 0) return L('Hay piratas atrincherados: límpialo antes.', 'Pirates are entrenched here: clear them first.');
    if (!canPay(g, WATCH_COST)) return L(`Necesitas ${bagText(WATCH_COST)}.`, `Need ${bagText(WATCH_COST)}.`);
  }
  return null;
}
export function startWork(sys: string, kind: Work['kind']): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = workBlock(g, sys, kind);
  if (why) return why;
  pay(g, kind === 'puesto' ? POST_COST : kind === 'avanzada' ? OUTPOST_COST : WATCH_COST);
  lg(g).works.push({ sys, kind, left: kind === 'avanzada' ? OUTPOST_TURNS : WORK_TURNS });
  save();
  return null;
}
export function fortifyBlock(g: GState, sys: string): string | null {
  const p = lg(g).posts[sys];
  if (!p) return L('No hay puesto.', 'No post here.');
  if (p.def >= 3) return L('Ya está al máximo.', 'Already at max level.');
  const c = fortCost(p.def);
  return canPay(g, c) ? null : L(`Necesitas ${bagText(c)}.`, `Need ${bagText(c)}.`);
}
export const fortCost = (def: number): Bag => Object.fromEntries(Object.entries(POST_FORT).map(([k, v]) => [k, (v ?? 0) * (def + 1)]));
export function fortify(sys: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = fortifyBlock(g, sys);
  if (why) return why;
  const p = lg(g).posts[sys];
  pay(g, fortCost(p.def));
  p.def += 1;
  save();
  return null;
}
/** Conocimiento por turno de los puestos avanzados y la tecnología xenos interceptada. */
export const postsResearch = (g: GState) => Object.values(lg(g).posts).reduce((a, p) => a + 6 + p.def, 0) + lg(g).xeno * 2;
/** Visión: las atalayas ven a 2 saltos. */
export function watchEyes(g: GState): string[] {
  const gal = galaxy(g);
  const out = new Set<string>();
  for (const sys of [...Object.keys(lg(g).watch), ...Object.keys(lg(g).posts)]) {
    out.add(sys);
    for (const l of gal.adj[sys]) {
      const b = other(l, sys);
      out.add(b);
      if (lg(g).watch[sys]) for (const l2 of gal.adj[b]) out.add(other(l2, b));
    }
  }
  return [...out];
}
const giveResearch = (g: GState, n: number) => {
  const e = emp(g);
  if (e.goal) e.prog = (e.prog ?? 0) + n;
  else e.research += n;
};
/** La Cogitadora y la interfaz: un resumen de los peligros y sitios. */
export function logisticsSnapshot(g: GState) {
  const s = lg(g);
  return {
    sitios: s.found.map((id) => ({ sistema: galaxy(g).byId[id].name, tipo: s.sites[id]?.kind, hecho: !!s.sites[id]?.done })),
    puestos: Object.entries(s.posts).map(([id, p]) => ({ sistema: galaxy(g).byId[id].name, defensa: p.def, pirateria: piracy(g, id) })),
    atalayas: Object.entries(s.watch).map(([id, w]) => ({ sistema: galaxy(g).byId[id].name, sin_suministro: w.hungry })),
    descontento: Object.entries(s.unrest)
      .filter(([, v]) => v > 0)
      .map(([id, v]) => ({ sistema: galaxy(g).byId[id].name, nivel: v, falta: s.short[id] })),
    tecnologia_xenos: s.xeno,
  };
}

export function frontierObsolete(g: GState, w: Work): boolean {
  const owner = ownerOf(g, w.sys);
  return owner !== 'libre' && (w.kind !== 'puesto' || owner !== 'anarquia');
}

/** Una obra con nave de construcción terminada: puesto de avanzada, puesto de investigación o atalaya. */
export function finishWork(g: GState, w0: Work, notes: string[]) {
  const s = lg(g);
  const name = (id: string) => galaxy(g).byId[id].name;
  for (const w of [w0]) {
    s.works = s.works.filter((x) => x !== w);
    if (frontierObsolete(g, w)) {
      completeMilestone(g, w.operation, w.sys, 'aborted');
      notes.push(L(`🏗 Se abandona la obra de ${name(w.sys)}: el sector ha cambiado de dueño.`, `🏗 Construction at ${name(w.sys)} has been abandoned: the sector changed hands.`));
      continue;
    }
    if (w.kind === 'avanzada') {
      g.owner[w.sys] = 'anarquia';
      delete s.watch[w.sys];
      // la nave de construcción deja lo que sobró de la obra: lo justo para las primeras estaciones mineras
      const st = (eco(g).stock[w.sys] ??= {});
      for (const [k, v] of Object.entries(OUTPOST_SEED)) st[k as GRes] = (st[k as GRes] ?? 0) + (v ?? 0);
      refreshFog(g);
      notes.push(
        L(
          `🏗 Puesto de avanzada levantado en ${name(w.sys)}: ya puedes poner estaciones mineras y centros disformes (con la nave de construcción). Para llevarte lo que saque, monta un convoy.`,
          `🏗 Outpost raised at ${name(w.sys)}: you can now build mining stations and warp hubs (with a construction ship). Set up a convoy to haul its output.`,
        ),
      );
      log(g, 'sistema', L(`🏗 Puesto de avanzada en ${name(w.sys)}.`, `🏗 Outpost built at ${name(w.sys)}.`));
    } else if (w.kind === 'puesto') {
      s.posts[w.sys] = { def: 0 };
      notes.push(L(`🛰 Puesto de investigación avanzado listo en ${name(w.sys)}: +6 de conocimiento por turno. Fortifícalo: los piratas huelen los datos.`, `🛰 Advanced research post ready at ${name(w.sys)}: +6 lore per turn. Fortify it: pirates smell data.`));
    } else {
      s.watch[w.sys] = { hungry: 0 };
      notes.push(L(`🗼 Atalaya levantada en ${name(w.sys)}: ves a 2 saltos. Su guarnición se abastece sola.`, `🗼 Watchtower built at ${name(w.sys)}: grants 2-jump vision. Its garrison is self-sufficient.`));
    }
    completeMilestone(g, w.operation, w.sys);
  }
}

// ───────── fin de turno ─────────
export function logisticsTurn(g: GState): string[] {
  const notes: string[] = [];
  const s = lg(g);
  const gal = galaxy(g);
  const net = network(g);
  const name = (id: string) => gal.byId[id].name;
  // prospección: las sondas sondean su sistema unos turnos después de llegar; las naves científicas paradas, en SCI_SCAN
  for (const p of g.probes) {
    if (p.until <= g.turn || p.scanned || (p.arrive ?? 0) > g.turn) continue;
    if (g.turn < (p.arrive ?? 0) + probeScanTurns() - 1) continue;
    p.scanned = true;
    reveal(g, p.sys, L('Una sonda', 'A probe'), notes);
    if (!isSurveyed(g, p.sys)) notes.push(L(`📡 Sondeo terminado en ${name(p.sys)}: ya sabes qué recursos tiene y qué se puede construir.`, `📡 Survey finished in ${name(p.sys)}: you now see its resources and build options.`));
    survey(g, p.sys, L('Una sonda', 'A probe'), notes);
    completeMilestone(g, p.operation);
  }
  const sciHere: Record<string, { n: number; who: string }> = {};
  for (const f of fl(g).fleets)
    if ((f.ships.cientifica ?? 0) > 0 && !f.prog) {
      const x = (sciHere[f.at] ??= { n: 0, who: L(`La nave científica de ${f.name}`, `The science ship of ${f.name}`) });
      x.n += f.ships.cientifica ?? 0;
    }
  s.scan ??= {};
  for (const sys of Object.keys(s.scan)) if (!sciHere[sys]) delete s.scan[sys]; // si se va, el sondeo se pierde
  for (const [sys, x] of Object.entries(sciHere)) {
    if (isSurveyed(g, sys) && (lg(g).found.includes(sys) || !siteOf(g, sys))) continue;
    s.scan[sys] = (s.scan[sys] ?? 0) + x.n;
    if (s.scan[sys] < sciScan(g)) continue;
    delete s.scan[sys];
    reveal(g, sys, x.who, notes);
    if (!isSurveyed(g, sys)) notes.push(L(`🔬 ${x.who} termina de sondear ${name(sys)}.`, `🔬 ${x.who} finishes surveying ${name(sys)}.`));
    survey(g, sys, x.who, notes);
  }
  // expediciones científicas
  for (const t of [...s.tasks]) {
    const f = fl(g).fleets.find((x) => x.id === t.fleet);
    if (!f || f.at !== t.sys || f.prog || !(f.ships.cientifica ?? 0)) {
      s.tasks = s.tasks.filter((x) => x !== t);
      completeMilestone(g, t.operation, t.sys, 'aborted');
      notes.push(L(`🔬 La expedición en ${name(t.sys)} se interrumpe: la nave científica se ha ido.`, `🔬 Expedition in ${name(t.sys)} aborted: the science ship left.`));
      continue;
    }
    if (--t.left > 0) continue;
    s.tasks = s.tasks.filter((x) => x !== t);
    s.sites[t.sys] = { ...(s.sites[t.sys] ?? { kind: siteOf(g, t.sys)! }), done: true };
    if (t.kind === 'excavar') {
      const r = tr(g, `dig${t.sys}`);
      const loot = x100(r < 0.33 ? { adamantium: 8, diamantes: 4 } : r < 0.66 ? { oro: 20, materia: 4 } : { ceramita: 30, armas: 10 });
      for (const [k, v] of Object.entries(loot)) g.res[k as GRes] = (g.res[k as GRes] ?? 0) + (v ?? 0);
      giveResearch(g, 40);
      let xeno = '';
      if (tr(g, `xeno${t.sys}`) < 0.35) ((s.xeno += 1), (xeno = L(' ¡Y tecnología xenos intacta: +2 de conocimiento por turno para siempre!', ' Plus intact xenos tech: +2 lore per turn permanently!')));
      notes.push(L(`🏺 Ruinas de ${name(t.sys)} excavadas: +40 de conocimiento y ${bagText(loot)}.${xeno}`, `🏺 Ruins at ${name(t.sys)} excavated: +40 lore and ${bagText(loot)}.${xeno}`));
      log(g, 'sistema', L(`🏺 Excavación terminada en ${name(t.sys)}.`, `🏺 Excavation completed at ${name(t.sys)}.`));
    } else {
      giveResearch(g, 25);
      notes.push(L(`🌀 Punto de disformidad de ${name(t.sys)} estudiado: +25 de conocimiento. Ya puedes levantar allí un puesto de investigación avanzado.`, `🌀 Warp point in ${name(t.sys)} studied: +25 lore. You can now build an advanced research post there.`));
    }
    completeMilestone(g, t.operation, t.sys);
  }
  // obras con nave de construcción: puestos y atalayas
  for (const w of [...s.works]) {
    if (!buildersAt(g, w.sys)) continue;
    if (--w.left > 0) continue;
    finishWork(g, w, notes);
  }
  // atalayas: suministro y pérdida
  for (const [sys, w] of Object.entries(s.watch)) {
    if (ownerOf(g, sys) !== 'libre') {
      delete s.watch[sys];
      notes.push(L(`🗼 La atalaya de ${name(sys)} cae: el sistema ya tiene dueño.`, `🗼 The watchtower at ${name(sys)} falls: the system is no longer unclaimed.`));
      continue;
    }
    // la guarnición prospecta el sistema: ya se puede construir en él con la nave de construcción
    if (!isSurveyed(g, sys)) {
      survey(g, sys, L(`La atalaya de ${name(sys)}`, `The watchtower at ${name(sys)}`), notes);
      notes.push(L(`🗼 La atalaya de ${name(sys)} ha prospectado el sistema: tu nave de construcción ya puede levantar allí estaciones mineras, prospección y centros disformes.`, `🗼 The watchtower at ${name(sys)} surveyed the system: your construction ship can now build mining stations, prospecting, and warp hubs there.`));
    }
    const linked = gal.adj[sys].some((l) => l.kind !== 'salto' && net.has(other(l, sys)));
    let short = false;
    for (const [k, v] of Object.entries(WATCH_SUPPLY)) {
      const need = v ?? 0;
      let left = drawLocal(g, sys, k as GRes, need);
      if (left > 0 && linked) {
        const take = Math.min(left, g.res[k as GRes] ?? 0);
        g.res[k as GRes] = (g.res[k as GRes] ?? 0) - take;
        left -= take;
      }
      if (left > 0) short = true;
    }
    w.hungry = short ? w.hungry + 1 : 0;
    if (w.hungry === 2) notes.push(L(`🗼 La guarnición de la atalaya de ${name(sys)} pasa hambre: mándale un convoy o pierdes el puesto.`, `🗼 Watchtower garrison at ${name(sys)} is starving: send a convoy or lose the post.`));
    if (w.hungry >= 4) {
      delete s.watch[sys];
      notes.push(L(`🗼 La guarnición de ${name(sys)} deserta por falta de suministros: atalaya perdida.`, `🗼 Garrison at ${name(sys)} deserts from lack of supplies: watchtower lost.`));
    }
  }
  // piratería
  if (g.turn >= 4) {
    const targets = [...gal.systems.filter((x) => ownerOf(g, x.id) === 'anarquia').map((x) => x.id), ...Object.keys(s.posts), ...Object.keys(s.watch)];
    for (const sys of [...new Set(targets)]) {
      const p = piracy(g, sys);
      if (!p || tr(g, `pir${sys}`) > p * 0.06) continue;
      if (s.posts[sys]) {
        const post = s.posts[sys];
        if (post.def > 0) {
          post.def -= 1;
          notes.push(L(`☠ Piratas asaltan el puesto de investigación de ${name(sys)}: las defensas aguantan, pero quedan dañadas (defensa ${post.def}).`, `☠ Pirates raid the research post at ${name(sys)}: defenses hold, though damaged (defense ${post.def}).`));
        } else {
          delete s.posts[sys];
          notes.push(L(`☠ Piratas arrasan el puesto de investigación de ${name(sys)}: no tenía defensas.`, `☠ Pirates raze the research post at ${name(sys)}: it had no defenses.`));
        }
        continue;
      }
      if (s.watch[sys] && ownerOf(g, sys) !== 'anarquia') {
        const st = (s.store[sys] ??= {});
        for (const k of Object.keys(st) as GRes[]) st[k] = Math.floor((st[k] ?? 0) / 2);
        notes.push(L(`☠ Piratas saquean los almacenes de la atalaya de ${name(sys)}.`, `☠ Pirates loot the watchtower stores at ${name(sys)}.`));
        continue;
      }
      // saqueo: de lo varado si es un mundo aislado; si no, de la reserva
      const pool: Bag = net.has(sys) ? g.res : (eco(g).stock[sys] ?? {});
      const k = Math.min(0.2, p * 0.03);
      const lost: Bag = {};
      for (const r of ['alimentos', 'bienes', 'oro', 'ceramita'] as GRes[]) {
        const cap = net.has(sys) ? 300 * p : Infinity;
        const n = Math.floor(Math.min(cap, (pool[r] ?? 0) * k));
        if (n > 0) ((pool[r] = (pool[r] ?? 0) - n), (lost[r] = n));
      }
      if (Object.keys(lost).length) notes.push(L(`☠ Piratas saquean ${name(sys)} (piratería ${p}): ${bagText(lost)}. Aparca naves de batalla allí o en un vecino.`, `☠ Pirates raid ${name(sys)} (piracy ${p}): ${bagText(lost)}. Station warships there or next door.`));
    }
    // los piratas se envalentonan: nuevas bandas junto a tus sistemas más expuestos
    if (g.turn % 6 === 4) {
      const pats = fl(g).patrols;
      const worst = targets.map((id) => [id, piracy(g, id)] as const).sort((a, b) => b[1] - a[1])[0];
      if (worst && worst[1] >= 3 && pats.filter((x) => x.fac === 'piratas').length < 16) {
        const lair = gal.adj[worst[0]].map((l) => other(l, worst[0])).find((id) => ownerOf(g, id) === 'libre');
        if (lair) {
          pats.push({ id: `pp${g.turn}`, fac: 'piratas', at: lair, str: 1 + Math.floor(tr(g, 'band') * 3) + Math.floor(g.turn / 60) });
          notes.push(L(`☠ Una banda pirata se instala en ${name(lair)}, junto a ${name(worst[0])}.`, `☠ A pirate band settles at ${name(lair)}, next to ${name(worst[0])}.`));
        }
      }
    }
  }
  return notes;
}
