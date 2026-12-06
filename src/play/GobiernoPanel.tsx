// ⚖ GOBIERNO DEL REY ANARQUISTA: asambleas y gobernadores, presupuestos, sindicatos del Caos, misiones de gremio,
// pactos ruinosos y la Gran Asamblea (con las voces de DeepSeek y Polly).
import Foto from './Foto';
import { useState } from 'react';
import * as sfx from './sfx';
import { speak } from './voice';
import { bagText, galaxy, type GState } from './galaxia/estado';
import { fmt } from './galaxia/escala';
import { AGENDA, BUDGET_NAME, pact, pactBlock, PACTS, payDemand, pol, setBudget, upkeepOf, type BudgetKey, type PactId } from './galaxia/politica';

type Tab = 'asambleas' | 'presupuesto' | 'sindicatos' | 'misiones' | 'pactos' | 'gran';
const TABS: { id: Tab; name: string }[] = [
  { id: 'asambleas', name: '🗳 Asambleas' },
  { id: 'presupuesto', name: '🪙 Presupuesto' },
  { id: 'sindicatos', name: '⛓ Sindicatos' },
  { id: 'misiones', name: '📜 Misiones' },
  { id: 'pactos', name: '🪓 Pactos ruinosos' },
  { id: 'gran', name: '🏛 Gran Asamblea' },
];
const STANCE = { leal: 'text-emerald-300', díscolo: 'text-amber-300', traidor: 'text-red-400' } as const;

export default function GobiernoPanel({ g, onClose, onSys }: { g: GState; onClose: () => void; onSys: (id: string) => void }) {
  const p = pol(g);
  const gal = galaxy(g);
  const fresh = p.assembly.last && p.seen !== p.assembly.last.turn;
  const [tab, setTab] = useState<Tab>(fresh ? 'gran' : 'asambleas');
  const [msg, setMsg] = useState('');
  const [, bump] = useState(0);
  const refresh = () => bump((x) => x + 1);
  const up = upkeepOf(g);
  const govs = Object.entries(p.gov);
  const listen = () => {
    const a = p.assembly.last;
    if (!a) return;
    p.seen = a.turn;
    speak(`Gran Asamblea de gobernadores. ${a.summary}`, 'cogitador');
    a.lines.forEach((l, i) => speak(`${l.who}, de ${gal.byId[l.sys]?.name ?? ''}: ${l.text}`, (['varn', 'brandt', 'austral'] as const)[i % 3]));
  };
  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/70 p-3" onClick={onClose}>
      <div className="flex max-h-[92vh] w-[min(1000px,100%)] flex-col rounded-xl border border-red-700/50 bg-[#0D0607] text-slate-100 shadow-2xl" onClick={(ev) => ev.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-2">
          <Foto dir="retratos" k="rey" sign="👑" name="El Rey Anarquista" className="h-9 w-9" round />
          <div className="font-display text-lg font-bold uppercase tracking-widest text-red-300">⚖ Gobierno</div>
          <div
            className="text-[12px] text-slate-300"
            title="Sube con conquistas, victorias, misiones y agendas cumplidas; baja con derrotas, pérdidas e impagos. Más respeto: más producción de tus gobernadores."
          >
            👑 Respeto al Rey <b className={p.respect >= 60 ? 'text-emerald-300' : p.respect < 30 ? 'text-red-400' : 'text-amber-200'}>{p.respect}</b>/100
            <span className="text-slate-500"> · próxima Gran Asamblea en {p.assembly.next - g.turn} turnos</span>
          </div>
          <button onClick={onClose} className="ml-auto rounded px-2 py-0.5 text-slate-400 hover:bg-white/10">
            ✕
          </button>
        </div>
        <div className="flex flex-wrap gap-1 border-b border-white/10 px-3 pt-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              data-tour={`gob-${t.id}`}
              role="tab"
              onClick={() => setTab(t.id)}
              className={`rounded-t px-3 py-1 text-[12px] font-bold ${tab === t.id ? 'bg-red-900/50 text-red-100' : 'text-slate-400 hover:text-white'}`}
            >
              {t.name}
              {t.id === 'gran' && fresh && <span className="ml-1 animate-pulse text-amber-300">●</span>}
              {t.id === 'sindicatos' && p.synd.length > 0 && <span className="ml-1 text-amber-300">{p.synd.length}</span>}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4 text-[13px]">
          {tab === 'asambleas' && (
            <>
              <div className="text-[12px] text-slate-400">
                Cada mundo con colonia tiene su asamblea anarquista y un gobernador elegido, con su propia agenda. Si la cumples, su lealtad sube; si no, baja. Con lealtad baja entrega menos y en la
                Gran Asamblea puede pasarse al Imperio con su mundo. Eres rey de por vida… pero sin respeto, las tropas y la gente desertan.
              </div>
              {!govs.length && <div className="text-slate-400">Aún no hay gobernadores: funda colonias.</div>}
              {govs.map(([sys, gv]) => (
                <div key={sys} className="flex items-center gap-3 rounded border border-white/10 bg-white/[0.03] px-3 py-2">
                  <div className="flex-1">
                    <button onClick={() => (onSys(sys), onClose())} className="font-bold text-red-200 hover:underline">
                      {gal.byId[sys].name}
                    </button>{' '}
                    · gobernador <b>{gv.name}</b> <span className="text-slate-500">(desde el turno {gv.since})</span>
                    <div className="text-[12px]">
                      {AGENDA[gv.agenda].sign} <b>{AGENDA[gv.agenda].name}</b>: <span className="text-slate-400">{AGENDA[gv.agenda].text}</span>{' '}
                      <span className={gv.ok ? 'text-emerald-300' : 'text-red-300'}>{gv.ok ? '✓ cumplida' : '✗ incumplida'}</span>
                    </div>
                  </div>
                  <div className="w-32 text-right text-[12px]">
                    Lealtad <b className={gv.loyalty >= 55 ? 'text-emerald-300' : gv.loyalty < 20 ? 'text-red-400' : 'text-amber-200'}>{gv.loyalty}</b>
                    <div className="mt-0.5 h-1.5 overflow-hidden rounded bg-white/10">
                      <div className="h-full" style={{ width: `${gv.loyalty}%`, background: gv.loyalty >= 55 ? '#34d399' : gv.loyalty < 20 ? '#f87171' : '#fbbf24' }} />
                    </div>
                  </div>
                </div>
              ))}
            </>
          )}
          {tab === 'presupuesto' && (
            <>
              <div className="text-[12px] text-slate-400">
                El oro paga los sueldos de quien trabaja en tus edificios, el mantenimiento de las flotas y a tus tropas. Cada deslizador sube o baja el gasto y el rendimiento de esa partida (0 %:
                rinde la mitad; 150 %: rinde un 25 % más). La flota militar mal pagada suprime menos piratería; la civil, carga menos. Recortar colonias o moral enfada a los gobernadores.
              </div>
              <div className="rounded border border-amber-700/40 bg-amber-950/20 px-3 py-2 text-[12px]">
                Gasto por turno: <b className="text-amber-200">{fmt(up.total)} 🪙</b> · sueldos {fmt(up.wages)} · flota civil {fmt(up.civil)} · flota militar {fmt(up.military)} · tropas{' '}
                {fmt(up.troops)}
                <span className="text-slate-400"> · reserva {fmt(g.res.oro ?? 0)}</span>
                {p.upkeep && p.upkeep.paid < p.upkeep.total && <div className="text-red-300">⚠ El último turno no pudiste pagarlo todo: lealtad y respeto caen, y hay deserciones.</div>}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {(Object.keys(BUDGET_NAME) as BudgetKey[]).map((k) => (
                  <label key={k} className="flex items-center gap-2 rounded border border-white/10 px-2 py-1 text-[12px]">
                    <span className="w-28">{BUDGET_NAME[k]}</span>
                    <input type="range" min={0} max={150} step={10} value={p.budget[k]} onChange={(e) => (setBudget(k, Number(e.target.value)), refresh())} className="flex-1 accent-red-500" />
                    <b className={`w-12 text-right font-mono ${p.budget[k] < 70 ? 'text-red-300' : p.budget[k] > 100 ? 'text-emerald-300' : ''}`}>{p.budget[k]} %</b>
                  </label>
                ))}
              </div>
            </>
          )}
          {tab === 'sindicatos' && (
            <>
              <div className="text-[12px] text-slate-400">
                Los sindicatos del Caos exigen cosas con plazo. Si cumples, te dan población gratis y armas mejores (el arsenal sube la supresión pirata de tus flotas). Si no, pierdes respeto.
              </div>
              <div className="text-[12px]">
                🔫 Arsenal sindical: <b>{p.arsenal}</b>/5 (+{p.arsenal * 10} % de supresión)
              </div>
              {!p.synd.length && <div className="text-slate-400">Ningún sindicato exige nada… por ahora.</div>}
              {p.synd.map((d) => (
                <div key={d.id} className="rounded border border-red-800/50 bg-red-950/20 px-3 py-2">
                  <b className="text-red-200">{d.synd}</b> <span className="text-slate-500">· plazo {d.until - g.turn} turnos</span>
                  <div>{d.text}</div>
                  <div className="text-[12px] text-emerald-300">Recompensa: +{fmt(d.reward)} de mano de obra, +1.000 armas y +1 de arsenal.</div>
                  {d.kind === 'pago' && (
                    <button
                      onClick={() => (sfx.click('build'), setMsg(payDemand(d.id) ?? 'Pagado. El sindicato cumple.'), refresh())}
                      className="mt-1 rounded border border-red-500/50 px-2 py-0.5 text-[12px] text-red-100 hover:bg-red-900/40"
                    >
                      Pagar {bagText(d.pay ?? {})}
                    </button>
                  )}
                  {d.kind === 'pacto' && (
                    <button onClick={() => setTab('pactos')} className="mt-1 rounded border border-red-500/50 px-2 py-0.5 text-[12px] text-red-100 hover:bg-red-900/40">
                      Ir a los pactos
                    </button>
                  )}
                </div>
              ))}
            </>
          )}
          {tab === 'misiones' && (
            <>
              <div className="text-[12px] text-slate-400">Los gremios ofrecen encargos cada pocos turnos (los escribe DeepSeek). Cúmplelos antes del plazo: recursos y respeto.</div>
              {!p.missions.length && <div className="text-slate-400">No hay encargos. Llegan cada 10 turnos.</div>}
              {p.missions.map((m) => (
                <div
                  key={m.id}
                  className={`rounded border px-3 py-2 ${m.state === 'activa' ? 'border-amber-700/50 bg-amber-950/20' : m.state === 'cumplida' ? 'border-emerald-700/50 opacity-70' : 'border-white/10 opacity-50'}`}
                >
                  <div>
                    <b className="text-amber-200">{m.title}</b> <span className="text-slate-500">· {m.guild}</span>
                  </div>
                  <div className="text-[12px] italic text-slate-300">{m.text}</div>
                  <div className="text-[12px]">
                    {m.state === 'activa' ? `⏳ ${m.until - g.turn} turnos` : m.state === 'cumplida' ? '✓ cumplida' : '✗ fallida'} · recompensa {bagText(m.reward)} y +3 de Respeto
                  </div>
                </div>
              ))}
            </>
          )}
          {tab === 'pactos' && (
            <>
              <div className="font-display text-[15px] font-bold text-red-300">«Guillotina para los burócratas, armas para el obrero»</div>
              <div className="text-[12px] text-slate-400">
                Sacrifica población a los dioses a cambio de infraestructura o saber. Primero caen los burócratas y los CEOs; si ya no quedan, caerán obreros, y eso indigna a todos. Cada 20 turnos
                vuelven a medrar poderosos.
              </div>
              <div className="text-[12px]">
                🎩 Burócratas: <b>{p.strata.burocratas}</b> · 💼 CEOs: <b>{p.strata.ceos}</b>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {(Object.keys(PACTS) as PactId[]).map((id) => {
                  const P = PACTS[id];
                  const why = pactBlock(g, id);
                  return (
                    <div key={id} className="rounded border border-red-800/50 bg-black/40 p-2">
                      <div className="font-bold text-red-200">
                        {P.sign} {P.name}
                      </div>
                      <div className="text-[12px] text-slate-300">{P.text}</div>
                      <div className="text-[11px] text-slate-500">
                        Cuesta {fmt(P.labor)} almas · espera {P.cd} turnos · prefiere {P.prefer === 'burocratas' ? 'burócratas' : 'CEOs'}
                      </div>
                      <button
                        disabled={!!why}
                        title={why ?? ''}
                        onClick={() => (sfx.boom(), setMsg(pact(id)), refresh())}
                        className="mt-1 rounded bg-red-800 px-2 py-0.5 text-[12px] font-bold hover:bg-red-700 disabled:opacity-35"
                      >
                        Sellar el pacto
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
          {tab === 'gran' && (
            <>
              <div className="text-[12px] text-slate-400">
                Cada 25 turnos se reúnen todos los gobernadores. Los leales mandan voluntarios; los díscolos avisan; los traidores (lealtad muy baja con un Rey sin respeto) se pasan al Imperio con su
                mundo.
              </div>
              {!p.assembly.last && <div className="text-slate-400">La primera Gran Asamblea será en el turno {p.assembly.next}.</div>}
              {p.assembly.last && (
                <>
                  <div className="flex items-center gap-2">
                    <b className="text-red-200">Asamblea del turno {p.assembly.last.turn}</b>
                    {p.assembly.last.pending && <span className="animate-pulse text-[12px] text-amber-300">los cronistas escriben… (DeepSeek)</span>}
                    <button onClick={listen} className="ml-auto rounded border border-white/15 px-2 py-0.5 text-[12px] hover:bg-white/10">
                      🔊 Escuchar la asamblea
                    </button>
                  </div>
                  <div className="text-[13px] text-slate-200">{p.assembly.last.summary}</div>
                  {p.assembly.last.lines.map((l, i) => (
                    <div key={l.sys} className="flex gap-2 rounded border border-white/10 bg-white/[0.03] px-3 py-2">
                      <Foto dir="retratos" k={(['varn', 'brandt', 'austral'] as const)[i % 3]} sign="🗣" name={l.who} className="h-12 w-12" round />
                      <div className="min-w-0">
                        <b>{l.who}</b> <span className="text-slate-500">· {gal.byId[l.sys]?.name}</span> <span className={`text-[12px] font-bold uppercase ${STANCE[l.stance]}`}>{l.stance}</span>
                        <div className="italic text-slate-300">«{l.text}»</div>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
          {msg && <div className="rounded border border-sky-700/40 bg-sky-950/20 px-3 py-1 text-[12px] text-sky-200">{msg}</div>}
        </div>
      </div>
    </div>
  );
}
