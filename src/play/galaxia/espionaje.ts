// 🕵 Fase 7: el Centro de Inteligencia. Naves espía furtivas (no levantan alarma ni combaten) que viajan a sistemas
// enemigos y cumplen misiones: robar tecnología, robar fondos, sublevar el sector o leer los planes del caudillo.
// Cada misión les da experiencia; si las pillan, el caudillo se entera (y no lo olvida).
import { bagText, canPay, galaxy, gstate, log, ownerOf, pay, save, type GRes, type GState } from './estado';
import { ECO, x100 } from './escala';
import { findPath } from './flotas';
import { rng } from './gen';
import { dip, LEADER, RIVALS, type Rival } from './diplomacia';
import { ag } from './agentes';
import { emp } from './empireo';
import { statPct } from './tecnologia';
import { addClue, traceBlock } from './enclave';
import { hasTec } from './rivtec';

type Bag = Partial<Record<GRes, number>>;
const hasTech = (g: GState, id: string) => emp(g).techs.includes(id);

export type MisKind = 'tecnologia' | 'fondos' | 'sublevar' | 'planes' | 'rastro';
export const MISSION: Record<MisKind, { name: string; sign: string; text: string; turns: number; base: number; minLvl: number; xp: number }> = {
  planes: { name: 'Leer los planes', sign: '📜', text: 'Se cuela en el mando del caudillo y copia su plan en curso.', turns: 1, base: 0.7, minLvl: 0, xp: 1 },
  fondos: { name: 'Robar fondos', sign: '💰', text: 'Vacía las arcas del gobernador: oro para tu tesoro.', turns: 2, base: 0.6, minLvl: 0, xp: 2 },
  tecnologia: { name: 'Robar tecnología', sign: '🔬', text: 'Roba planos y datos: conocimiento para tu investigación en curso.', turns: 3, base: 0.5, minLvl: 1, xp: 2 },
  rastro: {
    name: 'Seguir el rastro pirata',
    sign: '☠',
    text: 'Soborna a contrabandistas y sigue el rastro del enclave pirata secreto: cada sistema rastreado da una pista (en cualquier sistema que no sea tuyo).',
    turns: 2,
    base: 0.65,
    minLvl: 0,
    xp: 1,
  },
  sublevar: { name: 'Sublevar el sector', sign: '🔥', text: 'Arma a los descontentos: si sale bien, el sistema se rebela y deja de ser suyo.', turns: 4, base: 0.35, minLvl: 2, xp: 3 },
};
export const MIS_ORDER = Object.keys(MISSION) as MisKind[];
export const RANKS = ['Novato', 'Agente', 'Veterano', 'Maestro de sombras'];
const XP_AT = [0, 3, 7, 12];
export const rankOf = (xp: number) => XP_AT.filter((x) => xp >= x).length - 1;

export interface Spy {
  id: string;
  name: string;
  xp: number;
  at: string;
  path: string[];
  mission?: { kind: MisKind; left: number };
}
export interface EspState {
  center: number; // nivel del Centro de Inteligencia (0 = sin construir)
  spies: Spy[];
  n: number;
  log: { turn: number; text: string; ok?: boolean }[];
}
export function esp(g: GState): EspState {
  const x = g as GState & { esp?: EspState };
  x.esp ??= { center: 0, spies: [], n: 0, log: [] };
  return x.esp;
}

export const CENTER_MAX = 3;
export const centerCost = (lvl: number): Bag => x100({ ceramita: 25 * lvl, armas: 10 * lvl, oro: 8 * lvl });
export const SPY_COST: Bag = x100({ oro: 6, armas: 3 });
export const spySlots = (g: GState) => esp(g).center * 2 + (hasTech(g, 'redes_durmientes') ? 2 : 0);
export const SPY_HOPS = 2; // saltos por turno: furtivas y rápidas

const NAMES = ['Sombra', 'Ceniza', 'Víbora', 'Grajo', 'Susurro', 'Óxido', 'Polilla', 'Navaja', 'Humo', 'Garza', 'Lince', 'Eco'];
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

export function centerBlock(g: GState): string | null {
  if (!hasTech(g, 'centro_inteligencia')) return 'Investiga el Centro de Inteligencia (Gobierno, tier III).';
  const e = esp(g);
  if (e.center >= CENTER_MAX) return 'El Centro ya está al máximo.';
  const c = centerCost(e.center + 1);
  return canPay(g, c) ? null : `Necesitas ${bagText(c)}.`;
}
export function buildCenter(): string | null {
  const g = gstate();
  if (!g) return 'No hay cruzada.';
  const why = centerBlock(g);
  if (why) return why;
  const e = esp(g);
  pay(g, centerCost(e.center + 1));
  e.center += 1;
  log(g, 'sistema', `🕵 Centro de Inteligencia de Roca Negra: nivel ${e.center}.`);
  save();
  return null;
}
export function spyBlock(g: GState): string | null {
  const e = esp(g);
  if (!e.center) return 'Primero levanta el Centro de Inteligencia.';
  if (e.spies.length >= spySlots(g)) return `El Centro solo da para ${spySlots(g)} naves espía: amplíalo.`;
  return canPay(g, SPY_COST) ? null : `Necesitas ${bagText(SPY_COST)}.`;
}
export function trainSpy(): string | null {
  const g = gstate();
  if (!g) return 'No hay cruzada.';
  const why = spyBlock(g);
  if (why) return why;
  const e = esp(g);
  pay(g, SPY_COST);
  e.n += 1;
  const name = `${NAMES[(e.n - 1) % NAMES.length]}${e.n > NAMES.length ? ` ${Math.ceil(e.n / NAMES.length)}` : ''}`;
  e.spies.push({ id: `sp${e.n}`, name, xp: 0, at: galaxy(g).home, path: [] });
  log(g, 'sistema', `🕵 Nave espía «${name}» lista en Roca Negra.`);
  save();
  return null;
}
/** Rumbo furtivo: cualquier ruta (no levanta alarma ni la paran las patrullas). */
export function sendSpy(id: string, to: string): string | null {
  const g = gstate();
  const s = g && esp(g).spies.find((x) => x.id === id);
  if (!g || !s) return 'Esa nave espía ya no existe.';
  if (s.mission) return 'Está en plena misión.';
  if (to === s.at) return 'Ya está allí.';
  const path = findPath(g, s.at, to, 'discreto');
  if (!path) return 'No hay ruta.';
  s.path = path;
  save();
  return null;
}
export const targetFac = (g: GState, sys: string): Rival | null => ((RIVALS as string[]).includes(ownerOf(g, sys)) ? (ownerOf(g, sys) as Rival) : null);
/** Probabilidad de éxito: misión, rango, Centro, sigilo del árbol y fortificación del objetivo. */
export function chance(g: GState, s: Spy, k: MisKind): number {
  const fac = targetFac(g, s.at);
  const def = fac ? Math.min(0.2, (g.garrison[s.at] ?? galaxy(g).byId[s.at].garrison ?? 0) * 0.02) : 0;
  const counter = fac && hasTec(g, fac, 'contraespionaje') ? 0.15 : 0; // contraespionaje propio del rival (fase D4)
  const p = MISSION[k].base + 0.08 * rankOf(s.xp) + 0.05 * esp(g).center + statPct(g, 'sigilo') / 200 - def - counter;
  return Math.max(0.05, Math.min(0.92, Math.round(p * 100) / 100));
}
export function missionBlock(g: GState, s: Spy, k: MisKind): string | null {
  const fac = targetFac(g, s.at);
  if (s.mission) return 'Ya está en una misión.';
  if (s.path.length) return 'Aún está de viaje.';
  if (k === 'rastro') return ownerOf(g, s.at) === 'anarquia' ? 'En tus mundos no hay contrabandistas que sobornar: ve a otro sistema.' : traceBlock(g, s.at);
  if (!fac) return 'Solo en sistemas del Imperio, los t’au o los orkos.';
  if (rankOf(s.xp) < MISSION[k].minLvl) return `Necesita rango ${RANKS[MISSION[k].minLvl]}.`;
  if (k === 'planes' && (!ag(g).plan[fac] || ag(g).plan[fac]!.done || ag(g).plan[fac]!.read)) return 'No hay ningún plan nuevo que leer.';
  if (k === 'sublevar' && galaxy(g).home === s.at) return 'Aquí no.';
  return null;
}
export function startMission(id: string, k: MisKind): string | null {
  const g = gstate();
  const s = g && esp(g).spies.find((x) => x.id === id);
  if (!g || !s) return 'Esa nave espía ya no existe.';
  const why = missionBlock(g, s, k);
  if (why) return why;
  s.mission = { kind: k, left: MISSION[k].turns };
  save();
  return null;
}

/** Fin de turno: viajes, misiones, experiencia y capturas. Usa su propio azar (no toca el de las flotas ni las batallas). */
export function espTurn(g: GState): string[] {
  const e = esp(g);
  if (!e.spies.length) return [];
  const notes: string[] = [];
  const gal = galaxy(g);
  const note = (text: string, ok?: boolean) => {
    notes.push(text);
    e.log = [...e.log, { turn: g.turn, text, ok }].slice(-30);
  };
  for (const s of [...e.spies]) {
    if (s.path.length) {
      const step = s.path.splice(0, SPY_HOPS);
      s.at = step[step.length - 1];
      if (!s.path.length) note(`🕵 «${s.name}» ha llegado a ${gal.byId[s.at].name}.`);
      continue;
    }
    if (!s.mission) continue;
    if (--s.mission.left > 0) continue;
    const k = s.mission.kind;
    const fac = targetFac(g, s.at);
    s.mission = undefined;
    if (k === 'rastro') {
      const r0 = rng((g.seed ^ Math.imul(g.turn, 6151) ^ hash(s.id + k)) >>> 0);
      if (r0() < chance(g, s, k)) {
        s.xp += MISSION[k].xp;
        for (const n of addClue(g, 'espia', s.at, s.name)) note(n, true);
      } else if (r0() < 0.25) {
        e.spies = e.spies.filter((x) => x.id !== s.id);
        note(`⛓ Los piratas descubren a «${s.name}» en ${gal.byId[s.at].name} y desguazan su nave.`, false);
      } else {
        s.xp += 1;
        note(`🕵 «${s.name}» no saca nada en claro de los contrabandistas de ${gal.byId[s.at].name}. Puede volver a intentarlo.`, false);
      }
      continue;
    }
    if (!fac) {
      note(`🕵 «${s.name}» aborta la misión: ${gal.byId[s.at].name} ya no es de ningún rival.`);
      continue;
    }
    const r = rng((g.seed ^ Math.imul(g.turn, 6151) ^ hash(s.id + k)) >>> 0);
    const p = chance(g, s, k);
    const before = rankOf(s.xp);
    const L = LEADER[fac];
    if (r() < p) {
      s.xp += MISSION[k].xp;
      const lv = rankOf(s.xp);
      if (k === 'fondos') {
        const gold = Math.round((4 + 2 * lv) * ECO);
        g.res.oro = (g.res.oro ?? 0) + gold;
        note(`💰 «${s.name}» vacía las arcas de ${gal.byId[s.at].name}: +${gold.toLocaleString('es-ES')} de oro.`, true);
      } else if (k === 'tecnologia') {
        const em = emp(g);
        const pts = 20 + 10 * lv + 5 * (em.foe[fac] ?? 0);
        if (em.goal) em.prog = (em.prog ?? 0) + pts;
        else em.research += pts;
        note(
          `🔬 «${s.name}» roba planos ${fac === 'tau' ? 't’au' : fac === 'orkos' ? 'orkos (garabatos, pero funcionan)' : 'imperiales'}: +${pts} de conocimiento${em.goal ? ' para la investigación en curso' : ''}.`,
          true,
        );
      } else if (k === 'planes') {
        const pl = ag(g).plan[fac];
        if (pl) pl.read = true;
        note(`📜 «${s.name}» copia el plan de ${L.name}: ya lo puedes leer en Guerra.`, true);
      } else {
        g.owner[s.at] = 'libre';
        if (g.explored.includes(s.at)) g.known[s.at] = 'libre';
        g.garrison[s.at] = 1;
        dip(g).rel[fac].att = Math.max(-100, dip(g).rel[fac].att - 6);
        note(`🔥 «${s.name}» subleva ${gal.byId[s.at].name}: el pueblo echa a los de ${L.name}. El sistema queda libre (y es fácil de tomar).`, true);
        log(g, 'sistema', `🔥 ${gal.byId[s.at].name} se subleva contra ${L.name}.`);
      }
      if (lv > before) note(`🎖 «${s.name}» asciende a ${RANKS[lv]}.`, true);
      continue;
    }
    // fracaso: puede escapar (aprende algo) o caer (el caudillo se entera)
    const caught = r() < 0.55 - 0.1 * before + (hasTec(g, fac, 'contraespionaje') ? 0.15 : 0);
    const rel = dip(g).rel[fac];
    if (caught) {
      e.spies = e.spies.filter((x) => x.id !== s.id);
      rel.att = Math.max(-100, rel.att - (k === 'sublevar' ? 12 : 7));
      note(`⛓ «${s.name}» cae en ${gal.byId[s.at].name}. ${L.name} sabe que eras tú: su actitud empeora.`, false);
      log(g, 'sistema', `⛓ Una nave espía cae en manos de ${L.name}.`);
    } else {
      s.xp += 1;
      note(`🕵 «${s.name}» falla (${MISSION[k].name.toLowerCase()}) en ${gal.byId[s.at].name}, pero escapa sin que la vean.`, false);
    }
  }
  return notes;
}

export const espSnapshot = (g: GState) => {
  const e = esp(g);
  return e.center
    ? {
        centro: e.center,
        espias: e.spies.map((s) => `${s.name} (${RANKS[rankOf(s.xp)]}) en ${galaxy(g).byId[s.at].name}${s.mission ? `: ${MISSION[s.mission.kind].name}` : s.path.length ? ' de viaje' : ''}`),
      }
    : null;
};
