// 📦 Logística del sistema: piratería, sitios descubiertos, puestos avanzados, atalayas, suministro y descontento.
import Foto from './Foto';
import { useEffect, useState } from 'react';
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
  const [msg, setMsg] = useState('');
  useEffect(() => setMsg(''), [s.id]);
  const L = lg(g);
  const own = ownerOf(g, s.id);
  const site = knownSite(g, s.id);
  const pres = piracyPressure(g, s.id);
  const sup = suppression(g, s.id);
  const pir = Math.max(0, pres - sup);
  const task = L.tasks.find((t) => t.sys === s.id);
  const work = L.works.find((w) => w.sys === s.id);
  const post = L.posts[s.id];
  const watch = L.watch[s.id];
  const isolated = false; // (cada sector tiene ya su propio almacén: ver «Almacén del sector»)
  const local: Partial<Record<GRes, number>> = { ...(eco(g).stock[s.id] ?? {}) };
  for (const [k, v] of Object.entries(L.store[s.id] ?? {})) local[k as GRes] = (local[k as GRes] ?? 0) + (v ?? 0);
  const btn = 'rounded border px-1.5 py-0.5 text-[11px] disabled:opacity-35';
  const act = (r: string | null, ok: string) => (sfx.click(r ? 'deny' : 'build'), setMsg(r ?? ok));
  const showWatch = own === 'libre' && !watch && buildersAt(g, s.id) > 0;
  if (!site && !post && !watch && !work && !showWatch && own !== 'anarquia') return null;
  return (
    <div className="space-y-1 rounded-lg border border-white/10 bg-black/30 p-2 text-[12px]" data-tour="logistica">
      <div className="text-[11px] uppercase tracking-wider text-slate-400">📦 Logística y piratería</div>
      {g.turn >= 4 && (own === 'anarquia' || post || watch) && (
        <div
          title={`Presión pirata ${pres} (cercanía a la zona muerta, riqueza acumulada, tiempo) − supresión ${sup} (naves de batalla aquí y a medias en los vecinos, baterías, atalaya, defensas del puesto)`}
        >
          ☠ Piratería <b className={pir ? 'text-red-300' : 'text-emerald-300'}>{pir}</b>
          <span className="text-slate-500">
            {' '}
            (presión {pres} − supresión {sup})
          </span>
          {pir > 0 && <div className="text-[11px] text-amber-300">Aparca aquí (o en un vecino) naves de batalla: cada clase tiene su índice de supresión.</div>}
        </div>
      )}
      {g.turn < 4 && own === 'anarquia' && <div className="text-[11px] text-slate-500">☠ Los piratas empiezan a moverse en el turno 4.</div>}
      {isolated && (
        <div className="rounded border border-amber-700/40 bg-amber-950/20 p-1 text-[11px]">
          ⚓ Fuera de tu red: vive de lo que produce y de lo que le traen los convoyes.
          <div className="text-slate-300">Almacén: {bagText(Object.fromEntries(Object.entries(local).filter(([, v]) => v))) || 'vacío'}</div>
          <div className="text-slate-400">Monta un convoy (flota con cargueros → «Convoy»): trae lo producido y, a la vuelta, le lleva comida, agua y bienes.</div>
        </div>
      )}
      {(L.unrest[s.id] ?? 0) > 0 && (
        <div className="text-[11px] text-red-300">
          😠 Descontento {Math.round((L.unrest[s.id] ?? 0) * 10) / 10}/4{L.short[s.id]?.length ? ` · falta ${L.short[s.id].join(', ')}` : ''}: al llegar a 4, la gente emigra.
        </div>
      )}
      {site && (
        <div className="rounded border border-fuchsia-700/40 bg-fuchsia-950/20 p-1">
          <div>
            <Foto dir="defensas" k={site.kind} sign={SITE_INFO[site.kind].sign} name={SITE_INFO[site.kind].name} className="mr-1 inline-flex h-10 w-10 align-middle" />{' '}
            <b>{SITE_INFO[site.kind].name}</b> {site.done && <span className="text-emerald-300">· {site.kind === 'ruinas' ? 'excavadas' : 'estudiado'}</span>}
          </div>
          <div className="text-[11px] text-slate-400">{SITE_INFO[site.kind].text}</div>
          {task ? (
            <div className="text-[11px] text-amber-300">
              🔬 {task.kind === 'excavar' ? 'Excavando' : 'Estudiando'}: {task.left} turno{task.left > 1 ? 's' : ''}
            </div>
          ) : (
            !site.done && (
              <button
                disabled={!!taskBlock(g, s.id)}
                title={taskBlock(g, s.id) ?? ''}
                onClick={() => act(startTask(s.id), 'La expedición se pone a trabajar.')}
                className={`${btn} border-fuchsia-500/50 text-fuchsia-100`}
              >
                🔬 {site.kind === 'ruinas' ? 'Excavar las ruinas' : 'Estudiar el punto'}
              </button>
            )
          )}
          {site.kind === 'punto' && site.done && !post && !work && (
            <button
              disabled={!!workBlock(g, s.id, 'puesto')}
              title={workBlock(g, s.id, 'puesto') ?? ''}
              onClick={() => act(startWork(s.id, 'puesto'), 'Obras del puesto en marcha.')}
              className={`${btn} ml-1 border-sky-500/50 text-sky-100`}
            >
              🛰 Puesto de investigación ({bagText(POST_COST)})
            </button>
          )}
        </div>
      )}
      {post && (
        <div className="flex flex-wrap items-center gap-2">
          <span>
            <Foto dir="defensas" k="puesto" sign="🛰" name="Puesto de investigación" className="mr-1 inline-flex h-8 w-8 align-middle" /> Puesto avanzado: +{6 + post.def} 🔮/turno · defensa{' '}
            <b>{post.def}</b>/3
          </span>
          {post.def < 3 && (
            <button
              disabled={!!fortifyBlock(g, s.id)}
              title={fortifyBlock(g, s.id) ?? ''}
              onClick={() => act(fortify(s.id), 'Defensas reforzadas.')}
              className={`${btn} ml-auto border-red-500/50 text-red-100`}
            >
              🛡 Fortificar ({bagText(fortCost(post.def))})
            </button>
          )}
        </div>
      )}
      {watch && (
        <div className={watch.hungry ? 'text-amber-300' : ''}>
          <Foto dir="defensas" k="atalaya" sign="🗼" name="Atalaya" className="mr-1 inline-flex h-8 w-8 align-middle" /> Atalaya: ve a 2 saltos · consume {bagText(WATCH_SUPPLY)}/turno
          {watch.hungry ? ` · ${watch.hungry} turno${watch.hungry > 1 ? 's' : ''} sin suministro (a los 4 deserta)` : ' · abastecida'}
          <div className="text-[11px] text-slate-400">Se abastece sola si está junto a tu red; si no, mándale un convoy.</div>
        </div>
      )}
      {work && (
        <div className="text-[11px] text-amber-300">
          ⚒ {work.kind === 'puesto' ? 'Puesto' : work.kind === 'avanzada' ? 'Puesto de avanzada' : 'Atalaya'} en obras: {work.left} turno{work.left > 1 ? 's' : ''}
          {!buildersAt(g, s.id) && ' (parada: falta la nave de construcción)'}
        </div>
      )}
      {own === 'libre' && buildersAt(g, s.id) > 0 && !work && (
        <button
          disabled={!!workBlock(g, s.id, 'avanzada')}
          title={workBlock(g, s.id, 'avanzada') ?? 'Reclama el sector sin colonizarlo: estaciones mineras y centros disformes, nada de edificios planetarios.'}
          onClick={() => act(startWork(s.id, 'avanzada'), `Obras del puesto de avanzada en marcha (${OUTPOST_TURNS} turnos con la nave de construcción aquí).`)}
          className={`${btn} border-orange-500/50 text-orange-100`}
        >
          🏗 Puesto de avanzada ({bagText(OUTPOST_COST)} · {OUTPOST_TURNS} turnos)
        </button>
      )}
      {showWatch && !work && (
        <button
          disabled={!!workBlock(g, s.id, 'atalaya')}
          title={workBlock(g, s.id, 'atalaya') ?? ''}
          onClick={() => act(startWork(s.id, 'atalaya'), 'Obras de la atalaya en marcha.')}
          className={`${btn} border-amber-500/50 text-amber-100`}
        >
          🗼 Levantar atalaya ({bagText(WATCH_COST)})
        </button>
      )}
      {msg && <div className="text-[11px] text-sky-200">{msg}</div>}
    </div>
  );
}
