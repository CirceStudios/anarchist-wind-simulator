// 🌌 Pantalla de la Cruzada: mapa del sector (estilo de los tableros: pizarra, rejilla y ámbar), rutas de comercio con
// sus convoyes, emboscadas, planetas, tus dos legiones, las victorias posibles y el parte de guerra.
import * as sfx from './sfx';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { PLANS } from './planes';
import { betrayalChance, dealBlock, dealTargets, DEALS, LD, lastReports, leaderName, leadersAct, leadersDue, liga, ligaTalk, makeDeal, reportHistory, respect, type Report } from './lideres';
import { speak } from './voice';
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
import { loadTemple, onTemple, temple } from './templo';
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
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full select-none" style={{ background: '#121921' }}>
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
      <rect width={W} height={H} fill="url(#cz-g1)" />
      <rect width={W} height={H} fill="url(#cz-g6)" />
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
                <text y={3.4} fontSize="1.25" textAnchor="middle" fill="rgba(245,158,11,0.85)">
                  {r.name} · {ESCORT_NAME[e]}
                </text>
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

function PlanetMissions({ c, id, launch, assaultBlock: aBlock }: { c: CState; id: string; launch: (over: Partial<BattleConfig>) => void; assaultBlock: string | null }) {
  const owner = c.owner[id];
  const [k, setK] = useState<Kind | null>(null);
  useEffect(() => setK(null), [id]);
  if (owner === 'anarquia') return null;
  const kinds = owner === 'libre' ? [{ k: 'assault' as Kind, sign: '⚑', label: 'Colonizar' }] : PLANET_KINDS;
  const blockOf = (x: Kind) => (x === 'assault' ? aBlock : strikeBlock(c, id, x));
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
      {sel && (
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

function Missions({ c, launch }: { c: CState; launch: (over: Partial<BattleConfig>) => void }) {
  const t = tier(c);
  const [target, setTarget] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1">
        {TIERS.map((x, i) => (
          <div
            key={x.name}
            className={`rounded-lg border px-2 py-1 text-[11px] ${i === t ? 'border-amber-400 bg-amber-500/15 text-amber-100' : i < t ? 'border-emerald-500/40 text-emerald-300' : 'border-white/10 text-slate-500'}`}
          >
            <b>
              {['I', 'II', 'III', 'IV', 'V'][i]} · {x.name}
            </b>
            <div>{i <= t ? (i === t ? 'tu rango actual' : 'superado') : `requiere ${x.need}`}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {MISSIONS.map((m) => {
          const open = !m.soon && t >= m.tier;
          return (
            <div key={m.id} className={`rounded-lg border p-2 ${open ? 'border-white/15 bg-black/30' : 'border-white/5 bg-black/10 opacity-50'}`}>
              <div className="flex items-baseline gap-2">
                <span>{m.sign}</span>
                <span className="text-[13px] font-bold">{m.name}</span>
                <span className="ml-auto text-[10px] text-slate-500">
                  {['I', 'II', 'III', 'IV', 'V'][m.tier]} · {m.where}
                </span>
              </div>
              <div className="text-[11px] text-slate-400">{m.text}</div>
              <div className="text-[10px] text-slate-500">
                Mapa: {m.map}
                {!open && (m.soon ? ' · final de campaña' : ` · 🔒 ${TIERS[m.tier].name}`)}
                {open && m.where !== 'facción' && m.where !== '—' && ` · elige ${m.where === 'ruta' ? 'una ruta' : 'un planeta'} en el mapa`}
              </div>
              {m.id === 'assassinate' && open && (
                <div className="mt-1 space-y-1">
                  {TARGETS.map((x) => {
                    const b = assassinBlock(c, x.id);
                    return (
                      <button
                        key={x.id}
                        disabled={!!b}
                        onClick={() => setTarget(x.id)}
                        className={`block w-full rounded border px-2 py-0.5 text-left text-[11px] ${target === x.id ? 'border-red-400 bg-red-950/40' : 'border-white/10 hover:bg-white/5'} disabled:opacity-40`}
                        title={b ?? ''}
                      >
                        🗡 {x.who} · {x.faction}
                        {c.killed?.includes(x.id) ? ' (sucesor)' : ''}
                      </button>
                    );
                  })}
                  {target && !assassinBlock(c, target) && (
                    <>
                      <Intel c={c} kind="assassinate" target={target} />
                      <ForcePicker c={c} kind="assassinate" target={target} label="🗡 Lanzar la incursión" max={3} />
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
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
  const lg = liga(c);
  const [msg, setMsg] = useState('');
  const [txt, setTxt] = useState('');
  const [busy, setBusy] = useState(false);
  const [targets, setTargets] = useState<Record<string, string>>({});
  const hist = reportHistory(c);
  const send = async () => {
    const t = txt.trim();
    if (!t || busy) return;
    setTxt('');
    setBusy(true);
    const r = await ligaTalk(t).finally(() => setBusy(false));
    speak(r, 'grakkuz');
  };
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <div className="rounded-xl border border-sky-500/30 bg-sky-950/10 p-3">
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
      <div className="rounded-xl border border-lime-600/40 bg-lime-950/10 p-3">
        <div className="font-display text-sm font-bold uppercase tracking-wider text-lime-300">🟢 La Liga Secreta</div>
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
            <div className="mb-2 text-[11px] text-slate-500">
              El respeto crece con tus victorias y con los tratos cumplidos. Un orko es un orko: puede quedarse el pago… o venir a por tus almacenes.
            </div>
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

export default function Cruzada({ onClose, onLaunch }: { onClose: () => void; onLaunch: (over: Partial<BattleConfig>) => void }) {
  useEffect(() => {
    sfx.sceneMusic('entropy');
    return () => sfx.leaveScene('entropy');
  }, []);
  useTick();
  const [ready, setReady] = useState(false);
  const [sel, setSel] = useState<Sel>(null);
  const [tab, setTab] = useState<'misiones' | 'vox' | 'admin' | 'comercio' | 'ejercitos' | 'victorias' | 'parte'>('misiones');
  const [listening, setListening] = useState(false);
  const [fresh, setFresh] = useState<Report[] | null>(null);
  useEffect(() => void loadTemple().then(() => setReady(true)), []);
  void temple();
  const c = crusade();
  const lv = c ? threatLevel(c.threat) : 0;
  const log = useMemo(() => (c ? [...c.log].reverse() : []), [c, c?.log.length]);
  const [quick, setQuick] = useState<string[] | null>(null);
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
      <div className="fixed inset-0 z-[120] overflow-y-auto bg-black/90 p-3 backdrop-blur-sm">
        <div className="mx-auto max-w-[1500px] rounded-2xl border border-amber-700/40 bg-[#0E1318] p-4 text-slate-100 shadow-2xl">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <div className="flex-1">
              <div className="font-display text-xs font-bold uppercase tracking-[0.35em] text-slate-400">Sector Ceniza-Austral</div>
              <div className="font-display text-2xl font-bold uppercase tracking-wider text-red-400">🌌 La Cruzada Anarquista</div>
            </div>
            {c && (
              <div className="text-right text-[12px]">
                <div>
                  Turno <b>{c.turn}</b> · Mundos <b>{mine(c).length}</b>/25 · 🌀 Disformidad <b>{warp()}</b>
                </div>
                <div title={PUREZA_LEVELS[purezaLevel(adm(c).pureza)].hint}>
                  Pureza Anarquista:{' '}
                  <b className={['text-red-400', 'text-orange-400', 'text-slate-200', 'text-emerald-300'][purezaLevel(adm(c).pureza)]}>{PUREZA_LEVELS[purezaLevel(adm(c).pureza)].name}</b> (
                  {adm(c).pureza})
                </div>
                <div title={THREAT_LEVELS[lv].hint}>
                  Amenaza: <b className={['text-emerald-300', 'text-amber-300', 'text-orange-400', 'text-red-400'][lv]}>{THREAT_LEVELS[lv].name}</b> ({c.threat})
                </div>
              </div>
            )}
            <button onClick={onClose} className="rounded-lg border border-white/15 px-3 py-1.5 text-sm hover:bg-white/10">
              Cerrar ✕
            </button>
          </div>

          {!ready ? (
            <div className="p-8 text-center text-slate-400">Abriendo los mapas estelares…</div>
          ) : !c ? (
            <div className="mx-auto max-w-2xl space-y-3 py-8 text-center">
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
              <div className="mb-2 flex flex-wrap gap-2">
                {RES.map((k) => (
                  <div key={k} className="rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-[12px]" title={RES_INFO[k].name}>
                    <span style={{ color: RES_INFO[k].color }}>{RES_INFO[k].sign}</span> {RES_INFO[k].name} <b className="font-mono">{c.res[k]}</b>
                  </div>
                ))}
                <button
                  disabled={c.res.materia < 1}
                  onClick={() => feedWarp(5)}
                  className="rounded-lg border border-violet-500/50 px-2 py-1 text-[12px] text-violet-200 hover:bg-violet-900/40 disabled:opacity-40"
                  title="1 de materia oscura → 2 de disformidad"
                >
                  🌑→🌀 Alimentar la disformidad (5)
                </button>
              </div>
              {available().length === 0 && (
                <div className="mb-2 rounded-xl border border-red-500/60 bg-red-950/50 p-3 text-sm text-red-100">
                  ☠ Toda tu fuerza ha caído. Recluta voluntarios ({bagText(RECRUIT_COST)} cada unidad, en «Las dos legiones») o resucita a tus caídos en el Templo con disformidad. Si no puedes ninguna
                  de las dos cosas, la Cruzada está perdida: abandónala y vuelve a empezar desde Roca Negra.
                </div>
              )}
              {c.victory && (
                <div className="mb-2 rounded-xl border border-fuchsia-400/50 bg-fuchsia-950/40 p-3 text-center font-display text-xl font-bold uppercase text-fuchsia-200">
                  ⚑ ¡Los 25 mundos son libres! El sector Ceniza-Austral ya no tiene amos
                </div>
              )}
              {c.lost && (
                <div className="mb-2 rounded-xl border border-red-500/60 bg-red-950/60 p-3 text-center font-display text-xl font-bold uppercase text-red-200">
                  ☠ La Cruzada ha perecido en el intento: no te queda ningún mundo
                </div>
              )}
              {c.finale && !finaleNow(c) && !c.lost && (
                <div className="mb-2 rounded-xl border border-red-500/60 bg-red-950/40 p-3 text-sm text-red-100">
                  ⚠ <b>LA CRUZADA IMPERIAL</b> llega a {planetName(c, finalSite(c))} en el turno {c.finale} (quedan {c.finale - c.turn}). Prepárate: compra, recluta, resucita y gana respeto orko.
                </div>
              )}
              {finaleNow(c) && (
                <div className="mb-2 animate-pulse rounded-xl border border-red-500/70 bg-red-950/60 p-3 text-center font-display text-lg font-bold uppercase text-red-200">
                  🛡 La Cruzada Imperial ha llegado: solo queda resistir
                </div>
              )}
              {listening && (
                <div className="mb-2 animate-pulse rounded-lg border border-sky-500/40 bg-sky-950/30 px-3 py-2 text-sm text-sky-200">
                  📡 La Radio Libre intercepta las comunicaciones de los líderes de facción…
                </div>
              )}
              {fresh && !listening && (
                <div className="mb-2 rounded-lg border border-sky-500/40 bg-sky-950/30 px-3 py-2 text-[13px]">
                  <div className="mb-1 flex items-center gap-2 font-bold text-sky-200">
                    📡 Comunicaciones interceptadas · turno {c.turn}
                    <button
                      onClick={() => {
                        setTab('vox');
                        setFresh(null);
                      }}
                      className="ml-auto rounded border border-sky-400/40 px-2 py-0.5 text-[11px] font-normal"
                    >
                      ver en el Vox
                    </button>
                    <button onClick={() => setFresh(null)} className="rounded border border-white/15 px-2 py-0.5 text-[11px] font-normal">
                      ✕
                    </button>
                  </div>
                  {fresh.map((r) => (
                    <div key={r.who} className="text-slate-200">
                      <b className="text-sky-100">{r.name}:</b> «{r.text}»{r.effect && <span className="text-amber-300"> → {r.effect}</span>}
                    </div>
                  ))}
                </div>
              )}
              {c.pending && (
                <div className="mb-2 flex items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-sm">
                  Batalla preparada sin terminar ({KIND_NAME[c.pending.kind]}).
                  <button
                    onClick={() =>
                      onLaunch({
                        scenario: SCENARIOS.findIndex((s) => s.faction === c.pending!.faction),
                        map: mapFor(c, c.pending!.kind, c.pending!.target) as BattleConfig['map'],
                        army: c.pending!.army,
                        foes: c.pending!.foes,
                        crusade: c.pending!.tag,
                      })
                    }
                    className="rounded bg-red-700 px-2 py-1 text-[12px] font-bold"
                  >
                    Lanzarla
                  </button>
                  <button
                    onClick={() =>
                      onLaunch(
                        filmOver({
                          scenario: SCENARIOS.findIndex((s) => s.faction === c.pending!.faction),
                          map: mapFor(c, c.pending!.kind, c.pending!.target) as BattleConfig['map'],
                          army: c.pending!.army,
                          foes: c.pending!.foes,
                          crusade: c.pending!.tag,
                        }),
                      )
                    }
                    className="rounded border border-fuchsia-400/50 px-2 py-1 text-[12px] text-fuchsia-200"
                  >
                    🎬 Que la dirija Circe
                  </button>
                  <button onClick={() => setQuick(quickResolve())} className="rounded border border-fuchsia-400/50 px-2 py-1 text-[12px] text-fuchsia-200">
                    ⚡ Que la resuelva Circe
                  </button>
                  <button onClick={cancelPending} className="rounded border border-white/15 px-2 py-1 text-[12px]">
                    Cancelar (se devuelve el coste)
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-[1fr_360px]">
                <div className="aspect-[122/74] overflow-hidden rounded-xl border border-white/10">
                  <SectorMap c={c} sel={sel} setSel={setSel} />
                </div>
                <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                  <Detail c={c} sel={sel} launch={onLaunch} />
                </div>
              </div>
              <div className="mt-3 flex gap-1 border-b border-white/10">
                {(
                  [
                    ['misiones', '🎯 Misiones'],
                    ['parte', '📜 Parte de guerra'],
                    ['vox', '📡 Vox'],
                    ['admin', '🏛 Administración'],
                    ['comercio', '🪙 Comercio'],
                    ['ejercitos', '⚔ Las dos legiones'],
                    ['victorias', '🏆 Gestas y conquista'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => setTab(k)}
                    className={`rounded-t-lg px-4 py-1.5 font-display text-sm font-bold uppercase tracking-wider ${tab === k ? 'bg-amber-900/30 text-amber-200' : 'text-slate-400 hover:text-slate-200'}`}
                  >
                    {label}
                  </button>
                ))}
                <button
                  onClick={() => confirm('¿Abandonar la Cruzada? Se pierde el mapa, no tu Legión ni el Templo.') && abandonCrusade()}
                  className="ml-auto text-[11px] text-slate-500 hover:text-red-300"
                >
                  abandonar campaña
                </button>
              </div>
              <div className="max-h-[38vh] overflow-y-auto pt-3">
                {tab === 'parte' && (
                  <div className="space-y-1">
                    {log.map((l, i) => (
                      <div key={i} className={`text-[13px] ${LOG_COLOR[l.kind] ?? ''}`}>
                        <span className="mr-2 font-mono text-[11px] text-slate-500">T{l.turn}</span>
                        {l.text}
                      </div>
                    ))}
                  </div>
                )}
                {tab === 'misiones' && <Missions c={c} launch={onLaunch} />}
                {tab === 'vox' && <Vox c={c} />}
                {tab === 'admin' && <Admin c={c} />}
                {tab === 'comercio' && <Commerce c={c} />}
                {tab === 'ejercitos' && <Armies c={c} />}
                {tab === 'victorias' && <Victories c={c} />}
              </div>
            </>
          )}
        </div>
      </div>
    </CruzCtx.Provider>
  );
}
