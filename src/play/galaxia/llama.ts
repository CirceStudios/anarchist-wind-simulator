// 🔥 LA LEGIÓN DE LA LLAMA NEGRA: imperio del Caos aliado desde el primer turno. Ocupa un puñado de sistemas cerca
// de Roca Negra, comparte visión contigo, te manda tributo de guerra y crece despacio a costa de los sistemas libres.
// Su azar es propio (semilla + turno): no toca el de las batallas.
import { travel } from './influencia';
import { getLang, L } from '../../i18n';
import { CLOSE_PROMPT, freshBond, MEM_PROMPT, remember, settle, trivialPenalty, type Bond } from './vinculos';
import { galaxy, GRES_INFO, gstate, log, ownerOf, save, type GState, type GRes } from './estado';
import { other } from './gen';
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

// ───────── 🔥 Consejo de la Pira: Vhorska decide con DeepSeek de una lista cerrada ─────────
export const GROW_EVERY = 6; // como mucho reclama un sistema cada 6 turnos (~40 en una partida de 250)
export const LLAMA_ACTS = 2;
export interface LlamaAct {
  id: string;
  text: string;
}
const nbrs = (g: GState, id: string) => galaxy(g).adj[id].filter((l) => l.kind !== 'salto').map((l) => other(l, id));
/** Lo que puede hacer este turno (todo legal): reclamar, purgar nidos, proteger al Rey, reforzar, tributo extra. */
export function llamaMenu(g: GState): LlamaAct[] {
  const s = st(g);
  const gal = galaxy(g);
  const mine = llamaSystems(g).map((x) => x.id);
  const edge = [...new Set(mine.flatMap((id) => nbrs(g, id)))].filter((id) => ownerOf(g, id) === 'libre' && gal.byId[id].region !== 'anarquia').sort();
  const out: LlamaAct[] = [];
  const canGrow = g.turn - (s.lastGrow ?? -99) >= GROW_EVERY;
  for (const id of edge) {
    const gar = g.garrison[id] ?? gal.byId[id].garrison ?? 0;
    if (gar > 0) out.push({ id: `purgar:${id}`, text: L(`lanzar la armada contra el nido pirata de ${gal.byId[id].name} (guarnición ${gar})`, `send the armada against the pirate nest at ${gal.byId[id].name} (garrison ${gar})`) });
    else if (canGrow) out.push({ id: `reclamar:${id}`, text: L(`reclamar ${gal.byId[id].name} para la Llama`, `claim ${gal.byId[id].name} for the Flame`) });
  }
  // proteger los sistemas del Rey que lindan con los suyos y tienen enemigos cerca
  const kingNear = [...new Set(mine.flatMap((id) => nbrs(g, id)))].filter((id) => ownerOf(g, id) === 'anarquia');
  for (const id of kingNear.slice(0, 3)) out.push({ id: `proteger:${id}`, text: L(`mandar una armada a guardar ${gal.byId[id].name}, del Rey`, `send an armada to guard the King's ${gal.byId[id].name}`) });
  const weak = allyFleets(g).filter((f) => f.kind === 'armada' && f.n < 6);
  if (weak.length) out.push({ id: 'reforzar', text: L('botar una nave más para su armada más débil', 'launch one more ship for her weakest armada') });
  if ((s.favor ?? 50) >= 60 && g.turn % 5 !== 0) out.push({ id: 'tributo', text: L('mandar al Rey un tributo extra (le aprecia)', 'send the King an extra tribute (she favors him)') });
  return out;
}
/** Sin DeepSeek: reclama si puede, si no purga un nido, si no refuerza. */
export function llamaFallback(g: GState, menu: LlamaAct[]): string[] {
  const pick = (p: string) => menu.filter((a) => a.id.startsWith(p));
  const grow = pick('reclamar:');
  const out: string[] = [];
  if (grow.length) out.push(grow[Math.floor(rnd(g, 17) * grow.length)].id);
  else if (pick('purgar:').length && rnd(g, 19) < 0.5) out.push(pick('purgar:')[0].id);
  if (pick('reforzar').length && rnd(g, 23) < 0.3) out.push('reforzar');
  return out.slice(0, LLAMA_ACTS);
}
function applyLlama(g: GState, id: string): string | null {
  const s = st(g);
  const gal = galaxy(g);
  const [k, t] = id.split(':');
  if (!llamaMenu(g).some((a) => a.id === id)) return null; // ya no es legal (cambió algo en el turno)
  if (k === 'reclamar') {
    g.owner[t] = 'llama';
    s.grown++;
    s.lastGrow = g.turn;
    log(g, 'sistema', L(`🔥 La Llama Negra reclama ${gal.byId[t].name}.`, `🔥 The Black Flame claims ${gal.byId[t].name}.`));
    return L(`🔥 La Llama Negra prende en ${gal.byId[t].name}: un sistema más para el Caos.`, `🔥 The Black Flame ignites on ${gal.byId[t].name}: another system for Chaos.`);
  }
  if (k === 'purgar') {
    const gar = g.garrison[t] ?? gal.byId[t].garrison ?? 0;
    const hit = 1 + (rnd(g, 29) < 0.5 ? 1 : 0);
    g.garrison[t] = Math.max(0, gar - hit);
    const arm = allyFleets(g).find((f) => f.kind === 'armada');
    if (arm) arm.to = t;
    return g.garrison[t]
      ? L(`🔥 La armada de la Pira castiga el nido pirata de ${gal.byId[t].name}: guarnición ${gar} → ${g.garrison[t]}.`, `🔥 The Pyre armada punishes the pirate nest at ${gal.byId[t].name}: garrison ${gar} → ${g.garrison[t]}.`)
      : L(`🔥 La armada de la Pira arrasa el nido pirata de ${gal.byId[t].name}: queda libre.`, `🔥 The Pyre armada razes the pirate nest at ${gal.byId[t].name}: it is now free.`);
  }
  if (k === 'proteger') {
    const arm = allyFleets(g).filter((f) => f.kind === 'armada').sort((a, b) => a.id.localeCompare(b.id))[0];
    if (arm) ((arm.to = t), (arm.wait = 0));
    return L(`🔥 Una armada de la Pira zarpa a guardar ${gal.byId[t].name}.`, `🔥 A Pyre armada sails to guard ${gal.byId[t].name}.`);
  }
  if (k === 'reforzar') {
    const w = allyFleets(g).filter((f) => f.kind === 'armada').sort((a, b) => a.n - b.n)[0];
    if (w) w.n += 1;
    return null;
  }
  if (k === 'tributo') {
    const n = Math.round(3 * ECO);
    g.res.ceramita = (g.res.ceramita ?? 0) + n;
    return L(`🔥 Vhorska te manda un tributo extra: +${n} de ceramita.`, `🔥 Vhorska sends an extra tribute: +${n} ceramite.`);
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
      `Ahora no hablas con el Rey: presides el CONSEJO DE LA PIRA y gobiernas tu Legión. Elige de 0 a ${LLAMA_ACTS} acciones de la lista (por su id) como lo haría Vhorska: ambiciosa, crecer a costa de los sistemas libres, quemar nidos piratas y cuidar a su aliado según el favor que le tenga. Da tu orden del día: una frase, en tu estilo, en español, sin nombres de personas reales. Responde SOLO con JSON: {"acciones":["id", ...],"orden_del_dia":"..."}`,
      `You are not speaking with the King now: you preside over the PYRE COUNCIL and rule your Legion. Choose 0 to ${LLAMA_ACTS} actions from the list (by id) as Vhorska would: ambitious, growing at the expense of free systems, burning pirate nests, and caring for her ally according to her favor. Give your order of the day: one sentence, in your style, in English, no real people's names. Respond ONLY with JSON: {"acciones":["id", ...],"orden_del_dia":"..."}`,
    )}`,
    { tu_legion: llamaSnapshot(g0), turno: g0.turn, acciones_legales: menu },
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
    if (have >= WANT[k](mine.length)) continue;
    const at = mine[Math.floor(rnd(g, 150 + have) * mine.length) % mine.length].id;
    fleets.push({ id: `ll${fleets.length}`, kind: k, at, n: k === 'armada' ? 3 : k === 'tropas' ? 2 : 1 });
    notes.push(L(`🔥 La Llama Negra bota ${ALLY_KIND[k].name.toLowerCase()} en ${galaxy(g).byId[at].name}.`, `🔥 The Black Flame launches a ${ALLY_KIND[k].name.toLowerCase()} at ${galaxy(g).byId[at].name}.`));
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
    if (f.kind === 'convoy' && f.at === gal.home && was !== gal.home)
      notes.push(L('🔥 Un convoy de la Llama Negra atraca en Roca Negra.', '🔥 A Black Flame convoy docks at Black Rock.'));
  });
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
    flotas: allyFleets(g).map((f) => `${ALLY_KIND[f.kind].name} ${L('en', 'in')} ${galaxy(g).byId[f.at].name}`),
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
