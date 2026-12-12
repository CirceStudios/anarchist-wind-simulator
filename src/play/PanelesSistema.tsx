// Suministros y economía de un sistema, separados de Galaxia.tsx (MANT-01).
import { L } from '../i18n';
import { useState } from 'react';
import * as sfx from './sfx';
import { assignSupply, supplyPlan, waitingAt } from './galaxia/suministro';
import { type Sys } from './galaxia/gen';
import { bagText, galaxy, GRES_INFO, type GState } from './galaxia/estado';
import { fl } from './galaxia/flotas';
import { queueOf, INST, relayLinked, ordersAt, cancelOrders, resText, sysFlow, sysOutput } from './galaxia/economia';
import { fmt } from './galaxia/escala';

/** 📦 Obras sin materiales en este sistema: qué falta, quién lo trae y en cuántos turnos; sin convoy, asignar un transporte libre. */
export function SupplyBox({ g, s }: { g: GState; s: Sys }) {
  const [msg, setMsg] = useState('');
  const [, bump] = useState(0);
  const need = waitingAt(g, s.id);
  if (!Object.keys(need).length && !msg) return null;
  const jobs = queueOf(g).filter((j) => j.sys === s.id && j.wait);
  const p = supplyPlan(g, s.id, need);
  return (
    <div className="space-y-1 rounded-lg border border-sky-700/50 bg-sky-950/25 p-1.5 text-[11px] text-sky-100">
      <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">📦 {L('Obras esperando materiales', 'Builds awaiting materials')}</div>
      {jobs.length > 0 && (
        <div className="text-slate-300">
          {jobs.map((j) => `${INST[j.k].sign} ${INST[j.k].name}${j.lvl > 1 ? ` ${L('nv', 'lv')} ${j.lvl}` : ''}`).join(' · ')}
        </div>
      )}
      {Object.keys(p.miss).length ? (
        <>
          <div>
            {L('Faltan', 'Missing')}: <b>{bagText(p.miss)}</b>
          </div>
          <div className={p.turns === null ? 'text-red-300' : 'text-sky-200'}>
            {p.turns !== null ? L(`⏱ Llega en ~${p.turns} turno${p.turns === 1 ? '' : 's'}: `, `⏱ Arrives in ~${p.turns} turn${p.turns === 1 ? '' : 's'}: `) : '⛔ '}
            {p.how}
          </div>
        </>
      ) : (
        <div className="text-emerald-300">{p.how}</div>
      )}
      {p.warn && <div className="text-amber-300">{p.warn}</div>}
      {p.free.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {p.free.slice(0, 4).map(({ f, turns }) => (
            <button
              key={f.id}
              onClick={() => {
                const err = assignSupply(f.id, s.id);
                sfx.click(err ? 'deny' : 'build');
                setMsg(err ? `⚠ ${err}` : L(`🚚 ${f.name} hace ahora de convoy Roca Negra ⇄ ${s.name}: carga en Roca Negra lo que falta y lo trae.`, `🚚 ${f.name} now runs a convoy Black Rock ⇄ ${s.name}: it loads what is missing and brings it.`));
                bump((x) => x + 1);
              }}
              title={L('Convierte este transporte en convoy entre Roca Negra y este sector (llevará y traerá solo lo que sobra y lo que falta).', 'Turns this transport into a convoy between Black Rock and this sector (it hauls surpluses and shortages automatically).')}
              className="rounded border border-sky-500/60 bg-sky-900/40 px-1.5 py-0.5 text-sky-100 hover:bg-sky-800/60"
            >
              🚚 {L('Asignar', 'Assign')} {f.name} <span className="text-sky-300/80">({galaxy(g).byId[f.at].name}{turns !== null ? ` · ~${turns} t` : ''})</span>
            </button>
          ))}
        </div>
      )}
      {msg && <div className="text-emerald-200">{msg}</div>}
    </div>
  );
}
export function SysEconomy({ g, s }: { g: GState; s: Sys }) {
  const [tab, setTab] = useState<'prod' | 'alm'>('prod');
  const o = sysOutput(g, s);
  const f = sysFlow(g, s.id);
  const low = f.rows.filter((r) => r.runway !== null && r.runway <= 5);
  const convoys = fl(g).fleets.filter((x) => x.convoy && (x.convoy.a === s.id || x.convoy.b === s.id));
  const ord = ordersAt(g, s.id);
  const hasOrd = Object.values(ord).some((v) => v);
  const tb = (id: 'prod' | 'alm', label: string) => (
    <button onClick={() => setTab(id)} className={`rounded px-2 py-0.5 ${tab === id ? 'bg-emerald-800/60 text-emerald-100' : 'text-slate-400 hover:text-white'}`}>
      {label}
    </button>
  );
  return (
    <div className="rounded-lg border border-emerald-700/30 bg-emerald-950/20 p-1.5 text-[11px]" data-tour="almacen">
      <div className="mb-1 flex items-center gap-1">
        {tb('prod', L('🏭 Producción', '🏭 Output'))}
        {tb('alm', L(`📦 Almacén del sector${low.length ? ' ⚠' : ''}`, `📦 Sector stockpile${low.length ? ' ⚠' : ''}`))}
      </div>
      {tab === 'prod' ? (
        <>
          <div>
            🏭 {L('Produce:', 'Produces:')} <span className="text-emerald-300">{resText(o.out) || L('nada aún', 'nothing yet')}</span>
            {o.workers > 0 && <span className="text-emerald-300"> · +{fmt(o.workers)} 👥</span>}
          </div>
          {resText(o.eats) && (
            <div>
              🍽 {L('Consume:', 'Consumes:')} <span className="text-orange-300">{resText(o.eats).replace(/\+/g, '−')}</span>
            </div>
          )}
          <div className="text-slate-400">
            {s.id === galaxy(g).home
              ? L('Capital: su almacén es la reserva de la barra de arriba.', 'Capital: its stockpile is the reserve shown in the top bar.')
              : L('Lo producido se queda en el almacén de este sector. El oro va al tesoro común.', 'Output stays in this sector’s stockpile. Gold goes to the shared treasury.')}
          </div>
        </>
      ) : (
        <>
          <div className="mb-0.5 text-slate-400">{L(`Capacidad: ${fmt(f.cap)} por recurso (los silos la amplían)`, `Capacity: ${fmt(f.cap)} per resource (silos expand it)`)}</div>
          <table className="w-full">
            <tbody>
              {f.rows
                .filter((r) => r.have || r.out || r.eats)
                .map((r) => (
                  <tr key={r.k} className={r.runway !== null && r.runway <= 5 ? 'text-red-300' : ''}>
                    <td>
                      {GRES_INFO[r.k].sign} {GRES_INFO[r.k].name}
                    </td>
                    <td className="text-right font-mono">{fmt(r.have)}</td>
                    <td className={`text-right font-mono ${r.net > 0 ? 'text-emerald-400' : r.net < 0 ? 'text-red-400' : 'text-slate-500'}`}>
                      {r.net > 0 ? '+' : ''}
                      {r.net ? fmt(r.net) : '·'}
                    </td>
                    <td className="text-right text-[10px]">{r.runway !== null ? (r.runway ? `${r.runway} t` : L('¡agotado!', 'depleted!')) : r.have >= f.cap ? L('lleno', 'full') : ''}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          {!f.rows.some((r) => r.have || r.out || r.eats) && <div className="text-slate-500">{L('Vacío.', 'Empty.')}</div>}
          <div className="mt-1 text-slate-400">
            {relayLinked(g).includes(s.id)
              ? L(
                  '🛰 Conectado a la red de relés: lo que sobra va solo a Roca Negra y recibe de allí lo que le falta. No necesita convoy; los sectores vecinos sin relé pueden mandar aquí sus convoyes.',
                  '🛰 Linked to relay network: surpluses flow automatically to Black Rock and shortages arrive from there. No convoy needed; neighboring sectors without relays can send convoys here.',
                )
              : convoys.length
                ? L(
                    `🚚 Convoyes: ${convoys.map((x) => x.name).join(', ')}. Llevan solos lo que aquí sobra y traen lo que falta.`,
                    `🚚 Convoys: ${convoys.map((x) => x.name).join(', ')}. They automatically haul surpluses away and deliver what is missing.`,
                  )
                : s.id === galaxy(g).home
                  ? L('Monta convoyes hacia tus otros sectores: llevan y traen solos según lo que necesita cada uno.', 'Set up convoys to your other sectors: they haul surpluses and shortages automatically.')
                  : L(
                      'Sin convoy: este sector solo tiene lo que produce. Monta uno (flota con cargueros → «Convoy») para traerle lo que le falta y llevarte lo que le sobra.',
                      'No convoy: this sector only has what it produces. Set one up (fleet with freighters → “Convoy”) to deliver shortages and haul away surpluses.',
                    )}
          </div>
        </>
      )}
      {hasOrd && (
        <div className="mt-1 flex items-center gap-1 rounded border border-sky-700/40 bg-sky-950/30 px-1.5 py-0.5 text-sky-100">
          <span className="flex-1">
            📦 {L('Pedido para obras:', 'Build request:')} {bagText(ord)}
            {convoys.length ? L(' · los convoyes lo traen', ' · convoys will bring it') : L(' · ⚠ sin convoy que lo traiga', ' · ⚠ no convoy to deliver it')}
          </span>
          <button onClick={() => cancelOrders(s.id)} title={L('Cancelar el pedido', 'Cancel request')} className="text-slate-400 hover:text-red-300">
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
