// 🧠 AGENTES DE LAS FACCIONES. Cada potencia (Imperio, T'au, orkos) tiene un mando estratégico vivo:
// - una PERSONALIDAD distinta en cada partida (sale de la semilla): agresión, codicia, paranoia, honor, ambición,
//   un epíteto, sus manías y una AGENDA (qué quiere de esta guerra);
// - RENCOR y MEMORIA: recuerda lo que le haces (sistemas que le quitas, patrullas que hundes, bombas, traiciones);
// - PLANES: cada pocos turnos elige una orden (expandirse, fortificar un paso, incursión, conquista, rearme, caza,
//   ¡Waaagh!, traición…). El código calcula las opciones legales y una elección de reserva; DeepSeek, con el carácter
//   del líder, elige entre ellas y escribe su «orden del día». La ejecución es determinista (no toca el RNG de batallas).
import { travel } from './influencia';
import { defenseOf } from './guerra';
import { pol } from './politica';
import { piracy } from './logistica';
import { galaxy, gstate, log, ownerOf, garrisonOf, save, visibleSet, type GRes, type GState } from './estado';
import { other, rng, type Fac } from './gen';
import { atPeace, dip, LEADER, RIVALS, type Rival } from './diplomacia';
import { fl, armada, shipCount, type Patrol } from './flotas';
import { friendsAI, warAI } from './rivdip';
import { foeLevel } from './empireo';
import { batteryHp } from './obras';
import { launchColony } from './rivales';
import { L } from '../../i18n';

// ───────── personalidad ─────────
export type Trait = 'agresion' | 'codicia' | 'paranoia' | 'honor' | 'ambicion';
export const TRAIT_NAME: Record<Trait, string> = { agresion: L('Agresión', 'Aggression'), codicia: L('Codicia', 'Greed'), paranoia: 'Paranoia', honor: 'Honor', ambicion: L('Ambición', 'Ambition') };
export const AGENDAS: Record<Rival, Record<string, string>> = {
  imperio: {
    cruzada: L('Purgar la herejía: aplastar a los anarquistas antes que nada', 'Purge the heresy: crush the anarchists before anything else'),
    reconquista: L('Reconquistar cada mundo perdido para el Trono', 'Reconquer every lost world for the Throne'),
    atrincherarse: L('Blindar los pasos del sector y no ceder un palmo', 'Armour the sector\'s passes and not yield an inch'),
    diezmo: L('Exprimir el diezmo: ocupar los mundos más ricos', 'Squeeze the tithe: occupy the richest worlds'),
  },
  tau: {
    expansion: L('El Bien Supremo se expande: colonizar todo lo que pueda', 'The Greater Good expands: colonise everything it can'),
    comercio: L('Ganar con el comercio lo que otros ganan con sangre', 'Win through trade what others win with blood'),
    oportunista: L('Golpear siempre al más débil del momento', 'Always strike whoever is weakest at the moment'),
    tecnocracia: L('Superioridad técnica: fortificar y rearmarse antes de atacar', 'Technical superiority: fortify and rearm before attacking'),
  },
  orkos: {
    waaagh: L('¡WAAAGH! Pelea grande contra quien sea, cuanto antes', 'WAAAGH! A big fight against anyone, the sooner the better'),
    saqueo: L('Zaquear loz mundoz máz rikoz', 'Lootin\' da richest worldz'),
    pelea: L('Pegar al máz fuerte, que ezo ez máz divertido', 'Krump da strongest, \'cos dat\'s more fun'),
    chatarra: L('Juntar chatarra y naves pa la pelea máz grande', 'Gather scrap an\' ships for da biggest fight'),
  },
};
const EPITHETS: Record<Trait, string[]> = {
  agresion: [L('el Carnicero', 'the Butcher'), L('la Implacable', 'the Relentless'), L('Rompecráneos', 'Skullcrusher'), L('el Sanguinario', 'the Bloodthirsty')],
  codicia: [L('el Avaro', 'the Miser'), L('la Recaudadora', 'the Tax-Collector'), L('Dientez de Oro', 'Gold Teef'), L('el Tasador', 'the Appraiser')],
  paranoia: [L('el Vigilante', 'the Watcher'), L('la Desconfiada', 'the Distrustful'), L('Ojo Torcido', 'Crooked Eye'), L('el Insomne', 'the Sleepless')],
  honor: [L('el Juramentado', 'the Sworn'), L('la de Palabra', 'the One of Her Word'), L('el Leal', 'the Loyal'), L('Cara Limpia', 'Clean Face')],
  ambicion: [L('el Conquistador', 'the Conqueror'), L('la Ascendente', 'the Ascendant'), L('el Insaciable', 'the Insatiable'), L('Gran Jefe Futuro', 'Future Big Boss')],
};
const QUIRKS = [
  L('cita viejas batallas que nadie más recuerda', 'quotes old battles no one else remembers'),
  L('desconfía de sus propios oficiales y lo dice en voz alta', 'distrusts his own officers and says so out loud'),
  L('colecciona trofeos de cada enemigo que cae', 'collects trophies from every fallen enemy'),
  L('habla de sí mismo en tercera persona cuando se enfada', 'speaks of himself in the third person when angry'),
  L('jamás olvida un insulto y lo repite palabra por palabra', 'never forgets an insult and repeats it word for word'),
  L('adora los números exactos y los porcentajes', 'loves exact numbers and percentages'),
  L('se burla del Caos con humor seco', 'mocks Chaos with dry humour'),
  L('reza (o grita) antes de cada decisión importante', 'prays (or screams) before every important decision'),
  L('odia el silencio: responde siempre con una amenaza', 'hates silence: always answers with a threat'),
  L('presume de su flota como si fuera su familia', 'brags about his fleet as if it were family'),
];
const BIAS: Record<Rival, Record<Trait, number>> = {
  imperio: { agresion: 10, codicia: 0, paranoia: 20, honor: 5, ambicion: 0 },
  tau: { agresion: -10, codicia: 10, paranoia: 0, honor: 10, ambicion: 10 },
  orkos: { agresion: 25, codicia: 10, paranoia: -20, honor: -10, ambicion: 5 },
};
export interface Persona {
  t: Record<Trait, number>;
  agenda: string;
  epiteto: string;
  mania: string;
}

// ───────── planes ─────────
export type Orden = 'expandir' | 'fortificar' | 'incursion' | 'conquista' | 'rearme' | 'caza' | 'waaagh' | 'traicion' | 'espera';
export const ORDEN: Record<Orden, { name: string; sign: string }> = {
  expandir: { name: L('Expansión', 'Expansion'), sign: '🚩' },
  fortificar: { name: L('Fortificación', 'Fortification'), sign: '🛡' },
  incursion: { name: L('Incursión', 'Raid'), sign: '🗡' },
  conquista: { name: 'Conquista', sign: '⚔' },
  rearme: { name: 'Rearme', sign: '⚙' },
  caza: { name: L('Cacería', 'Hunt'), sign: '🎯' },
  waaagh: { name: L('¡Waaagh!', 'Waaagh!'), sign: '☠' },
  traicion: { name: L('Traición', 'Betrayal'), sign: '🗡' },
  espera: { name: 'Espera', sign: '⏳' },
};
export interface Plan {
  orden: Orden;
  target?: string; // sistema
  foe?: Fac; // contra quién
  text: string; // descripción legible
  from: number;
  until: number;
  ia?: boolean; // lo eligió DeepSeek
  dia?: string; // orden del día (palabras del líder)
  read?: boolean; // ¿la has interceptado / descifrado?
  done?: boolean;
}
interface Cand {
  id: string;
  orden: Orden;
  target?: string;
  foe?: Fac;
  text: string;
  score: number;
  dur: number;
}
export interface AgState {
  per: Record<Rival, Persona>;
  plan: Partial<Record<Rival, Plan>>;
  cands: Partial<Record<Rival, Cand[]>>; // opciones del último plan (para DeepSeek)
  pend: Rival[]; // planes recién elegidos que DeepSeek aún no ha revisado
  rencor: Record<Rival, number>; // 0..100 contra ti
  mem: Record<Rival, string[]>; // lo que recuerdan de ti
  prev: Record<Rival, string[]>; // sus sistemas el turno anterior (para notar lo que pierden)
  pcount: Record<Rival, number>; // sus patrullas el turno anterior
  hist: { turn: number; fac: Rival; text: string }[]; // crónica de lo que hacen
}

function hash(...xs: (string | number)[]) {
  let h = 2166136261;
  for (const ch of xs.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
const tr = (g: GState, salt: string) => rng((g.seed ^ Math.imul(g.turn, 7919) ^ hash(salt)) >>> 0);
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(v)));

function makePersona(seed: number, f: Rival): Persona {
  const r = rng((seed ^ hash('persona', f)) >>> 0);
  const t = Object.fromEntries((Object.keys(TRAIT_NAME) as Trait[]).map((k) => [k, clamp(15 + r() * 70 + BIAS[f][k], 5, 95)])) as Record<Trait, number>;
  const ag = Object.keys(AGENDAS[f]);
  const top = (Object.keys(t) as Trait[]).sort((a, b) => t[b] - t[a])[0];
  return { t, agenda: ag[Math.floor(r() * ag.length)], epiteto: EPITHETS[top][Math.floor(r() * EPITHETS[top].length)], mania: QUIRKS[Math.floor(r() * QUIRKS.length)] };
}

export function ag(g: GState): AgState {
  const x = g as GState & { ag?: AgState };
  if (!x.ag) {
    const per = Object.fromEntries(RIVALS.map((f) => [f, makePersona(g.seed, f)])) as Record<Rival, Persona>;
    const gal = galaxy(g);
    x.ag = {
      per,
      plan: {},
      cands: {},
      pend: [],
      rencor: { imperio: 20, tau: 0, orkos: 5 },
      mem: { imperio: [], tau: [], orkos: [] },
      prev: Object.fromEntries(RIVALS.map((f) => [f, gal.systems.filter((s) => ownerOf(g, s.id) === f).map((s) => s.id)])) as Record<Rival, string[]>,
      pcount: Object.fromEntries(RIVALS.map((f) => [f, fl(g).patrols.filter((p) => p.fac === f).length])) as Record<Rival, number>,
      hist: [],
    };
  }
  return x.ag;
}
export const personaOf = (g: GState, f: Rival) => ag(g).per[f];
/** El nombre del líder con su epíteto de esta partida. */
export const leaderFull = (g: GState, f: Rival) => `${LEADER[f].name}, ${personaOf(g, f).epiteto}`;
/** Cómo cambia su carácter lo que aceptan en la mesa (lo usa diplomacia.inclination). */
export function personaBias(g: GState, f: Rival, kind: string): number {
  const p = personaOf(g, f).t;
  const rc = ag(g).rencor[f];
  if (kind === 'tregua' || kind === 'comercio' || kind === 'alianza') return Math.round((p.honor - 50) / 5 - (p.agresion - 50) / 5 - rc / 3);
  if (kind === 'intercambio') return Math.round((p.codicia - 50) / 4 - rc / 5);
  return 0;
}
/** Lo que el líder sabe de sí mismo (para que DeepSeek lo interprete en el Comunicador). */
export function personaContext(g: GState, f: Rival) {
  const a = ag(g);
  const p = a.per[f];
  const plan = a.plan[f];
  return {
    epiteto: p.epiteto,
    rasgos: Object.fromEntries((Object.keys(p.t) as Trait[]).map((k) => [TRAIT_NAME[k], p.t[k]])),
    agenda: AGENDAS[f][p.agenda],
    mania: p.mania,
    rencor_contra_el_rey: a.rencor[f],
    lo_que_recuerdas_del_rey: a.mem[f].slice(-5),
    tu_plan_secreto: plan && !plan.done ? L(`${ORDEN[plan.orden].name}: ${plan.text} (no lo reveles salvo que te convenga)`, `${ORDEN[plan.orden].name}: ${plan.text} (don't reveal it unless it suits you)`) : 'ninguno',
  };
}
function remember(g: GState, f: Rival, text: string, rc: number) {
  const a = ag(g);
  a.mem[f] = [...a.mem[f], `T${g.turn}: ${text}`].slice(-12);
  a.rencor[f] = clamp(a.rencor[f] + rc);
}
/** Otros módulos avisan de lo que hace el Rey (bombas, traiciones…). */
export function agentNote(g: GState, f: Rival, text: string, rc: number) {
  remember(g, f, text, rc);
}

// ───────── geografía ─────────
const isChoke = (g: GState, id: string) => galaxy(g).adj[id].some((l) => l.choke);
const nbrs = (g: GState, id: string) =>
  galaxy(g)
    .adj[id].filter((l) => l.kind !== 'salto')
    .map((l) => other(l, id));
/** Siguiente salto hacia un destino (BFS por rutas normales). */
export function stepToward(g: GState, from: string, to: string): string | null {
  if (from === to) return null;
  const prev: Record<string, string> = { [from]: from };
  const q = [from];
  while (q.length) {
    const x = q.shift()!;
    if (x === to) break;
    for (const y of nbrs(g, x)) if (!(y in prev)) ((prev[y] = x), q.push(y));
  }
  if (!(to in prev)) return null;
  let cur = to;
  while (prev[cur] !== from) cur = prev[cur];
  return cur;
}
function hopsFrom(g: GState, starts: string[], max = 3): Record<string, number> {
  const d: Record<string, number> = {};
  const q = [...starts];
  for (const s of starts) d[s] = 0;
  while (q.length) {
    const x = q.shift()!;
    if (d[x] >= max) continue;
    for (const y of nbrs(g, x)) if (!(y in d)) ((d[y] = d[x] + 1), q.push(y));
  }
  return d;
}
const facName = (f: Fac) => (f === 'anarquia' ? L('los anarquistas', 'the anarchists') : f === 'imperio' ? L('el Imperio', 'the Imperium') : f === 'tau' ? L("los t'au", 'the T\'au') : f === 'orkos' ? L('los orkos', 'the Orks') : 'nadie');
/** «de el Imperio» → «del Imperio», «a el Imperio» → «al Imperio». */
const deFac = (f: Fac) => (f === 'imperio' ? L('del Imperio', 'of the Imperium') : `de ${facName(f)}`);
const aFac = (f: Fac) => (f === 'imperio' ? L('al Imperio', 'the Imperium') : `a ${facName(f)}`);

// ───────── opciones ─────────
function candidates(g: GState, f: Rival): Cand[] {
  const gal = galaxy(g);
  const a = ag(g);
  const p = a.per[f].t;
  const agenda = a.per[f].agenda;
  const own = gal.systems.filter((s) => ownerOf(g, s.id) === f);
  if (!own.length) return [];
  const ownIds = own.map((s) => s.id);
  const near = hopsFrom(g, ownIds, 2);
  // periodo de gracia: los primeros turnos nadie va a por ti (salvo que ya les hayas hecho daño)
  const war = !atPeace(f, g) && (g.turn >= 15 || a.rencor[f] >= 40);
  const rc = a.rencor[f];
  const out: Cand[] = [];
  const add = (c: Omit<Cand, 'id'>) => out.push({ ...c, id: `o${out.length + 1}` });
  const name = (id: string) => gal.byId[id].name;
  // expandirse a sistemas libres vecinos (los pasos valen más para los paranoicos)
  const free = Object.keys(near).filter((id) => near[id] === 1 && ownerOf(g, id) === 'libre' && (g.turn >= 40 || gal.byId[id].region !== 'anarquia'));
  free
    .map((id) => ({ id, v: gal.byId[id].wealth / 10 + (isChoke(g, id) ? p.paranoia / 15 : 0) }))
    .sort((x, y) => y.v - x.v)
    .slice(0, 3)
    .forEach(({ id, v }) =>
      add({
        orden: 'expandir',
        target: id,
        text: `ocupar ${name(id)}${isChoke(g, id) ? L(' (un paso entre sectores)', '(a pass between sectors)') : ''}`,
        score: 2 + v + p.ambicion / 20 + p.codicia / 30 + (agenda === 'expansion' || agenda === 'diezmo' ? 3 : 0) - own.length / 25,
        dur: 3 + (hash(g.seed, g.turn, id) % 3),
      }),
    );
  // fortificar un paso o una frontera caliente
  const hot = own.filter((s) => isChoke(g, s.id) || nbrs(g, s.id).some((n) => ownerOf(g, n) === 'anarquia')).sort((x, y) => garrisonOf(g, x.id) - garrisonOf(g, y.id));
  hot.slice(0, 2).forEach((s) =>
    add({
      orden: 'fortificar',
      target: s.id,
      text: `fortificar ${s.name}${isChoke(g, s.id) ? L(', que guarda un paso', ', which guards a pass') : ''}`,
      score: 2 + p.paranoia / 12 + (agenda === 'atrincherarse' || agenda === 'tecnocracia' ? 3 : 0) + (garrisonOf(g, s.id) < 3 ? 1 : -1),
      dur: 3,
    }),
  );
  // contra los anarquistas
  const mine = Object.keys(near).filter((id) => ownerOf(g, id) === 'anarquia');
  // un Rey sin respeto huele a sangre: sus enemigos se envalentonan
  const weak = Math.max(0, (50 - pol(g).respect) / 10);
  if (war && mine.length) {
    // los mundos bien guarnecidos espantan: buscan el más cercano y peor defendido
    const tgt = [...mine].sort((x, y) => near[x] - near[y] || defenseOf(g, x) - defenseOf(g, y) || gal.byId[y].wealth - gal.byId[x].wealth);
    add({
      orden: 'incursion',
      target: tgt[0],
      foe: 'anarquia',
      text: L(`lanzar una incursión de saqueo contra ${name(tgt[0])}`, `launch a looting raid against ${name(tgt[0])}`),
      score: 2 + p.agresion / 12 + p.codicia / 20 + rc / 15 + (agenda === 'saqueo' || agenda === 'cruzada' ? 3 : 0) + Math.min(4, g.threat / 8) + weak - defenseOf(g, tgt[0]) / 4,
      dur: 7,
    });
    const conq = tgt.filter((id) => id !== gal.home && near[id] === 1);
    if (conq.length && (rc >= 30 || weak >= 2 || agenda === 'cruzada' || agenda === 'reconquista' || agenda === 'waaagh'))
      add({
        orden: 'conquista',
        target: conq[0],
        foe: 'anarquia',
        text: L(`arrebatar ${name(conq[0])} a los anarquistas (defensa ${defenseOf(g, conq[0])})`, `seize ${name(conq[0])} from the anarchists (defence ${defenseOf(g, conq[0])})`),
        score: 2 + p.agresion / 10 + p.ambicion / 15 + rc / 12 + (agenda === 'cruzada' ? 4 : 0) + weak - defenseOf(g, conq[0]) / 2,
        dur: 8,
      });
    // cazar flotas anarquistas cerca de su territorio
    const prey = fl(g).fleets.filter((x) => !x.prog && shipCount(x) && near[x.at] !== undefined);
    if (prey.length)
      add({
        orden: 'caza',
        target: prey[0].at,
        foe: 'anarquia',
        text: L(`cazar a la flota anarquista ${prey[0].name} cerca de ${name(prey[0].at)}`, `hunt the anarchist fleet ${prey[0].name} near ${name(prey[0].at)}`),
        score: 2 + p.agresion / 14 + p.paranoia / 20 + rc / 20,
        dur: 4,
      });
  }
  // traición: tregua firmada, poco honor y mucho rencor
  if (!war && p.honor < 40 && rc >= 40 && mine.length)
    add({ orden: 'traicion', target: mine[0], foe: 'anarquia', text: L(`romper el tratado y caer por sorpresa sobre ${name(mine[0])}`, `break the treaty and fall on ${name(mine[0])} by surprise`), score: 1 + (40 - p.honor) / 6 + rc / 12, dur: 7 });
  // contra otras facciones
  for (const o of RIVALS.filter((x) => x !== f)) {
    const key = [f, o].sort((x, y) => RIVALS.indexOf(x) - RIVALS.indexOf(y)).join('_') as keyof ReturnType<typeof dip>['ai'];
    const rel = dip(g).ai[key];
    if ((rel > -20 && !warAI(g, f, o)) || friendsAI(g, f, o)) continue; // los pactos se respetan; la guerra declarada empuja
    const theirs = Object.keys(near).filter((id) => near[id] === 1 && ownerOf(g, id) === o && !gal.byId[id].capital);
    if (!theirs.length) continue;
    const t = theirs.sort((x, y) => garrisonOf(g, x) - garrisonOf(g, y))[0];
    add({
      orden: 'conquista',
      target: t,
      foe: o,
      text: `atacar ${name(t)}, ${deFac(o)}`,
      score: 1 + p.agresion / 14 + p.ambicion / 14 - rel / 25 + (warAI(g, f, o) ? 2 : 0) + (agenda === 'oportunista' || agenda === 'pelea' || agenda === 'reconquista' ? 3 : 0),
      dur: 5,
    });
  }
  // rearme
  const pats = fl(g).patrols.filter((x) => x.fac === f).length;
  add({ orden: 'rearme', text: L('rearmar la flota y botar una patrulla nueva', 'rearm the fleet and launch a new patrol'), score: 2 + Math.max(0, 4 - pats) + (agenda === 'chatarra' || agenda === 'tecnocracia' ? 3 : 0), dur: 4 });
  // ¡Waaagh!
  const lastW = [...a.hist].reverse().find((h) => h.fac === f && h.text.startsWith('☠'))?.turn ?? -99;
  if (f === 'orkos' && g.turn >= 20 && g.turn - lastW >= 30 && p.agresion >= 55 && (mine.length || out.some((c) => c.orden === 'conquista')))
    add({
      orden: 'waaagh',
      target: mine[0],
      foe: mine.length ? 'anarquia' : undefined,
      text: L('¡WAAAGH! Todos los chikoz a la pelea a la vez', 'WAAAGH! All da boyz into da fight at once'),
      score: 2 + p.agresion / 10 + (agenda === 'waaagh' ? 6 : 0),
      dur: 9,
    });
  add({ orden: 'espera', text: L('esperar y vigilar', 'wait and watch'), score: 1 + p.honor / 30 + (agenda === 'comercio' ? 3 : 0), dur: 3 });
  return out;
}

// ───────── ejecución ─────────
function spawnPatrol(g: GState, f: Rival, at: string, str: number, goal?: string): Patrol {
  const p: Patrol & { goal?: string } = { id: `pg${f[0]}${g.turn}${fl(g).next++}`, fac: f, at, str, ...(goal ? { goal } : {}) };
  fl(g).patrols.push(p);
  return p;
}
const raidStr = (g: GState, f: Rival) => {
  const p = personaOf(g, f).t;
  return 3 + Math.round(p.agresion / 30 + p.ambicion / 40) + foeLevel(f, g) + Math.floor(g.turn / 50);
};
/** Sistema propio más cercano a un objetivo (desde donde sale el ataque). */
function launchSite(g: GState, f: Rival, target: string): string | null {
  const gal = galaxy(g);
  const own = gal.systems.filter((s) => ownerOf(g, s.id) === f);
  const d = hopsFrom(g, [target], 8);
  const best = own.filter((s) => d[s.id] !== undefined).sort((x, y) => d[x.id] - d[y.id])[0];
  return best?.id ?? null;
}

function startPlan(g: GState, f: Rival, c: Cand, notes: string[], vis: Set<string>) {
  const a = ag(g);
  const gal = galaxy(g);
  const plan: Plan = { orden: c.orden, target: c.target, foe: c.foe, text: c.text, from: g.turn, until: g.turn + c.dur };
  a.plan[f] = plan;
  // órdenes que mueven tropas desde el primer turno
  if ((c.orden === 'incursion' || c.orden === 'conquista' || c.orden === 'traicion') && c.target && c.foe === 'anarquia') {
    const site = launchSite(g, f, c.target);
    if (site) spawnPatrol(g, f, site, raidStr(g, f) + (c.orden === 'conquista' ? 2 : 0), c.target);
  }
  if (c.orden === 'traicion') {
    const d = dip(g).rel[f];
    d.treaty = 'guerra';
    d.since = g.turn;
    d.att = Math.max(-100, d.att - 30);
    notes.push(L(`🗡 ¡TRAICIÓN! ${leaderFull(g, f)} rompe el tratado sin aviso y lanza sus naves contra ${gal.byId[c.target!].name}.`, `🗡 BETRAYAL! ${leaderFull(g, f)} breaks the treaty without warning and hurls his ships at ${gal.byId[c.target!].name}.`));
    log(g, 'imperio', L(`${LEADER[f].name} traiciona el tratado.`, `${LEADER[f].name} betrays the treaty.`));
  }
  if (c.orden === 'waaagh') {
    const tgts = [c.target, ...fl(g).fleets.map((x) => x.at)].filter((x): x is string => !!x).slice(0, 3);
    for (const t of tgts) {
      const site = launchSite(g, f, t);
      if (site) spawnPatrol(g, f, site, raidStr(g, f) + 1, t);
    }
    notes.push(L(`☠ Los augures tiemblan: ${leaderFull(g, 'orkos')} ha declarado un ¡WAAAGH! Varias hordas salen a la vez.`, `☠ The augurs tremble: ${leaderFull(g, 'orkos')} has declared a WAAAGH! Several hordes set out at once.`));
    log(g, 'imperio', L('¡Waaagh! orko.', 'Ork Waaagh!'));
  }
  if (c.orden === 'caza' && c.target) {
    const hunters = fl(g)
      .patrols.filter((p) => p.fac === f && !p.goal && !p.civil && !p.leg)
      .slice(0, 2);
    for (const h of hunters) (h as Patrol & { goal?: string }).goal = c.target;
  }
  // si ves el punto de partida o el objetivo, te enteras de algo
  if (c.target && vis.has(c.target) && (c.orden === 'incursion' || c.orden === 'conquista' || c.orden === 'waaagh')) plan.read = true;
  a.hist = [...a.hist, { turn: g.turn, fac: f, text: `${ORDEN[c.orden].sign} ${c.text}` }].slice(-60);
}

function chooseFallback(g: GState, f: Rival, cs: Cand[]): Cand {
  const r = tr(g, `plan-${f}`);
  const w = cs.map((c) => Math.exp(c.score / 2.2));
  let x = r() * w.reduce((s, v) => s + v, 0);
  for (let i = 0; i < cs.length; i++) if ((x -= w[i]) <= 0) return cs[i];
  return cs[cs.length - 1];
}

function finishPlan(g: GState, f: Rival, plan: Plan, notes: string[], vis: Set<string>) {
  const gal = galaxy(g);
  const t = plan.target;
  const seen = t ? vis.has(t) : false;
  const name = t ? gal.byId[t].name : '';
  // expandirse: sale una nave colonia (fase D2) que viaja hasta allí; se puede interceptar
  if (plan.orden === 'expandir' && t && ownerOf(g, t) === 'libre' && !fl(g).fleets.some((x) => x.at === t && armada(x) > 0)) {
    const p = launchColony(g, f, t);
    if (p && seen) notes.push(L(`🚩 ${facName(f)[0].toUpperCase() + facName(f).slice(1)} envían una nave colonia hacia ${name}.`, `🚩 ${facName(f)[0].toUpperCase() + facName(f).slice(1)} send a colony ship towards ${name}.`));
  }
  if (plan.orden === 'rearme') {
    const cap = gal.systems.find((s) => s.capital && ownerOf(g, s.id) === f) ?? gal.systems.find((s) => ownerOf(g, s.id) === f);
    if (cap) spawnPatrol(g, f, cap.id, raidStr(g, f));
  }
  if (plan.orden === 'conquista' && t && plan.foe && plan.foe !== 'anarquia' && ownerOf(g, t) === plan.foe) {
    const r = tr(g, `asalto-${f}-${t}`);
    const p = personaOf(g, f).t;
    const atk = p.agresion / 20 + p.ambicion / 30 + foeLevel(f, g) + r() * 4;
    const def = garrisonOf(g, t) + (gal.byId[t].capital ? 4 : 0) + r() * 3;
    const key = [f, plan.foe].sort((x, y) => RIVALS.indexOf(x as Rival) - RIVALS.indexOf(y as Rival)).join('_') as keyof ReturnType<typeof dip>['ai'];
    dip(g).ai[key] = Math.max(-100, dip(g).ai[key] - 6);
    if (atk > def) {
      g.owner[t] = f;
      g.garrison[t] = 2;
      if (seen) notes.push(`⚔ ${facName(f)[0].toUpperCase() + facName(f).slice(1)} ${f === 'imperio' ? 'arrebata' : 'arrebatan'} ${name} ${aFac(plan.foe)}.`);
      if (seen) log(g, 'imperio', `${LEADER[f].name} conquista ${name}.`);
    } else if (seen) notes.push(L(`⚔ ${facName(plan.foe)[0].toUpperCase() + facName(plan.foe).slice(1)} ${plan.foe === 'imperio' ? 'rechaza' : 'rechazan'} un asalto ${deFac(f)} en ${name}.`, `⚔ ${facName(plan.foe)[0].toUpperCase() + facName(plan.foe).slice(1)} ${plan.foe === 'imperio' ? 'repels' : 'repel'} an assault ${deFac(f)} at ${name}.`));
  }
  plan.done = true;
}

/** Mueve las patrullas con objetivo y resuelve saqueos y conquistas contra ti. */
function moveRaids(g: GState, notes: string[]) {
  const gal = galaxy(g);
  const s = fl(g);
  for (const p of [...s.patrols] as (Patrol & { goal?: string; stay?: number })[]) {
    if (!p.goal) continue;
    if (p.at !== p.goal) {
      const nx = stepToward(g, p.at, p.goal);
      if (!nx) {
        p.goal = undefined;
        continue;
      }
      // una horda que vuelve a casa deja de tener objetivo al llegar a territorio propio
      // dos saltos por turno (tres por territorio propio o aliado)
      p.at = travel(g, p.fac as Fac, p.at, (x) => (x === p.at ? nx : (stepToward(g, x, p.goal!) ?? x)));
      p.stay = 0;
      continue;
    }
    // en el objetivo: si es tuyo y no hay flota tuya con armas, saquea; si aguanta, conquista
    if (ownerOf(g, p.at) !== 'anarquia') {
      p.goal = undefined;
      p.stay = 0;
      continue;
    }
    const guard = s.fleets.some((x) => x.at === p.at && !x.prog && armada(x) > 0);
    if (guard) continue; // la batalla naval la resuelve el turno de flotas
    const bat = batteryHp(g, p.at);
    if (bat) {
      p.str -= Math.ceil(bat / 20);
      if (p.str <= 0) {
        s.patrols = s.patrols.filter((x) => x !== p);
        notes.push(L(`🛡 Las baterías orbitales de ${gal.byId[p.at].name} destrozan a la ${p.fac === 'orkos' ? 'horda orka' : 'flota enemiga'} que la asediaba.`, `🛡 The orbital batteries of ${gal.byId[p.at].name} shred the ${p.fac === 'orkos' ? 'Ork horde' : 'enemy fleet'} besieging it.`));
        continue;
      }
    }
    // la guarnición desgasta a los asediadores (búnkeres, antiaéreos, escudo, minas, legiones)
    const dfn = defenseOf(g, p.at);
    if (dfn >= 3 && (p.stay ?? 0) >= 1) {
      p.str -= Math.floor(dfn / 3);
      if (p.str <= 0) {
        s.patrols = s.patrols.filter((x) => x !== p);
        notes.push(L(`🛡 La guarnición de ${gal.byId[p.at].name} aniquila a los asediadores de ${facName(p.fac as Fac)}.`, `🛡 The garrison of ${gal.byId[p.at].name} annihilates the besiegers from ${facName(p.fac as Fac)}.`));
        continue;
      }
    }
    p.stay = (p.stay ?? 0) + 1;
    const plan = ag(g).plan[p.fac as Rival];
    const r = tr(g, `saqueo-${p.id}`);
    if (p.stay === 1) {
      const ks = (['ceramita', 'alimentos', 'armas', 'oro', 'agua', 'explosivos'] as GRes[]).sort(() => r() - 0.5).slice(0, 3);
      const got = ks.map((k) => [k, Math.floor(g.res[k] * (0.1 + p.str / 60) * Math.max(0.2, 1 - dfn * 0.06))] as const).filter(([, v]) => v > 0);
      for (const [k, v] of got) g.res[k] -= v;
      notes.push(
        L(`🔥 ¡${gal.byId[p.at].name} es saqueado por ${facName(p.fac as Fac)}! Pierdes ${got.map(([k, v]) => `${v} ${k}`).join(', ') || 'poca cosa'}. Manda naves de combate o construye baterías.`, `🔥 ${gal.byId[p.at].name} is looted by ${facName(p.fac as Fac)}! You lose ${got.map(([k, v]) => `${v} ${k}`).join(', ') || 'little'}. Send warships or build batteries.`),
      );
      log(g, 'imperio', L(`Saqueo de ${gal.byId[p.at].name}.`, `Looting of ${gal.byId[p.at].name}.`));
    } else if (p.stay >= 2 && plan && (plan.orden === 'conquista' || plan.orden === 'traicion' || plan.orden === 'waaagh') && p.at !== gal.home && p.str >= 4 + dfn / 2) {
      g.owner[p.at] = p.fac as Fac;
      g.garrison[p.at] = 2;
      notes.push(L(`💀 ${gal.byId[p.at].name} ha caído en manos de ${facName(p.fac as Fac)}. Tendrás que reconquistarlo.`, `💀 ${gal.byId[p.at].name} has fallen to ${facName(p.fac as Fac)}. You will have to retake it.`));
      log(g, 'imperio', `${gal.byId[p.at].name} cae ante ${facName(p.fac as Fac)}.`);
      p.goal = undefined;
    } else if (p.stay >= 3) p.goal = launchSite(g, p.fac as Rival, p.at) ?? undefined; // se retiran cargados de botín
  }
}

/** Fin de turno de los agentes: memoria, planes, movimientos. */
export function agentsTurn(g: GState): string[] {
  const notes: string[] = [];
  const a = ag(g);
  const gal = galaxy(g);
  const vis = visibleSet(g);
  for (const f of RIVALS) {
    // lo que han perdido por tu culpa
    const now = gal.systems.filter((s) => ownerOf(g, s.id) === f).map((s) => s.id);
    const lost = a.prev[f].filter((id) => ownerOf(g, id) === 'anarquia');
    if (lost.length) remember(g, f, L(`el Rey nos arrebató ${lost.map((id) => gal.byId[id].name).join(', ')}`, `the King took ${lost.map((id) => gal.byId[id].name).join(', ')} from us`), 12 * lost.length);
    const pats = fl(g).patrols.filter((p) => p.fac === f && !p.civil).length;
    if (pats < a.pcount[f] - 0) remember(g, f, L(`perdimos ${a.pcount[f] - pats} patrulla(s) ante los anarquistas o en la guerra`, `we lost ${a.pcount[f] - pats} patrol(s) to the anarchists or in the war`), 3);
    a.prev[f] = now;
    a.pcount[f] = pats;
    // con tratado, el rencor se enfría despacio
    if (atPeace(f, g) && g.turn % 4 === 0) a.rencor[f] = clamp(a.rencor[f] - 1);
    if (!now.length) continue;
    // plan en curso
    const plan = a.plan[f];
    if (plan && !plan.done) {
      if (plan.orden === 'fortificar' && plan.target && ownerOf(g, plan.target) === f) g.garrison[plan.target] = Math.min(8, garrisonOf(g, plan.target) + 1);
      if (g.turn >= plan.until) finishPlan(g, f, plan, notes, vis);
      continue;
    }
    // nuevo plan (con un respiro de 1–2 turnos)
    if (plan && g.turn < plan.until + 1 + (hash(g.seed, f, plan.until) % 2)) continue;
    const cs = candidates(g, f).sort((x, y) => y.score - x.score);
    if (!cs.length) continue;
    a.cands[f] = cs.slice(0, 6);
    startPlan(g, f, chooseFallback(g, f, cs.slice(0, 6)), notes, vis);
    if (!a.pend.includes(f)) a.pend.push(f);
  }
  moveRaids(g, notes);
  return notes;
}

// ───────── DeepSeek ─────────
async function ask(system: string, user: unknown, max = 500): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system, user: JSON.stringify(user), max }),
      signal: AbortSignal.timeout(45000),
    });
    const d = (await r.json()) as { content?: string };
    return r.ok && d.content ? (JSON.parse(d.content) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
function situation(g: GState, f: Rival) {
  const gal = galaxy(g);
  const own = gal.systems.filter((s) => ownerOf(g, s.id) === f);
  const ana = gal.systems.filter((s) => ownerOf(g, s.id) === 'anarquia');
  return {
    turno: g.turn,
    tus_sistemas: own.length,
    tus_pasos_entre_sectores: own.filter((s) => isChoke(g, s.id)).map((s) => s.name),
    tus_patrullas: fl(g).patrols.filter((p) => p.fac === f).length,
    tratado_con_anarquistas: dip(g).rel[f].treaty,
    relacion_con_otras_potencias: Object.fromEntries(
      RIVALS.filter((x) => x !== f).map((o) => [o, dip(g).ai[[f, o].sort((x, y) => RIVALS.indexOf(x) - RIVALS.indexOf(y)).join('_') as keyof ReturnType<typeof dip>['ai']]]),
    ),
    anarquistas: {
      sistemas: ana.length,
      flotas: fl(g).fleets.length,
      poder_naval: fl(g).fleets.reduce((s, x) => s + armada(x), 0),
      amenaza: g.threat,
      respeto_a_su_rey: pol(g).respect,
      gobernadores_descontentos: Object.entries(pol(g).gov)
        .filter(([, v]) => v.loyalty < 30)
        .map(([id]) => gal.byId[id].name),
      piratas_en_sus_mundos: ana.filter((s) => piracy(g, s.id) > 0).map((s) => s.name),
    },
    sistemas_por_potencia: Object.fromEntries((['imperio', 'tau', 'orkos'] as const).map((x) => [x, gal.systems.filter((s) => ownerOf(g, s.id) === x).length])),
    tus_planes_anteriores: ag(g)
      .hist.filter((h) => h.fac === f)
      .slice(-4)
      .map((h) => `T${h.turn}: ${h.text}`),
  };
}
/** Tras el turno: cada mando con plan nuevo lo revisa con DeepSeek (elige entre las opciones legales y da su orden del día). */
/** Facciones cuyo mando estratégico (DeepSeek) aún tiene que decidir este turno. */
export const pendingAgents = (g: GState) => [...ag(g).pend];
export async function commandAgents(onDone?: (f: string) => void): Promise<string[]> {
  const g0 = gstate();
  if (!g0 || !ag(g0).pend.length) return [];
  const notes: string[] = [];
  for (const f of [...ag(g0).pend]) {
    const g1 = gstate();
    if (!g1) break;
    const a1 = ag(g1);
    const cs = a1.cands[f] ?? [];
    const plan = a1.plan[f];
    if (!plan || !cs.length) {
      a1.pend = a1.pend.filter((x) => x !== f);
      onDone?.(f);
      continue;
    }
    const r = await ask(
      `Estás en Warhammer 40.000, en la Gran Cruzada de The Anarchist Wind (Marines del Caos anarquistas del «Rey Anarquista»). Eres el MANDO ESTRATÉGICO de ${LEADER[f].name} (${LEADER[f].title}). Carácter: ${LEADER[f].persona}
Esta partida eres «${a1.per[f].epiteto}». Decide como lo haría tu personaje, según tus rasgos (0–100), tu agenda, tu rencor y lo que recuerdas. Fíjate en la debilidad de los anarquistas: un rey con poco respeto, gobernadores descontentos o mundos plagados de piratas son una oportunidad. Elige UNA de las opciones legales que te paso (por su id) y escribe la orden del día que das a tus oficiales: 1 o 2 frases, en tu estilo, en español, sin nombres de personas reales.
Responde SOLO con JSON: {"opcion":"id","orden_del_dia":"...","razon":"una frase"}`,
      { tu_personalidad: personaContext(g1, f), situacion: situation(g1, f), opciones: cs.map((c) => ({ id: c.id, orden: ORDEN[c.orden].name, detalle: c.text })) },
    );
    const g = gstate();
    if (!g) break;
    const a = ag(g);
    a.pend = a.pend.filter((x) => x !== f);
    const cur = a.plan[f];
    if (!cur || cur.from !== plan.from) continue;
    const pick = cs.find((c) => c.id === r?.opcion);
    const dia = String(r?.orden_del_dia ?? '')
      .trim()
      .slice(0, 300);
    // DeepSeek puede cambiar la orden solo si el plan aún no ha movido tropas (mismo turno y sin patrullas lanzadas)
    if (
      pick &&
      (pick.orden !== cur.orden || pick.target !== cur.target) &&
      cur.from === g.turn - 1 &&
      !['incursion', 'conquista', 'traicion', 'waaagh', 'caza'].includes(cur.orden) &&
      !['traicion', 'waaagh'].includes(pick.orden)
    ) {
      a.hist = a.hist.slice(0, -1);
      startPlan(g, f, pick, notes, visibleSet(g));
      a.plan[f]!.from = cur.from;
    }
    const fin = a.plan[f]!;
    fin.ia = !!r;
    if (dia) fin.dia = dia;
    save();
    onDone?.(f);
  }
  return notes;
}

// ───────── lo que sabes tú ─────────
export const INTEL_COST = 20;
/** ¿Conoces su plan? Interceptado, por tratado de comercio o alianza, o descifrado con conocimiento. */
export const planKnown = (g: GState, f: Rival) => {
  const p = ag(g).plan[f];
  if (!p || p.done) return false;
  const t = dip(g).rel[f].treaty;
  return !!p.read || t === 'comercio' || t === 'alianza';
};
export function decipherPlan(f: Rival, pay: (n: number) => boolean): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'There is no crusade.');
  const p = ag(g).plan[f];
  if (!p || p.done) return L('No hay ningún plan que descifrar.', 'There is no plan to decipher.');
  if (!pay(INTEL_COST)) return L(`Necesitas ${INTEL_COST} de conocimiento en reserva.`, `You need ${INTEL_COST} knowledge in reserve.`);
  p.read = true;
  log(g, 'sistema', L(`🕵 Descifrado el plan de ${LEADER[f].name}.`, `🕵 ${LEADER[f].name}'s plan deciphered.`));
  save();
  return null;
}
/** Para el Cogitador: lo que sabes de los mandos enemigos. */
export function intelSnapshot(g: GState) {
  const gal = galaxy(g);
  const vis = visibleSet(g);
  return {
    lideres: RIVALS.filter((f) => dip(g).rel[f].contact).map((f) => {
      const p = ag(g).plan[f];
      return {
        lider: leaderFull(g, f),
        agenda_intuida: AGENDAS[f][personaOf(g, f).agenda],
        rencor_contra_ti: ag(g).rencor[f],
        plan: planKnown(g, f) && p ? `${ORDEN[p.orden].name}: ${p.text}${p.dia ? ` — «${p.dia}»` : ''}` : 'desconocido',
      };
    }),
    incursiones_a_la_vista: (fl(g).patrols as (Patrol & { goal?: string })[])
      .filter((p) => p.goal && vis.has(p.at) && ownerOf(g, p.goal) === 'anarquia')
      .map((p) => L(`${facName(p.fac as Fac)} (fuerza ${p.str}) en ${gal.byId[p.at].name} rumbo a ${gal.byId[p.goal!].name}`, `${facName(p.fac as Fac)} (strength ${p.str}) at ${gal.byId[p.at].name} heading for ${gal.byId[p.goal!].name}`)),
  };
}
