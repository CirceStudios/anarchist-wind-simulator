// 📜 Los acuerdos de la jornada, sobre la mesa de mando: lo que el Rey decidió, prometió u ordenó en palacio,
// sacado de las charlas del día. Se tachan a mano cuando se cumplen.
import { useEffect, useState } from 'react';
import { L, useLang } from '../i18n';
import type { GState } from './galaxia/estado';
import { cuento, marcaAcuerdo, sacarAcuerdos } from './galaxia/cuento';

const KEY = 'aw-acuerdos-plegado';

export default function MesaAcuerdos({ g }: { g: GState }) {
  useLang();
  const [busy, setBusy] = useState(false);
  const [plegado, setPlegado] = useState(() => localStorage.getItem(KEY) === '1');
  const [, bump] = useState(0);
  useEffect(() => {
    let vivo = true;
    setBusy(true);
    void sacarAcuerdos(g).finally(() => vivo && (setBusy(false), bump((x) => x + 1)));
    return () => {
      vivo = false;
    };
  }, [g, g.turn]);
  const a = cuento(g).acuerdos;
  const items = a?.turn === g.turn ? a.items : [];
  if (!busy && !items.length) return null;
  const pliega = (v: boolean) => (setPlegado(v), localStorage.setItem(KEY, v ? '1' : '0'));
  if (plegado)
    return (
      <button onClick={() => pliega(false)} className="absolute left-14 top-2 z-10 rounded-lg border border-red-800/70 bg-black/85 px-3 py-1.5 text-[12px] font-bold text-red-200 shadow-lg hover:bg-red-950">
        📜 {L('Acuerdos', 'Agreements')} {items.filter((x) => !x.hecho).length}/{items.length}
      </button>
    );
  return (
    <div className="absolute left-14 top-2 z-10 max-h-[calc(100%-16px)] w-[min(320px,calc(100%-64px))] overflow-y-auto rounded-xl border border-red-800/70 bg-black/90 p-3 text-slate-200 shadow-[0_0_30px_rgba(0,0,0,0.8)]">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="font-display text-[13px] font-bold uppercase tracking-widest text-red-300">
          📜 {L(`Acuerdos de la jornada ${g.turn}`, `Day ${g.turn} agreements`)}
        </span>
        <button onClick={() => pliega(true)} className="px-1 text-[13px] text-slate-500 hover:text-white" title={L('Plegar', 'Collapse')}>
          ▾
        </button>
      </div>
      {busy && !items.length && <div className="animate-pulse text-[12px] italic text-slate-400">{L('La cronista repasa lo hablado en palacio…', 'The chronicler goes over what was said in the palace…')}</div>}
      <ul className="space-y-1">
        {items.map((x, i) => (
          <li key={i}>
            <button aria-pressed={!!x.hecho} onClick={() => (marcaAcuerdo(g, i), bump((v) => v + 1))} className="flex w-full items-start gap-2 rounded px-1 py-0.5 text-left text-[13px] hover:bg-white/5">
              <span className={`mt-0.5 ${x.hecho ? 'text-emerald-400' : 'text-red-400'}`}>{x.hecho ? '☑' : '☐'}</span>
              <span className={x.hecho ? 'text-slate-500 line-through' : ''}>
                {x.t}
                {x.con && <span className="ml-1 text-[11px] text-slate-500">· {x.con}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
