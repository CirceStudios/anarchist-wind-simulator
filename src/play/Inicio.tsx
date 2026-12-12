// 🏴 Pantalla de inicio: Nueva Cruzada, Continuar Cruzada (bloqueada si no hay ninguna en marcha), Escaramuza y Salir del juego.
// Debajo, solo si hacen falta: otras cruzadas guardadas y la batalla a medias.
import { useEffect, useState } from 'react';
import { L, setLang, useLang } from '../i18n';
import { BANNER_ART } from './ResolutionRoom';
import { activateCrusade, deleteCrusade, flushTemple, listCrusades, loadTemple, newCrusade, templeAvailable, type SlotMeta } from './templo';
import TempleSaveNotice from './TempleSaveNotice';

function Slots({ onOpen, onClose }: { onOpen: () => void; onClose: () => void }) {
  const lang = useLang();
  const [list, setList] = useState<SlotMeta[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const refresh = () => void listCrusades().then((data) => { setList(data); setUnavailable(false); }, () => { setList(null); setUnavailable(true); });
  useEffect(refresh, []);
  const act = async (f: () => Promise<boolean>, open = true) => {
    if (busy) return;
    setBusy(true);
    const ok = await f().finally(() => setBusy(false));
    if (ok && open) onOpen();
    else refresh();
  };
  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/80 p-4" onClick={() => !busy && onClose()}>
      <div className="w-full max-w-xl rounded-2xl border border-amber-700/50 bg-[#140A0B] p-5 text-slate-100 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center">
          <div className="font-display text-xl font-bold uppercase tracking-wider text-amber-300">{L('📂 Cruzadas guardadas', '📂 Saved Crusades')}</div>
          <button disabled={busy} onClick={onClose} aria-label={L('Cerrar', 'Close')} title={busy ? L('Espera: se está abriendo la cruzada', 'Wait: the crusade is opening') : undefined} className="ml-auto text-slate-400 hover:text-white disabled:opacity-30">
            ✕
          </button>
        </div>
        {unavailable ? (
          <button className="text-sm text-amber-300 underline" onClick={refresh}>{L('No se pudo leer la lista. Reintentar', 'Could not load the list. Retry')}</button>
        ) : !list ? (
          <div className="text-sm text-slate-400">{L('Leyendo los archivos de la flota…', 'Reading fleet archives…')}</div>
        ) : (
          <div className="max-h-[50vh] space-y-1.5 overflow-y-auto">
            {list.length === 0 && <div className="text-sm text-slate-400">{L('Aún no hay ninguna cruzada.', 'No crusades saved yet.')}</div>}
            {list.map((s) => (
              <div key={s.id} className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${s.active ? 'border-amber-500/50 bg-amber-950/20' : 'border-white/10 bg-black/30'}`}>
                <div className="flex-1">
                  <div className="font-bold">
                    {s.name} {s.active && <span className="text-[11px] font-normal text-amber-300">{L('· la última que jugaste', '· last played')}</span>}
                  </div>
                  <div className="text-[12px] text-slate-400">
                    {s.started ? L(`Turno ${s.turn} · ${s.worlds} mundos`, `Turn ${s.turn} · ${s.worlds} worlds`) : L('Sin empezar', 'Not started')}
                    {s.ended === 'victoria' ? L(' · ⚑ victoria', ' · ⚑ victory') : s.ended === 'derrota' ? L(' · ☠ pereció', ' · ☠ perished') : ''}
                    {s.updated ? ` · ${new Date(s.updated).toLocaleString(lang === 'es' ? 'es-ES' : 'en-US', { dateStyle: 'short', timeStyle: 'short' })}` : ''}
                    {s.issue === 'corrupt' ? L(' · guardado dañado', ' · damaged save') : s.issue === 'recovered' ? L(' · copia recuperable', ' · recoverable backup') : ''}
                  </div>
                </div>
                <button disabled={busy || s.issue === 'corrupt'} onClick={() => void act(() => activateCrusade(s.id))} className="rounded-lg bg-red-700 px-3 py-1 text-sm font-bold hover:bg-red-600 disabled:opacity-40">
                  {L('Cargar', 'Load')}
                </button>
                <button
                  disabled={busy || (!s.active && list.some((item) => item.active && item.issue === 'corrupt'))}
                  onClick={() => confirm(L(`¿Borrar «${s.name}» para siempre?`, `Delete "${s.name}" permanently?`)) && void act(() => deleteCrusade(s.id), false)}
                  className="rounded-lg border border-red-900/60 px-2 py-1 text-[13px] text-red-300 hover:bg-red-950/60"
                  title={L('Borrar esta cruzada', 'Delete this crusade')}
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
            onClick={() =>
              confirm(L(`¿Borrar las ${list.length} cruzadas para siempre?`, `Delete all ${list.length} crusades permanently?`)) &&
              confirm(L('Seguro: no hay vuelta atrás. ¿Las borro todas?', 'Are you sure? There is no going back. Delete all of them?')) &&
              void act(() => deleteCrusade('todas'), false)
            }
            className="mt-2 w-full rounded-lg border border-red-800/70 bg-red-950/40 py-1.5 text-sm font-bold text-red-200 hover:bg-red-900/60 disabled:opacity-40"
          >
            {L('🗑 Borrar todas las cruzadas', '🗑 Delete all crusades')}
          </button>
        )}
        <div className="mt-4 border-t border-white/10 pt-3">
          <div className="mb-1 text-[11px] uppercase tracking-wider text-slate-400">{L('Nueva cruzada (las demás quedan guardadas)', 'New crusade (existing ones stay saved)')}</div>
          <div className="flex gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={L('Nombre de la cruzada', 'Crusade name')}
              className="flex-1 rounded-lg border border-white/15 bg-black/60 px-3 py-1.5 text-sm"
              maxLength={40}
            />
            <button
              disabled={busy}
              onClick={() => void act(() => newCrusade(name))}
              className="rounded-lg bg-amber-600 px-4 py-1.5 text-sm font-bold text-black hover:bg-amber-500 disabled:opacity-40"
            >
              {L('✚ Crear', '✚ Create')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Inicio({ onSkirmish, onCrusade, onTutorial, canResume, onResume }: { onSkirmish: () => void; onCrusade: () => void; onTutorial?: () => void; canResume: boolean; onResume: () => void }) {
  const lang = useLang();
  const [slots, setSlots] = useState(false);
  const [list, setList] = useState<SlotMeta[] | null>(null);
  const [listError, setListError] = useState(false);
  const [local, setLocal] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [bye, setBye] = useState(false);
  const refresh = () => void listCrusades().then((data) => { setList(data); setListError(false); }, async () => {
    setList(null);
    setLocal(!!(await loadTemple()).crusade && templeAvailable());
    setListError(true);
  });
  useEffect(refresh, []);
  // la cruzada en marcha: la activa si ya empezó; si no, la última guardada sin terminar
  const going = list?.find((x) => x.active && x.started && !x.ended) ?? list?.find((x) => x.started && !x.ended);
  const blank = list?.find((x) => x.active && !x.started && x.issue !== 'corrupt'); // una ranura creada pero sin empezar: se reutiliza
  const start = async () => {
    if (busy) return;
    setBusy(true);
    const ok = blank ? await activateCrusade(blank.id) : await newCrusade(name);
    setBusy(false);
    if (ok) onCrusade();
  };
  const resume = async () => {
    if ((!going && !local) || busy) return;
    setBusy(true);
    const ok = going ? (going.active ? ((await loadTemple(true)).slot ?? 'principal') === going.id && templeAvailable() : await activateCrusade(going.id)) : templeAvailable();
    setBusy(false);
    if (ok) onCrusade();
    else refresh();
  };
  const quit = async () => {
    if (!(await flushTemple())) return;
    window.close(); // solo funciona si el navegador lo permite; si no, despedida
    setTimeout(() => setBye(true), 250);
  };
  const big =
    'group relative w-full rounded-2xl border px-6 py-4 text-left font-display uppercase tracking-wider transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:scale-100';
  const sub = 'font-sans text-[12px] normal-case tracking-normal text-slate-400';

  const langTab = (
    <div
      className="fixed right-4 top-4 z-30 inline-flex items-center gap-0.5 rounded-xl border border-amber-500/40 bg-black/80 p-1 shadow-lg backdrop-blur-md"
      role="tablist"
      aria-label="Language"
    >
      <button
        type="button"
        role="tab"
        aria-selected={lang === 'es'}
        onClick={() => setLang('es')}
        className={`rounded-lg px-3 py-1 text-xs font-bold uppercase tracking-wider transition ${
          lang === 'es' ? 'bg-red-700 text-white shadow-sm' : 'text-slate-300 hover:bg-white/10 hover:text-white'
        }`}
      >
        Español
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={lang === 'en'}
        onClick={() => setLang('en')}
        className={`rounded-lg px-3 py-1 text-xs font-bold uppercase tracking-wider transition ${
          lang === 'en' ? 'bg-red-700 text-white shadow-sm' : 'text-slate-300 hover:bg-white/10 hover:text-white'
        }`}
      >
        English
      </button>
    </div>
  );

  if (bye)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-black text-center text-slate-300">
        {langTab}
        <div className="font-display text-3xl font-bold uppercase tracking-widest text-red-400">{L('Hasta la próxima, Majestad', 'Until next time, Your Majesty')}</div>
        <TempleSaveNotice />
        <div className="text-sm text-slate-500">{L('Ya puedes cerrar esta pestaña.', 'You may close this tab now.')}</div>
        <button onClick={() => setBye(false)} className="rounded-lg border border-white/15 px-4 py-1.5 text-sm hover:bg-white/10">
          {L('← Volver al menú', '← Back to menu')}
        </button>
      </div>
    );
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#100607] text-slate-100">
      <img src={BANNER_ART} alt="" className="absolute inset-0 h-full w-full object-cover object-[50%_35%] opacity-40" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#100607] via-[#100607]/60 to-transparent" />
      {langTab}
      <TempleSaveNotice />
      <div className="relative w-full max-w-md space-y-3 px-4">
        <div className="mb-6 text-center drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
          <div className="font-display text-sm font-bold uppercase tracking-[0.4em] text-slate-300">Warhammer 40.000</div>
          <div className="font-display text-4xl font-bold uppercase tracking-wider text-red-400">The Anarchist Wind</div>
        </div>
        {!naming ? (
          <button disabled={!list || busy} onClick={() => (blank ? void start() : setNaming(true))} className={`${big} border-red-500/50 bg-red-950/70 hover:bg-red-900/80`}>
            <div className="text-xl font-bold text-red-200">{L('✚ Nueva Cruzada', '✚ New Crusade')}</div>
            <div className={sub}>
              {going
                ? L('Una galaxia nueva desde cero (la actual queda guardada).', 'A brand-new galaxy from scratch (your current one stays saved).')
                : L('Una galaxia entera, distinta cada vez. Empieza tu conquista.', 'An entire galaxy, different every time. Begin your conquest.')}
            </div>
          </button>
        ) : (
          <div className="space-y-2 rounded-2xl border border-red-500/50 bg-red-950/70 p-4">
            <div className="font-display text-xl font-bold uppercase tracking-wider text-red-200">{L('✚ Nueva Cruzada', '✚ New Crusade')}</div>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void start()}
              placeholder={L('Nombre de la cruzada (opcional)', 'Crusade name (optional)')}
              maxLength={40}
              className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-1.5 text-sm"
            />
            <div className="flex gap-2">
              <button disabled={busy} onClick={() => void start()} className="flex-1 rounded-lg bg-red-700 px-4 py-1.5 font-bold hover:bg-red-600 disabled:opacity-40">
                {busy ? L('Forjando la galaxia…', 'Forging the galaxy…') : L('Empezar', 'Start')}
              </button>
              <button disabled={busy} onClick={() => setNaming(false)} title={busy ? L('Ya no se puede cancelar: la galaxia se está forjando', 'Can’t cancel now: the galaxy is being forged') : undefined} className="rounded-lg border border-white/15 px-3 text-sm text-slate-300 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30">
                {L('Cancelar', 'Cancel')}
              </button>
            </div>
          </div>
        )}
        <button
          disabled={(!going && !(listError && local)) || busy}
          onClick={() => void resume()}
          className={`${big} border-amber-500/50 bg-amber-950/70 hover:bg-amber-900/80`}
          title={going ? '' : L('No hay ninguna cruzada en marcha', 'No crusade in progress')}
        >
          <div className="text-xl font-bold text-amber-200">{L('🌌 Continuar Cruzada', '🌌 Continue Crusade')}</div>
          <div className={sub}>
            {listError
              ? local ? L('Abrir la copia de este navegador', 'Open this browser copy') : L('No se pudo leer la lista de cruzadas', 'Could not load the list of crusades')
              : !list
              ? L('Leyendo los archivos de la flota…', 'Reading fleet archives…')
              : going
                ? L(`${going.name} · turno ${going.turn} · ${going.worlds} mundos`, `${going.name} · turn ${going.turn} · ${going.worlds} worlds`)
                : L('Ninguna cruzada en marcha', 'No crusade in progress')}
          </div>
        </button>
        {listError && <button className="text-sm text-amber-300 underline" onClick={refresh}>{L('Reintentar lista de cruzadas', 'Retry list of crusades')}</button>}
        <button onClick={onSkirmish} className={`${big} border-white/20 bg-black/60 hover:bg-white/10`}>
          <div className="text-xl font-bold text-slate-100">{L('⚔ Escaramuza', '⚔ Skirmish')}</div>
          <div className={sub}>{L('Una batalla suelta contra el ejército que elijas.', 'A standalone battle against the army of your choice.')}</div>
        </button>
        {onTutorial && (
          <button onClick={onTutorial} className={`${big} border-emerald-500/45 bg-emerald-950/60 hover:bg-emerald-900/70`}>
            <div className="text-xl font-bold text-emerald-200">{L('🎓 Tutorial del Cogitador', '🎓 Cogitator Tutorial')}</div>
            <div className={sub}>{L('Aprende Warhammer 40.000 y The Anarchist Wind sobre la partida real con DeepSeek y voces.', 'Learn Warhammer 40,000 and The Anarchist Wind on the live board with DeepSeek and voices.')}</div>
          </button>
        )}
        <button onClick={() => void quit()} className={`${big} border-white/10 bg-black/40 py-3 hover:bg-white/5`}>
          <div className="text-base font-bold text-slate-400">{L('⏻ Salir del juego', '⏻ Exit Game')}</div>
        </button>
        {((list?.length ?? 0) > 0 || canResume) && (
          <div className="flex justify-center gap-4 pt-1 text-[12px]">
            {(list?.length ?? 0) > 0 && (
              <button onClick={() => setSlots(true)} className="text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline">
                {L(`📂 Gestionar y borrar cruzadas (${list!.length})`, `📂 Manage & delete crusades (${list!.length})`)}
              </button>
            )}
            {canResume && (
              <button onClick={onResume} className="text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline">
                {L('💾 Batalla a medias', '💾 Battle in progress')}
              </button>
            )}
          </div>
        )}
      </div>
      {slots && (
        <Slots
          onClose={() => (setSlots(false), refresh())}
          onOpen={() => {
            setSlots(false);
            onCrusade();
          }}
        />
      )}
    </div>
  );
}
