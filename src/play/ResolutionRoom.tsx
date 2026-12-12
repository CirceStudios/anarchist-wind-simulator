// Sala de Resolución: cada tirada (disparo, combate, carga, pactos...) se resuelve a pantalla completa.
// Izquierda: quién ataca y con qué. Centro: la simulación arma por arma con los resultados en grande.
// Derecha: quién recibe y cómo se defiende. Los números esperados salen de odds.ts (exactos, sin dados).
import { isActivatingControl, isTyping } from '../utils/typing';
import { useEffect, useMemo, useRef, useState } from 'react';
import { WeaponAbility, WeaponProfile } from '../types/warhammer';
import { Die, RollCtx, RollResult, WeaponTally } from '../tutorial/dice';
import { attackOdds, AttackOdds } from '../tutorial/odds';
import { MINI_PHOTOS } from '../tutorial/TutorialBoard';
import type { Answer, Step } from './flow';
import { Game, keywordsOf, planAttack, squadModels, statsOf, weaponsOf, members, AttackOpts } from './game';
import * as sfx from './sfx';
import { L } from '../i18n';

export type Speed = 'cine' | 'rapida' | 'saltar';
const SPEED_KEY = 'aw-sala-velocidad';
export const loadSpeed = (): Speed => {
  const v = typeof localStorage !== 'undefined' ? localStorage.getItem(SPEED_KEY) : null;
  return v === 'rapida' || v === 'saltar' ? v : 'cine';
};
export const saveSpeed = (s: Speed) => {
  try {
    localStorage.setItem(SPEED_KEY, s);
  } catch {
    /* sin almacenamiento */
  }
};

/** Ilustraciones de la banda (public/art); si no hay, la foto de la miniatura. */
const ART: Record<string, string> = Object.fromEntries(
  ['lord_discordant', 'legionaries', 'obliterators', 'havocs', 'chaos_terminators', 'possessed'].map((id) => [id, `${import.meta.env.BASE_URL}art/${id}.jpg`])
);
export const BANNER_ART = `${import.meta.env.BASE_URL}art/banda.jpg`;
const artOf = (id: string) => ART[id] ?? MINI_PHOTOS[id];

const abilityInfo = (a: WeaponAbility): [string, string] | undefined => {
  switch (a) {
    case 'ASSAULT': return ['Assault', L('Puede disparar aunque la unidad haya Avanzado.', 'Can shoot even if the unit Advanced.')];
    case 'CLOSE_QUARTERS': return ['Pistol', L('Puede disparar estando trabada en combate.', 'Can shoot while within Engagement Range.')];
    case 'HEAVY': return ['Heavy', L('+1 al impactar si la unidad no se ha movido.', '+1 to hit if the unit Remained Stationary.')];
    case 'RAPID_FIRE_1': return ['Rapid Fire 1', L('+1 ataque a media distancia.', '+1 attack within half range.')];
    case 'RAPID_FIRE_2': return ['Rapid Fire 2', L('+2 ataques a media distancia.', '+2 attacks within half range.')];
    case 'BLAST': return ['Blast', L('+1 ataque por cada 5 miniaturas del objetivo; no se dispara a quien está trabado.', '+1 attack per 5 target models; cannot shoot units in Engagement Range.')];
    case 'TORRENT': return ['Torrent', L('Impacta solo: no se tira para impactar.', 'Auto-hits: no Hit roll needed.')];
    case 'IGNORES_COVER': return [L('Ignora cobertura', 'Ignores Cover'), L('El objetivo no gana el +1 a la salvación por cobertura.', 'Target does not gain the +1 saving throw from Cover.')];
    case 'IGNORES_HIT_MODS': return [L('Ignora modificadores', 'Ignores Hit Mods'), L('No le afectan los modificadores al impactar (ni el −1).', 'Not affected by Hit modifiers (including −1 to hit).')];
    case 'INDIRECT_FIRE': return ['Indirect Fire', L('Puede disparar sin línea de visión (con penalización).', 'Can shoot without line of sight (with penalty).')];
    case 'LETHAL_HITS': return ['Lethal Hits', L('Cada 6 al impactar hiere automáticamente.', 'Each 6 to hit automatically wounds.')];
    case 'SUSTAINED_HITS_1': return ['Sustained Hits 1', L('Cada 6 al impactar genera un impacto extra.', 'Each 6 to hit scores 1 additional hit.')];
    case 'DEVASTATING_WOUNDS': return ['Devastating Wounds', L('Cada 6 al herir es una herida mortal: no hay salvación.', 'Each 6 to wound inflicts mortal wounds: no saving throw.')];
    case 'PRECISION': return ['Precision', L('Puede asignar los ataques al líder de la escuadra.', 'Can allocate attacks directly to an attached Character.')];
    case 'HAZARDOUS': return ['Hazardous', L('Tras disparar, cada 1 en su dado mata a quien la empuña.', 'After attacking, each 1 rolled destroys a bearer.')];
    case 'MELTA_2': return ['Melta 2', L('+2 al daño a media distancia.', '+2 damage within half range.')];
    case 'LANCE': return ['Lance', L('+1 al herir si la unidad ha cargado.', '+1 to wound if the unit Charged this turn.')];
    case 'EXTRA_ATTACKS': return ['Extra Attacks', L('Sus ataques se suman a los de otras armas.', 'Its attacks are made in addition to other melee weapons.')];
    case 'TWIN_LINKED': return ['Twin-linked', L('Repite las tiradas para herir.', 'Re-roll the Wound roll.')];
    case 'PSYCHIC': return ['Psychic', L('Arma psíquica.', 'Psychic weapon.')];
    case 'ANTI_VEHICLE_2': return [L('Anti-Vehículo 2+', 'Anti-Vehicle 2+'), L('Contra VEHÍCULOS, un 2+ al herir es crítico.', 'Against VEHICLES, an unmodified 2+ to wound is a Critical Wound.')];
    case 'ANTI_VEHICLE_3': return [L('Anti-Vehículo 3+', 'Anti-Vehicle 3+'), L('Contra VEHÍCULOS, un 3+ al herir es crítico.', 'Against VEHICLES, an unmodified 3+ to wound is a Critical Wound.')];
    case 'ANTI_INFANTRY_4': return [L('Anti-Infantería 4+', 'Anti-Infantry 4+'), L('Contra INFANTERÍA, un 4+ al herir es crítico.', 'Against INFANTRY, an unmodified 4+ to wound is a Critical Wound.')];
    case 'ANTI_PSYKER_2': return [L('Anti-Psíquico 2+', 'Anti-Psyker 2+'), L('Contra PSÍQUICOS, un 2+ al herir es crítico.', 'Against PSYKERS, an unmodified 2+ to wound is a Critical Wound.')];
    case 'CLEAVE_1': return ['Cleave', L('Ataques extra contra unidades grandes.', 'Extra attacks against large units.')];
    case 'SUSTAINED_HITS_2': return ['Sustained Hits 2', L('Cada 6 al impactar genera dos impactos extra.', 'Each 6 to hit scores 2 additional hits.')];
    case 'RAPID_FIRE_4': return ['Rapid Fire 4', L('+4 ataques a media distancia.', '+4 attacks within half range.')];
    case 'ANTI_FLY_2': return [L('Anti-Volador 2+', 'Anti-Fly 2+'), L('Contra VOLADORES, un 2+ al herir es crítico.', 'Against FLY units, an unmodified 2+ to wound is a Critical Wound.')];
    case 'ONE_SHOT': return ['One Shot', L('Solo se dispara una vez por batalla.', 'Can only be fired once per battle.')];
    case 'HUNTER_MV': return [L('Cazador (monstruos/vehículos)', 'Hunter (Monster/Vehicle)'), L('Este perfil solo ataca a MONSTRUOS y VEHÍCULOS.', 'This profile can only target MONSTERS and VEHICLES.')];
    case 'LETHAL_HITS_NMV': return [L('Lethal Hits (no monstruos/vehículos)', 'Lethal Hits (non-Monster/Vehicle)'), L('Cada 6 al impactar hiere solo, salvo contra MONSTRUOS y VEHÍCULOS.', 'Each 6 to hit auto-wounds, except against MONSTERS and VEHICLES.')];
    case 'DEVASTATING_WOUNDS_NMV': return [L('Devastating Wounds (no monstruos/vehículos)', 'Devastating Wounds (non-Monster/Vehicle)'), L('Cada 6 al herir es mortal, salvo contra MONSTRUOS y VEHÍCULOS.', 'Each 6 to wound is mortal, except against MONSTERS and VEHICLES.')];
    case 'SUSTAINED_HITS_2_NMV': return [L('Sustained Hits 2 (no monstruos/vehículos)', 'Sustained Hits 2 (non-Monster/Vehicle)'), L('Cada 6 al impactar da dos impactos más, salvo contra MONSTRUOS y VEHÍCULOS.', 'Each 6 to hit scores 2 extra hits, except against MONSTERS and VEHICLES.')];
    default: return undefined;
  }
};

const pct = (x: number) => `${Math.round(x * 100)}%`;
const f1 = (x: number) => (Math.abs(x - Math.round(x)) < 0.05 ? String(Math.round(x)) : x.toFixed(1));
const dexpr = (e: WeaponProfile['attacks']) => String(e);

interface Props {
  g: Game;
  step: Step;
  nameOf: (id: string) => string;
  speed: Speed;
  onSpeed: (s: Speed) => void;
  onContinue: (a?: Answer) => void;
  onUndo?: () => void;
  canUndo: boolean;
  onImpact: () => void; // explosiones y gritos, al revelar el resultado
  onBusy: (busy: boolean) => void;
  replay?: boolean;
  leaving?: boolean; // copia que se desvanece hacia el tablero al salir: sin teclado ni efectos
}

// hitRe/woundRe/saveRe: la repetición de esa fase, como paso propio (primero caen los fallos, luego los dados nuevos)
type Stage = { kind: 'hit' | 'hitRe' | 'wound' | 'woundRe' | 'save' | 'saveRe' | 'dmg'; w: number } | { kind: 'dice' } | { kind: 'diceRe' } | { kind: 'result' };

export default function ResolutionRoom({ g, step, nameOf, speed, onSpeed, onContinue, onUndo, canUndo, onImpact, onBusy, replay, leaving }: Props) {
  const roll = step.roll!;
  const r = roll.result;
  const ctx = r.ctx;
  const enemy = !!roll.enemy || (ctx && ctx.kind !== 'other' && g.units[ctx.attacker]?.side === 'E');
  const odds = useMemo(() => (ctx?.kind === 'attack' ? attackOdds(ctx.weapons, ctx.target, ctx.mods) : null), [ctx]);

  const stages: Stage[] = useMemo(() => {
    if (ctx?.kind === 'attack') {
      const out: Stage[] = [];
      (r.perWeapon ?? []).forEach((t, w) => {
        if (!t.attacks) return;
        for (const k of ['hit', 'wound', 'save'] as const) {
          out.push({ kind: k, w });
          if (diceOf(r, { kind: k, w }).some((d) => d.first !== undefined)) out.push({ kind: `${k}Re`, w });
        }
        out.push({ kind: 'dmg', w });
      });
      out.push({ kind: 'result' });
      return out;
    }
    return r.rows.some((x) => x.dice.some((d) => d.first !== undefined)) ? [{ kind: 'dice' }, { kind: 'diceRe' }, { kind: 'result' }] : [{ kind: 'dice' }, { kind: 'result' }];
  }, [ctx, r]);

  const [si, setSi] = useState(speed === 'cine' ? 0 : stages.length - 1);
  const done = si >= stages.length - 1;
  const impacted = useRef(false);
  // con el resultado ya a la vista, la partida sigue parada un rato para leerlo (más si hubo varias armas)
  const [settled, setSettled] = useState(false);
  const weapons = stages.filter((x) => x.kind === 'hit').length;
  useEffect(() => {
    if (!done || leaving) return;
    const hold = speed === 'saltar' ? 0 : speed === 'rapida' ? 1800 : Math.min(6500, 3200 + Math.max(0, weapons - 1) * 700);
    const t = setTimeout(() => setSettled(true), hold);
    return () => clearTimeout(t);
  }, [done, speed, weapons, leaving]);

  useEffect(() => {
    onBusy(!done || !settled);
    if (done && !impacted.current) {
      impacted.current = true;
      onImpact();
    }
  }, [done, settled, onBusy, onImpact]);
  useEffect(() => () => onBusy(false), [onBusy]);

  // cinemática: cada fase se revela sola
  useEffect(() => {
    if (done || speed !== 'cine') return;
    const st = stages[si];
    const n = st.kind === 'result' ? 0 : diceOf(r, st).length;
    // cada fase espera a que caiga el último dado (cascada de DieFace + 0,65 s de animación) y deja leerlos
    const landed = n ? Math.min(90, 1300 / n) * (n - 1) + 650 : 0;
    const read = Math.min(2200, 1100 + n * 30);
    const ms = st.kind === 'dmg' ? 2000 : landed + read;
    if (st.kind !== 'dmg') sfx.dice();
    const t = setTimeout(() => setSi((x) => x + 1), ms);
    return () => clearTimeout(t);
  }, [si, done, speed, stages, r]);

  useEffect(() => {
    if (speed !== 'cine') setSi(stages.length - 1);
  }, [speed, stages.length]);

  // teclado: espacio = terminar la animación o continuar
  useEffect(() => {
    if (leaving) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter' && e.key !== 'ArrowRight') return;
      if (isTyping(e) || isActivatingControl(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!done) setSi(stages.length - 1);
      else if (!step.choice) onContinue();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [done, stages.length, step.choice, onContinue, leaving]);

  const title =
    ctx?.kind === 'attack'
      ? ctx.type === 'RANGED'
        ? L('🎯 Disparo', '🎯 Shooting')
        : L('⚔ Combate', '⚔ Melee')
      : ctx?.kind === 'charge'
        ? L('🏃 Carga', '🏃 Charge')
        : `🎲 ${ctx?.label ?? step.title ?? L('Tirada', 'Roll')}`;
  const attacker = ctx && ctx.kind !== 'other' ? ctx.attacker : ctx?.unit;
  const defender = ctx && ctx.kind !== 'other' ? ctx.defender : ctx?.target;
  const art = attacker && g.units[attacker]?.side === 'P' ? artOf(attacker) : defender && g.units[defender]?.side === 'P' ? artOf(defender) : undefined;

  return (
    <div className={`fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#07090c] text-slate-100 ${leaving ? 'rr-leave pointer-events-none' : ''}`}>
      {art && <img src={art} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.12] blur-sm" />}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/70" />

      <header className="relative flex items-center justify-between border-b border-white/10 px-5 py-2.5">
        <div className="flex items-baseline gap-3">
          <div className="font-display text-2xl font-bold uppercase tracking-wider">{title}</div>
          <div className="text-sm text-slate-400">
            {L('Ronda', 'Round')} {g.round} · {enemy ? L('tira el rival', 'enemy rolls') : L('tiras tú', 'you roll')}
            {step.title && !/^(Disparo|Combate|Shooting|Melee)/.test(step.title) ? ` · ${step.title}` : ''}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="mr-1 text-xs text-slate-500">{L('Velocidad', 'Speed')}</span>
          {(
            [
              ['cine', L('🎬 Cinemática', '🎬 Cinematic')],
              ['rapida', L('⚡ Rápida', '⚡ Fast')],
              ['saltar', L('⏭ Saltar', '⏭ Skip')],
            ] as [Speed, string][]
          ).map(([k, l]) => (
            <button key={k} onClick={() => onSpeed(k)} className={`rounded-md px-2.5 py-1 text-xs font-semibold ${speed === k ? 'bg-red-600 text-white' : 'bg-white/10 text-slate-300 hover:bg-white/15'}`}>
              {l}
            </button>
          ))}
        </div>
      </header>

      <main className="relative grid min-h-0 flex-1 gap-3 p-3 lg:grid-cols-[300px_minmax(0,1fr)_300px]">
        <aside className="min-h-0 overflow-y-auto">{attacker && <UnitCard g={g} id={attacker} nameOf={nameOf} role="attacker" ctx={ctx} />}</aside>
        <section className="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-xl border border-white/10 bg-black/45 p-4 backdrop-blur-sm">
          {ctx?.kind === 'attack' && odds ? (
            <AttackView g={g} r={r} ctx={ctx} odds={odds} stages={stages} si={si} enemy={!!enemy} speed={speed} nameOf={nameOf} />
          ) : ctx?.kind === 'charge' ? (
            <ChargeView r={r} ctx={ctx} revealed={si >= 1 || speed !== 'cine'} final={done || speed !== 'cine'} animate={speed === 'cine'} enemy={!!enemy} nameOf={nameOf} />
          ) : (
            <GenericView r={r} revealed={si >= 1 || speed !== 'cine'} final={done || speed !== 'cine'} animate={speed === 'cine'} enemy={!!enemy} />
          )}
        </section>
        <aside className="min-h-0 overflow-y-auto">{defender && <UnitCard g={g} id={defender} nameOf={nameOf} role="defender" ctx={ctx} r={done ? r : undefined} />}</aside>
      </main>

      <footer className="relative border-t border-white/10 bg-black/60 px-5 py-3">
        {step.say && done && <div className="mb-2 whitespace-pre-line font-mono text-sm leading-relaxed text-emerald-200">{step.say}</div>}
        {step.radio && done && <div className="mb-2 text-sm italic text-sky-300">📻 {step.radio}</div>}
        <div className="flex flex-wrap items-center gap-2">
          {!done && (
            <button onClick={() => setSi(stages.length - 1)} className="rounded-lg bg-white/10 px-4 py-2 font-semibold hover:bg-white/15">
              {L('⏩ Ver resultado (espacio)', '⏩ Show result (space)')}
            </button>
          )}
          {done &&
            step.choice?.map((c) => (
              <button
                key={c.id}
                onClick={() => onContinue(c.id)}
                title={c.hint}
                className={`rounded-lg px-4 py-2 text-left font-bold ${c.tone === 'gold' ? 'bg-amber-600 text-black hover:bg-amber-500' : c.tone === 'red' ? 'bg-red-700 hover:bg-red-600' : c.tone === 'purple' ? 'bg-purple-700 hover:bg-purple-600' : 'bg-white/10 hover:bg-white/15'}`}
              >
                {c.label}
                {c.hint && <span className="block text-[11px] font-normal opacity-80">{c.hint}</span>}
              </button>
            ))}
          {done && !step.choice && (
            <button onClick={() => onContinue()} className="rounded-lg bg-red-600 px-6 py-2.5 text-lg font-bold text-white hover:bg-red-500">
              {replay ? L('Siguiente ▶', 'Next ▶') : L('Volver al campo de batalla ▶', 'Back to Battlefield ▶')}
            </button>
          )}
          {onUndo && (
            <button onClick={onUndo} disabled={!canUndo} className="rounded-lg bg-white/10 px-4 py-2 font-semibold hover:bg-white/15 disabled:opacity-40">
              {L('↶ Deshacer', '↶ Undo')}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

// ───────────── piezas ─────────────

function diceOf(r: RollResult, st: Stage): Die[] {
  if (st.kind === 'dice') return r.rows.flatMap((x) => x.dice);
  if (st.kind === 'diceRe') return r.rows.flatMap((x) => x.dice).filter((d) => d.first !== undefined);
  if (st.kind === 'result') return [];
  const base = st.kind.replace(/Re$/, '');
  const pat = base === 'hit' ? /^(Impactar|Hit)/ : base === 'wound' ? /^(Herir|Wound)/ : base === 'save' ? /^(Salvar|Save)/ : null;
  if (!pat) return [];
  const row = r.rows.find((x) => pat.test(x.label));
  const dice = row ? row.dice.filter((d) => d.weapon === st.w) : [];
  return st.kind.endsWith('Re') ? dice.filter((d) => d.first !== undefined) : dice;
}

/** El dado tal como cayó la primera vez (antes de repetirlo): un fallo. */
const firstFace = (d: Die): Die => (d.first === undefined ? d : { value: d.first, ok: false, weapon: d.weapon });

/** Por qué se repite: la regla que lo permite (se deduce de los modificadores del ataque). */
function rerollWhy(kind: 'hit' | 'wound' | 'save', mods: Extract<RollCtx, { kind: 'attack' }>['mods'], dice: Die[]): string {
  const cmd = dice.some((d) => d.note === 'Command Re-roll');
  const why: string[] = [];
  if (kind === 'hit') {
    if (mods.rerollHits) why.push(L('repite todos los fallos', 're-roll all misses'));
    else if (mods.rerollHitOnes) why.push(L('repite los 1', 're-roll 1s'));
    if (mods.rerollOneHit) why.push(L('repite un fallo', 're-roll one miss'));
  } else if (kind === 'wound') {
    if (mods.rerollWounds) why.push(L('repite todos los fallos', 're-roll all failures'));
    else if (mods.rerollWoundOnes) why.push(L('repite los 1', 're-roll 1s'));
    if (mods.rerollOneWound) why.push(L('repite un fallo', 're-roll one failure'));
  }
  if (cmd) why.push('Command Re-roll');
  return why.join(' · ');
}

function DieFace({ d, enemy, i, n, big, animate, struck }: { d: Die; enemy: boolean; i: number; n: number; big?: boolean; animate: boolean; struck?: boolean }) {
  // d.ok = éxito de quien ataca: verde si atacas tú, rojo si ataca el rival
  const lit = d.ok ? (enemy ? 'bg-red-500 text-black' : 'bg-emerald-500 text-black') : 'bg-slate-700 text-slate-400';
  const step = Math.min(90, 1300 / Math.max(1, n));
  return (
    <div
      title={d.note}
      className={`${animate ? 'tb-die' : ''} relative flex items-center justify-center rounded-md font-mono-num font-bold ${big ? 'h-16 w-16 text-3xl' : 'h-8 w-8 text-base'} ${lit} ${d.crit ? 'ring-2 ring-amber-300' : ''} ${struck ? 'line-through opacity-40 ring-1 ring-amber-400/60' : ''}`}
      style={animate ? { animationDelay: `${i * step}ms` } : undefined}
    >
      {d.value || '?'}
      {(d.rerolled || struck) && <span className="absolute -right-1 -top-1 text-[10px] text-amber-300 no-underline">↻</span>}
      {(d.note === 'mortal' || d.note === 'mortal wound') && <span className="absolute -bottom-1 -right-1 text-[10px]">💀</span>}
      {(d.note === 'automática' || d.note === 'auto-wound') && <span className="absolute -bottom-1 -right-1 text-[10px]">⚡</span>}
      {(d.note === '+1 impacto' || d.note === '+1 hit') && <span className="absolute -bottom-1 -right-1 text-[10px] text-amber-200">+1</span>}
    </div>
  );
}

function Luck({ actual, expected, enemy }: { actual: number; expected: number; enemy: boolean }) {
  const d = actual - expected;
  if (Math.abs(d) < 0.25) return <span className="rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-slate-300">{L('= lo esperado', '= as expected')}</span>;
  const goodForYou = enemy ? d < 0 : d > 0;
  return (
    <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${goodForYou ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'}`}>
      {d > 0 ? '▲' : '▼'} {f1(Math.abs(d))} {d > 0 ? L('sobre', 'above') : L('bajo', 'below')} {L('lo esperado', 'expected')}
    </span>
  );
}

function AttackView({ g, r, ctx, odds, stages, si, enemy, speed, nameOf }: { g: Game; r: RollResult; ctx: Extract<RollCtx, { kind: 'attack' }>; odds: AttackOdds; stages: Stage[]; si: number; enemy: boolean; speed: Speed; nameOf: (id: string) => string }) {
  const tally = r.perWeapon ?? [];
  const shown = (w: number, kind: string) => {
    const at = stages.findIndex((s) => 'w' in s && s.w === w && s.kind === kind);
    return at >= 0 && at <= si;
  };
  const active = stages[si];
  const final = si >= stages.length - 1;
  const animate = speed === 'cine';
  return (
    <>
      <div className="text-center text-sm text-slate-400">
        <b className="text-slate-200">{nameOf(ctx.attacker)}</b> {ctx.type === 'RANGED' ? L('dispara a', 'shoots at') : L('golpea a', 'fights')} <b className="text-slate-200">{nameOf(ctx.defender)}</b>
        {ctx.precision && <span className="ml-1 text-amber-300">· Precision: {L('al líder', 'to leader')}</span>}
        <span className="ml-2 text-[11px] text-slate-500">
          {L(`dado ${enemy ? 'rojo' : 'verde'} = éxito ${enemy ? 'del rival' : 'tuyo'} · ↻ repetido · 💀 mortal · ⚡ automática`, `${enemy ? 'red' : 'green'} die = ${enemy ? 'enemy' : 'your'} success · ↻ re-roll · 💀 mortal · ⚡ auto-wound`)}
        </span>
      </div>
      {tally.map((t, w) => {
        if (!t.attacks) return null;
        const o = odds.weapons[w];
        const wpn = ctx.weapons[w];
        const isActive = active && 'w' in active && active.w === w;
        if (!shown(w, 'hit')) return null;
        return (
          <div key={w} className={`rounded-xl border p-3 transition ${isActive ? 'border-amber-400/60 bg-amber-500/5' : 'border-white/10 bg-white/[0.03]'}`}>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <div className="font-display text-lg font-bold uppercase tracking-wide">
                {wpn.name}
                {wpn.countInUnit > 1 && !wpn.name.includes('×') && <span className="ml-1 text-sm text-slate-400">×{wpn.countInUnit}</span>}
              </div>
              <div className="text-[11px] text-slate-400">
                A {dexpr(wpn.attacks)} · {wpn.skill === null ? 'auto' : `${wpn.type === 'MELEE' ? L('HA', 'WS') : L('HP', 'BS')} ${wpn.skill}+`} · {L('F', 'S')} {wpn.strength} ·{' '}
                {(() => {
                  const ap = wpn.ap - (ctx.mods.apBonus ?? 0) + (ctx.mods.apPenalty ?? 0);
                  return ap === wpn.ap ? `${L('FP', 'AP')} ${wpn.ap}` : <b className={ap < wpn.ap ? 'text-emerald-300' : 'text-red-300'}>{L('FP', 'AP')} {wpn.ap} → {ap}</b>;
                })()}{' '}
                · D {String(wpn.damage)}
              </div>
            </div>
            <StageRow label={L('🎯 Impactar', '🎯 Hit')} need={o.need.hit} dice={diceOf(r, { kind: 'hit', w })} enemy={enemy} animate={animate && isActive && active.kind === 'hit'} reShown={shown(w, 'hitRe')} reAnimate={animate && isActive && active.kind === 'hitRe'} reWhy={rerollWhy('hit', ctx.mods, diceOf(r, { kind: 'hit', w }))}>
              {wpn.skill === null
                ? `Torrent: ${t.hits} ${L('impactos automáticos', 'auto-hits')}`
                : L(`${t.hits} impactos de ${t.attacks} ataques (${pct(t.attacks ? Math.min(t.hits, t.attacks) / t.attacks : 0)})${t.critHits ? ` · ${t.critHits} seis` : ''}`, `${t.hits} hits from ${t.attacks} attacks (${pct(t.attacks ? Math.min(t.hits, t.attacks) / t.attacks : 0)})${t.critHits ? ` · ${t.critHits} sixes` : ''}`)}
              <span className="text-slate-500"> · {L('esperado', 'expected')} {f1(o.hits)}</span>
            </StageRow>
            {shown(w, 'wound') && (
              <StageRow label={L('🩸 Herir', '🩸 Wound')} need={o.need.wound} dice={diceOf(r, { kind: 'wound', w })} enemy={enemy} animate={animate && isActive && active.kind === 'wound'} reShown={shown(w, 'woundRe')} reAnimate={animate && isActive && active.kind === 'woundRe'} reWhy={rerollWhy('wound', ctx.mods, diceOf(r, { kind: 'wound', w }))}>
                {t.wounds} {L('heridas', 'wounds')}{t.critWounds ? ` (${t.critWounds} ${L('críticas', 'critical')})` : ''}
                {t.mortalPackets ? <span className="text-fuchsia-300"> · {t.mortalPackets} {L('mortales', 'mortals')}</span> : null}
                <span className="text-slate-500"> · {L('esperado', 'expected')} {f1(o.wounds)} · {pct(o.pWound)} {L('por impacto', 'per hit')}</span>
              </StageRow>
            )}
            {shown(w, 'save') && (
              <StageRow label={L('🛡 Salvar', '🛡 Save')} need={o.need.save} dice={diceOf(r, { kind: 'save', w })} enemy={enemy} animate={animate && isActive && active.kind === 'save'} reShown={shown(w, 'saveRe')} reAnimate={animate && isActive && active.kind === 'saveRe'} reWhy={rerollWhy('save', ctx.mods, diceOf(r, { kind: 'save', w }))} defender>
                {t.saved + t.unsaved === 0
                  ? L('Nada que salvar', 'Nothing to save')
                  : L(
                      `${t.saved} salvada${t.saved === 1 ? '' : 's'} · ${t.unsaved} fallada${t.unsaved === 1 ? '' : 's'} (el 1 siempre falla): ${t.unsaved === 1 ? 'pasa' : 'pasan'} al daño`,
                      `${t.saved} saved · ${t.unsaved} failed (1 always fails): ${t.unsaved} through to damage`,
                    )}
                <span className="text-slate-500"> · {L(`falla el ${pct(o.pUnsaved)}`, `${pct(o.pUnsaved)} fail`)}</span>
              </StageRow>
            )}
            {shown(w, 'dmg') && (
              <div className="mt-2 flex flex-wrap items-center gap-3 rounded-lg bg-black/40 px-3 py-2">
                <span className="text-lg font-bold text-orange-300">💥 {t.damage} {L('daño', 'damage')}</span>
                <span className="text-lg font-bold text-red-300">☠ {t.kills} {L(`baja${t.kills === 1 ? '' : 's'}`, `kill${t.kills === 1 ? '' : 's'}`)}</span>
                {t.mortalDamage > 0 && <span className="font-bold text-fuchsia-300">⚡ {t.mortalDamage} {L('HM', 'MW')}</span>}
                {t.rawDamage > 0 && t.damage === 0 && t.mortalDamage === 0 ? (
                  <span className="rounded bg-slate-700/60 px-2 py-0.5 text-sm font-bold text-slate-200">
                    {L(`✝ El blanco ya había caído con las armas anteriores: estas ${t.unsaved} herida${t.unsaved === 1 ? '' : 's'} no ${t.unsaved === 1 ? 'tiene' : 'tienen'} a quién dañar`, `✝ Target already destroyed by earlier weapons: these ${t.unsaved} wound${t.unsaved === 1 ? '' : 's'} have no target left`)}
                  </span>
                ) : (
                  t.rawDamage > t.damage && (
                    <span className="text-xs text-slate-400">
                      ({t.rawDamage - t.damage} {L('de daño perdido: el sobrante de una miniatura no pasa a la siguiente, o el blanco ya había caído', 'excess damage lost: leftover damage does not spill over, or target already fell')})
                    </span>
                  )
                )}
                <span className="text-xs text-slate-500">
                  {L('esperado', 'expected')} {f1(o.damage)} {L('daño', 'dmg')} · {o.kills.toFixed(2)} {L('bajas', 'kills')}
                </span>
                <Luck actual={t.damage} expected={o.damage} enemy={enemy} />
              </div>
            )}
          </div>
        );
      })}
      {final && <AttackSummary r={r} ctx={ctx} odds={odds} enemy={enemy} tally={tally} />}
      {final && <TeachBox g={g} r={r} ctx={ctx} odds={odds} enemy={enemy} nameOf={nameOf} />}
    </>
  );
}

function StageRow({ label, need, dice, enemy, animate, defender, reShown, reAnimate, reWhy, children }: { label: string; need: string; dice: Die[]; enemy: boolean; animate: boolean; defender?: boolean; reShown?: boolean; reAnimate?: boolean; reWhy?: string; children: React.ReactNode }) {
  const again = dice.filter((d) => d.first !== undefined);
  return (
    <div className="mb-2">
      <div className="mb-1 flex flex-wrap items-baseline gap-2 text-sm">
        <span className="font-bold uppercase text-slate-200">{label}</span>
        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs">{need}</span>
        {defender && <span className="text-[11px] text-slate-500">{L('(tira el defensor)', '(defender rolls)')}</span>}
        <span className="text-slate-300">{children}</span>
      </div>
      {dice.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {dice.map((d, i) => (
            <DieFace key={i} d={firstFace(d)} enemy={enemy} i={i} n={dice.length} animate={animate} struck={reShown && d.first !== undefined} />
          ))}
        </div>
      )}
      {reShown && again.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1 rounded-md border border-amber-400/30 bg-amber-500/[0.06] px-2 py-1">
          <span className="mr-1 text-xs font-bold uppercase tracking-wide text-amber-300">
            ↻ {L('Repetición', 'Re-roll')} · {again.length} {L(again.length === 1 ? 'dado' : 'dados', again.length === 1 ? 'die' : 'dice')}
            {reWhy ? <span className="ml-1 font-normal normal-case text-amber-200/80">({reWhy})</span> : null}
          </span>
          {again.map((d, i) => (
            <DieFace key={i} d={d} enemy={enemy} i={i} n={again.length} animate={!!reAnimate} />
          ))}
        </div>
      )}
    </div>
  );
}

function AttackSummary({ r, ctx, odds, enemy, tally }: { r: RollResult; ctx: Extract<RollCtx, { kind: 'attack' }>; odds: AttackOdds; enemy: boolean; tally: WeaponTally[] }) {
  const attacks = tally.reduce((s, t) => s + t.attacks, 0);
  const hits = tally.reduce((s, t) => s + t.hits, 0);
  const wounds = tally.reduce((s, t) => s + t.wounds, 0);
  const hm = tally.reduce((s, t) => s + t.mortalDamage, 0);
  const lost = tally.reduce((s, t) => s + t.rawDamage, 0) - r.damage;
  const below = odds.damageDist.slice(0, r.damage).reduce((a, b) => a + b, 0);
  const eq = odds.damageDist[r.damage] ?? 0;
  const percentile = below + eq / 2;
  const maxP = Math.max(...odds.killDist, 0.0001);
  return (
    <div className="tb-card rounded-2xl border border-amber-400/40 bg-gradient-to-b from-amber-500/10 to-transparent p-4 text-center">
      <div className="text-xs font-bold uppercase tracking-[0.3em] text-amber-300">{L('Resultado', 'Result')}</div>
      <div className="mt-1 flex flex-wrap items-end justify-center gap-6">
        <div>
          <div className="font-display text-6xl font-bold text-red-400">{r.modelsKilled}</div>
          <div className="text-xs uppercase text-slate-400">{L(`baja${r.modelsKilled === 1 ? '' : 's'} de`, `kill${r.modelsKilled === 1 ? '' : 's'} of`)} {odds.maxKills}</div>
        </div>
        <div>
          <div className="font-display text-6xl font-bold text-orange-300">{r.damage}</div>
          <div className="text-xs uppercase text-slate-400">{L('daño', 'damage')}</div>
        </div>
        {hm > 0 && (
          <div>
            <div className="font-display text-6xl font-bold text-fuchsia-300">{hm}</div>
            <div className="text-xs uppercase text-slate-400">{L('heridas mortales', 'mortal wounds')}</div>
          </div>
        )}
      </div>
      <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-slate-300">
        <span>
          🎯 {hits}/{attacks} {L('impactos', 'hits')} ({attacks ? pct(Math.min(1, hits / attacks)) : '—'})
        </span>
        <span>🩸 {wounds} {L('heridas', 'wounds')}</span>
        {lost > 0 && <span>♻ {lost} {L('daño perdido', 'lost dmg')}</span>}
        <span>
          {L('esperado', 'expected')} {f1(odds.damage)} {L('daño', 'dmg')} · {odds.kills.toFixed(2)} {L('bajas', 'kills')}
        </span>
      </div>
      <div className="mt-2">
        <Luck actual={r.damage} expected={odds.damage} enemy={enemy} />
        <span className="ml-2 text-xs text-slate-400">
          {L(`${enemy ? 'Su' : 'Tu'} tirada supera al ${pct(percentile)} de las posibles`, `${enemy ? 'Their' : 'Your'} roll beats ${pct(percentile)} of outcomes`)}
        </span>
      </div>
      <div className="mx-auto mt-3 max-w-xl">
        <div className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">{L('Probabilidad de cada número de bajas', 'Kill probability distribution')}</div>
        <div className="flex h-24 items-end gap-1">
          {odds.killDist.map((p, k) => (
            <div key={k} className="flex flex-1 flex-col items-center justify-end">
              <div className="text-[9px] text-slate-400">{p >= 0.01 ? pct(p) : ''}</div>
              <div className={`w-full rounded-t ${k === r.modelsKilled ? 'bg-amber-400' : 'bg-slate-600'}`} style={{ height: `${(p / maxP) * 64}px`, minHeight: p > 0 ? 2 : 0 }} />
              <div className={`text-[10px] ${k === r.modelsKilled ? 'font-bold text-amber-300' : 'text-slate-500'}`}>{k}</div>
            </div>
          ))}
        </div>
        <div className="mt-1 text-xs text-slate-400">
          {L('Aniquilar el perfil', 'Wipe unit')}: {pct(odds.pWipe)} · {L('Hacer algún daño', 'Deal any damage')}: {pct(odds.pAnyDamage)}
          {ctx.target.models > 0 && ` · ${L('objetivo', 'target')}: ${ctx.target.models} × ${ctx.target.woundsPerModel}${L('H', 'W')}`}
        </div>
      </div>
    </div>
  );
}

function ChargeView({ r, ctx, revealed, final, animate, enemy, nameOf }: { r: RollResult; ctx: Extract<RollCtx, { kind: 'charge' }>; revealed: boolean; final: boolean; animate: boolean; enemy: boolean; nameOf: (id: string) => string }) {
  const dice = r.rows[0]?.dice ?? [];
  const max = ctx.dice * 6 + ctx.bonus;
  const again = dice.some((d) => d.first !== undefined);
  // con repetición: primero la tirada fallida, luego la nueva (y solo entonces el resultado)
  const total = again && !final ? dice.reduce((x, d) => x + (d.first ?? d.value), 0) + ctx.bonus : (r.total ?? 0);
  revealed = revealed && (final || again);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <div className="text-sm text-slate-400">
        <b className="text-slate-200">{nameOf(ctx.attacker)}</b> {L('carga contra', 'charges')} <b className="text-slate-200">{nameOf(ctx.defender)}</b> · {L('está a', 'at')} {ctx.distance.toFixed(1)}"
      </div>
      <div className="flex gap-3">
        {dice.map((d, i) => (
          <DieFace key={i} d={revealed ? (again ? firstFace(d) : d) : { ...d, value: 0, ok: false }} enemy={enemy} i={i} n={dice.length} big animate={revealed && animate && !(again && final)} struck={again && final} />
        ))}
      </div>
      {again && final && (
        <div className="flex items-center gap-3">
          <span className="text-sm font-bold uppercase text-amber-300">↻ {L('Repetición', 'Re-roll')}{dice.some((d) => d.rerolled) ? ' · Command Re-roll' : ''}</span>
          {dice.map((d, i) => (
            <DieFace key={i} d={d} enemy={enemy} i={i} n={dice.length} big animate={animate} />
          ))}
        </div>
      )}
      <div className="w-full max-w-lg">
        <div className="relative h-5 overflow-hidden rounded-full bg-white/10">
          <div className={`h-full rounded-full transition-all duration-700 ${(again && !final ? false : r.success) ? 'bg-emerald-500' : 'bg-red-600'}`} style={{ width: revealed ? `${(Math.min(total, max) / max) * 100}%` : '0%' }} />
          <div className="absolute inset-y-0 w-0.5 bg-amber-300" style={{ left: `${(ctx.needed / max) * 100}%` }} title={L('lo que necesita', 'distance needed')} />
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-slate-400">
          <span>0"</span>
          <span className="text-amber-300">{L('necesita', 'needs')} {ctx.needed}"</span>
          <span>{max}"</span>
        </div>
      </div>
      {revealed && again && !final && <div className="font-display text-3xl font-bold text-slate-300">{total}" · {L('no llega… ¡repite!', 'short… re-roll!')}</div>}
      {revealed && final && (
        <div className="tb-card">
          <div className={`font-display text-5xl font-bold ${r.success !== enemy ? 'text-emerald-400' : 'text-red-400'}`}>
            {total}" · {r.success ? L('¡LLEGA!', 'CHARGE MADE!') : L('SE QUEDA CORTA', 'FAILED CHARGE')}
          </div>
          <div className="mt-1 text-sm text-slate-300">
            {ctx.dice}D6{ctx.bonus ? ` + ${ctx.bonus}` : ''} · {L('probabilidad antes de tirar', 'odds before rolling')}: <b>{pct(ctx.p)}</b>
            {ctx.why.length ? ` · ${ctx.why.join(', ')}` : ''}
          </div>
        </div>
      )}
    </div>
  );
}

function GenericView({ r, revealed, final, animate, enemy }: { r: RollResult; revealed: boolean; final: boolean; animate: boolean; enemy: boolean }) {
  const anyAgain = r.rows.some((row) => row.dice.some((d) => d.first !== undefined));
  revealed = revealed && (final || anyAgain);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      {r.rows.map((row) => {
        const again = row.dice.some((d) => d.first !== undefined);
        return (
          <div key={row.label}>
            <div className="text-sm font-bold uppercase text-slate-200">{row.label}</div>
            {(!anyAgain || final) && <div className="mb-2 text-xs text-slate-400">{row.hint}</div>}
            <div className="flex flex-wrap justify-center gap-2">
              {row.dice.map((d, i) => (
                <DieFace key={i} d={revealed ? (again ? firstFace(d) : d) : { ...d, value: 0, ok: false }} enemy={enemy} i={i} n={row.dice.length} big animate={revealed && animate && !(again && final)} struck={final && d.first !== undefined} />
              ))}
            </div>
            {again && final && (
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                <span className="text-sm font-bold uppercase text-amber-300">↻ {L('Repetición', 'Re-roll')}</span>
                {row.dice.filter((d) => d.first !== undefined).map((d, i, a) => (
                  <DieFace key={i} d={d} enemy={enemy} i={i} n={a.length} big animate={animate} />
                ))}
              </div>
            )}
          </div>
        );
      })}
      {revealed && final && <div className="tb-card font-display text-3xl font-bold text-amber-200">{r.headline}</div>}
    </div>
  );
}

function UnitCard({ g, id, nameOf, role, ctx, r }: { g: Game; id: string; nameOf: (id: string) => string; role: 'attacker' | 'defender'; ctx?: RollCtx; r?: RollResult }) {
  const u = g.units[id];
  if (!u) return null;
  const s = statsOf(u);
  const mine = u.side === 'P';
  const art = mine ? artOf(id) : undefined;
  const kw = keywordsOf(id);
  const attack = ctx?.kind === 'attack' ? ctx : null;
  const weapons = role === 'attacker' && attack ? attack.weapons.map((w, i) => ({ w, owner: attack.owners[i] })) : [];
  return (
    <div className={`flex flex-col gap-2 rounded-xl border bg-black/50 p-3 backdrop-blur-sm ${mine ? 'border-red-500/40' : 'border-sky-500/40'}`}>
      <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-slate-500">{role === 'attacker' ? L('Atacante', 'Attacker') : L('Defensor', 'Defender')}</div>
      {art ? (
        <img src={art} alt="" className="h-36 w-full rounded-lg object-cover" />
      ) : (
        <div className="flex h-24 items-center justify-center rounded-lg bg-gradient-to-br from-sky-900/60 to-slate-900 font-display text-3xl font-bold text-sky-200/80">
          {u.name
            .split(/\s+/)
            .map((x) => x[0])
            .join('')
            .slice(0, 3)}
        </div>
      )}
      <div>
        <div className={`font-display text-lg font-bold leading-tight ${mine ? 'text-red-200' : 'text-sky-200'}`}>{nameOf(id)}</div>
        <div className="text-[11px] text-slate-400">
          {u.name} · {u.alive}/{u.max} {L('miniaturas', 'models')}{u.leaderAlive ? L(' · con líder', ' · with leader') : ''}
        </div>
      </div>
      <div className="grid grid-cols-6 gap-1 text-center">
        {(
          [
            ['M', `${s.movement}"`],
            [L('R', 'T'), s.toughness],
            ['Sv', `${s.save}+`],
            [L('H', 'W'), s.woundsPerModel],
            [L('L', 'Ld'), `${s.leadership}+`],
            ['OC', s.oc],
          ] as [string, string | number][]
        ).map(([k, v]) => (
          <div key={k} className="rounded bg-white/5 py-1">
            <div className="text-[9px] text-slate-500">{k}</div>
            <div className="text-sm font-bold">{v}</div>
          </div>
        ))}
      </div>
      {(s.invuln || s.fnp) && (
        <div className="text-[11px] text-slate-300">
          {s.invuln ? `🛡 Invulnerable ${s.invuln}+ ` : ''}
          {s.fnp ? `· ${L('No Hay Dolor', 'Feel No Pain')} ${s.fnp}+` : ''}
        </div>
      )}
      <div className="flex flex-wrap gap-1">
        {kw.map((k) => (
          <span key={k} className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] uppercase text-slate-400">
            {k.replace('_', ' ')}
          </span>
        ))}
      </div>

      {weapons.length > 0 && (
        <div className="mt-1">
          <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{L('Armas en esta tirada', 'Weapons in this roll')}</div>
          {weapons.map(({ w, owner }, i) => (
            <div key={i} className="mb-1.5 rounded-lg bg-white/[0.04] p-2">
              <div className="text-sm font-bold">
                {w.name}
                {w.countInUnit > 1 && !w.name.includes('×') && <span className="text-slate-400"> ×{w.countInUnit}</span>}
              </div>
              <div className="text-[10px] text-slate-500">{L('empuña', 'wielded by')}: {owner === id ? nameOf(id) : nameOf(owner)}</div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-300">
                {w.type === 'RANGED' ? `${w.rangeInches}" · ` : ''}A {String(w.attacks)} · {w.skill === null ? 'auto' : `${w.skill}+`} · {L('F', 'S')}{w.strength} · {L('FP', 'AP')}{w.ap} · D{String(w.damage)}
              </div>
              {w.abilities.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {w.abilities.map((a) => {
                    const info = abilityInfo(a);
                    return (
                      <span key={a} title={info?.[1]} className="cursor-help rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-200">
                        {info?.[0] ?? a}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {role === 'attacker' && attack && attack.notes.length > 0 && (
        <div className="mt-1">
          <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{L('Bonos y sinergias activos', 'Active bonuses & synergies')}</div>
          {attack.notes.map((n) => (
            <div key={n} className="mb-1 rounded bg-purple-500/10 px-2 py-1 text-[11px] text-purple-200">
              ✦ {n}
            </div>
          ))}
        </div>
      )}

      {role === 'defender' && attack && (
        <div className="mt-1">
          <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{L('Defensa', 'Defence')}</div>
          <div className="text-[11px] text-slate-300">
            {L('Perfil', 'Profile')}: {attack.target.models} × {attack.target.woundsPerModel}{L('H', 'W')} · {L('R', 'T')}{attack.target.toughness} · Sv {attack.target.save}+
            {attack.target.invuln ? ` · inv ${attack.target.invuln}+` : ''}
          </div>
          {attack.mods.cover && <div className="text-[11px] text-emerald-300">🧱 {L('En cobertura: +1 a la salvación', 'In cover: +1 to saving throw')}</div>}
          <ObjectiveLine g={g} attack={attack} id={id} />
          {attack.mods.apPenalty ? <div className="text-[11px] text-emerald-300">🛡 {L('FP del atacante empeorado en 1', "Attacker's AP worsened by 1")}</div> : null}
          <ModelPips target={attack.target} r={r} />
        </div>
      )}
    </div>
  );
}

function ModelPips({ target, r }: { target: Extract<RollCtx, { kind: 'attack' }>['target']; r?: RollResult }) {
  const n = Math.min(target.models, 30);
  const killed = r ? r.modelsKilled : 0;
  const W = target.woundsPerModel;
  const startCur = target.currentWounds ?? W;
  const left = r?.woundsLeftOnModel ?? startCur;
  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-1">
        {Array.from({ length: n }, (_, i) => {
          const dead = i < killed;
          const current = i === killed && i < n;
          const cur = current ? (r ? left : startCur) : W;
          return (
            <div
              key={i}
              title={dead ? L('baja', 'killed') : `${cur}/${W} ${L('heridas', 'wounds')}`}
              className={`relative flex h-7 w-7 items-center justify-center rounded-full border text-[11px] transition ${dead ? 'tb-die border-red-500 bg-red-900/70' : 'border-slate-500 bg-slate-800'}`}
            >
              {dead ? '☠' : W > 1 ? cur : ''}
              {!dead && W > 1 && cur < W && <div className="absolute -bottom-1 left-0 h-1 rounded bg-orange-400" style={{ width: `${(cur / W) * 100}%` }} />}
            </div>
          );
        })}
      </div>
      {r && (
        <div className="mt-1 text-[11px] text-slate-400">
          {killed ? L(`☠ ${killed} baja${killed > 1 ? 's' : ''} en esta tirada`, `☠ ${killed} kill${killed > 1 ? 's' : ''} in this roll`) : L('Sin bajas', 'No kills')}
        </div>
      )}
    </div>
  );
}

/** ¿Está el objetivo en alcance de un marcador? (Asalto a Objetivos: +1 FP para tus ataques) */
function ObjectiveLine({ g, attack, id }: { g: Game; attack: Extract<RollCtx, { kind: 'attack' }>; id: string }) {
  if (g.units[attack.attacker]?.side !== 'P') return null;
  if (attack.mods.apBonus) return <div className="text-[11px] font-bold text-emerald-300">📍 {L('En alcance de un objetivo: tus ataques ganan +1 FP (Asalto a Objetivos)', 'Within objective range: your attacks gain +1 AP (Objectives Assault)')}</div>;
  const ms = squadModels(g, id);
  const d = Math.min(...g.objs.map((o) => Math.min(...ms.map((m) => Math.hypot(m.x - o.x, m.y - o.y) - m.r)) - o.radiusInches));
  return <div className="text-[11px] text-slate-400">📍 {L(`Fuera del alcance de objetivos (el más cercano a ${Math.max(0, d).toFixed(1)}"): sin el +1 FP de Asalto a Objetivos`, `Outside objective range (nearest ${Math.max(0, d).toFixed(1)}" away): no +1 AP from Objectives Assault`)}</div>;
}


// ───────────── V4 · Sala pedagógica: la fórmula, la lección y «¿y si…?» ─────────────

const woundRule = (s: number, t: number) =>
  s >= 2 * t
    ? L('F ≥ 2×R', 'S ≥ 2×T')
    : s > t
      ? L('F mayor que R', 'S > T')
      : s === t
        ? L('F igual a R', 'S = T')
        : s * 2 <= t
          ? L('F ≤ R/2', 'S ≤ T/2')
          : L('F menor que R', 'S < T');

function TeachBox({ g, r, ctx, odds, enemy, nameOf }: { g: Game; r: RollResult; ctx: Extract<RollCtx, { kind: 'attack' }>; odds: AttackOdds; enemy: boolean; nameOf: (id: string) => string }) {
  const [whatIf, setWhatIf] = useState(false);
  const t = ctx.target;
  const rows = odds.weapons.map((o, i) => {
    const w = ctx.weapons[i];
    const ap = w.ap - (ctx.mods.apBonus ?? 0) + (ctx.mods.apPenalty ?? 0);
    return { w, o, ap };
  });
  // cuello de botella: la fase con menos probabilidad, ponderada por los ataques de cada arma
  const tot = rows.reduce((s, x) => s + x.o.attacks, 0) || 1;
  const avg = (k: 'pHit' | 'pWound' | 'pUnsaved') => rows.reduce((s, x) => s + x.o[k] * x.o.attacks, 0) / tot;
  const stages = [
    { k: L('impactar', 'hitting'), p: avg('pHit'), fix: L('más disparos, repeticiones o +1 a impactar (Heavy quieto, Pactos con Sustained)', 'more shots, re-rolls, or +1 to hit (Heavy stationary, Pacts with Sustained)') },
    { k: L('herir', 'wounding'), p: avg('pWound'), fix: L('armas de más Fuerza, Lance al cargar, Anti- o Lethal Hits (que hieren solos)', 'higher Strength weapons, Lance on charge, Anti-, or Lethal Hits (auto-wound)') },
    { k: L('pasar la salvación', 'failing their saves'), p: avg('pUnsaved'), fix: L('más FP (Asalto a Objetivos, Devastating Wounds) o ir a por un blanco con peor salvación', 'better AP (Objectives Assault, Devastating Wounds) or targeting a worse save') },
  ];
  const neck = [...stages].sort((a, b) => a.p - b.p)[0];
  const ratio = odds.damage > 0 ? r.damage / odds.damage : 1;
  const luck =
    ratio > 1.35
      ? L('Ha salido por ENCIMA de la media: no planifiques contando con repetirlo.', 'Rolled ABOVE average: do not plan on repeating this luck.')
      : ratio < 0.65
        ? L('Ha salido por DEBAJO de la media: una buena decisión puede salir mal con los dados; juzga la jugada por lo esperado, no por el resultado.', 'Rolled BELOW average: a good play can still whiff on dice; judge the play by expected value, not luck.')
        : L('Ha salido lo esperado: así es como se planifica, con la media.', 'Right on average: this is how you plan, by expected numbers.');
  // ¿y si…? (exacto, sin dados): cada arma por separado y, si eres tú, con los Pactos Oscuros
  const options = useMemo(() => {
    if (!whatIf) return [];
    const out: { label: string; dmg: number; kills: number; wipe: number; now?: boolean }[] = [];
    const run = (label: string, o: AttackOpts, now?: boolean) => {
      try {
        const plan = planAttack(g, ctx.attacker, ctx.defender, ctx.type, o);
        if (!plan.weapons.length) return;
        const od = attackOdds(plan.weapons, t, plan.mods);
        out.push({ label, dmg: od.damage, kills: od.kills, wipe: od.pWipe, now });
      } catch {
        /* sin datos */
      }
    };
    out.push({ label: L('Lo que has hecho', 'What you did'), dmg: odds.damage, kills: odds.kills, wipe: odds.pWipe, now: true });
    const all = members(g, ctx.attacker).flatMap((m) => weaponsOf(m, ctx.type, { all: true }));
    const ids = [...new Set(all.map((w) => w.id))];
    if (ids.length > 1) for (const id of ids) run(`${L('Solo', 'Only')} ${all.find((w) => w.id === id)!.name}`, { only: [id], allWeapons: true });
    if (g.units[ctx.attacker]?.side === 'P') {
      run(L('Con Pacto: Lethal Hits', 'With Pact: Lethal Hits'), { pact: 'LETHAL' });
      run(L('Con Pacto: Sustained Hits', 'With Pact: Sustained Hits'), { pact: 'SUSTAINED' });
      run(L('Con Precision (al líder)', 'With Precision (to leader)'), { precision: true });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [whatIf]);
  const best = options.length ? Math.max(...options.map((o) => o.kills)) : 0;
  return (
    <div className="rounded-2xl border border-sky-400/30 bg-sky-500/5 p-3 text-sm">
      <div className="mb-1 text-xs font-bold uppercase tracking-[0.25em] text-sky-300">📐 {L('Cómo se calcula', 'How it is calculated')}</div>
      <ul className="space-y-1 text-[13px] text-slate-200">
        {rows.map(({ w, o, ap }, i) => (
          <li key={i}>
            <b>{w.name}</b>:{' '}
            {w.skill === null
              ? L('Torrent: impacta solo', 'Torrent: auto-hits')
              : `${w.type === 'MELEE' ? L('HA', 'WS') : L('HP', 'BS')} ${w.skill}+ → ${L('impacta a', 'hits on')} ${o.need.hit} (${pct(o.pHit)})`}{' '}
            · {L('F', 'S')}{w.strength} {L('contra', 'vs')} {L('R', 'T')}{t.toughness} ({woundRule(w.strength, t.toughness)}) → {L('hiere a', 'wounds on')} {o.need.wound} ({pct(o.pWound)}) · Sv {t.save}+{t.invuln ? `/${t.invuln}++` : ''} {L('con FP', 'with AP')} {ap} → {L('salva a', 'saves on')} {o.need.save} ({L('falla el', 'fails')} {pct(o.pUnsaved)}) · D {String(w.damage)} {L('contra', 'vs')} {t.woundsPerModel}{L('H por miniatura', 'W per model')}
          </li>
        ))}
      </ul>
      {ctx.notes.length > 0 && <div className="mt-1 text-[12px] text-amber-200">{L('Bonos aplicados', 'Active modifiers')}: {ctx.notes.join(' · ')}</div>}
      <div className="mt-2 rounded-lg bg-black/30 px-3 py-2 text-[13px] text-slate-200">
        <b className="text-sky-200">{L('Qué aprendes', 'Key takeaway')}:</b> {luck} {L('El cuello de botella fue', 'The bottleneck was')} <b>{neck.k}</b> ({pct(neck.p)} {L('de media', 'average')})
        {enemy ? '.' : `: ${L('para mejorarlo', 'to improve it')}, ${neck.fix}.`}
      </div>
      <button onClick={() => setWhatIf((v) => !v)} className="mt-2 rounded-lg bg-sky-700 px-3 py-1 text-xs font-bold hover:bg-sky-600">
        {whatIf ? L('Ocultar «¿y si…?»', 'Hide "What if...?"') : L('🔮 ¿Y si…? (otra arma, un Pacto o Precision)', '🔮 What if...? (other weapon, Pact, or Precision)')}
      </button>
      {whatIf && (
        <table className="mt-2 w-full text-[12px]">
          <thead className="text-[10px] uppercase text-slate-500">
            <tr>
              <th className="text-left">{L('Opción contra', 'Option vs')} {nameOf(ctx.defender)}</th>
              <th className="text-right">{L('daño esp.', 'exp. dmg')}</th>
              <th className="text-right">{L('bajas esp.', 'exp. kills')}</th>
              <th className="text-right">{L('aniquilar', 'wipe %')}</th>
            </tr>
          </thead>
          <tbody>
            {options.map((o) => (
              <tr key={o.label} className={`border-t border-white/5 ${o.kills === best ? 'text-emerald-300' : 'text-slate-300'}`}>
                <td className="py-0.5">
                  {o.label}
                  {o.now ? ' ◀' : ''}
                  {o.kills === best ? ' ★' : ''}
                </td>
                <td className="text-right">{f1(o.dmg)}</td>
                <td className="text-right">{o.kills.toFixed(2)}</td>
                <td className="text-right">{pct(o.wipe)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {whatIf && (
        <div className="mt-1 text-[10px] text-slate-500">
          {L('Cifras exactas del motor contra el perfil que tenía antes de esta tirada (sin tirar dados). Los Pactos arriesgan D3 mortales si fallas el test de Liderazgo.', 'Exact engine math against the target profile before this roll (no dice rolled). Dark Pacts risk D3 mortal wounds if you fail Leadership.')}
        </div>
      )}
    </div>
  );
}
