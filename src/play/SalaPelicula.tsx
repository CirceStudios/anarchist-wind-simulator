// 🎬 MODO PELÍCULA de las salas (sobre todo los aposentos): la escena se ve como una película. Cada tramo narrado se parte
// en planos (párrafos) que la voz va leyendo con subtítulos, sobre el cuadro del tramo con un lento movimiento de cámara.
// Al acabar un tramo, el Rey tiene unos segundos para decir o hacer algo; si no contesta, se toma como silencio y sigue.
import { useEffect, useRef, useState } from 'react';
import { L, useLang } from '../i18n';
import { useFoto } from './Foto';
import { Lienzo, useDirector, type Toma } from './Director';
import { biblia, capitulo, encargo, guion, puestaFinal } from './tarantino';
import { hush, speakScene, speaking } from './voice';
import * as sfx from './sfx';
import { nombreDe, PRESENCIA_DEF, SALA_INFO, type Escena } from './galaxia/becquer';
import { caraDe } from './galaxia/cuento';
import { gstate } from './galaxia/estado';
import { caraCronista } from './Ilustracion';

type Parte = { who: 'narra' | 'rey'; text: string };

const ESPERA = 25; // segundos que tiene el Rey para hablar antes de que se tome como silencio
export const SILENCIO = () => L('(El Rey guarda silencio.)', '(The King stays silent.)');

/** Los planos de un tramo: frases agrupadas hasta ~240 letras (un subtítulo que se lee de un vistazo), sin cruzar párrafos. */
const PLANO_MAX = 240;
const planos = (t: string) =>
  t
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .flatMap((par) =>
      (par.match(/[^.!?…]+[.!?…]+[»”"')]*\s*|[^.!?…]+$/g) ?? [par]).reduce<string[]>((acc, f) => {
        const x = f.trim();
        if (!x) return acc;
        return acc.length && acc[acc.length - 1].length + x.length < PLANO_MAX ? [...acc.slice(0, -1), `${acc[acc.length - 1]} ${x}`] : [...acc, x];
      }, []),
    );
/** Un cuadro cada dos planos: la imagen cambia con lo que se está contando. */
const POR_CUADRO = 2;
const tomas = (ps: string[]) => Array.from({ length: Math.ceil(ps.length / POR_CUADRO) }, (_, j) => ps.slice(j * POR_CUADRO, j * POR_CUADRO + POR_CUADRO).join(' '));
/** Quién sale en una escena: su clave de retrato y cómo se le nombra en el texto. */
export type Quienes = { key: string; nombres: string[] }[];


/** Quien vive en cada estancia (para las visitas): sale en los cuadros aunque no sea invitado. */
const VIVE: Record<string, string> = { cuartel: 'circe', gabinete: 'cogitadora', asamblea: 'ysolda' };
/** 🍷 Lo que suena en un banquete según lo que se cuente. */
export const SONIDOS_BANQUETE: [RegExp, string][] = [
  [/brind|toast|alz\w* (su|la|las|sus) copas?|choc\w* (las )?copas|raise[sd]? (his|her|their) (goblet|cup|glass)/i, 'banquete_brindis'],
  [/vino|sirv[eiaó]|vierte|jarra|escanci|wine|pour/i, 'banquete_vino'],
  [/plato|bandeja|cubiert|cuchill|tenedor|vajilla|asado|trinch|plate|platter|dish|fork|knife|carv/i, 'banquete_vajilla'],
];
/** Una escena de las salas de la Dama (banquete, jardín, aposentos, visita) como película. */
export default function SalaPelicula({ e, busy, onSay, onClose }: { e: Escena; busy: boolean; onSay: (texto: string) => void; onClose: () => void }) {
  const info = SALA_INFO[e.kind];
  const g = gstate();
  const lugar = e.kind === 'banquete' ? 'comedor' : e.kind === 'visita' ? (e.est ?? 'trono') : e.kind;
  // el reparto: el Rey, sus invitados, la cronista si está, y quien vive en la estancia visitada
  const quienes: Quienes = [
    { key: 'rey', nombres: [L('el Rey', 'the King'), L('Majestad', 'Majesty'), L('padre', 'father')] },
    ...e.guests.map((q) => ({ key: caraDe(q), nombres: g ? [nombreDe(g, q), nombreDe(g, q).split(/[ ,]/)[0]] : [] })),
    ...((e.gus ?? PRESENCIA_DEF[e.kind]) !== 'ausente' || (e.kind === 'visita' && e.est === 'biblioteca') ? [{ key: caraCronista(), nombres: [L('la Dama', 'the Lady'), 'Dama', 'Lady'] }] : []),
    ...(e.kind === 'visita' && e.est && VIVE[e.est] && !e.guests.some((q) => caraDe(q) === VIVE[e.est!]) ? [{ key: VIVE[e.est], nombres: [VIVE[e.est] === 'circe' ? 'Circe' : VIVE[e.est] === 'ysolda' ? 'Ysolda' : L('la Cogitadora', 'the Cogitator')] }] : []),
  ];
  return (
    <Pelicula
      id={e.id}
      titulo={`${info.sign} ${info.name()}`}
      etapas={info.stages()}
      parts={e.parts}
      done={!!e.done}
      fondo={lugar}
      estancia={lugar}
      quienes={quienes}
      sonidos={e.kind === 'banquete' ? SONIDOS_BANQUETE : []}
      busy={busy}
      onSay={onSay}
      onClose={onClose}
    />
  );
}

/** 🎬 La película de cualquier escena narrada por tramos: `parts` (narración y lo que dice el Rey), `onSay` pide el siguiente tramo. */
export function Pelicula({
  id,
  titulo,
  etapas = [],
  parts,
  done,
  fondo: fondoKey,
  busy,
  onSay,
  onClose,
  silencio = SILENCIO,
  pregunta,
  quienes = [],
  estancia,
  sonidos = [],
}: {
  id: string;
  titulo: string;
  etapas?: string[];
  parts: Parte[];
  done: boolean;
  fondo: string;
  busy: boolean;
  onSay: (texto: string) => void;
  onClose: () => void;
  silencio?: () => string;
  pregunta?: string;
  quienes?: Quienes; // quién está en la escena (con retrato): salen en los cuadros, y siempre que se les nombre
  estancia?: string; // la estancia (public/estancias) como referencia del lugar
  sonidos?: [RegExp, string][]; // efectos según lo que cuente el plano (p. ej. un brindis)
}) {
  useLang();
  const narra = parts.filter((p) => p.who === 'narra');
  const fondo = useFoto('estancias', fondoKey);
  const [k, setK] = useState(0); // tramo que se está viendo
  const [p, setP] = useState(0); // plano dentro del tramo
  const [fase, setFase] = useState<'ver' | 'espera' | 'pensando'>('ver');
  const [cuenta, setCuenta] = useState(ESPERA);
  const [dice, setDice] = useState('');
  const [fin, setFin] = useState(false);
  const t0 = useRef(Date.now());
  const tramo = narra[k]?.text ?? '';
  const ps = planos(tramo);
  const plano = ps[p] ?? '';
  const ultimo = done && k >= narra.length - 1;
  // el Rey: lo que dijo antes de este tramo
  const reyAntes = (() => {
    const i = parts.indexOf(narra[k]);
    return i > 0 && parts[i - 1].who === 'rey' ? parts[i - 1].text : '';
  })();

  // 🎨 las tomas de toda la película: una cada dos planos, con quien se nombra en ese trozo (lo pinta el director, en orden)
  let n = 0;
  const todas: Toma[] = narra.flatMap((x, i) =>
    tomas(planos(x.text)).map((texto, j) => {
      const low = texto.toLowerCase();
      return { key: `${i}_${j}`, orden: n++, texto, forzar: quienes.filter((q) => q.nombres.some((nm) => nm && low.includes(nm.toLowerCase()))).map((q) => q.key) };
    }),
  );
  useEffect(() => () => hush(), []);

  // aún no hay nada narrado y nadie lo está narrando (la Asamblea espera a que hable el Rey): le toca
  useEffect(() => {
    if (fase === 'ver' && !narra.length && !busy) (setFase('espera'), setCuenta(ESPERA));
  }, [fase, narra.length, busy]);
  // llega un tramo nuevo mientras se espera: a verlo
  useEffect(() => {
    if (fase === 'pensando' && narra.length > k + 1) {
      setK(k + 1);
      setP(0);
      setFase('ver');
    }
    if (fase === 'pensando' && !busy && narra.length <= k + 1 && done) setFase('ver');
    // DeepSeek no respondió: se vuelve a dar la palabra al Rey en vez de quedarse colgada
    if (fase === 'pensando' && !busy && narra.length <= k + 1 && !done) {
      const t = setTimeout(() => (setFase('espera'), setCuenta(ESPERA)), 2500);
      return () => clearTimeout(t);
    }
  }, [narra.length, busy, fase]);

  // cada plano: la voz lo lee; al acabar (y tras un mínimo según su largo), el siguiente
  useEffect(() => {
    if (fase !== 'ver' || !plano) return;
    hush();
    speakScene(plano, 'becquer');
    // 🔊 lo que suena en este plano (un brindis, risas, la vajilla…)
    const son = sonidos.find(([re]) => re.test(plano));
    if (son) void sfx.sample(son[1], { vol: 0.5, delay: 0.4 });
    t0.current = Date.now();
    const min = Math.max(3500, plano.length * 55);
    const iv = setInterval(() => {
      const dt = Date.now() - t0.current;
      if (dt < min || (speaking() && dt < min * 3)) return;
      clearInterval(iv);
      if (p + 1 < ps.length) setP(p + 1);
      else if (!ultimo) (setFase('espera'), setCuenta(ESPERA));
      else setFin(true);
    }, 300);
    return () => clearInterval(iv);
  }, [k, p, fase, plano]);

  // la cuenta atrás: si el Rey no dice nada, es silencio
  useEffect(() => {
    if (fase !== 'espera') return;
    if (cuenta <= 0) return void decir(silencio());
    const t = setTimeout(() => setCuenta((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [fase, cuenta]);
  const decir = (txt: string) => {
    if (fase !== 'espera') return;
    setFase('pensando');
    setDice('');
    onSay(txt);
  };
  const saltar = () => {
    hush();
    if (fase === 'ver') {
      if (p + 1 < ps.length) setP(p + 1);
      else if (!ultimo) (setFase('espera'), setCuenta(ESPERA));
      else setFin(true);
    }
  };
  // el cuadro de este momento (el director lo tiene pintado o enseña el último bueno; si no hay ninguno, la estancia)
  const toma = Math.floor(p / POR_CUADRO);
  const pos = todas.find((t) => t.key === `${k}_${toma}`)?.orden ?? 0;
  // 🎬 Módulo Tarantino: biblia de la escena (reparto con vestuario fijo, lugar, luz) y guion de planos por tramo
  const narraRef = useRef(narra);
  narraRef.current = narra;
  const rodar = async (t: Toma) => {
    const [i, j] = t.key.split('_').map(Number);
    const ns = narraRef.current;
    if (!ns[i]) return null;
    const b = await biblia(id, ns.slice(0, 2).map((x) => x.text).join('\n\n'), quienes.map((q) => ({ key: q.key, nombre: q.nombres[0] ?? q.key })), estancia ?? fondoKey, titulo);
    if (!b) return null;
    const gu = await guion(id, i, tomas(planos(ns[i].text)), b, i > 0 ? puestaFinal(id, i - 1) : undefined);
    return gu?.[j] ? encargo(b, gu[j]) : null;
  };
  const cuadro = useDirector(id, todas, pos, { presentes: quienes.map((q) => q.key), estancia }, rodar);
  // los rótulos de capítulo: al empezar cada tramo, letras amarillas sobre negro
  const [rotulo, setRotulo] = useState<string | null>(null);
  useEffect(() => {
    if (fase !== 'ver' || p !== 0 || !narra[k]) return;
    setRotulo(capitulo(k, etapas[k] ?? titulo));
    const t = setTimeout(() => setRotulo(null), 3200);
    return () => clearTimeout(t);
  }, [k, fase, narra.length > k]);
  // la foto fija de la estancia (con otra gente y otra Dama) ya no abre la película: se empieza en negro con el rótulo hasta que
  // llega el primer cuadro del director; solo si tarda mucho (o no hay servicio de imágenes) se enseña la estancia
  const [tarde, setTarde] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setTarde(true), 45_000);
    return () => clearTimeout(t);
  }, []);
  const img = cuadro || (tarde ? fondo : null) || null;
  return (
    <div className="fixed inset-0 z-[150] overflow-hidden bg-black text-slate-100">
      <Lienzo src={img} />
      {rotulo && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/85" style={{ animation: 'peliFundido 0.6s ease-out' }}>
          <div className="px-8 text-center font-display text-[clamp(28px,5vw,64px)] font-black uppercase tracking-[0.12em] text-[#f5c518] [text-shadow:0_0_30px_rgba(245,197,24,0.25)]">{rotulo}</div>
        </div>
      )}
      <style>{`@keyframes peliFundido{from{opacity:0;filter:brightness(.2)}to{opacity:1}}`}</style>
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-black/50" />
      {/* bandas de cine */}
      <div className="absolute inset-x-0 top-0 h-[7vh] bg-black" />
      <div className="absolute inset-x-0 bottom-0 h-[7vh] bg-black" />
      <div className="absolute inset-x-0 top-[1.5vh] flex items-center gap-3 px-5 text-[12px]">
        <span className="font-display font-bold uppercase tracking-[0.3em] text-red-300">
          🎬 {titulo}
        </span>
        {etapas.length > 0 && <span className="text-slate-500">{etapas[Math.min(k, etapas.length - 1)]}</span>}
        <span className="ml-auto" />
        {fase === 'ver' && (
          <button onClick={saltar} className="rounded border border-white/20 px-2 py-0.5 hover:bg-white/10">
            ⏭ {L('Siguiente', 'Next')}
          </button>
        )}
        <button onClick={() => (hush(), onClose())} className="rounded border border-white/20 px-2 py-0.5 hover:bg-white/10">
          ✕ {L('Salir de la película', 'Leave the film')}
        </button>
      </div>
      <div className="absolute inset-x-0 bottom-[9vh] mx-auto max-w-4xl px-6 text-center">
        {fase === 'ver' && p === 0 && reyAntes && <div className="mb-2 text-[14px] italic text-red-200/90 [text-shadow:0_2px_8px_#000]">👑 {reyAntes}</div>}
        {fase === 'ver' && plano && (
          <p key={`${k}-${p}`} className="font-serif text-[19px] leading-relaxed text-slate-50 [text-shadow:0_2px_10px_#000,0_0_3px_#000]" style={{ animation: 'peliFundido 0.9s ease-out' }}>
            {plano}
          </p>
        )}
        {fase === 'ver' && !plano && <p className="font-serif text-[17px] italic text-amber-200/80">{L('La escena se prepara…', 'The scene is being set…')}</p>}
        {fase === 'pensando' && <p className="font-serif text-[17px] italic text-amber-200/80">{L('La noche sigue…', 'The night goes on…')}</p>}
        {fase === 'espera' && (
          <div className="mx-auto max-w-2xl space-y-2">
            <div className="text-[13px] text-slate-300">{pregunta ?? L('¿Qué dices o haces? Si callas, la escena sigue con tu silencio.', 'What do you say or do? If you keep quiet, the scene goes on with your silence.')}</div>
            <div className="flex gap-2">
              <input
                autoFocus
                value={dice}
                onChange={(ev) => (setDice(ev.target.value), setCuenta(ESPERA))}
                onKeyDown={(ev) => ev.key === 'Enter' && decir(dice.trim() || silencio())}
                placeholder={L('Una palabra, un gesto, una caricia, una pregunta…', 'A word, a gesture, a caress, a question…')}
                className="flex-1 rounded-lg border border-white/20 bg-black/70 px-3 py-2 text-[15px] outline-none focus:border-red-500/60"
              />
              <button onClick={() => decir(dice.trim() || silencio())} className="rounded-lg bg-red-800 px-4 font-bold hover:bg-red-700">
                ▸
              </button>
            </div>
            <div className="h-1 overflow-hidden rounded bg-white/10">
              <div className="h-full bg-red-600 transition-all duration-1000 ease-linear" style={{ width: `${(cuenta / ESPERA) * 100}%` }} />
            </div>
            <div className="text-[11px] text-slate-500">{L(`${cuenta} s de silencio…`, `${cuenta} s of silence…`)}</div>
          </div>
        )}
        {fin && (
          <button onClick={() => (hush(), onClose())} className="mt-3 rounded-lg border border-red-500/60 bg-black/70 px-4 py-1.5 font-display text-[13px] font-bold uppercase tracking-wider hover:bg-red-900/60">
            {L('Fin · volver a la sala', 'The end · back to the room')}
          </button>
        )}
      </div>
    </div>
  );
}
