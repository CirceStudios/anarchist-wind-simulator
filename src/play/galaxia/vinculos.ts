// 🜏 Vínculos: cuanto más hablas con alguien, más honda es la relación (no necesariamente buena).
// La hondura amplifica lo que cada conversación suma o resta: con un viejo conocido, un acierto vale el doble… y un insulto, también.
// Sin importaciones: lo usan el Templo (fuera de la Cruzada), los caudillos, la Llama Negra y Circe.

export interface Bond {
  n: number; // conversaciones
  depth: number; // 0..100
  turn: number; // turno de la última
  inTurn: number; // cuántas en ese turno
}
export const freshBond = (): Bond => ({ n: 0, depth: 0, turn: -1, inTurn: 0 });
export const bondMult = (b?: Bond) => 1 + Math.min(100, b?.depth ?? 0) / 100;
export function bondLabel(depth: number): string {
  if (depth < 8) return 'desconocidos';
  if (depth < 25) return 'conocidos';
  if (depth < 50) return 'trato frecuente';
  if (depth < 80) return 'vínculo hondo';
  return 'inseparables';
}
/** Más de este número de conversaciones en un mismo turno empieza a hacerles perder el tiempo. */
export const PATIENCE = 3;
const EMPTY = /^(hola|holi|hey|ey|buenas|qué tal|que tal|ok|vale|sí|si|no|jaja+|jeje+|xd|test|prueba|\?+|\.+)[\s!.?¡¿]*$/i;

/** Antes de juzgar: lo vacío o lo insistente resta por sí solo (aunque al modelo le haga gracia). */
export function trivialPenalty(b: Bond, text: string, turn: number): { pen: number; why?: string } {
  if (b.turn !== turn) {
    b.turn = turn;
    b.inTurn = 0;
  }
  b.inTurn += 1;
  const t = text.trim();
  let pen = 0;
  let why: string | undefined;
  if (t.length < 10 || EMPTY.test(t)) {
    pen -= 1;
    why = 'trivialidad';
  }
  if (b.inTurn > PATIENCE) {
    pen -= b.inTurn - PATIENCE;
    why = 'les haces perder el tiempo (demasiadas veces este turno)';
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
export const MEM_PROMPT = `CHARLA VIVA: no hables solo de la partida. Interésate también por EL REY como persona: su historia, su pasado, de dónde viene, qué le mueve, qué siente, qué le preocupa, sus gustos. De vez en cuando (no en cada mensaje: casi nunca termines con una pregunta) pregúntale algo de sí mismo, a tu manera y según tu carácter, y saca lo que ya sabes de él ("lo_que_sabes_del_rey") cuando venga a cuento. No inventes nada de su vida: usa solo lo que él te cuente. Si en este mensaje te cuenta algo NUEVO de sí mismo (no de la partida), resúmelo en "recuerdo" (una frase en tercera persona); si no, deja "recuerdo" vacío.`;
/** Para los canales de intercom: el personaje puede dar la conversación por terminada. */
export const CLOSE_PROMPT = `CIERRE: no alargues la charla por alargarla. Si la conversación ha llegado a su fin (el Rey se despide o da las gracias, ya está todo dicho, se repite, o te aburre o te ofende), despídete en una frase en tu estilo, SIN hacer ninguna pregunta, y pon "cerrar": true: cortas el canal hasta el turno que viene. Si no, "cerrar": false.`;
