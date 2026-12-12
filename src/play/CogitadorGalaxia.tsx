// ☩ La Cogitadora Maldita en la Gran Cruzada: asuntos pendientes, consejos de DeepSeek, chat directo (con su voz
// de Polly) y lo que sabes de los mandos enemigos.
import ConDama from './ConDama';
import Foto from './Foto';
import { useEffect, useRef, useState } from 'react';
import { L, useLang } from '../i18n';
import Cogitator from '../tutorial/Cogitator';
import { speak, speakMsg, speaking } from './voice';
import { AlmaBar, SecretoNota, TonoTag } from './alma/AlmaUI';
import { COGITADORA } from './alma/fichas';
import { gstate, save } from './galaxia/estado';
import { alerts, ase, askCog, type Alert, type Go, type Sev } from './galaxia/asesor';
import { ag, AGENDAS, decipherPlan, INTEL_COST, leaderFull, ORDEN, planKnown, TRAIT_NAME, type Trait } from './galaxia/agentes';
import { dip, LEADER, RIVALS } from './galaxia/diplomacia';
import { emp } from './galaxia/empireo';

type Tab = 'asuntos' | 'pregunta' | 'consejos' | 'mandos';
const SEV: Record<Sev, { color: string; name: () => string }> = {
  urgente: { color: '#f87171', name: () => L('Urgente', 'Urgent') },
  aviso: { color: '#fbbf24', name: () => L('Aviso', 'Notice') },
  idea: { color: '#a8a29e', name: () => L('Idea', 'Idea') },
};

export default function CogitadorGalaxia({
  onGo,
  line,
  open,
  setOpen,
  onTutorial,
  hideLauncher,
  ordenes,
}: {
  onGo: (go: Go) => void;
  line: string | null;
  open: boolean;
  setOpen: (v: boolean) => void;
  onTutorial: () => void;
  hideLauncher?: boolean;
  /** Órdenes de Circe que esperan tu visto bueno: las de este gabinete y las de otras salas. */
  ordenes?: { aqui: number; resto: number; onAqui: () => void; onTodas: () => void };
}) {
  useLang();
  const g = gstate()!;
  const [tab, setTab] = useState<Tab>('asuntos');
  const [txt, setTxt] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [bubble, setBubble] = useState<string | null>(null);
  const [talk, setTalk] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const list = alerts(g);
  const pendientes = (ordenes?.aqui ?? 0) + (ordenes?.resto ?? 0);
  const hot = list.filter((x) => x.sev !== 'idea').length + pendientes;
  const chat = ase(g).chat;
  useEffect(() => void end.current?.scrollIntoView({ block: 'end' }), [chat.length, busy, tab]);
  // un consejo nuevo aparece como bocadillo junto a ella
  useEffect(() => {
    if (!line) return;
    setBubble(line);
    const t = setTimeout(() => setBubble(null), Math.max(9000, line.length * 75));
    return () => clearTimeout(t);
  }, [line]);
  // la boca se mueve mientras suena su voz
  useEffect(() => {
    const id = setInterval(() => setTalk(speaking()), 250);
    return () => clearInterval(id);
  }, []);

  const send = async (q?: string) => {
    const t = (q ?? txt).trim();
    if (!t || busy) return;
    setTxt('');
    setBusy(true);
    setTab('pregunta');
    const r = await askCog(t).finally(() => setBusy(false));
    const said = gstate() && ase(gstate()!).chat.at(-1);
    speakMsg(said && said.who === 'cog' ? said : { text: r }, 'cogitador');
  };
  const go = (a: Alert) => {
    if (!a.go) return;
    if (a.go.kind === 'intel') return setTab('mandos');
    onGo(a.go);
  };

  return (
    <>
      {/* ella, abajo a la izquierda */}
      <div className={`fixed bottom-3 left-3 z-[126] items-end gap-2 ${hideLauncher ? 'hidden' : 'flex'}`} data-tour="cogitadora">
        <button
          onClick={() => setOpen(!open)}
          className="relative rounded-full border border-red-700/60 bg-black/80 p-1 shadow-xl hover:border-red-500"
          title={L('La Cogitadora Maldita: asuntos, consejos y preguntas', 'The Cursed Cogitator: matters, advice, and questions')}
        >
          <Cogitator mood={list.some((x) => x.sev === 'urgente') ? 'preocupado' : busy ? 'pensando' : 'malvado'} talking={talk || busy} walking={false} facing="right" size={64} />
          {hot > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white">{hot}</span>}
        </button>
        {bubble && !open && (
          <div
            onClick={() => (setOpen(true), setTab('consejos'), setBubble(null))}
            className="mb-2 max-h-[45vh] max-w-[440px] cursor-pointer overflow-y-auto rounded-xl rounded-bl-none border border-red-700/60 bg-black/90 px-3 py-2 text-[13px] leading-snug text-red-50 shadow-2xl"
          >
            {bubble}
          </div>
        )}
      </div>

      {open && (
        <div data-tour="cog-panel" className="fixed bottom-24 left-3 z-[127] flex h-[62vh] w-[min(440px,94vw)] flex-col rounded-xl border border-red-700/60 bg-[#0D0607]/95 text-slate-100 shadow-2xl">
          <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
            <Foto dir="retratos" k="cogitadora" sign="☩" name={L('La Cogitadora Maldita', 'The Cursed Cogitator')} className="h-9 w-9" round />
            <div className="font-display text-[14px] font-bold uppercase tracking-widest text-red-300">{L('La Cogitadora Maldita', 'The Cursed Cogitator')}</div>
            <button onClick={onTutorial} className="ml-auto rounded border border-red-700/50 px-2 py-0.5 text-[11px] text-red-200 hover:bg-red-900/40" title={L('Repetir el turbotutorial demoníaco', 'Replay the daemonic turbotutorial')}>
              ⛧ {L('Turbotutorial', 'Turbotutorial')}
            </button>
            <button onClick={() => setOpen(false)} className="rounded px-2 text-slate-400 hover:bg-white/10">
              ✕
            </button>
          </div>
          <div className="flex gap-1 border-b border-white/10 px-2 pt-1.5">
            {(
              [
                ['asuntos', L(`☩ Asuntos${hot ? ` (${hot})` : ''}`, `☩ Matters${hot ? ` (${hot})` : ''}`)],
                ['pregunta', L('🗨 Pregúntale', '🗨 Ask her')],
                ['consejos', L('📜 Consejos', '📜 Advice')],
                ['mandos', L('🕵 Mandos', '🕵 Commands')],
              ] as [Tab, string][]
            ).map(([id, label]) => (
              <button key={id} onClick={() => setTab(id)} className={`rounded-t px-2 py-1 text-[12px] font-bold ${tab === id ? 'bg-red-950/60 text-red-100' : 'text-slate-400 hover:bg-white/5'}`}>
                {label}
              </button>
            ))}
          </div>
          {msg && <div className="border-b border-white/10 bg-red-950/40 px-3 py-1 text-[12px]">{msg}</div>}
          <div className="min-h-0 flex-1 overflow-y-auto p-3 text-[12px]">
            {tab === 'asuntos' && ordenes && pendientes > 0 && (
              <div className="mb-2 rounded border border-amber-600/70 bg-amber-950/30 p-2" style={{ borderLeft: '3px solid #f59e0b' }}>
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">🜏 {L('Órdenes de Circe por revisar', 'Circe’s orders to review')}</div>
                <div className="mt-0.5 text-slate-200">
                  {L(
                    `Circe te ha preparado ${pendientes} orden${pendientes === 1 ? '' : 'es'} que esperan tu visto bueno. Nada cambia en el mapa hasta que las confirmes.`,
                    `Circe has prepared ${pendientes} order${pendientes === 1 ? '' : 's'} awaiting your approval. Nothing changes on the map until you confirm.`,
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {ordenes.aqui > 0 && (
                    <button onClick={ordenes.onAqui} className="rounded border border-amber-600 bg-amber-900/40 px-2 py-0.5 text-[11px] font-bold text-amber-100 hover:bg-amber-800/50">
                      {L(`Revisar las de este gabinete (${ordenes.aqui}) ▸`, `Review this cabinet's (${ordenes.aqui}) ▸`)}
                    </button>
                  )}
                  {ordenes.resto > 0 && (
                    <button onClick={ordenes.onTodas} className="rounded border border-amber-700/60 px-2 py-0.5 text-[11px] text-amber-200 hover:bg-amber-900/40">
                      {ordenes.aqui > 0 ? L(`Ver también las de otras salas (${ordenes.resto}) ▸`, `See the other rooms' too (${ordenes.resto}) ▸`) : L(`Ver el parte de operaciones (${ordenes.resto}) ▸`, `See the operations brief (${ordenes.resto}) ▸`)}
                    </button>
                  )}
                </div>
              </div>
            )}
            {tab === 'asuntos' &&
              (list.length ? (
                <div className="space-y-1.5">
                  {list.map((a) => (
                    <div key={a.id} className="flex items-start gap-2 rounded border border-white/10 bg-white/[0.03] p-1.5" style={{ borderLeft: `3px solid ${SEV[a.sev].color}` }}>
                      <span className="text-[15px] leading-none">{a.icon}</span>
                      <div className="flex-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: SEV[a.sev].color }}>
                          {SEV[a.sev].name()}
                        </div>
                        <div>{a.text}</div>
                      </div>
                      {a.go && a.go.kind !== 'pasos' && (
                        <button onClick={() => go(a)} className="shrink-0 rounded border border-red-600/50 px-1.5 py-0.5 text-[11px] text-red-200 hover:bg-red-900/40">
                          {L('Ir ▸', 'Go ▸')}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-slate-400">{L('Nada pendiente, mi Rey. Hasta los demonios descansan… un poco.', 'Nothing pending, my King. Even daemons rest… a little.')}</div>
              ))}

            {tab === 'pregunta' && (
              <div className="space-y-1.5">
                {ase(g).alma && <AlmaBar alma={ase(g).alma!} ficha={COGITADORA} color="#ef4444" />}
                {chat.length === 0 && <div className="text-slate-400">{L('Pregúntame lo que quieras: qué hacer, cómo funciona algo, qué trama el enemigo. Te contesto en voz alta.', 'Ask me anything: what to do, how something works, what the enemy is plotting. I answer aloud.')}</div>}
                {chat.map((m, i) => (
                  <div key={i} className={`rounded px-2 py-1 text-[13px] ${m.who === 'rey' ? 'ml-8 bg-red-950/40 text-right text-red-100' : 'mr-4 bg-white/[0.04] text-slate-100'}`}>
                    {m.who === 'cog' && ((m.tono && m.tono !== 'neutral') || m.nuevo) && (
                      <div className="text-[10px]">
                        <TonoTag tono={m.tono} nuevo={m.nuevo} />
                      </div>
                    )}
                    <ConDama text={m.text} />
                    {m.who === 'cog' && <SecretoNota id={m.secreto} ficha={COGITADORA} />}
                  </div>
                ))}
                {busy && <div className="animate-pulse text-red-300/70">{L('Sus tentáculos teclean…', 'Her tentacles type away…')}</div>}
                <div ref={end} />
              </div>
            )}

            {tab === 'consejos' && (
              <div className="space-y-2">
                {ase(g).advice.length === 0 && <div className="text-slate-400">{L('Al terminar cada turno te diré qué atender.', 'At the end of each turn I will tell you what needs attention.')}</div>}
                {[...ase(g).advice].reverse().map((a, i) => (
                  <div key={i} className="rounded border border-white/10 bg-white/[0.03] p-2">
                    <div className="mb-0.5 text-[10px] uppercase tracking-wider text-red-300/80">{L('Turno', 'Turn')} {a.turn}</div>
                    <div className="text-[13px] leading-snug">{a.text}</div>
                    <button onClick={() => speak(a.text, 'cogitador')} className="mt-1 text-[11px] text-red-300 hover:underline">
                      🔊 {L('Repetir', 'Repeat')}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {tab === 'mandos' && (
              <div className="space-y-2">
                {RIVALS.filter((f) => dip(g).rel[f].contact).length === 0 && <div className="text-slate-400">{L('Aún no has contactado con ninguna potencia. Explora.', 'You have not contacted any rival power yet. Explore.')}</div>}
                {RIVALS.filter((f) => dip(g).rel[f].contact).map((f) => {
                  const a = ag(g);
                  const p = a.plan[f];
                  const known = planKnown(g, f);
                  const per = a.per[f];
                  return (
                    <div key={f} className="rounded border p-2" style={{ borderColor: `${LEADER[f].color}66` }}>
                      <div className="font-bold" style={{ color: LEADER[f].color }}>
                        {LEADER[f].sign} {leaderFull(g, f)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {L('Agenda', 'Agenda')}: {AGENDAS[f][per.agenda]} · {L('manía', 'quirk')}: {per.mania}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-3 text-[11px]">
                        {(Object.keys(per.t) as Trait[]).map((k) => (
                          <span key={k}>
                            {TRAIT_NAME[k]} <b>{per.t[k]}</b>
                          </span>
                        ))}
                      </div>
                      <div className="mt-1 text-[11px]">
                        {L('Rencor contra ti:', 'Grudge against you:')}{' '}
                        <span className="inline-block h-1.5 w-24 overflow-hidden rounded bg-black/60 align-middle">
                          <span className="block h-full bg-red-600" style={{ width: `${a.rencor[f]}%` }} />
                        </span>{' '}
                        {a.rencor[f]}
                      </div>
                      {a.mem[f].length > 0 && <div className="mt-1 text-[11px] italic text-slate-400">{L('Recuerda:', 'Remembers:')} {a.mem[f].slice(-2).join(' · ')}</div>}
                      <div className="mt-1.5 text-[12px]">
                        {p && !p.done ? (
                          known ? (
                            <>
                              <b>
                                {ORDEN[p.orden].sign} {ORDEN[p.orden].name}:
                              </b>{' '}
                              {p.text} <span className="text-slate-500">({L('hasta el turno', 'until turn')} {p.until})</span>
                              {p.dia && <div className="mt-0.5 italic text-red-100">«{p.dia}»</div>}
                            </>
                          ) : (
                            <span className="text-slate-400">
                              {L('Plan secreto.', 'Secret plan.')}{' '}
                              <button
                                onClick={() => {
                                  const r = decipherPlan(f, (n) => {
                                    const e = emp(g);
                                    if (e.research < n) return false;
                                    e.research -= n;
                                    return true;
                                  });
                                  setMsg(r ?? L(`🕵 Plan de ${LEADER[f].name} descifrado.`, `🕵 ${LEADER[f].name}'s plan deciphered.`));
                                  save();
                                }}
                                className="rounded border border-red-600/50 px-1.5 text-[11px] text-red-200 hover:bg-red-900/40"
                              >
                                {L('Descifrar', 'Decipher')} · {INTEL_COST} 🔮
                              </button>
                            </span>
                          )
                        ) : (
                          <span className="text-slate-500">{L('Sin plan en marcha.', 'No active plan.')}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div className="text-[11px] text-slate-500">{L('Sus planes se conocen con un tratado de comercio o alianza, al ver venir sus flotas, o descifrándolos con conocimiento de la reserva.', 'Their plans are revealed via trade/alliance treaties, spotting approaching fleets, or deciphering them using reserve lore.')}</div>
              </div>
            )}
          </div>
          <div className="border-t border-white/10 p-2">
            <div className="mb-1 flex flex-wrap gap-1">
              {[
                L('¿Qué hago este turno?', 'What should I do this turn?'),
                L('¿Qué trama el enemigo?', 'What is the enemy plotting?'),
                L('¿Cómo funciona la investigación?', 'How does research work?'),
              ].map((q) => (
                <button
                  key={q}
                  disabled={busy}
                  onClick={() => void send(q)}
                  className="rounded-full border border-red-600/40 px-2 py-0.5 text-[11px] text-red-200 hover:bg-red-900/40 disabled:opacity-40"
                >
                  {q}
                </button>
              ))}
            </div>
            <div className="flex gap-1">
              <input
                value={txt}
                onChange={(e) => setTxt(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void send()}
                placeholder={L('Pregúntale a la Cogitadora…', 'Ask the Cogitator…')}
                className="flex-1 rounded border border-white/15 bg-black/60 px-2 py-1 text-[12px]"
              />
              <button onClick={() => void send()} disabled={busy || !txt.trim()} className="rounded bg-red-800 px-3 text-[12px] font-bold disabled:opacity-40">
                ➤
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
