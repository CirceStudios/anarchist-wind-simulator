// 🏴 Pantalla de inicio: solo lo esencial. Escaramuza, Cruzada, cargar cruzada (varias ranuras) y cargar partida.
import { useEffect, useState } from 'react';
import { BANNER_ART } from './ResolutionRoom';
import { activateCrusade, deleteCrusade, listCrusades, newCrusade, type SlotMeta } from './templo';

function Slots({ onOpen, onClose }: { onOpen: () => void; onClose: () => void }) {
  const [list, setList] = useState<SlotMeta[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const refresh = () => void listCrusades().then(setList);
  useEffect(refresh, []);
  const act = async (f: () => Promise<boolean>, open = true) => {
    if (busy) return;
    setBusy(true);
    const ok = await f().finally(() => setBusy(false));
    if (ok && open) onOpen();
    else refresh();
  };
  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/80 p-4" onClick={onClose}>
      <div className="w-full max-w-xl rounded-2xl border border-amber-700/50 bg-[#0E1318] p-5 text-slate-100 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center">
          <div className="font-display text-xl font-bold uppercase tracking-wider text-amber-300">📂 Cruzadas guardadas</div>
          <button onClick={onClose} className="ml-auto text-slate-400 hover:text-white">
            ✕
          </button>
        </div>
        {!list ? (
          <div className="text-sm text-slate-400">Leyendo los archivos de la flota…</div>
        ) : (
          <div className="max-h-[50vh] space-y-1.5 overflow-y-auto">
            {list.length === 0 && <div className="text-sm text-slate-400">Aún no hay ninguna cruzada.</div>}
            {list.map((s) => (
              <div key={s.id} className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${s.active ? 'border-amber-500/50 bg-amber-950/20' : 'border-white/10 bg-black/30'}`}>
                <div className="flex-1">
                  <div className="font-bold">
                    {s.name} {s.active && <span className="text-[11px] font-normal text-amber-300">· la última que jugaste</span>}
                  </div>
                  <div className="text-[12px] text-slate-400">
                    {s.started ? `Turno ${s.turn} · ${s.worlds} mundos` : 'Sin empezar'}
                    {s.ended === 'victoria' ? ' · ⚑ victoria' : s.ended === 'derrota' ? ' · ☠ pereció' : ''}
                    {s.updated ? ` · ${new Date(s.updated).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}` : ''}
                  </div>
                </div>
                <button disabled={busy} onClick={() => void act(() => activateCrusade(s.id))} className="rounded-lg bg-red-700 px-3 py-1 text-sm font-bold hover:bg-red-600 disabled:opacity-40">
                  Cargar
                </button>
                {!s.active && (
                  <button
                    disabled={busy}
                    onClick={() => confirm(`¿Borrar «${s.name}» para siempre?`) && void act(() => deleteCrusade(s.id), false)}
                    className="text-[12px] text-slate-500 hover:text-red-300"
                    title="Borrar"
                  >
                    🗑
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="mt-4 border-t border-white/10 pt-3">
          <div className="mb-1 text-[11px] uppercase tracking-wider text-slate-400">Nueva cruzada (las demás quedan guardadas)</div>
          <div className="flex gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre de la cruzada"
              className="flex-1 rounded-lg border border-white/15 bg-black/60 px-3 py-1.5 text-sm"
              maxLength={40}
            />
            <button
              disabled={busy}
              onClick={() => void act(() => newCrusade(name))}
              className="rounded-lg bg-amber-600 px-4 py-1.5 text-sm font-bold text-black hover:bg-amber-500 disabled:opacity-40"
            >
              ✚ Crear
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Inicio({ onSkirmish, onCrusade, canResume, onResume }: { onSkirmish: () => void; onCrusade: () => void; canResume: boolean; onResume: () => void }) {
  const [slots, setSlots] = useState(false);
  const big = 'group relative w-full rounded-2xl border px-6 py-4 text-left font-display uppercase tracking-wider transition hover:scale-[1.01] disabled:opacity-30 disabled:hover:scale-100';
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0b1016] text-slate-100">
      <img src={BANNER_ART} alt="" className="absolute inset-0 h-full w-full object-cover object-[50%_35%] opacity-40" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0b1016] via-[#0b1016]/60 to-transparent" />
      <div className="relative w-full max-w-md space-y-3 px-4">
        <div className="mb-6 text-center drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
          <div className="font-display text-sm font-bold uppercase tracking-[0.4em] text-slate-300">Warhammer 40.000</div>
          <div className="font-display text-4xl font-bold uppercase tracking-wider text-red-400">The Anarchist Wind</div>
        </div>
        <button onClick={onSkirmish} className={`${big} border-red-500/50 bg-red-950/70 hover:bg-red-900/80`}>
          <div className="text-xl font-bold text-red-200">⚔ Escaramuza</div>
          <div className="font-sans text-[12px] normal-case tracking-normal text-slate-400">Una batalla suelta contra el ejército que elijas.</div>
        </button>
        <button onClick={onCrusade} className={`${big} border-amber-500/50 bg-amber-950/70 hover:bg-amber-900/80`}>
          <div className="text-xl font-bold text-amber-200">🌌 Cruzada</div>
          <div className="font-sans text-[12px] normal-case tracking-normal text-slate-400">Continúa tu última campaña por el sector.</div>
        </button>
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => setSlots(true)} className={`${big} border-white/15 bg-black/60 py-3 hover:bg-white/10`}>
            <div className="text-sm font-bold">📂 Cargar cruzada</div>
            <div className="font-sans text-[11px] normal-case tracking-normal text-slate-400">o empezar una nueva</div>
          </button>
          <button disabled={!canResume} onClick={onResume} className={`${big} border-white/15 bg-black/60 py-3 hover:bg-white/10`} title={canResume ? '' : 'No hay ninguna batalla a medias'}>
            <div className="text-sm font-bold">💾 Cargar partida</div>
            <div className="font-sans text-[11px] normal-case tracking-normal text-slate-400">{canResume ? 'la batalla a medias' : 'ninguna a medias'}</div>
          </button>
        </div>
      </div>
      {slots && (
        <Slots
          onClose={() => setSlots(false)}
          onOpen={() => {
            setSlots(false);
            onCrusade();
          }}
        />
      )}
    </div>
  );
}
