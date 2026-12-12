// 🎬 MÓDULO TARANTINO: la película se rueda con guion, no a ciegas. Antes del primer cuadro, DeepSeek hace de director y
// escribe la BIBLIA de la escena (reparto con su vestuario fijo para toda la escena, el lugar, la luz, la paleta y el estilo);
// después, para cada tramo, el GUION DE PLANOS (qué plano, quién sale en cuadro y qué hace en cada toma). Cada cuadro se pinta
// con la biblia entera + su plano: el vestuario y las caras no cambian de un cuadro a otro. Se guarda en la partida (al volver
// a verla, la misma película).
import { L } from '../i18n';
import { askJson } from './galaxia/becquer';
import { gstate, save, type GState } from './galaxia/estado';
import { carasDisponibles, fichaCara } from './Ilustracion';

export interface Biblia {
  titulo: string; // título de la película (rótulo inicial)
  estilo: string; // dirección de arte común (en inglés, para el pintor)
  lugar: string; // el sitio, igual en todos los planos
  luz: string; // luz y paleta
  reparto: { key: string; nombre: string; aspecto: string; vestuario: string }[];
  extras: string; // gente sin nombre (criados, delegados…), siempre igual
  intimo?: boolean; // 🕯 aposentos: la desnudez y la intimidad de esa sala son suyas; los filtros de decoro no se aplican
  puesta: string; // 📐 plano de planta: dónde está cada uno (asientos, mesa, orientación) al empezar
}
export interface Plano {
  plano: string; // tipo de plano (en inglés)
  salen: string[]; // claves del reparto en cuadro
  accion: string; // qué se ve (en inglés)
  puesta: string; // dónde está cada uno en este momento (solo cambia si la narración mueve a alguien)
  camara: string; // desde dónde mira la cámara y a qué sitio de la planta apunta
  fuera?: string; // 📐 los del reparto que NO salen: dónde quedan respecto a la cámara (siguen en la sala, aunque no se vean)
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
/** Cuánta gente cabe en cada plano: cuanto más cerrado, menos (con más gente Gemini se lía: caras repetidas, manos de más). */
const tope = (plano: string) => (/extreme|insert|detail/i.test(plano) ? 1 : /close|two-shot|over-the-shoulder/i.test(plano) ? 2 : 3);
const REY_ROPA =
  'The Anarchist King: in private rooms or at breakfast a loose cream linen shirt, charcoal trousers and slippers, no cape or weapons; at formal affairs he may add a long dark coat or cape; arms only in martial scenes.';

/** 🧵 Vestuario de seguridad: nadie se queda sin ropa fija (con el campo vacío el pintor improvisa). */
const VESTUARIO_BASE: Record<string, string> = {
  'dama-recuerdo': 'a long dark high-necked dress with sleeves to the wrists and a grey wool shawl over the shoulders, fully covered',
  dama: 'a long dark high-necked dress with sleeves to the wrists and a grey wool shawl over the shoulders, fully covered',
};
const VESTUARIO_GENERICO = 'complete, sober gothic attire (coat, robe or armour) covering the whole body';
const vestuarioDe = (key: string, v?: string, intimo?: boolean) => (v && v.trim().length > 8 ? v.trim() : intimo ? 'sober nightwear fitting the moment' : (VESTUARIO_BASE[key] ?? VESTUARIO_GENERICO));

/** 🎭 La Dama es la cronista (la narradora): no es una invitada. Solo sale si el tramo la nombra. */
const ES_DAMA = (k: string) => k === 'dama' || k === 'dama-recuerdo';
const NOMBRA_DAMA = /\bdama\b|cronista|lady of remembrance|chronicler/i;

/** 🚫 Palabras que el guion no puede colar al pintor (desnudez, ropa a medias): se sustituyen por vestido completo. */
const INDECENTE = /\b(semi-?)?(nude|naked|undress\w*|unclothed|topless|bare[- ]?(chested|breasted|skinned|shoulders?)|lingerie|negligee|revealing|cleavage|half[- ]dressed|disrobe\w*|strip\w*)\b|\b(semi-?)?desnud\w*|\bsin ropa\b|\bescote\b|\bdesvestid\w*|\bsemidesnud\w*/gi;
export const sanea = (t: string, intimo?: boolean) => (intimo ? t : t.replace(INDECENTE, 'fully dressed'));

/** Quién puede salir en este plano: solo el reparto de la biblia, sin la Dama salvo que el pasaje la nombre, y con el tope del plano. */
export const dentro = (b: Biblia, plano: string, salen: unknown, pasaje: string): string[] => {
  const keys = new Set(b.reparto.map((x) => x.key));
  return (Array.isArray(salen) ? salen : [])
    .filter((k): k is string => typeof k === 'string' && keys.has(k) && (!ES_DAMA(k) || NOMBRA_DAMA.test(pasaje)))
    .slice(0, tope(plano));
};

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
- "lugar": the location in concrete visual detail (architecture, furniture, props), the same in every shot. "luz": light sources and colour palette. "estilo": the common art direction (one sentence). "extras": nameless people present. This is a PRIVATE scene (an intimate dinner among the cast): leave "extras" EMPTY unless the passage explicitly needs a servant, and then at most ONE discreet servant standing far in the background. No crowds, no courtiers, no guards.
- "puesta": the FIXED FLOOR PLAN for the whole film, like a director's staging diagram: the layout of the place (e.g. where the table is and which way it runs, where the hearth and the door are) and exactly where each cast member is (which seat, left/right of whom, standing or seated), as the text implies (at a banquet everyone is seated at the table). Everyone stays there unless the story moves them.
- "titulo": a short punchy film title in Spanish.
Reply ONLY JSON: {"titulo": "…", "estilo": "…", "lugar": "…", "luz": "…", "extras": "…", "puesta": "…", "reparto": [{"key": "…", "nombre": "…", "aspecto": "…", "vestuario": "…"}]}`,
      { scene_text_spanish: escena.slice(0, 3000), place_key: lugar, scene_title: titulo, cast: quienes.map((q) => ({ key: q.key, name: q.nombre, who: fichaCara(q.key).quien, fixed_looks: fichaCara(q.key).aspecto })) },
      1100,
    );
    const rep = Array.isArray(j?.reparto) ? (j!.reparto as Biblia['reparto']).filter((x) => x && typeof x.key === 'string' && quienes.some((q) => q.key === x.key)) : [];
    const b: Biblia | null =
      j && typeof j.lugar === 'string' && rep.length
        ? { titulo: String(j.titulo ?? titulo), estilo: String(j.estilo ?? ''), lugar: String(j.lugar), luz: String(j.luz ?? ''), extras: String(j.extras ?? ''), puesta: String(j.puesta ?? ''), reparto: rep.map((x) => ({ key: x.key, nombre: String(x.nombre ?? x.key), aspecto: fichaCara(x.key).aspecto || String(x.aspecto ?? ''), vestuario: vestuarioDe(x.key, x.vestuario, lugar === 'aposentos') })), intimo: lugar === 'aposentos' }
        : null;
    const g2 = gstate();
    if (g2 && b) (rodaje(g2, id).biblia = b), save();
    return b;
  });
}

/** El guion de planos de un tramo: un plano por toma, variado (no dos iguales seguidos), con quién sale y qué hace. */
export function guion(id: string, tramo: number, tomas: string[], b: Biblia, cambio?: string): Promise<Plano[] | null> {
  const g = gstate();
  if (!g) return Promise.resolve(null);
  const r = rodaje(g, id);
  if (r.guion[tramo]?.length === tomas.length) return Promise.resolve(r.guion[tramo]!);
  return una(`g_${id}_${tramo}`, async () => {
    const j = await askJson(
      `You are a film director in the style of Quentin Tarantino storyboarding a grimdark gothic scene, with strict CONTINUITY like a real film set. For EACH passage in "shots" (in order) give one shot:
- "plano": shot type, from: ${PLANOS}. The FIRST shot MUST be an "establishing wide shot" showing the whole staging (everyone at their places): it is the master shot of this chapter. After it favour CLOSE-UPS: at least two out of three of the remaining shots must be close-ups, extreme close-ups on the eyes, over-the-shoulder shots or detail inserts, framed on whoever acts or speaks (faces, hands, goblets); vary the types, never the same twice in a row.
- "puesta": where everyone is at this moment. The SEATS in "fixed_seats" NEVER change during the whole film: everyone is always at their own seat; if the passage has someone stand up, lean over or walk, they do it right beside their own seat and go back to it. Only describe the momentary posture (seated, leaning toward X, standing by their chair).
- "camara": PLAY WITH THE ENVIRONMENT like Tarantino: shoot through or past the set (over a candle flame, between goblets and dishes, past a chair back, through the smoke of the hearth, reflected in a polished surface, from under the table, with a doorway or a banner framing the shot), using ONLY the furniture and props of the bible's location; where the camera stands and what it aims at and what it aims at, referring to the staging (e.g. "from the foot of the table, aimed at the King's seat at the head, Vhorska at frame left"); respect the 180-degree rule between shots; close shots aim at the seat of whoever acts or speaks.
- "salen": keys from the cast visible in frame: max 1 in close-ups, extreme close-ups and detail inserts; max 2 in two-shots and over-the-shoulder shots; max 3 in wide shots.
- "fuera": the cast members NOT in frame and where they are in relation to the camera (e.g. "Vhorska stays seated at the left of the table, just outside the frame"): everyone in the cast is always present in the room at their seat, in perspective, even when the camera does not show them.
- "accion": 40-70 words in English: exactly what we see, poses, gestures, expressions, objects, following the passage literally and consistent with "puesta"; describe people by name, NEVER their faces or clothes (fixed in the bible).
Reply ONLY JSON: {"planos": [{"plano": "…", "puesta": "…", "camara": "…", "salen": ["key"], "fuera": "…", "accion": "…"}]}`,
      { cast: b.reparto.map((x) => ({ key: x.key, name: x.nombre })), place: b.lugar, fixed_seats: b.puesta, ...(cambio ? { last_postures: cambio } : {}), shots: tomas.map((t, i) => ({ n: i + 1, passage_spanish: t })) },
      1400,
    );
    const ps = Array.isArray(j?.planos) ? (j!.planos as Plano[]) : [];
    const out =
      ps.length >= tomas.length
        ? ps.slice(0, tomas.length).map((p, i) => ({ plano: String(p.plano ?? 'medium shot'), puesta: String(p.puesta ?? ''), camara: String(p.camara ?? ''), salen: dentro(b, String(p.plano ?? ''), p.salen, tomas[i] ?? ''), fuera: String(p.fuera ?? ''), accion: sanea(String(p.accion ?? ''), b.intimo) }))
        : null;
    const g2 = gstate();
    if (g2 && out) (rodaje(g2, id).guion[tramo] = out), save();
    return out;
  });
}

/** 🚫 Lista de exclusión fija de todo encargo: decoro, época y fallos típicos del pintor. */
const EXCLUIR =
  'EXCLUDE: every person fully clothed in the outfit given, no nudity, no bare torsos, no lingerie, no cleavage, no sensual poses; no modern objects (phones, glasses, plastic, logos); no text or captions; no duplicated people, extra limbs or fingers; no characters outside the cast. The Lady of Remembrance is the chronicler and never sits at a banquet unless the passage names her.';

/** 🕯 En los aposentos la intimidad es de la sala: desnudez artística y sugerida (sábanas, sombras, luz de vela), nunca explícita. */
const EXCLUIR_INTIMO =
  'EXCLUDE: tasteful, painterly intimacy only (candlelight, shadows, sheets, implied rather than shown), nothing sexually explicit; no modern objects; no text or captions; no duplicated people, extra limbs or fingers; no characters outside the cast.';

/** Lo que se le pide al pintor para un plano: la biblia entera (lugar, luz, quién sale con su aspecto y su vestuario) + el plano. */
export function encargo(b: Biblia, p: Plano): { texto: string; caras: string[] } {
  const salen = b.reparto.filter((x) => p.salen.includes(x.key));
  const fuera = b.reparto.filter((x) => !p.salen.includes(x.key));
  const texto = [
    `${p.plano.toUpperCase()}. ${p.accion}`,
    p.camara ? `Camera: ${p.camara}` : '',
    // 🏷 etiqueta de perspectiva: los que no salen siguen en la sala, en su sitio, aunque la cámara no los enseñe
    fuera.length ? `PERSPECTIVE TAG: everyone in the cast is always present in the room at their fixed place and the framing, depth and eyelines must respect it, even those outside the frame: ${fuera.map((x) => x.nombre).join(', ')}${p.fuera ? ` (${p.fuera})` : ''}. Do NOT paint them in this image unless listed in frame; the shot must be composed as seen from the camera's real position in the room.` : '',
    `Fixed seats for the whole film (never change them): ${b.puesta}`,
    p.puesta ? `Postures right now: ${p.puesta}` : '',
    `Location (identical in every shot of this film): ${b.lugar}`,
    `Light and palette: ${b.luz}. ${b.estilo}`,
    salen.length ? `In frame, each EXACTLY as in every other shot: ${salen.map((x) => `${x.nombre} — looks: ${x.aspecto}${x.vestuario ? `; wearing: ${x.vestuario}` : ''}`).join(' | ')}` : '',
    b.extras && /establishing|wide/i.test(p.plano) ? `Background extras (at most one, far back, out of focus): ${b.extras}` : 'No other people in the room besides the cast: no servants, courtiers or crowd in this image.',
    'Each named character appears exactly ONCE in the image (never duplicated); nobody else with a name is present.',
    b.intimo ? EXCLUIR_INTIMO : EXCLUIR,
  ]
    .filter(Boolean)
    .join('\n');
  return { texto, caras: salen.map((x) => x.key) };
}

/** 📐 Dónde quedó cada uno al acabar un tramo (para que el siguiente empiece desde ahí). */
export const puestaFinal = (id: string, tramo: number): string | undefined => {
  const g = gstate();
  return g ? rodaje(g, id).guion[tramo]?.at(-1)?.puesta || undefined : undefined;
};
/** 🎬 El algoritmo Tarantino para un cuadro suelto (el final de una velada, una noche, una fiesta, el Coliseo…): si es de una
 *  película ya rodada, su biblia y su plano maestro; si no, una mini biblia (lugar, asientos, vestuario, luz) y un plano. */
export async function fotoFija(texto: string, opts: { rodaje?: string; estancia?: string } = {}): Promise<{ texto: string; caras: string[]; previa?: string } | null> {
  const g = gstate();
  if (!g) return null;
  const b0 = opts.rodaje ? rodaje(g, opts.rodaje).biblia : undefined;
  if (b0) {
    const p = (await guion(opts.rodaje!, 99, [texto.slice(-1500)], b0))?.[0];
    const ilus = (g as GState & { ilus?: Record<string, string | 0> }).ilus ?? {};
    const maestro = Object.entries(ilus).find(([k, v]) => v && k.startsWith(`peli_${opts.rodaje}_0_0`))?.[1];
    return p ? { ...encargo(b0, p), previa: maestro || undefined } : null;
  }
  const j = await askJson(
    `You are a film director in the style of Quentin Tarantino framing ONE still of a grimdark gothic Warhammer 40,000 tale (Spanish passage). Choose its single most striking visual moment and stage it with care. In English. Characters with a reference portrait are in "con_retrato" (key → who and fixed looks): use their keys if they appear. Reply ONLY JSON:
{"lugar": "the place in concrete detail", "luz": "light and palette", "estilo": "one line of art direction", "puesta": "exact staging: where each person is (seat, side, standing/seated) and the layout", "extras": "nameless people: none by default, at most one discreet one in a private scene", "reparto": [{"key": "…", "nombre": "…", "vestuario": "one precise outfit fitting the moment (leave empty for key dama)"}], "plano": "shot type (wide, medium, two-shot, over-the-shoulder, close-up, low angle…)", "camara": "where the camera stands and what it aims at", "salen": ["keys in frame, max 3"], "accion": "40-70 words: exactly what we see, by name, never describing faces"} (salen: max 1 in close-ups and inserts, max 2 in two-shots)
${REY_ROPA}`,
    { pasaje: texto.slice(0, 3000), con_retrato: carasDisponibles(), ...(opts.estancia ? { lugar_del_palacio: opts.estancia } : {}) },
    900,
  );
  if (!j || typeof j.accion !== 'string') return null;
  const disp = carasDisponibles();
  const rep = (Array.isArray(j.reparto) ? (j.reparto as { key?: string; nombre?: string; vestuario?: string }[]) : []).filter((x) => x?.key && x.key in disp);
  const b: Biblia = {
    titulo: '',
    estilo: String(j.estilo ?? ''),
    lugar: String(j.lugar ?? ''),
    luz: String(j.luz ?? ''),
    extras: String(j.extras ?? ''),
    puesta: String(j.puesta ?? ''),
    reparto: rep.map((x) => ({ key: x.key!, nombre: String(x.nombre ?? x.key), aspecto: fichaCara(x.key!).aspecto, vestuario: vestuarioDe(x.key!, x.vestuario, opts.estancia === 'aposentos') })),
    intimo: opts.estancia === 'aposentos',
  };
  const salen = (Array.isArray(j.salen) ? j.salen : []).filter((k): k is string => typeof k === 'string' && rep.some((x) => x.key === k)).slice(0, tope(String(j.plano ?? '')));
  return encargo(b, { plano: String(j.plano ?? 'medium shot'), camara: String(j.camara ?? ''), puesta: '', salen, accion: j.accion });
}
/** Los rótulos de capítulo, a lo Tarantino. */
export const capitulo = (n: number, nombre: string) => L(`CAPÍTULO ${['UNO', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO'][n] ?? n + 1}: ${nombre.toUpperCase()}`, `CHAPTER ${['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT'][n] ?? n + 1}: ${nombre.toUpperCase()}`);
