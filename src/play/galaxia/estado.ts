// 🌌 ESTADO DE LA GRAN CRUZADA (v2). La galaxia sale de la semilla; aquí solo se guarda lo que cambia: dueños,
// guarniciones, lo explorado, las sondas activas, recursos, Amenaza y turno. Vive en temple().crusade con v = 2.
import { getLang, L } from '../../i18n';
import { megaPreTurn, megaSnapshot, megaTurn } from './megaproyectos';
import { espSnapshot, espTurn } from './espionaje';
import { enclaveSnapshot, enclaveTurn } from './enclave';
import { saveTemple, temple } from '../templo';
import { obrasTurn } from './obras';
import { ECO, fmt, x100 } from './escala';
import { guerraSnapshot, guerraTurn } from './guerra';
import { tallerTurn } from './taller';
import { politicsSnapshot, politicsTurn, seedStarters } from './politica';
import { creditosTurn } from './creditos';
import { hitosCheck } from './hitos';
import { logisticsSnapshot, logisticsTurn, watchEyes } from './logistica';
import { llamaSnapshot, llamaSystems, llamaTurn, seedLlama } from './llama';
import { mercTurn } from './mercenarios';
import { asesorTurn } from './asesor';
import { expTurn } from './expediciones';
import { cazaPreTurn } from './caza';
import { bombardTurn } from './bombardeo';
import { colonosTurn } from './colonos';
import { insurgenciaTurn } from './insurgencia';
import { agentsTurn, intelSnapshot } from './agentes';
import { rivalsTurn } from './rivales';
import { allyEyes, dipSnapshot, dipTurn } from './diplomacia';
import { economy, economyTurn, fundJobs, seedEconomy } from './economia';
import { gobiernoTurn } from './gobierno';
import { fl, fleetEyes, fleetsSnapshot, fleetsTurn, seedFleets } from './flotas';
import { pendingBattle } from './batallas';
import { empireoTurn, empSnapshot, probeCostMult, probeTurns } from './empireo';
import { generateGalaxy, other, type Fac, type Galaxy, type Lane, type LaneKind, type Sys } from './gen';
import { reportPromisedProbe } from './intercom';
import type { Body as GBody } from './gen';

export type GRes = 'ceramita' | 'alimentos' | 'armas' | 'explosivos' | 'oro' | 'diamantes' | 'adamantium' | 'materia' | 'agua' | 'bienes';
export const GRES: GRes[] = ['ceramita', 'alimentos', 'agua', 'bienes', 'armas', 'explosivos', 'oro', 'diamantes', 'adamantium', 'materia'];
export const GRES_INFO: Record<GRes, { name: string; sign: string; color: string }> = {
  ceramita: { get name() { return L('Ceramita', 'Ceramite'); }, sign: '⛊', color: '#cbd5e1' },
  alimentos: { get name() { return L('Alimentos', 'Food'); }, sign: '🌾', color: '#a3e635' },
  agua: { get name() { return L('Agua', 'Water'); }, sign: '💧', color: '#38bdf8' },
  bienes: { get name() { return L('Bienes de consumo', 'Consumer goods'); }, sign: '📦', color: '#fdba74' },
  armas: { get name() { return L('Armas', 'Weapons'); }, sign: '🔫', color: '#fca5a5' },
  explosivos: { get name() { return L('Explosivos', 'Explosives'); }, sign: '💥', color: '#fb923c' },
  oro: { get name() { return L('Oro', 'Gold'); }, sign: '🪙', color: '#facc15' },
  diamantes: { get name() { return L('Diamantes', 'Diamonds'); }, sign: '💎', color: '#67e8f9' },
  adamantium: { get name() { return L('Adamantium', 'Adamantium'); }, sign: '⬢', color: '#94a3b8' },
  materia: { get name() { return L('Materia oscura', 'Dark matter'); }, sign: '🌑', color: '#a78bfa' },
};

export interface GLog {
  turn: number;
  kind: 'sistema' | 'sonda' | 'turno' | 'imperio' | 'flota';
  text: string;
}
export interface GState {
  v: 2;
  seed: number;
  turn: number;
  owner: Record<string, Fac>; // solo los que cambian respecto al inicio
  garrison: Record<string, number>; // ídem
  explored: string[]; // sistemas vistos alguna vez (se recuerda lo último que se supo)
  known: Record<string, Fac>; // último dueño conocido de cada sistema explorado
  probes: Probe[]; // sondas: viajan hasta su objetivo, ven el sistema y sus vecinos y lo sondean
  res: Record<GRes, number>;
  threat: number;
  log: GLog[];
  diario?: { turn: number; text: string }[]; // 📜 todos los avisos de cada jornada (obras, botaduras, reclutas…): lo que leen los dioses y sus jueces
}

export const FAC_COLOR: Record<Fac, string> = { anarquia: '#ef4444', imperio: '#E2B865', tau: '#38bdf8', orkos: '#65a30d', libre: '#64748b', llama: '#f97316' };
export const FAC_NAME: Record<Fac, string> = {
  anarquia: 'The Anarchist Wind',
  get imperio() { return L('Imperio', 'Imperium'); },
  get tau() { return L("Imperio T'au", "T'au Empire"); },
  get orkos() { return L('Orkos', 'Orks'); },
  get libre() { return L('Sin dueño', 'Unclaimed'); },
  get llama() { return L('Llama Negra', 'Black Flame'); },
};
export const LANE_STYLE: Record<LaneKind, { name: string; color: string; dash?: string; text: string }> = {
  imperial: {
    get name() { return L('Vía imperial', 'Imperial hyperlane'); },
    color: '#E2B865',
    get text() { return L('Patrullada y vigilada por la Armada. Usarla hace saltar todas las alarmas.', 'Patrolled and watched by the Navy. Using it triggers every alarm.'); },
  },
  esfera: {
    get name() { return L('Red de la Esfera', 'Sphere network'); },
    color: '#38bdf8',
    get text() { return L("Corredor t'au con balizas: los sensores lo registran todo.", "Beacon-lined T'au corridor: sensors log everything."); },
  },
  senda: {
    get name() { return L('Senda orka', 'Ork track'); },
    color: '#65a30d',
    dash: '4 3',
    get text() { return L('A los orkos les da igual quién pase… pero las piratean ellos.', 'Orks do not care who passes… though they raid them anyway.'); },
  },
  anarquista: {
    get name() { return L('Rumbo anarquista', 'Anarchist lane'); },
    color: '#ef4444',
    get text() { return L('Tus rutas: nadie las vigila.', 'Your own routes: nobody watches them.'); },
  },
  frontera: {
    get name() { return L('Ruta fronteriza', 'Border lane'); },
    color: '#f59e0b',
    dash: '8 4',
    get text() { return L('Entra en territorio de una facción: puestos de control a medio vigilar.', 'Enters faction space: half-watched checkpoints.'); },
  },
  muerta: {
    get name() { return L('Ruta muerta', 'Dead lane'); },
    color: '#475569',
    dash: '2 4',
    get text() { return L('Nadie la vigila, pero hay piratas, restos y tormentas.', 'Unwatched, yet plagued by pirates, wrecks, and warp storms.'); },
  },
  contrabando: {
    get name() { return L('Ruta de contrabando', 'Smuggler route'); },
    color: '#c084fc',
    dash: '1 3',
    get text() { return L('Pasa por debajo de los sensores: apenas levanta sospechas.', 'Skims beneath sensor sweeps: barely raises suspicion.'); },
  },
  salto: {
    get name() { return L('Salto disforme', 'Warp jump'); },
    color: '#a855f7',
    dash: '10 6',
    get text() { return L('Un atajo a través de la disformidad: rapidísimo y muy peligroso.', 'A shortcut through the Warp: blistering fast and lethal.'); },
  },
};
const ALARM_ES = ['silenciosa', 'discreta', 'vigilada', 'alarma total'];
const ALARM_EN = ['silent', 'discreet', 'watched', 'full alarm'];
export const ALARM_NAME: string[] = new Proxy(ALARM_ES, {
  get(_, p) {
    return Reflect.get(getLang() === 'en' ? ALARM_EN : ALARM_ES, p);
  },
});

const PROBE_BASE: Partial<Record<GRes, number>> = x100({ oro: 6 }); // las sondas se pagan en oro
/** Coste y duración de una sonda (las sondas disformes duran el doble y cuestan la mitad). */
export const probeCost = (): Partial<Record<GRes, number>> => Object.fromEntries(Object.entries(PROBE_BASE).map(([k, v]) => [k, Math.ceil((v ?? 0) * probeCostMult())]));
export const probeLife = () => probeTurns();
/** Una sonda: sale de un sistema tuyo o de una nave científica, viaja (arrive) y al llegar sondea el sistema. */
export interface Probe {
  sys: string;
  operation?: string;
  until: number; // se apaga al empezar este turno
  from?: string; // desde dónde se lanzó
  arrive?: number; // turno en que llega (sin dato: ya estaba allí)
  scanned?: boolean; // ya ha sondeado el sistema
}
export const PROBE_RANGE = 8; // saltos
export const probeSpeed = () => (probeTurns() > 5 ? 3 : 2); // saltos por turno (las sondas disformes, 3)
export const probeScanTurns = () => (probeTurns() > 5 ? 1 : 2); // turnos de sondeo al llegar
/** ¿Está la sonda ya en su sistema? */
export const probeHere = (g: GState, p: Probe) => (p.arrive ?? 0) <= g.turn && p.until > g.turn;
/** Puntos de lanzamiento: tus sistemas y los sistemas donde hay una nave científica parada. */
function launchPoints(g: GState): string[] {
  const pts = new Set(mineSys(g).map((s) => s.id));
  const fleets = (g as GState & { fl?: { fleets: { at: string; prog: number; ships: Record<string, number | undefined> }[] } }).fl?.fleets ?? [];
  for (const f of fleets) if (!f.prog && (f.ships.cientifica ?? 0) > 0) pts.add(f.at);
  return [...pts];
}
/** El punto de lanzamiento más cercano a un sistema (en saltos) y la distancia. */
export function probeOrigin(g: GState, target: string): { from: string; jumps: number } | null {
  const gal = galaxy(g);
  const starts = new Set(launchPoints(g));
  if (!starts.size) return null;
  const dist = new Map<string, number>([[target, 0]]);
  const q = [target];
  while (q.length) {
    const id = q.shift()!;
    const d = dist.get(id)!;
    if (starts.has(id)) return { from: id, jumps: d };
    if (d >= PROBE_RANGE) continue;
    for (const l of gal.adj[id]) {
      const o = other(l, id);
      if (!dist.has(o)) (dist.set(o, d + 1), q.push(o));
    }
  }
  return null;
}
/** Turnos de viaje de una sonda hasta ese sistema. */
export const probeTravel = (jumps: number) => Math.ceil(jumps / probeSpeed());

const ext = () => temple() as ReturnType<typeof temple> & { crusade?: unknown };
const revisadas = new WeakSet<object>();
/** La Gran Cruzada activa (null si no hay). */
export function gstate(): GState | null {
  const c = ext().crusade as (GState & { eco100?: boolean }) | undefined;
  if (!c || c.v !== 2) return null;
  // partidas de antes de la escala ×100: se multiplican una vez
  if (!c.eco100) {
    c.eco100 = true;
    if (Object.values(c.res).reduce((a, v) => a + (v ?? 0), 0) < 3000) {
      for (const k of Object.keys(c.res) as GRes[]) c.res[k] = (c.res[k] ?? 0) * ECO;
      const e = (c as unknown as { eco?: { labor: number } }).eco;
      if (e) e.labor *= ECO;
    }
  }
  // 🔥 partidas en las que la Llama Negra se quedó sin mundos: en cada carga se comprueba (una vez por objeto) y, si no le
  // queda ninguno, se le devuelven sus sistemas de salida que sigan libres y se guarda en el acto.
  if (!revisadas.has(c)) {
    revisadas.add(c);
    if (!Object.values(c.owner).includes('llama') && !llamaSystems(c).length) {
      seedLlama(c);
      refreshFog(c);
      const n = llamaSystems(c).length;
      console.info(`[llama] la Llama Negra recupera ${n} sistemas`);
      if (n) setTimeout(() => save(), 0);
    }
  }
  return c;
}
/** La galaxia de la semilla, con los cambios de la terraformación aplicados (la generada se comparte en caché: se restaura cada vez). */
const TERRA_ORIG = new Map<GBody, { habit: number; minerals: number; water: number }>();
export const galaxy = (g: GState): Galaxy => {
  const gal = generateGalaxy(g.seed);
  const mods = (g as GState & { mega?: { body: Record<string, { habit?: number; minerals?: number; water?: number }> } }).mega?.body;
  if (!TERRA_ORIG.size && !mods) return gal;
  for (const [b, o] of TERRA_ORIG) Object.assign(b, o);
  TERRA_ORIG.clear();
  for (const [k, d] of Object.entries(mods ?? {})) {
    const [sys, bid] = k.split(':');
    const b = gal.byId[sys]?.bodies.find((x) => x.id === bid);
    if (!b) continue;
    TERRA_ORIG.set(b, { habit: b.habit, minerals: b.minerals, water: b.water });
    b.habit = Math.min(100, Math.round(b.habit + (d.habit ?? 0)));
    b.minerals = Math.min(100, Math.round(b.minerals + (d.minerals ?? 0)));
    b.water = Math.min(100, Math.round(b.water + (d.water ?? 0)));
  }
  return gal;
};
export const save = () => {
  // recuento para la pantalla de inicio («Continuar Cruzada · turno N · M mundos»)
  const g = gstate();
  if (g) (g as GState & { worlds?: number }).worlds = mineSys(g).length;
  saveTemple(true);
};

export function startGalaxy(seed = Math.floor(Math.random() * 2 ** 31)): GState {
  const gal = generateGalaxy(seed);
  const g: GState & { eco100?: boolean } = {
    eco100: true,
    v: 2,
    seed,
    turn: 1,
    owner: {},
    garrison: {},
    explored: [],
    known: {},
    probes: [],
    // ×100; da para una nave colonia en el primer turno… o para volcarlo todo en infraestructura
    res: x100({ ceramita: 70, alimentos: 45, agua: 40, bienes: 30, armas: 20, explosivos: 10, oro: 40, diamantes: 2, adamantium: 0, materia: 4 }),
    threat: 0,
    log: [],
  };
  ext().crusade = g;
  seedEconomy(g);
  seedFleets(g);
  seedLlama(g);
  refreshFog(g);
  seedStarters(g); // encargos de bienvenida de los gremios (oro)
  log(
    g,
    'sistema',
    L(
      `Roca Negra. Un asteroide hueco en un sector perdido, rodeado por la zona muerta. Más allá, el Imperio, los T'au y los orkos. Galaxia ${seed}: ${gal.systems.length} sistemas.`,
      `Black Rock. A hollow asteroid in a lost sector, surrounded by the dead zone. Beyond lie the Imperium, the T'au, and the Orks. Galaxy ${seed}: ${gal.systems.length} systems.`,
    ),
  );
  save();
  return g;
}

export const ownerOf = (g: GState, id: string): Fac => g.owner[id] ?? galaxy(g).byId[id].owner;
export const garrisonOf = (g: GState, id: string): number => g.garrison[id] ?? galaxy(g).byId[id].garrison;
export const mineSys = (g: GState): Sys[] => galaxy(g).systems.filter((s) => ownerOf(g, s.id) === 'anarquia');

/** 📜 Apunta en el diario de la jornada los avisos que recibe el Rey (sin repetir), para que los dioses vean todo lo que pasó. */
export function apuntaDiario(g: GState, notes: string[], turn = g.turn) {
  const d = g.diario ?? [];
  const seen = new Set(d.filter((x) => x.turn >= turn - 1).map((x) => x.text));
  for (const n of notes) {
    const t = n.replace(/\s+/g, ' ').trim().slice(0, 260);
    if (t && !seen.has(t)) (d.push({ turn, text: t }), seen.add(t));
  }
  g.diario = d.slice(-900);
}
export function log(g: GState, kind: GLog['kind'], text: string) {
  g.log = [...g.log, { turn: g.turn, kind, text }].slice(-300);
}

// ───────── niebla de guerra ─────────
/** Lo que ves AHORA: tus sistemas, los vecinos a un salto (sensores) y lo que vigilan tus sondas. */
export function visibleSet(g: GState): Set<string> {
  const gal = galaxy(g);
  const v = new Set<string>();
  const around = (id: string) => {
    v.add(id);
    for (const l of gal.adj[id]) if (l.kind !== 'salto') v.add(other(l, id));
  };
  for (const s of mineSys(g)) around(s.id);
  for (const p of g.probes) if (probeHere(g, p)) around(p.sys);
  for (const id of fleetEyes(g)) around(id);
  for (const id of allyEyes(g)) v.add(id); // visión compartida de los aliados
  for (const s of llamaSystems(g)) v.add(s.id); // y la de la Llama Negra
  for (const id of watchEyes(g)) v.add(id); // atalayas y puestos avanzados
  return v;
}
/** Lo visible pasa a explorado y se apunta su dueño actual. */
export function refreshFog(g: GState) {
  const ex = new Set(g.explored);
  for (const id of visibleSet(g)) {
    ex.add(id);
    g.known[id] = ownerOf(g, id);
  }
  g.explored = [...ex];
}
export const isExplored = (g: GState, id: string) => g.explored.includes(id);
/** Una ruta se conoce si se han explorado sus dos extremos. */
export const laneKnown = (g: GState, l: Lane, ex: Set<string>) => ex.has(l.a) && ex.has(l.b);

export function canPay(g: GState, cost: Partial<Record<GRes, number>>) {
  return Object.entries(cost).every(([k, v]) => (g.res[k as GRes] ?? 0) >= (v ?? 0));
}
export function pay(g: GState, cost: Partial<Record<GRes, number>>) {
  for (const [k, v] of Object.entries(cost)) g.res[k as GRes] = (g.res[k as GRes] ?? 0) - (v ?? 0);
}
// ───────── almacenes por sector ─────────
/** Recursos de tesoro común (el oro paga sueldos y mantenimiento en todo el imperio); el resto vive en el almacén de cada sector. */
export const GLOBAL_RES: GRes[] = ['oro'];
/** El almacén de un sector: Roca Negra usa la reserva central; los demás, el suyo (lo traen y llevan los convoyes). */
export function stockOf(g: GState, sys: string): Partial<Record<GRes, number>> {
  if (sys === galaxy(g).home) return g.res;
  const e = g as GState & { eco?: { stock: Record<string, Partial<Record<GRes, number>>> } };
  if (!e.eco) return {};
  return (e.eco.stock[sys] ??= {});
}
const bagFor = (g: GState, sys: string, k: GRes) => (GLOBAL_RES.includes(k) ? g.res : stockOf(g, sys));
/** ¿Hay en ese sector (y en el tesoro, para el oro) lo que cuesta? */
export const canPayAt = (g: GState, sys: string, cost: Partial<Record<GRes, number>>) => Object.entries(cost).every(([k, v]) => (bagFor(g, sys, k as GRes)[k as GRes] ?? 0) >= (v ?? 0));
export function payAt(g: GState, sys: string, cost: Partial<Record<GRes, number>>) {
  for (const [k, v] of Object.entries(cost)) {
    const b = bagFor(g, sys, k as GRes);
    b[k as GRes] = (b[k as GRes] ?? 0) - (v ?? 0);
  }
}
/** «Necesitas …» con lo que falta en el almacén de ese sector. */
export function lackAt(g: GState, sys: string, cost: Partial<Record<GRes, number>>): string {
  const miss = Object.fromEntries(
    Object.entries(cost)
      .map(([k, v]) => [k, (v ?? 0) - (bagFor(g, sys, k as GRes)[k as GRes] ?? 0)] as const)
      .filter(([, v]) => v > 0),
  );
  const here = sys === galaxy(g).home ? L('Roca Negra', 'Black Rock') : galaxy(g).byId[sys].name;
  return L(
    `Necesitas ${bagText(cost)}. Faltan en el almacén de ${here}: ${bagText(miss)}${sys === galaxy(g).home ? '' : ' (tráelo con un convoy)'}.`,
    `You need ${bagText(cost)}. Missing in ${here}'s warehouse: ${bagText(miss)}${sys === galaxy(g).home ? '' : ' (bring it with a convoy)'}.`,
  );
}
export const bagText = (b: Partial<Record<GRes, number>>) =>
  Object.entries(b)
    .map(([k, v]) => `${fmt(v ?? 0)} ${GRES_INFO[k as GRes].name.toLowerCase()}`)
    .join(', ');

/** Sonda de largo alcance: sale del sistema tuyo o de la nave científica más cercana, viaja y vigila y sondea el objetivo. */
export function probeBlock(g: GState, id: string): string | null {
  if (g.probes.some((p) => p.sys === id && p.until > g.turn)) return L('Ya hay una sonda en ese sistema o de camino.', 'There is already a probe in or en route to that system.');
  if (!probeOrigin(g, id)) return L(`Fuera de alcance: las sondas llegan a ${PROBE_RANGE} saltos de un sistema tuyo o de una nave científica.`, `Out of range: probes reach ${PROBE_RANGE} jumps from one of your systems or a science ship.`);
  if (!canPay(g, probeCost())) return L(`Necesitas ${bagText(probeCost())}.`, `You need ${bagText(probeCost())}.`);
  return null;
}
export function launchProbe(id: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const b = probeBlock(g, id);
  if (b) return b;
  pay(g, probeCost());
  const o = probeOrigin(g, id)!;
  const arrive = g.turn + probeTravel(o.jumps);
  g.probes = [...g.probes.filter((p) => p.until > g.turn), { sys: id, from: o.from, arrive, until: arrive + probeLife() }];
  reportPromisedProbe(g, id);
  refreshFog(g);
  log(
    g,
    'sonda',
    arrive > g.turn
      ? L(
          `Sonda lanzada desde ${galaxy(g).byId[o.from].name} hacia ${galaxy(g).byId[id].name}: llega en ${arrive - g.turn} turno${arrive - g.turn > 1 ? 's' : ''} y tarda ${probeScanTurns()} en sondearlo.`,
          `Probe launched from ${galaxy(g).byId[o.from].name} toward ${galaxy(g).byId[id].name}: arrives in ${arrive - g.turn} turn${arrive - g.turn > 1 ? 's' : ''} and takes ${probeScanTurns()} to survey.`,
        )
      : L(
          `Sonda en órbita de ${galaxy(g).byId[id].name}: lo sondea en ${probeScanTurns()} turnos.`,
          `Probe in orbit around ${galaxy(g).byId[id].name}: surveys it in ${probeScanTurns()} turns.`,
        ),
  );
  save();
  return null;
}

/** Fin de turno: producción y consumo, voluntarios, astilleros, flotas y convoyes, patrullas, sondas. */
export function endTurnBlock(g: GState): string | null {
  if (pendingBattle(g)) return L('Reanuda o abandona la batalla pendiente antes de acabar el turno.', 'Resume or abandon the pending battle before ending the turn.');
  if (fl(g).naval?.some((rec) => rec.pausa)) return L('Decide el asalto al puente antes de acabar el turno.', 'Decide what to do about the bridge assault before ending the turn.');
  return null;
}

export function endTurn(): string[] {
  const g = gstate();
  if (!g) return [];
  const block = endTurnBlock(g);
  if (block) return [block];
  const notes: string[] = [];
  notes.push(...cazaPreTurn(g));
  notes.push(...megaPreTurn(g));
  // Contrato del día: primero se produce y se consume (economyTurn); después los convoyes descargan (fleetsTurn) y
  // lo recién llegado solo paga obras en espera (fundJobs). Lo que llega hoy no evita el consumo de hoy.
  notes.push(...economyTurn(g));
  notes.push(...fleetsTurn(g));
  fundJobs(g, notes); // 📦 lo que acaban de descargar los convoyes paga las obras que lo esperaban
  notes.push(...bombardTurn(g));
  notes.push(...colonosTurn(g));
  notes.push(...insurgenciaTurn(g));
  notes.push(...megaTurn(g));
  notes.push(...espTurn(g));
  notes.push(...mercTurn(g)); // ⚓ compañías libres que acaban contrato
  notes.push(...enclaveTurn(g));
  notes.push(...logisticsTurn(g));
  notes.push(...expTurn(g));
  notes.push(...tallerTurn(g));
  notes.push(...guerraTurn(g));
  notes.push(...empireoTurn(g));
  notes.push(...dipTurn(g));
  notes.push(...agentsTurn(g));
  notes.push(...rivalsTurn(g, visibleSet(g)));
  notes.push(...llamaTurn(g));
  notes.push(...obrasTurn(g));
  notes.push(...politicsTurn(g, notes));
  notes.push(...creditosTurn(g));
  notes.push(...gobiernoTurn(g));
  notes.push(...hitosCheck(g, 1)); // gestas: los dioses se manifiestan
  asesorTurn(g);
  apuntaDiario(g, notes);
  g.turn += 1;
  const gone = g.probes.filter((p) => p.until <= g.turn);
  g.probes = g.probes.filter((p) => p.until > g.turn);
  for (const p of gone) notes.push(L(`📡 La sonda de ${galaxy(g).byId[p.sys].name} se ha quedado sin energía.`, `📡 The probe at ${galaxy(g).byId[p.sys].name} ran out of power.`));
  for (const p of g.probes)
    if (p.arrive === g.turn)
      notes.push(
        L(
          `📡 La sonda llega a ${galaxy(g).byId[p.sys].name}: lo vigila y empieza a sondearlo (${probeScanTurns()} turno${probeScanTurns() > 1 ? 's' : ''}).`,
          `📡 Probe arrived at ${galaxy(g).byId[p.sys].name}: monitoring and beginning survey (${probeScanTurns()} turn${probeScanTurns() > 1 ? 's' : ''}).`,
        ),
      );
  refreshFog(g);
  log(g, 'turno', L(`Turno ${g.turn}.`, `Turn ${g.turn}.`));
  save();
  return notes;
}

/** Lo que Circe y los dioses ven de la Gran Cruzada. */
export function galaxySnapshot() {
  const g = gstate();
  if (!g) return null;
  const gal = galaxy(g);
  const ex = new Set(g.explored);
  const count = (f: Fac) => [...ex].filter((id) => g.known[id] === f).length;
  return {
    turno: g.turn,
    galaxia: `${gal.systems.length} sistemas; explorados ${ex.size}`,
    tus_sistemas: mineSys(g).map((s) => s.name),
    conocidos: { imperio: count('imperio'), tau: count('tau'), orkos: count('orkos'), sin_dueño: count('libre') },
    recursos_roca_negra: Object.fromEntries(GRES.map((k) => [GRES_INFO[k].name, g.res[k]])),
    megaproyectos: megaSnapshot(g),
    espias: espSnapshot(g),
    enclave: enclaveSnapshot(g),
    almacenes_de_sectores: Object.fromEntries(
      mineSys(g)
        .filter((s) => s.id !== gal.home)
        .map((s) => [s.name, bagText(Object.fromEntries(Object.entries(stockOf(g, s.id)).filter(([k, v]) => v && k !== 'oro'))) || L('vacío', 'empty')]),
    ),
    amenaza: g.threat,
    economia: (() => {
      const e = economy(g);
      const t = (b: Partial<Record<GRes, number>>) => bagText(Object.fromEntries(Object.entries(b).filter(([, v]) => v)));
      return {
        ingresos_por_turno: t(e.income),
        consumo_por_turno: t(e.eats),
        varado_sin_convoy: t(e.stranded),
        mano_de_obra_libre: e.laborFree,
        mano_de_obra_ocupada: e.laborUsed,
        voluntarios_por_turno: e.workers,
      };
    })(),
    anomalias_conocidas: [...ex]
      .map((id) => gal.byId[id])
      .filter((s) => s.bodies.some((b) => b.kind === 'anomalia'))
      .map((s) => `${s.name}: ${s.bodies.find((b) => b.kind === 'anomalia')!.name}`)
      .slice(0, 8),
    ...fleetsSnapshot(g, visibleSet(g)),
    empireo: empSnapshot(g),
    diplomacia: dipSnapshot(g),
    inteligencia: intelSnapshot(g),
    aliado_caos: llamaSnapshot(g),
    logistica: logisticsSnapshot(g),
    politica: politicsSnapshot(g),
    guerra: guerraSnapshot(g),
    sucesos_recientes: g.log.slice(-6).map((l) => l.text),
  };
}
