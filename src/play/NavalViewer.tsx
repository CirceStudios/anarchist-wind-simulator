// ⚓ Visor de batallas navales «radar»: vuelve a simular la batalla (determinista) y la reproduce en una pantalla de
// radar. A los lados, cada nave en su recuadro con su foto y su clase; en el centro, los disparos cinéticos (con
// proyectil), las lanzas de energía, los cañones de riel, los torpedos (y los que derriba la defensa de punto), los
// escudos que se levantan y caen, las lanchas de abordaje y las naves que cambian de bando. Se mira, no se controla:
// las órdenes de combate se cambian para la próxima batalla.
import { isTyping } from '../utils/typing';
import { useEffect, useMemo, useRef, useState } from 'react';
import { L, useLang } from '../i18n';
import Foto, { useFoto } from './Foto';
import OrdenesNaval from './OrdenesNaval';
import { gstate } from './galaxia/estado';
import { fl, PATROL_COLOR } from './galaxia/flotas';
import * as sfx from './sfx';
import { speak, hush } from './voice';
import { gritosBase, gritosIA, moments, type Grito } from './capitanes';
import { simulate, type MapBody, type NavalMap, MODS, NAVAL_RANKS, ORDEN_INFO, type Ent, type FrameEnt, type ModKind, type NavalEv, type NavalRecord, type Shot } from './galaxia/naval';

const SHOT_COLOR = { cinetico: '#fde68a', lanza: '#c084fc', misil: '#fb923c', riel: '#e0f2fe', caza: '#f9a8d4' } as const;
const FAC_COL: Record<string, string> = { ...PATROL_COLOR, defensa: '#94a3b8' };
const OURS = '#ef4444';
const SWEEP = 70; // grados por segundo del barrido
const ZOOM = 1.9; // las siluetas se dibujan más grandes que su tamaño de combate, para que se lean
const SPEEDS = [1, 2, 4, 8, 16];
const PLANET_STAND_IN: Record<string, string> = { helado: 'oceanico', agricola: 'oceanico', jardin: 'oceanico', muerto: 'desertico', tumba: 'desertico', colmena: 'minero', forja: 'volcanico' };

/** Cómo se libra un asalto en plena batalla: en el tablero (tú eliges unidades y modo) o lo libra Circe al instante. */
export type AsaltoHow = 'tablero' | 'circe';
interface NavalViewerProps {
  rec: NavalRecord;
  onClose: () => void;
  from?: number;
  onAsalto?: (how: AsaltoHow, salto: boolean) => void;
  onDecline?: () => void;
}

export default function NavalViewer({ rec, onClose, from, onAsalto, onDecline }: NavalViewerProps) {
  useLang();
  if (rec.v !== 3) return <OldBattle rec={rec} onClose={onClose} />;
  return <Radar rec={rec} onClose={onClose} from={from} onAsalto={onAsalto} onDecline={onDecline} />;
}

/** Las batallas libradas con el motor anterior no se pueden volver a ver: queda su parte. */
function OldBattle({ rec, onClose }: { rec: NavalRecord; onClose: () => void }) {
  const r = rec.result;
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 p-4" onClick={onClose}>
      <div className="max-w-md rounded-xl border border-red-800/60 bg-black p-4 text-sm text-slate-200" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 font-display font-bold uppercase tracking-widest text-red-300">⚓ {rec.where} · {L('turno', 'turn')} {rec.turn}</div>
        <div>
          {rec.ours.name} {L('contra', 'vs')} {rec.theirs.name}: <b>{r?.winner === 'P' ? L('victoria', 'victory') : L('derrota', 'defeat')}</b>
          {r ? ` · ${L('bajas propias', 'own losses')} ${Object.values(r.lostP).reduce((a, b) => a + b, 0)} · ${L('fuerza enemiga destruida', 'enemy strength destroyed')} ${r.killedE}` : ''}
        </div>
        <div className="mt-2 text-[12px] text-slate-500">{L('Esta batalla se libró con el motor naval antiguo: solo queda su parte. Las nuevas se ven en el radar.', 'This battle was fought with the old naval engine: only its report remains. New ones play on the radar.')}</div>
        <button onClick={onClose} className="mt-3 rounded border border-white/15 px-3 py-1 text-[12px] hover:bg-white/10">
          {L('Cerrar', 'Close')}
        </button>
      </div>
    </div>
  );
}

function Radar({ rec, onClose, from, onAsalto, onDecline }: NavalViewerProps) {
  // con un asalto pendiente, la batalla se reproduce hasta la masa crítica y espera la orden
  const sim = useMemo(() => simulate(rec, true, { pause: !!rec.pausa }), [rec]);
  const end = sim.frames[sim.frames.length - 1].t;
  const [t, setT] = useState(() => Math.min(from ?? 0, end));
  const [salto, setSalto] = useState(() => !!rec.pausa && rec.pausa.hp < 0.2);
  const [speed, setSpeed] = useState(1);
  const [play, setPlay] = useState(true);
  const [sel, setSel] = useState<number | null>(null);
  const [orders, setOrders] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    if (!play) return;
    let raf = 0;
    last.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last.current) / 1000);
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
    const k = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      if (e.key === 'Escape') onClose();
      if (e.key === ' ') (e.preventDefault(), setPlay((p) => !p));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  // fotograma actual (interpolado); en cada fotograma, e[id] es la nave con ese id
  const nx = sim.frames.findIndex((f) => f.t > t);
  const fi = nx === -1 ? sim.frames.length - 1 : Math.max(0, nx - 1);
  const f0 = sim.frames[fi];
  const f1 = sim.frames[Math.min(sim.frames.length - 1, fi + 1)];
  const a = f1.t > f0.t ? (t - f0.t) / (f1.t - f0.t) : 0;
  const frameAt = (tt: number) => {
    const i = sim.frames.findIndex((f) => f.t > tt);
    return sim.frames[i === -1 ? sim.frames.length - 1 : Math.max(0, i - 1)];
  };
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
  // encuadre: la zona donde de verdad se pelea (las naves grandes vivas en toda la batalla), con margen
  const vbFixed = useMemo(() => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const fr of sim.frames)
      for (const e of fr.e) {
        const en = sim.ents[e.id];
        if (!e.alive || e.fled || en.fighter || en.boat || en.pod) continue;
        x0 = Math.min(x0, e.x);
        x1 = Math.max(x1, e.x);
        y0 = Math.min(y0, e.y);
        y1 = Math.max(y1, e.y);
      }
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    let w = Math.max(640, x1 - x0 + 260);
    let h = Math.max(380, y1 - y0 + 200);
    if (w / h > 2) h = w / 2;
    else w = h * 2;
    return { cx, cy, w, h };
  }, [sim]);
  // en el sistema solar: una cámara que sigue la pelea (y se aleja para ver el sistema entero)
  const [wide, setWide] = useState(false);
  const cam = useRef<{ cx: number; cy: number; w: number } | null>(null);
  const wasWide = useRef(wide);
  let vb = vbFixed;
  if (rec.map) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const e of f0.e) {
      const en = sim.ents[e.id];
      if (!e.alive || e.fled || en.fighter || en.boat || en.pod) continue;
      x0 = Math.min(x0, e.x);
      x1 = Math.max(x1, e.x);
      y0 = Math.min(y0, e.y);
      y1 = Math.max(y1, e.y);
    }
    const R = rec.map.R;
    const fw = Math.max(1500, x1 - x0 + 700, (y1 - y0 + 700) * 2);
    // la pelea algo por encima del centro: abajo están la línea de tiempo y los avisos
    const want = wide || x0 === Infinity ? { cx: 0, cy: 0, w: R * 2.1 } : { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 + fw * 0.06, w: fw };
    const c = cam.current ?? want;
    // al cambiar de vista (o con la batalla parada) se salta directo; jugando, se desliza
    const k = !cam.current || wasWide.current !== wide || !play ? 1 : 0.08;
    wasWide.current = wide;
    cam.current = { cx: c.cx + (want.cx - c.cx) * k, cy: c.cy + (want.cy - c.cy) * k, w: c.w + (want.w - c.w) * k };
    vb = { cx: cam.current.cx, cy: cam.current.cy, w: cam.current.w, h: cam.current.w / 2 };
  }
  // al alejar la cámara, las siluetas crecen para que se sigan viendo
  const zk = Math.max(1, Math.sqrt(vb.w / 1500));
  const pos = (id: number): FrameEnt | null => {
    const p = f0.e[id];
    const q = f1.e[id];
    if (!p) return null;
    if (!q) return p;
    const da = ((((q.a - p.a) % 360) + 540) % 360) - 180;
    return { ...p, x: p.x + (q.x - p.x) * a, y: p.y + (q.y - p.y) * a, a: p.a + da * a };
  };
  const ents = sim.ents;
  const ships = (s: 'P' | 'E') => ents.filter((e) => e.orig === s && !e.fighter && !e.boat && !e.pod && !e.decoy);
  const fac = rec.theirs.fac;
  const colOf = (side: 'P' | 'E', e?: Ent) => (side === 'P' ? (e?.hull.civil ? '#facc15' : OURS) : FAC_COL[fac]);
  const res = sim.result;
  const done = t >= end;
  const mods = Object.entries(rec.ours.mods).filter(([, v]) => v);
  const fleetAlive = rec.ours.fid && gstate() ? fl(gstate()!).fleets.find((x) => x.id === rec.ours.fid) : undefined;
  const recent = sim.evs.filter((e) => e.t <= t && ['board', 'capture', 'repel', 'boom', 'shDown', 'abandon', 'rescue', 'asalto', 'jumpStart', 'salto', 'regroup', 'tele'].includes(e.k)).slice(-5);

  // 🔊 sonido: motores y puente en bucle; cada disparo, impacto, escudo, lancha y explosión con su efecto
  useEffect(() => {
    sfx.preload('macrocanon', 'lanza_naval', 'riel_naval', 'torpedo', 'impacto_casco', 'impacto_escudo', 'escudo_arriba', 'escudo_abajo', 'explosion_nave', 'lancha', 'abordaje', 'torpedo_derribado', 'choque', 'alarma', 'cazas', 'radar');
    const stops = [sfx.loop('motor_capital', 0.32), sfx.loop('puente', 0.18), sfx.loop('motor_enemigo', 0.12)];
    return () => {
      stops.forEach((x) => x());
      hush();
    };
  }, []);
  // 📻 gritos de los capitanes: los de reserva al momento, los de DeepSeek en cuanto llegan
  const moms = useMemo(() => moments(rec, sim.evs, sim.ents), [rec, sim]);
  const [gritos, setGritos] = useState<Grito[]>(() => gritosBase(rec, moms));
  useEffect(() => {
    let live = true;
    void gritosIA(rec, moms).then((g) => live && g && setGritos(g));
    return () => {
      live = false;
    };
  }, [rec, moms]);
  const [vox, setVox] = useState<Grito | null>(null);
  const prevT = useRef(0);
  const cool = useRef<Record<string, number>>({});
  useEffect(() => {
    const t0 = prevT.current;
    prevT.current = t;
    // solo hacia delante y sin saltos (al arrastrar la línea de tiempo no suena todo de golpe)
    if (!play || t <= t0 || t - t0 > 0.5) return;
    const now = performance.now();
    const panOf = (x: number) => Math.max(-0.8, Math.min(0.8, (x - vb.cx) / (vb.w / 2)));
    const fire = (name: string, x: number, vol: number, gap: number) => {
      if ((cool.current[name] ?? 0) > now) return;
      cool.current[name] = now + gap;
      void sfx.sample(name, { vol, pan: panOf(x) });
    };
    const SHOT_SFX = { cinetico: 'macrocanon', lanza: 'lanza_naval', riel: 'riel_naval', misil: 'torpedo', caza: 'cazas' } as const;
    for (const s of sim.shots) {
      if (s.t > t0 && s.t <= t) {
        const mine = sim.ents[s.from]?.side === 'P';
        fire(SHOT_SFX[s.kind], s.fx, mine ? 0.55 : 0.4, s.kind === 'caza' ? 2500 : s.kind === 'cinetico' ? 260 : 420);
      }
      const at = s.t + s.dur;
      if (s.hit && !s.icpt && at > t0 && at <= t) {
        const fr = frameAt(at).e[s.to];
        fire(fr && fr.sh > 0.5 ? 'impacto_escudo' : 'impacto_casco', s.tx, 0.45, 180);
      }
    }
    for (const e of sim.evs) {
      if (e.t <= t0 || e.t > t) continue;
      const en = sim.ents[e.id];
      if (en?.fighter || en?.pod || (en?.boat && e.k !== 'board')) continue;
      if (e.k === 'shUp') fire('escudo_arriba', e.x, 0.35, 900);
      else if (e.k === 'shDown') {
        fire('escudo_abajo', e.x, 0.6, 500);
        if (en?.orig === 'P') fire('alarma', e.x, 0.3, 6000);
      } else if (e.k === 'launch') fire('lancha', e.x, 0.55, 700);
      else if (e.k === 'board') fire('abordaje', e.x, 0.7, 500);
      else if (e.k === 'intercept') fire('torpedo_derribado', e.x, 0.45, 400);
      else if (e.k === 'boom') {
        fire('explosion_nave', e.x, 0.85, 300);
        if ((en?.hull.size ?? 0) >= 13) setTimeout(() => void sfx.sample('choque', { vol: 0.5, pan: panOf(e.x) }), 700);
      } else if (e.k === 'capture') fire('alarma', e.x, 0.35, 3000);
      else if (e.k === 'abandon') fire('alarma', e.x, 0.4, 2500);
      else if (e.k === 'asalto') fire('abordaje', e.x, 0.8, 800);
      else if (e.k === 'salto') fire('lanza_naval', e.x, 0.7, 600);
      else if (e.k === 'mina') fire('impacto_casco', e.x, 0.5, 400);
      else if (e.k === 'tele') fire('escudo_arriba', e.x, 0.7, 800);
    }
    // ping del radar en cada vuelta del barrido
    if (Math.floor((t * SWEEP) / 360) > Math.floor((t0 * SWEEP) / 360)) fire('radar', vb.cx, 0.18, 1000);
    // gritos por el vox (a velocidad ×1 y ×2; a más, solo subtítulo)
    for (const g of gritos)
      if (g.t > t0 && g.t <= t) {
        setVox(g);
        sfx.radio();
        if (speed <= 2) speak(g.text, g.role);
      }
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!vox) return;
    const k = setTimeout(() => setVox((v) => (v === vox ? null : v)), 5200);
    return () => clearTimeout(k);
  }, [vox]);

  return (
    <div className="fixed inset-0 z-[200] flex flex-col bg-black text-slate-100">
      {/* cabecera */}
      <div className="flex items-center gap-3 border-b border-red-900/50 px-3 py-1.5">
        <div className="font-display text-sm font-bold uppercase tracking-widest text-red-300">📡 {L('Radar de combate', 'Combat radar')} · {rec.where}</div>
        <div className="truncate text-[12px] text-slate-400">
          {L('Turno', 'Turn')} {rec.turn} · <span className="text-red-300">{rec.ours.name}</span> ({NAVAL_RANKS[rec.ours.rank]}
          {mods.length ? ` · ${mods.map(([k, v]) => `${MODS[k as ModKind].sign}${v}`).join(' ')}` : ''}
          {rec.ours.troops ? ` · ⚔ ${rec.ours.troops}` : ''}) {L('contra', 'vs')} <span style={{ color: FAC_COL[fac] }}>{rec.theirs.name}</span>
        </div>
        <div className="ml-auto flex items-center gap-1 text-[12px]">
          {fleetAlive && (
            <button onClick={() => setOrders((x) => !x)} className={`rounded border px-2 py-0.5 ${orders ? 'border-red-400 bg-red-900/50' : 'border-red-800/60 hover:bg-red-950/60'}`} title={L('Órdenes de combate de la flota para su próxima batalla', 'The fleet’s combat orders for its next battle')}>
              ⚔ {L('Órdenes', 'Orders')}
            </button>
          )}
          <button onClick={() => (done ? (setT(0), setPlay(true)) : setPlay(!play))} className="rounded px-2 py-0.5 hover:bg-white/10">
            {done ? L('↺ otra vez', '↺ replay') : play ? '⏸' : '▶'}
          </button>
          {rec.map && (
            <button onClick={() => setWide((x) => !x)} className={`rounded px-2 py-0.5 ${wide ? 'bg-white/15' : 'hover:bg-white/10'}`} title={L('Ver el sistema entero o seguir la batalla', 'See the whole system or follow the battle')}>
              🪐 {wide ? L('seguir', 'follow') : L('sistema', 'system')}
            </button>
          )}
          {(rec.map ? SPEEDS : [1, 2, 4]).map((s) => (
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

      <div className="flex min-h-0 flex-1">
        <Roster title={rec.ours.name} color="#fca5a5" list={ships('P')} pos={pos} t={t} deaths={deaths} sel={sel} onSel={setSel} fac={fac} rec={rec} evs={sim.evs} />

        {/* el radar */}
        <div className="relative min-w-0 flex-1">
          {vox && (
            <div key={vox.t} className="pointer-events-none absolute left-1/2 top-3 z-10 max-w-[80%] -translate-x-1/2 rounded-lg border px-3 py-1.5 text-center text-[13px] shadow-lg" style={{ borderColor: vox.side === 'P' ? '#ef4444' : FAC_COL[fac], background: 'rgba(0,0,0,0.85)' }}>
              <span className="mr-1 font-mono text-[10px] uppercase tracking-widest" style={{ color: vox.side === 'P' ? '#fca5a5' : FAC_COL[fac] }}>
                📻 {vox.side === 'P' ? L('Tu capitán', 'Your captain') : L('Vox enemigo', 'Enemy vox')}
              </span>
              <span className="italic text-slate-100">«{vox.text}»</span>
            </div>
          )}
          <svg viewBox={`${vb.cx - vb.w / 2} ${vb.cy - vb.h / 2} ${vb.w} ${vb.h}`} preserveAspectRatio="xMidYMid meet" className="h-full w-full" onClick={() => setSel(null)}>
            <defs>
              <radialGradient id="rbg" cx="50%" cy="50%" r="60%">
                <stop offset="0%" stopColor="#1a0505" />
                <stop offset="100%" stopColor="#030101" />
              </radialGradient>
              <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#ef4444" stopOpacity="0" />
                <stop offset="100%" stopColor="#ef4444" stopOpacity="0.22" />
              </linearGradient>
              <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="3" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <rect x={vb.cx - vb.w} y={vb.cy - vb.h} width={vb.w * 2} height={vb.h * 2} fill="url(#rbg)" />
            {/* 🎨 la nebulosa pintada del fondo (public/espacio/) */}
            {rec.map?.star.fondo && <image href={`${import.meta.env.BASE_URL}espacio/${rec.map?.star.fondo}.jpg`} x={vb.cx - vb.w} y={vb.cy - vb.h} width={vb.w * 2} height={vb.h * 2} preserveAspectRatio="xMidYMid slice" opacity={0.55} pointerEvents="none" />}
            {rec.map && <SystemLayer map={rec.map} zk={zk} />}
            {/* rejilla y barrido, centrados en la batalla */}
            <g transform={`translate(${vb.cx} ${vb.cy}) scale(${vb.w / 1400})`}>
            {[130, 260, 390, 520, 650, 780].map((r) => (
              <circle key={r} r={r} fill="none" stroke="#7f1d1d" strokeOpacity={0.45} strokeWidth={1} strokeDasharray={r % 260 ? '4 6' : undefined} />
            ))}
            {[-600, -300, 0, 300, 600].map((x) => (
              <line key={`v${x}`} x1={x} y1={-800} x2={x} y2={800} stroke="#7f1d1d" strokeOpacity={0.18} />
            ))}
            {[-300, -150, 0, 150, 300].map((y) => (
              <line key={`h${y}`} x1={-1200} y1={y} x2={1200} y2={y} stroke="#7f1d1d" strokeOpacity={0.18} />
            ))}
            {/* barrido */}
            <g transform={`rotate(${(t * SWEEP) % 360})`}>
              <path d="M0 0 L820 0 A820 820 0 0 0 710 -410 Z" fill="url(#sweep)" />
              <line x1={0} y1={0} x2={820} y2={0} stroke="#f87171" strokeOpacity={0.55} strokeWidth={1.5} />
            </g>
            </g>
            {/* alcance de la nave elegida */}
            {sel !== null &&
              (() => {
                const p = pos(sel);
                const e = ents[sel];
                if (!p || !p.alive) return null;
                return [...new Set(e.weapons.map((w) => w.range))].map((r) => <circle key={r} cx={p.x} cy={p.y} r={r} fill="none" stroke="#fca5a5" strokeOpacity={0.35} strokeDasharray="3 5" />);
              })()}

            {/* campos de minas */}
            {sim.mines.map((m, i) => (
              <g key={`m${i}`} pointerEvents="none">
                <circle cx={m.x} cy={m.y} r={m.r} fill={m.side === 'P' ? '#ef4444' : FAC_COL[fac]} fillOpacity={0.06} stroke={m.side === 'P' ? '#ef4444' : FAC_COL[fac]} strokeOpacity={0.45} strokeDasharray="4 10" strokeWidth={2 * zk} />
                {Array.from({ length: 14 }, (_, j) => (
                  <circle key={j} cx={m.x + Math.cos(j * 2.4) * m.r * (0.2 + ((j * 37) % 10) / 12)} cy={m.y + Math.sin(j * 2.4) * m.r * (0.2 + ((j * 37) % 10) / 12)} r={2.5 * zk} fill={m.side === 'P' ? '#fca5a5' : FAC_COL[fac]} opacity={0.6} />
                ))}
                <text x={m.x} y={m.y - m.r - 8 * zk} textAnchor="middle" fontSize={11 * zk} fill={m.side === 'P' ? '#fca5a5' : FAC_COL[fac]} opacity={0.7}>
                  💣 {L('campo de minas', 'minefield')}
                </text>
              </g>
            ))}
            {sim.evs
              .filter((x) => x.k === 'mina' && t >= x.t && t <= x.t + 0.5)
              .map((x, i) => (
                <circle key={`mx${i}`} cx={x.x} cy={x.y} r={(6 + (t - x.t) * 40) * zk} fill="#fdba74" opacity={1 - (t - x.t) * 2} />
              ))}
            {/* disparos */}
            {sim.shots.filter((s) => t >= s.t && t <= s.t + s.dur + 0.3).map((s, i) => (
              <ShotFx key={i} s={s} t={t} frameAt={frameAt} />
            ))}
            {/* torpedos derribados */}
            {sim.evs
              .filter((e) => e.k === 'intercept' && t >= e.t && t <= e.t + 0.5)
              .map((e, i) => (
                <circle key={`i${i}`} cx={e.x} cy={e.y} r={4 + (t - e.t) * 18} fill="none" stroke="#fde68a" strokeOpacity={1 - (t - e.t) * 2} strokeWidth={1.5} />
              ))}

            {/* naves */}
            {ents.map((e) => {
              if ((born[e.id] ?? 0) > t) return null;
              const p = pos(e.id);
              if (!p) return null;
              const d = deaths[e.id];
              if (d && t >= d.t) {
                if (e.boat || e.pod) return null; // las lanchas y cápsulas que llegan desaparecen dentro de su nave
                const k = (t - d.t) / 1.1;
                if (k > 1) return null;
                const z = e.hull.size * ZOOM * zk;
                return (
                  <g key={e.id} transform={`translate(${d.x} ${d.y})`}>
                    <circle r={z * (1 + k * 3)} fill="#fb923c" opacity={(1 - k) * 0.8} />
                    <circle r={z * (0.6 + k * 1.5)} fill="#fef3c7" opacity={(1 - k) * 0.9} />
                    {!e.fighter &&
                      [0, 1, 2, 3, 4, 5].map((j) => (
                        <circle key={j} cx={Math.cos(j * 1.05 + e.id) * z * k * 5} cy={Math.sin(j * 1.05 + e.id) * z * k * 5} r={1.6} fill="#fdba74" opacity={1 - k} />
                      ))}
                  </g>
                );
              }
              if (p.fled) return null;
              const col = colOf(p.side, e);
              if (e.fighter) return <circle key={e.id} cx={p.x} cy={p.y} r={3.2 * zk} fill={col} />;
              if (e.pod)
                return (
                  <g key={e.id} transform={`translate(${p.x} ${p.y}) scale(${zk}) translate(${-p.x} ${-p.y})`}>
                    <circle cx={p.x} cy={p.y} r={2.6} fill="#f8fafc" stroke={col} strokeWidth={1} />
                    {e.pod.troops > 0 && <circle cx={p.x} cy={p.y} r={5 + Math.sin(t * 8 + e.id) * 1.2} fill="none" stroke="#f8fafc" strokeOpacity={0.35} />}
                  </g>
                );
              if (e.boat) {
                const to = pos(e.boat.to);
                const ang = to ? Math.atan2(to.y - p.y, to.x - p.x) : 0;
                return (
                  <g key={e.id} transform={`translate(${p.x} ${p.y}) rotate(${(ang * 180) / Math.PI}) scale(${zk})`}>
                    <line x1={-34} y1={0} x2={-6} y2={0} stroke={col} strokeOpacity={0.55} strokeDasharray="3 4" />
                    <path d="M8 0 L-6 5.5 L-3 0 L-6 -5.5 Z" fill="#fde68a" stroke={col} strokeWidth={1} />
                  </g>
                );
              }
              return <Blip key={e.id} e={e} p={p} col={col} t={t} sel={sel === e.id} evs={sim.evs} onSel={setSel} zk={zk} />;
            })}
            {/* saltos al hiperespacio: un destello y una estela */}
            {sim.evs
              .filter((x) => x.k === 'salto' && t >= x.t && t <= x.t + 0.9)
              .map((x, i) => {
                const k = (t - x.t) / 0.9;
                const z = ents[x.id].hull.size * ZOOM * zk;
                return (
                  <g key={`j${i}`} transform={`translate(${x.x} ${x.y})`} opacity={1 - k}>
                    <circle r={z * (0.5 + k * 2.5)} fill="none" stroke="#a5f3fc" strokeWidth={2} />
                    <line x1={0} y1={0} x2={(ents[x.id].orig === 'P' ? -1 : 1) * 260 * k} y2={0} stroke="#e0f2fe" strokeWidth={3 * (1 - k)} />
                  </g>
                );
              })}
            {/* capturas */}
            {sim.evs
              .filter((x) => x.k === 'capture' && t >= x.t && t <= x.t + 2)
              .map((x, i) => {
                const p = pos(x.id);
                return (
                  <text key={`c${i}`} x={p?.x ?? x.x} y={(p?.y ?? x.y) - (48 + (t - x.t) * 10) * zk} textAnchor="middle" fontSize={20 * zk} fontWeight="bold" fill={x.side === 'P' ? '#fca5a5' : FAC_COL[fac]} opacity={1 - (t - x.t) / 2}>
                    {x.side === 'P' ? L('⚑ ¡CAPTURADA!', '⚑ CAPTURED!') : L('⚑ ¡NOS LA TOMAN!', '⚑ SHIP LOST TO BOARDERS!')}
                  </text>
                );
              })}
          </svg>

          {/* sucesos */}
          <div className="pointer-events-none absolute left-2 top-2 space-y-0.5 text-[11px]">
            {recent.map((x, i) => (
              <div key={`${x.t}-${x.k}-${x.id}-${i}`} className="rounded bg-black/70 px-1.5 py-0.5" style={{ opacity: 0.5 + (i / recent.length) * 0.5 }}>
                <span className="font-mono text-slate-500">{x.t.toFixed(1)}s</span> {evText(x, ents)}
              </div>
            ))}
          </div>

          {orders && fleetAlive && (
            <div className="absolute right-2 top-2 w-80">
              <OrdenesNaval g={gstate()!} f={fleetAlive} />
            </div>
          )}

          <div className="absolute bottom-2 left-1/2 w-[min(640px,92%)] -translate-x-1/2">
            <div
              className="h-1.5 cursor-pointer rounded bg-white/10"
              onClick={(ev) => {
                const r = (ev.currentTarget as HTMLDivElement).getBoundingClientRect();
                setT(((ev.clientX - r.left) / r.width) * end);
              }}
            >
              <div className="h-1.5 rounded bg-red-500" style={{ width: `${(t / end) * 100}%` }} />
            </div>
            {done && sim.pausa && (
              <div className="mt-2 rounded-lg border border-amber-400/70 bg-black/90 px-3 py-2 text-center text-sm">
                <div className="font-display text-base font-bold uppercase tracking-widest text-amber-200">⚔ {L('¡Masa crítica!', 'Critical mass!')}</div>
                <div className="mt-0.5 text-[12px] text-slate-200">
                  {L(
                    `Tus escuadras (${Math.round(sim.pausa.troops)}, hacían falta ${Math.round(sim.pausa.need)}${sim.pausa.elite ? ', de élite' : ''}) están dentro de ${sim.pausa.name} (casco ${Math.round(sim.pausa.hp * 100)} %). La batalla espera: ¿se asalta el puente?`,
                    `Your squads (${Math.round(sim.pausa.troops)}, ${Math.round(sim.pausa.need)} were needed${sim.pausa.elite ? ', elite' : ''}) are inside the ${sim.pausa.name} (hull ${Math.round(sim.pausa.hp * 100)}%). The battle waits: storm the bridge?`,
                  )}
                </div>
                {sim.pausa.hp < 0.35 && (
                  <label className="mt-1 flex cursor-pointer items-center justify-center gap-1.5 text-[12px] text-sky-200" title={L('La nave está muy dañada: si se gana, salta al hiperespacio y sale de la batalla. No vuelve, ni las escuadras que la tomaron, pero el enemigo la pierde.', 'The ship is badly damaged: if won, she jumps to warp and leaves the battle. Neither she nor the squads that took her return, but the enemy loses her.')}>
                    <input type="checkbox" checked={salto} onChange={(e) => setSalto(e.target.checked)} />
                    🌀 {L('Si se gana, saltar al hiperespacio con ella (no vuelve)', 'If won, jump to warp with her (she won’t return)')}
                  </label>
                )}
                {onAsalto && (
                  <div className="mt-2 flex flex-wrap justify-center gap-2">
                    <button onClick={() => onAsalto('tablero', salto)} className="rounded border border-red-500/70 bg-red-900/60 px-3 py-1 font-bold text-red-50 hover:bg-red-800/70">
                      ⚔ {L('Librar el asalto en el tablero', 'Fight the assault on the board')}
                    </button>
                    <button onClick={() => onAsalto('circe', salto)} className="rounded border border-fuchsia-500/60 bg-fuchsia-950/60 px-3 py-1 font-bold text-fuchsia-100 hover:bg-fuchsia-900/60" title={L('Circe lo libra al instante con tus unidades; su moral sube o baja con el resultado.', 'Circe fights it instantly with your units; her morale rises or falls with the result.')}>
                      🜏 {L('Que lo resuelva Circe', 'Let Circe resolve it')}
                    </button>
                  </div>
                )}
                {onDecline && <button className="mt-2 text-xs text-amber-200 underline" onClick={onDecline}>{L('Continuar el combate naval sin asaltar el puente', 'Continue the naval battle without storming the bridge')}</button>}
                {!onAsalto && !onDecline && <div className="mt-1 text-[11px] text-slate-400">{L('Aquí no se puede decidir el asalto.', 'The assault cannot be decided here.')}</div>}
              </div>
            )}
            {done && !sim.pausa && (
              <div className={`mt-2 rounded-lg border px-3 py-2 text-center text-sm font-bold ${res.winner === 'P' ? 'border-emerald-500/60 bg-emerald-950/80 text-emerald-200' : 'border-red-500/60 bg-red-950/80 text-red-200'}`}>
                {res.winner === 'P' ? L('⚓ VICTORIA', '⚓ VICTORY') : L('💀 DERROTA', '💀 DEFEAT')} · {L('bajas propias:', 'own losses:')} {Object.values(res.lostP).reduce((x, y) => x + y, 0)}
                {res.captured ? L(` · ⚑ ${res.captured} capturadas`, ` · ⚑ ${res.captured} captured`) : ''}
                {res.troopsLost ? L(` · ${res.troopsLost} escuadras caídas`, ` · ${res.troopsLost} squads lost`) : ''}
                {res.rescued ? L(` · 🛟 ${res.rescued} recogidas de las cápsulas`, ` · 🛟 ${res.rescued} picked up from pods`) : ''}
                {res.minas ? L(` · 💣 tus minas: ${res.minas} de daño`, ` · 💣 your mines: ${res.minas} damage`) : ''}
                {res.jumpedP ? L(` · 🌀 ${res.jumpedP} se salvan saltando`, ` · 🌀 ${res.jumpedP} saved by jumping`) : ''}
                {res.jumpedE ? L(` · 🌀 ${res.jumpedE} enemigas huyen saltando`, ` · 🌀 ${res.jumpedE} enemy jumped away`) : ''}
                {res.fled ? L(` · ${res.fled} civiles escapan`, ` · ${res.fled} civilians fled`) : ''} · {L('fuerza enemiga destruida:', 'enemy strength destroyed:')} {res.killedE}
                {res.taken?.length ? (
                  <div className="mt-1 text-[12px] font-normal text-amber-200">
                    🪝 {L(
                      `Botín: ${res.taken.map((x) => x.name).join(', ')}. En el panel de la flota: desguázala ya o libra el abordaje en el tablero para quedártela.`,
                      `Spoils: ${res.taken.map((x) => x.name).join(', ')}. In the fleet panel: scrap it now or fight the boarding on the table to keep it.`,
                    )}
                  </div>
                ) : null}
              </div>
            )}
            <div className="mt-1 flex flex-wrap justify-center gap-3 text-[10px] text-slate-500">
              <span style={{ color: SHOT_COLOR.cinetico }}>⁃ {L('cinético', 'kinetic')}</span>
              <span style={{ color: SHOT_COLOR.lanza }}>━ {L('lanza de energía', 'energy lance')}</span>
              <span style={{ color: SHOT_COLOR.riel }}>─ {L('riel', 'rail')}</span>
              <span style={{ color: SHOT_COLOR.misil }}>● {L('torpedo', 'torpedo')}</span>
              <span style={{ color: SHOT_COLOR.caza }}>· {L('cazas', 'fighters')}</span>
              <span style={{ color: '#fde68a' }}>➤ {L('lancha de abordaje', 'boarding craft')}</span>
              <span style={{ color: '#38bdf8' }}>◯ {L('escudos', 'shields')}</span>
              <span>{L('Espacio: pausa · clic en una nave: su alcance', 'Space: pause · click a ship: its range')}</span>
            </div>
          </div>
        </div>

        <Roster title={rec.theirs.name} color={FAC_COL[fac]} list={ships('E')} pos={pos} t={t} deaths={deaths} sel={sel} onSel={setSel} fac={fac} rec={rec} evs={sim.evs} />
      </div>
    </div>
  );
}

/** El sistema solar de fondo: la estrella, las órbitas y cada planeta con su foto (los mismos que el mapa orbital). */
function SystemLayer({ map, zk }: { map: NavalMap; zk: number }) {
  const star = map.bodies[0];
  const black = map.star.kind === 'agujero negro';
  return (
    <g>
      <defs>
        <radialGradient id="nv-star">
          <stop offset="0%" stopColor={black ? '#000' : '#fff'} />
          <stop offset="35%" stopColor={map.star.color} />
          <stop offset="100%" stopColor={map.star.color} stopOpacity="0" />
        </radialGradient>
      </defs>
      {map.bodies
        .filter((b) => b.orbit > 0)
        .map((b) => (
          <circle key={`o${b.id}`} r={b.orbit} fill="none" stroke={b.kind === 'asteroides' ? 'rgba(168,162,158,0.22)' : 'rgba(173,139,139,0.12)'} strokeWidth={b.kind === 'asteroides' ? 60 : 2 * zk} />
        ))}
      {map.star.img ? (
        <>
          {/* 🎨 la estrella pintada (quásar, magnetar, Wolf-Rayet…): el negro de su cuadro se funde con el espacio */}
          <circle r={star.r * 2.2} fill="url(#nv-star)" opacity={0.3} />
          <image href={`${import.meta.env.BASE_URL}estrellas/${map.star.img}.jpg`} x={-star.r * 2.6} y={-star.r * 2.6} width={star.r * 5.2} height={star.r * 5.2} style={{ mixBlendMode: 'screen' }} pointerEvents="none" />
        </>
      ) : (
        <>
          <circle r={star.r * 2.6} fill="url(#nv-star)" opacity={0.8} />
          <circle r={star.r} fill={black ? '#000' : map.star.color} stroke={black ? '#7c3aed' : 'none'} strokeWidth={4} />
        </>
      )}
      {map.bodies.slice(1).map((b, i) => (
        <BodyG key={b.id} b={b} anchor={i + 1 === map.anchor} zk={zk} />
      ))}
    </g>
  );
}
function BodyG({ b, anchor, zk }: { b: MapBody; anchor: boolean; zk: number }) {
  const own = useFoto('planetas', b.foto ?? 'x');
  const alt = useFoto('planetas', PLANET_STAND_IN[b.foto ?? ''] ?? b.foto ?? 'x');
  const url = b.foto ? own || alt : null;
  const cid = `nvb-${b.id}`;
  const d = Math.hypot(b.x, b.y) || 1;
  const lx = 50 - (b.x / d) * 22;
  const ly = 50 - (b.y / d) * 22;
  return (
    <g pointerEvents="none">
      {b.kind === 'anomalia' ? (
        <circle cx={b.x} cy={b.y} r={b.r} fill={b.col} opacity={0.14} />
      ) : b.kind === 'estacion' ? (
        <rect x={b.x - b.r * 0.7} y={b.y - b.r * 0.7} width={b.r * 1.4} height={b.r * 1.4} fill={b.col} transform={`rotate(45 ${b.x} ${b.y})`} />
      ) : url ? (
        <>
          <defs>
            <clipPath id={cid}>
              <circle cx={b.x} cy={b.y} r={b.r} />
            </clipPath>
            <radialGradient id={`${cid}-s`} cx={`${lx}%`} cy={`${ly}%`} r="80%">
              <stop offset="45%" stopColor="#000" stopOpacity="0" />
              <stop offset="100%" stopColor="#000" stopOpacity="0.85" />
            </radialGradient>
          </defs>
          <circle cx={b.x} cy={b.y} r={b.r * 1.15} fill={b.col} opacity={0.16} />
          <image href={url} x={b.x - b.r * 1.35} y={b.y - b.r * 1.35} width={b.r * 2.7} height={b.r * 2.7} clipPath={`url(#${cid})`} preserveAspectRatio="xMidYMid slice" />
          <circle cx={b.x} cy={b.y} r={b.r} fill={`url(#${cid}-s)`} />
        </>
      ) : (
        <circle cx={b.x} cy={b.y} r={b.r} fill={b.col} opacity={0.85} />
      )}
      {b.kind === 'gigante' && <ellipse cx={b.x} cy={b.y} rx={b.r * 1.7} ry={b.r * 0.45} fill="none" stroke={b.col} strokeOpacity={0.5} strokeWidth={4} />}
      {anchor && <circle cx={b.x} cy={b.y} r={b.r + 40} fill="none" stroke="#fbbf24" strokeOpacity={0.35} strokeDasharray="10 14" strokeWidth={2 * zk} />}
      <text x={b.x} y={b.y + b.r + 26 * zk} textAnchor="middle" fontSize={14 * zk} fill="#94a3b8" opacity={0.8}>
        {b.name}
      </text>
    </g>
  );
}

function evText(x: NavalEv, ents: Ent[]): string {
  const n = (id?: number) => (id === undefined ? '?' : ents[id]?.name ?? '?');
  const who = (id: number) => (ents[id]?.orig === 'P' ? '🟥' : '⬛');
  switch (x.k) {
    case 'board':
      return `${who(x.by ?? x.id)} ⚔ ${L(`${n(x.by)} aborda ${n(x.id)}`, `${n(x.by)} boards ${n(x.id)}`)}`;
    case 'capture':
      return `⚑ ${L(`${n(x.id)} cae en manos ${x.side === 'P' ? 'tuyas' : 'enemigas'}`, `${n(x.id)} falls to ${x.side === 'P' ? 'you' : 'the enemy'}`)}`;
    case 'repel':
      return `🛡 ${L(`${n(x.id)} rechaza el abordaje`, `${n(x.id)} repels the boarders`)}`;
    case 'boom':
      return `${who(x.id)} 💥 ${L(`${n(x.id)} destruida`, `${n(x.id)} destroyed`)}`;
    case 'shDown':
      return `${who(x.id)} ⚠ ${L(`escudos caídos en ${n(x.id)}`, `shields down on ${n(x.id)}`)}`;
    case 'abandon':
      return `${who(x.id)} 🛟 ${L(`${n(x.id)}: ¡abandonad la nave!`, `${n(x.id)}: abandon ship!`)}`;
    case 'rescue':
      return `${who(x.id)} 🛟 ${L(`${n(x.id)} recoge una cápsula`, `${n(x.id)} picks up a pod`)}`;
    case 'regroup':
      return `${who(x.id)} ↺ ${L(`${n(x.id)} se repliega hacia ${n(x.by)}`, `${n(x.id)} falls back towards ${n(x.by)}`)}`;
    case 'tele':
      return `${who(x.by ?? x.id)} ✨ ${L(`escuadras teletransportadas dentro de ${n(x.id)}`, `squads teleported inside ${n(x.id)}`)}`;
    case 'asalto':
      return `⚔ ${L(`¡masa crítica en ${n(x.id)}: asalto al puente!`, `critical mass aboard ${n(x.id)}: storming the bridge!`)}`;
    case 'jumpStart':
      return `${who(x.id)} 🌀 ${L(`${n(x.id)} carga el salto al hiperespacio`, `${n(x.id)} charges its warp jump`)}`;
    case 'salto':
      return `${who(x.id)} 🌀 ${L(`${n(x.id)} salta al hiperespacio`, `${n(x.id)} jumps to warp`)}`;
    default:
      return '';
  }
}

/** Un disparo: proyectiles cinéticos, rayos de energía, riel, torpedos y el impacto (azul en el escudo, naranja en el casco). */
function ShotFx({ s, t, frameAt }: { s: Shot; t: number; frameAt: (t: number) => { e: FrameEnt[] } }) {
  const k = s.dur > 0 ? (t - s.t) / s.dur : 1;
  const tx = s.hit ? s.tx : s.tx + ((s.from * 37) % 40) - 20;
  const ty = s.hit ? s.ty : s.ty + ((s.from * 53) % 30) - 15;
  const impact = s.hit && !s.icpt && t >= s.t + s.dur && t <= s.t + s.dur + 0.3;
  let body: React.ReactNode = null;
  if (k <= 1) {
    if (s.kind === 'cinetico') {
      const x = s.fx + (tx - s.fx) * k;
      const y = s.fy + (ty - s.fy) * k;
      const L2 = 0.06;
      const bx = s.fx + (tx - s.fx) * Math.max(0, k - L2);
      const by = s.fy + (ty - s.fy) * Math.max(0, k - L2);
      body = (
        <>
          {t - s.t < 0.06 && <circle cx={s.fx} cy={s.fy} r={4} fill="#fef3c7" opacity={0.9} />}
          <line x1={bx} y1={by} x2={x} y2={y} stroke={SHOT_COLOR.cinetico} strokeWidth={2} strokeLinecap="round" />
        </>
      );
    } else if (s.kind === 'misil') {
      const kk = s.icpt ? Math.min(k, 0.8) : k;
      if (s.icpt && k > 0.8) body = null;
      else {
        const bend = Math.sin(kk * Math.PI) * 34 * (s.from % 2 ? 1 : -1);
        const x = s.fx + (tx - s.fx) * kk;
        const y = s.fy + (ty - s.fy) * kk + bend;
        const k2 = Math.max(0, kk - 0.08);
        const x2 = s.fx + (tx - s.fx) * k2;
        const y2 = s.fy + (ty - s.fy) * k2 + Math.sin(k2 * Math.PI) * 34 * (s.from % 2 ? 1 : -1);
        body = (
          <>
            <line x1={x2} y1={y2} x2={x} y2={y} stroke="#fdba74" strokeOpacity={0.5} strokeWidth={1.5} />
            <circle cx={x} cy={y} r={2.8} fill={SHOT_COLOR.misil} />
          </>
        );
      }
    } else if (s.kind === 'riel') {
      body = <line x1={s.fx} y1={s.fy} x2={tx} y2={ty} stroke={SHOT_COLOR.riel} strokeWidth={1.4} opacity={0.95} filter="url(#glow)" />;
    }
  }
  if (s.kind === 'lanza' && t - s.t <= 0.3) {
    const o = 1 - (t - s.t) / 0.3;
    body = (
      <g opacity={o}>
        <line x1={s.fx} y1={s.fy} x2={tx} y2={ty} stroke={SHOT_COLOR.lanza} strokeWidth={6} strokeOpacity={0.35} />
        <line x1={s.fx} y1={s.fy} x2={tx} y2={ty} stroke="#f5f3ff" strokeWidth={1.6} filter="url(#glow)" />
      </g>
    );
  }
  if (s.kind === 'caza' && t - s.t <= 0.12) body = <line x1={s.fx} y1={s.fy} x2={tx} y2={ty} stroke={SHOT_COLOR.caza} strokeWidth={0.8} />;
  let fx: React.ReactNode = null;
  if (impact) {
    const tgt = frameAt(s.t + s.dur).e[s.to];
    const kk = (t - s.t - s.dur) / 0.3;
    if (tgt && tgt.sh > 0 && s.kind !== 'riel') fx = <circle cx={s.tx} cy={s.ty} r={10 + kk * 10} fill="none" stroke="#38bdf8" strokeWidth={2.5} opacity={1 - kk} />;
    else fx = <circle cx={s.tx} cy={s.ty} r={3 + kk * 6} fill="#fb923c" opacity={1 - kk} />;
  }
  return (
    <>
      {body}
      {fx}
    </>
  );
}

/** Una nave en el radar: silueta, escudo (que se levanta, cae y se vuelve a levantar), vida y abordajes. */
function Blip({ e, p, col, t, sel, evs, onSel, zk = 1 }: { e: Ent; p: FrameEnt; col: string; t: number; sel: boolean; evs: NavalEv[]; onSel: (id: number) => void; zk?: number }) {
  const z = e.hull.size * ZOOM;
  const dir = e.orig === 'P' ? 1 : -1;
  const up = evs.find((x) => x.k === 'shUp' && x.id === e.id && t >= x.t && t <= x.t + 0.8);
  const down = evs.find((x) => x.k === 'shDown' && x.id === e.id && t >= x.t && t <= x.t + 0.9);
  const ab = evs.find((x) => x.k === 'abandon' && x.id === e.id && t >= x.t);
  const capNow = evs.some((x) => x.k === 'capture' && x.id === e.id && t >= x.t);
  if (e.decoy)
    return (
      <g transform={`translate(${p.x} ${p.y}) scale(${zk})`} opacity={0.75}>
        <g transform={`rotate(${p.a})`}>
          <path d={`M${z * 1.3} 0 L${-z} ${z * 0.7} L${-z * 0.5} 0 L${-z} ${-z * 0.7} Z`} fill="none" stroke={col} strokeDasharray="3 3" strokeWidth={1.4} />
        </g>
        <text y={z + 14} textAnchor="middle" fontSize={10} fill={col} opacity={0.8}>
          🎭 {L('señuelo', 'decoy')}
        </text>
      </g>
    );
  const shk = e.maxSh ? p.sh / e.maxSh : 0;
  return (
    <g transform={`translate(${p.x} ${p.y}) scale(${zk})`} onClick={(ev) => (ev.stopPropagation(), onSel(e.id))} style={{ cursor: 'pointer' }}>
      {sel && <circle r={z * 2.4} fill="none" stroke="#fff" strokeOpacity={0.6} strokeDasharray="2 3" />}
      {p.on && shk > 0 && <ellipse rx={z * 1.7} ry={z * 1.2} fill="#38bdf8" fillOpacity={0.05 + 0.08 * shk} stroke="#38bdf8" strokeOpacity={0.2 + 0.6 * shk} strokeWidth={1.3} />}
      {up && <ellipse rx={z * 1.7 * ((t - up.t) / 0.8)} ry={z * 1.2 * ((t - up.t) / 0.8)} fill="none" stroke="#7dd3fc" strokeWidth={2} opacity={1 - (t - up.t) / 0.8} />}
      {down && (
        <>
          <ellipse rx={z * (1.7 + (t - down.t) * 2)} ry={z * (1.2 + (t - down.t) * 1.4)} fill="none" stroke="#38bdf8" strokeWidth={1.6} strokeDasharray="3 4" opacity={1 - (t - down.t) / 0.9} />
          <text y={-z * 1.6 - 6} textAnchor="middle" fontSize={9} fill="#7dd3fc" opacity={1 - (t - down.t) / 0.9}>
            {L('ESCUDOS ABAJO', 'SHIELDS DOWN')}
          </text>
        </>
      )}
      <g transform={`rotate(${p.a ?? (dir > 0 ? 0 : 180)})`}>
        <path d={`M${z * 1.3} 0 L${-z} ${z * 0.7} L${-z * 0.5} 0 L${-z} ${-z * 0.7} Z`} fill={col} stroke="#070304" strokeWidth={1} />
        {/* baterías de los costados */}
        <line x1={-z * 0.5} y1={z * 0.42} x2={z * 0.5} y2={z * 0.25} stroke="#070304" strokeWidth={1.2} strokeOpacity={0.6} />
        <line x1={-z * 0.5} y1={-z * 0.42} x2={z * 0.5} y2={-z * 0.25} stroke="#070304" strokeWidth={1.2} strokeOpacity={0.6} />
      </g>
      {ab && (
        <text y={-z * 1.6 - 6} textAnchor="middle" fontSize={9} fill="#fecaca" opacity={0.6 + Math.sin(t * 9) * 0.4}>
          {L('¡ABANDONAD LA NAVE!', 'ABANDON SHIP!')}
        </text>
      )}
      {p.j >= 0 && (
        <>
          <circle r={z * (1.9 - p.j * 0.6)} fill="none" stroke="#a5f3fc" strokeOpacity={0.3 + p.j * 0.6} strokeWidth={1.5} strokeDasharray="6 5" transform={`rotate(${t * 240})`} />
          <text y={-z * 1.6 - 6} textAnchor="middle" fontSize={9} fill="#a5f3fc">
            🌀 {L('SALTO', 'JUMP')} {Math.round(p.j * 100)} %
          </text>
        </>
      )}
      {capNow && (
        <text y={-z - 4} textAnchor="middle" fontSize={10}>
          ⚑
        </text>
      )}
      {p.b >= 0 && (
        <>
          <circle r={z * 1.5} fill="none" stroke="#fde68a" strokeOpacity={0.25} strokeWidth={3} />
          <circle r={z * 1.5} fill="none" stroke="#fde68a" strokeWidth={3} strokeDasharray={`${p.b * z * 9.4} 999`} transform="rotate(-90)" />
          <text y={4} textAnchor="middle" fontSize={11 + Math.sin(t * 10) * 2}>
            ⚔
          </text>
        </>
      )}
      <rect x={-z} y={z + 4} width={z * 2} height={3.5} fill="#2F1D1F" />
      <rect x={-z} y={z + 4} width={z * 2 * Math.max(0, p.hp / e.maxHp)} height={3.5} fill={p.hp / e.maxHp > 0.5 ? '#4ade80' : p.hp / e.maxHp > 0.25 ? '#facc15' : '#ef4444'} />
      <text y={z + 18} textAnchor="middle" fontSize={11} fill={col} opacity={0.8}>
        {e.name}
      </text>
    </g>
  );
}

/** Cada nave en su recuadro: foto, clase, casco, escudo y lo que le pasa. */
function Roster({
  title,
  color,
  list,
  pos,
  t,
  deaths,
  sel,
  onSel,
  fac,
  rec,
  evs,
}: {
  title: string;
  color: string;
  list: Ent[];
  pos: (id: number) => FrameEnt | null;
  t: number;
  deaths: Record<number, { t: number }>;
  sel: number | null;
  onSel: (id: number) => void;
  fac: string;
  rec: NavalRecord;
  evs: NavalEv[];
}) {
  return (
    <div className="w-[300px] shrink-0 overflow-y-auto border-x border-red-900/40 bg-black/80 p-1.5">
      <div className="mb-1 truncate px-0.5 text-[12px] font-bold" style={{ color }}>
        {title}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {list.map((e) => {
          const p = pos(e.id);
          const dead = deaths[e.id] !== undefined && t >= deaths[e.id].t;
          const fled = !!p?.fled;
          const theirsNow = p && p.side !== e.orig;
          const hp = dead ? 0 : Math.max(0, p?.hp ?? 0);
          const hpk = hp / e.maxHp;
          const shk = e.maxSh ? Math.max(0, p?.sh ?? 0) / e.maxSh : 0;
          const raising = evs.some((x) => x.k === 'shUp' && x.id === e.id && t >= x.t && t <= x.t + 1.2) && shk < 0.95;
          const st = dead
            ? L('✝ destruida', '✝ destroyed')
            : fled
              ? evs.some((x) => x.k === 'salto' && x.id === e.id)
                ? L('🌀 saltó al hiperespacio', '🌀 jumped to warp')
                : L('↩ huye', '↩ fled')
              : theirsNow
                ? e.orig === 'P'
                  ? L('⚑ abordada: perdida', '⚑ boarded: lost')
                  : L('⚑ capturada', '⚑ captured')
                : p && p.b >= 0
                  ? p.b >= 0.5
                    ? L(`⚔ tomada al ${Math.round(p.b * 100)} %: sin fuego ni motores`, `⚔ ${Math.round(p.b * 100)}% taken: no guns, no engines`)
                    : L(`⚔ abordada ${Math.round(p.b * 100)} %: fuego lento`, `⚔ boarded ${Math.round(p.b * 100)}%: slow fire`)
                  : p && p.j >= 0
                    ? L(`🌀 cargando salto ${Math.round(p.j * 100)} %`, `🌀 jump charging ${Math.round(p.j * 100)}%`)
                  : e.maxSh && !p?.on
                    ? L('⚠ escudos caídos', '⚠ shields down')
                    : raising
                      ? L('🔰 levantando escudos', '🔰 raising shields')
                      : e.orig === 'P' && !e.hull.civil
                        ? `${ORDEN_INFO[e.orden].sign} ${ORDEN_INFO[e.orden].name}`
                        : e.hull.civil
                          ? L('civil', 'civilian')
                          : '';
          const k = e.orig === 'P' ? e.cls : `nave_${fac}`;
          return (
            <button
              key={e.id}
              onClick={() => onSel(e.id)}
              className={`flex flex-col overflow-hidden rounded-md border text-left transition ${sel === e.id ? 'border-white/70' : theirsNow ? 'border-amber-400/70' : 'border-white/10'} ${dead ? 'opacity-35 grayscale' : ''} bg-black/60 hover:border-white/40`}
            >
              <div className="relative">
                <Foto dir="naves" k={k} name={e.name} className="h-16 w-full" sign={<span className="text-2xl">{e.orig === 'P' ? '🚀' : '🛸'}</span>} label={false} />
                {dead && <div className="absolute inset-0 flex items-center justify-center text-3xl">💥</div>}
                {theirsNow && !dead && <div className="absolute right-1 top-0.5 text-lg">⚑</div>}
              </div>
              <div className="px-1 pb-1 pt-0.5">
                <div className="truncate text-[11px] font-bold" style={{ color: e.orig === 'P' ? '#fecaca' : color }}>
                  {e.name}
                </div>
                <div className="mt-0.5 h-1 rounded bg-white/10">
                  <div className="h-1 rounded" style={{ width: `${hpk * 100}%`, background: hpk > 0.5 ? '#4ade80' : hpk > 0.25 ? '#facc15' : '#ef4444' }} />
                </div>
                {e.maxSh > 0 && (
                  <div className="mt-0.5 h-1 rounded bg-white/10">
                    <div className="h-1 rounded" style={{ width: `${shk * 100}%`, background: '#38bdf8' }} />
                  </div>
                )}
                <div className="mt-0.5 truncate text-[9px] text-slate-400">{st || ' '}</div>
              </div>
            </button>
          );
        })}
      </div>
      {rec.ours.legion && title === rec.ours.name && <div className="mt-1 text-[10px] text-amber-200/80">{L('⚔ Legión a bordo: abordajes de élite.', '⚔ Legion aboard: elite boardings.')}</div>}
    </div>
  );
}
