// 🏭 ECONOMÍA DE LA GRAN CRUZADA (fase C). Cada cuerpo celeste de tus sistemas admite instalaciones según su tipo y
// sus recursos (minerales, agua, oro, diamantes, habitabilidad). Todas cuestan recursos y MANO DE OBRA (trabajadores
// asignados), que sale de las colonias y de los voluntarios a la causa anarquista. Las colonias comen y beben.
// Lo producido se guarda en el almacén del sistema; solo llega a tu reserva central si el sistema está unido a
// Roca Negra por sistemas tuyos (red interna). Lo demás tendrá que viajar en convoyes (fase D).
import { arengaPct, moralCiudadanos, prodCiudadanos } from './escuela';
import { nearInfluence } from './influencia';
import { completarObrasGobierno } from './gobierno';
import { L } from '../../i18n';
import { completeMilestone } from './hitosCirce';
import { budgetMult, govMult, huelgaPct, isRebel, upkeepOf } from './politica';
import { civilTurn, lg, WATCH_SUPPLY } from './logistica';
import { lockReason, statMult, unlocked } from './tecnologia';
import { other, PLANET_TYPES, type Body, type Sys } from './gen';
import { sysProdMult } from './obras';
import { prodMult, safeLane, workersFlat, workersMult } from './empireo';
import { ECO, fmt, x100 } from './escala';
import { bagText, canPay, canPayAt, galaxy, GLOBAL_RES, GRES, GRES_INFO, lackAt, log, ownerOf, pay, payAt, refreshFog, save, stockOf, type GRes, type GState, gstate, garrisonOf } from './estado';

type Bag = Partial<Record<GRes, number>>;
export type InstKind =
  | 'colonia'
  | 'prospeccion'
  | 'silo'
  | 'granja'
  | 'procesado'
  | 'agua'
  | 'mina'
  | 'oro'
  | 'diamantes'
  | 'gas'
  | 'fundicion'
  | 'fabrica'
  | 'polvorin'
  | 'armeria'
  | 'pesada'
  | 'estacion'
  | 'laboratorio'
  | 'centro'
  | 'biblioteca'
  | 'carreteras'
  | 'admin'
  | 'ocio'
  | 'altar'
  | 'coliseo'
  | 'arcologia'
  | 'escuela';
export interface Inst {
  k: InstKind;
  lvl: number;
}
export interface InstDef {
  name: string;
  sign: string;
  text: string;
  cost: Bag; // nivel 1 (cada nivel más multiplica)
  labor: number; // trabajadores por nivel
  can: (b: Body, x: { warp: boolean }) => string | null; // null = se puede construir aquí (warp: anomalía disforme detectada)
  out: (b: Body, lvl: number) => Bag; // producción por turno
  eats?: (lvl: number) => Bag; // consumo por turno
  workers?: (b: Body, lvl: number) => number; // voluntarios que aporta por turno (colonias)
  max?: number; // nivel máximo (3 por defecto)
  urban?: boolean; // necesita una colonia en el mismo cuerpo
  cat: 'extraccion' | 'industria' | 'ciencia' | 'logistica' | 'moral' | 'poblacion';
  moral?: number; // moral que da por nivel al sistema
  research?: number; // conocimiento por nivel
}

/** Mundo habitable (colonizable): planeta con 35 % o más de habitabilidad. */
export const habitable = (b: Body) => b.kind === 'planeta' && b.habit >= 35;
/** Mundo inhóspito: planeta no colonizable. Solo admite estaciones mineras, prospección y logística (y un centro de
 * investigación disforme si se detecta una anomalía). */
export const inhospito = (b: Body) => b.kind === 'planeta' && b.habit < 35;
const r = (x: number) => Math.max(0, Math.round(x));

export const INST: Record<InstKind, InstDef> = {
  colonia: {
    cat: 'poblacion',
    get name() { return L('Colonia', 'Colony'); },
    sign: '🏘',
    get text() { return L('Asentamiento anarquista: da mano de obra cada turno. Come alimentos, bebe agua y gasta bienes de consumo; si le faltan, la gente protesta y acaba emigrando.', 'Anarchist settlement: grants labor every turn. Consumes food, water, and consumer goods; if starved, people protest and eventually emigrate.'); },
    cost: { alimentos: 10, agua: 10, ceramita: 8 },
    labor: 0,
    can: (b) => (habitable(b) ? null : L('Solo en planetas habitables (35 % o más).', 'Only on habitable planets (35%+).')),
    out: () => ({}),
    eats: (l) => ({ alimentos: l, agua: l, bienes: l / 2 }),
    workers: (b, l) => Math.max(1, Math.round((b.habit / 30) * l)),
  },
  silo: {
    cat: 'logistica',
    get name() { return L('Silos de almacenaje', 'Storage Silos'); },
    sign: '🛢',
    get text() { return L('Depósitos blindados: cada nivel amplía en 10.000 lo que este sector puede guardar de cada recurso. Lo que no cabe, se pierde.', 'Armored vaults: each level adds 10,000 storage per resource in this sector. Overflow is lost.'); },
    cost: { ceramita: 10, explosivos: 1 },
    labor: 1,
    max: 5,
    can: (b) => (b.kind === 'planeta' || b.kind === 'asteroides' || b.kind === 'estacion' ? null : L('Solo en planetas, asteroides o estaciones.', 'Only on planets, asteroids, or stations.')),
    out: () => ({}),
  },
  prospeccion: {
    cat: 'extraccion',
    get name() { return L('Prospección y perforación', 'Prospecting & Drilling'); },
    sign: '🔎',
    get text() { return L('Sondeos profundos y perforadoras: +25 % por nivel a lo que extraen las estaciones mineras de este cuerpo. Solo en mundos inhóspitos y asteroides; la levanta la nave de construcción.', 'Deep surveys and bore-rigs: +25% per level to mining station output on this body. Only on barren worlds and asteroids; built by a construction ship.'); },
    cost: { ceramita: 6, explosivos: 2 },
    labor: 1,
    can: (b) => (inhospito(b) || b.kind === 'asteroides' ? null : L('Solo en mundos inhóspitos y cinturones de asteroides.', 'Only on barren worlds and asteroid belts.')),
    out: () => ({}),
  },
  granja: {
    cat: 'extraccion',
    get name() { return L('Granjas hidropónicas', 'Hydroponic Farms'); },
    sign: '🌾',
    get text() { return L('Alimentos según la habitabilidad y el agua del mundo.', 'Produces food based on habitability and water.'); },
    cost: { ceramita: 5, agua: 5 },
    labor: 2,
    can: (b) => (habitable(b) ? null : L('Solo en mundos habitables (35 %+): en los inhóspitos no crece nada.', 'Only on habitable worlds (35%+): nothing grows on barren worlds.')),
    out: (b, l) => ({ alimentos: r(l * (1 + (b.habit / 100) * 3 + (b.water / 100) * 1.5)) }),
  },
  agua: {
    cat: 'extraccion',
    get name() { return L('Extractor de agua', 'Water Extractor'); },
    sign: '💧',
    get text() { return L('Bombea océanos, funde hielo o exprime asteroides (estación de extracción).', 'Pumps oceans, melts ice, or wrings asteroids dry (extraction station).'); },
    cost: { ceramita: 6 },
    labor: 1,
    can: (b) => (b.water >= 25 && b.kind !== 'anomalia' && b.kind !== 'gigante' ? null : L('Necesita agua (25 % o más).', 'Requires water (25%+).')),
    out: (b, l) => ({ agua: r(l * (1 + (b.water / 100) * 4)) }),
  },
  mina: {
    cat: 'extraccion',
    get name() { return L('Mina', 'Mine'); },
    sign: '⛏',
    get text() { return L('Estación minera: ceramita del mineral; si la veta es rica (70 %+), también adamantium. En asteroides y mundos inhóspitos necesita la nave de construcción en órbita.', 'Mining station: ceramite from ore; if the seam is rich (70%+), adamantium too. On asteroids and barren worlds it requires a construction ship in orbit.'); },
    cost: { ceramita: 4 },
    labor: 2,
    can: (b) => ((b.kind === 'planeta' || b.kind === 'asteroides') && b.minerals >= 20 ? null : L('Necesita minerales (20 % o más).', 'Requires minerals (20%+).')),
    out: (b, l) => ({ ceramita: r(l * (1 + (b.minerals / 100) * 3)), ...(b.minerals >= 70 ? { adamantium: l } : {}) }),
  },
  oro: {
    cat: 'extraccion',
    get name() { return L('Mina de oro', 'Gold Mine'); },
    sign: '🪙',
    get text() { return L('Oro para el mercado negro, los sobornos y los astilleros.', 'Gold for the black market, bribes, and shipyards.'); },
    cost: { ceramita: 6, explosivos: 2 },
    labor: 2,
    can: (b) => ((b.kind === 'planeta' || b.kind === 'asteroides') && b.gold >= 20 ? null : L('Necesita oro (20 % o más).', 'Requires gold (20%+).')),
    out: (b, l) => ({ oro: r(l * (1 + (b.gold / 100) * 3)) }),
  },
  diamantes: {
    cat: 'extraccion',
    get name() { return L('Mina de diamantes', 'Diamond Mine'); },
    sign: '💎',
    get text() { return L('Diamantes industriales: blindajes, armas de energía y lujo.', 'Industrial diamonds: armor plating, energy weapons, and luxury.'); },
    cost: { ceramita: 8, explosivos: 3 },
    labor: 3,
    can: (b) => ((b.kind === 'planeta' || b.kind === 'asteroides') && b.diamonds >= 15 ? null : L('Necesita diamantes (15 % o más).', 'Requires diamonds (15%+).')),
    out: (b, l) => ({ diamantes: r(l * (0.5 + (b.diamonds / 100) * 2.5)) }),
  },
  gas: {
    cat: 'extraccion',
    get name() { return L('Cosechadora de gas', 'Gas Harvester'); },
    sign: '🌀',
    get text() { return L('Gases exóticos: materia oscura y promethium para explosivos.', 'Exotic gases: dark matter and promethium for explosives.'); },
    cost: { ceramita: 10, adamantium: 2 },
    labor: 2,
    can: (b) => (b.kind === 'gigante' ? null : L('Solo en gigantes gaseosos.', 'Only on gas giants.')),
    out: (_b, l) => ({ materia: l, explosivos: l }),
  },
  fundicion: {
    cat: 'industria',
    get name() { return L('Fundición', 'Foundry'); },
    sign: '🔥',
    get text() { return L('Forja armas y explosivos con el mineral del planeta; en mundos volcánicos o forja, el doble.', 'Forges weapons and explosives from planetary ore; double output on volcanic or forge worlds.'); },
    cost: { ceramita: 8 },
    labor: 3,
    urban: true,
    can: (b) => (b.kind === 'planeta' && (b.type === 'volcanico' || b.type === 'forja' || b.minerals >= 45) ? null : L('Necesita un mundo volcánico, forja o con mucho mineral (45 %+).', 'Requires a volcanic, forge, or mineral-rich world (45%+).')),
    out: (b, l) => {
      const k = b.type === 'volcanico' || b.type === 'forja' ? 2 : 1;
      return { armas: 2 * l * k, explosivos: l * k };
    },
  },
  estacion: {
    cat: 'industria',
    get name() { return L('Estación reactivada', 'Reactivated Station'); },
    sign: '🛰',
    get text() { return L('Comercio clandestino con los que pasan: oro.', 'Clandestine trade with passing ships: produces gold.'); },
    cost: { ceramita: 6, oro: 4 },
    labor: 1,
    can: (b) => (b.kind === 'estacion' ? null : L('Solo en estaciones abandonadas.', 'Only on abandoned stations.')),
    out: (_b, l) => ({ oro: 2 * l }),
  },
  laboratorio: {
    cat: 'ciencia',
    get name() { return L('Centro de investigación disforme', 'Warp Research Hub'); },
    sign: '🔮',
    get text() { return L('Estudia la anomalía disforme: conocimiento cada turno (más en grietas y ruinas). Sobre fenómenos de la disformidad, o en mundos inhóspitos y asteroides donde una sonda o una nave científica haya detectado una anomalía. Lo levanta la nave de construcción. Algunos investigadores no vuelven a dormir.', 'Studies the warp anomaly: lore each turn (more at rifts and ruins). Built on warp phenomena, or on barren worlds/asteroids where a probe or science ship detected an anomaly. Built by a construction ship. Some researchers never sleep again.'); },
    cost: { ceramita: 10, oro: 6, diamantes: 2 },
    labor: 2,
    can: (b, x) => (b.kind === 'anomalia' || x.warp ? null : L('Solo sobre fenómenos de la disformidad, o donde se haya detectado una anomalía disforme.', 'Only on warp phenomena, or where a warp anomaly was detected.')),
    out: () => ({}),
    research: 2,
  },
  procesado: {
    cat: 'industria',
    get name() { return L('Planta de procesado de alimentos', 'Food Processing Plant'); },
    sign: '🏭',
    get text() { return L('Enlata, liofiliza y fermenta: +30 % de alimentos por nivel de las granjas de este mundo.', 'Cans, freeze-dries, and ferments: +30% food per level from farms on this world.'); },
    cost: { ceramita: 8, agua: 4 },
    labor: 2,
    urban: true,
    can: (b) => (b.kind === 'planeta' ? null : L('Solo en planetas.', 'Only on planets.')),
    out: () => ({}),
  },
  fabrica: {
    cat: 'industria',
    get name() { return L('Fábrica de bienes de consumo', 'Consumer Goods Factory'); },
    sign: '📦',
    get text() { return L('Convierte ceramita en bienes de consumo para tu gente (ropa, herramientas, pequeños lujos heréticos).', 'Turns ceramite into consumer goods for your people (clothes, tools, small heretical luxuries).'); },
    cost: { ceramita: 10, oro: 3 },
    labor: 3,
    urban: true,
    can: (b) => (b.kind === 'planeta' || b.kind === 'estacion' ? null : L('Solo en planetas o estaciones.', 'Only on planets or stations.')),
    out: (_b, l) => ({ bienes: 3 * l }),
    eats: (l) => ({ ceramita: l }),
  },
  polvorin: {
    cat: 'industria',
    get name() { return L('Fábrica de explosivos', 'Munitions Plant'); },
    sign: '💥',
    get text() { return L('Promethium, cargas de demolición y munición pesada: explosivos para prospecciones, minas de oro y diamantes, y para la guerra. Consume ceramita.', 'Promethium, demolition charges, and heavy shells: explosives for prospecting, gold/diamond mines, and war. Consumes ceramite.'); },
    cost: { ceramita: 8, oro: 2 },
    labor: 2,
    urban: true,
    can: (b) => (b.kind === 'planeta' ? null : L('Solo en planetas.', 'Only on planets.')),
    out: (_b, l) => ({ explosivos: 3 * l }),
    eats: (l) => ({ ceramita: l }),
  },
  armeria: {
    cat: 'industria',
    get name() { return L('Fábrica de armamento ligero', 'Small Arms Factory'); },
    sign: '🔫',
    get text() { return L('Bólteres, pistolas, espadas sierra y munición para la infantería: armas cada turno. Consume ceramita.', 'Bolters, pistols, chainswords, and infantry ammo: weapons every turn. Consumes ceramite.'); },
    cost: { ceramita: 10, oro: 3 },
    labor: 3,
    urban: true,
    can: (b) => (b.kind === 'planeta' || b.kind === 'estacion' ? null : L('Solo en planetas o estaciones.', 'Only on planets or stations.')),
    out: (_b, l) => ({ armas: 4 * l }),
    eats: (l) => ({ ceramita: l }),
  },
  pesada: {
    cat: 'industria',
    get name() { return L('Fábrica de armamento pesado', 'Heavy Armaments Plant'); },
    sign: '🛡',
    get text() { return L('Cadenas de montaje de blindados, ingenios demoníacos y artillería. Sin ella en Roca Negra no se pueden reclutar vehículos, monstruos ni armas pesadas de apoyo. Produce algo de armamento y consume ceramita y adamantium.', 'Assembly lines for armor, daemon engines, and artillery. Without it on Black Rock, vehicles, monsters, and heavy support cannot be recruited. Produces some weapons and consumes ceramite and adamantium.'); },
    cost: { ceramita: 16, oro: 6, adamantium: 2 },
    labor: 4,
    urban: true,
    can: (b) => (b.kind === 'planeta' ? null : L('Solo en planetas.', 'Only on planets.')),
    out: (_b, l) => ({ armas: 2 * l, explosivos: l }),
    eats: (l) => ({ ceramita: 2 * l, adamantium: l / 2 }),
  },
  centro: {
    cat: 'ciencia',
    get name() { return L('Centro de investigación', 'Research Center'); },
    sign: '🔬',
    get text() { return L('Conocimiento cada turno. Rinde según lo que le llega: necesita oro y bienes de consumo; sin ellos, o fuera de tu red, rinde mucho menos.', 'Lore each turn. Output depends on supply: needs gold and consumer goods; without them or outside your network, output drops sharply.'); },
    cost: { ceramita: 12, oro: 8, diamantes: 1 },
    labor: 3,
    urban: true,
    can: (b) => (b.kind === 'planeta' || b.kind === 'estacion' ? null : L('Solo en planetas o estaciones.', 'Only on planets or stations.')),
    out: () => ({}),
    eats: (l) => ({ oro: l, bienes: l }),
    research: 4,
  },
  biblioteca: {
    cat: 'ciencia',
    get name() { return L('Biblioteca de la disformidad', 'Warp Library'); },
    sign: '📚',
    get text() { return L('Grimorios encadenados y archivos prohibidos: conocimiento y +25 % por nivel a los centros y laboratorios del sistema.', 'Chained grimoires and forbidden archives: lore and +25% per level to research hubs and centers in the system.'); },
    cost: { ceramita: 8, oro: 6, materia: 2 },
    labor: 2,
    urban: true,
    can: (b) => (b.kind === 'planeta' || b.kind === 'estacion' ? null : L('Solo en planetas o estaciones.', 'Only on planets or stations.')),
    out: () => ({}),
    research: 2,
  },
  carreteras: {
    cat: 'logistica',
    get name() { return L('Complejo de carreteras', 'Transit Network'); },
    sign: '🛣',
    get text() { return L('Centro logístico del sistema en 5 niveles (carreteras, lanzaderas, cintas de carga, muelles): da servicio a TODO el sistema, no solo a su mundo. Por nivel: +5 % de producción del sistema, obras más rápidas, +6 % de bodega para los cargueros de las rutas que tocan el sistema y −12 % de lo que roban los piratas a los convoyes que llegan. En los inhóspitos, para extraer mejor y más rápido.', 'The system’s 5-level logistics hub (highways, shuttles, conveyors, docks): it serves the WHOLE system, not just its world. Per level: +5% system production, faster construction, +6% hold for freighters on routes touching the system, and −12% of what pirates steal from arriving convoys. On barren worlds, speeds up and boosts extraction.'); },
    cost: { ceramita: 6, explosivos: 1 },
    labor: 1,
    max: 5,
    can: (b) => (b.kind === 'planeta' || b.kind === 'asteroides' ? null : L('Solo en planetas o asteroides.', 'Only on planets or asteroids.')),
    out: () => ({}),
  },
  escuela: {
    cat: 'poblacion',
    get name() { return L('Escuela', 'School'); },
    sign: '🏫',
    get text() { return L('Escuela libre de la comuna, gestionada por su asamblea de maestras, familias y alumnos: aquí se impulsa a cada niña y cada niño desde pequeños. Cada nivel cría talento; quien destaca acabará presentándose a la Asamblea como ciudadano ilustre (artistas, cineastas, escultoras, generales, ingenieros…), y cada uno ayuda a su mundo. +1 de moral por nivel.', 'A free commune school, run by its assembly of teachers, families and pupils: every child is encouraged from an early age. Each level nurtures talent; whoever stands out will one day present themselves to the Assembly as an illustrious citizen (artists, filmmakers, sculptors, generals, engineers…), each helping their world. +1 morale per level.'); },
    cost: { ceramita: 6, oro: 3 },
    labor: 1,
    urban: true,
    max: 5,
    can: (b) => (b.kind === 'planeta' || b.kind === 'estacion' ? null : L('Solo en planetas o estaciones.', 'Only on planets or stations.')),
    out: () => ({}),
    moral: 1,
  },
  admin: {
    cat: 'moral',
    get name() { return L('Edificio administrativo', 'Administrative Hall'); },
    sign: '🏛',
    get text() { return L('La asamblea local se reúne aquí (y guillotina a quien haga falta): +1 de moral por nivel.', 'The local assembly meets here (and guillotines whoever needs it): +1 morale per level.'); },
    cost: { ceramita: 8, oro: 4 },
    labor: 1,
    urban: true,
    can: (b) => (b.kind === 'planeta' || b.kind === 'estacion' ? null : L('Solo en planetas o estaciones.', 'Only on planets or stations.')),
    out: () => ({}),
    moral: 1,
  },
  ocio: {
    cat: 'moral',
    get name() { return L('Centro de entretenimiento', 'Entertainment Hub'); },
    sign: '🎭',
    get text() { return L('Tabernas, teatros heréticos y música de guerra: +1 de moral por nivel. Consume bienes de consumo.', 'Taverns, heretical theaters, and war music: +1 morale per level. Consumes consumer goods.'); },
    cost: { ceramita: 6, oro: 4 },
    labor: 1,
    urban: true,
    can: (b) => (b.kind === 'planeta' || b.kind === 'estacion' ? null : L('Solo en planetas o estaciones.', 'Only on planets or stations.')),
    out: () => ({}),
    eats: (l) => ({ bienes: l }),
    moral: 1,
  },
  altar: {
    cat: 'moral',
    get name() { return L('Altar de sacrificios', 'Sacrificial Altar'); },
    sign: '🩸',
    get text() { return L('Aquí se ejecuta a los presos de guerra en nombre de los Dioses: +2 de moral por nivel. A los dioses les gusta.', 'War prisoners are executed here in the Gods’ name: +2 morale per level. The gods are pleased.'); },
    cost: { ceramita: 6, materia: 2 },
    labor: 1,
    urban: true,
    can: (b) => (b.kind === 'planeta' ? null : L('Solo en planetas.', 'Only on planets.')),
    out: () => ({}),
    moral: 2,
  },
  coliseo: {
    cat: 'moral',
    get name() { return L('Coliseo', 'Arena'); },
    sign: '⚔',
    get text() { return L('Luchas de gladiadores con esclavos y prisioneros: +2 de moral por nivel. Come alimentos (el público también).', 'Gladiatorial bouts with slaves and captives: +2 morale per level. Consumes food (the crowd eats too).'); },
    cost: { ceramita: 12, oro: 6 },
    labor: 2,
    urban: true,
    can: (b) => (b.kind === 'planeta' ? null : L('Solo en planetas.', 'Only on planets.')),
    out: () => ({}),
    eats: (l) => ({ alimentos: l }),
    moral: 2,
  },
  arcologia: {
    cat: 'poblacion',
    get name() { return L('Arcología', 'Arcology'); },
    sign: '🏙',
    get text() { return L(`Torres-colmena apiladas sobre la ciudad: ocupa 1 casilla y abre ${ARCO_SLOTS}, así que el mundo gana ${ARCO_SLOTS - 1} casillas. Una por mundo colonizado. (Industria II: Arcologías.)`, `Hive towers stacked over the city: takes 1 slot and opens ${ARCO_SLOTS}, so the world gains ${ARCO_SLOTS - 1} slots. One per colonized world. (Industry II: Arcologies.)`); },
    cost: { ceramita: 40, adamantium: 8, oro: 15 },
    labor: 4,
    urban: true,
    max: 1,
    can: (b) => (b.kind === 'planeta' ? null : L('Solo en planetas.', 'Only on planets.')),
    out: () => ({}),
    eats: () => ({ bienes: 1 }),
  },
};
/** Casillas que abre una arcología (ocupa una: el mundo gana ARCO_SLOTS − 1). */
export const ARCO_SLOTS = 3;
export const CAT_NAME: Record<InstDef['cat'], string> = {
  get poblacion() { return L('Población', 'Population'); },
  get extraccion() { return L('Extracción', 'Extraction'); },
  get industria() { return L('Industria', 'Industry'); },
  get ciencia() { return L('Ciencia', 'Science'); },
  get logistica() { return L('Logística', 'Logistics'); },
  get moral() { return L('Moral', 'Morale'); },
};
// todo a escala ×100 (recursos, producción, consumo, mano de obra)
for (const d of Object.values(INST)) {
  d.cost = x100(d.cost);
  d.labor *= ECO;
  const o = d.out;
  d.out = (b, l) => x100(o(b, l));
  const e = d.eats;
  if (e) d.eats = (l) => x100(e(l));
  const w = d.workers;
  if (w) d.workers = (b, l) => w(b, l) * ECO;
}
export const maxLvl = (k: InstKind) => INST[k].max ?? 3;
/** Huecos de construcción de un cuerpo según su tamaño. */
export const INHOSPITO_SLOTS = 3;
/** En un mundo inhóspito solo se levantan minas, extracción y ciencia (hasta que se terraforme). */
export const inhospitoAllows = (b: Body, k: InstKind) => !inhospito(b) || INST[k].cat === 'extraccion' || INST[k].cat === 'ciencia';
export function slotsOf(b: Body, g?: GState, sys?: string): number {
  const arco = g && sys ? instOf(g, sys, b.id).filter((i) => i.k === 'arcologia').length * ARCO_SLOTS : 0;
  return slotsBase(b) + arco;
}
function slotsBase(b: Body): number {
  if (b.kind === 'anomalia') return 2;
  if (b.kind === 'estacion') return 4;
  if (b.kind === 'asteroides') return 2; // un cinturón de asteroides: dos explotaciones
  if (b.kind !== 'planeta') return 6; // gigantes gaseosos
  // un mundo inhóspito (habitabilidad < 35 %) solo admite 3 explotaciones hasta que se terraforme
  if (inhospito(b)) return INHOSPITO_SLOTS;
  // de 6 a 20 en un mundo habitable, según tamaño y habitabilidad
  const size = Math.max(0, Math.min(1, (b.size - 3) / 5));
  return Math.max(6, Math.min(20, 6 + Math.round(14 * size * Math.min(1, b.habit / 80))));
}
/** Turnos de obra de un nivel (las carreteras del sistema acortan). */
export const buildTurns = (g: GState, sys: string, lvl: number) => Math.max(1, 1 + lvl - Math.floor(roadsOf(g, sys) / 2));
export const MAX_LVL = 3; // (lo usaba la interfaz antigua)
export const SAFE_LANE = 3; // Amenaza máxima de una ruta para que la red interna funcione sin convoyes
const COLONIZE_BASE: Bag = x100({ alimentos: 5, agua: 5, ceramita: 5 });
/** Cada sistema más cuesta más: un imperio grande es difícil de sostener. */
export const colonizeCost = (g: GState): Bag => {
  const k = 1 + mineCount(g) * 0.35;
  return Object.fromEntries(Object.entries(COLONIZE_BASE).map(([r_, v]) => [r_, Math.round((v ?? 0) * k)])) as Bag;
};
export const colonizeLabor = (g: GState) => (2 + Math.floor(mineCount(g) / 3)) * ECO;
const mineCount = (g: GState) => galaxy(g).systems.filter((s) => ownerOf(g, s.id) === 'anarquia').length;

// ───────── estado de la economía (dentro de GState) ─────────
interface Eco {
  inst: Record<string, Inst[]>; // "sistema:cuerpo" → instalaciones
  stock: Record<string, Bag>; // almacén de cada sistema sin conexión
  labor: number; // mano de obra libre
  income?: Bag; // lo que llegó a la reserva el último turno
  queue?: Job[]; // obras en marcha
  surveyed?: string[]; // sistemas prospectados por sondas o naves científicas
  orders?: Record<string, Bag>; // materiales pedidos por convoy para obras de cada sector
  next?: number;
}
export interface Job {
  id: string;
  operation?: string;
  sys: string;
  body: string;
  k: InstKind;
  lvl: number;
  left: number;
  total: number;
  slot?: number; // mejora del edificio de ese hueco (sin hueco: edificio nuevo)
  acc?: number; // avance extra acumulado por la tecnología de construcción
  wait?: Bag; // 📦 encargada sin materiales: lo que cuesta y aún no se ha pagado (los convoyes lo traen; al llegar, se paga y arranca)
}
export function eco(g: GState): Eco {
  const e = g as GState & { eco?: Eco };
  e.eco ??= { inst: {}, stock: {}, labor: 0 };
  return e.eco;
}
const key = (sys: string, body: string) => `${sys}:${body}`;
const hashN = (a: number, s_: string) => {
  let h = a >>> 0;
  for (let i = 0; i < s_.length; i++) h = Math.imul(h ^ s_.charCodeAt(i), 2654435761) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
// ───────── prospección: hasta que una sonda o una nave científica no estudia un sistema, no sabes qué se puede construir ─────────
/** Sistemas prospectados (al cargar una partida vieja, los tuyos ya lo están). */
export function surveyedList(g: GState): string[] {
  const l = (eco(g).surveyed ??= galaxy(g)
    .systems.filter((s) => ownerOf(g, s.id) === 'anarquia')
    .map((s) => s.id));
  // tus mundos se conocen al dedillo: lo conquistado sin sondear queda sondeado al pasar a tus manos
  for (const id in g.owner) if (g.owner[id] === 'anarquia' && !l.includes(id)) l.push(id);
  return l;
}
export const isSurveyed = (g: GState, sys: string) => surveyedList(g).includes(sys);
/** Anomalía disforme oculta en un mundo inhóspito o un asteroide (fija para la semilla). */
export const warpRaw = (g: GState, sys: string, b: Body) => (inhospito(b) || b.kind === 'asteroides') && hashN(g.seed ^ 0xa11e, `${sys}:${b.id}`) < 0.22;
/** ¿Se ha detectado una anomalía disforme en ese cuerpo? */
export const warpSpot = (g: GState, sys: string, b: Body) => isSurveyed(g, sys) && warpRaw(g, sys, b);
/** Una sonda o una nave científica prospecta el sistema: recursos de cada mundo y anomalías disformes. */
export function survey(g: GState, sys: string, by: string, notes: string[]) {
  const list = surveyedList(g);
  if (list.includes(sys)) return;
  list.push(sys);
  const s = galaxy(g).byId[sys];
  const warp = s.bodies.filter((b) => warpRaw(g, sys, b));
  if (warp.length)
    notes.push(
      L(
        `🔮 ${by} detecta una anomalía disforme en ${warp.map((b) => b.name).join(' y ')} (${s.name}): allí se puede levantar un centro de investigación disforme.`,
        `🔮 ${by} detects a warp anomaly at ${warp.map((b) => b.name).join(' & ')} (${s.name}): you can build a warp research hub there.`,
      ),
    );
}
// ───────── almacenes y necesidades de cada sector ─────────
/** Lo que se puede levantar en un sector sin colonia (puesto de avanzada). */
export const OUTPOST_KINDS: InstKind[] = ['mina', 'oro', 'diamantes', 'agua', 'gas', 'prospeccion', 'carreteras', 'silo', 'laboratorio', 'estacion'];
/** Lo que la nave de construcción puede levantar junto a una atalaya (sistema libre vigilado): prospecciones mineras y puestos de investigación. */
export const WATCH_KINDS: InstKind[] = ['mina', 'oro', 'diamantes', 'prospeccion', 'laboratorio'];
/** ¿Trabaja este sistema para ti? Tus sectores y los sistemas libres con atalaya. */
export const worksHere = (g: GState, sys: string) => ownerOf(g, sys) === 'anarquia' || (ownerOf(g, sys) === 'libre' && !!lg(g).watch[sys]);
export const CAP_CAPITAL = 400 * ECO;
export const CAP_COLONY = 80 * ECO;
export const CAP_OUTPOST = 40 * ECO;
export const SILO_CAP = 100 * ECO;
/** Máximo que guarda el almacén del sector de cada recurso. */
export function capOf(g: GState, sys: string): number {
  let silo = 0;
  for (const [k, list] of Object.entries(eco(g).inst)) if (k.startsWith(`${sys}:`)) for (const i of list) if (i.k === 'silo') silo += i.lvl;
  return (sys === galaxy(g).home ? CAP_CAPITAL : hasColony(g, sys) ? CAP_COLONY : CAP_OUTPOST) + silo * SILO_CAP;
}
/** Mete recursos en el almacén del sector (el oro va al tesoro común). Devuelve lo que no cupo y se perdió. */
export function putAt(g: GState, sys: string, k: GRes, n: number): number {
  if (n <= 0) return 0;
  if (GLOBAL_RES.includes(k)) return ((g.res[k] = (g.res[k] ?? 0) + n), 0);
  const st = stockOf(g, sys);
  const cap = capOf(g, sys);
  const room = Math.max(0, cap - (st[k] ?? 0));
  st[k] = (st[k] ?? 0) + Math.min(room, n);
  return n - Math.min(room, n);
}
/** Saca recursos del almacén del sector (el oro, del tesoro). Devuelve lo que faltó. */
export function takeAt(g: GState, sys: string, k: GRes, n: number): number {
  const st = GLOBAL_RES.includes(k) ? g.res : stockOf(g, sys);
  const take = Math.min(n, st[k] ?? 0);
  st[k] = (st[k] ?? 0) - take;
  return n - take;
}
/** Lo que consume el sector por turno (las atalayas también comen). */
export function eatsOf(g: GState, sys: string): Bag {
  if (ownerOf(g, sys) === 'anarquia') return sysOutput(g, galaxy(g).byId[sys]).eats;
  if (!worksHere(g, sys)) return {};
  // la guarnición de la atalaya y lo que consuman sus obras
  const out: Bag = { ...WATCH_SUPPLY };
  for (const [k, v] of Object.entries(sysOutput(g, galaxy(g).byId[sys]).eats)) out[k as GRes] = (out[k as GRes] ?? 0) + (v ?? 0);
  return out;
}
/** Turnos de consumo con los que llega una colonia nueva: después dependerá de los convoyes. */
export const COLONY_AUTONOMY = 8;
export const RESERVE_TURNS = 14; // turnos de consumo que un sector quiere tener guardados
/** Reserva para obras que un sector sin capital quiere tener a mano (los convoyes se la llevan). */
const BUILD_STOCK = (g: GState, sys: string): Bag => (!worksHere(g, sys) ? {} : hasColony(g, sys) ? x100({ ceramita: 30, explosivos: 6, armas: 4, bienes: 4 }) : x100({ ceramita: 15, explosivos: 4 }));
/** Cuánto quiere tener un sector de un recurso (la capital lo acepta todo hasta llenar sus almacenes). */
export function wantOf(g: GState, sys: string, k: GRes): number {
  if (GLOBAL_RES.includes(k)) return 0;
  if (sys === galaxy(g).home) return capOf(g, sys);
  // atalayas y puestos de avanzada no necesitan que les lleven nada (solo lo que pidas para una obra): solo las colonias
  if (!hasColony(g, sys)) return Math.min(capOf(g, sys), ordersAt(g, sys)[k] ?? 0);
  return Math.min(capOf(g, sys), (eatsOf(g, sys)[k] ?? 0) * (RESERVE_TURNS + 2) + (BUILD_STOCK(g, sys)[k] ?? 0) + (ordersAt(g, sys)[k] ?? 0));
}
/** Materiales que un sector ha pedido por convoy para sus obras (se suman a lo que quiere tener). */
export const ordersAt = (g: GState, sys: string): Bag => (eco(g).orders ??= {})[sys] ?? {};
/** Pide por convoy lo que falta para una obra: el sector lo querrá tener hasta que la encargues. */
export function requestBuild(sys: string, bodyId: string, k: InstKind, slot?: number): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const b = galaxy(g).byId[sys].bodies.find((x) => x.id === bodyId)!;
  const why = buildBlock(g, sys, b, k, slot, true);
  if (why) return why;
  const lvl = slot !== undefined ? instOf(g, sys, bodyId)[slot].lvl + 1 : 1;
  const cost = levelCost(INST[k], lvl);
  const o = ((eco(g).orders ??= {})[sys] ??= {});
  for (const [r, v] of Object.entries(cost)) o[r as GRes] = Math.max(o[r as GRes] ?? 0, v ?? 0);
  save();
  return null;
}
export function cancelOrders(sys: string) {
  const g = gstate();
  if (!g) return;
  delete (eco(g).orders ??= {})[sys];
  save();
}
/** Cuánto le sobra a un sector de un recurso (lo que pueden llevarse los convoyes). */
export function spareOf(g: GState, sys: string, k: GRes): number {
  if (GLOBAL_RES.includes(k)) return 0;
  const have = stockOf(g, sys)[k] ?? 0;
  // un sector solo suelta lo que pasa de lo que quiere tener (así los convoyes no llevan y traen lo mismo)
  const keep = sys === galaxy(g).home ? (eatsOf(g, sys)[k] ?? 0) * 5 + 5 * ECO : wantOf(g, sys, k);
  return Math.max(0, have - keep);
}
/** Balance de un sector: almacén, capacidad, entradas y salidas, y cuántos turnos aguanta cada recurso que baja. */
export function sysFlow(g: GState, sys: string) {
  const own = ownerOf(g, sys) === 'anarquia';
  const o = own ? sysOutput(g, galaxy(g).byId[sys]) : { out: {} as Bag, eats: eatsOf(g, sys), workers: 0 };
  const stock = stockOf(g, sys);
  const rows = GRES.filter((k) => !GLOBAL_RES.includes(k)).map((k) => {
    const net = (o.out[k] ?? 0) - (o.eats[k] ?? 0);
    const have = Math.round(stock[k] ?? 0);
    return { k, have, out: o.out[k] ?? 0, eats: o.eats[k] ?? 0, net, runway: net < 0 ? Math.floor(have / -net) : null, want: wantOf(g, sys, k) };
  });
  return { rows, cap: capOf(g, sys), workers: o.workers };
}
/** Sectores con algún recurso a punto de agotarse (para las alertas). */
export function shortages(g: GState): { sys: string; k: GRes; runway: number }[] {
  const out: { sys: string; k: GRes; runway: number }[] = [];
  for (const s of galaxy(g).systems) {
    if (!worksHere(g, s.id)) continue;
    for (const r of sysFlow(g, s.id).rows) if (r.runway !== null && r.runway <= 5) out.push({ sys: s.id, k: r.k, runway: r.runway });
  }
  return out.sort((a, b) => a.runway - b.runway);
}
/** ¿Tiene ese cuerpo una colonia (o la tendrá)? Los mundos colonizados construyen con su propia infraestructura. */
export const hasOwnInfra = (g: GState, sys: string, body: string) => instOf(g, sys, body).some((i) => i.k === 'colonia');
/** ¿Esta obra necesita una nave de construcción en órbita? */
export const needsShip = (g: GState, j: { sys: string; body: string }) => !hasOwnInfra(g, j.sys, j.body);
/** ¿Está parada esta obra por falta de nave de construcción? Cada nave lleva una sola obra de un mundo sin colonia. */
export const jobStalled = (g: GState, j: Job) => needsShip(g, j) && !jobWaiting(g, j) && !jobHelpers(g, j.sys).has(j);
/** ¿Espera turno? Cada planeta (o cuerpo) levanta un solo edificio a la vez: el resto aguarda en cola. */
export const jobWaiting = (g: GState, j: Job) => !!j.wait || queueOf(g).find((x) => x.sys === j.sys && x.body === j.body && !x.wait) !== j;
/** 📦 ¿Espera materiales? (encargada sin tenerlos en el almacén del sector) */
export const jobNoMat = (j: Job) => !!j.wait;
/** Suma (o resta, con k = −1) a lo pedido por convoy para las obras de un sector. */
function addOrder(g: GState, sys: string, bag: Bag, k = 1) {
  const o = ((eco(g).orders ??= {})[sys] ??= {});
  for (const [r, v] of Object.entries(bag)) o[r as GRes] = Math.max(0, (o[r as GRes] ?? 0) + (v ?? 0) * k);
  if (!Object.values(o).some((v) => v)) delete eco(g).orders![sys];
}
/** Las obras que esperaban materiales y ya los tienen en su almacén: se pagan y arrancan (por orden de cola). */
export function fundJobs(g: GState, notes: string[]) {
  const gal = galaxy(g);
  for (const j of queueOf(g)) {
    if (!j.wait || !canPayAt(g, j.sys, j.wait)) continue;
    payAt(g, j.sys, j.wait);
    if (j.sys !== gal.home) addOrder(g, j.sys, j.wait, -1);
    delete j.wait;
    const b = gal.byId[j.sys].bodies.find((x) => x.id === j.body);
    notes.push(L(`📦 Ya están los materiales: empiezan las obras de ${INST[j.k].sign} ${INST[j.k].name} en ${b?.name ?? gal.byId[j.sys].name}.`, `📦 Materials are in: work begins on ${INST[j.k].sign} ${INST[j.k].name} at ${b?.name ?? gal.byId[j.sys].name}.`));
  }
}
/** Puesto en la cola de su planeta (0 = en obras). */
export const jobPlace = (g: GState, j: Job) =>
  queueOf(g)
    .filter((x) => x.sys === j.sys && x.body === j.body)
    .indexOf(j);
export const instOf = (g: GState, sys: string, body: string) => eco(g).inst[key(sys, body)] ?? [];
export const levelCost = (d: InstDef, lvl: number): Bag => Object.fromEntries(Object.entries(d.cost).map(([k, v]) => [k, (v ?? 0) * lvl])) as Bag;
export const queueOf = (g: GState) => (eco(g).queue ??= []);
export const jobsAt = (g: GState, sys: string, body?: string) => queueOf(g).filter((j) => j.sys === sys && (!body || j.body === body));
/** Naves de construcción paradas en un sistema (cada una lleva una obra a la vez). */
export const buildersAt = (g: GState, sys: string) =>
  ((g as GState & { fl?: { fleets: { at: string; prog: number; ships: Record<string, number | undefined> }[] } }).fl?.fleets ?? [])
    .filter((f) => f.at === sys && !f.prog)
    .reduce((a, f) => a + (f.ships.constructora ?? 0), 0);
/** Nivel de carreteras del sistema (el más alto de sus cuerpos). */
export function roadsOf(g: GState, sys: string): number {
  let m = 0;
  for (const [k, list] of Object.entries(eco(g).inst)) if (k.startsWith(`${sys}:`)) for (const i of list) if (i.k === 'carreteras') m = Math.max(m, i.lvl);
  return m;
}
/** 🛣 El centro logístico de una flota civil: el mejor de los sistemas que toca su ruta (o donde está). */
export function roadsFor(g: GState, f: { at: string; convoy?: { a: string; b: string; c?: string } }): number {
  return Math.max(roadsOf(g, f.at), ...(f.convoy ? [f.convoy.a, f.convoy.b, f.convoy.c].filter((x): x is string => !!x).map((x) => roadsOf(g, x)) : []));
}
/** Moral del sistema: edificios administrativos, de ocio, altares y coliseos. */
export function moralOf(g: GState, sys: string): number {
  let m = 0;
  for (const [k, list] of Object.entries(eco(g).inst)) if (k.startsWith(`${sys}:`)) for (const i of list) m += (INST[i.k].moral ?? 0) * i.lvl;
  return m + moralCiudadanos(g, sys); // 🏫 los ciudadanos ilustres que se criaron aquí
}
export function laborUsed(g: GState): number {
  let n = 0;
  for (const list of Object.values(eco(g).inst)) for (const i of list) n += INST[i.k].labor * i.lvl;
  return n;
}

/** Arranque: Roca Negra ya tiene su mina, su colonia, sus granjas y su extractor de agua. */
export function seedEconomy(g: GState) {
  const e = eco(g);
  const home = galaxy(g).home;
  e.inst[key(home, 'roca')] = [{ k: 'mina', lvl: 1 }];
  e.inst[key(home, 'nac')] = [
    { k: 'colonia', lvl: 1 },
    { k: 'granja', lvl: 1 },
    { k: 'agua', lvl: 1 },
    { k: 'centro', lvl: 1 }, // centro de investigación de base en la capital
  ];
  e.labor = 10 * ECO;
}

/** ¿Se puede construir (slot undefined) o mejorar (slot = índice del hueco) aquí? */
export function buildBlock(g: GState, sys: string, b: Body, k: InstKind, slot?: number, ignoreCost = false): string | null {
  const watch = ownerOf(g, sys) === 'libre' && !!lg(g).watch[sys];
  if (ownerOf(g, sys) !== 'anarquia' && !watch) return L('El sistema no es tuyo.', 'This system is not yours.');
  if (!isSurveyed(g, sys)) return L('Sin prospectar: manda una sonda o una nave científica para saber qué se puede construir aquí.', 'Unsurveyed: send a probe or science ship to see what can be built here.');
  if (isRebel(g, sys)) return L('El sector está en rebelión: no construye hasta que lo aplaques, lo reprimas o cumplas la agenda de su gobernador.', 'Sector in rebellion: cannot build until you appease, crush, or fulfill the governor’s agenda.');
  if (watch && !WATCH_KINDS.includes(k)) return L('Junto a una atalaya solo se levantan prospecciones mineras (estaciones mineras y prospección) y centros de investigación disformes.', 'At a watchtower you can only build mining stations, prospecting, and warp research hubs.');
  if (!watch && !hasColony(g, sys) && !OUTPOST_KINDS.includes(k)) return L('Sector sin colonizar (puesto de avanzada): solo estaciones mineras, prospección, logística, silos y centros disformes.', 'Uncolonized sector (outpost): only mining stations, prospecting, logistics, silos, and warp hubs.');
  const d = INST[k];
  // Turbotecnología: levantar uno nuevo pide su tecnología (lo ya construido se sigue ampliando)
  if (slot === undefined) {
    const lock = lockReason(g, `inst:${k}`);
    if (lock) return lock;
  }
  const have = instOf(g, sys, b.id);
  // 🍄 Hidroponía de la Colmena: una granja de hongos en un mundo inhóspito
  const fungi = k === 'granja' && inhospito(b) && unlocked(g, 'nuevo:granja_inhospita');
  if (fungi && slot === undefined && (have.some((i) => i.k === 'granja') || jobsAt(g, sys, b.id).some((j) => j.k === 'granja'))) return L('Un mundo inhóspito solo sostiene una granja de hongos: amplíala.', 'A barren world only supports one fungus farm: upgrade it.');
  // 🔬 Lectura del Empíreo: un laboratorio en cualquier mundo con colonia (sin anomalía rinde la mitad)
  const colonyLab = k === 'laboratorio' && have.some((i) => i.k === 'colonia') && unlocked(g, 'nuevo:lab_colonia');
  const why = fungi || colonyLab ? null : d.can(b, { warp: warpSpot(g, sys, b) });
  if (why) return why;
  if (slot === undefined && !fungi && !inhospitoAllows(b, k)) return L('Mundo inhóspito: hasta que se terraforme solo admite minas, extracción e investigación.', 'Inhospitable world: until terraformed it only takes mines, extraction, and research.');
  const jobs = jobsAt(g, sys, b.id);
  if (d.urban && !have.some((i) => i.k === 'colonia') && !jobs.some((j) => j.k === 'colonia')) return L('Necesita una colonia en este mundo.', 'Requires a colony on this world.');
  if (k === 'colonia' && slot === undefined && (have.some((i) => i.k === 'colonia') || jobs.some((j) => j.k === 'colonia'))) return L('Ya hay una colonia: amplíala.', 'Colony already exists: upgrade it.');
  if (k === 'carreteras' && slot === undefined && (have.some((i) => i.k === 'carreteras') || jobs.some((j) => j.k === 'carreteras'))) return L('Ya hay un complejo de carreteras: amplíalo.', 'Transit network already exists: upgrade it.');
  let lvl = 1;
  if (slot !== undefined) {
    const cur = have[slot];
    if (!cur || cur.k !== k) return L('Ese hueco ha cambiado.', 'That slot has changed.');
    if (jobs.some((j) => j.slot === slot)) return L('Ya está en obras.', 'Already under construction.');
    lvl = cur.lvl + 1;
    if (lvl > maxLvl(k)) return L('Ya está al máximo.', 'Already at max level.');
    // 🏘 una colonia solo llega a nivel 3 con la Piedra Angular Colmenas sin Amo
    if (k === 'colonia' && lvl >= 3 && !unlocked(g, 'nuevo:colonia_n3')) return lockReason(g, 'nuevo:colonia_n3');
  } else if (have.length + jobs.filter((j) => j.slot === undefined).length >= slotsOf(b, g, sys)) return L(`No quedan huecos (${slotsOf(b, g, sys)} en este cuerpo).`, `No slots left (${slotsOf(b, g, sys)} on this body).`);
  if (eco(g).labor < d.labor) return L(`Necesitas ${fmt(d.labor)} de mano de obra libre.`, `Need ${fmt(d.labor)} free labor.`);
  if (ignoreCost) return null;
  const cost = levelCost(d, lvl);
  if (!canPayAt(g, sys, cost)) return lackAt(g, sys, cost);
  return null;
}
/** Lo que falta de un coste en el almacén de un sector (el oro, en el tesoro). */
export function lackBag(g: GState, sys: string, cost: Bag): Bag {
  const out: Bag = {};
  for (const [k, v] of Object.entries(cost)) {
    const have = (GLOBAL_RES.includes(k as GRes) ? g.res : stockOf(g, sys))[k as GRes] ?? 0;
    if ((v ?? 0) > have) out[k as GRes] = Math.ceil((v ?? 0) - have);
  }
  return out;
}
/** Encarga una obra: se paga ya y la levantan las naves de construcción del sistema, turno a turno. */
export function build(sys: string, bodyId: string, k: InstKind, slot?: number, saveWhenOrdered = true): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const b = galaxy(g).byId[sys].bodies.find((x) => x.id === bodyId)!;
  const why = buildBlock(g, sys, b, k, slot, true); // sin materiales también se encarga: espera a que lleguen
  if (why) return why;
  const e = eco(g);
  const lvl = slot !== undefined ? instOf(g, sys, bodyId)[slot].lvl + 1 : 1;
  const cost = levelCost(INST[k], lvl);
  // 📦 sin materiales en el almacén: entra en cola esperándolos (los convoyes los traen y, al llegar, se paga y arranca)
  const short = !canPayAt(g, sys, cost);
  if (short) {
    if (sys !== galaxy(g).home) addOrder(g, sys, cost);
  } else {
    payAt(g, sys, cost);
    // lo pedido por convoy para esta obra ya no hace falta
    const o = eco(g).orders?.[sys];
    if (o) {
      for (const [r, v] of Object.entries(cost)) o[r as GRes] = Math.max(0, (o[r as GRes] ?? 0) - (v ?? 0));
      if (!Object.values(o).some((v) => v)) delete eco(g).orders![sys];
    }
  }
  e.labor -= INST[k].labor;
  const t = buildTurns(g, sys, lvl);
  queueOf(g).push({ id: `j${(e.next = (e.next ?? 0) + 1)}`, sys, body: bodyId, k, lvl, left: t, total: t, ...(slot !== undefined ? { slot } : {}), ...(short ? { wait: cost } : {}) });
  log(g, 'sistema', L(`⚒ Encargado: ${INST[k].name}${lvl > 1 ? ` (nivel ${lvl})` : ''} en ${b.name}${short ? ' (esperando materiales)' : ''}.`, `⚒ Ordered: ${INST[k].name}${lvl > 1 ? ` (level ${lvl})` : ''} on ${b.name}${short ? ' (awaiting materials)' : ''}.`));
  if (saveWhenOrdered) save();
  const nu = queueOf(g).at(-1)!;
  if (short)
    return L(
      `Encargado en espera de materiales: faltan ${bagText(lackBag(g, sys, cost))} en el almacén de ${galaxy(g).byId[sys].name}. Cuando lleguen, se paga y empieza sola.`,
      `Ordered, awaiting materials: ${bagText(lackBag(g, sys, cost))} missing at ${galaxy(g).byId[sys].name}. Once delivered, it is paid and starts on its own.`,
    );
  if (needsShip(g, nu) && buildersAt(g, sys) && jobStalled(g, nu))
    return L(
      `Encargado, pero las naves de construcción de ${galaxy(g).byId[sys].name} ya están ocupadas (cada una levanta una sola obra en un mundo sin colonia): esta esperará a que una quede libre o llegue otra.`,
      `Ordered, but the construction ships at ${galaxy(g).byId[sys].name} are busy (each builds one job on an uncolonized world): this one will wait until one is free or another arrives.`,
    );
  return !needsShip(g, { sys, body: bodyId }) || buildersAt(g, sys)
    ? null
    : L(
        `Encargado, pero ${b.name} no tiene colonia y no hay ninguna nave de construcción en órbita de ${galaxy(g).byId[sys].name}: la obra no avanzará hasta que llegue una.`,
        `Ordered, but ${b.name} has no colony and no construction ship is orbiting ${galaxy(g).byId[sys].name}: construction will wait until one arrives.`,
      );
}
/** Cancela una obra: se devuelve la mitad de lo pagado y los trabajadores. */
/** Cambia la prioridad de una obra: la intercambia con la obra anterior (−1) o siguiente (+1) del mismo sistema. */
export function moveJob(id: string, dir: -1 | 1): void {
  const g = gstate();
  if (!g) return;
  const q = queueOf(g);
  const i = q.findIndex((j) => j.id === id);
  if (i < 0) return;
  let k = i + dir;
  while (k >= 0 && k < q.length && q[k].sys !== q[i].sys) k += dir;
  if (k < 0 || k >= q.length) return;
  [q[i], q[k]] = [q[k], q[i]];
  save();
}
/** Anula una obra: sin pagar no hay nada que devolver; pagada, se devuelve la mitad del coste. */
export function dropJob(g: GState, j: Job) {
  if (j.wait) {
    if (j.sys !== galaxy(g).home) addOrder(g, j.sys, j.wait, -1);
  } else payAt(g, j.sys, Object.fromEntries(Object.entries(levelCost(INST[j.k], j.lvl)).map(([k, v]) => [k, -Math.floor((v ?? 0) / 2)])));
  eco(g).labor += INST[j.k].labor;
  eco(g).queue = queueOf(g).filter((x) => x !== j);
}
export function cancelJob(id: string) {
  const g = gstate();
  if (!g) return;
  const j = queueOf(g).find((x) => x.id === id);
  if (!j) return;
  dropJob(g, j);
  save();
}
/** Coloca un edificio al frente del cuerpo y desplaza los huecos que las mejoras en cola tienen apuntados. */
export function foundInstall(g: GState, sys: string, bodyId: string, inst: Inst) {
  (eco(g).inst[key(sys, bodyId)] ??= []).unshift(inst);
  for (const j of queueOf(g)) if (j.sys === sys && j.body === bodyId && j.slot !== undefined) j.slot += 1;
}
/** Quita un edificio: las mejoras que lo apuntaban se cancelan (con reembolso parcial) y las demás se recolocan. */
export function removeInstall(g: GState, sys: string, bodyId: string, inst: Inst, notes: string[] = []) {
  const e = eco(g);
  const list = e.inst[key(sys, bodyId)] ?? [];
  const at = list.indexOf(inst);
  if (at < 0) return;
  e.inst[key(sys, bodyId)] = list.filter((i) => i !== inst);
  for (const j of [...queueOf(g)]) {
    if (j.sys !== sys || j.body !== bodyId || j.slot === undefined) continue;
    if (j.slot === at) {
      dropJob(g, j);
      notes.push(L(`⚒ Cancelada la mejora de ${INST[j.k].name}: el edificio ya no existe (se devuelve la mitad de lo pagado).`, `⚒ ${INST[j.k].name} upgrade cancelled: the building is gone (half of what was paid is refunded).`));
    } else if (j.slot > at) j.slot -= 1;
  }
}
/** Avanza las obras: cada nave de construcción del sistema trabaja en una. */
/** Avance extra por cada nave de construcción que ayuda en una obra (2 ayudantes = el doble de rápido). */
export const HELP_SPEED = 0.5;
export const HELP_MAX = 2;
/** Reparte las naves sobrantes entre las obras en curso (por orden de cola). */
export function helpersFor(jobs: number, spare: number): number[] {
  const h = Array<number>(jobs).fill(0);
  for (let r = 0; r < HELP_MAX && spare > 0; r++) for (let i = 0; i < jobs && spare > 0; i++, spare--) h[i]++;
  return h;
}
/** Naves que ayudan a cada obra activa del sistema ahora mismo (para la interfaz). */
function assignJobHelpers(g: GState, sys: string, jobs: Job[]): Map<Job, number> {
  const first = new Map<string, Job>();
  for (const x of jobs) if (!x.wait && !first.has(x.body)) first.set(x.body, x);
  const active = [...first.values()];
  const n = buildersAt(g, sys);
  const ship = active.filter((x) => needsShip(g, x)).slice(0, n);
  const work = [...active.filter((x) => !needsShip(g, x)), ...ship];
  const help = helpersFor(work.length, n - ship.length);
  return new Map(work.map((j, i) => [j, help[i]]));
}
export const jobHelpers = (g: GState, sys: string) => assignJobHelpers(g, sys, jobsAt(g, sys));

function stepJob(j: Job, extra: number, help: number) {
  j.acc = (j.acc ?? 0) + Math.max(-0.5, extra) + HELP_SPEED * help;
  let d = 1;
  if (j.acc >= 1) ((j.acc -= 1), (d = 2));
  else if (j.acc <= -1) ((j.acc += 1), (d = 0));
  j.left -= d;
}

/** Solo obras financiadas, con los constructores y bonificaciones actuales. */
export function jobTiming(g: GState, target: Job, newJob = false) {
  if (target.wait || !worksHere(g, target.sys)) return null;
  let jobs = jobsAt(g, target.sys).filter((j) => !j.wait).map((j) => ({ ...j }));
  const wanted = newJob ? { ...target } : jobs.find((j) => j.id === target.id);
  if (!wanted) return null;
  if (newJob) jobs.push(wanted);
  const extra = statMult(g, 'construccion', { sys: target.sys }) - 1;
  let wait: number | undefined;
  for (let turn = 0; turn < 120; turn++) {
    const active = assignJobHelpers(g, target.sys, jobs);
    if (!active.size) return null;
    for (const [j, help] of active) {
      if (j === wanted) wait ??= turn;
      stepJob(j, extra, help);
    }
    if (wanted.left <= 0) return { wait: wait ?? 0, finish: turn + 1 };
    jobs = jobs.filter((j) => j.left > 0);
  }
  return null;
}

function advanceJobs(g: GState, notes: string[]) {
  fundJobs(g, notes);
  const bySys: Record<string, Job[]> = {};
  for (const j of queueOf(g)) (bySys[j.sys] ??= []).push(j);
  const done: Job[] = [];
  for (const [sys, jobs] of Object.entries(bySys)) {
    if (!worksHere(g, sys)) continue;
    // un solo edificio a la vez por planeta; los mundos con colonia construyen solos y el resto, una obra por nave de construcción
    const extra = statMult(g, 'construccion', { sys }) - 1;
    for (const [j, help] of assignJobHelpers(g, sys, jobs)) {
      stepJob(j, extra, help);
      if (j.left <= 0) done.push(j);
    }
  }
  finishJobs(g, done, notes);
}
/** Termina esas obras: el edificio queda levantado (o mejorado) y sale de la cola. */
export function finishJobs(g: GState, done: Job[], notes: string[]) {
  const gal = galaxy(g);
  for (const j of done) {
    const list = (eco(g).inst[key(j.sys, j.body)] ??= []);
    const cur = j.slot !== undefined ? list[j.slot] : undefined;
    if (cur && cur.k === j.k) cur.lvl = j.lvl;
    else list.push({ k: j.k, lvl: 1 });
    completeMilestone(g, j.operation);
    const b = gal.byId[j.sys].bodies.find((x) => x.id === j.body);
    notes.push(L(`⚒ Terminada: ${INST[j.k].sign} ${INST[j.k].name}${j.lvl > 1 ? ` nivel ${j.lvl}` : ''} en ${b?.name ?? gal.byId[j.sys].name}.`, `⚒ Finished: ${INST[j.k].sign} ${INST[j.k].name}${j.lvl > 1 ? ` level ${j.lvl}` : ''} at ${b?.name ?? gal.byId[j.sys].name}.`));
    log(g, 'sistema', L(`⚒ ${INST[j.k].name}${j.lvl > 1 ? ` (nivel ${j.lvl})` : ''} terminada en ${b?.name}.`, `⚒ ${INST[j.k].name}${j.lvl > 1 ? ` (level ${j.lvl})` : ''} finished on ${b?.name}.`));
  }
  eco(g).queue = queueOf(g).filter((j) => !done.includes(j));
  completarObrasGobierno(g, done);
}
/** Desmantelar el edificio de un hueco: los trabajadores vuelven, los materiales no. */
export function demolish(sys: string, bodyId: string, slot: number) {
  const g = gstate();
  if (!g) return;
  const e = eco(g);
  const list = e.inst[key(sys, bodyId)] ?? [];
  const cur = list[slot];
  if (!cur || jobsAt(g, sys, bodyId).some((j) => j.slot !== undefined)) return;
  e.labor += INST[cur.k].labor * cur.lvl;
  e.inst[key(sys, bodyId)] = list.filter((_, i) => i !== slot);
  save();
}

// ───────── red interna y producción ─────────
/** Sistemas tuyos unidos a Roca Negra por sistemas tuyos y rutas seguras (Amenaza 3 o menos): lo que producen llega
 * directo a la reserva. Más allá, en la zona muerta, hacen falta convoyes. */
export function network(g: GState): Set<string> {
  const gal = galaxy(g);
  const seen = new Set<string>();
  if (ownerOf(g, gal.home) !== 'anarquia') return seen;
  const q = [gal.home];
  seen.add(gal.home);
  while (q.length) {
    const x = q.pop()!;
    for (const l of gal.adj[x]) {
      const o = other(l, x);
      if (l.kind !== 'salto' && l.danger <= safeLane(g) && !seen.has(o) && ownerOf(g, o) === 'anarquia') {
        seen.add(o);
        q.push(o);
      }
    }
  }
  return seen;
}
/** Sectores con un relé de transporte terminado unidos al almacén central (si Roca Negra tiene relé o algún relé está en tu red). */
export function relayLinked(g: GState): string[] {
  const relays = (g as GState & { mega?: { relays: Record<string, { left: number }> } }).mega?.relays ?? {};
  const ready = Object.keys(relays).filter((id) => relays[id].left === 0 && ownerOf(g, id) === 'anarquia');
  if (!ready.length) return [];
  const home = galaxy(g).home;
  const net = network(g);
  return ready.includes(home) || ready.some((id) => net.has(id)) ? ready.filter((id) => id !== home) : [];
}
/** Cada turno: lo que sobra en los sectores con relé va a Roca Negra; lo que les falta sale de allí. Devuelve la carga movida. */
export function relaySync(g: GState): number {
  const home = galaxy(g).home;
  let moved = 0;
  for (const sys of relayLinked(g)) {
    const st = stockOf(g, sys);
    for (const k of GRES) {
      if (GLOBAL_RES.includes(k)) continue;
      const out = spareOf(g, sys, k);
      if (out > 0) {
        const lost = putAt(g, home, k, out);
        st[k] = (st[k] ?? 0) - (out - lost);
        moved += out - lost;
      }
      const need = Math.max(0, wantOf(g, sys, k) - (st[k] ?? 0));
      const take = Math.min(need, spareOf(g, home, k));
      if (take > 0) {
        g.res[k] = (g.res[k] ?? 0) - take;
        st[k] = (st[k] ?? 0) + take;
        moved += take;
      }
    }
  }
  return Math.round(moved);
}
const add = (into: Bag, b: Bag, k = 1) => {
  for (const [r_, v] of Object.entries(b)) into[r_ as GRes] = (into[r_ as GRes] ?? 0) + (v ?? 0) * k;
};

/** Lo que produce y consume un sistema por turno. */
export function sysOutput(g: GState, s: Sys): { out: Bag; eats: Bag; workers: number } {
  const out: Bag = {};
  const eats: Bag = {};
  let workers = 0;
  for (const b of s.bodies) {
    const list = instOf(g, s.id, b.id);
    const proc = list.filter((i) => i.k === 'procesado').reduce((a, i) => a + i.lvl, 0);
    const pros = list.filter((i) => i.k === 'prospeccion').reduce((a, i) => a + i.lvl, 0);
    for (const i of list) {
      const d = INST[i.k];
      const o = d.out(b, i.lvl);
      const bm = budgetMult(g, d.cat);
      for (const r of Object.keys(o) as GRes[]) o[r] = Math.round((o[r] ?? 0) * bm);
      if (i.k === 'granja' && proc && o.alimentos) o.alimentos = Math.round(o.alimentos * (1 + 0.3 * proc));
      if (pros && (i.k === 'mina' || i.k === 'oro' || i.k === 'diamantes' || i.k === 'agua')) for (const r of Object.keys(o) as GRes[]) o[r] = Math.round((o[r] ?? 0) * (1 + 0.25 * pros));
      add(out, o);
      if (d.eats) add(eats, d.eats(i.lvl));
      if (d.workers) workers += d.workers(b, i.lvl);
    }
  }
  // carreteras (+5 %/nivel) y moral (+3 %/punto, hasta +30 %)
  // ✊ y lo que nadie posee y todos trabajan: los ciudadanos ilustres del mundo y la arenga del Rey a la Asamblea
  const k_ = (1 + 0.05 * roadsOf(g, s.id) + Math.min(0.3, 0.03 * moralOf(g, s.id)) + prodCiudadanos(g, s.id) + arengaPct(g) - huelgaPct(g)) * govMult(g, s.id);
  for (const k of Object.keys(out) as GRes[]) out[k] = Math.round((out[k] ?? 0) * prodMult(k, g, s.id) * sysProdMult(g, s.id, k) * k_);
  return { out, eats, workers };
}

export const hasColony = (g: GState, sys: string) => Object.entries(eco(g).inst).some(([k, l]) => k.startsWith(`${sys}:`) && l.some((i) => i.k === 'colonia'));
/** Lo que consume un sistema por turno (para cargar los convoyes de vuelta). */
export function isolatedEats(g: GState, sys: string): Bag {
  if (!worksHere(g, sys)) return {};
  return sysOutput(g, galaxy(g).byId[sys]).eats;
}
/** Resumen de la economía para la interfaz y para Circe: la barra muestra Roca Negra (y el oro, que es tesoro común). */
/** 🪙 Tesoro de las comunas: diezmos voluntarios y contrabando, oro de base cada jornada (crece con cada sistema del Rey). */
export const tesoroComunas = (g: GState) => Math.round((3 + 0.5 * Math.max(0, galaxy(g).systems.filter((s) => ownerOf(g, s.id) === 'anarquia').length - 1)) * ECO);
export function economy(g: GState) {
  const net = network(g);
  const gal = galaxy(g);
  const income: Bag = {};
  const stranded: Bag = {}; // lo guardado en los demás sectores
  const eats: Bag = {};
  let workers = ECO; // los voluntarios que llegan a Roca Negra cada turno
  for (const s of gal.systems) {
    if (!worksHere(g, s.id)) continue;
    const o = sysOutput(g, s);
    const cap = s.id === gal.home;
    for (const k of GRES) {
      if (cap || GLOBAL_RES.includes(k)) {
        if (o.out[k]) income[k] = (income[k] ?? 0) + (o.out[k] ?? 0);
        if (o.eats[k]) eats[k] = (eats[k] ?? 0) + (o.eats[k] ?? 0);
      }
    }
    if (!cap) for (const [k, v] of Object.entries(eco(g).stock[s.id] ?? {})) if (!GLOBAL_RES.includes(k as GRes)) stranded[k as GRes] = (stranded[k as GRes] ?? 0) + (v ?? 0);
    workers += o.workers;
  }
  income.oro = (income.oro ?? 0) + tesoroComunas(g);
  const net_: Bag = {};
  for (const k of GRES) {
    const v = (income[k] ?? 0) - (eats[k] ?? 0);
    if (v) net_[k] = v;
  }
  // el oro también paga sueldos, flotas y tropas según el presupuesto del Gobierno
  const upkeep = upkeepOf(g).total;
  if (upkeep) net_.oro = (net_.oro ?? 0) - upkeep;
  workers = Math.round(workers * workersMult(g)) + workersFlat(g);
  return { income, stranded, eats, net: net_, upkeep, workers, laborFree: eco(g).labor, laborUsed: laborUsed(g), network: net };
}

/** Fin de turno: cada sector produce y come de su propio almacén; el oro va al tesoro común. Devuelve notas. */
export function economyTurn(g: GState): string[] {
  const notes: string[] = [];
  const e = eco(g);
  advanceJobs(g, notes);
  const gal = galaxy(g);
  // lo que antes entregaban los convoyes como «suministros» pasa al almacén del sector
  const lgSt = lg(g);
  for (const [sys, bag] of Object.entries(lgSt.store)) for (const [k, v] of Object.entries(bag)) putAt(g, sys, k as GRes, v ?? 0);
  lgSt.store = {};
  const got: Bag = {};
  const full: string[] = [];
  let workers = ECO;
  for (const s of gal.systems) {
    if (!worksHere(g, s.id)) continue;
    const o = sysOutput(g, s);
    let lost = 0;
    for (const [k, v] of Object.entries(o.out)) lost += putAt(g, s.id, k as GRes, v ?? 0);
    if (lost > 0) full.push(s.name);
    if (s.id === gal.home) add(got, o.out);
    else if (o.out.oro) add(got, { oro: o.out.oro });
    const miss: GRes[] = [];
    for (const [k, v] of Object.entries(o.eats)) if (takeAt(g, s.id, k as GRes, v ?? 0) > 0) miss.push(k as GRes);
    workers += miss.some((k) => k === 'alimentos' || k === 'agua') ? Math.floor(o.workers / 2) : o.workers;
    if (hasColony(g, s.id)) civilTurn(g, s.id, miss, notes);
    else lgSt.short[s.id] = miss;
  }
  // 🪙 el tesoro de las comunas llega a Roca Negra
  const tes = tesoroComunas(g);
  putAt(g, gal.home, 'oro', tes);
  add(got, { oro: tes });
  // red de relés: los sectores con relé envían lo que sobra a Roca Negra y reciben de allí lo que les falta
  const moved = relaySync(g);
  if (moved) notes.push(L(`🛰 La red de relés mueve ${fmt(moved)} de carga entre tus sectores y Roca Negra.`, `🛰 Relay network moved ${fmt(moved)} cargo between your sectors and Black Rock.`));
  workers = Math.round(workers * workersMult(g)) + workersFlat(g);
  e.labor += workers;
  e.income = got;
  const gotText = bagText(Object.fromEntries(Object.entries(got).filter(([, v]) => v)) as Bag);
  notes.push(L(`🏭 Roca Negra produce: ${gotText || 'nada'} · 👥 +${workers} de mano de obra`, `🏭 Black Rock produces: ${gotText || 'nothing'} · 👥 +${workers} labor`));
  if (full.length) notes.push(L(`🛢 Almacenes llenos en ${full.join(', ')}: lo que no cabe se pierde. Construye silos o saca la carga con convoyes.`, `🛢 Full storage in ${full.join(', ')}: overflow is lost. Build silos or haul cargo out with convoys.`));
  for (const x of shortages(g)
    .filter((x) => x.runway <= 2)
    .slice(0, 3))
    notes.push(
      L(
        `⚠ A ${gal.byId[x.sys].name} ${x.runway ? `le quedan ${x.runway} turno${x.runway > 1 ? 's' : ''} de` : 'se le ha acabado el'} ${GRES_INFO[x.k].name.toLowerCase()}: ${x.sys === gal.home ? 'produce más o tráelo de otro sector' : 'mándale un convoy'}.`,
        `⚠ ${gal.byId[x.sys].name} ${x.runway ? `has ${x.runway} turn${x.runway > 1 ? 's' : ''} left of` : 'is out of'} ${GRES_INFO[x.k].name.toLowerCase()}: ${x.sys === gal.home ? 'produce more or import from another sector' : 'send a convoy'}.`,
      ),
    );
  return notes;
}

// ───────── expansión ─────────
/** Una flota parada en el sistema con al menos una nave colonia. */
export const colonyShipAt = (g: GState, sys: string, fleet?: string) =>
  (g as GState & { fl?: { fleets: { id: string; at: string; prog: number; ships: Record<string, number | undefined> }[] } }).fl?.fleets.find((f) => (!fleet || f.id === fleet) && f.at === sys && !f.prog && (f.ships.colonia ?? 0) > 0);
/** ¿Admite una colonia por su dueño? Sin dueño, o tuyo sin colonia (puesto de avanzada o enclave minero: la colonia lo asciende). */
export const colonyOpen = (g: GState, sys: string) => ownerOf(g, sys) === 'libre' || (ownerOf(g, sys) === 'anarquia' && !hasColony(g, sys));
/** ¿Es un sistema tuyo sin colonia (puesto de avanzada) que se puede ascender a colonia? */
export const outpostUpgrade = (g: GState, sys: string) => ownerOf(g, sys) === 'anarquia' && !hasColony(g, sys);
export function colonizeBlock(g: GState, sys: string, fleet?: string): string | null {
  const gal = galaxy(g);
  if (!colonyOpen(g, sys)) return L('Solo sistemas sin dueño o puestos de avanzada tuyos sin colonia.', 'Only unclaimed systems or your outposts without a colony.');
  const own = outpostUpgrade(g, sys);
  if (!own && !nearInfluence(g, sys)) return L('Tiene que estar a un salto de tu área de influencia (tus sistemas, atalayas o puestos de investigación).', 'Must be 1 jump from your area of influence (your systems, watchtowers or research posts).');
  if (!isSurveyed(g, sys)) return L('Sin prospectar: manda antes una sonda o una nave científica para saber si hay un mundo habitable.', 'Unsurveyed: send a probe or science ship first to check for a habitable world.');
  if (!gal.byId[sys].bodies.some(habitable)) return L('No hay ningún mundo habitable: para explotarlo, levanta un puesto de avanzada con una nave de construcción.', 'No habitable world: raise an outpost with a construction ship to exploit it.');
  if (!own && garrisonOf(g, sys) > 0) return L('Hay piratas en el sistema: habrá que limpiarlo por las armas (fase E).', 'Pirates are in the system: clear them by force first.');
  if (!colonyShipAt(g, sys, fleet)) return L('Necesitas una nave colonia parada en este sistema (se construye en el astillero).', 'Requires a colony ship stationed here (built at a shipyard).');
  return null;
}
export function colonize(sys: string, bodyId?: string, fleet?: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = colonizeBlock(g, sys, fleet);
  if (why) return why;
  // la nave colonia ya trae a los colonos y sus provisiones (se pagaron al construirla o comprarla): fundar no cuesta nada más
  const supplies = colonizeCost(g);
  const ship = colonyShipAt(g, sys, fleet)!;
  ship.ships.colonia = (ship.ships.colonia ?? 0) - 1;
  if (!ship.ships.colonia) delete ship.ships.colonia;
  const upgrade = outpostUpgrade(g, sys); // un puesto de avanzada tuyo: la colonia lo asciende y conserva sus estaciones
  g.owner[sys] = 'anarquia';
  refreshFog(g);
  // la nave colonia funda la colonia en el mundo más habitable; si no hay ninguno, queda como enclave minero
  const best =
    galaxy(g).byId[sys].bodies.find((b) => b.id === bodyId && habitable(b)) ??
    galaxy(g)
      .byId[sys].bodies.filter(habitable)
      .sort((a, b) => b.habit - a.habit)[0];
  if (best) foundInstall(g, sys, best.id, { k: 'colonia', lvl: 1 });
  // la expedición llega con sus provisiones: unos pocos turnos de autonomía; después, convoyes hasta que se autoabastezca
  for (const [k, v] of Object.entries(supplies)) putAt(g, sys, k as GRes, v ?? 0);
  for (const [k, v] of Object.entries(eatsOf(g, sys))) putAt(g, sys, k as GRes, Math.max(0, (v ?? 0) * COLONY_AUTONOMY - (stockOf(g, sys)[k as GRes] ?? 0)));
  log(
    g,
    'sistema',
    best && upgrade
      ? L(
          `⚑ Expedición colonial: colonia fundada en ${best.name}; el puesto de avanzada de ${galaxy(g).byId[sys].name} pasa a ser una colonia y conserva sus estaciones.`,
          `⚑ Colonial expedition: colony founded on ${best.name}; the outpost at ${galaxy(g).byId[sys].name} becomes a colony and keeps its stations.`,
        )
      : best
      ? L(
          `⚑ Expedición colonial: colonia fundada en ${best.name}; ${galaxy(g).byId[sys].name} es ahora un sistema libre.`,
          `⚑ Colonial expedition: colony founded on ${best.name}; ${galaxy(g).byId[sys].name} is now a free system.`,
        )
      : L(
          `⚑ ${galaxy(g).byId[sys].name} reclamado como enclave minero: no tiene mundos habitables, solo estaciones mineras con nave de construcción.`,
          `⚑ ${galaxy(g).byId[sys].name} claimed as a mining enclave: no habitable worlds, mining stations only via construction ship.`,
        ),
  );
  save();
  return null;
}

/** Instalaciones que tendría sentido construir en un cuerpo (para la interfaz). */
export const instOptions = (g: GState, sys: string, b: Body): InstKind[] =>
  (Object.keys(INST) as InstKind[]).filter(
    (k) =>
      (!INST[k].can(b, { warp: warpSpot(g, sys, b) }) && inhospitoAllows(b, k)) ||
      // con su tecnología: granja de hongos en un inhóspito y laboratorio en un mundo con colonia
      (k === 'granja' && inhospito(b) && unlocked(g, 'nuevo:granja_inhospita')) ||
      (k === 'laboratorio' && instOf(g, sys, b.id).some((i) => i.k === 'colonia') && unlocked(g, 'nuevo:lab_colonia')),
  );
export const bodyLabel = (b: Body) => (b.type ? PLANET_TYPES[b.type].name : b.kind);
export const resText = (b: Bag) =>
  Object.entries(b)
    .filter(([, v]) => v)
    .map(([k, v]) => `${(v ?? 0) > 0 ? '+' : ''}${v} ${GRES_INFO[k as GRes].sign}`)
    .join(' ');
