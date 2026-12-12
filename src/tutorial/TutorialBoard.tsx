import { CRUSADE_MAPS, CrusadeMapName } from '../data/crusadeMaps';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { generateCoherentClusterOffsets } from '../engine/combatEngine';
import { L, useLang } from '../i18n';
import { DeploymentMapType, ObjectiveMarker, TerrainZone } from '../types/warhammer';
import Cogitator from './Cogitator';
import { Arrow, BOARD_UNITS, BoardUnitInfo, Mood, Placement, Pos, Ring, TUTORIAL_OBJECTIVES, TUTORIAL_TERRAIN } from './scenes';

const W60 = 60;
const H = 44;

export const RESERVE_POS: Pos = { x: 5, y: 4 };

function modelRadius(u: BoardUnitInfo): number {
  if (u.ovalMm) return (u.ovalMm[0] + u.ovalMm[1]) / 2 / 25.4 / 2;
  return u.baseMm / 25.4 / 2;
}

/** Colocación libre: la forma real de cada unidad (posición de cada miniatura respecto a su centro). La fija el tablero al dibujarse. */
let FORMS: Record<string, Pos[]> = {};
function offsOf(u: BoardUnitInfo): Pos[] {
  return FORMS[u.id] ?? generateCoherentClusterOffsets(u.models, u.baseMm);
}

export function unitRadius(u: BoardUnitInfo): number {
  const offs = offsOf(u);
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
  ...(Object.fromEntries(Object.entries(CRUSADE_MAPS).map(([k, m]) => [k, m.zone])) as Record<CrusadeMapName, { P: string; E: string; lp: Pos; le: Pos }>),
};

const RING_COLORS: Record<Ring['color'], string> = { red: '#ef4444', blue: '#60a5fa', gold: '#fbbf24', purple: '#c084fc', green: '#4ade80' };

const ARROW_COLORS: Record<Arrow['kind'], string> = { move: '#e2e8f0', shoot: '#fb923c', charge: '#f43f5e', deep: '#c084fc' };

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
  hp?: Record<string, [number, number]>; // contador de heridas [quedan, iniciales]: solo las unidades dañadas
  shake?: number; // cambia para sacudir el tablero (explosión)
  cogitatorHidden?: boolean;
  objectiveControl?: Record<string, 'P' | 'E' | null>; // colorea cada objetivo según quién lo controla
  units?: BoardUnitInfo[]; // otras batallas: otro ejército rival
  terrain?: TerrainZone[]; // otros mapas
  objectives?: ObjectiveMarker[];
  map?: DeploymentMapType;
  boardW?: number; // ancho de la mesa: 60" o 90" (Onslaught)
  layers?: ReactNode; // capas didácticas en pulgadas (alcances, amenaza, Deep Strike…), bajo las unidades
  overlay?: ReactNode; // encima de todo (líneas de visión)
  onUnitHover?: (id: string | null) => void;
  marks?: BoardMark[]; // marcas de misión (verde nuclear): unidades y objetivos elegidos
  fx?: BoardFx[]; // secuelas de la última tirada: heridas, bajas, escudo, cargas
  forms?: Record<string, Pos[]>; // colocación libre: forma real de cada unidad
}

/** Efecto pasajero sobre una unidad tras volver de la Sala de Resolución. */
/** Unidad u objetivo marcado por la misión: perfil verde nuclear + etiqueta. */
export interface BoardMark {
  kind: 'unit' | 'obj';
  id: string;
  tag: string;
}
export const NUKE = '#39ff14';

export interface BoardFx {
  key: number;
  unit: string;
  kind: 'hurt' | 'shield' | 'charge' | 'nocharge' | 'shot';
  damage?: number;
  from?: string; // disparo: quién dispara (unit es el blanco)
  guns?: ShotGun[]; // disparo: cada arma y cuántos proyectiles
  melee?: boolean; // cuerpo a cuerpo: tajos en vez de balas
  delay?: number; // ms antes de empezar (las secuelas esperan a que lleguen las balas)
  kills?: number;
  ms: number; // duración
}

/** Un arma del disparo: estilo visual y número de proyectiles que se dibujan. */
export interface ShotGun {
  style: 'bala' | 'pesada' | 'plasma' | 'laser' | 'fuego' | 'misil' | 'melta';
  n: number;
}
const SHOT_LOOK: Record<ShotGun['style'], { c: string; glow: string; w: number; len: number; ms: number }> = {
  bala: { c: '#fde68a', glow: '#f59e0b', w: 0.16, len: 1.6, ms: 260 },
  pesada: { c: '#fef3c7', glow: '#f97316', w: 0.26, len: 2.2, ms: 300 },
  plasma: { c: '#e0f2fe', glow: '#38bdf8', w: 0.42, len: 1.2, ms: 360 },
  laser: { c: '#fecaca', glow: '#ef4444', w: 0.3, len: 0, ms: 380 },
  melta: { c: '#ffedd5', glow: '#fb923c', w: 0.5, len: 0, ms: 420 },
  fuego: { c: '#fdba74', glow: '#ea580c', w: 0.9, len: 0, ms: 520 },
  misil: { c: '#f1f5f9', glow: '#f97316', w: 0.34, len: 1.0, ms: 620 },
};
/** Duración del disparo entero (ráfagas escalonadas + vuelo). */
export function shotMs(guns: ShotGun[]): number {
  let t = 0;
  guns.forEach((g, gi) => (t = Math.max(t, gi * 160 + Math.min(g.n, 10) * 70 + SHOT_LOOK[g.style].ms)));
  return t + 120;
}

export const MINI_PHOTOS: Record<string, string> = Object.fromEntries(
  ['lord_discordant', 'possessed', 'master_of_possession', 'legionaries', 'master_of_executions', 'havocs', 'chaos_terminators', 'obliterators'].map((id) => [
    id,
    `${import.meta.env.BASE_URL}minis/${id}.jpg`,
  ]),
);

export default function TutorialBoard({
  placements,
  alive,
  focus,
  marks,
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
  hp,
  shake,
  cogitatorHidden,
  objectiveControl,
  units = BOARD_UNITS,
  terrain = TUTORIAL_TERRAIN,
  objectives = TUTORIAL_OBJECTIVES,
  map = 'Hammer and Anvil',
  boardW = W60,
  layers,
  overlay,
  onUnitHover,
  fx,
  forms,
}: Props) {
  useLang();
  const W = boardW; // 90" en Onslaught
  const kx = W / W60; // las zonas se dibujan en la mesa de 60" y se estiran
  FORMS = forms ?? {};
  const fxOn = (id: string, kind: BoardFx['kind']) => fx?.find((f) => f.unit === id && f.kind === kind);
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
  const target: Pos = { x: Math.min(W - 5, Math.max(4, guidePos.x + (guideSide === 'left' ? -1 : 1) * (guideRadius + 4))), y: Math.min(H - 6, Math.max(6, guidePos.y - 1)) };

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

  const radiusOf = (ref: string | Pos): number => (typeof ref === 'string' && UNIT_BY_ID[ref] ? unitRadius(UNIT_BY_ID[ref]) : 0);

  const waiting = new Set([...(pending?.P ?? []), ...(pending?.E ?? [])]);
  // «Por desplegar» con ejércitos grandes taparía la mesa: plegado por defecto si hay más de 8 unidades pendientes
  const [pendOpen, setPendOpen] = useState<boolean | null>(null);
  // 🏷 con muchas unidades en mesa (2000-3000 pts) las etiquetas se pisarían: nombre corto y en pequeño, y el entero
  // al pasar el ratón, al seleccionar o si la escena la señala
  const [hov, setHov] = useState<string | null>(null);
  const crowded = units.filter((u) => placements[u.id] && !placements[u.id].hidden && !placements[u.id].reserve && (alive[u.id] ?? u.models) > 0).length > 16;
  const showPend = pendOpen ?? waiting.size <= 8;
  const reserveUnits = units.filter((u) => placements[u.id]?.reserve && !placements[u.id]?.hidden && !waiting.has(u.id));
  const cogSize = Math.max(64, Math.min(140, boardPx * 0.12));

  // sin puntero: el cursor del teclado (flechas, Mayús = 5") y Enter/Espacio para elegir ese punto
  const [kb, setKb] = useState<Pos | null>(null);
  const kbKey = (e: React.KeyboardEvent) => {
    if (!onBoardClick) return;
    const step = e.shiftKey ? 5 : 1;
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const cur = kb ?? { x: W / 2, y: H / 2 };
    if (d[e.key]) {
      e.preventDefault();
      e.stopPropagation();
      setKb({ x: Math.max(0, Math.min(W, cur.x + d[e.key][0])), y: Math.max(0, Math.min(H, cur.y + d[e.key][1])) });
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      onBoardClick(cur);
    }
  };
  return (
    <div ref={wrapRef} key={shake ? `s${shake}` : undefined} className={`relative w-full select-none ${shake ? 'tb-shake' : ''}`} style={{ aspectRatio: `${W} / ${H}` }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={`absolute inset-0 w-full h-full rounded-xl ${onBoardClick ? 'cursor-crosshair' : ''}`}
        {...(onBoardClick ? { tabIndex: 0, role: 'application', 'aria-label': L('Tablero: flechas para mover el cursor, Mayús para saltos de 5 pulgadas, Intro o Espacio para elegir el punto', 'Board: arrow keys move the cursor, Shift jumps 5 inches, Enter or Space picks the point'), onKeyDown: kbKey, onFocus: () => setKb((k) => k ?? { x: W / 2, y: H / 2 }), onBlur: () => setKb(null) } : {})}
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
          {/* estilo del simulador avanzado: tapete gris pizarra, cuadrícula de 1" y 6", ruinas en ámbar */}
          <pattern id="tb-grid1" width="1" height="1" patternUnits="userSpaceOnUse">
            <path d="M1 0 L0 0 0 1" fill="none" stroke="rgba(214,190,190,0.13)" strokeWidth="0.04" />
          </pattern>
          <pattern id="tb-grid" width="6" height="6" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" fill="url(#tb-grid1)" />
            <path d="M6 0 L0 0 0 6" fill="none" stroke="rgba(214,190,190,0.3)" strokeWidth="0.08" />
          </pattern>
          {/* 🎨 terreno pintado (public/terreno/): cada pieza se rellena con su textura vista desde arriba */}
          {(['ruina', 'contenedor', 'barricada', 'caja'] as const).map((k) => (
            <pattern key={k} id={`tb-t-${k}`} patternContentUnits="objectBoundingBox" width="1" height="1">
              <image href={`${import.meta.env.BASE_URL}terreno/${k}.jpg`} width="1" height="1" preserveAspectRatio="none" />
            </pattern>
          ))}
          <pattern id="tb-hatch" width="1.2" height="1.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="1.2" stroke="rgba(217,119,6,0.22)" strokeWidth="0.14" />
          </pattern>
          {(['move', 'shoot', 'charge', 'deep'] as const).map((k) => (
            <marker key={k} id={`tb-arrow-${k}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill={ARROW_COLORS[k]} />
            </marker>
          ))}
        </defs>

        <rect width={W} height={H} fill="#1A0F11" />
        {/* 🎨 el suelo pintado del mapa (public/mapas/<mapa>.jpg), algo oscurecido para que se lean las peanas */}
        <image href={`${import.meta.env.BASE_URL}mapas/${mapaSlug(map)}.jpg`} width={W} height={H} preserveAspectRatio="none" opacity={0.95} pointerEvents="none" />
        <rect width={W} height={H} fill="#000" opacity={0.28} pointerEvents="none" />
        <rect width={W} height={H} fill="url(#tb-grid)" />
        <line x1={W / 2} y1="0" x2={W / 2} y2={H} stroke="rgba(173,139,139,0.16)" strokeWidth="0.08" strokeDasharray="0.45 0.35" />
        <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="rgba(173,139,139,0.16)" strokeWidth="0.08" strokeDasharray="0.45 0.35" />

        {/* zonas de despliegue */}
        <g transform={kx !== 1 ? `scale(${kx} 1)` : undefined}>
        <path
          d={zone.P}
          fill="rgb(220,38,38)"
          fillOpacity={highlight === 'zones' ? 0.2 : 0.06}
          stroke="rgba(248,113,113,0.48)"
          strokeWidth="0.14"
          strokeDasharray="0.55 0.35"
          className="transition-all duration-700"
        />
        <path
          d={zone.E}
          fillRule="evenodd"
          fill="rgb(59,130,246)"
          fillOpacity={highlight === 'zones' ? 0.2 : 0.06}
          stroke="rgba(96,165,250,0.48)"
          strokeWidth="0.14"
          strokeDasharray="0.55 0.35"
          className="transition-all duration-700"
        />
        </g>
        <text x="1" y="1.7" fill="rgba(248,113,113,0.78)" fontSize="1" fontFamily="JetBrains Mono, monospace" pointerEvents="none">
          {W}" × 44" · {map.toUpperCase()}
        </text>
        {highlight === 'zones' && (
          <>
            <text x={zone.lp.x * kx} y={zone.lp.y} textAnchor="middle" fontSize="1.6" fill="#fca5a5" fontWeight="700">
              {L('TU ZONA', 'YOUR ZONE')}
            </text>
            <text x={zone.le.x * kx} y={zone.le.y} textAnchor="middle" fontSize="1.6" fill="#93c5fd" fontWeight="700">
              {L('ZONA ENEMIGA', 'ENEMY ZONE')}
            </text>
          </>
        )}

        {/* terreno oficial */}
        {terrain.map((t) => (
          <TerrainPiece key={t.id} t={t} />
        ))}

        {/* objetivos */}
        {objectives.map((o, oi) => {
          const owner = objectiveControl?.[o.id];
          const oc = owner === 'P' ? '#EF4444' : owner === 'E' ? '#3B82F6' : 'rgba(173,139,139,0.55)';
          const home = o.kind === 'HOME_RED' || o.kind === 'HOME_BLUE';
          const accent = o.kind === 'HOME_RED' ? '#F87171' : o.kind === 'HOME_BLUE' ? '#60A5FA' : '#E2E8F0';
          const { x, y } = o;
          return (
            <g key={o.id} data-tour={`obj-${o.id}`}>
              <circle
                cx={x}
                cy={y}
                r={o.radiusInches}
                fill={highlight === 'objectives' ? 'rgba(245,158,11,0.14)' : 'rgba(30,17,19,0.22)'}
                stroke={highlight === 'objectives' && !owner ? '#F59E0B' : oc}
                strokeWidth={0.1}
                strokeDasharray="0.45 0.3"
                className={highlight === 'objectives' ? 'tb-pulse' : ''}
              />
              {marks?.some((m) => m.kind === 'obj' && m.id === o.id) && (
                <g className="tb-mark" style={{ pointerEvents: 'none' }}>
                  <circle cx={x} cy={y} r={o.radiusInches + 0.12} fill="none" stroke={NUKE} strokeWidth={0.13} />
                  <circle cx={x} cy={y} r={1.18} fill="none" stroke={NUKE} strokeWidth={0.1} />
                  <text x={x} y={y - o.radiusInches - 0.45} textAnchor="middle" fontSize={0.95} fontWeight={800} fill={NUKE} stroke="#0E0708" strokeWidth={0.22} paintOrder="stroke">
                    {marks.filter((m) => m.kind === 'obj' && m.id === o.id).map((m) => m.tag).join(' · ')}
                  </text>
                </g>
              )}
              {o.kind === 'DIAMOND' && <rect x={x - 0.85} y={y - 0.85} width="1.7" height="1.7" transform={`rotate(45 ${x} ${y})`} fill="rgba(245,158,11,0.14)" stroke={oc} strokeWidth="0.1" />}
              <circle cx={x} cy={y} r={1} fill={home ? 'rgba(30,17,19,0.85)' : 'rgba(30,17,19,0.7)'} stroke={oc} strokeWidth={0.14} />
              {/* número del objetivo: el mismo que usan la misión, el vox y las IA («objetivo 3») */}
              <text x={x} y={y + 0.05} textAnchor="middle" dominantBaseline="central" fontSize={1.35} fontWeight={800} fill={accent} style={{ pointerEvents: 'none' }}>
                {o.num ?? oi + 1}
              </text>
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
              <circle cx={p.x} cy={p.y} r={rad} fill={RING_COLORS[r.color]} fillOpacity={0.06} stroke={RING_COLORS[r.color]} strokeWidth={0.18} strokeDasharray={r.dashed ? '0.8 0.5' : undefined} />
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
          const offs = offsOf(u);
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
              data-tour={`unit-${u.id}`}
              onClick={
                onUnitClick && visible && !destroyed
                  ? (e) => {
                      e.stopPropagation();
                      onUnitClick(u.id);
                    }
                  : undefined
              }
              className={onUnitClick && visible && !destroyed ? 'cursor-pointer' : undefined}
              onMouseEnter={visible && !destroyed ? () => (setHov(u.id), onUnitHover?.(u.id)) : undefined}
              onMouseLeave={() => (setHov(null), onUnitHover?.(null))}
              style={{ transform: `translate(${p.x}px, ${p.y}px)`, transition: 'transform 1.8s cubic-bezier(.45,.05,.25,1), opacity .8s', opacity: visible ? (focused ? 1 : 0.35) : 0 }}
            >
              {selected === u.id && visible && <circle r={unitRadius(u) + 1} fill="#fbbf24" fillOpacity={0.12} stroke="#fbbf24" strokeWidth={0.3} />}
              {isTarget && visible && !destroyed && <circle r={unitRadius(u) + 1} fill="#ef4444" fillOpacity={0.1} stroke="#f87171" strokeWidth={0.3} strokeDasharray="0.7 0.4" className="tb-pulse" />}
              {focus?.includes(u.id) && visible && <circle r={unitRadius(u) + 0.8} fill="none" stroke={friendly ? '#f87171' : '#60a5fa'} strokeWidth={0.25} className="tb-pulse" />}
              <g key={fxOn(u.id, 'hurt')?.key ?? 'calm'} className={fxOn(u.id, 'hurt') ? 'tb-tremble' : undefined}>
              {offs.map((o, i) => {
                if (i >= n && !destroyed) return null;
                const isLeader = u.leader && i === n - 1;
                const common = {
                  fill: destroyed ? '#374151' : photo ? `url(#mini-${u.id})` : isLeader ? '#ca8a04' : fill,
                  stroke: destroyed ? '#6b7280' : photo ? '#ef4444' : stroke,
                  strokeWidth: photo ? 0.2 : 0.12,
                  opacity: destroyed ? 0.5 : 1,
                };
                return u.ovalMm ? <ellipse key={i} cx={o.x} cy={o.y} rx={u.ovalMm[0] / 25.4 / 2} ry={u.ovalMm[1] / 25.4 / 2} {...common} /> : <circle key={i} cx={o.x} cy={o.y} r={r} {...common} />;
              })}
              {/* marca de misión: perfil verde nuclear en el borde de cada peana */}
              {visible &&
                !destroyed &&
                marks?.some((m) => m.kind === 'unit' && m.id === u.id) &&
                offs.slice(0, n).map((o, i) =>
                  u.ovalMm ? (
                    <ellipse key={`mk${i}`} className="tb-mark" cx={o.x} cy={o.y} rx={u.ovalMm[0] / 25.4 / 2 + 0.06} ry={u.ovalMm[1] / 25.4 / 2 + 0.06} fill="none" stroke={NUKE} strokeWidth={0.11} style={{ pointerEvents: 'none' }} />
                  ) : (
                    <circle key={`mk${i}`} className="tb-mark" cx={o.x} cy={o.y} r={r + 0.06} fill="none" stroke={NUKE} strokeWidth={0.11} style={{ pointerEvents: 'none' }} />
                  ),
                )}
              </g>
              {visible && !destroyed && marks?.some((m) => m.kind === 'unit' && m.id === u.id) && (
                <text y={-unitRadius(u) - 0.55} textAnchor="middle" fontSize="0.95" fontWeight="800" fill={NUKE} stroke="#0E0708" strokeWidth="0.22" paintOrder="stroke" style={{ pointerEvents: 'none' }}>
                  ◆ {marks.filter((m) => m.kind === 'unit' && m.id === u.id).map((m) => m.tag).join(' · ')}
                </text>
              )}
              {!(u.attachedTo && !placements[u.attachedTo]?.hidden) && crowded && hov !== u.id && selected !== u.id && !focus?.includes(u.id) && !isTarget ? (
                <text
                  y={p.y + unitRadius(u) + 1.2 > H ? -unitRadius(u) - 0.4 : unitRadius(u) + 0.95}
                  textAnchor="middle"
                  fontSize="0.75"
                  fontWeight="700"
                  fill={friendly ? '#fecaca' : '#bfdbfe'}
                  fillOpacity={0.85}
                  stroke="#0E0708"
                  strokeWidth="0.2"
                  paintOrder="stroke"
                  style={{ pointerEvents: 'none' }}
                >
                  {(() => {
                    const w = u.label.split(/[\s(]/)[0];
                    return `${w.length > 9 ? `${w.slice(0, 8)}…` : w}${destroyed ? ' ✝' : n < u.models ? ` ${n}/${u.models}` : ''}`;
                  })()}
                </text>
              ) : !(u.attachedTo && !placements[u.attachedTo]?.hidden) && (
                <text
                  y={p.y + unitRadius(u) + 1.6 > H ? -unitRadius(u) - 0.6 : unitRadius(u) + 1.3}
                  textAnchor="middle"
                  fontSize="1.15"
                  fontWeight="700"
                  fill={friendly ? '#fecaca' : '#bfdbfe'}
                  stroke="#0E0708"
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

        {/* contadores de heridas: encima de todas las peanas para que ninguna los tape */}
        {hp &&
          units.map((u) => {
            const p = placements[u.id];
            const h = hp[u.id];
            if (!p || !h || p.hidden || p.reserve || (alive[u.id] ?? u.models) <= 0) return null;
            return (
              <g key={`hp-${u.id}`} style={{ transform: `translate(${p.x}px, ${p.y}px)`, transition: 'transform 1.8s cubic-bezier(.45,.05,.25,1)' }}>
                <g key={fxOn(u.id, 'hurt')?.key ?? 'calm'} className={fxOn(u.id, 'hurt') ? 'tb-badge-hit' : undefined}>
                  <WoundBadge u={u} left={h[0]} full={h[1]} />
                </g>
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
        {/* secuelas de la última tirada */}
        {fx?.map((f) => {
          const u = units.find((x) => x.id === f.unit);
          const p = placements[f.unit];
          if (!u || !p || p.reserve) return null;
          if (f.kind === 'shot') {
            const a = f.from ? units.find((x) => x.id === f.from) : undefined;
            const q = f.from ? placements[f.from] : undefined;
            if (!a || !q || q.reserve) return null;
            return <ShotFx key={`fx-${f.key}-${f.unit}`} f={f} a={a} q={q} u={u} p={p} nA={Math.max(1, alive[a.id] ?? a.models)} nU={Math.max(1, alive[u.id] ?? u.models)} />;
          }
          return (
            <g key={`fx-${f.key}-${f.unit}`} pointerEvents="none" style={{ transform: `translate(${p.x}px, ${p.y}px)` }}>
              <UnitFx f={f} u={u} n={Math.max(0, alive[u.id] ?? u.models)} />
            </g>
          );
        })}
        {overlay}

        {/* rosa de los vientos: norte arriba, sur abajo, oeste a la izquierda, este a la derecha (lo mismo que se dice a las IAs) */}
        <g pointerEvents="none" fontFamily="Oswald, Impact, sans-serif" fontWeight="700" fontSize="1.05" fill="rgba(253,230,138,0.85)" stroke="rgba(0,0,0,0.85)" strokeWidth="0.22" style={{ paintOrder: 'stroke' }} letterSpacing="0.12">
          <text x={W / 2} y="1.25" textAnchor="middle">▲ {L('NORTE', 'NORTH')}</text>
          <text x={W / 2} y={H - 0.35} textAnchor="middle">{L('SUR', 'SOUTH')} ▼</text>
          <text transform={`translate(1.05 ${H / 2}) rotate(-90)`} textAnchor="middle">{L('OESTE', 'WEST')}</text>
          <text transform={`translate(${W - 1.05} ${H / 2}) rotate(90)`} textAnchor="middle">{L('ESTE', 'EAST')}</text>
        </g>
        {kb && onBoardClick && (
          <g style={{ pointerEvents: 'none' }} stroke="#fbbf24" strokeWidth={0.2} fill="none">
            <circle cx={kb.x} cy={kb.y} r={1.2} />
            <path d={`M${kb.x - 2} ${kb.y}H${kb.x + 2}M${kb.x} ${kb.y - 2}V${kb.y + 2}`} />
          </g>
        )}
      </svg>

      {/* reserva */}
      <div
        hidden={units.length === 0}
        data-tour="reserve-box"
        // no se come los clics del tablero (solo los nombres clicables los reciben); durante el despliegue va a tierra de nadie, fuera de las zonas
        className={`pointer-events-none absolute max-w-[44%] rounded-lg border px-2.5 py-1.5 text-[11px] leading-tight transition-all duration-500 ${waiting.size ? 'left-1/2 top-[5%] -translate-x-1/2' : 'left-2 top-2'} ${
          highlight === 'reserve' ? 'border-purple-400 bg-purple-950/80 shadow-[0_0_18px_rgba(192,132,252,0.5)]' : 'border-white/10 bg-black/50'
        }`}
      >
        {pending && (pending.P.length > 0 || pending.E.length > 0) && (
          <div className={reserveUnits.length ? 'mb-1.5 border-b border-white/10 pb-1.5' : ''}>
            <button
              onClick={() => setPendOpen(!showPend)}
              className="pointer-events-auto flex w-full items-center gap-2 text-left font-display text-xs font-bold uppercase tracking-wider text-amber-300 hover:text-amber-200"
              title={showPend ? L('Plegar la lista', 'Collapse list') : L('Ver qué falta por desplegar', 'Show remaining units to deploy')}
            >
              <span>{L('Por desplegar', 'To deploy')}</span>
              <span className="font-sans text-[10px] font-normal normal-case tracking-normal">
                <span className="text-red-300">{L('Caos', 'Chaos')} {pending.P.length}</span> · <span className="text-sky-300">{L('Rival', 'Enemy')} {pending.E.length}</span>
              </span>
              <span className="ml-auto">{showPend ? '▴' : '▾'}</span>
            </button>
            {showPend && (
              <div className="pointer-events-auto mt-1 max-h-40 overflow-y-auto pr-1">
                {(['P', 'E'] as const).map((s) =>
                  pending[s].length ? (
                    <div key={s} className="mb-1">
                      <div className={`text-[10px] uppercase tracking-wider ${s === 'P' ? 'text-red-300' : 'text-sky-300'}`}>{s === 'P' ? L('Caos', 'Chaos') : L('Rival', 'Enemy')}</div>
                      <div className="flex flex-wrap gap-x-2 gap-y-0.5">
                        {units
                          .filter((u) => pending[s].includes(u.id))
                          .map((u) => (
                            <span
                              key={u.id}
                              onClick={onUnitClick && s === 'P' ? () => onUnitClick(u.id) : undefined}
                              className={`whitespace-nowrap ${onUnitClick && s === 'P' ? 'cursor-pointer text-slate-200 hover:text-amber-200' : 'text-slate-400'}`}
                            >
                              ◆ {u.label}
                            </span>
                          ))}
                      </div>
                    </div>
                  ) : null,
                )}
              </div>
            )}
          </div>
        )}
        {!(waiting.size && !reserveUnits.length) && <div className="font-display text-xs font-bold uppercase tracking-wider text-purple-300">{L('Reserva · Deep Strike', 'Reserves · Deep Strike')}</div>}
        {reserveUnits.length === 0 ? (
          waiting.size ? null : (
          <div className="text-slate-500">{L('vacía', 'empty')}</div>
          )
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
        <div
          key={phaseBanner}
          className="tb-banner pointer-events-none absolute left-1/2 top-[38%] -translate-x-1/2 whitespace-nowrap rounded-lg border border-amber-400/60 bg-black/80 px-6 py-2 font-display text-2xl font-bold uppercase tracking-widest text-amber-300 sm:text-4xl"
        >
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

const AMBER = '#F59E0B';

/** Contador de heridas: aparece en cuanto la unidad pierde una y se queda hasta que muere. */
/** Lo que le pasa a una unidad al volver de la Sala: tinte rojo y temblor, bajas tachadas una a una y el daño
 *  flotando; un escudo si resiste; un estallido si la cargan; un aviso gris si su carga falla. */
function UnitFx({ f, u, n }: { f: BoardFx; u: BoardUnitInfo; n: number }) {
  const offs = offsOf(u);
  const r = modelRadius(u);
  const R = unitRadius(u);
  const dur = { animationDuration: `${f.ms}ms` };
  const shape = (o: { x: number; y: number }, i: number, props: Record<string, unknown>) =>
    u.ovalMm ? <ellipse key={i} cx={o.x} cy={o.y} rx={u.ovalMm[0] / 25.4 / 2} ry={u.ovalMm[1] / 25.4 / 2} {...props} /> : <circle key={i} cx={o.x} cy={o.y} r={r} {...props} />;
  const label = (txt: string, color: string, y: number, size = 1.5) => (
    <text className="tb-float" style={dur} y={y} textAnchor="middle" fontSize={size} fontWeight="900" fill={color} stroke="#0E0708" strokeWidth="0.5" paintOrder="stroke" fontFamily="JetBrains Mono, monospace">
      {txt}
    </text>
  );
  if (f.kind === 'hurt') {
    const kills = Math.min(f.kills ?? 0, Math.max(0, offs.length - n));
    const ghosts = offs.slice(n, n + kills);
    const step = Math.min(260, (f.ms * 0.45) / Math.max(1, kills)); // las bajas caen una tras otra: así se ve el reparto del daño
    return (
      <g className="tb-tremble" style={{ animationDuration: `${Math.min(900, f.ms * 0.5)}ms` }}>
        {offs.slice(0, n).map((o, i) => shape(o, i, { className: 'tb-tint', style: dur, fill: '#ef4444', stroke: '#fecaca', strokeWidth: 0.15 }))}
        {ghosts.map((o, i) => (
          <g key={`k${i}`} className="tb-ghost" style={{ ...dur, animationDelay: `${i * step}ms` }}>
            {shape(o, i, { fill: '#7f1d1d', stroke: '#fca5a5', strokeWidth: 0.15 })}
            <path d={`M ${o.x - r * 0.6} ${o.y - r * 0.6} L ${o.x + r * 0.6} ${o.y + r * 0.6} M ${o.x + r * 0.6} ${o.y - r * 0.6} L ${o.x - r * 0.6} ${o.y + r * 0.6}`} stroke="#fecaca" strokeWidth={0.22} strokeLinecap="round" />
          </g>
        ))}
        {label(`−${f.damage ?? 0} ♥`, '#fecaca', 0.2, 2.6)}
        {kills > 0 && label(kills === 1 ? L('✝ 1 baja', '✝ 1 kill') : L(`✝ ${kills} bajas`, `✝ ${kills} kills`), '#fca5a5', 2.4, 1.6)}
      </g>
    );
  }
  if (f.kind === 'shield') {
    const s = R + 1.8;
    return (
      <g>
        <g className="tb-shield" style={dur}>
          <path
            d={`M 0 ${-s} L ${s * 0.85} ${-s * 0.62} L ${s * 0.78} ${s * 0.2} Q ${s * 0.55} ${s * 0.8} 0 ${s} Q ${-s * 0.55} ${s * 0.8} ${-s * 0.78} ${s * 0.2} L ${-s * 0.85} ${-s * 0.62} Z`}
            fill="rgba(56,189,248,0.22)"
            stroke="#7dd3fc"
            strokeWidth={0.3}
          />
          <path d={`M 0 ${-s * 0.7} L 0 ${s * 0.7} M ${-s * 0.5} ${-s * 0.15} L ${s * 0.5} ${-s * 0.15}`} stroke="#e0f2fe" strokeWidth={0.22} strokeOpacity={0.7} />
        </g>
        {label(L('¡RESISTEN!', 'HELD!'), '#bae6fd', -s - 1.4, 1.9)}
      </g>
    );
  }
  if (f.kind === 'charge')
    return (
      <g>
        <circle r={R + 0.5} fill="none" stroke="#fb923c" strokeWidth={0.5} className="tb-burst" style={{ animationDuration: `${Math.min(900, f.ms * 0.5)}ms` }} />
        <circle r={R + 0.5} fill="none" stroke="#fde68a" strokeWidth={0.3} className="tb-burst" style={{ animationDuration: `${Math.min(900, f.ms * 0.5)}ms`, animationDelay: '220ms' }} />
        {label(L('¡CARGA!', 'CHARGE!'), '#fdba74', -R - 3, 2.4)}
      </g>
    );
  return label(L('Carga fallida', 'Charge failed'), '#cbd5e1', -R - 3, 1.8);
}

/** Las balas de una tirada: salen de cada miniatura viva del atacante y llegan a las del blanco, con su fogonazo y
 *  su impacto. Cada arma con su estilo (trazadora, plasma, láser, llamarada, misil). En cuerpo a cuerpo, tajos. */
function ShotFx({ f, a, q, u, p, nA, nU }: { f: BoardFx; a: BoardUnitInfo; q: { x: number; y: number }; u: BoardUnitInfo; p: { x: number; y: number }; nA: number; nU: number }) {
  const from = offsOf(a).slice(0, nA).map((o) => ({ x: q.x + o.x, y: q.y + o.y }));
  const to = offsOf(u).slice(0, nU).map((o) => ({ x: p.x + o.x, y: p.y + o.y }));
  const d0 = f.delay ?? 0;
  if (f.melee || !f.guns?.length) {
    const R = unitRadius(u);
    return (
      <g pointerEvents="none" transform={`translate(${p.x} ${p.y})`}>
        {[0, 1, 2, 3, 4].map((i) => {
          const ang = -40 + i * 47;
          const rad = (ang * Math.PI) / 180;
          const dx = Math.cos(rad) * R * 0.9;
          const dy = Math.sin(rad) * R * 0.9;
          return <line key={i} x1={-dx} y1={-dy} x2={dx} y2={dy} stroke={i % 2 ? '#fecaca' : '#f87171'} strokeWidth={0.32} strokeLinecap="round" className="tb-slash" style={{ animationDelay: `${d0 + i * 140}ms` }} />;
        })}
      </g>
    );
  }
  const out: ReactNode[] = [];
  let k = 0;
  f.guns.forEach((g, gi) => {
    const L0 = SHOT_LOOK[g.style];
    for (let i = 0; i < Math.min(g.n, 10); i++) {
      const s = from[(i + gi) % from.length];
      const t0 = to[(i * 3 + gi) % to.length];
      // dispersión pequeña: no todas las balas al mismo punto
      const jx = (((k * 37) % 11) / 11 - 0.5) * 0.9;
      const jy = (((k * 53) % 13) / 13 - 0.5) * 0.9;
      const t = { x: t0.x + jx, y: t0.y + jy };
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
      const delay = d0 + gi * 160 + i * 70;
      const sty = { animationDelay: `${delay}ms`, animationDuration: `${L0.ms}ms` };
      const beam = g.style === 'laser' || g.style === 'melta' || g.style === 'fuego';
      out.push(
        <g key={k++}>
          <circle cx={s.x} cy={s.y} r={0.55} fill={L0.glow} className="tb-muzzle" style={{ animationDelay: `${delay}ms` }} />
          {beam ? (
            g.style === 'fuego' ? (
              <path d={`M ${s.x} ${s.y} L ${t.x - (dy / dist) * 1.2} ${t.y + (dx / dist) * 1.2} L ${t.x + (dy / dist) * 1.2} ${t.y - (dx / dist) * 1.2} Z`} fill={L0.glow} fillOpacity={0.55} stroke={L0.c} strokeWidth={0.12} className="tb-beam" style={sty} />
            ) : (
              <g className="tb-beam" style={sty}>
                <line x1={s.x} y1={s.y} x2={t.x} y2={t.y} stroke={L0.glow} strokeWidth={L0.w * 2.6} strokeOpacity={0.45} strokeLinecap="round" />
                <line x1={s.x} y1={s.y} x2={t.x} y2={t.y} stroke={L0.c} strokeWidth={L0.w} strokeLinecap="round" />
              </g>
            )
          ) : (
            <g transform={`translate(${s.x} ${s.y}) rotate(${ang})`}>
              <g className="tb-bullet" style={{ ...sty, ['--d' as string]: `${dist}px` }}>
                {g.style === 'misil' && <line x1={-2.4} y1={0} x2={0} y2={0} stroke="#cbd5e1" strokeOpacity={0.5} strokeWidth={0.5} strokeLinecap="round" />}
                <line x1={-L0.len} y1={0} x2={0} y2={0} stroke={L0.glow} strokeWidth={L0.w * 2.2} strokeOpacity={0.5} strokeLinecap="round" />
                <line x1={-L0.len * 0.7} y1={0} x2={0} y2={0} stroke={L0.c} strokeWidth={L0.w} strokeLinecap="round" />
                {g.style === 'plasma' && <circle r={L0.w * 1.1} fill={L0.c} />}
              </g>
            </g>
          )}
          <circle cx={t.x} cy={t.y} r={g.style === 'misil' ? 1.4 : g.style === 'pesada' || g.style === 'plasma' || g.style === 'melta' ? 0.9 : 0.55} fill={L0.glow} className="tb-impact" style={{ animationDelay: `${delay + L0.ms * (beam ? 0.3 : 0.92)}ms` }} />
        </g>,
      );
    }
  });
  return <g pointerEvents="none">{out}</g>;
}

function WoundBadge({ u, left, full }: { u: BoardUnitInfo; left: number; full: number }) {
  const rad = unitRadius(u);
  const txt = `♥ ${left}/${full}`;
  const w = txt.length * 0.66 + 0.9;
  const frac = left / full;
  const col = frac <= 0.34 ? '#f87171' : frac <= 0.67 ? '#fbbf24' : '#e2e8f0';
  return (
    <g transform={`translate(0 ${-rad - 1.15})`} pointerEvents="none">
      <rect x={-w / 2} y={-0.8} width={w} height={1.6} rx={0.35} fill="#0E0708" fillOpacity={0.92} stroke={col} strokeWidth={0.12} />
      <rect x={-w / 2 + 0.15} y={0.5} width={(w - 0.3) * frac} height={0.14} fill={col} />
      <text y={0.32} textAnchor="middle" fontSize="1.1" fontWeight="700" fill={col} fontFamily="JetBrains Mono, monospace">
        {txt}
      </text>
    </g>
  );
}
const EDGE = 'rgba(217,119,6,0.48)';

/** Ojo tachado: la pieza bloquea la línea de visión. */
function LosEye({ x, y }: { x: number; y: number }) {
  return (
    <g opacity="0.8">
      <circle cx={x} cy={y} r="0.52" fill="#140A0B" stroke="rgba(253,230,138,0.6)" strokeWidth="0.08" />
      <ellipse cx={x} cy={y} rx="0.3" ry="0.15" fill="none" stroke="rgba(253,230,138,0.85)" strokeWidth="0.07" />
      <line x1={x - 0.3} y1={y + 0.28} x2={x + 0.3} y2={y - 0.28} stroke={AMBER} strokeWidth="0.09" />
    </g>
  );
}

const Label = ({ t }: { t: TerrainZone }) =>
  t.sizeCategory ? (
    <text x={t.x + 0.45} y={t.y + 1.15} fill="rgba(253,230,138,0.8)" fontSize="0.72" fontWeight="600" fontFamily="JetBrains Mono, monospace">
      {t.sizeCategory}
    </text>
  ) : null;

/** 🎨 El nombre de archivo del suelo pintado de un mapa: «Hammer and Anvil» → hammer-and-anvil. */
const mapaSlug = (m: string) =>
  m
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
/** La textura pintada de una pieza de terreno según lo que es. */
const texturaDe = (t: TerrainZone) =>
  t.wallStyle === 'CONTAINER' ? 'url(#tb-t-contenedor)' : t.wallStyle === 'BAR_H' || t.wallStyle === 'BAR_V' ? 'url(#tb-t-barricada)' : /caja|crate|carga|cargo/i.test(t.name) ? 'url(#tb-t-caja)' : 'url(#tb-t-ruina)';

// Dibuja una pieza del mapa oficial con el estilo del simulador avanzado: huella rayada en ámbar, muros ámbar.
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
        <polygon points={pts} fill={texturaDe(t)} stroke={EDGE} strokeWidth={0.1} />
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={AMBER} strokeWidth={0.22} strokeLinecap="square" />
      </g>
    );
  }

  if (t.wallStyle === 'CONTAINER') {
    const long = w >= h;
    const n = 2;
    return (
      <g transform={rot}>
        <rect x={x} y={y} width={w} height={h} rx={0.25} fill={texturaDe(t)} stroke={EDGE} strokeWidth={0.1} />
        {Array.from({ length: n }, (_, i) => {
          const f = (i + 0.5) / n;
          return (
            <ellipse
              key={i}
              cx={long ? x + w * f : cx}
              cy={long ? cy : y + h * f}
              rx={long ? w / (n * 2.4) : w * 0.36}
              ry={long ? h * 0.36 : h / (n * 2.4)}
              fill="#140A0B"
              stroke={AMBER}
              strokeWidth={0.16}
            />
          );
        })}
        {t.losBlocked && <LosEye x={x + w - 0.85} y={y + h - 0.85} />}
      </g>
    );
  }

  if (t.wallStyle === 'BAR_H' || t.wallStyle === 'BAR_V') {
    const horiz = t.wallStyle === 'BAR_H';
    const high = !!t.losBlocked; // muro alto frente a barricada baja
    const posts = Math.max(2, Math.round((horiz ? w : h) / 2.5));
    return (
      <g transform={rot}>
        <rect x={x} y={y} width={w} height={h} rx={0.25} fill={texturaDe(t)} stroke={EDGE} strokeWidth={0.1} />
        {horiz ? (
          <line x1={x + 0.3} y1={cy} x2={x + w - 0.3} y2={cy} stroke={AMBER} strokeWidth={high ? 0.4 : 0.22} strokeLinecap="square" />
        ) : (
          <line x1={cx} y1={y + 0.3} x2={cx} y2={y + h - 0.3} stroke={AMBER} strokeWidth={high ? 0.4 : 0.22} strokeLinecap="square" />
        )}
        {!high &&
          Array.from({ length: posts }, (_, i) => {
            const f = (i + 1) / (posts + 1);
            return horiz ? (
              <line key={i} x1={x + w * f} y1={cy - 0.5} x2={x + w * f} y2={cy + 0.5} stroke={AMBER} strokeWidth={0.22} strokeLinecap="square" />
            ) : (
              <line key={i} x1={cx - 0.5} y1={y + h * f} x2={cx + 0.5} y2={y + h * f} stroke={AMBER} strokeWidth={0.22} strokeLinecap="square" />
            );
          })}
      </g>
    );
  }

  // Ruina: huella rayada + muros en L en la esquina indicada (como en el simulador avanzado).
  const lenFrac = 0.75;
  const walls: [number, number, number, number][] = [];
  if (t.wallStyle === 'L_TOP_LEFT') walls.push([x, y, x + w * lenFrac, y], [x, y, x, y + h * lenFrac]);
  if (t.wallStyle === 'L_TOP_RIGHT') walls.push([x + w * (1 - lenFrac), y, x + w, y], [x + w, y, x + w, y + h * lenFrac]);
  if (t.wallStyle === 'L_BOTTOM_LEFT') walls.push([x, y + h * (1 - lenFrac), x, y + h], [x, y + h, x + w * lenFrac, y + h]);
  if (t.wallStyle === 'L_BOTTOM_RIGHT') walls.push([x + w, y + h * (1 - lenFrac), x + w, y + h], [x + w * (1 - lenFrac), y + h, x + w, y + h]);
  if (t.wallStyle === 'U_SHAPE') walls.push([x, y, x + w, y], [x, y, x, y + h], [x + w, y, x + w, y + h]);
  return (
    <g transform={rot}>
      <rect x={x} y={y} width={w} height={h} rx={0.25} fill={texturaDe(t)} stroke={EDGE} strokeWidth={0.1} />
      {t.splitDiagonal && <line x1={x} y1={y + h} x2={x + w} y2={y} stroke="rgba(217,119,6,0.45)" strokeWidth={0.1} strokeDasharray="0.4 0.3" />}
      {walls.map(([x1, y1, x2, y2], i) => (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={AMBER} strokeWidth={0.22} strokeLinecap="square" />
      ))}
      {t.losBlocked && <LosEye x={x + w - 0.85} y={y + h - 0.85} />}
      <Label t={t} />
    </g>
  );
}
