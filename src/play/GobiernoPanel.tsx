// ⚖ GOBIERNO DEL REY ANARQUISTA: asambleas y gobernadores, presupuestos, sindicatos del Caos, misiones de gremio,
// pactos ruinosos y la Gran Asamblea (con las voces de DeepSeek y Polly).
import Foto from './Foto';
import CreditosPueblo from './CreditosPueblo';
import { useState } from 'react';
import { L, useLang } from '../i18n';
import * as sfx from './sfx';
import { speak } from './voice';
import { bagText, galaxy, type GState } from './galaxia/estado';
import { fmt } from './galaxia/escala';
import { AGENDA, BUDGET_NAME, pact, pactBlock, PACTS, payDemand, pol, setBudget, upkeepOf, type BudgetKey, type PactId } from './galaxia/politica';

type Tab = 'asambleas' | 'presupuesto' | 'sindicatos' | 'misiones' | 'pactos' | 'gran';
const getTabs = (): { id: Tab; name: string }[] => [
  { id: 'asambleas', name: L('🗳 Asambleas', '🗳 Assemblies') },
  { id: 'presupuesto', name: L('🪙 Presupuesto', '🪙 Budget') },
  { id: 'sindicatos', name: L('⛓ Sindicatos', '⛓ Syndicates') },
  { id: 'misiones', name: L('📜 Misiones', '📜 Missions') },
  { id: 'pactos', name: L('🪓 Pactos ruinosos', '🪓 Ruinous Pacts') },
  { id: 'gran', name: L('🏛 Gran Asamblea', '🏛 Grand Assembly') },
];
const STANCE = { leal: 'text-emerald-300', díscolo: 'text-amber-300', traidor: 'text-red-400' } as const;
const stanceLabel = (s: keyof typeof STANCE) =>
  ({ leal: L('leal', 'loyal'), díscolo: L('díscolo', 'wayward'), traidor: L('traidor', 'traitor') })[s];

export default function GobiernoPanel({ g, onClose, onSys }: { g: GState; onClose: () => void; onSys: (id: string) => void }) {
  useLang();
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
    speak(`${L('Gran Asamblea de gobernadores.', 'Grand Assembly of governors.')} ${a.summary}`, 'cogitador');
    a.lines.forEach((l, i) => speak(`${l.who}, ${L('de', 'from')} ${gal.byId[l.sys]?.name ?? ''}: ${l.text}`, (['brandt', 'austral'] as const)[i % 2]));
  };
  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/70 p-3" onClick={onClose}>
      <div className="flex max-h-[92vh] w-[min(1000px,100%)] flex-col rounded-xl border border-red-700/50 bg-[#0D0607] text-slate-100 shadow-2xl" onClick={(ev) => ev.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-2">
          <Foto dir="retratos" k="rey" sign="👑" name={L('El Rey Anarquista', 'The Anarchist King')} className="h-9 w-9" round />
          <div className="font-display text-lg font-bold uppercase tracking-widest text-red-300">{L('⚖ Gobierno', '⚖ Government')}</div>
          <div
            className="text-[12px] text-slate-300"
            title={L(
              'Sube con conquistas, victorias, misiones y agendas cumplidas; baja con derrotas, pérdidas e impagos. Más respeto: más producción de tus gobernadores.',
              'Rises with conquests, victories, missions, and completed agendas; drops with defeats, losses, and missed upkeep. Higher respect: higher governor output.',
            )}
          >
            {L('👑 Respeto al Rey', '👑 King’s Respect')}{' '}
            <b className={p.respect >= 60 ? 'text-emerald-300' : p.respect < 30 ? 'text-red-400' : 'text-amber-200'}>{p.respect}</b>/100
            <span className="text-slate-500">
              {' '}
              · {L(`próxima Gran Asamblea en ${p.assembly.next - g.turn} turnos`, `next Grand Assembly in ${p.assembly.next - g.turn} turns`)}
            </span>
          </div>
          <button onClick={onClose} className="ml-auto rounded px-2 py-0.5 text-slate-400 hover:bg-white/10">
            ✕
          </button>
        </div>
        <div className="flex flex-wrap gap-1 border-b border-white/10 px-3 pt-2">
          {getTabs().map((t) => (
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
                {L(
                  'Cada mundo con colonia tiene su asamblea anarquista y un gobernador elegido, con su propia agenda. Si la cumples, su lealtad sube; si no, baja. Con lealtad baja entrega menos y en la Gran Asamblea puede pasarse al Imperio con su mundo. Eres rey de por vida… pero sin respeto, las tropas y la gente desertan.',
                  'Each colonized world has its anarchist assembly and an elected governor with their own agenda. Fulfill it to raise loyalty; fail and it drops. Low loyalty reduces output, and at the Grand Assembly they may defect to the Imperium with their world. You are king for life… yet without respect, troops and citizens desert.',
                )}
              </div>
              {!govs.length && <div className="text-slate-400">{L('Aún no hay gobernadores: funda colonias.', 'No governors yet: found colonies.')}</div>}
              {govs.map(([sys, gv]) => (
                <div key={sys} className="flex items-center gap-3 rounded border border-white/10 bg-white/[0.03] px-3 py-2">
                  <div className="flex-1">
                    <button onClick={() => (onSys(sys), onClose())} className="font-bold text-red-200 hover:underline">
                      {gal.byId[sys].name}
                    </button>{' '}
                    · {L('gobernador', 'governor')} <b>{gv.name}</b>{' '}
                    <span className="text-slate-500">{L(`(desde el turno ${gv.since})`, `(since turn ${gv.since})`)}</span>
                    <div className="text-[12px]">
                      {AGENDA[gv.agenda].sign} <b>{AGENDA[gv.agenda].name}</b>: <span className="text-slate-400">{AGENDA[gv.agenda].text}</span>{' '}
                      <span className={gv.ok ? 'text-emerald-300' : 'text-red-300'}>{gv.ok ? L('✓ cumplida', '✓ met') : L('✗ incumplida', '✗ unmet')}</span>
                    </div>
                  </div>
                  <div className="w-32 text-right text-[12px]">
                    {L('Lealtad', 'Loyalty')} <b className={gv.loyalty >= 55 ? 'text-emerald-300' : gv.loyalty < 20 ? 'text-red-400' : 'text-amber-200'}>{gv.loyalty}</b>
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
                {L(
                  'El oro paga los sueldos de quien trabaja en tus edificios, el mantenimiento de las flotas y a tus tropas. Cada deslizador sube o baja el gasto y el rendimiento de esa partida (0 %: rinde la mitad; 150 %: rinde un 25 % más). La flota militar mal pagada suprime menos piratería; la civil, carga menos. Recortar colonias o moral enfada a los gobernadores.',
                  'Gold pays wages for building workers, fleet upkeep, and your troops. Each slider raises or lowers spending and output for that category (0%: half output; 150%: +25% output). Underpaid military fleets suppress less piracy; civilian fleets haul less. Cutting colonies or morale angers governors.',
                )}
              </div>
              <div className="rounded border border-amber-700/40 bg-amber-950/20 px-3 py-2 text-[12px]">
                {L('Gasto por turno:', 'Upkeep per turn:')} <b className="text-amber-200">{fmt(up.total)} 🪙</b> · {L('sueldos', 'wages')} {fmt(up.wages)} · {L('flota civil', 'civil fleet')}{' '}
                {fmt(up.civil)} · {L('flota militar', 'military fleet')} {fmt(up.military)} · {L('tropas', 'troops')} {fmt(up.troops)}
                <span className="text-slate-400">
                  {' '}
                  · {L('reserva', 'reserve')} {fmt(g.res.oro ?? 0)}
                </span>
                {p.upkeep && p.upkeep.paid < p.upkeep.total && (
                  <div className="text-red-300">
                    ⚠ {L('El último turno no pudiste pagarlo todo: lealtad y respeto caen, y hay deserciones.', 'Last turn you could not pay in full: loyalty and respect fall, and desertions occur.')}
                  </div>
                )}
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
                {L(
                  'Los sindicatos del Caos exigen cosas con plazo. Si cumples, te dan población gratis y armas mejores (el arsenal sube la supresión pirata de tus flotas). Si no, pierdes respeto.',
                  'The Chaos syndicates make timed demands. Meet them to earn free population and better weapons (the arsenal boosts your fleets’ piracy suppression). Fail and you lose respect.',
                )}
              </div>
              <div className="text-[12px]">
                {L('🔫 Arsenal sindical:', '🔫 Syndicate arsenal:')} <b>{p.arsenal}</b>/5 (+{p.arsenal * 10} % {L('de supresión', 'suppression')})
              </div>
              {!p.synd.length && <div className="text-slate-400">{L('Ningún sindicato exige nada… por ahora.', 'No syndicate has any demands… for now.')}</div>}
              {p.synd.map((d) => (
                <div key={d.id} className="rounded border border-red-800/50 bg-red-950/20 px-3 py-2">
                  <b className="text-red-200">{d.synd}</b>{' '}
                  <span className="text-slate-500">
                    · {L('plazo', 'deadline')} {d.until - g.turn} {L('turnos', 'turns')}
                  </span>
                  <div>{d.text}</div>
                  <div className="text-[12px] text-emerald-300">
                    {L(`Recompensa: +${fmt(d.reward)} de mano de obra, +1.000 armas y +1 de arsenal.`, `Reward: +${fmt(d.reward)} labor, +1,000 weapons, and +1 arsenal.`)}
                  </div>
                  {d.kind === 'pago' && (
                    <button
                      onClick={() => (sfx.click('build'), setMsg(payDemand(d.id) ?? L('Pagado. El sindicato cumple.', 'Paid. The syndicate delivers.')), refresh())}
                      className="mt-1 rounded border border-red-500/50 px-2 py-0.5 text-[12px] text-red-100 hover:bg-red-900/40"
                    >
                      {L('Pagar', 'Pay')} {bagText(d.pay ?? {})}
                    </button>
                  )}
                  {d.kind === 'pacto' && (
                    <button onClick={() => setTab('pactos')} className="mt-1 rounded border border-red-500/50 px-2 py-0.5 text-[12px] text-red-100 hover:bg-red-900/40">
                      {L('Ir a los pactos', 'Go to pacts')}
                    </button>
                  )}
                </div>
              ))}
              <CreditosPueblo g={g} onChange={refresh} />
            </>
          )}
          {tab === 'misiones' && (
            <>
              <div className="text-[12px] text-slate-400">
                {L('Los gremios ofrecen encargos cada pocos turnos (los escribe DeepSeek). Cúmplelos antes del plazo: recursos y respeto.', 'Guilds offer contracts every few turns (written by DeepSeek). Complete them before the deadline for resources and respect.')}
              </div>
              {!p.missions.length && <div className="text-slate-400">{L('No hay encargos. Llegan cada 10 turnos.', 'No contracts yet. New ones arrive every 10 turns.')}</div>}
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
                    {m.state === 'activa' ? `⏳ ${m.until - g.turn} ${L('turnos', 'turns')}` : m.state === 'cumplida' ? L('✓ cumplida', '✓ completed') : L('✗ fallida', '✗ failed')} ·{' '}
                    {L('recompensa', 'reward')} {bagText(m.reward)} {L('y +3 de Respeto', 'and +3 Respect')}
                  </div>
                </div>
              ))}
            </>
          )}
          {tab === 'pactos' && (
            <>
              <div className="font-display text-[15px] font-bold text-red-300">{L('«Guillotina para los burócratas, armas para el obrero»', '“Guillotine for bureaucrats, weapons for the worker”')}</div>
              <div className="text-[12px] text-slate-400">
                {L(
                  'Sacrifica población a los dioses a cambio de infraestructura o saber. Primero caen los burócratas y los CEOs; si ya no quedan, caerán obreros, y eso indigna a todos. Cada 20 turnos vuelven a medrar poderosos.',
                  'Sacrifice population to the gods in exchange for infrastructure or knowledge. Bureaucrats and CEOs fall first; if none remain, workers are taken, outraging everyone. Every 20 turns elites thrive again.',
                )}
              </div>
              <div className="text-[12px]">
                🎩 {L('Burócratas:', 'Bureaucrats:')} <b>{p.strata.burocratas}</b> · 💼 CEOs: <b>{p.strata.ceos}</b>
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
                        {L('Cuesta', 'Costs')} {fmt(P.labor)} {L('almas', 'souls')} · {L('espera', 'cooldown')} {P.cd} {L('turnos', 'turns')} · {L('prefiere', 'prefers')}{' '}
                        {P.prefer === 'burocratas' ? L('burócratas', 'bureaucrats') : 'CEOs'}
                      </div>
                      <button
                        disabled={!!why}
                        title={why ?? ''}
                        onClick={() => (sfx.boom(), setMsg(pact(id)), refresh())}
                        className="mt-1 rounded bg-red-800 px-2 py-0.5 text-[12px] font-bold hover:bg-red-700 disabled:opacity-35"
                      >
                        {L('Sellar el pacto', 'Seal pact')}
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
                {L(
                  'Cada 25 turnos se reúnen todos los gobernadores. Los leales mandan voluntarios; los díscolos avisan; los traidores (lealtad muy baja con un Rey sin respeto) se pasan al Imperio con su mundo.',
                  'Every 25 turns all governors convene. Loyal ones send volunteers; wayward ones warn you; traitors (very low loyalty under a disrespected King) defect to the Imperium with their world.',
                )}
              </div>
              {!p.assembly.last && <div className="text-slate-400">{L(`La primera Gran Asamblea será en el turno ${p.assembly.next}.`, `The first Grand Assembly will take place on turn ${p.assembly.next}.`)}</div>}
              {p.assembly.last && (
                <>
                  <div className="flex items-center gap-2">
                    <b className="text-red-200">{L(`Asamblea del turno ${p.assembly.last.turn}`, `Turn ${p.assembly.last.turn} Assembly`)}</b>
                    {p.assembly.last.pending && <span className="animate-pulse text-[12px] text-amber-300">{L('los cronistas escriben… (DeepSeek)', 'chroniclers are writing… (DeepSeek)')}</span>}
                    <button onClick={listen} className="ml-auto rounded border border-white/15 px-2 py-0.5 text-[12px] hover:bg-white/10">
                      {L('🔊 Escuchar la asamblea', '🔊 Listen to assembly')}
                    </button>
                  </div>
                  <div className="text-[13px] text-slate-200">{p.assembly.last.summary}</div>
                  {p.assembly.last.lines.map((l, i) => (
                    <div key={l.sys} className="flex gap-2 rounded border border-white/10 bg-white/[0.03] px-3 py-2">
                      <Foto dir="retratos" k={(['brandt', 'austral'] as const)[i % 2]} sign="🗣" name={l.who} className="h-12 w-12" round />
                      <div className="min-w-0">
                        <b>{l.who}</b> <span className="text-slate-500">· {gal.byId[l.sys]?.name}</span>{' '}
                        <span className={`text-[12px] font-bold uppercase ${STANCE[l.stance]}`}>{stanceLabel(l.stance)}</span>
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
