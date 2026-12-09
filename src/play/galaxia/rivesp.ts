// 🗡 Fase D4 · ESPIONAJE DE LOS IMPERIOS RIVALES CONTRA TI. Cada Consejo entrena agentes y los manda a tus mundos:
// robar oro de Roca Negra, robar tu investigación en curso, agitar a tus gobernadores o sabotear tus defensas. Tu
// Centro de Inteligencia y tus guarniciones son el contraespionaje: cuanto más alto el Centro, más agentes caes y más
// a menudo sabes quién fue. Un agente capturado confiesa el plan de su caudillo (lo lees en Guerra).
// Azar propio por hash (no toca el RNG de flotas ni batallas).
import { galaxy, garrisonOf, log, ownerOf, type GState } from './estado';
import { ECO } from './escala';
import { other } from './gen';
import { dip, LEADER, RIVALS, type Rival } from './diplomacia';
import { ag, agentNote } from './agentes';
import { emp } from './empireo';
import { esp } from './espionaje';
import { pol } from './politica';
import { DEF_ORDER, DEFS, gu } from './guerra';
import { hasTec } from './rivtec';
import { L as Lx } from '../../i18n';

export type ROpKind = 'fondos' | 'tecnologia' | 'agitar' | 'sabotaje';
export const ROP: Record<ROpKind, { name: string; sign: string; base: number; turns: number; text: string }> = {
  fondos: { name: 'Robar oro', sign: '💰', base: 0.55, turns: 2, text: Lx('vaciar parte de las arcas de Roca Negra', 'empty part of Black Rock\'s coffers') },
  tecnologia: { name: Lx('Robar investigación', 'Steal research'), sign: '🔬', base: 0.45, turns: 3, text: Lx('copiar y quemar los avances de tu investigación en curso', 'copy and burn the progress of your current research') },
  agitar: { name: Lx('Agitar a un gobernador', 'Stir up a governor'), sign: '🔥', base: 0.5, turns: 2, text: Lx('sembrar descontento: la lealtad de su gobernador cae', 'sow discontent: its governor\'s loyalty drops') },
  sabotaje: { name: 'Sabotaje', sign: '💣', base: 0.4, turns: 3, text: Lx('volar una defensa de guarnición (o un depósito de armas)', 'blow up a garrison defence (or an arms depot)') },
};
export interface RSpy {
  id: string;
  name: string;
  xp: number;
  mission?: { kind: ROpKind; target: string; left: number };
}
export interface RSpState {
  spies: RSpy[];
  n: number;
  caught: number; // agentes que les has capturado
  ops: { turn: number; text: string; vis: boolean }[]; // operaciones contra ti (vis: sabes que fueron ellos)
}
const NAMES: Record<Rival, string[]> = {
  imperio: ['Vesper', 'Nulo-7', 'Cardenal Gris', Lx('Halcón Ciego', 'Blind Hawk'), 'Ceniza Santa', 'Silencio', 'Martillo Velado', 'Escriba Rojo'],
  tau: [Lx("Sombra de Vior'la", 'Shadow of Vior\'la'), 'Viento Quieto', Lx('Ojo de Dal’yth', 'Eye of Dal’yth'), 'Agua Mansa', 'Hoja Sutil', 'Eco Azul', Lx('Velo de Bork’an', 'Veil of Bork’an'), 'Paciencia'],
  orkos: [Lx('Snikrot el Chico', 'Snikrot da Kid'), 'Gitzneak', 'Zlizko', 'Nariz-Larga', 'Grot Kallao', 'Mugroz', 'Ziggy Kuchillo', 'Ratz'],
};
const hash = (...xs: (string | number)[]) => {
  let h = 2166136261;
  for (const x of xs) for (const ch of String(x)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
};
const roll = (...xs: (string | number)[]) => (hash(...xs) % 10000) / 10000;
export const rankOf = (xp: number) => (xp >= 7 ? 2 : xp >= 3 ? 1 : 0);
const RANK = ['novato', 'veterano', 'maestro'];

export function rsp(g: GState): Record<Rival, RSpState> {
  const x = g as GState & { rsp?: Record<Rival, RSpState> };
  x.rsp ??= Object.fromEntries(RIVALS.map((f) => [f, { spies: [], n: 0, caught: 0, ops: [] }])) as unknown as Record<Rival, RSpState>;
  return x.rsp;
}
export const spyCap = (g: GState, f: Rival) => 1 + (hasTec(g, f, 'redes') ? 1 : 0) + Math.floor((emp(g).foe[f] ?? 0) / 2);
const mine = (g: GState) => galaxy(g).systems.filter((s) => ownerOf(g, s.id) === 'anarquia');
/** Saltos desde su territorio hasta un sistema (para el viaje del agente). */
function hopsFromOwn(g: GState, f: Rival, to: string): number {
  const gal = galaxy(g);
  const seen = new Map<string, number>([[to, 0]]);
  let front = [to];
  while (front.length) {
    const next: string[] = [];
    for (const a of front) {
      if (ownerOf(g, a) === f) return seen.get(a)!;
      for (const l of gal.adj[a]) {
        const b = other(l, a);
        if (seen.has(b)) continue;
        seen.set(b, seen.get(a)! + 1);
        next.push(b);
      }
    }
    front = next;
  }
  return 12;
}
/** Contraespionaje tuyo en un sistema: Centro de Inteligencia y guarnición. */
export const counterIntel = (g: GState, sys: string) => 0.08 * esp(g).center + Math.min(0.15, 0.03 * garrisonOf(g, sys));
export function opChance(g: GState, f: Rival, s: RSpy, k: ROpKind, target: string): number {
  const p = ROP[k].base + 0.1 * rankOf(s.xp) + (hasTec(g, f, 'redes') ? 0.15 : 0) - counterIntel(g, target);
  return Math.max(0.05, Math.min(0.9, p));
}

export interface SpyAct {
  id: string;
  kind: 'espia' | 'mision';
  target?: string;
  arg?: string;
  u: number;
  text: string;
  score: number;
}
/** Objetivos razonables para cada operación. */
function targetsFor(g: GState, k: ROpKind): string[] {
  const gal = galaxy(g);
  const ms = mine(g);
  if (!ms.length) return [];
  if (k === 'fondos' || k === 'tecnologia') return [gal.home];
  if (k === 'agitar') {
    const govs = pol(g).gov;
    return ms
      .filter((s) => govs[s.id] && govs[s.id].rebel === undefined)
      .sort((a, b) => govs[a.id].loyalty - govs[b.id].loyalty || a.id.localeCompare(b.id))
      .slice(0, 1)
      .map((s) => s.id);
  }
  const def = gu(g).def;
  return ms
    .map((s) => ({ id: s.id, v: DEF_ORDER.reduce((a, d) => a + (def[s.id]?.[d] ?? 0), 0) }))
    .sort((a, b) => b.v - a.v || a.id.localeCompare(b.id))
    .slice(0, 1)
    .map((x) => x.id);
}
export function spyMenu(g: GState, f: Rival, t: { codicia: number; paranoia: number; agresion: number; ambicion: number; honor: number }): SpyAct[] {
  const out: SpyAct[] = [];
  if (!dip(g).rel[f].contact || !mine(g).length) return out;
  const s = rsp(g)[f];
  const gal = galaxy(g);
  if (s.spies.length < spyCap(g, f))
    out.push({ id: 'espia', kind: 'espia', u: 8, text: Lx(`entrenar un agente (tienes ${s.spies.length} de ${spyCap(g, f)})`, `train an agent (you have ${s.spies.length} of ${spyCap(g, f)})`), score: 1 + t.paranoia / 40 + t.ambicion / 60 - s.spies.length / 2 });
  const peace = dip(g).rel[f].treaty !== 'guerra';
  for (const sp of s.spies.filter((x) => !x.mission).slice(0, 2))
    for (const k of Object.keys(ROP) as ROpKind[])
      for (const tg of targetsFor(g, k)) {
        const p = opChance(g, f, sp, k, tg);
        const want = k === 'fondos' ? t.codicia / 30 : k === 'tecnologia' ? t.ambicion / 35 : k === 'agitar' ? t.ambicion / 40 + 0.5 : t.agresion / 35;
        out.push({
          id: `mision:${sp.id}:${k}:${tg}`,
          kind: 'mision',
          target: tg,
          arg: `${sp.id}:${k}`,
          u: 2,
          text: Lx(`mandar a «${sp.name}» (${RANK[rankOf(sp.xp)]}) a ${ROP[k].text} en ${gal.byId[tg].name} (éxito ≈ ${Math.round(p * 100)} %${peace ? '; si lo pillan en paz, es un escándalo' : ''})`, `send «${sp.name}» (${RANK[rankOf(sp.xp)]}) to ${ROP[k].text} at ${gal.byId[tg].name} (success ≈ ${Math.round(p * 100)} %${peace ? '; if caught in peacetime, it is a scandal' : ''})`),
          score: 0.8 + want + p * 2 - (peace ? t.honor / 50 : 0),
        });
      }
  return out;
}
export function spyApply(g: GState, f: Rival, a: { kind: 'espia' | 'mision'; target?: string; arg?: string }): string | null {
  const s = rsp(g)[f];
  const gal = galaxy(g);
  if (a.kind === 'espia') {
    if (s.spies.length >= spyCap(g, f)) return null;
    const name = NAMES[f][(s.n + hash(g.seed, f)) % NAMES[f].length];
    s.spies.push({ id: `rs${f[0]}${++s.n}`, name, xp: 0 });
    return Lx(`🗡 ${LEADER[f].name} entrena un nuevo agente: «${name}».`, `🗡 ${LEADER[f].name} trains a new agent: «${name}».`);
  }
  const [id, k] = (a.arg ?? '').split(':') as [string, ROpKind];
  const sp = s.spies.find((x) => x.id === id);
  if (!sp || sp.mission || !ROP[k] || !a.target || ownerOf(g, a.target) !== 'anarquia') return null;
  sp.mission = { kind: k, target: a.target, left: Math.ceil(hopsFromOwn(g, f, a.target) / 2) + ROP[k].turns };
  return `🗡 ${LEADER[f].name} manda a «${sp.name}» a ${gal.byId[a.target].name} (${ROP[k].name.toLowerCase()}).`;
}

/** Fin de turno de sus agentes. `credit(u)` abona unidades a su tesoro; `techStep()` les da un paso de investigación. */
export function spyTurn(g: GState, f: Rival, notes: string[], credit: (u: number) => void, techStep: () => void): string[] {
  const s = rsp(g)[f];
  const gal = galaxy(g);
  const L = LEADER[f].name;
  const own: string[] = []; // para su bitácora
  const op = (text: string, known: boolean) => (s.ops = [...s.ops, { turn: g.turn, text, vis: known }].slice(-30));
  for (const sp of [...s.spies]) {
    const m = sp.mission;
    if (!m || --m.left > 0) continue;
    sp.mission = undefined;
    const tg = m.target;
    const nm = gal.byId[tg]?.name ?? '?';
    if (ownerOf(g, tg) !== 'anarquia') {
      own.push(Lx(`«${sp.name}» vuelve: ${nm} ya no es de los anarquistas.`, `«${sp.name}» returns: ${nm} no longer belongs to the anarchists.`));
      continue;
    }
    const p = opChance(g, f, sp, m.kind, tg);
    const r = roll(g.seed, g.turn, sp.id, 'op');
    const ci = counterIntel(g, tg);
    const known = roll(g.seed, g.turn, sp.id, 'quien') < 0.25 + ci * 2;
    const who = known ? Lx(`${L} (su agente «${sp.name}»)`, `${L} (their agent «${sp.name}»)`) : Lx('Un agente desconocido', 'An unknown agent');
    if (r < p) {
      sp.xp += 2;
      let text = '';
      if (m.kind === 'fondos') {
        const v = Math.round(Math.min((g.res.oro ?? 0) * 0.08, (5 + 3 * rankOf(sp.xp)) * ECO));
        g.res.oro = Math.max(0, (g.res.oro ?? 0) - v);
        credit(v);
        text = Lx(`💰 ${who} roba ${v.toLocaleString('es-ES')} de oro de las arcas de ${nm}.`, `💰 ${who} steals ${v.toLocaleString('es-ES')} gold from the coffers of ${nm}.`);
      } else if (m.kind === 'tecnologia') {
        const e = emp(g);
        const pts = 15 + 10 * rankOf(sp.xp);
        const lost = e.goal ? Math.min(e.prog ?? 0, pts) : Math.min(e.research, pts);
        if (e.goal) e.prog = (e.prog ?? 0) - lost;
        else e.research -= lost;
        techStep();
        text = Lx(`🔬 ${who} roba tus planos en ${nm}: pierdes ${lost} de conocimiento${e.goal ? ' de la investigación en curso' : ''}.`, `🔬 ${who} steals your blueprints at ${nm}: you lose ${lost} knowledge${e.goal ? ' from the current research' : ''}.`);
      } else if (m.kind === 'agitar') {
        const gv = pol(g).gov[tg];
        if (!gv) continue;
        const d = 12 + 4 * rankOf(sp.xp);
        gv.loyalty = Math.max(0, gv.loyalty - d);
        text = Lx(`🔥 ${who} siembra el descontento en ${nm}: la lealtad de ${gv.name} cae ${d} puntos.`, `🔥 ${who} sows discontent at ${nm}: ${gv.name}'s loyalty drops ${d} points.`);
      } else {
        const d = (gu(g).def[tg] ??= {});
        const k = [...DEF_ORDER].reverse().find((x) => (d[x] ?? 0) > 0);
        if (k) {
          d[k] = (d[k] ?? 0) - 1;
          text = Lx(`💣 ${who} vuela parte de tus ${DEFS[k].name.toLowerCase()} en ${nm} (nivel ${d[k]}).`, `💣 ${who} blows up part of your ${DEFS[k].name.toLowerCase()} at ${nm} (level ${d[k]}).`);
        } else {
          const v = Math.round((g.res.armas ?? 0) * 0.06);
          g.res.armas = Math.max(0, (g.res.armas ?? 0) - v);
          text = Lx(`💣 ${who} hace saltar un depósito de armas en ${nm}: pierdes ${v.toLocaleString('es-ES')} armas.`, `💣 ${who} blows up an arms depot at ${nm}: you lose ${v.toLocaleString('es-ES')} weapons.`);
        }
      }
      notes.push(text);
      op(text, known);
      log(g, 'sistema', text);
      own.push(Lx(`«${sp.name}» cumple su misión en ${nm} (${ROP[m.kind].name.toLowerCase()}).`, `«${sp.name}» completes their mission at ${nm} (${ROP[m.kind].name.toLowerCase()}).`));
      if (known) agentNote(g, f, Lx(`el Rey sabe que le robamos en ${nm}`, `the King knows we stole from him at ${nm}`), 0);
      continue;
    }
    // fracaso: tu contraespionaje puede atraparlo
    const caught = roll(g.seed, g.turn, sp.id, 'caza') < 0.45 - 0.1 * rankOf(sp.xp) + ci + (hasTec(g, f, 'redes') ? -0.1 : 0);
    if (caught) {
      s.spies = s.spies.filter((x) => x !== sp);
      s.caught += 1;
      const plan = ag(g).plan[f];
      const conf = plan && !plan.done ? ((plan.read = true), Lx(` Bajo interrogatorio confiesa el plan de su señor: «${plan.text}» (en Guerra).`, `Under interrogation they confess their master's plan: «${plan.text}» (in War).`)) : '';
      const peace = dip(g).rel[f].treaty !== 'guerra';
      if (peace) dip(g).rel[f].att = Math.max(-100, dip(g).rel[f].att - 5); // escándalo: se ponen a la defensiva
      const text = Lx(`⛓ Tu contraespionaje captura en ${nm} a «${sp.name}», agente de ${L} (${ROP[m.kind].name.toLowerCase()}).${conf}${peace ? ' ¡Y eso que tenéis tratado!' : ''}`, `⛓ Your counter-intelligence captures «${sp.name}», agent of ${L}, at ${nm} (${ROP[m.kind].name.toLowerCase()}).${conf}${peace ? ' And you even have a treaty!' : ''}`);
      notes.push(text);
      op(text, true);
      log(g, 'sistema', text);
      own.push(Lx(`«${sp.name}» cae en ${nm}.`, `«${sp.name}» is caught at ${nm}.`));
      agentNote(g, f, Lx(`el Rey capturó a nuestro agente «${sp.name}» en ${nm}`, `the King captured our agent «${sp.name}» at ${nm}`), 3);
    } else {
      sp.xp += 1;
      own.push(Lx(`«${sp.name}» falla en ${nm}, pero escapa.`, `«${sp.name}» fails at ${nm}, but escapes.`));
    }
  }
  return own;
}
export function spySnapshot(g: GState, f: Rival) {
  const s = rsp(g)[f];
  const gal = galaxy(g);
  return {
    agentes: s.spies.map((x) => `${x.name} (${RANK[rankOf(x.xp)]})${x.mission ? Lx(`: ${ROP[x.mission.kind].name} en ${gal.byId[x.mission.target]?.name} (${x.mission.left} t)`, `: ${ROP[x.mission.kind].name} at ${gal.byId[x.mission.target]?.name} (${x.mission.left} t)`) : ': disponible'}`),
    agentes_capturados_por_el_rey: s.caught,
    contraespionaje_del_rey: Lx(`Centro de Inteligencia nivel ${esp(g).center}`, `Intelligence Centre level ${esp(g).center}`),
  };
}
export function spyIntel(g: GState, f: Rival, spied: boolean) {
  const s = rsp(g)[f];
  return {
    spies: spied ? s.spies.map((x) => ({ name: x.name, rank: RANK[rankOf(x.xp)], busy: !!x.mission })) : null,
    caught: s.caught,
    ops: s.ops.filter((o) => o.vis).slice(-5),
  };
}
