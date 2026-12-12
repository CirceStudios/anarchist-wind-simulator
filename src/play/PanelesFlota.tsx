// Paneles de combate y botín de las flotas, separados de Galaxia.tsx (MANT-01).
import { L } from '../i18n';
import { useEffect, useState } from 'react';
import { legionArmy } from './galaxia/guerra';
import Foto from './Foto';
import { lockReason } from './galaxia/tecnologia';
import { Candado } from './Candado';
import { bagText, galaxy, garrisonOf, ownerOf, save as saveG, type GState } from './galaxia/estado';
import { fl, engageBlock, PATROL_NAME, SHIPS, type Fleet } from './galaxia/flotas';
import { FORMATION_INFO, TIER_INFO } from './galaxia/batallas';
import { CLUES_NEED, en, enFound, PIR_MODS, pirateGod, scanBlock, scanTrail } from './galaxia/enclave';
import { PRIMARIES } from './missions';
import { botinOf, energyCap, energyUse, installMod, keepCapture, modBlock, modCost, scrapCapture } from './galaxia/flotas';
import { MOD_MAX, MOD_ORDER, MODS } from './galaxia/naval';
import { armyPool, assaultBlock, assaultForce, battleTitle, boardingBlock, boardingForce, FAC_LABEL, isFallen, maxArmy, pendingBattle, prepareBattle, prizeOf, patrolFor, BOTIN, navalOf, type BKind, type BMode } from './galaxia/batallas';
import { SCENARIOS, type BattleConfig } from './battle';
import { unitName, legion, rankOf, RANKS } from './veteranos';

/** ☠ Rastro del enclave pirata (naves científicas), mejoras piratas instaladas y contrato de los mercenarios. */
export function FleetPirate({ g, f }: { g: GState; f: Fleet }) {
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
export function BotinNaval({ g, f, onBattle }: { g: GState; f: Fleet; onBattle: (kind: BKind, patrol?: string) => void }) {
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

export function FleetBattles({ g, f, onBattle, onNaval }: { g: GState; f: Fleet; onBattle: (kind: BKind, patrol?: string) => void; onNaval: (pid: string) => void }) {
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

export function FleetMods({ g, f }: { g: GState; f: Fleet }) {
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

export function BattlePrep({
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
