// 🏛 LA ASAMBLEA VIVA: la Sala de Asambleas como escena del cuento. Ysolda, los delegados y sus exigencias; el Rey
// les habla y la sala reacciona (narrador omnisciente). Lo mecánico (presupuesto, gobernadores, pactos, órdenes)
// sigue en el registro de gobierno, que se abre desde aquí.
import { useEffect, useRef, useState } from 'react';
import { L, useLang } from '../i18n';
import { MeetingScene } from './Intercom';
import type { Meeting } from './galaxia/intercom';
import Foto, { useFoto } from './Foto';
import type { GState } from './galaxia/estado';
import { payDemand, pol, promiseDemand, PROMISE_BROKEN, PROMISE_GRACE, PROMISE_KEPT, rejectDemand } from './galaxia/politica';
import { apunta, bi, cuento, hablarAsamblea, salaHoy, ysolda } from './galaxia/cuento';
import { escuelaSt, arengaPct } from './galaxia/escuela';
import { AYUDA, hablarCiudadano, pintaRetrato } from './galaxia/ciudadanos';
import { hush, speakScene } from './voice';
import { Pelicula } from './SalaPelicula';
import * as sfx from './sfx';
import CreditosPueblo from './CreditosPueblo';

const pintando = new Set<string>();
/** El retrato de un ciudadano ilustre (o 🏫 mientras Gemini lo pinta). */
function Retrato({ c, size }: { c: { retrato?: string; nombre: string }; size: string }) {
  return c.retrato ? (
    <img src={c.retrato} alt={c.nombre} className={`${size} shrink-0 rounded-full border border-red-900 object-cover`} />
  ) : (
    <span className={`${size} flex shrink-0 items-center justify-center rounded-full border border-red-900/60 bg-black/60 text-lg`} title={L('Pintando su retrato…', 'Painting their portrait…')}>
      🏫
    </span>
  );
}

export default function AsambleaViva({ g, onClose, onRegistro, meeting, answer }: { g: GState; onClose: () => void; onRegistro: () => void; meeting?: Meeting; answer?: string }) {
  useLang();
  const fondo = useFoto('estancias', 'asamblea-viva', [`${import.meta.env.BASE_URL}estancias/asamblea.jpg`]);
  const [txt, setTxt] = useState('');
  const [busy, setBusy] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [credito, setCredito] = useState(false); // 🤝 el formulario del crédito, arriba del todo
  const [cine, setCine] = useState(true); // 🎬 modo película: la sesión se ve sola; si el Rey calla, la sala debate sin él
  const [, bump] = useState(0);
  const end = useRef<HTMLDivElement>(null);
  const vivo = useRef(true);
  useEffect(() => () => void (vivo.current = false), []);
  // 🔊 el gentío: murmullo de fondo mientras estás en la sala; al entrar te recibe según el Respeto
  useEffect(() => {
    sfx.preload('asamblea_aplauso', 'asamblea_ovacion', 'asamblea_abucheo');
    const stop = sfx.loop('asamblea_murmullo', 0.16);
    const r = pol(g).respect;
    if (r >= 70) void sfx.sample('asamblea_aplauso', { vol: 0.5, delay: 0.6 });
    else if (r < 20) void sfx.sample('asamblea_abucheo', { vol: 0.45, delay: 0.6 });
    return stop;
  }, []);
  const p = pol(g);
  const hoy = (cuento(g).asambleas ?? []).filter((x) => x.turn === g.turn);
  const entrada = useRef(meeting ? '' : ysolda(g)).current;
  const a = p.assembly.last;
  const ilustres = escuelaSt(g).ciudadanos;
  const arenga = arengaPct(g);
  const [con, setCon] = useState<string | null>(null); // con qué ciudadano ilustre charla el Rey
  const [dicho, setDicho] = useState('');
  const [pensando, setPensando] = useState(false);
  const cc = ilustres.find((x) => x.id === con);
  const charlar = async () => {
    if (!cc || !dicho.trim() || pensando) return;
    setPensando(true);
    const t = await hablarCiudadano(g, cc.id, dicho.trim(), salaHoy(g)).finally(() => setPensando(false));
    setDicho('');
    if (!vivo.current) return; // la sala ya se cerró: su voz no corta la de otra página
    hush();
    speakScene(t, 'becquer');
    bump((v) => v + 1);
  };
  // 🎨 quien aún no tiene retrato se pinta al entrar en la sala (una vez por sesión y personaje)
  useEffect(() => {
    const faltan = ilustres.filter((c) => !c.retrato && !pintando.has(c.id));
    faltan.forEach((c) => (pintando.add(c.id), void pintaRetrato(c).then((u) => u && bump((v) => v + 1))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ilustres.length]);
  // aquí se dan los buenos días a todo el que pasa
  const saludos = useRef(ilustres.slice(-3).map((c) => `${c.nombre}: ${c.saludo}`)).current;
  useEffect(() => {
    if (!cine) speakScene(entrada, 'becquer'); // en la película la lee ella, plano a plano
    return () => hush();
  }, [entrada]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [hoy.length, busy]);
  const hablar = async () => {
    if (!txt.trim() || busy) return;
    setBusy(true);
    const x = await hablarAsamblea(g, txt.trim(), meeting ? { event: meeting.text, answer } : undefined).finally(() => setBusy(false));
    setTxt('');
    if (!vivo.current) return;
    hush();
    // la sala reacciona antes de que se narre: ovación, aplausos, murmullo o abucheos
    const tras = x.reaccion === 'murmullo' || !x.reaccion ? 0 : 2600;
    if (x.reaccion && x.reaccion !== 'murmullo') void sfx.sample(`asamblea_${x.reaccion}`, { vol: x.reaccion === 'ovacion' ? 0.75 : 0.65 });
    setTimeout(() => vivo.current && speakScene(x.texto, 'becquer'), tras);
    bump((v) => v + 1);
  };
  // 🎬 la película: lo que dice el Rey y lo que responde la sala, en orden; callar también es hablar
  const partes = [...(entrada ? [{ who: 'narra' as const, text: entrada }] : []), ...hoy.flatMap((x) => [{ who: 'rey' as const, text: x.dice }, { who: 'narra' as const, text: x.texto }])];
  const decirSala = async (t: string) => {
    if (busy) return;
    setBusy(true);
    const x = await hablarAsamblea(g, t, meeting ? { event: meeting.text, answer } : undefined).finally(() => setBusy(false));
    if (!vivo.current) return;
    if (x.reaccion && x.reaccion !== 'murmullo') void sfx.sample(`asamblea_${x.reaccion}`, { vol: x.reaccion === 'ovacion' ? 0.75 : 0.65 });
    bump((v) => v + 1);
  };
  const voz = p.respect < 15 ? L('la sala podría quitártela', 'the hall could take it back') : p.respect < 30 ? L('vacila', 'wavers') : p.respect >= 70 ? L('te aclama', 'acclaims you') : L('te escucha', 'listens to you');
  return (
    <div className="fixed inset-0 z-[140] flex flex-col bg-black text-slate-100">
      {cine && (
        <Pelicula
          id={`asamblea_${g.turn}`}
          titulo={`🏛 ${L('Sala de Asambleas', 'Assembly Hall')} · ${L('jornada', 'day')} ${g.turn}`}
          parts={partes}
          done={false}
          fondo="asamblea-viva"
          estancia="asamblea-viva"
          quienes={[
            { key: 'rey', nombres: [L('el Rey', 'the King'), L('Majestad', 'Majesty')] },
            { key: 'ysolda', nombres: ['Ysolda'] },
          ]}
          busy={busy}
          onSay={(t) => void decirSala(t)}
          onClose={() => setCine(false)}
          silencio={() => L('(El Rey escucha en silencio y deja que la sala debata entre sí.)', '(The King listens in silence and lets the hall debate among themselves.)')}
          pregunta={L('¿Qué le dices a la Asamblea? Si callas, la sala sigue debatiendo sin ti.', 'What do you tell the Assembly? If you keep quiet, the hall keeps debating without you.')}
        />
      )}
      {fondo && <img src={fondo} alt="" className="absolute inset-0 h-full w-full object-cover opacity-90" />}
      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/15 to-black/60" />
      <header className="relative flex items-center gap-4 border-b border-red-900/60 px-6 py-3">
        <div className="min-w-0 flex-1">
          <div className="font-display text-2xl font-bold uppercase tracking-[0.25em] text-red-300">🏛 {L('Sala de Asambleas', 'Assembly Hall')}</div>
          <div className="text-[13px] text-slate-400">
            {L(`Jornada ${g.turn} · Ni dios, ni señor, ni rey: solo el Caos`, `Day ${g.turn} · No god, no lord, no king: only Chaos`)}
          </div>
        </div>
        {arenga > 0 && (
          <div className="rounded-lg border border-emerald-700/60 bg-emerald-950/40 px-3 py-1.5 text-[12px] text-emerald-200" title={L('Tu último discurso convenció a la sala: los talleres, que son de todos, trabajan con más ganas.', 'Your last speech convinced the hall: the workshops, which belong to all, work with more will.')}>
            ✊ {L(`Arenga: +${Math.round(arenga * 100)} % de producción`, `Rally: +${Math.round(arenga * 100)}% production`)}
          </div>
        )}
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
        <button onClick={() => setCredito((v) => !v)} className={`rounded-lg border px-3 py-2 text-[13px] font-bold ${credito ? 'border-amber-500 bg-amber-900/40 text-amber-100' : 'border-amber-700 text-amber-200 hover:bg-amber-950/60'}`} title={L('Diezmos voluntarios: los sindicatos te prestan un recurso y lo devuelves poco a poco de tu superávit', 'Voluntary tithes: the unions lend you a resource and you repay it bit by bit from your surplus')}>
          🤝 {L('Pedir crédito al pueblo', 'Ask the people for credit')}
        </button>
        <button onClick={() => (hush(), setCine(true))} className="rounded-lg border border-red-500/60 px-3 py-2 text-[13px] font-bold text-red-100 hover:bg-red-900/40">
          🎬 {L('Modo película', 'Film mode')}
        </button>
        <button onClick={onRegistro} className="rounded-lg border border-red-800 px-3 py-2 text-[13px] text-red-200 hover:bg-red-950/60" title={L('Presupuesto, gobernadores, pactos, exigencias y órdenes escritas', 'Budget, governors, pacts, demands and written orders')}>
          📜 {L('Registro de gobierno', 'Government ledger')}
        </button>
        <button onClick={onClose} className="rounded-lg border border-white/20 px-3 py-2 text-[13px] hover:bg-white/10">
          {L('Volver al palacio', 'Back to the palace')} ✕
        </button>
      </header>
      <div className="relative flex min-h-0 flex-1 gap-4 p-5">
        {/* lo que hay sobre la mesa */}
        <aside className="w-[min(340px,38%)] shrink-0 space-y-3 overflow-y-auto">
          {meeting && <MeetingScene meeting={meeting} showText={false} />}
          {credito && <CreditosPueblo g={g} onChange={() => bump((v) => v + 1)} />}
          <div className="rounded-xl border border-red-900/60 bg-black/75 p-3">
            <div className="mb-1 font-display text-[13px] font-bold uppercase tracking-widest text-red-300">⛓ {L('Exigencias de los sindicatos', 'Union demands')}</div>
            {p.synd.length === 0 && <div className="text-[13px] text-slate-500">{L('Hoy nadie exige nada. Hoy.', 'Nobody demands anything today. Today.')}</div>}
            {p.synd.map((d) => (
              <div key={d.id} className="border-t border-white/5 py-1.5 text-[13px]">
                <b className="text-red-200">{d.synd}</b> <span className="text-slate-300">{d.text}</span>
                {d.promesa !== undefined && d.vencida === undefined && <div className="text-[11px] font-bold text-emerald-300">🤝 {L(`Prometido al pueblo (jornada ${d.promesa})`, `Promised to the people (day ${d.promesa})`)}</div>}
                {d.vencida !== undefined && d.revuelta === undefined && <div className="text-[11px] font-bold text-amber-300">⏳ {L(`Plazo vencido: cumple antes de la jornada ${d.vencida + PROMISE_GRACE} y te perdonan`, `Overdue: deliver by day ${d.vencida + PROMISE_GRACE} to be forgiven`)}</div>}
                {d.revuelta !== undefined && <div className="animate-pulse text-[11px] font-bold text-red-400">🔥 {L('Promesa rota: revueltas y huelga (−15 % de producción) hasta que cumplas', 'Broken promise: riots and strike (−15% production) until you deliver')}</div>}
                <div className="flex items-center gap-2 text-[11px] text-amber-300/80">
                  {L(`Plazo: jornada ${d.until}`, `Deadline: day ${d.until}`)}
                  {d.kind === 'pago' && d.pay && (
                    <button onClick={() => { const e = payDemand(d.id); if (e) setAviso(e); bump((v) => v + 1); }} className="rounded border border-emerald-700/60 px-1.5 text-emerald-200 hover:bg-emerald-900/40">
                      {L('Pagar', 'Pay')}
                    </button>
                  )}
                  {d.promesa === undefined && (
                    <button
                      onClick={() => {
                        if (promiseDemand(d.id)) return;
                        apunta(g, bi(`🤝 Prometí al pueblo: ${d.text} Antes de la jornada ${d.until}.`, `🤝 I promised the people: ${d.text} By day ${d.until}.`));
                        bump((v) => v + 1);
                      }}
                      className="rounded border border-emerald-700/60 px-1.5 text-emerald-200 hover:bg-emerald-900/40"
                      title={L(`Comprometerte ante el pueblo: +1 de Respeto ahora; si la cumples, +${PROMISE_KEPT} más; si fallas, −${PROMISE_BROKEN} más`, `Commit before the people: +1 Respect now; keep it for +${PROMISE_KEPT} more; fail for −${PROMISE_BROKEN} more`)}
                    >
                      🤝 {L('Prometerlo al pueblo', 'Promise the people')}
                    </button>
                  )}
                  <button
                    onClick={() => { if (window.confirm(L(`¿Dar por perdida la exigencia de ${d.synd}? Romperán contigo (−2 de Respeto).`, `Give up on ${d.synd}'s demand? They will break with you (−2 Respect).`))) { rejectDemand(d.id); bump((v) => v + 1); } }}
                    className="ml-auto rounded border border-red-800/60 px-1.5 text-red-300 hover:bg-red-950/60"
                    title={L('Romper con ellos ya: −2 de Respeto, como si venciera el plazo', 'Break with them now: −2 Respect, as if the deadline passed')}
                  >
                    {L('Darla por perdida', 'Give up')}
                  </button>
                </div>
              </div>
            ))}
            {aviso && <div className="text-[12px] text-amber-200">{aviso}</div>}
            {p.synd.length > 0 && <div className="mt-1 text-[11px] text-slate-500">{L('Puedes negociarlas hablando a la sala: si les ofreces algo creíble, pueden retirarlas, darte más plazo o aceptar oro.', 'You can negotiate them by addressing the hall: offer something credible and they may withdraw, give you more time, or take gold.')}</div>}
            {p.synd.length > 0 && (
              <button onClick={onRegistro} className="mt-1 text-[12px] text-red-300 underline hover:text-red-100">
                {L('Atenderlas en el registro', 'Handle them in the ledger')}
              </button>
            )}
          </div>
          {!credito && <CreditosPueblo g={g} onChange={() => bump((v) => v + 1)} />}
          <div className="rounded-xl border border-red-900/60 bg-black/75 p-3">
            <div className="mb-1 font-display text-[13px] font-bold uppercase tracking-widest text-red-300">🏫 {L('Ciudadanos ilustres', 'Illustrious citizens')}</div>
            {ilustres.length === 0 && (
              <div className="text-[13px] text-slate-500">
                {L('Aún nadie. Levanta escuelas en tus colonias: quien destaque desde pequeño acabará sentándose aquí.', 'No one yet. Build schools in your colonies: whoever stands out from childhood will one day sit here.')}
              </div>
            )}
            {ilustres.map((c) => (
              <button
                key={c.id}
                onClick={() => setCon(con === c.id ? null : c.id)}
                className={`block w-full border-t border-white/5 py-1.5 text-left text-[13px] hover:bg-red-950/40 ${con === c.id ? 'bg-red-950/50' : ''}`}
                title={`${c.bio}\n${L('Carácter', 'Character')}: ${c.caracter}\n${AYUDA[c.familia]()}`}
              >
                <span className="flex items-center gap-2">
                  <Retrato c={c} size="h-10 w-10" />
                  <span className="min-w-0">
                    <b className="text-red-200">{c.nombre}</b> <span className="text-slate-400">· {c.oficio}</span>
                  </span>
                </span>
                <div className="text-[11px] text-slate-500">
                  {L(`Escuela de ${c.cuerpo} · desde la jornada ${c.desde}`, `School of ${c.cuerpo} · since day ${c.desde}`)} · <span className="text-emerald-300/80">{AYUDA[c.familia]()}</span>
                </div>
              </button>
            ))}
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
            {saludos.length > 0 && (
              <div className="space-y-0.5 font-sans text-[13px] italic text-slate-400">
                {saludos.map((x, i) => (
                  <div key={i}>☀ {x}</div>
                ))}
              </div>
            )}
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
          {cc && (
            <div className="max-h-[38%] overflow-y-auto border-t border-red-900/50 bg-black/70 p-3 font-sans text-[14px]">
              <div className="mb-1 flex items-center gap-2">
                <Retrato c={cc} size="h-16 w-16" />
                <b className="text-red-200">{cc.nombre}</b>
                <span className="text-[12px] text-slate-400">{cc.oficio}</span>
                <button onClick={() => setCon(null)} className="ml-auto text-[12px] text-slate-400 hover:text-white">
                  ✕
                </button>
              </div>
              {cc.chat.length === 0 && <div className="italic text-slate-400">{cc.saludo}</div>}
              {cc.chat.slice(-8).map((m, i) => (
                <div key={i} className={m.who === 'rey' ? 'text-red-100' : 'text-slate-200'}>
                  <b className="text-[11px] uppercase tracking-widest text-red-400">{m.who === 'rey' ? L('El Rey', 'The King') : cc.nombre}</b> {m.text}
                </div>
              ))}
              {pensando && <div className="animate-pulse italic text-slate-400">…</div>}
              <div className="mt-1 flex gap-1">
                <input
                  value={dicho}
                  onChange={(e) => setDicho(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void charlar()}
                  placeholder={L(`Habla con ${cc.nombre}…`, `Talk to ${cc.nombre}…`)}
                  className="flex-1 rounded border border-red-800/70 bg-black/80 px-2 py-1 outline-none focus:border-red-500"
                />
                <button onClick={() => void charlar()} disabled={pensando || !dicho.trim()} className="rounded bg-red-800 px-3 font-bold hover:bg-red-700 disabled:opacity-50">
                  ▸
                </button>
              </div>
            </div>
          )}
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
