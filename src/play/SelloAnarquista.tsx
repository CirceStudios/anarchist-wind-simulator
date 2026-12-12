import { useId } from 'react';
import { L } from '../i18n';

export default function SelloAnarquista({ paper = false }: { paper?: boolean }) {
  const ring = useId();
  const lema = L('NI DIOS NI AMO · COMUNAS ANARQUISTAS DEL CAOS · ', 'NO GODS NO MASTERS · CHAOS ANARCHIST COMMUNES · ');
  return (
    <svg viewBox="0 0 200 200" className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-12 select-none ${paper ? 'w-[68%] max-w-60 text-amber-950 opacity-[0.12]' : 'h-[94%] w-auto max-w-[85%] text-red-600 opacity-[0.16]'}`} aria-hidden="true">
      <defs>
        <path id={ring} d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" />
      </defs>
      <circle cx="100" cy="100" r="96" fill="none" stroke="currentColor" strokeWidth="5" />
      <circle cx="100" cy="100" r="64" fill="none" stroke="currentColor" strokeWidth="3" />
      <text fill="currentColor" fontSize="15" fontWeight="bold" letterSpacing="2.4" fontFamily="monospace">
        <textPath href={`#${ring}`}>{lema}</textPath>
      </text>
      <text x="100" y="130" textAnchor="middle" fill="currentColor" fontSize="92" fontWeight="bold" fontFamily="serif">A</text>
      <circle cx="100" cy="101" r="50" fill="none" stroke="currentColor" strokeWidth="7" />
    </svg>
  );
}
