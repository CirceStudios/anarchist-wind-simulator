// El Cogitador, abajo a la derecha: bocadillos con lo importante de la unidad seleccionada.
import { useEffect, useMemo, useRef, useState } from 'react';
import Cogitator from '../tutorial/Cogitator';
import type { Mood } from '../tutorial/scenes';
import { FRIENDLY_TEMPLATES } from './battle';
import { AiReply, askCogitator, BattleMemory, cogitatorAvailable, snapshot } from './cogitatorAI';
import { chat, ChatMsg } from './enemyBrain';
import { advice } from './flow';
import { engagedWith, Game, hasLeader, members, objectiveOf, squadOf, statsOf, unitName, woundsLeft } from './game';

type Tone = 'now' | 'warn' | 'rule' | 'combo' | 'praise' | 'scold';
interface Tip {
  text: string;
  tone: Tone;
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
  now: 'border-emerald-400/60 bg-[#0d1a12] text-emerald-100',
  warn: 'border-orange-400/60 bg-[#1f140b] text-orange-100',
  rule: 'border-slate-500/60 bg-[#12161c] text-slate-100',
  combo: 'border-purple-400/60 bg-[#170f1f] text-purple-100',
  praise: 'border-amber-400/70 bg-[#1f1a0b] text-amber-100',
  scold: 'border-red-500/70 bg-[#1f0b0d] text-red-100',
};
const ICON: Record<Tone, string> = { now: '💡', warn: '⚠', rule: '📜', combo: '✦', praise: '🏆', scold: '☠' };
const AI_KEY = 'aw-cogitador-ia';
const SHOWN = 3;

interface Props {
  g: Game;
  selected: string | null;
  mood: Mood;
  version: number;
  mem: BattleMemory;
  hidden?: boolean;
}

export default function CogitatorCorner({ g, selected, mood, version, mem, hidden }: Props) {
  const [open, setOpen] = useState(true);
  const [page, setPage] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tips = useMemo(() => unitTips(g, selected), [g, selected, version, g.phase, g.round]);
  useEffect(() => setPage(0), [selected]);

  // ── IA (DeepSeek) ──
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
  // cuándo vuelve a pensar: cambia la selección, la fase, el turno o llega una tirada nueva
  const trigger = `${selected ?? '-'}|${g.round}|${g.turn}|${g.phase}|${mem.rolls.length}|${g.over ? 1 : 0}`;
  useEffect(() => {
    if (!ai || g.over) return;
    const t = setTimeout(() => {
      abort.current?.abort();
      const ctrl = new AbortController();
      abort.current = ctrl;
      setThinking(true);
      const snap = snapshot(g, selected, mem, unitTips(g, selected).map((x) => x.text));
      askCogitator(snap, ctrl.signal)
        .then((r) => {
          if (ctrl.signal.aborted) return;
          setReply(r);
          setErr(null);
          mem.told.push(...r.bubbles.map((b) => b.text));
          if (mem.told.length > 30) mem.told.splice(0, mem.told.length - 30);
          mem.later = r.later;
          setOpen(true);
        })
        .catch((e: unknown) => {
          if (!ctrl.signal.aborted) setErr(e instanceof Error ? e.message : 'sin conexión');
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setThinking(false);
        });
    }, 1400); // espera a que te decidas (y agrupa las tiradas seguidas del rival)
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger, ai]);
  useEffect(() => () => abort.current?.abort(), []);

  // los bocadillos locales van saltando: cada 7 s, los siguientes
  // ── chat con el Cogitador ──
  const [chatOpen, setChatOpen] = useState(false);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const bottom = useRef<HTMLDivElement | null>(null);
  useEffect(() => bottom.current?.scrollIntoView({ block: 'end' }), [msgs, typing, chatOpen]);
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

  const local = !ai || (!reply && !thinking);
  useEffect(() => {
    if (!open || !local || tips.length <= SHOWN) return;
    const t = setInterval(() => setPage((p) => p + 1), 7000);
    return () => clearInterval(t);
  }, [open, local, tips.length, selected]);
  const pages = Math.max(1, Math.ceil(tips.length / SHOWN));
  const start = (page % pages) * SHOWN;
  const shown: Tip[] = ai && reply ? reply.bubbles : tips.slice(start, start + SHOWN);
  const face: Mood = ai && reply ? reply.mood : mood;
  const toggleAi = () => {
    const v = !aiOn;
    setAiOn(v);
    localStorage.setItem(AI_KEY, v ? 'on' : 'off');
    if (!v) abort.current?.abort();
  };
  return (
    <div className={`pointer-events-none fixed bottom-3 right-3 z-40 flex max-w-[360px] flex-col items-end gap-2 ${hidden ? 'hidden' : ''}`}>
      {chatOpen && (
        <div className="pointer-events-auto flex h-[420px] w-[360px] flex-col overflow-hidden rounded-2xl border border-emerald-500/50 bg-[#07110b]/95 shadow-2xl backdrop-blur">
          <div className="flex items-center justify-between border-b border-emerald-500/30 px-3 py-2">
            <div className="font-display text-sm font-bold uppercase tracking-widest text-emerald-300">Vox · Comisaria Cogitador</div>
            <button onClick={() => setChatOpen(false)} className="text-slate-400 hover:text-white">✕</button>
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-[13px] leading-snug">
            {!msgs.length && <div className="text-slate-400">Pregúntame lo que quieras, cadete: qué hacer ahora, una regla, por qué hice tal jugada… Tu maestra (y enemiga) te escucha.</div>}
            {msgs.map((m, i) => (
              <div key={i} className={`max-w-[85%] whitespace-pre-line rounded-xl px-3 py-1.5 ${m.role === 'user' ? 'ml-auto bg-red-900/60 text-red-50' : 'bg-emerald-950/80 text-emerald-100'}`}>
                {m.content}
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
            className="flex gap-1.5 border-t border-emerald-500/30 p-2"
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              placeholder="Escribe a tu comisaria…"
              className="flex-1 rounded-lg bg-black/60 px-2.5 py-1.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-500"
            />
            <button disabled={typing || !draft.trim()} className="rounded-lg bg-emerald-600 px-3 text-sm font-bold text-black disabled:opacity-40">
              ➤
            </button>
          </form>
        </div>
      )}
      {open && thinking && !chatOpen && (
        <div className="cog-bubble pointer-events-auto rounded-2xl border border-emerald-400/40 bg-black/80 px-3 py-1.5 text-[12px] text-emerald-300">
          <span className="pl-breath">⚙ el Cogitador cavila…</span>
        </div>
      )}
      {open &&
        !chatOpen &&
        shown.map((t, i) => (
          <div
            key={`${ai && reply ? JSON.stringify(reply.bubbles[0]?.text) : `${selected}-${start}`}-${i}`}
            className={`cog-bubble pointer-events-auto relative rounded-2xl border px-3 py-2 text-[12.5px] leading-snug shadow-xl ${STYLE[t.tone]} ${thinking ? 'opacity-60' : ''}`}
            style={{ animationDelay: `${i * 220}ms` }}
          >
            <span className="mr-1">{ICON[t.tone]}</span>
            {t.text}
            {i === shown.length - 1 && <span className={`absolute -bottom-1.5 right-10 h-3 w-3 rotate-45 border-b border-r ${STYLE[t.tone]}`} />}
          </div>
        ))}
      {open && ai && err && <div className="pointer-events-auto rounded-lg bg-red-950/80 px-2 py-1 text-[11px] text-red-200">El Cogitador no conecta con DeepSeek ({err}). Uso mis consejos de siempre.</div>}
      <div className="pointer-events-auto flex items-end gap-2">
        <div className="mb-3 flex flex-col items-end gap-1">
          {avail && (
            <button onClick={() => setChatOpen((c) => !c)} className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${chatOpen ? 'bg-emerald-600 text-black' : 'bg-black/70 text-emerald-300 hover:bg-white/10'}`} title="Hablar con tu comisaria Cogitador">
              💬 Chat
            </button>
          )}
          {avail && (
            <button
              onClick={toggleAi}
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${aiOn ? 'bg-emerald-600 text-black' : 'bg-black/70 text-slate-400 hover:bg-white/10'}`}
              title={aiOn ? 'El Cogitador piensa con DeepSeek: clic para volver a los consejos fijos' : 'Activar el Cogitador con IA (DeepSeek)'}
            >
              🧠 IA {aiOn ? 'ON' : 'OFF'}
            </button>
          )}
          {open && local && pages > 1 && (
            <button onClick={() => setPage((p) => p + 1)} className="rounded-full bg-black/70 px-2 py-0.5 text-[11px] text-slate-300 hover:bg-white/10" title="Siguientes consejos">
              {(page % pages) + 1}/{pages} ▸
            </button>
          )}
        </div>
        <button onClick={() => setOpen((o) => !o)} title={open ? 'Ocultar consejos' : 'Mostrar consejos'} className="drop-shadow-[0_6px_12px_rgba(0,0,0,0.8)]">
          <Cogitator mood={face} talking={open && (thinking || !!reply)} walking={false} facing="left" size={104} />
        </button>
      </div>
    </div>
  );
}
