// El Cogitador, abajo a la derecha: bocadillos con lo importante de la unidad seleccionada.
import { useEffect, useMemo, useState } from 'react';
import Cogitator from '../tutorial/Cogitator';
import type { Mood } from '../tutorial/scenes';
import { FRIENDLY_TEMPLATES } from './battle';
import { advice } from './flow';
import { engagedWith, Game, hasLeader, members, objectiveOf, squadOf, statsOf, unitName, woundsLeft } from './game';

type Tone = 'now' | 'warn' | 'rule' | 'combo';
interface Tip {
  text: string;
  tone: Tone;
}

/** Recordatorios para la unidad seleccionada: primero lo urgente, luego sus reglas. */
export function unitTips(g: Game, sel: string | null): Tip[] {
  const out: Tip[] = [];
  const now = advice(g, sel);
  if (!sel) {
    if (now) out.push({ text: now, tone: 'now' });
    out.push({ text: `Tienes ${g.cp.P} PM. Haz clic en una unidad y te recuerdo sus trucos.`, tone: 'now' });
    return out;
  }
  const id = squadOf(g, sel);
  const u = g.units[id];
  if (!u) return out;
  if (now) out.push({ text: now, tone: 'now' });
  const crew = members(g, id);
  const s = statsOf(u);
  const total = crew.reduce((n, m) => n + m.max * statsOf(m).woundsPerModel, 0);
  const left = crew.reduce((n, m) => n + woundsLeft(g, m.id), 0);
  if (u.side === 'P' && left < total) out.push({ text: `Le quedan ${left} de ${total} heridas (${u.alive}/${u.max} miniaturas).`, tone: 'warn' });
  const foes = engagedWith(g, id);
  if (foes.length) out.push({ text: `Trabada con ${foes.map(unitName).join(', ')}: solo dispara con pistolas; para irse tendrá que Retroceder.`, tone: 'warn' });
  if (objectiveOf(g, id)) out.push({ text: `Está sobre un objetivo: aporta OC ${s.oc * u.alive}${u.side === 'P' ? ' y tus ataques contra quien pise objetivo ganan +1 FP' : ''}.`, tone: 'now' });

  if (u.side !== 'P') {
    if (s.invuln) out.push({ text: `Tiene invulnerable ${s.invuln}+: el FP alto pierde valor contra ella.`, tone: 'rule' });
    if (hasLeader(u)) out.push({ text: 'Lleva un líder: con PRECISION (hacha del Master of Executions) puedes ir directo a por él.', tone: 'combo' });
    return out;
  }
  for (const m of crew) {
    const t = FRIENDLY_TEMPLATES[m.id];
    if (!t) continue;
    const who = crew.length > 1 ? `${unitName(m.id)} · ` : '';
    const rules = (t.specialRules ?? []).filter((r) => !/PDF|Configuraci|Equipamiento/i.test(r.name));
    for (const r of rules) out.push({ text: `${who}${r.name}: ${r.summary}`, tone: 'rule' });
    // combos que no repitan una regla ya dicha
    const key = (x: string) => x.split(/[:(]/)[0].trim().toLowerCase();
    const said = new Set(rules.map((r) => key(r.name)));
    for (const c of t.tacticalCombos ?? []) if (!said.has(key(c))) out.push({ text: `${who}${c}`, tone: 'combo' });
  }
  return out;
}

const STYLE: Record<Tone, string> = {
  now: 'border-emerald-400/60 bg-[#0d1a12] text-emerald-100',
  warn: 'border-orange-400/60 bg-[#1f140b] text-orange-100',
  rule: 'border-slate-500/60 bg-[#12161c] text-slate-100',
  combo: 'border-purple-400/60 bg-[#170f1f] text-purple-100',
};
const ICON: Record<Tone, string> = { now: '💡', warn: '⚠', rule: '📜', combo: '✦' };
const SHOWN = 3;

export default function CogitatorCorner({ g, selected, mood, version }: { g: Game; selected: string | null; mood: Mood; version: number }) {
  const [open, setOpen] = useState(true);
  const [page, setPage] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tips = useMemo(() => unitTips(g, selected), [g, selected, version, g.phase, g.round]);
  useEffect(() => setPage(0), [selected]);
  // los bocadillos van saltando: cada 7 s, los siguientes
  useEffect(() => {
    if (!open || tips.length <= SHOWN) return;
    const t = setInterval(() => setPage((p) => p + 1), 7000);
    return () => clearInterval(t);
  }, [open, tips.length, selected]);
  const pages = Math.max(1, Math.ceil(tips.length / SHOWN));
  const start = (page % pages) * SHOWN;
  const shown = tips.slice(start, start + SHOWN);
  return (
    <div className="pointer-events-none fixed bottom-3 right-3 z-40 flex max-w-[330px] flex-col items-end gap-2">
      {open &&
        shown.map((t, i) => (
          <div
            key={`${selected}-${start}-${i}`}
            className={`cog-bubble pointer-events-auto relative rounded-2xl border px-3 py-2 text-[12.5px] leading-snug shadow-xl ${STYLE[t.tone]}`}
            style={{ animationDelay: `${i * 160}ms` }}
          >
            <span className="mr-1">{ICON[t.tone]}</span>
            {t.text}
            {i === shown.length - 1 && <span className={`absolute -bottom-1.5 right-10 h-3 w-3 rotate-45 border-b border-r ${STYLE[t.tone]}`} />}
          </div>
        ))}
      <div className="pointer-events-auto flex items-end gap-2">
        {open && pages > 1 && (
          <button onClick={() => setPage((p) => p + 1)} className="mb-3 rounded-full bg-black/70 px-2 py-0.5 text-[11px] text-slate-300 hover:bg-white/10" title="Siguientes consejos">
            {(page % pages) + 1}/{pages} ▸
          </button>
        )}
        <button onClick={() => setOpen((o) => !o)} title={open ? 'Ocultar consejos' : 'Mostrar consejos'} className="drop-shadow-[0_6px_12px_rgba(0,0,0,0.8)]">
          <Cogitator mood={mood} talking={open} walking={false} facing="left" size={104} />
        </button>
      </div>
    </div>
  );
}
