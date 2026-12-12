// Paneles de megaproyectos y políticas de sector, separados de Galaxia.tsx (MANT-01).
import { L } from '../i18n';
import { buildRelay, DYSON_STAGES, dysonBlock, dysonFx, JUMP_COST, jumpBlock, mega, readyRelays, RELAY_COST, RELAY_TURNS, relayBlock, relayJump, relayReady, startDyson, startTerra, TERRA, TERRA_ORDER, terraBlock } from './galaxia/megaproyectos';
import { availablePolicies, efText, policiesAt, policyActive, policySlots, POLICY_DELAY, usoById } from './galaxia/tecnologia';
import { assignPolicy } from './galaxia/empireo';
import { useState } from 'react';
import * as sfx from './sfx';
import { type Sys } from './galaxia/gen';
import { bagText, galaxy, type GState } from './galaxia/estado';
import { type Fleet } from './galaxia/flotas';
import { has } from './galaxia/empireo';

/** Políticas del sector (rama de Gobierno): ranuras, asamblea y derogación. */
export function SectorPolicies({ g, s }: { g: GState; s: Sys }) {
  const [msg, setMsg] = useState('');
  const slots = policySlots(g, s.id);
  const cur = policiesAt(g, s.id);
  const avail = availablePolicies(g).filter((u) => !cur.some((p) => p.id === u.id));
  if (!slots && !cur.length) return null;
  if (!availablePolicies(g).length)
    return (
      <div className="text-[11px] text-slate-500">
        ⚖ {L(`Políticas del sector: ${slots} ranura${slots > 1 ? 's' : ''} (investiga la rama de Gobierno en el Empíreo).`, `Sector policies: ${slots} slot${slots > 1 ? 's' : ''} (research the Government branch in the Empyrean).`)}
      </div>
    );
  return (
    <div className="rounded-lg border border-amber-700/30 bg-amber-950/10 p-1.5 text-[11px]" data-tour="politicas-sector">
      <div className="font-bold text-amber-200">
        ⚖ {L('Políticas del sector', 'Sector policies')} ({cur.length}/{slots})
      </div>
      {cur.map((p) => {
        const u = usoById(g, p.id);
        const on = policyActive(g, p);
        return (
          <div key={p.id} className="flex items-center gap-1">
            <span className={on ? 'text-emerald-300' : 'text-amber-300'}>{on ? '●' : '◌'}</span>
            <span className="flex-1" title={u?.texto}>
              <b>{u?.nombre ?? p.id}</b> <span className="text-slate-400">{u?.efectos.map(efText).join(', ')}</span>
              {!on && (
                <span className="text-amber-300">
                  {' '}
                  · {L(`en asamblea ${p.since + POLICY_DELAY - g.turn} turno${p.since + POLICY_DELAY - g.turn > 1 ? 's' : ''}`, `in assembly ${p.since + POLICY_DELAY - g.turn} turn${p.since + POLICY_DELAY - g.turn > 1 ? 's' : ''}`)}
                </span>
              )}
            </span>
            <button onClick={() => setMsg(assignPolicy(s.id, p.id, false) ?? L('Derogada.', 'Repealed.'))} className="text-slate-500 hover:text-red-300" title={L('Derogar', 'Repeal')}>
              ✕
            </button>
          </div>
        );
      })}
      {cur.length < slots && avail.length > 0 && (
        <select
          value=""
          onChange={(e) => {
            const r = assignPolicy(s.id, e.target.value, true);
            sfx.click(r ? 'deny' : 'build');
            setMsg(r ?? L(`⚖ Aprobada: surte efecto en ${POLICY_DELAY} turnos de asamblea.`, `⚖ Approved: takes effect in ${POLICY_DELAY} assembly turns.`));
          }}
          className="mt-0.5 w-full rounded border border-white/20 bg-black/60 px-1 py-0.5"
        >
          <option value="">{L('＋ Aprobar una política…', '＋ Approve a policy…')}</option>
          {avail.map((u) => (
            <option key={u.id} value={u.id}>
              {u.nombre} ({u.efectos.map(efText).join(', ')})
            </option>
          ))}
        </select>
      )}
      {msg && <div className="text-sky-200">{msg}</div>}
    </div>
  );
}

/** Relés y sondeo automático en la ficha de una flota (fase 6). */
export function FleetMega({ g, f }: { g: GState; f: Fleet }) {
  const [msg, setMsg] = useState('');
  const m = mega(g);
  const relays = relayReady(g, f.at) ? readyRelays(g).filter((x) => x !== f.at) : [];
  if (!relays.length && !m.jumps[f.id]) return null;
  return (
    <div className="flex flex-wrap items-center gap-1 text-[11px]">
      {m.jumps[f.id] && (
        <span className="text-cyan-300">
          ⚡ {L(`Saltará a ${galaxy(g).byId[m.jumps[f.id]].name} al acabar el turno.`, `Will jump to ${galaxy(g).byId[m.jumps[f.id]].name} at end of turn.`)}
        </span>
      )}
      {!m.jumps[f.id] &&
        relays.map((r) => (
          <button
            key={r}
            disabled={!!jumpBlock(g, f, r)}
            title={jumpBlock(g, f, r) ?? L(`Salta en un turno (quema ${bagText(JUMP_COST)} de este sector)`, `Jumps in one turn (burns ${bagText(JUMP_COST)} from this sector)`)}
            onClick={() => (sfx.click('build'), setMsg(relayJump(f.id, r) ?? L(`⚡ Salto a ${galaxy(g).byId[r].name} preparado.`, `⚡ Jump to ${galaxy(g).byId[r].name} prepared.`)))}
            className="rounded border border-cyan-500/50 px-1.5 py-0.5 text-cyan-100 hover:bg-cyan-900/40 disabled:opacity-35"
          >
            ⚡ {L('Relé', 'Relay')} → {galaxy(g).byId[r].name}
          </button>
        ))}
      {msg && <span className="text-sky-200">{msg}</span>}
    </div>
  );
}

/** Megaproyectos y terraformación en un sector tuyo (fase 6). */
export function MegaPanel({ g, s }: { g: GState; s: Sys }) {
  const [msg, setMsg] = useState('');
  const m = mega(g);
  const d = m.dyson;
  const hasT = (id: string) => has(id, g);
  const r = m.relays[s.id];
  const terraTech = TERRA_ORDER.some((k) => hasT(TERRA[k].tech));
  const showD = hasT('proyecto_dyson_oscura') && (!d || d.sys === s.id);
  const showR = hasT('reles_transporte');
  const running = Object.entries(m.terra).filter(([k]) => k.startsWith(`${s.id}:`));
  if (!showD && !showR && !terraTech && !running.length) return null;
  const act = (res: string | null, ok: string) => (sfx.click(res ? 'deny' : 'build'), setMsg(res ?? ok));
  const btn = 'rounded border px-1.5 py-0.5 text-[11px] disabled:opacity-35';
  const perTurn = (b: Record<string, number | undefined>, n: number) => bagText(Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.ceil((v ?? 0) / n)])));
  return (
    <div className="space-y-1 rounded-lg border border-orange-700/40 bg-orange-950/15 p-1.5 text-[11px]" data-tour="megaproyectos">
      <div className="font-bold text-orange-200">🏗 {L('Megaproyectos y terraformación', 'Megaprojects & terraforming')}</div>
      {showD &&
        (d ? (
          <div>
            ☀ <b>{L('Esfera de Dyson Oscura', 'Dark Dyson Sphere')}</b>: {L('etapa', 'stage')} {d.stage}/{DYSON_STAGES.length}
            {d.stage < DYSON_STAGES.length && (
              <>
                {' '}
                · {DYSON_STAGES[d.stage].name} {d.prog}/{DYSON_STAGES[d.stage].turns} t · {L('consume', 'consumes')} {perTurn(DYSON_STAGES[d.stage].cost, DYSON_STAGES[d.stage].turns)}{' '}
                {L('por turno', 'per turn')}
                {d.stalled && <span className="text-red-300"> · ⏸ {L('parada:', 'stalled:')} {d.stalled}</span>}
              </>
            )}
            <div className="text-slate-400">
              {L(
                `Da ahora: +${dysonFx(d.stage).sector.industria} % industria y +${dysonFx(d.stage).sector.extraccion} % extracción aquí; +${dysonFx(d.stage).global.conocimiento} % conocimiento y +${dysonFx(d.stage).global.casco} % blindaje en todo el imperio.`,
                `Current bonus: +${dysonFx(d.stage).sector.industria}% industry & +${dysonFx(d.stage).sector.extraccion}% extraction here; +${dysonFx(d.stage).global.conocimiento}% research & +${dysonFx(d.stage).global.casco}% hull empire-wide.`,
              )}
            </div>
          </div>
        ) : (
          <button
            disabled={!!dysonBlock(g, s.id)}
            title={dysonBlock(g, s.id) ?? L('Cuatro etapas que consumen el almacén de este sector turno a turno, con una nave de construcción en órbita', 'Four stages consuming this sector’s stockpile turn by turn, with a construction ship in orbit')}
            onClick={() => act(startDyson(s.id), L('☀ La esfera empieza a cerrarse sobre la estrella.', '☀ The sphere begins to enclose the star.'))}
            className={`${btn} border-orange-500/60 text-orange-100`}
          >
            ☀ {L('Iniciar la Esfera de Dyson Oscura aquí', 'Begin Dark Dyson Sphere here')} ({DYSON_STAGES.length} {L('etapas', 'stages')} · {DYSON_STAGES.reduce((a, x) => a + x.turns, 0)}{' '}
            {L('turnos', 'turns')})
          </button>
        ))}
      {showR &&
        (r ? (
          <div>
            ⚡ {L('Relé de transporte', 'Transport relay')}{' '}
            {r.left
              ? L(`en obras: ${r.left} turno${r.left > 1 ? 's' : ''} (con nave de construcción en órbita)`, `under construction: ${r.left} turn${r.left > 1 ? 's' : ''} (with construction ship in orbit)`)
              : L('listo: las flotas paradas aquí pueden saltar a otro relé', 'ready: stationed fleets can jump to another relay')}
          </div>
        ) : (
          <button
            disabled={!!relayBlock(g, s.id)}
            title={relayBlock(g, s.id) ?? L('Se paga turno a turno con el almacén del sector y una nave de construcción en órbita', 'Paid turn by turn from sector stockpile with a construction ship in orbit')}
            onClick={() => act(buildRelay(s.id), L('⚡ Obras del relé en marcha.', '⚡ Relay construction underway.'))}
            className={`${btn} border-cyan-500/60 text-cyan-100`}
          >
            ⚡ {L('Levantar relé', 'Build relay')} ({bagText(RELAY_COST)} · {RELAY_TURNS} {L('turnos', 'turns')})
          </button>
        ))}
      {(terraTech || running.length > 0) &&
        s.bodies
          .filter((b) => b.kind === 'planeta')
          .map((b) => {
            const cur = m.terra[`${s.id}:${b.id}`];
            const done = m.done[`${s.id}:${b.id}`] ?? [];
            const opts = TERRA_ORDER.filter((k) => hasT(TERRA[k].tech) && !done.includes(k));
            return (
              <div key={b.id} className="flex flex-wrap items-center gap-1">
                <span className="text-slate-300">
                  🌍 {b.name} <span className="text-slate-500">(hab. {b.habit})</span>
                  {done.length > 0 && <span className="text-emerald-300"> · {done.map((k) => TERRA[k].sign).join('')}</span>}
                </span>
                {cur ? (
                  <span className="text-emerald-200">
                    {TERRA[cur.kind].sign} {TERRA[cur.kind].name} {cur.prog}/{TERRA[cur.kind].turns} t{cur.stalled && <span className="text-red-300"> · ⏸ {L('faltan', 'missing')} {cur.stalled}</span>}
                  </span>
                ) : (
                  opts.map((k) => (
                    <button
                      key={k}
                      disabled={!!terraBlock(g, s.id, b, k)}
                      title={`${TERRA[k].text}\n${L(`Consume ${bagText(TERRA[k].cost)} en ${TERRA[k].turns} turnos (del almacén del sector).`, `Consumes ${bagText(TERRA[k].cost)} over ${TERRA[k].turns} turns (from sector stockpile).`)}${terraBlock(g, s.id, b, k) ? `\n${terraBlock(g, s.id, b, k)}` : ''}`}
                      onClick={() => act(startTerra(s.id, b.id, k), `${TERRA[k].sign} ${TERRA[k].name} ${L('en marcha.', 'underway.')}`)}
                      className={`${btn} border-emerald-500/50 text-emerald-100`}
                    >
                      {TERRA[k].sign} {TERRA[k].name}
                    </button>
                  ))
                )}
              </div>
            );
          })}
      {msg && <div className="text-sky-200">{msg}</div>}
    </div>
  );
}
