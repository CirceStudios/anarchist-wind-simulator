// ⛧ EL TURBOTUTORIAL DEMONÍACO: la Cogitadora Maldita te enseña la Gran Cruzada haciéndolo de verdad. Cada paso
// resalta dónde actuar, lo narra con su voz (Polly) y avanza solo cuando lo has hecho. Escrito a mano (sin IA):
// al terminarlo, la Cogitadora pasa a aconsejar en modo breve.
import { useEffect, useRef, useState } from 'react';
import { hush, setVoiceEnabled, speak, speaking, voiceAvailable } from './voice';
import { galaxy, gstate, type GState } from './galaxia/estado';
import { eco } from './galaxia/economia';
import { emp } from './galaxia/empireo';
import { fl } from './galaxia/flotas';
import { ase, TURBO_KEY } from './galaxia/asesor';
import { pol } from './galaxia/politica';
import { gu } from './galaxia/guerra';
import { st as llamaSt } from './galaxia/llama';
import { consejo } from './consejo';

// firmas para saber si el jugador ha hecho algo (presupuesto cambiado, charla o regalo a la aliada)
const budgetSig = (g: GState) => Object.values(pol(g).budget).reduce((a, v, i) => a + v * (i + 1) * 7, 0);
const circeSig = (g: GState) => consejo(g).filter((m) => m.who === 'rey').length;
const llamaSig = (g: GState) => (llamaSt(g).chat ?? []).filter((m) => m.who === 'tu').length * 1000 + (llamaSt(g).favor ?? 0);

/** Pantallas a las que el tutorial automático puede llevarte. */
export type TurboScreen = 'map' | 'sys' | 'fleet' | 'empireo' | 'gob' | 'war' | 'comms' | 'cog' | 'circe' | 'intel';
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
    text: 'Arriba, siempre a la vista, tienes tus recursos: agua, alimentos, bienes de consumo, metales, oro, diamantes, adamantium y esencia de la disformidad. El número pequeño es lo que entra o sale cada turno: si está en rojo, algo se muere de hambre. El oro ya descuenta lo que pagas en sueldos y mantenimiento. El oro es tesoro común, pero lo demás es el almacén de Roca Negra: cada sector guarda lo suyo y solo construye con lo que tiene allí. Los convoyes llevan y traen solos lo que sobra y lo que falta, las colonias nuevas llegan con provisiones para unos ocho turnos y los silos amplían lo que cabe. Para minar un sistema sin mundo habitable, levanta un puesto de avanzada con la nave de construcción. Y a la derecha, tu mano de obra libre, la corona del Respeto al Rey y la Amenaza.',
  },
  {
    title: 'La Llama Negra',
    target: 'map',
    text: 'Esos sistemas naranjas son de la Legión de la Llama Negra, tu aliada del Caos desde el primer día. Comparte contigo lo que ve, te manda tributo de guerra cada cinco turnos y crece a costa de los mundos libres. Su señora, Vhorska, te espera en el Comunicador; luego te la presento. No la traiciones. Todavía.',
  },
  { title: 'Tu cuna', target: 'map', text: 'Pulsa Roca Negra, el punto rojo en el centro de la vista: un asteroide hueco y lleno de herejes. Tu hogar.', check: (g, ui) => ui.sys === galaxy(g).home },
  {
    title: 'Haz crecer la roca',
    target: 'orbital',
    text: 'Este es el mapa orbital. Pulsa un planeta o el asteroide: verás sus huecos de construcción, seis en un mundo inhóspito y hasta veinte en uno grande y habitable. Pulsa un hueco vacío con el más y elige qué levantar: minas, granjas, plantas de procesado, carreteras, centros de investigación, altares, coliseos… En tu capital ya tienes un centro de investigación de base. Los mundos habitados con colonia construyen con su propia infraestructura. Los mundos inhóspitos y los asteroides no se pueden colonizar: allí solo van estaciones mineras, prospección y logística, y un centro de investigación disforme si hay una anomalía detectada. Todo eso lo levanta una nave de construcción en órbita, como el Martillo del Pueblo, que está aparcada aquí.',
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
    text: 'Elige una tecnología. Cada turno se llena con lo que generan tus laboratorios y tus naves científicas, y cada tecnología nueva cuesta más que la anterior. Si no hay ninguna en curso, el conocimiento se desperdicia en la reserva: te lo recordaré con mucho cariño y poca paciencia. El árbol tiene siete ramas: Gobierno, Logística, Minería e industria, Armamento, Empíreo, Megaproyectos y Terraformación. En sus cumbres esperan la Esfera de Dyson Oscura, los Relés de Transporte y la terraformación de mundos, que se levantan desde la ficha del sector y se tragan su almacén turno a turno. Las armas nuevas que equipes en el Arsenal también las llevan tus tropas a las batallas tácticas. Y desde el turno 30 puedes enseñar a tus naves científicas a sondear solas. Cada tecnología pide sus prerrequisitos, algunas cuestan recursos y unos turnos mínimos, y casi todas se usan: las de Gobierno dan políticas que apruebas en la ficha de cada sector, y otras desbloquean mejoras de vehículos, herramientas y armas que equipas en Arsenal y leyes. Las sinergias encadenan ramas: la minería hace rendir más a los convoyes en ruta. Y en la Fragua, DeepSeek forja tecnologías nuevas que pasan por un validador antes de entrar en el árbol.',
    check: (g) => !!emp(g).goal || emp(g).techs.length > 0,
  },
  {
    title: 'El astillero',
    target: 'yard',
    text: 'Cierra el Empíreo, vuelve a Roca Negra y busca el astillero. Encarga una nave: una nave colonia para fundar tu segundo mundo, naves de construcción para levantar edificios, corbetas para pelear, cargueros para mover recursos, naves científicas para estudiar la disformidad. Si diseñas plantillas en el Taller naval, aquí aparecen como botones con engranaje. Debajo verás cómo embarcar tropas: recluta escuadras, ten aquí una lanzadera de asalto y pulsa Embarcar. Cada astillero bota una nave por nivel a la vez y el resto espera en cola; los cuarteles de Roca Negra forman escuadras y legiones en unos turnos, también uno por nivel. Cada planeta levanta un solo edificio a la vez. Y los convoyes van por rutas libres: elige dos sectores tuyos cualesquiera.',
    base: queued,
    check: (g, _ui, b) => queued(g) > b,
  },
  {
    title: 'Tu flota',
    target: 'map',
    text: 'Cierra la ficha del sistema y pulsa una de las insignias redondas junto a Roca Negra: cada una es una flota tuya, con la foto de su nave de mayor rango. Selecciona una.',
    check: (_g, ui) => !!ui.fleet,
  },
  {
    title: 'Muévela',
    target: 'side',
    text: 'Pulsa Mover y luego un sistema vecino. Las rutas imperiales hacen saltar las alarmas y suben la Amenaza; las de contrabando pasan por debajo. Y fíjate en los pasos: un paso enemigo bien guardado es una trampa.',
    check: (g) => fl(g).fleets.some((f) => f.path.length > 0),
  },
  {
    title: 'Una sonda',
    target: 'map',
    text: 'Pulsa cualquier sistema explorado y lanza una Sonda: sale de tu sistema o de tu nave científica más cercana, tarda unos turnos en llegar y, al llegar, vigila el sistema y sus vecinos y tarda otros dos turnos en sondearlo: qué recursos tiene cada mundo, si hay anomalías disformes y qué se puede construir. Sin prospectar no se construye ni se coloniza. Lo que no ves, te mata.',
    check: (g) => g.probes.length > 0,
  },
  {
    title: 'Logística y piratas',
    target: 'map',
    text: 'Las sondas y las naves científicas destapan ruinas, que se excavan, y puntos de disformidad, donde puedes levantar un puesto de investigación avanzado; fortifícalo o los piratas lo arrasan. Desde el turno cuatro, los piratas saquean tus mundos: los frenan tus naves de batalla aparcadas, cada clase con su índice de supresión. Un mundo fuera de tu red solo come lo que produce y lo que le llevan tus convoyes, que van y vuelven: traen lo producido y le llevan comida, agua y bienes. Si le falta, su gente emigra. Y con una nave de construcción puedes alzar atalayas en sistemas libres para ver a dos saltos, siempre que alimentes a su guarnición.',
  },
  { title: 'El Gobierno', target: 'gobierno', text: 'Ahora abre el Gobierno, arriba. Aquí se decide quién manda, quién cobra… y quién sangra.', check: (_g, ui) => !!ui.gob },
  {
    title: 'Asambleas y gobernadores',
    target: 'gob-asambleas',
    text: 'Cada mundo con colonia elige en asamblea a un gobernador con su propia agenda: pan, bienes, templos, guerra… Cúmplela y te será leal; ignórala y conspirará. La corona de la barra es el Respeto al Rey: sube con conquistas, victorias y misiones, baja con derrotas e impagos. Con más respeto, tus gobernadores producen más.',
  },
  {
    title: 'El presupuesto',
    target: 'gob-presupuesto',
    text: 'Abre Presupuesto. El oro paga sueldos, flotas y tropas cada turno. Sube una partida y esa rama produce más, pero cuesta más oro; bájala y ahorras, a costa de producir menos. Mira el oro de la barra: el número por turno ya descuenta el mantenimiento. Venga, cambia alguna partida.',
    base: (g) => budgetSig(g),
    check: (g, _ui, b) => budgetSig(g) !== b,
  },
  {
    title: 'Misiones del gremio',
    target: 'gob-misiones',
    text: 'En Misiones, los gremios te pagan por tus primeros pasos: hablar con tu aliada, contactar con los orkos, explorar, montar un convoy, fundar un segundo mundo. Todo en oro, que al principio escasea. Más adelante ofrecerán encargos más gordos, escritos por la disformidad.',
  },
  {
    title: 'Los sindicatos del Caos',
    target: 'gob-sindicatos',
    text: 'Los sindicatos te exigen cosas de vez en cuando: un pago, una obra, una victoria. Atiéndelos a tiempo y te darán gente y armas; si los ignoras, huelga y Respeto por los suelos.',
  },
  {
    title: 'Los sacrificios',
    target: 'gob-pactos',
    text: 'Y en Pactos ruinosos, los sacrificios. Entregas población a los dioses a cambio de poder: guillotina para los burócratas, que da conocimiento y respeto; armas para el obrero, expropiando a los CEOs; cimientos de sangre, que adelantan tus obras; y la ofrenda a la disformidad, que da materia oscura. Primero caen burócratas y CEOs; si no quedan, caen obreros, y eso indigna a todos. Cada veinte turnos los poderosos vuelven a medrar.',
  },
  {
    title: 'La Gran Asamblea',
    target: 'gob-gran',
    text: 'Cada veinticinco turnos se reúne la Gran Asamblea. Los gobernadores hablan, votan… y los traidores se pasan al Imperio con su mundo. Llega con el respeto alto y las agendas cumplidas.',
  },
  { title: 'La Guerra', target: 'guerra', text: 'Cierra el Gobierno y abre la Guerra. Es tu sala de mando: legiones, taller naval, guarniciones y fotos.', check: (_g, ui) => !!ui.war },
  {
    title: 'Tus legiones',
    target: 'guerra-legiones',
    text: 'En Legiones diseñas ejércitos de mil, dos mil o tres mil puntos con las reglas de cuarenta mil: datasheets, tamaños de escuadra, armas, regla de tres y un Señor de la Guerra. Las estrellas son tus miniaturas, las que pisan el tablero. Crea una: pulsa ＋ 1k.',
    base: (g) => gu(g).legions.length,
    check: (g, _ui, b) => gu(g).legions.length > b,
  },
  {
    title: 'Embarcar la legión',
    target: 'guerra-legiones',
    text: 'Llénala de unidades y recrútala en Roca Negra. Luego pulsa Embarcar Legión, elige un transporte en órbita y confirma el embarque; si no hay ninguno, te digo qué flota puede venir. En la ficha de esa flota tendrás Desembarcar, para dejarla de guarnición, o Asaltar, y sus unidades saltarán al tablero.',
  },
  {
    title: 'El taller naval',
    target: 'guerra-taller',
    text: 'En el Taller naval diseñas subclases de tus naves: cada casco tiene sus huecos para armas de energía, cinéticas, misiles, cápsulas de abordaje, escudos o blindaje. Luego las encargas en el astillero con esa plantilla, o reacondicionas una flota. Tras cada batalla, repara los cascos y remolca la chatarra con un carguero: a veces trae tecnología xenos.',
  },
  {
    title: 'Las guarniciones',
    target: 'guerra-guarnicion',
    text: 'En Guarniciones ves la defensa de cada mundo. Se construye en la ficha de cada sistema: búnkeres, misiles antiaéreos, escudo planetario y campos de minas, más la batería orbital y las legiones acuarteladas. Cuanta más defensa, menos te saquean y más caro les sale conquistarte.',
  },
  {
    title: 'La galería',
    target: 'guerra-galeria',
    text: 'Y en Galería, todas las fotos del juego: las que ya tienes y las que faltan, con su nombre de archivo. Unidades, naves, edificios, planetas, retratos.',
  },
  {
    title: 'Flotas de varios navíos',
    target: 'map',
    text: 'Una cosa más de tus naves: si juntas varias flotas en un sistema, en su ficha aparece Formar flota, que las une en una sola; o pulsa unir en la ficha de una flota. La foto de su nave de mayor rango la representa en los mapas.',
  },
  { title: 'El Comunicador', target: 'comms', text: 'Cierra la Guerra y abre el Comunicador. Aquí hablas con los líderes de la galaxia.', check: (_g, ui) => ui.comms },
  {
    title: 'Tu aliada',
    target: 'aliado',
    text: 'Arriba del todo, tu aliada desde el primer turno: la Señora de la Pira Vhorska, de la Legión de la Llama Negra. Háblale con su propia voz, regálale oro para ganar su favor, que hace sus tributos más generosos, y pídele suministros de guerra cuando aprieten. Salúdala o hazle un regalo.',
    base: (g) => llamaSig(g),
    check: (g, _ui, b) => llamaSig(g) !== b,
  },
  {
    title: 'Tus enemigos',
    target: 'comms',
    text: 'Debajo, el Imperio, los t’au y los orkos. Cuando contactes con ellos, explorando uno de sus sistemas, sus líderes te llamarán. Cada partida tienen otro carácter: uno es paranoico, otro codicioso, otro traicionero. Recuerdan lo que les haces. Y conspiran.',
  },
  {
    title: 'Cada palabra cuenta',
    target: 'comms',
    text: 'Puedes hablar con cualquier caudillo sin proponerle nada: escribe y pulsa Hablar. Te juzgan. Las palabras con sustancia mejoran su actitud; las trivialidades y la insistencia, más de tres veces por turno, la empeoran. Y cuanto más habláis, más hondo es el vínculo y más pesa cada frase, para bien o para mal. Lo mismo vale para tu aliada, para mí no, que soy inmune a tu encanto, y para los dioses del Templo: si sus palabras les parecen dignas, sube su favor; si les haces perder el tiempo, se enfadan. Y no solo les importan tus actos: cuéntales tu historia, de dónde vienes, qué te mueve; lo recordarán y te preguntarán por ello. Cada pocos turnos, si les apetece, los caudillos te abrirán el intercom por su cuenta: un aviso en el Comunicador te dirá quién te habla.',
  },
  {
    title: 'Tu hija, Circe',
    target: 'circe',
    text: 'Cierra el Comunicador. Abajo a la derecha del mapa está el sigilo de Circe: tu hija y tu lugarteniente. No es una ayudante, es tu segunda al mando. Pulsa: la primera vez se presentará ella misma. Luego háblale: pregúntale qué hacemos este turno, cuéntale tus planes, háblale de ti o pregúntale cómo está. Una frase de verdad, mi Rey, no un hola.',
    base: (g) => circeSig(g),
    check: (g, _ui, b) => circeSig(g) > b,
  },
  {
    title: 'La moral de Circe',
    target: 'circe-moral',
    text: 'Arriba en su panel ves su moral y vuestro vínculo. Cuando no juegas tú la batalla, en película o dos contra dos, la dirige ella: con la moral alta, setenta o más, tus unidades luchan con más arrojo, más control de objetivos y mejor liderazgo; con la moral baja, flaquean. Al instante también cuenta. Sube si la consultas en serio, le confías encargos o la animas antes de un asalto; baja con desprecio o tonterías, y se enfría si la ignoras varios turnos. Las victorias la crecen y las derrotas la hunden. Antes de mandarla a pelear, habla con tu hija. Y ella también te buscará: si algo le preocupa o quiere llevar a cabo una misión concreta, te pedirá audiencia tras el turno, y su sigilo parpadeará. Aceptar sus misiones le sube la moral; rechazarlas, se la baja.',
  },
  {
    title: 'Inteligencia',
    target: 'intel',
    text: 'Arriba tienes Inteligencia. Cuando investigues el Centro de Inteligencia, en la rama de Gobierno, podrás formar naves espía furtivas: viajan sin levantar alarmas, roban tecnología y fondos, leen los planes de los caudillos y sublevan sus mundos. Ganan experiencia con cada misión… y si las pillan, el caudillo sabrá que fuiste tú.',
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

// a qué pantalla lleva cada paso en modo automático, y qué pestaña pulsa allí
function goOf(s: Step): [TurboScreen, string?] {
  const t = s.target ?? '';
  if (t.startsWith('gob')) return ['gob', t.startsWith('gob-') ? t : undefined];
  if (t.startsWith('guerra')) return ['war', t.startsWith('guerra-') ? t : undefined];
  if (t === 'empireo') return ['empireo'];
  if (t === 'comms') return ['comms'];
  if (t === 'circe' || t === 'circe-moral') return ['circe'];
  if (t === 'intel') return ['intel'];
  if (t === 'aliado') return ['comms', 'aliado'];
  if (t === 'orbital' || t === 'yard') return ['sys'];
  if (t === 'side') return ['fleet'];
  if (s.title === 'Pregúntame') return ['cog'];
  return ['map'];
}
const visible = (t: string) => [...document.querySelectorAll(`[data-tour="${t}"]`)].find((e) => e.getBoundingClientRect().width > 2) as HTMLElement | undefined;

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

export default function TurboTutorial({ ui, onClose, nav }: { ui: TurboUI; onClose: () => void; nav?: (s: TurboScreen) => void }) {
  const [i, setI] = useState(0);
  // automático: el tutorial abre cada pantalla y pestaña él solo y avanza cuando termina de hablar
  const [auto, setAuto] = useState(!!nav);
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
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (auto && nav) {
      const [scr, click] = goOf(step);
      nav(scr);
      timers.push(
        setTimeout(() => {
          if (click) visible(click)?.click();
          if (step.target) visible(step.target)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }, 450),
      );
    }
    timers.push(setTimeout(() => speak(`${step.title}. ${step.text}`, 'cogitador'), 300));
    return () => timers.forEach(clearTimeout);
  }, [i, auto]);
  // avance automático: cuando la voz termina (o, sin voz, tras el tiempo de lectura)
  useEffect(() => {
    if (!auto || i === STEPS.length - 1) return;
    const t0 = Date.now();
    const read = Math.max(5000, step.text.length * 60);
    let heard = false;
    let quietSince = 0;
    const id = setInterval(() => {
      const now = Date.now();
      if (speaking()) {
        heard = true;
        quietSince = 0;
        return;
      }
      if (heard) {
        quietSince ||= now;
        if (now - quietSince > 1200) setI((n) => Math.min(STEPS.length - 1, n + 1));
      } else if (now - t0 > read) setI((n) => Math.min(STEPS.length - 1, n + 1));
    }, 300);
    return () => clearInterval(id);
  }, [i, auto]);
  // avanza solo cuando lo has hecho
  useEffect(() => {
    if (!step.check || auto) return;
    const id = setInterval(() => {
      const g = gstate();
      if (g && step.check!(g, uiRef.current, base)) setI((n) => Math.min(STEPS.length - 1, n + 1));
    }, 500);
    return () => clearInterval(id);
  }, [i, base, auto]);
  const finish = () => {
    localStorage.setItem(TURBO_KEY, '1');
    onClose();
  };
  const last = i === STEPS.length - 1;
  return (
    <>
      {box ? (
        <div
          className="pointer-events-none fixed z-[300] rounded-xl ring-4 ring-red-500 transition-all duration-500"
          style={{ left: box.left - 6, top: box.top - 6, width: box.width + 12, height: box.height + 12, boxShadow: '0 0 0 9999px rgba(0,0,0,0.72), 0 0 40px rgba(239,68,68,0.6)' }}
        />
      ) : (
        <div className="pointer-events-none fixed inset-0 z-[300] bg-black/55" />
      )}
      <div
        className={`fixed z-[301] w-[min(430px,calc(100vw-80px))] ${ui.empireo || ui.comms || ui.gob || ui.war ? 'bottom-4 left-[100px]' : 'left-[60px] top-[90px]'} rounded-2xl border border-red-600/70 bg-[#120607]/95 p-3 text-slate-100 shadow-2xl`}
      >
        <div className="mb-1 flex items-center gap-2">
          <span className="font-mono text-[11px] text-red-400/70">
            ⛧ {i + 1}/{STEPS.length}
          </span>
          <span className="font-display text-[15px] font-bold uppercase tracking-wider text-red-300">{step.title}</span>
        </div>
        <div className="text-[13px] leading-snug">{step.text}</div>
        {auto ? (
          <div className="mt-1.5 text-[11px] text-red-300/70">▶ Recorrido automático: avanzo cuando termine de hablar.</div>
        ) : (
          step.check && <div className="mt-1.5 animate-pulse text-[11px] text-amber-300">⟶ Hazlo y seguimos.</div>
        )}
        <div className="mt-2 flex items-center gap-2">
          <button onClick={() => speak(`${step.title}. ${step.text}`, 'cogitador')} className="rounded border border-white/15 px-2 py-0.5 text-[12px]" title="Repetir">
            🔊
          </button>
          {nav && (
            <button
              onClick={() => setAuto(!auto)}
              className={`rounded border px-2 py-0.5 text-[11px] ${auto ? 'border-red-500/60 text-red-200' : 'border-white/15 text-slate-400'}`}
              title={auto ? 'Pausar: pasa a manual (tú haces cada paso)' : 'Reanudar el recorrido automático'}
            >
              {auto ? '⏸ Pausa' : '▶ Auto'}
            </button>
          )}
          {i > 0 && (
            <button onClick={() => setI(i - 1)} className="rounded border border-white/15 px-2 py-0.5 text-[11px] text-slate-400 hover:text-white" title="Paso anterior">
              ◀
            </button>
          )}
          <button onClick={finish} className="text-[11px] text-slate-500 hover:text-white">
            Salir
          </button>
          {last ? (
            <button onClick={finish} className="ml-auto rounded bg-red-700 px-3 py-1 text-[12px] font-bold hover:bg-red-600">
              A la guerra ⛧
            </button>
          ) : step.check && !auto ? (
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
