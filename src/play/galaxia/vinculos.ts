// 🜏 Vínculos: cuanto más hablas con alguien, más honda es la relación (no necesariamente buena).
// La hondura amplifica lo que cada conversación suma o resta: con un viejo conocido, un acierto vale el doble… y un insulto, también.
// Sin importaciones: lo usan el Templo (fuera de la Cruzada), los caudillos, la Llama Negra y Circe.

import { L } from '../../i18n';

export interface Bond {
  n: number; // conversaciones
  depth: number; // 0..100
  turn: number; // turno de la última
  inTurn: number; // cuántas en ese turno
}
export const freshBond = (): Bond => ({ n: 0, depth: 0, turn: -1, inTurn: 0 });
export const bondMult = (b?: Bond) => 1 + Math.min(100, b?.depth ?? 0) / 100;
export function bondLabel(depth: number): string {
  if (depth < 8) return L('desconocidos', 'strangers');
  if (depth < 25) return L('conocidos', 'acquaintances');
  if (depth < 50) return L('trato frecuente', 'frequent contact');
  if (depth < 80) return L('vínculo hondo', 'deep bond');
  return L('inseparables', 'inseparable');
}
/** Más de este número de mensajes vacíos en un mismo turno empieza a hacerles perder el tiempo. */
export const PATIENCE = 3;
/** Una charla con sustancia no cansa: solo a partir de tantos mensajes en un turno se nota la insistencia. */
export const PATIENCE_LONG = 14;
const EMPTY = /^(hola|holi|hey|ey|hi|hello|sup|yo|buenas|qué tal|que tal|ok|okay|vale|sí|si|yes|yeah|no|nope|thanks|thx|gracias|jaja+|jeje+|haha+|hehe+|xd|test|prueba|\?+|\.+)[\s!.?¡¿]*$/i;

/** Antes de juzgar: lo vacío o lo insistente resta por sí solo (aunque al modelo le haga gracia). */
export function trivialPenalty(b: Bond, text: string, turn: number): { pen: number; why?: string } {
  const bb = b as Bond & { emptyInTurn?: number };
  if (b.turn !== turn) {
    b.turn = turn;
    b.inTurn = 0;
    bb.emptyInTurn = 0;
  }
  b.inTurn += 1;
  const t = text.trim();
  let pen = 0;
  let why: string | undefined;
  // alargar una buena conversación no resta: lo que cansa es lo vacío repetido (o una avalancha de mensajes)
  if (t.length < 10 || EMPTY.test(t)) {
    bb.emptyInTurn = (bb.emptyInTurn ?? 0) + 1;
    pen -= 1;
    why = L('trivialidad', 'triviality');
    if (bb.emptyInTurn > PATIENCE) {
      pen -= 1;
      why = L('les haces perder el tiempo (mensajes vacíos)', 'you are wasting their time (empty messages)');
    }
  } else if (b.inTurn > PATIENCE_LONG) {
    pen -= 1;
    why = L('les haces perder el tiempo (demasiadas veces este turno)', 'you are wasting their time (too many messages this turn)');
  }
  return { pen, why };
}
/** Después: el juicio del personaje se amplifica con la hondura del vínculo, y el vínculo se ahonda. Devuelve el cambio a aplicar. */
export function settle(b: Bond, judged: number, cap: number): number {
  const j = Math.max(-cap, Math.min(cap, Math.round(judged)));
  const delta = Math.round(j * bondMult(b));
  b.n += 1;
  b.depth = Math.min(100, b.depth + (Math.abs(j) >= 2 ? 4 : 2));
  return delta;
}

// ───────── memoria: lo que el Rey cuenta de sí mismo ─────────
export const MEM_MAX = 14;
/** Guarda un recuerdo nuevo (sin repetir) y devuelve la lista. */
export function remember(list: string[] | undefined, fact: unknown): string[] {
  const f = typeof fact === 'string' ? fact.trim().replace(/\s+/g, ' ').slice(0, 180) : '';
  const l = list ?? [];
  if (f.length < 8 || l.some((x) => x.toLowerCase() === f.toLowerCase())) return l;
  return [...l, f].slice(-MEM_MAX);
}
/** Instrucción común: chats vivos, que se interesen por él como persona y recuerden su historia. */
export const MEM_PROMPT = () =>
  L(
    `CHARLA VIVA: no hables solo de la partida. Interésate también por EL REY como persona: su historia, su pasado, de dónde viene, qué le mueve, qué siente, qué le preocupa, sus gustos. De vez en cuando (no en cada mensaje: casi nunca termines con una pregunta) pregúntale algo de sí mismo, a tu manera y según tu carácter, y saca lo que ya sabes de él ("lo_que_sabes_del_rey") cuando venga a cuento. No inventes nada de su vida: usa solo lo que él te cuente. Si en este mensaje te cuenta algo NUEVO de sí mismo (no de la partida), resúmelo en "recuerdo" (una frase en tercera persona); si no, deja "recuerdo" vacío.`,
    `LIVELY CONVERSATION: do not talk only about the campaign. Take an interest in THE KING as a person: his history, his past, where he comes from, what drives him, what he feels, what worries him, his tastes. Every now and then (not in every message: almost never end with a question) ask him something about himself, in your own style, and bring up what you already know ("lo_que_sabes_del_rey") when fitting. Never invent anything about his life: only use what he tells you. If in this message he shares something NEW about himself (not the game), summarize it in "recuerdo" (one third-person sentence in English); otherwise leave "recuerdo" empty.`,
  );
/** Para los canales de intercom: el personaje puede dar la conversación por terminada. */
export const CLOSE_PROMPT = () =>
  L(
    `CIERRE: no alargues la charla por alargarla. Si la conversación ha llegado a su fin (el Rey se despide o da las gracias, ya está todo dicho, se repite, o te aburre o te ofende), despídete en una frase en tu estilo, SIN hacer ninguna pregunta, y pon "cerrar": true: cortas el canal hasta el turno que viene. Si no, "cerrar": false.`,
    `CLOSING: do not drag the chat out for nothing. If the conversation has reached a natural end (the King says goodbye or thanks, everything is said, he repeats himself, or bores/offends you), bid farewell in one in-character sentence with NO question, and set "cerrar": true to close the channel until next turn. Otherwise "cerrar": false.`,
  );
