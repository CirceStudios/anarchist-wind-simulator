// 🕵 Fase 7: el Centro de Inteligencia. Naves espía furtivas (no levantan alarma ni combaten) que viajan a sistemas
// enemigos y cumplen misiones: robar tecnología, robar fondos, sublevar el sector o leer los planes del caudillo.
// Cada misión les da experiencia; si las pillan, el caudillo se entera (y no lo olvida).
import { bagText, canPay, galaxy, gstate, log, ownerOf, pay, refreshFog, save, type GRes, type GState } from './estado';
import { ECO, x100 } from './escala';
import { findPath } from './flotas';
import { rng } from './gen';
import { dip, LEADER, RIVALS, type Rival } from './diplomacia';
import { ag } from './agentes';
import { emp, has } from './empireo';
import { lockReason, statPct } from './tecnologia';
import { addClue, traceBlock } from './enclave';
import { hasTec } from './rivtec';
import { L as Lx } from '../../i18n';
import { completeMilestone } from './hitosCirce';

type Bag = Partial<Record<GRes, number>>;
const hasTech = (g: GState, id: string) => has(id, g);

export type MisKind = 'tecnologia' | 'fondos' | 'sublevar' | 'planes' | 'rastro' | 'golpe';
export const MISSION: Record<MisKind, { name: string; sign: string; text: string; turns: number; base: number; minLvl: number; xp: number }> = {
  planes: { name: Lx('Leer los planes', 'Read the plans'), sign: '📜', text: Lx('Se cuela en el mando del caudillo y copia su plan en curso.', 'Slips into the warlord\'s command and copies his current plan.'), turns: 1, base: 0.7, minLvl: 0, xp: 1 },
  fondos: { name: 'Robar fondos', sign: '💰', text: Lx('Vacía las arcas del gobernador: oro para tu tesoro.', 'Empties the governor\'s coffers: gold for your treasury.'), turns: 2, base: 0.6, minLvl: 0, xp: 2 },
  tecnologia: { name: Lx('Robar tecnología', 'Steal technology'), sign: '🔬', text: Lx('Roba planos y datos: conocimiento para tu investigación en curso.', 'Steals blueprints and data: knowledge for your current research.'), turns: 3, base: 0.5, minLvl: 1, xp: 2 },
  rastro: {
    name: Lx('Seguir el rastro pirata', 'Follow the pirate trail'),
    sign: '☠',
    text: Lx('Soborna a contrabandistas y sigue el rastro del enclave pirata secreto: cada sistema rastreado da una pista (en cualquier sistema que no sea tuyo).', 'Bribes smugglers and follows the trail of the secret pirate enclave: each system tracked gives a clue (in any system that isn\'t yours).'),
    turns: 2,
    base: 0.65,
    minLvl: 0,
    xp: 1,
  },
  sublevar: { name: Lx('Sublevar el sector', 'Raise the sector in revolt'), sign: '🔥', text: Lx('Arma a los descontentos: si sale bien, el sistema se rebela y deja de ser suyo.', 'Arms the discontented: if it works, the system rebels and is no longer theirs.'), turns: 4, base: 0.35, minLvl: 2, xp: 3 },
  golpe: {
    name: Lx('Golpe de estado', 'Coup'),
    sign: '🗡',
    text: Lx('Compra a los oficiales y decapita al gobernador: si sale bien, el sistema se pasa a la Anarquía con todo lo que tiene. Muy difícil. (Gobierno III: Redes Durmientes.)', 'Buys off the officers and beheads the governor: if it works, the system defects to the Anarchy with everything in it. Very hard. (Government III: Sleeper Networks.)'),
    turns: 4,
    base: 0.3,
    minLvl: 2,
    xp: 4,
  },
};
export const MIS_ORDER = Object.keys(MISSION) as MisKind[];
export const RANKS = ['Novato', 'Agente', 'Veterano', Lx('Maestro de sombras', 'Master of shadows')];
const XP_AT = [0, 3, 7, 12];
export const rankOf = (xp: number) => XP_AT.filter((x) => xp >= x).length - 1;

export interface Spy {
  id: string;
  name: string;
  xp: number;
  at: string;
  path: string[];
  travelOperation?: string;
  mission?: { kind: MisKind; left: number; target?: Rival; operation?: string };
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

const NAMES = ['Sombra', 'Ceniza', Lx('Víbora', 'Viper'), 'Grajo', 'Susurro', 'Óxido', 'Polilla', 'Navaja', 'Humo', 'Garza', 'Lince', 'Eco'];
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

export function centerBlock(g: GState): string | null {
  if (!hasTech(g, 'centro_inteligencia')) return Lx('Investiga el Centro de Inteligencia (Gobierno, Tier II).', 'Research the Intelligence Centre (Government, Tier II).');
  const e = esp(g);
  if (e.center >= CENTER_MAX) return Lx('El Centro ya está al máximo.', 'The Centre is already at maximum.');
  const c = centerCost(e.center + 1);
  return canPay(g, c) ? null : `Necesitas ${bagText(c)}.`;
}
export function buildCenter(): string | null {
  const g = gstate();
  if (!g) return Lx('No hay cruzada.', 'There is no crusade.');
  const why = centerBlock(g);
  if (why) return why;
  const e = esp(g);
  pay(g, centerCost(e.center + 1));
  e.center += 1;
  log(g, 'sistema', Lx(`🕵 Centro de Inteligencia de Roca Negra: nivel ${e.center}.`, `🕵 Black Rock Intelligence Centre: level ${e.center}.`));
  save();
  return null;
}
export function spyBlock(g: GState): string | null {
  const e = esp(g);
  if (!e.center) return Lx('Primero levanta el Centro de Inteligencia.', 'First build the Intelligence Centre.');
  if (e.spies.length >= spySlots(g)) return Lx(`El Centro solo da para ${spySlots(g)} naves espía: amplíalo.`, `The Centre only supports ${spySlots(g)} spy ships: expand it.`);
  return canPay(g, SPY_COST) ? null : `Necesitas ${bagText(SPY_COST)}.`;
}
export function trainSpy(): string | null {
  const g = gstate();
  if (!g) return Lx('No hay cruzada.', 'There is no crusade.');
  const why = spyBlock(g);
  if (why) return why;
  const e = esp(g);
  pay(g, SPY_COST);
  e.n += 1;
  const name = `${NAMES[(e.n - 1) % NAMES.length]}${e.n > NAMES.length ? ` ${Math.ceil(e.n / NAMES.length)}` : ''}`;
  e.spies.push({ id: `sp${e.n}`, name, xp: 0, at: galaxy(g).home, path: [] });
  log(g, 'sistema', Lx(`🕵 Nave espía «${name}» lista en Roca Negra.`, `🕵 Spy ship «${name}» ready at Black Rock.`));
  save();
  return null;
}
/** Rumbo furtivo: cualquier ruta (no levanta alarma ni la paran las patrullas). */
export function sendSpy(id: string, to: string): string | null {
  const g = gstate();
  const s = g && esp(g).spies.find((x) => x.id === id);
  if (!g || !s) return Lx('Esa nave espía ya no existe.', 'That spy ship no longer exists.');
  if (s.mission) return Lx('Está en plena misión.', 'It is in the middle of a mission.');
  if (to === s.at) return Lx('Ya está allí.', 'It is already there.');
  const path = findPath(g, s.at, to, 'discreto');
  if (!path) return Lx('No hay ruta.', 'There is no route.');
  s.path = path;
  s.travelOperation = undefined;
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
  if (s.mission) return Lx('Ya está en una misión.', 'It is already on a mission.');
  if (s.path.length) return Lx('Aún está de viaje.', 'It is still travelling.');
  if (k === 'rastro') return ownerOf(g, s.at) === 'anarquia' ? Lx('En tus mundos no hay contrabandistas que sobornar: ve a otro sistema.', 'There are no smugglers to bribe on your worlds: go to another system.') : traceBlock(g, s.at);
  if (!fac) return Lx('Solo en sistemas del Imperio, los t’au o los orkos.', 'Only in systems of the Imperium, the T\'au or the Orks.');
  if (rankOf(s.xp) < MISSION[k].minLvl) return `Necesita rango ${RANKS[MISSION[k].minLvl]}.`;
  if (k === 'planes' && (!ag(g).plan[fac] || ag(g).plan[fac]!.done || ag(g).plan[fac]!.read)) return Lx('No hay ningún plan nuevo que leer.', 'There is no new plan to read.');
  if (k === 'sublevar' && galaxy(g).home === s.at) return Lx('Aquí no.', 'Not here.');
  if (k === 'golpe') {
    const lock = lockReason(g, 'nuevo:golpe');
    if (lock) return lock;
    if (!galaxy(g).adj[s.at].some((l) => ownerOf(g, l.a === s.at ? l.b : l.a) === 'anarquia')) return Lx('Solo en un sistema vecino de los tuyos: los golpistas necesitan tu apoyo cerca.', 'Only in a system bordering yours: the plotters need your support nearby.');
  }
  return null;
}
export function startMission(id: string, k: MisKind): string | null {
  const g = gstate();
  const s = g && esp(g).spies.find((x) => x.id === id);
  if (!g || !s) return Lx('Esa nave espía ya no existe.', 'That spy ship no longer exists.');
  const why = missionBlock(g, s, k);
  if (why) return why;
  const target = k === 'rastro' ? undefined : targetFac(g, s.at) ?? undefined;
  s.mission = { kind: k, left: MISSION[k].turns, target };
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
      if (!s.path.length) {
        completeMilestone(g, s.travelOperation, s.at);
        s.travelOperation = undefined;
        note(`🕵 «${s.name}» ha llegado a ${gal.byId[s.at].name}.`);
      }
      continue;
    }
    if (!s.mission) continue;
    if (--s.mission.left > 0) continue;
    const { kind: k, operation, target } = s.mission;
    const fac = targetFac(g, s.at);
    s.mission = undefined;
    if (k === 'rastro') {
      if (ownerOf(g, s.at) === 'anarquia' || traceBlock(g, s.at)) {
        completeMilestone(g, operation, s.at, 'aborted');
        note(Lx(`🕵 «${s.name}» abandona el rastro: ya no hay una pista abierta en ${gal.byId[s.at].name}.`, `🕵 «${s.name}» abandons the trail: there is no longer an open lead at ${gal.byId[s.at].name}.`));
        continue;
      }
      const r0 = rng((g.seed ^ Math.imul(g.turn, 6151) ^ hash(s.id + k)) >>> 0);
      if (r0() < chance(g, s, k)) {
        completeMilestone(g, operation, s.at, 'success');
        s.xp += MISSION[k].xp;
        for (const n of addClue(g, 'espia', s.at, s.name)) note(n, true);
      } else if (r0() < 0.25) {
        completeMilestone(g, operation, s.at, 'captured');
        e.spies = e.spies.filter((x) => x.id !== s.id);
        note(Lx(`⛓ Los piratas descubren a «${s.name}» en ${gal.byId[s.at].name} y desguazan su nave.`, `⛓ The pirates discover «${s.name}» at ${gal.byId[s.at].name} and scrap its ship.`), false);
      } else {
        completeMilestone(g, operation, s.at, 'failed');
        s.xp += 1;
        note(Lx(`🕵 «${s.name}» no saca nada en claro de los contrabandistas de ${gal.byId[s.at].name}. Puede volver a intentarlo.`, `🕵 «${s.name}» gets nothing useful out of the smugglers at ${gal.byId[s.at].name}. It can try again.`), false);
      }
      continue;
    }
    if (!fac || (target && fac !== target) || (k === 'planes' && (!ag(g).plan[fac] || ag(g).plan[fac]?.done || ag(g).plan[fac]?.read))) {
      completeMilestone(g, operation, s.at, 'aborted');
      note(Lx(`🕵 «${s.name}» aborta la misión en ${gal.byId[s.at].name}: el objetivo ya no está disponible.`, `🕵 «${s.name}» aborts the mission at ${gal.byId[s.at].name}: the objective is no longer available.`));
      continue;
    }
    const r = rng((g.seed ^ Math.imul(g.turn, 6151) ^ hash(s.id + k)) >>> 0);
    const p = chance(g, s, k);
    const before = rankOf(s.xp);
    const L = LEADER[fac];
    if (r() < p) {
      completeMilestone(g, operation, s.at, 'success');
      s.xp += MISSION[k].xp;
      const lv = rankOf(s.xp);
      if (k === 'fondos') {
        const gold = Math.round((4 + 2 * lv) * ECO);
        g.res.oro = (g.res.oro ?? 0) + gold;
        note(Lx(`💰 «${s.name}» vacía las arcas de ${gal.byId[s.at].name}: +${gold.toLocaleString('es-ES')} de oro.`, `💰 «${s.name}» empties the coffers of ${gal.byId[s.at].name}: +${gold.toLocaleString('es-ES')} gold.`), true);
      } else if (k === 'tecnologia') {
        const em = emp(g);
        const pts = 20 + 10 * lv + 5 * (em.foe[fac] ?? 0);
        if (em.goal) em.prog = (em.prog ?? 0) + pts;
        else em.research += pts;
        note(
          Lx(`🔬 «${s.name}» roba planos ${fac === 'tau' ? 't’au' : fac === 'orkos' ? 'orkos (garabatos, pero funcionan)' : 'imperiales'}: +${pts} de conocimiento${em.goal ? ' para la investigación en curso' : ''}.`, `🔬 «${s.name}» steals ${fac === 'tau' ? 'T’au' : fac === 'orkos' ? 'Ork (scribbles, but they work)' : 'Imperial'} blueprints: +${pts} knowledge${em.goal ? ' for the current research' : ''}.`),
          true,
        );
      } else if (k === 'planes') {
        const pl = ag(g).plan[fac];
        if (pl) pl.read = true;
        note(Lx(`📜 «${s.name}» copia el plan de ${L.name}: ya lo puedes leer en Guerra.`, `📜 «${s.name}» copies ${L.name}'s plan: you can now read it in War.`), true);
      } else if (k === 'golpe') {
        // 🗡 el sistema se pasa entero a la Anarquía
        g.owner[s.at] = 'anarquia';
        if (g.explored.includes(s.at)) g.known[s.at] = 'anarquia';
        g.garrison[s.at] = 0;
        refreshFog(g);
        dip(g).rel[fac].att = Math.max(-100, dip(g).rel[fac].att - 15);
        note(Lx(`🗡 «${s.name}» da el golpe en ${gal.byId[s.at].name}: el gobernador de ${L.name} cae y el sistema se pasa a la Anarquía.`, `🗡 «${s.name}» stages the coup at ${gal.byId[s.at].name}: ${L.name}'s governor falls and the system defects to the Anarchy.`), true);
        log(g, 'sistema', Lx(`🗡 Golpe de estado: ${gal.byId[s.at].name} se pasa a la Anarquía.`, `🗡 Coup: ${gal.byId[s.at].name} defects to the Anarchy.`));
      } else {
        g.owner[s.at] = 'libre';
        if (g.explored.includes(s.at)) g.known[s.at] = 'libre';
        g.garrison[s.at] = 1;
        dip(g).rel[fac].att = Math.max(-100, dip(g).rel[fac].att - 6);
        note(Lx(`🔥 «${s.name}» subleva ${gal.byId[s.at].name}: el pueblo echa a los de ${L.name}. El sistema queda libre (y es fácil de tomar).`, `🔥 «${s.name}» raises ${gal.byId[s.at].name} in revolt: the people throw out ${L.name}'s forces. The system is left free (and easy to take).`), true);
        log(g, 'sistema', Lx(`🔥 ${gal.byId[s.at].name} se subleva contra ${L.name}.`, `🔥 ${gal.byId[s.at].name} rises up against ${L.name}.`));
      }
      if (lv > before) note(`🎖 «${s.name}» asciende a ${RANKS[lv]}.`, true);
      continue;
    }
    // fracaso: puede escapar (aprende algo) o caer (el caudillo se entera)
    const caught = r() < 0.55 - 0.1 * before + (hasTec(g, fac, 'contraespionaje') ? 0.15 : 0);
    const rel = dip(g).rel[fac];
    if (caught) {
      completeMilestone(g, operation, s.at, 'captured');
      e.spies = e.spies.filter((x) => x.id !== s.id);
      rel.att = Math.max(-100, rel.att - (k === 'golpe' ? 18 : k === 'sublevar' ? 12 : 7));
      note(Lx(`⛓ «${s.name}» cae en ${gal.byId[s.at].name}. ${L.name} sabe que eras tú: su actitud empeora.`, `⛓ «${s.name}» is caught at ${gal.byId[s.at].name}. ${L.name} knows it was you: their attitude worsens.`), false);
      log(g, 'sistema', Lx(`⛓ Una nave espía cae en manos de ${L.name}.`, `⛓ A spy ship falls into ${L.name}'s hands.`));
    } else {
      completeMilestone(g, operation, s.at, 'failed');
      s.xp += 1;
      note(Lx(`🕵 «${s.name}» falla (${MISSION[k].name.toLowerCase()}) en ${gal.byId[s.at].name}, pero escapa sin que la vean.`, `🕵 «${s.name}» fails (${MISSION[k].name.toLowerCase()}) at ${gal.byId[s.at].name}, but escapes unseen.`), false);
    }
  }
  return notes;
}

export const espSnapshot = (g: GState) => {
  const e = esp(g);
  return e.center
    ? {
        centro: e.center,
        espias: e.spies.map((s) => Lx(`${s.name} (${RANKS[rankOf(s.xp)]}) en ${galaxy(g).byId[s.at].name}${s.mission ? `: ${MISSION[s.mission.kind].name}` : s.path.length ? ' de viaje' : ''}`, `${s.name} (${RANKS[rankOf(s.xp)]}) at ${galaxy(g).byId[s.at].name}${s.mission ? `: ${MISSION[s.mission.kind].name}` : s.path.length ? ' travelling' : ''}`)),
      }
    : null;
};
