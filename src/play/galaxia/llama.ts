// 🔥 LA LEGIÓN DE LA LLAMA NEGRA: imperio del Caos aliado desde el primer turno. Ocupa un puñado de sistemas cerca
// de Roca Negra, comparte visión contigo, te manda tributo de guerra y crece despacio a costa de los sistemas libres.
// Su azar es propio (semilla + turno): no toca el de las batallas.
import { galaxy, log, ownerOf, type GState, type GRes } from './estado';
import { other } from './gen';
import { ECO } from './escala';

export const LLAMA_NAME = 'La Legión de la Llama Negra';
export const LLAMA_LEADER = 'Señora de la Pira Vhorska';
interface LlamaState {
  gifts: number; // tributos enviados
  grown: number;
}
const st = (g: GState) => ((g as GState & { llama?: LlamaState }).llama ??= { gifts: 0, grown: 0 });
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
    const n = Math.round((4 + mine.length) * (k === 'materia' ? 0.5 : 1) * ECO);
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
  return notes;
}
export const llamaSnapshot = (g: GState) => ({ nombre: LLAMA_NAME, lider: LLAMA_LEADER, relacion: 'alianza eterna', sistemas: llamaSystems(g).length, tributos: st(g).gifts });
