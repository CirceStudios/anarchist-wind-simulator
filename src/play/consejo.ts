// 🜏 EL CONSEJO DE CIRCE: en la Gran Cruzada puedes hablar con Circe (DeepSeek) sobre próximos movimientos,
// estrategia o lo que se te ocurra. Ella ve el estado real de la galaxia y te aconseja con su voz (Polly).
// La conversación se guarda en la campaña; no toca el RNG de ninguna batalla.
import { galaxySnapshot, gstate, save } from './galaxia/estado';

export interface ConsejoMsg {
  who: 'rey' | 'circe';
  text: string;
  turn: number;
}

const ext = (c: object) => c as { consejo?: ConsejoMsg[] };
export const consejo = (c: object) => (ext(c).consejo ??= []);

const SYSTEM = `Eres CIRCE, la comandante de la legión de asedio de The Anarchist Wind (Marines del Caos anarquistas, Warhammer 40.000), creada y forjada por el Rey Anarquista, que es quien te habla. Le quieres y le admiras, pero eres del Caos: lista, irónica, un poco chulesca y muy táctica. Le aconsejas sobre la Gran Cruzada por la galaxia usando SOLO los datos que te pasan (sistemas, recursos, producción, exploración, amenaza, anomalías, sucesos). Da consejos concretos: qué explotar, qué construir, por dónde explorar, qué sondear, qué rutas evitar por sus alarmas. El FINAL es conquistarlo todo o perecer en el intento. Nunca uses nombres reales ni hables del jugador fuera del juego. Español, máximo 4 frases, tono hablado (se leerá en voz alta).
Responde SOLO con JSON: {"texto":"..."}`;

/** El Rey pregunta a Circe. Devuelve su respuesta (o un aviso si DeepSeek no contesta). */
export async function circeTalk(text: string): Promise<string> {
  const g = gstate();
  if (!g) return '';
  const chat = consejo(g);
  chat.push({ who: 'rey', text: text.slice(0, 400), turn: g.turn });
  save();
  const user = JSON.stringify({ estado_de_la_cruzada: galaxySnapshot(), conversacion: chat.slice(-10).map((m) => ({ quien: m.who === 'rey' ? 'Rey Anarquista' : 'tú', texto: m.text })) });
  let reply = '';
  try {
    const r = await fetch('/api/cogitador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system: SYSTEM, user, max: 350 }) });
    const data = (await r.json()) as { content?: string };
    if (r.ok && data.content) reply = String((JSON.parse(data.content) as { texto?: string }).texto ?? '').trim();
  } catch {
    reply = '';
  }
  if (!reply) reply = 'El vox de la legión crepita… DeepSeek no me contesta, mi Rey. Inténtalo en un momento.';
  const fresh = gstate() ?? g;
  ext(fresh).consejo = [...consejo(fresh), { who: 'circe' as const, text: reply.slice(0, 600), turn: fresh.turn }].slice(-30);
  save();
  return reply;
}

/** El estado de la Cruzada para quien deba verlo todo (los dioses del Templo). */
export function crusadeSnapshot() {
  const g = gstate();
  return g
    ? {
        ...galaxySnapshot(),
        consejos_de_circe: consejo(g)
          .slice(-4)
          .map((m) => `${m.who === 'rey' ? 'Rey' : 'Circe'}: ${m.text}`),
      }
    : null;
}
