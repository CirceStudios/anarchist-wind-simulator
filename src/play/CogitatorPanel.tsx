// Chat con la Comisaria Cogitador: comenta la partida por iniciativa propia (DeepSeek decide cuándo hablar) y te contesta.
import { useCallback, useEffect, useRef, useState } from 'react';
import { L, useLang } from '../i18n';
import { Ink, useInkQueue } from './Ink';
import { speak } from './voice';
import Cogitator from '../tutorial/Cogitator';
import type { Mood } from '../tutorial/scenes';
import { FRIENDLY_TEMPLATES } from './battle';
import { BattleMemory, cogitatorAvailable, matchup } from './cogitatorAI';
import { chat, ChatMsg, comment } from './enemyBrain';
import { advice } from './flow';
import { examOn, Freq, getFreq, grade, Moment, Question, questionFor, recordResult, setExam, setFreq, weakList } from './professor';
import { engagedWith, Game, hasLeader, members, objectiveOf, PHASE_NAME, squadEdge, squadOf, squads, statsOf, unitName, woundsLeft } from './game';

type Tone = 'now' | 'warn' | 'rule' | 'combo' | 'praise' | 'scold' | 'sim';
interface Tip {
  text: string;
  tone: Tone;
  title?: string;
}

const AREA_LABEL = (area: string) =>
  ({
    movimiento: L('movimiento', 'movement'),
    disparo: L('disparo', 'shooting'),
    carga: L('cargas', 'charges'),
    pactos: L('Pactos Oscuros', 'Dark Pacts'),
    cobertura: L('cobertura', 'cover'),
    objetivos: L('objetivos', 'objectives'),
    estratagemas: L('estratagemas', 'stratagems'),
  }[area] ?? area);

/** Recordatorios para la unidad seleccionada: primero lo urgente, luego sus reglas. */
export function unitTips(g: Game, sel: string | null): Tip[] {
  const out: Tip[] = [];
  const now = advice(g, sel);
  if (!sel) {
    if (now) out.push({ text: now, tone: 'now' });
    out.push({ text: L(`Tienes ${g.cp.P} PM. Haz clic en una unidad y te recuerdo sus trucos.`, `You have ${g.cp.P} CP. Click a unit and I will remind you of its tricks.`), tone: 'now' });
    return out;
  }
  const id = squadOf(g, sel);
  const u = g.units[id];
  if (!u) return out;
  if (now) out.push({ text: now, tone: 'now' });
  const crew = members(g, id);
  const s = statsOf(u);
  const total = crew.reduce((n, m) => n + m.max * statsOf(m).woundsPerModel, 0);
  const left = crew.reduce((n, m) => n + woundsLeft(g, m.id), 0);
  if (u.side === 'P' && left < total)
    out.push({ text: L(`Le quedan ${left} de ${total} heridas (${u.alive}/${u.max} miniaturas).`, `${left} of ${total} wounds remaining (${u.alive}/${u.max} models).`), tone: 'warn' });
  const foes = engagedWith(g, id);
  if (foes.length)
    out.push({
      text: L(`Trabada con ${foes.map(unitName).join(', ')}: solo dispara con pistolas; para irse tendrá que Retroceder.`, `Engaged with ${foes.map(unitName).join(', ')}: can only shoot Pistols; must Fall Back to leave.`),
      tone: 'warn',
    });
  if (objectiveOf(g, id))
    out.push({
      text: L(
        `Está sobre un objetivo: aporta OC ${s.oc * u.alive}${u.side === 'P' ? ' y tus ataques contra quien pise objetivo ganan +1 FP' : ''}.`,
        `On an objective: provides OC ${s.oc * u.alive}${u.side === 'P' ? ' and your attacks against targets on an objective gain +1 AP' : ''}.`,
      ),
      tone: 'now',
    });

  if (u.side !== 'P') {
    if (s.invuln) out.push({ text: L(`Tiene invulnerable ${s.invuln}+: el FP alto pierde valor contra ella.`, `Has a ${s.invuln}+ invulnerable save: high AP loses value against it.`), tone: 'rule' });
    if (hasLeader(u)) out.push({ text: L('Lleva un líder: con PRECISION (hacha del Master of Executions) puedes ir directo a por él.', 'Has an attached Leader: use PRECISION (Master of Executions axe) to snipe them directly.'), tone: 'combo' });
    return out;
  }
  for (const m of crew) {
    const t = FRIENDLY_TEMPLATES[m.id];
    if (!t) continue;
    const who = crew.length > 1 ? `${unitName(m.id)} · ` : '';
    const rules = (t.specialRules ?? []).filter((r) => !/PDF|Configuraci|Equipamiento|Loadout/i.test(r.name));
    for (const r of rules) out.push({ text: `${who}${r.name}: ${r.summary}`, tone: 'rule' });
    const key = (x: string) => x.split(/[:(]/)[0].trim().toLowerCase();
    const said = new Set(rules.map((r) => key(r.name)));
    for (const c of t.tacticalCombos ?? []) if (!said.has(key(c))) out.push({ text: `${who}${c}`, tone: 'combo' });
  }
  return out;
}

const AI_KEY = 'aw-cogitador-ia';

/** Texto con párrafos y **negritas**. */
export function Rich({ text, tail }: { text: string; tail?: React.ReactNode }) {
  const t = (text.match(/\*\*/g)?.length ?? 0) % 2 ? `${text}**` : text; // negrita a medio escribir
  const pars = t.split(/\n+/);
  return (
    <>
      {pars.map((par, i) => (
        <p key={i} className="mb-2 last:mb-0 [text-wrap:pretty] [hyphens:auto]">
          {par.split(/(\*\*[^*]+\*\*|\[COGITADOR:[^\]]+\])/g).map((bit, j) =>
            bit.startsWith('**') ? (
              <b key={j} className="text-fuchsia-200">
                {bit.slice(2, -2)}
              </b>
            ) : bit.startsWith('[COGITADOR:') ? (
              <span key={j} className="mx-0.5 rounded bg-white/15 px-1 font-mono text-[12px] text-white">
                {bit.slice(1, -1)}
              </span>
            ) : (
              bit
            )
          )}
          {i === pars.length - 1 ? tail : null}
        </p>
      ))}
    </>
  );
}

interface Msg extends ChatMsg {
  auto?: boolean; // comentario por iniciativa propia
  local?: boolean; // consejo fijo (sin IA)
  streaming?: boolean; // DeepSeek aún lo está escribiendo
  at?: string; // fase en la que se dijo (ronda|turno|fase): si la partida ya va por otra, no se pone voz
}

interface Props {
  g: Game;
  selected: string | null;
  mood: Mood;
  version: number;
  mem: BattleMemory;
  paused?: boolean;
}

/** Qué ha pasado desde la última vez, en una frase para la IA. */
function describe(g: Game, mem: BattleMemory, prev: { phase: string; turn: string; round: number; rolls: number; sel: string | null } | null, sel: string | null) {
  const out: string[] = [];
  if (g.over) out.push(L(`La partida ha terminado: ${g.over.reason}`, `The battle has ended: ${g.over.reason}`));
  if (!prev || prev.round !== g.round || prev.turn !== g.turn || prev.phase !== g.phase)
    out.push(L(`Empieza la fase de ${PHASE_NAME[g.phase] ?? g.phase} (ronda ${g.round}, turno ${g.turn === 'P' ? 'del cadete' : 'del rival'})`, `${PHASE_NAME[g.phase] ?? g.phase} phase begins (Round ${g.round}, ${g.turn === 'P' ? "cadet's" : "opponent's"} turn)`));
  if (prev && mem.rolls.length > prev.rolls) out.push(L(`Nuevas tiradas: ${mem.rolls.slice(prev.rolls - mem.rolls.length).map((r) => JSON.stringify(r)).join(' | ')}`, `New rolls: ${mem.rolls.slice(prev.rolls - mem.rolls.length).map((r) => JSON.stringify(r)).join(' | ')}`));
  if (prev && sel !== prev.sel && sel) out.push(L(`El cadete selecciona ${unitName(sel)}`, `The cadet selects ${unitName(sel)}`));
  return out.join('. ');
}

export default function CogitatorPanel({ g, selected, mood, mem, paused = false }: Props) {
  const lang = useLang();
  const [aiOn, setAiOn] = useState(() => localStorage.getItem(AI_KEY) !== 'off');
  const [avail, setAvail] = useState<boolean | null>(null);
  useEffect(() => {
    cogitatorAvailable().then(setAvail);
  }, []);
  const ai = aiOn && !!avail;

  const [msgs, setMsgs] = useState<Msg[]>([]);
  const msgsRef = useRef<Msg[]>([]);
  msgsRef.current = msgs;
  const push = (m: Msg) => setMsgs((xs) => [...xs, m]);
  const isUser = useCallback((i: number) => msgsRef.current[i]?.role === 'user', []);
  const ink = useInkQueue(msgs.length, isUser);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const [watching, setWatching] = useState(false);
  const bottom = useRef<HTMLDivElement | null>(null);
  useEffect(() => void bottom.current?.scrollIntoView({ block: 'end' }), [msgs, typing, watching]);
  // Voz: dice cada mensaje suyo cuando ya ha llegado entero y le toca escribirse
  const voiced = useRef(-1);
  useEffect(() => {
    const m = msgs[ink.cursor];
    if (paused || !m || m.role !== 'assistant' || m.streaming || voiced.current >= ink.cursor) return;
    voiced.current = ink.cursor;
    if (m.at && m.at !== liveKey.current) return; // llegó tarde: la partida ya va por otra fase (se lee, pero no se dice)
    speak(m.content, 'cogitador');
  }, [ink.cursor, msgs, paused]);
  const history = (): ChatMsg[] => msgsRef.current.filter((m) => !m.local && !m.streaming && m.content).map(({ role, content }) => ({ role, content }));

  // ── comentarios por iniciativa propia ──
  const sel = selected ? squadOf(g, selected) : null;
  const prev = useRef<{ phase: string; turn: string; round: number; rolls: number; sel: string | null } | null>(null);
  const busy = useRef(false);
  const spoken = useRef({ key: '', n: 0 }); // comentarios en la fase actual
  const trigger = `${g.round}|${g.turn}|${g.phase}|${mem.rolls.length}|${sel ?? '-'}|${g.over ? 1 : 0}`;
  // Sincronía en tiempo real: la fase que se ve AHORA y cuántas líneas lleva la partida
  const liveKey = useRef('');
  liveKey.current = `${g.round}|${g.turn}|${g.phase}`;
  const liveSaid = useRef(0);
  liveSaid.current = mem.said.length;
  const inflight = useRef<AbortController | null>(null);
  /** Una respuesta sirve si la partida sigue en la misma fase y no han pasado demasiadas cosas desde que se pidió. */
  const fresh = (key: string, said: number, slack: number) => liveKey.current === key && liveSaid.current - said <= slack;
  // Análisis al terminar cada fase (movimiento, disparo, carga, combate, despliegue): obligatorio y en cola
  const phaseStart = useRef<{ key: string; name: string; rolls: number }>({ key: '', name: '', rolls: 0 });
  const reviews = useRef<string[]>([]);
  const runReview = () => {
    if (busy.current || !reviews.current.length) return;
    const event = reviews.current.pop()!; // solo el más reciente: los anteriores ya no casan con la pantalla
    reviews.current = [];
    const key = liveKey.current;
    const said = liveSaid.current;
    busy.current = true;
    setWatching(true);
    comment(g, mem, history(), event, undefined, 0, undefined, true)
      .then((text) => {
        if (text && fresh(key, said, 6)) {
          push({ role: 'assistant', content: text, auto: true, at: key });
          mem.told.push(text.slice(0, 200));
          if (mem.told.length > 30) mem.told.splice(0, mem.told.length - 30);
        }
      })
      .catch(() => {})
      .finally(() => {
        busy.current = false;
        setWatching(false);
        runReview();
      });
  };
  useEffect(() => {
    if (!ai || paused) return;
    const key = `${g.round}|${g.turn}|${g.phase}`;
    const p = phaseStart.current;
    if (p.key && p.key !== key) inflight.current?.abort();
    if (p.key && p.key !== key && /^(DESPLIEGUE|MOVIMIENTO|DISPARO|CARGA|COMBATE)$/.test(p.key.split('|')[2])) {
      const rolls = mem.rolls.slice(p.rolls);
      reviews.current.push(
        L(
          `Termina la fase de ${p.name}. Tiradas de la fase: ${rolls.length ? rolls.join(' | ') : 'ninguna'}. Ahora empieza la fase de ${PHASE_NAME[g.phase] ?? g.phase} (ronda ${g.round}, turno ${g.turn === 'P' ? 'del cadete' : 'del rival'})${g.over ? `. PARTIDA TERMINADA: ${g.over.reason}` : ''}`,
          `${p.name} ends. Rolls in that phase: ${rolls.length ? rolls.join(' | ') : 'none'}. Now ${PHASE_NAME[g.phase] ?? g.phase} phase begins (Round ${g.round}, ${g.turn === 'P' ? "cadet's" : "opponent's"} turn)${g.over ? `. BATTLE ENDED: ${g.over.reason}` : ''}`,
        ),
      );
      runReview();
    }
    if (p.key !== key)
      phaseStart.current = {
        key,
        name: L(
          `${PHASE_NAME[g.phase] ?? g.phase} (ronda ${g.round}, turno ${g.turn === 'P' ? 'del cadete' : 'del rival'})`,
          `${PHASE_NAME[g.phase] ?? g.phase} (Round ${g.round}, ${g.turn === 'P' ? "cadet's" : "opponent's"} turn)`,
        ),
        rolls: mem.rolls.length,
      };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.round, g.turn, g.phase, g.over, ai, paused]);
  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => {
      const event = describe(g, mem, prev.current, sel);
      const snap = { phase: g.phase, turn: g.turn, round: g.round, rolls: mem.rolls.length, sel };
      if (!event || busy.current || reviews.current.length) return; // si está hablando, lo verá en el siguiente evento
      if (prev.current && (prev.current.phase !== g.phase || prev.current.turn !== g.turn || prev.current.round !== g.round)) {
        prev.current = snap; // el cambio de fase ya lo cubre el análisis
        return;
      }
      prev.current = snap;
      if (!ai) {
        // sin IA: consejo fijo de la unidad que seleccionas (sin repetirse)
        if (sel) {
          const tip = unitTips(g, sel).find((x) => !msgsRef.current.some((m) => m.content === x.text));
          if (tip) push({ role: 'assistant', content: tip.text, local: true });
        }
        return;
      }
      busy.current = true;
      setWatching(true);
      const extra = sel
        ? {
            unidad_seleccionada: unitName(sel),
            consejos_del_motor: unitTips(g, sel).map((x) => x.text),
            simulaciones_exactas: squads(g, g.units[sel].side === 'P' ? 'E' : 'P')
              .sort((x, y) => squadEdge(g, sel, x) - squadEdge(g, sel, y))
              .slice(0, 2)
              .map((foe) => {
                const m = matchup(g, sel, foe);
                return { ...m, disparo: m.disparo && { ...m.disparo, odds: undefined }, combate: m.combate && { ...m.combate, odds: undefined } };
              }),
          }
        : undefined;
      const phaseKey = `${g.round}|${g.turn}|${g.phase}`;
      if (spoken.current.key !== phaseKey) spoken.current = { key: phaseKey, n: 0 };
      const said = liveSaid.current;
      const ctrl = new AbortController();
      inflight.current = ctrl;
      comment(g, mem, history(), event, extra, spoken.current.n, ctrl.signal)
        .then((text) => {
          if (text && fresh(phaseKey, said, 3)) {
            spoken.current.n++;
            push({ role: 'assistant', content: text, auto: true, at: phaseKey });
            mem.told.push(text.slice(0, 200));
            if (mem.told.length > 30) mem.told.splice(0, mem.told.length - 30);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (inflight.current === ctrl) inflight.current = null;
          busy.current = false;
          setWatching(false);
          runReview(); // si se acumuló un balance mientras hablaba, va ahora
        });
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger, ai, paused]);

  // ── V5 · la profesora pregunta ──
  const [freq, setFreqS] = useState<Freq>(getFreq);
  const [exam, setExamS] = useState(examOn);
  const [question, setQuestion] = useState<Question | null>(null);
  const qRef = useRef<Question | null>(null);
  qRef.current = question;
  const asked = useRef({ turn: '', n: 0, round: 0, greeted: false });
  useEffect(() => {
    if (paused || freq === 'off' || g.over || g.cfg.film) return;
    const a = asked.current;
    if (!a.greeted) {
      a.greeted = true;
      const weak = weakList();
      if (weak.length)
        push({
          role: 'assistant',
          content: L(
            `Antes de empezar, cadete: en tu expediente tengo apuntados fallos en **${[...new Set(weak.map((w) => AREA_LABEL(w.area)))].join(', ')}**. Hoy te volveré a preguntar por ello hasta que lo domines.`,
            `Before we start, cadet: your dossier shows past errors in **${[...new Set(weak.map((w) => AREA_LABEL(w.area)))].join(', ')}**. I will quiz you on those today until you master them.`,
          ),
          local: true,
        });
    }
    let moment: Moment | null = null;
    const turnKey = `${g.round}|${g.turn}`;
    if (a.turn !== turnKey) {
      a.turn = turnKey;
      a.n = 0;
    }
    // debate al empezar cada ronda (con «muchas», cada ronda; con «pocas», en las rondas impares)
    if (g.phase === 'MANDO' && g.round >= 2 && a.round !== g.round && (freq === 'muchas' || g.round % 2 === 1)) {
      a.round = g.round;
      moment = 'ronda';
    } else if (g.turn === 'P' && a.n < (freq === 'muchas' ? 3 : 1)) {
      // con «pocas», el momento de la pregunta rota cada ronda (disparo, carga, movimiento…)
      const pref: Record<string, Moment> = { MOVIMIENTO: 'movimiento', DISPARO: 'disparo', CARGA: 'carga' };
      const m = pref[g.phase];
      const rot = (['disparo', 'carga', 'movimiento'] as Moment[])[g.round % 3];
      if (m && (freq === 'muchas' || m === rot || (m === 'disparo' && g.round === 1))) moment = m;
    }
    if (!moment) return;
    const q = questionFor(g, moment);
    if (!q) return;
    if (moment !== 'ronda') a.n++;
    if (qRef.current) push({ role: 'assistant', content: L('(La pregunta anterior queda sin contestar: seguimos.)', '(Previous question left unanswered: moving on.)'), local: true });
    setQuestion(q);
    push({ role: 'assistant', content: `❓ ${q.text}${exam ? L(' *(cuenta para el examen)*', ' *(counts toward exam)*') : ''}`, auto: true, at: `${g.round}|${g.turn}|${g.phase}` });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.round, g.turn, g.phase, freq, paused]);
  const answerQuestion = (q: Question, text: string) => {
    setQuestion(null);
    setTyping(true);
    grade(g, q, text, ai, true)
      .then((r) => {
        recordResult(r);
        push({ role: 'assistant', content: `${exam ? `📝 **${r.score}/10** · ` : ''}${r.text}` });
      })
      .finally(() => setTyping(false));
  };
  const skipQuestion = () => {
    setQuestion(null);
    push({ role: 'assistant', content: L('Pregunta saltada. Te la guardo para otro momento.', 'Question skipped. I will save it for another time.'), local: true });
  };

  const send = () => {
    const text = draft.trim();
    if (!text || typing) return;
    const next: Msg[] = [...msgsRef.current, { role: 'user', content: text }];
    setMsgs(next);
    setDraft('');
    if (qRef.current) {
      answerQuestion(qRef.current, text);
      return;
    }
    if (!avail) {
      push({ role: 'assistant', content: L('Sin conexión con mis cogitadores (falta la clave de DeepSeek). Solo puedo darte mis consejos fijos al seleccionar unidades.', 'No link to my cogitators (missing DeepSeek key). I can only give fixed tips when selecting units.'), local: true });
      return;
    }
    setTyping(true);
    const at = next.length;
    const setLast = (patch: Partial<Msg>) => setMsgs((xs) => xs.map((m, i) => (i === at ? { ...m, ...patch } : m)));
    let opened = false;
    chat(g, mem, next.filter((m) => !m.local).map(({ role, content }) => ({ role, content })), undefined, (soFar) => {
      if (!opened) {
        opened = true;
        setTyping(false);
        setMsgs((xs) => [...xs.slice(0, at), { role: 'assistant', content: soFar, streaming: true }]);
      } else setLast({ content: soFar });
    })
      .then((r) => (opened ? setLast({ content: r.trim(), streaming: false }) : push({ role: 'assistant', content: r.trim() })))
      .catch((e: unknown) => {
        const err = L(`⚠ Interferencia en el vox (${e instanceof Error ? e.message : 'sin conexión'}).`, `⚠ Vox interference (${e instanceof Error ? e.message : 'offline'}).`);
        if (opened) setLast({ streaming: false });
        else push({ role: 'assistant', content: err, local: true });
      })
      .finally(() => setTyping(false));
  };
  // plegado: una línea con su último mensaje y el tablero gana alto; si te pregunta algo, se despliega sola
  const [folded, setFolded] = useState(() => localStorage.getItem('aw-chat-plegado') === 'si');
  const fold = (v: boolean) => {
    setFolded(v);
    localStorage.setItem('aw-chat-plegado', v ? 'si' : 'no');
  };
  useEffect(() => {
    if (question) setFolded(false);
  }, [question]);
  const lastSaid = [...msgs].reverse().find((m) => m.role === 'assistant' && m.content)?.content.replace(/[*_#>`]/g, '');
  const toggleAi = () => {
    const v = !aiOn;
    setAiOn(v);
    localStorage.setItem(AI_KEY, v ? 'on' : 'off');
  };

  return (
    <section
      className={`flex flex-col overflow-hidden rounded-xl border border-fuchsia-400/50 bg-gradient-to-b from-[#1a0b24] to-[#0f0716] text-white ${folded ? '' : 'h-[34vh] min-h-[180px] lg:h-[24vh]'}`}
    >
      <div className={`flex items-center gap-2 bg-fuchsia-950/50 px-2 py-0.5 ${folded ? '' : 'border-b border-fuchsia-400/30'}`}>
        <Avatar mood={mood} talking={typing || watching} d={folded ? 26 : 34} ring="ring-2 ring-fuchsia-300" />
        <div className="shrink-0 font-display text-sm font-bold uppercase tracking-widest text-white">{L('Comisaria Cogitador', 'Commissar Cogitator')}</div>
        {folded ? (
          <div className="min-w-0 flex-1 truncate text-[13px] text-fuchsia-100/90" title={lastSaid}>
            {typing ? L('escribiendo…', 'typing…') : (lastSaid ?? L('observando la partida…', 'watching the battle…'))}
          </div>
        ) : (
          <div className="text-[11px] text-fuchsia-200/70">
            {typing
              ? L('escribiendo…', 'typing…')
              : watching
              ? L('observando la partida…', 'watching the battle…')
              : ai
              ? L('en línea · comenta la partida', 'online · live commentary')
              : avail === false
              ? L('sin IA · consejos fijos', 'no AI · fixed tips')
              : L('IA en pausa', 'AI paused')}
          </div>
        )}
        {!g.cfg.film && (
          <select
            value={freq}
            onChange={(e) => {
              const f = e.target.value as Freq;
              setFreqS(f);
              setFreq(f);
              if (f === 'off') setQuestion(null);
            }}
            title={L('Cuántas preguntas te hace la profesora durante la partida', 'How many questions your mentor asks during the game')}
            className={`${folded ? 'hidden ' : ''}ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-fuchsia-100 outline-none`}
          >
            <option value="off">{L('❓ sin preguntas', '❓ no questions')}</option>
            <option value="pocas">{L('❓ pocas preguntas', '❓ few questions')}</option>
            <option value="muchas">{L('❓ muchas preguntas', '❓ many questions')}</option>
          </select>
        )}
        {!g.cfg.film && freq !== 'off' && !folded && (
          <button
            onClick={() => {
              setExamS(!exam);
              setExam(!exam);
            }}
            title={L('Modo examen: puntúa tus respuestas y te da una nota por áreas al final', 'Exam mode: grades your answers and gives an area breakdown at the end')}
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${exam ? 'bg-amber-400 text-black' : 'bg-white/10 text-fuchsia-200/60'}`}
          >
            🎓 {L('Examen', 'Exam')} {exam ? 'ON' : 'OFF'}
          </button>
        )}
        {avail && !folded && (
          <button
            onClick={toggleAi}
            title={aiOn ? L('Comenta y contesta con DeepSeek: clic para pausarla', 'DeepSeek live commentary & chat: click to pause') : L('Activar la IA (DeepSeek)', 'Enable AI (DeepSeek)')}
            className={`${g.cfg.film ? 'ml-auto ' : ''}rounded-full px-2 py-0.5 text-[11px] font-bold ${aiOn ? 'bg-fuchsia-500 text-white' : 'bg-white/10 text-fuchsia-200/60'}`}
          >
            🧠 {L('IA', 'AI')} {aiOn ? 'ON' : 'OFF'}
          </button>
        )}
        <button
          onClick={() => fold(!folded)}
          className={`${folded ? 'ml-auto ' : ''}shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-bold text-fuchsia-100 hover:bg-white/20`}
          title={folded ? L('Desplegar el chat', 'Expand chat') : L('Plegar el chat: el tablero se hace más grande', 'Collapse chat: gives more room to the board')}
        >
          {folded ? L('▴ Desplegar', '▴ Expand') : L('▾ Plegar', '▾ Collapse')}
        </button>
      </div>
      <div lang={lang} hidden={folded} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-2.5 text-[14px] leading-[1.6] tracking-[0.005em]">
        {!msgs.length && (
          <Bubble mood={mood}>
            {L(
              'Aquí me tienes, cadete. Comentaré la partida cuando haya algo que merezca la pena, y puedes preguntarme lo que quieras: reglas, qué hacer ahora o que te simule un choque.',
              'Here I am, cadet. I will chime in whenever something merits comment, and you can ask me anything: rules, what to do next, or to simulate a clash.',
            )}
          </Bubble>
        )}
        {msgs.map((m, i) =>
          i > ink.cursor ? null : m.role === 'user' ? (
            <div key={i} className="ml-auto w-fit max-w-[75%] rounded-2xl rounded-br-sm bg-white px-3 py-1.5 text-slate-900">
              {m.content}
            </div>
          ) : (
            <Bubble key={i} mood={mood} dim={m.local}>
              {i < ink.cursor ? <Rich text={m.content} /> : <Ink text={m.content} streaming={m.streaming} hurry={ink.hurry} onDone={ink.advance} render={(dry, wet) => <Rich text={dry} tail={wet} />} />}
            </Bubble>
          )
        )}
        {(typing || watching) && (
          <Bubble mood={mood}>
            <span className="pl-breath text-fuchsia-200">{typing ? L('⚙ tecleando…', '⚙ typing…') : L('⚙ observa el campo de batalla…', '⚙ scanning the battlefield…')}</span>
          </Bubble>
        )}
        <div ref={bottom} />
      </div>
      {question && !folded && (
        <div className="flex items-center gap-2 border-t border-amber-400/40 bg-amber-500/10 px-3 py-1 text-[12px] text-amber-100">
          <span className="pl-breath">{L('❓ Te ha hecho una pregunta: contéstale aquí abajo', '❓ She asked you a question: answer below')}</span>
          <button onClick={skipQuestion} className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[11px] hover:bg-white/20">
            {L('Saltar pregunta', 'Skip question')}
          </button>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className={`${folded ? 'hidden' : 'flex'} gap-1.5 border-t border-fuchsia-400/30 bg-black/20 p-1.5`}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          placeholder={question ? L('Tu respuesta (y por qué)…', 'Your answer (and why)…') : L('Escribe a tu comisaria…', 'Write to your commissar…')}
          className="flex-1 rounded-full bg-white/10 px-3 py-1.5 text-sm text-white placeholder:text-fuchsia-200/50 outline-none ring-1 ring-fuchsia-400/30 focus:ring-fuchsia-300"
        />
        <button disabled={typing || !draft.trim()} className="rounded-full bg-fuchsia-500 px-4 text-sm font-bold text-white hover:bg-fuchsia-400 disabled:opacity-40">
          ➤
        </button>
      </form>
    </section>
  );
}

/** Mensaje suyo, con su avatar. */
function Bubble({ mood, dim, children }: { mood: Mood; dim?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex max-w-[min(88%,62rem)] items-end gap-2">
      <Avatar mood={mood} d={30} ring="ring-1 ring-fuchsia-300/70" />
      <div className={`rounded-2xl rounded-bl-sm px-4 py-2 ${dim ? 'bg-fuchsia-900/50 text-fuchsia-100/90' : 'bg-fuchsia-700/80 text-white'}`}>{children}</div>
    </div>
  );
}

/** Avatar circular: la pantalla del Cogitador recortada. */
export function Avatar({ mood, talking = false, d, ring }: { mood: Mood; talking?: boolean; d: number; ring: string }) {
  const size = Math.round((d * 120) / 62);
  const k = size / 120;
  return (
    <div className={`relative shrink-0 overflow-hidden rounded-full bg-[#2a1d18] ${ring}`} style={{ width: d, height: d }}>
      <div className="absolute" style={{ left: d / 2 - 60 * k, top: d / 2 - 47 * k }}>
        <Cogitator mood={mood} talking={talking} walking={false} facing="right" size={size} />
      </div>
    </div>
  );
}
