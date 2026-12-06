// 🏭 ECONOMÍA DE LA GRAN CRUZADA (fase C). Cada cuerpo celeste de tus sistemas admite instalaciones según su tipo y
// sus recursos (minerales, agua, oro, diamantes, habitabilidad). Todas cuestan recursos y MANO DE OBRA (trabajadores
// asignados), que sale de las colonias y de los voluntarios a la causa anarquista. Las colonias comen y beben.
// Lo producido se guarda en el almacén del sistema; solo llega a tu reserva central si el sistema está unido a
// Roca Negra por sistemas tuyos (red interna). Lo demás tendrá que viajar en convoyes (fase D).
import { other, PLANET_TYPES, type Body, type Sys } from './gen';
import { sysProdMult } from './obras';
import { prodMult, safeLane, workersFlat, workersMult } from './empireo';
import { bagText, canPay, galaxy, GRES, GRES_INFO, log, ownerOf, pay, refreshFog, save, type GRes, type GState, gstate, garrisonOf } from './estado';

type Bag = Partial<Record<GRes, number>>;
export type InstKind = 'colonia' | 'granja' | 'agua' | 'mina' | 'oro' | 'diamantes' | 'gas' | 'fundicion' | 'estacion' | 'laboratorio';
export interface Inst {
  k: InstKind;
  lvl: number;
}
export interface InstDef {
  name: string;
  sign: string;
  text: string;
  cost: Bag; // nivel 1 (cada nivel más multiplica)
  labor: number; // trabajadores por nivel
  can: (b: Body) => string | null; // null = se puede construir aquí
  out: (b: Body, lvl: number) => Bag; // producción por turno
  eats?: (lvl: number) => Bag; // consumo por turno
  workers?: (b: Body, lvl: number) => number; // voluntarios que aporta por turno (colonias)
}

const habitable = (b: Body) => b.kind === 'planeta' && b.habit >= 35;
const r = (x: number) => Math.max(0, Math.round(x));

export const INST: Record<InstKind, InstDef> = {
  colonia: {
    name: 'Colonia',
    sign: '🏘',
    text: 'Asentamiento anarquista: da mano de obra cada turno. Come alimentos y bebe agua.',
    cost: { alimentos: 10, agua: 10, ceramita: 8 },
    labor: 0,
    can: (b) => (habitable(b) ? null : 'Solo en planetas habitables (35 % o más).'),
    out: () => ({}),
    eats: (l) => ({ alimentos: l, agua: l }),
    workers: (b, l) => Math.max(1, Math.round((b.habit / 30) * l)),
  },
  granja: {
    name: 'Granjas hidropónicas',
    sign: '🌾',
    text: 'Alimentos según la habitabilidad y el agua del mundo.',
    cost: { ceramita: 5, agua: 5 },
    labor: 2,
    can: (b) => (b.kind === 'planeta' && b.habit >= 20 ? null : 'Necesita un planeta con algo de habitabilidad.'),
    out: (b, l) => ({ alimentos: r(l * (1 + (b.habit / 100) * 3 + (b.water / 100) * 1.5)) }),
  },
  agua: {
    name: 'Extractor de agua',
    sign: '💧',
    text: 'Bombea océanos, funde hielo o exprime asteroides.',
    cost: { ceramita: 6 },
    labor: 1,
    can: (b) => (b.water >= 25 && b.kind !== 'anomalia' && b.kind !== 'gigante' ? null : 'Necesita agua (25 % o más).'),
    out: (b, l) => ({ agua: r(l * (1 + (b.water / 100) * 4)) }),
  },
  mina: {
    name: 'Mina',
    sign: '⛏',
    text: 'Ceramita del mineral; si la veta es rica (70 %+), también adamantium.',
    cost: { ceramita: 4 },
    labor: 2,
    can: (b) => ((b.kind === 'planeta' || b.kind === 'asteroides') && b.minerals >= 20 ? null : 'Necesita minerales (20 % o más).'),
    out: (b, l) => ({ ceramita: r(l * (1 + (b.minerals / 100) * 3)), ...(b.minerals >= 70 ? { adamantium: l } : {}) }),
  },
  oro: {
    name: 'Mina de oro',
    sign: '🪙',
    text: 'Oro para el mercado negro, los sobornos y los astilleros.',
    cost: { ceramita: 6, explosivos: 2 },
    labor: 2,
    can: (b) => ((b.kind === 'planeta' || b.kind === 'asteroides') && b.gold >= 20 ? null : 'Necesita oro (20 % o más).'),
    out: (b, l) => ({ oro: r(l * (1 + (b.gold / 100) * 3)) }),
  },
  diamantes: {
    name: 'Mina de diamantes',
    sign: '💎',
    text: 'Diamantes industriales: blindajes, armas de energía y lujo.',
    cost: { ceramita: 8, explosivos: 3 },
    labor: 3,
    can: (b) => ((b.kind === 'planeta' || b.kind === 'asteroides') && b.diamonds >= 15 ? null : 'Necesita diamantes (15 % o más).'),
    out: (b, l) => ({ diamantes: r(l * (0.5 + (b.diamonds / 100) * 2.5)) }),
  },
  gas: {
    name: 'Cosechadora de gas',
    sign: '🌀',
    text: 'Gases exóticos: materia oscura y promethium para explosivos.',
    cost: { ceramita: 10, adamantium: 2 },
    labor: 2,
    can: (b) => (b.kind === 'gigante' ? null : 'Solo en gigantes gaseosos.'),
    out: (_b, l) => ({ materia: l, explosivos: l }),
  },
  fundicion: {
    name: 'Fundición',
    sign: '🔥',
    text: 'Forja armas y explosivos con el mineral del planeta; en mundos volcánicos o forja, el doble.',
    cost: { ceramita: 8 },
    labor: 3,
    can: (b) => (b.kind === 'planeta' && (b.type === 'volcanico' || b.type === 'forja' || b.minerals >= 45) ? null : 'Necesita un mundo volcánico, forja o con mucho mineral (45 %+).'),
    out: (b, l) => {
      const k = b.type === 'volcanico' || b.type === 'forja' ? 2 : 1;
      return { armas: 2 * l * k, explosivos: l * k };
    },
  },
  estacion: {
    name: 'Estación reactivada',
    sign: '🛰',
    text: 'Comercio clandestino con los que pasan: oro.',
    cost: { ceramita: 6, oro: 4 },
    labor: 1,
    can: (b) => (b.kind === 'estacion' ? null : 'Solo en estaciones abandonadas.'),
    out: (_b, l) => ({ oro: 2 * l }),
  },
  laboratorio: {
    name: 'Laboratorio del Empíreo',
    sign: '🔮',
    text: 'Estudia la anomalía: conocimiento cada turno (más en grietas y ruinas). Algunos investigadores no vuelven a dormir.',
    cost: { ceramita: 10, oro: 6, diamantes: 2 },
    labor: 2,
    can: (b) => (b.kind === 'anomalia' ? null : 'Solo sobre anomalías.'),
    out: () => ({}),
  },
};
export const MAX_LVL = 3;
export const SAFE_LANE = 3; // Amenaza máxima de una ruta para que la red interna funcione sin convoyes
const COLONIZE_BASE: Bag = { alimentos: 12, agua: 12, ceramita: 10 };
/** Cada sistema más cuesta más: un imperio grande es difícil de sostener. */
export const colonizeCost = (g: GState): Bag => {
  const k = 1 + mineCount(g) * 0.35;
  return Object.fromEntries(Object.entries(COLONIZE_BASE).map(([r_, v]) => [r_, Math.round((v ?? 0) * k)])) as Bag;
};
export const colonizeLabor = (g: GState) => 3 + Math.floor(mineCount(g) / 2);
const mineCount = (g: GState) => galaxy(g).systems.filter((s) => ownerOf(g, s.id) === 'anarquia').length;

// ───────── estado de la economía (dentro de GState) ─────────
interface Eco {
  inst: Record<string, Inst[]>; // "sistema:cuerpo" → instalaciones
  stock: Record<string, Bag>; // almacén de cada sistema sin conexión
  labor: number; // mano de obra libre
  income?: Bag; // lo que llegó a la reserva el último turno
}
export function eco(g: GState): Eco {
  const e = g as GState & { eco?: Eco };
  e.eco ??= { inst: {}, stock: {}, labor: 0 };
  return e.eco;
}
const key = (sys: string, body: string) => `${sys}:${body}`;
export const instOf = (g: GState, sys: string, body: string) => eco(g).inst[key(sys, body)] ?? [];
export const levelCost = (d: InstDef, lvl: number): Bag => Object.fromEntries(Object.entries(d.cost).map(([k, v]) => [k, (v ?? 0) * lvl])) as Bag;
export function laborUsed(g: GState): number {
  let n = 0;
  for (const list of Object.values(eco(g).inst)) for (const i of list) n += INST[i.k].labor * i.lvl;
  return n;
}

/** Arranque: Roca Negra ya tiene su mina, su colonia, sus granjas y su extractor de agua. */
export function seedEconomy(g: GState) {
  const e = eco(g);
  const home = galaxy(g).home;
  e.inst[key(home, 'roca')] = [{ k: 'mina', lvl: 1 }];
  e.inst[key(home, 'nac')] = [
    { k: 'colonia', lvl: 1 },
    { k: 'granja', lvl: 1 },
    { k: 'agua', lvl: 1 },
  ];
  e.labor = 6;
}

export function buildBlock(g: GState, sys: string, b: Body, k: InstKind): string | null {
  if (ownerOf(g, sys) !== 'anarquia') return 'El sistema no es tuyo.';
  const d = INST[k];
  const why = d.can(b);
  if (why) return why;
  const cur = instOf(g, sys, b.id).find((i) => i.k === k);
  const lvl = (cur?.lvl ?? 0) + 1;
  if (lvl > MAX_LVL) return 'Ya está al máximo.';
  if (!cur && instOf(g, sys, b.id).length >= 3) return 'Máximo 3 instalaciones por cuerpo.';
  if (eco(g).labor < d.labor) return `Necesitas ${d.labor} de mano de obra libre.`;
  const cost = levelCost(d, lvl);
  if (!canPay(g, cost)) return `Necesitas ${bagText(cost)}.`;
  return null;
}
export function build(sys: string, bodyId: string, k: InstKind): string | null {
  const g = gstate();
  if (!g) return 'No hay cruzada.';
  const b = galaxy(g).byId[sys].bodies.find((x) => x.id === bodyId)!;
  const why = buildBlock(g, sys, b, k);
  if (why) return why;
  const e = eco(g);
  const list = (e.inst[key(sys, bodyId)] ??= []);
  const cur = list.find((i) => i.k === k);
  const lvl = (cur?.lvl ?? 0) + 1;
  pay(g, levelCost(INST[k], lvl));
  e.labor -= INST[k].labor;
  if (cur) cur.lvl = lvl;
  else list.push({ k, lvl: 1 });
  log(g, 'sistema', `${INST[k].sign} ${INST[k].name}${lvl > 1 ? ` (nivel ${lvl})` : ''} en ${b.name}.`);
  save();
  return null;
}
/** Desmantelar: los trabajadores vuelven, los materiales no. */
export function demolish(sys: string, bodyId: string, k: InstKind) {
  const g = gstate();
  if (!g) return;
  const e = eco(g);
  const list = e.inst[key(sys, bodyId)] ?? [];
  const cur = list.find((i) => i.k === k);
  if (!cur) return;
  e.labor += INST[k].labor * cur.lvl;
  e.inst[key(sys, bodyId)] = list.filter((i) => i !== cur);
  save();
}

// ───────── red interna y producción ─────────
/** Sistemas tuyos unidos a Roca Negra por sistemas tuyos y rutas seguras (Amenaza 3 o menos): lo que producen llega
 * directo a la reserva. Más allá, en la zona muerta, hacen falta convoyes. */
export function network(g: GState): Set<string> {
  const gal = galaxy(g);
  const seen = new Set<string>();
  if (ownerOf(g, gal.home) !== 'anarquia') return seen;
  const q = [gal.home];
  seen.add(gal.home);
  while (q.length) {
    const x = q.pop()!;
    for (const l of gal.adj[x]) {
      const o = other(l, x);
      if (l.kind !== 'salto' && l.danger <= safeLane(g) && !seen.has(o) && ownerOf(g, o) === 'anarquia') {
        seen.add(o);
        q.push(o);
      }
    }
  }
  return seen;
}
const add = (into: Bag, b: Bag, k = 1) => {
  for (const [r_, v] of Object.entries(b)) into[r_ as GRes] = (into[r_ as GRes] ?? 0) + (v ?? 0) * k;
};

/** Lo que produce y consume un sistema por turno. */
export function sysOutput(g: GState, s: Sys): { out: Bag; eats: Bag; workers: number } {
  const out: Bag = {};
  const eats: Bag = {};
  let workers = 0;
  for (const b of s.bodies)
    for (const i of instOf(g, s.id, b.id)) {
      const d = INST[i.k];
      add(out, d.out(b, i.lvl));
      if (d.eats) add(eats, d.eats(i.lvl));
      if (d.workers) workers += d.workers(b, i.lvl);
    }
  for (const k of Object.keys(out) as GRes[]) out[k] = Math.round((out[k] ?? 0) * prodMult(k, g) * sysProdMult(g, s.id, k));
  return { out, eats, workers };
}

/** Resumen de la economía para la interfaz y para Circe. */
export function economy(g: GState) {
  const net = network(g);
  const gal = galaxy(g);
  const income: Bag = {};
  const stranded: Bag = {};
  const eats: Bag = {};
  let workers = 1; // los voluntarios que llegan a Roca Negra cada turno
  for (const s of gal.systems) {
    if (ownerOf(g, s.id) !== 'anarquia') continue;
    const o = sysOutput(g, s);
    add(net.has(s.id) ? income : stranded, o.out);
    add(eats, o.eats);
    workers += o.workers;
  }
  const net_: Bag = {};
  for (const k of GRES) {
    const v = (income[k] ?? 0) - (eats[k] ?? 0);
    if (v) net_[k] = v;
  }
  workers = Math.round(workers * workersMult(g)) + workersFlat(g);
  return { income, stranded, eats, net: net_, workers, laborFree: eco(g).labor, laborUsed: laborUsed(g), network: net };
}

/** Fin de turno: producción, consumo, voluntarios. Devuelve notas. */
export function economyTurn(g: GState): string[] {
  const notes: string[] = [];
  const e = eco(g);
  const gal = galaxy(g);
  const net = network(g);
  const got: Bag = {};
  let workers = 1;
  const eats: Bag = {};
  for (const s of gal.systems) {
    if (ownerOf(g, s.id) !== 'anarquia') continue;
    const o = sysOutput(g, s);
    add(eats, o.eats);
    workers += o.workers;
    if (net.has(s.id)) {
      add(got, o.out);
      // lo que estaba varado en un sistema que ahora se ha unido a la red, llega también
      if (e.stock[s.id]) {
        add(got, e.stock[s.id]);
        delete e.stock[s.id];
      }
    } else add((e.stock[s.id] ??= {}), o.out);
  }
  add(g.res, got);
  workers = Math.round(workers * workersMult(g)) + workersFlat(g);
  // las colonias comen y beben; si falta, llegan menos voluntarios
  let hungry = false;
  for (const [k, v] of Object.entries(eats)) {
    const need = v ?? 0;
    const have = g.res[k as GRes];
    if (have < need) hungry = true;
    g.res[k as GRes] = Math.max(0, have - need);
  }
  if (hungry) {
    workers = Math.floor(workers / 2);
    notes.push('⚠ Faltan alimentos o agua: tus colonias pasan hambre y llegan la mitad de voluntarios.');
  }
  e.labor += workers;
  e.income = got;
  const gotText = bagText(Object.fromEntries(Object.entries(got).filter(([, v]) => v)) as Bag);
  notes.push(`🏭 Producción: ${gotText || 'nada'} · 👥 +${workers} de mano de obra`);
  return notes;
}

// ───────── expansión ─────────
export function colonizeBlock(g: GState, sys: string): string | null {
  const gal = galaxy(g);
  if (ownerOf(g, sys) !== 'libre') return 'Solo sistemas sin dueño.';
  if (!gal.adj[sys].some((l) => l.kind !== 'salto' && ownerOf(g, other(l, sys)) === 'anarquia')) return 'Tiene que estar a un salto de un sistema tuyo.';
  if (garrisonOf(g, sys) > 0) return 'Hay piratas en el sistema: habrá que limpiarlo por las armas (fase E).';
  if (eco(g).labor < colonizeLabor(g)) return `Necesitas ${colonizeLabor(g)} de mano de obra libre.`;
  if (!canPay(g, colonizeCost(g))) return `Necesitas ${bagText(colonizeCost(g))}.`;
  return null;
}
export function colonize(sys: string): string | null {
  const g = gstate();
  if (!g) return 'No hay cruzada.';
  const why = colonizeBlock(g, sys);
  if (why) return why;
  const lab = colonizeLabor(g);
  pay(g, colonizeCost(g));
  eco(g).labor -= lab;
  g.owner[sys] = 'anarquia';
  refreshFog(g);
  log(g, 'sistema', `⚑ Expedición colonial: ${galaxy(g).byId[sys].name} es ahora un sistema libre.`);
  save();
  return null;
}

/** Instalaciones que tendría sentido construir en un cuerpo (para la interfaz). */
export const instOptions = (b: Body): InstKind[] => (Object.keys(INST) as InstKind[]).filter((k) => !INST[k].can(b));
export const bodyLabel = (b: Body) => (b.type ? PLANET_TYPES[b.type].name : b.kind);
export const resText = (b: Bag) =>
  Object.entries(b)
    .filter(([, v]) => v)
    .map(([k, v]) => `${(v ?? 0) > 0 ? '+' : ''}${v} ${GRES_INFO[k as GRes].sign}`)
    .join(' ');
