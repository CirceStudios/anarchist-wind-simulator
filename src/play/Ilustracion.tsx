// 🎨 ILUSTRACIONES DE LA PARTIDA: cualquier texto narrado (una noche, una escena de palacio, una rima o un capítulo de
// la Dama) puede tener su cuadro. DeepSeek elige el momento más fuerte y lo describe para el pintor; Gemini lo pinta
// con el estilo de las estancias y con los retratos de quienes salen (para que sean ellos). Se pinta solo cuando
// alguien lo mira, una vez: el servidor lo guarda en data/retratos/ y la partida recuerda la URL.
import { useEffect, useState } from 'react';
import { L } from '../i18n';
import { askJson } from './galaxia/becquer';
import { gstate, save, type GState } from './galaxia/estado';

/** Los personajes con retrato (public/retratos/<clave>.jpg) que pueden salir en una escena. */
const CARAS: Record<string, string> = {
  rey: 'the Anarchist King (the player), a tall wiry man in his late fifties with a weathered face, deep-set blue eyes, long tangled salt-and-pepper curls and gray stubble',
  circe: 'Circe, his daughter, Chaos siege commander',
  cogitadora: 'the Cursed Cogitator, a female commissar-machine',
  llama: 'Vhorska, Lady of the Pyre, fire-cult warlord',
  dama: 'the Lady, the King’s beloved, mother of Circe and chronicler of the Realm',
  ysolda: 'Ysolda, the old archivist of the Assembly',
  imperio: 'Lord Governor Augustus Bombast of the Imperium',
  tau: 'the T’au Commander',
  orkos: 'the Ork Warboss',
  morvax: 'Morvax Rust-Crown, the Pirate God',
};
const ilus = (g: GState) => ((g as GState & { ilus?: Record<string, string | 0> }).ilus ??= {});
const caidas = new Map<string, number>(); // id → cuándo falló el servicio (solo en esta pestaña)
const ESPERA_CAIDA = 60_000;
const enCurso = new WeakMap<GState, Map<string, Promise<string | null>>>();
type Direccion = { estancia: string; caras: string[] };
/** 💀 Cómo se pinta a la Dama (Reino del Olvido): su cara, la del retrato; su ropa, según dónde esté. */
export const damaAspecto = (intimo: boolean) =>
  `The Lady (match her reference portrait's face, not its clothes): an ageless woman with deathly pale, almost white porcelain skin, very large dark, almost black irises with a thin visible rim of white around them and a soft catchlight (deep and tender, not demonic; never fully black eyes), thin dark tear-lines on her cheeks, dark lips, long flowing black hair. She is always dark: only black, deep crimson and dark bronze, never bright colours. ${
    intimo
      ? 'In the private chambers she is very sensual and seductive: a sheer black silk and lace gown with a plunging neckline and a high slit, bare pale shoulders, hair loose, a languid confident pose; alluring and elegant, suggestive but tasteful, no nudity.'
      : 'In public she is a noble dark lady: a high-collared black gown with dark bronze filigree, or her ornate black-and-bronze armour, the halo of black iron spikes behind her head; regal, serene, dignified.'
  }`;

/** 🎬 Para las películas: quién está en la escena (claves de retrato), en qué estancia y el cuadro anterior (misma gente, mismo sitio). */
export type Reparto = { presentes: string[]; forzar?: string[]; estancia?: string; previa?: string };
export async function pintarIlustracion(id: string, texto: string, direccion?: Direccion, reparto?: Reparto): Promise<string | null> {
  const g = gstate();
  if (!g) return null;
  const ya = ilus(g)[id];
  if (ya) return ya;
  if (Date.now() - (caidas.get(id) ?? -Infinity) < ESPERA_CAIDA) return null; // cayó hace nada: no insistir todavía
  const d = direccion ? null : await askJson(
    'You turn a passage of a dark sci-fi tale (Spanish) into ONE painting. Choose its single most striking, visual moment and describe it for a painter in English, 60-110 words: place, light, who is there and what they do, mood. Characters who have a reference portrait are listed in "con_retrato": if any of them appear in that moment, return their keys (max 3, most important first) and describe them by role, not by looks (and do not describe the Lady’s clothes). "intimo": true only if the moment happens in private chambers or a bedroom, at night, intimate; false if it is in public, at court, a banquet, a ceremony, the assembly, a battle or any shared space. Never mention text, letters or real people. Reply ONLY JSON: {"escena": "…", "caras": ["key", …], "intimo": false}',
    reparto
      ? {
          pasaje: texto.slice(0, 3500),
          con_retrato: Object.fromEntries(Object.entries(CARAS).filter(([k]) => reparto.presentes.includes(k))),
          regla: 'ONLY the characters in con_retrato (and nameless extras) are in this scene: return their keys if they appear; never add other named characters. Keep everyone looking the same as in the previous shots.',
          salen_seguro: reparto.forzar?.length ? `These characters are named in this passage and MUST be in the painting, doing what the passage says: ${reparto.forzar.join(', ')}` : undefined,
        }
      : { pasaje: texto.slice(0, 3500), con_retrato: CARAS },
    400,
  );
  const escena = direccion ? texto : typeof d?.escena === 'string' ? d.escena.trim() : '';
  if (escena.length < 20) return null;
  const caras = direccion?.caras ?? [...new Set([...(reparto?.forzar ?? []), ...(Array.isArray(d?.caras) ? d.caras : [])])].filter((c): c is string => typeof c === 'string' && c in CARAS && (!reparto || reparto.presentes.includes(c))).slice(0, 3);
  // 💀 Reino del Olvido: la Dama siempre oscura, pálida y con los ojos del todo negros; muy sensual en los aposentos, una dama en público
  const intimo = direccion ? direccion.estancia === 'aposentos' : reparto?.estancia === 'aposentos' || d?.intimo === true;
  const dama = caras.includes('dama') ? `${damaAspecto(intimo)} ` : '';
  const prompt = caras.includes('rey')
    ? `${dama}${CARAS.rey}. Match his portrait, not its clothes. For chambers or breakfast he wears a loose cream linen shirt, charcoal trousers and slippers, without a cape or arms. For formal affairs he may wear a cape; his energy bow and chainsword are reserved for campaigns, duels or explicitly martial ceremony. ${escena}`
    : `${dama}${escena}`;
  try {
    const r = await fetch('/api/imagen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: `${id}_${Date.now().toString(36)}`.slice(0, 60), prompt: `${prompt}${aspectos(caras)}`, tipo: 'escena', caras, estancia: direccion?.estancia ?? reparto?.estancia, previa: reparto?.previa }),
      signal: AbortSignal.timeout(150_000),
    });
    const j = (await r.json().catch(() => null)) as { url?: string } | null;
    if (gstate() !== g) return null;
    if (r.status === 503) return null; // sin clave: nada que recordar
    if (!j?.url) {
      caidas.set(id, Date.now()); // caída temporal: ni se guarda ni bloquea la escena al recargar
      return null;
    }
    caidas.delete(id);
    ilus(g)[id] = j.url;
    save();
    return j.url;
  } catch {
    caidas.set(id, Date.now());
    return null;
  }
}

/** El cuadro de un texto narrado: se pinta al verse por primera vez. `id` estable (p. ej. «noche_12»). */
export default function Ilustracion({ id, texto, direccion, className = '', rodaje, estancia }: { id: string; texto: string; direccion?: Direccion; className?: string; rodaje?: string; estancia?: string }) {
  // un ancho propio (w-[46%]…) manda sobre el w-full por defecto: si no, el w-full gana y la imagen se come el texto
  const ancho = /(^|\s)w-/.test(className) ? '' : 'w-full';
  const g = gstate();
  const [url, setUrl] = useState<string | null | undefined>(() => (g ? ilus(g)[id] || undefined : undefined));
  useEffect(() => {
    if (!g || !texto || texto.length < 60) return;
    let vivo = true;
    const ya = g ? ilus(g)[id] : undefined;
    if (ya) return setUrl(ya);
    setUrl(undefined);
    const cola = enCurso.get(g) ?? new Map<string, Promise<string | null>>();
    enCurso.set(g, cola);
    let p = cola.get(id);
    // 🎬 sin dirección dada, la pone el algoritmo Tarantino (biblia y plano); si falla, se pinta a partir del texto
    const rodar = async () => {
      if (direccion) return pintarIlustracion(id, texto, direccion);
      const enc = await import('./tarantino').then((m) => m.fotoFija(texto, { rodaje, estancia })).catch(() => null);
      return enc ? pintarIlustracion(id, enc.texto, { estancia: estancia ?? '', caras: enc.caras }, enc.previa ? { presentes: enc.caras, estancia, previa: enc.previa } : undefined) : pintarIlustracion(id, texto);
    };
    if (!p) ((p = rodar().finally(() => cola.delete(id))), cola.set(id, p));
    p.then((u) => vivo && setUrl(u));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (url === null || !texto || texto.length < 60) return null;
  if (url === undefined)
    return (
      <div className={`flex aspect-video ${ancho} animate-pulse items-center justify-center rounded-lg border border-red-900/40 bg-black/40 text-[12px] italic text-slate-500 ${className}`}>
        🎨 {L('Pintando el recuerdo…', 'Painting the memory…')}
      </div>
    );
  return <img src={url} alt="" className={`${ancho} rounded-lg border border-red-900/60 object-cover shadow-xl ${className}`} />;
}

/** La cara de la cronista en los cuadros (la Dama del Recuerdo; en el Reino del Olvido, la Dama). */
export const caraCronista = () => ('dama' in CARAS ? 'dama' : 'dama-recuerdo');

/** 🎭 Cómo es cada personaje con retrato, siempre (que el pintor no se fíe de metáforas como «el fuego de su pelo»). */
const ASPECTO: Record<string, string> = {
  llama: 'Vhorska: a hard-faced woman around forty, dark-brown hair in long braids with small skull beads, pale skin with fine cracks, grey eyes, spiked black Chaos armour with molten-orange seams; her hair is never on fire',
  circe: 'Circe: a slender woman of dark metallic skin with glowing violet eyes, long black braids, an ornate bronze circlet on her brow, violet runes glowing on her skin and armour',
  cogitadora: 'the Cogitator: a spiked rusty cogitator machine with a green screen showing a grinning skull face and fleshy tentacles and cables, not a human woman',
  dama: 'the Lady (match her reference portrait’s face): an ageless woman with deathly pale, almost white porcelain skin, large dark almost-black irises with a thin rim of white and a soft catchlight, thin dark tear-lines on her cheeks, dark lips and long flowing BLACK hair (never red, brown or blonde); she is always dark: only black, deep crimson and dark bronze',
  'dama-recuerdo': 'the Lady of Remembrance: a young woman with long wavy brown hair, warm brown eyes and a grey shawl over a dark dress',
  ysolda: 'Ysolda: a very old woman with long white braids and a fur-trimmed dark coat, leaning on a cane',
  morvax: 'Morvax: an old grinning pirate with a crown of rusted iron spikes, a hook for a hand and a long coat covered in stolen medals',
  imperio: 'the Lord Governor: a fat, jowly old man in gilded ornate armour and a crimson fur-trimmed cape',
  tau: 'the T’au Commander: a bald blue-skinned alien with a scar over one eye, in ochre battlesuit armour',
  orkos: 'the Ork Warboss: a huge green ork with a red bionic eye, tusks and red-and-yellow scrap armour',
};
const aspectos = (caras: string[]) => {
  const t = caras.filter((c) => ASPECTO[c]).map((c) => ASPECTO[c]);
  return t.length ? `\nFixed looks (they always look like this and like their portraits, whatever the text says): ${t.join('; ')}.` : '';
};
/** Ficha de un personaje con retrato, para el Módulo Tarantino: quién es y cómo es siempre. */
export const fichaCara = (k: string) => ({ quien: CARAS[k] ?? k, aspecto: ASPECTO[k] ?? '' });
/** Todos los personajes con retrato (para que el director sepa a quién puede sacar). */
export const carasDisponibles = () => Object.fromEntries(Object.keys(CARAS).map((k) => [k, fichaCara(k)]));
