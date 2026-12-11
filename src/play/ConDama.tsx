// 💀 Reino del Olvido: la frase de la Dama («💀 La Dama: «…»» al final de un mensaje) se pinta aparte, con su retrato.
import type { ReactNode } from 'react';
import Foto from './Foto';
import { L } from '../i18n';

const MARCA = /\n\n💀 (La Dama|The Lady): «([\s\S]*)»\s*$/;
/** Separa el mensaje del personaje y lo que dice la Dama (o null). */
export function splitDama(text: string): [string, string | null] {
  const m = text.match(MARCA);
  return m ? [text.slice(0, m.index), m[2]] : [text, null];
}
/** Lo que dice la Dama, con su avatar. */
export function DamaDice({ text }: { text: string }) {
  return (
    <div className="mt-1.5 flex items-start gap-2 rounded-lg border border-slate-500/30 bg-black/50 px-2 py-1.5">
      <Foto dir="retratos" k="dama" sign="💀" name={L('La Dama de la Muerte', 'The Lady of Death')} className="h-9 w-9 shrink-0 shadow-[0_0_12px_rgba(203,213,225,0.35)]" round label={false} />
      <div className="text-[12px] leading-snug">
        <div className="text-[10px] uppercase tracking-wider text-slate-400">{L('La Dama', 'The Lady')}</div>
        <span className="italic text-slate-100">«{text}»</span>
      </div>
    </div>
  );
}
/** Un mensaje que puede llevar a la Dama al final: `children` pinta la parte del personaje (por defecto, tal cual). */
export default function ConDama({ text, children }: { text: string; children?: (main: string) => ReactNode }) {
  const [main, dama] = splitDama(text);
  return (
    <>
      {children ? children(main) : main}
      {dama && <DamaDice text={dama} />}
    </>
  );
}
