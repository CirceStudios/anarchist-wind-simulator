// ☠ Canal de la Bahía Sin Estrellas en el Comunicador: Morvax Corona-de-Óxido, el Dios Pirata (DeepSeek + voz Polly).
// Chat con tratos propuestos, mercado negro, encargos de ataque, astillero pirata y mercenarios.
import { useEffect, useRef, useState } from 'react';
import Foto from './Foto';
import { speak } from './voice';
import { bagText, galaxy, gstate, ownerOf, FAC_NAME, type GState } from './galaxia/estado';
import { fl, shipCount } from './galaxia/flotas';
import {
  ANARCHY_REL,
  ANARCHY_TRADES,
  buyPir,
  dealBlock,
  en,
  ENCLAVE,
  GOD_TITLE,
  hireMerc,
  hireRaid,
  market,
  MERC,
  mercBlock,
  mercCost,
  PIR_MODS,
  PIR_ORDER,
  pirBlock,
  pirCost,
  PIRATE_GOD,
  RAID,
  raidBlock,
  raidCost,
  takeDeal,
  takeOffer,
  talkPirate,
  type MercKind,
} from './galaxia/enclave';

type Tab = 'chat' | 'mercado' | 'encargos' | 'astillero' | 'mercenarios';
const TABS: [Tab, string][] = [
  ['chat', '🗣 Hablar'],
  ['mercado', '💰 Mercado negro'],
  ['encargos', '🗡 Encargos'],
  ['astillero', '🔩 Astillero pirata'],
  ['mercenarios', '⚓ Mercenarios'],
];
const btn = 'rounded border px-2 py-0.5 disabled:opacity-35';

export default function EnclaveCanal({ g, onNotes }: { g: GState; onNotes: (n: string[]) => void }) {
  const [tab, setTab] = useState<Tab>('chat');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [, bump] = useState(0);
  const [sys, setSys] = useState('');
  const [lvl, setLvl] = useState(1);
  const [when, setWhen] = useState(2);
  const [fleet, setFleet] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const e = en(g);
  const gal = galaxy(g);
  useEffect(() => void box.current?.scrollTo({ top: 1e6 }));
  const act = (r: string | null, ok: string) => {
    setMsg(r ?? ok);
    if (!r) onNotes([ok]);
    bump((x) => x + 1);
  };
  const send = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    setText('');
    const out = await talkPirate(t);
    setBusy(false);
    if (out) speak(out.replace(/[«»]/g, ''), 'morvax');
    bump((x) => x + 1);
  };
  const targets = g.explored.filter((id) => ['imperio', 'tau', 'orkos'].includes(ownerOf(g, id))).sort((a, b) => gal.byId[a].name.localeCompare(gal.byId[b].name));
  const fleets = fl(g).fleets.filter((f) => shipCount(f) && f.merc === undefined);
  const fsel = fleets.find((f) => f.id === fleet) ?? fleets[0];
  const offer = e.offer && e.offer.turn === g.turn ? e.offer : null;
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex items-center gap-3 border-b border-white/10 px-3 py-2">
        <Foto dir="retratos" k="morvax" sign={<span className="text-2xl">🏴‍☠️</span>} name={PIRATE_GOD} className="h-14 w-14" round />
        <div className="min-w-0 flex-1">
          <div className="font-bold text-purple-300">
            {PIRATE_GOD}, {GOD_TITLE}
          </div>
          <div className="text-[11px] text-slate-400">
            {ENCLAVE} · {gal.byId[e.sys].name} ·{' '}
            {e.anarchist !== undefined ? (
              <span className="text-red-300">🏴 enclave anarquista: los piratas navegan para ti</span>
            ) : (
              <span className="text-purple-300">enclave pirata independiente</span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="text-slate-400">Respeto</span>
            <div className="h-1.5 w-40 rounded bg-white/10">
              <div className="h-1.5 rounded bg-purple-500" style={{ width: `${e.rel}%` }} />
            </div>
            <span className="font-mono text-purple-200">{e.rel}</span>
            <span className="text-slate-500">· tratos turbios {e.trades}</span>
            {e.anarchist === undefined && (
              <span className="text-slate-500">
                · con {ANARCHY_REL} de respeto y {ANARCHY_TRADES} tratos la Bahía se hará anarquista
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="flex gap-1 border-b border-white/10 px-2 py-1">
        {TABS.map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className={`rounded px-2 py-0.5 text-[12px] font-bold ${tab === id ? 'bg-purple-900/50 text-purple-100' : 'text-slate-400 hover:bg-white/5'}`}>
            {label}
          </button>
        ))}
      </div>
      {msg && <div className="border-b border-white/10 bg-purple-950/40 px-3 py-1 text-[12px] text-purple-100">{msg}</div>}

      {tab === 'chat' && (
        <>
          <div ref={box} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-[13px]">
            {e.chat.map((m, i) => (
              <div key={i} className={`flex ${m.who === 'tu' ? 'justify-end' : ''}`}>
                <div className={`max-w-[80%] whitespace-pre-line rounded-lg px-3 py-1.5 ${m.who === 'tu' ? 'bg-red-950/60 text-red-100' : 'border border-purple-600/40 bg-black/40'}`}>
                  {m.who === 'el' && (
                    <div className="flex items-center gap-1 text-[10px] font-bold text-purple-300">
                      🏴‍☠️ Morvax
                      <button onClick={() => speak(m.text.replace(/[«»]/g, ''), 'morvax')} className="ml-1 text-slate-500 hover:text-purple-200" title="Escuchar">
                        🔊
                      </button>
                    </div>
                  )}
                  {m.text}
                </div>
              </div>
            ))}
            {busy && <div className="text-[12px] italic text-purple-300/70">Morvax se ríe entre dientes de chatarra…</div>}
          </div>
          <div className="space-y-1.5 border-t border-white/10 p-2">
            {offer && (
              <div className="flex flex-wrap items-center gap-2 rounded border border-amber-500/40 bg-amber-950/20 px-2 py-1 text-[12px]">
                <span className="text-amber-100">
                  🤝 Trato sobre la mesa: pagas <b>{bagText(offer.give)}</b> y recibes <b>{bagText(offer.get)}</b>
                </span>
                <button
                  onClick={() => act(takeOffer(), `☠ Trato cerrado con ${PIRATE_GOD}: recibes ${bagText(offer.get)}.`)}
                  className={`${btn} border-amber-500/60 text-amber-100 hover:bg-amber-900/40`}
                >
                  Aceptar
                </button>
              </div>
            )}
            <div className="flex gap-2">
              <input
                value={text}
                onChange={(ev) => setText(ev.target.value)}
                onKeyDown={(ev) => ev.key === 'Enter' && void send()}
                placeholder={e.closed === g.turn ? '📴 Morvax ha cortado la vox: el próximo turno' : 'Habla con Morvax: regatea, pídele un intercambio (te pondrá un trato sobre la mesa), presume…'}
                disabled={e.closed === g.turn}
                maxLength={400}
                className="flex-1 rounded border border-white/15 bg-black/60 px-2 py-1 text-[13px]"
              />
              <button disabled={busy || !text.trim()} onClick={() => void send()} className="rounded bg-purple-800 px-3 py-1 text-[12px] font-bold hover:bg-purple-700 disabled:opacity-40">
                {busy ? '…' : 'Transmitir'}
              </button>
            </div>
          </div>
        </>
      )}

      {tab !== 'chat' && (
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-[12px]">
          {tab === 'mercado' && (
            <>
              <div className="text-slate-400">Tratos de dudosa reputación: cambian cada turno y mejoran con su respeto. Cada uno cuenta como trato turbio (+3 de respeto).</div>
              {market(gstate() ?? g).map((d) => {
                const why = dealBlock(g, d);
                return (
                  <div key={d.id} className="flex flex-wrap items-center gap-2 rounded border border-white/10 bg-black/40 px-2 py-1">
                    <span className="flex-1">
                      Pagas <b className="text-red-200">{bagText(d.give)}</b> → recibes <b className="text-emerald-200">{bagText(d.get)}</b>
                    </span>
                    <button
                      disabled={!!why}
                      title={why ?? ''}
                      onClick={() => act(takeDeal(d.id), `☠ Mercado negro: recibes ${bagText(d.get)}.`)}
                      className={`${btn} border-purple-500/50 text-purple-100 hover:bg-purple-900/40`}
                    >
                      Cerrar trato
                    </button>
                  </div>
                );
              })}
            </>
          )}

          {tab === 'encargos' && (
            <>
              <div className="text-slate-400">Paga a los piratas para que ataquen un sistema rival en el turno que elijas. Hay un 30 % de que el caudillo descubra quién pagó.</div>
              <div className="flex flex-wrap items-center gap-1">
                <select value={sys} onChange={(ev) => setSys(ev.target.value)} className="rounded bg-black/60 px-1 py-0.5">
                  <option value="">Sistema rival…</option>
                  {targets.map((id) => (
                    <option key={id} value={id}>
                      {gal.byId[id].name} · {FAC_NAME[ownerOf(g, id)]} · guarnición {g.garrison[id] ?? '?'}
                    </option>
                  ))}
                </select>
                <select value={lvl} onChange={(ev) => setLvl(+ev.target.value)} className="rounded bg-black/60 px-1 py-0.5">
                  {RAID.map((r, i) => (
                    <option key={i} value={i + 1}>
                      {r.sign} {r.name} (respeto {r.rel})
                    </option>
                  ))}
                </select>
                <span className="text-slate-400">en el turno</span>
                <input
                  type="number"
                  min={g.turn + 1}
                  max={g.turn + 8}
                  value={g.turn + when}
                  onChange={(ev) => setWhen(Math.max(1, Math.min(8, +ev.target.value - g.turn || 1)))}
                  className="w-16 rounded bg-black/60 px-1 py-0.5"
                />
              </div>
              <div className="text-slate-400">{RAID[lvl - 1].text}</div>
              <div className="flex flex-wrap gap-1">
                {(['oro', 'diamantes'] as const).map((pw) => {
                  const why = sys ? raidBlock(g, sys, lvl, g.turn + when, pw) : 'Elige un sistema rival.';
                  return (
                    <button
                      key={pw}
                      disabled={!!why}
                      title={why ?? ''}
                      onClick={() => act(hireRaid(sys, lvl, g.turn + when, pw), `☠ Encargo pagado: ${RAID[lvl - 1].name.toLowerCase()} contra ${gal.byId[sys].name} en el turno ${g.turn + when}.`)}
                      className={`${btn} border-red-500/50 text-red-100 hover:bg-red-900/40`}
                    >
                      Pagar {bagText(raidCost(lvl, pw))}
                    </button>
                  );
                })}
              </div>
              {e.contracts.length > 0 && (
                <div className="space-y-0.5 rounded border border-white/10 bg-black/30 p-2">
                  {[...e.contracts].reverse().map((c) => (
                    <div key={c.id} className={c.state === 'hecho' ? 'text-emerald-200' : c.state === 'fallido' ? 'text-red-300' : 'text-slate-200'}>
                      {RAID[c.lvl - 1].sign} {RAID[c.lvl - 1].name} · {gal.byId[c.sys].name} · turno {c.turn} · {c.state}
                      {c.text ? ` — ${c.text}` : ''}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'astillero' && (
            <>
              <div className="text-slate-400">Los mecánicos de la Bahía instalan sus chapuzas en una flota tuya parada (cuesta por nave).</div>
              <select value={fsel?.id ?? ''} onChange={(ev) => setFleet(ev.target.value)} className="rounded bg-black/60 px-1 py-0.5">
                {fleets.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} · {shipCount(f)} naves · {gal.byId[f.at].name}
                  </option>
                ))}
              </select>
              {fsel &&
                PIR_ORDER.map((k) => {
                  const why = pirBlock(g, fsel, k);
                  return (
                    <div key={k} className="flex flex-wrap items-center gap-2 rounded border border-white/10 bg-black/40 px-2 py-1">
                      <span className="flex-1">
                        <b className="text-purple-100">
                          {PIR_MODS[k].sign} {PIR_MODS[k].name}
                        </b>{' '}
                        <span className="text-slate-400">
                          · {PIR_MODS[k].text} (respeto {PIR_MODS[k].rel})
                        </span>
                      </span>
                      <button
                        disabled={!!why}
                        title={why ?? ''}
                        onClick={() => act(buyPir(fsel.id, k), `${PIR_MODS[k].sign} ${PIR_MODS[k].name} instalada en ${fsel.name}.`)}
                        className={`${btn} border-purple-500/50 text-purple-100 hover:bg-purple-900/40`}
                      >
                        {fsel.pir?.includes(k) ? 'Instalada' : bagText(pirCost(fsel, k))}
                      </button>
                    </div>
                  );
                })}
            </>
          )}

          {tab === 'mercenarios' && (
            <>
              <div className="text-slate-400">Morvax alquila su gente al mejor postor. Se paga en oro o en diamantes.</div>
              {(Object.keys(MERC) as MercKind[]).map((k) => (
                <div key={k} className="flex flex-wrap items-center gap-2 rounded border border-white/10 bg-black/40 px-2 py-1">
                  <span className="flex-1">
                    <b className="text-purple-100">
                      {MERC[k].sign} {MERC[k].name}
                    </b>{' '}
                    <span className="text-slate-400">
                      · {MERC[k].text} (respeto {MERC[k].rel})
                    </span>
                  </span>
                  {(['oro', 'diamantes'] as const).map((pw) => {
                    const why = mercBlock(g, k, pw);
                    return (
                      <button
                        key={pw}
                        disabled={!!why}
                        title={why ?? ''}
                        onClick={() => act(hireMerc(k, pw), `☠ ${MERC[k].name} contratados.`)}
                        className={`${btn} border-purple-500/50 text-purple-100 hover:bg-purple-900/40`}
                      >
                        {bagText(mercCost(k, pw))}
                      </button>
                    );
                  })}
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
