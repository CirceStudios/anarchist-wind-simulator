import { L, useLang } from '../i18n';
import type { DiceRow, RollResult } from './dice';

export function DiceTray({ result, enemy }: { result: RollResult; enemy: boolean }) {
  useLang();
  let delay = 0;
  return (
    <div className="tb-card rounded-xl border border-white/15 bg-black/50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <div className="font-display text-lg font-bold uppercase">🎲 {L('Dados', 'Dice')}</div>
        {enemy && <div className="rounded bg-blue-600/30 px-2 py-0.5 text-[11px] font-bold text-blue-200">{L('Tira el rival', 'Enemy rolls')}</div>}
      </div>
      {result.rows.map((row: DiceRow) => (
        <div key={row.label} className="mb-2.5">
          <div className="text-xs font-bold uppercase text-slate-300">{row.label}</div>
          <div className="mb-1 text-[11px] text-slate-500">{row.hint}</div>
          <div className="flex flex-wrap gap-1">
            {row.dice.map((d, i) => {
              delay += 45;
              const good = enemy ? !d.ok : d.ok;
              return (
                <div
                  key={i}
                  title={d.note}
                  className={`tb-die relative flex h-7 w-7 items-center justify-center rounded-md font-mono-num text-sm font-bold ${
                    good ? 'bg-emerald-500 text-black' : 'bg-slate-700 text-slate-400'
                  } ${d.crit ? 'ring-2 ring-amber-300' : ''}`}
                  style={{ animationDelay: `${delay}ms` }}
                >
                  {d.value}
                  {d.rerolled && <span className="absolute -right-1 -top-1 text-[9px] text-amber-300">↻</span>}
                  {d.note?.includes('mortal') && <span className="absolute -bottom-1 -right-1 text-[9px]">💀</span>}
                </div>
              );
            })}
          </div>
        </div>
      ))}
      <div className="mt-1 rounded-md bg-white/5 px-2 py-1.5 text-sm font-semibold text-slate-100">{result.headline}</div>
      <div className="mt-1.5 text-[10px] text-slate-500">
        {L('Verde = bueno para ti · borde dorado = crítico · ↻ = repetido · 💀 = herida mortal', 'Green = good for you · gold ring = critical · ↻ = re-rolled · 💀 = mortal wound')}
      </div>
    </div>
  );
}
