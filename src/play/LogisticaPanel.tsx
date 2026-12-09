// 📦 Logística del sistema: piratería, sitios descubiertos, puestos avanzados, atalayas, suministro y descontento.
import Foto from './Foto';
import { useEffect, useState } from 'react';
import { L, useLang } from '../i18n';
import * as sfx from './sfx';
import { bagText, ownerOf, type GRes, type GState } from './galaxia/estado';
import type { Sys } from './galaxia/gen';
import { buildersAt, eco, network } from './galaxia/economia';
import {
  fortCost,
  fortify,
  fortifyBlock,
  knownSite,
  lg,
  piracyPressure,
  POST_COST,
  SITE_INFO,
  startTask,
  startWork,
  suppression,
  taskBlock,
  WATCH_COST,
  OUTPOST_COST,
  OUTPOST_TURNS,
  WATCH_SUPPLY,
  workBlock,
} from './galaxia/logistica';

export default function LogisticaPanel({ g, s }: { g: GState; s: Sys }) {
  useLang();
  const [msg, setMsg] = useState('');
  useEffect(() => setMsg(''), [s.id]);
  const L_st = lg(g);
  const own = ownerOf(g, s.id);
  const site = knownSite(g, s.id);
  const pres = piracyPressure(g, s.id);
  const sup = suppression(g, s.id);
  const pir = Math.max(0, pres - sup);
  const task = L_st.tasks.find((t) => t.sys === s.id);
  const work = L_st.works.find((w) => w.sys === s.id);
  const post = L_st.posts[s.id];
  const watch = L_st.watch[s.id];
  const isolated = false; // (cada sector tiene ya su propio almacén: ver «Almacén del sector»)
  const local: Partial<Record<GRes, number>> = { ...(eco(g).stock[s.id] ?? {}) };
  for (const [k, v] of Object.entries(L_st.store[s.id] ?? {})) local[k as GRes] = (local[k as GRes] ?? 0) + (v ?? 0);
  const btn = 'rounded border px-1.5 py-0.5 text-[11px] disabled:opacity-35';
  const act = (r: string | null, ok: string) => (sfx.click(r ? 'deny' : 'build'), setMsg(r ?? ok));
  const showWatch = own === 'libre' && !watch && buildersAt(g, s.id) > 0;
  if (!site && !post && !watch && !work && !showWatch && own !== 'anarquia') return null;
  return (
    <div className="space-y-1 rounded-lg border border-white/10 bg-black/30 p-2 text-[12px]" data-tour="logistica">
      <div className="text-[11px] uppercase tracking-wider text-slate-400">{L('📦 Logística y piratería', '📦 Logistics & Piracy')}</div>
      {g.turn >= 4 && (own === 'anarquia' || post || watch) && (
        <div
          title={L(
            `Presión pirata ${pres} (cercanía a la zona muerta, riqueza acumulada, tiempo) − supresión ${sup} (naves de batalla aquí y a medias en los vecinos, baterías, atalaya, defensas del puesto)`,
            `Pirate pressure ${pres} (proximity to dead zone, stored wealth, time) − suppression ${sup} (warships here and half in neighbors, batteries, watchtower, post defenses)`,
          )}
        >
          {L('☠ Piratería', '☠ Piracy')} <b className={pir ? 'text-red-300' : 'text-emerald-300'}>{pir}</b>
          <span className="text-slate-500">
            {' '}
            ({L('presión', 'pressure')} {pres} − {L('supresión', 'suppression')} {sup})
          </span>
          {pir > 0 && (
            <div className="text-[11px] text-amber-300">
              {L('Aparca aquí (o en un vecino) naves de batalla: cada clase tiene su índice de supresión.', 'Station warships here (or in a neighbor): each ship class has its own suppression rating.')}
            </div>
          )}
        </div>
      )}
      {g.turn < 4 && own === 'anarquia' && <div className="text-[11px] text-slate-500">{L('☠ Los piratas empiezan a moverse en el turno 4.', '☠ Pirates begin roaming on turn 4.')}</div>}
      {isolated && (
        <div className="rounded border border-amber-700/40 bg-amber-950/20 p-1 text-[11px]">
          {L('⚓ Fuera de tu red: vive de lo que produce y de lo que le traen los convoyes.', '⚓ Outside your network: lives off local output and what convoys deliver.')}
          <div className="text-slate-300">
            {L('Almacén:', 'Warehouse:')} {bagText(Object.fromEntries(Object.entries(local).filter(([, v]) => v))) || L('vacío', 'empty')}
          </div>
          <div className="text-slate-400">
            {L('Monta un convoy (flota con cargueros → «Convoy»): trae lo producido y, a la vuelta, le lleva comida, agua y bienes.', 'Set up a convoy (fleet with freighters → “Convoy”): brings output back and delivers food, water, and goods.')}
          </div>
        </div>
      )}
      {(L_st.unrest[s.id] ?? 0) > 0 && (
        <div className="text-[11px] text-red-300">
          {L('😠 Descontento', '😠 Unrest')} {Math.round((L_st.unrest[s.id] ?? 0) * 10) / 10}/4{L_st.short[s.id]?.length ? ` · ${L('falta', 'lacks')} ${L_st.short[s.id].join(', ')}` : ''}:{' '}
          {L('al llegar a 4, la gente emigra.', 'at 4, people emigrate.')}
        </div>
      )}
      {site && (
        <div className="rounded border border-fuchsia-700/40 bg-fuchsia-950/20 p-1">
          <div>
            <Foto dir="defensas" k={site.kind} sign={SITE_INFO[site.kind].sign} name={SITE_INFO[site.kind].name} className="mr-1 inline-flex h-10 w-10 align-middle" />{' '}
            <b>{SITE_INFO[site.kind].name}</b>{' '}
            {site.done && <span className="text-emerald-300">· {site.kind === 'ruinas' ? L('excavadas', 'excavated') : L('estudiado', 'studied')}</span>}
          </div>
          <div className="text-[11px] text-slate-400">{SITE_INFO[site.kind].text}</div>
          {task ? (
            <div className="text-[11px] text-amber-300">
              🔬 {task.kind === 'excavar' ? L('Excavando', 'Excavating') : L('Estudiando', 'Studying')}: {task.left} {L(`turno${task.left > 1 ? 's' : ''}`, `turn${task.left > 1 ? 's' : ''}`)}
            </div>
          ) : (
            !site.done && (
              <button
                disabled={!!taskBlock(g, s.id)}
                title={taskBlock(g, s.id) ?? ''}
                onClick={() => act(startTask(s.id), L('La expedición se pone a trabajar.', 'The expedition gets to work.'))}
                className={`${btn} border-fuchsia-500/50 text-fuchsia-100`}
              >
                🔬 {site.kind === 'ruinas' ? L('Excavar las ruinas', 'Excavate ruins') : L('Estudiar el punto', 'Study anomaly')}
              </button>
            )
          )}
          {site.kind === 'punto' && site.done && !post && !work && (
            <button
              disabled={!!workBlock(g, s.id, 'puesto')}
              title={workBlock(g, s.id, 'puesto') ?? ''}
              onClick={() => act(startWork(s.id, 'puesto'), L('Obras del puesto en marcha.', 'Outpost construction started.'))}
              className={`${btn} ml-1 border-sky-500/50 text-sky-100`}
            >
              {L('🛰 Puesto de investigación', '🛰 Research Post')} ({bagText(POST_COST)})
            </button>
          )}
        </div>
      )}
      {post && (
        <div className="flex flex-wrap items-center gap-2">
          <span>
            <Foto dir="defensas" k="puesto" sign="🛰" name={L('Puesto de investigación', 'Research Post')} className="mr-1 inline-flex h-8 w-8 align-middle" />{' '}
            {L('Puesto avanzado:', 'Forward post:')} +{6 + post.def} 🔮/{L('turno', 'turn')} · {L('defensa', 'defense')} <b>{post.def}</b>/3
          </span>
          {post.def < 3 && (
            <button
              disabled={!!fortifyBlock(g, s.id)}
              title={fortifyBlock(g, s.id) ?? ''}
              onClick={() => act(fortify(s.id), L('Defensas reforzadas.', 'Defenses reinforced.'))}
              className={`${btn} ml-auto border-red-500/50 text-red-100`}
            >
              {L('🛡 Fortificar', '🛡 Fortify')} ({bagText(fortCost(post.def))})
            </button>
          )}
        </div>
      )}
      {watch && (
        <div className={watch.hungry ? 'text-amber-300' : ''}>
          <Foto dir="defensas" k="atalaya" sign="🗼" name={L('Atalaya', 'Watchtower')} className="mr-1 inline-flex h-8 w-8 align-middle" />{' '}
          {L(`Atalaya: ve a 2 saltos · consume ${bagText(WATCH_SUPPLY)}/turno`, `Watchtower: sees 2 jumps · consumes ${bagText(WATCH_SUPPLY)}/turn`)}
          {watch.hungry
            ? L(` · ${watch.hungry} turno${watch.hungry > 1 ? 's' : ''} sin suministro (a los 4 deserta)`, ` · ${watch.hungry} turn${watch.hungry > 1 ? 's' : ''} unsupplied (abandons at 4)`)
            : L(' · abastecida', ' · supplied')}
          <div className="text-[11px] text-slate-400">{L('Se abastece sola si está junto a tu red; si no, mándale un convoy.', 'Supplied automatically if adjacent to your network; otherwise send a convoy.')}</div>
        </div>
      )}
      {work && (
        <div className="text-[11px] text-amber-300">
          ⚒ {work.kind === 'puesto' ? L('Puesto', 'Research Post') : work.kind === 'avanzada' ? L('Puesto de avanzada', 'Forward Outpost') : L('Atalaya', 'Watchtower')}{' '}
          {L('en obras:', 'under construction:')} {work.left} {L(`turno${work.left > 1 ? 's' : ''}`, `turn${work.left > 1 ? 's' : ''}`)}
          {!buildersAt(g, s.id) && L(' (parada: falta la nave de construcción)', ' (halted: construction ship missing)')}
        </div>
      )}
      {own === 'libre' && buildersAt(g, s.id) > 0 && !work && (
        <button
          disabled={!!workBlock(g, s.id, 'avanzada')}
          title={workBlock(g, s.id, 'avanzada') ?? L('Reclama el sector sin colonizarlo: estaciones mineras y centros disformes, nada de edificios planetarios.', 'Claims the sector without colonizing: mining stations and warp centers, no planetary buildings.')}
          onClick={() => act(startWork(s.id, 'avanzada'), L(`Obras del puesto de avanzada en marcha (${OUTPOST_TURNS} turnos con la nave de construcción aquí).`, `Forward outpost construction started (${OUTPOST_TURNS} turns with the construction ship here).`))}
          className={`${btn} border-orange-500/50 text-orange-100`}
        >
          {L('🏗 Puesto de avanzada', '🏗 Forward Outpost')} ({bagText(OUTPOST_COST)} · {OUTPOST_TURNS} {L('turnos', 'turns')})
        </button>
      )}
      {showWatch && !work && (
        <button
          disabled={!!workBlock(g, s.id, 'atalaya')}
          title={workBlock(g, s.id, 'atalaya') ?? ''}
          onClick={() => act(startWork(s.id, 'atalaya'), L('Obras de la atalaya en marcha.', 'Watchtower construction started.'))}
          className={`${btn} border-amber-500/50 text-amber-100`}
        >
          {L('🗼 Levantar atalaya', '🗼 Build Watchtower')} ({bagText(WATCH_COST)})
        </button>
      )}
      {msg && <div className="text-[11px] text-sky-200">{msg}</div>}
    </div>
  );
}
void network;
