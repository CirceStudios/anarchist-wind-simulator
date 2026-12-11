// 📖 EL CUENTO DEL REY: el estado de la jornada en palacio.
// · Cada jornada amanece (una vez por turno): se cuenta quién te espera, quién llega y quién se va.
// · La mesa de mando no se abre hasta haber parlamentado con alguien esa jornada.
// · Los personajes van y vienen al palacio si se les invita y si quieren venir (su alma decide), y algunos,
//   si te tienen ganas, se presentan por su cuenta. Mientras están en palacio, se les puede sentar a la mesa.
// · El cuaderno del Rey guarda lo que ha pasado en cada jornada.
import { L } from '../../i18n';
import { slot, QUIENES, type Quien } from '../alma/red';
import { CRONISTA, nombreDe, quienEs } from './becquer';
import { dip, RIVALS, type Rival } from './diplomacia';
import { enFound } from './enclave';
import { save, type GState } from './estado';

export interface Huesped {
  q: Quien;
  desde: number; // jornada en que llega
  hasta: number; // última jornada en palacio
  por: 'invitado' | 'propia';
}
export interface Invitacion {
  q: Quien;
  turn: number;
  acepta: boolean;
  texto: string;
}
export interface CuentoSt {
  prologo?: number; // turno en que se jugó el prólogo
  rasgo?: string; // el primer rasgo del reinado
  palabras?: string; // lo que dijo el Rey a la Asamblea
  hablado?: number; // última jornada en que el Rey parlamentó con alguien
  alba?: { turn: number; lineas: string[]; visto?: boolean }; // el amanecer de la jornada (se cuenta una vez)
  huespedes?: Huesped[];
  invitaciones?: Invitacion[];
  cuaderno?: { turn: number; text: string }[];
}
export const cuento = (g: GState) => ((g as GState & { cuento?: CuentoSt }).cuento ??= {});

/** Viven en palacio: no se les invita, ya están. */
export const RESIDENTES: Quien[] = ['circe', 'cogitadora'];
/** Retrato (public/retratos) de cada personaje. */
export const CARA: Partial<Record<Quien, string>> = { vhorska: 'llama' };
export const caraDe = (q: Quien) => CARA[q] ?? q;

export function apunta(g: GState, text: string) {
  const c = cuento(g);
  if (c.cuaderno?.some((x) => x.turn === g.turn && x.text === text)) return;
  c.cuaderno = [...(c.cuaderno ?? []), { turn: g.turn, text }].slice(-200);
}

// ───────── parlamentar ─────────
export const parlamentado = (g: GState) => cuento(g).hablado === g.turn;
export function marcaHablado(g: GState, donde: string) {
  const c = cuento(g);
  c.hablado = g.turn;
  apunta(g, L(`Parlamentó en ${donde}.`, `Parleyed in ${donde}.`));
  save();
}

// ───────── huéspedes ─────────
/** ¿Se le puede escribir? (contacto con los caudillos, el enclave encontrado) */
export function alcanzable(g: GState, q: Quien): boolean {
  if (RESIDENTES.includes(q)) return false;
  if ((RIVALS as string[]).includes(q)) return dip(g).rel[q as Rival].contact;
  if (q === 'morvax') return enFound(g);
  return true;
}
/** Las ganas que tiene de venir a palacio (0..100), según su alma y el trato con el Rey. */
export function ganas(g: GState, q: Quien): number {
  const m = slot(g, q).alma.m;
  let s = (m.confianza + m.afecto + m.respeto + m.comodidad) / 4 - m.irritacion * 0.4 + 10;
  if ((RIVALS as string[]).includes(q)) s += { guerra: -20, tregua: -5, comercio: 5, alianza: 15 }[dip(g).rel[q as Rival].treaty];
  return Math.round(Math.max(0, Math.min(100, s)));
}
export const presentes = (g: GState): Huesped[] => (cuento(g).huespedes ?? []).filter((h) => h.desde <= g.turn && h.hasta >= g.turn);
export const enPalacio = (g: GState, q: Quien) => RESIDENTES.includes(q) || presentes(g).some((h) => h.q === q);
export const enCamino = (g: GState, q: Quien) => (cuento(g).huespedes ?? []).some((h) => h.q === q && h.desde > g.turn);
export const invitadoHoy = (g: GState, q: Quien) => (cuento(g).invitaciones ?? []).some((i) => i.q === q && i.turn === g.turn);
/** Quiénes pueden sentarse a la mesa en una sala: los que viven aquí y los huéspedes. */
export const sentables = (g: GState): Quien[] => QUIENES.filter((q) => enPalacio(g, q));

/** El Rey invita: el personaje decide si viene (sus ganas) y contesta con su voz. Llega la jornada siguiente. */
export async function invitar(g: GState, q: Quien, nota: string): Promise<Invitacion> {
  const quiere = ganas(g, q);
  const acepta = quiere >= 40 || (quiere >= 25 && nota.trim().length > 20); // una buena carta ayuda a los dudosos
  const nombre = nombreDe(g, q);
  let texto = '';
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system: L(
          `Eres ${quienEs(g, q)} Universo de Warhammer 40.000. El Rey Anarquista te invita a su palacio de Roca Negra, donde viven él, su hija Circe y ${CRONISTA()}. Has decidido que ${acepta ? 'SÍ irás (llegas mañana)' : 'NO irás, por ahora'}. Contesta a la invitación con tu voz, en primera persona, en 30 a 80 palabras, como una carta o un mensaje de vox, con tu carácter. Responde SOLO JSON: {"texto": "…"}`,
          `You are ${quienEs(g, q)} Warhammer 40,000 universe. The Anarchist King invites you to his palace on Black Rock, home to him, his daughter Circe and ${CRONISTA()}. You have decided you ${acepta ? 'WILL come (arriving tomorrow)' : 'will NOT come, for now'}. Answer the invitation in your own voice, first person, 30 to 80 words, as a letter or vox message, in character. Reply ONLY JSON: {"texto": "…"}`,
        ),
        user: JSON.stringify({ invitacion_del_rey: nota.slice(0, 500) || L('(una invitación sin más)', '(a plain invitation)') }),
        max: 300,
      }),
      signal: AbortSignal.timeout(30000),
    });
    const d = (await r.json()) as { content?: string };
    if (r.ok && d.content) texto = String((JSON.parse(d.content) as { texto?: unknown }).texto ?? '').trim();
  } catch {
    /* sin red: contesta el protocolo */
  }
  if (!texto) texto = acepta ? L(`${nombre} acepta la invitación. Llegará mañana.`, `${nombre} accepts the invitation. Arriving tomorrow.`) : L(`${nombre} declina la invitación, por ahora.`, `${nombre} declines the invitation, for now.`);
  const c = cuento(g);
  const inv: Invitacion = { q, turn: g.turn, acepta, texto };
  c.invitaciones = [...(c.invitaciones ?? []), inv].slice(-60);
  if (acepta) c.huespedes = [...(c.huespedes ?? []).filter((h) => h.q !== q || h.hasta < g.turn), { q, desde: g.turn + 1, hasta: g.turn + 3, por: 'invitado' }];
  apunta(g, acepta ? L(`Invitó a ${nombre} a palacio: acepta.`, `Invited ${nombre} to the palace: accepted.`) : L(`Invitó a ${nombre} a palacio: declina.`, `Invited ${nombre} to the palace: declined.`));
  save();
  return inv;
}

/** Despide a un huésped (se va al día siguiente). */
export function despedir(g: GState, q: Quien) {
  const h = presentes(g).find((x) => x.q === q);
  if (!h) return;
  h.hasta = g.turn;
  apunta(g, L(`Despidió a ${nombreDe(g, q)}.`, `Bade farewell to ${nombreDe(g, q)}.`));
  save();
}

/** Un número fijo por jornada y personaje (no toca el RNG de la partida). */
const dado = (turn: number, q: string) => {
  let h = turn * 2654435761;
  for (const ch of q) h = Math.imul(h ^ ch.charCodeAt(0), 2246822519);
  return ((h >>> 0) % 1000) / 10;
};

/** El amanecer de la jornada: llegadas, marchas y visitas por su cuenta. Se resuelve una sola vez por turno. */
export function amanecer(g: GState, quienEspera: string[], noche: string[]): string[] {
  const c = cuento(g);
  if (c.alba?.turn === g.turn) return c.alba.lineas;
  const t = g.turn;
  const hs = c.huespedes ?? [];
  const llegan = hs.filter((h) => h.desde === t);
  const se_van = hs.filter((h) => h.hasta === t - 1);
  // por su cuenta: quien te tiene muchas ganas y no ha venido en un tiempo
  const propios: Quien[] = [];
  for (const q of QUIENES) {
    if (!alcanzable(g, q) || enPalacio(g, q) || enCamino(g, q) || propios.length >= 1) continue;
    const ultima = Math.max(0, ...hs.filter((h) => h.q === q).map((h) => h.hasta));
    if (t - ultima < 8 || ganas(g, q) < 70) continue;
    if (dado(t, q) < 12) propios.push(q);
  }
  if (propios.length) c.huespedes = [...hs, ...propios.map((q) => ({ q, desde: t, hasta: t + 2, por: 'propia' as const }))];
  const n = (q: Quien) => nombreDe(g, q);
  const lineas: string[] = [];
  lineas.push(
    L(
      `Amanece la jornada ${t} sobre Roca Negra. El humo de las forjas sube recto, sin viento, y en el palacio ya hay quien espera al Rey.`,
      `Day ${t} dawns over Black Rock. The forge smoke rises straight, windless, and in the palace someone is already waiting for the King.`,
    ),
  );
  if (noche.length) lineas.push(L(`La noche dejó noticias: ${noche.slice(0, 4).join(' · ')}`, `The night left news: ${noche.slice(0, 4).join(' · ')}`));
  for (const h of llegan) lineas.push(L(`${n(h.q)} llega a palacio, invitado por el Rey; se quedará unos días.`, `${n(h.q)} arrives at the palace, the King’s guest; staying a few days.`));
  for (const q of propios) lineas.push(L(`${n(q)} se presenta en palacio sin que nadie lo haya llamado: quiere ver al Rey.`, `${n(q)} turns up at the palace uninvited: wants to see the King.`));
  for (const h of se_van) lineas.push(L(`${n(h.q)} se ha marchado con las primeras luces.`, `${n(h.q)} left at first light.`));
  if (quienEspera.length) lineas.push(L(`Esperan: ${quienEspera.join(' · ')}.`, `Waiting: ${quienEspera.join(' · ')}.`));
  lineas.push(L('La mesa de mando espera también, pero antes de mandar se parlamenta.', 'The command table waits too, but before commanding, one parleys.'));
  c.alba = { turn: t, lineas };
  for (const h of llegan) apunta(g, L(`Llegó ${n(h.q)}.`, `${n(h.q)} arrived.`));
  for (const q of propios) apunta(g, L(`${n(q)} vino por su cuenta.`, `${n(q)} came of their own accord.`));
  for (const h of se_van) apunta(g, L(`Se marchó ${n(h.q)}.`, `${n(h.q)} left.`));
  save();
  return lineas;
}
