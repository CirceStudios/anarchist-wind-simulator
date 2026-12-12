import { useState } from 'react';
import { L } from '../i18n';
import { INST, levelCost } from './galaxia/economia';
import { bagText, galaxy, GRES_INFO, gstate, probeBlock, type GState } from './galaxia/estado';
import { iniciarPlan, opcionesGobierno, type OpcionGobierno } from './galaxia/gobierno';
import { beginBriefExecution, briefInFlight, buildingForecast, circeDossier, operationForecast, operationRoom, operationSystems, pendingOperation, recheckBriefOrder, reviewableOperation, updateCirceDossier, type DecisionRoom } from './galaxia/operacionesCirce';
import { ejecutarOrdenEnSala } from './galaxia/ordenesChat';
import { hush, speakLong } from './voice';
import { promisedProbe } from './galaxia/intercom';
import { captureOperation, operationProgress } from './galaxia/seguimientoCirce';
import SelloAnarquista from './SelloAnarquista';

export const decisionRoomName = (room: DecisionRoom) => ({
  gabinete: L('Gabinete de la Cogitadora', 'Cogitator’s Cabinet'),
  cuartel: L('Cuartel de la Legión', 'Legion Quarters'),
  asamblea: L('Sala de Asambleas', 'Assembly Hall'),
  embajadas: L('Sala de Embajadas', 'Embassy Hall'),
  inteligencia: L('Sala de Inteligencia', 'Intelligence Room'),
})[room];

export default function OperacionesCirce({ g, room, onRoom, onFocus, onClose }: {
  g: GState; room?: DecisionRoom; onRoom: (room: DecisionRoom) => void; onFocus: (id: string) => void; onClose: () => void;
}) {
  const [planning, setPlanning] = useState<number>();
  const [total, setTotal] = useState(1);
  const [, refresh] = useState(0);
  const dossier = circeDossier(g);
  const promise = !room || room === 'gabinete' ? promisedProbe(g) : undefined;
  if (!dossier && !promise) return null;
  const gal = galaxy(g);
  const entries = (dossier?.items ?? []).map((item, index) => ({ item, index })).filter(({ item }) => !room || operationRoom(item) === room);
  const history = (dossier?.history ?? []).filter((item) => item.tracking && (!room || operationRoom(item) === room));
  const pending = entries.map(({ item }) => item).filter(pendingOperation);
  const ready = pending.filter((item) => dossier && reviewableOperation(g, dossier, item));
  const direct = ready.filter((item) => item.kind === 'orden');
  const promiseName = promise && (gal.byId[promise.destination]?.name ?? promise.destination);
  const promiseStatus = !promise ? '' : promise.launched !== undefined
    ? L(`Cumplido: lanzamiento en la jornada ${promise.launched}.`, `Kept: launched on day ${promise.launched}.`)
    : g.turn > promise.until ? L('Venció sin lanzarse a tiempo.', 'Deadline missed: no launch in time.')
      : L('Pendiente. Se cumple al lanzar la sonda, no al completar el sondeo.', 'Pending. Launching the probe, not completing its survey, fulfills the promise.');
  const launchBlock = promise && promise.launched === undefined && g.turn <= promise.until ? probeBlock(g, promise.destination) : null;
  const launchWindow = promise && promise.launched === undefined && g.turn <= promise.until
    ? launchBlock || (g.turn === promise.until ? L('Última jornada para lanzarla.', 'Last day to launch.') : L('Se puede lanzar hoy.', 'Can launch today.'))
    : '';
  const summary = ready.length
    ? L(`Por confirmar: ${ready.length}. El mapa no cambia hasta que confirmes.`, `Awaiting approval: ${ready.length}. The map changes only when you confirm.`)
    : pending.length
      ? L('Los borradores de jornadas anteriores necesitan otra revisión.', 'Drafts from earlier days need a fresh review.')
      : L('No quedan órdenes por revisar en este parte.', 'No orders in this brief remain to be reviewed.');
  const readBrief = () => {
    const lines = [...entries.map(({ item }) => item), ...history].map((item) => {
      if (item.discarded) return null;
      const title = item.kind === 'orden' ? item.p.description : item.kind === 'fallo' ? item.msg
        : L(`Plan de producción: ${GRES_INFO[item.resource].name}.`, `Production plan: ${GRES_INFO[item.resource].name}.`);
      return [title, item.done, item.tracking ? operationProgress(g, item.tracking) : dossier && reviewableOperation(g, dossier, item) && operationForecast(g, item)].filter(Boolean).join(' ');
    });
    hush();
    speakLong([summary, ...lines.filter(Boolean), promiseName ? `${promiseName}. ${promiseStatus} ${launchWindow}` : ''].join('\n'), 'circe');
  };
  const processing = briefInFlight(g);
  const recheck = (index: number) => {
    if (!dossier || room) return;
    recheckBriefOrder(g, dossier, index);
    refresh((n) => n + 1);
  };
  const change = async (index: number | 'all', action: 'confirm' | 'discard', option?: OpcionGobierno) => {
    if (!dossier || !room || gstate() !== g || circeDossier(g) !== dossier) return;
    const release = beginBriefExecution(g);
    if (!release) return;
    refresh((n) => n + 1);
    const items = [...dossier.items];
    try {
      for (const [i, item] of dossier.items.entries()) {
        if (gstate() !== g || circeDossier(g) !== dossier) break;
        if (operationRoom(item) !== room || !pendingOperation(item) || (index !== 'all' && i !== index)) continue;
        if (action === 'confirm' && !reviewableOperation(g, dossier, item)) continue;
        if (action === 'discard') items[i] = { ...item, discarded: true };
        else if (item.kind === 'orden') {
          const track = captureOperation(g, item);
          const result = ejecutarOrdenEnSala(g, item.p);
          const done = typeof result === 'string' ? result : await result;
          items[i] = { ...item, done, tracking: track() };
        } else if (item.kind === 'plan' && option) {
          const track = captureOperation(g, item);
          const done = iniciarPlan(g, item.resource, option, total);
          items[i] = { ...item, done, tracking: track() };
        }
      }
    } finally {
      release();
      updateCirceDossier(g, dossier, items);
      setPlanning(undefined);
      refresh((n) => n + 1);
    }
  };
  const button = 'rounded border border-amber-900/35 px-2 py-1 hover:bg-amber-900/10 disabled:opacity-50';
  const confirmButton = 'rounded bg-amber-950 px-2 py-1 text-amber-50 hover:bg-amber-900 disabled:opacity-50';
  return (
    <aside aria-labelledby="circe-operations" className={`${room ? 'fixed bottom-2 right-2 top-24 z-[190]' : 'absolute bottom-2 left-12 top-2 z-[7]'} flex w-[min(360px,calc(100%-3.5rem))] flex-col overflow-hidden rounded-xl border border-amber-950/70 bg-[#f7e7be] bg-[url('/partes-papel-quemado.webp')] bg-[length:100%_100%] px-2 font-['Courier_New',monospace] text-sm text-stone-950 shadow-2xl`}>
      <SelloAnarquista paper />
      <header className="relative border-b border-amber-900/35 px-3 pt-5 pb-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 id="circe-operations" className="font-bold uppercase tracking-wider text-amber-950">🜏 {L('Parte de operaciones', 'Operations brief')}</h2>
            <p className="text-xs text-stone-700">{room ? decisionRoomName(room) : L('Directorio de salas', 'Room directory')} · {L(`jornada ${dossier?.turn ?? g.turn}`, `day ${dossier?.turn ?? g.turn}`)}</p>
          </div>
          <button className={button} aria-label={L('Cerrar el parte', 'Close the brief')} onClick={() => (hush(), onClose())}>✕</button>
        </div>
        <p className="mt-1 text-xs text-stone-800">{summary}</p>
        {processing && <p role="status" className="text-xs font-bold">{L('Orden en curso…', 'Order in progress…')}</p>}
        <button className={`${button} mt-2 text-xs`} onClick={readBrief}>🔊 {L('Escuchar el parte', 'Listen to the brief')}</button>
      </header>
      {promise && <div className="relative border-b border-amber-900/35 px-3 py-2 text-xs">
        <p className="font-bold text-amber-950">{L(`Promesa a la Dama: sonda a ${promiseName}`, `Promise to the Lady: probe to ${promiseName}`)}</p>
        <p>{L(`Plazo: hasta el cierre de la jornada ${promise.until}.`, `Deadline: by the end of day ${promise.until}.`)} {promiseStatus} {launchWindow}</p>
      </div>}
      <ol className="relative min-h-0 flex-1 space-y-2 overflow-y-auto p-2 pb-5">
        {entries.map(({ item, index: i }) => {
          const targets = operationSystems(g, item);
          const targetRoom = operationRoom(item);
          const current = !!dossier && reviewableOperation(g, dossier, item);
          const forecast = current && operationForecast(g, item);
          const options = item.kind === 'plan' && planning === i && current ? opcionesGobierno(g, item.resource).slice(0, 4) : null;
          return (
            <li key={i} className="space-y-2 rounded border border-amber-900/25 bg-amber-50/35 p-2">
              <p className="leading-snug"><b className="mr-2 text-amber-950">{i + 1}.</b>{item.kind === 'orden' ? item.p.description : item.kind === 'plan'
                ? L(`Plan de producción: ${GRES_INFO[item.resource].name}`, `Production plan: ${GRES_INFO[item.resource].name}`)
                : item.t || item.msg}</p>
              {item.kind === 'fallo' && <p className="text-xs text-red-950">{item.t ? item.msg : L('Por aclarar antes de emitir una orden.', 'Needs clarification before issuing an order.')}</p>}
              {item.discarded && <p className="text-xs text-stone-700">{L('Descartada.', 'Discarded.')}</p>}
              {!current && pendingOperation(item) && <p className="text-xs text-stone-700">{item.kind === 'plan'
                ? L('Vuelve a solicitar el plan para recalcular sus opciones.', 'Request the plan again to refresh its options.')
                : L('Pendiente de volver a revisar en el directorio.', 'Needs a fresh review in the directory.')}</p>}
              {item.done && <p role="status" className="border-l-2 border-amber-800 pl-2 text-xs">{L('Resultado:', 'Result:')} {item.done}</p>}
              {item.tracking && <p className="text-xs font-bold text-sky-950">{L('Seguimiento:', 'Progress:')} {operationProgress(g, item.tracking)}</p>}
              {forecast && <p className="text-xs leading-relaxed text-sky-950">{forecast}</p>}
              <div className="flex flex-wrap gap-1 text-xs">
                {targets.map((id) => <button key={id} onClick={() => onFocus(id)} className={button}>{L('Centrar:', 'Center:')} {gal.byId[id].name}</button>)}
                {!room && targetRoom && <button className={button} onClick={() => onRoom(targetRoom)}>{L('Ir a:', 'Go to:')} {decisionRoomName(targetRoom)}</button>}
                {!room && !item.done && !item.discarded && item.t && (item.kind === 'fallo' || item.kind === 'orden' && !current) && (
                  <button disabled={processing} className={button} onClick={() => recheck(i)}>{L('Revisar de nuevo', 'Review again')}</button>
                )}
                {room && pendingOperation(item) && <>
                  {current && item.kind === 'orden' && <button disabled={processing} className={confirmButton} onClick={() => void change(i, 'confirm')}>{L('Confirmar', 'Confirm')}</button>}
                  {current && item.kind === 'plan' && <button disabled={processing} className={button} onClick={() => (setPlanning(planning === i ? undefined : i), setTotal(1))}>{L('Elegir primera obra', 'Choose first project')}</button>}
                  <button disabled={processing} className={button} onClick={() => void change(i, 'discard')}>{L('Descartar', 'Discard')}</button>
                </>}
              </div>
              {options && <div className="space-y-2 border-t border-amber-900/25 pt-2 text-xs">
                {options.length ? <label className="flex items-center justify-between gap-2">{L('Máximo de obras', 'Maximum projects')}
                  <select value={total} onChange={(e) => setTotal(Number(e.target.value))} className="rounded border border-amber-900/35 bg-amber-50 p-1">
                    {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
                  </select>
                </label> : <p>{L('No hay obras viables para este plan.', 'No viable projects for this plan.')}</p>}
                {options.map((o) => <div key={`${o.sys}:${o.body}:${o.slot ?? 'new'}`} className="space-y-1">
                  <p>{INST[o.kind].name} · {gal.byId[o.sys].bodies.find((b) => b.id === o.body)?.name} · {gal.byId[o.sys].name}</p>
                  <p className="text-stone-700">{L('Coste:', 'Cost:')} {bagText(levelCost(INST[o.kind], o.level))}</p>
                  <p className="text-sky-950">{buildingForecast(g, o.sys, o.body, o.kind, o.level)}</p>
                  <button className={button} onClick={() => onFocus(o.sys)}>{L('Centrar en el mapa', 'Center on map')}</button>{' '}
                  <button disabled={processing} className={confirmButton} onClick={() => void change(i, 'confirm', o)}>{L('Confirmar plan', 'Confirm plan')}</button>
                </div>)}
              </div>}
            </li>
          );
        })}
        {history.length > 0 && <li className="rounded border border-amber-900/25 bg-amber-50/35 p-2 text-xs">
          <details>
            <summary className="cursor-pointer font-bold">{L(`Seguimiento de partes anteriores (${history.length})`, `Earlier brief follow-ups (${history.length})`)}</summary>
            <ul className="mt-2 space-y-2">
              {history.map((item, i) => <li key={i} className="border-t border-amber-900/25 pt-2">
                <p>{item.kind === 'orden' ? item.p.description : item.kind === 'plan' ? L(`Plan de producción: ${GRES_INFO[item.resource].name}`, `Production plan: ${GRES_INFO[item.resource].name}`) : item.t}</p>
                {item.tracking && <p className="font-bold text-sky-950">{operationProgress(g, item.tracking)}</p>}
              </li>)}
            </ul>
          </details>
        </li>}
      </ol>
      {room && direct.length > 1 && <footer className="relative border-t border-amber-900/35 px-3 pt-2 pb-5">
        <button disabled={processing} className={confirmButton} onClick={() => void change('all', 'confirm')}>{L(`Confirmar las ${direct.length} órdenes directas`, `Confirm the ${direct.length} direct orders`)}</button>
      </footer>}
    </aside>
  );
}
