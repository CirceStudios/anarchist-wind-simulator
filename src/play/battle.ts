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

export const MAPS: DeploymentMapType[] = ['Hammer and Anvil', 'Dawn of War', 'Search and Destroy', 'Crucible of Battle', 'Sweeping Engagement'];

export const SCENARIOS = TRAINING_SCENARIOS;

/** Equipo configurable del Lord Discordant. */
export const LOADOUT_OPTIONS: { group: string; label: string; options: { id: string; label: string; hint: string }[] }[] = [
  {
    group: 'ld_primary',
    label: 'Lord Discordant · arma principal',
    options: [
      { id: 'ld_autocannon', label: 'Helstalker autocannon', hint: '48", 3 disparos F9 D3: dispara desde lejos' },
      { id: 'ld_baleflamer', label: 'Baleflamer', hint: '12", D6+3 impactos automáticos, ignora cobertura' },
    ],
  },
  {
    group: 'ld_secondary',
    label: 'Lord Discordant · arma secundaria',
    options: [
      { id: 'ld_injector', label: 'Techno-virus injector', hint: 'cuerpo a cuerpo, Anti-Vehicle 2+: el cazatanques' },
      { id: 'ld_magma_cutter', label: 'Magma cutter', hint: '6", F9 FP-4 D6, Melta 2' },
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

const GENERIC: Record<string, string[]> = {
  start: ['Que empiece la matanza.'],
  furious: ['¡Se acabó! ¡Todos a por ellos!'],
  ahead: ['El campo es nuestro.'],
  behind: ['Esto no ha terminado.'],
  kill: ['Uno menos.'],
  lost: ['¡Pagaréis por esto!'],
  vehicle: ['¡Hemos perdido nuestra máquina de guerra!'],
  leader: ['¡Han matado a nuestro líder! ¡Venganza!'],
  obdurate: ['¿Por qué no caen?'],
  failCharge: ['¡Se han quedado cortos!'],
  win: ['Victoria.'],
  lose: ['Retirada...'],
};

const COMMANDERS: Record<string, Commander> = {
  'Piratas del Vacío': {
    name: 'Capitana Brea Saltagarfios',
    mark: 'Botín marcado',
    markLine: '¡Ese de ahí, {u}! ¡Doble ración al que me traiga su cabeza!',
    defense: '¡A las escotillas!',
    lines: {
      start: ['¡Abordaje! ¡Que no quede nadie para contarlo!', 'Mirad qué bonitas armaduras… las venderemos a peso.'],
      furious: ['¡Todos a por ellos, ratas de sentina! ¡El que se esconda, por la esclusa!'],
      ahead: ['¡Ja! Los grandes guerreros del Caos… resbalando en nuestra cubierta.'],
      behind: ['¡Aguantad, perros! ¡Nadie cobra si perdemos la nave!'],
      kill: ['¡Uno menos para repartir el botín!', '¡Al vacío con él!'],
      lost: ['¡Han matado a Tuerto! ¡Bah, era feo!', '¡Cerrad los mamparos!'],
      vehicle: ['¡Mi moto! ¡Esa moto era robada, pero era MÍA!'],
      leader: ['(Contramaestre) ¡La Capitana ha caído! ¡Sálvese quien pueda!'],
      obdurate: ['¿Por qué no se mueren? ¡Apuntad a las juntas de la armadura!'],
      failCharge: ['¡Resbalé en el aceite! ¡Otra vez!'],
      win: ['¡La nave sigue siendo nuestra! ¡Desvalijad a los muertos!'],
      lose: ['¡Me rindo! ¡No, espera… al vacío no!'],
    },
  },
  'Space Marines': {
    name: 'Capitán Severus Varn',
    mark: 'Oath of Moment',
    markLine: 'Hermanos, jurad ante el Emperador: {u} no verá otro amanecer.',
    defense: 'Armour of Contempt',
    lines: {
      start: ['Herejes a la vista. Escuadras, mantened la línea: el Emperador observa.', 'Vuestros dioses no os salvarán del bólter, traidores.'],
      furious: ['¡Se acabó la paciencia! ¡Todas las escuadras, a la carga!', '¡Ofensiva total, sin cuartel!'],
      ahead: ['El marcador no miente, herejes. Rendíos y morid rápido.'],
      behind: ['Un Ultramarine no retrocede. Recuperad esos objetivos, ¡ya!'],
      kill: ['Un hereje menos. Seguid así, hermanos.', 'Eso por Calth, escoria.', '¿Esa era vuestra élite? Patético.'],
      lost: ['¡Hermano caído! Lo vengaremos.', 'Pagaréis por esto, traidores.'],
      vehicle: ['¡Hemos perdido el blindado! ¡Malditas máquinas corruptas!'],
      leader: ['(Sargento) ¡El Capitán ha caído! ¡Sin cuartel para los traidores!'],
      obdurate: ['¿Por qué no caen? ¡Concentrad el fuego!', 'Armadura bendecida por el Caos... asqueroso.'],
      failCharge: ['¡Carga fallida! ¡Mantened la posición!'],
      win: ['El sector es nuestro. Quemad los restos.'],
      lose: ['Retirada... informad a Macragge. Esto no quedará así.'],
    },
  },
  'Space Marines (Dark Angels)': {
    name: 'Maestre Azkaron',
    mark: 'Oath of Moment',
    markLine: 'Que el León sea testigo: {u} será juzgado hoy.',
    defense: 'Armour of Contempt',
    lines: {
      start: ['Los Caídos no escaparán de nuestro juicio.', 'Deathwing, avanzad. Sin piedad.'],
      furious: ['¡Por el León! ¡Aplastadlos!'],
      ahead: ['Arrodillaos y confesad, traidores.'],
      behind: ['La Deathwing no conoce la derrota. Reagrupaos.'],
      kill: ['Otro traidor ante el juicio del León.', 'Arrepentíos en el Warp.'],
      lost: ['¡Un hermano de la Deathwing ha caído!'],
      vehicle: ['¡El Dreadnought ha caído! ¡Su alma descansará!'],
      leader: ['(Hermano Sargento) ¡El Librarian ha muerto! ¡Juicio para todos ellos!'],
      obdurate: ['Su armadura resiste... herejía.'],
      failCharge: ['Mantened la formación. Paciencia.'],
      win: ['El juicio se ha cumplido.'],
      lose: ['Que la Torre del Ángel no sepa de esta vergüenza.'],
    },
  },
  Orks: {
    name: 'Kaudillo Grakkuz',
    mark: '¡Ezoz zon loz máz grandez!',
    markLine: '¡Chicoz! ¡Ezoz de ahí, {u}! ¡A por elloz!',
    defense: '¡Duroz komo rokaz!',
    lines: {
      start: ['¡WAAAGH! ¡A por loz pinchoz!', '¡Ezoz chicoz brillantez van a zangrar!'],
      furious: ['¡Me eztoy enfadando! ¡TODOZ A LA KARGA!'],
      ahead: ['¡Jajaja! ¡Ganamoz porke zomoz máz grandez!'],
      behind: ['¡Máz chicoz! ¡Máz WAAAGH!'],
      kill: ['¡Jajaja! ¡Ezo duele!', '¡Otro pa la pila!'],
      lost: ['¡Ezoz eran mis chicoz! ¡Grrr!'],
      vehicle: ['¡Mi Dread! ¡Lo había pintao de rojo y tó!'],
      leader: ['¡Han matao al Jefe! ¡Ahora el Jefe zoy yo! ¡WAAAGH!'],
      obdurate: ['¿Por ké no ze mueren? ¡Dizparad máz!'],
      failCharge: ['¡Piernaz cortaz! ¡Korred máz la próxima!'],
      win: ['¡WAAAGH! ¡Zomoz loz mejorez!'],
      lose: ['Bah... volveremoz con máz chicoz.'],
    },
  },
  'Astra Militarum': {
    name: 'Coronel Ilse Brandt',
    mark: 'Fuego coordinado',
    markLine: 'Todas las baterías: coordenadas de {u}. Fuego a discreción.',
    defense: '¡Cuerpo a tierra!',
    lines: {
      start: ['Cadia resiste. Artillería, fuego a discreción.', 'Primera línea, preparada. Segunda línea, fuego.'],
      furious: ['¡Todas las compañías, adelante! ¡Por Cadia!'],
      ahead: ['La disciplina vence a la locura. Siempre.'],
      behind: ['Mantened la línea, soldados. El Emperador protege.'],
      kill: ['Objetivo neutralizado. Siguiente.', 'Buen tiro, artilleros.'],
      lost: ['¡Pelotón caído! ¡Cerrad filas!'],
      vehicle: ['¡Hemos perdido un tanque! ¡Que alguien me dé cobertura!'],
      leader: ['(Comisario) ¡El comandante ha caído! ¡Quien retroceda, será ejecutado!'],
      obdurate: ['¡Esas armaduras aguantan el láser! ¡Usad las armas pesadas!'],
      failCharge: ['Repliegue. Dejad que trabajen los cañones.'],
      win: ['Sector asegurado. Informad al Alto Mando.'],
      lose: ['Retirada ordenada... Cadia no olvidará.'],
    },
  },
  'Adeptus Custodes': {
    name: 'Escudo-Capitán Andraxis',
    mark: 'Juicio del Trono',
    markLine: '{u}. El Trono ha decidido tu destino.',
    defense: 'Escudos del Trono',
    lines: {
      start: ['Diez mil años de guardia. Hoy no será diferente.', 'El Trono no tolera vuestra existencia.'],
      furious: ['Basta de contención. Exterminadlos.'],
      ahead: ['Era inevitable.'],
      behind: ['Interesante. Habéis aprendido algo en el Warp.'],
      kill: ['Un traidor menos ante el Trono.', 'Patético.'],
      lost: ['Un Custodio ha caído. Eso es... inaceptable.'],
      vehicle: ['El Venerable ha caído. Su nombre será recordado.'],
      leader: ['(Custodio) ¡El Escudo-Capitán ha caído! ¡Por el Trono Dorado!'],
      obdurate: ['Vuestra armadura no os salvará eternamente.'],
      failCharge: ['Paciencia. El oro no tiene prisa.'],
      win: ['El Trono permanece. Como siempre.'],
      lose: ['Esto será anotado. Y vengado.'],
    },
  },
  Tyranids: {
    name: 'La Mente Enjambre',
    mark: 'Presa sináptica',
    markLine: '...{u}... presa... consumir...',
    defense: 'Caparazón adaptativo',
    lines: {
      start: ['*un susurro en tu cabeza* ...hambre... biomasa...', '*la sombra en el Warp se espesa*'],
      furious: ['*CHILLIDO PSÍQUICO* ...CONSUMIR... TODO...'],
      ahead: ['...la presa se debilita...'],
      behind: ['...adaptar... evolucionar...'],
      kill: ['...biomasa... absorbida...'],
      lost: ['...organismo perdido... reemplazable...'],
      vehicle: ['...bestia caída... la flota tiene más...'],
      leader: ['*el enjambre se descontrola, sin sinapsis*'],
      obdurate: ['...caparazón duro... perforar...'],
      failCharge: ['...distancia... insuficiente...'],
      win: ['...el mundo será devorado...'],
      lose: ['...retirada... la flota volverá...'],
    },
  },
  Necrons: {
    name: 'Señor Supremo Imotar',
    mark: 'Protocolo de exterminio',
    markLine: 'Mis cripteks han analizado a {u}. Eliminad la anomalía.',
    defense: 'Protocolo de reanimación',
    lines: {
      start: ['¿Habéis despertado a mi dinastía para ESTO?', 'Sesenta millones de años de sueño interrumpidos por gusanos.'],
      furious: ['¡Fálanges, adelante! ¡Borrad esta ofensa!'],
      ahead: ['Previsible. Los mortales siempre lo son.'],
      behind: ['Una molestia temporal. Mis guerreros se levantarán.'],
      kill: ['Otro insecto aplastado.', 'Ni siquiera dignos de la colección.'],
      lost: ['Mis guerreros se reconstruirán. Vosotros no.'],
      vehicle: ['¡Mi constructo! ¡Tenía sesenta millones de años!'],
      leader: ['(Lychguard) ¡El Señor ha caído! Protocolo de venganza activado.'],
      obdurate: ['Su armadura resiste... curioso.'],
      failCharge: ['Paciencia. Tenemos toda la eternidad.'],
      win: ['La dinastía prevalece. Volved a dormir, mortales.'],
      lose: ['Protocolo de fase... activado. Volveremos.'],
    },
  },
  Aeldari: {
    name: 'Vidente Ilmarë',
    mark: 'Runa de condena',
    markLine: 'He leído las runas: el hilo de {u} se corta hoy.',
    defense: 'Fortuna',
    lines: {
      start: ['He visto este momento en mil futuros. Todos terminan con vuestra caída.', 'Mon-keigh corrompidos... qué tristeza.'],
      furious: ['Los hilos del destino se rompen. ¡Atacad ya!'],
      ahead: ['Tal y como predijeron las runas.'],
      behind: ['Este futuro... no lo había visto.'],
      kill: ['Otro alma para la Sedienta que no tendrá.', 'Un final rápido. Es más de lo que merecéis.'],
      lost: ['¡Un alma perdida! Recuperad su piedra espiritual.'],
      vehicle: ['¡El guerrero espectral ha caído!'],
      leader: ['(Exarca) ¡La Vidente ha caído! ¡Ira de Khaine!'],
      obdurate: ['Su corrupción les protege... repugnante.'],
      failCharge: ['Retroceded. Hay otros caminos.'],
      win: ['El hilo se ha cerrado. Como estaba escrito.'],
      lose: ['El destino es caprichoso... nos retiramos a la Telaraña.'],
    },
  },
  "T'au Empire": {
    name: 'Comandante Fuego Austral',
    mark: 'Marcador de puntería',
    markLine: 'Marcadores sobre {u}. Todos los equipos, fuego de pulso.',
    defense: 'Escudos de interferencia',
    lines: {
      start: ['Por el Bien Supremo. Calibrad los sistemas de puntería.', 'Mantened la distancia. Ellos vienen a morir.'],
      furious: ["¡Protocolo Mont'ka! ¡Golpe definitivo!"],
      ahead: ['La superioridad táctica es evidente.'],
      behind: ['Recalculando... Kauyon. Paciencia.'],
      kill: ['Amenaza eliminada. Siguiente objetivo.', 'El Bien Supremo prevalece.'],
      lost: ['¡Hemos perdido un equipo! ¡Fuego de cobertura!'],
      vehicle: ['¡Battlesuit caída! ¡Sacad al piloto!'],
      leader: ["(Shas'vre) ¡El comandante ha caído! ¡Venganza por el Bien Supremo!"],
      obdurate: ['¿Por qué no caen? ¡Concentrad el fuego de pulso!'],
      failCharge: ['Bien. No queremos el cuerpo a cuerpo.'],
      win: ['Por el Bien Supremo. Victoria lógica.'],
      lose: ['Retirada táctica. Analizaremos los datos.'],
    },
  },
  'Death Guard': {
    name: 'Señor de la Plaga Vorulgh',
    mark: 'Regalo del Abuelo',
    markLine: '*tose* {u}... tú serás el primero en florecer.',
    defense: 'Hedor de plaga',
    lines: {
      start: ['Hermanos del Caos... qué gracioso. El Abuelo os tiene un regalo.', '*tos burbujeante* Vamos a jugar, renegados.'],
      furious: ['¡Que florezca la plaga! ¡Todos adelante!'],
      ahead: ['El Abuelo Nurgle sonríe. Siempre lo hace.'],
      behind: ['La paciencia es una enfermedad. Y yo la tengo.'],
      kill: ['Otro regalo para el jardín del Abuelo.', '*risa húmeda*'],
      lost: ['Bah, la carne vuelve a crecer.'],
      vehicle: ['¡Mi máquina de plaga! ¡Tan bonita como era!'],
      leader: ['¡El Señor de la Plaga ha caído! ¡Que su podredumbre nos guíe!'],
      obdurate: ['Vuestra armadura huele a Khorne... o a Slaanesh.'],
      failCharge: ['Despacio, hermanos. Siempre despacio.'],
      win: ['Nurgle os ama. Pronto lo sabréis.'],
      lose: ['Volveremos. Las enfermedades siempre vuelven.'],
    },
  },
};

export function commanderFor(faction: string): Commander {
  const c = COMMANDERS[faction] ?? { name: 'El comandante rival', mark: 'Presa marcada', markLine: '¡Todos a por {u}!', defense: 'Aguantad', lines: {} };
  return { ...c, lines: { ...GENERIC, ...c.lines } };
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
