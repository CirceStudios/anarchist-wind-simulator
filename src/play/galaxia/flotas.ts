// 🚀 FLOTAS DE LA GRAN CRUZADA (fase D). Astilleros en mundos forja, volcánicos, mineros o asteroides ricos; tres
// tipos de nave (civiles, de transporte y de combate) que se agrupan en flotas visibles en el mapa y viajan por las
// rutas. Cada ruta usada sube la Amenaza según su alarma. Los convoyes civiles solo zarpan si su Armada (escolta)
// iguala el Nivel de Amenaza de la ruta. En la niebla vagan patrullas imperiales, t'au, orkas y piratas: solo las
// ves con tus sistemas, tus flotas o tus sondas. Si te cazan, batalla naval simulada (naval.ts), que luego puedes ver.
import { friendlyHop } from './influencia';
import { navalEdge } from './rivtec';
import { getLang, L } from '../../i18n';
import { afterNaval, fleetTpl, podsOf, sumBags, tplById, tplCost, xenoEdge } from './taller';
import { civilMult, navalResult } from './politica';
import { isSite, lg, pirateToll, supplyWant } from './logistica';
import { reportConvoyDelivery, reportConvoyRaid } from './intercom';
import { completeMilestone } from './hitosCirce';
import { gu, legionReserve } from './guerra';
import { ECO, fmt, x100 } from './escala';
import { other, rng, type Fac, type Lane } from './gen';
import { batteryHp, troopCostMult } from './obras';
import { allyConvoyStep } from './comercio';
import { atPeace, docsOf, fortBonus, laneEase, swarmMult } from './diplomacia';
import { emp, alarmCut, alarmMult, cargoMult, foeLevel, navalBonus, shipCostMult, speedMult, threatDecay } from './empireo';
import { lessMult, lockReason, unlocked } from './tecnologia';
import { capturaTrasVictoria } from './coliseo';
import { bagText, canPay, canPayAt, FAC_NAME, galaxy, GRES, lackAt, payAt, stockOf, log, ownerOf, pay, refreshFog, save, type GRes, type GState, gstate, GRES_INFO } from './estado';
import { eatsOf, eco, hasColony, network, ordersAt, putAt, roadsFor, spareOf, wantOf } from './economia';
/** Amenaza máxima de una ruta por la que un convoy zarpa sin escolta. */
export const SAFE_DANGER = 3;
import { enemyFleet, epithet, MOD_MAX, MODS, navalRank, NAVAL_RANKS, NAVAL_XP, simulate, systemMap, type EnemyFac, type ModKind, type NavalRecord, type Orden, type Formacion, type Retirada, HULLS } from './naval';

type Bag = Partial<Record<GRes, number>>;
export type ShipKind = 'civil' | 'transporte' | 'combate';
export type ShipCls = 'carguero' | 'granCarguero' | 'lanzadera' | 'barcaza' | 'crucero' | 'corbeta' | 'destructor' | 'fragata' | 'cientifica' | 'fortaleza' | 'constructora' | 'colonia' | 'acorazado';
export interface ShipDef {
  name: string;
  kind: ShipKind;
  yard: number; // nivel de astillero necesario
  cost: Bag;
  labor: number; // tripulación (mano de obra que deja de estar libre)
  turns: number;
  cargo: number;
  troops: number; // escuadras que lleva
  armada: number; // poder de escolta
  speed: number; // unidades de mapa por turno
  text: string;
}
export const SHIPS: Record<ShipCls, ShipDef> = {
  carguero: {
    get name() {
      return L('Carguero', 'Freighter');
    },
    kind: 'civil',
    yard: 1,
    cost: { ceramita: 12, oro: 4 },
    labor: 2,
    turns: 2,
    cargo: 30,
    troops: 0,
    armada: 0,
    speed: 180,
    get text() {
      return L('Bodega pequeña, motores viejos. La sangre de la logística.', 'Small hold, aging engines. The lifeblood of logistics.');
    },
  },
  granCarguero: {
    get name() {
      return L('Gran carguero', 'Heavy Freighter');
    },
    kind: 'civil',
    yard: 2,
    cost: { ceramita: 25, adamantium: 4, oro: 8 },
    labor: 3,
    turns: 3,
    cargo: 90,
    troops: 0,
    armada: 0,
    speed: 150,
    get text() {
      return L('Un vientre de hierro para tres convoyes.', 'An iron belly built for three convoys.');
    },
  },
  lanzadera: {
    get name() {
      return L('Lanzadera de asalto', 'Assault Lander');
    },
    kind: 'transporte',
    yard: 1,
    cost: { ceramita: 10, armas: 4 },
    labor: 2,
    turns: 2,
    cargo: 0,
    troops: 2,
    armada: 0,
    speed: 210,
    get text() {
      return L('Dos escuadras y un piloto suicida.', 'Two squads and a suicidal pilot.');
    },
  },
  barcaza: {
    get name() {
      return L('Barcaza de desembarco', 'Landing Barge');
    },
    kind: 'transporte',
    yard: 2,
    cost: { ceramita: 22, adamantium: 5, armas: 6 },
    labor: 4,
    turns: 3,
    cargo: 15,
    troops: 5,
    armada: 1,
    speed: 160,
    get text() {
      return L('Cinco escuadras y torretas de defensa.', 'Five squads and defense turrets.');
    },
  },
  crucero: {
    get name() {
      return L('Crucero de asalto', 'Assault Cruiser');
    },
    kind: 'transporte',
    yard: 3,
    cost: { ceramita: 40, adamantium: 12, armas: 10, diamantes: 4 },
    labor: 6,
    turns: 5,
    cargo: 0,
    troops: 10,
    armada: 3,
    speed: 150,
    get text() {
      return L('Diez escuadras, cápsulas de abordaje y blindaje de verdad.', 'Ten squads, boarding pods, and real armor.');
    },
  },
  corbeta: {
    get name() {
      return L('Corbeta', 'Corvette');
    },
    kind: 'combate',
    yard: 1,
    cost: { ceramita: 14, armas: 8, explosivos: 4 },
    labor: 3,
    turns: 2,
    cargo: 0,
    troops: 0,
    armada: 2,
    speed: 240,
    get text() {
      return L('Rápida y barata: escolta de convoyes y caza de piratas.', 'Fast and cheap: convoy escort and pirate hunting.');
    },
  },
  destructor: {
    get name() {
      return L('Destructor', 'Destroyer');
    },
    kind: 'combate',
    yard: 2,
    cost: { ceramita: 30, adamantium: 8, armas: 14, explosivos: 6 },
    labor: 5,
    turns: 4,
    cargo: 0,
    troops: 0,
    armada: 4,
    speed: 200,
    get text() {
      return L('Torpedos y baterías: el músculo de la flota.', 'Torpedoes and batteries: the muscle of the fleet.');
    },
  },
  cientifica: {
    get name() {
      return L('Nave científica', 'Science Vessel');
    },
    kind: 'civil',
    yard: 1,
    cost: { ceramita: 16, oro: 8, diamantes: 2 },
    labor: 3,
    turns: 3,
    cargo: 0,
    troops: 0,
    armada: 0,
    speed: 200,
    get text() {
      return L('Augures, cogitadores y tripulantes que sueñan raro. Estudia anomalías: conocimiento y hallazgos.', 'Augurs, cogitators, and crews who dream strangely. Studies anomalies for lore and findings.');
    },
  },
  fragata: {
    get name() {
      return L('Fragata', 'Frigate');
    },
    kind: 'combate',
    yard: 3,
    cost: { ceramita: 55, adamantium: 16, armas: 20, explosivos: 10, diamantes: 6, materia: 4 },
    labor: 8,
    turns: 6,
    cargo: 0,
    troops: 0,
    armada: 7,
    speed: 170,
    get text() {
      return L('Lleva cazas en su hangar. Se nota cuando llega.', 'Carries fighters in its hangar. Its arrival is felt.');
    },
  },
  fortaleza: {
    get name() {
      return L('Fortaleza móvil', 'Mobile Fortress');
    },
    kind: 'combate',
    yard: 3,
    cost: { ceramita: 120, adamantium: 40, armas: 50, explosivos: 25, diamantes: 15, materia: 12 },
    labor: 15,
    turns: 10,
    cargo: 0,
    troops: 0,
    armada: 14,
    speed: 110,
    get text() {
      return L('Una ciudad blindada que cruza el vacío. Buque insignia: puede cargar una Bomba de Vacío Caótico.', 'An armored city crossing the void. Flagship: can carry a Chaos Void Bomb.');
    },
  },
  acorazado: {
    get name() {
      return L('Acorazado de la Anarquía', 'Anarchy Battleship');
    },
    kind: 'combate',
    yard: 3,
    cost: { ceramita: 160, adamantium: 60, armas: 70, explosivos: 35, diamantes: 20, materia: 20, oro: 40 },
    labor: 20,
    turns: 14,
    cargo: 0,
    troops: 4,
    armada: 18,
    speed: 115,
    get text() {
      return L('El navío insignia de la Anarquía: uno solo en todo el imperio. Su bandera negra enardece a la flota que lo acompaña (+1 de veteranía en combate naval). (Flota III: Acorazado de la Anarquía.)', 'The Anarchy’s flagship: only one in the whole empire. Its black banner fires up the fleet that sails with it (+1 veterancy in naval combat). (Fleet III: Anarchy Battleship.)');
    },
  },
  constructora: {
    get name() {
      return L('🔧 Nave de construcción', '🔧 Construction Ship');
    },
    kind: 'civil',
    yard: 1,
    cost: { ceramita: 15, oro: 6 },
    labor: 2,
    turns: 2,
    cargo: 5,
    troops: 0,
    armada: 0,
    speed: 160,
    get text() {
      return L('Grúas, drones y cuadrillas sindicadas. Sin ella no se levanta nada: cada una construye una obra a la vez en el sistema donde esté parada.', 'Cranes, drones, and union crews. Nothing gets built without it: each builds one project at a time in its stationed system.');
    },
  },
  colonia: {
    get name() {
      return L('Nave colonia', 'Colony Ship');
    },
    kind: 'civil',
    yard: 1,
    cost: { ceramita: 30, alimentos: 20, agua: 20, oro: 10 },
    labor: 3,
    turns: 2,
    cargo: 5,
    troops: 0,
    armada: 0,
    speed: 140,
    get text() {
      return L('Colonos, semillas y una asamblea en una lata. Llévala a un sistema libre vecino y pulsa Colonizar: se convierte en el nuevo mundo.', 'Colonists, seeds, and an assembly in a tin can. Fly it to a neighboring unclaimed system and press Colonize: it becomes the new world.');
    },
  },
};
// todo a escala ×100 (costes, tripulación, bodegas)
for (const d of Object.values(SHIPS)) {
  d.cost = x100(d.cost);
  d.labor *= ECO;
  d.cargo *= ECO;
}
/** Artículo: un destructor, una corbeta. */
export const una = (c: ShipCls) => (c === 'destructor' || c === 'crucero' || c === 'carguero' || c === 'granCarguero' ? 'un' : 'una');
export const SHIP_ORDER: ShipCls[] = ['constructora', 'colonia', 'carguero', 'granCarguero', 'cientifica', 'lanzadera', 'barcaza', 'crucero', 'corbeta', 'destructor', 'fragata', 'fortaleza', 'acorazado'];
export const KIND_INFO: Record<ShipKind, { name: string; color: string; sign: string }> = {
  civil: {
    get name() {
      return L('Civil', 'Civilian');
    },
    color: '#facc15',
    sign: '📦',
  },
  transporte: {
    get name() {
      return L('Transporte', 'Transport');
    },
    color: '#38bdf8',
    sign: '🛸',
  },
  combate: {
    get name() {
      return L('Combate', 'Combat');
    },
    color: '#f87171',
    sign: '⚔',
  },
};

export const YARD_COST: Bag[] = [{}, { ceramita: 20, armas: 5 }, { ceramita: 40, adamantium: 10 }, { ceramita: 70, adamantium: 25, diamantes: 5 }].map((b) => x100(b));
export const YARD_LABOR = [0, 4, 4, 6].map((n) => n * ECO);
export const TROOP_COST: Bag = x100({ armas: 6, alimentos: 6 });
/** Coste de una escuadra (los cuarteles lo abaratan). */
export const troopCost = (): Bag =>
  Object.fromEntries(Object.entries(TROOP_COST).map(([k, v]) => [k, Math.max(1, Math.round((v ?? 0) * troopCostMult() * lessMult(gstate(), 'reclutamiento')))])) as Bag;
export const TROOP_LABOR = 2 * ECO;
/** Naves en cola que admite un astillero (en grada trabaja una por nivel). */
export const yardQueueMax = (lvl: number) => lvl * 3;

interface ColonyDestination {
  sys: string;
  body: string;
  operation?: string;
}

export interface Fleet {
  id: string;
  name: string;
  ships: Partial<Record<ShipCls, number>>;
  at: string;
  path: string[]; // sistemas que faltan por recorrer
  prog: number; // distancia recorrida en la ruta hacia path[0]
  mode: 'rapido' | 'discreto';
  convoy?: { a: string; b: string; c?: string; ally?: import('./comercio').Ally; deal?: import('./comercio').Deal; operation?: string }; // con ally: convoy de comercio con un aliado (comercio.ts)
  cargo: Bag;
  sup?: Bag; // suministros que lleva al mundo aislado (vuelta del convoy)
  legion?: string; // legión embarcada (ocupa parte de las escuadras)
  tpl?: Partial<Record<ShipCls, string>>; // plantilla del taller naval de cada clase
  hull?: number; // integridad de los cascos (0–100)
  troops: number;
  wait?: string; // por qué está parada
  mv?: { t: number; b: number }; // movimiento que le queda en el turno t (si ya se desplazó al momento)
  colon?: ColonyDestination; // 🌱 colonos en camino: fundan la colonia al llegar (colonos.ts)
  xp?: number; // experiencia de las tripulaciones: rango y legendariedad
  mods?: Partial<Record<ModKind, number>>; // módulos instalados (para toda la flota)
  pir?: PirMod[]; // mejoras compradas en el enclave pirata (enclave.ts)
  merc?: number; // flota mercenaria: turno en que acaba su contrato
  mercDe?: 'compania'; // alquilada a una compañía libre (mercenarios.ts), no a Morvax
  mercK?: string; // qué compañía (para prorrogar el contrato)
  orden?: Orden; // orden de combate de toda la flota (combate naval)
  velo?: boolean; // 👻 flota invisible: no levanta alarma (El Velo del Rey; una sola a la vez)
  masivo?: boolean; // 🪝 abordaje masivo en su próxima batalla (Cubiertas de Lanchas)
  formacion?: Formacion; // formación inicial en combate naval
  retirada?: Retirada; // cuándo saltan al hiperespacio las naves dañadas
  ordenes?: Partial<Record<ShipCls, Orden>>; // órdenes por clase de nave
}
export type PirMod = 'baliza' | 'chatarra' | 'canones' | 'garfios';
/** Lo que saqueas de un convoy rival (en lo que produce su facción). */
export const CIVIL_MIX: Record<string, Partial<Record<GRes, number>>> = {
  imperio: { ceramita: 0.4, armas: 0.3, oro: 0.2, alimentos: 0.1 },
  tau: { ceramita: 0.3, materia: 0.25, oro: 0.3, diamantes: 0.15 },
  orkos: { armas: 0.4, explosivos: 0.3, ceramita: 0.2, oro: 0.1 },
};
export const civilLoot = (p: Patrol): Partial<Record<GRes, number>> =>
  Object.fromEntries(
    Object.entries(CIVIL_MIX[p.fac] ?? { oro: 1 })
      .map(([k, w]) => [k, Math.round(((p.cargo ?? 0) * (w ?? 0)) / 10) * 10])
      .filter(([, v]) => (v as number) > 0),
  );
/** El enclave pirata (enclave.ts) sin importarlo (evita el ciclo): ¿los piratas ya son del Rey? */
export const piratesAllied = (g: GState) => (g as GState & { enclave?: { anarchist?: number } }).enclave?.anarchist !== undefined;
/** Los piratas no atacan a esta flota (baliza de salvoconducto o piratas a tu servicio). */
export const pirateSafe = (g: GState, f: Fleet) => piratesAllied(g) || !!f.pir?.includes('baliza');
export interface Patrol {
  id: string;
  fac: Fac | 'piratas';
  at: string;
  str: number;
  goal?: string; // objetivo de un agente (incursión, caza…): lo mueve agentes.ts
  stay?: number;
  nest?: string; // guarida de una banda pirata de frontera: merodea a 1 salto de ella
  // ── flotas rivales reales (fase D2, rivales.ts) ──
  hulls?: number[]; // sus naves: índices en ENEMY_HULLS[fac] (la fuerza es la suma)
  civil?: 'colonia' | 'convoy'; // nave civil: no combate (la interceptas)
  dest?: string; // rumbo que le ha dado su consejo de mando
  home?: string; // convoy: sistema del que recoge
  cargo?: number; // convoy: unidades a bordo
  leg?: string; // escolta de una legión rival en marcha (fase D5, rivleg.ts)
  held?: { f: string; turn: number }; // banda pirata trabada por una flota tuya con tropas: espera la orden de abordaje un turno
}
/** Armada que hace falta para abordar a unos piratas (su fuerza; con garfios magnéticos, tres cuartos). */
export const pirateBoardNeed = (f: Fleet, str: number) => Math.ceil((f.pir?.includes('garfios') ? 0.75 : 1) * str);
const isPirate = (p: Patrol) => p.fac === 'piratas' || p.fac === 'libre';
interface Build {
  cls: ShipCls;
  left: number;
  operation?: string;
  dest?: ColonyDestination; // 🌱 nave colonia pedida desde un planeta (colonos.ts): zarpa sola hacia él
  tpl?: string; // plantilla del taller naval
  tot?: number; // jornadas totales de grada (para contar cuánto le falta: «la nave colonia se llena»)
}
/** Una nave enemiga tomada al abordaje en una batalla naval. «abordada»: tus escuadras luchan dentro (se puede
 *  desguazar ya o librar el abordaje en el tablero para quedársela); «tomada»: abordaje ganado, decide tú. */
export interface Captura {
  id: string;
  fid: string; // flota que la abordó
  name: string;
  fac: EnemyFac;
  str: number;
  cls: ShipCls; // en qué se convierte si te la quedas
  mobile: boolean; // las plataformas de defensa no navegan: solo se desguazan
  prize: Partial<Record<GRes, number>>;
  estado: 'abordada' | 'tomada';
  turn: number;
}
/** En qué clase propia se convierte un casco enemigo capturado. */
export const keepCls = (str: number): ShipCls => (str >= 9 ? 'fragata' : str >= 3 ? 'destructor' : 'corbeta');
export const botinOf = (g: GState) => fl(g).botin ?? [];
export function scrapCapture(g: GState, id: string): string | null {
  const s = fl(g);
  const c = s.botin?.find((x) => x.id === id);
  if (!c) return null;
  for (const [k, v] of Object.entries(c.prize)) g.res[k as GRes] = (g.res[k as GRes] ?? 0) + (v ?? 0);
  s.botin = s.botin!.filter((x) => x !== c);
  const t = L(`♻ ${c.name} desguazada: su bodega y su chatarra dejan ${bagText(c.prize)}.`, `♻ ${c.name} scrapped: its hold and salvage yield ${bagText(c.prize)}.`);
  log(g, 'flota', t);
  save();
  return t;
}
export function keepCapture(g: GState, id: string): string | null {
  const s = fl(g);
  const c = s.botin?.find((x) => x.id === id);
  if (!c || c.estado !== 'tomada' || !c.mobile) return null;
  const f = s.fleets.find((x) => x.id === c.fid);
  if (!f) return L('La flota que la tomó ya no existe: solo queda desguazarla.', 'The fleet that took it no longer exists: it can only be scrapped.');
  f.ships[c.cls] = (f.ships[c.cls] ?? 0) + 1;
  s.botin = s.botin!.filter((x) => x !== c);
  const t = L(`⚓ ${c.name} iza la bandera negra: se une a ${f.name} como ${SHIPS[c.cls].name.toLowerCase()}.`, `⚓ ${c.name} raises the black flag: it joins ${f.name} as a ${SHIPS[c.cls].name.toLowerCase()}.`);
  log(g, 'flota', t);
  save();
  return t;
}
interface FlState {
  fleets: Fleet[];
  yards: Record<string, { lvl: number; queue: Build[] }>;
  troops: number; // escuadras en Roca Negra
  patrols: Patrol[];
  next: number;
  naval?: NavalRecord[]; // las últimas batallas navales (para verlas)
  botin?: Captura[]; // naves tomadas al abordaje: desguazar o (tras ganar el abordaje en el tablero) quedárselas
  circeAborda?: boolean; // Circe libra sola (al instante) los abordajes del botín y los asaltos navales al acabar cada turno
  navalReplay?: string; // batalla naval que se reanuda en el visor al volver del tablero
  orbit?: Record<string, number>; // órbitas enemigas dominadas: sistema → turno
  alarmNow?: number; // Amenaza que levantaron los desplazamientos al momento (se suma al acabar el turno)
  undo?: Record<string, { t: number; before: string; after: string; alarm: number; notes: number }>; // ↶ último desplazamiento de cada flota este turno
}
export function fl(g: GState): FlState {
  const e = g as GState & { fl?: FlState };
  e.fl ??= { fleets: [], yards: {}, troops: 0, patrols: [], next: 1 };
  return e.fl;
}

// ───────── propiedades de una flota ─────────
const each = (f: Fleet) => Object.entries(f.ships).filter(([, n]) => (n ?? 0) > 0) as [ShipCls, number][];
export const shipCount = (f: Fleet) => each(f).reduce((a, [, n]) => a + n, 0);
export const armada = (f: Fleet) => each(f).reduce((a, [c, n]) => a + SHIPS[c].armada * n, 0);
export const cargoCap = (f: Fleet) => {
  const g = gstate();
  // 🛣 los centros logísticos de su ruta amplían la bodega de los cargueros pequeños (+6 %/nivel); los grandes, no
  const red = g ? 1 + 0.06 * roadsFor(g, f) : 1;
  return Math.floor(each(f).reduce((a, [c, n]) => a + SHIPS[c].cargo * n * (c === 'carguero' ? red : 1), 0) * cargoMult(g, !!f.convoy) * (g ? civilMult(g) : 1));
};
export const troopCap = (f: Fleet) => {
  const g = gstate();
  return each(f).reduce((a, [c, n]) => a + SHIPS[c].troops * n, 0) + (g ? podsOf(g, f) : 0);
};
export const speedOf = (f: Fleet) => Math.round(Math.min(...each(f).map(([c]) => SHIPS[c].speed), 999) * (1 + 0.15 * (f.mods?.postquemadores ?? 0)) * speedMult());
export const cargoOf = (f: Fleet) => Object.values(f.cargo).reduce((a, v) => a + (v ?? 0), 0);
export const fleetKind = (f: Fleet): ShipKind => (cargoCap(f) ? 'civil' : troopCap(f) ? 'transporte' : 'combate');
const PLURAL_ES: Record<ShipCls, string> = {
  carguero: 'cargueros',
  granCarguero: 'grandes cargueros',
  lanzadera: 'lanzaderas de asalto',
  barcaza: 'barcazas de desembarco',
  crucero: 'cruceros de asalto',
  corbeta: 'corbetas',
  destructor: 'destructores',
  fragata: 'fragatas',
  cientifica: 'naves científicas',
  fortaleza: 'fortalezas móviles',
  acorazado: 'acorazados',
  constructora: 'naves de construcción',
  colonia: 'naves colonia',
};
const PLURAL_EN: Record<ShipCls, string> = {
  carguero: 'freighters',
  granCarguero: 'heavy freighters',
  lanzadera: 'assault landers',
  barcaza: 'landing barges',
  crucero: 'assault cruisers',
  corbeta: 'corvettes',
  destructor: 'destroyers',
  fragata: 'frigates',
  cientifica: 'science vessels',
  fortaleza: 'mobile fortresses',
  acorazado: 'battleships',
  constructora: 'construction ships',
  colonia: 'colony ships',
};
export const fleetText = (f: Fleet) =>
  each(f)
    .map(([c, n]) => `${n} ${n > 1 ? (getLang() === 'en' ? PLURAL_EN[c] : PLURAL_ES[c]) : SHIPS[c].name.toLowerCase()}`)
    .join(', ');
export const fleetById = (g: GState, id: string) => fl(g).fleets.find((f) => f.id === id);

/** Dónde se dibuja la flota: entre su sistema y el siguiente según lo recorrido. */
export function fleetPos(g: GState, f: Fleet): { x: number; y: number } {
  const gal = galaxy(g);
  const a = gal.byId[f.at];
  if (!f.path.length || !f.prog) return { x: a.x, y: a.y };
  const b = gal.byId[f.path[0]];
  const l = laneBetween(g, f.at, f.path[0]);
  const t = l ? Math.min(1, f.prog / l.len) : 0;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
export const laneBetween = (g: GState, a: string, b: string): Lane | undefined => galaxy(g).adj[a].find((l) => other(l, a) === b);

// ───────── rutas ─────────
const HOSTILE: Fac[] = ['imperio', 'tau', 'orkos'];
/** Camino más corto (o más discreto) entre dos sistemas. Los convoyes cargados evitan rutas que su Armada no cubre. */
export function findPath(g: GState, from: string, to: string, mode: Fleet['mode'], maxDanger = 99): string[] | null {
  if (from === to) return [];
  const gal = galaxy(g);
  const dist: Record<string, number> = { [from]: 0 };
  const prev: Record<string, string> = {};
  const open = new Set([from]);
  const done = new Set<string>();
  while (open.size) {
    let u = '';
    let best = Infinity;
    for (const x of open)
      if (dist[x] < best) {
        best = dist[x];
        u = x;
      }
    open.delete(u);
    if (u === to) break;
    done.add(u);
    for (const l of gal.adj[u]) {
      const v = other(l, u);
      if (done.has(v) || l.danger > maxDanger) continue;
      // las capitales enemigas no se cruzan: sus defensas orbitales lo impiden
      if (v !== to && gal.byId[v].capital && HOSTILE.includes(ownerOf(g, v))) continue;
      // por territorio propio o aliado se va más rápido: la ruta lo aprovecha
      const w = (l.len * (mode === 'discreto' ? 1 + l.alarm * 1.6 : 1)) / (friendlyLane(g, l) ? friendlyHops(g) : OPEN_HOPS) + (l.kind === 'salto' ? 40 : 0);
      const nd = dist[u] + w;
      if (nd < (dist[v] ?? Infinity)) {
        dist[v] = nd;
        prev[v] = u;
        open.add(v);
      }
    }
  }
  if (dist[to] === undefined) return null;
  const out: string[] = [];
  for (let x = to; x !== from; x = prev[x]) out.unshift(x);
  return out;
}

/** La ruta de una flota: las civiles buscan primero caminos que su escolta cubra. */
export const pathFor = (g: GState, f: Fleet, to: string) => (cargoCap(f) ? findPath(g, f.at, to, f.mode, armada(f)) : null) ?? findPath(g, f.at, to, f.mode);
export const convoyLaneBlocked = (f: Fleet, l: Lane) => cargoCap(f) > 0 && l.danger > Math.max(SAFE_DANGER, armada(f));

// ───────── astilleros y construcción ─────────
export function yardSite(g: GState, sys: string): string | null {
  const s = galaxy(g).byId[sys];
  const b = s.bodies.find((b) => (b.kind === 'planeta' && (b.type === 'forja' || b.type === 'volcanico' || b.type === 'minero')) || (b.kind === 'asteroides' && b.minerals >= 50));
  return b ? b.name : null;
}
export const yardLvl = (g: GState, sys: string) => fl(g).yards[sys]?.lvl ?? 0;
export function yardBlock(g: GState, sys: string): string | null {
  if (ownerOf(g, sys) !== 'anarquia') return L('El sistema no es tuyo.', 'This system is not yours.');
  if (!yardSite(g, sys)) return L('Necesita un mundo forja, volcánico o minero, o un cinturón de asteroides rico.', 'Requires a forge, volcanic, or mining world, or a rich asteroid belt.');
  const lvl = yardLvl(g, sys) + 1;
  if (lvl > 3) return L('El astillero ya está al máximo.', 'Shipyard is already at max level.');
  if (eco(g).labor < YARD_LABOR[lvl]) return L(`Necesitas ${YARD_LABOR[lvl]} de mano de obra libre.`, `You need ${YARD_LABOR[lvl]} free labor.`);
  if (!canPayAt(g, sys, YARD_COST[lvl])) return lackAt(g, sys, YARD_COST[lvl]);
  return null;
}
export function buildYard(sys: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = yardBlock(g, sys);
  if (why) return why;
  const lvl = yardLvl(g, sys) + 1;
  payAt(g, sys, YARD_COST[lvl]);
  eco(g).labor -= YARD_LABOR[lvl];
  const y = (fl(g).yards[sys] ??= { lvl: 0, queue: [] });
  y.lvl = lvl;
  log(
    g,
    'flota',
    lvl > 1
      ? L(`⚓ Astillero de ${galaxy(g).byId[sys].name} ampliado a nivel ${lvl}.`, `⚓ Shipyard at ${galaxy(g).byId[sys].name} upgraded to level ${lvl}.`)
      : L(`⚓ Astillero de ${galaxy(g).byId[sys].name} construido.`, `⚓ Shipyard built at ${galaxy(g).byId[sys].name}.`),
  );
  save();
  return null;
}
/** 🛳 Acorazados que tienes (en flotas y en grada): solo puede haber uno. */
export const acorazados = (g: GState) => fl(g).fleets.reduce((a, f) => a + (f.ships.acorazado ?? 0), 0) + Object.values(fl(g).yards).reduce((a, y) => a + y.queue.filter((b) => b.cls === 'acorazado').length, 0);
export function shipBlock(g: GState, sys: string, cls: ShipCls): string | null {
  const d = SHIPS[cls];
  const y = fl(g).yards[sys];
  if (!y) return L('Necesita un astillero.', 'Requires a shipyard.');
  if (cls === 'acorazado') {
    const lock = lockReason(g, 'nuevo:acorazado');
    if (lock) return lock;
    if (acorazados(g) > 0) return L('Solo puede haber un Acorazado de la Anarquía en todo el imperio.', 'There can be only one Anarchy Battleship in the whole empire.');
  }
  if (y.queue.length >= yardQueueMax(y.lvl)) return L(`La cola del astillero está llena (${yardQueueMax(y.lvl)}): amplía el astillero para más gradas.`, `Shipyard queue is full (${yardQueueMax(y.lvl)}): upgrade the shipyard for more slipways.`);
  if (eco(g).labor < d.labor) return L(`Necesitas ${d.labor} de mano de obra para la tripulación.`, `You need ${d.labor} labor for the crew.`);
  if (!canPayAt(g, sys, shipCost(cls, g, sys))) return lackAt(g, sys, shipCost(cls, g, sys));
  return null;
}
/**
 * Todos los navíos se pueden encargar en cualquier astillero (Turbotecnología): uno pequeño para un casco grande cuesta
 * +75 % y tarda +50 % por nivel que le falte; uno de sobra rebaja un 10 % por nivel.
 */
export function yardFactor(g: GState | null, sys: string | undefined, cls: ShipCls): { cost: number; turns: number; miss: number } {
  const lvl = g && sys ? Math.max(1, yardLvl(g, sys)) : SHIPS[cls].yard;
  const miss = SHIPS[cls].yard - lvl;
  return miss > 0 ? { cost: 1 + 0.75 * miss, turns: 1 + 0.5 * miss, miss } : { cost: 1 - 0.1 * -miss, turns: 1, miss };
}
/** Coste de una nave: astillero (yardFactor) y 🏭 Astilleros en Serie (coste_naves). */
export const shipCost = (cls: ShipCls, g: GState | null = null, sys?: string): Bag => {
  const k = shipCostMult() * yardFactor(g, sys, cls).cost;
  return Object.fromEntries(Object.entries(SHIPS[cls].cost).map(([r, v]) => [r, Math.ceil((v ?? 0) * k)])) as Bag;
};
/** Turnos en grada (más en un astillero pequeño). */
export const shipTurns = (cls: ShipCls, g: GState | null = null, sys?: string) => Math.ceil(SHIPS[cls].turns * yardFactor(g, sys, cls).turns);
export function yardSchedule(g: GState, sys: string) {
  const y = fl(g).yards[sys];
  if (!y?.lvl) return { jobs: [], next: 0 };
  const slots = Array<number>(y.lvl).fill(0);
  const jobs = y.queue.map((b) => {
    slots.sort((a, b) => a - b);
    const wait = slots[0];
    slots[0] = wait + Math.max(1, b.left);
    return { wait, finish: slots[0] };
  });
  return { jobs, next: Math.min(...slots) };
}
export const yardWait = (g: GState, sys: string) => yardSchedule(g, sys).next;
/** Cambia el orden de la cola del astillero (las primeras ocupan las gradas). */
export function moveYard(sys: string, i: number, dir: -1 | 1): void {
  const g = gstate();
  const q = g && fl(g).yards[sys]?.queue;
  const k = i + dir;
  if (!g || !q || k < 0 || k >= q.length) return;
  [q[i], q[k]] = [q[k], q[i]];
  save();
}
export function orderShip(sys: string, cls: ShipCls, tplId?: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = shipBlock(g, sys, cls);
  if (why) return why;
  const t = tplById(g, tplId);
  const cost = t ? sumBags(shipCost(cls, g, sys), tplCost(t)) : shipCost(cls, g, sys);
  if (!canPayAt(g, sys, cost)) return lackAt(g, sys, cost);
  payAt(g, sys, cost);
  eco(g).labor -= SHIPS[cls].labor;
  const tt = shipTurns(cls, g, sys);
  fl(g).yards[sys].queue.push({ cls, left: tt, tot: tt, ...(t ? { tpl: t.id } : {}) });
  save();
  return null;
}

const NAMES = [
  'Viento Negro',
  'Sin Dios ni Amo',
  'Durruti',
  'La Comuna',
  'Bandera Negra',
  'Fraternidad',
  'Libertaria',
  'Martillo Rojo',
  'Ni Rey Ni Roque',
  'Aurora Ácrata',
  'Tierra y Libertad',
  'La Insumisa',
  'Barricada',
  'Pan y Pólvora',
  'Ateneo',
];
/** Una nave regalada (hallazgos del Empíreo): se une a una flota del sistema o forma una nueva. */
export function grantShip(g: GState, at: string, cls: ShipCls) {
  const f = fl(g).fleets.find((x) => x.at === at && !x.prog && !x.path?.length);
  if (f) f.ships[cls] = (f.ships[cls] ?? 0) + 1;
  else newFleet(g, at, { [cls]: 1 });
}
export function newFleet(g: GState, at: string, ships: Fleet['ships'], name?: string): Fleet {
  const s = fl(g);
  // un nombre que no lleve ya otra flota (las del arranque tienen nombres de la misma lista)
  const usados = new Set(s.fleets.map((x) => x.name));
  const auto = (n: number) => `${NAMES[(n - 1) % NAMES.length]}${n > NAMES.length ? ` ${Math.ceil(n / NAMES.length)}` : ''}`;
  let k = s.next;
  if (!name) while (usados.has(auto(k)) && k < s.next + NAMES.length * 4) k++;
  const f: Fleet = {
    id: `f${s.next++}`,
    name: name ?? auto(k),
    ships,
    at,
    path: [],
    prog: 0,
    mode: 'discreto',
    cargo: {},
    troops: 0,
  };
  s.fleets.push(f);
  return f;
}

/** Arranque: Roca Negra tiene un astillero pequeño, una corbeta, un carguero, una nave de construcción y una científica. */
export function seedFleets(g: GState) {
  const s = fl(g);
  const home = galaxy(g).home;
  s.yards[home] = { lvl: 1, queue: [] };
  newFleet(g, home, { corbeta: 1 }, 'Viento Negro');
  newFleet(g, home, { carguero: 1 }, 'Pan y Pólvora');
  newFleet(g, home, { constructora: 1 }, 'Martillo del Pueblo');
  newFleet(g, home, { cientifica: 1 }, 'Ojo de la Comuna'); // sondea gratis los vecinos (empieza en automático)
  s.troops = 2;
  seedPatrols(g);
}

// ───────── órdenes ─────────
export function moveFleet(id: string, to: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const f = fleetById(g, id);
  if (!f) return L('Esa flota ya no existe.', 'That fleet no longer exists.');
  if (f.prog) return L('Está en mitad de una ruta: espera a que llegue al siguiente sistema.', 'Fleet is mid-lane: wait until it reaches the next system.');
  const p = pathFor(g, f, to);
  if (!p) return L('No hay ruta hasta allí.', 'No route to that destination.');
  f.path = p;
  f.convoy = undefined;
  f.wait = undefined;
  if (f.colon && to !== f.colon.sys) f.colon = undefined; // la diriges a otra parte: deja la misión de colonos
  save();
  return null;
}
/** Movimiento (en turnos de viaje) que le queda a la flota en este turno: 1 si aún no se ha desplazado. */
export const moveLeft = (g: GState, f: Fleet) => (f.mv?.t === g.turn ? f.mv.b : 1);
/** ➤➤ Desplaza la flota ya mismo por su rumbo, con el movimiento que le quede este turno (lo que falte, al acabar el turno). */
export function moveNow(id: string): { notes: string[]; err?: string } {
  const g = gstate();
  if (!g) return { notes: [], err: L('No hay cruzada.', 'No active crusade.') };
  const f = fleetById(g, id);
  if (!f) return { notes: [], err: L('Esa flota ya no existe.', 'That fleet no longer exists.') };
  if (!f.path.length) return { notes: [], err: L('Primero fija un rumbo: clic en el sistema de destino.', 'Set a course first: click the destination system.') };
  if (speedOf(f) <= 0) return { notes: [], err: L('Esta flota no puede moverse.', 'This fleet cannot move.') };
  const b = moveLeft(g, f);
  if (b <= EPS) return { notes: [], err: L(`${f.name} ya ha gastado su movimiento de este turno: sigue su rumbo el turno que viene (con otro clic, o sola al acabarlo).`, `${f.name} has already spent its movement this turn: it continues its course next turn (click again, or it moves by itself at turn end).`) };
  const s = fl(g);
  const before = JSON.stringify(f);
  const notes: string[] = [];
  const res = advance(g, f, b, turnRng(g, f.id), notes);
  if (res.left >= b - EPS && !f.prog) return { notes: [], err: f.wait ?? L('No ha podido avanzar.', 'It could not advance.') };
  f.mv = { t: g.turn, b: res.left };
  s.alarmNow = (s.alarmNow ?? 0) + res.alarm;
  s.undo = { ...(s.undo ?? {}), [f.id]: { t: g.turn, before, after: JSON.stringify(f), alarm: res.alarm, notes: notes.length } };
  for (const n of notes) log(g, 'flota', n);
  refreshFog(g);
  save();
  return { notes };
}
/** ¿Se puede deshacer el último desplazamiento de esta flota? (solo si no ha hecho nada más desde entonces) */
export function undoBlock(g: GState, f: Fleet): string | null {
  const u = fl(g).undo?.[f.id];
  if (!u || u.t !== g.turn) return L('No hay desplazamiento que deshacer.', 'No movement to undo.');
  if (JSON.stringify(f) !== u.after) return L('La flota ha hecho algo más después de moverse (combate, carga, fusión…): ya no se puede deshacer.', 'The fleet did something else after moving (combat, cargo, merge…): it can no longer be undone.');
  return null;
}
/** ↶ Deshace el último desplazamiento: la flota vuelve a donde estaba, con su movimiento del turno intacto. */
export function undoMove(id: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const f = fleetById(g, id);
  if (!f) return L('Esa flota ya no existe.', 'That fleet no longer exists.');
  const why = undoBlock(g, f);
  if (why) return why;
  const s = fl(g);
  const u = s.undo![f.id];
  for (const k of Object.keys(f)) delete (f as unknown as Record<string, unknown>)[k];
  Object.assign(f, JSON.parse(u.before));
  s.alarmNow = Math.max(0, (s.alarmNow ?? 0) - u.alarm);
  delete s.undo![f.id];
  save();
  return null;
}
/** Saltos por turno en territorio amigo (tus sectores y los de la Llama): 1, 2 con Hipervías, 3 con Hipervías mayores. */
export function hyperLvl(g: GState): number {
  const t = emp(g).techs;
  return t.includes('hipervias_mayores') ? 3 : t.includes('hipervias') ? 2 : 1;
}
/** Territorio propio o aliado (tus sectores, la Llama Negra y los rivales con alianza): 3 saltos por turno (+1 con cada Hipervía). */
export const friendlyLane = (g: GState, l: { a: string; b: string }) => friendlyHop(g, 'anarquia', l.a, l.b);
/** Saltos por turno en territorio amigo: 3, 4 con Hipervías, 5 con Hipervías mayores. */
export const friendlyHops = (g: GState) => hyperLvl(g) + 2;
/** Saltos por turno fuera de territorio amigo (enemigo, neutral o inexplorado). */
export const OPEN_HOPS = 2;
/** Turnos que cuesta cruzar una ruta: 2 saltos por turno (1 si la ruta es más larga que la velocidad de la flota); por territorio propio o aliado, 3 saltos por turno (más con hipervías). */
export function laneCost(g: GState, f: Fleet, l: Lane): number {
  const base = l.len > speedOf(f) ? 2 : 1;
  return base / (friendlyLane(g, l) ? friendlyHops(g) : OPEN_HOPS);
}
const EPS = 1e-6;
/** Pronóstico de llegada de una flota ya existente: descuenta el movimiento gastado hoy, igual que el mapa y endTurn. */
export const etaFrom = (g: GState, f: Fleet, path: string[] = f.path) => etaTurns(g, f, path, moveLeft(g, f));
/** Turnos que tardará la flota en recorrer su ruta (o `path`), con el mismo avance que endTurn. */
export function etaTurns(g: GState, f: Fleet, path: string[] = f.path, first = 1): number {
  if (!path.length) return 0;
  if (speedOf(f) <= 0) return Infinity;
  let at = f.at;
  let prog = f.prog;
  let turns = 0;
  const left = [...path];
  while (left.length && turns < 999) {
    turns++;
    let budget = turns === 1 ? first : 1;
    while (budget > EPS && left.length) {
      const l = laneBetween(g, at, left[0]);
      if (!l) return turns;
      const c = laneCost(g, f, l);
      const rest = (1 - prog / l.len) * c;
      if (budget < rest - EPS) {
        prog += (budget / c) * l.len;
        break;
      }
      budget -= rest;
      prog = 0;
      at = left.shift()!;
    }
  }
  return turns;
}
/** Convoy: va y viene entre un sector tuyo y Roca Negra; en cada extremo carga lo que sobra y el otro necesita (automático). */
export function setConvoy(id: string, a: string, b_?: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const f = fleetById(g, id);
  if (!f) return L('Esa flota ya no existe.', 'That fleet no longer exists.');
  if (!cargoCap(f)) return L('Hace falta al menos un carguero.', 'At least one freighter is required.');
  if (ownerOf(g, a) !== 'anarquia' && !isSite(g, a)) return L('El otro extremo del convoy tiene que ser un sector tuyo, una atalaya o un puesto avanzado.', 'The other end of the convoy must be one of your sectors, a watchtower, or an outpost.');
  const b = b_ ?? galaxy(g).home;
  if (ownerOf(g, b) !== 'anarquia' && !isSite(g, b)) return L('Los dos extremos del convoy tienen que ser sectores tuyos, atalayas o puestos.', 'Both ends of the convoy must be your sectors, watchtowers, or outposts.');
  if (a === b) return L('Elige dos sectores distintos.', 'Choose two different sectors.');
  if (!pathFor(g, f, a) && f.at !== a) return L('No hay ruta hasta el primer extremo.', 'No route to the first endpoint.');
  f.convoy = { a, b };
  f.wait = undefined;
  if (!f.prog) f.path = pathFor(g, f, a) ?? [];
  save();
  return null;
}
/** 👻 Envuelve una flota en el Velo del Rey (solo una a la vez): no levanta alarma en las rutas. */
export function toggleVelo(id: string): string | null {
  const g = gstate();
  const f = g && fleetById(g, id);
  if (!g || !f) return L('Esa flota ya no existe.', 'That fleet no longer exists.');
  if (!f.velo && !unlocked(g, 'nuevo:flota_invisible')) return lockReason(g, 'nuevo:flota_invisible');
  const on = !f.velo;
  for (const x of fl(g).fleets) x.velo = undefined;
  if (on) f.velo = true;
  save();
  return null;
}
/** 🚚 Convoy doble (Bodegas Reforzadas, Flota I): una tercera parada; la ruta pasa a ser circular a → b → c → a. */
export function convoyStopBlock(g: GState, f: Fleet, c: string): string | null {
  if (!f.convoy || f.convoy.ally) return L('Primero dale una ruta de convoy entre dos sectores tuyos.', 'First give it a convoy route between two of your sectors.');
  if (!unlocked(g, 'nuevo:convoy_doble')) return lockReason(g, 'nuevo:convoy_doble');
  if (ownerOf(g, c) !== 'anarquia' && !isSite(g, c)) return L('La tercera parada tiene que ser un sector tuyo, una atalaya o un puesto.', 'The third stop must be one of your sectors, a watchtower, or an outpost.');
  if (c === f.convoy.a || c === f.convoy.b) return L('Elige un sector distinto de los dos de la ruta.', 'Pick a sector other than the two on the route.');
  return null;
}
export function addConvoyStop(id: string, c: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const f = fleetById(g, id);
  if (!f?.convoy) return L('Primero dale una ruta de convoy entre dos sectores tuyos.', 'First give it a convoy route between two of your sectors.');
  const why = convoyStopBlock(g, f, c);
  if (why) return why;
  f.convoy.c = c;
  save();
  return null;
}
export function setMode(id: string, mode: Fleet['mode']) {
  const g = gstate();
  const f = g && fleetById(g, id);
  if (!g || !f) return;
  f.mode = mode;
  if (f.path.length && !f.prog) f.path = pathFor(g, f, f.path[f.path.length - 1]) ?? f.path;
  save();
}
export function stopFleet(id: string) {
  const g = gstate();
  const f = g && fleetById(g, id);
  if (!g || !f) return;
  f.path = f.prog ? f.path.slice(0, 1) : [];
  f.convoy = undefined;
  f.wait = undefined;
  f.colon = undefined;
  save();
}
export function mergeBlock(a: Fleet, b: Fleet): string | null {
  if (a.at !== b.at || a.prog || b.prog) return L('Tienen que estar en el mismo sistema.', 'They must be stationed in the same system.');
  if (a === b) return L('Es la misma flota.', 'That is the same fleet.');
  if (a.legion && b.legion) return L('Las dos llevan una legión: desembarca una antes de unirlas.', 'Both carry a legion: disembark one before merging.');
  if ((a.merc ?? 0) !== (b.merc ?? 0) || a.mercDe !== b.mercDe) return L('Los mercenarios navegan aparte: no se mezclan con tus tripulaciones.', 'Pirate mercenaries sail apart: they do not mix with your crews.');
  for (const [c] of each(b))
    if ((a.ships[c] ?? 0) > 0 && (a.tpl?.[c] ?? '') !== (b.tpl?.[c] ?? ''))
      return L(
        `Sus ${SHIPS[c].name.toLowerCase()} llevan plantillas distintas: reacondiciónalas igual en un astillero antes.`,
        `Their ${SHIPS[c].name.toLowerCase()} use different templates: refit them identically at a shipyard first.`,
      );
  return null;
}
export function mergeFleets(into: string, from: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const a = fleetById(g, into);
  const b = fleetById(g, from);
  if (!a || !b) return L('Tienen que estar en el mismo sistema.', 'They must be stationed in the same system.');
  const why = mergeBlock(a, b);
  if (why) return why;
  const [na, nb] = [shipCount(a), shipCount(b)];
  // cascos: media ponderada; plantillas y legión pasan a la flota que queda
  if ((a.hull ?? 100) < 100 || (b.hull ?? 100) < 100) a.hull = Math.round(((a.hull ?? 100) * na + (b.hull ?? 100) * nb) / Math.max(1, na + nb));
  if (b.tpl) a.tpl = { ...b.tpl, ...(a.tpl ?? {}) };
  if (b.legion) {
    a.legion = b.legion;
    const l = gu(g).legions.find((x) => x.id === b.legion);
    if (l) l.fleet = a.id;
  }
  for (const [c, n] of each(b)) a.ships[c] = (a.ships[c] ?? 0) + n;
  for (const [k, v] of Object.entries(b.cargo)) a.cargo[k as GRes] = (a.cargo[k as GRes] ?? 0) + (v ?? 0);
  a.troops += b.troops;
  a.xp = Math.round(((a.xp ?? 0) * na + (b.xp ?? 0) * nb) / Math.max(1, na + nb));
  // los módulos valen para toda la flota: se queda con los del más atrasado
  a.mods = Object.fromEntries(
    Object.entries(a.mods ?? {})
      .map(([k, v]) => [k, Math.min(v ?? 0, b.mods?.[k as ModKind] ?? 0)])
      .filter(([, v]) => v),
  ) as Fleet['mods'];
  // las mejoras piratas, igual: solo las que llevan las dos
  const pir = (a.pir ?? []).filter((k) => b.pir?.includes(k));
  if (pir.length) a.pir = pir;
  else delete a.pir;
  fl(g).fleets = fl(g).fleets.filter((f) => f !== b);
  save();
  return null;
}
/** Reúne en una sola flota todas las tuyas paradas en un sistema (la mayor se queda el nombre). */
export function formFleet(sys: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const here = fl(g)
    .fleets.filter((f) => f.at === sys && !f.prog && shipCount(f))
    .sort((x, y) => SHIP_RANK.indexOf(flagship(x)) - SHIP_RANK.indexOf(flagship(y)) || shipCount(y) - shipCount(x));
  if (here.length < 2) return L('Necesitas al menos dos flotas paradas aquí.', 'You need at least two fleets stationed here.');
  const [head, ...rest] = here;
  const left: string[] = [];
  for (const f of rest) {
    const why = mergeFleets(head.id, f.id);
    if (why) left.push(`${f.name} (${why})`);
  }
  return left.length ? L(`Unidas en ${head.name}, salvo: ${left.join(' · ')}`, `Merged into ${head.name}, except: ${left.join(' · ')}`) : null;
}
/** Rango de las naves (de más a menos): la de mayor rango da la foto e identidad a la flota. */
export const SHIP_RANK: ShipCls[] = ['acorazado', 'fortaleza', 'crucero', 'fragata', 'destructor', 'corbeta', 'barcaza', 'lanzadera', 'granCarguero', 'colonia', 'cientifica', 'constructora', 'carguero'];
export const flagship = (f: { ships: Partial<Record<ShipCls, number>> }): ShipCls => SHIP_RANK.find((c) => (f.ships[c] ?? 0) > 0) ?? 'carguero';
/** Separa naves de una clase (todas, o solo `n`) en una flota nueva. */
export function splitFleet(id: string, cls: ShipCls, n?: number): string | null {
  const have = (() => {
    const g = gstate();
    return (g && fleetById(g, id)?.ships[cls]) ?? 0;
  })();
  return splitShips(id, { [cls]: n ?? have });
}
/** Separa un conjunto concreto de naves ({clase: cuántas}) en una flota nueva. Devuelve el error o null. */
export function splitShips(id: string, pick: Partial<Record<ShipCls, number>>): string | null {
  const g = gstate();
  const f = g && fleetById(g, id);
  if (!g || !f) return L('Esa flota ya no existe.', 'That fleet no longer exists.');
  if (f.prog) return L('Espera a que llegue a un sistema.', 'Wait until it arrives at a system.');
  const take: Partial<Record<ShipCls, number>> = {};
  let n = 0;
  for (const [c, v] of Object.entries(pick) as [ShipCls, number | undefined][]) {
    const k = Math.max(0, Math.min(f.ships[c] ?? 0, Math.floor(v ?? 0)));
    if (k) ((take[c] = k), (n += k));
  }
  if (!n) return L('No has elegido ninguna nave.', 'You have not selected any ship.');
  if (n >= shipCount(f)) return L('Esas son todas las naves de la flota: no queda nada que separar.', 'Those are all the ships in the fleet: nothing left to split.');
  for (const [c, k] of Object.entries(take) as [ShipCls, number][]) {
    f.ships[c] = (f.ships[c] ?? 0) - k;
    if (!f.ships[c]) delete f.ships[c];
  }
  const nf = newFleet(g, f.at, take);
  for (const c of Object.keys(take) as ShipCls[])
    if (f.tpl?.[c]) {
      nf.tpl = { ...(nf.tpl ?? {}), [c]: f.tpl[c] };
      if (!f.ships[c]) delete f.tpl[c];
    }
  if (f.hull !== undefined) nf.hull = f.hull;
  nf.xp = f.xp;
  if (f.pir) nf.pir = [...f.pir];
  if (f.merc) nf.merc = f.merc;
  if (f.mercDe) (nf.mercDe = f.mercDe), (nf.mercK = f.mercK);
  if (troopCap(nf) > 0) {
    const keep = f.legion ? legionReserve(g, f) : 0; // la legión se queda en la flota original
    nf.troops = Math.max(0, Math.min(f.troops - keep, troopCap(nf)));
    f.troops -= nf.troops;
  }
  f.troops = Math.min(f.troops, troopCap(f));
  // la carga que ya no cabe en la flota original pasa a la nueva (si puede llevarla)
  let over = Object.values(f.cargo).reduce((a, v) => a + (v ?? 0), 0) - cargoCap(f);
  for (const [k, v] of Object.entries(f.cargo)) {
    if (over <= 0) break;
    const mv = Math.min(v ?? 0, over, cargoCap(nf) - Object.values(nf.cargo).reduce((a, x) => a + (x ?? 0), 0));
    if (mv <= 0) continue;
    f.cargo[k as GRes] = (v ?? 0) - mv;
    nf.cargo[k as GRes] = (nf.cargo[k as GRes] ?? 0) + mv;
    over -= mv;
  }
  save();
  return null;
}
/** Une en una sola flota un conjunto concreto de flotas paradas en el mismo sistema (la de mayor rango la encabeza). */
export function formFrom(ids: string[]): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const fs = ids.map((id) => fleetById(g, id)).filter((f): f is Fleet => !!f);
  if (fs.length < 2) return L('Elige al menos dos flotas (Ctrl + clic).', 'Select at least two fleets (Ctrl + click).');
  if (fs.some((f) => f.prog || f.at !== fs[0].at)) return L('Tienen que estar todas paradas en el mismo sistema.', 'All selected fleets must be stationed in the same system.');
  const [head, ...rest] = [...fs].sort((x, y) => SHIP_RANK.indexOf(flagship(x)) - SHIP_RANK.indexOf(flagship(y)) || shipCount(y) - shipCount(x));
  const left: string[] = [];
  for (const f of rest) {
    const why = mergeFleets(head.id, f.id);
    if (why) left.push(`${f.name} (${why})`);
  }
  return left.length ? L(`Unidas en ${head.name}, salvo: ${left.join(' · ')}`, `Merged into ${head.name}, except: ${left.join(' · ')}`) : null;
}
export function recruitBlock(g: GState): string | null {
  if (eco(g).labor < TROOP_LABOR) return L(`Necesitas ${TROOP_LABOR} de mano de obra.`, `You need ${TROOP_LABOR} labor.`);
  if (!canPay(g, troopCost())) return L(`Necesitas ${bagText(troopCost())}.`, `You need ${bagText(troopCost())}.`);
  return null;
}
export function recruit(): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = recruitBlock(g);
  if (why) return why;
  pay(g, troopCost());
  eco(g).labor -= TROOP_LABOR;
  fl(g).troops += 1;
  save();
  return null;
}
/** Embarca (o desembarca) escuadras en Roca Negra. */
export function embark(id: string, on: boolean): string | null {
  const g = gstate();
  const f = g && fleetById(g, id);
  if (!g || !f) return L('Esa flota ya no existe.', 'That fleet no longer exists.');
  if (f.at !== galaxy(g).home || f.prog) return L('Solo en Roca Negra.', 'Only at Black Rock.');
  const s = fl(g);
  if (on) {
    if (!troopCap(f)) return L(`${f.name} no lleva naves de transporte (lanzadera o barcaza): no puede embarcar escuadras.`, `${f.name} has no troop transports (shuttle or barge): it cannot embark squads.`);
    const n = Math.min(s.troops, troopCap(f) - f.troops);
    if (!n) return s.troops ? L('Las bodegas van llenas.', 'Troop bays are full.') : L('No hay escuadras en Roca Negra: recluta.', 'No squads at Black Rock: recruit some.');
    f.troops += n;
    s.troops -= n;
  } else {
    const keep = f.legion ? legionReserve(g, f) : 0;
    s.troops += f.troops - keep;
    f.troops = keep;
  }
  save();
  return null;
}

// ───────── patrullas en la niebla ─────────
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const turnRng = (g: GState, salt: string) => rng((g.seed ^ Math.imul(g.turn, 7919) ^ hash(salt)) >>> 0);
const PATROL_STR: Record<Patrol['fac'], [number, number]> = { imperio: [3, 6], tau: [3, 5], orkos: [2, 7], piratas: [1, 4], anarquia: [0, 0], libre: [1, 4], llama: [0, 0] };
export const PATROL_NAME: Record<Patrol['fac'], string> = {
  get imperio() {
    return L('Patrulla de la Armada', 'Navy Patrol');
  },
  get tau() {
    return L('Escuadrilla de la Flota Aérea', 'Air Caste Squadron');
  },
  get orkos() {
    return L('Chatarreroz orkoz', 'Ork Freebooterz');
  },
  get piratas() {
    return L('Piratas', 'Pirates');
  },
  anarquia: '',
  get libre() {
    return L('Piratas', 'Pirates');
  },
  get llama() {
    return L('Hueste de la Llama Negra', 'Black Flame Host');
  },
};
export const PATROL_COLOR: Record<Patrol['fac'], string> = { imperio: '#E2B865', tau: '#38bdf8', orkos: '#84cc16', piratas: '#c084fc', anarquia: '#ef4444', libre: '#c084fc', llama: '#f97316' };
const homeTurf = (g: GState, p: Patrol, sys: string) => (p.fac === 'piratas' ? galaxy(g).byId[sys].region === 'muerta' && ownerOf(g, sys) === 'libre' : ownerOf(g, sys) === p.fac);

function seedPatrols(g: GState) {
  const gal = galaxy(g);
  const r = rng(g.seed ^ 0x5eed);
  const s = fl(g);
  const add = (fac: Patrol['fac'], pool: string[], n: number) => {
    for (let i = 0; i < n && pool.length; i++) {
      const [lo, hi] = PATROL_STR[fac];
      s.patrols.push({ id: `p${fac[0]}${i}`, fac, at: pool[Math.floor(r() * pool.length)], str: lo + Math.floor(r() * (hi - lo + 1)) });
    }
  };
  for (const fac of HOSTILE) {
    const pool = gal.systems.filter((x) => x.owner === fac).map((x) => x.id);
    add(fac, pool, Math.round(pool.length / 6));
  }
  // los piratas, en la zona muerta pero lejos de tu cuna
  const homeS = gal.byId[gal.home];
  const dead = gal.systems.filter((x) => x.region === 'muerta' && Math.hypot(x.x - homeS.x, x.y - homeS.y) > 260).map((x) => x.id);
  add('piratas', dead, 9);
}

/** Las patrullas se mueven. Con Amenaza alta, las imperiales van hacia tus fronteras. */
/** Bandas piratas de frontera: siempre hay unas cuantas merodeando a 2–3 saltos de tus sectores (débiles: para probar
 * tus naves, los abordajes y las primeras batallas). Cada 3 turnos repone las que falten. */
export const RAIDERS = 4;
function frontierPirates(g: GState) {
  const gal = galaxy(g);
  const s = fl(g);
  const own = gal.systems.filter((x) => ownerOf(g, x.id) === 'anarquia').map((x) => x.id);
  if (!own.length) return;
  // distancia en saltos desde tus sectores
  const dist = new Map<string, number>(own.map((id) => [id, 0]));
  let front = own;
  for (let d = 1; d <= 3; d++) {
    const next: string[] = [];
    for (const a of front)
      for (const l of gal.adj[a]) {
        const b = other(l, a);
        if (l.kind === 'salto' || dist.has(b)) continue;
        dist.set(b, d);
        next.push(b);
      }
    front = next;
  }
  const near = s.patrols.filter((p) => p.fac === 'piratas' && (dist.get(p.at) ?? 9) <= 3).length;
  if (near >= RAIDERS || (near > 0 && g.turn % 3 !== 0)) return;
  const spots = [...dist].filter(([id, d]) => d >= 2 && ownerOf(g, id) === 'libre' && !gal.byId[id].capital && !s.patrols.some((p) => p.at === id)).map(([id]) => id);
  const r = rng(((g.seed ^ Math.imul(g.turn + 1, 7907)) >>> 0) ^ 0x9124);
  for (let i = near; i < RAIDERS && spots.length; i++) {
    const at = spots.splice(Math.floor(r() * spots.length), 1)[0];
    // las primeras bandas son flojas (fuerza 1–2: una corbeta con una lanzadera se las lleva); luego, hasta 3
    s.patrols.push({ id: `px${g.turn}_${i}`, fac: 'piratas', at, str: 1 + Math.floor(r() * (g.turn < 25 ? 2 : 3)), nest: at });
  }
}
function movePatrols(g: GState) {
  frontierPirates(g);
  const gal = galaxy(g);
  const mine = gal.systems.filter((s) => ownerOf(g, s.id) === 'anarquia');
  const nearMine = (id: string) => Math.min(...mine.map((m) => Math.hypot(m.x - gal.byId[id].x, m.y - gal.byId[id].y)));
  for (const p of fl(g).patrols) {
    if (p.goal || p.civil || p.dest || p.held) continue; // las que mueve su consejo (rivales.ts) no vagan; las trabadas, tampoco
    const r = turnRng(g, p.id);
    if (r() > 0.6) continue;
    const opts = gal.adj[p.at].map((l) => other(l, p.at)).filter((x) => !gal.byId[x].capital || ownerOf(g, x) === p.fac);
    if (!opts.length) continue;
    const hunt = p.fac === 'imperio' && r() < g.threat / 30 && !atPeace('imperio', g);
    // las bandas de frontera merodean en torno a su guarida, por sistemas sin dueño
    const free = p.nest
      ? opts.filter((x) => ownerOf(g, x) === 'libre' && (x === p.nest || gal.adj[p.nest!].some((l) => other(l, p.nest!) === x)))
      : opts.filter((x) => homeTurf(g, p, x) || (hunt && ownerOf(g, x) !== 'anarquia'));
    const pool = free.length ? free : [];
    if (!pool.length) continue;
    p.at = hunt ? pool.sort((a, b) => nearMine(a) - nearMine(b))[0] : pool[Math.floor(r() * pool.length)];
  }
}

// ───────── fin de turno ─────────

/** Mueve todas las flotas, resuelve peligros y encuentros, avanza astilleros y convoyes. Devuelve notas. */
/** Bota las naves terminadas de ese astillero (cada una sale como flota propia). */
export function launchReady(g: GState, sys: string, notes: string[]) {
  const y = fl(g).yards[sys];
  if (!y) return;
  const gal = galaxy(g);
  for (const b of y.queue.filter((x) => x.left <= 0)) {
    // cada nave botada sale sola, como flota propia: tú decides después a qué flota se une (Formar flota / unir)
    const nf = newFleet(g, sys, { [b.cls]: 1 });
    completeMilestone(g, b.operation);
    if (b.tpl) nf.tpl = { [b.cls]: b.tpl };
    if (b.dest) {
      // 🌱 la nave colonia pedida desde un planeta zarpa sola hacia él
      const body = gal.byId[b.dest.sys]?.bodies.find((x) => x.id === b.dest!.body);
      nf.name = L(`Colonos de ${body?.name ?? gal.byId[b.dest.sys].name}`, `${body?.name ?? gal.byId[b.dest.sys].name} Settlers`);
      nf.colon = b.dest;
      nf.path = pathFor(g, nf, b.dest.sys) ?? [];
      notes.push(L(`🌱 Botada la nave colonia en ${gal.byId[sys].name}: zarpa hacia ${body?.name ?? gal.byId[b.dest.sys].name} (${((t) => (t === 1 ? '1 turno' : `${t} turnos`))(etaTurns(g, nf))} de viaje).`, `🌱 Colony ship launched at ${gal.byId[sys].name}: sailing for ${body?.name ?? gal.byId[b.dest.sys].name} (${etaTurns(g, nf)} turns).`));
      continue;
    }
    notes.push(
      L(
        `⚓ Botad${una(b.cls) === 'un' ? 'o' : 'a'} ${una(b.cls)} ${SHIPS[b.cls].name.toLowerCase()} en ${gal.byId[sys].name}: la flota ${nf.name} espera tus órdenes.`,
        `⚓ Launched a ${SHIPS[b.cls].name.toLowerCase()} at ${gal.byId[sys].name}: fleet ${nf.name} awaits your orders.`,
      ),
    );
    log(
      g,
      'flota',
      L(
        `⚓ Botad${una(b.cls) === 'un' ? 'o' : 'a'} ${una(b.cls)} ${SHIPS[b.cls].name.toLowerCase()} en ${gal.byId[sys].name}.`,
        `⚓ Launched a ${SHIPS[b.cls].name.toLowerCase()} at ${gal.byId[sys].name}.`,
      ),
    );
  }
  y.queue = y.queue.filter((x) => x.left > 0);
}
/** Avanza la flota por su ruta gastando hasta `budget` turnos de movimiento (rutas, peajes piratas, peligros, alarma). */
function advance(g: GState, f: Fleet, budget: number, _r: () => number, notes: string[], arrived?: () => void, onRaid?: (site: string, percent: number) => void): { left: number; alarm: number } {
  const gal = galaxy(g);
  let alarm = 0;
  while (budget > EPS && f.path.length) {
    const l = laneBetween(g, f.at, f.path[0]);
    if (!l) {
      f.path = [];
      break;
    }
    // los convoyes zarpan solos por rutas tranquilas (Amenaza 3 o menos, con algo de riesgo); por las peligrosas, solo con escolta
    if (!f.prog && f.convoy && convoyLaneBlocked(f, l)) {
      f.wait = L(
        `Amenaza ${l.danger} en la ruta a ${gal.byId[f.path[0]].name} y solo ${armada(f)} de Armada: los cargueros no zarpan sin escolta. Únele naves de combate.`,
        `Threat ${l.danger} on the lane to ${gal.byId[f.path[0]].name} with only ${armada(f)} Fleet Power: freighters won't sail unescorted. Merge combat ships in.`,
      );
      break;
    }
    const c = laneCost(g, f, l);
    const rest = (1 - f.prog / l.len) * c;
    if (budget < rest - EPS) {
      f.prog += (budget / c) * l.len;
      budget = 0;
      break;
    }
    budget -= rest;
    f.prog = 0;
    f.at = f.path.shift()!;
    const toll = pirateToll(g, f, f.at);
    if (toll) {
      notes.push(toll.note);
      onRaid?.(f.at, toll.percent);
    }
    // 🤫 convoyes sin alarma (Hipervías Mayores) y 👻 la flota invisible (El Velo del Rey) no suben la Amenaza
    const silent = (f.convoy && unlocked(g, 'nuevo:convoy_sin_alarma')) || (f.velo && unlocked(g, 'nuevo:flota_invisible'));
    if (!silent) alarm += Math.max(0, l.alarm - alarmCut() - laneEase(l.kind, g)) * Math.ceil(shipCount(f) / 3);
    // sin pérdidas abstractas: una nave solo la hunden flotas reales (patrullas, piratas, defensas), al acabar el turno
    if (!f.path.length) arrived?.();
  }
  return { left: Math.max(0, budget), alarm };
}
export function fleetsTurn(g: GState): string[] {
  const notes: string[] = [];
  const s = fl(g);
  const gal = galaxy(g);
  const net = network(g);
  // botín sin decidir: si la flota ya no existe o pasan 3 turnos, la tripulación de presa lo desguaza
  for (const c of [...(s.botin ?? [])])
    if (!s.fleets.some((x) => x.id === c.fid) || g.turn - c.turn >= 3) {
      const t = scrapCapture(g, c.id);
      if (t) notes.push(t);
    }
  // astilleros
  for (const [sys, y] of Object.entries(s.yards)) {
    if (ownerOf(g, sys) !== 'anarquia') continue;
    for (const b of y.queue.slice(0, y.lvl)) b.left -= 1; // una nave por grada; las demás esperan
    launchReady(g, sys, notes);
  }
  // movimiento
  let alarm = 0;
  for (const f of s.fleets) {
    const r = turnRng(g, f.id);
    // convoy: carga, descarga y nuevo destino
    let held = false;
    const stopOk = (sys: string) => ownerOf(g, sys) === 'anarquia' || isSite(g, sys);
    const convoyStep = () => {
      if (!f.convoy || f.path.length) return;
      if (f.convoy.ally) return allyConvoyStep(g, f, notes);
      // ruta de 2 paradas (a ⇄ b) o, con Bodegas Reforzadas, circular de 3 (a → b → c → a)
      const { a } = f.convoy;
      const stops = [a, f.convoy.b, f.convoy.c].filter(Boolean) as string[];
      const i = stops.indexOf(f.at);
      if (i < 0) {
        f.path = pathFor(g, f, a) ?? [];
        return;
      }
      const here = stops[i];
      // una parada que ya no es tuya no recibe ni entrega nada: la carga se conserva y se pasa a la siguiente válida
      const there = stops.map((_, n) => stops[(i + 1 + n) % stops.length]).find((s) => s !== here && stopOk(s));
      if (!stopOk(here) || !there) {
        held = true;
        const why = L(`Parada perdida: ${gal.byId[!stopOk(here) ? here : stops.find((s) => !stopOk(s)) ?? here].name}.`, `Stop lost: ${gal.byId[!stopOk(here) ? here : stops.find((s) => !stopOk(s)) ?? here].name}.`);
        if (f.wait !== why) notes.push(L(`📦 El convoy ${f.name} se detiene: ${why} Conserva su carga hasta que se reasigne la ruta.`, `📦 Convoy ${f.name} halts: ${why} It keeps its cargo until the route is reassigned.`));
        f.wait = why;
        return;
      }
      // descarga en el almacén de este extremo (lo que no cabe, se pierde)
      const got: Bag = {};
      let lost = 0;
      for (const bag of [f.cargo, f.sup ?? {}])
        for (const [k, v] of Object.entries(bag)) {
          if (!v) continue;
          got[k as GRes] = (got[k as GRes] ?? 0) + v;
          lost += putAt(g, here, k as GRes, v);
        }
      f.cargo = {};
      f.sup = {};
      if (Object.values(got).reduce((sum, amount) => sum + amount, 0) > lost) {
        reportConvoyDelivery(g, f.id, here);
        completeMilestone(g, f.convoy.operation, here);
      }
      if (Object.values(got).some((v) => v))
        notes.push(
          L(
            `📦 El convoy ${f.name} descarga ${bagText(got)} en ${gal.byId[here].name}.${lost ? ` No caben ${fmt(lost)}: faltan silos.` : ''}`,
            `📦 Convoy ${f.name} unloads ${bagText(got)} at ${gal.byId[here].name}.${lost ? ` ${fmt(lost)} lost: not enough silos.` : ''}`,
          ),
        );
      const st = stockOf(g, here);
      let room = cargoCap(f);
      // 📦 primero, lo pedido para obras allí (entero si cabe; en Roca Negra puede tirar de la reserva, no de la comida)
      const ord = ordersAt(g, there);
      for (const k of GRES) {
        const lack = Math.max(0, (ord[k] ?? 0) - (stockOf(g, there)[k] ?? 0));
        if (!lack || room <= 0) continue;
        const avail = here === gal.home ? Math.max(0, (st[k] ?? 0) - (eatsOf(g, here)[k] ?? 0) * 5) : spareOf(g, here, k);
        const n = Math.floor(Math.min(lack, avail, room));
        if (n <= 0) continue;
        f.cargo[k] = (f.cargo[k] ?? 0) + n;
        st[k] = (st[k] ?? 0) - n;
        room -= n;
      }
      // después, lo que aquí sobra y allí hace falta, repartiendo el resto de la bodega en proporción
      const plan: Bag = {};
      for (const k of GRES) {
        const n = Math.min(spareOf(g, here, k), Math.max(0, wantOf(g, there, k) - (stockOf(g, there)[k] ?? 0) - (f.cargo[k] ?? 0)));
        if (n > 0) plan[k] = Math.floor(n);
      }
      const total = Object.values(plan).reduce((x, v) => x + (v ?? 0), 0);
      const k_ = Math.min(1, Math.max(0, room) / Math.max(1, total));
      for (const [k, v] of Object.entries(plan)) {
        const n = Math.floor((v ?? 0) * k_);
        if (n <= 0) continue;
        f.cargo[k as GRes] = (f.cargo[k as GRes] ?? 0) + n;
        st[k as GRes] = (st[k as GRes] ?? 0) - n;
      }
      f.path = pathFor(g, f, there) ?? [];
    };
    convoyStep();
    if (!held && !(f.convoy?.ally && !f.convoy.deal?.ok)) f.wait = undefined; // el convoy aliado sin trato sigue esperando
    // lo que le quede del turno (si ya se desplazó al momento, solo el resto)
    alarm += advance(g, f, moveLeft(g, f), r, notes, convoyStep, (site, percent) => {
      if (f.convoy && !f.convoy.ally) reportConvoyRaid(g, f.id, f.name, site, f.path.at(-1) ?? site, percent);
    }).alarm;
    f.mv = undefined;
  }
  // sistemas aislados sin convoy que los atienda (aviso cada 10 turnos)
  if (g.turn % 10 === 0) {
    const served = new Set(s.fleets.map((f) => f.convoy?.a));
    const lone = Object.entries(eco(g).stock).filter(
      ([id, b]) => id !== gal.home && ownerOf(g, id) === 'anarquia' && !hasColony(g, id) && !served.has(id) && Object.values(b).some((v) => (v ?? 0) > 5 * ECO),
    );
    if (lone.length)
      notes.push(
        L(
          `📦 ${lone.map(([id]) => gal.byId[id].name).join(', ')} acumula${lone.length > 1 ? 'n' : ''} recursos sin convoy que los traiga.`,
          `📦 ${lone.map(([id]) => gal.byId[id].name).join(', ')} ${lone.length > 1 ? 'are' : 'is'} stockpiling resources with no convoy to haul them.`,
        ),
      );
  }
  // Amenaza: sube con lo que se mueve a la vista, baja sola poco a poco
  alarm += s.alarmNow ?? 0; // lo que levantaron los desplazamientos al momento
  s.alarmNow = 0;
  s.undo = undefined;
  alarm = Math.round(alarm * alarmMult(g));
  g.threat = Math.max(0, g.threat + alarm - threatDecay());
  if (alarm >= 4) notes.push(L(`🚨 Tus movimientos por rutas vigiladas suben la Amenaza en ${alarm}.`, `🚨 Moving through patrolled lanes raises Threat by ${alarm}.`));
  // patrullas y encuentros: batalla naval simulada
  movePatrols(g);
  for (const f of s.fleets) {
    if (f.prog || !shipCount(f)) continue;
    const pirOk = pirateSafe(g, f);
    // primero las naves de guerra (la escolta); las civiles, al final
    const here = s.patrols.filter((p) => p.at === f.at && !atPeace(p.fac, g) && !(pirOk && (p.fac === 'piratas' || p.fac === 'libre'))).sort((a, b) => +!!a.civil - +!!b.civil);
    // trabadas que ya no tienen a su flota delante: sueltas
    for (const p of s.patrols) if (p.held && !s.fleets.some((x) => x.id === p.held!.f && x.at === p.at && !x.prog)) delete p.held;
    const fought = (f as Fleet & { fought?: number }).fought === g.turn; // ya combatió este turno a mano
    for (const p of here) {
      if (!shipCount(f)) break;
      if (!s.patrols.includes(p)) continue;
      if (fought && !p.civil) continue;
      // naves civiles rivales: si van solas y desprotegidas, se abordan y pasan a la causa
      // (nave colonia → tuya; convoy → un carguero tuyo y su carga saqueada). Con escolta, hay que vencerla antes.
      if (p.civil) {
        const escort = s.patrols.some((q) => q.fac === p.fac && q.at === p.at && !q.civil);
        if (escort || (!armada(f) && !f.troops)) continue;
        s.patrols = s.patrols.filter((x) => x !== p);
        g.threat += 1;
        const who = FAC_NAME[p.fac as keyof typeof FAC_NAME] ?? PATROL_NAME[p.fac];
        if (p.civil === 'colonia') {
          f.ships.colonia = (f.ships.colonia ?? 0) + 1;
          notes.push(
            L(
              `🚩 La flota ${f.name} aborda una nave colonia (${who}) sin escolta en ${gal.byId[f.at].name}: los colonos se rinden y la nave pasa a la causa.`,
              `🚩 Fleet ${f.name} boards an unescorted ${who} colony ship at ${gal.byId[f.at].name}: the colonists surrender and the ship joins the cause.`,
            ),
          );
        } else {
          const loot = civilLoot(p);
          for (const [k, v] of Object.entries(loot)) g.res[k as GRes] = (g.res[k as GRes] ?? 0) + (v ?? 0);
          f.ships.carguero = (f.ships.carguero ?? 0) + 1;
          notes.push(
            L(
              `📦 La flota ${f.name} aborda un convoy (${who}) sin escolta en ${gal.byId[f.at].name}: el carguero pasa a la causa y saqueas ${bagText(loot) || 'sus bodegas vacías'}.`,
              `📦 Fleet ${f.name} boards an unescorted ${who} convoy at ${gal.byId[f.at].name}: the freighter joins the cause and you plunder ${bagText(loot) || 'its empty holds'}.`,
            ),
          );
        }
        log(g, 'flota', L(`${p.civil === 'colonia' ? '🚩 Nave colonia' : '📦 Convoy'} rival abordado en ${gal.byId[f.at].name}.`, `Rival ${p.civil === 'colonia' ? '🚩 colony ship' : '📦 convoy'} boarded at ${gal.byId[f.at].name}.`));
        continue;
      }
      // una flota con tropas y superioridad traba a los piratas en vez de hundirlos: un turno para ordenar el abordaje
      if (isPirate(p) && f.troops > 0 && armada(f) >= pirateBoardNeed(f, p.str) && p.held?.f !== f.id) {
        p.held = { f: f.id, turn: g.turn };
        notes.push(
          L(
            `🪝 ${f.name} traba a los piratas (fuerza ${p.str}) en ${gal.byId[f.at].name}: ábrela y pulsa «Abordar» para quedarte su nave. Si no, al acabar el turno los hundirá en combate naval.`,
            `🪝 ${f.name} pins down pirates (strength ${p.str}) at ${gal.byId[f.at].name}: open the fleet and press “Board” to seize their ship. Otherwise it will sink them in naval combat at turn end.`,
          ),
        );
        continue;
      }
      if (p.held?.f === f.id && p.held.turn >= g.turn) continue;
      delete p.held;
      notes.push(
        ...navalBattle(
          g,
          f,
          PATROL_NAME[p.fac],
          p.fac === 'libre' || p.fac === 'anarquia' ? 'piratas' : (p.fac as EnemyFac),
          p.str,
          { k: 'patrulla', id: p.id },
          p.hulls,
        ),
      );
    }
    // defensas orbitales de un sistema enemigo con guarnición
    const own = ownerOf(g, f.at);
    if (shipCount(f) && HOSTILE.includes(own) && !atPeace(own, g) && orbitalDefense(g, f.at) > 0 && (s.orbit?.[f.at] ?? -9) < g.turn - 1 && armada(f) > 0) {
      notes.push(
        ...navalBattle(g, f, L(`Defensas orbitales de ${gal.byId[f.at].name}`, `Orbital defenses of ${gal.byId[f.at].name}`), 'defensa', orbitalDefense(g, f.at), { k: 'defensa', id: f.at }),
      );
    }
  }
  const gone = s.fleets.filter((f) => !shipCount(f));
  for (const f of gone) notes.push(L(`✝ La flota ${f.name} ha sido aniquilada.`, `✝ Fleet ${f.name} has been wiped out.`));
  s.fleets = s.fleets.filter((f) => shipCount(f));
  // nuevas patrullas: los imperios reponen sus pérdidas despacio; los piratas renacen en la zona muerta
  if (g.turn % 12 === 0) {
    const before = s.patrols.length;
    const extra: Patrol[] = [];
    const r = turnRng(g, 'refuerzo');
    for (const fac of [...HOSTILE, 'piratas'] as Patrol['fac'][]) {
      const pool = gal.systems.filter((x) => (fac === 'piratas' ? x.region === 'muerta' && ownerOf(g, x.id) === 'libre' : ownerOf(g, x.id) === fac)).map((x) => x.id);
      const want = fac === 'piratas' ? 9 : Math.round(gal.systems.filter((x) => x.owner === fac).length / 6) + Math.floor(fac === 'imperio' ? g.threat / 10 : 0);
      if (s.patrols.filter((p) => p.fac === fac).length < want && pool.length) {
        const [lo, hi] = PATROL_STR[fac];
        extra.push({ id: `p${fac[0]}${g.turn}`, fac, at: pool[Math.floor(r() * pool.length)], str: lo + Math.floor(r() * (hi - lo + 1)) + Math.floor(g.turn / 100) });
      }
    }
    s.patrols.push(...extra);
    if (s.patrols.length > before) log(g, 'imperio', L('Llegan refuerzos a las patrullas de la galaxia.', 'Reinforcements arrive for patrols across the galaxy.'));
  }
  return notes;
}

// ───────── combate naval ─────────
export const orbitalDefense = (g: GState, sys: string) => {
  const gal = galaxy(g);
  const own = ownerOf(g, sys);
  if (!HOSTILE.includes(own)) return 0;
  return Math.max(0, (g.garrison[sys] ?? gal.byId[sys].garrison) + (gal.byId[sys].capital ? 4 : 0) + fortBonus(own, g));
};
/** Órbita dominada (este turno o el anterior): se puede desembarcar. */
export const orbitHeld = (g: GState, sys: string) => orbitalDefense(g, sys) === 0 || (fl(g).orbit?.[sys] ?? -9) >= g.turn - 1;

/** Veteranía de las tripulaciones enemigas: crece con la guerra (los piratas nunca pasan de novatos). */
export const enemyVet = (g: GState, fac: EnemyFac) => (fac === 'piratas' ? 0 : Math.min(3, Math.floor(g.turn / 60)));
/** Lo que cambia en la galaxia al acabar una batalla naval (se guarda en el registro por si la batalla se pausa). */
function applyCtx(g: GState, ctx: NavalRecord['ctx'], res: NonNullable<NavalRecord['result']>) {
  const s = fl(g);
  if (ctx?.k === 'patrulla') {
    const p = s.patrols.find((x) => x.id === ctx.id);
    if (!p) return;
    if (res.winner === 'P') {
      s.patrols = s.patrols.filter((x) => x !== p);
      if (p.fac !== 'piratas') g.threat += 3;
    } else {
      p.str = Math.max(1, p.str - res.killedE);
      if (p.hulls) p.hulls = enemyFleet(p.fac as EnemyFac, p.str);
    }
  } else if (ctx?.k === 'defensa' && res.winner === 'P') {
    (s.orbit ??= {})[ctx.id] = g.turn;
    g.threat += 2;
  }
}
const pauseNote = (rec: NavalRecord) =>
  L(
    `⚔ ¡Masa crítica en ${rec.pausa!.name}! En plena batalla de ${rec.where}, tus escuadras (${Math.round(rec.pausa!.troops)}) ya pueden tomar el puente. La batalla espera tu orden de asalto: ábrela.`,
    `⚔ Critical mass aboard the ${rec.pausa!.name}! Mid-battle at ${rec.where}, your squads (${Math.round(rec.pausa!.troops)}) can now storm the bridge. The battle awaits your order to assault: open it.`,
  );
/** Reanuda una batalla naval pausada con el resultado del asalto (sin resultado: se decide al instante). Si llega otra
 *  masa crítica, se vuelve a pausar; si no, se cierra y se aplica. */
export function resumeNaval(g: GState, id: string, r: NonNullable<NavalRecord['asaltos']>[number]['r']): string[] {
  const s = fl(g);
  const rec = s.naval?.find((x) => x.id === id);
  if (!rec?.pausa) return [];
  rec.asaltos = [...(rec.asaltos ?? []), { e: rec.pausa.e, r }];
  rec.resumeAt = rec.pausa.t;
  delete rec.pausa;
  const f = rec.ours.fid ? fleetById(g, rec.ours.fid) : undefined;
  const sim = simulate(rec, false, { pause: true });
  if (sim.pausa) {
    rec.pausa = sim.pausa;
    return [pauseNote(rec)];
  }
  if (!f) {
    rec.result = sim.result;
    return [];
  }
  return finishNaval(g, f, rec, sim);
}
/** ¿Puede esta flota trabar combate naval ahora mismo con esa patrulla? */
export function engageBlock(g: GState, f: Fleet, p: Patrol): string | null {
  if (f.prog) return L('La flota está en ruta.', 'The fleet is in transit.');
  if (p.at !== f.at) return L('La patrulla ya no está aquí.', 'The patrol is no longer here.');
  if (!armada(f)) return L('Hacen falta naves de guerra.', 'Warships are required.');
  if ((f as Fleet & { fought?: number }).fought === g.turn) return L('Esta flota ya ha combatido este turno.', 'This fleet has already fought this turn.');
  if (p.civil) return L('Es una nave civil: se aborda sola al acabar el turno.', 'It is a civilian ship: it is boarded automatically at turn end.');
  return null;
}
/** Combate naval ahora mismo contra una patrulla del sistema (para verlo en el radar). Devuelve las notas y la batalla. */
export function engagePatrol(fid: string, pid: string): { notes: string[]; rec?: NavalRecord; err?: string } {
  const g = gstate();
  if (!g) return { notes: [], err: L('No hay cruzada.', 'No active crusade.') };
  const f = fleetById(g, fid);
  const p = fl(g).patrols.find((x) => x.id === pid);
  if (!f || !p) return { notes: [], err: L('Ya no está.', 'It is gone.') };
  const why = engageBlock(g, f, p);
  if (why) return { notes: [], err: why };
  (f as Fleet & { fought?: number }).fought = g.turn;
  delete p.held;
  const notes = navalBattle(g, f, PATROL_NAME[p.fac], p.fac === 'libre' || p.fac === 'anarquia' ? 'piratas' : (p.fac as EnemyFac), p.str, { k: 'patrulla', id: p.id }, p.hulls);
  const s = fl(g);
  if (!shipCount(f)) s.fleets = s.fleets.filter((x) => x !== f);
  for (const n of notes) log(g, 'flota', n);
  save();
  return { notes, rec: s.naval?.at(-1) };
}
function navalBattle(g: GState, f: Fleet, name: string, fac: EnemyFac, str: number, ctx: NavalRecord['ctx'], hulls?: number[]): string[] {
  const s = fl(g);
  const gal = galaxy(g);
  const rec: NavalRecord = {
    id: `n${g.turn}-${f.id}-${(s.naval?.length ?? 0) + 1}`,
    v: 3,
    turn: g.turn,
    where: gal.byId[f.at].name,
    seed: (g.seed ^ Math.imul(g.turn, 104729) ^ hash(f.id + name)) >>> 0,
    ours: {
      name: f.name,
      fid: f.id,
      ships: { ...f.ships },
      ...(f.orden && f.orden !== 'avance' ? { orden: f.orden } : {}),
      ...(f.ordenes && Object.keys(f.ordenes).length ? { ordenes: { ...f.ordenes } } : {}),
      ...(f.masivo && unlocked(g, 'nuevo:abordaje_masivo') ? { masivo: true } : {}),
      ...(f.troops ? { troops: f.troops } : {}),
      ...(f.legion ? { legion: true } : {}),
      ...(f.pir?.includes('garfios') ? { garfios: true } : {}),
      ...(f.formacion && f.formacion !== 'pantalla' ? { formacion: f.formacion } : {}),
      ...(f.retirada && f.retirada !== 'nunca' ? { retirada: f.retirada } : {}),
      mods: { ...(f.mods ?? {}) },
      rank: Math.min(NAVAL_XP.length - 1, navalRank(f.xp) + (f.ships.acorazado ? 1 : 0)), // 🛳 el acorazado enardece a su flota
      // la batería orbital ya no da casco: sus plataformas luchan en la batalla (ver planet)
      tech: { ...navalBonus(g), hp: navalBonus(g).hp + (f.pir?.includes('chatarra') ? 15 : 0) },
      ...(fleetTpl(g, f) ? { tpl: fleetTpl(g, f) } : {}),
      ...((f.hull ?? 100) < 100 ? { hull: f.hull } : {}),
      ...(xenoEdge(g, fac) * (f.pir?.includes('canones') ? 1.15 : 1) > 1 ? { edge: xenoEdge(g, fac) * (f.pir?.includes('canones') ? 1.15 : 1) } : {}),
    },
    theirs: { name, fac, hulls: hulls?.length ? [...hulls] : enemyFleet(fac, Math.round(str * swarmMult(fac, g))), lvl: foeLevel(fac, g) + navalEdge(g, fac), doc: docsOf(fac, g), ...(enemyVet(g, fac) ? { rank: enemyVet(g, fac) } : {}) },
  };
  rec.ctx = ctx;
  // se libra en el sistema solar donde está la flota, con sus planetas (si hay defensas orbitales, junto a ellas)
  const mine = ownerOf(g, f.at) === 'anarquia' && fac !== 'defensa';
  rec.map = systemMap(gal.byId[f.at], rec.seed, { defended: fac === 'defensa', ours: mine });
  if (mine) {
    // tus defensas orbitales de la Cruzada: batería orbital (Obras) y misiles antiaéreos, escudo y minas (guarnición)
    const d = (g as GState & { gu?: { def?: Record<string, Partial<Record<string, number>>> } }).gu?.def?.[f.at] ?? {};
    const pl = { bateria: batteryHp(g, f.at) / 20, antiaerea: d.antiaerea ?? 0, escudo: d.escudo ?? 0, minas: d.minas ?? 0 };
    if (pl.bateria || pl.antiaerea || pl.minas) rec.ours.planet = pl;
  }
  const sim = simulate(rec, false, { pause: true });
  if (sim.pausa) {
    // tus escuadras han reunido la masa crítica dentro de una nave: la batalla espera a que se libre el asalto
    rec.pausa = sim.pausa;
    rememberNaval(s, rec);
    log(g, 'flota', pauseNote(rec));
    return [pauseNote(rec)];
  }
  return finishNaval(g, f, rec, sim);
}
function rememberNaval(s: FlState, rec: NavalRecord) {
  const all = [...(s.naval ?? []), rec];
  const recent = new Set(all.filter((r) => !r.pausa).slice(-30));
  s.naval = all.filter((r) => r.pausa || recent.has(r));
}

function finishNaval(g: GState, f: Fleet, rec: NavalRecord, sim: ReturnType<typeof simulate>): string[] {
  const s = fl(g);
  const fac = rec.theirs.fac;
  const name = rec.theirs.name;
  const { result, ents } = sim;
  rec.result = result;
  const mine = ents.filter((e) => e.side === 'P' && !e.fighter && e.alive);
  const integ = mine.length
    ? mine.reduce((a, e) => a + e.hp, 0) /
      Math.max(
        1,
        mine.reduce((a, e) => a + e.maxHp, 0),
      )
    : 1;
  afterNaval(g, f, (f.hull ?? 100) * integ, result.winner === 'P', fac, result.killedE);
  if (!s.naval?.includes(rec)) rememberNaval(s, rec);
  // bajas
  const lostText: string[] = [];
  for (const [c, n] of Object.entries(result.lostP)) {
    f.ships[c as ShipCls] = Math.max(0, (f.ships[c as ShipCls] ?? 0) - n);
    if (!f.ships[c as ShipCls]) delete f.ships[c as ShipCls];
    lostText.push(`${n} ${HULLS[c as ShipCls].name.toLowerCase()}`);
  }
  if (result.troopsLost) f.troops = Math.max(0, f.troops - result.troopsLost);
  f.troops = Math.min(f.troops, troopCap(f));
  // naves tomadas al abordaje: quedan como botín (desguazar ya, o ganar el abordaje en el tablero y quedártela)
  const prize: Partial<Record<GRes, number>> = {};
  const mix = CIVIL_MIX[fac] ?? { oro: 0.5, adamantium: 0.3, armas: 0.2 };
  const bag = (str: number) => Object.fromEntries(Object.entries(mix).map(([k, v]) => [k, Math.round((v ?? 0) * str * 3 * ECO)])) as Partial<Record<GRes, number>>;
  if (result.taken?.length) {
    s.botin = [
      ...(s.botin ?? []),
      ...result.taken.map((t, i) => ({ id: `${rec.id}-b${i}`, fid: f.id, name: t.name, fac, str: t.str, cls: keepCls(t.str), mobile: t.mobile, prize: bag(t.str), estado: 'abordada' as const, turn: g.turn })),
    ];
  }
  // las que se hundieron después de tomarlas solo dejan lo que se pudo sacar a tiempo
  const sunk = (result.capturedStr ?? 0) - (result.taken ?? []).reduce((a, t) => a + t.str, 0);
  if (sunk > 0) {
    Object.assign(prize, bag(sunk / 2));
    for (const [k, v] of Object.entries(prize)) g.res[k as GRes] = (g.res[k as GRes] ?? 0) + (v ?? 0);
  }
  if (result.winner !== 'P') f.cargo = {};
  else if (cargoOf(f) > cargoCap(f)) {
    const k_ = cargoCap(f) / Math.max(1, cargoOf(f));
    for (const k of Object.keys(f.cargo) as GRes[]) f.cargo[k] = Math.floor((f.cargo[k] ?? 0) * k_);
  }
  // experiencia
  const before = navalRank(f.xp);
  // veteranía: cuesta ganarla (umbrales en NAVAL_XP: 10, 30, 70, 150)
  f.xp = (f.xp ?? 0) + 1 + result.killedE + (result.winner === 'P' ? 2 : 0) + (result.captured ?? 0);
  const after = navalRank(f.xp);
  applyCtx(g, rec.ctx, result);
  navalResult(g, result.winner === 'P', fac);
  const out = [
    L(
      `${result.winner === 'P' ? '⚓ Victoria naval' : '💀 Derrota naval'} en ${rec.where}: ${f.name} contra ${name}${lostText.length ? ` · pierdes ${lostText.join(', ')}` : ' · sin bajas'}.`,
      `${result.winner === 'P' ? '⚓ Naval victory' : '💀 Naval defeat'} at ${rec.where}: ${f.name} vs ${name}${lostText.length ? ` · lost ${lostText.join(', ')}` : ' · no losses'}.`,
    ),
  ];
  if (result.captured)
    out.push(
      L(
        `⚔ Tus escuadras toman ${result.captured} nave${result.captured > 1 ? 's' : ''} al abordaje${result.taken?.length ? `: ${result.taken.length} a flote, en el botín de la flota (desguázala o libra el abordaje para quedártela)` : ''}${Object.keys(prize).length ? `; de las hundidas se salva ${bagText(prize)}` : ''}.${result.troopsLost ? ` Caen ${result.troopsLost} escuadras.` : ''}`,
        `⚔ Your squads seize ${result.captured} ship${result.captured > 1 ? 's' : ''} by boarding${result.taken?.length ? `: ${result.taken.length} still afloat, in the fleet’s spoils (scrap it or fight the boarding to keep it)` : ''}${Object.keys(prize).length ? `; from the sunk ones you salvage ${bagText(prize)}` : ''}.${result.troopsLost ? ` ${result.troopsLost} squads fall.` : ''}`,
      ),
    );
  else if (result.troopsLost) out.push(L(`⚔ Caen ${result.troopsLost} escuadras.`, `⚔ ${result.troopsLost} squads fall.`));
  // ⛓ de los pecios imperiales a veces sale un alto cargo: para el Coliseo
  const cap = result.winner === 'P' ? capturaTrasVictoria(g, fac, rec.where) : null;
  if (cap) out.push(cap);
  if (result.jumpedP) out.push(L(`🌀 ${result.jumpedP} nave${result.jumpedP > 1 ? 's' : ''} dañada${result.jumpedP > 1 ? 's' : ''} se salva${result.jumpedP > 1 ? 'n' : ''} saltando al hiperespacio.`, `🌀 ${result.jumpedP} damaged ship${result.jumpedP > 1 ? 's' : ''} escape${result.jumpedP > 1 ? '' : 's'} by jumping to warp.`));
  if (after > before)
    out.push(
      after === 4
        ? L(`🌟 La flota ${f.name} es ya LEGENDARIA: «${f.name}, ${epithet(f.id)}».`, `🌟 Fleet ${f.name} is now LEGENDARY: “${f.name}, ${epithet(f.id)}”.`)
        : L(`⬆ La flota ${f.name} asciende a ${NAVAL_RANKS[after]}.`, `⬆ Fleet ${f.name} is promoted to ${NAVAL_RANKS[after]}.`),
    );
  log(g, 'flota', out[0]);
  return out;
}
export const fleetTitle = (f: Fleet) => (navalRank(f.xp) === 4 ? `${f.name}, ${epithet(f.id)}` : f.name);

// ───────── módulos ─────────
export const energyCap = (f: Fleet) => each(f).reduce((a, [c, n]) => a + (HULLS[c].energy + 3 * (f.mods?.reactor ?? 0)) * n, 0);
export const energyUse = (f: Fleet, mods = f.mods ?? {}) => Object.entries(mods).reduce((a, [k, lvl]) => a + MODS[k as ModKind].energy * (lvl ?? 0) * shipCount(f), 0);
export const modCost = (f: Fleet, k: ModKind): Bag => Object.fromEntries(Object.entries(MODS[k].cost).map(([r_, v]) => [r_, (v ?? 0) * ECO * shipCount(f) * ((f.mods?.[k] ?? 0) + 1)])) as Bag;
export function modBlock(g: GState, f: Fleet, k: ModKind): string | null {
  if (f.prog || !fl(g).yards[f.at] || ownerOf(g, f.at) !== 'anarquia') return L('Solo en un astillero tuyo.', 'Only at one of your shipyards.');
  const lvl = (f.mods?.[k] ?? 0) + 1;
  if (lvl === 1) {
    const lock = lockReason(g, `mod:${k}`);
    if (lock) return lock;
  }
  if (lvl > MOD_MAX) return L('Ya está al máximo.', 'Already at max level.');
  if (lvl > yardLvl(g, f.at)) return L(`Necesita un astillero de nivel ${lvl}.`, `Requires a level ${lvl} shipyard.`);
  const next = { ...(f.mods ?? {}), [k]: lvl };
  const cap = k === 'reactor' ? energyCap(f) + 3 * shipCount(f) : energyCap(f);
  if (energyUse(f, next) > cap) return L(`Falta energía: ${energyUse(f, next)} de ${cap}. Instala o mejora el reactor.`, `Insufficient power: ${energyUse(f, next)} of ${cap}. Install or upgrade the reactor.`);
  const cost = modCost(f, k);
  if (!canPay(g, cost)) return L(`Necesitas ${bagText(cost)}.`, `You need ${bagText(cost)}.`);
  return null;
}
export function installMod(id: string, k: ModKind): string | null {
  const g = gstate();
  const f = g && fleetById(g, id);
  if (!g || !f) return L('Esa flota ya no existe.', 'That fleet no longer exists.');
  const why = modBlock(g, f, k);
  if (why) return why;
  pay(g, modCost(f, k));
  f.mods = { ...(f.mods ?? {}), [k]: (f.mods?.[k] ?? 0) + 1 };
  log(g, 'flota', L(`${MODS[k].sign} ${MODS[k].name} nivel ${f.mods[k]} en la flota ${f.name}.`, `${MODS[k].sign} ${MODS[k].name} level ${f.mods[k]} installed on fleet ${f.name}.`));
  save();
  return null;
}

/** Lo que ven tus flotas: su sistema y los vecinos. */
export const fleetEyes = (g: GState): string[] => fl(g).fleets.map((f) => f.at);

export function fleetsSnapshot(g: GState, vis: Set<string>) {
  const s = fl(g);
  const gal = galaxy(g);
  return {
    flotas: s.fleets.map(
      (f) =>
        L(`${f.name}: ${fleetText(f)} en ${gal.byId[f.at].name}${f.path.length ? ` rumbo a ${gal.byId[f.path[f.path.length - 1]].name}` : ''}${f.convoy ? ' (convoy)' : ''}${f.wait ? ` — parada: ${f.wait}` : ''}`, `${f.name}: ${fleetText(f)} at ${gal.byId[f.at].name}${f.path.length ? ` heading for ${gal.byId[f.path[f.path.length - 1]].name}` : ''}${f.convoy ? ' (convoy)' : ''}${f.wait ? ` — stop: ${f.wait}` : ''}`),
    ),
    astilleros: Object.entries(s.yards).map(([id, y]) => `${gal.byId[id].name} nivel ${y.lvl}${y.queue.length ? `, construyendo ${y.queue.map((b) => SHIPS[b.cls].name).join(', ')}` : ''}`),
    escuadras_en_roca_negra: s.troops,
    patrullas_enemigas_a_la_vista: s.patrols.filter((p) => vis.has(p.at)).map((p) => L(`${PATROL_NAME[p.fac]} (fuerza ${p.str}) en ${gal.byId[p.at].name}`, `${PATROL_NAME[p.fac]} (strength ${p.str}) at ${gal.byId[p.at].name}`)),
  };
}
export const resSign = (k: GRes) => GRES_INFO[k].sign;
