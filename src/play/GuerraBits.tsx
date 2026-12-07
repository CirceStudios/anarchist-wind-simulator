// 🛡 Piezas de guerra para las fichas de sistema, flota y astillero: guarnición, legión a bordo, cascos, plantillas y chatarra.
import Foto from './Foto';
import { useState } from 'react';
import * as sfx from './sfx';
import { bagText, galaxy, ownerOf, type GState } from './galaxia/estado';
import type { Sys } from './galaxia/gen';
import { orderShip, SHIPS, shipBlock, shipCost, troopCap, type Fleet, type ShipCls } from './galaxia/flotas';
import { assaultBlock } from './galaxia/batallas';
import { buildDef, DEF_MAX, DEF_ORDER, defBlock, defCost, DEFS, defenseOf, disembarkLegion, entryPts, gu, legionById, legionPts, legionSquads, sheet, type Legion } from './galaxia/guerra';
import { ROLE_SIGN, UnitCard, UnitTray } from './UnitCards';
import { refit, refitBlock, refitCost, SLOT_INFO, sumBags, ta, tplById, tplCost, towBlock, towWreck, wrecksAt } from './galaxia/taller';
import { OBRAS, obras } from './galaxia/obras';

const btn = 'rounded border px-1.5 py-0.5 text-[11px] disabled:opacity-35';

/** Las unidades de una legión como cartas (foto, rol, miniaturas, señor de la guerra con marco dorado). */
export function LegionCards({ l }: { l: Legion }) {
  return (
    <>
      {l.entries.map((e) => {
        const sh = sheet(e.key);
        if (!sh) return null;
        const st = sh.stats;
        return (
          <UnitCard
            key={e.uid}
            k={e.key}
            name={sh.name.replace(/\s*\(.*\)$/, '')}
            corner={e.warlord ? '♛' : ROLE_SIGN[sh.role]}
            gold={!!e.warlord}
            count={e.size > 1 ? e.size : undefined}
            title={`${sh.name}${e.warlord ? ' · Señor de la guerra' : ''}\n${sh.role} · ${e.size} miniatura${e.size > 1 ? 's' : ''} · ${entryPts(e)} pts\nM ${st.M} · R ${st.T} · Sv ${st.Sv} · H ${st.W} · L ${st.Ld} · CO ${st.OC}`}
          />
        );
      })}
    </>
  );
}

/** Escuadras genéricas (las que se reclutan en Roca Negra): una carta por escuadra; si son muchas, la última lleva el resto. */
export function SquadCards({ n, max = 8 }: { n: number; max?: number }) {
  if (n <= 0) return null;
  const shown = Math.min(n, max);
  return (
    <>
      {Array.from({ length: shown }, (_, i) => {
        const rest = i === shown - 1 && n > max ? n - max + 1 : 0;
        return <UnitCard key={i} k="legionaries" name="Escuadra" corner={ROLE_SIGN['Línea']} count={rest ? `×${rest}` : undefined} title={rest ? `${rest} escuadras más` : 'Escuadra de legionarios'} />;
      })}
    </>
  );
}

/** Ficha de sistema: guarnición como en los Total War — defensas y legiones acuarteladas en bandejas de cartas. */
export function GuarnicionBox({ g, s, onWar }: { g: GState; s: Sys; onWar: () => void }) {
  const [msg, setMsg] = useState('');
  const [, bump] = useState(0);
  const d = gu(g).def[s.id] ?? {};
  const legs = gu(g).legions.filter((l) => l.recruited && !l.fleet && l.at === s.id);
  const bat = obras(g).sys[s.id]?.bateria ?? 0;
  const act = (r: string | null, ok: string) => (sfx.click(r ? 'deny' : 'build'), setMsg(r ?? ok), bump((x) => x + 1));
  return (
    <div className="space-y-1.5 text-[12px]" data-tour="guarnicion">
      <UnitTray
        title={
          <>
            🧱 Guarnición <span className="normal-case tracking-normal text-red-100">· defensa {defenseOf(g, s.id)}</span>
          </>
        }
        right={
          <button onClick={onWar} className="text-sky-300 hover:underline">
            legiones ▸
          </button>
        }
      >
        {DEF_ORDER.map((k) => {
          const lvl = d[k] ?? 0;
          const why = defBlock(g, s.id, k);
          return (
            <UnitCard
              key={k}
              dir="defensas"
              k={k}
              name={DEFS[k].name}
              sign={DEFS[k].sign}
              count={`${lvl}/${DEF_MAX}`}
              bar={lvl / DEF_MAX}
              barColor="#f59e0b"
              dim={!lvl}
              title={`${DEFS[k].name} · nivel ${lvl}/${DEF_MAX}\n${DEFS[k].text}`}
              footer={
                lvl < DEF_MAX ? (
                  <button
                    disabled={!!why}
                    title={why ?? `Nivel ${lvl + 1}: ${bagText(defCost(k, lvl + 1))}`}
                    onClick={() => act(buildDef(s.id, k), `${DEFS[k].name} reforzados.`)}
                    className={`${btn} w-full border-red-500/40 text-red-100 hover:bg-red-900/40`}
                  >
                    ＋
                  </button>
                ) : (
                  <span className="text-[10px] text-amber-300">máx.</span>
                )
              }
            />
          );
        })}
        <UnitCard
          dir="edificios"
          k="bateria"
          name="Batería orbital"
          sign="🛰"
          count={`${bat}/${OBRAS.bateria.max}`}
          bar={bat / OBRAS.bateria.max}
          barColor="#f59e0b"
          dim={!bat}
          title={`Batería orbital · nivel ${bat}/${OBRAS.bateria.max}\nSe levanta en Obras.`}
          footer={<span className="text-[10px] text-slate-500">obras</span>}
        />
      </UnitTray>
      {legs.map((l) => (
        <UnitTray key={l.id} tone="sky" title={<>⚔ {l.name}</>} right={`${legionPts(l)} pts · +${(legionPts(l) / 250).toFixed(1)} defensa`}>
          <LegionCards l={l} />
        </UnitTray>
      ))}
      <div className="text-[10px] text-slate-500">Cuanta más defensa, menos saquean, más se desgastan los asediadores y más fuerza necesitan para conquistarlo.</div>
      {msg && <div className="text-[11px] text-sky-200">{msg}</div>}
    </div>
  );
}

/** Bodega de tropas de una flota: la legión a bordo y las escuadras sueltas, en cartas. */
export function TroopTray({ g, f }: { g: GState; f: Fleet }) {
  const l = f.legion ? legionById(g, f.legion) : undefined;
  const loose = f.troops - (l ? legionSquads(l) : 0);
  return (
    <UnitTray tone="sky" title="🪖 A bordo" right={`${f.troops}/${troopCap(f)} escuadras de bodega`} empty="Bodegas vacías.">
      {l && <LegionCards l={l} />}
      <SquadCards n={loose} />
    </UnitTray>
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
          🪖 Legión a bordo: <b>{l.name}</b> ({legionPts(l)} pts · {legionSquads(l)} escuadras de bodega)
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
