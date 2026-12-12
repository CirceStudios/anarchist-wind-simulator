// 🌌 La Gran Cruzada: el mapa galáctico (zoom y desplazamiento, niebla de guerra, rutas con su nivel de alarma) y,
// al pulsar un sistema, su mapa táctico orbital con la estrella, planetas, cinturones, estaciones y anomalías.
import ConDama from './ConDama';
import { ALLY_KIND, allyFleets, allyFleetsAt, llamaCouncil, llamaName } from './galaxia/llama';
import { getLang, L, useLang } from '../i18n';
import {
  buildRelay,
  DYSON_STAGES,
  dysonBlock,
  dysonFx,
  JUMP_COST,
  jumpBlock,
  mega,
  readyRelays,
  RELAY_COST,
  RELAY_TURNS,
  relayBlock,
  relayJump,
  relayReady,
  startDyson,
  startTerra,
  TERRA,
  TERRA_ORDER,
  terraBlock,
  toggleAuto,
} from './galaxia/megaproyectos';
import { availablePolicies, efText, policiesAt, policyActive, policySlots, POLICY_DELAY, usoById } from './galaxia/tecnologia';
import { assignPolicy } from './galaxia/empireo';
import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as sfx from './sfx';
import { setVoiceEnabled, useVoice } from './voice';
import LogisticaPanel from './LogisticaPanel';
import GobiernoPanel from './GobiernoPanel';
import BecquerPanel from './BecquerPanel';
import { becquerTurno } from './galaxia/becquer';
import SalaGobierno from './SalaGobierno';
import OperacionesCirce from './OperacionesCirce';
import { briefEntries, circeDossier, operationRoom, operationSystems, reviewableOperation, type DecisionRoom } from './galaxia/operacionesCirce';
import VistaRapida from './VistaRapida';
import Palacio, { ESTANCIAS, type Estancia } from './Palacio';
import Prologo from './Prologo';
import { anochecer, cuento, apunta, jornadaQueAcaba, marcaHablado } from './galaxia/cuento';
import Intercom, { AudienceStory, MeetingScene, meetingName, meetingPlace } from './Intercom';
import { convoyMeetings, DAWN_MEETING, meetingDoor, openingMeetings, pendingMeetings, promisedProbe, promiseProbe, updateMeeting, type Meeting } from './galaxia/intercom';
import MesaAcuerdos from './MesaAcuerdos';
import AsambleaViva from './AsambleaViva';
import type { Quien } from './alma/red';
import { AGENDA, calmCost, calmRebel, crushRebel, pol, REBEL_AT, REBEL_MAX, writeAssembly } from './galaxia/politica';
import { barr, barrBlock, barrQueueMax, gu, legionArmy, legionById, SQUAD_TURNS, moveBarr, trainSquad } from './galaxia/guerra';
import GuerraPanel from './GuerraPanel';
import InteligenciaPanel from './InteligenciaPanel';
import { esp, targetFac } from './galaxia/espionaje';
import Foto, { ShipBadge, useFoto } from './Foto';
import { AlmaBar, SecretoNota, TonoTag } from './alma/AlmaUI';
import { almasHablan } from './alma/red';
import { CIRCE } from './alma/fichas';
import InformeSituacion from './InformeSituacion';
import ComercioAliado from './ComercioAliado';
import { CienciaPanel } from './CienciaPanel';
import { lockReason, unlocked } from './galaxia/tecnologia';
import { Candado } from './Candado';
import { bombardBlock, bombingAt, toggleBombard } from './galaxia/bombardeo';
import { gateBlock, gateWait, warpJump, GATE_COOLDOWN } from './galaxia/puerta';
import { colonyPending, colonyPlans, requestBlock, requestColony } from './galaxia/colonos';
import { assignSupply, supplyPlan, supplyText, waitingAt } from './galaxia/suministro';
import { caza, isHunting, RANGE as HUNT_RANGE, toggleHunt } from './galaxia/caza';
import { EXP, ex as exS, expOf } from './galaxia/expediciones';
import { bestTarget, colonizable, nearIds, resourceNeeds } from './galaxia/circemision';
import { allyName, allyOf, setAllyConvoy } from './galaxia/comercio';
import { FleetWar, GuarnicionBox, SquadCards, TroopTray, YardTemplates } from './GuerraBits';
import { ROLE_SIGN, UnitCard, UnitTray } from './UnitCards';
import { fleetSupp, isSite, knownSite, lg, piracy, sciScan, SUPP } from './galaxia/logistica';
import Templo from './Templo';
import { onTemple, restartCrusade, temple } from './templo';
import { audience, hitos, hitosCheckNow, markGreeted } from './galaxia/hitos';
import { GH, GW, other, PHENOMENA, PLANET_TYPES, starLook, type Body, type Lane, type Sys } from './galaxia/gen';
import {
  ALARM_NAME,
  bagText,
  canPay,
  endTurn,
  endTurnBlock,
  FAC_COLOR,
  FAC_NAME,
  galaxy,
  garrisonOf,
  GRES,
  GRES_INFO,
  gstate,
  isExplored,
  LANE_STYLE,
  launchProbe,
  mineSys,
  ownerOf,
  probeCost,
  probeLife,
  probeBlock,
  probeHere,
  probeOrigin,
  probeScanTurns,
  probeTravel,
  save as saveG,
  type GState,
  visibleSet,
} from './galaxia/estado';
import { answerMission, circeAudience, circeMissionTurn, CIRCE_REWARD_GOLD, circeIntro, circeMood, circeOrderDialogue, circeTalk, consejo, MORALE_HIGH, MORALE_LOW, moraleBonus, moraleLabel, recordCirceAudience, resetCirceAudience } from './consejo';
import { bondLabel } from './galaxia/vinculos';
import {
  armada,
  buildYard,
  cargoCap,
  cargoOf,
  embark,
  fl,
  fleetById,
  engageBlock,
  engagePatrol,
  fleetKind,
  fleetPos,
  fleetText,
  KIND_INFO,
  mergeFleets,
  formFleet,
  flagship,
  SHIP_RANK,
  type ShipCls,
  moveFleet,
  moveNow,
  moveLeft,
  undoMove,
  undoBlock,
  orderShip,
  moveYard,
  PATROL_COLOR,
  PATROL_NAME,
  yardQueueMax,
  recruitBlock,
  setConvoy,
  addConvoyStop,
  toggleVelo,
  setMode,
  SHIP_ORDER,
  SHIPS,
  shipBlock,
  shipCount,
  speedOf,
  splitFleet,
  splitShips,
  findPath,
  hyperLvl,
  friendlyHops,
  etaTurns,
  formFrom,
  stopFleet,
  troopCost,
  TROOP_LABOR,
  troopCap,
  YARD_COST,
  YARD_LABOR,
  yardBlock,
  yardLvl,
  yardSite,
  type Fleet,
} from './galaxia/flotas';
import NavalViewer from './NavalViewer';
import OrdenesNaval from './OrdenesNaval';
import IntroCruzada from './IntroCruzada';
import EmpireoPanel from './EmpireoPanel';
import ComunicadorPanel from './ComunicadorPanel';
import { BOARD_EDGE, FORMATION_INFO, TIER_INFO } from './galaxia/batallas';
import { CLUES_NEED, en, enAnarchist, enclaveName, enFound, PIR_MODS, pirateGod, scanBlock, scanTrail } from './galaxia/enclave';
import { claim, pasosState } from './galaxia/pasos';
import { PRIMARIES } from './missions';
import {
  armBomb,
  BOMB_COST,
  bombBlock,
  bombsOf,
  buildMonument,
  buildObra,
  detonate,
  detonateBlock,
  MONUMENT,
  MONUMENT_COST,
  MONUMENT_LABOR,
  monumentBlock,
  monumentsAt,
  OBRAS,
  obraBlock,
  obraCost,
  obras,
  type Obra,
} from './galaxia/obras';
import type { God } from './templo';
import { LEADER, leadersSpeak, pendingCalls, resolveDoctrines, unreadTalk, unwritten, writeCall } from './galaxia/diplomacia';
import { commandAgents, pendingAgents } from './galaxia/agentes';
import { councilTurn, fleetDesc, pendingCouncils } from './galaxia/rivales';
import { LAW_NAME, loyaltyPush, REBEL_MAX as RIVAL_REBEL_MAX, rgov, rivalGov, rivalRebel } from './galaxia/rivgob';
import { rleg } from './galaxia/rivleg';
import { DecisionModals, type Delib } from './TurnoModals';
import { turboDone } from './galaxia/asesor';
import TurboTutorial from './TurboTutorial';
import CogitadorGalaxia from './CogitadorGalaxia';
import { emp, has, pendingRevelations, researchNow, researchSources, TECH_EVENT } from './galaxia/empireo';
import { shipCost, shipTurns, yardFactor } from './galaxia/flotas';
import { botinOf, energyCap, energyUse, fleetTitle, installMod, keepCapture, modBlock, modCost, scrapCapture } from './galaxia/flotas';
import { MOD_MAX, MOD_ORDER, MODS, navalRank, NAVAL_RANKS, NAVAL_XP, type NavalRecord } from './galaxia/naval';
import {
  armyPool,
  assaultBlock,
  assaultForce,
  battleTitle,
  boardingBlock,
  boardingForce,
  cancelBattle,
  declineNavalBoarding,
  FAC_LABEL,
  isFallen,
  maxArmy,
  pendingBattle,
  pendingBattleError,
  pendingCfg,
  prepareBattle,
  prizeOf,
  patrolFor,
  BOTIN,
  NAVAL,
  navalOf,
  circeBoardings,
  type BKind,
  type BMode,
} from './galaxia/batallas';
import { SCENARIOS, type BattleConfig } from './battle';
import { unitName, legion, rankOf, RANKS } from './veteranos';
import {
  cancelJob,
  moveJob,
  jobHelpers,
  queueOf as jobsQueue,
  build,
  buildBlock,
  buildersAt,
  habitable,
  hasOwnInfra,
  inhospito,
  isSurveyed,
  jobStalled,
  jobPlace,
  jobWaiting,
  queueOf,
  warpSpot,
  buildTurns,
  CAT_NAME,
  colonize,
  colonizeBlock,
  colonyOpen,
  outpostUpgrade,
  colonizeCost,
  colonizeLabor,
  demolish,
  economy,
  eco,
  INST,
  instOf,
  instOptions,
  relayLinked,
  ordersAt,
  cancelOrders,
  worksHere,
  WATCH_KINDS,
  jobsAt,
  levelCost,
  maxLvl,
  resText,
  slotsOf,
  sysFlow,
  sysOutput,
  type InstKind,
} from './galaxia/economia';
import { fmt } from './galaxia/escala';
import { hush, speak, speakLong, speakMsg } from './voice';

const TOUR_KEY = 'aw-gal-tour';
type View = { x: number; y: number; w: number };
const ASPECT = GH / GW;
const clampViewWidth = (w: number) => Math.max(260, Math.min(GW * 1.1, w));
const clampViewPosition = ({ x, y, w }: View): View => ({
  w,
  x: Math.max(-GW * 0.05, Math.min(GW * 1.05 - w, x)),
  y: Math.max(-GH * 0.05, Math.min(GH * 1.05 - w * ASPECT, y)),
});
const zoomView = (view: View, factor: number, x: number, y: number): View => {
  const w = clampViewWidth(view.w * factor);
  if (w === view.w) return view;
  const k = w / view.w;
  return clampViewPosition({ w, x: x - (x - view.x) * k, y: y - (y - view.y) * k });
};

function useTick() {
  const [, set] = useState(0);
  useEffect(() => onTemple(() => set((n) => n + 1)), []);
}

// ───────── mapa galáctico ─────────
/** Relleno del territorio: el color de la facción muy oscurecido (sobre él se ve su frontera en color pleno). */
const shade = (hex: string, t: number) => {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number, b: number) => Math.round(c * t + b * (1 - t));
  return `rgb(${mix(n >> 16, 7)},${mix((n >> 8) & 255, 10)},${mix(n & 255, 15)})`;
};
const TERR_FILL = Object.fromEntries(Object.entries(FAC_COLOR).map(([f, c]) => [f, shade(c, 0.32)])) as Record<string, string>;
function GalaxyMap({
  g,
  view,
  setView,
  sel,
  onPick,
  fleetSel,
  multi = [],
  onFleet,
  aiming,
  onCancel,
  operationMarks,
}: {
  g: GState;
  view: View;
  setView: (v: View) => void;
  sel: string | null;
  onPick: (id: string) => void;
  fleetSel: string | null;
  multi?: string[];
  onFleet: (id: string, add?: boolean) => void;
  aiming: boolean;
  onCancel: () => void;
  operationMarks?: { sys: string; entries: number[] }[];
}) {
  const gal = galaxy(g);
  const ex = useMemo(() => new Set(g.explored), [g.explored.length, g.turn]);
  const vis = visibleSet(g);
  const fleets = fl(g).fleets;
  // a la vista, y las bandas piratas de frontera siempre (los rumores de los muelles dicen dónde merodean)
  const patrols = fl(g).patrols.filter((p) => vis.has(p.at) || !!p.nest);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const h = view.w * ASPECT;
  const zoom = GW / view.w; // 1 = todo el mapa
  const toWorld = (cx: number, cy: number) => {
    const r = svg.current!.getBoundingClientRect();
    // el SVG mantiene la proporción (meet): calcula la escala real
    const s = Math.min(r.width / view.w, r.height / h);
    const ox = (r.width - view.w * s) / 2;
    const oy = (r.height - h * s) / 2;
    return { x: view.x + (cx - r.left - ox) / s, y: view.y + (cy - r.top - oy) / s, s };
  };
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!e.deltaY) return;
      const p = toWorld(e.clientX, e.clientY);
      const k = e.deltaY > 0 ? 1.18 : 1 / 1.18;
      setView(zoomView(view, k, p.x, p.y));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });
  const lanes = gal.lanes.filter((l) => ex.has(l.a) && ex.has(l.b));
  const labels = zoom > 1.6;
  const k = view.w / GW; // grosor de trazos constante en pantalla
  /** Dónde se dibuja cada flota (y dónde se pulsa): las aparcadas en un mismo sistema se reparten alrededor de la estrella. */
  const fleetDraw = (f: Fleet) => {
    const q = fleetPos(g, f);
    const m = Math.max(0.6, k);
    const parked = f.prog ? [] : fleets.filter((o) => !o.prog && o.at === f.at);
    const idx = parked.indexOf(f);
    // seis en el primer anillo; las demás, en anillos más anchos (12 por anillo) sin solaparse
    const j = idx - 6;
    const ring = idx < 6 ? 0 : 1 + Math.floor(j / 12);
    const a_ = ((idx < 6 ? -45 + idx * 58 : -30 + (j % 12) * 30) * Math.PI) / 180;
    const rad = (30 + 34 * ring) * m;
    const x = f.prog ? q.x : q.x + Math.cos(a_) * rad;
    const y = f.prog ? q.y : q.y + Math.sin(a_) * rad;
    return { q, m, parked, idx, x, y, R: 7 * m * 2.3 };
  };
  return (
    <svg
      ref={svg}
      data-tour="map"
      viewBox={`${view.x} ${view.y} ${view.w} ${h}`}
      preserveAspectRatio="xMidYMid meet"
      className="h-full w-full cursor-grab select-none active:cursor-grabbing"
      onContextMenu={(e) => {
        // clic derecho: suelta lo que tengas en la mano (rumbo a medias, selección o flota), nunca mueve
        e.preventDefault();
        onCancel();
      }}
      onPointerDown={(e) => {
        if (e.button === 2) return;
        drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false };
        (e.target as Element).setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const s = toWorld(e.clientX, e.clientY).s;
        if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 4) d.moved = true;
        if (d.moved) setView(clampViewPosition({ w: view.w, x: d.vx - (e.clientX - d.x) / s, y: d.vy - (e.clientY - d.y) / s }));
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (d && !d.moved) {
          // clic: el sistema más cercano al puntero
          const p = toWorld(e.clientX, e.clientY);
          // primero las flotas (si no se está eligiendo destino)
          if (!aiming) {
            // la insignia entera es clicable (y como mínimo 14 px de pantalla); gana la más cercana
            let fb: Fleet | null = null;
            let fd = Infinity;
            for (const f of fleets) {
              const d = fleetDraw(f);
              const dd = (d.x - p.x) ** 2 + (d.y - p.y) ** 2;
              const hit = Math.max(d.R * 1.1, 14 / p.s) ** 2;
              if (dd <= hit && dd < fd) {
                fd = dd;
                fb = f;
              }
            }
            if (fb) return onFleet(fb.id, e.ctrlKey || e.metaKey);
          }
          let best: Sys | null = null;
          let bd = (22 / p.s) ** 2 + 18 ** 2;
          for (const s of gal.systems) {
            const dd = (s.x - p.x) ** 2 + (s.y - p.y) ** 2;
            if (dd < bd) {
              bd = dd;
              best = s;
            }
          }
          if (best) onPick(best.id);
        }
      }}
    >
      <defs>
        <radialGradient id="gx-glow">
          <stop offset="0%" stopColor="#dc2626" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#dc2626" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="gx-neb">
          <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#7c3aed" stopOpacity="0" />
        </radialGradient>
        <pattern id="gx-grid" width="100" height="100" patternUnits="userSpaceOnUse">
          <path d="M100 0H0V100" fill="none" stroke="rgba(173,139,139,0.05)" strokeWidth={1.2 * k} />
        </pattern>
      </defs>
      <rect x={-GW} y={-GH} width={GW * 3} height={GH * 3} fill="#0A0405" />
      <rect x={0} y={0} width={GW} height={GH} fill="url(#gx-grid)" />
      {/* la galaxia: la imagen de fondo (los sistemas nacen donde ella tiene estrellas), algo apagada para leer el mapa */}
      <image href="/galaxia/fondo.jpg" x={0} y={0} width={GW} height={GH} preserveAspectRatio="none" opacity={0.62} style={{ pointerEvents: 'none' }} />
      <rect x={0} y={0} width={GW} height={GH} fill="#120506" opacity={0.25} style={{ pointerEvents: 'none' }} />
      {/* nombres de los sectores (de lejos) */}
      {zoom < 1.5 &&
        gal.sectors?.map((sc) => (
          <text
            key={sc.id}
            x={sc.x}
            y={sc.y}
            textAnchor="middle"
            fontSize={30 * k}
            fill="#fecaca"
            opacity={0.32}
            style={{ pointerEvents: 'none', letterSpacing: 6 * k, fontFamily: 'var(--font-display)', textTransform: 'uppercase' }}
          >
            {L('Sector', 'Sector')} {sc.name}
          </text>
        ))}
      {/* territorios: la unión de las áreas de influencia de cada facción (sistemas, corredores por sus rutas y los
          triángulos entre vecinos), con su frontera en color pleno */}
      {/* todas las facciones con mundos (la Llama Negra incluida); la tuya, encima */}
      {(['imperio', 'tau', 'orkos', 'llama', 'anarquia'] as const).map((f) => {
        const ownerSeen = (id: string) => (ex.has(id) ? (vis.has(id) ? ownerOf(g, id) : g.known[id]) : undefined);
        // tu influencia incluye atalayas y puestos avanzados
        const site = (id: string) => f === 'anarquia' && ownerSeen(id) === 'libre' && (!!lg(g).watch[id] || !!lg(g).posts[id]);
        const mine = gal.systems.filter((s) => ownerSeen(s.id) === f || site(s.id));
        if (!mine.length) return null;
        const set = new Set(mine.map((s) => s.id));
        const rad = (s: Sys) => (site(s.id) ? 36 : 46 + Math.min(6, garrisonOf(g, s.id)) * 3 + (s.capital ? 34 : 0));
        const links = gal.lanes.filter((l) => l.kind !== 'salto' && set.has(l.a) && set.has(l.b));
        // huecos entre vecinos: triángulos y cuadriláteros de sistemas propios conectados
        const nbOf = (id: string) => gal.adj[id].filter((l) => l.kind !== 'salto' && set.has(other(l, id))).map((l) => other(l, id));
        const tris: Sys[][] = [];
        for (const s of mine) {
          const nb = nbOf(s.id);
          for (let i = 0; i < nb.length; i++)
            for (let j = i + 1; j < nb.length; j++) {
              const [a, b] = [nb[i], nb[j]];
              if (s.id < a && s.id < b && nbOf(a).includes(b)) tris.push([s, gal.byId[a], gal.byId[b]]);
              for (const c of nbOf(a)) if (c !== s.id && c !== b && nbOf(b).includes(c) && s.id < c) tris.push([s, gal.byId[a], gal.byId[c], gal.byId[b]]);
            }
        }
        const edge = 2.5 * Math.max(0.6, k);
        const layer = (fill: string, grow: number) => (
          <>
            {mine.map((s) => (
              <circle key={s.id} cx={s.x} cy={s.y} r={rad(s) + grow} fill={fill} />
            ))}
            {links.map((l) => (
              <line key={l.id} x1={gal.byId[l.a].x} y1={gal.byId[l.a].y} x2={gal.byId[l.b].x} y2={gal.byId[l.b].y} stroke={fill} strokeWidth={80 + grow * 2} strokeLinecap="round" />
            ))}
            {tris.map((t) => (
              <polygon key={t.map((x) => x.id).join()} points={t.map((x) => `${x.x},${x.y}`).join(' ')} fill={fill} stroke={fill} strokeWidth={grow * 2} strokeLinejoin="round" />
            ))}
          </>
        );
        return (
          <g key={f} opacity={0.5} style={{ pointerEvents: 'none' }}>
            {layer(FAC_COLOR[f], edge)}
            {layer(TERR_FILL[f], 0)}
          </g>
        );
      })}
      {/* rutas */}
      {lanes.map((l) => {
        const a = gal.byId[l.a];
        const b = gal.byId[l.b];
        const st = LANE_STYLE[l.kind];
        const live = vis.has(l.a) || vis.has(l.b);
        return (
          <line
            key={l.id}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke={st.color}
            strokeOpacity={live ? 0.55 : 0.2}
            strokeWidth={(l.choke ? 3.4 : l.kind === 'imperial' || l.kind === 'esfera' ? 2.2 : 1.4) * Math.max(0.5, k)}
            strokeDasharray={
              st.dash
                ? st.dash
                    .split(' ')
                    .map((n) => Number(n) * Math.max(0.6, k))
                    .join(' ')
                : undefined
            }
          />
        );
      })}
      {/* cuellos de botella: el paso entre dos sectores, marcado con un rombo */}
      {lanes
        .filter((l) => l.choke)
        .map((l) => {
          const a = gal.byId[l.a];
          const b = gal.byId[l.b];
          const x = (a.x + b.x) / 2;
          const y = (a.y + b.y) / 2;
          const q = 6 * Math.max(0.6, k);
          return (
            <path
              key={`ch${l.id}`}
              d={`M${x} ${y - q} L${x + q} ${y} L${x} ${y + q} L${x - q} ${y} Z`}
              fill="#0A0405"
              stroke="#fbbf24"
              strokeWidth={1.4 * Math.max(0.5, k)}
              style={{ pointerEvents: 'none' }}
            />
          );
        })}
      {/* sistemas */}
      {gal.systems.map((s) => {
        const known = ex.has(s.id);
        const live = vis.has(s.id);
        const own = known ? (live ? ownerOf(g, s.id) : (g.known[s.id] ?? 'libre')) : 'libre';
        // una atalaya o un puesto avanzado en un sistema sin dueño: el punto también va en rojo (más apagado)
        const outpost = own === 'libre' && (!!lg(g).watch[s.id] || !!lg(g).posts[s.id]);
        const col = FAC_COLOR[outpost ? 'anarquia' : own];
        const r = (s.capital ? 9 : 6) * Math.max(0.55, k);
        const isSel = sel === s.id;
        if (!known) return <circle key={s.id} cx={s.x} cy={s.y} r={2.2 * Math.max(0.6, k)} fill="#94a3b8" opacity={0.18} />;
        return (
          <g key={s.id}>
            {own === 'anarquia' && <circle cx={s.x} cy={s.y} r={r * 4} fill="url(#gx-glow)" />}
            {s.bodies.some((b) => b.kind === 'anomalia') && (
              <circle cx={s.x} cy={s.y} r={r * 1.9} fill="none" stroke="#a855f7" strokeWidth={1.2 * k} strokeDasharray={`${3 * k} ${2 * k}`} opacity={0.8} />
            )}
            <circle
              cx={s.x}
              cy={s.y}
              r={r}
              fill={col}
              fillOpacity={outpost ? 0.7 : own === 'libre' ? 0.45 : live ? 0.95 : 0.55}
              stroke={isSel ? '#fff' : '#070304'}
              strokeWidth={(isSel ? 2.5 : 1.2) * Math.max(0.6, k)}
            />
            {s.capital && own !== 'anarquia' && <circle cx={s.x} cy={s.y} r={r + 3.5 * Math.max(0.6, k)} fill="none" stroke={col} strokeWidth={1.2 * k} />}
            {(() => {
              // anomalías disformes: fenómenos del sistema y anomalías detectadas en sus mundos
              const phen = s.bodies.filter((b) => b.kind === 'anomalia');
              const spots = s.bodies.filter((b) => b.kind !== 'anomalia' && warpSpot(g, s.id, b));
              if (!phen.length && !spots.length) return null;
              const m = Math.max(0.6, k);
              return (
                <g transform={`translate(${s.x + r + 6 * m} ${s.y - r - 2 * m})`}>
                  <title>
                    {L(
                      `🔮 Anomalías disformes en ${s.name}:\n${[...phen.map((b) => `${PHENOMENA[b.phenomenon!].name ?? b.name} (fenómeno)`), ...spots.map((b) => `${b.name} (anomalía detectada: centro disforme posible)`)].join('\n')}`,
                      `🔮 Warp anomalies in ${s.name}:\n${[...phen.map((b) => `${PHENOMENA[b.phenomenon!].name ?? b.name} (phenomenon)`), ...spots.map((b) => `${b.name} (anomaly detected: possible warp center)`)].join('\n')}`,
                    )}
                  </title>
                  <circle r={6 * m} fill="#3b0764" stroke="#c084fc" strokeWidth={1 * k} />
                  <text y={3 * m} fontSize={8 * m} textAnchor="middle">
                    🔮
                  </text>
                </g>
              );
            })()}
            {(() => {
              const p = g.probes.find((x) => x.sys === s.id && x.until > g.turn);
              return p ? (
                <text x={s.x + r + 2} y={s.y - r} fontSize={11 * Math.max(0.6, k)} opacity={probeHere(g, p) ? 1 : 0.45}>
                  {probeHere(g, p) ? '📡' : '⏳'}
                  <title>
                    {probeHere(g, p)
                      ? p.scanned
                        ? L('Sonda vigilando (sistema sondeado)', 'Probe watching (system scanned)')
                        : L('Sonda sondeando el sistema', 'Probe scanning system')
                      : L(`Sonda en camino: llega en ${(p.arrive ?? 0) - g.turn} turnos`, `Probe en route: arrives in ${(p.arrive ?? 0) - g.turn} turns`)}
                  </title>
                </text>
              ) : null;
            })()}
            {(() => {
              const site = knownSite(g, s.id);
              const lgG = lg(g);
              const icons = `${site ? (site.kind === 'ruinas' ? '🏺' : '🌀') : ''}${lgG.posts[s.id] ? '🛰' : ''}${lgG.watch[s.id] ? '🗼' : ''}${live && (own === 'anarquia' || lgG.posts[s.id] || lgG.watch[s.id]) && piracy(g, s.id) > 0 ? '☠' : ''}`;
              return icons ? (
                <text x={s.x - r - 2} y={s.y + r + 9 * Math.max(0.6, k)} fontSize={10 * Math.max(0.6, k)} textAnchor="end" style={{ pointerEvents: 'none' }}>
                  {icons}
                </text>
              ) : null;
            })()}
            {(() => {
              // 🌱 mundo colonizable conocido en un sistema sin dueño
              const w = colonizable(g, s.id);
              if (!w) return null;
              const m = Math.max(0.6, k);
              const gar = garrisonOf(g, s.id) > 0;
              return (
                <g transform={`translate(${s.x - r - 6 * m} ${s.y - r - 2 * m})`}>
                  <title>
                    {L(
                      `🌱 Mundo colonizable en ${s.name}: ${w.name} (habitabilidad ${w.habit} %).${gar ? ' Primero hay que limpiar a los piratas.' : ' Lleva una nave colonia (a 1 salto de tu área de influencia: tus sistemas, atalayas o puestos) y pulsa Colonizar.'}`,
                      `🌱 Colonizable world in ${s.name}: ${w.name} (habitability ${w.habit}%).${gar ? ' Clear the pirates first.' : ' Bring a colony ship (1 jump from your area of influence: systems, watchtowers or posts) and press Colonize.'}`,
                    )}
                  </title>
                  <circle r={6 * m} fill="#052e16" stroke={gar ? '#f59e0b' : '#4ade80'} strokeWidth={1 * k} />
                  <text y={3 * m} fontSize={8 * m} textAnchor="middle">
                    🌱
                  </text>
                </g>
              );
            })()}
            {known && expOf(g, s.id) && !exS(g).done[s.id] && (
              <g style={{ pointerEvents: 'none' }}>
                <circle cx={s.x} cy={s.y} r={r + 5 * Math.max(0.6, k)} fill="none" stroke="#fbbf24" strokeOpacity={0.7} strokeDasharray="2 3" strokeWidth={1.2 * k} />
                <text x={s.x + r + 2} y={s.y - r} fontSize={10 * Math.max(0.6, k)} fill="#fbbf24">
                  ✦{EXP[expOf(g, s.id)!].sign}
                </text>
              </g>
            )}
            {(labels || own === 'anarquia' || s.capital) && (
              <text
                x={s.x}
                y={s.y - r - 4 * Math.max(0.6, k)}
                fontSize={11 * Math.max(0.55, k)}
                textAnchor="middle"
                fill={own === 'anarquia' ? '#fca5a5' : live ? '#cbd5e1' : '#64748b'}
                style={{ pointerEvents: 'none' }}
              >
                {s.name}
              </text>
            )}
            {own === 'libre' && garrisonOf(g, s.id) > 0 && (
              <g>
                <title>
                  {L(
                    `☠ Piratas atrincherados en ${s.name}: guarnición ${garrisonOf(g, s.id)}. Asáltalo con escuadras para limpiarlo.`,
                    `☠ Entrenched pirates in ${s.name}: garrison ${garrisonOf(g, s.id)}. Assault with squads to clear it.`,
                  )}
                </title>
                <text x={s.x + r + 2} y={s.y + r + 9 * Math.max(0.6, k)} fontSize={9 * Math.max(0.6, k)} fill="#e9d5ff">
                  ☠{garrisonOf(g, s.id)}
                </text>
              </g>
            )}
            {live && rivalRebel(g, s.id) && (
              <g>
                <title>
                  {L(
                    `🔥 ${s.name} está sublevado contra su señor: no le paga nada y, si nadie lo aplaca, se independizará. Si linda con tus mundos, los rebeldes te abrirán las puertas.`,
                    `🔥 ${s.name} is in rebellion against its overlord: it pays nothing and, if unchecked, will break free. If it borders your worlds, the rebels will open the gates to you.`,
                  )}
                </title>
                <text x={s.x - r - 4} y={s.y - r + 2} fontSize={13 * Math.max(0.6, k)} textAnchor="end">
                  🔥
                </text>
              </g>
            )}
            {labels && live && own !== 'anarquia' && own !== 'libre' && garrisonOf(g, s.id) > 0 && (
              <text x={s.x} y={s.y + r + 11 * Math.max(0.55, k)} fontSize={9 * Math.max(0.55, k)} textAnchor="middle" fill="rgba(211,184,184,0.55)" style={{ pointerEvents: 'none' }}>
                {'▮'.repeat(Math.min(6, garrisonOf(g, s.id)))}
              </text>
            )}
          </g>
        );
      })}
      {/* rutas de suministro: cada convoy deja su ruta dibujada entre sus dos extremos hasta nueva orden */}
      {fleets
        .filter((f) => f.convoy)
        .map((f) => {
          const { a, b } = f.convoy!;
          const route = [a, ...(findPath(g, a, b, f.mode) ?? [b])].map((id) => gal.byId[id]);
          const mi = Math.max(0, Math.floor((route.length - 2) / 2));
          const mid = route.length > 1 ? { x: (route[mi].x + route[mi + 1].x) / 2, y: (route[mi].y + route[mi + 1].y) / 2 } : route[0];
          const m = Math.max(0.6, k);
          return (
            <g key={`sum${f.id}`} opacity={f.id === fleetSel ? 1 : 0.8}>
              <title>{L(`🚚 Ruta de suministro ${gal.byId[a].name} ⇄ ${gal.byId[b].name} · convoy ${f.name}${f.wait ? `\n⏸ ${f.wait}` : ''}`, `🚚 Supply route ${gal.byId[a].name} ⇄ ${gal.byId[b].name} · convoy ${f.name}${f.wait ? `\n⏸ ${f.wait}` : ''}`)}</title>
              <polyline points={route.map((v) => `${v.x},${v.y}`).join(' ')} fill="none" stroke="#38bdf8" strokeWidth={3.5 * k} strokeLinejoin="round" opacity={0.75} />
              <polyline points={route.map((v) => `${v.x},${v.y}`).join(' ')} fill="none" stroke="#e0f2fe" strokeWidth={0.8 * k} strokeDasharray={`${2 * k} ${6 * k}`} />
              <circle cx={mid.x} cy={mid.y} r={7 * m} fill="#082f49" stroke="#38bdf8" strokeWidth={1 * k} />
              <text x={mid.x} y={mid.y + 3 * m} fontSize={9 * m} textAnchor="middle" style={{ pointerEvents: 'none' }}>
                {f.wait ? '⏸' : '🚚'}
              </text>
            </g>
          );
        })}
      {/* rumbos de tus flotas: siempre a la vista hasta que llegan (la elegida, más viva) */}
      {fleets
        .filter((f) => f.path.length)
        .sort((a, b) => Number(a.id === fleetSel) - Number(b.id === fleetSel))
        .map((f) => {
          const q = fleetPos(g, f);
          const sel = f.id === fleetSel;
          const end = gal.byId[f.path[f.path.length - 1]];
          const pts = [q, ...f.path.map((id) => gal.byId[id])].map((v) => `${v.x},${v.y}`).join(' ');
          const col = f.convoy ? '#7dd3fc' : '#fde68a';
          return (
            <g key={`ruta${f.id}`} style={{ pointerEvents: 'none' }} opacity={sel ? 0.95 : 0.5}>
              <polyline points={pts} fill="none" stroke={col} strokeWidth={(sel ? 2 : 1.3) * k} strokeDasharray={`${5 * k} ${4 * k}`} />
              <circle cx={end.x} cy={end.y} r={(sel ? 9 : 7) * k} fill="none" stroke={col} strokeWidth={1.2 * k} />
            </g>
          );
        })}
      {/* ☠ el enclave pirata secreto, solo cuando lo has encontrado */}
      {enFound(g) &&
        (() => {
          const sy = gal.byId[en(g).sys];
          const m = Math.max(0.8, k);
          const ax = enAnarchist(g);
          return (
            <g>
              <title>
                {L(
                  `☠ ${enclaveName()} · ${pirateGod()}, el Dios Pirata${ax ? '\n🏴 Enclave anarquista: es tuyo.' : '\nNegocia con él en el Comunicador.'}`,
                  `☠ ${enclaveName()} · ${pirateGod()}, the Pirate God${ax ? '\n🏴 Anarchist enclave: it is yours.' : '\nNegotiate with him in the Comms panel.'}`,
                )}
              </title>
              <circle cx={sy.x} cy={sy.y} r={16 * m} fill="none" stroke={ax ? '#ef4444' : '#facc15'} strokeWidth={2 * k} strokeDasharray={`${4 * k} ${3 * k}`} />
              <text x={sy.x} y={sy.y - 18 * m} fontSize={15 * m} textAnchor="middle" style={{ pointerEvents: 'none' }}>
                🏴‍☠️
              </text>
              <text x={sy.x} y={sy.y + 27 * m} fontSize={9 * m} fontWeight="bold" textAnchor="middle" fill={ax ? '#fca5a5' : '#fde68a'} style={{ pointerEvents: 'none' }}>
                {enclaveName()}
              </text>
            </g>
          );
        })()}
      {/* patrullas enemigas a la vista */}
      {patrols.map((p) => {
        const sy = gal.byId[p.at];
        const z = 6 * Math.max(0.6, k);
        const x = sy.x - 12 * Math.max(0.6, k);
        const y = sy.y + 10 * Math.max(0.6, k);
        if (p.fac === 'piratas' || p.fac === 'libre') {
          const m = Math.max(0.7, k);
          const ally = enAnarchist(g);
          // varias bandas en el mismo sistema: en fila, sin taparse
          const same = patrols.filter((q) => q.at === p.at && (q.fac === 'piratas' || q.fac === 'libre'));
          const cx = x + (same.indexOf(p) - (same.length - 1) / 2) * 20 * m;
          const cy = y - 20 * m;
          return (
            <g key={p.id}>
              <title>
                {ally
                  ? L(
                      `🏴 ${PATROL_NAME[p.fac]} en ${sy.name} · fuerza ${p.str}\nNavegan para ti desde que ${enclaveName()} es anarquista.`,
                      `🏴 ${PATROL_NAME[p.fac]} in ${sy.name} · strength ${p.str}\nThey sail for you since ${enclaveName()} became anarchist.`,
                    )
                  : L(
                      `☠ ${PATROL_NAME[p.fac]} en ${sy.name} · amenaza ${p.str}\nPara abordarlos: escuadras a bordo y al menos ${p.fac === 'piratas' || p.fac === 'libre' ? p.str : BOARD_EDGE * p.str} de Armada (superioridad). Al llegar, tu flota los traba un turno para que ordenes el abordaje.${p.held ? '\n🪝 Trabados por tu flota: ¡abórdalos ya!' : ''}`,
                      `☠ ${PATROL_NAME[p.fac]} in ${sy.name} · threat ${p.str}\nTo board them: squads aboard and at least ${p.fac === 'piratas' || p.fac === 'libre' ? p.str : BOARD_EDGE * p.str} Fleet Power (superiority). On arrival, your fleet pins them for a turn so you can order the boarding.${p.held ? '\n🪝 Pinned by your fleet: board them now!' : ''}`,
                    )}
              </title>
              <line x1={x} y1={y} x2={cx} y2={cy} stroke={ally ? '#ef4444' : '#c084fc'} strokeOpacity={0.5} strokeWidth={1 * k} />
              <circle cx={cx} cy={cy} r={9 * m} fill={ally ? '#1a0505' : '#14051f'} stroke={ally ? '#ef4444' : '#c084fc'} strokeWidth={1.6 * k} />
              <text x={cx} y={cy + 4.2 * m} fontSize={12 * m} textAnchor="middle" fill="#f3e8ff" style={{ pointerEvents: 'none' }}>
                ☠
              </text>
              <circle cx={cx + 8 * m} cy={cy - 7 * m} r={5 * m} fill={ally ? '#b91c1c' : '#7e22ce'} stroke="#070304" strokeWidth={0.8 * k} />
              <text x={cx + 8 * m} y={cy - 4.6 * m} fontSize={7 * m} fontWeight="bold" textAnchor="middle" fill="#fff" style={{ pointerEvents: 'none' }}>
                {p.str}
              </text>
            </g>
          );
        }
        // flotas rivales (fase D2): varias en un sistema se ponen en fila; las civiles van en círculo con su icono
        const here = patrols.filter((q) => q.at === p.at && q.fac !== 'piratas' && q.fac !== 'libre');
        const ox = x - here.indexOf(p) * 14 * Math.max(0.6, k);
        const tip = `${PATROL_NAME[p.fac]} · ${fleetDesc(p)}${p.civil ? '' : L(` · fuerza ${p.str}`, ` · strength ${p.str}`)}${p.dest ? ` → ${gal.byId[p.dest].name}` : ''}${
          p.civil
            ? L(
                `\nSi va sola y desprotegida, abórdala (en guerra, con naves de guerra o escuadras; acaba el turno en su sistema): ${p.civil === 'colonia' ? 'la nave colonia pasa a la causa' : 'el carguero pasa a la causa y saqueas su carga'}. Con escolta, vence antes a la escolta.`,
                `\nIf alone and unescorted, board it (at war, with warships or squads; end the turn in its system): ${p.civil === 'colonia' ? 'the colony ship joins the cause' : 'the freighter joins the cause and you loot its cargo'}. If escorted, defeat the escort first.`,
              )
            : ''
        }`;
        if (p.civil)
          return (
            <g key={p.id}>
              <title>{tip}</title>
              <circle cx={ox} cy={y} r={z * 0.9} fill="#0b0b0b" stroke={PATROL_COLOR[p.fac]} strokeWidth={1.3 * k} />
              <text x={ox} y={y + z * 0.45} fontSize={z * 1.2} textAnchor="middle" style={{ pointerEvents: 'none' }}>
                {p.civil === 'colonia' ? '🚩' : '📦'}
              </text>
            </g>
          );
        return (
          <g key={p.id}>
            <title>{tip}</title>
            <path d={`M${ox} ${y - z} L${ox + z} ${y} L${ox} ${y + z} L${ox - z} ${y} Z`} fill={PATROL_COLOR[p.fac]} stroke="#070304" strokeWidth={1 * k} />
            {labels && (
              <text x={ox} y={y + z + 9 * Math.max(0.55, k)} fontSize={8 * Math.max(0.55, k)} textAnchor="middle" fill={PATROL_COLOR[p.fac]} style={{ pointerEvents: 'none' }}>
                {PATROL_NAME[p.fac]} · {p.str}
              </text>
            )}
          </g>
        );
      })}
      {/* flotas de tu aliada, la Llama Negra (comparte visión contigo) */}
      {allyFleets(g).map((f) => {
        const sy = gal.byId[f.at];
        const m = Math.max(0.6, k);
        const here = allyFleets(g).filter((o) => o.at === f.at);
        const idx = here.indexOf(f);
        const x = sy.x + (14 + idx * 13) * m;
        const y = sy.y + 16 * m;
        const r = 5.5 * m;
        const info = ALLY_KIND[f.kind];
        return (
          <g key={f.id} style={{ pointerEvents: 'none' }}>
            <title>{`${info.name} (×${f.n}) · ${info.text}`}</title>
            <circle cx={x} cy={y} r={r} fill="#7c2d12" stroke="#f97316" strokeWidth={1.2 * k} />
            <text x={x} y={y + r * 0.4} fontSize={r * 1.15} textAnchor="middle">
              {info.sign}
            </text>
            {labels && idx === 0 && (
              <text x={x} y={y + r + 8 * Math.max(0.55, k)} fontSize={7 * Math.max(0.55, k)} textAnchor="start" fill="#fdba74">
                {here.map((o) => ALLY_KIND[o.kind].sign).join('')} {llamaName()}
              </text>
            )}
          </g>
        );
      })}
      {/* tus flotas */}
      {fleets.map((f) => {
        const { q, m, parked, idx, x, y } = fleetDraw(f);
        const crowd = parked.length > 1;
        const next = f.path[0] ? gal.byId[f.path[0]] : null;
        const ang = next ? (Math.atan2(next.y - q.y, next.x - q.x) * 180) / Math.PI : -90;
        const z = 7 * m;
        const R = z * 2.3; // radio de la insignia con foto
        const isSel = f.id === fleetSel || multi.includes(f.id);
        return (
          <g key={f.id} transform={`translate(${x} ${y})`}>
            <ShipBadge
              cls={flagship(f)}
              id={`g${f.id}`}
              r={R}
              color={KIND_INFO[fleetKind(f)].color}
              sel={isSel}
              stroke={k}
              fallback={
                <g transform={`rotate(${ang + 90})`}>
                  <path
                    d={`M0 ${-z} L${z * 0.75} ${z * 0.8} L0 ${z * 0.35} L${-z * 0.75} ${z * 0.8} Z`}
                    fill={KIND_INFO[fleetKind(f)].color}
                    stroke={isSel ? '#fff' : '#070304'}
                    strokeWidth={(isSel ? 2 : 1) * k}
                  />
                </g>
              }
            />
            {next && (
              <g transform={`rotate(${ang + 90})`} style={{ pointerEvents: 'none' }}>
                <path d={`M0 ${-R - 6 * m} L${3.5 * m} ${-R - 1 * m} L${-3.5 * m} ${-R - 1 * m} Z`} fill={KIND_INFO[fleetKind(f)].color} />
              </g>
            )}
            {(isSel || (labels && !crowd) || (labels && idx === 0)) && (
              <text y={-R - 7 * m} fontSize={9 * Math.max(0.55, k)} textAnchor="middle" fill="#fde68a" style={{ pointerEvents: 'none' }}>
                {crowd && !isSel ? L(`${parked.length} flotas`, `${parked.length} fleets`) : f.name}
                {(!crowd || isSel) && shipCount(f) > 1 ? ` ×${shipCount(f)}` : ''}
              </text>
            )}
            {f.wait && (
              <text x={z} y={z} fontSize={10 * m} style={{ pointerEvents: 'none' }}>
                ⏸
              </text>
            )}
            {/* distintivo: ⚔ flota militar (lleva naves de guerra) · 🔧 lleva naves de construcción · 📦 flota civil */}
            {(() => {
              const mil = armada(f) > 0;
              const tool = !mil && (f.ships.constructora ?? 0) > 0;
              const bx = -R * 0.78;
              const by = -R * 0.78;
              const br = 4.6 * m;
              return (
                <g style={{ pointerEvents: 'none' }}>
                  <circle cx={bx} cy={by} r={br} fill={mil ? '#7f1d1d' : tool ? '#1c1917' : '#422006'} stroke={mil ? '#ef4444' : tool ? '#fb923c' : '#facc15'} strokeWidth={0.8 * k} />
                  <text x={bx} y={by + br * 0.42} fontSize={br * 1.25} textAnchor="middle" fill="#fecaca" fontWeight={700}>
                    {mil ? '⚔' : tool ? '🔧' : '📦'}
                  </text>
                  {mil && (f.ships.constructora ?? 0) > 0 && (
                    <text x={-bx} y={by + br * 0.42} fontSize={br * 1.25} textAnchor="middle">
                      🔧
                    </text>
                  )}
                </g>
              );
            })()}
          </g>
        );
      })}
      {/* obras en curso sobre cada sistema (encima de las flotas para que se vean) */}
      {gal.systems.map((s) => {
        if (!ex.has(s.id)) return null;
        const own = vis.has(s.id) ? ownerOf(g, s.id) : (g.known[s.id] ?? 'libre');
        const r = (s.capital ? 9 : 6) * Math.max(0.55, k);

        // obras en curso en el sistema: edificios, puestos/atalayas y gradas del astillero
        const jobs = jobsQueue(g).filter((j) => j.sys === s.id);
        const works = lg(g).works.filter((w) => w.sys === s.id);
        const yq = own === 'anarquia' ? (fl(g).yards[s.id]?.queue ?? []) : [];
        const n = jobs.length + works.length + yq.length;
        if (!n) return null;
        const tip = [
          ...jobs.map((j) => `${INST[j.k].sign} ${INST[j.k].name}${j.lvl > 1 ? ` ${L('nv', 'lv')} ${j.lvl}` : ''} · ${j.wait ? L('📦 sin materiales', '📦 no materials') : jobWaiting(g, j) ? L('en cola', 'queued') : jobStalled(g, j) ? L('⏸ sin nave', '⏸ no ship') : `${j.left} t`}`),
          ...works.map((w) => `🏗 ${w.kind === 'avanzada' ? L('Puesto de avanzada', 'Outpost') : w.kind === 'puesto' ? L('Puesto de investigación', 'Research post') : L('Atalaya', 'Watchtower')} · ${w.left} t`),
          ...yq.map((b, i) => `⚓ ${SHIPS[b.cls].name} · ${i < (fl(g).yards[s.id]?.lvl ?? 1) ? `${b.left} t` : L('en cola', 'queued')}`),
        ].join('\n');
        const m = Math.max(0.6, k);
        return (
          <g key={`obra${s.id}`} transform={`translate(${s.x - r - 3 * m} ${s.y - r - 3 * m})`}>
            <title>{L(`Obras en ${s.name}:\n${tip}`, `Works in ${s.name}:\n${tip}`)}</title>
            <circle r={6.5 * m} fill="#451a03" stroke="#f59e0b" strokeWidth={1 * k} />
            <text y={3 * m} fontSize={8 * m} textAnchor="middle">
              ⚒
            </text>
            {n > 1 && (
              <text x={6 * m} y={-4 * m} fontSize={7 * m} fill="#fde68a" fontWeight="bold">
                {n}
              </text>
            )}
          </g>
        );
      })}
      {operationMarks?.map(({ sys, entries }) => {
        const s = gal.byId[sys];
        if (!s || !ex.has(sys)) return null;
        return (
          <g key={sys} data-operation-target={sys} transform={`translate(${s.x} ${s.y})`} pointerEvents="none" aria-hidden="true">
            <circle r={16 * k} fill="none" stroke="#fbbf24" strokeWidth={2 * k} strokeDasharray={`${3 * k} ${3 * k}`} />
            <text y={-21 * k} textAnchor="middle" fill="#fde68a" stroke="#160c12" strokeWidth={3 * k} paintOrder="stroke" fontWeight="bold" fontSize={12 * k}>{entries.join('·')}</text>
          </g>
        );
      })}
    </svg>
  );
}

// ───────── mapa táctico orbital ─────────
/** Planeta del mapa orbital con su foto recortada en círculo, sombreado hacia el lado contrario a la estrella. Sin foto, `fallback`. */
/** Mientras un tipo no tenga su foto, se pinta con la del más parecido recoloreada con el color de su tipo. */
const PLANET_STAND_IN: Record<string, string> = {
  helado: 'oceanico',
  agricola: 'oceanico',
  jardin: 'oceanico',
  muerto: 'desertico',
  tumba: 'desertico',
  colmena: 'minero',
  forja: 'volcanico',
};
function PlanetPhoto({ k, x, y, r, id, col, fallback }: { k: string; x: number; y: number; r: number; id: string; col: string; fallback: ReactNode }) {
  const own = useFoto('planetas', k);
  const alt = useFoto('planetas', PLANET_STAND_IN[k] ?? k);
  const stand = !own && !!PLANET_STAND_IN[k] && !!alt;
  const url = own || (stand ? alt : null);
  if (!url) return <>{fallback}</>;
  const cid = `pl-${id}`;
  const d = Math.hypot(x, y) || 1;
  // la luz viene de la estrella (centro del mapa): la sombra cae al otro lado
  const lx = 50 - (x / d) * 22;
  const ly = 50 - (y / d) * 22;
  return (
    <g>
      <defs>
        <clipPath id={cid}>
          <circle cx={x} cy={y} r={r} />
        </clipPath>
        <radialGradient id={`${cid}-s`} cx={`${lx}%`} cy={`${ly}%`} r="80%">
          <stop offset="45%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.8" />
        </radialGradient>
      </defs>
      <circle cx={x} cy={y} r={r * 1.18} fill={col} opacity={0.18} />
      <image
        href={url}
        x={x - r * 1.35}
        y={y - r * 1.35}
        width={r * 2.7}
        height={r * 2.7}
        preserveAspectRatio="xMidYMid slice"
        clipPath={`url(#${cid})`}
        style={stand ? { filter: 'grayscale(1) contrast(1.15)' } : undefined}
      />
      {stand && <circle cx={x} cy={y} r={r} fill={col} opacity={0.85} style={{ mixBlendMode: 'color' }} />}
      <circle cx={x} cy={y} r={r} fill={`url(#${cid}-s)`} />
      <circle cx={x} cy={y} r={r} fill="none" stroke={col} strokeOpacity={0.55} strokeWidth={0.6} />
    </g>
  );
}

function OrbitalMap({ g, s, body, setBody, onFleet }: { g: GState; s: Sys; body: string | null; setBody: (id: string) => void; onFleet: (id: string, add?: boolean) => void }) {
  const maxR = Math.max(...s.bodies.map((b) => b.orbit), 120) + 30;
  const black = s.star.kind === 'agujero negro';
  return (
    <svg
      data-tour="orbital"
      viewBox={`${-maxR * 1.45} ${-maxR * 0.85} ${maxR * 2.9} ${maxR * 1.7}`}
      preserveAspectRatio="xMidYMid meet"
      className="h-full w-full select-none"
      style={{ background: 'radial-gradient(ellipse at center, #170A0C 0%, #070304 75%)' }}
    >
      <defs>
        <radialGradient id="or-star">
          <stop offset="0%" stopColor={black ? '#000' : '#fff'} />
          <stop offset="35%" stopColor={s.star.color} />
          <stop offset="100%" stopColor={s.star.color} stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* estrella */}
      {/* 🎨 la estrella pintada de su variante; el negro del cuadro se funde con el fondo */}
      <circle r={s.star.size * 3} fill="url(#or-star)" opacity={0.3} />
      <image
        href={`${import.meta.env.BASE_URL}estrellas/${starLook(s).img}.jpg`}
        x={-s.star.size * 5}
        y={-s.star.size * 5}
        width={s.star.size * 10}
        height={s.star.size * 10}
        style={{ mixBlendMode: 'screen' }}
        pointerEvents="none"
      >
        <title>{starLook(s).name}</title>
      </image>
      {s.bodies.map((b) => {
        const sel = body === b.id;
        if (b.kind === 'asteroides') {
          // cinturón: anillo de puntos
          const n = 70;
          return (
            <g key={b.id} onClick={() => setBody(b.id)} className="cursor-pointer">
              <circle r={b.orbit} fill="none" stroke={sel ? '#fbbf24' : 'rgba(168,162,158,0.25)'} strokeWidth={sel ? 5 : 7} strokeOpacity={sel ? 0.35 : 1} />
              {Array.from({ length: n }, (_, i) => {
                const a = (i / n) * Math.PI * 2 + ((i * 7919) % 13) * 0.02;
                const rr = b.orbit + (((i * 104729) % 9) - 4) * 0.9;
                return <circle key={i} cx={Math.cos(a) * rr} cy={Math.sin(a) * rr * 0.62} r={0.9 + ((i * 31) % 3) * 0.4} fill="#a8a29e" opacity={0.75} />;
              })}
              {(() => {
                // el trozo del cinturón que se explota (o Roca Negra): con su foto
                const aa = (b.angle * Math.PI) / 180;
                const ax = Math.cos(aa) * b.orbit;
                const ay = Math.sin(aa) * b.orbit * 0.62;
                return (
                  <>
                    <PlanetPhoto k="asteroides" id={b.id} x={ax} y={ay} r={9} col="#a8a29e" fallback={null} />
                    <text x={ax} y={ay + 19} fontSize={Math.max(6, maxR / 34)} textAnchor="middle" fill={sel ? '#fde68a' : '#94a3b8'} style={{ pointerEvents: 'none' }}>
                      {b.name}
                    </text>
                  </>
                );
              })()}
            </g>
          );
        }
        const a = (b.angle * Math.PI) / 180;
        const x = Math.cos(a) * b.orbit;
        const y = Math.sin(a) * b.orbit * 0.62;
        const col = b.kind === 'anomalia' ? PHENOMENA[b.phenomenon!].color : b.kind === 'estacion' ? '#94a3b8' : PLANET_TYPES[b.type!].color;
        // con foto, los planetas se dibujan algo más grandes para que se vean (los gigantes, menos: ya lo son)
        const vr = b.kind === 'planeta' || b.kind === 'gigante' ? b.size * (b.kind === 'gigante' ? 1.3 : 1.7) : b.size;
        return (
          <g key={b.id} onClick={() => setBody(b.id)} className="cursor-pointer">
            <ellipse rx={b.orbit} ry={b.orbit * 0.62} fill="none" stroke="rgba(173,139,139,0.14)" strokeWidth={0.8} />
            {b.kind === 'anomalia' ? (
              <g>
                <circle cx={x} cy={y} r={b.size * 2.4} fill={col} opacity={0.18}>
                  <animate attributeName="r" values={`${b.size * 1.8};${b.size * 2.8};${b.size * 1.8}`} dur="3s" repeatCount="indefinite" />
                </circle>
                <circle cx={x} cy={y} r={b.size * 0.8} fill={col} />
              </g>
            ) : b.kind === 'estacion' ? (
              <rect x={x - 3} y={y - 3} width={6} height={6} fill={col} transform={`rotate(45 ${x} ${y})`} />
            ) : (
              <>
                <PlanetPhoto k={b.type ?? 'gaseoso'} id={b.id} x={x} y={y} r={vr} col={col} fallback={<circle cx={x} cy={y} r={vr} fill={col} />} />
                {b.kind === 'gigante' && <ellipse cx={x} cy={y} rx={vr * 1.7} ry={vr * 0.45} fill="none" stroke={col} strokeOpacity={0.6} strokeWidth={1.2} />}
                {Array.from({ length: Math.min(4, b.moons) }, (_, i) => (
                  <circle key={i} cx={x + Math.cos(i * 1.7) * (vr + 4)} cy={y + Math.sin(i * 1.7) * (vr + 4)} r={1} fill="#cbd5e1" />
                ))}
              </>
            )}
            {sel && <circle cx={x} cy={y} r={vr + 5} fill="none" stroke="#fbbf24" strokeWidth={1.2} />}
            <text x={x} y={y + vr + 10} fontSize={Math.max(6, maxR / 34)} textAnchor="middle" fill={sel ? '#fde68a' : '#94a3b8'} style={{ pointerEvents: 'none' }}>
              {b.name}
            </text>
          </g>
        );
      })}
      {/* flotas en órbita: las tuyas (pulsables) y las patrullas visibles */}
      {[
        ...fl(g)
          .fleets.filter((f) => f.at === s.id && !f.prog)
          .map((f) => ({ id: f.id, name: `${f.name} ×${shipCount(f)}`, col: KIND_INFO[fleetKind(f)].color, mine: true, cls: flagship(f) as string })),
        ...(visibleSet(g).has(s.id)
          ? fl(g)
              .patrols.filter((p) => p.at === s.id)
              .map((p) => ({ id: p.id, name: `${PATROL_NAME[p.fac]} · ${p.str}`, col: PATROL_COLOR[p.fac], mine: false, cls: `nave_${p.fac}` }))
          : []),
        ...allyFleetsAt(g, s.id).map((f) => ({ id: f.id, name: `${ALLY_KIND[f.kind].sign} ${ALLY_KIND[f.kind].name} ×${f.n}`, col: '#f97316', mine: false, cls: 'nave_llama' })),
      ].map((f, i) => {
        const fs = Math.max(6, maxR / 34);
        const x = -maxR * 1.38;
        const y = -maxR * 0.72 + i * fs * 4.6;
        return (
          <g key={f.id} onClick={(e) => f.mine && onFleet(f.id, e.ctrlKey || e.metaKey)} className={f.mine ? 'cursor-pointer' : ''}>
            <g transform={`translate(${x} ${y})`}>
              <ShipBadge
                cls={f.cls}
                id={`o${f.id}`}
                r={fs * 2}
                color={f.col}
                stroke={fs / 10}
                fallback={
                  f.mine ? (
                    <path d={`M0 ${-fs * 0.7} L${fs * 0.6} ${fs * 0.5} L${-fs * 0.6} ${fs * 0.5} Z`} fill={f.col} />
                  ) : (
                    <path d={`M0 ${-fs * 0.7} L${fs * 0.7} 0 L0 ${fs * 0.7} L${-fs * 0.7} 0 Z`} fill={f.col} />
                  )
                }
              />
            </g>
            <text x={x + fs * 2.6} y={y + fs * 0.4} fontSize={fs} fill={f.mine ? '#fde68a' : f.col}>
              {f.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const bar = (v: number, col: string) => (
  <span className="ml-1 inline-block h-1.5 w-16 overflow-hidden rounded-full bg-white/10 align-middle">
    <span className="block h-full rounded-full" style={{ width: `${v}%`, background: col }} />
  </span>
);

/** 🌱 Pedir una colonia en este planeta: nave colonia en el astillero que antes llegue, y los turnos que tardará. */
function PedirColonia({ g, s, b, setMsg }: { g: GState; s: Sys; b: Body; setMsg: (m: string) => void }) {
  const [, bump] = useState(0);
  const why = requestBlock(g, s.id, b);
  const plan = colonyPlans(g, s.id).find((p) => !p.why);
  const pending = colonyPending(g, s.id);
  return (
    <div className="rounded-lg border border-emerald-700/40 bg-emerald-950/20 p-1.5">
      <button
        disabled={!!why}
        onClick={() => {
          const r = requestColony(s.id, b.id);
          sfx.click(r.ok ? 'build' : 'deny');
          setMsg(r.text);
          bump((x) => x + 1);
        }}
        className="w-full rounded border border-emerald-500/50 bg-emerald-900/30 px-2 py-1 text-[12px] font-bold text-emerald-100 hover:bg-emerald-800/50 disabled:opacity-40"
      >
        🌱 {pending ? L('Colonos en camino', 'Settlers on their way') : L('Pedir colonia aquí', 'Request a colony here')}
        {!why && plan && (
          <div className="text-[10px] font-normal text-emerald-200/80">
            {L(
              `Nave colonia en ${galaxy(g).byId[plan.yard].name} (${bagText(shipCost('colonia', g, plan.yard))}): ${plan.build} en grada + ${plan.travel} de viaje ≈ ${plan.total} turnos`,
              `Colony ship at ${galaxy(g).byId[plan.yard].name} (${bagText(shipCost('colonia', g, plan.yard))}): ${plan.build} building + ${plan.travel} travel ≈ ${plan.total} turns`,
            )}
          </div>
        )}
        {why && !pending && <div className="text-[10px] font-normal text-slate-400">{why}</div>}
      </button>
    </div>
  );
}

function BodyCard({ g, s, b }: { g: GState; s: Sys; b: Body }) {
  const [msg, setMsg] = useState('');
  useEffect(() => setMsg(''), [b.id]);
  const mine = worksHere(g, s.id); // tus sectores y los sistemas libres con atalaya
  const have = instOf(g, s.id, b.id);
  return (
    <div className="space-y-1 rounded-lg border border-white/10 bg-black/30 p-2 text-[12px]">
      <div className="flex items-center gap-2">
        <Foto
          dir="planetas"
          k={b.kind === 'planeta' || b.kind === 'gigante' ? (b.type ?? 'gaseoso') : b.kind === 'estacion' ? 'estacion_cuerpo' : b.kind}
          sign={<span className="text-[22px]">{b.kind === 'anomalia' ? '🌀' : b.kind === 'asteroides' ? '🪨' : b.kind === 'estacion' ? '🛰' : b.kind === 'gigante' ? '🪐' : '🌍'}</span>}
          name={b.name}
          className="h-14 w-14"
          round
        />
        <div className="min-w-0">
          <div className="font-bold text-amber-200">{b.name}</div>
          <div className="text-slate-400">
            {b.kind === 'anomalia'
              ? L('Fenómeno de la disformidad', 'Warp phenomenon')
              : b.kind === 'asteroides'
                ? L('Cinturón de asteroides', 'Asteroid belt')
                : b.kind === 'estacion'
                  ? L('Estación abandonada', 'Abandoned station')
                  : `${PLANET_TYPES[b.type!].name}${b.moons ? ` · ${b.moons} ${L(`luna${b.moons > 1 ? 's' : ''}`, `moon${b.moons > 1 ? 's' : ''}`)}` : ''}`}
            {b.kind === 'planeta' && isSurveyed(g, s.id) && (habitable(b) ? <span className="text-emerald-300"> · {L('habitable', 'habitable')}</span> : <span className="text-amber-300"> · {L('inhóspito', 'inhospitable')}</span>)}
          </div>
        </div>
      </div>
      {b.kind === 'anomalia' ? (
        <div className="text-fuchsia-200">{PHENOMENA[b.phenomenon!].text}</div>
      ) : !isSurveyed(g, s.id) ? (
        <div className="text-slate-400">
          {L(
            '❔ Sin prospectar: manda una sonda o una nave científica para conocer sus recursos, si hay anomalías disformes y qué se puede construir.',
            '❔ Unsurveyed: send a probe or science ship to reveal its resources, warp anomalies, and buildable sites.',
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-3">
          <div>⛏ {L('Minerales', 'Minerals')}{bar(b.minerals, '#a8a29e')}</div>
          <div>💧 {L('Agua', 'Water')}{bar(b.water, '#38bdf8')}</div>
          <div>🪙 {L('Oro', 'Gold')}{bar(b.gold, '#facc15')}</div>
          <div>💎 {L('Diamantes', 'Diamonds')}{bar(b.diamonds, '#67e8f9')}</div>
          {b.kind === 'planeta' && <div>🌱 {L('Habitable', 'Habit.')}{bar(b.habit, '#84cc16')}</div>}
          {b.pop > 0 && <div>👥 {b.pop >= 1000 ? L(`${(b.pop / 1000).toFixed(1)} mil millones`, `${(b.pop / 1000).toFixed(1)} billion`) : L(`${b.pop} millones`, `${b.pop} million`)}</div>}
        </div>
      )}
      {warpSpot(g, s.id, b) && (
        <div className="text-fuchsia-300">
          {L('🔮 Anomalía disforme detectada: se puede levantar un centro de investigación disforme.', '🔮 Warp anomaly detected: a warp research center can be built here.')}
        </div>
      )}
      {isSurveyed(g, s.id) && inhospito(b) && (
        <div className="text-[11px] text-slate-400">
          {L(
            'Inhóspito: no se puede colonizar. Solo estaciones mineras, prospección y logística, con una nave de construcción en órbita.',
            'Inhospitable: cannot be colonized. Only mining stations, survey, and logistics, with a construction ship in orbit.',
          )}
        </div>
      )}
      {b.kind === 'planeta' && habitable(b) && colonyOpen(g, s.id) && isSurveyed(g, s.id) && <PedirColonia g={g} s={s} b={b} setMsg={setMsg} />}
      {mine && <SlotGrid g={g} s={s} b={b} have={have} setMsg={setMsg} />}
      {msg && <div className="text-[11px] text-emerald-200">{msg}</div>}
    </div>
  );
}

/** Los huecos del cuerpo: edificios con su nivel, obras en marcha y huecos vacíos donde elegir qué levantar. */
function SlotGrid({ g, s, b, have, setMsg }: { g: GState; s: Sys; b: Body; have: { k: InstKind; lvl: number }[]; setMsg: (m: string) => void }) {
  const [pick, setPick] = useState(false);
  const slots = slotsOf(b, g, s.id);
  const jobs = jobsAt(g, s.id, b.id);
  const fresh = jobs.filter((j) => j.slot === undefined);
  const free = Math.max(0, slots - have.length - fresh.length);
  const builders = buildersAt(g, s.id);
  const opts = instOptions(g, s.id, b).filter((k) => ownerOf(g, s.id) === 'anarquia' || WATCH_KINDS.includes(k));
  const own = hasOwnInfra(g, s.id, b.id);
  const order = (k: InstKind, slot?: number) => {
    const r = build(s.id, b.id, k, slot);
    const ok = !r || r.startsWith('Encargado') || r.startsWith('Ordered');
    sfx.click(ok ? 'build' : 'deny');
    const nu = queueOf(g).at(-1);
    // 📦 sin materiales: qué falta, quién lo trae y cuándo (o que no hay convoy)
    if (ok && nu?.wait && nu.sys === s.id && nu.body === b.id)
      return (setMsg(L(`📦 Encargado: ${INST[k].name}, en espera de materiales. ${supplyText(g, s.id, waitingAt(g, s.id))}`, `📦 Ordered: ${INST[k].name}, awaiting materials. ${supplyText(g, s.id, waitingAt(g, s.id))}`)), setPick(false));
    setMsg(r ?? L(`⚒ Encargado: ${INST[k].name}. Mira la cola de obras arriba (⚒).`, `⚒ Ordered: ${INST[k].name}. Check the construction queue above (⚒).`));
    if (ok) setPick(false);
  };
  return (
    <div className="space-y-1 border-t border-white/10 pt-1">
      <div className="flex items-center text-[11px] text-slate-400">
        {L('Huecos', 'Slots')} {have.length + fresh.length}/{slots}
        {jobs.length > 1 && (
          <span className="ml-1 text-amber-300" title={L('Cada planeta levanta un solo edificio a la vez', 'Each planet builds one structure at a time')}>
            {L(`· 1 obra a la vez (${jobs.length - 1} en cola)`, `· 1 build at a time (${jobs.length - 1} queued)`)}
          </span>
        )}
        {own ? (
          <span className="ml-auto text-emerald-300" title={L('Los mundos con colonia construyen con su propia infraestructura', 'Colonized worlds build using their own infrastructure')}>
            {L('🏙 infraestructura propia: no necesita nave', '🏙 own infrastructure: no ship needed')}
          </span>
        ) : (
          <span className={`ml-auto ${builders ? 'text-emerald-300' : 'text-amber-300'}`}>
            🏗{' '}
            {builders
              ? L(`${builders} nave${builders > 1 ? 's' : ''} de construcción en órbita`, `${builders} construction ship${builders > 1 ? 's' : ''} in orbit`)
              : L('sin nave de construcción en órbita: las obras no avanzan', 'no construction ship in orbit: builds will wait')}
          </span>
        )}
      </div>
      <div className="grid grid-cols-4 gap-1">
        {have.map((i, idx) => {
          const job = jobs.find((j) => j.slot === idx);
          const why = buildBlock(g, s.id, b, i.k, idx, true); // sin materiales también se encarga (espera a que lleguen)
          const lack = !why && !!buildBlock(g, s.id, b, i.k, idx);
          const d = INST[i.k];
          const prod = i.k === 'laboratorio' || d.research ? `+${(d.research ?? 2) * i.lvl} 🔮` : d.moral ? `+${d.moral * i.lvl} ${L('moral', 'morale')}` : resText(d.out(b, i.lvl));
          return (
            <div key={idx} className="group relative rounded border border-emerald-700/50 bg-emerald-950/40 p-1 text-center" title={`${d.name} · ${L('nivel', 'level')} ${i.lvl}/${maxLvl(i.k)}\n${d.text}\n${prod}\n✊ ${L('La gestiona su asamblea de trabajadores: no es de nadie, es de todos.', 'Run by its workers’ assembly: owned by no one, shared by all.')}`}>
              <Foto dir="edificios" k={i.k} sign={<span className="text-[16px]">{d.sign}</span>} name={d.name} className="mx-auto h-9 w-full" />
              <div className="truncate text-[9px] text-emerald-100">{d.name}</div>
              <div className="text-[9px] text-slate-400">{L('nv', 'lv')} {i.lvl}</div>
              {job ? (
                <div className="text-[9px] text-amber-300">{job.wait ? <span className="text-sky-300">{L('📦 sin materiales', '📦 no materials')}</span> : jobWaiting(g, job) ? `🕒 ${L('en cola', 'queued')} #${jobPlace(g, job)}` : jobStalled(g, job) ? <span className="text-red-300">{L('⏸ sin nave', '⏸ no ship')}</span> : `⏳ ${job.left}t`}</div>
              ) : i.lvl < maxLvl(i.k) ? (
                <>
                  <button
                    disabled={!!why}
                    title={
                      why ??
                      L(`Mejorar a nivel ${i.lvl + 1}: ${bagText(levelCost(d, i.lvl + 1))}`, `Upgrade to level ${i.lvl + 1}: ${bagText(levelCost(d, i.lvl + 1))}`) +
                        (lack ? `\n📦 ${supplyText(g, s.id, levelCost(d, i.lvl + 1))} ${L('Se encarga igual y espera en cola.', 'It is queued anyway and waits.')}` : '')
                    }
                    onClick={() => order(i.k, idx)}
                    className={`mt-0.5 w-full rounded text-[9px] disabled:opacity-30 ${lack ? 'border border-sky-600/50 bg-sky-900/40 text-sky-100 hover:bg-sky-800/60' : 'bg-emerald-800/60 hover:bg-emerald-700'}`}
                  >
                    ⬆ {i.lvl + 1}
                    {lack ? ' 📦' : ''}
                  </button>
                </>
              ) : (
                <div className="text-[9px] text-emerald-400">{L('máx', 'max')}</div>
              )}
              <button
                onClick={() => (demolish(s.id, b.id, idx), setMsg(L('Desmantelado: los trabajadores vuelven.', 'Dismantled: workers return.')))}
                title={L('Desmantelar (recuperas los trabajadores)', 'Dismantle (workers are refunded)')}
                className="absolute right-0.5 top-0 hidden text-[9px] text-slate-500 hover:text-red-300 group-hover:block"
              >
                ✕
              </button>
            </div>
          );
        })}
        {fresh.map((j) => (
          <div key={j.id} className="rounded border border-amber-600/50 bg-amber-950/30 p-1 text-center" title={L(`${INST[j.k].name}: en obras`, `${INST[j.k].name}: under construction`)}>
            <Foto dir="edificios" k={j.k} sign={<span className="text-[16px]">{INST[j.k].sign}</span>} name={INST[j.k].name} className="mx-auto h-9 w-full opacity-60" />
            <div className="truncate text-[9px] text-amber-100">{INST[j.k].name}</div>
            <div className="text-[9px] text-amber-300">{j.wait ? <span className="text-sky-300">{L('📦 sin materiales', '📦 no materials')}</span> : jobWaiting(g, j) ? `🕒 ${L('en cola', 'queued')} #${jobPlace(g, j)}` : jobStalled(g, j) ? <span className="text-red-300">{L('⏸ sin nave', '⏸ no ship')}</span> : `⏳ ${j.left}/${j.total}t`}</div>
          </div>
        ))}
        {Array.from({ length: free }, (_, i) => (
          <button
            key={`f${i}`}
            data-tour={i === 0 ? 'hueco' : undefined}
            onClick={() => setPick(!pick)}
            className={`flex min-h-[54px] items-center justify-center rounded border border-dashed text-[18px] ${pick ? 'border-red-400 bg-red-950/40 text-red-200' : 'border-white/20 text-slate-500 hover:border-red-400/60 hover:text-red-200'}`}
            title={L('Hueco libre: pulsa para elegir qué construir', 'Empty slot: click to choose what to build')}
          >
            ＋
          </button>
        ))}
      </div>
      {pick && (
        <div className="max-h-64 space-y-1 overflow-y-auto rounded border border-red-800/50 bg-black/60 p-1.5">
          <div className="text-[10px] uppercase tracking-wider text-red-300">{L('¿Qué levantas en este hueco?', 'What will you build in this slot?')}</div>
          {(Object.keys(CAT_NAME) as (keyof typeof CAT_NAME)[]).map((cat) => {
            const ks = opts.filter((k) => INST[k].cat === cat);
            if (!ks.length) return null;
            return (
              <div key={cat}>
                <div className="text-[10px] text-slate-500">{CAT_NAME[cat]}</div>
                <div className="flex flex-wrap gap-1">
                  {ks.map((k) => {
                    const why = buildBlock(g, s.id, b, k, undefined, true); // sin materiales también se encarga
                    const lack = !why && !!buildBlock(g, s.id, b, k);
                    const d = INST[k];
                    return (
                      <span key={k} className="flex items-center">
                        <button
                          disabled={!!why}
                          onClick={() => order(k)}
                          title={`${d.text}\n${L('Coste', 'Cost')}: ${bagText(levelCost(d, 1))} · ${fmt(d.labor)} 👥 · ${buildTurns(g, s.id, 1)} ${L('turnos', 'turns')}${why ? `\n✗ ${why}` : ''}${lack ? `\n📦 ${supplyText(g, s.id, levelCost(d, 1))} ${L('Se encarga igual y espera en cola.', 'It is queued anyway and waits.')}` : ''}`}
                          className={`flex items-center gap-1 rounded border py-0.5 pl-0.5 pr-1.5 text-[11px] disabled:opacity-35 ${lack ? 'border-sky-600/50 bg-sky-950/40 text-sky-100 hover:bg-sky-900/60' : 'border-emerald-600/40 bg-emerald-950/40 text-emerald-100 hover:bg-emerald-900/60'}`}
                        >
                          <Foto dir="edificios" k={k} sign={<span className="text-[12px]">{d.sign}</span>} name={d.name} className="h-6 w-6" label={false} /> {d.name}
                          {lack && <span title={L('Faltan materiales: se encarga y espera a que lleguen', 'Missing materials: it is queued until they arrive')}>📦</span>}
                        </button>
                        <Candado k={`inst:${k}`} />
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** La barra perpetua: todos los recursos, lo que entra o falta cada turno, mano de obra, conocimiento, Amenaza y la cola de obras. */
/** Flechas para cambiar la prioridad en una cola. */
function Arrows({ onUp, onDown }: { onUp: () => void; onDown: () => void }) {
  return (
    <span className="flex flex-col text-[9px] leading-none text-slate-400">
      <button onClick={onUp} title={L('Subir prioridad', 'Move up priority')} className="hover:text-amber-200">
        ▲
      </button>
      <button onClick={onDown} title={L('Bajar prioridad', 'Move down priority')} className="hover:text-amber-200">
        ▼
      </button>
    </span>
  );
}

function ResourceBar({ g, onSys }: { g: GState; onSys: (id: string) => void }) {
  const [, bump] = useState(0);
  const [open, setOpen] = useState(false);
  const [openM, setOpenM] = useState(false);
  const mis = pol(g)
    .missions.filter((m) => m.state === 'activa')
    .sort((a, b) => a.until - b.until);
  const dem = [...pol(g).synd].sort((a, b) => a.until - b.until);
  const govs = Object.entries(pol(g).gov).sort((a, b) => Number(a[1].ok) - Number(b[1].ok) || a[1].loyalty - b[1].loyalty);
  const govPend = govs.filter(([, v]) => !v.ok).length; // las agendas pendientes cuentan como misiones abiertas
  const urgent = [...mis, ...dem].some((m) => m.until - g.turn <= 3);
  const left = (until: number) => {
    const n = until - g.turn;
    return (
      <span className={`whitespace-nowrap font-mono text-[11px] ${n <= 3 ? 'text-red-400' : n <= 8 ? 'text-amber-300' : 'text-slate-300'}`}>
        {n <= 0 ? L('último turno', 'final turn') : L(`${n} turno${n > 1 ? 's' : ''}`, `${n} turn${n > 1 ? 's' : ''}`)}
      </span>
    );
  };
  const econ = economy(g);
  const gal = galaxy(g);
  const q = jobsQueue(g);
  const yards = Object.entries(fl(g).yards).flatMap(([sys, y]) => (ownerOf(g, sys) === 'anarquia' ? y.queue.map((b, i) => ({ sys, cls: b.cls, left: b.left, i, wait: i >= y.lvl })) : []));
  const bq = barr(g).queue.map((x, i) => ({ ...x, i, wait: i >= barr(g).lvl }));
  const pop = mineSys(g).reduce((a, s_) => a + s_.bodies.reduce((x, b) => x + (b.pop || 0), 0), 0);
  return (
    <div
      className={`relative ${open || openM ? 'z-[150]' : 'z-[30]'} flex h-8 shrink-0 items-center gap-3 overflow-x-auto border-b border-red-900/40 bg-black/70 px-2 text-[12px]`}
      data-tour="recursos"
    >
      {GRES.map((k) => {
        const net = econ.net[k] ?? 0;
        const stuck = econ.stranded[k] ?? 0;
        return (
          <span
            key={k}
            className="flex shrink-0 items-center gap-1 whitespace-nowrap"
            title={L(
              `${GRES_INFO[k].name}${k === 'oro' ? ' (tesoro común)' : ' en Roca Negra'}: ${fmt(g.res[k] ?? 0)}\nPor turno: ${net >= 0 ? '+' : ''}${fmt(net)}${k === 'oro' && econ.upkeep ? `\n  (producción ${fmt(net + econ.upkeep)} − sueldos y mantenimiento ${fmt(econ.upkeep)}: lo ajusta el presupuesto del Gobierno)` : ''}${stuck ? `\nEn los almacenes de tus otros sectores: ${fmt(stuck)}` : ''}`,
              `${GRES_INFO[k].name}${k === 'oro' ? ' (shared treasury)' : ' at Black Rock'}: ${fmt(g.res[k] ?? 0)}\nPer turn: ${net >= 0 ? '+' : ''}${fmt(net)}${k === 'oro' && econ.upkeep ? `\n  (output ${fmt(net + econ.upkeep)} − salaries & upkeep ${fmt(econ.upkeep)}: adjusted by Government budget)` : ''}${stuck ? `\nIn your other sectors' stockpiles: ${fmt(stuck)}` : ''}`,
            )}
          >
            <Foto dir="recursos" k={k} sign={<span>{GRES_INFO[k].sign}</span>} name={GRES_INFO[k].name} className="h-4 w-4" icon />
            <b className="font-mono" style={{ color: GRES_INFO[k].color }}>
              {fmt(g.res[k] ?? 0)}
            </b>
            {net !== 0 && <span className={`font-mono text-[10px] ${net > 0 ? 'text-emerald-400' : 'text-red-400'}`}>{net > 0 ? `+${fmt(net)}` : fmt(net)}</span>}
            {stuck > 0 && <span className="text-[10px] text-amber-400">⚓</span>}
          </span>
        );
      })}
      <span
        className="shrink-0 whitespace-nowrap"
        title={L(
          `Mano de obra libre ${fmt(econ.laborFree)} · trabajando ${fmt(econ.laborUsed)} · +${fmt(econ.workers)} por turno\nPoblación de tus mundos: ${pop} millones`,
          `Free labor ${fmt(econ.laborFree)} · working ${fmt(econ.laborUsed)} · +${fmt(econ.workers)} per turn\nPopulation of your worlds: ${pop} million`,
        )}
      >
        👥 <b className="font-mono text-slate-100">{fmt(econ.laborFree)}</b> <span className="text-[10px] text-emerald-400">+{fmt(econ.workers)}</span>
      </span>
      <span
        className="shrink-0 whitespace-nowrap"
        title={L(
          `Respeto al Rey: más respeto, más producción de tus gobernadores. Gasto en oro por turno: ${fmt(pol(g).upkeep?.total ?? 0)}`,
          `King's Respect: higher respect boosts your governors' output. Gold spent per turn: ${fmt(pol(g).upkeep?.total ?? 0)}`,
        )}
      >
        👑 <b className={`font-mono ${pol(g).respect >= 60 ? 'text-emerald-300' : pol(g).respect < 30 ? 'text-red-400' : 'text-amber-200'}`}>{pol(g).respect}</b>
      </span>
      <span className="shrink-0 whitespace-nowrap" title={L('Amenaza: cuánto te busca el Imperio', 'Threat: how actively the Imperium hunts you')}>
        🚨 <b className="font-mono text-red-300">{g.threat}</b>
      </span>
      <button
        onClick={() => (setOpenM(!openM), setOpen(false))}
        data-tour="misiones-bar"
        title={L('Misiones del gremio, agendas de los gobernadores (lealtad de cada sector) y exigencias de los sindicatos', 'Guild missions, governor agendas (each sector’s loyalty), and syndicate demands')}
        className={`ml-auto shrink-0 whitespace-nowrap rounded px-2 py-0.5 font-bold ${urgent ? 'text-red-300 hover:bg-red-950/50' : mis.length + dem.length ? 'text-amber-200 hover:bg-amber-950/50' : 'text-slate-500 hover:bg-white/5'}`}
      >
        📜 {L('Misiones', 'Missions')} {mis.length + dem.length + govPend} ▾
      </button>
      {openM &&
        createPortal(
          <div className="fixed right-2 top-[84px] z-[260] max-h-[60vh] w-[min(440px,95vw)] overflow-y-auto rounded-lg border border-amber-700/50 bg-[#0D0607] p-2 shadow-2xl">
            <div className="mb-1 flex items-center font-display text-[13px] font-bold uppercase tracking-wider text-amber-300">
              📜 {L('Misiones activas', 'Active missions')}
              <button onClick={() => setOpenM(false)} className="ml-auto text-slate-500 hover:text-white">
                ✕
              </button>
            </div>
            {!mis.length && <div className="text-[12px] text-slate-400">{L('Ninguna misión del gremio en marcha.', 'No guild missions active.')}</div>}
            {mis.map((m) => (
              <div key={m.id} className="mb-1 rounded border border-white/10 bg-white/[0.03] px-2 py-1 text-[12px]">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => galaxy(g).byId[m.target] && (onSys(m.target), setOpenM(false))}
                    className={`flex-1 text-left font-bold text-amber-100 ${galaxy(g).byId[m.target] ? 'hover:underline' : 'cursor-default'}`}
                  >
                    {m.title}
                  </button>
                  {left(m.until)}
                </div>
                <div className="text-[11px] text-slate-400">{m.text}</div>
                <div className="text-[11px] text-slate-500">
                  {m.guild} · {L('recompensa', 'reward')}: <span className="text-emerald-300">{bagText(m.reward)}</span>
                </div>
              </div>
            ))}
            {govs.length > 0 && (
              <div className="mb-1 mt-2 font-display text-[12px] font-bold uppercase tracking-wider text-sky-300">
                🏛 {L('Agendas de los gobernadores', 'Governor agendas')}{' '}
                <span className="normal-case text-slate-500">
                  ({govs.filter(([, v]) => v.ok).length}/{govs.length} {L('cumplidas', 'met')})
                </span>
              </div>
            )}
            {govs.map(([sys, gv]) => (
              <div key={sys} className={`mb-1 rounded border px-2 py-1 text-[12px] ${gv.ok ? 'border-emerald-800/50 bg-emerald-950/20' : 'border-amber-800/50 bg-amber-950/20'}`}>
                <div className="flex items-center gap-2">
                  <button onClick={() => (onSys(sys), setOpenM(false))} className="flex-1 text-left font-bold text-sky-100 hover:underline">
                    {AGENDA[gv.agenda].sign} {AGENDA[gv.agenda].name} <span className="font-normal text-slate-400">· {galaxy(g).byId[sys].name}</span>
                  </button>
                  <span className={`whitespace-nowrap font-mono text-[11px] ${gv.rebel !== undefined ? 'text-red-300' : gv.ok ? 'text-emerald-300' : 'text-amber-300'}`}>
                    {gv.rebel !== undefined ? L('🔥 rebelión', '🔥 rebellion') : gv.ok ? L('✓ cumplida', '✓ met') : L('✗ pendiente', '✗ pending')}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">{AGENDA[gv.agenda].text}</div>
                <div className="text-[11px] text-slate-500">
                  {gv.name} · {L('lealtad', 'loyalty')} <b className={gv.loyalty >= 55 ? 'text-emerald-300' : gv.loyalty < 20 ? 'text-red-400' : 'text-amber-200'}>{gv.loyalty}</b>{' '}
                  {gv.ok ? L('▲ sube cada turno', '▲ rises each turn') : L('▼ baja cada turno', '▼ falls each turn')}
                </div>
              </div>
            ))}
            {dem.length > 0 && <div className="mb-1 mt-2 font-display text-[12px] font-bold uppercase tracking-wider text-red-300">⛓ {L('Exigencias de los sindicatos', 'Syndicate demands')}</div>}
            {dem.map((d) => (
              <div key={d.id} className="mb-1 flex items-center gap-2 rounded border border-red-900/40 bg-red-950/20 px-2 py-1 text-[12px]">
                <span className="flex-1">
                  <b className="text-red-200">{d.synd}</b> <span className="text-slate-300">{d.text}</span>
                </span>
                {left(d.until)}
              </div>
            ))}
            <div className="mt-1 text-[10px] text-slate-500">{L('Más detalles en ⚖ Gobierno → Misiones y Sindicatos.', 'More details in ⚖ Government → Missions & Syndicates.')}</div>
          </div>,
          document.body,
        )}
      <button
        onClick={() => (setOpen(!open), setOpenM(false))}
        data-tour="cola"
        className={`shrink-0 whitespace-nowrap rounded px-2 py-0.5 font-bold ${q.length + yards.length ? 'text-amber-200 hover:bg-amber-950/50' : 'text-slate-500 hover:bg-white/5'}`}
      >
        ⚒ {L('Obras', 'Builds')} {q.length + yards.length + bq.length} ▾
      </button>
      {open &&
        createPortal(
          <div data-tour="cola-lista" className="fixed right-2 top-[84px] z-[260] max-h-[60vh] w-[min(420px,95vw)] overflow-y-auto rounded-lg border border-amber-700/50 bg-[#0D0607] p-2 shadow-2xl">
            <div className="mb-1 font-display text-[13px] font-bold uppercase tracking-wider text-amber-300">⚒ {L('Cola de construcción', 'Construction queue')}</div>
            {!q.length && !yards.length && (
              <div className="text-[12px] text-slate-400">
                {L('Nada en obras. Pulsa un hueco libre de un planeta tuyo, o encarga una nave en un astillero.', 'Nothing under construction. Click an empty slot on your planet, or order a ship at a shipyard.')}
              </div>
            )}
            {q.map((j) => {
              const b = gal.byId[j.sys].bodies.find((x) => x.id === j.body);
              const n = !jobStalled(g, j);
              const w = jobWaiting(g, j);
              return (
                <div key={j.id} className="mb-1 flex items-center gap-2 rounded border border-white/10 bg-white/[0.03] px-2 py-1 text-[12px]">
                  <span className="text-[15px]">{INST[j.k].sign}</span>
                  <button onClick={() => (onSys(j.sys), setOpen(false))} className="flex-1 text-left hover:underline">
                    {INST[j.k].name}
                    {j.lvl > 1 ? ` ${L('nv', 'lv')} ${j.lvl}` : ''} <span className="text-slate-400">· {b?.name}</span>
                    <div className="h-1 overflow-hidden rounded bg-black/60">
                      <div className="h-full bg-amber-500" style={{ width: `${(100 * (j.total - j.left)) / j.total}%` }} />
                    </div>
                  </button>
                  <span className={`whitespace-nowrap font-mono text-[11px] ${n ? 'text-amber-200' : 'text-red-300'}`}>
                    {j.wait ? L('📦 sin materiales', '📦 no materials') : w ? `🕒 ${L('en cola', 'queued')} #${jobPlace(g, j)}` : n ? L(`${j.left} turno${j.left > 1 ? 's' : ''}`, `${j.left} turn${j.left > 1 ? 's' : ''}`) : L('⏸ sin nave', '⏸ no ship')}
                  </span>
                  {(jobHelpers(g, j.sys).get(j) ?? 0) > 0 && (
                    <span className="text-[11px] text-emerald-300" title={L('Naves de construcción sobrantes que ayudan: +50 % de avance cada una', 'Spare construction ships assisting: +50% progress each')}>
                      🔧+{jobHelpers(g, j.sys).get(j)}
                    </span>
                  )}
                  <Arrows onUp={() => (moveJob(j.id, -1), bump((x) => x + 1))} onDown={() => (moveJob(j.id, 1), bump((x) => x + 1))} />
                  <button onClick={() => cancelJob(j.id)} title={L('Cancelar (recuperas la mitad)', 'Cancel (half refunded)')} className="text-[11px] text-slate-500 hover:text-red-300">
                    ✕
                  </button>
                </div>
              );
            })}
            {yards.map((y) => (
              <div key={`${y.sys}${y.i}`} className="mb-1 flex items-center gap-2 rounded border border-white/10 bg-white/[0.03] px-2 py-1 text-[12px]">
                <span className="text-[15px]">⚓</span>
                <span className="flex-1">
                  {SHIPS[y.cls].name} <span className="text-slate-400">· {L(`astillero de ${gal.byId[y.sys].name}`, `${gal.byId[y.sys].name} shipyard`)}</span>
                </span>
                <span className="font-mono text-[11px] text-amber-200">
                  {y.wait ? L('🕒 esperando grada', '🕒 awaiting slipway') : L(`${y.left} turno${y.left > 1 ? 's' : ''}`, `${y.left} turn${y.left > 1 ? 's' : ''}`)}
                </span>
                <Arrows onUp={() => (moveYard(y.sys, y.i, -1), bump((x) => x + 1))} onDown={() => (moveYard(y.sys, y.i, 1), bump((x) => x + 1))} />
              </div>
            ))}
            {bq.map((x) => (
              <div key={`b${x.i}`} className="mb-1 flex items-center gap-2 rounded border border-white/10 bg-white/[0.03] px-2 py-1 text-[12px]">
                <span className="text-[15px]">🏰</span>
                <span className="flex-1">
                  {x.kind === 'escuadra' ? L('Escuadra', 'Squad') : (gu(g).legions.find((l) => l.id === x.id)?.name ?? L('Legión', 'Legion'))}{' '}
                  <span className="text-slate-400">· {L('cuarteles de Roca Negra', 'Black Rock barracks')}</span>
                </span>
                <span className="font-mono text-[11px] text-amber-200">{x.wait ? L('🕒 en cola', '🕒 queued') : L(`${x.left} turno${x.left > 1 ? 's' : ''}`, `${x.left} turn${x.left > 1 ? 's' : ''}`)}</span>
                <Arrows onUp={() => (moveBarr(x.i, -1), bump((n) => n + 1))} onDown={() => (moveBarr(x.i, 1), bump((n) => n + 1))} />
              </div>
            ))}
            <div className="mt-1 text-[11px] text-slate-500">
              {L(
                'Cada planeta levanta un edificio a la vez (el resto espera en cola). Sin colonia, hace falta una nave de construcción en órbita (una obra por nave); las naves que sobren ayudan en las obras del sistema (+50 % cada una, hasta 2 por obra). Con ▲▼ cambias las prioridades. Cada astillero bota una nave por nivel a la vez, y los cuarteles forman una unidad por nivel.',
                'Each planet builds one structure at a time (others wait in queue). Without a colony, a construction ship is needed in orbit (one build per ship); extra ships assist system builds (+50% each, up to 2 per build). Use ▲▼ to change priorities. Each shipyard launches one ship per level at a time, and barracks train one unit per level.',
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

/** Escuadras de Roca Negra como cartas: las listas, las que están en instrucción (en gris, con sus turnos) y la plaza de reclutar. */
function SquadTray({ g, rb, setMsg }: { g: GState; rb: string | null; setMsg: (m: string) => void }) {
  const b = barr(g);
  const troops = fl(g).troops;
  return (
    <UnitTray
      title={L('🪖 Escuadras de Roca Negra', '🪖 Black Rock Squads')}
      right={L(
        `${troops} lista${troops === 1 ? '' : 's'} · cuarteles ${Math.min(b.queue.length, b.lvl)}/${b.lvl}`,
        `${troops} ready · barracks ${Math.min(b.queue.length, b.lvl)}/${b.lvl}`,
      )}
    >
      <SquadCards n={troops} />
      {b.queue.map((q, i) => {
        const l = q.kind === 'legion' && q.id ? legionById(g, q.id) : undefined;
        const wait = i >= b.lvl;
        return (
          <UnitCard
            key={`q${i}`}
            k={l?.entries[0]?.key ?? 'legionaries'}
            name={l ? l.name : L('Escuadra', 'Squad')}
            corner={l ? '⚔' : ROLE_SIGN['Línea']}
            dim
            overlay={wait ? '⏳' : `${q.left}t`}
            bar={wait ? 0 : 1 - q.left / Math.max(1, q.total)}
            barColor="#facc15"
            title={
              wait
                ? L('En cola: espera una plaza libre en los cuarteles', 'Queued: waiting for a free barracks slot')
                : L(`En instrucción: ${q.left === 1 ? 'sale el próximo turno' : `quedan ${q.left} turnos`}`, `Training: ${q.left === 1 ? 'ready next turn' : `${q.left} turns left`}`)
            }
          />
        );
      })}
      <div className="flex w-[62px] shrink-0 flex-col items-center gap-0.5">
        <button
          disabled={!!rb}
          title={rb ?? L(`Reclutar una escuadra: ${bagText(troopCost())} y ${fmt(TROOP_LABOR)} trabajadores · ${SQUAD_TURNS} turno de instrucción`, `Recruit a squad: ${bagText(troopCost())} & ${fmt(TROOP_LABOR)} workers · ${SQUAD_TURNS} turn training`)}
          onClick={() => {
            const r = trainSquad();
            sfx.click(r ? 'deny' : 'build');
            setMsg(r ?? L(`🏰 Escuadra a los cuarteles: sale en ${SQUAD_TURNS} turno.`, `🏰 Squad sent to barracks: ready in ${SQUAD_TURNS} turn.`));
          }}
          className="flex h-[84px] w-[62px] flex-col items-center justify-center rounded-[3px] border-2 border-dashed border-red-700/60 bg-black/40 text-red-300 transition hover:border-red-400 hover:bg-red-950/40 hover:text-red-100 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <span className="text-[26px] leading-none">＋</span>
          <span className="mt-1 text-[9px] font-bold uppercase">{L('Reclutar', 'Recruit')}</span>
        </button>
      </div>
    </UnitTray>
  );
}

/** Cuarteles de Roca Negra: plazas (1 + obras Cuartel), cola y ampliación con la obra Cuartel. */
function BarracksRow({ g, s, setMsg }: { g: GState; s: Sys; setMsg: (m: string) => void }) {
  const b = barr(g);
  const up = obraBlock(g, s.id, 'cuartel');
  const lvl = obras(g).sys[s.id]?.cuartel ?? 0;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px]" data-tour="cuarteles">
      <span title={L('Cada nivel de la obra Cuartel, en cualquier sector tuyo, da una plaza más de instrucción', 'Each Barracks level, in any of your sectors, adds one more training slot')}>
        🏰 {L('Cuarteles:', 'Barracks:')} {b.lvl} {L(`plaza${b.lvl > 1 ? 's' : ''} de instrucción`, `training slot${b.lvl > 1 ? 's' : ''}`)} · {L('cola', 'queue')} {b.queue.length}/{barrQueueMax(b.lvl)}
      </span>
      {lvl < OBRAS.cuartel.max && (
        <button
          disabled={!!up}
          title={up ?? OBRAS.cuartel.text}
          onClick={() => (sfx.click('build'), setMsg(buildObra(s.id, 'cuartel') ?? L('⛺ Cuartel ampliado: una plaza más de instrucción.', '⛺ Barracks upgraded: one more training slot.')))}
          className="ml-auto rounded border border-red-500/40 px-1.5 text-red-100 hover:bg-red-900/50 disabled:opacity-35"
        >
          ⛺ {lvl ? L('ampliar', 'upgrade') : L('levantar', 'build')} {L('Cuartel', 'Barracks')} ({bagText(obraCost(g, s.id, 'cuartel'))})
        </button>
      )}
    </div>
  );
}

/** Cómo embarcar, paso a paso, en la ficha de Roca Negra. */
function EmbarkGuide({ g, sys, onFleet, setMsg }: { g: GState; sys: string; onFleet: (id: string, add?: boolean) => void; setMsg: (m: string) => void }) {
  const here = fl(g).fleets.filter((f) => f.at === sys && !f.prog && troopCap(f) > 0);
  const troops = fl(g).troops;
  return (
    <div className="rounded border border-sky-700/40 bg-sky-950/20 p-1.5 text-[11px]" data-tour="embarque">
      <div className="font-bold text-sky-200">🪖 {L('Embarcar tropas', 'Embark troops')}</div>
      <ol className="ml-4 list-decimal text-slate-300">
        <li className={troops ? 'text-emerald-300' : ''}>{L(`Recluta escuadras aquí (${troops} esperando).`, `Recruit squads here (${troops} waiting).`)}</li>
        <li className={here.length ? 'text-emerald-300' : ''}>
          {L('Ten aquí una flota con bodega de tropas: lanzadera de asalto (astillero nv 1) o barcaza (nv 2).', 'Keep a troop-carrying fleet here: assault lander (shipyard lv 1) or barge (lv 2).')}
        </li>
        <li>{L('Pulsa «Embarcar» y envía la flota a un sistema enemigo; limpia su órbita y lanza el asalto.', 'Click “Embark” and send the fleet to an enemy system; clear its orbit and launch the assault.')}</li>
      </ol>
      {here.length ? (
        <div className="mt-1 flex flex-wrap gap-1">
          {here.map((f) => (
            <button
              key={f.id}
              disabled={!troops || f.troops >= troopCap(f)}
              onClick={() => {
                const r = embark(f.id, true);
                setMsg(r ?? L(`🪖 Escuadras a bordo de ${f.name}.`, `🪖 Squads aboard ${f.name}.`));
                if (!r) onFleet(f.id);
              }}
              className="rounded border border-sky-500/60 bg-sky-900/40 px-2 py-0.5 font-bold text-sky-100 hover:bg-sky-800/60 disabled:opacity-35"
            >
              {L('Embarcar en', 'Embark on')} {f.name} ({f.troops}/{troopCap(f)})
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-1 text-amber-300">{L('No hay ninguna flota de transporte aquí. Encarga una lanzadera de asalto en el astillero.', 'No transport fleet here. Order an assault lander at the shipyard.')}</div>
      )}
    </div>
  );
}

/** Gobernador rival de un sistema que ves (fase D3). */
function RivalGovBox({ g, s }: { g: GState; s: Sys }) {
  const gv = rivalGov(g, s.id);
  if (!gv) return null;
  const push = loyaltyPush(g, gv.fac, s.id);
  const loy = Math.round(gv.loyalty);
  return (
    <div className="space-y-0.5 rounded border border-white/10 p-1.5 text-[12px]">
      <div>
        🏛 {L('Gobernador:', 'Governor:')} <b>{gv.name}</b> · {L('lealtad a', 'loyalty to')} {LEADER[gv.fac].name}: <b className={loy < 20 ? 'text-red-400' : loy < 35 ? 'text-amber-300' : 'text-slate-200'}>{loy}</b>
      </div>
      {gv.rebel !== undefined && (
        <div className="text-red-300">
          {L(
            `🔥 Sublevado: se independizará en ${Math.max(0, RIVAL_REBEL_MAX - (g.turn - gv.rebel))} turnos si nadie lo aplaca.`,
            `🔥 In rebellion: will break away in ${Math.max(0, RIVAL_REBEL_MAX - (g.turn - gv.rebel))} turns if unchecked.`,
          )}
        </div>
      )}
      <div className="text-[11px] text-slate-400">
        {L('Ley:', 'Law:')} «{LAW_NAME[gv.fac][rgov(g)[gv.fac].law]}» · {push.why.join(' · ') || L('sin presiones', 'no pressures')}
      </div>
    </div>
  );
}

function SystemPanel({
  g,
  s,
  body,
  setBody,
  onLane,
  onFleet,
  multi = [],
}: {
  g: GState;
  s: Sys;
  body: string | null;
  setBody: (id: string) => void;
  onLane: (l: Lane) => void;
  onFleet: (id: string, add?: boolean) => void;
  multi?: string[];
}) {
  const gal = galaxy(g);
  const vis = visibleSet(g);
  const known = isExplored(g, s.id);
  const live = vis.has(s.id);
  const own = live ? ownerOf(g, s.id) : (g.known[s.id] ?? 'libre');
  const [msg, setMsg] = useState('');
  useEffect(() => setMsg(''), [s.id]);
  const pb = probeBlock(g, s.id);
  const b = s.bodies.find((x) => x.id === body);
  return (
    <div className="space-y-2">
      <div>
        <div className="font-display text-lg font-bold uppercase" style={{ color: known ? FAC_COLOR[own] : '#94a3b8' }}>
          {known ? s.name : L('Sistema sin explorar', 'Unexplored system')}
        </div>
        {known && (
          <div className="text-[12px] text-slate-400">
            {starLook(s).name} · {FAC_NAME[own]}
            {s.capital ? ` · ${L('capital', 'capital')}` : ''}
            {!live ? ` · ${L('(último dato conocido)', '(last known data)')}` : ''}
          </div>
        )}
      </div>
      {!known ? (
        <div className="text-[12px] text-slate-400">{L('Una estrella lejana. Nadie sabe qué orbita a su alrededor ni quién manda allí.', 'A distant star. Nobody knows what orbits it or who rules there.')}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-x-3 text-[12px]">
            {isSurveyed(g, s.id) ? (
              <>
                <div>⛏ {L('Riqueza', 'Wealth')}{bar(s.wealth, '#a8a29e')}</div>
                <div>💧 {L('Agua', 'Water')}{bar(s.water, '#38bdf8')}</div>
              </>
            ) : (
              <div className="col-span-2 text-slate-400" title={L('La riqueza, el agua y la habitabilidad de sus mundos solo se saben tras sondearlo (nave científica o sonda).', 'Wealth, water and habitability are only known after a survey (science ship or probe).')}>
                ⛏ {L('Riqueza', 'Wealth')} ❔ · 💧 {L('Agua', 'Water')} ❔ · 🌱 {L('Habitabilidad', 'Habitability')} ❔ — {L('sin sondear', 'unsurveyed')}
              </div>
            )}
            <div>🪐 {L('Estabilidad', 'Stability')}{bar(s.stability, '#e2e8f0')}</div>
            <div>🌀 {L('Corrupción', 'Corruption')}{bar(s.corruption, '#a855f7')}</div>
          </div>
          {pol(g).gov[s.id] && <GovBox g={g} sys={s.id} />}
          {own === 'anarquia' && <SupplyBox g={g} s={s} />}
          {worksHere(g, s.id) && <SysEconomy g={g} s={s} />}
          {own === 'anarquia' && <SectorPolicies g={g} s={s} />}
          {own === 'anarquia' && <MegaPanel g={g} s={s} />}
          {b && <BodyCard g={g} s={s} b={b} />}
          {live && <FleetsHere g={g} s={s} onFleet={onFleet} multi={multi} />}
          {own === 'anarquia' && <Yard g={g} s={s} onFleet={onFleet} />}
          {own === 'anarquia' && <ObrasPanel g={g} s={s} />}
          {own === 'anarquia' && <GuarnicionBox g={g} s={s} onWar={() => window.dispatchEvent(new Event('aw-guerra'))} />}
          {live && <LogisticaPanel g={g} s={s} />}
          {live && own !== 'anarquia' && (
            <div className="text-[12px]">
              {L('Guarnición:', 'Garrison:')} {'▮'.repeat(garrisonOf(g, s.id)) || L('ninguna', 'none')}
            </div>
          )}
          {live && <RivalGovBox g={g} s={s} />}
          {live &&
            rleg(g)
              .legions.filter((l) => l.at === s.id)
              .map((l) => (
                <div key={l.id} className="text-[12px] text-red-200">
                  🪖 {L('Legión', 'Legion')} {l.name} ({LEADER[l.fac].name}, {L('poder', 'power')} {l.pow}){l.target ? L(` en marcha hacia ${galaxy(g).byId[l.target].name}`, ` marching to ${galaxy(g).byId[l.target].name}`) : L(' acuartelada', ' garrisoned')}
                </div>
              ))}
          {!b && (
            <div className="text-[11px] text-slate-500">
              {L('Pulsa un planeta, cinturón o anomalía en el mapa orbital para ver sus huecos de construcción.', 'Click a planet, belt, or anomaly on the orbital map to view its build slots.')}
            </div>
          )}
          <div className="text-[11px] uppercase tracking-wider text-slate-400">{L('Rutas', 'Lanes')}</div>
          <div className="space-y-0.5">
            {gal.adj[s.id]
              .filter((l) => isExplored(g, other(l, s.id)))
              .map((l) => (
                <button key={l.id} onClick={() => onLane(l)} className="flex w-full items-center gap-2 rounded px-1 text-left text-[12px] hover:bg-white/5">
                  <span className="inline-block h-0.5 w-5" style={{ background: LANE_STYLE[l.kind].color }} />
                  <span className="flex-1">{gal.byId[other(l, s.id)].name}</span>
                  <span className="text-[10px] text-slate-400">
                    {L('alarma', 'alarm')} {l.alarm} · {L('amenaza', 'threat')} {l.danger}
                  </span>
                </button>
              ))}
          </div>
        </>
      )}
      {live && (own === 'libre' || (outpostUpgrade(g, s.id) && s.bodies.some(habitable))) && (
        <button
          disabled={!!colonizeBlock(g, s.id)}
          title={colonizeBlock(g, s.id) ?? ''}
          onClick={() => setMsg(colonize(s.id) ?? L('La expedición colonial planta la bandera negra.', 'The colony expedition plants the black banner.'))}
          className="w-full rounded-lg border border-red-500/50 bg-red-950/40 px-3 py-1.5 text-[12px] font-bold text-red-200 hover:bg-red-900/60 disabled:opacity-40"
        >
          ⚑ {own === 'libre' ? L('Expedición colonial', 'Colony expedition') : L('Colonizar el puesto de avanzada', 'Colonize the outpost')} ({bagText(colonizeCost(g))}, {fmt(colonizeLabor(g))} 👥)
          {colonizeBlock(g, s.id) && <div className="text-[10px] font-normal text-slate-400">{colonizeBlock(g, s.id)}</div>}
        </button>
      )}
      {(() => {
        const p = g.probes.find((x) => x.sys === s.id && x.until > g.turn);
        const sc = lg(g).scan?.[s.id];
        return (
          <>
            {p && (
              <div className="rounded border border-sky-700/40 bg-sky-950/30 px-2 py-1 text-[12px] text-sky-200">
                {!probeHere(g, p)
                  ? L(
                      `⏳ Sonda en camino desde ${gal.byId[p.from ?? s.id]?.name}: llega en ${(p.arrive ?? 0) - g.turn} turno${(p.arrive ?? 0) - g.turn > 1 ? 's' : ''}.`,
                      `⏳ Probe en route from ${gal.byId[p.from ?? s.id]?.name}: arrives in ${(p.arrive ?? 0) - g.turn} turn${(p.arrive ?? 0) - g.turn > 1 ? 's' : ''}.`,
                    )
                  : p.scanned
                    ? L(`📡 Sonda vigilando el sistema y sus vecinos hasta el turno ${p.until}. Sistema sondeado.`, `📡 Probe watching this system and neighbors until turn ${p.until}. System surveyed.`)
                    : L(`📡 Sonda sondeando el sistema: termina en ${Math.max(1, (p.arrive ?? 0) + probeScanTurns() - g.turn)} turno(s).`, `📡 Probe scanning system: finishes in ${Math.max(1, (p.arrive ?? 0) + probeScanTurns() - g.turn)} turn(s).`)}
              </div>
            )}
            {sc !== undefined && (
              <div className="rounded border border-violet-700/40 bg-violet-950/30 px-2 py-1 text-[12px] text-violet-200">
                🔬 {L('Nave científica sondeando:', 'Science ship scanning:')} {sc}/{sciScan(g)}
              </div>
            )}
          </>
        );
      })()}
      {own !== 'anarquia' && (
        <button
          disabled={!!pb}
          title={pb ?? ''}
          onClick={() => setMsg(launchProbe(s.id) ?? L('Sonda lanzada.', 'Probe launched.'))}
          className="w-full rounded-lg border border-sky-500/50 bg-sky-950/40 px-3 py-1.5 text-[12px] font-bold text-sky-200 hover:bg-sky-900/60 disabled:opacity-40"
        >
          📡 {L('Lanzar sonda', 'Launch probe')} ({bagText(probeCost())})
          {(() => {
            const o = probeOrigin(g, s.id);
            return o && !pb ? (
              <div className="text-[10px] font-normal text-sky-300/80">
                {L('desde', 'from')} {gal.byId[o.from].name} ·{' '}
                {probeTravel(o.jumps) ? L(`${probeTravel(o.jumps)} turno${probeTravel(o.jumps) > 1 ? 's' : ''} de viaje`, `${probeTravel(o.jumps)} turn${probeTravel(o.jumps) > 1 ? 's' : ''} travel`) : L('ya está allí', 'already there')} +{' '}
                {probeScanTurns()} {L('de sondeo', 'scan')} · {L('vigila', 'watches')} {probeLife()} {L('turnos', 'turns')}
              </div>
            ) : pb ? (
              <div className="text-[10px] font-normal text-slate-400">{pb}</div>
            ) : null;
          })()}
        </button>
      )}
      {msg && <div className="text-[12px] text-sky-200">{msg}</div>}
    </div>
  );
}

/** 📦 Obras sin materiales en este sistema: qué falta, quién lo trae y en cuántos turnos; sin convoy, asignar un transporte libre. */
function SupplyBox({ g, s }: { g: GState; s: Sys }) {
  const [msg, setMsg] = useState('');
  const [, bump] = useState(0);
  const need = waitingAt(g, s.id);
  if (!Object.keys(need).length && !msg) return null;
  const jobs = queueOf(g).filter((j) => j.sys === s.id && j.wait);
  const p = supplyPlan(g, s.id, need);
  return (
    <div className="space-y-1 rounded-lg border border-sky-700/50 bg-sky-950/25 p-1.5 text-[11px] text-sky-100">
      <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">📦 {L('Obras esperando materiales', 'Builds awaiting materials')}</div>
      {jobs.length > 0 && (
        <div className="text-slate-300">
          {jobs.map((j) => `${INST[j.k].sign} ${INST[j.k].name}${j.lvl > 1 ? ` ${L('nv', 'lv')} ${j.lvl}` : ''}`).join(' · ')}
        </div>
      )}
      {Object.keys(p.miss).length ? (
        <>
          <div>
            {L('Faltan', 'Missing')}: <b>{bagText(p.miss)}</b>
          </div>
          <div className={p.turns === null ? 'text-red-300' : 'text-sky-200'}>
            {p.turns !== null ? L(`⏱ Llega en ~${p.turns} turno${p.turns === 1 ? '' : 's'}: `, `⏱ Arrives in ~${p.turns} turn${p.turns === 1 ? '' : 's'}: `) : '⛔ '}
            {p.how}
          </div>
        </>
      ) : (
        <div className="text-emerald-300">{p.how}</div>
      )}
      {p.warn && <div className="text-amber-300">{p.warn}</div>}
      {p.free.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {p.free.slice(0, 4).map(({ f, turns }) => (
            <button
              key={f.id}
              onClick={() => {
                const err = assignSupply(f.id, s.id);
                sfx.click(err ? 'deny' : 'build');
                setMsg(err ? `⚠ ${err}` : L(`🚚 ${f.name} hace ahora de convoy Roca Negra ⇄ ${s.name}: carga en Roca Negra lo que falta y lo trae.`, `🚚 ${f.name} now runs a convoy Black Rock ⇄ ${s.name}: it loads what is missing and brings it.`));
                bump((x) => x + 1);
              }}
              title={L('Convierte este transporte en convoy entre Roca Negra y este sector (llevará y traerá solo lo que sobra y lo que falta).', 'Turns this transport into a convoy between Black Rock and this sector (it hauls surpluses and shortages automatically).')}
              className="rounded border border-sky-500/60 bg-sky-900/40 px-1.5 py-0.5 text-sky-100 hover:bg-sky-800/60"
            >
              🚚 {L('Asignar', 'Assign')} {f.name} <span className="text-sky-300/80">({galaxy(g).byId[f.at].name}{turns !== null ? ` · ~${turns} t` : ''})</span>
            </button>
          ))}
        </div>
      )}
      {msg && <div className="text-emerald-200">{msg}</div>}
    </div>
  );
}
function SysEconomy({ g, s }: { g: GState; s: Sys }) {
  const [tab, setTab] = useState<'prod' | 'alm'>('prod');
  const o = sysOutput(g, s);
  const f = sysFlow(g, s.id);
  const low = f.rows.filter((r) => r.runway !== null && r.runway <= 5);
  const convoys = fl(g).fleets.filter((x) => x.convoy && (x.convoy.a === s.id || x.convoy.b === s.id));
  const ord = ordersAt(g, s.id);
  const hasOrd = Object.values(ord).some((v) => v);
  const tb = (id: 'prod' | 'alm', label: string) => (
    <button onClick={() => setTab(id)} className={`rounded px-2 py-0.5 ${tab === id ? 'bg-emerald-800/60 text-emerald-100' : 'text-slate-400 hover:text-white'}`}>
      {label}
    </button>
  );
  return (
    <div className="rounded-lg border border-emerald-700/30 bg-emerald-950/20 p-1.5 text-[11px]" data-tour="almacen">
      <div className="mb-1 flex items-center gap-1">
        {tb('prod', L('🏭 Producción', '🏭 Output'))}
        {tb('alm', L(`📦 Almacén del sector${low.length ? ' ⚠' : ''}`, `📦 Sector stockpile${low.length ? ' ⚠' : ''}`))}
      </div>
      {tab === 'prod' ? (
        <>
          <div>
            🏭 {L('Produce:', 'Produces:')} <span className="text-emerald-300">{resText(o.out) || L('nada aún', 'nothing yet')}</span>
            {o.workers > 0 && <span className="text-emerald-300"> · +{fmt(o.workers)} 👥</span>}
          </div>
          {resText(o.eats) && (
            <div>
              🍽 {L('Consume:', 'Consumes:')} <span className="text-orange-300">{resText(o.eats).replace(/\+/g, '−')}</span>
            </div>
          )}
          <div className="text-slate-400">
            {s.id === galaxy(g).home
              ? L('Capital: su almacén es la reserva de la barra de arriba.', 'Capital: its stockpile is the reserve shown in the top bar.')
              : L('Lo producido se queda en el almacén de este sector. El oro va al tesoro común.', 'Output stays in this sector’s stockpile. Gold goes to the shared treasury.')}
          </div>
        </>
      ) : (
        <>
          <div className="mb-0.5 text-slate-400">{L(`Capacidad: ${fmt(f.cap)} por recurso (los silos la amplían)`, `Capacity: ${fmt(f.cap)} per resource (silos expand it)`)}</div>
          <table className="w-full">
            <tbody>
              {f.rows
                .filter((r) => r.have || r.out || r.eats)
                .map((r) => (
                  <tr key={r.k} className={r.runway !== null && r.runway <= 5 ? 'text-red-300' : ''}>
                    <td>
                      {GRES_INFO[r.k].sign} {GRES_INFO[r.k].name}
                    </td>
                    <td className="text-right font-mono">{fmt(r.have)}</td>
                    <td className={`text-right font-mono ${r.net > 0 ? 'text-emerald-400' : r.net < 0 ? 'text-red-400' : 'text-slate-500'}`}>
                      {r.net > 0 ? '+' : ''}
                      {r.net ? fmt(r.net) : '·'}
                    </td>
                    <td className="text-right text-[10px]">{r.runway !== null ? (r.runway ? `${r.runway} t` : L('¡agotado!', 'depleted!')) : r.have >= f.cap ? L('lleno', 'full') : ''}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          {!f.rows.some((r) => r.have || r.out || r.eats) && <div className="text-slate-500">{L('Vacío.', 'Empty.')}</div>}
          <div className="mt-1 text-slate-400">
            {relayLinked(g).includes(s.id)
              ? L(
                  '🛰 Conectado a la red de relés: lo que sobra va solo a Roca Negra y recibe de allí lo que le falta. No necesita convoy; los sectores vecinos sin relé pueden mandar aquí sus convoyes.',
                  '🛰 Linked to relay network: surpluses flow automatically to Black Rock and shortages arrive from there. No convoy needed; neighboring sectors without relays can send convoys here.',
                )
              : convoys.length
                ? L(
                    `🚚 Convoyes: ${convoys.map((x) => x.name).join(', ')}. Llevan solos lo que aquí sobra y traen lo que falta.`,
                    `🚚 Convoys: ${convoys.map((x) => x.name).join(', ')}. They automatically haul surpluses away and deliver what is missing.`,
                  )
                : s.id === galaxy(g).home
                  ? L('Monta convoyes hacia tus otros sectores: llevan y traen solos según lo que necesita cada uno.', 'Set up convoys to your other sectors: they haul surpluses and shortages automatically.')
                  : L(
                      'Sin convoy: este sector solo tiene lo que produce. Monta uno (flota con cargueros → «Convoy») para traerle lo que le falta y llevarte lo que le sobra.',
                      'No convoy: this sector only has what it produces. Set one up (fleet with freighters → “Convoy”) to deliver shortages and haul away surpluses.',
                    )}
          </div>
        </>
      )}
      {hasOrd && (
        <div className="mt-1 flex items-center gap-1 rounded border border-sky-700/40 bg-sky-950/30 px-1.5 py-0.5 text-sky-100">
          <span className="flex-1">
            📦 {L('Pedido para obras:', 'Build request:')} {bagText(ord)}
            {convoys.length ? L(' · los convoyes lo traen', ' · convoys will bring it') : L(' · ⚠ sin convoy que lo traiga', ' · ⚠ no convoy to deliver it')}
          </span>
          <button onClick={() => cancelOrders(s.id)} title={L('Cancelar el pedido', 'Cancel request')} className="text-slate-400 hover:text-red-300">
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

/** Políticas del sector (rama de Gobierno): ranuras, asamblea y derogación. */
function SectorPolicies({ g, s }: { g: GState; s: Sys }) {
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
function FleetMega({ g, f }: { g: GState; f: Fleet }) {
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
function MegaPanel({ g, s }: { g: GState; s: Sys }) {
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

/** Barra de la selección múltiple (Ctrl + clic): forma una flota solo con las elegidas. */
function MultiBar({ g, ids, onDone, onClear }: { g: GState; ids: string[]; onDone: (id?: string) => void; onClear: () => void }) {
  const [msg, setMsg] = useState('');
  const fs = ids.map((id) => fleetById(g, id)).filter((f): f is Fleet => !!f);
  const same = fs.length > 1 && fs.every((f) => !f.prog && f.at === fs[0].at);
  return (
    <div className="absolute bottom-3 left-1/2 z-30 flex max-w-[95%] -translate-x-1/2 flex-wrap items-center gap-2 rounded-lg border border-sky-500/60 bg-[#0D0607]/95 px-3 py-1.5 text-[12px] shadow-2xl">
      <span className="font-bold text-sky-200">
        ⚓ {fs.length} {L(`seleccionada${fs.length === 1 ? '' : 's'}`, 'selected')}:
      </span>
      <span className="truncate text-slate-300">{fs.map((f) => `${f.name} (${shipCount(f)})`).join(' · ')}</span>
      <button
        disabled={!same}
        title={same ? L('Une solo estas flotas (la de mayor rango la encabeza)', 'Merge only these fleets (highest rank leads)') : L('Elige con Ctrl + clic al menos dos flotas paradas en el mismo sistema', 'Ctrl + click at least two stationary fleets in the same system')}
        onClick={() => {
          const head = [...fs].sort((x, y) => SHIP_RANK.indexOf(flagship(x)) - SHIP_RANK.indexOf(flagship(y)) || shipCount(y) - shipCount(x))[0];
          const r = formFrom(ids);
          const ok = !r || r.startsWith('Unidas') || r.startsWith('Merged');
          sfx.click(ok ? 'build' : 'deny');
          if (!ok) return setMsg(r!);
          onDone(head.id);
        }}
        className="rounded border border-sky-500/60 bg-sky-900/40 px-2 py-0.5 font-bold text-sky-100 hover:bg-sky-800/60 disabled:opacity-35"
      >
        {L('Formar flota', 'Form fleet')}
      </button>
      <button onClick={onClear} className="text-slate-400 hover:text-red-300" title={L('Vaciar la selección', 'Clear selection')}>
        ✕
      </button>
      {msg ? <span className="w-full text-[11px] text-amber-300">{msg}</span> : <span className="w-full text-[10px] text-slate-500">{L('Ctrl + clic en más flotas para añadirlas o quitarlas.', 'Ctrl + click more fleets to add or remove them.')}</span>}
    </div>
  );
}

/** El gobernador del sector: su agenda (la misión que sube su lealtad) y cómo va. */
function GovBox({ g, sys }: { g: GState; sys: string }) {
  const [msg, setMsg] = useState('');
  useEffect(() => setMsg(''), [sys]);
  const gv = pol(g).gov[sys];
  const A = AGENDA[gv.agenda];
  return (
    <div data-tour="gobernador" className={`rounded-lg border p-1.5 text-[12px] ${gv.ok ? 'border-emerald-700/40 bg-emerald-950/20' : 'border-amber-700/40 bg-amber-950/20'}`}>
      <div className="flex items-center gap-2">
        <span>🏛</span>
        <b className="text-sky-100">{L('Gobernador', 'Governor')} {gv.name}</b>
        <span className="ml-auto text-[11px]">
          {L('lealtad', 'loyalty')} <b className={gv.loyalty >= 55 ? 'text-emerald-300' : gv.loyalty < 20 ? 'text-red-400' : 'text-amber-200'}>{gv.loyalty}</b>
        </span>
      </div>
      <div className="mt-0.5 h-1 overflow-hidden rounded bg-black/60">
        <div className="h-full" style={{ width: `${gv.loyalty}%`, background: gv.loyalty >= 55 ? '#34d399' : gv.loyalty < 20 ? '#f87171' : '#fbbf24' }} />
      </div>
      <div className="mt-0.5">
        {L('Agenda', 'Agenda')}: {A.sign} <b>{A.name}</b> —{' '}
        <span className={gv.ok ? 'text-emerald-300' : 'text-amber-300'}>
          {gv.ok ? L('✓ cumplida: la lealtad sube cada turno', '✓ fulfilled: loyalty rises each turn') : L('✗ pendiente: la lealtad baja cada turno', '✗ pending: loyalty drops each turn')}
        </span>
      </div>
      {!gv.ok && <div className="text-[11px] text-slate-400">{L('Necesita:', 'Needs:')} {A.text}</div>}
      {gv.rebel !== undefined ? (
        <div className="mt-1 space-y-1 rounded border border-red-600/60 bg-red-950/40 p-1">
          <div className="font-bold text-red-200">
            🔥 {L(
              `En rebelión desde hace ${g.turn - gv.rebel} turno${g.turn - gv.rebel === 1 ? '' : 's'}: produce la mitad y no construye. Se independiza en ${Math.max(0, REBEL_MAX - (g.turn - gv.rebel))} turnos.`,
              `In rebellion for ${g.turn - gv.rebel} turn${g.turn - gv.rebel === 1 ? '' : 's'}: produces half and builds nothing. Breaks free in ${Math.max(0, REBEL_MAX - (g.turn - gv.rebel))} turns.`,
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            <button
              onClick={() => setMsg(calmRebel(sys) ?? L('🪙 Aplacado: +15 de lealtad.', '🪙 Appeased: +15 loyalty.'))}
              disabled={!canPay(g, calmCost(g))}
              title={L('Pagar a la asamblea: +15 de lealtad (si pasa de 20, la rebelión acaba)', 'Pay the assembly: +15 loyalty (if above 20, rebellion ends)')}
              className="rounded border border-amber-500/60 px-2 py-0.5 text-amber-100 hover:bg-amber-900/40 disabled:opacity-35"
            >
              🪙 {L('Aplacar', 'Appease')} ({bagText(calmCost(g))})
            </button>
            <button
              onClick={() => setMsg(crushRebel(sys) ?? L('🪖 Rebelión aplastada: obedecen por miedo (−3 de Respeto).', '🪖 Rebellion crushed: they obey out of fear (−3 Respect).'))}
              disabled={fl(g).troops < 1}
              title={L('Mandar una escuadra de Roca Negra: acaba ya, +10 de lealtad por miedo, −3 de Respeto', 'Send a squad from Black Rock: ends at once, +10 loyalty from fear, −3 Respect')}
              className="rounded border border-red-500/60 px-2 py-0.5 text-red-100 hover:bg-red-900/40 disabled:opacity-35"
            >
              🪖 {L('Reprimir (1 escuadra, −3 Respeto)', 'Crack down (1 squad, −3 Respect)')}
            </button>
          </div>
        </div>
      ) : (
        gv.loyalty < REBEL_AT + 10 && <div className="text-[11px] text-red-300">⚠ {L(`Con lealtad por debajo de ${REBEL_AT}, el sector se subleva.`, `With loyalty below ${REBEL_AT}, the sector rebels.`)}</div>
      )}
      {msg && <div className="text-[11px] text-emerald-200">{msg}</div>}
    </div>
  );
}

function FleetsHere({ g, s, onFleet, multi = [] }: { g: GState; s: Sys; onFleet: (id: string, add?: boolean) => void; multi?: string[] }) {
  const [msg, setMsg] = useState('');
  const here = fl(g).fleets.filter((f) => f.at === s.id && !f.prog);
  const enemies = fl(g).patrols.filter((p) => p.at === s.id);
  const allies = allyFleetsAt(g, s.id);
  if (!here.length && !enemies.length && !allies.length) return null;
  return (
    <div className="space-y-0.5 text-[12px]">
      {here.map((f) => (
        <button
          key={f.id}
          onClick={(e) => onFleet(f.id, e.ctrlKey || e.metaKey)}
          title={L('Clic: abrir la flota · Ctrl + clic: añadirla a la selección para formar flota', 'Click: open fleet · Ctrl + click: add to selection to form fleet')}
          className={`flex w-full items-center gap-1.5 rounded px-1 text-left hover:bg-white/5 ${multi.includes(f.id) ? 'bg-sky-900/40 ring-1 ring-sky-500/60' : ''}`}
        >
          <Foto dir="naves" k={flagship(f)} sign={<span style={{ color: KIND_INFO[fleetKind(f)].color }}>▲</span>} name={SHIPS[flagship(f)].name} className="h-10 w-14" icon />
          <b>
            {(f.ships.constructora ?? 0) > 0 && <span title={L('Lleva naves de construcción', 'Carries construction ships')}>🔧 </span>}
            {f.name}
          </b>
          <span className="truncate text-slate-400">{fleetText(f)}</span>
        </button>
      ))}
      {here.length > 1 && (
        <button
          data-tour="formar-flota"
          onClick={() => (setMsg(formFleet(s.id) ?? L('⚓ Flotas reunidas en una sola.', '⚓ Fleets merged into one.')), sfx.click('build'))}
          className="mt-0.5 rounded border border-sky-500/50 px-2 py-0.5 text-[11px] font-bold text-sky-100 hover:bg-sky-900/40"
          title={L('Reúne todas tus flotas paradas aquí en una sola (la nave de mayor rango la encabeza)', 'Merge all your docked fleets here into one (highest-rank ship leads)')}
        >
          ⚓ {L(`Formar flota con las ${here.length}`, `Form fleet from all ${here.length}`)}
        </button>
      )}
      {msg && <div className="text-[11px] text-sky-200">{msg}</div>}
      {enemies.map((p) => (
        <div key={p.id} className="flex items-center gap-1.5 px-1">
          <span style={{ color: PATROL_COLOR[p.fac] }}>◆</span>
          <span>
            {PATROL_NAME[p.fac]} <span className="text-slate-400">· {L('fuerza', 'strength')} {p.str}</span>
          </span>
        </div>
      ))}
      {allies.map((f) => (
        <div key={f.id} className="flex items-center gap-1.5 px-1" title={ALLY_KIND[f.kind].text}>
          <span className="text-orange-400">{ALLY_KIND[f.kind].sign}</span>
          <span className="text-orange-200">
            {ALLY_KIND[f.kind].name} <span className="text-slate-400">· {llamaName()} · ×{f.n}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Obras militares y monumento de un sistema tuyo (fase H). */
function ObrasPanel({ g, s }: { g: GState; s: Sys }) {
  const [msg, setMsg] = useState('');
  const [pick, setPick] = useState(false);
  useEffect(() => (setMsg(''), setPick(false)), [s.id]);
  const o = obras(g).sys[s.id] ?? {};
  const mb = monumentBlock(g, s.id);
  const covered = (['khorne', 'tzeentch', 'nurgle', 'slaanesh'] as God[]).filter((k) => monumentsAt(g, s.id, k) > 0);
  return (
    <div data-tour="obras" className="space-y-1 rounded-lg border border-red-800/40 bg-red-950/20 p-1.5 text-[12px]">
      <div className="text-[11px] uppercase tracking-wider text-red-300">🏰 {L('Obras', 'Works')}</div>
      {(Object.keys(OBRAS) as Obra[]).map((k) => {
        const lvl = o[k] ?? 0;
        const why = obraBlock(g, s.id, k);
        return (
          <div key={k} className="flex items-center gap-1">
            <span className="flex-1" title={OBRAS[k].text}>
              <Foto dir="edificios" k={k} sign={OBRAS[k].sign} name={OBRAS[k].name} className="mr-1 inline-flex h-6 w-6 align-middle" label={false} />
              {OBRAS[k].name} {lvl ? <span className="text-slate-400">{L('nv', 'lv')} {lvl}</span> : <span className="text-slate-500">{unlocked(g, `obra:${k}`) ? '—' : <Candado k={`obra:${k}`} />}</span>}
            </span>
            {lvl < OBRAS[k].max && (
              <button
                disabled={!!why}
                title={`${OBRAS[k].text}\n${L('Coste:', 'Cost:')} ${bagText(obraCost(g, s.id, k))} · ${fmt(OBRAS[k].labor)} 👥${why ? `\n✗ ${why}` : ''}`}
                onClick={() => setMsg(buildObra(s.id, k) ?? `${OBRAS[k].name} ${L('nv', 'lv')} ${lvl + 1}.`)}
                className="rounded border border-red-500/40 px-1.5 text-[11px] text-red-100 hover:bg-red-900/40 disabled:opacity-35"
              >
                {lvl ? '⬆' : '＋'}
              </button>
            )}
          </div>
        );
      })}
      {o.monumento ? (
        <div style={{ color: MONUMENT[o.monumento].color }}>
          <Foto dir="edificios" k={o.monumento} sign="🗿" name={MONUMENT[o.monumento].name} className="mr-1 inline-flex h-10 w-10 align-middle" /> {MONUMENT[o.monumento].name}{' '}
          <span className="text-[11px] text-slate-400">· {MONUMENT[o.monumento].text}</span>
        </div>
      ) : (
        <div>
          <button
            disabled={!!mb}
            title={`${L('Un monumento a la disformidad: bonus en tu territorio a 2 saltos y +10 de favor de su dios.\nCoste:', 'A Warp monument: bonus across your territory within 2 jumps and +10 favor with its god.\nCost:')} ${bagText(MONUMENT_COST)} · ${fmt(MONUMENT_LABOR)} 👥${mb ? `\n✗ ${mb}` : ''}`}
            onClick={() => setPick(!pick)}
            className="rounded border border-fuchsia-500/40 px-1.5 text-[11px] text-fuchsia-200 hover:bg-fuchsia-900/30 disabled:opacity-35"
          >
            🗿 {L('Alzar un monumento a la disformidad', 'Raise a Warp monument')}
          </button>
          {pick && !mb && (
            <div className="mt-1 grid grid-cols-2 gap-1">
              {(Object.keys(MONUMENT) as God[]).map((k) => (
                <button
                  key={k}
                  onClick={() => (setPick(false), setMsg(buildMonument(s.id, k) ?? `${MONUMENT[k].name} ${L('alzado.', 'raised.')}`))}
                  className="rounded border px-1.5 py-0.5 text-left text-[11px] hover:bg-white/5"
                  style={{ borderColor: MONUMENT[k].color + '88' }}
                >
                  <Foto dir="retratos" k={`${k}_dios`} sign="⛧" name={k} className="mr-1 inline-flex h-7 w-7 align-middle" round label={false} />
                  <b style={{ color: MONUMENT[k].color }}>{MONUMENT[k].name}</b>
                  <div className="text-slate-400">{MONUMENT[k].text}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {covered.length > 0 && <div className="text-[11px] text-slate-400">{L('Bajo la sombra de:', 'Under the shadow of:')} {covered.map((k) => MONUMENT[k].name).join(', ')}</div>}
      {msg && <div className="text-[11px] text-amber-200">{msg}</div>}
    </div>
  );
}

/** Bomba de Vacío Caótico de una flota con fortaleza móvil (fase H). */
function FleetBomb({ g, f }: { g: GState; f: Fleet }) {
  const [msg, setMsg] = useState<string[]>([]);
  useEffect(() => setMsg([]), [f.id]);
  if (!f.ships.fortaleza && !bombsOf(g, f.id)) return null;
  const ab = bombBlock(g, f);
  const db = detonateBlock(g, f);
  const n = bombsOf(g, f.id);
  return (
    <div className="space-y-1 rounded-lg border border-fuchsia-700/50 bg-black/60 p-1.5 text-[12px]">
      <div className="flex items-center gap-2">
        <span className="text-[11px] uppercase tracking-wider text-fuchsia-300">☢ {L('Bomba de Vacío Caótico', 'Chaotic Void Bomb')}</span>
        <span className="ml-auto text-[11px] text-slate-400">{L('a bordo:', 'aboard:')} {n}</span>
      </div>
      <div className="flex flex-wrap gap-1">
        <button
          disabled={!!ab}
          title={`${L('Coste:', 'Cost:')} ${bagText(BOMB_COST)}${ab ? `\n✗ ${ab}` : ''}`}
          onClick={() => setMsg([armBomb(f.id) ?? L('La bomba está armada. Que los dioses tengan piedad… o no.', 'The bomb is armed. May the gods have mercy… or not.')])}
          className="rounded border border-fuchsia-500/50 px-2 py-0.5 text-[11px] text-fuchsia-200 hover:bg-fuchsia-900/40 disabled:opacity-35"
        >
          {L('Forjar bomba', 'Forge bomb')} ({bagText(BOMB_COST)})
        </button>
        {n > 0 && (
          <button
            disabled={!!db}
            title={db ?? L('Arrasa el sistema: sin guarnición, sin defensas, libre y en ruinas. +25 Amenaza (+40 si es capital).', 'Ravages the system: no garrison, no defenses, free and in ruins. +25 Threat (+40 if capital).')}
            onClick={() => confirm(L(`¿Detonar la Bomba de Vacío sobre ${galaxy(g).byId[f.at].name}? No hay vuelta atrás.`, `Detonate the Void Bomb over ${galaxy(g).byId[f.at].name}? There is no turning back.`)) && setMsg(detonate(f.id))}
            className="rounded bg-fuchsia-800 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-fuchsia-700 disabled:opacity-35"
          >
            ☢ {L('DETONAR', 'DETONATE')}
          </button>
        )}
      </div>
      {msg.map((m, i) => (
        <div key={i} className="text-[11px] text-fuchsia-100">
          {m}
        </div>
      ))}
    </div>
  );
}

/** 📜 Primeros pasos: el tutorial jugable (fase H). */
/** Elegir el destino sin puntero: la misma lista de sectores, con las mismas comprobaciones que el clic en el mapa. */
function DestinoTeclado({ systems, onPick, onCancel }: { systems: { id: string; name: string }[]; onPick: (id: string) => void; onCancel: () => void }) {
  const [id, setId] = useState('');
  const sorted = [...systems].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <form
      role="group"
      aria-label={L('Elegir destino con el teclado', 'Choose a destination with the keyboard')}
      className="fixed bottom-3 left-1/2 z-[126] flex -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-500/60 bg-black/90 px-3 py-2 text-[12px] shadow-xl"
      onSubmit={(e) => (e.preventDefault(), id && onPick(id))}
    >
      <label className="text-amber-200" htmlFor="destino-teclado">{L('Destino', 'Destination')}</label>
      <select id="destino-teclado" value={id} onChange={(e) => setId(e.target.value)} className="max-w-[40vw] rounded border border-white/20 bg-black px-2 py-1">
        <option value="">{L('— elige un sector —', '— pick a sector —')}</option>
        {sorted.map((s) => (
          <option key={s.id} value={s.id}>{s.name}</option>
        ))}
      </select>
      <button type="submit" disabled={!id} className="rounded bg-amber-700 px-2 py-1 font-bold disabled:opacity-40">{L('Ir', 'Go')}</button>
      <button type="button" onClick={onCancel} className="rounded border border-white/20 px-2 py-1">{L('Cancelar', 'Cancel')}</button>
    </form>
  );
}

function PrimerosPasos({ g, onNotes }: { g: GState; onNotes: (n: string[]) => void }) {
  const [open, setOpen] = useState(true);
  const [, bump] = useState(0);
  const st = pasosState(g);
  const left = st.filter((x) => !x.claimed).length;
  if (!left) return null;
  const ready = st.filter((x) => x.done && !x.claimed).length;
  return (
    <div data-tour="pasos" className="fixed right-3 top-[86px] z-[125] w-72 rounded-lg border border-red-800/50 bg-black/85 text-[12px] shadow-xl">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-2 py-1 text-left">
        <span className="font-display font-bold uppercase tracking-wider text-red-300">📜 {L('Primeros pasos', 'First steps')}</span>
        <span className="text-slate-400">
          {st.length - left}/{st.length}
        </span>
        {ready > 0 && <span className="animate-pulse rounded bg-red-600 px-1 text-[10px] text-white">{ready} ✓</span>}
        <span className="ml-auto text-slate-500">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="max-h-[50vh] space-y-1 overflow-y-auto border-t border-white/10 p-2">
          {st.map(({ p, done, claimed }) => (
            <div key={p.id} className={`rounded border px-1.5 py-1 ${claimed ? 'border-white/5 opacity-40' : done ? 'border-red-500/60 bg-red-950/40' : 'border-white/10'}`}>
              <div className="flex items-center gap-1">
                <span>{claimed ? '✔' : done ? '★' : '○'}</span>
                <b className="flex-1">{p.title}</b>
                {done && !claimed && (
                  <button
                    onClick={() => {
                      const t = claim(g, p.id);
                      if (t) onNotes([`📜 ${t}: ${L('recompensa cobrada', 'reward claimed')} (${[bagText(p.reward), p.research ? `${p.research} 🔮` : ''].filter((x) => x && x !== 'nada' && x !== 'nothing').join(' · ')}).`]);
                      bump((x) => x + 1);
                    }}
                    className="rounded bg-red-700 px-1.5 text-[11px] font-bold hover:bg-red-600"
                  >
                    {L('Cobrar', 'Claim')}
                  </button>
                )}
              </div>
              {!claimed && <div className="text-[11px] text-slate-400">{p.how}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Yard({ g, s, onFleet }: { g: GState; s: Sys; onFleet: (id: string, add?: boolean) => void }) {
  const [msg, setMsg] = useState('');
  const [, bump] = useState(0);
  useEffect(() => setMsg(''), [s.id]);
  const lvl = yardLvl(g, s.id);
  const site = yardSite(g, s.id);
  const home = galaxy(g).home === s.id;
  if (!site && !home) return null;
  const y = fl(g).yards[s.id];
  const yb = yardBlock(g, s.id);
  const rb = recruitBlock(g) ?? barrBlock(g);
  return (
    <div data-tour="yard" className="space-y-1 rounded-lg border border-sky-700/30 bg-sky-950/20 p-1.5 text-[12px]">
      {site && (
        <>
          <div className="flex items-center gap-2">
            <b className="text-sky-200">⚓ {L('Astillero', 'Shipyard')} {lvl ? L(`nivel ${lvl}`, `level ${lvl}`) : ''}</b>
            <span className="text-[11px] text-slate-400">{site}</span>
            {lvl < 3 && (
              <button
                disabled={!!yb}
                title={yb ?? ''}
                onClick={() => setMsg(buildYard(s.id) ?? (lvl ? L('Astillero ampliado.', 'Shipyard upgraded.') : L('Astillero construido.', 'Shipyard built.')))}
                className="ml-auto rounded border border-sky-500/40 px-1.5 text-[11px] text-sky-100 hover:bg-sky-900/50 disabled:opacity-35"
              >
                {lvl ? L('⬆ ampliar', '⬆ upgrade') : L('＋ construir', '＋ build')} ({bagText(YARD_COST[lvl + 1])}, {fmt(YARD_LABOR[lvl + 1])} 👥)
              </button>
            )}
          </div>
          {y?.queue.length ? (
            <div className="space-y-0.5 text-[11px] text-slate-300">
              <div className="text-slate-400">
                {L('Gradas', 'Slips')} {Math.min(y.lvl, y.queue.length)}/{y.lvl} · {L('cola', 'queue')} {y.queue.length}/{yardQueueMax(y.lvl)} · ▲▼ {L('para cambiar prioridades (las primeras ocupan las gradas)', 'to reorder priorities (first ones take the slips)')}
              </div>
              {y.queue.map((b, i) => (
                <div key={i} className="flex items-center gap-2 rounded border border-white/10 bg-black/30 px-1.5 py-0.5">
                  <span className="w-4 text-center text-slate-500">{i + 1}</span>
                  <span className="flex-1">⚓ {SHIPS[b.cls].name}</span>
                  <span className={i < y.lvl ? 'font-mono text-sky-200' : 'text-amber-300'}>{i < y.lvl ? `${b.left} t` : L('🕒 esperando grada', '🕒 waiting for slip')}</span>
                  <Arrows onUp={() => (moveYard(s.id, i, -1), bump((x) => x + 1))} onDown={() => (moveYard(s.id, i, 1), bump((x) => x + 1))} />
                </div>
              ))}
            </div>
          ) : null}
          {lvl > 0 && (
            <div className="flex flex-wrap gap-1">
              {SHIP_ORDER.map((c) => {
                const d = SHIPS[c];
                const why = shipBlock(g, s.id, c);
                const yf = yardFactor(g, s.id, c); // todos se pueden encargar; en un astillero pequeño, más caros y lentos
                return (
                  <button
                    key={c}
                    disabled={!!why}
                    onClick={() => setMsg(orderShip(s.id, c) ?? L(`${d.name} en grada: ${shipTurns(c, g, s.id)} turnos.`, `${d.name} in slip: ${shipTurns(c, g, s.id)} turns.`))}
                    title={`${d.text}\n${L('Coste:', 'Cost:')} ${bagText(shipCost(c, g, s.id))} · ${fmt(d.labor)} 👥 ${L('de tripulación', 'crew')} · ${shipTurns(c, g, s.id)} ${L('turnos', 'turns')}\n${d.cargo ? `${L('Bodega', 'Cargo')} ${fmt(d.cargo)} · ` : ''}${d.troops ? `${d.troops} ${L('escuadras', 'squads')} · ` : ''}${L('Armada', 'Firepower')} ${d.armada} · ${L('supresión pirata', 'pirate suppression')} ${SUPP[c] ?? 0} · ${L('velocidad', 'speed')} ${d.speed}${why ? `\n✗ ${why}` : ''}`}
                    className="flex items-center gap-1 rounded border py-0.5 pl-0.5 pr-1.5 text-[11px] hover:bg-white/10 disabled:opacity-35"
                    style={{ borderColor: KIND_INFO[d.kind].color + '66', color: KIND_INFO[d.kind].color }}
                  >
                    <Foto dir="naves" k={c} sign={<span className="text-[12px]">{KIND_INFO[d.kind].sign}</span>} name={d.name} className="h-6 w-8" label={false} /> {d.name}
                    {yf.miss > 0 && (
                      <span className="text-[10px] text-amber-300" title={L(`Pensado para un astillero de nivel ${d.yard}: aquí cuesta +${Math.round((yf.cost - 1) * 100)} % y tarda +${Math.round((yf.turns - 1) * 100)} %.`, `Built for a level ${d.yard} shipyard: here it costs +${Math.round((yf.cost - 1) * 100)}% and takes +${Math.round((yf.turns - 1) * 100)}% longer.`)}>
                        +{Math.round((yf.cost - 1) * 100)} %
                      </span>
                    )}
                  </button>
                );
              })}
              <YardTemplates g={g} s={s} setMsg={setMsg} />
              {lvl < 3 && (
                <span className="text-[10px] text-slate-500">
                  {L(
                    `Amplía el astillero: los cascos grandes (${lvl === 1 ? 'destructores, barcazas, cruceros, fragatas, fortalezas' : 'cruceros, fragatas, fortalezas'}) salen más baratos y rápidos, y los pequeños con descuento.`,
                    `Upgrade the shipyard: big hulls (${lvl === 1 ? 'destroyers, barges, cruisers, frigates, fortresses' : 'cruisers, frigates, fortresses'}) get cheaper and faster, small ones discounted.`,
                  )}
                </span>
              )}
            </div>
          )}
        </>
      )}
      {home && <SquadTray g={g} rb={rb} setMsg={setMsg} />}
      {home && <BarracksRow g={g} s={s} setMsg={setMsg} />}
      {home && <EmbarkGuide g={g} sys={s.id} onFleet={onFleet} setMsg={setMsg} />}
      {msg && <div className="text-[11px] text-sky-200">{msg}</div>}
    </div>
  );
}

/** 🜏 Lo que vigila Circe (sin DeepSeek): mejor objetivo para la economía, lo que pide el panel de recursos y lo que falta sondear. */
function CirceIntel({ g }: { g: GState }) {
  const gal = galaxy(g);
  const bt = bestTarget(g);
  const needs = resourceNeeds(g).filter((n) => n.w > 1).slice(0, 3);
  const unsurveyed = [...nearIds(g, 3)].filter(([id, d]) => d <= 2 && g.explored.includes(id) && ownerOf(g, id) === 'libre' && !isSurveyed(g, id));
  return (
    <div className="space-y-0.5 rounded border border-red-800/50 bg-black/40 p-1.5 text-[11px] text-slate-300">
      <div className="text-[10px] font-bold uppercase tracking-wider text-red-300">🜏 {L('Circe vigila', 'Circe watches')}</div>
      <div>
        🎯{' '}
        {bt
          ? L(`Mejor objetivo: ${gal.byId[bt.id].name} (${bt.d} salto${bt.d > 1 ? 's' : ''}; ${bt.why}${bt.gar ? `; nido pirata ${bt.gar}` : ''}).`, `Best target: ${gal.byId[bt.id].name} (${bt.d} jump${bt.d > 1 ? 's' : ''}; ${bt.why}${bt.gar ? `; pirate nest ${bt.gar}` : ''}).`)
          : L('Aún no hay ningún sistema cercano sondeado que valga la pena.', 'No nearby surveyed system worth taking yet.')}
      </div>
      {needs.length > 0 && <div>📉 {L('La economía pide:', 'The economy needs:')} {needs.map((n) => `${GRES_INFO[n.k].sign} ${GRES_INFO[n.k].name.toLowerCase()} (${n.por})`).join(' · ')}</div>}
      {unsurveyed.length > 0 && (
        <div>
          🔬 {L(`Sin sondear a 1–2 saltos: ${unsurveyed.slice(0, 5).map(([id]) => gal.byId[id].name).join(', ')}${unsurveyed.length > 5 ? '…' : ''}. Sin sondeo no se coloniza: mejor la nave científica que las sondas.`, `Unsurveyed within 1–2 jumps: ${unsurveyed.slice(0, 5).map(([id]) => gal.byId[id].name).join(', ')}${unsurveyed.length > 5 ? '…' : ''}. No survey, no colony: science ships beat probes.`)}
        </div>
      )}
    </div>
  );
}
/** Nota tras desplazar una flota al momento: dónde está y lo que le queda. */
function movedText(g: GState, f: Fleet): string {
  const gal = galaxy(g);
  if (!f.path.length) return L(`➤➤ ${f.name} llega a ${gal.byId[f.at].name}.`, `➤➤ ${f.name} arrives at ${gal.byId[f.at].name}.`);
  const dest = gal.byId[f.path[f.path.length - 1]].name;
  const where = f.prog ? L(`en ruta hacia ${gal.byId[f.path[0]].name}`, `en route to ${gal.byId[f.path[0]].name}`) : L(`en ${gal.byId[f.at].name}`, `at ${gal.byId[f.at].name}`);
  const t = etaTurns(g, f);
  return L(
    `➤➤ ${f.name} avanza: ya está ${where}. Ha gastado el movimiento de este turno; a ${dest} le quedan ${t} turno${t === 1 ? '' : 's'}: el próximo puedes desplazarla otra vez (o se moverá sola al acabarlo).`,
    `➤➤ ${f.name} advances: now ${where}. This turn's movement is spent; ${dest} is ${t} more turn${t === 1 ? '' : 's'} away: next turn you can move it again (or it moves by itself at turn end).`,
  );
}
function FleetPanel({
  g,
  f,
  onAim,
  onPick,
  onBattle,
  onTrato,
  onWatch,
  onNotes,
}: {
  g: GState;
  f: Fleet;
  onNotes: (n: string[]) => void;
  onTrato: () => void;
  onWatch: (rec: NavalRecord) => void;
  onAim: (kind: 'move' | 'convoy' | 'parada' | 'puerta') => void;
  onPick: (id: string) => void;
  onBattle: (kind: BKind, patrol?: string) => void;
}) {
  const gal = galaxy(g);
  const [, bumpP] = useState(0);
  const [msg, setMsg] = useState('');
  const [pickS, setPickS] = useState<Partial<Record<ShipCls, number>>>({});
  useEffect(() => (setMsg(''), setPickS({})), [f.id]);
  const picked = Object.values(pickS).reduce<number>((a, v) => a + (v ?? 0), 0);
  const kind = fleetKind(f);
  const atHome = f.at === gal.home && !f.prog;
  const mates = fl(g).fleets.filter((o) => o !== f && o.at === f.at && !o.prog && !f.prog);
  const dest = f.path.length ? gal.byId[f.path[f.path.length - 1]] : null;
  const btn = 'rounded-lg border px-2 py-1 text-[12px] font-bold hover:bg-white/10 disabled:opacity-35';
  return (
    <div className="space-y-2 text-[12px]">
      <Foto dir="naves" k={flagship(f)} sign={<span className="text-[28px]">{KIND_INFO[kind].sign}</span>} name={`${SHIPS[flagship(f)].name} ${L('insignia', 'flagship')}`} className="h-28 w-full" />
      <div>
        <div className="font-display text-lg font-bold uppercase" style={{ color: KIND_INFO[kind].color }}>
          {(f.ships.constructora ?? 0) > 0 ? '🔧' : KIND_INFO[kind].sign} {fleetTitle(f)}
        </div>
        <div className="text-[11px] text-amber-200/80">
          {'★'.repeat(navalRank(f.xp))}
          {'☆'.repeat(4 - navalRank(f.xp))} {L('Tripulación', 'Crew')} {NAVAL_RANKS[navalRank(f.xp)].toLowerCase()}
          {navalRank(f.xp) < 4 && (
            <span className="text-slate-500">
              {' '}
              · {f.xp ?? 0}/{NAVAL_XP[navalRank(f.xp) + 1]} {L('exp', 'xp')}
            </span>
          )}
        </div>
        <div className="text-slate-400">
          {L(`Flota ${KIND_INFO[kind].name.toLowerCase()}`, `${KIND_INFO[kind].name} fleet`)} ·{' '}
          {f.prog ? L(`entre ${gal.byId[f.at].name} y ${gal.byId[f.path[0]].name}`, `between ${gal.byId[f.at].name} and ${gal.byId[f.path[0]].name}`) : `${L('en', 'at')} ${gal.byId[f.at].name}`}
        </div>
      </div>
      <div className="space-y-0.5">
        {SHIP_ORDER.filter((c) => f.ships[c]).map((c) => (
          <div
            key={c}
            onClick={(e) => {
              if (!(e.ctrlKey || e.metaKey) || f.prog) return;
              const n = ((pickS[c] ?? 0) + 1) % ((f.ships[c] ?? 0) + 1);
              setPickS({ ...pickS, [c]: n });
            }}
            title={L('Ctrl + clic: elegir naves de esta clase para separarlas', 'Ctrl + click: choose ships of this class to split off')}
            className={`flex cursor-default items-center gap-2 rounded ${pickS[c] ? 'bg-sky-900/40 ring-1 ring-sky-500/60' : ''}`}
          >
            <Foto dir="naves" k={c} sign={<span style={{ color: KIND_INFO[SHIPS[c].kind].color }}>{KIND_INFO[SHIPS[c].kind].sign}</span>} name={SHIPS[c].name} className="h-8 w-12" />
            <span className="flex-1">
              {f.ships[c]} × {SHIPS[c].name}
              {pickS[c] ? (
                <span className="text-sky-300">
                  {' '}
                  · {pickS[c]} {L(`elegida${pickS[c] === 1 ? '' : 's'}`, 'selected')}
                </span>
              ) : null}
            </span>
            {(f.ships[c] ?? 0) > 1 && (
              <button
                onClick={(e) => (e.stopPropagation(), setMsg(splitFleet(f.id, c, 1) ?? L('Una nave separada en una flota nueva.', 'One ship split into a new fleet.')))}
                className="text-[10px] text-slate-500 hover:text-sky-300"
                title={L('Separar una sola nave de esta clase en otra flota', 'Split a single ship of this class into another fleet')}
              >
                {L('separar 1', 'split 1')}
              </button>
            )}
            {shipCount(f) > (f.ships[c] ?? 0) && (
              <button
                onClick={() => setMsg(splitFleet(f.id, c) ?? L('Separadas en una flota nueva.', 'Split into a new fleet.'))}
                className="text-[10px] text-slate-500 hover:text-sky-300"
                title={L('Separar estas naves en otra flota', 'Split these ships into another fleet')}
              >
                {L('separar', 'split')}
              </button>
            )}
          </div>
        ))}
      </div>
      {picked > 0 ? (
        <div className="flex items-center gap-2 text-[11px]">
          <button
            onClick={() => {
              const r = splitShips(f.id, pickS);
              setMsg(r ?? (picked === 1 ? L('Separada 1 nave en una flota nueva.', 'Split 1 ship into a new fleet.') : L(`Separadas ${picked} naves en una flota nueva.`, `Split ${picked} ships into a new fleet.`)));
              if (!r) setPickS({});
            }}
            className="rounded border border-sky-500/60 bg-sky-900/40 px-2 py-0.5 font-bold text-sky-100 hover:bg-sky-800/60"
          >
            {L('Separar selección', 'Split selection')} ({picked})
          </button>
          <button onClick={() => setPickS({})} className="text-slate-400 hover:text-red-300">
            ✕
          </button>
        </div>
      ) : (
        shipCount(f) > 1 && <div className="text-[10px] text-slate-500">{L('Ctrl + clic en una fila de naves para elegir cuáles separar.', 'Ctrl + click a ship row to choose which ones to split.')}</div>
      )}
      <div className="grid grid-cols-2 gap-x-3 text-[11px] text-slate-300">
        <div>⚔ {L('Armada', 'Firepower')} {armada(f)}</div>
        <div title={L('Índice de supresión de piratería: suma el de cada nave de batalla. Protege el sistema donde está y, a medias, a sus vecinos.', 'Pirate suppression index: sum of each warship. Protects its current system and, partially, neighboring ones.')}>
          ☠ {L('Supresión', 'Suppression')} {fleetSupp(f)}
        </div>
        <div
          title={L(
            `Por territorio enemigo, neutral o inexplorado, las flotas avanzan 1 salto por turno; una ruta más larga que la velocidad de la flota (${speedOf(f)}) cuesta 2 turnos. Por territorio propio o aliado (tus sectores, la Llama Negra y los rivales con alianza): ${friendlyHops(g)} saltos por turno${hyperLvl(g) < 3 ? ' (más con Hipervías, en Logística)' : ''}. Los imperios rivales también van a 2 por su territorio.`,
            `Through enemy, neutral or unexplored space, fleets move 1 jump per turn; a lane longer than fleet speed (${speedOf(f)}) takes 2 turns. Through own or allied territory (your sectors, the Black Flame and allied rivals): ${friendlyHops(g)} jumps per turn${hyperLvl(g) < 3 ? ' (more with Hyperlanes, in Logistics)' : ''}. Rival empires also move 2 per turn through their own territory.`,
          )}
        >
          ➤ {L('1 salto/turno', '1 jump/turn')}
          {` · ${friendlyHops(g)} ${L('en territorio amigo', 'in friendly space')}`} <span className="text-slate-500">({L('vel.', 'spd')} {speedOf(f)})</span>
        </div>
        {cargoCap(f) > 0 && (
          <div className="col-span-2">
            📦 {L('Bodega', 'Cargo')} {fmt(cargoOf(f))}/{fmt(cargoCap(f))} {cargoOf(f) ? `(${resText(f.cargo)})` : ''}
            {f.sup && Object.values(f.sup).some((v) => v) ? ` · ${L('suministros:', 'supplies:')} ${resText(f.sup)}` : ''}
          </div>
        )}
        {troopCap(f) > 0 && (
          <div className="col-span-2">
            🪖 {L('Escuadras', 'Squads')} {f.troops}/{troopCap(f)}
          </div>
        )}
      </div>
      {dest && (
        <div className="text-amber-200">
          ➤ {L('Rumbo a', 'Bound for')} {dest.name} ({f.path.length} {L(`salto${f.path.length > 1 ? 's' : ''}`, `jump${f.path.length > 1 ? 's' : ''}`)} ·{' '}
          {((t) => (t === 1 ? L('llega este turno', 'arrives this turn') : L(`${t} turnos`, `${t} turns`)))(etaTurns(g, f, f.path, moveLeft(g, f)))})
          {f.convoy ? ` · ${L('convoy', 'convoy')} ${gal.byId[f.convoy.a].name} ⇄ ${gal.byId[f.convoy.b].name}${f.convoy.ally ? ` (🤝 ${allyName(f.convoy.ally)}${f.convoy.deal?.ok ? '' : L(', sin trato', ', no deal')})` : ''}` : ''}
        </div>
      )}
      {!dest && f.convoy && (
        <div className="text-amber-200">
          {L('Convoy', 'Convoy')} {gal.byId[f.convoy.a].name} {f.convoy.c ? '→' : '⇄'} {gal.byId[f.convoy.b].name}
          {f.convoy.c ? ` → ${gal.byId[f.convoy.c].name} ↺` : ''}
        </div>
      )}
      {f.wait && <div className="rounded border border-amber-600/40 bg-amber-950/30 p-1.5 text-amber-200">⏸ {f.wait}</div>}
      <div className="flex flex-wrap gap-1">
        <button
          className={`${btn} border-amber-500/50 text-amber-200`}
          disabled={!!f.prog}
          onClick={() => onAim('move')}
          title={f.prog ? L('Espera a que llegue al siguiente sistema', 'Wait until it reaches the next system') : L('Elige el destino en el mapa', 'Pick destination on the map')}
        >
          ➤ {L('Mover', 'Move')}
        </button>
        {cargoCap(f) > 0 && (
          <button
            className={`${btn} border-yellow-500/50 text-yellow-200`}
            onClick={() => onAim('convoy')}
            title={L('Ruta libre: elige dos sectores tuyos (o atalayas y puestos); el convoy irá y vendrá llevando lo que a uno le sobra y al otro le falta. Si el segundo es un sistema aliado (la Llama Negra o un rival con tratado de comercio o alianza), se abre una negociación para comerciar con él.', 'Free route: pick two of your sectors (or watchtowers and outposts); the convoy will shuttle surplus and shortages. If the second is an allied system (the Black Flame or a rival with a trade or alliance treaty), a negotiation opens to trade with them.')}
          >
            📦 {L('Convoy', 'Convoy')}
          </button>
        )}
        {f.convoy && !f.convoy.ally && !f.convoy.c && (
          <span className="flex items-center">
            <button
              className={`${btn} border-yellow-500/50 text-yellow-200`}
              disabled={!unlocked(g, 'nuevo:convoy_doble')}
              onClick={() => onAim('parada')}
              title={unlocked(g, 'nuevo:convoy_doble') ? L('Convoy doble: añade una tercera parada (ruta circular).', 'Double convoy: add a third stop (loop route).') : (lockReason(g, 'nuevo:convoy_doble') ?? '')}
            >
              ➕ {L('3ª parada', '3rd stop')}
            </button>
            <Candado k="nuevo:convoy_doble" />
          </span>
        )}
        {f.convoy?.ally && (
          <button className={`${btn} border-red-500/50 text-red-200`} onClick={onTrato} title={L('Ver o cerrar el trato con el aliado', 'View or close the deal with the ally')}>
            🤝 {f.convoy.deal?.ok ? L('Trato', 'Deal') : L('Negociar', 'Negotiate')}
          </button>
        )}
        {f.path.length > 0 && !f.convoy && (
          <button
            className={`${btn} border-amber-500/50 text-amber-200`}
            disabled={moveLeft(g, f) <= 1e-6}
            onClick={() => {
              const r = moveNow(f.id);
              sfx.click(r.err ? 'deny' : 'build');
              onNotes(r.err ? [`⚠ ${r.err}`] : [movedText(g, f), ...r.notes]);
            }}
            title={
              moveLeft(g, f) <= 1e-6
                ? L('Ya ha gastado su movimiento de este turno: sigue su rumbo el turno que viene.', 'Movement already spent this turn: it continues its course next turn.')
                : L('Se desplaza ya por su rumbo con el movimiento de este turno (también: segundo clic o doble clic en el destino). Lo que falte, al acabar el turno.', 'Moves now along its course with this turn\'s movement (also: second click or double-click on the destination). The rest, at turn end.')
            }
          >
            ➤➤ {L('Desplazar ya', 'Move now')}
          </button>
        )}
        {!undoBlock(g, f) && (
          <button
            className={`${btn} border-slate-500/50 text-slate-300`}
            onClick={() => {
              const err = undoMove(f.id);
              sfx.click(err ? 'deny' : undefined);
              onNotes([err ? `⚠ ${err}` : L(`↶ ${f.name} vuelve a ${gal.byId[f.at].name}, con su movimiento del turno intacto.`, `↶ ${f.name} returns to ${gal.byId[f.at].name}, its movement for the turn restored.`)]);
            }}
            title={L('Deshace su último desplazamiento de este turno (Ctrl+Z), si no ha hecho nada más desde entonces.', 'Undo its last movement this turn (Ctrl+Z), if it has done nothing else since.')}
          >
            ↶ {L('Deshacer movimiento', 'Undo move')}
          </button>
        )}
        {(f.path.length > 0 || f.convoy) && (
          <button className={`${btn} border-slate-500/50 text-slate-300`} onClick={() => stopFleet(f.id)}>
            ■ {L('Parar', 'Stop')}
          </button>
        )}
        <button className={`${btn} border-slate-500/50 text-slate-300`} onClick={() => onPick(f.at)}>
          ◎ {L('Sistema', 'System')}
        </button>
      </div>
      <FleetMega g={g} f={f} />
      <div className="flex items-center gap-1.5 text-[11px]">
        <button
          disabled={!f.velo && !unlocked(g, 'nuevo:flota_invisible')}
          onClick={() => (toggleVelo(f.id), bumpP((x) => x + 1))}
          title={L('El Velo del Rey envuelve a esta flota: no levanta alarma por las rutas. Solo una flota a la vez.', 'The King’s Veil shrouds this fleet: it raises no alarm on lanes. Only one fleet at a time.')}
          className={`rounded border px-1.5 py-0.5 disabled:opacity-40 ${f.velo ? 'border-fuchsia-400 bg-fuchsia-900/50 text-fuchsia-50' : 'border-white/10 text-slate-300 hover:bg-white/5'}`}
        >
          👻 {f.velo ? L('Bajo el Velo', 'Veiled') : L('Velo del Rey', 'King’s Veil')}
        </button>
        <Candado k="nuevo:flota_invisible" />
        <button
          disabled={!!gateBlock(g, f)}
          onClick={() => onAim('puerta')}
          title={gateBlock(g, f) ?? L('Salto instantáneo a otro sistema tuyo con centro de investigación disforme. Se recarga en 5 turnos.', 'Instant jump to another of your systems with a warp research hub. Recharges in 5 turns.')}
          className="rounded border border-fuchsia-500/50 px-1.5 py-0.5 text-fuchsia-200 hover:bg-fuchsia-900/40 disabled:opacity-40"
        >
          🌌 {L('Puerta Disforme', 'Warp Gate')}
          {gateWait(g) > 0 && unlocked(g, 'nuevo:puerta_disforme') ? ` (${gateWait(g)})` : ''}
        </button>
        <Candado k="nuevo:puerta_disforme" />
        {f.convoy && !f.convoy.ally && unlocked(g, 'nuevo:convoy_sin_alarma') && <span className="text-emerald-300">🤫 {L('convoy sin alarma', 'silent convoy')}</span>}
        {unlocked(g, 'nuevo:muelle_movil') && ((f.ships.carguero ?? 0) + (f.ships.granCarguero ?? 0)) > 0 && (f.hull ?? 100) < 100 && <span className="text-amber-200">🔧 {L('muelle móvil: +15 % de casco por turno', 'mobile dock: +15% hull per turn')}</span>}
      </div>
      <div className="flex items-center gap-2 text-[11px]">
        <span className="text-slate-400">{L('Rumbo:', 'Heading:')}</span>
        {(['discreto', 'rapido'] as const).map((m) => (
          <button key={m} onClick={() => setMode(f.id, m)} className={`rounded px-1.5 ${f.mode === m ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'}`}>
            {m === 'discreto' ? L('🤫 discreto', '🤫 stealth') : L('⚡ rápido', '⚡ fast')}
          </button>
        ))}
      </div>
      <div className="text-[10px] text-slate-500">
        {L(
          'Discreto evita las rutas con alarma (sube menos la Amenaza); rápido va por el camino más corto. Los cargueros no zarpan por una ruta cuya Amenaza supere su Armada: dales escolta uniéndoles naves de combate. El resto de naves sí van, pero arriesgan perder alguna.',
          'Stealth avoids alarmed lanes (raises Threat less); fast takes the shortest path. Freighters will not sail through a lane whose Danger exceeds their Firepower: give them an escort by merging warships. Other ships will go, but risk losing a vessel.',
        )}
      </div>
      {troopCap(f) > 0 && (
        <div className="space-y-1 text-[11px]">
          <TroopTray g={g} f={f} />
          {atHome ? (
            <div className="text-slate-400">{L(`En Roca Negra hay ${fl(g).troops} escuadra${fl(g).troops === 1 ? '' : 's'} esperando.`, `At Black Rock, ${fl(g).troops} squad${fl(g).troops === 1 ? '' : 's'} are waiting.`)}</div>
          ) : (
            <div className="text-slate-400">{L('Para embarcar, vuelve a Roca Negra; con tropas a bordo, en un sistema enemigo con la órbita limpia, usa «⚔ Asalto planetario».', 'To embark, return to Black Rock; with troops aboard in a cleared enemy system, use "⚔ Planetary Assault".')}</div>
          )}
        </div>
      )}
      {troopCap(f) > 0 && atHome && (
        <div className="flex gap-1">
          <button className={`${btn} border-sky-500/50 text-sky-200`} onClick={() => setMsg(embark(f.id, true) ?? L('Escuadras a bordo.', 'Squads aboard.'))}>
            🪖 {L('Embarcar', 'Embark')}
          </button>
          {f.troops > 0 && (
            <button className={`${btn} border-slate-500/50 text-slate-300`} onClick={() => setMsg(embark(f.id, false) ?? L('Escuadras en tierra.', 'Squads ashore.'))}>
              {L('Desembarcar', 'Disembark')}
            </button>
          )}
        </div>
      )}
      <FleetWar g={g} f={f} onAssault={() => onBattle('asalto')} onWar={() => window.dispatchEvent(new Event('aw-guerra'))} />
      <BotinNaval g={g} f={f} onBattle={onBattle} />
      <FleetBattles
        g={g}
        f={f}
        onBattle={onBattle}
        onNaval={(pid) => {
          const r = engagePatrol(f.id, pid);
          if (r.err) return setMsg(r.err);
          setMsg(r.notes.join(' '));
          if (r.rec) onWatch(r.rec);
        }}
      />
      <FleetPirate g={g} f={f} />
      {armada(f) > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-red-700/40 bg-red-950/20 p-1.5 text-[12px]">
          <button
            onClick={() => {
              const err = toggleHunt(f.id);
              setMsg(err ?? (isHunting(g, f.id) ? L(`☠ ${f.name} patrulla tu imperio y hasta ${HUNT_RANGE} saltos fuera: va a por los piratas que pueda vencer y vuelve a su base.`, `☠ ${f.name} patrols your empire and up to ${HUNT_RANGE} jumps beyond: it goes after pirates it can beat and returns to base.`) : L('Caza de piratas desactivada.', 'Pirate hunt disabled.')));
              bumpP((x) => x + 1);
            }}
            className={`rounded border px-2 py-0.5 font-bold ${isHunting(g, f.id) ? 'border-red-400/70 bg-red-800/50 text-red-50' : 'border-red-600/50 text-red-200 hover:bg-red-900/40'}`}
            title={L(`Seek and destroy: busca sola naves piratas (de fuerza no mayor que su Armada, ${armada(f)}) en tus sistemas y hasta ${HUNT_RANGE} saltos fuera de tu perímetro; si no hay, vuelve a su base.`, `Seek and destroy: hunts pirate ships (strength up to its Fleet Power, ${armada(f)}) in your systems and up to ${HUNT_RANGE} jumps beyond your border; if none, returns to base.`)}
          >
            ☠ {L('Caza-piratas', 'Pirate hunt')} {isHunting(g, f.id) ? 'ON' : 'OFF'}
          </button>
          {isHunting(g, f.id) && (
            <span className="text-[11px] text-red-200/80">
              {L('base', 'base')}: {galaxy(g).byId[caza(g).hunt[f.id]]?.name}
              {f.path.length ? ` · ➤ ${galaxy(g).byId[f.path[f.path.length - 1]].name}` : ''}
            </span>
          )}
        </div>
      )}
      {armada(f) > 0 && ownerOf(g, f.at) !== 'anarquia' && garrisonOf(g, f.at) > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-orange-700/40 bg-orange-950/20 p-1.5 text-[12px]">
          <button
            disabled={!bombingAt(f) && !!bombardBlock(g, f)}
            onClick={() => {
              const err = toggleBombard(f.id);
              setMsg(err ?? (bombingAt(f) ? L(`☄ ${f.name} bombardea ${galaxy(g).byId[f.at].name} cada turno: −1 de guarnición (hasta 1). Si la mueves, para.`, `☄ ${f.name} bombards ${galaxy(g).byId[f.at].name} each turn: −1 garrison (down to 1). Moving it stops the bombardment.`) : L('Alto el fuego.', 'Cease fire.')));
              bumpP((x) => x + 1);
            }}
            title={bombingAt(f) ? L('Dejar de bombardear', 'Stop bombarding') : (bombardBlock(g, f) ?? L('Machacar la guarnición desde la órbita antes del asalto.', 'Pound the garrison from orbit before the assault.'))}
            className={`rounded border px-2 py-0.5 font-bold disabled:opacity-40 ${bombingAt(f) ? 'border-orange-400/70 bg-orange-800/50 text-orange-50' : 'border-orange-600/50 text-orange-200 hover:bg-orange-900/40'}`}
          >
            ☄ {bombingAt(f) ? L('Bombardeando', 'Bombarding') : L('Bombardear', 'Bombard')}
          </button>
          <Candado k="nuevo:bombardeo" />
          <span className="text-[11px] text-orange-200/80">
            {L('guarnición', 'garrison')} {garrisonOf(g, f.at)}
          </span>
        </div>
      )}
      <CienciaPanel g={g} f={f} onChange={() => bumpP((x) => x + 1)} onMoved={onNotes} />
      <FleetMods g={g} f={f} />
      <OrdenesNaval g={g} f={f} compact />
      <FleetBomb g={g} f={f} />
      {mates.length > 0 && (
        <div className="space-y-0.5">
          <div className="flex items-center text-[11px] uppercase tracking-wider text-slate-400">
            {L('En el mismo sistema', 'In the same system')}
            {mates.length > 1 && (
              <button onClick={() => setMsg(formFleet(f.at) ?? L('⚓ Todas reunidas en una sola flota.', '⚓ All merged into a single fleet.'))} className="ml-auto normal-case text-sky-300 hover:text-sky-100">
                ⚓ {L('unir todas', 'merge all')}
              </button>
            )}
          </div>
          {mates.map((o) => (
            <div key={o.id} className="flex items-center gap-2">
              <span style={{ color: KIND_INFO[fleetKind(o)].color }}>▲</span>
              <span className="flex-1 truncate">
                {o.name} <span className="text-slate-400">· {fleetText(o)}</span>
              </span>
              <button onClick={() => setMsg(mergeFleets(f.id, o.id) ?? L(`${o.name} se une a ${f.name}.`, `${o.name} joins ${f.name}.`))} className="text-[11px] text-sky-300 hover:text-sky-100">
                {L('unir', 'merge')}
              </button>
            </div>
          ))}
        </div>
      )}
      {msg && <div className="text-sky-200">{msg}</div>}
    </div>
  );
}

/** ☠ Rastro del enclave pirata (naves científicas), mejoras piratas instaladas y contrato de los mercenarios. */
function FleetPirate({ g, f }: { g: GState; f: Fleet }) {
  const [msg, setMsg] = useState('');
  const e = en(g);
  const sci = (f.ships.cientifica ?? 0) > 0 && e.rumor && !enFound(g);
  if (!sci && !f.pir?.length && f.merc === undefined) return null;
  const why = sci ? scanBlock(g, f) : null;
  return (
    <div className="space-y-1 rounded-lg border border-purple-700/40 bg-purple-950/20 p-1.5 text-[12px]">
      {f.merc !== undefined && (
        <div className="text-purple-200">
          ☠ {L(`Mercenarios de ${pirateGod()}: contrato hasta el turno ${f.merc} (${Math.max(0, f.merc - g.turn)} turnos).`, `Mercenaries of ${pirateGod()}: contract until turn ${f.merc} (${Math.max(0, f.merc - g.turn)} turns).`)}
        </div>
      )}
      {!!f.pir?.length && (
        <div className="flex flex-wrap gap-1">
          {f.pir.map((k) => (
            <span key={k} title={PIR_MODS[k].text} className="rounded border border-purple-500/40 px-1 text-[11px] text-purple-100">
              {PIR_MODS[k].sign} {PIR_MODS[k].name}
            </span>
          ))}
        </div>
      )}
      {sci && (
        <button
          disabled={!!why}
          title={why ?? `${L('Pistas:', 'Clues:')} ${e.clues.length}/${CLUES_NEED}`}
          onClick={() => {
            const r = scanTrail(f.id);
            setMsg(r.err ?? (r.notes ?? []).join(' '));
          }}
          className="w-full rounded border border-purple-500/50 px-2 py-1 text-left font-bold text-purple-100 hover:bg-purple-900/40 disabled:opacity-40"
        >
          📡 {L(`Rastrear firmas de salto piratas (${e.clues.length}/${CLUES_NEED} pistas)`, `Track pirate jump signatures (${e.clues.length}/${CLUES_NEED} clues)`)}
          {why && <div className="text-[10px] font-normal text-slate-400">{why}</div>}
        </button>
      )}
      {msg && <div className="text-purple-200">{msg}</div>}
    </div>
  );
}

/** Botín de la flota: naves tomadas al abordaje en sus batallas navales. Desguazar ya, o librar el abordaje en el
 *  tablero (tus escuadras contra lo que queda de su tripulación) para quedártela. */
function BotinNaval({ g, f, onBattle }: { g: GState; f: Fleet; onBattle: (kind: BKind, patrol?: string) => void }) {
  const [, bump] = useState(0);
  const [msg, setMsg] = useState('');
  const list = botinOf(g).filter((c) => c.fid === f.id);
  if (!list.length && !msg) return null;
  const busy = !!pendingBattle(g);
  return (
    <div className="space-y-1 rounded-lg border border-amber-600/50 bg-amber-950/20 p-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] uppercase tracking-wider text-amber-300">🪝 {L('Botín de abordaje', 'Boarding spoils')}</div>
        <label className="flex cursor-pointer items-center gap-1 text-[10px] text-slate-300" title={L('Al acabar cada turno, Circe libra sola (al instante) los abordajes pendientes con tus unidades. Su moral sube o baja con el resultado.', 'At the end of each turn, Circe fights pending boardings herself (instantly) with your units. Her morale rises or falls with the result.')}>
          <input type="checkbox" checked={!!fl(g).circeAborda} onChange={(e) => ((fl(g).circeAborda = e.target.checked), saveG(), bump((x) => x + 1))} />
          🜏 {L('Circe los resuelve sola', 'Circe resolves them')}
        </label>
      </div>
      {list.map((c) => (
        <div key={c.id} className="flex items-center gap-2 rounded border border-white/10 bg-black/30 p-1.5 text-[12px]">
          <Foto dir="naves" k={`nave_${c.fac}`} sign="🪝" name={c.name} className="h-10 w-14 shrink-0" label={false} />
          <div className="min-w-0 flex-1">
            <div className="font-bold text-amber-100">{c.name}</div>
            <div className="text-[10px] text-slate-400">
              {c.estado === 'abordada'
                ? L('Tus escuadras luchan dentro: su tripulación resiste en los pasillos.', 'Your squads fight inside: its crew holds the corridors.')
                : L('Puente tomado: es tuya.', 'Bridge taken: it is yours.')}
              {c.mobile ? ` · ${L('serviría como', 'would serve as')} ${SHIPS[c.cls].name.toLowerCase()}` : ` · ${L('plataforma fija', 'fixed platform')}`}
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {c.estado === 'abordada' && c.mobile && (
                <button disabled={busy} onClick={() => onBattle('abordaje', BOTIN + c.id)} className="rounded border border-red-500/60 bg-red-900/40 px-2 py-0.5 font-bold text-red-100 hover:bg-red-800/60 disabled:opacity-40" title={L('Se abre un tablero: tus escuadras contra su tripulación. Si ganas, te la puedes quedar.', 'A board opens: your squads against its crew. Win and you can keep it.')}>
                  ⚔ {L('Librar el abordaje', 'Fight the boarding')}
                </button>
              )}
              {c.estado === 'tomada' && c.mobile && (
                <button onClick={() => (setMsg(keepCapture(g, c.id) ?? ''), bump((x) => x + 1))} className="rounded border border-emerald-500/60 bg-emerald-900/30 px-2 py-0.5 font-bold text-emerald-100 hover:bg-emerald-800/50">
                  ⚓ {L('Quedárnosla', 'Keep it')}
                </button>
              )}
              <button onClick={() => (setMsg(scrapCapture(g, c.id) ?? ''), bump((x) => x + 1))} className="rounded border border-amber-500/60 px-2 py-0.5 font-bold text-amber-100 hover:bg-amber-900/40" title={bagText(c.prize)}>
                ♻ {L('Desguazar', 'Scrap')} (+{bagText(c.prize)})
              </button>
            </div>
          </div>
        </div>
      ))}
      {msg && <div className="text-[11px] text-amber-200">{msg}</div>}
    </div>
  );
}

function FleetBattles({ g, f, onBattle, onNaval }: { g: GState; f: Fleet; onBattle: (kind: BKind, patrol?: string) => void; onNaval: (pid: string) => void }) {
  if (f.prog) return null;
  const own = ownerOf(g, f.at);
  const foes = fl(g).patrols.filter((p) => p.at === f.at && !p.civil);
  const canAssault = own !== 'anarquia' && garrisonOf(g, f.at) > 0;
  if (!canAssault && !foes.length) return null;
  const ab = canAssault ? assaultBlock(g, f) : null;
  return (
    <div className="space-y-1 rounded-lg border border-red-700/40 bg-red-950/20 p-1.5">
      <div className="text-[11px] uppercase tracking-wider text-red-300">{L('Batallas', 'Battles')}</div>
      {canAssault && (
        <button
          disabled={!!ab}
          onClick={() => onBattle('asalto')}
          className="w-full rounded border border-red-500/50 px-2 py-1 text-left text-[12px] font-bold text-red-100 hover:bg-red-900/50 disabled:opacity-40"
        >
          ⚔ {L('Asalto planetario a', 'Planetary assault on')} {galaxy(g).byId[f.at].name}
          {ab && <div className="text-[10px] font-normal text-slate-400">{ab}</div>}
        </button>
      )}
      {foes.map((p) => {
        const b = boardingBlock(g, f, p);
        const nb = engageBlock(g, f, p);
        return (
          <div key={p.id} className="space-y-1">
          <button
            disabled={!!nb}
            onClick={() => onNaval(p.id)}
            className="w-full rounded border border-red-500/60 bg-red-950/30 px-2 py-1 text-left text-[12px] font-bold text-red-100 hover:bg-red-900/50 disabled:opacity-40"
          >
            ⚓ {L('Combate naval contra', 'Naval combat vs')} {PATROL_NAME[p.fac].toLowerCase()} ({L('fuerza', 'strength')} {p.str})
            <div className="text-[10px] font-normal text-red-200/70">{L('Se libra ahora y lo ves en el radar del sistema. Si no, al acabar el turno se libra igual.', 'Fought now and shown on the system radar. Otherwise it is fought at turn end anyway.')}</div>
            {nb && <div className="text-[10px] font-normal text-slate-400">{nb}</div>}
          </button>
          <button
            disabled={!!b}
            onClick={() => onBattle('abordaje', p.id)}
            className="w-full rounded border border-amber-500/50 px-2 py-1 text-left text-[12px] font-bold text-amber-100 hover:bg-amber-900/40 disabled:opacity-40"
          >
            <Foto dir="naves" k={`nave_${p.fac === 'libre' ? 'piratas' : p.fac}`} sign="🪝" name={PATROL_NAME[p.fac]} className="mr-1 inline-flex h-7 w-10 align-middle" label={false} />{' '}
            {L('Abordar', 'Board')} {PATROL_NAME[p.fac].toLowerCase()} ({L('fuerza', 'strength')} {p.str}) · {L('premio:', 'prize:')} {SHIPS[prizeOf(p)].name.toLowerCase()}
            <div className="text-[10px] font-normal text-amber-200/70">{L('Aniquila a su tripulación y la nave es tuya.', 'Wipe out its crew and the ship is yours.')}</div>
            {b && <div className="text-[10px] font-normal text-slate-400">{b}</div>}
          </button>
          </div>
        );
      })}
    </div>
  );
}

function FleetMods({ g, f }: { g: GState; f: Fleet }) {
  const [msg, setMsg] = useState('');
  useEffect(() => setMsg(''), [f.id]);
  const atYard = !f.prog && !!fl(g).yards[f.at] && ownerOf(g, f.at) === 'anarquia';
  const has = Object.entries(f.mods ?? {}).filter(([, v]) => v);
  if (!atYard && !has.length) return null;
  const cap = energyCap(f);
  const use = energyUse(f);
  return (
    <div className="space-y-1 rounded-lg border border-violet-700/40 bg-violet-950/20 p-1.5 text-[12px]">
      <div className="flex items-center gap-2">
        <span className="text-[11px] uppercase tracking-wider text-violet-300">{L('Módulos', 'Modules')}</span>
        <span className="ml-auto text-[11px] text-slate-400">
          ⚡ {L('energía', 'power')} {use}/{cap}
        </span>
      </div>
      <div className="h-1 rounded bg-white/10">
        <div className={`h-1 rounded ${use > cap ? 'bg-red-500' : 'bg-violet-400'}`} style={{ width: `${Math.min(100, (use / Math.max(1, cap)) * 100)}%` }} />
      </div>
      {MOD_ORDER.map((k) => {
        const lvl = f.mods?.[k] ?? 0;
        const why = atYard ? modBlock(g, f, k) : L('Solo en un astillero tuyo.', 'Only at one of your shipyards.');
        if (!atYard && !lvl) return null;
        return (
          <div key={k} className="flex items-center gap-1.5">
            <span title={`${MODS[k].text}${lvl ? '' : `\n${lockReason(g, `mod:${k}`) ?? ''}`}`}>
              {MODS[k].sign} {MODS[k].name}
              {!lvl && <Candado k={`mod:${k}`} />}
            </span>
            <span className="text-violet-300">
              {'▮'.repeat(lvl)}
              <span className="text-slate-600">{'▯'.repeat(MOD_MAX - lvl)}</span>
            </span>
            {atYard && lvl < MOD_MAX && (
              <button
                disabled={!!why}
                onClick={() => setMsg(installMod(f.id, k) ?? L(`${MODS[k].name} nivel ${lvl + 1} instalado.`, `${MODS[k].name} level ${lvl + 1} installed.`))}
                title={`${MODS[k].text}\n${L('Coste:', 'Cost:')} ${bagText(modCost(f, k))} · ${L('energía', 'power')} ${MODS[k].energy} ${L('por nave y nivel', 'per ship and level')}${why ? `\n✗ ${why}` : ''}`}
                className="ml-auto rounded border border-violet-500/40 px-1.5 text-[11px] text-violet-100 hover:bg-violet-900/50 disabled:opacity-35"
              >
                ⬆
              </button>
            )}
          </div>
        );
      })}
      {msg && <div className="text-[11px] text-violet-200">{msg}</div>}
    </div>
  );
}

const modeInfo = (): Record<BMode, { name: string; text: string }> => ({
  jugar: { name: L('🎲 Jugarla', '🎲 Play it'), text: L('Tú diriges a todas tus unidades.', 'You command all your units.') },
  duo: { name: L('🤝 2 contra 2', '🤝 2 vs 2'), text: L('Circe (DeepSeek) dirige la mitad de tus unidades y tú el resto.', 'Circe (DeepSeek) commands half of your units and you command the rest.') },
  pelicula: { name: L('🎬 Película', '🎬 Movie'), text: L('Circe dirige a los tuyos y el Cogitador al enemigo. Tú miras.', 'Circe commands your forces and the Cogitator the enemy. You watch.') },
  instante: { name: L('⚡ Al instante', '⚡ Instant'), text: L('Se resuelve con las fuerzas de cada bando, sin tablero. Rápido y sin gloria.', 'Resolved by each side’s strength, without a board. Quick and inglorious.') },
});

function BattlePrep({
  g,
  kind,
  f,
  patrol,
  onClose,
  onLaunch,
  onNotes,
}: {
  g: GState;
  kind: BKind;
  f: Fleet;
  patrol?: string;
  onClose: () => void;
  onLaunch: (c: Partial<BattleConfig>) => void;
  onNotes: (n: string[]) => void;
}) {
  const p = patrolFor(g, patrol, f.at);
  const cap = patrol?.startsWith(BOTIN) ? botinOf(g).find((x) => x.id === patrol.slice(BOTIN.length)) : undefined;
  const force = kind === 'asalto' ? assaultForce(g, f.at) : p ? boardingForce(p) : null;
  const leg = legionArmy(g, f).filter((id) => !isFallen(id));
  const max = Math.max(maxArmy(f), leg.length);
  const pool = armyPool();
  const [army, setArmy] = useState<string[]>(() => (leg.length ? leg : pool.filter((id) => !isFallen(id))).slice(0, max));
  const [mode, setMode] = useState<BMode>('jugar');
  const [err, setErr] = useState('');
  if (!force) return null;
  const sc = SCENARIOS[{ 'Space Marines': 0, Orks: 1, 'Astra Militarum': 3, "T'au Empire": 8 }[force.faction] ?? 0];
  const foeNames = sc.enemies.filter((e) => force.foes.includes(e.id)).map((e) => e.name);
  const legData = legion();
  const modes = modeInfo();
  const go = () => {
    const r = prepareBattle(kind, f.id, army, mode, patrol);
    if (r.error) return setErr(r.error);
    onClose();
    if (r.notes) onNotes(r.notes);
    if (r.cfg) onLaunch(r.cfg);
  };
  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-[min(640px,100%)] overflow-y-auto rounded-xl border border-red-700/50 bg-[#140A0B] p-4 text-[13px]" onClick={(e) => e.stopPropagation()}>
        <div className="font-display text-lg font-bold uppercase tracking-wider text-red-300">{battleTitle(kind)}</div>
        <div className="text-slate-400">
          {kind === 'asalto' ? galaxy(g).byId[f.at].name : cap ? cap.name : navalOf(g, patrol)?.pausa ? `${navalOf(g, patrol)!.pausa!.name} · ${L('en plena batalla naval', 'mid-battle')}` : p ? PATROL_NAME[p.fac] : ''} · {FAC_LABEL[force.faction] ?? force.faction} · {L('mapa:', 'map:')} {force.map}
        </div>
        {force.tier && (
          <div className="mt-1 flex flex-wrap gap-1 text-[11px]">
            <span className="rounded bg-red-900/50 px-1.5 py-0.5 font-bold text-red-100" title={TIER_INFO[force.tier].text}>
              {TIER_INFO[force.tier].name}
            </span>
            {force.formation && (
              <span className="rounded bg-white/10 px-1.5 py-0.5" title={FORMATION_INFO[force.formation].text}>
                {L('Formación:', 'Formation:')} {FORMATION_INFO[force.formation].name}
              </span>
            )}
            {force.primary && <span className="rounded bg-white/10 px-1.5 py-0.5">{L('Misión:', 'Mission:')} {PRIMARIES[force.primary].name}</span>}
          </div>
        )}
        <div className="mt-1 text-[12px] text-slate-300">{L('Enemigo:', 'Enemy:')} {foeNames.join(' · ')}</div>
        {force.allies && (
          <div className="text-[12px] text-amber-200">
            + {L('Guardia Imperial:', 'Imperial Guard:')}{' '}
            {SCENARIOS[force.allies.scenario].enemies
              .filter((e) => force.allies!.foes.includes(e.id))
              .map((e) => e.name)
              .join(' · ')}
          </div>
        )}
        {force.tier && force.formation && (
          <div className="text-[11px] text-slate-500">
            {TIER_INFO[force.tier].text} {FORMATION_INFO[force.formation].text}
          </div>
        )}
        <div className="mt-3 text-[11px] uppercase tracking-wider text-slate-400">
          {L(
            `Tu fuerza (${army.length}/${max}: tus ${f.troops} escuadras a bordo marcan cuántas unidades bajan)`,
            `Your force (${army.length}/${max}: your ${f.troops} squads aboard set how many units deploy)`,
          )}
        </div>
        <div className="mt-1 grid grid-cols-2 gap-1">
          {pool.map((id) => {
            const on = army.includes(id);
            const v = legData[id];
            return (
              <label key={id} className={`flex cursor-pointer items-center gap-2 rounded border px-2 py-1 ${on ? 'border-red-500/60 bg-red-950/30' : 'border-white/10'}`}>
                <input type="checkbox" checked={on} onChange={() => setArmy(on ? army.filter((x) => x !== id) : army.length < max ? [...army, id] : army)} />
                <span className="flex-1 truncate">{unitName(id)}</span>
                <span className="text-[10px] text-slate-500">{v ? (v.fallen ? L('reemplazo', 'replacement') : RANKS[rankOf(v.xp)]) : L('asedio', 'siege')}</span>
              </label>
            );
          })}
        </div>
        <div className="mt-3 text-[11px] uppercase tracking-wider text-slate-400">{L('Cómo se libra', 'Battle mode')}</div>
        <div className="mt-1 grid grid-cols-2 gap-1">
          {(Object.keys(modes) as BMode[]).map((m) => (
            <button key={m} onClick={() => setMode(m)} className={`rounded border px-2 py-1 text-left ${mode === m ? 'border-amber-400/70 bg-amber-950/40' : 'border-white/10 hover:bg-white/5'}`}>
              <div className="font-bold">{modes[m].name}</div>
              <div className="text-[11px] text-slate-400">{modes[m].text}</div>
            </button>
          ))}
        </div>
        <div className="mt-2 text-[11px] text-slate-500">
          {kind === 'asalto'
            ? L('Si ganas, el sistema es tuyo. Si pierdes, pierdes la mitad de las escuadras.', 'If you win, the system is yours. If you lose, you lose half the squads.')
            : L('Si ganas, capturas la nave. Si pierdes, tus escuadras no vuelven.', 'If you win, you capture the ship. If you lose, your squads do not return.')}{' '}
          {L('Los caídos de tu legión caen de verdad.', 'The fallen of your legion fall for good.')}
        </div>
        {err && <div className="mt-2 text-red-300">{err}</div>}
        <div className="mt-3 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-lg px-3 py-1.5 text-slate-400 hover:bg-white/10">
            {L('Cancelar', 'Cancel')}
          </button>
          <button onClick={go} className="rounded-lg bg-red-700 px-4 py-1.5 font-bold uppercase tracking-wider hover:bg-red-600">
            {L('¡Al ataque!', 'Attack!')}
          </button>
        </div>
      </div>
    </div>
  );
}

function LanePanel({ g, l }: { g: GState; l: Lane }) {
  const gal = galaxy(g);
  const st = LANE_STYLE[l.kind];
  return (
    <div className="space-y-1.5 text-[12px]">
      <div className="font-display text-lg font-bold uppercase" style={{ color: st.color }}>
        {st.name}
      </div>
      <div className="text-slate-400">
        {gal.byId[l.a].name} ⇄ {gal.byId[l.b].name} · {Math.round(l.len / 10)} {L('parsecs', 'parsecs')}
      </div>
      <div>{st.text}</div>
      <div>
        🚨 {L('Alarma:', 'Alarm:')} <b>{ALARM_NAME[l.alarm]}</b> ({l.alarm}/3) <span className="text-slate-500">— {L('cuánto sube la Amenaza imperial si la usas', 'how much Imperial Threat rises if you use it')}</span>
      </div>
      <div>
        ☠ {L('Nivel de Amenaza de la ruta:', 'Lane danger level:')} <b>{l.danger}/10</b> <span className="text-slate-500">— {L('los convoyes civiles solo zarpan si tu Armada lo supera (fase D)', 'civilian convoys only sail if your Firepower exceeds it')}</span>
      </div>
    </div>
  );
}

// ───────── Circe ─────────
function CirceChat({ onDelegation, onOperations, big, meeting, answer }: { onDelegation: (fac: import('./galaxia/diplomacia').Rival) => void; onOperations: () => void; big?: boolean; meeting?: Meeting; answer?: string }) {
  const [busy, setBusy] = useState(false);
  const g = gstate()!;
  const chat = consejo(g as never);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  // al abrir y con cada mensaje, al final de la conversación (moviendo solo la caja del chat, no el panel)
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [chat.length, busy]);
  const send = async (q: string) => {
    const t = q.trim();
    if (!t || busy) return;
    setBusy(true);
    const r = await circeTalk(t, meeting ? { id: meeting.id, event: meeting.text, answer } : undefined).finally(() => setBusy(false));
    if (!r) return;
    const said = consejo((gstate() ?? g) as never).at(-1);
    // los planes largos, en trozos (la voz no lee más de 1500 caracteres de una vez)
    if (r.length > 900) speakLong(r, 'circe');
    else speakMsg(said && said.who === 'circe' ? said : { text: r }, 'circe');
  };
  const mood = circeMood(g);
  return (
    <div className={big ? 'grid h-full grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] grid-rows-[auto_minmax(0,1fr)_auto] gap-x-5' : 'flex h-full flex-col'}>
      <div className="col-start-1 row-start-1 mb-2 rounded-lg border border-fuchsia-700/40 bg-fuchsia-950/20 p-2 text-[11px]" data-tour="circe-moral">
        <div className="mb-1.5 flex items-center gap-3">
          <Foto dir="retratos" k="circe" sign={<span className="text-3xl">🜏</span>} name="Circe" className="h-20 w-20 shadow-[0_0_18px_rgba(217,70,239,0.45)]" round />
          <div>
            <div className="font-display text-lg font-bold uppercase tracking-wider text-fuchsia-200">Circe</div>
            <div className="text-slate-400">{L('Forjada con magia oscura y código binario', 'Forged with dark magic and binary code')}</div>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-bold text-fuchsia-200">{L('Tu hija y lugarteniente', 'Your daughter and lieutenant')}</span>
          <span className="text-slate-400" title={L('Cuanto más habláis, más pesa cada conversación', 'The more you talk, the deeper every conversation runs')}>
            🗣 {bondLabel(mood.bond.depth)}
          </span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <span className="text-slate-300">{L('Moral', 'Morale')}</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{ width: `${Math.max(3, mood.moral)}%`, background: mood.moral >= MORALE_HIGH ? '#e879f9' : mood.moral <= MORALE_LOW ? '#ef4444' : '#a78bfa' }}
            />
          </div>
          <span className="font-mono text-fuchsia-100">
            {mood.moral} · {moraleLabel(mood.moral)}
          </span>
        </div>
        {mood.alma && <AlmaBar alma={mood.alma} ficha={CIRCE} color="#e879f9" />}
        <div className="mt-1 text-slate-400">
          {mood.moral >= MORALE_HIGH
            ? L(
                `En las batallas que dirige ella (película o 2 contra 2): +1 OC y +1 al Liderazgo para tus unidades; al instante, +${Math.round(moraleBonus(g) * 100)} %.`,
                `In battles she commands (movie or 2 vs 2): +1 OC and +1 Leadership for your units; in instant resolve, +${Math.round(moraleBonus(g) * 100)}%.`,
              )
            : mood.moral <= MORALE_LOW
              ? L(
                  `Con la moral baja, sus tropas flaquean: −1 al Liderazgo; al instante, ${Math.round(moraleBonus(g) * 100)} %. Habla con ella antes de mandarla a la batalla.`,
                  `With low morale, her troops falter: −1 Leadership; in instant resolve, ${Math.round(moraleBonus(g) * 100)}%. Talk to her before sending her into battle.`,
                )
              : L(
                  `Súbele la moral hasta ${MORALE_HIGH} antes de dejarla dirigir una batalla: consúltale el turno, compártele tus planes, anímala. Sin trato, se enfría.`,
                  `Raise her morale to ${MORALE_HIGH} before letting her lead a battle: ask her about the turn, share your plans, encourage her. Without contact, she grows distant.`,
                )}
        </div>
      </div>
      <div ref={box} className={`col-start-1 row-start-2 min-h-0 flex-1 space-y-1.5 overflow-y-auto ${big ? 'text-[14px]' : ''}`}>
        {chat.length === 0 && (
          <div className="text-[12px] text-slate-400">
            {L(
              'Discute con ella qué hacer este turno, pregúntale por dónde explorar o qué rutas evitar… o simplemente cómo está.',
              'Discuss what to do this turn, ask where to explore or which lanes to avoid… or simply how she is doing.',
            )}
          </div>
        )}
        {chat.map((m, i) => (
          <div
            key={i}
            className={`text-[13px] ${m.who === 'rey' ? 'text-right text-red-200' : 'text-fuchsia-100'} ${m.audiencia ? 'rounded border border-fuchsia-500/50 bg-fuchsia-950/40 p-1.5' : ''}`}
          >
            {m.audiencia && <div className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-300">🜏 {L(`Te pide audiencia · turno ${m.turn}`, `Requests an audience · turn ${m.turn}`)}</div>}
            <div className={`flex items-start gap-1.5 ${m.who === 'rey' ? 'flex-row-reverse' : ''}`}>
              <Foto
                dir="retratos"
                k={m.who === 'rey' ? 'rey' : 'circe'}
                sign={<span className="text-[13px]">{m.who === 'rey' ? '👑' : '🜏'}</span>}
                name={m.who === 'rey' ? L('El Rey Anarquista', 'The Anarchist King') : 'Circe'}
                className="mt-0.5 h-7 w-7"
                round
                label={false}
              />
              <span className="min-w-0 flex-1 whitespace-pre-line">
                {m.who === 'circe' && m.tono && m.tono !== 'neutral' && (
                  <span className="mr-1 text-[10px]">
                    <TonoTag tono={m.tono} />
                  </span>
                )}
                <ConDama text={m.text} />
                {m.who === 'circe' && <SecretoNota id={m.secreto} ficha={CIRCE} />}
              </span>
            </div>
          </div>
        ))}
        <CirceIntel g={g} />
        {mood.mision && (
          <div className="rounded border border-amber-500/50 bg-amber-950/30 p-1.5 text-[12px]">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
              {L('Misión de Circe', "Circe's Mission")} ·{' '}
              {mood.mision.state === 'propuesta'
                ? L('propuesta', 'proposed')
                : mood.mision.state === 'aceptada'
                  ? L('aceptada', 'accepted')
                  : mood.mision.state === 'cumplida'
                    ? L('cumplida', 'completed')
                    : mood.mision.state === 'rechazada'
                      ? L('rechazada', 'declined')
                      : L('expirada', 'expired')}
              {mood.mision.state === 'aceptada' && mood.mision.until !== undefined && ` · ${L(`quedan ${Math.max(0, mood.mision.until - g.turn)} turnos`, `${Math.max(0, mood.mision.until - g.turn)} turns left`)}`}
              {mood.mision.state === 'propuesta' && mood.mision.spec && ` · ${L(`plazo ${mood.mision.spec.plazo} turnos`, `deadline ${mood.mision.spec.plazo} turns`)}`}
            </div>
            <div className="text-amber-100">{mood.mision.text}</div>
            {(mood.mision.state === 'propuesta' || mood.mision.state === 'aceptada') && (
              <div className="text-[10px] text-slate-400">
                {L(
                  `Si la cumplís: moral +10 y ${CIRCE_REWARD_GOLD.toLocaleString('es-ES')} de oro. Si vence el plazo: moral −6.`,
                  `If completed: morale +10 and ${CIRCE_REWARD_GOLD.toLocaleString('en-US')} gold. If deadline expires: morale −6.`,
                )}
              </div>
            )}
            {mood.mision.state === 'propuesta' && (
              <div className="mt-1 flex gap-1">
                <button
                  onClick={() => (answerMission(true), void send(L('Acepto tu misión, hija. Adelante.', 'I accept your mission, daughter. Proceed.')))}
                  disabled={busy}
                  className="rounded bg-emerald-700 px-2 py-0.5 font-bold hover:bg-emerald-600 disabled:opacity-40"
                >
                  {L('Aceptar', 'Accept')}
                </button>
                <button
                  onClick={() => (answerMission(false), void send(L('No, esa misión no. Ahora no es el momento.', 'No, not that mission. Now is not the time.')))}
                  disabled={busy}
                  className="rounded bg-red-800 px-2 py-0.5 font-bold hover:bg-red-700 disabled:opacity-40"
                >
                  {L('Rechazar', 'Decline')}
                </button>
              </div>
            )}
          </div>
        )}
        {busy && <div className="animate-pulse text-[12px] text-fuchsia-300/70">{L('Circe piensa…', 'Circe is thinking…')}</div>}
        <div ref={end} />
      </div>
      <div className="col-start-1 row-start-3 mt-2 flex flex-wrap gap-1">
        {[
          L('¿Qué hacemos este turno, hija?', 'What should we do this turn, daughter?'),
          L('¿Por dónde exploro?', 'Where should I explore?'),
          L('¿Cómo estás? ¿Cómo está la legión?', 'How are you? How is the legion?'),
          L('Vas a dirigir la próxima batalla: confío en ti.', 'You will command the next battle: I trust you.'),
        ].map((q) => (
          <button
            key={q}
            disabled={busy}
            onClick={() => void send(q)}
            className="rounded-full border border-fuchsia-400/40 px-2 py-0.5 text-[11px] text-fuchsia-200 hover:bg-fuchsia-900/40 disabled:opacity-40"
          >
            {q}
          </button>
        ))}
      </div>
      {/* 🏛 la sala de gobierno y la caja de escribir, siempre abajo */}
      <div className={big ? 'col-start-2 row-span-3 row-start-1 min-h-0 overflow-y-auto' : 'mt-2'}>
        <SalaGobierno g={g} busy={busy} big={big} dialogue={circeOrderDialogue(g, meeting?.id)} onDiscuss={(text) => void send(text)} onDelegation={onDelegation} onOperations={onOperations} />
      </div>
    </div>
  );
}

type Menu = 'estado' | 'recursos' | 'flotas' | 'leyenda' | 'parte';
const MENUS: { id: Menu; label: string; w: number }[] = [
  { id: 'estado', get label() { return L('⚑ Estado', '⚑ Status'); }, w: 340 },
  { id: 'recursos', get label() { return L('⛁ Recursos', '⛁ Resources'); }, w: 320 },
  { id: 'flotas', get label() { return L('🚀 Flotas', '🚀 Fleets'); }, w: 420 },
  { id: 'leyenda', get label() { return L('🗺 Leyenda', '🗺 Legend'); }, w: 460 },
  { id: 'parte', get label() { return L('📜 Parte', '📜 Log'); }, w: 540 },
];

export default function Galaxia({ onClose, onLaunch }: { onClose: () => void; onLaunch: (over: Partial<BattleConfig>) => void }) {
  useTick();
  useLang();
  const g = gstate()!;
  const gal = galaxy(g);
  const home = gal.byId[gal.home];
  const [view, setView] = useState<View>(() => ({ w: 760, x: home.x - 380, y: home.y - 380 * ASPECT }));
  const [sys, setSys] = useState<string | null>(null); // sistema abierto (mapa orbital)
  const [body, setBody] = useState<string | null>(null);
  const [lane, setLane] = useState<Lane | null>(null);
  const [fleet, setFleet] = useState<string | null>(null);
  const [aim, setAim] = useState<{ id: string; kind: 'move' | 'convoy' | 'parada' | 'puerta'; a?: string } | null>(null);
  const [trato, setTrato] = useState<string | null>(null);
  const [prep, setPrep] = useState<{ kind: BKind; fleet: string; patrol?: string } | null>(null);
  const [viewNaval, setViewNaval] = useState<NavalRecord | null>(null);
  const [navFrom, setNavFrom] = useState<number | undefined>(undefined);
  // al volver del tablero tras un asalto en plena batalla naval, la batalla sigue donde se quedó
  useEffect(() => {
    const id = fl(g).navalReplay;
    if (!id) return;
    fl(g).navalReplay = undefined;
    const r = fl(g).naval?.find((x) => x.id === id);
    if (r) (setNavFrom(r.resumeAt), setViewNaval({ ...r }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [intro, setIntro] = useState(false);
  const [empireo, setEmpireo] = useState(false);
  const [techFocus, setTechFocus] = useState<string | undefined>();
  // un 🔒 de cualquier menú abre el Empíreo en la tecnología que lo desbloquea
  useEffect(() => {
    const on = (ev: Event) => {
      setTechFocus((ev as CustomEvent<string>).detail);
      setEmpireo(true);
    };
    window.addEventListener(TECH_EVENT, on);
    return () => window.removeEventListener(TECH_EVENT, on);
  }, []);
  const [gobierno, setGobierno] = useState(false);
  const [operations, setOperations] = useState(false);
  const [roomBrief, setRoomBrief] = useState<DecisionRoom>();
  const [becquer, setBecquer] = useState(false);
  const [trono, setTrono] = useState(false); // ♛ la Sala de gobierno en grande: el Trono Anarquista
  const [palacio, setPalacio] = useState(false); // 🏰 el palacio: la partida se juega como un cuento (el mapa es la mesa de mando)
  const [prologo, setPrologo] = useState<null | 'nueva' | 'recuerdo'>(null); // 📖 el prólogo del cuento (cruzada nueva) o su recuerdo
  const [cuartel, setCuartel] = useState(false);
  const [asamblea, setAsamblea] = useState(false); // 🏛 la Asamblea viva (escena del cuento) // 🜏 el Cuartel de la Legión: Circe en su estancia
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [storyOpen, setStoryOpen] = useState(false);
  const [audienceAnswer, setAudienceAnswer] = useState<string>();
  const [sala0, setSala0] = useState<'charla' | 'banquete' | 'jardin' | 'aposentos' | 'duelo'>('charla');
  const [pick0, setPick0] = useState<Quien | undefined>(); // 🛎 el huésped que el Rey lleva a la sala
  const [guerra, setGuerra] = useState(false);
  const [intel, setIntel] = useState(false);
  useEffect(() => {
    const on = () => setGuerra(true);
    window.addEventListener('aw-guerra', on);
    return () => window.removeEventListener('aw-guerra', on);
  }, []);
  const [comms, setComms] = useState(false);
  const [delegation, setDelegation] = useState<import('./galaxia/diplomacia').Rival | undefined>();
  const [freshNaval, setFreshNaval] = useState<NavalRecord[]>([]);
  // las batallas navales del turno se reproducen solas, una tras otra (también mientras deliberan los imperios)
  const [navQ, setNavQ] = useState<NavalRecord[]>([]);
  const [side, setSide] = useState<'circe' | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [menuX, setMenuX] = useState(0);
  const [templo, setTemplo] = useState(false);
  const aud = audience(g);
  const [cogLine, setCogLine] = useState<string | null>(null);
  const [cogOpen, setCogOpen] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [notes, setNotes] = useState<string[]>([]);
  const pending = pendingBattle(g);
  const battleBlock = pending && pendingBattleError(g, pending);
  const navalPause = fl(g).naval?.find((rec) => rec.pausa);
  const openNavalPause = (rec: NavalRecord) => {
    setNavFrom(rec.pausa?.t);
    setViewNaval(rec);
  };
  // al volver de una batalla (o al cargar) puede haber caído una gesta: los dioses se manifiestan
  useEffect(() => {
    const n = hitosCheckNow(g);
    if (n.length) setNotes((x) => [...x, ...n]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [music, setMusicOn] = useState(sfx.isMusicOn());
  const [voiceOk, voiceOn] = useVoice();
  const btns = useRef<Record<string, HTMLButtonElement | null>>({});
  const s = sys ? gal.byId[sys] : null;
  const ex = new Set(g.explored);
  const econ = economy(g);
  const openMenu = (m: Menu | null) => {
    setMenu(m);
    if (!m) return;
    const b = btns.current[m]?.getBoundingClientRect();
    const w = Math.min(MENUS.find((x) => x.id === m)!.w, window.innerWidth - 16);
    setMenuX(Math.max(8, Math.min(window.innerWidth - w - 8, b ? b.left : 8)));
  };
  // cruzada nueva → turbotutorial (siempre, en cada cruzada nueva); cruzada empezada → informe de situación de la Cogitadora
  const [informe, setInforme] = useState(false);
  const [delib, setDelib] = useState<Delib | null>(null);
  const [won, setWon] = useState<ReturnType<typeof pol>['missions']>([]);
  useEffect(() => {
    const g0 = gstate() as (GState & { tuto?: boolean; prologoIni?: boolean; prologoFin?: boolean }) | null;
    if (!g0) return;
    if (g0.tuto && g0.prologoIni && !g0.prologoFin && g0.turn <= 1 && !cuento(g0).prologo) {
      setPrologo('nueva'); // el prólogo se interrumpió (recarga o cierre): se retoma; solo omitirlo o terminarlo lo da por visto
      setPalacio(true);
    } else if (!g0.tuto && g0.turn <= 1) {
      g0.tuto = true;
      g0.prologoIni = true;
      saveG();
      localStorage.setItem(TOUR_KEY, '1');
      setPrologo('nueva'); // 📖 el cuento empieza con el desayuno y la Asamblea; después, el tutorial
      setPalacio(true);
    } else {
      g0.tuto = true;
      setPalacio(true); // lo primero: el palacio (el informe de la Cogitadora sale al bajar a la mesa de mando)
      setInforme(true);
    }
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      // Ctrl+Z: deshace el último desplazamiento de la flota abierta
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && fleet && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        const fo_ = fleetById(g, fleet);
        if (fo_ && !undoBlock(g, fo_)) {
          e.preventDefault();
          undoMove(fleet);
          sfx.click();
          setNotes([L(`↶ ${fo_.name} vuelve a ${gal.byId[fo_.at].name}.`, `↶ ${fo_.name} returns to ${gal.byId[fo_.at].name}.`)]);
        }
        return;
      }
      if (e.key !== 'Escape') return;
      const encima = becquer || intel || empireo || gobierno || cogOpen || prologo;
      if (trono && !encima) setTrono(false);
      else if (cuartel && !encima) (setCuartel(false), setMeeting(null));
      else if (aim) setAim(null);
      else if (menu) setMenu(null);
      else if (fleet) setFleet(null);
      else if (sys) setSys(null);
      else if (lane || side) (setLane(null), setSide(null));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [menu, sys, lane, side, aim, fleet, g, gal, trono, cuartel, becquer, intel, empireo, gobierno, cogOpen, prologo]);
  // al cerrar la capa de arriba el foco vuelve al control que la abrió
  const capaAbierta = trono || cuartel || becquer || intel || empireo || gobierno || cogOpen || !!prologo;
  const foco = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (capaAbierta) foco.current = document.activeElement as HTMLElement | null;
    else if (foco.current?.isConnected) foco.current.focus?.();
  }, [capaAbierta]);
  const pick = (id: string) => {
    if (aim?.kind === 'puerta') {
      const err = warpJump(aim.id, id);
      setAim(null);
      if (!err) sfx.click('build');
      setNotes([err ?? L(`🌌 La flota cruza la Puerta Disforme y aparece en ${gal.byId[id].name}. La puerta tarda ${GATE_COOLDOWN} turnos en recargarse.`, `🌌 The fleet passes through the Warp Gate and emerges at ${gal.byId[id].name}. The gate needs ${GATE_COOLDOWN} turns to recharge.`)]);
      return;
    }
    if (aim?.kind === 'parada') {
      const err = addConvoyStop(aim.id, id);
      setAim(null);
      setNotes([err ?? L(`🚚 Tercera parada: ${gal.byId[id].name}. La ruta da la vuelta entera y lleva a cada parada lo que le falta.`, `🚚 Third stop: ${gal.byId[id].name}. The route now loops, bringing each stop what it lacks.`)]);
      return;
    }
    if (aim) {
      if (aim.kind === 'convoy' && !aim.a) {
        if (ownerOf(g, id) !== 'anarquia' && !isSite(g, id)) return setNotes([L('📦 El convoy une sectores tuyos, atalayas o puestos: elige uno de ellos.', '📦 Convoys link your sectors, watchtowers or outposts: pick one of them.')]);
        setAim({ ...aim, a: id });
        return;
      }
      if (aim.kind === 'convoy' && aim.a === id) return setNotes([L('📦 Elige un segundo sector distinto del primero.', '📦 Pick a second sector different from the first.')]);
      // convoy hacia un aliado: se abre la negociación
      if (aim.kind === 'convoy' && allyOf(g, id)) {
        const err = setAllyConvoy(aim.id, aim.a!, id);
        const fid = aim.id;
        setAim(null);
        if (err) return setNotes([err]);
        setTrato(fid);
        return;
      }
      const err = aim.kind === 'move' ? moveFleet(aim.id, id) : setConvoy(aim.id, aim.a!, id);
      if (!err && aim.kind === 'move' && mega(g).auto.includes(aim.id)) toggleAuto(aim.id); // dirigida a mano: sale del automático
      if (!err && aim.kind === 'move' && isHunting(g, aim.id)) toggleHunt(aim.id); // y de la caza
      setAim(null);
      setNotes([
        err ??
          (aim.kind === 'move'
            ? L(
                `➤ Rumbo fijado a ${gal.byId[id].name}: ${((t) => (t === 1 ? 'llega este turno' : `${t} turnos de viaje`))(((f_) => etaTurns(g, f_, f_.path, moveLeft(g, f_)))(fleetById(g, aim.id)!))}. Otro clic en el destino para desplazarla ya.`,
                `➤ Course set to ${gal.byId[id].name}: ${((t) => (t === 1 ? 'arrives this turn' : `${t} turns of travel`))(((f_) => etaTurns(g, f_, f_.path, moveLeft(g, f_)))(fleetById(g, aim.id)!))}. Click the destination again to move now.`,
              )
            : L(
                `📦 Ruta de convoy ${gal.byId[aim.a!].name} ⇄ ${gal.byId[id].name}: llevará y traerá solo lo que sobra y lo que falta.`,
                `📦 Convoy route ${gal.byId[aim.a!].name} ⇄ ${gal.byId[id].name}: will shuttle only surpluses and shortages.`,
              )),
      ]);
      return;
    }
    // con una flota tuya seleccionada, el clic izquierdo en otro sistema fija el rumbo directamente
    const fsel = fleet ? fleetById(g, fleet) : undefined;
    // un convoy (o una nave científica en automático) no se desvía por un clic: se abre el sistema; para cambiarle la ruta, ■ Parar o ➤ Mover
    if (fsel && fsel.at !== id && (fsel.convoy || mega(g).auto.includes(fsel.id) || isHunting(g, fsel.id))) {
      setNotes([
        fsel.convoy
          ? L(`🔒 ${fsel.name} tiene una ruta de convoy y no se desvía con un clic. Para cambiarla: «■ Parar» o «➤ Mover» en su ficha.`, `🔒 ${fsel.name} runs a convoy route and won't divert on a click. To change it: “■ Stop” or “➤ Move” on its card.`)
          : isHunting(g, fsel.id)
            ? L(`🔒 ${fsel.name} está cazando piratas. Para dirigirla tú: apaga «☠ Caza-piratas» o usa «➤ Mover».`, `🔒 ${fsel.name} is hunting pirates. To steer it yourself: turn off “☠ Pirate hunt” or use “➤ Move”.`)
            : L(`🔒 ${fsel.name} va en automático. Para dirigirla tú: apaga «🛰 Automático» o usa «➤ Mover».`, `🔒 ${fsel.name} is on automatic. To steer it yourself: turn off “🛰 Automatic” or use “➤ Move”.`),
      ]);
      setFleet(null);
      setSys(id);
      setBody(null);
      setLane(null);
      setMenu(null);
      return;
    }
    // segundo clic (o doble clic) en el destino ya fijado: se desplaza ya
    if (fsel && fsel.at !== id && fsel.path.at(-1) === id) {
      const r = moveNow(fsel.id);
      sfx.click(r.err ? 'deny' : 'build');
      setNotes(r.err ? [`⚠ ${r.err}`] : [movedText(g, fleetById(g, fsel.id) ?? fsel), ...r.notes]);
      return;
    }
    if (fsel && fsel.at !== id) {
      const wasConvoy = !!fsel.convoy;
      const err = moveFleet(fsel.id, id);
      if (err) return setNotes([`⚠ ${err}`]);
      const f2 = fleetById(g, fsel.id)!;
      const t = etaTurns(g, f2, f2.path, moveLeft(g, f2));
      sfx.click('build');
      setNotes([
        L(
          `➤ ${f2.name} pone rumbo a ${gal.byId[id].name}: ${f2.path.length} salto${f2.path.length === 1 ? '' : 's'}, ${t === 1 ? 'llega este turno' : `tardará ${t} turnos en llegar`}.${t >= 3 ? ' ⚠ Es lejos: por el camino puede cambiar mucho la situación.' : ''} ${wasConvoy ? ' 🚚 Su ruta de suministro queda cancelada.' : ''} ${moveLeft(g, f2) > 1e-6 ? 'Otro clic en el destino (o doble clic) para desplazarla ya; si no, se mueve al acabar el turno.' : 'Ya ha gastado su movimiento de este turno: sigue el turno que viene.'} (Clic derecho para soltar la flota.)`,
          `➤ ${f2.name} sets course for ${gal.byId[id].name}: ${f2.path.length} jump${f2.path.length === 1 ? '' : 's'}, ${t === 1 ? 'arrives this turn' : `will take ${t} turns`}.${t >= 3 ? ' ⚠ Long journey: much can change along the way.' : ''} ${wasConvoy ? ' 🚚 Its supply route is canceled.' : ''} ${moveLeft(g, f2) > 1e-6 ? 'Click the destination again (or double-click) to move now; otherwise it moves at turn end.' : 'Movement already spent this turn: it continues next turn.'} (Right-click to release the fleet.)`,
        ),
      ]);
      return;
    }
    setFleet(null);
    setSys(id);
    setBody(null);
    setLane(null);
    setMenu(null);
  };
  const [multi, setMulti] = useState<string[]>([]);
  const pickFleet = (id: string, add?: boolean) => {
    if (add) {
      // Ctrl + clic: arma un conjunto concreto de flotas (la abierta entra la primera)
      setMulti((m) => {
        const base = m.length ? m : fleet && fleet !== id ? [fleet] : [];
        return base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
      });
      return;
    }
    setMulti([]);
    setFleet(id);
    setSys(null);
    setLane(null);
    setMenu(null);
    setSide(null);
  };
  /** Clic derecho: deshace por capas (rumbo o convoy a medias → selección múltiple → flota abierta → ruta o cuerpo celeste). */
  const cancelSel = () => {
    if (aim) setAim(null);
    else if (multi.length) setMulti([]);
    else if (fleet) setFleet(null);
    else if (lane) setLane(null);
    else if (body) setBody(null);
    else return;
    sfx.click('deny');
  };
  const fo = fleet ? fleetById(g, fleet) : undefined;
  const zoomBy = (k: number) => setView((v) => zoomView(v, k, v.x + v.w / 2, v.y + (v.w * ASPECT) / 2));
  const homeView = () => setView({ w: 760, x: home.x - 380, y: home.y - 380 * ASPECT });

  const nameOf = (id: string) => gal.byId[id]?.name ?? id;
  const lead = g.turn <= 2 ? [...nearIds(g, 2).keys()].find((id) =>
    g.explored.includes(id) && ownerOf(g, id) === 'libre' && !isSurveyed(g, id) && !probeBlock(g, id)) : undefined;
  const calls = [...openingMeetings(g, nameOf, lead), ...convoyMeetings(g, nameOf)];
  const circeCall = circeMood(g).unread ? consejo(g).filter((m) => m.audiencia && m.who === 'circe').at(-1) : undefined;
  if (circeCall) calls.push({
    id: `circe-${circeCall.turn}`, who: 'Circe', room: 'cuartel', regular: true,
    title: L('Petición de audiencia', 'Audience request'), text: circeCall.text,
  });
  const meetings = pendingMeetings(g, calls);
  const attend = (m: Meeting) => {
    setMenu(null);
    setSide(null);
    setPalacio(true);
    resetCirceAudience(g, m.id);
    setMeeting(m);
    setAudienceAnswer(undefined);
    setStoryOpen(true);
  };
  const finishAudience = (m: Meeting, answer?: string) => {
    updateMeeting(g, m.id, 'seen');
    if (m.regular) circeMood(g).unread = false;
    apunta(g, L(`Audiencia con ${meetingName(m)}: ${m.title}.`, `Audience with ${meetingName(m)}: ${m.title}.`));
    marcaHablado(g, meetingPlace(m));
    setAudienceAnswer(answer);
    setStoryOpen(false);
    if (m.room === 'asamblea') setAsamblea(true);
    else if (m.room === 'cuartel') setCuartel(true);
    else setMeeting(null);
  };
  const intercom = <Intercom day={g.turn} meetings={meetings}
    initialOpen={g.turn === 1 && meetings.some((m) => m.id === DAWN_MEETING)}
    onMeet={attend} onLater={(m) => {
      updateMeeting(g, m.id, 'later');
      if (m.id === DAWN_MEETING) apunta(g, L('La Dama deja una hoja doblada para mañana: «La otra versión de la aclamación».', 'The Lady leaves a folded page for tomorrow: “The other account of the acclamation.”'));
      saveG();
    }} />;
  const meetingDestination = meeting?.destination ? gal.byId[meeting.destination] : undefined;
  const dossier = circeDossier(g);
  const probeCommitment = promisedProbe(g);
  const pendingOps = dossier ? dossier.items.filter((item) => reviewableOperation(g, dossier, item)).length : 0;
  const decisionRoom: DecisionRoom | undefined = intel ? 'inteligencia' : comms ? 'embajadas' : gobierno || asamblea ? 'asamblea'
    : cogOpen || empireo ? 'gabinete' : cuartel || guerra ? 'cuartel' : undefined;
  const roomEntries = decisionRoom ? briefEntries(g).filter((item) => operationRoom(item) === decisionRoom) : undefined;
  const marks = new Map<string, number[]>();
  if (operations && dossier) dossier.items.forEach((item, index) => {
    if (!reviewableOperation(g, dossier, item)) return;
    for (const id of operationSystems(g, item)) marks.set(id, [...(marks.get(id) ?? []), index + 1]);
  });
  const openOperations = () => {
    setTrono(false);
    setCuartel(false);
    setGuerra(false);
    setAsamblea(false);
    setGobierno(false);
    setCogOpen(false);
    setEmpireo(false);
    setComms(false);
    setIntel(false);
    setDelegation(undefined);
    setRoomBrief(undefined);
    setPalacio(false);
    setMeeting(null);
    setSide(null);
    setMenu(null);
    setInforme(false);
    setSys(null);
    setBody(null);
    setFleet(null);
    setLane(null);
    setAim(null);
    setMulti([]);
    setOperations(true);
  };
  const focusOperation = (id: string) => {
    const target = gal.byId[id];
    if (!target || !isExplored(g, id)) return;
    openOperations();
    setView({ w: 760, x: target.x - 520, y: target.y - 380 * ASPECT });
  };
  const visitDecisionRoom = (room: DecisionRoom) => {
    setOperations(false);
    setPalacio(true);
    setRoomBrief(room);
    setCuartel(room === 'cuartel');
    setAsamblea(room === 'asamblea');
    setCogOpen(room === 'gabinete');
    setComms(room === 'embajadas');
    setIntel(room === 'inteligencia');
    if (room !== 'embajadas' && room !== 'inteligencia') marcaHablado(g, ESTANCIAS.find((e) => e.k === room)?.name() ?? room);
  };

  const iconBtn = 'rounded-md px-2 py-1 text-[15px] text-slate-300 hover:bg-white/10';
  return (
    <>
      {decisionRoom && !storyOpen && !prologo && !intro && (roomEntries?.length || (decisionRoom === 'gabinete' && probeCommitment)) && (
        roomBrief === decisionRoom
          ? <OperacionesCirce g={g} room={decisionRoom} onRoom={visitDecisionRoom} onFocus={focusOperation} onClose={() => setRoomBrief(undefined)} />
          : <button onClick={() => setRoomBrief(decisionRoom)} className="fixed right-2 top-20 z-[190] rounded border border-amber-700 bg-[#160c12] px-3 py-1 text-sm font-bold text-amber-200">
              🜏 {roomEntries?.length ? L('Órdenes de esta sala', 'Orders for this room') : L('Compromisos de exploración', 'Exploration commitments')}{dossier && ` · ${roomEntries?.filter((item) => reviewableOperation(g, dossier, item)).length ?? 0}`}
            </button>
      )}
      {templo && aud && (
        <div className="relative z-[150]">
          <Templo
            onClose={() => setTemplo(false)}
            hito={{ title: aud.hito.title, text: aud.hito.text, left: aud.until - g.turn + 1, greeted: hitos(g).greeted === aud.id }}
            onGreeted={() => markGreeted(g)}
          />
        </div>
      )}
      {viewNaval && (
        <NavalViewer
          key={`${viewNaval.id}-${viewNaval.asaltos?.length ?? 0}-${viewNaval.pausa?.t ?? 'result'}`}
          rec={viewNaval}
          from={navFrom}
          onClose={() => {
            const [next, ...rest] = navQ;
            setNavQ(rest);
            setNavFrom(undefined);
            setViewNaval(next ?? null);
          }}
          onDecline={viewNaval.pausa && !pending ? () => {
            if (!confirm(L('¿Continuar sin tomar el puente? No se jugará batalla táctica.', 'Continue without taking the bridge? No tactical battle will be played.'))) return;
            setNotes(declineNavalBoarding(viewNaval.id));
            const rec = fl(g).naval?.find((item) => item.id === viewNaval.id);
            if (rec) { setNavFrom(rec.resumeAt); setViewNaval({ ...rec }); }
          } : undefined}
          onAsalto={
            viewNaval.pausa && !pending && viewNaval.ours.fid && fleetById(g, viewNaval.ours.fid)
              ? (how, salto) => {
                  const r = viewNaval;
                  const fid = r.ours.fid!;
                  const key = NAVAL + r.id + (salto ? '!' : '');
                  if (how === 'tablero') {
                    // a elegir unidades y modo (tú, 2 contra 2, película de Circe o al instante); la batalla espera
                    setViewNaval(null);
                    setPrep({ kind: 'abordaje', fleet: fid, patrol: key });
                    return;
                  }
                  const f = fleetById(g, fid)!;
                  const army = legionArmy(g, f).filter((id) => !isFallen(id)).concat(armyPool().filter((id) => !isFallen(id))).filter((id, i, a) => a.indexOf(id) === i).slice(0, maxArmy(f));
                  const res = prepareBattle('abordaje', fid, army, 'instante', key);
                  setNotes([...(res.notes ?? []), ...(res.error ? [res.error] : [])]);
                  fl(g).navalReplay = undefined;
                  const nr = fl(g).naval?.find((x) => x.id === r.id);
                  if (nr) (setNavFrom(nr.resumeAt), setViewNaval({ ...nr }));
                }
              : undefined
          }
        />
      )}
      {aim && !palacio && !turbo && <DestinoTeclado systems={gal.systems} onPick={pick} onCancel={cancelSel} />}
      {!operations && !palacio && !sys && !fleet && !lane && <PrimerosPasos g={g} onNotes={(n) => setNotes(n)} />}
      {informe && !turbo && !trono && !palacio && !prologo && <InformeSituacion g={g} onClose={() => setInforme(false)} />}
      {trato && <ComercioAliado fleetId={trato} onClose={() => setTrato(null)} />}
      <DecisionModals g={g} delib={delib} won={won} onWon={() => setWon([])} quiet={operations || turbo || informe || empireo || trono || palacio || !!prologo} onEmpireo={() => setEmpireo(true)} />
      {trono && (
        <div className="fixed inset-0 z-[165] flex items-center justify-center bg-black/80 p-3" onClick={() => setTrono(false)}>
          <div
            className="relative flex h-[94vh] w-[min(1640px,100%)] flex-col overflow-hidden rounded-xl border-2 border-red-800/70 bg-[#0B0405] text-slate-100 shadow-[0_0_60px_rgba(185,28,28,0.35)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* la sala del trono: «Ni dios, ni señor, ni rey — sólo el Caos» */}
            <div className="pointer-events-none absolute inset-0 bg-cover bg-center" style={{ backgroundImage: 'url(/art/trono_anarquista.jpg)' }} />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-black/60 to-black/85" />
            <div className="relative flex items-center gap-3 border-b border-red-900/60 px-5 py-3">
              <span className="text-3xl">♛</span>
              <div>
                <div className="font-display text-2xl font-bold uppercase tracking-widest text-red-300">{L('El Trono Anarquista', 'The Anarchist Throne')}</div>
                <div className="text-[12px] text-slate-400">{L('Sala de gobierno · aquí nadie manda, salvo cuando hace falta hierro contra el Imperio', 'Government chamber · nobody rules here, except when iron is needed against the Imperium')}</div>
              </div>
              <button onClick={() => setTrono(false)} className="ml-auto rounded px-3 py-1 font-display text-sm font-bold uppercase tracking-wider text-slate-300 ring-1 ring-white/15 hover:bg-white/10">
                {L('Levantarse ✕', 'Rise ✕')}
              </button>
            </div>
            <div className="relative grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto p-3 sm:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] sm:grid-rows-[minmax(0,1fr)] sm:gap-5 sm:overflow-visible sm:p-5">
              {/* 📊 la vista rápida: todo de un vistazo */}
              <div className="min-h-0 max-h-[45vh] overflow-y-auto pr-1 sm:max-h-none">
                <VistaRapida g={g} onSys={(id) => (setTrono(false), setPalacio(false), setFleet(null), setSys(id))} onFleet={(id) => (setTrono(false), setPalacio(false), setSys(null), setFleet(id))} />
              </div>
              <div className="min-h-[26rem] overflow-hidden sm:min-h-0">
                <CirceChat big onOperations={openOperations} onDelegation={(fac) => (setTrono(false), setDelegation(fac), setComms(true))} />
              </div>
            </div>
          </div>
        </div>
      )}
      {turbo && (
        <TurboTutorial
          ui={{ sys, fleet, empireo, comms, cog: cogOpen, gob: gobierno, war: guerra, intel, becquer }}
          onClose={() => (setTurbo(false), setPalacio(true))}
          onThrone={() => {
            // 🜏 el Trono Anarquista: el panel de Circe con la caja de órdenes lista para escribir
            setTurbo(false);
            setMenu(null);
            (setEmpireo(false), setGobierno(false), setGuerra(false), setComms(false), setCogOpen(false), setIntel(false), setBecquer(false), setSys(null), setFleet(null));
            setSide(null);
            setPalacio(true);
            setTrono(true);
          }}
          nav={(scr) => {
            setMenu(null);
            setEmpireo(scr === 'empireo');
            setGobierno(scr === 'gob');
            setGuerra(scr === 'war');
            setComms(scr === 'comms');
            setCogOpen(scr === 'cog');
            setIntel(scr === 'intel');
            setBecquer(scr === 'becquer');
            setSide(scr === 'circe' ? 'circe' : null);
            setSys(scr === 'sys' ? galaxy(g).home : null);
            setFleet(scr === 'fleet' ? (fl(g).fleets.find((f) => shipCount(f))?.id ?? null) : null);
          }}
        />
      )}
      <CogitadorGalaxia
        hideLauncher={operations}
        onTutorial={() => (setCogOpen(false), setTurbo(true))}
        line={cogLine}
        open={cogOpen}
        setOpen={setCogOpen}
        onGo={(go) => {
          setMenu(null);
          if (go.kind === 'empireo') setEmpireo(true);
          if (go.kind === 'gobierno') setGobierno(true);
          if (go.kind === 'guerra') setGuerra(true);
          else if (go.kind === 'comms') setComms(true);
          else if (go.kind === 'fleet' && go.id) (setSys(null), setFleet(go.id));
          else if (go.kind === 'sys' && go.id) {
            const t = gal.byId[go.id];
            setFleet(null);
            setView((v) => ({ w: Math.min(v.w, 900), x: t.x - Math.min(v.w, 900) / 2, y: t.y - (Math.min(v.w, 900) * ASPECT) / 2 }));
            setSys(go.id);
          }
        }}
      />
      {comms && <ComunicadorPanel g={g} initialFac={delegation} onClose={() => (setComms(false), setDelegation(undefined))} onNotes={(n) => setNotes(n)} />}
      {guerra && <GuerraPanel g={g} onClose={() => setGuerra(false)} onSys={(id) => (setPalacio(false), setFleet(null), setSys(id))} onFleet={(id) => (setGuerra(false), setPalacio(false), setSys(null), setFleet(id))} />}
      {gobierno && <GobiernoPanel g={g} onClose={() => setGobierno(false)} onSys={(id) => (setPalacio(false), setFleet(null), setSys(id))} />}
      {becquer && <BecquerPanel g={g} tab0={sala0} pick0={pick0} onClose={() => (setBecquer(false), setSala0('charla'), setPick0(undefined))} onNotes={(n) => setNotes((x) => [...x, ...n])} />}
      {intel && <InteligenciaPanel g={g} onClose={() => setIntel(false)} onSys={(id) => (setIntel(false), setPalacio(false), setFleet(null), setSys(id))} />}
      {empireo && <EmpireoPanel g={g} focus={techFocus} onClose={() => (setEmpireo(false), setTechFocus(undefined))} onNotes={(n) => setNotes(n)} />}
      {intro && <IntroCruzada onDone={() => (setIntro(false), sfx.sceneMusic('entropy'))} />}
      {prologo && !intro && <Prologo onDone={() => ((g as GState & { prologoFin?: boolean }).prologoFin = true, saveG(), setPalacio(true), setPrologo(null))} />}
      {/* 🏰 el palacio: se empieza aquí; el mapa es la mesa de mando */}
      {palacio && !turbo && (
        <Palacio
          g={g}
          noche={notes}
          intercom={!prologo && !intro && intercom}
          meetings={!prologo && !intro ? meetings : []}
          cubierto={trono || cuartel || becquer || intel || empireo || gobierno || cogOpen || !!prologo || intro}
          onTutorial={!prologo && g.turn === 1 ? () => (setPalacio(false), setTurbo(true)) : undefined}
          onPrologo={() => setPrologo('recuerdo')}
          onMesa={() => setPalacio(false)}
          onSala={(k, q) => {
            marcaHablado(g, L('el palacio, con un huésped', 'the palace, with a guest'));
            setPick0(q);
            setSala0(k);
            setBecquer(true);
          }}
          onGo={(k: Estancia) => {
            setRoomBrief(undefined);
            const pending = meetings.find((m) => meetingDoor(m) === k);
            if (pending) return attend(pending);
            // 📖 entrar donde hay alguien cuenta como parlamentar (la Sala de Inteligencia, no: son informes)
            if (k !== 'inteligencia') marcaHablado(g, ESTANCIAS.find((e) => e.k === k)?.name() ?? k);
            if (k === 'trono') setTrono(true);
            else if (k === 'cuartel') setCuartel(true);
            else if (k === 'gabinete') setCogOpen(true);
            else if (k === 'biblioteca') (setSala0('charla'), setBecquer(true));
            else if (k === 'comedor') (setSala0('banquete'), setBecquer(true));
            else if (k === 'jardin') (setSala0('jardin'), setBecquer(true));
            else if (k === 'aposentos') (setSala0('aposentos'), setBecquer(true));
            else if (k === 'duelos') (setSala0('duelo'), setBecquer(true));
            else if (k === 'embajadas') setComms(true);
            else if (k === 'inteligencia') setIntel(true);
            else if (k === 'templo') setTemplo(true);
            else if (k === 'asamblea') setAsamblea(true);
          }}
        />
      )}
      {asamblea && <AsambleaViva g={g} meeting={meeting ?? undefined} answer={audienceAnswer} onClose={() => (setAsamblea(false), setMeeting(null))} onRegistro={() => setGobierno(true)} />}
      {meeting && storyOpen && <AudienceStory
        key={meeting.id}
        meeting={meeting}
        target={meetingDestination?.name}
        onReply={meeting.who === 'Circe' ? (question, reply) => {
          if (gstate() === g) recordCirceAudience(g, meeting.id, [{ who: 'circe', text: question }, { who: 'rey', text: reply }]);
        } : undefined}
        onReaction={meeting.who === 'Circe' ? (reaction) => {
          if (gstate() === g) recordCirceAudience(g, meeting.id, [{ who: 'circe', text: reaction }]);
        } : undefined}
        onClose={() => (setStoryOpen(false), setMeeting(null))}
        onFinish={(answer) => finishAudience(meeting, answer)}
        onPromise={() => {
          if (!meetingDestination || meeting.id !== DAWN_MEETING || lead !== meetingDestination.id) return false;
          const p = promiseProbe(g, meetingDestination.id);
          if (!p) return false;
          apunta(g, L(
            `Prometió a la Dama lanzar una sonda a ${meetingDestination.name} antes de acabar la jornada ${p.until}.`,
            `Promised the Lady to launch a probe toward ${meetingDestination.name} by the end of day ${p.until}.`,
          ));
          return true;
        }}
      />}
      {/* 🜏 el Cuartel de la Legión: Circe, en su estancia */}
      {cuartel && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/80 p-3" onClick={() => (setCuartel(false), setMeeting(null))}>
          <div className="relative flex h-[90vh] w-[min(860px,100%)] flex-col overflow-hidden rounded-xl border-2 border-fuchsia-800/70 bg-black shadow-[0_0_60px_rgba(168,85,247,0.25)]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 border-b border-fuchsia-900/60 bg-fuchsia-950/30 px-4 py-2">
              <span className="font-display text-lg font-bold uppercase tracking-widest text-fuchsia-200">🜏 {L('Cuartel de la Legión', 'Legion Quarters')}</span>
              <button onClick={() => (setCuartel(false), setMeeting(null))} className="ml-auto rounded border border-white/20 px-3 py-1 text-[12px] hover:bg-white/10">
                {L('Salir ✕', 'Leave ✕')}
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {meeting && <MeetingScene meeting={meeting} showText={false} onMap={meetingDestination && (() => {
                setCuartel(false);
                setMeeting(null);
                setPalacio(false);
                setFleet(null);
                setLane(null);
                setSys(meetingDestination.id);
                setView({ w: 760, x: meetingDestination.x - 380, y: meetingDestination.y - 380 * ASPECT });
              })} />}
              <CirceChat meeting={meeting ?? undefined} answer={audienceAnswer} onOperations={openOperations} onDelegation={(fac) => (setCuartel(false), setMeeting(null), setDelegation(fac), setComms(true))} />
            </div>
          </div>
        </div>
      )}
      {prep && fleetById(g, prep.fleet) && (
        <BattlePrep g={g} kind={prep.kind} f={fleetById(g, prep.fleet)!} patrol={prep.patrol} onClose={() => setPrep(null)} onLaunch={onLaunch} onNotes={(n) => setNotes(n)} />
      )}
      <div inert={palacio || !!prologo || intro} className="fixed inset-0 z-[120] flex flex-col bg-[#0A0405] text-slate-100">
        <div className="relative z-20 flex min-h-11 shrink-0 flex-wrap items-center gap-x-1 gap-y-0.5 border-b border-white/10 bg-[#140A0B] px-2 py-1">
          <div className="mr-2 max-w-[220px] truncate font-display text-sm font-bold uppercase tracking-widest text-red-400" title={temple().name ?? ''}>
            🌌 {temple().name ?? L('Cruzada', 'Crusade')} <span className="ml-1 text-slate-400">T{g.turn}</span>
          </div>
          {MENUS.map((m) => (
            <button
              key={m.id}
              ref={(el) => {
                btns.current[m.id] = el;
              }}
              data-tour={`m-${m.id}`}
              onClick={() => openMenu(menu === m.id ? null : m.id)}
              className={`whitespace-nowrap rounded-md px-2 py-1 text-[12px] font-bold uppercase tracking-wider ${menu === m.id ? 'bg-amber-900/40 text-amber-200' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'}`}
            >
              {m.label} <span className="text-[9px] opacity-60">▾</span>
            </button>
          ))}
          {(dossier || probeCommitment) && <button aria-pressed={operations} onClick={() => operations ? (hush(), setOperations(false)) : openOperations()} className="whitespace-nowrap rounded border border-amber-800/60 px-2 py-1 text-[12px] font-bold text-amber-200 hover:bg-amber-950">
            🜏 {L('Operaciones de Circe', 'Circe’s operations')}{pendingOps > 0 && <span className="ml-1 rounded bg-amber-800 px-1 text-[10px]">{pendingOps}</span>}
          </button>}
          {aud && (
            <button
              onClick={() => (setMenu(null), setTemplo(true))}
              className="animate-pulse whitespace-nowrap rounded-md border border-fuchsia-500/60 bg-fuchsia-950/60 px-2 py-1 text-[12px] font-bold uppercase tracking-wider text-fuchsia-200 hover:bg-fuchsia-900/60"
              title={L(
                `Los Dioses del Caos se manifiestan por tu gesta «${aud.hito.title}». El Templo cierra al acabar el turno ${aud.until}.`,
                `The Chaos Gods manifest for your deed "${aud.hito.title}". The Temple closes at the end of turn ${aud.until}.`,
              )}
            >
              ⛧ {L('Los Dioses te llaman', 'The Gods call')}
            </button>
          )}
          <button
            data-tour="comms"
            onClick={() => (setMenu(null), setComms(true))}
            className="whitespace-nowrap rounded-md px-2 py-1 text-[12px] font-bold uppercase tracking-wider text-orange-300 hover:bg-red-950/50"
          >
            📡 {L('Comunicador', 'Communicator')}
            {pendingCalls(g).length + unreadTalk(g) > 0 && <span className="ml-1 animate-pulse rounded bg-red-600 px-1 text-[10px] text-white">{pendingCalls(g).length + unreadTalk(g)}</span>}
          </button>
          <button
            data-tour="guerra"
            onClick={() => (setMenu(null), setGuerra(true))}
            className="whitespace-nowrap rounded-md px-2 py-1 text-[12px] font-bold uppercase tracking-wider text-red-300 hover:bg-red-950/50"
            title={L('Legiones (creador de ejércitos), taller naval y guarniciones', 'Legions (army builder), naval workshop and garrisons')}
          >
            🛡 {L('Guerra', 'War')}
          </button>
          <button
            data-tour="gobierno"
            onClick={() => (setMenu(null), setGobierno(true))}
            className="whitespace-nowrap rounded-md px-2 py-1 text-[12px] font-bold uppercase tracking-wider text-red-300 hover:bg-red-950/50"
            title={L(
              `Respeto al Rey ${pol(g).respect}/100 · ${Object.keys(pol(g).gov).length} gobernadores · ${pol(g).synd.length} exigencias sindicales`,
              `King's Respect ${pol(g).respect}/100 · ${Object.keys(pol(g).gov).length} governors · ${pol(g).synd.length} union demands`,
            )}
          >
            ⚖ {L('Gobierno', 'Government')}
            {(pol(g).synd.length > 0 || (!!pol(g).assembly.last && pol(g).seen !== pol(g).assembly.last?.turn)) && <span className="ml-1 animate-pulse text-[11px] text-amber-300">●</span>}
          </button>
          <button
            data-tour="palacio"
            onClick={() => (setMenu(null), setSide(null), setSys(null), setFleet(null), setPalacio(true))}
            className="whitespace-nowrap rounded-md bg-red-950/60 px-2 py-1 text-[12px] font-bold uppercase tracking-wider text-red-200 ring-1 ring-red-600/70 hover:bg-red-800/60"
            title={L('Volver al palacio: las estancias, donde se parlamenta con los personajes', 'Back to the palace: the halls where you parley with the characters')}
          >
            🏰 {L('Palacio', 'Palace')}
          </button>
          <button
            data-tour="trono"
            onClick={() => (setMenu(null), setSide(null), setTrono(true))}
            className="whitespace-nowrap rounded-md bg-red-900/40 px-2 py-1 text-[12px] font-bold uppercase tracking-wider text-red-200 ring-1 ring-red-700/60 hover:bg-red-800/60"
            title={L('El Trono Anarquista: la Sala de gobierno en grande, con Circe, la Cogitadora y tus órdenes escritas', 'The Anarchist Throne: the government chamber in full, with Circe, the Cogitator, and your written orders')}
          >
            ♛ {L('Trono', 'Throne')}
          </button>
          <button
            data-tour="becquer"
            onClick={() => (setMenu(null), setBecquer(true))}
            className="whitespace-nowrap rounded-md px-2 py-1 text-[12px] font-bold uppercase tracking-wider text-amber-200 hover:bg-red-950/50"
            title={L('La Dama: charla, rimas y leyendas de tus gestas, su cofre, y las salas del palacio (banquetes, jardín, aposentos, duelos)', 'The Lady: talk, rhymes and legends of your deeds, her chest, and the palace halls (banquets, garden, chambers, duels)')}
          >
            🪶 {L('La Dama', 'The Lady')}
          </button>
          <button
            data-tour="intel"
            onClick={() => (setMenu(null), setIntel(true))}
            className="whitespace-nowrap rounded-md px-2 py-1 text-[12px] font-bold uppercase tracking-wider text-red-300 hover:bg-red-950/50"
            title={L('Centro de Inteligencia: naves espía y misiones', 'Intelligence Center: spy ships and missions')}
          >
            🕵 {L('Inteligencia', 'Intelligence')}
            {esp(g).spies.some((x) => !x.mission && !x.path.length && targetFac(g, x.at)) && <span className="ml-1 text-[11px] text-amber-300">●</span>}
          </button>
          <button
            data-tour="empireo"
            onClick={() => (setMenu(null), setEmpireo(true))}
            className="whitespace-nowrap rounded-md px-2 py-1 text-[12px] font-bold uppercase tracking-wider text-violet-300 hover:bg-violet-950/50"
            title={(() => {
              const n = researchNow(g);
              return `${n ? `${L('En curso:', 'In progress:')} ${n.tech.name} (${n.prog}/${n.cost} pts)` : L('Sin investigación en curso', 'No active research')} · +${researchSources(g).total}/${L('turno', 'turn')} · ${L('reserva', 'pool')} ${emp(g).research}`;
            })()}
          >
            🔮 {L('Empíreo', 'Empyrean')}{' '}
            {(() => {
              const n = researchNow(g);
              return n ? <span className="font-mono text-[11px] text-violet-200">{Math.floor((100 * n.prog) / n.cost)}%</span> : <span className="animate-pulse text-[11px] text-amber-300">⚠</span>;
            })()}
            {pendingRevelations(g) + emp(g).findings.filter((f) => !f.done).length > 0 && (
              <span className="ml-1 rounded bg-fuchsia-600 px-1 text-[10px] text-white">{pendingRevelations(g) + emp(g).findings.filter((f) => !f.done).length}</span>
            )}
          </button>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
            {!palacio && !turbo && !prologo && !intro && intercom}
            <button
              data-tour="fin"
              disabled={!!delib}
              onClick={() => {
                if (delib) return;
                const block = endTurnBlock(g);
                if (block) {
                  setNotes([block]);
                  if (!pending && navalPause) openNavalPause(navalPause);
                  return;
                }
                const activeBefore = new Set(
                  pol(g)
                    .missions.filter((m) => m.state === 'activa')
                    .map((m) => m.id),
                );
                const before = fl(g).naval?.length ?? 0;
                const last = fl(g).naval?.[before - 1]?.id;
                void anochecer(jornadaQueAcaba(g)); // 🌙 la noche se narra mientras deliberan; el palacio la lee al amanecer
                const n = [...endTurn()];
                // si se lo has encargado, Circe libra al instante los abordajes del botín
                n.push(...circeBoardings((fl_) => legionArmy(g, fl_).filter((id) => !isFallen(id)).concat(armyPool().filter((id) => !isFallen(id))).filter((id, i, a) => a.indexOf(id) === i)));
                const all = fl(g).naval ?? [];
                const from = last ? all.findIndex((r) => r.id === last) + 1 : 0;
                const fresh = all.slice(from);
                setFreshNaval(fresh);
                if (fresh.length) {
                  setViewNaval(fresh[0]);
                  setNavQ(fresh.slice(1));
                }
                setNotes(n);
                const won = pol(g).missions.filter((m) => m.state === 'cumplida' && activeBefore.has(m.id));
                if (won.length) setWon(won);
                const pend = pendingAgents(g);
                const st: Delib = {
                  calls: unwritten(g).length ? 'run' : 'ok',
                  docs: 'run',
                  voices: 'run',
                  facs: Object.fromEntries(pend.map((f) => [f, 'run' as const])),
                  council: Object.fromEntries(pendingCouncils(g).map((f) => [f, 'run' as const])),
                };
                setDelib({ ...st });
                const upd = (f: (d: Delib) => void) => setDelib((d) => (d ? (f(d), { ...d, facs: { ...d.facs } }) : d));
                void (async () => {
                  const t0 = Date.now();
                  try {
                    for (const c of unwritten(g)) await writeCall(c.id);
                    upd((d) => (d.calls = 'ok'));
                    const d = await resolveDoctrines();
                    upd((x) => (x.docs = 'ok'));
                    if (d.length) setNotes((x) => [...x, ...d]);
                    const a = await commandAgents((f) => upd((x) => (x.facs[f] = 'ok')));
                    if (a.length) setNotes((x) => [...x, ...a]);
                    await councilTurn((f) => upd((x) => (x.council = { ...(x.council ?? {}), [f]: 'ok' })));
                    await llamaCouncil(); // 🔥 la Llama Negra también decide con DeepSeek
                    const v = await leadersSpeak();
                    const gq = gstate();
                    if (gq) v.push(...(await almasHablan(gq)));
                    // 🪶 Gustavo escribe otro capítulo de las Crónicas si ha habido gestas (en segundo plano: tarda)
                    void becquerTurno().then((n) => n.length && setNotes((x) => [...x, ...n]));
                    const cm = circeMissionTurn();
                    if (cm.length) setNotes((x) => [...x, ...cm]);
                    const aud = await circeAudience();
                    upd((x) => (x.voices = 'ok'));
                    if (v.length || aud) setNotes((x) => [...x, ...v, ...(aud ? [L('🜏 Circe te pide audiencia: pulsa su sigilo, abajo a la derecha.', '🜏 Circe requests an audience: click her sigil at the bottom right.')] : [])]);
                    if (await writeAssembly()) setGobierno(true);
                  } finally {
                    await new Promise((r) => setTimeout(r, Math.max(0, 1500 - (Date.now() - t0))));
                    setDelib(null);
                    if (!turbo) setPalacio(true); // 📖 amanece otra jornada: se vuelve a palacio
                  }
                })();
              }}
              className="mr-2 rounded-lg bg-red-700 px-3 py-1 font-display text-[12px] font-bold uppercase tracking-wider hover:bg-red-600 disabled:cursor-wait disabled:opacity-50"
            >
              {delib ? L('Los imperios deliberan…', 'Empires deliberate…') : L('Fin de turno ▸', 'End turn ▸')}
            </button>
            <button
              onClick={() => {
                sfx.setMusic(!music);
                if (!music) sfx.sceneMusic('entropy');
                setMusicOn(!music);
              }}
              className={`${iconBtn} ${music ? '' : 'opacity-40'}`}
              title={L('Música', 'Music')}
            >
              🎵
            </button>
            <button onClick={() => setVoiceEnabled(!voiceOn)} disabled={!voiceOk} className={`${iconBtn} ${voiceOn && voiceOk ? '' : 'opacity-40'}`} title={L('Voces', 'Voices')}>
              {voiceOn ? '🔊' : '🔇'}
            </button>
            <button data-tour="ayuda" onClick={() => (setMenu(null), setCogOpen(false), setTurbo(true))} className={iconBtn} title={L('Turbotutorial: la Cogitadora te enseña la Cruzada', 'Turbotutorial: the Cogitator teaches you the Crusade')}>
              ❓
            </button>
            <button onClick={onClose} className={iconBtn} title={L('Volver al menú', 'Back to menu')}>
              ✕
            </button>
          </div>
        </div>

        <ResourceBar g={g} onSys={(id) => (setFleet(null), setSys(id))} />
        <div className="relative min-h-0 flex-1">
          {!operations && !palacio && !turbo && !prologo && <MesaAcuerdos key={g.turn} g={g} />}
          <div className="absolute inset-0">
            {s ? (
              isExplored(g, s.id) ? (
                <div className="h-full w-full" onContextMenu={(e) => (e.preventDefault(), cancelSel())}>
                  <OrbitalMap g={g} s={s} body={body} setBody={setBody} onFleet={(id, add) => (add ? pickFleet(id, true) : (setSys(null), setMulti([]), setFleet(id)))} />
                </div>
              ) : (
                <div data-tour="orbital" className="flex h-full items-center justify-center text-slate-500">
                  {L('Sin datos de este sistema: lanza una sonda.', 'No data for this system: launch a probe.')}
                </div>
              )
            ) : (
              <GalaxyMap g={g} view={view} setView={setView} sel={lane ? null : sys} onPick={pick} fleetSel={fleet} multi={multi} onFleet={pickFleet} aiming={!!aim} onCancel={cancelSel} operationMarks={[...marks].map(([sys, entries]) => ({ sys, entries }))} />
            )}
            {multi.length > 0 && <MultiBar g={g} ids={multi} onDone={(id) => (setMulti([]), id && pickFleet(id))} onClear={() => setMulti([])} />}
          </div>
          {operations && <OperacionesCirce g={g} onClose={() => setOperations(false)} onFocus={focusOperation} onRoom={visitDecisionRoom} />}

          {s && (
            <button onClick={() => setSys(null)} className="absolute left-2 top-2 z-[6] rounded-lg border border-white/15 bg-black/70 px-3 py-1 text-[12px] hover:bg-white/10">
              ← {L('Galaxia', 'Galaxy')}
            </button>
          )}
          {!s && (
            <div data-tour="zoom" className="absolute left-2 top-2 z-[6] flex flex-col gap-1">
              {[
                ['＋', () => zoomBy(1 / 1.4)],
                ['－', () => zoomBy(1.4)],
                ['⌂', homeView],
                ['▣', () => setView({ w: GW, x: 0, y: 0 })],
              ].map(([t, f]) => (
                <button
                  key={t as string}
                  onClick={f as () => void}
                  className="h-8 w-8 rounded-lg border border-white/15 bg-black/70 text-[14px] hover:bg-white/10"
                  title={{
                    '＋': L('Acercar', 'Zoom in'),
                    '－': L('Alejar', 'Zoom out'),
                    '⌂': L('Volver a Roca Negra', 'Back to Black Rock'),
                    '▣': L('Ver toda la galaxia', 'View entire galaxy'),
                  }[t as string]}
                >
                  {t as string}
                </button>
              ))}
            </div>
          )}

          {menu && (
            <>
              <div className="absolute inset-0 z-10" onClick={() => setMenu(null)} />
              <div
                data-tour="panel"
                className="absolute top-1 z-20 max-h-[calc(100%-1rem)] overflow-y-auto rounded-xl border border-amber-700/40 bg-[#140A0B] p-3 text-[13px] shadow-2xl"
                style={{ left: menuX, width: Math.min(MENUS.find((x) => x.id === menu)!.w, window.innerWidth - 16) }}
              >
                {menu === 'estado' && (
                  <div className="space-y-1.5">
                    <div>
                      {L('Turno', 'Turn')} <b>{g.turn}</b> · {L('Sistemas tuyos', 'Your systems')} <b>{mineSys(g).length}</b>/{gal.systems.length}
                    </div>
                    <div>
                      {L('Explorados', 'Explored')} <b>{ex.size}</b> ({Math.round((ex.size / gal.systems.length) * 100)} %)
                    </div>
                    <div>
                      {L('Amenaza imperial', 'Imperial Threat')} <b>{g.threat}</b>{' '}
                      <span className="text-[11px] text-slate-500">
                        {g.threat < 10 ? L('· no te ven', '· unseen') : g.threat < 20 ? L('· sospechan: algunas patrullas te buscan', '· suspicious: some patrols are looking for you') : L('· te cazan', '· hunting you')}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {L(
                        'Sube cada vez que tus flotas usan rutas con alarma o destruyen patrullas; baja 1 por turno. Con Amenaza alta, la Armada imperial patrulla hacia tus fronteras.',
                        'Rises whenever your fleets use alarmed lanes or destroy patrols; drops by 1 each turn. At high Threat, the Imperial Navy patrols toward your borders.',
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">{L('Galaxia nº', 'Galaxy #')} {g.seed}</div>
                    <button onClick={() => (setMenu(null), setIntro(true))} className="block text-[11px] text-slate-400 hover:text-red-300">
                      ▶ {L('ver la intro de la Cruzada', 'watch Crusade intro')}
                    </button>
                    <button
                      onClick={() => confirm(L('¿Reiniciar esta cruzada desde cero? Se pierden la galaxia, la legión y el Templo de esta cruzada.', 'Restart this crusade from scratch? Its galaxy, legion, and Temple will be lost.')) && (restartCrusade(), setMenu(null))}
                      className="text-[11px] text-slate-500 hover:text-red-300"
                    >
                      ↺ {L('reiniciar esta cruzada', 'restart this crusade')}
                    </button>
                  </div>
                )}
                {menu === 'recursos' && (
                  <div className="space-y-0.5">
                    {GRES.map((k) => {
                      const d = econ.net[k] ?? 0;
                      return (
                        <div key={k} className="flex items-center gap-2">
                          <span style={{ color: GRES_INFO[k].color }}>{GRES_INFO[k].sign}</span>
                          <span className="flex-1">{GRES_INFO[k].name}</span>
                          <b className="font-mono">{g.res[k]}</b>
                          <span className={`w-10 text-right font-mono text-[11px] ${d > 0 ? 'text-emerald-300' : d < 0 ? 'text-red-300' : 'text-slate-600'}`}>{d > 0 ? `+${d}` : d || '·'}</span>
                        </div>
                      );
                    })}
                    <div className="mt-1 flex items-center gap-2 border-t border-white/10 pt-1">
                      <span>👥</span>
                      <span className="flex-1">{L('Mano de obra libre', 'Free workforce')}</span>
                      <b className="font-mono">{econ.laborFree}</b>
                      <span className="w-10 text-right font-mono text-[11px] text-emerald-300">+{econ.workers}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {L(
                        `${econ.laborUsed} trabajando. La columna derecha es lo que entra (o falta) cada turno; las colonias comen y beben, y si falta comida o agua llegan la mitad de voluntarios.`,
                        `${econ.laborUsed} working. The right column is net income (or deficit) per turn; colonies eat and drink, and if food or water is short, half as many volunteers arrive.`,
                      )}
                    </div>
                  </div>
                )}
                {menu === 'flotas' && (
                  <div className="space-y-1">
                    {fl(g).fleets.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => {
                          const q = fleetPos(g, f);
                          setView((v) => ({ ...v, x: q.x - v.w / 2, y: q.y - (v.w * ASPECT) / 2 }));
                          pickFleet(f.id);
                        }}
                        className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left hover:bg-white/5"
                      >
                        <span style={{ color: KIND_INFO[fleetKind(f)].color }}>▲</span>
                        <span className="flex-1">
                          <b>{f.name}</b> <span className="text-[11px] text-slate-400">{fleetText(f)}</span>
                          <div className="text-[11px] text-slate-500">
                            {gal.byId[f.at].name}
                            {f.path.length ? ` ➤ ${gal.byId[f.path[f.path.length - 1]].name}` : ''}
                            {f.convoy ? ` · ${L('convoy', 'convoy')}` : ''}
                            {f.wait ? ` · ⏸ ${L('parada', 'halted')}` : ''}
                          </div>
                        </span>
                        <span className="text-[11px] text-slate-400">⚔ {armada(f)}</span>
                      </button>
                    ))}
                    {!fl(g).fleets.length && <div className="text-slate-400">{L('No te queda ninguna flota. Construye naves en un astillero.', 'You have no fleets left. Build ships at a shipyard.')}</div>}
                    {(fl(g).naval ?? []).length > 0 && (
                      <div className="border-t border-white/10 pt-1">
                        <div className="text-[11px] uppercase tracking-wider text-slate-400">{L('Batallas navales', 'Naval battles')}</div>
                        {[...(fl(g).naval ?? [])]
                          .reverse()
                          .slice(0, 8)
                          .map((r) => (
                            <button key={r.id} onClick={() => (setMenu(null), setViewNaval(r))} className="flex w-full items-center gap-2 rounded px-1 text-left text-[12px] hover:bg-white/5">
                              <span>{r.result?.winner === 'P' ? '⚓' : '💀'}</span>
                              <span className="flex-1 truncate">
                                T{r.turn} {r.where}: {r.ours.name} {L('contra', 'vs')} {r.theirs.name}
                              </span>
                              <span className="text-sky-300">▶</span>
                            </button>
                          ))}
                      </div>
                    )}
                    <div className="border-t border-white/10 pt-1 text-[11px] text-slate-500">
                      {L('Astilleros:', 'Shipyards:')}{' '}
                      {Object.entries(fl(g).yards)
                        .map(([id, y]) => `${gal.byId[id].name} (${L(`nivel ${y.lvl}`, `level ${y.lvl}`)}${y.queue.length ? L(`, ${y.queue.length} en grada`, `, ${y.queue.length} building`) : ''})`)
                        .join(' · ') || L('ninguno', 'none')}
                    </div>
                  </div>
                )}
                {menu === 'leyenda' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-1">
                      {(['anarquia', 'llama', 'imperio', 'tau', 'orkos', 'libre'] as const).map((f) => (
                        <div key={f} className="flex items-center gap-2 text-[12px]">
                          <span className="inline-block h-3 w-3 rounded-full" style={{ background: FAC_COLOR[f] }} />
                          {FAC_NAME[f]}
                        </div>
                      ))}
                      <div className="flex items-center gap-2 text-[12px]">
                        <span className="inline-block h-3 w-3 rounded-full border border-dashed border-fuchsia-500" /> {L('Fenómeno de la disformidad', 'Warp phenomenon')}
                      </div>
                      <div className="flex items-center gap-2 text-[12px]">
                        <span className="text-yellow-300">▲</span>
                        <span className="text-sky-300">▲</span>
                        <span className="text-red-400">▲</span> {L('Tus flotas: civil, transporte, combate', 'Your fleets: civilian, transport, combat')}
                      </div>
                      <div className="flex items-center gap-2 text-[12px]">
                        <span style={{ color: '#E2B865' }}>◆</span>
                        <span style={{ color: '#c084fc' }}>◆</span> {L('Patrullas enemigas y piratas (solo a la vista)', 'Enemy and pirate patrols (when in sight)')}
                      </div>
                    </div>
                    <div className="space-y-1">
                      {Object.entries(LANE_STYLE).map(([k, st]) => (
                        <div key={k} className="flex items-start gap-2 text-[12px]">
                          <svg width="28" height="10" className="mt-1 shrink-0">
                            <line x1="0" y1="5" x2="28" y2="5" stroke={st.color} strokeWidth="2" strokeDasharray={st.dash} />
                          </svg>
                          <span>
                            <b>{st.name}</b> <span className="text-slate-400">— {st.text}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {menu === 'parte' && (
                  <div className="space-y-1">
                    {[...g.log].reverse().map((l, i) => (
                      <div key={i} className="text-[13px]">
                        <span className="mr-2 font-mono text-[11px] text-slate-500">T{l.turn}</span>
                        {l.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {(s || lane || side || fo) && (
            <div
              data-tour="side"
              className="absolute bottom-2 right-2 top-2 z-[5] flex w-[min(380px,calc(100%-1rem))] flex-col rounded-xl border border-white/10 bg-[#140A0B]/95 shadow-2xl backdrop-blur"
            >
              <div className="flex items-center gap-2 border-b border-white/10 px-3 py-1.5">
                <span className="font-display text-xs font-bold uppercase tracking-widest text-slate-400">
                  {side === 'circe' ? '🜏 Circe' : lane ? L('Ruta', 'Lane') : s ? L('Sistema', 'System') : L('Flota', 'Fleet')}
                </span>
                <button onClick={() => (side ? setSide(null) : lane ? setLane(null) : s ? setSys(null) : setFleet(null))} className="ml-auto text-slate-400 hover:text-white">
                  ✕
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {side === 'circe' ? (
                  <CirceChat onOperations={openOperations} onDelegation={(fac) => (setDelegation(fac), setComms(true))} />
                ) : lane ? (
                  <LanePanel g={g} l={lane} />
                ) : s ? (
                  <SystemPanel g={g} s={s} body={body} setBody={setBody} onLane={(l) => setLane(l)} onFleet={pickFleet} multi={multi} />
                ) : fo ? (
                  <FleetPanel g={g} f={fo} onAim={(kind) => (setAim({ id: fo.id, kind }), setSys(null))} onPick={pick} onBattle={(kind, patrol) => setPrep({ kind, fleet: fo.id, patrol })} onTrato={() => setTrato(fo.id)} onNotes={setNotes} onWatch={(r) => (setNavFrom(undefined), setViewNaval(r))} />
                ) : null}
              </div>
            </div>
          )}

          {fo && !aim && !s && (
            <div className="pointer-events-none absolute left-1/2 top-2 z-[7] -translate-x-1/2 rounded-lg border border-red-500/50 bg-black/80 px-3 py-1 text-[12px] text-slate-200 shadow-lg">
              ➤ <b className="text-red-200">{fo.name}</b>{' '}
              {L('en la mano · clic izquierdo en un sistema: fijar rumbo · ', 'selected · left-click a system: set course · ')}
              <b>{L('clic derecho: soltarla', 'right-click: release')}</b>
            </div>
          )}
          {aim && (
            <div className="absolute left-1/2 top-2 z-[7] -translate-x-1/2 rounded-lg border border-amber-500/60 bg-amber-950/90 px-3 py-1.5 text-[12px] text-amber-100 shadow-lg">
              {aim.kind === 'puerta'
                ? L('🌌 Elige el sistema de destino (tuyo, con centro de investigación disforme)', '🌌 Pick the destination (yours, with a warp research hub)')
                : aim.kind === 'parada'
                ? L('🚚 Elige la tercera parada del convoy', '🚚 Pick the convoy’s third stop')
                : aim.kind === 'move'
                ? L('➤ Elige el destino de la flota en el mapa', '➤ Pick the fleet destination on the map')
                : !aim.a
                  ? L('📦 Ruta libre: elige el primer sector del convoy', '📦 Free route: pick the first convoy sector')
                  : L(`📦 ${gal.byId[aim.a].name} ⇄ … elige el segundo sector`, `📦 ${gal.byId[aim.a].name} ⇄ … pick the second sector`)}{' '}
              ·{' '}
              <button onClick={() => setAim(null)} className="underline">
                {L('cancelar', 'cancel')}
              </button>{' '}
              <span className="opacity-70">{L('(o clic derecho)', '(or right-click)')}</span>
            </div>
          )}
          {pending && (
            <div className="absolute left-1/2 top-12 z-[7] -translate-x-1/2 rounded-lg border border-red-500/60 bg-red-950/90 px-3 py-1.5 text-[12px] text-red-100 shadow-lg">
              {L(
                `${battleTitle(pendingBattle(g)!.kind)} en ${gal.byId[pendingBattle(g)!.sys].name} a medias`,
                `${battleTitle(pendingBattle(g)!.kind)} at ${gal.byId[pendingBattle(g)!.sys].name} in progress`,
              )}{' '}
              ·{' '}
              <button disabled={!!battleBlock} onClick={() => { const cfg = pendingCfg(); if (cfg) onLaunch(cfg); }} className="font-bold underline disabled:opacity-40">
                {L('volver a la batalla', 'return to battle')}
              </button>{' '}
              ·{' '}
              <button onClick={() => confirm(L('¿Abandonar la batalla? Se perderá su guardado y no se aplicará su resultado.', 'Abandon the battle? Its checkpoint will be removed and its result will not apply.')) && cancelBattle()} className="underline">
                {L('abandonarla', 'abandon it')}
              </button>
              {battleBlock && <span> · {battleBlock}</span>}
            </div>
          )}
          {!pending && navalPause && (
            <div className="absolute left-24 top-3 z-[6] rounded-lg border border-amber-500/60 bg-black/90 px-3 py-2 text-sm text-amber-200">
              <button onClick={() => openNavalPause(navalPause)} className="font-bold underline">{L('Abordaje pendiente: abrir radar', 'Boarding pending: open radar')}</button>
            </div>
          )}
          {(notes.length > 0 || freshNaval.length > 0) && (
            <div className="pointer-events-none absolute bottom-2 left-[92px] z-[4] flex max-w-[min(520px,55%)] flex-col items-start gap-1.5">
              {freshNaval.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setViewNaval(r)}
                  className="pointer-events-auto rounded-lg border border-amber-500/60 bg-amber-950/85 px-3 py-1.5 text-left text-[12px] font-bold text-amber-100 shadow-lg hover:bg-amber-900"
                >
                  ▶ {L(`Ver la batalla naval en ${r.where} (${r.ours.name} contra ${r.theirs.name})`, `Watch the naval battle at ${r.where} (${r.ours.name} vs ${r.theirs.name})`)}
                </button>
              ))}
              {notes.map((n, i) => (
                <button
                  key={i}
                  onClick={() => setNotes([])}
                  className="pointer-events-auto rounded-lg border border-sky-500/50 bg-sky-950/80 px-3 py-1.5 text-left text-[12px] text-sky-100 shadow-lg"
                >
                  {n}
                </button>
              ))}
            </div>
          )}

          <div className={`absolute bottom-2 z-[6] ${s || lane || side || fo ? 'right-[min(396px,calc(100%-1rem))]' : 'right-2'}`}>
            <button
              data-tour="circe"
              onClick={() => {
                const open = side !== 'circe';
                setSide(open ? 'circe' : null);
                const m = circeMood(g);
                const hi = open ? circeIntro(g) : null;
                if (hi) speak(hi, 'circe');
                else if (open && m.unread) {
                  m.unread = false;
                  const last = consejo(g as never)
                    .filter((x) => x.audiencia)
                    .at(-1);
                  if (last) speak(last.text, 'circe');
                }
              }}
              className={`relative flex h-16 w-16 items-center justify-center rounded-full border-2 bg-fuchsia-950/80 text-2xl shadow-[0_0_16px_rgba(217,70,239,0.5)] transition hover:scale-105 ${side === 'circe' ? 'border-fuchsia-300' : 'border-fuchsia-500/60'}`}
              title={L(`Habla con Circe, tu hija y lugarteniente · moral ${circeMood(g).moral} (${moraleLabel(circeMood(g).moral)})`, `Talk to Circe, your daughter and lieutenant · morale ${circeMood(g).moral} (${moraleLabel(circeMood(g).moral)})`)}
            >
              <Foto dir="retratos" k="circe" sign={<span>🜏</span>} name="Circe" className="h-full w-full !border-0" round label={false} />
              {circeMood(g).unread && <span className="absolute -right-1 -top-1 animate-pulse rounded-full bg-fuchsia-500 px-1.5 text-[11px] font-bold text-white">!</span>}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
