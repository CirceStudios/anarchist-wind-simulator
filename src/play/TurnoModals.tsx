// 🜏 Ventanas del fin de turno: los imperios deliberan (el turno espera a sus decisiones), misión cumplida y la
// investigación obligatoria (si el Empíreo se queda sin estudio, no se te deja seguir sin elegir uno).
import * as sfx from './sfx';
import { useEffect } from 'react';
import { type GState } from './galaxia/estado';
import { bagText } from './galaxia/estado';
import { type Mission } from './galaxia/politica';
import { BRANCHES, emp, recommendTech, research, researchOptions, techCost } from './galaxia/empireo';
import { LEADER, type Rival } from './galaxia/diplomacia';
import { speak } from './voice';
import { L } from '../i18n';

type St = 'run' | 'ok';
export interface Delib {
  calls: St;
  docs: St;
  facs: Record<string, St>;
  council?: Record<string, St>; // consejos de mando de los imperios rivales (tesoro, flotas, guarniciones…)
  voices?: St; // caudillos al intercom y audiencias de Circe
}
const facName = (f: string) => (LEADER[f as Rival] ? `${LEADER[f as Rival].sign} ${LEADER[f as Rival].name}` : f === 'llama' ? L('La Llama Negra', 'The Black Flame') : f);
const mark = (s: St) => (s === 'ok' ? <span className="text-emerald-400">✓</span> : <span className="inline-block animate-spin text-amber-300">⟳</span>);

export function DecisionModals({ g, delib, won, onWon, quiet, onEmpireo }: { g: GState; delib: Delib | null; won: Mission[]; onWon: () => void; quiet: boolean; onEmpireo: () => void }) {
  useEffect(() => {
    if (!won.length) return;
    sfx.click('build');
    speak(
      won.length > 1
        ? L(`Misiones cumplidas, mi Rey: ${won.map((m) => m.title).join(', ')}.`, `Missions completed, my King: ${won.map((m) => m.title).join(', ')}.`)
        : L(`Misión cumplida, mi Rey: ${won[0].title}.`, `Mission completed, my King: ${won[0].title}.`),
      'cogitador',
    );
  }, [won]);
  const needResearch = !emp(g).goal && researchOptions(g).length > 0;

  if (delib)
    return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/55 p-4">
        <div className="w-[min(380px,100%)] rounded-xl border border-red-700/60 bg-[#0D0607] p-4 text-[13px] text-slate-100 shadow-2xl">
          <div className="mb-2 font-display text-[15px] font-bold uppercase tracking-widest text-red-300">🜏 {L('Turno de los imperios', 'Turn of the Empires')}</div>
          <div className="mb-2 text-[12px] text-slate-400">{L('Sus flotas ya se han movido. Ahora sus mandos deciden qué harán.', 'Their fleets have moved. Now their high commands decide what to do next.')}</div>
          <div className="space-y-1">
            <div className="flex justify-between">
              <span>📡 {L('Llamadas entrantes', 'Incoming transmissions')}</span>
              {mark(delib.calls)}
            </div>
            <div className="flex justify-between">
              <span>⚙ {L('Doctrinas de guerra', 'War doctrines')}</span>
              {mark(delib.docs)}
            </div>
            {delib.voices && (
              <div className="flex justify-between">
                <span>🗣 {L('Voces: intercom y audiencias', 'Voices: intercom & audiences')}</span>
                {mark(delib.voices)}
              </div>
            )}
            {Object.entries(delib.facs).map(([f, s]) => (
              <div key={f} className="flex justify-between">
                <span>{facName(f)} {L('decide su plan', 'decides their plan')}</span>
                {mark(s)}
              </div>
            ))}
            {Object.entries(delib.council ?? {}).map(([f, s]) => (
              <div key={`c-${f}`} className="flex justify-between">
                <span>🏛 {L('Consejo de', 'Council of')} {facName(f)}: {L('gobierna su imperio', 'governs its empire')}</span>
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
          <div className="mb-2 text-center font-display text-xl font-bold uppercase tracking-widest text-amber-300">📜 {L('¡Misión cumplida!', 'Mission Complete!')}</div>
          {won.map((m) => (
            <div key={m.id} className="mb-2 rounded-lg border border-amber-700/40 bg-black/40 p-2">
              <div className="font-bold text-amber-100">{m.title}</div>
              <div className="text-[12px] text-slate-400">{m.guild} {L('paga lo prometido.', 'pays as promised.')}</div>
              <div className="mt-1 text-[13px] text-emerald-300">+ {bagText(m.reward)} · +3 {L('de Respeto', 'Respect')} 👑</div>
            </div>
          ))}
          <button onClick={onWon} className="mt-1 w-full rounded-lg bg-amber-600 py-1.5 font-bold text-black hover:bg-amber-500">
            {L('¡Por la Anarquía! ▶', 'For Anarchy! ▶')}
          </button>
        </div>
      </div>
    );

  if (needResearch && !quiet)
    return (
      <div className="fixed inset-0 z-[170] flex items-center justify-center bg-black/70 p-4">
        <div className="w-[min(560px,100%)] rounded-xl border border-violet-600/70 bg-[#0B0612] p-4 text-slate-100 shadow-2xl">
          <div className="font-display text-lg font-bold uppercase tracking-widest text-violet-300">🔮 {L('El Empíreo está callado', 'The Empyrean is silent')}</div>
          <div className="mb-2 text-[12px] text-slate-400">{L('No hay ninguna investigación en curso y el conocimiento se pudre en la reserva. Elige una para seguir.', 'No research is currently active and lore is rotting in reserve. Choose one to continue.')}</div>
          <div className="grid max-h-[55vh] gap-1.5 overflow-y-auto sm:grid-cols-2">
            {(() => {
              // la ⭐ recomendada, primero
              const rec = recommendTech(g)?.id;
              return researchOptions(g).sort((a, b) => Number(b.id === rec) - Number(a.id === rec));
            })().map((t) => (
              <button key={t.id} onClick={() => (research(t.id), sfx.click('build'))} className={`rounded-lg border bg-violet-950/30 p-2 text-left hover:bg-violet-900/50 ${t.id === recommendTech(g)?.id ? 'border-amber-500/70' : 'border-violet-700/50'}`}>
                <div className="text-[13px] font-bold" style={{ color: BRANCHES[t.branch].color }}>
                  {t.id === recommendTech(g)?.id ? '⭐ ' : ''}
                  {BRANCHES[t.branch].sign} {t.name}
                </div>
                {t.id === recommendTech(g)?.id && <div className="text-[10px] text-amber-300">{L('Recomendada', 'Recommended')}: {recommendTech(g)?.why}</div>}
                <div className="text-[11px] text-slate-300">{t.text}</div>
                <div className="text-[10px] text-slate-500">{techCost(t, g)} {L('de conocimiento', 'lore')}</div>
              </button>
            ))}
          </div>
          <button onClick={onEmpireo} className="mt-2 text-[12px] text-violet-300 underline-offset-2 hover:underline">
            {L('Abrir el Empíreo para verlo todo', 'Open the Empyrean to view all')}
          </button>
        </div>
      </div>
    );
  return null;
}
