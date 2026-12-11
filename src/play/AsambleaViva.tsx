// 🏛 LA ASAMBLEA VIVA: la Sala de Asambleas como escena del cuento. Ysolda, los delegados y sus exigencias; el Rey
// les habla y la sala reacciona (narrador omnisciente). Lo mecánico (presupuesto, gobernadores, pactos, órdenes)
// sigue en el registro de gobierno, que se abre desde aquí.
import { useEffect, useRef, useState } from 'react';
import { L, useLang } from '../i18n';
import Foto, { useFoto } from './Foto';
import type { GState } from './galaxia/estado';
import { pol } from './galaxia/politica';
import { cuento, hablarAsamblea, ysolda } from './galaxia/cuento';
import { hush, speak } from './voice';

export default function AsambleaViva({ g, onClose, onRegistro }: { g: GState; onClose: () => void; onRegistro: () => void }) {
  useLang();
  const fondo = useFoto('estancias', 'asamblea-viva', [`${import.meta.env.BASE_URL}estancias/asamblea.jpg`]);
  const [txt, setTxt] = useState('');
  const [busy, setBusy] = useState(false);
  const [, bump] = useState(0);
  const end = useRef<HTMLDivElement>(null);
  const p = pol(g);
  const hoy = (cuento(g).asambleas ?? []).filter((x) => x.turn === g.turn);
  const entrada = useRef(ysolda(g)).current;
  const a = p.assembly.last;
  useEffect(() => {
    speak(entrada, 'becquer');
    return () => hush();
  }, [entrada]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [hoy.length, busy]);
  const hablar = async () => {
    if (!txt.trim() || busy) return;
    setBusy(true);
    const x = await hablarAsamblea(g, txt.trim()).finally(() => setBusy(false));
    setTxt('');
    hush();
    speak(x.texto, 'becquer');
    bump((v) => v + 1);
  };
  const voz = p.respect < 15 ? L('la sala podría quitártela', 'the hall could take it back') : p.respect < 30 ? L('vacila', 'wavers') : p.respect >= 70 ? L('te aclama', 'acclaims you') : L('te escucha', 'listens to you');
  return (
    <div className="fixed inset-0 z-[140] flex flex-col bg-black text-slate-100">
      {fondo && <img src={fondo} alt="" className="absolute inset-0 h-full w-full object-cover opacity-90" />}
      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/15 to-black/60" />
      <header className="relative flex items-center gap-4 border-b border-red-900/60 px-6 py-3">
        <div className="min-w-0 flex-1">
          <div className="font-display text-2xl font-bold uppercase tracking-[0.25em] text-red-300">🏛 {L('Sala de Asambleas', 'Assembly Hall')}</div>
          <div className="text-[13px] text-slate-400">
            {L(`Jornada ${g.turn} · Ni dios, ni señor, ni rey: solo el Caos`, `Day ${g.turn} · No god, no lord, no king: only Chaos`)}
          </div>
        </div>
        <div className="w-56">
          <div className="flex justify-between text-[12px]">
            <span className="text-slate-400">{L('La voz que te dieron', 'The voice they gave you')}</span>
            <span className="font-bold text-red-200">{p.respect}</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded bg-white/10">
            <div className={`h-full ${p.respect < 15 ? 'bg-red-700' : p.respect < 30 ? 'bg-amber-600' : 'bg-red-500'}`} style={{ width: `${p.respect}%` }} />
          </div>
          <div className="mt-0.5 text-right text-[11px] italic text-slate-400">{voz}</div>
        </div>
        <button onClick={onRegistro} className="rounded-lg border border-red-800 px-3 py-2 text-[13px] text-red-200 hover:bg-red-950/60" title={L('Presupuesto, gobernadores, pactos, exigencias y órdenes escritas', 'Budget, governors, pacts, demands and written orders')}>
          📜 {L('Registro de gobierno', 'Government ledger')}
        </button>
        <button onClick={onClose} className="rounded-lg border border-white/20 px-3 py-2 text-[13px] hover:bg-white/10">
          {L('Volver al palacio', 'Back to the palace')} ✕
        </button>
      </header>
      <div className="relative flex min-h-0 flex-1 gap-4 p-5">
        {/* lo que hay sobre la mesa */}
        <aside className="w-[340px] shrink-0 space-y-3 overflow-y-auto">
          <div className="rounded-xl border border-red-900/60 bg-black/75 p-3">
            <div className="mb-1 font-display text-[13px] font-bold uppercase tracking-widest text-red-300">⛓ {L('Exigencias de los sindicatos', 'Union demands')}</div>
            {p.synd.length === 0 && <div className="text-[13px] text-slate-500">{L('Hoy nadie exige nada. Hoy.', 'Nobody demands anything today. Today.')}</div>}
            {p.synd.map((d) => (
              <div key={d.id} className="border-t border-white/5 py-1.5 text-[13px]">
                <b className="text-red-200">{d.synd}</b> <span className="text-slate-300">{d.text}</span>
                <div className="text-[11px] text-amber-300/80">{L(`Plazo: jornada ${d.until}`, `Deadline: day ${d.until}`)}</div>
              </div>
            ))}
            {p.synd.length > 0 && (
              <button onClick={onRegistro} className="mt-1 text-[12px] text-red-300 underline hover:text-red-100">
                {L('Atenderlas en el registro', 'Handle them in the ledger')}
              </button>
            )}
          </div>
          <div className="rounded-xl border border-red-900/60 bg-black/75 p-3">
            <div className="mb-1 font-display text-[13px] font-bold uppercase tracking-widest text-red-300">🗳 {L('La última Gran Asamblea', 'The last Grand Assembly')}</div>
            {!a && <div className="text-[13px] text-slate-500">{L(`Los gobernadores se reunirán en la jornada ${p.assembly.next}.`, `The governors will meet on day ${p.assembly.next}.`)}</div>}
            {a && (
              <>
                <div className="text-[11px] text-slate-500">{L(`Jornada ${a.turn}`, `Day ${a.turn}`)}</div>
                <p className="mt-1 text-[13px] italic text-slate-300">{a.summary}</p>
                {a.lines.slice(0, 6).map((l) => (
                  <div key={l.sys} className="mt-1 text-[12px]">
                    <b className={l.stance === 'leal' ? 'text-emerald-300' : l.stance === 'díscolo' ? 'text-amber-300' : 'text-red-400'}>{l.who}</b> <span className="text-slate-400">{l.text}</span>
                  </div>
                ))}
              </>
            )}
          </div>
        </aside>
        {/* la escena */}
        <main className="flex min-w-0 flex-1 flex-col rounded-xl border border-red-900/60 bg-black/60 backdrop-blur-[2px]">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 font-serif text-[17px] leading-relaxed">
            <div className="flex items-start gap-3">
              <Foto dir="retratos" k="ysolda" sign="📜" name="Ysolda" className="h-16 w-16 shrink-0 border border-red-900" round label={false} />
              <p className="italic text-slate-300">{entrada}</p>
            </div>
            {hoy.map((x, i) => (
              <div key={i} className="space-y-2">
                <div className="rounded-lg border-l-4 border-red-600 bg-red-950/30 px-3 py-2 font-sans text-[15px] text-red-100">
                  <span className="mr-1 text-[11px] font-bold uppercase tracking-widest text-red-400">♛ {L('El Rey', 'The King')}</span> {x.dice}
                </div>
                <p className="whitespace-pre-line text-slate-200">{x.texto}</p>
                {x.delta !== 0 && (
                  <div className={`font-sans text-[12px] ${x.delta > 0 ? 'text-emerald-300' : 'text-red-400'}`}>
                    {L('Respeto', 'Respect')} {x.delta > 0 ? '+' : ''}
                    {x.delta}
                  </div>
                )}
              </div>
            ))}
            {busy && <p className="animate-pulse italic text-slate-400">{L('La sala escucha…', 'The hall listens…')}</p>}
            <div ref={end} />
          </div>
          <div className="border-t border-red-900/50 p-3">
            <textarea
              rows={3}
              value={txt}
              onChange={(e) => setTxt(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), void hablar())}
              placeholder={
                hoy.length
                  ? L('Contesta a la sala…', 'Answer the hall…')
                  : L('Habla a la Asamblea: promete, explica, pide paciencia o hierro. Lo que digas cuenta (la primera vez de cada jornada mueve tu Respeto).', 'Address the Assembly: promise, explain, ask for patience or iron. Your words count (the first time each day moves your Respect).')
              }
              className="w-full rounded-lg border border-red-800/70 bg-black/80 p-3 text-[16px] outline-none focus:border-red-500"
            />
            <div className="mt-1 flex justify-end">
              <button onClick={() => void hablar()} disabled={busy || !txt.trim()} className="rounded-lg bg-red-800 px-5 py-2 font-bold hover:bg-red-700 disabled:opacity-50">
                {L('Hablar a la sala ▸', 'Address the hall ▸')}
              </button>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
