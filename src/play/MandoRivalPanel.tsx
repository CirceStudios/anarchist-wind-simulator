// 🏛 Fase D5 · Panel de mando rival: el expediente de cada imperio (consejo, tesoro, gobierno, ciencia, sombras,
// diplomacia y ejército), con lo que sabe tu Inteligencia: todo con una nave espía en su territorio; si no, lo visible.
import { useState, type ReactNode } from 'react';
import { getLang, L, useLang } from '../i18n';
import { bagText, galaxy, ownerOf, type GState } from './galaxia/estado';
import { LEADER, RIVALS, type Rival } from './galaxia/diplomacia';
import { RT_INFO } from './galaxia/rivdip';
import { rivalDossier } from './galaxia/rivmando';

function Box({ title, children, hint }: { title: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1 rounded-lg border border-white/10 bg-black/40 p-2">
      <div className="flex items-baseline gap-2">
        <div className="font-bold text-red-200">{title}</div>
        {hint && <div className="text-[10px] text-slate-500">{hint}</div>}
      </div>
      {children}
    </div>
  );
}
const Hidden = ({ what }: { what?: string }) => (
  <span className="text-slate-500">
    {L('desconocido', 'unknown')} ({what ?? L('manda una nave espía', 'send a spy ship')})
  </span>
);

export default function MandoRivalPanel({ g, first, onClose, onSys }: { g: GState; first?: Rival; onClose: () => void; onSys: (id: string) => void }) {
  useLang();
  const loc = getLang() === 'en' ? 'en-US' : 'es-ES';
  const alive = RIVALS.filter((f) => galaxy(g).systems.some((s) => ownerOf(g, s.id) === f));
  const [f, setF] = useState<Rival>(first && alive.includes(first) ? first : (alive[0] ?? 'imperio'));
  const d = rivalDossier(g, f);
  const Sys = ({ id, name }: { id: string; name: string }) => (
    <button onClick={() => onSys(id)} className="underline decoration-dotted underline-offset-2 hover:text-white">
      {name}
    </button>
  );
  const vis = d.spied ? '' : L('lo que ves', 'visible only');
  return (
    <div className="fixed inset-0 z-[170] flex items-center justify-center bg-black/75 p-3" onClick={onClose}>
      <div
        className="flex max-h-[94vh] w-[min(1100px,100%)] flex-col rounded-xl border border-red-700/50 bg-[#0D0607] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        data-tour="mando-rival"
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-2">
          <div className="font-display text-lg font-bold uppercase tracking-widest text-red-300">{L('🏛 Panel de mando rival', '🏛 Rival Command Panel')}</div>
          <div className="flex gap-1">
            {alive.map((x) => (
              <button
                key={x}
                onClick={() => setF(x)}
                className={`rounded border px-2 py-0.5 text-[12px] ${x === f ? 'border-red-500/70 bg-red-950/60' : 'border-white/10 hover:bg-white/10'}`}
                style={{ color: LEADER[x].color }}
              >
                {LEADER[x].sign} {LEADER[x].name}
              </button>
            ))}
          </div>
          <button onClick={onClose} className="ml-auto rounded px-2 py-0.5 text-slate-400 hover:bg-white/10">
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-[12px]">
          {/* cabecera */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-red-900/50 bg-black/50 p-2">
            <div>
              <div className="text-base font-bold" style={{ color: d.leader.color }}>
                {d.leader.sign} {d.leader.name}
              </div>
              <div className="text-[11px] text-slate-400">{d.leader.title}</div>
            </div>
            <div>
              {d.systems} {L('sistemas', 'systems')}
              {d.capital && ` · ${L('capital', 'capital')} ${d.capital}`}
            </div>
            <div>
              {L('Contigo:', 'With you:')} <b style={{ color: d.treaty.color }}>{d.treaty.name}</b>
              {d.contact ? ` · ${L('actitud', 'attitude')} ${d.att}` : L(' · sin contacto', ' · no contact')}
              {d.rencor !== null && (
                <span className="text-red-300">
                  {' '}
                  · {L('rencor', 'grudge')} {d.rencor}
                </span>
              )}
            </div>
            <div className={`ml-auto rounded px-2 py-0.5 text-[11px] ${d.spied ? 'bg-emerald-900/50 text-emerald-200' : 'bg-white/5 text-slate-400'}`}>
              {d.spied ? L('🕵 Espía infiltrado: lo sabes todo', '🕵 Spy infiltrated: full intel') : L('👁 Sin espía: solo lo visible y lo público', '👁 No spy: visible & public intel only')}
            </div>
          </div>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {/* consejo */}
            <Box title={L('🗣 Consejo de mando', '🗣 Command Council')} hint={d.ia === undefined ? '' : d.ia ? 'DeepSeek' : L('IA local', 'local AI')}>
              {d.dia ? <div className="italic text-amber-100/90">«{d.dia}»</div> : <div className="text-slate-500">{L('Aún no ha dado su orden del día.', 'No daily directive issued yet.')}</div>}
              <div>
                {L('Plan estratégico:', 'Strategic plan:')}{' '}
                {d.plan === null ? (
                  L('ninguno', 'none')
                ) : d.plan === 'oculto' ? (
                  <Hidden what={L('espía o léelo en Guerra', 'spy or read in War')} />
                ) : (
                  <span>
                    {d.plan.sign} <b>{d.plan.name}</b>: {d.plan.text} ({L('hasta el turno', 'until turn')} {d.plan.until})
                  </span>
                )}
              </div>
              <div className="max-h-40 space-y-0.5 overflow-y-auto">
                {d.log.map((l, i) => (
                  <div key={i} className="text-[11px] text-slate-300">
                    <span className="text-slate-500">T{l.turn}</span> {l.text}
                  </div>
                ))}
                {!d.log.length && <div className="text-slate-500">{L('Nada visible de sus decisiones.', 'No visible decisions.')}</div>}
              </div>
            </Box>
            {/* tesoro */}
            <Box title={L('💰 Tesoro y economía', '💰 Treasury & Economy')} hint={vis}>
              <div>
                {L('Tesoro:', 'Treasury:')} {d.res ? bagText(Object.fromEntries(Object.entries(d.res).map(([k, v]) => [k, Math.round(v ?? 0)]))) : <Hidden />}
              </div>
              <div>
                {L('Ingresos ≈', 'Income ≈')} {(Math.round(d.inc / 500) * 500).toLocaleString(loc)} · {L('mantenimiento ≈', 'upkeep ≈')}{' '}
                {(Math.round(d.upkeep / 500) * 500).toLocaleString(loc)} {L('por turno', 'per turn')}
              </div>
              <div>
                {L('🏗 Astilleros:', '🏗 Shipyards:')}{' '}
                {d.yards.map((y, i) => (
                  <span key={y.id}>
                    {i > 0 && ', '}
                    <Sys id={y.id} name={y.name} /> ({L('nv', 'lv')} {y.lvl})
                  </span>
                ))}
              </div>
              <div>
                {L('📦 Esperando convoy:', '📦 Awaiting convoy:')}{' '}
                {d.stock === null ? (
                  <Hidden />
                ) : d.stock.length ? (
                  <>
                    {d.stock.slice(0, 8).map((x, i) => (
                      <span key={x.id}>
                        {i > 0 && ', '}
                        <Sys id={x.id} name={x.name} /> ({x.v.toLocaleString(loc)})
                      </span>
                    ))}
                    {d.stock.length > 8 && (
                      <span className="text-slate-400">
                        {' '}
                        {L('y', 'and')} {d.stock.length - 8} {L('sistemas más', 'more systems')} (
                        {d.stock
                          .slice(8)
                          .reduce((a, x) => a + x.v, 0)
                          .toLocaleString(loc)}
                        )
                      </span>
                    )}
                  </>
                ) : (
                  L('nada', 'none')
                )}
              </div>
            </Box>
            {/* gobierno */}
            <Box title={L('🏛 Gobierno', '🏛 Government')} hint={vis}>
              <div>
                {d.law.sign} {L('Ley:', 'Law:')} <b>«{d.law.name}»</b> <span className="text-slate-400">({d.law.text})</span>
              </div>
              <div>
                {L('Lealtad media', 'Avg loyalty')} {d.gov.avg ?? '?'} · {d.gov.shaky} {L('díscolos', 'wayward')} · {d.gov.rebels.length} {L('sublevados', 'rebelling')}
              </div>
              <div className="max-h-36 overflow-y-auto">
                {d.govs.map((x) => (
                  <div key={x.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] gap-2 text-[11px]">
                    <span className="truncate">
                      <Sys id={x.id} name={x.name} />
                    </span>
                    <span className="truncate text-slate-400" title={x.gov}>
                      {x.gov}
                    </span>
                    <span className={`whitespace-nowrap ${x.loyalty < 20 ? 'text-red-400' : x.loyalty < 35 ? 'text-amber-300' : 'text-slate-200'}`}>
                      {x.rebel !== null ? `🔥 ${x.rebel} t · ` : ''}
                      {L('lealtad', 'loyalty')} {x.loyalty} · ▮{x.garrison}
                    </span>
                  </div>
                ))}
                {!d.govs.length && <div className="text-slate-500">{L('No ves ninguno de sus sistemas.', 'You see none of their systems.')}</div>}
              </div>
            </Box>
            {/* ciencia */}
            <Box title={L('🔬 Ciencia', '🔬 Science')}>
              <div>
                {L('Nivel tecnológico', 'Tech level')} {d.tech}
              </div>
              {d.docs.map((x, i) => (
                <div key={i} className="text-[11px]">
                  📐 <b>«{x.name}»</b>: {x.text}
                  {x.why && <span className="italic text-slate-400"> — {x.why}</span>}
                </div>
              ))}
              {d.tec.done.map((x) => (
                <div key={x.id} className="text-[11px]">
                  {x.sign} <b>{x.name}</b>: {x.text}
                </div>
              ))}
              {d.tec.prog && (
                <div className="text-[11px] text-slate-400">
                  {L('Investigando', 'Researching')} «{d.tec.prog.name}» ({d.tec.prog.left} {L('turnos', 'turns')})
                </div>
              )}
              {!d.docs.length && !d.tec.done.length && !d.tec.prog && <div className="text-slate-500">{L('Sin doctrinas ni proyectos todavía.', 'No doctrines or projects yet.')}</div>}
            </Box>
            {/* sombras */}
            <Box title={L('🗡 Sombras', '🗡 Shadows')}>
              <div>
                {L('Agentes:', 'Agents:')}{' '}
                {d.spy.spies ? (
                  d.spy.spies.length ? (
                    d.spy.spies.map((x) => `${x.name} (${x.rank}${x.busy ? L(', en misión', ', on mission') : ''})`).join(' · ')
                  ) : (
                    L('ninguno', 'none')
                  )
                ) : (
                  <Hidden />
                )}
              </div>
              <div>
                {L('Capturados por tu contraespionaje:', 'Captured by your counterintelligence:')} {d.spy.caught}
              </div>
              {d.spy.ops.map((o, i) => (
                <div key={i} className="text-[11px] text-red-300/90">
                  <span className="text-slate-500">T{o.turn}</span> {o.text}
                </div>
              ))}
              {!d.spy.ops.length && <div className="text-[11px] text-slate-500">{L('No le conoces ninguna operación contra ti.', 'No known operations against you.')}</div>}
            </Box>
            {/* diplomacia */}
            <Box title={L('🤝 Diplomacia entre imperios', '🤝 Inter-Empire Diplomacy')}>
              {d.dipAI.map((x) => (
                <div key={x.o}>
                  <span style={{ color: LEADER[x.o].color }}>
                    {LEADER[x.o].sign} {LEADER[x.o].name}
                  </span>
                  :{' '}
                  {x.rt ? (
                    <b style={{ color: RT_INFO[x.rt].color }}>
                      {RT_INFO[x.rt].sign} {RT_INFO[x.rt].name}
                    </b>
                  ) : (
                    <Hidden what={L('los pactos son secretos', 'pacts are secret')} />
                  )}
                  {x.rt && (
                    <span className="text-slate-500">
                      {' '}
                      {L('desde el turno', 'since turn')} {x.since}
                    </span>
                  )}
                </div>
              ))}
            </Box>
          </div>
          {/* ejército */}
          <Box title={L('⚔ Ejército', '⚔ Military')} hint={vis}>
            <div className="grid gap-2 md:grid-cols-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">{L('Flotas', 'Fleets')}</div>
                {d.fleets.map((p) => (
                  <div key={p.id} className="text-[11px]">
                    {p.civil ? (p.civil === 'colonia' ? '🚩' : '📦') : p.leg ? '🪖' : '⚓'} {p.desc}
                    {!p.civil && (
                      <span className="text-slate-400">
                        {' '}
                        ({L('fuerza', 'strength')} {p.str})
                      </span>
                    )}{' '}
                    {L('en', 'at')} <Sys id={p.at} name={p.atName} />
                    {p.dest && <span className="text-amber-200"> → {p.dest}</span>}
                    {p.leg && <span className="text-red-300"> · {L('escolta una legión', 'escorting a legion')}</span>}
                  </div>
                ))}
                {!d.fleets.length && <div className="text-slate-500">{L('No ves ninguna.', 'None visible.')}</div>}
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  {L('Legiones', 'Legions')}{' '}
                  {d.legionsTotal !== null
                    ? `(${d.legionsTotal}/${d.legionCap} · ${L('mantenimiento', 'upkeep')} ${d.legionUpkeep})`
                    : `(${L('plazas:', 'slots:')} ${d.legionCap})`}
                </div>
                {d.legions.map((l) => (
                  <div key={l.id} className="text-[11px]">
                    🪖 <b>{l.name}</b> ({L('poder', 'power')} {l.pow}){' '}
                    {l.targetName ? <span className="text-red-300">{L(`en marcha hacia ${l.targetName}`, `marching on ${l.targetName}`)}</span> : L('acuartelada', 'garrisoned')} ·{' '}
                    {L('en', 'at')} <Sys id={l.at} name={l.atName} />
                  </div>
                ))}
                {!d.legions.length && <div className="text-slate-500">{L('No ves ninguna.', 'None visible.')}</div>}
                <div className="mt-1 text-[11px]">
                  {L('Guarnición total:', 'Total garrison:')} {d.garrison ?? <Hidden />}
                </div>
              </div>
            </div>
          </Box>
        </div>
      </div>
    </div>
  );
}
