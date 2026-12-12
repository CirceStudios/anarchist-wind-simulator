// ☠ LA BAHÍA SIN ESTRELLAS: en toda partida hay un enclave pirata secreto que no sale en ningún mapa. Se encuentra
// reuniendo pistas (espías: «Seguir el rastro pirata»; naves científicas: «Rastrear firmas de salto»). Al encontrarlo,
// el Rey negocia con el Dios Pirata Morvax Corona-de-Óxido: mercado negro, encargos de ataque contra una facción en un
// sistema y un turno concretos, mejoras piratas para sus naves y mercenarios. Con respeto y muchos tratos turbios,
// la Bahía se declara anarquista: pasa a ser tuya y los piratas de todo el mapa se ponen a tu servicio.
// Azar propio (semilla + turno): no toca el de las batallas ni las flotas.
import { getLang, L } from '../../i18n';
import { canPay, galaxy, gstate, log, ownerOf, pay, save, type GRes, type GState, garrisonOf } from './estado';
import { ECO, x100 } from './escala';
import { other, rng } from './gen';
import { fl, newFleet, shipCount, type Fleet, type PirMod } from './flotas';
import { dip, LEADER, RIVALS, type Rival } from './diplomacia';
import { almaPrompt, aplicar, extraMsg, freshAlma, type Alma, type Tono } from '../alma/alma';
import { MORVAX } from '../alma/fichas';
import { contextoRed, trasCharla } from '../alma/red';
import { CLOSE_PROMPT, freshBond, MEM_PROMPT, remember, settle, trivialPenalty, type Bond } from './vinculos';

type Bag = Partial<Record<GRes, number>>;
export const enclaveName = () => L('La Bahía Sin Estrellas', 'The Starless Bay');
export const pirateGod = () => L('Morvax Corona-de-Óxido', 'Morvax Rust-Crown');
export const godTitle = () => L('el Dios Pirata', 'the Pirate God');
/** Pistas para dar con la Bahía (al menos una de espía y una de nave científica). */
export const CLUES_NEED = 4;
/** Para que la Bahía se declare anarquista. */
export const ANARCHY_REL = 80;
export const ANARCHY_TRADES = 10;

export interface Clue {
  turn: number;
  by: 'espia' | 'ciencia';
  sys: string;
  hops: number;
  text: string;
}
export interface Contract {
  id: string;
  fac: Rival;
  sys: string;
  turn: number;
  lvl: number; // 1 incursión · 2 saqueo · 3 asedio
  state: 'pendiente' | 'hecho' | 'fallido';
  text?: string;
}
export interface PirMsg {
  who: 'tu' | 'el';
  text: string;
  turn: number;
  tono?: Tono; // Turbopepino
  secreto?: string;
  voz?: string; // con marcas de voz
  nuevo?: boolean; // te escribió por su cuenta (Turbopepino, fase 5)
}
export interface Deal {
  id: string;
  give: Bag; // lo que pagas
  get: Bag; // lo que recibes
}
interface EnState {
  sys: string; // dónde está (secreto hasta encontrarla)
  clues: Clue[];
  traced: string[]; // sistemas ya rastreados
  scanTurn: Record<string, number>; // flota → turno del último rastreo
  rumor?: boolean;
  found?: number; // turno en que la encontraste
  rel: number; // respeto del Dios Pirata (0–100)
  trades: number; // tratos turbios cerrados
  anarchist?: number; // turno en que se declaró anarquista
  chat: PirMsg[];
  bond?: Bond;
  mem?: string[];
  closed?: number;
  alma?: Alma; // Turbopepino: cómo se siente hacia el Rey y qué secretos le ha contado
  offer?: Deal & { turn: number }; // trato propuesto en el chat
  taken: string[]; // tratos del mercado ya cerrados este turno
  takenTurn: number;
  contracts: Contract[];
  mercs: { fleet: string; until: number }[];
  n: number;
}

// ───────── dónde está: lejos de tu cuna, en la zona muerta ─────────
export function hopsFrom(g: GState, from: string): Map<string, number> {
  const gal = galaxy(g);
  const d = new Map<string, number>([[from, 0]]);
  let front = [from];
  while (front.length) {
    const next: string[] = [];
    for (const a of front)
      for (const l of gal.adj[a]) {
        const b = other(l, a);
        if (d.has(b)) continue;
        d.set(b, d.get(a)! + 1);
        next.push(b);
      }
    front = next;
  }
  return d;
}
function pickLair(g: GState): string {
  const gal = galaxy(g);
  const d = hopsFrom(g, gal.home);
  const ok = (s: (typeof gal.systems)[number]) => !s.capital && s.owner === 'libre' && d.has(s.id);
  let pool = gal.systems.filter((s) => ok(s) && s.region === 'muerta');
  if (pool.length < 4) pool = gal.systems.filter(ok);
  pool.sort((a, b) => d.get(b.id)! - d.get(a.id)! || a.id.localeCompare(b.id));
  const far = pool.slice(0, Math.max(3, Math.ceil(pool.length * 0.3)));
  return far[Math.floor(rng((g.seed ^ 0xb4e1a) >>> 0)() * far.length)].id;
}
export function en(g: GState): EnState {
  const x = g as GState & { enclave?: EnState };
  x.enclave ??= { sys: pickLair(g), clues: [], traced: [], scanTurn: {}, rel: 0, trades: 0, chat: [], taken: [], takenTurn: -1, contracts: [], mercs: [], n: 0 };
  x.enclave.alma ??= freshAlma(Math.max(30, x.enclave.rel));
  return x.enclave;
}
export const enFound = (g: GState) => en(g).found !== undefined;
export const enAnarchist = (g: GState) => en(g).anarchist !== undefined;

// ───────── el rastro ─────────
const dirs = () => [
  L('el este', 'east'),
  L('el sureste', 'southeast'),
  L('el sur', 'south'),
  L('el suroeste', 'southwest'),
  L('el oeste', 'west'),
  L('el noroeste', 'northwest'),
  L('el norte', 'north'),
  L('el noreste', 'northeast'),
];
function bearing(g: GState, from: string, to: string): string {
  const gal = galaxy(g);
  const a = gal.byId[from];
  const b = gal.byId[to];
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  return dirs()[(Math.round(ang / (Math.PI / 4)) + 8) % 8];
}
export function traceBlock(g: GState, sys: string): string | null {
  const e = en(g);
  if (e.found !== undefined) return L('La Bahía ya está encontrada.', 'The Bay has already been found.');
  if (e.traced.includes(sys)) return L('Este sistema ya está rastreado: prueba en otro (las pistas de varios sitios triangulan).', 'This system has already been traced: try another (clues from several sites triangulate).');
  return null;
}
/** Una pista nueva. Si con ella se completa el rastro, la Bahía aparece. */
export function addClue(g: GState, by: Clue['by'], sys: string, who: string): string[] {
  const e = en(g);
  const gal = galaxy(g);
  if (e.found !== undefined || e.traced.includes(sys)) return [];
  e.traced.push(sys);
  const hops = hopsFrom(g, sys).get(e.sys) ?? 99;
  const fuzz = Math.max(1, hops + ((g.turn + sys.length) % 3) - 1);
  const sname = gal.byId[sys].name;
  const dir = bearing(g, sys, e.sys);
  const text =
    by === 'espia'
      ? L(
          `🕵 «${who}» soborna a un contrabandista en ${sname}: hay un fondeadero pirata a unos ${fuzz} saltos, hacia ${dir}.`,
          `🕵 "${who}" bribes a smuggler in ${sname}: there is a pirate anchorage roughly ${fuzz} jumps ${dir}.`,
        )
      : L(
          `📡 La nave científica de ${who} sigue firmas de salto desde ${sname}: convergen a ${hops} saltos exactos.`,
          `📡 ${who}'s science ship tracks jump signatures from ${sname}: they converge exactly ${hops} jumps away.`,
        );
  e.clues.push({ turn: g.turn, by, sys, hops, text });
  const notes = [L(`☠ Pista ${Math.min(e.clues.length, CLUES_NEED)}/${CLUES_NEED} del enclave pirata. ${text}`, `☠ Pirate enclave clue ${Math.min(e.clues.length, CLUES_NEED)}/${CLUES_NEED}. ${text}`)];
  const kinds = new Set(e.clues.map((c) => c.by));
  const close = by === 'ciencia' && hops <= 1 && e.clues.length >= 2;
  if ((e.clues.length >= CLUES_NEED && kinds.size === 2) || close) {
    e.found = g.turn;
    e.rel = 25;
    e.chat.push({
      who: 'el',
      text: L(
        `«Vaya, vaya… el Rey Anarquista ha encontrado mi Bahía. Muy pocos llegan hasta aquí, y casi ninguno se marcha. Tú puedes quedarte a negociar. Soy ${pirateGod()}, y todo lo que brilla en este vacío acaba pasando por mis manos.»`,
        `"Well, well… the Anarchist King has found my Bay. Few ever make it this far, and fewer still leave. You may stay and bargain. I am ${pirateGod()}, and everything that glitters in this void ends up passing through my hands."`,
      ),
      turn: g.turn,
    });
    notes.push(
      L(
        `☠ ¡${enclaveName()}! Las pistas encajan: el enclave pirata secreto está en ${gal.byId[e.sys].name}. ${pirateGod()}, ${godTitle()}, te espera en el Comunicador.`,
        `☠ ${enclaveName()}! The clues match: the secret pirate enclave lies in ${gal.byId[e.sys].name}. ${pirateGod()}, ${godTitle()}, awaits you in Comms.`,
      ),
    );
    log(g, 'sistema', L(`☠ Encontrado el enclave pirata secreto: ${enclaveName()}, en ${gal.byId[e.sys].name}.`, `☠ Secret pirate enclave found: ${enclaveName()}, in ${gal.byId[e.sys].name}.`));
  } else if (e.clues.length >= CLUES_NEED)
    notes.push(L('☠ Te falta una pista de otro tipo (espía o nave científica) para triangular la Bahía.', '☠ You still need a clue of the other type (spy or science ship) to triangulate the Bay.'));
  return notes;
}
/** Nave científica: rastrea las firmas de salto piratas del sistema donde está (una vez por sistema y turno). */
export function scanBlock(g: GState, f: Fleet): string | null {
  if (!(f.ships.cientifica ?? 0)) return L('Hace falta una nave científica.', 'A science ship is required.');
  if (f.prog) return L('La flota está en ruta.', 'The fleet is in transit.');
  if (en(g).scanTurn[f.id] === g.turn) return L('Ya ha rastreado este turno.', 'Already traced this turn.');
  return traceBlock(g, f.at);
}
export function scanTrail(fleetId: string): { err?: string; notes?: string[] } {
  const g = gstate();
  const f = g && fl(g).fleets.find((x) => x.id === fleetId);
  if (!g || !f) return { err: L('Esa flota ya no existe.', 'That fleet no longer exists.') };
  const why = scanBlock(g, f);
  if (why) return { err: why };
  en(g).scanTurn[f.id] = g.turn;
  const notes = addClue(g, 'ciencia', f.at, f.name);
  save();
  return { notes };
}

// ───────── el mercado negro ─────────
/** Precio en oro de cada recurso (para tasar los tratos). */
export const PRICE: Record<GRes, number> = { ceramita: 1, alimentos: 0.6, agua: 0.5, bienes: 1.2, armas: 1.5, explosivos: 1.5, oro: 1, diamantes: 4, adamantium: 3, materia: 5 };
export const bagValue = (b: Bag) => Object.entries(b).reduce((a, [k, v]) => a + PRICE[k as GRes] * (v ?? 0), 0);
/** Tres tratos turbios por turno (cambian cada turno). */
export function market(g: GState): Deal[] {
  const r = rng((g.seed ^ Math.imul(g.turn + 3, 92821) ^ 0x5a1e) >>> 0);
  const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const cheap: GRes[] = ['oro', 'armas', 'explosivos', 'ceramita', 'bienes'];
  const rare: GRes[] = ['diamantes', 'adamantium', 'materia', 'armas', 'explosivos'];
  const e = en(g);
  const rate = 0.9 + e.rel / 250; // a más respeto, mejores precios
  return [0, 1, 2].map((i) => {
    const want = pick(rare);
    let give = pick(cheap);
    if (give === want) give = 'oro';
    const n = (2 + Math.floor(r() * 4)) * 5 * ECO; // 1.000–2.500 de lo que te dan
    const cost = Math.round((n * PRICE[want] * (1.05 + r() * 0.3)) / rate / PRICE[give] / ECO) * ECO;
    return { id: `m${g.turn}-${i}`, give: { [give]: cost }, get: { [want]: i === 2 ? Math.round(n / 2) : n } };
  });
}
export function dealBlock(g: GState, d: Deal): string | null {
  if (!enFound(g)) return L('Primero encuentra la Bahía.', 'Find the Bay first.');
  if (en(g).takenTurn === g.turn && en(g).taken.includes(d.id)) return L('Ya cerrado este turno.', 'Already closed this turn.');
  return canPay(g, d.give) ? null : L('No te llega para pagarlo.', 'You cannot afford it.');
}
function closeDeal(g: GState, d: Deal, relGain: number) {
  const e = en(g);
  pay(g, d.give);
  for (const [k, v] of Object.entries(d.get)) g.res[k as GRes] = (g.res[k as GRes] ?? 0) + (v ?? 0);
  if (e.takenTurn !== g.turn) {
    e.takenTurn = g.turn;
    e.taken = [];
  }
  e.taken.push(d.id);
  e.trades += 1;
  e.rel = Math.min(100, e.rel + relGain);
}
export function takeDeal(id: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const d = market(g).find((x) => x.id === id);
  if (!d) return L('Ese trato ya no está.', 'That deal is gone.');
  const why = dealBlock(g, d);
  if (why) return why;
  closeDeal(g, d, 3);
  log(g, 'sistema', L(`☠ Mercado negro de ${enclaveName()}: trato cerrado.`, `☠ ${enclaveName()} black market: deal struck.`));
  save();
  return null;
}
export function takeOffer(): string | null {
  const g = gstate();
  const o = g && en(g).offer;
  if (!g || !o) return L('No hay trato sobre la mesa.', 'No deal on the table.');
  if (o.turn !== g.turn) return L('Esa oferta ya caducó.', 'That offer has expired.');
  if (!canPay(g, o.give)) return L('No te llega para pagarlo.', 'You cannot afford it.');
  closeDeal(g, o, 4);
  en(g).offer = undefined;
  en(g).chat.push({ who: 'el', text: L('«Trato hecho. Así me gusta: rápido y sin preguntas.»', '"Deal struck. Just how I like it: fast and no questions."'), turn: g.turn });
  save();
  return null;
}

// ───────── encargos: que ataque a una facción en un sistema y un turno ─────────
export const RAID: { readonly name: string; sign: string; readonly text: string; gold: number; rel: number; hit: number }[] = [
  {
    get name() {
      return L('Incursión', 'Raid');
    },
    sign: '🗡',
    get text() {
      return L('Una banda rápida: quema muelles y baja la guarnición.', 'A fast warband: torches docks and lowers the garrison.');
    },
    gold: 20 * ECO,
    rel: 20,
    hit: 2,
  },
  {
    get name() {
      return L('Saqueo', 'Plunder');
    },
    sign: '🔥',
    get text() {
      return L('Media flota pirata: arrasa la guarnición y roba lo que pueda.', 'Half a pirate fleet: devastates the garrison and loots what it can.');
    },
    gold: 45 * ECO,
    rel: 40,
    hit: 4,
  },
  {
    get name() {
      return L('Asedio', 'Siege');
    },
    sign: '💀',
    get text() {
      return L('Lo peor de la Bahía: si la guarnición cae, el sistema queda libre.', 'The worst of the Bay: if the garrison falls, the system becomes free.');
    },
    gold: 90 * ECO,
    rel: 60,
    hit: 7,
  },
];
export const raidCost = (lvl: number, payWith: 'oro' | 'diamantes'): Bag => (payWith === 'oro' ? { oro: RAID[lvl - 1].gold } : { diamantes: Math.round(RAID[lvl - 1].gold / PRICE.diamantes) });
export function raidBlock(g: GState, sys: string, lvl: number, turn: number, payWith: 'oro' | 'diamantes'): string | null {
  const e = en(g);
  if (!enFound(g)) return L('Primero encuentra la Bahía.', 'Find the Bay first.');
  const own = ownerOf(g, sys);
  if (!(RIVALS as string[]).includes(own)) return L('Solo contra sistemas del Imperio, los t’au o los orkos.', 'Only against Imperium, T’au, or Ork systems.');
  if (galaxy(g).byId[sys].capital && lvl < 3) return L('Contra una capital solo sirve un asedio.', 'Against a capital, only a siege will do.');
  if (e.rel < RAID[lvl - 1].rel)
    return L(`${pirateGod()} no se juega a su gente por ti con tan poco respeto (necesita ${RAID[lvl - 1].rel}).`, `${pirateGod()} will not risk his crews for you with so little respect (needs ${RAID[lvl - 1].rel}).`);
  if (turn <= g.turn || turn > g.turn + 8) return L('Elige un turno entre el próximo y dentro de 8.', 'Pick a turn between next turn and 8 turns from now.');
  if (e.contracts.filter((c) => c.state === 'pendiente').length >= 3) return L('Ya tiene tres encargos tuyos en marcha.', 'He already has three contracts from you underway.');
  return canPay(g, raidCost(lvl, payWith)) ? null : L('No te llega para pagarlo.', 'You cannot afford it.');
}
export function hireRaid(sys: string, lvl: number, turn: number, payWith: 'oro' | 'diamantes'): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = raidBlock(g, sys, lvl, turn, payWith);
  if (why) return why;
  const e = en(g);
  pay(g, raidCost(lvl, payWith));
  e.contracts.push({ id: `c${++e.n}`, fac: ownerOf(g, sys) as Rival, sys, turn, lvl, state: 'pendiente' });
  e.trades += 1;
  e.rel = Math.min(100, e.rel + 2);
  const sname = galaxy(g).byId[sys].name;
  e.chat.push({
    who: 'el',
    text: L(
      `«${RAID[lvl - 1].name} contra ${sname}, turno ${turn}. Mis chicos estarán puntuales… más o menos.»`,
      `"${RAID[lvl - 1].name} on ${sname}, turn ${turn}. My lads will be on time… more or less."`,
    ),
    turn: g.turn,
  });
  save();
  return null;
}

// ───────── astillero pirata: mejoras para tus naves ─────────
export const PIR_MODS: Record<PirMod, { readonly name: string; sign: string; readonly text: string; per: Bag; rel: number }> = {
  baliza: {
    get name() {
      return L('Baliza de salvoconducto', 'Safe-conduct beacon');
    },
    sign: '🏴',
    get text() {
      return L('Los piratas reconocen la señal: no atacan a esta flota y las rutas peligrosas le hacen la mitad de daño.', 'Pirates recognize the signal: they do not attack this fleet and dangerous lanes deal half damage.');
    },
    per: x100({ oro: 4 }),
    rel: 10,
  },
  chatarra: {
    get name() {
      return L('Blindaje de chatarra', 'Scrap plating');
    },
    sign: '🔩',
    get text() {
      return L('Planchas soldadas a lo bruto: +15 % de casco en combate naval.', 'Crudely welded hull plates: +15% hull in naval combat.');
    },
    per: x100({ oro: 3, diamantes: 1 }),
    rel: 25,
  },
  canones: {
    get name() {
      return L('Cañones de saqueo', 'Looted cannons');
    },
    sign: '💥',
    get text() {
      return L('Baterías robadas y sobrecargadas: +15 % de daño en combate naval.', 'Stolen, overcharged batteries: +15% damage in naval combat.');
    },
    per: x100({ oro: 4, diamantes: 2 }),
    rel: 40,
  },
  garfios: {
    get name() {
      return L('Garfios magnéticos', 'Magnetic grapples');
    },
    sign: '🪝',
    get text() {
      return L(
        'Abordaje pirata: basta con tres cuartos de la fuerza pirata en Armada para abordar a piratas, y con 1,5 veces (en vez del doble) para abordar a los demás.',
        'Pirate boarding: three-quarters of pirate Fleet Power suffices to board pirates, and 1.5x (instead of double) to board all others.',
      );
    },
    per: x100({ diamantes: 3, oro: 2 }),
    rel: 55,
  },
};
export const PIR_ORDER: PirMod[] = ['baliza', 'chatarra', 'canones', 'garfios'];
export const pirCost = (f: Fleet, k: PirMod): Bag => Object.fromEntries(Object.entries(PIR_MODS[k].per).map(([r, v]) => [r, (v ?? 0) * Math.max(1, shipCount(f))]));
export function pirBlock(g: GState, f: Fleet, k: PirMod): string | null {
  if (!enFound(g)) return L('Primero encuentra la Bahía.', 'Find the Bay first.');
  if (f.pir?.includes(k)) return L('Ya la lleva.', 'Already installed.');
  if (f.prog) return L('La flota está en ruta: los mecánicos piratas no alcanzan a una nave en marcha.', 'The fleet is in transit: pirate mechanics cannot catch a ship underway.');
  if (en(g).rel < PIR_MODS[k].rel) return L(`Necesitas ${PIR_MODS[k].rel} de respeto del Dios Pirata.`, `You need ${PIR_MODS[k].rel} Pirate God respect.`);
  return canPay(g, pirCost(f, k)) ? null : L('No te llega para pagarlo.', 'You cannot afford it.');
}
export function buyPir(fleetId: string, k: PirMod): string | null {
  const g = gstate();
  const f = g && fl(g).fleets.find((x) => x.id === fleetId);
  if (!g || !f) return L('Esa flota ya no existe.', 'That fleet no longer exists.');
  const why = pirBlock(g, f, k);
  if (why) return why;
  pay(g, pirCost(f, k));
  f.pir = [...(f.pir ?? []), k];
  const e = en(g);
  e.trades += 1;
  e.rel = Math.min(100, e.rel + 2);
  log(g, 'flota', L(`${PIR_MODS[k].sign} ${PIR_MODS[k].name} instalada en la flota ${f.name} (mecánicos de ${enclaveName()}).`, `${PIR_MODS[k].sign} ${PIR_MODS[k].name} installed on fleet ${f.name} (${enclaveName()} mechanics).`));
  save();
  return null;
}

// ───────── mercenarios ─────────
export const MERC: Record<'flotilla' | 'matones', { readonly name: string; sign: string; readonly text: string; gold: number; turns: number; rel: number }> = {
  flotilla: {
    get name() {
      return L('Flotilla mercenaria', 'Mercenary flotilla');
    },
    sign: '⚓',
    get text() {
      return L('2 corbetas y 1 destructor piratas a tus órdenes durante 12 turnos. Llegan a Roca Negra.', '2 pirate corvettes and 1 destroyer under your command for 12 turns. Arrives at Black Rock.');
    },
    gold: 40 * ECO,
    turns: 12,
    rel: 30,
  },
  matones: {
    get name() {
      return L('Matones a sueldo', 'Hired cutthroats');
    },
    sign: '🗡',
    get text() {
      return L('+2 escuadras de abordaje para siempre, en Roca Negra.', '+2 permanent boarding squads at Black Rock.');
    },
    gold: 25 * ECO,
    turns: 0,
    rel: 15,
  },
};
export type MercKind = keyof typeof MERC;
export const mercCost = (k: MercKind, payWith: 'oro' | 'diamantes'): Bag => (payWith === 'oro' ? { oro: MERC[k].gold } : { diamantes: Math.round(MERC[k].gold / PRICE.diamantes) });
export function mercBlock(g: GState, k: MercKind, payWith: 'oro' | 'diamantes'): string | null {
  if (!enFound(g)) return L('Primero encuentra la Bahía.', 'Find the Bay first.');
  if (en(g).rel < MERC[k].rel) return L(`Necesitas ${MERC[k].rel} de respeto del Dios Pirata.`, `You need ${MERC[k].rel} Pirate God respect.`);
  if (k === 'flotilla' && en(g).mercs.filter((m) => m.until > g.turn).length >= 2) return L('Ya tienes dos flotillas mercenarias.', 'You already have two mercenary flotillas.');
  return canPay(g, mercCost(k, payWith)) ? null : L('No te llega para pagarlo.', 'You cannot afford it.');
}
export function hireMerc(k: MercKind, payWith: 'oro' | 'diamantes'): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = mercBlock(g, k, payWith);
  if (why) return why;
  const e = en(g);
  pay(g, mercCost(k, payWith));
  if (k === 'flotilla') {
    const f = newFleet(g, galaxy(g).home, { corbeta: 2, destructor: 1 }, L(`Mercenarios de Morvax ${e.mercs.length + 1}`, `Morvax's Mercs ${e.mercs.length + 1}`));
    f.merc = g.turn + MERC.flotilla.turns;
    f.pir = ['baliza'];
    e.mercs.push({ fleet: f.id, until: f.merc });
  } else fl(g).troops += 2;
  e.trades += 1;
  e.rel = Math.min(100, e.rel + 2);
  log(g, 'flota', L(`☠ ${MERC[k].name} contratados en ${enclaveName()}.`, `☠ ${MERC[k].name} hired from ${enclaveName()}.`));
  save();
  return null;
}

// ───────── fin de turno ─────────
export function enclaveTurn(g: GState): string[] {
  const e = en(g);
  const gal = galaxy(g);
  const notes: string[] = [];
  if (!e.rumor && g.turn >= 6) {
    e.rumor = true;
    notes.push(
      L(
        `📜 En las cantinas de Roca Negra se habla de ${enclaveName()}: un enclave pirata que no sale en ningún mapa, gobernado por un tal ${pirateGod()}. Tus espías («Seguir el rastro pirata») y tus naves científicas («Rastrear firmas de salto») podrían dar con él.`,
        `📜 In the taverns of Black Rock, whispers speak of ${enclaveName()}: a pirate enclave on no chart, ruled by one ${pirateGod()}. Your spies (“Follow pirate trail”) and science ships (“Trace jump signatures”) might track it down.`,
      ),
    );
  }
  if (e.found === undefined) return notes;
  // encargos de ataque
  for (const c of e.contracts.filter((x) => x.state === 'pendiente' && x.turn <= g.turn)) {
    const name = gal.byId[c.sys].name;
    if (ownerOf(g, c.sys) !== c.fac) {
      c.state = 'fallido';
      c.text = L(
        `${name} ya no es de ${LEADER[c.fac].name}: los piratas se quedan el pago y se encogen de hombros.`,
        `${name} no longer belongs to ${LEADER[c.fac].name}: the pirates pocket your payment and shrug.`,
      );
      notes.push(`☠ ${c.text}`);
      continue;
    }
    const r = rng((g.seed ^ Math.imul(g.turn, 7717) ^ (c.id.length * 131 + c.lvl)) >>> 0);
    const gar = g.garrison[c.sys] ?? gal.byId[c.sys].garrison ?? 1;
    const hit = RAID[c.lvl - 1].hit + Math.floor(r() * 3) - (gal.byId[c.sys].capital ? 2 : 0);
    const left = Math.max(0, gar - Math.max(1, hit));
    c.state = 'hecho';
    if (left === 0 && c.lvl === 3 && !gal.byId[c.sys].capital) {
      g.owner[c.sys] = 'libre';
      if (g.explored.includes(c.sys)) g.known[c.sys] = 'libre';
      g.garrison[c.sys] = 1;
      c.text = L(
        `💀 Asedio pirata en ${name}: la guarnición de ${LEADER[c.fac].name} cae y el sistema queda libre (y fácil de tomar).`,
        `💀 Pirate siege at ${name}: ${LEADER[c.fac].name}'s garrison collapses and the system is left free (and ripe for the taking).`,
      );
    } else {
      g.garrison[c.sys] = Math.max(1, left);
      c.text = L(
        `${RAID[c.lvl - 1].sign} ${RAID[c.lvl - 1].name} pirata en ${name}: la guarnición de ${LEADER[c.fac].name} baja de ${gar} a ${Math.max(1, left)}.`,
        `${RAID[c.lvl - 1].sign} Pirate ${RAID[c.lvl - 1].name} at ${name}: ${LEADER[c.fac].name}'s garrison drops from ${gar} to ${Math.max(1, left)}.`,
      );
    }
    notes.push(`☠ ${c.text}`);
    log(g, 'sistema', c.text);
    // ¿se sabe quién pagó?
    if (r() < 0.3) {
      dip(g).rel[c.fac].att = Math.max(-100, dip(g).rel[c.fac].att - 6);
      notes.push(L(`🕵 ${LEADER[c.fac].name} descubre que el ataque lo pagaste tú: su actitud empeora.`, `🕵 ${LEADER[c.fac].name} learns you funded the raid: their attitude worsens.`));
    }
  }
  // mercenarios que cumplen contrato (también las partes que separaste de una flotilla)
  for (const f of fl(g).fleets.filter((x) => x.merc !== undefined && x.merc <= g.turn))
    notes.push(
      f.mercDe === 'compania'
        ? L(`⚓ La ${f.name} cumple su contrato y se marcha. Puedes volver a alquilarla en Flotas.`, `⚓ ${f.name} finishes its contract and leaves. You may hire it again under Fleets.`)
        : L(`☠ La flota ${f.name} cumple su contrato y vuelve a ${enclaveName()}. Puedes volver a contratarla.`, `☠ Fleet ${f.name} finishes its contract and returns to ${enclaveName()}. You may hire it again.`),
    );
  fl(g).fleets = fl(g).fleets.filter((x) => x.merc === undefined || x.merc > g.turn);
  e.mercs = e.mercs.filter((m) => m.until > g.turn);
  // la Bahía se declara anarquista
  if (e.anarchist === undefined && e.rel >= ANARCHY_REL && e.trades >= ANARCHY_TRADES) {
    e.anarchist = g.turn;
    if (ownerOf(g, e.sys) === 'libre') {
      g.owner[e.sys] = 'anarquia';
      g.garrison[e.sys] = 0;
      if (!g.explored.includes(e.sys)) g.explored.push(e.sys);
      g.known[e.sys] = 'anarquia';
    }
    // los atrincherados de los sistemas libres abren sus puertas
    for (const s of gal.systems) if (ownerOf(g, s.id) === 'libre' && garrisonOf(g, s.id) > 0) g.garrison[s.id] = 0;
    e.chat.push({
      who: 'el',
      text: L(
        '«Tantos tratos, tanto oro sucio… Al final eres de los nuestros, Rey. Desde hoy la Bahía ondea la bandera negra de la Anarquía, y cada pirata de este vacío navega para ti.»',
        '"So many deals, so much dirty gold… Turns out you’re one of us, King. From today on, the Bay flies the black banner of Anarchy, and every pirate in this void sails for you."',
      ),
      turn: g.turn,
    });
    notes.push(
      L(
        `🏴 ¡${enclaveName()} se declara ANARQUISTA! ${pirateGod()} iza tu bandera: el enclave funciona como uno de tus mundos y los piratas de todo el mapa pasan a tu servicio (no atacan tus naves ni tus rutas, los atrincherados abren sus puertas y te pagan un diezmo).`,
        `🏴 ${enclaveName()} declares itself ANARCHIST! ${pirateGod()} raises your banner: the enclave operates as one of your worlds and pirates across the map enter your service (they spare your ships and lanes, entrenched pirates open their gates, and they pay you a tithe).`,
      ),
    );
    log(g, 'sistema', L(`🏴 ${enclaveName()} se une a The Anarchist Wind: los piratas pasan a tu servicio.`, `🏴 ${enclaveName()} joins The Anarchist Wind: pirates enter your service.`));
  }
  // diezmo pirata
  if (e.anarchist !== undefined) {
    const bands = fl(g).patrols.filter((p) => p.fac === 'piratas').length;
    const gold = (3 + bands) * ECO;
    const gems = Math.round(ECO * (1 + bands / 4));
    g.res.oro = (g.res.oro ?? 0) + gold;
    g.res.diamantes = (g.res.diamantes ?? 0) + gems;
    const loc = getLang() === 'en' ? 'en-US' : 'es-ES';
    if (g.turn % 5 === 0)
      notes.push(
        L(
          `🏴 Diezmo pirata: +${gold.toLocaleString(loc)} de oro y +${gems.toLocaleString(loc)} de diamantes por turno.`,
          `🏴 Pirate tithe: +${gold.toLocaleString(loc)} gold and +${gems.toLocaleString(loc)} diamonds per turn.`,
        ),
      );
  }
  return notes;
}

// ───────── el canal con el Dios Pirata ─────────
export const persona = () =>
  L(
    `Eres ${pirateGod()}, ${godTitle()}: el señor de ${enclaveName()}, un enclave pirata secreto escondido en la zona muerta de la galaxia (Warhammer 40.000). Hablas con el Rey Anarquista (el jugador), caudillo de The Anarchist Wind. Eres un viejo renegado aumentado con implantes oxidados y una corona de chatarra, codicioso, burlón, elegante a su manera, desconfiado y peligroso; adoras el oro, los diamantes y los buenos tratos, odias al Imperio (te puso precio a la cabeza) y desprecias a los t'au por remilgados. Respetas a quien cumple y paga. Hablas en español de España, con frases cortas, ironía y jerga de muelle. No rompes el personaje.`,
    `You are ${pirateGod()}, ${godTitle()}: lord of ${enclaveName()}, a secret pirate enclave hidden in the dead zone of the galaxy (Warhammer 40,000). You are speaking with the Anarchist King (the player), warlord of The Anarchist Wind. You are an old renegade augmented with rusted implants and a crown of scrap—greedy, mocking, rakish in your own way, distrustful, and dangerous. You love gold, diamonds, and good bargains, hate the Imperium (they put a bounty on your head), and despise the T'au for being prim. You respect those who keep their word and pay up. Speak in crisp English with short sentences, dry irony, and void-dock slang. Never break character.`,
  );
async function ask(system: string, user: unknown): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system, user: JSON.stringify(user), max: 900 }),
      signal: AbortSignal.timeout(60000),
    });
    const d = (await r.json()) as { content?: string };
    return r.ok && d.content ? (JSON.parse(d.content) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
const RES_KEYS = Object.keys(PRICE) as GRes[];
function cleanBag(x: unknown): Bag {
  const out: Bag = {};
  if (!x || typeof x !== 'object') return out;
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) if (RES_KEYS.includes(k as GRes) && Number(v) > 0) out[k as GRes] = Math.min(8000, Math.round(Number(v) / 10) * 10);
  return out;
}
/** Hablas con él: DeepSeek responde en su papel; su respeto sube o baja y puede poner un trato sobre la mesa. */
export async function talkPirate(text: string): Promise<string | null> {
  const g0 = gstate();
  if (!g0) return null;
  const e0 = en(g0);
  if (e0.closed === g0.turn) return L(`«${pirateGod()} ha cortado la vox. Vuelve el turno que viene, Rey.»`, `"${pirateGod()} cut the vox. Come back next turn, King."`);
  e0.chat.push({ who: 'tu', text: text.slice(0, 400), turn: g0.turn });
  save();
  const j = await ask(
    `${persona()} ${L('Respuestas de 70 palabras como mucho.', 'Replies of 70 words at most.')}\n${almaPrompt(MORVAX, e0.alma!, {
      claves: L(
        `"trato": null o {"das": {recurso: cantidad}, "pides": {recurso: cantidad}} si el Rey pide o negocia un intercambio de mercado negro (recursos: ${RES_KEYS.join(', ')}; cantidades de 100 a 8000; que salga ganando tu bolsillo, más cuanto menos confianza le tengas)`,
        `"trato": null or {"das": {resource: amount}, "pides": {resource: amount}} if the King asks for or negotiates a black-market trade (resources: ${RES_KEYS.join(', ')}; amounts 100 to 8000; favour your own pocket, more so the less you trust him)`,
      ),
      reglas: L(
        'Si el Rey pide ataques, mejoras para sus naves o mercenarios, dile que lo encargue en las pestañas del canal (Encargos, Astillero pirata, Mercenarios) y regatea con gracia. El descaro con gracia te gusta; la debilidad y la insistencia te aburren.',
        'If the King asks for raids, ship mods, or mercenaries, tell him to use the channel tabs (Raids, Pirate Yard, Mercenaries) and banter with flair. Witty nerve pleases you; weakness and pestering bore you.',
      ),
    })}\n${contextoRed(g0, 'morvax')}\n${MEM_PROMPT()} ${CLOSE_PROMPT()}`,
    {
      vinculo_0_100: e0.bond?.depth ?? 0,
      lo_que_sabes_del_rey: e0.mem ?? [],
      historial: e0.chat.slice(-8).map((m) => ({ who: m.who, text: m.text, ...(m.tono ? { tono: m.tono } : {}) })),
      tu_respeto_al_rey_0_100: e0.rel,
      tratos_turbios_cerrados: e0.trades,
      para_hacerte_anarquista_hace_falta: `respeto ${ANARCHY_REL} y ${ANARCHY_TRADES} tratos`,
      ya_eres_anarquista: e0.anarchist !== undefined,
      recursos_del_rey: g0.res,
      precios_en_oro: PRICE,
      turno: g0.turn,
    },
  );
  const g = gstate();
  if (!g) return null;
  const e = en(g);
  const pen = trivialPenalty((e.bond ??= freshBond()), text, g.turn);
  const lect = aplicar(MORVAX, e.alma!, j, g.turn, pen.pen);
  const out = lect.texto
    ? lect.texto.slice(0, 600)
    : L('«La vox escupe estática… Los nervios de la disformidad, Rey. Vuelve a llamar.»', '"The vox spits static… Warp jitters, King. Call back."');
  e.rel = Math.max(0, Math.min(100, e.rel + settle(e.bond, lect.favor, 5)));
  trasCharla(g, 'morvax', lect);
  e.mem = remember(e.mem, j?.recuerdo);
  if (j?.cerrar === true) e.closed = g.turn;
  const t = j?.trato as { das?: unknown; pides?: unknown } | null | undefined;
  if (t) {
    const get = cleanBag(t.das);
    const give = cleanBag(t.pides);
    // tope: nunca más de lo que vale lo que pagas (con un poco de margen si te respeta)
    if (Object.keys(get).length && Object.keys(give).length && bagValue(get) <= bagValue(give) * (1 + e.rel / 400)) e.offer = { id: `o${g.turn}-${++e.n}`, give, get, turn: g.turn };
  }
  e.chat.push({ who: 'el', text: out, turn: g.turn, ...extraMsg(lect) });
  if (e.chat.length > 40) e.chat = e.chat.slice(-40);
  save();
  return out;
}
/** Lo que sabe el Cogitador / el asesor. */
export const enclaveSnapshot = (g: GState) => {
  const e = en(g);
  if (!e.rumor) return null;
  return e.found === undefined
    ? {
        enclave_pirata: L(
          `sin encontrar: ${e.clues.length}/${CLUES_NEED} pistas (espías «Seguir el rastro pirata», naves científicas «Rastrear firmas de salto»)`,
          `unlocated: ${e.clues.length}/${CLUES_NEED} clues (spies "Follow pirate trail", science ships "Trace jump signatures")`,
        ),
      }
    : { enclave_pirata: `${enclaveName()} in ${galaxy(g).byId[e.sys].name}`, respeto_dios_pirata: e.rel, tratos: e.trades, anarquista: e.anarchist !== undefined };
};
