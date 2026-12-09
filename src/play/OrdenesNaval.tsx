// ⚔ Órdenes de combate de una flota: una para toda la flota y, si quieres, otra por clase de nave.
// Se guardan en la flota y se cumplen en su próxima batalla naval (que se resuelve sola al pasar turno).
import { useState } from 'react';
import { L, useLang } from '../i18n';
import { save, type GState } from './galaxia/estado';
import { fl, type Fleet, type ShipCls } from './galaxia/flotas';
import { HULLS, ORDEN_INFO, ORDEN_LIST, type Orden } from './galaxia/naval';

export default function OrdenesNaval({ g, f, compact = false }: { g: GState; f: Fleet; compact?: boolean }) {
  useLang();
  const [, bump] = useState(0);
  const [open, setOpen] = useState(!compact);
  const live = fl(g).fleets.find((x) => x.id === f.id) ?? f;
  const combat = (Object.entries(live.ships) as [ShipCls, number][]).filter(([c, n]) => n && !HULLS[c].civil);
  if (!combat.length) return null;
  const all = live.orden ?? 'avance';
  const set = (o: Orden, c?: ShipCls) => {
    if (c) {
      const next = { ...(live.ordenes ?? {}) };
      if (o === all) delete next[c];
      else next[c] = o;
      live.ordenes = next;
    } else {
      live.orden = o;
      if (live.ordenes) for (const k of Object.keys(live.ordenes) as ShipCls[]) if (live.ordenes[k] === o) delete live.ordenes[k];
    }
    save();
    bump((x) => x + 1);
  };
  const boarders = combat.some(([c]) => (live.ordenes?.[c] ?? all) === 'abordar');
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
          {combat.length > 1 && (
            <div className="space-y-0.5 pt-0.5">
              {combat.map(([c, n]) => {
                const o = live.ordenes?.[c] ?? all;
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
          {boarders && (
            <div className={`text-[11px] ${live.troops ? 'text-amber-200' : 'text-red-300'}`}>
              {live.troops
                ? L(`⚔ ${live.troops} escuadras listas para el abordaje${live.legion ? ' (con la legión: élite)' : ''}${live.pir?.includes('garfios') ? ' · garfios: entran aunque haya escudos' : ''}.`, `⚔ ${live.troops} squads ready to board${live.legion ? ' (with the legion: elite)' : ''}${live.pir?.includes('garfios') ? ' · grapples: they get in through shields' : ''}.`)
                : L('⚠ Sin escuadras a bordo: no podrán abordar y atacarán sin más. Embarca tropas.', '⚠ No squads aboard: they cannot board and will simply attack. Embark troops.')}
            </div>
          )}
        </>
      )}
    </div>
  );
}
