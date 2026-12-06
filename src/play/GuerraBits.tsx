// 🛡 Piezas de guerra para las fichas de sistema, flota y astillero: guarnición, legión a bordo, cascos, plantillas y chatarra.
import Foto from './Foto';
import { useState } from 'react';
import * as sfx from './sfx';
import { bagText, galaxy, ownerOf, type GState } from './galaxia/estado';
import type { Sys } from './galaxia/gen';
import { orderShip, SHIPS, shipBlock, shipCost, type Fleet, type ShipCls } from './galaxia/flotas';
import { assaultBlock } from './galaxia/batallas';
import { buildDef, DEF_MAX, DEF_ORDER, defBlock, defCost, DEFS, defenseOf, disembarkLegion, gu, legionById, legionPts, legionSquads } from './galaxia/guerra';
import { refit, refitBlock, refitCost, SLOT_INFO, sumBags, ta, tplById, tplCost, towBlock, towWreck, wrecksAt } from './galaxia/taller';
import { obras } from './galaxia/obras';

const btn = 'rounded border px-1.5 py-0.5 text-[11px] disabled:opacity-35';

/** Ficha de sistema: defensas de la guarnición y legiones acuarteladas. */
export function GuarnicionBox({ g, s, onWar }: { g: GState; s: Sys; onWar: () => void }) {
  const [msg, setMsg] = useState('');
  const [, bump] = useState(0);
  const d = gu(g).def[s.id] ?? {};
  const legs = gu(g).legions.filter((l) => l.recruited && !l.fleet && l.at === s.id);
  const act = (r: string | null, ok: string) => (sfx.click(r ? 'deny' : 'build'), setMsg(r ?? ok), bump((x) => x + 1));
  return (
    <div className="space-y-1 rounded-lg border border-white/10 bg-black/30 p-2 text-[12px]" data-tour="guarnicion">
      <div className="flex items-center text-[11px] uppercase tracking-wider text-slate-400">
        🧱 Guarnición <span className="ml-2 normal-case text-red-200">defensa {defenseOf(g, s.id)}</span>
        <button onClick={onWar} className="ml-auto normal-case text-sky-300 hover:underline">
          legiones ▸
        </button>
      </div>
      {DEF_ORDER.map((k) => {
        const lvl = d[k] ?? 0;
        const why = defBlock(g, s.id, k);
        return (
          <div key={k} className="flex items-center gap-1" title={DEFS[k].text}>
            <span className="flex-1">
              <Foto dir="defensas" k={k} sign={DEFS[k].sign} name={DEFS[k].name} className="mr-1 inline-flex h-7 w-7 align-middle" label={false} />
              {DEFS[k].name}{' '}
              <span className="text-slate-500">
                {'▮'.repeat(lvl)}
                {'▯'.repeat(DEF_MAX - lvl)}
              </span>
            </span>
            {lvl < DEF_MAX && (
              <button
                disabled={!!why}
                title={why ?? `Nivel ${lvl + 1}: ${bagText(defCost(k, lvl + 1))}`}
                onClick={() => act(buildDef(s.id, k), `${DEFS[k].name} reforzados.`)}
                className={`${btn} border-red-500/40 text-red-100`}
              >
                ＋
              </button>
            )}
          </div>
        );
      })}
      <div className="text-[11px] text-slate-500">
        Batería orbital (en Obras): nivel {obras(g).sys[s.id]?.bateria ?? 0}. Cuanta más defensa, menos saquean, más se desgastan los asediadores y más fuerza necesitan para conquistarlo.
      </div>
      {legs.map((l) => (
        <div key={l.id} className="text-sky-200">
          ⚔ {l.name} acuartelada ({legionPts(l)} pts · +{(legionPts(l) / 250).toFixed(1)} de defensa)
        </div>
      ))}
      {msg && <div className="text-[11px] text-sky-200">{msg}</div>}
    </div>
  );
}

/** Ficha de flota: legión a bordo, integridad de cascos, plantillas y remolque de chatarra. */
export function FleetWar({ g, f, onAssault, onWar }: { g: GState; f: Fleet; onAssault: () => void; onWar: () => void }) {
  const [msg, setMsg] = useState('');
  const [, bump] = useState(0);
  const act = (r: string | null, ok: string) => (sfx.click(r ? 'deny' : 'build'), setMsg(r ?? ok), bump((x) => x + 1));
  const l = f.legion ? legionById(g, f.legion) : undefined;
  const hull = f.hull ?? 100;
  const yard = !!f && !f.prog && ownerOf(g, f.at) === 'anarquia';
  const tpls = ta(g).tpl.filter((t) => (f.ships[t.hull] ?? 0) > 0);
  const wreck = !f.prog ? wrecksAt(g, f.at)[0] : undefined;
  const ab = assaultBlock(g, f);
  return (
    <div className="space-y-1 text-[12px]">
      {l && (
        <div className="rounded border border-sky-600/50 bg-sky-950/30 p-1.5">
          🪖 A bordo: <b>{l.name}</b> ({legionPts(l)} pts · {legionSquads(l)} escuadras)
          <div className="mt-1 flex gap-1">
            <button onClick={() => act(disembarkLegion(f.id), `${l.name} desembarca como guarnición.`)} className={`${btn} border-sky-500/50 text-sky-100`}>
              Desembarcar
            </button>
            <button disabled={!!ab} title={ab ?? ''} onClick={onAssault} className={`${btn} border-red-500/60 font-bold text-red-100`}>
              ⚔ Asaltar
            </button>
          </div>
        </div>
      )}
      {!l && f.troops < 99 && Object.keys(f.ships).some((c) => SHIPS[c as ShipCls].troops > 0) && (
        <button onClick={onWar} className="text-[11px] text-sky-300 hover:underline">
          🪖 Embarcar una legión (pestaña Guerra)
        </button>
      )}
      {hull < 100 && (
        <div className={hull < 50 ? 'text-red-300' : 'text-amber-300'}>
          🔧 Cascos al {hull} %: se reparan en un astillero tuyo (+25 %/turno, 200 de cerámica) o con una nave de construcción cerca (+10 %/turno).
        </div>
      )}
      {f.tpl && (
        <div className="text-[11px] text-slate-400">
          ⚙{' '}
          {Object.entries(f.tpl)
            .map(
              ([c, id]) =>
                `${SHIPS[c as ShipCls].name}: ${tplById(g, id)?.name ?? '—'} ${
                  tplById(g, id)
                    ?.slots.map((s) => SLOT_INFO[s].sign)
                    .join('') ?? ''
                }`,
            )
            .join(' · ')}
        </div>
      )}
      {yard && tpls.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {tpls.map((t) => {
            const why = refitBlock(g, f, t);
            return (
              <button
                key={t.id}
                disabled={!!why}
                title={why ?? `Coste: ${bagText(refitCost(f, t))}`}
                onClick={() => act(refit(f.id, t.id), `Reacondicionada como «${t.name}».`)}
                className={`${btn} border-amber-500/40 text-amber-100`}
              >
                🔧 {t.name}
              </button>
            );
          })}
        </div>
      )}
      {wreck && (
        <div className="rounded border border-white/10 p-1">
          <Foto dir="defensas" k="chatarra" sign="♻" name="Chatarra" className="mr-1 inline-flex h-8 w-8 align-middle" label={false} /> Restos{wreck.xeno ? ` (${wreck.xeno})` : ''}:{' '}
          {bagText(wreck.value)} {wreck.tow ? `· remolcando (${wreck.tow.left} t)` : `· se dispersan en ${wreck.left} t`}
          {!wreck.tow && (
            <button
              disabled={!!towBlock(g, f.at)}
              title={towBlock(g, f.at) ?? ''}
              onClick={() => act(towWreck(f.at), 'Remolcando los restos.')}
              className={`${btn} ml-1 border-emerald-500/50 text-emerald-100`}
            >
              Remolcar
            </button>
          )}
        </div>
      )}
      {msg && <div className="text-[11px] text-sky-200">{msg}</div>}
    </div>
  );
}

/** Astillero: encargar naves con una plantilla del taller. */
export function YardTemplates({ g, s, setMsg }: { g: GState; s: Sys; setMsg: (m: string) => void }) {
  const tpls = ta(g).tpl;
  if (!tpls.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {tpls.map((t) => {
        const why = shipBlock(g, s.id, t.hull);
        const cost = sumBags(shipCost(t.hull), tplCost(t));
        return (
          <button
            key={t.id}
            disabled={!!why}
            title={`${t.name}: ${t.slots.map((x) => SLOT_INFO[x].name).join(', ') || 'sin módulos'}\nCoste: ${bagText(cost)}${why ? `\n✗ ${why}` : ''}`}
            onClick={() => (sfx.click('build'), setMsg(orderShip(s.id, t.hull, t.id) ?? `⚙ ${t.name} en grada en ${galaxy(g).byId[s.id].name}.`))}
            className={`${btn} border-amber-500/40 text-amber-100`}
          >
            ⚙ {t.name}
          </button>
        );
      })}
    </div>
  );
}
