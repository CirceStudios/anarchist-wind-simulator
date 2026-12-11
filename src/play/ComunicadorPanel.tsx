// 📡 El Comunicador: canales con los líderes rivales (DeepSeek + Polly), intercepciones entre IAs y doctrinas enemigas.
import ConDama from './ConDama';
import Foto from './Foto';
import AliadoCanal from './AliadoCanal';
import EnclaveCanal from './EnclaveCanal';
import { getLang, L, useLang } from '../i18n';
import { en, enFound, pirateGod } from './galaxia/enclave';
import { llamaLeader, st as llamaSt } from './galaxia/llama';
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
  TREATY_OFFERS,
  treatyOfferBlock,
  PKIND,
  propose,
  reply,
  talkLeader,
  almaDe,
  readTalk,
  RIVALS,
  TRADE,
  TREATY_INFO,
  type Treaty,
  writeCall,
  writeIntercept,
  type Call,
  type PKind,
  type Rival,
} from './galaxia/diplomacia';
import { GRES, GRES_INFO, gstate, type GRes, type GState } from './galaxia/estado';
import { speak, speakMsg } from './voice';
import { AlmaBar, SecretoNota, TonoTag } from './alma/AlmaUI';
import { CAUDILLOS } from './alma/fichas';
import { bondLabel } from './galaxia/vinculos';

type Tab = 'canales' | 'intercepciones' | 'doctrinas';
type Bag = Partial<Record<GRes, number>>;

function BagPick({ value, onChange, label }: { value: Bag; onChange: (b: Bag) => void; label: string }) {
  useLang();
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

const interKind = (k: string): string =>
  ({
    coalicion: L('coalición contra ti', 'coalition against you'),
    guerra: L('choque fronterizo', 'border clash'),
    comercio: L('acuerdo', 'agreement'),
    pacto: L('pacto de no agresión', 'non-aggression pact'),
    paz: L('tratado de paz', 'peace treaty'),
    rumor: L('rumores', 'rumors'),
  })[k] ?? k;

const callStateLabel = (s: string): string =>
  ({
    pendiente: L('pendiente', 'pending'),
    aceptado: L('aceptado', 'accepted'),
    rechazado: L('rechazado', 'rejected'),
    caducado: L('caducado', 'expired'),
  })[s] ?? s;

export default function ComunicadorPanel({ g, onClose, onNotes, initialFac }: { g: GState; onClose: () => void; onNotes: (n: string[]) => void; initialFac?: Rival }) {
  useLang();
  const d = dip(g);
  const firstPending = d.calls.find((c) => c.state === 'pendiente' && !c.mine)?.fac ?? RIVALS.find((f) => (d.rel[f].talk ?? []).some((m) => m.new));
  const [fac, setFac] = useState<Rival>(initialFac && d.rel[initialFac].contact ? initialFac : firstPending ?? RIVALS.find((f) => d.rel[f].contact) ?? 'imperio');
  const [tab, setTab] = useState<Tab>('canales');
  const [ally, setAlly] = useState(!initialFac && !firstPending && !RIVALS.some((f) => d.rel[f].contact)); // sin otros contactos, abre con la aliada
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
  const ld = LEADER[fac];
  const calls = d.calls.filter((c) => c.fac === fac);
  const pend = calls.find((c) => c.state === 'pendiente' && !c.mine);
  const opts = myOptions(g, fac);

  // al abrir un canal con una llamada sin mensaje, DeepSeek lo escribe y Polly lo dice
  useEffect(() => {
    if (!pend || pend.msgs.length || busy) return;
    setBusy(true);
    void writeCall(pend.id).then((t) => {
      setBusy(false);
      if (t) speak(t, ld.voice);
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
    if (said.length) speak(said.join(' '), ld.voice);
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
    if (t) speak(t, ld.voice);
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
      const said = gstate() && dip(gstate()!).rel[fac].talk?.at(-1);
      speakMsg(said && said.who === 'ellos' && said.text === r.text ? said : { text: r.text }, ld.voice);
      setMsg(
        r.closed
          ? L(
              `📴 ${ld.name} da la conversación por terminada y corta el intercom hasta el próximo turno.`,
              `📴 ${ld.name} ends the conversation and cuts the intercom until next turn.`,
            )
          : `${r.delta > 0 ? '▲' : r.delta < 0 ? '▼' : '='} ${L('actitud', 'attitude')} ${r.delta > 0 ? '+' : ''}${r.delta}${r.why ? ` · ${r.why}` : ''}`,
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
    if (r.text && r.ok !== undefined) speak(r.text, ld.voice);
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
          <div className="font-display text-lg font-bold uppercase tracking-widest text-red-300">{L('📡 Comunicador', '📡 Comms')}</div>
          <div className="flex gap-1">
            {(
              [
                ['canales', L('📞 Canales', '📞 Channels')],
                ['intercepciones', L('🎧 Intercepciones', '🎧 Intercepts')],
                ['doctrinas', L('⚙ Doctrinas enemigas', '⚙ Enemy Doctrines')],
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
                  <Foto dir="retratos" k="llama" sign={<span className="text-lg">🔥</span>} name={llamaLeader()} className="h-9 w-9" round /> {llamaLeader()}
                </div>
                <div className="text-[10px] text-slate-500">{L('Señora de la guerra de la Llama Negra · tu aliada', 'Warlord of the Black Flame · your ally')}</div>
                <div className="mt-1 flex items-center justify-between text-[11px]">
                  <span className="text-orange-300">{L('Alianza eterna', 'Eternal alliance')}</span>
                  <span className="font-mono text-slate-400">
                    {L('favor', 'favor')} {llamaSt(g).favor}
                  </span>
                </div>
              </button>
              {enFound(g) && (
                <button
                  data-tour="pirata"
                  onClick={() => setPirate(true)}
                  className={`block w-full rounded-lg border p-2 text-left ${pirate ? 'border-purple-500/70 bg-purple-950/30' : 'border-purple-800/40 hover:bg-white/5'}`}
                >
                  <div className="flex items-center gap-1 font-bold text-purple-300">
                    <Foto dir="retratos" k="morvax" sign={<span className="text-lg">🏴‍☠️</span>} name={pirateGod()} className="h-9 w-9" round /> {pirateGod()}
                  </div>
                  <div className="text-[10px] text-slate-500">{L('El Dios Pirata · enclave secreto', 'The Pirate God · secret enclave')}</div>
                  <div className="mt-1 flex items-center justify-between text-[11px]">
                    <span className={en(g).anarchist !== undefined ? 'text-red-300' : 'text-purple-300'}>
                      {en(g).anarchist !== undefined ? L('🏴 Anarquista', '🏴 Anarchist') : L('Mercado negro', 'Black market')}
                    </span>
                    <span className="font-mono text-slate-400">
                      {L('respeto', 'respect')} {en(g).rel}
                    </span>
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
                      {p && <span className="ml-auto animate-pulse rounded bg-red-600 px-1 text-[10px] text-white">{L('llamada', 'call')}</span>}
                      {!p && (r.talk ?? []).some((m) => m.new) && <span className="ml-auto animate-pulse rounded bg-amber-600 px-1 text-[10px] text-white">{L('te habla', 'speaking')}</span>}
                    </div>
                    <div className="text-[10px] text-slate-500">{LEADER[f].title}</div>
                    {r.contact ? (
                      <>
                        <div className="mt-1 flex items-center justify-between text-[11px]">
                          <span style={{ color: TREATY_INFO[r.treaty].color }}>{TREATY_INFO[r.treaty].name}</span>
                          <span className="font-mono text-slate-400">
                            {L('actitud', 'attitude')} {r.att}
                          </span>
                        </div>
                        {attBar(r.att)}
                        <div className="mt-0.5 text-[10px] text-slate-500" title={L('Cuanto más habláis, más pesa cada conversación: para bien o para mal', 'The more you talk, the more each conversation weighs: for better or worse')}>
                          🗣 {bondLabel(r.bond?.depth ?? 0)}
                        </div>
                      </>
                    ) : (
                      <div className="mt-1 text-[11px] text-slate-500">{L('Sin contacto: explora uno de sus sistemas.', 'No contact: explore one of their systems.')}</div>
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
                      ·{' '}
                      {L(
                        `te da ${dipBag(Object.fromEntries(Object.entries(TRADE[fac]).map(([k, v]) => [k, (v ?? 0) * (rel.treaty === 'alianza' ? 2 : 1)])))} por turno`,
                        `gives you ${dipBag(Object.fromEntries(Object.entries(TRADE[fac]).map(([k, v]) => [k, (v ?? 0) * (rel.treaty === 'alianza' ? 2 : 1)])))} per turn`,
                      )}
                    </span>
                  )}
                  <span className="text-slate-500">
                    {' '}
                    · {L('como mucho:', 'at most:')} {TREATY_INFO[MAX_TREATY[fac]].name.toLowerCase()}
                  </span>
                  {rel.contact && <AlmaBar alma={almaDe(g, fac)} ficha={CAUDILLOS[fac]} color={ld.color} />}
                </div>
                <div ref={log} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 text-[12px]">
                  {!calls.length && !rel.talk?.length && (
                    <div className="text-slate-500">{L('Canal en silencio. Háblale abajo sin proponer nada, o elige una propuesta.', 'Channel silent. Talk below without proposing anything, or pick a proposal.')}</div>
                  )}
                  {calls.map((c) => (
                    <div key={c.id} className="space-y-1">
                      <div className="text-center text-[10px] uppercase tracking-wider text-slate-500">
                        {L('turno', 'turn')} {c.turn} · {c.mine ? L('tu llamada', 'your call') : L('llamada entrante', 'incoming call')} · {PKIND[c.p.kind]} · {callStateLabel(c.state)}
                      </div>
                      {c.msgs.map((m, i) => (
                        <div key={i} className={`flex ${m.who === 'tu' ? 'justify-end' : ''}`}>
                          <div
                            className={`max-w-[80%] whitespace-pre-line rounded-lg px-3 py-1.5 ${m.who === 'tu' ? 'bg-red-950/60 text-red-100' : 'border bg-black/40'}`}
                            style={m.who === 'ellos' ? { borderColor: ld.color + '66' } : {}}
                          >
                            {m.who === 'ellos' && (
                              <div className="flex items-center gap-1 text-[10px] font-bold" style={{ color: ld.color }}>
                                <Foto dir="retratos" k={fac} sign={ld.sign} name={ld.name} className="h-5 w-5" round icon /> {ld.name}
                              </div>
                            )}
                            <ConDama text={m.text} />
                          </div>
                        </div>
                      ))}
                      {c === pend && !c.msgs.length && <div className="text-slate-500">{L('… estableciendo enlace …', '… establishing link …')}</div>}
                      {c === pend && c.msgs.length > 0 && (
                        <div className="rounded-lg border border-red-500/40 bg-red-950/20 p-2">
                          <div className="font-bold text-red-200">
                            {L('Propuesta:', 'Proposal:')} {PKIND[c.p.kind]}
                          </div>
                          <div className="text-[11px] text-slate-300">
                            {Object.keys(c.p.give).length > 0 && (
                              <>
                                {L('Te ofrece:', 'Offers:')} {dipBag(c.p.give)} ·{' '}
                              </>
                            )}
                            {Object.keys(c.p.take).length > 0 ? (
                              <>
                                {L('Te pide:', 'Asks for:')} {dipBag(c.p.take)}
                              </>
                            ) : (
                              L('No pide nada.', 'Asks for nothing.')
                            )}
                            {(c.p.kind === 'tregua' || c.p.kind === 'comercio' || c.p.kind === 'alianza') && <> · {TREATY_INFO[c.p.kind].text}</>}
                            {c.p.kind === 'ultimatum' && <span className="text-red-300"> · {L('si lo rechazas: guerra y +3 Amenaza', 'if refused: war and +3 Threat')}</span>}
                            {c.p.kind === 'informacion' && <> · {L('te revela sistemas de la galaxia', 'reveals systems in the galaxy')}</>}
                          </div>
                          <div className="mt-1 flex gap-2">
                            <button onClick={() => doAnswer(c, true)} className="rounded bg-emerald-700 px-3 py-0.5 font-bold hover:bg-emerald-600">
                              {L('Aceptar', 'Accept')}
                            </button>
                            <button onClick={() => doAnswer(c, false)} className="rounded bg-red-800 px-3 py-0.5 font-bold hover:bg-red-700">
                              {L('Rechazar', 'Decline')}
                            </button>
                            <span className="self-center text-[10px] text-slate-500">
                              {L(`o contesta abajo para negociar (${3 - c.replies} réplicas)`, `or reply below to negotiate (${3 - c.replies} replies left)`)}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                  {(rel.talk?.length ?? 0) > 0 && (
                    <div className="space-y-1">
                      <div className="text-center text-[10px] uppercase tracking-wider text-slate-500">
                        {L('charla · vínculo:', 'chat · bond:')} {bondLabel(rel.bond?.depth ?? 0)}
                      </div>
                      {rel.talk!.map((m, i) => (
                        <div key={i} className={`flex ${m.who === 'tu' ? 'justify-end' : ''}`}>
                          <div
                            className={`max-w-[80%] whitespace-pre-line rounded-lg px-3 py-1.5 ${m.who === 'tu' ? 'bg-red-950/60 text-red-100' : 'border bg-black/40'}`}
                            style={m.who === 'ellos' ? { borderColor: ld.color + '66' } : {}}
                          >
                            {m.who === 'ellos' && (
                              <div className="text-[10px] font-bold" style={{ color: ld.color }}>
                                {ld.name} <TonoTag tono={m.tono} />
                              </div>
                            )}
                            <ConDama text={m.text} />
                            {m.who === 'ellos' && <SecretoNota id={m.secreto} ficha={CAUDILLOS[fac]} />}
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
                        <span className="text-slate-400">{L('Proponer:', 'Propose:')}</span>
                        {[...TREATY_OFFERS, ...opts.filter((k) => !TREATY_OFFERS.includes(k))].map((k) => {
                          const why = TREATY_OFFERS.includes(k) ? treatyOfferBlock(g, fac, k) : null;
                          return (
                            <button
                              key={k}
                              disabled={!!why}
                              title={why ?? (TREATY_OFFERS.includes(k) ? TREATY_INFO[k as Treaty].text : '')}
                              onClick={() => setKind(kind === k ? '' : k)}
                              className={`rounded border px-2 py-0.5 disabled:cursor-not-allowed disabled:opacity-35 ${kind === k ? 'border-red-400 bg-red-900/40' : 'border-white/15 hover:bg-white/10'}`}
                            >
                              {k === 'tregua' ? '🕊 ' : k === 'comercio' ? '💰 ' : k === 'alianza' ? '🤝 ' : ''}
                              {PKIND[k]}
                            </button>
                          );
                        })}
                        {kind && kind !== 'romper' && (
                          <span className="ml-2 text-slate-500">
                            {L('inclinación:', 'inclination:')}{' '}
                            <b className={inclination(g, fac, { kind, give, take }) > 0 ? 'text-red-300' : 'text-red-300'}>{inclination(g, fac, { kind, give, take })}</b>
                          </span>
                        )}
                      </div>
                    )}
                    {!pend && kind && kind !== 'romper' && (
                      <div className="space-y-1">
                        <BagPick label={L('Ofreces', 'You offer')} value={give} onChange={setGive} />
                        {kind === 'intercambio' && <BagPick label={L('Pides', 'You ask')} value={take} onChange={setTake} />}
                      </div>
                    )}
                    <div className="flex gap-1">
                      <input
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && !busy && (pend ? doReply(pend) : kind ? doPropose() : doTalk())}
                        placeholder={
                          pend
                            ? L(`Contesta a ${ld.name}…`, `Reply to ${ld.name}…`)
                            : kind
                              ? L(`Tus palabras para ${ld.name} (opcional)…`, `Your words to ${ld.name} (optional)…`)
                              : rel.closed === g.turn
                                ? L(`📴 ${ld.name} cortó el intercom: vuelve el próximo turno`, `📴 ${ld.name} cut the intercom: come back next turn`)
                                : L(`Habla con ${ld.name} (sin proponer nada): te juzgará…`, `Talk to ${ld.name} (without proposing): they will judge you…`)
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
                        {busy
                          ? '…'
                          : pend
                            ? L('Responder', 'Reply')
                            : kind === 'romper'
                              ? L('Romper el tratado', 'Break treaty')
                              : kind
                                ? L('Transmitir', 'Transmit')
                                : L('🗣 Hablar', '🗣 Talk')}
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
              {L(
                `Las facciones también hablan entre ellas. Lees lo que capten tus socios comerciales y aliados; lo demás llega cifrado, y descifrarlo cuesta ${DECIPHER_COST} 🔮 de conocimiento.`,
                `Factions also talk among themselves. You can read whatever your trade partners and allies catch; everything else arrives encrypted, and decrypting it costs ${DECIPHER_COST} 🔮 research.`,
              )}
            </div>
            {!d.inter.length && <div className="text-slate-500">{L('Nada captado todavía.', 'Nothing intercepted yet.')}</div>}
            {[...d.inter].reverse().map((i) => {
              const idx = d.inter.indexOf(i);
              const ok = canRead(g, i);
              return (
                <div key={idx} className="rounded-lg border border-white/10 p-2">
                  <div className="text-[11px] text-slate-400">
                    {L('turno', 'turn')} {i.turn} · <span style={{ color: LEADER[i.a].color }}>{LEADER[i.a].name}</span> ↔ <span style={{ color: LEADER[i.b].color }}>{LEADER[i.b].name}</span>
                    {ok && <> · {interKind(i.kind)}</>}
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
                      {busy ? '…' : ok ? L('🎧 Escuchar', '🎧 Listen') : L(`🔐 Descifrar (${DECIPHER_COST} 🔮)`, `🔐 Decrypt (${DECIPHER_COST} 🔮)`)}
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
              {L(
                'Cada vez que una facción sube de nivel tecnológico, su alto mando elige una doctrina pensando en cómo luchas tú. Sus naves la llevan a todas las batallas.',
                'Each time a faction raises its tech level, its high command picks a doctrine tailored against how you fight. Their ships carry it into every battle.',
              )}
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
                        <b>{x.name}</b> <span className="text-red-300">· {DOC[x.kind]}</span>{' '}
                        <span className="text-slate-500">
                          · {L('turno', 'turn')} {x.turn}
                        </span>
                        {x.text && <div className="italic text-slate-400">{x.text}</div>}
                      </div>
                    ))
                ) : (
                  <div className="ml-5 text-slate-500">{L('Ninguna todavía.', 'None yet.')}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
void getLang;
