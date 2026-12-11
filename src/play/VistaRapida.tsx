// 📊 Vista rápida del Trono Anarquista: todo lo que sabes de un vistazo (recursos, investigación, sistemas, flotas,
// obras, diplomacia y pendientes). Pulsar un sistema o una flota te lleva a él en el mapa.
import type { ReactNode } from 'react';
import { L, useLang } from '../i18n';
import { galaxy, GRES, GRES_INFO, mineSys, type GState } from './galaxia/estado';
import { fmt } from './galaxia/escala';
import { economy, queueOf, INST } from './galaxia/economia';
import { fl, shipCount, SHIPS, SHIP_ORDER } from './galaxia/flotas';
import { pol } from './galaxia/politica';
import { emp, researchNow, techById } from './galaxia/empireo';
import { dip, LEADER, RIVALS, TREATY_INFO } from './galaxia/diplomacia';
import { gu, legionPts } from './galaxia/guerra';
import { st as llamaSt, llamaSystems } from './galaxia/llama';

function Caja({ t, n, children, open = true }: { t: string; n?: number | string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="rounded-lg border border-red-900/50 bg-black/55">
      <summary className="flex cursor-pointer items-center gap-2 px-2.5 py-1.5 font-display text-[12px] font-bold uppercase tracking-widest text-red-300">
        {t}
        {n !== undefined && <span className="ml-auto font-mono text-[11px] font-normal text-slate-400">{n}</span>}
      </summary>
      <div className="space-y-1 px-2.5 pb-2 text-[12px]">{children}</div>
    </details>
  );
}

export default function VistaRapida({ g, onSys, onFleet }: { g: GState; onSys: (id: string) => void; onFleet: (id: string) => void }) {
  useLang();
  const gal = galaxy(g);
  const e = economy(g);
  const p = pol(g);
  const now = researchNow(g);
  const mine = mineSys(g);
  const fleets = fl(g).fleets;
  const jobs = queueOf(g);
  const yards = Object.entries(fl(g).yards).flatMap(([sys, y]) => y.queue.map((b) => ({ sys, cls: b.cls, left: b.left })));
  const legs = gu(g).legions.filter((l) => l.recruited);
  const name = (id?: string) => (id && gal.byId[id]?.name) || '—';
  const pend = p.missions.filter((m) => m.state === 'activa');
  const calls = dip(g).calls.filter((c) => c.state === 'pendiente' && !c.mine);
  return (
    <div className="space-y-2">
      <Caja t={L('💰 Recursos', '💰 Resources')}>
        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
          {GRES.map((k) => {
            const net = e.net[k] ?? 0;
            return (
              <div key={k} className="flex items-center gap-1 whitespace-nowrap">
                <span>{GRES_INFO[k].sign}</span>
                <span className="truncate text-slate-400">{GRES_INFO[k].name}</span>
                <b className="ml-auto font-mono" style={{ color: GRES_INFO[k].color }}>
                  {fmt(g.res[k] ?? 0)}
                </b>
                <span className={`w-12 text-right font-mono text-[10px] ${net > 0 ? 'text-emerald-400' : net < 0 ? 'text-red-400' : 'text-slate-600'}`}>{net > 0 ? `+${fmt(net)}` : net ? fmt(net) : '·'}</span>
              </div>
            );
          })}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3 border-t border-white/10 pt-1 text-slate-300">
          <span>👥 {fmt(e.laborFree)} {L('libres', 'free')}</span>
          <span>👑 {p.respect}</span>
          <span>🚨 {g.threat}</span>
          <span>
            ⚙ {L('mantenimiento', 'upkeep')} {fmt(e.upkeep)}
          </span>
        </div>
      </Caja>

      <Caja t={L('🔮 Investigación', '🔮 Research')} n={L(`${emp(g).techs.length} hechas`, `${emp(g).techs.length} done`)}>
        {now ? (
          <>
            <div className="flex items-center gap-2">
              <b className="text-violet-200">{now.tech.name}</b>
              <span className="ml-auto font-mono text-[11px] text-slate-400">
                {now.prog}/{now.cost} {now.eta ? `· ~${now.eta} t` : ''}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-gradient-to-r from-violet-700 to-fuchsia-400" style={{ width: `${Math.min(100, (100 * now.prog) / now.cost)}%` }} />
            </div>
          </>
        ) : (
          <div className="text-amber-300">{L('⚠ Nada en curso: el conocimiento se pudre.', '⚠ Nothing in progress: lore is rotting.')}</div>
        )}
        {!!emp(g).queue?.length && (
          <div className="text-slate-400">
            {L('En cola', 'Queued')}: {emp(g).queue!.map((id) => techById[id]?.name ?? id).join(' · ')}
          </div>
        )}
      </Caja>

      <Caja t={L('🪐 Sistemas', '🪐 Systems')} n={mine.length}>
        {mine.map((s) => {
          const pop = s.bodies.reduce((a, b) => a + (b.pop || 0), 0);
          const gov = p.gov[s.id];
          const nj = jobs.filter((j) => j.sys === s.id).length;
          return (
            <button key={s.id} onClick={() => onSys(s.id)} className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left hover:bg-red-950/50">
              <span className="truncate font-bold text-slate-100">{s.name}</span>
              {s.id === gal.home && <span className="text-[10px] text-red-300">♛</span>}
              <span className="ml-auto whitespace-nowrap text-[11px] text-slate-400">
                {pop ? `👥 ${pop}M` : ''} {gov ? `· ${gov.ok ? '✓' : '✗'} ${gov.loyalty}` : ''} {nj ? `· 🛠 ${nj}` : ''}
              </span>
            </button>
          );
        })}
      </Caja>

      <Caja t={L('⚓ Flotas', '⚓ Fleets')} n={fleets.length}>
        {fleets.map((f) => {
          const kinds = SHIP_ORDER.filter((c) => f.ships[c]).map((c) => `${f.ships[c]} ${SHIPS[c].name}`);
          const what = f.convoy ? L(`📦 convoy ${name(f.convoy.a)} ⇄ ${name(f.convoy.b)}`, `📦 convoy ${name(f.convoy.a)} ⇄ ${name(f.convoy.b)}`) : f.colon ? L(`🌱 a colonizar ${name(f.colon.sys)}`, `🌱 colonizing ${name(f.colon.sys)}`) : f.path.length ? `➜ ${name(f.path[f.path.length - 1])}` : f.wait ? `⏸ ${f.wait}` : L('en espera', 'idle');
          return (
            <button key={f.id} onClick={() => onFleet(f.id)} className="block w-full rounded px-1 py-0.5 text-left hover:bg-red-950/50" title={kinds.join(', ')}>
              <div className="flex items-center gap-2">
                <span className="truncate font-bold text-slate-100">{f.name}</span>
                <span className="ml-auto whitespace-nowrap text-[11px] text-slate-400">
                  {shipCount(f)} 🚀 · {name(f.at)}
                  {(f.hull ?? 100) < 100 ? <span className="text-red-400"> · {f.hull}%</span> : null}
                  {f.troops ? ` · ⚔ ${f.troops}` : ''}
                </span>
              </div>
              <div className="truncate text-[11px] text-slate-500">{what}</div>
            </button>
          );
        })}
        {legs.length > 0 && (
          <div className="border-t border-white/10 pt-1 text-slate-400">
            ⚔ {L('Legiones', 'Legions')}: {legs.map((l) => `${l.name} (${legionPts(l)} pts, ${l.fleet ? L('embarcada', 'embarked') : name(l.at)})`).join(' · ')}
          </div>
        )}
      </Caja>

      <Caja t={L('🛠 Obras y astilleros', '🛠 Works and shipyards')} n={jobs.length + yards.length}>
        {jobs.length + yards.length === 0 && <div className="text-slate-500">{L('Nada en marcha.', 'Nothing underway.')}</div>}
        {jobs.map((j) => (
          <div key={j.id} className="flex gap-2">
            <span className="truncate">
              {INST[j.k].sign} {INST[j.k].name}
            </span>
            <span className="ml-auto whitespace-nowrap text-[11px] text-slate-400">
              {name(j.sys)} · {j.wait ? L('📦 esperando materiales', '📦 awaiting materials') : `${j.left} t`}
            </span>
          </div>
        ))}
        {yards.map((y, i) => (
          <div key={i} className="flex gap-2">
            <span className="truncate">🚀 {SHIPS[y.cls].name}</span>
            <span className="ml-auto whitespace-nowrap text-[11px] text-slate-400">
              {name(y.sys)} · {y.left} t
            </span>
          </div>
        ))}
      </Caja>

      <Caja t={L('🌍 Diplomacia', '🌍 Diplomacy')}>
        {RIVALS.map((f) => {
          const r = dip(g).rel[f];
          return (
            <div key={f} className="flex items-center gap-2">
              <span style={{ color: LEADER[f].color }}>
                {LEADER[f].sign} {LEADER[f].name}
              </span>
              <span className="ml-auto whitespace-nowrap text-[11px]" style={{ color: TREATY_INFO[r.treaty].color }}>
                {r.contact ? `${TREATY_INFO[r.treaty].name} · ${r.att}` : L('sin contacto', 'no contact')}
              </span>
            </div>
          );
        })}
        <div className="flex items-center gap-2 text-orange-300">
          🔥 {L('Llama Negra (aliada)', 'Black Flame (ally)')}
          <span className="ml-auto text-[11px]">
            {L('favor', 'favor')} {llamaSt(g).favor} · {llamaSystems(g).length} {L('mundos', 'worlds')}
          </span>
        </div>
      </Caja>

      <Caja t={L('📜 Pendientes', '📜 Pending')} n={pend.length + p.synd.length + calls.length}>
        {calls.map((c) => (
          <div key={c.id} className="text-red-200">
            📡 {L('Propuesta de', 'Offer from')} {LEADER[c.fac].name}
          </div>
        ))}
        {p.synd.map((d, i) => (
          <div key={`s${i}`}>
            ✊ {d.synd}: {d.text} <span className="text-[11px] text-slate-400">({d.until - g.turn} t)</span>
          </div>
        ))}
        {pend.map((m, i) => (
          <div key={`m${i}`}>
            🎯 {m.title} <span className="text-[11px] text-slate-400">({m.until - g.turn} t)</span>
          </div>
        ))}
        {pend.length + p.synd.length + calls.length === 0 && <div className="text-slate-500">{L('Nada pendiente.', 'Nothing pending.')}</div>}
      </Caja>
    </div>
  );
}
