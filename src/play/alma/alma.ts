// 🜏 MÓDULO TURBOPEPINO · el alma de cada personaje de IA.
// Cinco medidores (confianza, afecto, irritación, comodidad, respeto) que DeepSeek mueve etiquetando sus propias
// respuestas, un tono por mensaje, secretos que el personaje guarda y suelta cuando quiere, y marcas de voz
// ([susurra], [se ríe]…) que se quitan en pantalla. El juego limita cuánto puede moverse cada medidor para
// que nada se dispare. Sin importaciones de la galaxia: vale para cualquier canal (Cruzada, Templo…).
// Diseño completo: Diseño/Turbopepino - Personalidades.md

import { L } from '../../i18n';
import { damaCoro, damaLinea, damaPrompt } from './dama';

export const MEDIDORES = ['confianza', 'afecto', 'irritacion', 'comodidad', 'respeto'] as const;
export type Medidor = (typeof MEDIDORES)[number];
export const TONOS = ['neutral', 'burlon', 'coqueto', 'enfadado', 'comodo', 'confidente', 'amenazante', 'triste', 'euforico', 'asustado'] as const;
export type Tono = (typeof TONOS)[number];

/** Lo que gana el Rey en la partida al conocer un secreto (lo aplica cada canal; el alma no toca la galaxia). */
export type EfectoSecreto =
  | { k: 'res'; res: 'oro' | 'diamantes' | 'adamantium' | 'ceramita' | 'armas' | 'explosivos' | 'materia'; n: number }
  | { k: 'saber'; n: number }
  | { k: 'plan'; f: 'imperio' | 'tau' | 'orkos' }
  | { k: 'amenaza'; n: number }
  | { k: 'actitud'; f: 'imperio' | 'tau' | 'orkos'; n: number }
  | { k: 'favor'; dios: 'khorne' | 'tzeentch' | 'nurgle' | 'slaanesh'; n: number };

export interface Secreto {
  id: string;
  nivel: 'chisme' | 'jugoso' | 'peligroso';
  efecto?: EfectoSecreto;
  /** Lo que sabe, en tercera persona (sirve para DeepSeek y para el Dosier del jugador). */
  readonly texto: string;
}

export interface Ficha {
  nombre: string;
  /** Para concordar en español las actitudes («furiosa» / «furioso»). */
  fem?: boolean;
  /** Cómo coquetea, o si no lo hace nunca. */
  readonly flirteo: string;
  readonly gustos: string;
  readonly enfados: string;
  readonly comodo: string;
  secretos: Secreto[];
}

export interface Alma {
  m: Record<Medidor, number>; // 0..100
  tono?: Tono;
  /** Cambio acumulado en el turno en curso (el tope por turno se aplica sobre esto). */
  acum?: { turn: number; d: Partial<Record<Medidor, number>> };
  /** Ids de los secretos que ya te ha contado. */
  revelados?: string[];
  traiciones?: string[]; // secretos suyos que el Rey fue contando por ahí (Turbopepino, fase 5)
  ini?: number; // turno de su última iniciativa (te escribió por su cuenta)
  /** Insinuaciones que ha dejado caer (rumores). */
  pistas?: string[];
}

const TOPE_MENSAJE = 5;
const TOPE_TURNO = 10;
const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));

/** Alma nueva; si el personaje ya tenía favor (partidas anteriores), arranca desde ahí. */
export function freshAlma(favor = 50): Alma {
  const f = clamp(Math.round(favor));
  return { m: { confianza: Math.round(f * 0.8), afecto: f, irritacion: 10, comodidad: 30, respeto: f }, revelados: [], pistas: [] };
}

export const NOMBRE_MEDIDOR: Record<Medidor, () => string> = {
  confianza: () => L('Confianza', 'Trust'),
  afecto: () => L('Afecto', 'Affection'),
  irritacion: () => L('Irritación', 'Irritation'),
  comodidad: () => L('Comodidad', 'Ease'),
  respeto: () => L('Respeto', 'Respect'),
};

export const TONO_INFO: Record<Tono, { e: string; n: () => string }> = {
  neutral: { e: '😐', n: () => L('neutral', 'neutral') },
  burlon: { e: '😏', n: () => L('burlón', 'mocking') },
  coqueto: { e: '😘', n: () => L('coqueto', 'flirtatious') },
  enfadado: { e: '😠', n: () => L('enfadado', 'angry') },
  comodo: { e: '😌', n: () => L('cómodo', 'relaxed') },
  confidente: { e: '🤫', n: () => L('confidente', 'confiding') },
  amenazante: { e: '🗡', n: () => L('amenazante', 'threatening') },
  triste: { e: '😔', n: () => L('triste', 'sad') },
  euforico: { e: '🔥', n: () => L('eufórico', 'euphoric') },
  asustado: { e: '😨', n: () => L('asustado', 'frightened') },
};

/** La actitud visible junto al retrato: sale del estado, no del último mensaje. */
export function actitud(a: Alma, fem = false): { e: string; n: string; color: string } {
  const { confianza: c, afecto: f, irritacion: i, comodidad: k, respeto: r } = a.m;
  const g = (o: string) => (fem ? o.replace(/o$/, 'a') : o);
  if (i >= 70) return { e: '😠', n: L(g('furioso'), 'furious'), color: '#ef4444' };
  if (r <= 20 && f <= 35) return { e: '🙄', n: L(g('despectivo'), 'scornful'), color: '#a3a3a3' };
  if (i >= 45) return { e: '😤', n: L(g('tenso'), 'tense'), color: '#f97316' };
  if (f >= 75 && k >= 55) return { e: '😘', n: L(g('coqueto'), 'flirtatious'), color: '#ec4899' };
  if (c >= 70) return { e: '🤫', n: L('confidente', 'confiding'), color: '#a855f7' };
  if (k >= 60) return { e: '😌', n: L(g('cómodo'), 'at ease'), color: '#22c55e' };
  if (f >= 45 || r >= 55) return { e: '🙂', n: L('cordial', 'cordial'), color: '#eab308' };
  return { e: '🧊', n: L(fem ? 'fría' : 'frío', 'cold'), color: '#60a5fa' };
}

/** Las condiciones de cada nivel de secreto, para que DeepSeek sepa cuándo puede soltarlo. */
const CONDICION: Record<Secreto['nivel'], () => string> = {
  chisme: () => L('confianza ≥ 40 o afecto ≥ 60', 'trust ≥ 40 or affection ≥ 60'),
  jugoso: () => L('confianza ≥ 65, o a cambio de algo que de verdad valga la pena', 'trust ≥ 65, or in exchange for something truly worth it'),
  peligroso: () => L('confianza ≥ 85 y respeto ≥ 60; o vendido carísimo; o se te escapa si estás fuera de ti (furia o euforia)', 'trust ≥ 85 and respect ≥ 60; or sold at a steep price; or it slips out if you are furious or euphoric'),
};

/** Instrucciones del alma para el system prompt: estado actual, cómo debe actuar y cómo etiquetar. */
export function almaPrompt(f: Ficha, a: Alma, extra?: { claves?: string; reglas?: string }): string {
  // 💀 Reino del Olvido: la Dama está en la conversación; su frase va en la clave "dama"
  const yo = f.nombre.toLowerCase() === 'la dama';
  const mas = `${extra?.claves ? `, ${extra.claves}` : ''}${yo ? '' : ', "dama": ""'}`;
  const reglas = `${extra?.reglas ? `\n${extra.reglas}` : ''}\n${damaPrompt(f.nombre)}`;
  const m = a.m;
  const guardados = f.secretos.filter((s) => !a.revelados?.includes(s.id));
  const secretos = guardados.length
    ? guardados.map((s) => `- ${s.id} [${s.nivel}; ${CONDICION[s.nivel]()}]: ${s.texto}`).join('\n')
    : L('(ya le has contado todos tus secretos)', '(you have already told him all your secrets)');
  const sabidos = f.secretos.filter((s) => a.revelados?.includes(s.id)).map((s) => s.id);
  return L(
    `ALMA (cómo te sientes AHORA hacia el Rey, de 0 a 100): confianza ${m.confianza}, afecto ${m.afecto}, irritación ${m.irritacion}, comodidad ${m.comodidad}, respeto ${m.respeto}.
Actúa según ese estado, sin decir nunca los números:
- Irritación alta (60+): contestas seco, cortante; si sigue, cuelgas. Muy baja: paciencia.
- Juzga cada mensaje por lo que dice, no por cuánto dura la charla: una conversación agradable, aunque sea larga, no irrita ni resta (si te gusta, suma).
- Comodidad alta (60+): hablas suelto, bromeas, te permites confidencias pequeñas. Baja: formal y medido.
- Afecto alto (70+) con comodidad: te acercas, le halagas a tu manera; COQUETEO: ${f.flirteo}
- Respeto bajo (30-): le tratas con condescendencia. Alto: le hablas como a un igual.
- Confianza: decide qué secretos sueltas.
Te gusta: ${f.gustos}. Te enfada: ${f.enfados}. Temas en los que te relajas: ${f.comodo}.
SECRETOS que guardas (id [nivel; cuándo podrías soltarlo]: el secreto, contado en tercera persona; cuando lo cuentes, hazlo en primera, con tu voz):
${secretos}
Con los secretos juegas con estrategia: puedes negarlo todo, insinuarlo para que pregunte más, regatear (pedir algo a cambio) o soltarlo. Si lo cuentas ENTERO en este mensaje, pon su id en "secreto"; si solo insinúas, resume la insinuación en "pista". No sueltes más de un secreto por mensaje.${sabidos.length ? ` Ya le contaste: ${sabidos.join(', ')}.` : ''}
MEMORIA DE LA CHARLA: lee el historial antes de hablar. No repitas preguntas que ya le hiciste ni las mismas frases, imágenes o muletillas; si el Rey ya contestó algo, no se lo vuelvas a preguntar: construye sobre lo que dijo y lleva la charla a un sitio nuevo.
ENGANCHE: que la charla dé ganas de seguir: deja cebos (algo que sabes y no dices del todo, una provocación, una promesa). Pon "gancho": true cuando lo hagas. No acabes cada mensaje con una pregunta.
MARCAS DE VOZ: puedes poner entre corchetes, en español, cómo lo dices: [susurra], [se ríe], [suspira], [grita], [con desprecio], [con sorna]. Como mucho dos por mensaje, y solo si encajan.
Responde SOLO con JSON con estas claves: {"texto": "...", "tono": uno de ${TONOS.join('|')}, "cambios": {"confianza": n, "afecto": n, "irritacion": n, "comodidad": n, "respeto": n} (cada n entre -5 y 5: cómo te ha hecho sentir ESTE mensaje del Rey; 0 si nada), "secreto": "id" o null, "pista": "" , "recuerdo": "", "gancho": true|false, "cerrar": true|false${mas}}.${reglas}`,
    `SOUL (how you feel toward the King RIGHT NOW, 0 to 100): trust ${m.confianza}, affection ${m.afecto}, irritation ${m.irritacion}, ease ${m.comodidad}, respect ${m.respeto}.
Act according to that state, never stating the numbers:
- High irritation (60+): curt, cutting replies; if it continues, you hang up. Very low: patience.
- Judge each message by what it says, not by how long the chat has gone on: a pleasant conversation, even a long one, neither irritates nor subtracts (if you enjoy it, it adds).
- High ease (60+): you speak loosely, joke, allow small confidences. Low: formal and measured.
- High affection (70+) with ease: you draw closer and flatter him your way; FLIRTING: ${f.flirteo}
- Low respect (30-): condescending. High: you speak to him as an equal.
- Trust: decides which secrets you let slip.
You like: ${f.gustos}. You are angered by: ${f.enfados}. Topics where you relax: ${f.comodo}.
SECRETS you keep (id [level; when you might let it slip]: the secret, told in third person; when you tell it, do so in first person, in your own voice):
${secretos}
Be strategic with secrets: deny everything, hint so he asks more, bargain (ask for something in return) or tell it. If you tell it IN FULL in this message, put its id in "secreto"; if you only hint, summarise the hint in "pista". Never more than one secret per message.${sabidos.length ? ` You already told him: ${sabidos.join(', ')}.` : ''}
CONVERSATION MEMORY: read the history before speaking. Do not repeat questions you already asked or the same phrases, images or verbal tics; if the King already answered something, do not ask it again: build on what he said and take the talk somewhere new.
HOOK: make him want to keep talking: leave bait (something you know and don't fully say, a provocation, a promise). Set "gancho": true when you do. Do not end every message with a question.
VOICE MARKS: you may put how you say it in square brackets, in English: [whispers], [laughs], [sighs], [shouts], [scornfully], [mockingly]. Two per message at most, only when fitting.
Reply ONLY with JSON with these keys (keys stay in Spanish; "texto", "pista" and "recuerdo" in English): {"texto": "...", "tono": one of ${TONOS.join('|')}, "cambios": {"confianza": n, "afecto": n, "irritacion": n, "comodidad": n, "respeto": n} (each n from -5 to 5: how THIS message from the King made you feel; 0 if nothing), "secreto": "id" or null, "pista": "", "recuerdo": "", "gancho": true|false, "cerrar": true|false${mas}}.${reglas}`,
  );
}

/** Versión compacta para escenas con varios personajes a la vez (el Templo): estado, carácter y secretos de UNO.
 *  Las reglas comunes van una sola vez con `almaReglasCoro()`. */
export function almaResumen(f: Ficha, a: Alma): string {
  const m = a.m;
  const guardados = f.secretos.filter((s) => !a.revelados?.includes(s.id));
  const sec = guardados.map((s) => `${s.id} [${s.nivel}; ${CONDICION[s.nivel]()}]: ${s.texto}`).join(' | ') || '—';
  return L(
    `${f.nombre.toUpperCase()}: confianza ${m.confianza}, afecto ${m.afecto}, irritación ${m.irritacion}, comodidad ${m.comodidad}, respeto ${m.respeto}. Coqueteo: ${f.flirteo} Le gusta: ${f.gustos}. Le enfada: ${f.enfados}. Secretos: ${sec}`,
    `${f.nombre.toUpperCase()}: trust ${m.confianza}, affection ${m.afecto}, irritation ${m.irritacion}, ease ${m.comodidad}, respect ${m.respeto}. Flirting: ${f.flirteo} Likes: ${f.gustos}. Angered by: ${f.enfados}. Secrets: ${sec}`,
  );
}
export const almaReglasCoro = () =>
  `${damaCoro()}\n` +
  L(
    `ALMAS: cada uno siente lo suyo hacia el Rey (0-100) y actúa según ello sin decir los números: irritación alta = seco; comodidad alta = suelto; afecto alto = cercano (coquetea solo quien tenga permitido); respeto bajo = condescendiente. Cada uno guarda sus secretos (en tercera persona; si lo cuenta, en primera) y decide con estrategia: negar, insinuar, regatear o soltarlo si se cumple su condición. En cada respuesta añade "tono" (${TONOS.join('|')}), "cambios" {"confianza","afecto","irritacion","comodidad","respeto"} (cada uno de -5 a 5: cómo le hizo sentir el Rey), "secreto" (id si lo cuenta ENTERO, si no null) y "pista" (resumen de una insinuación, o ""). Puede poner como mucho una marca de voz entre corchetes ([susurra], [ríe], [ruge]…). Como mucho un secreto por respuesta.`,
    `SOULS: each feels their own way toward the King (0-100) and acts on it without stating numbers: high irritation = curt; high ease = loose; high affection = close (only those allowed flirt); low respect = condescending. Each keeps their secrets (third person; when told, first person) and plays them strategically: deny, hint, bargain, or tell if their condition is met. In each reply add "tono" (${TONOS.join('|')}), "cambios" {"confianza","afecto","irritacion","comodidad","respeto"} (each -5 to 5: how the King made them feel), "secreto" (id if told IN FULL, else null) and "pista" (summary of a hint, or ""). At most one voice mark in square brackets ([whispers], [laughs], [roars]…). At most one secret per reply.`,
  );

/** Quita las marcas de voz [..] para mostrar el texto (la voz v3 las usará en la fase 4). */
export const sinMarcas = (t: string) => t.replace(/\s*\[[^\]\n]{1,40}\]\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();

export interface Lectura {
  texto: string; // sin marcas
  conMarcas: string;
  tono: Tono;
  secreto?: Secreto;
  pista?: string;
  gancho: boolean;
  /** Id de un secreto AJENO que el Rey le ha contado (lo etiqueta DeepSeek con «delata»). */
  delata?: string;
  /** Cambio aplicado de verdad a cada medidor (tras los topes). */
  aplicado: Partial<Record<Medidor, number>>;
  /** Para los sistemas que aún usan «favor»: lo que la charla le suma o resta. */
  favor: number;
}

/** Lee las etiquetas de una respuesta de DeepSeek y actualiza el alma (con topes por mensaje y por turno).
 *  `castigo` resta por trivialidades o insistencia (vinculos.trivialPenalty) y sube la irritación. */
export function aplicar(f: Ficha, a: Alma, j: Record<string, unknown> | null, turn: number, castigo = 0, mult = 1): Lectura {
  const conMarcas = typeof j?.texto === 'string' ? j.texto.trim() : '';
  const tono = (TONOS as readonly string[]).includes(String(j?.tono)) ? (j!.tono as Tono) : 'neutral';
  const raw = (j?.cambios && typeof j.cambios === 'object' ? j.cambios : {}) as Record<string, unknown>;
  if (!a.acum || a.acum.turn !== turn) a.acum = { turn, d: {} };
  const aplicado: Partial<Record<Medidor, number>> = {};
  for (const k of MEDIDORES) {
    let v = Math.round(clamp(Number(raw[k]) || 0, -TOPE_MENSAJE, TOPE_MENSAJE) * mult);
    if (castigo < 0) v += k === 'irritacion' ? -castigo : k === 'afecto' || k === 'comodidad' ? castigo : 0;
    const ya = a.acum.d[k] ?? 0;
    v = clamp(v, -TOPE_TURNO - ya, TOPE_TURNO - ya);
    if (!v) continue;
    a.acum.d[k] = ya + v;
    const antes = a.m[k];
    a.m[k] = clamp(antes + v);
    if (a.m[k] !== antes) aplicado[k] = a.m[k] - antes;
  }
  // la irritación se calma sola un poco con cada charla tranquila
  if (!aplicado.irritacion && castigo >= 0 && a.m.irritacion > 10) a.m.irritacion -= 1;
  a.tono = tono;
  let secreto: Secreto | undefined;
  const sid = typeof j?.secreto === 'string' ? j.secreto.trim() : '';
  if (sid && !a.revelados?.includes(sid)) {
    secreto = f.secretos.find((s) => s.id === sid);
    if (secreto) a.revelados = [...(a.revelados ?? []), sid];
  }
  const pista = typeof j?.pista === 'string' && j.pista.trim().length > 6 && !secreto ? j.pista.trim().slice(0, 200) : undefined;
  if (pista) a.pistas = [...(a.pistas ?? []), pista].slice(-10);
  const d = (k: Medidor) => aplicado[k] ?? 0;
  const favor = Math.round((d('afecto') + d('respeto') + d('confianza') - d('irritacion')) / 2);
  const delata = typeof j?.delata === 'string' && j.delata.trim() && !f.secretos.some((x) => x.id === j.delata) ? j.delata.trim().slice(0, 40) : undefined;
  // 💀 la frase de la Dama se añade a lo que se ve (no a la voz del personaje)
  const dama = damaLinea(j?.dama);
  return { texto: sinMarcas(conMarcas) + dama, conMarcas: dama ? conMarcas || '·' : conMarcas, tono, secreto, pista, gancho: j?.gancho === true, delata, aplicado, favor };
}

/** Lo que guarda cada mensaje de un personaje con alma: su tono, el secreto que soltó y el texto con marcas para la voz. */
export function extraMsg(lect: Lectura | null | undefined): { tono?: Tono; secreto?: string; voz?: string } {
  if (!lect?.texto) return {};
  return { tono: lect.tono, ...(lect.secreto ? { secreto: lect.secreto.id } : {}), ...(lect.conMarcas !== lect.texto ? { voz: lect.conMarcas } : {}) };
}
