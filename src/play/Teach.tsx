// Herramientas didácticas de la partida libre (serie Ultrafurulada Visual):
//  V1 · capas del tablero (alcances, movimiento, carga, Deep Strike, objetivos, amenaza) y líneas de visión al pasar el ratón
//  V2 · datasheet completa de la unidad con sus fichas de lo que ya ha hecho
//  V3 · barra de fases con lo que se puede hacer ahora y recordatorios de mesa
// Nada de esto toca la partida: solo lee el estado (los dados y las repeticiones no cambian).
import { ReactElement, useMemo, useState } from 'react';
import { L } from '../i18n';
import type { WeaponProfile } from '../types/warhammer';
import { actionsFor, Step } from './flow';
import { battle, FRIENDLY_TEMPLATES } from './battle';
import {
  canSee,
  piezasDeAsomo,
  centerOf,
  Game,
  inCover,
  keywordsOf,
  members,
  Phase,
  PHASE_NAME,
  pointSees,
  squadModels,
  terrainPolys,
  squadOf,
  squads,
  statsOf,
  unitName,
  weaponsOf,
  woundsLeft,
} from './game';

// ───────────── V1 · capas ─────────────

export type LayerKey = 'alcance' | 'mov' | 'carga' | 'deep' | 'obj' | 'amenaza' | 'vision';
export const LAYERS: { key: LayerKey; label: string; hint: string }[] = [
  { key: 'alcance', get label() { return L('🎯 Alcance', '🎯 Range'); }, get hint() { return L('alcance de cada arma de la unidad seleccionada (o bajo el ratón)', 'range of every weapon on the selected or hovered unit'); } },
  { key: 'mov', get label() { return L('👣 Movimiento', '👣 Movement'); }, get hint() { return L('movimiento normal y hasta dónde llega avanzando (M + 6" como máximo)', 'normal move and maximum Advance reach (M + 6")'); } },
  { key: 'carga', get label() { return L('⚔ Carga 12"', '⚔ Charge 12"'); }, get hint() { return L('hasta dónde puede declarar una carga', 'maximum distance to declare a charge'); } },
  { key: 'deep', get label() { return '☄ Deep Strike'; }, get hint() { return L('en rojo, lo que está a 9" o menos del enemigo: ahí no puede caer nadie desde la Reserva', 'red zones within 9" of enemies: no Reserves can deploy there'); } },
  { key: 'obj', get label() { return L('◎ Objetivos', '◎ Objectives'); }, get hint() { return L('radio de control de cada objetivo y OC de cada bando dentro', 'control radius of each objective and OC per side inside'); } },
  { key: 'amenaza', get label() { return L('☠ Amenaza', '☠ Threat'); }, get hint() { return L('dónde te puede cargar (rojo: su movimiento + 9" de carga) o disparar con visión desde donde está (naranja) el rival en su próximo turno', 'where the enemy can charge (red: M + 9") or shoot with LoS (orange) on their next turn'); } },
  { key: 'vision', get label() { return L('👁 Visión', '👁 LoS'); }, get hint() { return L('al pasar el ratón por una unidad: verde la ve, amarillo la ve pero en cobertura, rojo el terreno la tapa; en azul, las piezas desde las que se asoma', 'when hovering a unit: green = clear LoS, yellow = in cover, red = blocked by terrain; blue = pieces it peeks from'); } },
];

const W = 60;
const H = 44;

/** Cuánto ocupa la escuadra desde su centro (para que los alcances salgan de las peanas, no del centro). */
function spread(g: Game, id: string): { c: { x: number; y: number }; r: number } {
  const c = centerOf(g, id);
  const ms = squadModels(g, id);
  const r = Math.max(0, ...ms.map((m) => Math.hypot(m.x - c.x, m.y - c.y) + m.r));
  return { c, r };
}

function ring(key: string, x: number, y: number, r: number, color: string, label?: string, dash = true) {
  return (
    <g key={key} className="pointer-events-none">
      <circle cx={x} cy={y} r={r} fill={color} fillOpacity={0.05} stroke={color} strokeWidth={0.18} strokeDasharray={dash ? '0.8 0.5' : undefined} />
      {label && (
        <text x={x} y={Math.max(1.4, y - r - 0.3)} textAnchor="middle" fontSize="1.2" fontWeight="700" fill={color} stroke="#0E0708" strokeWidth="0.2" paintOrder="stroke">
          {label}
        </text>
      )}
    </g>
  );
}

const enemyOfSide = (side: 'P' | 'E') => (side === 'P' ? 'E' : 'P');

/** Alcance de amenaza del rival de `side`: casillas de 2" desde las que te pueden cargar o disparar. */
function threatCells(g: Game, side: 'P' | 'E') {
  const foes = squads(g, enemyOfSide(side));
  const cells: { x: number; y: number; charge: number; fire: number }[] = [];
  for (let x = 1; x < W; x += 2)
    for (let y = 1; y < H; y += 2) {
      let charge = 0;
      let fire = 0;
      for (const f of foes) {
        const u = g.units[f];
        const { c, r } = spread(g, f);
        const d = Math.hypot(c.x - x, c.y - y) - r;
        const M = statsOf(u).movement;
        if (d <= M + 9 && weaponsOf(u, 'MELEE').length) charge++;
        const reach = Math.max(0, ...members(g, f).flatMap((m) => weaponsOf(m, 'RANGED').map((w) => w.rangeInches)));
        if (reach > 0 && d <= reach && pointSees(c, { x, y })) fire++;
      }
      if (charge || fire) cells.push({ x, y, charge, fire });
    }
  return cells;
}

export function BoardLayers({ g, on, focus }: { g: Game; on: Set<LayerKey>; focus: string | null }) {
  const id = focus ? squadOf(g, focus) : null;
  const u = id ? g.units[id] : null;
  const showUnit = !!u && !u.reserve && u.alive > 0;
  const side = u?.side ?? 'P';
  const posKey = Object.values(g.units)
    .map((x) => `${x.x.toFixed(1)},${x.y.toFixed(1)},${x.alive}`)
    .join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const threat = useMemo(() => (on.has('amenaza') ? threatCells(g, 'P') : []), [on.has('amenaza'), posKey]);
  const out: ReactElement[] = [];
  if (on.has('amenaza'))
    for (const c of threat) {
      if (c.fire) out.push(<rect key={`tf${c.x},${c.y}`} x={c.x - 1} y={c.y - 1} width={2} height={2} fill="#f97316" fillOpacity={Math.min(0.18, 0.03 * c.fire)} className="pointer-events-none" />);
      if (c.charge) out.push(<rect key={`tc${c.x},${c.y}`} x={c.x - 1} y={c.y - 1} width={2} height={2} fill="#dc2626" fillOpacity={Math.min(0.38, 0.1 + 0.08 * c.charge)} className="pointer-events-none" />);
    }
  if (on.has('deep')) {
    const foes = Object.values(g.units).filter((x) => x.side === enemyOfSide(side) && x.alive > 0 && !x.reserve);
    for (const f of foes)
      for (const [i, m] of squadModels(g, f.id).entries())
        out.push(<circle key={`ds${f.id}${i}`} cx={m.x} cy={m.y} r={9 + m.r} fill="#ef4444" fillOpacity={0.05} className="pointer-events-none" />);
  }
  if (on.has('obj'))
    for (const o of g.objs) {
      const oc = { P: 0, E: 0 };
      for (const s of ['P', 'E'] as const)
        for (const sid of squads(g, s))
          for (const m of members(g, sid)) {
            const near = squadModels(g, sid).some((c) => Math.hypot(c.x - o.x, c.y - o.y) - c.r <= o.radiusInches);
            if (near && !m.reserve) oc[s] += statsOf(m).oc * Math.max(0, m.alive);
          }
      out.push(
        <g key={`o${o.id}`} className="pointer-events-none">
          <circle cx={o.x} cy={o.y} r={o.radiusInches} fill="none" stroke="#fbbf24" strokeWidth={0.2} />
          <text x={o.x} y={o.y + o.radiusInches + 1.3} textAnchor="middle" fontSize="1.1" fontWeight="700" fill="#fde68a" stroke="#0E0708" strokeWidth="0.2" paintOrder="stroke">
            {L(`OC Caos ${oc.P} · Rival ${oc.E}`, `OC Chaos ${oc.P} · Foe ${oc.E}`)}
          </text>
        </g>
      );
    }
  if (showUnit && u) {
    const { c, r } = spread(g, id!);
    if (on.has('mov')) {
      const M = statsOf(u).movement;
      out.push(ring('mv', c.x, c.y, r + M, '#34d399', L(`mueve ${M}"`, `move ${M}"`), false));
      out.push(ring('adv', c.x, c.y, r + M + 6, '#a7f3d0', L(`avance ≤ ${M + 6}"`, `advance ≤ ${M + 6}"`)));
    }
    if (on.has('carga')) out.push(ring('ch', c.x, c.y, r + 12, '#f87171', L('carga 12"', 'charge 12"')));
    if (on.has('alcance')) {
      const ranges = new Map<number, string[]>();
      for (const m of members(g, id!)) for (const w of weaponsOf(m, 'RANGED')) ranges.set(w.rangeInches, [...(ranges.get(w.rangeInches) ?? []), w.name]);
      [...ranges.entries()]
        .sort((a, b) => a[0] - b[0])
        .forEach(([rg, names], i) => out.push(ring(`rg${rg}`, c.x, c.y, r + rg, ['#fbbf24', '#f59e0b', '#fb923c', '#facc15'][i % 4], `${rg}" ${names[0].split(' (')[0]}${names.length > 1 ? '…' : ''}`)));
    }
  }
  return <>{out}</>;
}

/** Líneas de visión desde la unidad bajo el ratón a cada enemigo. */
export function SightLines({ g, from }: { g: Game; from: string | null }) {
  if (!from) return null;
  const id = squadOf(g, from);
  const u = g.units[id];
  if (!u || u.reserve || u.alive <= 0) return null;
  const a = centerOf(g, id);
  const asomo = piezasDeAsomo(g, id);
  return (
    <g className="pointer-events-none">
      {/* las piezas en las que tiene la peana: desde ahí se asoma por encima */}
      {asomo.map(({ t, P }) => (
        <g key={t.id}>
          <polygon points={P.map((p) => `${p.x},${p.y}`).join(' ')} fill="rgba(56,189,248,0.16)" stroke="#38bdf8" strokeWidth={0.18} strokeDasharray="0.5 0.3" />
          <text x={P.reduce((s, p) => s + p.x, 0) / P.length} y={P.reduce((s, p) => s + p.y, 0) / P.length} textAnchor="middle" fontSize="0.8" fontWeight="700" fill="#7dd3fc" stroke="#0E0708" strokeWidth="0.18" paintOrder="stroke">
            {L('se asoma desde aquí', 'peeks from here')}
          </text>
        </g>
      ))}
      {squads(g, enemyOfSide(u.side)).map((t) => {
        const b = centerOf(g, t);
        const sees = canSee(g, id, t);
        const cover = sees && inCover(g, id, t);
        const col = !sees ? '#ef4444' : cover ? '#facc15' : '#22c55e';
        return (
          <g key={t}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={col} strokeWidth={0.22} strokeDasharray={sees ? undefined : '0.6 0.5'} opacity={0.85} />
            <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 0.3} textAnchor="middle" fontSize="1" fontWeight="700" fill={col} stroke="#0E0708" strokeWidth="0.2" paintOrder="stroke">
              {!sees ? L('tapado', 'blocked') : cover ? L('cobertura', 'cover') : L('a la vista', 'clear LoS')}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function LayerBar({ on, toggle }: { on: Set<LayerKey>; toggle: (k: LayerKey) => void }) {
  return (
    <div data-tour="layer-bar" className="flex flex-wrap items-center gap-1">
      <span className="mr-1 text-[10px] uppercase tracking-widest text-slate-500">{L('Capas', 'Layers')}</span>
      {LAYERS.map((l) => (
        <button
          key={l.key}
          onClick={() => toggle(l.key)}
          title={l.hint}
          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${on.has(l.key) ? 'bg-amber-500 text-black' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}

// ───────────── V2 · datasheet ─────────────

const ABIL: Record<string, string> = {
  TORRENT: 'Torrent',
  BLAST: 'Blast',
  HEAVY: 'Heavy',
  ASSAULT: 'Assault',
  PISTOL: 'Pistol',
  PRECISION: 'Precision',
  HAZARDOUS: 'Hazardous',
  LETHAL_HITS: 'Lethal Hits',
  DEVASTATING_WOUNDS: 'Devastating Wounds',
  TWIN_LINKED: 'Twin-linked',
  IGNORES_COVER: 'Ignores Cover',
  INDIRECT_FIRE: 'Indirect Fire',
  LANCE: 'Lance',
};
export const abilityName = (a: string) => ABIL[a] ?? a.replace(/_(\d+)$/, ' $1').replace(/_/g, ' ').toLowerCase().replace(/^\w|\s\w/g, (m) => m.toUpperCase());

function WeaponRow({ w, who }: { w: WeaponProfile; who?: string }) {
  return (
    <tr className="border-t border-white/5">
      <td className="py-0.5 pr-1">
        {w.name}
        {w.countInUnit > 1 && !w.name.includes('×') ? ` ×${w.countInUnit}` : ''}
        {who && <span className="text-slate-500"> · {who}</span>}
        {w.abilities.length > 0 && <div className="text-[10px] text-amber-200/80">{w.abilities.map(abilityName).join(', ')}</div>}
      </td>
      <td className="px-1 text-center">{w.type === 'MELEE' ? L('CC', 'Melee') : `${w.rangeInches}"`}</td>
      <td className="px-1 text-center">{String(w.attacks)}</td>
      <td className="px-1 text-center">{w.skill === null ? 'N/A' : `${w.skill}+`}</td>
      <td className="px-1 text-center">{w.strength}</td>
      <td className="px-1 text-center">{w.ap}</td>
      <td className="px-1 text-center">{String(w.damage)}</td>
    </tr>
  );
}

/** Ficha completa de la unidad (y de su líder unido), como la datasheet de la app y la carta oficial. */
export function Datasheet({ g, id }: { g: Game; id: string }) {
  const sid = squadOf(g, id);
  const parts = members(g, sid).filter((m) => m.alive > 0 || m.id === sid);
  const u = g.units[sid];
  const tokens = [
    u.moved && L('MOVIDA', 'MOVED'),
    u.advanced && L('AVANZÓ', 'ADVANCED'),
    u.fellBack && L('SE RETIRÓ', 'FELL BACK'),
    u.shot && L('DISPARÓ', 'SHOT'),
    u.charged && L('CARGÓ', 'CHARGED'),
    u.fought && L('COMBATIÓ', 'FOUGHT'),
    u.reserve && L('EN RESERVA', 'IN RESERVES'),
  ].filter(Boolean) as string[];
  return (
    <details data-tour="unit-datasheet" className="mt-2 rounded-lg border border-white/10 bg-black/30 text-[11px]" open>
      <summary className="cursor-pointer select-none px-2 py-1 font-display text-xs font-bold uppercase tracking-widest text-slate-300">📋 Datasheet</summary>
      <div className="px-2 pb-2">
        <div className="mb-1 flex flex-wrap gap-1">
          {tokens.length ? tokens.map((t) => <span key={t} className="rounded bg-amber-500/90 px-1.5 py-0.5 text-[10px] font-bold text-black">{t}</span>) : <span className="text-[10px] text-slate-500">{L('sin fichas: aún no ha hecho nada este turno', 'no tokens: has not acted yet this turn')}</span>}
        </div>
        {parts.map((m) => {
          const s = statsOf(m);
          const kw = keywordsOf(m.id);
          const rules = m.side === 'P' ? FRIENDLY_TEMPLATES[m.id]?.specialRules ?? [] : battle().enemies[m.id]?.specialAbility ? [{ name: L('Habilidad', 'Ability'), summary: battle().enemies[m.id].specialAbility! }] : [];
          const ws = [...weaponsOf(m, 'RANGED', { all: true }), ...weaponsOf(m, 'MELEE')];
          const perModel = s.woundsPerModel;
          const left = m.id === sid ? woundsLeft(g, sid) : null;
          return (
            <div key={m.id} className="mt-1.5 border-t border-white/10 pt-1.5 first:border-0 first:pt-0">
              <div className="font-bold text-slate-100">
                {m.name} <span className="font-normal text-slate-400">· {m.alive}/{m.max} {L('miniaturas', 'models')} · {perModel}{L('H cada una', 'W each')}{left !== null ? L(` · ${left} heridas en total`, ` · ${left} wounds left`) : ''}</span>
              </div>
              <div className="mt-0.5 grid grid-cols-6 gap-1 text-center">
                {(
                  [
                    ['M', `${s.movement}"`],
                    [L('R', 'T'), s.toughness],
                    ['Sv', `${s.save}+${s.invuln ? ` / ${s.invuln}++` : ''}`],
                    [L('H', 'W'), perModel],
                    [L('L', 'Ld'), `${s.leadership}+`],
                    ['OC', s.oc],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="rounded bg-white/5 py-0.5">
                    <div className="text-[9px] text-slate-500">{k}</div>
                    <div className="font-bold">{v}</div>
                  </div>
                ))}
              </div>
              {s.fnp && <div className="mt-0.5 text-[10px] text-emerald-300">Feel No Pain {s.fnp}+</div>}
              {ws.length > 0 && (
                <table className="mt-1 w-full text-[10.5px]">
                  <thead className="text-[9px] uppercase text-slate-500">
                    <tr>
                      <th className="text-left">{L('Arma', 'Weapon')}</th>
                      <th>{L('Alc', 'Rng')}</th>
                      <th>A</th>
                      <th>{L('HP/HA', 'BS/WS')}</th>
                      <th>{L('F', 'S')}</th>
                      <th>{L('FP', 'AP')}</th>
                      <th>D</th>
                    </tr>
                  </thead>
                  <tbody>{ws.map((w) => <WeaponRow key={w.id} w={w} who={w.countInUnit < m.max && m.max > 1 ? L(`lo llevan ${w.countInUnit}`, `carried by ${w.countInUnit}`) : undefined} />)}</tbody>
                </table>
              )}
              {rules.length > 0 && (
                <div className="mt-1 space-y-0.5">
                  {rules.map((r) => (
                    <div key={r.name}>
                      <b className="text-purple-200">{r.name}:</b> <span className="text-slate-300">{r.summary}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-0.5 text-[9.5px] uppercase tracking-wide text-slate-500">{kw.join(' · ').replace(/_/g, ' ')}</div>
            </div>
          );
        })}
        <div className="mt-1 text-[10px] text-slate-500">{L('Reparto de bajas: las heridas se asignan primero a la miniatura ya dañada; el líder unido solo cae cuando no quedan guardaespaldas (salvo Precision).', 'Wound allocation: damage goes to the already wounded model first; attached leaders only fall once bodyguards are gone (unless Precision).')}</div>
      </div>
    </details>
  );
}

// ───────────── V3 · barra de fases ─────────────

const ORDER: Phase[] = ['MANDO', 'MOVIMIENTO', 'DISPARO', 'CARGA', 'COMBATE'];

function phaseGuide(p: Phase): string[] {
  const map: Partial<Record<Phase, string[]>> = {
    DESPLIEGUE: [
      L('Alternáis unidad por unidad: quien ataca empieza.', 'Alternate deploying unit by unit: the Attacker goes first.'),
      L('Infantería tras las ruinas; lo que tenga Deep Strike puede quedarse en Reserva (máx. la mitad).', 'Keep infantry behind ruins; units with Deep Strike can stay in Reserves (max half).'),
    ],
    MANDO: [
      L('+1 PM para cada bando.', '+1 CP for each side.'),
      L('Se roban/puntúan secundarias y se puntúa la primaria (desde la ronda 2).', 'Draw/score Secondaries and score Primary (from round 2 onwards).'),
    ],
    MOVIMIENTO: [
      L('Mover (M), Avanzar (M + D6: luego no carga ni dispara salvo Assault) o quedarse quieto.', 'Move (M), Advance (M + D6: cannot charge or shoot except Assault), or Remain Stationary.'),
      L('Retirarse del combate: luego no dispara ni carga.', 'Fall Back from combat: cannot shoot or charge afterwards.'),
      L('Desde la ronda 2, las Reservas bajan al final de este movimiento (a más de 9" del enemigo).', 'From round 2, Reserves arrive at the end of this Movement phase (>9" away from enemies).'),
    ],
    DISPARO: [
      L('Cada unidad elige blancos arma por arma (con visión y a alcance).', 'Each unit picks targets weapon by weapon (within range and LoS).'),
      L('Pactos Oscuros: Lethal Hits o Sustained Hits a cambio de un test de Liderazgo.', 'Dark Pacts: Lethal Hits or Sustained Hits in exchange for a Leadership test.'),
      L('Heavy: +1 a impactar si no se ha movido. Pistolas: se pueden usar trabado.', 'Heavy: +1 to Hit if stationary. Pistols: usable while engaged.'),
    ],
    CARGA: [
      L('Declara a quién y tira 2D6: necesitas quedar al alcance de trabado (2" en 11ª).', 'Declare targets and roll 2D6: you must reach Engagement Range (2" in 11th Ed.).'),
      L('No cargan las que han Avanzado o se han Retirado (salvo Reavers\' Haste).', 'Units that Advanced or Fell Back cannot charge (unless using Reavers\' Haste).'),
    ],
    COMBATE: [
      L('Pelean primero las que cargaron; luego se alterna empezando por el que no tiene el turno.', 'Charging units fight first; then alternate starting with the non-active player.'),
      L('Pile in y consolidar: 3" hacia el enemigo.', 'Pile in and consolidate: 3" towards the nearest enemy.'),
      L('Pactos Oscuros también en cuerpo a cuerpo.', 'Dark Pacts also apply in melee.'),
    ],
  };
  return map[p] ?? [];
}

/** Recordatorios de mesa: lo que se olvida en una partida real. */
function reminders(g: Game): string[] {
  const out: string[] = [];
  const half = squads(g, 'P').filter((id) => {
    const u = g.units[id];
    return u.alive > 0 && u.alive * 2 <= u.max;
  });
  if (g.phase === 'MANDO') {
    out.push(g.round >= 2 ? L('¿Has puntuado la primaria? (el simulador la apunta en el marcador)', 'Did you score Primary? (tracked automatically on the scoreboard)') : L('En la ronda 1 la primaria aún no puntúa.', 'Primary does not score in round 1.'));
    if (half.length) out.push(L(`Battle-shock (mesa real): ${half.map(unitName).join(', ')} ${half.length > 1 ? 'están' : 'está'} a media fuerza: tiraríais 2D6 contra su Liderazgo. Este simulador todavía no aplica el Battle-shock.`, `Battle-shock (tabletop): ${half.map(unitName).join(', ')} ${half.length > 1 ? 'are' : 'is'} below half-strength: roll 2D6 vs Leadership on tabletop.`));
  }
  if (g.phase === 'MOVIMIENTO' && g.round >= 2 && Object.values(g.units).some((u) => u.side === 'P' && u.reserve && u.alive > 0 && !u.attachedTo))
    out.push(g.round === 3 ? L('¡Última ronda para bajar tus Reservas! Lo que siga fuera al final de la ronda 3 se pierde.', 'Last round to deploy Reserves! Anything still off-board at the end of round 3 is destroyed.') : L('Tienes unidades en Reserva: pueden bajar al final de este movimiento.', 'You have units in Reserves: they can arrive at the end of this Movement phase.'));
  if (g.phase === 'DISPARO' && squads(g, 'P').some((id) => g.units[id].advanced)) out.push(L('Las unidades que han Avanzado solo disparan armas Assault.', 'Units that Advanced can only shoot Assault weapons.'));
  if (g.phase === 'CARGA' && g.cp.P >= 1 && !g.cmdArmed) out.push(L('¿Command Re-roll preparado para la carga? (1 PM, menú de Estratagemas)', 'Command Re-roll armed for your charge? (1 CP, Stratagems menu)'));
  if (g.phase === 'COMBATE') out.push(L('Recuerda el pile in y consolidar (3") y quién pelea primero.', 'Remember pile in & consolidate (3") and who fights first.'));
  return out;
}

export function PhaseBar({ g, step }: { g: Game; step: Step | null }) {
  const mine = g.turn === 'P';
  const doable = mine && step?.free ? squads(g, 'P').map((id) => ({ id, acts: actionsFor(g, id) })).filter((x) => x.acts.length) : [];
  const strat = doable.flatMap((x) => x.acts.filter((a) => a.tone === 'gold' || /PM\)|CP\)/.test(a.label)).map((a) => `${a.label.replace(/^[^\wÁÉÍÓÚ]+/, '')} (${unitName(x.id)})`));
  const pacts = mine && (g.phase === 'DISPARO' || g.phase === 'COMBATE');
  const rem = mine ? reminders(g) : [];
  const guide = phaseGuide(g.phase);
  return (
    <div data-tour="phase-bar" className="rounded-lg border border-white/10 bg-black/30 px-2 py-1.5">
      <div className="flex flex-wrap items-center gap-1">
        {g.phase === 'DESPLIEGUE' || g.phase === 'DESTACAMENTO' ? (
          <span className="rounded bg-amber-500 px-2 py-0.5 text-[11px] font-bold uppercase text-black">{PHASE_NAME[g.phase]}</span>
        ) : (
          ORDER.map((p, i) => (
            <span key={p} className="flex items-center gap-1">
              <span className={`rounded px-2 py-0.5 text-[11px] font-bold uppercase ${p === g.phase ? (mine ? 'bg-red-600 text-white' : 'bg-blue-600 text-white') : ORDER.indexOf(g.phase) > i ? 'bg-white/10 text-slate-400 line-through' : 'bg-white/5 text-slate-400'}`}>{PHASE_NAME[p]}</span>
              {i < ORDER.length - 1 && <span className="text-slate-600">›</span>}
            </span>
          ))
        )}
        <span className="ml-auto text-[10px] text-slate-500">
          {L('Ronda', 'Round')} {g.round}/5 · {g.cfg.film ? (mine ? L('turno de Circe', "Circe's turn") : L('turno del Cogitador', "Cogitator's turn")) : mine ? L('tu turno', 'your turn') : L('turno rival', 'enemy turn')} · {g.cp.P} {L('PM', 'CP')}
        </span>
      </div>
      <details className="mt-1 text-[11px]">
        <summary className="cursor-pointer select-none text-slate-400">
          {L('Qué se hace en esta fase', 'Phase guide')}
          {doable.length ? L(` · ${doable.length} unidad${doable.length > 1 ? 'es' : ''} pueden actuar`, ` · ${doable.length} unit${doable.length > 1 ? 's' : ''} ready`) : ''}
          {rem.length ? <span className="ml-1 rounded bg-amber-500/20 px-1 text-amber-200">⚠ {rem.length} {L(`recordatorio${rem.length > 1 ? 's' : ''}`, `reminder${rem.length > 1 ? 's' : ''}`)}</span> : null}
        </summary>
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
          {guide.map((x) => <li key={x}>{x}</li>)}
          {doable.length > 0 && <li>{L('Pueden actuar:', 'Ready to act:')} {doable.map((x) => unitName(x.id)).join(', ')}.</li>}
          {strat.length > 0 && <li className="text-amber-200">{L('Estratagemas/cartas ahora:', 'Stratagems/cards available:')} {[...new Set(strat)].slice(0, 5).join(' · ')}</li>}
          {pacts && <li className="text-purple-200">{L('Pactos Oscuros disponibles al atacar (elige Lethal o Sustained; arriesgas el test de Liderazgo).', 'Dark Pacts available when attacking (pick Lethal or Sustained; risk a Leadership test).')}</li>}
          {(g.armed?.length || g.cmdArmed) ? <li className="text-emerald-300">{L('Preparadas:', 'Armed:')} {[...(g.cmdArmed ? ['Command Re-roll'] : []), ...(g.armed ?? [])].join(', ')}</li> : null}
          {rem.map((x) => <li key={x} className="text-amber-200">⚠ {x}</li>)}
        </ul>
      </details>
    </div>
  );
}

// ───────────── V6 · informe final ─────────────

const SIDE_COLOR = { P: '#ef4444', E: '#3b82f6' } as const;

/** Marcador a lo largo de la partida, con las bajas de cada ronda como momentos clave. */
export function Timeline({ g }: { g: Game }) {
  const [hover, setHover] = useState<number | null>(null);
  const tl: { round: number; turn: 'P' | 'E'; P: number; E: number }[] = [{ round: 0, turn: 'P', P: 0, E: 0 }, ...(g.stats.timeline ?? [])];
  const end = tl[tl.length - 1];
  if (end.P !== g.vp.P || end.E !== g.vp.E) tl.push({ round: g.round, turn: g.turn, P: g.vp.P, E: g.vp.E });
  if (tl.length < 2) return null;
  const Wd = 340;
  const Hd = 170;
  const pad = { l: 22, r: 50, t: 16, b: 20 };
  const max = Math.max(10, ...tl.map((x) => Math.max(x.P, x.E)));
  const X = (i: number) => pad.l + (i / (tl.length - 1)) * (Wd - pad.l - pad.r);
  const Y = (v: number) => pad.t + (1 - v / max) * (Hd - pad.t - pad.b);
  const path = (k: 'P' | 'E') => tl.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(x[k]).toFixed(1)}`).join(' ');
  const deaths = g.stats.deaths ?? [];
  const last = tl[tl.length - 1];
  const h = hover !== null ? tl[hover] : null;
  return (
    <div>
      <div className="mb-1 flex items-center gap-3 text-[11px] text-slate-300">
        <span className="font-bold uppercase tracking-wider text-slate-400">{L('Marcador por turno', 'Score by turn')}</span>
        <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-4" style={{ background: SIDE_COLOR.P }} /> {L('Tú (Caos)', 'You (Chaos)')}</span>
        <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-4" style={{ background: SIDE_COLOR.E }} /> {L('Rival', 'Enemy')}</span>
        <span>{L('☠ = unidades destruidas en esa ronda', '☠ = units destroyed that round')}</span>
      </div>
      <svg viewBox={`0 0 ${Wd} ${Hd}`} className="w-full" onMouseLeave={() => setHover(null)}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={pad.l} x2={Wd - pad.r} y1={Y(max * f)} y2={Y(max * f)} stroke="#473031" strokeWidth={1} />
            <text x={pad.l - 4} y={Y(max * f) + 3} textAnchor="end" fontSize="10" fill="#94a3b8">{Math.round(max * f)}</text>
          </g>
        ))}
        {tl.map((x, i) => (i && x.turn === tl[1].turn ? <text key={`r${i}`} x={X(i)} y={Hd - 6} textAnchor="middle" fontSize="10" fill="#94a3b8">R{x.round}</text> : null))}
        {hover !== null && <line x1={X(hover)} x2={X(hover)} y1={pad.t} y2={Hd - pad.b} stroke="#94a3b8" strokeDasharray="3 3" />}
        <path d={path('E')} fill="none" stroke={SIDE_COLOR.E} strokeWidth={2} strokeLinejoin="round" />
        <path d={path('P')} fill="none" stroke={SIDE_COLOR.P} strokeWidth={2} strokeLinejoin="round" />
        {(['P', 'E'] as const).map((k) => (
          <text key={k} x={X(tl.length - 1) + 6} y={Y(last[k]) + (last.P === last.E ? (k === 'P' ? -4 : 10) : 3)} fontSize="11" fill="#e2e8f0">
            {k === 'P' ? L('Tú', 'You') : L('Rival', 'Foe')} {last[k]}
          </text>
        ))}
        {[...new Set(deaths.map((d) => d.round))].map((r) => {
          const i = tl.findIndex((x) => x.round === r);
          if (i < 0) return null;
          const n = deaths.filter((d) => d.round === r);
          return (
            <text key={`d${r}`} x={X(i)} y={pad.t + 8} textAnchor="middle" fontSize="10" fill="#e2e8f0">
              ☠{n.length}
            </text>
          );
        })}
        {tl.map((_, i) => (
          <rect key={`h${i}`} x={X(i) - 14} y={0} width={28} height={Hd} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>
      <div className="h-4 text-[11px] text-slate-300">
        {h && (h.round === 0 ? L('Inicio: 0 – 0', 'Start: 0 – 0') : L(`Ronda ${h.round}, fin del turno ${h.turn === 'P' ? 'tuyo' : 'rival'}: tú ${h.P} – ${h.E} rival${deaths.some((d) => d.round === h.round) ? ` · caen en la ronda: ${deaths.filter((d) => d.round === h.round).map((d) => unitName(d.id)).join(', ')}` : ''}`, `Round ${h.round}, end of ${h.turn === 'P' ? 'your' : 'enemy'} turn: you ${h.P} – ${h.E} enemy${deaths.some((d) => d.round === h.round) ? ` · fell this round: ${deaths.filter((d) => d.round === h.round).map((d) => unitName(d.id)).join(', ')}` : ''}`))}
      </div>
    </div>
  );
}

/** Mapa de calor: por dónde se movieron las unidades (al final de cada turno) y dónde cayeron. */
export function Heatmap({ g }: { g: Game }) {
  const trail = g.stats.trail ?? [];
  const deaths = g.stats.deaths ?? [];
  if (!trail.length && !deaths.length) return null;
  const cell = 3;
  const grid = new Map<string, { P: number; E: number }>();
  for (const t of trail) {
    const k = `${Math.floor(t.x / cell)},${Math.floor(t.y / cell)}`;
    const c = grid.get(k) ?? { P: 0, E: 0 };
    c[t.side]++;
    grid.set(k, c);
  }
  const maxP = Math.max(1, ...[...grid.values()].map((c) => c.P));
  const maxE = Math.max(1, ...[...grid.values()].map((c) => c.E));
  const polys = terrainPolys();
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
        <span className="font-bold uppercase tracking-wider text-slate-400">{L('Mapa de calor', 'Heatmap')}</span>
        <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5" style={{ background: SIDE_COLOR.P }} /> {L('por dónde pasaste', 'your path')}</span>
        <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5" style={{ background: SIDE_COLOR.E }} /> {L('por dónde pasó el rival', 'enemy path')}</span>
        <span>{L('✝ tus bajas · ☠ las suyas', '✝ your losses · ☠ enemy losses')}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg bg-[#2b3226]">
        {polys.map((p, i) => (
          <polygon key={i} points={p.P.map((q) => `${q.x},${q.y}`).join(' ')} fill="#64748b" fillOpacity={0.35} />
        ))}
        {[...grid.entries()].map(([k, c]) => {
          const [cx, cy] = k.split(',').map(Number);
          return (
            <g key={k}>
              {c.E > 0 && <rect x={cx * cell + 0.15} y={cy * cell + 0.15} width={cell - 0.3} height={cell - 0.3} rx={0.3} fill={SIDE_COLOR.E} fillOpacity={0.15 + 0.6 * (c.E / maxE)}><title>{L(`Rival: ${c.E} turnos aquí`, `Enemy: ${c.E} turns here`)}</title></rect>}
              {c.P > 0 && <rect x={cx * cell + 0.15} y={cy * cell + 0.15} width={cell - 0.3} height={cell - 0.3} rx={0.3} fill={SIDE_COLOR.P} fillOpacity={0.15 + 0.6 * (c.P / maxP)}><title>{L(`Tú: ${c.P} turnos aquí`, `You: ${c.P} turns here`)}</title></rect>}
            </g>
          );
        })}
        {g.objs.map((o, i) => (
          <g key={o.id}>
            <circle cx={o.x} cy={o.y} r={o.radiusInches} fill="none" stroke="#fbbf24" strokeWidth={0.2} strokeDasharray="0.6 0.4" />
            <text x={o.x} y={o.y} textAnchor="middle" dominantBaseline="central" fontSize="2.2" fontWeight="bold" fill="#fbbf24" stroke="#0E0708" strokeWidth="0.3" paintOrder="stroke">
              {o.num ?? i + 1}
            </text>
          </g>
        ))}
        {deaths.map((d, i) => (
          <text key={i} x={d.x} y={d.y + 0.8} textAnchor="middle" fontSize="2.4" fill="#f8fafc" stroke="#0E0708" strokeWidth="0.3" paintOrder="stroke">
            {d.side === 'P' ? '✝' : '☠'}
            <title>{L(`${unitName(d.id)} cae en la ronda ${d.round}`, `${unitName(d.id)} fell in round ${d.round}`)}</title>
          </text>
        ))}
      </svg>
    </div>
  );
}

/** Nota del modo examen por áreas. */
const areaLabel = (area: string) =>
  ({
    posicionamiento: L('Posicionamiento', 'Positioning'),
    objetivos: L('Objetivos', 'Objectives'),
    disparo: L('Disparo', 'Shooting'),
    'carga y combate': L('Carga y combate', 'Charge & Fight'),
    estratagemas: L('Estratagemas', 'Stratagems'),
    'pactos y riesgo': L('Pactos y riesgo', 'Dark Pacts & Risk'),
    reglas: L('Reglas', 'Rules'),
  })[area] ?? area;

export function ExamCard({ report }: { report: { areas: { area: string; n: number; avg: number }[]; total: number | null; n: number } }) {
  if (!report.n) return null;
  const col = (v: number) => (v >= 7 ? 'text-emerald-300' : v >= 5 ? 'text-amber-300' : 'text-red-300');
  return (
    <div className="rounded-xl border border-amber-400/40 bg-amber-500/5 p-3">
      <div className="flex items-baseline justify-between">
        <div className="font-display text-sm font-bold uppercase tracking-widest text-amber-300">{L('🎓 Examen de la comisaria', '🎓 Commissar Exam')}</div>
        <div className={`font-display text-2xl font-bold ${col(report.total ?? 0)}`}>{report.total?.toFixed(1)}/10</div>
      </div>
      <table className="mt-1 w-full text-xs">
        <tbody>
          {report.areas.map((a) => (
            <tr key={a.area} className="border-t border-white/5">
              <td className="py-0.5 capitalize text-slate-300">{areaLabel(a.area)}</td>
              <td className="text-right text-slate-500">{a.n} {L(`pregunta${a.n > 1 ? 's' : ''}`, `question${a.n > 1 ? 's' : ''}`)}</td>
              <td className={`w-12 text-right font-bold ${col(a.avg)}`}>{a.avg.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
