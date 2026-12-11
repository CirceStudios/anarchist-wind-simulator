// 🕸 Turbopepino, fase 5: la red de almas. Los personajes no viven aislados:
//  · CHISMES: si uno te confía un secreto, coquetea contigo o se enfada, corre la voz y los demás lo oyen.
//  · DELACIONES: si le cuentas a uno el secreto de otro (DeepSeek lo etiqueta con «delata»), el dueño pierde
//    confianza de golpe y se entera por los rumores.
//  · INICIATIVA: quien está muy encariñado, muy irritado, celoso o traicionado te escribe por su cuenta al pasar turno.
// Todo vive en la partida (g.red); no toca el RNG de ninguna batalla.

import { L } from '../../i18n';
import { circeMood } from '../consejo';
import { ase } from '../galaxia/asesor';
import { almaDe, LEADER } from '../galaxia/diplomacia';
import { en, enFound, persona as personaMorvax } from '../galaxia/enclave';
import { log, save, type GState } from '../galaxia/estado';
import { persona as personaVhorska, st as llamaSt } from '../galaxia/llama';
import { almaDios, GOD_INFO } from '../templo';
import { almaPrompt, aplicar, extraMsg, type Alma, type Ficha, type Lectura } from './alma';
import { aplicarSecreto } from './efectos';
import { recuerdosPalacio } from '../galaxia/cuento';
import { CAUDILLOS, CIRCE, COGITADORA, DIOSES, MORVAX, VHORSKA } from './fichas';

export type Quien = 'vhorska' | 'morvax' | 'imperio' | 'tau' | 'orkos' | 'cogitadora' | 'circe' | 'khorne' | 'tzeentch' | 'nurgle' | 'slaanesh';
export const QUIENES: Quien[] = ['vhorska', 'morvax', 'imperio', 'tau', 'orkos', 'cogitadora', 'circe', 'khorne', 'tzeentch', 'nurgle', 'slaanesh'];
const DIOS = ['khorne', 'tzeentch', 'nurgle', 'slaanesh'] as const;
type Dios = (typeof DIOS)[number];
const esDios = (k: string): k is Dios => (DIOS as readonly string[]).includes(k);

interface Chisme {
  turn: number;
  de?: Quien | 'templo'; // quien lo provocó (no se lo cuentan a sí mismo)
  sobre: Quien;
  tipo: 'secreto' | 'coqueteo' | 'enfado' | 'delacion';
  texto: string;
}
interface RedState {
  chismes: Chisme[];
}
const red = (g: GState) => ((g as GState & { red?: RedState }).red ??= { chismes: [] });

/** La ficha, el alma y el nombre de cada personaje, estén donde estén guardados. */
export function slot(g: GState, k: Quien): { ficha: Ficha; alma: Alma; nombre: string } {
  if (esDios(k)) return { ficha: DIOSES[k], alma: almaDios(k), nombre: GOD_INFO[k].name };
  switch (k) {
    case 'vhorska':
      return { ficha: VHORSKA, alma: llamaSt(g).alma!, nombre: 'Vhorska' };
    case 'morvax':
      return { ficha: MORVAX, alma: en(g).alma!, nombre: 'Morvax' };
    case 'cogitadora':
      return { ficha: COGITADORA, alma: ase(g).alma!, nombre: L('la Cogitadora', 'the Cogitator') };
    case 'circe':
      return { ficha: CIRCE, alma: circeMood(g).alma!, nombre: 'Circe' };
    default:
      return { ficha: CAUDILLOS[k], alma: almaDe(g, k), nombre: LEADER[k].name };
  }
}

export function chisme(g: GState, c: Omit<Chisme, 'turn'>) {
  const r = red(g);
  if (r.chismes.some((x) => x.turn === g.turn && x.sobre === c.sobre && x.tipo === c.tipo)) return;
  r.chismes = [...r.chismes, { ...c, turn: g.turn }].slice(-24);
}

/** Lo que sabe un personaje de los demás: rumores, secretos ajenos que el Rey conoce (para detectar delaciones) y traiciones. */
export function contextoRed(g: GState, k: Quien | 'templo'): string {
  const yo = (q: Quien) => q === k || (k === 'templo' && esDios(q));
  const oidos = red(g)
    .chismes.filter((c) => c.de !== k && !(k === 'templo' && c.de && esDios(c.de)))
    .slice(-6)
    .map((c) => `- (${L('turno', 'turn')} ${c.turn}) ${c.texto}`);
  const ajenos: string[] = [];
  for (const q of QUIENES) {
    if (yo(q)) continue;
    const s = slot(g, q);
    for (const x of s.ficha.secretos) if (s.alma.revelados?.includes(x.id)) ajenos.push(`- ${x.id} (${L('de', 'of')} ${s.nombre}): ${x.texto}`);
  }
  const mias =
    k === 'templo'
      ? DIOS.flatMap((d) => (almaDios(d).traiciones ?? []).map((id) => `${GOD_INFO[d].name}: ${id}`))
      : (slot(g, k).alma.traiciones ?? []);
  const out: string[] = [];
  if (oidos.length) out.push(L(`RUMORES que te han llegado (úsalos con picardía, celos o desprecio según tu carácter; no los repitas sin motivo):\n${oidos.join('\n')}`, `RUMOURS you have heard (use them slyly, jealously or scornfully as fits you; don't repeat them for no reason):\n${oidos.join('\n')}`));
  if (mias.length) out.push(L(`TRAICIÓN: el Rey ha ido contando por ahí secretos que le confiaste (${mias.join(', ')}). Lo sabes, y te duele o te enfurece a tu manera.`, `BETRAYAL: the King has been spreading secrets you confided (${mias.join(', ')}). You know, and it hurts or enrages you in your own way.`));
  if (ajenos.length)
    out.push(
      L(
        `SECRETOS AJENOS que el Rey conoce. Si en ESTE mensaje te cuenta uno de ellos, añade la clave "delata": "id" (si no, "delata": null); podrás agradecerle el chisme, usarlo o desconfiar de quien no guarda secretos:\n${ajenos.slice(-8).join('\n')}`,
        `OTHERS' SECRETS the King knows. If in THIS message he tells you one, add the key "delata": "id" (otherwise "delata": null); you may relish the gossip, use it, or distrust a man who cannot keep secrets:\n${ajenos.slice(-8).join('\n')}`,
      ),
    );
  const rec = recuerdosPalacio(g, k); // 🏰 lo vivido en palacio, para que lo recuerden en la mesa de mando
  if (rec) out.push(rec);
  return out.join('\n');
}

/** Tras cada charla con alma: el secreto contado surte efecto y se convierte en rumor; el coqueteo y el enfado corren; las delaciones duelen. */
export function trasCharla(g: GState, k: Quien, lect: Lectura | null): string[] {
  if (!lect?.texto) return [];
  const notes: string[] = [];
  const s = slot(g, k);
  if (lect.secreto) {
    const n = aplicarSecreto(g, lect.secreto, s.nombre);
    if (n) notes.push(n);
    chisme(g, { de: k, sobre: k, tipo: 'secreto', texto: L(`Dicen que ${s.nombre} le ha confiado un secreto al Rey.`, `Word is ${s.nombre} confided a secret to the King.`) });
  }
  if (lect.tono === 'coqueto') chisme(g, { de: k, sobre: k, tipo: 'coqueteo', texto: L(`Dicen que ${s.nombre} coquetea con el Rey.`, `Word is ${s.nombre} is flirting with the King.`) });
  if (lect.tono === 'enfadado' && s.alma.m.irritacion >= 50) chisme(g, { de: k, sobre: k, tipo: 'enfado', texto: L(`Dicen que ${s.nombre} está furioso con el Rey.`, `Word is ${s.nombre} is furious with the King.`) });
  if (lect.delata) {
    const n = delacion(g, lect.delata, k);
    if (n) notes.push(n);
  }
  return notes;
}

function delacion(g: GState, sid: string, oyente: Quien): string | null {
  for (const q of QUIENES) {
    if (q === oyente) continue;
    const s = slot(g, q);
    const sec = s.ficha.secretos.find((x) => x.id === sid);
    if (!sec || !s.alma.revelados?.includes(sid) || s.alma.traiciones?.includes(sid)) continue;
    const a = s.alma;
    a.traiciones = [...(a.traiciones ?? []), sid];
    const lim = (v: number) => Math.max(0, Math.min(100, v));
    a.m.confianza = lim(a.m.confianza - 20);
    a.m.afecto = lim(a.m.afecto - 10);
    a.m.irritacion = lim(a.m.irritacion + 20);
    const quien = slot(g, oyente).nombre;
    chisme(g, { de: oyente, sobre: q, tipo: 'delacion', texto: L(`El Rey le contó a ${quien} un secreto de ${s.nombre}.`, `The King told ${quien} one of ${s.nombre}'s secrets.`) });
    const nota = L(`🗣 Le has contado a ${quien} un secreto de ${s.nombre}. Los rumores corren: ${s.nombre} se enterará (−20 de confianza).`, `🗣 You told ${quien} one of ${s.nombre}'s secrets. Rumours spread: ${s.nombre} will find out (−20 trust).`);
    log(g, 'sistema', nota);
    return nota;
  }
  return null;
}

// ───────── iniciativa ─────────
const MIN_GAP = 5;
const personaCog = () =>
  L(
    'Eres la Cogitadora, la comisaria-cogitadora demoníaca de The Anarchist Wind: una IA atornillada a una tele con tentáculos, fría, disciplinada, con humor negro y un cariño retorcido por el Rey Anarquista (el jugador), al que llamas «mi Rey». Hablas en español de España.',
    'You are the Cogitator, the daemonic commissar-cogitator of The Anarchist Wind: an AI bolted to a tentacled CRT, cold, disciplined, with gallows humour and a twisted fondness for the Anarchist King (the player), whom you call "my King". Speak in English.',
  );

type Motivo = 'traicion' | 'celos' | 'queja' | 'carino';
function motivo(g: GState, k: Quien, a: Alma): Motivo | null {
  const ch = red(g).chismes.filter((c) => g.turn - c.turn <= 2);
  if (ch.some((c) => c.tipo === 'delacion' && c.sobre === k)) return 'traicion';
  if (a.m.afecto >= 55 && ch.some((c) => c.tipo === 'coqueteo' && c.sobre !== k)) return 'celos';
  if (a.m.irritacion >= 55) return 'queja';
  if (a.m.afecto >= 70 && a.m.comodidad >= 45) return 'carino';
  return null;
}
const MOTIVO_TXT: Record<Motivo, () => string> = {
  traicion: () => L('te has enterado de que el Rey fue contando un secreto que le confiaste', 'you learned the King has been spreading a secret you confided'),
  celos: () => L('te ha llegado el rumor de que otro coquetea con el Rey, y no te hace ninguna gracia', 'you heard a rumour that someone else is flirting with the King, and you do not like it at all'),
  queja: () => L('estás irritado con el Rey y quieres que lo sepa', 'you are irritated with the King and want him to know'),
  carino: () => L('le aprecias y te apetece hablar con él sin motivo de guerra: una confidencia, una provocación amable, un cebo', 'you are fond of him and feel like talking with no war reason: a confidence, a friendly provocation, a bait'),
};

/** Al pasar turno, como mucho uno de los personajes con canal propio te escribe por su cuenta. */
export async function almasHablan(g: GState): Promise<string[]> {
  const cands: Quien[] = ['vhorska', 'cogitadora', ...(enFound(g) ? (['morvax'] as Quien[]) : [])];
  const elegido = cands
    .map((k) => ({ k, s: slot(g, k) }))
    .filter(({ s }) => g.turn - (s.alma.ini ?? 0) >= MIN_GAP)
    .map((x) => ({ ...x, m: motivo(g, x.k, x.s.alma) }))
    .filter((x): x is typeof x & { m: Motivo } => !!x.m)
    .sort((a, b) => ['traicion', 'celos', 'queja', 'carino'].indexOf(a.m) - ['traicion', 'celos', 'queja', 'carino'].indexOf(b.m))[0];
  if (!elegido) return [];
  const { k, s, m } = elegido;
  s.alma.ini = g.turn;
  const persona = k === 'vhorska' ? personaVhorska() : k === 'morvax' ? personaMorvax() : personaCog();
  const historial =
    k === 'vhorska' ? (llamaSt(g).chat ?? []).slice(-6) : k === 'morvax' ? en(g).chat.slice(-6) : ase(g).chat.slice(-6);
  let j: Record<string, unknown> | null = null;
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system: `${persona}\n${almaPrompt(s.ficha, s.alma, {
          claves: '"hablar": true|false',
          reglas: L(
            `Abres TÚ la conversación con el Rey, por iniciativa propia, porque ${MOTIVO_TXT[m]()}. Un mensaje breve (máximo 60 palabras), sin saludo de cortesía. Si al final no te apetece, pon "hablar": false.`,
            `YOU open the conversation with the King, on your own initiative, because ${MOTIVO_TXT[m]()}. One brief message (60 words at most), no polite greeting. If in the end you don't feel like it, set "hablar": false.`,
          ),
        })}\n${contextoRed(g, k)}`,
        user: JSON.stringify({ historial: historial.map((x) => ({ quien: x.who, texto: x.text })), turno: g.turn }),
        max: 700,
      }),
      signal: AbortSignal.timeout(60000),
    });
    const d = (await r.json()) as { content?: string };
    j = r.ok && d.content ? (JSON.parse(d.content) as Record<string, unknown>) : null;
  } catch {
    j = null;
  }
  if (!j || j.hablar === false) return [];
  const lect = aplicar(s.ficha, s.alma, j, g.turn);
  if (!lect.texto) return [];
  const extra = { ...extraMsg(lect), nuevo: true };
  if (k === 'vhorska') llamaSt(g).chat!.push({ who: 'ella', text: lect.texto, turn: g.turn, ...extra });
  else if (k === 'morvax') en(g).chat.push({ who: 'el', text: lect.texto, turn: g.turn, ...extra });
  else ase(g).chat = [...ase(g).chat, { who: 'cog' as const, text: lect.texto, turn: g.turn, ...extra }].slice(-40);
  const notes = [
    L(`📡 ${s.nombre[0].toUpperCase()}${s.nombre.slice(1)} te escribe por su cuenta${m === 'traicion' ? (s.ficha.fem ? ' (y no parece contenta)' : ' (y no parece contento)') : m === 'celos' ? ' (con celos)' : ''}.`, `📡 ${s.nombre[0].toUpperCase()}${s.nombre.slice(1)} writes to you unprompted${m === 'traicion' ? ' (and seems far from pleased)' : m === 'celos' ? ' (jealous)' : ''}.`),
    ...trasCharla(g, k, lect),
  ];
  save();
  return notes;
}
