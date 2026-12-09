// 🤝 Fase D4 · DIPLOMACIA PROPIA DE LOS IMPERIOS RIVALES. Los Consejos ya no se relacionan al azar: deciden.
//  · Entre ellos: guerra, frío, pacto de no agresión o coalición contra el Rey. Proponer un pacto, una coalición o la
//    paz exige que el otro acepte (según cómo se llevan y su carácter); la guerra se declara sin pedir permiso.
//  · En guerra, sus flotas chocan en la frontera común y pueden conquistarse sistemas (planes y legiones).
//  · En coalición, cuando uno lanza un ataque contra ti, el otro manda una flota al mismo objetivo.
//  · Embajadas al Rey: el Consejo elige qué te propone (tregua, comercio, alianza, tributo o ultimátum) y te llama.
// Las guerras y paces entre imperios son públicas; pactos y coaliciones solo los ves interceptando o con espías.
import { galaxy, log, ownerOf, type GState } from './estado';
import { other } from './gen';
import { dip, embassyCall, LEADER, MAX_TREATY, PKIND, RIVALS, TREATIES, pairKey, type PKind, type Rival } from './diplomacia';
import { ag, personaOf } from './agentes';
import { fl } from './flotas';
import { ENEMY_HULLS } from './naval';
import { L as Lx } from '../../i18n';

export type RT = 'guerra' | 'frio' | 'pacto' | 'coalicion';
export const RT_INFO: Record<RT, { name: string; sign: string; color: string }> = {
  guerra: { name: 'guerra', sign: '⚔', color: '#ef4444' },
  frio: { name: Lx('relación fría', 'cold relations'), sign: '❄', color: '#94a3b8' },
  pacto: { name: Lx('pacto de no agresión', 'non-aggression pact'), sign: '🤝', color: '#facc15' },
  coalicion: { name: Lx('coalición contra el Rey', 'coalition against the King'), sign: '⛓', color: '#f97316' },
};
type Key = ReturnType<typeof pairKey>;
export interface RDipState {
  rt: Record<Key, RT>;
  since: Record<Key, number>;
  log: { turn: number; text: string; vis: boolean }[];
  joined?: Record<string, number>; // coalición: plan al que ya se sumó el socio (fac:turno del plan)
  offers?: Record<string, number>; // propuestas de este turno («a>b:pacto» → turno): si el otro propone lo mismo, hay trato
  emb?: Record<string, number>; // última embajada de cada tipo («fac:tipo» → turno)
}
const hash = (...xs: (string | number)[]) => {
  let h = 2166136261;
  for (const x of xs) for (const ch of String(x)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
};
const clamp = (v: number) => Math.max(-100, Math.min(100, Math.round(v)));
const facName = (f: Rival) => (f === 'imperio' ? Lx('el Imperio', 'the Imperium') : f === 'tau' ? Lx("los t'au", 'the T\'au') : Lx('los orkos', 'the Orks'));
const Cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function rdip(g: GState): RDipState {
  const x = g as GState & { rdip?: RDipState };
  x.rdip ??= {
    rt: { imperio_tau: 'frio', imperio_orkos: 'guerra', tau_orkos: 'frio' },
    since: { imperio_tau: g.turn, imperio_orkos: g.turn, tau_orkos: g.turn },
    log: [],
  };
  return x.rdip;
}
export const rtOf = (g: GState, a: Rival, b: Rival): RT => rdip(g).rt[pairKey(a, b)];
/** ¿Tienen pacto o coalición? (los planes de conquista los respetan) */
export const friendsAI = (g: GState, a: Rival, b: Rival) => {
  const r = (g as GState & { rdip?: RDipState }).rdip?.rt[pairKey(a, b)];
  return r === 'pacto' || r === 'coalicion';
};
export const warAI = (g: GState, a: Rival, b: Rival) => (g as GState & { rdip?: RDipState }).rdip?.rt[pairKey(a, b)] === 'guerra';

function setRT(g: GState, a: Rival, b: Rival, rt: RT, text: string, pub: boolean, notes: string[]) {
  const s = rdip(g);
  const k = pairKey(a, b);
  s.rt[k] = rt;
  s.since[k] = g.turn;
  s.log = [...s.log, { turn: g.turn, text, vis: pub }].slice(-30);
  const kind = rt === 'guerra' ? 'guerra' : rt === 'pacto' ? 'pacto' : rt === 'coalicion' ? 'coalicion' : 'paz';
  dip(g).inter = [...dip(g).inter, { turn: g.turn, a, b, kind } as const].slice(-30);
  if (pub) {
    notes.push(text);
    log(g, 'imperio', text);
  }
}
/** ¿Acepta `to` lo que le propone `from`? Determinista: cómo se llevan, su carácter y un poco de azar. */
function consent(g: GState, from: Rival, to: Rival, kind: 'pacto' | 'coalicion' | 'paz'): boolean {
  const k = pairKey(from, to);
  const t = personaOf(g, to).t;
  const noise = (hash(g.seed, g.turn, k, kind) % 31) - 15;
  let v = dip(g).ai[k] + (t.honor - 50) / 2 - (t.paranoia - 50) / 3 + noise;
  if (kind === 'pacto') return v > -35;
  if (kind === 'paz') return v + 3 * (g.turn - rdip(g).since[k]) > -45;
  v += ag(g).rencor[to] / 2 + (dip(g).rel[to].treaty === 'guerra' ? 10 : -60);
  return v > -10;
}

export interface DipAct {
  id: string;
  kind: 'pacto' | 'coalicion' | 'guerra_ia' | 'paz' | 'embajada';
  arg: string;
  u: number;
  text: string;
  score: number;
}
const shareBorder = (g: GState, a: Rival, b: Rival) => {
  const gal = galaxy(g);
  return gal.systems.some((s) => ownerOf(g, s.id) === a && gal.adj[s.id].some((l) => ownerOf(g, other(l, s.id)) === b));
};
const ownCount = (g: GState, f: string) => galaxy(g).systems.filter((s) => ownerOf(g, s.id) === f).length;

export function dipMenu(g: GState, f: Rival): DipAct[] {
  const out: DipAct[] = [];
  const t = personaOf(g, f).t;
  const s = rdip(g);
  const d = dip(g);
  const rc = ag(g).rencor[f];
  for (const o of RIVALS.filter((x) => x !== f && ownCount(g, x) > 0)) {
    const k = pairKey(f, o);
    const rt = s.rt[k];
    const ai = d.ai[k];
    const age = g.turn - s.since[k];
    const border = shareBorder(g, f, o);
    const bothHateRey = d.rel[f].treaty === 'guerra' && d.rel[o].treaty === 'guerra';
    if (rt === 'frio' && ai >= -45)
      out.push({
        id: `pacto:${o}`,
        kind: 'pacto',
        arg: o,
        u: 4,
        text: Lx(`proponer a ${LEADER[o].name} un pacto de no agresión (se llevan ${ai})`, `propose a non-aggression pact to ${LEADER[o].name} (you get along ${ai})`),
        score: 0.6 + t.honor / 50 + (border ? 0.8 : 0) + (bothHateRey ? 0.6 : 0),
      });
    // coalición: hace falta llevarse bien; el Imperio desprecia a los xenos y les exige mucho más
    if (rt === 'pacto' && bothHateRey && age >= 3 && ai >= (f === 'imperio' || o === 'imperio' ? 30 : 10))
      out.push({
        id: `coalicion:${o}`,
        kind: 'coalicion',
        arg: o,
        u: 6,
        text: Lx(`proponer a ${LEADER[o].name} una coalición contra el Rey Anarquista: cuando uno ataque, el otro manda flota`, `propose a coalition against the Anarchist King to ${LEADER[o].name}: when one attacks, the other sends a fleet`),
        score: 0.6 + t.agresion / 40 + rc / 30 + Math.min(2, g.threat / 10),
      });
    if (rt !== 'guerra' && age >= 8 && border)
      out.push({
        id: `guerra_ia:${o}`,
        kind: 'guerra_ia',
        arg: o,
        u: 5,
        text: Lx(`declarar la guerra a ${LEADER[o].name} (${facName(o)} tienen ${ownCount(g, o)} sistemas; tú ${ownCount(g, f)})${rt === 'coalicion' || rt === 'pacto' ? ': ¡romperías el pacto!' : ''}`, `declare war on ${LEADER[o].name} (${facName(o)} have ${ownCount(g, o)} systems; you ${ownCount(g, f)})${rt === 'coalicion' || rt === 'pacto' ? ': you would break the pact!' : ''}`),
        score: -0.5 + t.agresion / 30 + t.ambicion / 40 - (ai + 50) / 40 - (rt === 'pacto' || rt === 'coalicion' ? t.honor / 25 : 0) + (ownCount(g, f) > ownCount(g, o) * 1.5 ? 0.8 : 0),
      });
    if (rt === 'guerra' && age >= 5)
      out.push({
        id: `paz:${o}`,
        kind: 'paz',
        arg: o,
        u: 3,
        text: Lx(`ofrecer la paz a ${LEADER[o].name} (en guerra desde hace ${age} turnos)`, `offer peace to ${LEADER[o].name} (at war for ${age} turns)`),
        score: 0.3 + t.honor / 50 + age / 20 + (ownCount(g, o) > ownCount(g, f) ? 1 : 0),
      });
  }
  // embajadas al Rey
  const r = d.rel[f];
  const pend = d.calls.some((c) => c.fac === f && c.state === 'pendiente');
  if (r.contact && !pend && g.turn - r.lastCall >= 4) {
    const lvl = TREATIES.indexOf(r.treaty);
    const next = TREATIES[lvl + 1];
    const kinds: { k: PKind; sc: number }[] = [];
    if (next && TREATIES.indexOf(next) <= TREATIES.indexOf(MAX_TREATY[f]) && r.att >= (next === 'tregua' ? -60 : next === 'comercio' ? -25 : 10))
      kinds.push({ k: next as PKind, sc: 0.8 + t.honor / 50 + t.codicia / 60 + (r.att + 50) / 50 });
    if (r.treaty !== 'guerra' && r.att <= -20) kinds.push({ k: 'tributo', sc: 0.5 + t.codicia / 40 + t.agresion / 60 });
    if (r.treaty === 'guerra' && ownCount(g, f) >= 3 * Math.max(1, ownCount(g, 'anarquia'))) kinds.push({ k: 'ultimatum', sc: 0.4 + t.agresion / 40 + rc / 40 });
    for (const { k, sc } of kinds.filter((x) => g.turn - (s.emb?.[`${f}:${x.k}`] ?? -99) >= (x.k === 'ultimatum' || x.k === 'tributo' ? 15 : 8)))
      out.push({ id: `embajada:${k}`, kind: 'embajada', arg: k, u: 2, text: Lx(`llamar al Rey Anarquista para proponerle: ${PKIND[k].toLowerCase()}`, `call the Anarchist King to propose: ${PKIND[k].toLowerCase()}`), score: sc });
  }
  return out;
}
export function dipApply(g: GState, f: Rival, a: { kind: DipAct['kind']; arg?: string }, notes: string[]): string | null {
  const L = LEADER[f].name;
  if (a.kind === 'embajada') {
    const c = embassyCall(g, f, a.arg as PKind);
    if (!c) return null;
    (rdip(g).emb ??= {})[`${f}:${a.arg}`] = g.turn;
    notes.push(`📡 Llamada entrante: ${L} (${PKIND[c.p.kind].toLowerCase()}).`);
    return Lx(`📡 ${L} manda una embajada al Rey: ${PKIND[c.p.kind].toLowerCase()}.`, `📡 ${L} sends an embassy to the King: ${PKIND[c.p.kind].toLowerCase()}.`);
  }
  const o = a.arg as Rival;
  if (!RIVALS.includes(o) || o === f) return null;
  const rt = rtOf(g, f, o);
  const k = pairKey(f, o);
  const d = dip(g);
  const O = LEADER[o].name;
  if (a.kind === 'guerra_ia') {
    if (rt === 'guerra') return null;
    d.ai[k] = clamp(d.ai[k] - 30);
    const broke = rt === 'pacto' || rt === 'coalicion';
    setRT(g, f, o, 'guerra', Lx(`⚔ ${L} declara la guerra a ${O}${broke ? ', rompiendo su pacto' : ''}. ${Cap(facName(f))} y ${facName(o)} se enfrentan en su frontera.`, `⚔ ${L} declares war on ${O}${broke ? ', breaking their pact' : ''}. ${Cap(facName(f))} and ${facName(o)} clash on their border.`), true, notes);
    return Lx(`⚔ ${L} declara la guerra a ${O}.`, `⚔ ${L} declares war on ${O}.`);
  }
  const kind = a.kind;
  const offers = (rdip(g).offers ??= {});
  for (const [key, tn] of Object.entries(offers)) if (tn < g.turn) delete offers[key];
  const mutual = offers[`${o}>${f}:${kind}`] === g.turn; // los dos quieren lo mismo este turno: trato hecho
  offers[`${f}>${o}:${kind}`] = g.turn;
  const ok = mutual || consent(g, f, o, kind);
  if (!ok) {
    d.ai[k] = clamp(d.ai[k] - 3);
    rdip(g).log = [...rdip(g).log, { turn: g.turn, text: Lx(`${O} rechaza ${kind === 'pacto' ? 'el pacto' : kind === 'paz' ? 'la paz' : 'la coalición'} que le ofrece ${L}.`, `${O} rejects ${kind === 'pacto' ? 'the pact' : kind === 'paz' ? 'the peace' : 'the coalition'} offered by ${L}.`), vis: false }].slice(-30);
    return Lx(`${O} rechaza ${kind === 'pacto' ? 'el pacto de no agresión' : kind === 'paz' ? 'la paz' : 'la coalición contra el Rey'} que le ofrece ${L}.`, `${O} rejects ${kind === 'pacto' ? 'the non-aggression pact' : kind === 'paz' ? 'the peace' : 'the coalition against the King'} offered by ${L}.`);
  }
  if (kind === 'pacto' && rt === 'frio') {
    d.ai[k] = clamp(Math.max(d.ai[k], -10) + 10);
    setRT(g, f, o, 'pacto', Lx(`🤝 ${L} y ${O} sellan en secreto un pacto de no agresión.`, `🤝 ${L} and ${O} secretly seal a non-aggression pact.`), false, notes);
    return Lx(`🤝 ${L} y ${O} sellan un pacto de no agresión.`, `🤝 ${L} and ${O} seal a non-aggression pact.`);
  }
  if (kind === 'coalicion' && rt === 'pacto') {
    d.ai[k] = clamp(d.ai[k] + 10);
    g.threat += 3;
    setRT(g, f, o, 'coalicion', Lx(`⛓ ${L} y ${O} forman una coalición contra el Rey Anarquista.`, `⛓ ${L} and ${O} form a coalition against the Anarchist King.`), false, notes);
    notes.push(Lx(`⚠ Tus augures captan mucho tráfico cifrado entre ${L} y ${O}. Algo grande traman contra ti (+3 Amenaza).`, `⚠ Your augurs pick up heavy encrypted traffic between ${L} and ${O}. Something big is being plotted against you (+3 Threat).`));
    return Lx(`⛓ ${L} y ${O} forman una coalición contra el Rey.`, `⛓ ${L} and ${O} form a coalition against the King.`);
  }
  if (kind === 'paz' && rt === 'guerra') {
    d.ai[k] = clamp(Math.max(d.ai[k], -40) + 10);
    setRT(g, f, o, 'frio', Lx(`🕊 ${L} y ${O} firman la paz. ${Cap(facName(f))} y ${facName(o)} dejan de matarse… por ahora.`, `🕊 ${L} and ${O} sign peace. ${Cap(facName(f))} and ${facName(o)} stop killing each other… for now.`), true, notes);
    return Lx(`🕊 ${L} y ${O} firman la paz.`, `🕊 ${L} and ${O} sign peace.`);
  }
  return null;
}

/** Fin de turno: humores, choques fronterizos de las guerras y coaliciones en acción. */
export function rdipTurn(g: GState, vis: Set<string>): string[] {
  const notes: string[] = [];
  const s = rdip(g);
  const d = dip(g);
  const gal = galaxy(g);
  const pairs: [Rival, Rival][] = [
    ['imperio', 'tau'],
    ['imperio', 'orkos'],
    ['tau', 'orkos'],
  ];
  for (const [a, b] of pairs) {
    const k = pairKey(a, b);
    const rt = s.rt[k];
    if (rt === 'pacto' || rt === 'coalicion') d.ai[k] = clamp(Math.min(50, d.ai[k] + 1));
    if (rt === 'guerra') d.ai[k] = clamp(Math.max(-90, d.ai[k] - 1));
    // guerra: choque fronterizo cada pocos turnos entre flotas en sistemas vecinos
    if (rt === 'guerra' && hash(g.seed, g.turn, k, 'choque') % 3 === 0) {
      const pa = fl(g).patrols.filter((p) => p.fac === a && !p.civil && p.str > 0);
      const pb = fl(g).patrols.filter((p) => p.fac === b && !p.civil && p.str > 0);
      let fight: [(typeof pa)[0], (typeof pb)[0]] | null = null;
      for (const x of pa) {
        const y = pb.find((q) => q.at === x.at || gal.adj[x.at].some((l) => other(l, x.at) === q.at));
        if (y) {
          fight = [x, y];
          break;
        }
      }
      if (fight) {
        const [x, y] = fight;
        const r = (hash(g.seed, g.turn, x.id, y.id) % 1000) / 1000;
        const [win, lose] = x.str * (0.7 + 0.6 * r) >= y.str ? [x, y] : [y, x];
        const dmg = Math.max(1, Math.ceil(win.str / 3));
        const cut = (p: typeof x, n: number) => {
          if (p.hulls?.length) {
            const hs = [...p.hulls].sort((u, v) => u - v);
            let left = n;
            while (left > 0 && hs.length) left -= ENEMY_HULLS[p.fac as Rival][hs.shift()!]?.str ?? 1;
            p.hulls = hs;
            p.str = hs.reduce((acc, h) => acc + (ENEMY_HULLS[p.fac as Rival][h]?.str ?? 1), 0);
          } else p.str -= n;
        };
        cut(lose, dmg);
        cut(win, Math.max(0, Math.floor(lose.str / 4)));
        fl(g).patrols = fl(g).patrols.filter((p) => !(p.str <= 0 && !p.civil));
        const where = gal.byId[lose.at].name;
        const text = Lx(`⚔ Choque fronterizo en ${where}: la flota de ${LEADER[win.fac as Rival].name} castiga a la de ${LEADER[lose.fac as Rival].name}${lose.str <= 0 ? ', que queda destruida' : ''}.`, `⚔ Border clash at ${where}: ${LEADER[win.fac as Rival].name}'s fleet punishes ${LEADER[lose.fac as Rival].name}'s${lose.str <= 0 ? ', which is destroyed' : ''}.`);
        s.log = [...s.log, { turn: g.turn, text, vis: vis.has(lose.at) || vis.has(win.at) }].slice(-30);
        if (vis.has(lose.at) || vis.has(win.at)) notes.push(text);
      }
    }
    // coalición: si uno ataca al Rey, el otro manda su flota más fuerte y ociosa al mismo objetivo
    if (rt === 'coalicion')
      for (const [f, o] of [
        [a, b],
        [b, a],
      ] as [Rival, Rival][]) {
        const plan = ag(g).plan[f];
        if (!plan || plan.done || plan.foe !== 'anarquia' || !plan.target) continue;
        const key = `${o}:${f}:${plan.from}`;
        s.joined ??= {};
        if (s.joined[key]) continue;
        const p = fl(g)
          .patrols.filter((x) => x.fac === o && !x.civil && !x.goal && !x.dest && !(x as { leg?: string }).leg)
          .sort((u, v) => v.str - u.str || u.id.localeCompare(v.id))[0];
        if (!p) continue;
        s.joined[key] = g.turn;
        p.goal = plan.target;
        const text = Lx(`⛓ Coalición: ${LEADER[o].name} manda su flota (fuerza ${p.str}) a apoyar el ataque de ${LEADER[f].name} contra ${gal.byId[plan.target].name}.`, `⛓ Coalition: ${LEADER[o].name} sends his fleet (strength ${p.str}) to support ${LEADER[f].name}'s attack on ${gal.byId[plan.target].name}.`);
        s.log = [...s.log, { turn: g.turn, text, vis: vis.has(p.at) || vis.has(plan.target) }].slice(-30);
        if (vis.has(p.at)) notes.push(text);
      }
  }
  return notes;
}
export function dipSnapshotAI(g: GState, f: Rival) {
  const s = rdip(g);
  return {
    relaciones_con_otros_imperios: Object.fromEntries(
      RIVALS.filter((o) => o !== f).map((o) => [LEADER[o].name, Lx(`${RT_INFO[s.rt[pairKey(f, o)]].name} desde el turno ${s.since[pairKey(f, o)]}; os lleváis ${dip(g).ai[pairKey(f, o)]}`, `${RT_INFO[s.rt[pairKey(f, o)]].name} since turn ${s.since[pairKey(f, o)]}; you get along ${dip(g).ai[pairKey(f, o)]}`)]),
    ),
    relacion_con_el_rey: Lx(`${dip(g).rel[f].treaty}, tu actitud ${dip(g).rel[f].att}`, `${dip(g).rel[f].treaty}, your attitude ${dip(g).rel[f].att}`),
    llamada_pendiente_al_rey: dip(g).calls.some((c) => c.fac === f && c.state === 'pendiente'),
  };
}
/** Lo que sabes: guerras y paces son públicas; pactos y coaliciones, solo con espías o si son tus aliados. */
export function dipIntelAI(g: GState, f: Rival, spied: boolean) {
  const s = rdip(g);
  const allied = TREATIES.indexOf(dip(g).rel[f].treaty) >= 2;
  return RIVALS.filter((o) => o !== f).map((o) => {
    const rt = s.rt[pairKey(f, o)];
    const secret = (rt === 'pacto' || rt === 'coalicion') && !spied && !allied;
    return { o, rt: secret ? null : rt, since: s.since[pairKey(f, o)] };
  });
}
