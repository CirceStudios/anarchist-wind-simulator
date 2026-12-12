// 📖 EL PRÓLOGO DEL CUENTO: «Unos meses después de la Revuelta». Dos escenas, narradas con narrador omnisciente y la
// voz de la cronista: el desayuno del Rey con la Dama y Circe, y la Sala de Asambleas, donde la vieja Ysolda recuerda
// Roma y el pueblo aclama al Rey. En cada escena el Rey habla escribiendo (DeepSeek narra cómo reaccionan); lo que dice
// en la Asamblea deja huella: Respeto y un primer rasgo de su reinado. Al acabar, la Dama le enseña la mesa de mando.
import { useEffect, useRef, useState } from 'react';
import { L, useLang } from '../i18n';
import { useFoto } from './Foto';
import { gstate, save, type GState } from './galaxia/estado';
import { pol } from './galaxia/politica';
import { CRONISTA, OMNISCIENTE } from './galaxia/becquer';
import { cuento } from './galaxia/cuento';
import { hush, prefetch, speak, speakScene, speaking } from './voice';

const Cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Quiénes son, para el narrador. */
// 💀 Reino del Olvido: la Dama es la compañera del Rey y la madre de Circe (nunca se la nombra como la Muerte)
const FAMILIA = () =>
  L(
    'En el palacio viven el Rey Anarquista (el jugador), la Dama (su compañera desde hace doce años, dulce, serena, antiquísima y traviesa, y la cronista del Reino) y Circe, la hija de ambos (comandante de la Legión: una androide del Caos de runas violetas, irónica, chulesca y tierna a escondidas). Nunca llames ni describas a la Dama como la Muerte.',
    'The palace is home to the Anarchist King (the player), the Lady (his companion of twelve years, sweet, serene, ancient and mischievous, and the Realm’s chronicler) and Circe, their daughter (commander of the Legion: a Chaos android with violet runes, ironic, cocky and secretly tender). Never call or describe the Lady as Death.',
  );

type Img = 'desayuno' | 'asamblea' | 'trono' | 'palacio';
type Paso = { img: Img; titulo?: string; texto: string } | { img: Img; habla: 'desayuno' | 'asamblea' };

const guion = (): Paso[] => [
  { img: 'desayuno', titulo: L('Unos meses después de la Revuelta', 'A few months after the Uprising'), texto: L('Unos meses después de la Revuelta.', 'A few months after the Uprising.') },
  {
    img: 'desayuno',
    texto: L(
      'En Roca Negra amanece tarde: el sol del sistema es una brasa vieja que tarda en asomar por encima de las chimeneas de las forjas. En la cocina del palacio, que antes fue la sacristía de una catedral imperial y ahora huele a pan, a aceite de motor y a café quemado, el Rey Anarquista desayuna sin corona, con las botas sobre una silla.',
      'On Black Rock the dawn comes late: the system’s sun is an old ember that takes its time to climb above the forge chimneys. In the palace kitchen, once the sacristy of an Imperial cathedral and now smelling of bread, engine oil and burnt coffee, the Anarchist King breakfasts without a crown, boots up on a chair.',
    ),
  },
  {
    img: 'desayuno',
    texto: L(
      `${Cap(CRONISTA())} le sirve el café sin preguntar cuánto azúcar: lo sabe desde hace doce años. Circe entra la última, con la armadura a medio abrochar y las runas violetas todavía encendidas de la guardia nocturna; le roba un trozo de pan del plato a su padre, le da un beso en la mejilla a su madre y se sienta encima de la mesa, porque las sillas, dice, son una imposición burguesa.`,
      `${Cap(CRONISTA())} pours his coffee without asking how much sugar: she has known for twelve years. Circe comes in last, armour half-buckled and violet runes still lit from the night watch; she steals a piece of bread from her father’s plate, kisses her mother on the cheek and sits on the table, because chairs, she says, are a bourgeois imposition.`,
    ),
  },
  {
    img: 'desayuno',
    texto: L(
      `—Hoy se reúne la Asamblea —dice Circe con la boca llena—. Toda. Las comunas, los sindicatos, los de las forjas, hasta los cultistas del puerto. Llevan tres días sin ponerse de acuerdo en nada, salvo en una cosa: quieren verte. ${Cap(CRONISTA())} deja la taza y mira al Rey en silencio, como quien ya ha leído el final de un libro y espera a ver si el lector llega solo.`,
      `“The Assembly meets today,” Circe says with her mouth full. “All of it. The communes, the unions, the forge crews, even the harbour cultists. Three days without agreeing on anything, except one thing: they want to see you.” ${Cap(CRONISTA())} sets her cup down and looks at the King in silence, like someone who has already read the end of a book and waits to see if the reader gets there alone.`,
    ),
  },
  { img: 'desayuno', habla: 'desayuno' },
  {
    img: 'asamblea',
    texto: L(
      'La Sala de Asambleas fue una catedral. Del Imperio quedan los vitrales, rotos a pedradas el primer día, y una inscripción en latín que alguien tachó con pintura roja. Sobre el trono de huesos que nadie se atreve a ocupar cuelga un estandarte cosido por las costureras de la comuna del puerto: «Ni dios, ni señor, ni rey: solo el Caos». Abajo, en torno a la mesa redonda, gritan cuatrocientas voces a la vez.',
      'The Assembly Hall was a cathedral. Of the Imperium there remain the stained-glass windows, stoned to shards on the first day, and a Latin inscription someone crossed out in red paint. Above the bone throne nobody dares to sit on hangs a banner sewn by the seamstresses of the harbour commune: “No god, no lord, no king: only Chaos.” Below, around the round table, four hundred voices shout at once.',
    ),
  },
  {
    img: 'asamblea',
    texto: L(
      'Gritan por el hambre, que llega antes que el invierno; por las flotas del Lord Gobernador Bombast, que se reúnen en el borde del sector; por quién mandará los cañones cuando lleguen. Los de las forjas quieren un consejo; los del puerto, un sorteo; los cultistas, un sacrificio. Nadie quiere un amo. Y nadie sabe cómo defenderse sin uno.',
      'They shout about hunger, which comes before winter; about Lord Governor Bombast’s fleets massing at the sector’s edge; about who will command the guns when they come. The forge crews want a council; the harbour, a lottery; the cultists, a sacrifice. Nobody wants a master. And nobody knows how to defend themselves without one.',
    ),
  },
  {
    img: 'asamblea',
    texto: L(
      'Entonces se levanta una vieja. Se llama Ysolda; fue archivera del Administratum hasta que quemaron el Administratum, y es la única que ha leído los libros que no ardieron. No grita. Espera a que la sala se canse de gritar, y habla.',
      'Then an old woman rises. Her name is Ysolda; she was an archivist of the Administratum until they burned the Administratum, and she is the only one who has read the books that did not burn. She does not shout. She waits for the hall to tire of shouting, and speaks.',
    ),
  },
  {
    img: 'asamblea',
    texto: L(
      '—En la vieja Terra hubo una ciudad que se llamó Roma —dice Ysolda—. No tenía reyes: los había echado. Pero cuando el enemigo llegaba a las puertas, el pueblo no esperaba a que un amo lo salvara: daba la voz a uno solo, por un tiempo, para que lo defendiera. Cincinato dejó el arado, venció, y a los dieciséis días volvió a su campo. Y el pueblo en armas tenía un grito para quien lo había salvado: imperator. No era un título de cuna. Era una aclamación. La daba el pueblo… y el pueblo podía quitarla.',
      '“On old Terra there was a city called Rome,” says Ysolda. “It had no kings: it had thrown them out. But when the enemy reached the gates, the people did not wait for a master to save them: they gave their voice to one alone, for a time, to defend them. Cincinnatus left his plough, won, and after sixteen days went back to his field. And the people in arms had a cry for whoever had saved them: imperator. It was not a birthright. It was an acclamation. The people gave it… and the people could take it back.”',
    ),
  },
  {
    img: 'trono',
    texto: L(
      'La sala se queda en silencio. Alguien (nunca se sabrá quién, aunque Circe jura que no fue ella) dice el nombre del Rey. Otro lo repite. Luego son diez, cien, cuatrocientas voces golpeando la mesa con los puños: no como se aclama a un amo, sino como se elige a la última palabra cuando hace falta hierro contra el Imperio.',
      'The hall falls silent. Someone (no one will ever know who, though Circe swears it was not her) says the King’s name. Another repeats it. Then ten, a hundred, four hundred voices pounding the table with their fists: not as one acclaims a master, but as one chooses the last word when iron is needed against the Imperium.',
    ),
  },
  { img: 'trono', habla: 'asamblea' },
  {
    img: 'palacio',
    texto: L(
      `Así empezó la primera jornada del Rey Anarquista. ${Cap(CRONISTA())} lo apuntó todo esa misma noche, con la ventana abierta. Y a la mañana siguiente, antes de que nadie pidiera audiencia, lo llevó a la mesa de mando: había muchas cosas que enseñarle.`,
      `Thus began the Anarchist King’s first day. ${Cap(CRONISTA())} wrote it all down that very night, the window open. And the next morning, before anyone asked for an audience, she took him to the command table: there was much to show him.`,
    ),
  },
];

const PIDE: Record<'desayuno' | 'asamblea', () => string> = {
  desayuno: () =>
    L(
      'ESCENA: el desayuno en la cocina del palacio, unos meses después de la Revuelta. Circe acaba de decir que la Asamblea quiere ver al Rey hoy. El Rey dice o hace lo que se indica. Narra en 120 a 220 palabras cómo reaccionan la cronista y Circe (con diálogo vivo con guiones) y termina con los tres saliendo hacia la Sala de Asambleas.',
      'SCENE: breakfast in the palace kitchen, a few months after the Uprising. Circe has just said the Assembly wants to see the King today. The King says or does what is given. Narrate in 120 to 220 words how the chronicler and Circe react (lively dialogue) and end with the three of them leaving for the Assembly Hall.',
    ),
  asamblea: () =>
    L(
      'ESCENA: la Sala de Asambleas acaba de aclamar al Rey (la vieja archivera Ysolda ha recordado Roma: el pueblo daba la voz a uno solo en tiempos de peligro, y podía quitársela). El Rey responde a la Asamblea con lo que se indica. Narra en 150 a 260 palabras cómo lo recibe la sala: las comunas, los sindicatos, las forjas, los cultistas, Ysolda, Circe y la cronista. Sé justo: unas palabras de tirano enfrían la sala; unas de verdad, la encienden.',
      'SCENE: the Assembly Hall has just acclaimed the King (the old archivist Ysolda recalled Rome: the people gave their voice to one alone in times of danger, and could take it back). The King answers the Assembly with what is given. Narrate in 150 to 260 words how the hall receives it: communes, unions, forges, cultists, Ysolda, Circe and the chronicler. Be fair: a tyrant’s words chill the hall; true ones set it alight.',
    ),
};

async function narra(kind: 'desayuno' | 'asamblea', dice: string): Promise<{ texto: string; respeto?: number; rasgo?: string } | null> {
  const claves =
    kind === 'asamblea'
      ? L(
          '{"texto": "la narración", "respeto": n (de -5 a 10: cuánto respeta la sala al Rey tras oírle), "rasgo": "en 3 a 8 palabras, el primer rasgo de su reinado según lo que ha dicho"}',
          '{"texto": "the narration", "respeto": n (-5 to 10: how much the hall respects the King after hearing him), "rasgo": "in 3 to 8 words, the first trait of his reign from what he said"}',
        )
      : '{"texto": "…"}';
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system: `${L('Eres la voz que narra «El Cuento del Rey», en el universo de Warhammer 40.000 (comunas anarquistas del Caos que se han sublevado contra el Imperio).', 'You are the voice narrating “The King’s Tale”, in the Warhammer 40,000 universe (Chaos anarchist communes risen against the Imperium).')}\n${FAMILIA()}\n${OMNISCIENTE()}\n${PIDE[kind]()}\n${L('El Rey es el jugador: no inventes lo que dice ni lo que piensa más allá de lo que escribe. Responde SOLO JSON:', 'The King is the player: do not invent what he says or thinks beyond what he writes. Reply ONLY JSON:')} ${claves}`,
        user: JSON.stringify({ lo_que_dice_o_hace_el_rey: dice.slice(0, 800) }),
        max: 900,
      }),
      signal: AbortSignal.timeout(45000),
    });
    const d = (await r.json()) as { content?: string };
    if (!r.ok || !d.content) return null;
    const j = JSON.parse(d.content) as { texto?: unknown; respeto?: unknown; rasgo?: unknown };
    const texto = String(j.texto ?? '').trim();
    return texto ? { texto, respeto: Number(j.respeto) || 0, rasgo: typeof j.rasgo === 'string' ? j.rasgo.trim().slice(0, 80) : undefined } : null;
  } catch {
    return null;
  }
}

export default function Prologo({ onDone }: { onDone: () => void }) {
  useLang();
  const pasos = useRef(guion()).current;
  const [i, setI] = useState(0);
  const [extra, setExtra] = useState<string | null>(null); // la reacción narrada a lo que dijo el Rey
  const [txt, setTxt] = useState('');
  const [busy, setBusy] = useState(false);
  const p = pasos[i];
  const des = useFoto('estancias', 'desayuno', [`${import.meta.env.BASE_URL}estancias/aposentos.jpg`]);
  const asa = useFoto('estancias', 'asamblea');
  const tro = useFoto('estancias', 'trono', [`${import.meta.env.BASE_URL}estancias/asamblea.jpg`]);
  const pal = useFoto('estancias', 'palacio', [`${import.meta.env.BASE_URL}estancias/asamblea.jpg`]);
  const fondo = { desayuno: des, asamblea: asa, trono: tro, palacio: pal }[p.img];
  const leido = useRef(-1);
  const habla = 'habla' in p;
  const ahora = habla ? extra : p.texto;

  // cada paso narrado se lee con la voz de la cronista; el siguiente, precargado
  useEffect(() => {
    if (!ahora || leido.current === i * 2 + (extra ? 1 : 0)) return;
    leido.current = i * 2 + (extra ? 1 : 0);
    hush();
    speakScene(ahora, 'becquer');
    const n = pasos[i + 1];
    if (n && 'texto' in n) prefetch(n.texto, 'becquer');
  }, [i, ahora, extra, pasos]);

  const seguir = () => {
    hush();
    setExtra(null);
    setTxt('');
    if (i + 1 < pasos.length) setI(i + 1);
    else onDone();
  };
  const enviar = async () => {
    if (!habla || !txt.trim() || busy) return;
    setBusy(true);
    const r = await narra(p.habla, txt.trim()).finally(() => setBusy(false));
    const g = gstate();
    if (p.habla === 'asamblea' && g) {
      const c = cuento(g);
      if (!c.prologo) {
        // solo la primera vez deja huella
        const pl = pol(g);
        pl.respect = Math.max(0, Math.min(100, pl.respect + Math.max(-5, Math.min(10, Math.round(r?.respeto ?? 3)))));
        c.rasgo = r?.rasgo;
        c.palabras = txt.trim().slice(0, 400);
      }
      c.prologo ??= g.turn;
      c.hablado = g.turn; // la Asamblea cuenta como haber parlamentado
      save();
    }
    setExtra(r?.texto ?? L('La sala contesta con un rumor que crece hasta hacerse rugido. Nadie sabrá después repetir las palabras exactas del Rey, pero todos recordarán cómo sonaron.', 'The hall answers with a murmur that swells into a roar. No one will later recall the King’s exact words, but all will remember how they sounded.'));
  };
  const saltar = () => {
    hush();
    const g = gstate();
    if (g) (cuento(g).prologo ??= g.turn), save();
    onDone();
  };
  // sin voz o al acabar de hablar, el botón invita a seguir (no avanza solo: es un cuento, se lee a su ritmo)
  const [suena, setSuena] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setSuena(speaking()), 400);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="fixed inset-0 z-[180] flex items-end justify-center bg-black text-slate-100">
      {fondo && <img key={p.img} src={fondo} alt="" className="absolute inset-0 h-full w-full animate-[kb_30s_ease-out_forwards] object-cover opacity-95" />}
      <style>{'@keyframes kb{from{transform:scale(1.02)}to{transform:scale(1.12)}}'}</style>
      <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/25 via-40% to-transparent" />
      <button onClick={saltar} className="absolute right-4 top-4 rounded border border-white/20 bg-black/50 px-3 py-1 text-[12px] text-slate-300 hover:bg-white/10">
        {L('Saltar el prólogo ⏭', 'Skip the prologue ⏭')}
      </button>
      <div className="relative mb-10 w-[min(980px,94vw)]">
        {'titulo' in p && p.titulo ? (
          <div className="mb-24 text-center font-display text-4xl font-bold uppercase tracking-[0.3em] text-red-200 drop-shadow-[0_0_20px_rgba(0,0,0,0.9)]">{p.titulo}</div>
        ) : (
          <div className="rounded-xl border border-red-900/50 bg-black/70 p-6 shadow-[0_0_40px_rgba(0,0,0,0.8)] backdrop-blur-sm">
            {ahora && <p className="whitespace-pre-line font-serif text-[19px] leading-relaxed text-slate-100">{ahora}</p>}
            {habla && !extra && (
              <div className="space-y-2">
                <div className="font-display text-[14px] uppercase tracking-widest text-red-300">
                  {p.habla === 'desayuno' ? L('El Rey habla en el desayuno', 'The King speaks at breakfast') : L('La Asamblea calla y espera tu respuesta', 'The Assembly falls silent and awaits your answer')}
                </div>
                <textarea
                  autoFocus
                  rows={3}
                  value={txt}
                  onChange={(e) => setTxt(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), void enviar())}
                  placeholder={
                    p.habla === 'desayuno'
                      ? L('¿Qué les dices a la Dama y a Circe?', 'What do you tell the Lady and Circe?')
                      : L('¿Qué le dices al pueblo que te ha aclamado?', 'What do you tell the people who acclaimed you?')
                  }
                  className="w-full rounded-lg border border-red-800/70 bg-black/80 p-3 text-[17px] text-slate-100 outline-none focus:border-red-500"
                />
                <div className="flex justify-end">
                  <button onClick={() => void enviar()} disabled={busy || !txt.trim()} className="rounded-lg bg-red-800 px-5 py-2 font-bold hover:bg-red-700 disabled:opacity-50">
                    {busy ? L('La cronista escribe…', 'The chronicler writes…') : L('Hablar ▸', 'Speak ▸')}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
        {(!habla || extra) && (
          <div className="mt-3 flex justify-end">
            <button onClick={seguir} className={`rounded-lg border-2 px-6 py-2 font-display text-[15px] font-bold uppercase tracking-widest ${suena ? 'border-white/20 text-slate-400' : 'animate-pulse border-red-600 bg-red-950/70 text-red-100'} hover:bg-red-800`}>
              {i + 1 < pasos.length ? L('Seguir ▸', 'Continue ▸') : L('A la mesa de mando ▸', 'To the command table ▸')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
