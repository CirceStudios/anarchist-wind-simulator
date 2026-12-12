import { useEffect, useRef, useState } from 'react';
import { L, useLang } from '../i18n';
import Ilustracion from './Ilustracion';
import { audienceOpening, audiencePages, audienceReply, audienceSeen, type Page } from './galaxia/audiencia';
import { gstate } from './galaxia/estado';
import { DAWN_MEETING, type Meeting } from './galaxia/intercom';
import { hush, speak, speakScene, type Reading } from './voice';

const places: Record<Meeting['room'], () => string> = {
  cuartel: () => L('Cuartel de la Legión', 'Legion Quarters'),
  asamblea: () => L('Sala de Asambleas', 'Assembly Hall'),
  'aposentos-dama': () => L('Aposentos de la Dama', 'The Lady’s chambers'),
  biblioteca: () => L('Biblioteca', 'Library'),
};
export const meetingPlace = (m: Meeting) => places[m.room]();
export const meetingName = (m: Meeting) => m.who === 'Dama' ? L('La Dama del Recuerdo', 'The Lady of Remembrance') : m.who;
export const meetingVoice = (m: Meeting) => m.who === 'Circe' ? 'circe' : 'becquer';

export default function Intercom({ day, meetings, onMeet, onLater, initialOpen = false }: { day: number; meetings: Meeting[]; onMeet: (m: Meeting) => void; onLater: (m: Meeting) => void; initialOpen?: boolean }) {
  useLang();
  const [open, setOpen] = useState(initialOpen);
  return (
    <div className="shrink-0">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="rounded-lg border border-red-800/80 bg-black/70 px-3 py-1.5 text-[12px] font-bold text-red-200 hover:bg-red-950">
        📻 {L('Intercom', 'Intercom')}{meetings.length ? ` · ${meetings.length}` : ''}
      </button>
      {open && (
        <section aria-label={L('Audiencias del intercom', 'Intercom audiences')} className="absolute right-2 top-full z-[122] mt-1 max-h-[60dvh] w-[min(390px,calc(100vw-16px))] space-y-3 overflow-y-auto rounded-xl border border-red-800 bg-[#140a0b] p-3 text-sm shadow-xl">
          {meetings.length === 0 && <p className="text-slate-400">{L('No hay solicitudes de audiencia pendientes.', 'There are no pending audience requests.')}</p>}
          {meetings.map((m) => (
            <article key={m.id} className="space-y-1 rounded-lg border border-white/10 p-2">
              <div className="font-bold text-red-200">{meetingName(m)} · {m.title}</div>
              <div className="text-xs text-slate-400">{meetingPlace(m)}{m.expires !== undefined && ` · ${L(`hasta la jornada ${m.expires}`, `through day ${m.expires}`)}`}</div>
              <p>{m.text}</p>
              <div className="flex flex-wrap gap-2 pt-1 text-[12px]">
                <button className="rounded bg-red-800 px-2 py-1 font-bold hover:bg-red-700" onClick={() => (setOpen(false), onMeet(m))}>{L('Ir a la audiencia', 'Attend the audience')}</button>
                <button className="rounded border border-white/20 px-2 py-1" onClick={() => speak(m.text, meetingVoice(m))}>{L('Escuchar por vox', 'Listen on vox')}</button>
                {(m.expires === undefined || day < m.expires) &&
                  <button className="rounded border border-white/20 px-2 py-1" onClick={() => onLater(m)}>{L('Aplazar hasta mañana', 'Defer until tomorrow')}</button>}
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}

const art: Record<Meeting['room'], { estancia: string; caras: string[]; framing: string }> = {
  cuartel: { estancia: 'cuartel', caras: ['circe', 'rey'], framing: 'Meeting in the Legion Quarters: Circe and the Anarchist King, with no other people.' },
  asamblea: { estancia: 'asamblea-viva', caras: ['ysolda', 'rey'], framing: 'Meeting in the Assembly Hall: Ysolda addressing the Anarchist King; only anonymous delegates may be visible in the background.' },
  'aposentos-dama': { estancia: 'aposentos', caras: ['dama-recuerdo', 'rey'], framing: 'A private meeting at dawn in the Lady of Remembrance’s own chambers. Only the Lady, a woman and palace chronicler, and the Anarchist King are present. He wears a loose cream linen shirt with rolled sleeves, roomy charcoal trousers and slippers, no cape, armor or weapons. On the table are two handwritten accounts and one cup of cold tea.' },
  biblioteca: { estancia: 'biblioteca', caras: ['dama-recuerdo', 'rey'], framing: 'A private meeting in the palace Library. The Lady of Remembrance, a woman and palace chronicler, shows the Anarchist King one folded page kept between two books. No one else is present.' },
};

export function MeetingScene({ meeting: m, onMap, showText = true }: { meeting: Meeting; onMap?: () => void; showText?: boolean }) {
  const { framing, ...direccion } = art[m.room];
  return (
    <article className="rounded-lg border border-red-900/80 bg-black/80 p-3">
      <div className="mb-1 font-display text-sm font-bold uppercase tracking-wider text-red-200">{meetingName(m)} · {m.title}</div>
      {showText && <p className="mb-2 text-sm text-slate-200">{m.text}</p>}
      <Ilustracion
        id={`audience_v2_${m.id}`}
        texto={`${framing} Show this specific moment with gestures and objects relevant to what is being discussed, not a literal transcription. No readable writing. Situation: ${m.text}`}
        direccion={direccion}
        className={m.who === 'Dama' ? 'max-h-[45vh] object-contain' : 'max-h-44'}
      />
      {onMap && <button className="mt-2 rounded border border-red-800 px-2 py-1 text-xs text-red-200 hover:bg-red-950" onClick={onMap}>{L('Ver el destino en el mapa', 'View the destination on the map')}</button>}
    </article>
  );
}

export function AudienceStory({ meeting, target, onPromise, onReply, onReaction, onFinish, onClose }: {
  meeting: Meeting; target?: string; onPromise: () => boolean;
  onReply?: (question: string, answer: string) => void;
  onReaction?: (reaction: string) => void;
  onFinish: (answer?: string) => void; onClose: () => void;
}) {
  useLang();
  const [pages, setPages] = useState(() => audiencePages(meeting, target, gstate() ?? undefined));
  // las audiencias (salvo el primer alba, que está escrito) se componen como un capítulo nuevo cada vez
  const [composing, setComposing] = useState(() => meeting.id !== DAWN_MEETING && !!gstate());
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [farewell, setFarewell] = useState(false);
  const [lastAnswer, setLastAnswer] = useState<string>();
  const [silent, setSilent] = useState(false);
  const story = useRef<HTMLElement>(null);
  const alive = useRef(false);
  const reading = useRef<Reading | undefined>(undefined);
  const dawn = meeting.id === DAWN_MEETING;
  const page = pages[index];
  const last = index === pages.length - 1;
  const narrate = () => {
    hush();
    const h = speakScene(`${page.body}\n${page.question}`, 'becquer');
    reading.current = h;
    setReady(h.state !== 'playing');
  };
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => {
    if (!composing) return;
    const g = gstate();
    let done = false;
    const finish = (p: Page[] | null) => {
      if (done || !alive.current) return;
      done = true;
      if (p?.length) setPages(p);
      setComposing(false);
    };
    const timer = setTimeout(() => finish(null), 30000);
    if (g) void audienceOpening(g, meeting, target).then(finish, () => finish(null));
    else finish(null);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (composing) return;
    const g = gstate();
    if (g && page) audienceSeen(g, meeting, page);
    if (story.current) story.current.scrollTop = 0;
    if (silent) setReady(true);
    else narrate();
    return hush;
  }, [page, composing]);
  useEffect(() => {
    if (ready) return;
    const timer = setInterval(() => {
      if (!reading.current || reading.current.state !== 'playing') setReady(true);
    }, 120);
    return () => clearInterval(timer);
  }, [ready]);

  const advance = async (another = false) => {
    if (!ready || busy) return;
    const text = answer.trim();
    if (another && !text) return;
    if (last && !another && !text) {
      onFinish(lastAnswer);
      return;
    }
    setNotice('');
    setBusy(true);
    if (text) onReply?.(page.question, text);
    const response = text ? await audienceReply(meeting, page, text, another ? 'extra' : last ? 'farewell' : 'reaction', gstate() ?? undefined) : null;
    if (!alive.current) return;
    setBusy(false);
    const fallback = L('La respuesta quedó un momento en el aire. Nadie se apresuró a llenarlo.', 'The answer hung in the air a moment. Nobody hurried to fill the silence.');
    const next: Page | undefined = another
      ? response ?? undefined
      : last ? response ?? { body: fallback, question: '' }
        : { ...pages[index + 1], body: `${text ? `${response?.body ?? fallback}\n\n` : ''}${pages[index + 1].body}` };
    if (!next) {
      setNotice(L('No se pudo continuar la conversación. Puedes volver a intentarlo o despedirte.', 'The conversation could not continue. Try again or end the audience.'));
      return;
    }
    if (text) {
      if (response) onReaction?.(response.body);
      setLastAnswer(text);
    }
    setAnswer('');
    setFarewell(last && !another);
    setPages([...pages.slice(0, index + 1), next, ...pages.slice(index + 2)]);
    setReady(false);
    setIndex(index + 1);
  };

  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/80 p-3">
      <section ref={story} role="dialog" aria-modal="true" aria-labelledby="audience-room" className="max-h-[92dvh] w-full max-w-3xl space-y-4 overflow-y-auto rounded-xl border border-amber-900/80 bg-[#140a0b] p-4 text-slate-100">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="audience-room" className="font-display text-lg font-bold uppercase tracking-wider text-amber-200">🪶 {meetingPlace(meeting)}</h2>
          <button className="rounded border border-white/20 px-2 py-1 text-xs" onClick={onClose}>{L('Salir sin terminar', 'Leave without finishing')}</button>
        </header>
        <MeetingScene meeting={meeting} showText={false} />
        {composing ? (
          <p role="status" className="animate-pulse font-serif text-[17px] italic text-amber-200">{L('La escena se va componiendo…', 'The scene is taking shape…')}</p>
        ) : <>
        <div className="space-y-3 text-amber-50/90">
          <div className="font-mono text-xs uppercase tracking-widest text-amber-400">{L(`Página ${index + 1}`, `Page ${index + 1}`)}</div>
          <p className="whitespace-pre-line font-serif text-[17px] leading-relaxed">{page.body}</p>
          <p className="font-serif text-[17px] italic text-amber-100">{page.question}</p>
        </div>
        {!ready ? (
          <div role="status" className="flex items-center justify-between gap-2 text-sm text-amber-200">
            {L('Narrando…', 'Narrating…')}
            <button className="rounded border border-white/20 px-2 py-1" onClick={() => (hush(), setSilent(true), setReady(true))}>{L('Leer sin voz', 'Read without voice')}</button>
          </div>
        ) : (
          <div className="space-y-2 border-t border-white/10 pt-2 text-sm">
            {!farewell && <label className="block">
              {L('Tu respuesta', 'Your reply')}
              <textarea disabled={busy} rows={2} maxLength={1000} value={answer} onChange={(e) => setAnswer(e.target.value)} className="mt-1 block w-full rounded border border-amber-900 bg-black/70 p-2" />
            </label>}
            <div className="flex flex-wrap gap-2">
              <button disabled={busy} onClick={() => void advance()} className="rounded bg-amber-900 px-3 py-1.5 hover:bg-amber-800 disabled:opacity-40">
                {farewell ? L('Cerrar la audiencia', 'Close the audience') : last ? (answer.trim() ? L('Responder y despedirme', 'Reply and say goodbye') : L('Despedirme sin añadir nada', 'End the audience without adding anything')) : (answer.trim() ? L('Responder', 'Reply') : L('Guardar silencio', 'Stay silent'))}
              </button>
              {last && !farewell && <button disabled={busy || !answer.trim()} onClick={() => void advance(true)} className="rounded border border-white/20 px-3 py-1.5 hover:bg-white/10 disabled:opacity-40">{L('Responder y seguir hablando', 'Reply and keep talking')}</button>}
              {last && dawn && target && <button disabled={busy || Boolean(answer.trim())} onClick={() => {
                if (onPromise()) onFinish(lastAnswer);
                else setNotice(L('La promesa ya no está disponible.', 'That promise is no longer available.'));
              }} className="rounded border border-amber-700 px-3 py-1.5 hover:bg-amber-950 disabled:opacity-40">{L(`Prometo lanzar una sonda a ${target} en dos jornadas`, `I promise to launch a probe toward ${target} within two days`)}</button>}
              <button disabled={busy} onClick={() => (setSilent(false), narrate())} className="rounded border border-white/20 px-3 py-1.5 disabled:opacity-40">{L('Escuchar página', 'Listen to this page')}</button>
            </div>
            {busy && <p role="status" className="text-amber-200">{L('Hilando la respuesta…', 'Writing the reply…')}</p>}
            {notice && <p role="status" className="text-amber-200">{notice}</p>}
          </div>
        )}
        </>}
      </section>
    </div>
  );
}
