import { useState } from 'react';
import { L } from '../i18n';
import Foto from './Foto';
import { alerts } from './galaxia/asesor';
import { build, buildBlock, buildersAt, buildTurns, INST, instOf, levelCost, needsShip, queueOf, type InstKind } from './galaxia/economia';
import { bagText, galaxy, gstate, mineSys, type GState } from './galaxia/estado';
import { fmt } from './galaxia/escala';

type Resource = 'oro' | 'diamantes' | 'agua' | 'alimentos' | 'ceramita' | 'adamantium';
type Option = { sys: string; body: string; kind: InstKind; slot?: number; level: number };

const resources: { resource: Resource; words: RegExp; kind: InstKind }[] = [
  { resource: 'oro', words: /\b(oro|gold)\b/i, kind: 'oro' },
  { resource: 'diamantes', words: /\b(diamantes?|diamonds?)\b/i, kind: 'diamantes' },
  { resource: 'agua', words: /\b(agua|water)\b/i, kind: 'agua' },
  { resource: 'alimentos', words: /\b(alimentos?|comida|food)\b/i, kind: 'granja' },
  { resource: 'ceramita', words: /\b(ceramita|ceramite)\b/i, kind: 'mina' },
  { resource: 'adamantium', words: /\badamantium\b/i, kind: 'mina' },
];

function options(g: GState, resource: Resource, kind: InstKind): Option[] {
  const found: { option: Option; output: number }[] = [];
  for (const sys of mineSys(g)) for (const body of sys.bodies) {
    const output = INST[kind].out(body, 1)[resource] ?? 0;
    if (!output) continue;
    const slots: (number | undefined)[] = [undefined, ...instOf(g, sys.id, body.id).flatMap((inst, i) => inst.k === kind ? [i] : [])];
    for (const slot of slots) {
      if (buildBlock(g, sys.id, body, kind, slot, true)) continue;
      found.push({ option: { sys: sys.id, body: body.id, kind, slot, level: slot === undefined ? 1 : instOf(g, sys.id, body.id)[slot].lvl + 1 }, output });
    }
  }
  return found.sort((a, b) => b.output - a.output).slice(0, 4).map((x) => x.option);
}

export default function SalaGobierno({ g, onDiscuss, busy }: { g: GState; onDiscuss: (text: string) => void; busy: boolean }) {
  const [text, setText] = useState('');
  const [proposal, setProposal] = useState<{ objective: string; options: Option[] } | null>(null);
  const [result, setResult] = useState('');
  const [, refresh] = useState(0);
  const warnings = alerts(g).filter((a) => a.sev !== 'idea').slice(0, 3);
  const submit = () => {
    const objective = text.trim();
    if (!objective || busy) return;
    const matched = resources.filter((r) => r.words.test(objective));
    setProposal({ objective, options: matched.length === 1 ? options(g, matched[0].resource, matched[0].kind) : [] });
    setResult(matched.length === 1 ? '' : L('Para proponer obras, indica un solo recurso: oro, diamantes, agua, alimentos, ceramita o adamantium. Puedes consultar cualquier otro objetivo a Circe, pero aún no se ejecuta automáticamente.', 'To propose construction, name one resource: gold, diamonds, water, food, ceramite, or adamantium. You can discuss any other objective with Circe, but it cannot yet be automated.'));
    onDiscuss(objective);
  };
  const accept = (option: Option) => {
    const current = gstate();
    const sys = current && galaxy(current).byId[option.sys];
    const body = sys?.bodies.find((b) => b.id === option.body);
    if (!current || current !== g || !body || (option.slot !== undefined && (instOf(current, option.sys, option.body)[option.slot]?.k !== option.kind || instOf(current, option.sys, option.body)[option.slot]?.lvl !== option.level - 1))) {
      setResult(L('La situación ha cambiado. Vuelve a solicitar el plan.', 'The situation has changed. Request the plan again.'));
      setProposal(null);
      return;
    }
    const blocked = buildBlock(current, option.sys, body, option.kind, option.slot, true);
    if (blocked) {
      setResult(blocked);
      setProposal(null);
      return;
    }
    const before = queueOf(current).length;
    const message = build(option.sys, option.body, option.kind, option.slot);
    const ordered = queueOf(current).length > before;
    setResult(ordered ? message ?? L('Obra encargada. Puedes seguir su avance en la cola de construcción.', 'Construction ordered. Follow its progress in the construction queue.') : message ?? L('No se pudo encargar la obra.', 'Could not order construction.'));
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
      <label className="block text-amber-100" htmlFor="objetivo-gobierno">{L('Orden escrita', 'Written order')}</label>
      <textarea id="objetivo-gobierno" value={text} onChange={(e) => (setText(e.target.value), setProposal(null), setResult(''))} maxLength={400} rows={2} placeholder={L('Por ejemplo: quiero minar oro', 'For example: I want to mine gold')} className="w-full rounded border border-white/15 bg-black/60 p-1.5" />
      <button onClick={submit} disabled={busy || !text.trim()} className="rounded bg-amber-800 px-2 py-1 font-bold disabled:opacity-40">{L('Consultar el plan', 'Discuss the plan')}</button>
      {proposal && (
        <div className="space-y-1.5 border-t border-white/10 pt-2">
          <div className="text-amber-200">{L('Objetivo:', 'Objective:')} {proposal.objective}</div>
          <div className="text-slate-400">{L('Elige una obra o modifica la orden y vuelve a consultarla. Solo se encargará la obra elegida tras tu confirmación.', 'Choose one construction project, or modify your order and consult again. Only the chosen project will be ordered after confirmation.')}</div>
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
                <button onClick={() => accept(o)} className="mt-1 rounded bg-emerald-800 px-2 py-1 font-bold hover:bg-emerald-700">{L('Aceptar y encargar', 'Accept and order')}</button>
              </div>
            );
          })}
        </div>
      )}
      {result && <div role="status" className="text-amber-100">{result}</div>}
    </section>
  );
}
