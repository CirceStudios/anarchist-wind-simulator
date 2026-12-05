// El Cogitador en su propio panel: análisis extenso de lo que pasa en el mapa, simulaciones de combate y chat.
import { useEffect, useMemo, useRef, useState } from 'react';
import Cogitator from '../tutorial/Cogitator';
import type { Mood } from '../tutorial/scenes';
import { FRIENDLY_TEMPLATES } from './battle';
import { AiReply, askCogitator, BattleMemory, cogitatorAvailable, matchup, simulate, snapshot } from './cogitatorAI';
import { chat, ChatMsg } from './enemyBrain';
import { advice } from './flow';
import { engagedWith, Game, hasLeader, members, objectiveOf, squadEdge, squadOf, squads, statsOf, unitName, woundsLeft } from './game';

type Tone = 'now' | 'warn' | 'rule' | 'combo' | 'praise' | 'scold' | 'sim';
interface Tip {
  text: string;
  tone: Tone;
  title?: string;
}

/** Recordatorios para la unidad seleccionada: primero lo urgente, luego sus reglas. */
export function unitTips(g: Game, sel: string | null): Tip[] {
  const out: Tip[] = [];
  const now = advice(g, sel);
  if (!sel) {
    if (now) out.push({ text: now, tone: 'now' });
    out.push({ text: `Tienes ${g.cp.P} PM. Haz clic en una unidad y te recuerdo sus trucos.`, tone: 'now' });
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
  if (u.side === 'P' && left < total) out.push({ text: `Le quedan ${left} de ${total} heridas (${u.alive}/${u.max} miniaturas).`, tone: 'warn' });
  const foes = engagedWith(g, id);
  if (foes.length) out.push({ text: `Trabada con ${foes.map(unitName).join(', ')}: solo dispara con pistolas; para irse tendrá que Retroceder.`, tone: 'warn' });
  if (objectiveOf(g, id)) out.push({ text: `Está sobre un objetivo: aporta OC ${s.oc * u.alive}${u.side === 'P' ? ' y tus ataques contra quien pise objetivo ganan +1 FP' : ''}.`, tone: 'now' });

  if (u.side !== 'P') {
    if (s.invuln) out.push({ text: `Tiene invulnerable ${s.invuln}+: el FP alto pierde valor contra ella.`, tone: 'rule' });
    if (hasLeader(u)) out.push({ text: 'Lleva un líder: con PRECISION (hacha del Master of Executions) puedes ir directo a por él.', tone: 'combo' });
    return out;
  }
  for (const m of crew) {
    const t = FRIENDLY_TEMPLATES[m.id];
    if (!t) continue;
    const who = crew.length > 1 ? `${unitName(m.id)} · ` : '';
    const rules = (t.specialRules ?? []).filter((r) => !/PDF|Configuraci|Equipamiento/i.test(r.name));
    for (const r of rules) out.push({ text: `${who}${r.name}: ${r.summary}`, tone: 'rule' });
    // combos que no repitan una regla ya dicha
    const key = (x: string) => x.split(/[:(]/)[0].trim().toLowerCase();
    const said = new Set(rules.map((r) => key(r.name)));
    for (const c of t.tacticalCombos ?? []) if (!said.has(key(c))) out.push({ text: `${who}${c}`, tone: 'combo' });
  }
  return out;
}

const STYLE: Record<Tone, string> = {
  now: 'border-emerald-400/50 bg-emerald-950/40',
  warn: 'border-orange-400/60 bg-orange-950/30',
  rule: 'border-slate-500/50 bg-slate-900/50',
  combo: 'border-purple-400/50 bg-purple-950/30',
  praise: 'border-amber-400/60 bg-amber-950/30',
  scold: 'border-red-500/60 bg-red-950/30',
  sim: 'border-fuchsia-400/60 bg-gradient-to-b from-fuchsia-950/40 to-black/40',
};
const ICON: Record<Tone, string> = { now: '💡', warn: '⚠', rule: '📜', combo: '✦', praise: '🏆', scold: '☠', sim: '⚔' };
const LABEL: Record<Tone, string> = { now: 'Consejo', warn: 'Peligro', rule: 'Regla', combo: 'Sinergia', praise: 'Acierto', scold: 'Error', sim: 'Simulación de combate' };
const AI_KEY = 'aw-cogitador-ia';

/** Texto con párrafos y **negritas**. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n{1,}/).map((par, i) => (
        <p key={i} className="mb-2 last:mb-0">
          {par.split(/(\*\*[^*]+\*\*|\[COGITADOR:[^\]]+\])/g).map((bit, j) =>
            bit.startsWith('**') ? (
              <b key={j} className="text-white">
                {bit.slice(2, -2)}
              </b>
            ) : bit.startsWith('[COGITADOR:') ? (
              <span key={j} className="mx-0.5 rounded bg-emerald-500/20 px-1 font-mono text-[12px] text-emerald-300">
                {bit.slice(1, -1)}
              </span>
            ) : (
              bit
            )
          )}
        </p>
      ))}
    </>
  );
}

interface Props {
  g: Game;
  selected: string | null;
  mood: Mood;
  version: number;
  mem: BattleMemory;
}

type Tab = 'analisis' | 'sim' | 'chat';

export default function CogitatorPanel({ g, selected, mood, version, mem }: Props) {
  const [tab, setTab] = useState<Tab>('analisis');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tips = useMemo(() => unitTips(g, selected), [g, selected, version, g.phase, g.round]);

  // ── análisis con IA ──
  const [aiOn, setAiOn] = useState(() => localStorage.getItem(AI_KEY) !== 'off');
  const [avail, setAvail] = useState<boolean | null>(null);
  const [reply, setReply] = useState<AiReply | null>(null);
  const [thinking, setThinking] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => {
    cogitatorAvailable().then(setAvail);
  }, []);
  const ai = aiOn && !!avail;
  const trigger = `${selected ?? '-'}|${g.round}|${g.turn}|${g.phase}|${mem.rolls.length}|${g.over ? 1 : 0}`;
  useEffect(() => {
    if (!ai || g.over) return;
    const t = setTimeout(() => {
      abort.current?.abort();
      const ctrl = new AbortController();
      abort.current = ctrl;
      setThinking(true);
      askCogitator(snapshot(g, selected, mem, unitTips(g, selected).map((x) => x.text)), ctrl.signal)
        .then((r) => {
          if (ctrl.signal.aborted) return;
          setReply(r);
          setErr(null);
          mem.told.push(...r.bubbles.map((b) => (b.title ? `${b.title}: ` : '') + b.text.slice(0, 200)));
          if (mem.told.length > 30) mem.told.splice(0, mem.told.length - 30);
          mem.later = r.later;
        })
        .catch((e: unknown) => {
          if (!ctrl.signal.aborted) setErr(e instanceof Error ? e.message : 'sin conexión');
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setThinking(false);
        });
    }, 1600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger, ai]);
  useEffect(() => () => abort.current?.abort(), []);
  const toggleAi = () => {
    const v = !aiOn;
    setAiOn(v);
    localStorage.setItem(AI_KEY, v ? 'on' : 'off');
    if (!v) abort.current?.abort();
  };

  // ── simulación de combate ──
  const sel = selected ? squadOf(g, selected) : null;
  const foes = sel ? squads(g, g.units[sel].side === 'P' ? 'E' : 'P').sort((x, y) => squadEdge(g, sel, x) - squadEdge(g, sel, y)) : [];
  const [vs, setVs] = useState<string | null>(null);
  const target = vs && foes.includes(vs) ? vs : foes[0] ?? null;
  const [simText, setSimText] = useState<string | null>(null);
  const [simBusy, setSimBusy] = useState(false);
  const runSim = () => {
    if (!sel || !target || simBusy) return;
    setSimBusy(true);
    setSimText(null);
    simulate(g, sel, target, mem)
      .then(setSimText)
      .catch((e: unknown) => setSimText(`⚠ Interferencia en el vox (${e instanceof Error ? e.message : 'sin conexión'}).`))
      .finally(() => setSimBusy(false));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mu = useMemo(() => (sel && target ? { a: matchup(g, sel, target), b: matchup(g, target, sel) } : null), [g, sel, target, version]);

  // ── chat ──
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const bottom = useRef<HTMLDivElement | null>(null);
  useEffect(() => bottom.current?.scrollIntoView({ block: 'end' }), [msgs, typing, tab]);
  const sendChat = () => {
    const text = draft.trim();
    if (!text || typing) return;
    const next: ChatMsg[] = [...msgs, { role: 'user', content: text }];
    setMsgs(next);
    setDraft('');
    setTyping(true);
    chat(g, mem, next)
      .then((r) => setMsgs((m) => [...m, { role: 'assistant', content: r.trim() }]))
      .catch((e: unknown) => setMsgs((m) => [...m, { role: 'assistant', content: `⚠ Interferencia en el vox (${e instanceof Error ? e.message : 'sin conexión'}).` }]))
      .finally(() => setTyping(false));
  };

  const sections: Tip[] = ai && reply ? reply.bubbles : tips;
  const face: Mood = ai && reply ? reply.mood : mood;

  return (
    <section className="flex h-[52vh] min-h-[420px] flex-col overflow-hidden rounded-xl border-2 border-emerald-500/40 bg-[#07110b]">
      <div className="flex items-center gap-3 border-b border-emerald-500/30 bg-black/40 px-3 py-2">
        <Cogitator mood={face} talking={thinking || typing || simBusy} walking={false} facing="right" size={64} />
        <div className="min-w-0 flex-1">
          <div className="font-display text-lg font-bold uppercase leading-tight tracking-widest text-emerald-300">Comisaria Cogitador</div>
          <div className="text-[11px] text-emerald-200/60">{thinking ? '⚙ analizando el campo de batalla…' : sel ? `Pizarra de guerra · ${unitName(sel)}` : 'Pizarra de guerra · visión general'}</div>
        </div>
        {avail && (
          <button onClick={toggleAi} title={aiOn ? 'Piensa con DeepSeek: clic para volver a los consejos fijos' : 'Activar la IA (DeepSeek)'} className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${aiOn ? 'bg-emerald-600 text-black' : 'bg-white/10 text-slate-400'}`}>
            🧠 IA {aiOn ? 'ON' : 'OFF'}
          </button>
        )}
      </div>
      <div className="mx-auto flex w-full max-w-2xl border-b border-emerald-500/20 text-sm">
        {(
          [
            ['analisis', '📡 Análisis'],
            ['sim', '⚔ Simulación'],
            ['chat', '💬 Chat'],
          ] as [Tab, string][]
        ).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`flex-1 px-2 py-1.5 font-semibold ${tab === k ? 'border-b-2 border-emerald-400 text-emerald-200' : 'text-slate-500 hover:text-slate-300'}`}>
            {l}
          </button>
        ))}
      </div>

      {tab === 'analisis' && (
        <div className="flex-1 overflow-y-auto p-3 text-[14px] leading-relaxed text-slate-200">
          {thinking && <div className="pl-breath mb-2 text-center text-[12px] text-emerald-300">⚙ La comisaria estudia el mapa…</div>}
          <div className="gap-3 md:columns-2 2xl:columns-3">
          {sections.map((t, i) => (
            <div key={`${t.title ?? ''}${i}${t.text.slice(0, 20)}`} className={`cog-bubble mb-3 break-inside-avoid rounded-xl border p-3 ${STYLE[t.tone]} ${thinking ? 'opacity-60' : ''}`} style={{ animationDelay: `${i * 150}ms` }}>
              <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {ICON[t.tone]} {t.title ?? LABEL[t.tone]}
              </div>
              <Rich text={t.text} />
            </div>
          ))}
          </div>
          {ai && err && <div className="rounded-lg bg-red-950/70 px-2 py-1 text-[11px] text-red-200">Sin conexión con DeepSeek ({err}). Te dejo mis consejos de siempre.</div>}
          {!ai && avail === false && <div className="text-[11px] text-slate-500">Sin la clave de DeepSeek uso mis consejos fijos.</div>}
        </div>
      )}

      {tab === 'sim' && (
        <div className="flex-1 overflow-y-auto p-3 text-[13.5px] leading-relaxed text-slate-200">
          {!sel ? (
            <div className="text-slate-400">Selecciona una unidad en el tablero (tuya o del rival) y te simulo su choque contra quien quieras.</div>
          ) : (
            <>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <b className="text-red-200">{unitName(sel)}</b> contra
                <select value={target ?? ''} onChange={(e) => setVs(e.target.value)} className="rounded bg-black/60 px-2 py-1 text-sm ring-1 ring-white/15">
                  {foes.map((f) => (
                    <option key={f} value={f}>
                      {unitName(f)} ({squadEdge(g, sel, f).toFixed(0)}")
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 lg:grid-cols-[400px_minmax(0,1fr)]">
                <div>
                  {mu && <MatchupTable a={mu.a} b={mu.b} />}
                  <button onClick={runSim} disabled={simBusy || !avail} className="mt-3 w-full rounded-lg bg-fuchsia-700 px-4 py-2 font-bold text-white hover:bg-fuchsia-600 disabled:opacity-50">
                    {simBusy ? '⚙ Simulando el choque…' : '⚔ Simular el combate'}
                  </button>
                </div>
                <div>
                  {simText ? (
                    <div className="cog-bubble rounded-xl border border-fuchsia-400/50 bg-black/40 p-4 text-[14px]">
                      <Rich text={simText} />
                    </div>
                  ) : (
                    <div className="flex h-full min-h-[120px] items-center justify-center rounded-xl border border-dashed border-fuchsia-400/30 p-4 text-center text-slate-500">
                      {simBusy ? '⚙ La comisaria proyecta el choque en sus cogitadores…' : 'Pulsa «Simular el combate» y te narro el choque golpe a golpe, con las cifras exactas del motor.'}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'chat' && (
        <>
          <div className="mx-auto w-full max-w-4xl flex-1 space-y-2 overflow-y-auto p-3 text-[14px] leading-relaxed">
            {!msgs.length && <div className="text-slate-400">Pregúntame lo que quieras, cadete: qué hacer ahora, una regla, por qué hice tal jugada, o pídeme que simule un choque. Tu maestra (y enemiga) te escucha.</div>}
            {msgs.map((m, i) => (
              <div key={i} className={`max-w-[80%] rounded-xl px-3 py-2 ${m.role === 'user' ? 'ml-auto bg-red-900/60 text-red-50' : 'bg-emerald-950/80 text-emerald-50'}`}>
                <Rich text={m.content} />
              </div>
            ))}
            {typing && <div className="pl-breath text-emerald-300">⚙ la comisaria teclea…</div>}
            <div ref={bottom} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendChat();
            }}
            className="mx-auto flex w-full max-w-4xl gap-1.5 border-t border-emerald-500/30 p-2"
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              placeholder="Escribe a tu comisaria…"
              className="flex-1 rounded-lg bg-black/60 px-2.5 py-1.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-500"
            />
            <button disabled={typing || !draft.trim() || !avail} className="rounded-lg bg-emerald-600 px-3 text-sm font-bold text-black disabled:opacity-40">
              ➤
            </button>
          </form>
        </>
      )}
    </section>
  );
}

/** Cifras exactas del choque, calculadas por el motor (no por la IA). */
function MatchupTable({ a, b }: { a: ReturnType<typeof matchup>; b: ReturnType<typeof matchup> }) {
  const row = (label: string, x: ReturnType<typeof matchup>['disparo']) =>
    x ? (
      <div className="rounded-lg bg-white/[0.04] p-2">
        <div className="text-[11px] font-bold uppercase text-slate-400">{label}</div>
        <div className="mt-0.5 flex flex-wrap gap-x-3 text-[12.5px]">
          <span>💥 {x.danio_esperado} daño</span>
          <span>☠ {x.bajas_esperadas} bajas</span>
          <span className="text-amber-300">{x.prob_aniquilar} aniquilar</span>
        </div>
        <KillBars p={x.odds.killDist} />
      </div>
    ) : (
      <div className="rounded-lg bg-white/[0.02] p-2 text-[11px] text-slate-500">{label}: fuera de alcance / sin armas</div>
    );
  return (
    <div className="grid gap-1.5">
      <div className="text-[11px] text-slate-500">Cifras exactas del motor · distancia {a.distancia} · carga: {a.carga}</div>
      {row(`🎯 ${a.atacante} dispara`, a.disparo)}
      {row(`⚔ ${a.atacante} en combate`, a.combate)}
      {row(`🎯 ${b.atacante} responde a tiros`, b.disparo)}
      {row(`⚔ ${b.atacante} en combate`, b.combate)}
    </div>
  );
}

function KillBars({ p }: { p: number[] }) {
  const max = Math.max(...p, 0.0001);
  return (
    <div className="mt-1 flex h-8 items-end gap-0.5">
      {p.map((x, k) => (
        <div key={k} className="flex flex-1 flex-col items-center justify-end" title={`${k} bajas: ${Math.round(x * 100)}%`}>
          <div className="w-full rounded-t bg-emerald-500/70" style={{ height: `${(x / max) * 24}px`, minHeight: x > 0 ? 1 : 0 }} />
          <div className="text-[8px] text-slate-500">{k}</div>
        </div>
      ))}
    </div>
  );
}
