// ⚔ Órdenes de combate de una flota: una para toda la flota y, si quieres, otra por clase de nave.
// Se guardan en la flota y se cumplen en su próxima batalla naval (que se resuelve sola al pasar turno).
import { useState } from 'react';
import { L, useLang } from '../i18n';
import { save, type GState } from './galaxia/estado';
import { fl, type Fleet, type ShipCls } from './galaxia/flotas';
import { unlocked } from './galaxia/tecnologia';
import { Candado } from './Candado';
import { FORMACION_INFO, FORMACION_LIST, HULLS, ORDEN_INFO, ORDEN_LIST, RETIRADA_INFO, RETIRADA_LIST, type Orden } from './galaxia/naval';

export default function OrdenesNaval({ g, f, compact = false }: { g: GState; f: Fleet; compact?: boolean }) {
  useLang();
  const [, bump] = useState(0);
  const [open, setOpen] = useState(!compact);
  const live = fl(g).fleets.find((x) => x.id === f.id) ?? f;
  const combat = (Object.entries(live.ships) as [ShipCls, number][]).filter(([c, n]) => n && !HULLS[c].civil);
  if (!combat.length) return null;
  const all = live.orden ?? 'avance';
  // con «Atacar» para toda la flota, las corbetas cubren a las grandes (pantalla) salvo que les mandes otra cosa
  const def = (c: ShipCls): Orden => (all === 'avance' && HULLS[c].escolta ? 'pantalla' : all);
  const set = (o: Orden, c?: ShipCls) => {
    if (c) {
      const next = { ...(live.ordenes ?? {}) };
      if (o === def(c)) delete next[c];
      else next[c] = o;
      live.ordenes = next;
    } else {
      live.orden = o;
      if (live.ordenes) for (const k of Object.keys(live.ordenes) as ShipCls[]) if (live.ordenes[k] === def(k)) delete live.ordenes[k];
    }
    save();
    bump((x) => x + 1);
  };
  const boarders = combat.some(([c]) => (live.ordenes?.[c] ?? def(c)) === 'abordar');
  return (
    <div className="space-y-1 rounded-lg border border-red-700/40 bg-red-950/20 p-1.5 text-[12px]">
      <button onClick={() => setOpen((x) => !x)} className="flex w-full items-center gap-2 text-left">
        <span className="text-[11px] uppercase tracking-wider text-red-300">⚔ {L('Órdenes de combate', 'Combat orders')}</span>
        <span className="ml-auto text-[11px] text-slate-400">
          {ORDEN_INFO[all].sign} {ORDEN_INFO[all].name} {open ? '▴' : '▾'}
        </span>
      </button>
      {open && (
        <>
          <div className="text-[10px] text-slate-500">{L('Se cumplen en su próxima batalla naval. Pasa el ratón por cada orden para ver qué hace.', 'Followed in its next naval battle. Hover each order to see what it does.')}</div>
          <div className="flex flex-wrap gap-1">
            {ORDEN_LIST.map((o) => (
              <button
                key={o}
                onClick={() => set(o)}
                title={ORDEN_INFO[o].text}
                className={`rounded border px-1.5 py-0.5 text-[11px] ${all === o ? 'border-red-400 bg-red-800/60 text-white' : 'border-white/10 text-slate-300 hover:bg-white/5'}`}
              >
                {ORDEN_INFO[o].sign} {ORDEN_INFO[o].name}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              disabled={!unlocked(g, 'nuevo:abordaje_masivo')}
              onClick={() => ((live.masivo = !live.masivo || undefined), save(), bump((x) => x + 1))}
              title={L('Abordaje masivo: todas las naves grandes lanzan sus escuadras desde el primer minuto, sin esperar a que el enemigo esté tocado. Arriesgado contra flotas enteras; demoledor contra una presa gorda.', 'Mass boarding: every large ship launches its squads from the first minute, without waiting for the enemy to be damaged. Risky against intact fleets; devastating against a fat prize.')}
              className={`rounded border px-1.5 py-0.5 text-[11px] disabled:opacity-40 ${live.masivo ? 'border-red-400 bg-red-800/60 text-white' : 'border-white/10 text-slate-300 hover:bg-white/5'}`}
            >
              🪝 {L('Abordaje masivo', 'Mass boarding')} {live.masivo ? '✓' : ''}
            </button>
            <Candado k="nuevo:abordaje_masivo" />
          </div>
          {combat.length > 1 && (
            <div className="space-y-0.5 pt-0.5">
              {combat.map(([c, n]) => {
                const o = live.ordenes?.[c] ?? def(c);
                return (
                  <div key={c} className="flex items-center gap-1.5 text-[11px]">
                    <span className="flex-1 truncate text-slate-300">
                      {n}× {HULLS[c].name}
                    </span>
                    <select value={o} onChange={(e) => set(e.target.value as Orden, c)} className="rounded border border-white/10 bg-black/60 px-1 text-[11px] text-slate-100" title={ORDEN_INFO[o].text}>
                      {ORDEN_LIST.map((x) => (
                        <option key={x} value={x}>
                          {ORDEN_INFO[x].sign} {ORDEN_INFO[x].name}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          )}
          <div className="grid grid-cols-2 gap-1 pt-1 text-[11px]">
            <label className="flex flex-col gap-0.5" title={FORMACION_INFO[live.formacion ?? 'pantalla'].text}>
              <span className="text-[10px] uppercase tracking-wider text-slate-400">{L('Formación', 'Formation')}</span>
              <select value={live.formacion ?? 'pantalla'} onChange={(e) => ((live.formacion = e.target.value as typeof live.formacion), save(), bump((x) => x + 1))} className="rounded border border-white/10 bg-black/60 px-1 text-slate-100">
                {FORMACION_LIST.map((x) => (
                  <option key={x} value={x}>
                    {FORMACION_INFO[x].sign} {FORMACION_INFO[x].name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-0.5" title={RETIRADA_INFO[live.retirada ?? 'nunca'].text}>
              <span className="text-[10px] uppercase tracking-wider text-slate-400">{L('Retirada al hiperespacio', 'Warp retreat')}</span>
              <select value={live.retirada ?? 'nunca'} onChange={(e) => ((live.retirada = e.target.value as typeof live.retirada), save(), bump((x) => x + 1))} className="rounded border border-white/10 bg-black/60 px-1 text-slate-100">
                {RETIRADA_LIST.map((x) => (
                  <option key={x} value={x}>
                    {RETIRADA_INFO[x].sign} {RETIRADA_INFO[x].name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="text-[10px] text-slate-500">
            {FORMACION_INFO[live.formacion ?? 'pantalla'].text} {RETIRADA_INFO[live.retirada ?? 'nunca'].text}
          </div>
          {boarders && (
            <div className={`text-[11px] ${live.troops ? 'text-amber-200' : 'text-red-300'}`}>
              {live.troops
                ? L(`⚔ ${live.troops} escuadras listas para el abordaje${live.legion ? ' (con la legión: élite)' : ''}${live.pir?.includes('garfios') ? ' · garfios: lanchas más rápidas y duras' : ''}. Atraviesan escudos, pero la defensa enemiga las derriba en vuelo; las naves se coordinan y solo asaltan lo que pueden tomar.`, `⚔ ${live.troops} squads ready to board${live.legion ? ' (with the legion: elite)' : ''}${live.pir?.includes('garfios') ? ' · grapples: faster, tougher craft' : ''}. They pierce shields but enemy defences shoot them down in flight; ships coordinate and only assault what they can take.`)
                : L('⚠ Sin escuadras a bordo: no podrán abordar y atacarán sin más. Embarca tropas.', '⚠ No squads aboard: they cannot board and will simply attack. Embark troops.')}
            </div>
          )}
        </>
      )}
    </div>
  );
}
