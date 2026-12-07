// 📡 El Comunicador: canales con los líderes rivales (DeepSeek + Polly), intercepciones entre IAs y doctrinas enemigas.
import Foto from './Foto';
import AliadoCanal from './AliadoCanal';
import EnclaveCanal from './EnclaveCanal';
import { en, enFound, PIRATE_GOD } from './galaxia/enclave';
import { LLAMA_LEADER, st as llamaSt } from './galaxia/llama';
import { useEffect, useRef, useState } from 'react';
import {
  answer,
  canRead,
  DECIPHER_COST,
  dip,
  dipBag,
  DOC,
  inclination,
  LEADER,
  MAX_TREATY,
  myOptions,
  PKIND,
  propose,
  reply,
  talkLeader,
  readTalk,
  RIVALS,
  TRADE,
  TREATY_INFO,
  writeCall,
  writeIntercept,
  type Call,
  type PKind,
  type Rival,
} from './galaxia/diplomacia';
import { GRES, GRES_INFO, type GRes, type GState } from './galaxia/estado';
import { speak } from './voice';
import { bondLabel } from './galaxia/vinculos';

type Tab = 'canales' | 'intercepciones' | 'doctrinas';
type Bag = Partial<Record<GRes, number>>;

function BagPick({ value, onChange, label }: { value: Bag; onChange: (b: Bag) => void; label: string }) {
  const [k, setK] = useState<GRes>('oro');
  const [n, setN] = useState(10);
  return (
    <div className="flex flex-wrap items-center gap-1 text-[11px]">
      <span className="w-16 text-slate-400">{label}</span>
      <select value={k} onChange={(e) => setK(e.target.value as GRes)} className="rounded bg-black/60 px-1 py-0.5">
        {GRES.map((r) => (
          <option key={r} value={r}>
            {GRES_INFO[r].sign} {GRES_INFO[r].name}
          </option>
        ))}
      </select>
      <input type="number" min={1} max={200} value={n} onChange={(e) => setN(Math.max(1, Math.min(200, +e.target.value || 1)))} className="w-14 rounded bg-black/60 px-1 py-0.5" />
      <button onClick={() => onChange({ ...value, [k]: (value[k] ?? 0) + n })} className="rounded border border-white/15 px-1.5 hover:bg-white/10">
        ＋
      </button>
      <span className="text-slate-200">{dipBag(value)}</span>
      {Object.keys(value).length > 0 && (
        <button onClick={() => onChange({})} className="text-slate-500 hover:text-red-300">
          ✕
        </button>
      )}
    </div>
  );
}

const INTER_KIND: Record<string, string> = {
  coalicion: 'coalición contra ti',
  guerra: 'choque fronterizo',
  comercio: 'acuerdo',
  pacto: 'pacto de no agresión',
  paz: 'tratado de paz',
  rumor: 'rumores',
};

export default function ComunicadorPanel({ g, onClose, onNotes }: { g: GState; onClose: () => void; onNotes: (n: string[]) => void }) {
  const d = dip(g);
  const firstPending = d.calls.find((c) => c.state === 'pendiente' && !c.mine)?.fac ?? RIVALS.find((f) => (d.rel[f].talk ?? []).some((m) => m.new));
  const [fac, setFac] = useState<Rival>(firstPending ?? RIVALS.find((f) => d.rel[f].contact) ?? 'imperio');
  const [tab, setTab] = useState<Tab>('canales');
  const [ally, setAlly] = useState(!firstPending && !RIVALS.some((f) => d.rel[f].contact)); // sin otros contactos, abre con la aliada
  const [pirate, setPirate] = useState(false); // canal del Dios Pirata (enclave encontrado)
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [kind, setKind] = useState<PKind | ''>('');
  const [give, setGive] = useState<Bag>({});
  const [take, setTake] = useState<Bag>({});
  const [msg, setMsg] = useState('');
  const [, bump] = useState(0);
  const refresh = () => bump((x) => x + 1);
  const log = useRef<HTMLDivElement>(null);
  const rel = d.rel[fac];
  const L = LEADER[fac];
  const calls = d.calls.filter((c) => c.fac === fac);
  const pend = calls.find((c) => c.state === 'pendiente' && !c.mine);
  const opts = myOptions(g, fac);

  // al abrir un canal con una llamada sin mensaje, DeepSeek lo escribe y Polly lo dice
  useEffect(() => {
    if (!pend || pend.msgs.length || busy) return;
    setBusy(true);
    void writeCall(pend.id).then((t) => {
      setBusy(false);
      if (t) speak(t, L.voice);
      refresh();
    });
  }, [fac, pend?.id]);
  useEffect(() => {
    log.current?.scrollTo({ top: 1e6 });
  });
  // lo que te dijo por su cuenta mientras no mirabas: se oye al abrir su canal
  useEffect(() => {
    if (ally) return;
    const said = readTalk(g, fac);
    if (said.length) speak(said.join(' '), L.voice);
  }, [fac, ally]);
  useEffect(() => {
    setKind('');
    setGive({});
    setTake({});
    setText('');
  }, [fac]);

  const doReply = async (c: Call) => {
    if (!text.trim()) return;
    setBusy(true);
    const t = await reply(c.id, text.trim());
    setText('');
    setBusy(false);
    if (t) speak(t, L.voice);
    refresh();
  };
  const doTalk = async () => {
    if (!text.trim()) return;
    const t0 = text.trim();
    setText('');
    setBusy(true);
    const r = await talkLeader(fac, t0);
    setBusy(false);
    if (r) {
      speak(r.text, L.voice);
      setMsg(
        r.closed
          ? `📴 ${L.name} da la conversación por terminada y corta el intercom hasta el próximo turno.`
          : `${r.delta > 0 ? '▲' : r.delta < 0 ? '▼' : '='} actitud ${r.delta > 0 ? '+' : ''}${r.delta}${r.why ? ` · ${r.why}` : ''}`,
      );
    }
    refresh();
  };
  const doAnswer = (c: Call, yes: boolean) => {
    const n = answer(c.id, yes);
    setMsg(n.join(' · '));
    onNotes(n);
    refresh();
  };
  const doPropose = async () => {
    if (!kind) return;
    setBusy(true);
    const r = await propose(fac, kind, give, take, text.trim());
    setBusy(false);
    setText('');
    setGive({});
    setTake({});
    setKind('');
    if (r.text && r.ok !== undefined) speak(r.text, L.voice);
    setMsg(r.notes.join(' · ') || r.text);
    if (r.notes.length) onNotes(r.notes);
    refresh();
  };

  const attBar = (v: number) => (
    <div className="relative h-1.5 w-full rounded bg-white/10">
      <div className="absolute top-0 h-1.5 rounded" style={{ left: v < 0 ? `${50 + v / 2}%` : '50%', width: `${Math.abs(v) / 2}%`, background: v < 0 ? '#ef4444' : '#4ade80' }} />
      <div className="absolute left-1/2 top-[-2px] h-2.5 w-px bg-slate-400" />
    </div>
  );

  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/70 p-3" onClick={onClose}>
      <div className="flex h-[88vh] w-[min(1050px,100%)] flex-col rounded-xl border border-red-500/30 bg-[#0B0505] text-slate-100 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-2">
          <div className="font-display text-lg font-bold uppercase tracking-widest text-red-300">📡 Comunicador</div>
          <div className="flex gap-1">
            {(
              [
                ['canales', '📞 Canales'],
                ['intercepciones', '🎧 Intercepciones'],
                ['doctrinas', '⚙ Doctrinas enemigas'],
              ] as const
            ).map(([id, l]) => (
              <button key={id} onClick={() => setTab(id)} className={`rounded px-2 py-0.5 text-[12px] font-bold ${tab === id ? 'bg-red-900/50 text-red-100' : 'text-slate-400 hover:bg-white/5'}`}>
                {l}
              </button>
            ))}
          </div>
          <button onClick={onClose} className="ml-auto rounded px-2 py-0.5 text-slate-400 hover:bg-white/10">
            ✕
          </button>
        </div>
        {msg && <div className="border-b border-white/10 bg-red-950/40 px-4 py-1.5 text-[12px] text-red-100">{msg}</div>}

        {tab === 'canales' && (
          <div className="flex min-h-0 flex-1">
            <div className="w-64 shrink-0 space-y-2 overflow-y-auto border-r border-white/10 p-2">
              <button
                data-tour="aliado"
                onClick={() => (setAlly(true), setPirate(false))}
                className={`block w-full rounded-lg border p-2 text-left ${ally && !pirate ? 'border-orange-500/70 bg-orange-950/30' : 'border-orange-800/40 hover:bg-white/5'}`}
              >
                <div className="flex items-center gap-1 font-bold text-orange-300">
                  <Foto dir="retratos" k="llama" sign={<span className="text-lg">🔥</span>} name={LLAMA_LEADER} className="h-9 w-9" round /> {LLAMA_LEADER}
                </div>
                <div className="text-[10px] text-slate-500">Señora de la guerra de la Llama Negra · tu aliada</div>
                <div className="mt-1 flex items-center justify-between text-[11px]">
                  <span className="text-orange-300">Alianza eterna</span>
                  <span className="font-mono text-slate-400">favor {llamaSt(g).favor}</span>
                </div>
              </button>
              {enFound(g) && (
                <button
                  data-tour="pirata"
                  onClick={() => setPirate(true)}
                  className={`block w-full rounded-lg border p-2 text-left ${pirate ? 'border-purple-500/70 bg-purple-950/30' : 'border-purple-800/40 hover:bg-white/5'}`}
                >
                  <div className="flex items-center gap-1 font-bold text-purple-300">
                    <Foto dir="retratos" k="morvax" sign={<span className="text-lg">🏴‍☠️</span>} name={PIRATE_GOD} className="h-9 w-9" round /> {PIRATE_GOD}
                  </div>
                  <div className="text-[10px] text-slate-500">El Dios Pirata · enclave secreto</div>
                  <div className="mt-1 flex items-center justify-between text-[11px]">
                    <span className={en(g).anarchist !== undefined ? 'text-red-300' : 'text-purple-300'}>{en(g).anarchist !== undefined ? '🏴 Anarquista' : 'Mercado negro'}</span>
                    <span className="font-mono text-slate-400">respeto {en(g).rel}</span>
                  </div>
                </button>
              )}
              {RIVALS.map((f) => {
                const r = d.rel[f];
                const p = d.calls.some((c) => c.fac === f && c.state === 'pendiente' && !c.mine);
                return (
                  <button
                    key={f}
                    disabled={!r.contact}
                    onClick={() => (setFac(f), setAlly(false), setPirate(false))}
                    className={`block w-full rounded-lg border p-2 text-left disabled:opacity-40 ${fac === f && !ally && !pirate ? 'border-red-500/60 bg-red-950/30' : 'border-white/10 hover:bg-white/5'}`}
                  >
                    <div className="flex items-center gap-1 font-bold" style={{ color: LEADER[f].color }}>
                      <Foto dir="retratos" k={f} sign={<span className="text-lg">{LEADER[f].sign}</span>} name={LEADER[f].name} className="h-9 w-9" round /> {LEADER[f].name}
                      {p && <span className="ml-auto animate-pulse rounded bg-red-600 px-1 text-[10px] text-white">llamada</span>}
                      {!p && (r.talk ?? []).some((m) => m.new) && <span className="ml-auto animate-pulse rounded bg-amber-600 px-1 text-[10px] text-white">te habla</span>}
                    </div>
                    <div className="text-[10px] text-slate-500">{LEADER[f].title}</div>
                    {r.contact ? (
                      <>
                        <div className="mt-1 flex items-center justify-between text-[11px]">
                          <span style={{ color: TREATY_INFO[r.treaty].color }}>{TREATY_INFO[r.treaty].name}</span>
                          <span className="font-mono text-slate-400">actitud {r.att}</span>
                        </div>
                        {attBar(r.att)}
                        <div className="mt-0.5 text-[10px] text-slate-500" title="Cuanto más habláis, más pesa cada conversación: para bien o para mal">
                          🗣 {bondLabel(r.bond?.depth ?? 0)}
                        </div>
                      </>
                    ) : (
                      <div className="mt-1 text-[11px] text-slate-500">Sin contacto: explora uno de sus sistemas.</div>
                    )}
                  </button>
                );
              })}
            </div>
            {pirate && enFound(g) ? (
              <EnclaveCanal g={g} onNotes={onNotes} />
            ) : ally ? (
              <AliadoCanal g={g} onNotes={onNotes} />
            ) : (
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="border-b border-white/10 px-3 py-1.5 text-[11px] text-slate-400">
                  <span style={{ color: TREATY_INFO[rel.treaty].color }}>{TREATY_INFO[rel.treaty].name}</span>: {TREATY_INFO[rel.treaty].text}
                  {(rel.treaty === 'comercio' || rel.treaty === 'alianza') && (
                    <span className="text-emerald-300">
                      {' '}
                      · te da {dipBag(Object.fromEntries(Object.entries(TRADE[fac]).map(([k, v]) => [k, (v ?? 0) * (rel.treaty === 'alianza' ? 2 : 1)])))} por turno
                    </span>
                  )}
                  <span className="text-slate-500"> · como mucho: {TREATY_INFO[MAX_TREATY[fac]].name.toLowerCase()}</span>
                </div>
                <div ref={log} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 text-[12px]">
                  {!calls.length && !rel.talk?.length && <div className="text-slate-500">Canal en silencio. Háblale abajo sin proponer nada, o elige una propuesta.</div>}
                  {calls.map((c) => (
                    <div key={c.id} className="space-y-1">
                      <div className="text-center text-[10px] uppercase tracking-wider text-slate-500">
                        turno {c.turn} · {c.mine ? 'tu llamada' : 'llamada entrante'} · {PKIND[c.p.kind]} · {c.state}
                      </div>
                      {c.msgs.map((m, i) => (
                        <div key={i} className={`flex ${m.who === 'tu' ? 'justify-end' : ''}`}>
                          <div
                            className={`max-w-[80%] whitespace-pre-line rounded-lg px-3 py-1.5 ${m.who === 'tu' ? 'bg-red-950/60 text-red-100' : 'border bg-black/40'}`}
                            style={m.who === 'ellos' ? { borderColor: L.color + '66' } : {}}
                          >
                            {m.who === 'ellos' && (
                              <div className="flex items-center gap-1 text-[10px] font-bold" style={{ color: L.color }}>
                                <Foto dir="retratos" k={fac} sign={L.sign} name={L.name} className="h-5 w-5" round icon /> {L.name}
                              </div>
                            )}
                            {m.text}
                          </div>
                        </div>
                      ))}
                      {c === pend && !c.msgs.length && <div className="text-slate-500">… estableciendo enlace …</div>}
                      {c === pend && c.msgs.length > 0 && (
                        <div className="rounded-lg border border-red-500/40 bg-red-950/20 p-2">
                          <div className="font-bold text-red-200">Propuesta: {PKIND[c.p.kind]}</div>
                          <div className="text-[11px] text-slate-300">
                            {Object.keys(c.p.give).length > 0 && <>Te ofrece: {dipBag(c.p.give)} · </>}
                            {Object.keys(c.p.take).length > 0 ? <>Te pide: {dipBag(c.p.take)}</> : 'No pide nada.'}
                            {(c.p.kind === 'tregua' || c.p.kind === 'comercio' || c.p.kind === 'alianza') && <> · {TREATY_INFO[c.p.kind].text}</>}
                            {c.p.kind === 'ultimatum' && <span className="text-red-300"> · si lo rechazas: guerra y +3 Amenaza</span>}
                            {c.p.kind === 'informacion' && <> · te revela sistemas de la galaxia</>}
                          </div>
                          <div className="mt-1 flex gap-2">
                            <button onClick={() => doAnswer(c, true)} className="rounded bg-emerald-700 px-3 py-0.5 font-bold hover:bg-emerald-600">
                              Aceptar
                            </button>
                            <button onClick={() => doAnswer(c, false)} className="rounded bg-red-800 px-3 py-0.5 font-bold hover:bg-red-700">
                              Rechazar
                            </button>
                            <span className="self-center text-[10px] text-slate-500">o contesta abajo para negociar ({3 - c.replies} réplicas)</span>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                  {(rel.talk?.length ?? 0) > 0 && (
                    <div className="space-y-1">
                      <div className="text-center text-[10px] uppercase tracking-wider text-slate-500">charla · vínculo: {bondLabel(rel.bond?.depth ?? 0)}</div>
                      {rel.talk!.map((m, i) => (
                        <div key={i} className={`flex ${m.who === 'tu' ? 'justify-end' : ''}`}>
                          <div
                            className={`max-w-[80%] whitespace-pre-line rounded-lg px-3 py-1.5 ${m.who === 'tu' ? 'bg-red-950/60 text-red-100' : 'border bg-black/40'}`}
                            style={m.who === 'ellos' ? { borderColor: L.color + '66' } : {}}
                          >
                            {m.who === 'ellos' && (
                              <div className="text-[10px] font-bold" style={{ color: L.color }}>
                                {L.name}
                              </div>
                            )}
                            {m.text}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {rel.contact && (
                  <div className="space-y-1 border-t border-white/10 p-2">
                    {!pend && (
                      <div className="flex flex-wrap items-center gap-1 text-[11px]">
                        <span className="text-slate-400">Proponer:</span>
                        {opts.map((k) => (
                          <button
                            key={k}
                            onClick={() => setKind(kind === k ? '' : k)}
                            className={`rounded border px-2 py-0.5 ${kind === k ? 'border-red-400 bg-red-900/40' : 'border-white/15 hover:bg-white/10'}`}
                          >
                            {PKIND[k]}
                          </button>
                        ))}
                        {kind && kind !== 'romper' && (
                          <span className="ml-2 text-slate-500">
                            inclinación: <b className={inclination(g, fac, { kind, give, take }) > 0 ? 'text-red-300' : 'text-red-300'}>{inclination(g, fac, { kind, give, take })}</b>
                          </span>
                        )}
                      </div>
                    )}
                    {!pend && kind && kind !== 'romper' && (
                      <div className="space-y-1">
                        <BagPick label="Ofreces" value={give} onChange={setGive} />
                        {kind === 'intercambio' && <BagPick label="Pides" value={take} onChange={setTake} />}
                      </div>
                    )}
                    <div className="flex gap-1">
                      <input
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && !busy && (pend ? doReply(pend) : kind ? doPropose() : doTalk())}
                        placeholder={
                          pend
                            ? `Contesta a ${L.name}…`
                            : kind
                              ? `Tus palabras para ${L.name} (opcional)…`
                              : rel.closed === g.turn
                                ? `📴 ${L.name} cortó el intercom: vuelve el próximo turno`
                                : `Habla con ${L.name} (sin proponer nada): te juzgará…`
                        }
                        disabled={busy || (pend && pend.replies >= 3) || (!pend && !kind && rel.closed === g.turn)}
                        className="flex-1 rounded bg-black/60 px-2 py-1 text-[12px] disabled:opacity-40"
                        maxLength={500}
                      />
                      <button
                        disabled={busy || (pend ? !text.trim() || pend.replies >= 3 || !pend.msgs.length : !kind && !text.trim())}
                        onClick={() => (pend ? doReply(pend) : kind ? doPropose() : doTalk())}
                        className="rounded bg-red-800 px-3 py-1 text-[12px] font-bold hover:bg-red-700 disabled:opacity-40"
                      >
                        {busy ? '…' : pend ? 'Responder' : kind === 'romper' ? 'Romper el tratado' : kind ? 'Transmitir' : '🗣 Hablar'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'intercepciones' && (
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4 text-[12px]">
            <div className="text-slate-400">
              Las facciones también hablan entre ellas. Lees lo que capten tus socios comerciales y aliados; lo demás llega cifrado, y descifrarlo cuesta {DECIPHER_COST} 🔮 de conocimiento.
            </div>
            {!d.inter.length && <div className="text-slate-500">Nada captado todavía.</div>}
            {[...d.inter].reverse().map((i) => {
              const idx = d.inter.indexOf(i);
              const ok = canRead(g, i);
              return (
                <div key={idx} className="rounded-lg border border-white/10 p-2">
                  <div className="text-[11px] text-slate-400">
                    turno {i.turn} · <span style={{ color: LEADER[i.a].color }}>{LEADER[i.a].name}</span> ↔ <span style={{ color: LEADER[i.b].color }}>{LEADER[i.b].name}</span>
                    {ok && <> · {INTER_KIND[i.kind]}</>}
                  </div>
                  {i.text ? (
                    <div className="mt-1 whitespace-pre-line font-mono text-[11px] text-red-100">{i.text}</div>
                  ) : (
                    <button
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        const e = await writeIntercept(idx, !ok);
                        setBusy(false);
                        setMsg(e ?? '');
                        refresh();
                      }}
                      className="mt-1 rounded border border-red-500/40 px-2 py-0.5 text-red-200 hover:bg-red-900/30 disabled:opacity-40"
                    >
                      {busy ? '…' : ok ? '🎧 Escuchar' : `🔐 Descifrar (${DECIPHER_COST} 🔮)`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {tab === 'doctrinas' && (
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-[12px]">
            <div className="text-slate-400">
              Cada vez que una facción sube de nivel tecnológico, su alto mando elige una doctrina pensando en cómo luchas tú. Sus naves la llevan a todas las batallas.
            </div>
            {RIVALS.map((f) => (
              <div key={f}>
                <div className="font-bold" style={{ color: LEADER[f].color }}>
                  {LEADER[f].sign} {LEADER[f].name}
                </div>
                {d.docs.filter((x) => x.fac === f).length ? (
                  d.docs
                    .filter((x) => x.fac === f)
                    .map((x, i) => (
                      <div key={i} className="ml-5 mt-1 rounded border border-white/10 p-1.5">
                        <b>{x.name}</b> <span className="text-red-300">· {DOC[x.kind]}</span> <span className="text-slate-500">· turno {x.turn}</span>
                        {x.text && <div className="italic text-slate-400">{x.text}</div>}
                      </div>
                    ))
                ) : (
                  <div className="ml-5 text-slate-500">Ninguna todavía.</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
