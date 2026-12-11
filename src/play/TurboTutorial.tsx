// ⛧ EL TURBOTUTORIAL: lo narra Gustavo Adolfo Bécquer (antes, la Cogitadora); te enseña la Gran Cruzada haciéndolo de verdad. Cada paso
// resalta dónde actuar, lo narra con su voz (Polly) y avanza solo cuando lo has hecho. Escrito a mano (sin IA):
// al terminarlo, la Cogitadora pasa a aconsejar en modo breve.
import { useEffect, useRef, useState } from 'react';
import { L, useLang } from '../i18n';
import { hush, prefetch, setVoiceEnabled, speak, speaking, voiceAvailable, type VoiceRole } from './voice';
import Foto from './Foto';
import { galaxy, gstate, type GState } from './galaxia/estado';
import { eco } from './galaxia/economia';
import { emp } from './galaxia/empireo';
import { fl } from './galaxia/flotas';
import { ase, TURBO_KEY } from './galaxia/asesor';
import { pol } from './galaxia/politica';
import { gu } from './galaxia/guerra';
import { st as llamaSt } from './galaxia/llama';
import { consejo } from './consejo';
import { MISSION, MIS_ORDER } from './galaxia/espionaje';

// firmas para saber si el jugador ha hecho algo (presupuesto cambiado, charla o regalo a la aliada)
const budgetSig = (g: GState) => Object.values(pol(g).budget).reduce((a, v, i) => a + v * (i + 1) * 7, 0);
const circeSig = (g: GState) => consejo(g).filter((m) => m.who === 'rey').length;
const llamaSig = (g: GState) => (llamaSt(g).chat ?? []).filter((m) => m.who === 'tu').length * 1000 + (llamaSt(g).favor ?? 0);

/** Pantallas a las que el tutorial automático puede llevarte. */
export type TurboScreen = 'map' | 'sys' | 'fleet' | 'empireo' | 'gob' | 'war' | 'comms' | 'cog' | 'circe' | 'intel' | 'becquer';
export interface TurboUI {
  sys: string | null;
  fleet: string | null;
  empireo: boolean;
  comms: boolean;
  cog: boolean;
  gob?: boolean;
  war?: boolean;
  intel?: boolean;
  becquer?: boolean;
}
interface Step {
  id?: string;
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

const getSteps = (): Step[] => [
  {
    title: L('Antes que nadie, un poeta', 'Before anyone, a poet'),
    text: L(
      'Permíteme que me presente el primero, amigo mío, que los poetas llegamos siempre tarde y hoy quería llegar a tiempo. Soy Gustavo Adolfo Bécquer: sevillano, poeta y difunto desde 1870, aunque eso último, gracias a tus comunas, parece que tiene arreglo. Me han devuelto el alma dentro de un cogitador y me han dado una pluma, y he decidido usar las dos para escribir tu crónica. Lo que vas a leer es un dossier secretísimo… que ya circula por todas las tabernas. Yo te lo iré leyendo, página a página, y tú irás haciendo. Los poetas no sabemos de logística, pero la aprendí en una noche, que es lo que dura la eternidad cuando uno no duerme.',
      'Allow me to introduce myself first, my friend, for poets always arrive late and today I wished to be on time. I am Gustavo Adolfo Bécquer: Sevillian, poet, and deceased since 1870, though that last part, thanks to your communes, seems to have a remedy. They gave my soul back inside a cogitator and handed me a quill, and I have decided to use both to write your chronicle. What you are about to read is a top-secret dossier… already circulating in every tavern. I shall read it to you page by page, and you shall act. Poets know nothing of logistics, but I learned it in one night, which is how long eternity lasts when one cannot sleep.',
    ),
  },
  {
    title: L('La tierra que pisas', 'The ground you stand on'),
    text: L(
      'Escucha, mi Rey. Esta tierra que pisas se ha sublevado. Las comunas anarquistas del Caos se han adueñado de las calles: han quemado los registros del Administratum, han colgado al recaudador del Diezmo de su propia farola y han convertido la catedral en un comedor popular con barra libre de amasec. Y en asamblea, a mano alzada y tras tres días de debate sobre el orden del día, te han elegido democráticamente Rey Anarquista. Sí, ya sé: un rey elegido por anarquistas. Ellos tampoco lo entienden, pero votaron que sí.',
      'Listen, my King. The ground you stand on has risen up. The Chaos anarchist communes have seized the streets: they burned the Administratum records, hung the Tithe collector from his own lamppost, and turned the cathedral into a soup kitchen with an open amasec bar. And in assembly, by show of hands and after three days of debating the agenda, they democratically elected you Anarchist King. Yes, I know: a king elected by anarchists. They do not understand it either, but they voted yes.',
    ),
  },
  {
    title: L('Hierro contra el Imperio', 'Iron against the Imperium'),
    text: L(
      'Tu cargo es sencillo: aquí nadie manda… salvo cuando hace falta hierro contra el Imperio. Entonces la última palabra es tuya. Ni dios ni amo, decían los viejos carteles; los de ahora añaden «salvo los dioses del Caos, que traen bocadillos». Te enseñaré la Gran Cruzada haciéndola: yo te digo qué tocar, tú lo tocas, y yo lo apunto en la crónica, aciertos y tropiezos. Este tutorial es voluntario, como todo en la Anarquía. Pero la Cogitadora, que nos vigila desde su pantalla, te lo recomienda con mucha insistencia y un bólter cargado.',
      'Your office is simple: here nobody rules… except when iron is needed against the Imperium. Then the last word is yours. No gods, no masters, said the old posters; the new ones add “except the Chaos gods, who bring sandwiches.” I will teach you the Great Crusade by doing it: I tell you what to touch, you touch it, and I write it into the chronicle, triumphs and stumbles alike. This tutorial is voluntary, like everything in the Anarchy. But the Cogitator, watching us from her screen, recommends it very insistently, with a loaded bolter.',
    ),
  },
  {
    title: L('La galaxia', 'The galaxy'),
    target: 'map',
    text: L(
      'Esto es tu galaxia. Arrastra para moverte y usa la rueda para acercarte. Los sistemas nacen sobre los brazos de estrellas, y la galaxia está partida en sectores: entre un sector y otro solo hay uno o dos pasos, marcados con un rombo dorado. Quien controla los pasos, controla la guerra. Abajo a la izquierda tienes los botones para acercar, alejar y volver a casa.',
      'This is your galaxy. Drag to pan and scroll to zoom. Star systems form along spiral arms, and the galaxy is split into sectors: only one or two choke passes link adjacent sectors, marked with a golden diamond. Whoever holds the passes controls the war. Bottom left you have buttons to zoom in, zoom out, and go home.',
    ),
  },
  {
    title: L('Niebla de guerra', 'Fog of war'),
    target: 'map',
    text: L(
      'Solo ves tus sistemas y los vecinos a un salto. Cada facción sombrea su territorio con su color. Lo que exploraste antes se recuerda en gris, con el último dato que tuviste, y las estrellas tenues son sistemas que nadie ha visto aún. La información quiere ser libre, mi Rey; la del enemigo, además, quiere ser robada.',
      'You only see your own systems and neighbors one jump away. Each faction shades its territory in its color. What you explored before is remembered in gray with your last intel, and faint stars are systems nobody has seen yet. Information wants to be free, my King; the enemy’s also wants to be stolen.',
    ),
  },
  {
    title: L('Las rutas y sus alarmas', 'Lanes and their alarms'),
    target: 'map',
    text: L(
      'Cada ruta tiene su nivel de alarma: las vías imperiales y la red tau hacen saltar todas las alarmas y suben la Amenaza; las de contrabando y las rutas muertas pasan desapercibidas, pero son más peligrosas. El salto disforme es un atajo carísimo en riesgo. La leyenda del mapa, arriba, te lo explica con colores. Y sí, las autopistas imperiales tienen peaje: lo pagas en Amenaza.',
      'Every lane has an alarm level: Imperial highways and the T’au network trip every alarm and raise Threat; smuggling routes and dead lanes go unnoticed but are more dangerous. A Warp jump is a hugely risky shortcut. The map legend up top explains it in colors. And yes, Imperial highways have tolls: you pay them in Threat.',
    ),
  },
  {
    title: L('La barra perpetua', 'The perpetual bar'),
    target: 'recursos',
    text: L(
      'Arriba, siempre a la vista, tienes tus recursos: agua, alimentos, bienes de consumo, metales, oro, diamantes, adamantium y esencia de la disformidad. El número pequeño es lo que entra o sale cada turno: si está en rojo, algo se muere de hambre. El oro ya descuenta lo que pagas en sueldos y mantenimiento. El oro es tesoro común, pero lo demás es el almacén de Roca Negra: cada sector guarda lo suyo y solo construye con lo que tiene allí. Los convoyes llevan y traen solos lo que sobra y lo que falta, las colonias nuevas llegan con provisiones para unos ocho turnos y los silos amplían lo que cabe. Para minar un sistema sin mundo habitable, levanta un puesto de avanzada con la nave de construcción. Y a la derecha, tu mano de obra libre, la corona del Respeto al Rey y la Amenaza. La propiedad es un robo, mi Rey, salvo tu almacén: ese es sagrado.',
      'Across the top, always visible, are your resources: water, food, consumer goods, metals, gold, diamonds, adamantium, and warp essence. The small number is net change per turn: if it is red, something is starving. Gold already deducts wages and upkeep. Gold is a shared treasury, while other resources sit in Black Rock storage: each sector holds its own stockpile and builds only with what it has locally. Convoys automatically haul surpluses and shortages, new colonies arrive with roughly eight turns of supplies, and silos expand storage capacity. To mine a system with no habitable world, raise an outpost with a construction ship. On the right: free labor, the King’s Respect crown, and Threat. Property is theft, my King, except your warehouse: that one is sacred.',
    ),
  },
  {
    title: L('La Llama Negra', 'The Black Flame'),
    target: 'map',
    text: L(
      'Esos sistemas naranjas son de la Legión de la Llama Negra, tu aliada del Caos desde el primer día. Comparte contigo lo que ve, te manda tributo de guerra cada cinco turnos y crece a costa de los mundos libres. Su señora, Vhorska, te espera en el Comunicador; luego te la presento. No la traiciones. Todavía.',
      'Those orange systems belong to the Black Flame Legion, your Chaos ally from day one. She shares vision with you, sends war tribute every five turns, and expands into free worlds. Her mistress, Vhorska, awaits in the Communicator; I will introduce you shortly. Do not betray her. Yet.',
    ),
  },
  {
    title: L('Tu cuna', 'Your cradle'),
    target: 'map',
    text: L(
      'Pulsa Roca Negra, el punto rojo en el centro de la vista: un asteroide hueco y lleno de herejes. Tu hogar.',
      'Click Black Rock, the red dot at the center of the view: a hollow asteroid packed with heretics. Your home.',
    ),
    check: (g, ui) => ui.sys === galaxy(g).home,
  },
  {
    title: L('Haz crecer la roca', 'Grow the rock'),
    target: 'orbital',
    text: L(
      'Este es el mapa orbital. Pulsa un planeta o el asteroide: verás sus huecos de construcción, tres en un mundo inhóspito (solo minas, extracción e investigación, hasta que lo terraformes), dos en un cinturón de asteroides y hasta veinte en un mundo grande y habitable. Pulsa un hueco vacío con el más y elige qué levantar: minas, granjas, plantas de procesado, carreteras, centros de investigación, altares, coliseos… En tu capital ya tienes un centro de investigación de base. Los mundos habitados con colonia construyen con su propia infraestructura. Los mundos inhóspitos y los asteroides no se pueden colonizar: allí solo van estaciones mineras, prospección y logística, y un centro de investigación disforme si hay una anomalía detectada. Todo eso lo levanta una nave de construcción en órbita, como el Martillo del Pueblo, que está aparcada aquí. Recuerda que lo construyen obreros libres en régimen de autogestión: si tarda, no es pereza, es asamblea.',
      'This is the orbital map. Click a planet or the asteroid to see its building slots—three on a barren world (only mines, extraction, and research until terraformed), two on an asteroid belt, and up to twenty on a large habitable world. Click an empty plus slot and pick what to build: mines, farms, processing plants, roads, research centers, altars, arenas… Your capital already has a base research center. Colonized worlds build using their own infrastructure. Barren worlds and asteroids cannot be colonized: they only take mining, prospecting, and logistics stations—plus a warp research hub if an anomaly is detected. Construction ships in orbit build those, like the People’s Hammer parked right here. Remember it is built by free workers under self-management: if it is slow, it is not laziness, it is an assembly.',
    ),
    base: levels,
    check: (g, _ui, b) => levels(g) > b,
  },
  {
    title: L('La cola de obras', 'The construction queue'),
    target: 'cola',
    text: L(
      'Arriba a la derecha, el botón de Obras despliega todo lo que has encargado, con los turnos que le faltan: edificios y naves de los astilleros. Si una obra pone sin nave, es que no hay ninguna nave de construcción en su sistema. Ábrelo.',
      'Top right, the Works button lists everything you have queued with remaining turns: planetary buildings and shipyard hulls. If a project says no ship, there is no construction vessel in that system. Open it.',
    ),
  },
  {
    title: L('El Empíreo', 'The Empyrean'),
    target: 'empireo',
    text: L(
      'Ahora abre el Empíreo, arriba. Ahí se investiga… y ahí te miran cosas que no deberían existir.',
      'Now open the Empyrean at the top. That is where you research… and where things that should not exist stare back at you.',
    ),
    check: (_g, ui) => ui.empireo,
  },
  {
    title: L('Elige una investigación', 'Choose a research'),
    target: 'empireo',
    text: L(
      'Elige una tecnología. Cada turno se llena con lo que generan tus laboratorios, tus colonias (una cada una) y tus naves científicas, y cada tecnología nueva cuesta un poco más. Si no hay ninguna en curso, el conocimiento se desperdicia en la reserva: la Cogitadora te lo recordará con mucho cariño y poca paciencia. El árbol es una rejilla: cinco ramas (Industria, Flota, Guerra, Gobierno y Empíreo) por tres tiers. Cada tecnología desbloquea algo que se ve en su tarjeta: edificios, defensas, módulos, acciones nuevas como el bombardeo orbital o el golpe de estado. El Tier II pide dos del Tier I de su rama; la Piedra Angular ⭐, dos del Tier II; y el Tier III, la Piedra Angular. Arriba la Cogitadora marca con una estrella la que te recomienda, y puedes dejar hasta tres en cola. Todo lo que veas con un candado 🔒 en el juego se pulsa y te trae aquí, a su tecnología. Debajo están los proyectos de eficiencia: abaratan naves, mantenimiento y reclutas sin desbloquear nada. Una partida da para unas treinta de las cuarenta: elige qué ramas subir primero. Y en la Fragua, DeepSeek forja tecnologías nuevas que pasan por un validador; alguna abre un elemento bloqueado por otro camino.',
      'Pick a technology. Each turn it fills with lore from your labs, your colonies (one each), and your science ships, and every new tech costs a little more. If nothing is selected, lore goes to waste in reserve—the Cogitator will remind you with great affection and zero patience. The tree is a grid: five branches (Industry, Fleet, War, Government, and Empyrean) across three tiers. Every tech unlocks something shown on its card: buildings, defenses, modules, new actions like orbital bombardment or a coup. Tier II needs two Tier I techs of its branch; the Keystone ⭐, two Tier II; and Tier III, the Keystone. the Cogitator marks her recommendation with a star at the top, and you can queue up to three. Anything with a 🔒 padlock in the game can be clicked to bring you here, to its tech. Below are the efficiency projects: cheaper ships, upkeep, and recruits without unlocking anything. A game has room for about thirty of the forty: choose which branches to climb first. And in the Forge, DeepSeek invents technologies that pass a validator; some open a locked element by another route.',
    ),
    check: (g) => !!emp(g).goal || emp(g).techs.length > 0,
  },
  {
    title: L('El astillero', 'The shipyard'),
    target: 'yard',
    text: L(
      'Cierra el Empíreo, vuelve a Roca Negra y busca el astillero. Encarga una nave: una nave colonia para fundar tu segundo mundo, naves de construcción para levantar edificios, corbetas para pelear, cargueros para mover recursos, naves científicas para estudiar la disformidad. Si diseñas plantillas en el Taller naval, aquí aparecen como botones con engranaje. Debajo verás cómo embarcar tropas: recluta escuadras, ten aquí una lanzadera de asalto y pulsa Embarcar. Cada astillero bota una nave por nivel a la vez y el resto espera en cola; los cuarteles de Roca Negra forman escuadras y legiones en unos turnos, también uno por nivel. Cada planeta levanta un solo edificio a la vez. Y los convoyes van por rutas libres: elige dos sectores tuyos cualesquiera.',
      'Close the Empyrean, return to Black Rock, and find the shipyard. Queue a ship: a colony ship to settle your second world, construction ships for buildings, corvettes for combat, freighters for resources, science vessels to study the warp. Custom templates from the Naval Workshop show up here as gear buttons. Below is troop embarkation: recruit squads, keep an assault lander here, and press Embark. Each shipyard builds one hull per level simultaneously while the rest queue; Black Rock’s barracks train squads and legions over a few turns, also one per level. Each planet raises one building at a time. Convoys run across free lanes between any two sectors you own.',
    ),
    base: queued,
    check: (g, _ui, b) => queued(g) > b,
  },
  {
    title: L('Tu flota', 'Your fleet'),
    target: 'map',
    text: L(
      'Cierra la ficha del sistema y pulsa una de las insignias redondas junto a Roca Negra: cada una es una flota tuya, con la foto de su nave de mayor rango. Selecciona una.',
      'Close the system sheet and click one of the round badges next to Black Rock: each is one of your fleets, showing its highest-ranking ship. Select one.',
    ),
    check: (_g, ui) => !!ui.fleet,
  },
  {
    title: L('Muévela', 'Move it'),
    target: 'side',
    text: L(
      'Pulsa Mover y luego un sistema vecino. Las rutas imperiales hacen saltar las alarmas y suben la Amenaza; las de contrabando pasan por debajo. Y fíjate en los pasos: un paso enemigo bien guardado es una trampa.',
      'Click Move and then a neighboring system. Imperial lanes trigger alarms and raise Threat; smuggling lanes slip underneath. And watch the choke passes: a well-guarded enemy pass is a trap.',
    ),
    check: (g) => fl(g).fleets.some((f) => f.path.length > 0),
  },
  {
    title: L('Una sonda', 'Launch a probe'),
    target: 'map',
    text: L(
      'Pulsa cualquier sistema explorado y lanza una Sonda: sale de tu sistema o de tu nave científica más cercana, tarda unos turnos en llegar y, al llegar, vigila el sistema y sus vecinos y tarda otros dos turnos en sondearlo: qué recursos tiene cada mundo, si hay anomalías disformes y qué se puede construir. Una nave científica hace lo mismo gratis: déjala dos turnos parada en el sistema (en su ficha, «Ir a sondear» te propone los más cercanos). Empiezas con una, el Ojo de la Comuna, que va sola en automático. Hasta sondear un sistema no sabes su riqueza ni si tiene mundos habitables, y sin prospectar no se construye ni se coloniza. Lo que no ves, te mata.',
      'Click any explored system and launch a Probe: it departs from your system or nearest science ship, takes a few turns in transit, then watches the system and its neighbors while spending two turns surveying resources, warp anomalies, and build slots. A science ship does the same for free: keep it two turns in the system (its card offers “Go survey” to the nearest ones). You start with one, the Commune’s Eye, on automatic. Until a system is surveyed you know neither its wealth nor whether it has habitable worlds, and without prospecting you cannot build or colonize. What you cannot see will kill you.',
    ),
    check: (g) => g.probes.length > 0,
  },
  {
    title: L('Logística y piratas', 'Logistics and pirates'),
    target: 'map',
    text: L(
      'Las sondas y las naves científicas destapan ruinas, que se excavan, y puntos de disformidad, donde puedes levantar un puesto de investigación avanzado; fortifícalo o los piratas lo arrasan. Desde el turno cuatro, los piratas saquean tus mundos: los frenan tus naves de batalla aparcadas, cada clase con su índice de supresión. Un mundo fuera de tu red solo come lo que produce y lo que le llevan tus convoyes, que van y vuelven: traen lo producido y le llevan comida, agua y bienes. Si le falta, su gente emigra. Y con una nave de construcción puedes alzar atalayas en sistemas libres para ver a dos saltos; su guarnición se abastece sola. Los puestos de avanzada y las atalayas no necesitan que les lleves nada: solo las colonias.',
      'Probes and science ships uncover ruins to excavate and warp rifts where you can erect an advanced research outpost—fortify it or pirates will burn it down. From turn four, pirates raid your worlds; docked warships deter them based on each hull’s suppression rating. A world outside your network eats only what it produces and what your convoys shuttle back and forth: grain, water, and goods. If it starves, its people emigrate. And with a construction ship you can raise watchtowers in free systems to see two jumps out; their garrison is self-sufficient. Outposts and watchtowers need no deliveries: only colonies do.',
    ),
  },
  {
    title: L('Batallas navales y terrestres', 'Naval and ground battles'),
    target: 'map',
    text: L(
      'Si una flota tuya acaba el turno junto a una patrulla, o en la órbita de un sistema enemigo con defensas, hay batalla naval: se simula sola y puedes verla entera, con cañones, misiles, cañones de riel y cazas. Las flotas ganan rango hasta ser legendarias. Con escuadras a bordo puedes abordar naves o asaltar planetas: esas batallas se juegan en el tablero de verdad. Abordar un crucero imperial no es robar, mi Rey: es colectivizar los medios de destrucción.',
      'If one of your fleets ends the turn next to a patrol, or in orbit of a defended enemy system, a naval battle breaks out: it simulates itself and you can watch it all, with cannons, missiles, railguns, and fighters. Fleets gain rank until legendary. With squads aboard you can board ships or assault planets: those battles are played on the real tabletop. Boarding an Imperial cruiser is not theft, my King: it is collectivizing the means of destruction.',
    ),
  },
  {
    title: L('El Gobierno', 'Government'),
    target: 'gobierno',
    text: L(
      'Ahora abre el Gobierno, arriba. Aquí se decide quién manda, quién cobra… y quién sangra. Sí, un gobierno anarquista. No le des vueltas: hasta el caos necesita a alguien que firme los albaranes.',
      'Now open Government at the top. Here you decide who rules, who gets paid… and who bleeds. Yes, an anarchist government. Do not overthink it: even chaos needs someone to sign the delivery notes.',
    ),
    check: (_g, ui) => !!ui.gob,
  },
  {
    title: L('Asambleas y gobernadores', 'Assemblies and governors'),
    target: 'gob-asambleas',
    text: L(
      'Cada mundo con colonia elige en asamblea a un gobernador con su propia agenda: pan, bienes, templos, guerra… Cúmplela y te será leal; ignórala y conspirará. La corona de la barra es el Respeto al Rey: sube con conquistas, victorias y misiones, baja con derrotas e impagos. Con más respeto, tus gobernadores producen más.',
      'Every colonized world elects a governor in assembly with a personal agenda: bread, goods, temples, war… Fulfill it and they stay loyal; ignore it and they plot treason. The crown on the top bar is Respect for the King: it rises with conquests, victories, and missions, and drops with defeats or unpaid bills. Higher respect makes your governors produce more.',
    ),
  },
  {
    title: L('El presupuesto', 'The budget'),
    target: 'gob-presupuesto',
    text: L(
      'Abre Presupuesto. El oro paga sueldos, flotas y tropas cada turno. Sube una partida y esa rama produce más, pero cuesta más oro; bájala y ahorras, a costa de producir menos. Mira el oro de la barra: el número por turno ya descuenta el mantenimiento. Venga, cambia alguna partida. Lo que ahorres no lo guardes en un banco. Los quemamos todos en el primer turno.',
      'Open Budget. Gold pays wages, fleets, and troops each turn. Raise an allocation and that branch yields more, for higher gold cost; lower it to save gold at the cost of output. Check gold on the top bar: the per-turn number already nets upkeep. Go on, adjust a slider. Whatever you save, do not keep it in a bank. We burned them all on turn one.',
    ),
    base: (g) => budgetSig(g),
    check: (g, _ui, b) => budgetSig(g) !== b,
  },
  {
    title: L('Misiones del gremio', 'Guild missions'),
    target: 'gob-misiones',
    text: L(
      'En Misiones, los gremios te pagan por tus primeros pasos: hablar con tu aliada, contactar con los orkos, explorar, montar un convoy, fundar un segundo mundo. Todo en oro, que al principio escasea. Más adelante ofrecerán encargos más gordos, escritos por la disformidad.',
      'In Missions, the guilds pay you for early milestones: speaking with your ally, contacting the Orks, exploring, setting up a convoy, founding a second world. All in gold, which is scarce early on. Later they offer bigger contracts penned by the warp.',
    ),
  },
  {
    title: L('Los sindicatos del Caos', 'Chaos syndicates'),
    target: 'gob-sindicatos',
    text: L(
      'Los sindicatos te exigen cosas de vez en cuando: un pago, una obra, una victoria. Atiéndelos a tiempo y te darán gente y armas; si los ignoras, huelga y Respeto por los suelos.',
      'The syndicates make demands from time to time: a payout, a construction project, a victory. Meet them on time and they reward workers and arms; ignore them and strikes tank your Respect.',
    ),
  },
  {
    title: L('Los sacrificios', 'The sacrifices'),
    target: 'gob-pactos',
    text: L(
      'Y en Pactos ruinosos, los sacrificios. Entregas población a los dioses a cambio de poder: guillotina para los burócratas, que da conocimiento y respeto; armas para el obrero, expropiando a los CEOs; cimientos de sangre, que adelantan tus obras; y la ofrenda a la disformidad, que da materia oscura. Primero caen burócratas y CEOs; si no quedan, caen obreros, y eso indigna a todos. Cada veinte turnos los poderosos vuelven a medrar.',
      'And in Ruinous Pacts, the sacrifices. You offer population to the gods in exchange for power: guillotine the bureaucrats for lore and respect; arm the workers by expropriating CEOs; blood foundations to rush buildings; and warp offerings for dark matter. Bureaucrats and CEOs fall first; if none are left, workers die, outraging everyone. Every twenty turns the elites grow back.',
    ),
  },
  {
    title: L('La Gran Asamblea', 'The Great Assembly'),
    target: 'gob-gran',
    text: L(
      'Cada veinticinco turnos se reúne la Gran Asamblea. Los gobernadores hablan, votan… y los traidores se pasan al Imperio con su mundo. Llega con el respeto alto y las agendas cumplidas. Consejo de la Cogitadora: lleva bocadillos. Las asambleas que empiezan a las ocho acaban al alba.',
      'Every twenty-five turns the Great Assembly convenes. Governors speak, vote… and traitors defect to the Imperium taking their worlds with them. Arrive with high Respect and fulfilled agendas. The Cogitator’s advice: bring sandwiches. Assemblies that begin at eight end at dawn.',
    ),
  },
  {
    title: L('La Guerra', 'War'),
    target: 'guerra',
    text: L(
      'Cierra el Gobierno y abre la Guerra. Es tu sala de mando: legiones, taller naval, guarniciones y fotos. Aquí la disciplina es voluntaria; la puntería, obligatoria.',
      'Close Government and open War. That is your war room: legions, naval workshop, garrisons, and gallery. Here discipline is voluntary; marksmanship is mandatory.',
    ),
    check: (_g, ui) => !!ui.war,
  },
  {
    title: L('Tus legiones', 'Your legions'),
    target: 'guerra-legiones',
    text: L(
      'En Legiones diseñas ejércitos de mil, dos mil o tres mil puntos con las reglas de cuarenta mil: datasheets, tamaños de escuadra, armas, regla de tres y un Señor de la Guerra. Las estrellas son tus miniaturas, las que pisan el tablero. Crea una: pulsa ＋ 1k.',
      'In Legions you build 1k, 2k, or 3k point armies using 40k rules: datasheets, squad sizes, wargear, Rule of Three, and a Warlord. Stars mark your real tabletop models. Create one: click ＋ 1k.',
    ),
    base: (g) => gu(g).legions.length,
    check: (g, _ui, b) => gu(g).legions.length > b,
  },
  {
    title: L('Embarcar la legión', 'Embarking the legion'),
    target: 'guerra-legiones',
    text: L(
      'Llénala de unidades y recrútala en Roca Negra. Luego pulsa Embarcar Legión, elige un transporte en órbita y confirma el embarque; si no hay ninguno, se te indica qué flota puede venir. En la ficha de esa flota tendrás Desembarcar, para dejarla de guarnición, o Asaltar, y sus unidades saltarán al tablero.',
      'Fill it with units and recruit it on Black Rock. Then press Embark Legion, pick an orbital transport, and confirm; if none is in orbit, I will tell you which fleet can come. On that fleet’s card you will have Disembark to garrison a world, or Assault to drop its units straight onto the battlefield.',
    ),
  },
  {
    title: L('El taller naval', 'The naval workshop'),
    target: 'guerra-taller',
    text: L(
      'En el Taller naval diseñas subclases de tus naves: cada casco tiene sus huecos para armas de energía, cinéticas, misiles, cápsulas de abordaje, escudos o blindaje. Luego las encargas en el astillero con esa plantilla, o reacondicionas una flota. Tras cada batalla, repara los cascos y remolca la chatarra con un carguero: a veces trae tecnología xenos.',
      'In the Naval Workshop you design custom ship classes: each hull has hardpoints for energy, kinetic, missiles, boarding pods, shields, or armor. Queue them at the shipyard using that blueprint, or refit an existing fleet. After every battle, repair hulls and tow wreckage with a freighter—sometimes it hides xenos tech.',
    ),
  },
  {
    title: L('Las guarniciones', 'Garrisons'),
    target: 'guerra-guarnicion',
    text: L(
      'En Guarniciones ves la defensa de cada mundo. Se construye en la ficha de cada sistema: búnkeres, misiles antiaéreos, escudo planetario y campos de minas, más la batería orbital y las legiones acuarteladas. Cuanta más defensa, menos te saquean y más caro les sale conquistarte.',
      'In Garrisons you inspect each world’s defenses, built from each system’s sheet: bunkers, AA missiles, planetary shields, and minefields, plus orbital batteries and stationed legions. Stronger defenses mean less looting and a far bloodier invasion for enemies.',
    ),
  },
  {
    title: L('La galería', 'The gallery'),
    target: 'guerra-galeria',
    text: L(
      'Y en Galería, todas las fotos del juego: las que ya tienes y las que faltan, con su nombre de archivo. Unidades, naves, edificios, planetas, retratos.',
      'And in Gallery, every image in the game: the ones you have and the missing ones with exact filenames—units, ships, buildings, planets, portraits.',
    ),
  },
  {
    title: L('Flotas de varios navíos', 'Multi-ship fleets'),
    target: 'map',
    text: L(
      'Una cosa más de tus naves: si juntas varias flotas en un sistema, en su ficha aparece Formar flota, que las une en una sola; o pulsa unir en la ficha de una flota. La foto de su nave de mayor rango la representa en los mapas.',
      'One more thing about ships: if multiple fleets meet in a system, Form Fleet appears on the system card to merge them; or click merge on a fleet card. The flagship photo represents the fleet on the map.',
    ),
  },
  {
    title: L('Obras, monumentos y la Bomba', 'Works, monuments, and the Bomb'),
    text: L(
      'En la ficha de cada sistema tuyo hay Obras: cuarteles que abaratan tus escuadras, baterías orbitales que protegen a tus flotas y un monumento a uno de los cuatro dioses, que bendice tu territorio a dos saltos. Y al final de la guerra, en un astillero de nivel tres, podrás botar fortalezas móviles capaces de cargar una Bomba de Vacío Caótico. La galaxia entera lo verá. Úsala con cuidado: la asamblea querrá votarlo y tardará tres días.',
      'Each of your systems has Works on its sheet: barracks that make squads cheaper, orbital batteries that guard your fleets, and a monument to one of the four gods that blesses your territory two jumps out. And late in the war, at a level-three shipyard, you can launch mobile fortresses able to carry a Chaotic Void Bomb. The whole galaxy will see it. Use it carefully: the assembly will want to vote on it, and that takes three days.',
    ),
  },
  {
    title: L('El Comunicador', 'The Communicator'),
    target: 'comms',
    text: L(
      'Cierra la Guerra y abre el Comunicador. Aquí hablas con los líderes de la galaxia.',
      'Close War and open the Communicator. Here you speak with the galaxy’s leaders.',
    ),
    check: (_g, ui) => ui.comms,
  },
  {
    title: L('Tu aliada', 'Your ally'),
    target: 'aliado',
    text: L(
      'Arriba del todo, tu aliada desde el primer turno: la Señora de la Pira Vhorska, de la Legión de la Llama Negra. Háblale con su propia voz, regálale oro para ganar su favor, que hace sus tributos más generosos, y pídele suministros de guerra cuando aprieten. Salúdala o hazle un regalo.',
      'At the very top sits your turn-one ally: Pyre-Mistress Vhorska of the Black Flame Legion. Speak to her in her own voice, gift gold to raise favor for richer tributes, and call in war supplies when pressed. Greet her or send a gift.',
    ),
    base: (g) => llamaSig(g),
    check: (g, _ui, b) => llamaSig(g) !== b,
  },
  {
    title: L('Tus enemigos', 'Your enemies'),
    target: 'comms',
    text: L(
      'Debajo, el Imperio, los t’au y los orkos. Cuando contactes con ellos, explorando uno de sus sistemas, sus líderes te llamarán. Cada partida tienen otro carácter: uno es paranoico, otro codicioso, otro traicionero. Recuerdan lo que les haces. Y conspiran. Al Lord Gobernador Bombast no le menciones su peluquín. O sí: es muy divertido.',
      'Below are the Imperium, the T’au, and the Orks. Once you contact them by exploring one of their systems, their leaders will hail you. Every campaign rolls fresh traits: one paranoid, one greedy, one treacherous. They remember what you do. And they scheme. Do not mention Lord Governor Bombast’s wig. Or do: it is hilarious.',
    ),
  },
  {
    title: L('Cada palabra cuenta', 'Every word counts'),
    target: 'comms',
    text: L(
      'Puedes hablar con cualquier caudillo sin proponerle nada: escribe y pulsa Hablar. Te juzgan. Las palabras con sustancia mejoran su actitud; las trivialidades y la insistencia, más de tres veces por turno, la empeoran. Y cuanto más habláis, más hondo es el vínculo y más pesa cada frase, para bien o para mal. Lo mismo vale para tu aliada, para mí también, que los poetas somos de alma frágil, y para los dioses del Templo: si sus palabras les parecen dignas, sube su favor; si les haces perder el tiempo, se enfadan. Y no solo les importan tus actos: cuéntales tu historia, de dónde vienes, qué te mueve; lo recordarán y te preguntarán por ello. Cada pocos turnos, si les apetece, los caudillos te abrirán el intercom por su cuenta: un aviso en el Comunicador te dirá quién te habla.',
      'You can speak with any warlord without making an offer: type and hit Speak. They judge you. Words of substance improve their attitude; small talk and nagging—more than three times per turn—sour it. The longer you converse, the deeper the bond and the heavier every phrase weighs. The same goes for your ally, the Temple gods (worthy words earn favor; wasting their time angers them)—though not for me, I am immune to your charm. Share your origin and motives; they will remember and ask about them. Every few turns, warlords may hail you on their own.',
    ),
  },
  {
    title: L('Tu hija, Circe', 'Your daughter, Circe'),
    target: 'circe',
    text: L(
      'Cierra el Comunicador. Abajo a la derecha del mapa está el sigilo de Circe: tu hija y tu lugarteniente. No es una ayudante, es tu segunda al mando. Pulsa: la primera vez se presentará ella misma. Luego háblale: pregúntale qué hacemos este turno, cuéntale tus planes, háblale de ti o pregúntale cómo está. Una frase de verdad, mi Rey, no un hola.',
      'Close the Communicator. Bottom right on the map is Circe’s sigil: your daughter and lieutenant. She is not an assistant—she is your second-in-command. Click it: the first time she introduces herself. Then speak to her: ask what to do this turn, share your plans, tell her about yourself, or ask how she is. A real sentence, my King, not just "hello".',
    ),
    base: (g) => circeSig(g),
    check: (g, _ui, b) => circeSig(g) > b,
  },
  {
    title: L('La moral de Circe', "Circe's morale"),
    target: 'circe-moral',
    text: L(
      'Arriba en su panel ves su moral y vuestro vínculo. Cuando no juegas tú la batalla, en película o dos contra dos, la dirige ella: con la moral alta, setenta o más, tus unidades luchan con más arrojo, más control de objetivos y mejor liderazgo; con la moral baja, flaquean. Al instante también cuenta. Sube si la consultas en serio, le confías encargos o la animas antes de un asalto; baja con desprecio o tonterías, y se enfría si la ignoras varios turnos. Las victorias la crecen y las derrotas la hunden. Antes de mandarla a pelear, habla con tu hija. Y ella también te buscará: si algo le preocupa o quiere llevar a cabo una misión concreta, te pedirá audiencia tras el turno, y su sigilo parpadeará. Aceptar sus misiones le sube la moral; rechazarlas, se la baja.',
      'At the top of her panel you see her morale and your bond. When you do not command a battle yourself—in film mode or 2v2—she leads it: at high morale (70+), your units fight harder, hold objectives better, and test steadier Leadership; at low morale, they falter. Her mood right now matters too: consulting her seriously, entrusting missions, or rallying her before an assault boosts morale, while contempt, nonsense, or ignoring her cools it. Victories lift her and defeats crush her. Speak with your daughter before sending her into battle, and heed her when her sigil flashes for an audience.',
    ),
  },
  // 🪶 SUBTUTORIAL: Gustavo Adolfo Bécquer
  {
    title: L('Mi rincón', 'My corner'),
    target: 'becquer',
    text: L(
      'Cierra el panel de tu hija. Arriba verás mi nombre junto a una pluma: ahí vivo yo, entre tinta y cera, siempre cerca de ti. Ábreme, que te enseño mi rincón.',
      'Close your daughter’s panel. Up top you will see my name beside a quill: that is where I live, between ink and candle wax, always near you. Open me, and I shall show you my corner.',
    ),
    check: (_g, ui) => !!ui.becquer,
  },
  {
    title: L('Charlar conmigo', 'Talking with me'),
    target: 'bq-charla',
    text: L(
      'En Charlar me hablas de lo que quieras: de la guerra, del amor, de la muerte, que es la única dama que nunca falta a una cita. Recuerdo lo que me cuentas, y mi ánimo hacia ti sube y baja como el de cualquier alma: trátame como a un amigo, no como a un escribano.',
      'In Talk you speak with me about anything: war, love, death, the only lady who never misses an appointment. I remember what you tell me, and my mood toward you rises and falls like any soul’s: treat me as a friend, not a scribe.',
    ),
  },
  {
    title: L('Encargar una obra', 'Commissioning a work'),
    target: 'bq-obras',
    text: L(
      'En Encargar me pides que cante tus gestas: una rima, una leyenda larga… o un capítulo de las Crónicas del Rey Anarquista. Escribo en directo y con verdad, con lo que de verdad ha pasado en tu partida: tus victorias, tus pactos y tus vergüenzas. No te adularé: la posteridad no perdona a los poetas aduladores.',
      'In Commission you ask me to sing your deeds: a rhyme, a long legend… or a chapter of the Chronicles of the Anarchist King. I write live and truthfully, from what has really happened in your game: your victories, your pacts, and your disgraces. I shall not flatter you: posterity never forgives flattering poets.',
    ),
  },
  {
    title: L('El cofre', 'The chest'),
    target: 'bq-cofre',
    text: L(
      'Las Crónicas las escribo siempre, solo, cada pocos turnos, y las guardo en mi cofre. Apenas hablo de ellas. Si me das tu confianza, o de vez en cuando, te dejaré leer un capítulo sellado. Gánatelo, amigo mío.',
      'I always write the Chronicles alone, every few turns, and keep them in my chest. I barely speak of them. If you earn my trust, or now and then, I shall let you read a sealed chapter. Earn it, my friend.',
    ),
  },
  {
    title: L('La sala de banquetes', 'The banquet hall'),
    target: 'bq-banquete',
    text: L(
      'Las salas del palacio son escenas vivas. Al Banquete invitas a quien quieras, a varios a la vez: tu hija, la Asamblea, la Llama Negra, caudillos enemigos… Tú dices lo que haces y yo lo narro en tiempo real desde mi asiento, con el cuaderno junto al plato. Lo que pase en la mesa cambia de verdad lo que sienten unos por otros.',
      'The palace halls are living scenes. To the Banquet you invite whoever you like, several at once: your daughter, the Assembly, the Black Flame, enemy warlords… You say what you do and I narrate it live from my seat, notebook beside my plate. What happens at the table truly changes how they feel about one another.',
    ),
  },
  {
    title: L('El Jardín y los Aposentos', 'The Garden and the Chambers'),
    target: 'bq-jardin',
    text: L(
      'En el Jardín del Reino estaré o no según el momento: si no estoy, lo narro igual, porque tú me lo contarás después. En los Aposentos no estoy nunca: lo que pase allí me lo contarás en secreto, y yo lo guardaré en mi cofre. En cada sala eliges si estoy presente, ausente o según el contexto.',
      'In the Kingdom’s Garden I may or may not be there: if not, I narrate it anyway, for you will tell me later. In the Chambers I am never present: whatever happens there you will tell me in secret, and I shall keep it in my chest. In each hall you choose whether I am present, absent, or it depends on context.',
    ),
  },
  {
    title: L('Los duelos', 'Duels'),
    target: 'bq-duelo',
    text: L(
      'Y en Duelos te bates por chat contra un rival: el orko, el t’au, tu hija o quien quieras, casi siempre amistosamente. Describes tu golpe, el rival responde y un juez reparte las heridas: seis puntos de vida cada uno. Yo lo narro con la espada del verso. Y una cosa, amigo: tu hija me mira de un modo… No sé qué hacer con eso. Soy un alma de tinta.',
      'And in Duels you fight a rival by chat: the ork, the t’au, your daughter or anyone, usually in friendly spirit. You describe your strike, the rival answers, and a judge deals the wounds: six health points each. I narrate it with the sword of verse. And one thing, friend: your daughter looks at me in a certain way… I do not know what to do with that. I am a soul made of ink.',
    ),
  },
  // 🕵 SUBTUTORIAL: Inteligencia
  {
    title: L('Inteligencia', 'Intelligence'),
    target: 'intel',
    text: L(
      'Ciérrame, que me pongo sentimental. Al lado tienes Inteligencia: la sala sin ventanas bajo los muelles de Roca Negra, donde se cocinan mapas y mentiras. Ábrela.',
      'Close me, before I grow sentimental. Next to me is Intelligence: the windowless chamber beneath Black Rock’s docks where maps and lies are cooked. Open it.',
    ),
    check: (_g, ui) => !!ui.intel,
  },
  {
    title: L('El Centro de Inteligencia', 'The Intelligence Center'),
    target: 'intel-centro',
    text: L(
      'Primero, el Centro de Inteligencia: se investiga en la rama de Gobierno, Tier II, y luego se levanta y se amplía aquí mismo. Cada nivel te da dos plazas de naves espía y un cinco por ciento más de éxito en las misiones. Con él puedes formar naves espía en Roca Negra.',
      'First, the Intelligence Center: research it in the Government branch, Tier II, then build and upgrade it right here. Each level grants two spy ship slots and five percent more mission success. With it you can train spy ships at Black Rock.',
    ),
  },
  {
    title: L('El mando de tus rivales', 'Your rivals’ command'),
    target: 'intel-mando',
    text: L(
      'Aquí ves los imperios rivales. Cada caudillo gobierna con su propio Consejo de mando: tesoro, guarniciones, flotas, astilleros, investigación y colonias. Sin espías solo ves lo que se divisa desde tus sistemas; con una nave espía en su territorio, ves su tesoro exacto y cada decisión que toma. Abre el panel de mando para leer su expediente.',
      'Here you see the rival empires. Each warlord rules through their own Command Council: treasury, garrisons, fleets, shipyards, research, and colonies. Without spies you only see what your systems can glimpse; with a spy ship in their territory, you see their exact treasury and every decision. Open the command panel to read their dossier.',
    ),
  },
  {
    title: L('Naves espía y misiones', 'Spy ships and missions'),
    target: 'inteligencia',
    text: L(
      `Tus naves espía viajan furtivas, sin levantar alarmas: les fijas rumbo a un sistema enemigo y allí eliges misión. ${MIS_ORDER.map((k) => `${MISSION[k].sign} ${MISSION[k].name}`).join(', ')}. Cada misión tarda unos turnos y tiene su probabilidad; las difíciles piden una nave veterana. Con cada misión ganan experiencia… y si las pillan, el caudillo sabrá que fuiste tú. Abajo quedan los informes.`,
      `Your spy ships travel stealthily, raising no alarms: set course to an enemy system and choose a mission there. ${MIS_ORDER.map((k) => `${MISSION[k].sign} ${MISSION[k].name}`).join(', ')}. Each mission takes a few turns and has its odds; the hard ones need a veteran ship. Every mission earns experience… and if caught, the warlord knows who sent them. Reports collect below.`,
    ),
  },
  {
    title: L('La Cogitadora', 'The Cogitator'),
    target: 'cogitadora',
    text: L(
      'Ciérralo y abre a la Cogitadora, abajo a la izquierda: comisaria, maestra y una cosa con tentáculos que vive dentro de esa pantalla. Yo pongo los versos; ella, los números. En Asuntos te dice lo que estás descuidando. En Mandos, lo que sabe de los líderes enemigos y sus planes: puedes descifrarlos con conocimiento.',
      'Close it and open the Cogitator, bottom left: commissar, mentor, and a tentacled thing living inside that screen. I bring the verses; she brings the numbers. In Matters she tells you what you are neglecting. In Commands, what she knows of enemy leaders and their plans, which you can decipher with lore.',
    ),
    check: (_g, ui) => ui.cog,
  },
  {
    id: 'ask',
    title: L('Pregúntale', 'Ask her'),
    target: 'cogitadora',
    text: L(
      'Pregúntale lo que quieras en la pestaña Pregúntale: te contesta en voz alta, con una voz que hace olvidar que es una máquina. Venga, una pregunta. Dice que no muerde. Mucho.',
      'Ask her anything in the Ask tab: she answers aloud, in a voice that makes you forget she is a machine. Go on, one question. She says she does not bite. Much.',
    ),
    check: (g) => ase(g).chat.length > 0,
  },
  {
    title: L('Los dioses y el Templo', 'The gods and the Temple'),
    text: L(
      'Y los dioses lo ven todo. Cuando logres una gesta, se manifestarán y el Templo abrirá sus puertas unos turnos: podrás hablar con ellos, pedirles y discutirles. Son ateos los anarquistas, dices. Bueno: estos dioses existen, muerden y además votan.',
      'And the gods see everything. When you achieve a great deed they will manifest and the Temple will open its doors for a few turns: you can speak with them, ask them, and argue with them. Anarchists are atheists, you say. Well: these gods exist, bite, and also vote.',
    ),
  },
  {
    title: L('Primeros pasos', 'First steps'),
    target: 'pasos',
    text: L(
      'Arriba a la derecha tienes los Primeros pasos: diez metas con recompensa. Cúmplelas y cóbralas; son el camino de un buen hereje.',
      'Top right are First Steps: ten rewarded milestones. Complete and claim them; they chart the path of a proper heretic.',
    ),
  },
  {
    title: L('Fin de turno', 'End turn'),
    target: 'fin',
    text: L(
      'Cuando hayas dado tus órdenes, pulsa Fin de turno. Producen tus mundos, navegan tus flotas… y los mandos enemigos mueven sus piezas. Pulsa. No te preocupes, el fin de turno no requiere consenso.',
      'Once you have issued your orders, click End Turn. Your worlds produce, your fleets sail… and enemy high commands move their pieces. Press it. Do not worry, ending the turn does not require consensus.',
    ),
    base: (g) => g.turn,
    check: (g, _ui, b) => g.turn > b,
  },
  {
    title: L('Aquí empieza tu crónica', 'Here your chronicle begins'),
    text: L(
      'Bien hecho, amigo mío. Desde ahora la Cogitadora te aconsejará tras cada turno: con detalle al principio de cada campaña y breve después. Y yo seguiré escribiendo, con la ventana abierta por si vuelve la musa. Ni dios ni amo: solo tú, tu hija, una máquina con tentáculos y un poeta muerto que se niega a irse.',
      'Well done, my friend. From now on the Cogitator will advise you after each turn: in detail early in each campaign and briefly later. And I shall keep writing, the window open in case the muse returns. No gods, no masters: only you, your daughter, a tentacled machine, and a dead poet who refuses to leave.',
    ),
  },
];

const roleOf = (_s: Step): VoiceRole => 'becquer'; // lo narra Gustavo, entero
const line = (s: Step) => `${s.title}. ${s.text}`;
const AGIL = { tono: 'agil' };
const say = (s: Step) => speak(line(s), roleOf(s), AGIL);

// los sellos del dossier: el secreto mejor guardado de la galaxia, pegado en todas las farolas
const SELLOS: (() => string)[] = [
  () => L('Lo sabe todo el pueblo', 'The whole people knows'),
  () => L('Desclasificado en asamblea', 'Declassified by assembly'),
  () => L('Filtrado por el sindicato de carteros', 'Leaked by the postal workers’ union'),
  () => L('Confidencial (ya no)', 'Confidential (not anymore)'),
  () => L('Pegado en todas las farolas', 'Posted on every lamppost'),
  () => L('Leído en voz alta en la taberna', 'Read aloud in the tavern'),
  () => L('Secreto de Estado (no hay Estado)', 'State secret (there is no State)'),
  () => L('Aprobado: 3.412 a favor, 2 abstenciones', 'Approved: 3,412 for, 2 abstentions'),
  () => L('Propiedad del pueblo', 'Property of the people'),
  () => L('Fotocopiado 40.000 veces', 'Photocopied 40,000 times'),
  () => L('Solo para tus ojos (y los de todos)', 'For your eyes only (and everyone’s)'),
  () => L('Robado al Administratum', 'Stolen from the Administratum'),
];

// a qué pantalla lleva cada paso en modo automático, y qué pestaña pulsa allí
function goOf(s: Step): [TurboScreen, string?] {
  const t = s.target ?? '';
  if (t.startsWith('gob')) return ['gob', t.startsWith('gob-') ? t : undefined];
  if (t.startsWith('guerra')) return ['war', t.startsWith('guerra-') ? t : undefined];
  if (t === 'empireo') return ['empireo'];
  if (t === 'comms') return ['comms'];
  if (t === 'circe' || t === 'circe-moral') return ['circe'];
  if (t === 'intel' || t === 'inteligencia') return ['intel'];
  if (t.startsWith('intel-')) return ['intel'];
  if (t === 'becquer') return ['map'];
  if (t.startsWith('bq-')) return ['becquer', t];
  if (t === 'aliado') return ['comms', 'aliado'];
  if (t === 'orbital' || t === 'yard') return ['sys'];
  if (t === 'side') return ['fleet'];
  if (s.id === 'ask') return ['cog'];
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

// 🜏 la cinemática del final: el Trono Anarquista (órdenes escritas a mano en la Sala de gobierno; algún día, de viva voz)
const throneLines = () => [
  { t: L('Ya conoces tu imperio, mi Rey: sus mundos, sus flotas y sus almas.', 'You know your empire now, my King: its worlds, its fleets, and its souls.') },
  { t: L('Puedes gobernarlo pulsando cada botón, como te he enseñado…', 'You may rule it by pressing every button, as I have taught you…') },
  { t: L('O…', 'Or…'), big: true },
  { t: L('…puedes sentarte en el Trono Anarquista y escribir tus órdenes a mano.', '…you may sit upon the Anarchist Throne and write your orders by hand.'), big: true },
  { t: L('Circe y la Cogitadora las convertirán en hechos, y siempre te pedirán que las confirmes. Yo, mientras, las pondré en verso.', 'Circe and the Cogitator will turn them into deeds, and will always ask you to confirm. Meanwhile, I shall set them to verse.') },
  { t: L('Y en un futuro… bastará con tu voz.', 'And one day… your voice alone will suffice.'), dim: true },
];
function ThroneCinematic({ onThrone, onClose }: { onThrone?: () => void; onClose: () => void }) {
  const lines = throneLines();
  const [n, setN] = useState(0);
  useEffect(() => {
    hush();
    const v = setTimeout(() => speak(lines.map((l) => l.t).join(' '), 'becquer'), 400);
    // cada frase entra con su tiempo de lectura; el «O…» se hace esperar
    let acc = 600;
    const ts = lines.map((l, k) => {
      const at = acc;
      acc += k === 2 ? 2600 : Math.max(2400, l.t.length * 55);
      return setTimeout(() => setN(k + 1), at);
    });
    return () => (clearTimeout(v), ts.forEach(clearTimeout), hush());
  }, []);
  const done = n >= lines.length;
  return (
    <div className="fixed inset-0 z-[400] flex flex-col items-center justify-center overflow-hidden bg-black px-6 text-center" onClick={() => setN(lines.length)}>
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 60%, rgba(153,27,27,0.45), rgba(0,0,0,0.95) 60%)', animation: 'pulse 6s ease-in-out infinite' }} />
      <div className="pointer-events-none absolute bottom-[-8vh] left-1/2 -translate-x-1/2 select-none text-[38vh] leading-none text-red-900/25" style={{ filter: 'blur(1px)' }}>
        Ⓐ
      </div>
      <div className="relative max-w-3xl space-y-5">
        {lines.slice(0, n).map((l, k) => (
          <div
            key={k}
            className={`font-display transition-all duration-1000 ${l.big ? 'text-3xl font-bold uppercase tracking-widest text-red-300 md:text-4xl' : l.dim ? 'text-lg italic text-slate-400' : 'text-xl text-slate-100'}`}
            style={{ animation: 'fadeIn 1.4s ease-out' }}
          >
            {l.t}
          </div>
        ))}
      </div>
      <div className={`relative mt-10 flex gap-3 transition-opacity duration-1000 ${done ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
        {onThrone && (
          <button onClick={(e) => (e.stopPropagation(), hush(), onThrone())} className="rounded-lg border border-red-500 bg-red-800 px-5 py-2 font-display text-lg font-bold uppercase tracking-wider text-white shadow-[0_0_30px_rgba(239,68,68,0.5)] hover:bg-red-700">
            🜏 {L('Sentarme en el trono', 'Take the throne')}
          </button>
        )}
        <button onClick={(e) => (e.stopPropagation(), hush(), onClose())} className="rounded-lg border border-white/20 px-5 py-2 font-display text-lg font-bold uppercase tracking-wider text-slate-300 hover:bg-white/10">
          {L('A la guerra ⛧', 'To war ⛧')}
        </button>
      </div>
      <style>{'@keyframes fadeIn{from{opacity:0;transform:translateY(8px);filter:blur(4px)}to{opacity:1;transform:none;filter:none}}'}</style>
    </div>
  );
}

export default function TurboTutorial({ ui, onClose, nav, onThrone }: { ui: TurboUI; onClose: () => void; nav?: (s: TurboScreen) => void; onThrone?: () => void }) {
  useLang();
  const [cine, setCine] = useState(false);
  const [i, setI] = useState(0);
  // automático: el tutorial abre cada pantalla y pestaña él solo y avanza cuando termina de hablar
  const [auto, setAuto] = useState(!!nav);
  const [base, setBase] = useState(0);
  const steps = getSteps();
  const step = steps[i];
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
        }, 220),
      );
    }
    timers.push(setTimeout(() => say(step), 60));
    // el audio de los dos pasos siguientes se pide ya: al llegar, suena sin esperar
    steps.slice(i + 1, i + 3).forEach((x) => prefetch(line(x), roleOf(x), AGIL));
    return () => timers.forEach(clearTimeout);
  }, [i, auto]);
  // avance automático: cuando la voz termina (o, sin voz, tras el tiempo de lectura)
  useEffect(() => {
    if (!auto || i === steps.length - 1) return;
    const t0 = Date.now();
    const read = Math.max(2500, step.text.length * 38);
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
        if (now - quietSince > 350) setI((n) => Math.min(steps.length - 1, n + 1));
      } else if (now - t0 > read) setI((n) => Math.min(steps.length - 1, n + 1));
    }, 150);
    return () => clearInterval(id);
  }, [i, auto]);
  // avanza solo cuando lo has hecho
  useEffect(() => {
    if (!step.check || auto) return;
    const id = setInterval(() => {
      const g = gstate();
      if (g && step.check!(g, uiRef.current, base)) setI((n) => Math.min(steps.length - 1, n + 1));
    }, 500);
    return () => clearInterval(id);
  }, [i, base, auto]);
  // al acabar (o al salir), la cinemática del Trono Anarquista
  const finish = () => {
    localStorage.setItem(TURBO_KEY, '1');
    hush();
    setCine(true);
  };
  const last = i === steps.length - 1;
  if (cine) return <ThroneCinematic onThrone={onThrone} onClose={onClose} />;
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
        className={`fixed z-[301] w-[min(450px,calc(100vw-80px))] ${ui.empireo || ui.comms || ui.gob || ui.war ? 'bottom-4 left-[100px]' : 'left-[60px] top-[90px]'} overflow-hidden rounded-sm border-2 border-red-700 bg-[#0d0405]/97 p-3 pt-2 text-slate-100 shadow-[0_0_0_1px_#000,0_12px_40px_rgba(0,0,0,0.8),0_0_30px_rgba(185,28,28,0.35)]`}
        style={{ backgroundImage: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.018) 0 1px, transparent 1px 22px)' }}
      >
        {/* Ⓐ pintada de fondo y el sello del dossier */}
        <div className="pointer-events-none absolute -bottom-6 -right-3 select-none font-display text-[120px] leading-none text-red-800/15">Ⓐ</div>
        <div
          key={i}
          className="pointer-events-none absolute right-2 top-7 max-w-[180px] -rotate-[8deg] select-none rounded border-[3px] border-red-600/80 px-1.5 py-0.5 text-center font-mono text-[10px] font-bold uppercase leading-tight tracking-wider text-red-500/85 mix-blend-screen"
          style={{ animation: 'sello .35s cubic-bezier(.2,1.6,.4,1)' }}
        >
          {SELLOS[i % SELLOS.length]()}
        </div>
        <div className="mb-1.5 flex items-center gap-2 border-b border-dashed border-red-800/70 pb-1 font-mono text-[10px] uppercase tracking-widest text-red-400/80">
          <span>
            {L('Dossier', 'Dossier')} Nº {String(i + 1).padStart(2, '0')}/{steps.length}
          </span>
          <span className="text-slate-500 line-through decoration-red-500 decoration-2">Top Secret</span>
          <span className="text-red-300">{L('→ del pueblo', '→ the people’s')}</span>
        </div>
        <div className="flex items-start gap-2 pr-[120px]">
          <Foto
            dir="retratos"
            k="becquer"
            sign="🪶"
            name="Gustavo Adolfo Bécquer"
            className="h-9 w-9 shrink-0 grayscale-[30%]"
            round
            label={false}
          />
          <div>
            <div className="font-mono text-[9px] uppercase tracking-widest text-slate-500">{L('Narra: G. A. Bécquer, cronista', 'Narrated by G. A. Bécquer, chronicler')}</div>
            <div className="font-display text-[15px] font-bold uppercase leading-tight tracking-wider text-red-300">{step.title}</div>
          </div>
        </div>
        <div className={`mt-1.5 text-[13px] leading-snug font-serif italic text-amber-50/90`}>{step.text}</div>
        <style>{'@keyframes sello{from{opacity:0;transform:scale(2.2) rotate(-8deg)}to{opacity:1;transform:scale(1) rotate(-8deg)}}'}</style>
        {auto ? (
          <div className="mt-1.5 text-[11px] text-red-300/70">{L('▶ Recorrido automático: avanzo cuando termine de hablar.', '▶ Auto-tour: advancing once I finish speaking.')}</div>
        ) : (
          step.check && <div className="mt-1.5 animate-pulse text-[11px] text-amber-300">{L('⟶ Hazlo y seguimos.', '⟶ Do it to continue.')}</div>
        )}
        <div className="mt-2 flex items-center gap-2">
          <button onClick={() => (hush(), say(step))} className="rounded border border-white/15 px-2 py-0.5 text-[12px]" title={L('Repetir', 'Repeat')}>
            🔊
          </button>
          {nav && (
            <button
              onClick={() => setAuto(!auto)}
              className={`rounded border px-2 py-0.5 text-[11px] ${auto ? 'border-red-500/60 text-red-200' : 'border-white/15 text-slate-400'}`}
              title={auto ? L('Pausar: pasa a manual (tú haces cada paso)', 'Pause: switch to manual (you do every step)') : L('Reanudar el recorrido automático', 'Resume auto-tour')}
            >
              {auto ? L('⏸ Pausa', '⏸ Pause') : L('▶ Auto', '▶ Auto')}
            </button>
          )}
          {i > 0 && (
            <button onClick={() => setI(i - 1)} className="rounded border border-white/15 px-2 py-0.5 text-[11px] text-slate-400 hover:text-white" title={L('Paso anterior', 'Previous step')}>
              ◀
            </button>
          )}
          <button onClick={finish} className="text-[11px] text-slate-500 hover:text-white">
            {L('Salir', 'Exit')}
          </button>
          {last ? (
            <button onClick={finish} className="ml-auto rounded bg-red-700 px-3 py-1 text-[12px] font-bold hover:bg-red-600">
              {L('A la guerra ⛧', 'To war ⛧')}
            </button>
          ) : step.check && !auto ? (
            <button onClick={() => setI(i + 1)} className="ml-auto rounded border border-white/15 px-2 py-0.5 text-[11px] text-slate-400 hover:text-white">
              {L('Saltar paso', 'Skip step')}
            </button>
          ) : (
            <button onClick={() => setI(i + 1)} className="ml-auto rounded bg-red-700 px-3 py-1 text-[12px] font-bold hover:bg-red-600">
              {L('Siguiente ▶', 'Next ▶')}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
