// 🏰 EL PALACIO DE ROCA NEGRA: la partida se juega como un cuento. Se empieza aquí, no en el mapa. El Rey recorre
// las estancias y parlamenta con los personajes; cuando ha decidido, baja a la mesa de mando (el mapa galáctico).
// Cada estancia busca su ilustración en public/estancias/<clave>.jpg; si aún no hay, se ve su emoji y «📷».
import { banquetePendiente } from './galaxia/llama';
import { col, coliseos } from './galaxia/coliseo';
import Ilustracion from './Ilustracion';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { L, useLang } from '../i18n';
import Foto, { useFoto } from './Foto';
import type { GState } from './galaxia/estado';
import { pol } from './galaxia/politica';
import { dip } from './galaxia/diplomacia';
import { audience } from './galaxia/hitos';
import { meetingName } from './Intercom';
import { meetingDoor, type Meeting } from './galaxia/intercom';
import { QUIENES, type Quien } from './alma/red';
import { nombreDe, VISITA_EST } from './galaxia/becquer';
import { alcanzable, amanecer, caraDe, cuento, despedir, enCamino, enPalacio, ganas, invitadoHoy, invitar, notaTexto, parlamentado, presentes, type Invitacion } from './galaxia/cuento';
import { hush, speak, speakScene, type VoiceRole } from './voice';
import { circeDossier, operationRoom, reviewableOperation } from './galaxia/operacionesCirce';

export type Estancia = 'asamblea' | 'trono' | 'cuartel' | 'gabinete' | 'biblioteca' | 'comedor' | 'jardin' | 'aposentos' | 'duelos' | 'embajadas' | 'templo' | 'inteligencia' | 'coliseo';

interface Info {
  k: Estancia;
  sign: string;
  name: () => string;
  who: () => string;
  /** retratos de quien está (claves de public/retratos) */
  caras: string[];
  /** otra imagen si aún no hay la de la estancia */
  alt?: string;
}
export const ESTANCIAS: Info[] = [
  { k: 'asamblea', sign: '🏛', name: () => L('Sala de Asambleas', 'Assembly Hall'), who: () => L('Delegados de las comunas, sindicatos y gobernadores', 'Commune delegates, unions and governors'), caras: ['ysolda'], alt: `${import.meta.env.BASE_URL}estancias/asamblea.jpg` },
  { k: 'trono', sign: '♛', name: () => L('Salón del Trono', 'Throne Hall'), who: () => L('La sala de gobierno: tus órdenes y la vista rápida', 'The government hall: your orders and the quick view'), caras: ['circe', 'cogitadora'], alt: `${import.meta.env.BASE_URL}art/trono_anarquista.jpg` },
  { k: 'cuartel', sign: '🜏', name: () => L('Cuartel de la Legión', 'Legion Quarters'), who: () => L('Circe, tu hija y lugarteniente', 'Circe, your daughter and lieutenant'), caras: ['circe'] },
  { k: 'gabinete', sign: '⚙', name: () => L('Gabinete de la Cogitadora', 'Cogitator’s Cabinet'), who: () => L('La Cogitadora: consejo, lecciones e informe', 'The Cogitator: advice, lessons and report'), caras: ['cogitadora'] },
  { k: 'biblioteca', sign: '🪶', name: () => L('Biblioteca', 'Library'), who: () => L('La Dama del Recuerdo: rimas, leyendas y su cofre', 'The Lady of Remembrance: rhymes, legends and her chest'), caras: ['dama-recuerdo'] },
  { k: 'embajadas', sign: '📡', name: () => L('Sala de Embajadas', 'Embassy Hall'), who: () => L('Caudillos, la Llama Negra y el enclave pirata', 'Warlords, the Black Flame and the pirate enclave'), caras: ['llama', 'imperio', 'tau', 'orkos'] },
  { k: 'inteligencia', sign: '🕵', name: () => L('Sala de Inteligencia', 'Intelligence Room'), who: () => L('Espías y Mando Central', 'Spies and Central Command'), caras: [] },
  { k: 'templo', sign: '🕯', name: () => L('Templo', 'Temple'), who: () => L('Los Dioses del Caos, cuando se manifiestan', 'The Chaos Gods, when they manifest'), caras: [] },
  { k: 'comedor', sign: '🍷', name: () => L('Comedor', 'Banquet Hall'), who: () => L('Un banquete con quien invites', 'A banquet with whoever you invite'), caras: [] },
  { k: 'jardin', sign: '🌿', name: () => L('Jardín del Reino', 'Garden of the Realm'), who: () => L('Un paseo con quien quieras', 'A walk with whoever you like'), caras: [], alt: `${import.meta.env.BASE_URL}estancias/jardin-vacio.jpg` },
  { k: 'aposentos', sign: '🕯', name: () => L('Aposentos', 'Chambers'), who: () => L('De noche, con quien quieras', 'At night, with whoever you like'), caras: [] },
  { k: 'duelos', sign: '⚔', name: () => L('Sala de duelos', 'Dueling Hall'), who: () => L('Bátete con quien quieras', 'Fight whoever you like'), caras: [] },
  { k: 'coliseo', sign: '🏟', name: () => L('Coliseo', 'Coliseum'), who: () => L('Gladiadores y el Día de la Piña, con quien quieras en el palco', 'Gladiators and Pineapple Day, with whoever you like in the box'), caras: [] },
];

/** Avisos de cada estancia: quién te espera. */
function avisos(g: GState, meetings: Meeting[]): Partial<Record<Estancia, string>> {
  const p = pol(g);
  const calls = dip(g).calls.filter((c) => c.state === 'pendiente' && !c.mine).length;
  const aud = audience(g);
  const a: Partial<Record<Estancia, string>> = {};
  const abiertas = p.synd.filter((d) => d.promesa === undefined).length; // las prometidas al pueblo ya no reclaman
  if (abiertas || p.assembly.last?.pending) a.asamblea = L(`${abiertas} exigencia${abiertas === 1 ? '' : 's'}`, `${abiertas} demand${abiertas === 1 ? '' : 's'}`);
  if (calls) a.embajadas = L(`${calls} propuesta${calls === 1 ? '' : 's'}`, `${calls} offer${calls === 1 ? '' : 's'}`);
  if (aud) a.templo = L('Los dioses te llaman', 'The gods summon you');
  if (col(g).cautivos.length) a.coliseo = L(`⛓ ${col(g).cautivos.length} cautivo${col(g).cautivos.length > 1 ? 's' : ''} esperan`, `⛓ ${col(g).cautivos.length} captive${col(g).cautivos.length > 1 ? 's' : ''} waiting`);
  if (banquetePendiente(g)) a.comedor = L('🍷 Vhorska aceptó tu invitación', '🍷 Vhorska accepted your invitation');
  const doors = [...new Set(meetings.map(meetingDoor))];
  for (const door of doors) {
    const names = [...new Set(meetings.filter((m) => meetingDoor(m) === door).map(meetingName))].join(', ');
    const text = L(`Te espera: ${names}`, `Waiting for you: ${names}`);
    a[door] = a[door] ? `${text} · ${a[door]}` : text;
  }
  const dossier = circeDossier(g);
  if (dossier) for (const { k } of ESTANCIAS) {
    const count = dossier.items.filter((item) => reviewableOperation(g, dossier, item) && operationRoom(item) === k).length;
    if (count) {
      const notice = L(`Órdenes por revisar: ${count}`, `Orders to review: ${count}`);
      a[k] = a[k] ? `${a[k]} · ${notice}` : notice;
    }
  }
  return a;
}

function Tarjeta({ e, aviso, cerrada, onGo }: { e: Info; aviso?: string; cerrada?: string; onGo: () => void }) {
  const url = useFoto('estancias', e.k === 'asamblea' ? 'asamblea-viva' : e.k, e.alt ? [e.alt] : []);
  return (
    <button
      onClick={onGo}
      disabled={!!cerrada}
      title={cerrada ?? aviso ?? e.who()}
      className={`group relative block aspect-video w-full overflow-hidden rounded-lg border text-left transition ${cerrada ? 'cursor-not-allowed border-white/10 opacity-50' : 'border-red-900/60 hover:-translate-y-0.5 hover:border-red-500 hover:shadow-[0_0_24px_rgba(220,38,38,0.35)]'} ${aviso ? 'ring-2 ring-red-500/70' : ''}`}
    >
      {url ? (
        <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover brightness-110 saturate-[1.1] transition duration-700 group-hover:scale-105 group-hover:brightness-125" />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-red-950/80 to-black">
          <span className="text-4xl opacity-70">{e.sign}</span>
          <span className="mt-1 text-[10px] text-slate-500">📷 public/estancias/{e.k}.jpg</span>
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 via-35% to-transparent to-60%" />
      {aviso && <span className="absolute right-2 top-2 max-w-[calc(100%-16px)] rounded-full bg-red-700 px-2 py-0.5 text-[11px] font-bold text-white"><span aria-hidden="true">🔔 </span>{aviso}</span>}
      <div className="absolute inset-x-0 bottom-0 p-2.5 [text-shadow:0_1px_3px_#000,0_0_8px_#000]">
        <div className="font-display text-[15px] font-bold uppercase tracking-wider text-red-200">
          {e.sign} {e.name()}
        </div>
        <div className="flex items-end gap-2">
          <span className="min-w-0 flex-1 text-[11px] leading-tight text-slate-300">{cerrada ?? e.who()}</span>
          <span className="flex -space-x-2">
            {e.caras.map((c) => (
              <Foto key={c} dir="retratos" k={c} sign="·" name={c} className="h-7 w-7 border border-black" round label={false} />
            ))}
          </span>
        </div>
      </div>
    </button>
  );
}

type SalaK = 'banquete' | 'jardin' | 'aposentos' | 'duelo';

/** ✉ Invitar a palacio: a quien se le pueda escribir; viene si quiere. */
function Invitar({ g, onDone }: { g: GState; onDone: () => void }) {
  const [q, setQ] = useState<Quien | null>(null);
  const [nota, setNota] = useState('');
  const [busy, setBusy] = useState(false);
  const [resp, setResp] = useState<Invitacion | null>(null);
  const lista = QUIENES.filter((x) => alcanzable(g, x));
  const humor = (x: Quien) => {
    const v = ganas(g, x);
    return v >= 70 ? L('te tiene ganas', 'eager to see you') : v >= 40 ? L('vendría', 'would come') : v >= 25 ? L('dudaría', 'hesitant') : L('no quiere verte', 'wants nothing of you');
  };
  const enviar = async () => {
    if (!q || busy) return;
    setBusy(true);
    const r = await invitar(g, q, nota).finally(() => setBusy(false));
    setResp(r);
    speakScene(r.texto, VOZ[r.q] ?? 'becquer');
  };
  return (
    <div className="rounded-xl border border-red-900/60 bg-black/80 p-4">
      <div className="mb-2 font-display text-[14px] font-bold uppercase tracking-widest text-red-300">✉ {L('Invitar a palacio', 'Invite to the palace')}</div>
      {resp ? (
        <div className="space-y-2">
          <div className="flex items-start gap-3">
            <Foto dir="retratos" k={caraDe(resp.q)} sign="✉" name={nombreDe(g, resp.q)} className="h-14 w-14 shrink-0" round label={false} />
            <div>
              <div className={`text-[12px] font-bold uppercase tracking-wider ${resp.acepta ? 'text-emerald-300' : 'text-red-400'}`}>
                {nombreDe(g, resp.q)} · {resp.acepta ? L('acepta: llega mañana', 'accepts: arrives tomorrow') : L('declina', 'declines')}
              </div>
              <p className="mt-1 whitespace-pre-line font-serif text-[15px] italic text-slate-200">{resp.texto}</p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => (setResp(null), setQ(null), setNota(''))} className="rounded border border-white/20 px-3 py-1 text-[12px] hover:bg-white/10">
              {L('Invitar a otro', 'Invite someone else')}
            </button>
            <button onClick={onDone} className="rounded bg-red-800 px-3 py-1 text-[12px] font-bold hover:bg-red-700">
              {L('Cerrar', 'Close')}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {lista.map((x) => {
              const ya = enPalacio(g, x) || enCamino(g, x);
              const hoy = invitadoHoy(g, x);
              return (
                <button
                  key={x}
                  disabled={ya || hoy}
                  onClick={() => setQ(x)}
                  title={ya ? L('Ya está en palacio o de camino', 'Already here or on the way') : hoy ? L('Ya le invitaste hoy', 'Already invited today') : humor(x)}
                  className={`flex items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2.5 text-[12px] disabled:opacity-35 ${q === x ? 'border-red-500 bg-red-900/50' : 'border-white/15 hover:bg-white/5'}`}
                >
                  <Foto dir="retratos" k={caraDe(x)} sign="·" name={nombreDe(g, x)} className="h-6 w-6" round label={false} />
                  {nombreDe(g, x)}
                  {!ya && !hoy && <span className="text-[10px] text-slate-500">· {humor(x)}</span>}
                </button>
              );
            })}
          </div>
          {q && (
            <>
              <textarea
                rows={2}
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                placeholder={L(`Unas líneas para ${nombreDe(g, q)} (opcional; una buena carta convence a los dudosos)`, `A few lines for ${nombreDe(g, q)} (optional; a good letter sways the hesitant)`)}
                className="w-full rounded border border-red-900/60 bg-black p-2 text-[14px] outline-none focus:border-red-500"
              />
              <div className="flex justify-end gap-2">
                <button onClick={onDone} className="rounded border border-white/20 px-3 py-1 text-[12px] hover:bg-white/10">
                  {L('Cancelar', 'Cancel')}
                </button>
                <button onClick={() => void enviar()} disabled={busy} className="rounded bg-red-800 px-4 py-1 text-[13px] font-bold hover:bg-red-700 disabled:opacity-50">
                  {busy ? L('El mensajero vuela…', 'The messenger flies…') : L('Enviar la invitación ✉', 'Send the invitation ✉')}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const VOZ: Partial<Record<Quien, VoiceRole>> = { vhorska: 'vhorska', morvax: 'morvax', imperio: 'bombast', tau: 'austral', orkos: 'grakkuz', circe: 'circe', cogitadora: 'cogitador', khorne: 'khorne', tzeentch: 'tzeentch', nurgle: 'nurgle', slaanesh: 'slaanesh' };

export default function Palacio({
  g,
  noche,
  onGo,
  onSala,
  onMesa,
  onVisita,
  onPrologo,
  onTutorial,
  intercom,
  meetings,
  cubierto,
}: {
  g: GState;
  noche: string[];
  onGo: (k: Estancia) => void;
  onSala: (k: SalaK, q: Quien) => void;
  onMesa: () => void;
  onVisita?: (k: Estancia) => void; // 🚶 enseñar una estancia a los invitados
  cubierto?: boolean; // otra capa está encima: sus controles no reciben foco
  onPrologo: () => void;
  onTutorial?: () => void;
  intercom?: ReactNode;
  meetings: Meeting[];
}) {
  useLang();
  // 🏟 el Coliseo se abre cuando hay al menos uno construido (lo desbloquea Ley Marcial)
  const sinColiseo = coliseos(g) ? undefined : L('Cerrado: construye un Coliseo en alguno de tus mundos (se desbloquea investigando Ley Marcial).', 'Closed: build a Coliseum on one of your worlds (unlocked by researching Martial Law).');
  const fondo = useFoto('estancias', 'palacio', [`${import.meta.env.BASE_URL}art/trono_anarquista.jpg`]);
  const av = avisos(g, meetings);
  const templo = audience(g) ? undefined : L('Cerrado: los dioses solo se manifiestan tras una gran gesta', 'Closed: the gods only manifest after a great deed');
  // 🌅 el amanecer de la jornada (una vez por turno), leído por la cronista
  const [alba] = useState(() => {
    const c = cuento(g);
    const nuevo = c.alba?.turn !== g.turn || !c.alba.visto;
    const l = amanecer(g, Object.entries(av).map(([k, v]) => `${ESTANCIAS.find((e) => e.k === k)?.name()}: ${v}`), noche);
    return nuevo ? l : null;
  });
  const [verAlba, setVerAlba] = useState(!!alba);
  // 🌙 el anochecer de la jornada anterior (se narra mientras deliberan los imperios; puede llegar un poco tarde)
  const nocheDe = () => (cuento(g).noches ?? []).find((x) => x.turn === g.turn - 1 && !x.visto);
  const [nocheTxt, setNocheTxt] = useState(() => (alba ? nocheDe()?.text ?? null : null));
  // 🎉 lo que el pueblo celebró la jornada anterior (botaduras, obras, colonias…)
  const fiestaDe = () => (cuento(g).fiestas ?? []).find((x) => x.turn === g.turn - 1 && !x.visto);
  const [fiestaTxt, setFiestaTxt] = useState<string | null>(null);
  useEffect(() => {
    if (!alba || fiestaTxt) return;
    let k = 0;
    const tick = () => {
      const f = fiestaDe();
      if (f) return (f.visto = true), setFiestaTxt(f.text), speakScene(f.text, 'becquer'), true;
      return ++k > 45;
    };
    if (tick()) return;
    const iv = setInterval(() => tick() && clearInterval(iv), 2000);
    return () => clearInterval(iv);
  }, [alba, g, fiestaTxt]);
  const leida = useRef(false);
  useEffect(() => {
    const c = cuento(g);
    if (c.alba) c.alba.visto = true;
    if (!alba || leida.current) return;
    leida.current = true;
    const n0 = nocheDe();
    if (n0) (n0.visto = true), speakScene(n0.text, 'becquer');
    speakScene(alba.join(' '), 'becquer');
  }, [alba, g]);
  useEffect(() => {
    if (!alba || nocheTxt) return;
    // si aún no ha llegado, se espera un rato
    let k = 0;
    const iv = setInterval(() => {
      const n = nocheDe();
      if (n) (n.visto = true), setNocheTxt(n.text), speakScene(n.text, 'becquer'), clearInterval(iv);
      else if (++k > 45) clearInterval(iv);
    }, 2000);
    return () => clearInterval(iv);
  }, [alba, g, nocheTxt]);
  const [inv, setInv] = useState(false);
  const [cuad, setCuad] = useState(false);
  const [, bump] = useState(0);
  const hs = presentes(g);
  const libre = parlamentado(g);
  const cuaderno = [...(cuento(g).cuaderno ?? [])].reverse().slice(0, 60);
  return (
    <div inert={cubierto} className="fixed inset-0 z-[124] flex flex-col bg-black text-slate-100">
      {fondo && <div className="absolute inset-0 bg-cover bg-center opacity-60" style={{ backgroundImage: `url(${fondo})` }} />}
      <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/40 to-black/85" />
      <header className="relative z-10 flex flex-wrap items-center gap-4 border-b border-red-900/60 px-6 py-3">
        <Foto dir="retratos" k="rey" sign="♛" name={L('El Rey Anarquista', 'The Anarchist King')} className="h-14 w-14 border-2 border-red-700" round label={false} />
        <div className="min-w-0 flex-1">
          <div className="font-display text-2xl font-bold uppercase tracking-[0.25em] text-red-300">{L('Palacio de Roca Negra', 'Black Rock Palace')}</div>
          <div className="text-[13px] text-slate-400">
            {L(`Jornada ${g.turn} · el Rey Anarquista recorre su palacio. Antes de mandar, se parlamenta.`, `Day ${g.turn} · the Anarchist King walks his palace. Before commanding, one parleys.`)}
            {cuento(g).rasgo && <span className="ml-2 italic text-red-300/80">«{cuento(g).rasgo}»</span>}
          </div>
        </div>
        {intercom}
        {onTutorial && (
          <button onClick={onTutorial} className="rounded-lg border border-red-900/70 px-3 py-2 text-[13px] text-red-200 hover:bg-red-950/60">
            {L('❓ Tutorial', '❓ Tutorial')}
          </button>
        )}
        <button onClick={() => setCuad(!cuad)} className={`rounded-lg border px-3 py-2 text-[13px] hover:bg-red-950/60 ${cuad ? 'border-red-500 text-red-100' : 'border-red-900/70 text-red-200'}`}>
          📓 {L('Cuaderno', 'Notebook')}
        </button>
        <button
          onClick={onPrologo}
          className="rounded-lg border border-red-900/70 px-3 py-2 text-[13px] text-red-200 hover:bg-red-950/60"
          title={L('Recordar cómo empezó todo: el desayuno y la aclamación en la Asamblea', 'Recall how it all began: the breakfast and the acclamation in the Assembly')}
        >
          📖 {L('Cómo empezó todo', 'How it all began')}
        </button>
        <button
          onClick={onMesa}
          disabled={!libre}
          className="rounded-lg border-2 border-red-600 bg-red-950/70 px-5 py-3 font-display text-[15px] font-bold uppercase tracking-widest text-red-100 shadow-[0_0_20px_rgba(220,38,38,0.35)] hover:bg-red-800 disabled:cursor-not-allowed disabled:border-white/15 disabled:bg-black/60 disabled:text-slate-500 disabled:shadow-none"
          title={libre ? L('Bajar a la mesa de mando: el mapa galáctico, donde se dan las órdenes', 'Go down to the command table: the galactic map, where orders are given') : L('Antes de mandar, parlamenta con alguien en alguna estancia', 'Before commanding, parley with someone in one of the rooms')}
        >
          🗺 {L('Mesa de mando', 'Command table')}
          {!libre && <div className="text-[10px] normal-case tracking-normal">{L('antes, habla con alguien', 'first, talk to someone')}</div>}
        </button>
      </header>
      <div className="relative flex min-h-0 flex-1">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6">
          {verAlba && alba && (
            <div className="mx-auto max-w-[1500px] rounded-xl border border-amber-800/50 bg-gradient-to-r from-amber-950/50 to-black/70 p-4">
              <div className="mb-1 flex items-center justify-between">
                <span className="font-display text-[13px] font-bold uppercase tracking-widest text-amber-300">🌅 {L('Amanece', 'Dawn')}</span>
                <button onClick={() => (hush(), setVerAlba(false))} className="text-[12px] text-slate-400 hover:text-white">
                  ✕
                </button>
              </div>
              {nocheTxt && (
                <div className="mb-3 border-b border-amber-900/40 pb-3">
                  <div className="mb-1 font-display text-[12px] font-bold uppercase tracking-widest text-indigo-300">🌙 {L(`Anocheció la jornada ${g.turn - 1}`, `Nightfall of day ${g.turn - 1}`)}</div>
                  <div className="flex gap-3">
                    <p className="flex-1 whitespace-pre-line font-serif text-[16px] italic leading-relaxed text-slate-300">{nocheTxt}</p>
                    <Ilustracion id={`noche_${g.turn - 1}`} texto={nocheTxt} estancia="aposentos" className="w-[46%] shrink-0 self-start" />
                  </div>
                </div>
              )}
              {fiestaTxt && (
                <div className="mb-3 border-b border-amber-900/40 pb-3">
                  <div className="mb-1 font-display text-[12px] font-bold uppercase tracking-widest text-red-300">🎉 {L(`El pueblo celebra · jornada ${g.turn - 1}`, `The people celebrate · day ${g.turn - 1}`)}</div>
                  <div className="flex gap-3">
                    <p className="flex-1 whitespace-pre-line font-serif text-[16px] italic leading-relaxed text-slate-200">{fiestaTxt}</p>
                    <Ilustracion id={`fiesta_${g.turn - 1}`} texto={fiestaTxt} className="w-[40%] shrink-0 self-start" />
                  </div>
                </div>
              )}
              <div className="space-y-1 font-serif text-[16px] leading-relaxed text-slate-200">
                {alba.map((l, i) => (
                  <p key={i}>{l}</p>
                ))}
              </div>
            </div>
          )}
          {/* 🛎 los huéspedes: van y vienen si se les invita y si quieren */}
          <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-3 rounded-xl border border-red-900/50 bg-black/60 px-4 py-3">
            <span className="font-display text-[13px] font-bold uppercase tracking-widest text-red-300">🛎 {L('Huéspedes', 'Guests')}</span>
            {hs.length === 0 && <span className="text-[13px] text-slate-500">{L('Hoy no hay nadie de fuera en palacio.', 'No outsiders in the palace today.')}</span>}
            {hs.map((h) => (
              <div key={h.q} className="flex items-center gap-2 rounded-full border border-red-800/60 bg-red-950/30 py-1 pl-1 pr-2">
                <Foto dir="retratos" k={caraDe(h.q)} sign="·" name={nombreDe(g, h.q)} className="h-9 w-9" round label={false} />
                <div className="leading-tight">
                  <div className="text-[13px] font-bold text-red-100">{nombreDe(g, h.q)}</div>
                  <div className="text-[10px] text-slate-400">
                    {h.por === 'propia' ? L('vino por su cuenta', 'came uninvited') : L('invitado', 'guest')} · {L(`hasta la jornada ${h.hasta}`, `until day ${h.hasta}`)}
                  </div>
                </div>
                {(
                  [
                    ['banquete', '🍷', L('Sentarle a la mesa', 'Seat them at the table')],
                    ['jardin', '🌿', L('Pasear juntos por el jardín', 'Walk the garden together')],
                    ['aposentos', '🕯', L('A los aposentos', 'To the chambers')],
                    ['duelo', '⚔', L('Retar a duelo', 'Challenge to a duel')],
                  ] as [SalaK, string, string][]
                ).map(([k, s, t]) => (
                  <button key={k} title={t} onClick={() => onSala(k, h.q)} className="rounded-full px-1 text-[15px] hover:bg-white/10">
                    {s}
                  </button>
                ))}
                <button title={L('Despedir', 'Bid farewell')} onClick={() => (despedir(g, h.q), bump((x) => x + 1))} className="rounded-full px-1 text-[13px] text-slate-500 hover:bg-white/10 hover:text-white">
                  👋
                </button>
              </div>
            ))}
            {(cuento(g).huespedes ?? [])
              .filter((h) => h.desde > g.turn)
              .map((h) => (
                <span key={h.q} className="text-[12px] italic text-slate-400">
                  {L(`${nombreDe(g, h.q)} llega mañana`, `${nombreDe(g, h.q)} arrives tomorrow`)}
                </span>
              ))}
            <button onClick={() => setInv(!inv)} className="ml-auto rounded-lg border border-red-700 px-3 py-1 text-[13px] font-bold text-red-100 hover:bg-red-900/60">
              ✉ {L('Invitar a palacio', 'Invite to the palace')}
            </button>
          </div>
          {inv && (
            <div className="mx-auto max-w-[1500px]">
              <Invitar g={g} onDone={() => (setInv(false), bump((x) => x + 1))} />
            </div>
          )}
          <div className="mx-auto grid max-w-[1500px] grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {ESTANCIAS.map((e) => (
              <div key={e.k} className="relative">
                <Tarjeta e={e} aviso={av[e.k]} cerrada={e.k === 'templo' ? templo : e.k === 'coliseo' ? sinColiseo : undefined} onGo={() => onGo(e.k)} />
                {/* 🚶 enseñar la estancia a los huéspedes de la corte */}
                {onVisita && VISITA_EST[e.k] && presentes(g).length > 0 && !(e.k === 'coliseo' && sinColiseo) && (
                  <button
                    onClick={() => onVisita(e.k)}
                    title={L(`Enseñar ${e.name()} a tus invitados (${presentes(g).map((h) => nombreDe(g, h.q)).join(', ')})`, `Show ${e.name()} to your guests (${presentes(g).map((h) => nombreDe(g, h.q)).join(', ')})`)}
                    className="absolute left-2 top-2 rounded-full border border-red-500/60 bg-black/75 px-2 py-0.5 text-[11px] text-red-100 hover:bg-red-900/70"
                  >
                    🚶 {L('Enseñar', 'Show')}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
        {cuad && (
          <aside className="w-[340px] shrink-0 overflow-y-auto border-l border-red-900/60 bg-black/85 p-4">
            <div className="mb-2 font-display text-[14px] font-bold uppercase tracking-widest text-red-300">📓 {L('Cuaderno del Rey', 'The King’s notebook')}</div>
            {cuaderno.length === 0 && <div className="text-[13px] text-slate-500">{L('Aún no hay nada apuntado.', 'Nothing written yet.')}</div>}
            {cuaderno.map((x, i) => (
              <div key={i} className="border-b border-white/5 py-1 text-[13px] text-slate-300">
                <span className="mr-1 font-mono text-[11px] text-red-400">J{x.turn}</span>
                {notaTexto(x)}
              </div>
            ))}
          </aside>
        )}
      </div>
    </div>
  );
}
