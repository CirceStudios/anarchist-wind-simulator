// 🪶 Gustavo Adolfo Bécquer: charla, encargos (rimas y leyendas), el cofre de ébano y las salas del palacio
// (banquetes, Jardín del Reino y aposentos), narradas en tiempo real.
import ConDama, { splitDama } from './ConDama';
import Ilustracion from './Ilustracion';
import SalaPelicula from './SalaPelicula';
import { coliseos } from './galaxia/coliseo';
import { useEffect, useRef, useState } from 'react';
import Foto, { useFoto } from './Foto';
import { L, useLang } from '../i18n';
import * as sfx from './sfx';
import { hush, speakScene } from './voice';
import { actitud, TONO_INFO } from './alma/alma';
import {
  abrirCofre,
  bq,
  contarAGustavo,
  escribir,
  invitables,
  lecturaBlock,
  narrarTramo,
  nombreDe,
  nuevaEscena,
  PRESENCIA_DEF,
  type Presencia,
  rimaDeEscena,
  SALA_INFO,
  VISITA_EST,
  talkBecquer,
  type Escena,
  type Obra,
  type SalaKind,
} from './galaxia/becquer';
import { gstate, type GState } from './galaxia/estado';
import type { Quien } from './alma/red';
import { enPalacio } from './galaxia/cuento';

export type Tab = 'charla' | 'obras' | 'cofre' | SalaKind;
const KIND_NAME: Record<Obra['kind'], () => string> = {
  rima: () => L('Rima', 'Rhyme'),
  leyenda: () => L('Leyenda', 'Legend'),
  capitulo: () => L('Crónicas del Rey', 'Chronicles of the King'),
  secreto: () => L('Secreto de alcoba', 'Bedchamber secret'),
  crónica: () => L('Crónica', 'Chronicle'),
};
/** Cursivas y negritas de Markdown (*así* y **así**) a su estilo; lo demás, tal cual. */
const md = (t: string) =>
  t
    .replace(/^#+\s*/gm, '')
    .split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/)
    .map((x, i) => (x.startsWith('**') && x.endsWith('**') && x.length > 4 ? <b key={i}>{x.slice(2, -2)}</b> : x.startsWith('*') && x.endsWith('*') && x.length > 2 ? <i key={i}>{x.slice(1, -1)}</i> : x));
// 🔊 Gustavo lo lee con su voz (las leyendas largas, en trozos)
// (la frase de la Dama no la lee Gustavo: es de ella)
const leer = (text: string) => (hush(), speakScene(splitDama(text)[0], 'becquer'));
const Pluma = ({ text, live }: { text: string; live?: boolean }) => (
  <div className="group relative whitespace-pre-wrap font-serif text-[14px] leading-relaxed text-amber-50/90">
    {md(text)}
    {live && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-amber-300/80 align-middle" />}
    {!live && text.trim().length > 1 && (
      <button onClick={() => leer(text)} title={L('Que lo lea la Dama', 'Have the Lady read it')} className="ml-1 align-middle font-sans text-[12px] opacity-40 hover:opacity-100 group-hover:opacity-80">
        🔊
      </button>
    )}
  </div>
);

export default function BecquerPanel({ g, onClose, onNotes, tab0 = 'charla', pick0, est0 }: { g: GState; onClose: () => void; onNotes: (n: string[]) => void; tab0?: Tab; pick0?: Quien; est0?: string }) {
  useLang();
  const [tab, setTab] = useState<Tab>(tab0);
  const [, bump] = useState(0);
  const refresh = () => bump((x) => x + 1);
  const b = bq(g);
  const a = actitud(b.alma);
  const tabs: [Tab, string][] = [
    ['charla', L('🪶 Charlar', '🪶 Talk')],
    ['obras', L('📜 Encargar', '📜 Commission')],
    ['cofre', L('🗝 El cofre', '🗝 The chest')],
    ['banquete', `${SALA_INFO.banquete.sign} ${L('Banquete', 'Banquet')}`],
    ['jardin', `${SALA_INFO.jardin.sign} ${L('Jardín', 'Garden')}`],
    ['aposentos', `${SALA_INFO.aposentos.sign} ${L('Aposentos', 'Chambers')}`],
    ['duelo', `${SALA_INFO.duelo.sign} ${L('Duelos', 'Duels')}`],
    ['visita', `${SALA_INFO.visita.sign} ${L('Visita', 'Visit')}`],
  ];
  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/75 p-3" onClick={() => (hush(), onClose())}>
      <div data-tour="becquer-panel" className="flex h-[92vh] w-[min(1000px,100%)] flex-col rounded-xl border border-red-700/50 bg-[#0D0607] text-slate-100 shadow-2xl" onClick={(ev) => ev.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-2">
          <Foto dir="retratos" k="dama" sign="🪶" name={L('La Dama', 'The Lady')} className="h-11 w-11" round />
          <div>
            <div className="font-display text-lg font-bold uppercase tracking-widest text-red-300">{L('La Dama', 'The Lady')}</div>
            <div className="text-[11px] text-slate-400">
              {L('Compañera del Rey · madre de Circe · cronista', 'The King’s companion · Circe’s mother · chronicler')} ·{' '}
              <span style={{ color: a.color }}>
                {a.e} {a.n}
              </span>
            </div>
          </div>
          <button onClick={() => (hush(), onClose())} className="ml-auto text-xl text-slate-400 hover:text-white">
            ✕
          </button>
        </div>
        <div className="flex flex-wrap gap-1 border-b border-white/10 px-3 py-1.5">
          {tabs.map(([k, n]) => (
            <button key={k} data-tour={`bq-${k}`} onClick={() => setTab(k)} className={`rounded px-2 py-1 text-[12px] font-bold uppercase tracking-wider ${tab === k ? 'bg-red-900/60 text-red-100' : 'text-slate-400 hover:bg-white/5'}`}>
              {n}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-hidden">
          {tab === 'charla' && <Charla g={g} onChange={refresh} />}
          {tab === 'obras' && <Encargos g={g} onChange={refresh} />}
          {tab === 'cofre' && <Cofre g={g} onChange={refresh} />}
          {(tab === 'banquete' || tab === 'jardin' || tab === 'aposentos' || tab === 'duelo' || tab === 'visita') && <Sala key={tab} g={g} kind={tab} pick0={tab === tab0 ? pick0 : undefined} est0={tab === tab0 ? est0 : undefined} onNotes={onNotes} onChange={refresh} />}
        </div>
      </div>
    </div>
  );
}

function Charla({ g, onChange }: { g: GState; onChange: () => void }) {
  const [txt, setTxt] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const chat = bq(gstate() ?? g).chat;
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [chat.length, busy]);
  const send = async () => {
    const t = txt.trim();
    if (!t || busy) return;
    setTxt('');
    setBusy(true);
    const r = await talkBecquer(t).finally(() => setBusy(false));
    if (r) leer(r);
    onChange();
  };
  return (
    <div className="flex h-full flex-col p-3">
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        {!chat.length && (
          <div className="text-[13px] italic text-slate-400">
            {L('La Dama levanta la vista del cuaderno y sonríe a medias. «Amigo mío. Siéntate; las estrellas pueden esperar un rato.»',
              'The Lady looks up from her notebook with half a smile. "My friend. Sit; the stars can wait a while."',
            )}
          </div>
        )}
        {chat.map((m, i) => (
          <div key={i} className={m.who === 'tu' ? 'ml-10 rounded-lg border border-red-800/40 bg-red-950/30 px-2 py-1 text-[13px]' : 'mr-10 rounded-lg border border-amber-800/30 bg-black/40 px-2 py-1'}>
            {m.who === 'el' ? (
              <>
                <div className="text-[10px] uppercase tracking-wider text-amber-300/70">
                  🪶 {L('La Dama', 'The Lady')} {m.tono && m.tono !== 'neutral' ? `· ${TONO_INFO[m.tono].e} ${TONO_INFO[m.tono].n()}` : ''}
                </div>
                <ConDama text={m.text}>{(t) => <Pluma text={t} />}</ConDama>
              </>
            ) : (
              m.text
            )}
          </div>
        ))}
        {busy && <div className="text-[12px] italic text-amber-300/70">{L('La Dama moja la pluma…', 'The Lady dips her pen…')}</div>}
        <div ref={end} />
      </div>
      <div className="mt-2 flex gap-1">
        <input
          value={txt}
          onChange={(e) => setTxt(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void send()}
          placeholder={L('Habla con la Dama…', 'Talk to the Lady…')}
          className="flex-1 rounded border border-white/15 bg-black/60 px-2 py-1 text-[13px]"
        />
        <button onClick={() => void send()} disabled={busy || !txt.trim()} className="rounded bg-red-800 px-3 text-[13px] font-bold disabled:opacity-40">
          ➤
        </button>
      </div>
    </div>
  );
}

function Encargos({ g, onChange }: { g: GState; onChange: () => void }) {
  const [tema, setTema] = useState('');
  const [live, setLive] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Obra | null>(null);
  const go = async (kind: 'rima' | 'leyenda') => {
    if (busy) return;
    setBusy(true);
    setDone(null);
    setLive('');
    sfx.click();
    const o = await escribir(kind, tema.trim(), setLive).finally(() => setBusy(false));
    setDone(o);
    if (o) leer(o.text);
    if (!o) setLive(L('«La musa no ha venido, amigo. Inténtalo luego.» (DeepSeek no responde)', '"The muse did not come, friend. Try later." (DeepSeek is not responding)'));
    onChange();
  };
  void g;
  return (
    <div className="flex h-full flex-col gap-2 p-3">
      <div className="text-[12px] text-slate-400">
        {L('Pídele a la Dama que cante tus gestas. Si no le das tema, elige ella entre lo que ha pasado estos últimos turnos.',
          'Ask the Lady to sing your deeds. Without a theme, she picks from what happened these last turns.',
        )}
      </div>
      <input
        value={tema}
        onChange={(e) => setTema(e.target.value)}
        placeholder={L('Tema (opcional): «la batalla de Comuna Libre», «Vhorska», «la colada de la Dama»…', 'Theme (optional): “the battle of Comuna Libre”, “Vhorska”…')}
        className="rounded border border-white/15 bg-black/60 px-2 py-1 text-[13px]"
      />
      <div className="flex gap-2">
        <button disabled={busy} onClick={() => void go('rima')} className="rounded border border-amber-700/60 bg-amber-950/40 px-3 py-1 text-[13px] font-bold text-amber-100 hover:bg-amber-900/50 disabled:opacity-40">
          ✒ {L('Una rima', 'A rhyme')}
        </button>
        <button disabled={busy} onClick={() => void go('leyenda')} className="rounded border border-red-700/60 bg-red-950/40 px-3 py-1 text-[13px] font-bold text-red-100 hover:bg-red-900/50 disabled:opacity-40">
          📖 {L('Una leyenda (cuento largo)', 'A legend (long tale)')}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto rounded border border-white/10 bg-black/40 p-3">
        {done && <div className="mb-2 font-display text-[15px] font-bold text-amber-200">{done.title}</div>}
        {live ? <Pluma text={done ? done.text : live} live={busy} /> : <div className="text-[12px] italic text-slate-500">{L('La hoja está en blanco.', 'The page is blank.')}</div>}
      </div>
    </div>
  );
}

function Cofre({ g, onChange }: { g: GState; onChange: () => void }) {
  const b = bq(gstate() ?? g);
  const [sel, setSel] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const o = b.obras.find((x) => x.id === sel);
  const list = [...b.obras].reverse();
  const why = lecturaBlock(gstate() ?? g);
  return (
    <div className="flex h-full gap-3 p-3">
      <div className="w-[300px] shrink-0 space-y-1 overflow-y-auto pr-1">
        <div className="text-[11px] text-slate-400">
          {L('Lo que la Dama ha escrito. Las Crónicas y los secretos de alcoba los guarda bajo llave: casi nunca los enseña.',
            'What the Lady has written. The Chronicles and bedchamber secrets stay locked: she almost never shows them.',
          )}
        </div>
        {!list.length && <div className="text-[12px] italic text-slate-500">{L('El cofre está vacío… por ahora.', 'The chest is empty… for now.')}</div>}
        {list.map((x) => (
          <button
            key={x.id}
            onClick={() => (setSel(x.id), setMsg(''))}
            className={`block w-full rounded border px-2 py-1 text-left text-[12px] ${sel === x.id ? 'border-amber-500/70 bg-amber-950/40' : 'border-white/10 hover:bg-white/5'}`}
          >
            <div className="text-[10px] uppercase tracking-wider text-slate-500">
              {x.sealed ? '🔒 ' : ''}
              {KIND_NAME[x.kind]()} · T{x.turn}
            </div>
            <div className="truncate text-amber-100">{x.title}</div>
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto rounded border border-white/10 bg-black/40 p-4">
        {!o ? (
          <div className="text-[12px] italic text-slate-500">{L('Elige un escrito.', 'Pick a writing.')}</div>
        ) : o.sealed ? (
          <div className="space-y-2 text-[13px]">
            <div className="font-display text-[16px] font-bold text-amber-200">🔒 {o.title}</div>
            <div className="italic text-slate-400">
              {L('Un legajo atado con cinta negra, sellado con lacre. La Dama lo mira de reojo.', 'A bundle tied with black ribbon, sealed with wax. The Lady eyes it sideways.')}
            </div>
            <button
              onClick={() => {
                const r = abrirCofre(o.id);
                setMsg(r ?? '');
                sfx.click(r ? 'deny' : undefined);
                onChange();
              }}
              title={why ?? ''}
              className="rounded border border-amber-700/60 bg-amber-950/40 px-3 py-1 font-bold text-amber-100 hover:bg-amber-900/50"
            >
              🗝 {L('Pedirle que te deje leerlo', 'Ask him to let you read it')}
            </button>
            {msg && <div className="text-amber-300">{msg}</div>}
          </div>
        ) : (
          <>
            <div className="mb-2 font-display text-[16px] font-bold text-amber-200">{o.title}</div>
            <Ilustracion id={`obra_${o.id}`} texto={o.text} className="mb-3 max-h-[42vh]" />
            <Pluma text={o.text} />
          </>
        )}
      </div>
    </div>
  );
}

function Sala({ g, kind, pick0, est0, onNotes, onChange }: { g: GState; kind: SalaKind; pick0?: Quien; est0?: string; onNotes: (n: string[]) => void; onChange: () => void }) {
  const info = SALA_INFO[kind];
  const [est, setEst] = useState<string>(est0 && VISITA_EST[est0] ? est0 : 'cuartel'); // 🚶 la estancia que se enseña
  const img = useFoto('estancias', kind === 'banquete' ? 'comedor' : kind === 'duelo' ? 'duelos' : kind === 'visita' ? est : kind);
  const gg = gstate() ?? g;
  const open = [...bq(gg).escenas].reverse().find((e) => e.kind === kind && !e.done);
  const [id, setId] = useState<string | null>(open?.id ?? null);
  const [pick, setPick] = useState<Quien[]>(pick0 ? [pick0] : []);
  const [gus, setGus] = useState<Presencia>(PRESENCIA_DEF[kind]);
  const [rey, setRey] = useState('');
  const [live, setLive] = useState('');
  const [busy, setBusy] = useState(false);
  const [extra, setExtra] = useState('');
  const [after, setAfter] = useState<Obra | null>(null);
  const [cine, setCine] = useState(kind !== 'duelo'); // 🎬 modo película (por defecto en todas las salas menos el duelo)
  const end = useRef<HTMLDivElement>(null);
  const e: Escena | undefined = bq(gg).escenas.find((x) => x.id === id);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [live, e?.parts.length]);
  const pasadas = bq(gg).escenas.filter((x) => x.kind === kind && x.done).reverse();
  // 🍷 el banquete suena: vajilla, copas, charla y la chimenea, mientras dura
  const enMesa = kind === 'banquete' && !!e && !e.done;
  useEffect(() => {
    if (!enMesa) return;
    sfx.preload('banquete_brindis', 'banquete_vino', 'banquete_vajilla');
    return sfx.loop('banquete_ambiente', 0.18);
  }, [enMesa]);
  const start = () => {
    const n = nuevaEscena(kind, pick, gus, kind === 'visita' ? est : undefined);
    if (!n) return;
    setId(n.id);
    setAfter(null);
    if (kind !== 'duelo') void step(n.id, ''); // en el duelo, el primer movimiento es tuyo
  };
  const step = async (sid: string, said: string) => {
    if (busy) return;
    setBusy(true);
    setLive('');
    setRey('');
    const r = await narrarTramo(sid, said, setLive).finally(() => setBusy(false));
    setLive('');
    if (!r) setLive(L('(La vela parpadea: DeepSeek no responde. Prueba otra vez.)', '(The candle flickers: DeepSeek is not responding. Try again.)'));
    else {
      if (!cine) leer(r.text); // en la película, la voz va plano a plano
      if (r.notes.length) onNotes(r.notes);
    }
    onChange();
  };
  const tell = async () => {
    if (!e || busy) return;
    setBusy(true);
    setLive('');
    const o = await contarAGustavo(e.id, extra, setLive).finally(() => setBusy(false));
    setLive('');
    setAfter(o);
    if (o) leer(o.text);
    onChange();
  };
  const rima = async () => {
    if (!e || busy) return;
    setBusy(true);
    setLive('');
    const o = await rimaDeEscena(e.id, setLive).finally(() => setBusy(false));
    setLive('');
    setAfter(o);
    if (o) leer(o.text);
    onChange();
  };
  const stages = info.stages();
  const intro: Record<SalaKind, () => string> = {
    banquete: () => L('Invita a quien quieras a tu mesa. La Dama se sienta en un extremo, con su cuaderno junto al plato, y lo cuenta todo.', 'Invite whoever you like to your table. The Lady sits at one end, notebook by her plate, and tells it all.'),
    jardin: () => L('Un paseo por el Jardín del Reino con quien quieras. La Dama camina unos pasos detrás y lo cuenta.', 'A walk through the Garden of the Realm with whoever you like. The Lady walks a few steps behind and tells it.'),
    duelo: () =>
      L('Reta a quien quieras (uno cada vez): Grakkuz, el Comandante, Vhorska, Circe… Suele ser amistoso. Describe tu movimiento en cada asalto; la Dama hace de jueza y lo cuenta. Lo ingenioso funciona; lo absurdo, no. Escribe «me rindo» para rendirte.',
        'Challenge whoever you like (one at a time): Grakkuz, the Commander, Vhorska, Circe… Usually friendly. Describe your move each round; the Lady judges and tells it. Cleverness works; nonsense does not. Type “I yield” to surrender.',
      ),
    visita: () => L('Enseña a tus invitados la estancia del palacio que quieras. Quien vive allí os recibe (Circe en el cuartel, la Cogitadora en su gabinete, la Dama en la biblioteca…), y cada invitado reacciona a su manera.', 'Show your guests whichever palace room you like. Whoever lives there receives you (Circe in the quarters, the Cogitator in her cabinet, the Lady in the library…), and each guest reacts in their own way.'),
    aposentos: () => L('Tus aposentos, de noche, con quien quieras. La Dama no suele estar: lo cuenta la vela, y después, si quieres, se lo cuentas en secreto. O elígela a ella y pasad la noche hablando a solas.', 'Your chambers, at night, with whoever you like. The Lady is usually not there: the candle tells it, and afterwards, if you wish, you tell her in secret. Or pick her and spend the night talking alone.'),
  };
  if (!e)
    return (
      <div className="h-full space-y-3 overflow-y-auto p-3">
        {/* 🏰 la ilustración de la estancia (public/estancias), si la hay */}
        {img && <img src={img} alt="" className="h-44 w-full rounded-lg border border-red-900/50 object-cover" />}
        <div className="font-display text-[16px] font-bold uppercase tracking-wider text-red-300">
          {info.sign} {info.name()}
        </div>
        <div className="text-[13px] text-slate-300">{intro[kind]()}</div>
        {kind === 'visita' && (
          <div className="flex flex-wrap gap-1">
            {Object.entries(VISITA_EST).filter(([k]) => k !== 'coliseo' || coliseos(gg) > 0).map(([k, v]) => (
              <button key={k} onClick={() => setEst(k)} className={`rounded border px-2 py-1 text-[12px] ${est === k ? 'border-red-500 bg-red-900/50 text-red-100' : 'border-white/15 text-slate-300 hover:bg-white/5'}`}>
                {v.sign} {v.name()}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-1">
          {/* 🪶 la Dama vive en palacio: se la puede elegir, incluso para estar a solas con ella (no en los duelos) */}
          {kind !== 'duelo' && (
            <button
              onClick={() => setGus(gus === 'presente' ? 'ausente' : 'presente')}
              title={L('La Dama del Recuerdo. Elígela sola para estar a solas con ella.', 'The Lady of Remembrance. Pick her alone to be alone with her.')}
              className={`rounded border px-2 py-1 text-[12px] ${gus === 'presente' ? 'border-amber-500 bg-amber-950/50 text-amber-100' : 'border-amber-700/40 text-amber-200/80 hover:bg-white/5'}`}
            >
              {gus === 'presente' ? '✓ ' : ''}🪶 {L('La Dama', 'The Lady')}
            </button>
          )}
          {invitables().map((q) => {
            const on = pick.includes(q);
            // 🛎 solo se sienta quien está en palacio (vive aquí o es huésped); a los demás, se les invita desde el palacio
            const fuera = !enPalacio(gg, q);
            return (
              <button
                key={q}
                disabled={fuera && !on}
                title={fuera ? L('No está en palacio: invítale desde el palacio (✉) y, si quiere, vendrá.', 'Not in the palace: invite them from the palace (✉) and, if willing, they will come.') : undefined}
                onClick={() => setPick(on ? pick.filter((x) => x !== q) : info.max === 1 ? [q] : pick.length < info.max ? [...pick, q] : pick)}
                className={`rounded border px-2 py-1 text-[12px] disabled:cursor-not-allowed disabled:opacity-30 ${on ? 'border-red-500 bg-red-900/50 text-red-100' : 'border-white/15 text-slate-300 hover:bg-white/5'}`}
              >
                {on ? '✓ ' : ''}
                {nombreDe(gg, q)}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-1 text-[12px]">
          <span className="text-slate-400">🪶 {L('La Dama', 'The Lady')}:</span>
          {(
            [
              ['presente', L('está presente', 'is present'), L('Narra en primera persona, sentado entre vosotros.', 'Narrates in first person, among you.')],
              ['ausente', L('no está (se lo cuentas)', 'is absent (you tell him)'), L('No está, pero lo sabe todo porque se lo cuentas, y lo narra él.', 'Not there, but he knows everything because you tell him, and he narrates it.')],
              ['contexto', L('según el contexto', 'as context dictates'), L('Decide la escena: puede estar, llegar a mitad, irse o enterarse después.', 'The scene decides: he may be there, arrive midway, leave or hear of it later.')],
            ] as [Presencia, string, string][]
          ).map(([k, n, t]) => (
            <button key={k} title={t} onClick={() => setGus(k)} className={`rounded border px-2 py-0.5 ${gus === k ? 'border-amber-500 bg-amber-950/50 text-amber-100' : 'border-white/15 text-slate-400 hover:bg-white/5'}`}>
              {n}
            </button>
          ))}
        </div>
        {kind !== 'duelo' && (
          <label className="flex items-center gap-1.5 text-[12px] text-slate-300">
            <input type="checkbox" checked={cine} onChange={(ev) => setCine(ev.target.checked)} />
            🎬 {L('En modo película: se ve sola, con cuadros y voz; si no dices nada, es silencio', 'Film mode: it plays by itself, with paintings and voice; if you say nothing, it is silence')}
          </label>
        )}
        {!pick.length && gus === 'presente' && kind !== 'duelo' && (
          <div className="text-[12px] italic text-amber-200/80">{L('🕯 A solas con la Dama.', '🕯 Alone with the Lady.')}</div>
        )}
        <button disabled={(!pick.length && (gus !== 'presente' || kind === 'duelo')) || busy} onClick={start} className="rounded bg-red-800 px-4 py-1.5 font-display text-[13px] font-bold uppercase tracking-wider hover:bg-red-700 disabled:opacity-40">
          {kind === 'visita' ? L(`🚶 Enseñarles ${VISITA_EST[est]?.name() ?? ''}`, `🚶 Show them ${VISITA_EST[est]?.name() ?? ''}`) : kind === 'duelo' ? L('⚔ Lanzar el guante', '⚔ Throw down the gauntlet') : kind === 'banquete' ? L('🍷 Que empiece el banquete', '🍷 Let the banquet begin') : kind === 'jardin' ? L('🌹 Salir al jardín', '🌹 Step into the garden') : L('🕯 Cerrar la puerta', '🕯 Close the door')}
        </button>
        {pasadas.length > 0 && (
          <div className="space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-slate-500">{L('Veladas anteriores', 'Past evenings')}</div>
            {pasadas.slice(0, 8).map((x) => (
              <button key={x.id} onClick={() => (setId(x.id), setAfter(null))} className="block w-full rounded border border-white/10 px-2 py-1 text-left text-[12px] hover:bg-white/5">
                T{x.turn} · {x.guests.map((q) => nombreDe(gg, q)).join(', ') || L('🪶 a solas con la Dama', '🪶 alone with the Lady')}
                {x.kind === 'aposentos' && x.told ? ` · ${L('contado a la Dama', 'told to the Lady')}` : ''}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  return (
    <div className="flex h-full flex-col p-3">
      {cine && kind !== 'duelo' && <SalaPelicula key={e.id} e={e} busy={busy} onSay={(t) => void step(e.id, t)} onClose={() => setCine(false)} />}
      <div className="mb-1 flex items-center gap-2 text-[12px]">
        <span className="font-display font-bold uppercase tracking-wider text-red-300">
          {info.sign} {info.name()}
        </span>
        <span className="text-slate-400">· {e.guests.map((q) => nombreDe(gg, q)).join(', ') || L('a solas', 'alone')}</span>
        <span className="flex items-center gap-1 text-slate-300" title={L('La Dama acompaña al Rey', 'The Lady accompanies the King')}>
          <Foto dir="retratos" k="dama" sign="💀" name={L('La Dama', 'The Lady')} className="h-6 w-6" round label={false} /> {L('y la Dama', 'and the Lady')}
        </span>
        {e.hp ? (
          <span className="ml-auto flex items-center gap-3">
            {(['rey', 'rival'] as const).map((w) => (
              <span key={w} className="flex items-center gap-1">
                <span className="text-slate-400">{w === 'rey' ? L('👑 Tú', '👑 You') : nombreDe(gg, e.guests[0])}</span>
                <span className="font-mono text-red-300">{'█'.repeat(e.hp![w])}<span className="text-slate-700">{'█'.repeat(Math.max(0, 6 - e.hp![w]))}</span></span>
              </span>
            ))}
            {e.winner && <b className="text-amber-200">{e.winner === 'rey' ? L('¡Victoria!', 'Victory!') : e.winner === 'rival' ? L('Derrota', 'Defeat') : L('Tablas', 'Draw')}</b>}
          </span>
        ) : (
        <span className="ml-auto text-slate-500">
          {stages.map((s, i) => (
            <span key={s} className={i < e.stage ? 'text-amber-300' : i === e.stage && !e.done ? 'text-red-200' : ''}>
              {i ? ' · ' : ''}
              {s}
            </span>
          ))}
        </span>
        )}
        {kind !== 'duelo' && (
          <button onClick={() => (hush(), setCine(true))} className="rounded border border-red-500/50 px-2 text-red-100 hover:bg-red-900/40">
            🎬 {e.done ? L('Ver como película', 'Watch as a film') : L('Modo película', 'Film mode')}
          </button>
        )}
        <button onClick={() => (setId(null), setPick([]), setAfter(null))} className="rounded border border-white/15 px-2 text-slate-300 hover:bg-white/5">
          {e.done ? L('Volver', 'Back') : L('Salir (sigue luego)', 'Leave (resume later)')}
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded border border-white/10 bg-black/40 p-4">
        {e.parts.map((p, i) =>
          p.who === 'rey' ? (
            <div key={i} className="ml-auto max-w-[80%] rounded border border-red-800/50 bg-red-950/30 px-2 py-1 text-[13px] italic text-red-100">
              👑 {p.text}
            </div>
          ) : (
            <Pluma key={i} text={p.text} />
          ),
        )}
        {live && <Pluma text={live} live={busy} />}
        {busy && !live && <div className="text-[12px] italic text-amber-300/70">{kind === 'aposentos' ? L('La vela chisporrotea…', 'The candle sputters…') : L('La Dama moja la pluma…', 'The Lady dips her pen…')}</div>}
        {e.done && (
          <Ilustracion
            id={`escena_${e.id}`}
            rodaje={e.id}
            estancia={e.kind === 'banquete' ? 'comedor' : e.kind === 'visita' ? (e.est ?? 'trono') : e.kind}
            texto={e.parts
              .filter((p) => p.who === 'narra')
              .slice(-2)
              .map((p) => p.text)
              .join('\n')}
            className="max-h-[48vh]"
          />
        )}
        {after && (
          <div className="rounded border border-amber-700/40 bg-amber-950/20 p-3">
            <div className="mb-1 font-display font-bold text-amber-200">
              {after.sealed ? '🔒 ' : '✒ '}
              {after.title}
            </div>
            <Pluma text={after.text} />
            {after.sealed && <div className="mt-1 text-[11px] italic text-slate-400">{L('Lo ha guardado en el cofre, bajo llave.', 'He has locked it in the chest.')}</div>}
          </div>
        )}
        <div ref={end} />
      </div>
      {!e.done ? (
        <div className="mt-2 flex gap-1">
          <input
            value={rey}
            onChange={(ev) => setRey(ev.target.value)}
            onKeyDown={(ev) => ev.key === 'Enter' && (kind !== 'duelo' || rey.trim()) && void step(e.id, rey)}
            placeholder={
              kind === 'duelo'
                ? L('Tu movimiento: «finta a la izquierda y barrido con la cadena»…', 'Your move: “feint left and sweep with the chain”…')
                : L('Lo que dices o haces (opcional): un brindis, una pregunta a alguien, un gesto…', 'What you say or do (optional): a toast, a question, a gesture…')
            }
            className="flex-1 rounded border border-white/15 bg-black/60 px-2 py-1 text-[13px]"
          />
          <button disabled={busy || (kind === 'duelo' && !rey.trim())} onClick={() => void step(e.id, rey)} className="rounded bg-red-800 px-3 text-[12px] font-bold uppercase hover:bg-red-700 disabled:opacity-40">
            {kind === 'duelo' ? L('⚔ Atacar ▸', '⚔ Strike ▸') : e.parts.length ? `${L('Siguiente', 'Next')}: ${stages[Math.min(e.stage, stages.length - 1)]} ▸` : L('Empezar ▸', 'Begin ▸')}
          </button>
        </div>
      ) : kind === 'aposentos' ? (
        !e.told && (
          <div className="mt-2 flex gap-1">
            <input
              value={extra}
              onChange={(ev) => setExtra(ev.target.value)}
              placeholder={L('Algo más que quieras contarle (opcional)…', 'Anything else you want to tell him (optional)…')}
              className="flex-1 rounded border border-white/15 bg-black/60 px-2 py-1 text-[13px]"
            />
            <button disabled={busy} onClick={() => void tell()} className="rounded border border-amber-700/60 bg-amber-950/40 px-3 text-[12px] font-bold text-amber-100 hover:bg-amber-900/50 disabled:opacity-40">
              🤫 {L('Contárselo a la Dama en secreto', 'Tell the Lady in secret')}
            </button>
          </div>
        )
      ) : kind === 'duelo' ? null : (
        !after && (
          <div className="mt-2">
            <button disabled={busy} onClick={() => void rima()} className="rounded border border-amber-700/60 bg-amber-950/40 px-3 py-1 text-[12px] font-bold text-amber-100 hover:bg-amber-900/50 disabled:opacity-40">
              ✒ {L('Pedirle una rima de esta velada', 'Ask him for a rhyme of this evening')}
            </button>
          </div>
        )
      )}
    </div>
  );
}
