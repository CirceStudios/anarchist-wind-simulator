// Canal de vox del modo película: Circe (Caos) y el Cogitador (Imperio) se dan órdenes, se hablan y se maldicen.
import Foto from './Foto';
import { useCallback, useEffect, useRef, useState } from 'react';
import { L, useLang } from '../i18n';
import { Ink, useInkQueue } from './Ink';
import { hush, speak, speaking } from './voice';
import type { Mood } from '../tutorial/scenes';
import { BattleMemory } from './cogitatorAI';
import { Avatar, Rich } from './CogitatorPanel';
import { banter, Voice, VOICE_NAME, VoxLine } from './film';
import type { Step } from './flow';
import { Game, PHASE_NAME } from './game';

interface Props {
  g: Game;
  step: Step | null;
  mem: BattleMemory;
  vox: VoxLine[]; // compartido con PlayMode (las IAs lo leen al decidir)
  live: boolean; // false en las repeticiones: no se llama a DeepSeek
  pace: { busy: boolean }; // compartido con PlayMode: la película no avanza mientras ellas hablan
}

/** Sigilo de Circe: estrella del Caos en un círculo carmesí. */
function CirceSigil({ d, pulse }: { d: number; pulse?: boolean }) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-red-700 via-rose-900 to-black text-white ring-1 ring-red-400/70 ${pulse ? 'pl-breath' : ''}`}
      style={{ width: d, height: d, fontSize: d * 0.62 }}
    >
      ✷
    </div>
  );
}

export default function FilmPanel({ g, step, mem, vox, live, pace }: Props) {
  const lang = useLang();
  const [, setN] = useState(0);
  const bump = () => setN((n) => n + 1);
  const push = (l: VoxLine) => {
    const last = vox[vox.length - 1];
    if (last && last.who === l.who && last.text === l.text) return;
    vox.push(l);
    bump();
  };
  const [talking, setTalking] = useState<Voice | null>(null);
  // plegado: una sola línea con la última frase, y el tablero gana alto (se recuerda entre partidas)
  const [folded, setFolded] = useState(() => localStorage.getItem('aw-vox-plegado') === 'si');
  const fold = (v: boolean) => {
    setFolded(v);
    localStorage.setItem('aw-vox-plegado', v ? 'si' : 'no');
  };
  const instant = useCallback((i: number) => !!vox[i]?.quiet, [vox]); // órdenes de unidad: aparecen al momento
  const ink = useInkQueue(vox.length, instant, true); // cada una habla a su turno: nada se escribe mientras la otra habla
  const bottom = useRef<HTMLDivElement | null>(null);
  useEffect(() => void bottom.current?.scrollIntoView({ block: 'end' }), [vox.length, talking, ink.cursor]);
  // Voz: cada frase se dice cuando empieza a escribirse
  const spoken = useRef(-1);
  useEffect(() => {
    const l = vox[ink.cursor];
    if (!l || spoken.current >= ink.cursor) return;
    spoken.current = ink.cursor;
    if (!l.quiet) speak(l.text, l.who); // con voz: planes y análisis (las órdenes de cada unidad, solo escritas)
  }, [ink.cursor, vox.length, vox]);
  // ¿siguen hablando? (comentario en camino, texto por escribir o voz sonando)
  useEffect(() => {
    const id = setInterval(() => {
      pace.busy = busy.current || ink.cursor < vox.length || speaking();
    }, 200);
    return () => clearInterval(id);
  });

  // Órdenes y arengas que salen de la propia partida (quedan en el registro: también en las repeticiones)
  useEffect(() => {
    if (!step) return;
    if (step.vox) push({ who: step.vox.who, text: step.vox.text, kind: 'duelo' });
    const r = step.radio ?? '';
    const m = /^(Circe|El Cogitador|The Cogitator): [«"](.+)[»"]$/s.exec(r);
    if (m) push({ who: m[1] === 'Circe' ? 'circe' : 'cogitador', text: m[2], kind: 'orden' });
    if (step.title?.startsWith('Circe · ') && (step.say?.includes('«') || step.say?.includes('"'))) {
      const why = /[«"](.+)[»"]/s.exec(step.say)?.[1];
      if (why) push({ who: 'circe', text: `${step.title.slice(8)}: ${why}`, kind: 'orden', quiet: true });
    }
    if (/^(Movimiento rival|Disparo rival|Carga rival|Despliegue rival|Enemy Movement|Enemy Shooting|Enemy Charge|Enemy Deployment)/.test(step.title ?? ''))
      for (const line of (step.say ?? '').split('\n')) if (line.startsWith('• ')) push({ who: 'cogitador', text: line.slice(2), kind: 'orden', quiet: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // Duelo: tras cada momento de la batalla, DeepSeek decide si se dicen algo
  const busy = useRef(false);
  const prev = useRef({ key: '', rolls: 0 });
  const trigger = `${g.round}|${g.turn}|${g.phase}|${g.over ? 1 : 0}`;
  const prevPhase = useRef('');
  useEffect(() => {
    if (!live) return;
    const t = setTimeout(() => {
      if (busy.current) return;
      const key = `${g.round}|${g.turn}|${g.phase}`;
      const parts: string[] = [];
      if (g.over) parts.push(`${L('FIN DE LA BATALLA', 'END OF BATTLE')}: ${g.over.reason}`);
      const fresh = mem.rolls.length > prev.current.rolls ? mem.rolls.slice(prev.current.rolls - mem.rolls.length) : [];
      if (key !== prev.current.key && prev.current.key.endsWith('|DESPLIEGUE'))
        parts.push(
          L(
            'Termina el DESPLIEGUE ALTERNO. Cada una ya ha explicado su despliegue: NO lo repitáis. Como mucho 2 líneas cortas y picantes con lo que de verdad decide la ronda 1 (el objetivo al que llega antes cada una, la amenaza de carga o la línea de fuego más peligrosa), usando los rumbos (norte, sur, este, oeste)',
            'ALTERNATING DEPLOYMENT ends. Do NOT repeat deployment breakdowns. Output at most 2 short punchy lines on what decides Round 1 (first objective reach, charge threat, or key firing lane), using compass directions (north, south, east, west)',
          ),
        );
      else if (fresh.length) parts.push(`${L('Termina la fase de', 'End of')} ${prevPhase.current || L('la fase anterior', 'previous phase')}. ${L('Resultados', 'Results')}: ${fresh.join(' | ')}`);
      else if (key !== prev.current.key && g.phase === 'MANDO')
        parts.push(L(`Empieza la ronda ${g.round}, turno del ${g.turn === 'P' ? 'Caos' : 'Imperio'}`, `Round ${g.round} begins, ${g.turn === 'P' ? 'Chaos' : 'Imperium'} turn`));
      prev.current = { key, rolls: mem.rolls.length };
      prevPhase.current = `${PHASE_NAME[g.phase] ?? g.phase} (${L('ronda', 'round')} ${g.round}, ${L('turno del', 'turn:')} ${g.turn === 'P' ? L('Caos', 'Chaos') : L('Imperio', 'Imperium')})`;
      if (!parts.length) return;
      busy.current = true;
      setTalking(g.turn === 'P' ? 'cogitador' : 'circe');
      banter(g, mem, vox, parts.join('. '))
        .then((ls) => ls.forEach(push))
        .catch(() => {})
        .finally(() => {
          busy.current = false;
          setTalking(null);
        });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger, live]);
  const skip = () => {
    hush();
    ink.skip();
  };
  const pending = ink.cursor < vox.length || speaking();

  const moodFor = (l: VoxLine): Mood => (l.kind === 'orden' ? 'pensando' : 'malvado');
  return (
    <section
      className={`flex flex-col overflow-hidden rounded-xl border border-white/15 bg-gradient-to-r from-[#1f0608] via-[#0d0a12] to-[#160a22] text-white ${folded ? '' : 'h-[34vh] min-h-[180px] lg:h-[24vh]'}`}
    >
      <div className={`flex items-center gap-3 bg-black/40 px-3 py-1 ${folded ? '' : 'border-b border-white/10'}`}>
        <Foto dir="retratos" k="circe" sign={<CirceSigil d={28} pulse={talking === 'circe'} />} name="Circe" className="h-7 w-7" round icon />
        <div className="font-display text-sm font-bold uppercase tracking-widest text-red-300">Circe · {L('Caos', 'Chaos')}</div>
        <div className="mx-auto flex min-w-0 items-center gap-3 font-display text-xs uppercase tracking-[0.3em] text-slate-400">
          <span className="shrink-0">🎬 {folded ? 'vox' : L('canal de vox interceptado', 'intercepted vox channel')} · {g.vp.P} – {g.vp.E}</span>
          {folded && vox[Math.min(ink.cursor, vox.length - 1)] && (
            <span className={`truncate font-sans text-[13px] normal-case tracking-normal ${vox[Math.min(ink.cursor, vox.length - 1)].who === 'circe' ? 'text-red-200' : 'text-fuchsia-200'}`}>
              {VOICE_NAME[vox[Math.min(ink.cursor, vox.length - 1)].who]}: {vox[Math.min(ink.cursor, vox.length - 1)].text}
            </span>
          )}
          {pending && (
            <button
              onClick={skip}
              className="rounded-md border border-white/20 bg-white/10 px-2 py-0.5 text-[10px] tracking-widest text-slate-200 hover:bg-white/20"
              title={L('Calla la voz y muestra el texto entero', 'Mute voice and show full text')}
            >
              ⏭ {L('Saltar', 'Skip')}
            </button>
          )}
          <button
            onClick={() => fold(!folded)}
            className="shrink-0 rounded-md border border-white/20 bg-white/10 px-2 py-0.5 text-[10px] tracking-widest text-slate-200 hover:bg-white/20"
            title={folded ? L('Desplegar el canal de vox', 'Expand vox channel') : L('Plegar el canal de vox: el tablero se hace más grande', 'Collapse vox channel: gives more space to the board')}
          >
            {folded ? L('▴ Desplegar', '▴ Expand') : L('▾ Plegar', '▾ Collapse')}
          </button>
        </div>
        <div className="font-display text-sm font-bold uppercase tracking-widest text-fuchsia-200">{L('Imperio', 'Imperium')} · {VOICE_NAME.cogitador}</div>
        <Avatar mood="malvado" talking={talking === 'cogitador'} d={28} ring="ring-1 ring-fuchsia-300" />
      </div>
      <div lang={lang} hidden={folded} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-2.5 text-[14px] leading-[1.6]">
        {!vox.length && <div className="text-center text-slate-500">{L('Las dos IAs abren el canal de vox… (sus órdenes y sus maldiciones aparecerán aquí)', 'Both AIs open the vox channel… (their orders and curses will appear here)')}</div>}
        {vox.map((l, i) =>
          i > ink.cursor ? null : l.who === 'circe' ? (
            <div key={i} className="flex max-w-[min(72%,56rem)] items-end gap-2">
              <Foto dir="retratos" k="circe" sign={<CirceSigil d={26} />} name="Circe" className="h-[26px] w-[26px]" round icon />
              <div className={`rounded-2xl rounded-bl-sm px-4 py-2 ${l.kind === 'orden' ? 'bg-red-950/70 text-red-100/90 italic' : 'bg-red-800/85 text-white'}`}>
                <div className="text-[10px] font-bold uppercase tracking-widest text-red-300/80">{l.kind === 'orden' ? L('Circe · orden', 'Circe · order') : VOICE_NAME.circe}</div>
                {i < ink.cursor ? <Rich text={l.text} /> : <Ink text={l.text} hurry={ink.hurry} onDone={ink.advance} render={(dry, wet) => <Rich text={dry} tail={wet} />} />}
              </div>
            </div>
          ) : (
            <div key={i} className="ml-auto flex max-w-[min(72%,56rem)] flex-row-reverse items-end gap-2">
              <Avatar mood={moodFor(l)} d={26} ring="ring-1 ring-fuchsia-300/70" />
              <div className={`rounded-2xl rounded-br-sm px-4 py-2 ${l.kind === 'orden' ? 'bg-fuchsia-950/70 text-fuchsia-100/90 italic' : 'bg-fuchsia-700/85 text-white'}`}>
                <div className="text-right text-[10px] font-bold uppercase tracking-widest text-fuchsia-200/80">{l.kind === 'orden' ? L('Cogitador · orden', 'Cogitator · order') : VOICE_NAME.cogitador}</div>
                {i < ink.cursor ? <Rich text={l.text} /> : <Ink text={l.text} hurry={ink.hurry} onDone={ink.advance} render={(dry, wet) => <Rich text={dry} tail={wet} />} />}
              </div>
            </div>
          ),
        )}
        {talking && <div className={`pl-breath text-[12px] ${talking === 'circe' ? 'text-red-300' : 'ml-auto w-fit text-fuchsia-200'}`}>⚙ {VOICE_NAME[talking]} {L('abre el vox…', 'opens the vox…')}</div>}
        <div ref={bottom} />
      </div>
    </section>
  );
}
