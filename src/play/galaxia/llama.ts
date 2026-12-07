// 🔥 LA LEGIÓN DE LA LLAMA NEGRA: imperio del Caos aliado desde el primer turno. Ocupa un puñado de sistemas cerca
// de Roca Negra, comparte visión contigo, te manda tributo de guerra y crece despacio a costa de los sistemas libres.
// Su azar es propio (semilla + turno): no toca el de las batallas.
import { CLOSE_PROMPT, freshBond, MEM_PROMPT, remember, settle, trivialPenalty, type Bond } from './vinculos';
import { galaxy, gstate, log, ownerOf, save, type GState, type GRes } from './estado';
import { other } from './gen';
import { ECO } from './escala';

export const LLAMA_NAME = 'La Legión de la Llama Negra';
export const LLAMA_LEADER = 'Señora de la Pira Vhorska';
export interface LlamaMsg {
  who: 'tu' | 'ella';
  text: string;
  turn: number;
}
interface LlamaState {
  gifts: number; // tributos enviados
  grown: number;
  favor?: number; // 0–100: cuanto más favor, mayores tributos y más ayuda
  chat?: LlamaMsg[];
  bond?: Bond;
  mem?: string[];
  closed?: number; // turno en que cortó la charla
  aid?: number; // último turno en que pediste ayuda
  fleets?: AllyFleet[]; // sus flotas en el mapa (comparte visión contigo)
}
export const st = (g: GState) => {
  const s = ((g as GState & { llama?: LlamaState }).llama ??= { gifts: 0, grown: 0 });
  s.favor ??= 50;
  s.chat ??= [];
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
    notes.push(`🔥 ${LLAMA_NAME} te envía tributo de guerra: +${n.toLocaleString('es-ES')} de ${k}.`);
    log(g, 'sistema', `🔥 Tributo de la Llama Negra: ${n} de ${k}.`);
  }
  if (g.turn > 3 && rnd(g, 13) < 0.12) {
    const gal = galaxy(g);
    const edge = mine.flatMap((x) => gal.adj[x.id].filter((l) => l.kind !== 'salto').map((l) => other(l, x.id))).filter((id) => ownerOf(g, id) === 'libre' && gal.byId[id].region !== 'anarquia');
    if (edge.length) {
      const id = [...new Set(edge)].sort()[Math.floor(rnd(g, 17) * new Set(edge).size)];
      g.owner[id] = 'llama';
      s.grown++;
      notes.push(`🔥 La Llama Negra prende en ${gal.byId[id].name}: un sistema más para el Caos.`);
    }
  }
  moveAllyFleets(g);
  return notes;
}

// ───────── sus flotas: armadas, tropas, ciencia, convoyes de tributo y construcción ─────────
export type AllyKind = 'armada' | 'tropas' | 'cientifica' | 'convoy' | 'construccion';
export const ALLY_KIND: Record<AllyKind, { name: string; sign: string; text: string }> = {
  armada: { name: 'Armada de la Pira', sign: '⚔', text: 'Patrulla sus fronteras y las tuyas.' },
  tropas: { name: 'Transportes de la Pira', sign: '🪖', text: 'Tropas de asalto que siguen a sus armadas.' },
  cientifica: { name: 'Nave vidente', sign: '🔭', text: 'Explora los sistemas vecinos.' },
  convoy: { name: 'Convoy de tributo', sign: '📦', text: 'Lleva el tributo de guerra entre sus mundos y Roca Negra.' },
  construccion: { name: 'Forja ambulante', sign: '🔧', text: 'Levanta altares y fortines en sus mundos.' },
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
function moveAllyFleets(g: GState) {
  const gal = galaxy(g);
  const mine = llamaSystems(g).map((x) => x.id);
  if (!mine.length) return;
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
      else if (f.kind === 'convoy') f.to = f.at === gal.home ? pick(mine, 130 + i) : gal.home;
      else f.to = pick(mine, 140 + i);
      if (f.kind === 'construccion' || f.kind === 'convoy') f.wait = f.kind === 'construccion' ? 3 : 1;
    }
    if (f.to) f.at = stepTo(g, f.at, f.to);
  });
}
export const allyFleetsAt = (g: GState, sys: string) => allyFleets(g).filter((f) => f.at === sys);
export const llamaSnapshot = (g: GState) => {
  const chat = st(g).chat ?? [];
  const mine = chat.filter((m) => m.who === 'tu');
  return {
    nombre: LLAMA_NAME,
    lider: LLAMA_LEADER,
    relacion: 'alianza eterna',
    sistemas: llamaSystems(g).length,
    tributos: st(g).gifts,
    favor: st(g).favor,
    // lo que el Rey ha hablado con Vhorska (para que nadie le diga que no lo ha hecho)
    charla_con_el_rey: mine.length
      ? { mensajes_del_rey: mine.length, ultima_vez_turno: mine[mine.length - 1].turn, ultimos: chat.slice(-4).map((m) => `${m.who === 'tu' ? 'Rey' : 'Vhorska'}: ${m.text.slice(0, 140)}`) }
      : 'aún no han hablado',
    flotas: allyFleets(g).map((f) => `${ALLY_KIND[f.kind].name} en ${galaxy(g).byId[f.at].name}`),
  };
};

// ───────── el canal del Comunicador ─────────
export const GIFT_GOLD = 10 * ECO;
export const AID_COOLDOWN = 8;
export const talkedToLlama = (g: GState) => (st(g).chat ?? []).some((m) => m.who === 'tu');
export function giftBlock(g: GState): string | null {
  return (g.res.oro ?? 0) < GIFT_GOLD ? `Necesitas ${GIFT_GOLD.toLocaleString('es-ES')} de oro.` : (st(g).favor ?? 0) >= 100 ? 'Su favor ya arde al máximo.' : null;
}
/** Un regalo de oro a la Señora de la Pira: +10 de favor (tributos más generosos). */
export function giftLlama(): string | null {
  const g = gstate();
  if (!g) return 'No hay cruzada.';
  const why = giftBlock(g);
  if (why) return why;
  g.res.oro -= GIFT_GOLD;
  const s = st(g);
  s.favor = Math.min(100, (s.favor ?? 50) + 10);
  s.chat!.push({ who: 'ella', text: '«Oro. Arderá bien en mis piras. La Llama recuerda a quien la alimenta.»', turn: g.turn });
  save();
  return null;
}
export function aidBlock(g: GState): string | null {
  const s = st(g);
  if (s.aid !== undefined && g.turn - s.aid < AID_COOLDOWN) return `Ya te ayudó hace poco: vuelve a pedir en ${AID_COOLDOWN - (g.turn - s.aid)} turnos.`;
  if ((s.favor ?? 0) < 40) return 'Su favor es demasiado tibio (necesita 40): regálale oro primero.';
  if (!llamaSystems(g).length) return 'La Legión ya no tiene mundos de donde sacar nada.';
  return null;
}
/** Pide suministros de guerra a la aliada (cuesta favor). */
export function askAid(): { err?: string; got?: string } {
  const g = gstate();
  if (!g) return { err: 'No hay cruzada.' };
  const why = aidBlock(g);
  if (why) return { err: why };
  const s = st(g);
  const n = (3 + llamaSystems(g).length) * ECO;
  g.res.armas = (g.res.armas ?? 0) + n;
  g.res.explosivos = (g.res.explosivos ?? 0) + Math.round(n / 2);
  s.favor = Math.max(0, (s.favor ?? 50) - 15);
  s.aid = g.turn;
  const got = `${n.toLocaleString('es-ES')} de armas y ${Math.round(n / 2).toLocaleString('es-ES')} de explosivos`;
  s.chat!.push({ who: 'ella', text: `«Toma ${got}. No me hagas lamentarlo, Rey.»`, turn: g.turn });
  log(g, 'sistema', `🔥 La Llama Negra envía ayuda: ${got}.`);
  save();
  return { got };
}
const PERSONA =
  "Eres la Señora de la Pira Vhorska, señora de la guerra de la Legión de la Llama Negra, una banda del Caos aliada del Rey Anarquista (el jugador) en Warhammer 40.000. Orgullosa, ardiente, teatral y leal a su manera: respetas la fuerza y desprecias la debilidad, odias al Imperio y a los t'au, y ves a los orkos como bestias útiles. Hablas en español de España, con frases cortas y poderosas, imágenes de fuego y ceniza. Das consejos militares concretos basándote en los datos que recibes. Nunca rompes el personaje.";
async function ask(system: string, user: unknown): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system, user: JSON.stringify(user), max: 500 }),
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
  if (s0.closed === g0.turn) return `«${LLAMA_LEADER} ha cerrado el canal. Hablaremos el próximo turno, Rey.»`;
  s0.chat!.push({ who: 'tu', text: text.slice(0, 400), turn: g0.turn });
  save();
  const j = await ask(
    `${PERSONA} Responde SOLO con JSON: {"texto": "tu respuesta (máximo 70 palabras)", "favor": número entre -5 y 5 según te haya agradado o molestado (las trivialidades y la insistencia te aburren), "recuerdo": "", "cerrar": false}. ${MEM_PROMPT} ${CLOSE_PROMPT}`,
    { vinculo_0_100: s0.bond?.depth ?? 0, lo_que_sabes_del_rey: s0.mem ?? [], historial: s0.chat!.slice(-8), tu_favor_hacia_el_rey: s0.favor, tus_mundos: llamaSystems(g0).length, situacion: context },
  );
  const g = gstate();
  if (!g) return null;
  const s = st(g);
  const out = j?.texto ? String(j.texto).slice(0, 600) : '«La vox chisporrotea… Habla luego, Rey: la disformidad ruge entre nosotros.»';
  const pen = trivialPenalty((s.bond ??= freshBond()), text, g.turn);
  s.favor = Math.max(0, Math.min(100, (s.favor ?? 50) + settle(s.bond, (Number(j?.favor) || 0) + pen.pen, 5)));
  s.mem = remember(s.mem, j?.recuerdo);
  if (j?.cerrar === true) s.closed = g.turn;
  s.chat!.push({ who: 'ella', text: out, turn: g.turn });
  if (s.chat!.length > 40) s.chat = s.chat!.slice(-40);
  save();
  return out;
}
