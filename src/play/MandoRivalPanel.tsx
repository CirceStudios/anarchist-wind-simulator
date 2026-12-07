// 🏛 Fase D5 · Panel de mando rival: el expediente de cada imperio (consejo, tesoro, gobierno, ciencia, sombras,
// diplomacia y ejército), con lo que sabe tu Inteligencia: todo con una nave espía en su territorio; si no, lo visible.
import { useState, type ReactNode } from 'react';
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
const Hidden = ({ what = 'manda una nave espía' }: { what?: string }) => <span className="text-slate-500">desconocido ({what})</span>;

export default function MandoRivalPanel({ g, first, onClose, onSys }: { g: GState; first?: Rival; onClose: () => void; onSys: (id: string) => void }) {
  const alive = RIVALS.filter((f) => galaxy(g).systems.some((s) => ownerOf(g, s.id) === f));
  const [f, setF] = useState<Rival>(first && alive.includes(first) ? first : (alive[0] ?? 'imperio'));
  const d = rivalDossier(g, f);
  const Sys = ({ id, name }: { id: string; name: string }) => (
    <button onClick={() => onSys(id)} className="underline decoration-dotted underline-offset-2 hover:text-white">
      {name}
    </button>
  );
  const vis = d.spied ? '' : 'lo que ves';
  return (
    <div className="fixed inset-0 z-[170] flex items-center justify-center bg-black/75 p-3" onClick={onClose}>
      <div
        className="flex max-h-[94vh] w-[min(1100px,100%)] flex-col rounded-xl border border-red-700/50 bg-[#0D0607] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        data-tour="mando-rival"
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-2">
          <div className="font-display text-lg font-bold uppercase tracking-widest text-red-300">🏛 Panel de mando rival</div>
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
              {d.systems} sistemas{d.capital && ` · capital ${d.capital}`}
            </div>
            <div>
              Contigo: <b style={{ color: d.treaty.color }}>{d.treaty.name}</b>
              {d.contact ? ` · actitud ${d.att}` : ' · sin contacto'}
              {d.rencor !== null && <span className="text-red-300"> · rencor {d.rencor}</span>}
            </div>
            <div className={`ml-auto rounded px-2 py-0.5 text-[11px] ${d.spied ? 'bg-emerald-900/50 text-emerald-200' : 'bg-white/5 text-slate-400'}`}>
              {d.spied ? '🕵 Espía infiltrado: lo sabes todo' : '👁 Sin espía: solo lo visible y lo público'}
            </div>
          </div>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {/* consejo */}
            <Box title="🗣 Consejo de mando" hint={d.ia === undefined ? '' : d.ia ? 'DeepSeek' : 'IA local'}>
              {d.dia ? <div className="italic text-amber-100/90">«{d.dia}»</div> : <div className="text-slate-500">Aún no ha dado su orden del día.</div>}
              <div>
                Plan estratégico:{' '}
                {d.plan === null ? (
                  'ninguno'
                ) : d.plan === 'oculto' ? (
                  <Hidden what="espía o léelo en Guerra" />
                ) : (
                  <span>
                    {d.plan.sign} <b>{d.plan.name}</b>: {d.plan.text} (hasta el turno {d.plan.until})
                  </span>
                )}
              </div>
              <div className="max-h-40 space-y-0.5 overflow-y-auto">
                {d.log.map((l, i) => (
                  <div key={i} className="text-[11px] text-slate-300">
                    <span className="text-slate-500">T{l.turn}</span> {l.text}
                  </div>
                ))}
                {!d.log.length && <div className="text-slate-500">Nada visible de sus decisiones.</div>}
              </div>
            </Box>
            {/* tesoro */}
            <Box title="💰 Tesoro y economía" hint={vis}>
              <div>Tesoro: {d.res ? bagText(Object.fromEntries(Object.entries(d.res).map(([k, v]) => [k, Math.round(v ?? 0)]))) : <Hidden />}</div>
              <div>
                Ingresos ≈ {(Math.round(d.inc / 500) * 500).toLocaleString('es-ES')} · mantenimiento ≈ {(Math.round(d.upkeep / 500) * 500).toLocaleString('es-ES')} por turno
              </div>
              <div>
                🏗 Astilleros:{' '}
                {d.yards.map((y, i) => (
                  <span key={y.id}>
                    {i > 0 && ', '}
                    <Sys id={y.id} name={y.name} /> (nv {y.lvl})
                  </span>
                ))}
              </div>
              <div>
                📦 Esperando convoy:{' '}
                {d.stock === null ? (
                  <Hidden />
                ) : d.stock.length ? (
                  <>
                    {d.stock.slice(0, 8).map((x, i) => (
                      <span key={x.id}>
                        {i > 0 && ', '}
                        <Sys id={x.id} name={x.name} /> ({x.v.toLocaleString('es-ES')})
                      </span>
                    ))}
                    {d.stock.length > 8 && (
                      <span className="text-slate-400">
                        {' '}
                        y {d.stock.length - 8} sistemas más (
                        {d.stock
                          .slice(8)
                          .reduce((a, x) => a + x.v, 0)
                          .toLocaleString('es-ES')}
                        )
                      </span>
                    )}
                  </>
                ) : (
                  'nada'
                )}
              </div>
            </Box>
            {/* gobierno */}
            <Box title="🏛 Gobierno" hint={vis}>
              <div>
                {d.law.sign} Ley: <b>«{d.law.name}»</b> <span className="text-slate-400">({d.law.text})</span>
              </div>
              <div>
                Lealtad media {d.gov.avg ?? '?'} · {d.gov.shaky} díscolos · {d.gov.rebels.length} sublevados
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
                      {x.rebel !== null ? `🔥 ${x.rebel} t · ` : ''}lealtad {x.loyalty} · ▮{x.garrison}
                    </span>
                  </div>
                ))}
                {!d.govs.length && <div className="text-slate-500">No ves ninguno de sus sistemas.</div>}
              </div>
            </Box>
            {/* ciencia */}
            <Box title="🔬 Ciencia">
              <div>Nivel tecnológico {d.tech}</div>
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
                  Investigando «{d.tec.prog.name}» ({d.tec.prog.left} turnos)
                </div>
              )}
              {!d.docs.length && !d.tec.done.length && !d.tec.prog && <div className="text-slate-500">Sin doctrinas ni proyectos todavía.</div>}
            </Box>
            {/* sombras */}
            <Box title="🗡 Sombras">
              <div>Agentes: {d.spy.spies ? d.spy.spies.length ? d.spy.spies.map((x) => `${x.name} (${x.rank}${x.busy ? ', en misión' : ''})`).join(' · ') : 'ninguno' : <Hidden />}</div>
              <div>Capturados por tu contraespionaje: {d.spy.caught}</div>
              {d.spy.ops.map((o, i) => (
                <div key={i} className="text-[11px] text-red-300/90">
                  <span className="text-slate-500">T{o.turn}</span> {o.text}
                </div>
              ))}
              {!d.spy.ops.length && <div className="text-[11px] text-slate-500">No le conoces ninguna operación contra ti.</div>}
            </Box>
            {/* diplomacia */}
            <Box title="🤝 Diplomacia entre imperios">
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
                    <Hidden what="los pactos son secretos" />
                  )}
                  {x.rt && <span className="text-slate-500"> desde el turno {x.since}</span>}
                </div>
              ))}
            </Box>
          </div>
          {/* ejército */}
          <Box title="⚔ Ejército" hint={vis}>
            <div className="grid gap-2 md:grid-cols-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Flotas</div>
                {d.fleets.map((p) => (
                  <div key={p.id} className="text-[11px]">
                    {p.civil ? (p.civil === 'colonia' ? '🚩' : '📦') : p.leg ? '🪖' : '⚓'} {p.desc}
                    {!p.civil && <span className="text-slate-400"> (fuerza {p.str})</span>} en <Sys id={p.at} name={p.atName} />
                    {p.dest && <span className="text-amber-200"> → {p.dest}</span>}
                    {p.leg && <span className="text-red-300"> · escolta una legión</span>}
                  </div>
                ))}
                {!d.fleets.length && <div className="text-slate-500">No ves ninguna.</div>}
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Legiones {d.legionsTotal !== null ? `(${d.legionsTotal}/${d.legionCap} · mantenimiento ${d.legionUpkeep})` : `(plazas: ${d.legionCap})`}
                </div>
                {d.legions.map((l) => (
                  <div key={l.id} className="text-[11px]">
                    🪖 <b>{l.name}</b> (poder {l.pow}) {l.targetName ? <span className="text-red-300">en marcha hacia {l.targetName}</span> : 'acuartelada'} · en <Sys id={l.at} name={l.atName} />
                  </div>
                ))}
                {!d.legions.length && <div className="text-slate-500">No ves ninguna.</div>}
                <div className="mt-1 text-[11px]">Guarnición total: {d.garrison ?? <Hidden />}</div>
              </div>
            </div>
          </Box>
        </div>
      </div>
    </div>
  );
}
