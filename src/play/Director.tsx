// 🎥 EL DIRECTOR DE FOTOGRAFÍA de las películas: decide qué cuadro se pinta y cuándo, y cómo se ve en pantalla.
//  · Cola con prioridad: como mucho DOS cuadros pintándose a la vez (Gemini corta si se le piden quince de golpe), siempre
//    el más cercano a lo que se está viendo; lo que ya pasó no se pinta (no se gasta en lo que nadie va a ver).
//  · Planos maestros: el primero de cada tramo es un plano general con todos en su sitio; los demás planos del tramo se pintan
//    con él delante (mismos asientos, misma mesa), y los maestros de cada tramo con el primero de la película.
//  · Si uno falla, se reintenta con espera creciente (y con otro id, para no chocar con el freno de caídas); al tercer
//    fallo se da por perdido y se sigue con el último cuadro bueno.
//  · En pantalla: la imagen nueva se descarga ANTES de mostrarse y entra con un fundido sobre la anterior (dos capas);
//    cada cuadro tiene su propio movimiento de cámara lento y continuo, sin saltos.
import { useEffect, useRef, useState } from 'react';
import { pintarIlustracion, type Reparto } from './Ilustracion';

export interface Toma {
  key: string; // único en la película
  orden: number; // posición en la película (0, 1, 2…)
  texto: string; // lo que se cuenta mientras se ve
  forzar: string[]; // quién se nombra: sale seguro
}
const EN_VUELO = 2;
const INTENTOS = 3;
const ESPERAS = [0, 5000, 15000];

/** Pinta las tomas por orden de cercanía a `pos` y devuelve la URL que toca ver en `pos` (la suya o la última buena anterior). */
/** `rodar`: el Módulo Tarantino; da el encargo de cada toma (biblia + plano). Si no puede, se pinta a partir del texto. */
export function useDirector(id: string, tomas: Toma[], pos: number, reparto: Omit<Reparto, 'forzar' | 'previa'>, rodar?: (t: Toma) => Promise<{ texto: string; caras: string[] } | null>): string | null {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const estado = useRef<Record<string, { st: 'cola' | 'pintando' | 'hecho' | 'perdido'; intentos: number; desde: number }>>({});
  const vuelo = useRef(0);
  // 🎞 planos maestros: el primero de cada tramo (plano general con todos en su sitio). El del tramo 0 es el ancla de la
  // película; los planos de un tramo se pintan con su maestro delante (mismos asientos, misma mesa, mismo encuadre de base)
  const maestros = useRef<Record<string, string>>({});
  const vivo = useRef(true);
  const posRef = useRef(pos);
  posRef.current = pos;
  const tomasRef = useRef(tomas);
  tomasRef.current = tomas;
  useEffect(() => () => void (vivo.current = false), []);
  const parte = (t: Toma) => t.key.split('_');
  const esMaestro = (t: Toma) => parte(t)[1] === '0';
  const listo = (k: string) => !!maestros.current[k] || estado.current[`${k}_0`]?.st === 'perdido';
  const puede = (t: Toma) => {
    const [tr] = parte(t);
    if (tr === '0' && esMaestro(t)) return true;
    if (!listo('0')) return false; // sin el ancla de la película, nada
    return esMaestro(t) || listo(tr);
  };
  const referencia = (t: Toma) => {
    const [tr] = parte(t);
    if (esMaestro(t)) return tr === '0' ? undefined : maestros.current['0'];
    return maestros.current[tr] ?? maestros.current['0'];
  };

  const siguiente = (): Toma | undefined => {
    const now = Date.now();
    const libres = tomasRef.current.filter((t) => {
      const e = estado.current[t.key];
      return (!e || (e.st === 'cola' && now >= e.desde)) && puede(t);
    });
    // lo más cercano por delante de lo que se ve; lo que ya pasó, solo si es un maestro que hace falta de referencia
    const porDelante = libres.filter((t) => t.orden >= posRef.current).sort((a, b) => a.orden - b.orden);
    const maestrosAtras = libres.filter((t) => esMaestro(t) && t.orden < posRef.current).sort((a, b) => b.orden - a.orden);
    return maestrosAtras[0] ?? porDelante[0];
  };
  const bomba = () => {
    if (!vivo.current) return;
    while (vuelo.current < (listo('0') ? EN_VUELO : 1)) {
      const t = siguiente();
      if (!t) return;
      const e = (estado.current[t.key] ??= { st: 'cola', intentos: 0, desde: 0 });
      e.st = 'pintando';
      vuelo.current++;
      const idx = `peli_${id}_${t.key}${e.intentos ? `_r${e.intentos}` : ''}`;
      const previa = referencia(t);
      void (rodar ? rodar(t).catch(() => null) : Promise.resolve(null))
        .then((enc) =>
          enc
            ? pintarIlustracion(idx, enc.texto, { estancia: reparto.estancia ?? '', caras: enc.caras }, { ...reparto, previa })
            : pintarIlustracion(idx, t.texto, undefined, { ...reparto, forzar: t.forzar, previa }),
        )
        .catch(() => null)
        .then((url) => {
          vuelo.current--;
          if (!vivo.current) return;
          if (url) {
            e.st = 'hecho';
            if (esMaestro(t)) maestros.current[parte(t)[0]] = url;
            setUrls((u) => ({ ...u, [t.key]: url }));
          } else if (++e.intentos < INTENTOS) {
            e.st = 'cola';
            e.desde = Date.now() + ESPERAS[e.intentos];
            setTimeout(bomba, ESPERAS[e.intentos] + 50);
          } else e.st = 'perdido';
          bomba();
        });
    }
  };
  // cada vez que llegan tomas nuevas o avanza la película, se revisa la cola
  useEffect(bomba, [tomas.length, pos]);

  const lista = tomas.filter((t) => t.orden <= pos && urls[t.key]).sort((a, b) => b.orden - a.orden);
  return lista[0] ? urls[lista[0].key] : null;
}

/** Un número estable a partir de un texto (para que cada cuadro tenga su propio movimiento de cámara). */
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const MOVS = [
  ['-2%', '-1.5%'],
  ['2%', '-1%'],
  ['-1.5%', '1.5%'],
  ['1.5%', '1.5%'],
  ['0%', '-2%'],
  ['0%', '2%'],
];

/** El lienzo: dos capas que se funden; la nueva imagen se descarga antes de entrar, y cada una se mueve despacio a su manera. */
export function Lienzo({ src }: { src: string | null }) {
  const [capas, setCapas] = useState<{ a: string | null; b: string | null; arriba: 'a' | 'b' }>({ a: src, b: null, arriba: 'a' });
  const visible = capas[capas.arriba];
  useEffect(() => {
    if (!src || src === visible) return;
    let ok = true;
    const im = new Image();
    im.onload = () => ok && setCapas((c) => (c.arriba === 'a' ? { ...c, b: src, arriba: 'b' } : { ...c, a: src, arriba: 'a' }));
    im.onerror = () => {}; // si no carga, se queda la anterior: mejor que un hueco negro
    im.src = src;
    return () => void (ok = false);
  }, [src]);
  return (
    <>
      <style>{`@keyframes lienzoCamara{from{transform:scale(1.04) translate(0,0)}to{transform:scale(1.16) translate(var(--dx),var(--dy))}}`}</style>
      {(['a', 'b'] as const).map((k) => {
        const u = capas[k];
        if (!u) return null;
        const [dx, dy] = MOVS[hash(u) % MOVS.length];
        return (
          <img
            key={`${k}-${u}`}
            src={u}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            style={{ opacity: capas.arriba === k ? 1 : 0, transition: 'opacity 1.4s ease-in-out', animation: 'lienzoCamara 22s ease-out forwards', ['--dx' as string]: dx, ['--dy' as string]: dy }}
          />
        );
      })}
    </>
  );
}
