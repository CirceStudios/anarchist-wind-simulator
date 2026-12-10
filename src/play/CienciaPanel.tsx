// 🔬 Programa científico de una flota con naves científicas: qué puede hacer, qué está haciendo y las expediciones.
import { useEffect, useMemo, useState } from 'react';
import { L } from '../i18n';
import { galaxy, galaxySnapshot, gstate, type GState } from './galaxia/estado';
import { etaTurns, fleetById, moveFleet, moveLeft, moveNow, pathFor, type Fleet } from './galaxia/flotas';
import { mega, sciBusyHere, sciGoalAt, toggleAuto } from './galaxia/megaproyectos';
import { chooseExp, EXP, ex, expBlock, expOf, optionText, riquezaOf, writeExp } from './galaxia/expediciones';
import { knownSite, lg, sciScan, startTask, taskBlock } from './galaxia/logistica';
import { isSurveyed } from './galaxia/economia';

/** Sistemas explorados sin prospectar más cerca de la flota (para mandarla a sondear). */
function nearUnsurveyed(g: GState, f: Fleet, n = 3): { id: string; t: number }[] {
  const out: { id: string; t: number }[] = [];
  for (const id of g.explored) {
    if (id === f.at || isSurveyed(g, id)) continue;
    const p = pathFor(g, f, id);
    if (!p) continue;
    out.push({ id, t: etaTurns(g, f, p, moveLeft(g, f)) });
  }
  return out.sort((a, b) => a.t - b.t).slice(0, n);
}

export function CienciaPanel({ g, f, onChange, onMoved }: { g: GState; f: Fleet; onChange: () => void; onMoved?: (notes: string[]) => void }) {
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState(false);
  const sci = f.ships.cientifica ?? 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const near = useMemo(() => (sci && !f.prog && !f.path.length ? nearUnsurveyed(g, f) : []), [g, f, f.at, f.prog, f.path.length, sci, g.turn, f.mv?.b]);
  if (!sci) return null;
  const gal = galaxy(g);
  const auto = mega(g).auto.includes(f.id);
  const k = expOf(g, f.at);
  const ready = ex(g).ready[f.at] === f.id || !!ex(g).open[f.at];
  const site = knownSite(g, f.at);
  const task = lg(g).tasks.find((t) => t.sys === f.at);
  const scan = lg(g).scan?.[f.at];
  const busy = sciBusyHere(g, f);
  const dest = f.path.length ? gal.byId[f.path[f.path.length - 1]] : null;
  const goal = dest ? sciGoalAt(g, dest.id) : null;
  const goalTxt = goal ? { expedicion: L('expedición', 'expedition'), sitio: L('sitio por trabajar', 'site to work'), fenomeno: L('fenómeno disforme', 'Warp phenomenon'), sondeo: L('sondeo', 'survey') }[goal] : '';
  return (
    <div className="space-y-1.5 rounded-lg border border-violet-600/40 bg-violet-950/20 p-1.5 text-[12px]">
      <div className="flex items-center gap-2">
        <span className="text-[11px] uppercase tracking-wider text-violet-300">🔬 {L('Programa científico', 'Science programme')}</span>
        <button
          onClick={() => {
            setMsg(toggleAuto(f.id) ?? (mega(g).auto.includes(f.id) ? L('🛰 Va sola a donde hace falta.', '🛰 It goes wherever it is needed.') : L('La diriges tú.', 'You steer it.')));
            onChange();
          }}
          className={`ml-auto rounded border px-1.5 py-0.5 text-[11px] ${auto ? 'border-emerald-500/60 bg-emerald-900/40 text-emerald-100' : 'border-slate-500/50 text-slate-300'}`}
          title={L('En automático busca sola, por este orden: expediciones, ruinas y puntos por estudiar, fenómenos disformes y sistemas sin sondear. Solo por rutas que su escolta aguanta.', 'On automatic it seeks, in order: expeditions, ruins and points to study, Warp phenomena, and unsurveyed systems. Only along lanes its escort can handle.')}
        >
          🛰 {L('Automático', 'Automatic')} {auto ? 'ON' : 'OFF'}
        </button>
      </div>
      {/* qué está haciendo */}
      <div className="text-violet-100">
        {f.prog || dest
          ? `➤ ${L('Rumbo a', 'Heading to')} ${dest?.name ?? '…'}${goalTxt ? ` (${goalTxt})` : ''}`
          : busy
            ? `⏳ ${busy}${!isSurveyed(g, f.at) && scan !== undefined ? ` · ${scan}/${sciScan(g)}` : ''}${task ? ` · ${task.left} t` : ''}`
            : auto
              ? L('🛰 Sin objetivos a su alcance: amplía tu red o dale escolta para rutas más peligrosas.', '🛰 No targets in reach: expand your network or give it an escort for more dangerous lanes.')
              : L('Parada, a tus órdenes.', 'Idle, awaiting orders.')}
      </div>
      {/* 🔬 sondeo: aquí mismo, o ir al sistema sin prospectar más cercano */}
      {!f.prog && !f.path.length && !isSurveyed(g, f.at) && (
        <div className="rounded border border-violet-500/40 bg-violet-950/30 px-2 py-1 text-violet-100">
          🔬 {L(`Sondeando ${gal.byId[f.at].name}: ${scan ?? 0}/${sciScan(g)}`, `Surveying ${gal.byId[f.at].name}: ${scan ?? 0}/${sciScan(g)}`)}
          <span className="text-[10px] text-violet-300/80">
            {' '}
            · {((t) => (t <= 1 ? L('termina al acabar este turno', 'finishes at the end of this turn') : L(`termina en ${t} turnos`, `finishes in ${t} turns`)))(Math.ceil((sciScan(g) - (scan ?? 0)) / Math.max(1, sci)))}. {L('Si se mueve antes, el sondeo se pierde.', 'If it moves first, the survey is lost.')}
          </span>
        </div>
      )}
      {!auto && near.length > 0 && isSurveyed(g, f.at) && (
        <div className="space-y-0.5">
          <div className="text-[10px] uppercase tracking-wider text-violet-300/80">{L('Ir a sondear (sin sondas)', 'Go survey (no probes)')}</div>
          <div className="flex flex-wrap gap-1">
            {near.map(({ id, t }) => (
              <button
                key={id}
                onClick={() => {
                  const err = moveFleet(f.id, id);
                  if (err) return setMsg(`⚠ ${err}`);
                  const r = moveNow(f.id);
                  const f2 = fleetById(g, f.id);
                  const txt =
                    f2 && f2.at === id
                      ? L(`🔬 Llega a ${gal.byId[id].name} y empieza a sondear: ${sciScan(g)} turno${sciScan(g) > 1 ? 's' : ''} parada allí.`, `🔬 Arrives at ${gal.byId[id].name} and starts surveying: ${sciScan(g)} turn${sciScan(g) > 1 ? 's' : ''} stationed there.`)
                      : [L(`🔬 Rumbo a ${gal.byId[id].name} para sondearlo.`, `🔬 Heading to ${gal.byId[id].name} to survey it.`), r.err ?? ''].filter(Boolean).join(' ');
                  setMsg(txt);
                  if (onMoved) onMoved([txt, ...r.notes]);
                  else onChange();
                }}
                className="rounded border border-violet-500/50 px-1.5 py-0.5 text-[11px] text-violet-100 hover:bg-violet-900/40"
                title={L('Pone rumbo y se desplaza ya; al llegar se queda sondeando.', 'Sets course and moves now; on arrival it stays to survey.')}
              >
                🔬 {gal.byId[id].name} <span className="text-violet-300/70">· {t <= 1 ? L('este turno', 'this turn') : `${t} t`}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {/* sitio descubierto aquí */}
      {site && !site.done && !task && (
        <button
          disabled={!!taskBlock(g, f.at)}
          onClick={() => (setMsg(startTask(f.at) ?? L('La expedición se pone a trabajar.', 'The expedition gets to work.')), onChange())}
          className="w-full rounded border border-violet-500/50 px-2 py-1 text-left text-violet-100 hover:bg-violet-900/40 disabled:opacity-40"
        >
          ⛏ {site.kind === 'ruinas' ? L('Excavar las ruinas', 'Excavate the ruins') : L('Estudiar el punto de disformidad', 'Study the Warp point')}
        </button>
      )}
      {/* expedición especial */}
      {k && !ex(g).done[f.at] && (
        <button
          disabled={!ready}
          onClick={() => setOpen(true)}
          className="w-full rounded border border-amber-500/60 bg-amber-950/30 px-2 py-1 text-left font-bold text-amber-100 hover:bg-amber-900/40 disabled:opacity-50"
        >
          ✦ {L('Expedición', 'Expedition')}: {EXP[k].sign} {EXP[k].name}
          <div className="text-[10px] font-normal text-amber-200/80">{ready ? L('Lista: pulsa para emprenderla.', 'Ready: click to undertake it.') : (expBlock(g, f, f.at) ?? L('Se abre al acabar el turno con la nave aquí.', 'Opens at turn end with the ship here.'))}</div>
        </button>
      )}
      {/* lo que sabe hacer (para que no sea un jarrón) */}
      <details className="text-[11px] text-slate-400">
        <summary className="cursor-pointer text-violet-300/80">{L('¿Qué hace una nave científica?', 'What does a science vessel do?')}</summary>
        <ul className="ml-4 list-disc space-y-0.5">
          <li>{L(`Sondea el sistema donde está (${sciScan(g)} turnos): recursos y qué se puede construir.`, `Surveys the system it is in (${sciScan(g)} turns): resources and build options.`)}</li>
          <li>{L('Excava ruinas y estudia puntos de disformidad descubiertos (botín, conocimiento, puestos avanzados).', 'Excavates ruins and studies discovered Warp points (loot, lore, advanced posts).')}</li>
          <li>{L('Estudia fenómenos disformes: hallazgos con dilemas en el Empíreo.', 'Studies Warp phenomena: discoveries with dilemmas in the Empyrean.')}</li>
          <li>{L('Emprende expediciones ✦ en sistemas especiales (pecios, bóvedas, faros…): riesgo y recompensa distintos cada vez.', 'Undertakes ✦ expeditions at special systems (hulks, vaults, beacons…): different risk and reward each time.')}</li>
          <li>{L('Lanza sondas desde donde esté y amplía tu visión.', 'Launches probes from wherever it is and extends your vision.')}</li>
        </ul>
      </details>
      {msg && <div className="text-[11px] text-violet-200">{msg}</div>}
      {open && <ExpedicionModal sys={f.at} onClose={() => (setOpen(false), onChange())} />}
    </div>
  );
}

function ExpedicionModal({ sys, onClose }: { sys: string; onClose: () => void }) {
  const g = gstate();
  const [, bump] = useState(0);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<string[] | null>(null);
  useEffect(() => {
    const g0 = gstate();
    if (!g0 || ex(g0).open[sys]) return;
    setBusy(true);
    void writeExp(sys, galaxySnapshot()).then(() => (setBusy(false), bump((x) => x + 1)));
  }, [sys]);
  if (!g) return null;
  const k = expOf(g, sys);
  const m = ex(g).open[sys];
  if (!k) return null;
  const rq = riquezaOf(g, sys);
  return (
    <div className="fixed inset-0 z-[175] flex items-center justify-center bg-black/75 p-4" onClick={onClose}>
      <div className="w-full max-w-xl space-y-3 rounded-xl border border-amber-700/60 bg-[#0b0506] p-4 text-[13px] text-slate-200 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <span className="font-display text-lg font-bold uppercase text-amber-300">
            ✦ {m?.title ?? `${EXP[k].sign} ${EXP[k].name}`}
          </span>
          <button onClick={onClose} className="ml-auto text-slate-400 hover:text-white">
            ✕
          </button>
        </div>
        <div className="text-[11px] text-slate-500">
          {galaxy(g).byId[sys].name} · {EXP[k].name} · {L('riqueza', 'richness')} {rq === 'legendaria' ? L('legendaria', 'legendary') : rq === 'notable' ? L('notable', 'notable') : L('modesta', 'modest')}
        </div>
        {res ? (
          <>
            {res.map((t, i) => (
              <div key={i} className={i ? 'text-amber-200' : 'text-slate-100'}>
                {t}
              </div>
            ))}
            <button onClick={onClose} className="rounded border border-amber-600/50 px-3 py-1.5 text-amber-100 hover:bg-amber-900/30">
              {L('Cerrar', 'Close')}
            </button>
          </>
        ) : !m || busy ? (
          <div className="italic text-slate-400">{L('La tripulación se adentra… (DeepSeek escribe la expedición)', 'The crew ventures in… (DeepSeek is writing the expedition)')}</div>
        ) : (
          <>
            <div className="whitespace-pre-line text-slate-100">{m.text}</div>
            <div className="space-y-2">
              {m.options.map((o, i) => (
                <button key={i} onClick={() => setRes(chooseExp(sys, i))} className="w-full rounded border border-amber-600/40 bg-amber-950/20 px-3 py-2 text-left hover:bg-amber-900/40">
                  <div className="font-bold text-amber-100">{o.label}</div>
                  <div className="text-[11px] text-emerald-200">✓ {optionText(o) || L('sin recompensa material', 'no material reward')}</div>
                  <div className="text-[11px] text-red-300">
                    ⚠ {L('riesgo', 'risk')} {Math.round(o.risk * 100)} %{o.failLoseSci ? L(' · puede perderse la nave científica', ' · the science vessel may be lost') : ''}
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
