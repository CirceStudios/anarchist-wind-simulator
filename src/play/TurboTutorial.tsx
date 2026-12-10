// ⛧ EL TURBOTUTORIAL DEMONÍACO: la Cogitadora Maldita te enseña la Gran Cruzada haciéndolo de verdad. Cada paso
// resalta dónde actuar, lo narra con su voz (Polly) y avanza solo cuando lo has hecho. Escrito a mano (sin IA):
// al terminarlo, la Cogitadora pasa a aconsejar en modo breve.
import { useEffect, useRef, useState } from 'react';
import { L, useLang } from '../i18n';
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
    title: L('Despierta, mi Rey', 'Awaken, my King'),
    text: L(
      'Soy la Cogitadora Maldita: comisaria, maestra y la cosa con tentáculos que vive dentro de esta tele. Vas a aprender la Gran Cruzada a mi manera: haciéndolo. Yo te digo qué tocar, tú lo tocas, y si te equivocas… bueno, nadie sale vivo del Empíreo de todos modos.',
      'I am the Cursed Cogitator: commissar, mentor, and the tentacled thing living inside this screen. You will learn the Great Crusade my way: by doing. I tell you what to click, you click it, and if you mess up… well, nobody gets out of the Empyrean alive anyway.',
    ),
  },
  {
    title: L('La galaxia', 'The galaxy'),
    target: 'map',
    text: L(
      'Esto es tu galaxia. Arrastra para moverte y usa la rueda para acercarte. Los sistemas nacen sobre los brazos de estrellas, y la galaxia está partida en sectores: entre un sector y otro solo hay uno o dos pasos, marcados con un rombo dorado. Quien controla los pasos, controla la guerra.',
      'This is your galaxy. Drag to pan and scroll to zoom. Star systems form along spiral arms, and the galaxy is split into sectors: only one or two choke passes link adjacent sectors, marked with a golden diamond. Whoever holds the passes controls the war.',
    ),
  },
  {
    title: L('La barra perpetua', 'The perpetual bar'),
    target: 'recursos',
    text: L(
      'Arriba, siempre a la vista, tienes tus recursos: agua, alimentos, bienes de consumo, metales, oro, diamantes, adamantium y esencia de la disformidad. El número pequeño es lo que entra o sale cada turno: si está en rojo, algo se muere de hambre. El oro ya descuenta lo que pagas en sueldos y mantenimiento. El oro es tesoro común, pero lo demás es el almacén de Roca Negra: cada sector guarda lo suyo y solo construye con lo que tiene allí. Los convoyes llevan y traen solos lo que sobra y lo que falta, las colonias nuevas llegan con provisiones para unos ocho turnos y los silos amplían lo que cabe. Para minar un sistema sin mundo habitable, levanta un puesto de avanzada con la nave de construcción. Y a la derecha, tu mano de obra libre, la corona del Respeto al Rey y la Amenaza.',
      'Across the top, always visible, are your resources: water, food, consumer goods, metals, gold, diamonds, adamantium, and warp essence. The small number is net change per turn: if it is red, something is starving. Gold already deducts wages and upkeep. Gold is a shared treasury, while other resources sit in Black Rock storage: each sector holds its own stockpile and builds only with what it has locally. Convoys automatically haul surpluses and shortages, new colonies arrive with roughly eight turns of supplies, and silos expand storage capacity. To mine a system with no habitable world, raise an outpost with a construction ship. On the right: free labor, the King’s Respect crown, and Threat.',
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
      'Este es el mapa orbital. Pulsa un planeta o el asteroide: verás sus huecos de construcción, tres en un mundo inhóspito (solo minas, extracción e investigación, hasta que lo terraformes), dos en un cinturón de asteroides y hasta veinte en un mundo grande y habitable. Pulsa un hueco vacío con el más y elige qué levantar: minas, granjas, plantas de procesado, carreteras, centros de investigación, altares, coliseos… En tu capital ya tienes un centro de investigación de base. Los mundos habitados con colonia construyen con su propia infraestructura. Los mundos inhóspitos y los asteroides no se pueden colonizar: allí solo van estaciones mineras, prospección y logística, y un centro de investigación disforme si hay una anomalía detectada. Todo eso lo levanta una nave de construcción en órbita, como el Martillo del Pueblo, que está aparcada aquí.',
      'This is the orbital map. Click a planet or the asteroid to see its building slots—three on a barren world (only mines, extraction, and research until terraformed), two on an asteroid belt, and up to twenty on a large habitable world. Click an empty plus slot and pick what to build: mines, farms, processing plants, roads, research centers, altars, arenas… Your capital already has a base research center. Colonized worlds build using their own infrastructure. Barren worlds and asteroids cannot be colonized: they only take mining, prospecting, and logistics stations—plus a warp research hub if an anomaly is detected. Construction ships in orbit build those, like the People’s Hammer parked right here.',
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
      'Elige una tecnología. Cada turno se llena con lo que generan tus laboratorios, tus colonias (una cada una) y tus naves científicas, y cada tecnología nueva cuesta un poco más. Si no hay ninguna en curso, el conocimiento se desperdicia en la reserva: te lo recordaré con mucho cariño y poca paciencia. El árbol es una rejilla: cinco ramas (Industria, Flota, Guerra, Gobierno y Empíreo) por tres tiers. Cada tecnología desbloquea algo que se ve en su tarjeta: edificios, defensas, módulos, acciones nuevas como el bombardeo orbital o el golpe de estado. El Tier II pide dos del Tier I de su rama; la Piedra Angular ⭐, dos del Tier II; y el Tier III, la Piedra Angular. Arriba te marco con una estrella la que te recomiendo, y puedes dejar hasta tres en cola. Todo lo que veas con un candado 🔒 en el juego se pulsa y te trae aquí, a su tecnología. Debajo están los proyectos de eficiencia: abaratan naves, mantenimiento y reclutas sin desbloquear nada. Una partida da para unas treinta de las cuarenta: elige qué ramas subir primero. Y en la Fragua, DeepSeek forja tecnologías nuevas que pasan por un validador; alguna abre un elemento bloqueado por otro camino.',
      'Pick a technology. Each turn it fills with lore from your labs, your colonies (one each), and your science ships, and every new tech costs a little more. If nothing is selected, lore goes to waste in reserve—I will remind you with great affection and zero patience. The tree is a grid: five branches (Industry, Fleet, War, Government, and Empyrean) across three tiers. Every tech unlocks something shown on its card: buildings, defenses, modules, new actions like orbital bombardment or a coup. Tier II needs two Tier I techs of its branch; the Keystone ⭐, two Tier II; and Tier III, the Keystone. I mark my recommendation with a star at the top, and you can queue up to three. Anything with a 🔒 padlock in the game can be clicked to bring you here, to its tech. Below are the efficiency projects: cheaper ships, upkeep, and recruits without unlocking anything. A game has room for about thirty of the forty: choose which branches to climb first. And in the Forge, DeepSeek invents technologies that pass a validator; some open a locked element by another route.',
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
    title: L('El Gobierno', 'Government'),
    target: 'gobierno',
    text: L(
      'Ahora abre el Gobierno, arriba. Aquí se decide quién manda, quién cobra… y quién sangra.',
      'Now open Government at the top. Here you decide who rules, who gets paid… and who bleeds.',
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
      'Abre Presupuesto. El oro paga sueldos, flotas y tropas cada turno. Sube una partida y esa rama produce más, pero cuesta más oro; bájala y ahorras, a costa de producir menos. Mira el oro de la barra: el número por turno ya descuenta el mantenimiento. Venga, cambia alguna partida.',
      'Open Budget. Gold pays wages, fleets, and troops each turn. Raise an allocation and that branch yields more, for higher gold cost; lower it to save gold at the cost of output. Check gold on the top bar: the per-turn number already nets upkeep. Go on, adjust a slider.',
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
      'Cada veinticinco turnos se reúne la Gran Asamblea. Los gobernadores hablan, votan… y los traidores se pasan al Imperio con su mundo. Llega con el respeto alto y las agendas cumplidas.',
      'Every twenty-five turns the Great Assembly convenes. Governors speak, vote… and traitors defect to the Imperium taking their worlds with them. Arrive with high Respect and fulfilled agendas.',
    ),
  },
  {
    title: L('La Guerra', 'War'),
    target: 'guerra',
    text: L(
      'Cierra el Gobierno y abre la Guerra. Es tu sala de mando: legiones, taller naval, guarniciones y fotos.',
      'Close Government and open War. That is your war room: legions, naval workshop, garrisons, and gallery.',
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
      'Llénala de unidades y recrútala en Roca Negra. Luego pulsa Embarcar Legión, elige un transporte en órbita y confirma el embarque; si no hay ninguno, te digo qué flota puede venir. En la ficha de esa flota tendrás Desembarcar, para dejarla de guarnición, o Asaltar, y sus unidades saltarán al tablero.',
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
      'Debajo, el Imperio, los t’au y los orkos. Cuando contactes con ellos, explorando uno de sus sistemas, sus líderes te llamarán. Cada partida tienen otro carácter: uno es paranoico, otro codicioso, otro traicionero. Recuerdan lo que les haces. Y conspiran.',
      'Below are the Imperium, the T’au, and the Orks. Once you contact them by exploring one of their systems, their leaders will hail you. Every campaign rolls fresh traits: one paranoid, one greedy, one treacherous. They remember what you do. And they scheme.',
    ),
  },
  {
    title: L('Cada palabra cuenta', 'Every word counts'),
    target: 'comms',
    text: L(
      'Puedes hablar con cualquier caudillo sin proponerle nada: escribe y pulsa Hablar. Te juzgan. Las palabras con sustancia mejoran su actitud; las trivialidades y la insistencia, más de tres veces por turno, la empeoran. Y cuanto más habláis, más hondo es el vínculo y más pesa cada frase, para bien o para mal. Lo mismo vale para tu aliada, para mí no, que soy inmune a tu encanto, y para los dioses del Templo: si sus palabras les parecen dignas, sube su favor; si les haces perder el tiempo, se enfadan. Y no solo les importan tus actos: cuéntales tu historia, de dónde vienes, qué te mueve; lo recordarán y te preguntarán por ello. Cada pocos turnos, si les apetece, los caudillos te abrirán el intercom por su cuenta: un aviso en el Comunicador te dirá quién te habla.',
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
  {
    title: L('Inteligencia', 'Intelligence'),
    target: 'intel',
    text: L(
      'Arriba tienes Inteligencia. Cuando investigues el Centro de Inteligencia, en la rama de Gobierno, podrás formar naves espía furtivas: viajan sin levantar alarmas, roban tecnología y fondos, leen los planes de los caudillos y sublevan sus mundos. Ganan experiencia con cada misión… y si las pillan, el caudillo sabrá que fuiste tú.',
      'Up top is Intelligence. Once you research the Intelligence Center in the Government branch, you can build stealth spy ships: they slip unseen past borders, steal tech and funds, read warlord plans, and incite rebellions. They gain experience each mission… and if caught, the warlord knows who sent them.',
    ),
  },
  {
    title: L('Yo', 'Me'),
    target: 'cogitadora',
    text: L(
      'Ciérralo y ábreme a mí, abajo a la izquierda. En Asuntos te digo lo que estás descuidando. En Mandos, lo que sé de los líderes enemigos y sus planes: puedes descifrarlos con conocimiento.',
      'Close it and open me, bottom left. In Matters I show what you are neglecting. In Commands, everything I know about enemy leaders and their plans—which you can decipher with lore.',
    ),
    check: (_g, ui) => ui.cog,
  },
  {
    id: 'ask',
    title: L('Pregúntame', 'Ask me'),
    target: 'cogitadora',
    text: L(
      'Pregúntame lo que quieras en la pestaña Pregúntale: te contesto en voz alta. Venga, una pregunta. No muerdo. Mucho.',
      'Ask me anything in the Ask tab: I answer aloud. Go on, ask a question. I do not bite. Much.',
    ),
    check: (g) => ase(g).chat.length > 0,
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
      'Cuando hayas dado tus órdenes, pulsa Fin de turno. Producen tus mundos, navegan tus flotas… y los mandos enemigos mueven sus piezas. Pulsa.',
      'Once you have issued your orders, click End Turn. Your worlds produce, your fleets sail… and enemy high commands move their pieces. Press it.',
    ),
    base: (g) => g.turn,
    check: (g, _ui, b) => g.turn > b,
  },
  {
    title: L('Ya eres mío', 'Now you are mine'),
    text: L(
      'Bien hecho, mi Rey. A partir de ahora te aconsejo tras cada turno: con detalle al principio de cada campaña y breve después, sin darte la lata. Si me necesitas, pregúntame. Y recuerda: no hay trono que posea a los vivos.',
      'Well done, my King. From now on I will advise you after each turn: in detail early in the campaign and briefly later so I do not nag. If you need me, ask. And remember: no throne owns the living.',
    ),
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

export default function TurboTutorial({ ui, onClose, nav }: { ui: TurboUI; onClose: () => void; nav?: (s: TurboScreen) => void }) {
  useLang();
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
        }, 450),
      );
    }
    timers.push(setTimeout(() => speak(`${step.title}. ${step.text}`, 'cogitador'), 300));
    return () => timers.forEach(clearTimeout);
  }, [i, auto]);
  // avance automático: cuando la voz termina (o, sin voz, tras el tiempo de lectura)
  useEffect(() => {
    if (!auto || i === steps.length - 1) return;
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
        if (now - quietSince > 1200) setI((n) => Math.min(steps.length - 1, n + 1));
      } else if (now - t0 > read) setI((n) => Math.min(steps.length - 1, n + 1));
    }, 300);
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
  const finish = () => {
    localStorage.setItem(TURBO_KEY, '1');
    onClose();
  };
  const last = i === steps.length - 1;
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
            ⛧ {i + 1}/{steps.length}
          </span>
          <span className="font-display text-[15px] font-bold uppercase tracking-wider text-red-300">{step.title}</span>
        </div>
        <div className="text-[13px] leading-snug">{step.text}</div>
        {auto ? (
          <div className="mt-1.5 text-[11px] text-red-300/70">{L('▶ Recorrido automático: avanzo cuando termine de hablar.', '▶ Auto-tour: advancing once I finish speaking.')}</div>
        ) : (
          step.check && <div className="mt-1.5 animate-pulse text-[11px] text-amber-300">{L('⟶ Hazlo y seguimos.', '⟶ Do it to continue.')}</div>
        )}
        <div className="mt-2 flex items-center gap-2">
          <button onClick={() => speak(`${step.title}. ${step.text}`, 'cogitador')} className="rounded border border-white/15 px-2 py-0.5 text-[12px]" title={L('Repetir', 'Repeat')}>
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
