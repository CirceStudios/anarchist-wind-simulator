// 🜏 Ventanas del fin de turno: los imperios deliberan (el turno espera a sus decisiones), misión cumplida y la
// investigación obligatoria (si el Empíreo se queda sin estudio, no se te deja seguir sin elegir uno).
import * as sfx from './sfx';
import { useEffect } from 'react';
import { type GState } from './galaxia/estado';
import { bagText } from './galaxia/estado';
import { type Mission } from './galaxia/politica';
import { BRANCHES, emp, research, researchOptions, techCost } from './galaxia/empireo';
import { LEADER, type Rival } from './galaxia/diplomacia';
import { speak } from './voice';

type St = 'run' | 'ok';
export interface Delib {
  calls: St;
  docs: St;
  facs: Record<string, St>;
  council?: Record<string, St>; // consejos de mando de los imperios rivales (tesoro, flotas, guarniciones…)
  voices?: St; // caudillos al intercom y audiencias de Circe
}
const FAC_LABEL: Record<string, string> = { llama: 'La Llama Negra' };
const facName = (f: string) => (LEADER[f as Rival] ? `${LEADER[f as Rival].sign} ${LEADER[f as Rival].name}` : (FAC_LABEL[f] ?? f));
const mark = (s: St) => (s === 'ok' ? <span className="text-emerald-400">✓</span> : <span className="inline-block animate-spin text-amber-300">⟳</span>);

export function DecisionModals({ g, delib, won, onWon, quiet, onEmpireo }: { g: GState; delib: Delib | null; won: Mission[]; onWon: () => void; quiet: boolean; onEmpireo: () => void }) {
  useEffect(() => {
    if (!won.length) return;
    sfx.click('build');
    speak(won.length > 1 ? `Misiones cumplidas, mi Rey: ${won.map((m) => m.title).join(', ')}.` : `Misión cumplida, mi Rey: ${won[0].title}.`, 'cogitador');
  }, [won]);
  const needResearch = !emp(g).goal && researchOptions(g).length > 0;

  if (delib)
    return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/55 p-4">
        <div className="w-[min(380px,100%)] rounded-xl border border-red-700/60 bg-[#0D0607] p-4 text-[13px] text-slate-100 shadow-2xl">
          <div className="mb-2 font-display text-[15px] font-bold uppercase tracking-widest text-red-300">🜏 Turno de los imperios</div>
          <div className="mb-2 text-[12px] text-slate-400">Sus flotas ya se han movido. Ahora sus mandos deciden qué harán.</div>
          <div className="space-y-1">
            <div className="flex justify-between">
              <span>📡 Llamadas entrantes</span>
              {mark(delib.calls)}
            </div>
            <div className="flex justify-between">
              <span>⚙ Doctrinas de guerra</span>
              {mark(delib.docs)}
            </div>
            {delib.voices && (
              <div className="flex justify-between">
                <span>🗣 Voces: intercom y audiencias</span>
                {mark(delib.voices)}
              </div>
            )}
            {Object.entries(delib.facs).map(([f, s]) => (
              <div key={f} className="flex justify-between">
                <span>{facName(f)} decide su plan</span>
                {mark(s)}
              </div>
            ))}
            {Object.entries(delib.council ?? {}).map(([f, s]) => (
              <div key={`c-${f}`} className="flex justify-between">
                <span>🏛 Consejo de {facName(f)}: gobierna su imperio</span>
                {mark(s)}
              </div>
            ))}
          </div>
        </div>
      </div>
    );

  if (won.length)
    return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/65 p-4" onClick={onWon}>
        <div className="w-[min(460px,100%)] rounded-xl border border-amber-500/70 bg-[#120A05] p-4 text-slate-100 shadow-2xl" onClick={(e) => e.stopPropagation()}>
          <div className="mb-2 text-center font-display text-xl font-bold uppercase tracking-widest text-amber-300">📜 ¡Misión cumplida!</div>
          {won.map((m) => (
            <div key={m.id} className="mb-2 rounded-lg border border-amber-700/40 bg-black/40 p-2">
              <div className="font-bold text-amber-100">{m.title}</div>
              <div className="text-[12px] text-slate-400">{m.guild} paga lo prometido.</div>
              <div className="mt-1 text-[13px] text-emerald-300">+ {bagText(m.reward)} · +3 de Respeto 👑</div>
            </div>
          ))}
          <button onClick={onWon} className="mt-1 w-full rounded-lg bg-amber-600 py-1.5 font-bold text-black hover:bg-amber-500">
            ¡Por la Anarquía! ▶
          </button>
        </div>
      </div>
    );

  if (needResearch && !quiet)
    return (
      <div className="fixed inset-0 z-[170] flex items-center justify-center bg-black/70 p-4">
        <div className="w-[min(560px,100%)] rounded-xl border border-violet-600/70 bg-[#0B0612] p-4 text-slate-100 shadow-2xl">
          <div className="font-display text-lg font-bold uppercase tracking-widest text-violet-300">🔮 El Empíreo está callado</div>
          <div className="mb-2 text-[12px] text-slate-400">No hay ninguna investigación en curso y el conocimiento se pudre en la reserva. Elige una para seguir.</div>
          <div className="grid max-h-[55vh] gap-1.5 overflow-y-auto sm:grid-cols-2">
            {researchOptions(g).map((t) => (
              <button key={t.id} onClick={() => (research(t.id), sfx.click('build'))} className="rounded-lg border border-violet-700/50 bg-violet-950/30 p-2 text-left hover:bg-violet-900/50">
                <div className="text-[13px] font-bold" style={{ color: BRANCHES[t.branch].color }}>
                  {BRANCHES[t.branch].sign} {t.name}
                </div>
                <div className="text-[11px] text-slate-300">{t.text}</div>
                <div className="text-[10px] text-slate-500">{techCost(t, g)} de conocimiento</div>
              </button>
            ))}
          </div>
          <button onClick={onEmpireo} className="mt-2 text-[12px] text-violet-300 underline-offset-2 hover:underline">
            Abrir el Empíreo para verlo todo
          </button>
        </div>
      </div>
    );
  return null;
}
