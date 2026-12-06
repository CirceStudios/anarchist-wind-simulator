// 🏴 Pantalla de inicio: Nueva Cruzada, Continuar Cruzada (bloqueada si no hay ninguna en marcha), Escaramuza y Salir del juego.
// Debajo, solo si hacen falta: otras cruzadas guardadas y la batalla a medias.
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
      <div className="w-full max-w-xl rounded-2xl border border-amber-700/50 bg-[#140A0B] p-5 text-slate-100 shadow-2xl" onClick={(e) => e.stopPropagation()}>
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
                <button
                  disabled={busy}
                  onClick={() => confirm(`¿Borrar «${s.name}» para siempre?`) && void act(() => deleteCrusade(s.id), false)}
                  className="rounded-lg border border-red-900/60 px-2 py-1 text-[13px] text-red-300 hover:bg-red-950/60"
                  title="Borrar esta cruzada"
                >
                  🗑
                </button>
              </div>
            ))}
          </div>
        )}
        {list && list.length > 0 && (
          <button
            disabled={busy}
            onClick={() => confirm(`¿Borrar las ${list.length} cruzadas para siempre?`) && confirm('Seguro: no hay vuelta atrás. ¿Las borro todas?') && void act(() => deleteCrusade('todas'), false)}
            className="mt-2 w-full rounded-lg border border-red-800/70 bg-red-950/40 py-1.5 text-sm font-bold text-red-200 hover:bg-red-900/60 disabled:opacity-40"
          >
            🗑 Borrar todas las cruzadas
          </button>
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
  const [list, setList] = useState<SlotMeta[] | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [bye, setBye] = useState(false);
  useEffect(() => void listCrusades().then(setList), []);
  // la cruzada en marcha: la activa si ya empezó; si no, la última guardada sin terminar
  const going = list?.find((x) => x.active && x.started && !x.ended) ?? list?.find((x) => x.started && !x.ended);
  const blank = list?.find((x) => x.active && !x.started); // una ranura creada pero sin empezar: se reutiliza
  const start = async () => {
    if (busy) return;
    setBusy(true);
    const ok = blank ? true : await newCrusade(name);
    setBusy(false);
    if (ok) onCrusade();
  };
  const resume = async () => {
    if (!going || busy) return;
    setBusy(true);
    const ok = going.active ? true : await activateCrusade(going.id);
    setBusy(false);
    if (ok) onCrusade();
  };
  const quit = () => {
    window.close(); // solo funciona si el navegador lo permite; si no, despedida
    setTimeout(() => setBye(true), 250);
  };
  const big =
    'group relative w-full rounded-2xl border px-6 py-4 text-left font-display uppercase tracking-wider transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:scale-100';
  const sub = 'font-sans text-[12px] normal-case tracking-normal text-slate-400';
  if (bye)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-black text-center text-slate-300">
        <div className="font-display text-3xl font-bold uppercase tracking-widest text-red-400">Hasta la próxima, Majestad</div>
        <div className="text-sm text-slate-500">Todo queda guardado. Ya puedes cerrar esta pestaña.</div>
        <button onClick={() => setBye(false)} className="rounded-lg border border-white/15 px-4 py-1.5 text-sm hover:bg-white/10">
          ← Volver al menú
        </button>
      </div>
    );
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#100607] text-slate-100">
      <img src={BANNER_ART} alt="" className="absolute inset-0 h-full w-full object-cover object-[50%_35%] opacity-40" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#100607] via-[#100607]/60 to-transparent" />
      <div className="relative w-full max-w-md space-y-3 px-4">
        <div className="mb-6 text-center drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
          <div className="font-display text-sm font-bold uppercase tracking-[0.4em] text-slate-300">Warhammer 40.000</div>
          <div className="font-display text-4xl font-bold uppercase tracking-wider text-red-400">The Anarchist Wind</div>
        </div>
        {!naming ? (
          <button disabled={!list || busy} onClick={() => (blank ? void start() : setNaming(true))} className={`${big} border-red-500/50 bg-red-950/70 hover:bg-red-900/80`}>
            <div className="text-xl font-bold text-red-200">✚ Nueva Cruzada</div>
            <div className={sub}>{going ? 'Una galaxia nueva desde cero (la actual queda guardada).' : 'Una galaxia entera, distinta cada vez. Empieza tu conquista.'}</div>
          </button>
        ) : (
          <div className="space-y-2 rounded-2xl border border-red-500/50 bg-red-950/70 p-4">
            <div className="font-display text-xl font-bold uppercase tracking-wider text-red-200">✚ Nueva Cruzada</div>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void start()}
              placeholder="Nombre de la cruzada (opcional)"
              maxLength={40}
              className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-1.5 text-sm"
            />
            <div className="flex gap-2">
              <button disabled={busy} onClick={() => void start()} className="flex-1 rounded-lg bg-red-700 px-4 py-1.5 font-bold hover:bg-red-600 disabled:opacity-40">
                {busy ? 'Forjando la galaxia…' : 'Empezar'}
              </button>
              <button onClick={() => setNaming(false)} className="rounded-lg border border-white/15 px-3 text-sm text-slate-300 hover:bg-white/10">
                Cancelar
              </button>
            </div>
          </div>
        )}
        <button
          disabled={!going || busy}
          onClick={() => void resume()}
          className={`${big} border-amber-500/50 bg-amber-950/70 hover:bg-amber-900/80`}
          title={going ? '' : 'No hay ninguna cruzada en marcha'}
        >
          <div className="text-xl font-bold text-amber-200">🌌 Continuar Cruzada</div>
          <div className={sub}>{!list ? 'Leyendo los archivos de la flota…' : going ? `${going.name} · turno ${going.turn} · ${going.worlds} mundos` : 'Ninguna cruzada en marcha'}</div>
        </button>
        <button onClick={onSkirmish} className={`${big} border-white/20 bg-black/60 hover:bg-white/10`}>
          <div className="text-xl font-bold text-slate-100">⚔ Escaramuza</div>
          <div className={sub}>Una batalla suelta contra el ejército que elijas.</div>
        </button>
        <button onClick={quit} className={`${big} border-white/10 bg-black/40 py-3 hover:bg-white/5`}>
          <div className="text-base font-bold text-slate-400">⏻ Salir del juego</div>
        </button>
        {((list?.length ?? 0) > 0 || canResume) && (
          <div className="flex justify-center gap-4 pt-1 text-[12px]">
            {(list?.length ?? 0) > 0 && (
              <button onClick={() => setSlots(true)} className="text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline">
                📂 Gestionar y borrar cruzadas ({list!.length})
              </button>
            )}
            {canResume && (
              <button onClick={onResume} className="text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline">
                💾 Batalla a medias
              </button>
            )}
          </div>
        )}
      </div>
      {slots && (
        <Slots
          onClose={() => (setSlots(false), void listCrusades().then(setList))}
          onOpen={() => {
            setSlots(false);
            onCrusade();
          }}
        />
      )}
    </div>
  );
}
