// 🔥 LA LEGIÓN DE LA LLAMA NEGRA: imperio del Caos aliado desde el primer turno. Ocupa un puñado de sistemas cerca
// de Roca Negra, comparte visión contigo, te manda tributo de guerra y crece despacio a costa de los sistemas libres.
// Su azar es propio (semilla + turno): no toca el de las batallas.
import { travel } from './influencia';
import { getLang, L } from '../../i18n';
import { CLOSE_PROMPT, freshBond, MEM_PROMPT, remember, settle, trivialPenalty, type Bond } from './vinculos';
import { galaxy, GRES_INFO, gstate, log, ownerOf, save, type GState, type GRes } from './estado';
import { other } from './gen';
import { fl } from './flotas';
import { ECO } from './escala';
import { almaPrompt, aplicar, extraMsg, freshAlma, type Alma, type Tono } from '../alma/alma';
import { VHORSKA } from '../alma/fichas';
import { contextoRed, trasCharla } from '../alma/red';

export const llamaName = () => L('La Legión de la Llama Negra', 'The Black Flame Legion');
export const llamaLeader = () => L('Señora de la Pira Vhorska', 'Pyre-Mistress Vhorska');
export interface LlamaMsg {
  who: 'tu' | 'ella';
  text: string;
  turn: number;
  tono?: Tono; // Turbopepino: el tono con que lo dijo
  secreto?: string; // id del secreto que contó en este mensaje
  voz?: string; // con marcas de voz (ElevenLabs v3)
  nuevo?: boolean; // te escribió por su cuenta (Turbopepino, fase 5)
}
interface LlamaState {
  gifts: number; // tributos enviados
  grown: number;
  favor?: number; // 0–100: cuanto más favor, mayores tributos y más ayuda
  chat?: LlamaMsg[];
  bond?: Bond;
  mem?: string[];
  closed?: number; // turno en que cortó la charla
  alma?: Alma; // Turbopepino: confianza, afecto, irritación, comodidad, respeto y secretos contados
  aid?: number; // último turno en que pediste ayuda
  fleets?: AllyFleet[]; // sus flotas en el mapa (comparte visión contigo)
  orders?: { turn: number; ids: string[]; dia?: string; ia: boolean }; // 🔥 Consejo de la Pira (DeepSeek)
  lastGrow?: number; // turno en que reclamó su último sistema
  lastGift?: number; // turno de su último convoy de regalo al Rey
  lastBotar?: number; // turno en que botó su última flota
  banquete?: { turn: number; acepta: boolean; texto: string; hecho?: number }; // 🍷 invitación formal del Rey
}
export const st = (g: GState) => {
  const s = ((g as GState & { llama?: LlamaState }).llama ??= { gifts: 0, grown: 0 });
  s.favor ??= 50;
  s.chat ??= [];
  s.alma ??= freshAlma(s.favor);
  return s;
};
const rnd = (g: GState, salt: number) => {
  let h = (g.seed ^ (g.turn * 2654435761) ^ (salt * 40503)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const llamaSystems = (g: GState) => galaxy(g).systems.filter((s) => ownerOf(g, s.id) === 'llama');

/** Al empezar: la Legión se queda con unos 7 sistemas libres a 2–4 saltos de tu cuna. */
export function seedLlama(g: GState) {
  const gal = galaxy(g);
  const dist: Record<string, number> = { [gal.home]: 0 };
  const q = [gal.home];
  while (q.length) {
    const a = q.shift()!;
    for (const l of gal.adj[a]) {
      if (l.kind === 'salto') continue;
      const b = other(l, a);
      if (dist[b] === undefined) ((dist[b] = dist[a] + 1), q.push(b));
    }
  }
  const free = (id: string) => ownerOf(g, id) === 'libre' && gal.byId[id].region !== 'anarquia';
  const cands = gal.systems.filter((s) => free(s.id) && dist[s.id] >= 2 && dist[s.id] <= 4).sort((a, b) => a.id.localeCompare(b.id));
  if (!cands.length) return;
  const seed = cands[Math.floor(rnd(g, 7) * cands.length)];
  const got = [seed.id];
  for (let i = 0; i < got.length && got.length < 7; i++)
    for (const l of gal.adj[got[i]]) {
      const b = other(l, got[i]);
      if (l.kind !== 'salto' && free(b) && !got.includes(b) && b !== gal.home && got.length < 7) got.push(b);
    }
  for (const id of got) g.owner[id] = 'llama';
  st(g);
}

/** Cada turno: tributo cada 5 turnos y, a veces, se traga un sistema libre vecino. */
export function llamaTurn(g: GState): string[] {
  const notes: string[] = [];
  const s = st(g);
  const mine = llamaSystems(g);
  if (!mine.length) return notes;
  if (g.turn % 5 === 0) {
    const pick: GRes[] = ['armas', 'explosivos', 'materia', 'ceramita'];
    const k = pick[(Math.floor(g.turn / 5) + (g.seed % 4)) % pick.length];
    const n = Math.round((4 + mine.length) * (k === 'materia' ? 0.5 : 1) * ECO * (0.5 + (s.favor ?? 50) / 100));
    g.res[k] = (g.res[k] ?? 0) + n;
    s.gifts++;
    const loc = getLang() === 'en' ? 'en-US' : 'es-ES';
    notes.push(
      L(
        `🔥 ${llamaName()} te envía tributo de guerra: +${n.toLocaleString(loc)} de ${GRES_INFO[k].name.toLowerCase()}.`,
        `🔥 ${llamaName()} sends war tribute: +${n.toLocaleString(loc)} ${GRES_INFO[k].name.toLowerCase()}.`,
      ),
    );
    log(g, 'sistema', L(`🔥 Tributo de la Llama Negra: ${n} de ${GRES_INFO[k].name.toLowerCase()}.`, `🔥 Black Flame tribute: ${n} ${GRES_INFO[k].name.toLowerCase()}.`));
  }
  // 🔥 el Consejo de la Pira: lo que decidió DeepSeek este turno (o, sin él, su criterio local)
  const o = s.orders?.turn === g.turn ? s.orders : null;
  const ids = o ? o.ids : llamaFallback(g, llamaMenu(g));
  if (o?.dia) notes.push(`🔥 ${llamaLeader()}: «${o.dia}»`);
  for (const id of ids) {
    const n = applyLlama(g, id);
    if (n) notes.push(n);
  }
  moveAllyFleets(g, notes);
  return notes;
}

// ───────── 🔥 Consejo de la Pira: Vhorska decide con DeepSeek de una lista cerrada (como los consejos rivales) ─────────
export const GROW_EVERY = 6; // como mucho reclama un sistema cada 6 turnos (~40 en una partida de 250)
export const LLAMA_ACTS = 3;
export const GIFT_EVERY = 6; // jornadas entre convoyes de regalo al Rey
export interface LlamaAct {
  id: string;
  text: string;
}
const nbrs = (g: GState, id: string) => galaxy(g).adj[id].filter((l) => l.kind !== 'salto').map((l) => other(l, id));
/** Saltos (sin disformes) desde un sistema a todos los demás. */
function hops(g: GState, from: string): Map<string, number> {
  const d = new Map<string, number>([[from, 0]]);
  const q = [from];
  while (q.length) {
    const a = q.shift()!;
    for (const b of nbrs(g, a)) if (!d.has(b)) (d.set(b, d.get(a)! + 1), q.push(b));
  }
  return d;
}
/** La flota libre (sin misión) de una clase más cercana a un sistema. */
function nearestFree(g: GState, kind: AllyKind, to: string): AllyFleet | undefined {
  const d = hops(g, to);
  return allyFleets(g)
    .filter((f) => f.kind === kind && !f.mision)
    .sort((a, b) => (d.get(a.at) ?? 99) - (d.get(b.at) ?? 99) || a.id.localeCompare(b.id))[0];
}
const targeted = (g: GState, k: AllyMision['k'], t: string) => allyFleets(g).some((f) => f.mision?.k === k && f.mision.t === t);
const HOSTIL = new Set(['imperio', 'tau', 'orkos', 'piratas']);
/** Patrullas hostiles a 2 saltos o menos de un sistema. */
const amenaza = (g: GState, id: string) => {
  const d = hops(g, id);
  return fl(g).patrols.filter((p) => HOSTIL.has(p.fac) && !p.civil && (d.get(p.at) ?? 9) <= 2).reduce((a, p) => a + p.str, 0);
};
const GIFT_RES: GRes[] = ['armas', 'explosivos', 'ceramita', 'alimentos', 'materia'];
export const giftAmount = (g: GState, k: GRes) => Math.round((2 + llamaSystems(g).length / 2) * ECO * ((st(g).favor ?? 50) / 50) * (k === 'materia' ? 0.3 : 1));
/** Lo que puede hacer este turno (todo legal). */
export function llamaMenu(g: GState): LlamaAct[] {
  const s = st(g);
  const gal = galaxy(g);
  const mine = llamaSystems(g).map((x) => x.id);
  if (!mine.length) return [];
  const fleets = allyFleets(g);
  const nm = (id: string) => gal.byId[id].name;
  const edge = [...new Set(mine.flatMap((id) => nbrs(g, id)))].filter((id) => ownerOf(g, id) === 'libre' && gal.byId[id].region !== 'anarquia').sort();
  const out: LlamaAct[] = [];
  const canGrow = g.turn - (s.lastGrow ?? -99) >= GROW_EVERY && !fleets.some((f) => f.mision?.k === 'reclamar');
  for (const id of edge) {
    const gar = g.garrison[id] ?? gal.byId[id].garrison ?? 0;
    if (gar > 0) {
      if (!targeted(g, 'purgar', id) && fleets.some((f) => f.kind === 'armada' && !f.mision))
        out.push({ id: `purgar:${id}`, text: L(`mandar una armada a arrasar el nido pirata de ${nm(id)} (guarnición ${gar})`, `send an armada to raze the pirate nest at ${nm(id)} (garrison ${gar})`) });
    } else if (canGrow) out.push({ id: `reclamar:${id}`, text: L(`mandar la flota de construcción a reclamar ${nm(id)} para la Llama`, `send the construction fleet to claim ${nm(id)} for the Flame`) });
  }
  // proteger los sistemas del Rey amenazados o que lindan con los suyos
  const kingNear = [...new Set([...mine.flatMap((id) => nbrs(g, id)), ...gal.systems.filter((x) => ownerOf(g, x.id) === 'anarquia').map((x) => x.id)])]
    .filter((id) => ownerOf(g, id) === 'anarquia' && !targeted(g, 'proteger', id))
    .map((id) => [id, amenaza(g, id)] as const)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  for (const [id, a] of kingNear)
    if (fleets.some((f) => f.kind === 'armada' && !f.mision))
      out.push({ id: `proteger:${id}`, text: L(`mandar una armada a guardar ${nm(id)}, del Rey${a ? ` (enemigos cerca: fuerza ${a})` : ''}`, `send an armada to guard the King's ${nm(id)}${a ? ` (enemies near: strength ${a})` : ''}`) });
  // patrullar su frontera más amenazada
  const front = mine.map((id) => [id, amenaza(g, id)] as const).filter(([id, a]) => a > 0 && !targeted(g, 'patrullar', id)).sort((a, b) => b[1] - a[1]).slice(0, 2);
  for (const [id, a] of front)
    if (fleets.some((f) => f.kind === 'armada' && !f.mision)) out.push({ id: `patrullar:${id}`, text: L(`patrullar ${nm(id)}, su frontera (enemigos cerca: fuerza ${a})`, `patrol ${nm(id)}, her border (enemies near: strength ${a})`) });
  // explorar lo que nadie ha visto aún
  if (fleets.some((f) => f.kind === 'cientifica' && !f.mision))
    for (const id of edge.concat(mine.flatMap((x) => nbrs(g, x))).filter((x, i, a) => a.indexOf(x) === i && !g.explored.includes(x) && !targeted(g, 'explorar', x)).slice(0, 2))
      out.push({ id: `explorar:${id}`, text: L(`mandar la nave científica a explorar ${nm(id)} (lo verá también el Rey)`, `send the science ship to explore ${nm(id)} (the King will see it too)`) });
  // botar flotas nuevas (una por jornada, como un astillero de verdad, y sin pasarse del doble de lo que su imperio sostiene)
  const tope = (Object.keys(WANT) as AllyKind[]).reduce((a, k) => a + WANT[k](mine.length), 0) + 3;
  if (s.lastBotar !== g.turn && fleets.length < tope)
  for (const k of Object.keys(WANT) as AllyKind[])
    if (fleets.filter((f) => f.kind === k).length < WANT[k](mine.length) + 2) out.push({ id: `botar:${k}`, text: L(`botar ${ALLY_KIND[k].name.toLowerCase()} nueva`, `launch a new ${ALLY_KIND[k].name.toLowerCase()}`) });
  const weak = fleets.filter((f) => f.kind === 'armada' && f.n < 6);
  if (weak.length) out.push({ id: 'reforzar', text: L('botar una nave más para su armada más débil', 'launch one more ship for her weakest armada') });
  // 📦 un convoy de regalo al Rey (si le aprecia y hace tiempo del último)
  if ((s.favor ?? 50) >= 45 && g.turn - (s.lastGift ?? -99) >= GIFT_EVERY && !fleets.some((f) => f.mision?.k === 'regalo'))
    for (const k of GIFT_RES)
      out.push({ id: `regalo:${k}`, text: L(`mandar al Rey un convoy con ${giftAmount(g, k)} de ${GRES_INFO[k].name.toLowerCase()}, de regalo`, `send the King a convoy with ${giftAmount(g, k)} ${GRES_INFO[k].name.toLowerCase()} as a gift`) });
  return out;
}
/** Sin DeepSeek: reclama si puede, si no purga un nido, protege al Rey si está amenazado, bota lo que falte. */
export function llamaFallback(g: GState, menu: LlamaAct[]): string[] {
  const pick = (p: string) => menu.filter((a) => a.id.startsWith(p));
  const out: string[] = [];
  const grow = pick('reclamar:');
  if (grow.length) out.push(grow[Math.floor(rnd(g, 17) * grow.length)].id);
  else if (pick('purgar:').length) out.push(pick('purgar:')[0].id);
  if (pick('proteger:').length && rnd(g, 21) < 0.4) out.push(pick('proteger:')[0].id);
  if (pick('explorar:').length && rnd(g, 25) < 0.5) out.push(pick('explorar:')[0].id);
  if (pick('regalo:').length && (st(g).favor ?? 50) >= 60 && rnd(g, 27) < 0.35) out.push(pick('regalo:')[Math.floor(rnd(g, 28) * 5) % pick('regalo:').length].id);
  if (pick('reforzar').length && rnd(g, 23) < 0.3) out.push('reforzar');
  return out.slice(0, LLAMA_ACTS);
}
function newAlly(g: GState, kind: AllyKind, at: string): AllyFleet {
  const fleets = allyFleets(g);
  const f: AllyFleet = { id: `ll${fleets.length}_${g.turn}`, kind, at, n: kind === 'armada' ? 3 : kind === 'tropas' ? 2 : 1 };
  fleets.push(f);
  st(g).fleets = fleets;
  return f;
}
function applyLlama(g: GState, id: string): string | null {
  const s = st(g);
  const gal = galaxy(g);
  const [k, t] = id.split(':');
  if (!llamaMenu(g).some((a) => a.id === id)) return null; // ya no es legal (cambió algo en el turno)
  const mine = llamaSystems(g).map((x) => x.id);
  const send = (kind: AllyKind, m: AllyMision): AllyFleet => {
    const f = nearestFree(g, kind, m.t) ?? newAlly(g, kind, [...mine].sort((a, b) => (hops(g, m.t).get(a) ?? 99) - (hops(g, m.t).get(b) ?? 99))[0]);
    f.mision = m;
    f.to = m.t;
    f.wait = 0;
    return f;
  };
  if (k === 'reclamar') {
    send('construccion', { k: 'reclamar', t });
    return L(`🔥 La flota de construcción de la Llama zarpa a reclamar ${gal.byId[t].name}.`, `🔥 The Flame's construction fleet sails to claim ${gal.byId[t].name}.`);
  }
  if (k === 'purgar') {
    send('armada', { k: 'purgar', t });
    return L(`🔥 Una armada de la Pira zarpa contra el nido pirata de ${gal.byId[t].name}.`, `🔥 A Pyre armada sails against the pirate nest at ${gal.byId[t].name}.`);
  }
  if (k === 'proteger' || k === 'patrullar') {
    send('armada', { k, t });
    return k === 'proteger'
      ? L(`🔥 Una armada de la Pira zarpa a guardar ${gal.byId[t].name}.`, `🔥 A Pyre armada sails to guard ${gal.byId[t].name}.`)
      : L(`🔥 Una armada de la Pira sale a patrullar ${gal.byId[t].name}.`, `🔥 A Pyre armada goes out to patrol ${gal.byId[t].name}.`);
  }
  if (k === 'explorar') {
    send('cientifica', { k: 'explorar', t });
    return L(`🔥 La nave científica de la Llama pone rumbo a ${gal.byId[t].name}.`, `🔥 The Flame's science ship heads for ${gal.byId[t].name}.`);
  }
  if (k === 'botar') {
    const kind = t as AllyKind;
    const at = mine[Math.floor(rnd(g, 160) * mine.length) % mine.length];
    newAlly(g, kind, at);
    s.lastBotar = g.turn;
    return L(`🔥 La Llama Negra bota ${ALLY_KIND[kind].name.toLowerCase()} en ${gal.byId[at].name}.`, `🔥 The Black Flame launches a ${ALLY_KIND[kind].name.toLowerCase()} at ${gal.byId[at].name}.`);
  }
  if (k === 'reforzar') {
    const w = allyFleets(g).filter((f) => f.kind === 'armada').sort((a, b) => a.n - b.n)[0];
    if (w) w.n += 1;
    return null;
  }
  if (k === 'regalo') {
    const res = t as GRes;
    const n = giftAmount(g, res);
    send('convoy', { k: 'regalo', t: gal.home, carga: { [res]: n } });
    s.lastGift = g.turn;
    return L(`🔥 Vhorska te manda un convoy de regalo con ${n} de ${GRES_INFO[res].name.toLowerCase()}: ya navega hacia Roca Negra.`, `🔥 Vhorska sends you a gift convoy with ${n} ${GRES_INFO[res].name.toLowerCase()}: it is sailing for Black Rock.`);
  }
  return null;
}
/** ¿Falta que decida el Consejo de la Pira este turno? */
export const llamaPending = (g: GState) => llamaSystems(g).length > 0 && st(g).orders?.turn !== g.turn;
/** Tras el turno (como los consejos rivales): DeepSeek elige hasta 2 acciones de la lista y da su orden del día. */
export async function llamaCouncil(): Promise<void> {
  const g0 = gstate();
  if (!g0 || !llamaPending(g0)) return;
  const menu = llamaMenu(g0);
  const r = await ask(
    `${persona()} ${L(
      `Ahora no hablas con el Rey: presides el CONSEJO DE LA PIRA y gobiernas tu Legión entera, como los consejos de mando de los imperios rivales: botas flotas (armadas, tropas, naves científicas, convoyes, construcción) y les das misiones que de verdad viajan por el mapa (reclamar sistemas libres con la flota de construcción, arrasar nidos piratas, guardar los mundos del Rey, patrullar tu frontera amenazada, explorar), y si quieres y el favor que le tienes lo merece, le mandas al Rey un convoy de regalo con lo que más le pueda servir. Elige de 0 a ${LLAMA_ACTS} acciones de la lista (por su id) como lo haría Vhorska: ambiciosa, orgullosa, crecer a costa de los sistemas libres, quemar nidos piratas y cuidar a su aliado según el favor que le tenga. Mira tus flotas ocupadas y tus amenazas antes de decidir. Da tu orden del día: una frase, en tu estilo, en español, sin nombres de personas reales. Responde SOLO con JSON: {"acciones":["id", ...],"orden_del_dia":"..."}`,
      `You are not speaking with the King now: you preside over the PYRE COUNCIL and rule your entire Legion, like the rival empires' command councils: you launch fleets (armadas, troops, science ships, convoys, construction) and give them missions that truly travel the map (claim free systems with the construction fleet, raze pirate nests, guard the King's worlds, patrol your threatened border, explore), and if you wish and your favor toward the King merits it, you send him a gift convoy with whatever would serve him best. Choose 0 to ${LLAMA_ACTS} actions from the list (by id) as Vhorska would: ambitious, proud, growing at the expense of free systems, burning pirate nests and caring for her ally according to her favor. Look at your busy fleets and your threats before deciding. Give your order of the day: one sentence, in your style, in English, no real people's names. Respond ONLY with JSON: {"acciones":["id", ...],"orden_del_dia":"..."}`,
    )}`,
    { tu_legion: llamaSnapshot(g0), turno: g0.turn, recursos_del_rey: Object.fromEntries(GIFT_RES.map((k) => [GRES_INFO[k].name, Math.round(g0.res[k] ?? 0)])), acciones_legales: menu },
  );
  const g = gstate();
  if (!g) return;
  const ids = Array.isArray(r?.acciones) ? (r!.acciones as unknown[]).map(String).filter((id) => menu.some((a) => a.id === id)).slice(0, LLAMA_ACTS) : null;
  const dia = String(r?.orden_del_dia ?? '').trim().slice(0, 240);
  st(g).orders = { turn: g.turn, ids: ids ?? llamaFallback(g, menu), dia: dia || undefined, ia: !!ids };
  save();
}

// ───────── sus flotas: armadas, tropas, ciencia, convoyes de tributo y construcción ─────────
export type AllyKind = 'armada' | 'tropas' | 'cientifica' | 'convoy' | 'construccion';
export const ALLY_KIND: Record<AllyKind, { readonly name: string; sign: string; readonly text: string }> = {
  armada: {
    get name() {
      return L('Armada de la Pira', 'Pyre Armada');
    },
    sign: '⚔',
    get text() {
      return L('Patrulla sus fronteras y las tuyas.', 'Patrols her borders and yours.');
    },
  },
  tropas: {
    get name() {
      return L('Transportes de la Pira', 'Pyre Transports');
    },
    sign: '🪖',
    get text() {
      return L('Tropas de asalto que siguen a sus armadas.', 'Assault troops following her armadas.');
    },
  },
  cientifica: {
    get name() {
      return L('Nave vidente', 'Seer Vessel');
    },
    sign: '🔭',
    get text() {
      return L('Explora los sistemas vecinos.', 'Scouts neighboring systems.');
    },
  },
  convoy: {
    get name() {
      return L('Convoy de tributo', 'Tribute Convoy');
    },
    sign: '📦',
    get text() {
      return L('Lleva el tributo de guerra entre sus mundos y Roca Negra.', 'Carries war tribute between her worlds and Black Rock.');
    },
  },
  construccion: {
    get name() {
      return L('Forja ambulante', 'Wandering Forge');
    },
    sign: '🔧',
    get text() {
      return L('Levanta altares y fortines en sus mundos.', 'Raises altars and outposts on her worlds.');
    },
  },
};
export interface AllyFleet {
  id: string;
  kind: AllyKind;
  at: string;
  to?: string; // destino actual
  n: number; // naves
  wait?: number;
  mision?: AllyMision; // 🔥 lo que le mandó el Consejo de la Pira
}
export interface AllyMision {
  k: 'reclamar' | 'purgar' | 'proteger' | 'patrullar' | 'explorar' | 'regalo';
  t: string;
  carga?: Partial<Record<GRes, number>>; // convoy de regalo al Rey
  desde?: number; // turno en que llegó (guardias y patrullas se quedan unas jornadas)
}
const SEED_KINDS: AllyKind[] = ['armada', 'armada', 'tropas', 'cientifica', 'convoy', 'construccion'];
/** Un paso por la ruta más corta (sin saltos disformes). */
function stepTo(g: GState, from: string, to: string): string {
  if (from === to) return from;
  const gal = galaxy(g);
  const prev: Record<string, string> = { [from]: from };
  const q = [from];
  while (q.length) {
    const a = q.shift()!;
    if (a === to) break;
    for (const l of gal.adj[a]) {
      if (l.kind === 'salto') continue;
      const b = other(l, a);
      if (prev[b] === undefined) ((prev[b] = a), q.push(b));
    }
  }
  if (prev[to] === undefined) return from;
  let c = to;
  while (prev[c] !== from) c = prev[c];
  return c;
}
export function allyFleets(g: GState): AllyFleet[] {
  const s = st(g);
  const mine = llamaSystems(g);
  if (!s.fleets && mine.length) s.fleets = SEED_KINDS.map((k, i) => ({ id: `ll${i}`, kind: k, at: mine[(i * 3) % mine.length].id, n: k === 'armada' ? 3 + (i % 2) : k === 'tropas' ? 2 : 1 }));
  return s.fleets ?? [];
}
/** Cuántas flotas de cada clase quiere tener según el tamaño de su imperio (nunca se quitan: si pierde mundos, siguen). */
const WANT: Record<AllyKind, (n: number) => number> = {
  armada: (n) => 2 + Math.floor(n / 5),
  tropas: (n) => 1 + Math.floor(n / 8),
  cientifica: (n) => 1 + Math.floor(n / 12),
  convoy: (n) => 1 + Math.floor(n / 3),
  construccion: (n) => 1 + Math.floor(n / 10),
};
/** Su flota crece con su imperio: botan naves nuevas en sus mundos. */
function growAllyFleets(g: GState, notes: string[]) {
  const s = st(g);
  const mine = llamaSystems(g);
  const fleets = allyFleets(g);
  if (!mine.length) return;
  for (const k of Object.keys(WANT) as AllyKind[]) {
    const have = fleets.filter((f) => f.kind === k).length;
    if (have >= WANT[k](mine.length) || s.lastBotar === g.turn) continue;
    const at = mine[Math.floor(rnd(g, 150 + have) * mine.length) % mine.length].id;
    fleets.push({ id: `ll${fleets.length}`, kind: k, at, n: k === 'armada' ? 3 : k === 'tropas' ? 2 : 1 });
    notes.push(L(`🔥 La Llama Negra bota ${ALLY_KIND[k].name.toLowerCase()} en ${galaxy(g).byId[at].name}.`, `🔥 The Black Flame launches a ${ALLY_KIND[k].name.toLowerCase()} at ${galaxy(g).byId[at].name}.`));
    s.lastBotar = g.turn;
    break; // una por turno, como un astillero de verdad
  }
  s.fleets = fleets;
}
/** El siguiente salto de una flota aliada (para dibujar hacia dónde va). */
export const allyNext = (g: GState, f: AllyFleet) => (f.to && f.to !== f.at ? stepTo(g, f.at, f.to) : null);
function moveAllyFleets(g: GState, notes: string[] = []) {
  const gal = galaxy(g);
  const mine = llamaSystems(g).map((x) => x.id);
  if (!mine.length) return;
  growAllyFleets(g, notes);
  const fleets = allyFleets(g);
  const pick = <T>(arr: T[], salt: number) => arr[Math.floor(rnd(g, salt) * arr.length) % arr.length];
  const near = (id: string) => gal.adj[id].filter((l) => l.kind !== 'salto').map((l) => other(l, id));
  fleets.forEach((f, i) => {
    if (f.mision) return void misionStep(g, f, notes);
    if (f.wait && f.wait > 0) return void f.wait--;
    // si su mundo cayó, vuelve a casa
    if (!f.to || f.at === f.to) {
      if (f.kind === 'armada') f.to = pick([...mine, ...mine.flatMap(near).filter((x) => ownerOf(g, x) !== 'imperio' && ownerOf(g, x) !== 'tau' && ownerOf(g, x) !== 'orkos')], 100 + i);
      else if (f.kind === 'tropas') f.to = fleets.find((x) => x.kind === 'armada')?.at ?? pick(mine, 110 + i);
      else if (f.kind === 'cientifica')
        f.to = mine.includes(f.at)
          ? (pick(
              mine.flatMap(near).filter((x) => !mine.includes(x)),
              120 + i,
            ) ?? pick(mine, 121))
          : pick(mine, 122 + i);
      else if (f.kind === 'convoy') {
        // ruta de comercio: unas veces a Roca Negra (con el Rey), otras entre sus propios mundos
        if (f.at === gal.home) f.to = pick(mine, 130 + i);
        else {
          if (f.at === f.to && f.at !== gal.home && mine.includes(f.at) && f.to !== undefined && rnd(g, 133 + i) < 0.15)
            notes.push(L(`🔥 Un convoy de la Llama Negra descarga en ${gal.byId[f.at].name}.`, `🔥 A Black Flame convoy unloads at ${gal.byId[f.at].name}.`));
          const others = mine.filter((x) => x !== f.at);
          f.to = rnd(g, 131 + i) < 0.45 || !others.length ? gal.home : pick(others, 132 + i);
        }
      }
      else f.to = pick(mine, 140 + i);
      if (f.kind === 'construccion' || f.kind === 'convoy') f.wait = f.kind === 'construccion' ? 3 : 1;
    }
    const was = f.at;
    if (f.to) f.at = travel(g, 'llama', f.at, (x) => stepTo(g, x, f.to!));
    void was;
  });
}
/** 🔥 Una flota con misión: viaja hasta su destino y la cumple al llegar. */
function misionStep(g: GState, f: AllyFleet, notes: string[]) {
  const gal = galaxy(g);
  const s = st(g);
  const m = f.mision!;
  const nm = gal.byId[m.t]?.name ?? '?';
  if (f.at !== m.t) {
    f.to = m.t;
    f.at = travel(g, 'llama', f.at, (x) => stepTo(g, x, m.t));
    if (f.at !== m.t) return;
  }
  const fin = () => ((f.mision = undefined), (f.to = undefined), (f.wait = 1));
  if (m.k === 'reclamar') {
    const gar = g.garrison[m.t] ?? gal.byId[m.t].garrison ?? 0;
    if (ownerOf(g, m.t) === 'libre' && gar <= 0) {
      g.owner[m.t] = 'llama';
      s.grown++;
      s.lastGrow = g.turn;
      log(g, 'sistema', L(`🔥 La Llama Negra reclama ${nm}.`, `🔥 The Black Flame claims ${nm}.`));
      notes.push(L(`🔥 La flota de construcción de la Llama llega a ${nm} y lo reclama: un sistema más para el Caos.`, `🔥 The Flame's construction fleet reaches ${nm} and claims it: another system for Chaos.`));
    } else notes.push(L(`🔥 La flota de construcción de la Llama encuentra ${nm} ocupado y vuelve a casa.`, `🔥 The Flame's construction fleet finds ${nm} occupied and turns home.`));
    return fin();
  }
  if (m.k === 'purgar') {
    const gar = g.garrison[m.t] ?? gal.byId[m.t].garrison ?? 0;
    if (gar <= 0) return fin();
    const hit = 1 + (f.n >= 5 && rnd(g, 29 + f.n) < 0.5 ? 1 : 0);
    g.garrison[m.t] = Math.max(0, gar - hit);
    notes.push(
      g.garrison[m.t]
        ? L(`🔥 La armada de la Pira castiga el nido pirata de ${nm}: guarnición ${gar} → ${g.garrison[m.t]}.`, `🔥 The Pyre armada punishes the pirate nest at ${nm}: garrison ${gar} → ${g.garrison[m.t]}.`)
        : L(`🔥 La armada de la Pira arrasa el nido pirata de ${nm}: queda libre.`, `🔥 The Pyre armada razes the pirate nest at ${nm}: it is now free.`),
    );
    if (!g.garrison[m.t]) fin();
    return;
  }
  if (m.k === 'proteger' || m.k === 'patrullar') {
    m.desde ??= g.turn;
    if (m.desde === g.turn) notes.push(m.k === 'proteger' ? L(`🔥 Una armada de la Pira monta guardia en ${nm}.`, `🔥 A Pyre armada stands guard at ${nm}.`) : L(`🔥 Una armada de la Pira patrulla ${nm}.`, `🔥 A Pyre armada patrols ${nm}.`));
    if (g.turn - m.desde >= (m.k === 'proteger' ? 4 : 3)) fin();
    return;
  }
  if (m.k === 'explorar') {
    if (!g.explored.includes(m.t)) g.explored.push(m.t);
    notes.push(L(`🔥 La nave científica de la Llama explora ${nm} y comparte contigo lo que ve.`, `🔥 The Flame's science ship explores ${nm} and shares what it sees with you.`));
    return fin();
  }
  if (m.k === 'regalo') {
    const loc = getLang() === 'en' ? 'en-US' : 'es-ES';
    const txt = Object.entries(m.carga ?? {})
      .map(([k, v]) => `${Math.round(v ?? 0).toLocaleString(loc)} ${L('de', '')} ${GRES_INFO[k as GRes].name.toLowerCase()}`.replace('  ', ' '))
      .join(', ');
    for (const [k, v] of Object.entries(m.carga ?? {})) g.res[k as GRes] = (g.res[k as GRes] ?? 0) + (v ?? 0);
    s.gifts++;
    log(g, 'sistema', L(`🔥 Convoy de regalo de la Llama Negra en Roca Negra: ${txt}.`, `🔥 Black Flame gift convoy at Black Rock: ${txt}.`));
    notes.push(L(`🔥 Atraca en Roca Negra el convoy de regalo de Vhorska y descarga ${txt}.`, `🔥 Vhorska's gift convoy docks at Black Rock and unloads ${txt}.`));
    return fin();
  }
}
export const allyFleetsAt = (g: GState, sys: string) => allyFleets(g).filter((f) => f.at === sys);
export const llamaSnapshot = (g: GState) => {
  const chat = st(g).chat ?? [];
  const mine = chat.filter((m) => m.who === 'tu');
  return {
    nombre: llamaName(),
    lider: llamaLeader(),
    relacion: L('alianza eterna', 'eternal alliance'),
    sistemas: llamaSystems(g).length,
    tributos: st(g).gifts,
    favor: st(g).favor,
    // lo que el Rey ha hablado con Vhorska (para que nadie le diga que no lo ha hecho)
    charla_con_el_rey: mine.length
      ? {
          mensajes_del_rey: mine.length,
          ultima_vez_turno: mine[mine.length - 1].turn,
          ultimos: chat.slice(-4).map((m) => `${m.who === 'tu' ? L('Rey', 'King') : 'Vhorska'}: ${m.text.slice(0, 140)}`),
        }
      : L('aún no han hablado', 'have not spoken yet'),
    flotas: allyFleets(g).map((f) => `${ALLY_KIND[f.kind].name} ×${f.n} ${L('en', 'in')} ${galaxy(g).byId[f.at].name}${f.mision ? ` — ${L('misión', 'mission')}: ${f.mision.k} ${galaxy(g).byId[f.mision.t]?.name ?? ''}` : ` — ${L('libre', 'free')}`}`),
    ultimo_regalo_al_rey: st(g).lastGift ?? L('nunca', 'never'),
  };
};

// ───────── el canal del Comunicador ─────────
export const GIFT_GOLD = 10 * ECO;
export const AID_COOLDOWN = 8;
export const talkedToLlama = (g: GState) => (st(g).chat ?? []).some((m) => m.who === 'tu');
export function giftBlock(g: GState): string | null {
  const loc = getLang() === 'en' ? 'en-US' : 'es-ES';
  return (g.res.oro ?? 0) < GIFT_GOLD
    ? L(`Necesitas ${GIFT_GOLD.toLocaleString(loc)} de oro.`, `You need ${GIFT_GOLD.toLocaleString(loc)} gold.`)
    : (st(g).favor ?? 0) >= 100
      ? L('Su favor ya arde al máximo.', 'Her favor already burns at maximum.')
      : null;
}
/** Un regalo de oro a la Señora de la Pira: +10 de favor (tributos más generosos). */
export function giftLlama(): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = giftBlock(g);
  if (why) return why;
  g.res.oro -= GIFT_GOLD;
  const s = st(g);
  s.favor = Math.min(100, (s.favor ?? 50) + 10);
  // Turbopepino: un regalo calma y agrada (sin pasar por DeepSeek)
  const m = s.alma!.m;
  m.afecto = Math.min(100, m.afecto + 3);
  m.respeto = Math.min(100, m.respeto + 1);
  m.irritacion = Math.max(0, m.irritacion - 6);
  s.chat!.push({ who: 'ella', tono: 'comodo', text: L('«Oro. Arderá bien en mis piras. La Llama recuerda a quien la alimenta.»', '"Gold. It will burn brightly in my pyres. The Flame remembers who feeds it."'), turn: g.turn });
  save();
  return null;
}
export function aidBlock(g: GState): string | null {
  const s = st(g);
  if (s.aid !== undefined && g.turn - s.aid < AID_COOLDOWN)
    return L(`Ya te ayudó hace poco: vuelve a pedir en ${AID_COOLDOWN - (g.turn - s.aid)} turnos.`, `She already aided you recently: ask again in ${AID_COOLDOWN - (g.turn - s.aid)} turns.`);
  if ((s.favor ?? 0) < 40) return L('Su favor es demasiado tibio (necesita 40): regálale oro primero.', 'Her favor is too lukewarm (needs 40): gift her gold first.');
  if (!llamaSystems(g).length) return L('La Legión ya no tiene mundos de donde sacar nada.', 'The Legion has no worlds left to draw supplies from.');
  return null;
}
/** Pide suministros de guerra a la aliada (cuesta favor). */
export function askAid(): { err?: string; got?: string } {
  const g = gstate();
  if (!g) return { err: L('No hay cruzada.', 'No active crusade.') };
  const why = aidBlock(g);
  if (why) return { err: why };
  const s = st(g);
  const n = (3 + llamaSystems(g).length) * ECO;
  g.res.armas = (g.res.armas ?? 0) + n;
  g.res.explosivos = (g.res.explosivos ?? 0) + Math.round(n / 2);
  s.favor = Math.max(0, (s.favor ?? 50) - 15);
  s.aid = g.turn;
  const loc = getLang() === 'en' ? 'en-US' : 'es-ES';
  const got = L(
    `${n.toLocaleString(loc)} de armas y ${Math.round(n / 2).toLocaleString(loc)} de explosivos`,
    `${n.toLocaleString(loc)} weapons and ${Math.round(n / 2).toLocaleString(loc)} explosives`,
  );
  s.chat!.push({ who: 'ella', text: L(`«Toma ${got}. No me hagas lamentarlo, Rey.»`, `"Take ${got}. Do not make me regret it, King."`), turn: g.turn });
  log(g, 'sistema', L(`🔥 La Llama Negra envía ayuda: ${got}.`, `🔥 The Black Flame sends aid: ${got}.`));
  save();
  return { got };
}
export const persona = () =>
  L(
    "Eres la Señora de la Pira Vhorska, señora de la guerra de la Legión de la Llama Negra, una banda del Caos aliada del Rey Anarquista (el jugador) en Warhammer 40.000. Orgullosa, ardiente, teatral y leal a su manera: respetas la fuerza y desprecias la debilidad, odias al Imperio y a los t'au, y ves a los orkos como bestias útiles. Hablas en español de España, con frases cortas y poderosas, imágenes de fuego y ceniza. Das consejos militares concretos basándote en los datos que recibes. Nunca rompes el personaje.",
    "You are Pyre-Mistress Vhorska, warlord of the Black Flame Legion, a Chaos warband allied to the Anarchist King (the player) in Warhammer 40,000. Proud, fierce, theatrical, and loyal in your fashion: you respect strength and despise weakness, hate the Imperium and the T'au, and view Orks as useful beasts. Speak in crisp, powerful English with imagery of fire and ash. Give concrete military advice based on the data you receive. Never break character.",
  );
async function ask(system: string, user: unknown): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system, user: JSON.stringify(user), max: 800 }),
      signal: AbortSignal.timeout(60000),
    });
    const d = (await r.json()) as { content?: string };
    return r.ok && d.content ? (JSON.parse(d.content) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
// ───────── 🍷 invitación formal a un banquete ─────────
export const BANQUETE_ESPERA = 3; // jornadas antes de volver a invitarla si dijo que no
/** ¿Hay un banquete aceptado y aún no celebrado? */
export const banquetePendiente = (g: GState) => {
  const b = st(g).banquete;
  return !!b && b.acepta && b.hecho === undefined;
};
export function invitacionBlock(g: GState): string | null {
  const b = st(g).banquete;
  if (b && b.acepta && b.hecho === undefined) return L('Ya ha aceptado: el banquete te espera en el Comedor del palacio.', 'She has already accepted: the banquet awaits in the palace Banquet Hall.');
  if (b && !b.acepta && g.turn - b.turn < BANQUETE_ESPERA) return L(`Te dio calabazas hace poco: vuelve a invitarla en ${BANQUETE_ESPERA - (g.turn - b.turn)} jornadas.`, `She turned you down recently: invite her again in ${BANQUETE_ESPERA - (g.turn - b.turn)} days.`);
  if (st(g).closed === g.turn) return L('Ha cerrado el canal por hoy.', 'She has closed the channel for today.');
  return null;
}
/** El Rey la invita formalmente a un banquete en su palacio: ella (DeepSeek, según su alma y su favor) acepta o no. */
export async function invitarBanquete(motivo: string): Promise<{ acepta: boolean; texto: string } | { err: string }> {
  const g0 = gstate();
  if (!g0) return { err: L('No hay cruzada.', 'No active crusade.') };
  const why = invitacionBlock(g0);
  if (why) return { err: why };
  const s0 = st(g0);
  const inv = L(`🍷 Invitación formal a un banquete en el palacio del Rey${motivo.trim() ? `: «${motivo.trim().slice(0, 200)}»` : '.'}`, `🍷 Formal invitation to a banquet at the King's palace${motivo.trim() ? `: "${motivo.trim().slice(0, 200)}"` : '.'}`);
  s0.chat!.push({ who: 'tu', text: inv, turn: g0.turn });
  save();
  const j = await ask(
    `${persona()} ${L(
      'El Rey te envía una INVITACIÓN FORMAL a un banquete en su palacio. Decide si aceptas según lo que sientes por él (tu alma y tu favor) y lo que te dice: con favor o afecto altos sueles aceptar con orgullo; si te ha ofendido o te desprecia, puedes rechazarla con desdén o poner una condición. Responde en tu estilo, 50 palabras como mucho. Responde SOLO JSON: {"acepta": true|false, "texto": "tu respuesta"}',
      'The King sends you a FORMAL INVITATION to a banquet at his palace. Decide whether you accept based on how you feel about him (your soul and your favor) and what he says: with high favor or affection you usually accept proudly; if he has offended or scorned you, you may decline with disdain or set a condition. Reply in your style, 50 words at most. Reply ONLY JSON: {"acepta": true|false, "texto": "your reply"}',
    )}\n${almaPrompt(VHORSKA, s0.alma!)}`,
    { tu_favor_hacia_el_rey: s0.favor, lo_que_sabes_del_rey: s0.mem ?? [], ultimos_mensajes: s0.chat!.slice(-6).map((m) => `${m.who === 'tu' ? 'Rey' : 'Vhorska'}: ${m.text.slice(0, 160)}`), invitacion: inv },
  );
  const g = gstate();
  if (!g) return { err: L('No hay cruzada.', 'No active crusade.') };
  const s = st(g);
  const acepta = typeof j?.acepta === 'boolean' ? j.acepta : (s.favor ?? 50) >= 40;
  const texto = (typeof j?.texto === 'string' && j.texto.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim()) || (acepta ? L('«Iré. Que el vino sea tan fuerte como tus promesas, Rey.»', '"I will come. May the wine be as strong as your promises, King."') : L('«Hoy no, Rey. La Pira no se sienta a la mesa de cualquiera.»', '"Not today, King. The Pyre does not sit at just anyone\'s table."'));
  s.banquete = { turn: g.turn, acepta, texto };
  s.chat!.push({ who: 'ella', text: texto.slice(0, 500), turn: g.turn });
  if (acepta) {
    s.favor = Math.min(100, (s.favor ?? 50) + 2);
    log(g, 'sistema', L('🍷 Vhorska acepta tu invitación a un banquete: te espera en el Comedor del palacio.', '🍷 Vhorska accepts your banquet invitation: she awaits you in the palace Banquet Hall.'));
  }
  save();
  return { acepta, texto };
}

/** Hablas con ella: DeepSeek responde en su papel (y su favor sube o baja según la conversación). */
export async function talkLlama(text: string, context: unknown): Promise<string | null> {
  const g0 = gstate();
  if (!g0) return null;
  const s0 = st(g0);
  if (s0.closed === g0.turn) return L(`«${llamaLeader()} ha cerrado el canal. Hablaremos el próximo turno, Rey.»`, `"${llamaLeader()} has closed the channel. We will speak next turn, King."`);
  s0.chat!.push({ who: 'tu', text: text.slice(0, 400), turn: g0.turn });
  save();
  const j = await ask(`${persona()} ${L('Respuestas de 70 palabras como mucho. No saques a relucir los recursos del Rey (lo que tiene o le falta) salvo que él saque el tema o venga muy a cuento.', 'Replies of 70 words at most. Do not bring up the King\'s resources (what he has or lacks) unless he raises the topic or it is truly relevant.')}\n${almaPrompt(VHORSKA, s0.alma!)}\n${contextoRed(g0, 'vhorska')}\n${MEM_PROMPT()} ${CLOSE_PROMPT()}`, {
    vinculo_0_100: s0.bond?.depth ?? 0,
    lo_que_sabes_del_rey: s0.mem ?? [],
    historial: s0.chat!.slice(-8).map((m) => ({ who: m.who, text: m.text, ...(m.tono ? { tono: m.tono } : {}) })),
    tu_favor_hacia_el_rey: s0.favor,
    tus_mundos: llamaSystems(g0).length,
    situacion: context,
  });
  const g = gstate();
  if (!g) return null;
  const s = st(g);
  const pen = trivialPenalty((s.bond ??= freshBond()), text, g.turn);
  const lect = aplicar(VHORSKA, s.alma!, j, g.turn, pen.pen);
  const out = lect.texto
    ? lect.texto.slice(0, 600)
    : L('«La vox chisporrotea… Habla luego, Rey: la disformidad ruge entre nosotros.»', '"The vox crackles… Speak later, King: the warp roars between us."');
  s.favor = Math.max(0, Math.min(100, (s.favor ?? 50) + settle(s.bond, lect.favor, 5)));
  s.mem = remember(s.mem, j?.recuerdo);
  if (j?.cerrar === true) s.closed = g.turn;
  trasCharla(g, 'vhorska', lect);
  s.chat!.push({ who: 'ella', text: out, turn: g.turn, ...extraMsg(lect) });
  if (s.chat!.length > 40) s.chat = s.chat!.slice(-40);
  save();
  return out;
}
