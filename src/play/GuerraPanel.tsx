// 🛡 GUERRA: el creador de legiones (1.000/2.000/3.000 puntos, con fotos), el embarque de legiones, el taller naval
// y un resumen de las guarniciones.
import Foto from './Foto';
import { useState } from 'react';
import * as sfx from './sfx';
import UnitPhoto from './UnitPhoto';
import { UnitTray } from './UnitCards';
import VetTree from './Legion';
import { LegionCards } from './GuerraBits';
import Galeria from './Galeria';
import { bagText, galaxy, ownerOf, type GState } from './galaxia/estado';
import { fmt } from './galaxia/escala';
import { fl, SHIP_ORDER, SHIPS, type ShipCls } from './galaxia/flotas';
import {
  addEntry,
  callTransport,
  defenseOf,
  deleteLegion,
  embarkLegion,
  entryPts,
  gu,
  legionCost,
  legionErrors,
  legionLabor,
  legionPts,
  legionSquads,
  newLegion,
  recruitBlock,
  barr,
  barrBlock,
  legionTurns,
  recruitLegion,
  removeEntry,
  renameLegion,
  ROLE_ORDER,
  setCap,
  setEntry,
  sheet,
  SHEETS,
  transportsHere,
  transportsNear,
  type Legion,
} from './galaxia/guerra';
import { deleteTpl, HULL_SLOTS, newTpl, renameTpl, setSlot, SLOT_INFO, SLOT_ORDER, ta, tplCost, type Slot } from './galaxia/taller';

type Tab = 'legiones' | 'veteranos' | 'taller' | 'guarnicion' | 'galeria';

export default function GuerraPanel({ g, onClose, onSys, onFleet }: { g: GState; onClose: () => void; onSys: (id: string) => void; onFleet: (id: string) => void }) {
  const [tab, setTab] = useState<Tab>('legiones');
  const [sel, setSel] = useState<string | null>(gu(g).legions[0]?.id ?? null);
  const [tsel, setTsel] = useState<string | null>(ta(g).tpl[0]?.id ?? null);
  const [msg, setMsg] = useState('');
  const [, bump] = useState(0);
  const refresh = () => bump((x) => x + 1);
  const run = (r: string | null, ok = '') => (sfx.click(r ? 'deny' : 'build'), setMsg(r ?? ok), refresh());
  const legs = gu(g).legions;
  const l = legs.find((x) => x.id === sel);
  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/70 p-3" onClick={onClose}>
      <div className="flex max-h-[94vh] w-[min(1150px,100%)] flex-col rounded-xl border border-red-700/50 bg-[#0D0607] text-slate-100 shadow-2xl" onClick={(ev) => ev.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-2">
          <div className="font-display text-lg font-bold uppercase tracking-widest text-red-300">🛡 Guerra</div>
          <div className="text-[12px] text-slate-400">Legiones, veteranos, taller naval y guarniciones</div>
          <button onClick={onClose} className="ml-auto rounded px-2 py-0.5 text-slate-400 hover:bg-white/10">
            ✕
          </button>
        </div>
        <div className="flex gap-1 border-b border-white/10 px-3 pt-2">
          {(
            [
              ['legiones', '⚔ Legiones'],
              ['veteranos', '🎖 Veteranos'],
              ['taller', '🔧 Taller naval'],
              ['guarnicion', '🧱 Guarniciones'],
              ['galeria', '📷 Galería'],
            ] as [Tab, string][]
          ).map(([id, name]) => (
            <button
              key={id}
              role="tab"
              data-tour={`guerra-${id}`}
              onClick={() => setTab(id)}
              className={`rounded-t px-3 py-1 text-[12px] font-bold ${tab === id ? 'bg-red-900/50 text-red-100' : 'text-slate-400 hover:text-white'}`}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3 text-[13px]">
          {tab === 'legiones' && (
            <div className="flex gap-3">
              <div className="w-56 shrink-0 space-y-1">
                {legs.map((x) => (
                  <button
                    key={x.id}
                    onClick={() => setSel(x.id)}
                    className={`w-full rounded border px-2 py-1 text-left text-[12px] ${x.id === sel ? 'border-red-500 bg-red-950/50' : 'border-white/10 hover:bg-white/5'}`}
                  >
                    <b>{x.name}</b>
                    <div className="text-slate-400">
                      {legionPts(x)}/{x.cap} pts · {x.recruited ? (x.training ? '🏰 en cuarteles' : x.fleet ? '🚀 embarcada' : `📍 ${x.at ? galaxy(g).byId[x.at].name : '—'}`) : '✎ borrador'}
                    </div>
                  </button>
                ))}
                <div className="flex gap-1 pt-1">
                  {([1000, 2000, 3000] as const).map((c) => (
                    <button
                      key={c}
                      onClick={() => (run(newLegion(c)), setSel(gu(g).legions.at(-1)?.id ?? null))}
                      className="flex-1 rounded border border-red-600/50 px-1 py-0.5 text-[11px] text-red-100 hover:bg-red-900/40"
                    >
                      ＋ {c / 1000}k
                    </button>
                  ))}
                </div>
                <div className="text-[11px] text-slate-500">Crea una legión de 1.000, 2.000 o 3.000 puntos, llénala de unidades y recrútala en Roca Negra.</div>
              </div>
              <div className="min-w-0 flex-1">{l ? <LegionEditor g={g} l={l} run={run} onFleet={onFleet} /> : <div className="text-slate-400">Crea tu primera legión.</div>}</div>
            </div>
          )}
          {tab === 'galeria' && <Galeria />}
          {tab === 'veteranos' && <VetTree />}
          {tab === 'taller' && <Taller g={g} sel={tsel} setSel={setTsel} run={run} />}
          {tab === 'guarnicion' && (
            <div className="space-y-1.5">
              <div className="text-[12px] text-slate-400">
                La defensa de cada mundo (búnkeres, antiaéreos, escudo, minas, batería orbital y legiones de guarnición) desgasta a los asediadores, reduce los saqueos y hace falta más fuerza para
                conquistarlo. Se construye en la ficha de cada sistema.
              </div>
              {galaxy(g)
                .systems.filter((s) => ownerOf(g, s.id) === 'anarquia')
                .map((s) => {
                  const here = legs.filter((x) => x.recruited && !x.fleet && x.at === s.id);
                  return (
                    <UnitTray
                      key={s.id}
                      tone={here.length ? 'sky' : 'red'}
                      title={
                        <button onClick={() => (onSys(s.id), onClose())} className="uppercase hover:underline" title="Abrir el sistema">
                          {s.name} ▸
                        </button>
                      }
                      right={`🛡 Defensa ${defenseOf(g, s.id)}${here.length ? ` · ${here.map((x) => x.name).join(' · ')}` : ''}`}
                      empty="Sin legiones acuarteladas: solo las defensas del mundo."
                    >
                      {here.map((x) => (
                        <LegionCards key={x.id} l={x} />
                      ))}
                    </UnitTray>
                  );
                })}
            </div>
          )}
          {msg && <div className="mt-2 rounded border border-sky-700/40 bg-sky-950/20 px-3 py-1 text-[12px] text-sky-200">{msg}</div>}
        </div>
      </div>
    </div>
  );
}

function LegionEditor({ g, l, run, onFleet }: { g: GState; l: Legion; run: (r: string | null, ok?: string) => void; onFleet: (id: string) => void }) {
  const [adding, setAdding] = useState(false);
  const [embark, setEmbark] = useState<string | null>(null);
  const pts = legionPts(l);
  const errs = legionErrors(l);
  const rb = recruitBlock(g, l) ?? barrBlock(g);
  const here = l.recruited && l.at ? transportsHere(g, l) : [];
  const near = l.recruited && l.at ? transportsNear(g, l) : [];
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={l.name}
          onChange={(e) => run(renameLegion(l.id, e.target.value))}
          className="w-64 rounded border border-white/15 bg-black/40 px-2 py-0.5 font-display text-[15px] font-bold text-red-200"
        />
        {([1000, 2000, 3000] as const).map((c) => (
          <button key={c} onClick={() => run(setCap(l.id, c))} className={`rounded px-2 py-0.5 text-[11px] ${l.cap === c ? 'bg-red-800 text-white' : 'border border-white/15 text-slate-300'}`}>
            {c} pts
          </button>
        ))}
        <span className={`font-mono ${pts > l.cap ? 'text-red-400' : 'text-emerald-300'}`}>
          {pts}/{l.cap}
        </span>
        <span className="text-[12px] text-slate-400">· ocupa {legionSquads(l)} escuadras de bodega</span>
        {!l.fleet && (
          <button onClick={() => run(deleteLegion(l.id), 'Legión disuelta.')} className="ml-auto text-[11px] text-slate-500 hover:text-red-300">
            disolver
          </button>
        )}
      </div>
      <div className="h-1.5 overflow-hidden rounded bg-white/10">
        <div className="h-full" style={{ width: `${Math.min(100, (100 * pts) / l.cap)}%`, background: pts > l.cap ? '#f87171' : '#ef4444' }} />
      </div>
      {/* unidades */}
      <div className="grid gap-2 lg:grid-cols-2">
        {l.entries.map((e) => {
          const s = sheet(e.key);
          if (!s) return null;
          return (
            <div key={e.uid} className="flex gap-2 rounded border border-white/10 bg-white/[0.03] p-2">
              <UnitPhoto unit={s.key} name={s.name} className="h-20 w-20" round={false} />
              <div className="min-w-0 flex-1 text-[12px]">
                <div className="flex items-center gap-1">
                  <button
                    title="Señor de la Guerra"
                    disabled={!s.character}
                    onClick={() => run(setEntry(l.id, e.uid, { warlord: true }))}
                    className={`${e.warlord ? 'text-amber-300' : 'text-slate-600'} disabled:opacity-20`}
                  >
                    ★
                  </button>
                  <b className="truncate">{s.name}</b>
                  {s.engine && <span className="rounded bg-red-900/60 px-1 text-[9px]">TU MINIATURA</span>}
                  <span className="ml-auto font-mono text-amber-200">{entryPts(e)} pts</span>
                  {!l.recruited && (
                    <button onClick={() => run(removeEntry(l.id, e.uid))} className="text-slate-500 hover:text-red-300">
                      ✕
                    </button>
                  )}
                </div>
                <div className="text-[10px] text-slate-400">
                  {s.role} · M {s.stats.M} T {s.stats.T} Sv {s.stats.Sv} W {s.stats.W} Ld {s.stats.Ld} OC {s.stats.OC}
                </div>
                {s.sizes.length > 1 && (
                  <div className="mt-0.5 flex gap-1">
                    {s.sizes.map((z) => (
                      <button
                        key={z.n}
                        disabled={l.recruited}
                        onClick={() => run(setEntry(l.id, e.uid, { size: z.n }))}
                        className={`rounded px-1 text-[10px] ${e.size === z.n ? 'bg-red-800' : 'border border-white/15'} disabled:opacity-40`}
                      >
                        ×{z.n} · {z.pts}
                      </button>
                    ))}
                  </div>
                )}
                {s.slots.map((sl) =>
                  s.engine ? (
                    <div
                      key={sl.name}
                      className="mt-0.5 text-[10px] text-slate-400"
                      title={sl.options.map((o) => `${o.name}: ${o.range} A${o.a} ${o.skill} F${o.s} FP${o.ap} D${o.d}${o.kw ? ` [${o.kw}]` : ''}`).join('\n')}
                    >
                      🔫 {sl.options.map((o) => o.name).join(' · ')} <span className="text-slate-600">(equipo en la Legión del Templo)</span>
                    </div>
                  ) : (
                    <label key={sl.name} className="mt-0.5 flex items-center gap-1 text-[10px]">
                      <span className="w-16 text-slate-400">{sl.name}</span>
                      <select value={e.gear[sl.name]} onChange={(ev) => run(setEntry(l.id, e.uid, { gear: { ...e.gear, [sl.name]: ev.target.value } }))} className="flex-1 rounded bg-black/60 px-1">
                        {sl.options.map((o) => (
                          <option key={o.name} value={o.name}>
                            {o.name} — {o.range} A{o.a} {o.skill} F{o.s} FP{o.ap} D{o.d}
                            {o.kw ? ` [${o.kw}]` : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                  ),
                )}
              </div>
            </div>
          );
        })}
      </div>
      {!l.recruited && (
        <button onClick={() => setAdding(!adding)} className="rounded border border-dashed border-red-500/50 px-3 py-1 text-[12px] text-red-200 hover:bg-red-950/40">
          ＋ Añadir unidad
        </button>
      )}
      {adding && !l.recruited && (
        <div className="space-y-1 rounded border border-red-800/50 bg-black/50 p-2">
          {ROLE_ORDER.map((role) => (
            <div key={role}>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">{role}</div>
              <div className="flex flex-wrap gap-1">
                {SHEETS()
                  .filter((s) => s.role === role)
                  .map((s) => (
                    <button
                      key={s.key}
                      onClick={() => run(addEntry(l.id, s.key))}
                      className="flex items-center gap-1 rounded border border-white/10 bg-white/[0.03] py-0.5 pl-0.5 pr-2 text-[11px] hover:border-red-500/60"
                    >
                      <UnitPhoto unit={s.key} name={s.name} className="h-7 w-7" />
                      {s.name} <span className="text-amber-200">{s.sizes[0].pts}</span>
                      {s.engine && <span className="text-[9px] text-red-300">★</span>}
                    </button>
                  ))}
              </div>
            </div>
          ))}
          <div className="text-[10px] text-slate-500">★ = tus miniaturas (juegan en el tablero; una de cada). El resto refuerza la legión en la galaxia (guarnición y poder).</div>
        </div>
      )}
      {errs.length > 0 && <div className="text-[12px] text-amber-300">⚠ {errs.join(' · ')}</div>}
      {!l.recruited ? (
        <div className="flex items-center gap-2">
          <button
            disabled={!!rb}
            title={rb ?? ''}
            onClick={() => run(recruitLegion(l.id), `🏰 ${l.name} entra en los cuarteles de Roca Negra: lista en ${legionTurns(l)} turnos.`)}
            className="rounded bg-red-700 px-3 py-1 font-bold hover:bg-red-600 disabled:opacity-35"
          >
            Reclutar en Roca Negra
          </button>
          <span className="text-[12px] text-slate-400">
            {bagText(legionCost(l))} · {fmt(legionLabor(l))} 👥 · 🏰 {legionTurns(l)} turnos de instrucción
          </span>
        </div>
      ) : l.training ? (
        <div className="rounded border border-amber-700/40 bg-amber-950/20 p-2 text-[12px] text-amber-200">
          🏰 En los cuarteles de Roca Negra:{' '}
          {barr(g).queue.findIndex((q) => q.id === l.id) < barr(g).lvl ? `lista en ${l.training} turno${l.training > 1 ? 's' : ''}` : 'esperando plaza (amplía los cuarteles)'}.
        </div>
      ) : l.fleet ? (
        <div className="rounded border border-sky-700/40 bg-sky-950/20 p-2 text-[12px]">
          🚀 Embarcada en <b>{fl(g).fleets.find((f) => f.id === l.fleet)?.name}</b>.{' '}
          <button onClick={() => onFleet(l.fleet!)} className="text-sky-300 underline">
            Ver la flota
          </button>{' '}
          (allí: «Desembarcar» en un mundo tuyo, o «Asalto planetario» en uno enemigo).
        </div>
      ) : (
        <div className="space-y-1 rounded border border-sky-700/40 bg-sky-950/20 p-2 text-[12px]" data-tour="embarcar-legion">
          <div>
            📍 En tierra en <b>{l.at ? galaxy(g).byId[l.at].name : '—'}</b> (guarnición). Necesita {legionSquads(l)} escuadras de bodega.
          </div>
          {!embark ? (
            <button onClick={() => setEmbark('?')} className="rounded bg-sky-800 px-3 py-1 font-bold hover:bg-sky-700">
              🪖 Embarcar Legión
            </button>
          ) : here.length ? (
            <div className="space-y-1">
              <div>Transportes en órbita con sitio:</div>
              {here.map((f) => (
                <label key={f.id} className="flex items-center gap-2">
                  <input type="radio" checked={embark === f.id} onChange={() => setEmbark(f.id)} />
                  {f.name}{' '}
                  <span className="text-slate-400">
                    (
                    {SHIP_ORDER.filter((c) => f.ships[c])
                      .map((c) => `${f.ships[c]} ${SHIPS[c].name.toLowerCase()}`)
                      .join(', ')}
                    )
                  </span>
                </label>
              ))}
              <button
                disabled={embark === '?'}
                onClick={() => (run(embarkLegion(l.id, embark), `🪖 ${l.name} a bordo. Ya puedes llevarla a la guerra.`), setEmbark(null))}
                className="rounded bg-sky-700 px-3 py-1 font-bold hover:bg-sky-600 disabled:opacity-35"
              >
                Confirmar Embarque
              </button>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="text-amber-300">
                ⚠ No hay ningún transporte en órbita con {legionSquads(l)} escuadras libres de bodega (lanzadera 2, barcaza 5, crucero de asalto 10; las cápsulas de abordaje del taller suman).
              </div>
              {near.length ? (
                near.map((f) => (
                  <div key={f.id} className="flex items-center gap-2">
                    🚀 {f.name} <span className="text-slate-400">en {galaxy(g).byId[f.at].name}</span>
                    <button
                      onClick={() => run(callTransport(f.id, l), `${f.name} pone rumbo a por la legión.`)}
                      className="rounded border border-sky-500/50 px-2 text-[11px] text-sky-100 hover:bg-sky-900/40"
                    >
                      Llamarla
                    </button>
                  </div>
                ))
              ) : (
                <div className="text-slate-400">Ninguna flota tuya puede llevarla: encarga una barcaza o un crucero de asalto en un astillero.</div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Taller({ g, sel, setSel, run }: { g: GState; sel: string | null; setSel: (id: string) => void; run: (r: string | null, ok?: string) => void }) {
  const tpls = ta(g).tpl;
  const t = tpls.find((x) => x.id === sel);
  const [hull, setHull] = useState<ShipCls>('corbeta');
  return (
    <div className="flex gap-3">
      <div className="w-60 shrink-0 space-y-1">
        {tpls.map((x) => (
          <button
            key={x.id}
            onClick={() => setSel(x.id)}
            className={`w-full rounded border px-2 py-1 text-left text-[12px] ${x.id === sel ? 'border-red-500 bg-red-950/50' : 'border-white/10 hover:bg-white/5'}`}
          >
            <b>{x.name}</b>
            <div className="text-slate-400">
              {SHIPS[x.hull].name} · {x.slots.map((s) => SLOT_INFO[s].sign).join('') || 'sin módulos'}
            </div>
          </button>
        ))}
        <div className="flex gap-1 pt-1">
          <select value={hull} onChange={(e) => setHull(e.target.value as ShipCls)} className="flex-1 rounded bg-black/60 px-1 text-[11px]">
            {SHIP_ORDER.map((c) => (
              <option key={c} value={c}>
                {SHIPS[c].name} ({HULL_SLOTS[c]} huecos)
              </option>
            ))}
          </select>
          <button onClick={() => (run(newTpl(hull)), setSel(ta(g).tpl.at(-1)?.id ?? ''))} className="rounded border border-red-600/50 px-2 text-[11px] text-red-100 hover:bg-red-900/40">
            ＋ Plantilla
          </button>
        </div>
        <div className="text-[11px] text-slate-500">Diseña subclases: cada casco tiene sus huecos. Luego, en el astillero, encarga naves con la plantilla o reacondiciona una flota.</div>
      </div>
      <div className="min-w-0 flex-1">
        {!t ? (
          <div className="text-slate-400">Crea una plantilla.</div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <input
                value={t.name}
                onChange={(e) => run(renameTpl(t.id, e.target.value))}
                className="w-72 rounded border border-white/15 bg-black/40 px-2 py-0.5 font-display text-[15px] font-bold text-red-200"
              />
              <Foto dir="naves" k={t.hull} sign="🚀" name={SHIPS[t.hull].name} className="h-10 w-14" />
              <span className="text-slate-400">{SHIPS[t.hull].name}</span>
              <button onClick={() => run(deleteTpl(t.id))} className="ml-auto text-[11px] text-slate-500 hover:text-red-300">
                borrar
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: HULL_SLOTS[t.hull] }, (_, i) => {
                const s = t.slots[i];
                return (
                  <div key={i} className={`w-40 rounded border p-1.5 text-[11px] ${s ? 'border-red-600/60 bg-red-950/30' : 'border-dashed border-white/20'}`}>
                    <div className="flex items-center gap-1 text-slate-500">
                      <Foto dir="modulos" k={s ?? 'vacio'} sign={s ? SLOT_INFO[s].sign : '·'} name={s ? SLOT_INFO[s].name : 'vacío'} className="h-8 w-8" label={!!s} /> Hueco {i + 1}
                    </div>
                    <select value={s ?? ''} onChange={(e) => run(setSlot(t.id, s ? i : t.slots.length, (e.target.value || null) as Slot | null))} className="w-full rounded bg-black/60 px-1">
                      <option value="">— vacío —</option>
                      {SLOT_ORDER.filter((k) => SHIPS[t.hull].kind !== 'civil' || SLOT_INFO[k].civil).map((k) => (
                        <option key={k} value={k}>
                          {SLOT_INFO[k].sign} {SLOT_INFO[k].name}
                        </option>
                      ))}
                    </select>
                    {s && <div className="mt-0.5 text-slate-400">{SLOT_INFO[s].text}</div>}
                  </div>
                );
              })}
            </div>
            <div className="text-[12px]">
              Coste por nave: casco {bagText(SHIPS[t.hull].cost)} + módulos <b className="text-amber-200">{bagText(tplCost(t)) || 'nada'}</b>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
