// 🃏 Cartas de unidad al estilo de los Total War: retratos verticales con su foto dentro de una bandeja rectangular.
// Cada carta: foto a sangre, insignia de rol arriba a la izquierda, número de miniaturas (o nivel) abajo a la derecha,
// nombre en la franja inferior y una barra fina (vida, instrucción o nivel). Sin foto: hueco con emoji e iniciales.
import type { ReactNode } from 'react';
import { L } from '../i18n';
import { useFoto, type FotoDir } from './Foto';
import type { Role } from './galaxia/guerra';

const base = import.meta.env.BASE_URL;

export const ROLE_SIGN: Record<Role, string> = {
  'Cuartel general': '♛',
  Línea: '⚔',
  Élite: '✠',
  'Ataque rápido': '➶',
  'Apoyo pesado': '✹',
  Transporte: '⛟',
};

export function UnitCard({
  dir = 'unidades',
  k,
  name,
  count,
  sign,
  corner,
  bar,
  barColor = '#ef4444',
  dim = false,
  overlay,
  gold = false,
  title,
  onClick,
  footer,
}: {
  dir?: FotoDir;
  k: string;
  name: string;
  count?: ReactNode; // número grande abajo a la derecha (miniaturas, ×N, nivel)
  sign?: ReactNode; // emoji de reserva si falta la foto
  corner?: ReactNode; // insignia arriba a la izquierda (rol)
  bar?: number; // 0..1: barra inferior
  barColor?: string;
  dim?: boolean; // en cola / sin construir
  overlay?: ReactNode; // texto centrado encima (p. ej. «2t»)
  gold?: boolean; // marco dorado (señor de la guerra, insignia)
  title?: string;
  onClick?: () => void;
  footer?: ReactNode; // debajo de la carta (botón ＋, etc.)
}) {
  const url = useFoto(dir, k, dir === 'unidades' ? [`${base}minis/${k}.jpg`] : []);
  const ini = name
    .split(/[\s_(]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
  const Tag = onClick ? 'button' : 'div';
  return (
    <div className="flex w-[62px] shrink-0 flex-col items-center gap-0.5">
      <Tag
        onClick={onClick}
        title={title ?? name}
        className={`group relative h-[84px] w-[62px] overflow-hidden rounded-[3px] border-2 text-left shadow-[0_2px_6px_rgba(0,0,0,0.8)] transition ${
          gold ? 'border-amber-400/90' : 'border-[#6b3a2a]'
        } ${onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:border-red-400 hover:shadow-[0_0_10px_rgba(239,68,68,0.55)]' : ''}`}
        style={{ background: 'linear-gradient(180deg,#2a1414 0%,#0b0506 100%)' }}
      >
        {url ? (
          <img src={url} alt={name} className={`absolute inset-0 h-full w-full object-cover transition group-hover:scale-105 ${dim ? 'opacity-40 grayscale' : ''}`} />
        ) : (
          <div className={`absolute inset-0 flex flex-col items-center justify-center ${dim ? 'opacity-40' : ''}`}>
            <span className="text-[22px] leading-none">{sign ?? <span className="font-display text-[15px] font-bold text-red-300">{ini}</span>}</span>
            <span className="mt-1 text-[8px] opacity-40">📷</span>
          </div>
        )}
        {/* viñeta y franja del nombre */}
        <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_12px_rgba(0,0,0,0.85)]" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black via-black/80 to-transparent" />
        {corner && (
          <span className="absolute left-0 top-0 rounded-br-[3px] bg-black/75 px-1 text-[11px] leading-[15px] text-amber-200" aria-hidden>
            {corner}
          </span>
        )}
        {overlay && <span className="absolute inset-x-0 top-[30%] text-center font-mono text-[15px] font-bold text-amber-200 drop-shadow-[0_1px_2px_#000]">{overlay}</span>}
        <span className="absolute inset-x-0.5 bottom-[5px] truncate text-[9px] font-bold uppercase leading-[10px] tracking-tight text-slate-200">{name}</span>
        {count !== undefined && (
          <span className="absolute right-0.5 top-[52%] font-mono text-[13px] font-bold leading-none text-white drop-shadow-[0_1px_2px_#000]">{count}</span>
        )}
        {bar !== undefined && (
          <span className="absolute inset-x-0 bottom-0 h-[3px] bg-black/80">
            <span className="block h-full" style={{ width: `${Math.max(0, Math.min(1, bar)) * 100}%`, background: barColor }} />
          </span>
        )}
      </Tag>
      {footer}
    </div>
  );
}

/** La bandeja: un rectángulo con marco y su rótulo, y las cartas dentro en fila (se parte si no caben). */
export function UnitTray({ title, right, children, empty, tone = 'red' }: { title: ReactNode; right?: ReactNode; children?: ReactNode; empty?: ReactNode; tone?: 'red' | 'sky' | 'amber' }) {
  const ring = tone === 'sky' ? 'border-sky-800/60' : tone === 'amber' ? 'border-amber-800/60' : 'border-[#5a2a20]';
  const head = tone === 'sky' ? 'text-sky-200' : tone === 'amber' ? 'text-amber-200' : 'text-red-200';
  const has = Array.isArray(children) ? children.flat().some(Boolean) : !!children;
  return (
    <div className={`rounded-md border-2 ${ring} p-1.5 shadow-[inset_0_0_14px_rgba(0,0,0,0.9)]`} style={{ background: 'linear-gradient(180deg,#1a0b0b 0%,#0a0405 100%)' }}>
      <div className={`mb-1 flex items-center gap-2 px-0.5 font-display text-[10px] font-bold uppercase tracking-[0.18em] ${head}`}>
        {title}
        {right && <span className="ml-auto font-sans text-[10px] normal-case tracking-normal text-slate-400">{right}</span>}
      </div>
      {has ? <div className="flex flex-wrap gap-1">{children}</div> : <div className="px-0.5 py-2 text-[11px] text-slate-500">{empty ?? L('Vacío.', 'Empty.')}</div>}
    </div>
  );
}
