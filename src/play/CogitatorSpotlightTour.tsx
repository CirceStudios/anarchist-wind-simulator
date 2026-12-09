// Director visual del Tutorial del Cogitador sobre la partida real:
// Oscurece toda la pantalla salvo los elementos clave, dibuja arcos de sinergia entre unidades/paneles,
// mueve al Cogitador de un lado a otro de la pantalla y narra con DeepSeek + Amazon Polly.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { L } from '../i18n';
import Cogitator from '../tutorial/Cogitator';
import {
  ANARCHIST_WIND_PROFILE,
  ArmyTutorialProfile,
  askTourQuestion,
  buildTourSteps,
  GeneratedTourLesson,
  generateTourLesson,
  TOUR_CHAPTERS,
} from './cogitatorTour';
import { cogitatorAvailable } from './cogitatorAI';
import type { Game } from './game';
import type { LayerKey } from './Teach';
import { hush, setVoiceEnabled, speak, speaking, useVoice, voiceAvailable } from './voice';

interface RectBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Props {
  g: Game;
  profile?: ArmyTutorialProfile;
  selected: string | null;
  layers: Set<LayerKey>;
  stratOpen: boolean;
  suspended?: boolean;
  onSync: (patch: { selectUnit?: string | null; layers?: LayerKey[]; openStratagems?: boolean }) => void;
  onClose: () => void;
}

function measureTargets(targets: string[]): RectBox[] {
  const boxes: RectBox[] = [];
  for (const id of targets) {
    const els = document.querySelectorAll(`[data-tour="${id}"]`);
    let merged: RectBox | null = null;
    els.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      if (!merged) merged = { id, x: r.left, y: r.top, w: r.width, h: r.height };
      else {
        const x = Math.min(merged.x, r.left);
        const y = Math.min(merged.y, r.top);
        merged = {
          id,
          x,
          y,
          w: Math.max(merged.x + merged.w, r.right) - x,
          h: Math.max(merged.y + merged.h, r.bottom) - y,
        };
      }
    });
    if (merged) boxes.push(merged);
  }
  return boxes;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

export default function CogitatorSpotlightTour({
  g,
  profile = ANARCHIST_WIND_PROFILE,
  selected,
  layers,
  stratOpen,
  suspended = false,
  onSync,
  onClose,
}: Props) {
  const steps = useMemo(() => buildTourSteps(g, profile), [g, g.phase, g.round, profile]);
  const [stepIdx, setStepIdx] = useState(0);
  const safeIdx = Math.min(stepIdx, Math.max(0, steps.length - 1));
  const step = steps[safeIdx];

  const [boxes, setBoxes] = useState<RectBox[]>([]);
  const [vw, setVw] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const [lesson, setLesson] = useState<GeneratedTourLesson | null>(null);
  const [loadingLesson, setLoadingLesson] = useState(false);
  const [aiReady, setAiReady] = useState<boolean | null>(null);
  const [voiceOk, voiceOn] = useVoice();
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [walking, setWalking] = useState(false);

  // Micro-quiz state
  const [pickedOption, setPickedOption] = useState<number | null>(null);

  // Live Q&A drawer inside the roaming card
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatMsgs, setChatMsgs] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);

  const lastPosRef = useRef<{ x: number; y: number }>({ x: 24, y: 24 });
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardSize, setCardSize] = useState({ w: 430, h: 320 });

  // Enable voice on launch if Polly is configured on the server
  useEffect(() => {
    void cogitatorAvailable().then(setAiReady);
    void voiceAvailable().then((ok) => ok && setVoiceEnabled(true));
    return () => hush();
  }, []);

  // Poll speaking() for lip-sync animation
  useEffect(() => {
    const id = window.setInterval(() => setIsSpeaking(speaking()), 180);
    return () => clearInterval(id);
  }, []);

  // Synchronize live PlayMode state (selected unit, layers, stratagem menu) on step change
  useEffect(() => {
    if (suspended || !step?.sync) return;
    onSync(step.sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step.id, suspended]);

  // Reset per-step interactive quiz/chat state & generate DeepSeek lesson
  useEffect(() => {
    if (suspended) {
      hush();
      return;
    }
    setPickedOption(null);
    setChatOpen(false);
    setChatMsgs([]);
    hush();

    const ctrl = new AbortController();
    setLoadingLesson(true);
    setLesson({
      speech: step.fallbackSpeech,
      tip: step.fallbackTip,
      mood: step.fallbackMood,
      quiz: step.fallbackQuiz,
      fromAi: false,
    });

    void generateTourLesson(step, g, profile, ctrl.signal).then((res) => {
      if (ctrl.signal.aborted) return;
      setLesson(res);
      setLoadingLesson(false);
      hush();
      speak(`${step.title}. ${res.speech}`, 'cogitador');
    });

    return () => {
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step.id, suspended]);

  // Measure target bounding boxes (including SVG units & newly mounted modals)
  const updateMeasurements = useCallback(() => {
    const uniqueIds = [...new Set([...step.targets, ...(step.links?.flatMap((l) => [l.from, l.to]) ?? [])])];
    setBoxes(measureTargets(uniqueIds));
    setVw({ w: window.innerWidth, h: window.innerHeight });
    if (cardRef.current) {
      const r = cardRef.current.getBoundingClientRect();
      if (r.width > 100 && r.height > 80) setCardSize({ w: r.width, h: r.height });
    }
  }, [step]);

  useLayoutEffect(() => {
    // Scroll primary target into view if needed (only non-SVG panel elements)
    const firstId = step.targets[0];
    if (firstId) {
      const el = document.querySelector(`[data-tour="${firstId}"]`);
      if (el && !(el instanceof SVGElement)) {
        const r = el.getBoundingClientRect();
        if (r.top < 0 || r.bottom > window.innerHeight) {
          el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      }
    }

    updateMeasurements();
    let count = 0;
    const timers: number[] = [];
    const poll = () => {
      updateMeasurements();
      if (++count < 15) timers.push(window.setTimeout(poll, 90));
    };
    timers.push(window.setTimeout(poll, 60));

    window.addEventListener('resize', updateMeasurements);
    window.addEventListener('scroll', updateMeasurements, true);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener('resize', updateMeasurements);
      window.removeEventListener('scroll', updateMeasurements, true);
    };
  }, [updateMeasurements, step.id, selected, stratOpen, layers]);

  // Check interactive gate completion
  const gateDone = useMemo(() => {
    if (!step.gate) return false;
    if (step.gate.kind === 'select_unit') return selected === step.gate.value;
    if (step.gate.kind === 'enable_layer') return layers.has(step.gate.value as LayerKey);
    if (step.gate.kind === 'open_stratagems') return stratOpen;
    return false;
  }, [step.gate, selected, layers, stratOpen]);

  // Auto-advance when Polly finishes speaking (only when no pending quiz)
  useEffect(() => {
    if (!autoAdvance || loadingLesson || chatOpen || lesson?.quiz) return;
    let heard = false;
    const started = Date.now();
    const id = window.setInterval(() => {
      if (speaking()) heard = true;
      else if ((heard && Date.now() - started > 1600) || (!voiceOk && Date.now() - started > 6500)) {
        clearInterval(id);
        setStepIdx((i) => (i < steps.length - 1 ? i + 1 : i));
      }
    }, 350);
    return () => clearInterval(id);
  }, [autoAdvance, loadingLesson, chatOpen, lesson, stepIdx, steps.length, voiceOk]);

  // Keyboard navigation
  useEffect(() => {
    if (suspended) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setStepIdx((i) => Math.min(steps.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setStepIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, steps.length, suspended]);

  const targetBoxes = boxes.filter((b) => step.targets.includes(b.id));
  const boxMap = new Map(boxes.map((b) => [b.id, b]));
  const pad = 8;

  // Compute optimal roaming position for the Cogitator + Card beside the primary spotlight
  const primary = targetBoxes[0] ?? null;
  const cardW = Math.min(440, vw.w - 24);
  const cardH = Math.min(cardSize.h, vw.h - 24);
  const gap = 16;
  let cardX = (vw.w - cardW) / 2;
  let cardY = vw.h - cardH - 24;
  let cogSide: 'left' | 'right' = 'left';

  if (primary) {
    const candidates: { x: number; y: number; side: 'left' | 'right'; score: number }[] = [
      // Right of spotlight
      {
        x: primary.x + primary.w + pad + gap,
        y: clamp(primary.y, 16, vw.h - cardH - 16),
        side: 'left',
        score: vw.w - (primary.x + primary.w + pad + gap) >= cardW + 12 ? 100 : -100,
      },
      // Left of spotlight
      {
        x: primary.x - pad - gap - cardW,
        y: clamp(primary.y, 16, vw.h - cardH - 16),
        side: 'right',
        score: primary.x - pad - gap >= cardW + 12 ? 95 : -100,
      },
      // Below spotlight
      {
        x: clamp(primary.x + primary.w / 2 - cardW / 2, 16, vw.w - cardW - 16),
        y: primary.y + primary.h + pad + gap,
        side: 'left',
        score: vw.h - (primary.y + primary.h + pad + gap) >= cardH + 12 ? 80 : -100,
      },
      // Above spotlight
      {
        x: clamp(primary.x + primary.w / 2 - cardW / 2, 16, vw.w - cardW - 16),
        y: primary.y - pad - gap - cardH,
        side: 'left',
        score: primary.y - pad - gap >= cardH + 12 ? 75 : -100,
      },
    ];
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    if (best.score > 0) {
      cardX = clamp(best.x, 12, vw.w - cardW - 12);
      cardY = clamp(best.y, 12, vw.h - cardH - 12);
      cogSide = best.side;
    } else {
      // Fallback: opposite corner from primary center
      const onLeft = primary.x + primary.w / 2 < vw.w / 2;
      cardX = onLeft ? vw.w - cardW - 16 : 16;
      cardY = vw.h - cardH - 16;
      cogSide = onLeft ? 'left' : 'right';
    }
  }

  // Trigger brief walking animation whenever the Cogitator glides across the viewport
  useEffect(() => {
    const dist = Math.hypot(cardX - lastPosRef.current.x, cardY - lastPosRef.current.y);
    lastPosRef.current = { x: cardX, y: cardY };
    if (dist < 24) return;
    setWalking(true);
    const t = window.setTimeout(() => setWalking(false), 520);
    return () => clearTimeout(t);
  }, [cardX, cardY]);

  const askQuestion = async (raw?: string) => {
    const q = (raw ?? chatDraft).trim();
    if (!q || chatBusy) return;
    setChatDraft('');
    const nextHistory = [...chatMsgs, { role: 'user' as const, content: q }];
    setChatMsgs(nextHistory);
    setChatBusy(true);
    try {
      const idx = nextHistory.length;
      let streamed = false;
      const full = await askTourQuestion(q, step, g, profile, chatMsgs, (partial) => {
        if (!streamed) {
          streamed = true;
          setChatMsgs([...nextHistory, { role: 'assistant', content: partial }]);
        } else {
          setChatMsgs((cur) => cur.map((m, i) => (i === idx ? { ...m, content: partial } : m)));
        }
      });
      setChatMsgs([...nextHistory, { role: 'assistant', content: full }]);
      hush();
      speak(full, 'cogitador');
    } catch (err) {
      const msg =
        aiReady === false
          ? L('Necesito la clave DEEPSEEK_API_KEY en el servidor para responder preguntas abiertas; mientras tanto puedes seguir todo el recorrido guiado.', 'I need DEEPSEEK_API_KEY configured on the server to answer open questions; meanwhile you can follow the full guided tour.')
          : L(`Interferencia en el vox: ${err instanceof Error ? err.message : 'sin respuesta'}`, `Vox interference: ${err instanceof Error ? err.message : 'no response'}`);
      setChatMsgs([...nextHistory, { role: 'assistant', content: msg }]);
    } finally {
      setChatBusy(false);
    }
  };

  const activeLesson = lesson ?? {
    speech: step.fallbackSpeech,
    tip: step.fallbackTip,
    mood: step.fallbackMood,
    quiz: step.fallbackQuiz,
    fromAi: false,
  };

  const activeMood =
    pickedOption !== null && activeLesson.quiz
      ? pickedOption === activeLesson.quiz.correctIndex
        ? 'emocionado'
        : 'preocupado'
      : activeLesson.mood;

  const isLast = safeIdx === steps.length - 1;

  if (suspended || !step) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[200]">
      {/* Capa SVG de oscurecimiento con recortes iluminados + arcos de sinergia */}
      <svg className="pointer-events-none fixed inset-0 h-full w-full" width={vw.w} height={vw.h}>
        <defs>
          <mask id="cog-tour-spotlight-mask">
            <rect x="0" y="0" width={vw.w} height={vw.h} fill="white" />
            {targetBoxes.map((b) => (
              <rect
                key={`cut-${b.id}`}
                x={b.x - pad}
                y={b.y - pad}
                width={b.w + pad * 2}
                height={b.h + pad * 2}
                rx={10}
                fill="black"
              />
            ))}
          </mask>
          <marker id="cog-synergy-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" fill="#fbbf24" />
          </marker>
        </defs>

        {/* Todo el resto de la pantalla pierde brillo */}
        <rect x="0" y="0" width={vw.w} height={vw.h} fill="rgba(8, 4, 6, 0.78)" mask="url(#cog-tour-spotlight-mask)" />

        {/* Marcos de luz alrededor de los focos activos */}
        {targetBoxes.map((b, i) => (
          <rect
            key={`rim-${b.id}`}
            x={b.x - pad}
            y={b.y - pad}
            width={b.w + pad * 2}
            height={b.h + pad * 2}
            rx={10}
            fill="none"
            stroke={i === 0 ? '#f59e0b' : '#ef4444'}
            strokeWidth={2}
            strokeDasharray={i === 0 ? undefined : '6 4'}
          />
        ))}

        {/* Arcos animados de sinergia entre unidades/paneles relacionados */}
        {step.links?.map((link, i) => {
          const from = boxMap.get(link.from);
          const to = boxMap.get(link.to);
          if (!from || !to) return null;
          const x1 = from.x + from.w / 2;
          const y1 = from.y + from.h / 2;
          const x2 = to.x + to.w / 2;
          const y2 = to.y + to.h / 2;
          const mx = (x1 + x2) / 2;
          const my = Math.min(y1, y2) - Math.min(90, Math.max(36, Math.abs(x2 - x1) * 0.2));
          return (
            <g key={`link-${i}`}>
              <path
                d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
                fill="none"
                stroke="#fbbf24"
                strokeWidth={2.5}
                strokeDasharray="7 5"
                markerEnd="url(#cog-synergy-arrow)"
              />
              {link.label && (
                <text
                  x={mx}
                  y={my - 6}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fill="#fef08a"
                  stroke="#120909"
                  strokeWidth="4"
                  paintOrder="stroke"
                >
                  {link.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Panel flotante del Cogitador que se desliza suavemente por toda la pantalla */}
      <div
        ref={cardRef}
        className="pointer-events-auto fixed left-0 top-0 z-[210] flex flex-col rounded-xl border border-amber-500/45 bg-[#160B0D]/95 p-4 text-slate-100 shadow-2xl"
        style={{
          width: cardW,
          maxHeight: 'calc(100vh - 24px)',
          transform: `translate3d(${Math.round(cardX)}px, ${Math.round(cardY)}px, 0)`,
          transition: 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Barra superior de capítulos */}
        <div className="mb-2.5 flex items-center gap-1 overflow-x-auto pb-1">
          {TOUR_CHAPTERS.map((label, ci) => {
            const firstIdx = steps.findIndex((s) => s.chapter === ci);
            if (firstIdx < 0) return null;
            const active = step.chapter === ci;
            return (
              <button
                key={label}
                onClick={() => setStepIdx(firstIdx)}
                className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  active ? 'bg-red-700 text-white' : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            );
          })}
          <button
            onClick={() => {
              hush();
              onClose();
            }}
            className="ml-auto shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-slate-400 hover:bg-white/10 hover:text-white"
            title={L('Salir del tutorial (Esc)', 'Exit tutorial (Esc)')}
          >
            ✕
          </button>
        </div>

        {/* Cabecera con el Cogitador animado */}
        <div className="mb-2 flex items-start gap-3">
          <div className={`shrink-0 ${cogSide === 'right' ? 'order-2' : ''}`}>
            <div className="rounded-lg border border-red-500/30 bg-black/50 p-1">
              <Cogitator
                mood={activeMood}
                talking={isSpeaking || loadingLesson || chatBusy}
                walking={walking}
                facing={cogSide === 'right' ? 'left' : 'right'}
                size={68}
              />
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono-num">
              <span>{profile.name}</span>
              <span aria-hidden="true">·</span>
              <span>{L('Paso', 'Step')} {stepIdx + 1}/{steps.length}</span>
              {activeLesson.fromAi && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300">DeepSeek</span>
                </>
              )}
              {voiceOk && voiceOn && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-red-300">Polly</span>
                </>
              )}
            </div>
            <h3 className="mt-0.5 font-display text-xl font-bold leading-tight text-slate-50 [text-wrap:balance]">
              {step.title}
            </h3>
          </div>
        </div>

        {/* Contenido scrollable: explicación, clave, reto práctico, micro-quiz y chat */}
        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1 text-sm leading-relaxed text-slate-200">
          {loadingLesson ? (
            <div className="space-y-1.5 py-1 text-xs text-slate-400">
              <div className="h-3 w-11/12 animate-pulse rounded bg-white/10" />
              <div className="h-3 w-full animate-pulse rounded bg-white/10" />
              <div className="h-3 w-4/5 animate-pulse rounded bg-white/10" />
            </div>
          ) : (
            <p className="whitespace-pre-line">{activeLesson.speech}</p>
          )}

          <div className="border-t border-white/10 pt-2 text-xs text-amber-200">
            <span className="font-semibold text-amber-400">{L('Clave táctica:', 'Tactical key:')} </span>
            {activeLesson.tip}
          </div>

          {step.gate && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                gateDone
                  ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200'
                  : 'border-amber-500/40 bg-amber-950/30 text-amber-100'
              }`}
            >
              {gateDone ? L('✔ Completado en la interfaz real. Puedes avanzar.', '✔ Completed on the real interface. You may proceed.') : `▶ ${L('Pruébalo ahora:', 'Try it now:')} ${step.gate.prompt}`}
            </div>
          )}

          {activeLesson.quiz && (
            <div className="space-y-1.5 rounded-lg border border-white/10 bg-black/35 p-2.5">
              <div className="text-xs font-semibold text-slate-100">{activeLesson.quiz.question}</div>
              <div className="space-y-1">
                {activeLesson.quiz.options.map((opt, oi) => {
                  const chosen = pickedOption === oi;
                  const isCorrect = oi === activeLesson.quiz!.correctIndex;
                  let cls = 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10';
                  if (pickedOption !== null) {
                    if (isCorrect) cls = 'border-emerald-500/70 bg-emerald-950/60 text-emerald-100';
                    else if (chosen) cls = 'border-red-500/70 bg-red-950/60 text-red-100';
                    else cls = 'border-white/5 bg-white/[0.02] text-slate-500';
                  }
                  return (
                    <button
                      key={oi}
                      onClick={() => {
                        setPickedOption(oi);
                        hush();
                        speak(
                          oi === activeLesson.quiz!.correctIndex
                            ? activeLesson.quiz!.rightReply
                            : activeLesson.quiz!.wrongReply,
                          'cogitador',
                        );
                      }}
                      className={`w-full rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {pickedOption !== null && (
                <div
                  className={`text-xs ${
                    pickedOption === activeLesson.quiz.correctIndex ? 'text-emerald-300' : 'text-red-300'
                  }`}
                >
                  {pickedOption === activeLesson.quiz.correctIndex
                    ? activeLesson.quiz.rightReply
                    : activeLesson.quiz.wrongReply}
                </div>
              )}
            </div>
          )}

          {chatOpen && (
            <div className="space-y-2 rounded-lg border border-white/10 bg-black/45 p-2.5">
              <div className="flex flex-wrap gap-1.5">
                {[
                  L('¿Por qué importa aquí?', 'Why does this matter here?'),
                  L('Dame un ejemplo práctico', 'Give me a practical example'),
                  L('¿Qué error debo evitar?', 'What mistake should I avoid?'),
                ].map((q) => (
                  <button
                    key={q}
                    onClick={() => void askQuestion(q)}
                    disabled={chatBusy}
                    className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10 disabled:opacity-40"
                  >
                    {q}
                  </button>
                ))}
              </div>
              {chatMsgs.length > 0 && (
                <div className="max-h-36 space-y-1.5 overflow-y-auto text-xs">
                  {chatMsgs.map((m, i) => (
                    <div
                      key={i}
                      className={
                        m.role === 'user'
                          ? 'ml-auto w-fit max-w-[85%] rounded-lg bg-white/15 px-2.5 py-1 text-slate-100'
                          : 'rounded-lg bg-red-950/50 px-2.5 py-1.5 text-red-100'
                      }
                    >
                      {m.content}
                    </div>
                  ))}
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void askQuestion();
                }}
                className="flex gap-1.5"
              >
                <input
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  placeholder={L('Pregunta sobre esta unidad o regla...', 'Ask about this unit or rule...')}
                  className="min-w-0 flex-1 rounded-md border border-white/15 bg-black/60 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  disabled={chatBusy || !chatDraft.trim()}
                  className="whitespace-nowrap shrink-0 rounded-md bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-40"
                >
                  {chatBusy ? L('Pensando', 'Thinking') : L('Enviar', 'Send')}
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Barra de controles */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2.5">
          <button
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            disabled={stepIdx === 0}
            className="whitespace-nowrap shrink-0 rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-35"
          >
            ← {L('Anterior', 'Prev')}
          </button>
          <button
            onClick={() => setChatOpen((v) => !v)}
            className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              chatOpen
                ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            {L('Preguntar', 'Ask')}
          </button>
          {voiceOk && (
            <button
              onClick={() => {
                if (isSpeaking) hush();
                else speak(`${step.title}. ${activeLesson.speech}`, 'cogitador');
              }}
              className="whitespace-nowrap shrink-0 rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              {isSpeaking ? L('Silenciar', 'Mute') : L('Repetir voz', 'Replay voice')}
            </button>
          )}
          <button
            onClick={() => setAutoAdvance((v) => !v)}
            className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              autoAdvance
                ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-200'
                : 'border-white/15 bg-white/5 text-slate-400 hover:bg-white/10'
            }`}
            title={L('Avanza automáticamente cuando termine de hablar', 'Advance automatically when speech finishes')}
          >
            {L('Auto-voz', 'Auto-voice')} {autoAdvance ? 'ON' : 'OFF'}
          </button>
          {isLast ? (
            <button
              onClick={() => {
                hush();
                onClose();
              }}
              className="ml-auto whitespace-nowrap shrink-0 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-black hover:bg-emerald-500"
            >
              {L('Jugar (consejos abajo)', 'Play (tips below)')}
            </button>
          ) : (
            <button
              onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
              className="ml-auto whitespace-nowrap shrink-0 rounded-md bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-500"
            >
              {L('Siguiente', 'Next')} →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
