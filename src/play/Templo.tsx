// 🜏 TEMPLO DE LA HEREJÍA: cuatro altares, el favor de cada dios, sus maldiciones y bendiciones, y la mesa de
// negociación: preguntas y los dioses contestan (o callan) por turnos, del favorito al despreciado, cada uno con su voz.
import { bondLabel } from './galaxia/vinculos';
import * as sfx from './sfx';
import { useEffect, useRef, useState } from 'react';
import { loadArchive } from './archivo';
import { Rich } from './CogitatorPanel';
import Legion from './Legion';
import { Ink, useInkQueue } from './Ink';
import {
  askGods,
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
  RIVAL,
  temple,
  TempleMsg,
} from './templo';
import { hush, speak, speaking } from './voice';

function useTemple() {
  const [, set] = useState(0);
  useEffect(() => onTemple(() => set((n) => n + 1)), []);
  return temple();
}

function Altar({ god, onSay }: { god: God; onSay: (t: string) => void }) {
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
          <div className="text-[10px] text-slate-400" title="Cuanto más le hablas, más honda es la relación: sus juicios (buenos o malos) pesan más">
            🗣 {bondLabel(d.trato?.[god]?.depth ?? 0)}
          </div>
        </div>
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.max(2, fav)}%`, background: i.color }} />
      </div>
      <div className="mt-1 text-[10px] text-slate-500">rival: {GOD_INFO[RIVAL[god]].name}</div>
      {curse && (
        <div className="mt-2 rounded-md border border-red-500/40 bg-red-950/50 px-2 py-1 text-[11px] text-red-200">
          ☠ Maldición ({curse.battles < 0 ? 'hasta una ofrenda' : `${curse.battles} batalla${curse.battles > 1 ? 's' : ''}`}
          ): {i.curse}
          <div className="italic text-red-300/80">«{curse.why}»</div>
        </div>
      )}
      {blessed && <div className="mt-2 rounded-md border border-amber-400/40 bg-amber-950/40 px-2 py-1 text-[11px] text-amber-200">✦ Bendición lista para tu próxima batalla: {i.boon}</div>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {!curse && !blessed && (
          <button
            disabled={!canBless(god)}
            onClick={() => bless(god) && onSay(`Pacto sellado con ${i.name}: ${i.boon} en tu próxima batalla.`)}
            className="rounded-md border border-white/15 px-2 py-1 text-[11px] hover:bg-white/10 disabled:opacity-40"
            title={`Cuesta ${BLESS_COST} de favor (necesitas ${BLESS_COST + 5}). Efecto: ${i.boon}`}
          >
            ✦ Pactar bendición (−{BLESS_COST})
          </button>
        )}
        {curse && (
          <button
            disabled={d.favor[payer] < OFFER_COST}
            onClick={() => offer(god, payer) && onSay(`Ofrenda a ${i.name} pagada con el favor de ${GOD_INFO[payer].name}. La maldición se levanta.`)}
            className="rounded-md border border-red-400/40 px-2 py-1 text-[11px] text-red-200 hover:bg-red-900/40 disabled:opacity-40"
            title={`Expía la maldición pagando ${OFFER_COST} de favor de ${GOD_INFO[payer].name}`}
          >
            🕯 Ofrenda (−{OFFER_COST} {GOD_INFO[payer].name})
          </button>
        )}
      </div>
    </div>
  );
}

/** `hito`: la gesta por la que los dioses se manifiestan (en la Cruzada el Templo solo abre en esas audiencias). */
export default function Templo({ onClose, hito, onGreeted }: { onClose: () => void; hito?: { title: string; text: string; left: number; greeted: boolean }; onGreeted?: () => void }) {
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
      // audiencia de un hito: los dioses hablan primero (una sola vez por gesta)
      if (hito && !hito.greeted) {
        onGreeted?.();
        setBusy(true);
        try {
          pushChat(
            await askGods(
              `[LOS DIOSES SE MANIFIESTAN POR UNA GESTA] ${hito.title}: ${hito.text} El Rey acaba de entrar en el Templo y aún no ha dicho nada: habláis vosotros primero. Reaccionad a la gesta cada uno a vuestra manera, decid qué esperáis de él ahora y lanzad algún reto.`,
              true,
            ),
          );
        } catch (e) {
          setErr(e instanceof Error ? e.message : 'los dioses no contestan');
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
    speak(m.text, m.who);
  }, [ink.cursor, chat, first]);
  useEffect(() => void bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), [ink.cursor, chat.length]);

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
      setErr(e instanceof Error ? e.message : 'los dioses no contestan');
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
          <div className="text-right text-[10px] font-bold uppercase tracking-widest text-slate-300">El Rey Anarquista</div>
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
            {m.silent ? ' · calla' : ''}
          </div>
          {i < ink.cursor || instant(i) ? <Rich text={m.text} /> : <Ink text={m.text} hurry={ink.hurry} onDone={ink.advance} render={(dry, wet) => <Rich text={dry} tail={wet} />} />}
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
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="flex-1">
            <div className="font-display text-xs font-bold uppercase tracking-[0.35em] text-slate-400">Ni dioses ni amos · aquí se negocia</div>
            <div className="font-display text-2xl font-bold uppercase tracking-wider text-red-400">🜏 Templo de la Herejía</div>
            {hito && (
              <div className="my-1 inline-block rounded-lg border border-fuchsia-500/50 bg-fuchsia-950/40 px-3 py-1 text-[12px] text-fuchsia-100">
                ⛧ Se manifiestan por tu gesta: <b>{hito.title}</b> · {hito.left <= 1 ? 'último turno de audiencia' : `la audiencia dura ${hito.left} turnos`}
              </div>
            )}
            <div className="text-xs text-slate-400">
              Los cuatro juzgan cada batalla con los datos de tu Expediente. Su favor compra bendiciones; sus ofensas traen maldiciones.
              {backlog > 0 && <span className="text-amber-300"> Ya te conocen: han juzgado {backlog} partidas antiguas.</span>}
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg border border-white/15 px-3 py-1.5 text-sm hover:bg-white/10">
            Cerrar ✕
          </button>
        </div>

        <div className="mb-3 flex gap-1 border-b border-white/10">
          {(
            [
              ['altares', '🜏 Altares y mesa'],
              ['legion', '⚔ La Legión · árbol de mejoras'],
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
                Mesa de negociación
                {(pending || busy) && (
                  <button
                    onClick={() => {
                      hush();
                      ink.skip();
                    }}
                    className="ml-auto rounded-md border border-white/20 bg-white/10 px-2 py-0.5 text-[10px] tracking-widest text-slate-200 hover:bg-white/20"
                  >
                    ⏭ Saltar
                  </button>
                )}
                {!pending && !busy && chat.length > 0 && (
                  <button onClick={clearChat} className="ml-auto text-[10px] tracking-widest text-slate-500 hover:text-slate-300">
                    limpiar
                  </button>
                )}
              </div>
              <div lang="es" className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-3 leading-[1.55]">
                {!chat.length && (
                  <div className="text-center text-sm text-slate-500">
                    Son tus co-comandantes y lo ven todo de tu Cruzada. Háblales de estrategia, de tus aspiraciones, de lo que quieren para sus templos… Solo contestarán los que se sientan atraídos
                    por tus palabras, o los que quieran ponerte a prueba. Te juzgan: las palabras dignas suben su favor; las trivialidades y la insistencia lo bajan.
                  </div>
                )}
                {chat.map((m, i) => (i > ink.cursor && !instant(i) ? null : bubble(m, i)))}
                {busy && <div className="pl-breath text-[12px] text-red-300">🜏 Las velas tiemblan… los dioses deliberan.</div>}
                {!busy && !pending && temple().juicio && (temple().juicio!.at ?? 0) > (temple().chat.at(-1)?.at ?? 0) - 60_000 && (
                  <div className="rounded-lg border border-white/10 bg-black/40 px-3 py-1 text-center text-[12px]">
                    ⚖ Juicio de tus palabras:{' '}
                    {Object.keys(temple().juicio!.deltas).length ? (
                      (Object.entries(temple().juicio!.deltas) as [God, number][]).map(([gd, v]) => (
                        <b key={gd} className="mx-1" style={{ color: GOD_INFO[gd].color }}>
                          {GOD_INFO[gd].sign} {v > 0 ? '+' : ''}
                          {v}
                        </b>
                      ))
                    ) : (
                      <span className="text-slate-400">indiferencia</span>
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
                  placeholder={busy || pending ? 'Espera a que terminen de hablar…' : 'Habla con los dioses…'}
                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm outline-none focus:border-red-500/60 disabled:opacity-50"
                />
                <button disabled={busy || pending || !q.trim()} className="rounded-lg bg-red-800 px-4 py-2 text-sm font-bold hover:bg-red-700 disabled:opacity-40">
                  Invocar
                </button>
              </form>
              {err && <div className="border-t border-red-500/30 bg-red-950/40 px-3 py-1 text-xs text-red-300">{err}</div>}
            </section>

            <aside className="space-y-3">
              {(temple().retos ?? []).length > 0 && (
                <div className="rounded-xl border border-red-500/30 bg-black/40 p-3">
                  <div className="mb-1 font-display text-xs font-bold uppercase tracking-wider text-red-300">Retos de los dioses</div>
                  <ul className="space-y-1 text-[12px]">
                    {[...(temple().retos ?? [])]
                      .reverse()
                      .slice(0, 6)
                      .map((r, i) => (
                        <li key={i}>
                          <span style={{ color: GOD_INFO[r.dios].color }}>{GOD_INFO[r.dios].sign}</span> {r.reto}
                          {r.turno ? <span className="text-[10px] text-slate-500"> · turno {r.turno}</span> : null}
                        </li>
                      ))}
                  </ul>
                </div>
              )}
              <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                <div className="mb-1 font-display text-xs font-bold uppercase tracking-wider text-slate-300">Tu próxima batalla</div>
                {boons.length ? (
                  <ul className="space-y-1 text-[12px]">
                    {boons.map((b) => (
                      <li key={b} className={b.endsWith('+') ? 'text-amber-200' : 'text-red-300'}>
                        {boonLabel(b)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-[12px] text-slate-500">Sin bendiciones ni maldiciones.</div>
                )}
              </div>
              <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                <div className="mb-1 font-display text-xs font-bold uppercase tracking-wider text-slate-300">Últimos juicios</div>
                {!d.verdicts.length && <div className="text-[12px] text-slate-500">Juega una batalla y los dioses dirán.</div>}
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
