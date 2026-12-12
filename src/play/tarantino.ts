// 🎬 MÓDULO TARANTINO: la película se rueda con guion, no a ciegas. Antes del primer cuadro, DeepSeek hace de director y
// escribe la BIBLIA de la escena (reparto con su vestuario fijo para toda la escena, el lugar, la luz, la paleta y el estilo);
// después, para cada tramo, el GUION DE PLANOS (qué plano, quién sale en cuadro y qué hace en cada toma). Cada cuadro se pinta
// con la biblia entera + su plano: el vestuario y las caras no cambian de un cuadro a otro. Se guarda en la partida (al volver
// a verla, la misma película).
import { L } from '../i18n';
import { askJson } from './galaxia/becquer';
import { gstate, save, type GState } from './galaxia/estado';
import { fichaCara } from './Ilustracion';

export interface Biblia {
  titulo: string; // título de la película (rótulo inicial)
  estilo: string; // dirección de arte común (en inglés, para el pintor)
  lugar: string; // el sitio, igual en todos los planos
  luz: string; // luz y paleta
  reparto: { key: string; nombre: string; aspecto: string; vestuario: string }[];
  extras: string; // gente sin nombre (criados, delegados…), siempre igual
}
export interface Plano {
  plano: string; // tipo de plano (en inglés)
  salen: string[]; // claves del reparto en cuadro
  accion: string; // qué se ve (en inglés)
}
interface Rodaje {
  biblia?: Biblia | null;
  guion: Record<number, Plano[] | null>;
}
const rodajes = (g: GState) => ((g as GState & { cine?: Record<string, Rodaje> }).cine ??= {});
const rodaje = (g: GState, id: string) => (rodajes(g)[id] ??= { guion: {} });
const enCurso = new Map<string, Promise<unknown>>();
const una = <T>(k: string, f: () => Promise<T>): Promise<T> => {
  if (!enCurso.has(k)) enCurso.set(k, f().finally(() => setTimeout(() => enCurso.delete(k), 500)));
  return enCurso.get(k) as Promise<T>;
};

const PLANOS = 'establishing wide shot, medium shot, two-shot, over-the-shoulder shot, close-up, extreme close-up on the eyes, detail insert shot (hands, a goblet, a weapon), low-angle hero shot, overhead (god’s-eye) shot, trunk shot from below';
const REY_ROPA =
  'The Anarchist King: in private rooms or at breakfast a loose cream linen shirt, charcoal trousers and slippers, no cape or weapons; at formal affairs he may add a long dark coat or cape; arms only in martial scenes.';

/** La biblia de la escena: una vez por película. `escena`: el primer tramo (y lo que haya); `quienes`: claves de retrato y nombre. */
export function biblia(id: string, escena: string, quienes: { key: string; nombre: string }[], lugar: string, titulo: string): Promise<Biblia | null> {
  const g = gstate();
  if (!g) return Promise.resolve(null);
  const r = rodaje(g, id);
  if (r.biblia !== undefined) return Promise.resolve(r.biblia);
  return una(`b_${id}`, async () => {
    const j = await askJson(
      `You are a film director in the style of Quentin Tarantino (bold framing, strong colours, chapter structure, grimdark gothic Warhammer 40,000 world). Before shooting, write the PRODUCTION BIBLE for this scene so that every shot is consistent. In English. Rules:
- "reparto": one entry per character given in "cast" (same keys). "aspecto": keep EXACTLY the given fixed looks (do not invent other hair, skin or faces). "vestuario": ONE precise outfit for the whole scene (colours, fabric, pieces, jewellery), fitting the place and moment; for the key "dama" leave vestuario empty (set elsewhere). ${REY_ROPA}
- "lugar": the location in concrete visual detail (architecture, furniture, props), the same in every shot. "luz": light sources and colour palette. "estilo": the common art direction (one sentence). "extras": nameless people present, if any, with a fixed look.
- "titulo": a short punchy film title in Spanish.
Reply ONLY JSON: {"titulo": "…", "estilo": "…", "lugar": "…", "luz": "…", "extras": "…", "reparto": [{"key": "…", "nombre": "…", "aspecto": "…", "vestuario": "…"}]}`,
      { scene_text_spanish: escena.slice(0, 3000), place_key: lugar, scene_title: titulo, cast: quienes.map((q) => ({ key: q.key, name: q.nombre, who: fichaCara(q.key).quien, fixed_looks: fichaCara(q.key).aspecto })) },
      1100,
    );
    const rep = Array.isArray(j?.reparto) ? (j!.reparto as Biblia['reparto']).filter((x) => x && typeof x.key === 'string' && quienes.some((q) => q.key === x.key)) : [];
    const b: Biblia | null =
      j && typeof j.lugar === 'string' && rep.length
        ? { titulo: String(j.titulo ?? titulo), estilo: String(j.estilo ?? ''), lugar: String(j.lugar), luz: String(j.luz ?? ''), extras: String(j.extras ?? ''), reparto: rep.map((x) => ({ key: x.key, nombre: String(x.nombre ?? x.key), aspecto: fichaCara(x.key).aspecto || String(x.aspecto ?? ''), vestuario: String(x.vestuario ?? '') })) }
        : null;
    const g2 = gstate();
    if (g2 && b) (rodaje(g2, id).biblia = b), save();
    return b;
  });
}

/** El guion de planos de un tramo: un plano por toma, variado (no dos iguales seguidos), con quién sale y qué hace. */
export function guion(id: string, tramo: number, tomas: string[], b: Biblia): Promise<Plano[] | null> {
  const g = gstate();
  if (!g) return Promise.resolve(null);
  const r = rodaje(g, id);
  if (r.guion[tramo]?.length === tomas.length) return Promise.resolve(r.guion[tramo]!);
  return una(`g_${id}_${tramo}`, async () => {
    const j = await askJson(
      `You are a film director in the style of Quentin Tarantino storyboarding a grimdark gothic scene. For EACH passage in "shots" (in order) give one shot: "plano" (choose from: ${PLANOS}; vary them, never the same type twice in a row, start a chapter with an establishing or striking shot), "salen" (keys from the cast who are visible in frame; only those the passage is about, max 3), "accion" (40-70 words in English: exactly what we see, poses, gestures, expressions and objects, following the passage literally; describe people by name, NEVER describe their faces or clothes, that is fixed in the bible). Reply ONLY JSON: {"planos": [{"plano": "…", "salen": ["key"], "accion": "…"}]}`,
      { cast: b.reparto.map((x) => ({ key: x.key, name: x.nombre })), place: b.lugar, shots: tomas.map((t, i) => ({ n: i + 1, passage_spanish: t })) },
      1400,
    );
    const ps = Array.isArray(j?.planos) ? (j!.planos as Plano[]) : [];
    const keys = new Set(b.reparto.map((x) => x.key));
    const out =
      ps.length >= tomas.length
        ? ps.slice(0, tomas.length).map((p) => ({ plano: String(p.plano ?? 'medium shot'), salen: (Array.isArray(p.salen) ? p.salen : []).filter((k): k is string => typeof k === 'string' && keys.has(k)).slice(0, 3), accion: String(p.accion ?? '') }))
        : null;
    const g2 = gstate();
    if (g2 && out) (rodaje(g2, id).guion[tramo] = out), save();
    return out;
  });
}

/** Lo que se le pide al pintor para un plano: la biblia entera (lugar, luz, quién sale con su aspecto y su vestuario) + el plano. */
export function encargo(b: Biblia, p: Plano): { texto: string; caras: string[] } {
  const salen = b.reparto.filter((x) => p.salen.includes(x.key));
  const texto = [
    `${p.plano.toUpperCase()}. ${p.accion}`,
    `Location (identical in every shot of this film): ${b.lugar}`,
    `Light and palette: ${b.luz}. ${b.estilo}`,
    salen.length ? `In frame, each EXACTLY as in every other shot: ${salen.map((x) => `${x.nombre} — looks: ${x.aspecto}${x.vestuario ? `; wearing: ${x.vestuario}` : ''}`).join(' | ')}` : '',
    b.extras ? `Background extras: ${b.extras}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  return { texto, caras: salen.map((x) => x.key) };
}

/** Los rótulos de capítulo, a lo Tarantino. */
export const capitulo = (n: number, nombre: string) => L(`CAPÍTULO ${['UNO', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO'][n] ?? n + 1}: ${nombre.toUpperCase()}`, `CHAPTER ${['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT'][n] ?? n + 1}: ${nombre.toUpperCase()}`);
