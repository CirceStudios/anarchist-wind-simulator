import { useCallback, useEffect, useMemo, useState } from 'react';
import { isTyping } from '../utils/typing';
import { ANARCHIST_WIND_UNITS, RENEGADE_STRATAGEMS } from '../data/anarchistWindArmy';
import { L, useLang } from '../i18n';
import * as sfx from '../play/sfx';
import { playDiceRollFx } from '../utils/soundFx';
import { DiceRow, resolveRoll, RollResult, RollSpec } from './dice';
import {
  BOARD_UNITS,
  Card,
  CHAPTERS,
  initialPlacements,
  Placement,
  Pos,
  SCENES,
  TUTORIAL_OBJECTIVES,
} from './scenes';
import TutorialBoard, { RESERVE_POS, unitRadius } from './TutorialBoard';

const PHASE_LABEL: Record<string, string> = {
  get MOVEMENT() { return L('Movimiento', 'Movement'); },
  get SHOOTING() { return L('Disparo', 'Shooting'); },
  get CHARGE() { return L('Carga', 'Charge'); },
  get FIGHT() { return L('Combate', 'Fight'); },
  get ENEMY_TURN() { return L('Turno rival', 'Enemy turn'); },
  get ANY() { return L('Cualquier fase', 'Any phase'); },
};

const PHASE_ORDER = ['MOVEMENT', 'SHOOTING', 'CHARGE', 'FIGHT', 'ENEMY_TURN', 'ANY'];

const cheatsheet = (): { phase: string; todo: string; strats: string[] }[] => [
  {
    phase: L('Antes de empezar', 'Before battle'),
    todo: L('Terminators y Obliterators a la Reserva. Despliega tras las ruinas.', 'Put Terminators and Obliterators in Reserves. Deploy behind ruins.'),
    strats: [],
  },
  {
    phase: L('Mando', 'Command'),
    todo: L('Ganas 1 PM (también en el turno del rival).', 'Gain 1 CP (on both your turn and your opponent’s turn).'),
    strats: [],
  },
  {
    phase: L('Movimiento', 'Movement'),
    todo: L(
      'Lord Discordant hacia los vehículos. Possessed avanzan. Legionaries a los objetivos. Deep Strike desde el turno 2 (a más de 9").',
      'Lord Discordant toward vehicles. Possessed advance. Legionaries onto objectives. Deep Strike from round 2 (>9" away).',
    ),
    strats: ['Warpcharged Engines', L('Rapid Ingress (en el turno rival)', 'Rapid Ingress (enemy turn)')],
  },
  {
    phase: L('Disparo', 'Shooting'),
    todo: L(
      'Corrupt Machine Spirits y Spirit Thief contra vehículos. Havocs a tanques y élite. Todo dispara aunque haya avanzado.',
      'Corrupt Machine Spirits & Spirit Thief vs vehicles. Havocs into tanks & elites. Everything shoots even after advancing.',
    ),
    strats: ['Grenades', 'Command Re-roll'],
  },
  {
    phase: L('Carga', 'Charge'),
    todo: L('Carga a quien pise un objetivo: tendrás +1 FP en el combate.', 'Charge enemies standing on objectives for +1 AP in melee.'),
    strats: ["Reavers' Haste", 'Command Re-roll'],
  },
  {
    phase: L('Combate', 'Fight'),
    todo: L(
      'Pacto Oscuro antes de pegar. Precision para cazar personajes. Retírate tras pegar.',
      'Dark Pact before fighting. Precision to snipe characters. Fall back after fighting.',
    ),
    strats: ['Scour and Seize', 'Epic Challenge', 'Opportunistic Raiders'],
  },
  {
    phase: L('Turno rival', 'Enemy turn'),
    todo: L(
      'Protege a la unidad que reciba disparos. Interrumpe su combate si te cargan.',
      'Shield whichever unit gets targeted. Interrupt their fight if they charge you.',
    ),
    strats: ['Unfailingly Obdurate', 'Counter-Offensive (2 CP)'],
  },
];

interface Props {
  onExit: () => void;
  onPlay?: () => void;
}

export default function TutorialMode({ onExit, onPlay }: Props) {
  useLang();
  const [idx, setIdx] = useState(() => {
    const n = Number(new URLSearchParams(window.location.search).get('escena'));
    return Number.isFinite(n) && n >= 1 && n <= SCENES.length ? n - 1 : 0;
  });
  const [results, setResults] = useState<Record<number, RollResult>>({});
  const [typed, setTyped] = useState(0);
  const [auto, setAuto] = useState(false);
  const [sound, setSound] = useState(true);
  const [music, setMusic] = useState(sfx.isMusicOn());

  const scene = SCENES[idx];
  const result = results[idx];

  // Estado del tablero acumulado hasta la escena actual (así se puede ir hacia atrás).
  const placements = useMemo(() => {
    const p: Record<string, Placement> = initialPlacements();
    for (let i = 0; i <= idx; i++) {
      const patch = SCENES[i].place;
      if (!patch) continue;
      for (const [id, change] of Object.entries(patch)) p[id] = { ...p[id], ...change };
    }
    return p;
  }, [idx]);

  const alive = useMemo(() => {
    const a: Record<string, number> = Object.fromEntries(BOARD_UNITS.map((u) => [u.id, u.models]));
    for (let i = 0; i <= idx; i++) {
      const r = results[i];
      const t = SCENES[i].roll?.targetId;
      if (r && t) a[t] = Math.max(0, a[t] - r.modelsKilled);
    }
    return a;
  }, [idx, results]);

  const cp = useMemo(() => {
    let total = 0;
    for (let i = 0; i <= idx; i++) {
      total += SCENES[i].cp ?? 0;
      if (results[i]?.rerolledByCommand) total -= 1;
    }
    return total;
  }, [idx, results]);

  const fullText = useMemo(
    () => (result && scene.after ? `${scene.say}\n\n${scene.after(result)}` : scene.say),
    [scene, result]
  );
  const typingDone = typed >= fullText.length;
  const mood = result && scene.afterMood ? scene.afterMood(result) : scene.mood ?? 'feliz';

  useEffect(() => setTyped(0), [idx]);

  useEffect(() => {
    if (typingDone) return;
    const t = setTimeout(() => setTyped((n) => Math.min(fullText.length, n + 2)), 22);
    return () => clearTimeout(t);
  }, [typed, typingDone, fullText]);

  const guidePos: Pos = useMemo(() => {
    const ref = scene.guide ?? scene.focus?.[0];
    if (!ref) return { x: 30, y: 22 };
    if (typeof ref !== 'string') return ref;
    const obj = TUTORIAL_OBJECTIVES.find((o) => o.id === ref);
    if (obj) return { x: obj.x, y: obj.y };
    const p = placements[ref];
    if (!p || p.reserve) return RESERVE_POS;
    return { x: p.x, y: p.y };
  }, [scene, placements]);

  const guideRef = scene.guide ?? scene.focus?.[0];
  const guideUnit = typeof guideRef === 'string' ? BOARD_UNITS.find((u) => u.id === guideRef) : undefined;
  const guideRadius = guideUnit && !placements[guideUnit.id]?.reserve ? unitRadius(guideUnit) : 0;
  // Junto a tus unidades se pone del lado de tu zona; junto a las enemigas, del lado rival.
  let guideSide: 'left' | 'right' = guideUnit?.side === 'FRIENDLY' ? 'left' : 'right';
  if (guideSide === 'left' && guidePos.x - guideRadius - 4 < 4) guideSide = 'right';
  if (guideSide === 'right' && guidePos.x + guideRadius + 4 > 56) guideSide = 'left';

  const doRoll = useCallback(() => {
    if (!scene.roll || results[idx]) return;
    let spec: RollSpec = scene.roll.spec;
    const t = scene.roll.targetId;
    if (t && 'target' in spec) spec = { ...spec, target: { ...spec.target, models: Math.max(1, alive[t]) } };
    playDiceRollFx(sound);
    setResults((r) => ({ ...r, [idx]: resolveRoll(spec) }));
  }, [scene, results, idx, alive, sound]);

  const needsRoll = !!scene.roll && !result;

  const next = useCallback(() => {
    if (!typingDone) {
      setTyped(fullText.length);
      return;
    }
    if (needsRoll) {
      doRoll();
      return;
    }
    if (idx < SCENES.length - 1) setIdx(idx + 1);
    else setAuto(false);
  }, [typingDone, fullText, needsRoll, doRoll, idx]);

  const back = useCallback(() => setIdx((i) => Math.max(0, i - 1)), []);

  // Modo automático: avanza solo, como una película.
  useEffect(() => {
    if (!auto || !typingDone) return;
    if (idx === SCENES.length - 1 && !needsRoll) {
      setAuto(false);
      return;
    }
    const wait = needsRoll ? 900 : 2600 + (result ? 1800 : 0);
    const t = setTimeout(next, wait);
    return () => clearTimeout(t);
  }, [auto, typingDone, needsRoll, next, result, idx]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        back();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, back]);

  // Música: los navegadores no dejan sonar nada hasta el primer clic o tecla.
  useEffect(() => {
    sfx.startMusic();
    const go = () => sfx.startMusic();
    window.addEventListener('pointerdown', go, { once: true });
    window.addEventListener('keydown', go, { once: true });
    return () => {
      window.removeEventListener('pointerdown', go);
      window.removeEventListener('keydown', go);
    };
  }, []);

  // Más intensa en la partida en vivo, y a tope en los combates.
  useEffect(() => {
    sfx.setIntensity(/Combate|Combat|Fight|Carga|Charge/i.test(scene.phase ?? '') ? 1 : scene.chapter === 4 ? 0.55 : 0.15);
  }, [scene]);

  const restart = () => {
    setResults({});
    setIdx(0);
    setAuto(false);
  };

  const jumpToChapter = (c: number) => {
    const first = SCENES.findIndex((s) => s.chapter === c);
    if (first >= 0) setIdx(first);
  };

  const prevPhase = idx > 0 ? SCENES[idx - 1].phase : undefined;
  const phaseBanner = scene.phase && scene.phase !== prevPhase ? scene.phase : undefined;
  const isLast = idx === SCENES.length - 1;

  return (
    <div className="flex min-h-screen flex-col bg-[#140A0B] text-slate-100">
      {/* barra superior */}
      <header className="flex flex-wrap items-center gap-3 border-b border-white/10 bg-black/30 px-4 py-2.5">
        <div className="font-display text-xl font-bold uppercase tracking-wider text-red-400">
          The Anarchist Wind <span className="text-slate-400">· Tutorial</span>
        </div>
        <nav className="flex flex-1 flex-wrap gap-1.5">
          {CHAPTERS.map((c, i) => (
            <button
              key={c}
              onClick={() => jumpToChapter(i)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                scene.chapter === i
                  ? 'bg-red-600 text-white'
                  : scene.chapter > i
                    ? 'bg-red-950/60 text-red-200 hover:bg-red-900/60'
                    : 'bg-white/5 text-slate-400 hover:bg-white/10'
              }`}
            >
              {i + 1}. {c}
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <div className="rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-1 text-sm font-bold text-amber-300" title={L('Puntos de Mando', 'Command Points')}>
            ⚡ {cp} {L('PM', 'CP')}
          </div>
          <button
            onClick={() => {
              sfx.setMusic(!music);
              setMusic(!music);
            }}
            className="rounded-lg bg-white/5 px-2.5 py-1 text-sm hover:bg-white/10"
            title={L('Música: Veterans of the Long War / Wind of Anarchy', 'Music: Veterans of the Long War / Wind of Anarchy')}
          >
            {music ? '🎵' : '🔕'}
          </button>
          <button onClick={() => setSound((s) => !s)} className="rounded-lg bg-white/5 px-2.5 py-1 text-sm hover:bg-white/10" title={L('Efectos de sonido', 'Sound effects')}>
            {sound ? '🔊' : '🔇'}
          </button>
          {onPlay && (
            <button onClick={onPlay} className="rounded-lg bg-red-600 px-3 py-1 text-xs font-bold text-white hover:bg-red-500">
              ← {L('Inicio', 'Home')}
            </button>
          )}
          <button onClick={onExit} className="rounded-lg border border-white/15 px-3 py-1 text-xs text-slate-300 hover:bg-white/10">
            {L('Modo avanzado', 'Advanced mode')} →
          </button>
        </div>
      </header>

      {/* contenido */}
      <main className="grid flex-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between text-sm">
            <div className="font-display text-2xl font-bold uppercase tracking-wide text-slate-100">{scene.title}</div>
            {scene.phase && <div className="rounded-md bg-amber-500/15 px-2.5 py-1 text-xs font-bold uppercase text-amber-300">{scene.phase}</div>}
          </div>
          <div
            className="mx-auto w-full overflow-hidden rounded-xl border border-white/10 shadow-2xl"
            style={{ maxWidth: 'max(420px, calc((100vh - 360px) * 60 / 44))' }}
          >
            <TutorialBoard
              placements={placements}
              alive={alive}
              focus={scene.focus}
              rings={scene.rings}
              arrows={scene.arrows}
              highlight={scene.highlight}
              guidePos={guidePos}
              guideRadius={guideRadius}
              guideSide={guideSide}
              mood={mood}
              talking={!typingDone}
              phaseBanner={phaseBanner}
            />
          </div>

          {/* diálogo */}
          <div className="relative rounded-xl border-2 border-emerald-500/40 bg-[#0d1a12] p-4 shadow-[0_0_30px_rgba(16,185,129,0.12)]" onClick={() => setTyped(fullText.length)}>
            <div className="absolute -top-3 left-4 rounded bg-emerald-600 px-2 py-0.5 font-display text-xs font-bold uppercase tracking-widest text-black">
              {L('Cogitador', 'Cogitator')}
            </div>
            <p className="min-h-[4.5rem] whitespace-pre-line font-mono text-[15px] leading-relaxed text-emerald-100">
              {fullText.slice(0, typed)}
              {!typingDone && <span className="animate-pulse text-emerald-400">▌</span>}
            </p>
          </div>

          {/* controles */}
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={back} disabled={idx === 0} className="rounded-lg bg-white/5 px-4 py-2.5 font-semibold hover:bg-white/10 disabled:opacity-30">
              ↶ {L('Atrás', 'Back')}
            </button>
            {isLast ? (
              <>
                {onPlay && (
                  <button onClick={onPlay} className="animate-pulse rounded-lg bg-red-600 px-6 py-2.5 font-bold text-white hover:bg-red-500">
                    ⚔ {L('¡Juega una partida de verdad!', 'Play a real match!')}
                  </button>
                )}
                <button onClick={restart} className="rounded-lg bg-white/10 px-5 py-2.5 font-bold text-white hover:bg-white/15">
                  ↻ {L('Repetir tutorial', 'Replay tutorial')}
                </button>
                <button onClick={onExit} className="rounded-lg border border-white/20 px-5 py-2.5 font-semibold hover:bg-white/10">
                  {L('Ir al modo avanzado', 'Go to advanced mode')}
                </button>
              </>
            ) : (
              <button
                onClick={next}
                className={`rounded-lg px-6 py-2.5 font-bold text-white transition ${
                  typingDone && needsRoll ? 'animate-pulse bg-amber-600 hover:bg-amber-500' : 'bg-red-600 hover:bg-red-500'
                }`}
              >
                {!typingDone ? L('Saltar texto ⏩', 'Skip text ⏩') : needsRoll ? L('🎲 Tirar dados', '🎲 Roll dice') : L('Siguiente ▶', 'Next ▶')}
              </button>
            )}
            <button
              onClick={() => setAuto((a) => !a)}
              className={`rounded-lg px-4 py-2.5 font-semibold ${auto ? 'bg-emerald-600 text-black' : 'bg-white/5 hover:bg-white/10'}`}
            >
              {auto ? L('⏸ Pausa', '⏸ Pause') : '▶▶ Auto'}
            </button>
            <div className="ml-auto text-xs text-slate-500">
              {L('Escena', 'Scene')} {idx + 1} / {SCENES.length} · ← → {L('o espacio', 'or space')} · {L('Ctrl+Z vuelve atrás', 'Ctrl+Z goes back')}
            </div>
          </div>
        </div>

        {/* panel lateral */}
        <aside className="flex flex-col gap-3">
          {scene.card && <CardView key={`${idx}-card`} card={scene.card} />}
          {result && <DiceTray key={`${idx}-dice`} result={result} enemy={!!scene.roll?.enemyRoll} />}
          {!scene.card && !result && (
            <div className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-slate-500">
              {L('Aquí aparecerán las fichas de unidades, las estratagemas y los dados.', 'Unit datasheets, stratagems, and dice rolls will appear here.')}
            </div>
          )}
        </aside>
      </main>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-md bg-black/40 px-2 py-1 text-center">
      <div className="text-[10px] uppercase text-slate-400">{label}</div>
      <div className="font-mono-num text-base font-bold">{value}</div>
    </div>
  );
}

function CardView({ card }: { card: Card }) {
  if (card.kind === 'unit') {
    const u = ANARCHIST_WIND_UNITS.find((x) => x.id === card.id)!;
    return (
      <div className="tb-card rounded-xl border border-red-500/40 bg-gradient-to-b from-red-950/60 to-black/40 p-4">
        <div className="text-[11px] font-bold uppercase tracking-wider text-red-300">{u.role}</div>
        <div className="font-display text-2xl font-bold">{u.name}</div>
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          <Stat label={L('Mueve', 'Move')} value={`${u.stats.movement}"`} />
          <Stat label={L('Resist.', 'Tough.')} value={u.stats.toughness} />
          <Stat label={L('Salva', 'Save')} value={`${u.stats.save}+`} />
          <Stat label="Invuln." value={u.stats.invuln ? `${u.stats.invuln}++` : '—'} />
          <Stat label={L('Heridas', 'Wounds')} value={u.stats.woundsPerModel} />
          <Stat label={L('Control', 'OC')} value={u.stats.oc} />
        </div>
        <div className="mt-3 text-xs text-slate-400">
          {u.modelsCount} {u.modelsCount > 1 ? L('miniaturas', 'models') : L('miniatura', 'model')} · {u.points} pts
        </div>
        {u.specialRules.length > 0 && (
          <ul className="mt-2 space-y-1 text-xs text-slate-300">
            {u.specialRules.map((r) => (
              <li key={r.name}>
                <span className="font-semibold text-red-200">{r.name}:</span> {r.summary}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (card.kind === 'strat') {
    const s = RENEGADE_STRATAGEMS.find((x) => x.id === card.id)!;
    return (
      <div className="tb-card rounded-xl border-2 border-amber-400/60 bg-gradient-to-b from-amber-950/60 to-black/40 p-4 shadow-[0_0_25px_rgba(251,191,36,0.2)]">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">{L('Estratagema', 'Stratagem')} · {PHASE_LABEL[s.phase] ?? s.phase}</div>
            <div className="font-display text-2xl font-bold">{s.name}</div>
          </div>
          <div className="rounded-full bg-amber-500 px-3 py-1 text-sm font-black text-black">{s.cpCost} {L('PM', 'CP')}</div>
        </div>
        <div className="mt-3 text-xs uppercase text-amber-200/80">{L('Cuándo', 'When')}</div>
        <div className="text-sm text-slate-200">{s.whenText}</div>
        <div className="mt-2 text-xs uppercase text-amber-200/80">{L('Efecto', 'Effect')}</div>
        <div className="text-sm text-slate-100">{s.summary}</div>
      </div>
    );
  }

  if (card.kind === 'rule') {
    const tone = {
      red: 'border-red-500/50 from-red-950/60 text-red-300',
      purple: 'border-purple-500/50 from-purple-950/60 text-purple-300',
      gold: 'border-amber-500/50 from-amber-950/60 text-amber-300',
      green: 'border-emerald-500/50 from-emerald-950/60 text-emerald-300',
    }[card.tone ?? 'gold'];
    return (
      <div className={`tb-card rounded-xl border bg-gradient-to-b to-black/40 p-4 ${tone}`}>
        <div className="font-display text-xl font-bold">{card.title}</div>
        <ul className="mt-2 space-y-2 text-sm text-slate-200">
          {card.lines.map((l) => (
            <li key={l} className="flex gap-2">
              <span className="opacity-70">▸</span>
              <span>{l}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (card.kind === 'stratList') {
    return (
      <div className="tb-card max-h-[70vh] overflow-y-auto rounded-xl border border-amber-500/40 bg-black/40 p-3">
        {PHASE_ORDER.map((ph) => {
          const list = RENEGADE_STRATAGEMS.filter((s) => s.phase === ph);
          if (!list.length) return null;
          return (
            <div key={ph} className="mb-3">
              <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">{PHASE_LABEL[ph]}</div>
              {list.map((s) => (
                <div key={s.id} className="mb-1 rounded-md bg-white/5 px-2 py-1.5 text-xs">
                  <span className="font-bold text-slate-100">{s.name}</span>{' '}
                  <span className="text-amber-400">({s.cpCost} {L('PM', 'CP')})</span>
                  <div className="text-slate-400">{s.summary}</div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="tb-card max-h-[75vh] overflow-y-auto rounded-xl border border-emerald-500/40 bg-black/40 p-3">
      {cheatsheet().map((c) => (
        <div key={c.phase} className="mb-3 border-b border-white/5 pb-2 last:border-0">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">{c.phase}</div>
          <div className="text-sm text-slate-200">{c.todo}</div>
          {c.strats.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {c.strats.map((s) => (
                <span key={s} className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] text-amber-300">
                  {s}
                </span>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function DiceTray({ result, enemy }: { result: RollResult; enemy: boolean }) {
  useLang();
  let delay = 0;
  return (
    <div className="tb-card rounded-xl border border-white/15 bg-black/50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <div className="font-display text-lg font-bold uppercase">🎲 {L('Dados', 'Dice')}</div>
        {enemy && <div className="rounded bg-blue-600/30 px-2 py-0.5 text-[11px] font-bold text-blue-200">{L('Tira el rival', 'Enemy rolls')}</div>}
      </div>
      {result.rows.map((row: DiceRow) => (
        <div key={row.label} className="mb-2.5">
          <div className="text-xs font-bold uppercase text-slate-300">{row.label}</div>
          <div className="mb-1 text-[11px] text-slate-500">{row.hint}</div>
          <div className="flex flex-wrap gap-1">
            {row.dice.map((d, i) => {
              delay += 45;
              const good = enemy ? !d.ok : d.ok;
              return (
                <div
                  key={i}
                  title={d.note}
                  className={`tb-die relative flex h-7 w-7 items-center justify-center rounded-md font-mono-num text-sm font-bold ${
                    good ? 'bg-emerald-500 text-black' : 'bg-slate-700 text-slate-400'
                  } ${d.crit ? 'ring-2 ring-amber-300' : ''}`}
                  style={{ animationDelay: `${delay}ms` }}
                >
                  {d.value}
                  {d.rerolled && <span className="absolute -right-1 -top-1 text-[9px] text-amber-300">↻</span>}
                  {d.note?.includes('mortal') && <span className="absolute -bottom-1 -right-1 text-[9px]">💀</span>}
                </div>
              );
            })}
          </div>
        </div>
      ))}
      <div className="mt-1 rounded-md bg-white/5 px-2 py-1.5 text-sm font-semibold text-slate-100">{result.headline}</div>
      <div className="mt-1.5 text-[10px] text-slate-500">
        {L('Verde = bueno para ti · borde dorado = crítico · ↻ = repetido · 💀 = herida mortal', 'Green = good for you · gold ring = critical · ↻ = re-rolled · 💀 = mortal wound')}
      </div>
    </div>
  );
}
