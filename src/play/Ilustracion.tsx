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
  rey: 'the Anarchist King (the player)',
  circe: 'Circe, his daughter, Chaos siege commander',
  cogitadora: 'the Cursed Cogitator, a female commissar-machine',
  llama: 'Vhorska, Lady of the Pyre, fire-cult warlord',
  becquer: 'the Lady of Remembrance, the chronicler',
  ysolda: 'Ysolda, the old archivist of the Assembly',
  imperio: 'Lord Governor Augustus Bombast of the Imperium',
  tau: 'the T’au Commander',
  orkos: 'the Ork Warboss',
};
const ilus = (g: GState) => ((g as GState & { ilus?: Record<string, string | 0> }).ilus ??= {});
const enCurso = new Map<string, Promise<string | null>>();

export async function pintarIlustracion(id: string, texto: string): Promise<string | null> {
  const g = gstate();
  if (!g) return null;
  const ya = ilus(g)[id];
  if (ya) return ya;
  if (ya === 0) return null; // ya falló una vez en esta partida: no insistir
  const d = await askJson(
    'You turn a passage of a dark sci-fi tale (Spanish) into ONE painting. Choose its single most striking, visual moment and describe it for a painter in English, 60-110 words: place, light, who is there and what they do, mood. Characters who have a reference portrait are listed in "con_retrato": if any of them appear in that moment, return their keys (max 3, most important first) and describe them by role, not by looks. Never mention text, letters or real people. Reply ONLY JSON: {"escena": "…", "caras": ["key", …]}',
    { pasaje: texto.slice(0, 3500), con_retrato: CARAS },
    400,
  );
  const escena = typeof d?.escena === 'string' ? d.escena.trim() : '';
  if (escena.length < 20) return null;
  const caras = (Array.isArray(d?.caras) ? d.caras : []).filter((c): c is string => typeof c === 'string' && c in CARAS).slice(0, 3);
  try {
    const r = await fetch('/api/imagen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: `${id}_${Date.now().toString(36)}`.slice(0, 60), prompt: escena, tipo: 'escena', caras }),
      signal: AbortSignal.timeout(150_000),
    });
    const j = (await r.json().catch(() => null)) as { url?: string } | null;
    const g2 = gstate();
    if (!g2) return null;
    if (r.status === 503) return null; // sin clave: nada que recordar
    ilus(g2)[id] = j?.url ?? 0;
    save();
    return j?.url ?? null;
  } catch {
    return null;
  }
}

/** El cuadro de un texto narrado: se pinta al verse por primera vez. `id` estable (p. ej. «noche_12»). */
export default function Ilustracion({ id, texto, className = '' }: { id: string; texto: string; className?: string }) {
  const g = gstate();
  const [url, setUrl] = useState<string | null | undefined>(() => (g ? ilus(g)[id] || undefined : undefined));
  useEffect(() => {
    if (!texto || texto.length < 60) return;
    let vivo = true;
    const ya = g ? ilus(g)[id] : undefined;
    if (ya) return setUrl(ya);
    if (ya === 0) return setUrl(null);
    setUrl(undefined);
    let p = enCurso.get(id);
    if (!p) ((p = pintarIlustracion(id, texto).finally(() => enCurso.delete(id))), enCurso.set(id, p));
    p.then((u) => vivo && setUrl(u));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (url === null || !texto || texto.length < 60) return null;
  if (url === undefined)
    return (
      <div className={`flex aspect-video w-full animate-pulse items-center justify-center rounded-lg border border-red-900/40 bg-black/40 text-[12px] italic text-slate-500 ${className}`}>
        🎨 {L('Pintando el recuerdo…', 'Painting the memory…')}
      </div>
    );
  return <img src={url} alt="" className={`w-full rounded-lg border border-red-900/60 object-cover shadow-xl ${className}`} />;
}
