// 🔮 Panel del Empíreo: árbol de la Anarquía, revelaciones (tecnologías únicas de DeepSeek), hallazgos con sus dilemas,
// Dioses Menores y el avance tecnológico enemigo.
import { useState } from 'react';
import {
  BRANCHES,
  choose,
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
  TECHS,
  UEFFECT,
  type Branch,
  type Option,
} from './galaxia/empireo';
import { galaxy, galaxySnapshot, GRES_INFO, type GRes, type GState } from './galaxia/estado';
import { grantShip, SHIPS } from './galaxia/flotas';
import { PHENOMENA } from './galaxia/gen';

type Tab = 'arbol' | 'revelaciones' | 'hallazgos' | 'dioses';
const TABS: { id: Tab; label: string }[] = [
  { id: 'arbol', label: '🌳 Árbol de la Anarquía' },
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(Object.keys(BRANCHES) as Branch[]).map((br) => (
                <div key={br} className="rounded-lg border border-white/10 bg-white/[0.03] p-2">
                  <div className="mb-2 font-display text-[13px] font-bold uppercase tracking-wider" style={{ color: BRANCHES[br].color }}>
                    {BRANCHES[br].sign} {BRANCHES[br].name}
                  </div>
                  {TECHS.filter((t) => t.branch === br).map((t) => {
                    const own = e.techs.includes(t.id);
                    const why = researchBlock(g, t.id);
                    const cur = e.goal === t.id;
                    return (
                      <div key={t.id} className={`mb-2 rounded border p-1.5 ${own ? 'border-emerald-500/50 bg-emerald-950/30' : 'border-white/10'}`}>
                        <div className="flex items-center gap-1 font-bold">
                          <span className="text-slate-500">{'I'.repeat(t.tier).replace('IIII', 'IV')}</span>
                          <span className={own ? 'text-emerald-200' : ''}>{t.name}</span>
                        </div>
                        <div className="text-[11px] text-slate-400">{t.text}</div>
                        {own ? (
                          <div className="text-[11px] text-emerald-300">✓ investigada</div>
                        ) : cur ? (
                          <div className="text-[11px] text-fuchsia-300">
                            ⏳ en curso · {e.prog ?? 0}/{techCost(t, g)} pts
                          </div>
                        ) : (
                          <button
                            disabled={!!why}
                            title={why ?? ''}
                            onClick={() => (setMsg(research(t.id) ?? `🔮 ${t.name}: en curso.${e.goal && e.goal !== t.id ? '' : ''}`), refresh())}
                            className="mt-1 rounded border border-violet-500/50 px-2 py-0.5 text-[11px] text-violet-200 hover:bg-violet-900/40 disabled:opacity-35"
                          >
                            {e.goal ? 'Cambiar a esta' : 'Investigar'} · {techCost(t, g)} pts
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}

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
