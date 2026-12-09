// ⚓ Visor de batallas navales: vuelve a simular la batalla (determinista) y la reproduce. Se mira, no se controla.
import { useEffect, useMemo, useRef, useState } from 'react';
import { L, useLang } from '../i18n';
import { simulate, type NavalRecord, NAVAL_RANKS, MODS, type ModKind } from './galaxia/naval';
import { PATROL_COLOR } from './galaxia/flotas';

const SHOT_COLOR = { cinetico: '#fde68a', misil: '#fb923c', riel: '#67e8f9', caza: '#f9a8d4' } as const;
const FAC_COL: Record<string, string> = { ...PATROL_COLOR, defensa: '#94a3b8' };

export default function NavalViewer({ rec, onClose }: { rec: NavalRecord; onClose: () => void }) {
  useLang();
  const sim = useMemo(() => simulate(rec, true), [rec]);
  const end = sim.frames[sim.frames.length - 1].t;
  const [t, setT] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [play, setPlay] = useState(true);
  const last = useRef(0);
  useEffect(() => {
    if (!play) return;
    let raf = 0;
    last.current = performance.now();
    const tick = (now: number) => {
      const dt = (now - last.current) / 1000;
      last.current = now;
      setT((x) => {
        const n = Math.min(end, x + dt * speed);
        if (n >= end) setPlay(false);
        return n;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [play, speed, end]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  // fotograma actual (interpolado) y momento en que muere cada nave
  const nx = sim.frames.findIndex((f) => f.t > t);
  const fi = nx === -1 ? sim.frames.length - 1 : Math.max(0, nx - 1);
  const f0 = sim.frames[fi];
  const f1 = sim.frames[Math.min(sim.frames.length - 1, fi + 1)];
  const a = f1.t > f0.t ? (t - f0.t) / (f1.t - f0.t) : 0;
  const deaths = useMemo(() => {
    const d: Record<number, { t: number; x: number; y: number }> = {};
    for (const fr of sim.frames) for (const e of fr.e) if (!e.alive && d[e.id] === undefined) d[e.id] = { t: fr.t, x: e.x, y: e.y };
    return d;
  }, [sim]);
  const born = useMemo(() => {
    const b: Record<number, number> = {};
    for (const fr of sim.frames) for (const e of fr.e) if (b[e.id] === undefined) b[e.id] = fr.t;
    return b;
  }, [sim]);
  const stars = useMemo(() => Array.from({ length: 140 }, (_, i) => ({ x: ((i * 7919) % 1600) - 800, y: ((i * 104729) % 720) - 360, r: (i % 3) * 0.5 + 0.4 })), []);
  const res = sim.result;
  const done = t >= end;
  const ents = sim.ents;
  const pos = (id: number) => {
    const p = f0.e.find((e) => e.id === id);
    const q = f1.e.find((e) => e.id === id);
    if (!p) return null;
    if (!q) return p;
    return { ...q, x: p.x + (q.x - p.x) * a, y: p.y + (q.y - p.y) * a, hp: p.hp, sh: p.sh, alive: p.alive, fled: p.fled };
  };
  const side = (s: 'P' | 'E') => ents.filter((e) => e.side === s && !e.fighter);
  const hpNow = (id: number) => f0.e.find((e) => e.id === id);
  const mods = Object.entries(rec.ours.mods).filter(([, v]) => v);
  return (
    <div className="fixed inset-0 z-[200] flex flex-col bg-black/95 text-slate-100">
      <div className="flex items-center gap-3 border-b border-white/10 px-3 py-2">
        <div className="font-display text-sm font-bold uppercase tracking-widest text-sky-300">⚓ {L('Batalla naval', 'Naval Battle')} · {rec.where}</div>
        <div className="text-[12px] text-slate-400">
          {L('Turno', 'Turn')} {rec.turn} · <span className="text-red-300">{rec.ours.name}</span> ({NAVAL_RANKS[rec.ours.rank]}
          {mods.length ? ` · ${mods.map(([k, v]) => `${MODS[k as ModKind].sign}${v}`).join(' ')}` : ''}) {L('contra', 'vs')} <span style={{ color: FAC_COL[rec.theirs.fac] }}>{rec.theirs.name}</span>
        </div>
        <div className="ml-auto flex items-center gap-1 text-[12px]">
          <button onClick={() => (done ? (setT(0), setPlay(true)) : setPlay(!play))} className="rounded px-2 py-0.5 hover:bg-white/10">
            {done ? L('↺ otra vez', '↺ replay') : play ? '⏸' : '▶'}
          </button>
          {[1, 2, 4].map((s) => (
            <button key={s} onClick={() => setSpeed(s)} className={`rounded px-2 py-0.5 ${speed === s ? 'bg-white/15' : 'hover:bg-white/10'}`}>
              ×{s}
            </button>
          ))}
          <button onClick={() => (setT(end), setPlay(false))} className="rounded px-2 py-0.5 hover:bg-white/10">
            ⏭ {L('final', 'end')}
          </button>
          <button onClick={onClose} className="ml-2 rounded px-2 py-0.5 text-slate-400 hover:bg-white/10">
            ✕
          </button>
        </div>
      </div>
      <div className="relative min-h-0 flex-1">
        <svg viewBox="-800 -360 1600 720" preserveAspectRatio="xMidYMid meet" className="h-full w-full">
          <rect x={-900} y={-500} width={1800} height={1000} fill="#050203" />
          {stars.map((s, i) => (
            <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#94a3b8" opacity={0.35} />
          ))}
          {/* disparos activos */}
          {sim.shots
            .filter((s) => t >= s.t && t <= s.t + s.dur + (s.kind === 'misil' ? 0 : 0.05))
            .map((s, i) => {
              if (s.kind === 'misil') {
                const k = (t - s.t) / s.dur;
                const x = s.fx + (s.tx - s.fx) * k;
                const y = s.fy + (s.ty - s.fy) * k + Math.sin(k * Math.PI) * 30 * (s.from % 2 ? 1 : -1);
                return <circle key={i} cx={x} cy={y} r={2.6} fill={SHOT_COLOR.misil} />;
              }
              return (
                <line
                  key={i}
                  x1={s.fx}
                  y1={s.fy}
                  x2={s.hit ? s.tx : s.tx + 20}
                  y2={s.hit ? s.ty : s.ty - 14}
                  stroke={SHOT_COLOR[s.kind]}
                  strokeWidth={s.kind === 'riel' ? 3 : s.kind === 'caza' ? 0.8 : 1.3}
                  opacity={0.85}
                />
              );
            })}
          {/* naves */}
          {ents.map((e) => {
            if ((born[e.id] ?? 0) > t) return null;
            const p = pos(e.id);
            if (!p) return null;
            const d = deaths[e.id];
            if (d && t >= d.t) {
              const k = (t - d.t) / 0.8;
              if (k > 1) return null;
              return <circle key={e.id} cx={d.x} cy={d.y} r={e.hull.size * (1 + k * 2.5)} fill="#fb923c" opacity={1 - k} />;
            }
            if (p.fled) return null;
            const col = e.side === 'P' ? (e.hull.civil ? '#facc15' : '#ef4444') : FAC_COL[rec.theirs.fac];
            const z = e.hull.size;
            const dir = e.side === 'P' ? 1 : -1;
            if (e.fighter) return <circle key={e.id} cx={p.x} cy={p.y} r={2.2} fill={col} />;
            return (
              <g key={e.id} transform={`translate(${p.x} ${p.y})`}>
                {p.sh > 0 && <ellipse rx={z * 1.6} ry={z * 1.1} fill="none" stroke="#38bdf8" strokeOpacity={0.15 + 0.5 * (p.sh / Math.max(1, e.maxSh))} strokeWidth={1.2} />}
                <path d={`M${dir * z * 1.3} 0 L${-dir * z} ${z * 0.7} L${-dir * z * 0.5} 0 L${-dir * z} ${-z * 0.7} Z`} fill={col} stroke="#070304" strokeWidth={1} />
                <rect x={-z} y={z + 4} width={z * 2} height={2.5} fill="#2F1D1F" />
                <rect x={-z} y={z + 4} width={z * 2 * Math.max(0, p.hp / e.maxHp)} height={2.5} fill={p.hp / e.maxHp > 0.5 ? '#4ade80' : p.hp / e.maxHp > 0.25 ? '#facc15' : '#ef4444'} />
              </g>
            );
          })}
        </svg>
        {/* listas laterales */}
        {(['P', 'E'] as const).map((s) => (
          <div key={s} className={`absolute top-2 ${s === 'P' ? 'left-2' : 'right-2'} max-h-[70%] w-52 overflow-y-auto rounded-lg border border-white/10 bg-black/60 p-2 text-[11px]`}>
            <div className="mb-1 font-bold" style={{ color: s === 'P' ? '#fca5a5' : FAC_COL[rec.theirs.fac] }}>
              {s === 'P' ? rec.ours.name : rec.theirs.name}
            </div>
            {side(s).map((e) => {
              const h = hpNow(e.id);
              const dead = !h?.alive;
              return (
                <div key={e.id} className={`flex items-center gap-1 ${dead ? 'text-slate-600 line-through' : h?.fled ? 'text-slate-500' : ''}`}>
                  <span className="flex-1 truncate">{e.name}</span>
                  {h?.fled ? <span>{L('huye', 'fled')}</span> : <span className="font-mono">{Math.max(0, h?.hp ?? 0)}</span>}
                </div>
              );
            })}
          </div>
        ))}
        <div className="absolute bottom-2 left-1/2 w-[min(600px,90%)] -translate-x-1/2">
          <div className="h-1 rounded bg-white/10">
            <div className="h-1 rounded bg-sky-400" style={{ width: `${(t / end) * 100}%` }} />
          </div>
          {done && (
            <div
              className={`mt-2 rounded-lg border px-3 py-2 text-center text-sm font-bold ${res.winner === 'P' ? 'border-emerald-500/60 bg-emerald-950/80 text-emerald-200' : 'border-red-500/60 bg-red-950/80 text-red-200'}`}
            >
              {res.winner === 'P' ? L('⚓ VICTORIA', '⚓ VICTORY') : L('💀 DERROTA', '💀 DEFEAT')} · {L('bajas propias:', 'own losses:')} {Object.values(res.lostP).reduce((x, y) => x + y, 0)}
              {res.fled ? L(` · ${res.fled} civiles escapan`, ` · ${res.fled} civilians fled`) : ''} · {L('fuerza enemiga destruida:', 'enemy strength destroyed:')} {res.killedE}
            </div>
          )}
          <div className="mt-1 flex justify-center gap-3 text-[10px] text-slate-500">
            <span style={{ color: SHOT_COLOR.cinetico }}>— {L('cinético', 'kinetic')}</span>
            <span style={{ color: SHOT_COLOR.misil }}>● {L('misil', 'missile')}</span>
            <span style={{ color: SHOT_COLOR.riel }}>━ {L('riel', 'rail')}</span>
            <span style={{ color: SHOT_COLOR.caza }}>· {L('cazas', 'fighters')}</span>
            <span className="text-sky-400">◯ {L('escudos', 'shields')}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
