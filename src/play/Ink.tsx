// Tinta viva (como el diario de Tom Riddle, pero se queda escrita): el texto aparece letra a letra, las últimas
// letras aún «empapan» el papel (borrosas y tenues) y se secan al avanzar. Pausas en los signos de puntuación,
// y una cola: cada mensaje espera a que el anterior termine y a que dé tiempo a leerlo.
import { ReactNode, useEffect, useRef, useState } from 'react';
import { speaking } from './voice';

const WET = 14; // letras que aún están secándose
const BASE_MS = 30; // ≈ el ritmo de la voz: el texto acaba más o menos cuando acaba de hablar

/** Pausa extra tras cada carácter: la pluma respira en la puntuación. */
function pauseAfter(ch: string, next: string | undefined): number {
  if (ch === '\n') return 400;
  if ('.!?…'.includes(ch) && (!next || next === ' ' || next === '\n')) return 350;
  if (',;:—'.includes(ch)) return 120;
  return 0;
}

/** Tiempo para leer un mensaje ya escrito antes de pasar al siguiente. */
export const readPause = (text: string) => Math.min(4000, 900 + text.split(/\s+/).length * 60);

interface InkProps {
  text: string;
  /** Sigue llegando texto (streaming): no se da por terminado aunque alcance el final. */
  streaming?: boolean;
  /** Hay mucha cola: escribe más deprisa. */
  hurry?: boolean;
  onDone?: () => void;
  /** Letras ya escritas al aparecer (p. ej. al volver a montar el panel). */
  startAt?: number;
  render: (dry: string, wet: ReactNode) => ReactNode;
}

export function Ink({ text, streaming, hurry, onDone, startAt = 0, render }: InkProps) {
  const [n, setN] = useState(Math.min(startAt, text.length));
  const done = useRef(false);
  const cb = useRef(onDone);
  cb.current = onDone;
  useEffect(() => {
    if (n >= text.length) {
      if (streaming || done.current) return;
      // tiempo de lectura y, si hay voz, que termine de hablar (no escribe nada más mientras habla; tope de seguridad 3 min)
      let t: ReturnType<typeof setTimeout>;
      const started = Date.now();
      const finish = () => {
        if (speaking() && Date.now() - started < 180_000) {
          t = setTimeout(finish, 300);
          return;
        }
        done.current = true; // se marca al avisar de verdad (si se cancela la espera, se vuelve a programar)
        cb.current?.();
      };
      t = setTimeout(finish, hurry ? 900 : readPause(text));
      return () => clearTimeout(t);
    }
    const backlog = text.length - n;
    const step = hurry ? 2 : backlog > 600 ? 2 : 1;
    const end = Math.min(text.length, n + step);
    const wait = (hurry ? BASE_MS * 0.6 : BASE_MS) + pauseAfter(text[end - 1], text[end]) * (hurry ? 0.5 : 1);
    const t = setTimeout(() => setN(end), wait);
    return () => clearTimeout(t);
  }, [n, text, streaming, hurry]);

  const cut = Math.max(0, n - WET);
  const wet = text.slice(cut, n);
  const tail = (
    <>
      {[...wet].map((ch, i) => {
        const age = (i + 1) / Math.max(1, wet.length); // 1 = la más reciente
        return (
          <span key={cut + i} style={{ opacity: 1 - age * 0.75, filter: `blur(${(age * 1.6).toFixed(2)}px)`, transition: 'opacity 0.25s, filter 0.25s' }}>
            {ch}
          </span>
        );
      })}
      {n < text.length || streaming ? <span className="ink-nib">▍</span> : null}
    </>
  );
  return <>{render(text.slice(0, cut), tail)}</>;
}

/**
 * Cola ordenada de mensajes: devuelve hasta qué índice se muestran y quién está escribiendo.
 * Los mensajes `instant` (los tuyos) aparecen de golpe; con `waitVoice`, esperan a que termine la voz (película).
 */
export function useInkQueue(count: number, instant: (i: number) => boolean, waitVoice = false) {
  const [cursor, setCursor] = useState(0);
  useEffect(() => {
    if (!(cursor < count && instant(cursor))) return;
    if (!waitVoice || !speaking()) return void setCursor((c) => c + 1);
    // respeta el turno: no aparece nada mientras alguien está hablando
    const id = setInterval(() => {
      if (speaking()) return;
      clearInterval(id);
      setCursor((c) => c + 1);
    }, 200);
    return () => clearInterval(id);
  }, [cursor, count, instant, waitVoice]);
  useEffect(() => {
    if (cursor > count) setCursor(count); // la lista se ha recortado o reiniciado
  }, [cursor, count]);
  const advance = () => setCursor((c) => Math.min(count, c + 1));
  const skip = () => setCursor(count); // todo lo pendiente aparece de golpe
  return { cursor, advance, skip, hurry: count - cursor > 3 };
}
