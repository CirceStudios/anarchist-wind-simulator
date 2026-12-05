import { ReactNode, useEffect, useRef, useState } from 'react';
import { generateCoherentClusterOffsets } from '../engine/combatEngine';
import { DeploymentMapType, ObjectiveMarker, TerrainZone } from '../types/warhammer';
import Cogitator from './Cogitator';
import {
  Arrow,
  BOARD_UNITS,
  BoardUnitInfo,
  Mood,
  Placement,
  Pos,
  Ring,
  TUTORIAL_OBJECTIVES,
  TUTORIAL_TERRAIN,
} from './scenes';

const W = 60;
const H = 44;

export const RESERVE_POS: Pos = { x: 5, y: 4 };

function modelRadius(u: BoardUnitInfo): number {
  if (u.ovalMm) return (u.ovalMm[0] + u.ovalMm[1]) / 2 / 25.4 / 2;
  return u.baseMm / 25.4 / 2;
}

export function unitRadius(u: BoardUnitInfo): number {
  const offs = generateCoherentClusterOffsets(u.models, u.baseMm);
  const r = modelRadius(u);
  return Math.max(...offs.map((o) => Math.hypot(o.x, o.y))) + r;
}

const friendly_ = (u: BoardUnitInfo) => u.side === 'FRIENDLY';

/** Zonas de despliegue oficiales como trazados SVG (rojo = tú, azul = rival). */
const ZONES: Record<DeploymentMapType, { P: string; E: string; lp: Pos; le: Pos }> = {
  'Hammer and Anvil': { P: 'M0 0H18V44H0Z', E: 'M42 0H60V44H42Z', lp: { x: 9, y: 42 }, le: { x: 51, y: 42 } },
  'Dawn of War': { P: 'M0 0H60V12H0Z', E: 'M0 32H60V44H0Z', lp: { x: 30, y: 2.5 }, le: { x: 30, y: 42.5 } },
  'Sweeping Engagement': { P: 'M0 0H16V22H20V44H0Z', E: 'M40 0H60V44H44V22H40Z', lp: { x: 9, y: 42 }, le: { x: 51, y: 42 } },
  'Crucible of Battle': { P: 'M0 0H30L0 44Z', E: 'M60 0V44H30Z', lp: { x: 6, y: 3 }, le: { x: 54, y: 42 } },
  'Search and Destroy': { P: 'M0 0H30V13A9 9 0 0 0 21 22H0Z', E: 'M60 44H30V31A9 9 0 0 0 39 22H60Z', lp: { x: 8, y: 3 }, le: { x: 52, y: 42 } },
};

const RING_COLORS: Record<Ring['color'], string> = {
  red: '#ef4444',
  blue: '#60a5fa',
  gold: '#fbbf24',
  purple: '#c084fc',
  green: '#4ade80',
};

const ARROW_COLORS: Record<Arrow['kind'], string> = {
  move: '#e2e8f0',
  shoot: '#fb923c',
  charge: '#f43f5e',
  deep: '#c084fc',
};

interface Props {
  placements: Record<string, Placement>;
  alive: Record<string, number>;
  focus?: string[];
  rings?: Ring[];
  arrows?: Arrow[];
  highlight?: 'zones' | 'objectives' | 'reserve';
  guidePos: Pos;
  guideRadius?: number;
  guideSide?: 'left' | 'right';
  mood: Mood;
  talking: boolean;
  phaseBanner?: string;
  photos?: boolean; // fotos de las miniaturas del jugador dentro de cada peana
  // --- partida libre ---
  onBoardClick?: (p: Pos) => void;
  onUnitClick?: (id: string) => void;
  pending?: { P: string[]; E: string[] }; // despliegue alterno: aún por colocar (no es la Reserva)
  selected?: string | null;
  targets?: string[]; // unidades que se pueden elegir ahora mismo
  wounds?: Record<string, string>; // texto extra de heridas por unidad
  shake?: number; // cambia para sacudir el tablero (explosión)
  cogitatorHidden?: boolean;
  objectiveControl?: Record<string, 'P' | 'E' | null>; // colorea cada objetivo según quién lo controla
  units?: BoardUnitInfo[]; // otras batallas: otro ejército rival
  terrain?: TerrainZone[]; // otros mapas
  objectives?: ObjectiveMarker[];
  map?: DeploymentMapType;
  layers?: ReactNode; // capas didácticas en pulgadas (alcances, amenaza, Deep Strike…), bajo las unidades
  overlay?: ReactNode; // encima de todo (líneas de visión)
  onUnitHover?: (id: string | null) => void;
}

export const MINI_PHOTOS: Record<string, string> = Object.fromEntries(
  [
    'lord_discordant',
    'possessed',
    'master_of_possession',
    'legionaries',
    'master_of_executions',
    'havocs',
    'chaos_terminators',
    'obliterators',
  ].map((id) => [id, `${import.meta.env.BASE_URL}minis/${id}.jpg`])
);

export default function TutorialBoard({
  placements,
  alive,
  focus,
  rings,
  arrows,
  highlight,
  guidePos,
  guideRadius = 0,
  guideSide = 'right',
  mood,
  talking,
  phaseBanner,
  photos = true,
  onBoardClick,
  onUnitClick,
  pending,
  selected,
  targets,
  wounds,
  shake,
  cogitatorHidden,
  objectiveControl,
  units = BOARD_UNITS,
  terrain = TUTORIAL_TERRAIN,
  objectives = TUTORIAL_OBJECTIVES,
  map = 'Hammer and Anvil',
  layers,
  overlay,
  onUnitHover,
}: Props) {
  const UNIT_BY_ID = Object.fromEntries(units.map((u) => [u.id, u]));
  const leaderOf: Record<string, BoardUnitInfo> = Object.fromEntries(units.filter((u) => u.attachedTo).map((u) => [u.attachedTo!, u]));
  const zone = ZONES[map];
  const wrapRef = useRef<HTMLDivElement>(null);
  const [boardPx, setBoardPx] = useState(800);
  const [walking, setWalking] = useState(false);
  const [facing, setFacing] = useState<'left' | 'right'>('right');
  const lastGuide = useRef<Pos>(guidePos);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBoardPx(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // El Cogitador se coloca al lado del punto que explica, como un perrito fiel.
  const target: Pos = {
    x: Math.min(W - 5, Math.max(4, guidePos.x + (guideSide === 'left' ? -1 : 1) * (guideRadius + 4))),
    y: Math.min(H - 6, Math.max(6, guidePos.y - 1)),
  };

  useEffect(() => {
    const prev = lastGuide.current;
    const dx = target.x - prev.x;
    const dist = Math.hypot(dx, target.y - prev.y);
    lastGuide.current = target;
    const lookAt: 'left' | 'right' = guidePos.x < target.x ? 'left' : 'right';
    if (dist < 0.5) {
      setFacing(lookAt);
      return;
    }
    if (Math.abs(dx) > 0.5) setFacing(dx < 0 ? 'left' : 'right');
    setWalking(true);
    // Al llegar, se gira hacia lo que está explicando.
    const t = setTimeout(() => {
      setWalking(false);
      setFacing(lookAt);
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.x, target.y, guidePos.x]);

  const posOf = (ref: string | Pos): Pos | null => {
    if (typeof ref !== 'string') return ref;
    const obj = objectives.find((o) => o.id === ref);
    if (obj) return { x: obj.x, y: obj.y };
    const p = placements[ref];
    if (!p || p.hidden || p.reserve) return null;
    return { x: p.x, y: p.y };
  };

  const radiusOf = (ref: string | Pos): number =>
    typeof ref === 'string' && UNIT_BY_ID[ref] ? unitRadius(UNIT_BY_ID[ref]) : 0;

  const waiting = new Set([...(pending?.P ?? []), ...(pending?.E ?? [])]);
  const reserveUnits = units.filter((u) => placements[u.id]?.reserve && !placements[u.id]?.hidden && !waiting.has(u.id));
  const cogSize = Math.max(64, Math.min(140, boardPx * 0.12));

  return (
    <div ref={wrapRef} key={shake ? `s${shake}` : undefined} className={`relative w-full select-none ${shake ? 'tb-shake' : ''}`} style={{ aspectRatio: `${W} / ${H}` }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={`absolute inset-0 w-full h-full rounded-xl ${onBoardClick ? 'cursor-crosshair' : ''}`}
        onClick={(e) => {
          if (!onBoardClick) return;
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          onBoardClick({ x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H });
        }}
      >
        <defs>
          {photos &&
            Object.entries(MINI_PHOTOS).map(([id, href]) => (
              <pattern key={id} id={`mini-${id}`} patternContentUnits="objectBoundingBox" width="1" height="1">
                <image href={href} width="1" height="1" preserveAspectRatio="xMidYMid slice" />
              </pattern>
            ))}
          <pattern id="tb-grid" width="6" height="6" patternUnits="userSpaceOnUse">
            <path d="M6 0 L0 0 0 6" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="0.08" />
          </pattern>
          {(['move', 'shoot', 'charge', 'deep'] as const).map((k) => (
            <marker key={k} id={`tb-arrow-${k}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill={ARROW_COLORS[k]} />
            </marker>
          ))}
        </defs>

        <rect width={W} height={H} fill="#2b3226" />
        <rect width={W} height={H} fill="url(#tb-grid)" />

        {/* zonas de despliegue */}
        <path d={zone.P} fill="#ef4444" opacity={highlight === 'zones' ? 0.22 : 0.07} className="transition-opacity duration-700" />
        <path d={zone.E} fill="#3b82f6" opacity={highlight === 'zones' ? 0.22 : 0.07} className="transition-opacity duration-700" />
        {highlight === 'zones' && (
          <>
            <text x={zone.lp.x} y={zone.lp.y} textAnchor="middle" fontSize="1.6" fill="#fca5a5" fontWeight="700">TU ZONA</text>
            <text x={zone.le.x} y={zone.le.y} textAnchor="middle" fontSize="1.6" fill="#93c5fd" fontWeight="700">ZONA ENEMIGA</text>
          </>
        )}

        {/* terreno oficial */}
        {terrain.map((t) => (
          <TerrainPiece key={t.id} t={t} />
        ))}

        {/* objetivos */}
        {objectives.map((o) => {
          const owner = objectiveControl?.[o.id];
          const oc = owner === 'P' ? '#ef4444' : owner === 'E' ? '#3b82f6' : '#fbbf24';
          return (
          <g key={o.id}>
            <circle
              cx={o.x}
              cy={o.y}
              r={o.radiusInches}
              fill={oc}
              fillOpacity={highlight === 'objectives' ? 0.2 : 0.07}
              stroke={oc}
              strokeOpacity={highlight === 'objectives' || owner ? 0.9 : 0.4}
              strokeWidth={0.15}
              strokeDasharray="0.6 0.4"
              className={highlight === 'objectives' ? 'tb-pulse' : ''}
            />
            <circle cx={o.x} cy={o.y} r={0.8} fill={oc} stroke="#1f2937" strokeWidth={0.15} />
          </g>
          );
        })}

        {/* anillos */}
        {rings?.map((r, i) => {
          const p = posOf(r.at);
          if (!p) return null;
          const rad = r.r + radiusOf(r.at);
          return (
            <g key={`ring-${i}`} className="tb-fade-in">
              <circle
                cx={p.x}
                cy={p.y}
                r={rad}
                fill={RING_COLORS[r.color]}
                fillOpacity={0.06}
                stroke={RING_COLORS[r.color]}
                strokeWidth={0.18}
                strokeDasharray={r.dashed ? '0.8 0.5' : undefined}
              />
              {r.label && (
                <text x={p.x} y={p.y - rad - 0.4} textAnchor="middle" fontSize="1.4" fontWeight="700" fill={RING_COLORS[r.color]}>
                  {r.label}
                </text>
              )}
            </g>
          );
        })}

        {layers}

        {/* unidades */}
        {units.map((u) => {
          const p = placements[u.id];
          if (!p) return null;
          const visible = !p.hidden && !p.reserve;
          const n = Math.max(0, alive[u.id] ?? u.models);
          const offs = generateCoherentClusterOffsets(u.models, u.baseMm);
          const r = modelRadius(u);
          const focused = !focus || focus.length === 0 || focus.includes(u.id);
          const isTarget = targets?.includes(u.id);
          const photo = photos && friendly_(u) && MINI_PHOTOS[u.id];
          const friendly = u.side === 'FRIENDLY';
          const fill = friendly ? '#b91c1c' : '#1d4ed8';
          const stroke = friendly ? '#fecaca' : '#bfdbfe';
          const destroyed = n === 0;
          return (
            <g
              key={u.id}
              onClick={
                onUnitClick && visible && !destroyed
                  ? (e) => {
                      e.stopPropagation();
                      onUnitClick(u.id);
                    }
                  : undefined
              }
              className={onUnitClick && visible && !destroyed ? 'cursor-pointer' : undefined}
              onMouseEnter={onUnitHover && visible && !destroyed ? () => onUnitHover(u.id) : undefined}
              onMouseLeave={onUnitHover ? () => onUnitHover(null) : undefined}
              style={{
                transform: `translate(${p.x}px, ${p.y}px)`,
                transition: 'transform 1.8s cubic-bezier(.45,.05,.25,1), opacity .8s',
                opacity: visible ? (focused ? 1 : 0.35) : 0,
              }}
            >
              {selected === u.id && visible && (
                <circle r={unitRadius(u) + 1} fill="#fbbf24" fillOpacity={0.12} stroke="#fbbf24" strokeWidth={0.3} />
              )}
              {isTarget && visible && !destroyed && (
                <circle r={unitRadius(u) + 1} fill="#ef4444" fillOpacity={0.1} stroke="#f87171" strokeWidth={0.3} strokeDasharray="0.7 0.4" className="tb-pulse" />
              )}
              {focus?.includes(u.id) && visible && (
                <circle r={unitRadius(u) + 0.8} fill="none" stroke={friendly ? '#f87171' : '#60a5fa'} strokeWidth={0.25} className="tb-pulse" />
              )}
              {offs.map((o, i) => {
                if (i >= n && !destroyed) return null;
                const isLeader = u.leader && i === n - 1;
                const common = {
                  fill: destroyed ? '#374151' : photo ? `url(#mini-${u.id})` : isLeader ? '#ca8a04' : fill,
                  stroke: destroyed ? '#6b7280' : photo ? '#ef4444' : stroke,
                  strokeWidth: photo ? 0.2 : 0.12,
                  opacity: destroyed ? 0.5 : 1,
                };
                return u.ovalMm ? (
                  <ellipse key={i} cx={o.x} cy={o.y} rx={u.ovalMm[0] / 25.4 / 2} ry={u.ovalMm[1] / 25.4 / 2} {...common} />
                ) : (
                  <circle key={i} cx={o.x} cy={o.y} r={r} {...common} />
                );
              })}
              {!(u.attachedTo && !placements[u.attachedTo]?.hidden) && (
              <text
                y={p.y + unitRadius(u) + 1.6 > H ? -unitRadius(u) - 0.6 : unitRadius(u) + 1.3}
                textAnchor="middle"
                fontSize="1.15"
                fontWeight="700"
                fill={friendly ? '#fecaca' : '#bfdbfe'}
                stroke="#0b0f14"
                strokeWidth="0.25"
                paintOrder="stroke"
              >
                {destroyed ? `${u.label} ✝` : n < u.models ? `${u.label} (${n}/${u.models})` : u.label}
                {leaderOf[u.id] && !placements[leaderOf[u.id].id]?.hidden && (alive[leaderOf[u.id].id] ?? 1) > 0 ? ` + ${leaderOf[u.id].label}` : ''}
                {wounds?.[u.id] ? ` ${wounds[u.id]}` : ''}
              </text>
              )}
            </g>
          );
        })}

        {/* flechas */}
        {arrows?.map((a, i) => {
          const from = posOf(a.from);
          const to = posOf(a.to);
          if (!from || !to) return null;
          const dx = to.x - from.x;
          const dy = to.y - from.y;
          const len = Math.hypot(dx, dy) || 1;
          const r1 = typeof a.from === 'string' ? radiusOf(a.from) + 0.3 : 0;
          const r2 = radiusOf(a.to) + 0.6;
          const x1 = from.x + (dx / len) * r1;
          const y1 = from.y + (dy / len) * r1;
          const x2 = to.x - (dx / len) * r2;
          const y2 = to.y - (dy / len) * r2;
          return (
            <line
              key={`arrow-${i}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={ARROW_COLORS[a.kind]}
              strokeWidth={a.kind === 'move' ? 0.25 : 0.35}
              strokeDasharray={a.kind === 'move' || a.kind === 'deep' ? '0.8 0.5' : undefined}
              markerEnd={`url(#tb-arrow-${a.kind})`}
              className="tb-arrow"
            />
          );
        })}
        {overlay}
      </svg>

      {/* reserva */}
      <div
        hidden={units.length === 0}
        // no se come los clics del tablero (solo los nombres clicables los reciben); durante el despliegue va a tierra de nadie, fuera de las zonas
        className={`pointer-events-none absolute top-2 rounded-lg border px-2.5 py-1.5 text-[11px] leading-tight transition-all duration-500 ${waiting.size ? 'left-1/2 -translate-x-1/2' : 'left-2'} ${
          highlight === 'reserve' ? 'border-purple-400 bg-purple-950/80 shadow-[0_0_18px_rgba(192,132,252,0.5)]' : 'border-white/10 bg-black/50'
        }`}
      >
        {pending && (pending.P.length > 0 || pending.E.length > 0) && (
          <div className="mb-1.5 border-b border-white/10 pb-1.5">
            <div className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">Por desplegar</div>
            {(['P', 'E'] as const).map((s) =>
              pending[s].length ? (
                <div key={s}>
                  <div className={`text-[10px] uppercase tracking-wider ${s === 'P' ? 'text-red-300' : 'text-sky-300'}`}>{s === 'P' ? 'Caos' : 'Rival'}</div>
                  {units
                    .filter((u) => pending[s].includes(u.id))
                    .map((u) => (
                      <div key={u.id} onClick={onUnitClick && s === 'P' ? () => onUnitClick(u.id) : undefined} className={`pointer-events-auto text-slate-200 ${onUnitClick && s === 'P' ? 'cursor-pointer hover:text-amber-200' : 'text-slate-400'}`}>
                        ◆ {u.label}
                      </div>
                    ))}
                </div>
              ) : null
            )}
          </div>
        )}
        <div className="font-display text-xs font-bold uppercase tracking-wider text-purple-300">Reserva · Deep Strike</div>
        {reserveUnits.length === 0 ? (
          <div className="text-slate-500">vacía</div>
        ) : (
          reserveUnits.map((u) => (
            <div
              key={u.id}
              onClick={onUnitClick ? () => onUnitClick(u.id) : undefined}
              className={`pointer-events-auto text-slate-200 ${onUnitClick ? 'cursor-pointer hover:text-purple-200' : ''} ${selected === u.id ? 'font-bold text-amber-300' : ''}`}
            >
              ◆ {u.label}
            </div>
          ))
        )}
      </div>

      {/* banner de fase */}
      {phaseBanner && (
        <div key={phaseBanner} className="tb-banner pointer-events-none absolute left-1/2 top-[38%] -translate-x-1/2 whitespace-nowrap rounded-lg border border-amber-400/60 bg-black/80 px-6 py-2 font-display text-2xl font-bold uppercase tracking-widest text-amber-300 sm:text-4xl">
          {phaseBanner}
        </div>
      )}

      {/* el Cogitador */}
      <div
        hidden={cogitatorHidden}
        className="pointer-events-none absolute"
        style={{
          left: `${(target.x / W) * 100}%`,
          top: `${(target.y / H) * 100}%`,
          transform: 'translate(-50%, -60%)',
          transition: 'left 1.9s cubic-bezier(.45,.05,.25,1), top 1.9s cubic-bezier(.45,.05,.25,1)',
          zIndex: 20,
        }}
      >
        <Cogitator mood={mood} talking={talking} walking={walking} facing={facing} size={cogSize} />
      </div>
    </div>
  );
}

const WALL = '#0f766e';
const GOLD = '#d4a017';

// Dibuja una pieza del mapa oficial: ruina (muros verdes en L), barricada, muro o contenedores.
function TerrainPiece({ t }: { t: TerrainZone }) {
  const cx = t.x + t.width / 2;
  const cy = t.y + t.height / 2;
  const rot = t.angleDeg ? `rotate(${t.angleDeg} ${cx} ${cy})` : undefined;
  const { x, y, width: w, height: h } = t;

  if (t.outline) {
    const pts = t.outline.map((p) => `${p.x},${p.y}`).join(' ');
    const [a, b] = [t.outline[0], t.outline[1]];
    return (
      <g>
        <polygon points={pts} fill="#9ca3af" fillOpacity={0.55} stroke="#d1d5db" strokeOpacity={0.6} strokeWidth={0.12} />
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={WALL} strokeWidth={0.55} strokeLinecap="round" />
      </g>
    );
  }

  if (t.wallStyle === 'CONTAINER') {
    const long = w >= h;
    const n = 2;
    return (
      <g transform={rot}>
        <rect x={x} y={y} width={w} height={h} rx={0.3} fill="#9ca3af" fillOpacity={0.45} stroke="#d1d5db" strokeOpacity={0.5} strokeWidth={0.1} />
        {Array.from({ length: n }, (_, i) => {
          const f = (i + 0.5) / n;
          return (
            <ellipse
              key={i}
              cx={long ? x + w * f : cx}
              cy={long ? cy : y + h * f}
              rx={long ? w / (n * 2.4) : w * 0.36}
              ry={long ? h * 0.36 : h / (n * 2.4)}
              fill={WALL}
              stroke="#064e3b"
              strokeWidth={0.12}
            />
          );
        })}
      </g>
    );
  }

  if (t.wallStyle === 'BAR_H' || t.wallStyle === 'BAR_V') {
    const horiz = t.wallStyle === 'BAR_H';
    const green = !!t.losBlocked; // muro alto (verde) frente a barricada baja (dorada)
    const color = green ? WALL : GOLD;
    const posts = Math.max(2, Math.round((horiz ? w : h) / 2.5));
    return (
      <g transform={rot}>
        <rect x={x} y={y} width={w} height={h} rx={0.3} fill="#9ca3af" fillOpacity={0.35} />
        {horiz ? (
          <line x1={x + 0.3} y1={cy} x2={x + w - 0.3} y2={cy} stroke={color} strokeWidth={green ? 0.7 : 0.3} strokeLinecap="round" />
        ) : (
          <line x1={cx} y1={y + 0.3} x2={cx} y2={y + h - 0.3} stroke={color} strokeWidth={green ? 0.7 : 0.3} strokeLinecap="round" />
        )}
        {!green &&
          Array.from({ length: posts }, (_, i) => {
            const f = (i + 1) / (posts + 1);
            return horiz ? (
              <line key={i} x1={x + w * f} y1={cy - 0.5} x2={x + w * f} y2={cy + 0.5} stroke={GOLD} strokeWidth={0.22} />
            ) : (
              <line key={i} x1={cx - 0.5} y1={y + h * f} x2={cx + 0.5} y2={y + h * f} stroke={GOLD} strokeWidth={0.22} />
            );
          })}
      </g>
    );
  }

  // Ruina: huella gris + muros en L en la esquina indicada.
  const L = 0.62;
  const walls: [number, number, number, number][] = [];
  if (t.wallStyle === 'L_TOP_LEFT') walls.push([x, y, x + w * L, y], [x, y, x, y + h * L]);
  if (t.wallStyle === 'L_TOP_RIGHT') walls.push([x + w * (1 - L), y, x + w, y], [x + w, y, x + w, y + h * L]);
  if (t.wallStyle === 'L_BOTTOM_LEFT') walls.push([x, y + h * (1 - L), x, y + h], [x, y + h, x + w * L, y + h]);
  if (t.wallStyle === 'L_BOTTOM_RIGHT') walls.push([x + w, y + h * (1 - L), x + w, y + h], [x + w * (1 - L), y + h, x + w, y + h]);
  if (t.wallStyle === 'U_SHAPE') walls.push([x, y, x + w, y], [x, y, x, y + h], [x + w, y, x + w, y + h]);
  return (
    <g transform={rot}>
      <rect x={x} y={y} width={w} height={h} rx={0.25} fill="#9ca3af" fillOpacity={0.55} stroke="#d1d5db" strokeOpacity={0.6} strokeWidth={0.12} />
      {t.splitDiagonal && <line x1={x} y1={y + h} x2={x + w} y2={y} stroke="#e5e7eb" strokeOpacity={0.35} strokeWidth={0.1} />}
      {walls.map(([x1, y1, x2, y2], i) => (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={WALL} strokeWidth={0.55} strokeLinecap="round" />
      ))}
    </g>
  );
}
