// Configuración de la batalla: qué ejército rival, en qué mapa oficial y con qué equipo.
// Todo el motor de la partida libre lee de aquí el terreno, los objetivos y las unidades.
import { ANARCHIST_WIND_UNITS } from '../data/anarchistWindArmy';
import { SIEGE_BOARD, SIEGE_IDS, SIEGE_UNITS } from '../data/siegeLegion';
import type { Formato, Lista } from '../data/catalogo/listas';
import { ejercitoE, ejercitoP } from './listaBattle';
import { officialObjectives, officialTerrain } from '../data/officialMaps';
import { TRAINING_SCENARIOS } from '../data/scenarios';
import { DeploymentMapType, EnemyUnitInScenario, FriendlyUnitTemplate, ObjectiveMarker, TerrainZone, TrainingScenario } from '../types/warhammer';
import { BOARD_UNITS, BoardUnitInfo } from '../tutorial/scenes';
import { DEFAULT_MISSION, MissionConfig } from './missions';
import { L } from '../i18n';

export const MAPS: DeploymentMapType[] = ['Hammer and Anvil', 'Dawn of War', 'Search and Destroy', 'Crucible of Battle', 'Sweeping Engagement'];

export const SCENARIOS = TRAINING_SCENARIOS;

/** Equipo configurable del Lord Discordant. */
export const LOADOUT_OPTIONS: { group: string; label: string; options: { id: string; label: string; hint: string }[] }[] = [
  {
    group: 'ld_primary',
    get label() { return L('Lord Discordant · arma principal', 'Lord Discordant · primary weapon'); },
    options: [
      { id: 'ld_autocannon', label: 'Helstalker autocannon', get hint() { return L('48", 3 disparos F9 D3: dispara desde lejos', '48", 3 shots S9 D3: fires from afar'); } },
      { id: 'ld_baleflamer', label: 'Baleflamer', get hint() { return L('12", D6+3 impactos automáticos, ignora cobertura', '12", D6+3 auto-hits, Ignores Cover'); } },
    ],
  },
  {
    group: 'ld_secondary',
    get label() { return L('Lord Discordant · arma secundaria', 'Lord Discordant · secondary weapon'); },
    options: [
      { id: 'ld_injector', label: 'Techno-virus injector', get hint() { return L('cuerpo a cuerpo, Anti-Vehicle 2+: el cazatanques', 'melee, Anti-Vehicle 2+: the tank hunter'); } },
      { id: 'ld_magma_cutter', label: 'Magma cutter', get hint() { return L('6", F9 FP-4 D6, Melta 2', '6", S9 AP-4 D6, Melta 2'); } },
    ],
  },
];

export interface BattleConfig {
  scenario: number; // índice en SCENARIOS
  map: DeploymentMapType;
  loadout: Record<string, string>;
  deploy: boolean; // despliegue propio antes de empezar
  mission: MissionConfig;
  brain?: 'classic' | 'deepseek'; // quién manda en el ejército rival
  aiStyle?: 'aprendiz' | 'beligerante' | 'agresivo'; // carácter del comandante DeepSeek
  aiSecondaries?: boolean; // la IA juega sus secundarias (partidas guardadas antiguas: no, para no cambiar lo ya jugado)
  scouts?: boolean; // Mark of the Hound: Scouts 6" antes de la ronda 1 (partidas antiguas: no)
  rerolls?: boolean; // reglas de repetir completas: Despoilers, Warp-sighted Butcher, Veterans of the Long War en CaC (partidas antiguas: no)
  film?: boolean; // modo película: Circe (DeepSeek) dirige al Caos y el Cogitador (DeepSeek) al Imperio
  duo?: string[]; // 2 contra 2: estas unidades tuyas las dirige Circe (DeepSeek) y el resto tú
  allies?: { scenario: number; foes: string[] }; // una segunda facción enemiga en la misma batalla (p. ej. Varn y Brandt juntos)
  orders?: string; // Cruzada: el plan de la misión, que Circe recibe como órdenes si dirige ella (solo texto, no toca los dados)
  surrender?: boolean; // el rival (y en la película, cualquiera de las dos) puede rendirse si la partida está perdida
  secFill?: boolean; // secundarias tácticas: robar HASTA tener 2 (partidas antiguas: 2 nuevas cada turno)
  altDeploy?: boolean; // despliegue alterno, una unidad cada bando por turno (partidas antiguas: no)
  codex11?: boolean; // códice de 11ª: perfiles nuevos, Pacto Oscuro antes de atacar, Combat Doctrines y destacamentos del rival (partidas antiguas: no)
  modelRange?: boolean; // cada miniatura mide su alcance: las armas de las que no llegan no disparan (partidas antiguas: no)
  eFallback?: boolean; // el Cogitador no pierde disparos ni cargas si su blanco ya ha caído (partidas antiguas: se quedaba quieto)
  engage2?: boolean; // alcance de trabado de 11ª: 2" (partidas antiguas: 1")
  splitLeader?: boolean; // unidades con líder: cada miniatura pega por separado y sus reglas van con quien lleva el arma; reglas por tipo de ficha también en las listas
  coverLOS?: boolean; // toda cobertura tapa la visión salvo que una de las dos peanas esté en ella (partidas antiguas: solo las ruinas opacas)
  voxAgil?: boolean; // película: en el despliegue solo habla por el vox la última unidad de cada bando (partidas antiguas: todas)
  deployGap?: boolean; // despliegue: 1" libre entre unidades amigas (sin colarse unas entre otras); partidas antiguas: solo no pisarse
  smKit?: boolean; // el Cogitador lleva el equipo pesado de sus fichas (lanzagranadas, Cyclone, multi-melta, plasma, martillos)
  aiSurrender?: boolean; // DeepSeek decide si se rinde al empezar las rondas 4 y 5 (partidas antiguas: regla fija)
  freeForm?: boolean; // colocación libre de cada miniatura (coherencia de 11ª, nunca encima de un muro)
  chargeWrap?: boolean; // una carga con el camino recto tapado rodea al blanco hasta quedar trabada
  bigGuns?: boolean; // Big Guns Never Tire: vehículos y monstruos disparan trabados con −1 al impactar
  bloodAny?: boolean; // Possessed: el Unholy Bloodshed (Devastating Wounds, 1/partida) va con Lethal o con Sustained (partidas antiguas: solo Sustained)
  tsfFull?: boolean; // Terminator Storm Force completo: mejora (Champion / Reliquary) y Gunship Extraction (partidas antiguas: no)
  legionHits?: boolean; // Legionaries: repiten los 1 al impactar, todos si el blanco pisa objetivo (partidas antiguas: heridas)
  aiFull?: boolean; // DeepSeek decide también las cartas de misión, el combate, los pactos y el reparto de fuego por arma
  missionMarks?: boolean; // la Gamma de Marked for Death la elige quien roba la carta (partidas antiguas: la máquina)
  smStrats?: boolean; // el Cogitador usa las estratagemas de sus destacamentos y Armour of Contempt solo si alguno la da (partidas antiguas: no)
  stratCheck?: boolean; // DeepSeek revisa sus estratagemas al empezar cada fase (partidas antiguas: no, para no cambiar lo ya jugado)
  termBolters?: boolean; // los Terminators de Circe llevan 4 combi-bolters y el Reaper (partidas antiguas: 4 Combi-weapons y el Reaper)
  stickyCultists?: boolean; // un objetivo vacío solo sigue siendo tuyo si lo «pegaron» tus Cultists (partidas antiguas: cualquiera lo conservaba)
  heavyInRuins?: boolean; // 11ª: todas las unidades pueden atravesar ruinas y quedarse dentro (partidas guardadas antiguas: no)
  crusade?: string; // Cruzada: la batalla preparada en la campaña a la que pertenece
  army?: string[]; // Cruzada: solo estas unidades tuyas (las demás están caídas o en otra parte)
  listaP?: Lista; // creador de ejércitos: tu ejército (o el de Circe) sale de esta lista
  listaE?: Lista; // creador de ejércitos: el del Cogitador (solo contra Space Marines)
  formato?: Formato; // tamaño de la batalla elegido en la partida libre (1000 por defecto; 2000 y 3000 solo con listas)
  foes?: string[]; // Cruzada: solo estas unidades rivales (escoltas de convoy, guarniciones pequeñas)
  vets?: Record<string, string[]>; // tu legión: mejoras del árbol y secuelas de cada unidad (claves de vetFx)
  boons?: string[]; // Templo de la Herejía: bendiciones (k+ t+ n+ s+) y maldiciones (k- t- n- s-) de los dioses para el Caos
}

/** Bendición o maldición activa en esta batalla (k = Khorne, t = Tzeentch, n = Nurgle, s = Slaanesh). */
export const boon = (key: string) => !!battle().cfg.boons?.includes(key);

export const DEFAULT_CONFIG: BattleConfig = { scenario: 0, map: 'Hammer and Anvil', loadout: { ld_primary: 'ld_autocannon', ld_secondary: 'ld_injector' }, deploy: true, mission: DEFAULT_MISSION };

// ───────────── comandantes rivales ─────────────

export interface Commander {
  name: string;
  mark: string; // su regla de ejército para marcar una presa (Oath of Moment y equivalentes)
  markLine: string; // lo que dice por radio al marcar ({u} = tu unidad)
  defense: string; // estratagema defensiva: el FP del atacante empeora en 1
  lines: Record<string, string[]>;
}

const genericLines = (): Record<string, string[]> => ({
  start: [L('Que empiece la matanza.', 'Let the slaughter begin.')],
  furious: [L('¡Se acabó! ¡Todos a por ellos!', 'Enough! Everyone at them!')],
  ahead: [L('El campo es nuestro.', 'The field is ours.')],
  behind: [L('Esto no ha terminado.', 'This is not over yet.')],
  kill: [L('Uno menos.', 'One down.')],
  lost: [L('¡Pagaréis por esto!', 'You will pay for that!')],
  vehicle: [L('¡Hemos perdido nuestra máquina de guerra!', 'We have lost our war machine!')],
  leader: [L('¡Han matado a nuestro líder! ¡Venganza!', 'They killed our leader! Vengeance!')],
  obdurate: [L('¿Por qué no caen?', 'Why will they not fall?')],
  failCharge: [L('¡Se han quedado cortos!', 'They fell short!')],
  win: [L('Victoria.', 'Victory.')],
  lose: [L('Retirada...', 'Retreat...')],
});

const commanders = (): Record<string, Commander> => ({
  'Piratas del Vacío': {
    name: L('Capitana Brea Saltagarfios', 'Captain Brea Hookleap'),
    mark: L('Botín marcado', 'Marked Plunder'),
    markLine: L('¡Ese de ahí, {u}! ¡Doble ración al que me traiga su cabeza!', 'That one there, {u}! Double rations to whoever brings me their head!'),
    defense: L('¡A las escotillas!', 'Batten the hatches!'),
    lines: {
      start: [L('¡Abordaje! ¡Que no quede nadie para contarlo!', 'Board them! Leave nobody alive to tell the tale!'), L('Mirad qué bonitas armaduras… las venderemos a peso.', 'Look at that shiny armour… we will sell it by the pound.')],
      furious: [L('¡Todos a por ellos, ratas de sentina! ¡El que se esconda, por la esclusa!', 'All hands on them, bilge rats! Anyone hiding goes out the airlock!')],
      ahead: [L('¡Ja! Los grandes guerreros del Caos… resbalando en nuestra cubierta.', 'Hah! Mighty Chaos warriors… slipping on our deck.')],
      behind: [L('¡Aguantad, perros! ¡Nadie cobra si perdemos la nave!', 'Hold the line, dogs! Nobody gets paid if we lose the ship!')],
      kill: [L('¡Uno menos para repartir el botín!', 'One fewer to share the loot with!'), L('¡Al vacío con él!', 'Into the void with him!')],
      lost: [L('¡Han matado a Tuerto! ¡Bah, era feo!', 'They killed One-Eye! Bah, he was ugly anyway!'), L('¡Cerrad los mamparos!', 'Seal the bulkheads!')],
      vehicle: [L('¡Mi moto! ¡Esa moto era robada, pero era MÍA!', 'My bike! That bike was stolen, sure, but it was MINE!')],
      leader: [L('(Contramaestre) ¡La Capitana ha caído! ¡Sálvese quien pueda!', '(Bosun) The Captain is down! Every pirate for themselves!')],
      obdurate: [L('¿Por qué no se mueren? ¡Apuntad a las juntas de la armadura!', 'Why will they not die? Aim for the armour joints!')],
      failCharge: [L('¡Resbalé en el aceite! ¡Otra vez!', 'Slipped on oil! Go again!')],
      win: [L('¡La nave sigue siendo nuestra! ¡Desvalijad a los muertos!', 'The ship is still ours! Strip the dead!')],
      lose: [L('¡Me rindo! ¡No, espera… al vacío no!', 'I yield! No, wait… not out the airlock!')],
    },
  },
  'Space Marines': {
    name: L('Capitán Severus Varn', 'Captain Severus Varn'),
    mark: 'Oath of Moment',
    markLine: L('Hermanos, jurad ante el Emperador: {u} no verá otro amanecer.', 'Brothers, swear before the Emperor: {u} shall not see another dawn.'),
    defense: 'Armour of Contempt',
    lines: {
      start: [L('Herejes a la vista. Escuadras, mantened la línea: el Emperador observa.', 'Heretics sighted. Squads, hold the line: the Emperor watches.'), L('Vuestros dioses no os salvarán del bólter, traidores.', 'Your gods cannot save you from the bolter, traitors.')],
      furious: [L('¡Se acabó la paciencia! ¡Todas las escuadras, a la carga!', 'Patience is spent! All squads, charge!'), L('¡Ofensiva total, sin cuartel!', 'All-out offensive, give no quarter!')],
      ahead: [L('El marcador no miente, herejes. Rendíos y morid rápido.', 'The scoreboard does not lie, heretics. Surrender and die swiftly.')],
      behind: [L('Un Ultramarine no retrocede. Recuperad esos objetivos, ¡ya!', 'An Ultramarine does not retreat. Reclaim those objectives, now!')],
      kill: [L('Un hereje menos. Seguid así, hermanos.', 'One fewer heretic. Keep pressing, brothers.'), L('Eso por Calth, escoria.', 'That is for Calth, scum.'), L('¿Esa era vuestra élite? Patético.', 'That was your elite? Pathetic.')],
      lost: [L('¡Hermano caído! Lo vengaremos.', 'Brother down! We shall avenge him.'), L('Pagaréis por esto, traidores.', 'You will pay for this, traitors.')],
      vehicle: [L('¡Hemos perdido el blindado! ¡Malditas máquinas corruptas!', 'We lost the armour! Cursed corrupt machines!')],
      leader: [L('(Sargento) ¡El Capitán ha caído! ¡Sin cuartel para los traidores!', '(Sergeant) The Captain has fallen! No mercy for the traitors!')],
      obdurate: [L('¿Por qué no caen? ¡Concentrad el fuego!', 'Why will they not fall? Concentrate fire!'), L('Armadura bendecida por el Caos... asqueroso.', 'Chaos-blessed plate... disgusting.')],
      failCharge: [L('¡Carga fallida! ¡Mantened la posición!', 'Charge failed! Hold your ground!')],
      win: [L('El sector es nuestro. Quemad los restos.', 'The sector is ours. Burn the remains.')],
      lose: [L('Retirada... informad a Macragge. Esto no quedará así.', 'Fall back... inform Macragge. This is not over.')],
    },
  },
  'Space Marines (Dark Angels)': {
    name: L('Maestre Azkaron', 'Master Azkaron'),
    mark: 'Oath of Moment',
    markLine: L('Que el León sea testigo: {u} será juzgado hoy.', 'Let the Lion bear witness: {u} shall be judged today.'),
    defense: 'Armour of Contempt',
    lines: {
      start: [L('Los Caídos no escaparán de nuestro juicio.', 'The Fallen shall not escape our judgement.'), L('Deathwing, avanzad. Sin piedad.', 'Deathwing, advance. Show no mercy.')],
      furious: [L('¡Por el León! ¡Aplastadlos!', 'For the Lion! Crush them!')],
      ahead: [L('Arrodillaos y confesad, traidores.', 'Kneel and confess, traitors.')],
      behind: [L('La Deathwing no conoce la derrota. Reagrupaos.', 'The Deathwing knows no defeat. Regroup.')],
      kill: [L('Otro traidor ante el juicio del León.', 'Another traitor brought before the Lion’s judgement.'), L('Arrepentíos en el Warp.', 'Repent in the Warp.')],
      lost: [L('¡Un hermano de la Deathwing ha caído!', 'A brother of the Deathwing has fallen!')],
      vehicle: [L('¡El Dreadnought ha caído! ¡Su alma descansará!', 'The Dreadnought has fallen! May his soul find rest!')],
      leader: [L('(Hermano Sargento) ¡El Librarian ha muerto! ¡Juicio para todos ellos!', '(Brother Sergeant) The Librarian is dead! Bring judgement upon them all!')],
      obdurate: [L('Su armadura resiste... herejía.', 'Their armour endures... heresy.')],
      failCharge: [L('Mantened la formación. Paciencia.', 'Hold formation. Patience.')],
      win: [L('El juicio se ha cumplido.', 'Judgement has been delivered.')],
      lose: [L('Que la Torre del Ángel no sepa de esta vergüenza.', 'May the Tower of Angels never hear of this shame.')],
    },
  },
  Orks: {
    name: L('Kaudillo Grakkuz', 'Warboss Grakkuz'),
    mark: L('¡Ezoz zon loz máz grandez!', "Dose 'uns are da biggest!"),
    markLine: L('¡Chicoz! ¡Ezoz de ahí, {u}! ¡A por elloz!', 'Boyz! Get dose gitz over dere, {u}! Krump ’em!'),
    defense: L('¡Duroz komo rokaz!', "'Ard as rokz!"),
    lines: {
      start: [L('¡WAAAGH! ¡A por loz pinchoz!', 'WAAAGH! Get da spiky boyz!'), L('¡Ezoz chicoz brillantez van a zangrar!', 'Dose shiny gitz are gonna bleed!')],
      furious: [L('¡Me eztoy enfadando! ¡TODOZ A LA KARGA!', "Now I'm gettin' mad! EVERYBODY CHARGE!")],
      ahead: [L('¡Jajaja! ¡Ganamoz porke zomoz máz grandez!', "Har har har! We'z winnin' 'cause we'z da biggest!")],
      behind: [L('¡Máz chicoz! ¡Máz WAAAGH!', 'More boyz! More WAAAGH!')],
      kill: [L('¡Jajaja! ¡Ezo duele!', 'Har har! Dat hurtz!'), L('¡Otro pa la pila!', 'Anuvva one for da pile!')],
      lost: [L('¡Ezoz eran mis chicoz! ¡Grrr!', 'Dose were my boyz! Grrr!')],
      vehicle: [L('¡Mi Dread! ¡Lo había pintao de rojo y tó!', 'My Dread! I even painted it red an’ all!')],
      leader: [L('¡Han matao al Jefe! ¡Ahora el Jefe zoy yo! ¡WAAAGH!', 'Dey krumped da Boss! Now I’m da Boss! WAAAGH!')],
      obdurate: [L('¿Por ké no ze mueren? ¡Dizparad máz!', 'Why ain’t dey dyin’? Shoot more dakka!')],
      failCharge: [L('¡Piernaz cortaz! ¡Korred máz la próxima!', 'Short legz! Run faster next time!')],
      win: [L('¡WAAAGH! ¡Zomoz loz mejorez!', "WAAAGH! We'z da best!")],
      lose: [L('Bah... volveremoz con máz chicoz.', "Bah... we'll be back wiv more boyz.")],
    },
  },
  'Astra Militarum': {
    name: L('Coronel Ilse Brandt', 'Colonel Ilse Brandt'),
    mark: L('Fuego coordinado', 'Coordinated Fire'),
    markLine: L('Todas las baterías: coordenadas de {u}. Fuego a discreción.', 'All batteries: coordinates for {u}. Fire at will.'),
    defense: L('¡Cuerpo a tierra!', 'Take cover!'),
    lines: {
      start: [L('Cadia resiste. Artillería, fuego a discreción.', 'Cadia stands. Artillery, fire at will.'), L('Primera línea, preparada. Segunda línea, fuego.', 'First rank, ready. Second rank, fire.')],
      furious: [L('¡Todas las compañías, adelante! ¡Por Cadia!', 'All companies, forward! For Cadia!')],
      ahead: [L('La disciplina vence a la locura. Siempre.', 'Discipline defeats madness. Always.')],
      behind: [L('Mantened la línea, soldados. El Emperador protege.', 'Hold the line, troopers. The Emperor protects.')],
      kill: [L('Objetivo neutralizado. Siguiente.', 'Target neutralised. Next.'), L('Buen tiro, artilleros.', 'Good shot, gunners.')],
      lost: [L('¡Pelotón caído! ¡Cerrad filas!', 'Platoon down! Close ranks!')],
      vehicle: [L('¡Hemos perdido un tanque! ¡Que alguien me dé cobertura!', 'We lost a tank! Get me some cover fire!')],
      leader: [L('(Comisario) ¡El comandante ha caído! ¡Quien retroceda, será ejecutado!', '(Commissar) The Colonel is down! Anyone who retreats will be executed!')],
      obdurate: [L('¡Esas armaduras aguantan el láser! ¡Usad las armas pesadas!', 'Their armour is shrugging off lasguns! Bring up the heavy weapons!')],
      failCharge: [L('Repliegue. Dejad que trabajen los cañones.', 'Pull back. Let the big guns work.')],
      win: [L('Sector asegurado. Informad al Alto Mando.', 'Sector secured. Report to High Command.')],
      lose: [L('Retirada ordenada... Cadia no olvidará.', 'Orderly withdrawal... Cadia will remember.')],
    },
  },
  'Adeptus Custodes': {
    name: L('Escudo-Capitán Andraxis', 'Shield-Captain Andraxis'),
    mark: L('Juicio del Trono', 'Judgement of the Throne'),
    markLine: L('{u}. El Trono ha decidido tu destino.', '{u}. The Throne has decreed your fate.'),
    defense: L('Escudos del Trono', 'Shields of the Throne'),
    lines: {
      start: [L('Diez mil años de guardia. Hoy no será diferente.', 'Ten thousand years of vigil. Today shall be no different.'), L('El Trono no tolera vuestra existencia.', 'The Golden Throne does not suffer your existence.')],
      furious: [L('Basta de contención. Exterminadlos.', 'Enough restraint. Exterminate them.')],
      ahead: [L('Era inevitable.', 'It was inevitable.')],
      behind: [L('Interesante. Habéis aprendido algo en el Warp.', 'Interesting. You have learned a trick or two in the Warp.')],
      kill: [L('Un traidor menos ante el Trono.', 'One fewer traitor before the Throne.'), L('Patético.', 'Pathetic.')],
      lost: [L('Un Custodio ha caído. Eso es... inaceptable.', 'A Custodian has fallen. That is... unacceptable.')],
      vehicle: [L('El Venerable ha caído. Su nombre será recordado.', 'The Venerable has fallen. His name shall be remembered.')],
      leader: [L('(Custodio) ¡El Escudo-Capitán ha caído! ¡Por el Trono Dorado!', '(Custodian) The Shield-Captain has fallen! For the Golden Throne!')],
      obdurate: [L('Vuestra armadura no os salvará eternamente.', 'Your plate will not save you forever.')],
      failCharge: [L('Paciencia. El oro no tiene prisa.', 'Patience. Gold is never in haste.')],
      win: [L('El Trono permanece. Como siempre.', 'The Throne endures. As ever.')],
      lose: [L('Esto será anotado. Y vengado.', 'This will be recorded. And avenged.')],
    },
  },
  Tyranids: {
    name: L('La Mente Enjambre', 'The Hive Mind'),
    mark: L('Presa sináptica', 'Synaptic Prey'),
    markLine: L('...{u}... presa... consumir...', '...{u}... prey... consume...'),
    defense: L('Caparazón adaptativo', 'Adaptive Carapace'),
    lines: {
      start: [L('*un susurro en tu cabeza* ...hambre... biomasa...', '*a whisper in your skull* ...hunger... biomass...'), L('*la sombra en el Warp se espesa*', '*the Shadow in the Warp thickens*')],
      furious: [L('*CHILLIDO PSÍQUICO* ...CONSUMIR... TODO...', '*PSYCHIC SHRIEK* ...CONSUME... ALL...')],
      ahead: [L('...la presa se debilita...', '...the prey weakens...')],
      behind: [L('...adaptar... evolucionar...', '...adapt... evolve...')],
      kill: [L('...biomasa... absorbida...', '...biomass... absorbed...')],
      lost: [L('...organismo perdido... reemplazable...', '...organism lost... expendable...')],
      vehicle: [L('...bestia caída... la flota tiene más...', '...beast down... the hive fleet has more...')],
      leader: [L('*el enjambre se descontrola, sin sinapsis*', '*the swarm thrashes blindly, severed from Synapse*')],
      obdurate: [L('...caparazón duro... perforar...', '...hard shell... pierce...')],
      failCharge: [L('...distancia... insuficiente...', '...distance... insufficient...')],
      win: [L('...el mundo será devorado...', '...this world will be devoured...')],
      lose: [L('...retirada... la flota volverá...', '...withdrawal... the fleet will return...')],
    },
  },
  Necrons: {
    name: L('Señor Supremo Imotar', 'Overlord Imotar'),
    mark: L('Protocolo de exterminio', 'Protocol of Extermination'),
    markLine: L('Mis cripteks han analizado a {u}. Eliminad la anomalía.', 'My crypteks have analysed {u}. Purge the anomaly.'),
    defense: L('Protocolo de reanimación', 'Reanimation Protocol'),
    lines: {
      start: [L('¿Habéis despertado a mi dinastía para ESTO?', 'You awakened my dynasty for THIS?'), L('Sesenta millones de años de sueño interrumpidos por gusanos.', 'Sixty million years of slumber interrupted by vermin.')],
      furious: [L('¡Falanges, adelante! ¡Borrad esta ofensa!', 'Phalanxes, advance! Erase this insult!')],
      ahead: [L('Previsible. Los mortales siempre lo son.', 'Predictable. Mortals always are.')],
      behind: [L('Una molestia temporal. Mis guerreros se levantarán.', 'A temporary nuisance. My warriors shall rise again.')],
      kill: [L('Otro insecto aplastado.', 'Another insect crushed.'), L('Ni siquiera dignos de la colección.', 'Not even worthy of the gallery.')],
      lost: [L('Mis guerreros se reconstruirán. Vosotros no.', 'My warriors will rebuild. You will not.')],
      vehicle: [L('¡Mi constructo! ¡Tenía sesenta millones de años!', 'My construct! It was sixty million years old!')],
      leader: [L('(Lychguard) ¡El Señor ha caído! Protocolo de venganza activado.', '(Lychguard) The Overlord has fallen! Vengeance protocol engaged.')],
      obdurate: [L('Su armadura resiste... curioso.', 'Their armour endures... curious.')],
      failCharge: [L('Paciencia. Tenemos toda la eternidad.', 'Patience. We have all eternity.')],
      win: [L('La dinastía prevalece. Volved a dormir, mortales.', 'The dynasty endures. Return to dust, mortals.')],
      lose: [L('Protocolo de fase... activado. Volveremos.', 'Phase recall... engaged. We shall return.')],
    },
  },
  Aeldari: {
    name: L('Vidente Ilmarë', 'Farseer Ilmarë'),
    mark: L('Runa de condena', 'Rune of Doom'),
    markLine: L('He leído las runas: el hilo de {u} se corta hoy.', 'I have cast the runes: the thread of {u} is severed today.'),
    defense: 'Fortune',
    lines: {
      start: [L('He visto este momento en mil futuros. Todos terminan con vuestra caída.', 'I have seen this moment in a thousand futures. All end in your fall.'), L('Mon-keigh corrompidos... qué tristeza.', 'Corrupted mon-keigh... how pitiful.')],
      furious: [L('Los hilos del destino se rompen. ¡Atacad ya!', 'The skeins of fate fracture. Strike now!')],
      ahead: [L('Tal y como predijeron las runas.', 'Just as the runes foretold.')],
      behind: [L('Este futuro... no lo había visto.', 'This future... I had not foreseen.')],
      kill: [L('Otro alma para la Sedienta que no tendrá.', 'Another soul denied to She Who Thirsts.'), L('Un final rápido. Es más de lo que merecéis.', 'A swift end. More than you deserve.')],
      lost: [L('¡Un alma perdida! Recuperad su piedra espiritual.', 'A soul lost! Recover their spirit stone!')],
      vehicle: [L('¡El guerrero espectral ha caído!', 'The wraith construct has fallen!')],
      leader: [L('(Exarca) ¡La Vidente ha caído! ¡Ira de Khaine!', '(Exarch) The Farseer is slain! Wrath of Khaine!')],
      obdurate: [L('Su corrupción les protege... repugnante.', 'Their taint shields them... abhorrent.')],
      failCharge: [L('Retroceded. Hay otros caminos.', 'Withdraw. There are other paths.')],
      win: [L('El hilo se ha cerrado. Como estaba escrito.', 'The skein is closed. As it was written.')],
      lose: [L('El destino es caprichoso... nos retiramos a la Telaraña.', 'Fate is fickle... we retreat into the Webway.')],
    },
  },
  "T'au Empire": {
    name: L('Comandante Fuego Austral', 'Commander Southern Fire'),
    mark: L('Marcador de puntería', 'Markerlight Lock'),
    markLine: L('Marcadores sobre {u}. Todos los equipos, fuego de pulso.', 'Markerlights locked on {u}. All teams, pulse fire.'),
    defense: L('Escudos de interferencia', 'Disruption Field'),
    lines: {
      start: [L('Por el Bien Supremo. Calibrad los sistemas de puntería.', 'For the Greater Good. Calibrate targeting arrays.'), L('Mantened la distancia. Ellos vienen a morir.', 'Maintain distance. They are marching to their deaths.')],
      furious: [L("¡Protocolo Mont'ka! ¡Golpe definitivo!", "Mont'ka protocol! Killing blow!")],
      ahead: [L('La superioridad táctica es evidente.', 'Tactical superiority is self-evident.')],
      behind: [L('Recalculando... Kauyon. Paciencia.', 'Recalculating... Kauyon. Patience.')],
      kill: [L('Amenaza eliminada. Siguiente objetivo.', 'Threat neutralised. Next target.'), L('El Bien Supremo prevalece.', 'The Greater Good prevails.')],
      lost: [L('¡Hemos perdido un equipo! ¡Fuego de cobertura!', 'Team lost! Lay down covering fire!')],
      vehicle: [L('¡Battlesuit caída! ¡Sacad al piloto!', 'Battlesuit down! Extract the pilot!')],
      leader: [L("(Shas'vre) ¡El comandante ha caído! ¡Venganza por el Bien Supremo!", "(Shas'vre) The Commander has fallen! Vengeance for the Greater Good!")],
      obdurate: [L('¿Por qué no caen? ¡Concentrad el fuego de pulso!', 'Why are they still standing? Concentrate pulse fire!')],
      failCharge: [L('Bien. No queremos el cuerpo a cuerpo.', 'Good. We have no wish for close combat.')],
      win: [L('Por el Bien Supremo. Victoria lógica.', 'For the Greater Good. A logical victory.')],
      lose: [L('Retirada táctica. Analizaremos los datos.', 'Tactical withdrawal. We shall analyse the data.')],
    },
  },
  'Death Guard': {
    name: L('Señor de la Plaga Vorulgh', 'Lord of Virulence Vorulgh'),
    mark: L('Regalo del Abuelo', "Grandfather's Gift"),
    markLine: L('*tose* {u}... tú serás el primero en florecer.', '*coughs* {u}... you shall bloom first.'),
    defense: L('Hedor de plaga', 'Disgusting Stench'),
    lines: {
      start: [L('Hermanos del Caos... qué gracioso. El Abuelo os tiene un regalo.', 'Fellow Chaos kin... how amusing. Grandfather has a gift for you.'), L('*tos burbujeante* Vamos a jugar, renegados.', '*wet cough* Come play with us, renegades.')],
      furious: [L('¡Que florezca la plaga! ¡Todos adelante!', 'Let the blight bloom! Advance, all of you!')],
      ahead: [L('El Abuelo Nurgle sonríe. Siempre lo hace.', 'Grandfather Nurgle smiles. He always does.')],
      behind: [L('La paciencia es una enfermedad. Y yo la tengo.', 'Patience is a disease. And I am infected.')],
      kill: [L('Otro regalo para el jardín del Abuelo.', "Another gift for Grandfather's garden."), L('*risa húmeda*', '*wet chuckle*')],
      lost: [L('Bah, la carne vuelve a crecer.', 'Bah, the flesh grows back.')],
      vehicle: [L('¡Mi máquina de plaga! ¡Tan bonita como era!', 'My plague engine! Such a lovely blighter it was!')],
      leader: [L('¡El Señor de la Plaga ha caído! ¡Que su podredumbre nos guíe!', 'The Plague Lord has fallen! May his rot guide us!')],
      obdurate: [L('Vuestra armadura huele a Khorne... o a Slaanesh.', 'Your plate reeks of Khorne... or Slaanesh.')],
      failCharge: [L('Despacio, hermanos. Siempre despacio.', 'Slowly, brothers. Always slowly.')],
      win: [L('Nurgle os ama. Pronto lo sabréis.', 'Nurgle loves you. Soon you will know it.')],
      lose: [L('Volveremos. Las enfermedades siempre vuelven.', 'We will return. Plagues always come back.')],
    },
  },
});

export function commanderFor(faction: string): Commander {
  const c = commanders()[faction] ?? {
    name: L('El comandante rival', 'Enemy Commander'),
    mark: L('Presa marcada', 'Marked Prey'),
    markLine: L('¡Todos a por {u}!', 'All units target {u}!'),
    defense: L('Aguantad', 'Hold Fast'),
    lines: {},
  };
  return { ...c, lines: { ...genericLines(), ...c.lines } };
}

// ───────────── la batalla en curso ─────────────

export interface Battle {
  cfg: BattleConfig;
  scenario: TrainingScenario;
  terrain: TerrainZone[];
  objectives: ObjectiveMarker[];
  enemies: Record<string, EnemyUnitInScenario>;
  infos: Record<string, BoardUnitInfo>;
  units: BoardUnitInfo[];
  commander: Commander;
  warlord: string | null; // unidad rival cuyo líder es el señor de la guerra
  warlordP: string; // tu señor de la guerra (el Lord Discordant salvo que tu lista diga otro)
}

function shortName(n: string): string {
  return n
    .replace(/\s*\(×\d+\)/g, '')
    .replace(/\bSquad\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

let current: Battle | null = null;

export function setBattle(raw: BattleConfig): Battle {
  // configuraciones guardadas por versiones anteriores no traen todo
  const cfg: BattleConfig = { ...DEFAULT_CONFIG, ...raw, loadout: { ...DEFAULT_CONFIG.loadout, ...raw.loadout }, mission: { ...DEFAULT_MISSION, ...raw.mission } };
  const base = SCENARIOS[cfg.scenario] ?? SCENARIOS[0];
  // Cruzada: fuerzas parciales (sin cambiar nada en las partidas que no lo piden)
  const own = cfg.foes?.length ? base.enemies.filter((e) => cfg.foes!.includes(e.id)) : base.enemies;
  // 2 contra 2: la facción aliada del rival aporta sus unidades (solo si la Cruzada lo pide)
  const allied = cfg.allies ? (SCENARIOS[cfg.allies.scenario]?.enemies ?? []).filter((e) => cfg.allies!.foes.includes(e.id) && !own.some((o) => o.id === e.id)) : [];
  let scenario = cfg.foes?.length || allied.length ? { ...base, enemies: [...own, ...allied] } : base;
  // creador de ejércitos: el Cogitador juega la lista que ha formado (solo en el escenario de Space Marines)
  const listE = cfg.listaE && base.faction === 'Space Marines' ? ejercitoE(cfg.listaE) : null;
  if (listE) scenario = { ...base, enemies: listE.enemies, totalEnemyPoints: listE.enemies.reduce((s, e) => s + e.points + (e.leaderProfile?.points ?? 0), 0) };
  const tutorialLabels = Object.fromEntries(BOARD_UNITS.map((u) => [u.id, u.label]));
  // la legión de asedio de Circe solo entra cuando la Cruzada la lleva en cfg.army
  const listP = cfg.listaP ? ejercitoP(cfg.listaP) : null;
  for (const t of listP?.templates ?? []) FRIENDLY_TEMPLATES[t.id] = t; // plantillas creadas al vuelo para esta batalla
  const friendly = listP ? listP.board : [...BOARD_UNITS.filter((u) => u.side === 'FRIENDLY'), ...SIEGE_BOARD]
    .filter((u) => (cfg.army?.length ? cfg.army.includes(u.id) : !SIEGE_IDS.includes(u.id)))
    .map((u) => (u.attachedTo && cfg.army?.length && !cfg.army.includes(u.attachedTo) ? { ...u, attachedTo: undefined } : u));
  const enemies: BoardUnitInfo[] = scenario.enemies.map((e) => ({
    id: e.id,
    label: listE?.labels[e.id] ?? tutorialLabels[e.id] ?? shortName(e.name),
    side: 'ENEMY' as const,
    models: e.modelsCount + (e.leaderProfile ? 1 : 0),
    baseMm: e.baseMm,
    ovalMm: e.ovalDimsMm,
    leader: !!e.leaderProfile,
  }));
  const units = [...friendly, ...enemies];
  current = {
    cfg,
    scenario,
    terrain: officialTerrain(cfg.map),
    objectives: officialObjectives(cfg.map),
    enemies: Object.fromEntries(scenario.enemies.map((e) => [e.id, e])),
    infos: Object.fromEntries(units.map((u) => [u.id, u])),
    units,
    commander: commanderFor(scenario.faction),
    warlordP: listP?.warlord ?? 'lord_discordant',
    warlord: listE ? listE.warlord : (scenario.enemies.find((e) => e.leaderProfile)?.id ?? null),
  };
  return current;
}

export function battle(): Battle {
  return current ?? setBattle(DEFAULT_CONFIG);
}

export const FRIENDLY_TEMPLATES: Record<string, FriendlyUnitTemplate> = Object.fromEntries([...ANARCHIST_WIND_UNITS, ...SIEGE_UNITS].map((u) => [u.id, u]));
