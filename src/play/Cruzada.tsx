// 🌌 Pantalla de la Cruzada: mapa del sector (estilo de los tableros: pizarra, rejilla y ámbar), rutas de comercio con
// sus convoyes, emboscadas, planetas, tus dos legiones, las victorias posibles y el parte de guerra.
import * as sfx from './sfx';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { circeTalk, consejo } from './consejo';
import { PLANS } from './planes';
import { betrayalChance, dealBlock, dealTargets, DEALS, LD, lastReports, leaderName, leadersAct, leadersDue, liga, ligaTalk, makeDeal, reportHistory, respect, type Report } from './lideres';
import { setVoiceEnabled, speak, useVoice } from './voice';
import Tour, { type TourStep } from './Tour';
import Templo from './Templo';
import Galaxia from './Galaxia';
import { startGalaxy } from './galaxia/estado';
import { buyProbe, finalForce, finaleNow, finalSite, forceFor, isProbed, legionOf, odds, orkRound, planBlock, PROBE_COST, quickResolve, useProbe } from './cruzada';
import type { BattleConfig } from './battle';
import {
  allRoutes,
  ASSAULT_COST,
  assaultBlock,
  available,
  bagText,
  BIRTH,
  bombard,
  BOMBARD_COST,
  buildDyson,
  buyFleet,
  cancelPending,
  canPay,
  crusade,
  CState,
  DYSON,
  dysonBlock,
  ESCORT_NAME,
  escortOf,
  FAC_INFO,
  feedWarp,
  garrisonForce,
  LEGIONS,
  MARKET_COST,
  mine,
  P,
  planetInReach,
  planetName,
  PLANETS,
  prepare,
  raidBlock,
  raidForce,
  recruit,
  RECRUIT_COST,
  RES,
  RES_INFO,
  Route,
  routeById,
  routeInReach,
  routeMid,
  SECTORS,
  startCrusade,
  abandonCrusade,
  THREAT_LEVELS,
  threatLevel,
  TYPE_NAME,
  unitTag,
  victories,
  tier,
  TIERS,
  MISSIONS,
  KIND_NAME,
  strikeBlock,
  missionForce,
  TARGETS,
  assassinBlock,
  mapFor,
  Kind,
} from './cruzada';
import { loadTemple, onTemple, restartCrusade, temple } from './templo';
import { adm, canAgitate, planetProd, PUREZA_LEVELS, purezaLevel, radioReaches, SD, slotsOf, STRUCTS, WORK_TYPES } from './administracion';
import { broadcast, buildStruct, buildStructBlock, buyGear, buyUnit, circeUnits, gearBlock, setWorldPolicy, trade, tradeBlock, unitShopBlock } from './cruzada';
import { buyPrice, GEAR, gearName, gearText, LOT, market, sellPrice, SIEGE_SHOP, siegeName, TRADED, trend } from './comercio';
import { legion, reviveCost, unitName, warp } from './veteranos';
import { SCENARIOS } from './battle';

type Sel = { k: 'route'; id: string } | { k: 'planet'; id: string } | null;

function useTick() {
  const [, set] = useState(0);
  useEffect(() => onTemple(() => set((n) => n + 1)), []);
}

const W = 122;
const H = 74;

function SectorMap({ c, sel, setSel }: { c: CState; sel: Sel; setSel: (s: Sel) => void }) {
  const routes = allRoutes(c);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" className="h-full w-full select-none" data-tour="map">
      <defs>
        <pattern id="cz-g1" width="2" height="2" patternUnits="userSpaceOnUse">
          <path d="M2 0H0V2" fill="none" stroke="rgba(148,163,184,0.06)" strokeWidth="0.08" />
        </pattern>
        <pattern id="cz-g6" width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M12 0H0V12" fill="none" stroke="rgba(148,163,184,0.14)" strokeWidth="0.12" />
        </pattern>
        <radialGradient id="cz-glow">
          <stop offset="0%" stopColor="#dc2626" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#dc2626" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill="#121921" onClick={() => setSel(null)} />
      <rect width={W} height={H} fill="url(#cz-g1)" pointerEvents="none" />
      <rect width={W} height={H} fill="url(#cz-g6)" pointerEvents="none" />
      {/* sectores */}
      {[47, 86].map((x) => (
        <line key={x} x1={x} y1={1} x2={x} y2={H - 1} stroke="rgba(217,119,6,0.35)" strokeWidth="0.25" strokeDasharray="1.2 1" />
      ))}
      {SECTORS.map((s, i) => (
        <text key={s} x={[2, 49, 88][i]} y={H - 1.6} fontSize="1.35" fill="rgba(245,158,11,0.55)" style={{ letterSpacing: '0.25em', textTransform: 'uppercase' }}>
          {['I', 'II', 'III'][i]} · {s}
        </text>
      ))}
      {/* el frente de la gran guerra */}
      <g opacity={0.5}>
        <path d={`M ${66 + c.front / 12} 2 Q ${63 + c.front / 10} 36 ${66 + c.front / 12} 70`} fill="none" stroke="#f43f5e" strokeWidth="0.35" strokeDasharray="0.6 0.6" />
        <text x={66 + c.front / 12 + 1} y={4} fontSize="1.4" fill="#fda4af">
          frente T'au–Imperio
        </text>
      </g>
      {/* rutas */}
      {routes.map((r, i) => {
        const a = P[r.a];
        const b = P[r.b];
        const reach = routeInReach(c, r);
        const isSel = sel?.k === 'route' && sel.id === r.id;
        const col = FAC_INFO[r.owner].color;
        const m = routeMid(r);
        const e = escortOf(c, r);
        return (
          <g key={r.id} onClick={() => setSel({ k: 'route', id: r.id })} className="cursor-pointer">
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth="3" />
            <line
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={col}
              strokeOpacity={isSel ? 0.95 : reach ? 0.6 : 0.25}
              strokeWidth={isSel ? 0.55 : 0.35}
              strokeDasharray={r.temp ? '0.5 0.5' : '1.6 0.9'}
            />
            {/* el convoy en marcha */}
            <circle r={0.7} fill={col}>
              <animateMotion dur={`${9 + (i % 5) * 2}s`} repeatCount="indefinite" path={`M${a.x},${a.y} L${b.x},${b.y} L${a.x},${a.y}`} />
            </circle>
            {/* punto de emboscada */}
            {reach && (
              <g transform={`translate(${m.x},${m.y})`}>
                <rect x={-1.5} y={-1.5} width={3} height={3} transform="rotate(45)" fill={isSel ? '#F59E0B' : '#0b1016'} stroke="#F59E0B" strokeWidth="0.25" />
                <text y={0.6} fontSize="1.6" textAnchor="middle" fill={isSel ? '#0b1016' : '#F59E0B'}>
                  ⚔
                </text>
                {isSel && (
                  <text y={3.4} fontSize="1.25" textAnchor="middle" fill="rgba(245,158,11,0.85)">
                    {r.name} · {ESCORT_NAME[e]}
                  </text>
                )}
              </g>
            )}
          </g>
        );
      })}
      {/* planetas */}
      {PLANETS.map((p) => {
        const owner = c.owner[p.id];
        const col = FAC_INFO[owner].color;
        const isSel = sel?.k === 'planet' && sel.id === p.id;
        const r = p.capital ? 2.2 : p.type === 'asteroide' ? 1.2 : 1.6;
        const reach = planetInReach(c, p.id);
        return (
          <g key={p.id} onClick={() => setSel({ k: 'planet', id: p.id })} className="cursor-pointer">
            {owner === 'anarquia' && <circle cx={p.x} cy={p.y} r={r * 3.2} fill="url(#cz-glow)" />}
            {reach && <circle cx={p.x} cy={p.y} r={r + 1.2} fill="none" stroke="#F59E0B" strokeWidth="0.2" strokeDasharray="0.6 0.5" />}
            <circle cx={p.x} cy={p.y} r={r} fill={col} fillOpacity={owner === 'libre' ? 0.35 : 0.9} stroke={isSel ? '#fff' : '#0b1016'} strokeWidth={isSel ? 0.45 : 0.3} />
            {p.capital && <circle cx={p.x} cy={p.y} r={r + 0.6} fill="none" stroke={col} strokeWidth="0.2" />}
            <text x={p.x} y={p.y - r - 0.8} fontSize="1.45" textAnchor="middle" fill={owner === 'anarquia' ? '#fca5a5' : '#cbd5e1'} style={{ fontWeight: owner === 'anarquia' ? 700 : 400 }}>
              {planetName(c, p.id)}
            </text>
            {(c.garrison[p.id] ?? 0) > 0 && owner !== 'anarquia' && (
              <text x={p.x} y={p.y + r + 1.8} fontSize="1.2" textAnchor="middle" fill="rgba(203,213,225,0.6)">
                {'▮'.repeat(c.garrison[p.id])}
              </text>
            )}
            {c.defense === p.id && (
              <text x={p.x + r + 0.6} y={p.y} fontSize="2" fill="#f87171">
                ⚠
              </text>
            )}
            {(adm(c).unrest[p.id] ?? 0) > 0 && owner !== 'anarquia' && (
              <g>
                <rect x={p.x - 2.5} y={p.y + r + 2.3} width={5} height={0.6} fill="rgba(255,255,255,0.12)" />
                <rect x={p.x - 2.5} y={p.y + r + 2.3} width={Math.min(5, (adm(c).unrest[p.id] / 100) * 5)} height={0.6} fill="#ef4444" />
              </g>
            )}
            {owner === 'anarquia' && (adm(c).struct[p.id] ?? []).length > 0 && (
              <text x={p.x} y={p.y + r + 2} fontSize="1.3" textAnchor="middle">
                {(adm(c).struct[p.id] ?? []).map((sid) => SD[sid]?.sign).join('')}
              </text>
            )}
            {adm(c).demon.includes(p.id) && <circle cx={p.x} cy={p.y} r={r + 1.6} fill="none" stroke="#a855f7" strokeWidth="0.35" strokeDasharray="0.4 0.3" />}
          </g>
        );
      })}
    </svg>
  );
}

/** Lanzar una misión: la pantalla de la Cruzada da el lanzador y el panel de informes de Circe. */
const CruzCtx = createContext<{ launch: (o: Partial<BattleConfig>) => void; report: (n: string[]) => void }>({ launch: () => {}, report: () => {} });
type Mode = 'yo' | 'duo' | 'film' | 'rapido';
const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: 'yo', label: '👑 Lo dirijo yo', hint: 'Juegas tú la batalla.' },
  { id: 'duo', label: '🤝 Juntos (2 contra 2)', hint: 'Tú diriges las unidades de tu legión y Circe las de la suya, cada una en su turno de cada fase. Elige unidades de las dos legiones.' },
  { id: 'film', label: '🎬 Circe (película)', hint: 'Circe dirige la fuerza elegida con DeepSeek contra el Cogitador y tú la ves. Las bajas cuentan.' },
  { id: 'rapido', label: '⚡ Circe (al instante)', hint: 'Circe resuelve la misión sin jugarla, según la fuerza de cada bando.' },
];
export const filmOver = (o: Partial<BattleConfig>): Partial<BattleConfig> => ({ ...o, film: true, brain: 'deepseek', aiStyle: 'beligerante', deploy: false });

function ForcePicker({ c, kind, target, max, label }: { c: CState; kind: Kind; target: string; max?: number; label: string }) {
  const { launch, report } = useContext(CruzCtx);
  const av = available();
  const [pick, setPick] = useState<string[]>(av.slice(0, max ?? av.length));
  const [plan, setPlan] = useState(PLANS[kind][0].id);
  const [mode, setMode] = useState<Mode>(kind === 'laststand' ? 'duo' : 'yo');
  const modes = MODES.filter((m) => !(kind === 'laststand' && m.id === 'rapido')); // la batalla final no se resuelve al instante
  const circeSide = pick.filter((id) => legionOf(id) === 'circe');
  const duoBlock = mode === 'duo' && (!circeSide.length || circeSide.length === pick.length) ? 'Para jugar juntos, elige unidades de las dos legiones.' : null;
  useEffect(() => setPlan(PLANS[kind][0].id), [kind]);
  const toggle = (id: string) => setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const f = forceFor(c, kind, target);
  const known = isProbed(c, target) ? f.foes : f.base;
  const pb = planBlock(c, kind, plan, pick);
  const go = () => {
    const o = prepare(c, kind, target, pick, plan);
    if (!o) return;
    if (mode === 'yo') launch(o);
    else if (mode === 'duo') launch({ ...o, duo: circeSide });
    else if (mode === 'film') launch(filmOver(o));
    else report(quickResolve());
  };
  return (
    <div className="mt-2 space-y-1">
      <div className="text-[11px] uppercase tracking-wider text-slate-400">Fuerza de ataque (lo que pierdas, perdido queda)</div>
      {LEGIONS.map((l) => (
        <div key={l.id}>
          <div className={`text-[10px] font-bold uppercase tracking-wider ${l.id === 'rey' ? 'text-red-300' : 'text-fuchsia-300'}`}>{l.name}</div>
          {(l.id === 'rey' ? l.units : circeUnits(c)).map((id) => {
            const ok = av.includes(id);
            return (
              <label key={id} className={`flex items-center gap-2 text-[12px] ${ok ? '' : 'opacity-40'}`}>
                <input type="checkbox" disabled={!ok} checked={pick.includes(id)} onChange={() => toggle(id)} />
                {ok ? unitTag(id) : `☠ ${unitName(id)} (caída)`}
              </label>
            );
          })}
        </div>
      ))}
      <div className="pt-1 text-[11px] uppercase tracking-wider text-slate-400">Plan de la misión</div>
      {PLANS[kind].map((x) => {
        const b = planBlock(c, kind, x.id, pick);
        return (
          <label
            key={x.id}
            className={`flex items-start gap-2 rounded border px-2 py-1 text-[12px] ${plan === x.id ? 'border-amber-400/60 bg-amber-500/10' : 'border-white/10'} ${b ? 'opacity-50' : ''}`}
            title={b ?? ''}
          >
            <input type="radio" className="mt-0.5" checked={plan === x.id} onChange={() => setPlan(x.id)} />
            <span>
              <b>{x.name}</b>
              {x.cost ? <span className="text-[10px] text-slate-400"> · {bagText(x.cost)}</span> : null}
              <span className="block text-[10px] text-slate-400">{x.text}</span>
              {b && <span className="block text-[10px] text-amber-300">{b}</span>}
            </span>
          </label>
        );
      })}
      <div className="pt-1 text-[11px] uppercase tracking-wider text-slate-400">Al mando</div>
      <div className="grid grid-cols-2 gap-1">
        {modes.map((m) => (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            title={m.hint}
            className={`rounded border px-1 py-1 text-[11px] ${mode === m.id ? 'border-fuchsia-400 bg-fuchsia-950/50 text-fuchsia-100' : 'border-white/10 hover:bg-white/5'}`}
          >
            {m.label}
          </button>
        ))}
      </div>
      <div className="text-[10px] text-slate-500">
        {MODES.find((m) => m.id === mode)?.hint}
        {mode === 'rapido' &&
          pick.length > 0 &&
          ` Victoria estimada contra lo que sabes: ${Math.round(odds(c, pick, f.faction, known) * 100)} %${isProbed(c, target) ? '' : ' (sin sonda puede haber sorpresas)'}.`}
      </div>
      {duoBlock && <div className="text-[11px] text-amber-300">{duoBlock}</div>}
      <button disabled={!pick.length || !!pb || !!duoBlock} onClick={go} className="mt-1 w-full rounded-lg bg-red-700 px-3 py-2 text-sm font-bold hover:bg-red-600 disabled:opacity-40">
        {label} ({pick.length} unidades{mode === 'yo' ? '' : mode === 'duo' ? ' · con Circe' : ' · Circe al mando'})
      </button>
    </div>
  );
}

/** Lo que se sabe del enemigo: la Radio Libre da lo básico; una sonda demoníaca, todo (y los refuerzos ocultos). */
function Intel({ c, kind, target }: { c: CState; kind: Kind; target: string }) {
  const [, setN] = useState(0);
  const f = forceFor(c, kind, target);
  const sc = SCENARIOS.find((s) => s.faction === f.faction)!;
  const probed = isProbed(c, target);
  const list = (probed ? f.foes : f.base).map((id) => sc.enemies.find((e) => e.id === id)!).filter(Boolean);
  return (
    <div className={`rounded-md border p-2 text-[12px] ${probed ? 'border-violet-400/50 bg-violet-950/30' : 'border-white/10 bg-black/30'}`}>
      <div className="mb-1 flex items-center gap-2">
        <b className={probed ? 'text-violet-200' : 'text-slate-300'}>{probed ? '👁 Informe de la sonda demoníaca' : '📻 Lo que sabe la Radio Libre'}</b>
        {!probed && (
          <button
            disabled={!(c.probes ?? 0)}
            onClick={() => useProbe(target) && setN((n) => n + 1)}
            className="ml-auto rounded border border-violet-400/50 px-1.5 py-0.5 text-[10px] text-violet-200 hover:bg-violet-900/40 disabled:opacity-40"
            title={(c.probes ?? 0) ? '' : `Compra sondas en el Comercio (${bagText(PROBE_COST)} cada una)`}
          >
            👁 lanzar sonda ({c.probes ?? 0})
          </button>
        )}
      </div>
      {probed ? (
        <>
          {list.map((e) => (
            <div key={e.id} className={`flex gap-2 ${e.id === f.hidden ? 'font-bold text-amber-300' : ''}`}>
              <span className="flex-1">
                {e.id === f.hidden ? '⚠ ' : ''}
                {e.name}
                {e.leaderProfile ? ' (con líder)' : ''}
              </span>
              <span className="font-mono text-[10px] text-slate-400">
                M{e.stats.movement} R{e.stats.toughness} Sv{e.stats.save}+ H{e.stats.woundsPerModel}×{e.modelsCount} · {e.points} pts
              </span>
            </div>
          ))}
          <div className={f.hidden ? 'text-amber-300' : 'text-emerald-300'}>{f.hidden ? '⚠ Hay refuerzos ocultos: la Radio Libre no los había visto.' : '✔ Sin refuerzos ocultos.'}</div>
          <div className="text-[10px] text-slate-400">
            Total: {list.reduce((a, e) => a + e.points, 0)} pts de {f.faction}.
          </div>
        </>
      ) : (
        <>
          <div>
            {f.faction}: {list.map((e) => e.name.replace(/\s*\(×\d+\)/, '')).join(', ')}.
          </div>
          <div className="text-[10px] text-slate-500">¿Refuerzos ocultos? Desconocido. Una sonda demoníaca lo revela todo.</div>
        </>
      )}
    </div>
  );
}

function Detail({ c, sel, launch }: { c: CState; sel: Sel; launch: (over: Partial<BattleConfig>) => void }) {
  const [msg, setMsg] = useState('');
  useEffect(() => setMsg(''), [sel]);
  if (finaleNow(c)) {
    const site = finalSite(c);
    const ff = finalForce();
    const name = (fac: string, id: string) =>
      SCENARIOS.find((s) => s.faction === fac)!
        .enemies.find((e) => e.id === id)
        ?.name.replace(/\s*\(×\d+\)/, '') ?? id;
    return (
      <div className="space-y-2">
        <div className="font-display text-lg font-bold uppercase text-red-300">🛡 La Cruzada Imperial</div>
        <div className="text-sm text-slate-300">
          Varn y Brandt rodean {planetName(c, site)}. No hay más misiones: solo esta batalla. Se gana estando vivos al final de la ronda 5. Si cae, perderás {planetName(c, site)}
          {mine(c).length <= 1 ? ', tu último mundo: la Cruzada perecería' : ''}.
        </div>
        <div className="rounded-md border border-white/10 bg-black/30 p-2 text-[12px]">
          <div>
            <b className="text-sky-300">Space Marines de {leaderName(c, 'varn')}:</b> {ff.sm.map((id) => name('Space Marines', id)).join(', ')}
          </div>
          <div>
            <b className="text-amber-300">Astra Militarum de {leaderName(c, 'brandt')}:</b> {ff.am.map((id) => name('Astra Militarum', id)).join(', ')}
          </div>
          <div className="mt-1 text-lime-300">
            🟢 La horda de Grakkuz llegará en la ronda {orkRound()} {orkRound() === 2 ? '(te respetan: llegan antes)' : '(con más respeto orko llegarían en la ronda 2)'}.
          </div>
        </div>
        <ForcePicker c={c} kind="laststand" target={site} label="🛡 Resistir hasta el último hombre" />
      </div>
    );
  }
  if (c.defense) {
    return (
      <div className="space-y-2">
        <div className="font-display text-lg font-bold uppercase text-red-300">⚠ Defensa de {planetName(c, c.defense)}</div>
        <div className="text-sm text-slate-300">El Imperio ha desembarcado. Si no lo defiendes en tu próxima batalla, lo pierdes.</div>
        <Intel c={c} kind="defense" target={c.defense} />
        <ForcePicker c={c} kind="defense" target={c.defense} label="⚔ Defender" />
      </div>
    );
  }
  if (!sel) return <div className="text-sm text-slate-400">Elige una ruta (⚔ = punto de emboscada a tu alcance) o un planeta en el mapa.</div>;
  if (sel.k === 'route') {
    const r = routeById(c, sel.id) as Route | undefined;
    if (!r) return null;
    const e = escortOf(c, r);
    const f = raidForce(c, r);
    const block = raidBlock(c, r);
    const sc = SCENARIOS.find((s) => s.faction === f.faction)!;
    const foeNames = sc.enemies.filter((x) => f.foes.includes(x.id)).map((x) => x.name.replace(/\s*\(×\d+\)/, ''));
    return (
      <div className="space-y-2">
        <div className="font-display text-lg font-bold uppercase" style={{ color: FAC_INFO[r.owner].color }}>
          {r.name}
        </div>
        <div className="text-[12px] text-slate-400">
          {planetName(c, r.a)} ⇄ {planetName(c, r.b)} · {FAC_INFO[r.owner].name}
          {r.temp ? ` · solo hasta el turno ${r.temp - 1}` : ''}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {r.cargo.map((k) => (
            <span key={k} className="rounded border border-white/15 px-1.5 py-0.5 text-[12px]" style={{ color: RES_INFO[k].color }}>
              {RES_INFO[k].sign} {RES_INFO[k].name}
            </span>
          ))}
        </div>
        <div className="text-[12px]">
          Escolta <b className={e === 1 ? 'text-emerald-300' : e === 2 ? 'text-amber-300' : 'text-red-300'}>{ESCORT_NAME[e]}</b>: {foeNames.join(', ')} ({f.faction}).
          <div className="text-slate-500">
            Botín si vences: unos {8 + e * 6}–{13 + e * 6} de cada carga (la mitad si empatas). Mapa: {mapFor(c, 'raid', r.id)}.
          </div>
        </div>
        {!block && <Intel c={c} kind="raid" target={r.id} />}
        {block ? <div className="text-[12px] text-amber-300">{block}</div> : <ForcePicker c={c} kind="raid" target={r.id} label="⚔ Apostarse y asaltar" max={e + 2} />}
      </div>
    );
  }
  const p = P[sel.id];
  const owner = c.owner[p.id];
  const block = assaultBlock(c, p.id);
  const g = garrisonForce(c, p.id);
  return (
    <div className="space-y-2">
      <div className="font-display text-lg font-bold uppercase" style={{ color: FAC_INFO[owner].color }}>
        {planetName(c, p.id)}
      </div>
      <div className="text-[12px] text-slate-400">
        {TYPE_NAME[p.type]}
        {p.capital ? ' · capital' : ''} · {SECTORS[p.sector]} · {FAC_INFO[owner].name}
        {c.liberated.includes(p.id) ? ' · gobernado en asamblea' : ''}
      </div>
      {p.id === BIRTH && !c.conquests && (
        <div className="rounded border border-red-500/40 bg-red-950/40 px-2 py-1 text-[12px] text-red-200">Aquí nacerá The Anarchist Wind: al tomarlo se abren el comercio y la administración.</div>
      )}
      <div className="text-[12px]">Produce cada turno: {bagText(p.prod)}</div>
      {owner !== 'anarquia' && owner !== 'libre' && (
        <div className="text-[12px]">
          Guarnición: {'▮'.repeat(c.garrison[p.id] ?? 0) || 'ninguna'} · {g.faction} ({g.foes.length} unidades)
        </div>
      )}
      {owner === 'libre' && <div className="text-[12px]">Sin dueño: solo carroñeros orkos (2 unidades). Colonizarlo cuesta comida para los colonos.</div>}
      {owner !== 'anarquia' && planetInReach(c, p.id) && owner !== 'libre' && (c.garrison[p.id] ?? 0) > 0 && (
        <button
          onClick={() => setMsg(bombard(p.id) ?? 'Bombardeo completado: −1 guarnición.')}
          className="w-full rounded-lg border border-fuchsia-500/50 bg-fuchsia-950/40 px-3 py-1.5 text-[12px] font-bold text-fuchsia-200 hover:bg-fuchsia-900/60"
        >
          🎯 Circe: bombardeo de asedio (−1 guarnición · {bagText(BOMBARD_COST)})
        </button>
      )}
      {owner !== 'anarquia' && owner !== 'libre' && WORK_TYPES.includes(p.type) && (
        <div className="space-y-1 text-[12px]">
          <div>
            Descontento: <b className="text-red-300">{adm(c).unrest[p.id] ?? 0}</b>/100 {radioReaches(c, P, p.id) ? '· al alcance de la Radio Libre' : ''}
          </div>
          {radioReaches(c, P, p.id) && (
            <button
              onClick={() => setMsg(broadcast(p.id) ?? 'Emisión pirata en el aire: el descontento sube.')}
              disabled={!!canAgitate(c, P, p.id)}
              title={canAgitate(c, P, p.id) ?? ''}
              className="w-full rounded-lg border border-red-500/50 bg-red-950/40 px-3 py-1.5 font-bold text-red-200 hover:bg-red-900/60 disabled:opacity-40"
            >
              📻 Emisión pirata (+20 de descontento)
            </button>
          )}
        </div>
      )}
      {msg && <div className="text-[12px] text-fuchsia-200">{msg}</div>}
      {owner === 'anarquia' && <WorldAdmin c={c} id={p.id} />}
      <PlanetMissions c={c} id={p.id} launch={launch} assaultBlock={block} />
    </div>
  );
}

const PLANET_KINDS: { k: Kind; sign: string; label: string }[] = [
  { k: 'skirmish', sign: '⚔', label: 'Escaramuza en territorio enemigo' },
  { k: 'sack', sign: '🔥', label: 'Saqueo de ciudad' },
  { k: 'groundDef', sign: '🧨', label: 'Desactivar defensas terrestres' },
  { k: 'airDef', sign: '📡', label: 'Desactivar defensas antiaéreas' },
  { k: 'assault', sign: '⚑', label: 'Asalto planetario' },
];

/** Dónde vive cada líder: Varn en su bastión, Brandt en Hespera Prime (o con Varn si la pierde), Austral y Grakkuz en sus capitales. */
const SEATS: Record<string, string> = { varn: 'varn', brandt: 'hespera', austral: 'korvesa', grakkuz: 'grakkuz' };
const LEADER_FAC: Record<string, string> = { varn: 'imperio', brandt: 'imperio', austral: 'tau', grakkuz: 'orkos' };
const seatOf = (c: CState, who: string) => (who === 'brandt' && c.owner.hespera !== 'imperio' ? 'varn' : c.owner[SEATS[who]] === LEADER_FAC[who] ? SEATS[who] : null);

function PlanetMissions({ c, id, launch, assaultBlock: aBlock }: { c: CState; id: string; launch: (over: Partial<BattleConfig>) => void; assaultBlock: string | null }) {
  const owner = c.owner[id];
  const [k, setK] = useState<Kind | null>(null);
  useEffect(() => setK(null), [id]);
  if (owner === 'anarquia') return null;
  const leaders = TARGETS.filter((t) => seatOf(c, t.id) === id);
  const kinds =
    owner === 'libre' ? [{ k: 'assault' as Kind, sign: '⚑', label: 'Colonizar' }] : [...PLANET_KINDS, ...(leaders.length ? [{ k: 'assassinate' as Kind, sign: '🗡', label: 'Asesinar al líder' }] : [])];
  const [who, setWho] = useState<string | null>(null);
  useEffect(() => setWho(null), [id]);
  const blockOf = (x: Kind) => (x === 'assault' ? aBlock : x === 'assassinate' ? (who ? assassinBlock(c, who) : null) : strikeBlock(c, id, x));
  const sel = k ? kinds.find((x) => x.k === k) : null;
  const force = k ? missionForce(c, id, owner === 'libre' ? 'claim' : k) : null;
  return (
    <div className="space-y-1">
      <div className="text-[11px] uppercase tracking-wider text-slate-400">Misiones posibles</div>
      {kinds.map((x) => {
        const b = blockOf(x.k);
        return (
          <button
            key={x.k}
            onClick={() => setK(x.k)}
            className={`flex w-full items-center gap-2 rounded-md border px-2 py-1 text-left text-[12px] ${k === x.k ? 'border-amber-400/70 bg-amber-500/10' : 'border-white/10 hover:bg-white/5'} ${b ? 'opacity-50' : ''}`}
            title={b ?? ''}
          >
            <span>{x.sign}</span>
            <span className="flex-1">{x.label}</span>
            {b && <span className="text-[10px] text-slate-500">🔒</span>}
          </button>
        );
      })}
      {k === 'assassinate' && (
        <div className="mt-1 space-y-1 rounded-md border border-white/10 bg-black/30 p-2 text-[12px]">
          {leaders.map((x) => {
            const b = assassinBlock(c, x.id);
            return (
              <button
                key={x.id}
                disabled={!!b}
                onClick={() => setWho(x.id)}
                title={b ?? ''}
                className={`block w-full rounded border px-2 py-0.5 text-left text-[11px] ${who === x.id ? 'border-red-400 bg-red-950/40' : 'border-white/10 hover:bg-white/5'} disabled:opacity-40`}
              >
                🗡 {x.who} · {x.faction}
                {c.killed?.includes(x.id) ? ' (sucesor)' : ''}
                {b ? ` · ${b}` : ''}
              </button>
            );
          })}
          {who && !assassinBlock(c, who) && (
            <>
              <Intel c={c} kind="assassinate" target={who} />
              <ForcePicker c={c} kind="assassinate" target={who} label="🗡 Lanzar la incursión" max={3} />
            </>
          )}
        </div>
      )}
      {sel && k !== 'assassinate' && (
        <div className="mt-1 rounded-md border border-white/10 bg-black/30 p-2 text-[12px]">
          <div className="text-slate-300">
            Mapa: <b>{mapFor(c, k!, id)}</b> · Rival: {force?.faction} ({force?.foes.length} unidades)
          </div>
          <div className="text-slate-500">{MISSIONS.find((m) => m.id === k || (k === 'assault' && m.id === 'assault'))?.text}</div>
          {!blockOf(k!) && <Intel c={c} kind={owner === 'libre' ? 'claim' : k!} target={id} />}
          {blockOf(k!) ? (
            <div className="text-amber-300">{blockOf(k!)}</div>
          ) : (
            <ForcePicker
              c={c}
              kind={owner === 'libre' ? 'claim' : k!}
              target={id}
              label={`${sel.sign} ${sel.label}${k === 'assault' && owner !== 'libre' ? ` (${bagText(ASSAULT_COST)})` : ''}`}
              max={k === 'skirmish' ? 3 : undefined}
            />
          )}
        </div>
      )}
    </div>
  );
}

/** Tu rango en la Cruzada: abre misiones más duras. */
function Rank({ c }: { c: CState }) {
  const t = tier(c);
  return (
    <div className="space-y-1">
      {TIERS.map((x, i) => (
        <div key={x.name} className={`flex items-baseline gap-2 text-[12px] ${i === t ? 'text-amber-200' : i < t ? 'text-emerald-300' : 'text-slate-500'}`}>
          <b className="w-6 font-mono">{['I', 'II', 'III', 'IV', 'V'][i]}</b>
          <span className="flex-1">{x.name}</span>
          <span className="text-[10px]">{i === t ? '◀ tu rango' : i < t ? '✔' : x.need}</span>
        </div>
      ))}
    </div>
  );
}

function WorldAdmin({ c, id }: { c: CState; id: string }) {
  const a = adm(c);
  const p = P[id];
  const have = a.struct[id] ?? [];
  const [msg, setMsg] = useState('');
  if (!c.conquests) return <div className="text-[12px] text-slate-500">La administración se abre al conquistar tu primer mundo (Carcer-9).</div>;
  const prod = planetProd(c, p);
  return (
    <div className="space-y-1.5 rounded-md border border-red-500/30 bg-red-950/20 p-2 text-[12px]">
      <div className="font-bold uppercase tracking-wider text-red-200">🏛 Gobierno de este mundo</div>
      <div>Produce ahora: {bagText(prod) || 'nada'}</div>
      {p.id !== 'roca' && (
        <div className="flex gap-1">
          {(['asamblea', 'hierro'] as const).map((pol) => (
            <button
              key={pol}
              onClick={() => setWorldPolicy(id, pol)}
              className={`flex-1 rounded border px-2 py-1 ${(a.policy[id] ?? 'asamblea') === pol ? (pol === 'hierro' ? 'border-orange-400 bg-orange-950/50' : 'border-emerald-400 bg-emerald-950/40') : 'border-white/10 hover:bg-white/5'}`}
              title={pol === 'hierro' ? '×1,6 producción, −3 Pureza por turno' : 'producción normal; si está liberado, +0,5 Pureza por turno'}
            >
              {pol === 'asamblea' ? '✊ Asamblea' : '⛓ Mano de hierro'}
            </button>
          ))}
        </div>
      )}
      <div>
        Estructuras ({have.length}/{slotsOf(p)}): {have.map((sid) => `${SD[sid].sign} ${SD[sid].name}`).join(' · ') || 'ninguna'}
        {a.demon.includes(id) ? ' · 👁 Mundo Demoníaco' : a.corruption[id] ? ` · corrupción ${a.corruption[id]}/10` : ''}
      </div>
      {have.length < slotsOf(p) && (
        <div className="grid grid-cols-1 gap-1">
          {STRUCTS.filter((x) => !have.includes(x.id)).map((x) => {
            const b = buildStructBlock(id, x.id);
            return (
              <button
                key={x.id}
                disabled={!!b}
                onClick={() => buildStruct(id, x.id) && setMsg(`${x.name} construida.`)}
                className={`rounded border px-2 py-1 text-left disabled:opacity-40 ${x.kind === 'anarquia' ? 'border-red-400/30 hover:bg-red-900/30' : 'border-violet-400/30 hover:bg-violet-900/30'}`}
                title={b ?? x.text}
              >
                <div className="flex gap-1">
                  <span>{x.sign}</span>
                  <b>{x.name}</b>
                  <span className="ml-auto text-[10px] text-slate-400">{bagText(x.cost)}</span>
                </div>
                <div className="text-[10px] text-slate-400">{x.text}</div>
              </button>
            );
          })}
        </div>
      )}
      {msg && <div className="text-emerald-300">{msg}</div>}
    </div>
  );
}

function Admin({ c }: { c: CState }) {
  const a = adm(c);
  const lvl = purezaLevel(a.pureza);
  if (!c.conquests)
    return <div className="text-sm text-slate-400">La administración y el comercio se abren al conquistar tu primer mundo: Carcer-9, que pasará a llamarse «El nacimiento de The Anarchist Wind».</div>;
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-white/10 bg-black/30 p-3">
        <div className="flex items-baseline gap-2">
          <span className="font-display text-sm font-bold uppercase tracking-wider">✊ Pureza Anarquista</span>
          <span className="ml-auto font-mono">{a.pureza}/100</span>
        </div>
        <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full" style={{ width: `${a.pureza}%`, background: ['#dc2626', '#f97316', '#e2e8f0', '#34d399'][lvl] }} />
        </div>
        <div className="mt-1 text-[12px] text-slate-400">
          <b className="text-slate-200">{PUREZA_LEVELS[lvl].name}:</b> {PUREZA_LEVELS[lvl].hint} Sube con las estructuras anarquistas y los mundos en asamblea; baja con la mano de hierro y los
          saqueos.
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        {mine(c).map((p) => (
          <div key={p.id} className="rounded-xl border border-white/10 bg-black/30 p-2">
            <div className="mb-1 flex items-baseline gap-2">
              <b className="text-red-200">{planetName(c, p.id)}</b>
              <span className="text-[11px] text-slate-400">{TYPE_NAME[p.type]}</span>
            </div>
            <WorldAdmin c={c} id={p.id} />
          </div>
        ))}
      </div>
      <div className="text-[12px] text-slate-500">
        Las estructuras del Caos bendicen las batallas a 30" de su mundo y lo corrompen: con 10 de corrupción se convierte en Mundo Demoníaco (×1,5 producción y +2 de disformidad por turno, pero +10
        de Amenaza). La Radio Libre agita los mundos de trabajo enemigos a 35": al llegar a 100 de descontento se levantan solos.
      </div>
    </div>
  );
}

function ReportLine({ r }: { r: Report }) {
  return (
    <div className="flex gap-2 border-b border-white/5 py-1 text-[13px]">
      <button onClick={() => speak(`${r.name}: ${r.text}`, LD[r.who].voice)} className="h-fit rounded border border-white/15 px-1 text-[11px] hover:bg-white/10" title="Escuchar">
        🔊
      </button>
      <div>
        <b style={{ color: FAC_INFO[LD[r.who].fac].color }}>{r.name}</b>: «{r.text}»{r.effect && <div className="text-[11px] text-amber-300">→ {r.effect}</div>}
      </div>
    </div>
  );
}

function Vox({ c }: { c: CState }) {
  const hist = reportHistory(c);
  return (
    <div>
      <div className="font-display text-sm font-bold uppercase tracking-wider text-sky-300">📡 Partes interceptados</div>
      <div className="mb-2 text-[11px] text-slate-400">Cada turno, los cuatro líderes del sector dan sus órdenes, y lo que deciden cambia el mapa de verdad. La Radio Libre lo escucha todo.</div>
      {hist.length === 0 && <div className="text-[12px] text-slate-500">Aún nada: los primeros partes llegan al terminar tu primer turno.</div>}
      {hist.map((h) => (
        <div key={h.turn} className="mb-2">
          <div className="font-mono text-[11px] text-slate-500">Turno {h.turn}</div>
          {h.reports.map((r) => (
            <ReportLine key={r.who} r={r} />
          ))}
        </div>
      ))}
      {lastReports(c).length === 0 && hist.length > 0 && null}
    </div>
  );
}

/** La Liga Secreta: tratos con los orkos y el vox de Grakkuz (DeepSeek + Polly). */
function Liga({ c }: { c: CState }) {
  const lg = liga(c);
  const [msg, setMsg] = useState('');
  const [txt, setTxt] = useState('');
  const [busy, setBusy] = useState(false);
  const [targets, setTargets] = useState<Record<string, string>>({});
  const send = async () => {
    const t = txt.trim();
    if (!t || busy) return;
    setTxt('');
    setBusy(true);
    const r = await ligaTalk(t).finally(() => setBusy(false));
    speak(r, 'grakkuz');
  };
  return (
    <div>
      {!lg.open ? (
        <div className="text-[12px] text-slate-400">
          Los orkos todavía no saben quién eres. Cuando empieces a molestar al Imperio (Amenaza: Molestia) o el Kaudillo te escriba, se abrirá un canal de vox secreto.
        </div>
      ) : (
        <>
          <div className="mb-1 text-[12px]">
            Respeto orko: <b className="text-lime-200">{respect(c)}</b>/100 · tratos {lg.deals} · traiciones {lg.betrayals} · riesgo de que incumplan:{' '}
            <b className="text-red-300">{Math.round(betrayalChance(c) * 100)} %</b>
            {lg.truce && lg.truce > c.turn ? ` · tributo pagado hasta el turno ${lg.truce}` : ''}
          </div>
          <div className="mb-2 text-[11px] text-slate-500">El respeto crece con tus victorias y con los tratos cumplidos. Un orko es un orko: puede quedarse el pago… o venir a por tus almacenes.</div>
          <div className="space-y-1">
            {DEALS.map((d) => {
              const b = dealBlock(c, d);
              const opts = dealTargets(c, d);
              const tg = targets[d.id] ?? opts[0]?.id;
              return (
                <div key={d.id} className="rounded border border-white/10 bg-black/30 px-2 py-1 text-[12px]">
                  <div className="flex items-center gap-2">
                    <b className="text-lime-100">{d.name}</b>
                    <span className="text-[10px] text-slate-400">{bagText(d.cost)}</span>
                    {d.target && (
                      <select
                        value={tg}
                        onChange={(e) => setTargets((t) => ({ ...t, [d.id]: e.target.value }))}
                        className="ml-auto max-w-[180px] rounded border border-white/15 bg-black/60 px-1 text-[11px]"
                      >
                        {opts.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      disabled={!!b}
                      title={b ?? ''}
                      onClick={() => setMsg(makeDeal(d.id, tg))}
                      className={`${d.target ? '' : 'ml-auto'} rounded border border-lime-500/50 px-2 py-0.5 text-[11px] text-lime-200 hover:bg-lime-900/40 disabled:opacity-40`}
                    >
                      cerrar trato
                    </button>
                  </div>
                  <div className="text-[10px] text-slate-400">{d.text}</div>
                </div>
              );
            })}
          </div>
          {msg && <div className="mt-1 text-[12px] text-lime-200">{msg}</div>}
          <div className="mt-2 max-h-64 space-y-1 overflow-y-auto rounded border border-white/10 bg-black/40 p-2">
            {lg.chat.length === 0 && <div className="text-[12px] text-slate-500">Canal abierto. Krrzzt… Di algo.</div>}
            {lg.chat.map((m, i) => (
              <div key={i} className={`text-[12px] ${m.who === 'rey' ? 'text-right text-red-200' : 'text-lime-200'}`}>
                <b>{m.who === 'rey' ? 'Tú' : 'Grakkuz'}:</b> {m.text}
              </div>
            ))}
            {busy && <div className="animate-pulse text-[12px] text-lime-300/70">Grakkuz gruñe por el vox…</div>}
          </div>
          <div className="mt-1 flex gap-1">
            <input
              value={txt}
              onChange={(e) => setTxt(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void send()}
              placeholder="Habla con el Kaudillo…"
              className="flex-1 rounded border border-white/15 bg-black/60 px-2 py-1 text-[12px]"
            />
            <button onClick={() => void send()} disabled={busy || !txt.trim()} className="rounded bg-lime-800 px-3 text-[12px] font-bold disabled:opacity-40">
              ➤
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Charla con Circe: consejos sobre los próximos movimientos (DeepSeek + Polly). */
function CirceChat({ c }: { c: CState }) {
  const [txt, setTxt] = useState('');
  const [busy, setBusy] = useState(false);
  const chat = consejo(c);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [chat.length, busy]);
  const send = async (q?: string) => {
    const t = (q ?? txt).trim();
    if (!t || busy) return;
    setTxt('');
    setBusy(true);
    const r = await circeTalk(t).finally(() => setBusy(false));
    speak(r, 'circe');
  };
  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
        {chat.length === 0 && <div className="text-[12px] text-slate-400">Pregúntale qué atacar, qué comprar, cómo tratar a los orkos… Ella ve todo el mapa.</div>}
        {chat.map((m, i) => (
          <div key={i} className={`text-[13px] ${m.who === 'rey' ? 'text-right text-red-200' : 'text-fuchsia-100'}`}>
            {m.who === 'circe' && (
              <button onClick={() => speak(m.text, 'circe')} className="mr-1 text-[11px] opacity-60 hover:opacity-100" title="Escuchar">
                🔊
              </button>
            )}
            {m.text}
          </div>
        ))}
        {busy && <div className="animate-pulse text-[12px] text-fuchsia-300/70">Circe piensa…</div>}
        <div ref={end} />
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {['¿Qué hago ahora?', '¿Qué compro?', '¿Cómo voy hacia el Final?'].map((q) => (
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
      <div className="mt-1 flex gap-1">
        <input
          value={txt}
          onChange={(e) => setTxt(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void send()}
          placeholder="Habla con Circe…"
          className="flex-1 rounded border border-white/15 bg-black/60 px-2 py-1 text-[12px]"
        />
        <button onClick={() => void send()} disabled={busy || !txt.trim()} className="rounded bg-fuchsia-800 px-3 text-[12px] font-bold disabled:opacity-40">
          ➤
        </button>
      </div>
    </div>
  );
}

function Commerce({ c }: { c: CState }) {
  const L = legion();
  const [msg, setMsg] = useState('');
  const [who, setWho] = useState<string>('');
  const alive = available();
  const unit = alive.includes(who) ? who : alive[0];
  const m = market(c);
  const btn = 'rounded border px-2 py-0.5 text-[11px] disabled:opacity-40';
  return (
    <div className="space-y-3">
      {msg && <div className="rounded-lg border border-emerald-400/40 bg-emerald-950/30 px-3 py-1.5 text-[12px] text-emerald-200">{msg}</div>}
      <div className="rounded-xl border border-fuchsia-500/40 bg-fuchsia-950/15 p-3">
        <div className="font-display text-sm font-bold uppercase tracking-wider text-fuchsia-300">🎯 La Legión de Asedio de Circe crece</div>
        <div className="mb-2 text-[11px] text-slate-400">Las unidades compradas luchan como cualquier otra: ganan experiencia, reciben Marcas y, si caen, se resucitan o se reclutan de nuevo.</div>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {SIEGE_SHOP.map((u) => {
            const owned = m.owned.includes(u.id);
            const b = unitShopBlock(u.id);
            return (
              <div key={u.id} className={`rounded-lg border p-2 text-[12px] ${owned ? 'border-emerald-400/40 bg-emerald-950/20' : 'border-white/10 bg-black/30'}`}>
                <div className="flex items-baseline gap-2">
                  <b className="text-fuchsia-100">{siegeName(u.id)}</b>
                  <span className="text-[10px] text-slate-500">{SCEN_UNIT[u.id]}</span>
                </div>
                <div className="text-[11px] text-slate-400">{u.text}</div>
                {owned ? (
                  <div className="mt-1 text-emerald-300">{L[u.id]?.fallen ? '☠ caída' : '✔ en la legión'}</div>
                ) : (
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-[11px] text-slate-300">
                      {bagText(u.cost)}
                      {u.warp ? ` · ${u.warp} 🌀` : ''}
                    </span>
                    <button
                      disabled={!!b}
                      title={b ?? ''}
                      onClick={() => buyUnit(u.id) && setMsg(`${siegeName(u.id)} se une a la legión de Circe.`)}
                      className={`${btn} ml-auto border-fuchsia-400/50 text-fuchsia-200 hover:bg-fuchsia-900/40`}
                    >
                      comprar
                    </button>
                  </div>
                )}
                {!owned && b && b !== 'Faltan recursos.' && <div className="text-[10px] text-amber-300/80">{b}</div>}
              </div>
            );
          })}
        </div>
      </div>
      <div className="rounded-xl border border-sky-500/30 bg-sky-950/10 p-3">
        <div className="font-display text-sm font-bold uppercase tracking-wider text-sky-300">⚙ Equipo para tus unidades</div>
        <div className="mb-2 text-[11px] text-slate-400">Hasta 2 piezas por unidad. Si la unidad cae, el equipo se pierde con ella.</div>
        {alive.length ? (
          <>
            <select value={unit} onChange={(e) => setWho(e.target.value)} className="mb-2 rounded border border-white/15 bg-black/60 px-2 py-1 text-[12px]">
              {alive.map((id) => (
                <option key={id} value={id}>
                  {unitName(id)}
                  {(L[id]?.gear ?? []).length ? ` (${(L[id].gear ?? []).map(gearName).join(', ')})` : ''}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-1 gap-1 md:grid-cols-2">
              {GEAR.map((g) => {
                const b = gearBlock(unit, g.id);
                return (
                  <button
                    key={g.id}
                    disabled={!!b}
                    title={b ?? ''}
                    onClick={() => buyGear(unit, g.id) && setMsg(`${unitName(unit)} recibe ${gearName(g.id)}.`)}
                    className="rounded border border-sky-400/30 px-2 py-1 text-left text-[12px] hover:bg-sky-900/30 disabled:opacity-40"
                  >
                    <div className="flex gap-2">
                      <b>{gearName(g.id)}</b>
                      <span className="ml-auto text-[10px] text-slate-400">{bagText(g.cost)}</span>
                    </div>
                    <div className="text-[10px] text-slate-400">{gearText(g.id)}</div>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <div className="text-[12px] text-slate-500">No te queda ninguna unidad en pie.</div>
        )}
      </div>
      <div className="rounded-xl border border-amber-500/30 bg-amber-950/10 p-3">
        <div className="font-display text-sm font-bold uppercase tracking-wider text-amber-300">🪙 El mercado de Ulla Varr, mercader renegada</div>
        <div className="my-2 flex items-center gap-2 rounded border border-violet-400/40 bg-violet-950/30 px-2 py-1.5 text-[12px]">
          <span>👁</span>
          <span className="flex-1">
            <b className="text-violet-200">Sonda demoníaca</b> · tienes {c.probes ?? 0}
            <span className="block text-[10px] text-slate-400">
              Un diablillo atado a un auspex: antes de una misión revela la guarnición enemiga entera, con perfiles y puntos, y si hay refuerzos ocultos (30 % de las veces).
            </span>
          </span>
          <button
            onClick={() => buyProbe() && setMsg('Ulla Varr te entrega una sonda demoníaca en una jaula de plata.')}
            disabled={!canPay(c, PROBE_COST)}
            className={`${btn} border-violet-400/50 text-violet-200 hover:bg-violet-900/40`}
          >
            comprar · {bagText(PROBE_COST)}
          </button>
        </div>
        <div className="mb-2 text-[11px] text-slate-400">
          Compra y vende en lotes de {LOT}, pagando en oro. Los precios cambian cada turno. Tienes {c.res.oro} de oro.
        </div>
        <div className="grid grid-cols-1 gap-1 md:grid-cols-2">
          {TRADED.map((r) => (
            <div key={r} className="flex items-center gap-2 rounded border border-white/10 bg-black/30 px-2 py-1 text-[12px]">
              <span>{RES_INFO[r].sign}</span>
              <span>{RES_INFO[r].name}</span>
              <span className="text-[10px] text-slate-500">{trend(c, r)}</span>
              <button
                disabled={!!tradeBlock(r, 'buy')}
                title={tradeBlock(r, 'buy') ?? ''}
                onClick={() => trade(r, 'buy') && setMsg(`Compras ${LOT} de ${RES_INFO[r].name}.`)}
                className={`${btn} ml-auto border-amber-400/40 text-amber-200 hover:bg-amber-900/30`}
              >
                comprar {LOT} · {buyPrice(c, r)} oro
              </button>
              <button
                disabled={!!tradeBlock(r, 'sell')}
                title={tradeBlock(r, 'sell') ?? ''}
                onClick={() => trade(r, 'sell') && setMsg(`Vendes ${LOT} de ${RES_INFO[r].name}.`)}
                className={`${btn} border-white/20 hover:bg-white/10`}
              >
                vender {LOT} · {sellPrice(c, r)} oro
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
const SCEN_UNIT: Record<string, string> = { warpsmith: 'Warpsmith', cultists: 'Chaos Cultists ×20', forgefiend: 'Forgefiend', defiler: 'Defiler', predator: 'Chaos Predator' };

function Armies({ c }: { c: CState }) {
  const L = legion();
  const [msg, setMsg] = useState('');
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {LEGIONS.map((l) => (
        <div key={l.id} className={`rounded-xl border p-3 ${l.id === 'rey' ? 'border-red-500/40 bg-red-950/15' : 'border-fuchsia-500/40 bg-fuchsia-950/15'}`}>
          <div className={`font-display text-sm font-bold uppercase tracking-wider ${l.id === 'rey' ? 'text-red-300' : 'text-fuchsia-300'}`}>{l.name}</div>
          <div className="mb-2 text-[11px] text-slate-400">{l.role}</div>
          {(l.id === 'rey' ? l.units : circeUnits(c)).map((id) => {
            const v = L[id];
            return (
              <div key={id} className="flex items-center gap-2 border-b border-white/5 py-1 text-[12px]">
                <span className={v.fallen ? 'text-slate-500 line-through' : ''}>{unitTag(id)}</span>
                {v.fallen && (
                  <span className="ml-auto flex gap-1">
                    <span className="text-[10px] text-slate-500">resucitar en el Templo: {reviveCost(v)} 🌀</span>
                    <button
                      disabled={!canPay(c, RECRUIT_COST)}
                      onClick={() => recruit(id) && setMsg(`${unitName(id)}: nuevos voluntarios (sin rango).`)}
                      className="rounded border border-white/15 px-1.5 text-[10px] hover:bg-white/10 disabled:opacity-40"
                      title={`Reclutar de nuevo: ${bagText(RECRUIT_COST)}`}
                    >
                      reclutar
                    </button>
                  </span>
                )}
              </div>
            );
          })}
          {l.id === 'circe' && SIEGE_SHOP.some((u) => !market(c).owned.includes(u.id)) && (
            <div className="mt-2 text-[11px] text-slate-500">
              Se compran en el Comercio:{' '}
              {SIEGE_SHOP.filter((u) => !market(c).owned.includes(u.id))
                .map((u) => siegeName(u.id))
                .join(', ')}
              .
            </div>
          )}
        </div>
      ))}
      {msg && <div className="text-[12px] text-emerald-300 md:col-span-2">{msg}</div>}
    </div>
  );
}

function Victories({ c }: { c: CState }) {
  const db = dysonBlock(c);
  return (
    <div className="space-y-2">
      {victories(c).map((v) => (
        <div
          key={v.id}
          className={`rounded-lg border p-2 ${v.final ? 'border-amber-400/60 bg-amber-950/20' : c.feats?.includes(v.id) ? 'border-emerald-400/40 bg-emerald-950/20' : 'border-white/10 bg-black/30'}`}
        >
          <div className="flex items-baseline gap-2">
            <span className="text-lg">{v.sign}</span>
            <span className="font-display text-sm font-bold uppercase tracking-wider">{v.name}</span>
            <span className="ml-auto font-mono text-[12px] text-slate-300">{v.soon ? 'final de campaña' : v.id === 'mercado' ? `${Math.round(v.have * 100)} %` : `${v.have}/${v.need}`}</span>
          </div>
          <div className="text-[12px] text-slate-400">{v.text}</div>
          {v.reward && (
            <div className={`text-[11px] ${c.feats?.includes(v.id) ? 'text-emerald-300' : 'text-slate-500'}`}>
              {c.feats?.includes(v.id) ? '✔ Gesta cumplida' : 'Gesta'} · recompensa: {v.reward}
            </div>
          )}
          {!v.soon && (
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-amber-400" style={{ width: `${Math.min(100, (v.have / v.need) * 100)}%` }} />
            </div>
          )}
          {v.id === 'tecno' && c.dyson < 5 && (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px]">
              <span className="text-slate-300">
                Siguiente etapa: {DYSON[c.dyson].name} — {bagText(DYSON[c.dyson].cost)}
              </span>
              <button disabled={!!db} onClick={buildDyson} className="rounded border border-violet-400/50 px-2 py-0.5 text-violet-200 hover:bg-violet-900/40 disabled:opacity-40" title={db ?? ''}>
                Construir
              </button>
              {db && <span className="text-amber-300/80">{db}</span>}
            </div>
          )}
          {v.id === 'mercado' && !c.bought && (
            <button
              disabled={!canPay(c, MARKET_COST)}
              onClick={buyFleet}
              className="mt-1 rounded border border-yellow-400/50 px-2 py-0.5 text-[12px] text-yellow-200 hover:bg-yellow-900/40 disabled:opacity-40"
            >
              Comprar la flota
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

const LOG_COLOR: Record<string, string> = {
  guerra: 'text-rose-300',
  tuyo: 'text-red-200',
  imperio: 'text-amber-200',
  tau: 'text-sky-300',
  orkos: 'text-lime-300',
  aviso: 'text-yellow-200',
  victoria: 'text-fuchsia-200 font-bold',
};

type Menu = 'estado' | 'recursos' | 'legiones' | 'admin' | 'comercio' | 'vox' | 'gestas' | 'parte';
const MENUS: { id: Menu; label: string; w: number }[] = [
  { id: 'estado', label: '⚑ Estado', w: 340 },
  { id: 'recursos', label: '⛁ Recursos', w: 360 },
  { id: 'legiones', label: '⚔ Legiones', w: 640 },
  { id: 'admin', label: '🏛 Administración', w: 620 },
  { id: 'comercio', label: '🪙 Comercio', w: 680 },
  { id: 'vox', label: '📡 Vox', w: 520 },
  { id: 'gestas', label: '🏆 Gestas', w: 560 },
  { id: 'parte', label: '📜 Parte', w: 560 },
];
type Side = 'sel' | 'circe' | 'grakkuz' | null;
const TOUR_KEY = 'aw-cruz-tour';

/** Entrada de la Cruzada: sin campaña, la pantalla para empezar la Gran Cruzada (galaxia v2); con una cruzada antigua
 * de 25 planetas, la pantalla clásica. */
export default function Cruzada({ onClose, onLaunch }: { onClose: () => void; onLaunch: (over: Partial<BattleConfig>) => void }) {
  useEffect(() => {
    sfx.sceneMusic('entropy');
    return () => sfx.leaveScene('entropy');
  }, []);
  useTick();
  const [ready, setReady] = useState(false);
  useEffect(() => void loadTemple().then(() => setReady(true)), []);
  const raw = temple().crusade as { v?: number } | undefined;
  if (!ready) return <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#070a0f] text-slate-400">Abriendo los mapas estelares…</div>;
  if (raw && raw.v !== 2) return <CruzadaClasica onClose={onClose} onLaunch={onLaunch} />;
  if (raw) return <Galaxia onClose={onClose} />;
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#070a0f] p-4 text-slate-100">
      <button onClick={onClose} className="absolute right-3 top-2 rounded-md px-2 py-1 text-slate-400 hover:bg-white/10" title="Volver al menú">
        ✕
      </button>
      <div className="max-w-2xl space-y-4 text-center">
        <div className="font-display text-sm font-bold uppercase tracking-[0.35em] text-slate-400">{temple().name ?? 'Nueva cruzada'}</div>
        <div className="text-lg text-slate-200">Roca Negra. Un asteroide hueco, dos legiones y ningún amo.</div>
        <div className="text-sm text-slate-400">
          Una galaxia entera, distinta cada vez: cientos de sistemas solares, el Imperio, los T'au y los orkos en sus fronteras y, entre ellos, la zona muerta. Tú empiezas en un sector aislado, en el
          centro, sin ver más allá de tus vecinos. El final es conquistarlo todo… o perecer en el intento.
        </div>
        <button onClick={() => startGalaxy()} className="rounded-lg bg-red-700 px-6 py-3 font-display text-lg font-bold uppercase tracking-wider hover:bg-red-600">
          Empezar la Cruzada
        </button>
      </div>
    </div>
  );
}

function CruzadaClasica({ onClose, onLaunch }: { onClose: () => void; onLaunch: (over: Partial<BattleConfig>) => void }) {
  useTick();
  const [ready, setReady] = useState(false);
  const [sel, setSelRaw] = useState<Sel>(null);
  const [side, setSide] = useState<Side>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [menuX, setMenuX] = useState(0);
  const [listening, setListening] = useState(false);
  const [fresh, setFresh] = useState<Report[] | null>(null);
  const [templo, setTemplo] = useState(false);
  const [tour, setTour] = useState(false);
  const [music, setMusicOn] = useState(sfx.isMusicOn());
  const [voiceOk, voiceOn] = useVoice();
  const btns = useRef<Record<string, HTMLButtonElement | null>>({});
  useEffect(() => void loadTemple().then(() => setReady(true)), []);
  void temple();
  const c = crusade();
  const lv = c ? threatLevel(c.threat) : 0;
  const log = useMemo(() => (c ? [...c.log].reverse() : []), [c, c?.log.length]);
  const [quick, setQuick] = useState<string[] | null>(null);
  const setSel = (x: Sel) => {
    setSelRaw(x);
    setSide(x ? 'sel' : null);
    setMenu(null);
  };
  const openMenu = (m: Menu | null) => {
    setMenu(m);
    if (!m) return;
    const b = btns.current[m]?.getBoundingClientRect();
    const w = Math.min(MENUS.find((x) => x.id === m)!.w, window.innerWidth - 16);
    setMenuX(Math.max(8, Math.min(window.innerWidth - w - 8, b ? b.left : 8)));
  };
  // cada turno nuevo, los líderes de facción dan sus órdenes (DeepSeek) y la Radio Libre intercepta sus partes
  useEffect(() => {
    if (!ready || !c || !leadersDue(c) || listening) return;
    setListening(true);
    void leadersAct()
      .then((r) => {
        if (!r.length) return;
        setFresh(r);
        for (const x of r) speak(`${x.name}: ${x.text}`, LD[x.who].voice);
      })
      .finally(() => setListening(false));
  }, [ready, c?.turn]);
  // la primera vez, el tutorial se abre solo
  useEffect(() => {
    if (!ready || !c || localStorage.getItem(TOUR_KEY)) return;
    localStorage.setItem(TOUR_KEY, '1'); // solo la primera vez; después, a demanda con ❓
    setTour(true);
  }, [ready, !!c]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && !tour && (menu ? setMenu(null) : side ? setSide(null) : null);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [menu, side, tour]);
  const urgent = !!c && (finaleNow(c) || !!c.defense);
  const pendingCfg = () => ({
    scenario: SCENARIOS.findIndex((s) => s.faction === c!.pending!.faction),
    map: mapFor(c!, c!.pending!.kind, c!.pending!.target) as BattleConfig['map'],
    army: c!.pending!.army,
    foes: c!.pending!.foes,
    crusade: c!.pending!.tag,
  });

  const steps: TourStep[] = c
    ? [
        {
          target: 'map',
          title: 'El sector Ceniza-Austral',
          text: 'Este mapa es tu Cruzada. Tres regiones: los Confines de Varn, del Imperio; la Frontera del Fuego Austral, donde el Imperio y los Tau se matan entre ellos; y los Páramos de Grakkuz, de los orkos. Cada punto es un planeta: rojo, tuyo; dorado, del Imperio; azul, de los Tau; verde, de los orkos; gris, sin dueño.',
          before: () => setSel(null),
        },
        {
          target: 'map',
          title: 'Rutas, convoyes y alcance',
          text: 'Las líneas son rutas de comercio y el puntito que viaja es un convoy. El rombo con espadas marca una emboscada a tu alcance. El círculo ámbar punteado rodea los planetas a los que llegan tus naves. Las barritas bajo un planeta son su guarnición, y la barra roja, su descontento.',
        },
        {
          target: 'side',
          title: 'Las misiones salen del mapa',
          text: 'No hay lista de misiones: pulsa un planeta o un rombo y aquí aparece todo lo que puedes hacer allí. Asaltar, saquear, sabotear defensas, bombardear, emitir propaganda pirata, o asesinar a un líder en su capital. Eliges la fuerza, el plan, y quién manda: tú, los dos juntos en dos contra dos, o yo sola. Cada misión consume un turno.',
          before: () => {
            const t = PLANETS.find((p) => c.owner[p.id] !== 'anarquia' && planetInReach(c, p.id)) ?? PLANETS.find((p) => p.id === BIRTH)!;
            setSel({ k: 'planet', id: t.id });
          },
        },
        {
          target: ['m-estado', 'panel'],
          title: 'Estado',
          text: 'Turno, mundos, Amenaza imperial y Pureza Anarquista, y tu rango, que abre misiones más duras. Con Amenaza setenta y cinco llega la Cruzada Imperial. Aquí también puedes abandonar la campaña.',
          before: () => (setSide(null), openMenu('estado')),
        },
        {
          target: ['m-recursos', 'panel'],
          title: 'Recursos',
          text: 'Lo que tienes en los almacenes: ceramita, alimentos, armas, explosivos, oro, diamantes, adamantium y materia oscura. La materia oscura se puede quemar para alimentar la disformidad, que es la moneda del Templo.',
          before: () => openMenu('recursos'),
        },
        {
          target: ['m-legiones', 'panel'],
          title: 'Las dos legiones',
          text: 'Tu legión de asalto y mi legión de asedio. Ves el rango de cada unidad, quién ha caído, y puedes reclutar voluntarios. Lo que muere en batalla, muerto queda, hasta que lo resucites en el Templo.',
          before: () => openMenu('legiones'),
        },
        {
          target: ['m-admin', 'panel'],
          title: 'Administración',
          text: 'Tus mundos libres: estructuras que construir, la política de cada mundo, la producción y la Pureza Anarquista. Se abre cuando conquistas tu primer mundo.',
          before: () => openMenu('admin'),
        },
        {
          target: ['m-comercio', 'panel'],
          title: 'Comercio',
          text: 'El mercado de Ulla Varr: compra unidades para mi legión de asedio, equipo para tus veteranos, sondas demoníacas para espiar guarniciones, y compra y vende recursos. Los precios cambian cada turno.',
          before: () => openMenu('comercio'),
        },
        {
          target: ['m-vox', 'panel'],
          title: 'El Vox',
          text: 'La Radio Libre intercepta cada turno las órdenes de los cuatro líderes del sector. Lo que deciden cambia el mapa de verdad: refuerzos, ofensivas, saqueos.',
          before: () => openMenu('vox'),
        },
        {
          target: ['m-gestas', 'panel'],
          title: 'Gestas y el Final',
          text: 'El único final es conquistar los veinticinco mundos, o perecer quedándote sin ninguno. Las gestas, como la Esfera de Dyson o la Gran Huelga, dan recompensas por el camino.',
          before: () => openMenu('gestas'),
        },
        {
          target: ['m-parte', 'panel'],
          title: 'Parte de guerra',
          text: 'La crónica de la Cruzada, turno a turno: batallas, conquistas, traiciones y todo lo que ha pasado.',
          before: () => openMenu('parte'),
        },
        {
          target: 'templo',
          title: 'El Templo',
          text: 'Desde aquí vas al Templo de los cuatro dioses: pactas bendiciones para la próxima batalla y resucitas a tus caídos con disformidad. Al cerrarlo vuelves a la Cruzada.',
          before: () => openMenu(null),
        },
        { target: 'circe', title: 'Habla conmigo', text: 'Pulsa mi insignia y hablamos: qué atacar, qué comprar, cómo ir hacia el Final. Veo todo el mapa y te contesto en voz alta.' },
        {
          target: 'grakkuz',
          title: 'Los orkos de Grakkuz',
          text: 'La insignia verde es el vox de la Liga Secreta. Cuando los orkos sepan quién eres, podrás cerrar tratos con Grakkuz y charlar con él. Ojo: es un orko, puede traicionarte.',
        },
        {
          target: 'alertas',
          title: 'Avisos',
          text: 'Aquí abajo salen los avisos: batallas a medias, partes interceptados, defensas urgentes y la llegada de la Cruzada Imperial. Púlsalos para actuar.',
        },
        { target: 'audio', title: 'Música y voces', text: 'Enciende o apaga la música y las voces.' },
        { target: ['ayuda', 'cerrar'], title: 'Ayuda y salir', text: 'La interrogación repite este tutorial cuando quieras. La equis vuelve al menú. Y ahora, mi Rey, a por el sector.' },
      ]
    : [];

  const drop = (
    <>
      {menu === 'estado' && c && (
        <div className="space-y-2 text-[13px]">
          <div>
            Turno <b>{c.turn}</b> · Mundos <b>{mine(c).length}</b>/25 · 🌀 Disformidad <b>{warp()}</b>
          </div>
          <div title={THREAT_LEVELS[lv].hint}>
            Amenaza: <b className={['text-emerald-300', 'text-amber-300', 'text-orange-400', 'text-red-400'][lv]}>{THREAT_LEVELS[lv].name}</b> ({c.threat}/75)
            <div className="text-[11px] text-slate-500">{THREAT_LEVELS[lv].hint}</div>
          </div>
          <div>
            Pureza Anarquista: <b className={['text-red-400', 'text-orange-400', 'text-slate-200', 'text-emerald-300'][purezaLevel(adm(c).pureza)]}>{PUREZA_LEVELS[purezaLevel(adm(c).pureza)].name}</b>{' '}
            ({adm(c).pureza})<div className="text-[11px] text-slate-500">{PUREZA_LEVELS[purezaLevel(adm(c).pureza)].hint}</div>
          </div>
          <div className="border-t border-white/10 pt-2 text-[11px] uppercase tracking-wider text-slate-400">Rango</div>
          <Rank c={c} />
          <button
            onClick={() =>
              confirm('¿Reiniciar esta cruzada desde cero? Se pierden el mapa, la legión y el Templo de esta cruzada (las demás cruzadas guardadas no se tocan).') && (restartCrusade(), setMenu(null))
            }
            className="pt-1 text-[11px] text-slate-500 hover:text-red-300"
          >
            ↺ reiniciar esta cruzada
          </button>
          <div className="text-[10px] text-slate-600">Para empezar otra sin perder esta: pantalla de inicio → 📂 Cargar cruzada.</div>
        </div>
      )}
      {menu === 'recursos' && c && (
        <div className="space-y-1">
          {RES.map((k) => (
            <div key={k} className="flex items-center gap-2 text-[13px]">
              <span style={{ color: RES_INFO[k].color }}>{RES_INFO[k].sign}</span>
              <span className="flex-1">{RES_INFO[k].name}</span>
              <b className="font-mono">{c.res[k]}</b>
            </div>
          ))}
          <button
            disabled={c.res.materia < 1}
            onClick={() => feedWarp(5)}
            className="mt-2 w-full rounded-lg border border-violet-500/50 px-2 py-1 text-[12px] text-violet-200 hover:bg-violet-900/40 disabled:opacity-40"
            title="1 de materia oscura → 2 de disformidad"
          >
            🌑→🌀 Alimentar la disformidad (5 de materia)
          </button>
        </div>
      )}
      {menu === 'legiones' && c && <Armies c={c} />}
      {menu === 'admin' && c && <Admin c={c} />}
      {menu === 'comercio' && c && <Commerce c={c} />}
      {menu === 'vox' && c && <Vox c={c} />}
      {menu === 'gestas' && c && <Victories c={c} />}
      {menu === 'parte' && c && (
        <div className="space-y-1">
          {log.map((l, i) => (
            <div key={i} className={`text-[13px] ${LOG_COLOR[l.kind] ?? ''}`}>
              <span className="mr-2 font-mono text-[11px] text-slate-500">T{l.turn}</span>
              {l.text}
            </div>
          ))}
        </div>
      )}
    </>
  );

  const chip = 'pointer-events-auto rounded-lg border px-3 py-1.5 text-left text-[12px] shadow-lg backdrop-blur';
  const iconBtn = 'rounded-md px-2 py-1 text-[15px] text-slate-300 hover:bg-white/10';
  return (
    <CruzCtx.Provider
      value={{
        launch: onLaunch,
        report: (n) => {
          setQuick(n);
          setSel(null);
        },
      }}
    >
      {quick && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/70 p-4" onClick={() => setQuick(null)}>
          <div className="w-full max-w-lg rounded-2xl border border-fuchsia-500/50 bg-[#140a1a] p-4 text-slate-100 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 font-display text-lg font-bold uppercase tracking-wider text-fuchsia-300">🎯 Informe de Circe</div>
            {quick.map((n, i) => (
              <div key={i} className={`text-[13px] ${i === 0 ? 'mb-1 font-bold text-fuchsia-100' : 'text-slate-200'}`}>
                {n}
              </div>
            ))}
            <button onClick={() => setQuick(null)} className="mt-3 rounded-lg bg-fuchsia-800 px-4 py-2 text-sm font-bold hover:bg-fuchsia-700">
              Volver al mapa
            </button>
          </div>
        </div>
      )}
      {templo && (
        <div className="relative z-[150]">
          <Templo onClose={() => setTemplo(false)} />
        </div>
      )}
      {tour && (
        <Tour
          steps={steps}
          voice="circe"
          onClose={() => {
            setTour(false);
            setMenu(null);
            setSel(null);
            localStorage.setItem(TOUR_KEY, '1');
          }}
        />
      )}
      <div className="fixed inset-0 z-[120] flex flex-col bg-[#0b1016] text-slate-100">
        {/* barra fina: desplegables */}
        <div className="flex h-11 shrink-0 items-center gap-1 border-b border-white/10 bg-[#0E1318] px-2">
          <div className="mr-2 max-w-[220px] truncate font-display text-sm font-bold uppercase tracking-widest text-red-400" title={temple().name ?? ''}>
            🌌 {temple().name ?? 'Cruzada'}
            {c ? <span className="ml-2 text-slate-400">T{c.turn}</span> : null}
          </div>
          {c &&
            MENUS.map((m) => (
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
          {c && (
            <button
              data-tour="templo"
              onClick={() => (setMenu(null), setTemplo(true))}
              className="whitespace-nowrap rounded-md px-2 py-1 text-[12px] font-bold uppercase tracking-wider text-fuchsia-300 hover:bg-fuchsia-950/50"
            >
              🜏 Templo
            </button>
          )}
          <div className="ml-auto flex items-center gap-1">
            <span data-tour="audio" className="flex">
              <button
                onClick={() => {
                  sfx.setMusic(!music);
                  if (!music) sfx.sceneMusic('entropy');
                  setMusicOn(!music);
                }}
                className={`${iconBtn} ${music ? '' : 'opacity-40'}`}
                title={music ? 'Apagar la música' : 'Encender la música'}
              >
                🎵
              </button>
              <button
                onClick={() => setVoiceEnabled(!voiceOn)}
                disabled={!voiceOk}
                className={`${iconBtn} ${voiceOn && voiceOk ? '' : 'opacity-40'}`}
                title={!voiceOk ? 'Voces no disponibles en el servidor' : voiceOn ? 'Apagar las voces' : 'Encender las voces'}
              >
                {voiceOn ? '🔊' : '🔇'}
              </button>
            </span>
            {c && (
              <button data-tour="ayuda" onClick={() => (setMenu(null), setTour(true))} className={iconBtn} title="Tutorial narrado">
                ❓
              </button>
            )}
            <button data-tour="cerrar" onClick={onClose} className={iconBtn} title="Volver al menú">
              ✕
            </button>
          </div>
        </div>

        <div className="relative min-h-0 flex-1">
          {!ready ? (
            <div className="p-8 text-center text-slate-400">Abriendo los mapas estelares…</div>
          ) : !c ? (
            <div className="mx-auto max-w-2xl space-y-3 py-16 text-center">
              <div className="text-lg text-slate-200">Roca Negra. Un asteroide hueco, dos legiones y ningún amo.</div>
              <div className="text-sm text-slate-400">
                El Imperio y los T'au se desangran en la Frontera del Fuego Austral. Nadie mira hacia los Confines de Varn. Empezarás con poco: tu legión de asalto y la legión de asedio de Circe. Lo
                que pierdas, perdido queda… hasta que puedas resucitarlo o reclutarlo de nuevo.
              </div>
              <button onClick={() => startCrusade()} className="rounded-lg bg-red-700 px-6 py-3 font-display text-lg font-bold uppercase tracking-wider hover:bg-red-600">
                Empezar la Cruzada
              </button>
            </div>
          ) : (
            <>
              <div className="absolute inset-0 p-1">
                <SectorMap c={c} sel={sel} setSel={setSel} />
              </div>

              {/* desplegable abierto */}
              {menu && (
                <>
                  <div className="absolute inset-0 z-10" onClick={() => setMenu(null)} />
                  <div
                    data-tour="panel"
                    className="absolute top-1 z-20 max-h-[calc(100%-1rem)] overflow-y-auto rounded-xl border border-amber-700/40 bg-[#0E1318]/97 p-3 shadow-2xl"
                    style={{ left: menuX, width: Math.min(MENUS.find((x) => x.id === menu)!.w, window.innerWidth - 16) }}
                  >
                    {drop}
                  </div>
                </>
              )}

              {/* panel lateral: lo que se puede hacer en el punto pulsado, o la charla con Circe / Grakkuz */}
              {side && (
                <div
                  data-tour="side"
                  className="absolute bottom-2 right-2 top-2 z-[5] flex w-[min(400px,calc(100%-1rem))] flex-col rounded-xl border border-white/10 bg-[#0E1318]/95 shadow-2xl backdrop-blur"
                >
                  <div className="flex items-center gap-2 border-b border-white/10 px-3 py-1.5">
                    <span className="font-display text-xs font-bold uppercase tracking-widest text-slate-400">
                      {side === 'circe' ? '🜏 Circe' : side === 'grakkuz' ? '🟢 La Liga Secreta' : urgent ? '⚠ Urgente' : 'Objetivo'}
                    </span>
                    <button onClick={() => setSide(null)} className="ml-auto text-slate-400 hover:text-white">
                      ✕
                    </button>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto p-3">
                    {side === 'circe' ? <CirceChat c={c} /> : side === 'grakkuz' ? <Liga c={c} /> : <Detail c={c} sel={sel} launch={onLaunch} />}
                  </div>
                </div>
              )}

              {/* avisos */}
              <div data-tour="alertas" className="pointer-events-none absolute bottom-2 left-2 z-[4] flex max-w-[min(520px,60%)] flex-col items-start gap-1.5">
                {c.victory && <div className={`${chip} border-fuchsia-400/60 bg-fuchsia-950/80 font-bold text-fuchsia-100`}>⚑ ¡Los 25 mundos son libres! El sector ya no tiene amos</div>}
                {c.lost && <div className={`${chip} border-red-500/70 bg-red-950/80 font-bold text-red-100`}>☠ La Cruzada ha perecido: no te queda ningún mundo</div>}
                {finaleNow(c) && (
                  <button onClick={() => setSide('sel')} className={`${chip} animate-pulse border-red-500/70 bg-red-950/80 font-bold text-red-100`}>
                    🛡 La Cruzada Imperial ha llegado · resistir ▸
                  </button>
                )}
                {c.finale && !finaleNow(c) && !c.lost && (
                  <div className={`${chip} border-red-500/50 bg-red-950/70 text-red-100`}>
                    ⚠ La Cruzada Imperial llega a {planetName(c, finalSite(c))} en el turno {c.finale}
                  </div>
                )}
                {c.defense && !finaleNow(c) && (
                  <button onClick={() => setSide('sel')} className={`${chip} border-red-500/60 bg-red-950/80 text-red-100`}>
                    ⚠ El Imperio desembarca en {planetName(c, c.defense)} · defender ▸
                  </button>
                )}
                {available().length === 0 && <div className={`${chip} border-red-500/60 bg-red-950/80 text-red-100`}>☠ Toda tu fuerza ha caído: recluta en ⚔ Legiones o resucita en el 🜏 Templo</div>}
                {c.pending && (
                  <div className={`${chip} border-amber-500/50 bg-amber-950/80 text-amber-100`}>
                    ⚔ Batalla preparada ({KIND_NAME[c.pending.kind]})
                    <span className="ml-2 inline-flex gap-1">
                      <button onClick={() => onLaunch(pendingCfg())} className="rounded bg-red-700 px-1.5 text-[11px] font-bold">
                        lanzar
                      </button>
                      <button onClick={() => onLaunch(filmOver(pendingCfg()))} className="rounded border border-fuchsia-400/50 px-1.5 text-[11px] text-fuchsia-200">
                        🎬 Circe
                      </button>
                      {c.pending.kind !== 'laststand' && (
                        <button onClick={() => setQuick(quickResolve())} className="rounded border border-fuchsia-400/50 px-1.5 text-[11px] text-fuchsia-200">
                          ⚡
                        </button>
                      )}
                      <button onClick={cancelPending} className="rounded border border-white/15 px-1.5 text-[11px]" title="Cancelar (se devuelve el coste)">
                        ✕
                      </button>
                    </span>
                  </div>
                )}
                {listening && <div className={`${chip} animate-pulse border-sky-500/40 bg-sky-950/70 text-sky-200`}>📡 La Radio Libre escucha…</div>}
                {fresh && !listening && (
                  <button
                    onClick={() => {
                      openMenu('vox');
                      setFresh(null);
                    }}
                    className={`${chip} border-sky-500/50 bg-sky-950/80 text-sky-100`}
                  >
                    📡 {fresh.length} partes interceptados · turno {c.turn} ▸
                  </button>
                )}
              </div>

              {/* insignias para charlar: Circe y Grakkuz */}
              <div className={`absolute bottom-2 z-[6] flex gap-2 ${side ? 'right-[min(416px,calc(100%-1rem))]' : 'right-2'}`}>
                <button
                  data-tour="circe"
                  onClick={() => setSide(side === 'circe' ? null : 'circe')}
                  className={`flex h-12 w-12 items-center justify-center rounded-full border-2 bg-fuchsia-950/80 text-2xl shadow-lg hover:scale-105 ${side === 'circe' ? 'border-fuchsia-300' : 'border-fuchsia-500/60'}`}
                  title="Habla con Circe"
                >
                  🜏
                </button>
                <button
                  data-tour="grakkuz"
                  onClick={() => setSide(side === 'grakkuz' ? null : 'grakkuz')}
                  className={`flex h-12 w-12 items-center justify-center rounded-full border-2 bg-lime-950/80 text-2xl shadow-lg hover:scale-105 ${side === 'grakkuz' ? 'border-lime-300' : 'border-lime-600/60'} ${liga(c).open ? '' : 'opacity-50'}`}
                  title={liga(c).open ? 'La Liga Secreta: habla con Grakkuz' : 'Los orkos aún no saben quién eres'}
                >
                  💀
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </CruzCtx.Provider>
  );
}
