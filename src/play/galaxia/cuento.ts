// 📖 EL CUENTO DEL REY: el estado de la jornada en palacio.
// · Cada jornada amanece (una vez por turno): se cuenta quién te espera, quién llega y quién se va.
// · La mesa de mando no se abre hasta haber parlamentado con alguien esa jornada.
// · Los personajes van y vienen al palacio si se les invita y si quieren venir (su alma decide), y algunos,
//   si te tienen ganas, se presentan por su cuenta. Mientras están en palacio, se les puede sentar a la mesa.
// · El cuaderno del Rey guarda lo que ha pasado en cada jornada.
import { L } from '../../i18n';
import { slot, QUIENES, type Quien } from '../alma/red';
import { askJson, bq, CRONISTA, hechos, nombreDe, OMNISCIENTE, quienEs } from './becquer';
import { consejo } from '../consejo';
import { ase } from './asesor';
import { st as llamaSt } from './llama';
import { en, enFound } from './enclave';
import { LEADER } from './diplomacia';
import { dip, RIVALS, type Rival } from './diplomacia';
import { galaxy, gstate as gstateOf, save, type GState } from './estado';
import { etaTurns, fl } from './flotas';
import { negotiateDemand, pol } from './politica';
import { cosechaTalento, ilustresEnSala } from './ciudadanos';
import { escuelaSt } from './escuela';
import { angulo, NOVELA } from './hilo';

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
  // NARR-01: las notas se guardan siempre en español e inglés (`en`); las antiguas solo tienen `text`, en el idioma en que se escribieron.
  cuaderno?: { turn: number; text: string; en?: string }[];
  acuerdos?: Acuerdos;
  noches?: { turn: number; text: string; visto?: boolean }[];
  fiestas?: { turn: number; text: string; visto?: boolean }[]; // 🎉 lo que el pueblo celebró esa jornada
  asambleas?: Intervencion[];
}
/** El Rey habla a la Asamblea (fase E). */
export type Reaccion = 'ovacion' | 'aplauso' | 'murmullo' | 'abucheo';
export interface Intervencion {
  turn: number;
  dice: string;
  texto: string;
  reaccion?: Reaccion; // 🔊 cómo suena la sala al oírle
  delta: number; // Respeto ganado o perdido (solo la primera de cada jornada cuenta)
}
export interface Acuerdo {
  t: string; // el acuerdo, promesa o encargo
  con: string; // con quién
  hecho?: boolean;
}
export interface Acuerdos {
  turn: number;
  n: number; // cuántas frases de charla se tuvieron en cuenta (si hay más, se vuelven a sacar)
  items: Acuerdo[];
}
export const cuento = (g: GState) => ((g as GState & { cuento?: CuentoSt }).cuento ??= {});

/** Viven en palacio: no se les invita, ya están. */
export const RESIDENTES: Quien[] = ['circe', 'cogitadora'];
/** Retrato (public/retratos) de cada personaje. */
export const CARA: Partial<Record<Quien, string>> = { vhorska: 'llama' };
export const caraDe = (q: Quien) => CARA[q] ?? q;

/** Una nota en los dos idiomas: el cuaderno se lee en el que esté activo al abrirlo, no en el que había al escribirla. */
export const bi = (es: string, en: string) => ({ es, en });
export const notaTexto = (x: { text: string; en?: string }) => L(x.text, x.en ?? x.text);

export function apunta(g: GState, nota: string | { es: string; en: string }) {
  const c = cuento(g);
  const text = typeof nota === 'string' ? nota : nota.es;
  const en = typeof nota === 'string' ? undefined : nota.en;
  if (c.cuaderno?.some((x) => x.turn === g.turn && x.text === text)) return;
  c.cuaderno = [...(c.cuaderno ?? []), en === undefined ? { turn: g.turn, text } : { turn: g.turn, text, en }].slice(-200);
}

// ───────── parlamentar ─────────
export const parlamentado = (g: GState) => cuento(g).hablado === g.turn;
export function marcaHablado(g: GState, donde: string) {
  const c = cuento(g);
  c.hablado = g.turn;
  apunta(g, bi(`Parlamentó en ${donde}.`, `Parleyed in ${donde}.`));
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
  apunta(g, acepta ? bi(`Invitó a ${nombre} a palacio: acepta.`, `Invited ${nombre} to the palace: accepted.`) : bi(`Invitó a ${nombre} a palacio: declina.`, `Invited ${nombre} to the palace: declined.`));
  save();
  return inv;
}

/** Despide a un huésped (se va al día siguiente). */
export function despedir(g: GState, q: Quien) {
  const h = presentes(g).find((x) => x.q === q);
  if (!h) return;
  h.hasta = g.turn;
  apunta(g, bi(`Despidió a ${nombreDe(g, q)}.`, `Bade farewell to ${nombreDe(g, q)}.`));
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
  // de la noche, solo lo que importa (la producción y los convoyes de cada turno no son noticia)
  noche = noche.filter((x) => !/produce|descarga|mano de obra|produces|unloads|workforce|botada|launched/i.test(x));
  if (noche.length) lineas.push(L(`La noche dejó noticias: ${noche.slice(0, 4).join(' · ')}`, `The night left news: ${noche.slice(0, 4).join(' · ')}`));
  for (const h of llegan) lineas.push(L(`${n(h.q)} llega a palacio, invitado por el Rey; se quedará unos días.`, `${n(h.q)} arrives at the palace, the King’s guest; staying a few days.`));
  for (const q of propios) lineas.push(L(`${n(q)} se presenta en palacio sin que nadie lo haya llamado: quiere ver al Rey.`, `${n(q)} turns up at the palace uninvited: wants to see the King.`));
  for (const h of se_van) lineas.push(L(`${n(h.q)} se ha marchado con las primeras luces.`, `${n(h.q)} left at first light.`));
  const talento = cosechaTalento(g); // 🏫 alguien destacó en una escuela
  if (talento) lineas.push(talento);
  if (quienEspera.length) lineas.push(L(`Esperan: ${quienEspera.join(' · ')}.`, `Waiting: ${quienEspera.join(' · ')}.`));
  lineas.push(L('La mesa de mando espera también, pero antes de mandar se parlamenta.', 'The command table waits too, but before commanding, one parleys.'));
  c.alba = { turn: t, lineas };
  for (const h of llegan) apunta(g, bi(`Llegó ${n(h.q)}.`, `${n(h.q)} arrived.`));
  for (const q of propios) apunta(g, bi(`${n(q)} vino por su cuenta.`, `${n(q)} came of their own accord.`));
  for (const h of se_van) apunta(g, bi(`Se marchó ${n(h.q)}.`, `${n(h.q)} left.`));
  save();
  return lineas;
}

// ───────── los acuerdos de la jornada ─────────
/** Todo lo que se habló en la jornada `t`, en frases «Quién: texto». */
export function charlasDe(g: GState, t: number): string[] {
  const out: string[] = [];
  const corta = (x: string) => x.replace(/\s+/g, ' ').slice(0, 420);
  const R = L('El Rey', 'The King');
  for (const m of consejo(g) as { who: string; text: string; turn: number }[]) if (m.turn === t) out.push(`${m.who === 'rey' ? R : 'Circe'}: ${corta(m.text)}`);
  for (const m of ase(g).chat) if (m.turn === t) out.push(`${m.who === 'rey' ? R : L('La Cogitadora', 'The Cogitator')}: ${corta(m.text)}`);
  for (const m of llamaSt(g).chat ?? []) if (m.turn === t) out.push(`${m.who === 'tu' ? R : 'Vhorska'}: ${corta(m.text)}`);
  for (const m of en(g).chat) if (m.turn === t) out.push(`${m.who === 'tu' ? R : 'Morvax'}: ${corta(m.text)}`);
  const d = dip(g);
  for (const f of RIVALS) {
    for (const m of d.rel[f].talk ?? []) if (m.turn === t) out.push(`${m.who === 'tu' ? R : LEADER[f].name}: ${corta(m.text)}`);
    for (const c of d.calls) if (c.fac === f) for (const m of c.msgs) if (m.turn === t) out.push(`${m.who === 'tu' ? R : LEADER[f].name} (${L('propuesta', 'proposal')}): ${corta(m.text)}`);
  }
  for (const x of cuento(g).asambleas ?? [])
    if (x.turn === t) out.push(`${R} (${L('a la Asamblea', 'to the Assembly')}): ${corta(x.dice)}`, `${L('La Asamblea', 'The Assembly')}: ${corta(x.texto)}`);
  const b = bq(g);
  for (const m of b.chat) if (m.turn === t) out.push(`${m.who === 'tu' ? R : Cap(CRONISTA())}: ${corta(m.text)}`);
  for (const e of b.escenas)
    if (e.turn === t)
      for (const p of e.parts) out.push(`${p.who === 'rey' ? R : `${L('Narración', 'Narration')} (${e.kind}, ${e.guests.map((q) => nombreDe(g, q)).join(', ')})`}: ${corta(p.text)}`);
  return out;
}
const Cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** Saca (con DeepSeek) los acuerdos, promesas y encargos de la jornada. Si no ha cambiado nada, devuelve los que había. */
export async function sacarAcuerdos(g: GState): Promise<Acuerdos | null> {
  const c = cuento(g);
  const t = g.turn;
  const lineas = charlasDe(g, t);
  if (c.acuerdos?.turn === t && c.acuerdos.n === lineas.length) return c.acuerdos;
  if (!lineas.length) return (c.acuerdos = { turn: t, n: 0, items: [] });
  const j = await askJson(
    L(
      'Eres el secretario del Rey Anarquista (Warhammer 40.000). Te dan lo que se habló hoy en palacio. Extrae los ACUERDOS: lo que el Rey decidió, prometió, ordenó o aceptó, y lo que le pidieron y él no rechazó. Nada de resúmenes de ambiente ni de coqueteos: solo lo que tiene que hacer o vigilar en la mesa de mando (el mapa: flotas, colonias, tratados, investigación, ataques, comercio). De 0 a 6 puntos, cada uno de 6 a 20 palabras, en imperativo o como compromiso. Responde SOLO JSON: {"acuerdos": [{"t": "…", "con": "con quién"}]}',
      'You are the Anarchist King’s secretary (Warhammer 40,000). You get what was said today in the palace. Extract the AGREEMENTS: what the King decided, promised, ordered or accepted, and what he was asked and did not refuse. No mood summaries or flirting: only what he must do or watch at the command table (the map: fleets, colonies, treaties, research, attacks, trade). 0 to 6 items, each 6 to 20 words, as an imperative or commitment. Reply ONLY JSON: {"acuerdos": [{"t": "…", "con": "with whom"}]}',
    ),
    { charlas: lineas.slice(-60).join('\n').slice(-7000) },
    700,
  );
  if (gstateOf() !== g || g.turn !== t) return null;
  if (c.acuerdos?.turn === t && c.acuerdos.n >= lineas.length) return c.acuerdos;
  const raw = Array.isArray(j?.acuerdos) ? (j!.acuerdos as { t?: unknown; con?: unknown }[]) : null;
  if (!raw) return c.acuerdos?.turn === t ? c.acuerdos : null;
  const viejos = c.acuerdos?.turn === t ? c.acuerdos.items : [];
  const items: Acuerdo[] = raw
    .map((x) => ({ t: String(x.t ?? '').trim().slice(0, 200), con: String(x.con ?? '').trim().slice(0, 60) }))
    .filter((x) => x.t)
    .slice(0, 6)
    .map((x) => ({ ...x, hecho: viejos.find((v) => v.t === x.t)?.hecho }));
  c.acuerdos = { turn: t, n: lineas.length, items };
  for (const a of items) apunta(g, `🤝 ${a.t}${a.con ? ` (${a.con})` : ''}`);
  save();
  return c.acuerdos;
}
export function marcaAcuerdo(g: GState, i: number) {
  const a = cuento(g).acuerdos?.items[i];
  if (!a) return;
  a.hecho = !a.hecho;
  save();
}

// ───────── el anochecer ─────────
/** Lo que el anochecer necesita de la jornada que acaba (se toma ANTES de pasar el turno). */
export function jornadaQueAcaba(g: GState) {
  const c = cuento(g);
  const t = g.turn;
  return {
    turn: t,
    cuaderno: (c.cuaderno ?? []).filter((x) => x.turn === t).map(notaTexto),
    acuerdos: c.acuerdos?.turn === t ? c.acuerdos.items.map((a) => `${a.hecho ? '✓' : '·'} ${a.t}`) : [],
    charlas: charlasDe(g, t).slice(-12),
    hechos: hechos(g, t, 12),
    huespedes: presentes(g).map((h) => nombreDe(g, h.q)),
    rasgo: c.rasgo,
    // 🧵 cómo empezaron y acabaron las últimas noches, y desde dónde se mira esta: para que no se repitan
    noches_anteriores: (c.noches ?? []).filter((x) => x.turn < t).slice(-3).map((x) => ({ jornada: x.turn, empezo: x.text.slice(0, 160), acabo: x.text.slice(-160) })),
    mirada: angulo(g, 'noche', String(t)),
  };
}
/** Narra el anochecer (narrador omnisciente) y lo guarda para que el palacio lo lea al amanecer. */
export async function anochecer(j: ReturnType<typeof jornadaQueAcaba>): Promise<string | null> {
  const r = await askJson(
    `${L('Narras «El Cuento del Rey» (Warhammer 40.000: comunas anarquistas del Caos sublevadas contra el Imperio, en la roca de Roca Negra). En el palacio viven el Rey Anarquista, su hija Circe y la cronista.', 'You narrate “The King’s Tale” (Warhammer 40,000: Chaos anarchist communes risen against the Imperium, on Black Rock). The palace is home to the Anarchist King, his daughter Circe and the chronicler.')} ${OMNISCIENTE()}\n${L('Escribe el ANOCHECER de la jornada que te dan: en 90 a 170 palabras, cómo cae la noche sobre Roca Negra y el palacio, qué ha hecho hoy el Rey (con quién habló, qué acordó, qué pasó en la galaxia) y qué queda en el aire para mañana. Mira la noche desde "mirada" y deja que entre desde ahí. NUNCA empieces como las noches_anteriores (nada de abrir otra vez con la noche cayendo sobre Roca Negra): cada anochecer es un capítulo nuevo, con su propia primera frase, que sigue donde acabó el anterior. Sin inventar hechos que no estén en los datos. Responde SOLO JSON: {"texto": "…"}', 'Write the NIGHTFALL of the given day: in 90 to 170 words, how night falls on Black Rock and the palace, what the King did today (who he spoke with, what he agreed, what happened in the galaxy) and what hangs in the air for tomorrow. See the night from "mirada" and let it come in from there. NEVER open like the noches_anteriores (no opening once more with night falling over Black Rock): each nightfall is a new chapter, with its own first sentence, picking up where the last one ended. Do not invent facts not in the data. Reply ONLY JSON: {"texto": "…"}')}\n${NOVELA()}`,
    j,
    700,
  );
  const texto = typeof r?.texto === 'string' ? r.texto.trim() : '';
  if (!texto) return null;
  const g = gstateOf();
  if (g) {
    const c = cuento(g);
    c.noches = [...(c.noches ?? []).filter((x) => x.turn !== j.turn), { turn: j.turn, text: texto }].slice(-40);
    save();
  }
  return texto;
}

// ───────── 🎉 las celebraciones: el pueblo festeja los éxitos de la jornada ─────────
const EXITO = /^(⚒ (Terminad|Finished|Forjad|Forged|.* (terminad|finished))|⚓ (Botad|Launched|Astillero|Shipyard|Victoria naval|Naval victory)|🌱 (Botada|Colony ship launched|.*(completad|completed))|⚑ |🪝 |🔮 (Investigad|Investigación completada|Research(ed| complete))|⛓ .*(cumple su palabra|keeps its word)|📜 (Misión cumplida|Contract completed)|🔥 (La flota de construcción de la Llama llega|Atraca en Roca Negra|The Flame's construction fleet reaches|Vhorska's gift convoy docks))/;
/** 🏆 Los logros del reinado de las últimas jornadas (diario + registro), sin repetir: lo que el pueblo recuerda y celebra. */
export function logrosRecientes(g: GState, jornadas = 8, max = 24): string[] {
  const desde = g.turn - jornadas;
  const all = [...g.log.filter((l) => l.turn >= desde), ...(g.diario ?? []).filter((x) => x.turn >= desde)].filter((x) => EXITO.test(x.text));
  const seen = new Set<string>();
  return all
    .sort((a, b) => a.turn - b.turn)
    .filter((x) => {
      const k = x.text.replace(/[\d.,]+/g, '#').slice(0, 60);
      return !seen.has(k) && (seen.add(k), true);
    })
    .slice(-max)
    .map((x) => `J${x.turn}: ${x.text.slice(0, 160)}`);
}
/** Los éxitos de la jornada que acaba (de las notas del fin de turno) y las naves colonia en grada y en viaje. */
export function exitosDe(g: GState, notes: string[], turn = g.turn - 1) {
  const gal = galaxy(g);
  const grada = Object.entries(fl(g).yards).flatMap(([sys, y]) =>
    y.queue
      .filter((b) => b.dest)
      .map((b) => {
        const body = gal.byId[b.dest!.sys]?.bodies.find((x) => x.id === b.dest!.body);
        const lleno = b.tot ? Math.round((100 * Math.max(0, b.tot - b.left)) / b.tot) : null;
        return { astillero: gal.byId[sys].name, rumbo_a: body?.name ?? gal.byId[b.dest!.sys]?.name, jornadas_para_zarpar: Math.max(0, b.left), plazas_ocupadas_pct: lleno };
      }),
  );
  const viaje = fl(g)
    .fleets.filter((f) => f.colon)
    .map((f) => ({ nave: f.name, rumbo_a: gal.byId[f.colon!.sys]?.bodies.find((x) => x.id === f.colon!.body)?.name ?? gal.byId[f.colon!.sys]?.name, jornadas_de_viaje: etaTurns(g, f) }));
  return { turn, exitos: notes.filter((n) => EXITO.test(n)).slice(0, 14), naves_colonia_en_grada: grada, colonos_en_viaje: viaje, mirada: angulo(g, 'fiesta', String(turn)) };
}
/** Narra cómo celebra el pueblo los éxitos de la jornada; se guarda para que el palacio lo lea al amanecer. */
export async function celebrar(j: ReturnType<typeof exitosDe>): Promise<string | null> {
  if (!j.exitos.length && !j.naves_colonia_en_grada.length) return null;
  const prev = (cuento(gstateOf()!).fiestas ?? []).slice(-2).map((x) => x.text.slice(0, 140));
  const r = await askJson(
    `${L('Narras «El Cuento del Rey» (Warhammer 40.000: comunas anarquistas del Caos sublevadas contra el Imperio; capital en Roca Negra).', 'You narrate “The King’s Tale” (Warhammer 40,000: Chaos anarchist communes risen against the Imperium; capital at Black Rock).')} ${OMNISCIENTE()}\n${L(
      'Escribe LAS CELEBRACIONES de la jornada: 90 a 170 palabras sobre cómo festeja el pueblo anarquista los éxitos que te dan, en escenas vivas y concretas: la botadura de cada nave nueva (bengalas, himnos de las comunas, banderas negras, alguien que rompe una botella de amasec contra el casco), la inauguración de cada obra terminada, las colonias fundadas. Si hay naves_colonia_en_grada, cuenta cómo los refugiados y los voluntarios ya hacen cola con sus hatillos para apuntarse a la nueva colonia y cómo se llena la nave (usa plazas_ocupadas_pct si lo hay); si hay colonos_en_viaje, cómo los despidieron. Alegría de verdad, con algún detalle humano (un niño, una vieja, un estibador). Mira desde "mirada". No empieces como las fiestas_anteriores. Sin inventar éxitos que no estén en los datos. Responde SOLO JSON: {"texto": "…"}',
      'Write THE CELEBRATIONS of the day: 90 to 170 words about how the anarchist people celebrate the given successes, in vivid, concrete scenes: the launch of each new ship (flares, commune anthems, black banners, someone smashing a bottle of amasec against the hull), the opening of each finished building, the colonies founded. If there are naves_colonia_en_grada, tell how refugees and volunteers already queue with their bundles to sign up for the new colony and how the ship fills (use plazas_ocupadas_pct if given); if there are colonos_en_viaje, how they were sent off. Real joy, with some human detail (a child, an old woman, a docker). See it from "mirada". Do not open like the fiestas_anteriores. Do not invent successes not in the data. Reply ONLY JSON: {"texto": "…"}',
    )}\n${NOVELA()}`,
    { ...j, fiestas_anteriores: prev },
    700,
  );
  const texto = typeof r?.texto === 'string' ? r.texto.trim() : '';
  if (!texto) return null;
  const g = gstateOf();
  if (g) {
    const c = cuento(g);
    c.fiestas = [...(c.fiestas ?? []).filter((x) => x.turn !== j.turn), { turn: j.turn, text: texto }].slice(-40);
    save();
  }
  return texto;
}

// ───────── la Asamblea viva ─────────
/** Lo que la sala tiene sobre la mesa, para el narrador y para la escena. */
export function salaHoy(g: GState) {
  const p = pol(g);
  const a = p.assembly.last;
  return {
    respeto_al_rey: p.respect,
    rasgo_del_reinado: cuento(g).rasgo,
    lo_que_dijo_al_ser_aclamado: cuento(g).palabras,
    exigencias_de_los_sindicatos: p.synd.map((d) => ({ id: d.id, sindicato: d.synd, exige: d.text, plazo_hasta_jornada: d.until, ya_prorrogada: !!d.prorrogada, ya_cambiada_por_oro: !!d.negociada, prometida_al_pueblo_por_el_rey: d.promesa !== undefined, vencida: d.vencida !== undefined, revueltas: d.revuelta !== undefined })),
    ultima_gran_asamblea: a ? { jornada: a.turn, resumen: a.summary, gobernadores: a.lines.map((l) => `${l.who} (${l.stance}): ${l.text}`).slice(0, 8) } : null,
    logros_recientes_que_el_pueblo_celebra: logrosRecientes(g),
    celebraciones_del_pueblo: (cuento(g).fiestas ?? []).slice(-2).map((x) => `J${x.turn}: ${x.text.slice(0, 300)}`),
    creditos_del_pueblo_al_rey: (p.creditos ?? []).map((c) => `${c.synd} le prestó ${c.prestado} de ${c.k}; aún debe ${c.debe}, a ${c.cuota} por jornada (IPC ${c.ipc} %)${c.impagos ? `, ${c.impagos} cuotas sin pagar` : ''}`),
    promesas_del_rey_que_el_pueblo_recuerda: (p.memoria ?? []).map((m) => `${m.como === 'cumplida' ? 'cumplida a tiempo' : m.como === 'tarde' ? 'cumplida tarde (perdonada, y le honra: cumplió su palabra)' : 'ROTA'} (jornada ${m.turn}): ${m.t}`),
    encargos_de_los_gremios: p.missions.filter((m) => m.state === 'activa').map((m) => `${m.guild}: ${m.title}`).slice(0, 6),
    acuerdos_de_hoy: cuento(g).acuerdos?.turn === g.turn ? cuento(g).acuerdos!.items.map((x) => x.t) : [],
    ciudadanos_ilustres_en_la_sala: ilustresEnSala(g),
    lo_dicho_hoy_en_la_sala: (cuento(g).asambleas ?? []).filter((x) => x.turn === g.turn).map((x) => ({ rey: x.dice, sala: x.texto.slice(0, 500) })),
  };
}
/** El Rey habla a la Asamblea: la sala (narrador omnisciente) reacciona. La primera intervención de cada jornada
 *  mueve el Respeto (de −3 a +4); las siguientes solo se narran. */
export async function hablarAsamblea(g: GState, dice: string, audiencia?: { event: string; answer?: string }): Promise<Intervencion> {
  const turn = g.turn;
  const r = await askJson(
    `${L('Narras «El Cuento del Rey» (Warhammer 40.000): la Sala de Asambleas de Roca Negra, una antigua catedral imperial tomada por las comunas anarquistas del Caos. Allí se sientan los delegados de las comunas, los sindicatos (con sus exigencias), los de las forjas, los cultistas del puerto y la vieja archivera Ysolda, que recordó Roma: el pueblo le dio al Rey la voz para defenderlo, y puede quitársela. Circe y la cronista suelen estar en la sala.', 'You narrate “The King’s Tale” (Warhammer 40,000): the Assembly Hall of Black Rock, an old Imperial cathedral taken by the Chaos anarchist communes. There sit the commune delegates, the unions (with their demands), the forge crews, the harbour cultists and old Ysolda the archivist, who recalled Rome: the people gave the King their voice to defend them, and can take it back. Circe and the chronicler are often in the hall.')} ${OMNISCIENTE()}
${L('El Rey se dirige a la Asamblea con lo que se indica. Narra en 120 a 240 palabras cómo reacciona la sala, con voces concretas (un sindicato, Ysolda, un delegado, alguno de los ciudadanos ilustres si los hay, alguien que grita desde el fondo) que le contestan, le exigen o le aplauden según lo que tienen sobre la mesa. Si promete algo, la sala lo toma como compromiso; si esquiva sus exigencias, se nota. Sé justo: con un respeto bajo la sala es dura; con uno alto, generosa. Los diálogos, con raya (—Así —dice alguien—.), nunca con comillas ni mezclando ambas. No inventes lo que el Rey dice o piensa. LOGROS: la sala RECUERDA y CELEBRA los logros_recientes_que_el_pueblo_celebra (obras terminadas como el coliseo, naves botadas, colonias fundadas, victorias, capturas, investigaciones, palabras cumplidas) y las celebraciones_del_pueblo: algún delegado los nombra con orgullo concreto, se brinda o se corea por ellos, y pesan a favor del Rey al juzgar su gestión (si los menciona él, ovación o aplauso salvo que haya revueltas). No inventes logros que no estén ahí. PROMESAS: si una exigencia está prometida_al_pueblo_por_el_rey, la sala confía en su palabra hasta que venza el plazo: nadie vuelve a reclamarla ni a quejarse de ella; como mucho se menciona con respeto, y se pasa a otros temas. Si ya venció, la reclaman con impaciencia; si hay revueltas, con rabia. La sala RECUERDA promesas_del_rey_que_el_pueblo_recuerda: las cumplidas se le agradecen, las perdonadas se le recuerdan con sorna, las rotas pesan. NEGOCIAR CON UN SINDICATO: si el Rey negocia una de sus exigencias, decide con justicia si ceden y pon el resultado en "sindicato": "retira" (la retiran: solo si ofrece algo creíble y concreto a cambio o la sala le respeta mucho), "prorroga" (le dan más plazo: pon en "jornadas" cuántas, de 2 a 8; si el Rey pide una jornada concreta y es razonable, concédesela; no si ya_prorrogada; la exigencia sigue en pie), "oro" (aceptan oro en vez de lo pedido; pon en "oro" una cifra justa entre 500 y 4000; no si ya_cambiada_por_oro) o null si no ceden (amenazas, vaguedades o desprecio no funcionan). La narración debe contar lo mismo que decidas. Responde SOLO JSON: {"texto": "…", "reaccion": "ovacion|aplauso|murmullo|abucheo" (cómo SUENA la sala al acabar el Rey: ovación si la enardece, aplauso si le da la razón, murmullo si duda o se divide, abucheo si no le gusta lo que oye; que cuadre con la narración), "respeto": n (de -3 a 4: cómo cambia el respeto de la sala tras oírle), "sindicato": {"id": "…", "trato": "retira|prorroga|oro", "oro": n, "jornadas": n} o null}', 'The King addresses the Assembly with what is given. Narrate in 120 to 240 words how the hall reacts, with concrete voices (a union, Ysolda, a delegate, one of the illustrious citizens if any, someone shouting from the back) answering, demanding or applauding according to what is on the table. If he promises something, the hall takes it as a commitment; if he dodges their demands, it shows. Be fair: with low respect the hall is harsh; with high, generous. Dialogue in plain quotation marks. Do not invent what the King says or thinks. ACHIEVEMENTS: the hall REMEMBERS and CELEBRATES the logros_recientes_que_el_pueblo_celebra (finished buildings like the colosseum, ships launched, colonies founded, victories, captures, research, kept words) and the celebraciones_del_pueblo: some delegate names them with concrete pride, there are toasts or chants for them, and they weigh in the King’s favour when judging his rule (if he mentions them, ovation or applause unless there are riots). Do not invent achievements not listed. PROMISES: if a demand is prometida_al_pueblo_por_el_rey, the hall trusts his word until the deadline: no one reclaims it or complains about it again; at most it is mentioned respectfully, and they move on to other matters. If it is overdue, they press impatiently; if there are riots, angrily. The hall REMEMBERS promesas_del_rey_que_el_pueblo_recuerda: kept ones earn gratitude, forgiven ones are recalled with irony, broken ones weigh. NEGOTIATING WITH A UNION: if the King negotiates one of their demands, decide fairly whether they yield and put the result in "sindicato": "retira" (they withdraw it: only if he offers something credible and concrete in return or the hall respects him greatly), "prorroga" (more time: put how many in "jornadas", 2 to 8; if the King asks for a specific day and it is reasonable, grant it; not if ya_prorrogada; the demand still stands), "oro" (they take gold instead; put a fair figure between 500 and 4000 in "oro"; not if ya_cambiada_por_oro) or null if they do not yield (threats, vagueness or contempt do not work). The narration must tell what you decide. Reply ONLY JSON: {"texto": "…", "reaccion": "ovacion|aplauso|murmullo|abucheo" (how the hall SOUNDS when the King finishes: ovation if it fires them up, applause if they agree, murmur if they doubt or split, booing if they dislike what they hear; it must match the narration), "respeto": n (-3 to 4: how the hall’s respect changes after hearing him), "sindicato": {"id": "…", "trato": "retira|prorroga|oro", "oro": n, "jornadas": n} or null}')}`,
    { sala: salaHoy(g), audiencia_de_ysolda: audiencia, el_rey_dice: dice.slice(0, 1200) },
    900,
  );
  const texto =
    typeof r?.texto === 'string' && r.texto.trim()
      ? r.texto.trim()
      : L('La sala escucha en silencio. Luego, poco a poco, vuelve el murmullo: nadie sabe aún si lo que ha dicho el Rey es una promesa o una excusa.', 'The hall listens in silence. Then, little by little, the murmur returns: no one yet knows whether the King made a promise or an excuse.');
  // la respuesta llega tarde: si la partida o la jornada ya no son las del discurso, sólo se lee; no cambia nada
  if (gstateOf() !== g || g.turn !== turn) return { turn, dice: dice.slice(0, 1200), texto: L(`${texto}\n\n(La sala ya había pasado a otra jornada o partida: este discurso no cambia el Respeto ni la producción.)`, `${texto}\n\n(The hall had already moved to another day or campaign: this speech changes neither Respect nor production.)`), delta: 0 };
  const primera = !(cuento(g).asambleas ?? []).some((x) => x.turn === g.turn);
  const delta = primera ? Math.max(-3, Math.min(4, Math.round(Number(r?.respeto) || 0))) : 0;
  const gg = g;
  if (delta) {
    const p = pol(gg);
    p.respect = Math.max(0, Math.min(100, p.respect + delta));
  }
  // ✊ un discurso por la causa que convence a la sala se nota en los talleres: +3 % de producción por punto, 3 jornadas
  if (delta > 0) escuelaSt(gg).arenga = { turn: gg.turn, hasta: gg.turn + 2, pct: 0.03 * delta };
  // ⛓ lo que el sindicato concede de verdad tras la negociación
  const sj = r?.sindicato as { id?: unknown; trato?: unknown; oro?: unknown; jornadas?: unknown } | null | undefined;
  const trato = sj && typeof sj.id === 'string' && typeof sj.trato === 'string' ? negotiateDemand(gg, sj.id, sj.trato, Number(sj.oro) || undefined, Number(sj.jornadas) || undefined) : null;
  const rq = String(r?.reaccion ?? '');
  const reaccion: Reaccion = rq === 'ovacion' || rq === 'aplauso' || rq === 'abucheo' || rq === 'murmullo' ? rq : delta >= 3 ? 'ovacion' : delta > 0 ? 'aplauso' : delta < 0 ? 'abucheo' : 'murmullo';
  const x: Intervencion = { turn: gg.turn, dice: dice.slice(0, 1200), texto: trato ? `${texto}\n\n${trato}` : texto, delta, reaccion };
  const c = cuento(gg);
  c.asambleas = [...(c.asambleas ?? []), x].slice(-60);
  apunta(gg, bi(`Habló a la Asamblea${delta ? ` (Respeto ${delta > 0 ? '+' : ''}${delta})` : ''}${delta > 0 ? `; los talleres trabajan con ganas: +${3 * delta} % de producción tres jornadas` : ''}.`, `Addressed the Assembly${delta ? ` (Respect ${delta > 0 ? '+' : ''}${delta})` : ''}${delta > 0 ? `; the workshops work with a will: +${3 * delta}% production for three days` : ''}.`));
  save();
  return x;
}
/** Lo que dice Ysolda al entrar, según cómo está la sala (texto fijo). */
export function ysolda(g: GState): string {
  const p = pol(g);
  const r = p.respect;
  if (r < 15)
    return L('Ysolda no se levanta. Desde su banco, sin alzar la voz, recuerda a la sala que en Roma la voz que se daba también se quitaba. Nadie le lleva la contraria.', 'Ysolda does not rise. From her bench, without raising her voice, she reminds the hall that in Rome the voice given could also be taken back. No one contradicts her.');
  if (r < 30)
    return L('Ysolda mira al Rey por encima de las gafas, como quien relee un párrafo que no le convence. La sala está tensa: hay más brazos cruzados que puños en la mesa.', 'Ysolda looks at the King over her glasses, like someone rereading a paragraph that fails to convince her. The hall is tense: more crossed arms than fists on the table.');
  if (p.synd.length)
    return L(`Ysolda señala con la barbilla a los delegados de ${p.synd.map((d) => d.synd).join(' y ')}: tienen algo que pedirle al Rey, y no piensan esperar mucho.`, `Ysolda nods towards the delegates of ${p.synd.map((d) => d.synd).join(' and ')}: they have something to ask the King, and won’t wait long.`);
  if (r >= 70)
    return L('Cuando el Rey entra, alguien empieza a golpear la mesa con el puño, como el día de la aclamación. Ysolda sonríe, apenas, y pide silencio para que hable.', 'When the King enters, someone starts pounding the table, as on the day of the acclamation. Ysolda smiles, barely, and asks for silence so he may speak.');
  return L('La sala está a lo suyo: un debate sobre el turno de las cocinas, otro sobre las forjas. Ysolda alza la mano y, poco a poco, todos se vuelven hacia el Rey.', 'The hall is busy with its own affairs: a debate on the kitchen shifts, another on the forges. Ysolda raises a hand and, little by little, everyone turns to the King.');
}

// ───────── los recuerdos de palacio (para las charlas de la mesa de mando) ─────────
const DIOSES_Q: Quien[] = ['khorne', 'tzeentch', 'nurgle', 'slaanesh'];
const SALA_TXT = () => ({ banquete: L('un banquete', 'a banquet'), jardin: L('un paseo por el jardín', 'a garden walk'), aposentos: L('una noche en los aposentos del Rey', 'a night in the King’s chambers'), duelo: L('un duelo', 'a duel') }) as Record<string, string>;
/** Lo que el personaje `k` vivió con el Rey en palacio, para que lo recuerde (y lo use) al hablar en la mesa de mando. */
export function recuerdosPalacio(g: GState, k: Quien | 'templo'): string {
  const mio = (q: Quien) => (k === 'templo' ? DIOSES_Q.includes(q) : q === k);
  const yo = k === 'templo' ? null : nombreDe(g, k);
  const c = cuento(g);
  const out: string[] = [];
  const corta = (x: string, n: number) => (x.length > n ? `${x.slice(0, n).replace(/\s+\S*$/, '')}…` : x);
  // escenas de las salas en las que estuvo
  for (const e of bq(g).escenas.filter((x) => x.guests.some(mio)).slice(-4)) {
    const otros = e.guests.filter((q) => !mio(q)).map((q) => nombreDe(g, q));
    const narr = [...e.parts].reverse().find((p) => p.who === 'narra')?.text ?? '';
    const rey = e.parts.filter((p) => p.who === 'rey').map((p) => p.text).slice(-2).join(' / ');
    const quien = k === 'templo' ? e.guests.filter(mio).map((q) => nombreDe(g, q)).join(', ') + ': ' : '';
    const fin = e.kind === 'duelo' && e.winner ? L(` Resultado: ${e.winner === 'rey' ? 'ganó el Rey' : e.winner === 'rival' ? 'ganaste tú' : 'tablas'}.`, ` Outcome: ${e.winner === 'rey' ? 'the King won' : e.winner === 'rival' ? 'you won' : 'a draw'}.`) : '';
    out.push(
      `- ${quien}${L(`Jornada ${e.turn}: ${SALA_TXT()[e.kind]} en palacio`, `Day ${e.turn}: ${SALA_TXT()[e.kind]} at the palace`)}${otros.length ? L(` (también ${otros.join(', ')})`, ` (also ${otros.join(', ')})`) : ''}.${fin}${rey ? L(` El Rey dijo: «${corta(rey, 220)}».`, ` The King said: “${corta(rey, 220)}”.`) : ''}${narr ? L(` Cómo acabó: ${corta(narr, 260)}`, ` How it ended: ${corta(narr, 260)}`) : ''}`,
    );
  }
  // visitas e invitaciones
  const fem = k !== 'templo' && !!slot(g, k).ficha.fem;
  for (const h of (c.huespedes ?? []).filter((x) => mio(x.q)).slice(-3))
    out.push(
      L(
        `- Fuiste huésped en palacio de la jornada ${h.desde} a la ${h.hasta}${h.por === 'propia' ? ', por tu cuenta' : `, ${fem ? 'invitada' : 'invitado'} por el Rey`}${h.desde > g.turn ? ' (aún no has llegado)' : ''}.`,
        `- You were a palace guest from day ${h.desde} to ${h.hasta}${h.por === 'propia' ? ', on your own accord' : ', invited by the King'}${h.desde > g.turn ? ' (not arrived yet)' : ''}.`,
      ),
    );
  for (const i of (c.invitaciones ?? []).filter((x) => mio(x.q) && !x.acepta).slice(-2))
    out.push(L(`- En la jornada ${i.turn} rechazaste una invitación del Rey a palacio.`, `- On day ${i.turn} you declined the King’s invitation to the palace.`));
  // lo que el Rey le prometió, y si lo ha cumplido
  if (yo && c.acuerdos) {
    const n = yo.toLowerCase().split(' ')[0];
    for (const a of c.acuerdos.items.filter((x) => x.con.toLowerCase().includes(n)))
      out.push(L(`- El Rey se comprometió (jornada ${c.acuerdos.turn}): ${a.t}${a.hecho ? ' (lo ha cumplido)' : ''}.`, `- The King committed (day ${c.acuerdos.turn}): ${a.t}${a.hecho ? ' (done)' : ''}.`));
  }
  // lo público: la aclamación y la Asamblea
  const pub: string[] = [];
  if (c.palabras) pub.push(L(`al ser aclamado dijo: «${corta(c.palabras, 200)}»${c.rasgo ? ` (lo llaman «${c.rasgo}»)` : ''}`, `when acclaimed he said: “${corta(c.palabras, 200)}”${c.rasgo ? ` (they call it “${c.rasgo}”)` : ''}`));
  for (const x of (c.asambleas ?? []).slice(-2)) pub.push(L(`en la Asamblea de la jornada ${x.turn} dijo: «${corta(x.dice, 200)}»`, `at the Assembly on day ${x.turn} he said: “${corta(x.dice, 200)}”`));
  if (!out.length && !pub.length) return '';
  return [
    out.length
      ? L(
          `RECUERDOS DE PALACIO (lo que viviste con el Rey en Roca Negra, en persona; pesan más que los rumores y que el hilo de la charla anterior). Sácalos tú, con tu carácter, cuando tenga sentido y al menos de vez en cuando aunque él no los mencione: agradece, reprocha lo prometido y no cumplido (eso SIEMPRE lo recuerdas y lo reclamas si viene a cuento), presume, guarda rencor, evoca un momento concreto:\n${out.join('\n')}`,
          `PALACE MEMORIES (what you lived with the King on Black Rock, in person; they weigh more than rumours or the previous chat thread). Bring them up yourself, in character, when it makes sense and now and then even if he doesn't: thank him, reproach unkept promises (you ALWAYS remember and claim them when relevant), boast, hold a grudge, recall a concrete moment:\n${out.join('\n')}`,
        )
      : '',
    pub.length ? L(`LO QUE TODO EL MUNDO SABE del Rey: ${pub.join('; ')}.`, `WHAT EVERYONE KNOWS about the King: ${pub.join('; ')}.`) : '',
  ]
    .filter(Boolean)
    .join('\n');
}
