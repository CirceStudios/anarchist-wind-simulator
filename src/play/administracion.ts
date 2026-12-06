// 🏛 ADMINISTRACIÓN DE TUS MUNDOS: estructuras del Caos y anarquistas, política de cada mundo (asamblea o mano de
// hierro), Pureza Anarquista, agitación con la Radio Libre y levantamientos, corrupción y mundos demoníacos.
// Se abre al conquistar el primer mundo. Todo se resuelve en la fase de administración de cada turno de campaña.
import type { God } from './templo';
import { saveTemple, temple } from './templo';
import { legion } from './veteranos';
import type { CState, Planet, Res } from './cruzada';

type Bag = Partial<Record<Res, number>>;

export interface StructDef {
  id: string;
  name: string;
  sign: string;
  kind: 'caos' | 'anarquia';
  god?: God;
  cost: Bag;
  text: string;
  boon?: string; // bendición en las batallas a 30" de este mundo (claves del motor)
  prod?: Bag; // producción extra por turno
}

export const STRUCTS: StructDef[] = [
  {
    id: 'altar',
    name: 'Altar de Cráneos',
    sign: '🩸',
    kind: 'caos',
    god: 'khorne',
    cost: { armas: 15, ceramita: 10 },
    boon: 'k+',
    text: '+2 favor de Khorne por turno. Batallas a su alcance: +1 a las cargas. Corrompe el mundo.',
  },
  {
    id: 'biblioteca',
    name: 'Biblioteca de Cristal',
    sign: '🜁',
    kind: 'caos',
    god: 'tzeentch',
    cost: { diamantes: 12, oro: 10 },
    boon: 't+',
    text: '+2 favor de Tzeentch por turno. Batallas a su alcance: empiezas con +1 PM. Corrompe el mundo.',
  },
  {
    id: 'pozo',
    name: 'Pozo de la Plaga',
    sign: '☣',
    kind: 'caos',
    god: 'nurgle',
    cost: { alimentos: 20, materia: 5 },
    boon: 'n+',
    prod: { alimentos: 2 },
    text: '+2 favor de Nurgle por turno y +2 alimentos. Batallas a su alcance: +1 OC. Corrompe el mundo.',
  },
  {
    id: 'palacio',
    name: 'Palacio del Exceso',
    sign: '✧',
    kind: 'caos',
    god: 'slaanesh',
    cost: { oro: 15, diamantes: 8 },
    boon: 's+',
    text: '+2 favor de Slaanesh por turno. Batallas a su alcance: el test de Pacto Oscuro necesita 1 menos. Corrompe el mundo.',
  },
  {
    id: 'grieta',
    name: 'Grieta Disforme',
    sign: '🌀',
    kind: 'caos',
    cost: { materia: 15, explosivos: 10 },
    text: '+3 de disformidad por turno. Corrompe mucho el mundo y llama la atención del Imperio (+1 Amenaza por turno).',
  },
  {
    id: 'radio',
    name: 'Radio Libre',
    sign: '📻',
    kind: 'anarquia',
    cost: { armas: 8, alimentos: 8 },
    text: 'Agita los mundos de trabajo enemigos a 35" o menos: su descontento sube cada turno hasta el levantamiento. Permite emisiones piratas. +1 Pureza por turno.',
  },
  { id: 'ateneo', name: 'Ateneo Herético', sign: '📚', kind: 'anarquia', cost: { oro: 8, alimentos: 10 }, text: '+1 de experiencia por turno a todas tus unidades en pie. +1 Pureza por turno.' },
  {
    id: 'comuna',
    name: 'Comuna de Forja',
    sign: '⚒',
    kind: 'anarquia',
    cost: { ceramita: 10, armas: 10 },
    prod: { armas: 4, ceramita: 2 },
    text: 'Los trabajadores se quedan lo que producen: +4 armas y +2 ceramita por turno. +1 Pureza por turno.',
  },
];
export const SD = Object.fromEntries(STRUCTS.map((s) => [s.id, s])) as Record<string, StructDef>;

export const WORK_TYPES = ['penal', 'colmena', 'agricola', 'minero'];
export const RADIO_RANGE = 35;
export const BOON_RANGE = 30;
export const DEMON_AT = 10;
export const PIRATE_UNREST = 20;

export const slotsOf = (p: Planet) => (p.type === 'asteroide' ? 1 : p.capital ? 3 : 2);

/** Campos de administración (las campañas empezadas antes de esta fase no los traen). */
export function adm(c: CState) {
  const a = c as CState & {
    struct?: Record<string, string[]>;
    policy?: Record<string, 'asamblea' | 'hierro'>;
    unrest?: Record<string, number>;
    corruption?: Record<string, number>;
    demon?: string[];
    pureza?: number;
    aired?: number;
  };
  a.struct ??= {};
  a.policy ??= {};
  a.unrest ??= {};
  a.corruption ??= {};
  a.demon ??= [];
  a.pureza ??= 70;
  return a as CState & {
    struct: Record<string, string[]>;
    policy: Record<string, 'asamblea' | 'hierro'>;
    unrest: Record<string, number>;
    corruption: Record<string, number>;
    demon: string[];
    pureza: number;
    aired?: number;
  };
}

export const PUREZA_LEVELS = [
  { at: 0, name: 'Tiranía', hint: 'Te has convertido en lo que combatías: tus mundos producen un 25 % menos y pueden rebelarse contra ti.' },
  { at: 20, name: 'Tiranía en ciernes', hint: 'Tus mundos producen un 25 % menos. Las asambleas murmuran.' },
  { at: 40, name: 'Revolución pragmática', hint: 'Sin efectos especiales.' },
  { at: 80, name: 'Comuna ejemplar', hint: 'La Radio Libre agita más (+5 de descontento por turno, +10 por emisión) y los mundos liberados mandan voluntarios.' },
];
export const purezaLevel = (p: number) => PUREZA_LEVELS.filter((l) => p >= l.at).length - 1;

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** Por qué no se puede construir (o null). */
export function buildBlock(c: CState, P: Record<string, Planet>, pid: string, sid: string, canPay: (b: Bag) => boolean): string | null {
  const a = adm(c);
  if (!c.conquests) return 'La administración se abre al conquistar tu primer mundo.';
  if (c.owner[pid] !== 'anarquia') return 'No es tuyo.';
  const have = a.struct[pid] ?? [];
  if (have.includes(sid)) return 'Ya está construida.';
  if (have.length >= slotsOf(P[pid])) return `Sin espacio: ${slotsOf(P[pid])} estructuras como mucho en este mundo.`;
  if (!canPay(SD[sid].cost)) return 'Faltan recursos.';
  return null;
}

export function build(c: CState, pid: string, sid: string, pay: (b: Bag) => void) {
  const a = adm(c);
  pay(SD[sid].cost);
  a.struct[pid] = [...(a.struct[pid] ?? []), sid];
}

/** Bendiciones de las estructuras del Caos a 30" del lugar de la batalla. */
export function structureBoons(c: CState, P: Record<string, Planet>, at: { x: number; y: number }): string[] {
  const a = adm(c);
  const out = new Set<string>();
  for (const [pid, list] of Object.entries(a.struct)) {
    if (c.owner[pid] !== 'anarquia' || dist(P[pid], at) > BOON_RANGE) continue;
    for (const sid of list) if (SD[sid]?.boon) out.add(SD[sid].boon!);
  }
  return [...out];
}

export function setPolicy(c: CState, pid: string, pol: 'asamblea' | 'hierro') {
  adm(c).policy[pid] = pol;
}

/** Radio Libre que llega hasta ese planeta. */
export function radioReaches(c: CState, P: Record<string, Planet>, pid: string) {
  const a = adm(c);
  return Object.entries(a.struct).some(([sp, list]) => c.owner[sp] === 'anarquia' && list.includes('radio') && dist(P[sp], P[pid]) <= RADIO_RANGE);
}
export function canAgitate(c: CState, P: Record<string, Planet>, pid: string): string | null {
  const a = adm(c);
  if (!WORK_TYPES.includes(P[pid].type)) return 'Solo se puede agitar a los mundos de trabajo (penales, colmenas, agrícolas, mineros).';
  if (c.owner[pid] === 'anarquia' || c.owner[pid] === 'libre') return 'Aquí no hay a quién liberar.';
  if (!radioReaches(c, P, pid)) return `Necesitas una Radio Libre a ${RADIO_RANGE}" o menos.`;
  if (a.aired === c.turn) return 'Ya has hecho una emisión pirata este turno.';
  return null;
}

/** Producción de un mundo tuyo este turno (política, mundo demoníaco, Pureza y estructuras). */
export function planetProd(c: CState, p: Planet): Bag {
  const a = adm(c);
  const out: Bag = {};
  const mult = (a.policy[p.id] === 'hierro' ? 1.6 : 1) * (a.demon.includes(p.id) ? 1.5 : 1) * (a.pureza < 40 ? 0.75 : 1);
  for (const [k, v] of Object.entries(p.prod) as [Res, number][]) out[k] = Math.round(v * mult);
  for (const sid of a.struct[p.id] ?? []) for (const [k, v] of Object.entries(SD[sid]?.prod ?? {}) as [Res, number][]) out[k] = (out[k] ?? 0) + v;
  return out;
}

/**
 * Fase de administración de un turno: favor de los dioses, disformidad, experiencia, Pureza, agitación y
 * levantamientos, corrupción y mundos demoníacos, rebeliones si te vuelves un tirano. Devuelve notas y entradas del parte.
 */
export function administer(c: CState, P: Record<string, Planet>, planets: Planet[], say: (kind: 'tuyo' | 'aviso' | 'victoria' | 'imperio', text: string) => void, rand: () => number): string[] {
  const a = adm(c);
  const notes: string[] = [];
  if (!c.conquests) return notes;
  const d = temple();
  const mine = planets.filter((p) => c.owner[p.id] === 'anarquia');
  let warp = 0;
  let pz = 0;
  let xp = 0;
  for (const p of mine) {
    const list = a.struct[p.id] ?? [];
    for (const sid of list) {
      const s = SD[sid];
      if (!s) continue;
      if (s.god) d.favor[s.god] = Math.min(100, d.favor[s.god] + 2);
      if (s.kind === 'caos') a.corruption[p.id] = (a.corruption[p.id] ?? 0) + (sid === 'grieta' ? 2 : 1);
      if (sid === 'grieta') {
        warp += 3;
        c.threat += 1;
      }
      if (s.kind === 'anarquia') pz += 1;
      if (sid === 'ateneo') xp += 1;
    }
    if (a.policy[p.id] === 'hierro') pz -= 3;
    else if (c.liberated.includes(p.id)) pz += 0.5;
    // corrupción → mundo demoníaco
    if ((a.corruption[p.id] ?? 0) >= DEMON_AT && !a.demon.includes(p.id)) {
      a.demon = [...a.demon, p.id];
      c.threat += 10;
      say('victoria', `${c.names[p.id] ?? p.name} se hunde en la disformidad: es un MUNDO DEMONÍACO. Produce el doble de horrores… y el Imperio lo ha visto.`);
      notes.push(`👁 ${c.names[p.id] ?? p.name} es ahora un Mundo Demoníaco`);
    }
    if (a.demon.includes(p.id)) warp += 2;
  }
  if (warp) {
    d.warp = (d.warp ?? 0) + warp;
    notes.push(`+${warp} de disformidad de tus estructuras`);
  }
  if (xp) for (const u of Object.values(legion())) if (!u.fallen) u.xp += xp;
  a.pureza = Math.max(0, Math.min(100, Math.round(a.pureza + pz)));
  // la Radio Libre agita los mundos de trabajo enemigos
  for (const p of planets) {
    if (c.owner[p.id] === 'anarquia' || c.owner[p.id] === 'libre' || !WORK_TYPES.includes(p.type) || !radioReaches(c, P, p.id)) continue;
    const gain = Math.max(2, 10 + (a.pureza >= 80 ? 5 : 0) - 4 * (c.garrison[p.id] ?? 0));
    a.unrest[p.id] = (a.unrest[p.id] ?? 0) + gain;
    if (a.unrest[p.id] >= 100) liberate(c, p, say, notes);
  }
  // voluntarios de una comuna ejemplar
  if (a.pureza >= 80 && c.liberated.length && rand() < 0.35) {
    c.res.armas += 3;
    c.res.alimentos += 3;
    notes.push('Los mundos liberados mandan voluntarios y suministros (+3 armas, +3 alimentos)');
  }
  // tiranía: los tuyos se rebelan
  if (a.pureza < 20) {
    const pool = mine.filter((p) => p.id !== 'roca' && p.id !== 'carcer');
    if (pool.length && rand() < 0.2) {
      const p = pool[Math.floor(rand() * pool.length)];
      c.owner[p.id] = 'libre';
      c.liberated = c.liberated.filter((x) => x !== p.id);
      delete a.struct[p.id];
      say('aviso', `${c.names[p.id] ?? p.name} se rebela contra ti: "os habéis vuelto iguales que ellos". Ya no es tuyo.`);
      notes.push(`✊ ${c.names[p.id] ?? p.name} se rebela contra tu tiranía`);
    }
  }
  return notes;
}

function liberate(c: CState, p: Planet, say: (kind: 'tuyo' | 'aviso' | 'victoria' | 'imperio', text: string) => void, notes: string[]) {
  const a = adm(c);
  c.owner[p.id] = 'anarquia';
  c.garrison[p.id] = 0;
  c.liberated = [...new Set([...c.liberated, p.id])];
  a.unrest[p.id] = 0;
  a.policy[p.id] = 'asamblea';
  c.threat += 6;
  c.conquests += 1;
  say('victoria', `¡LEVANTAMIENTO en ${c.names[p.id] ?? p.name}! Los trabajadores toman las fábricas al ritmo de la Radio Libre y se proclaman en asamblea. Es vuestro sin disparar un tiro.`);
  notes.push(`✊ Levantamiento: ${c.names[p.id] ?? p.name} se libera solo`);
}

/** Emisión pirata: +20 de descontento en un mundo al alcance de la Radio Libre (una por turno). */
export function pirateBroadcast(c: CState, P: Record<string, Planet>, pid: string, say: (kind: 'tuyo' | 'aviso' | 'victoria' | 'imperio', text: string) => void): string | null {
  const block = canAgitate(c, P, pid);
  if (block) return block;
  const a = adm(c);
  a.aired = c.turn;
  a.unrest[pid] = (a.unrest[pid] ?? 0) + PIRATE_UNREST + (a.pureza >= 80 ? 10 : 0);
  say('tuyo', `La Radio Libre interrumpe las emisiones imperiales en ${c.names[pid] ?? P[pid].name}: "no tenéis nada que perder salvo vuestras cadenas".`);
  const notes: string[] = [];
  if (a.unrest[pid] >= 100) liberate(c, P[pid], say, notes);
  saveTemple(true);
  return null;
}
