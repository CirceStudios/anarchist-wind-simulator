// 🏗 Fase 6: megaproyectos y terraformación (cumbres del árbol del Tratado), y el sondeo automático de las naves científicas.
// Todo se paga turno a turno con el almacén del sector: si los convoyes no llegan, la obra se para.
import { L } from '../../i18n';
import { bagText, galaxy, gstate, log, ownerOf, save, type GRes, type GState } from './estado';
import { x100 } from './escala';
import { buildersAt, eco, foundInstall, habitable, inhospito, isSurveyed } from './economia';
import { armada, findPath, fl, fleetById, type Fleet } from './flotas';
import { atPeace } from './diplomacia';
import { ex, expOf } from './expediciones';
import { knownSite, lg, startTask, taskBlock } from './logistica';
import { emp, has } from './empireo';
import { DEF_MAX, gu } from './guerra';
import { EFFECT_SOURCES } from './efectos';
import { unlocked, type Efecto, type Stat } from './tecnologia';
import type { Body } from './gen';
import { completeMilestone } from './hitosCirce';

type Bag = Partial<Record<GRes, number>>;
const techs = (g: GState) => (g as GState & { emp?: { techs: string[] } }).emp?.techs ?? [];
const hasTech = (g: GState, id: string) => has(id, g);

// ───────── estado ─────────
export interface MegaState {
  dyson?: { sys: string; stage: number; prog: number; stalled?: string; operation?: string };
  relays: Record<string, { left: number; operation?: string }>; // left 0 = construido
  jumps: Record<string, string>; // flota → relé de destino (se resuelve al final del turno)
  terra: Record<string, { kind: TerraKind; prog: number; stalled?: string; operation?: string }>; // «sys:cuerpo» en curso
  done: Record<string, TerraKind[]>; // procesos terminados por cuerpo
  body: Record<string, { habit?: number; minerals?: number; water?: number }>; // cambios acumulados en cada cuerpo
  auto: string[]; // flotas científicas con sondeo automático
  autoSeen?: string[]; // flotas científicas ya vistas (las nuevas empiezan en automático una sola vez)
}
export function mega(g: GState): MegaState {
  const e = g as GState & { mega?: MegaState };
  e.mega ??= { relays: {}, jumps: {}, terra: {}, done: {}, body: {}, auto: [] };
  return e.mega;
}
const key = (sys: string, body: string) => `${sys}:${body}`;
export const projectShare = (b: Bag, n: number): Bag => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.ceil((v ?? 0) / n)]));
const projectStock = (g: GState, sys: string, k: GRes) => k === 'oro' || sys === galaxy(g).home ? g.res : eco(g).stock[sys] ?? {};
export function projectShortage(g: GState, sys: string, b: Bag): Bag {
  return Object.fromEntries(Object.entries(b).flatMap(([k, v]) => {
    const missing = (v ?? 0) - (projectStock(g, sys, k as GRes)[k as GRes] ?? 0);
    return missing > 0 ? [[k, missing]] : [];
  }));
}
/** Consumo de un turno de obra desde el almacén del sector (el oro, del tesoro). Devuelve lo que falta o null. */
function drawTurn(g: GState, sys: string, b: Bag): string | null {
  const miss = projectShortage(g, sys, b);
  if (Object.keys(miss).length) return bagText(miss);
  for (const [k, v] of Object.entries(b)) {
    const bag = projectStock(g, sys, k as GRes);
    bag[k as GRes] = (bag[k as GRes] ?? 0) - (v ?? 0);
  }
  return null;
}

// ───────── Esfera de Dyson Oscura ─────────
export const DYSON_STAGES: { name: string; cost: Bag; turns: number }[] = [
  { get name() { return L('Colectores negros', 'Black Collectors'); }, cost: x100({ ceramita: 80, adamantium: 20 }), turns: 5 },
  { get name() { return L('Anillos de captura', 'Capture Rings'); }, cost: x100({ ceramita: 100, adamantium: 30, diamantes: 5 }), turns: 6 },
  { get name() { return L('Captadores de radiación', 'Radiation Harvesters'); }, cost: x100({ adamantium: 40, diamantes: 10, materia: 10 }), turns: 6 },
  { get name() { return L('Cierre de la esfera', 'Sphere Closure'); }, cost: x100({ adamantium: 50, materia: 20, explosivos: 20 }), turns: 8 },
];
/** Lo que da la esfera según las etapas terminadas (los saltos grandes que el Tratado reserva a las obras únicas). */
export const dysonFx = (stage: number) => ({ sector: { industria: 10 * stage, extraccion: 5 * stage }, global: { conocimiento: 4 * stage, casco: 2 * stage, industria: stage >= 4 ? 10 : 0 } });
export function dysonBlock(g: GState, sys: string): string | null {
  if (!hasTech(g, 'proyecto_dyson_oscura')) return L('Investiga el Proyecto de la Esfera de Dyson Oscura (Industria, Tier III).', 'Research the Dark Dyson Sphere Project (Industry, Tier III).');
  if (mega(g).dyson) return L('Solo hay una esfera: ya está iniciada.', 'Only one sphere can exist: already started.');
  if (ownerOf(g, sys) !== 'anarquia') return L('Solo alrededor de la estrella de un sector tuyo.', 'Only around the star of one of your sectors.');
  return null;
}
export function startDyson(sys: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = dysonBlock(g, sys);
  if (why) return why;
  mega(g).dyson = { sys, stage: 0, prog: 0 };
  log(g, 'sistema', L(`🏗 Se inicia la Esfera de Dyson Oscura alrededor de la estrella de ${galaxy(g).byId[sys].name}.`, `🏗 Dark Dyson Sphere begun around the star of ${galaxy(g).byId[sys].name}.`));
  save();
  return null;
}

// ───────── Relés de transporte ─────────
export const RELAY_COST: Bag = x100({ ceramita: 40, adamantium: 15, materia: 10 });
export const RELAY_TURNS = 4;
export const RELAY_MAX = 6;
export const JUMP_COST: Bag = x100({ materia: 2 });
export const relayReady = (g: GState, sys: string) => mega(g).relays[sys]?.left === 0 && ownerOf(g, sys) === 'anarquia';
export const readyRelays = (g: GState) => Object.keys(mega(g).relays).filter((s) => relayReady(g, s));
export function relayBlock(g: GState, sys: string): string | null {
  if (!hasTech(g, 'reles_transporte')) return L('Investiga los Relés de Transporte Interplanetarios (Empíreo, Tier III).', 'Research Interplanetary Transport Relays (Empyrean, Tier III).');
  if (ownerOf(g, sys) !== 'anarquia') return L('Solo en sectores tuyos.', 'Only in your own sectors.');
  if (mega(g).relays[sys]) return L('Ya hay un relé aquí.', 'There is already a relay here.');
  if (Object.keys(mega(g).relays).length >= RELAY_MAX) return L(`Como mucho ${RELAY_MAX} relés.`, `At most ${RELAY_MAX} relays.`);
  return null;
}
/** Se paga turno a turno desde el almacén del sector, con una nave de construcción en órbita. */
export function buildRelay(sys: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = relayBlock(g, sys);
  if (why) return why;
  mega(g).relays[sys] = { left: RELAY_TURNS };
  log(g, 'sistema', L(`🏗 Obras de un relé de transporte en ${galaxy(g).byId[sys].name}.`, `🏗 Transport relay construction started at ${galaxy(g).byId[sys].name}.`));
  save();
  return null;
}
export function jumpBlock(g: GState, f: Fleet, to: string): string | null {
  if (f.prog || f.path.length) return L('La flota tiene que estar parada.', 'The fleet must be stationary.');
  if (!relayReady(g, f.at)) return L('No está en un relé terminado.', 'Not at a completed relay.');
  if (!relayReady(g, to) || to === f.at) return L('El destino tiene que ser otro relé tuyo terminado.', 'Destination must be another completed relay of yours.');
  const st = f.at === galaxy(g).home ? g.res : (eco(g).stock[f.at] ?? {});
  if ((st.materia ?? 0) < (JUMP_COST.materia ?? 0)) return L(`El salto quema ${bagText(JUMP_COST)} del almacén de este sector.`, `The jump burns ${bagText(JUMP_COST)} from this sector's warehouse.`);
  return null;
}
export function relayJump(fleetId: string, to: string): string | null {
  const g = gstate();
  const f = g && fleetById(g, fleetId);
  if (!g || !f) return L('Esa flota ya no existe.', 'That fleet no longer exists.');
  if (mega(g).jumps[f.id]) return L('Esa flota ya tiene un salto programado: no se cobra otro.', 'That fleet already has a jump scheduled: it will not be charged twice.');
  const why = jumpBlock(g, f, to);
  if (why) return why;
  drawTurn(g, f.at, JUMP_COST);
  mega(g).jumps[f.id] = to;
  save();
  return null;
}

// ───────── Terraformación ─────────
export type TerraKind = 'respirabilidad' | 'tectonica' | 'siembra' | 'bastion';
export const TERRA: Record<
  TerraKind,
  {
    name: string;
    sign: string;
    tech: string;
    text: string;
    cost: Bag;
    turns: number;
    gain: { habit?: number; minerals?: number; water?: number };
    fx: Partial<Record<Stat, number>>;
    ok: (b: Body) => string | null;
  }
> = {
  respirabilidad: {
    get name() { return L('Respirabilidad atmosférica', 'Atmospheric Breathability'); },
    sign: '🌬',
    tech: 'respirabilidad_basica',
    get text() { return L('Filtra y sella la atmósfera: +30 de habitabilidad poco a poco. Un mundo inhóspito puede volverse habitable (y colonizable).', 'Filters and seals the atmosphere: +30 habitability over time. An inhospitable world can become habitable (and colonizable).'); },
    cost: x100({ agua: 40, ceramita: 30, materia: 5 }),
    turns: 8,
    gain: { habit: 30 },
    fx: {},
    ok: (b) => (inhospito(b) ? null : L('Solo en mundos inhóspitos.', 'Only on inhospitable worlds.')),
  },
  tectonica: {
    get name() { return L('Estabilización tectónica', 'Tectonic Stabilization'); },
    sign: '🪨',
    tech: 'estabilizacion_tectonica',
    get text() { return L('Calma la corteza: +20 de minerales en el planeta y +10 % de construcción en el sector al terminar.', 'Calms the crust: +20 minerals on the planet and +10% construction in the sector upon completion.'); },
    cost: x100({ ceramita: 50, explosivos: 20, adamantium: 10 }),
    turns: 6,
    gain: { minerals: 20 },
    fx: { construccion: 10 },
    ok: (b) => (b.kind === 'planeta' ? null : L('Solo en planetas.', 'Only on planets.')),
  },
  siembra: {
    get name() { return L('Siembra biológica', 'Biological Seeding'); },
    sign: '🌿',
    tech: 'siembra_biologica',
    get text() { return L('Ciclos de agua y biomasa: +15 de habitabilidad, +25 de agua y +15 % de cosechas en el sector al terminar.', 'Water and biomass cycles: +15 habitability, +25 water, and +15% harvests in the sector upon completion.'); },
    cost: x100({ alimentos: 40, agua: 40, bienes: 10 }),
    turns: 6,
    gain: { habit: 15, water: 25 },
    fx: { agro: 15 },
    ok: (b) => (habitable(b) ? null : L('Solo en mundos habitables (respíralo antes).', 'Only on habitable worlds (make it breathable first).')),
  },
  bastion: {
    get name() { return L('Mundo bastión', 'Bastion World'); },
    sign: '🏰',
    tech: 'bastion_fronterizo',
    get text() { return L('Ciudades enterradas y graneros blindados: +20 % de estabilidad en el sector y un nivel más de búnkeres al terminar.', 'Buried cities and armored granaries: +20% stability in the sector and +1 bunker level upon completion.'); },
    cost: x100({ ceramita: 60, armas: 20, explosivos: 20 }),
    turns: 6,
    gain: {},
    fx: { estabilidad: 20 },
    ok: (b) => (b.kind === 'planeta' ? null : L('Solo en planetas.', 'Only on planets.')),
  },
};
export const TERRA_ORDER = Object.keys(TERRA) as TerraKind[];
export function terraBlock(g: GState, sys: string, b: Body, k: TerraKind): string | null {
  const d = TERRA[k];
  if (!hasTech(g, d.tech)) return L('Falta la tecnología (rama de Terraformación).', 'Missing technology (Terraforming branch).');
  if (ownerOf(g, sys) !== 'anarquia') return L('Solo en sectores tuyos.', 'Only in your own sectors.');
  if (!isSurveyed(g, sys)) return L('Prospecta antes el sistema.', 'Survey the system first.');
  const m = mega(g);
  if (m.terra[key(sys, b.id)]) return L('Ya hay una terraformación en marcha en este mundo.', 'Terraforming is already underway on this world.');
  if ((m.done[key(sys, b.id)] ?? []).includes(k)) return L('Ya se hizo aquí.', 'Already completed here.');
  return d.ok(b);
}
export function startTerra(sys: string, bodyId: string, k: TerraKind): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const b = galaxy(g).byId[sys].bodies.find((x) => x.id === bodyId);
  if (!b) return L('No existe.', 'Does not exist.');
  const why = terraBlock(g, sys, b, k);
  if (why) return why;
  mega(g).terra[key(sys, bodyId)] = { kind: k, prog: 0 };
  log(g, 'sistema', L(`🌱 ${TERRA[k].name}: comienza en ${b.name}.`, `🌱 ${TERRA[k].name}: begun on ${b.name}.`));
  save();
  return null;
}

// ───────── sondeo automático ─────────
/** Desde el turno 0: las naves científicas pueden ir solas a donde hacen falta. (La tecnología «Espíritus Cartógrafos» las hace sondear más deprisa.) */
export const autoOk = (_g: GState) => true;
export function toggleAuto(fleetId: string): string | null {
  const g = gstate();
  const f = g && fleetById(g, fleetId);
  if (!g || !f) return L('Esa flota ya no existe.', 'That fleet no longer exists.');
  if (!f.ships.cientifica) return L('Hace falta una nave científica.', 'A science vessel is required.');
  const m = mega(g);
  (m.autoSeen ??= []).includes(f.id) || m.autoSeen.push(f.id);
  m.auto = m.auto.includes(f.id) ? m.auto.filter((x) => x !== f.id) : [...m.auto, f.id];
  if (m.auto.includes(f.id)) f.convoy = undefined;
  save();
  return null;
}
/** Qué busca la nave científica automática, por orden: expediciones, ruinas y puntos por estudiar, fenómenos sin estudiar y, si no, sistemas sin prospectar. */
export type SciGoal = 'expedicion' | 'sitio' | 'fenomeno' | 'sondeo';
export function sciGoalAt(g: GState, sys: string): SciGoal | null {
  const own = ownerOf(g, sys);
  const reach = own === 'libre' || own === 'anarquia' || own === 'llama';
  if (!reach) return null;
  if (expOf(g, sys) && !ex(g).done[sys] && g.explored.includes(sys)) return 'expedicion';
  const st = knownSite(g, sys);
  if (st && !st.done && !lg(g).tasks.some((t) => t.sys === sys)) return 'sitio';
  if (galaxy(g).byId[sys].bodies.some((b) => b.kind === 'anomalia' && b.phenomenon) && !emp(g).studied.includes(sys) && g.explored.includes(sys)) return 'fenomeno';
  if (!isSurveyed(g, sys)) return 'sondeo';
  return null;
}
const GOAL_RANK: Record<SciGoal, number> = { expedicion: 0, sitio: 1, fenomeno: 2, sondeo: 3 };
/** ¿Tiene algo que hacer aquí mismo? (entonces se queda) */
export function sciBusyHere(g: GState, f: Fleet): string | null {
  if (lg(g).tasks.some((t) => t.fleet === f.id && t.sys === f.at)) return L('trabajando en el sitio', 'working the site');
  if (ex(g).ready[f.at] === f.id || ex(g).open[f.at]) return L('expedición esperando tu decisión', 'expedition awaiting your decision');
  if (!isSurveyed(g, f.at)) return L('sondeando el sistema', 'surveying the system');
  return null;
}
/** Antes de mover: cada flota científica automática ociosa busca su siguiente objetivo. Las naves científicas nuevas empiezan en automático. */
export function megaPreTurn(g: GState): string[] {
  const m = mega(g);
  const seen = (m.autoSeen ??= []);
  for (const f of fl(g).fleets)
    if ((f.ships.cientifica ?? 0) > 0 && !seen.includes(f.id)) {
      seen.push(f.id);
      // solo las que van sueltas (una flota de guerra con una científica dentro decide el jugador)
      if (Object.entries(f.ships).every(([c, n]) => !n || c === 'cientifica') && !f.path.length && !f.convoy && !m.auto.includes(f.id)) m.auto.push(f.id);
    }
  if (!m.auto.length) return [];
  const notes: string[] = [];
  const gal = galaxy(g);
  const taken = new Set<string>();
  for (const id of [...m.auto]) {
    const f = fleetById(g, id);
    if (!f || !f.ships.cientifica) {
      m.auto = m.auto.filter((x) => x !== id);
      continue;
    }
    if (f.prog || f.path.length) {
      if (f.path.length) taken.add(f.path[f.path.length - 1]);
      continue;
    }
    // sin escolta y con patrullas hostiles aquí: se retira a un vecino tranquilo
    const hostile = (sys: string) => fl(g).patrols.some((p) => p.at === sys && !p.civil && !atPeace(p.fac, g));
    if (!armada(f) && hostile(f.at)) {
      const safe = gal.adj[f.at].filter((l) => l.kind !== 'salto' && l.danger <= 1).map((l) => (l.a === f.at ? l.b : l.a)).find((o) => !hostile(o) && !taken.has(o));
      if (safe) {
        f.path = [safe];
        notes.push(L(`🛰 La nave científica de ${f.name} se retira de ${gal.byId[f.at].name}: hay patrullas hostiles y va sin escolta.`, `🛰 ${f.name}’s science ship withdraws from ${gal.byId[f.at].name}: hostile patrols and no escort.`));
        continue;
      }
    }
    // aquí hay ruinas o un punto sin estudiar: se pone a ello
    const here = sciGoalAt(g, f.at);
    if (here === 'sitio' && !taskBlock(g, f.at) && !startTask(f.at))
      notes.push(L(`🔬 La nave científica de ${f.name} empieza a trabajar el sitio de ${gal.byId[f.at].name}.`, `🔬 ${f.name}’s science ship starts working the site at ${gal.byId[f.at].name}.`));
    if (sciBusyHere(g, f)) continue;
    // búsqueda en anchura por rutas que su escolta (o la regla de convoy) aguanta: lo más valioso a menos saltos
    // prudente: sin escolta solo rutas de Amenaza 1 (4 % de riesgo por ruta); con escolta, lo que esta aguante + 1
    const maxD = armada(f) + 1;
    const vis = new Set([f.at]);
    let frontier = [f.at];
    let best: { sys: string; score: number; goal: SciGoal } | null = null;
    for (let depth = 1; depth <= 8 && frontier.length; depth++) {
      const next: string[] = [];
      for (const s of frontier)
        for (const l of gal.adj[s]) {
          if (l.kind === 'salto' || l.danger > maxD) continue;
          const o = l.a === s ? l.b : l.a;
          if (vis.has(o)) continue;
          vis.add(o);
          next.push(o);
          if (taken.has(o)) continue;
          // sin escolta no se mete donde hay patrullas hostiles
          if (!armada(f) && fl(g).patrols.some((p) => p.at === o && !p.civil && !atPeace(p.fac, g))) continue;
          const goal = sciGoalAt(g, o);
          if (!goal) continue;
          const score = depth + GOAL_RANK[goal] * 1.5; // una expedición a 4 saltos gana a un sondeo a 1
          if (!best || score < best.score) best = { sys: o, score, goal };
        }
      frontier = next;
    }
    if (!best) continue;
    const path = findPath(g, f.at, best.sys, f.mode, maxD);
    if (!path) continue;
    f.path = path;
    taken.add(best.sys);
    const why = { expedicion: L('emprender una expedición', 'undertake an expedition'), sitio: L('trabajar un sitio descubierto', 'work a discovered site'), fenomeno: L('estudiar un fenómeno disforme', 'study a Warp phenomenon'), sondeo: L('sondearlo', 'survey it') }[best.goal];
    notes.push(L(`🛰 La nave científica de ${f.name} pone rumbo sola a ${gal.byId[best.sys].name} para ${why}.`, `🛰 Science ship in ${f.name} sets course automatically for ${gal.byId[best.sys].name} to ${why}.`));
  }
  return notes;
}

// ───────── fin de turno ─────────
export function megaTurn(g: GState): string[] {
  const notes: string[] = [];
  const m = mega(g);
  const gal = galaxy(g);
  // saltos de relé
  for (const [id, to] of Object.entries(m.jumps)) {
    const f = fleetById(g, id);
    if (f && relayReady(g, to) && relayReady(g, f.at) && !f.prog) {
      notes.push(
        L(
          `⚡ La flota ${f.name} salta por los relés de ${gal.byId[f.at].name} a ${gal.byId[to].name}.`,
          `⚡ Fleet ${f.name} jumps via relays from ${gal.byId[f.at].name} to ${gal.byId[to].name}.`,
        ),
      );
      f.at = to;
      f.path = [];
    } else if (f) {
      // el salto estaba pagado pero ya no es posible: se devuelve lo reservado y se avisa
      for (const [k, v] of Object.entries(JUMP_COST)) {
        const bag = projectStock(g, f.at, k as GRes);
        bag[k as GRes] = (bag[k as GRes] ?? 0) + (v ?? 0);
      }
      notes.push(L(`⚡ El salto de ${f.name} se cancela (la flota o los relés ya no lo permiten): se devuelve ${bagText(JUMP_COST)}.`, `⚡ ${f.name}'s jump is cancelled (the fleet or the relays no longer allow it): ${bagText(JUMP_COST)} refunded.`));
    }
  }
  m.jumps = {};
  // relés en obras (una nave de construcción en órbita, recursos del sector)
  for (const [sys, r] of Object.entries(m.relays)) {
    if (r.left <= 0) continue;
    if (ownerOf(g, sys) !== 'anarquia') {
      delete m.relays[sys];
      continue;
    }
    if (!buildersAt(g, sys)) continue;
    const miss = drawTurn(g, sys, projectShare(RELAY_COST, RELAY_TURNS));
    if (miss) {
      notes.push(
        L(
          `🏗 El relé de ${gal.byId[sys].name} se para: faltan ${miss} en el almacén del sector.`,
          `🏗 Relay at ${gal.byId[sys].name} stalled: missing ${miss} in sector warehouse.`,
        ),
      );
      continue;
    }
    if (--r.left === 0) {
      completeMilestone(g, r.operation);
      notes.push(L(`⚡ Relé de transporte terminado en ${gal.byId[sys].name}.`, `⚡ Transport relay completed at ${gal.byId[sys].name}.`));
    }
  }
  // esfera de Dyson
  const d = m.dyson;
  if (d && d.stage < DYSON_STAGES.length && ownerOf(g, d.sys) === 'anarquia') {
    const st = DYSON_STAGES[d.stage];
    if (!buildersAt(g, d.sys)) d.stalled = L('sin nave de construcción en órbita', 'no construction ship in orbit');
    else {
      const miss = drawTurn(g, d.sys, projectShare(st.cost, st.turns));
      if (miss) {
        if (!d.stalled || d.stalled.startsWith('sin nave') || d.stalled.startsWith('no construction'))
          notes.push(
            L(
              `☀ La Esfera de Dyson se para: faltan ${miss} en el almacén de ${gal.byId[d.sys].name}. Llévalo con convoyes.`,
              `☀ Dyson Sphere stalled: missing ${miss} in ${gal.byId[d.sys].name}'s warehouse. Deliver it by convoy.`,
            ),
          );
        d.stalled = miss;
      } else {
        d.stalled = undefined;
        if (++d.prog >= st.turns) {
          d.stage += 1;
          if (d.stage === DYSON_STAGES.length) completeMilestone(g, d.operation);
          d.prog = 0;
          notes.push(
            L(
              `☀ Esfera de Dyson Oscura: etapa ${d.stage}/${DYSON_STAGES.length} (${st.name}) terminada en ${gal.byId[d.sys].name}.`,
              `☀ Dark Dyson Sphere: stage ${d.stage}/${DYSON_STAGES.length} (${st.name}) completed at ${gal.byId[d.sys].name}.`,
            ),
          );
          log(g, 'sistema', L(`☀ Esfera de Dyson: ${st.name} terminada.`, `☀ Dyson Sphere: ${st.name} completed.`));
        }
      }
    }
  }
  // terraformación: cambio gradual del mundo mientras dura
  for (const [k, t] of Object.entries(m.terra)) {
    const [sys, bid] = k.split(':');
    const def = TERRA[t.kind];
    if (ownerOf(g, sys) !== 'anarquia') {
      delete m.terra[k];
      continue;
    }
    const miss = drawTurn(g, sys, projectShare(def.cost, def.turns));
    const b = gal.byId[sys].bodies.find((x) => x.id === bid);
    if (miss) {
      if (!t.stalled)
        notes.push(
          L(
            `🌱 ${def.name} en ${b?.name ?? sys} se para: faltan ${miss} en el almacén del sector.`,
            `🌱 ${def.name} on ${b?.name ?? sys} stalled: missing ${miss} in sector warehouse.`,
          ),
        );
      t.stalled = miss;
      continue;
    }
    t.stalled = undefined;
    t.prog += 1;
    const bd = (m.body[k] ??= {});
    for (const [f, v] of Object.entries(def.gain) as ['habit' | 'minerals' | 'water', number][]) bd[f] = (bd[f] ?? 0) + v / def.turns;
    if (t.prog >= def.turns) {
      // el último incremento ya está en m.body: se vuelve a leer el mundo con él aplicado
      const b = galaxy(g).byId[sys].bodies.find((x) => x.id === bid);
      completeMilestone(g, t.operation);
      delete m.terra[k];
      (m.done[k] ??= []).push(t.kind);
      if (t.kind === 'bastion') {
        const dd = (gu(g).def[sys] ??= {});
        dd.bunker = Math.min(DEF_MAX, (dd.bunker ?? 0) + 1);
      }
      notes.push(
        L(
          `🌱 ${def.name} completada en ${b?.name ?? sys}.${t.kind === 'respirabilidad' && b && habitable(b) ? ' ¡El mundo ya es habitable!' : ''}`,
          `🌱 ${def.name} completed on ${b?.name ?? sys}.${t.kind === 'respirabilidad' && b && habitable(b) ? ' The world is now habitable!' : ''}`,
        ),
      );
      log(g, 'sistema', L(`🌱 ${def.name} completada en ${b?.name}.`, `🌱 ${def.name} completed on ${b?.name}.`));
      // 🌍 Respirabilidad Básica (Industria II): el mundo recién habitable recibe una colonia de colonos voluntarios
      const inst = eco(g).inst;
      if (t.kind === 'respirabilidad' && b && habitable(b) && unlocked(g, 'nuevo:colonia_terraformada') && !(inst[k] ?? []).some((i) => i.k === 'colonia')) {
        foundInstall(g, sys, b.id, { k: 'colonia', lvl: 1 });
        notes.push(L(`🌍 Los primeros colonos llegan solos a ${b.name}: ya tiene colonia.`, `🌍 The first settlers arrive on ${b.name} unbidden: it now has a colony.`));
      }
    }
  }
  return notes;
}

// ───────── efectos sobre las estadísticas del árbol ─────────
EFFECT_SOURCES.push((g, stat, ctx) => {
  const m = (g as GState & { mega?: MegaState }).mega;
  if (!m) return [];
  const out: Efecto[] = [];
  const add = (v: number | undefined) => v && out.push({ stat, valor: v, modo: 'aditivo' });
  if (m.dyson && m.dyson.stage > 0 && ownerOf(g, m.dyson.sys) === 'anarquia') {
    const fx = dysonFx(m.dyson.stage);
    add((fx.global as Partial<Record<Stat, number>>)[stat]);
    if (ctx.sys === m.dyson.sys) add((fx.sector as Partial<Record<Stat, number>>)[stat]);
  }
  if (ctx.sys) for (const [k, list] of Object.entries(m.done)) if (k.startsWith(`${ctx.sys}:`)) for (const t of list) add(TERRA[t].fx[stat]);
  return out;
});

/** Para la Cogitadora y el informe. */
export function megaSnapshot(g: GState) {
  const m = mega(g);
  const gal = galaxy(g);
  return {
    esfera_dyson: m.dyson ? `${gal.byId[m.dyson.sys].name}: etapa ${m.dyson.stage}/${DYSON_STAGES.length}${m.dyson.stalled ? ` (parada: ${m.dyson.stalled})` : ''}` : null,
    reles: Object.entries(m.relays).map(([s, r]) => `${gal.byId[s].name}${r.left ? ` (obras ${r.left})` : ''}`),
    terraformacion: Object.entries(m.terra).map(([k, t]) => `${TERRA[t.kind].name} en ${gal.byId[k.split(':')[0]].name}`),
  };
}
