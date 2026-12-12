// 🜏 TEMPLO DE LA HEREJÍA: cuatro altares, el favor de cada dios, sus maldiciones y bendiciones, y la mesa de
// negociación: preguntas y los dioses contestan (o callan) por turnos, del favorito al despreciado, cada uno con su voz.
import { DamaDice, splitDama } from './ConDama';
import { bondLabel } from './galaxia/vinculos';
import * as sfx from './sfx';
import { useEffect, useRef, useState } from 'react';
import { getLang, L, useLang } from '../i18n';
import { loadArchive } from './archivo';
import { Rich } from './CogitatorPanel';
import Legion from './Legion';
import { Ink, useInkQueue } from './Ink';
import {
  askGods,
  avisoReto,
  type Reto,
  almaDios,
  bless,
  BLESS_COST,
  boonLabel,
  canBless,
  clearChat,
  God,
  GOD_INFO,
  GODS,
  judgeBacklog,
  loadTemple,
  offer,
  OFFER_COST,
  onTemple,
  pendingBoons,
  pushChat,
  revisaRetos,
  RIVAL,
  temple,
  TempleMsg,
} from './templo';
import { hush, speakMsg, speaking } from './voice';
import { AlmaBar, SecretoNota, TonoTag } from './alma/AlmaUI';
import { DIOSES } from './alma/fichas';

function useTemple() {
  const [, set] = useState(0);
  useEffect(() => onTemple(() => set((n) => n + 1)), []);
  return temple();
}

function Altar({ god, onSay }: { god: God; onSay: (t: string) => void }) {
  useLang();
  const d = useTemple();
  const i = GOD_INFO[god];
  const fav = d.favor[god];
  const curse = d.curses.find((c) => c.god === god);
  const blessed = d.blessings.includes(god);
  const payer = [...GODS].filter((g) => g !== god).sort((a, b) => d.favor[b] - d.favor[a])[0];
  return (
    <div className="relative overflow-hidden rounded-xl border bg-black/40 p-3" style={{ borderColor: `${i.color}66`, boxShadow: blessed ? `0 0 24px ${i.color}55` : undefined }}>
      <div className="pointer-events-none absolute -right-3 -top-4 text-7xl opacity-10">{i.sign}</div>
      <div className="flex items-baseline gap-2">
        <span className="text-2xl">{i.sign}</span>
        <div>
          <div className="font-display text-lg font-bold uppercase tracking-wider" style={{ color: i.color }}>
            {i.name}
          </div>
          <div className="text-[11px] text-slate-400">{i.title}</div>
        </div>
        <div className="ml-auto text-right">
          <div className="font-mono text-xl font-bold">{fav}</div>
          <div className="text-[10px] text-slate-400" title={L('Cuanto más le hablas, más honda es la relación: sus juicios (buenos o malos) pesan más', 'The more you speak to them, the deeper the bond: their judgments (good or bad) weigh more')}>
            🗣 {bondLabel(d.trato?.[god]?.depth ?? 0)}
          </div>
        </div>
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.max(2, fav)}%`, background: i.color }} />
      </div>
      <div className="mt-1 text-[10px] text-slate-500">{L('rival:', 'rival:')} {GOD_INFO[RIVAL[god]].name}</div>
      <AlmaBar alma={almaDios(god)} ficha={DIOSES[god]} color={i.color} />
      {curse && (
        <div className="mt-2 rounded-md border border-red-500/40 bg-red-950/50 px-2 py-1 text-[11px] text-red-200">
          ☠ {L('Maldición', 'Curse')} ({curse.battles < 0 ? L('hasta una ofrenda', 'until an offering') : L(`${curse.battles} batalla${curse.battles > 1 ? 's' : ''}`, `${curse.battles} battle${curse.battles > 1 ? 's' : ''}`)}): {i.curse}
          <div className="italic text-red-300/80">«{curse.why}»</div>
        </div>
      )}
      {blessed && (
        <div className="mt-2 rounded-md border border-amber-400/40 bg-amber-950/40 px-2 py-1 text-[11px] text-amber-200">
          {L(`✦ Bendición lista para tu próxima batalla: ${i.boon}`, `✦ Blessing ready for your next battle: ${i.boon}`)}
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {!curse && !blessed && (
          <button
            disabled={!canBless(god)}
            onClick={() => bless(god) && onSay(L(`Pacto sellado con ${i.name}: ${i.boon} en tu próxima batalla.`, `Pact sealed with ${i.name}: ${i.boon} in your next battle.`))}
            className="rounded-md border border-white/15 px-2 py-1 text-[11px] hover:bg-white/10 disabled:opacity-40"
            title={L(`Cuesta ${BLESS_COST} de favor (necesitas ${BLESS_COST + 5}). Efecto: ${i.boon}`, `Costs ${BLESS_COST} favor (need ${BLESS_COST + 5}). Effect: ${i.boon}`)}
          >
            {L(`✦ Pactar bendición (−${BLESS_COST})`, `✦ Seal blessing (−${BLESS_COST})`)}
          </button>
        )}
        {curse && (
          <button
            disabled={d.favor[payer] < OFFER_COST}
            onClick={() => offer(god, payer) && onSay(L(`Ofrenda a ${i.name} pagada con el favor de ${GOD_INFO[payer].name}. La maldición se levanta.`, `Offering to ${i.name} paid with ${GOD_INFO[payer].name}’s favor. The curse is lifted.`))}
            className="rounded-md border border-red-400/40 px-2 py-1 text-[11px] text-red-200 hover:bg-red-900/40 disabled:opacity-40"
            title={L(`Expía la maldición pagando ${OFFER_COST} de favor de ${GOD_INFO[payer].name}`, `Atone for the curse by paying ${OFFER_COST} ${GOD_INFO[payer].name} favor`)}
          >
            {L(`🕯 Ofrenda (−${OFFER_COST} ${GOD_INFO[payer].name})`, `🕯 Offering (−${OFFER_COST} ${GOD_INFO[payer].name})`)}
          </button>
        )}
      </div>
    </div>
  );
}

/** `hito`: la gesta por la que los dioses se manifiestan (en la Cruzada el Templo solo abre en esas audiencias). */
export default function Templo({ onClose, hito, onGreeted }: { onClose: () => void; hito?: { title: string; text: string; left: number; greeted: boolean }; onGreeted?: () => void }) {
  useLang();
  useEffect(() => {
    sfx.sceneMusic('chaos');
    return () => sfx.leaveScene('chaos');
  }, []);
  const d = useTemple();
  const [first, setFirst] = useState<number | null>(null); // mensajes que ya estaban: se ven de golpe
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [toast, setToast] = useState('');
  const [backlog, setBacklog] = useState(0);
  const [tab, setTab] = useState<'altares' | 'legion'>('altares');
  const spoken = useRef(new Set<number>());
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void Promise.all([loadArchive(), loadTemple(true)]).then(async () => {
      setBacklog(judgeBacklog());
      setFirst(temple().chat.length);
      // ⚖ los retos se juzgan DESPUÉS de recargar el Templo (si no, la recarga pisaba el veredicto)
      void juzgar(false);
      // audiencia de un hito: los dioses hablan primero (una sola vez por gesta)
      if (hito && !hito.greeted) {
        onGreeted?.();
        setBusy(true);
        try {
          pushChat(
            await askGods(
              L(
                `[LOS DIOSES SE MANIFIESTAN POR UNA GESTA] ${hito.title}: ${hito.text} El Rey acaba de entrar en el Templo y aún no ha dicho nada: habláis vosotros primero. Reaccionad a la gesta cada uno a vuestra manera, decid qué esperáis de él ahora y lanzad algún reto.`,
                `[THE GODS MANIFEST FOR A GREAT DEED] ${hito.title}: ${hito.text} The King has just entered the Temple and hasn't spoken yet: you speak first. React to the deed each in your own way, state what you expect of him now, and issue a challenge.`,
              ),
              true,
            ),
          );
        } catch (e) {
          setErr(e instanceof Error ? e.message : L('los dioses no contestan', 'the gods do not answer'));
        } finally {
          setBusy(false);
        }
      }
    });
    return () => hush();
  }, []);

  const chat = d.chat;
  const instant = (i: number) => first === null || i < first || chat[i]?.who === 'tu' || !!chat[i]?.silent;
  const ink = useInkQueue(first === null ? 0 : chat.length, instant, true);
  // cada dios habla cuando le llega su turno de escribir
  useEffect(() => {
    const i = ink.cursor;
    const m = chat[i];
    if (first === null || !m || i < first || m.who === 'tu' || m.silent || spoken.current.has(i)) return;
    spoken.current.add(i);
    speakMsg(m, m.who);
  }, [ink.cursor, chat, first]);
  useEffect(() => void bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), [ink.cursor, chat.length]);

  // ⚖ juzgar los retos: cada dios dice en la mesa lo que ha decidido
  const [juzgando, setJuzgando] = useState(false);
  async function juzgar(force: boolean) {
    setJuzgando(true);
    let ch: Reto[] = [];
    try {
      ch = await revisaRetos(force);
    } finally {
      setJuzgando(false);
    }
    if (ch.length) pushChat(ch.map((r) => ({ who: r.dios, text: avisoReto(r).replace(/^⚖ /, ''), at: Date.now() })));
    else if (force) say(L('Los dioses no ven nada nuevo que juzgar.', 'The gods see nothing new to judge.'));
  }
  const pending = first !== null && ink.cursor < chat.length;
  const ask = async () => {
    const text = q.trim();
    if (!text || busy || pending || speaking()) return;
    setQ('');
    setErr('');
    pushChat([{ who: 'tu', text, at: Date.now() }]);
    setBusy(true);
    try {
      pushChat(await askGods(text));
    } catch (e) {
      setErr(e instanceof Error ? e.message : L('los dioses no contestan', 'the gods do not answer'));
    } finally {
      setBusy(false);
    }
  };
  const say = (t: string) => {
    setToast(t);
    setTimeout(() => setToast(''), 4000);
  };
  const boons = pendingBoons();

  const bubble = (m: TempleMsg, i: number) => {
    if (m.who === 'tu')
      return (
        <div key={i} className="ml-auto max-w-[75%] rounded-2xl rounded-br-sm bg-slate-700/80 px-4 py-2 text-sm">
          <div className="text-right text-[10px] font-bold uppercase tracking-widest text-slate-300">{L('El Rey Anarquista', 'The Anarchist King')}</div>
          {m.text}
        </div>
      );
    const g = GOD_INFO[m.who];
    return (
      <div key={i} className="flex max-w-[80%] items-end gap-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-lg" style={{ borderColor: g.color, background: `${g.color}22` }}>
          {g.sign}
        </div>
        <div
          className={`rounded-2xl rounded-bl-sm px-4 py-2 text-sm ${m.silent ? 'italic text-slate-400' : 'text-white'}`}
          style={{ background: m.silent ? 'rgba(255,255,255,0.04)' : `${g.color}33`, border: `1px solid ${g.color}55` }}
        >
          <div className="text-[10px] font-bold uppercase tracking-widest" style={{ color: g.color }}>
            {g.name}
            {m.silent ? L(' · calla', ' · silent') : ''} <TonoTag tono={m.tono} />
          </div>
          {i < ink.cursor || instant(i) ? <Rich text={splitDama(m.text)[0]} /> : <Ink text={splitDama(m.text)[0]} hurry={ink.hurry} onDone={ink.advance} render={(dry, wet) => <Rich text={dry} tail={wet} />} />}
          {(i < ink.cursor || instant(i)) && splitDama(m.text)[1] && <DamaDice text={splitDama(m.text)[1]!} />}
          <SecretoNota id={m.secreto} ficha={DIOSES[m.who]} />
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[120] overflow-y-auto bg-black/90 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="mx-auto max-w-6xl rounded-2xl border border-red-900/50 bg-gradient-to-b from-[#160a0c] via-[#140A0B] to-[#140A0B] p-5 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative -mx-5 -mt-5 mb-4 flex min-h-[230px] flex-wrap items-end gap-3 overflow-hidden rounded-t-2xl px-5 pb-4 pt-5">
          {/* Los Poderes Ruinosos: Khorne, Tzeentch, Nurgle y Slaanesh, de izquierda a derecha */}
          <img src={`${import.meta.env.BASE_URL}art/poderes_ruinosos.jpg`} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_30%]" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-black/45 to-[#160a0c]" />
          <div className="relative flex-1 [text-shadow:0_2px_6px_#000]">
            <div className="font-display text-xs font-bold uppercase tracking-[0.35em] text-slate-400">{L('Ni dioses ni amos · aquí se negocia', 'No gods, no masters · here we bargain')}</div>
            <div className="font-display text-2xl font-bold uppercase tracking-wider text-red-400">🜏 {L('Templo de la Herejía', 'Temple of Heresy')}</div>
            {hito && (
              <div className="my-1 inline-block rounded-lg border border-fuchsia-500/50 bg-fuchsia-950/40 px-3 py-1 text-[12px] text-fuchsia-100">
                ⛧ {L('Se manifiestan por tu gesta:', 'They manifest for your deed:')} <b>{hito.title}</b> ·{' '}
                {hito.left <= 1 ? L('último turno de audiencia', 'last turn of audience') : L(`la audiencia dura ${hito.left} turnos`, `audience lasts ${hito.left} turns`)}
              </div>
            )}
            <div className="text-xs text-slate-300">
              {L(
                'Los cuatro juzgan cada batalla con los datos de tu Expediente. Su favor compra bendiciones; sus ofensas traen maldiciones.',
                'All four judge every battle using your Dossier data. Their favor buys blessings; offenses bring curses.',
              )}
              {backlog > 0 && <span className="text-amber-300"> {L(`Ya te conocen: han juzgado ${backlog} partidas antiguas.`, `They already know you: they have judged ${backlog} past games.`)}</span>}
            </div>
          </div>
          <button onClick={onClose} className="relative self-start rounded-lg border border-white/25 bg-black/50 px-3 py-1.5 text-sm hover:bg-white/10">
            {L('Cerrar ✕', 'Close ✕')}
          </button>
        </div>

        <div className="mb-3 flex gap-1 border-b border-white/10">
          {(
            [
              ['altares', L('🜏 Altares y mesa', '🜏 Altars & table')],
              ['legion', L('⚔ La Legión · árbol de mejoras', '⚔ The Legion · upgrade tree')],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`rounded-t-lg px-4 py-1.5 font-display text-sm font-bold uppercase tracking-wider ${tab === k ? 'bg-red-900/40 text-red-200' : 'text-slate-400 hover:text-slate-200'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === 'legion' && <Legion />}
        <div className={tab === 'altares' ? '' : 'hidden'}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {GODS.map((g) => (
              <Altar key={g} god={g} onSay={say} />
            ))}
          </div>
          {toast && <div className="mt-2 rounded-lg border border-amber-400/40 bg-amber-950/40 px-3 py-1.5 text-sm text-amber-200">{toast}</div>}

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
            <section className="flex h-[52vh] min-h-[320px] flex-col overflow-hidden rounded-xl border border-white/10 bg-black/40">
              <div className="flex items-center gap-2 border-b border-white/10 px-3 py-1.5 font-display text-xs uppercase tracking-[0.3em] text-slate-400">
                {L('Mesa de negociación', 'Bargaining table')}
                {(pending || busy) && (
                  <button
                    onClick={() => {
                      hush();
                      ink.skip();
                    }}
                    className="ml-auto rounded-md border border-white/20 bg-white/10 px-2 py-0.5 text-[10px] tracking-widest text-slate-200 hover:bg-white/20"
                  >
                    {L('⏭ Saltar', '⏭ Skip')}
                  </button>
                )}
                {!pending && !busy && chat.length > 0 && (
                  <button onClick={clearChat} className="ml-auto text-[10px] tracking-widest text-slate-500 hover:text-slate-300">
                    {L('limpiar', 'clear')}
                  </button>
                )}
              </div>
              <div lang={getLang()} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-3 leading-[1.55]">
                {!chat.length && (
                  <div className="text-center text-sm text-slate-500">
                    {L(
                      'Son tus co-comandantes y lo ven todo de tu Cruzada. Háblales de estrategia, de tus aspiraciones, de lo que quieren para sus templos… Solo contestarán los que se sientan atraídos por tus palabras, o los que quieran ponerte a prueba. Te juzgan: las palabras dignas suben su favor; las trivialidades y la insistencia lo bajan.',
                      'They are your co-commanders and see everything in your Crusade. Speak of strategy, your ambitions, what they seek for their temples… Only those drawn to your words or wishing to test you will reply. They judge you: worthy words raise favor; trivialities and nagging lower it.',
                    )}
                  </div>
                )}
                {chat.map((m, i) => (i > ink.cursor && !instant(i) ? null : bubble(m, i)))}
                {busy && <div className="pl-breath text-[12px] text-red-300">🜏 {L('Las velas tiemblan… los dioses deliberan.', 'The candles flicker… the gods deliberate.')}</div>}
                {!busy && !pending && temple().juicio && (temple().juicio!.at ?? 0) > (temple().chat.at(-1)?.at ?? 0) - 60_000 && (
                  <div className="rounded-lg border border-white/10 bg-black/40 px-3 py-1 text-center text-[12px]">
                    ⚖ {L('Juicio de tus palabras:', 'Judgment of your words:')}{' '}
                    {Object.keys(temple().juicio!.deltas).length ? (
                      (Object.entries(temple().juicio!.deltas) as [God, number][]).map(([gd, v]) => (
                        <b key={gd} className="mx-1" style={{ color: GOD_INFO[gd].color }}>
                          {GOD_INFO[gd].sign} {v > 0 ? '+' : ''}
                          {v}
                        </b>
                      ))
                    ) : (
                      <span className="text-slate-400">{L('indiferencia', 'indifference')}</span>
                    )}
                    {temple().juicio!.why && <span className="text-slate-400"> · {temple().juicio!.why}</span>}
                  </div>
                )}
                <div ref={bottom} />
              </div>
              <form
                className="flex gap-2 border-t border-white/10 p-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void ask();
                }}
              >
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  disabled={busy || pending}
                  placeholder={busy || pending ? L('Espera a que terminen de hablar…', 'Wait until they finish speaking…') : L('Habla con los dioses…', 'Speak to the gods…')}
                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm outline-none focus:border-red-500/60 disabled:opacity-50"
                />
                <button disabled={busy || pending || !q.trim()} className="rounded-lg bg-red-800 px-4 py-2 text-sm font-bold hover:bg-red-700 disabled:opacity-40">
                  {L('Invocar', 'Invoke')}
                </button>
              </form>
              {err && <div className="border-t border-red-500/30 bg-red-950/40 px-3 py-1 text-xs text-red-300">{err}</div>}
            </section>

            <aside className="space-y-3">
              {(temple().retos ?? []).length > 0 && (
                <div className="rounded-xl border border-red-500/30 bg-black/40 p-3">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="font-display text-xs font-bold uppercase tracking-wider text-red-300">{L('Retos de los dioses', 'Challenges of the gods')}</span>
                    <button
                      disabled={juzgando}
                      onClick={() => void juzgar(true)}
                      className="ml-auto rounded border border-red-500/40 px-1.5 py-0.5 text-[10px] text-red-200 hover:bg-red-900/40 disabled:opacity-40"
                      title={L('Los dioses miran todo lo que ha pasado en la Cruzada y juzgan otra vez sus retos', 'The gods look at everything that happened in the Crusade and judge their challenges again')}
                    >
                      {juzgando ? L('⚖ juzgando…', '⚖ judging…') : L('⚖ Revisar ahora', '⚖ Check now')}
                    </button>
                  </div>
                  {(() => {
                    const all = [...(temple().retos ?? [])].filter((r) => r.estado !== 'anulado');
                    const vivos = all.filter((r) => !r.estado);
                    const hechos = all.filter((r) => r.estado).reverse().slice(0, 6);
                    const row = (r: Reto, i: number) => (
                      <li key={i}>
                        <span style={{ color: GOD_INFO[r.dios].color }}>{GOD_INFO[r.dios].sign}</span> <span className={r.estado === 'cumplido' ? 'text-emerald-300' : r.estado === 'fallido' ? 'text-red-400 line-through' : ''}>{r.reto}</span>
                        {r.turno ? <span className="text-[10px] text-slate-500"> · {L('lanzado en el turno', 'issued on turn')} {r.turno}</span> : null}
                        {!r.estado && <div className="text-[11px] text-amber-300">⏳ {L('En juego', 'In play')}</div>}
                        {r.estado === 'cumplido' && (
                          <div className="text-[11px] font-bold text-emerald-300">
                            ✔ {r.tarde ? L('Cumplido tarde, con honor', 'Done late, with honour') : L('Cumplido', 'Done')}
                            {r.delta ? ` (+${r.delta} ${L('favor', 'favor')})` : ''}
                            {r.por ? <span className="font-normal text-emerald-200/70"> · {r.por}</span> : null}
                          </div>
                        )}
                        {r.estado === 'fallido' && (
                          <div className="text-[11px] font-bold text-red-400">
                            ✘ {L('Fallido', 'Failed')}
                            {r.delta ? ` (${r.delta} ${L('favor', 'favor')})` : ''} · <span className="font-normal text-red-300/80">{L('aún puedes cumplirlo tarde', 'you can still fulfil it late')}</span>
                            {r.por ? <span className="font-normal text-red-300/70"> · {r.por}</span> : null}
                          </div>
                        )}
                      </li>
                    );
                    return (
                      <>
                        {vivos.length > 0 && <ul className="mb-2 space-y-1 text-[12px]">{vivos.map(row)}</ul>}
                        {!vivos.length && <div className="mb-2 text-[11px] text-slate-500">{L('Ningún reto en juego: háblales y te pondrán a prueba.', 'No challenge in play: speak to them and they will test you.')}</div>}
                        {hechos.length > 0 && (
                          <>
                            <div className="mb-1 text-[10px] uppercase tracking-widest text-slate-500">{L('Resueltos', 'Resolved')}</div>
                            <ul className="space-y-1 text-[12px]">{hechos.map(row)}</ul>
                          </>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
              <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                <div className="mb-1 font-display text-xs font-bold uppercase tracking-wider text-slate-300">{L('Tu próxima batalla', 'Your next battle')}</div>
                {boons.length ? (
                  <ul className="space-y-1 text-[12px]">
                    {boons.map((b) => (
                      <li key={b} className={b.endsWith('+') ? 'text-amber-200' : 'text-red-300'}>
                        {boonLabel(b)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-[12px] text-slate-500">{L('Sin bendiciones ni maldiciones.', 'No blessings or curses.')}</div>
                )}
              </div>
              <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                <div className="mb-1 font-display text-xs font-bold uppercase tracking-wider text-slate-300">{L('Últimos juicios', 'Latest judgments')}</div>
                {!d.verdicts.length && <div className="text-[12px] text-slate-500">{L('Juega una batalla y los dioses dirán.', 'Play a battle and the gods will speak.')}</div>}
                <div className="max-h-[34vh] space-y-2 overflow-y-auto">
                  {[...d.verdicts]
                    .reverse()
                    .slice(0, 8)
                    .map((v) => (
                      <div key={v.g + v.at} className="border-b border-white/5 pb-1.5 text-[11px]">
                        <div className="text-slate-300">{v.label}</div>
                        <div className="flex flex-wrap gap-2 font-mono">
                          {GODS.map((g) => (
                            <span key={g} style={{ color: GOD_INFO[g].color }}>
                              {GOD_INFO[g].sign}
                              {v.delta[g] > 0 ? '+' : ''}
                              {v.delta[g]}
                            </span>
                          ))}
                        </div>
                        {v.notes.map((n, k) => (
                          <div key={k} className="text-red-300/90">
                            {n}
                          </div>
                        ))}
                      </div>
                    ))}
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
