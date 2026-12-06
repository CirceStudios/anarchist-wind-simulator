// ⛧ EL TURBOTUTORIAL DEMONÍACO: la Cogitadora Maldita te enseña la Gran Cruzada haciéndolo de verdad. Cada paso
// resalta dónde actuar, lo narra con su voz (Polly) y avanza solo cuando lo has hecho. Escrito a mano (sin IA):
// al terminarlo, la Cogitadora pasa a aconsejar en modo breve.
import { useEffect, useRef, useState } from 'react';
import { hush, setVoiceEnabled, speak, voiceAvailable } from './voice';
import { galaxy, gstate, type GState } from './galaxia/estado';
import { eco } from './galaxia/economia';
import { emp } from './galaxia/empireo';
import { fl } from './galaxia/flotas';
import { ase, TURBO_KEY } from './galaxia/asesor';

export interface TurboUI {
  sys: string | null;
  fleet: string | null;
  empireo: boolean;
  comms: boolean;
  cog: boolean;
  gob?: boolean;
  war?: boolean;
}
interface Step {
  title: string;
  text: string;
  target?: string;
  base?: (g: GState) => number; // lo que se mide al empezar el paso
  check?: (g: GState, ui: TurboUI, base: number) => boolean; // sin check: se avanza con el botón
}
const levels = (g: GState) =>
  Object.values(eco(g).inst)
    .flat()
    .reduce((a, i) => a + i.lvl, 0) + (eco(g).queue?.length ?? 0);
const queued = (g: GState) => Object.values(fl(g).yards).reduce((a, y) => a + y.queue.length, 0) + fl(g).fleets.length * 100;

const STEPS: Step[] = [
  {
    title: 'Despierta, mi Rey',
    text: 'Soy la Cogitadora Maldita: comisaria, maestra y la cosa con tentáculos que vive dentro de esta tele. Vas a aprender la Gran Cruzada a mi manera: haciéndolo. Yo te digo qué tocar, tú lo tocas, y si te equivocas… bueno, nadie sale vivo del Empíreo de todos modos.',
  },
  {
    title: 'La galaxia',
    target: 'map',
    text: 'Esto es tu galaxia. Arrastra para moverte y usa la rueda para acercarte. Los sistemas nacen sobre los brazos de estrellas, y la galaxia está partida en sectores: entre un sector y otro solo hay uno o dos pasos, marcados con un rombo dorado. Quien controla los pasos, controla la guerra.',
  },
  {
    title: 'La barra perpetua',
    target: 'recursos',
    text: 'Arriba, siempre a la vista, tienes tus recursos: agua, alimentos, bienes de consumo, metales, oro, diamantes, adamantium y esencia de la disformidad. El número pequeño es lo que entra o sale cada turno: si está en rojo, algo se muere de hambre. El ancla amarilla avisa de mercancía varada sin convoy. Y a la derecha, tu mano de obra libre y la Amenaza.',
  },
  {
    title: 'La Llama Negra',
    target: 'map',
    text: 'Esos sistemas naranjas son de la Legión de la Llama Negra, tu aliada del Caos desde el primer día. Comparte contigo lo que ve, te manda tributo de guerra cada cinco turnos y crece a costa de los mundos libres. No la traiciones. Todavía.',
  },
  { title: 'Tu cuna', target: 'map', text: 'Pulsa Roca Negra, el punto rojo en el centro de la vista: un asteroide hueco y lleno de herejes. Tu hogar.', check: (g, ui) => ui.sys === galaxy(g).home },
  {
    title: 'Haz crecer la roca',
    target: 'orbital',
    text: 'Este es el mapa orbital. Pulsa un planeta o el asteroide: verás sus huecos de construcción, seis en un mundo inhóspito y hasta veinte en uno grande y habitable. Pulsa un hueco vacío con el más y elige qué levantar: minas, granjas, plantas de procesado, carreteras, centros de investigación, altares, coliseos… En tu capital ya tienes un centro de investigación de base. Nada se levanta solo: lo construye tu nave de construcción, el Martillo del Pueblo, que está aparcada aquí.',
    base: levels,
    check: (g, _ui, b) => levels(g) > b,
  },
  {
    title: 'La cola de obras',
    target: 'cola',
    text: 'Arriba a la derecha, el botón de Obras despliega todo lo que has encargado, con los turnos que le faltan: edificios y naves de los astilleros. Si una obra pone sin nave, es que no hay ninguna nave de construcción en su sistema. Ábrelo.',
  },
  { title: 'El Empíreo', target: 'empireo', text: 'Ahora abre el Empíreo, arriba. Ahí se investiga… y ahí te miran cosas que no deberían existir.', check: (_g, ui) => ui.empireo },
  {
    title: 'Elige una investigación',
    target: 'empireo',
    text: 'Elige una tecnología. Cada turno se llena con lo que generan tus laboratorios y tus naves científicas, y cada tecnología nueva cuesta más que la anterior. Si no hay ninguna en curso, el conocimiento se desperdicia en la reserva: te lo recordaré con mucho cariño y poca paciencia.',
    check: (g) => !!emp(g).goal || emp(g).techs.length > 0,
  },
  {
    title: 'El astillero',
    target: 'yard',
    text: 'Cierra el Empíreo, vuelve a Roca Negra y busca el astillero. Encarga una nave: una nave colonia para fundar tu segundo mundo, naves de construcción para levantar edificios, corbetas para pelear, cargueros para mover recursos, naves científicas para estudiar la disformidad. Debajo verás cómo embarcar tropas: recluta escuadras, ten aquí una lanzadera de asalto y pulsa Embarcar.',
    base: queued,
    check: (g, _ui, b) => queued(g) > b,
  },
  { title: 'Tu flota', target: 'map', text: 'Cierra la ficha del sistema y pulsa el triángulo junto a Roca Negra: es tu flota, Viento Negro. Selecciónala.', check: (_g, ui) => !!ui.fleet },
  {
    title: 'Muévela',
    target: 'panel',
    text: 'Pulsa Mover y luego un sistema vecino. Las rutas imperiales hacen saltar las alarmas y suben la Amenaza; las de contrabando pasan por debajo. Y fíjate en los pasos: un paso enemigo bien guardado es una trampa.',
    check: (g) => fl(g).fleets.some((f) => f.path.length > 0),
  },
  {
    title: 'Una sonda',
    target: 'map',
    text: 'Pulsa cualquier sistema explorado y lanza una Sonda: ve ese sistema y sus vecinos durante unos turnos. Lo que no ves, te mata.',
    check: (g) => g.probes.length > 0,
  },
  {
    title: 'Logística y piratas',
    target: 'map',
    text: 'Las sondas y las naves científicas destapan ruinas, que se excavan, y puntos de disformidad, donde puedes levantar un puesto de investigación avanzado; fortifícalo o los piratas lo arrasan. Desde el turno cuatro, los piratas saquean tus mundos: los frenan tus naves de batalla aparcadas, cada clase con su índice de supresión. Un mundo fuera de tu red solo come lo que produce y lo que le llevan tus convoyes, que van y vuelven: traen lo producido y le llevan comida, agua y bienes. Si le falta, su gente emigra. Y con una nave de construcción puedes alzar atalayas en sistemas libres para ver a dos saltos, siempre que alimentes a su guarnición.',
  },
  {
    title: 'El Gobierno',
    target: 'gobierno',
    text: 'Abre el Gobierno. Cada mundo con colonia elige en asamblea a un gobernador con su propia agenda: cúmplela y te será leal. El Respeto al Rey, la corona de la barra, sube con conquistas, victorias y misiones, y baja con derrotas e impagos; con más respeto, tus gobernadores producen más. Aquí también repartes el oro en presupuestos, atiendes a los sindicatos del Caos y a los gremios, y sellas pactos ruinosos: guillotina para los burócratas, armas para el obrero. Cada veinticinco turnos, la Gran Asamblea: los traidores se pasan al Imperio con su mundo.',
    check: (_g, ui) => !!ui.gob,
  },
  {
    title: 'La Guerra',
    target: 'guerra',
    text: 'Abre la Guerra. En Legiones diseñas ejércitos de mil, dos mil o tres mil puntos con las reglas de cuarenta mil: datasheets, tamaños de escuadra, armas, regla de tres y un Señor de la Guerra. Las estrellas son tus miniaturas, las que pisan el tablero; cada unidad tiene hueco para su foto. Reclutas la legión en Roca Negra, pulsas Embarcar Legión, eliges un transporte en órbita y confirmas el embarque; luego, en la ficha de la flota, Desembarcar o Asaltar. En el Taller naval diseñas subclases de naves con armas de energía, cinéticas, misiles o cápsulas de abordaje. Para formar flotas de varios navíos, junta tus naves en un sistema y pulsa Formar flota en su ficha, o unir en la de una flota; la foto de su nave de mayor rango la representa en los mapas. Y en cada sistema tuyo, la Guarnición: búnkeres, antiaéreos, escudos y minas. Tras cada batalla, repara los cascos y remolca la chatarra: a veces trae tecnología xenos.',
    check: (_g, ui) => !!ui.war,
  },
  {
    title: 'El Comunicador',
    target: 'comms',
    text: 'Abre el Comunicador. Cuando contactes con el Imperio, los t’au o los orkos, sus líderes te llamarán. Cada partida tienen otro carácter: uno es paranoico, otro codicioso, otro traicionero. Recuerdan lo que les haces. Y conspiran. Arriba del todo tienes a tu aliada desde el primer turno, la Señora de la Pira Vhorska: háblale, regálale oro para ganar su favor y pídele suministros de guerra cuando aprieten.',
    check: (_g, ui) => ui.comms,
  },
  {
    title: 'Yo',
    target: 'cogitadora',
    text: 'Ciérralo y ábreme a mí, abajo a la izquierda. En Asuntos te digo lo que estás descuidando. En Mandos, lo que sé de los líderes enemigos y sus planes: puedes descifrarlos con conocimiento.',
    check: (_g, ui) => ui.cog,
  },
  {
    title: 'Pregúntame',
    target: 'cogitadora',
    text: 'Pregúntame lo que quieras en la pestaña Pregúntale: te contesto en voz alta. Venga, una pregunta. No muerdo. Mucho.',
    check: (g) => ase(g).chat.length > 0,
  },
  { title: 'Primeros pasos', target: 'pasos', text: 'Arriba a la derecha tienes los Primeros pasos: diez metas con recompensa. Cúmplelas y cóbralas; son el camino de un buen hereje.' },
  {
    title: 'Fin de turno',
    target: 'fin',
    text: 'Cuando hayas dado tus órdenes, pulsa Fin de turno. Producen tus mundos, navegan tus flotas… y los mandos enemigos mueven sus piezas. Pulsa.',
    base: (g) => g.turn,
    check: (g, _ui, b) => g.turn > b,
  },
  {
    title: 'Ya eres mío',
    text: 'Bien hecho, mi Rey. A partir de ahora te aconsejo tras cada turno: con detalle al principio de cada campaña y breve después, sin darte la lata. Si me necesitas, pregúntame. Y recuerda: no hay trono que posea a los vivos.',
  },
];

function useBox(target?: string) {
  const [box, setBox] = useState<DOMRect | null>(null);
  useEffect(() => {
    if (!target) return setBox(null);
    const id = setInterval(() => {
      const el = [...document.querySelectorAll(`[data-tour="${target}"]`)].find((e) => e.getBoundingClientRect().width > 2);
      setBox(el ? el.getBoundingClientRect() : null);
    }, 300);
    return () => clearInterval(id);
  }, [target]);
  return box;
}

export default function TurboTutorial({ ui, onClose }: { ui: TurboUI; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [base, setBase] = useState(0);
  const step = STEPS[i];
  const box = useBox(step.target);
  const uiRef = useRef(ui);
  uiRef.current = ui;
  useEffect(() => {
    void voiceAvailable().then((ok) => ok && setVoiceEnabled(true));
    return () => hush();
  }, []);
  useEffect(() => {
    const g = gstate();
    setBase(g && step.base ? step.base(g) : 0);
    hush();
    const t = setTimeout(() => speak(`${step.title}. ${step.text}`, 'cogitador'), 300);
    return () => clearTimeout(t);
  }, [i]);
  // avanza solo cuando lo has hecho
  useEffect(() => {
    if (!step.check) return;
    const id = setInterval(() => {
      const g = gstate();
      if (g && step.check!(g, uiRef.current, base)) setI((n) => Math.min(STEPS.length - 1, n + 1));
    }, 500);
    return () => clearInterval(id);
  }, [i, base]);
  const finish = () => {
    localStorage.setItem(TURBO_KEY, '1');
    onClose();
  };
  const last = i === STEPS.length - 1;
  return (
    <>
      {box && (
        <div
          className="pointer-events-none fixed z-[300] animate-pulse rounded-xl ring-4 ring-red-500"
          style={{ left: box.left - 6, top: box.top - 6, width: box.width + 12, height: box.height + 12, boxShadow: '0 0 40px rgba(239,68,68,0.55)' }}
        />
      )}
      <div
        className={`fixed z-[301] w-[min(430px,calc(100vw-80px))] ${ui.empireo || ui.comms ? 'bottom-4 left-[100px]' : 'left-[60px] top-[90px]'} rounded-2xl border border-red-600/70 bg-[#120607]/95 p-3 text-slate-100 shadow-2xl`}
      >
        <div className="mb-1 flex items-center gap-2">
          <span className="font-mono text-[11px] text-red-400/70">
            ⛧ {i + 1}/{STEPS.length}
          </span>
          <span className="font-display text-[15px] font-bold uppercase tracking-wider text-red-300">{step.title}</span>
        </div>
        <div className="text-[13px] leading-snug">{step.text}</div>
        {step.check && <div className="mt-1.5 animate-pulse text-[11px] text-amber-300">⟶ Hazlo y seguimos.</div>}
        <div className="mt-2 flex items-center gap-2">
          <button onClick={() => speak(`${step.title}. ${step.text}`, 'cogitador')} className="rounded border border-white/15 px-2 py-0.5 text-[12px]" title="Repetir">
            🔊
          </button>
          <button onClick={finish} className="text-[11px] text-slate-500 hover:text-white">
            Salir del tutorial
          </button>
          {last ? (
            <button onClick={finish} className="ml-auto rounded bg-red-700 px-3 py-1 text-[12px] font-bold hover:bg-red-600">
              A la guerra ⛧
            </button>
          ) : step.check ? (
            <button onClick={() => setI(i + 1)} className="ml-auto rounded border border-white/15 px-2 py-0.5 text-[11px] text-slate-400 hover:text-white">
              Saltar paso
            </button>
          ) : (
            <button onClick={() => setI(i + 1)} className="ml-auto rounded bg-red-700 px-3 py-1 text-[12px] font-bold hover:bg-red-600">
              Siguiente ▶
            </button>
          )}
        </div>
      </div>
    </>
  );
}
