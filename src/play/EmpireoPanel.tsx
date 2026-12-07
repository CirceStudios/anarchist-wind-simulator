// 🔮 Panel del Empíreo: árbol de la Anarquía, revelaciones (tecnologías únicas de DeepSeek), hallazgos con sus dilemas,
// Dioses Menores y el avance tecnológico enemigo.
import { useState } from 'react';
import {
  choose,
  equip,
  equipBlock,
  forge,
  forgeBlock,
  emp,
  investigate,
  MAX_UNIQUE,
  MINOR_GODS,
  pendingRevelations,
  research,
  researchBlock,
  researchNow,
  techCost,
  researchSources,
  reveal,
  REVELATIONS,
  UEFFECT,
  type Option,
} from './galaxia/empireo';
import {
  allTechs,
  availablePolicies,
  CONDICIONES,
  efText,
  equipable,
  forgeCost,
  isEquipped,
  policiesAt,
  policyActive,
  POLICY_DELAY,
  RAMAS,
  STAT_IDS,
  STATS,
  statPct,
  synText,
  tec,
  techDef,
  TIER_CAP,
  TIER_SUM,
  USO_TIPOS,
  type Rama,
  type TechDef,
} from './galaxia/tecnologia';
import { bagText, mineSys } from './galaxia/estado';
import * as sfx from './sfx';
import { speak } from './voice';
import { galaxy, galaxySnapshot, GRES_INFO, type GRes, type GState } from './galaxia/estado';
import { grantShip, SHIPS } from './galaxia/flotas';
import { PHENOMENA } from './galaxia/gen';

type Tab = 'arbol' | 'usos' | 'fragua' | 'revelaciones' | 'hallazgos' | 'dioses';
const TABS: { id: Tab; label: string }[] = [
  { id: 'arbol', label: '🌳 Árbol de la Anarquía' },
  { id: 'usos', label: '🔧 Arsenal y leyes' },
  { id: 'fragua', label: '⚒ Fragua' },
  { id: 'revelaciones', label: '✨ Revelaciones' },
  { id: 'hallazgos', label: '🔭 Hallazgos' },
  { id: 'dioses', label: '👁 Dioses y enemigos' },
];

const sgn = (v: number) => (v > 0 ? `+${v}` : `${v}`);
export function optText(o: Option, god?: string): string {
  return [
    ...Object.entries(o.res ?? {})
      .filter(([, v]) => v)
      .map(([k, v]) => `${sgn(v ?? 0)} ${GRES_INFO[k as GRes].sign}`),
    o.research ? `${sgn(o.research)} 🔮` : '',
    o.threat ? `${sgn(o.threat)} Amenaza` : '',
    o.labor ? `${sgn(o.labor)} 👥` : '',
    god && o.favor ? `${sgn(o.favor)} favor` : '',
    o.ship ? `+1 ${SHIPS[o.ship].name.toLowerCase()}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export default function EmpireoPanel({ g, onClose, onNotes }: { g: GState; onClose: () => void; onNotes: (n: string[]) => void }) {
  const e = emp(g);
  const gal = galaxy(g);
  const [tab, setTab] = useState<Tab>(pendingRevelations(g) > 0 ? 'revelaciones' : e.findings.some((f) => !f.done) ? 'hallazgos' : 'arbol');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [, bump] = useState(0);
  const src = researchSources(g);
  const next = REVELATIONS[e.revelations];
  const pend = pendingRevelations(g);
  const open = e.findings.filter((f) => !f.done).length;
  const refresh = () => bump((x) => x + 1);

  const doReveal = async () => {
    setBusy('reveal');
    setMsg('El Empíreo se agita… (DeepSeek)');
    const u = await reveal(galaxySnapshot());
    setBusy(null);
    setMsg(typeof u === 'string' ? u : `✨ ${u.name}: ${UEFFECT[u.effect].text(u.value)}.`);
    refresh();
  };
  const doInvestigate = async (id: string) => {
    setBusy(id);
    setMsg('La tripulación se adentra en el fenómeno… (DeepSeek)');
    const err = await investigate(id, galaxySnapshot());
    setBusy(null);
    setMsg(err ?? '');
    refresh();
  };

  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/70 p-3" onClick={onClose}>
      <div className="flex max-h-[92vh] w-[min(1000px,100%)] flex-col rounded-xl border border-violet-500/40 bg-[#0D0607] text-slate-100 shadow-2xl" onClick={(ev) => ev.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-2">
          <div className="font-display text-lg font-bold uppercase tracking-widest text-violet-300">🔮 El Empíreo</div>
          <div className="text-[12px] text-slate-300">
            <b className="text-violet-200">{e.research}</b> de conocimiento · +{src.total}/turno
            <span className="text-slate-500">
              {' '}
              (laboratorios {src.labs} · naves científicas {src.ships})
            </span>
          </div>
          <button onClick={onClose} className="ml-auto rounded px-2 py-0.5 text-slate-400 hover:bg-white/10">
            ✕
          </button>
        </div>
        <div className="flex gap-1 border-b border-white/10 px-3 pt-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-t-md px-3 py-1 text-[12px] font-bold ${tab === t.id ? 'bg-violet-900/50 text-violet-100' : 'text-slate-400 hover:bg-white/5'}`}
            >
              {t.label}
              {t.id === 'revelaciones' && pend > 0 && <span className="ml-1 rounded bg-fuchsia-600 px-1 text-[10px] text-white">{pend}</span>}
              {t.id === 'hallazgos' && open > 0 && <span className="ml-1 rounded bg-amber-600 px-1 text-[10px] text-white">{open}</span>}
            </button>
          ))}
        </div>
        {msg && <div className="border-b border-white/10 bg-violet-950/40 px-4 py-1.5 text-[12px] text-violet-100">{msg}</div>}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 text-[12px]">
          {!src.total && tab === 'arbol' && (
            <div className="mb-3 rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300">
              Aún no generas conocimiento. Construye un <b>🔮 Laboratorio del Empíreo</b> sobre una anomalía de tus sistemas, o bota una <b>nave científica</b> en un astillero y mándala a un fenómeno
              disforme (grietas, vetas, ruinas, nebulosas, pecios): la primera vez que estudie cada uno hará un hallazgo.
            </div>
          )}

          {tab === 'arbol' &&
            (() => {
              const now = researchNow(g);
              return now ? (
                <div className="mb-3 rounded-lg border border-violet-500/40 bg-violet-950/30 p-2">
                  <div className="flex items-center gap-2 font-bold text-violet-100">
                    ⏳ En curso: {now.tech.name}
                    {now.minLeft > 0 && (
                      <span className="text-[11px] font-normal text-violet-300">
                        {' '}
                        · mínimo {now.minLeft} turno{now.minLeft > 1 ? 's' : ''} de desarrollo
                      </span>
                    )}
                    <span className="ml-auto font-mono text-[11px] text-violet-200">
                      {now.prog} / {now.cost} pts{now.eta ? ` · ~${now.eta} turno${now.eta > 1 ? 's' : ''}` : ' · sin conocimiento, no avanza'}
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded bg-black/60">
                    <div className="h-full bg-gradient-to-r from-violet-700 to-fuchsia-400" style={{ width: `${Math.min(100, (100 * now.prog) / now.cost)}%` }} />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    Cada turno se llena con lo que generan tus laboratorios y tus naves científicas. Cada tecnología nueva cuesta más que la anterior.
                  </div>
                </div>
              ) : (
                <div className="mb-3 rounded-lg border border-amber-500/50 bg-amber-950/30 p-2 text-amber-100">
                  ⚠ <b>No hay ninguna investigación en curso.</b> El conocimiento de este turno solo irá a la reserva (para descifrar y misiones). Elige una tecnología.
                </div>
              );
            })()}
          {tab === 'arbol' && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7" data-tour="arbol">
              {(Object.keys(RAMAS) as Rama[]).map((br) => (
                <div key={br} className="rounded-lg border border-white/10 bg-white/[0.03] p-2">
                  <div className="font-display text-[13px] font-bold uppercase tracking-wider" style={{ color: RAMAS[br].color }}>
                    {RAMAS[br].sign} {RAMAS[br].name}
                  </div>
                  <div className="mb-2 text-[10px] text-slate-500">{RAMAS[br].text}</div>
                  {allTechs(g)
                    .filter((t) => t.rama === br)
                    .sort((x, y) => x.tier - y.tier)
                    .map((t) => (
                      <TechCard key={t.id} g={g} t={t} onPick={() => (setMsg(research(t.id) ?? `🔮 ${t.name}: en curso.`), refresh())} />
                    ))}
                </div>
              ))}
            </div>
          )}

          {tab === 'usos' && <UsosTab g={g} setMsg={setMsg} refresh={refresh} />}
          {tab === 'fragua' && <FraguaTab g={g} setMsg={setMsg} refresh={refresh} onNotes={onNotes} />}

          {tab === 'revelaciones' && (
            <div className="space-y-3">
              <div className="text-slate-300">
                Cada hito de conocimiento acumulado abre el Empíreo y te revela una tecnología <b>única e irrepetible</b>, inventada para esta cruzada. Hay {MAX_UNIQUE} en total.
                <div className="mt-1 text-slate-400">
                  Acumulado: {e.total} 🔮{next ? ` · próxima revelación a los ${next}` : ' · el Empíreo ya no tiene más que decir'} · reveladas {e.unique.length}/{MAX_UNIQUE}
                </div>
                {next && (
                  <div className="mt-1 h-1.5 w-full max-w-md rounded bg-white/10">
                    <div
                      className="h-1.5 rounded bg-fuchsia-500"
                      style={{ width: `${Math.min(100, ((e.total - (REVELATIONS[e.revelations - 1] ?? 0)) / (next - (REVELATIONS[e.revelations - 1] ?? 0))) * 100)}%` }}
                    />
                  </div>
                )}
              </div>
              {pend > 0 && (
                <button
                  disabled={!!busy}
                  onClick={doReveal}
                  className="rounded-lg border border-fuchsia-500/60 bg-fuchsia-950/50 px-4 py-2 font-display font-bold uppercase tracking-wider text-fuchsia-200 hover:bg-fuchsia-900/50 disabled:opacity-50"
                >
                  {busy === 'reveal' ? '… el Empíreo habla …' : `✨ Escuchar al Empíreo (${pend})`}
                </button>
              )}
              {e.unique.map((u, i) => (
                <div key={i} className="rounded-lg border border-fuchsia-500/40 bg-fuchsia-950/20 p-3">
                  <div className="font-display text-[14px] font-bold text-fuchsia-200">✨ {u.name}</div>
                  <div className="mt-1 italic text-slate-300">{u.text}</div>
                  <div className="mt-1 text-emerald-300">
                    {UEFFECT[u.effect].text(u.value)} <span className="text-slate-500">· revelada en el turno {u.turn}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'hallazgos' && (
            <div className="space-y-3">
              {!e.findings.length && <div className="text-slate-400">Ningún hallazgo todavía. Lleva una nave científica a un fenómeno disforme que no hayas estudiado.</div>}
              {[...e.findings].reverse().map((f) => {
                const god = MINOR_GODS.find((x) => x.id === f.god);
                return (
                  <div key={f.id} className={`rounded-lg border p-3 ${f.done ? 'border-white/10 opacity-70' : 'border-amber-500/40 bg-amber-950/10'}`}>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                      <span style={{ color: PHENOMENA[f.phen].color }}>● {PHENOMENA[f.phen].name}</span> en {gal.byId[f.sys].name} · turno {f.turn}
                      {god && f.mission && <span style={{ color: god.color }}>· 👁 {god.name}</span>}
                    </div>
                    {!f.mission ? (
                      <div className="mt-1">
                        <div className="text-slate-300">{god ? 'Los sensores registran algo que devuelve la mirada.' : 'Los sensores registran algo que no debería estar ahí.'}</div>
                        <button
                          disabled={!!busy}
                          onClick={() => doInvestigate(f.id)}
                          className="mt-1 rounded border border-amber-500/50 px-2 py-0.5 text-amber-200 hover:bg-amber-900/30 disabled:opacity-50"
                        >
                          {busy === f.id ? '… investigando …' : '🔭 Investigar'}
                        </button>
                      </div>
                    ) : (
                      <div className="mt-1">
                        <div className="font-display text-[14px] font-bold text-amber-100">{f.mission.title}</div>
                        <div className="mt-1 whitespace-pre-line text-slate-300">{f.mission.text}</div>
                        {f.done ? (
                          <div className="mt-2 text-emerald-300">Elegiste: «{f.done}»</div>
                        ) : (
                          <div className="mt-2 space-y-1">
                            {f.mission.options.map((o, i) => (
                              <button
                                key={i}
                                onClick={() => {
                                  const n = choose(f.id, i, (sys, cls) => grantShip(g, sys, cls));
                                  setMsg(n.join(' · '));
                                  onNotes(n);
                                  refresh();
                                }}
                                className="block w-full rounded border border-white/15 px-2 py-1 text-left hover:bg-white/10"
                              >
                                <b className="text-amber-200">{o.label}</b>
                                <span className="ml-2 text-[11px] text-slate-400">{optText(o, f.god) || 'sin coste aparente'}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'dioses' && (
            <div className="space-y-4">
              <div>
                <div className="mb-1 font-display text-[13px] font-bold uppercase tracking-wider text-violet-300">Dioses Menores</div>
                <div className="mb-2 text-slate-400">
                  No son los cuatro grandes: son hambres más pequeñas que viven en los rincones del Empíreo. Se asoman en los hallazgos. Con 5 de favor, te bendicen; con −4, te maldicen.
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MINOR_GODS.map((d) => {
                    const met = d.id in e.gods || e.findings.some((f) => f.god === d.id && f.mission);
                    const fav = e.gods[d.id] ?? 0;
                    return (
                      <div key={d.id} className="rounded border border-white/10 p-2">
                        <div className="font-bold" style={{ color: met ? d.color : '#64748b' }}>
                          {met ? d.name : '??? — aún no se ha asomado'}
                        </div>
                        {met && (
                          <>
                            <div className="text-[11px] text-slate-400">
                              Señor de {d.domain}. Quiere {d.wants}.
                            </div>
                            <div className="mt-1 flex items-center gap-1 text-[11px]">
                              favor
                              {Array.from({ length: 9 }, (_, i) => i - 4).map((v) => (
                                <span
                                  key={v}
                                  className="inline-block h-2 w-3 rounded-sm"
                                  style={{ background: v === 0 ? '#473031' : (v < 0 ? fav <= v : fav >= v) ? (v < 0 ? '#ef4444' : d.color) : '#2F1D1F' }}
                                />
                              ))}
                              <span className="ml-1 font-mono">{sgn(fav)}</span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
              <div>
                <div className="mb-1 font-display text-[13px] font-bold uppercase tracking-wider text-red-300">Tus enemigos también investigan</div>
                <div className="mb-2 text-slate-400">Cada 40 turnos suben de nivel tecnológico (el Imperio, el doble si tu Amenaza pasa de 20). Cada nivel da un +10 % de casco a sus naves.</div>
                <div className="flex gap-4">
                  {(
                    [
                      ['imperio', 'Imperio', '#E2B865'],
                      ['tau', "T'au", '#38bdf8'],
                      ['orkos', 'Orkos', '#65a30d'],
                    ] as const
                  ).map(([k, n, c]) => (
                    <div key={k} className="rounded border border-white/10 px-3 py-1">
                      <span style={{ color: c }}>{n}</span> <b className="font-mono">nv {e.foe[k]}</b>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
/** Ficha de una tecnología con todos los campos de la plantilla. */
function TechCard({ g, t, onPick }: { g: GState; t: TechDef; onPick: () => void }) {
  const e = emp(g);
  const own = e.techs.includes(t.id);
  const cur = e.goal === t.id;
  const why = researchBlock(g, t.id);
  const [open, setOpen] = useState(false);
  return (
    <div className={`mb-1.5 rounded border p-1.5 text-[11px] ${own ? 'border-emerald-500/50 bg-emerald-950/30' : cur ? 'border-fuchsia-500/60 bg-fuchsia-950/20' : 'border-white/10'}`}>
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-1 text-left text-[12px] font-bold">
        <span className="text-slate-500">{ROMAN[t.tier]}</span>
        <span className={own ? 'text-emerald-200' : ''}>{t.name}</span>
        {t.origen !== 'base' && <span title={t.origen === 'deepseek' ? 'Forjada por DeepSeek' : 'Forja local'}>✨</span>}
        <span className="ml-auto text-[10px] text-slate-500">{open ? '▴' : '▾'}</span>
      </button>
      {t.narr.lema && <div className="italic text-slate-500">«{t.narr.lema}»</div>}
      <div className="text-slate-300">{t.text}</div>
      {open && (
        <div className="mt-1 space-y-0.5 border-t border-white/10 pt-1 text-slate-400">
          {t.narr.descripcion && <div className="italic">{t.narr.descripcion}</div>}
          {t.prereq.length > 0 && <div>Requiere: {t.prereq.map((p) => (e.techs.includes(p) ? '✓ ' : '✗ ') + (techDef(p, g)?.name ?? p)).join(', ')}</div>}
          {t.sinergias.map((sy, i) => (
            <div key={i} className="text-sky-300">
              🔗 Sinergia: {synText(sy)}
            </div>
          ))}
          {t.usos
            .filter((u) => u.tipo !== 'regla')
            .map((u) => (
              <div key={u.id} className="text-amber-200">
                {USO_TIPOS[u.tipo]}: <b>{u.nombre}</b> — {u.texto} ({u.efectos.map(efText).join(', ')}){u.coste ? ` · equipar: ${bagText(u.coste)}` : ''}
              </div>
            ))}
          <div>
            Coste: {techCost(t, g)} 🔮{Object.keys(t.coste.recursos).length ? ` + ${bagText(t.coste.recursos)}` : ''} · mínimo {t.coste.turnos} turno{t.coste.turnos > 1 ? 's' : ''}
            {t.pilar ? ' · tronco original' : ''}
          </div>
        </div>
      )}
      {own ? (
        <div className="text-emerald-300">✓ investigada</div>
      ) : cur ? (
        <div className="text-fuchsia-300">
          ⏳ en curso · {e.prog ?? 0}/{techCost(t, g)} pts
        </div>
      ) : (
        <button disabled={!!why} title={why ?? ''} onClick={onPick} className="mt-1 rounded border border-violet-500/50 px-2 py-0.5 text-violet-200 hover:bg-violet-900/40 disabled:opacity-35">
          {e.goal ? 'Cambiar a esta' : 'Investigar'} · {techCost(t, g)} 🔮{Object.keys(t.coste.recursos).length ? ` + ${bagText(t.coste.recursos)}` : ''}
        </button>
      )}
    </div>
  );
}

/** Lo investigado, en uso: estadísticas activas, mejoras y armas para equipar, y políticas por sector. */
function UsosTab({ g, setMsg, refresh }: { g: GState; setMsg: (m: string) => void; refresh: () => void }) {
  const eq = equipable(g);
  const pols = availablePolicies(g);
  return (
    <div className="space-y-3 text-[12px]">
      <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2">
        <div className="mb-1 font-bold text-slate-200">📈 Bonos activos (tecnologías, equipo y políticas)</div>
        <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-4">
          {STAT_IDS.map((k) => {
            const v = statPct(g, k);
            return (
              <div key={k} className={v ? 'text-emerald-300' : 'text-slate-600'} title={STATS[k].text}>
                {STATS[k].name}: {v > 0 ? '+' : ''}
                {Math.round(v * 10) / 10} %{STATS[k].less && v ? ' (más barato)' : ''}
              </div>
            );
          })}
        </div>
        <div className="mt-1 text-[10px] text-slate-500">
          Las estadísticas de sector (extracción, cosechas, industria, construcción, estabilidad) suman además las políticas de cada sector. Las sinergias se aplican encima, como mucho ×1,25.
        </div>
      </div>
      <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2" data-tour="arsenal">
        <div className="mb-1 font-bold text-slate-200">🔧 Mejoras de vehículos, herramientas de trabajo y armas nuevas</div>
        {!eq.length && <div className="text-slate-500">Aún nada. Investiga, por ejemplo, Fractura Térmica, Bodegas de Carga Reforzada o Forja de Cuchillas de Plasma.</div>}
        {eq.map((u) => {
          const on = isEquipped(g, u.id);
          const why = equipBlock(g, u.id);
          return (
            <div key={u.id} className="mb-1 flex items-center gap-2 rounded border border-white/10 p-1.5">
              <div className="flex-1">
                <b className={on ? 'text-emerald-200' : 'text-amber-100'}>
                  {USO_TIPOS[u.tipo]} · {u.nombre}
                </b>
                <div className="text-[11px] text-slate-400">
                  {u.texto} ({u.efectos.map(efText).join(', ')})
                </div>
              </div>
              {on ? (
                <span className="text-[11px] text-emerald-300">✓ equipada</span>
              ) : (
                <button
                  disabled={!!why}
                  title={why ?? ''}
                  onClick={() => {
                    const r = equip(u.id);
                    sfx.click(r ? 'deny' : 'build');
                    setMsg(r ?? `🔧 ${u.nombre}: equipada en todo el imperio.`);
                    refresh();
                  }}
                  className="rounded border border-amber-500/50 px-2 py-0.5 text-[11px] text-amber-100 hover:bg-amber-900/40 disabled:opacity-35"
                >
                  Equipar · {bagText(u.coste ?? {})}
                </button>
              )}
            </div>
          );
        })}
      </div>
      <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2">
        <div className="mb-1 font-bold text-slate-200">⚖ Políticas de sector</div>
        {!pols.length && <div className="text-slate-500">Investiga la rama de Gobierno para desbloquear leyes que se asignan a cada sector.</div>}
        {pols.map((u) => {
          const where = mineSys(g).filter((s_) => policiesAt(g, s_.id).some((p) => p.id === u.id));
          return (
            <div key={u.id} className="mb-1 rounded border border-white/10 p-1.5">
              <b className="text-amber-100">{u.nombre}</b>
              <div className="text-[11px] text-slate-400">
                {u.texto} ({u.efectos.map(efText).join(', ')})
              </div>
              <div className="text-[11px] text-slate-300">
                {where.length
                  ? `Vigente en: ${where
                      .map(
                        (s_) =>
                          `${s_.name}${
                            policyActive(
                              g,
                              policiesAt(g, s_.id).find((p) => p.id === u.id)!,
                            )
                              ? ''
                              : ' (en asamblea)'
                          }`,
                      )
                      .join(', ')}`
                  : 'Sin asignar.'}{' '}
                <span className="text-slate-500">Se asigna en la ficha de cada sector (la capital tiene 2 ranuras y cada colonia 1); tarda {POLICY_DELAY} turnos en surtir efecto.</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const INTENTS = ['mejora estadística', 'política de sector', 'mejora de vehículo o herramienta', 'arma nueva'];
/** La Fragua: DeepSeek rellena la plantilla canónica y el validador la acota antes de que entre en el árbol. */
function FraguaTab({ g, setMsg, refresh, onNotes }: { g: GState; setMsg: (m: string) => void; refresh: () => void; onNotes: (n: string[]) => void }) {
  const [rama, setRama] = useState<Rama>('logistica');
  const [tier, setTier] = useState(1);
  const [intent, setIntent] = useState(INTENTS[0]);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ def: TechDef; fixes: string[]; local: boolean } | null>(null);
  const why = forgeBlock(g, tier);
  const forged = tec(g).custom;
  const go = async () => {
    setBusy(true);
    const r = await forge(rama, tier, intent);
    setBusy(false);
    if (typeof r === 'string') return (sfx.click('deny'), setMsg(r));
    sfx.click('build');
    setLast(r);
    onNotes([`⚒ La Fragua forja «${r.def.name}» (${RAMAS[rama].name}, tier ${tier}). Ya está en el árbol.`]);
    speak(`${r.def.name}. ${r.def.narr.lema} ${r.def.narr.descripcion}`, 'cogitador');
    refresh();
  };
  const sel = 'rounded border border-white/20 bg-black/60 px-1.5 py-0.5';
  return (
    <div className="space-y-3 text-[12px]" data-tour="fragua">
      <div className="text-slate-300">
        DeepSeek forja tecnologías nuevas rellenando la plantilla del Tratado. Antes de entrar en el árbol pasan por el validador: efectos de como mucho {TIER_CAP[tier]} % y {TIER_SUM[tier]} % en
        total en tier {tier}, prerrequisitos que existan y sin ciclos, estadísticas reales, sinergias de ×1,03 como mucho y al menos un efecto o desbloqueo útil. Si DeepSeek no responde, forja la
        fragua local.
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select value={rama} onChange={(ev) => setRama(ev.target.value as Rama)} className={sel}>
          {(Object.keys(RAMAS) as Rama[]).map((r) => (
            <option key={r} value={r}>
              {RAMAS[r].sign} {RAMAS[r].name}
            </option>
          ))}
        </select>
        <select value={tier} onChange={(ev) => setTier(Number(ev.target.value))} className={sel}>
          {[1, 2, 3, 4, 5].map((t) => (
            <option key={t} value={t}>
              Tier {ROMAN[t]}
            </option>
          ))}
        </select>
        <select value={intent} onChange={(ev) => setIntent(ev.target.value)} className={sel}>
          {INTENTS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <button disabled={!!why || busy} title={why ?? ''} onClick={go} className="rounded bg-orange-700 px-3 py-1 font-bold hover:bg-orange-600 disabled:opacity-35">
          {busy ? '⚒ La fragua ruge…' : `⚒ Encender la fragua (${bagText(forgeCost(tier))})`}
        </button>
      </div>
      {why && <div className="text-[11px] text-amber-300">{why}</div>}
      {last && (
        <div className="rounded-lg border border-orange-600/50 bg-orange-950/20 p-2">
          <div className="font-bold text-orange-200">
            ✨ {last.def.name} {last.local ? '(forja local)' : '(DeepSeek)'}
          </div>
          <TechCard g={g} t={last.def} onPick={() => (setMsg(research(last.def.id) ?? `🔮 ${last.def.name}: en curso.`), refresh())} />
          {last.fixes.length > 0 && (
            <div className="text-[11px] text-slate-400">
              <b>Auditoría del validador:</b>
              <ul className="ml-4 list-disc">
                {last.fixes.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {forged.length > 0 && (
        <div className="text-[11px] text-slate-400">
          Forjadas en esta cruzada ({forged.length}): {forged.map((t) => `${t.name} (${RAMAS[t.rama].sign} ${ROMAN[t.tier]})`).join(' · ')}. Condiciones posibles de sinergia:{' '}
          {Object.values(CONDICIONES).join(', ')}.
        </div>
      )}
    </div>
  );
}
