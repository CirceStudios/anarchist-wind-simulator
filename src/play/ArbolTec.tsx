// 🌳 La rejilla de la Turbotecnología: 5 ramas × 3 tiers, tarjetas que dicen en una línea qué desbloquean, cola de 3,
// la ⭐ recomendada de la Cogitadora y los proyectos de eficiencia aparte. Se puede abrir señalando una tecnología.
import { useEffect, useState } from 'react';
import { L, useLang } from '../i18n';
import { bagText, type GState } from './galaxia/estado';
import { emp, enqueue, QUEUE_MAX, queueBlock, queueOf, recommendTech, research, researchBlock, techCost, unqueue } from './galaxia/empireo';
import { allTechs, EFF, EFF_IDS, EFF_MAX, effLevel, effNext, ELEMENTS, RAMAS, techDef, USO_TIPOS, type Rama, type TechDef } from './galaxia/tecnologia';

const ROMAN = ['', 'I', 'II', 'III'];
const TIER_NAME = () => ['', L('Fundamentos', 'Foundations'), L('Expansión', 'Expansion'), L('Ascensión', 'Ascension')];
const signOf = (t: TechDef) => (t.unlocks?.[0] && ELEMENTS[t.unlocks[0]]?.sign) || RAMAS[t.rama].sign;
/** Lo que desbloquea, en corto: elementos y usos (sin las reglas). */
const unlockLine = (t: TechDef) =>
  [
    ...(t.unlocks ?? []).map((k) => ELEMENTS[k]).filter(Boolean).map((e) => `${e.sign} ${e.name}${e.nuevo ? ' 🆕' : ''}`),
    ...t.usos.filter((u) => u.tipo !== 'regla').map((u) => `${USO_TIPOS[u.tipo].split(' ')[0]} ${u.nombre}`),
    ...t.usos.filter((u) => u.tipo === 'regla').map((u) => `📜 ${u.nombre}`),
  ].join(' · ');

export default function ArbolTec({ g, focus, setMsg, refresh }: { g: GState; focus?: string; setMsg: (m: string) => void; refresh: () => void }) {
  useLang();
  const [flash, setFlash] = useState(focus);
  useEffect(() => {
    if (!focus) return;
    setFlash(focus);
    document.getElementById(`tec-${focus}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const t = setTimeout(() => setFlash(undefined), 3500);
    return () => clearTimeout(t);
  }, [focus]);
  const e = emp(g);
  const rec = recommendTech(g);
  const recT = rec ? techDef(rec.id, g) : undefined;
  const act = (r: string | null, ok: string) => (setMsg(r ?? ok), refresh());
  const queue = queueOf(g);
  const ramas = Object.keys(RAMAS) as Rama[];
  const techs = allTechs(g);
  return (
    <div className="space-y-2">
      {/* cola */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px]">
        <span className="font-bold text-violet-200">
          📋 {L('Cola', 'Queue')} {queue.length}/{QUEUE_MAX}
        </span>
        {queue.length ? (
          queue.map((id, i) => (
            <span key={id} className="flex items-center gap-1 rounded border border-violet-500/40 bg-violet-950/30 px-1.5">
              {i + 1}. {techDef(id, g)?.name ?? id}
              <button onClick={() => (unqueue(id), refresh())} className="text-slate-400 hover:text-white" title={L('Quitar de la cola', 'Remove from queue')}>
                ✕
              </button>
            </span>
          ))
        ) : (
          <span className="text-slate-500">{L('vacía: pulsa «+ cola» en una tarjeta y empezará sola al acabar la actual.', 'empty: press “+ queue” on a card and it will start when the current one ends.')}</span>
        )}
      </div>
      {/* ⭐ recomendada */}
      {rec && recT && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/50 bg-amber-950/20 px-2 py-1.5 text-[12px]">
          <span className="text-amber-200">
            ⭐ {L('La Cogitadora recomienda', 'The Cogitator recommends')} <b>{recT.name}</b>: {rec.why}.
          </span>
          <span className="ml-auto flex gap-1">
            <button onClick={() => act(e.goal ? enqueue(rec.id) : research(rec.id), `🔮 ${recT.name}.`)} className="rounded border border-amber-500/60 px-2 py-0.5 text-amber-100 hover:bg-amber-900/40">
              {e.goal ? L('+ cola', '+ queue') : L('Investigar', 'Research')}
            </button>
            <button onClick={() => document.getElementById(`tec-${rec.id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })} className="rounded px-1.5 text-amber-300/80 hover:text-amber-100">
              {L('ver', 'view')}
            </button>
          </span>
        </div>
      )}
      {/* rejilla: tiers en filas, ramas en columnas */}
      <div className="overflow-x-auto">
        <div className="grid min-w-[880px] gap-1.5" style={{ gridTemplateColumns: `70px repeat(${ramas.length}, minmax(0, 1fr))` }}>
          <div />
          {ramas.map((r) => (
            <div key={r} className="px-1 font-display text-[12px] font-bold uppercase tracking-wider" style={{ color: RAMAS[r].color }} title={RAMAS[r].text}>
              {RAMAS[r].sign} {RAMAS[r].name}
            </div>
          ))}
          {[1, 2, 3].map((tier) => (
            <Row key={tier} tier={tier}>
              {ramas.map((r) => (
                <div key={r} className="space-y-1">
                  {techs
                    .filter((t) => t.rama === r && t.tier === tier)
                    .sort((a, b) => Number(!!a.key) - Number(!!b.key))
                    .map((t) => (
                      <Card key={t.id} g={g} t={t} flash={flash === t.id} rec={rec?.id === t.id} act={act} />
                    ))}
                </div>
              ))}
            </Row>
          ))}
        </div>
      </div>
      {/* 📈 eficiencia */}
      <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2">
        <div className="mb-1 flex items-baseline gap-2">
          <span className="font-display text-[12px] font-bold uppercase tracking-wider text-slate-200">📈 {L('Eficiencia', 'Efficiency')}</span>
          <span className="text-[10px] text-slate-500">{L(`proyectos repetibles, ${EFF_MAX} niveles: los números, aparte`, `repeatable projects, ${EFF_MAX} levels: the numbers, kept apart`)}</span>
        </div>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-5">
          {EFF_IDS.map((k) => {
            const lvl = effLevel(g, k);
            const nx = effNext(g).find((t) => t.id.startsWith(`ef:${k}:`));
            return (
              <div key={k} className="rounded border border-white/10 p-1.5 text-[11px]" id={nx ? `tec-${nx.id}` : undefined}>
                <div className="font-bold text-slate-200">
                  {EFF[k].sign} {EFF[k].name}
                </div>
                <div className="text-slate-400">{EFF[k].per}</div>
                <div className="my-0.5 text-violet-300">
                  {'▮'.repeat(lvl)}
                  <span className="text-slate-600">{'▯'.repeat(EFF_MAX - lvl)}</span>
                </div>
                {nx && <Buttons g={g} t={nx} act={act} />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Row({ tier, children }: { tier: number; children: React.ReactNode }) {
  return (
    <>
      <div className="pt-1 text-right text-[11px] leading-tight text-slate-400">
        <div className="font-display text-[15px] font-bold text-slate-300">{ROMAN[tier]}</div>
        {TIER_NAME()[tier]}
        {tier === 3 && <div className="text-[10px] text-slate-500">{L('tras la ⭐', 'after the ⭐')}</div>}
      </div>
      {children}
    </>
  );
}

function Card({ g, t, flash, rec, act }: { g: GState; t: TechDef; flash: boolean; rec: boolean; act: (r: string | null, ok: string) => void }) {
  const [open, setOpen] = useState(false);
  const e = emp(g);
  const own = e.techs.includes(t.id);
  const cur = e.goal === t.id;
  const why = own || cur ? null : researchBlock(g, t.id);
  const queued = queueOf(g).includes(t.id);
  return (
    <div
      id={`tec-${t.id}`}
      className={`rounded border p-1.5 text-[11px] transition ${
        own ? 'border-emerald-500/50 bg-emerald-950/25' : cur ? 'border-fuchsia-500/60 bg-fuchsia-950/25' : why ? 'border-white/5 opacity-60' : 'border-white/15 bg-black/20'
      } ${flash ? 'ring-2 ring-amber-400' : rec && !own && !cur ? 'ring-1 ring-amber-500/60' : ''}`}
    >
      <button onClick={() => setOpen(!open)} className="flex w-full items-start gap-1 text-left" title={L('Ver el detalle', 'Show details')}>
        <span className="text-[16px] leading-none">{signOf(t)}</span>
        <span className={`flex-1 font-bold leading-tight ${own ? 'text-emerald-200' : 'text-slate-100'}`}>
          {t.key && <span title={L('Piedra Angular: abre el Tier III de su rama', 'Keystone: opens its branch’s Tier III')}>⭐ </span>}
          {t.name}
          {t.origen !== 'base' && ' ✨'}
        </span>
      </button>
      <div className="mt-0.5 leading-snug text-slate-300">{unlockLine(t) || t.text}</div>
      {open && (
        <div className="mt-1 space-y-0.5 border-t border-white/10 pt-1 text-slate-400">
          {t.narr.lema && <div className="italic">«{t.narr.lema}»</div>}
          {t.narr.descripcion && <div className="italic">{t.narr.descripcion}</div>}
          <div>{t.text}</div>
          {t.prereq.length > 0 && (
            <div>
              {L('Requiere:', 'Requires:')} {t.prereq.map((p) => (e.techs.includes(p) ? '✓ ' : '✗ ') + (techDef(p, g)?.name ?? p)).join(', ')}
            </div>
          )}
          <div>
            {L('Coste:', 'Cost:')} {techCost(t, g)} 🔮{Object.keys(t.coste.recursos).length ? ` + ${bagText(t.coste.recursos)}` : ''} · {L(`mínimo ${t.coste.turnos} turnos`, `min ${t.coste.turnos} turns`)}
          </div>
        </div>
      )}
      {own ? (
        <div className="mt-0.5 text-emerald-300">✓ {L('investigada', 'researched')}</div>
      ) : cur ? (
        <div className="mt-0.5 text-fuchsia-300">
          ⏳ {e.prog ?? 0}/{techCost(t, g)}
        </div>
      ) : (
        <>
          {why && <div className="mt-0.5 text-[10px] text-amber-300/80">🔒 {why}</div>}
          {queued ? <div className="mt-0.5 text-violet-300">📋 {L('en cola', 'queued')}</div> : <Buttons g={g} t={t} act={act} />}
        </>
      )}
    </div>
  );
}

function Buttons({ g, t, act }: { g: GState; t: TechDef; act: (r: string | null, ok: string) => void }) {
  const e = emp(g);
  const why = researchBlock(g, t.id);
  const qWhy = queueBlock(g, t.id);
  const cost = `${techCost(t, g)} 🔮${Object.keys(t.coste.recursos).length ? ` + ${bagText(t.coste.recursos)}` : ''}`;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {!why && (
        <button onClick={() => act(research(t.id), `🔮 ${t.name}: ${L('en curso.', 'in progress.')}`)} className="rounded border border-violet-500/50 px-1.5 py-0.5 text-violet-100 hover:bg-violet-900/40" title={e.goal ? L('Cambia la actual por esta (la actual conserva la mitad de lo hecho).', 'Switch to this (the current one keeps half its progress).') : cost}>
          {e.goal ? L('Cambiar', 'Switch') : L('Investigar', 'Research')} · {techCost(t, g)} 🔮
        </button>
      )}
      {e.goal && !qWhy && (
        <button onClick={() => act(enqueue(t.id), L(`📋 ${t.name} en la cola.`, `📋 ${t.name} queued.`))} className="rounded border border-white/20 px-1.5 py-0.5 text-slate-200 hover:bg-white/10" title={why ? L(`Se intentará cuando le toque: ${why}`, `Will be tried when its turn comes: ${why}`) : cost}>
          + {L('cola', 'queue')}
        </button>
      )}
    </div>
  );
}
