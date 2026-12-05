import { useCallback, useEffect, useRef, useState } from 'react';
import { BOARD_UNITS, Placement, Pos, Ring, TUTORIAL_OBJECTIVES } from '../tutorial/scenes';
import TutorialBoard, { MINI_PHOTOS, unitRadius } from '../tutorial/TutorialBoard';
import { DiceTray } from '../tutorial/TutorialMode';
import { Chronicle, DEFAULT_NAMES, fame, loadChronicle, nextMission, recordBattle, saveChronicle, BattleRecord } from './chronicle';
import { actionsFor, advice, Answer, Step } from './flow';
import { Session } from './session';
import {
  DIFFICULTY,
  Difficulty,
  Game,
  isEngaged,
  objectiveOf,
  objectivesHeld,
  PHASE_NAME,
  ROUNDS,
  squadOf,
  statsOf,
  woundsLeft,
} from './game';
import * as sfx from './sfx';

interface Props {
  onExit: () => void;
}

const UNIT_INFO = Object.fromEntries(BOARD_UNITS.map((u) => [u.id, u]));
const REVEAL_MS = 1700;

export default function PlayMode({ onExit }: Props) {
  const [chronicle, setChronicle] = useState<Chronicle>(() => loadChronicle());
  const [screen, setScreen] = useState<'setup' | 'play'>('setup');
  const [difficulty, setDifficulty] = useState<Difficulty>('veterano');
  const [, setVersion] = useState(0);
  const bump = () => setVersion((v) => v + 1);

  const sessionRef = useRef<Session | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [lastRoll, setLastRoll] = useState<Step['roll'] | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [radio, setRadio] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [flash, setFlash] = useState(0);
  const [auto, setAuto] = useState(false);
  const [music, setMusic] = useState(sfx.isMusicOn());
  const [effects, setEffects] = useState(sfx.isSfxOn());
  const [report, setReport] = useState<BattleRecord | null>(null);
  const quiet = useRef(false); // tras deshacer, no repetir sonidos ni redobles

  const session = sessionRef.current;
  const g = session?.g ?? null;
  const busy = !!session?.busy;
  const running = !!session && !session.done;

  // En el menú suena Wind of Anarchy (si el navegador lo permite sin clic, si no, al primer clic).
  useEffect(() => {
    if (screen !== 'setup') return;
    sfx.menuMusic();
    const once = () => sfx.menuMusic();
    window.addEventListener('pointerdown', once, { once: true });
    return () => window.removeEventListener('pointerdown', once);
  }, [screen]);

  // ?partida=jugar empieza directamente (útil para probar)
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('partida') === 'jugar') start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refresh = useCallback(() => {
    setStep(sessionRef.current?.step ?? null);
    bump();
  }, []);

  const advance = useCallback(
    (answer?: Answer) => {
      const s = sessionRef.current;
      if (!s || revealing) return;
      const st = s.step;
      const decision = !!st && (!!st.choice || !!st.pickPoint || !!st.pickUnit || !!st.free);
      const wasMain = !s.busy;
      s.next(answer, decision);
      if (wasMain && !s.busy) setSelected(null);
      refresh();
    },
    [revealing, refresh]
  );

  const undo = useCallback(() => {
    const s = sessionRef.current;
    if (!s || !s.canUndo()) return;
    sessionRef.current = s.undo();
    quiet.current = true;
    setRevealing(false);
    setLastRoll(sessionRef.current.step?.roll ?? null);
    setSelected(null);
    refresh();
  }, [refresh]);

  const start = () => {
    const s = new Session(Math.floor(Math.random() * 2 ** 31), nextMission(chronicle), difficulty);
    sessionRef.current = s;
    setReport(null);
    setLastRoll(null);
    setRadio(null);
    setSelected(null);
    setScreen('play');
    sfx.startMusic();
    // ?pasos=N: avance rápido para pruebas (elige siempre la primera opción)
    const n = Number(new URLSearchParams(window.location.search).get('pasos')) || 0;
    for (let i = 0; i < n && !s.done; i++) {
      const st = s.step!;
      s.next(st.choice ? st.choice[0].id : st.pickUnit ? st.pickUnit.candidates[0] : st.pickPoint ? null : undefined, true);
    }
    if (s.step?.roll) setLastRoll(s.step.roll);
    const sel = new URLSearchParams(window.location.search).get('sel');
    if (sel) setSelected(sel);
    refresh();
  };

  // Efectos de cada paso: dados, momentos cinematográficos, explosiones, radio, música.
  useEffect(() => {
    if (!step) return;
    if (quiet.current) {
      quiet.current = false;
      return;
    }
    if (step.intensity !== undefined) sfx.setIntensity(step.intensity);
    if (step.radio) {
      sfx.radio();
      setRadio(step.radio);
    }
    if (step.sound === 'pact') sfx.chant();
    if (step.sound === 'victory') sfx.victory();
    if (step.sound === 'defeat') sfx.defeat();
    const explode = () => {
      if (!step.boom) return;
      sfx.boom();
      setShake((n) => n + 1);
      setFlash((n) => n + 1);
      if (sessionRef.current?.g.units[step.boom]?.side === 'P') setTimeout(() => sfx.scream(), 350);
    };
    if (step.roll) {
      setLastRoll(step.roll);
      if (step.roll.cinematic) {
        setRevealing(true);
        sfx.duck(REVEAL_MS + 400);
        sfx.drumroll(REVEAL_MS / 1000);
        const t = setTimeout(() => {
          setRevealing(false);
          sfx.dice();
          explode();
        }, REVEAL_MS);
        return () => clearTimeout(t);
      }
      sfx.dice();
    }
    if (step.sound === 'scream' && !step.boom) sfx.scream();
    explode();
  }, [step]);

  // Fin de la batalla: a la crónica.
  useEffect(() => {
    if (!g?.over || report || running) return;
    const ch = loadChronicle();
    const rec = recordBattle(ch, g);
    setChronicle(ch);
    setReport(rec);
  });

  const interactive = !!step && (!!step.choice || !!step.pickPoint || !!step.pickUnit || !!step.free);

  // Modo automático: los pasos sin decisiones avanzan solos.
  useEffect(() => {
    if (!auto || !step || interactive || revealing || !running) return;
    const t = setTimeout(() => advance(), step.roll ? 3200 : 2200);
    return () => clearTimeout(t);
  }, [auto, step, interactive, revealing, advance]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') && step && !step.choice && !step.pickPoint && !step.pickUnit && !step.free) {
        e.preventDefault();
        advance();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
        return;
      }
      if (e.key === 'Escape') {
        if (step?.pickPoint || step?.pickUnit) advance(null);
        else setSelected(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, advance, undo]);

  // ───────── datos para el tablero ─────────
  const placements: Record<string, Placement> = {};
  if (g) for (const u of Object.values(g.units)) placements[u.id] = { x: u.x, y: u.y, hidden: u.alive <= 0, reserve: u.reserve };

  const alive = g ? Object.fromEntries(Object.values(g.units).map((u) => [u.id, u.alive])) : {};

  const wounds: Record<string, string> = {};
  if (g) {
    for (const u of Object.values(g.units)) {
      if (u.alive <= 0) continue;
      const s = statsOf(u);
      if (u.max === 1 && u.wounds < s.woundsPerModel) wounds[u.id] = `♥${u.wounds}`;
      if (u.id === 'en_sm_intercessors' && u.alive === 1) wounds[u.id] = `(solo el Capitán ♥${u.wounds})`;
    }
  }

  const rings: Ring[] = [...(step?.rings ?? [])];
  if (g && step?.pickPoint) {
    const head = g.units[squadOf(g, step.pickPoint.unit)];
    if (step.pickPoint.mode !== 'deep') rings.push({ at: { x: head.x, y: head.y }, r: step.pickPoint.max, color: 'green', label: `${step.pickPoint.max}"`, dashed: true });
  }
  if (g && step?.free && selected && g.phase === 'CARGA' && g.units[selected]?.side === 'P') {
    rings.push({ at: squadOf(g, selected), r: 12, color: 'red', label: '12"', dashed: true });
  }

  const posOf = (ref: string | Pos | undefined): Pos => {
    if (!ref || !g) return { x: 30, y: 41 }; // sin nada que señalar, se aparta abajo
    if (typeof ref !== 'string') return ref;
    const o = TUTORIAL_OBJECTIVES.find((x) => x.id === ref);
    if (o) return o;
    const u = g.units[ref];
    if (!u || u.reserve) return { x: 5, y: 4 };
    return { x: u.x, y: u.y };
  };
  const guideRef = step?.guide ?? step?.focus?.[0] ?? selected ?? undefined;
  const guidePos = posOf(guideRef);
  const guideUnit = typeof guideRef === 'string' ? UNIT_INFO[guideRef] : undefined;
  const guideRadius = guideUnit && g && !g.units[guideUnit.id]?.reserve ? unitRadius(guideUnit) : 0;
  let guideSide: 'left' | 'right' = guidePos.x > 30 ? 'left' : 'right';
  if (guideSide === 'left' && guidePos.x - guideRadius - 4 < 4) guideSide = 'right';

  const onUnitClick = (id: string) => {
    if (!g || revealing) return;
    if (step?.pickUnit) {
      const target = step.pickUnit.candidates.includes(id) ? id : step.pickUnit.candidates.find((c) => squadOf(g, id) === c);
      if (target) advance(target);
      return;
    }
    if (step?.pickPoint) return;
    setSelected(squadOf(g, id));
  };

  const onBoardClick = (p: Pos) => {
    if (step?.pickPoint && !revealing) advance(p);
    else if (!step?.pickUnit) setSelected(null);
  };

  const startAction = (actionId: string) => {
    const s = sessionRef.current;
    if (!s || !selected || s.busy || revealing) return;
    s.startAction(selected, actionId);
    refresh();
  };

  const actions = g && step?.free && selected && !busy ? actionsFor(g, selected) : [];
  const sayText = step ? (step.free && g ? `${step.say ?? ''}\n\n💡 ${advice(g, selected)}` : step.say ?? '') : '';
  const phaseBanner = step?.title && (step.free || step.title.startsWith('Ronda')) ? step.title : undefined;

  if (screen === 'setup') {
    return (
      <Setup
        chronicle={chronicle}
        difficulty={difficulty}
        setDifficulty={setDifficulty}
        onStart={start}
        onExit={onExit}
        onRename={(id, name) => {
          const ch = { ...chronicle, units: { ...chronicle.units, [id]: { ...chronicle.units[id], name } } };
          saveChronicle(ch);
          setChronicle(ch);
        }}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0E1318] text-slate-100">
      <header className="flex flex-wrap items-center gap-3 border-b border-white/10 bg-black/30 px-4 py-2.5">
        <div className="font-display text-xl font-bold uppercase tracking-wider text-red-400">
          The Anarchist Wind <span className="text-slate-400">· Partida libre</span>
        </div>
        {g && (
          <div className="flex flex-1 flex-wrap items-center gap-2 text-sm">
            <span className="rounded-md bg-white/5 px-2.5 py-1 font-bold">
              Ronda {g.round}/{ROUNDS} · {g.turn === 'P' ? 'Tu turno' : 'Turno rival'} · {PHASE_NAME[g.phase]}
            </span>
            <span className="rounded-md bg-red-950/60 px-2.5 py-1 font-bold text-red-200">Tú {g.vp.P} PV</span>
            <span className="rounded-md bg-blue-950/60 px-2.5 py-1 font-bold text-blue-200">Rival {g.vp.E} PV</span>
            <span className="text-xs text-slate-400">
              Objetivos: {objectivesHeld(g, 'P')} tuyos · {objectivesHeld(g, 'E')} suyos · Dificultad: {DIFFICULTY[g.difficulty].label}
            </span>
          </div>
        )}
        <div className="flex items-center gap-2">
          {g && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-1 text-sm font-bold text-amber-300" title="Puntos de Mando (rival)">
              ⚡ {g.cp.P} PM <span className="text-xs font-normal text-blue-300">· rival {g.cp.E}</span>
            </div>
          )}
          <button
            onClick={() => {
              sfx.setMusic(!music);
              setMusic(!music);
            }}
            className="rounded-lg bg-white/5 px-2.5 py-1 text-sm hover:bg-white/10"
            title="Música: Veterans of the Long War / Wind of Anarchy"
          >
            {music ? '🎵' : '🔕'}
          </button>
          <button
            onClick={() => {
              sfx.setSfx(!effects);
              setEffects(!effects);
            }}
            className="rounded-lg bg-white/5 px-2.5 py-1 text-sm hover:bg-white/10"
            title="Efectos de sonido"
          >
            {effects ? '🔊' : '🔇'}
          </button>
          <button
            onClick={() => {
              sfx.stopMusic();
              onExit();
            }}
            className="rounded-lg border border-white/15 px-3 py-1 text-xs text-slate-300 hover:bg-white/10"
          >
            ← Tutorial
          </button>
        </div>
      </header>

      <main className="grid flex-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="font-display text-2xl font-bold uppercase tracking-wide">{step?.title ?? (g ? `Ronda ${g.round}` : '')}</div>
            {step?.pickPoint && <div className="rounded-md bg-emerald-500/15 px-2.5 py-1 text-xs font-bold uppercase text-emerald-300">Haz clic en el tablero</div>}
            {step?.pickUnit && <div className="rounded-md bg-red-500/15 px-2.5 py-1 text-xs font-bold uppercase text-red-300">Elige una unidad marcada</div>}
          </div>
          <div className="relative mx-auto w-full overflow-hidden rounded-xl border border-white/10 shadow-2xl" style={{ maxWidth: 'max(420px, calc((100vh - 420px) * 60 / 44))' }}>
            {g && (
              <TutorialBoard
                placements={placements}
                alive={alive}
                focus={step?.focus}
                rings={rings}
                arrows={step?.arrows}
                guidePos={guidePos}
                guideRadius={guideRadius}
                guideSide={guideSide}
                mood={revealing ? 'preocupado' : step?.mood ?? 'pensando'}
                talking={false}
                phaseBanner={phaseBanner}
                onUnitClick={onUnitClick}
                onBoardClick={onBoardClick}
                selected={selected}
                targets={step?.pickUnit?.candidates}
                wounds={wounds}
                shake={shake}
                objectiveControl={g.control}
              />
            )}
            {flash > 0 && <div key={flash} className="pl-flash pointer-events-none absolute inset-0 bg-orange-300 mix-blend-screen" />}
            {revealing && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/40">
                <div className="flex flex-col items-center gap-3">
                  <div className="flex gap-3">
                    {[0, 1].map((i) => (
                      <div key={i} className="pl-tumble flex h-14 w-14 items-center justify-center rounded-xl bg-white text-3xl font-black text-black shadow-[0_0_30px_rgba(251,191,36,0.6)]" style={{ animationDelay: `${i * 90}ms` }}>
                        ?
                      </div>
                    ))}
                  </div>
                  <div className="pl-breath font-display text-xl font-bold uppercase tracking-widest text-amber-300">El Cogitador contiene el aliento...</div>
                </div>
              </div>
            )}
            {report && g?.over && <EndScreen g={g} report={report} chronicle={chronicle} onAgain={() => setScreen('setup')} onExit={onExit} />}
          </div>

          {/* diálogo */}
          <div className="relative rounded-xl border-2 border-emerald-500/40 bg-[#0d1a12] p-4">
            <div className="absolute -top-3 left-4 rounded bg-emerald-600 px-2 py-0.5 font-display text-xs font-bold uppercase tracking-widest text-black">Cogitador</div>
            <p className="min-h-[3.5rem] whitespace-pre-line font-mono text-[14px] leading-relaxed text-emerald-100">
              {revealing ? '...' : sayText}
            </p>
          </div>

          {/* controles */}
          <div className="flex flex-wrap items-center gap-2">
            {step?.choice && !revealing &&
              step.choice.map((c) => (
                <button
                  key={c.id}
                  onClick={() => advance(c.id)}
                  title={c.hint}
                  className={`rounded-lg px-4 py-2 text-left font-bold transition ${
                    c.tone === 'gold'
                      ? 'bg-amber-600 text-black hover:bg-amber-500'
                      : c.tone === 'red'
                        ? 'bg-red-700 hover:bg-red-600'
                        : c.tone === 'purple'
                          ? 'bg-purple-700 hover:bg-purple-600'
                          : 'bg-white/10 hover:bg-white/15'
                  }`}
                >
                  {c.label}
                  {c.hint && <span className="block text-[11px] font-normal opacity-80">{c.hint}</span>}
                </button>
              ))}
            {(step?.pickPoint || step?.pickUnit) && (
              <button onClick={() => advance(null)} className="rounded-lg bg-white/10 px-4 py-2.5 font-semibold hover:bg-white/15">
                ✕ Cancelar (Esc)
              </button>
            )}
            {step?.free && !busy && (
              <button onClick={() => advance()} className="rounded-lg bg-red-600 px-6 py-2.5 font-bold text-white hover:bg-red-500">
                Terminar fase de {g ? PHASE_NAME[g.phase] : ''} ▶
              </button>
            )}
            {step && !interactive && running && (
              <button onClick={() => advance()} disabled={revealing} className="rounded-lg bg-red-600 px-6 py-2.5 font-bold text-white hover:bg-red-500 disabled:opacity-40">
                Siguiente ▶
              </button>
            )}
            {session?.canUndo() && (
              <button onClick={undo} disabled={revealing} className="rounded-lg bg-white/5 px-4 py-2.5 font-semibold hover:bg-white/10 disabled:opacity-40" title="Vuelve a tu última decisión (Ctrl+Z)">
                ↶ Deshacer
              </button>
            )}
            {running && (
              <button onClick={() => setAuto((a) => !a)} className={`rounded-lg px-4 py-2.5 font-semibold ${auto ? 'bg-emerald-600 text-black' : 'bg-white/5 hover:bg-white/10'}`} title="Avanza solo en los pasos sin decisiones">
                {auto ? '⏸ Pausa' : '▶▶ Auto'}
              </button>
            )}
            <div className="ml-auto text-xs text-slate-500">Clic en tus unidades para actuar · Esc cancela · espacio = siguiente · Ctrl+Z deshace</div>
          </div>
        </div>

        <aside className="flex flex-col gap-3">
          {radio && (
            <div key={radio} className="tb-card rounded-xl border border-blue-400/40 bg-blue-950/50 p-3">
              <div className="mb-1 flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-blue-300">
                <span className="pl-breath">📡</span> Canal rival interceptado
              </div>
              <div className="text-sm italic text-blue-100">{radio}</div>
            </div>
          )}
          {g && selected && <UnitPanel g={g} id={selected} actions={actions} onAction={startAction} />}
          {lastRoll && !revealing && <DiceTray key={JSON.stringify(lastRoll.result.headline) + (step?.title ?? '')} result={lastRoll.result} enemy={!!lastRoll.enemy} />}
          {!selected && !lastRoll && (
            <div className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-slate-500">
              Haz clic en una de tus unidades (las rojas, con tus fotos) para ver qué puede hacer en esta fase.
            </div>
          )}
        </aside>
      </main>
    </div>
  );
}

function UnitPanel({ g, id, actions, onAction }: { g: Game; id: string; actions: ReturnType<typeof actionsFor>; onAction: (a: string) => void }) {
  const u = g.units[id];
  if (!u) return null;
  const s = statsOf(u);
  const mine = u.side === 'P';
  const flags = [
    u.reserve && 'en Reserva',
    u.moved && (u.advanced ? 'ha avanzado' : 'ha movido'),
    u.fellBack && 'ha retrocedido',
    u.shot && 'ha disparado',
    u.charged && 'ha cargado',
    u.fought && 'ha luchado',
    !u.reserve && isEngaged(g, id) && 'trabada en combate',
    !u.reserve && objectiveOf(g, id) && 'sobre un objetivo',
    g.oath === id && 'marcada por Oath of Moment',
    g.marked === id && 'marcada por Spirit Thief',
  ].filter(Boolean);
  const attached = Object.values(g.units).filter((m) => m.attachedTo === id && m.alive > 0);
  return (
    <div className={`tb-card rounded-xl border p-3 ${mine ? 'border-red-500/40 bg-red-950/30' : 'border-blue-500/40 bg-blue-950/30'}`}>
      <div className="flex gap-3">
        {mine && MINI_PHOTOS[id] && <img src={MINI_PHOTOS[id]} alt="" className="h-16 w-16 rounded-full border-2 border-red-500 object-cover" />}
        <div className="min-w-0 flex-1">
          <div className="font-display text-lg font-bold uppercase leading-tight">
            {u.name}
            {attached.map((a) => ` + ${a.name}`).join('')}
          </div>
          <div className="text-xs text-slate-400">
            {u.alive}/{u.max} miniaturas · {woundsLeft(g, id)} heridas · M{s.movement}" R{s.toughness} Sv{s.save}+{s.invuln ? ` ${s.invuln}++` : ''} OC{s.oc}
          </div>
          {flags.length > 0 && <div className="mt-1 text-[11px] text-amber-300">{flags.join(' · ')}</div>}
        </div>
      </div>
      {mine && (
        <div className="mt-3 flex flex-col gap-1.5">
          {actions.length === 0 && <div className="text-xs text-slate-500">Nada que hacer en esta fase.</div>}
          {actions.map((a) => (
            <button
              key={a.id}
              onClick={() => onAction(a.id)}
              className={`rounded-lg px-3 py-2 text-left text-sm font-bold transition ${
                a.tone === 'gold' ? 'bg-amber-600 text-black hover:bg-amber-500' : a.tone === 'red' ? 'bg-red-700 hover:bg-red-600' : a.tone === 'purple' ? 'bg-purple-700 hover:bg-purple-600' : a.tone === 'gray' ? 'bg-white/10 hover:bg-white/15' : 'bg-emerald-700 hover:bg-emerald-600'
              }`}
            >
              {a.label}
              {a.hint && <span className="block text-[11px] font-normal opacity-80">{a.hint}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Setup({
  chronicle,
  difficulty,
  setDifficulty,
  onStart,
  onExit,
  onRename,
}: {
  chronicle: Chronicle;
  difficulty: Difficulty;
  setDifficulty: (d: Difficulty) => void;
  onStart: () => void;
  onExit: () => void;
  onRename: (id: string, name: string) => void;
}) {
  const b = chronicle.battles;
  const wins = b.filter((x) => x.result === 'victoria').length;
  const losses = b.filter((x) => x.result === 'derrota').length;
  return (
    <div className="min-h-screen bg-[#0E1318] px-4 py-8 text-slate-100">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex items-center justify-between">
          <div className="font-display text-3xl font-bold uppercase tracking-wider text-red-400">
            Partida libre <span className="text-slate-400">· Anarchist Wind contra Ultramarines</span>
          </div>
          <button
            onClick={() => {
              sfx.stopMusic();
              onExit();
            }}
            className="rounded-lg border border-white/15 px-3 py-1.5 text-sm text-slate-300 hover:bg-white/10"
          >
            ← Volver al tutorial
          </button>
        </div>

        <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border-2 border-emerald-500/40 bg-[#0d1a12] p-4 font-mono text-sm leading-relaxed text-emerald-100">
              <div className="mb-2 font-display text-xs font-bold uppercase tracking-widest text-emerald-400">Informe de misión</div>
              {nextMission(chronicle)}
              <div className="mt-3 text-emerald-300/80">
                Mapa oficial Hammer and Anvil · 5 rondas · 5 PV por objetivo al final de cada turno (desde la ronda 2) · El Cogitador te aconseja, pero decides tú.
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-4">
              <div className="mb-2 font-display text-sm font-bold uppercase tracking-wider text-slate-300">Dificultad</div>
              <div className="flex flex-col gap-2">
                {(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => (
                  <button key={d} onClick={() => setDifficulty(d)} className={`rounded-lg border px-3 py-2 text-left ${difficulty === d ? 'border-red-500 bg-red-950/50' : 'border-white/10 hover:bg-white/5'}`}>
                    <div className="font-bold">{DIFFICULTY[d].label}</div>
                    <div className="text-xs text-slate-400">{DIFFICULTY[d].hint}</div>
                  </button>
                ))}
              </div>
            </div>
            <button onClick={onStart} className="rounded-xl bg-red-600 px-6 py-4 font-display text-2xl font-bold uppercase tracking-widest text-white shadow-[0_0_40px_rgba(220,38,38,0.35)] hover:bg-red-500">
              ⚔ ¡A la batalla!
            </button>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/30 p-4">
            <div className="mb-1 flex items-baseline justify-between">
              <div className="font-display text-lg font-bold uppercase tracking-wider text-amber-300">Crónica de la banda</div>
              <div className="text-sm text-slate-400">
                {b.length} batalla{b.length === 1 ? '' : 's'} · {wins} victorias · {losses} derrotas
              </div>
            </div>
            <div className="mb-3 text-xs text-slate-500">Puedes ponerles nombre: clic sobre él para editarlo.</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {Object.keys(DEFAULT_NAMES).map((id) => {
                const r = chronicle.units[id];
                return (
                  <div key={id} className="flex gap-2 rounded-lg bg-white/5 p-2">
                    <img src={MINI_PHOTOS[id]} alt="" className="h-12 w-12 shrink-0 rounded-full border border-red-500/60 object-cover" />
                    <div className="min-w-0 flex-1">
                      <input
                        defaultValue={r.name}
                        onBlur={(e) => e.target.value.trim() && onRename(id, e.target.value.trim())}
                        className="w-full bg-transparent text-sm font-bold text-slate-100 outline-none focus:text-amber-200"
                      />
                      <div className="text-[11px] text-slate-500">{UNIT_INFO[id]?.label}</div>
                      <div className="text-[11px] text-amber-300/90">{fame(r)}</div>
                      <div className="text-[11px] text-slate-400">
                        {r.kills} bajas · {r.vehicles} vehículos · {r.battles} batallas{r.falls ? ` · caídos ${r.falls} vez/veces` : ''}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {b.length > 0 && (
              <div className="mt-4">
                <div className="mb-1 text-xs font-bold uppercase text-slate-400">Últimas batallas</div>
                {b
                  .slice(-5)
                  .reverse()
                  .map((x, i) => (
                    <div key={i} className="border-t border-white/5 py-1 text-xs text-slate-300">
                      <span className={x.result === 'victoria' ? 'text-emerald-400' : x.result === 'derrota' ? 'text-red-400' : 'text-slate-300'}>{x.result.toUpperCase()}</span> {x.vp[0]}-{x.vp[1]} · {x.date}
                      {x.mvp ? ` · héroe: ${chronicle.units[x.mvp]?.name}` : ''}
                      {x.fallen.length ? ` · caídos: ${x.fallen.join(', ')}` : ''}
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function EndScreen({ g, report, chronicle, onAgain, onExit }: { g: Game; report: BattleRecord; chronicle: Chronicle; onAgain: () => void; onExit: () => void }) {
  const win = report.result === 'victoria';
  const units = Object.values(g.units).filter((u) => u.side === 'P');
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 p-4">
      <div className="tb-card max-h-full w-full max-w-xl overflow-auto rounded-2xl border border-white/15 bg-[#11171d] p-5">
        <div className={`font-display text-4xl font-bold uppercase tracking-widest ${win ? 'text-emerald-400' : report.result === 'derrota' ? 'text-red-500' : 'text-slate-200'}`}>
          {win ? '¡Victoria!' : report.result === 'derrota' ? 'Derrota' : 'Empate'}
        </div>
        <div className="mb-3 text-slate-300">{g.over?.reason}</div>
        <div className="mb-2 text-xs font-bold uppercase text-slate-400">Informe para la crónica</div>
        <div className="flex flex-col gap-1">
          {units.map((u) => (
            <div key={u.id} className="flex items-center gap-2 text-sm">
              <img src={MINI_PHOTOS[u.id]} alt="" className={`h-7 w-7 rounded-full object-cover ${u.alive === 0 ? 'grayscale' : ''}`} />
              <span className={u.alive === 0 ? 'text-slate-500 line-through' : ''}>{chronicle.units[u.id]?.name}</span>
              <span className="text-xs text-slate-400">
                {u.kills} bajas{u.vehicles ? ` · ${u.vehicles} vehículo` : ''}
                {u.alive === 0 ? ' · ✝ caído' : ''}
              </span>
              {report.mvp === u.id && <span className="rounded bg-amber-500/20 px-1.5 text-[11px] font-bold text-amber-300">HÉROE</span>}
            </div>
          ))}
        </div>
        <div className="mt-4 flex gap-2">
          <button onClick={onAgain} className="rounded-lg bg-red-600 px-5 py-2.5 font-bold hover:bg-red-500">
            {report.result === 'derrota' ? '⚔ Venganza' : '⚔ Otra batalla'}
          </button>
          <button
            onClick={() => {
              sfx.stopMusic();
              onExit();
            }}
            className="rounded-lg border border-white/15 px-4 py-2.5 hover:bg-white/10"
          >
            Volver al tutorial
          </button>
        </div>
      </div>
    </div>
  );
}
