// ⚔ LA LEGIÓN: tus unidades con nombre, su rango, su Marca, el árbol de mejoras de cuatro ramas y los Caídos.
import { useEffect, useState } from 'react';
import { L, useLang } from '../i18n';
import { GOD_INFO, GODS, onTemple, RIVAL } from './templo';
import { FX, TREE } from './vetFx';
import {
  canMark,
  freePoints,
  fxName,
  legion,
  MARK_FAVOR,
  markLabel,
  nextXp,
  rankOf,
  RANK_XP,
  RANKS,
  revive,
  reviveCost,
  setMark,
  takeUp,
  unitName,
  UNIT_IDS,
  upState,
  warp,
  legionIds,
} from './veteranos';

function useTick() {
  const [, set] = useState(0);
  useEffect(() => onTemple(() => set((n) => n + 1)), []);
}

const STATE_STYLE: Record<ReturnType<typeof upState>, string> = {
  tiene: 'border-amber-400/70 bg-amber-500/15 text-amber-100',
  disponible: 'border-emerald-400/70 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/25 cursor-pointer animate-pulse',
  rango: 'border-white/15 bg-black/30 text-slate-400',
  bloqueada: 'border-white/10 bg-black/30 text-slate-500',
  cerrada: 'border-white/5 bg-black/20 text-slate-600 opacity-50',
};
const stateHint = (st: ReturnType<typeof upState>) =>
  ({
    tiene: L('ya la tiene', 'already owned'),
    disponible: L('disponible: pulsa para tomarla', 'available: click to take'),
    rango: L('necesita más rango o un punto de mejora', 'needs higher rank or an upgrade point'),
    bloqueada: L('primero la mejora anterior de la rama', 'requires previous upgrade in this branch'),
    cerrada: L('rama cerrada: no lleva la Marca de este dios', 'branch locked: does not bear this god’s Mark'),
  })[st];

function Tree({ id }: { id: string }) {
  useLang();
  const u = legion()[id];
  return (
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {GODS.map((g) => {
        const i = GOD_INFO[g];
        const closed = !!u.mark && u.mark !== g;
        return (
          <div key={g} className={`rounded-lg border p-2 ${closed ? 'opacity-40' : ''}`} style={{ borderColor: `${i.color}55` }}>
            <div className="mb-1.5 flex items-center gap-1 font-display text-xs font-bold uppercase tracking-wider" style={{ color: i.color }}>
              {i.sign} {i.name}
              {closed && <span className="ml-auto text-[9px] text-slate-500">{u.mark === RIVAL[g] ? L('rival: cerrada', 'rival: locked') : L('cerrada', 'locked')}</span>}
            </div>
            {canMark(u) && (
              <button
                onClick={() => setMark(id, g)}
                className="mb-1.5 w-full rounded-md border px-2 py-1 text-[11px] font-bold hover:bg-white/10"
                style={{ borderColor: i.color, color: i.color }}
                title={L(`+${MARK_FAVOR} favor de ${i.name}, −${MARK_FAVOR} de ${GOD_INFO[RIVAL[g]].name}`, `+${MARK_FAVOR} ${i.name} favor, −${MARK_FAVOR} ${GOD_INFO[RIVAL[g]].name}`)}
              >
                {L('Recibir su Marca', 'Receive Mark')}
              </button>
            )}
            <div className="space-y-1">
              {TREE[g].map((k, tier) => {
                const st = upState(u, k);
                return (
                  <div key={k} onClick={() => st === 'disponible' && takeUp(id, k)} className={`rounded-md border px-2 py-1 text-[11px] ${STATE_STYLE[st]}`} title={stateHint(st)}>
                    <div className="flex items-baseline gap-1">
                      <span className="font-bold">{FX[k].name}</span>
                      <span className="ml-auto text-[9px] text-slate-500">{RANKS[tier + 1]}</span>
                    </div>
                    <div className="text-[10px] opacity-80">{FX[k].text}</div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function Legion() {
  useLang();
  useTick();
  const leg = legion();
  const [sel, setSel] = useState<string>(UNIT_IDS[0]);
  const [msg, setMsg] = useState('');
  const u = leg[sel];
  const r = rankOf(u.xp);
  const nx = nextXp(u.xp);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-violet-500/30 bg-violet-950/20 px-3 py-2">
        <div className="font-display text-sm font-bold uppercase tracking-wider text-violet-200">🌀 {L('Disformidad', 'Warp')}: {warp()}</div>
        <div className="text-[12px] text-slate-400">
          {L('Se gana en cada batalla (más si vences o pactas). Resucita a tus Caídos; en la Cruzada, levantará estructuras.', 'Earned every battle (more for victories or pacts). Revives your Fallen; in the Crusade, builds structures.')}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {legionIds().map((id) => {
          const v = leg[id];
          const rk = rankOf(v.xp);
          const n = nextXp(v.xp);
          const pts = freePoints(v);
          return (
            <button
              key={id}
              onClick={() => setSel(id)}
              className={`rounded-xl border p-2 text-left transition ${sel === id ? 'border-amber-400/70 bg-amber-500/10' : 'border-white/10 bg-black/30 hover:bg-white/5'} ${v.fallen ? 'grayscale' : ''}`}
            >
              <div className="flex items-center gap-1">
                <span className="truncate text-sm font-bold">{unitName(id)}</span>
                {v.mark && <span title={markLabel(v.mark)}>{GOD_INFO[v.mark].sign}</span>}
                {pts > 0 && !v.fallen && <span className="ml-auto rounded bg-emerald-600 px-1 text-[10px] font-bold">+{pts}</span>}
              </div>
              <div className="text-[11px] text-slate-400">{v.fallen ? L('☠ Caído', '☠ Fallen') : RANKS[rk]}</div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-amber-400" style={{ width: `${n ? ((v.xp - RANK_XP[rk]) / (n - RANK_XP[rk])) * 100 : 100}%` }} />
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                {v.xp} {L('PX', 'XP')}{n ? ` / ${n}` : L(' · máximo', ' · max')} · {v.battles} {L('batallas', 'battles')}
              </div>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-white/10 bg-black/40 p-3">
        <div className="mb-2 flex flex-wrap items-baseline gap-2">
          <div className="font-display text-lg font-bold uppercase tracking-wider text-amber-200">{unitName(sel)}</div>
          <div className="text-sm text-slate-300">
            {RANKS[r]} · {markLabel(u.mark)}
          </div>
          <div className="text-[12px] text-slate-500">
            {nx ? L(`${nx - u.xp} PX para ${RANKS[r + 1]}`, `${nx - u.xp} XP for ${RANKS[r + 1]}`) : L('rango máximo', 'max rank')} · {L('puntos de mejora:', 'upgrade points:')} {Math.max(0, freePoints(u))} · {L('muertes:', 'deaths:')} {u.deaths}
          </div>
        </div>
        {u.fallen && (
          <div className="mb-2 flex flex-wrap items-center gap-3 rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-sm text-red-200">
            {L('☠ Caído en combate. Mientras tanto lucha en su lugar un reemplazo sin nombre, sin sus mejoras ni su gloria.', '☠ Fallen in battle. Meanwhile, a nameless replacement fights in their place, without their upgrades or glory.')}
            <button
              disabled={warp() < reviveCost(u)}
              onClick={() => {
                const q = revive(sel);
                if (q) setMsg(L(`${unitName(sel)} vuelve de la disformidad… con una secuela: ${FX[q].name} (${FX[q].text}).`, `${unitName(sel)} returns from the Warp… with a scar: ${FX[q].name} (${FX[q].text}).`));
              }}
              className="ml-auto rounded-lg bg-violet-700 px-3 py-1.5 text-sm font-bold text-white hover:bg-violet-600 disabled:opacity-40"
            >
              🌀 {L(`Resucitar (${reviveCost(u)} de disformidad)`, `Revive (${reviveCost(u)} Warp)`)}
            </button>
          </div>
        )}
        {msg && <div className="mb-2 rounded-lg border border-violet-400/40 bg-violet-950/40 px-3 py-1.5 text-sm text-violet-100">{msg}</div>}
        {(u.ups.length > 0 || u.seq.length > 0 || (u.gear?.length ?? 0) > 0) && (
          <div className="mb-2 flex flex-wrap gap-1.5 text-[11px]">
            {u.ups.map((k) => (
              <span key={k} className="rounded border border-amber-400/40 px-1.5 py-0.5 text-amber-200" title={FX[k].text}>
                ✦ {fxName(k)}
              </span>
            ))}
            {u.seq.map((k) => (
              <span
                key={k}
                className={`rounded border px-1.5 py-0.5 ${k === 'q_carne' || k === 'q_locura' || k === 'q_miembro' || k === 'q_ecos' ? 'border-red-400/40 text-red-300' : 'border-violet-400/40 text-violet-200'}`}
                title={FX[k].text}
              >
                🌀 {fxName(k)}: {FX[k].text}
              </span>
            ))}
            {(u.gear ?? []).map((k) => (
              <span key={k} className="rounded border border-sky-400/40 px-1.5 py-0.5 text-sky-200" title={FX[k].text}>
                ⚙ {fxName(k)}: {FX[k].text}
              </span>
            ))}
          </div>
        )}
        {!u.mark && r < 1 && (
          <div className="mb-2 text-[12px] text-slate-500">
            {L(`Al llegar a Ensangrentado (${RANK_XP[1]} PX) podrá recibir la Marca de un dios: abre su rama y cierra las demás.`, `Upon reaching Blooded (${RANK_XP[1]} XP), they may receive a god’s Mark: opens their branch and locks the rest.`)}
          </div>
        )}
        <Tree id={sel} />
      </div>
    </div>
  );
}
