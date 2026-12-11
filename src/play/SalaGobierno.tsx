import { useState } from 'react';
import { L } from '../i18n';
import Foto from './Foto';
import { alerts } from './galaxia/asesor';
import { buildersAt, buildTurns, INST, jobStalled, jobWaiting, levelCost, needsShip, queueOf, type InstKind } from './galaxia/economia';
import { bagText, galaxy, type GState } from './galaxia/estado';
import { fmt } from './galaxia/escala';
import { detenerPlan, iniciarPlan, opcionesGobierno, planGobierno, type RecursoGobierno } from './galaxia/gobierno';
import { dip, LEADER, PKIND, RIVALS, TREATY_INFO, type Rival } from './galaxia/diplomacia';
import { ejecutarOrden, interpretarOrden, type PropuestaOrden } from './galaxia/ordenesChat';

const resources: { resource: RecursoGobierno; words: RegExp; kind: InstKind }[] = [
  { resource: 'oro', words: /\b(oro|gold)\b/i, kind: 'oro' },
  { resource: 'diamantes', words: /\b(diamantes?|diamonds?)\b/i, kind: 'diamantes' },
  { resource: 'agua', words: /\b(agua|water)\b/i, kind: 'agua' },
  { resource: 'alimentos', words: /\b(alimentos?|comida|food)\b/i, kind: 'granja' },
  { resource: 'ceramita', words: /\b(ceramita|ceramite)\b/i, kind: 'mina' },
  { resource: 'adamantium', words: /\badamantium\b/i, kind: 'mina' },
];

export default function SalaGobierno({ g, onDiscuss, onDelegation, busy }: { g: GState; onDiscuss: (text: string) => void; onDelegation: (fac: Rival) => void; busy: boolean }) {
  const [text, setText] = useState('');
  const [proposal, setProposal] = useState<{ objective: string; resource: RecursoGobierno | null; options: ReturnType<typeof opcionesGobierno>; turn: number } | null>(null);
  const [order, setOrder] = useState<PropuestaOrden | null>(null);
  const [total, setTotal] = useState(1);
  const [result, setResult] = useState('');
  const [, refresh] = useState(0);
  const warnings = alerts(g).filter((a) => a.sev !== 'idea').slice(0, 3);
  const plan = planGobierno(g);
  const running = !!plan && (plan.status === 'activo' || plan.status === 'bloqueado');
  const job = plan?.job && queueOf(g).find((j) => j.id === plan.job);
  const accept = (option: ReturnType<typeof opcionesGobierno>[number]) => {
    if (!proposal?.resource) return;
    setResult(proposal.turn === g.turn ? iniciarPlan(g, proposal.resource, option, total) : L('El turno ha cambiado. Solicita el plan otra vez.', 'The turn has changed. Request the plan again.'));
    setProposal(null);
    refresh((n) => n + 1);
  };
  const submit = () => {
    const objective = text.trim();
    if (!objective || busy) return;
    setText('');
    const simple = objective.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/[.!]/g, '');
    if (/^(cancelar|cancela|rechazo|no|cancel|decline)$/.test(simple) && (order || proposal)) {
      setOrder(null);
      setProposal(null);
      setResult(L('Propuesta descartada; no se ha ejecutado nada.', 'Proposal discarded; nothing was executed.'));
      return;
    }
    if (/^(si|acepto|confirmo|confirmar|yes|accept|confirm)$/.test(simple) && order) {
      setResult(ejecutarOrden(g, order));
      setOrder(null);
      refresh((n) => n + 1);
      return;
    }
    const count = simple.match(/^([1-5])\s+(?:obras?|projects?)$/);
    if (proposal && count) {
      setTotal(Number(count[1]));
      setResult(L(`Límite cambiado a ${count[1]} obras. Elige una opción.`, `Limit changed to ${count[1]} projects. Choose an option.`));
      return;
    }
    const chosen = simple.match(/^(?:(?:acepto|elige|elegir|accept|choose)\s+)?(?:la\s+)?(?:opcion|option)\s+([1-4])$/);
    if (proposal && chosen) {
      const option = proposal.options[Number(chosen[1]) - 1];
      if (option && !running) accept(option);
      else setResult(L('Esa opción no está disponible o ya hay un plan activo.', 'That option is unavailable or a plan is already active.'));
      return;
    }
    const parsed = interpretarOrden(g, objective);
    if (parsed.handled) {
      setProposal(null);
      setOrder(parsed.proposal ?? null);
      setResult(parsed.message ?? '');
      return;
    }
    setOrder(null);
    const matched = resources.filter((r) => r.words.test(objective));
    const isOrder = /^(quiero|necesito|minar|mina|extraer|extrae|producir|produce|construir|construye|i want|mine|produce|build)\b/i.test(objective) && !/[?¿]/.test(objective);
    const resource = isOrder && matched.length === 1 ? matched[0].resource : null;
    setProposal(resource ? { objective, resource, options: opcionesGobierno(g, resource).slice(0, 4), turn: g.turn } : null);
    setResult('');
    onDiscuss(objective);
  };
  const gal = galaxy(g);
  return (
    <section className="mb-2 space-y-2 rounded-lg border border-amber-700/50 bg-amber-950/20 p-2 text-[12px]">
      <div className="font-display font-bold uppercase tracking-wider text-amber-200">🏛 {L('Sala de gobierno anarquista', 'Anarchist government chamber')}</div>
      <div className="flex items-center gap-2 text-slate-300">
        <Foto dir="retratos" k="circe" sign="🜏" name="Circe" className="h-8 w-8" round label={false} />
        <Foto dir="retratos" k="cogitadora" sign="☩" name={L('Cogitadora', 'Cogitator')} className="h-8 w-8" round label={false} />
        <span>{L('Circe y la Cogitadora esperan tus órdenes.', 'Circe and the Cogitator await your orders.')}</span>
      </div>
      <div className="text-slate-300">
        <b className="text-red-200">☩ {L('La Cogitadora advierte:', 'The Cogitator advises:')}</b>{' '}
        {warnings.length ? warnings.map((a) => a.text).join(' ') : L('No hay avisos urgentes por ahora.', 'There are no urgent warnings right now.')}
      </div>
      <div className="rounded border border-white/10 p-2">
        <b className="text-amber-200">{L('Delegaciones', 'Delegations')}</b>
        {RIVALS.filter((f) => dip(g).rel[f].contact).length === 0 ? (
          <div className="text-slate-400">{L('Aún no hay delegaciones: establece contacto explorando.', 'No delegations yet: make contact by exploring.')}</div>
        ) : RIVALS.filter((f) => dip(g).rel[f].contact).map((f) => (
          <div key={f} className="mt-1 flex items-center gap-1">
            <span className="flex-1">{LEADER[f].sign} {LEADER[f].name} · {TREATY_INFO[dip(g).rel[f].treaty].name}
              {dip(g).calls.filter((c) => c.fac === f && c.state === 'pendiente' && !c.mine).map((c) => <span key={c.id} className="block text-amber-200">{L('Propuesta pendiente', 'Pending offer')}: {PKIND[c.p.kind]}</span>)}
            </span>
            <button onClick={() => onDelegation(f)} className="rounded border border-amber-700/50 px-1.5 hover:bg-amber-900/40">{L('Recibir', 'Receive')}</button>
          </div>
        ))}
      </div>
      {plan && (
        <div className="rounded border border-fuchsia-700/40 p-2">
          <b>{L('Plan de Circe', "Circe's plan")}: {plan.resource} · {plan.completed}/{plan.total}</b>
          <div>{plan.status === 'activo' ? L('En marcha', 'Active') : plan.status === 'bloqueado' ? L('Bloqueado', 'Blocked') : plan.status === 'detenido' ? L('Detenido', 'Stopped') : L('Terminado', 'Completed')}</div>
          {job && <div className="text-slate-400">{job.wait ? L('Esperando materiales.', 'Waiting for materials.') : jobWaiting(g, job) ? L('Esperando turno en la cola.', 'Waiting in the queue.') : jobStalled(g, job) ? L('Esperando nave de construcción.', 'Waiting for a construction ship.') : L(`Obra en marcha: ${job.left} turnos restantes.`, `Construction underway: ${job.left} turns remaining.`)}</div>}
          {plan.detail && <div className="text-amber-200">{plan.detail}</div>}
          {running && <button onClick={() => (detenerPlan(g), refresh((n) => n + 1))} className="mt-1 rounded border border-red-500/60 px-2 py-1">{L('Detener plan', 'Stop plan')}</button>}
          {running && <div className="text-slate-400">{L('Detener no cancela ni reembolsa la obra ya encargada.', 'Stopping does not cancel or refund the project already ordered.')}</div>}
        </div>
      )}
      <label className="block text-amber-100" htmlFor="objetivo-gobierno">{L('Orden escrita', 'Written order')}</label>
      <textarea id="objetivo-gobierno" value={text} onChange={(e) => setText(e.target.value)} maxLength={400} rows={2} placeholder={L('Habla con Circe o escribe una orden…', 'Talk to Circe or write an order…')} className="w-full rounded border border-white/15 bg-black/60 p-1.5" />
      <button onClick={submit} disabled={busy || !text.trim()} className="rounded bg-amber-800 px-2 py-1 font-bold disabled:opacity-40">{L('Enviar', 'Send')}</button>
      <div className="text-slate-400">{L('Órdenes disponibles: «quiero minar oro», «lanza una sonda a [sistema]», «mueve flota [nombre] a [sistema]», «pon presupuesto de ciencia al 100», «detén el plan», «investiga [tecnología]», «encola [tecnología]», «desencola [tecnología]», «cancela obra [id]», «sube obra [id]» y «baja obra [id]». Usa nombres exactos.', 'Available orders: “I want to mine gold”, “launch a probe to [system]”, “move fleet [name] to [system]”, “set budget for science to 100”, “stop plan”, “research [technology]”, “queue [technology]”, “unqueue [technology]”, “cancel project [id]”, “raise project [id]” and “lower project [id]”. Use exact names.')}</div>
      <div className="text-slate-400">{L('También: «para flota [nombre]», «avanza flota [nombre]», «deshaz flota [nombre]», «acepta propuesta de [facción o líder]» y «rechaza propuesta de [facción o líder]».', 'Also: “stop fleet [name]”, “advance fleet [name]”, “undo fleet [name]”, “accept offer from [faction or leader]” and “decline offer from [faction or leader]”.')}</div>
      <div className="text-slate-400">{L('Expansión y logística: «coloniza [planeta] en [sistema]» y «asigna convoy flota [nombre] entre [sistema] y [sistema]».', 'Expansion and logistics: “colonize [planet] in [system]” and “assign convoy fleet [name] between [system] and [system]”.')}</div>
      {queueOf(g).length > 0 && (
        <details className="text-slate-300">
          <summary className="cursor-pointer text-amber-200">{L('Identificadores de obras en curso', 'Current project identifiers')}</summary>
          {queueOf(g).map((j) => <div key={j.id}>{j.id}: {INST[j.k].name} · {gal.byId[j.sys]?.bodies.find((b) => b.id === j.body)?.name ?? j.body}, {gal.byId[j.sys]?.name ?? j.sys}</div>)}
        </details>
      )}
      {order && (
        <div className="rounded border border-amber-600/50 p-2">
          <div className="text-amber-100">{order.description}</div>
          <div className="text-slate-400">{L('Escribe «confirmo» o «cancelar», o usa los botones.', 'Write “confirm” or “cancel”, or use the buttons.')}</div>
          <button onClick={() => (setResult(ejecutarOrden(g, order)), setOrder(null), refresh((n) => n + 1))} className="mr-1 rounded bg-emerald-800 px-2 py-1">{L('Confirmar', 'Confirm')}</button>
          <button onClick={() => (setOrder(null), setResult(L('Propuesta descartada.', 'Proposal discarded.')))} className="rounded border border-red-500/60 px-2 py-1">{L('Cancelar', 'Cancel')}</button>
        </div>
      )}
      {proposal && (
        <div className="space-y-1.5 border-t border-white/10 pt-2">
          <div className="text-amber-200">{L('Objetivo:', 'Objective:')} {proposal.objective}</div>
          <div className="text-slate-400">{L('Elige la primera obra y el límite total: escribe «2 obras» y «acepto opción 1» o usa los controles. Circe encargará las demás una por una si hay materiales y nave disponibles.', 'Choose the first project and total limit: write “2 projects” and “accept option 1” or use the controls. Circe orders the others one at a time if materials and ships are available.')}</div>
          {proposal.resource && <label className="block">{L('Máximo de obras', 'Maximum projects')}{' '}<select value={total} onChange={(e) => setTotal(Number(e.target.value))} className="rounded bg-black p-1">{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>}
          {!proposal.options.length && !result && <div>{L('No encuentro obras viables ahora. Revisa tecnología, territorio sondeado, huecos y mano de obra.', 'I cannot find a feasible project now. Check technology, surveyed territory, slots, and labor.')}</div>}
          {proposal.options.map((o, index) => {
            const body = gal.byId[o.sys]?.bodies.find((b) => b.id === o.body);
            if (!body) return null;
            const d = INST[o.kind];
            const ship = needsShip(g, o);
            return (
              <div key={`${o.sys}:${o.body}:${o.kind}:${o.slot ?? 'new'}`} className="rounded border border-white/10 bg-black/30 p-2">
                <b>{L('Opción', 'Option')} {index + 1}: {d.sign} {d.name} · {body.name}, {gal.byId[o.sys].name}</b>
                <div>{L('Nivel', 'Level')} {o.level} · {L('coste', 'cost')} {bagText(levelCost(d, o.level))} · {L('mano de obra', 'labor')} {fmt(d.labor)}</div>
                <div>{L('Producción base total al terminar por turno', 'Total base output per turn when finished')}: {bagText(d.out(body, o.level))} · {L('obra', 'construction')}: {buildTurns(g, o.sys, o.level)} {L('turnos', 'turns')}</div>
                <div className="text-slate-400">{L('El rendimiento real depende de la economía. La obra puede esperar materiales', 'Actual output depends on the economy. Construction may wait for materials')}{ship ? buildersAt(g, o.sys) ? L(' y una nave disponible.', ' and an available ship.') : L(' y necesita una nave de construcción en el sistema.', ' and requires a construction ship in the system.') : '.'}</div>
                <button disabled={running} onClick={() => accept(o)} className="mt-1 rounded bg-emerald-800 px-2 py-1 font-bold hover:bg-emerald-700 disabled:opacity-40">{L('Aceptar y encargar', 'Accept and order')}</button>
              </div>
            );
          })}
        </div>
      )}
      {result && <div role="status" className="text-amber-100">{result}</div>}
    </section>
  );
}
