import { useState } from 'react';
import { L } from '../i18n';
import Foto from './Foto';
import { alerts } from './galaxia/asesor';
import { buildersAt, buildTurns, INST, jobStalled, jobWaiting, levelCost, needsShip, queueOf, type InstKind } from './galaxia/economia';
import { bagText, galaxy, type GState } from './galaxia/estado';
import { fmt } from './galaxia/escala';
import { detenerPlan, iniciarPlan, opcionesGobierno, planGobierno, type RecursoGobierno } from './galaxia/gobierno';
import { dip, LEADER, RIVALS, TREATY_INFO, type Rival } from './galaxia/diplomacia';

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
  const [proposal, setProposal] = useState<{ objective: string; resource: RecursoGobierno | null; options: ReturnType<typeof opcionesGobierno> } | null>(null);
  const [total, setTotal] = useState(1);
  const [result, setResult] = useState('');
  const [, refresh] = useState(0);
  const warnings = alerts(g).filter((a) => a.sev !== 'idea').slice(0, 3);
  const plan = planGobierno(g);
  const running = !!plan && (plan.status === 'activo' || plan.status === 'bloqueado');
  const job = plan?.job && queueOf(g).find((j) => j.id === plan.job);
  const submit = () => {
    const objective = text.trim();
    if (!objective || busy) return;
    const matched = resources.filter((r) => r.words.test(objective));
    const resource = matched.length === 1 ? matched[0].resource : null;
    setProposal({ objective, resource, options: resource ? opcionesGobierno(g, resource).slice(0, 4) : [] });
    setResult(matched.length === 1 ? '' : L('Para proponer obras, indica un solo recurso: oro, diamantes, agua, alimentos, ceramita o adamantium. Puedes consultar cualquier otro objetivo a Circe, pero aún no se ejecuta automáticamente.', 'To propose construction, name one resource: gold, diamonds, water, food, ceramite, or adamantium. You can discuss any other objective with Circe, but it cannot yet be automated.'));
    onDiscuss(objective);
  };
  const accept = (option: ReturnType<typeof opcionesGobierno>[number]) => {
    if (!proposal?.resource) return;
    setResult(iniciarPlan(g, proposal.resource, option, total));
    setProposal(null);
    refresh((n) => n + 1);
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
            <span className="flex-1">{LEADER[f].sign} {LEADER[f].name} · {TREATY_INFO[dip(g).rel[f].treaty].name}</span>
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
      <textarea id="objetivo-gobierno" value={text} onChange={(e) => (setText(e.target.value), setProposal(null), setResult(''))} maxLength={400} rows={2} placeholder={L('Por ejemplo: quiero minar oro', 'For example: I want to mine gold')} className="w-full rounded border border-white/15 bg-black/60 p-1.5" />
      <button onClick={submit} disabled={busy || !text.trim()} className="rounded bg-amber-800 px-2 py-1 font-bold disabled:opacity-40">{L('Consultar el plan', 'Discuss the plan')}</button>
      {proposal && (
        <div className="space-y-1.5 border-t border-white/10 pt-2">
          <div className="text-amber-200">{L('Objetivo:', 'Objective:')} {proposal.objective}</div>
          <div className="text-slate-400">{L('Elige la primera obra y el límite total. Circe encargará las demás una por una en sistemas propios, solo si hay materiales y nave disponibles; se detendrá si no puede continuar.', 'Choose the first project and total limit. Circe will order the others one at a time in your systems, only when materials and ships are available; she will stop if unable to continue.')}</div>
          {proposal.resource && <label className="block">{L('Máximo de obras', 'Maximum projects')}{' '}<select value={total} onChange={(e) => setTotal(Number(e.target.value))} className="rounded bg-black p-1">{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>}
          {!proposal.options.length && !result && <div>{L('No encuentro obras viables ahora. Revisa tecnología, territorio sondeado, huecos y mano de obra.', 'I cannot find a feasible project now. Check technology, surveyed territory, slots, and labor.')}</div>}
          {proposal.options.map((o) => {
            const body = gal.byId[o.sys]?.bodies.find((b) => b.id === o.body);
            if (!body) return null;
            const d = INST[o.kind];
            const ship = needsShip(g, o);
            return (
              <div key={`${o.sys}:${o.body}:${o.kind}:${o.slot ?? 'new'}`} className="rounded border border-white/10 bg-black/30 p-2">
                <b>{d.sign} {d.name} · {body.name}, {gal.byId[o.sys].name}</b>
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
